import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ORCAD_WSL_HOST_ENV } from '../../../shared/remote-runtime/serve-supervisor/orcad-server-launch-env'
import { ClaudeWslProfileRouter } from '../../claude-accounts/profiles/wsl/claude-profile-wsl-router'
import { installClaudeWslProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import {
  AgentLaunchAccountInvalidError,
  assertPinnedAccountLaunchable,
  type PinnedAccountLaunchCheck
} from './agent-account-pin-validation'
import { installCodexPinnedAccountHomes } from './codex-pinned-account-home'
import { structuredSessionPinRefusal } from './structured-session-account-pin'

const claudeAccount = (id: string, runtime: 'host' | 'wsl', wslDistro: string | null) => ({
  id,
  email: `${id}@example.com`,
  managedAuthPath: `/profiles/${id}`,
  managedAuthRuntime: runtime,
  wslDistro,
  authMethod: 'subscription-oauth' as const,
  accountUuid: `uuid-${id}`,
  organizationUuid: 'org',
  createdAt: 1,
  updatedAt: 1,
  lastAuthenticatedAt: 1
})

const codexAccount = (id: string, managedHomePath: string, wsl?: { distro: string }) => ({
  id,
  email: `${id}@example.com`,
  managedHomePath,
  providerAccountId: id,
  workspaceLabel: null,
  workspaceAccountId: id,
  createdAt: 1,
  updatedAt: 1,
  lastAuthenticatedAt: 1,
  ...(wsl
    ? { managedHomeRuntime: 'wsl' as const, wslDistro: wsl.distro, wslLinuxHomePath: '/home/a/c' }
    : {})
})

const settings: PinnedAccountLaunchCheck['settings'] = {
  claudeManagedAccounts: [
    claudeAccount('claude-ubuntu', 'wsl', 'Ubuntu'),
    claudeAccount('claude-host', 'host', null)
  ],
  codexManagedAccounts: [
    codexAccount('codex-ubuntu', '\\\\wsl.localhost\\Ubuntu\\home\\a\\c', { distro: 'Ubuntu' }),
    // Layout antigo: a home `\\wsl$` diz a distro.
    codexAccount('codex-legacy', '\\\\wsl$\\Ubuntu\\home\\a\\legacy')
  ]
}

const UBUNTU = { runtime: 'wsl' as const, wslDistro: 'Ubuntu' }
const WORKSPACE = '\\\\wsl.localhost\\ubuntu\\home\\a\\rdm'

function refusal(check: Partial<PinnedAccountLaunchCheck>): string | null {
  try {
    assertPinnedAccountLaunchable({
      agent: 'claude',
      accountId: 'claude-ubuntu',
      settings,
      env: {},
      ...check
    })
    return null
  } catch (error) {
    return error instanceof AgentLaunchAccountInvalidError ? error.reason : String(error)
  }
}

describe('conta fixada no WSL: só na distro da conta, nunca por SSH ou servidor', () => {
  beforeAll(() => {
    installClaudeWslProfileRouter(
      new ClaudeWslProfileRouter({
        getSettings: () => ({
          claudeManagedAccounts: [],
          activeClaudeManagedAccountId: null,
          activeClaudeManagedAccountIdsByRuntime: { host: null, wsl: {} },
          agentStatusHooksEnabled: false,
          disabledTuiAgents: []
        }),
        dataRoot: '/tmp/orca-data'
      })
    )
    installCodexPinnedAccountHomes({ prepare: async () => '', read: () => '' })
  })
  afterAll(() => {
    installClaudeWslProfileRouter(undefined)
    installCodexPinnedAccountHomes(undefined)
  })

  it.each<[string, Partial<PinnedAccountLaunchCheck>, string | null]>([
    ['alvo de spawn na distro da conta', { target: UBUNTU }, null],
    ['workspace \\\\wsl$ da distro (sem diferenciar maiúsculas)', { paths: [WORKSPACE] }, null],
    [
      'Codex WSL na sua distro',
      { agent: 'codex', accountId: 'codex-ubuntu', target: UBUNTU },
      null
    ],
    [
      'Codex no layout antigo',
      { agent: 'codex', accountId: 'codex-legacy', paths: [WORKSPACE] },
      null
    ],
    ['outra distro', { target: { runtime: 'wsl', wslDistro: 'Debian' } }, 'wrong_runtime'],
    ['conta do host no WSL', { accountId: 'claude-host', target: UBUNTU }, 'wrong_runtime'],
    ['conta WSL no host nativo', { paths: ['C:\\repo'] }, 'wrong_runtime'],
    ['Codex WSL no host nativo', { agent: 'codex', accountId: 'codex-ubuntu' }, 'wrong_runtime'],
    ['WSL sem distro conhecida', { target: { runtime: 'wsl', wslDistro: '' } }, 'unsupported_host'],
    [
      'caminhos de duas distros',
      { paths: [WORKSPACE, '\\\\wsl.localhost\\Debian\\x'] },
      'unsupported_host'
    ],
    ['SSH', { connectionId: 'ssh-1', target: UBUNTU }, 'remote_host'],
    ['env de conta de um host WSL', { hasAccountEnv: true, target: UBUNTU }, 'remote_host'],
    [
      'dentro do orcad da distro',
      { env: { [ORCAD_WSL_HOST_ENV]: '1' }, target: UBUNTU },
      'remote_host'
    ]
  ])('%s', (_label, check, expected) => {
    expect(refusal(check)).toBe(expected)
  })

  it('chat estruturado: nunca numa distro WSL local nem num servidor (o pin no WSL é de terminal)', () => {
    const local = { executionHostId: 'local' as const, wslDistro: 'Ubuntu' }
    const wslHost = { executionHostId: 'runtime:wsl-ubuntu' as const, wslDistro: null }
    expect(structuredSessionPinRefusal('claude', 'claude-ubuntu', local, settings)).toBe(
      'unsupported_host'
    )
    expect(structuredSessionPinRefusal('codex', 'codex-ubuntu', local, settings)).toBe(
      'unsupported_host'
    )
    expect(structuredSessionPinRefusal('claude', 'claude-ubuntu', wslHost, settings)).toBe(
      'remote_host'
    )
  })
})
