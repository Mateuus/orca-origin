// Bloco gerenciado nas instruções do projeto (CLAUDE.md, AGENTS.md, GEMINI.md): o único trecho
// desses arquivos que o Orca escreve. O resto do arquivo é do usuário e fica byte a byte.
import {
  PROJECT_AGENT_ROUTING_FILE,
  PROJECT_AGENTS_DIR,
  projectAgentProfilePath
} from './project-agent-ids'
import type { ProjectAgentRoutingFile } from './project-agent-types'

// Mesmos marcadores do plugin: um projeto configurado por ele é atualizado no lugar, sem duplicar.
export const PROJECT_AGENT_BLOCK_BEGIN = '<!-- origin-agents:begin -->'
export const PROJECT_AGENT_BLOCK_END = '<!-- origin-agents:end -->'

/** Arquivo de entrada e quem o lê nativamente. */
export const PROJECT_AGENT_INSTRUCTION_FILES: readonly { path: string; readBy: string[] }[] = [
  { path: 'CLAUDE.md', readBy: ['claude'] },
  { path: 'AGENTS.md', readBy: ['codex'] },
  { path: 'GEMINI.md', readBy: ['gemini'] }
]

export function composeProjectAgentBlock(routing: ProjectAgentRoutingFile): string {
  const orchestrator = routing.defaultOrchestrator
  const profile = orchestrator
    ? (routing.agents[orchestrator]?.profile ?? projectAgentProfilePath(orchestrator))
    : null
  return [
    PROJECT_AGENT_BLOCK_BEGIN,
    '## Project agents',
    '',
    'Este bloco é mantido pelo Orca (Project agents); edite pela tela de agentes, não à mão.',
    '',
    `- Perfis dos agentes: \`${PROJECT_AGENTS_DIR}/\`. Roteamento (provedor, modelo, conta por apelido): \`${PROJECT_AGENT_ROUTING_FILE}\`.`,
    orchestrator
      ? `- Orquestrador padrão: \`${orchestrator}\` (perfil \`${profile}\`). Uma sessão nova sem papel atribuído assume esse papel.`
      : '- Orquestrador padrão: ainda não definido. Sem papel atribuído, trabalhe como agente geral e não coordene workers.',
    '- Uma sessão iniciada com papel explícito (brief do Orca) segue esse papel. Um worker nunca assume a função de orquestrador.',
    '- A conta de cada agente é aplicada pelo Orca no lançamento. Escrever no prompt para "usar a conta X" não muda a autenticação.',
    PROJECT_AGENT_BLOCK_END
  ].join('\n')
}

/** Insere ou substitui o bloco; idempotente (aplicar duas vezes dá os mesmos bytes). */
export function upsertProjectAgentBlock(existing: string | null, block: string): string {
  if (existing === null) {
    return `${block}\n`
  }
  const eol = existing.includes('\r\n') ? '\r\n' : '\n'
  const normalized = block.split('\n').join(eol)
  const start = existing.indexOf(PROJECT_AGENT_BLOCK_BEGIN)
  const end = start !== -1 ? existing.indexOf(PROJECT_AGENT_BLOCK_END, start) : -1
  if (start !== -1 && end > start) {
    return (
      existing.slice(0, start) + normalized + existing.slice(end + PROJECT_AGENT_BLOCK_END.length)
    )
  }
  const separator = existing === '' ? '' : existing.endsWith(eol) ? eol : `${eol}${eol}`
  return `${existing}${separator}${normalized}${eol}`
}

export function hasProjectAgentBlock(text: string | null): boolean {
  return text !== null && text.includes(PROJECT_AGENT_BLOCK_BEGIN)
}
