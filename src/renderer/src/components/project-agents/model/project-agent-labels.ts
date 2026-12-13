import type { ProjectAgentSessionStatus } from '../../../../../shared/project-agents/project-agent-api-types'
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
      return t('projectAgents.accountMode.perLaunch', 'Pinned to this session')
    case 'global-selection':
      return t('projectAgents.accountMode.globalSelection', 'Account selected in Orca')
    case 'provider-default':
      return t('projectAgents.accountMode.providerDefault', 'Provider sign-in')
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
