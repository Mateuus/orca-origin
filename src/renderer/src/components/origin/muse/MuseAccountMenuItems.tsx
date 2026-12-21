import { Download, LogIn } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  isMuseMissing,
  museInstallCommand,
  openMuseAccountAddTerminal,
  openMuseInstallTerminal
} from './muse-install'

/** Orca Origin: itens do menu "Adicionar conta" da seção Muse (só neste computador). */
export function MuseAccountMenuItems(): React.JSX.Element {
  const t = useTranslate()
  const museMissing = useAppStoreKey('detectedAgentIds', isMuseMissing)
  return (
    <>
      <DropdownMenuItem onSelect={() => openMuseAccountAddTerminal()}>
        <LogIn />
        {t('origin.muse.addAccount', 'Sign in with a Meta account')}
      </DropdownMenuItem>
      {museMissing && museInstallCommand() ? (
        <DropdownMenuItem onSelect={() => openMuseInstallTerminal()}>
          <Download />
          {t('origin.muse.install', 'Install Muse')}
        </DropdownMenuItem>
      ) : null}
    </>
  )
}
