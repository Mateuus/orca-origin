// ORCA-ORIGIN: as contas que os bots de um host WSL (orcad na distro) podem fixar. O desktop é dono das
// contas e dos apelidos; ele resolve, para o ambiente `wsl:<distro>`, cada apelido em `accountId` e
// prepara a pasta de cada conta vinculada com o mesmo preparo de um terminal fixado nessa distro.
// Daqui para o orcad vão só ids, nomes de apelido, rótulos e caminhos dentro da distro: nada de
// token, credencial ou cookie. O orcad guarda a última versão para os bots rodarem sem o desktop.

import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { AgentLaunchAccountEnv } from '../../agent-launch/startup/agent-launch-account-env'
import { isValidProjectAgentAliasName } from '../../project-agents/project-agent-ids'
import type {
  ProjectAgentAccount,
  ProjectAgentAlias,
  ProjectAgentEnvironment
} from '../../project-agents/project-agent-types'
import {
  isPinnableAccountAgent,
  PinnedAccountIdParam,
  type AgentLaunchAccountInvalidReason
} from '../account-pin/agent-account-pin'

export const BOT_ACCOUNT_SET_HOST_PINS_METHOD = 'bots.account.setHostPins'

const MAX_ACCOUNTS = 64
const MAX_ALIASES = 256

const REFUSAL_REASONS = [
  'not_found',
  'wrong_provider',
  'wrong_runtime',
  'signed_out',
  'unsupported_host',
  'remote_host'
] as const satisfies readonly AgentLaunchAccountInvalidReason[]

const Provider = lazyZodSchema(() => z.enum(['claude', 'codex']))

/** O env de lançamento da conta já preparado pelo desktop, ou por que ele não fixaria a conta. */
const HostAccountPin = lazyZodSchema(() =>
  z.union([
    z.object({ env: AgentLaunchAccountEnv }).strict(),
    z.object({ refused: z.enum(REFUSAL_REASONS) }).strict()
  ])
)

const HostPinnableAccount = lazyZodSchema(() =>
  z
    .object({
      provider: Provider,
      id: PinnedAccountIdParam,
      email: z.string().max(320),
      displayName: z.string().max(200).nullable(),
      signedOut: z.boolean(),
      pin: HostAccountPin
    })
    .strict()
)

const HostAliasBinding = lazyZodSchema(() =>
  z
    .object({
      name: z.string().refine(isValidProjectAgentAliasName, { message: 'Invalid account alias' }),
      claude: PinnedAccountIdParam.nullable(),
      codex: PinnedAccountIdParam.nullable()
    })
    .strict()
)

export const WslHostAccountPinsParams = lazyZodSchema(() =>
  z
    .object({
      /** A distro do host; o orcad confere que é a dele. */
      wslDistro: z.string().trim().min(1).max(64),
      /** As contas da distro vinculadas a algum apelido, com o pin preparado de cada uma. */
      accounts: z.array(HostPinnableAccount).max(MAX_ACCOUNTS),
      /** Todos os apelidos, com a conta de cada provedor neste ambiente (null: sem vínculo). */
      aliases: z.array(HostAliasBinding).max(MAX_ALIASES)
    })
    .strict()
)

export type WslHostAccountPins = z.infer<typeof WslHostAccountPinsParams>
export type WslHostPinnableAccount = WslHostAccountPins['accounts'][number]

export function wslHostEnvironment(
  pins: Pick<WslHostAccountPins, 'wslDistro'>
): ProjectAgentEnvironment {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: o schema limita a distro; o formato é o de `ProjectAgentEnvironment`.
  return `wsl:${pins.wslDistro}` as ProjectAgentEnvironment
}

/** Os apelidos no formato dos agentes de projeto, só com os vínculos deste ambiente. */
export function wslHostAliasMap(pins: WslHostAccountPins): Record<string, ProjectAgentAlias> {
  const environment = wslHostEnvironment(pins)
  const aliases: Record<string, ProjectAgentAlias> = {}
  for (const alias of pins.aliases) {
    aliases[alias.name] = {
      name: alias.name,
      createdAt: 0,
      bindings: {
        ...(alias.claude ? { claude: { [environment]: alias.claude } } : {}),
        ...(alias.codex ? { codex: { [environment]: alias.codex } } : {})
      }
    }
  }
  return aliases
}

/** As contas no formato dos agentes de projeto (sem caminho nem credencial). */
export function wslHostAccounts(pins: WslHostAccountPins): ProjectAgentAccount[] {
  const environment = wslHostEnvironment(pins)
  return pins.accounts.map((account) => ({
    id: account.id,
    provider: account.provider,
    email: account.email,
    displayName: account.displayName,
    environment,
    selected: false,
    signedOut: account.signedOut
  }))
}

/** Onde um chat estruturado do orcad roda: só o local nativo dele (a própria distro) fixa conta. */
export type WslHostPinLocation = { executionHostId: string; wslDistro: string | null } | null

/** Por que o orcad de um host WSL não fixaria `accountId` num chat de `agent`; null fixa. Sem as
 *  contas do desktop (nunca recebidas), recusa como servidor remoto, igual a antes. */
export function wslHostPinRefusal(
  pins: WslHostAccountPins | null,
  agent: string,
  accountId: string,
  location: WslHostPinLocation
): AgentLaunchAccountInvalidReason | null {
  // Um chat deste orcad que roda em outro host (SSH, servidor) não usa as contas da distro.
  if (location && (location.executionHostId !== 'local' || location.wslDistro !== null)) {
    return 'remote_host'
  }
  if (!pins) {
    return 'remote_host'
  }
  const account = pins.accounts.find((entry) => entry.id === accountId)
  if (!account) {
    return 'not_found'
  }
  if (!isPinnableAccountAgent(agent) || account.provider !== agent) {
    return 'wrong_provider'
  }
  if (account.signedOut) {
    return 'signed_out'
  }
  return 'refused' in account.pin ? account.pin.refused : null
}

/** O env preparado da conta, só quando ela fixa; nunca o de outra conta nem o da seleção. */
export function wslHostPinnedEnv(
  pins: WslHostAccountPins | null,
  agent: string,
  accountId: string
): Readonly<Record<string, string>> | null {
  if (wslHostPinRefusal(pins, agent, accountId, null)) {
    return null
  }
  const account = pins?.accounts.find((entry) => entry.id === accountId)
  return account && 'env' in account.pin ? account.pin.env : null
}
