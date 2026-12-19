import { useAppStoreKey } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: de onde a UI lê a conta fixada de uma sessão. No chat, do `pinnedAccountId` que o host
// publica no resumo de status; no terminal, do `ORCA_PINNED_ACCOUNT_ID` que o main carimba no
// `launchConfig.agentEnv` do painel (o mesmo que reabre e acorda o agente na mesma conta).

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode
} from 'react'
import type { AppState } from '@/store/types'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { pinnedAccountIdOfEnv } from '../../../../shared/origin/account-pin/agent-account-pin'
import { makePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'

/** A conta em que o chat aberto foi fixado; null = segue a seleção (ou fora de um chat). */
export const SessionPinnedAccountContext = createContext<string | null>(null)

/** Lê só o `pinnedAccountId` do chat: outras mudanças do resumo não re-renderizam ninguém. */
export function useStructuredAgentSessionPinnedAccountId(
  sessionId: string,
  target: RuntimeClientTarget
): string | null {
  const feed = useMemo(() => getStructuredAgentSessionStatusFeed(target), [target])
  useEffect(() => feed.activate(), [feed])
  const subscribe = useCallback(
    (listener: () => void) => feed.subscribeSession(sessionId, listener),
    [feed, sessionId]
  )
  return useSyncExternalStore(
    subscribe,
    () => feed.getSnapshot().get(sessionId)?.pinnedAccountId ?? null,
    () => null
  )
}

/** Envolve o composer de um chat estruturado com a conta em que ele foi fixado. */
export function StructuredSessionPinnedAccountProvider({
  sessionId,
  target,
  children
}: {
  sessionId: string
  target: RuntimeClientTarget
  children: ReactNode
}): React.JSX.Element {
  const accountId = useStructuredAgentSessionPinnedAccountId(sessionId, target)
  return <SessionPinnedAccountContext value={accountId}>{children}</SessionPinnedAccountContext>
}

/** O pin carimbado no launchConfig de um painel, ou de qualquer painel da aba sem `leafId`. */
export function terminalPinnedAccountId(
  state: Pick<AppState, 'agentLaunchConfigByPaneKey'>,
  tabId: string,
  leafId?: string
): string | undefined {
  if (leafId) {
    const entry = state.agentLaunchConfigByPaneKey[makePaneKey(tabId, leafId)]
    return pinnedAccountIdOfEnv(entry?.launchConfig.agentEnv)
  }
  for (const entry of Object.values(state.agentLaunchConfigByPaneKey)) {
    if (entry.identity.tabId === tabId) {
      const pinned = pinnedAccountIdOfEnv(entry.launchConfig.agentEnv)
      if (pinned) {
        return pinned
      }
    }
  }
  return undefined
}

/** A conta fixada do agente de uma aba de terminal; null = sem pin. */
export function useTerminalTabPinnedAccountId(tabId: string | null): string | null {
  return useAppStoreKey('agentLaunchConfigByPaneKey', (entries) =>
    tabId ? (terminalPinnedAccountId({ agentLaunchConfigByPaneKey: entries }, tabId) ?? null) : null
  )
}
