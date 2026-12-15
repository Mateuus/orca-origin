// ORCA-ORIGIN: o seletor "Conta" do diálogo "Novo bot": a conta principal do bot por apelido, ao lado
// de Computador e Agente. Sem escolha o bot segue a seleção do Orca; o fallback fica nas
// configurações do bot (tela "Conta").
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type { NewBotAccountField } from './use-new-bot-account'

export { useNewBotAccount } from './use-new-bot-account'

const SELECTION_VALUE = '__orca_selection__'

export function NewBotAccountPicker({
  field,
  disabled
}: {
  field: NewBotAccountField
  disabled?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  // Agente sem contas gerenciadas ou nenhum apelido neste host: nada a escolher, nada a mostrar.
  if (!field.supported || field.options.length === 0) {
    return null
  }
  const label = t('bots.account.title', 'Account')
  return (
    <div className="min-w-0 space-y-1">
      <Label variant="settings">{label}</Label>
      <Select
        value={field.alias ?? SELECTION_VALUE}
        onValueChange={(value) => field.setAlias(value === SELECTION_VALUE ? null : value)}
        disabled={disabled}
      >
        <SelectTrigger aria-label={label} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SELECTION_VALUE}>
            {t('bots.account.followsSelection', 'Orca’s selection')}
          </SelectItem>
          {field.options.map((option) => (
            <SelectItem key={option.alias} value={option.alias} textValue={option.alias}>
              <span className="truncate">{option.alias}</span>
              {option.label ? (
                <span className="truncate text-muted-foreground">{option.label}</span>
              ) : null}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-2xs text-muted-foreground">
        {t(
          'bots.account.newHint',
          'New chats start pinned to this account. Add fallback accounts in the bot settings.'
        )}
      </p>
    </div>
  )
}
