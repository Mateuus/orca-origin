// ORCA-ORIGIN: `orca bot create` sem --offer (o agente cria o bot na hora, de qualquer sessão) e
// `orca bot discover` (varre agora as personas `.orca/bot/<pasta>/PERSONA.md` e diz o que fez).

import { resolve } from 'node:path'
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { BOT_AGENTS, isBotAgent } from '../../shared/bot-types'
import {
  BOT_AGENT_CREATE_METHOD,
  BOT_PERSONA_DISCOVER_METHOD,
  type BotAgentCreateResult,
  type BotPersonaDiscoveryEntry,
  type BotPersonaDiscoveryResult
} from '../../shared/origin/bot-autocreate/bot-autocreate-contract'
import { getOptionalStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'

/** Flags que só fazem sentido num card (--offer). */
const OFFER_ONLY_FLAGS = ['on', 'template', 'watches', 'does', 'reports', 'worktree'] as const

export async function createBotNow({
  flags,
  client,
  json,
  cwd
}: Parameters<CommandHandler>[0]): Promise<void> {
  const offerOnly = OFFER_ONLY_FLAGS.filter((flag) => flags.has(flag))
  if (offerOnly.length > 0) {
    throw new RuntimeClientError(
      'invalid_argument',
      `${offerOnly.map((flag) => `--${flag}`).join(', ')} só vale com --offer.`
    )
  }
  const agent = getOptionalStringFlag(flags, 'agent')
  if (agent !== undefined && !isBotAgent(agent)) {
    throw new RuntimeClientError('invalid_argument', `--agent é um de: ${BOT_AGENTS.join(', ')}`)
  }
  const persona = getOptionalStringFlag(flags, 'persona')
  const params = {
    name: getOptionalStringFlag(flags, 'name'),
    purpose: getOptionalStringFlag(flags, 'purpose'),
    agent,
    model: getOptionalStringFlag(flags, 'model'),
    effort: getOptionalStringFlag(flags, 'effort'),
    project: getOptionalStringFlag(flags, 'project'),
    personaPath: persona === undefined ? undefined : resolve(cwd, persona),
    callerSessionId: readInjectedAgentSessionId()
  }
  if (!params.name && !params.personaPath) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Passe --name e --purpose, ou --persona com um PERSONA.md.'
    )
  }
  const sent = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined))
  const result = await client.call<BotAgentCreateResult>(BOT_AGENT_CREATE_METHOD, sent)
  printResult(result, json, (value) => value.message)
}

function line(entry: BotPersonaDiscoveryEntry): string {
  const bot = entry.botName ? `${entry.botName} ← ` : ''
  const why = entry.reason ? ` (${entry.reason}${entry.detail ? `: ${entry.detail}` : ''})` : ''
  return `  ${bot}${entry.personaPath}${why}`
}

export function formatDiscovery(result: BotPersonaDiscoveryResult): string {
  const groups: [string, BotPersonaDiscoveryEntry[]][] = [
    ['Criados', result.created],
    ['Ligados a um bot existente', result.linked],
    ['Ignorados', result.skipped]
  ]
  const body = groups
    .filter(([, entries]) => entries.length > 0)
    .map(([title, entries]) => [`${title}:`, ...entries.map(line)].join('\n'))
  return body.length > 0
    ? body.join('\n')
    : `Nenhuma persona .orca/bot/<pasta>/PERSONA.md em ${result.repos} repositório(s).`
}

export async function discoverBots({ client, json }: Parameters<CommandHandler>[0]): Promise<void> {
  const result = await client.call<BotPersonaDiscoveryResult>(BOT_PERSONA_DISCOVER_METHOD)
  printResult(result, json, formatDiscovery)
}
