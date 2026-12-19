// ORCA-ORIGIN: liga o "Mostrar só os bots do projeto aberto" à lista de bots do Orca e migra as
// categorias antigas do fork para as pastas nativas na primeira vez que a seção monta.
import { useEffect, useMemo } from 'react'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { saveFolders } from '@/components/bots/bot-folder-storage'
import type { Bot } from '../../../../shared/bot-types'
import { EMPTY_BOT_CATEGORIES } from '../../../../shared/origin/bot-categories/bot-categories'
import {
  botScopeProjectId,
  scopeBotEntriesToProject
} from '../../../../shared/origin/bot-categories/bot-category-project-scope'
import {
  folderWorkspaceKey,
  getActiveSidebarWorkspaceId
} from '../../../../shared/workspace/identity/workspace-scope'
import { botCategoriesIntoFolders } from './bot-categories-to-folders'
import { useActiveBotScopeProject } from './bot-category-projects'

type ScopedEntry = {
  id: string
  home: { id: string }
  /** Só nas linhas de bot; grupos não se vinculam a projeto. */
  bot?: Pick<Bot, 'projectId'>
}

const entryProjectId = (entry: ScopedEntry): string | null => entry.bot?.projectId ?? null

/** As entradas que a lista mostra com a opção ligada; desligada (ou `enabled` falso), todas. */
export function useBotProjectScopedEntries<E extends ScopedEntry>(
  entries: E[],
  enabled: boolean
): E[] {
  const scoped = useAppStoreKey('botsProjectScoped') && enabled
  const projectId = useActiveBotScopeProject()
  const openKey = useAppStoreFields(['activeWorkspaceKey', 'activeWorktreeId'], (s) =>
    getActiveSidebarWorkspaceId(s.activeWorkspaceKey, s.activeWorktreeId)
  )
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId', (id) => id ?? null)
  return useMemo(() => {
    if (!scoped) {
      return entries
    }
    const open = openKey
      ? entries.find(
          (entry) =>
            folderWorkspaceKey(entry.home.id) === openKey &&
            (hostId === null || entry.id.startsWith(`${hostId}/`))
        )
      : undefined
    const scopeProject = botScopeProjectId({
      projectId,
      botProjectId: open ? entryProjectId(open) : null
    })
    return scopeBotEntriesToProject(entries, scopeProject, entryProjectId)
  }, [entries, scoped, projectId, openKey, hostId])
}

/** Categorias salvas pelo fork viram pastas; depois disso o estado delas fica vazio. Idempotente:
 *  duas janelas migrando juntas caem na mesma pasta. */
export function useBotCategoriesFolderMigration(enabled: boolean): void {
  const state = useAppStoreKey('botCategories')
  const pending = enabled && state.categories.length > 0
  useEffect(() => {
    if (!pending) {
      return
    }
    let handled = false
    void saveFolders((layout) => {
      const next = botCategoriesIntoFolders(layout, state)
      handled = true
      return next
    }).then(() => {
      if (handled) {
        appStoreActions.updateBotCategories(() => EMPTY_BOT_CATEGORIES)
      }
    })
  }, [pending, state])
}
