// ORCA-ORIGIN: o rótulo do selo de conta fixada sai só do nome dado ou do e-mail; conta sumida vira
// indisponível em vez de cair noutra conta.
import { describe, expect, it } from 'vitest'
import { pinnedAccountDisplay } from './pinned-account-display'

const settings = {
  claudeManagedAccounts: [
    {
      id: 'acc-a',
      email: 'a@example.com',
      managedAuthPath: '/secret/profile/a',
      authMethod: 'subscription-oauth' as const,
      createdAt: 0,
      updatedAt: 0,
      lastAuthenticatedAt: 0
    }
  ],
  codexManagedAccounts: [
    {
      id: 'acc-b',
      email: 'b@example.com',
      managedHomePath: '/secret/home/b',
      createdAt: 0,
      updatedAt: 0,
      lastAuthenticatedAt: 0
    }
  ],
  managedAccountDisplayNames: { claude: { 'acc-a': 'Trabalho' } }
}

describe('pinnedAccountDisplay', () => {
  it('usa o nome dado ou o e-mail, com o provedor da lista onde a conta está', () => {
    expect(pinnedAccountDisplay(settings, 'acc-a')).toEqual({
      accountId: 'acc-a',
      label: 'Trabalho',
      provider: 'claude'
    })
    expect(pinnedAccountDisplay(settings, 'acc-b')).toEqual({
      accountId: 'acc-b',
      label: 'b@example.com',
      provider: 'codex'
    })
  })

  it('conta fora das contas gerenciadas fica indisponível, sem rótulo de outra conta', () => {
    expect(pinnedAccountDisplay(settings, 'acc-gone')).toEqual({
      accountId: 'acc-gone',
      label: null,
      provider: null
    })
    expect(pinnedAccountDisplay(null, 'acc-a').label).toBeNull()
  })
})
