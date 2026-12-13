// ORCA-ORIGIN: troca explícita da conta fixada de um chat estruturado, de um pin para outro (fallback
// de bot no limite de uso). Nunca solta o pin nem cai na seleção global: a conta nova passa pelas
// mesmas checagens de um lançamento fixado, e o próximo lançamento do chat já nasce nela.

import { realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type { AgentLaunchAccountInvalidReason } from '../../../shared/origin/account-pin/agent-account-pin'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentSessionRecordStore } from '../../runtime/agent-session/records/agent-session-record-store'
import { getClaudeProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import {
  AgentLaunchAccountInvalidError,
  assertPinnedAccountLaunchable,
  type PinnedAccountLaunchCheck
} from './agent-account-pin-validation'

export type SessionRepinRefusal =
  | AgentLaunchAccountInvalidReason
  /** O chat não existe mais ou não está fixado: não há pin para trocar. */
  | 'not-pinned'
  /** As duas contas Claude não enxergam o mesmo histórico; a conversa não continuaria lá. */
  | 'history-not-shared'

export type SessionRepinResult = { ok: true } | { ok: false; reason: SessionRepinRefusal }

type RepinStore = Pick<AgentSessionRecordStore, 'getRecord' | 'updateRecord'>

/** Onde um chat roda, como o pin precisa saber; o registro de um chat ou a casa de um bot. */
export type SessionPinPlace = {
  provider: string
  location: Pick<AgentSessionRecord['location'], 'executionHostId' | 'wslDistro'>
}

/** Por que o host não fixaria `accountId` no lugar onde este chat roda; null fixa. A única recusa
 *  de pin dos bots (repin e conversa nova): ao entrar o pin em WSL, só o corpo daqui muda. */
export function sessionPinRefusal(
  record: SessionPinPlace,
  accountId: string,
  settings: PinnedAccountLaunchCheck['settings']
): AgentLaunchAccountInvalidReason | null {
  const { executionHostId, wslDistro } = record.location
  try {
    assertPinnedAccountLaunchable({
      agent: record.provider,
      accountId,
      settings,
      connectionId: executionHostId !== LOCAL_EXECUTION_HOST_ID ? executionHostId : null,
      wsl: Boolean(wslDistro)
    })
    return null
  } catch (error) {
    if (error instanceof AgentLaunchAccountInvalidError) {
      return error.reason
    }
    throw error
  }
}

/** As homes Claude gerenciadas ligam `projects` à home padrão; só assim `--resume` acha a conversa
 *  na outra conta. Confere pelo caminho real, sem ler nenhum arquivo de credencial. */
async function claudeHistoryShared(fromAccountId: string, toAccountId: string): Promise<boolean> {
  const router = getClaudeProfileRouter()
  if (!router) {
    return false
  }
  try {
    const [from, to] = await Promise.all(
      [fromAccountId, toAccountId].map((id) => realpath(join(router.accountHome(id), 'projects')))
    )
    return from === to
  } catch {
    return false
  }
}

/** Troca o pin do chat para `accountId`. O agente em execução não muda: o próximo envio o
 *  substitui (o turno cortado pelo limite já força isso) e relança na conta nova. */
export async function repinStructuredSession(input: {
  store: RepinStore
  sessionId: string
  accountId: string
  settings: PinnedAccountLaunchCheck['settings']
  now: number
}): Promise<SessionRepinResult> {
  const { store, sessionId, accountId } = input
  const record = store.getRecord(sessionId)
  const from = record?.pinnedAccountId
  if (!record || !from) {
    return { ok: false, reason: 'not-pinned' }
  }
  if (from === accountId) {
    return { ok: true }
  }
  const refusal = sessionPinRefusal(record, accountId, input.settings)
  if (refusal) {
    return { ok: false, reason: refusal }
  }
  if (record.provider === 'claude' && !(await claudeHistoryShared(from, accountId))) {
    return { ok: false, reason: 'history-not-shared' }
  }
  store.updateRecord(sessionId, { kind: 'repin-account', accountId, now: input.now }, () => {
    // Outra troca no meio do caminho vence; esta não sobrescreve.
    if (store.getRecord(sessionId)?.pinnedAccountId !== from) {
      throw new Error('bot_account_repin_superseded')
    }
  })
  return { ok: true }
}
