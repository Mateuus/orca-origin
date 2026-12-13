import { describe, expect, it } from 'vitest'
import type { ProjectAgentLaunchPlan } from '../../../shared/project-agents/project-agent-resolver'
import {
  AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED,
  buildProjectAgentLaunchRequest,
  projectAgentWorktreeSelector
} from './agent-launch-request'
import { hostProjectAgentAccountPin } from './project-agent-account-pin'

const plan = (extra: Partial<ProjectAgentLaunchPlan> = {}): ProjectAgentLaunchPlan => ({
  target: {
    provider: 'claude',
    model: 'claude-opus-5-5',
    effort: 'high',
    accountAlias: null,
    environment: 'windows',
    surface: 'chat'
  },
  accountId: null,
  accountMode: 'global-selection',
  summary: '',
  ...extra
})

describe('buildProjectAgentLaunchRequest', () => {
  it('modelo e esforço viajam só como sessionOptions (semente do seletor do chat)', () => {
    const request = buildProjectAgentLaunchRequest({
      plan: plan(),
      worktreeSelector: 'id:wt-1',
      brief: 'brief',
      promptDelivery: 'draft'
    })
    expect(request).toEqual({
      ok: true,
      params: {
        agent: 'claude',
        target: { kind: 'existing', worktree: 'id:wt-1' },
        surface: 'chat',
        prompt: { text: 'brief', delivery: 'draft' },
        sessionOptions: { model: 'claude-opus-5-5', effort: 'high' },
        presentation: 'focused',
        launchSource: 'project-agents'
      }
    })
  })

  it('conta por lançamento viaja como accountId no agent.launch', () => {
    expect(AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED).toBe(true)
    const request = buildProjectAgentLaunchRequest({
      plan: plan({ accountId: 'acc-b', accountMode: 'per-launch' }),
      worktreeSelector: 'id:wt-1',
      brief: 'brief',
      promptDelivery: 'submit'
    })
    expect(request.ok && request.params.accountId).toBe('acc-b')
  })

  it('na seleção global nenhum accountId é enviado (nunca troca a seleção)', () => {
    const request = buildProjectAgentLaunchRequest({
      plan: plan({ accountId: 'acc-a', accountMode: 'global-selection' }),
      worktreeSelector: 'id:wt-1',
      brief: 'brief',
      promptDelivery: 'submit'
    })
    expect(request.ok && 'accountId' in request.params).toBe(false)
  })

  it('pin sem conta resolvida é recusado em vez de cair na seleção global', () => {
    const request = buildProjectAgentLaunchRequest({
      plan: plan({ accountId: null, accountMode: 'per-launch' }),
      worktreeSelector: 'id:wt-1',
      brief: 'brief',
      promptDelivery: 'submit'
    })
    expect(request.ok ? null : request.issue.code).toBe('account-per-launch-unavailable')
  })

  it('seletor de worktree mantém identity: e prefixa id:', () => {
    expect(projectAgentWorktreeSelector('identity:abc')).toBe('identity:abc')
    expect(projectAgentWorktreeSelector('wt-1')).toBe('id:wt-1')
  })
})

describe('hostProjectAgentAccountPin', () => {
  const ready = () => true

  it('fixa no Windows local e no WSL dele; ambiente de outro host recusa', () => {
    const pin = hostProjectAgentAccountPin({
      platform: 'win32',
      runtimeReady: ready,
      wslRuntimeReady: ready
    })
    expect(pin('claude', 'windows')).toBeNull()
    expect(pin('codex', 'windows')).toBeNull()
    expect(pin('claude', 'wsl:Ubuntu')).toBeNull()
    expect(pin('codex', 'wsl:Ubuntu')).toBeNull()
    expect(pin('claude', 'linux')).toBe('unsupported-host')
  })

  it('WSL sem o serviço de contas WSL, ou fora de um desktop Windows, recusa com `wsl`', () => {
    const noWslClaude = hostProjectAgentAccountPin({
      platform: 'win32',
      runtimeReady: ready,
      wslRuntimeReady: (provider) => provider === 'codex'
    })
    expect(noWslClaude('claude', 'wsl:Ubuntu')).toBe('wsl')
    expect(noWslClaude('codex', 'wsl:Ubuntu')).toBeNull()
    const linux = hostProjectAgentAccountPin({
      platform: 'linux',
      runtimeReady: ready,
      wslRuntimeReady: ready
    })
    expect(linux('claude', 'wsl:Ubuntu')).toBe('wsl')
  })

  it('host sem o serviço de contas (orcad, WSL host) ou build sem pin recusam', () => {
    const noCodex = hostProjectAgentAccountPin({
      platform: 'linux',
      runtimeReady: (provider) => provider === 'claude'
    })
    expect(noCodex('claude', 'linux')).toBeNull()
    expect(noCodex('codex', 'linux')).toBe('unsupported-host')
    const unwired = hostProjectAgentAccountPin({
      platform: 'win32',
      runtimeReady: ready,
      wired: false
    })
    expect(unwired('claude', 'windows')).toBe('not-wired')
  })
})
