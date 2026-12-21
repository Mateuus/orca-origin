import { join } from 'node:path'
import {
  directoryAccountBinding,
  type AcpAccountBinding
} from '../../acp/launch/acp-account-binding'
import {
  getManagedDataAccountService,
  type ManagedDataAccountService
} from '../../managed-data-accounts/service'
import {
  mirrorMuseSettingsIntoProfile,
  museProfileEnvironment
} from '../muse-accounts/muse-account-profile'

type AccountReader = Pick<ManagedDataAccountService, 'list' | 'environmentForAccount'>

const VARIABLE = 'XDG_CONFIG_HOME'

function selectedProfileConfigHome(accounts: AccountReader): string | undefined {
  const selected = accounts.list('muse').activeAccountId
  return selected
    ? museProfileEnvironment(accounts.environmentForAccount('muse', selected)).XDG_CONFIG_HOME
    : undefined
}

/** Chats novos do Muse abrem na conta Muse escolhida em Contas; sem nenhuma, no `~/.config`
 *  do ambiente de lançamento. O Muse lê o login de `$XDG_CONFIG_HOME/muse/auth.json`. */
export function museAcpAccountBinding(
  managedAccounts: () => AccountReader = getManagedDataAccountService
): AcpAccountBinding {
  const binding = directoryAccountBinding(VARIABLE, (homePath) => join(homePath, '.config'))
  return {
    ...binding,
    recordsLaunchHome: true,
    resolve: async (input) => {
      const path = selectedProfileConfigHome(managedAccounts())
      return path ? { variable: VARIABLE, path } : binding.resolve(input)
    },
    // O perfil tem só o login; o settings.json principal (hooks do Orca) é espelhado nele.
    prepare: async (env) => {
      const profile = selectedProfileConfigHome(managedAccounts())
      if (profile && env[VARIABLE] === profile) {
        await mirrorMuseSettingsIntoProfile(profile)
      }
    }
  }
}
