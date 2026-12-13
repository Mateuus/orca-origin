import { errorMessage } from '../../../../../shared/errors/error-message'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'

/** O arquivo mudou desde a leitura: nada foi escrito e a UI deve recarregar antes de tentar de novo. */
export function isProjectAgentConflict(error: unknown): boolean {
  return error instanceof RuntimeRpcCallError && error.code === 'project_agent_conflict'
}

export type ProjectAgentWriteFailure = { kind: 'conflict' | 'error'; message: string }

export function projectAgentWriteFailure(error: unknown): ProjectAgentWriteFailure {
  return {
    kind: isProjectAgentConflict(error) ? 'conflict' : 'error',
    message: errorMessage(error)
  }
}
