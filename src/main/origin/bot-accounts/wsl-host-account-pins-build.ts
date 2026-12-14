// ORCA-ORIGIN: no desktop, as contas fixáveis que vão para o orcad de um host WSL. Os apelidos e as
// contas ficam onde sempre estiveram (o `project-agents.json` e as configurações deste Orca); aqui só
// se resolve cada apelido para o ambiente `wsl:<distro>` e se prepara a pasta de cada conta vinculada
// com o mesmo preparo de um terminal fixado nessa distro. Sai só id, nome, rótulo e caminho na distro.

import {
  AGENT_LAUNCH_ACCOUNT_ENV_KEYS,
  AgentLaunchAccountEnv
} from '../../../shared/agent-launch/startup/agent-launch-account-env'
import {
  isPinnedAccountId,
  type AgentLaunchAccountInvalidReason
} from '../../../shared/origin/account-pin/agent-account-pin'
import type {
  WslHostAccountPins,
  WslHostPinnableAccount
} from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import type { ProjectAgentAliasMap } from '../../../shared/project-agents/project-agent-alias-settings'
import type {
  ProjectAgentAccount,
  ProjectAgentAccountProvider
} from '../../../shared/project-agents/project-agent-types'
import { AgentLaunchAccountInvalidError } from '../account-pin/agent-account-pin-validation'

/** O que só o desktop sabe: as contas, os apelidos e o preparo de cada conta na distro. */
export type WslHostAccountPinsSource = {
  /** As contas gerenciadas deste Orca no formato dos agentes de projeto (com o ambiente de cada). */
  accounts: () => readonly ProjectAgentAccount[]
  aliases: () => Promise<ProjectAgentAliasMap>
  /** O env do Claude fixado na distro (ponteiro fixo + pasta da conta), como num terminal fixado. */
  prepareClaude: (distro: string, accountId: string) => Promise<Readonly<Record<string, string>>>
  /** A home Codex da conta na distro (caminho Linux ou `\\wsl$`), como num terminal fixado. */
  prepareCodexHome: (distro: string, accountId: string) => Promise<string>
  /** O caminho Linux de uma home Codex daquela distro; null se for de outra. */
  guestCodexHome: (home: string, distro: string) => string | null
}

const MAX_ACCOUNTS = 64
const MAX_ALIASES = 256

const sameEnvironment = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

function boundAccount(
  aliases: ProjectAgentAliasMap[string],
  provider: ProjectAgentAccountProvider,
  environment: string
): string | null {
  const byEnvironment = aliases.bindings[provider] ?? {}
  const entry = Object.entries(byEnvironment).find(([key]) => sameEnvironment(key, environment))
  return entry && isPinnedAccountId(entry[1]) ? entry[1] : null
}

function accountEnv(raw: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const env: Record<string, string> = {}
  for (const key of AGENT_LAUNCH_ACCOUNT_ENV_KEYS) {
    const value = raw[key]
    if (value) {
      env[key] = value
    }
  }
  return AgentLaunchAccountEnv.parse(env)
}

async function preparedPin(
  source: WslHostAccountPinsSource,
  distro: string,
  account: ProjectAgentAccount
): Promise<WslHostPinnableAccount['pin']> {
  try {
    if (account.provider === 'claude') {
      const env = accountEnv(await source.prepareClaude(distro, account.id))
      if (!env.CLAUDE_CONFIG_DIR) {
        return { refused: 'unsupported_host' }
      }
      return { env }
    }
    const home = source.guestCodexHome(await source.prepareCodexHome(distro, account.id), distro)
    return home ? { env: accountEnv({ CODEX_HOME: home }) } : { refused: 'wrong_runtime' }
  } catch (error) {
    if (error instanceof AgentLaunchAccountInvalidError) {
      return { refused: error.reason }
    }
    console.warn(`[bots] conta ${account.id} não preparada para o host WSL ${distro}:`, error)
    return { refused: 'unsupported_host' satisfies AgentLaunchAccountInvalidReason }
  }
}

/** As contas fixáveis de `distro`: todos os apelidos, e as contas da distro vinculadas a algum deles
 *  já preparadas. Contas desconectadas vão recusadas, sem preparo. */
export async function buildWslHostAccountPins(
  distro: string,
  source: WslHostAccountPinsSource
): Promise<WslHostAccountPins> {
  const environment = `wsl:${distro}`
  const aliases = Object.values(await source.aliases())
    .slice(0, MAX_ALIASES)
    .map((alias) => ({
      name: alias.name,
      claude: boundAccount(alias, 'claude', environment),
      codex: boundAccount(alias, 'codex', environment)
    }))
  const bound = new Set(aliases.flatMap((alias) => [alias.claude, alias.codex]))
  const candidates = source
    .accounts()
    .filter(
      (account) =>
        sameEnvironment(account.environment, environment) &&
        bound.has(account.id) &&
        isPinnedAccountId(account.id)
    )
    .slice(0, MAX_ACCOUNTS)
  const accounts: WslHostPinnableAccount[] = []
  for (const account of candidates) {
    accounts.push({
      provider: account.provider,
      id: account.id,
      email: account.email.slice(0, 320),
      displayName: account.displayName?.slice(0, 200) ?? null,
      signedOut: account.signedOut,
      pin: account.signedOut
        ? { refused: 'signed_out' }
        : await preparedPin(source, distro, account)
    })
  }
  return { wslDistro: distro, accounts, aliases }
}
