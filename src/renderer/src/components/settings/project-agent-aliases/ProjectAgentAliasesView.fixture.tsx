import React from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { FIXTURE_ALIASES_SNAPSHOT } from '../../project-agents/fixtures/project-agents-fixture-seed'
import { ProjectAgentsFixtureStage } from '../../project-agents/fixtures/ProjectAgentsFixtureStage'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { ProjectAgentAliasDialog } from './ProjectAgentAliasDialog'
import { ProjectAgentAliasesView, type ProjectAgentAliasesActions } from './ProjectAgentAliasesView'
import type { ProjectAgentAliasesLoad } from './use-project-agent-aliases'

const noop = (): void => {}
const ACTIONS: ProjectAgentAliasesActions = {
  onCreate: noop,
  onBind: noop,
  onUnbind: noop,
  onDelete: noop,
  onRetry: noop
}

function Pane({ load }: { load: ProjectAgentAliasesLoad }): React.JSX.Element {
  return (
    <div className="bg-background p-6 text-foreground">
      <ProjectAgentAliasesView load={load} busyAlias={null} actions={ACTIONS} />
    </div>
  )
}

const pt = {
  setup: () => pinFixtureLanguage('pt'),
  interact: (frame: HTMLElement) => waitForFixtureLanguage(frame, 'pt')
}

export const withAliases = defineFixture({
  width: 760,
  ...pt,
  render: () => <Pane load={{ status: 'ready', snapshot: FIXTURE_ALIASES_SNAPSHOT }} />
})

export const empty = defineFixture({
  width: 760,
  ...pt,
  render: () => (
    <Pane load={{ status: 'ready', snapshot: { ...FIXTURE_ALIASES_SNAPSHOT, aliases: [] } }} />
  )
})

export const loading = defineFixture({
  width: 760,
  ...pt,
  render: () => <Pane load={{ status: 'loading' }} />
})

/** Vincular um apelido: provedor, ambiente e só as contas desse par; nunca credencial. */
export const bindDialog = defineFixture({
  width: 760,
  ...pt,
  render: () => (
    <ProjectAgentsFixtureStage height={520}>
      <ProjectAgentAliasDialog
        request={{ mode: 'bind', alias: 'estudos' }}
        snapshot={FIXTURE_ALIASES_SNAPSHOT}
        onClose={noop}
        onSubmit={async () => {}}
      />
    </ProjectAgentsFixtureStage>
  )
})

export const createDialog = defineFixture({
  width: 760,
  ...pt,
  render: () => (
    <ProjectAgentsFixtureStage height={560}>
      <ProjectAgentAliasDialog
        request={{ mode: 'create' }}
        snapshot={FIXTURE_ALIASES_SNAPSHOT}
        onClose={noop}
        onSubmit={async () => {}}
      />
    </ProjectAgentsFixtureStage>
  )
})
