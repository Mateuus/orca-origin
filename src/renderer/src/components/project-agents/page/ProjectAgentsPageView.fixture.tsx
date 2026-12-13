import React, { useState } from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { ProjectAgentsLoadState } from '../model/use-project-agents-data'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import {
  FIXTURE_ALIASES_SNAPSHOT,
  FIXTURE_EMPTY_SNAPSHOT,
  fixtureSnapshot
} from '../fixtures/project-agents-fixture-seed'
import { FIXTURE_SESSIONS } from '../fixtures/project-agents-fixture-runs'
import {
  ProjectAgentsPageView,
  type ProjectAgentsPageHandlers,
  type ProjectAgentsPageSection
} from './ProjectAgentsPageView'

// Só dados inventados: um projeto "loja" e contas de exemplo.
const noop = (): void => {}
const HANDLERS: ProjectAgentsPageHandlers = {
  onClose: noop,
  onRefresh: noop,
  onSelectProject: noop,
  onEdit: noop,
  onLaunch: noop,
  onOpenProfile: noop,
  onSetOrchestrator: noop,
  onDelete: noop,
  onCreateAgent: noop,
  onOpenAccounts: noop,
  onOpenInstructions: noop,
  onSetProjectState: noop,
  onSessionAction: noop
}
const PROJECTS = [
  { id: 'repo-loja', label: 'loja' },
  { id: 'repo-site', label: 'site-institucional' }
]

function Frame({
  load,
  section: initialSection = 'agents',
  height = 640
}: {
  load: ProjectAgentsLoadState
  section?: ProjectAgentsPageSection
  height?: number
}): React.JSX.Element {
  const [section, setSection] = useState(initialSection)
  return (
    <div className="flex bg-worktree-sidebar" style={{ height }}>
      <div className="w-10 shrink-0 border-r border-worktree-sidebar-border" />
      <ProjectAgentsPageView
        projects={PROJECTS}
        projectId="repo-loja"
        load={load}
        sessions={FIXTURE_SESSIONS}
        aliases={FIXTURE_ALIASES_SNAPSHOT}
        refreshing={false}
        writing={false}
        pendingSessionId={null}
        section={section}
        onSectionChange={setSection}
        handlers={HANDLERS}
      />
    </div>
  )
}

const pt = {
  setup: () => pinFixtureLanguage('pt'),
  interact: (frame: HTMLElement) => waitForFixtureLanguage(frame, 'pt')
}

export const withAgents = defineFixture({
  width: 1180,
  ...pt,
  render: () => <Frame load={{ status: 'ready', snapshot: fixtureSnapshot() }} />
})

export const narrow = defineFixture({
  width: 620,
  ...pt,
  render: () => <Frame load={{ status: 'ready', snapshot: fixtureSnapshot() }} />
})

export const emptyGuide = defineFixture({
  width: 1180,
  ...pt,
  render: () => <Frame load={{ status: 'ready', snapshot: FIXTURE_EMPTY_SNAPSHOT }} height={700} />
})

export const sessions = defineFixture({
  width: 1180,
  ...pt,
  render: () => (
    <Frame
      load={{ status: 'ready', snapshot: fixtureSnapshot() }}
      section="sessions"
      height={420}
    />
  )
})

export const setup = defineFixture({
  width: 1180,
  ...pt,
  render: () => (
    <Frame load={{ status: 'ready', snapshot: fixtureSnapshot() }} section="setup" height={860} />
  )
})

export const loading = defineFixture({
  width: 1180,
  ...pt,
  render: () => <Frame load={{ status: 'loading' }} height={420} />
})

export const error = defineFixture({
  width: 1180,
  ...pt,
  render: () => (
    <Frame
      load={{
        status: 'error',
        message: 'O runtime não respondeu em 15 s (projectAgents.snapshot).'
      }}
      height={420}
    />
  )
})

export const wslStopped = defineFixture({
  width: 1180,
  ...pt,
  render: () => (
    <Frame
      load={{
        status: 'ready',
        snapshot: fixtureSnapshot({
          availability: 'wsl-distro-stopped',
          projectEnvironment: 'wsl:Ubuntu',
          detectedEnvironment: 'wsl:Ubuntu'
        })
      }}
      height={420}
    />
  )
})

export const sshUnsupported = defineFixture({
  width: 1180,
  ...pt,
  render: () => <Frame load={{ status: 'unroutable' }} height={420} />
})

export const routingErrors = defineFixture({
  width: 1180,
  ...pt,
  render: () => (
    <Frame
      load={{
        status: 'ready',
        snapshot: fixtureSnapshot({
          routingErrors: [
            '.orca/agent-routing.json: "revisor-backend.fallback.maxAttempts" deve ser de 1 a 10.'
          ]
        })
      }}
      height={560}
    />
  )
})

/** Projeto no WSL: o host não fixa conta por sessão lá, e a faixa diz isso pelo ambiente. */
export const wslNoAccountPin = defineFixture({
  width: 1180,
  ...pt,
  render: () => (
    <Frame
      load={{
        status: 'ready',
        snapshot: fixtureSnapshot({
          projectEnvironment: 'wsl:Ubuntu',
          detectedEnvironment: 'wsl:Ubuntu',
          accountPerLaunch: false,
          accountPinRefusal: 'wsl'
        })
      }}
      height={560}
    />
  )
})
