import { History, RotateCcw, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { cn } from '@/lib/class-names'
import {
  LIST_TABLE_HEADER_CLASS,
  LIST_TABLE_ROW_DIVIDER_CLASS
} from '@/lib/list-interaction/list-table-layout'
import type {
  ProjectAgentSessionView,
  ProjectAgentView
} from '../../../../../shared/project-agents/project-agent-api-types'
import {
  projectAgentSessionStatusLabel,
  projectAgentSurfaceLabel
} from '../model/project-agent-labels'
import { projectAgentDisplayName } from '../list/project-agent-row-model'
import { ProjectAgentsStateMessage } from '../page/ProjectAgentsStates'
import { useNow } from '@/lib/window-activity/use-now'

const GRID =
  'grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_9rem_7rem_12rem] items-center gap-3 @max-[48rem]/rail-page:grid-cols-[minmax(0,1fr)_9rem_12rem]'
const WIDE = '@max-[48rem]/rail-page:hidden'
const TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }

export type ProjectAgentSessionAction = (recordId: string, action: 'retry' | 'dismiss') => void

function sortSessions(sessions: readonly ProjectAgentSessionView[]): ProjectAgentSessionView[] {
  return [...sessions].sort((left, right) => {
    const leftEnded = left.status === 'ended'
    if (leftEnded !== (right.status === 'ended')) {
      return leftEnded ? 1 : -1
    }
    return right.launchedAt - left.launchedAt
  })
}

export function ProjectAgentSessionList({
  sessions,
  agents,
  pendingRecordId,
  disabled,
  onAction
}: {
  sessions: readonly ProjectAgentSessionView[]
  agents: readonly ProjectAgentView[]
  /** Execução com uma ação em andamento: os botões dela ficam desligados. */
  pendingRecordId: string | null
  disabled: boolean
  onAction: ProjectAgentSessionAction
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const now = useNow(60_000)
  if (sessions.length === 0) {
    return (
      <ProjectAgentsStateMessage
        icon={<History />}
        title={t('projectAgents.sessions.emptyTitle', 'No sessions yet')}
        description={t(
          'projectAgents.sessions.emptyCopy',
          'Sessions you launch from here show up with their account and fallback queue.'
        )}
      />
    )
  }
  const names = new Map(agents.map((agent) => [agent.id, projectAgentDisplayName(agent)]))
  const sorted = sortSessions(sessions)
  return (
    <div role="table" aria-label={t('projectAgents.sessions.title', 'Sessions')}>
      <div role="row" className={cn(GRID, LIST_TABLE_HEADER_CLASS)}>
        <span role="columnheader">{t('projectAgents.list.columnAgent', 'Agent')}</span>
        <span role="columnheader" className={WIDE}>
          {t('projectAgents.list.columnExecution', 'Runs with')}
        </span>
        <span role="columnheader">{t('projectAgents.list.columnState', 'Status')}</span>
        <span role="columnheader" className={WIDE}>
          {t('projectAgents.sessions.columnStarted', 'Started')}
        </span>
        <span role="columnheader" className="sr-only">
          {t('projectAgents.list.columnActions', 'Actions')}
        </span>
      </div>
      {sorted.map((session, index) => {
        const actionable = session.status === 'paused' || session.status === 'waiting'
        const busy = pendingRecordId === session.recordId
        const detail =
          session.status === 'waiting' && session.waitUntil
            ? t('projectAgents.sessions.waitUntil', 'Resumes at {{time}}', {
                time: uiDateTimeFormat(TIME_OPTIONS, intlLocale).format(new Date(session.waitUntil))
              })
            : session.detail
        return (
          <div
            key={session.recordId}
            role="row"
            className={cn(
              GRID,
              'min-h-11 ps-[var(--list-table-gutter,0.75rem)] pe-[var(--list-table-gutter-end,var(--list-table-gutter,0.75rem))] py-2.5 text-sm',
              index < sorted.length - 1 && LIST_TABLE_ROW_DIVIDER_CLASS,
              session.status === 'ended' && 'text-muted-foreground'
            )}
          >
            <div role="cell" className="min-w-0">
              <p className="truncate font-medium">
                {names.get(session.agentId) ?? session.agentId}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {projectAgentSurfaceLabel(t, session.surface)}
                {session.attempts > 0
                  ? ` · ${t('projectAgents.sessions.switches', '{{count}} switches', { count: session.attempts, defaultValue_one: '{{count}} switch' })}`
                  : ''}
              </p>
            </div>
            <div
              role="cell"
              className={cn('min-w-0 truncate text-xs', WIDE)}
              title={session.summary}
            >
              {session.summary}
            </div>
            <div role="cell" className="min-w-0">
              <Badge
                variant={
                  actionable ? 'warning' : session.status === 'ended' ? 'secondary' : 'outline'
                }
                className="h-5"
              >
                {projectAgentSessionStatusLabel(t, session.status)}
              </Badge>
              {detail ? (
                <p className="mt-0.5 truncate text-xs text-muted-foreground" title={detail}>
                  {detail}
                </p>
              ) : null}
            </div>
            <div role="cell" className={cn('text-xs tabular-nums text-muted-foreground', WIDE)}>
              {formatUiRelativeTime(session.launchedAt - now, intlLocale)}
            </div>
            <div role="cell" className="flex items-center justify-end gap-1">
              {actionable ? (
                <>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={disabled || busy}
                    onClick={() => onAction(session.recordId, 'retry')}
                  >
                    <RotateCcw />
                    {t('projectAgents.sessions.retry', 'Try again')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={disabled || busy}
                    onClick={() => onAction(session.recordId, 'dismiss')}
                  >
                    <X />
                    {t('projectAgents.sessions.dismiss', 'Dismiss')}
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}
