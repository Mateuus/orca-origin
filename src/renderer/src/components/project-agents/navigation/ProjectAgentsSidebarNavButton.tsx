import { appStoreActions } from '@/store/actions'
import { useAppStoreKey, useAppStoreFields } from '@/store/use-app-store-keys'
import React from 'react'
import { UsersRound } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import {
  HideSidebarMenu,
  SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME
} from '@/components/sidebar/chrome/sidebar-nav-controls'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { shouldShowProjectAgentsButton } from './project-agents-nav-visibility'

/** A linha "Agentes de projeto" da lista lateral, igual às de Skills e Automações; com o rail ligado, mora no rail. */
export function ProjectAgentsSidebarNavButton(): React.JSX.Element | null {
  const t = useTranslate()
  const shown = useAppStoreKey('settings', shouldShowProjectAgentsButton)
  const railVisible = useAppStoreFields(['settings', 'appRailIntroStage'], selectAppRailVisible)
  const active = useAppStoreKey('activeView', (view) => view === 'project-agents')
  const openPage = appStoreActions.openProjectAgentsPage
  const updateSettings = appStoreActions.updateSettings
  if (!shown || railVisible) {
    return null
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          type="button"
          onClick={openPage}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight transition-colors',
            active
              ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
              : 'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
          )}
        >
          <UsersRound
            className={cn('size-4 shrink-0', !active && SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME)}
            strokeWidth={active ? 2.25 : 1.75}
          />
          <span className="flex-1">{t('projectAgents.page.title', 'Project agents')}</span>
        </button>
      </ContextMenuTrigger>
      <HideSidebarMenu onHide={() => void updateSettings({ showProjectAgentsButton: false })} />
    </ContextMenu>
  )
}
