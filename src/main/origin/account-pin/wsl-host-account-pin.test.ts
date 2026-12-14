import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type * as NodeFsPromises from 'node:fs/promises'
import type * as NodeOs from 'node:os'
import type * as ClaudeAccountFolder from '../../claude-accounts/sign-in/claude-account-folder'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import { ORCAD_WSL_HOST_ENV } from '../../../shared/remote-runtime/serve-supervisor/orcad-server-launch-env'
import type { WslHostAccountPins } from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import { prepareClaudeLaunchAccount } from '../../claude/structured/launch/claude-launch-account'
import {
  currentWslHostAccountPins,
  restoreWslHostAccountPins,
  setWslHostAccountPins,
  wslHostAccountPinsWritten
} from '../bot-accounts/wsl-host-account-pins-state'
import { AgentLaunchAccountInvalidError } from './agent-account-pin-validation'
import {
  pinnedStructuredAccountHomePath,
  structuredSessionPinRefusal
} from './structured-session-account-pin'
import { wslHostCodexHomes } from './wsl-host-pinned-account'

// O orcad roda dentro da distro: a home do usuário é Linux e as pastas de conta já foram montadas
// pelo desktop (marcador presente). Credenciais não existem aqui e nunca são lidas.
const guest = vi.hoisted(() => {
  const refreshed: string[] = []
  return { refreshed }
})

vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof NodeOs>()),
  homedir: () => '/home/alice'
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFsPromises>()
  return {
    ...actual,
    access: async (path: string) =>
      String(path).includes('/.local/share/orca/') ? undefined : actual.access(path)
  }
})

vi.mock('../../claude-accounts/sign-in/claude-account-folder', async (importOriginal) => ({
  ...(await importOriginal<typeof ClaudeAccountFolder>()),
  readClaudeFolderLoginAsync: async (stateFile: string) =>
    /[\\/]acct-/.test(stateFile) ? { email: 'a@example.com' } : null
}))

vi.mock('../../orcad/account-launch/orcad-wsl-host-claude-profile-refresh', () => ({
  createWslHostClaudeProfileRefresh:
    () =>
    async (launchEnv: { claude: Record<string, string> }): Promise<void> => {
      guest.refreshed.push(launchEnv.claude.CLAUDE_CONFIG_DIR ?? '')
    }
}))

const PROFILES = '/home/alice/.local/share/orca/claude-profiles'
const home = (id: string): string => `${PROFILES}/${id}/home`
const claudeEnv = (id: string, dir = home(id)) => ({
  [CLAUDE_PROFILE_POINTER_ENV]: `~/.local/share/orca/claude-profiles/pinned-wsl-orca-origin/${id}`,
  CLAUDE_CONFIG_DIR: dir,
  [CLAUDE_INJECTED_CONFIG_DIR_ENV]: dir
})
const account = (
  provider: 'claude' | 'codex',
  id: string,
  pin: WslHostAccountPins['accounts'][number]['pin'],
  signedOut = false
): WslHostAccountPins['accounts'][number] => ({
  provider,
  id,
  email: `${id}@example.com`,
  displayName: null,
  signedOut,
  pin
})

const PINS: WslHostAccountPins = {
  wslDistro: 'Ubuntu',
  accounts: [
    account('claude', 'acct-a', { env: claudeEnv('acct-a') }),
    account('claude', 'acct-b', { env: claudeEnv('acct-b') }),
    // O desktop mandou um caminho que é de outra conta (a selecionada): nunca é usado.
    account('claude', 'acct-c', { env: claudeEnv('acct-c', home('acct-selected')) }),
    account('claude', 'acct-out', { refused: 'signed_out' }, true),
    account('codex', 'codex-x', {
      env: { CODEX_HOME: '/home/alice/.local/share/orca/codex-accounts/codex-selected/home' }
    })
  ],
  aliases: []
}

// A conta selecionada da distro, como o desktop a manda a todo processo do orcad.
const SELECTED_ENV = {
  [CLAUDE_PROFILE_POINTER_ENV]: '~/.local/share/orca/claude-profiles/selected-wsl-orca-origin',
  CLAUDE_CONFIG_DIR: home('acct-selected'),
  [CLAUDE_INJECTED_CONFIG_DIR_ENV]: home('acct-selected')
}

const LOCAL = { executionHostId: 'local' as const, wslDistro: null }

function reason(run: () => unknown): string | null {
  try {
    run()
    return null
  } catch (error) {
    return error instanceof AgentLaunchAccountInvalidError ? error.reason : String(error)
  }
}

describe('orcad de host WSL: chat de bot fixado nas contas que o desktop mandou para a distro', () => {
  const previous = { flag: process.env[ORCAD_WSL_HOST_ENV], distro: process.env.WSL_DISTRO_NAME }
  const profile = mkdtempSync(join(tmpdir(), 'orcad-host-pins-'))

  beforeAll(async () => {
    process.env[ORCAD_WSL_HOST_ENV] = '1'
    process.env.WSL_DISTRO_NAME = 'Ubuntu'
    await restoreWslHostAccountPins(profile)
    setWslHostAccountPins(PINS)
  })

  afterAll(() => {
    rmSync(profile, { recursive: true, force: true })
    process.env[ORCAD_WSL_HOST_ENV] = previous.flag
    process.env.WSL_DISTRO_NAME = previous.distro
    if (previous.flag === undefined) {
      delete process.env[ORCAD_WSL_HOST_ENV]
    }
    if (previous.distro === undefined) {
      delete process.env.WSL_DISTRO_NAME
    }
  })

  beforeEach(() => {
    guest.refreshed.length = 0
  })

  it('a conversa fixada nunca resolve para a conta selecionada da distro', async () => {
    expect(structuredSessionPinRefusal('claude', 'acct-a', LOCAL, {})).toBeNull()
    const env: Record<string, string> = { ...SELECTED_ENV }
    const recipe = await prepareClaudeLaunchAccount(
      undefined,
      env,
      home('acct-selected'),
      false,
      'acct-a'
    )
    expect(recipe).toEqual({ route: 'managed', accountId: 'acct-a', home: home('acct-a') })
    expect(env.CLAUDE_CONFIG_DIR).toBe(home('acct-a'))
    expect(env[CLAUDE_INJECTED_CONFIG_DIR_ENV]).toBe(home('acct-a'))
    expect(env[CLAUDE_PROFILE_POINTER_ENV]).toContain('/pinned-wsl-orca-origin/acct-a')
    // Só a pasta da conta fixada é atualizada; a da seleção nem é tocada.
    expect(guest.refreshed).toEqual([home('acct-a')])
    expect(await pinnedStructuredAccountHomePath('claude', 'acct-a', 'read', {})).toBe(
      home('acct-a')
    )
  })

  it('a conta selecionada, sem apelido do bot, não é fixável aqui; um caminho alheio é recusado', async () => {
    expect(structuredSessionPinRefusal('claude', 'acct-selected', LOCAL, {})).toBe('not_found')
    expect(structuredSessionPinRefusal('codex', 'acct-a', LOCAL, {})).toBe('wrong_provider')
    expect(structuredSessionPinRefusal('claude', 'acct-out', LOCAL, {})).toBe('signed_out')
    const env: Record<string, string> = { ...SELECTED_ENV }
    await expect(
      prepareClaudeLaunchAccount(undefined, env, home('acct-selected'), false, 'acct-c')
    ).rejects.toBeInstanceOf(AgentLaunchAccountInvalidError)
    expect(env).toEqual(SELECTED_ENV)
    expect(reason(() => wslHostCodexHomes(PINS, '/home/alice').read('codex-x'))).toBe(
      'unsupported_host'
    )
  })

  it('outras sessões não mudam: cada uma na sua conta, a sem pin na seleção, e o estado intacto', async () => {
    const before = structuredClone(currentWslHostAccountPins())
    const envA: Record<string, string> = { ...SELECTED_ENV }
    const envB: Record<string, string> = { ...SELECTED_ENV }
    const envFree: Record<string, string> = { ...SELECTED_ENV }
    const [a, b, free] = await Promise.all([
      prepareClaudeLaunchAccount(undefined, envA, home('acct-selected'), false, 'acct-a'),
      prepareClaudeLaunchAccount(undefined, envB, home('acct-selected'), false, 'acct-b'),
      prepareClaudeLaunchAccount(undefined, envFree, home('acct-selected'), true)
    ])
    expect(a).toMatchObject({ accountId: 'acct-a', home: home('acct-a') })
    expect(b).toMatchObject({ accountId: 'acct-b', home: home('acct-b') })
    expect(free).toMatchObject({ route: 'system', home: home('acct-selected') })
    expect(envFree).toEqual(SELECTED_ENV)
    expect(currentWslHostAccountPins()).toEqual(before)
  })

  it('um orcad que reinicia sem o desktop volta às mesmas contas; outra distro é recusada', async () => {
    await wslHostAccountPinsWritten()
    // Um processo novo: o estado em memória some e só o arquivo do perfil do orcad sobra.
    vi.resetModules()
    const rebooted = await import('../bot-accounts/wsl-host-account-pins-state')
    expect(rebooted.currentWslHostAccountPins()).toBeNull()
    await rebooted.restoreWslHostAccountPins(profile)
    expect(rebooted.currentWslHostAccountPins()).toEqual(PINS)
    expect(() => setWslHostAccountPins({ ...PINS, wslDistro: 'Debian', accounts: [] })).toThrow()
    expect(currentWslHostAccountPins()).toEqual(PINS)
  })

  it('SSH continua recusado, no orcad e no desktop', () => {
    const ssh = { executionHostId: 'ssh:build-box' as const, wslDistro: null }
    expect(structuredSessionPinRefusal('claude', 'acct-a', ssh, {})).toBe('remote_host')
    process.env[ORCAD_WSL_HOST_ENV] = '0'
    try {
      const settings = {
        claudeManagedAccounts: [
          {
            id: 'acct-a',
            email: 'a@example.com',
            managedAuthPath: '/profiles/acct-a',
            managedAuthRuntime: 'host' as const,
            authMethod: 'subscription-oauth' as const,
            accountUuid: 'uuid-a',
            organizationUuid: 'org',
            createdAt: 1,
            updatedAt: 1,
            lastAuthenticatedAt: 1
          }
        ]
      }
      expect(structuredSessionPinRefusal('claude', 'acct-a', ssh, settings)).toBe('remote_host')
      // Fora do orcad de host WSL as contas mandadas não valem.
      expect(currentWslHostAccountPins()).toBeNull()
    } finally {
      process.env[ORCAD_WSL_HOST_ENV] = '1'
    }
  })
})
