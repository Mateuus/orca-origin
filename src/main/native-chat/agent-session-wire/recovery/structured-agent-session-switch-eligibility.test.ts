// ORCA-ORIGIN: invariante da conta fixada — um chat fixado nunca gera corte de troca automática.
import { describe, expect, it } from 'vitest'
import { agentSessionRecordFixture } from '../../testing/agent-session-record-test-fixture'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import type { StructuredAgentSessionMutationContext } from '../operations/structured-agent-session-mutation-context'
import { eligibleAccountSwitchCut } from './structured-agent-session-switch-eligibility'

const accountHome = { variable: 'CLAUDE_CONFIG_DIR' as const, path: '/home/work/.claude-a' }

function eligibility(record: AgentSessionRecord) {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a elegibilidade lê só store e usageLimitAutoContinue.
  const deps = {
    store: {
      hostId: 'local',
      getRecord: (id: string) => (id === record.sessionId ? record : null),
      isSessionTabVisible: () => true,
      isSessionInBackground: () => false
    },
    usageLimitAutoContinue: {
      automaticSwitchAdapters: new Map([['claude', { after: () => 0 }]]),
      isWorkspaceAsleep: () => false
    }
  } as unknown as StructuredAgentSessionMutationContext['deps']
  return eligibleAccountSwitchCut(
    deps,
    record.sessionId,
    { turnItemId: 'turn-1', resetsAt: 5_000, turnEndedAt: 1_000, chain: 0, fence: 3 },
    true,
    () => false
  )
}

describe('troca automática de conta e conta fixada', () => {
  const base = {
    sessionId: 'chat-1',
    accountHome,
    launchedAccount: { fence: 3, accountHome, accountId: 'acct-a' }
  }

  it('sessão fixada não gera corte de troca automática', () => {
    // O mesmo chat sem pin é elegível: é o pin, e só ele, que tira o chat da troca.
    expect(eligibility(agentSessionRecordFixture(base))).not.toBeNull()
    expect(
      eligibility(agentSessionRecordFixture({ ...base, pinnedAccountId: 'acct-a' }))
    ).toBeNull()
  })
})
