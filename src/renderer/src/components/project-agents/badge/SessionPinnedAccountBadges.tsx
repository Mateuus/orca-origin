// ORCA-ORIGIN: o selo da conta fixada ligado ao `pinnedAccountId` de feat/account, nos dois lugares
// onde uma sessão aparece: o composer do chat e a aba do terminal. Sem pin, não desenha nada.
import React, { useContext } from 'react'
import { usePinnedAccountDisplay } from '@/origin/account-pin/pinned-account-display'
import {
  SessionPinnedAccountContext,
  useTerminalTabPinnedAccountId
} from '@/origin/account-pin/session-pinned-account'
import { PinnedAccountBadge } from './PinnedAccountBadge'

function ConnectedPinnedAccountBadge({
  accountId,
  placement
}: {
  accountId: string | null
  placement: 'toolbar' | 'tab'
}): React.JSX.Element | null {
  const display = usePinnedAccountDisplay(accountId)
  if (!display) {
    return null
  }
  return (
    <PinnedAccountBadge
      accountId={display.accountId}
      label={display.label}
      provider={display.provider ?? undefined}
      placement={placement}
    />
  )
}

/** No composer do chat, antes do seletor de modelo. */
export function ChatPinnedAccountBadge(): React.JSX.Element | null {
  const accountId = useContext(SessionPinnedAccountContext)
  return <ConnectedPinnedAccountBadge accountId={accountId} placement="toolbar" />
}

/** No rótulo da aba de um terminal cujo agente foi lançado com conta fixada. */
export function TerminalTabPinnedAccountBadge({
  tabId
}: {
  tabId: string
}): React.JSX.Element | null {
  const accountId = useTerminalTabPinnedAccountId(tabId)
  return <ConnectedPinnedAccountBadge accountId={accountId} placement="tab" />
}
