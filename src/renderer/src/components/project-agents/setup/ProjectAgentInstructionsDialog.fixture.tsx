import { defineFixture } from '../../../component-fixtures/component-fixture'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { ProjectAgentsFixtureStage } from '../fixtures/ProjectAgentsFixtureStage'
import { fixtureButtonByText, settleFixture } from '../fixtures/project-agents-fixture-dom'
import { FIXTURE_INSTRUCTION_CHANGES } from '../fixtures/project-agents-fixture-runs'
import { ProjectAgentInstructionsDialog } from './ProjectAgentInstructionsDialog'

const noop = (): void => {}

/** Prévia das instruções com um arquivo a atualizar, aberto em "Ver o arquivo resultante". */
export const preview = defineFixture({
  width: 900,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <ProjectAgentsFixtureStage height={720}>
      <ProjectAgentInstructionsDialog
        open
        api={{ plan: async () => FIXTURE_INSTRUCTION_CHANGES, apply: async () => ['AGENTS.md'] }}
        onOpenChange={noop}
        onApplied={noop}
      />
    </ProjectAgentsFixtureStage>
  ),
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    await settleFixture(300)
    fixtureButtonByText(frame, /Ver o arquivo resultante|Show resulting file/)?.click()
    await settleFixture(300)
  }
})
