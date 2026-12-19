// ORCA-ORIGIN: o que a criação por agente e a descoberta de personas compartilham neste runtime: o estado
// das personas tratadas (um por pasta de perfil), uma fila para as duas não se cruzarem e a criação em si,
// com os padrões seguros do Orca e sem primeiro turno.

import { join } from 'node:path'
import type { Bot } from '../../../shared/bot-types'
import { proposalSoul } from '../../../shared/bots/bot-proposal'
import type { BotCreateParams } from '../../../shared/rpc-contract/bots-params'
import { botHomeFolder, localBotHomeFilesystem } from '../../bots/bot-home'
import { getCanonicalUserDataPath } from '../../persistence/loading-store/user-data-path'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { BotPersonaState } from './bot-persona-state'

/** O que a criação automática usa do runtime; a classe com bots já tem tudo antes de virar o serviço. */
export type AutocreateRuntime = Pick<
  OrcaRuntimeService,
  'bots' | 'requireStore' | 'notifyMcpServersChanged'
>

let current: { key: string; state: BotPersonaState } | null = null
let queue: Promise<unknown> = Promise.resolve()

export function botPersonaState(runtime: AutocreateRuntime): BotPersonaState {
  const store = runtime.requireStore()
  const key = store.getProfileStorageDirectory?.() ?? getCanonicalUserDataPath()
  if (current?.key !== key) {
    current = { key, state: new BotPersonaState(key) }
  }
  return current.state
}

/** Uma criação ou varredura por vez: duas não podem decidir a mesma persona ao mesmo tempo. */
export function serializeBotAutocreate<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work)
  queue = run.catch(() => undefined)
  return run
}

/** O SOUL.md de um bot deste host; null quando não há. */
export function readBotSoul(bot: Bot): Promise<string | null> {
  return localBotHomeFilesystem.readText(join(botHomeFolder(bot), 'SOUL.md'))
}

/**
 * Cria como o `bots.create` do Orca, mas sem o primeiro turno: criar vários de uma vez não abre várias
 * sessões de IA; o bot começa quando o dono falar com ele. `permissionMode` nunca é forçado e nenhuma
 * automação é ligada. `fullSoul`: a alma que não coube no seed, escrita depois de criar.
 */
export async function createAutocreatedBot(
  runtime: AutocreateRuntime,
  params: BotCreateParams,
  fullSoul?: string
): Promise<Bot> {
  const bot = await runtime.bots.create(params)
  if (bot.projectId) {
    runtime.notifyMcpServersChanged?.()
  }
  if (fullSoul && params.seed) {
    const path = join(botHomeFolder(bot), 'SOUL.md')
    const written = proposalSoul(bot.name, params.seed)
    const full = proposalSoul(bot.name, { ...params.seed, purpose: fullSoul })
    await localBotHomeFilesystem.replaceText(path, written, full).catch((error: unknown) => {
      console.warn('[bots] não foi possível completar o SOUL.md do bot criado:', error)
    })
  }
  return bot
}
