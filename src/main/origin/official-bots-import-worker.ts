import { spawnWorkerThread } from '../worker-threads/worker-thread-spawn'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../worker-threads/worker-thread-entry-path'
import type {
  OfficialBotsImportReply,
  OfficialBotsImportResult
} from './official-bots-import-worker-protocol'

export function runOfficialBotsImportInWorker(
  dataFile: string,
  parsed: Record<string, unknown>,
  timeoutMs = 120_000,
  entryPath?: string
): Promise<OfficialBotsImportResult> {
  const entry =
    entryPath ??
    resolveWorkerThreadEntryPath(
      currentWorkerEntryLayout(__dirname),
      'official-bots-import-worker-entry.js'
    )
  return new Promise((resolve, reject) => {
    const worker = spawnWorkerThread(entry, {
      name: 'orca-official-bots-import',
      workerData: { dataFile, parsed }
    })
    let result: OfficialBotsImportReply | undefined
    let settled = false
    const cleanup = () => {
      clearTimeout(timer)
      worker.off('message', onMessage)
      worker.off('error', onError)
      worker.off('exit', onExit)
    }
    const fail = (error: Error) => {
      if (settled) {
        return
      }
      settled = true
      cleanup()
      reject(error)
      void worker.terminate().catch(() => {})
    }
    const onMessage = (message: OfficialBotsImportReply) => {
      result = message
    }
    const onError = (error: Error) => fail(error)
    const onExit = (code: number) => {
      if (settled) {
        return
      }
      if (code !== 0 || !result?.ok) {
        fail(
          new Error(
            result?.ok === false ? result.error : `Official bot import worker exited (${code})`
          )
        )
        return
      }
      settled = true
      cleanup()
      resolve(result.result)
    }
    const timer = setTimeout(() => fail(new Error('Official bot import timed out')), timeoutMs)
    worker.once('message', onMessage)
    worker.once('error', onError)
    worker.once('exit', onExit)
  })
}
