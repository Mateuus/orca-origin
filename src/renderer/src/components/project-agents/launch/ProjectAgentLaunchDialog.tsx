import React, { useMemo, useState } from 'react'
import { Loader2, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type {
  ProjectAgentLaunchResult,
  ProjectAgentView
} from '../../../../../shared/project-agents/project-agent-api-types'
import type {
  ProjectAgentAccount,
  ProjectAgentAlias,
  ProjectAgentEnvironment,
  ProjectAgentSurface
} from '../../../../../shared/project-agents/project-agent-types'
import { projectAgentDisplayName } from '../list/project-agent-row-model'
import { projectAgentAccountFor } from '../model/project-agent-account-resolution'
import {
  projectAgentAccountName,
  projectAgentModelLabel,
  projectAgentSurfaceLabel
} from '../model/project-agent-labels'
import { ProjectAgentLaunchPreviewPanel } from './ProjectAgentLaunchPreviewPanel'
import {
  useProjectAgentLaunchPreview,
  type ProjectAgentLaunchApi,
  type ProjectAgentLaunchRequest
} from './use-project-agent-launch-preview'
import { runThenSettle } from '@/lib/project-agents/run-then-settle'

export type ProjectAgentLaunchWorktree = { id: string; label: string }

export type ProjectAgentLaunchDialogProps = {
  agent: ProjectAgentView | null
  accounts: readonly ProjectAgentAccount[]
  aliases: readonly ProjectAgentAlias[]
  environment: ProjectAgentEnvironment
  worktrees: readonly ProjectAgentLaunchWorktree[]
  defaultWorktreeId: string | null
  api: ProjectAgentLaunchApi
  onClose: () => void
  onLaunched: (result: Extract<ProjectAgentLaunchResult, { ok: true }>) => void
}

/** "Usar o do agente": nenhum override; a conta vem do roteamento salvo. */
const AGENT_ACCOUNT = '__agent__'
/** A seleção global do Orca neste ambiente, sem apelido. */
const ORCA_SELECTION = '__orca__'

export function ProjectAgentLaunchDialog(props: ProjectAgentLaunchDialogProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={props.agent !== null} onOpenChange={(open) => !open && !busy && props.onClose()}>
      {props.agent ? (
        <LaunchDialogBody key={props.agent.id} {...props} agent={props.agent} onBusy={setBusy} />
      ) : null}
    </Dialog>
  )
}

function LaunchDialogBody({
  agent,
  accounts,
  aliases,
  environment,
  worktrees,
  defaultWorktreeId,
  api,
  onLaunched,
  onBusy
}: ProjectAgentLaunchDialogProps & {
  agent: ProjectAgentView
  onBusy: (busy: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const primary = agent.routing.primary
  const [accountChoice, setAccountChoice] = useState(AGENT_ACCOUNT)
  const [surface, setSurface] = useState<ProjectAgentSurface>(
    agent.surfaces[primary.surface].ok
      ? primary.surface
      : primary.surface === 'chat'
        ? 'terminal'
        : 'chat'
  )
  const [worktreeId, setWorktreeId] = useState(defaultWorktreeId ?? worktrees[0]?.id ?? '')
  const [task, setTask] = useState('')
  const [launching, setLaunching] = useState(false)
  const [failure, setFailure] = useState<string[] | null>(null)

  const overrides = useMemo(
    () =>
      accountChoice === AGENT_ACCOUNT
        ? undefined
        : { accountAlias: accountChoice === ORCA_SELECTION ? null : accountChoice },
    [accountChoice]
  )
  const request: ProjectAgentLaunchRequest = { agentId: agent.id, surface, task, overrides }
  const preview = useProjectAgentLaunchPreview(api, request)
  const effectiveAlias = overrides ? overrides.accountAlias : primary.accountAlias
  const account = projectAgentAccountFor({
    accounts,
    aliases,
    alias: effectiveAlias,
    provider: primary.provider,
    environment
  })
  const worktreeLabel = worktrees.find((entry) => entry.id === worktreeId)?.label ?? worktreeId
  const previewOk = preview.state.status === 'ready' && preview.state.preview.ok
  const gemini = primary.provider === 'gemini'
  const modelIsSeed = agent.routing.role === 'orchestrator' && surface === 'chat'

  const launch = async (): Promise<void> => {
    setLaunching(true)
    onBusy(true)
    setFailure(null)
    await runThenSettle(
      async () => {
        try {
          const result = await api.launch({
            ...request,
            task: task.trim() ? task : undefined,
            worktree: worktreeId,
            // Orquestrador no chat: o brief fica no rascunho para o usuário ajustar modelo e esforço
            // no seletor do chat antes de enviar; o que ele escolher lá vale.
            promptDelivery: modelIsSeed ? 'draft' : 'submit'
          })
          if (result.ok) {
            onLaunched(result)
            return
          }
          setFailure(result.issues.map((issue) => issue.message))
        } catch (error) {
          setFailure([errorMessage(error)])
        }
      },
      () => {
        setLaunching(false)
        onBusy(false)
      }
    )
  }

  return (
    <DialogContent
      size="list"
      scrollable
      busy={launching}
      // O passo mais comum é escrever a tarefa; conta e worktree já vêm preenchidas.
      onOpenAutoFocus={(event) => {
        const task =
          event.target instanceof HTMLElement
            ? event.target.querySelector<HTMLElement>('#project-agent-launch-task')
            : null
        if (task) {
          event.preventDefault()
          task.focus()
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {t('projectAgents.launch.title', 'Start {{name}}', {
            name: projectAgentDisplayName(agent)
          })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'projectAgents.launch.description',
            'Check where and how it runs before starting. Nothing opens until you confirm.'
          )}
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="project-agent-launch-account" variant="dialog-field">
            {t('projectAgents.launch.account', 'Account')}
          </Label>
          <Select
            value={accountChoice}
            disabled={launching || gemini}
            onValueChange={setAccountChoice}
          >
            <SelectTrigger id="project-agent-launch-account" size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AGENT_ACCOUNT}>
                {primary.accountAlias
                  ? t('projectAgents.launch.agentAlias', 'From the agent ({{alias}})', {
                      alias: primary.accountAlias
                    })
                  : t('projectAgents.launch.agentDefault', 'From the agent')}
              </SelectItem>
              <SelectItem value={ORCA_SELECTION}>
                {t('projectAgents.accountMode.globalSelection', 'Account selected in Orca')}
              </SelectItem>
              {aliases.length > 0 ? <SelectSeparator /> : null}
              {aliases.map((alias) => (
                <SelectItem key={alias.name} value={alias.name}>
                  {alias.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="project-agent-launch-worktree" variant="dialog-field">
            {t('projectAgents.launch.worktree', 'Worktree')}
          </Label>
          <Select value={worktreeId} disabled={launching} onValueChange={setWorktreeId}>
            <SelectTrigger id="project-agent-launch-worktree" size="sm" className="w-full">
              <SelectValue placeholder={t('projectAgents.launch.noWorktree', 'No worktree')} />
            </SelectTrigger>
            <SelectContent>
              {worktrees.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {entry.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label variant="dialog-field" id="project-agent-launch-surface">
          {t('projectAgents.editor.openAs', 'Open as')}
        </Label>
        <ToggleGroup
          role="radiogroup"
          aria-labelledby="project-agent-launch-surface"
          type="single"
          spacing={1}
          size="sm"
          variant="segmented-card"
          value={surface}
          disabled={launching}
          onValueChange={(value) => {
            if (value === 'chat' || value === 'terminal') {
              setSurface(value)
            }
          }}
        >
          {(['chat', 'terminal'] as const).map((entry) => (
            <ToggleGroupItem
              key={entry}
              role="radio"
              aria-checked={surface === entry}
              value={entry}
              disabled={!agent.surfaces[entry].ok}
              title={agent.surfaces[entry].problem}
            >
              {projectAgentSurfaceLabel(t, entry)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="project-agent-launch-task" variant="dialog-field">
          {t('projectAgents.launch.task', 'Task (optional)')}
        </Label>
        <Textarea
          id="project-agent-launch-task"
          rows={3}
          value={task}
          disabled={launching}
          className="min-h-18"
          placeholder={t('projectAgents.launch.taskPlaceholder', 'What should it do first?')}
          onChange={(event) => setTask(event.target.value)}
        />
      </div>

      <ProjectAgentLaunchPreviewPanel
        state={preview.state}
        accountName={gemini ? null : account ? projectAgentAccountName(account) : null}
        modelLabel={projectAgentModelLabel(t, primary.model)}
        modelIsSeed={modelIsSeed}
        worktreeLabel={worktreeLabel}
        onRetry={preview.retry}
      />

      {failure?.map((message) => (
        <DialogError key={message}>{message}</DialogError>
      ))}

      <DialogFooter>
        <DialogCancel />
        <Button
          size="sm"
          disabled={launching || !previewOk || !worktreeId}
          onClick={() => void launch()}
        >
          {launching ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Play />}
          {t('projectAgents.launch.start', 'Start')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
