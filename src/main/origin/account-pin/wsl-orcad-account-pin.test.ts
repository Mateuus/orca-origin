import { describe, expect, it, vi } from 'vitest'
import {
  withWslOrcadAccountEnv,
  type WslOrcadAccountEnvDependencies
} from '../../wsl/orcad/wsl-orcad-account-env'

function selectionDependencies(): WslOrcadAccountEnvDependencies {
  return {
    prepareClaudeLaunch: vi.fn(async () => ({
      configDir: '',
      runtime: 'wsl' as const,
      wslDistro: 'Ubuntu',
      envPatch: { CLAUDE_CONFIG_DIR: '/home/a/selected' },
      provenance: 'profile:selected'
    })),
    claudeTerminalEnv: () => ({}),
    prepareCodexHome: async () => null,
    managedAccountSelected: () => true,
    accountNotApplied: () => {}
  }
}

const call = (method: string, params: unknown) => ({
  environmentId: 'env-ubuntu',
  method,
  params,
  hostSupports: async () => 'supported' as const
})

describe('host WSL (orcad na distro) e conta fixada', () => {
  it('recusa o lançamento fixado antes de montar o env da conta selecionada', async () => {
    const dependencies = selectionDependencies()
    const result = await withWslOrcadAccountEnv(
      call('agent.launch', { agent: 'claude', accountId: 'acct-b' }),
      dependencies,
      () => 'Ubuntu'
    )
    expect(result.ok).toBe(false)
    expect(dependencies.prepareClaudeLaunch).not.toHaveBeenCalled()
  })

  it('segue igual sem pin, para métodos de conta e para hosts que não são WSL', async () => {
    const dependencies = selectionDependencies()
    const unpinned = await withWslOrcadAccountEnv(
      call('agent.launch', { agent: 'claude' }),
      dependencies,
      () => 'Ubuntu'
    )
    expect(unpinned).toEqual({
      ok: true,
      params: { agent: 'claude', accountEnv: { CLAUDE_CONFIG_DIR: '/home/a/selected' } }
    })
    const accountMethod = await withWslOrcadAccountEnv(
      call('accounts.select', { accountId: 'acct-b' }),
      dependencies,
      () => 'Ubuntu'
    )
    expect(accountMethod.ok).toBe(true)
    const notWsl = await withWslOrcadAccountEnv(
      call('agent.launch', { agent: 'claude', accountId: 'acct-b' }),
      dependencies,
      () => null
    )
    expect(notWsl.ok).toBe(true)
  })
})
