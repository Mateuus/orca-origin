import type { App } from 'electron'

/**
 * Registers `orca://` with Windows, which NSIS installs leave unregistered; macOS reads it from
 * Info.plist and Linux packages from the desktop entry. Only packaged desktop launches register,
 * so dev, test and serve runs never take over the machine's handler.
 */
export function registerOrcaProtocolClient(
  app: Pick<
    App,
    | 'isPackaged'
    | 'isDefaultProtocolClient'
    | 'setAsDefaultProtocolClient'
    | 'getApplicationNameForProtocol'
  >,
  options: { platform: NodeJS.Platform; desktopLaunch: boolean }
): boolean {
  if (options.platform !== 'win32' || !app.isPackaged || !options.desktopLaunch) {
    return false
  }
  // ORCA-ORIGIN: orca:// é do Orca oficial; o fork só assume quando nenhum app registrou o esquema.
  if (app.isDefaultProtocolClient('orca') || app.getApplicationNameForProtocol('orca://')) {
    return false
  }
  try {
    return app.setAsDefaultProtocolClient('orca')
  } catch (error) {
    console.warn('[protocol] Failed to register orca:// links:', error)
    return false
  }
}
