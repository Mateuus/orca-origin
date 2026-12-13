// Lançamento de um agente de projeto: resolve apelido -> conta no ambiente do projeto, compõe o
// brief, monta o `agent.launch` pelo adaptador único e registra a sessão para a fila de fallback.
import { randomUUID } from 'node:crypto'
import { AGENT_LAUNCH_ACCOUNT_INVALID_CODE } from '../../../shared/origin/account-pin/agent-account-pin'
import type {
  ProjectAgentFallbackEvent,
  ProjectAgentLaunchPreview,
  ProjectAgentLaunchResult
} from '../../../shared/project-agents/project-agent-api-types'
import {
  composeProjectAgentBrief,
  type ProjectAgentHandoff
} from '../../../shared/project-agents/project-agent-brief'
import {
  resolveProjectAgentTarget,
  withProjectAgentOverrides
} from '../../../shared/project-agents/project-agent-resolver'
import type {
  ProjectAgentSurface,
  ProjectAgentTarget
} from '../../../shared/project-agents/project-agent-types'
import { emitProjectAgentsChanged } from '../project-agent-events'
import {
  loadProjectAgents,
  type LoadedProjectAgents,
  type ProjectAgentDeps
} from '../project-agent-project'
import { routingForAgent } from '../project-agent-views'
import {
  buildProjectAgentLaunchRequest,
  projectAgentWorktreeSelector
} from './agent-launch-request'

export type ProjectAgentLaunchDeps = ProjectAgentDeps & {
  /** `agent.launch` do runtime deste host, em processo (o mesmo que a CLI chama). */
  callRuntime: (method: string, params: unknown) => Promise<unknown>
}

export type ProjectAgentLaunchInput = {
  repo: string
  agentId: string
  surface?: ProjectAgentSurface
  task?: string
  overrides?: Partial<ProjectAgentTarget>
}

/** Continuação de uma execução pela fila de fallback. */
export type ProjectAgentLaunchChain = {
  target: ProjectAgentTarget
  targetIndex: number
  attempts: number
  history: ProjectAgentFallbackEvent[]
  handoff: ProjectAgentHandoff
}

function prepare(
  loaded: LoadedProjectAgents,
  input: ProjectAgentLaunchInput,
  chain?: ProjectAgentLaunchChain
) {
  const profile = loaded.scan.profiles.find((entry) => entry.id === input.agentId)?.info
  const { entry } = routingForAgent(loaded.routing, input.agentId, profile)
  const base = chain?.target ?? entry.primary
  const target = withProjectAgentOverrides(base, {
    ...input.overrides,
    ...(input.surface ? { surface: input.surface } : {})
  })
  const resolution = resolveProjectAgentTarget(target, loaded.ctx)
  const brief = composeProjectAgentBrief({
    agentId: input.agentId,
    displayName: entry.displayName,
    role: entry.role,
    profilePath: entry.profile,
    defaultOrchestrator: loaded.routing.defaultOrchestrator,
    ruleFiles: loaded.scan.instructionFiles.filter((file) => file.exists).map((file) => file.path),
    executionSummary: resolution.ok ? resolution.plan.summary : 'não resolvida',
    task: input.task,
    handoff: chain?.handoff
  })
  const fallbackOrder = entry.fallback.alternatives.map((alternative) => {
    const result = resolveProjectAgentTarget(alternative, loaded.ctx)
    return result.ok
      ? { summary: result.plan.summary, ok: true }
      : { summary: alternative.provider, ok: false, problem: result.issues[0]?.message }
  })
  return { target, resolution, brief, fallbackOrder }
}

export async function previewProjectAgentLaunch(
  deps: ProjectAgentDeps,
  input: ProjectAgentLaunchInput
): Promise<ProjectAgentLaunchPreview> {
  const loaded = await loadProjectAgents(deps, input.repo)
  const { target, resolution, brief, fallbackOrder } = prepare(loaded, input)
  return {
    ok: resolution.ok,
    brief,
    summary: resolution.ok ? resolution.plan.summary : null,
    accountMode: resolution.ok ? resolution.plan.accountMode : null,
    surface: target.surface,
    issues: resolution.ok ? [] : resolution.issues,
    warnings: resolution.ok ? resolution.warnings : [],
    fallbackOrder
  }
}

type LaunchAnswer = {
  outcome: { kind: 'structured' | 'terminal'; handle: string; sessionId?: string }
  worktreeId: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function readLaunchAnswer(value: unknown): LaunchAnswer {
  const answer = isRecord(value) ? value : {}
  const outcome = isRecord(answer.outcome) ? answer.outcome : null
  const kind = outcome?.kind
  if (
    !outcome ||
    (kind !== 'structured' && kind !== 'terminal') ||
    typeof outcome.handle !== 'string'
  ) {
    throw new Error('O agent.launch respondeu num formato inesperado.')
  }
  return {
    outcome: {
      kind,
      handle: outcome.handle,
      ...(typeof outcome.sessionId === 'string' ? { sessionId: outcome.sessionId } : {})
    },
    worktreeId: typeof answer.worktreeId === 'string' ? answer.worktreeId : ''
  }
}

export async function launchProjectAgent(
  deps: ProjectAgentLaunchDeps,
  input: ProjectAgentLaunchInput & { worktree: string; promptDelivery?: 'submit' | 'draft' },
  chain?: ProjectAgentLaunchChain
): Promise<ProjectAgentLaunchResult> {
  // Lançar é ação do usuário: pode acordar a distro WSL do projeto.
  const loaded = await loadProjectAgents(deps, input.repo, { wake: true })
  const { resolution, brief } = prepare(loaded, input, chain)
  if (!resolution.ok) {
    return { ok: false, issues: resolution.issues }
  }
  const worktreeSelector = projectAgentWorktreeSelector(input.worktree)
  const request = buildProjectAgentLaunchRequest({
    plan: resolution.plan,
    worktreeSelector,
    brief,
    promptDelivery: input.promptDelivery ?? 'submit'
  })
  if (!request.ok) {
    return { ok: false, issues: [request.issue] }
  }
  let launched: unknown
  try {
    launched = await deps.callRuntime('agent.launch', request.params)
  } catch (error) {
    // O host recusou o pin antes de qualquer efeito: vira problema do lançamento, sem plano B.
    if (isRecord(error) && error.code === AGENT_LAUNCH_ACCOUNT_INVALID_CODE) {
      const message = error instanceof Error ? error.message : 'A conta fixada foi recusada.'
      return { ok: false, issues: [{ code: 'account-per-launch-unavailable', message }] }
    }
    throw error
  }
  const answer = readLaunchAnswer(launched)
  const recordId = randomUUID()
  const { plan } = resolution
  await deps.state.update((data) => ({
    ...data,
    launches: [
      ...data.launches,
      {
        recordId,
        repoId: loaded.repo.id,
        agentId: input.agentId,
        worktreeId: answer.worktreeId,
        worktreeSelector,
        surface: plan.target.surface,
        outcomeKind: answer.outcome.kind,
        handle: answer.outcome.handle,
        sessionId: answer.outcome.sessionId ?? null,
        summary: plan.summary,
        target: plan.target,
        accountId: plan.accountId,
        accountMode: plan.accountMode,
        status: 'running',
        detail: null,
        lastFailure: null,
        lastSignalAt: null,
        launchedAt: Date.now(),
        targetIndex: chain?.targetIndex ?? -1,
        attempts: chain?.attempts ?? 0,
        waitUntil: null,
        history: chain?.history ?? [],
        task: input.task ?? null
      }
    ]
  }))
  emitProjectAgentsChanged('sessions', loaded.repo.id, 'launch')
  return {
    ok: true,
    recordId,
    outcome: {
      kind: answer.outcome.kind,
      handle: answer.outcome.handle,
      sessionId: answer.outcome.sessionId ?? null
    },
    worktreeId: answer.worktreeId,
    summary: plan.summary,
    accountMode: plan.accountMode,
    warnings: resolution.warnings
  }
}
