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
  const key = JSON.stringify([bot.hostId, bot.id, bot.agent, bot.account ?? null])
  const [read, setRead] = useState<{ key: string; value: BotAccountStatusRead }>({
    key,
    value: { state: 'loading' }
  })
  useEffect(() => {
    let live = true
    callBotRpc<BotAccountStatus>(bot, BOT_ACCOUNT_STATUS_METHOD, { botId: bot.id })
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
    // `key` já carrega o que muda a leitura.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // Uma leitura de outra conta salva não vale enquanto a nova não chega.
  return read.key === key ? read.value : { state: 'loading' }
}
