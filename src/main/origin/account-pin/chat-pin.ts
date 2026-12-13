// ORCA-ORIGIN: conta fixada no create de um chat estruturado (agent.launch, worker-start, RPC).

import { agentSessionRefusalError } from '../../../shared/agent-session/failures/agent-session-wire-refusals'

/** A checagem de forma de `prepareStructuredAgentSessionCreateForWorktree` (do upstream, trazida para
 *  cá pelo limite de linhas daquele arquivo) mais a do pin: fork e adoção herdam a conta da conversa
 *  de origem, então um pin ali seria outra conta e o pedido é malformado. */
export function assertStructuredCreateShape(args: {
  forkFrom?: unknown
  resumeFrom?: unknown
  options?: unknown
  optionsMode?: unknown
  atRest?: boolean
  accountId?: string
}): void {
  const fork = args.forkFrom
  if (
    (fork && (args.resumeFrom || args.options || args.optionsMode || args.atRest !== true)) ||
    (args.accountId && (fork || args.resumeFrom))
  ) {
    throw agentSessionRefusalError('agent_session_operation_invalid', {
      reason: 'requestMalformed'
    })
  }
}
