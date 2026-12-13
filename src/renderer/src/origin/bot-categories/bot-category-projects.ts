// ORCA-ORIGIN: as categorias da seção Bots se ligam ao `Project` do Orca, o mesmo do "Projeto
// vinculado" do bot (`bot.projectId`) e da seção Projetos. O workspace aberto diz o seu repo; daqui
// sai o projeto desse repo, pela mesma regra do seletor de projeto dos bots.
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { migrateBotCategoryRepos } from '../../../../shared/origin/bot-categories/bot-categories'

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
  return useAppStore((s) => (s.activeRepoId ? projectIdForRepo(s, s.activeRepoId) : null))
}

/** Categorias salvas com o vínculo antigo, por repo, passam para o projeto quando ele resolve. */
export function useBotCategoryRepoMigration(): void {
  const state = useAppStore((s) => s.botCategories)
  const projects = useAppStore((s) => s.projects)
  const setups = useAppStore((s) => s.projectHostSetups)
  const update = useAppStore((s) => s.updateBotCategories)
  const pending = state.categories.some((category) => category.repoId)
  useEffect(() => {
    if (pending) {
      update((current) =>
        migrateBotCategoryRepos(current, (repoId) =>
          projectIdForRepo({ projects, projectHostSetups: setups }, repoId)
        )
      )
    }
  }, [pending, projects, setups, update])
}
