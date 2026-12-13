import React from 'react'
import { CircleAlert, FolderOpen, MonitorOff, RefreshCw, ServerOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

const SKELETON_ROWS = [0, 1, 2, 3, 4]

/** Mesmo esqueleto das listas de Skills: uma linha de status e linhas pulsando no lugar das reais. */
export function ProjectAgentsListSkeleton(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div>
      <p
        className="px-(--rail-page-gutter) py-2 text-xs text-muted-foreground"
        role="status"
        aria-live="polite"
      >
        {t('projectAgents.page.loading', 'Reading project agents')}
      </p>
      {SKELETON_ROWS.map((row) => (
        <div
          key={row}
          className="flex items-center gap-3 border-b border-border/50 px-(--rail-page-gutter) py-3"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-44 animate-pulse rounded bg-muted/70" />
            <div className="h-3 w-full max-w-md animate-pulse rounded bg-muted/50" />
          </div>
          <div className="hidden h-3 w-28 animate-pulse rounded bg-muted/50 sm:block" />
          <div className="h-5 w-14 animate-pulse rounded-full bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

/** Estado centrado da página: ícone, título, uma frase e no máximo duas ações. */
export function ProjectAgentsStateMessage({
  icon,
  title,
  description,
  actions,
  role
}: {
  icon: React.ReactNode
  title: string
  description: React.ReactNode
  actions?: React.ReactNode
  role?: 'alert' | 'status'
}): React.JSX.Element {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center" role={role}>
      <span className="text-muted-foreground [&>svg]:size-7">{icon}</span>
      <div className="space-y-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function ProjectAgentsNoProjectState(): React.JSX.Element {
  const t = useTranslate()
  return (
    <ProjectAgentsStateMessage
      icon={<FolderOpen />}
      title={t('projectAgents.state.noProjectTitle', 'No project open')}
      description={t(
        'projectAgents.state.noProjectCopy',
        'Open a workspace to see the agents its project defines in .orca/agents/.'
      )}
    />
  )
}

export function ProjectAgentsErrorState({
  message,
  onRetry
}: {
  message: string
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ProjectAgentsStateMessage
      role="alert"
      icon={<CircleAlert />}
      title={t('projectAgents.state.errorTitle', 'Could not read project agents')}
      description={<span className="whitespace-pre-line break-words">{message}</span>}
      actions={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw />
          {t('projectAgents.common.retry', 'Try again')}
        </Button>
      }
    />
  )
}

/** SSH direto ou distro WSL parada: explica por quê e não oferece ação que não funcionaria. */
export function ProjectAgentsUnavailableState({
  reason,
  distro,
  onRetry
}: {
  reason: 'ssh-unsupported' | 'wsl-distro-stopped'
  distro?: string | null
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslate()
  if (reason === 'ssh-unsupported') {
    return (
      <ProjectAgentsStateMessage
        role="status"
        icon={<ServerOff />}
        title={t('projectAgents.state.sshTitle', 'Not available over SSH')}
        description={t(
          'projectAgents.state.sshCopy',
          'Project agents read files on the host that runs the project. Open it through an Orca server to use them.'
        )}
      />
    )
  }
  return (
    <ProjectAgentsStateMessage
      role="status"
      icon={<MonitorOff />}
      title={t('projectAgents.state.wslTitle', 'WSL distro is stopped')}
      description={
        distro
          ? t(
              'projectAgents.state.wslCopyNamed',
              '{{distro}} is not running. Open a terminal in this project to start it, then reload.',
              { distro }
            )
          : t(
              'projectAgents.state.wslCopy',
              'The distro is not running. Open a terminal in this project to start it, then reload.'
            )
      }
      actions={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw />
          {t('projectAgents.common.reload', 'Reload')}
        </Button>
      }
    />
  )
}
