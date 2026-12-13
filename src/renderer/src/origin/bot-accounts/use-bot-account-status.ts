// ORCA-ORIGIN: o estado da conta de um bot (`bots.account.status`), lido no host que roda o bot. Relido
// quando a conta salva muda; o resto (apelidos, contas, trocas) a cada vez que a tela abre.
import { useEffect, useState } from 'react'
import { callBotRpc } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import {
  BOT_ACCOUNT_STATUS_METHOD,
  type BotAccountStatus
} from '../../../../shared/origin/bot-accounts/bot-account-status'

export type BotAccountStatusRead =
  | { state: 'loading' }
  | { state: 'ready'; status: BotAccountStatus }
  | { state: 'failed'; message: string }

export function useBotAccountStatus(bot: Bot): BotAccountStatusRead {
  const { hostId, id: botId } = bot
  // A leitura vale para este bot com esta conta salva e este agente; mudou um deles, relê.
  const key = JSON.stringify([hostId, botId, bot.agent, bot.account ?? null])
  const [read, setRead] = useState<{ key: string; value: BotAccountStatusRead }>({
    key,
    value: { state: 'loading' }
  })
  useEffect(() => {
    let live = true
    callBotRpc<BotAccountStatus>({ hostId }, BOT_ACCOUNT_STATUS_METHOD, { botId })
      .then((status) => live && setRead({ key, value: { state: 'ready', status } }))
      .catch(
        (error: unknown) =>
          live &&
          setRead({
            key,
            value: {
              state: 'failed',
              message: error instanceof Error ? error.message : String(error)
            }
          })
      )
    return () => {
      live = false
    }
  }, [key, hostId, botId])
  // Uma leitura de outra conta salva não vale enquanto a nova não chega.
  return read.key === key ? read.value : { state: 'loading' }
}
