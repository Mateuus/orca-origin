// Fila de fallback e classificação de falhas (porte de origin-agents limits/runtime tests).
import { describe, expect, it } from 'vitest'
import {
  classifyClaudeTranscriptLine,
  lastClaudeTranscriptFailure,
  type ProjectAgentFailureSignal
} from './project-agent-failure-signal'
import {
  decideProjectAgentFallback,
  projectAgentCooldownFor,
  type ProjectAgentFallbackInput
} from './project-agent-fallback'
import { defaultProjectAgentFallback } from './project-agent-routing'
import type { ProjectAgentTarget } from './project-agent-types'

const NOW = Date.parse('2026-12-09T20:00:00.000Z')
const RESET = Date.parse('2026-12-09T20:30:00.000Z')
// Parser fixo: os testes de horário do Orca ficam em claude-limit-line.
const parseReset = (text: string) => (/resets/.test(text) ? RESET : null)

const assistant = (text: string, extra: Record<string, unknown> = {}) => ({
  type: 'assistant',
  timestamp: '2026-12-09T20:00:00.000Z',
  message: { content: [{ type: 'text', text }] },
  ...extra
})
const apiError = (error: string) => ({ error, isApiErrorMessage: true })

describe('classifyClaudeTranscriptLine', () => {
  it('limite de 5 horas vira usage-limit com reset', () => {
    const line = assistant("You've hit your 5-hour limit · resets 5:30pm (America/Sao_Paulo)", {
      ...apiError('rate_limit'),
      apiErrorStatus: 429
    })
    expect(classifyClaudeTranscriptLine(line, parseReset)).toMatchObject({
      kind: 'usage-limit',
      resetsAt: RESET
    })
  })

  it('limite de um modelo é model-limit', () => {
    const line = assistant(
      "You've hit your weekly Opus limit · resets Dec 14",
      apiError('rate_limit')
    )
    expect(classifyClaudeTranscriptLine(line, parseReset)?.kind).toBe('model-limit')
  })

  it('429, auth, créditos, indisponível e rede são distintos', () => {
    const kind = (text: string, error: string) =>
      classifyClaudeTranscriptLine(assistant(text, apiError(error)), parseReset)?.kind
    expect(kind('API Error: 429 too many requests', 'rate_limit')).toBe('rate-limit')
    expect(kind('OAuth token has expired. Please run /login', 'authentication_failed')).toBe('auth')
    expect(kind('Credit balance is too low', 'billing_error')).toBe('credits')
    expect(kind('Overloaded', 'overloaded')).toBe('unavailable')
    expect(kind('Connection error.', 'unknown')).toBe('network')
  })

  it('prosa do assistente e falha de ferramenta não são sinal', () => {
    expect(
      classifyClaudeTranscriptLine(assistant("You've hit your limit, said the user"), parseReset)
    ).toBeNull()
    const tool = { type: 'user', message: { content: [{ type: 'tool_result', is_error: true }] } }
    expect(classifyClaudeTranscriptLine(tool, parseReset)).toBeNull()
  })

  it('uma resposta normal depois do erro zera o sinal', () => {
    const limit = JSON.stringify(
      assistant("You've hit your limit · resets 5pm", apiError('rate_limit'))
    )
    const ok = JSON.stringify(assistant('Continuando.'))
    expect(lastClaudeTranscriptFailure(`${limit}\n${ok}\n`, parseReset)).toBeNull()
    expect(lastClaudeTranscriptFailure(`${ok}\n${limit}\n`, parseReset)?.kind).toBe('usage-limit')
  })
})

const t = (extra: Partial<ProjectAgentTarget>): ProjectAgentTarget => ({
  provider: 'claude',
  model: 'opus',
  effort: null,
  accountAlias: 'a',
  environment: null,
  surface: 'terminal',
  ...extra
})

const keys = {
  projectEnvironment: 'windows' as const,
  aliases: {
    a: { name: 'a', createdAt: 0, bindings: { claude: { windows: 'acc-a' } } },
    b: { name: 'b', createdAt: 0, bindings: { claude: { windows: 'acc-b' } } },
    // Outro apelido para a MESMA conta: trocar para ele não resolve um limite da conta.
    a2: { name: 'a2', createdAt: 0, bindings: { claude: { windows: 'acc-a' } } }
  }
}

const signal = (kind: ProjectAgentFailureSignal['kind'], resetsAt: number | null = RESET) => ({
  kind,
  resetsAt,
  at: NOW,
  detail: ''
})

function input(extra: Partial<ProjectAgentFallbackInput> = {}): ProjectAgentFallbackInput {
  return {
    primary: t({}),
    policy: {
      ...defaultProjectAgentFallback(),
      enabled: true,
      allowAccountChange: true,
      allowModelChange: true,
      maxAttempts: 3,
      alternatives: [t({ model: 'sonnet' }), t({ accountAlias: 'a2' }), t({ accountAlias: 'b' })]
    },
    currentIndex: -1,
    attempts: 0,
    signal: signal('usage-limit'),
    cooldowns: [],
    keys,
    now: NOW,
    resolvable: () => true,
    ...extra
  }
}

describe('decideProjectAgentFallback', () => {
  it('limite da conta pula alternativas na mesma conta real', () => {
    expect(decideProjectAgentFallback(input())).toMatchObject({ kind: 'switch', index: 2 })
  })

  it('limite de modelo aceita outro modelo na mesma conta', () => {
    expect(decideProjectAgentFallback(input({ signal: signal('model-limit') }))).toMatchObject({
      kind: 'switch',
      index: 0
    })
  })

  it('auth e rate-limit nunca trocam de conta', () => {
    expect(decideProjectAgentFallback(input({ signal: signal('auth') })).kind).toBe(
      'not-applicable'
    )
    expect(decideProjectAgentFallback(input({ signal: signal('rate-limit') })).kind).toBe(
      'not-applicable'
    )
  })

  it('política desligada, tentativas esgotadas e fila só para frente', () => {
    const off = input()
    off.policy = { ...off.policy, enabled: false }
    expect(decideProjectAgentFallback(off).kind).toBe('disabled')
    expect(decideProjectAgentFallback(input({ attempts: 3 })).kind).toBe('exhausted')
    expect(decideProjectAgentFallback(input({ currentIndex: 2 })).kind).toBe('exhausted')
  })

  it('troca de conta proibida pela política descarta as outras contas', () => {
    const strict = input()
    strict.policy = { ...strict.policy, allowAccountChange: false }
    expect(decideProjectAgentFallback(strict).kind).toBe('exhausted')
  })

  it('alternativa em cooldown ou sem vínculo é pulada; sem alternativa espera o reset', () => {
    const b = t({ accountAlias: 'b' })
    const cooldown = projectAgentCooldownFor(b, keys, signal('usage-limit'), NOW)
    expect(decideProjectAgentFallback(input({ cooldowns: [cooldown] }))).toMatchObject({
      kind: 'exhausted',
      retryAt: RESET
    })
    const waiting = input({ resolvable: (target) => target.accountAlias !== 'b' })
    waiting.policy = { ...waiting.policy, whenLimited: 'wait' }
    expect(decideProjectAgentFallback(waiting)).toMatchObject({ kind: 'wait', until: RESET })
  })

  it('reset desconhecido vira cooldown estimado de uma hora', () => {
    const cooldown = projectAgentCooldownFor(t({}), keys, signal('usage-limit', null), NOW)
    expect(cooldown).toMatchObject({
      key: 'claude|windows|acc-a',
      scope: 'account',
      until: NOW + 60 * 60 * 1000,
      estimated: true
    })
  })
})
