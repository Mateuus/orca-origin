// ORCA-ORIGIN: Configurações › Bots com as opções de bots criados por agentes e descobertos nas personas,
// ligadas (o padrão) e desligadas.
import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { LOCAL_SETTINGS_HOST_SCOPE } from '@/components/settings/host-scope/settings-host-scope'
import { SettingsSection } from '@/components/settings/section-layout/SettingsSection'
import { BotsSettingsPane } from '@/components/settings/bots/BotsSettingsPane'

function Pane(): React.JSX.Element | null {
  const settings = useAppStoreKey('settings')
  if (!settings) {
    return null
  }
  const updateSettings = (updates: Partial<GlobalSettings>): void => {
    useAppStore.setState({ settings: { ...settings, ...updates } })
  }
  return (
    <div className="settings-view-shell px-4">
      <SettingsSection
        id="bots"
        title="Bots"
        description="Your AI teammate with a name, memory and automations."
        forceVisible
      >
        <BotsSettingsPane
          settings={settings}
          updateSettings={updateSettings}
          updateCleanupSettings={updateSettings}
          cleanupHostScope={LOCAL_SETTINGS_HOST_SCOPE}
        />
      </SettingsSection>
    </div>
  )
}

const results = {
  'pairedServerAsks.servers': { servers: [] },
  'workspaceCleanup.preview': { evaluatedAt: 0, rows: [] }
}

const pane = {
  width: 784,
  store: { settings: getDefaultSettings('/Users/test') },
  setup: () => stubBots([], undefined, { results }),
  render: () => (
    <ConfirmationDialogProvider>
      <Pane />
    </ConfirmationDialogProvider>
  )
}

export const optionsOn = defineFixture(pane)

export const optionsOff = defineFixture({
  ...pane,
  store: {
    settings: {
      ...getDefaultSettings('/Users/test'),
      botAgentCreateEnabled: false,
      botPersonaDiscoveryEnabled: false
    }
  }
})
