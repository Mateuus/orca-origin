import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { expect, it } from 'vitest'
import { runOfficialBotsImportInWorker } from './official-bots-import-worker'

it('runs the real one-shot worker and preserves an isolated profile', async () => {
  const root = await mkdtemp(join(tmpdir(), 'origin-import-worker-'))
  try {
    const entry = join(root, 'official-bots-import-worker-entry.cjs')
    await build({
      entryPoints: [resolve('src/main/origin/official-bots-import-worker-entry.ts')],
      outfile: entry,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node24'
    })
    const parsed = { bots: [], settings: { retained: 'original' } }
    const result = await runOfficialBotsImportInWorker(
      join(root, 'isolated', 'orca-data.json'),
      parsed,
      30_000,
      entry
    )
    expect(result).toEqual({
      changed: false,
      parsed: { bots: [], settings: { retained: 'original' } }
    })
    expect(result.parsed).not.toBe(parsed)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
