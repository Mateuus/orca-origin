// ORCA-ORIGIN: o que a descoberta faz com cada persona: cria o bot, liga a um bot que já existe (o SOUL.md
// dele cita a persona), ignora a já tratada e nunca traz de volta um bot que o dono apagou. Sem disco:
// quem lê e grava é bot-persona-discovery.

import { BOT_NAME_MAX_LENGTH } from '../../../shared/bot-types'
import { sliceAtCodeUnitLimit } from '../../../shared/text/surrogate-safe-text-slice'

export type PersonaDecision =
  | { kind: 'known'; botId: string }
  | { kind: 'deleted'; botId: string }
  | { kind: 'link'; botId: string }
  | { kind: 'create'; name: string }

type NamedBot = { id: string; name: string }

export type PersonaDecisionInput = {
  /** Caminho normalizado da persona, a chave do estado. */
  key: string
  /** Os caminhos que um SOUL.md pode citar: o que o agente vê e o deste host. */
  citedAs: readonly string[]
  wantedName: string
  /** Persona já tratada → id do bot. */
  handled: Readonly<Record<string, string>>
  bots: readonly NamedBot[]
  /** O SOUL.md de cada bot, lido sob demanda; null quando não há. */
  soulOf: (botId: string) => string | null
  /** Nomes já tomados nesta passada por bots que ainda não estão na lista. */
  takenNames?: readonly string[]
}

/** Um nome que nenhum bot usa, em qualquer caixa: o pedido, senão com sufixo `-2`, `-3`... */
export function freePersonaBotName(wanted: string, taken: readonly string[]): string {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()))
  if (!used.has(wanted.toLowerCase())) {
    return wanted
  }
  for (let n = 2; ; n += 1) {
    const suffix = `-${n}`
    const name = `${sliceAtCodeUnitLimit(wanted, BOT_NAME_MAX_LENGTH - suffix.length)}${suffix}`
    if (!used.has(name.toLowerCase())) {
      return name
    }
  }
}

export function decidePersona(input: PersonaDecisionInput): PersonaDecision {
  const handledBy = input.handled[input.key]
  if (handledBy) {
    return input.bots.some((bot) => bot.id === handledBy)
      ? { kind: 'known', botId: handledBy }
      : { kind: 'deleted', botId: handledBy }
  }
  // Um bot já ligado a outra persona é dela; os outros valem se a alma citar este caminho.
  const linkedElsewhere = new Set(Object.values(input.handled))
  const cited = input.bots.find((bot) => {
    if (linkedElsewhere.has(bot.id)) {
      return false
    }
    const soul = input.soulOf(bot.id)
    return soul !== null && input.citedAs.some((path) => path && soul.includes(path))
  })
  if (cited) {
    return { kind: 'link', botId: cited.id }
  }
  const taken = [...input.bots.map((bot) => bot.name), ...(input.takenNames ?? [])]
  return { kind: 'create', name: freePersonaBotName(input.wantedName, taken) }
}
