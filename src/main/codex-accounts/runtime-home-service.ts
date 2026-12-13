import type { Store } from '../persistence/loading-store/store'
import { CodexRuntimeHomeAuthSync } from './runtime-home/credentials/runtime-home-service-auth-sync'
import type { CodexHomeLaunchOptions } from './runtime-home/runtime-home-service-types'
import { ManagedCodexHomeTemporarilyUnavailableError } from './managed-homes/host-codex-managed-home-ownership'
import { AgentLaunchAccountInvalidError } from '../origin/account-pin/agent-account-pin-validation'
import type { CodexManagedAccount } from '../../shared/agent-accounts/managed-account-types'
import { blockedWslDistroForExec } from '../wsl/discovery/wsl-background-exec-gate'
import { getWslHomeAsync } from '../wsl/discovery/distro-catalog'

export class CodexRuntimeHomeService extends CodexRuntimeHomeAuthSync {
  constructor(store: Store) {
    super(store)
    this.safeRecoverInterruptedRuntimeAuthOperation()
    this.safeMigrateLegacySharedAuth()
    this.safeMigrateLegacyManagedState()
    this.safeMigrateLegacyActiveHomePointer()
    this.initializeLastSyncedState()
    this.safeSyncForCurrentSelection()
  }

  private pinnedAccount(accountId: string): CodexManagedAccount {
    const account = this.store
      .getSettings()
      .codexManagedAccounts.find((candidate) => candidate.id === accountId)
    if (!account) {
      throw new AgentLaunchAccountInvalidError('not_found', accountId, 'codex')
    }
    return account
  }

  /** ORCA-ORIGIN: home de uma conta fixada, sem efeitos: não sincroniza nem limpa seleção. Uma
   *  conta WSL devolve a sua home na distro (`\\wsl$`); o lançamento já conferiu que é a distro dele. */
  resolvePinnedAccountHomeReadOnly(accountId: string): string {
    const account = this.pinnedAccount(accountId)
    if (this.getWslManagedHomePath(account)) {
      const wslHome = this.getWslLaunchCodexHomePath(account, undefined)
      if (!wslHome) {
        throw new AgentLaunchAccountInvalidError('wrong_runtime', accountId, 'codex')
      }
      return wslHome
    }
    return this.resolvePinnedHostAccountHome(account)
  }

  private resolvePinnedHostAccountHome(account: CodexManagedAccount): string {
    if (this.getWslManagedHomePath(account)) {
      throw new AgentLaunchAccountInvalidError('wrong_runtime', account.id, 'codex')
    }
    const resolved = this.resolveSelfContainedManagedHome(account)
    if (resolved.kind === 'indeterminate') {
      throw new ManagedCodexHomeTemporarilyUnavailableError()
    }
    if (resolved.kind === 'untrusted') {
      // Sem home própria confiável não há onde fixar; nunca cai no ~/.codex nem no espelho global.
      throw new AgentLaunchAccountInvalidError('wrong_runtime', account.id, 'codex')
    }
    return resolved.homePath
  }

  /** ORCA-ORIGIN: prepara a home da conta fixada para um launch. Diferente de
   *  `prepareSelfContainedManagedHomeForLaunch`, não marca a conta como a sincronizada do host. */
  async prepareAccountHomeForLaunch(
    accountId: string,
    options?: Pick<CodexHomeLaunchOptions, 'deferConfigSync'>
  ): Promise<string> {
    const home = this.resolvePinnedHostAccountHome(this.pinnedAccount(accountId))
    await this.prepareAccountHistory(home, { forLaunch: true })
    return this.materializeManagedHomeForLaunch(home, options?.deferConfigSync)
  }

  /** ORCA-ORIGIN: o preparo WSL de `prepareForCodexLaunchAsync`, com a home da conta fixada no lugar
   *  da home da seleção da distro (que não é lida nem alterada). */
  async prepareWslAccountHomeForLaunch(
    accountId: string,
    wslDistro: string | null | undefined
  ): Promise<string> {
    const distro = wslDistro?.trim()
    if (!distro) {
      throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'codex')
    }
    const home = this.getWslLaunchCodexHomePath(this.pinnedAccount(accountId), distro)
    if (!home) {
      // Conta do host ou de outra distro: nunca roda aqui.
      throw new AgentLaunchAccountInvalidError('wrong_runtime', accountId, 'codex')
    }
    const target = { runtime: 'wsl' as const, wslDistro: distro }
    // Um restore passivo não acorda a distro parada (E9), como na seleção.
    if (await blockedWslDistroForExec(distro)) {
      return home
    }
    if (process.platform === 'win32') {
      await getWslHomeAsync(distro)
    }
    // O mesmo preparo da seleção: credenciais da home antiga, histórico ligado e config da distro.
    await this.startLegacyWslAuthDrain(target, { throwOnFailure: true })
    await this.prepareWslAccountHistory(target, home)
    this.accountHistoryPasses.reportMoves()
    await this.syncWslConfigAndGlobalInstructionsForLaunch(target, home)
    return home
  }
}
