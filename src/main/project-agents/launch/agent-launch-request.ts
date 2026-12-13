// Adaptador ÚNICO que monta os parâmetros do `agent.launch` para um agente de projeto. Toda a
// montagem fica aqui para que a conta por lançamento seja ligada num ponto só.
//
// ORCA-ORIGIN: accountId depende de feat/account. Esta base (v1.4.308) não tem `accountId` no
// `agent.launch`. Na integração com feat/account: (1) troque AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED
// para true (ou leia a capacidade do host) e (2) descomente a linha marcada em
// buildProjectAgentLaunchRequest. Até lá, um agente que pede uma conta diferente da selecionada
// no ambiente é RECUSADO pelo resolvedor (nunca cai em silêncio na conta global) e nada aqui
// troca a seleção global.
//
// Regra do orquestrador (decisão do dono): modelo e esforço do agente são só a SEMENTE do seletor
// do chat. Eles vão em `sessionOptions`, que o host transforma em semente do chat
// (structuredLaunchModelSeedOptions em agent-launch-surfaces.ts); depois disso, o seletor do
// chat aberto manda. Por isso nada aqui põe `--model`/`--effort` em `agentArgs`: num terminal o
// próprio host converte `sessionOptions` em flags, e num chat elas nunca viram argumento fixo.
import type { AgentLaunchParams } from '../../../shared/rpc-contract/agent-launch/agent-launch-params'
import type { ProjectAgentLaunchPlan } from '../../../shared/project-agents/project-agent-resolver'
import type { ProjectAgentIssue } from '../../../shared/project-agents/project-agent-types'

/** O `agent.launch` deste host aceita `accountId`? (feat/account) */
export const AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED = false

export type ProjectAgentLaunchRequestInput = {
  plan: ProjectAgentLaunchPlan
  /** Seletor do worktree (`id:...` ou `identity:...`). */
  worktreeSelector: string
  brief: string
  promptDelivery: 'submit' | 'draft'
}

export type ProjectAgentLaunchRequest =
  | { ok: true; params: AgentLaunchParams }
  | { ok: false; issue: ProjectAgentIssue }

/** `sessionOptions` com modelo/esforço: semente no chat, flags no terminal (pelo host). */
function sessionOptionsFor(plan: ProjectAgentLaunchPlan): Record<string, string> | undefined {
  const { model, effort } = plan.target
  if (!model) {
    return undefined
  }
  return effort ? { model, effort } : { model }
}

export function buildProjectAgentLaunchRequest(
  input: ProjectAgentLaunchRequestInput
): ProjectAgentLaunchRequest {
  const { plan } = input
  if (plan.accountMode === 'per-launch' && !AGENT_LAUNCH_ACCOUNT_ID_SUPPORTED) {
    return {
      ok: false,
      issue: {
        code: 'account-per-launch-unavailable',
        message: 'Este Orca ainda não aplica conta por sessão no agent.launch.'
      }
    }
  }
  const sessionOptions = sessionOptionsFor(plan)
  const params: AgentLaunchParams = {
    agent: plan.target.provider,
    target: { kind: 'existing', worktree: input.worktreeSelector },
    surface: plan.target.surface,
    prompt: { text: input.brief, delivery: input.promptDelivery },
    ...(sessionOptions ? { sessionOptions } : {}),
    presentation: 'focused',
    launchSource: 'project-agents'
    // ORCA-ORIGIN: accountId depende de feat/account — ligar na integração:
    // ...(plan.accountMode === 'per-launch' && plan.accountId ? { accountId: plan.accountId } : {}),
  }
  return { ok: true, params }
}

/** Seletor do worktree a partir do id que a UI tem (mesma regra de pluginWorkspaceSelector). */
export function projectAgentWorktreeSelector(worktree: string): string {
  return worktree.startsWith('identity:') ? worktree : `id:${worktree}`
}
