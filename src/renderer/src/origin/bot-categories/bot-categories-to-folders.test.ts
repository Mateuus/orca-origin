import { describe, expect, it } from 'vitest'
import { botCategoriesIntoFolders } from './bot-categories-to-folders'

const state = {
  categories: [
    { id: 'front', name: 'Front', projectId: 'project-app', collapsed: true },
    { id: 'ops', name: 'Ops' }
  ],
  assignments: { 'local/ui': 'front', 'local/deploy': 'ops', 'wsl/api': 'front' }
}

describe('botCategoriesIntoFolders', () => {
  it('cada categoria vira uma pasta com os mesmos bots', () => {
    const layout = botCategoriesIntoFolders({ folders: [], loose: [] }, state)
    expect(layout.folders.map(({ name, folded, keys }) => ({ name, folded, keys }))).toEqual([
      { name: 'Front', folded: true, keys: ['local/ui', 'wsl/api'] },
      { name: 'Ops', folded: false, keys: ['local/deploy'] }
    ])
  })

  it('uma pasta com o mesmo nome recebe os bots e rodar de novo não duplica', () => {
    const own = { id: 'mine', name: 'ops', icon: 'Layers', folded: false, keys: ['local/x'] }
    const once = botCategoriesIntoFolders({ folders: [own], loose: [] }, state)
    const twice = botCategoriesIntoFolders(once, state)
    expect(twice.folders.map(({ id }) => id)).toEqual(['mine', 'origin-category-front'])
    expect(twice.folders[0].keys).toEqual(['local/x', 'local/deploy'])
  })
})
