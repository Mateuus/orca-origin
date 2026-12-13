// Brief entregue ao agente no lançamento. O perfil é referenciado pelo caminho (não copiado):
// o agente lê o arquivo atual, e o brief fica pequeno. Porte de origin-agents/src/lib/brief.ts.
import { PROJECT_AGENT_ROUTING_FILE } from './project-agent-ids'
import type { ProjectAgentRole } from './project-agent-types'

export type ProjectAgentHandoff = {
  reason: string
  previousSummary: string
}

export type ProjectAgentBriefInput = {
  agentId: string
  displayName: string | null
  role: ProjectAgentRole
  profilePath: string
  defaultOrchestrator: string | null
  /** Arquivos de instruções do projeto que existem (CLAUDE.md, AGENTS.md...). */
  ruleFiles: string[]
  /** Resumo sem segredo do que foi aplicado. */
  executionSummary: string
  /** Tarefa opcional digitada pelo usuário no lançamento. */
  task?: string
  handoff?: ProjectAgentHandoff
}

const roleLabel = (role: ProjectAgentRole): string =>
  role === 'orchestrator' ? 'orquestrador' : 'especialista'

export function composeProjectAgentBrief(input: ProjectAgentBriefInput): string {
  const name = input.displayName ? `${input.displayName} (${input.agentId})` : input.agentId
  const lines = [
    `Você é o agente "${name}", papel: ${roleLabel(input.role)} deste projeto.`,
    '',
    `Perfil do papel (leia agora e siga integralmente): ${input.profilePath}`,
    `Roteamento dos agentes do projeto: ${PROJECT_AGENT_ROUTING_FILE}`,
    `Orquestrador padrão do projeto: ${input.defaultOrchestrator ?? 'ainda não definido'}`
  ]
  if (input.ruleFiles.length > 0) {
    lines.push(`Regras do projeto a respeitar: ${input.ruleFiles.join(', ')}`)
  }
  lines.push(`Execução aplicada no lançamento: ${input.executionSummary}`)
  if (input.role === 'orchestrator') {
    lines.push(
      '',
      'Os especialistas são iniciados pelo Orca com o roteamento salvo (provedor, modelo e conta por papel); pedir no prompt para "usar uma conta" não aplica autenticação.'
    )
  }
  const task = input.task?.trim()
  if (task) {
    lines.push('', 'Tarefa:', task)
  }
  if (input.handoff) {
    lines.push(
      '',
      'Continuidade (handoff):',
      `- Motivo da troca: ${input.handoff.reason}`,
      `- Configuração anterior: ${input.handoff.previousSummary}`,
      '- Antes de agir: confira o estado real (git status/diff e arquivos), o que já foi feito e as pendências. Não repita ações cujo resultado ficou incerto: verifique primeiro.',
      '- O contexto interno da sessão anterior não é transferido; baseie-se em evidências.'
    )
  }
  return lines.join('\n')
}
