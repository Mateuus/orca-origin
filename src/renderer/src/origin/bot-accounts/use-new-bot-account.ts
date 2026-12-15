// ORCA-ORIGIN: o estado do seletor "Conta" do diálogo "Novo bot". Lista os apelidos do host que roda
// o bot (os mesmos dos agentes de projeto) com conta para o provedor do agente escolhido; só nome
// de apelido sai daqui, nada de credencial. A conta é gravada logo depois de criar o bot.
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { Bot } from '../../../../shared/bot-types'
import { updateBot } from '@/lib/bot-catalog'
import { useTranslate } from '@/i18n/use-translate'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { ProjectAgentAliasesSnapshot } from '../../../../shared/project-agents/project-agent-api-types'
import { botAccountProvider } from '../../../../shared/origin/bot-accounts/bot-account-config'
import type { BotAccount } from '../../../../shared/origin/bot-accounts/bot-account-config'
import { projectAgentsClient } from '@/runtime/project-agents/runtime-project-agents-client'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'

export type NewBotAccountOption = { alias: string; label: string | null }

export type NewBotAccountField = {
  /** O agente escolhido tem contas gerenciadas (só Claude e Codex). */
  supported: boolean
  options: readonly NewBotAccountOption[]
  /** O apelido escolhido, já conferido contra as opções do agente atual; null = seleção do Orca. */
  alias: string | null
  setAlias: (alias: string | null) => void
  /** O que `bots.update` recebe depois de criar; undefined não muda nada. */
  account: BotAccount | undefined
  dirty: boolean
  reset: () => void
  /** Grava o apelido no bot recém-criado. Se falhar (host antigo, apelido removido), o bot existe e
   *  segue a seleção do Orca, e o aviso diz isso. */
  saveOn: (bot: Bot) => Promise<void>
}

/** Apelidos com conta para `provider`, preferindo o ambiente do host; sem conta no ambiente do
 *  host (WSL, por exemplo), qualquer vínculo do provedor basta: o host resolve na hora de abrir. */
function accountOptions(
  snapshot: ProjectAgentAliasesSnapshot | null,
  provider: string | null
): NewBotAccountOption[] {
  if (!snapshot || (provider !== 'claude' && provider !== 'codex')) {
    return []
  }
  const labelOf = (id: string): string | null =>
    snapshot.accounts.find((account) => account.id === id)?.email ?? null
  return snapshot.aliases.flatMap((alias) => {
    const byEnvironment = alias.bindings[provider]
    if (!byEnvironment) {
      return []
    }
    const id = byEnvironment[snapshot.hostEnvironment] ?? Object.values(byEnvironment)[0]
    return id ? [{ alias: alias.name, label: labelOf(id) }] : []
  })
}

export function useNewBotAccount(
  hostId: ExecutionHostId,
  agent: string | undefined,
  open: boolean
): NewBotAccountField {
  const t = useTranslate()
  const provider = agent ? botAccountProvider(agent) : null
  const [snapshot, setSnapshot] = useState<{
    hostId: ExecutionHostId
    value: ProjectAgentAliasesSnapshot
  } | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)

  useEffect(() => {
    const target = ipcOrRuntimeTargetForHostId(hostId)
    if (!open || !target || !provider) {
      return
    }
    let live = true
    // Sem a leitura o seletor só fica vazio: criar o bot não depende dela.
    projectAgentsClient(target)
      .aliases()
      .then((value) => live && setSnapshot({ hostId, value }))
      .catch(() => live && setSnapshot(null))
    return () => {
      live = false
    }
  }, [hostId, open, provider])

  const options = useMemo(
    () => accountOptions(snapshot?.hostId === hostId ? snapshot.value : null, provider),
    [snapshot, hostId, provider]
  )
  const alias = chosen !== null && options.some((option) => option.alias === chosen) ? chosen : null
  return {
    supported: provider !== null,
    options,
    alias,
    setAlias: setChosen,
    account: alias ? { alias } : undefined,
    dirty: alias !== null,
    reset: () => setChosen(null),
    saveOn: async (bot) => {
      if (!alias) {
        return
      }
      await updateBot({ hostId: bot.hostId, id: bot.id }, { account: { alias } }).catch(() =>
        toast.error(
          t(
            'bots.account.newSaveFailed',
            'The bot was created, but its account could not be set. Set it in the bot settings.'
          )
        )
      )
    }
  }
}
