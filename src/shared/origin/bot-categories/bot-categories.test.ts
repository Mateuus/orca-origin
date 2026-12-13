import { describe, expect, it } from 'vitest'
import {
  EMPTY_BOT_CATEGORIES,
  assignBotCategory,
  botCategoryRepo,
  deleteBotCategory,
  normalizeBotCategories,
  partitionBotCategoryEntries
} from './bot-categories'

describe('normalizeBotCategories', () => {
  it('descarta o malformado, ids repetidos e atribuições a categorias que não existem', () => {
    expect(
      normalizeBotCategories({
        categories: [
          { id: 'a', name: '  Infra   bots ', repoId: 'repo-1', collapsed: true },
          { id: 'a', name: 'Duplicada' },
          { id: 'b', name: '   ' },
          { name: 'Sem id' },
          'lixo',
          { id: 'c', name: 'Docs', repoId: 42, collapsed: 'sim' }
        ],
        assignments: { 'local/x': 'a', 'local/y': 'sumiu', 'local/z': 7, 'ssh-1/x': 'c' }
      })
    ).toEqual({
      categories: [
        { id: 'a', name: 'Infra bots', repoId: 'repo-1', collapsed: true },
        { id: 'c', name: 'Docs' }
      ],
      assignments: { 'local/x': 'a', 'ssh-1/x': 'c' }
    })
    expect(normalizeBotCategories(undefined)).toBe(EMPTY_BOT_CATEGORIES)
    expect(normalizeBotCategories({ categories: [], assignments: { 'local/x': 'a' } })).toBe(
      EMPTY_BOT_CATEGORIES
    )
  })
})

describe('categorias e bots', () => {
  const state = normalizeBotCategories({
    categories: [
      { id: 'a', name: 'A', repoId: 'repo-removido' },
      { id: 'b', name: 'B' }
    ],
    assignments: { 'local/1': 'b', 'local/3': 'a', 'remote/1': 'a' }
  })
  const entries = ['local/1', 'local/2', 'local/3', 'remote/1', 'local/4'].map((id) => ({ id }))

  it('separa por categoria mantendo a ordem de cada uma; o mesmo id em outro host é outro bot', () => {
    const { sections, uncategorized } = partitionBotCategoryEntries(entries, state)
    expect(
      sections.map((section) => [section.category.id, section.entries.map((e) => e.id)])
    ).toEqual([
      ['a', ['local/3', 'remote/1']],
      ['b', ['local/1']]
    ])
    expect(uncategorized.map((e) => e.id)).toEqual(['local/2', 'local/4'])
  })

  it('excluir a categoria devolve os bots dela para "Sem categoria" e mantém as outras', () => {
    const next = deleteBotCategory(state, 'a')
    expect(next.categories.map((c) => c.id)).toEqual(['b'])
    expect(next.assignments).toEqual({ 'local/1': 'b' })
    expect(deleteBotCategory(next, 'b')).toBe(EMPTY_BOT_CATEGORIES)
  })

  it('não atribui a categoria inexistente; null tira da categoria', () => {
    expect(assignBotCategory(state, 'local/2', 'nope')).toBe(state)
    expect(assignBotCategory(state, 'local/1', null).assignments).toEqual({
      'local/3': 'a',
      'remote/1': 'a'
    })
  })

  it('projeto removido: a categoria continua, só sem o vínculo', () => {
    expect(botCategoryRepo(state.categories[0]!, [{ id: 'repo-1' }])).toBeNull()
    expect(botCategoryRepo(state.categories[0]!, [{ id: 'repo-removido' }])).toEqual({
      id: 'repo-removido'
    })
  })
})
