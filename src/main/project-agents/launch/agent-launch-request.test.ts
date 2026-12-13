import { describe, expect, it } from 'vitest'
import type { ProjectAgentLaunchPlan } from '../../../shared/project-agents/project-agent-resolver'
import {
  AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED,
  buildProjectAgentLaunchRequest,
  projectAgentWorktreeSelector
} from './agent-launch-request'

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

  it('conta por lançamento é recusada enquanto o host não aceita accountId', () => {
    expect(AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED).toBe(false)
    const request = buildProjectAgentLaunchRequest({
      plan: plan({ accountId: 'acc-b', accountMode: 'per-launch' }),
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
