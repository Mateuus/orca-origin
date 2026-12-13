import { describe, expect, it } from 'vitest'
import type { BotCategoriesState } from './bot-categories'
import { botScopeProjectId, partitionBotEntriesForProject } from './bot-category-project-scope'

const state: BotCategoriesState = {
  categories: [
    { id: 'front', name: 'Front', projectId: 'project-app' },
    { id: 'ops', name: 'Ops', projectId: 'project-infra' },
    { id: 'misc', name: 'Misc' }
  ],
  assignments: { 'local/ui': 'front', 'local/deploy': 'ops', 'local/notes': 'misc' }
}
type Entry = { id: string; projectId?: string }
const entries: Entry[] = [
  { id: 'local/ui' },
  { id: 'local/deploy' },
  // Vinculado ao projeto pelo próprio bot ("Projeto vinculado"), numa categoria de outro projeto.
  { id: 'local/notes', projectId: 'project-app' },
  { id: 'local/loose' },
  // Vinculado ao projeto pelo próprio bot, sem categoria.
  { id: 'ssh-1/ui', projectId: 'project-api' }
]
const projectOf = (entry: Entry): string | undefined => entry.projectId
const ids = (list: readonly { id: string }[] | null): string[] | null =>
  list ? list.map(({ id }) => id) : null
const sectionIds = (sections: { category: { id: string }; entries: { id: string }[] }[]) =>
  sections.map(({ category, entries: inside }) => [category.id, ids(inside)])

describe('partitionBotEntriesForProject', () => {
  it('projeto aberto: a categoria vinculada e o bot vinculado pelo bot.projectId aparecem', () => {
    const scoped = partitionBotEntriesForProject(entries, state, 'project-app', projectOf)
    expect(sectionIds(scoped.sections)).toEqual([
      ['front', ['local/ui']],
      // A categoria do bot vinculado aparece só com ele.
      ['misc', ['local/notes']]
    ])
    expect(scoped.uncategorized).toBeNull()
    expect(scoped.hiddenCount).toBe(3)
  })

  it('projeto sem categoria vinculada, mas com bot vinculado: só esse bot aparece', () => {
    const scoped = partitionBotEntriesForProject(entries, state, 'project-api', projectOf)
    expect(scoped.sections).toEqual([])
    expect(ids(scoped.uncategorized)).toEqual(['ssh-1/ui'])
    expect(scoped.hiddenCount).toBe(4)
  })

  it('projeto sem nenhum bot nem categoria vinculados: a lista é a completa', () => {
    const scoped = partitionBotEntriesForProject(entries, state, 'project-other', projectOf)
    expect(scoped.sections.map(({ category }) => category.id)).toEqual(['front', 'ops', 'misc'])
    expect(ids(scoped.uncategorized)).toEqual(['local/loose', 'ssh-1/ui'])
    expect(scoped.hiddenCount).toBe(0)
  })

  it('sem projeto aberto a lista é a completa', () => {
    const scoped = partitionBotEntriesForProject(entries, state, null, projectOf)
    expect(scoped.sections).toHaveLength(3)
    expect(ids(scoped.uncategorized)).toEqual(['local/loose', 'ssh-1/ui'])
    expect(scoped.hiddenCount).toBe(0)
  })
})

describe('botScopeProjectId', () => {
  const open = (
    projectId: string | null,
    botEntryKey: string | null,
    botProjectId: string | null = null
  ) => botScopeProjectId({ projectId, botEntryKey, botProjectId }, state)

  it('segue o projeto aberto; na casa de um bot, o projeto do bot e, sem ele, o da categoria', () => {
    expect(open('project-x', 'local/deploy')).toBe('project-x')
    expect(open(null, 'local/notes', 'project-app')).toBe('project-app')
    expect(open(null, 'local/deploy')).toBe('project-infra')
    expect(open(null, 'local/notes')).toBeNull()
    expect(open(null, 'local/loose')).toBeNull()
    expect(open(null, null)).toBeNull()
  })
})
