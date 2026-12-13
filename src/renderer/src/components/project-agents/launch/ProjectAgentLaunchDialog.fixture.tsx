import React from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { ProjectAgentLaunchPreview } from '../../../../../shared/project-agents/project-agent-api-types'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { ProjectAgentsFixtureStage } from '../fixtures/ProjectAgentsFixtureStage'
import { settleFixture } from '../fixtures/project-agents-fixture-dom'
import {
  FIXTURE_ACCOUNTS,
  FIXTURE_AGENTS,
  FIXTURE_ALIASES
} from '../fixtures/project-agents-fixture-seed'
import { FIXTURE_PREVIEW } from '../fixtures/project-agents-fixture-runs'
import { ProjectAgentLaunchDialog } from './ProjectAgentLaunchDialog'
import type { ProjectAgentLaunchApi } from './use-project-agent-launch-preview'

const noop = (): void => {}
const WORKTREES = [
  { id: 'wt-main', label: 'main (principal)' },
  { id: 'wt-pagamentos', label: 'corrige-pagamentos' }
]

function api(preview: ProjectAgentLaunchPreview): ProjectAgentLaunchApi {
  return {
    preview: async () => preview,
    launch: async () => ({ ok: false, issues: [] })
  }
}

function Stage({
  agentIndex,
  preview,
  alias
}: {
  agentIndex: number
  preview: ProjectAgentLaunchPreview
  /** Troca o apelido do agente do seed, para o caso recusado. */
  alias?: string
}): React.JSX.Element {
  const base = FIXTURE_AGENTS[agentIndex]
  const agent = alias
    ? {
        ...base,
        routing: { ...base.routing, primary: { ...base.routing.primary, accountAlias: alias } }
      }
    : base
  return (
    <ProjectAgentsFixtureStage height={820}>
      <ProjectAgentLaunchDialog
        agent={agent}
        accounts={FIXTURE_ACCOUNTS}
        aliases={FIXTURE_ALIASES}
        environment="windows"
        worktrees={WORKTREES}
        defaultWorktreeId="wt-pagamentos"
        api={api(preview)}
        onClose={noop}
        onLaunched={noop}
      />
    </ProjectAgentsFixtureStage>
  )
}

const ready = async (frame: HTMLElement): Promise<void> => {
  await waitForFixtureLanguage(frame, 'pt')
  await settleFixture(500)
}

/** Especialista no terminal: conta, modelo, worktree e a fila de fallback antes de iniciar. */
export const specialist = defineFixture({
  width: 900,
  setup: () => pinFixtureLanguage('pt'),
  render: () => <Stage agentIndex={1} preview={FIXTURE_PREVIEW} />,
  interact: ready
})

/** Orquestrador no chat: o modelo é só semente do seletor e a mensagem fica como rascunho. */
export const orchestrator = defineFixture({
  width: 900,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <Stage
      agentIndex={0}
      preview={{
        ...FIXTURE_PREVIEW,
        summary: 'trabalho · Claude · opus · Windows',
        surface: 'chat',
        fallbackOrder: [],
        brief: 'Você é o Coordenador deste projeto. Divida o trabalho e delegue aos especialistas.'
      }}
    />
  ),
  interact: ready
})

/** Conta do apelido diferente da selecionada, sem conta por sessão: o host recusa na prévia. */
export const blocked = defineFixture({
  width: 900,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <Stage
      agentIndex={1}
      alias="pessoal"
      preview={{
        ...FIXTURE_PREVIEW,
        ok: false,
        summary: 'pessoal · Claude · sonnet · Windows',
        accountMode: null,
        issues: [
          {
            code: 'account-per-launch-unavailable',
            message:
              'O apelido "pessoal" aponta para ana.pessoal@exemplo.dev, mas a conta selecionada é outra. Este Orca ainda não fixa conta por sessão.',
            target: 'primary'
          }
        ]
      }}
    />
  ),
  interact: ready
})
