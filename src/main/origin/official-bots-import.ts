import { copyOfficialBotHome } from './official-bot-home-copy'
// ORCA-ORIGIN: first local catalog import; the official profile remains read-only.
import { basename, dirname, join } from 'node:path'
import { existsSync } from 'node:fs'
import { BotSchema } from '../../shared/bot-types'
import { readProfileStateDomains } from '../persistence/profile-state/documents/profile-state-domain-reader'

export function importOfficialBots(dataFile: string, parsed: Record<string, unknown>): boolean {
  if (parsed.bots !== undefined || parsed.botsNewerAgents !== undefined) {
    return false
  }
  const profileDirectory = dirname(dataFile)
  const profiles = dirname(profileDirectory)
  const userData = dirname(profiles)
  if (basename(profiles) !== 'profiles' || basename(userData).toLowerCase() !== 'orca-origin') {
    return false
  }
  const profileId = basename(profileDirectory)
  const source = join(dirname(userData), 'orca', 'profiles', profileId, 'profile-state.db')
  if (!existsSync(source)) {
    return false
  }
  const result = readProfileStateDomains(source, profileId, [
    'bots',
    'folderWorkspaces',
    'projectGroups'
  ])
  if (result.kind !== 'values') {
    return false
  }
  const raw = result.values.get('bots')
  if (!Array.isArray(raw)) {
    return false
  }
  const existingWorkspaces = Array.isArray(parsed.folderWorkspaces) ? parsed.folderWorkspaces : []
  const existingIds = new Set(existingWorkspaces.map((w) => w.id))
  const workspaces = result.values.get('folderWorkspaces')
  const groups = result.values.get('projectGroups')
  if (!Array.isArray(workspaces) || !Array.isArray(groups)) {
    return false
  }
  const copiedHomes = new Map<string, string>()
  const bots = raw.flatMap((value) => {
    const bot = BotSchema.safeParse(value)
    if (!bot.success || existingIds.has(bot.data.folderWorkspaceId)) {
      return []
    }
    const workspace = workspaces.find((w) => w.id === bot.data.folderWorkspaceId)
    if (
      !workspace ||
      workspace.connectionId ||
      !groups.some((g) => g.id === workspace.projectGroupId)
    ) {
      return []
    }
    if (typeof workspace.folderPath !== 'string') {
      return []
    }
    const folderPath = copyOfficialBotHome(
      workspace.folderPath,
      join(userData, 'bots'),
      bot.data.folder
    )
    if (!folderPath) {
      return []
    }
    copiedHomes.set(bot.data.folderWorkspaceId, folderPath)
    return [
      {
        ...bot.data,
        paused: true,
        chatSessionId: undefined,
        projectId: undefined,
        account: undefined,
        shares: undefined,
        slack: null,
        slackApps: [],
        linear: null,
        linearWorkspaces: [],
        github: null,
        discordServers: [],
        telegramBots: [],
        larkApps: [],
        members: [],
        google: false,
        hostMcpServers: false,
        skillProjects: [],
        projectSecretGrants: []
      }
    ]
  })
  if (!bots.length) {
    return false
  }
  const workspaceIds = new Set(bots.map((b) => b.folderWorkspaceId))
  const importedWorkspaces = workspaces
    .filter((w) => workspaceIds.has(w.id))
    .map((w) => ({ ...w, folderPath: copiedHomes.get(w.id) }))
  const groupIds = new Set(importedWorkspaces.map((w) => w.projectGroupId))
  const existingGroups = Array.isArray(parsed.projectGroups) ? parsed.projectGroups : []
  const knownGroups = new Set(existingGroups.map((g) => g.id))
  parsed.bots = bots
  parsed.folderWorkspaces = [...existingWorkspaces, ...importedWorkspaces]
  parsed.projectGroups = [
    ...existingGroups,
    ...groups
      .filter((g) => groupIds.has(g.id) && !knownGroups.has(g.id))
      .map((g) => ({ ...g, parentPath: join(userData, 'bots') }))
  ]
  return true
}
