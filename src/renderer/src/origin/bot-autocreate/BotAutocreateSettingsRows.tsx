// ORCA-ORIGIN: as linhas "Agentes podem criar bots" e "Criar bots a partir de .orca/bot/*/PERSONA.md"
// no grupo de opções de Configurações › Bots, com o mesmo componente das vizinhas. Ligadas por padrão;
// o desktop copia os valores para os hosts WSL.

import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import {
  isBotAgentCreateEnabled,
  isBotPersonaDiscoveryEnabled
} from '../../../../shared/origin/bot-autocreate/bot-autocreate-settings'
import { useTranslate } from '@/i18n/use-translate'
import { SettingsSwitchRow } from '@/components/settings/form-controls/SettingsFormControls'
import { agentCreateCopy, personaDiscoveryCopy } from './bot-autocreate-copy'

export function BotAutocreateSettingsRows({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const agentCreate = isBotAgentCreateEnabled(settings)
  const discovery = isBotPersonaDiscoveryEnabled(settings)
  const agentCopy = agentCreateCopy(t)
  const discoveryCopy = personaDiscoveryCopy(t)
  return (
    <>
      <SettingsSwitchRow
        label={agentCopy.title}
        description={agentCopy.description}
        checked={agentCreate}
        onChange={() => updateSettings({ botAgentCreateEnabled: !agentCreate })}
      />
      <SettingsSwitchRow
        label={discoveryCopy.title}
        description={discoveryCopy.description}
        checked={discovery}
        onChange={() => updateSettings({ botPersonaDiscoveryEnabled: !discovery })}
      />
    </>
  )
}
