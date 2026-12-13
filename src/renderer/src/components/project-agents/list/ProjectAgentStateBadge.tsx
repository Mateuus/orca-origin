import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectAgentState } from '../../../../../shared/project-agents/project-agent-types'
import { projectAgentStateLabel } from '../model/project-agent-labels'

/** Pronto em verde; qualquer problema em âmbar, com o nome do problema (a frase fica na linha). */
export function ProjectAgentStateBadge({ state }: { state: ProjectAgentState }): React.JSX.Element {
  const t = useTranslate()
  return (
    <Badge variant={state === 'valid' ? 'success' : 'warning'} className="h-5 max-w-full">
      <span className="truncate">{projectAgentStateLabel(t, state)}</span>
    </Badge>
  )
}
