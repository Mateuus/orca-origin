// ORCA-ORIGIN: fallback de conta dos bots. Uma conversa de bot fixada que bate o limite de uso troca o
// pin para a próxima conta da lista do bot e continua de onde parou (a mesma continuação do botão
// "Continuar"). Todas no limite: espera como hoje. Nunca usa a seleção global e nunca muda a conta das
// conversas novas, que nascem na principal.

import type {
  AgentSessionStatusEvent,
  AgentSessionStatusSummary
} from '../../../shared/agent-session/agent-session-wire'
import type { Bot } from '../../../shared/bot-types'
import { botOfHomeWorkspace } from '../../../shared/bots/bot-homes'
import { nextBotFallbackAccount } from '../../../shared/origin/bot-accounts/bot-account-chain'
import type { BotAccountSwitch } from '../../../shared/origin/bot-accounts/bot-account-switch'
import {
  getStructuredAgentSessionHost,
  onStructuredAgentSessionHostChanged
} from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { repinStructuredSession } from '../account-pin/structured-session-account-repin'
import { botAccountLabel, readBotAccountHostContext } from './bot-account-host'
import { continueOnSwitchedAccount, noteSwitchInChat } from './bot-account-fallback-chat'
import type { BotAccountSwitchLog } from './bot-account-switch-log'

/** Um corte de limite numa conversa fixada, como o feed de status o mostra. */
type PinnedCut = {
  sessionId: string
  workspaceId: string
  turnItemId: string
  resetsAt: number
  accountId: string
}

function pinnedCutOf(summary: AgentSessionStatusSummary): PinnedCut | null {
  const cut = summary.usageLimitContinue
  // Um Continuar cancelado pela pessoa fica com ela: o fallback não passa por cima.
  if (!cut || cut.state === 'cancelled' || !summary.pinnedAccountId) {
    return null
  }
  return {
    sessionId: summary.sessionId,
    workspaceId: summary.workspaceId,
    turnItemId: cut.turnItemId,
    resetsAt: cut.resetsAt,
    accountId: summary.pinnedAccountId
  }
}

export class BotAccountFallback {
  /** Conta → até quando está no limite, como as conversas fixadas nela leram. */
  private readonly limitedUntil = new Map<string, number>()
  private readonly cuts = new Map<string, PinnedCut>()
  /** Cortes já resolvidos por uma troca (`sessionId|turnItemId`). */
  private readonly done = new Set<string>()
  private running: Promise<void> | null = null
  private again = false
  private unwatch: (() => void) | null = null

  constructor(
    private readonly runtime: OrcaRuntimeService,
    private readonly log: BotAccountSwitchLog
  ) {}

  /** Segue o feed de status do host de chats, o atual e os que vierem. */
  start(): void {
    if (this.unwatch) {
      return
    }
    let unsubscribe: (() => void) | undefined
    const boot = (): void => {
      unsubscribe?.()
      unsubscribe = getStructuredAgentSessionHost()?.subscribeStatus({
        id: 'origin-bot-account-fallback',
        emit: (event) => this.saw(event)
      })
    }
    const stopHost = onStructuredAgentSessionHostChanged(boot)
    boot()
    this.unwatch = () => {
      stopHost()
      unsubscribe?.()
    }
  }

  stop(): void {
    this.unwatch?.()
    this.unwatch = null
    this.cuts.clear()
  }

  /** O minuto do agendador: uma espera (todas no limite) é decidida de novo quando um limite passa. */
  tick(): void {
    if (this.cuts.size > 0) {
      this.run()
    }
  }

  saw(event: AgentSessionStatusEvent): void {
    if (event.type === 'snapshot') {
      this.cuts.clear()
      event.sessions.forEach((summary) => this.note(summary))
    } else if (event.type === 'status') {
      this.note(event.session)
    } else if (event.type === 'removed') {
      event.sessionIds.forEach((id) => this.cuts.delete(id))
      return
    } else {
      return
    }
    if (this.cuts.size > 0) {
      this.run()
    }
  }

  private note(summary: AgentSessionStatusSummary): void {
    const cut = pinnedCutOf(summary)
    if (!cut) {
      this.cuts.delete(summary.sessionId)
      return
    }
    this.limitedUntil.set(
      cut.accountId,
      Math.max(this.limitedUntil.get(cut.accountId) ?? 0, cut.resetsAt)
    )
    this.cuts.set(cut.sessionId, cut)
  }

  /** Uma passada por vez; um gatilho durante ela roda outra no fim. */
  private run(): void {
    if (this.running) {
      this.again = true
      return
    }
    this.running = this.pass()
      .catch((error: unknown) => console.warn('[bots] fallback de conta falhou:', error))
      .finally(() => {
        this.running = null
        if (this.again) {
          this.again = false
          this.run()
        }
      })
  }

  private async pass(): Promise<void> {
    const bots = this.runtime.bots.list()
    for (const cut of this.cuts.values()) {
      const key = `${cut.sessionId}|${cut.turnItemId}`
      const bot = botOfHomeWorkspace(bots, cut.workspaceId)
      if (this.done.has(key) || !bot?.account?.fallback?.length) {
        continue
      }
      if (await this.move(bot, cut)) {
        this.done.add(key)
      }
    }
  }

  /** Troca a conta da conversa e a continua; false quando espera (ou nada mudou). */
  private async move(bot: Bot, cut: PinnedCut): Promise<boolean> {
    const host = getStructuredAgentSessionHost()
    const record = host?.deps.store.getRecord(cut.sessionId)
    // O pin já mudou desde o corte (outra troca ou outro cliente): o corte não é mais desta conta.
    if (!host || record?.pinnedAccountId !== cut.accountId) {
      return false
    }
    const context = await readBotAccountHostContext(this.runtime, bot)
    if (!context.chain) {
      return false
    }
    const settings = this.runtime.requireStore().getSettings()
    const skip = new Set<string>()
    for (;;) {
      const now = Date.now()
      const decision = nextBotFallbackAccount({
        chain: context.chain,
        currentAccountId: cut.accountId,
        limitedUntil: this.limitedUntil,
        skip,
        now
      })
      if (decision.kind === 'wait') {
        return false
      }
      const { target } = decision
      const repinned = await repinStructuredSession({
        store: host.deps.store,
        sessionId: cut.sessionId,
        accountId: target.accountId,
        settings,
        now
      })
      if (!repinned.ok) {
        if (repinned.reason === 'not-pinned') {
          return false
        }
        console.warn(`[bots] ${bot.name}: conta "${target.alias}" recusada (${repinned.reason})`)
        skip.add(target.accountId)
        continue
      }
      const from = context.chain.primary.accountId === cut.accountId ? context.chain.primary : null
      const fromAlias =
        from?.alias ??
        context.chain.fallback.find((link) => link.accountId === cut.accountId)?.alias ??
        null
      const entry: BotAccountSwitch = {
        botId: bot.id,
        sessionId: cut.sessionId,
        at: now,
        reason: 'usage-limit',
        resetsAt: cut.resetsAt,
        from: {
          alias: fromAlias,
          accountId: cut.accountId,
          label: botAccountLabel(context.accounts, cut.accountId)
        },
        to: {
          alias: target.alias,
          accountId: target.accountId,
          label: botAccountLabel(context.accounts, target.accountId)
        },
        model: target.model
      }
      await noteSwitchInChat(host, entry)
      await this.log.add(entry)
      await continueOnSwitchedAccount(host, cut, record.provider, target.model)
      return true
    }
  }
}
