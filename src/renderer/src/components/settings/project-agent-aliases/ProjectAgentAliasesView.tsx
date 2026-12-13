import React from 'react'
import { Link2, Loader2, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogError } from '@/components/ui/dialog-parts'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import {
  isProjectAgentEnvironment,
  projectAgentEnvironmentLabel
} from '../../../../../shared/project-agents/project-agent-environment'
import {
  PROJECT_AGENT_ACCOUNT_PROVIDERS,
  type ProjectAgentAccount,
  type ProjectAgentAccountProvider,
  type ProjectAgentAlias,
  type ProjectAgentEnvironment
} from '../../../../../shared/project-agents/project-agent-types'
import {
  projectAgentAccountName,
  projectAgentProviderLabel
} from '../../project-agents/model/project-agent-labels'
import { PROJECT_AGENT_ALIASES_SECTION_ID } from '../../project-agents/navigation/open-project-agent-alias-settings'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import type { ProjectAgentAliasesLoad } from './use-project-agent-aliases'

export type ProjectAgentAliasBinding = {
  provider: ProjectAgentAccountProvider
  environment: ProjectAgentEnvironment
  accountId: string
}

export type ProjectAgentAliasesActions = {
  onCreate: () => void
  onBind: (alias: ProjectAgentAlias) => void
  onUnbind: (alias: ProjectAgentAlias, binding: ProjectAgentAliasBinding) => void
  onDelete: (alias: ProjectAgentAlias) => void
  onRetry: () => void
}

function aliasBindings(alias: ProjectAgentAlias): ProjectAgentAliasBinding[] {
  return PROJECT_AGENT_ACCOUNT_PROVIDERS.flatMap((provider) =>
    Object.entries(alias.bindings[provider] ?? {}).flatMap(([environment, accountId]) =>
      accountId && isProjectAgentEnvironment(environment)
        ? [{ provider, environment, accountId }]
        : []
    )
  )
}

function BindingChip({
  binding,
  accounts,
  busy,
  onUnbind
}: {
  binding: ProjectAgentAliasBinding
  accounts: readonly ProjectAgentAccount[]
  busy: boolean
  onUnbind: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const account = accounts.find((entry) => entry.id === binding.accountId)
  // Só nome e conta: o id nunca aparece, e conta removida vira um aviso, não um id cru.
  const accountLabel = account
    ? projectAgentAccountName(account)
    : t('projectAgents.aliases.accountGone', 'Account removed')
  const where = `${projectAgentProviderLabel(binding.provider)} · ${projectAgentEnvironmentLabel(binding.environment)}`
  return (
    // Por que: o chip leva um botão de desvincular dentro; o Badge não aceita esse espaçamento,
    // então o chip é um span com os mesmos tokens do Badge compactOutline.
    <span className="inline-flex h-6 max-w-full min-w-0 items-center gap-1 rounded-full border border-border pr-0.5 pl-2 text-2xs whitespace-nowrap text-foreground">
      <span className="text-muted-foreground">{where}</span>
      <span aria-hidden className="text-muted-foreground">
        →
      </span>
      <span className={account ? 'truncate' : 'truncate text-status-warning-text'}>
        {accountLabel}
      </span>
      <Button
        type="button"
        variant="ghost-muted"
        size="icon-xs"
        className="size-5"
        disabled={busy}
        aria-label={t('projectAgents.aliases.unbind', 'Unlink {{where}}', { where })}
        onClick={onUnbind}
      >
        <X className="size-3" />
      </Button>
    </span>
  )
}

/** Grupo "Apelidos de conta" no estilo dos grupos de Settings › AI Provider Accounts. */
export function ProjectAgentAliasesView({
  load,
  busyAlias,
  actions
}: {
  load: ProjectAgentAliasesLoad
  /** Apelido com uma operação em andamento. */
  busyAlias: string | null
  actions: ProjectAgentAliasesActions
}): React.JSX.Element {
  const t = useTranslate()
  const ready = load.status === 'ready' ? load.snapshot : null
  return (
    <SettingsGroup
      id={PROJECT_AGENT_ALIASES_SECTION_ID}
      className="scroll-mt-6"
      title={t('projectAgents.aliases.title', 'Account aliases')}
      description={t(
        'projectAgents.aliases.description',
        'Names project agents use to pick an account. Each alias points to one account per provider and environment.'
      )}
      action={
        <Button variant="outline" size="xs" disabled={!ready} onClick={actions.onCreate}>
          <Plus />
          {t('projectAgents.aliases.create', 'New alias')}
        </Button>
      }
    >
      {load.status === 'loading' ? (
        <div
          data-settings-row=""
          className="flex items-center gap-2 py-3 text-xs text-muted-foreground"
          role="status"
        >
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          {t('projectAgents.aliases.loading', 'Reading aliases')}
        </div>
      ) : load.status === 'error' ? (
        <div data-settings-row="" className="py-3">
          <DialogError onRetry={actions.onRetry}>{load.message}</DialogError>
        </div>
      ) : ready && ready.aliases.length === 0 ? (
        <p data-settings-row="" className="py-3 text-xs text-muted-foreground">
          {t(
            'projectAgents.aliases.empty',
            'No aliases yet. Create one and link it to an account to use it in agents.'
          )}
        </p>
      ) : (
        ready?.aliases.map((alias) => {
          const bindings = aliasBindings(alias)
          const busy = busyAlias === alias.name
          return (
            <div key={alias.name} data-settings-row="" className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-medium">
                  {alias.name}
                  {busy ? (
                    <Loader2 className="size-3.5 animate-spin text-muted-foreground motion-reduce:animate-none" />
                  ) : null}
                </div>
                {bindings.length === 0 ? (
                  <p className="text-xs text-status-warning-text">
                    {t('projectAgents.aliases.unbound', 'Not linked to any account yet')}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {bindings.map((binding) => (
                      <BindingChip
                        key={`${binding.provider}:${binding.environment}`}
                        binding={binding}
                        accounts={ready?.accounts ?? []}
                        busy={busy}
                        onUnbind={() => actions.onUnbind(alias, binding)}
                      />
                    ))}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={busy}
                  onClick={() => actions.onBind(alias)}
                >
                  <Link2 />
                  {t('projectAgents.aliases.bind', 'Link account')}
                </Button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost-muted-destructive"
                      size="icon-xs"
                      disabled={busy}
                      aria-label={t('projectAgents.aliases.delete', 'Delete alias {{name}}', {
                        name: alias.name
                      })}
                      onClick={() => actions.onDelete(alias)}
                    >
                      <Trash2 />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {t('projectAgents.aliases.deleteShort', 'Delete alias')}
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
          )
        })
      )}
    </SettingsGroup>
  )
}
