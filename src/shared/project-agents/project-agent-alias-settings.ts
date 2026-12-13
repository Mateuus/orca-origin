// Apelidos de conta: configuração do host (global para todos os projetos daquele host), separada
// por ambiente. Um vínculo guarda só o `accountId` de uma conta gerenciada que o Orca já tem;
// nenhuma credencial, caminho ou token é copiado.
import { isProjectAgentEnvironment } from './project-agent-environment'
import { isValidProjectAgentAliasName } from './project-agent-ids'
import {
  PROJECT_AGENT_ACCOUNT_PROVIDERS,
  type ProjectAgentAccountProvider,
  type ProjectAgentAlias,
  type ProjectAgentAliasBindings,
  type ProjectAgentEnvironment
} from './project-agent-types'

export type ProjectAgentAliasMap = Record<string, ProjectAgentAlias>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Lê o mapa salvo descartando o que não for um vínculo válido (nunca lança). */
export function parseProjectAgentAliasMap(value: unknown): ProjectAgentAliasMap {
  const out: ProjectAgentAliasMap = {}
  if (!isRecord(value)) {
    return out
  }
  for (const [name, raw] of Object.entries(value)) {
    if (!isValidProjectAgentAliasName(name) || !isRecord(raw)) {
      continue
    }
    const bindings: ProjectAgentAliasBindings = {}
    const rawBindings = isRecord(raw.bindings) ? raw.bindings : {}
    for (const provider of PROJECT_AGENT_ACCOUNT_PROVIDERS) {
      const byEnv = rawBindings[provider]
      if (!isRecord(byEnv)) {
        continue
      }
      for (const [environment, accountId] of Object.entries(byEnv)) {
        if (isProjectAgentEnvironment(environment) && typeof accountId === 'string' && accountId) {
          bindings[provider] = { ...bindings[provider], [environment]: accountId }
        }
      }
    }
    const createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : 0
    out[name] = { name, bindings, createdAt }
  }
  return out
}

export function createProjectAgentAlias(
  aliases: ProjectAgentAliasMap,
  name: string,
  now: number
): ProjectAgentAliasMap {
  if (!isValidProjectAgentAliasName(name)) {
    throw new Error(`Apelido inválido: "${name}". Use letras, números, ".", "_" ou "-".`)
  }
  if (aliases[name]) {
    throw new Error(`O apelido "${name}" já existe.`)
  }
  return { ...aliases, [name]: { name, bindings: {}, createdAt: now } }
}

export function deleteProjectAgentAlias(
  aliases: ProjectAgentAliasMap,
  name: string
): ProjectAgentAliasMap {
  const { [name]: _removed, ...rest } = aliases
  return rest
}

export function bindProjectAgentAlias(
  aliases: ProjectAgentAliasMap,
  input: {
    name: string
    provider: ProjectAgentAccountProvider
    environment: ProjectAgentEnvironment
    accountId: string
  },
  now: number
): ProjectAgentAliasMap {
  const base = aliases[input.name] ? aliases : createProjectAgentAlias(aliases, input.name, now)
  const alias = base[input.name]
  return {
    ...base,
    [input.name]: {
      ...alias,
      bindings: {
        ...alias.bindings,
        [input.provider]: {
          ...alias.bindings[input.provider],
          [input.environment]: input.accountId
        }
      }
    }
  }
}

export function unbindProjectAgentAlias(
  aliases: ProjectAgentAliasMap,
  input: {
    name: string
    provider: ProjectAgentAccountProvider
    environment: ProjectAgentEnvironment
  }
): ProjectAgentAliasMap {
  const alias = aliases[input.name]
  if (!alias?.bindings[input.provider]?.[input.environment]) {
    return aliases
  }
  const { [input.environment]: _removed, ...rest } = alias.bindings[input.provider] ?? {}
  const bindings: ProjectAgentAliasBindings = { ...alias.bindings, [input.provider]: rest }
  if (Object.keys(rest).length === 0) {
    delete bindings[input.provider]
  }
  return { ...aliases, [input.name]: { ...alias, bindings } }
}
