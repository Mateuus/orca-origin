import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: ações de uma categoria da seção Bots: renomear, ligar a um projeto ou desligar, excluir.
import React, { useState } from 'react'
import { Check, Ellipsis, FolderGit2, Pencil, Trash2, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { BotProjectMark } from '@/components/bots/BotProjectPicker'
import {
  handleRepoHeaderActionPointerDown,
  stopRepoHeaderKeyboardToggle,
  stopRepoHeaderMenuEvent
} from '@/components/sidebar/worktree-list/rows/header-event-guards'
import {
  deleteBotCategory,
  setBotCategoryProject,
  type BotCategory
} from '../../../../shared/origin/bot-categories/bot-categories'
import { openBotCategoryNameDialog } from './bot-category-name-dialog-state'

export function BotCategoryMenu({
  category,
  label
}: {
  category: BotCategory
  label: string
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          // O mesmo botão "…" dos cabeçalhos de projeto, por variante: muted até o hover, 20px.
          variant="ghost-muted"
          size="icon-xs"
          className="size-5 shrink-0"
          data-repo-header-action=""
          aria-label={t('bots.categories.actions', 'Category actions for {{name}}', {
            name: label
          })}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={stopRepoHeaderKeyboardToggle}
          onPointerDown={handleRepoHeaderActionPointerDown}
        >
          <Ellipsis className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      {open ? <BotCategoryMenuContent category={category} /> : null}
    </DropdownMenu>
  )
}

function BotCategoryMenuContent({ category }: { category: BotCategory }): React.JSX.Element {
  const t = useTranslate()
  // Os mesmos projetos do "Projeto vinculado" das configurações do bot.
  const projects = useAppStoreKey('projects')
  const update = appStoreActions.updateBotCategories
  const linked = category.projectId
    ? projects.find((project) => project.id === category.projectId)
    : undefined
  return (
    <DropdownMenuContent
      align="end"
      side="bottom"
      sideOffset={6}
      className="w-52"
      // O portal ainda borbulha pelo cabeçalho no React: o menu não pode dobrar a categoria.
      onPointerDown={stopRepoHeaderMenuEvent}
      onMouseDown={stopRepoHeaderMenuEvent}
      onPointerUp={stopRepoHeaderMenuEvent}
      onMouseUp={stopRepoHeaderMenuEvent}
      onClick={stopRepoHeaderMenuEvent}
    >
      <DropdownMenuItem
        onSelect={() =>
          openBotCategoryNameDialog({
            mode: 'rename',
            categoryId: category.id,
            name: category.name
          })
        }
      >
        <Pencil className="size-3.5" />
        {t('bots.categories.rename', 'Rename…')}
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={projects.length === 0}>
          <FolderGit2 className="size-3.5" />
          {t('bots.categories.linkProject', 'Link to project')}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent scrollable className="max-h-72 w-56">
          {projects.map((project) => (
            <DropdownMenuItem
              key={project.id}
              onSelect={() =>
                update((state) => setBotCategoryProject(state, category.id, project.id))
              }
            >
              <BotProjectMark project={project} />
              <span className="min-w-0 flex-1 truncate">{project.displayName}</span>
              {project.id === category.projectId ? <Check className="size-3.5" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {category.projectId || category.repoId ? (
        <DropdownMenuItem
          onSelect={() => update((state) => setBotCategoryProject(state, category.id, null))}
        >
          <Unlink className="size-3.5" />
          {linked
            ? t('bots.categories.unlinkProject', 'Unlink {{project}}', {
                project: linked.displayName
              })
            : t('bots.categories.unlinkMissing', 'Unlink removed project')}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        onSelect={() => update((state) => deleteBotCategory(state, category.id))}
      >
        <Trash2 className="size-3.5" />
        {t('bots.categories.delete', 'Delete category')}
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}
