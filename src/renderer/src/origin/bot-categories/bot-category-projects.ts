import { useAppStoreFields } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: o `Project` do workspace aberto, para o "Mostrar só os bots do projeto aberto": o
// mesmo do "Projeto vinculado" do bot (`bot.projectId`) e da seção Projetos, pela regra do seletor
// de projeto dos bots.
import type { AppState } from '@/store/types'

/** O projeto de um repo: o do setup de host e, sem ele, o que lista o repo como fonte. */
export function projectIdForRepo(
  state: Pick<AppState, 'projects' | 'projectHostSetups'>,
  repoId: string
): string | null {
  return (
    state.projectHostSetups.find((setup) => setup.repoId === repoId)?.projectId ??
    state.projects.find((project) => project.sourceRepoIds.includes(repoId))?.id ??
    null
  )
}

/** O projeto do workspace aberto. */
export function useActiveBotScopeProject(): string | null {
  return useAppStoreFields(['activeRepoId', 'projects', 'projectHostSetups'], (s) =>
    s.activeRepoId ? projectIdForRepo(s, s.activeRepoId) : null
  )
}
