// ORCA-ORIGIN: uma troca de conta feita pelo fallback de um bot, como o histórico do bot a guarda e a
// tela "Conta" a mostra. Só nomes de apelido, `accountId` e rótulos de conta.

import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const BOT_ACCOUNT_SWITCHES_PER_BOT = 20
export const BOT_ACCOUNT_SWITCHES_MAX = 500
const MAX_TEXT = 320

const Text = () => z.string().max(MAX_TEXT)

export const BotAccountSwitchSchema = lazyZodSchema(() =>
  z.object({
    botId: Text(),
    sessionId: Text(),
    at: z.number(),
    /** Por que trocou; hoje só o limite de uso da conta anterior. */
    reason: z.literal('usage-limit'),
    /** Quando o limite da conta anterior acaba, como a conversa leu. */
    resetsAt: z.number().nullable(),
    from: z.object({ alias: Text().nullable(), accountId: Text(), label: Text().nullable() }),
    to: z.object({ alias: Text(), accountId: Text(), label: Text().nullable() }),
    /** O modelo que a alternativa pediu; null mantém o da conversa. */
    model: Text().nullable()
  })
)

export type BotAccountSwitch = z.infer<typeof BotAccountSwitchSchema>

/** Lê o arquivo do histórico; entradas malformadas somem, o resto fica. */
export function parseBotAccountSwitchLog(raw: string): BotAccountSwitch[] {
  const value: unknown = JSON.parse(raw)
  const list =
    typeof value === 'object' && value !== null && 'switches' in value ? value.switches : null
  if (!Array.isArray(list)) {
    return []
  }
  return list.flatMap((entry: unknown) => {
    const parsed = BotAccountSwitchSchema.safeParse(entry)
    return parsed.success ? [parsed.data] : []
  })
}
