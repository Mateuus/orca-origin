import { defineFixture } from '../../../component-fixtures/component-fixture'
import { pinFixtureLanguage, waitForFixtureLanguage } from '../../skills/skill-fixture-language'
import { PinnedAccountBadge } from './PinnedAccountBadge'

// Ainda não ligado ao chat nem ao terminal (depende de feat/account): aqui só o selo, em barras
// que imitam onde ele entraria.
export const placements = defineFixture({
  width: 520,
  setup: () => pinFixtureLanguage('pt'),
  render: () => (
    <div className="space-y-3 bg-background p-4 text-foreground">
      <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
        <span>Claude · opus</span>
        <PinnedAccountBadge accountId="acc-claude-work" label="Trabalho" provider="claude" />
      </div>
      <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
        <span>Terminal · Codex</span>
        <PinnedAccountBadge accountId="acc-codex-work" label="ana@exemplo.dev" provider="codex" />
      </div>
      <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
        <span>Nome longo</span>
        <PinnedAccountBadge
          accountId="acc-long"
          label="conta-de-consultoria-com-nome-bem-comprido@exemplo.dev"
        />
      </div>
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
    frame.querySelector<HTMLElement>('[data-pinned-account-id]')?.focus()
    await new Promise((resolve) => setTimeout(resolve, 600))
  }
})
