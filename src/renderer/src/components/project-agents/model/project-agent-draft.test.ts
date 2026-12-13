import { describe, expect, it } from 'vitest'
import type { ProjectAgentProfileDocument } from '../../../../../shared/project-agents/project-agent-api-types'
import { derivedProjectAgentRouting } from '../../../../../shared/project-agents/project-agent-routing'
import {
  draftFromProfileDocument,
  newProjectAgentDraft,
  projectAgentIdProblem,
  saveParamsFromDraft,
  slugifyProjectAgentId
} from './project-agent-draft'

function document(patch: Partial<ProjectAgentProfileDocument> = {}): ProjectAgentProfileDocument {
  return {
    agentId: 'revisor',
    profile: {
      relativePath: '.orca/agents/revisor.md',
      absolutePath: '/repo/.orca/agents/revisor.md',
      exists: true,
      hash: 'profile-hash',
      name: 'Revisor',
      description: 'Revisa',
      modelHint: null,
      fields: [],
      bodyPreview: '',
      bodyLength: 5
    },
    text: '',
    body: 'Corpo',
    routing: derivedProjectAgentRouting('revisor', null),
    routingSaved: true,
    routingHash: 'routing-hash',
    ...patch
  }
}

describe('slugifyProjectAgentId', () => {
  it('tira acentos e troca o resto por hífen', () => {
    expect(slugifyProjectAgentId('Revisor de Integração!')).toBe('revisor-de-integracao')
  })

  it('não começa nem termina com separador', () => {
    expect(slugifyProjectAgentId('  --Ágil--  ')).toBe('agil')
  })
})

describe('projectAgentIdProblem', () => {
  it('aponta id vazio, inválido e repetido só no create', () => {
    const draft = newProjectAgentDraft()
    expect(projectAgentIdProblem({ ...draft, agentId: '' }, [])).toBe('empty')
    expect(projectAgentIdProblem({ ...draft, agentId: '-x' }, [])).toBe('invalid')
    expect(projectAgentIdProblem({ ...draft, agentId: 'a' }, ['a'])).toBe('taken')
    expect(projectAgentIdProblem({ mode: 'edit', agentId: 'a' }, ['a'])).toBeNull()
  })
})

describe('saveParamsFromDraft', () => {
  it('não escreve nada quando nada mudou', () => {
    const doc = document()
    expect(saveParamsFromDraft('repo', draftFromProfileDocument(doc), doc)).toBeNull()
  })

  it('manda só os campos do perfil que mudaram, com o hash lido', () => {
    const doc = document()
    const draft = { ...draftFromProfileDocument(doc), body: 'Novo corpo' }
    expect(saveParamsFromDraft('repo', draft, doc)).toEqual({
      repo: 'repo',
      agentId: 'revisor',
      profile: { body: 'Novo corpo', expectedHash: 'profile-hash' }
    })
  })

  it('manda o roteamento com o hash dele e normaliza campos vazios para null', () => {
    const doc = document()
    const base = draftFromProfileDocument(doc)
    const draft = {
      ...base,
      routing: {
        ...base.routing,
        primary: { ...base.routing.primary, model: ' opus ', effort: '' }
      }
    }
    const params = saveParamsFromDraft('repo', draft, doc)
    expect(params?.profile).toBeUndefined()
    expect(params?.routing?.expectedHash).toBe('routing-hash')
    expect(params?.routing?.entry.primary).toMatchObject({ model: 'opus', effort: null })
  })
})
