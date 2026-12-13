// Resolve um alvo (provedor, modelo, apelido, ambiente, superfície) num plano de lançamento.
// Nunca troca silenciosamente de conta ou provedor: qualquer incompatibilidade vira problema.
import {
  projectAgentAccountPinRefusalMessage,
  type ProjectAgentAccountPinCheck
} from './project-agent-account-pin'
import { environmentRunsOnHost, projectAgentEnvironmentLabel } from './project-agent-environment'
import type {
  ProjectAgentAccount,
  ProjectAgentAlias,
  ProjectAgentEnvironment,
  ProjectAgentIssue,
  ProjectAgentTarget
} from './project-agent-types'

/** Como a conta será aplicada no lançamento. */
export type ProjectAgentAccountMode =
  /** `accountId` passado ao `agent.launch`: vale só para esta sessão. */
  | 'per-launch'
  /** A seleção global do ambiente, que coincide com a conta pedida (ou nenhuma foi pedida). */
  | 'global-selection'
  /** Sem conta gerenciada: login próprio do CLI do provedor. */
  | 'provider-default'

export type ResolvedProjectAgentTarget = Omit<ProjectAgentTarget, 'environment'> & {
  environment: ProjectAgentEnvironment
}

export type ProjectAgentLaunchPlan = {
  target: ResolvedProjectAgentTarget
  /** Conta pedida (resolvida pelo apelido); null = nenhuma conta específica. */
  accountId: string | null
  accountMode: ProjectAgentAccountMode
  /** Rótulo curto sem segredo: "trabalho · Claude · opus · WSL (Ubuntu)". */
  summary: string
}

export type ProjectAgentResolution =
  | { ok: true; plan: ProjectAgentLaunchPlan; warnings: ProjectAgentIssue[] }
  | { ok: false; issues: ProjectAgentIssue[] }

export type ProjectAgentResolveContext = {
  hostEnvironment: ProjectAgentEnvironment
  projectEnvironment: ProjectAgentEnvironment
  accounts: readonly ProjectAgentAccount[]
  aliases: Readonly<Record<string, ProjectAgentAlias>>
  /** Onde o host fixa a conta por lançamento (`accountId`), por provedor e ambiente. */
  accountPin: ProjectAgentAccountPinCheck
}

const PROVIDER_LABELS = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini' } as const

export function projectAgentAccountLabel(account: ProjectAgentAccount | null): string {
  if (!account) {
    return 'conta padrão do provedor'
  }
  return account.displayName ?? account.email
}

/** Precedência: opções explícitas > configuração do agente; trocar provedor zera modelo/esforço. */
export function withProjectAgentOverrides(
  target: ProjectAgentTarget,
  overrides: Partial<ProjectAgentTarget> | undefined
): ProjectAgentTarget {
  if (!overrides) {
    return target
  }
  // Só os campos definidos sobrepõem; `undefined` mantém o valor do agente.
  const next: ProjectAgentTarget = {
    provider: overrides.provider ?? target.provider,
    model: overrides.model === undefined ? target.model : overrides.model,
    effort: overrides.effort === undefined ? target.effort : overrides.effort,
    accountAlias:
      overrides.accountAlias === undefined ? target.accountAlias : overrides.accountAlias,
    environment: overrides.environment === undefined ? target.environment : overrides.environment,
    surface: overrides.surface ?? target.surface
  }
  if (overrides.provider && overrides.provider !== target.provider) {
    next.model = overrides.model ?? null
    next.effort = overrides.effort ?? null
  }
  return next
}

/** O accountId que um apelido aponta para este provedor e ambiente, ou null. */
export function aliasAccountId(
  aliases: Readonly<Record<string, ProjectAgentAlias>>,
  alias: string | null,
  provider: ProjectAgentTarget['provider'],
  environment: ProjectAgentEnvironment
): string | null {
  if (!alias || provider === 'gemini') {
    return null
  }
  return aliases[alias]?.bindings[provider]?.[environment] ?? null
}

export function resolveProjectAgentTarget(
  input: ProjectAgentTarget,
  ctx: ProjectAgentResolveContext
): ProjectAgentResolution {
  const issues: ProjectAgentIssue[] = []
  const warnings: ProjectAgentIssue[] = []
  const target: ResolvedProjectAgentTarget = {
    ...input,
    environment: input.environment ?? ctx.projectEnvironment
  }
  const label = PROVIDER_LABELS[target.provider]
  const envLabel = projectAgentEnvironmentLabel(target.environment)
  if (!environmentRunsOnHost(target.environment, ctx.hostEnvironment)) {
    issues.push({ code: 'unsupported', message: `${envLabel} não existe neste host.` })
  }
  if (target.environment !== ctx.projectEnvironment) {
    issues.push({
      code: 'unsupported',
      message: `O projeto roda em ${projectAgentEnvironmentLabel(ctx.projectEnvironment)}, mas o agente pede ${envLabel}.`
    })
  }
  if (target.effort && !target.model) {
    issues.push({ code: 'incomplete', message: 'Esforço exige um modelo escolhido.' })
  }
  if (target.provider === 'gemini' && target.model) {
    issues.push({
      code: 'unsupported',
      message: 'O Orca não aplica modelo ao Gemini no lançamento.'
    })
  }
  const envAccounts = ctx.accounts.filter(
    (account) => account.provider === target.provider && account.environment === target.environment
  )
  const selected = envAccounts.find((account) => account.selected) ?? null
  let account: ProjectAgentAccount | null = null
  let accountMode: ProjectAgentAccountMode = 'provider-default'
  if (target.provider === 'gemini') {
    if (target.accountAlias) {
      issues.push({
        code: 'unsupported',
        message: 'O Orca não gerencia contas do Gemini: a sessão usa o login do próprio Gemini CLI.'
      })
    }
  } else if (!target.accountAlias) {
    account = selected
    accountMode = selected ? 'global-selection' : 'provider-default'
    warnings.push({
      code: 'incomplete',
      message: selected
        ? `Sem conta definida: usará a seleção atual (${projectAgentAccountLabel(selected)}).`
        : 'Sem conta definida: usará o login padrão do provedor.'
    })
  } else {
    const accountId = aliasAccountId(
      ctx.aliases,
      target.accountAlias,
      target.provider,
      target.environment
    )
    account = accountId
      ? (envAccounts.find((candidate) => candidate.id === accountId) ?? null)
      : null
    if (!ctx.aliases[target.accountAlias]) {
      issues.push({
        code: 'alias-unbound',
        message: `O apelido "${target.accountAlias}" não existe neste host.`
      })
    } else if (!accountId) {
      issues.push({
        code: 'alias-unbound',
        message: `O apelido "${target.accountAlias}" não tem conta de ${label} vinculada em ${envLabel}.`
      })
    } else if (!account) {
      issues.push({
        code: 'account-not-found',
        message: `A conta vinculada a "${target.accountAlias}" não está mais cadastrada para ${label} em ${envLabel}.`
      })
    } else {
      const pinRefusal = ctx.accountPin(target.provider, target.environment)
      if (pinRefusal === null) {
        accountMode = 'per-launch'
      } else if (account.selected) {
        accountMode = 'global-selection'
      } else {
        // Nunca cai na conta global quando uma conta específica foi pedida.
        issues.push({
          code: 'account-per-launch-unavailable',
          message: `${projectAgentAccountPinRefusalMessage(pinRefusal, target.environment)} "${target.accountAlias}" aponta para ${projectAgentAccountLabel(account)}, que não é a conta selecionada em ${envLabel}.`
        })
      }
    }
  }
  if (issues.length > 0) {
    return { ok: false, issues }
  }
  const model = target.model ? ` · ${target.model}` : ''
  return {
    ok: true,
    warnings,
    plan: {
      target,
      // Só a conta pedida por apelido viaja no lançamento; sem apelido vale a seleção do host.
      accountId: target.accountAlias ? (account?.id ?? null) : null,
      accountMode,
      summary: `${projectAgentAccountLabel(account)} · ${label}${model} · ${envLabel}`
    }
  }
}
