import { useAppStore } from '@/store'

/** Âncora do grupo "Apelidos de conta" em Settings › AI Provider Accounts. */
export const PROJECT_AGENT_ALIASES_SECTION_ID = 'accounts-project-agent-aliases'

/** Abre Settings › AI Provider Accounts no grupo de apelidos, onde contas e vínculos se ajustam. */
export function openProjectAgentAliasSettings(): void {
  const { openSettingsTarget, openSettingsPage } = useAppStore.getState()
  openSettingsTarget({
    pane: 'accounts',
    repoId: null,
    sectionId: PROJECT_AGENT_ALIASES_SECTION_ID
  })
  openSettingsPage()
}
