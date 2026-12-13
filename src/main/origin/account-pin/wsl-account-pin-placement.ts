// ORCA-ORIGIN: onde uma sessão fixada roda (host nativo ou uma distro WSL) e onde a conta pedida
// vive. O pin só vale quando os dois coincidem: conta do host no host, conta da distro X na distro X.

import { parseWslUncPath } from '../../../shared/file-access/wsl-paths'
import type {
  ClaudeManagedAccount,
  CodexManagedAccount
} from '../../../shared/agent-accounts/managed-account-types'

export type PinnedAccountPlace =
  | { kind: 'host' }
  | { kind: 'wsl'; distro: string }
  /** WSL sem distro conhecida, ou caminhos de distros diferentes: não há onde fixar com certeza. */
  | { kind: 'ambiguous' }

/** O alvo de seleção do Orca (`ClaudeAccountSelectionTarget`); sem `runtime` é o host. */
export type PinnedAccountTarget = { runtime?: 'host' | 'wsl'; wslDistro?: string | null }

function distroKey(distro: string): string {
  return distro.trim().toLowerCase()
}

export function sameWslDistro(a: string | null | undefined, b: string): boolean {
  return Boolean(a?.trim()) && distroKey(a ?? '') === distroKey(b)
}

/** O lugar do lançamento a partir do alvo de spawn (quando já resolvido) e dos caminhos `\\wsl$`. */
export function pinnedAccountPlace(
  target: PinnedAccountTarget | undefined,
  paths: readonly (string | null | undefined)[]
): PinnedAccountPlace {
  const distros = new Map<string, string>()
  if (target?.runtime === 'wsl') {
    const distro = target.wslDistro?.trim()
    if (!distro) {
      return { kind: 'ambiguous' }
    }
    distros.set(distroKey(distro), distro)
  }
  for (const path of paths) {
    const wsl = path ? parseWslUncPath(path) : null
    if (wsl?.distro.trim()) {
      distros.set(distroKey(wsl.distro), wsl.distro.trim())
    }
  }
  if (distros.size > 1) {
    return { kind: 'ambiguous' }
  }
  const [distro] = distros.values()
  return distro ? { kind: 'wsl', distro } : { kind: 'host' }
}

/** A distro da conta Claude; null = conta do host. Uma conta WSL sem distro devolve ''. */
export function claudeAccountWslDistro(account: ClaudeManagedAccount): string | null {
  return account.managedAuthRuntime === 'wsl' ? (account.wslDistro?.trim() ?? '') : null
}

/** A distro da conta Codex, incluindo o layout antigo de home `\\wsl$`; null = conta do host. */
export function codexAccountWslDistro(account: CodexManagedAccount): string | null {
  if (account.managedHomeRuntime === 'wsl') {
    return account.wslDistro?.trim() ?? ''
  }
  return parseWslUncPath(account.managedHomePath)?.distro.trim() ?? null
}

/** A conta roda no lugar do lançamento? */
export function accountRunsAt(accountDistro: string | null, place: PinnedAccountPlace): boolean {
  if (place.kind === 'host') {
    return accountDistro === null
  }
  return place.kind === 'wsl' && sameWslDistro(accountDistro, place.distro)
}
