// ORCA-ORIGIN: abre o `.md` de um agente de projeto no editor do Orca (aba fixa, modo edição).
// O editor resolve o arquivo pelo worktree, então funciona igual em projeto local, WSL e remoto.
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import { useAppStore } from '@/store'

export type OpenProjectAgentProfileInput = {
  /** Worktree do projeto em que o arquivo será aberto. */
  worktreeId: string
  /** Caminho do worktree nesse host (`worktree.path`). */
  worktreePath: string
  /** `ProjectAgentProfileInfo.relativePath`, ex.: `.orca/agents/revisor.md`. */
  relativePath: string
}

export function openProjectAgentProfile(input: OpenProjectAgentProfileInput): void {
  const separator =
    input.worktreePath.includes('\\') && !input.worktreePath.includes('/') ? '\\' : '/'
  const parts = input.relativePath.split(/[\\/]/).filter((part) => part !== '' && part !== '.')
  if (parts.includes('..')) {
    throw new Error('Caminho de perfil fora do projeto.')
  }
  const filePath = [input.worktreePath.replace(/[\\/]+$/, ''), ...parts].join(separator)
  useAppStore.getState().openFile(
    {
      filePath,
      relativePath: parts.join('/'),
      worktreeId: input.worktreeId,
      language: detectLanguage(filePath),
      mode: 'edit'
    },
    { preview: false }
  )
}
