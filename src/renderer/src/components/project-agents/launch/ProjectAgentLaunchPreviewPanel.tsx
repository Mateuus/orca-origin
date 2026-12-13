import React from 'react'
import { Loader2 } from 'lucide-react'
import { DialogDisclosure, DialogError, DialogWarning } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProjectAgentLaunchPreview } from '../../../../../shared/project-agents/project-agent-api-types'
import { PROJECT_AGENT_SECTION_LABEL_CLASS } from '../editor/ProjectAgentField'
import { keyedByContent } from '../model/keyed-by-content'
import {
  projectAgentAccountModeLabel,
  projectAgentSurfaceLabel
} from '../model/project-agent-labels'
import type { ProjectAgentLaunchPreviewState } from './use-project-agent-launch-preview'

function PreviewRow({
  label,
  children,
  detail
}: {
  label: string
  children: React.ReactNode
  detail?: React.ReactNode
}): React.JSX.Element {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">
        <span className="block truncate">{children}</span>
        {detail ? <span className="block text-muted-foreground">{detail}</span> : null}
      </dd>
    </>
  )
}

/** O que vai acontecer ao lançar, como o host resolveu: nada aqui é calculado só no renderer. */
export function ProjectAgentLaunchPreviewPanel({
  state,
  accountName,
  modelLabel,
  modelIsSeed,
  worktreeLabel,
  onRetry
}: {
  state: ProjectAgentLaunchPreviewState
  /** Conta que o apelido indica neste ambiente (null = nenhuma vinculada). */
  accountName: string | null
  modelLabel: string
  /** Orquestrador no chat: o modelo só preenche o seletor. */
  modelIsSeed: boolean
  worktreeLabel: string
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const preview: ProjectAgentLaunchPreview | null =
    state.status === 'ready' ? state.preview : state.status === 'loading' ? state.last : null
  const loading = state.status === 'loading'
  return (
    <section
      className="overflow-hidden rounded-lg border border-border"
      aria-busy={loading}
      aria-label={t('projectAgents.launch.preview', 'Preview')}
    >
      <div className="flex h-8 items-center justify-between gap-2 border-b border-border px-3">
        <h3 className={PROJECT_AGENT_SECTION_LABEL_CLASS}>
          {t('projectAgents.launch.preview', 'Preview')}
        </h3>
        {loading ? (
          <Loader2
            className="size-3.5 animate-spin text-muted-foreground motion-reduce:animate-none"
            aria-label={t('projectAgents.launch.previewLoading', 'Updating preview')}
          />
        ) : null}
      </div>
      {state.status === 'error' ? (
        <div className="px-3 py-3">
          <DialogError onRetry={onRetry}>{state.message}</DialogError>
        </div>
      ) : preview === null ? (
        <p role="status" className="px-3 py-3 text-xs text-muted-foreground">
          {t('projectAgents.launch.previewLoading', 'Updating preview')}
        </p>
      ) : (
        <div className={cn('space-y-3 px-3 py-3', loading && 'opacity-60')}>
          <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs">
            <PreviewRow label={t('projectAgents.launch.opensAs', 'Opens as')}>
              {projectAgentSurfaceLabel(t, preview.surface)}
            </PreviewRow>
            <PreviewRow label={t('projectAgents.launch.runsWith', 'Runs with')}>
              {preview.summary ?? t('projectAgents.launch.unresolved', 'Not resolved')}
            </PreviewRow>
            <PreviewRow
              label={t('projectAgents.launch.account', 'Account')}
              detail={
                preview.accountMode ? projectAgentAccountModeLabel(t, preview.accountMode) : null
              }
            >
              {accountName ?? t('projectAgents.account.none', 'No account')}
            </PreviewRow>
            <PreviewRow
              label={t('projectAgents.launch.model', 'Model')}
              detail={
                modelIsSeed
                  ? t(
                      'projectAgents.launch.modelSeed',
                      'Prefills the chat picker. The first message waits as a draft, so your pick in the chat wins.'
                    )
                  : null
              }
            >
              {modelLabel}
            </PreviewRow>
            <PreviewRow label={t('projectAgents.launch.worktree', 'Worktree')}>
              {worktreeLabel}
            </PreviewRow>
          </dl>
          {keyedByContent(preview.issues, (issue) => `${issue.code}:${issue.message}`).map(
            ({ key, item: issue }) => (
              <DialogError key={key}>{issue.message}</DialogError>
            )
          )}
          {keyedByContent(preview.warnings, (warning) => warning.message).map(
            ({ key, item: warning }) => (
              <DialogWarning key={key}>{warning.message}</DialogWarning>
            )
          )}
          {preview.fallbackOrder.length > 0 ? (
            <div className="space-y-1 text-xs">
              <p className="text-muted-foreground">
                {t('projectAgents.launch.fallbackOrder', 'If it hits a limit')}
              </p>
              <ol className="list-inside list-decimal space-y-0.5">
                {keyedByContent(preview.fallbackOrder, (entry) => entry.summary).map(
                  ({ key, item: entry }) => (
                    <li key={key} className={cn('truncate', !entry.ok && 'text-muted-foreground')}>
                      {entry.summary}
                      {entry.problem ? ` — ${entry.problem}` : null}
                    </li>
                  )
                )}
              </ol>
            </div>
          ) : null}
          <DialogDisclosure
            variant="code"
            label={t('projectAgents.launch.showBrief', 'Show first message')}
          >
            <pre className="whitespace-pre-wrap break-words">{preview.brief}</pre>
          </DialogDisclosure>
        </div>
      )}
    </section>
  )
}
