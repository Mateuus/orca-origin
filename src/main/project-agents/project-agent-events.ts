// Avisos de mudança para o `projectAgents.subscribe`: a UI recarrega o que mudou.
import type { ProjectAgentsEvent } from '../../shared/project-agents/project-agent-api-types'

export type ProjectAgentsChange = Extract<ProjectAgentsEvent, { type: 'changed' }>

const listeners = new Set<(event: ProjectAgentsChange) => void>()

export function onProjectAgentsChanged(listener: (event: ProjectAgentsChange) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitProjectAgentsChanged(
  scope: ProjectAgentsChange['scope'],
  repoId: string | null,
  reason: string
): void {
  const event: ProjectAgentsChange = { type: 'changed', scope, repoId, reason }
  for (const listener of listeners) {
    try {
      listener(event)
    } catch (error) {
      console.warn('[project-agents] listener de mudança falhou:', error)
    }
  }
}
