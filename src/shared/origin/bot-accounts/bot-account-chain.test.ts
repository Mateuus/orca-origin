import { describe, expect, it } from 'vitest'
import type { ProjectAgentAlias } from '../../project-agents/project-agent-types'
import {
  botSessionAccount,
  nextBotFallbackAccount,
  resolveBotAccountChain,
  type BotAccountChain
} from './bot-account-chain'
import type { BotAccount } from './bot-account-config'

const NOW = 1_000_000

function alias(name: string, accountId: string | null): ProjectAgentAlias {
  return {
    name,
    bindings: accountId ? { claude: { windows: accountId } } : {},
    createdAt: 0
  }
}

const ALIASES: Record<string, ProjectAgentAlias> = {
  main: alias('main', 'acc-main'),
  backup: alias('backup', 'acc-backup'),
  spare: alias('spare', 'acc-spare'),
  loose: alias('loose', null),
  gone: alias('gone', 'acc-gone')
}

function chain(account: BotAccount, refused: string[] = []): BotAccountChain {
  return resolveBotAccountChain({
    account,
    provider: 'claude',
    environment: 'windows',
    aliases: ALIASES,
    accountIds: new Set(['acc-main', 'acc-backup', 'acc-spare']),
    pinRefusal: (id) => (refused.includes(id) ? 'signed_out' : null)
  })
}

const FULL = chain({
  alias: 'main',
  fallback: [{ alias: 'backup', model: 'opus' }, { alias: 'spare' }]
})

describe('nextBotFallbackAccount', () => {
  it('escolhe a próxima conta da lista depois da atual', () => {
    const decision = nextBotFallbackAccount({
      chain: FULL,
      currentAccountId: 'acc-main',
      limitedUntil: new Map([['acc-main', NOW + 60_000]]),
      now: NOW
    })
    expect(decision).toMatchObject({
      kind: 'switch',
      position: 1,
      target: { alias: 'backup', accountId: 'acc-backup', model: 'opus' }
    })
  })

  it('pula alternativas no limite, sem conta fixável ou recusadas nesta troca', () => {
    const withHoles = chain(
      {
        alias: 'main',
        fallback: [{ alias: 'loose' }, { alias: 'gone' }, { alias: 'backup' }, { alias: 'spare' }]
      },
      []
    )
    const decision = nextBotFallbackAccount({
      chain: withHoles,
      currentAccountId: 'acc-main',
      limitedUntil: new Map([['acc-main', NOW + 1]]),
      skip: new Set(['acc-backup']),
      now: NOW
    })
    expect(decision).toMatchObject({ kind: 'switch', target: { accountId: 'acc-spare' } })
  })

  it('volta à principal depois do fim da lista quando o limite dela já passou', () => {
    const decision = nextBotFallbackAccount({
      chain: FULL,
      currentAccountId: 'acc-spare',
      limitedUntil: new Map([['acc-main', NOW - 1]]),
      now: NOW
    })
    expect(decision).toMatchObject({ kind: 'switch', position: 0, target: { alias: 'main' } })
  })

  it('espera quando todas as contas estão no limite', () => {
    const decision = nextBotFallbackAccount({
      chain: FULL,
      currentAccountId: 'acc-main',
      limitedUntil: new Map([
        ['acc-main', NOW + 1],
        ['acc-backup', NOW + 1],
        ['acc-spare', NOW + 1]
      ]),
      now: NOW
    })
    expect(decision).toEqual({ kind: 'wait', reason: 'all-limited' })
  })

  it('espera sem fallback e nunca devolve uma conta fora da lista (seleção global)', () => {
    const decision = nextBotFallbackAccount({
      chain: chain({ alias: 'main', fallback: [{ alias: 'loose' }] }, ['acc-main']),
      currentAccountId: 'acc-main',
      limitedUntil: new Map(),
      now: NOW
    })
    expect(decision).toEqual({ kind: 'wait', reason: 'no-fallback' })
  })
})

describe('botSessionAccount', () => {
  it('conversa nova volta à principal mesmo depois de uma troca para o fallback', () => {
    const moved = nextBotFallbackAccount({
      chain: FULL,
      currentAccountId: 'acc-main',
      limitedUntil: new Map(),
      now: NOW
    })
    expect(moved).toMatchObject({ kind: 'switch', target: { accountId: 'acc-backup' } })
    expect(botSessionAccount(FULL)).toEqual({ kind: 'pinned', accountId: 'acc-main' })
  })

  it('recusa em vez de cair na seleção global quando a principal não fixa', () => {
    expect(botSessionAccount(chain({ alias: 'main' }, ['acc-main']))).toEqual({
      kind: 'refused',
      alias: 'main',
      problem: 'signed_out'
    })
    expect(botSessionAccount(chain({ alias: 'nope' }))).toEqual({
      kind: 'refused',
      alias: 'nope',
      problem: 'alias-missing'
    })
  })

  it('sem conta configurada, a conversa nasce como hoje', () => {
    expect(botSessionAccount(null)).toEqual({ kind: 'unpinned' })
  })
})
