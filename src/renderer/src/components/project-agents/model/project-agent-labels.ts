import type {
  ProjectAgentSessionStatus,
  ProjectAgentsSnapshot
} from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentEnvironmentLabel } from '../../../../../shared/project-agents/project-agent-environment'
import type { ProjectAgentAccountMode } from '../../../../../shared/project-agents/project-agent-resolver'
import type {
  ProjectAgentAccount,
  ProjectAgentProvider,
  ProjectAgentRole,
  ProjectAgentState,
  ProjectAgentSurface
} from '../../../../../shared/project-agents/project-agent-types'
import type { Translate } from '@/i18n/use-translate'

const PROVIDER_LABELS: Record<ProjectAgentProvider, string> = {
  claude: 'Claude',
  codex: 'Codex',
  gemini: 'Gemini'
}

export function projectAgentProviderLabel(provider: ProjectAgentProvider): string {
  return PROVIDER_LABELS[provider]
}

export function projectAgentSurfaceLabel(t: Translate, surface: ProjectAgentSurface): string {
  return surface === 'chat'
    ? t('projectAgents.surface.chat', 'Chat')
    : t('projectAgents.surface.terminal', 'Terminal')
}

export function projectAgentRoleLabel(t: Translate, role: ProjectAgentRole): string {
  return role === 'orchestrator'
    ? t('projectAgents.role.orchestrator', 'Orchestrator')
    : t('projectAgents.role.specialist', 'Specialist')
}

export function projectAgentModelLabel(t: Translate, model: string | null): string {
  return model ?? t('projectAgents.model.providerDefault', 'Provider default')
}

/** Só o nome que o usuário reconhece (apelido no Orca ou e-mail); nunca caminho nem credencial. */
export function projectAgentAccountName(account: ProjectAgentAccount): string {
  return account.displayName ?? account.email
}

export function projectAgentAccountModeLabel(t: Translate, mode: ProjectAgentAccountMode): string {
  switch (mode) {
    case 'per-launch':
      return t('projectAgents.accountMode.perLaunch', 'Account pinned to this session')
    case 'global-selection':
      return t('projectAgents.accountMode.globalSelection', 'Account selected in Orca')
    case 'provider-default':
      return t('projectAgents.accountMode.providerDefault', 'Provider sign-in')
  }
}

/** Por que o host não fixa a conta no ambiente do projeto, dito para a faixa da página. */
export function projectAgentAccountPinNotice(
  t: Translate,
  snapshot: Pick<ProjectAgentsSnapshot, 'accountPinRefusal' | 'projectEnvironment'>
): string {
  switch (snapshot.accountPinRefusal) {
    case 'wsl': {
      const environment = projectAgentEnvironmentLabel(snapshot.projectEnvironment)
      return t(
        'projectAgents.page.noAccountPerLaunchWsl',
        'In {{environment}}, Orca can’t pin an account per session. Agents with an alias start only when the account selected in {{environment}} is the alias’s account.',
        { environment }
      )
    }
    case 'unsupported-host':
      return t(
        'projectAgents.page.noAccountPerLaunchHost',
        'This host can’t pin an account per session. Agents with an alias start only when the selected account is the alias’s account.'
      )
    case 'not-wired':
    case null:
      return t(
        'projectAgents.page.noAccountPerLaunch',
        'This Orca can’t pin an account per session yet. Agents with an alias start only when the selected account is the alias’s account.'
      )
  }
}

export function projectAgentStateLabel(t: Translate, state: ProjectAgentState): string {
  switch (state) {
    case 'valid':
      return t('projectAgents.state.valid', 'Ready')
    case 'incomplete':
      return t('projectAgents.state.incomplete', 'Incomplete')
    case 'account-not-found':
      return t('projectAgents.state.accountNotFound', 'Account not found')
    case 'alias-unbound':
      return t('projectAgents.state.aliasUnbound', 'Alias not linked')
    case 'unsupported':
      return t('projectAgents.state.unsupported', 'Not supported')
    case 'account-per-launch-unavailable':
      return t('projectAgents.state.accountPerLaunchUnavailable', 'Needs another account')
    case 'profile-missing':
      return t('projectAgents.state.profileMissing', 'Profile missing')
    case 'profile-unreadable':
      return t('projectAgents.state.profileUnreadable', 'Profile unreadable')
    case 'routing-invalid':
      return t('projectAgents.state.routingInvalid', 'Invalid routing')
  }
}

export function projectAgentSessionStatusLabel(
  t: Translate,
  status: ProjectAgentSessionStatus
): string {
  switch (status) {
    case 'running':
      return t('projectAgents.session.running', 'Running')
    case 'switching':
      return t('projectAgents.session.switching', 'Switching')
    case 'waiting':
      return t('projectAgents.session.waiting', 'Waiting for reset')
    case 'paused':
      return t('projectAgents.session.paused', 'Paused')
    case 'ended':
      return t('projectAgents.session.ended', 'Ended')
  }
}
