// ORCA-ORIGIN: `bots.account.status`, o que a tela "Conta" de um bot mostra: os apelidos do host com a
// conta de cada um no ambiente do bot e a cadeia salva já resolvida pelo host (a mesma resolução
// que abre as conversas) e o histórico de trocas. Só nomes e rótulos de conta: nada de caminho ou
// credencial.

import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import type { ProjectAgentEnvironment } from '../../project-agents/project-agent-types'
import type {
  AgentLaunchAccountInvalidReason,
  PinnableAccountAgent
} from '../account-pin/agent-account-pin'
import type { BotAccountLink } from './bot-account-chain'
import type { BotAccountSwitch } from './bot-account-switch'

export const BOT_ACCOUNT_STATUS_METHOD = 'bots.account.status'

export const BotAccountStatusParams = lazyZodSchema(() =>
  z.object({ botId: z.string().min(1) }).strict()
)

export type BotAccountLabel = { id: string; label: string }

/** Um apelido do host e a conta dele para o provedor do bot no ambiente do bot (null: sem vínculo). */
export type BotAccountOption = { alias: string; account: BotAccountLabel | null }

export type BotAccountLinkView = BotAccountLink & { accountLabel: string | null }

export type BotAccountStatus = {
  /** Null: o agente do bot não tem contas gerenciadas (só Claude e Codex têm). */
  provider: PinnableAccountAgent | null
  environment: ProjectAgentEnvironment
  /** Este host não fixa conta do provedor no ambiente do bot (WSL, servidor remoto); null fixa. */
  hostRefusal: AgentLaunchAccountInvalidReason | null
  /** A frase do próprio pin para `hostRefusal`, que a UI mostra como veio. */
  hostRefusalMessage: string | null
  aliases: BotAccountOption[]
  /** Null: o bot não tem conta própria e usa a seleção do Orca. */
  primary: BotAccountLinkView | null
  fallback: BotAccountLinkView[]
  /** As trocas feitas pelo fallback, da mais nova para a mais antiga. */
  switches: BotAccountSwitch[]
}
