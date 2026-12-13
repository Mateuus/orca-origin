// Decisão de fallback, sem efeito colateral. Só alternativas que o usuário habilitou entram na
// fila; limites compartilhados e duplicadas são descartados e a fila só anda para frente.
import {
  failureAllowsProjectAgentFallback,
  type ProjectAgentFailureKind,
  type ProjectAgentFailureSignal
} from './project-agent-failure-signal'
import { aliasAccountId } from './project-agent-resolver'
import type {
  ProjectAgentAlias,
  ProjectAgentEnvironment,
  ProjectAgentFallbackPolicy,
  ProjectAgentTarget
} from './project-agent-types'

/** Indisponibilidade registrada: da conta inteira ou só de um modelo da conta. */
export type ProjectAgentCooldown = {
  key: string
  scope: 'account' | 'model'
  kind: ProjectAgentFailureKind
  until: number
  /** O provedor não informou o reset: `until` é só a próxima checagem. */
  estimated: boolean
  at: number
}

export type ProjectAgentFallbackKeys = {
  aliases: Readonly<Record<string, ProjectAgentAlias>>
  projectEnvironment: ProjectAgentEnvironment
}

/** Identidade da conta real (provedor + ambiente + conta resolvida pelo apelido). */
export function projectAgentAccountKey(
  target: ProjectAgentTarget,
  keys: ProjectAgentFallbackKeys
): string {
  const environment = target.environment ?? keys.projectEnvironment
  const id = aliasAccountId(keys.aliases, target.accountAlias, target.provider, environment)
  return `${target.provider}|${environment}|${id ?? `alias:${target.accountAlias ?? 'default'}`}`
}

export function projectAgentModelKey(
  target: ProjectAgentTarget,
  keys: ProjectAgentFallbackKeys
): string {
  return `${projectAgentAccountKey(target, keys)}|${target.model ?? 'default'}`
}

/** Reavaliação quando o provedor não diz o horário de reset. */
const UNKNOWN_RESET_RECHECK_MS = 60 * 60 * 1000

export function projectAgentCooldownFor(
  target: ProjectAgentTarget,
  keys: ProjectAgentFallbackKeys,
  signal: ProjectAgentFailureSignal,
  now: number
): ProjectAgentCooldown {
  const scope = signal.kind === 'model-limit' ? 'model' : 'account'
  const known = signal.resetsAt !== null && signal.resetsAt > now
  return {
    key:
      scope === 'model' ? projectAgentModelKey(target, keys) : projectAgentAccountKey(target, keys),
    scope,
    kind: signal.kind,
    until: known && signal.resetsAt !== null ? signal.resetsAt : now + UNKNOWN_RESET_RECHECK_MS,
    estimated: !known,
    at: now
  }
}

export function activeProjectAgentCooldown(
  target: ProjectAgentTarget,
  keys: ProjectAgentFallbackKeys,
  cooldowns: readonly ProjectAgentCooldown[],
  now: number
): ProjectAgentCooldown | null {
  const account = projectAgentAccountKey(target, keys)
  const model = projectAgentModelKey(target, keys)
  return (
    cooldowns.find(
      (cooldown) => cooldown.until > now && (cooldown.key === account || cooldown.key === model)
    ) ?? null
  )
}

/** A alternativa respeita o que a política deixa trocar em relação à principal? */
export function fallbackAllowedByPolicy(
  primary: ProjectAgentTarget,
  candidate: ProjectAgentTarget,
  policy: ProjectAgentFallbackPolicy
): boolean {
  if (candidate.provider !== primary.provider) {
    return policy.allowProviderChange
  }
  if (candidate.model !== primary.model && !policy.allowModelChange) {
    return false
  }
  return candidate.accountAlias === primary.accountAlias || policy.allowAccountChange
}

export type ProjectAgentFallbackDecision =
  | { kind: 'not-applicable'; reason: string }
  | { kind: 'disabled'; reason: string }
  | { kind: 'switch'; index: number; target: ProjectAgentTarget; reason: string }
  | { kind: 'wait'; until: number; reason: string }
  | { kind: 'exhausted'; reason: string; retryAt: number | null }

export type ProjectAgentFallbackInput = {
  primary: ProjectAgentTarget
  policy: ProjectAgentFallbackPolicy
  /** Posição atual na fila: -1 = principal, 0.. = alternativas. */
  currentIndex: number
  /** Trocas já feitas nesta execução. */
  attempts: number
  signal: ProjectAgentFailureSignal
  cooldowns: readonly ProjectAgentCooldown[]
  keys: ProjectAgentFallbackKeys
  now: number
  /** A alternativa resolve no estado atual (apelido vinculado, conta existe...)? */
  resolvable: (target: ProjectAgentTarget) => boolean
}

const SIGNAL_LABELS: Record<ProjectAgentFailureKind, string> = {
  'usage-limit': 'limite de uso da conta',
  'model-limit': 'limite de uso do modelo',
  'rate-limit': 'limite de requisições',
  credits: 'créditos insuficientes',
  auth: 'falha de autenticação',
  unavailable: 'provedor indisponível',
  network: 'erro de rede'
}

export function describeProjectAgentFailure(signal: ProjectAgentFailureSignal): string {
  const reset = signal.resetsAt
    ? ` (reset previsto ${new Date(signal.resetsAt).toISOString()})`
    : ''
  return `${SIGNAL_LABELS[signal.kind]}${reset}`
}

export function decideProjectAgentFallback(
  input: ProjectAgentFallbackInput
): ProjectAgentFallbackDecision {
  const { policy, signal, now, keys } = input
  if (!failureAllowsProjectAgentFallback(signal.kind)) {
    return {
      kind: 'not-applicable',
      reason: `Falha do tipo "${signal.kind}" não autoriza troca de conta, modelo ou provedor.`
    }
  }
  if (!policy.enabled) {
    return { kind: 'disabled', reason: 'Fallback automático desativado para este agente.' }
  }
  if (input.attempts >= policy.maxAttempts) {
    return {
      kind: 'exhausted',
      reason: `Máximo de ${policy.maxAttempts} tentativa(s) atingido.`,
      retryAt: null
    }
  }
  const current = policy.alternatives[input.currentIndex] ?? input.primary
  const seen = new Set<string>([projectAgentModelKey(current, keys)])
  for (let index = input.currentIndex + 1; index < policy.alternatives.length; index++) {
    const candidate = policy.alternatives[index]
    const key = projectAgentModelKey(candidate, keys)
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    if (
      !fallbackAllowedByPolicy(input.primary, candidate, policy) ||
      activeProjectAgentCooldown(candidate, keys, input.cooldowns, now) ||
      !input.resolvable(candidate)
    ) {
      continue
    }
    // Um limite da conta inteira não se resolve trocando só o modelo na mesma conta.
    const sameAccount =
      projectAgentAccountKey(candidate, keys) === projectAgentAccountKey(current, keys)
    if (signal.kind !== 'model-limit' && sameAccount) {
      continue
    }
    return { kind: 'switch', index, target: candidate, reason: describeProjectAgentFailure(signal) }
  }
  const nextReset = input.cooldowns
    .filter((cooldown) => cooldown.until > now)
    .reduce<number | null>(
      (min, cooldown) => (min === null || cooldown.until < min ? cooldown.until : min),
      null
    )
  const primaryReset =
    activeProjectAgentCooldown(input.primary, keys, input.cooldowns, now)?.until ??
    signal.resetsAt ??
    null
  if (policy.whenLimited === 'wait' && primaryReset !== null && primaryReset > now) {
    return {
      kind: 'wait',
      until: primaryReset,
      reason: `Aguardando a conta principal voltar (${describeProjectAgentFailure(signal)}).`
    }
  }
  return {
    kind: 'exhausted',
    reason: 'Execução pausada: nenhuma alternativa disponível.',
    retryAt: nextReset
  }
}
