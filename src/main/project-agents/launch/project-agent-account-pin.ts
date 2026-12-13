// Onde este host fixa a conta pedida pelo apelido de um agente de projeto. A verdade é a do
// `agent.launch` (feat/account): o pin só vale em sessão local nativa; WSL, SSH e host remoto
// recusam com `unsupported_host`. Aqui a mesma regra vira capacidade por ambiente, para o
// snapshot, a prévia e o lançamento dizerem a mesma coisa que o host faria.
import type { ProjectAgentAccountPinCheck } from '../../../shared/project-agents/project-agent-account-pin'
import { hostProjectAgentEnvironment } from '../../../shared/project-agents/project-agent-environment'
import type { ProjectAgentAccountProvider } from '../../../shared/project-agents/project-agent-types'
import { pinnedAccountRuntimeReady } from '../../origin/account-pin/agent-account-pin-validation'
import { AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED } from './agent-launch-request'

export function hostProjectAgentAccountPin(input: {
  platform: string
  /** Padrão: o próprio processo (roteador do Claude, homes do Codex, orcad no WSL). */
  runtimeReady?: (provider: ProjectAgentAccountProvider) => boolean
  wired?: boolean
}): ProjectAgentAccountPinCheck {
  const host = hostProjectAgentEnvironment(input.platform)
  const runtimeReady = input.runtimeReady ?? ((provider) => pinnedAccountRuntimeReady(provider))
  const wired = input.wired ?? AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED
  return (provider, environment) => {
    if (!wired) {
      return 'not-wired'
    }
    if (environment.startsWith('wsl:')) {
      return 'wsl'
    }
    // Lido a cada chamada: os serviços de conta sobem depois do primeiro snapshot.
    if (environment !== host || !runtimeReady(provider)) {
      return 'unsupported-host'
    }
    return null
  }
}
