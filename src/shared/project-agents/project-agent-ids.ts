// Nomes de arquivos e identificadores dos agentes de projeto, iguais aos do plugin abandonado
// para que projetos já configurados continuem funcionando.

export const PROJECT_AGENTS_DIR = '.orca/agents'
export const PROJECT_AGENT_ROUTING_FILE = '.orca/agent-routing.json'

/** Maior perfil lido; acima disso o arquivo é listado como ilegível. */
export const PROJECT_AGENT_MAX_PROFILE_BYTES = 1024 * 1024

const AGENT_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i

/** Id = nome do arquivo sem `.md`: sem separador, sem `..`, sem nome reservado do Windows. */
export function isValidProjectAgentId(id: string): boolean {
  return AGENT_ID.test(id) && !id.endsWith('.') && !id.includes('..') && !WINDOWS_RESERVED.test(id)
}

export function projectAgentProfilePath(agentId: string): string {
  return `${PROJECT_AGENTS_DIR}/${agentId}.md`
}

const ALIAS_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

export function isValidProjectAgentAliasName(name: string): boolean {
  return ALIAS_NAME.test(name)
}

/**
 * Caminho relativo seguro dentro do projeto: só `/`, sem absoluto, sem drive, sem `..`. Não basta
 * para escrever (links simbólicos), mas recusa cedo o que nunca deveria chegar ao disco.
 */
export function isSafeProjectRelativePath(relativePath: string): boolean {
  if (!relativePath || relativePath.includes('\\') || relativePath.includes('\0')) {
    return false
  }
  if (relativePath.startsWith('/') || /^[A-Za-z]:/.test(relativePath)) {
    return false
  }
  return relativePath.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}
