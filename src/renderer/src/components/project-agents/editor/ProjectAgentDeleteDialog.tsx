import React, { useId, useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { Trans } from 'react-i18next'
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
import { Input } from '@/components/ui/input'
import { i18n } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentDisplayName } from '../list/project-agent-row-model'
import type { ProjectAgentWriteFailure } from '../model/project-agent-errors'

/** Texto protegido: o botão só liga quando o nome digitado bate exatamente com o do agente. */
export function ProjectAgentDeleteDialog({
  agent,
  busy,
  failure,
  onCancel,
  onConfirm
}: {
  agent: ProjectAgentView | null
  busy: boolean
  failure: ProjectAgentWriteFailure | null
  onCancel: () => void
  onConfirm: (agent: ProjectAgentView) => void
}): React.JSX.Element {
  return (
    <Dialog open={agent !== null} onOpenChange={(open) => !open && !busy && onCancel()}>
      {/* Por que key: cada agente começa com a confirmação vazia. */}
      {agent ? (
        <DeleteDialogBody
          key={agent.id}
          agent={agent}
          busy={busy}
          failure={failure}
          onConfirm={onConfirm}
        />
      ) : null}
    </Dialog>
  )
}

function DeleteDialogBody({
  agent,
  busy,
  failure,
  onConfirm
}: {
  agent: ProjectAgentView
  busy: boolean
  failure: ProjectAgentWriteFailure | null
  onConfirm: (agent: ProjectAgentView) => void
}): React.JSX.Element {
  const t = useTranslate()
  const inputId = useId()
  const [typed, setTyped] = useState('')
  const name = projectAgentDisplayName(agent)
  const matches = typed.trim() === name
  return (
    <DialogContent size="confirm" surface="security" busy={busy}>
      <DialogHeader>
        <DialogTitle>{t('projectAgents.delete.title', 'Delete {{name}}?', { name })}</DialogTitle>
        <DialogDescription>
          <Trans
            i18n={i18n}
            i18nKey="projectAgents.delete.description"
            defaults="Deletes <path>{{path}}</path> and its routing entry. If the file is in git, you can restore it from there."
            values={{ path: agent.profile.relativePath }}
            components={{ path: <span className="font-mono text-foreground" /> }}
          />
          {agent.isDefaultOrchestrator
            ? ` ${t('projectAgents.delete.orchestratorNote', 'The project will have no default orchestrator.')}`
            : null}
        </DialogDescription>
      </DialogHeader>
      <form
        id={`${inputId}-form`}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (matches && !busy) {
            onConfirm(agent)
          }
        }}
      >
        <label htmlFor={inputId} className="block text-[13px] leading-[18px] text-muted-foreground">
          <Trans
            i18n={i18n}
            i18nKey="projectAgents.delete.confirmLabel"
            defaults="Type <name>{{name}}</name> to confirm"
            values={{ name }}
            components={{ name: <span className="font-medium text-foreground" /> }}
          />
        </label>
        <Input
          id={inputId}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder={name}
          value={typed}
          disabled={busy}
          onChange={(event) => setTyped(event.target.value)}
        />
      </form>
      {failure ? (
        <DialogError>
          {failure.kind === 'conflict'
            ? t(
                'projectAgents.delete.conflict',
                'The profile or routing changed since it was read. Nothing was deleted; reload and try again.'
              )
            : failure.message}
        </DialogError>
      ) : null}
      <DialogFooter>
        <DialogCancel />
        <Button
          type="submit"
          form={`${inputId}-form`}
          variant="destructive"
          size="sm"
          disabled={!matches || busy}
          aria-busy={busy || undefined}
        >
          {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Trash2 />}
          {t('projectAgents.delete.confirm', 'Delete agent')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
