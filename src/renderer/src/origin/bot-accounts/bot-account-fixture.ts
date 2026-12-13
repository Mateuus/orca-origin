// ORCA-ORIGIN: dados de exemplo da conta de um bot para as fixtures (nada real).
import type { BotAccount } from '../../../../shared/origin/bot-accounts/bot-account-config'
import type { BotAccountStatus } from '../../../../shared/origin/bot-accounts/bot-account-status'
import type { Bot } from '../../../../shared/bot-types'

const HOUR = 60 * 60 * 1000

export const FIXTURE_BOT_ACCOUNT: BotAccount = {
  alias: 'trabalho',
  fallback: [{ alias: 'pessoal', model: 'opus' }, { alias: 'reserva' }]
}

/** O bot da fixture com a conta de exemplo. */
export function withFixtureBotAccount(bot: Bot): Bot {
  return { ...bot, account: FIXTURE_BOT_ACCOUNT }
}

export function fixtureBotAccountStatus(botId: string, now: number): BotAccountStatus {
  const link = (alias: string, accountId: string | null, accountLabel: string | null) => ({
    alias,
    accountId,
    accountLabel,
    model: null,
    problem: null
  })
  return {
    provider: 'claude',
    environment: 'windows',
    hostRefusal: null,
    hostRefusalMessage: null,
    aliases: [
      { alias: 'pessoal', account: { id: 'acc-me', label: 'me@example.com' } },
      { alias: 'reserva', account: { id: 'acc-spare', label: 'Reserva' } },
      { alias: 'trabalho', account: { id: 'acc-work', label: 'Trabalho (Acme)' } },
      { alias: 'ubuntu', account: null }
    ],
    primary: link('trabalho', 'acc-work', 'Trabalho (Acme)'),
    fallback: [
      { ...link('pessoal', 'acc-me', 'me@example.com'), model: 'opus' },
      {
        ...link('reserva', 'acc-spare', null),
        accountLabel: 'Reserva',
        problem: 'signed_out'
      }
    ],
    switches: [
      {
        botId,
        sessionId: 'chat-2',
        at: now - 2 * HOUR,
        reason: 'usage-limit',
        resetsAt: now + 3 * HOUR,
        from: { alias: 'trabalho', accountId: 'acc-work', label: 'Trabalho (Acme)' },
        to: { alias: 'pessoal', accountId: 'acc-me', label: 'me@example.com' },
        model: 'opus'
      }
    ]
  }
}
