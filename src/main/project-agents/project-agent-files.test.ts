// Escrita/exclusão no projeto: nunca fora da raiz (nem por link) e só com o hash lido.
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as nodePath from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  deleteProjectFileChecked,
  isPathInside,
  ProjectAgentConflictError,
  projectAgentContentHash,
  readProjectFile,
  resolveInsideProject,
  writeProjectFileChecked
} from './project-agent-files'

describe('isPathInside', () => {
  it('Windows: mesma raiz, subpasta, irmã com prefixo e outro drive', () => {
    const win = nodePath.win32
    expect(isPathInside('C:\\p', 'C:\\p', win)).toBe(true)
    expect(isPathInside('C:\\p', 'C:\\p\\.orca\\agents\\a.md', win)).toBe(true)
    expect(isPathInside('C:\\p', 'C:\\p-other\\a.md', win)).toBe(false)
    expect(isPathInside('C:\\p', 'C:\\a.md', win)).toBe(false)
    expect(isPathInside('C:\\p', 'D:\\p\\a.md', win)).toBe(false)
    expect(isPathInside('C:\\p', 'C:\\p\\..foo\\a.md', win)).toBe(true)
  })

  it('POSIX e UNC do WSL', () => {
    expect(isPathInside('/home/u/p', '/home/u/p/a/b.md', nodePath.posix)).toBe(true)
    expect(isPathInside('/home/u/p', '/home/u/p/../q', nodePath.posix)).toBe(false)
    expect(isPathInside('/home/u/p', '/etc/passwd', nodePath.posix)).toBe(false)
    const unc = '\\\\wsl.localhost\\Ubuntu\\home\\u\\p'
    expect(isPathInside(unc, `${unc}\\CLAUDE.md`, nodePath.win32)).toBe(true)
    expect(isPathInside(unc, '\\\\wsl.localhost\\Debian\\home\\u\\p', nodePath.win32)).toBe(false)
  })

  it('resolveInsideProject recusa travessia antes de tocar o disco', () => {
    expect(() => resolveInsideProject('/p', '../x.md')).toThrow(/fora do projeto/)
    expect(() => resolveInsideProject('/p', '.orca/../../x.md')).toThrow(/fora do projeto/)
    expect(() => resolveInsideProject('/p', '/etc/passwd')).toThrow(/fora do projeto/)
  })
})

describe('escrita e exclusão conferidas', () => {
  let base: string
  let root: string
  let outside: string

  beforeEach(async () => {
    base = await mkdtemp(nodePath.join(tmpdir(), 'project-agents-'))
    root = nodePath.join(base, 'project')
    outside = nodePath.join(base, 'outside')
    await mkdir(root)
    await mkdir(outside)
  })

  afterEach(async () => {
    await rm(base, { recursive: true, force: true })
  })

  it('cria só se não existe e sobrescreve só com o hash lido', async () => {
    const rel = '.orca/agents/a.md'
    const first = await writeProjectFileChecked(root, rel, null, 'um')
    await expect(writeProjectFileChecked(root, rel, null, 'dois')).rejects.toBeInstanceOf(
      ProjectAgentConflictError
    )
    await expect(
      writeProjectFileChecked(root, rel, projectAgentContentHash('outro'), 'dois')
    ).rejects.toBeInstanceOf(ProjectAgentConflictError)
    await writeProjectFileChecked(root, rel, first, 'dois')
    expect(await readProjectFile(root, rel)).toBe('dois')
  })

  it('exclusão exige o hash atual', async () => {
    const rel = '.orca/agents/a.md'
    await writeProjectFileChecked(root, rel, null, 'conteúdo')
    await expect(
      deleteProjectFileChecked(root, rel, projectAgentContentHash('editado'))
    ).rejects.toBeInstanceOf(ProjectAgentConflictError)
    await deleteProjectFileChecked(root, rel, projectAgentContentHash('conteúdo'))
    expect(await readProjectFile(root, rel)).toBeNull()
  })

  it('pasta ligada para fora do projeto não é lida, gravada nem apagada', async () => {
    await writeFile(nodePath.join(outside, 'a.md'), 'alheio')
    await mkdir(nodePath.join(root, '.orca'))
    // Junction no Windows (sem privilégio de admin); link simbólico comum nos demais.
    await symlink(outside, nodePath.join(root, '.orca', 'agents'), 'junction')
    const rel = '.orca/agents/a.md'
    expect(await readProjectFile(root, rel)).toBeNull()
    await expect(writeProjectFileChecked(root, rel, undefined, 'x')).rejects.toThrow(
      /fora do projeto/
    )
    await expect(
      deleteProjectFileChecked(root, rel, projectAgentContentHash('alheio'))
    ).rejects.toThrow(/fora do projeto/)
    expect(await readFile(nodePath.join(outside, 'a.md'), 'utf8')).toBe('alheio')
  })
})
