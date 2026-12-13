// Conta por sessão (feat/account) vista pelos agentes de projeto: em que ambiente o host fixa a
// conta pedida pelo apelido e, onde não fixa, por quê. A regra espelha a validação do
// `agent.launch` (src/main/origin/account-pin/agent-account-pin-validation.ts): o host nativo e as
// distros WSL de um desktop Windows fixam; SSH e servidor Orca recusam, então aqui nunca prometem
// conta por sessão.
import { projectAgentEnvironmentLabel } from './project-agent-environment'
import type { ProjectAgentAccountProvider, ProjectAgentEnvironment } from './project-agent-types'

/** Por que o host não fixa a conta neste ambiente. */
export type ProjectAgentAccountPinRefusal =
  /** Este build não passa `accountId` ao `agent.launch`. */
  | 'not-wired'
  /** WSL sem o serviço de contas WSL neste processo (ou fora de um desktop Windows). */
  | 'wsl'
  /** Host remoto, ambiente fora deste host ou serviço de contas ausente neste processo. */
  | 'unsupported-host'

/** null = o host fixa a conta deste provedor neste ambiente. */
export type ProjectAgentAccountPinCheck = (
  provider: ProjectAgentAccountProvider,
  environment: ProjectAgentEnvironment
) => ProjectAgentAccountPinRefusal | null

/** A primeira recusa entre os provedores com conta gerenciada (null = os dois fixam). */
export function projectAgentAccountPinRefusalIn(
  check: ProjectAgentAccountPinCheck,
  environment: ProjectAgentEnvironment
): ProjectAgentAccountPinRefusal | null {
  return check('claude', environment) ?? check('codex', environment)
}

/** Frase curta (pt-BR, como as demais mensagens do host) que diz por que não há pin. */
export function projectAgentAccountPinRefusalMessage(
  refusal: ProjectAgentAccountPinRefusal,
  environment: ProjectAgentEnvironment
): string {
  const envLabel = projectAgentEnvironmentLabel(environment)
  switch (refusal) {
    case 'not-wired':
      return 'Este Orca ainda não aplica conta por sessão.'
    case 'wsl':
      return `No ${envLabel} o Orca não fixa conta por sessão: vale a conta selecionada lá.`
    case 'unsupported-host':
      return `Este host não fixa conta por sessão em ${envLabel}.`
  }
}
