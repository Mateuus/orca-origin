import { useAppStoreKey } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: na ordem Manual, soltar um bot sob o cabeçalho de outra categoria o move para ela. O
// arrastar de sempre continua gravando a ordem; aqui só se lê onde o ponteiro soltou.
import { useCallback, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { useAppStore } from '@/store'
import { assignBotCategory } from '../../../../shared/origin/bot-categories/bot-categories'
import { BOT_CATEGORY_HEADER_ATTRIBUTE } from './BotCategoryHeader'
import type { ProjectGroupHeaderDragController } from '@/components/sidebar/worktree-list/drag/project-group-header-drag-contract'

type PointerDownHandler = (event: ReactPointerEvent<HTMLElement>, id: string) => void

/** A categoria da linha logo acima de `y`: um cabeçalho diz a sua ('' é "Sem categoria"); um bot, a
 *  dele, para o caso de o cabeçalho ter saído da janela virtual. Undefined: nada acima. */
function categoryAt(
  list: HTMLElement,
  y: number,
  draggedId: string,
  assignments: Readonly<Record<string, string>>
): string | undefined {
  let found: string | undefined
  const rows = list.querySelectorAll<HTMLElement>(
    `[${BOT_CATEGORY_HEADER_ATTRIBUTE}], [data-bot-sidebar-entry]`
  )
  for (const row of rows) {
    const entryId = row.dataset.botSidebarEntry
    if (entryId === draggedId) {
      continue
    }
    if (row.getBoundingClientRect().top > y) {
      break
    }
    found = entryId === undefined ? (row.dataset.botCategoryId ?? '') : (assignments[entryId] ?? '')
  }
  return found
}

/** O `onPointerDown` de uma linha de bot: o do arrastar de sempre, mais a leitura da categoria. */
export function useBotCategoryDrop(
  listRef: React.RefObject<HTMLElement | null>,
  drag: ProjectGroupHeaderDragController,
  draggable: boolean
): PointerDownHandler {
  const enabled = useAppStoreKey(
    'botCategories',
    (categories) => draggable && categories.categories.length > 0
  )
  const draggingId = drag.state.draggingGroupId
  const { onHandlePointerDown } = drag
  const draggingRef = useRef(draggingId)
  useLayoutEffect(() => {
    draggingRef.current = draggingId
  }, [draggingId])
  return useCallback(
    (event, id) => {
      if (enabled) {
        const release = (end: PointerEvent): void => {
          window.removeEventListener('pointerup', release)
          window.removeEventListener('pointercancel', release)
          // Só um arrastar de verdade (passou do limiar) e solto, não cancelado, muda a categoria.
          const list = listRef.current
          if (end.type !== 'pointerup' || draggingRef.current !== id || !list) {
            return
          }
          const store = useAppStore.getState()
          const target = categoryAt(list, end.clientY, id, store.botCategories.assignments)
          if (target !== undefined) {
            store.updateBotCategories((state) => assignBotCategory(state, id, target || null))
          }
        }
        window.addEventListener('pointerup', release)
        window.addEventListener('pointercancel', release)
      }
      onHandlePointerDown(event, id)
    },
    [enabled, listRef, onHandlePointerDown]
  )
}
