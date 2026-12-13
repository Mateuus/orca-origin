// ORCA-ORIGIN: os textos da conta de um bot, num lugar só (linha da raiz, tela "Conta" e fixtures).
import type { Translate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import type { BotAccountProblem } from '../../../../shared/origin/bot-accounts/bot-account-chain'
import type {
  BotAccountLinkView,
  BotAccountStatus
} from '../../../../shared/origin/bot-accounts/bot-account-status'
import { projectAgentEnvironmentLabel } from '../../../../shared/project-agents/project-agent-environment'
import type { ProjectAgentEnvironment } from '../../../../shared/project-agents/project-agent-types'

/** O valor da linha "Conta" na raiz das configurações do bot. */
export function botAccountRowValue(bot: Pick<Bot, 'account'>, t: Translate): string {
  if (!bot.account) {
    return t('bots.account.followsSelection', 'Orca’s selection')
  }
  const count = bot.account.fallback?.length ?? 0
  return count > 0
    ? t('bots.account.rowWithFallback', '{{alias}} + {{count}} fallback', {
        alias: bot.account.alias,
        count
      })
    : bot.account.alias
}

/** Por que um apelido não dá uma conta que este bot possa usar. */
export function botAccountProblemText(
  problem: BotAccountProblem,
  agent: string,
  environment: ProjectAgentEnvironment,
  t: Translate
): string {
  const where = projectAgentEnvironmentLabel(environment)
  // Mapa parcial de propósito: recusa de lugar (host sem suporte, WSL, remoto e as que o pin
  // ganhar) cai no texto genérico; o motivo exato vem do pin na mensagem do host.
  const texts: Partial<Record<BotAccountProblem, () => string>> = {
    'alias-missing': () => t('bots.account.problem.aliasMissing', 'This alias no longer exists'),
    'alias-unbound': () =>
      t('bots.account.problem.aliasUnbound', 'No {{agent}} account on {{where}}', { agent, where }),
    'account-missing': () =>
      t('bots.account.problem.accountMissing', 'Its account was removed from Accounts'),
    signed_out: () => t('bots.account.problem.signedOut', 'Signed out — sign in again in Accounts'),
    wrong_provider: () =>
      t('bots.account.problem.wrongProvider', 'Not an {{agent}} account', { agent }),
    wrong_runtime: () => t('bots.account.problem.wrongRuntime', 'Made for another environment'),
    not_found: () => t('bots.account.problem.notFound', 'Not among the managed accounts')
  }
  return (
    texts[problem]?.() ??
    t('bots.account.problem.unsupportedHost', 'Can’t be pinned where this bot runs')
  )
}

/** O detalhe de um elo da cadeia: o rótulo da conta ou por que ela não serve aqui. */
export function botAccountLinkDetail(
  link: BotAccountLinkView,
  status: BotAccountStatus,
  agent: string,
  t: Translate
): string {
  if (link.problem) {
    return botAccountProblemText(link.problem, agent, status.environment, t)
  }
  return link.accountLabel ?? link.accountId ?? ''
}
