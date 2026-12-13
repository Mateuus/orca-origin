import type { ProjectAgentProfileDocument } from '../../../../../shared/project-agents/project-agent-api-types'
import {
  isValidProjectAgentId,
  projectAgentProfilePath
} from '../../../../../shared/project-agents/project-agent-ids'
import { derivedProjectAgentRouting } from '../../../../../shared/project-agents/project-agent-routing'
import type {
  ProjectAgentRouting,
  ProjectAgentTarget
} from '../../../../../shared/project-agents/project-agent-types'
import type { ProjectAgentsClient } from '@/runtime/project-agents/runtime-project-agents-client'

type CreateParams = Parameters<ProjectAgentsClient['createProfile']>[0]
type SaveParams = Parameters<ProjectAgentsClient['saveProfile']>[0]

/** O formulário do editor: perfil (`.md`) e roteamento editados juntos, salvos com os hashes lidos. */
export type ProjectAgentDraft = {
  mode: 'create' | 'edit'
  agentId: string
  /** O usuário digitou o id; o nome deixa de gerá-lo. */
  idTouched: boolean
  name: string
  description: string
  body: string
  routing: ProjectAgentRouting
}

export type ProjectAgentIdProblem = 'empty' | 'invalid' | 'taken'

export function newProjectAgentDraft(): ProjectAgentDraft {
  return {
    mode: 'create',
    agentId: '',
    idTouched: false,
    name: '',
    description: '',
    body: '',
    routing: derivedProjectAgentRouting('', null)
  }
}

export function draftFromProfileDocument(document: ProjectAgentProfileDocument): ProjectAgentDraft {
  return {
    mode: 'edit',
    agentId: document.agentId,
    idTouched: true,
    name: document.profile.name ?? '',
    description: document.profile.description ?? '',
    body: document.body,
    routing: document.routing
  }
}

/** "Revisor de backend" -> "revisor-de-backend": só o que o id aceita, sem acento. */
export function slugifyProjectAgentId(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/-+$/, '')
    .slice(0, 80)
}

export function projectAgentIdProblem(
  draft: Pick<ProjectAgentDraft, 'mode' | 'agentId'>,
  existingIds: readonly string[]
): ProjectAgentIdProblem | null {
  if (draft.mode === 'edit') {
    return null
  }
  const id = draft.agentId.trim()
  if (!id) {
    return 'empty'
  }
  if (!isValidProjectAgentId(id)) {
    return 'invalid'
  }
  return existingIds.includes(id) ? 'taken' : null
}

const blankToNull = (value: string | null): string | null => {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

function cleanTarget(target: ProjectAgentTarget): ProjectAgentTarget {
  return { ...target, model: blankToNull(target.model), effort: blankToNull(target.effort) }
}

/** O roteamento como vai para o disco: campos vazios viram `null` e o perfil aponta para o id. */
export function routingFromDraft(draft: ProjectAgentDraft): ProjectAgentRouting {
  const agentId = draft.agentId.trim()
  return {
    ...draft.routing,
    profile: draft.mode === 'create' ? projectAgentProfilePath(agentId) : draft.routing.profile,
    primary: cleanTarget(draft.routing.primary),
    fallback: {
      ...draft.routing.fallback,
      alternatives: draft.routing.fallback.alternatives.map(cleanTarget)
    }
  }
}

export function createParamsFromDraft(
  repo: string,
  draft: ProjectAgentDraft,
  routingHash: string | null
): CreateParams {
  return {
    repo,
    agentId: draft.agentId.trim(),
    name: draft.name.trim(),
    description: draft.description.trim(),
    body: draft.body,
    routing: routingFromDraft(draft),
    expectedRoutingHash: routingHash
  }
}

/**
 * Salvar manda só o que mudou (null = nada mudou): campo intacto fica fora, para o `.md` não
 * ganhar linhas vazias. Perfil e roteamento vão com o hash da leitura que abriu o editor.
 */
export function saveParamsFromDraft(
  repo: string,
  draft: ProjectAgentDraft,
  document: ProjectAgentProfileDocument
): SaveParams | null {
  const name = draft.name.trim()
  const description = draft.description.trim()
  const profileChanges = {
    ...(name !== (document.profile.name ?? '') ? { name } : {}),
    ...(description !== (document.profile.description ?? '') ? { description } : {}),
    ...(draft.body !== document.body ? { body: draft.body } : {})
  }
  const profileHash = document.profile.hash
  const profileChanged = Object.keys(profileChanges).length > 0
  const routing = routingFromDraft(draft)
  const routingChanged = JSON.stringify(routing) !== JSON.stringify(document.routing)
  if ((!profileChanged || profileHash === null) && !routingChanged) {
    return null
  }
  return {
    repo,
    agentId: draft.agentId,
    ...(profileChanged && profileHash !== null
      ? { profile: { ...profileChanges, expectedHash: profileHash } }
      : {}),
    ...(routingChanged ? { routing: { entry: routing, expectedHash: document.routingHash } } : {})
  }
}
