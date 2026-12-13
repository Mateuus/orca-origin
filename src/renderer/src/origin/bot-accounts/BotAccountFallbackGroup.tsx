// ORCA-ORIGIN: a fila de fallback de um bot: alternativas em ordem, cada uma com apelido e, se quiser,
// modelo. Quando a conversa bate o limite de uso, continua na próxima; todas no limite, o bot espera.
import { useContext } from 'react'
import { ArrowDown, ArrowUp, Plus, RotateCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  SettingsControlsOffContext,
  SettingsInsetGroup,
  SettingsInsetRow
} from '@/components/bots/settings-view/BotSettingsRows'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import type { BotUpdateParams } from '../../../../shared/rpc-contract/bots-params'
import {
  BOT_ACCOUNT_MAX_FALLBACKS,
  type BotAccount,
  type BotAccountFallbackEntry
} from '../../../../shared/origin/bot-accounts/bot-account-config'
import type { BotAccountStatus } from '../../../../shared/origin/bot-accounts/bot-account-status'
import { getAgentSessionOptionLaunchCatalog } from '../../../../shared/agent-session/options/agent-session-option-catalog'
import { botAccountLinkDetail } from './bot-account-copy'

type Update = (updates: BotUpdateParams['updates']) => Promise<Bot | null>

const SAME_MODEL = '__same_model__'

function IconAction({
  label,
  disabled,
  onClick,
  children
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function BotAccountFallbackGroup({
  bot,
  account,
  status,
  update
}: {
  bot: Bot
  account: BotAccount
  status: BotAccountStatus
  update: Update
}): React.JSX.Element {
  const t = useTranslate()
  const controlsOff = useContext(SettingsControlsOffContext)
  const agent = botAgentLabel(bot.agent)
  const fallback = account.fallback ?? []
  const models = getAgentSessionOptionLaunchCatalog(bot.agent)?.models ?? []
  const save = (next: BotAccountFallbackEntry[]): void =>
    void update({ account: { alias: account.alias, fallback: next } })
  const used = new Set([account.alias, ...fallback.map((entry) => entry.alias)])
  const addable = status.aliases.filter((option) => option.account && !used.has(option.alias))
  const move = (index: number, by: -1 | 1): void => {
    const next = [...fallback]
    const [entry] = next.splice(index, 1)
    next.splice(index + by, 0, entry)
    save(next)
  }
  const add = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          disabled={
            controlsOff || addable.length === 0 || fallback.length >= BOT_ACCOUNT_MAX_FALLBACKS
          }
        >
          <Plus />
          {t('bots.account.addFallback', 'Add')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {addable.map((option) => (
          <DropdownMenuItem
            key={option.alias}
            onSelect={() => save([...fallback, { alias: option.alias }])}
          >
            <span className="truncate">{option.alias}</span>
            <span className="ml-auto truncate pl-3 text-muted-foreground">
              {option.account?.label}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
  return (
    <SettingsInsetGroup
      title={t('bots.account.fallbackTitle', 'Fallback')}
      action={add}
      foot={t(
        'bots.account.fallbackFoot',
        'When a chat reaches its usage limit, it continues on the next account in this list. If every account is limited, the bot waits. New chats always start on the main account.'
      )}
    >
      {fallback.length === 0 ? (
        <SettingsInsetRow
          icon={<RotateCw />}
          title={t('bots.account.noFallback', 'No fallback')}
          detail={t(
            'bots.account.noFallbackDetail',
            'At the usage limit, the bot waits for the reset'
          )}
          muted
        />
      ) : null}
      {fallback.map((entry, index) => {
        const link = status.fallback[index]
        return (
          <SettingsInsetRow
            key={entry.alias}
            icon={<span className="text-xs tabular-nums">{index + 1}</span>}
            title={entry.alias}
            detail={
              link && link.alias === entry.alias
                ? botAccountLinkDetail(link, status, agent, t)
                : null
            }
            wrapDetail
            wrapEnd="select"
            end={
              <div className="flex items-center gap-0.5">
                <Select
                  value={entry.model ?? SAME_MODEL}
                  disabled={controlsOff}
                  onValueChange={(value) =>
                    save(
                      fallback.map((item, at) =>
                        at === index
                          ? { alias: item.alias, ...(value === SAME_MODEL ? {} : { model: value }) }
                          : item
                      )
                    )
                  }
                >
                  <SelectTrigger
                    size="xs"
                    className="mr-1 max-w-36"
                    aria-label={t('bots.account.model', 'Model')}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SAME_MODEL}>
                      {t('bots.account.sameModel', 'Same model')}
                    </SelectItem>
                    {entry.model && !models.some((model) => model.id === entry.model) ? (
                      <SelectItem value={entry.model}>{entry.model}</SelectItem>
                    ) : null}
                    {models.map((model) => (
                      <SelectItem key={model.id} value={model.id}>
                        {model.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <IconAction
                  label={t('bots.account.moveUp', 'Move up')}
                  disabled={controlsOff || index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp />
                </IconAction>
                <IconAction
                  label={t('bots.account.moveDown', 'Move down')}
                  disabled={controlsOff || index === fallback.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown />
                </IconAction>
                <IconAction
                  label={t('bots.account.removeFallback', 'Remove')}
                  disabled={controlsOff}
                  onClick={() => save(fallback.filter((_, at) => at !== index))}
                >
                  <X />
                </IconAction>
              </div>
            }
          />
        )
      })}
    </SettingsInsetGroup>
  )
}
