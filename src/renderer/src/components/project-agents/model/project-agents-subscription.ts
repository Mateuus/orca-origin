import type { ProjectAgentsEvent } from '../../../../../shared/project-agents/project-agent-api-types'
import type { ProjectAgentsClient } from '@/runtime/project-agents/runtime-project-agents-client'

/**
 * Assina os eventos de agentes e devolve um cancelamento síncrono, pronto para ser o retorno de
 * um `useEffect`. A assinatura chega por Promise: se o efeito for desmontado antes, ela é
 * cancelada assim que chegar. Falha ao assinar é silenciosa porque as telas ainda releem ao focar
 * a janela e depois de cada operação.
 */
export function subscribeProjectAgentEvents(
  client: ProjectAgentsClient,
  repo: string | null,
  onEvent: (event: ProjectAgentsEvent) => void
): () => void {
  let disposed = false
  let unsubscribe: (() => void) | null = null
  client.subscribe(repo, onEvent).then(
    (subscription) => {
      if (disposed) {
        subscription.unsubscribe()
      } else {
        unsubscribe = subscription.unsubscribe
      }
    },
    () => {}
  )
  return () => {
    disposed = true
    unsubscribe?.()
  }
}
