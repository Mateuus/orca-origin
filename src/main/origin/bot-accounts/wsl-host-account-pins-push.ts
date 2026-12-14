// ORCA-ORIGIN: o desktop manda ao orcad de cada host WSL pronto as contas fixáveis dos bots dele
// (`bots.account.setHostPins`): junto com a conta selecionada (ao conectar e quando as contas mudam),
// quando o nome de uma conta muda e quando os apelidos mudam. Em série por host e com nova
// tentativa, como o envio da conta selecionada.

import { getClaudeWslProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { callRuntimeEnvironment } from '../../ipc/runtime-environments/requests/runtime-environment-transport-routing'
import type { Store } from '../../persistence/loading-store/store'
import { getCanonicalUserDataPath } from '../../persistence/loading-store/user-data-path'
import { listProjectAgentAccounts } from '../../project-agents/project-agent-accounts'
import { onProjectAgentsChanged } from '../../project-agents/project-agent-events'
import { ProjectAgentHostState } from '../../project-agents/project-agent-host-state'
import { mainProcessState as state } from '../../startup/main-process-state'
import { guestCodexHomePath } from '../../wsl/orcad/wsl-orcad-account-env'
import { wslOrcadHostSupports } from '../../wsl/orcad/wsl-orcad-host-environments'
import {
  createWslOrcadHostPushQueue,
  pushToWslOrcadHostWithRetry
} from '../../wsl/orcad/wsl-orcad-host-push-retry'
import { getWslHostService } from '../../wsl/host-lifecycle/wsl-host-service-instance'
import { BOT_ACCOUNT_HOST_PINS_RUNTIME_CAPABILITY } from '../../../shared/origin/bot-accounts/bot-account-host-pins-capability'
import { BOT_ACCOUNT_SET_HOST_PINS_METHOD } from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { hostProjectAgentEnvironment } from '../../../shared/project-agents/project-agent-environment'
import { AgentLaunchAccountInvalidError } from '../account-pin/agent-account-pin-validation'
import {
  buildWslHostAccountPins,
  type WslHostAccountPinsSource
} from './wsl-host-account-pins-build'

type PinsStore = Pick<Store, 'getSettings' | 'getProfileStorageDirectory' | 'onSettingsChanged'>

/** O nome dado a uma conta muda só o rótulo; as contas em si chegam por `pushHostAccounts`. */
const LABEL_KEYS = [
  'managedAccountDisplayNames'
] as const satisfies readonly (keyof GlobalSettings)[]

/** Mudanças em sequência (login, renomear) viram um envio só. */
const SETTLE_MS = 1_000

const timers = new Map<string, ReturnType<typeof setTimeout>>()
const queue = createWslOrcadHostPushQueue()
let userDataPath: (() => string) | null = null
let watching = false

function desktopSource(store: PinsStore): WslHostAccountPinsSource {
  return {
    accounts: () =>
      listProjectAgentAccounts(store.getSettings(), hostProjectAgentEnvironment(process.platform)),
    aliases: async () => {
      const directory = store.getProfileStorageDirectory?.() ?? getCanonicalUserDataPath()
      return (await new ProjectAgentHostState(directory).read()).aliases
    },
    prepareClaude: async (distro, accountId) => {
      const router = getClaudeWslProfileRouter()
      if (!router) {
        throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'claude')
      }
      return { ...(await router.prepareAccountLaunch(distro, accountId)).envPatch }
    },
    prepareCodexHome: async (distro, accountId) => {
      const runtimeHome = state.core.codexRuntimeHome
      if (!runtimeHome) {
        throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'codex')
      }
      // Sem hooks do desktop: o status do agente na distro é do orcad, que os põe ao lançar.
      return runtimeHome.prepareWslAccountHomeForLaunch(accountId, distro)
    },
    guestCodexHome: guestCodexHomePath
  }
}

async function pushOnce(environmentId: string, distro: string, store: PinsStore): Promise<void> {
  const call = (method: string, params: unknown) =>
    callRuntimeEnvironment(
      userDataPath?.() ?? getCanonicalUserDataPath(),
      environmentId,
      method,
      params
    )
  const verdict = await wslOrcadHostSupports(
    environmentId,
    BOT_ACCOUNT_HOST_PINS_RUNTIME_CAPABILITY,
    () => call('status.get', undefined)
  )
  if (verdict === 'unknown') {
    // Capacidade desconhecida não prova host antigo; falha para tentar de novo.
    throw new Error('The host did not report its capabilities.')
  }
  if (verdict === 'unsupported') {
    return
  }
  const pins = await buildWslHostAccountPins(distro, desktopSource(store))
  const response = await call(BOT_ACCOUNT_SET_HOST_PINS_METHOD, pins)
  if (!response.ok) {
    throw new Error(response.error.message)
  }
}

function schedule(environmentId: string, distro: string, store: PinsStore): void {
  clearTimeout(timers.get(environmentId))
  const timer = setTimeout(() => {
    timers.delete(environmentId)
    void pushToWslOrcadHostWithRetry(
      queue,
      environmentId,
      () => pushOnce(environmentId, distro, store),
      (error) => {
        // O orcad fica com as últimas contas; limpar faria um bot cair em outra conta.
        console.warn(`[bots] contas dos bots não enviadas ao host WSL ${distro}:`, error)
      }
    )
  }, SETTLE_MS)
  timer.unref?.()
  timers.set(environmentId, timer)
}

/** Reenvia a todos os hosts WSL prontos (apelidos ou nomes de conta mudaram). */
function scheduleReadyHosts(store: PinsStore): void {
  for (const status of getWslHostService()?.getStatuses() ?? []) {
    if (status.state === 'ready') {
      schedule(status.environmentId, status.distro, store)
    }
  }
}

/** Host WSL pronto ou contas mudadas (`pushHostAccounts`): manda as contas fixáveis dos bots dele. */
export function pushWslHostAccountPins(
  getUserDataPath: () => string,
  environmentId: string,
  distro: string
): void {
  const store = state.store
  if (!store) {
    return
  }
  userDataPath = getUserDataPath
  if (!watching) {
    watching = true
    onProjectAgentsChanged((event) => {
      if (event.scope === 'aliases') {
        scheduleReadyHosts(store)
      }
    })
    store.onSettingsChanged((updates) => {
      if (LABEL_KEYS.some((key) => key in updates)) {
        scheduleReadyHosts(store)
      }
    })
  }
  schedule(environmentId, distro, store)
}
