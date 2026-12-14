import { describe, expect, it } from 'vitest'
import {
  botSessionAccount,
  nextBotFallbackAccount,
  resolveBotAccountChain
} from '../../../shared/origin/bot-accounts/bot-account-chain'
import {
  WslHostAccountPinsParams,
  wslHostAccounts,
  wslHostAliasMap,
  wslHostEnvironment,
  wslHostPinRefusal,
  type WslHostAccountPins
} from '../../../shared/origin/bot-accounts/wsl-host-account-pins'
import type { ProjectAgentAccount } from '../../../shared/project-agents/project-agent-types'
import { pinnedWslClaudeLaunch } from '../account-pin/claude-wsl-pinned-account-launch'
import { guestCodexHomePath } from '../../wsl/orcad/wsl-orcad-account-env'
import { buildWslHostAccountPins } from './wsl-host-account-pins-build'

const HOST_DATA_ROOT = 'C:/Users/alice/AppData/Roaming/orca-origin'

const account = (
  id: string,
  environment: ProjectAgentAccount['environment'],
  extra: Partial<ProjectAgentAccount> = {}
): ProjectAgentAccount => ({
  id,
  provider: 'claude',
  email: `${id}@example.com`,
  displayName: null,
  environment,
  selected: false,
  signedOut: false,
  ...extra
})

// As contas deste desktop: as do Windows, as da distro (uma é a selecionada lá) e uma Codex.
const ACCOUNTS: ProjectAgentAccount[] = [
  account('win-a', 'windows'),
  account('wsl-a', 'wsl:Ubuntu', { displayName: 'Trabalho' }),
  account('wsl-b', 'wsl:Ubuntu'),
  account('wsl-c', 'wsl:Ubuntu'),
  account('wsl-selected', 'wsl:Ubuntu', { selected: true }),
  account('wsl-out', 'wsl:Ubuntu', { signedOut: true }),
  account('codex-a', 'wsl:Ubuntu', { provider: 'codex' })
]

const ALIASES = {
  trabalho: {
    name: 'trabalho',
    createdAt: 1,
    bindings: {
      claude: { windows: 'win-a', 'wsl:Ubuntu': 'wsl-a' },
      codex: { 'wsl:Ubuntu': 'codex-a' }
    }
  },
  pessoal: { name: 'pessoal', createdAt: 1, bindings: { claude: { 'wsl:ubuntu': 'wsl-b' } } },
  reserva: { name: 'reserva', createdAt: 1, bindings: { claude: { 'wsl:Ubuntu': 'wsl-c' } } },
  antigo: { name: 'antigo', createdAt: 1, bindings: { claude: { 'wsl:Ubuntu': 'wsl-out' } } },
  'so-windows': { name: 'so-windows', createdAt: 1, bindings: { claude: { windows: 'win-a' } } }
}

async function buildPins(): Promise<{ pins: WslHostAccountPins; pointerWrites: string[] }> {
  const pointerWrites: string[] = []
  const pins = await buildWslHostAccountPins('Ubuntu', {
    accounts: () => ACCOUNTS,
    aliases: async () => ALIASES,
    // O preparo real de um terminal Claude fixado na distro, com a distro simulada.
    prepareClaude: async (distro, accountId) =>
      (
        await pinnedWslClaudeLaunch(distro, accountId, HOST_DATA_ROOT, {
          guestHome: async () => '/home/alice',
          hasMarker: async () => true,
          setUp: async () => {},
          ownLogin: async () => true,
          writePointer: async (pointer) => {
            pointerWrites.push(pointer)
          }
        })
      ).envPatch,
    prepareCodexHome: async (_distro, accountId) =>
      `\\\\wsl.localhost\\Ubuntu\\home\\alice\\.local\\share\\orca\\codex-accounts\\${accountId}\\home`,
    guestCodexHome: guestCodexHomePath
  })
  return { pins, pointerWrites }
}

describe('contas dos bots de um host WSL, do desktop ao orcad', () => {
  it('só as contas da distro vinculadas a apelidos vão preparadas; a selecionada e as do Windows, não', async () => {
    const { pins, pointerWrites } = await buildPins()
    expect(WslHostAccountPinsParams.parse(pins)).toEqual(pins)
    expect(pins.accounts.map((entry) => [entry.provider, entry.id])).toEqual([
      ['claude', 'wsl-a'],
      ['claude', 'wsl-b'],
      ['claude', 'wsl-c'],
      ['claude', 'wsl-out'],
      ['codex', 'codex-a']
    ])
    expect(pins.accounts.find((entry) => entry.id === 'wsl-out')?.pin).toEqual({
      refused: 'signed_out'
    })
    expect(pins.accounts.find((entry) => entry.id === 'codex-a')?.pin).toEqual({
      env: { CODEX_HOME: '/home/alice/.local/share/orca/codex-accounts/codex-a/home' }
    })
    expect(pins.aliases.find((alias) => alias.name === 'so-windows')).toEqual({
      name: 'so-windows',
      claude: null,
      codex: null
    })
    // Só ponteiros fixos por conta; o ponteiro da seleção da distro nunca é escrito.
    expect(pointerWrites).toEqual(
      ['wsl-a', 'wsl-b', 'wsl-c'].map(
        (id) => `/home/alice/.local/share/orca/claude-profiles/pinned-wsl-orca-origin/${id}`
      )
    )
    expect(JSON.stringify(pins)).not.toContain('selected-wsl')
  })

  it('no orcad, a cadeia do bot resolve no ambiente WSL: nova conversa na principal, fallback na próxima, todas no limite esperam', async () => {
    const { pins } = await buildPins()
    const environment = wslHostEnvironment(pins)
    const chain = resolveBotAccountChain({
      account: {
        alias: 'trabalho',
        fallback: [{ alias: 'antigo' }, { alias: 'pessoal', model: 'sonnet' }, { alias: 'reserva' }]
      },
      provider: 'claude',
      environment,
      aliases: wslHostAliasMap(pins),
      accountIds: new Set(
        wslHostAccounts(pins)
          .filter((entry) => entry.provider === 'claude' && entry.environment === environment)
          .map((entry) => entry.id)
      ),
      pinRefusal: (id) => wslHostPinRefusal(pins, 'claude', id, null)
    })
    expect(chain.primary).toMatchObject({ accountId: 'wsl-a', problem: null })
    expect(botSessionAccount(chain)).toEqual({ kind: 'pinned', accountId: 'wsl-a' })
    const now = 1_000
    // A conta desconectada é pulada; o modelo do elo vai junto.
    expect(
      nextBotFallbackAccount({ chain, currentAccountId: 'wsl-a', limitedUntil: new Map(), now })
    ).toMatchObject({ kind: 'switch', target: { accountId: 'wsl-b', model: 'sonnet' } })
    const limited = new Map([
      ['wsl-a', now + 60_000],
      ['wsl-b', now + 60_000],
      ['wsl-c', now + 60_000]
    ])
    expect(
      nextBotFallbackAccount({ chain, currentAccountId: 'wsl-b', limitedUntil: limited, now })
    ).toEqual({ kind: 'wait', reason: 'all-limited' })
    // A conta selecionada da distro nunca entra: não é de nenhum apelido do bot.
    expect(wslHostPinRefusal(pins, 'claude', 'wsl-selected', null)).toBe('not_found')
  })
})
