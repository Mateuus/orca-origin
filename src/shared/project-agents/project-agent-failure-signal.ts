// Classificação de falhas a partir do transcript JSONL do Claude Code, com as mesmas regras do
// Orca (claude-limit-line.ts): só um erro tipado do CLI conta; prosa, silêncio ou falha de
// ferramenta nunca são limite de conta. Porte de origin-agents/src/lib/limits.ts.

export type ProjectAgentFailureKind =
  /** Limite de uso da conta inteira (janela de sessão ou semanal). */
  | 'usage-limit'
  /** Limite de um modelo: outro modelo na mesma conta pode funcionar. */
  | 'model-limit'
  /** 429 transitório sem linha de limite: o próprio CLI re-tenta. */
  | 'rate-limit'
  | 'credits'
  | 'auth'
  | 'unavailable'
  | 'network'

export type ProjectAgentFailureSignal = {
  kind: ProjectAgentFailureKind
  /** Epoch ms informado pelo provedor, quando houver. */
  resetsAt: number | null
  /** Momento (epoch ms) da linha do transcript. */
  at: number
  /** Primeira linha da mensagem de erro do provedor (sem conteúdo da conversa). */
  detail: string
}

const LEGACY_LIMIT = /^Claude AI usage limit reached\|(\d{9,11})\s*$/i
// \u2019 escapado: o bundle do orcad exige fonte ASCII (orcad-entry-build.mjs).
const HIT_LIMIT = /^You(?:'|\u2019)ve hit your ((?:[\w-]+ )*)limit\b/i
const POOLED_LIMIT = /all available accounts have exhausted a shared session or weekly usage limit/i
const POOLED_RESET = /earliest reset at (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z)/i
const MODEL_WORDS = /\b(opus|sonnet|haiku|fable|model)\b/i

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function contentText(message: unknown): string {
  if (!isRecord(message)) {
    return ''
  }
  const { content } = message
  if (typeof content === 'string') {
    return content
  }
  if (!Array.isArray(content)) {
    return ''
  }
  return content
    .map((part) =>
      isRecord(part) && part.type === 'text' && typeof part.text === 'string' ? part.text : ''
    )
    .filter(Boolean)
    .join('\n')
}

/** Lê o reset da linha de limite; quem chama injeta o parser de horário do Orca. */
export type ResetParser = (text: string, at: number) => number | null

function limitFromText(
  text: string,
  at: number,
  parseReset: ResetParser
): Pick<ProjectAgentFailureSignal, 'kind' | 'resetsAt'> | null {
  const trimmed = text.trim()
  const legacy = LEGACY_LIMIT.exec(trimmed)?.[1]
  if (legacy) {
    return { kind: 'usage-limit', resetsAt: Number(legacy) * 1000 }
  }
  if (POOLED_LIMIT.test(trimmed)) {
    const iso = POOLED_RESET.exec(trimmed)?.[1]
    return { kind: 'usage-limit', resetsAt: iso ? Date.parse(iso) : null }
  }
  const hit = HIT_LIMIT.exec(trimmed)
  if (!hit) {
    return null
  }
  return {
    kind: MODEL_WORDS.test(hit[1]) ? 'model-limit' : 'usage-limit',
    resetsAt: parseReset(trimmed, at)
  }
}

/** Classifica uma linha do transcript; null quando não é um erro do provedor. */
export function classifyClaudeTranscriptLine(
  line: unknown,
  parseReset: ResetParser
): ProjectAgentFailureSignal | null {
  if (!isRecord(line) || line.type !== 'assistant') {
    return null
  }
  const error = typeof line.error === 'string' ? line.error : null
  const typed = typeof line.api_error === 'string' ? line.api_error : null
  if (!error && !typed && line.isApiErrorMessage !== true) {
    return null
  }
  const at = typeof line.timestamp === 'string' ? Date.parse(line.timestamp) || 0 : 0
  const text = contentText(line.message)
  const detail = text.trim().split('\n')[0].slice(0, 240)
  const make = (kind: ProjectAgentFailureKind): ProjectAgentFailureSignal => ({
    kind,
    resetsAt: null,
    at,
    detail
  })
  const fromText = limitFromText(text, at, parseReset)
  if (typed === 'usage_limit_reached') {
    return { ...make('usage-limit'), ...fromText }
  }
  if (error === 'rate_limit') {
    return fromText ? { ...make(fromText.kind), ...fromText } : make('rate-limit')
  }
  if (
    error === 'authentication_failed' ||
    /\b(invalid api key|please run \/login|oauth token has expired|401)\b/i.test(text)
  ) {
    return make('auth')
  }
  if (error === 'billing_error' || /credit balance is too low/i.test(text)) {
    return make('credits')
  }
  if (
    /\b(overloaded|529|500|502|503|server_error|api_error)\b/i.test(error ?? '') ||
    /\boverloaded\b/i.test(text)
  ) {
    return make('unavailable')
  }
  if (
    /\b(connection error|econnreset|etimedout|enotfound|fetch failed|network)\b/i.test(
      `${error ?? ''} ${text}`
    )
  ) {
    return make('network')
  }
  return fromText ? { ...make(fromText.kind), ...fromText } : null
}

/** Último sinal de falha num trecho JSONL; uma resposta normal depois do erro zera o sinal. */
export function lastClaudeTranscriptFailure(
  jsonl: string,
  parseReset: ResetParser
): ProjectAgentFailureSignal | null {
  const lines = jsonl.split('\n')
  for (let index = lines.length - 1; index >= 0; index--) {
    const raw = lines[index].trim()
    if (!raw) {
      continue
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      continue
    }
    if (!isRecord(parsed)) {
      continue
    }
    const isError =
      Boolean(parsed.error) || Boolean(parsed.api_error) || parsed.isApiErrorMessage === true
    if (parsed.type === 'assistant' && !isError) {
      return null
    }
    const signal = classifyClaudeTranscriptLine(parsed, parseReset)
    if (signal) {
      return signal
    }
  }
  return null
}

/** Só limite de uso, de modelo e créditos autorizam trocar de conta/modelo/provedor. */
export function failureAllowsProjectAgentFallback(kind: ProjectAgentFailureKind): boolean {
  return kind === 'usage-limit' || kind === 'model-limit' || kind === 'credits'
}
