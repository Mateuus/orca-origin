// ORCA-ORIGIN: a conta fixada de um chat estruturado no orcad de um host WSL. O orcad roda dentro da
// distro e enxerga as pastas de conta pelo próprio disco: usa a pasta que o desktop preparou para a
// conta (`claude-profiles/<id>/home`, `codex-accounts/<id>/home`), conferida pelo layout e pelos
// marcadores do Orca, com o mesmo refresh que ele já faz na conta selecionada. Nunca lê credencial,
// nunca cria pasta de conta e nunca cai na conta selecionada da distro.

import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { posix } from 'node:path'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import {
  wslHostPinRefusal,
  wslHostPinnedEnv,
  type WslHostAccountPins
} from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import { claudeProfileMarkerPath } from '../../claude-accounts/profiles/claude-profile-paths'
import { wslClaudeProfile } from '../../claude-accounts/profiles/wsl/claude-profile-wsl-paths'
import type { ClaudeRuntimeAuthPreparation } from '../../claude-accounts/runtime-auth/runtime-auth-types'
import {
  claudeStateFileAsync,
  readClaudeFolderLoginAsync
} from '../../claude-accounts/sign-in/claude-account-folder'
import { getSystemCodexHomePath } from '../../codex/configuration/homes/codex-home-paths'
import { GUEST_CODEX_ACCOUNTS_ROOT_SEGMENTS } from '../../codex-accounts/managed-homes/guest-codex-account-homes'
import { readOwnedHostCodexManagedHome } from '../../codex-accounts/managed-homes/host-codex-managed-home-ownership'
import { createWslHostClaudeProfileRefresh } from '../../orcad/account-launch/orcad-wsl-host-claude-profile-refresh'
import {
  currentWslHostAccountPins,
  wslHostCodexHomeSelector
} from '../bot-accounts/wsl-host-account-pins-state'
import { AgentLaunchAccountInvalidError } from './agent-account-pin-validation'
import type { CodexPinnedAccountHomes } from './codex-pinned-account-home'

/** O que os chats fixados pedem ao roteador do Claude (`ClaudeProfileRouter`). */
export type PinnedClaudeRoute = {
  accountHome: (accountId: string) => string
  prepareAccountLaunch: (accountId: string) => Promise<ClaudeRuntimeAuthPreparation>
}

type HostDeps = {
  pins: WslHostAccountPins
  userHome: string
  hasFile: (path: string) => Promise<boolean>
  refresh: ReturnType<typeof createWslHostClaudeProfileRefresh>
  hasOwnLogin: (home: string) => Promise<boolean>
}

function refuse(pins: WslHostAccountPins, agent: string, accountId: string): never {
  const reason = wslHostPinRefusal(pins, agent, accountId, null) ?? 'unsupported_host'
  throw new AgentLaunchAccountInvalidError(reason, accountId, agent)
}

/** O env da conta Claude preparado pelo desktop, só se aponta para a pasta da própria conta. */
function claudeAccount(
  deps: HostDeps,
  accountId: string
): { home: string; env: Readonly<Record<string, string>> } {
  const { pins } = deps
  const env = wslHostPinnedEnv(pins, 'claude', accountId)
  const home = wslClaudeProfile(deps.userHome, pins.wslDistro, accountId).profile.home
  const configDir = env?.CLAUDE_CONFIG_DIR
  if (!env || !configDir || posix.normalize(configDir) !== home) {
    refuse(pins, 'claude', accountId)
  }
  return { home, env }
}

export function wslHostClaudeRoute(deps: HostDeps): PinnedClaudeRoute {
  return {
    accountHome: (accountId) => claudeAccount(deps, accountId).home,
    prepareAccountLaunch: async (accountId) => {
      const { home, env } = claudeAccount(deps, accountId)
      const { profile } = wslClaudeProfile(deps.userHome, deps.pins.wslDistro, accountId)
      // A pasta é montada pelo desktop quando a conta entra; sem ela não há o que fixar.
      if (!(await deps.hasFile(claudeProfileMarkerPath(profile)))) {
        throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'claude')
      }
      // O refresh do orcad para a conta selecionada, aqui na pasta da conta fixada.
      await deps.refresh({ wslDistro: deps.pins.wslDistro, claude: { ...env }, terminal: {} })
      if (!(await deps.hasOwnLogin(home))) {
        throw new AgentLaunchAccountInvalidError('signed_out', accountId, 'claude')
      }
      const pointer = env[CLAUDE_PROFILE_POINTER_ENV]
      return {
        configDir: home,
        envPatch: {
          ...(pointer ? { [CLAUDE_PROFILE_POINTER_ENV]: pointer } : {}),
          CLAUDE_CONFIG_DIR: home,
          [CLAUDE_INJECTED_CONFIG_DIR_ENV]: home
        },
        provenance: `profile:${accountId}`
      }
    }
  }
}

/** A home Codex da conta, só se for a pasta gerida pelo Orca para este id. Conferida só pelo caminho
 *  (sem disco): o marcador de dono é lido no preparo, sem bloquear o loop do orcad. */
function codexHome(pins: WslHostAccountPins, accountId: string, userHome: string): string {
  const env = wslHostPinnedEnv(pins, 'codex', accountId)
  const home = posix.join(userHome, ...GUEST_CODEX_ACCOUNTS_ROOT_SEGMENTS, accountId, 'home')
  const candidate = env?.CODEX_HOME?.trim()
  if (!candidate?.startsWith('/') || posix.normalize(candidate) !== home) {
    refuse(pins, 'codex', accountId)
  }
  return home
}

export function wslHostCodexHomes(
  pins: WslHostAccountPins,
  userHome: string = homedir()
): CodexPinnedAccountHomes {
  return {
    read: (accountId) => codexHome(pins, accountId, userHome),
    prepare: async (accountId, launchEnv) => {
      const home = codexHome(pins, accountId, userHome)
      // A pasta é do Orca e desta conta (marcador de dono); senão não há o que fixar.
      const owned = await readOwnedHostCodexManagedHome({
        candidatePath: home,
        managedAccountsRoot: posix.join(userHome, ...GUEST_CODEX_ACCOUNTS_ROOT_SEGMENTS),
        systemCodexHomePath: getSystemCodexHomePath(),
        expectedAccountId: accountId
      })
      if (!owned) {
        refuse(pins, 'codex', accountId)
      }
      const select = wslHostCodexHomeSelector()
      // Os hooks de status desta home, como numa home mandada pelo desktop.
      const selected = select
        ? await select(undefined, { ...launchEnv, CODEX_HOME: home }, { launchesCodex: true })
        : home
      if (selected !== home) {
        throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'codex')
      }
      return home
    }
  }
}

let refresh: ReturnType<typeof createWslHostClaudeProfileRefresh> | null = null

/** O roteador de contas fixadas do Claude neste orcad de host WSL; undefined em qualquer outro. */
export function wslHostPinnedClaudeRoute(): PinnedClaudeRoute | undefined {
  const pins = currentWslHostAccountPins()
  if (!pins) {
    return undefined
  }
  const userHome = homedir()
  refresh ??= createWslHostClaudeProfileRefresh()
  return wslHostClaudeRoute({
    pins,
    userHome,
    hasFile: (path) =>
      access(path).then(
        () => true,
        () => false
      ),
    refresh,
    hasOwnLogin: async (home) =>
      (await readClaudeFolderLoginAsync(await claudeStateFileAsync(home, userHome))) !== null
  })
}

/** As homes Codex fixadas neste orcad de host WSL; undefined em qualquer outro. */
export function wslHostPinnedCodexHomes(): CodexPinnedAccountHomes | undefined {
  const pins = currentWslHostAccountPins()
  return pins ? wslHostCodexHomes(pins) : undefined
}
