// ORCA-ORIGIN: `orca orchestration worker-start --account <id|email|nome>`. Resolve a conta do worker
// como `orca agent launch --account` e recusa um host que descartaria o campo.

import type { HandlerContext } from '../dispatch/dispatch'
import { getRequiredStringFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'
import type { RuntimeStatus } from '../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { AGENT_LAUNCH_ACCOUNT_PIN_RUNTIME_CAPABILITY } from '../../shared/origin/account-pin/agent-account-pin'
import { resolveLaunchAccountId } from '../accounts/account-selection'

export async function resolveWorkerStartAccountId(
  ctx: HandlerContext,
  agent: string | undefined
): Promise<string> {
  const query = getRequiredStringFlag(ctx.flags, 'account')
  if (!agent) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--account precisa de --agent claude ou --agent codex explícito.'
    )
  }
  const status = await ctx.client.call<RuntimeStatus>('status.get')
  if (!status.result.capabilities?.includes(AGENT_LAUNCH_ACCOUNT_PIN_RUNTIME_CAPABILITY)) {
    throw new RuntimeClientError(
      'incompatible_runtime',
      'Este host do Orca não fixa conta por worker. Atualize o Orca no host de execução ou omita --account.'
    )
  }
  return resolveLaunchAccountId(ctx, agent, query)
}
