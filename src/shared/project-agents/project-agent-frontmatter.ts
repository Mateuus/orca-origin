// Frontmatter YAML sem round-trip de YAML: o texto original é mantido e só as linhas das chaves
// editadas são trocadas. Campos desconhecidos, listas, blocos, comentários, BOM, CRLF e o corpo
// do perfil permanecem byte a byte (porte de origin-agents/src/lib/frontmatter.ts).

export type ProjectAgentFrontmatterField = {
  key: string
  /** Escalar já sem aspas; null quando o valor é bloco/lista que não interpretamos. */
  value: string | null
  /** Linha inicial (0-based) dentro do frontmatter. */
  line: number
  /** Linhas de continuação (bloco ou lista) da chave. */
  span: number
}

export type ParsedProjectAgentProfile = {
  hasFrontmatter: boolean
  eol: '\n' | '\r\n'
  /** Linhas internas do frontmatter, sem os delimitadores. */
  lines: string[]
  fields: ProjectAgentFrontmatterField[]
  /** Tudo após o delimitador de fechamento, exatamente como estava. */
  body: string
}

const BOM = '﻿'
const KEY_LINE = /^([A-Za-z_][\w.-]*)\s*:(.*)$/

function unquote(raw: string): string | null {
  const value = raw.trim()
  if (value === '' || /^[|>][+-]?\d*$/.test(value)) {
    return null
  }
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(value)
      return typeof parsed === 'string' ? parsed : value.slice(1, -1)
    } catch {
      return value.slice(1, -1)
    }
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'")
  }
  const hash = value.search(/\s#/)
  return hash >= 0 ? value.slice(0, hash).trimEnd() : value
}

function isContinuation(line: string): boolean {
  return /^\s+\S/.test(line) || /^-\s/.test(line) || line.trim() === ''
}

function bodyOffset(source: string, closeLine: number): number {
  let offset = 0
  for (let seen = 0; seen < closeLine + 1 && offset < source.length; seen++) {
    const next = source.indexOf('\n', offset)
    if (next === -1) {
      return source.length
    }
    offset = next + 1
  }
  return offset
}

export function parseProjectAgentProfile(text: string): ParsedProjectAgentProfile {
  const eol: '\n' | '\r\n' = text.includes('\r\n') ? '\r\n' : '\n'
  const source = text.startsWith(BOM) ? text.slice(1) : text
  const all = source.split(/\r?\n/)
  const none = { hasFrontmatter: false, eol, lines: [], fields: [], body: text }
  if (all[0]?.trim() !== '---') {
    return none
  }
  const close = all.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line))
  if (close === -1) {
    return none
  }
  const lines = all.slice(1, close)
  const fields: ProjectAgentFrontmatterField[] = []
  for (let index = 0; index < lines.length; index++) {
    const match = KEY_LINE.exec(lines[index])
    if (!match) {
      continue
    }
    let span = 0
    while (index + span + 1 < lines.length && isContinuation(lines[index + span + 1])) {
      span++
    }
    // Linhas vazias no fim não pertencem à chave.
    while (span > 0 && lines[index + span].trim() === '') {
      span--
    }
    fields.push({ key: match[1], value: span > 0 ? null : unquote(match[2]), line: index, span })
    index += span
  }
  const bomLength = text.length - source.length
  return {
    hasFrontmatter: true,
    eol,
    lines,
    fields,
    body: text.slice(bomLength + bodyOffset(source, close))
  }
}

export function projectAgentFrontmatterValue(
  profile: ParsedProjectAgentProfile,
  key: string
): string | null {
  return profile.fields.find((field) => field.key === key)?.value ?? null
}

function quoteIfNeeded(value: string): string {
  if (value === '') {
    return '""'
  }
  if (
    /^\s|\s$/.test(value) ||
    /[:#\n\r\t"'{}[\],&*!|>%@`]/.test(value) ||
    /^(true|false|yes|no|on|off|null|~|-?\d[\d._]*)$/i.test(value) ||
    value.startsWith('-') ||
    value.startsWith('?')
  ) {
    return JSON.stringify(value)
  }
  return value
}

/**
 * Altera chaves escalares. `undefined` não mexe na chave; uma string troca só a linha da chave
 * (ou acrescenta no fim do frontmatter). Sem mudança efetiva, devolve o texto original.
 */
export function updateProjectAgentFrontmatter(
  text: string,
  changes: Record<string, string | undefined>
): string {
  const profile = parseProjectAgentProfile(text)
  const appended: string[] = []
  const replaced = new Map<number, { span: number; text: string }>()
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) {
      continue
    }
    const field = profile.fields.find((candidate) => candidate.key === key)
    const line = `${key}: ${quoteIfNeeded(value)}`
    if (!field) {
      appended.push(line)
    } else if (field.value !== value) {
      replaced.set(field.line, { span: field.span, text: line })
    }
  }
  if (replaced.size === 0 && appended.length === 0) {
    return text
  }
  const out: string[] = []
  for (let index = 0; index < profile.lines.length; index++) {
    const change = replaced.get(index)
    if (change) {
      out.push(change.text)
      index += change.span
    } else {
      out.push(profile.lines[index])
    }
  }
  out.push(...appended)
  const bom = text.startsWith(BOM) ? BOM : ''
  const header = ['---', ...out, '---'].join(profile.eol)
  if (!profile.hasFrontmatter) {
    return `${bom}${header}${profile.eol}${bom ? text.slice(1) : text}`
  }
  return `${bom}${header}${profile.eol}${profile.body}`
}

/** Troca o corpo (instruções) mantendo o frontmatter byte a byte. */
export function replaceProjectAgentBody(text: string, body: string): string {
  const profile = parseProjectAgentProfile(text)
  if (!profile.hasFrontmatter) {
    return body
  }
  return text.slice(0, text.length - profile.body.length) + body
}
