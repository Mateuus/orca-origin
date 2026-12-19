// ORCA-ORIGIN: uma passada da descoberta de personas neste runtime: varre os repositórios, decide cada
// `.orca/bot/<pasta>/PERSONA.md` (criar, ligar ou ignorar), cria sem primeiro turno, grava o que tratou e
// deixa o aviso para o toast. A rotina automática e `orca bot discover` passam por aqui.

import type { Bot } from '../../../shared/bot-types'
import type {
  BotPersonaDiscoveryEntry,
  BotPersonaDiscoveryResult
} from '../../../shared/origin/bot-autocreate/bot-autocreate-contract'
import type { BotCreateParams } from '../../../shared/rpc-contract/bots-params'
import { pushBotAutocreateNotice } from './bot-autocreate-notices'
import {
  type AutocreateRuntime,
  botPersonaState,
  createAutocreatedBot,
  readBotSoul,
  serializeBotAutocreate
} from './bot-autocreate-runtime'
import { decidePersona } from './bot-persona-decision'
import { personaAgentSetup, personaBotName, personaSoulPurpose } from './bot-persona-file'
import {
  type FoundPersona,
  personaFields,
  personaRepos,
  scanRepoPersonas
} from './bot-persona-scan'

/** O pedido de criação de um bot a partir da persona, e a alma inteira quando ela não coube no seed. */
export function personaCreateParams(
  persona: FoundPersona,
  name: string
): { params: BotCreateParams; fullSoul?: string } {
  const fields = personaFields(persona)
  const setup = personaAgentSetup(fields.agent, fields.model, fields.effort)
  if (setup.ignored.length > 0) {
    console.warn(
      `[bots] ${persona.nativePath}: valores ignorados no frontmatter: ${setup.ignored.join(', ')}`
    )
  }
  const soul = personaSoulPurpose(fields.description, persona.agentPath)
  return {
    params: {
      name,
      ...(setup.agent ? { agent: setup.agent } : {}),
      ...(setup.launch ? { launch: setup.launch } : {}),
      ...(persona.repo?.projectId ? { projectId: persona.repo.projectId } : {}),
      seed: { purpose: soul.purpose }
    },
    ...(soul.fits ? {} : { fullSoul: soul.full })
  }
}

function entryOf(persona: FoundPersona, extra: Partial<BotPersonaDiscoveryEntry> = {}) {
  return { folder: persona.folder, personaPath: persona.agentPath, ...extra }
}

async function soulsOf(bots: readonly Bot[], skip: ReadonlySet<string>) {
  const souls = new Map<string, string | null>()
  await Promise.all(
    bots
      .filter((bot) => !skip.has(bot.id))
      .map(async (bot) => souls.set(bot.id, await readBotSoul(bot)))
  )
  return souls
}

async function discover(runtime: AutocreateRuntime): Promise<BotPersonaDiscoveryResult> {
  const repos = personaRepos(runtime.requireStore())
  const personas = (await Promise.all(repos.map(scanRepoPersonas))).flat()
  const result: BotPersonaDiscoveryResult = {
    repos: repos.length,
    created: [],
    linked: [],
    skipped: []
  }
  if (personas.length === 0) {
    return result
  }
  const state = botPersonaState(runtime)
  const handled = { ...(await state.read()) }
  const bots = [...runtime.bots.list()]
  const unhandled = personas.some((persona) => !handled[persona.key])
  const souls = unhandled ? await soulsOf(bots, new Set(Object.values(handled))) : new Map()
  const takenNames: string[] = []
  for (const persona of personas) {
    const fields = personaFields(persona)
    const wantedName = personaBotName(
      fields,
      persona.folder,
      persona.repo?.projectName ?? null,
      persona.repo?.displayName ?? null
    )
    const decision = decidePersona({
      key: persona.key,
      citedAs: [persona.agentPath, persona.nativePath],
      wantedName,
      handled,
      bots,
      soulOf: (botId) => souls.get(botId) ?? null,
      takenNames
    })
    if (decision.kind === 'known' || decision.kind === 'deleted') {
      result.skipped.push(entryOf(persona, { botId: decision.botId, reason: decision.kind }))
      continue
    }
    if (decision.kind === 'link') {
      handled[persona.key] = decision.botId
      await state.record({ [persona.key]: decision.botId })
      const bot = bots.find((entry) => entry.id === decision.botId)
      result.linked.push(entryOf(persona, { botId: decision.botId, botName: bot?.name }))
      continue
    }
    if (persona.source === null) {
      result.skipped.push(entryOf(persona, { reason: 'unreadable' }))
      continue
    }
    try {
      const { params, fullSoul } = personaCreateParams(persona, decision.name)
      const bot = await createAutocreatedBot(runtime, params, fullSoul)
      handled[persona.key] = bot.id
      await state.record({ [persona.key]: bot.id })
      bots.push(bot)
      takenNames.push(bot.name)
      pushBotAutocreateNotice({
        kind: 'persona',
        botId: bot.id,
        botName: bot.name,
        folder: persona.folder
      })
      result.created.push(entryOf(persona, { botId: bot.id, botName: bot.name }))
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      console.warn(`[bots] não foi possível criar o bot de ${persona.nativePath}:`, error)
      result.skipped.push(entryOf(persona, { reason: 'failed', detail }))
    }
  }
  return result
}

/** Uma passada, na fila das criações automáticas. Quem chama confere as opções. */
export function runPersonaDiscovery(
  runtime: AutocreateRuntime
): Promise<BotPersonaDiscoveryResult> {
  return serializeBotAutocreate(() => discover(runtime))
}
