import { appStoreActions } from '@/store/actions'
// ORCA-ORIGIN: as linhas que as categorias põem na lista da seção Bots: o cabeçalho de cada categoria
// e, com "Mostrar só os bots do projeto aberto" em efeito, a linha do fim com os ocultos.
import React from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { BotCategoryHeader } from './BotCategoryHeader'
import type { BotCategoryListRow, BotProjectScopeNoteRow } from './use-bot-category-rows'

export function BotCategoryRow({ row }: { row: BotCategoryListRow }): React.JSX.Element {
  return row.kind === 'category' ? (
    <BotCategoryHeader row={row} />
  ) : (
    <BotProjectScopeNote row={row} />
  )
}

/** Diz quantos bots a opção esconde e a desliga por "Mostrar todos", como os filtros ativos. */
function BotProjectScopeNote({ row }: { row: BotProjectScopeNoteRow }): React.JSX.Element {
  const t = useTranslate()
  const setScoped = appStoreActions.setBotsProjectScoped
  return (
    // Uma frase só: estreita, a contagem quebra a linha com o link em vez de ser cortada.
    <p className="px-3 pt-2 pb-1 text-xs leading-relaxed text-muted-foreground">
      {t('bots.categories.scope.hidden', '{{count}} bots from other projects hidden', {
        count: row.count,
        defaultValue_one: '{{count}} bot from other projects hidden'
      })}
      <span aria-hidden> · </span>
      <Button
        type="button"
        variant="link-underlined"
        size="inlineText"
        onClick={() => setScoped(false)}
      >
        {t('bots.categories.scope.showAll', 'Show all')}
      </Button>
    </p>
  )
}
