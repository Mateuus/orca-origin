import { basename, dirname } from 'node:path'
import { runOfficialBotsImportInWorker } from './official-bots-import-worker'

export async function prepareOfficialBotsForStartup(
  dataFile: string,
  parsed: Record<string, unknown> | undefined
) {
  const state = parsed ?? {}
  if (
    state.bots !== undefined ||
    state.botsNewerAgents !== undefined ||
    basename(dirname(dirname(dirname(dataFile)))).toLowerCase() !== 'orca-origin'
  ) {
    return { changed: false, parsed }
  }
  try {
    const result = await runOfficialBotsImportInWorker(dataFile, state)
    return result.changed ? result : { changed: false, parsed }
  } catch (error) {
    console.warn('[origin] Official bot import unavailable; retaining this profile', error)
    return { changed: false, parsed }
  }
}
