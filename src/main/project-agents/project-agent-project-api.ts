// Operações por projeto expostas aos métodos `projectAgents.*`: snapshot, perfis, orquestrador,
// estado local e instruções. Escritas são ação do usuário (podem acordar a distro WSL).
import type {
  ProjectAgentInstructionChange,
  ProjectAgentProfileDocument,
  ProjectAgentsSnapshot,
  ProjectAgentWriteResult
} from '../../shared/project-agents/project-agent-api-types'
import {
  detectProjectAgentEnvironment,
  hostProjectAgentEnvironment
} from '../../shared/project-agents/project-agent-environment'
import { computeProjectAgentGuide } from '../../shared/project-agents/project-agent-setup-guide'
import type { ProjectAgentEnvironment } from '../../shared/project-agents/project-agent-types'
import { emitProjectAgentsChanged } from './project-agent-events'
import {
  applyProjectAgentInstructions,
  planProjectAgentInstructions
} from './project-agent-instructions'
import {
  createProjectAgent,
  deleteProjectAgent,
  readProjectAgentDocument,
  saveProjectAgent,
  setProjectAgentOrchestrator
} from './project-agent-profile-ops'
import {
  buildProjectAgentsSnapshot,
  loadProjectAgents,
  projectAgentAccountPinState,
  ProjectAgentUnavailableError,
  projectRepo,
  type ProjectAgentDeps
} from './project-agent-project'

function unavailableSnapshot(
  deps: ProjectAgentDeps,
  repoId: string,
  error: ProjectAgentUnavailableError
): ProjectAgentsSnapshot {
  const repo = deps.resolveRepo(repoId)
  const hostEnvironment = hostProjectAgentEnvironment(deps.platform)
  const detected = detectProjectAgentEnvironment(repo.path, deps.platform)
  return {
    repoId,
    projectPath: repo.path,
    availability: error.availability,
    hostEnvironment,
    projectEnvironment: detected,
    detectedEnvironment: detected,
    projectState: { defaultEnvironment: null, autoFallback: true },
    ...projectAgentAccountPinState(deps.accountPin, detected),
    hasAgentsDir: false,
    routingExists: false,
    routingHash: null,
    routingErrors: [error.message],
    defaultOrchestrator: null,
    agents: [],
    instructionFiles: [],
    accounts: [],
    aliasesUsed: [],
    guide: computeProjectAgentGuide({
      projectEnvironment: detected,
      accounts: [],
      agents: [],
      defaultOrchestrator: null,
      instructionFiles: []
    })
  }
}

export async function projectAgentsSnapshot(
  deps: ProjectAgentDeps,
  repoId: string
): Promise<ProjectAgentsSnapshot> {
  try {
    return await buildProjectAgentsSnapshot(deps, await loadProjectAgents(deps, repoId))
  } catch (error) {
    if (error instanceof ProjectAgentUnavailableError) {
      return unavailableSnapshot(deps, repoId, error)
    }
    throw error
  }
}

/** Roda uma escrita na raiz do projeto e avisa a UI. */
async function write<T>(
  deps: ProjectAgentDeps,
  repoId: string,
  reason: string,
  run: (root: string) => Promise<T>
): Promise<T> {
  const repo = projectRepo(deps, repoId)
  const result = await deps.access(repo.path, true, () => run(repo.path))
  emitProjectAgentsChanged('project', repo.id, reason)
  return result
}

export async function readProjectAgentProfileDocument(
  deps: ProjectAgentDeps,
  repoId: string,
  agentId: string
): Promise<ProjectAgentProfileDocument> {
  const repo = projectRepo(deps, repoId)
  return deps.access(repo.path, true, () => readProjectAgentDocument(repo.path, agentId))
}

export function saveProjectAgentProfile(
  deps: ProjectAgentDeps,
  input: Parameters<typeof saveProjectAgent>[1] & { repo: string }
): Promise<ProjectAgentWriteResult> {
  return write(deps, input.repo, 'save', (root) => saveProjectAgent(root, input))
}

export function createProjectAgentProfile(
  deps: ProjectAgentDeps,
  input: Parameters<typeof createProjectAgent>[1] & { repo: string }
): Promise<ProjectAgentWriteResult> {
  return write(deps, input.repo, 'create', (root) => createProjectAgent(root, input))
}

export function deleteProjectAgentProfile(
  deps: ProjectAgentDeps,
  input: { repo: string; agentId: string; profileHash: string | null; routingHash: string | null }
): Promise<{ deletedProfile: string | null }> {
  return write(deps, input.repo, 'delete', (root) => deleteProjectAgent(root, input))
}

export async function setProjectAgentsOrchestrator(
  deps: ProjectAgentDeps,
  input: { repo: string; agentId: string | null; expectedRoutingHash?: string | null }
): Promise<{ routingHash: string }> {
  const routingHash = await write(deps, input.repo, 'orchestrator', (root) =>
    setProjectAgentOrchestrator(root, input.agentId, input.expectedRoutingHash)
  )
  return { routingHash }
}

export async function setProjectAgentsProjectState(
  deps: ProjectAgentDeps,
  input: {
    repo: string
    defaultEnvironment?: ProjectAgentEnvironment | null
    autoFallback?: boolean
  }
): Promise<{ ok: true }> {
  const repo = deps.resolveRepo(input.repo)
  await deps.state.update((data) => {
    const current = data.projects[repo.id] ?? { defaultEnvironment: null, autoFallback: true }
    return {
      ...data,
      projects: {
        ...data.projects,
        [repo.id]: {
          defaultEnvironment:
            input.defaultEnvironment === undefined
              ? current.defaultEnvironment
              : input.defaultEnvironment,
          autoFallback: input.autoFallback ?? current.autoFallback
        }
      }
    }
  })
  emitProjectAgentsChanged('project', repo.id, 'project-state')
  return { ok: true }
}

export async function planProjectAgentsInstructions(
  deps: ProjectAgentDeps,
  input: { repo: string; createMissingFiles: boolean }
): Promise<{ changes: ProjectAgentInstructionChange[] }> {
  const repo = projectRepo(deps, input.repo)
  const changes = await deps.access(repo.path, true, () =>
    planProjectAgentInstructions(repo.path, input.createMissingFiles)
  )
  return { changes }
}

export async function applyProjectAgentsInstructions(
  deps: ProjectAgentDeps,
  input: {
    repo: string
    createMissingFiles: boolean
    expected: { path: string; hash: string | null }[]
  }
): Promise<{ written: string[] }> {
  const written = await write(deps, input.repo, 'instructions', (root) =>
    applyProjectAgentInstructions(root, input.createMissingFiles, input.expected)
  )
  return { written }
}
