import type {
  ProjectAgentAccount,
  ProjectAgentAlias,
  ProjectAgentEnvironment,
  ProjectAgentProvider
} from '../../../../../shared/project-agents/project-agent-types'

/**
 * A conta que um apelido (ou a seleção global, sem apelido) indica neste ambiente, só para mostrar.
 * Quem decide no lançamento é o host; aqui não há fallback: vínculo ausente = null.
 */
export function projectAgentAccountFor({
  accounts,
  aliases,
  alias,
  provider,
  environment
}: {
  accounts: readonly ProjectAgentAccount[]
  aliases: readonly ProjectAgentAlias[]
  alias: string | null
  provider: ProjectAgentProvider
  environment: ProjectAgentEnvironment
}): ProjectAgentAccount | null {
  if (provider === 'gemini') {
    return null
  }
  const inEnvironment = (account: ProjectAgentAccount): boolean =>
    account.provider === provider && account.environment === environment
  if (alias === null) {
    return accounts.find((account) => inEnvironment(account) && account.selected) ?? null
  }
  const accountId = aliases.find((entry) => entry.name === alias)?.bindings[provider]?.[environment]
  if (!accountId) {
    return null
  }
  return accounts.find((account) => account.id === accountId && inEnvironment(account)) ?? null
}
