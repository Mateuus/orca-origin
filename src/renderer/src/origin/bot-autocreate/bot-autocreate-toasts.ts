// ORCA-ORIGIN: o toast de um bot criado sem o diálogo "Novo bot" (por um agente, ou descoberto numa
// persona). Pelo mesmo caminho dos pedidos de acesso: cada host manda o `botsChanged` de sempre ao criar,
// e a janela lê dele os avisos novos (`bots.origin.autocreateNotices`). Vale para o desktop e o host WSL.

import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { readBotsEnabled } from '@/lib/bot-catalog'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import { botHostTarget, forEachBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import {
  BOT_AUTOCREATE_NOTICES_METHOD,
  type BotAutocreateNotice,
  type BotAutocreateNoticesResult
} from '../../../../shared/origin/bot-autocreate/bot-autocreate-contract'

/** Na primeira leitura de um host, só avisos desta idade viram toast; os mais velhos já passaram. */
const FRESH_MS = 2 * 60_000

const cursors = new Map<ExecutionHostId, { epoch: string; latest: number }>()
const reading = new Map<ExecutionHostId, Promise<void>>()

export function botAutocreateNoticeText(notice: BotAutocreateNotice): string {
  if (notice.kind === 'persona') {
    return translate(
      'bots.autocreate.personaCreated',
      'Bot {{name}} created from .orca/bot/{{folder}}/PERSONA.md',
      { name: notice.botName, folder: notice.folder }
    )
  }
  return notice.agent
    ? translate('bots.autocreate.agentCreated', 'Agent {{agent}} created the bot {{name}}', {
        agent: notice.agent,
        name: notice.botName
      })
    : translate('bots.autocreate.agentCreatedUnknown', 'An agent created the bot {{name}}', {
        name: notice.botName
      })
}

async function readHost(hostId: ExecutionHostId): Promise<void> {
  const known = cursors.get(hostId)
  const result = await callRuntimeRpc<BotAutocreateNoticesResult>(
    botHostTarget(hostId),
    BOT_AUTOCREATE_NOTICES_METHOD,
    known ? { after: known.latest } : {}
  ).catch(() => null)
  if (!result) {
    return
  }
  cursors.set(hostId, { epoch: result.epoch, latest: result.latest })
  // Outra partida do runtime recomeça o `seq`: vale a idade, como na primeira leitura.
  const fresh =
    known?.epoch === result.epoch
      ? result.notices.filter((notice) => notice.seq > known.latest)
      : result.notices.filter((notice) => result.now - notice.at < FRESH_MS)
  for (const notice of fresh) {
    toast.info(botAutocreateNoticeText(notice))
  }
}

/** Uma leitura por host de cada vez, para o mesmo aviso não virar dois toasts. */
function refreshHost(hostId: ExecutionHostId): Promise<void> {
  const next = (reading.get(hostId) ?? Promise.resolve()).then(() => readHost(hostId))
  reading.set(hostId, next)
  return next
}

export function watchBotAutocreateNotices(): () => void {
  if (readBotsEnabled()) {
    void forEachBotHost(({ hostId }) => refreshHost(hostId))
  }
  return onBotsChanged(
    (hostId) => {
      if (readBotsEnabled()) {
        void refreshHost(hostId)
      }
    },
    undefined,
    { kinds: ['bot'] }
  )
}
