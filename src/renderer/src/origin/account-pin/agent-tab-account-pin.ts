// ORCA-ORIGIN: conta fixada num lançamento pelo renderer (`launchAgentInNewTab({ accountId })`).
// Só encanamento: o chat leva o pin no create; o terminal local leva `ORCA_PINNED_ACCOUNT_ID` no env
// e no launchConfig, e o preflight do spawn troca a rota global pela da conta (ou recusa).

import { translate } from '@/i18n/i18n'
import {
  adoptAgentSessionLaunchVerdict,
  type AgentSessionLaunchPlan
} from '@/lib/agent-session/launch/routing/agent-session-launch-plan'
import type { SleepingAgentLaunchConfig } from '../../../../shared/agent-session/lifecycle/resume/sleeping-agent-launch-config'
import { ORCA_PINNED_ACCOUNT_ID_ENV } from '../../../../shared/origin/account-pin/agent-account-pin'

/** O plano do lançamento com a conta fixada; um plano pronto vindo do chamador também a recebe. */
export function pinnedLaunchPlan(
  plan: AgentSessionLaunchPlan | undefined,
  accountId: string | undefined
): AgentSessionLaunchPlan | undefined {
  if (!plan || !accountId || plan.accountId === accountId) {
    return plan
  }
  const { begin: _begin, launch: _launch, ...verdict } = plan
  return adoptAgentSessionLaunchVerdict({ ...verdict, accountId })
}

/** Terminal fixado só abre local nativo: remoto e host web recusam em vez de usar a conta selecionada. */
export function pinnedTerminalRefusal(
  accountId: string | undefined,
  outsideLocalNative: boolean
): string | null {
  return accountId && outsideLocalNative
    ? translate(
        'agentLaunch.pinnedAccountUnsupported',
        'This terminal can’t be pinned to an account here: only native local terminals support it.'
      )
    : null
}

/** `env` e `launchConfig` do `pendingStartup` de um terminal local, com o pin quando houver. */
export function pinnedPendingStartup(
  startupPlan: { env?: Record<string, string>; launchConfig: SleepingAgentLaunchConfig },
  accountId: string | undefined
): { env?: Record<string, string>; launchConfig: SleepingAgentLaunchConfig } {
  if (!accountId) {
    return {
      ...(startupPlan.env ? { env: startupPlan.env } : {}),
      launchConfig: startupPlan.launchConfig
    }
  }
  const stamp = { [ORCA_PINNED_ACCOUNT_ID_ENV]: accountId }
  return {
    env: { ...startupPlan.env, ...stamp },
    launchConfig: {
      ...startupPlan.launchConfig,
      agentEnv: { ...startupPlan.launchConfig.agentEnv, ...stamp }
    }
  }
}
