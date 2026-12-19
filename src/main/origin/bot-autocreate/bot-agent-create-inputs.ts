// ORCA-ORIGIN: o que `orca bot create` sem --offer precisa resolver antes de criar: o Projeto Orca (por
// id ou nome), a persona apontada por --persona, quem chamou e a escolha de modelo e esforço.

import { basename, dirname, isAbsolute, join } from 'node:path'
import { tuiAgentDisplayName } from '../../../shared/agent-launch/catalog/tui-agent-display-names'
import { piModelOptionIdRefusal } from '../../../shared/agent-session/options/catalog-providers/agent-session-option-catalog-pi'
import { isBotAgent, type BotAgent } from '../../../shared/bot-types'
import {
  BotLaunchSchema,
  botLaunchFromChoices,
  type BotLaunch
} from '../../../shared/bots/bot-launch'
import {
  isPathInsideOrEqual,
  normalizeRuntimePathForComparison
} from '../../../shared/file-access/cross-platform-path'
import { parseWslUncPath } from '../../../shared/file-access/wsl-paths'
import type { Project } from '../../../shared/project/project-types'
import { botOfSession } from '../../bots/bot-session-tabs'
import { getStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { InvalidArgumentError } from '../../runtime/rpc/core'
import { effortOffered, PERSONA_FILE_NAME, personaAgentPath } from './bot-persona-file'
import {
  type FoundPersona,
  type PersonaCatalog,
  type PersonaRepo,
  personaRepos,
  readPersonaFile
} from './bot-persona-scan'

/** O Projeto Orca por id ou, sem caixa, pelo nome; recusa nome que não existe ou que dois usam. */
export function resolveBotProject(catalog: PersonaCatalog, value: string): Project {
  const projects = catalog.getProjects?.() ?? []
  const byId = projects.find((project) => project.id === value)
  if (byId) {
    return byId
  }
  const wanted = value.trim().toLowerCase()
  const named = projects.filter((project) => project.displayName.trim().toLowerCase() === wanted)
  if (named.length === 1 && named[0]) {
    return named[0]
  }
  throw new InvalidArgumentError(
    named.length > 1
      ? `Mais de um Projeto Orca se chama ${value}; passe o id.`
      : `Nenhum Projeto Orca chamado ${value}. Projetos: ${projects.map((p) => p.displayName).join(', ') || 'nenhum'}.`
  )
}

/** O repositório deste host que contém o caminho, o mais fundo primeiro. */
function repoContaining(catalog: PersonaCatalog, path: string): PersonaRepo | null {
  return (
    personaRepos(catalog)
      .filter((repo) => isPathInsideOrEqual(repo.path, path))
      .toSorted((a, b) => b.path.length - a.path.length)[0] ?? null
  )
}

/** Um agente no WSL passa `/home/...`; o desktop no Windows lê o mesmo arquivo pelo repositório UNC. */
function nativePersonaPath(catalog: PersonaCatalog, path: string): string {
  if (process.platform !== 'win32' || !path.startsWith('/')) {
    return path
  }
  for (const repo of personaRepos(catalog)) {
    const linux = parseWslUncPath(repo.path)?.linuxPath.replace(/\/+$/, '')
    if (linux && path.startsWith(`${linux}/`)) {
      return join(repo.path, ...path.slice(linux.length).split('/').filter(Boolean))
    }
  }
  return path
}

/** A persona que --persona aponta, lida do disco: só um arquivo PERSONA.md, absoluto. */
export async function readRequestedPersona(
  catalog: PersonaCatalog,
  requested: string
): Promise<FoundPersona> {
  const path = nativePersonaPath(catalog, requested)
  if (!isAbsolute(path) || basename(path).toLowerCase() !== PERSONA_FILE_NAME.toLowerCase()) {
    throw new InvalidArgumentError(`--persona recebe o caminho de um arquivo ${PERSONA_FILE_NAME}.`)
  }
  const source = await readPersonaFile(path)
  if (source === null) {
    throw new InvalidArgumentError(
      `Não foi possível ler ${path} neste Orca: precisa ser um ${PERSONA_FILE_NAME} de até 256 KB.`
    )
  }
  const repo = repoContaining(catalog, path)
  return {
    // Fora de um repositório deste host, o prefixo do nome sai só da pasta.
    repo,
    folder: basename(dirname(path)),
    nativePath: path,
    agentPath: personaAgentPath(path),
    key: normalizeRuntimePathForComparison(path),
    source
  }
}

/** Quem pediu, para o aviso: o bot dono do chat, senão o agente da conversa; null quando o host não sabe. */
export function callerAgentLabel(
  runtime: OrcaRuntimeService,
  sessionId: string | undefined,
  pairedDeviceId: string | undefined
): { label: string | null; agent: BotAgent | null } {
  // Um id de sessão só nomeia um chat no próprio host.
  if (!sessionId || pairedDeviceId !== undefined) {
    return { label: null, agent: null }
  }
  const bot = botOfSession(runtime.bots, sessionId)
  const provider = getStructuredAgentSessionHost()?.deps.store.getConversation(sessionId)?.provider
  const agent = provider && isBotAgent(provider) ? provider : null
  return {
    label: bot?.name ?? (provider ? (tuiAgentDisplayName(provider) ?? provider) : null),
    agent: bot?.agent ?? agent
  }
}

/** --model e --effort como escolha do bot; o que não vale recusa, porque veio pedido explicitamente. */
export function requestedLaunch(
  agent: BotAgent | undefined,
  model: string | undefined,
  effort: string | undefined
): BotLaunch | undefined {
  if (!model && !effort) {
    return undefined
  }
  if (effort && !effortOffered(agent ?? 'claude', model, effort)) {
    throw new InvalidArgumentError(`--effort ${effort} não existe para ${agent ?? 'claude'}.`)
  }
  const launch = botLaunchFromChoices({ model, options: effort ? { effort } : {} })
  if (!launch || !BotLaunchSchema.safeParse(launch).success) {
    throw new InvalidArgumentError('Escolha de modelo inválida: confira --model e --effort.')
  }
  const refusal = agent === 'pi' && launch.model ? piModelOptionIdRefusal(launch.model) : undefined
  if (refusal) {
    throw new InvalidArgumentError(refusal)
  }
  return launch
}
