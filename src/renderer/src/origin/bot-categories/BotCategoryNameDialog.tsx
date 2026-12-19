import { appStoreActions } from '@/store/actions'
// ORCA-ORIGIN: criar ou renomear uma categoria da seção Bots, no molde unificado dos diálogos de
// formulário (ProjectAgentAliasDialog): tamanho "form", rótulo dialog-field e Cancelar do DialogCancel.
import React, { useId, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel } from '@/components/ui/dialog-parts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import {
  assignBotCategory,
  BOT_CATEGORY_NAME_MAX,
  cleanBotCategoryName,
  createBotCategory,
  renameBotCategory
} from '../../../../shared/origin/bot-categories/bot-categories'
import {
  closeBotCategoryNameDialog,
  useBotCategoryNameRequest,
  type BotCategoryNameRequest
} from './bot-category-name-dialog-state'

/** Montado uma vez na seção Bots; abre pelo `openBotCategoryNameDialog`. */
export function BotCategoryNameDialogHost(): React.JSX.Element | null {
  const request = useBotCategoryNameRequest()
  return request ? <BotCategoryNameDialog request={request} /> : null
}

function BotCategoryNameDialog({
  request
}: {
  request: BotCategoryNameRequest
}): React.JSX.Element {
  const t = useTranslate()
  const update = appStoreActions.updateBotCategories
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const [name, setName] = useState(request.mode === 'rename' ? request.name : '')
  const clean = cleanBotCategoryName(name)
  const creating = request.mode === 'create'

  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (!clean) {
      return
    }
    if (request.mode === 'rename') {
      update((state) => renameBotCategory(state, request.categoryId, clean))
    } else {
      const id = createNonSecureContextUuid()
      update((state) => {
        const created = createBotCategory(state, { id, name: clean })
        return request.assignEntryKey && created !== state
          ? assignBotCategory(created, request.assignEntryKey, id)
          : created
      })
    }
    closeBotCategoryNameDialog()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && closeBotCategoryNameDialog()}>
      <DialogContent
        size="form"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          inputRef.current?.focus()
          inputRef.current?.select()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {creating
              ? t('bots.categories.createTitle', 'New category')
              : t('bots.categories.renameTitle', 'Rename category')}
          </DialogTitle>
          <DialogDescription>
            {creating
              ? t(
                  'bots.categories.createDescription',
                  'Categories group bots in the sidebar. Only this computer sees them.'
                )
              : t('bots.categories.renameDescription', 'Choose a new name for this category.')}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-1.5">
            <Label htmlFor={inputId} variant="dialog-field">
              {t('bots.categories.nameLabel', 'Category name')}
            </Label>
            <Input
              id={inputId}
              ref={inputRef}
              value={name}
              maxLength={BOT_CATEGORY_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <DialogFooter>
            <DialogCancel>{t('bots.categories.cancel', 'Cancel')}</DialogCancel>
            <Button type="submit" size="sm" disabled={!clean}>
              {creating ? t('bots.categories.create', 'Create') : t('bots.categories.save', 'Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
