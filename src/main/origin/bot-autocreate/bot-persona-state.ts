// ORCA-ORIGIN: as personas que este runtime já tratou (caminho normalizado → id do bot), em
// `<pasta do perfil do Orca>/bot-persona-discovery.json`. É o que impede duplicar um bot e trazer de
// volta um bot que o dono apagou. Só caminhos de PERSONA.md e ids; nada do conteúdo.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const STATE_FILE = 'bot-persona-discovery.json'
/** Teto de entradas: personas de repositórios removidos ficam para trás sem custo. */
const HANDLED_MAX = 2000

export type PersonaHandled = Record<string, string>

export function parsePersonaState(raw: string): PersonaHandled {
  try {
    const parsed: unknown = JSON.parse(raw)
    const handled =
      typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'handled') : null
    if (typeof handled !== 'object' || handled === null) {
      return {}
    }
    return Object.fromEntries(
      Object.entries(handled).filter(
        (entry): entry is [string, string] =>
          entry[0].length > 0 && typeof entry[1] === 'string' && entry[1].length > 0
      )
    )
  } catch {
    return {}
  }
}

export class BotPersonaState {
  private handled: PersonaHandled | null = null
  private writing: Promise<void> = Promise.resolve()

  constructor(private readonly directory: string) {}

  private get filePath(): string {
    return join(this.directory, STATE_FILE)
  }

  async read(): Promise<PersonaHandled> {
    this.handled ??= await readFile(this.filePath, 'utf8')
      .then(parsePersonaState)
      .catch(() => ({}))
    return this.handled
  }

  /** Marca as personas como tratadas e grava em série. */
  async record(entries: Readonly<PersonaHandled>): Promise<void> {
    if (Object.keys(entries).length === 0) {
      return
    }
    const next = Object.entries({ ...(await this.read()), ...entries }).slice(-HANDLED_MAX)
    this.handled = Object.fromEntries(next)
    const text = `${JSON.stringify({ version: 1, handled: this.handled }, null, 2)}\n`
    this.writing = this.writing
      .then(() => this.persist(text))
      .catch((error: unknown) =>
        console.warn('[bots] falha ao gravar as personas já tratadas:', error)
      )
    await this.writing
  }

  private async persist(text: string): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true })
    const temp = `${this.filePath}.${process.pid}-${Date.now()}.tmp`
    await writeFile(temp, text, { encoding: 'utf8', mode: 0o600 })
    await rename(temp, this.filePath)
  }
}
