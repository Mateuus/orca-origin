import React from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { ProjectAgentProfileDocument } from '../../../../../shared/project-agents/project-agent-api-types'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { ProjectAgentsFixtureStage } from '../fixtures/ProjectAgentsFixtureStage'
import {
  fixtureButtonByText,
  settleFixture,
  typeIntoFixtureInput
} from '../fixtures/project-agents-fixture-dom'
import { FIXTURE_AGENTS, FIXTURE_ALIASES } from '../fixtures/project-agents-fixture-seed'
import { FIXTURE_DOCUMENT, fixtureConflictError } from '../fixtures/project-agents-fixture-runs'
import { ProjectAgentEditorSheet } from './ProjectAgentEditorSheet'
import type { ProjectAgentEditorApi, ProjectAgentEditorRequest } from './use-project-agent-editor'

const noop = (): void => {}
const ALIASES = FIXTURE_ALIASES.map((alias) => alias.name)
const WRITE = { profileHash: 'novo', routingHash: 'novo' }

const REVIEWER_DOCUMENT: ProjectAgentProfileDocument = {
  agentId: 'revisor-backend',
  profile: FIXTURE_AGENTS[1].profile,
  text: '',
  body: 'Você revisa mudanças de backend.\n\nFoque em perda de dados, migrações e tratamento de erros.',
  routing: FIXTURE_AGENTS[1].routing,
  routingSaved: true,
  routingHash: 'routing-hash'
}

function api(document: ProjectAgentProfileDocument, conflict = false): ProjectAgentEditorApi {
  return {
    load: async () => document,
    create: async () => WRITE,
    save: async () => {
      if (conflict) {
        throw fixtureConflictError()
      }
      return WRITE
    }
  }
}

function Stage({
  request,
  agentIndex,
  editorApi
}: {
  request: ProjectAgentEditorRequest
  agentIndex?: number
  editorApi: ProjectAgentEditorApi
}): React.JSX.Element {
  return (
    <ProjectAgentsFixtureStage height={860}>
      <ProjectAgentEditorSheet
        request={request}
        agent={agentIndex === undefined ? null : FIXTURE_AGENTS[agentIndex]}
        existingIds={FIXTURE_AGENTS.map((agent) => agent.id)}
        aliases={ALIASES}
        api={editorApi}
        onOpenProfile={noop}
        onClose={noop}
        onSaved={noop}
      />
    </ProjectAgentsFixtureStage>
  )
}

export const create = defineFixture({
  width: 1100,
  setup: () => pinFixtureLanguage('pt'),
  render: () => <Stage request={{ mode: 'create' }} editorApi={api(FIXTURE_DOCUMENT)} />,
  interact: (frame) => waitForFixtureLanguage(frame, 'pt')
})

/** Criar sem nome e com id já usado: os erros aparecem nos campos depois de "Criar agente". */
export const createValidation = defineFixture({
  width: 1100,
  setup: () => pinFixtureLanguage('pt'),
  render: () => <Stage request={{ mode: 'create' }} editorApi={api(FIXTURE_DOCUMENT)} />,
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    typeIntoFixtureInput(frame.querySelector<HTMLInputElement>('#project-agent-id'), 'coordenador')
    await settleFixture(50)
    fixtureButtonByText(frame, /Criar agente|Create agent/)?.click()
    await settleFixture()
  }
})

/** Edição com o problema do host no campo de conta (apelido sem vínculo). */
export const editWithIssue = defineFixture({
  width: 1100,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <Stage
      request={{ mode: 'edit', agentId: 'escritor-testes' }}
      agentIndex={2}
      editorApi={api(FIXTURE_DOCUMENT)}
    />
  ),
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    await settleFixture()
  }
})

/** Fallback ligado com duas alternativas, rolado até a fila. */
export const editFallback = defineFixture({
  width: 1100,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <Stage
      request={{ mode: 'edit', agentId: 'revisor-backend' }}
      agentIndex={1}
      editorApi={api(REVIEWER_DOCUMENT)}
    />
  ),
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    await settleFixture()
    // Rola só o corpo da gaveta: scrollIntoView moveria o palco inteiro.
    const anchor = frame.querySelector<HTMLElement>('#project-agent-fallback-enabled')
    const body = anchor?.closest<HTMLElement>('.overflow-y-auto')
    if (anchor && body) {
      body.scrollTop = anchor.getBoundingClientRect().top - body.getBoundingClientRect().top - 80
    }
    await settleFixture(100)
  }
})

/** Salvar depois de uma edição externa do `.md`: o host recusa e o editor oferece recarregar. */
export const conflict = defineFixture({
  width: 1100,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <Stage
      request={{ mode: 'edit', agentId: 'revisor-backend' }}
      agentIndex={1}
      editorApi={api(REVIEWER_DOCUMENT, true)}
    />
  ),
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    await settleFixture()
    fixtureButtonByText(frame, /^Salvar$|^Save$/)?.click()
    await settleFixture()
  }
})
