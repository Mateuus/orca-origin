import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type { ProjectAgentAliasesSnapshot } from '../../../../../shared/project-agents/project-agent-api-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { projectAgentsClient } from '@/runtime/project-agents/runtime-project-agents-client'
import { useStableProjectAgentsTarget } from '../../project-agents/model/project-agents-target'
import { subscribeProjectAgentEvents } from '../../project-agents/model/project-agents-subscription'

export type ProjectAgentAliasesLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; snapshot: ProjectAgentAliasesSnapshot }

export type ProjectAgentAliasesClient = Pick<
  ReturnType<typeof projectAgentsClient>,
  'aliasCreate' | 'aliasDelete' | 'aliasBind' | 'aliasUnbind'
>

/**
 * Apelidos do host dono das contas. Cada operação devolve o estado novo, que substitui o da tela;
 * mudanças de outra janela chegam pela assinatura (`scope: 'aliases'`).
 */
export function useProjectAgentAliases(target: RuntimeClientTarget): {
  load: ProjectAgentAliasesLoad
  reload: () => void
  run: (
    operation: (client: ProjectAgentAliasesClient) => Promise<ProjectAgentAliasesSnapshot>
  ) => Promise<void>
} {
  const stableTarget = useStableProjectAgentsTarget(target)
  const client = useMemo(
    () => (stableTarget ? projectAgentsClient(stableTarget) : null),
    [stableTarget]
  )
  const [load, setLoad] = useState<ProjectAgentAliasesLoad>({ status: 'loading' })
  const generation = useRef(0)

  const reload = useCallback((): void => {
    if (!client) {
      return
    }
    const current = ++generation.current
    client.aliases().then(
      (snapshot) => {
        if (current === generation.current) {
          setLoad({ status: 'ready', snapshot })
        }
      },
      (error: unknown) => {
        if (current === generation.current) {
          setLoad((previous) =>
            // Com a lista na tela, uma releitura que falha não a apaga.
            previous.status === 'ready'
              ? previous
              : { status: 'error', message: errorMessage(error) }
          )
        }
      }
    )
  }, [client])

  useEffect(() => {
    setLoad({ status: 'loading' })
    reload()
  }, [reload])

  useEffect(() => {
    if (!client) {
      return
    }
    // Sem assinatura a lista ainda se atualiza depois de cada operação desta tela.
    return subscribeProjectAgentEvents(client, null, (event) => {
      if (event.type === 'changed' && event.scope === 'aliases') {
        reload()
      }
    })
  }, [client, reload])

  const run = useCallback(
    async (
      operation: (client: ProjectAgentAliasesClient) => Promise<ProjectAgentAliasesSnapshot>
    ): Promise<void> => {
      if (!client) {
        return
      }
      const snapshot = await operation(client)
      generation.current++
      setLoad({ status: 'ready', snapshot })
    },
    [client]
  )

  return { load, reload, run }
}
