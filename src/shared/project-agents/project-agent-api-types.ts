// Contrato entre o runtime (host do projeto) e o renderer. Documentado método a método em
// ./README.md; a UI trabalha só com estes tipos e com o cliente do renderer.
import type { ProjectAgentAccountPinRefusal } from './project-agent-account-pin'
import type { ProjectAgentAccountMode } from './project-agent-resolver'
import type { ProjectAgentFailureKind } from './project-agent-failure-signal'
import type {
  ProjectAgentAccount,
  ProjectAgentAlias,
  ProjectAgentEnvironment,
  ProjectAgentIssue,
  ProjectAgentProjectState,
  ProjectAgentRouting,
  ProjectAgentState,
  ProjectAgentSurface,
  ProjectAgentTarget
} from './project-agent-types'

export type ProjectAgentProfileInfo = {
  /** Relativo à raiz do projeto, com `/` (ex.: `.orca/agents/revisor.md`). */
  relativePath: string
  /** Caminho no formato do host do projeto, para abrir no editor. */
  absolutePath: string
  exists: boolean
  /** Hash do conteúdo lido; devolva-o em `expectedHash` ao salvar ou excluir. */
  hash: string | null
  error?: string
  name: string | null
  description: string | null
  /** `model:` do frontmatter (metadado do Claude Code), só referência. */
  modelHint: string | null
  fields: { key: string; value: string | null }[]
  bodyPreview: string
  bodyLength: number
}

export type ProjectAgentResolvedSummary = {
  summary: string
  accountId: string | null
  accountMode: ProjectAgentAccountMode
  environment: ProjectAgentEnvironment
}

export type ProjectAgentView = {
  id: string
  profile: ProjectAgentProfileInfo
  routing: ProjectAgentRouting
  /** false = roteamento derivado do perfil (ainda não salvo em agent-routing.json). */
  routingSaved: boolean
  isDefaultOrchestrator: boolean
  state: ProjectAgentState
  issues: ProjectAgentIssue[]
  warnings: ProjectAgentIssue[]
  resolved: ProjectAgentResolvedSummary | null
  /** A execução principal resolve em cada superfície (para o seletor "Abrir como"). */
  surfaces: Record<ProjectAgentSurface, { ok: boolean; problem?: string }>
  fallbackOrder: { summary: string; ok: boolean; problem?: string }[]
}

export type ProjectAgentInstructionFile = {
  path: string
  readBy: string[]
  exists: boolean
  hasManagedBlock: boolean
  hash: string | null
}

export type ProjectAgentGuideStepId =
  | 'accounts'
  | 'agents'
  | 'orchestrator'
  | 'aliases'
  | 'instructions'

export type ProjectAgentGuideStep = { id: ProjectAgentGuideStepId; done: boolean; detail: string }

export type ProjectAgentGuide = { complete: boolean; steps: ProjectAgentGuideStep[] }

/** `ok`, ou por que o host não lê os arquivos do projeto agora. */
export type ProjectAgentsAvailability = 'ok' | 'ssh-unsupported' | 'wsl-distro-stopped'

export type ProjectAgentsSnapshot = {
  repoId: string
  projectPath: string
  availability: ProjectAgentsAvailability
  hostEnvironment: ProjectAgentEnvironment
  /** Ambiente efetivo: o salvo em `projectState.defaultEnvironment` ou o detectado. */
  projectEnvironment: ProjectAgentEnvironment
  detectedEnvironment: ProjectAgentEnvironment
  projectState: ProjectAgentProjectState
  /** O host fixa a conta por lançamento (`accountId`) no ambiente do projeto? */
  accountPerLaunch: boolean
  /** Por que não fixa (null quando `accountPerLaunch`). */
  accountPinRefusal: ProjectAgentAccountPinRefusal | null
  hasAgentsDir: boolean
  routingExists: boolean
  routingHash: string | null
  routingErrors: string[]
  defaultOrchestrator: string | null
  agents: ProjectAgentView[]
  instructionFiles: ProjectAgentInstructionFile[]
  /** Contas gerenciadas do host em todos os ambientes (sem caminho nem credencial). */
  accounts: ProjectAgentAccount[]
  /** Apelidos citados pelo roteamento deste projeto. */
  aliasesUsed: string[]
  guide: ProjectAgentGuide
}

export type ProjectAgentProfileDocument = {
  agentId: string
  profile: ProjectAgentProfileInfo
  /** Texto completo do `.md`, exatamente como está no disco. */
  text: string
  /** Corpo (instruções) depois do frontmatter. */
  body: string
  routing: ProjectAgentRouting
  routingSaved: boolean
  routingHash: string | null
}

export type ProjectAgentWriteResult = { profileHash: string | null; routingHash: string | null }

export type ProjectAgentAliasesSnapshot = {
  hostEnvironment: ProjectAgentEnvironment
  /** Ambientes em que há contas gerenciadas, mais o do host. */
  environments: ProjectAgentEnvironment[]
  aliases: ProjectAgentAlias[]
  accounts: ProjectAgentAccount[]
}

export type ProjectAgentLaunchPreview = {
  ok: boolean
  brief: string
  summary: string | null
  accountMode: ProjectAgentAccountMode | null
  surface: ProjectAgentSurface
  issues: ProjectAgentIssue[]
  warnings: ProjectAgentIssue[]
  fallbackOrder: { summary: string; ok: boolean; problem?: string }[]
}

export type ProjectAgentLaunchResult =
  | {
      ok: true
      recordId: string
      outcome: { kind: 'structured' | 'terminal'; handle: string; sessionId: string | null }
      worktreeId: string
      summary: string
      accountMode: ProjectAgentAccountMode
      warnings: ProjectAgentIssue[]
    }
  | { ok: false; issues: ProjectAgentIssue[] }

export type ProjectAgentSessionStatus = 'running' | 'switching' | 'waiting' | 'paused' | 'ended'

export type ProjectAgentFallbackEvent = {
  at: number
  from: string
  to: string | null
  reason: string
  result: string
}

export type ProjectAgentSessionView = {
  recordId: string
  repoId: string
  agentId: string
  worktreeId: string
  surface: ProjectAgentSurface
  outcomeKind: 'structured' | 'terminal'
  /** Handle do terminal ou da sessão de chat devolvido pelo `agent.launch`. */
  handle: string
  /** Id da sessão de chat do Orca (só `structured`). */
  sessionId: string | null
  summary: string
  target: ProjectAgentTarget
  accountId: string | null
  accountMode: ProjectAgentAccountMode
  status: ProjectAgentSessionStatus
  detail: string | null
  /** Estado ao vivo do agente (hooks do Orca), quando visível neste host. */
  liveState: string | null
  lastFailure: ProjectAgentFailureKind | null
  launchedAt: number
  targetIndex: number
  attempts: number
  waitUntil: number | null
  history: ProjectAgentFallbackEvent[]
}

export type ProjectAgentInstructionChange = {
  path: string
  action: 'create' | 'update' | 'unchanged'
  summary: string
  /** Hash do arquivo quando a prévia foi gerada (null = não existia). */
  currentHash: string | null
  /** Conteúdo completo que será gravado. */
  preview: string
}

export type ProjectAgentsEvent =
  | { type: 'ready'; subscriptionId: string }
  | {
      type: 'changed'
      scope: 'project' | 'aliases' | 'sessions'
      /** null = muda para todos os projetos do host (ex.: apelidos, contas). */
      repoId: string | null
      reason: string
    }
  | { type: 'end' }
