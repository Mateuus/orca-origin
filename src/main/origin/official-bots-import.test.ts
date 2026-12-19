import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { openWritableProfileStateDatabase } from '../persistence/profile-state/database/profile-state-database'
import { writeProfileStateDomains } from '../persistence/profile-state/documents/profile-state-domain-writes'
import { importOfficialBots } from './official-bots-import'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})
it('imports a catalog once without replacing local state or copying a chat session', () => {
  const root = mkdtempSync(join(tmpdir(), 'origin-bots-'))
  roots.push(root)
  const source = join(root, 'orca', 'profiles', 'local-default', 'profile-state.db')
  mkdirSync(join(root, 'orca', 'profiles', 'local-default'), { recursive: true })
  const { db } = openWritableProfileStateDatabase(source, 'local-default')
  const home = join(root, 'official-home')
  mkdirSync(home)
  writeFileSync(join(home, 'SOUL.md'), 'Builder instructions')
  const bot = {
    id: 'bot-1',
    name: 'Builder',
    hostId: 'local',
    folder: 'builder',
    folderWorkspaceId: 'home-1',
    agent: 'claude',
    avatar: null,
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    chatSessionId: 'official-chat',
    createdAt: 1,
    updatedAt: 1
  }
  writeProfileStateDomains(db, {
    expectedRevision: 0,
    replacements: [
      { domain: 'bots', payload: JSON.stringify([bot]) },
      {
        domain: 'folderWorkspaces',
        payload: JSON.stringify([
          { id: 'home-1', projectGroupId: 'group-1', connectionId: null, folderPath: home }
        ])
      },
      { domain: 'projectGroups', payload: JSON.stringify([{ id: 'group-1' }]) }
    ]
  })
  db.close()
  const sourceBytes = readFileSync(source).toString('hex')
  const parsed: Record<string, unknown> = { settings: { retained: true } }
  const target = join(root, 'orca-origin', 'profiles', 'local-default', 'orca-data.json')
  expect(importOfficialBots(target, parsed)).toBe(true)
  expect(parsed.bots).toMatchObject([{ id: 'bot-1', name: 'Builder', paused: true }])
  expect(parsed.bots).toEqual([expect.objectContaining({ chatSessionId: undefined })])
  expect(readFileSync(source).toString('hex')).toEqual(sourceBytes)
  expect(readFileSync(join(root, 'orca-origin', 'bots', 'builder', 'SOUL.md'), 'utf8')).toBe(
    'Builder instructions'
  )
  expect(readFileSync(join(home, 'SOUL.md'), 'utf8')).toBe('Builder instructions')
  expect(parsed.folderWorkspaces).toMatchObject([
    { id: 'home-1', folderPath: join(root, 'orca-origin', 'bots', 'builder') }
  ])
  expect(importOfficialBots(target, {})).toBe(true)
  expect(parsed.settings).toEqual({ retained: true })
  expect(importOfficialBots(target, parsed)).toBe(false)
  expect(importOfficialBots(target, { bots: [] })).toBe(false)
  expect(
    importOfficialBots(join(root, 'isolated', 'profiles', 'local-default', 'orca-data.json'), {})
  ).toBe(false)
})
