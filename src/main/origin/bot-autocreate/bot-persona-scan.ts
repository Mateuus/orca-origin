// ORCA-ORIGIN: as personas `<raiz do repositório>/.orca/bot/<pasta>/PERSONA.md` dos repositórios que este
// runtime possui (no desktop, os locais, inclusive os de `\\wsl.localhost\...`; no orcad de um host WSL,
// os dele). Lê só nomes de pasta e o PERSONA.md de cada uma; nada de .env, credencial ou outro arquivo.

import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import type { Project, ProjectHostSetup } from '../../../shared/project/project-types'
import type { Repo } from '../../../shared/repository/repo-types'
import {
  PERSONA_FILE_NAME,
  PERSONA_FOLDER,
  parsePersonaFrontmatter,
  personaAgentPath
} from './bot-persona-file'

/** Uma persona maior que isso não é lida. */
const PERSONA_MAX_BYTES = 256 * 1024
/** Pastas lidas por repositório, para um `.orca/bot` gigante não travar a varredura. */
const PERSONA_FOLDERS_MAX = 100

export type PersonaRepo = {
  repoId: string
  path: string
  displayName: string
  projectId: string | null
  projectName: string | null
}

export type FoundPersona = {
  /** Null para um --persona fora dos repositórios deste host. */
  repo: PersonaRepo | null
  folder: string
  /** O caminho como este host o lê. */
  nativePath: string
  /** O caminho como o agente do bot o vê. */
  agentPath: string
  /** Chave do estado: o caminho normalizado. */
  key: string
  /** Null quando o arquivo não pôde ser lido. */
  source: string | null
}

export type PersonaCatalog = {
  getRepos: () => readonly Repo[]
  getProjects?: () => readonly Project[]
  getProjectHostSetups?: () => readonly ProjectHostSetup[]
}

function isLocalRepo(repo: Repo): boolean {
  return !repo.connectionId && (!repo.executionHostId || repo.executionHostId === 'local')
}

/** O Projeto Orca de um repositório: o do setup do host e, sem ele, o que o lista como fonte. */
export function projectOfRepo(catalog: PersonaCatalog, repoId: string): Project | null {
  const projects = catalog.getProjects?.() ?? []
  const setupProject = catalog.getProjectHostSetups?.().find((setup) => setup.repoId === repoId)
  return (
    (setupProject && projects.find((project) => project.id === setupProject.projectId)) ??
    projects.find((project) => project.sourceRepoIds.includes(repoId)) ??
    null
  )
}

/** Os repositórios deste runtime, um por caminho. */
export function personaRepos(catalog: PersonaCatalog): PersonaRepo[] {
  const seen = new Set<string>()
  const repos: PersonaRepo[] = []
  for (const repo of catalog.getRepos()) {
    const key = normalizeRuntimePathForComparison(repo.path)
    if (!repo.path || !isLocalRepo(repo) || seen.has(key)) {
      continue
    }
    seen.add(key)
    const project = projectOfRepo(catalog, repo.id)
    repos.push({
      repoId: repo.id,
      path: repo.path,
      displayName: repo.displayName,
      projectId: project?.id ?? null,
      projectName: project?.displayName ?? null
    })
  }
  return repos
}

/** O texto de um PERSONA.md, ou null quando não é um arquivo legível dentro do limite. */
export async function readPersonaFile(path: string): Promise<string | null> {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile() || info.size > PERSONA_MAX_BYTES) {
    return null
  }
  return readFile(path, 'utf8').catch(() => null)
}

export function personaOf(repo: PersonaRepo, folder: string, source: string | null): FoundPersona {
  const nativePath = join(repo.path, ...PERSONA_FOLDER, folder, PERSONA_FILE_NAME)
  return {
    repo,
    folder,
    nativePath,
    agentPath: personaAgentPath(nativePath),
    key: normalizeRuntimePathForComparison(nativePath),
    source
  }
}

/** As personas de um repositório. Arquivos soltos (como o ROSTER.md) e links simbólicos não são bots. */
export async function scanRepoPersonas(repo: PersonaRepo): Promise<FoundPersona[]> {
  const root = join(repo.path, ...PERSONA_FOLDER)
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const folders = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .toSorted()
    .slice(0, PERSONA_FOLDERS_MAX)
  const found: FoundPersona[] = []
  for (const folder of folders) {
    const path = join(root, folder, PERSONA_FILE_NAME)
    const info = await stat(path).catch(() => null)
    // Pasta sem PERSONA.md não é bot; nada a dizer dela.
    if (!info) {
      continue
    }
    found.push(personaOf(repo, folder, await readPersonaFile(path)))
  }
  return found
}

export function personaFields(persona: FoundPersona): Record<string, string> {
  return persona.source === null ? {} : parsePersonaFrontmatter(persona.source)
}
