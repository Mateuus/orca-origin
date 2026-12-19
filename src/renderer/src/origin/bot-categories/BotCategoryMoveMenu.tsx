import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: "Mover para categoria" no menu de contexto de um bot da seção Bots.
import React from 'react'
import { Check, FolderInput, Plus } from 'lucide-react'
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import {
  assignBotCategory,
  botCategoryProject
} from '../../../../shared/origin/bot-categories/bot-categories'
import { openBotCategoryNameDialog } from './bot-category-name-dialog-state'

export function BotCategoryMoveMenuItem({ entryKey }: { entryKey: string }): React.JSX.Element {
  const t = useTranslate()
  const state = useAppStoreKey('botCategories')
  const update = appStoreActions.updateBotCategories
  const projects = useAppStoreKey('projects')
  const current = state.assignments[entryKey] ?? null
  const move = (categoryId: string | null): void =>
    update((next) => assignBotCategory(next, entryKey, categoryId))
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>
        <FolderInput className="size-3.5" />
        {t('bots.categories.moveTo', 'Move to category')}
      </ContextMenuSubTrigger>
      <ContextMenuSubContent className="w-52">
        {/* Só a lista rola; "Nova categoria…" fica sempre à vista embaixo. */}
        <div className="scrollbar-sleek max-h-64 overflow-y-auto">
          {state.categories.map((category) => (
            <ContextMenuItem key={category.id} onSelect={() => move(category.id)}>
              <span className="min-w-0 flex-1 truncate">
                {botCategoryProject(category, projects)?.displayName ?? category.name}
              </span>
              {current === category.id ? <Check className="size-3.5" /> : null}
            </ContextMenuItem>
          ))}
          {state.categories.length > 0 ? (
            <ContextMenuItem onSelect={() => move(null)}>
              <span className="min-w-0 flex-1 truncate">
                {t('bots.categories.uncategorized', 'Uncategorized')}
              </span>
              {current === null ? <Check className="size-3.5" /> : null}
            </ContextMenuItem>
          ) : null}
        </div>
        {state.categories.length > 0 ? <ContextMenuSeparator /> : null}
        <ContextMenuItem
          onSelect={() => openBotCategoryNameDialog({ mode: 'create', assignEntryKey: entryKey })}
        >
          <Plus className="size-3.5" />
          {t('bots.categories.newCategory', 'New category…')}
        </ContextMenuItem>
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
