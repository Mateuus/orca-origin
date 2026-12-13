import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import type { ProjectAgentAccount } from '../../../../../shared/project-agents/project-agent-types'
import type { Translate } from '@/i18n/use-translate'
import {
  projectAgentAccountModeLabel,
  projectAgentAccountName,
  projectAgentProviderLabel,
  projectAgentSurfaceLabel
} from '../model/project-agent-labels'

export function projectAgentDisplayName(agent: ProjectAgentView): string {
  return agent.routing.displayName ?? agent.profile.name ?? agent.id
}

/** "Claude · opus" e a superfície à parte, para a coluna Execução. */
export function projectAgentExecutionLabel(
  t: Translate,
  agent: ProjectAgentView
): { primary: string; secondary: string } {
  const target = agent.routing.primary
  const provider = projectAgentProviderLabel(target.provider)
  return {
    primary: target.model ? `${provider} · ${target.model}` : provider,
    secondary: projectAgentSurfaceLabel(t, target.surface)
  }
}

/** Apelido e conta resolvida; sem apelido, como a conta será escolhida. */
export function projectAgentAccountLabel(
  t: Translate,
  agent: ProjectAgentView,
  accounts: readonly ProjectAgentAccount[]
): { primary: string; secondary: string | null } {
  const alias = agent.routing.primary.accountAlias
  const accountId = agent.resolved?.accountId ?? null
  const account = accountId ? accounts.find((entry) => entry.id === accountId) : undefined
  const accountName = account ? projectAgentAccountName(account) : null
  if (alias) {
    return { primary: alias, secondary: accountName }
  }
  return {
    primary: agent.resolved
      ? projectAgentAccountModeLabel(t, agent.resolved.accountMode)
      : t('projectAgents.account.none', 'No account'),
    secondary: accountName
  }
}

/** Abre o lançamento quando o perfil existe e pelo menos uma superfície resolve. */
export function projectAgentCanLaunch(agent: ProjectAgentView): boolean {
  return agent.profile.exists && (agent.surfaces.chat.ok || agent.surfaces.terminal.ok)
}

/** Orquestrador padrão primeiro, depois pelo nome mostrado. */
export function sortProjectAgents(agents: readonly ProjectAgentView[]): ProjectAgentView[] {
  return [...agents].sort((left, right) => {
    if (left.isDefaultOrchestrator !== right.isDefaultOrchestrator) {
      return left.isDefaultOrchestrator ? -1 : 1
    }
    return projectAgentDisplayName(left).localeCompare(projectAgentDisplayName(right))
  })
}
