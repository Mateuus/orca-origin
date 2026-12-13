import { readFileSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLAUDE_PROFILE_POINTER_ENV } from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { ORCAD_WSL_HOST_ENV } from '../../../../shared/remote-runtime/serve-supervisor/orcad-server-launch-env'
import {
  followsDesktopClaudeSelection,
  prepareClaudeLaunchAccount,
  withClaudeLaunchAccountPin
} from './claude-launch-account'
import { claudeLaunchResumesTranscript } from './claude-structured-launch-home'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'

describe('Claude chat resume on a desktop-managed WSL host', () => {
  const savedHome = '/home/wsl/.local/share/orca/claude-profiles/previous/home'
  const managedHome = '/home/wsl/.local/share/orca/claude-profiles/selected/home'
  const systemHome = join(homedir(), '.claude')

  it('uses the desktop selection for both the probe and the restart', async () => {
    const managed = { CLAUDE_CONFIG_DIR: managedHome }
    expect((await prepareClaudeLaunchAccount(undefined, managed, savedHome, true)).home).toBe(
      managedHome
    )

    expect((await prepareClaudeLaunchAccount(undefined, {}, savedHome, true)).home).toBe(systemHome)
    expect(await withClaudeLaunchAccountPin(undefined, {}, savedHome, true)).toEqual({})
    expect((await prepareClaudeLaunchAccount(undefined, {}, savedHome)).home).toBe(savedHome)
  })

  it('keeps the saved account unless a WSL host received the desktop selection', async () => {
    const pointer = { [CLAUDE_PROFILE_POINTER_ENV]: '~/.orca/claude-profile' }
    const wslHost = { [ORCAD_WSL_HOST_ENV]: '1', WSL_DISTRO_NAME: 'Ubuntu' }
    const launchHome = async (...gate: Parameters<typeof followsDesktopClaudeSelection>) =>
      (
        await prepareClaudeLaunchAccount(
          undefined,
          {},
          savedHome,
          await followsDesktopClaudeSelection(...gate)
        )
      ).home

    expect(await launchHome(pointer, wslHost, 'linux')).toBe(systemHome)
    expect(await launchHome(undefined, wslHost, 'linux')).toBe(savedHome)
    expect(await launchHome(pointer, { WSL_DISTRO_NAME: 'Ubuntu' }, 'linux')).toBe(savedHome)
    expect(await launchHome(pointer, wslHost, 'win32')).toBe(savedHome)
  })

  it.each(['last-message', null])(
    'resumes shared history and refuses history available only under the previous account (leaf %s)',
    async (leafUuid) => {
      const input = {
        router: undefined,
        leafUuid,
        providerSessionId: 'existing-chat',
        claudeConfigDir: systemHome,
        recordHome: savedHome,
        followDesktopSelection: true
      }
      await expect(
        claudeLaunchResumesTranscript({
          ...input,
          hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === systemHome
        })
      ).resolves.toBe(true)
      await expect(
        claudeLaunchResumesTranscript({
          ...input,
          hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === savedHome
        })
      ).rejects.toThrow('claude transcript is not in the selected account')
    }
  )
})

describe('Claude structured launch account auth', () => {
  const router = (provenance: string) => ({
    systemDefaultHome: () => '/home/user/.claude',
    // ORCA-ORIGIN: o Pick do lançamento inclui o pin; este teste não fixa conta.
    prepareAccountLaunch: async () => {
      throw new Error('unused')
    },
    prepareLaunch: async () => ({
      configDir: '/homes/b',
      provenance,
      envPatch: provenance === 'system' ? {} : { CLAUDE_CONFIG_DIR: '/homes/b' }
    })
  })

  it('drops an inherited OAuth token for a saved account and keeps it for System default', async () => {
    const inherited = { CLAUDE_CODE_OAUTH_TOKEN: 'account-a', ANTHROPIC_AUTH_TOKEN: 'gateway' }
    const managedEnv = { ...inherited }
    await prepareClaudeLaunchAccount(router('profile:b'), managedEnv, '/saved')
    expect(managedEnv).toEqual({ ANTHROPIC_AUTH_TOKEN: 'gateway', CLAUDE_CONFIG_DIR: '/homes/b' })

    const systemEnv = { ...inherited }
    await prepareClaudeLaunchAccount(router('system'), systemEnv, '/saved')
    expect(systemEnv).toEqual(inherited)
  })
})

// ORCA-ORIGIN: invariante da conta fixada por lançamento.
describe('Claude com conta fixada', () => {
  it('sessão fixada nunca resolve para a conta selecionada', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-pinned-claude-'))
    try {
      const settings = getDefaultSettings(root)
      settings.agentStatusHooksEnabled = false
      settings.claudeManagedAccounts = ['acct-a', 'acct-b'].map((id) => ({
        id,
        email: `${id}@example.test`,
        authMethod: 'subscription-oauth' as const,
        managedAuthPath: '',
        createdAt: 1,
        lastAuthenticatedAt: 1,
        updatedAt: 1
      }))
      // A seleção global aponta para A; a sessão pede B.
      settings.activeClaudeManagedAccountId = 'acct-a'
      const router = new ClaudeProfileRouter({
        getSettings: () => settings,
        dataRoot: root,
        userHome: root,
        env: {},
        runSetup: async () => ({ outcome: 'refused', surfaces: {}, warnings: [] })
      })
      for (const id of ['acct-a', 'acct-b']) {
        const home = router.accountHome(id)
        await mkdir(home, { recursive: true })
        await writeFile(join(dirname(home), 'profile.json'), '{}')
      }
      const homeA = router.accountHome('acct-a')
      const homeB = router.accountHome('acct-b')

      const env: Record<string, string> = {}
      const recipe = await prepareClaudeLaunchAccount(router, env, homeA, true, 'acct-b')
      expect(recipe).toEqual({ route: 'managed', accountId: 'acct-b', home: homeB })
      expect(env.CLAUDE_CONFIG_DIR).toBe(homeB)
      // O ponteiro do terminal é o fixo da conta, não o global que segue a seleção.
      const pointer = env[CLAUDE_PROFILE_POINTER_ENV]
      expect(pointer).not.toBe(router.pointerPath)
      expect(readFileSync(pointer, 'utf8')).toBe(homeB)

      const probe = await withClaudeLaunchAccountPin(router, {}, homeA, true, 'acct-b')
      expect(probe.CLAUDE_CONFIG_DIR).toBe(homeB)
      expect(Object.values(probe)).not.toContain(homeA)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
