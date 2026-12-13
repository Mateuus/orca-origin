// ORCA-ORIGIN: estado das categorias da seção Bots (e do filtro por projeto) no store, gravado no estado de UI do perfil.
import type { UISlice, UISliceGet, UISliceSet } from '@/store/slices/ui/ui-slice-contract'
import {
  EMPTY_BOT_CATEGORIES,
  type BotCategoriesState
} from '../../../../shared/origin/bot-categories/bot-categories'

export type BotCategoriesSlice = {
  botCategories: BotCategoriesState
  /** Aplica uma mudança pura; nada é gravado quando ela devolve o mesmo estado. */
  updateBotCategories: (update: (state: BotCategoriesState) => BotCategoriesState) => void
  /** "Mostrar só os bots do projeto aberto". */
  botsProjectScoped: boolean
  setBotsProjectScoped: (scoped: boolean) => void
}

export function createBotCategoriesActions(set: UISliceSet, get: UISliceGet): Partial<UISlice> {
  return {
    botCategories: EMPTY_BOT_CATEGORIES,
    updateBotCategories: (update) => {
      const current = get().botCategories
      const botCategories = update(current)
      if (botCategories === current) {
        return
      }
      set({ botCategories })
      window.api.ui.set({ botCategories }).catch(console.error)
    },
    botsProjectScoped: false,
    setBotsProjectScoped: (botsProjectScoped) => {
      set({ botsProjectScoped })
      window.api.ui.set({ botsProjectScoped }).catch(console.error)
    }
  }
}
