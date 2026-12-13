// ORCA-ORIGIN: conta fixada em terminais de agente. O pin viaja como `ORCA_PINNED_ACCOUNT_ID` no env
// do spawn e no `SleepingAgentLaunchConfig.agentEnv`; os dois preflights de spawn trocam o roteamento
// global (ponteiro do Claude, CODEX_HOME selecionado) pelo da conta fixada, no host ou na distro WSL.

import type { SleepingAgentLaunchConfig } from '../../../shared/agent-session/lifecycle/resume/sleeping-agent-launch-config'
import {
  ORCA_PINNED_ACCOUNT_ID_ENV,
  pinnedAccountIdOfEnv
} from '../../../shared/origin/account-pin/agent-account-pin'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import type { ClaudeAccountSelectionTarget } from '../../claude-accounts/selection/runtime-selection'
import type { ClaudeRuntimeAuthPreparation } from '../../claude-accounts/runtime-auth/runtime-auth-types'
import {
  getClaudeProfileRouter,
  getClaudeWslProfileRouter
} from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import {
  AgentLaunchAccountInvalidError,
  assertPinnedAccountLaunchable
} from './agent-account-pin-validation'

/** Env e launchConfig de um terminal de agente criado com `pinnedAccountId` (ou com o pin já no
 *  `accountEnv`, caso dos terminais de startup de workspace novo). */
export function pinnedTerminalLaunch(
  opts: { pinnedAccountId?: string; accountEnv?: Record<string, string> },
  env: Record<string, string> | undefined,
  launchConfig: SleepingAgentLaunchConfig | undefined
): {
  env: Record<string, string> | undefined
  launchConfig: SleepingAgentLaunchConfig | undefined
} {
  const pin = opts.pinnedAccountId ?? pinnedAccountIdOfEnv(opts.accountEnv)
  if (!pin) {
    return { env, launchConfig }
  }
  const stamp = { [ORCA_PINNED_ACCOUNT_ID_ENV]: pin }
  return {
    env: { ...env, ...stamp },
    launchConfig: launchConfig && {
      ...launchConfig,
      agentEnv: { ...launchConfig.agentEnv, ...stamp }
    }
  }
}

/** Terminal de startup de workspace: o pin já está no env de conta; carimba o launchConfig também. */
export function pinnedStartupLaunch<
  Startup extends { env?: Record<string, string>; launchConfig?: SleepingAgentLaunchConfig }
>(accountEnv: Record<string, string>, startup: Startup): Startup {
  const pinned = pinnedTerminalLaunch({ accountEnv }, startup.env, startup.launchConfig)
  return {
    ...startup,
    ...(pinned.env ? { env: pinned.env } : {}),
    ...(pinned.launchConfig ? { launchConfig: pinned.launchConfig } : {})
  }
}

export type TerminalAccountPin = { accountId: string; provider: 'claude' | 'codex' }

/** O pin pedido por um spawn, já validado; um valor presente mas inválido recusa o spawn. */
export function terminalAccountPinForSpawn(input: {
  env: Record<string, string> | undefined
  /** O agente que o spawn lança; um pin de outro provedor recusa em vez de rodar na seleção. */
  agent?: string
  settings: Partial<Pick<GlobalSettings, 'claudeManagedAccounts' | 'codexManagedAccounts'>>
  connectionId: string | null | undefined
  target: ClaudeAccountSelectionTarget
}): TerminalAccountPin | null {
  const raw = input.env?.[ORCA_PINNED_ACCOUNT_ID_ENV]
  if (raw === undefined) {
    return null
  }
  const listed = input.settings.codexManagedAccounts?.some((account) => account.id === raw)
    ? 'codex'
    : 'claude'
  // Sem agente conhecido (shell que herdou o env), o provedor é o da lista onde a conta está.
  const agent = input.agent === 'claude-agent-teams' ? 'claude' : (input.agent ?? listed)
  assertPinnedAccountLaunchable({
    agent,
    accountId: raw,
    settings: input.settings,
    connectionId: input.connectionId ?? null,
    target: input.target
  })
  return { accountId: raw, provider: agent === 'codex' ? 'codex' : 'claude' }
}

/** O preparo do Claude da conta fixada: ponteiro fixo + CLAUDE_CONFIG_DIR. Substitui
 *  `withClaudeProfileTerminalEnv` e `prepareClaudeAuth` num terminal fixado. No WSL o ponteiro fixo
 *  fica dentro da distro, ao lado do ponteiro da seleção dela, que não é lido nem escrito. */
export async function preparePinnedClaudeTerminal(
  accountId: string,
  target: ClaudeAccountSelectionTarget
): Promise<ClaudeRuntimeAuthPreparation> {
  if (target.runtime === 'wsl') {
    const wslRouter = getClaudeWslProfileRouter()
    const distro = target.wslDistro?.trim()
    if (!wslRouter || !distro) {
      throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'claude')
    }
    return wslRouter.prepareAccountLaunch(distro, accountId)
  }
  const router = getClaudeProfileRouter()
  if (!router) {
    throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'claude')
  }
  return router.prepareAccountLaunch(accountId)
}

/** O que os preflights de spawn aplicam num terminal fixado. Sem pin, ambos ficam vazios e o
 *  roteamento global segue como antes. */
export async function pinnedSpawnAccount(input: {
  env: Record<string, string> | undefined
  agent?: string
  settings:
    | Partial<Pick<GlobalSettings, 'claudeManagedAccounts' | 'codexManagedAccounts'>>
    | undefined
  connectionId: string | null | undefined
  target: ClaudeAccountSelectionTarget
  /** Um pane adotado não lança nada; nada a preparar. */
  preAdopted: boolean
}): Promise<{ claude: ClaudeRuntimeAuthPreparation | null; codexAccountId: string | undefined }> {
  if (input.preAdopted) {
    return { claude: null, codexAccountId: undefined }
  }
  const pin = terminalAccountPinForSpawn({ ...input, settings: input.settings ?? {} })
  if (!pin) {
    return { claude: null, codexAccountId: undefined }
  }
  return pin.provider === 'claude'
    ? {
        claude: await preparePinnedClaudeTerminal(pin.accountId, input.target),
        codexAccountId: undefined
      }
    : { claude: null, codexAccountId: pin.accountId }
}

// Pin por PTY vivo, gravado no commit do spawn; a troca automática e as movimentações de conta leem
// daqui. O `launchConfig.agentEnv` cobre o PTY reanexado cujo env de spawn já não traz o pin.
const pinnedAccountByPtyId = new Map<string, string>()

export function recordPtyPinnedAccount(
  ptyId: string,
  env: Readonly<Record<string, string | undefined>> | undefined
): void {
  const pin = pinnedAccountIdOfEnv(env)
  if (pin) {
    pinnedAccountByPtyId.set(ptyId, pin)
  }
}

/** A conta em que este PTY foi fixado, ou undefined quando ele segue a seleção global. */
export function ptyPinnedAccountId(pty: {
  ptyId: string
  launchConfig?: SleepingAgentLaunchConfig | null
}): string | undefined {
  return pinnedAccountByPtyId.get(pty.ptyId) ?? pinnedAccountIdOfEnv(pty.launchConfig?.agentEnv)
}
