import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { useTranslate } from '@/i18n/use-translate'
import { openProjectAgentProfile } from '@/lib/project-agents/open-project-agent-profile'
import { useAppStore } from '@/store/index'
import type { ProjectAgentEditorSheetProps } from '../editor/ProjectAgentEditorSheet'
import type { ProjectAgentEditorRequest } from '../editor/use-project-agent-editor'
import { projectAgentDisplayName } from '../list/project-agent-row-model'
import {
  isProjectAgentConflict,
  projectAgentWriteFailure,
  type ProjectAgentWriteFailure
} from '../model/project-agent-errors'
import { projectAgentProfileWorktree } from '../model/project-agent-worktrees'
import { projectAgentEditorApi, projectAgentInstructionsApi } from '../model/project-agents-apis'
import type { ProjectAgentsData } from '../model/use-project-agents-data'
import { openProjectAgentAliasSettings } from '../navigation/open-project-agent-alias-settings'
import type { ProjectAgentsPageHandlers } from './ProjectAgentsPageView'

const NO_WORKTREES: readonly Worktree[] = []

/** Ações da página e estado dos diálogos; toda escrita leva o hash lido no snapshot. */
export function useProjectAgentsPageController({
  repo,
  data,
  onSelectProject,
  onClose,
  onLaunch
}: {
  repo: Repo | null
  data: ProjectAgentsData
  onSelectProject: (projectId: string) => void
  onClose: () => void
  onLaunch: (agent: ProjectAgentView) => void
}) {
  const t = useTranslate()
  const { client, load, reload } = data
  const snapshot = load.status === 'ready' ? load.snapshot : null
  const repoId = repo?.id ?? null
  const worktrees =
    useAppStore((s) => (repoId ? s.worktreesByRepo[repoId] : undefined)) ?? NO_WORKTREES
  const [editorRequest, setEditorRequest] = useState<ProjectAgentEditorRequest | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProjectAgentView | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteFailure, setDeleteFailure] = useState<ProjectAgentWriteFailure | null>(null)
  const [instructionsOpen, setInstructionsOpen] = useState(false)
  const [writing, setWriting] = useState(false)
  const [pendingSessionId, setPendingSessionId] = useState<string | null>(null)
  // Por que ref: as APIs memorizadas leem o hash do snapshot mais recente no momento da escrita.
  const routingHashRef = useRef<string | null>(null)
  const routingHash = snapshot?.routingHash ?? null
  useEffect(() => {
    routingHashRef.current = routingHash
  }, [routingHash])

  const write = useCallback(
    async (run: () => Promise<unknown>, failedLabel: string): Promise<void> => {
      setWriting(true)
      try {
        await run()
      } catch (error) {
        toast.error(
          isProjectAgentConflict(error)
            ? t(
                'projectAgents.page.conflict',
                'The project changed meanwhile. Showing the current version.'
              )
            : failedLabel,
          { description: isProjectAgentConflict(error) ? undefined : errorMessage(error) }
        )
      } finally {
        setWriting(false)
        reload('silent')
      }
    },
    [reload, t]
  )

  const openProfile = useCallback(
    (relativePath: string): void => {
      const worktree = projectAgentProfileWorktree(worktrees)
      if (!worktree) {
        toast.error(t('projectAgents.page.noWorktree', 'Open a workspace of this project first.'))
        return
      }
      openProjectAgentProfile({
        worktreeId: worktree.id,
        worktreePath: worktree.path,
        relativePath
      })
    },
    [t, worktrees]
  )

  const handlers: ProjectAgentsPageHandlers = {
    onClose,
    onRefresh: () => reload('user'),
    onSelectProject,
    onEdit: (agent) => setEditorRequest({ mode: 'edit', agentId: agent.id }),
    onLaunch,
    onOpenProfile: (agent) => openProfile(agent.profile.relativePath),
    onDelete: (agent) => {
      setDeleteFailure(null)
      setDeleteTarget(agent)
    },
    onCreateAgent: () => setEditorRequest({ mode: 'create' }),
    onOpenAccounts: openProjectAgentAliasSettings,
    onOpenInstructions: () => setInstructionsOpen(true),
    onSetOrchestrator: (agentId) => {
      if (!client || !repoId) {
        return
      }
      void write(
        () =>
          client.setOrchestrator({
            repo: repoId,
            agentId,
            expectedRoutingHash: routingHashRef.current
          }),
        t('projectAgents.page.orchestratorFailed', 'Could not change the default orchestrator')
      )
    },
    onSetProjectState: (patch) => {
      if (!client || !repoId) {
        return
      }
      void write(
        () => client.setProjectState({ repo: repoId, ...patch }),
        t('projectAgents.page.projectStateFailed', 'Could not save the project settings')
      )
    },
    onSessionAction: (recordId, action) => {
      if (!client) {
        return
      }
      setPendingSessionId(recordId)
      client
        .fallbackAction({ recordId, action })
        .catch((error: unknown) =>
          toast.error(t('projectAgents.sessions.actionFailed', 'Could not update the session'), {
            description: errorMessage(error)
          })
        )
        .finally(() => {
          setPendingSessionId(null)
          reload('silent')
        })
    }
  }

  const editorApi = useMemo(
    () =>
      client && repoId ? projectAgentEditorApi(client, repoId, () => routingHashRef.current) : null,
    [client, repoId]
  )
  const instructionsApi = useMemo(
    () => (client && repoId ? projectAgentInstructionsApi(client, repoId) : null),
    [client, repoId]
  )

  const editorProps: ProjectAgentEditorSheetProps | null =
    editorApi && snapshot
      ? {
          request: editorRequest,
          agent:
            editorRequest?.mode === 'edit'
              ? (snapshot.agents.find((agent) => agent.id === editorRequest.agentId) ?? null)
              : null,
          existingIds: snapshot.agents.map((agent) => agent.id),
          aliases: data.aliases?.aliases.map((alias) => alias.name) ?? snapshot.aliasesUsed,
          api: editorApi,
          onOpenProfile: openProfile,
          onClose: () => setEditorRequest(null),
          onSaved: (agentId, mode) => {
            setEditorRequest(null)
            toast.success(
              mode === 'create'
                ? t('projectAgents.editor.created', 'Agent {{id}} created', { id: agentId })
                : t('projectAgents.editor.saved', 'Changes saved')
            )
            reload('silent')
          }
        }
      : null

  const confirmDelete = (agent: ProjectAgentView): void => {
    if (!client || !repoId) {
      return
    }
    setDeleteBusy(true)
    setDeleteFailure(null)
    client
      .deleteProfile({
        repo: repoId,
        agentId: agent.id,
        profileHash: agent.profile.hash,
        routingHash: routingHashRef.current
      })
      .then(
        () => {
          setDeleteTarget(null)
          toast.success(
            t('projectAgents.delete.done', '{{name}} deleted', {
              name: projectAgentDisplayName(agent)
            })
          )
          reload('silent')
        },
        (error: unknown) => {
          setDeleteFailure(projectAgentWriteFailure(error))
          if (isProjectAgentConflict(error)) {
            reload('silent')
          }
        }
      )
      .finally(() => setDeleteBusy(false))
  }

  return {
    handlers,
    writing,
    pendingSessionId,
    editorProps,
    deleteProps: {
      agent: deleteTarget,
      busy: deleteBusy,
      failure: deleteFailure,
      onCancel: () => setDeleteTarget(null),
      onConfirm: confirmDelete
    },
    instructionsProps: instructionsApi
      ? {
          open: instructionsOpen,
          api: instructionsApi,
          onOpenChange: setInstructionsOpen,
          onApplied: (written: string[]) => {
            setInstructionsOpen(false)
            toast.success(
              t('projectAgents.instructions.applied', '{{count}} files updated', {
                count: written.length,
                defaultValue_one: '{{count}} file updated'
              })
            )
            reload('silent')
          }
        }
      : null
  }
}
