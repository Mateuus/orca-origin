import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { LIST_TABLE_HEADER_CLASS } from '@/lib/list-interaction/list-table-layout'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import type { ProjectAgentAccount } from '../../../../../shared/project-agents/project-agent-types'
import {
  PROJECT_AGENT_LIST_GRID,
  PROJECT_AGENT_WIDE_CELL,
  ProjectAgentRow,
  type ProjectAgentRowActions
} from './ProjectAgentRow'
import { sortProjectAgents } from './project-agent-row-model'

export function ProjectAgentList({
  agents,
  accounts,
  disabled,
  actions
}: {
  agents: readonly ProjectAgentView[]
  accounts: readonly ProjectAgentAccount[]
  disabled: boolean
  actions: ProjectAgentRowActions
}): React.JSX.Element {
  const t = useTranslate()
  const sorted = sortProjectAgents(agents)
  return (
    <div role="table" aria-label={t('projectAgents.page.title', 'Project agents')}>
      <div role="row" className={cn(PROJECT_AGENT_LIST_GRID, LIST_TABLE_HEADER_CLASS)}>
        <span role="columnheader">{t('projectAgents.list.columnAgent', 'Agent')}</span>
        <span role="columnheader" className={PROJECT_AGENT_WIDE_CELL}>
          {t('projectAgents.list.columnExecution', 'Runs with')}
        </span>
        <span role="columnheader" className={PROJECT_AGENT_WIDE_CELL}>
          {t('projectAgents.list.columnAccount', 'Account')}
        </span>
        <span role="columnheader">{t('projectAgents.list.columnState', 'Status')}</span>
        <span role="columnheader" className="sr-only">
          {t('projectAgents.list.columnActions', 'Actions')}
        </span>
      </div>
      {sorted.map((agent, index) => (
        <ProjectAgentRow
          key={agent.id}
          agent={agent}
          accounts={accounts}
          last={index === sorted.length - 1}
          disabled={disabled}
          actions={actions}
        />
      ))}
    </div>
  )
}
