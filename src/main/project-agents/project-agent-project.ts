// Contexto de um projeto no host: raiz, ambiente, estado local e a leitura combinada que vira o
// snapshot da UI. Projetos SSH não são servidos (como o issue-command do Orca); WSL parado não é
// acordado por leitura de fundo.
import {
  projectAgentAccountPinRefusalIn,
  type ProjectAgentAccountPinCheck
} from '../../shared/project-agents/project-agent-account-pin'
import type { ProjectAgentsSnapshot } from '../../shared/project-agents/project-agent-api-types'
import {
  detectProjectAgentEnvironment,
  hostProjectAgentEnvironment
} from '../../shared/project-agents/project-agent-environment'
import type { ProjectAgentResolveContext } from '../../shared/project-agents/project-agent-resolver'
import { projectAgentProfilePath } from '../../shared/project-agents/project-agent-ids'
import { parseProjectAgentRouting } from '../../shared/project-agents/project-agent-routing'
import { computeProjectAgentGuide } from '../../shared/project-agents/project-agent-setup-guide'
import type {
  ProjectAgentEnvironment,
  ProjectAgentProjectState,
  ProjectAgentRoutingFile
} from '../../shared/project-agents/project-agent-types'
import {
  listProjectAgentAccounts,
  type ProjectAgentAccountSettings
} from './project-agent-accounts'
import {
  readProjectAgentProfile,
  scanProjectAgents,
  type ProjectAgentScan
} from './project-agent-discovery'
import type { ProjectAgentHostState } from './project-agent-host-state'
import { buildProjectAgentView } from './project-agent-views'

export type ProjectAgentRepoRef = { id: string; path: string; sshTargetId: string | null }

export type ProjectAgentDeps = {
  platform: string
  state: ProjectAgentHostState
  settings: () => ProjectAgentAccountSettings
  resolveRepo: (repoId: string) => ProjectAgentRepoRef
  /** Lê arquivos do projeto respeitando o WSL parado (`wake` só em ação do usuário). */
  access: <T>(path: string, wake: boolean, run: () => Promise<T>) => Promise<T>
  /** Onde o host fixa a conta por lançamento. Ver launch/project-agent-account-pin.ts. */
  accountPin: ProjectAgentAccountPinCheck
}

export class ProjectAgentUnavailableError extends Error {
  constructor(
    readonly availability: 'ssh-unsupported' | 'wsl-distro-stopped',
    message: string
  ) {
    super(message)
  }
}

export type LoadedProjectAgents = {
  repo: ProjectAgentRepoRef
  hostEnvironment: ProjectAgentEnvironment
  detectedEnvironment: ProjectAgentEnvironment
  projectEnvironment: ProjectAgentEnvironment
  projectState: ProjectAgentProjectState
  scan: ProjectAgentScan
  routing: ProjectAgentRoutingFile
  routingErrors: string[]
  ctx: ProjectAgentResolveContext
}

export function projectRepo(deps: ProjectAgentDeps, repoId: string): ProjectAgentRepoRef {
  const repo = deps.resolveRepo(repoId)
  if (repo.sshTargetId) {
    throw new ProjectAgentUnavailableError(
      'ssh-unsupported',
      'Projetos SSH ainda não têm agentes de projeto: o host não lê os arquivos remotos.'
    )
  }
  return repo
}

export async function loadProjectAgents(
  deps: ProjectAgentDeps,
  repoId: string,
  options: { wake?: boolean } = {}
): Promise<LoadedProjectAgents> {
  const repo = projectRepo(deps, repoId)
  const scan = await deps.access(repo.path, options.wake === true, () =>
    scanProjectAgents(repo.path)
  )
  const { routing, errors } = parseProjectAgentRouting(scan.routing.raw)
  const hostEnvironment = hostProjectAgentEnvironment(deps.platform)
  const detectedEnvironment = detectProjectAgentEnvironment(repo.path, deps.platform)
  const projectState = await deps.state.projectState(repo.id)
  const projectEnvironment = projectState.defaultEnvironment ?? detectedEnvironment
  const hostState = await deps.state.read()
  return {
    repo,
    hostEnvironment,
    detectedEnvironment,
    projectEnvironment,
    projectState,
    scan,
    routing,
    routingErrors: errors,
    ctx: {
      hostEnvironment,
      projectEnvironment,
      accounts: listProjectAgentAccounts(deps.settings(), hostEnvironment),
      aliases: hostState.aliases,
      accountPin: deps.accountPin
    }
  }
}

/** O que o snapshot diz da conta por sessão no ambiente em que os agentes do projeto rodam. */
export function projectAgentAccountPinState(
  check: ProjectAgentAccountPinCheck,
  environment: ProjectAgentEnvironment
): Pick<ProjectAgentsSnapshot, 'accountPerLaunch' | 'accountPinRefusal'> {
  const refusal = projectAgentAccountPinRefusalIn(check, environment)
  return { accountPerLaunch: refusal === null, accountPinRefusal: refusal }
}

/** Agentes = perfis descobertos ∪ entradas do roteamento. */
export function projectAgentIds(loaded: LoadedProjectAgents): string[] {
  const ids = new Set([
    ...loaded.scan.profiles.map((profile) => profile.id),
    ...Object.keys(loaded.routing.agents)
  ])
  return [...ids].sort((a, b) => a.localeCompare(b))
}

export async function buildProjectAgentsSnapshot(
  deps: ProjectAgentDeps,
  loaded: LoadedProjectAgents
): Promise<ProjectAgentsSnapshot> {
  const root = loaded.repo.path
  const agents = await Promise.all(
    projectAgentIds(loaded).map(async (agentId) => {
      const relativePath =
        loaded.routing.agents[agentId]?.profile ?? projectAgentProfilePath(agentId)
      const scanned = loaded.scan.profiles.find(
        (profile) => profile.info.relativePath === relativePath
      )
      // Perfil fora de .orca/agents (caminho customizado no roteamento): lido à parte.
      const profile =
        scanned?.info ??
        (await deps.access(
          root,
          false,
          async () => (await readProjectAgentProfile(root, agentId, relativePath)).info
        ))
      return buildProjectAgentView({ agentId, profile, routing: loaded.routing, ctx: loaded.ctx })
    })
  )
  const aliasesUsed = new Set<string>()
  for (const entry of Object.values(loaded.routing.agents)) {
    for (const target of [entry.primary, ...entry.fallback.alternatives]) {
      if (target.accountAlias) {
        aliasesUsed.add(target.accountAlias)
      }
    }
  }
  const accounts = [...loaded.ctx.accounts]
  return {
    repoId: loaded.repo.id,
    projectPath: loaded.repo.path,
    availability: 'ok',
    hostEnvironment: loaded.hostEnvironment,
    projectEnvironment: loaded.projectEnvironment,
    detectedEnvironment: loaded.detectedEnvironment,
    projectState: loaded.projectState,
    ...projectAgentAccountPinState(deps.accountPin, loaded.projectEnvironment),
    hasAgentsDir: loaded.scan.hasAgentsDir,
    routingExists: loaded.scan.routing.raw !== null,
    routingHash: loaded.scan.routing.hash,
    routingErrors: loaded.routingErrors,
    defaultOrchestrator: loaded.routing.defaultOrchestrator,
    agents,
    instructionFiles: loaded.scan.instructionFiles,
    accounts,
    aliasesUsed: [...aliasesUsed].sort(),
    guide: computeProjectAgentGuide({
      projectEnvironment: loaded.projectEnvironment,
      accounts,
      agents,
      defaultOrchestrator: loaded.routing.defaultOrchestrator,
      instructionFiles: loaded.scan.instructionFiles
    })
  }
}
