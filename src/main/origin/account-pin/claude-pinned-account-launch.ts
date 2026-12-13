// ORCA-ORIGIN: ponteiro FIXO por conta para sessões Claude fixadas. O ponteiro global
// (`claude-profiles/selected-host`) segue a seleção; este nunca muda, então a função `claude` do shell
// de um terminal fixado relê sempre a mesma conta.

import { randomUUID } from 'node:crypto'
import { access, lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { renameWithWindowsRetry } from '../../filesystem/windows-rename-retry'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import type { ClaudeRuntimeAuthPreparation } from '../../claude-accounts/runtime-auth/runtime-auth-types'
import { isPinnedAccountId } from '../../../shared/origin/account-pin/agent-account-pin'
import {
  claudeProfileMarkerPath,
  type ClaudeProfileDescriptor
} from '../../claude-accounts/profiles/claude-profile-paths'
import type { ClaudeProfileSetupReport } from '../../claude-accounts/profiles/setup/claude-profile-setup'
import { claudeProfileSetupFailed } from '../../claude-accounts/profiles/routing/claude-profile-launch-errors'

/** `<dataRoot>/claude-profiles/pinned/<accountId>`, ao lado do ponteiro global. */
export function claudePinnedPointerPath(globalPointerPath: string, accountId: string): string {
  if (!isPinnedAccountId(accountId)) {
    // O id vira nome de arquivo: nada de separadores nem `..`.
    throw new Error('Malformed pinned Claude account id')
  }
  return join(dirname(globalPointerPath), 'pinned', accountId)
}

/** Conteúdo atual do ponteiro, ou null quando ainda não existe. */
async function readPinnedPointer(pointerPath: string): Promise<string | null> {
  try {
    return await readFile(pointerPath, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

/** Escrita atômica assíncrona: arquivo temporário ao lado e rename por cima (sem I/O síncrono no main). */
async function writePinnedPointer(pointerPath: string, home: string): Promise<void> {
  await mkdir(dirname(pointerPath), { recursive: true, mode: 0o700 })
  const temporary = `${pointerPath}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, home, { encoding: 'utf8', mode: 0o600 })
    await renameWithWindowsRetry(temporary, pointerPath)
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}

/** Grava o ponteiro fixo da conta e devolve o preparo que uma sessão fixada aplica ao env. */
export async function publishClaudePinnedPointer(
  globalPointerPath: string,
  accountId: string,
  home: string
): Promise<ClaudeRuntimeAuthPreparation> {
  const pointerPath = claudePinnedPointerPath(globalPointerPath, accountId)
  if ((await readPinnedPointer(pointerPath)) !== home) {
    await writePinnedPointer(pointerPath, home)
  }
  return {
    configDir: home,
    runtime: 'host',
    wslDistro: null,
    wslLinuxConfigDir: null,
    envPatch: {
      [CLAUDE_PROFILE_POINTER_ENV]: pointerPath,
      CLAUDE_CONFIG_DIR: home,
      [CLAUDE_INJECTED_CONFIG_DIR_ENV]: home
    },
    provenance: `profile:${accountId}`,
    readingAccount: { accountId, runtime: 'host', wslDistro: null }
  }
}

async function isDirectoryAsync(path: string): Promise<boolean> {
  return lstat(path).then(
    (entry) => entry.isDirectory(),
    () => false
  )
}

/** Mesma regra de `prepareClaudeProfileForLaunch` (claude-profile-launch-preparation.ts), com I/O
 *  assíncrono: o launch fixado roda no main a cada spawn. Primeira construção exige setup; perfil
 *  pronto só ganha um refresh com espera curta. */
async function preparePinnedClaudeProfile(
  profile: ClaudeProfileDescriptor,
  setUp: (profile: ClaudeProfileDescriptor) => Promise<ClaudeProfileSetupReport>,
  waitMs = 5_000
): Promise<void> {
  const prepared =
    (await isDirectoryAsync(profile.home)) &&
    (await access(claudeProfileMarkerPath(profile)).then(
      () => true,
      () => false
    ))
  if (!prepared) {
    const report = await setUp(profile).catch(() => null)
    if (report?.outcome !== 'prepared') {
      throw claudeProfileSetupFailed()
    }
    return
  }
  const refresh = setUp(profile).catch((error: unknown) => {
    console.warn('[claude-profile] Account refresh failed:', error)
  })
  await Promise.race([refresh, new Promise((resolve) => setTimeout(resolve, waitMs).unref())])
}

/** `ClaudeProfileRouter.prepareAccountLaunch`: prepara a pasta da conta como um launch normal
 *  (setup inicial obrigatório, refresh com espera curta) e publica o ponteiro fixo dela. Não lê
 *  nem escreve a seleção global. */
export async function pinnedClaudeLaunch(
  globalPointerPath: string,
  profile: ClaudeProfileDescriptor,
  setUp: (profile: ClaudeProfileDescriptor) => Promise<ClaudeProfileSetupReport>
): Promise<ClaudeRuntimeAuthPreparation> {
  await preparePinnedClaudeProfile(profile, setUp)
  return publishClaudePinnedPointer(globalPointerPath, profile.accountId, profile.home)
}
