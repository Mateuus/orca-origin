// ORCA-ORIGIN: o histórico de trocas de conta dos bots, por host: para qual conta cada conversa foi e
// por quê. Fica em `<pasta do perfil do Orca>/bot-account-switches.json`, só com nomes de apelido,
// `accountId` e rótulos de conta; nenhum token, caminho ou cookie.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  BOT_ACCOUNT_SWITCHES_MAX,
  BOT_ACCOUNT_SWITCHES_PER_BOT,
  parseBotAccountSwitchLog,
  type BotAccountSwitch
} from '../../../shared/origin/bot-accounts/bot-account-switch'

const LOG_FILE = 'bot-account-switches.json'

export class BotAccountSwitchLog {
  private entries: BotAccountSwitch[] | null = null
  private loading: Promise<BotAccountSwitch[]> | null = null
  private writing: Promise<void> = Promise.resolve()

  constructor(private readonly directory: string) {}

  private get filePath(): string {
    return join(this.directory, LOG_FILE)
  }

  private async all(): Promise<BotAccountSwitch[]> {
    if (this.entries) {
      return this.entries
    }
    this.loading ??= readFile(this.filePath, 'utf8')
      .then((raw) => parseBotAccountSwitchLog(raw))
      .catch(() => [])
      .then((entries) => (this.entries = entries))
    return this.loading
  }

  /** As trocas do bot, da mais nova para a mais antiga. */
  async forBot(botId: string): Promise<BotAccountSwitch[]> {
    return (await this.all()).filter((entry) => entry.botId === botId).toReversed()
  }

  /** Acrescenta e grava em série; cada bot guarda só as trocas mais recentes. */
  async add(entry: BotAccountSwitch): Promise<void> {
    const all = [...(await this.all()), entry]
    const mine = all.filter((item) => item.botId === entry.botId)
    const drop = new Set(mine.slice(0, Math.max(0, mine.length - BOT_ACCOUNT_SWITCHES_PER_BOT)))
    // Bots excluídos não limpam o arquivo: o teto geral o mantém pequeno.
    this.entries = all.filter((item) => !drop.has(item)).slice(-BOT_ACCOUNT_SWITCHES_MAX)
    const text = `${JSON.stringify({ version: 1, switches: this.entries }, null, 2)}\n`
    this.writing = this.writing
      .then(() => this.persist(text))
      .catch((error: unknown) =>
        console.warn('[bots] falha ao gravar o histórico de trocas de conta:', error)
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
