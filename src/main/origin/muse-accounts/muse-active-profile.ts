import { hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { getManagedDataAccountService } from '../../managed-data-accounts/service'
import { museProfileEnvironment } from './muse-account-profile'

/** Ambiente do perfil Muse ativo, para leituras de fundo (como `muse usage`) mostrarem a conta
 *  escolhida em Configurações › Contas. Vazio no padrão do sistema ou se o cofre não abrir. */
export function activeMuseProfileEnvironment(): Record<string, string> {
  if (!hasAppEnvironment()) {
    return {}
  }
  try {
    return museProfileEnvironment(getManagedDataAccountService().launchEnvironment('muse'))
  } catch {
    return {}
  }
}
