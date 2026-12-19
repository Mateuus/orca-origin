// ORCA-ORIGIN: cliente tipado dos métodos `projectAgents.*` para a UI de "Agentes de projeto".
// Fala com o runtime que é dono do projeto: IPC local em projeto local/WSL e o runtime do
// servidor em projeto remoto (mesmo caminho de `callRuntimeRpc`). Contrato em
// src/shared/project-agents/README.md.
import type { z } from 'zod'
import { isProjectAgentEnvironment } from '../../../../shared/project-agents/project-agent-environment'
import type {
  ProjectAgentAliasesSnapshot,
  ProjectAgentInstructionChange,
  ProjectAgentLaunchPreview,
  ProjectAgentLaunchResult,
  ProjectAgentProfileDocument,
  ProjectAgentsEvent,
  ProjectAgentSessionView,
  ProjectAgentsSnapshot,
  ProjectAgentWriteResult
} from '../../../../shared/project-agents/project-agent-api-types'
import {
  PROJECT_AGENTS_METHODS as M,
  type ProjectAgentsAliasBindParams,
  type ProjectAgentsAliasUnbindParams,
  type ProjectAgentsCreateParams,
  type ProjectAgentsDeleteParams,
  type ProjectAgentsFallbackActionParams,
  type ProjectAgentsInstructionsApplyParams,
  type ProjectAgentsInstructionsPlanParams,
  type ProjectAgentsLaunchParams,
  type ProjectAgentsLaunchPreviewParams,
  type ProjectAgentsSaveParams,
  type ProjectAgentsSetOrchestratorParams,
  type ProjectAgentsSetProjectStateParams
} from '../../../../shared/project-agents/project-agent-rpc-schemas'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { callRuntimeRpc } from '../rpc/calls/runtime-rpc-call'
import { subscribeRuntimeRpc } from '../rpc/subscriptions/runtime-rpc-subscribe'

// Lançar pode acordar uma distro WSL e abrir o agente; o resto é leitura/escrita de poucos arquivos.
const LAUNCH_TIMEOUT_MS = 120_000
const DEFAULT_TIMEOUT_MS = 30_000

type In<T extends z.ZodType> = z.input<T>

function call<T>(
  target: RuntimeClientTarget,
  method: string,
  params?: unknown,
  timeoutMs = DEFAULT_TIMEOUT_MS
) {
  return callRuntimeRpc<T>(target, method, params, { timeoutMs })
}

async function callAliases(target: RuntimeClientTarget, method: string, params?: unknown) {
  const snapshot = await call<ProjectAgentAliasesSnapshot>(target, method, params)
  if (
    !snapshot ||
    !isProjectAgentEnvironment(snapshot.hostEnvironment) ||
    !Array.isArray(snapshot.environments) ||
    !Array.isArray(snapshot.aliases) ||
    !Array.isArray(snapshot.accounts)
  ) {
    throw new Error('The host returned an invalid project-agent accounts response.')
  }
  return snapshot
}

/** API da UI. `target` vem de `ipcOrRuntimeTargetForHostId(hostId do projeto)`. */
export function projectAgentsClient(target: RuntimeClientTarget) {
  return {
    snapshot: (repo: string) => call<ProjectAgentsSnapshot>(target, M.snapshot, { repo }),
    readProfile: (repo: string, agentId: string) =>
      call<ProjectAgentProfileDocument>(target, M.readProfile, { repo, agentId }),
    saveProfile: (params: In<typeof ProjectAgentsSaveParams>) =>
      call<ProjectAgentWriteResult>(target, M.saveProfile, params),
    createProfile: (params: In<typeof ProjectAgentsCreateParams>) =>
      call<ProjectAgentWriteResult>(target, M.createProfile, params),
    deleteProfile: (params: In<typeof ProjectAgentsDeleteParams>) =>
      call<{ deletedProfile: string | null }>(target, M.deleteProfile, params),
    setOrchestrator: (params: In<typeof ProjectAgentsSetOrchestratorParams>) =>
      call<{ routingHash: string }>(target, M.setOrchestrator, params),
    setProjectState: (params: In<typeof ProjectAgentsSetProjectStateParams>) =>
      call<{ ok: true }>(target, M.setProjectState, params),
    aliases: () => callAliases(target, M.aliases),
    aliasCreate: (name: string) => callAliases(target, M.aliasCreate, { name }),
    aliasDelete: (name: string) => callAliases(target, M.aliasDelete, { name }),
    aliasBind: (params: In<typeof ProjectAgentsAliasBindParams>) =>
      callAliases(target, M.aliasBind, params),
    aliasUnbind: (params: In<typeof ProjectAgentsAliasUnbindParams>) =>
      callAliases(target, M.aliasUnbind, params),
    launchPreview: (params: In<typeof ProjectAgentsLaunchPreviewParams>) =>
      call<ProjectAgentLaunchPreview>(target, M.launchPreview, params),
    launch: (params: In<typeof ProjectAgentsLaunchParams>) =>
      call<ProjectAgentLaunchResult>(target, M.launch, params, LAUNCH_TIMEOUT_MS),
    sessions: (repo: string) =>
      call<{ sessions: ProjectAgentSessionView[] }>(target, M.sessions, { repo }),
    fallbackAction: (params: In<typeof ProjectAgentsFallbackActionParams>) =>
      call<{ ok: true }>(target, M.fallbackAction, params, LAUNCH_TIMEOUT_MS),
    instructionsPlan: (params: In<typeof ProjectAgentsInstructionsPlanParams>) =>
      call<{ changes: ProjectAgentInstructionChange[] }>(target, M.instructionsPlan, params),
    instructionsApply: (params: In<typeof ProjectAgentsInstructionsApplyParams>) =>
      call<{ written: string[] }>(target, M.instructionsApply, params),
    /**
     * Avisa quando algo muda (perfis/roteamento do projeto, apelidos do host, sessões). O evento só
     * diz o que mudou; a UI recarrega com `snapshot`/`aliases`/`sessions`. Sem `repo`, recebe tudo.
     */
    subscribe: (
      repo: string | null,
      onEvent: (event: ProjectAgentsEvent) => void,
      onError: (error: unknown) => void = () => {}
    ) =>
      subscribeRuntimeRpc(target, M.subscribe, repo ? { repo } : {}, {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: o stream `projectAgents.subscribe` só emite ProjectAgentsEvent.
        onEvent: (result) => onEvent(result as ProjectAgentsEvent),
        onError,
        onClose: () => onEvent({ type: 'end' })
      })
  }
}

export type ProjectAgentsClient = ReturnType<typeof projectAgentsClient>
