import React from 'react'
import { FileText, MoreHorizontal, Pencil, Play, Star, StarOff, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  LIST_TABLE_ROW_CLASS,
  LIST_TABLE_ROW_DIVIDER_CLASS
} from '@/lib/list-interaction/list-table-layout'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import type { ProjectAgentAccount } from '../../../../../shared/project-agents/project-agent-types'
import { projectAgentRoleLabel } from '../model/project-agent-labels'
import { ProjectAgentStateBadge } from './ProjectAgentStateBadge'
import {
  projectAgentAccountLabel,
  projectAgentCanLaunch,
  projectAgentDisplayName,
  projectAgentExecutionLabel
} from './project-agent-row-model'

export const PROJECT_AGENT_LIST_GRID =
  'grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_10rem_6.5rem] @max-[48rem]/rail-page:grid-cols-[minmax(0,1fr)_10rem_6.5rem]'
/** Colunas que somem quando a página fica estreita; o resumo continua no editor e no lançamento. */
export const PROJECT_AGENT_WIDE_CELL = '@max-[48rem]/rail-page:hidden'

export type ProjectAgentRowActions = {
  onEdit: (agent: ProjectAgentView) => void
  onLaunch: (agent: ProjectAgentView) => void
  onOpenProfile: (agent: ProjectAgentView) => void
  onSetOrchestrator: (agentId: string | null) => void
  onDelete: (agent: ProjectAgentView) => void
}

export function ProjectAgentRow({
  agent,
  accounts,
  last,
  disabled,
  actions
}: {
  agent: ProjectAgentView
  accounts: readonly ProjectAgentAccount[]
  last: boolean
  /** Página sem acesso aos arquivos (WSL parado, SSH): a linha fica só para leitura. */
  disabled: boolean
  actions: ProjectAgentRowActions
}): React.JSX.Element {
  const t = useTranslate()
  const name = projectAgentDisplayName(agent)
  const execution = projectAgentExecutionLabel(t, agent)
  const account = projectAgentAccountLabel(t, agent, accounts)
  const issue = agent.issues[0] ?? null
  const canLaunch = !disabled && projectAgentCanLaunch(agent)
  const launchLabel = t('projectAgents.list.launch', 'Launch')
  const launchProblem = agent.surfaces[agent.routing.primary.surface].problem ?? issue?.message

  return (
    <div
      role="row"
      tabIndex={0}
      data-project-agent-row={agent.id}
      aria-label={name}
      onClick={() => !disabled && actions.onEdit(agent)}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          if (!disabled) {
            actions.onEdit(agent)
          }
        }
      }}
      className={cn(
        PROJECT_AGENT_LIST_GRID,
        LIST_TABLE_ROW_CLASS,
        'py-2.5',
        !last && LIST_TABLE_ROW_DIVIDER_CLASS
      )}
    >
      <div role="cell" className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-medium">{name}</span>
          {agent.isDefaultOrchestrator ? (
            <Badge variant="compactOutline" className="shrink-0">
              {t('projectAgents.list.defaultOrchestrator', 'Default orchestrator')}
            </Badge>
          ) : agent.routing.role === 'orchestrator' ? (
            <Badge variant="compactMuted" className="shrink-0">
              {projectAgentRoleLabel(t, 'orchestrator')}
            </Badge>
          ) : null}
        </div>
        {issue ? (
          <p className="mt-0.5 truncate text-xs text-status-warning-text" title={issue.message}>
            {issue.message}
          </p>
        ) : (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {agent.profile.description ?? agent.profile.relativePath}
          </p>
        )}
      </div>
      <div role="cell" className={cn('min-w-0 truncate text-xs', PROJECT_AGENT_WIDE_CELL)}>
        <span className="text-foreground">{execution.primary}</span>
        <span className="text-muted-foreground"> · {execution.secondary}</span>
      </div>
      <div role="cell" className={cn('min-w-0 truncate text-xs', PROJECT_AGENT_WIDE_CELL)}>
        <span
          className={
            agent.routing.primary.accountAlias ? 'text-foreground' : 'text-muted-foreground'
          }
        >
          {account.primary}
        </span>
        {account.secondary ? (
          <span className="text-muted-foreground"> · {account.secondary}</span>
        ) : null}
      </div>
      <div role="cell" className="min-w-0">
        <ProjectAgentStateBadge state={agent.state} />
      </div>
      <div
        role="cell"
        className="flex items-center justify-end gap-0.5"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            {/* Por que span: um botão desabilitado não recebe o hover que mostra o motivo. */}
            <span className="inline-flex">
              <Button
                variant="ghost"
                size="xs"
                disabled={!canLaunch}
                onClick={() => actions.onLaunch(agent)}
                aria-label={t('projectAgents.list.launchNamed', 'Launch {{name}}', { name })}
              >
                <Play />
                {launchLabel}
              </Button>
            </span>
          </TooltipTrigger>
          {!canLaunch && !disabled && launchProblem ? (
            <TooltipContent side="top" sideOffset={4} className="max-w-72">
              {launchProblem}
            </TooltipContent>
          ) : null}
        </Tooltip>
        <ProjectAgentRowMenu agent={agent} name={name} disabled={disabled} actions={actions} />
      </div>
    </div>
  )
}

function ProjectAgentRowMenu({
  agent,
  name,
  disabled,
  actions
}: {
  agent: ProjectAgentView
  name: string
  disabled: boolean
  actions: ProjectAgentRowActions
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('projectAgents.list.actionsFor', 'Actions for {{name}}', { name })}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={disabled} onSelect={() => actions.onEdit(agent)}>
          <Pencil />
          {t('projectAgents.list.edit', 'Edit')}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!agent.profile.exists}
          onSelect={() => actions.onOpenProfile(agent)}
        >
          <FileText />
          {t('projectAgents.list.openProfile', 'Open .md in editor')}
        </DropdownMenuItem>
        {agent.isDefaultOrchestrator ? (
          <DropdownMenuItem disabled={disabled} onSelect={() => actions.onSetOrchestrator(null)}>
            <StarOff />
            {t('projectAgents.list.clearOrchestrator', 'Remove as default orchestrator')}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            disabled={disabled}
            onSelect={() => actions.onSetOrchestrator(agent.id)}
          >
            <Star />
            {t('projectAgents.list.makeOrchestrator', 'Make default orchestrator')}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={disabled}
          onSelect={() => actions.onDelete(agent)}
        >
          <Trash2 />
          {t('projectAgents.list.delete', 'Delete…')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
