import React from 'react'
import { Info } from 'lucide-react'
import {
  RailPage,
  RailPageBody,
  RailPageNotice,
  RailPageScroll
} from '@/components/rail-page/RailPage'
import { RailPageToolbar, RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ProjectAgentAliasesSnapshot,
  ProjectAgentSessionView,
  ProjectAgentsSnapshot
} from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentEnvironmentLabel } from '../../../../../shared/project-agents/project-agent-environment'
import { ProjectAgentList } from '../list/ProjectAgentList'
import { ProjectAgentOrchestratorBand } from '../list/ProjectAgentOrchestratorBand'
import type { ProjectAgentRowActions } from '../list/ProjectAgentRow'
import type { ProjectAgentsLoadState } from '../model/use-project-agents-data'
import {
  ProjectAgentSessionList,
  type ProjectAgentSessionAction
} from '../sessions/ProjectAgentSessionList'
import { ProjectAgentsGuide } from '../setup/ProjectAgentsGuide'
import {
  ProjectAgentsSetupView,
  type ProjectAgentsSetupActions
} from '../setup/ProjectAgentsSetupView'
import { ProjectAgentsPageHeader, type ProjectAgentsProjectOption } from './ProjectAgentsPageHeader'
import {
  ProjectAgentsErrorState,
  ProjectAgentsListSkeleton,
  ProjectAgentsNoProjectState,
  ProjectAgentsUnavailableState
} from './ProjectAgentsStates'

export type ProjectAgentsPageSection = 'agents' | 'sessions' | 'setup'

export type ProjectAgentsPageHandlers = ProjectAgentRowActions &
  ProjectAgentsSetupActions & {
    onClose: () => void
    onRefresh: () => void
    onSelectProject: (projectId: string) => void
    onSessionAction: ProjectAgentSessionAction
  }

export type ProjectAgentsPageViewProps = {
  projects: readonly ProjectAgentsProjectOption[]
  projectId: string | null
  load: ProjectAgentsLoadState
  sessions: readonly ProjectAgentSessionView[]
  aliases: ProjectAgentAliasesSnapshot | null
  refreshing: boolean
  /** Uma escrita (orquestrador, estado do projeto) em andamento: trava ações concorrentes. */
  writing: boolean
  pendingSessionId: string | null
  section: ProjectAgentsPageSection
  onSectionChange: (section: ProjectAgentsPageSection) => void
  handlers: ProjectAgentsPageHandlers
}

function wslDistro(snapshot: ProjectAgentsSnapshot): string | null {
  const environment = snapshot.projectEnvironment
  return environment.startsWith('wsl:') ? environment.slice(4) : null
}

/** A página inteira, só apresentação: o container (ProjectAgentsPage) liga dados e ações. */
export function ProjectAgentsPageView({
  projects,
  projectId,
  load,
  sessions,
  aliases,
  refreshing,
  writing,
  pendingSessionId,
  section,
  onSectionChange,
  handlers
}: ProjectAgentsPageViewProps): React.JSX.Element {
  const t = useTranslate()
  const snapshot = load.status === 'ready' ? load.snapshot : null
  const usable = snapshot !== null && snapshot.availability === 'ok'
  const agents = snapshot?.agents ?? []
  const openSessions = sessions.filter((session) => session.status !== 'ended').length

  const body = ((): React.ReactNode => {
    switch (load.status) {
      case 'no-project':
        return <ProjectAgentsNoProjectState />
      case 'unroutable':
        return (
          <ProjectAgentsUnavailableState reason="ssh-unsupported" onRetry={handlers.onRefresh} />
        )
      case 'loading':
        return <ProjectAgentsListSkeleton />
      case 'error':
        return <ProjectAgentsErrorState message={load.message} onRetry={handlers.onRefresh} />
      case 'ready':
        break
    }
    if (!snapshot) {
      return null
    }
    if (snapshot.availability !== 'ok') {
      return (
        <ProjectAgentsUnavailableState
          reason={snapshot.availability}
          distro={wslDistro(snapshot)}
          onRetry={handlers.onRefresh}
        />
      )
    }
    if (section === 'sessions') {
      return (
        <ProjectAgentSessionList
          sessions={sessions}
          agents={agents}
          pendingRecordId={pendingSessionId}
          disabled={writing}
          onAction={handlers.onSessionAction}
        />
      )
    }
    if (section === 'setup') {
      return (
        <ProjectAgentsSetupView
          snapshot={snapshot}
          hostEnvironments={aliases?.environments ?? []}
          disabled={writing}
          actions={handlers}
        />
      )
    }
    if (agents.length === 0) {
      return (
        <div className="mx-auto w-full max-w-[760px] px-(--rail-page-gutter) py-6">
          <ProjectAgentsGuide
            guide={snapshot.guide}
            agents={agents}
            disabled={writing}
            actions={handlers}
            title={t('projectAgents.guide.emptyTitle', 'Set up agents for this project')}
            description={t(
              'projectAgents.guide.emptyCopy',
              'Each agent is a Markdown profile in .orca/agents/ plus how it runs: provider, model and account.'
            )}
          />
        </div>
      )
    }
    return (
      <ProjectAgentList
        agents={agents}
        accounts={snapshot.accounts}
        disabled={writing}
        actions={handlers}
      />
    )
  })()

  const showAgentNotices = usable && section === 'agents' && agents.length > 0
  return (
    <RailPage as="main">
      <ProjectAgentsPageHeader
        agentCount={usable ? agents.length : null}
        projects={projects}
        projectId={projectId}
        environmentLabel={
          snapshot ? projectAgentEnvironmentLabel(snapshot.projectEnvironment) : null
        }
        refreshing={refreshing}
        canWrite={usable && !writing}
        onSelectProject={handlers.onSelectProject}
        onClose={handlers.onClose}
        onRefresh={handlers.onRefresh}
        onCreate={handlers.onCreateAgent}
        onOpenInstructions={handlers.onOpenInstructions}
        onOpenAccounts={handlers.onOpenAccounts}
      />
      {usable ? (
        <RailPageToolbar
          start={
            <RailPageViews
              label={t('projectAgents.page.views', 'Views')}
              value={section}
              onValueChange={onSectionChange}
              items={[
                {
                  value: 'agents',
                  label: t('projectAgents.page.agents', 'Agents'),
                  count: agents.length
                },
                {
                  value: 'sessions',
                  label: t('projectAgents.page.sessions', 'Sessions'),
                  count: openSessions
                },
                { value: 'setup', label: t('projectAgents.page.setup', 'Setup') }
              ]}
            />
          }
        />
      ) : null}
      {showAgentNotices && snapshot ? (
        <RailPageNotice>
          <ProjectAgentOrchestratorBand
            agents={agents}
            disabled={writing}
            busy={writing}
            onChange={handlers.onSetOrchestrator}
          />
          {snapshot.routingErrors.map((message) => (
            <p key={message} role="alert" className="text-xs break-words text-destructive">
              {message}
            </p>
          ))}
          {snapshot.accountPerLaunch ? null : (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Info className="mt-px size-3.5 shrink-0" aria-hidden />
              {t(
                'projectAgents.page.noAccountPerLaunch',
                'This Orca can’t pin an account per session yet. Agents with an alias start only when the selected account is the alias’s account.'
              )}
            </p>
          )}
        </RailPageNotice>
      ) : null}
      <RailPageBody>
        <RailPageScroll className="scrollbar-sleek min-h-0 flex-1 overflow-auto">
          {body}
        </RailPageScroll>
      </RailPageBody>
    </RailPage>
  )
}
