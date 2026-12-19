import { useAppStoreKey } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: o que o selo de conta fixada mostra. O rótulo sai da lista de contas gerenciadas
// deste Orca: o nome dado pelo usuário ou o e-mail, nunca caminho de perfil nem credencial.

import { useMemo } from 'react'
import { getManagedAccountDisplayName } from '../../../../shared/agent-accounts/managed-account-display-names'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'

export type PinnedAccountProvider = 'claude' | 'codex'

/** `label: null` = a conta fixada não está mais entre as contas gerenciadas (indisponível). */
export type PinnedAccountDisplay = {
  accountId: string
  label: string | null
  provider: PinnedAccountProvider | null
}

type AccountSettings = Pick<
  GlobalSettings,
  'claudeManagedAccounts' | 'codexManagedAccounts' | 'managedAccountDisplayNames'
>

export function pinnedAccountDisplay(
  settings: Partial<AccountSettings> | null | undefined,
  accountId: string
): PinnedAccountDisplay {
  const lists: [PinnedAccountProvider, readonly { id: string; email: string }[] | undefined][] = [
    ['claude', settings?.claudeManagedAccounts],
    ['codex', settings?.codexManagedAccounts]
  ]
  for (const [provider, accounts] of lists) {
    const account = accounts?.find((entry) => entry.id === accountId)
    if (account) {
      const name = getManagedAccountDisplayName(
        settings?.managedAccountDisplayNames,
        provider,
        accountId
      )
      return { accountId, label: name ?? account.email, provider }
    }
  }
  return { accountId, label: null, provider: null }
}

/** Relê só quando o rótulo dessa conta muda, não a cada escrita nas configurações. */
export function usePinnedAccountDisplay(accountId: string | null): PinnedAccountDisplay | null {
  const key = useAppStoreKey('settings', (settings) => {
    if (!accountId) {
      return null
    }
    const display = pinnedAccountDisplay(settings, accountId)
    return JSON.stringify([display.provider, display.label])
  })
  return useMemo(() => {
    if (!accountId || key === null) {
      return null
    }
    const [provider, label]: [PinnedAccountProvider | null, string | null] = JSON.parse(key)
    return { accountId, label, provider }
  }, [accountId, key])
}
