// ORCA-ORIGIN: categorias da seção Bots (fork, 13/12/2026), aposentadas pelas pastas nativas do Orca
// (v1.4.315). Só a leitura do que o perfil guardou fica aqui, para a migração para as pastas
// (`bot-categories-to-folders.ts`). Cada bot entra por sua chave de linha (`host/id`).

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
