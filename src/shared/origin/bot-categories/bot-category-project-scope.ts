// ORCA-ORIGIN: "Mostrar só os bots do projeto aberto". O projeto é o `Project` do Orca (o da seção
// Projetos), e um bot é dele quando o próprio bot está vinculado a ele (`bot.projectId`, o "Projeto
// vinculado" das configurações) ou quando a categoria do bot está vinculada a ele. Sem projeto aberto,
// ou sem nenhum bot nem categoria vinculados a ele, a lista é a completa: a seção nunca fica vazia
// sem motivo. Busca, notificações e avisos não passam por aqui.
import {
  partitionBotCategoryEntries,
  type BotCategoriesState,
  type BotCategorySection
} from './bot-categories'

export type BotScopeOpen = {
  /** O `Project` do workspace aberto. */
  projectId: string | null
  /** A linha do bot cuja casa está aberta (uma pasta, sem projeto). */
  botEntryKey: string | null
  /** O `bot.projectId` desse bot. */
  botProjectId: string | null
}

/** O projeto que a opção segue: o do workspace aberto. Aberta a casa de um bot, vale o projeto do
 *  próprio bot ou, sem ele, o da categoria dele, para a lista não mudar ao abrir um bot dela. */
export function botScopeProjectId(open: BotScopeOpen, state: BotCategoriesState): string | null {
  if (open.projectId) {
    return open.projectId
  }
  if (open.botProjectId) {
    return open.botProjectId
  }
  const categoryId = open.botEntryKey ? state.assignments[open.botEntryKey] : undefined
  return state.categories.find((category) => category.id === categoryId)?.projectId ?? null
}

export type BotProjectScopedPartition<E> = {
  sections: BotCategorySection<E>[]
  /** Null: "Sem categoria" fica oculta (nenhum bot dela é do projeto). */
  uncategorized: E[] | null
  /** Entradas que os outros filtros mostrariam e a opção esconde. */
  hiddenCount: number
}

/** Divide as entradas em categorias, aplicando a opção quando ela tem efeito. `entryProjectId` é o
 *  `bot.projectId` da entrada (null para grupos e bots sem vínculo). */
export function partitionBotEntriesForProject<E extends { id: string }>(
  entries: readonly E[],
  state: BotCategoriesState,
  projectId: string | null,
  entryProjectId: (entry: E) => string | null | undefined
): BotProjectScopedPartition<E> {
  const linked = new Set(
    projectId
      ? state.categories
          .filter((category) => category.projectId === projectId)
          .map((category) => category.id)
      : []
  )
  const visible = projectId
    ? entries.filter(
        (entry) =>
          entryProjectId(entry) === projectId || linked.has(state.assignments[entry.id] ?? '')
      )
    : []
  if (linked.size === 0 && visible.length === 0) {
    return { ...partitionBotCategoryEntries(entries, state), hiddenCount: 0 }
  }
  // Categorias vinculadas aparecem mesmo vazias; as outras, só com algum bot do projeto.
  const { sections, uncategorized } = partitionBotCategoryEntries(visible, state)
  return {
    sections: sections.filter(
      (section) => linked.has(section.category.id) || section.entries.length > 0
    ),
    uncategorized: uncategorized.length > 0 ? uncategorized : null,
    hiddenCount: entries.length - visible.length
  }
}
