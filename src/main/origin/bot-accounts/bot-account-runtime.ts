// ORCA-ORIGIN: o fallback de conta e o histórico de trocas dos bots, um por pasta de perfil do Orca.
// Sobe no minuto do agendador quando algum bot tem fallback; sem isso, nada roda.

import { getCanonicalUserDataPath } from '../../persistence/loading-store/user-data-path'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { BotAccountFallback } from './bot-account-fallback'
import { BotAccountSwitchLog } from './bot-account-switch-log'

type BotAccountRuntime = { key: string; log: BotAccountSwitchLog; fallback: BotAccountFallback }

let current: BotAccountRuntime | null = null

export function botAccountRuntime(runtime: OrcaRuntimeService): BotAccountRuntime {
  const store = runtime.requireStore()
  const key = store.getProfileStorageDirectory?.() ?? getCanonicalUserDataPath()
  if (current?.key === key) {
    return current
  }
  current?.fallback.stop()
  const log = new BotAccountSwitchLog(key)
  current = { key, log, fallback: new BotAccountFallback(runtime, log) }
  return current
}

/** O minuto do agendador de bots: liga o fallback quando algum bot o usa e decide as esperas. */
export function tickBotAccountFallback(runtime: OrcaRuntimeService): void {
  const wanted = runtime.bots.list().some((bot) => (bot.account?.fallback?.length ?? 0) > 0)
  if (!wanted && !current) {
    return
  }
  const { fallback } = botAccountRuntime(runtime)
  fallback.start()
  fallback.tick()
}
