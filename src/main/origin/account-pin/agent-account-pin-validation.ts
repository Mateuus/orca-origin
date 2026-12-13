// ORCA-ORIGIN: valida um lançamento com conta fixada antes de qualquer efeito (aba, worktree, PTY).
// Recusa com motivo próprio em vez de cair na conta global. Vale no host nativo e no WSL deste
// computador (a conta tem de ser da mesma distro); SSH e servidores Orca são recusados.

import {
  AGENT_LAUNCH_ACCOUNT_INVALID_CODE,
  agentLaunchAccountInvalidMessage,
  isPinnableAccountAgent,
  isPinnedAccountId,
  type AgentLaunchAccountInvalidReason,
  type PinnableAccountAgent
} from '../../../shared/origin/account-pin/agent-account-pin'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../shared/execution-host/execution-host'
import { ORCAD_WSL_HOST_ENV } from '../../../shared/remote-runtime/serve-supervisor/orcad-server-launch-env'
import { OrchestrationError } from '../../runtime/orchestration/orchestration-error'
import {
  getClaudeProfileRouter,
  getClaudeWslProfileRouter
} from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { codexPinnedAccountHomesInstalled } from './codex-pinned-account-home'
import type { RuntimeRepoSelector } from '../../runtime/workspaces/catalog/runtime-repo-selector'
import { worktreeCreateRepoSelector } from '../../runtime/rpc/methods/workspaces/worktree-create-args'
import {
  accountRunsAt,
  claudeAccountWslDistro,
  codexAccountWslDistro,
  pinnedAccountPlace,
  type PinnedAccountTarget
} from './wsl-account-pin-placement'

export class AgentLaunchAccountInvalidError extends OrchestrationError {
  readonly reason: AgentLaunchAccountInvalidReason

  constructor(reason: AgentLaunchAccountInvalidReason, accountId: string, agent: string) {
    super(
      AGENT_LAUNCH_ACCOUNT_INVALID_CODE,
      agentLaunchAccountInvalidMessage(reason, accountId, agent),
      { reason, accountId, effectsApplied: false }
    )
    this.name = 'AgentLaunchAccountInvalidError'
    this.reason = reason
  }
}

export type PinnedAccountLaunchCheck = {
  agent: string
  accountId: string
  settings: Partial<Pick<GlobalSettings, 'claudeManagedAccounts' | 'codexManagedAccounts'>>
  /** Workspace remoto (SSH): o agente roda em outra máquina, onde estas contas não existem. */
  connectionId?: string | null
  /** Caminhos que dizem onde o processo roda; um `\\wsl$` manda a sessão para aquela distro. */
  paths?: readonly (string | null | undefined)[]
  /** Alvo de spawn já resolvido (host ou WSL com a distro). */
  target?: PinnedAccountTarget
  /** Env de conta preparado pelo desktop para um orcad WSL: outra rota, não combina com o pin. */
  hasAccountEnv?: boolean
  env?: NodeJS.ProcessEnv
}

/** Lança `AgentLaunchAccountInvalidError` quando o pin não pode valer para este lançamento. */
export function assertPinnedAccountLaunchable(check: PinnedAccountLaunchCheck): void {
  const reason = pinnedAccountRefusal(check)
  if (reason) {
    throw new AgentLaunchAccountInvalidError(reason, check.accountId, check.agent)
  }
}

function pinnedAccountRefusal(
  check: PinnedAccountLaunchCheck
): AgentLaunchAccountInvalidReason | null {
  const { agent, accountId, settings } = check
  if (!isPinnedAccountId(accountId)) {
    return 'not_found'
  }
  // O orcad de um host WSL não tem as contas do desktop: recusa antes de procurar a conta.
  if ((check.env ?? process.env)[ORCAD_WSL_HOST_ENV] === '1') {
    return 'remote_host'
  }
  const claude = settings.claudeManagedAccounts?.find((account) => account.id === accountId)
  const codex = settings.codexManagedAccounts?.find((account) => account.id === accountId)
  if (!isPinnableAccountAgent(agent)) {
    return claude || codex ? 'wrong_provider' : 'not_found'
  }
  const own = agent === 'claude' ? claude : codex
  if (!own) {
    return claude || codex ? 'wrong_provider' : 'not_found'
  }
  if (check.connectionId || check.hasAccountEnv) {
    return 'remote_host'
  }
  const place = pinnedAccountPlace(check.target, check.paths ?? [])
  if (place.kind === 'ambiguous') {
    return 'unsupported_host'
  }
  // `own` existe, então a conta do provedor pedido também.
  const accountDistro =
    agent === 'claude'
      ? claude && claudeAccountWslDistro(claude)
      : codex && codexAccountWslDistro(codex)
  if (!accountRunsAt(accountDistro ?? null, place)) {
    return 'wrong_runtime'
  }
  if (own.signedOutAt !== undefined) {
    return 'signed_out'
  }
  return place.kind === 'wsl' ? wslPinRefusal(agent) : hostPinRefusal(agent, accountId, codex)
}

function hostPinRefusal(
  agent: PinnableAccountAgent,
  accountId: string,
  codex: { managedHomePath?: string } | undefined
): AgentLaunchAccountInvalidReason | null {
  if (agent === 'claude') {
    const router = getClaudeProfileRouter()
    if (!router) {
      return 'unsupported_host'
    }
    // Uma conta legada coberta pelo System default não tem login próprio para fixar.
    return router.accountLogin(accountId) ? null : 'signed_out'
  }
  if (!codex?.managedHomePath?.trim()) {
    return 'wrong_runtime'
  }
  return codexPinnedAccountHomesInstalled() ? null : 'unsupported_host'
}

/** No WSL o login próprio da conta é conferido no preparo (leitura na distro, assíncrona). */
function wslPinRefusal(agent: PinnableAccountAgent): AgentLaunchAccountInvalidReason | null {
  return pinnedWslAccountRuntimeReady(agent) ? null : 'unsupported_host'
}

/** O processo deste host sabe fixar uma conta deste agente, olhando só o host (sem conta nem lugar):
 *  as mesmas condições de `pinnedAccountRefusal` que não dependem do lançamento. Os agentes de
 *  projeto leem isto para não prometer na UI um pin que o `agent.launch` recusaria. */
export function pinnedAccountRuntimeReady(
  agent: PinnableAccountAgent,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (env[ORCAD_WSL_HOST_ENV] === '1') {
    return false
  }
  return agent === 'claude'
    ? getClaudeProfileRouter() !== undefined
    : codexPinnedAccountHomesInstalled()
}

/** O mesmo para sessões numa distro WSL deste computador: só o desktop Windows tem o roteador WSL
 *  do Claude, e a home Codex de uma conta WSL vem do mesmo serviço da do host. */
export function pinnedWslAccountRuntimeReady(
  agent: PinnableAccountAgent,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (env[ORCAD_WSL_HOST_ENV] === '1') {
    return false
  }
  return agent === 'claude'
    ? getClaudeWslProfileRouter() !== undefined
    : codexPinnedAccountHomesInstalled()
}

type PinnedLaunchPlacement = { connectionId: string | null; paths: (string | null | undefined)[] }

export type PinnedLaunchRuntime = {
  requireStore: () => { getSettings: () => PinnedAccountLaunchCheck['settings'] }
  showTerminalWorkspaceLaunchScope: (
    selector: string
  ) => Promise<{ path: string; connectionId?: string | null }>
  showRepo: (selector: RuntimeRepoSelector) => Promise<{
    path: string
    connectionId?: string | null
    executionHostId?: string | null
  }>
}

type PinnedLaunchTarget =
  | { kind: 'existing'; worktree: string }
  | { kind: 'create-worktree'; create: Parameters<typeof worktreeCreateRepoSelector>[0] }
  | {
      kind: 'create-folder-workspace'
      create: { folderPath?: string | null; connectionId?: string | null }
    }

/** Onde o agente vai rodar, lido sem criar nada: workspace existente, repo do worktree novo ou pasta. */
export async function pinnedLaunchPlacement(
  target: PinnedLaunchTarget,
  runtime: PinnedLaunchRuntime
): Promise<PinnedLaunchPlacement> {
  if (target.kind === 'existing') {
    const scope = await runtime.showTerminalWorkspaceLaunchScope(target.worktree)
    return { connectionId: scope.connectionId ?? null, paths: [scope.path] }
  }
  if (target.kind === 'create-worktree') {
    const repo = await runtime.showRepo(worktreeCreateRepoSelector(target.create))
    // O host do repo (SSH, servidor) vem resolvido pelo helper do Orca; fora do local, recusa o pin.
    const host = getRepoExecutionHostId(repo)
    return { connectionId: host === LOCAL_EXECUTION_HOST_ID ? null : host, paths: [repo.path] }
  }
  return { connectionId: target.create.connectionId ?? null, paths: [target.create.folderPath] }
}

/** `agent.launch` com `accountId`: tudo que dá para saber antes de criar aba, worktree ou agente.
 *  O host final ainda é conferido de novo no spawn do terminal e no create do chat. */
export async function assertAgentLaunchAccountAdmissible(
  params: {
    agent: string
    accountId?: string
    target: PinnedLaunchTarget
    cwd?: string
    reuseTerminal?: unknown
    accountEnv?: unknown
  },
  runtime: PinnedLaunchRuntime
): Promise<void> {
  const { accountId } = params
  if (!accountId) {
    return
  }
  // Um terminal reaproveitado já roda o seu agente na conta em que nasceu.
  if (params.reuseTerminal) {
    throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, params.agent)
  }
  const placement = await pinnedLaunchPlacement(params.target, runtime)
  assertPinnedAccountLaunchable({
    agent: params.agent,
    accountId,
    settings: runtime.requireStore().getSettings(),
    connectionId: placement.connectionId,
    paths: [...placement.paths, params.cwd],
    hasAccountEnv: params.accountEnv !== undefined
  })
}
