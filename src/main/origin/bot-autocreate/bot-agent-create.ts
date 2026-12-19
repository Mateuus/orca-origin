// ORCA-ORIGIN: `bots.origin.agentCreate`, o `orca bot create` sem --offer: um agente, de qualquer sessão
// (terminal ou chat), cria o bot na hora. Recusa com a opção "Agentes podem criar bots" desligada. Nasce
// com os padrões seguros do Orca e sem primeiro turno; o dono vê um toast.

import { assertBotNameFree } from '../../bots/bot-free-name'
import type {
  BotAgentCreateRequest,
  BotAgentCreateResult
} from '../../../shared/origin/bot-autocreate/bot-autocreate-contract'
import { isBotAgentCreateEnabled } from '../../../shared/origin/bot-autocreate/bot-autocreate-settings'
import type { BotCreateParams } from '../../../shared/rpc-contract/bots-params'
import { InvalidArgumentError, type RpcContext } from '../../runtime/rpc/core'
import { pushBotAutocreateNotice } from './bot-autocreate-notices'
import {
  botPersonaState,
  createAutocreatedBot,
  serializeBotAutocreate
} from './bot-autocreate-runtime'
import {
  callerAgentLabel,
  readRequestedPersona,
  requestedLaunch,
  resolveBotProject
} from './bot-agent-create-inputs'
import { freePersonaBotName } from './bot-persona-decision'
import { personaAgentSetup, personaBotName, personaSoulPurpose } from './bot-persona-file'
import { type FoundPersona, personaFields, projectOfRepo } from './bot-persona-scan'

export const AGENT_CREATE_OFF =
  'Agentes não podem criar bots neste Orca: "Agentes podem criar bots" está desligado em Configurações › Bots. Proponha com `orca bot create --offer`; o dono cria pelo card.'

type Prepared = { params: BotCreateParams; fullSoul?: string; persona: FoundPersona | null }

async function prepare(
  request: BotAgentCreateRequest,
  context: RpcContext,
  callerAgent: BotCreateParams['agent'] | null
): Promise<Prepared> {
  const store = context.runtime.requireStore()
  const persona = request.personaPath
    ? await readRequestedPersona(store, request.personaPath)
    : null
  if (persona) {
    const handledBy = (await botPersonaState(context.runtime).read())[persona.key]
    const owner = handledBy && context.runtime.bots.list().find((bot) => bot.id === handledBy)
    if (owner) {
      throw new InvalidArgumentError(`O bot ${owner.name} já nasceu de ${persona.agentPath}.`)
    }
  }
  const fields = persona ? personaFields(persona) : {}
  const project = request.project
    ? resolveBotProject(store, request.project)
    : persona?.repo
      ? projectOfRepo(store, persona.repo.repoId)
      : null
  const bots = context.runtime.bots.list()
  let name = request.name
  if (name) {
    try {
      assertBotNameFree(bots, name, null)
    } catch {
      throw new InvalidArgumentError(`Já existe um bot chamado ${name}. Escolha outro --name.`)
    }
  } else if (persona) {
    const wanted = personaBotName(
      fields,
      persona.folder,
      project?.displayName ?? null,
      persona.repo?.displayName ?? null
    )
    name = freePersonaBotName(
      wanted,
      bots.map((bot) => bot.name)
    )
  }
  const setup = personaAgentSetup(fields.agent, fields.model, fields.effort)
  const agent = request.agent ?? setup.agent ?? callerAgent ?? undefined
  // A escolha da persona vale só para o agente dela.
  const launch =
    requestedLaunch(agent, request.model, request.effort) ??
    (agent === setup.agent ? setup.launch : undefined)
  const soul = persona
    ? personaSoulPurpose(request.purpose ?? fields.description, persona.agentPath)
    : null
  const purpose = soul?.purpose ?? request.purpose
  if (!name || !purpose) {
    throw new InvalidArgumentError(
      'Passe --purpose: para que serve o bot, numa frase (ou --persona com um PERSONA.md).'
    )
  }
  return {
    params: {
      name,
      ...(agent ? { agent } : {}),
      ...(launch ? { launch } : {}),
      ...(project ? { projectId: project.id } : {}),
      seed: { purpose }
    },
    ...(soul && !soul.fits ? { fullSoul: soul.full } : {}),
    persona
  }
}

export async function agentCreateBot(
  request: BotAgentCreateRequest,
  context: RpcContext
): Promise<BotAgentCreateResult> {
  const { runtime } = context
  runtime.bots.assertEnabled()
  if (!isBotAgentCreateEnabled(runtime.requireStore().getSettings())) {
    throw new InvalidArgumentError(AGENT_CREATE_OFF)
  }
  const caller = callerAgentLabel(runtime, request.callerSessionId, context.pairedDeviceId)
  return serializeBotAutocreate(async () => {
    const { params, fullSoul, persona } = await prepare(request, context, caller.agent)
    const bot = await createAutocreatedBot(runtime, params, fullSoul)
    if (persona) {
      await botPersonaState(runtime).record({ [persona.key]: bot.id })
    }
    pushBotAutocreateNotice({
      kind: 'agent',
      agent: caller.label,
      botId: bot.id,
      botName: bot.name
    })
    return {
      bot: {
        id: bot.id,
        name: bot.name,
        agent: bot.agent,
        ...(bot.projectId ? { projectId: bot.projectId } : {})
      },
      ...(persona ? { personaPath: persona.agentPath } : {}),
      message: `Bot ${bot.name} criado (${bot.id}), no ${bot.agent}. Ele começa quando o dono falar com ele.`
    }
  })
}
