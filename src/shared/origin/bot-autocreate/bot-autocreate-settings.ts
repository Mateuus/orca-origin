// ORCA-ORIGIN: as duas opções de Configurações › Bots que deixam bots nascerem sem o diálogo "Novo bot":
// criados por um agente (`orca bot create` sem --offer) e descobertos em `.orca/bot/<pasta>/PERSONA.md`.
// Ausente vale ligado, como pediu o dono.

export type BotAutocreateGlobalSettings = {
  /** Agentes podem criar bots direto pela CLI. Ausente: ligado. */
  botAgentCreateEnabled?: boolean
  /** Bots nascem das personas `.orca/bot/<pasta>/PERSONA.md` dos repositórios. Ausente: ligado. */
  botPersonaDiscoveryEnabled?: boolean
}

export type BotAutocreateSettingKey = keyof BotAutocreateGlobalSettings

export const BOT_AUTOCREATE_SETTING_KEYS: readonly BotAutocreateSettingKey[] = [
  'botAgentCreateEnabled',
  'botPersonaDiscoveryEnabled'
]

function readFlag(settings: unknown, key: BotAutocreateSettingKey): boolean {
  if (typeof settings !== 'object' || settings === null) {
    return true
  }
  return Reflect.get(settings, key) !== false
}

export function isBotAgentCreateEnabled(settings: unknown): boolean {
  return readFlag(settings, 'botAgentCreateEnabled')
}

export function isBotPersonaDiscoveryEnabled(settings: unknown): boolean {
  return readFlag(settings, 'botPersonaDiscoveryEnabled')
}

/** As duas opções como o desktop manda a um host WSL. */
export function botAutocreateSettingsOf(settings: unknown): Required<BotAutocreateGlobalSettings> {
  return {
    botAgentCreateEnabled: isBotAgentCreateEnabled(settings),
    botPersonaDiscoveryEnabled: isBotPersonaDiscoveryEnabled(settings)
  }
}
