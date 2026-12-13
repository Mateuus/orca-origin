// Fila de fallback das sessões lançadas pelos agentes de projeto. Observa os hooks de status do
// Orca; quando uma sessão de terminal do Claude para (não está trabalhando) e o fim do transcript
// tem um erro tipado de limite, decide pela política do agente e relança na próxima alternativa.
// Só limite de uso, de modelo e créditos trocam algo; nada muda a seleção global de conta.
import { open } from 'node:fs/promises'
import { toWindowsWslUncPath } from '../../../shared/file-access/wsl-paths'
import {
  decideProjectAgentFallback,
  describeProjectAgentFailure,
  projectAgentCooldownFor
} from '../../../shared/project-agents/project-agent-fallback'
import {
  failureAllowsProjectAgentFallback,
  lastClaudeTranscriptFailure,
  type ProjectAgentFailureSignal,
  type ResetParser
} from '../../../shared/project-agents/project-agent-failure-signal'
import { resolveProjectAgentTarget } from '../../../shared/project-agents/project-agent-resolver'
import { emitProjectAgentsChanged } from '../project-agent-events'
import type { ProjectAgentLaunchRecord } from '../project-agent-host-state'
import { loadProjectAgents } from '../project-agent-project'
import { routingForAgent } from '../project-agent-views'
import { launchProjectAgent, type ProjectAgentLaunchDeps } from '../launch/project-agent-launcher'

/** O que o controlador lê de uma linha de status dos hooks. */
export type ProjectAgentStatusRow = {
  terminalHandle?: string
  state: string
  providerSession?: { transcriptPath?: string }
}

export type ProjectAgentFallbackDeps = ProjectAgentLaunchDeps & {
  statusRows: () => readonly ProjectAgentStatusRow[]
  subscribeStatus: (listener: () => void) => () => void
  parseReset: ResetParser
}

const TAIL_BYTES = 256 * 1024

async function readTail(path: string): Promise<string> {
  const handle = await open(path, 'r')
  try {
    const { size } = await handle.stat()
    const start = Math.max(0, size - TAIL_BYTES)
    const buffer = Buffer.alloc(size - start)
    await handle.read(buffer, 0, buffer.length, start)
    const text = buffer.toString('utf8')
    return start > 0 ? text.slice(text.indexOf('\n') + 1) : text
  } finally {
    await handle.close()
  }
}

function hostTranscriptPath(record: ProjectAgentLaunchRecord, path: string): string {
  const env = record.target.environment
  return env?.startsWith('wsl:') && path.startsWith('/')
    ? toWindowsWslUncPath(path, env.slice(4))
    : path
}

export class ProjectAgentFallbackController {
  private unsubscribe: (() => void) | null = null
  private checking = false
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(private readonly deps: ProjectAgentFallbackDeps) {}

  start(): void {
    this.unsubscribe ??= this.deps.subscribeStatus(() => void this.check())
  }

  stop(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    for (const timer of this.timers.values()) {
      clearTimeout(timer)
    }
    this.timers.clear()
  }

  /** Reavalia as sessões em execução (um ciclo por vez). */
  async check(): Promise<void> {
    if (this.checking) {
      return
    }
    this.checking = true
    try {
      const { launches } = await this.deps.state.read()
      const rows = this.deps.statusRows()
      for (const record of launches) {
        if (
          record.status !== 'running' ||
          record.outcomeKind !== 'terminal' ||
          record.target.provider !== 'claude'
        ) {
          continue
        }
        const row = rows.find((candidate) => candidate.terminalHandle === record.handle)
        const transcript = row?.providerSession?.transcriptPath
        // Ponto seguro: só reage quando o agente não está trabalhando.
        if (!row || row.state === 'working' || !transcript) {
          continue
        }
        const signal = lastClaudeTranscriptFailure(
          await readTail(hostTranscriptPath(record, transcript)).catch(() => ''),
          this.deps.parseReset
        )
        if (signal && (record.lastSignalAt === null || signal.at > record.lastSignalAt)) {
          await this.handle(record, signal)
        }
      }
    } catch (error) {
      console.warn('[project-agents] checagem de fallback falhou:', error)
    } finally {
      this.checking = false
    }
  }

  private async patch(recordId: string, change: Partial<ProjectAgentLaunchRecord>): Promise<void> {
    await this.deps.state.update((data) => ({
      ...data,
      launches: data.launches.map((entry) =>
        entry.recordId === recordId ? { ...entry, ...change } : entry
      )
    }))
  }

  async handle(record: ProjectAgentLaunchRecord, signal: ProjectAgentFailureSignal): Promise<void> {
    const now = Date.now()
    const loaded = await loadProjectAgents(this.deps, record.repoId)
    const keys = { aliases: loaded.ctx.aliases, projectEnvironment: loaded.projectEnvironment }
    const profile = loaded.scan.profiles.find((candidate) => candidate.id === record.agentId)?.info
    const { entry } = routingForAgent(loaded.routing, record.agentId, profile)
    const data = await this.deps.state.update((current) => ({
      ...current,
      cooldowns: failureAllowsProjectAgentFallback(signal.kind)
        ? [...current.cooldowns, projectAgentCooldownFor(record.target, keys, signal, now)]
        : current.cooldowns
    }))
    const policy = loaded.projectState.autoFallback
      ? entry.fallback
      : { ...entry.fallback, enabled: false }
    const decision = decideProjectAgentFallback({
      primary: entry.primary,
      policy,
      currentIndex: record.targetIndex,
      attempts: record.attempts,
      signal,
      cooldowns: data.cooldowns,
      keys,
      now,
      resolvable: (target) => resolveProjectAgentTarget(target, loaded.ctx).ok
    })
    const reason = describeProjectAgentFailure(signal)
    const base = { lastSignalAt: signal.at, lastFailure: signal.kind }
    if (decision.kind === 'switch') {
      await this.patch(record.recordId, {
        ...base,
        status: 'switching',
        detail: 'Trocando configuração…'
      })
      await this.switchTo(record, decision.index, decision.target, reason)
    } else if (decision.kind === 'wait') {
      await this.patch(record.recordId, {
        ...base,
        status: 'waiting',
        waitUntil: decision.until,
        detail: decision.reason
      })
      this.scheduleRetry(record.recordId, decision.until)
    } else {
      const paused = decision.kind !== 'not-applicable'
      await this.patch(record.recordId, {
        ...base,
        ...(paused ? { status: 'paused' as const } : {}),
        detail: `Falha detectada: ${reason}. ${decision.reason}`,
        history: paused
          ? [
              ...record.history,
              { at: now, from: record.summary, to: null, reason, result: decision.reason }
            ]
          : record.history
      })
    }
    emitProjectAgentsChanged('sessions', record.repoId, 'fallback')
  }

  private scheduleRetry(recordId: string, until: number): void {
    clearTimeout(this.timers.get(recordId))
    const delay = Math.min(Math.max(0, until - Date.now()), 2 ** 31 - 1)
    this.timers.set(
      recordId,
      setTimeout(() => {
        this.timers.delete(recordId)
        void this.retry(recordId)
      }, delay)
    )
  }

  /** "Tentar de novo": relança na configuração atual da fila (ação do usuário ou fim da espera). */
  async retry(recordId: string): Promise<void> {
    const record = (await this.deps.state.read()).launches.find(
      (entry) => entry.recordId === recordId
    )
    if (!record || record.status === 'running' || record.status === 'ended') {
      return
    }
    await this.switchTo(record, record.targetIndex, record.target, 'nova tentativa')
  }

  async dismiss(recordId: string): Promise<void> {
    clearTimeout(this.timers.get(recordId))
    this.timers.delete(recordId)
    const record = (await this.deps.state.read()).launches.find(
      (entry) => entry.recordId === recordId
    )
    await this.patch(recordId, {
      status: 'ended',
      detail: 'Encerrada pelo usuário.',
      waitUntil: null
    })
    emitProjectAgentsChanged('sessions', record?.repoId ?? null, 'dismiss')
  }

  private async switchTo(
    record: ProjectAgentLaunchRecord,
    index: number,
    target: ProjectAgentLaunchRecord['target'],
    reason: string
  ): Promise<void> {
    // Evita duas execuções da mesma tarefa: fecha o terminal que os agentes de projeto abriram.
    if (record.outcomeKind === 'terminal') {
      await this.deps.callRuntime('terminal.close', { terminal: record.handle }).catch(() => {})
    }
    const event = { at: Date.now(), from: record.summary, reason }
    const result = await launchProjectAgent(
      this.deps,
      {
        repo: record.repoId,
        agentId: record.agentId,
        worktree: record.worktreeSelector,
        task: record.task ?? undefined
      },
      {
        target,
        targetIndex: index,
        attempts: record.attempts + 1,
        history: [...record.history, { ...event, to: null, result: 'em andamento' }],
        handoff: { reason, previousSummary: record.summary }
      }
    ).catch((error: unknown) => ({
      ok: false as const,
      issues: [{ code: 'unsupported' as const, message: String(error) }]
    }))
    await this.patch(record.recordId, {
      status: result.ok ? 'ended' : 'paused',
      waitUntil: null,
      detail: result.ok
        ? `Substituída: ${result.summary}.`
        : `Alternativa falhou: ${result.issues.map((issue) => issue.message).join(' ')}`,
      history: [
        ...record.history,
        {
          ...event,
          to: result.ok ? result.summary : null,
          result: result.ok ? 'trocada' : 'falhou'
        }
      ]
    })
    emitProjectAgentsChanged('sessions', record.repoId, 'fallback')
  }
}
