// ORCA-ORIGIN: os avisos "bot criado sem o diálogo" deste runtime, em memória. A criação já manda o
// `botsChanged` de sempre; as janelas, ao ouvi-lo, leem daqui o que é novo e mostram o toast, como fazem
// com os pedidos de acesso. Vale para o desktop e para o orcad de um host WSL.

import { randomUUID } from 'node:crypto'
import type {
  BotAutocreateNotice,
  BotAutocreateNoticesResult
} from '../../../shared/origin/bot-autocreate/bot-autocreate-contract'

const NOTICES_MAX = 50

type NewNotice = BotAutocreateNotice extends infer Notice
  ? Notice extends BotAutocreateNotice
    ? Omit<Notice, 'seq' | 'at'>
    : never
  : never

let notices: BotAutocreateNotice[] = []
let latest = 0
const epoch = randomUUID()

export function pushBotAutocreateNotice(notice: NewNotice): void {
  latest += 1
  notices = [...notices, { ...notice, seq: latest, at: Date.now() }].slice(-NOTICES_MAX)
}

export function readBotAutocreateNotices(after: number | undefined): BotAutocreateNoticesResult {
  return {
    notices: after === undefined ? notices : notices.filter((notice) => notice.seq > after),
    latest,
    now: Date.now(),
    epoch
  }
}
