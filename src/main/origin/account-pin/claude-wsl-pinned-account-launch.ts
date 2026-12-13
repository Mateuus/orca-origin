// ORCA-ORIGIN: ponteiro FIXO por conta para sessões Claude fixadas numa distro WSL. O ponteiro da
// seleção da distro (`claude-profiles/selected-wsl-<build>`) segue a seleção; este fica em
// `claude-profiles/pinned-wsl-<build>/<accountId>`, dentro da distro, e só aponta para a pasta da
// própria conta (a mesma que o Orca já prepara para ela). Nenhuma credencial é lida nem copiada.

import { posix } from 'node:path'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import { parseWslUncPath, toWindowsWslPath } from '../../../shared/file-access/wsl-paths'
import { isPinnedAccountId } from '../../../shared/origin/account-pin/agent-account-pin'
import { getWslHomeAsync } from '../../wsl/discovery/distro-catalog'
import type { ClaudeProfileDescriptor } from '../../claude-accounts/profiles/claude-profile-paths'
import {
  wslClaudeProfile,
  wslClaudeProfilePointer
} from '../../claude-accounts/profiles/wsl/claude-profile-wsl-paths'
import { claudeProfileSetupFailed } from '../../claude-accounts/profiles/routing/claude-profile-launch-errors'
import type { ClaudeRuntimeAuthPreparation } from '../../claude-accounts/runtime-auth/runtime-auth-types'
import { AgentLaunchAccountInvalidError } from './agent-account-pin-validation'

/** O que o roteador WSL do Claude sabe fazer na distro (tudo por `wsl.exe` ou pelo share `\\wsl$`). */
export type PinnedWslClaudeGuest = {
  /** A pasta da conta já foi montada pelo setup do Orca (marcador presente)? */
  hasMarker: (profile: ClaudeProfileDescriptor) => Promise<boolean>
  /** O setup normal da conta na distro (o mesmo da seleção). */
  setUp: (guestHome: string) => Promise<void>
  /** A pasta da conta tem login próprio (`.claude.json` com conta)? */
  ownLogin: (stateFile: string) => Promise<boolean>
  /** Escrita atômica do ponteiro pela distro. */
  writePointer: (pointer: string, home: string) => Promise<void>
  /** Home Linux do usuário da distro; padrão: o catálogo de distros do Orca. */
  guestHome?: (distro: string) => Promise<string | null>
}

/** `.local/share/orca/claude-profiles/pinned-wsl-<build>/<accountId>`, relativo à home da distro. */
export function claudeWslPinnedPointer(hostDataRoot: string, accountId: string): string {
  if (!isPinnedAccountId(accountId)) {
    // O id vira nome de arquivo dentro da distro: nada de separadores nem `..`.
    throw new Error('Malformed pinned Claude account id')
  }
  const selected = wslClaudeProfilePointer(hostDataRoot)
  const pinnedDir = posix.basename(selected).replace(/^selected-/, 'pinned-')
  return posix.join(posix.dirname(selected), pinnedDir, accountId)
}

async function defaultGuestHome(distro: string): Promise<string | null> {
  return parseWslUncPath((await getWslHomeAsync(distro)) ?? '')?.linuxPath ?? null
}

/** `ClaudeWslProfileRouter.prepareAccountLaunch`: prepara a pasta da conta na distro como um launch
 *  normal (setup inicial obrigatório, refresh em segundo plano), exige login próprio e publica o
 *  ponteiro fixo. Não lê nem escreve o ponteiro da seleção da distro. */
export async function pinnedWslClaudeLaunch(
  distro: string,
  accountId: string,
  hostDataRoot: string,
  guest: PinnedWslClaudeGuest
): Promise<ClaudeRuntimeAuthPreparation> {
  const pointerRelative = claudeWslPinnedPointer(hostDataRoot, accountId)
  const guestHome = await (guest.guestHome ?? defaultGuestHome)(distro)
  if (!guestHome?.startsWith('/')) {
    throw new Error(`Could not read the home folder of WSL distro ${distro}.`)
  }
  const { profile } = wslClaudeProfile(guestHome, distro, accountId)
  if (!(await guest.hasMarker(profile))) {
    await guest.setUp(guestHome).catch((error: unknown) => {
      console.warn('[claude-profile] WSL pinned account setup failed:', error)
      throw claudeProfileSetupFailed()
    })
  } else {
    // Subir o Node da distro a cada refresh atrasaria o launch, como na seleção.
    guest.setUp(guestHome).catch((error: unknown) => {
      console.warn('[claude-profile] WSL pinned account refresh failed:', error)
    })
  }
  // Sem login próprio (conta legada coberta pelo System default da distro) não há o que fixar.
  if (!(await guest.ownLogin(posix.join(profile.home, '.claude.json')))) {
    throw new AgentLaunchAccountInvalidError('signed_out', accountId, 'claude')
  }
  await guest.writePointer(posix.join(guestHome, pointerRelative), profile.home)
  return {
    configDir: toWindowsWslPath(profile.home, distro),
    runtime: 'wsl',
    wslDistro: distro,
    wslLinuxConfigDir: profile.home,
    envPatch: {
      [CLAUDE_PROFILE_POINTER_ENV]: `~/${pointerRelative}`,
      CLAUDE_CONFIG_DIR: profile.home,
      [CLAUDE_INJECTED_CONFIG_DIR_ENV]: profile.home
    },
    provenance: `profile:${accountId}:wsl:${distro}`,
    readingAccount: { accountId, runtime: 'wsl', wslDistro: distro }
  }
}
