import React from 'react'
import { ArrowUpRight, Play, RefreshCw, Star, UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentEnvironmentLabel } from '../../../../../shared/project-agents/project-agent-environment'
import {
  projectAgentCanLaunch,
  projectAgentDisplayName,
  projectAgentExecutionLabel,
  sortProjectAgents
} from '../list/project-agent-row-model'
import { projectAgentStateLabel } from '../model/project-agent-labels'
import type { ProjectAgentsLoadState } from '../model/use-project-agents-data'

const SKELETON_ROWS = [0, 1, 2]

function SidebarMessage({
  title,
  copy,
  action
}: {
  title: string
  copy?: string
  action?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <UsersRound className="size-6 text-muted-foreground opacity-60" aria-hidden />
      <p className="text-sm text-foreground">{title}</p>
      {copy ? <p className="text-xs leading-5 text-muted-foreground">{copy}</p> : null}
      {action}
    </div>
  )
}

function AgentRow({
  agent,
  onLaunch
}: {
  agent: ProjectAgentView
  onLaunch: (agent: ProjectAgentView) => void
}): React.JSX.Element {
  const t = useTranslate()
  const name = projectAgentDisplayName(agent)
  const execution = projectAgentExecutionLabel(t, agent)
  const canLaunch = projectAgentCanLaunch(agent)
  const launchLabel = t('projectAgents.sidebar.launch', 'Start {{name}}', { name })
  return (
    <li className="group -mx-1 flex items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-accent/50">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {agent.isDefaultOrchestrator ? (
            <Star
              className="size-3 shrink-0 text-muted-foreground"
              aria-label={t('projectAgents.orchestrator.label', 'Default orchestrator')}
            />
          ) : null}
          <span className="truncate text-xs font-medium text-foreground">{name}</span>
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="truncate">
            {execution.primary} · {execution.secondary}
          </span>
          {agent.state === 'valid' ? null : (
            <span className="shrink-0 text-status-warning-text">
              {projectAgentStateLabel(t, agent.state)}
            </span>
          )}
        </div>
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* Por que: o Button não aceita efeitos; quem some e aparece no hover é o invólucro. */}
          <span className="shrink-0 can-hover:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={launchLabel}
              disabled={!canLaunch}
              onClick={() => onLaunch(agent)}
            >
              <Play />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent side="left">
          {canLaunch
            ? launchLabel
            : (agent.issues[0]?.message ?? t('projectAgents.list.cannotLaunch', 'Can’t start yet'))}
        </TooltipContent>
      </Tooltip>
    </li>
  )
}

/** Aba compacta da barra lateral direita: os agentes do projeto ativo e o lançamento rápido. */
export function ProjectAgentsSidebarView({
  projectLabel,
  load,
  onLaunch,
  onRetry,
  onOpenPage
}: {
  projectLabel: string | null
  load: ProjectAgentsLoadState
  onLaunch: (agent: ProjectAgentView) => void
  onRetry: () => void
  onOpenPage: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const snapshot = load.status === 'ready' ? load.snapshot : null
  const subtitle = [
    projectLabel,
    snapshot ? projectAgentEnvironmentLabel(snapshot.projectEnvironment) : null
  ]
    .filter(Boolean)
    .join(' · ')

  const body = ((): React.ReactNode => {
    switch (load.status) {
      case 'no-project':
        return <SidebarMessage title={t('projectAgents.state.noProjectTitle', 'No project open')} />
      case 'unroutable':
        return (
          <SidebarMessage title={t('projectAgents.state.sshTitle', 'Not available over SSH')} />
        )
      case 'loading':
        return (
          <ul className="space-y-1 px-3 py-2" aria-busy="true">
            {SKELETON_ROWS.map((row) => (
              <li key={row} className="space-y-1.5 px-1 py-1.5">
                <div className="h-3 w-32 animate-pulse rounded bg-muted/70" />
                <div className="h-2.5 w-44 animate-pulse rounded bg-muted/50" />
              </li>
            ))}
          </ul>
        )
      case 'error':
        return (
          <SidebarMessage
            title={t('projectAgents.state.errorTitle', 'Could not read project agents')}
            copy={load.message}
            action={
              <Button variant="outline" size="xs" onClick={onRetry}>
                <RefreshCw />
                {t('projectAgents.common.retry', 'Try again')}
              </Button>
            }
          />
        )
      case 'ready':
        break
    }
    if (!snapshot) {
      return null
    }
    if (snapshot.availability === 'wsl-distro-stopped') {
      return <SidebarMessage title={t('projectAgents.state.wslTitle', 'WSL distro is stopped')} />
    }
    if (snapshot.availability === 'ssh-unsupported') {
      return <SidebarMessage title={t('projectAgents.state.sshTitle', 'Not available over SSH')} />
    }
    if (snapshot.agents.length === 0) {
      return (
        <SidebarMessage
          title={t('projectAgents.sidebar.emptyTitle', 'No agents in this project')}
          copy={t(
            'projectAgents.sidebar.emptyCopy',
            'Create one in the full page, with its account and model.'
          )}
          action={
            <Button variant="outline" size="xs" onClick={onOpenPage}>
              {t('projectAgents.sidebar.setUp', 'Set up agents')}
            </Button>
          }
        />
      )
    }
    return (
      <ul className="px-3 py-2" aria-label={t('projectAgents.page.title', 'Project agents')}>
        {sortProjectAgents(snapshot.agents).map((agent) => (
          <AgentRow key={agent.id} agent={agent} onLaunch={onLaunch} />
        ))}
      </ul>
    )
  })()

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="border-b border-border px-4 py-3">
        <div className="truncate text-sm font-medium text-foreground">
          {t('projectAgents.page.title', 'Project agents')}
        </div>
        {subtitle ? (
          <div className="mt-1 truncate text-xs text-muted-foreground">{subtitle}</div>
        ) : null}
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">{body}</div>
      <div className="border-t border-border px-3 py-2">
        <Button
          variant="ghost-muted"
          size="xs"
          className="w-full justify-between"
          onClick={onOpenPage}
        >
          {t('projectAgents.sidebar.openPage', 'Open full page')}
          <ArrowUpRight />
        </Button>
      </div>
    </div>
  )
}
