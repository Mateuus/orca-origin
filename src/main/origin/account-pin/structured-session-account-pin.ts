// ORCA-ORIGIN: conta fixada nos chats estruturados (Claude/Codex). A home vem da conta pedida, nunca
// da seleção global; qualquer falha recusa a sessão.

import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import type { RpcContext } from '../../runtime/rpc/core'
import { getClaudeProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import {
  AgentLaunchAccountInvalidError,
  assertPinnedAccountLaunchable,
  type PinnedAccountLaunchCheck
} from './agent-account-pin-validation'
import type { AgentSessionExecutionLocation } from '../../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentLaunchAccountInvalidReason } from '../../../shared/origin/account-pin/agent-account-pin'
import {
  prepareCodexPinnedAccountHome,
  readCodexPinnedAccountHome
} from './codex-pinned-account-home'
import { wslHostPinRefusal } from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import {
  currentWslHostAccountPins,
  isWslHostOrcad
} from '../bot-accounts/wsl-host-account-pins-state'
import { wslHostPinnedClaudeRoute, type PinnedClaudeRoute } from './wsl-host-pinned-account'

/** O roteador que fixa contas Claude neste processo: o do desktop, ou o do orcad de um host WSL. */
export function pinnedClaudeRoute(): PinnedClaudeRoute | undefined {
  return getClaudeProfileRouter() ?? wslHostPinnedClaudeRoute()
}

/** A pasta de conta (CLAUDE_CONFIG_DIR / CODEX_HOME) de uma sessão fixada. `launch` prepara a do Codex;
 *  leituras não têm efeitos. A pasta do Claude é preparada a cada spawn (`prepareAccountLaunch`). */
export async function pinnedStructuredAccountHomePath(
  agent: 'claude' | 'codex',
  pinnedAccountId: string,
  purpose: 'launch' | 'read' | 'identity' | 'catalog',
  launchEnv: NodeJS.ProcessEnv
): Promise<string> {
  if (agent === 'codex') {
    return purpose === 'launch'
      ? prepareCodexPinnedAccountHome(pinnedAccountId, launchEnv)
      : readCodexPinnedAccountHome(pinnedAccountId)
  }
  const router = pinnedClaudeRoute()
  if (!router) {
    throw new AgentLaunchAccountInvalidError('unsupported_host', pinnedAccountId, 'claude')
  }
  return router.accountHome(pinnedAccountId)
}

type StructuredPinLocation = Pick<AgentSessionExecutionLocation, 'executionHostId' | 'wslDistro'>

/** Um chat estruturado fixado só roda no host nativo deste computador. Numa distro WSL local o Orca
 *  nem cria o chat (os adaptadores Claude/Codex só aceitam local nativo), e a home abaixo seria a do
 *  host: recusa com `unsupported_host`. Num servidor (SSH) recusa `remote_host`. O pin no WSL vale
 *  para terminais e, no orcad de um host WSL, para os chats dele com as contas que o desktop mandou
 *  para a distro (sem elas, `remote_host` como antes). */
function assertStructuredPinLaunchable(
  agent: string,
  accountId: string,
  location: StructuredPinLocation | null,
  settings: PinnedAccountLaunchCheck['settings']
): void {
  if (isWslHostOrcad()) {
    const reason = wslHostPinRefusal(currentWslHostAccountPins(), agent, accountId, location)
    if (reason) {
      throw new AgentLaunchAccountInvalidError(reason, accountId, agent)
    }
    return
  }
  const connectionId =
    location && location.executionHostId !== 'local' ? location.executionHostId : null
  if (!connectionId && location?.wslDistro) {
    throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, agent)
  }
  assertPinnedAccountLaunchable({ agent, accountId, settings, connectionId })
}

/** Por que este host não fixaria `accountId` num chat estruturado em `location`; null fixa. É a mesma
 *  regra do `agentSession.create`, para quem só quer o motivo (ex.: troca de conta de um bot). */
export function structuredSessionPinRefusal(
  agent: string,
  accountId: string,
  location: StructuredPinLocation | null,
  settings: PinnedAccountLaunchCheck['settings']
): AgentLaunchAccountInvalidReason | null {
  try {
    assertStructuredPinLaunchable(agent, accountId, location, settings)
    return null
  } catch (error) {
    if (error instanceof AgentLaunchAccountInvalidError) {
      return error.reason
    }
    throw error
  }
}

/** O `pinnedAccountId` de uma requisição de home; num `launch`, só depois de conferir que o chat roda
 *  local nativo (sem SSH, servidor nem WSL) e que a conta pode ser usada. Sem pin devolve `{}`. */
export function checkedPinnedHomeRequest(
  agent: string,
  pinnedAccountId: string | undefined,
  purpose: 'launch' | 'read' | 'identity' | 'catalog',
  location: StructuredPinLocation | null,
  settings: () => PinnedAccountLaunchCheck['settings']
): { pinnedAccountId?: string } {
  if (!pinnedAccountId) {
    return {}
  }
  if (purpose === 'launch') {
    assertStructuredPinLaunchable(agent, pinnedAccountId, location, settings())
  }
  return { pinnedAccountId }
}

/** Um attach com pin precisa mandar exatamente a home da conta fixada. */
export function assertClientAttachPinMatchesHome(
  ctx: Pick<RpcContext, 'runtime'>,
  agent: string,
  accountId: string,
  accountHomePath: string
): void {
  assertPinnedAccountLaunchable({
    agent,
    accountId,
    settings: ctx.runtime.requireStore().getSettings()
  })
  const expected =
    agent === 'codex'
      ? readCodexPinnedAccountHome(accountId)
      : getClaudeProfileRouter()?.accountHome(accountId)
  if (
    !expected ||
    normalizeRuntimePathForComparison(expected) !==
      normalizeRuntimePathForComparison(accountHomePath)
  ) {
    throw new AgentLaunchAccountInvalidError('wrong_runtime', accountId, agent)
  }
}
