// ORCA-ORIGIN: o que o fallback de conta faz dentro da conversa do bot: o aviso no histórico do chat
// ("A conta trabalho atingiu o limite de uso. Este chat continua em pessoal.", pelos apelidos, como a
// tela "Conta" e o histórico de trocas) e a continuação, que é a mesma mensagem do botão "Continuar"
// do limite, na cadeia de continuações do corte.

import { randomUUID } from 'node:crypto'
import type { BotAccountSwitch } from '../../../shared/origin/bot-accounts/bot-account-switch'
import { structuredAgentSessionMessageSendMutation } from '../../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE } from '../../../shared/native-chat/transcript/continuation/native-chat-usage-limit-cut'
import type { StructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { agentAccountSwitchRow } from '../../native-chat/agent-session-wire/host/structured-agent-session-saved-account-switch'
import { connectorClaimFor } from '../../native-chat/agent-session-wire/recovery/structured-agent-session-connector-claims'
import {
  usageLimitContinueMessageId,
  usageLimitContinueTag
} from '../../native-chat/agent-session-wire/recovery/structured-agent-session-usage-limit-chain'
import { writeStructuredAgentSessionOrcaNote } from '../../native-chat/agent-session-wire/structured-agent-session-orca-note'

const CALLER = { callerKey: 'trusted-local:bot-account-fallback' }

/** O apelido da conta; sem apelido (conta fixada por fora da cadeia), o rótulo dela. */
const accountName = (side: { alias: string | null; label: string | null }): string =>
  side.alias ?? side.label ?? 'the previous account'

/** O aviso da troca no histórico do chat; uma falha só é registrada. */
export async function noteSwitchInChat(
  host: Pick<StructuredAgentSessionHost, 'deps' | 'conversation'>,
  entry: BotAccountSwitch
): Promise<void> {
  const row = agentAccountSwitchRow({
    from: accountName(entry.from),
    to: accountName(entry.to),
    cause: 'usage-limit'
  })
  await writeStructuredAgentSessionOrcaNote(
    host,
    entry.sessionId,
    `bot-account-switch:${entry.at}`,
    row
  ).catch((error: unknown) => console.warn('[bots] aviso de troca de conta não gravado:', error))
}

/** Continua o turno cortado na conta nova; `model` troca o modelo junto, quando a alternativa pede. */
export async function continueOnSwitchedAccount(
  host: Pick<StructuredAgentSessionHost, 'deps' | 'send'>,
  cut: { sessionId: string; turnItemId: string; resetsAt: number },
  provider: string,
  model: string | null
): Promise<void> {
  const at = Date.now()
  const claim = await connectorClaimFor(cut.sessionId, {
    turnId: cut.turnItemId,
    kind: 'usage_limit'
  })
  const mutation = structuredAgentSessionMessageSendMutation({
    sessionId: cut.sessionId,
    // Na cadeia do corte, como uma continuação automática: o limite de continuações vale.
    clientOperationId: usageLimitContinueMessageId(
      at,
      usageLimitContinueTag(cut),
      randomUUID().replaceAll('-', '').slice(0, 16)
    ),
    expectedRuntimeFence: host.deps.store.getRecord(cut.sessionId)?.lease.runtimeFence ?? null,
    body: {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE }],
      ...(claim ? { connectorClaim: claim } : {})
    },
    usageLimitContinuationOfTurnItemId: cut.turnItemId,
    ...(model ? { options: { model }, optionsAgent: provider } : {})
  })
  const result = await host.send(CALLER, mutation)
  if (!result.ok) {
    console.warn('[bots] continuação na conta nova recusada:', result.refusal)
  }
}
