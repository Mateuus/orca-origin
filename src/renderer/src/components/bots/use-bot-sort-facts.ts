// ORCA-ORIGIN: movido de SidebarBotsSection sem mudança de comportamento, para as categorias de bots
// caberem no limite de linhas daquele arquivo.
import { useMemo } from 'react'
import { botPreviewSignal } from '../../../../shared/bots/bot-collapsed-preview'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { getFolderWorkspaceHostIdentity } from '../../../../shared/folder-workspaces/folder-workspace-worktree'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import type { useBotPreviewFacts } from './BotCollapsedPreview'
import type { BotHomeWorkersEntry } from './use-bot-sidebar-arrangement'

/** Each bot's Agent Activity rank and the bots Hide sleeping hides. */
export function useBotSortFacts(
  savedFacts: ReturnType<typeof useBotPreviewFacts>,
  activeWorkspaceId: string | null,
  homeWorkersByHostIdentity: ReadonlyMap<string, BotHomeWorkersEntry>
) {
  const sortSignals = useMemo(
    () => new Map(savedFacts.map((fact) => [botSidebarEntryKey(fact.bot), fact.sortSignal])),
    [savedFacts]
  )
  // Hide sleeping bots keeps the open bot, as the projects' Hide sleeping keeps the open workspace.
  const asleepIds = useMemo(
    () =>
      new Set(
        savedFacts
          .filter(
            (fact) =>
              botPreviewSignal(fact) === null &&
              activeWorkspaceId !== folderWorkspaceKey(fact.home.id) &&
              !homeWorkersByHostIdentity
                .get(getFolderWorkspaceHostIdentity(fact.home))
                ?.workers.some((worker) => worker.id === activeWorkspaceId)
          )
          .map((fact) => botSidebarEntryKey(fact.bot))
      ),
    [savedFacts, activeWorkspaceId, homeWorkersByHostIdentity]
  )
  return { sortSignals, asleepIds }
}
