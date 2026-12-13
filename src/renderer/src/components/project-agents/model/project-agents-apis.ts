import type { ProjectAgentsClient } from '@/runtime/project-agents/runtime-project-agents-client'
import type { ProjectAgentEditorApi } from '../editor/use-project-agent-editor'
import type { ProjectAgentLaunchApi } from '../launch/use-project-agent-launch-preview'
import type { ProjectAgentInstructionsApi } from '../setup/ProjectAgentInstructionsDialog'
import { createParamsFromDraft, saveParamsFromDraft } from './project-agent-draft'

// Os componentes recebem estas APIs pequenas em vez do cliente: assim as fixtures trocam o host
// por stubs, e cada chamada já leva o projeto e o hash certo.

export function projectAgentEditorApi(
  client: ProjectAgentsClient,
  repoId: string,
  /** Hash do roteamento no snapshot atual: o create falha se outro processo mexeu nele. */
  routingHash: () => string | null
): ProjectAgentEditorApi {
  return {
    load: (agentId) => client.readProfile(repoId, agentId),
    create: (draft) => client.createProfile(createParamsFromDraft(repoId, draft, routingHash())),
    save: async (draft, document) => {
      const params = saveParamsFromDraft(repoId, draft, document)
      return params ? client.saveProfile(params) : null
    }
  }
}

export function projectAgentLaunchApi(
  client: ProjectAgentsClient,
  repoId: string
): ProjectAgentLaunchApi {
  return {
    preview: (request) => client.launchPreview({ repo: repoId, ...request }),
    launch: (request) => client.launch({ repo: repoId, ...request })
  }
}

export function projectAgentInstructionsApi(
  client: ProjectAgentsClient,
  repoId: string
): ProjectAgentInstructionsApi {
  return {
    plan: async (createMissingFiles) =>
      (await client.instructionsPlan({ repo: repoId, createMissingFiles })).changes,
    apply: async (createMissingFiles, expected) =>
      (await client.instructionsApply({ repo: repoId, createMissingFiles, expected })).written
  }
}
