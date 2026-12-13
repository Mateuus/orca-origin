import React from 'react'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import {
  PROJECT_AGENT_PROVIDERS,
  type ProjectAgentIssue,
  type ProjectAgentTarget
} from '../../../../../shared/project-agents/project-agent-types'
import { projectAgentProviderLabel, projectAgentSurfaceLabel } from '../model/project-agent-labels'
import { ProjectAgentField, projectAgentFieldDescribedBy } from './ProjectAgentField'

const NO_ALIAS = '__orca-selection__'
const ACCOUNT_ISSUES = new Set<ProjectAgentIssue['code']>([
  'alias-unbound',
  'account-not-found',
  'account-per-launch-unavailable'
])

/** Provedor, modelo, esforço, conta (por apelido) e superfície de um alvo: o principal ou uma alternativa. */
export function ProjectAgentTargetFields({
  idPrefix,
  target,
  aliases,
  issues,
  variant,
  disabled,
  onChange
}: {
  idPrefix: string
  target: ProjectAgentTarget
  /** Apelidos do host; o do alvo entra mesmo se não existir mais, para não sumir da tela. */
  aliases: readonly string[]
  issues: readonly ProjectAgentIssue[]
  /** `primary` mostra esforço e superfície; uma alternativa herda a superfície da principal. */
  variant: 'primary' | 'alternative'
  disabled: boolean
  onChange: (patch: Partial<ProjectAgentTarget>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const accountIssue = issues.find((issue) => ACCOUNT_ISSUES.has(issue.code))
  const otherIssues = issues.filter((issue) => issue !== accountIssue)
  const aliasOptions =
    target.accountAlias && !aliases.includes(target.accountAlias)
      ? [...aliases, target.accountAlias]
      : aliases
  const gemini = target.provider === 'gemini'
  const accountHint = gemini
    ? t('projectAgents.editor.geminiNoAccounts', 'Gemini has no managed accounts.')
    : undefined
  const ids = {
    provider: `${idPrefix}-provider`,
    model: `${idPrefix}-model`,
    effort: `${idPrefix}-effort`,
    account: `${idPrefix}-account`
  }
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <ProjectAgentField id={ids.provider} label={t('projectAgents.editor.provider', 'Provider')}>
          <Select
            value={target.provider}
            disabled={disabled}
            onValueChange={(value) => {
              const provider = PROJECT_AGENT_PROVIDERS.find((entry) => entry === value)
              if (provider && provider !== target.provider) {
                // Trocar de provedor zera o que era do anterior, como o host faz nos overrides.
                onChange({
                  provider,
                  model: null,
                  effort: null,
                  accountAlias: provider === 'gemini' ? null : target.accountAlias
                })
              }
            }}
          >
            <SelectTrigger id={ids.provider} size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROJECT_AGENT_PROVIDERS.map((provider) => (
                <SelectItem key={provider} value={provider}>
                  {projectAgentProviderLabel(provider)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ProjectAgentField>
        <ProjectAgentField
          id={ids.account}
          label={t('projectAgents.editor.account', 'Account')}
          hint={accountHint}
          error={accountIssue?.message}
        >
          <Select
            value={target.accountAlias ?? NO_ALIAS}
            disabled={disabled || gemini}
            onValueChange={(value) => onChange({ accountAlias: value === NO_ALIAS ? null : value })}
          >
            <SelectTrigger
              id={ids.account}
              size="sm"
              className="w-full"
              aria-invalid={accountIssue ? true : undefined}
              aria-describedby={projectAgentFieldDescribedBy(ids.account, {
                error: accountIssue?.message,
                hint: accountHint
              })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_ALIAS}>
                {t('projectAgents.accountMode.globalSelection', 'Account selected in Orca')}
              </SelectItem>
              {aliasOptions.length > 0 ? <SelectSeparator /> : null}
              {aliasOptions.map((alias) => (
                <SelectItem key={alias} value={alias}>
                  {alias}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ProjectAgentField>
        <ProjectAgentField id={ids.model} label={t('projectAgents.editor.model', 'Model')}>
          <Input
            id={ids.model}
            value={target.model ?? ''}
            disabled={disabled}
            spellCheck={false}
            autoComplete="off"
            variant="code"
            className="h-8"
            placeholder={t('projectAgents.model.providerDefault', 'Provider default')}
            onChange={(event) => onChange({ model: event.target.value })}
          />
        </ProjectAgentField>
        {variant === 'primary' ? (
          <ProjectAgentField id={ids.effort} label={t('projectAgents.editor.effort', 'Effort')}>
            <Input
              id={ids.effort}
              value={target.effort ?? ''}
              disabled={disabled}
              spellCheck={false}
              autoComplete="off"
              variant="code"
              className="h-8"
              placeholder={t('projectAgents.editor.effortDefault', 'Default')}
              onChange={(event) => onChange({ effort: event.target.value })}
            />
          </ProjectAgentField>
        ) : null}
      </div>
      {variant === 'primary' ? (
        <ProjectAgentField
          id={`${idPrefix}-surface`}
          label={t('projectAgents.editor.openAs', 'Open as')}
        >
          <ToggleGroup
            id={`${idPrefix}-surface`}
            role="radiogroup"
            aria-label={t('projectAgents.editor.openAs', 'Open as')}
            type="single"
            spacing={1}
            size="sm"
            variant="segmented-card"
            value={target.surface}
            disabled={disabled}
            onValueChange={(value) => {
              if (value === 'chat' || value === 'terminal') {
                onChange({ surface: value })
              }
            }}
          >
            {(['chat', 'terminal'] as const).map((surface) => (
              <ToggleGroupItem
                key={surface}
                role="radio"
                aria-checked={target.surface === surface}
                value={surface}
              >
                {projectAgentSurfaceLabel(t, surface)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </ProjectAgentField>
      ) : null}
      {otherIssues.map((issue) => (
        <p key={`${issue.code}:${issue.message}`} role="alert" className="text-xs text-destructive">
          {issue.message}
        </p>
      ))}
    </div>
  )
}
