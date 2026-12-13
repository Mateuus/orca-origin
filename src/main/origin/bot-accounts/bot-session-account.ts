// ORCA-ORIGIN: a conta em que uma conversa nova de bot nasce. Sem conta configurada, nada muda; com
// ela, a conversa nasce fixada na conta principal (nunca na do fallback em uso por outra conversa) ou
// não nasce, com o motivo. A seleção global nunca é plano B.

import type { Bot } from '../../../shared/bot-types'
import {
  agentLaunchAccountInvalidMessage,
  isPinnableAccountAgent,
  type AgentLaunchAccountInvalidReason
} from '../../../shared/origin/account-pin/agent-account-pin'
import {
  botSessionAccount,
  type BotAccountProblem
} from '../../../shared/origin/bot-accounts/bot-account-chain'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { OrchestrationError } from '../../runtime/orchestration/orchestration-error'

export const BOT_ACCOUNT_UNAVAILABLE_CODE = 'bot_account_unavailable'

const ALIAS_PROBLEMS: Partial<Record<BotAccountProblem, string>> = {
  'alias-missing': 'O apelido de conta "{alias}" do bot não existe mais neste computador.',
  'alias-unbound': 'O apelido "{alias}" não tem conta {agent} vinculada no ambiente deste bot.',
  'account-missing': 'A conta do apelido "{alias}" não está mais entre as contas gerenciadas.'
}

function refusalError(bot: Bot, alias: string, problem: BotAccountProblem): Error {
  const aliasMessage = ALIAS_PROBLEMS[problem]
  if (aliasMessage) {
    return new OrchestrationError(
      BOT_ACCOUNT_UNAVAILABLE_CODE,
      aliasMessage.replace('{alias}', alias).replace('{agent}', bot.agent),
      { alias, problem }
    )
  }
  // Problema de pin: a mesma recusa (e a mesma mensagem) de um lançamento fixado.
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: os problemas de apelido saíram acima; o resto é motivo do pin.
  const reason = problem as AgentLaunchAccountInvalidReason
  return new OrchestrationError(
    BOT_ACCOUNT_UNAVAILABLE_CODE,
    agentLaunchAccountInvalidMessage(reason, `"${alias}"`, bot.agent),
    { alias, problem }
  )
}

/** O `accountId` de uma conversa nova do bot; undefined quando ele não tem conta própria. */
export async function botNewSessionAccountId(
  runtime: OrcaRuntimeService,
  bot: Bot
): Promise<string | undefined> {
  // Só Claude e Codex têm contas gerenciadas; nos demais agentes a conta salva fica sem efeito.
  if (!bot.account || !isPinnableAccountAgent(bot.agent)) {
    return undefined
  }
  // Tardio: só bots com conta pagam a leitura dos apelidos e das contas.
  const { readBotAccountHostContext } = await import('./bot-account-host')
  const decision = botSessionAccount((await readBotAccountHostContext(runtime, bot)).chain)
  if (decision.kind === 'refused') {
    throw refusalError(bot, decision.alias, decision.problem)
  }
  return decision.kind === 'pinned' ? decision.accountId : undefined
}
