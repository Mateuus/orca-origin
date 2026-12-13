// ORCA-ORIGIN: a leitura de `bots.account.status` no host que roda o bot (local, WSL ou servidor), com
// a mesma resolução que abre as conversas dele.

import type { Bot } from '../../../shared/bot-types'
import type { BotAccountLink } from '../../../shared/origin/bot-accounts/bot-account-chain'
import type {
  BotAccountLinkView,
  BotAccountStatus
} from '../../../shared/origin/bot-accounts/bot-account-status'
import { InvalidArgumentError, type RpcContext } from '../../runtime/rpc/core'
import { agentLaunchAccountInvalidMessage } from '../../../shared/origin/account-pin/agent-account-pin'
import { tuiAgentDisplayName } from '../../../shared/agent-launch/catalog/tui-agent-display-names'
import { botAccountLabel, readBotAccountHostContext } from './bot-account-host'
import { botAccountRuntime } from './bot-account-runtime'

function botById(context: RpcContext, botId: string): Bot {
  const bot = context.runtime.bots.list().find((entry) => entry.id === botId)
  if (!bot) {
    throw new InvalidArgumentError('bot_not_found')
  }
  return bot
}

export async function readBotAccountStatus(
  context: RpcContext,
  botId: string
): Promise<BotAccountStatus> {
  const bot = botById(context, botId)
  const host = await readBotAccountHostContext(context.runtime, bot)
  const view = (link: BotAccountLink): BotAccountLinkView => ({
    ...link,
    accountLabel: botAccountLabel(host.accounts, link.accountId)
  })
  const { provider, environment, accounts } = host
  return {
    provider,
    environment,
    hostRefusal: host.hostRefusal,
    hostRefusalMessage:
      provider && host.hostRefusal
        ? agentLaunchAccountInvalidMessage(
            host.hostRefusal,
            bot.account?.alias ?? tuiAgentDisplayName(provider) ?? provider,
            provider
          )
        : null,
    aliases: Object.values(host.aliases)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((alias) => {
        const id = provider ? alias.bindings[provider]?.[environment] : undefined
        const label = id ? botAccountLabel(accounts, id) : null
        return { alias: alias.name, account: id && label ? { id, label } : null }
      }),
    primary: host.chain ? view(host.chain.primary) : null,
    fallback: host.chain ? host.chain.fallback.map(view) : [],
    switches: await botAccountRuntime(context.runtime).log.forBot(bot.id)
  }
}
