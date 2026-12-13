import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'

// Visível por padrão: só um "Ocultar" explícito grava `false`.
export function shouldShowProjectAgentsButton(
  settings: Partial<Pick<GlobalSettings, 'showProjectAgentsButton'>> | null | undefined
): boolean {
  return settings?.showProjectAgentsButton !== false
}
