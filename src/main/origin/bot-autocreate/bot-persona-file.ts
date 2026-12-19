// ORCA-ORIGIN: o que um `.orca/bot/<pasta>/PERSONA.md` diz do bot: o frontmatter YAML (name,
// description e os opcionais bot-name, agent, model e effort), o nome do bot e a alma curta que aponta
// para a persona, como a convenção do ROSTER pede. Só texto: quem lê o disco é bot-persona-scan.

import { BOT_NAME_MAX_LENGTH, isBotAgent, type BotAgent } from '../../../shared/bot-types'
import {
  BotLaunchSchema,
  botLaunchFromChoices,
  type BotLaunch
} from '../../../shared/bots/bot-launch'
import {
  findCatalogModel,
  getAgentSessionOptionLaunchCatalog
} from '../../../shared/agent-session/options/agent-session-option-catalog'
import { BOT_PURPOSE_MAX_LENGTH } from '../../../shared/bots/bot-proposal'
import { parseWslUncPath } from '../../../shared/file-access/wsl-paths'
import { sliceAtCodeUnitLimit } from '../../../shared/text/surrogate-safe-text-slice'

export const PERSONA_FILE_NAME = 'PERSONA.md'
export const PERSONA_FOLDER = ['.orca', 'bot'] as const

/** Os campos de um frontmatter YAML de primeiro nível, como texto. Aceita escalares simples, entre
 *  aspas e em bloco (`>` e `|`); o resto do YAML não aparece nas personas e é ignorado. */
export function parsePersonaFrontmatter(source: string): Record<string, string> {
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (lines[0]?.trim() !== '---') {
    return {}
  }
  const end = lines.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line))
  if (end === -1) {
    return {}
  }
  const fields: Record<string, string> = {}
  const body = lines.slice(1, end)
  for (let index = 0; index < body.length; index += 1) {
    const match = /^([A-Za-z][\w-]*)\s*:(.*)$/.exec(body[index] ?? '')
    if (!match) {
      continue
    }
    const [, key, rawValue] = match
    const value = rawValue.trim()
    const continued: string[] = []
    while (index + 1 < body.length && /^(\s+\S|\s*$)/.test(body[index + 1] ?? '')) {
      index += 1
      continued.push((body[index] ?? '').trim())
    }
    fields[key] = scalarValue(value, continued)
  }
  return fields
}

function scalarValue(value: string, continued: string[]): string {
  if (/^[>|][+-]?$/.test(value)) {
    const lines = trimBlankEdges(continued)
    return value.startsWith('|') ? lines.join('\n') : foldLines(lines)
  }
  if (value.startsWith('"')) {
    const inner = [value, ...continued].join(' ').replace(/^"/, '').replace(/"\s*$/, '')
    return inner.replace(/\\(["\\n])/g, (_all, char: string) => (char === 'n' ? '\n' : char))
  }
  if (value.startsWith("'")) {
    return [value, ...continued]
      .join(' ')
      .replace(/^'/, '')
      .replace(/'\s*$/, '')
      .replace(/''/g, "'")
  }
  const plain = value.replace(/\s+#.*$/, '')
  return foldLines([plain, ...continued].filter(Boolean))
}

function trimBlankEdges(lines: string[]): string[] {
  const first = lines.findIndex((line) => line !== '')
  const last = lines.findLastIndex((line) => line !== '')
  return first === -1 ? [] : lines.slice(first, last + 1)
}

/** Linhas dobradas como o `>` do YAML: uma linha em branco vira quebra de parágrafo. */
function foldLines(lines: string[]): string {
  return lines
    .join('\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\n/g, ' '))
    .join('\n')
    .trim()
}

const oneLine = (value: string): string => value.replace(/\s+/g, ' ').trim()

/** A primeira palavra alfanumérica de um nome ("RDM Rastreamento" → "RDM"). */
export function firstNameWord(name: string | null | undefined): string | null {
  return name?.match(/[\p{L}\p{N}]+/u)?.[0] ?? null
}

function validBotName(value: string | undefined): string | null {
  const name = value ? oneLine(value) : ''
  return name && !/\p{Cc}/u.test(name)
    ? sliceAtCodeUnitLimit(name, BOT_NAME_MAX_LENGTH).trim()
    : null
}

/** O nome do bot: `bot-name` do frontmatter; senão `<prefixo>-<pasta>`, com o prefixo vindo do
 *  Projeto Orca e, sem ele, do repositório. */
export function personaBotName(
  fields: Record<string, string>,
  folder: string,
  projectName: string | null,
  repoName: string | null
): string {
  const explicit = validBotName(fields['bot-name'])
  if (explicit) {
    return explicit
  }
  const prefix = firstNameWord(projectName) ?? firstNameWord(repoName)
  const name = validBotName(prefix ? `${prefix}-${folder}` : folder)
  return name ?? sliceAtCodeUnitLimit(folder, BOT_NAME_MAX_LENGTH)
}

/** O caminho como o agente do bot o vê: num projeto no WSL, `/home/...`, não `\\wsl.localhost\...`. */
export function personaAgentPath(nativePath: string): string {
  return parseWslUncPath(nativePath)?.linuxPath ?? nativePath
}

/** A primeira frase de um texto, numa linha. */
export function firstSentence(value: string): string {
  const flat = oneLine(value)
  const match = /^.*?[.!?](?=\s|$)/u.exec(flat)
  return match ? match[0] : flat
}

export function personaSoulPointer(agentPath: string): string {
  return `Before any work, read and follow ${agentPath}.`
}

/** A alma curta: a primeira frase da `description`, cortada para caber no campo, e o ponteiro para a
 *  persona. `fits` falso: nem o ponteiro cabe no seed, e o SOUL.md é escrito depois de criar. */
export function personaSoulPurpose(
  description: string | undefined,
  agentPath: string
): { purpose: string; full: string; fits: boolean } {
  const pointer = personaSoulPointer(agentPath)
  const sentence = description ? firstSentence(description) : ''
  const full = sentence ? `${sentence} ${pointer}` : pointer
  if (full.length <= BOT_PURPOSE_MAX_LENGTH) {
    return { purpose: full, full, fits: true }
  }
  const room = BOT_PURPOSE_MAX_LENGTH - pointer.length - 2
  if (room >= 20) {
    const cut = `${sliceAtCodeUnitLimit(sentence, room).trimEnd()}\u2026`
    return { purpose: `${cut} ${pointer}`, full: `${cut} ${pointer}`, fits: true }
  }
  return { purpose: pointer.slice(0, BOT_PURPOSE_MAX_LENGTH), full: pointer, fits: false }
}

export type PersonaAgentSetup = { agent?: BotAgent; launch?: BotLaunch; ignored: string[] }

/** O esforço existe para o agente (e o modelo, quando o catálogo o lista)? Sem catálogo, não há como
 *  conferir e vale. */
export function effortOffered(agent: BotAgent, model: string | undefined, effort: string): boolean {
  const catalog = getAgentSessionOptionLaunchCatalog(agent)
  if (!catalog) {
    return true
  }
  const listed = model ? findCatalogModel(catalog, model) : undefined
  const rows = listed
    ? [listed.options]
    : [...catalog.models.map((row) => row.options), catalog.unknownModelOptions ?? []]
  const kinds = rows.flat().flatMap((option) => (option.id === 'effort' ? [option.kind] : []))
  return kinds.some(
    (kind) =>
      kind.type === 'boolean' ||
      kind.choices.length === 0 ||
      kind.choices.some((choice) => choice.value === effort)
  )
}

function launchOf(model: string | undefined, effort: string | undefined): BotLaunch | undefined {
  const launch = botLaunchFromChoices({ model, options: effort ? { effort } : {} })
  return launch && BotLaunchSchema.safeParse(launch).success ? launch : undefined
}

/** `agent`, `model` e `effort` validados; o que não vale fica de fora e vai em `ignored`. */
export function personaAgentSetup(
  agentValue: string | undefined,
  modelValue: string | undefined,
  effortValue: string | undefined
): PersonaAgentSetup {
  const ignored: string[] = []
  const agentText = agentValue?.trim()
  const agent = agentText && isBotAgent(agentText) ? agentText : undefined
  if (agentText && !agent) {
    ignored.push(`agent: ${agentText}`)
  }
  const model = modelValue?.trim() || undefined
  const effortText = effortValue?.trim() || undefined
  const effort =
    effortText && effortOffered(agent ?? 'claude', model, effortText) ? effortText : undefined
  if (effortText && !effort) {
    ignored.push(`effort: ${effortText}`)
  }
  let launch = model || effort ? launchOf(model, effort) : undefined
  if (!launch && (model || effort)) {
    // Juntos não valem: fica o que vale sozinho, com o modelo na frente.
    const modelOnly = model ? launchOf(model, undefined) : undefined
    const effortOnly = effort ? launchOf(undefined, effort) : undefined
    if (model && !modelOnly) {
      ignored.push(`model: ${model}`)
    }
    if (effort && (!effortOnly || modelOnly)) {
      ignored.push(`effort: ${effort}`)
    }
    launch = modelOnly ?? effortOnly
  }
  return { ...(agent ? { agent } : {}), ...(launch ? { launch } : {}), ignored }
}
