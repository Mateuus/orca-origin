// ORCA-ORIGIN: os métodos `bots.origin.*` de bots criados sem o diálogo "Novo bot". Nenhum é compartilhado
// com teammates (`refused` em teammate-method-classes.json). O `bots.create` do Orca e o `ownerOnly` dele
// não mudam: a criação por agente é este método próprio, que a opção em Configurações liga e desliga.

import {
  BOT_AGENT_CREATE_METHOD,
  BOT_AUTOCREATE_NOTICES_METHOD,
  BOT_AUTOCREATE_SETTINGS_METHOD,
  BOT_PERSONA_DISCOVER_METHOD,
  BotAgentCreateParams,
  BotAutocreateNoticesParams,
  BotAutocreateSettingsParams
} from '../../../shared/origin/bot-autocreate/bot-autocreate-contract'
import {
  botAutocreateSettingsOf,
  isBotPersonaDiscoveryEnabled
} from '../../../shared/origin/bot-autocreate/bot-autocreate-settings'
import { isAgentRpcCaller } from '../../runtime/rpc/callers/rpc-caller-identity'
import { defineMethod, InvalidArgumentError, notShared } from '../../runtime/rpc/core'
import { readBotAutocreateNotices } from './bot-autocreate-notices'

const DISCOVERY_OFF =
  'A descoberta de bots está desligada neste Orca: ligue "Criar bots a partir de .orca/bot/*/PERSONA.md" em Configurações › Bots.'

export const BOT_AUTOCREATE_METHODS = [
  defineMethod({
    name: BOT_AGENT_CREATE_METHOD,
    ...notShared('workspace'),
    params: BotAgentCreateParams,
    handler: async (params, context) =>
      (await import('./bot-agent-create')).agentCreateBot(params, context)
  }),
  defineMethod({
    name: BOT_PERSONA_DISCOVER_METHOD,
    ...notShared('workspace'),
    params: null,
    handler: async (_params, { runtime }) => {
      runtime.bots.assertEnabled()
      if (!isBotPersonaDiscoveryEnabled(runtime.requireStore().getSettings())) {
        throw new InvalidArgumentError(DISCOVERY_OFF)
      }
      return (await import('./bot-persona-discovery')).runPersonaDiscovery(runtime)
    }
  }),
  defineMethod({
    name: BOT_AUTOCREATE_NOTICES_METHOD,
    ...notShared('workspace'),
    params: BotAutocreateNoticesParams,
    handler: async (params) => readBotAutocreateNotices(params.after)
  }),
  // O desktop dono de um host WSL copia as duas opções para o orcad dele; um agente nunca as muda.
  defineMethod({
    name: BOT_AUTOCREATE_SETTINGS_METHOD,
    ...notShared('settings-write'),
    params: BotAutocreateSettingsParams,
    handler: async (params, context) => {
      if (isAgentRpcCaller(context.caller) || context.clientKind === 'mobile') {
        throw new InvalidArgumentError('Só o Orca desktop dono deste host muda estas opções.')
      }
      const store = context.runtime.requireStore()
      if (Object.keys(params).length > 0) {
        store.updateSettings?.(params, { notifyListeners: true })
      }
      return botAutocreateSettingsOf(store.getSettings())
    }
  })
] as const
