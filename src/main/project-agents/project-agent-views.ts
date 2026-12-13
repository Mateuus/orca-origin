// Monta a visão de cada agente (perfil + roteamento + resolução da conta) para a UI.
import type {
  ProjectAgentProfileInfo,
  ProjectAgentView
} from '../../shared/project-agents/project-agent-api-types'
import {
  resolveProjectAgentTarget,
  type ProjectAgentResolveContext
} from '../../shared/project-agents/project-agent-resolver'
import { derivedProjectAgentRouting } from '../../shared/project-agents/project-agent-routing'
import type {
  ProjectAgentIssue,
  ProjectAgentRouting,
  ProjectAgentRoutingFile,
  ProjectAgentSurface,
  ProjectAgentTarget
} from '../../shared/project-agents/project-agent-types'

/** Roteamento salvo do agente, ou o derivado do perfil quando ainda não há entrada. */
export function routingForAgent(
  routing: ProjectAgentRoutingFile,
  agentId: string,
  profile: ProjectAgentProfileInfo | undefined
): { entry: ProjectAgentRouting; saved: boolean } {
  const saved = routing.agents[agentId]
  if (saved) {
    return { entry: saved, saved: true }
  }
  return { entry: derivedProjectAgentRouting(agentId, profile?.modelHint ?? null), saved: false }
}

function surfaceState(
  target: ProjectAgentTarget,
  surface: ProjectAgentSurface,
  ctx: ProjectAgentResolveContext
): { ok: boolean; problem?: string } {
  const result = resolveProjectAgentTarget({ ...target, surface }, ctx)
  return result.ok ? { ok: true } : { ok: false, problem: result.issues[0]?.message }
}

export function buildProjectAgentView(input: {
  agentId: string
  profile: ProjectAgentProfileInfo
  routing: ProjectAgentRoutingFile
  ctx: ProjectAgentResolveContext
}): ProjectAgentView {
  const { agentId, profile, routing, ctx } = input
  const { entry, saved } = routingForAgent(routing, agentId, profile)
  const issues: ProjectAgentIssue[] = []
  if (profile.error) {
    issues.push({ code: 'profile-unreadable', message: profile.error })
  } else if (!profile.exists) {
    issues.push({
      code: 'profile-missing',
      message: `O perfil ${profile.relativePath} não existe.`
    })
  }
  const primary = resolveProjectAgentTarget(entry.primary, ctx)
  if (!primary.ok) {
    issues.push(...primary.issues.map((issue) => ({ ...issue, target: 'primary' as const })))
  }
  const fallbackOrder = entry.fallback.alternatives.map((alternative, index) => {
    const result = resolveProjectAgentTarget(alternative, ctx)
    if (result.ok) {
      return { summary: result.plan.summary, ok: true }
    }
    issues.push(...result.issues.map((issue) => ({ ...issue, target: index })))
    return {
      summary: `${alternative.provider} · ${alternative.accountAlias ?? 'padrão'}`,
      ok: false,
      problem: result.issues[0]?.message
    }
  })
  const primaryIssue = issues.find(
    (issue) => issue.target === 'primary' || issue.target === undefined
  )
  return {
    id: agentId,
    profile,
    routing: entry,
    routingSaved: saved,
    isDefaultOrchestrator: routing.defaultOrchestrator === agentId,
    state: primaryIssue?.code ?? 'valid',
    issues,
    warnings: primary.ok ? primary.warnings : [],
    resolved: primary.ok
      ? {
          summary: primary.plan.summary,
          accountId: primary.plan.accountId,
          accountMode: primary.plan.accountMode,
          environment: primary.plan.target.environment
        }
      : null,
    surfaces: {
      chat: surfaceState(entry.primary, 'chat', ctx),
      terminal: surfaceState(entry.primary, 'terminal', ctx)
    },
    fallbackOrder
  }
}
