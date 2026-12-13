// ORCA-ORIGIN: "Mostrar só os bots do projeto aberto". Com a opção ligada e um projeto aberto que tem
// categoria vinculada, a seção Bots mostra só essas categorias; as outras e "Sem categoria" ficam
// ocultas. Sem projeto aberto, ou sem categoria vinculada a ele, a lista é a completa: a seção nunca
// fica vazia sem motivo. Busca, notificações e avisos não passam por aqui.
import {
  partitionBotCategoryEntries,
  type BotCategoriesState,
  type BotCategorySection
} from './bot-categories'

/** O projeto que a opção segue: o do workspace aberto. Aberta a casa de um bot (pasta, sem projeto),
 *  vale o projeto da categoria desse bot, para a lista não mudar ao abrir um bot dela. */
export function botScopeProjectId(
  open: { repoId: string | null; botEntryKey: string | null },
  state: BotCategoriesState
): string | null {
  if (open.repoId) {
    return open.repoId
  }
  const categoryId = open.botEntryKey ? state.assignments[open.botEntryKey] : undefined
  return state.categories.find((category) => category.id === categoryId)?.repoId ?? null
}

export type BotProjectScopedPartition<E> = {
  sections: BotCategorySection<E>[]
  /** Null: "Sem categoria" fica oculta pela opção. */
  uncategorized: E[] | null
  /** Entradas que os outros filtros mostrariam e a opção esconde. */
  hiddenCount: number
}

/** Divide as entradas em categorias, aplicando a opção quando ela tem efeito. */
export function partitionBotEntriesForProject<E extends { id: string }>(
  entries: readonly E[],
  state: BotCategoriesState,
  projectId: string | null
): BotProjectScopedPartition<E> {
  const linked = projectId
    ? state.categories.filter((category) => category.repoId === projectId)
    : []
  if (linked.length === 0) {
    return { ...partitionBotCategoryEntries(entries, state), hiddenCount: 0 }
  }
  // As entradas de categorias não vinculadas caem em "Sem categoria" aqui, e tudo isso fica oculto.
  const { sections, uncategorized } = partitionBotCategoryEntries(entries, {
    ...state,
    categories: linked
  })
  return { sections, uncategorized: null, hiddenCount: uncategorized.length }
}
