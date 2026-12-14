// ORCA-ORIGIN: no orcad de um host WSL, as contas fixáveis que o desktop mandou para esta distro
// (`bots.account.setHostPins`). Guardadas em memória e num arquivo do perfil do orcad, para que um bot
// que acorda ou volta com o desktop fechado continue na mesma conta. Só ids, nomes e caminhos.

import { randomUUID } from 'node:crypto'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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

function read(userDataPath: string): WslHostAccountPins | null {
  try {
    const parsed = WslHostAccountPinsParams.safeParse(
      JSON.parse(readFileSync(join(userDataPath, FILE_NAME), 'utf8'))
    )
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function write(userDataPath: string, next: WslHostAccountPins): void {
  const target = join(userDataPath, FILE_NAME)
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`
  try {
    writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 })
    renameSync(temporary, target)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}

/** O orcad registra aqui o preparo de home Codex dele (`orcadCodexAccountHomes`). */
export function installWslHostCodexHomeSelector(select: GetSelectedCodexHomePath | null): void {
  selectCodexHome = select
}

/** Na subida do orcad: volta às últimas contas recebidas. Fora de um host WSL não faz nada. */
export function restoreWslHostAccountPins(
  userDataPath: string,
  env: NodeJS.ProcessEnv = process.env
): void {
  if (!isWslHostOrcad(env)) {
    return
  }
  directory = userDataPath
  pins = read(userDataPath)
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
  if (!directory) {
    return
  }
  try {
    write(directory, next)
  } catch (error) {
    // Já vale em memória; só um reinício antes do próximo envio a perderia.
    console.warn('[bots] contas do host WSL não gravadas:', error)
  }
}
