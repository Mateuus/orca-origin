import { createCodexRuntimeHomeLaunchPreparation } from '../../codex/configuration/homes/codex-runtime-home-launch-preparation'
import { mainProcessState as state } from '../main-process-state'
import { installCodexPinnedAccountHomes } from '../../origin/account-pin/codex-pinned-account-home'

export const prepareCodexRuntimeHomeForLaunch = createCodexRuntimeHomeLaunchPreparation({
  getRuntimeHome: () => state.core.codexRuntimeHome,
  getSettings: () => state.store?.getSettings()
})

/** Launch preparation and side-effect-free catalog reads must resolve one account-home key. */
export const codexStructuredLaunchHomeResolvers = {
  prepareCodexStructuredLaunch: ({
    launchEnv,
    pollWindowsSandboxMarker
  }: {
    launchEnv: NodeJS.ProcessEnv
    pollWindowsSandboxMarker?: boolean
  }) =>
    prepareCodexRuntimeHomeForLaunch(
      undefined,
      launchEnv,
      pollWindowsSandboxMarker === undefined ? undefined : { pollWindowsSandboxMarker }
    ),
  // Throw like preparation: null would silently key the catalog to the system home instead of the account.
  resolveCodexStructuredLaunchHome: ({ launchEnv }: { launchEnv: NodeJS.ProcessEnv }) => {
    const runtimeHome = state.core.codexRuntimeHome
    if (!runtimeHome) {
      throw new Error('Codex runtime home service is not initialized')
    }
    return runtimeHome.resolveHostCodexHomePathForLaunchReadOnly(launchEnv)
  }
}

// ORCA-ORIGIN: sessões fixadas preparam a home da sua conta pelo mesmo fluxo (hooks, config, sandbox).
installCodexPinnedAccountHomes({
  prepare: async (accountId, launchEnv) => {
    const home = await prepareCodexRuntimeHomeForLaunch(undefined, launchEnv, {
      pinnedAccountId: accountId
    })
    if (!home) {
      throw new Error('Codex pinned account home was not prepared')
    }
    return home
  },
  read: (accountId) => {
    const runtimeHome = state.core.codexRuntimeHome
    if (!runtimeHome) {
      throw new Error('Codex runtime home service is not initialized')
    }
    return runtimeHome.resolvePinnedAccountHomeReadOnly(accountId)
  }
})
