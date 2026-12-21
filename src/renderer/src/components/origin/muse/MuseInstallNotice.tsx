import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { isMuseMissing, museInstallCommand, openMuseInstallTerminal } from './muse-install'

/** Orca Origin: na seção Muse de Configurações › Contas, oferece instalar o Muse Code quando a
 *  detecção deste computador respondeu sem ele. Contas de outro host não mostram o aviso. */
export function MuseInstallNotice({ local }: { local: boolean }): React.JSX.Element | null {
  const t = useTranslate()
  const museMissing = useAppStoreKey('detectedAgentIds', isMuseMissing)
  if (!local || !museMissing || !museInstallCommand()) {
    return null
  }
  return (
    <div className="my-2 flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium">
          {t('origin.muse.notInstalledTitle', 'Muse isn’t installed on this computer')}
        </p>
        <p className="text-xs text-muted-foreground">
          {t(
            'origin.muse.notInstalledBody',
            'Install Muse Code, then add a Meta account here to keep a separate sign-in per profile.'
          )}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        title={t('origin.muse.installHint', 'Runs Meta’s official installer in a terminal')}
        onClick={() => openMuseInstallTerminal()}
      >
        <Download />
        {t('origin.muse.install', 'Install Muse')}
      </Button>
    </div>
  )
}
