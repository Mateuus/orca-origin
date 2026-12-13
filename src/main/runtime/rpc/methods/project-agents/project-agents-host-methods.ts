// ORCA-ORIGIN: métodos `projectAgents.*` do host (apelidos, lançamento, sessões, fallback e o
// stream de mudanças). Ver src/shared/project-agents/README.md.
import { defineMethod, defineStreamingMethod, notShared } from '../../core'
import { agentHookServer } from '../../../../agent-hooks/server/agent-hook-server'
import { projectAgentsHost } from '../../../../project-agents/project-agent-service'
import { onProjectAgentsChanged } from '../../../../project-agents/project-agent-events'
import {
  bindAlias,
  createAlias,
  deleteAlias,
  projectAgentAliases,
  projectAgentSessions,
  unbindAlias
} from '../../../../project-agents/project-agent-host-api'
import {
  launchProjectAgent,
  previewProjectAgentLaunch
} from '../../../../project-agents/launch/project-agent-launcher'
import {
  PROJECT_AGENTS_METHODS as M,
  ProjectAgentsAliasBindParams,
  ProjectAgentsAliasParams,
  ProjectAgentsAliasUnbindParams,
  ProjectAgentsFallbackActionParams,
  ProjectAgentsLaunchParams,
  ProjectAgentsLaunchPreviewParams,
  ProjectAgentsRepoParams,
  ProjectAgentsSubscribeParams
} from '../../../../../shared/project-agents/project-agent-rpc-schemas'

let subscriptionSeq = 0

export const PROJECT_AGENTS_HOST_METHODS = [
  defineMethod({
    name: M.aliases,
    ...notShared('workspace'),
    params: null,
    handler: (_params, { runtime }) => projectAgentAliases(projectAgentsHost(runtime).deps)
  }),
  defineMethod({
    name: M.aliasCreate,
    ...notShared('workspace'),
    params: ProjectAgentsAliasParams,
    handler: (params, { runtime }) => createAlias(projectAgentsHost(runtime).deps, params.name)
  }),
  defineMethod({
    name: M.aliasDelete,
    ...notShared('workspace'),
    params: ProjectAgentsAliasParams,
    handler: (params, { runtime }) => deleteAlias(projectAgentsHost(runtime).deps, params.name)
  }),
  defineMethod({
    name: M.aliasBind,
    ...notShared('workspace'),
    params: ProjectAgentsAliasBindParams,
    handler: (params, { runtime }) => bindAlias(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.aliasUnbind,
    ...notShared('workspace'),
    params: ProjectAgentsAliasUnbindParams,
    handler: (params, { runtime }) => unbindAlias(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.launchPreview,
    ...notShared('workspace'),
    params: ProjectAgentsLaunchPreviewParams,
    handler: (params, { runtime }) =>
      previewProjectAgentLaunch(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.launch,
    ...notShared('workspace'),
    params: ProjectAgentsLaunchParams,
    handler: (params, { runtime }) => launchProjectAgent(projectAgentsHost(runtime).deps, params)
  }),
  defineMethod({
    name: M.sessions,
    ...notShared('workspace'),
    params: ProjectAgentsRepoParams,
    handler: (params, { runtime }) =>
      projectAgentSessions(
        projectAgentsHost(runtime).deps,
        params.repo,
        agentHookServer.getStatusSnapshot()
      )
  }),
  defineMethod({
    name: M.fallbackAction,
    ...notShared('workspace'),
    params: ProjectAgentsFallbackActionParams,
    handler: async (params, { runtime }) => {
      const { fallback } = projectAgentsHost(runtime)
      await (params.action === 'retry'
        ? fallback.retry(params.recordId)
        : fallback.dismiss(params.recordId))
      return { ok: true as const }
    }
  }),
  defineStreamingMethod({
    name: M.subscribe,
    ...notShared('workspace'),
    params: ProjectAgentsSubscribeParams,
    handler: async (params, { runtime, connectionId }, emit) => {
      // Liga o serviço (e a fila de fallback) já na primeira assinatura da UI.
      projectAgentsHost(runtime)
      const repo = params?.repo
      await new Promise<void>((resolve) => {
        const unsubscribe = onProjectAgentsChanged((event) => {
          if (!repo || event.repoId === null || event.repoId === repo) {
            emit(event)
          }
        })
        const subscriptionId = `project-agents-${connectionId ?? 'inproc'}-${++subscriptionSeq}`
        runtime.registerSubscriptionCleanup(
          subscriptionId,
          () => {
            unsubscribe()
            emit({ type: 'end' })
            resolve()
          },
          connectionId
        )
        emit({ type: 'ready', subscriptionId })
      })
    }
  })
]
