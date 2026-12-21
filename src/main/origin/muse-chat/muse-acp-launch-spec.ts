import { join, posix, win32 } from 'node:path'
import type { AcpLaunchSpec } from '../../acp/launch/acp-launch-contract'
import type { AgentSessionModelOption } from '../../../shared/agent-session/options/model-catalog/agent-session-model-option'
import { agentSessionSetupFor } from '../../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import { stripAnsiEscapeSequences } from '../../../shared/terminal/protocol/escape/ansi-escape-sequences'
import type { StructuredAgentSessionHistory } from '../../native-chat/conversation-adoption/structured-agent-cli-conversations'
import { museAcpAccountBinding } from './muse-acp-account-binding'

// O ACP do Muse 1.5.1 não carrega sessões (`loadSession: false`); o Histórico de sessões
// ainda não lê linhas do Muse, e só a retomada pelo terminal fica guardada.
const MUSE_SESSION_HISTORY: StructuredAgentSessionHistory = {
  rowAgents: [],
  resumeAgents: ['muse'],
  rowSessionId: (link) => link.handle.nativeId,
  parseResumeArgs: () => null
}

const MODEL_ID = /^[A-Za-z0-9][\w.:/-]*$/u

/** Lê `muse exec --list-models`: um id de modelo por linha, o primeiro é o padrão. */
export function parseMuseModelListing(stdout: string): AgentSessionModelOption[] {
  const models = new Map<string, AgentSessionModelOption>()
  for (const rawLine of stdout.split(/\r?\n/u)) {
    const id = stripAnsiEscapeSequences(rawLine).trim()
    if (!MODEL_ID.test(id) || models.has(id)) {
      continue
    }
    models.set(id, {
      id,
      label: id,
      isDefault: models.size === 0,
      efforts: [],
      // A listagem não traz esforço; o chat ao vivo diz quais existem.
      effortsKnown: false
    })
  }
  return [...models.values()]
}

/** Pastas padrão do instalador oficial: `%LOCALAPPDATA%\Programs\muse` e `~/.local/bin`. */
export function museInstallDirectories(
  env: Readonly<Record<string, string>>,
  homePath: string,
  platform: NodeJS.Platform = process.platform
): string[] {
  if (platform !== 'win32') {
    return [posix.join(homePath, '.local', 'bin')]
  }
  const localAppData = Object.entries(env)
    .find(([key]) => key.toUpperCase() === 'LOCALAPPDATA')?.[1]
    ?.trim()
  const fallback = win32.join(homePath, 'AppData', 'Local', 'Programs', 'muse')
  return localAppData && win32.isAbsolute(localAppData)
    ? [...new Set([win32.join(localAppData, 'Programs', 'muse'), fallback])]
    : [fallback]
}

export const MUSE_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'muse',
  command: 'muse',
  args: () => ['acp'],
  env: { MUSE_NO_AUTO_UPDATE: '1' },
  dialect: {},
  loginCommand: agentSessionSetupFor('muse')?.loginCommand ?? [],
  account: museAcpAccountBinding(),
  installDirectories: ({ env, homePath }) => museInstallDirectories(env, homePath),
  // O Muse aplica os próprios modos: perguntar quando nenhuma regra cobre, perguntar só quando
  // a ação exige, ou liberar tudo.
  permissionModeConfig: {
    values: { ask: 'promptUnmatched', auto: 'onRequest', 'full-access': 'allowAll' }
  },
  modelDiscovery: {
    kind: 'command',
    args: ['exec', '--list-models'],
    parse: parseMuseModelListing,
    listingNamesConfiguredModel: false
  },
  modelConfigFiles: ({ env, homePath }) => [
    join(env.XDG_CONFIG_HOME || join(homePath, '.config'), 'muse', 'settings.json')
  ],
  transcriptImport: null,
  sessionHistory: MUSE_SESSION_HISTORY
}
