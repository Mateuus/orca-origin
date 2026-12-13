import React from 'react'
import { ArrowUpRight, FileText, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { StepBadge } from '@/components/settings/setup-guide/SetupStepBadge'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import type {
  ProjectAgentGuide,
  ProjectAgentGuideStepId,
  ProjectAgentView
} from '../../../../../shared/project-agents/project-agent-api-types'
import { ProjectAgentOrchestratorMenu } from '../list/ProjectAgentOrchestratorBand'

export type ProjectAgentsGuideActions = {
  onOpenAccounts: () => void
  onCreateAgent: () => void
  onSetOrchestrator: (agentId: string | null) => void
  onOpenInstructions: () => void
}

function stepTitle(t: Translate, id: ProjectAgentGuideStepId): string {
  switch (id) {
    case 'accounts':
      return t('projectAgents.guide.accounts', 'Managed accounts')
    case 'agents':
      return t('projectAgents.guide.agents', 'Agent profiles')
    case 'orchestrator':
      return t('projectAgents.guide.orchestrator', 'Default orchestrator')
    case 'aliases':
      return t('projectAgents.guide.aliases', 'Account aliases')
    case 'instructions':
      return t('projectAgents.guide.instructions', 'Project instructions')
  }
}

/** Os passos vêm do host (feito ou não, e por quê); cada um traz a ação que o resolve. */
export function ProjectAgentsGuide({
  guide,
  agents,
  disabled,
  actions,
  title,
  description
}: {
  guide: ProjectAgentGuide
  agents: readonly ProjectAgentView[]
  disabled: boolean
  actions: ProjectAgentsGuideActions
  title: React.ReactNode
  description?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const stepAction = (id: ProjectAgentGuideStepId, done: boolean): React.ReactNode => {
    switch (id) {
      case 'accounts':
      case 'aliases':
        return (
          <Button variant="outline" size="xs" onClick={actions.onOpenAccounts}>
            {id === 'accounts'
              ? t('projectAgents.guide.openAccounts', 'Open accounts')
              : t('projectAgents.guide.openAliases', 'Open aliases')}
            <ArrowUpRight />
          </Button>
        )
      case 'agents':
        return (
          <Button
            variant={done ? 'outline' : 'default'}
            size="xs"
            disabled={disabled}
            onClick={actions.onCreateAgent}
          >
            <Plus />
            {t('projectAgents.page.newAgent', 'New agent')}
          </Button>
        )
      case 'orchestrator':
        return (
          <ProjectAgentOrchestratorMenu
            agents={agents}
            disabled={disabled}
            variant="outline"
            onChange={actions.onSetOrchestrator}
          />
        )
      case 'instructions':
        return (
          <Button
            variant="outline"
            size="xs"
            disabled={disabled}
            onClick={actions.onOpenInstructions}
          >
            <FileText />
            {t('projectAgents.guide.reviewInstructions', 'Review…')}
          </Button>
        )
    }
  }
  return (
    <SettingsGroup title={title} description={description}>
      {guide.steps.map((step, index) => (
        <div key={step.id} data-settings-row="" className="flex items-center gap-3 py-3">
          <StepBadge index={index + 1} state={step.done ? 'done' : 'pending'} />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-sm font-medium">{stepTitle(t, step.id)}</p>
            <p className="text-xs text-muted-foreground">{step.detail}</p>
          </div>
          <div className="shrink-0">{stepAction(step.id, step.done)}</div>
        </div>
      ))}
    </SettingsGroup>
  )
}
