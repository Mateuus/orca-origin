// Estado dos agentes de projeto que pertence ao HOST (nunca ao repositório): apelidos globais e
// vínculos por ambiente, estado local de cada projeto, registros de lançamento e esperas de
// fallback. Fica em `<pasta do perfil do Orca>/project-agents.json`, sem credencial nenhuma.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ProjectAgentSessionView } from '../../shared/project-agents/project-agent-api-types'
import {
  parseProjectAgentAliasMap,
  type ProjectAgentAliasMap
} from '../../shared/project-agents/project-agent-alias-settings'
import { isProjectAgentEnvironment } from '../../shared/project-agents/project-agent-environment'
import type { ProjectAgentCooldown } from '../../shared/project-agents/project-agent-fallback'
import {
  DEFAULT_PROJECT_AGENT_PROJECT_STATE,
  type ProjectAgentProjectState
} from '../../shared/project-agents/project-agent-types'

const STATE_FILE = 'project-agents.json'
const MAX_RECORDS = 200

/** Registro de um lançamento feito pelos agentes de projeto (base da lista de sessões). */
export type ProjectAgentLaunchRecord = Omit<ProjectAgentSessionView, 'liveState'> & {
  worktreeSelector: string
  task: string | null
  /** Momento da última falha já tratada (evita reagir duas vezes ao mesmo erro). */
  lastSignalAt: number | null
}

export type ProjectAgentHostStateData = {
  version: 1
  aliases: ProjectAgentAliasMap
  projects: Record<string, ProjectAgentProjectState>
  launches: ProjectAgentLaunchRecord[]
  cooldowns: ProjectAgentCooldown[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function parseProjects(value: unknown): Record<string, ProjectAgentProjectState> {
  const out: Record<string, ProjectAgentProjectState> = {}
  for (const [repoId, raw] of Object.entries(isRecord(value) ? value : {})) {
    if (!isRecord(raw)) {
      continue
    }
    out[repoId] = {
      defaultEnvironment: isProjectAgentEnvironment(raw.defaultEnvironment)
        ? raw.defaultEnvironment
        : null,
      autoFallback: raw.autoFallback !== false
    }
  }
  return out
}

function emptyState(): ProjectAgentHostStateData {
  return { version: 1, aliases: {}, projects: {}, launches: [], cooldowns: [] }
}

/** Lê o arquivo de estado tolerando ausência e lixo (nunca lança por conteúdo). */
export function parseProjectAgentHostState(raw: string | null): ProjectAgentHostStateData {
  if (raw === null) {
    return emptyState()
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return emptyState()
  }
  if (!isRecord(data)) {
    return emptyState()
  }
  return {
    version: 1,
    aliases: parseProjectAgentAliasMap(data.aliases),
    projects: parseProjects(data.projects),
    // Registros e esperas são do próprio Orca; formas antigas ou estranhas são descartadas.
    launches: Array.isArray(data.launches)
      ? data.launches.filter(
          (entry): entry is ProjectAgentLaunchRecord =>
            isRecord(entry) && typeof entry.recordId === 'string' && isRecord(entry.target)
        )
      : [],
    cooldowns: Array.isArray(data.cooldowns)
      ? data.cooldowns.filter(
          (entry): entry is ProjectAgentCooldown =>
            isRecord(entry) && typeof entry.key === 'string' && typeof entry.until === 'number'
        )
      : []
  }
}

export class ProjectAgentHostState {
  private data: ProjectAgentHostStateData | null = null
  private loading: Promise<ProjectAgentHostStateData> | null = null
  private writing: Promise<void> = Promise.resolve()

  constructor(private readonly directory: string) {}

  get filePath(): string {
    return join(this.directory, STATE_FILE)
  }

  async read(): Promise<ProjectAgentHostStateData> {
    if (this.data) {
      return this.data
    }
    this.loading ??= readFile(this.filePath, 'utf8')
      .then((raw) => parseProjectAgentHostState(raw))
      .catch(() => emptyState())
      .then((data) => {
        this.data = data
        return data
      })
    return this.loading
  }

  /** Aplica uma mudança e grava em série (uma escrita por vez, a última vence). */
  async update(
    change: (data: ProjectAgentHostStateData) => ProjectAgentHostStateData
  ): Promise<ProjectAgentHostStateData> {
    const now = Date.now()
    const next = change(await this.read())
    next.launches = next.launches.slice(-MAX_RECORDS)
    next.cooldowns = next.cooldowns.filter((cooldown) => cooldown.until > now)
    this.data = next
    const text = `${JSON.stringify(next, null, 2)}\n`
    this.writing = this.writing
      .then(() => this.persist(text))
      .catch((error: unknown) => {
        console.warn('[project-agents] falha ao gravar o estado do host:', error)
      })
    await this.writing
    return next
  }

  async projectState(repoId: string): Promise<ProjectAgentProjectState> {
    return (await this.read()).projects[repoId] ?? { ...DEFAULT_PROJECT_AGENT_PROJECT_STATE }
  }

  private async persist(text: string): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true })
    const temp = `${this.filePath}.${process.pid}-${Date.now()}.tmp`
    await writeFile(temp, text, { encoding: 'utf8', mode: 0o600 })
    await rename(temp, this.filePath)
  }
}
