// ORCA-ORIGIN: as contas de um bot resolvidas no ambiente dele, em ordem (principal e fallback), e as
// duas decisões que dependem delas: em que conta uma conversa nova nasce e para qual conta uma
// conversa no limite de uso vai. Nenhuma das duas cai na seleção global: sem conta fixável, recusa
// ou espera.

import type {
  ProjectAgentAlias,
  ProjectAgentEnvironment
} from '../../project-agents/project-agent-types'
import type {
  AgentLaunchAccountInvalidReason,
  PinnableAccountAgent
} from '../account-pin/agent-account-pin'
import type { BotAccount } from './bot-account-config'

/** Por que um apelido não dá uma conta fixável aqui. */
export type BotAccountProblem =
  /** O apelido não existe neste host. */
  | 'alias-missing'
  /** O apelido não tem conta deste provedor neste ambiente. */
  | 'alias-unbound'
  /** A conta vinculada não está mais entre as contas gerenciadas. */
  | 'account-missing'
  /** O pin recusaria a conta (desconectada, outro ambiente, host sem suporte...). */
  | AgentLaunchAccountInvalidReason

export type BotAccountLink = {
  alias: string
  model: string | null
  /** Null só quando `problem` impede a conta; com problema de pin, a conta existe mas não fixa. */
  accountId: string | null
  problem: BotAccountProblem | null
}

export type BotAccountChain = { primary: BotAccountLink; fallback: BotAccountLink[] }

export type BotAccountChainInput = {
  account: BotAccount
  provider: PinnableAccountAgent
  environment: ProjectAgentEnvironment
  aliases: Readonly<Record<string, ProjectAgentAlias>>
  /** Ids das contas gerenciadas deste provedor neste ambiente. */
  accountIds: ReadonlySet<string>
  /** Por que o host não fixaria esta conta aqui; null fixa. */
  pinRefusal: (accountId: string) => AgentLaunchAccountInvalidReason | null
}

function resolveLink(
  input: BotAccountChainInput,
  alias: string,
  model: string | null
): BotAccountLink {
  const entry = input.aliases[alias]
  if (!entry) {
    return { alias, model, accountId: null, problem: 'alias-missing' }
  }
  const accountId = entry.bindings[input.provider]?.[input.environment]
  if (!accountId) {
    return { alias, model, accountId: null, problem: 'alias-unbound' }
  }
  if (!input.accountIds.has(accountId)) {
    return { alias, model, accountId: null, problem: 'account-missing' }
  }
  return { alias, model, accountId, problem: input.pinRefusal(accountId) }
}

export function resolveBotAccountChain(input: BotAccountChainInput): BotAccountChain {
  return {
    primary: resolveLink(input, input.account.alias, null),
    fallback: (input.account.fallback ?? []).map((entry) =>
      resolveLink(input, entry.alias, entry.model ?? null)
    )
  }
}

export type BotSessionAccount =
  /** O bot não tem conta própria: a conversa nasce como hoje. */
  | { kind: 'unpinned' }
  | { kind: 'pinned'; accountId: string }
  /** A conta pedida não fixa aqui; a conversa não nasce (nunca na seleção global). */
  | { kind: 'refused'; alias: string; problem: BotAccountProblem }

/** A conta de uma conversa nova: sempre a principal, mesmo que outra conversa tenha ido para o fallback. */
export function botSessionAccount(chain: BotAccountChain | null): BotSessionAccount {
  if (!chain) {
    return { kind: 'unpinned' }
  }
  const { primary } = chain
  if (primary.accountId === null || primary.problem !== null) {
    return { kind: 'refused', alias: primary.alias, problem: primary.problem ?? 'alias-unbound' }
  }
  return { kind: 'pinned', accountId: primary.accountId }
}

export type BotFallbackTarget = BotAccountLink & { accountId: string; problem: null }

export type BotFallbackDecision =
  /** `position`: 0 é a principal, 1 a primeira alternativa... */
  | { kind: 'switch'; target: BotFallbackTarget; position: number }
  /** Nenhuma conta usável além da atual: espera o reset, como sem fallback. */
  | { kind: 'wait'; reason: 'no-fallback' | 'all-limited' }

const usable = (link: BotAccountLink): link is BotFallbackTarget =>
  link.accountId !== null && link.problem === null

/**
 * Para onde vai uma conversa que bateu o limite na conta `currentAccountId`: a próxima conta da lista
 * depois da atual que não esteja no limite; depois do fim, volta às anteriores cujo limite já passou.
 * Pula apelidos sem conta fixável, contas repetidas e as que `skip` traz (recusaram nesta troca).
 */
export function nextBotFallbackAccount(input: {
  chain: BotAccountChain
  currentAccountId: string
  /** Conta → até quando está no limite de uso, como as conversas observaram. */
  limitedUntil: ReadonlyMap<string, number>
  skip?: ReadonlySet<string>
  now: number
}): BotFallbackDecision {
  const links = [input.chain.primary, ...input.chain.fallback]
  const at = links.findIndex((link) => link.accountId === input.currentAccountId)
  // Fora da lista (a config mudou), a ordem começa na principal.
  const order = links.map((_, offset) => (at + 1 + offset) % links.length)
  const seen = new Set<string>([input.currentAccountId])
  let limited = false
  for (const position of order) {
    const link = links[position]
    if (!usable(link) || seen.has(link.accountId) || input.skip?.has(link.accountId)) {
      continue
    }
    seen.add(link.accountId)
    if ((input.limitedUntil.get(link.accountId) ?? 0) > input.now) {
      limited = true
      continue
    }
    return { kind: 'switch', target: link, position }
  }
  return { kind: 'wait', reason: limited ? 'all-limited' : 'no-fallback' }
}
