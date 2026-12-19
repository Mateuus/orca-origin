import { appStoreActions } from '@/store/actions'
import { useAppStoreKey, useAppStoreFields } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: as linhas da seção Bots com as categorias: cada categoria (cabeçalho + bots) primeiro,
// depois "Sem categoria". A ordem e os filtros já aplicados valem dentro de cada uma. Sem categorias,
// as linhas são as entradas de sempre, sem cabeçalho nenhum. Com "Mostrar só os bots do projeto aberto"
// em efeito, só os bots desse projeto aparecem (pelo vínculo do bot ou da categoria), e uma linha no
// fim diz quantos ficaram ocultos.
import { useEffect, useMemo } from 'react'
import {
  setBotCategoryCollapsed,
  type BotCategory
} from '../../../../shared/origin/bot-categories/bot-categories'
import {
  botScopeProjectId,
  partitionBotEntriesForProject
} from '../../../../shared/origin/bot-categories/bot-category-project-scope'
import {
  folderWorkspaceKey,
  getActiveSidebarWorkspaceId
} from '../../../../shared/workspace/identity/workspace-scope'
import {
  summarizeBotPreview,
  type BotPreviewFacts
} from '../../../../shared/bots/bot-collapsed-preview'
import { ROOT_PROJECT_GROUP_HEADER_BUCKET } from '@/components/sidebar/worktree-list/drag/project-group-header-drop'
import { botSidebarEntryKey } from '@/components/bots/bot-sidebar-entry-keys'
import type { Bot } from '../../../../shared/bot-types'
import { useActiveBotScopeProject, useBotCategoryRepoMigration } from './bot-category-projects'

export type BotCategoryHeaderRow = {
  kind: 'category'
  id: string
  /** Null: o cabeçalho "Sem categoria". */
  category: BotCategory | null
  count: number
  /** Bots trabalhando na categoria, dito quando ela está recolhida. */
  working: number
}

/** A linha do fim quando a opção por projeto esconde bots. */
export type BotProjectScopeNoteRow = { kind: 'category-hidden'; id: string; count: number }
export type BotCategoryListRow = BotCategoryHeaderRow | BotProjectScopeNoteRow

const UNCATEGORIZED_ROW_ID = 'bot-category:'
export const botCategoryRowId = (category: BotCategory | null): string =>
  `${UNCATEGORIZED_ROW_ID}${category?.id ?? ''}`

export function isBotCategoryRow<E extends { kind: string }>(
  row: E | BotCategoryListRow
): row is BotCategoryListRow {
  return row.kind === 'category' || row.kind === 'category-hidden'
}

type ScopedEntry = {
  id: string
  kind: string
  home: { id: string }
  /** Só nas linhas de bot; grupos não se vinculam a projeto. */
  bot?: Pick<Bot, 'projectId'>
}

const entryProjectId = (entry: ScopedEntry): string | null => entry.bot?.projectId ?? null

/** O projeto que filtra a lista, ou null quando a opção está desligada. */
function useBotScopeProjectId(entries: readonly ScopedEntry[]): string | null {
  const state = useAppStoreKey('botCategories')
  const scoped = useAppStoreKey('botsProjectScoped')
  const projectId = useActiveBotScopeProject()
  const openKey = useAppStoreFields(['activeWorkspaceKey', 'activeWorktreeId'], (s) =>
    getActiveSidebarWorkspaceId(s.activeWorkspaceKey, s.activeWorktreeId)
  )
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId', (hostId) => hostId ?? null)
  if (!scoped) {
    return null
  }
  const open = openKey
    ? entries.find(
        (entry) =>
          folderWorkspaceKey(entry.home.id) === openKey &&
          (hostId === null || entry.id.startsWith(`${hostId}/`))
      )
    : undefined
  return botScopeProjectId(
    { projectId, botEntryKey: open?.id ?? null, botProjectId: open ? entryProjectId(open) : null },
    state
  )
}

/** `rows`: o que a lista desenha. `shown`: as entradas visíveis, na ordem da tela (o arrastar mede
 *  essas). */
export function useBotCategoryRows<E extends ScopedEntry>(
  entries: readonly E[],
  factsById: ReadonlyMap<string, BotPreviewFacts>,
  enabled = true
): {
  rows: (E | BotCategoryListRow)[]
  shown: E[]
  hasCategories: boolean
} {
  const state = useAppStoreKey('botCategories')
  const projectId = useBotScopeProjectId(entries)
  useBotCategoryRepoMigration()
  return useMemo(() => {
    if (!enabled) {
      return { rows: [...entries], shown: [...entries], hasCategories: false }
    }
    const { sections, uncategorized, hiddenCount } = partitionBotEntriesForProject(
      entries,
      state,
      projectId,
      entryProjectId
    )
    const hiddenRow: BotCategoryListRow[] =
      hiddenCount > 0
        ? [{ kind: 'category-hidden', id: 'bot-category-hidden', count: hiddenCount }]
        : []
    if (state.categories.length === 0) {
      // Sem categorias, nenhum cabeçalho: a lista de sempre, só com o filtro por projeto se ligado.
      const shown = uncategorized ?? []
      return { rows: [...shown, ...hiddenRow], shown: [...shown], hasCategories: false }
    }
    const rows: (E | BotCategoryListRow)[] = []
    const shown: E[] = []
    const working = (list: readonly E[]): number =>
      summarizeBotPreview(list.flatMap((entry) => factsById.get(entry.id) ?? [])).working
    for (const { category, entries: inside } of sections) {
      rows.push({
        kind: 'category',
        id: botCategoryRowId(category),
        category,
        count: inside.length,
        working: category.collapsed ? working(inside) : 0
      })
      if (!category.collapsed) {
        rows.push(...inside)
        shown.push(...inside)
      }
    }
    if (uncategorized) {
      rows.push({
        kind: 'category',
        id: botCategoryRowId(null),
        category: null,
        count: uncategorized.length,
        working: 0
      })
      rows.push(...uncategorized)
      shown.push(...uncategorized)
    }
    rows.push(...hiddenRow)
    return { rows, shown, hasCategories: true }
  }, [entries, state, factsById, projectId, enabled])
}

/** Uma linha que precisa aparecer (revelar, renomear, prévia do teclado) dentro de uma categoria
 *  recolhida abre a categoria, como revelar abre um projeto. */
export function useOpenBotCategoryFor(
  renameKey: string | null,
  reveal: { target: { entryKey?: string } } | null,
  preview: { botEntryKey?: string } | null | undefined
): void {
  const state = useAppStoreKey('botCategories')
  const update = appStoreActions.updateBotCategories
  const key = [renameKey, reveal?.target.entryKey, preview?.botEntryKey].find(
    (candidate) => candidate && state.assignments[candidate]
  )
  useEffect(() => {
    const categoryId = key ? state.assignments[key] : undefined
    if (categoryId && state.categories.some((c) => c.id === categoryId && c.collapsed)) {
      update((current) => setBotCategoryCollapsed(current, categoryId, false))
    }
  }, [key, state, update])
}

/** O que a seção Bots lê das categorias: as linhas, a posição de cada bot visível (o índice que o
 *  arrastar mede) e o balde único do arrastar, na ordem da tela. */
export function useBotCategorySection<E extends ScopedEntry>(
  entries: readonly E[],
  facts: readonly (BotPreviewFacts & { bot: Pick<Bot, 'hostId' | 'id'> })[],
  enabled = true
) {
  const factsById = useMemo(
    () => new Map(facts.map((fact) => [botSidebarEntryKey(fact.bot), fact])),
    [facts]
  )
  const layout = useBotCategoryRows(entries, factsById, enabled)
  return useMemo(
    () => ({
      ...layout,
      shownIndex: new Map(layout.shown.map(({ id }, index) => [id, index])),
      botIdsByBucket: new Map([
        [ROOT_PROJECT_GROUP_HEADER_BUCKET, layout.shown.map(({ id }) => id)]
      ])
    }),
    [layout]
  )
}
