import { parentPort, workerData } from 'node:worker_threads'
import { installWorkerSendLedger } from '../worker-threads/worker-send-ledger'
import { importOfficialBots } from './official-bots-import'
import type {
  OfficialBotsImportJob,
  OfficialBotsImportReply
} from './official-bots-import-worker-protocol'

installWorkerSendLedger('orca-official-bots-import')
if (!parentPort) {
  throw new Error('Official bot import requires a worker thread')
}
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the dedicated launcher supplies this job.
const job = workerData as OfficialBotsImportJob
let reply: OfficialBotsImportReply
try {
  const changed = importOfficialBots(job.dataFile, job.parsed)
  reply = { ok: true, result: { changed, parsed: job.parsed } }
} catch (error) {
  reply = { ok: false, error: String(error) }
}
parentPort.postMessage(reply)
parentPort.close()
