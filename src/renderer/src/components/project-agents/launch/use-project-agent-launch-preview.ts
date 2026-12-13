import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type {
  ProjectAgentLaunchPreview,
  ProjectAgentLaunchResult
} from '../../../../../shared/project-agents/project-agent-api-types'
import type {
  ProjectAgentSurface,
  ProjectAgentTarget
} from '../../../../../shared/project-agents/project-agent-types'

export type ProjectAgentLaunchRequest = {
  agentId: string
  surface: ProjectAgentSurface
  task?: string
  overrides?: Partial<ProjectAgentTarget>
}

/** O que o diálogo precisa do host; as fixtures trocam por stubs. */
export type ProjectAgentLaunchApi = {
  preview: (request: ProjectAgentLaunchRequest) => Promise<ProjectAgentLaunchPreview>
  launch: (
    request: ProjectAgentLaunchRequest & {
      worktree: string
      /** `draft`: o brief só preenche o compositor; o usuário envia. */
      promptDelivery: 'submit' | 'draft'
    }
  ) => Promise<ProjectAgentLaunchResult>
}

export type ProjectAgentLaunchPreviewState =
  | { status: 'loading'; last: ProjectAgentLaunchPreview | null }
  | { status: 'ready'; preview: ProjectAgentLaunchPreview }
  | { status: 'error'; message: string }

const TASK_DEBOUNCE_MS = 350

function lastPreview(state: ProjectAgentLaunchPreviewState): ProjectAgentLaunchPreview | null {
  if (state.status === 'ready') {
    return state.preview
  }
  return state.status === 'loading' ? state.last : null
}

/**
 * Refaz a prévia a cada escolha. A tarefa espera o usuário parar de digitar; durante a nova
 * leitura a prévia anterior continua na tela (sem piscar) até a resposta chegar.
 */
export function useProjectAgentLaunchPreview(
  api: ProjectAgentLaunchApi,
  request: ProjectAgentLaunchRequest
): { state: ProjectAgentLaunchPreviewState; retry: () => void } {
  const [state, setState] = useState<ProjectAgentLaunchPreviewState>({
    status: 'loading',
    last: null
  })
  const [task, setTask] = useState(request.task ?? '')
  const [attempt, setAttempt] = useState(0)
  const generation = useRef(0)
  const apiRef = useRef(api)
  const overridesRef = useRef(request.overrides)
  useEffect(() => {
    apiRef.current = api
    overridesRef.current = request.overrides
  }, [api, request.overrides])

  useEffect(() => {
    const timer = setTimeout(() => setTask(request.task ?? ''), TASK_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [request.task])

  const overridesKey = JSON.stringify(request.overrides ?? null)
  const { agentId, surface } = request
  useEffect(() => {
    const current = ++generation.current
    setState((previous) => ({ status: 'loading', last: lastPreview(previous) }))
    // A chave em JSON é a dependência; o objeto vem do ref, atualizado no efeito acima.
    const overrides = overridesRef.current
    apiRef.current
      .preview({
        agentId,
        surface,
        ...(task.trim() ? { task } : {}),
        ...(overrides ? { overrides } : {})
      })
      .then(
        (preview) => {
          if (current === generation.current) {
            setState({ status: 'ready', preview })
          }
        },
        (error: unknown) => {
          if (current === generation.current) {
            setState({ status: 'error', message: errorMessage(error) })
          }
        }
      )
  }, [agentId, surface, task, overridesKey, attempt])

  useEffect(
    () => () => {
      generation.current++
    },
    []
  )

  return { state, retry: () => setAttempt((value) => value + 1) }
}
