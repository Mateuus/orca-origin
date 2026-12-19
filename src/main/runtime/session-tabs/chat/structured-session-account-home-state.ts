import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { structuredAgentRuntimeMetadata } from '../../agent-session/installation/structured-agent-runtime-metadata'
export type PreparedChatCodexHome = { key: string; generation: number; home: string }
export type PendingChatCodexHome = {
  key: string
  generation: number
  promise: Promise<{ matched: boolean; home: string | null }>
}
export function synchronousHomeUnavailable(read: () => unknown): boolean {
  try {
    const home = read()
    if (home instanceof Promise) {
      home.catch(() => {})
      return false
    }
    return home === null
  } catch {
    return false
  }
}

export function structuredAccountReadPurpose(
  record: AgentSessionRecord,
  purpose: 'read' | 'identity'
) {
  const metadata = structuredAgentRuntimeMetadata(record.provider)
  const beforeFirstTurn =
    metadata?.followsSelectionBeforeFirstTurn === true && record.providerHandleChain.length === 0
  if (!metadata?.launchFollowsSelection?.() && !beforeFirstTurn) {
    return null
  }
  return beforeFirstTurn ? 'catalog' : purpose
}
