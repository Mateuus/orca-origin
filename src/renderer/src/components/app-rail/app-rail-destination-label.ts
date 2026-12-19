import type { useTranslate } from '@/i18n/use-translate'
import type { AppRailDestinationId } from './app-rail-destinations'
export function appRailDestinationLabel(
  t: ReturnType<typeof useTranslate>,
  id: AppRailDestinationId
): string {
  switch (id) {
    case 'tasks':
      return t('auto.components.sidebar.SidebarNav.fee535205b', 'Tasks')
    case 'automations':
      return t('auto.components.sidebar.SidebarNav.f323383e9a', 'Automations')
    case 'artifacts':
      return t('auto.components.sidebar.SidebarNav.artifacts', 'Artifacts')
    case 'skills':
      return t('auto.components.sidebar.SidebarNav.skills', 'Skills')
    // ORCA-ORIGIN: página "Agentes de projeto".
    case 'project-agents':
      return t('projectAgents.page.title', 'Project agents')
    case 'plugins':
      return t('auto.components.settings.PluginsSettingsSection.title', 'Plugins')
    case 'mobile':
      return t('auto.components.sidebar.SidebarNav.1b5c41caee', 'Orca Mobile')
  }
}
