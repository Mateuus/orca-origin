// ORCA-ORIGIN: categorias da seção Bots. Organização deste cliente, guardada no estado de UI do
// perfil (como a ordem e os filtros da seção), nunca no registro do bot. Cada bot entra por sua
// chave de linha (`host/id`), então o mesmo id em dois hosts são dois bots.

export const BOT_CATEGORIES_MAX = 50
export const BOT_CATEGORY_NAME_MAX = 80
/** Atribuições de bots que sumiram ficam para trás sem custo; o teto evita crescer sem fim. */
export const BOT_CATEGORY_ASSIGNMENTS_MAX = 2000
const MAX_ID_LENGTH = 128

export type BotCategory = {
  id: string
  name: string
  /** O `Project` a que a categoria se liga (o mesmo id de `bot.projectId` e da seção Projetos); o
   *  rótulo vira o nome e o ícone dele. */
  projectId?: string
  /** Legado: o vínculo antigo, por repo. `migrateBotCategoryRepos` o troca pelo projeto ao ler. */
  repoId?: string
  collapsed?: boolean
}

export type BotCategoriesState = {
  categories: BotCategory[]
  /** Chave da linha do bot (`host/id`) → id da categoria. Sem entrada: "Sem categoria". */
  assignments: Record<string, string>
}

export const EMPTY_BOT_CATEGORIES: BotCategoriesState = Object.freeze({
  categories: [],
  assignments: {}
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH

export function cleanBotCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, BOT_CATEGORY_NAME_MAX)
}

function readCategory(raw: unknown): BotCategory | null {
  if (!isRecord(raw)) {
    return null
  }
  const name = typeof raw.name === 'string' ? cleanBotCategoryName(raw.name) : ''
  if (!isId(raw.id) || !name) {
    return null
  }
  return {
    id: raw.id,
    name,
    ...(isId(raw.projectId) ? { projectId: raw.projectId } : {}),
    ...(isId(raw.repoId) && !isId(raw.projectId) ? { repoId: raw.repoId } : {}),
    ...(raw.collapsed === true ? { collapsed: true } : {})
  }
}

/** Lê o que o perfil guardou: descarta o malformado, ids repetidos e atribuições órfãs. */
export function normalizeBotCategories(raw: unknown): BotCategoriesState {
  if (!isRecord(raw)) {
    return EMPTY_BOT_CATEGORIES
  }
  const categories: BotCategory[] = []
  const ids = new Set<string>()
  for (const entry of Array.isArray(raw.categories) ? raw.categories : []) {
    const category = readCategory(entry)
    if (category && !ids.has(category.id) && categories.length < BOT_CATEGORIES_MAX) {
      ids.add(category.id)
      categories.push(category)
    }
  }
  const assignments: Record<string, string> = {}
  const source = isRecord(raw.assignments) ? Object.entries(raw.assignments) : []
  for (const [key, categoryId] of source.slice(-BOT_CATEGORY_ASSIGNMENTS_MAX)) {
    if (key && key.length <= 400 && isId(categoryId) && ids.has(categoryId)) {
      assignments[key] = categoryId
    }
  }
  return categories.length === 0 ? EMPTY_BOT_CATEGORIES : { categories, assignments }
}

export function createBotCategory(
  state: BotCategoriesState,
  category: { id: string; name: string; projectId?: string | null }
): BotCategoriesState {
  const name = cleanBotCategoryName(category.name)
  if (!name || state.categories.length >= BOT_CATEGORIES_MAX) {
    return state
  }
  const next: BotCategory = {
    id: category.id,
    name,
    ...(category.projectId ? { projectId: category.projectId } : {})
  }
  return { ...state, categories: [...state.categories, next] }
}

function patchCategory(
  state: BotCategoriesState,
  id: string,
  patch: (category: BotCategory) => BotCategory
): BotCategoriesState {
  let changed = false
  const categories = state.categories.map((category) => {
    if (category.id !== id) {
      return category
    }
    const next = patch(category)
    changed ||= next !== category
    return next
  })
  return changed ? { ...state, categories } : state
}

export function renameBotCategory(
  state: BotCategoriesState,
  id: string,
  name: string
): BotCategoriesState {
  const clean = cleanBotCategoryName(name)
  return clean
    ? patchCategory(state, id, (category) =>
        category.name === clean ? category : { ...category, name: clean }
      )
    : state
}

/** Null desfaz o vínculo; a categoria e os bots dela ficam. */
export function setBotCategoryProject(
  state: BotCategoriesState,
  id: string,
  projectId: string | null
): BotCategoriesState {
  return patchCategory(state, id, (category) => {
    if ((category.projectId ?? null) === projectId && category.repoId === undefined) {
      return category
    }
    const { projectId: _old, repoId: _legacy, ...rest } = category
    return projectId ? { ...rest, projectId } : rest
  })
}

/** Troca o vínculo legado por repo pelo projeto desse repo. O que ainda não resolve (projetos não
 *  carregados, repo que sumiu) fica como está e tenta de novo na próxima leitura. */
export function migrateBotCategoryRepos(
  state: BotCategoriesState,
  projectIdForRepo: (repoId: string) => string | null
): BotCategoriesState {
  let changed = false
  const categories = state.categories.map((category) => {
    const projectId = category.repoId ? projectIdForRepo(category.repoId) : null
    if (!projectId) {
      return category
    }
    changed = true
    const { repoId: _legacy, ...rest } = category
    return { ...rest, projectId }
  })
  return changed ? { ...state, categories } : state
}

export function setBotCategoryCollapsed(
  state: BotCategoriesState,
  id: string,
  collapsed: boolean
): BotCategoriesState {
  return patchCategory(state, id, (category) => {
    if ((category.collapsed === true) === collapsed) {
      return category
    }
    const { collapsed: _old, ...rest } = category
    return collapsed ? { ...rest, collapsed: true } : rest
  })
}

/** Os bots da categoria voltam para "Sem categoria". */
export function deleteBotCategory(state: BotCategoriesState, id: string): BotCategoriesState {
  if (!state.categories.some((category) => category.id === id)) {
    return state
  }
  const categories = state.categories.filter((category) => category.id !== id)
  if (categories.length === 0) {
    return EMPTY_BOT_CATEGORIES
  }
  const assignments = Object.fromEntries(
    Object.entries(state.assignments).filter(([, categoryId]) => categoryId !== id)
  )
  return { categories, assignments }
}

/** Null tira o bot de qualquer categoria. Reatribuir põe a chave no fim, a mais recente. */
export function assignBotCategory(
  state: BotCategoriesState,
  entryKey: string,
  categoryId: string | null
): BotCategoriesState {
  const current = state.assignments[entryKey] ?? null
  if (current === categoryId) {
    return state
  }
  if (categoryId !== null && !state.categories.some((category) => category.id === categoryId)) {
    return state
  }
  const { [entryKey]: _old, ...rest } = state.assignments
  return { ...state, assignments: categoryId === null ? rest : { ...rest, [entryKey]: categoryId } }
}

export type BotCategorySection<E> = { category: BotCategory; entries: E[] }

/** As linhas já ordenadas e filtradas, separadas por categoria sem mudar a ordem dentro de cada uma.
 *  Categorias vêm na ordem salva, mesmo vazias; o resto fica em `uncategorized`. */
export function partitionBotCategoryEntries<E extends { id: string }>(
  entries: readonly E[],
  state: BotCategoriesState
): { sections: BotCategorySection<E>[]; uncategorized: E[] } {
  const sections = state.categories.map((category): BotCategorySection<E> => ({
    category,
    entries: []
  }))
  const byId = new Map(sections.map((section) => [section.category.id, section]))
  const uncategorized: E[] = []
  for (const entry of entries) {
    const categoryId = state.assignments[entry.id]
    const section = categoryId === undefined ? undefined : byId.get(categoryId)
    if (section) {
      section.entries.push(entry)
    } else {
      uncategorized.push(entry)
    }
  }
  return { sections, uncategorized }
}

/** O projeto da categoria, se ainda existe; um projeto removido só tira o vínculo do rótulo. */
export function botCategoryProject<P extends { id: string }>(
  category: Pick<BotCategory, 'projectId'>,
  projects: readonly P[]
): P | null {
  return category.projectId
    ? (projects.find((project) => project.id === category.projectId) ?? null)
    : null
}
