import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { ProjectAgentView } from '../../../../../shared/project-agents/project-agent-api-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { useTranslate } from '@/i18n/use-translate'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { useWorktreesForRepo } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { projectAgentDisplayName } from '../list/project-agent-row-model'
import { projectAgentLaunchApi } from '../model/project-agents-apis'
import { projectAgentLaunchWorktrees } from '../model/project-agent-worktrees'
import type { ProjectAgentsData } from '../model/use-project-agents-data'
import type { ProjectAgentLaunchDialogProps } from './ProjectAgentLaunchDialog'

/** Estado e props do diálogo de lançamento, iguais na página e na aba lateral. */
export function useProjectAgentLaunchDialog(
  repo: Repo | null,
  data: ProjectAgentsData
): {
  open: (agent: ProjectAgentView) => void
  dialogProps: ProjectAgentLaunchDialogProps | null
} {
  const t = useTranslate()
  const [agent, setAgent] = useState<ProjectAgentView | null>(null)
  const worktrees: readonly Worktree[] = useWorktreesForRepo(repo?.id ?? null)
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const { client, load, aliases, reload } = data
  const repoId = repo?.id ?? null
  const api = useMemo(
    () => (client && repoId ? projectAgentLaunchApi(client, repoId) : null),
    [client, repoId]
  )
  const choices = useMemo(
    () => projectAgentLaunchWorktrees(t, worktrees, activeWorktreeId),
    [t, worktrees, activeWorktreeId]
  )
  if (!api || load.status !== 'ready') {
    return { open: setAgent, dialogProps: null }
  }
  const snapshot = load.snapshot
  return {
    open: setAgent,
    dialogProps: {
      agent,
      accounts: snapshot.accounts,
      aliases: aliases?.aliases ?? [],
      environment: snapshot.projectEnvironment,
      worktrees: choices.options,
      defaultWorktreeId: choices.defaultId,
      api,
      onClose: () => setAgent(null),
      onLaunched: (result) => {
        const name = agent ? projectAgentDisplayName(agent) : ''
        setAgent(null)
        toast.success(t('projectAgents.launch.started', '{{name}} started', { name }), {
          description: result.summary,
          action: {
            label: t('projectAgents.launch.open', 'Open'),
            onClick: () => activateAndRevealWorktree(result.worktreeId)
          }
        })
        for (const warning of result.warnings) {
          toast.warning(warning.message)
        }
        reload('silent')
      }
    }
  }
}
