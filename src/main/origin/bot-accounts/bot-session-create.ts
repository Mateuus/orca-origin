// ORCA-ORIGIN: o create de um chat de bot com a conta do bot. Sem conta própria, é o create de sempre;
// com ela, o chat nasce fixado na conta principal, ou nada é criado e o motivo volta como erro.

import type { Bot } from '../../../shared/bot-types'
import { createBackgroundStructuredAgentSession } from '../../runtime/rpc/methods/structured-agent-session-create-background'
import type { createStructuredAgentSessionForWorktree } from '../../runtime/rpc/methods/structured-sessions/creation/structured-agent-session-create'
import { createStructuredAgentSessionForWorktreeLazily } from '../../runtime/rpc/methods/structured-sessions/creation/structured-agent-session-create-lazy'
import { botNewSessionAccountId } from './bot-session-account'

type CreateArgs = Omit<Parameters<typeof createStructuredAgentSessionForWorktree>[0], 'accountId'>

/** `background`: sem aba (trabalho em segundo plano ou chat listado com outra pessoa). */
export async function createBotStructuredSession(
  bot: Bot,
  background: boolean,
  args: CreateArgs
): ReturnType<typeof createStructuredAgentSessionForWorktree> {
  const accountId = await botNewSessionAccountId(args.runtime, bot)
  const create = background
    ? createBackgroundStructuredAgentSession
    : createStructuredAgentSessionForWorktreeLazily
  return create({ ...args, ...(accountId ? { accountId } : {}) })
}
