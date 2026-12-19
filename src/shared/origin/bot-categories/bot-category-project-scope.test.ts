import { describe, expect, it } from 'vitest'
import { botScopeProjectId, scopeBotEntriesToProject } from './bot-category-project-scope'

type Entry = { id: string; projectId?: string }
const entries: Entry[] = [
  { id: 'local/ui', projectId: 'project-app' },
  { id: 'local/deploy', projectId: 'project-infra' },
  { id: 'local/loose' },
  { id: 'ssh-1/api', projectId: 'project-app' }
]
const projectOf = (entry: Entry): string | undefined => entry.projectId
const ids = (list: readonly Entry[]): string[] => list.map(({ id }) => id)

describe('scopeBotEntriesToProject', () => {
  it('projeto aberto: só os bots vinculados a ele, de qualquer host', () => {
    expect(ids(scopeBotEntriesToProject(entries, 'project-app', projectOf))).toEqual([
      'local/ui',
      'ssh-1/api'
    ])
  })

  it('sem projeto aberto, ou sem bot dele, a lista é a completa', () => {
    expect(scopeBotEntriesToProject(entries, null, projectOf)).toBe(entries)
    expect(scopeBotEntriesToProject(entries, 'project-none', projectOf)).toBe(entries)
  })
})

describe('botScopeProjectId', () => {
  it('o projeto do workspace vale sobre o do bot aberto', () => {
    expect(botScopeProjectId({ projectId: 'project-app', botProjectId: 'project-infra' })).toBe(
      'project-app'
    )
    expect(botScopeProjectId({ projectId: null, botProjectId: 'project-infra' })).toBe(
      'project-infra'
    )
    expect(botScopeProjectId({ projectId: null, botProjectId: null })).toBeNull()
  })
})
