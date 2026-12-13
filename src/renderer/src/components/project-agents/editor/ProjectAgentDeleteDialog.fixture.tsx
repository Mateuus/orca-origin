import React from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { ProjectAgentsFixtureStage } from '../fixtures/ProjectAgentsFixtureStage'
import { settleFixture, typeIntoFixtureInput } from '../fixtures/project-agents-fixture-dom'
import { FIXTURE_AGENTS } from '../fixtures/project-agents-fixture-seed'
import { fixtureConflictError } from '../fixtures/project-agents-fixture-runs'
import { projectAgentWriteFailure } from '../model/project-agent-errors'
import { ProjectAgentDeleteDialog } from './ProjectAgentDeleteDialog'

const noop = (): void => {}

function Stage({
  agentIndex,
  conflict = false
}: {
  agentIndex: number
  conflict?: boolean
}): React.JSX.Element {
  return (
    <ProjectAgentsFixtureStage height={460}>
      <ProjectAgentDeleteDialog
        agent={FIXTURE_AGENTS[agentIndex]}
        busy={false}
        failure={conflict ? projectAgentWriteFailure(fixtureConflictError()) : null}
        onCancel={noop}
        onConfirm={noop}
      />
    </ProjectAgentsFixtureStage>
  )
}

/** Recém-aberto: o botão destrutivo fica desligado até o nome bater. */
export const empty = defineFixture({
  width: 720,
  setup: () => pinFixtureLanguage('pt'),
  render: () => <Stage agentIndex={1} />,
  interact: (frame) => waitForFixtureLanguage(frame, 'pt')
})

/** Orquestrador padrão com o nome digitado: botão ligado e o aviso de que o projeto fica sem ele. */
export const typedOrchestrator = defineFixture({
  width: 720,
  setup: () => pinFixtureLanguage('pt'),
  render: () => <Stage agentIndex={0} />,
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    typeIntoFixtureInput(frame.querySelector('input'), 'Coordenador')
    await settleFixture()
  }
})

export const conflict = defineFixture({
  width: 720,
  setup: () => pinFixtureLanguage('pt'),
  render: () => <Stage agentIndex={1} conflict />,
  interact: (frame) => waitForFixtureLanguage(frame, 'pt')
})
