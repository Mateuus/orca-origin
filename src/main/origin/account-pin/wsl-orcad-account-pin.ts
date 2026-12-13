// ORCA-ORIGIN: uma conta fixada não atravessa para o servidor Orca de um host WSL (orcad na distro).
// Ele não tem as contas do desktop e o env de conta dele é um só por distro (a seleção), então não
// teria como manter a sessão na conta pedida. Recusa no desktop, antes de qualquer efeito, em vez de
// deixar um servidor que descarta `accountId` lançar na conta selecionada.

import { agentLaunchAccountInvalidMessage } from '../../../shared/origin/account-pin/agent-account-pin'

/** Os métodos cujo `accountId` é o pin de uma sessão (os de `accounts.*` são outra coisa). */
const PINNED_SESSION_METHODS = new Set([
  'agent.launch',
  'agent.launchReplay',
  'agentSession.create',
  'agentSession.attach',
  'orchestration.workerStart'
])

/** A mensagem de recusa quando a chamada a um host WSL pede conta fixada; null deixa passar. */
export function wslOrcadAccountPinRefusal(method: string, params: unknown): string | null {
  if (!PINNED_SESSION_METHODS.has(method) || typeof params !== 'object' || params === null) {
    return null
  }
  const accountId = 'accountId' in params ? params.accountId : undefined
  if (typeof accountId !== 'string' || accountId.length === 0) {
    return null
  }
  const agent = 'agent' in params && typeof params.agent === 'string' ? params.agent : ''
  return agentLaunchAccountInvalidMessage('remote_host', accountId, agent)
}
