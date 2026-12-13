// Operações do host: apelidos globais de conta (por ambiente) e a lista de sessões lançadas.
import type {
  ProjectAgentAliasesSnapshot,
  ProjectAgentSessionView
} from '../../shared/project-agents/project-agent-api-types'
import {
  bindProjectAgentAlias,
  createProjectAgentAlias,
  deleteProjectAgentAlias,
  unbindProjectAgentAlias,
  type ProjectAgentAliasMap
} from '../../shared/project-agents/project-agent-alias-settings'
import { hostProjectAgentEnvironment } from '../../shared/project-agents/project-agent-environment'
import type {
  ProjectAgentAccountProvider,
  ProjectAgentEnvironment
} from '../../shared/project-agents/project-agent-types'
import { listProjectAgentAccounts } from './project-agent-accounts'
import { emitProjectAgentsChanged } from './project-agent-events'
import type { ProjectAgentStatusRow } from './fallback/project-agent-fallback-controller'
import type { ProjectAgentDeps } from './project-agent-project'

export async function projectAgentAliases(
  deps: ProjectAgentDeps
): Promise<ProjectAgentAliasesSnapshot> {
  const hostEnvironment = hostProjectAgentEnvironment(deps.platform)
  const accounts = listProjectAgentAccounts(deps.settings(), hostEnvironment)
  const environments = [
    ...new Set([hostEnvironment, ...accounts.map((account) => account.environment)])
  ]
  const { aliases } = await deps.state.read()
  return {
    hostEnvironment,
    environments,
    aliases: Object.values(aliases).sort((a, b) => a.name.localeCompare(b.name)),
    accounts
  }
}

async function updateAliases(
  deps: ProjectAgentDeps,
  reason: string,
  change: (aliases: ProjectAgentAliasMap) => ProjectAgentAliasMap
): Promise<ProjectAgentAliasesSnapshot> {
  await deps.state.update((data) => ({ ...data, aliases: change(data.aliases) }))
  // Apelidos valem para todos os projetos do host: a UI de qualquer projeto recarrega.
  emitProjectAgentsChanged('aliases', null, reason)
  return projectAgentAliases(deps)
}

export function createAlias(
  deps: ProjectAgentDeps,
  name: string
): Promise<ProjectAgentAliasesSnapshot> {
  return updateAliases(deps, 'alias-create', (aliases) =>
    createProjectAgentAlias(aliases, name, Date.now())
  )
}

export function deleteAlias(
  deps: ProjectAgentDeps,
  name: string
): Promise<ProjectAgentAliasesSnapshot> {
  return updateAliases(deps, 'alias-delete', (aliases) => deleteProjectAgentAlias(aliases, name))
}

export function bindAlias(
  deps: ProjectAgentDeps,
  input: {
    name: string
    provider: ProjectAgentAccountProvider
    environment: ProjectAgentEnvironment
    accountId: string
  }
): Promise<ProjectAgentAliasesSnapshot> {
  // Só vincula conta que o Orca já gerencia neste host, provedor e ambiente.
  const accounts = listProjectAgentAccounts(
    deps.settings(),
    hostProjectAgentEnvironment(deps.platform)
  )
  const exists = accounts.some(
    (account) =>
      account.id === input.accountId &&
      account.provider === input.provider &&
      account.environment === input.environment
  )
  if (!exists) {
    throw new Error('Essa conta não está cadastrada no Orca para esse provedor e ambiente.')
  }
  return updateAliases(deps, 'alias-bind', (aliases) =>
    bindProjectAgentAlias(aliases, input, Date.now())
  )
}

export function unbindAlias(
  deps: ProjectAgentDeps,
  input: {
    name: string
    provider: ProjectAgentAccountProvider
    environment: ProjectAgentEnvironment
  }
): Promise<ProjectAgentAliasesSnapshot> {
  return updateAliases(deps, 'alias-unbind', (aliases) => unbindProjectAgentAlias(aliases, input))
}

/** Sessões lançadas pelos agentes do projeto, mais recentes primeiro, com o estado ao vivo. */
export async function projectAgentSessions(
  deps: ProjectAgentDeps,
  repoId: string,
  rows: readonly ProjectAgentStatusRow[]
): Promise<{ sessions: ProjectAgentSessionView[] }> {
  const { launches } = await deps.state.read()
  const sessions = launches
    .filter((record) => record.repoId === repoId)
    .map(({ worktreeSelector: _selector, task: _task, lastSignalAt: _signal, ...record }) => ({
      ...record,
      liveState:
        record.outcomeKind === 'terminal'
          ? (rows.find((row) => row.terminalHandle === record.handle)?.state ?? null)
          : null
    }))
    .sort((a, b) => b.launchedAt - a.launchedAt)
  return { sessions }
}
