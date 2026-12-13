import React from 'react'
import { FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import {
  SettingsRow,
  SettingsSwitchRow
} from '@/components/settings/form-controls/SettingsFormControls'
import type { ProjectAgentsSnapshot } from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentEnvironmentLabel } from '../../../../../shared/project-agents/project-agent-environment'
import type { ProjectAgentEnvironment } from '../../../../../shared/project-agents/project-agent-types'
import { ProjectAgentsGuide, type ProjectAgentsGuideActions } from './ProjectAgentsGuide'

const DETECTED = '__detected__'

export type ProjectAgentsSetupActions = ProjectAgentsGuideActions & {
  onSetProjectState: (patch: {
    defaultEnvironment?: ProjectAgentEnvironment | null
    autoFallback?: boolean
  }) => void
}

function environmentOptions(
  snapshot: ProjectAgentsSnapshot,
  hostEnvironments: readonly ProjectAgentEnvironment[]
): ProjectAgentEnvironment[] {
  const all = new Set<ProjectAgentEnvironment>([
    snapshot.hostEnvironment,
    snapshot.detectedEnvironment,
    snapshot.projectEnvironment,
    ...hostEnvironments
  ])
  return [...all]
}

/** Estado local do projeto, instruções e guia: tudo que configura o projeto, não um agente. */
export function ProjectAgentsSetupView({
  snapshot,
  hostEnvironments,
  disabled,
  actions
}: {
  snapshot: ProjectAgentsSnapshot
  /** Ambientes com contas no host (dos apelidos), além do detectado. */
  hostEnvironments: readonly ProjectAgentEnvironment[]
  disabled: boolean
  actions: ProjectAgentsSetupActions
}): React.JSX.Element {
  const t = useTranslate()
  const saved = snapshot.projectState.defaultEnvironment
  return (
    <div className="mx-auto w-full max-w-[760px] space-y-8 px-(--rail-page-gutter) py-6">
      <SettingsGroup
        title={t('projectAgents.setup.projectTitle', 'This project')}
        description={t(
          'projectAgents.setup.projectCopy',
          'Saved on this computer only; the repository is not changed.'
        )}
      >
        <SettingsRow
          label={t('projectAgents.setup.environment', 'Environment')}
          description={t(
            'projectAgents.setup.environmentCopy',
            'Where agents run and which account each alias resolves to.'
          )}
          control={
            <Select
              value={saved ?? DETECTED}
              disabled={disabled}
              onValueChange={(value) =>
                actions.onSetProjectState({
                  defaultEnvironment:
                    value === DETECTED
                      ? null
                      : (environmentOptions(snapshot, hostEnvironments).find(
                          (env) => env === value
                        ) ?? null)
                })
              }
            >
              <SelectTrigger
                size="sm"
                className="min-w-48"
                aria-label={t('projectAgents.setup.environment', 'Environment')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value={DETECTED}>
                  {t('projectAgents.setup.detected', 'Detected ({{environment}})', {
                    environment: projectAgentEnvironmentLabel(snapshot.detectedEnvironment)
                  })}
                </SelectItem>
                {environmentOptions(snapshot, hostEnvironments).map((environment) => (
                  <SelectItem key={environment} value={environment}>
                    {projectAgentEnvironmentLabel(environment)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
        <SettingsSwitchRow
          label={t('projectAgents.setup.autoFallback', 'Automatic fallback')}
          description={t(
            'projectAgents.setup.autoFallbackCopy',
            'Lets agents with a fallback queue move on when an account hits its usage limit.'
          )}
          checked={snapshot.projectState.autoFallback}
          disabled={disabled}
          onChange={() =>
            actions.onSetProjectState({ autoFallback: !snapshot.projectState.autoFallback })
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title={t('projectAgents.setup.instructionsTitle', 'Instructions')}
        description={t(
          'projectAgents.setup.instructionsCopy',
          'A managed block lists the agents in the files each CLI reads. You review every change first.'
        )}
        action={
          <Button
            variant="outline"
            size="xs"
            disabled={disabled}
            onClick={actions.onOpenInstructions}
          >
            <FileText />
            {t('projectAgents.setup.reviewChanges', 'Review changes…')}
          </Button>
        }
      >
        {snapshot.instructionFiles.map((file) => (
          <div key={file.path} data-settings-row="" className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-xs">{file.path}</p>
              <p className="truncate text-xs text-muted-foreground">
                {t('projectAgents.setup.readBy', 'Read by {{tools}}', {
                  tools: file.readBy.join(', ')
                })}
              </p>
            </div>
            <Badge
              variant={!file.exists ? 'secondary' : file.hasManagedBlock ? 'outline' : 'warning'}
              className="h-5 shrink-0"
            >
              {!file.exists
                ? t('projectAgents.setup.fileMissing', 'No file')
                : file.hasManagedBlock
                  ? t('projectAgents.setup.fileManaged', 'Has managed block')
                  : t('projectAgents.setup.fileUnmanaged', 'No managed block')}
            </Badge>
          </div>
        ))}
      </SettingsGroup>

      <ProjectAgentsGuide
        guide={snapshot.guide}
        agents={snapshot.agents}
        disabled={disabled}
        actions={actions}
        title={t('projectAgents.guide.title', 'Setup guide')}
      />
    </div>
  )
}
