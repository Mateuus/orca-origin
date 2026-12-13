// ORCA-ORIGIN: o filtro "Mostrar só os bots do projeto aberto" no menu de opções da seção Bots.
import React from 'react'
import { FolderGit2 } from 'lucide-react'
import { FilterToggleRow } from '@/components/sidebar/worktree-list/controls/FilterToggleRow'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'

/** O filtro só faz sentido com alguma categoria vinculada a projeto; ligado, fica para desligar. */
function useBotProjectScopeOffered(): boolean {
  return useAppStore(
    (s) => s.botsProjectScoped || s.botCategories.categories.some((category) => category.repoId)
  )
}

/** Conta nos filtros ativos do menu enquanto está ligado. */
export function useBotProjectScopeFilterCount(): number {
  return Number(useAppStore((s) => s.botsProjectScoped))
}

export function BotProjectScopeToggle(): React.JSX.Element | null {
  const t = useTranslate()
  const offered = useBotProjectScopeOffered()
  const checked = useAppStore((s) => s.botsProjectScoped)
  const setScoped = useAppStore((s) => s.setBotsProjectScoped)
  if (!offered) {
    return null
  }
  return (
    <FilterToggleRow
      icon={<FolderGit2 className="size-3.5" />}
      label={t('bots.categories.scope.toggle', "Show only the open project's bots")}
      ariaLabel={t(
        'bots.categories.scope.toggleAria',
        'Show only the categories linked to the open project'
      )}
      checked={checked}
      onChange={setScoped}
    />
  )
}
