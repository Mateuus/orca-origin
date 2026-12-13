// Tipos de domínio dos agentes de projeto ("Project agents"). Só dados JSON: viajam pelo RPC do
// runtime até o renderer e não carregam segredo nenhum (contas aparecem só por id/apelido).

/** Provedores que um agente de projeto pode usar; ids iguais aos `TuiAgent` do Orca. */
export type ProjectAgentProvider = 'claude' | 'codex' | 'gemini'

export const PROJECT_AGENT_PROVIDERS: readonly ProjectAgentProvider[] = [
  'claude',
  'codex',
  'gemini'
]

/** Provedores cujas contas o Orca gerencia (claudeManagedAccounts / codexManagedAccounts). */
export type ProjectAgentAccountProvider = 'claude' | 'codex'

export const PROJECT_AGENT_ACCOUNT_PROVIDERS: readonly ProjectAgentAccountProvider[] = [
  'claude',
  'codex'
]

/**
 * Onde o agente roda: o host nativo (`windows`, `linux`, `macos`) ou uma distro WSL a partir de um
 * host Windows (`wsl:<distro>`). As contas e os vínculos de apelido são separados por ambiente.
 */
export type ProjectAgentEnvironment = 'windows' | 'linux' | 'macos' | `wsl:${string}`

export type ProjectAgentSurface = 'chat' | 'terminal'

export type ProjectAgentRole = 'orchestrator' | 'specialist'

/** Uma combinação de execução: a principal ou uma alternativa da fila de fallback. */
export type ProjectAgentTarget = {
  provider: ProjectAgentProvider
  /** Id de modelo do provedor; null = padrão do provedor. No orquestrador é só a semente do chat. */
  model: string | null
  effort: string | null
  /** Apelido global; resolvido para um `accountId` pelo vínculo do ambiente do projeto. */
  accountAlias: string | null
  /** null = ambiente do projeto (o arquivo versionado não precisa citar distro nenhuma). */
  environment: ProjectAgentEnvironment | null
  surface: ProjectAgentSurface
}

export type ProjectAgentFallbackPolicy = {
  enabled: boolean
  allowAccountChange: boolean
  allowModelChange: boolean
  allowProviderChange: boolean
  /** 1..10 trocas por execução. */
  maxAttempts: number
  /** `wait`: espera a principal voltar; `next`: segue a fila. */
  whenLimited: 'wait' | 'next'
  alternatives: ProjectAgentTarget[]
  /** Campos desconhecidos da política (ex.: os do plugin): preservados ao salvar. */
  extra?: Record<string, unknown>
}

/** Entrada de `.orca/agent-routing.json` para um agente. */
export type ProjectAgentRouting = {
  displayName: string | null
  /** Caminho relativo à raiz do projeto, sempre com `/`. */
  profile: string
  role: ProjectAgentRole
  primary: ProjectAgentTarget
  fallback: ProjectAgentFallbackPolicy
  /** Campos que esta versão não conhece: devolvidos intactos ao salvar. */
  extra?: Record<string, unknown>
}

export type ProjectAgentRoutingFile = {
  schemaVersion: 1
  defaultOrchestrator: string | null
  agents: Record<string, ProjectAgentRouting>
  extra?: Record<string, unknown>
}

/** Vínculos de um apelido: provedor -> ambiente -> accountId (contas gerenciadas do Orca). */
export type ProjectAgentAliasBindings = Partial<
  Record<ProjectAgentAccountProvider, Partial<Record<ProjectAgentEnvironment, string>>>
>

export type ProjectAgentAlias = {
  name: string
  bindings: ProjectAgentAliasBindings
  createdAt: number
}

/** Conta gerenciada pelo Orca vista pelos agentes de projeto (sem caminho nem credencial). */
export type ProjectAgentAccount = {
  id: string
  provider: ProjectAgentAccountProvider
  email: string
  displayName: string | null
  environment: ProjectAgentEnvironment
  /** É a conta selecionada globalmente nesse ambiente agora. */
  selected: boolean
  signedOut: boolean
}

export type ProjectAgentIssueCode =
  | 'incomplete'
  | 'account-not-found'
  | 'alias-unbound'
  | 'unsupported'
  | 'account-per-launch-unavailable'
  | 'profile-missing'
  | 'profile-unreadable'
  | 'routing-invalid'

export type ProjectAgentIssue = {
  code: ProjectAgentIssueCode
  message: string
  /** `primary` ou índice (0..) da alternativa de fallback. */
  target?: 'primary' | number
}

export type ProjectAgentState = 'valid' | ProjectAgentIssueCode

/** Estado local do projeto neste host (nunca versionado). */
export type ProjectAgentProjectState = {
  /** null = detectado pelo caminho do projeto. */
  defaultEnvironment: ProjectAgentEnvironment | null
  /** Chave geral do fallback automático deste projeto. */
  autoFallback: boolean
}

export const DEFAULT_PROJECT_AGENT_PROJECT_STATE: ProjectAgentProjectState = {
  defaultEnvironment: null,
  autoFallback: true
}
