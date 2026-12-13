// Ler, salvar, criar e excluir perfis de agente e mexer no roteamento. Toda escrita compara o
// hash que a UI leu com o atual (conflito = nada escrito); o .md só é apagado com hash igual e
// caminho dentro do projeto.
import type {
  ProjectAgentProfileDocument,
  ProjectAgentWriteResult
} from '../../shared/project-agents/project-agent-api-types'
import {
  parseProjectAgentProfile,
  replaceProjectAgentBody,
  updateProjectAgentFrontmatter
} from '../../shared/project-agents/project-agent-frontmatter'
import {
  isSafeProjectRelativePath,
  PROJECT_AGENT_ROUTING_FILE,
  projectAgentProfilePath
} from '../../shared/project-agents/project-agent-ids'
import {
  parseProjectAgentRouting,
  serializeProjectAgentRouting
} from '../../shared/project-agents/project-agent-routing'
import type { ProjectAgentRouting } from '../../shared/project-agents/project-agent-types'
import { readProjectAgentProfile } from './project-agent-discovery'
import {
  deleteProjectFileChecked,
  ProjectAgentConflictError,
  projectAgentContentHash,
  readProjectFile,
  writeProjectFileChecked
} from './project-agent-files'
import { routingForAgent } from './project-agent-views'

async function readRouting(root: string): Promise<{ raw: string | null; hash: string | null }> {
  const raw = await readProjectFile(root, PROJECT_AGENT_ROUTING_FILE)
  return { raw, hash: raw === null ? null : projectAgentContentHash(raw) }
}

function assertRoutingHash(current: string | null, expected: string | null): void {
  if (current !== expected) {
    throw new ProjectAgentConflictError(
      `${PROJECT_AGENT_ROUTING_FILE} mudou desde a última leitura. Recarregue antes de salvar.`
    )
  }
}

function checkedEntry(agentId: string, entry: ProjectAgentRouting): ProjectAgentRouting {
  const profile = entry.profile || projectAgentProfilePath(agentId)
  if (!isSafeProjectRelativePath(profile) || !profile.toLowerCase().endsWith('.md')) {
    throw new Error(`Caminho de perfil inválido: ${profile}`)
  }
  return { ...entry, profile }
}

export async function readProjectAgentDocument(
  root: string,
  agentId: string
): Promise<ProjectAgentProfileDocument> {
  const routingFile = await readRouting(root)
  const { routing } = parseProjectAgentRouting(routingFile.raw)
  const relativePath = routing.agents[agentId]?.profile ?? projectAgentProfilePath(agentId)
  const { info, text } = await readProjectAgentProfile(root, agentId, relativePath)
  const { entry, saved } = routingForAgent(routing, agentId, info)
  return {
    agentId,
    profile: info,
    text: text ?? '',
    body: text === null ? '' : parseProjectAgentProfile(text).body,
    routing: entry,
    routingSaved: saved,
    routingHash: routingFile.hash
  }
}

async function writeRoutingEntry(
  root: string,
  agentId: string,
  entry: ProjectAgentRouting,
  expectedHash: string | null
): Promise<string> {
  const current = await readRouting(root)
  assertRoutingHash(current.hash, expectedHash)
  const { routing } = parseProjectAgentRouting(current.raw)
  routing.agents[agentId] = checkedEntry(agentId, entry)
  if (routing.defaultOrchestrator === agentId && entry.role !== 'orchestrator') {
    routing.defaultOrchestrator = null
  }
  return writeProjectFileChecked(
    root,
    PROJECT_AGENT_ROUTING_FILE,
    expectedHash,
    serializeProjectAgentRouting(routing)
  )
}

function profileText(
  existing: string,
  change: { name?: string; description?: string; body?: string }
): string {
  let text = updateProjectAgentFrontmatter(existing, {
    name: change.name,
    description: change.description
  })
  if (change.body !== undefined) {
    const eol = text.includes('\r\n') ? '\r\n' : '\n'
    const body =
      change.body.startsWith('\n') || change.body.startsWith('\r\n')
        ? change.body
        : `${eol}${change.body}`
    text = replaceProjectAgentBody(text, body.endsWith('\n') ? body : `${body}${eol}`)
  }
  return text
}

export async function saveProjectAgent(
  root: string,
  input: {
    agentId: string
    profile?: { name?: string; description?: string; body?: string; expectedHash: string }
    routing?: { entry: ProjectAgentRouting; expectedHash: string | null }
  }
): Promise<ProjectAgentWriteResult> {
  let profileHash: string | null = null
  let routingHash: string | null = null
  if (input.profile) {
    const relativePath =
      input.routing?.entry.profile ??
      parseProjectAgentRouting((await readRouting(root)).raw).routing.agents[input.agentId]
        ?.profile ??
      projectAgentProfilePath(input.agentId)
    const existing = await readProjectFile(root, relativePath)
    if (existing === null) {
      throw new ProjectAgentConflictError(`O perfil ${relativePath} não existe mais.`)
    }
    profileHash = await writeProjectFileChecked(
      root,
      relativePath,
      input.profile.expectedHash,
      profileText(existing, input.profile)
    )
  }
  if (input.routing) {
    routingHash = await writeRoutingEntry(
      root,
      input.agentId,
      input.routing.entry,
      input.routing.expectedHash
    )
  }
  return { profileHash, routingHash }
}

export async function createProjectAgent(
  root: string,
  input: {
    agentId: string
    name?: string
    description?: string
    body?: string
    routing?: ProjectAgentRouting
    expectedRoutingHash?: string | null
  }
): Promise<ProjectAgentWriteResult> {
  const relativePath = projectAgentProfilePath(input.agentId)
  const base = `---\nname: ${input.agentId}\n---\n\n`
  const text = profileText(base, input)
  // `null`: o arquivo não pode existir; um perfil com esse id nunca é sobrescrito.
  const profileHash = await writeProjectFileChecked(root, relativePath, null, text)
  const routingHash = input.routing
    ? await writeRoutingEntry(
        root,
        input.agentId,
        { ...input.routing, profile: relativePath },
        input.expectedRoutingHash ?? (await readRouting(root)).hash
      )
    : null
  return { profileHash, routingHash }
}

export async function deleteProjectAgent(
  root: string,
  input: { agentId: string; profileHash: string | null; routingHash: string | null }
): Promise<{ deletedProfile: string | null }> {
  const current = await readRouting(root)
  assertRoutingHash(current.hash, input.routingHash)
  const { routing } = parseProjectAgentRouting(current.raw)
  const relativePath =
    routing.agents[input.agentId]?.profile ?? projectAgentProfilePath(input.agentId)
  // Confere caminho e hash do perfil antes de mexer em qualquer arquivo.
  const profile = await readProjectFile(root, relativePath)
  const profileHash = profile === null ? null : projectAgentContentHash(profile)
  if (profileHash !== input.profileHash) {
    throw new ProjectAgentConflictError(
      `${relativePath} mudou desde a última leitura. Recarregue antes de excluir.`
    )
  }
  if (routing.agents[input.agentId] || routing.defaultOrchestrator === input.agentId) {
    delete routing.agents[input.agentId]
    if (routing.defaultOrchestrator === input.agentId) {
      routing.defaultOrchestrator = null
    }
    await writeProjectFileChecked(
      root,
      PROJECT_AGENT_ROUTING_FILE,
      current.hash,
      serializeProjectAgentRouting(routing)
    )
  }
  if (profile !== null && input.profileHash !== null) {
    await deleteProjectFileChecked(root, relativePath, input.profileHash)
  }
  return { deletedProfile: profile === null ? null : relativePath }
}

/** Define (ou limpa) o orquestrador padrão; agente sem roteamento entra com o derivado do perfil. */
export async function setProjectAgentOrchestrator(
  root: string,
  agentId: string | null,
  expectedHash: string | null | undefined
): Promise<string> {
  const current = await readRouting(root)
  if (expectedHash !== undefined) {
    assertRoutingHash(current.hash, expectedHash)
  }
  const { routing } = parseProjectAgentRouting(current.raw)
  if (agentId !== null) {
    if (!routing.agents[agentId]) {
      const { info } = await readProjectAgentProfile(root, agentId)
      if (!info.exists) {
        throw new Error(`O agente "${agentId}" não tem perfil nem roteamento.`)
      }
      routing.agents[agentId] = routingForAgent(routing, agentId, info).entry
    }
    routing.agents[agentId] = { ...routing.agents[agentId], role: 'orchestrator' }
  }
  routing.defaultOrchestrator = agentId
  return writeProjectFileChecked(
    root,
    PROJECT_AGENT_ROUTING_FILE,
    current.hash,
    serializeProjectAgentRouting(routing)
  )
}
