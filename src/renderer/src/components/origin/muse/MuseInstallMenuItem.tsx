import { Download } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { isLocalExecutionHost } from '../../../../../shared/execution-host/execution-host'
import type { NewTabAgentMenuModel } from '@/components/agent/launch-menu/new-tab-agent-menu-model'
import { isMuseMissing, museInstallCommand, openMuseInstallTerminal } from './muse-install'

/** Orca Origin: oferta "Instalar Muse" no menu + e no seletor de agentes, só no host local e
 *  só depois que a detecção respondeu sem o Muse. Some se o Muse estiver desativado. */
export function MuseInstallMenuItem({
  model,
  disabled,
  variant = 'launch'
}: {
  model?: NewTabAgentMenuModel
  disabled?: boolean
  variant?: 'launch' | 'create'
}): React.JSX.Element | null {
  const t = useTranslate()
  const localMuseMissing = useAppStoreKey('detectedAgentIds', isMuseMissing)
  const museDisabled = useAppStoreKey(
    'settings',
    (settings) => settings?.disabledTuiAgents?.includes('muse') === true
  )
  const settled = model?.state === 'settled' ? model : undefined
  const hostId = settled
    ? (settled.pickerContext?.executionHostId ?? settled.rows[0]?.executionHostId)
    : undefined
  if (model && !settled) {
    return null
  }
  if (hostId && !isLocalExecutionHost(hostId)) {
    return null
  }
  const museMissing = settled?.detection.detectedIds
    ? isMuseMissing(settled.detection.detectedIds)
    : localMuseMissing
  if (museDisabled || !museMissing || !museInstallCommand()) {
    return null
  }
  return (
    <DropdownMenuItem
      variant={variant}
      disabled={disabled}
      title={t('origin.muse.installHint', 'Runs Meta’s official installer in a terminal')}
      onSelect={() => openMuseInstallTerminal()}
    >
      <AgentIcon agent="muse" size={14} />
      <span className="min-w-0 flex-1 truncate">{t('origin.muse.install', 'Install Muse')}</span>
      <Download className="size-3.5 text-muted-foreground" aria-hidden />
    </DropdownMenuItem>
  )
}
