import React, { useCallback, useEffect, useId, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogDisclosure, DialogError } from '@/components/ui/dialog-parts'
import { Label } from '@/components/ui/label'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { ProjectAgentInstructionChange } from '../../../../../shared/project-agents/project-agent-api-types'
import {
  projectAgentWriteFailure,
  type ProjectAgentWriteFailure
} from '../model/project-agent-errors'
import { runThenSettle } from '@/lib/project-agents/run-then-settle'

export type ProjectAgentInstructionsApi = {
  plan: (createMissingFiles: boolean) => Promise<ProjectAgentInstructionChange[]>
  apply: (
    createMissingFiles: boolean,
    expected: { path: string; hash: string | null }[]
  ) => Promise<string[]>
}

type PlanState =
  | { status: 'loading' }
  | { status: 'ready'; changes: ProjectAgentInstructionChange[] }
  | { status: 'error'; message: string }

function actionLabel(t: Translate, action: ProjectAgentInstructionChange['action']): string {
  switch (action) {
    case 'create':
      return t('projectAgents.instructions.create', 'Create')
    case 'update':
      return t('projectAgents.instructions.update', 'Update')
    case 'unchanged':
      return t('projectAgents.instructions.unchanged', 'No change')
  }
}

/** Prévia completa antes de escrever: nada muda sem o "Aplicar", e o host recusa se algo mudou. */
export function ProjectAgentInstructionsDialog({
  open,
  api,
  onOpenChange,
  onApplied
}: {
  open: boolean
  api: ProjectAgentInstructionsApi
  onOpenChange: (open: boolean) => void
  onApplied: (written: string[]) => void
}): React.JSX.Element {
  const t = useTranslate()
  const createId = useId()
  const [createMissing, setCreateMissing] = useState(false)
  const [plan, setPlan] = useState<PlanState>({ status: 'loading' })
  const [applying, setApplying] = useState(false)
  const [failure, setFailure] = useState<ProjectAgentWriteFailure | null>(null)

  const loadPlan = useCallback(
    async (createMissingFiles: boolean) => {
      setPlan({ status: 'loading' })
      setFailure(null)
      try {
        setPlan({ status: 'ready', changes: await api.plan(createMissingFiles) })
      } catch (error) {
        setPlan({ status: 'error', message: projectAgentWriteFailure(error).message })
      }
    },
    [api]
  )

  useEffect(() => {
    if (open) {
      void loadPlan(createMissing)
    }
  }, [open, createMissing, loadPlan])

  const changes = plan.status === 'ready' ? plan.changes : []
  const pending = changes.filter((change) => change.action !== 'unchanged')

  const apply = async (): Promise<void> => {
    setApplying(true)
    setFailure(null)
    await runThenSettle(
      async () => {
        try {
          const written = await api.apply(
            createMissing,
            changes.map((change) => ({ path: change.path, hash: change.currentHash }))
          )
          onApplied(written)
        } catch (error) {
          setFailure(projectAgentWriteFailure(error))
        }
      },
      () => {
        setApplying(false)
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !applying && onOpenChange(next)}>
      <DialogContent size="list" scrollable busy={applying} initialFocus="cancel">
        <DialogHeader>
          <DialogTitle>
            {t('projectAgents.instructions.title', 'Update project instructions')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'projectAgents.instructions.description',
              'Only the block between the origin-agents markers is rewritten. Review each file before applying.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Checkbox
            id={createId}
            checked={createMissing}
            disabled={applying}
            onCheckedChange={(checked) => setCreateMissing(checked === true)}
          />
          <Label htmlFor={createId} variant="dialog">
            {t('projectAgents.instructions.createMissing', 'Create files that don’t exist yet')}
          </Label>
        </div>
        {plan.status === 'loading' ? (
          <p role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            {t('projectAgents.instructions.planning', 'Preparing preview')}
          </p>
        ) : plan.status === 'error' ? (
          <DialogError onRetry={() => void loadPlan(createMissing)}>{plan.message}</DialogError>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {changes.map((change) => (
              <li key={change.path} className="space-y-1.5 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{change.path}</span>
                  <Badge
                    variant={change.action === 'unchanged' ? 'compactMuted' : 'compactOutline'}
                    className="h-5 shrink-0"
                  >
                    {actionLabel(t, change.action)}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{change.summary}</p>
                {change.action !== 'unchanged' ? (
                  <DialogDisclosure
                    variant="code"
                    label={t('projectAgents.instructions.showContent', 'Show resulting file')}
                  >
                    <pre className="whitespace-pre-wrap break-words">{change.preview}</pre>
                  </DialogDisclosure>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {failure ? (
          <DialogError
            onRetry={failure.kind === 'conflict' ? () => void loadPlan(createMissing) : undefined}
            retryLabel={t('projectAgents.instructions.replan', 'Refresh preview')}
          >
            {failure.kind === 'conflict'
              ? t(
                  'projectAgents.instructions.conflict',
                  'A file changed after the preview. Nothing was written.'
                )
              : failure.message}
          </DialogError>
        ) : null}
        <DialogFooter>
          <DialogCancel />
          <Button
            size="sm"
            disabled={applying || plan.status !== 'ready' || pending.length === 0}
            onClick={() => void apply()}
          >
            {applying ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : null}
            {pending.length === 0
              ? t('projectAgents.instructions.nothingToApply', 'Nothing to apply')
              : t('projectAgents.instructions.apply', 'Apply {{count}} changes', {
                  count: pending.length,
                  defaultValue_one: 'Apply {{count}} change'
                })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
