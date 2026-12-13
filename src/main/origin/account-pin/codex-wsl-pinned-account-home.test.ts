import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeAppEnvironment } from '../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import type { CodexManagedAccount } from '../../../shared/agent-accounts/managed-account-types'
import type { CodexAccountSelectionTarget } from '../../../shared/agent-accounts/codex/codex-selection-lane'
import type { Store } from '../../persistence/loading-store/store'
import type * as DistroCatalog from '../../wsl/discovery/distro-catalog'
import { createSettings } from '../../codex-accounts/runtime-home/runtime-home-settings-test-fixtures'
import {
  createCodexAccountRecord,
  createStore,
  setupRuntimeHomeTest,
  teardownRuntimeHomeTest,
  testState
} from '../../codex-accounts/runtime-home/runtime-home-service-test-harness'

vi.mock('electron', () => ({ app: { getPath: () => testState.userDataDir } }))
beforeEach(() => installFakeAppEnvironment({ getPath: () => testState.userDataDir }))

vi.mock(import('node:os'), async (importOriginal) => ({
  ...(await importOriginal()),
  homedir: () => testState.fakeHomeDir
}))

// Nenhum `wsl.exe` de verdade: a distro existe só nestes valores.
vi.mock('../../wsl/discovery/distro-catalog', async (importOriginal) => ({
  ...(await importOriginal<typeof DistroCatalog>()),
  getDefaultWslDistro: () => 'Ubuntu',
  getWslHome: () => '\\\\wsl.localhost\\Ubuntu\\home\\alice',
  getWslHomeAsync: async () => '\\\\wsl.localhost\\Ubuntu\\home\\alice'
}))
vi.mock('../../wsl/discovery/wsl-background-exec-gate', () => ({
  blockedWslDistroForExec: async () => null
}))

const LINUX_HOMES = '/home/alice/.local/share/orca/codex-accounts'
const uncHome = (id: string): string =>
  `\\\\wsl.localhost\\Ubuntu\\home\\alice\\.local\\share\\orca\\codex-accounts\\${id}\\home`

function wslAccount(id: string): CodexManagedAccount {
  return {
    ...createCodexAccountRecord(id, `${id}@example.com`, `acct-${id}`, uncHome(id)),
    managedHomeRuntime: 'wsl',
    wslDistro: 'Ubuntu',
    wslLinuxHomePath: `${LINUX_HOMES}/${id}/home`
  }
}

function asStore(store: ReturnType<typeof createStore>): Store {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the runtime-home service reads only getSettings and updateSettings, which the double implements.
  return store as unknown as Store
}

describe('CodexRuntimeHomeService: conta fixada no WSL', () => {
  beforeEach(() => setupRuntimeHomeTest())
  afterEach(() => {
    vi.restoreAllMocks()
    teardownRuntimeHomeTest()
  })

  it('prepara a home da conta fixada, nunca a selecionada na distro, sem mexer na seleção', async () => {
    const store = createStore(
      createSettings({
        codexManagedAccounts: [wslAccount('a'), wslAccount('b')],
        activeCodexManagedAccountId: null,
        // A distro tem a conta `a` selecionada.
        activeCodexManagedAccountIdsByRuntime: { host: null, wsl: { Ubuntu: 'a' } }
      })
    )
    const { CodexRuntimeHomeService } = await import('../../codex-accounts/runtime-home-service')
    const prepared: string[] = []
    // As etapas que rodam na distro registram só a home que receberam.
    class GuestlessService extends CodexRuntimeHomeService {
      protected override startLegacyWslAuthDrain(): Promise<void> {
        return Promise.resolve()
      }
      protected override async prepareWslAccountHistory(
        _target: CodexAccountSelectionTarget,
        home: string | null
      ): Promise<void> {
        prepared.push(`history:${home}`)
      }
      protected override async syncWslConfigAndGlobalInstructionsForLaunch(
        _target: CodexAccountSelectionTarget,
        home: string | null
      ): Promise<void> {
        prepared.push(`config:${home}`)
      }
    }
    const service = new GuestlessService(asStore(store))
    store.updateSettings.mockClear()
    prepared.length = 0

    await expect(service.prepareWslAccountHomeForLaunch('b', 'ubuntu')).resolves.toBe(uncHome('b'))
    expect(prepared).toEqual([`history:${uncHome('b')}`, `config:${uncHome('b')}`])
    expect(service.resolvePinnedAccountHomeReadOnly('b')).toBe(uncHome('b'))
    // Outra distro ou o preparo do host nunca servem uma conta WSL.
    await expect(service.prepareWslAccountHomeForLaunch('b', 'Debian')).rejects.toMatchObject({
      reason: 'wrong_runtime'
    })
    await expect(service.prepareAccountHomeForLaunch('b')).rejects.toMatchObject({
      reason: 'wrong_runtime'
    })
    // Outras sessões não mudam: um lançamento sem pin na mesma distro segue na conta selecionada.
    prepared.length = 0
    await expect(
      service.prepareForCodexLaunchAsync({ runtime: 'wsl', wslDistro: 'Ubuntu' })
    ).resolves.toBe(uncHome('a'))
    expect(prepared).toEqual([`history:${uncHome('a')}`, `config:${uncHome('a')}`])
    expect(store.updateSettings).not.toHaveBeenCalled()
    expect(store.getSettings().activeCodexManagedAccountIdsByRuntime).toEqual({
      host: null,
      wsl: { Ubuntu: 'a' }
    })
  })
})
