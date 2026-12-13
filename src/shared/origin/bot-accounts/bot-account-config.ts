// ORCA-ORIGIN: a conta do provedor de IA de um bot, por apelido (os mesmos dos agentes de projeto,
// em `project-agents.json` → `aliases`), e a fila de fallback para quando a conversa bate o limite
// de uso. Guarda só nomes de apelido e, opcionalmente, um modelo: nada de conta, caminho ou token.

import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { isValidProjectAgentAliasName } from '../../project-agents/project-agent-ids'
import { isPinnableAccountAgent, type PinnableAccountAgent } from '../account-pin/agent-account-pin'

/** Alternativas além da conta principal, na ordem em que são tentadas. */
export const BOT_ACCOUNT_MAX_FALLBACKS = 5
const MAX_MODEL_ID_LENGTH = 200

const AliasName = lazyZodSchema(() =>
  z.string().refine(isValidProjectAgentAliasName, { message: 'Invalid account alias' })
)

export const BotAccountFallbackEntrySchema = lazyZodSchema(() =>
  z
    .object({
      alias: AliasName,
      /** Sem modelo, a conversa continua no modelo em que estava. */
      model: z.string().min(1).max(MAX_MODEL_ID_LENGTH).optional()
    })
    .strict()
)

export const BotAccountSchema = lazyZodSchema(() =>
  z
    .object({
      /** Conversas novas nascem fixadas na conta deste apelido. */
      alias: AliasName,
      fallback: z.array(BotAccountFallbackEntrySchema).max(BOT_ACCOUNT_MAX_FALLBACKS).optional()
    })
    .strict()
)

export type BotAccountFallbackEntry = z.infer<typeof BotAccountFallbackEntrySchema>
export type BotAccount = z.infer<typeof BotAccountSchema>

/** A conta depois de um `bots.update`: null volta à seleção do Orca; ausente mantém a salva. Os
 *  modelos do fallback são do agente antigo e saem quando o agente muda. */
export function nextBotAccount(
  saved: BotAccount | undefined,
  update: BotAccount | null | undefined,
  agentChanged: boolean
): BotAccount | undefined {
  const account = update === null ? undefined : (update ?? saved)
  if (!account || !agentChanged || !account.fallback) {
    return account
  }
  return { ...account, fallback: account.fallback.map(({ alias }) => ({ alias })) }
}

/** O provedor cuja conta gerenciada um bot neste agente pode fixar; null para os demais. */
export function botAccountProvider(agent: string): PinnableAccountAgent | null {
  return isPinnableAccountAgent(agent) ? agent : null
}
