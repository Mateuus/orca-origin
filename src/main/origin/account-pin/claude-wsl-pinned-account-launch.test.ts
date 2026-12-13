import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as FsPromises from 'node:fs/promises'
import type * as ClaudeAccountFolder from '../../claude-accounts/sign-in/claude-account-folder'
import { CLAUDE_PROFILE_POINTER_ENV } from '../../../shared/agent-accounts/claude/claude-profile-routing'
import { parseWslUncPath } from '../../../shared/file-access/wsl-paths'
import { ClaudeWslProfileRouter } from '../../claude-accounts/profiles/wsl/claude-profile-wsl-router'
import type { ClaudeProfileRouterSettings } from '../../claude-accounts/profiles/routing/claude-profile-router'

// A distro simulada: arquivos da home do usuário, lidos pelo share e escritos por `wsl.exe`.
const guest = vi.hoisted(() => {
  const writes: string[] = []
  return { files: new Map<string, string>(), writes }
})

function guestPath(uncPath: string): string {
  const parsed = parseWslUncPath(uncPath)
  if (!parsed) {
    throw new Error(`not a WSL path: ${uncPath}`)
  }
  return parsed.linuxPath
}

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>()
  return {
    ...actual,
    // Toda pasta de conta já está montada (marcador presente).
    lstat: vi.fn(async () => ({ isDirectory: () => true, isFile: () => true })),
    readFile: vi.fn(async (path: string) => {
      const content = guest.files.get(guestPath(path))
      if (content === undefined) {
        throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      }
      return content
    })
  }
})

vi.mock('../../wsl/discovery/distro-catalog', () => ({
  getWslHomeAsync: vi.fn(async () => '\\\\wsl.localhost\\Ubuntu\\home\\alice'),
  listRunningWslDistrosAsync: vi.fn(async () => [])
}))

vi.mock('../../wsl/execution/wsl-runner', () => ({
  runWslProcess: vi.fn(async (spec: { args: string[]; input?: string; script: string }) => {
    if (spec.script.includes('cat >')) {
      guest.files.set(spec.args[0]!, spec.input ?? '')
      guest.writes.push(spec.args[0]!)
    }
    return { code: 0, stdout: '', stderr: '', timedOut: false }
  })
}))

// Só as pastas das contas com login próprio têm `.claude.json` com conta.
const LOGGED_IN = new Set(['acct-a', 'acct-b', 'acct-c'])
vi.mock('../../claude-accounts/sign-in/claude-account-folder', async (importOriginal) => {
  const actual = await importOriginal<typeof ClaudeAccountFolder>()
  return {
    ...actual,
    readClaudeFolderLoginAsync: vi.fn(async (statePath: string) => {
      const owner = /claude-profiles\\([^\\]+)\\home\\\.claude\.json$/.exec(statePath)?.[1]
      return owner && LOGGED_IN.has(owner)
        ? { email: `${owner}@example.com`, accountUuid: `uuid-${owner}`, organizationUuid: 'org' }
        : null
    })
  }
})

function account(id: string) {
  return {
    id,
    email: `${id}@example.com`,
    accountUuid: `uuid-${id}`,
    organizationUuid: 'org',
    authMethod: 'subscription-oauth' as const,
    managedAuthPath: `/home/alice/.local/share/orca/claude-profiles/${id}`,
    managedAuthRuntime: 'wsl' as const,
    wslDistro: 'Ubuntu',
    createdAt: 1,
    updatedAt: 1,
    lastAuthenticatedAt: 1
  }
}

const HOMES = '/home/alice/.local/share/orca/claude-profiles'
const SELECTION_POINTER = `${HOMES}/selected-wsl-orca-data`
const homeOf = (id: string): string => `${HOMES}/${id}/home`

function makeRouter(): ClaudeWslProfileRouter {
  const settings: ClaudeProfileRouterSettings = {
    claudeManagedAccounts: ['acct-a', 'acct-b', 'acct-c', 'acct-legacy'].map(account),
    activeClaudeManagedAccountId: null,
    // A distro tem acct-a selecionada.
    activeClaudeManagedAccountIdsByRuntime: { host: null, wsl: { ubuntu: 'acct-a' } },
    agentStatusHooksEnabled: false,
    disabledTuiAgents: []
  }
  return new ClaudeWslProfileRouter({
    getSettings: () => settings,
    dataRoot: '/tmp/orca-data',
    runSetup: async () => {}
  })
}

describe('ClaudeWslProfileRouter.prepareAccountLaunch (conta fixada no WSL)', () => {
  beforeEach(() => {
    guest.files.clear()
    guest.writes.length = 0
    guest.files.set(SELECTION_POINTER, homeOf('acct-a'))
  })

  it('roda na conta fixada, nunca na selecionada na distro, sem tocar no ponteiro da seleção', async () => {
    const pinned = await makeRouter().prepareAccountLaunch('Ubuntu', 'acct-b')

    expect(pinned.envPatch.CLAUDE_CONFIG_DIR).toBe(homeOf('acct-b'))
    expect(pinned.wslLinuxConfigDir).toBe(homeOf('acct-b'))
    expect(pinned.readingAccount).toEqual({
      accountId: 'acct-b',
      runtime: 'wsl',
      wslDistro: 'Ubuntu'
    })
    const pointer = pinned.envPatch[CLAUDE_PROFILE_POINTER_ENV]
    expect(pointer).toBe('~/.local/share/orca/claude-profiles/pinned-wsl-orca-data/acct-b')
    expect(guest.files.get(`/home/alice/${pointer!.slice(2)}`)).toBe(homeOf('acct-b'))
    // O ponteiro da distro segue na conta selecionada e nunca foi escrito.
    expect(guest.files.get(SELECTION_POINTER)).toBe(homeOf('acct-a'))
    expect(guest.writes).not.toContain(SELECTION_POINTER)
  })

  it('outras sessões não mudam: cada pin tem seu ponteiro e a seleção continua valendo', async () => {
    const router = makeRouter()
    const first = await router.prepareAccountLaunch('Ubuntu', 'acct-b')
    await router.prepareAccountLaunch('Ubuntu', 'acct-c')
    const following = await router.prepareLaunch('Ubuntu')

    const firstPointer = first.envPatch[CLAUDE_PROFILE_POINTER_ENV]!.slice(2)
    expect(guest.files.get(`/home/alice/${firstPointer}`)).toBe(homeOf('acct-b'))
    expect(guest.files.get(`${HOMES}/pinned-wsl-orca-data/acct-c`)).toBe(homeOf('acct-c'))
    // Uma sessão que segue a seleção da distro continua na conta selecionada.
    expect(following.envPatch.CLAUDE_CONFIG_DIR).toBe(homeOf('acct-a'))
    expect(guest.files.get(SELECTION_POINTER)).toBe(homeOf('acct-a'))
  })

  it('recusa conta sem login próprio na distro antes de publicar qualquer ponteiro', async () => {
    await expect(makeRouter().prepareAccountLaunch('Ubuntu', 'acct-legacy')).rejects.toMatchObject({
      reason: 'signed_out'
    })
    expect(guest.writes).toEqual([])
  })
})
