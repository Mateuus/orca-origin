// ORCA-ORIGIN: no orcad de um host WSL, as contas fixáveis que o desktop mandou para esta distro
// (`bots.account.setHostPins`). Guardadas em memória e num arquivo do perfil do orcad, para que um bot
// que acorda ou volta com o desktop fechado continue na mesma conta. Só ids, nomes e caminhos.

import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ORCAD_WSL_HOST_ENV } from '../../../shared/remote-runtime/serve-supervisor/orcad-server-launch-env'
import {
  WslHostAccountPinsParams,
  type WslHostAccountPins
} from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import type { GetSelectedCodexHomePath } from '../../ipc/pty/host-env/types'

const FILE_NAME = 'origin-bot-account-host-pins.json'

let pins: WslHostAccountPins | null = null
let directory: string | null = null
let restored: Promise<void> = Promise.resolve()
/** Gravações em série: a última enviada é a que fica no arquivo. */
let writing: Promise<void> = Promise.resolve()
let selectCodexHome: GetSelectedCodexHomePath | null = null

/** Este processo é o orcad de um host WSL (as contas são do desktop, não dele). */
export function isWslHostOrcad(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[ORCAD_WSL_HOST_ENV] === '1'
}

/** As contas recebidas do desktop; null fora de um host WSL ou antes do primeiro envio. */
export function currentWslHostAccountPins(
  env: NodeJS.ProcessEnv = process.env
): WslHostAccountPins | null {
  return isWslHostOrcad(env) ? pins : null
}

/** O preparo de home Codex do orcad (hooks de status), o mesmo de uma home mandada pelo desktop. */
export function wslHostCodexHomeSelector(): GetSelectedCodexHomePath | null {
  return selectCodexHome
}

async function read(userDataPath: string): Promise<WslHostAccountPins | null> {
  try {
    const parsed = WslHostAccountPinsParams.safeParse(
      JSON.parse(await readFile(join(userDataPath, FILE_NAME), 'utf8'))
    )
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

async function write(userDataPath: string, next: WslHostAccountPins): Promise<void> {
  const target = join(userDataPath, FILE_NAME)
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, JSON.stringify(next), { mode: 0o600 })
    await rename(temporary, target)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

/** O orcad registra aqui o preparo de home Codex dele (`orcadCodexAccountHomes`). */
export function installWslHostCodexHomeSelector(select: GetSelectedCodexHomePath | null): void {
  selectCodexHome = select
}

/** Na subida do orcad: volta às últimas contas recebidas, sem bloquear o loop. Fora de um host WSL
 *  não faz nada. Um envio do desktop que chegue antes vale mais que o arquivo. */
export function restoreWslHostAccountPins(
  userDataPath: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  if (!isWslHostOrcad(env)) {
    return Promise.resolve()
  }
  directory = userDataPath
  restored = read(userDataPath).then((saved) => {
    pins ??= saved
  })
  return restored
}

/** Espera a restauração da subida; quem lança uma conversa fixada lê as contas depois dela. */
export function wslHostAccountPinsRestored(): Promise<void> {
  return restored
}

function sameDistro(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

/** O envio do desktop. Recusado fora de um host WSL e quando a distro não é a deste orcad. */
export function setWslHostAccountPins(
  next: WslHostAccountPins,
  env: NodeJS.ProcessEnv = process.env
): void {
  if (!isWslHostOrcad(env)) {
    throw new Error('This host manages its own provider accounts.')
  }
  const own = env.WSL_DISTRO_NAME
  if (own && !sameDistro(own, next.wslDistro)) {
    throw new Error(`These accounts are for WSL distro ${next.wslDistro}, not ${own}.`)
  }
  pins = next
  const target = directory
  if (!target) {
    return
  }
  writing = writing
    .then(() => write(target, next))
    .catch((error: unknown) => {
      // Já vale em memória; só um reinício antes do próximo envio a perderia.
      console.warn('[bots] contas do host WSL não gravadas:', error)
    })
}

/** As gravações pendentes (testes e desligamento). */
export function wslHostAccountPinsWritten(): Promise<void> {
  return writing
}
