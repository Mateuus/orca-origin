// Leitura e escrita dos arquivos do projeto feitas pelos agentes de projeto. Toda escrita
// confere o hash lido antes (conflito = nada escrito) e nunca sai da raiz do projeto, nem
// seguindo link simbólico.
import { createHash } from 'node:crypto'
import { lstat, mkdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import * as nodePath from 'node:path'
import { isSafeProjectRelativePath } from '../../shared/project-agents/project-agent-ids'

type PathApi = Pick<typeof nodePath, 'relative' | 'isAbsolute' | 'sep'>

export class ProjectAgentConflictError extends Error {
  readonly code = 'project_agent_conflict'
}

export function projectAgentContentHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16)
}

/** `target` (já resolvido) fica dentro de `root` (já resolvido)? Igual a root conta como dentro. */
export function isPathInside(root: string, target: string, path: PathApi = nodePath): boolean {
  const rel = path.relative(root, target)
  if (rel === '') {
    return true
  }
  return (
    rel !== '..' &&
    !rel.startsWith(`..${path.sep}`) &&
    !rel.startsWith('../') &&
    !path.isAbsolute(rel) &&
    !/^[A-Za-z]:/.test(rel)
  )
}

/** Caminho absoluto de um relativo seguro (`a/b.md`), ou erro se ele tentar sair da raiz. */
export function resolveInsideProject(root: string, relativePath: string): string {
  if (!isSafeProjectRelativePath(relativePath)) {
    throw new Error(`Caminho fora do projeto recusado: ${relativePath}`)
  }
  const full = nodePath.join(root, ...relativePath.split('/'))
  if (!isPathInside(nodePath.resolve(root), nodePath.resolve(full))) {
    throw new Error(`Caminho fora do projeto recusado: ${relativePath}`)
  }
  return full
}

/** O arquivo real (após links) continua dentro da raiz real? Ausente conta como dentro. */
async function realTargetInside(root: string, full: string): Promise<boolean> {
  const realRoot = await realpath(root)
  try {
    return isPathInside(realRoot, await realpath(full))
  } catch {
    // Arquivo ainda não existe: confere a pasta mais próxima que existe.
    let dir = nodePath.dirname(full)
    for (let depth = 0; depth < 16; depth++) {
      try {
        return isPathInside(realRoot, await realpath(dir))
      } catch {
        const parent = nodePath.dirname(dir)
        if (parent === dir) {
          return false
        }
        dir = parent
      }
    }
    return false
  }
}

/** Texto do arquivo dentro do projeto; null quando não existe ou aponta para fora. */
export async function readProjectFile(
  root: string,
  relativePath: string,
  maxBytes?: number
): Promise<string | null> {
  const full = resolveInsideProject(root, relativePath)
  try {
    if (!(await realTargetInside(root, full))) {
      return null
    }
    if (maxBytes !== undefined && (await stat(full)).size > maxBytes) {
      throw new Error(`Arquivo grande demais: ${relativePath}`)
    }
    return await readFile(full, 'utf8')
  } catch (error) {
    if (isMissing(error)) {
      return null
    }
    throw error
  }
}

function isMissing(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'ENOENT' || error.code === 'ENOTDIR')
  )
}

async function atomicWrite(full: string, text: string): Promise<void> {
  await mkdir(nodePath.dirname(full), { recursive: true })
  const temp = `${full}.project-agents-${process.pid}-${Date.now()}.tmp`
  await writeFile(temp, text, 'utf8')
  try {
    await rename(temp, full)
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
}

/**
 * Grava só se o arquivo ainda tem o hash esperado (null = não pode existir; undefined = não
 * confere). Sem mudança de conteúdo não reescreve. Devolve o hash do conteúdo gravado.
 */
export async function writeProjectFileChecked(
  root: string,
  relativePath: string,
  expectedHash: string | null | undefined,
  text: string
): Promise<string> {
  const full = resolveInsideProject(root, relativePath)
  if (!(await realTargetInside(root, full))) {
    throw new Error(`Link para fora do projeto: ${relativePath} não foi gravado.`)
  }
  const current = await readProjectFile(root, relativePath)
  if (expectedHash !== undefined) {
    const currentHash = current === null ? null : projectAgentContentHash(current)
    if (currentHash !== expectedHash) {
      throw new ProjectAgentConflictError(
        `${relativePath} mudou desde a última leitura. Recarregue antes de salvar.`
      )
    }
  }
  if (current !== text) {
    await atomicWrite(full, text)
  }
  return projectAgentContentHash(text)
}

/**
 * Apaga o arquivo só se o hash bate e o caminho (inclusive o real, após links) fica dentro do
 * projeto. Um link simbólico nunca é seguido para apagar o alvo: apaga-se o próprio link.
 */
export async function deleteProjectFileChecked(
  root: string,
  relativePath: string,
  expectedHash: string
): Promise<void> {
  const full = resolveInsideProject(root, relativePath)
  const info = await lstat(full)
  if (!info.isFile() && !info.isSymbolicLink()) {
    throw new Error(`${relativePath} não é um arquivo.`)
  }
  if (!(await realTargetInside(root, full))) {
    throw new Error(`${relativePath} aponta para fora do projeto: não apago.`)
  }
  const current = await readFile(full, 'utf8')
  if (projectAgentContentHash(current) !== expectedHash) {
    throw new ProjectAgentConflictError(
      `${relativePath} mudou desde a última leitura. Recarregue antes de excluir.`
    )
  }
  await unlink(full)
}
