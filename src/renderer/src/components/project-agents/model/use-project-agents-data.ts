import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type {
  ProjectAgentAliasesSnapshot,
  ProjectAgentSessionView,
  ProjectAgentsSnapshot
} from '../../../../../shared/project-agents/project-agent-api-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import {
  projectAgentsClient,
  type ProjectAgentsClient
} from '@/runtime/project-agents/runtime-project-agents-client'
import { useTranslate } from '@/i18n/use-translate'
import { subscribeProjectAgentEvents } from './project-agents-subscription'
import { projectAgentsTargetForRepo, useStableProjectAgentsTarget } from './project-agents-target'
import { runThenSettle } from '@/lib/project-agents/run-then-settle'

export type ProjectAgentsLoadState =
  | { status: 'no-project' }
  /** Projeto aberto por SSH direto: não há runtime que leia os arquivos dele. */
  | { status: 'unroutable' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; snapshot: ProjectAgentsSnapshot }

export type ProjectAgentsData = {
  load: ProjectAgentsLoadState
  sessions: readonly ProjectAgentSessionView[]
  aliases: ProjectAgentAliasesSnapshot | null
  refreshing: boolean
  client: ProjectAgentsClient | null
  /** Recarrega tudo; `user` mostra o giro do botão e avisa se falhar com dados na tela. */
  reload: (mode?: 'user' | 'silent') => void
}

const NO_SESSIONS: readonly ProjectAgentSessionView[] = []

/**
 * Snapshot, sessões e apelidos do projeto, ao vivo: assina `projectAgents.subscribe` e relê ao
 * focar a janela, porque editar o `.md` fora do Orca não gera evento.
 */
export function useProjectAgentsData(repo: Repo | null): ProjectAgentsData {
  const t = useTranslate()
  const target = useStableProjectAgentsTarget(repo ? projectAgentsTargetForRepo(repo) : null)
  const repoId = repo?.id ?? null
  const client = useMemo(() => (target ? projectAgentsClient(target) : null), [target])
  const [load, setLoad] = useState<ProjectAgentsLoadState>({ status: 'loading' })
  const [sessions, setSessions] = useState<readonly ProjectAgentSessionView[]>(NO_SESSIONS)
  const [aliases, setAliases] = useState<ProjectAgentAliasesSnapshot | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const snapshotGeneration = useRef(0)
  const sessionsGeneration = useRef(0)
  const hasSnapshotRef = useRef(false)
  useEffect(() => {
    hasSnapshotRef.current = load.status === 'ready'
  }, [load])
  const refreshFailedLabel = t(
    'projectAgents.page.refreshFailed',
    'Could not refresh project agents'
  )

  const reloadSnapshot = useCallback(
    async (mode: 'initial' | 'silent' | 'user'): Promise<void> => {
      if (!client || !repoId) {
        return
      }
      const generation = ++snapshotGeneration.current
      if (mode === 'user') {
        setRefreshing(true)
      }
      await runThenSettle(
        async () => {
          try {
            const [snapshot, nextAliases] = await Promise.all([
              client.snapshot(repoId),
              // Sem apelidos o resto da página ainda funciona; o seletor de conta só fica vazio.
              client.aliases().catch(() => null)
            ])
            if (generation === snapshotGeneration.current) {
              setLoad({ status: 'ready', snapshot })
              setAliases(nextAliases)
            }
          } catch (error) {
            if (generation !== snapshotGeneration.current) {
              return
            }
            // Com dados na tela, uma releitura que falha não os apaga; só o pedido do usuário avisa.
            if (hasSnapshotRef.current && mode !== 'initial') {
              if (mode === 'user') {
                toast.error(refreshFailedLabel, { description: errorMessage(error) })
              }
              return
            }
            setLoad({ status: 'error', message: errorMessage(error) })
          }
        },
        () => {
          if (generation === snapshotGeneration.current) {
            setRefreshing(false)
          }
        }
      )
    },
    [client, repoId, refreshFailedLabel]
  )

  const reloadSessions = useCallback(async (): Promise<void> => {
    if (!client || !repoId) {
      return
    }
    const generation = ++sessionsGeneration.current
    try {
      const result = await client.sessions(repoId)
      if (generation === sessionsGeneration.current) {
        setSessions(result.sessions)
      }
    } catch {
      // As sessões são secundárias: a lista anterior fica até a próxima leitura dar certo.
    }
  }, [client, repoId])

  useEffect(() => {
    snapshotGeneration.current += 1
    sessionsGeneration.current += 1
    setSessions(NO_SESSIONS)
    setAliases(null)
    setRefreshing(false)
    if (!repoId) {
      setLoad({ status: 'no-project' })
      return
    }
    if (!client) {
      setLoad({ status: 'unroutable' })
      return
    }
    setLoad({ status: 'loading' })
    void reloadSnapshot('initial')
    void reloadSessions()
  }, [client, repoId, reloadSnapshot, reloadSessions])

  useEffect(() => {
    if (!client || !repoId) {
      return
    }
    // Sem assinatura a página ainda relê ao focar e no botão de atualizar.
    return subscribeProjectAgentEvents(client, repoId, (event) => {
      if (event.type !== 'changed') {
        return
      }
      if (event.scope === 'sessions') {
        void reloadSessions()
        return
      }
      // Apelidos mudam a resolução das contas: o snapshot inteiro precisa ser relido.
      void reloadSnapshot('silent')
    })
  }, [client, repoId, reloadSnapshot, reloadSessions])

  useEffect(() => {
    const onFocus = (): void => {
      void reloadSnapshot('silent')
      void reloadSessions()
    }
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        onFocus()
      }
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [reloadSnapshot, reloadSessions])

  const reload = useCallback(
    (mode: 'user' | 'silent' = 'user') => {
      void reloadSnapshot(mode)
      void reloadSessions()
    },
    [reloadSnapshot, reloadSessions]
  )

  return { load, sessions, aliases, refreshing, client, reload }
}
