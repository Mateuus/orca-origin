import React from 'react'
import { Pin } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectAgentProvider } from '../../../../../shared/project-agents/project-agent-types'
import { projectAgentProviderLabel } from '../model/project-agent-labels'

/**
 * Selo da conta fixada numa sessão (chat ou terminal) lançada com conta própria.
 *
 * Recebe tudo por props e ainda não está ligado a nenhuma tela. Pontos de integração previstos:
 * - chat: em `native-chat/session/options/controls/NativeChatSessionOptionPickers.tsx`, dentro da
 *   `div` que envolve `SessionOptionPopover`, antes do seletor de modelo;
 * - terminal: no rótulo da aba, em `tab-bar/model/TabBarItemRow.tsx`.
 * ORCA-ORIGIN: ligar ao pinnedAccountId de feat/account
 */
export function PinnedAccountBadge({
  accountId,
  label,
  provider
}: {
  /** Id da conta gerenciada; vai só para o atributo de dados, nunca é mostrado. */
  accountId: string
  /** Nome que o usuário reconhece (apelido no Orca ou e-mail); nunca credencial. */
  label: string
  provider?: ProjectAgentProvider
}): React.JSX.Element {
  const t = useTranslate()
  const tooltip = provider
    ? t(
        'projectAgents.pinned.tooltipProvider',
        '{{provider}} account pinned to this session: {{label}}',
        {
          provider: projectAgentProviderLabel(provider),
          label
        }
      )
    : t('projectAgents.pinned.tooltip', 'Account pinned to this session: {{label}}', { label })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="accountRuntimeTag"
          tabIndex={0}
          data-pinned-account-id={accountId}
          aria-label={tooltip}
          className="max-w-48"
        >
          <Pin className="size-2.5 shrink-0" aria-hidden />
          <span className="truncate">{label}</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tooltip}</TooltipContent>
    </Tooltip>
  )
}
