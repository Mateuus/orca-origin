// ORCA-ORIGIN: quem abre o diálogo de nome de categoria (o + da seção, o menu do bot e o da categoria)
// sem passar callbacks pela lista virtual inteira.
import { useSyncExternalStore } from 'react'

export type BotCategoryNameRequest =
  | { mode: 'create'; /** Bot que entra na categoria nova. */ assignEntryKey?: string }
  | { mode: 'rename'; categoryId: string; name: string }

let current: BotCategoryNameRequest | null = null
const listeners = new Set<() => void>()

function publish(next: BotCategoryNameRequest | null): void {
  current = next
  listeners.forEach((listener) => listener())
}

export const openBotCategoryNameDialog = (request: BotCategoryNameRequest): void => publish(request)
export const closeBotCategoryNameDialog = (): void => publish(null)

export function useBotCategoryNameRequest(): BotCategoryNameRequest | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
    () => null
  )
}
