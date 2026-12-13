import { Check, ChevronDown, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentDisplayName, sortProjectAgents } from './project-agent-row-model'

/** Uma linha acima da lista: quem orquestra o projeto e a troca em um clique. */
export function ProjectAgentOrchestratorBand({
  agents,
  disabled,
  busy,
  onChange
}: {
  agents: readonly ProjectAgentView[]
  disabled: boolean
  busy: boolean
  onChange: (agentId: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const current = agents.find((agent) => agent.isDefaultOrchestrator) ?? null
  return (
    <div className="flex min-w-0 items-center gap-2 text-xs">
      <Star className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="shrink-0 text-muted-foreground">
        {t('projectAgents.orchestrator.label', 'Default orchestrator')}
      </span>
      <span className="min-w-0 truncate font-medium text-foreground">
        {current ? projectAgentDisplayName(current) : t('projectAgents.orchestrator.none', 'None')}
      </span>
      <ProjectAgentOrchestratorMenu
        agents={agents}
        disabled={disabled || busy}
        variant="ghost"
        onChange={onChange}
      />
    </div>
  )
}

/** "Trocar"/"Escolher" com a lista dos agentes; usado na faixa e no guia de configuração. */
export function ProjectAgentOrchestratorMenu({
  agents,
  disabled,
  variant,
  onChange
}: {
  agents: readonly ProjectAgentView[]
  disabled: boolean
  variant: 'ghost' | 'outline'
  onChange: (agentId: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const current = agents.find((agent) => agent.isDefaultOrchestrator) ?? null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size="xs"
          disabled={disabled || agents.length === 0}
          aria-label={t('projectAgents.orchestrator.changeLabel', 'Change default orchestrator')}
        >
          {current
            ? t('projectAgents.orchestrator.change', 'Change')
            : t('projectAgents.orchestrator.choose', 'Choose')}
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <div className="px-2 py-1.5 text-2xs text-muted-foreground">
          {t(
            'projectAgents.orchestrator.menuHint',
            'New sessions take the role; open ones keep theirs.'
          )}
        </div>
        {sortProjectAgents(agents).map((agent) => (
          <DropdownMenuItem
            key={agent.id}
            onSelect={() => !agent.isDefaultOrchestrator && onChange(agent.id)}
          >
            <Check className={agent.isDefaultOrchestrator ? undefined : 'invisible'} />
            <span className="min-w-0 truncate">{projectAgentDisplayName(agent)}</span>
          </DropdownMenuItem>
        ))}
        {current ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onChange(null)}>
              <Check className="invisible" />
              {t('projectAgents.orchestrator.clear', 'No default orchestrator')}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
