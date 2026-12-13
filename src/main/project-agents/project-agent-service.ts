// Serviço dos agentes de projeto no host que roda o runtime (desktop ou servidor remoto). Liga
// as operações às peças do Orca: store (repos e contas), hooks de status, guarda do WSL e o
// `agent.launch` em processo. Criado na primeira chamada: sem uso, nada roda.
import { getRepoDialableSshTargetId } from '../../shared/execution-host/execution-host'
import { agentHookServer } from '../agent-hooks/server/agent-hook-server'
import { claudeLimitLine } from '../claude/structured/journal/claude-limit-line'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  guardWslUncPathAccess,
  WslDistroStoppedError,
  WslDistroUnverifiableError
} from '../wsl/filesystem/wsl-unc-access-gate'
import { ProjectAgentFallbackController } from './fallback/project-agent-fallback-controller'
import { hostProjectAgentAccountPin } from './launch/project-agent-account-pin'
import type { ProjectAgentLaunchDeps } from './launch/project-agent-launcher'
import { ProjectAgentHostState } from './project-agent-host-state'
import { ProjectAgentUnavailableError } from './project-agent-project'

export type ProjectAgentsHost = {
  deps: ProjectAgentLaunchDeps
  fallback: ProjectAgentFallbackController
}

let host: { key: string; value: ProjectAgentsHost } | null = null

async function guardedAccess<T>(path: string, wake: boolean, run: () => Promise<T>): Promise<T> {
  try {
    return await guardWslUncPathAccess(path, run, { wake })
  } catch (error) {
    if (error instanceof WslDistroStoppedError || error instanceof WslDistroUnverifiableError) {
      throw new ProjectAgentUnavailableError(
        'wsl-distro-stopped',
        'A distro WSL do projeto está parada; abra o projeto ou inicie um agente para acordá-la.'
      )
    }
    throw error
  }
}

function runtimeCaller(runtime: OrcaRuntimeService): ProjectAgentLaunchDeps['callRuntime'] {
  let call: ((method: string, params: unknown) => Promise<unknown>) | null = null
  return async (method, params) => {
    if (!call) {
      // Import tardio: o registro de métodos importa este módulo (grupo `projectAgents.`).
      const [{ pluginRuntimeRpc }, { DEFAULT_RPC_DISPATCH_CONFIG }] = await Promise.all([
        import('../plugins/runtime/plugin-runtime-rpc'),
        import('../runtime/rpc/methods/eager-rpc-method-registry')
      ])
      const rpc = pluginRuntimeRpc(
        runtime,
        DEFAULT_RPC_DISPATCH_CONFIG.methods,
        DEFAULT_RPC_DISPATCH_CONFIG.lazyGroups
      )
      call = (name, value) => rpc(name, value)
    }
    return call(method, params)
  }
}

/** O serviço do host deste runtime (um por pasta de perfil do Orca). */
export function projectAgentsHost(runtime: OrcaRuntimeService): ProjectAgentsHost {
  const store = runtime.requireStore()
  const directory = store.getProfileStorageDirectory?.() ?? getCanonicalUserDataPath()
  if (host?.key === directory) {
    return host.value
  }
  host?.value.fallback.stop()
  const deps: ProjectAgentLaunchDeps = {
    platform: process.platform,
    state: new ProjectAgentHostState(directory),
    settings: () => store.getSettings(),
    resolveRepo: (repoId) => {
      const repo = store.getRepo(repoId)
      if (!repo) {
        throw new Error('repo_not_found')
      }
      return { id: repo.id, path: repo.path, sshTargetId: getRepoDialableSshTargetId(repo) }
    },
    access: guardedAccess,
    accountPin: hostProjectAgentAccountPin({ platform: process.platform }),
    callRuntime: runtimeCaller(runtime)
  }
  const fallback = new ProjectAgentFallbackController({
    ...deps,
    statusRows: () => agentHookServer.getStatusSnapshot(),
    subscribeStatus: (listener) => agentHookServer.subscribeEnrichedStatus(() => listener()),
    parseReset: (text, at) => claudeLimitLine(text, at)?.resetsAt ?? null
  })
  fallback.start()
  host = { key: directory, value: { deps, fallback } }
  return host.value
}
