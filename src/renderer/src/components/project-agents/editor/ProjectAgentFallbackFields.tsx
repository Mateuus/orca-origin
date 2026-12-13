import React from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ProjectAgentFallbackPolicy,
  ProjectAgentIssue,
  ProjectAgentTarget
} from '../../../../../shared/project-agents/project-agent-types'
import { ProjectAgentField } from './ProjectAgentField'
import { ProjectAgentTargetFields } from './ProjectAgentTargetFields'
import { useRowKeys } from './use-row-keys'

const MAX_ATTEMPTS = 10

type RuleKey = 'allowAccountChange' | 'allowModelChange' | 'allowProviderChange'

function clampAttempts(value: string, current: number): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? Math.min(MAX_ATTEMPTS, Math.max(1, parsed)) : current
}

function IconAction({
  label,
  disabled,
  onClick,
  children
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** A política de fallback: chave, regras de troca e a fila de alternativas em ordem. */
export function ProjectAgentFallbackFields({
  policy,
  primary,
  aliases,
  issues,
  disabled,
  onChange
}: {
  policy: ProjectAgentFallbackPolicy
  primary: ProjectAgentTarget
  aliases: readonly string[]
  /** Só os problemas das alternativas (com `target` numérico). */
  issues: readonly ProjectAgentIssue[]
  disabled: boolean
  onChange: (policy: ProjectAgentFallbackPolicy) => void
}): React.JSX.Element {
  const t = useTranslate()
  const patch = (next: Partial<ProjectAgentFallbackPolicy>): void =>
    onChange({ ...policy, ...next })
  const setAlternatives = (alternatives: ProjectAgentTarget[]): void => patch({ alternatives })
  const alternatives = policy.alternatives
  const rowKeys = useRowKeys(alternatives.length)
  const rows = alternatives.map((alternative, position) => ({
    alternative,
    position,
    key: rowKeys.keys[position] ?? `pending-${position}`
  }))
  const move = (from: number, to: number): void => {
    const next = [...alternatives]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    rowKeys.move(from, to)
    setAlternatives(next)
  }
  const remove = (at: number): void => {
    rowKeys.remove(at)
    setAlternatives(alternatives.filter((_, position) => position !== at))
  }
  const rules: { key: RuleKey; label: string }[] = [
    { key: 'allowAccountChange', label: t('projectAgents.fallback.allowAccount', 'Account') },
    { key: 'allowModelChange', label: t('projectAgents.fallback.allowModel', 'Model') },
    { key: 'allowProviderChange', label: t('projectAgents.fallback.allowProvider', 'Provider') }
  ]
  const off = disabled || !policy.enabled
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-0.5">
          <Label htmlFor="project-agent-fallback-enabled">
            {t('projectAgents.fallback.enabled', 'Switch when limited')}
          </Label>
          <p className="text-xs text-muted-foreground">
            {t(
              'projectAgents.fallback.enabledHint',
              'When the main run hits a limit, Orca moves to the next alternative.'
            )}
          </p>
        </div>
        <Switch
          id="project-agent-fallback-enabled"
          checked={policy.enabled}
          disabled={disabled}
          onCheckedChange={(enabled) => patch({ enabled })}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
        <ProjectAgentField
          id="project-agent-fallback-when-limited"
          label={t('projectAgents.fallback.whenLimited', 'When limited')}
        >
          <Select
            value={policy.whenLimited}
            disabled={off}
            onValueChange={(value) => {
              if (value === 'next' || value === 'wait') {
                patch({ whenLimited: value })
              }
            }}
          >
            <SelectTrigger id="project-agent-fallback-when-limited" size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="next">
                {t('projectAgents.fallback.next', 'Move to the next alternative')}
              </SelectItem>
              <SelectItem value="wait">
                {t('projectAgents.fallback.wait', 'Wait for the main run to come back')}
              </SelectItem>
            </SelectContent>
          </Select>
        </ProjectAgentField>
        <ProjectAgentField
          id="project-agent-fallback-max"
          label={t('projectAgents.fallback.maxAttempts', 'Max switches')}
        >
          <Input
            id="project-agent-fallback-max"
            type="number"
            min={1}
            max={MAX_ATTEMPTS}
            value={policy.maxAttempts}
            disabled={off}
            className="h-8"
            onChange={(event) =>
              patch({ maxAttempts: clampAttempts(event.target.value, policy.maxAttempts) })
            }
          />
        </ProjectAgentField>
      </div>
      <fieldset className="space-y-2" disabled={off}>
        <legend className="mb-1.5 text-xs text-muted-foreground">
          {t('projectAgents.fallback.mayChange', 'Alternatives may change')}
        </legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {rules.map((rule) => (
            <div key={rule.key} className="flex items-center gap-2">
              <Checkbox
                id={`project-agent-fallback-${rule.key}`}
                checked={policy[rule.key]}
                disabled={off}
                onCheckedChange={(checked) => patch({ [rule.key]: checked === true })}
              />
              <Label htmlFor={`project-agent-fallback-${rule.key}`} variant="dialog">
                {rule.label}
              </Label>
            </div>
          ))}
        </div>
      </fieldset>
      <ol className="space-y-2" aria-label={t('projectAgents.fallback.queue', 'Alternatives')}>
        {rows.map(({ alternative, position: index, key }) => (
          <li key={key} className="rounded-md border bg-card px-3 pt-2 pb-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {t('projectAgents.fallback.alternativeN', 'Alternative {{n}}', { n: index + 1 })}
              </span>
              <div className="flex items-center">
                <IconAction
                  label={t('projectAgents.fallback.moveUp', 'Move up')}
                  disabled={off || index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp />
                </IconAction>
                <IconAction
                  label={t('projectAgents.fallback.moveDown', 'Move down')}
                  disabled={off || index === alternatives.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown />
                </IconAction>
                <IconAction
                  label={t('projectAgents.fallback.remove', 'Remove alternative')}
                  disabled={disabled}
                  onClick={() => remove(index)}
                >
                  <Trash2 />
                </IconAction>
              </div>
            </div>
            <ProjectAgentTargetFields
              idPrefix={`project-agent-alt-${index}`}
              target={alternative}
              aliases={aliases}
              issues={issues.filter((issue) => issue.target === index)}
              variant="alternative"
              disabled={off}
              onChange={(next) =>
                setAlternatives(
                  alternatives.map((entry, i) => (i === index ? { ...entry, ...next } : entry))
                )
              }
            />
          </li>
        ))}
      </ol>
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={off}
        onClick={() =>
          // A alternativa nasce do provedor da principal e herda a superfície dela.
          {
            rowKeys.add()
            setAlternatives([
              ...alternatives,
              { ...primary, model: null, effort: null, accountAlias: null, environment: null }
            ])
          }}
      >
        <Plus />
        {t('projectAgents.fallback.add', 'Add alternative')}
      </Button>
    </div>
  )
}
