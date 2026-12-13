import { DndContext } from '@dnd-kit/core'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { ORCA_PINNED_ACCOUNT_ID_ENV } from '../../../../../shared/origin/account-pin/agent-account-pin'
import { SessionPinnedAccountContext } from '@/origin/account-pin/session-pinned-account'
import { NativeChatSessionOptionPickers } from '../../native-chat/session/options/controls/NativeChatSessionOptionPickers'
import SortableTab from '../../tab-bar/terminal-tabs/SortableTab'
import { TabStripTooltipProvider } from '../../tab-bar/strip/TabStripTooltipProvider'
import { PinnedAccountBadge } from './PinnedAccountBadge'
import { TerminalTabPinnedAccountBadge } from './SessionPinnedAccountBadges'

// Só dados inventados. O selo lê o pin do mesmo lugar que a sessão real: o `pinnedAccountId` do chat
// (aqui pelo contexto do composer) e o `ORCA_PINNED_ACCOUNT_ID` do launchConfig do terminal.
const noop = (): void => {}
const account = (id: string, email: string) => ({
  id,
  email,
  createdAt: 0,
  updatedAt: 0,
  lastAuthenticatedAt: 0
})
const launch = (tabId: string, accountId: string) => ({
  launchConfig: {
    agentArgs: '',
    agentEnv: { [ORCA_PINNED_ACCOUNT_ID_ENV]: accountId }
  },
  registeredAt: 0,
  identity: { agentType: 'claude' as const, tabId, leafId: `${tabId}-leaf` }
})
const store = {
  settings: {
    ...getDefaultSettings('/home/fixture'),
    claudeManagedAccounts: [
      {
        ...account('acc-claude-work', 'ana@exemplo.dev'),
        managedAuthPath: '/home/fixture/acc-claude-work',
        authMethod: 'subscription-oauth' as const
      }
    ],
    codexManagedAccounts: [
      {
        ...account('acc-codex-work', 'ana@exemplo.dev'),
        managedHomePath: '/home/fixture/acc-codex-work'
      }
    ],
    managedAccountDisplayNames: { claude: { 'acc-claude-work': 'Trabalho' } }
  },
  agentLaunchConfigByPaneKey: {
    'tab-pinned:tab-pinned-leaf': launch('tab-pinned', 'acc-codex-work'),
    'tab-gone:tab-gone-leaf': launch('tab-gone', 'acc-removida')
  }
}

const MODEL_SNAPSHOT = [
  {
    id: 'model',
    label: 'Model',
    category: 'model' as const,
    transport: 'agent-session' as const,
    settable: true,
    valueSource: 'applied' as const,
    kind: {
      type: 'select' as const,
      currentValue: 'claude-opus-5-5',
      choices: [{ value: 'claude-opus-5-5', label: 'Opus 5.5' }]
    }
  }
]
const SURFACE = {
  getSnapshot: () => MODEL_SNAPSHOT,
  subscribe: () => () => {},
  setOption: async () => ({ snapshot: MODEL_SNAPSHOT }),
  invokeAction: async () => ({ snapshot: MODEL_SNAPSHOT })
}

function ComposerRow({ accountId }: { accountId: string | null }): React.JSX.Element {
  return (
    <div className="flex items-center justify-end rounded-md border border-border px-2 py-1.5">
      <SessionPinnedAccountContext value={accountId}>
        <NativeChatSessionOptionPickers
          surface={SURFACE}
          snapshot={MODEL_SNAPSHOT}
          isWorking={false}
        />
      </SessionPinnedAccountContext>
    </div>
  )
}

function TerminalTab({
  id,
  title,
  agent
}: {
  id: string
  title: string
  agent: 'claude' | 'codex' | null
}): React.JSX.Element {
  return (
    <SortableTab
      tab={{ id, worktreeId: 'fixture', title, customTitle: null, color: null }}
      agent={agent}
      unifiedTabId={id}
      groupId="fixture-group"
      tabCount={3}
      hasTabsToRight
      hasTabsToLeft={false}
      isActive={id === 'tab-pinned'}
      isPinned={false}
      isExpanded={false}
      onActivate={noop}
      onClose={noop}
      onCloseOthers={noop}
      onCloseToRight={noop}
      onCloseToLeft={noop}
      onSetCustomTitle={noop}
      onSetTabColor={noop}
      onTogglePin={noop}
      onToggleExpand={noop}
      dragData={{
        kind: 'tab',
        worktreeId: 'fixture',
        groupId: 'fixture-group',
        unifiedTabId: id,
        visibleTabId: id,
        tabType: 'terminal',
        label: title,
        color: null
      }}
      accessory={<TerminalTabPinnedAccountBadge tabId={id} />}
    />
  )
}

/** Foco por teclado (Tab antes do foco), que é o que abre a dica de um selo focado. */
async function focusBadgeByKeyboard(frame: HTMLElement): Promise<void> {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  frame.querySelector<HTMLElement>('[data-pinned-account-id]')?.focus()
  await new Promise((resolve) => setTimeout(resolve, 600))
}

/** Composer do chat (antes do seletor de modelo) e abas de terminal: conta, conta sumida e sem pin. */
export const placements = defineFixture({
  width: 620,
  store,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <div className="native-chat-appearance space-y-3 bg-background p-4 text-foreground">
      <ComposerRow accountId="acc-claude-work" />
      <ComposerRow accountId="acc-removida" />
      <ComposerRow accountId={null} />
      <DndContext>
        <TabStripTooltipProvider>
          <div className="flex h-8 items-stretch bg-card">
            <TerminalTab id="tab-pinned" title="Codex" agent="codex" />
            <TerminalTab id="tab-gone" title="Claude Code" agent="claude" />
            <TerminalTab id="tab-plain" title="Terminal 1" agent={null} />
          </div>
        </TabStripTooltipProvider>
      </DndContext>
    </div>
  ),
  interact: (frame) => waitForFixtureLanguage(frame, 'pt')
})

/** Foco pelo teclado: o selo mostra o anel e a dica com provedor e conta. */
export const focused = defineFixture({
  width: 520,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <div className="h-[120px] bg-background p-4">
      <PinnedAccountBadge accountId="acc-claude-work" label="Trabalho" provider="claude" />
    </div>
  ),
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    await focusBadgeByKeyboard(frame)
  }
})

/** Conta fixada que saiu das contas gerenciadas: estado indisponível, com a dica do motivo. */
export const unavailable = defineFixture({
  width: 520,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <div className="h-[140px] bg-background p-4">
      <PinnedAccountBadge accountId="acc-removida" label={null} />
    </div>
  ),
  interact: async (frame) => {
    await waitForFixtureLanguage(frame, 'pt')
    await focusBadgeByKeyboard(frame)
  }
})
