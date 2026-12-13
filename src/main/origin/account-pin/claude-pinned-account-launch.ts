// ORCA-ORIGIN: ponteiro FIXO por conta para sessões Claude fixadas. O ponteiro global
// (`claude-profiles/selected-host`) segue a seleção; este nunca muda, então a função `claude` do shell
// de um terminal fixado relê sempre a mesma conta.

import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { writeFileAtomically } from '../../filesystem/atomic-file-publication'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import type { ClaudeRuntimeAuthPreparation } from '../../claude-accounts/runtime-auth/runtime-auth-types'
import { isPinnedAccountId } from '../../../shared/origin/account-pin/agent-account-pin'
import { prepareClaudeProfileForLaunch } from '../../claude-accounts/profiles/routing/claude-profile-launch-preparation'
import type { ClaudeProfileDescriptor } from '../../claude-accounts/profiles/claude-profile-paths'
import type { ClaudeProfileSetupReport } from '../../claude-accounts/profiles/setup/claude-profile-setup'

/** `<dataRoot>/claude-profiles/pinned/<accountId>`, ao lado do ponteiro global. */
export function claudePinnedPointerPath(globalPointerPath: string, accountId: string): string {
  if (!isPinnedAccountId(accountId)) {
    // O id vira nome de arquivo: nada de separadores nem `..`.
    throw new Error('Malformed pinned Claude account id')
  }
  return join(dirname(globalPointerPath), 'pinned', accountId)
}

/** Grava o ponteiro fixo da conta e devolve o preparo que uma sessão fixada aplica ao env. */
export function publishClaudePinnedPointer(
  globalPointerPath: string,
  accountId: string,
  home: string
): ClaudeRuntimeAuthPreparation {
  const pointerPath = claudePinnedPointerPath(globalPointerPath, accountId)
  if (!existsSync(pointerPath) || readFileSync(pointerPath, 'utf8') !== home) {
    mkdirSync(dirname(pointerPath), { recursive: true, mode: 0o700 })
    writeFileAtomically(pointerPath, home, { mode: 0o600 })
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

/** `ClaudeProfileRouter.prepareAccountLaunch`: prepara a pasta da conta como um launch normal
 *  (setup inicial obrigatório, refresh com espera curta) e publica o ponteiro fixo dela. Não lê
 *  nem escreve a seleção global. */
export async function pinnedClaudeLaunch(
  globalPointerPath: string,
  profile: ClaudeProfileDescriptor,
  setUp: (profile: ClaudeProfileDescriptor) => Promise<ClaudeProfileSetupReport>
): Promise<ClaudeRuntimeAuthPreparation> {
  await prepareClaudeProfileForLaunch(profile, setUp)
  return publishClaudePinnedPointer(globalPointerPath, profile.accountId, profile.home)
}
