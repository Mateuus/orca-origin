// ORCA-ORIGIN: `bots.account.status` e `bots.account.setHostPins`. Não compartilhados com teammates;
// a leitura é carregada sob demanda para não pesar no boot de quem não usa conta de bot.

import {
  BOT_ACCOUNT_STATUS_METHOD,
  BotAccountStatusParams
} from '../../../shared/origin/bot-accounts/bot-account-status'
import {
  BOT_ACCOUNT_SET_HOST_PINS_METHOD,
  WslHostAccountPinsParams
} from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import { defineMethod, notShared } from '../../runtime/rpc/core'
import { setWslHostAccountPins } from './wsl-host-account-pins-state'

export const BOT_ACCOUNT_METHODS = [
  defineMethod({
    name: BOT_ACCOUNT_STATUS_METHOD,
    permission: 'workspace',
    share: 'not-shared',
    params: BotAccountStatusParams,
    handler: async (params, context) =>
      (await import('./bot-account-status-read')).readBotAccountStatus(context, params.botId)
  }),
  // Só o desktop dono do host WSL manda as contas da distro, como em `accounts.setHostLaunchEnv`.
  defineMethod({
    name: BOT_ACCOUNT_SET_HOST_PINS_METHOD,
    ...notShared('accounts-admin'),
    params: WslHostAccountPinsParams,
    handler: async (params, { clientKind }) => {
      if (clientKind === 'mobile') {
        throw new Error('Only the Orca desktop that owns this host can set its accounts.')
      }
      setWslHostAccountPins(params)
      return {}
    }
  })
] as const
