import React from 'react'
import { FileCog, Plus, UserCog } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  RailPageHeader,
  RailPageMoreMenu,
  RailPagePrimaryButton,
  RailPageRefreshButton
} from '@/components/rail-page/RailPageHeader'
import { useTranslate } from '@/i18n/use-translate'

export type ProjectAgentsProjectOption = { id: string; label: string }

/** Mesmo cabeçalho das páginas do rail (Skills, Automações): título, total, escopo e ações. */
export function ProjectAgentsPageHeader({
  agentCount,
  projects,
  projectId,
  environmentLabel,
  refreshing,
  canWrite,
  onSelectProject,
  onClose,
  onRefresh,
  onCreate,
  onOpenInstructions,
  onOpenAccounts
}: {
  agentCount: number | null
  projects: readonly ProjectAgentsProjectOption[]
  projectId: string | null
  /** "WSL (Ubuntu)": onde os agentes deste projeto rodam. */
  environmentLabel: string | null
  refreshing: boolean
  canWrite: boolean
  onSelectProject: (projectId: string) => void
  onClose: () => void
  onRefresh: () => void
  onCreate: () => void
  onOpenInstructions: () => void
  onOpenAccounts: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const createLabel = t('projectAgents.page.newAgent', 'New agent')
  return (
    <RailPageHeader
      title={t('projectAgents.page.title', 'Project agents')}
      count={agentCount}
      close={{
        label: t('projectAgents.page.close', 'Close project agents'),
        tooltip: t('projectAgents.page.closeTooltip', 'Close · Esc'),
        onClose
      }}
      scope={
        projects.length > 0 ? (
          <Select value={projectId ?? undefined} onValueChange={onSelectProject}>
            <SelectTrigger
              size="xs"
              className="min-w-0 max-w-56"
              aria-label={t('projectAgents.page.project', 'Project')}
            >
              <SelectValue placeholder={t('projectAgents.page.pickProject', 'Pick a project')} />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null
      }
      meta={environmentLabel ?? undefined}
      actions={
        <>
          <RailPageRefreshButton
            label={t('projectAgents.page.refresh', 'Refresh')}
            busy={refreshing}
            disabled={projectId === null || refreshing}
            onRefresh={onRefresh}
          />
          <RailPageMoreMenu>
            <DropdownMenuItem disabled={!canWrite} onSelect={onOpenInstructions}>
              <FileCog />
              {t('projectAgents.page.instructions', 'Project instructions…')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onOpenAccounts}>
              <UserCog />
              {t('projectAgents.page.accounts', 'Accounts and aliases')}
            </DropdownMenuItem>
          </RailPageMoreMenu>
          <RailPagePrimaryButton
            icon={<Plus className="size-3.5" />}
            label={createLabel}
            aria-label={createLabel}
            disabled={!canWrite}
            onClick={onCreate}
          />
        </>
      }
    />
  )
}
