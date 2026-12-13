// Dados inventados para as fixtures dos agentes de projeto: nenhum nome, e-mail ou caminho real.
import type {
  ProjectAgentAliasesSnapshot,
  ProjectAgentsSnapshot,
  ProjectAgentView
} from '../../../../../shared/project-agents/project-agent-api-types'
import type {
  ProjectAgentAccount,
  ProjectAgentAlias,
  ProjectAgentIssue,
  ProjectAgentRouting,
  ProjectAgentTarget
} from '../../../../../shared/project-agents/project-agent-types'

export const FIXTURE_NOW = Date.now()
export const FIXTURE_MINUTE = 60_000

export const FIXTURE_ACCOUNTS: ProjectAgentAccount[] = [
  {
    id: 'acc-claude-work',
    provider: 'claude',
    email: 'ana@exemplo.dev',
    displayName: 'Trabalho',
    environment: 'windows',
    selected: true,
    signedOut: false
  },
  {
    id: 'acc-claude-home',
    provider: 'claude',
    email: 'ana.pessoal@exemplo.dev',
    displayName: null,
    environment: 'windows',
    selected: false,
    signedOut: false
  },
  {
    id: 'acc-codex-work',
    provider: 'codex',
    email: 'ana@exemplo.dev',
    displayName: null,
    environment: 'windows',
    selected: true,
    signedOut: false
  },
  {
    id: 'acc-claude-wsl',
    provider: 'claude',
    email: 'ana@exemplo.dev',
    displayName: 'Trabalho (WSL)',
    environment: 'wsl:Ubuntu',
    selected: true,
    signedOut: false
  }
]

export const FIXTURE_ALIASES: ProjectAgentAlias[] = [
  {
    name: 'trabalho',
    bindings: {
      claude: { windows: 'acc-claude-work', 'wsl:Ubuntu': 'acc-claude-wsl' },
      codex: { windows: 'acc-codex-work' }
    },
    createdAt: FIXTURE_NOW - 30 * 24 * 60 * FIXTURE_MINUTE
  },
  {
    name: 'pessoal',
    bindings: { claude: { windows: 'acc-claude-home' } },
    createdAt: FIXTURE_NOW - 12 * 24 * 60 * FIXTURE_MINUTE
  },
  { name: 'estudos', bindings: {}, createdAt: FIXTURE_NOW - 2 * 24 * 60 * FIXTURE_MINUTE }
]

export const FIXTURE_ALIASES_SNAPSHOT: ProjectAgentAliasesSnapshot = {
  hostEnvironment: 'windows',
  environments: ['windows', 'wsl:Ubuntu'],
  aliases: FIXTURE_ALIASES,
  accounts: FIXTURE_ACCOUNTS
}

export function fixtureTarget(patch: Partial<ProjectAgentTarget>): ProjectAgentTarget {
  return {
    provider: 'claude',
    model: null,
    effort: null,
    accountAlias: null,
    environment: null,
    surface: 'chat',
    ...patch
  }
}

function routing(id: string, patch: Partial<ProjectAgentRouting>): ProjectAgentRouting {
  return {
    displayName: null,
    profile: `.orca/agents/${id}.md`,
    role: 'specialist',
    primary: fixtureTarget({}),
    fallback: {
      enabled: false,
      allowAccountChange: true,
      allowModelChange: false,
      allowProviderChange: false,
      maxAttempts: 3,
      whenLimited: 'next',
      alternatives: []
    },
    ...patch
  }
}

function agent(
  id: string,
  name: string,
  description: string,
  agentRouting: ProjectAgentRouting,
  extra: Partial<ProjectAgentView> = {}
): ProjectAgentView {
  return {
    id,
    profile: {
      relativePath: agentRouting.profile,
      absolutePath: `C:/projetos/loja/${agentRouting.profile}`,
      exists: true,
      hash: `hash-${id}`,
      name,
      description,
      modelHint: null,
      fields: [],
      bodyPreview: description,
      bodyLength: 640
    },
    routing: agentRouting,
    routingSaved: true,
    isDefaultOrchestrator: false,
    state: 'valid',
    issues: [],
    warnings: [],
    resolved: {
      summary: 'trabalho · Claude · Windows',
      accountId: 'acc-claude-work',
      accountMode: 'per-launch',
      environment: 'windows'
    },
    surfaces: { chat: { ok: true }, terminal: { ok: true } },
    fallbackOrder: [],
    ...extra
  }
}

const UNBOUND: ProjectAgentIssue = {
  code: 'alias-unbound',
  message: 'O apelido "estudos" não tem conta Codex em Windows.',
  target: 'primary'
}

export const FIXTURE_AGENTS: ProjectAgentView[] = [
  agent(
    'coordenador',
    'Coordenador',
    'Divide o trabalho e delega para os especialistas.',
    routing('coordenador', {
      role: 'orchestrator',
      primary: fixtureTarget({ model: 'opus', effort: 'high', accountAlias: 'trabalho' })
    }),
    { isDefaultOrchestrator: true }
  ),
  agent(
    'revisor-backend',
    'Revisor de backend',
    'Revisa mudanças de API, migrações e tratamento de erros.',
    routing('revisor-backend', {
      primary: fixtureTarget({ model: 'sonnet', accountAlias: 'trabalho', surface: 'terminal' }),
      fallback: {
        enabled: true,
        allowAccountChange: true,
        allowModelChange: true,
        allowProviderChange: false,
        maxAttempts: 3,
        whenLimited: 'next',
        alternatives: [
          fixtureTarget({ model: 'sonnet', accountAlias: 'pessoal', surface: 'terminal' }),
          fixtureTarget({ provider: 'codex', accountAlias: 'trabalho', surface: 'terminal' })
        ]
      }
    }),
    {
      resolved: {
        summary: 'trabalho · Claude · sonnet · Windows',
        accountId: 'acc-claude-work',
        accountMode: 'per-launch',
        environment: 'windows'
      },
      fallbackOrder: [
        { summary: 'pessoal · Claude · sonnet · Windows', ok: true },
        { summary: 'trabalho · Codex · Windows', ok: true }
      ]
    }
  ),
  agent(
    'escritor-testes',
    'Escritor de testes',
    'Escreve testes de regressão para cada correção.',
    routing('escritor-testes', {
      primary: fixtureTarget({ provider: 'codex', model: 'gpt-5-codex', accountAlias: 'estudos' })
    }),
    {
      state: 'alias-unbound',
      issues: [UNBOUND],
      resolved: null,
      surfaces: {
        chat: { ok: false, problem: UNBOUND.message },
        terminal: { ok: false, problem: UNBOUND.message }
      }
    }
  ),
  agent(
    'pesquisador',
    'Pesquisador',
    'Lê a documentação e resume opções antes de decidir.',
    routing('pesquisador', { primary: fixtureTarget({ provider: 'gemini', surface: 'terminal' }) }),
    {
      resolved: {
        summary: 'Gemini · Windows',
        accountId: null,
        accountMode: 'provider-default',
        environment: 'windows'
      }
    }
  )
]

export function fixtureSnapshot(patch: Partial<ProjectAgentsSnapshot> = {}): ProjectAgentsSnapshot {
  return {
    repoId: 'repo-loja',
    projectPath: 'C:/projetos/loja',
    availability: 'ok',
    hostEnvironment: 'windows',
    projectEnvironment: 'windows',
    detectedEnvironment: 'windows',
    projectState: { defaultEnvironment: null, autoFallback: true },
    // Windows local: o host fixa a conta do apelido nesta sessão.
    accountPerLaunch: true,
    accountPinRefusal: null,
    hasAgentsDir: true,
    routingExists: true,
    routingHash: 'routing-hash',
    routingErrors: [],
    defaultOrchestrator: 'coordenador',
    agents: FIXTURE_AGENTS,
    instructionFiles: [
      { path: 'CLAUDE.md', readBy: ['Claude'], exists: true, hasManagedBlock: true, hash: 'h1' },
      { path: 'AGENTS.md', readBy: ['Codex'], exists: true, hasManagedBlock: false, hash: 'h2' },
      { path: 'GEMINI.md', readBy: ['Gemini'], exists: false, hasManagedBlock: false, hash: null }
    ],
    accounts: FIXTURE_ACCOUNTS,
    aliasesUsed: ['trabalho', 'pessoal', 'estudos'],
    guide: {
      complete: false,
      steps: [
        { id: 'accounts', done: true, detail: '3 contas gerenciadas neste computador.' },
        { id: 'agents', done: true, detail: '4 perfis em .orca/agents/.' },
        { id: 'orchestrator', done: true, detail: 'Coordenador.' },
        { id: 'aliases', done: false, detail: 'O apelido "estudos" ainda não tem conta.' },
        { id: 'instructions', done: false, detail: 'AGENTS.md ainda não lista os agentes.' }
      ]
    },
    ...patch
  }
}

export const FIXTURE_EMPTY_SNAPSHOT = fixtureSnapshot({
  agents: [],
  defaultOrchestrator: null,
  hasAgentsDir: false,
  routingExists: false,
  routingHash: null,
  aliasesUsed: [],
  guide: {
    complete: false,
    steps: [
      { id: 'accounts', done: true, detail: '3 contas gerenciadas neste computador.' },
      { id: 'agents', done: false, detail: 'Nenhum perfil em .orca/agents/ ainda.' },
      { id: 'orchestrator', done: false, detail: 'Escolha depois de criar um agente.' },
      { id: 'aliases', done: true, detail: '2 apelidos com conta.' },
      { id: 'instructions', done: false, detail: 'Nenhum arquivo de instruções lista agentes.' }
    ]
  }
})
