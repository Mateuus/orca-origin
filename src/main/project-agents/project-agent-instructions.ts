// "Configurar instruções": mantém o bloco gerenciado em CLAUDE.md, AGENTS.md e GEMINI.md. Prévia
// primeiro; aplicar recusa se algum arquivo mudou desde a prévia. Arquivo ausente só é criado
// se o usuário pedir. Fora do bloco, nenhum byte do usuário muda.
import type { ProjectAgentInstructionChange } from '../../shared/project-agents/project-agent-api-types'
import {
  composeProjectAgentBlock,
  hasProjectAgentBlock,
  PROJECT_AGENT_INSTRUCTION_FILES,
  upsertProjectAgentBlock
} from '../../shared/project-agents/project-agent-managed-block'
import { PROJECT_AGENT_ROUTING_FILE } from '../../shared/project-agents/project-agent-ids'
import { parseProjectAgentRouting } from '../../shared/project-agents/project-agent-routing'
import {
  ProjectAgentConflictError,
  projectAgentContentHash,
  readProjectFile,
  writeProjectFileChecked
} from './project-agent-files'

function summaryFor(current: string | null, next: string, readBy: string[]): string {
  if (current === null) {
    return `Criar com o bloco gerenciado (lido por ${readBy.join(', ')}).`
  }
  if (current === next) {
    return 'Bloco gerenciado já atualizado.'
  }
  return hasProjectAgentBlock(current)
    ? 'Atualizar só o bloco gerenciado.'
    : 'Acrescentar o bloco gerenciado no fim; o resto do arquivo fica intacto.'
}

export async function planProjectAgentInstructions(
  root: string,
  createMissingFiles: boolean
): Promise<ProjectAgentInstructionChange[]> {
  const { routing } = parseProjectAgentRouting(
    await readProjectFile(root, PROJECT_AGENT_ROUTING_FILE)
  )
  const block = composeProjectAgentBlock(routing)
  const changes: ProjectAgentInstructionChange[] = []
  for (const entry of PROJECT_AGENT_INSTRUCTION_FILES) {
    const current = await readProjectFile(root, entry.path)
    if (current === null && !createMissingFiles) {
      continue
    }
    const next = upsertProjectAgentBlock(current, block)
    changes.push({
      path: entry.path,
      action: current === null ? 'create' : current === next ? 'unchanged' : 'update',
      summary: summaryFor(current, next, entry.readBy),
      currentHash: current === null ? null : projectAgentContentHash(current),
      preview: next
    })
  }
  return changes
}

/** Aplica o plano refeito agora, só se cada arquivo ainda tem o hash da prévia. */
export async function applyProjectAgentInstructions(
  root: string,
  createMissingFiles: boolean,
  expected: readonly { path: string; hash: string | null }[]
): Promise<string[]> {
  const changes = await planProjectAgentInstructions(root, createMissingFiles)
  for (const change of changes) {
    const seen = expected.find((entry) => entry.path === change.path)
    if (change.action !== 'unchanged' && (!seen || seen.hash !== change.currentHash)) {
      throw new ProjectAgentConflictError(
        `${change.path} mudou desde a prévia. Gere a prévia de novo.`
      )
    }
  }
  const written: string[] = []
  for (const change of changes) {
    if (change.action === 'unchanged') {
      continue
    }
    await writeProjectFileChecked(root, change.path, change.currentHash, change.preview)
    written.push(change.path)
  }
  return written
}
