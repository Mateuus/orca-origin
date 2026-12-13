import type { CliInstallStatus } from '../../shared/cli/cli-install-types'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { ORIGIN_CLI_REGISTRATION_DETAIL } from '../../shared/origin/origin-product-identity'

/** ORCA-ORIGIN: o app empacotado não registra o comando global; ORCA_CLI_INSTALL_PATH escolhe outro caminho. */
export function isOriginGlobalCliRegistrationBlocked(commandPathOverride: string | null): boolean {
  // Lê o ambiente real, não as opções do instalador, para os testes de registro seguirem válidos.
  return hasAppEnvironment() && getAppEnvironment().isPackaged() && !commandPathOverride
}

// ORCA-ORIGIN: o comando global é do Orca oficial; launcherPath nulo também desliga o registro no WSL.
export function originCliRegistrationDisabledStatus(
  platform: NodeJS.Platform,
  commandName: string
): CliInstallStatus {
  return {
    platform,
    commandName,
    commandPath: null,
    pathDirectory: null,
    pathConfigured: false,
    launcherPath: null,
    installMethod: null,
    supported: false,
    state: 'unsupported',
    currentTarget: null,
    unsupportedReason: 'platform_not_supported',
    detail: ORIGIN_CLI_REGISTRATION_DETAIL
  }
}
