import type { Store } from '../persistence/loading-store/store'
import { CodexRuntimeHomeAuthSync } from './runtime-home/credentials/runtime-home-service-auth-sync'
import type { CodexHomeLaunchOptions } from './runtime-home/runtime-home-service-types'
import { ManagedCodexHomeTemporarilyUnavailableError } from './managed-homes/host-codex-managed-home-ownership'
import { AgentLaunchAccountInvalidError } from '../origin/account-pin/agent-account-pin-validation'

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

  /** ORCA-ORIGIN: home de uma conta fixada, sem efeitos: não sincroniza nem limpa seleção. */
  resolvePinnedAccountHomeReadOnly(accountId: string): string {
    const account = this.store
      .getSettings()
      .codexManagedAccounts.find((candidate) => candidate.id === accountId)
    if (!account) {
      throw new AgentLaunchAccountInvalidError('not_found', accountId, 'codex')
    }
    if (this.getWslManagedHomePath(account)) {
      throw new AgentLaunchAccountInvalidError('wrong_runtime', accountId, 'codex')
    }
    const resolved = this.resolveSelfContainedManagedHome(account)
    if (resolved.kind === 'indeterminate') {
      throw new ManagedCodexHomeTemporarilyUnavailableError()
    }
    if (resolved.kind === 'untrusted') {
      // Sem home própria confiável não há onde fixar; nunca cai no ~/.codex nem no espelho global.
      throw new AgentLaunchAccountInvalidError('wrong_runtime', accountId, 'codex')
    }
    return resolved.homePath
  }

  /** ORCA-ORIGIN: prepara a home da conta fixada para um launch. Diferente de
   *  `prepareSelfContainedManagedHomeForLaunch`, não marca a conta como a sincronizada do host. */
  async prepareAccountHomeForLaunch(
    accountId: string,
    options?: Pick<CodexHomeLaunchOptions, 'deferConfigSync'>
  ): Promise<string> {
    const home = this.resolvePinnedAccountHomeReadOnly(accountId)
    await this.prepareAccountHistory(home, { forLaunch: true })
    return this.materializeManagedHomeForLaunch(home, options?.deferConfigSync)
  }
}
