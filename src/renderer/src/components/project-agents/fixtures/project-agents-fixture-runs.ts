// Sessões, prévia, documento e instruções inventados para as fixtures (continuação do seed).
import type {
  ProjectAgentInstructionChange,
  ProjectAgentLaunchPreview,
  ProjectAgentProfileDocument,
  ProjectAgentSessionView
} from '../../../../../shared/project-agents/project-agent-api-types'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'
import {
  FIXTURE_AGENTS,
  FIXTURE_MINUTE,
  FIXTURE_NOW,
  fixtureTarget
} from './project-agents-fixture-seed'

function session(patch: Partial<ProjectAgentSessionView>): ProjectAgentSessionView {
  return {
    recordId: 'rec-1',
    repoId: 'repo-loja',
    agentId: 'revisor-backend',
    worktreeId: 'repo-loja::C:/projetos/loja',
    surface: 'terminal',
    outcomeKind: 'terminal',
    handle: 'term-1',
    sessionId: null,
    summary: 'trabalho · Claude · sonnet · Windows',
    target: fixtureTarget({ model: 'sonnet', accountAlias: 'trabalho', surface: 'terminal' }),
    accountId: 'acc-claude-work',
    accountMode: 'global-selection',
    status: 'running',
    detail: null,
    liveState: 'working',
    lastFailure: null,
    launchedAt: FIXTURE_NOW - 18 * FIXTURE_MINUTE,
    targetIndex: 0,
    attempts: 0,
    waitUntil: null,
    history: [],
    ...patch
  }
}

export const FIXTURE_SESSIONS: ProjectAgentSessionView[] = [
  session({}),
  session({
    recordId: 'rec-2',
    agentId: 'coordenador',
    surface: 'chat',
    outcomeKind: 'structured',
    summary: 'trabalho · Claude · opus · Windows',
    status: 'waiting',
    detail: 'Limite de uso da conta atingido.',
    lastFailure: 'usage-limit',
    launchedAt: FIXTURE_NOW - 95 * FIXTURE_MINUTE,
    attempts: 1,
    waitUntil: FIXTURE_NOW + 42 * FIXTURE_MINUTE
  }),
  session({
    recordId: 'rec-3',
    status: 'ended',
    liveState: null,
    launchedAt: FIXTURE_NOW - 26 * 60 * FIXTURE_MINUTE
  })
]

export const FIXTURE_DOCUMENT: ProjectAgentProfileDocument = {
  agentId: 'escritor-testes',
  profile: FIXTURE_AGENTS[2].profile,
  text: '',
  body: 'Você escreve testes de regressão para cada correção.\n\n- Um teste por bug.\n- Nomes que descrevem o comportamento.',
  routing: FIXTURE_AGENTS[2].routing,
  routingSaved: true,
  routingHash: 'routing-hash'
}

export const FIXTURE_PREVIEW: ProjectAgentLaunchPreview = {
  ok: true,
  brief:
    'Você é o Revisor de backend deste projeto.\nSiga o perfil em .orca/agents/revisor-backend.md.\n\nTarefa: revisar o PR de pagamentos.',
  summary: 'trabalho · Claude · sonnet · Windows',
  accountMode: 'global-selection',
  surface: 'terminal',
  issues: [],
  warnings: [],
  fallbackOrder: FIXTURE_AGENTS[1].fallbackOrder
}

export const FIXTURE_INSTRUCTION_CHANGES: ProjectAgentInstructionChange[] = [
  {
    path: 'CLAUDE.md',
    action: 'unchanged',
    summary: 'O bloco já está atualizado.',
    currentHash: 'h1',
    preview: ''
  },
  {
    path: 'AGENTS.md',
    action: 'update',
    summary: 'Adiciona o bloco origin-agents com 4 agentes no fim do arquivo.',
    currentHash: 'h2',
    preview:
      '# Projeto loja\n\n<!-- origin-agents:start -->\n## Agentes do projeto\n- Coordenador (orquestrador)\n- Revisor de backend\n- Escritor de testes\n- Pesquisador\n<!-- origin-agents:end -->\n'
  }
]

export function fixtureConflictError(): RuntimeRpcCallError {
  return new RuntimeRpcCallError({
    id: 'fixture',
    ok: false,
    error: { code: 'project_agent_conflict', message: 'O arquivo mudou desde a leitura.' }
  })
}
