// ORCA-ORIGIN: as categorias da seção Bots (fork, 13/12/2026) viram as pastas nativas do Orca
// (v1.4.315). Cada categoria vira uma pasta com o mesmo nome e os mesmos bots; uma pasta que já tem
// esse nome, ou que veio de uma migração anterior (outra janela), recebe os bots em vez de duplicar.
// O vínculo da categoria a um projeto não tem par nas pastas: o filtro por projeto segue o
// `bot.projectId` de cada bot.
import {
  folderNameKey,
  moveToFolder,
  type BotFolder,
  type FolderLayout
} from '@/components/bots/bot-sidebar-folders'
import type { BotCategoriesState } from '../../../../shared/origin/bot-categories/bot-categories'

const folderIdFor = (categoryId: string): string => `origin-category-${categoryId}`

export function botCategoriesIntoFolders(
  layout: FolderLayout,
  state: BotCategoriesState
): FolderLayout {
  let next = layout
  for (const category of state.categories) {
    const id = folderIdFor(category.id)
    const existing = next.folders.find(
      (folder) => folder.id === id || folderNameKey(folder.name) === folderNameKey(category.name)
    )
    if (!existing) {
      const folder: BotFolder = {
        id,
        name: category.name,
        icon: 'Layers',
        folded: category.collapsed === true,
        keys: []
      }
      next = { ...next, folders: [...next.folders, folder] }
    }
    const keys = Object.entries(state.assignments)
      .filter(([, categoryId]) => categoryId === category.id)
      .map(([key]) => key)
    if (keys.length > 0) {
      next = moveToFolder(next, keys, { folder: existing?.id ?? id })
    }
  }
  return next
}
