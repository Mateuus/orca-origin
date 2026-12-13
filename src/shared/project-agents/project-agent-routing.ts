// Leitura, normalização e escrita de `.orca/agent-routing.json` (formato do plugin, schema 1).
// Sem segredo, sem id de conta, sem caminho de máquina; campos desconhecidos são preservados e a
// escrita é estável (mesma entrada -> mesmos bytes).
import { isProjectAgentEnvironment } from './project-agent-environment'
import { projectAgentProfilePath } from './project-agent-ids'
import {
  PROJECT_AGENT_PROVIDERS,
  type ProjectAgentFallbackPolicy,
  type ProjectAgentProvider,
  type ProjectAgentRouting,
  type ProjectAgentRoutingFile,
  type ProjectAgentTarget
} from './project-agent-types'

export const PROJECT_AGENT_ROUTING_SCHEMA_VERSION = 1

export function defaultProjectAgentFallback(): ProjectAgentFallbackPolicy {
  return {
    enabled: false,
    allowAccountChange: true,
    allowModelChange: false,
    allowProviderChange: false,
    maxAttempts: 3,
    whenLimited: 'next',
    alternatives: []
  }
}

export function defaultProjectAgentTarget(): ProjectAgentTarget {
  return {
    provider: 'claude',
    model: null,
    effort: null,
    accountAlias: null,
    environment: null,
    surface: 'chat'
  }
}

export function emptyProjectAgentRouting(): ProjectAgentRoutingFile {
  return { schemaVersion: 1, defaultOrchestrator: null, agents: {} }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null

function isProvider(value: unknown): value is ProjectAgentProvider {
  return PROJECT_AGENT_PROVIDERS.some((provider) => provider === value)
}

function parseTarget(value: unknown, errors: string[], where: string): ProjectAgentTarget {
  const base = defaultProjectAgentTarget()
  if (!isRecord(value)) {
    errors.push(`${where}: configuração de execução ausente.`)
    return base
  }
  const provider = text(value.provider)
  if (provider && !isProvider(provider)) {
    errors.push(`${where}: provedor desconhecido "${provider}".`)
  }
  const environment = value.environment ?? null
  if (environment !== null && !isProjectAgentEnvironment(environment)) {
    errors.push(`${where}: ambiente inválido "${String(environment)}".`)
  }
  return {
    provider: isProvider(provider) ? provider : base.provider,
    model: text(value.model),
    effort: text(value.effort),
    accountAlias: text(value.accountAlias),
    environment: isProjectAgentEnvironment(environment) ? environment : null,
    surface: value.surface === 'terminal' ? 'terminal' : 'chat'
  }
}

function parseFallback(
  value: unknown,
  errors: string[],
  where: string
): ProjectAgentFallbackPolicy {
  const base = defaultProjectAgentFallback()
  if (!isRecord(value)) {
    return base
  }
  const flag = (key: keyof ProjectAgentFallbackPolicy, fallback: boolean): boolean => {
    const raw = value[key]
    return typeof raw === 'boolean' ? raw : fallback
  }
  const max = Number.isInteger(value.maxAttempts) ? Number(value.maxAttempts) : base.maxAttempts
  const extra = extraOf(value, KNOWN_FALLBACK_KEYS)
  return {
    enabled: flag('enabled', base.enabled),
    allowAccountChange: flag('allowAccountChange', base.allowAccountChange),
    allowModelChange: flag('allowModelChange', base.allowModelChange),
    allowProviderChange: flag('allowProviderChange', base.allowProviderChange),
    maxAttempts: Math.min(10, Math.max(1, max)),
    whenLimited: value.whenLimited === 'wait' ? 'wait' : 'next',
    alternatives: Array.isArray(value.alternatives)
      ? value.alternatives.map((alt, index) =>
          parseTarget(alt, errors, `${where}.fallback[${index + 1}]`)
        )
      : [],
    ...(extra ? { extra } : {})
  }
}

const KNOWN_FALLBACK_KEYS = new Set([
  'enabled',
  'allowAccountChange',
  'allowModelChange',
  'allowProviderChange',
  'maxAttempts',
  'whenLimited',
  'alternatives'
])
const KNOWN_AGENT_KEYS = new Set(['displayName', 'profile', 'role', 'primary', 'fallback'])
const KNOWN_ROOT_KEYS = new Set(['schemaVersion', 'defaultOrchestrator', 'agents'])

function extraOf(
  value: Record<string, unknown>,
  known: Set<string>
): Record<string, unknown> | undefined {
  const extra = Object.fromEntries(Object.entries(value).filter(([key]) => !known.has(key)))
  return Object.keys(extra).length > 0 ? extra : undefined
}

export type ParsedProjectAgentRouting = { routing: ProjectAgentRoutingFile; errors: string[] }

export function parseProjectAgentRouting(raw: string | null): ParsedProjectAgentRouting {
  if (raw === null) {
    return { routing: emptyProjectAgentRouting(), errors: [] }
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      routing: emptyProjectAgentRouting(),
      errors: [`agent-routing.json inválido: ${message}`]
    }
  }
  if (!isRecord(data)) {
    return {
      routing: emptyProjectAgentRouting(),
      errors: ['agent-routing.json precisa ser um objeto.']
    }
  }
  const errors: string[] = []
  if (data.schemaVersion !== PROJECT_AGENT_ROUTING_SCHEMA_VERSION) {
    errors.push(`schemaVersion ${String(data.schemaVersion)} não suportada (esperado 1).`)
  }
  const agents: Record<string, ProjectAgentRouting> = {}
  for (const [id, value] of Object.entries(isRecord(data.agents) ? data.agents : {})) {
    if (!isRecord(value)) {
      errors.push(`${id}: entrada inválida.`)
      continue
    }
    const extra = extraOf(value, KNOWN_AGENT_KEYS)
    agents[id] = {
      displayName: text(value.displayName),
      profile: text(value.profile) ?? projectAgentProfilePath(id),
      role: value.role === 'orchestrator' ? 'orchestrator' : 'specialist',
      primary: parseTarget(value.primary, errors, id),
      fallback: parseFallback(value.fallback, errors, id),
      ...(extra ? { extra } : {})
    }
  }
  const defaultOrchestrator = text(data.defaultOrchestrator)
  if (defaultOrchestrator && !agents[defaultOrchestrator]) {
    errors.push(`defaultOrchestrator "${defaultOrchestrator}" não existe em agents.`)
  }
  const extra = extraOf(data, KNOWN_ROOT_KEYS)
  return {
    routing: { schemaVersion: 1, defaultOrchestrator, agents, ...(extra ? { extra } : {}) },
    errors
  }
}

function targetJson(target: ProjectAgentTarget): Record<string, unknown> {
  return {
    provider: target.provider,
    model: target.model,
    effort: target.effort,
    accountAlias: target.accountAlias,
    environment: target.environment,
    surface: target.surface
  }
}

/** Serialização estável com quebra de linha final; `extra` volta no mesmo nível. */
export function serializeProjectAgentRouting(routing: ProjectAgentRoutingFile): string {
  const agents: Record<string, unknown> = {}
  for (const id of Object.keys(routing.agents).sort((a, b) => a.localeCompare(b))) {
    const agent = routing.agents[id]
    const { fallback } = agent
    agents[id] = {
      displayName: agent.displayName,
      profile: agent.profile,
      role: agent.role,
      primary: targetJson(agent.primary),
      fallback: {
        enabled: fallback.enabled,
        allowAccountChange: fallback.allowAccountChange,
        allowModelChange: fallback.allowModelChange,
        allowProviderChange: fallback.allowProviderChange,
        maxAttempts: fallback.maxAttempts,
        whenLimited: fallback.whenLimited,
        alternatives: fallback.alternatives.map(targetJson),
        ...fallback.extra
      },
      ...agent.extra
    }
  }
  const out = {
    schemaVersion: PROJECT_AGENT_ROUTING_SCHEMA_VERSION,
    defaultOrchestrator: routing.defaultOrchestrator,
    agents,
    ...routing.extra
  }
  return `${JSON.stringify(out, null, 2)}\n`
}

/** Roteamento derivado do perfil quando nada foi salvo: Claude, Chat, modelo do frontmatter. */
export function derivedProjectAgentRouting(
  agentId: string,
  modelHint: string | null
): ProjectAgentRouting {
  const hint = modelHint?.trim()
  const model = hint && !['inherit', 'default'].includes(hint.toLowerCase()) ? hint : null
  return {
    displayName: null,
    profile: projectAgentProfilePath(agentId),
    // Sem escolha explícita nada é orquestrador: o nome do arquivo não decide o papel.
    role: 'specialist',
    primary: { ...defaultProjectAgentTarget(), model },
    fallback: defaultProjectAgentFallback()
  }
}
