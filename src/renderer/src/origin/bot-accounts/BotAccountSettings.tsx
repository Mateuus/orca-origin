// ORCA-ORIGIN: a tela "Conta" de um bot: a conta principal por apelido (os mesmos dos agentes de
// projeto), a fila de fallback e as trocas recentes. Sem apelido, o bot segue a seleção do Orca.
import { useContext } from 'react'
import { ArrowRightLeft, UserRound } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  SettingsControlsOffContext,
  SettingsInsetGroup,
  SettingsInsetRow
} from '@/components/bots/settings-view/BotSettingsRows'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import type { Bot } from '../../../../shared/bot-types'
import type { BotUpdateParams } from '../../../../shared/rpc-contract/bots-params'
import type { BotAccount } from '../../../../shared/origin/bot-accounts/bot-account-config'
import type { BotAccountStatus } from '../../../../shared/origin/bot-accounts/bot-account-status'
import type { BotAccountSwitch } from '../../../../shared/origin/bot-accounts/bot-account-switch'
import { botAccountLinkDetail } from './bot-account-copy'
import { BotAccountFallbackGroup } from './BotAccountFallbackGroup'
import { useBotAccountStatus } from './use-bot-account-status'

type Update = (updates: BotUpdateParams['updates']) => Promise<Bot | null>

const SELECTION_VALUE = '__orca_selection__'

function Notice({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="px-3 text-xs leading-[17px] text-muted-foreground">{children}</p>
}

/** A conta principal: a seleção do Orca ou um apelido com conta deste agente aqui. */
function PrimaryGroup({
  bot,
  status,
  update
}: {
  bot: Bot
  status: BotAccountStatus
  update: Update
}): React.JSX.Element {
  const t = useTranslate()
  const controlsOff = useContext(SettingsControlsOffContext)
  const agent = botAgentLabel(bot.agent)
  const choose = (value: string): void => {
    const next: BotAccount | null =
      value === SELECTION_VALUE ? null : { alias: value, fallback: bot.account?.fallback ?? [] }
    void update({ account: next })
  }
  const detail = status.primary
    ? botAccountLinkDetail(status.primary, status, agent, t)
    : t('bots.account.followsSelectionDetail', 'Uses the account selected in Accounts')
  return (
    <SettingsInsetGroup
      title={t('bots.account.title', 'Account')}
      foot={t(
        'bots.account.primaryFoot',
        'New chats start pinned to this account. Aliases are shared with Project agents.'
      )}
    >
      <SettingsInsetRow
        icon={<UserRound />}
        title={t('bots.account.primary', 'Main account')}
        detail={detail}
        wrapDetail
        wrapEnd="select"
        end={
          <Select
            value={bot.account?.alias ?? SELECTION_VALUE}
            onValueChange={choose}
            disabled={controlsOff || status.provider === null}
          >
            <SelectTrigger size="xs" className="max-w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SELECTION_VALUE}>
                {t('bots.account.followsSelection', 'Orca’s selection')}
              </SelectItem>
              {status.aliases.map((option) => (
                <SelectItem
                  key={option.alias}
                  value={option.alias}
                  textValue={option.alias}
                  disabled={!option.account && bot.account?.alias !== option.alias}
                >
                  <span className="truncate">{option.alias}</span>
                  <span className="truncate text-muted-foreground">
                    {option.account?.label ?? t('bots.account.noAccountHere', 'no account here')}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
    </SettingsInsetGroup>
  )
}

function switchTitle(entry: BotAccountSwitch): string {
  const from = entry.from.alias ?? entry.from.label ?? entry.from.accountId
  return `${from} → ${entry.to.alias}`
}

/** O histórico de trocas do fallback: para qual conta e por quê. */
function SwitchesGroup({ switches }: { switches: BotAccountSwitch[] }): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  return (
    <SettingsInsetGroup title={t('bots.account.switchesTitle', 'Recent switches')}>
      {switches.map((entry) => (
        <SettingsInsetRow
          key={`${entry.sessionId}:${entry.at}`}
          icon={<ArrowRightLeft />}
          title={switchTitle(entry)}
          detail={[
            t('bots.account.switchReasonLimit', '{{account}} reached its usage limit', {
              account: entry.from.label ?? entry.from.alias ?? entry.from.accountId
            }),
            entry.model,
            // Espaço inquebrável: "2 h" não se parte no fim da linha.
            formatUiShortTimeAgo(entry.at, locale).replaceAll(' ', ' ')
          ]
            .filter(Boolean)
            .join(' · ')}
          wrapDetail
        />
      ))}
    </SettingsInsetGroup>
  )
}

export function BotAccountSettings({ bot, update }: { bot: Bot; update: Update }): React.ReactNode {
  const read = useBotAccountStatus(bot)
  return <BotAccountSettingsView bot={bot} read={read} update={update} />
}

/** A tela com a leitura já feita; as fixtures entram por aqui. */
export function BotAccountSettingsView({
  bot,
  read,
  update
}: {
  bot: Bot
  read: ReturnType<typeof useBotAccountStatus>
  update: Update
}): React.ReactNode {
  const t = useTranslate()
  if (read.state === 'loading') {
    return null
  }
  if (read.state === 'failed') {
    return <Notice>{read.message}</Notice>
  }
  const { status } = read
  const agent = botAgentLabel(bot.agent)
  return (
    <>
      {status.provider === null ? (
        <Notice>
          {t(
            'bots.account.unsupportedAgent',
            '{{agent}} has no managed accounts. Only Claude and Codex chats can be pinned to an account.',
            { agent }
          )}
        </Notice>
      ) : null}
      {status.provider && status.hostRefusalMessage ? (
        <Notice>
          {t(
            'bots.account.hostRefusal',
            'With an account set, new chats of {{name}} are refused instead of using Orca’s selection: {{reason}}',
            { name: bot.name, reason: status.hostRefusalMessage }
          )}
        </Notice>
      ) : null}
      <PrimaryGroup bot={bot} status={status} update={update} />
      {bot.account && status.provider ? (
        <BotAccountFallbackGroup bot={bot} account={bot.account} status={status} update={update} />
      ) : null}
      {status.switches.length > 0 ? <SwitchesGroup switches={status.switches} /> : null}
    </>
  )
}
