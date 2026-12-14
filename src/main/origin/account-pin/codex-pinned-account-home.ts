// ORCA-ORIGIN: acesso às homes de contas Codex fixadas. Instalado só onde o serviço de runtime home
// existe (desktop e serve); no orcad de um host WSL, as homes da distro que o desktop mandou. Sem
// nenhum dos dois, um lançamento fixado é recusado, nunca levado à seleção global.

import { AgentLaunchAccountInvalidError } from './agent-account-pin-validation'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import { wslHostPinnedCodexHomes } from './wsl-host-pinned-account'

export type CodexPinnedAccountHomes = {
  /** Preparo completo de launch (histórico, config, hooks, sandbox) da home da conta. */
  prepare: (accountId: string, launchEnv: NodeJS.ProcessEnv) => Promise<string>
  /** A mesma home, sem efeitos, para leituras de catálogo e identidade. */
  read: (accountId: string) => string
}

let installed: CodexPinnedAccountHomes | undefined

export function installCodexPinnedAccountHomes(homes: CodexPinnedAccountHomes | undefined): void {
  installed = homes
}

function requireInstalled(accountId: string): CodexPinnedAccountHomes {
  // No orcad de um host WSL, as homes das contas que o desktop mandou para a distro.
  const homes = wslHostPinnedCodexHomes() ?? installed
  if (!homes) {
    throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'codex')
  }
  return homes
}

export function prepareCodexPinnedAccountHome(
  accountId: string,
  launchEnv: NodeJS.ProcessEnv = {}
): Promise<string> {
  return requireInstalled(accountId).prepare(accountId, launchEnv)
}

export function readCodexPinnedAccountHome(accountId: string): string {
  return requireInstalled(accountId).read(accountId)
}

/** Hosts sem o serviço (orcad) não sabem preparar uma home fixada: o pin é recusado lá. */
export function codexPinnedAccountHomesInstalled(): boolean {
  return installed !== undefined
}

/** Conferência pós-preparo: a home que o spawn vai usar tem de ser a da conta fixada. */
export function assertCodexPinnedHome(accountId: string, preparedHome: string | null): void {
  const expected = readCodexPinnedAccountHome(accountId)
  if (
    !preparedHome ||
    normalizeRuntimePathForComparison(preparedHome) !== normalizeRuntimePathForComparison(expected)
  ) {
    throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, 'codex')
  }
}
