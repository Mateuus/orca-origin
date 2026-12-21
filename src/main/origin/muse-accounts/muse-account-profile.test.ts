import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { restoreManagedDataAccountEnvironment } from '../../../shared/agent-launch/environment/managed-data-account-environment'
import { ManagedDataAccountService } from '../../managed-data-accounts/service'
import { captureMuseCredentials, museProfileEnvironment } from './muse-account-profile'
import { applyMuseProfileEnvironment } from './muse-profile-launch'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orca-muse-accounts-'))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

function writeLogin(configHome: string, meta: Record<string, unknown>): void {
  mkdirSync(join(configHome, 'muse'), { recursive: true })
  writeFileSync(
    join(configHome, 'muse', 'auth.json'),
    JSON.stringify({ schema_version: 1, providers: { meta } })
  )
}

describe('captureMuseCredentials', () => {
  it('copia o auth.json do login e devolve o e-mail da conta Meta', async () => {
    const source = join(root, 'login')
    const destination = join(root, 'profile')
    writeLogin(source, { access_token: 'token', user_email: 'pessoa@example.com' })
    expect(await captureMuseCredentials(source, destination)).toEqual(['pessoa@example.com'])
    expect(readFileSync(join(destination, 'muse', 'auth.json'), 'utf8')).toBe(
      readFileSync(join(source, 'muse', 'auth.json'), 'utf8')
    )
  })

  it('recusa um login sem credencial Meta', async () => {
    const source = join(root, 'login')
    writeLogin(source, { user_email: 'pessoa@example.com' })
    await expect(captureMuseCredentials(source, join(root, 'profile'))).rejects.toThrow(
      'Muse login did not save a Meta account credential.'
    )
  })

  it('recusa quando o login não gravou nada', async () => {
    await expect(
      captureMuseCredentials(join(root, 'vazio'), join(root, 'profile'))
    ).rejects.toThrow()
  })
})

describe('perfil Muse no cofre de contas', () => {
  it('salva a conta e abre o terminal com XDG_CONFIG_HOME próprio', async () => {
    const service = new ManagedDataAccountService(join(root, 'managed'))
    const login = join(root, 'login')
    writeLogin(login, { access_token: 'token', user_email: 'pessoa@example.com' })
    const state = await service.add('muse', login, 'pessoa@example.com')
    const account = state.accounts[0]
    expect(account?.integrations).toEqual(['pessoa@example.com'])
    expect(state.activeAccountId).toBe(account?.id)

    const vault = service.launchEnvironment('muse')
    const selected = museProfileEnvironment(vault)
    expect(Object.keys(selected)).toEqual(['XDG_CONFIG_HOME'])
    expect(readFileSync(join(selected.XDG_CONFIG_HOME, 'muse', 'auth.json'), 'utf8')).toContain(
      'pessoa@example.com'
    )

    const environment: Record<string, string> = { XDG_CONFIG_HOME: '/original', PATH: '/bin' }
    applyMuseProfileEnvironment(service, environment, vault)
    expect(environment.XDG_DATA_HOME).toBeUndefined()
    expect(environment.XDG_CONFIG_HOME).toBe(selected.XDG_CONFIG_HOME)
    expect(environment.ORCA_DATA_ACCOUNT_PROVIDER).toBe('muse')

    // Terminais filhos voltam ao XDG_CONFIG_HOME original e perdem os marcadores do perfil.
    const child: Record<string, string | undefined> = { ...environment }
    restoreManagedDataAccountEnvironment(child)
    expect(child.XDG_CONFIG_HOME).toBe('/original')
    expect(child.ORCA_DATA_ACCOUNT_CONFIG_HOME).toBeUndefined()
    expect(child.ORCA_DATA_ACCOUNT_PROVIDER).toBeUndefined()
    expect(child.PATH).toBe('/bin')
  })

  it('sem XDG_CONFIG_HOME original, a restauração remove a variável', () => {
    const environment: Record<string, string | undefined> = {
      XDG_CONFIG_HOME: '/perfil',
      ORCA_DATA_ACCOUNT_CONFIG_HOME: '/perfil',
      ORCA_DATA_ACCOUNT_PROVIDER: 'muse',
      ORCA_DATA_ACCOUNT_ORIGINAL_ENV: JSON.stringify({
        XDG_DATA_HOME: null,
        XDG_STATE_HOME: null,
        OPENCODE_AUTH_CONTENT: null,
        OPENCODE_DB: null,
        XDG_CONFIG_HOME: null
      })
    }
    restoreManagedDataAccountEnvironment(environment)
    expect('XDG_CONFIG_HOME' in environment).toBe(false)
  })

  it('padrão do sistema não mexe no ambiente', () => {
    const service = new ManagedDataAccountService(join(root, 'managed'))
    const environment: Record<string, string> = { XDG_CONFIG_HOME: '/original' }
    applyMuseProfileEnvironment(service, environment, service.launchEnvironment('muse'))
    expect(environment).toEqual({ XDG_CONFIG_HOME: '/original' })
  })
})
