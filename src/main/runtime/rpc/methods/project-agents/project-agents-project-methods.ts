// ORCA-ORIGIN: métodos `projectAgents.*` por projeto (agentes de projeto nativos do fork). Rodam
// no runtime do host do projeto, então funcionam igual em projeto local, WSL e servidor remoto.
import { defineMethod, notShared } from '../../core'
import { projectAgentsHost } from '../../../../project-agents/project-agent-service'
import {
  applyProjectAgentsInstructions,
  createProjectAgentProfile,
  deleteProjectAgentProfile,
  planProjectAgentsInstructions,
  projectAgentsSnapshot,
  readProjectAgentProfileDocument,
  saveProjectAgentProfile,
  setProjectAgentsOrchestrator,
  setProjectAgentsProjectState
} from '../../../../project-agents/project-agent-project-api'
import {
  PROJECT_AGENTS_METHODS as M,
  ProjectAgentsAgentParams,
  ProjectAgentsCreateParams,
  ProjectAgentsDeleteParams,
  ProjectAgentsInstructionsApplyParams,
  ProjectAgentsInstructionsPlanParams,
  ProjectAgentsRepoParams,
  ProjectAgentsSaveParams,
  ProjectAgentsSetOrchestratorParams,
  ProjectAgentsSetProjectStateParams
} from '../../../../../shared/project-agents/project-agent-rpc-schemas'

export const PROJECT_AGENTS_PROJECT_METHODS = [
  defineMethod({
    name: M.snapshot,
    ...notShared('workspace'),
    params: ProjectAgentsRepoParams,
    handler: (params, { runtime }) =>
      projectAgentsSnapshot(projectAgentsHost(runtime).deps, params.repo)
  }),
  defineMethod({
    name: M.readProfile,
    ...notShared('workspace'),
    params: ProjectAgentsAgentParams,
    handler: (params, { runtime }) =>
      readProjectAgentProfileDocument(projectAgentsHost(runtime).deps, params.repo, params.agentId)
  }),
  defineMethod({
    name: M.saveProfile,
    ...notShared('workspace'),
    params: ProjectAgentsSaveParams,
    handler: (params, { runtime }) =>
      saveProjectAgentProfile(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.createProfile,
    ...notShared('workspace'),
    params: ProjectAgentsCreateParams,
    handler: (params, { runtime }) =>
      createProjectAgentProfile(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.deleteProfile,
    ...notShared('workspace'),
    params: ProjectAgentsDeleteParams,
    handler: (params, { runtime }) =>
      deleteProjectAgentProfile(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.setOrchestrator,
    ...notShared('workspace'),
    params: ProjectAgentsSetOrchestratorParams,
    handler: (params, { runtime }) =>
      setProjectAgentsOrchestrator(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.setProjectState,
    ...notShared('workspace'),
    params: ProjectAgentsSetProjectStateParams,
    handler: (params, { runtime }) =>
      setProjectAgentsProjectState(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.instructionsPlan,
    ...notShared('workspace'),
    params: ProjectAgentsInstructionsPlanParams,
    handler: (params, { runtime }) =>
      planProjectAgentsInstructions(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.instructionsApply,
    ...notShared('workspace'),
    params: ProjectAgentsInstructionsApplyParams,
    handler: (params, { runtime }) =>
      applyProjectAgentsInstructions(projectAgentsHost(runtime).deps, params)
  })
]
