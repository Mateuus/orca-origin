import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type {
  ProjectAgentProfileDocument,
  ProjectAgentWriteResult
} from '../../../../../shared/project-agents/project-agent-api-types'
import type { ProjectAgentRouting } from '../../../../../shared/project-agents/project-agent-types'
import {
  draftFromProfileDocument,
  newProjectAgentDraft,
  slugifyProjectAgentId,
  type ProjectAgentDraft
} from '../model/project-agent-draft'
import {
  projectAgentWriteFailure,
  type ProjectAgentWriteFailure
} from '../model/project-agent-errors'
import { runThenSettle } from '@/lib/project-agents/run-then-settle'

export type ProjectAgentEditorRequest = { mode: 'create' } | { mode: 'edit'; agentId: string }

/** O que o editor precisa do host; as fixtures trocam por stubs. */
export type ProjectAgentEditorApi = {
  load: (agentId: string) => Promise<ProjectAgentProfileDocument>
  create: (draft: ProjectAgentDraft) => Promise<ProjectAgentWriteResult>
  /** null = nada mudou, nada foi escrito. */
  save: (
    draft: ProjectAgentDraft,
    document: ProjectAgentProfileDocument
  ) => Promise<ProjectAgentWriteResult | null>
}

export type ProjectAgentEditorPhase =
  | { kind: 'loading' }
  | { kind: 'load-error'; message: string }
  | { kind: 'ready'; document: ProjectAgentProfileDocument | null; draft: ProjectAgentDraft }

function initialPhase(request: ProjectAgentEditorRequest): ProjectAgentEditorPhase {
  return request.mode === 'create'
    ? { kind: 'ready', document: null, draft: newProjectAgentDraft() }
    : { kind: 'loading' }
}

/**
 * Estado do editor de um agente. Monte com `key` por pedido: cada abertura começa do zero.
 * O documento lido guarda os hashes; salvar com eles é o que detecta edição externa do `.md`.
 */
export function useProjectAgentEditor(
  request: ProjectAgentEditorRequest,
  api: ProjectAgentEditorApi
): {
  phase: ProjectAgentEditorPhase
  saving: boolean
  failure: ProjectAgentWriteFailure | null
  update: (patch: Partial<ProjectAgentDraft>) => void
  updateRouting: (patch: Partial<ProjectAgentRouting>) => void
  reload: () => void
  submit: () => Promise<string | null>
} {
  const [phase, setPhase] = useState<ProjectAgentEditorPhase>(() => initialPhase(request))
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<ProjectAgentWriteFailure | null>(null)
  const apiRef = useRef(api)
  useEffect(() => {
    apiRef.current = api
  }, [api])
  const generation = useRef(0)
  const agentId = request.mode === 'edit' ? request.agentId : null

  const reload = useCallback((): void => {
    if (agentId === null) {
      return
    }
    const current = ++generation.current
    setPhase({ kind: 'loading' })
    setFailure(null)
    apiRef.current.load(agentId).then(
      (document) => {
        if (current === generation.current) {
          setPhase({ kind: 'ready', document, draft: draftFromProfileDocument(document) })
        }
      },
      (error: unknown) => {
        if (current === generation.current) {
          setPhase({ kind: 'load-error', message: errorMessage(error) })
        }
      }
    )
  }, [agentId])

  useEffect(() => {
    reload()
    const generationRef = generation
    return () => {
      // Por que: uma leitura que chega depois de fechar não pode reabrir estado.
      generationRef.current++
    }
  }, [reload])

  const update = useCallback((patch: Partial<ProjectAgentDraft>): void => {
    setPhase((previous) => {
      if (previous.kind !== 'ready') {
        return previous
      }
      const draft = { ...previous.draft, ...patch }
      // No create, o id acompanha o nome até o usuário mexer nele.
      if (draft.mode === 'create' && !draft.idTouched && patch.name !== undefined) {
        draft.agentId = slugifyProjectAgentId(patch.name)
      }
      return { ...previous, draft }
    })
  }, [])

  const updateRouting = useCallback((patch: Partial<ProjectAgentRouting>): void => {
    setPhase((previous) =>
      previous.kind === 'ready'
        ? {
            ...previous,
            draft: { ...previous.draft, routing: { ...previous.draft.routing, ...patch } }
          }
        : previous
    )
  }, [])

  const submit = useCallback(async (): Promise<string | null> => {
    if (phase.kind !== 'ready') {
      return null
    }
    setSaving(true)
    setFailure(null)
    return runThenSettle(
      async () => {
        try {
          await (phase.document === null
            ? apiRef.current.create(phase.draft)
            : apiRef.current.save(phase.draft, phase.document))
          return phase.draft.agentId.trim()
        } catch (error) {
          setFailure(projectAgentWriteFailure(error))
          return null
        }
      },
      () => {
        setSaving(false)
      }
    )
  }, [phase])

  return { phase, saving, failure, update, updateRouting, reload, submit }
}
