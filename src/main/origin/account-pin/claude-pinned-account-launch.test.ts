import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLAUDE_PROFILE_POINTER_ENV } from '../../../shared/agent-accounts/claude/claude-profile-routing'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type { ClaudeProfileDescriptor } from '../../claude-accounts/profiles/claude-profile-paths'
import type { ClaudeProfileSetupReport } from '../../claude-accounts/profiles/setup/claude-profile-setup'
import {
  claudePinnedPointerPath,
  pinnedClaudeLaunch,
  publishClaudePinnedPointer
} from './claude-pinned-account-launch'

describe('publishClaudePinnedPointer', () => {
  let root: string
  let globalPointer: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'orca-pinned-pointer-'))
    globalPointer = join(root, 'claude-profiles', 'selected-host')
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('grava o ponteiro fixo da conta sem tocar no ponteiro global', async () => {
    const preparation = await publishClaudePinnedPointer(globalPointer, 'acct-1', '/homes/acct-1')
    const pointerPath = claudePinnedPointerPath(globalPointer, 'acct-1')

    expect(await readFile(pointerPath, 'utf8')).toBe('/homes/acct-1')
    expect(preparation.envPatch?.[CLAUDE_PROFILE_POINTER_ENV]).toBe(pointerPath)
    expect(preparation.readingAccount).toEqual({
      accountId: 'acct-1',
      runtime: 'host',
      wslDistro: null
    })
    // O ponteiro global nunca é criado nem trocado por um launch fixado.
    expect(await readdir(join(root, 'claude-profiles'))).toEqual(['pinned'])
  })

  it('reescreve um ponteiro antigo e não deixa arquivo temporário', async () => {
    await publishClaudePinnedPointer(globalPointer, 'acct-1', '/homes/old')
    const pointerPath = claudePinnedPointerPath(globalPointer, 'acct-1')
    await writeFile(pointerPath, '/homes/stale', 'utf8')

    await publishClaudePinnedPointer(globalPointer, 'acct-1', '/homes/acct-1')

    expect(await readFile(pointerPath, 'utf8')).toBe('/homes/acct-1')
    expect(await readdir(join(root, 'claude-profiles', 'pinned'))).toEqual(['acct-1'])
  })

  it('recusa id de conta que viraria caminho', async () => {
    await expect(publishClaudePinnedPointer(globalPointer, '../x', '/homes/x')).rejects.toThrow(
      'Malformed pinned Claude account id'
    )
  })
})

describe('pinnedClaudeLaunch', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'orca-pinned-launch-'))
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const profileIn = (dir: string): ClaudeProfileDescriptor => ({
    version: 1,
    accountId: 'acct-1',
    target: { executionHostId: LOCAL_EXECUTION_HOST_ID, runtime: 'host' },
    home: join(dir, 'acct-1', 'home')
  })
  const report = (outcome: ClaudeProfileSetupReport['outcome']): ClaudeProfileSetupReport => ({
    outcome,
    surfaces: {},
    warnings: []
  })

  it('perfil ainda não construído exige setup e recusa quando ele falha', async () => {
    const setUp = vi.fn(async () => report('refused'))
    await expect(
      pinnedClaudeLaunch(join(root, 'claude-profiles', 'selected-host'), profileIn(root), setUp)
    ).rejects.toThrow()
    expect(setUp).toHaveBeenCalledTimes(1)
  })

  it('perfil pronto publica o ponteiro fixo depois do refresh', async () => {
    const profile = profileIn(root)
    await mkdir(profile.home, { recursive: true })
    await writeFile(join(root, 'acct-1', 'profile.json'), '{}', 'utf8')
    const setUp = vi.fn(async () => report('prepared'))

    const preparation = await pinnedClaudeLaunch(
      join(root, 'claude-profiles', 'selected-host'),
      profile,
      setUp
    )

    expect(setUp).toHaveBeenCalledTimes(1)
    expect(preparation.configDir).toBe(profile.home)
  })
})
