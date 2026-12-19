// ORCA-ORIGIN: os métodos RPC do fork que criam bots sem o diálogo "Novo bot": `bots.origin.agentCreate`
// (um agente cria, pela CLI), `bots.origin.discover` (varre as personas `.orca/bot/<pasta>/PERSONA.md`),
// `bots.origin.autocreateNotices` (os avisos que as janelas mostram como toast) e
// `bots.origin.autocreateSettings` (o desktop copia as duas opções para um host WSL).

import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { BOT_AGENTS, BOT_NAME_MAX_LENGTH } from '../../bot-types'
import { BOT_PURPOSE_MAX_LENGTH } from '../../bots/bot-proposal'

export const BOT_AGENT_CREATE_METHOD = 'bots.origin.agentCreate'
export const BOT_PERSONA_DISCOVER_METHOD = 'bots.origin.discover'
export const BOT_AUTOCREATE_NOTICES_METHOD = 'bots.origin.autocreateNotices'
export const BOT_AUTOCREATE_SETTINGS_METHOD = 'bots.origin.autocreateSettings'

const text = (max: number) => z.string().trim().min(1).max(max)

export const BotAgentCreateParams = lazyZodSchema(() =>
  z
    .object({
      name: text(BOT_NAME_MAX_LENGTH)
        .refine((name) => !/\p{Cc}/u.test(name), 'Bot names cannot contain control characters')
        .optional(),
      purpose: text(BOT_PURPOSE_MAX_LENGTH).optional(),
      agent: z.enum(BOT_AGENTS).optional(),
      model: text(512).optional(),
      effort: text(64).optional(),
      /** Id ou nome de um Projeto Orca deste host. */
      project: text(256).optional(),
      /** Caminho absoluto de um PERSONA.md, como este host o lê. */
      personaPath: text(4096).optional(),
      /** A sessão do agente que chamou, só para dizer no aviso quem criou. */
      callerSessionId: text(256).optional()
    })
    .strict()
    .refine((params) => params.name || params.personaPath, {
      message: 'Pass --name, or --persona with a PERSONA.md.'
    })
)

export const BotAutocreateNoticesParams = lazyZodSchema(() =>
  z.object({ after: z.number().int().nonnegative().optional() }).strict()
)

export const BotAutocreateSettingsParams = lazyZodSchema(() =>
  z
    .object({
      botAgentCreateEnabled: z.boolean().optional(),
      botPersonaDiscoveryEnabled: z.boolean().optional()
    })
    .strict()
)

export type BotAgentCreateRequest = z.infer<typeof BotAgentCreateParams>

export type BotAgentCreateResult = {
  bot: { id: string; name: string; agent: string; projectId?: string }
  /** O PERSONA.md de que o bot nasceu, quando houve um. */
  personaPath?: string
  message: string
}

/** Por que a descoberta não criou nem ligou um bot para uma persona. */
export type BotPersonaSkipReason =
  /** Já tratada antes: o bot dela existe. */
  | 'known'
  /** Já tratada antes e o dono apagou o bot: não volta sozinho. */
  | 'deleted'
  /** O arquivo não pôde ser lido ou passou do tamanho. */
  | 'unreadable'
  /** A criação falhou; o motivo vai em `detail`. */
  | 'failed'

export type BotPersonaDiscoveryEntry = {
  folder: string
  personaPath: string
  botId?: string
  botName?: string
  reason?: BotPersonaSkipReason
  detail?: string
}

export type BotPersonaDiscoveryResult = {
  /** Repositórios deste host varridos. */
  repos: number
  created: BotPersonaDiscoveryEntry[]
  linked: BotPersonaDiscoveryEntry[]
  skipped: BotPersonaDiscoveryEntry[]
}

export type BotAutocreateNotice = {
  seq: number
  at: number
  botId: string
  botName: string
} & (
  | {
      kind: 'agent'
      /** Quem criou, quando o host sabe: o nome do agente ou do bot. */ agent: string | null
    }
  | { kind: 'persona'; folder: string }
)

export type BotAutocreateNoticesResult = {
  notices: BotAutocreateNotice[]
  /** O último `seq` deste host, para a próxima leitura. */
  latest: number
  /** O relógio do host, para a janela comparar `at` sem depender do próprio. */
  now: number
  /** Muda a cada partida do runtime: com outro valor, o `seq` recomeçou. */
  epoch: string
}
