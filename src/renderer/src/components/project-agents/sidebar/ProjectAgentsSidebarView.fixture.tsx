import React from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { FIXTURE_EMPTY_SNAPSHOT, fixtureSnapshot } from '../fixtures/project-agents-fixture-seed'
import type { ProjectAgentsLoadState } from '../model/use-project-agents-data'
import { ProjectAgentsSidebarView } from './ProjectAgentsSidebarView'

const noop = (): void => {}

function Panel({ load }: { load: ProjectAgentsLoadState }): React.JSX.Element {
  return (
    <div className="flex h-[440px] w-[300px] border-l border-border">
      <ProjectAgentsSidebarView
        projectLabel="loja"
        load={load}
        onLaunch={noop}
        onRetry={noop}
        onOpenPage={noop}
      />
    </div>
  )
}

const pt = {
  setup: () => pinFixtureLanguage('pt'),
  interact: (frame: HTMLElement) => waitForFixtureLanguage(frame, 'pt')
}

export const withAgents = defineFixture({
  width: 300,
  ...pt,
  render: () => <Panel load={{ status: 'ready', snapshot: fixtureSnapshot() }} />
})

/** Com o mouse sobre uma linha: o botão de iniciar aparece, como nas linhas de Portas. */
export const hoverRow = defineFixture({
  width: 300,
  setup: pt.setup,
  render: () => <Panel load={{ status: 'ready', snapshot: fixtureSnapshot() }} />,
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    frame.querySelector<HTMLButtonElement>('li button')?.focus()
  }
})

export const empty = defineFixture({
  width: 300,
  ...pt,
  render: () => <Panel load={{ status: 'ready', snapshot: FIXTURE_EMPTY_SNAPSHOT }} />
})

export const loading = defineFixture({
  width: 300,
  ...pt,
  render: () => <Panel load={{ status: 'loading' }} />
})
