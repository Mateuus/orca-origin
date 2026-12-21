import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { getRendererAppPlatform } from '@/app-shell/platform/renderer-app-platform'
import { persistAgentLaunchTabOrder } from '@/lib/agent-session/launch/pane/launch-agent-tab-order'
import { agentSessionInstallCommand } from '../../../../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'

// Orca Origin: "Instalar Muse" roda o instalador oficial da Meta num terminal deste computador,
// no workspace ativo, como o Chat faz com o Claude Code.

export function museInstallCommand(): string | null {
  return agentSessionInstallCommand('muse', getRendererAppPlatform())
}

/** True quando a detecção local já respondeu e o Muse não está entre os agentes encontrados. */
export function isMuseMissing(detectedAgentIds: readonly string[] | null | undefined): boolean {
  return Array.isArray(detectedAgentIds) && !detectedAgentIds.includes('muse')
}

export function openMuseInstallTerminal(): void {
  const command = museInstallCommand()
  if (!command) {
    toast.error(translate('origin.muse.openFailed', 'Could not open a terminal for this command.'))
    return
  }
  runInNewTerminal(
    command,
    translate(
      'origin.muse.installing',
      'The Muse installer is running in a terminal. When it finishes, add an account here or run `muse login`.'
    )
  )
}

/** Abre um terminal rodando `orca account add --agent muse`: os terminais do Orca Origin já
 *  usam a CLI do fork, e o login Meta cai num perfil novo. */
export function openMuseAccountAddTerminal(): void {
  runInNewTerminal(
    'orca account add --agent muse',
    translate(
      'origin.muse.signingIn',
      'Approve the code in your browser. The new Muse account shows up here when sign-in finishes.'
    )
  )
}

function runInNewTerminal(command: string, startedMessage: string): void {
  const store = useAppStore.getState()
  const worktreeId = store.activeWorktreeId
  if (!worktreeId) {
    void window.api.ui.writeClipboardText(command).catch(() => {})
    toast.message(
      translate(
        'origin.muse.noWorkspace',
        'Open a workspace to run this command. It was copied to the clipboard.'
      )
    )
    return
  }
  try {
    const tab = store.createTab(worktreeId, undefined, undefined, {
      pendingStartup: { command },
      viewMode: 'terminal'
    })
    store.setActiveTabType('terminal', worktreeId)
    persistAgentLaunchTabOrder(worktreeId, tab.id)
    if (store.activeView === 'settings') {
      store.closeSettingsPage()
    }
    toast.message(startedMessage)
  } catch {
    toast.error(translate('origin.muse.openFailed', 'Could not open a terminal for this command.'))
  }
}
