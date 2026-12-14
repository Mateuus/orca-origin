// ORCA-ORIGIN: conta fixada por lançamento. Uma sessão com pin roda só naquela conta gerenciada,
// pela vida inteira, sem mexer na seleção global e sem cair nela quando algo falha.

import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** Ids de conta gerenciada são UUIDs ou slugs; nada que vire caminho ou argumento de shell. */
export const PINNED_ACCOUNT_ID_PATTERN = /^[a-zA-Z0-9_-]+$/
const MAX_PINNED_ACCOUNT_ID_LENGTH = 128

/** Carrega o pin no env do agente de terminal: sobrevive a sleep, reinício e reanexação do daemon
 *  porque `SleepingAgentLaunchConfig.agentEnv` e as notas do daemon copiam o env inteiro. */
export const ORCA_PINNED_ACCOUNT_ID_ENV = 'ORCA_PINNED_ACCOUNT_ID'

/** Anunciada pelo host que lê `accountId`; um host antigo descartaria o campo e lançaria na conta
 *  selecionada, então o CLI recusa `--account` sem ela. */
export const AGENT_LAUNCH_ACCOUNT_PIN_RUNTIME_CAPABILITY = 'agent.launch.account-pin.v1' as const

export const AGENT_LAUNCH_ACCOUNT_INVALID_CODE = 'agent_launch_account_invalid' as const

export type AgentLaunchAccountInvalidReason =
  | 'not_found'
  | 'wrong_provider'
  | 'wrong_runtime'
  | 'signed_out'
  | 'unsupported_host'
  /** SSH ou servidor Orca: as contas do desktop não vão até lá. No host WSL (orcad na distro) só os
   *  chats dos bots fixam, com as contas que o desktop mandou para a distro; sem elas, isto. */
  | 'remote_host'

/** Só Claude e Codex têm contas gerenciadas que um lançamento pode fixar. */
export type PinnableAccountAgent = 'claude' | 'codex'

export function isPinnableAccountAgent(agent: string): agent is PinnableAccountAgent {
  return agent === 'claude' || agent === 'codex'
}

export function isPinnedAccountId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_PINNED_ACCOUNT_ID_LENGTH &&
    PINNED_ACCOUNT_ID_PATTERN.test(value)
  )
}

export const PinnedAccountIdParam = lazyZodSchema(() =>
  z
    .string()
    .max(MAX_PINNED_ACCOUNT_ID_LENGTH, 'Account id too long')
    .regex(PINNED_ACCOUNT_ID_PATTERN, 'Malformed account id')
)

/** O pin que um env de terminal carrega; um valor malformado conta como ausente para leitura,
 *  mas o preflight do spawn recusa (ver `pinnedAccountIdForSpawn`). */
export function pinnedAccountIdOfEnv(
  env: Readonly<Record<string, string | undefined>> | null | undefined
): string | undefined {
  const value = env?.[ORCA_PINNED_ACCOUNT_ID_ENV]
  return isPinnedAccountId(value) ? value : undefined
}

/** Junta o pin ao env de um terminal; sem pin devolve o env como veio. */
export function withPinnedAccountEnv<Env extends Record<string, string> | undefined>(
  env: Env,
  pinnedAccountId: string | undefined
): Env | Record<string, string> {
  return pinnedAccountId ? { ...env, [ORCA_PINNED_ACCOUNT_ID_ENV]: pinnedAccountId } : env
}

const REASON_MESSAGES: Record<AgentLaunchAccountInvalidReason, string> = {
  not_found: 'A conta {id} não existe entre as contas gerenciadas.',
  wrong_provider: 'A conta {id} não pertence ao agente {agent}.',
  wrong_runtime:
    'A conta {id} foi criada para outro ambiente (o host ou outra distro WSL) e não roda aqui.',
  signed_out: 'A conta {id} está desconectada; entre nela de novo antes de lançar.',
  unsupported_host:
    'Este lançamento não pode fixar a conta {id}: o Orca não tem como aplicá-la aqui (terminal reaproveitado, chat no WSL ou serviço de contas indisponível neste processo).',
  remote_host:
    'Este lançamento não pode fixar a conta {id}: sessões por SSH ou num servidor Orca não fixam conta; só as deste computador, nativas ou no WSL. Num host WSL, só os chats dos bots fixam, depois que o Orca deste computador manda as contas da distro.'
}

export function agentLaunchAccountInvalidMessage(
  reason: AgentLaunchAccountInvalidReason,
  accountId: string,
  agent: string
): string {
  return REASON_MESSAGES[reason].replace('{id}', accountId).replace('{agent}', agent)
}
