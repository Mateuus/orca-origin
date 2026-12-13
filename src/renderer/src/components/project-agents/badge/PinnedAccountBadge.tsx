import React from 'react'
import { Pin, PinOff } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ProjectAgentProvider } from '../../../../../shared/project-agents/project-agent-types'
import { projectAgentProviderLabel } from '../model/project-agent-labels'

function pinnedTooltip(
  t: Translate,
  label: string | null,
  provider: ProjectAgentProvider | undefined
): string {
  if (label === null) {
    return t(
      'projectAgents.pinned.unavailableTooltip',
      'This session’s pinned account is no longer managed. It never switches to the selected account.'
    )
  }
  return provider
    ? t(
        'projectAgents.pinned.tooltipProvider',
        '{{provider}} account pinned to this session: {{label}}',
        {
          provider: projectAgentProviderLabel(provider),
          label
        }
      )
    : t('projectAgents.pinned.tooltip', 'Account pinned to this session: {{label}}', { label })
}

/**
 * Selo da conta fixada numa sessão (chat ou terminal) lançada com conta própria.
 *
 * ORCA-ORIGIN: ligado ao `pinnedAccountId` de feat/account pelos selos de
 * `ChatPinnedAccountBadge` (composer do chat, antes do seletor de modelo) e
 * `TerminalTabPinnedAccountBadge` (rótulo da aba de terminal).
 */
export function PinnedAccountBadge({
  accountId,
  label,
  provider,
  placement = 'toolbar'
}: {
  /** Id da conta gerenciada; vai só para o atributo de dados, nunca é mostrado. */
  accountId: string
  /** Nome que o usuário reconhece (apelido no Orca ou e-mail); nunca credencial.
   *  null = a conta saiu das contas gerenciadas (indisponível). */
  label: string | null
  provider?: ProjectAgentProvider
  /** `tab`: dentro do rótulo da aba, que já é focável e tem o cartão de hover; sem dica própria. */
  placement?: 'toolbar' | 'tab'
}): React.JSX.Element {
  const t = useTranslate()
  const tooltip = pinnedTooltip(t, label, provider)
  const Icon = label === null ? PinOff : Pin
  const text = label ?? t('projectAgents.pinned.unavailable', 'Account unavailable')
  const badge = (
    <Badge
      variant="accountRuntimeTag"
      tabIndex={placement === 'tab' ? undefined : 0}
      data-pinned-account-id={accountId}
      data-pinned-account-unavailable={label === null ? '' : undefined}
      // Na aba o selo não é focável: o texto visível já entra no nome dela.
      aria-label={placement === 'tab' ? undefined : tooltip}
      className={cn('max-w-48', placement === 'tab' && 'mr-1 max-w-24')}
    >
      <Icon className="size-2.5 shrink-0" aria-hidden />
      <span className="truncate">{text}</span>
    </Badge>
  )
  if (placement === 'tab') {
    return badge
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent side="bottom">{tooltip}</TooltipContent>
    </Tooltip>
  )
}
