import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
// ORCA-ORIGIN: o cabeçalho de uma categoria na seção Bots, no padrão de fold das seções do Orca:
// seta antes do título, título, contagem e, recolhida, quantos bots estão em execução. Ligada a um
// projeto, o título é o ícone e o nome dele, iguais aos da seção Projetos.
import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { BotProjectMark } from '@/components/bots/BotProjectPicker'
import { ProjectHeaderActions } from '@/components/sidebar/worktree-list/rows/ProjectHeaderActions'
import { shouldIgnoreRepoHeaderToggle } from '@/components/sidebar/worktree-list/rows/header-event-guards'
import { BotFoldChevron } from '@/components/bots/BotFoldChevron'
import StatusIndicator from '@/components/sidebar/workspace-card/surface/StatusIndicator'
import {
  botCategoryProject,
  setBotCategoryCollapsed
} from '../../../../shared/origin/bot-categories/bot-categories'
import type { BotCategoryHeaderRow } from './use-bot-category-rows'
import { BotCategoryMenu } from './BotCategoryMenu'

/** Marca o cabeçalho para o arrastar descobrir em que categoria o bot caiu. */
export const BOT_CATEGORY_HEADER_ATTRIBUTE = 'data-bot-category-header'

export function BotCategoryHeader({ row }: { row: BotCategoryHeaderRow }): React.JSX.Element {
  const t = useTranslate()
  const { category } = row
  const project = useAppStoreKey('projects', (projects) =>
    category ? botCategoryProject(category, projects) : null
  )
  const update = appStoreActions.updateBotCategories
  const collapsed = category?.collapsed === true
  const label = category
    ? (project?.displayName ?? category.name)
    : t('bots.categories.uncategorized', 'Uncategorized')
  const toggle = (): void => {
    if (category) {
      update((state) => setBotCategoryCollapsed(state, category.id, !collapsed))
    }
  }
  const count = t('bots.categories.count', '{{count}} bots', {
    count: row.count,
    defaultValue_one: '{{count}} bot'
  })
  const working =
    collapsed && row.working > 0
      ? t('bots.categories.working', '{{count}} running', { count: row.working })
      : null
  return (
    <div
      {...{ [BOT_CATEGORY_HEADER_ATTRIBUTE]: '' }}
      data-bot-category-id={category?.id ?? ''}
      role={category ? 'button' : 'group'}
      tabIndex={category ? 0 : undefined}
      aria-expanded={category ? !collapsed : undefined}
      aria-label={[label, count, working].filter(Boolean).join(', ')}
      className={cn(
        'group relative flex h-7 w-full shrink-0 items-center gap-1.5 rounded-md pr-2 pl-1.5 text-left select-none',
        category &&
          'cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        // Respiro entre o fim de uma categoria e o cabeçalho seguinte, como entre projetos.
        'mt-1'
      )}
      onClick={(event) => {
        if (!shouldIgnoreRepoHeaderToggle(event)) {
          toggle()
        }
      }}
      onKeyDown={(event) => {
        if (
          category &&
          !shouldIgnoreRepoHeaderToggle(event) &&
          (event.key === 'Enter' || event.key === ' ')
        ) {
          event.preventDefault()
          toggle()
        }
      }}
    >
      {/* O título de "Sem categoria" alinha com os que dobram. */}
      <span className="flex size-3 shrink-0 items-center justify-center">
        {category ? <BotFoldChevron open={!collapsed} className="size-3" /> : null}
      </span>
      {project ? (
        <span className="flex size-4 shrink-0 items-center justify-center rounded-[4px]">
          <BotProjectMark project={project} />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span
          className={cn(
            'min-w-0 truncate text-[13px] leading-4',
            category ? 'font-semibold' : 'font-medium text-muted-foreground'
          )}
        >
          {label}
        </span>
        <span aria-hidden className="shrink-0 text-2xs text-muted-foreground tabular-nums">
          {row.count}
        </span>
        {working ? (
          <span
            aria-hidden
            className="flex min-w-0 items-center gap-1 text-2xs text-muted-foreground"
          >
            <StatusIndicator status="working" showTooltip={false} />
            <span className="truncate">{working}</span>
          </span>
        ) : null}
      </span>
      {category ? (
        <ProjectHeaderActions>
          <BotCategoryMenu category={category} label={label} />
        </ProjectHeaderActions>
      ) : null}
    </div>
  )
}
