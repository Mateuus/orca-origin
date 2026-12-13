// Contas gerenciadas do host vistas pelos agentes de projeto: só id, e-mail, nome dado pelo
// usuário, ambiente e se está selecionada. Caminhos de perfil e credenciais nunca saem daqui.
import { getManagedAccountDisplayName } from '../../shared/agent-accounts/managed-account-display-names'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type {
  ProjectAgentAccount,
  ProjectAgentAccountProvider,
  ProjectAgentEnvironment
} from '../../shared/project-agents/project-agent-types'

export type ProjectAgentAccountSettings = Partial<
  Pick<
    GlobalSettings,
    | 'claudeManagedAccounts'
    | 'activeClaudeManagedAccountId'
    | 'activeClaudeManagedAccountIdsByRuntime'
    | 'codexManagedAccounts'
    | 'activeCodexManagedAccountId'
    | 'activeCodexManagedAccountIdsByRuntime'
    | 'managedAccountDisplayNames'
  >
>

type RawAccount = {
  id: string
  email: string
  runtime: 'host' | 'wsl' | undefined
  wslDistro: string | null | undefined
  signedOutAt: number | undefined
}

type Selection = { host: string | null; wsl: Record<string, string | null> } | undefined

function toAccounts(
  provider: ProjectAgentAccountProvider,
  raw: readonly RawAccount[],
  selection: Selection,
  legacyHostId: string | null | undefined,
  settings: ProjectAgentAccountSettings,
  hostEnvironment: ProjectAgentEnvironment
): ProjectAgentAccount[] {
  return raw.map((account) => {
    const distro = account.runtime === 'wsl' ? account.wslDistro?.trim() : null
    const environment: ProjectAgentEnvironment = distro ? `wsl:${distro}` : hostEnvironment
    const selected = distro
      ? selection?.wsl?.[distro] === account.id
      : (selection?.host ?? legacyHostId ?? null) === account.id
    return {
      id: account.id,
      provider,
      email: account.email,
      displayName:
        getManagedAccountDisplayName(settings.managedAccountDisplayNames, provider, account.id) ??
        null,
      environment,
      selected,
      signedOut: account.signedOutAt !== undefined
    }
  })
}

export function listProjectAgentAccounts(
  settings: ProjectAgentAccountSettings,
  hostEnvironment: ProjectAgentEnvironment
): ProjectAgentAccount[] {
  const claude = (settings.claudeManagedAccounts ?? []).map((account) => ({
    id: account.id,
    email: account.email,
    runtime: account.managedAuthRuntime,
    wslDistro: account.wslDistro,
    signedOutAt: account.signedOutAt
  }))
  const codex = (settings.codexManagedAccounts ?? []).map((account) => ({
    id: account.id,
    email: account.email,
    runtime: account.managedHomeRuntime,
    wslDistro: account.wslDistro,
    signedOutAt: account.signedOutAt
  }))
  return [
    ...toAccounts(
      'claude',
      claude,
      settings.activeClaudeManagedAccountIdsByRuntime,
      settings.activeClaudeManagedAccountId,
      settings,
      hostEnvironment
    ),
    ...toAccounts(
      'codex',
      codex,
      settings.activeCodexManagedAccountIdsByRuntime,
      settings.activeCodexManagedAccountId,
      settings,
      hostEnvironment
    )
  ]
}
