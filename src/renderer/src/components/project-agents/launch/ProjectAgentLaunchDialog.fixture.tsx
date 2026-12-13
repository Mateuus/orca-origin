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
  alias,
  wsl = false
}: {
  agentIndex: number
  preview: ProjectAgentLaunchPreview
  /** Troca o apelido do agente do seed, para o caso recusado. */
  alias?: string
  /** Projeto no WSL (Ubuntu), onde o host não fixa conta por sessão. */
  wsl?: boolean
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
        accounts={wsl ? WSL_ACCOUNTS : FIXTURE_ACCOUNTS}
        aliases={wsl ? WSL_ALIASES : FIXTURE_ALIASES}
        environment={wsl ? 'wsl:Ubuntu' : 'windows'}
        worktrees={WORKTREES}
        defaultWorktreeId="wt-pagamentos"
        api={api(preview)}
        onClose={noop}
        onLaunched={noop}
      />
    </ProjectAgentsFixtureStage>
  )
}

// No WSL, "pessoal" aponta para uma conta que não é a selecionada lá.
const WSL_ACCOUNTS = [
  ...FIXTURE_ACCOUNTS,
  {
    id: 'acc-claude-wsl-home',
    provider: 'claude' as const,
    email: 'ana.pessoal@exemplo.dev',
    displayName: null,
    environment: 'wsl:Ubuntu' as const,
    selected: false,
    signedOut: false
  }
]
const WSL_ALIASES = FIXTURE_ALIASES.map((entry) =>
  entry.name === 'pessoal'
    ? { ...entry, bindings: { claude: { 'wsl:Ubuntu': 'acc-claude-wsl-home' } } }
    : entry
)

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

/** Projeto no WSL, apelido numa conta que não é a selecionada lá: o host recusa na prévia. */
export const blocked = defineFixture({
  width: 900,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <Stage
      agentIndex={1}
      alias="pessoal"
      wsl
      preview={{
        ...FIXTURE_PREVIEW,
        ok: false,
        summary: null,
        accountMode: null,
        fallbackOrder: [],
        issues: [
          {
            code: 'account-per-launch-unavailable',
            message:
              'No WSL (Ubuntu) o Orca não fixa conta por sessão: vale a conta selecionada lá. "pessoal" aponta para ana.pessoal@exemplo.dev, que não é a conta selecionada em WSL (Ubuntu).',
            target: 'primary'
          }
        ]
      }}
    />
  ),
  interact: ready
})

/** Projeto no WSL com o apelido na conta selecionada lá: lança pela seleção, sem pin. */
export const wslSelected = defineFixture({
  width: 900,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <Stage
      agentIndex={1}
      wsl
      preview={{
        ...FIXTURE_PREVIEW,
        summary: 'Trabalho (WSL) · Claude · sonnet · WSL (Ubuntu)',
        accountMode: 'global-selection',
        fallbackOrder: []
      }}
    />
  ),
  interact: ready
})
