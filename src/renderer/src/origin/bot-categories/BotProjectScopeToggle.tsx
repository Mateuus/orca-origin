import { appStoreActions } from '@/store/actions'
import { useAppStoreKey, useAppStoreFields } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: o filtro "Mostrar só os bots do projeto aberto" no menu de opções da seção Bots.
import React from 'react'
import { FolderGit2 } from 'lucide-react'
import { FilterToggleRow } from '@/components/sidebar/worktree-list/controls/FilterToggleRow'
import { useTranslate } from '@/i18n/use-translate'
import type { HostedEntry } from '../../../../shared/bots/bot-sidebar-host-filter'

/** O bot tem "Projeto vinculado"? As linhas da seção trazem o bot inteiro; o tipo do menu, não. */
const boundToProject = (entry: HostedEntry): boolean =>
  entry.kind === 'bot' && 'projectId' in entry.bot && typeof entry.bot.projectId === 'string'

/** O filtro só faz sentido com algum bot ou categoria vinculados a projeto; ligado, fica para
 *  desligar. */
function useBotProjectScopeOffered(entries: readonly HostedEntry[]): boolean {
  const offered = useAppStoreFields(
    ['botsProjectScoped', 'botCategories'],
    (s) =>
      s.botsProjectScoped ||
      s.botCategories.categories.some((category) => category.projectId || category.repoId)
  )
  return offered || entries.some(boundToProject)
}

/** Conta nos filtros ativos do menu enquanto está ligado. */
export function useBotProjectScopeFilterCount(): number {
  return Number(useAppStoreKey('botsProjectScoped'))
}

export function BotProjectScopeToggle({
  entries
}: {
  entries: readonly HostedEntry[]
}): React.JSX.Element | null {
  const t = useTranslate()
  const offered = useBotProjectScopeOffered(entries)
  const checked = useAppStoreKey('botsProjectScoped')
  const setScoped = appStoreActions.setBotsProjectScoped
  if (!offered) {
    return null
  }
  return (
    <FilterToggleRow
      icon={<FolderGit2 className="size-3.5" />}
      label={t('bots.categories.scope.toggle', "Show only the open project's bots")}
      ariaLabel={t(
        'bots.categories.scope.toggleAria',
        'Show only the bots and categories linked to the open project'
      )}
      checked={checked}
      onChange={setScoped}
    />
  )
}
