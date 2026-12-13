// ORCA-ORIGIN: `bots.account.status`. Não compartilhado com teammates; a leitura é carregada sob
// demanda para não pesar no boot de quem não usa conta de bot.

import {
  BOT_ACCOUNT_STATUS_METHOD,
  BotAccountStatusParams
} from '../../../shared/origin/bot-accounts/bot-account-status'
import { defineMethod } from '../../runtime/rpc/core'

export const BOT_ACCOUNT_METHODS = [
  defineMethod({
    name: BOT_ACCOUNT_STATUS_METHOD,
    permission: 'workspace',
    share: 'not-shared',
    params: BotAccountStatusParams,
    handler: async (params, context) =>
      (await import('./bot-account-status-read')).readBotAccountStatus(context, params.botId)
  })
] as const
