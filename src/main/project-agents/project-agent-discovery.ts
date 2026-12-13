// Descoberta somente leitura dos agentes de um projeto: perfis `.orca/agents/*.md`, o
// roteamento e os arquivos de instruções. Nunca executa nada do projeto.
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  ProjectAgentInstructionFile,
  ProjectAgentProfileInfo
} from '../../shared/project-agents/project-agent-api-types'
import {
  parseProjectAgentProfile,
  projectAgentFrontmatterValue
} from '../../shared/project-agents/project-agent-frontmatter'
import {
  isValidProjectAgentId,
  PROJECT_AGENT_MAX_PROFILE_BYTES,
  PROJECT_AGENT_ROUTING_FILE,
  PROJECT_AGENTS_DIR,
  projectAgentProfilePath
} from '../../shared/project-agents/project-agent-ids'
import {
  hasProjectAgentBlock,
  PROJECT_AGENT_INSTRUCTION_FILES
} from '../../shared/project-agents/project-agent-managed-block'
import {
  projectAgentContentHash,
  readProjectFile,
  resolveInsideProject
} from './project-agent-files'

export type ProjectAgentScan = {
  hasAgentsDir: boolean
  profiles: { id: string; info: ProjectAgentProfileInfo }[]
  routing: { raw: string | null; hash: string | null }
  instructionFiles: ProjectAgentInstructionFile[]
}

function emptyProfile(root: string, agentId: string): ProjectAgentProfileInfo {
  const relativePath = projectAgentProfilePath(agentId)
  return {
    relativePath,
    absolutePath: resolveInsideProject(root, relativePath),
    exists: false,
    hash: null,
    name: null,
    description: null,
    modelHint: null,
    fields: [],
    bodyPreview: '',
    bodyLength: 0
  }
}

/** Perfil de um agente (lido do caminho do roteamento quando houver, senão do padrão). */
export async function readProjectAgentProfile(
  root: string,
  agentId: string,
  relativePath = projectAgentProfilePath(agentId)
): Promise<{ info: ProjectAgentProfileInfo; text: string | null }> {
  const base = { ...emptyProfile(root, agentId), relativePath }
  try {
    base.absolutePath = resolveInsideProject(root, relativePath)
    const text = await readProjectFile(root, relativePath, PROJECT_AGENT_MAX_PROFILE_BYTES)
    if (text === null) {
      return { info: base, text: null }
    }
    const parsed = parseProjectAgentProfile(text)
    const body = parsed.body.trim()
    return {
      text,
      info: {
        ...base,
        exists: true,
        hash: projectAgentContentHash(text),
        name: projectAgentFrontmatterValue(parsed, 'name'),
        description: projectAgentFrontmatterValue(parsed, 'description'),
        modelHint: projectAgentFrontmatterValue(parsed, 'model'),
        fields: parsed.fields.map(({ key, value }) => ({ key, value })),
        bodyPreview: body.slice(0, 600),
        bodyLength: body.length
      }
    }
  } catch (error) {
    return {
      info: { ...base, error: error instanceof Error ? error.message : String(error) },
      text: null
    }
  }
}

async function listProfileIds(root: string): Promise<{ exists: boolean; ids: string[] }> {
  try {
    const entries = await readdir(join(root, ...PROJECT_AGENTS_DIR.split('/')), {
      withFileTypes: true
    })
    const ids = entries
      .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && /\.md$/i.test(entry.name))
      .map((entry) => entry.name.slice(0, -3))
      .filter(isValidProjectAgentId)
      .sort((a, b) => a.localeCompare(b))
    return { exists: true, ids }
  } catch {
    return { exists: false, ids: [] }
  }
}

export async function scanProjectAgents(root: string): Promise<ProjectAgentScan> {
  const listed = await listProfileIds(root)
  const profiles = await Promise.all(
    listed.ids.map(async (id) => ({ id, info: (await readProjectAgentProfile(root, id)).info }))
  )
  const raw = await readProjectFile(root, PROJECT_AGENT_ROUTING_FILE).catch(() => null)
  const instructionFiles = await Promise.all(
    PROJECT_AGENT_INSTRUCTION_FILES.map(async (entry) => {
      const text = await readProjectFile(root, entry.path).catch(() => null)
      return {
        path: entry.path,
        readBy: entry.readBy,
        exists: text !== null,
        hasManagedBlock: hasProjectAgentBlock(text),
        hash: text === null ? null : projectAgentContentHash(text)
      }
    })
  )
  return {
    hasAgentsDir: listed.exists,
    profiles,
    routing: { raw, hash: raw === null ? null : projectAgentContentHash(raw) },
    instructionFiles
  }
}
