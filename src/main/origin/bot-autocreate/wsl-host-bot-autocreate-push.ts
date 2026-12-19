// ORCA-ORIGIN: o desktop copia as opções "Agentes podem criar bots" e "Criar bots a partir de
// .orca/bot/*/PERSONA.md" para o orcad de cada host WSL pronto (`bots.origin.autocreateSettings`), ao
// conectar e quando elas mudam. É lá que os bots e os projetos do host vivem, e onde a recusa e a
// varredura acontecem. Em série por host e com nova tentativa, como o envio das contas.

import { callRuntimeEnvironment } from '../../ipc/runtime-environments/requests/runtime-environment-transport-routing'
import type { Store } from '../../persistence/loading-store/store'
import { getCanonicalUserDataPath } from '../../persistence/loading-store/user-data-path'
import { mainProcessState as state } from '../../startup/main-process-state'
import { getWslHostService } from '../../wsl/host-lifecycle/wsl-host-service-instance'
import { wslOrcadHostSupports } from '../../wsl/orcad/wsl-orcad-host-environments'
import {
  createWslOrcadHostPushQueue,
  pushToWslOrcadHostWithRetry
} from '../../wsl/orcad/wsl-orcad-host-push-retry'
import { BOT_AUTOCREATE_RUNTIME_CAPABILITY } from '../../../shared/origin/bot-autocreate/bot-autocreate-capability'
import { BOT_AUTOCREATE_SETTINGS_METHOD } from '../../../shared/origin/bot-autocreate/bot-autocreate-contract'
import {
  BOT_AUTOCREATE_SETTING_KEYS,
  botAutocreateSettingsOf
} from '../../../shared/origin/bot-autocreate/bot-autocreate-settings'

type SettingsStore = Pick<Store, 'getSettings' | 'onSettingsChanged'>

const queue = createWslOrcadHostPushQueue()
let userDataPath: (() => string) | null = null
let watching = false

async function pushOnce(environmentId: string, store: SettingsStore): Promise<void> {
  const call = (method: string, params: unknown) =>
    callRuntimeEnvironment(
      userDataPath?.() ?? getCanonicalUserDataPath(),
      environmentId,
      method,
      params
    )
  const verdict = await wslOrcadHostSupports(environmentId, BOT_AUTOCREATE_RUNTIME_CAPABILITY, () =>
    call('status.get', undefined)
  )
  if (verdict === 'unknown') {
    // Capacidade desconhecida não prova host antigo; falha para tentar de novo.
    throw new Error('The host did not report its capabilities.')
  }
  if (verdict === 'unsupported') {
    return
  }
  // Lido na hora do envio, para cliques seguidos terminarem no valor mais novo.
  const response = await call(
    BOT_AUTOCREATE_SETTINGS_METHOD,
    botAutocreateSettingsOf(store.getSettings())
  )
  if (!response.ok) {
    throw new Error(response.error.message)
  }
}

function push(environmentId: string, distro: string, store: SettingsStore): void {
  void pushToWslOrcadHostWithRetry(
    queue,
    environmentId,
    () => pushOnce(environmentId, store),
    (error) => {
      console.warn(`[bots] opções de criação de bots não enviadas ao host WSL ${distro}:`, error)
    }
  )
}

/** Host WSL pronto (`pushHostAccounts`): manda as opções e passa a reenviá-las quando mudam. */
export function pushWslHostBotAutocreateSettings(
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
    store.onSettingsChanged((updates) => {
      if (!BOT_AUTOCREATE_SETTING_KEYS.some((key) => key in updates)) {
        return
      }
      for (const status of getWslHostService()?.getStatuses() ?? []) {
        if (status.state === 'ready') {
          push(status.environmentId, status.distro, store)
        }
      }
    })
  }
  push(environmentId, distro, store)
}
