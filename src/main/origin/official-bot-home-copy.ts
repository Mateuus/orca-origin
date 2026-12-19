import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  readFileSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export function copyOfficialBotHome(source: string, root: string, folder: string): string | null {
  const target = join(root, folder)
  if (existsSync(target)) {
    try {
      return readFileSync(join(target, '.origin-import-source'), 'utf8') === source ? target : null
    } catch {
      return null
    }
  }
  if (!existsSync(source) || lstatSync(source).isSymbolicLink()) {
    return null
  }
  mkdirSync(root, { recursive: true })
  const staging = mkdtempSync(join(root, '.import-'))
  try {
    cpSync(source, staging, {
      recursive: true,
      filter: (path) => !lstatSync(path).isSymbolicLink()
    })
    writeFileSync(join(staging, '.origin-import-source'), source)
    renameSync(staging, target)
    return target
  } catch (error) {
    if (dirname(resolve(staging)) === resolve(root)) {
      rmSync(staging, { recursive: true, force: true })
    }
    console.warn('[origin] Could not copy official bot home', error)
    return null
  }
}
