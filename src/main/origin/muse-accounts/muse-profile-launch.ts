import type { ManagedDataAccountService } from '../../managed-data-accounts/service'
import { mirrorMuseSettingsIntoProfile, museProfileEnvironment } from './muse-account-profile'

/** Abre o terminal do Muse no perfil escolhido. Sem perfil (padrão do sistema), não mexe em nada. */
export function applyMuseProfileEnvironment(
  service: Pick<ManagedDataAccountService, 'captureOriginalEnvironment'>,
  environment: Record<string, string>,
  vaultEnvironment: Record<string, string>
): void {
  const selected = museProfileEnvironment(vaultEnvironment)
  const configHome = selected.XDG_CONFIG_HOME
  if (!configHome) {
    return
  }
  service.captureOriginalEnvironment(environment, selected)
  void mirrorMuseSettingsIntoProfile(configHome)
  environment.XDG_CONFIG_HOME = configHome
  // O shell do painel reaplica o perfil depois dos rc do usuário; filhos restauram o original.
  environment.ORCA_DATA_ACCOUNT_CONFIG_HOME = configHome
  environment.ORCA_DATA_ACCOUNT_PROVIDER = 'muse'
}
