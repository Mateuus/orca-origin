import type { Worktree } from '../../../../../shared/worktree/types'
import type { Translate } from '@/i18n/use-translate'

export type ProjectAgentWorktreeOption = { id: string; label: string }

function worktreeName(worktree: Worktree): string {
  const branch = worktree.branch.replace(/^refs\/heads\//, '')
  return worktree.displayName || branch || worktree.path.split(/[\\/]/).pop() || worktree.path
}

/**
 * Onde um agente pode abrir: os worktrees não arquivados do projeto, o principal primeiro. O padrão
 * é o worktree ativo quando ele é deste projeto; senão, o principal.
 */
export function projectAgentLaunchWorktrees(
  t: Translate,
  worktrees: readonly Worktree[],
  activeWorktreeId: string | null
): { options: ProjectAgentWorktreeOption[]; defaultId: string | null } {
  const usable = worktrees
    .filter((worktree) => !worktree.isArchived)
    .sort((left, right) => Number(right.isMainWorktree) - Number(left.isMainWorktree))
  const options = usable.map((worktree) => ({
    id: worktree.id,
    label: worktree.isMainWorktree
      ? t('projectAgents.launch.mainWorktree', '{{name}} (main)', { name: worktreeName(worktree) })
      : worktreeName(worktree)
  }))
  const active = usable.find((worktree) => worktree.id === activeWorktreeId)
  return { options, defaultId: active?.id ?? usable[0]?.id ?? null }
}

/** O worktree onde o `.md` do agente é aberto: o principal, que é onde o snapshot lê os perfis. */
export function projectAgentProfileWorktree(worktrees: readonly Worktree[]): Worktree | null {
  return worktrees.find((worktree) => worktree.isMainWorktree) ?? worktrees[0] ?? null
}
