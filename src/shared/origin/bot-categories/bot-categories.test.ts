import { describe, expect, it } from 'vitest'
import { EMPTY_BOT_CATEGORIES, normalizeBotCategories } from './bot-categories'

describe('normalizeBotCategories', () => {
  it('descarta o malformado, ids repetidos e atribuições a categorias que não existem', () => {
    expect(
      normalizeBotCategories({
        categories: [
          { id: 'a', name: '  Infra   bots ', projectId: 'project-1', collapsed: true },
          { id: 'a', name: 'Duplicada' },
          { id: 'b', name: '   ' },
          { name: 'Sem id' },
          'lixo',
          { id: 'c', name: 'Docs', projectId: 42, collapsed: 'sim' },
          // Legado: vínculo por repo, lido como está até a migração.
          { id: 'd', name: 'Legado', repoId: 'repo-1' }
        ],
        assignments: { 'local/x': 'a', 'local/y': 'sumiu', 'local/z': 7, 'ssh-1/x': 'c' }
      })
    ).toEqual({
      categories: [
        { id: 'a', name: 'Infra bots', projectId: 'project-1', collapsed: true },
        { id: 'c', name: 'Docs' },
        { id: 'd', name: 'Legado', repoId: 'repo-1' }
      ],
      assignments: { 'local/x': 'a', 'ssh-1/x': 'c' }
    })
    expect(normalizeBotCategories(undefined)).toBe(EMPTY_BOT_CATEGORIES)
    expect(normalizeBotCategories({ categories: [], assignments: { 'local/x': 'a' } })).toBe(
      EMPTY_BOT_CATEGORIES
    )
  })
})
