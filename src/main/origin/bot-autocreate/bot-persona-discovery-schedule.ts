// ORCA-ORIGIN: quando a descoberta de personas roda sozinha: no primeiro minuto do agendador de bots
// (a partida do runtime), a cada 10 minutos depois, e poucos segundos após a lista de repositórios ou
// projetos mudar. Só com bots ligados e a opção "Criar bots a partir de .orca/bot/*/PERSONA.md" ligada.

import { isBotPersonaDiscoveryEnabled } from '../../../shared/origin/bot-autocreate/bot-autocreate-settings'
import type { AutocreateRuntime } from './bot-autocreate-runtime'
import { runPersonaDiscovery } from './bot-persona-discovery'

const INTERVAL_MS = 10 * 60_000
const CHANGE_DEBOUNCE_MS = 5_000

type Schedule = {
  lastRun: number
  running: boolean
  again: boolean
  timer: ReturnType<typeof setTimeout> | null
}

const schedules = new WeakMap<AutocreateRuntime, Schedule>()

function scheduleOf(runtime: AutocreateRuntime): Schedule {
  let schedule = schedules.get(runtime)
  if (!schedule) {
    schedule = { lastRun: 0, running: false, again: false, timer: null }
    schedules.set(runtime, schedule)
  }
  return schedule
}

/** Bots ligados neste host e a opção ligada. */
export function botPersonaDiscoveryWanted(runtime: AutocreateRuntime): boolean {
  try {
    return (
      runtime.bots.enabled() && isBotPersonaDiscoveryEnabled(runtime.requireStore().getSettings())
    )
  } catch {
    // Sem store ainda (partida): nada a varrer.
    return false
  }
}

async function run(runtime: AutocreateRuntime, schedule: Schedule): Promise<void> {
  if (schedule.running) {
    schedule.again = true
    return
  }
  schedule.running = true
  schedule.lastRun = Date.now()
  try {
    if (botPersonaDiscoveryWanted(runtime)) {
      const result = await runPersonaDiscovery(runtime)
      if (result.created.length || result.linked.length) {
        console.info(
          `[bots] personas: ${result.created.length} bot(s) criado(s), ${result.linked.length} ligado(s)`
        )
      }
    }
  } catch (error) {
    console.warn('[bots] a descoberta de personas falhou:', error)
  } finally {
    schedule.running = false
    if (schedule.again) {
      schedule.again = false
      scheduleBotPersonaDiscovery(runtime)
    }
  }
}

/** O minuto do agendador de bots: roda na primeira vez e depois a cada intervalo. */
export function tickBotPersonaDiscovery(runtime: AutocreateRuntime): void {
  const schedule = scheduleOf(runtime)
  if (Date.now() - schedule.lastRun >= INTERVAL_MS && botPersonaDiscoveryWanted(runtime)) {
    void run(runtime, schedule)
  }
}

/** A lista de repositórios ou projetos mudou: varre daqui a pouco, uma vez por rajada. */
export function scheduleBotPersonaDiscovery(runtime: AutocreateRuntime): void {
  const schedule = scheduleOf(runtime)
  if (schedule.timer) {
    clearTimeout(schedule.timer)
  }
  schedule.timer = setTimeout(() => {
    schedule.timer = null
    void run(runtime, schedule)
  }, CHANGE_DEBOUNCE_MS)
  schedule.timer.unref?.()
}
