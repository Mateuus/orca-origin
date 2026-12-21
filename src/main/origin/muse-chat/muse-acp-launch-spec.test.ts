import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../muse-accounts/muse-account-profile', () => ({
  museProfileEnvironment: (env: Record<string, string>) =>
    env.XDG_DATA_HOME ? { XDG_CONFIG_HOME: env.XDG_DATA_HOME } : {},
  mirrorMuseSettingsIntoProfile: vi.fn(async () => {})
}))

vi.mock('../../managed-data-accounts/service', () => ({
  getManagedDataAccountService: () => {
    throw new Error('o teste passa o leitor de contas')
  }
}))

const { museAcpAccountBinding } = await import('./muse-acp-account-binding')
const { mirrorMuseSettingsIntoProfile } = await import('../muse-accounts/muse-account-profile')
const { museInstallDirectories, parseMuseModelListing } = await import('./muse-acp-launch-spec')

function accounts(activeAccountId: string | null) {
  return () => ({
    list: () => ({ accounts: [], activeAccountId }) as never,
    environmentForAccount: (_provider: string, id: string) => ({
      XDG_DATA_HOME: `/vault/muse/${id}/data`
    })
  })
}

describe('parseMuseModelListing', () => {
  it('lê um id por linha, ignora lixo e marca o primeiro como padrão', () => {
    const models = parseMuseModelListing(
      '\u001b[1mmuse-wonder-1.0\u001b[0m\nmuse-ember-1.1\n\nWarning: something\nmuse-ember-1.1\n'
    )
    expect(models.map((model) => [model.id, model.isDefault])).toEqual([
      ['muse-wonder-1.0', true],
      ['muse-ember-1.1', false]
    ])
    expect(models[0]?.effortsKnown).toBe(false)
  })
})

describe('museInstallDirectories', () => {
  it('usa a pasta do instalador do Windows e o ~/.local/bin nos outros sistemas', () => {
    expect(
      museInstallDirectories(
        { LocalAppData: 'C:\\Users\\a\\AppData\\Local' },
        'C:\\Users\\a',
        'win32'
      )
    ).toEqual(['C:\\Users\\a\\AppData\\Local\\Programs\\muse'])
    expect(museInstallDirectories({}, '/home/a', 'linux')).toEqual(['/home/a/.local/bin'])
  })
})

describe('museAcpAccountBinding', () => {
  it('abre o chat na conta Muse escolhida e espelha o settings.json nela', async () => {
    const binding = museAcpAccountBinding(accounts('conta-1'))
    const home = await binding.resolve({ launchEnv: {}, stateDirectory: '/state' })
    expect(home).toEqual({ variable: 'XDG_CONFIG_HOME', path: '/vault/muse/conta-1/data' })
    await binding.prepare?.({ XDG_CONFIG_HOME: '/vault/muse/conta-1/data' })
    expect(mirrorMuseSettingsIntoProfile).toHaveBeenCalledWith('/vault/muse/conta-1/data')
  })

  it('sem conta escolhida usa o ~/.config do ambiente de lançamento', async () => {
    const binding = museAcpAccountBinding(accounts(null))
    const home = await binding.resolve({
      launchEnv: { HOME: '/home/a', USERPROFILE: '/home/a' },
      stateDirectory: '/state'
    })
    expect(home).toMatchObject({ variable: 'XDG_CONFIG_HOME' })
    expect(JSON.stringify(home)).toContain(JSON.stringify(join('.config')).slice(1, -1))
  })
})
