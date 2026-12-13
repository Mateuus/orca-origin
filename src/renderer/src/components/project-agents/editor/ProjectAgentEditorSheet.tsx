import React, { useEffect, useRef, useState } from 'react'
import { FileText, Loader2 } from 'lucide-react'
import * as VisuallyHidden from 'radix-ui/visually-hidden'
import { Button } from '@/components/ui/button'
import { DialogError, DialogWarning } from '@/components/ui/dialog-parts'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentProfilePath } from '../../../../../shared/project-agents/project-agent-ids'
import { projectAgentDisplayName } from '../list/project-agent-row-model'
import { projectAgentIdProblem } from '../model/project-agent-draft'
import { ProjectAgentEditorForm } from './ProjectAgentEditorForm'
import {
  useProjectAgentEditor,
  type ProjectAgentEditorApi,
  type ProjectAgentEditorRequest
} from './use-project-agent-editor'

export type ProjectAgentEditorSheetProps = {
  request: ProjectAgentEditorRequest | null
  /** O agente como o snapshot o vê: dá os problemas apontados pelo host. */
  agent: ProjectAgentView | null
  existingIds: readonly string[]
  aliases: readonly string[]
  api: ProjectAgentEditorApi
  onOpenProfile: (relativePath: string) => void
  onClose: () => void
  onSaved: (agentId: string, mode: ProjectAgentEditorRequest['mode']) => void
}

/** Criar ou editar um agente: o `.md` e a entrada de roteamento numa gaveta lateral. */
export function ProjectAgentEditorSheet(props: ProjectAgentEditorSheetProps): React.JSX.Element {
  const { request } = props
  const requestKey = request ? (request.mode === 'edit' ? `edit:${request.agentId}` : 'create') : ''
  return (
    <Sheet open={request !== null} onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent
        className="w-full"
        // Por que: o editor abre lendo o perfil; sem isso o foco cairia em "Cancelar" com anel
        // visível. O foco fica na própria gaveta e o Tab segue a ordem do formulário.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          if (event.currentTarget instanceof HTMLElement) {
            event.currentTarget.focus()
          }
        }}
      >
        {request ? <EditorBody key={requestKey} {...props} request={request} /> : null}
      </SheetContent>
    </Sheet>
  )
}

const SKELETON_FIELDS = [0, 1, 2, 3]

function EditorSkeleton(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="space-y-5" role="status" aria-live="polite">
      <span className="sr-only">{t('projectAgents.editor.loading', 'Reading the profile')}</span>
      {SKELETON_FIELDS.map((field) => (
        <div key={field} className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-muted/60" />
          <div className="h-8 w-full animate-pulse rounded-md bg-muted/50" />
        </div>
      ))}
    </div>
  )
}

function EditorBody({
  request,
  agent,
  existingIds,
  aliases,
  api,
  onOpenProfile,
  onClose,
  onSaved
}: ProjectAgentEditorSheetProps & { request: ProjectAgentEditorRequest }): React.JSX.Element {
  const t = useTranslate()
  const editor = useProjectAgentEditor(request, api)
  const bodyRef = useRef<HTMLDivElement>(null)
  const conflicted = editor.failure?.kind === 'conflict'
  useEffect(() => {
    // O aviso de conflito fica no topo: rola até ele, que pode estar fora da vista.
    if (conflicted) {
      bodyRef.current?.scrollTo({ top: 0 })
    }
  }, [conflicted])
  const [attempted, setAttempted] = useState(false)
  const { phase, saving, failure } = editor
  const ready = phase.kind === 'ready' ? phase : null
  const draft = ready?.draft ?? null
  const idProblem = draft ? projectAgentIdProblem(draft, existingIds) : null
  // "Vazio" só depois de tentar salvar; id inválido ou repetido aparece enquanto se digita.
  const shownIdProblem = idProblem === 'empty' && !attempted ? null : idProblem
  const nameMissing = attempted && draft !== null && draft.name.trim() === ''
  const issues = request.mode === 'edit' ? (agent?.issues ?? []) : []
  const generalIssues = issues.filter((issue) => issue.target === undefined)
  const relativePath =
    ready?.document?.profile.relativePath ??
    (draft ? projectAgentProfilePath(draft.agentId.trim() || 'id') : '')
  const title =
    request.mode === 'create'
      ? t('projectAgents.editor.createTitle', 'New agent')
      : agent
        ? projectAgentDisplayName(agent)
        : request.agentId

  const save = async (): Promise<void> => {
    setAttempted(true)
    if (!draft || idProblem || draft.name.trim() === '') {
      // Leva o foco ao primeiro campo com erro, que o leitor de tela anuncia pelo aria-describedby.
      const invalid = draft?.name.trim() === '' ? 'project-agent-name' : 'project-agent-id'
      requestAnimationFrame(() => document.getElementById(invalid)?.focus())
      return
    }
    const savedId = await editor.submit()
    if (savedId) {
      onSaved(savedId, request.mode)
    }
  }

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <header className="flex items-start gap-3 border-b px-5 py-4 pr-12">
        <div className="min-w-0 flex-1 space-y-1">
          {/* Por que: SheetTitle/SheetDescription têm tipografia própria; como em GitLabItemDialog,
              eles nomeiam a gaveta para leitores de tela e o cabeçalho visível usa a escala compacta. */}
          <VisuallyHidden.Root>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{relativePath}</SheetDescription>
          </VisuallyHidden.Root>
          <h2 aria-hidden className="truncate text-sm font-semibold text-foreground">
            {title}
          </h2>
          <p aria-hidden className="truncate font-mono text-xs text-muted-foreground">
            {relativePath}
          </p>
        </div>
        {request.mode === 'edit' && ready?.document?.profile.exists ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onOpenProfile(ready.document?.profile.relativePath ?? relativePath)}
          >
            <FileText />
            {t('projectAgents.editor.openFile', 'Open .md')}
          </Button>
        ) : null}
      </header>

      <div
        ref={bodyRef}
        className="scrollbar-sleek min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5"
      >
        {failure?.kind === 'conflict' ? (
          <DialogError
            onRetry={editor.reload}
            retryLabel={t('projectAgents.editor.reload', 'Reload')}
          >
            {t(
              'projectAgents.editor.conflict',
              'This agent changed outside this editor. Reload to see the current version; your edits here will be discarded.'
            )}
          </DialogError>
        ) : null}
        {generalIssues.map((issue) => (
          <DialogWarning key={`${issue.code}:${issue.message}`}>{issue.message}</DialogWarning>
        ))}
        {phase.kind === 'loading' ? <EditorSkeleton /> : null}
        {phase.kind === 'load-error' ? (
          <DialogError onRetry={editor.reload}>
            {t('projectAgents.editor.loadFailed', 'Could not read this agent: {{message}}', {
              message: phase.message
            })}
          </DialogError>
        ) : null}
        {draft ? (
          <ProjectAgentEditorForm
            draft={draft}
            idProblem={shownIdProblem}
            nameMissing={nameMissing}
            issues={issues}
            aliases={aliases}
            disabled={saving}
            onChange={editor.update}
            onRoutingChange={editor.updateRouting}
          />
        ) : null}
      </div>

      <footer className="flex items-center gap-3 border-t px-5 py-3">
        <div className="min-w-0 flex-1">
          {failure?.kind === 'error' ? <DialogError>{failure.message}</DialogError> : null}
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>
          {t('projectAgents.common.cancel', 'Cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={!draft || saving}>
          {saving ? <Loader2 className="animate-spin" /> : null}
          {request.mode === 'create'
            ? t('projectAgents.editor.create', 'Create agent')
            : t('projectAgents.editor.save', 'Save')}
        </Button>
      </footer>
    </form>
  )
}
