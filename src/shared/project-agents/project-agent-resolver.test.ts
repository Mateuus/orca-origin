// Porte das regras de origin-agents/src/lib/core.test.ts: apelido → conta por ambiente, sem
// nunca cair silenciosamente noutra conta.
import { describe, expect, it } from 'vitest'
import {
  resolveProjectAgentTarget,
  withProjectAgentOverrides,
  type ProjectAgentResolveContext
} from './project-agent-resolver'
import type { ProjectAgentAccount, ProjectAgentTarget } from './project-agent-types'

const account = (
  id: string,
  environment: ProjectAgentAccount['environment'],
  extra: Partial<ProjectAgentAccount> = {}
): ProjectAgentAccount => ({
  id,
  provider: 'claude',
  // O mesmo e-mail em Windows e WSL: contas distintas, resolvidas por id + ambiente.
  email: 'same@example.com',
  displayName: id.toUpperCase(),
  environment,
  selected: false,
  signedOut: false,
  ...extra
})

const ctx: ProjectAgentResolveContext = {
  hostEnvironment: 'windows',
  projectEnvironment: 'windows',
  accountPerLaunch: false,
  accounts: [
    account('a', 'windows', { selected: true }),
    account('b', 'windows'),
    account('c', 'wsl:Ubuntu', { selected: true }),
    account('x', 'windows', { provider: 'codex', selected: true })
  ],
  aliases: {
    planning: { name: 'planning', createdAt: 0, bindings: { claude: { windows: 'a' } } },
    dev: {
      name: 'dev',
      createdAt: 0,
      bindings: { claude: { windows: 'b', 'wsl:Ubuntu': 'c' }, codex: { windows: 'x' } }
    },
    ghost: { name: 'ghost', createdAt: 0, bindings: { claude: { windows: 'missing' } } }
  }
}

const target = (extra: Partial<ProjectAgentTarget> = {}): ProjectAgentTarget => ({
  provider: 'claude',
  model: 'claude-opus-5-5',
  effort: 'high',
  accountAlias: 'dev',
  environment: null,
  surface: 'terminal',
  ...extra
})

const codes = (result: ReturnType<typeof resolveProjectAgentTarget>) =>
  result.ok ? [] : result.issues.map((issue) => issue.code)

describe('resolveProjectAgentTarget', () => {
  it('com conta por lançamento, o apelido vira o accountId da sessão', () => {
    const result = resolveProjectAgentTarget(target(), { ...ctx, accountPerLaunch: true })
    expect(result.ok && result.plan).toMatchObject({ accountId: 'b', accountMode: 'per-launch' })
  })

  it('sem conta por lançamento, conta não selecionada é recusada (nunca cai na global)', () => {
    expect(codes(resolveProjectAgentTarget(target(), ctx))).toEqual([
      'account-per-launch-unavailable'
    ])
    const selected = resolveProjectAgentTarget(target({ accountAlias: 'planning' }), ctx)
    expect(selected.ok && selected.plan).toMatchObject({
      accountId: 'a',
      accountMode: 'global-selection'
    })
  })

  it('o mesmo apelido resolve a conta do ambiente do projeto (WSL)', () => {
    const wsl = { ...ctx, projectEnvironment: 'wsl:Ubuntu' as const }
    const result = resolveProjectAgentTarget(target(), wsl)
    expect(result.ok && result.plan.accountId).toBe('c')
    expect(result.ok && result.plan.target.environment).toBe('wsl:Ubuntu')
    expect(result.ok && result.plan.summary).toBe('C · Claude · claude-opus-5-5 · WSL (Ubuntu)')
  })

  it('apelido sem vínculo no ambiente, inexistente ou conta removida geram erro', () => {
    const wsl = { ...ctx, projectEnvironment: 'wsl:Ubuntu' as const }
    expect(codes(resolveProjectAgentTarget(target({ accountAlias: 'planning' }), wsl))).toEqual([
      'alias-unbound'
    ])
    expect(codes(resolveProjectAgentTarget(target({ accountAlias: 'nope' }), ctx))).toEqual([
      'alias-unbound'
    ])
    expect(codes(resolveProjectAgentTarget(target({ accountAlias: 'ghost' }), ctx))).toEqual([
      'account-not-found'
    ])
  })

  it('agente pedindo ambiente diferente do projeto, ou WSL fora do Windows, é recusado', () => {
    expect(codes(resolveProjectAgentTarget(target({ environment: 'wsl:Ubuntu' }), ctx))).toEqual([
      'unsupported'
    ])
    const linux = {
      ...ctx,
      hostEnvironment: 'linux' as const,
      projectEnvironment: 'linux' as const
    }
    expect(
      codes(resolveProjectAgentTarget(target({ environment: 'wsl:Ubuntu' }), linux))
    ).toContain('unsupported')
  })

  it('sem apelido usa a seleção atual e só avisa; accountId não viaja', () => {
    const result = resolveProjectAgentTarget(target({ accountAlias: null }), ctx)
    expect(result.ok && result.plan).toMatchObject({
      accountId: null,
      accountMode: 'global-selection'
    })
    expect(result.ok && result.warnings.map((warning) => warning.code)).toEqual(['incomplete'])
  })

  it('Gemini não aceita conta nem modelo; esforço exige modelo', () => {
    const gemini = target({ provider: 'gemini', model: 'x', effort: null, accountAlias: 'dev' })
    expect(codes(resolveProjectAgentTarget(gemini, ctx))).toEqual(['unsupported', 'unsupported'])
    expect(codes(resolveProjectAgentTarget(target({ model: null }), ctx))).toContain('incomplete')
  })

  it('trocar o provedor por override zera modelo e esforço herdados', () => {
    expect(withProjectAgentOverrides(target(), { provider: 'codex' })).toMatchObject({
      provider: 'codex',
      model: null,
      effort: null
    })
    expect(withProjectAgentOverrides(target(), { surface: 'chat', model: undefined })).toEqual({
      ...target(),
      surface: 'chat'
    })
  })
})
