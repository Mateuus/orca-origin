import { describe, expect, it } from 'vitest'
import type { BotCategoriesState } from './bot-categories'
import { botScopeProjectId, partitionBotEntriesForProject } from './bot-category-project-scope'

const state: BotCategoriesState = {
  categories: [
    { id: 'front', name: 'Front', repoId: 'repo-app' },
    { id: 'ops', name: 'Ops', repoId: 'repo-infra' },
    { id: 'misc', name: 'Misc' }
  ],
  assignments: { 'local/ui': 'front', 'local/deploy': 'ops', 'local/notes': 'misc' }
}
const entries = ['local/ui', 'local/deploy', 'local/notes', 'local/loose', 'ssh-1/ui'].map(
  (id) => ({ id })
)
const ids = (list: readonly { id: string }[] | null): string[] | null =>
  list ? list.map(({ id }) => id) : null

describe('partitionBotEntriesForProject', () => {
  it('com projeto vinculado mostra só as categorias dele e conta o resto como oculto', () => {
    const scoped = partitionBotEntriesForProject(entries, state, 'repo-app')
    expect(
      scoped.sections.map(({ category, entries: inside }) => [category.id, ids(inside)])
    ).toEqual([['front', ['local/ui']]])
    expect(scoped.uncategorized).toBeNull()
    expect(scoped.hiddenCount).toBe(4)
  })

  it('com projeto sem categoria vinculada a lista é a completa', () => {
    const scoped = partitionBotEntriesForProject(entries, state, 'repo-other')
    expect(scoped.sections.map(({ category }) => category.id)).toEqual(['front', 'ops', 'misc'])
    expect(ids(scoped.uncategorized)).toEqual(['local/loose', 'ssh-1/ui'])
    expect(scoped.hiddenCount).toBe(0)
  })

  it('sem projeto aberto a lista é a completa', () => {
    const scoped = partitionBotEntriesForProject(entries, state, null)
    expect(scoped.sections).toHaveLength(3)
    expect(ids(scoped.uncategorized)).toEqual(['local/loose', 'ssh-1/ui'])
    expect(scoped.hiddenCount).toBe(0)
  })
})

describe('botScopeProjectId', () => {
  it('segue o projeto aberto e, na casa de um bot, o projeto da categoria dele', () => {
    expect(botScopeProjectId({ repoId: 'repo-x', botEntryKey: 'local/deploy' }, state)).toBe(
      'repo-x'
    )
    expect(botScopeProjectId({ repoId: null, botEntryKey: 'local/deploy' }, state)).toBe(
      'repo-infra'
    )
    expect(botScopeProjectId({ repoId: null, botEntryKey: 'local/notes' }, state)).toBeNull()
    expect(botScopeProjectId({ repoId: null, botEntryKey: 'local/loose' }, state)).toBeNull()
    expect(botScopeProjectId({ repoId: null, botEntryKey: null }, state)).toBeNull()
  })
})
