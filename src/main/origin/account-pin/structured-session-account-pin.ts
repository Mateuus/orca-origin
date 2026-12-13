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
import {
  prepareCodexPinnedAccountHome,
  readCodexPinnedAccountHome
} from './codex-pinned-account-home'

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
  const router = getClaudeProfileRouter()
  if (!router) {
    throw new AgentLaunchAccountInvalidError('unsupported_host', pinnedAccountId, 'claude')
  }
  return router.accountHome(pinnedAccountId)
}

/** O `pinnedAccountId` de uma requisição de home; num `launch`, só depois de conferir que o chat roda
 *  local nativo (sem SSH/WSL) e que a conta pode ser usada. Sem pin devolve `{}`. */
export function checkedPinnedHomeRequest(
  agent: string,
  pinnedAccountId: string | undefined,
  purpose: 'launch' | 'read' | 'identity' | 'catalog',
  location: Pick<AgentSessionExecutionLocation, 'executionHostId' | 'wslDistro'> | null,
  settings: () => PinnedAccountLaunchCheck['settings']
): { pinnedAccountId?: string } {
  if (!pinnedAccountId) {
    return {}
  }
  if (purpose === 'launch') {
    assertPinnedAccountLaunchable({
      agent,
      accountId: pinnedAccountId,
      settings: settings(),
      connectionId:
        location && location.executionHostId !== 'local' ? location.executionHostId : null,
      wsl: Boolean(location?.wslDistro)
    })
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
