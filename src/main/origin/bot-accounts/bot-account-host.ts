// ORCA-ORIGIN: a cadeia de contas de um bot resolvida neste host: apelidos do `project-agents.json`
// (no orcad de um host WSL, os que o desktop resolveu para a distro), contas gerenciadas do ambiente
// onde a casa do bot roda e o que o pin recusaria ali. É a mesma leitura para a conversa nova, para o
// fallback e para a tela "Conta"; nenhuma cai na seleção global.

import { parseWslUncPath } from '../../../shared/file-access/wsl-paths'
import {
  getConnectionExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../shared/execution-host/execution-host'
import type { Bot } from '../../../shared/bot-types'
import {
  isPinnableAccountAgent,
  type AgentLaunchAccountInvalidReason,
  type PinnableAccountAgent
} from '../../../shared/origin/account-pin/agent-account-pin'
import {
  resolveBotAccountChain,
  type BotAccountChain
} from '../../../shared/origin/bot-accounts/bot-account-chain'
import {
  detectProjectAgentEnvironment,
  hostProjectAgentEnvironment
} from '../../../shared/project-agents/project-agent-environment'
import type {
  ProjectAgentAccount,
  ProjectAgentAlias,
  ProjectAgentEnvironment
} from '../../../shared/project-agents/project-agent-types'
import { botWorkspaceSelector } from '../../bots/bot-chat-replacement'
import { listProjectAgentAccounts } from '../../project-agents/project-agent-accounts'
import { projectAgentsHost } from '../../project-agents/project-agent-service'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { pinnedAccountRuntimeReady } from '../account-pin/agent-account-pin-validation'
import {
  sessionPinRefusal,
  type SessionPinPlace
} from '../account-pin/structured-session-account-repin'
import {
  wslHostAccounts,
  wslHostAliasMap,
  wslHostEnvironment
} from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import {
  currentWslHostAccountPins,
  isWslHostOrcad,
  wslHostAccountPinsRestored
} from './wsl-host-account-pins-state'

export type BotAccountHostContext = {
  /** Null: o agente do bot não tem contas gerenciadas. */
  provider: PinnableAccountAgent | null
  environment: ProjectAgentEnvironment
  /** O host não fixa conta onde a casa do bot roda (SSH, WSL pelo desktop, servidor); null fixa. */
  hostRefusal: AgentLaunchAccountInvalidReason | null
  aliases: Readonly<Record<string, ProjectAgentAlias>>
  /** Contas gerenciadas deste provedor neste ambiente. */
  accounts: readonly ProjectAgentAccount[]
  /** Null quando o bot não tem conta própria ou o agente não tem contas. */
  chain: BotAccountChain | null
  /** Por que o host recusaria fixar `accountId` na casa do bot; null fixa. */
  pinRefusal: (accountId: string) => AgentLaunchAccountInvalidReason | null
}

async function botPinPlace(
  runtime: OrcaRuntimeService,
  bot: Bot,
  provider: string
): Promise<SessionPinPlace & { path: string }> {
  const scope = await runtime.showTerminalWorkspaceLaunchScope(botWorkspaceSelector(bot))
  return {
    provider,
    path: scope.path,
    location: {
      executionHostId: getConnectionExecutionHostId(scope.connectionId),
      wslDistro: parseWslUncPath(scope.path)?.distro ?? null
    }
  }
}

/** Motivos que dizem respeito à conta, não ao lugar: não servem de recusa do host. */
const ACCOUNT_REASONS: ReadonlySet<AgentLaunchAccountInvalidReason> = new Set([
  'not_found',
  'wrong_provider',
  'wrong_runtime',
  'signed_out'
])

/** O host recusa fixar conta deste provedor na casa do bot? Lido do próprio pin, com uma conta do
 *  ambiente, para valer qualquer motivo que o pin venha a ter; sem conta, a regra de host do pin. */
function hostPinRefusal(
  place: SessionPinPlace,
  provider: PinnableAccountAgent,
  accounts: readonly ProjectAgentAccount[],
  refusal: (accountId: string) => AgentLaunchAccountInvalidReason | null
): AgentLaunchAccountInvalidReason | null {
  for (const account of accounts) {
    const reason = refusal(account.id)
    if (!reason || !ACCOUNT_REASONS.has(reason)) {
      return reason
    }
  }
  const outside =
    place.location.executionHostId !== LOCAL_EXECUTION_HOST_ID || place.location.wslDistro !== null
  // O orcad de um host WSL fixa com as contas que o desktop mandou; sem elas, é servidor remoto.
  if (isWslHostOrcad()) {
    return outside || !currentWslHostAccountPins() ? 'remote_host' : null
  }
  return outside || !pinnedAccountRuntimeReady(provider) ? 'unsupported_host' : null
}

type BotAccountSource = Pick<BotAccountHostContext, 'environment' | 'aliases'> & {
  /** Todas as contas gerenciadas do ambiente, de qualquer provedor. */
  accounts: readonly ProjectAgentAccount[]
}

/** Apelidos e contas do ambiente do bot. No orcad de um host WSL, os que o desktop resolveu para a
 *  distro (a fonte da verdade continua no desktop); nos demais hosts, os do próprio host. */
async function botAccountSource(
  runtime: OrcaRuntimeService,
  path: string
): Promise<BotAccountSource> {
  if (isWslHostOrcad()) {
    await wslHostAccountPinsRestored()
    const pins = currentWslHostAccountPins()
    return pins
      ? {
          environment: wslHostEnvironment(pins),
          aliases: wslHostAliasMap(pins),
          accounts: wslHostAccounts(pins)
        }
      : { environment: hostProjectAgentEnvironment(process.platform), aliases: {}, accounts: [] }
  }
  const settings = runtime.requireStore().getSettings()
  const { aliases } = await projectAgentsHost(runtime).deps.state.read()
  return {
    environment: detectProjectAgentEnvironment(path, process.platform),
    aliases,
    accounts: listProjectAgentAccounts(settings, hostProjectAgentEnvironment(process.platform))
  }
}

/** Lê tudo que a cadeia do bot precisa neste host; sem efeitos. */
export async function readBotAccountHostContext(
  runtime: OrcaRuntimeService,
  bot: Bot
): Promise<BotAccountHostContext> {
  const provider = isPinnableAccountAgent(bot.agent) ? bot.agent : null
  const place = await botPinPlace(runtime, bot, bot.agent)
  const source = await botAccountSource(runtime, place.path)
  const { environment, aliases } = source
  const settings = runtime.requireStore().getSettings()
  const accounts = source.accounts.filter(
    (account) => account.provider === provider && account.environment === environment
  )
  const pinRefusal = (accountId: string): AgentLaunchAccountInvalidReason | null =>
    provider ? sessionPinRefusal(place, accountId, settings) : 'wrong_provider'
  const chain =
    provider && bot.account
      ? resolveBotAccountChain({
          account: bot.account,
          provider,
          environment,
          aliases,
          accountIds: new Set(accounts.map((account) => account.id)),
          pinRefusal
        })
      : null
  return {
    provider,
    environment,
    hostRefusal: provider ? hostPinRefusal(place, provider, accounts, pinRefusal) : null,
    aliases,
    accounts,
    chain,
    pinRefusal
  }
}

/** Nome da conta para a UI e o histórico: o nome dado pelo usuário, senão o e-mail. */
export function botAccountLabel(
  accounts: readonly ProjectAgentAccount[],
  accountId: string | null
): string | null {
  const account = accountId ? accounts.find((entry) => entry.id === accountId) : undefined
  return account ? (account.displayName ?? account.email) : null
}
