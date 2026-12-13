import React from 'react'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { projectAgentProfilePath } from '../../../../../shared/project-agents/project-agent-ids'
import type { ProjectAgentIssue } from '../../../../../shared/project-agents/project-agent-types'
import { projectAgentRoleLabel } from '../model/project-agent-labels'
import type { ProjectAgentDraft, ProjectAgentIdProblem } from '../model/project-agent-draft'
import { ProjectAgentFallbackFields } from './ProjectAgentFallbackFields'
import {
  ProjectAgentEditorSection,
  ProjectAgentField,
  projectAgentFieldDescribedBy
} from './ProjectAgentField'
import { ProjectAgentTargetFields } from './ProjectAgentTargetFields'

export function ProjectAgentEditorForm({
  draft,
  idProblem,
  nameMissing,
  issues,
  aliases,
  disabled,
  bodyLoading,
  onChange,
  onRoutingChange
}: {
  draft: ProjectAgentDraft
  /** Só aparece depois da primeira tentativa de salvar ou quando o id já foi digitado. */
  idProblem: ProjectAgentIdProblem | null
  nameMissing: boolean
  /** Problemas que o host apontou no roteamento salvo deste agente. */
  issues: readonly ProjectAgentIssue[]
  aliases: readonly string[]
  disabled: boolean
  bodyLoading?: boolean
  onChange: (patch: Partial<ProjectAgentDraft>) => void
  onRoutingChange: (patch: Partial<ProjectAgentDraft['routing']>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const routing = draft.routing
  const idError =
    idProblem === 'empty'
      ? t('projectAgents.editor.idEmpty', 'Choose an identifier.')
      : idProblem === 'invalid'
        ? t(
            'projectAgents.editor.idInvalid',
            'Use lowercase letters, numbers, dots, dashes or underscores.'
          )
        : idProblem === 'taken'
          ? t('projectAgents.editor.idTaken', 'Another agent already uses this identifier.')
          : undefined
  const idHint = t('projectAgents.editor.idHint', 'Saved as {{path}}', {
    path: projectAgentProfilePath(draft.agentId.trim() || 'id')
  })
  const nameError = nameMissing
    ? t('projectAgents.editor.nameEmpty', 'Give the agent a name.')
    : undefined
  return (
    <div className="space-y-7">
      <ProjectAgentEditorSection title={t('projectAgents.editor.identity', 'Identity')}>
        <div className="grid grid-cols-2 gap-3">
          <ProjectAgentField
            id="project-agent-name"
            label={t('projectAgents.editor.name', 'Name')}
            error={nameError}
            className={draft.mode === 'create' ? undefined : 'col-span-2'}
          >
            <Input
              id="project-agent-name"
              value={draft.name}
              disabled={disabled}
              autoComplete="off"
              className="h-8"
              placeholder={t('projectAgents.editor.namePlaceholder', 'Backend reviewer')}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={projectAgentFieldDescribedBy('project-agent-name', {
                error: nameError
              })}
              onChange={(event) => onChange({ name: event.target.value })}
            />
          </ProjectAgentField>
          {draft.mode === 'create' ? (
            <ProjectAgentField
              id="project-agent-id"
              label={t('projectAgents.editor.id', 'Identifier')}
              hint={idHint}
              error={idError}
            >
              <Input
                id="project-agent-id"
                value={draft.agentId}
                disabled={disabled}
                spellCheck={false}
                autoComplete="off"
                variant="code"
                className="h-8"
                aria-invalid={idError ? true : undefined}
                aria-describedby={projectAgentFieldDescribedBy('project-agent-id', {
                  error: idError,
                  hint: idHint
                })}
                onChange={(event) => onChange({ agentId: event.target.value, idTouched: true })}
              />
            </ProjectAgentField>
          ) : null}
          <ProjectAgentField
            id="project-agent-description"
            label={t('projectAgents.editor.description', 'Description')}
            className="col-span-2"
          >
            <Input
              id="project-agent-description"
              value={draft.description}
              disabled={disabled}
              autoComplete="off"
              className="h-8"
              placeholder={t(
                'projectAgents.editor.descriptionPlaceholder',
                'What this agent is for, in one line'
              )}
              onChange={(event) => onChange({ description: event.target.value })}
            />
          </ProjectAgentField>
        </div>
        <ProjectAgentField
          id="project-agent-role"
          label={t('projectAgents.editor.role', 'Role')}
          hint={
            routing.role === 'orchestrator'
              ? t(
                  'projectAgents.editor.orchestratorHint',
                  'Model and effort only prefill the chat picker. What you pick in the open chat wins.'
                )
              : undefined
          }
        >
          <ToggleGroup
            id="project-agent-role"
            role="radiogroup"
            aria-label={t('projectAgents.editor.role', 'Role')}
            type="single"
            spacing={1}
            size="sm"
            variant="segmented-card"
            value={routing.role}
            disabled={disabled}
            onValueChange={(value) => {
              if (value === 'specialist' || value === 'orchestrator') {
                onRoutingChange({ role: value })
              }
            }}
          >
            {(['specialist', 'orchestrator'] as const).map((role) => (
              <ToggleGroupItem
                key={role}
                role="radio"
                aria-checked={routing.role === role}
                value={role}
              >
                {projectAgentRoleLabel(t, role)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </ProjectAgentField>
      </ProjectAgentEditorSection>

      <ProjectAgentEditorSection title={t('projectAgents.editor.instructions', 'Instructions')}>
        <Textarea
          id="project-agent-body"
          variant="code"
          rows={9}
          value={draft.body}
          disabled={disabled || bodyLoading}
          aria-label={t('projectAgents.editor.instructions', 'Instructions')}
          className="min-h-40"
          placeholder={t(
            'projectAgents.editor.bodyPlaceholder',
            'You review backend changes. Focus on data loss, migrations and error handling.'
          )}
          onChange={(event) => onChange({ body: event.target.value })}
        />
      </ProjectAgentEditorSection>

      <ProjectAgentEditorSection title={t('projectAgents.editor.execution', 'Runs with')}>
        <ProjectAgentTargetFields
          idPrefix="project-agent-primary"
          target={routing.primary}
          aliases={aliases}
          issues={issues.filter((issue) => issue.target === 'primary')}
          variant="primary"
          disabled={disabled}
          onChange={(patch) => onRoutingChange({ primary: { ...routing.primary, ...patch } })}
        />
      </ProjectAgentEditorSection>

      <ProjectAgentEditorSection title={t('projectAgents.editor.fallback', 'Fallback')}>
        <ProjectAgentFallbackFields
          policy={routing.fallback}
          primary={routing.primary}
          aliases={aliases}
          issues={issues.filter((issue) => typeof issue.target === 'number')}
          disabled={disabled}
          onChange={(fallback) => onRoutingChange({ fallback })}
        />
      </ProjectAgentEditorSection>
    </div>
  )
}
