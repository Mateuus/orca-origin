// Guia de configuração ("Primeiros passos"): o que falta para o projeto usar agentes de projeto.
// Só leitura: cada passo diz se está feito e por quê, e a UI decide como mostrar.
import type {
  ProjectAgentGuide,
  ProjectAgentInstructionFile,
  ProjectAgentView
} from './project-agent-api-types'
import { projectAgentEnvironmentLabel } from './project-agent-environment'
import type { ProjectAgentAccount, ProjectAgentEnvironment } from './project-agent-types'

export type ProjectAgentGuideInput = {
  projectEnvironment: ProjectAgentEnvironment
  accounts: readonly ProjectAgentAccount[]
  agents: readonly ProjectAgentView[]
  defaultOrchestrator: string | null
  instructionFiles: readonly ProjectAgentInstructionFile[]
}

export function computeProjectAgentGuide(input: ProjectAgentGuideInput): ProjectAgentGuide {
  const env = projectAgentEnvironmentLabel(input.projectEnvironment)
  const envAccounts = input.accounts.filter(
    (account) => account.environment === input.projectEnvironment && !account.signedOut
  )
  const readable = input.agents.filter((agent) => agent.profile.exists && !agent.profile.error)
  const unbound = input.agents.filter((agent) =>
    agent.issues.some(
      (issue) => issue.code === 'alias-unbound' || issue.code === 'account-not-found'
    )
  )
  const existing = input.instructionFiles.filter((file) => file.exists)
  const managed = existing.filter((file) => file.hasManagedBlock)
  const steps: ProjectAgentGuide['steps'] = [
    {
      id: 'accounts',
      done: envAccounts.length > 0,
      detail:
        envAccounts.length > 0
          ? `${envAccounts.length} conta(s) gerenciada(s) em ${env}.`
          : `Nenhuma conta gerenciada em ${env}: os agentes usam o login padrão do provedor.`
    },
    {
      id: 'agents',
      done: readable.length > 0,
      detail:
        readable.length > 0
          ? `${readable.length} perfil(is) em .orca/agents/.`
          : 'Nenhum perfil em .orca/agents/. Crie o primeiro agente.'
    },
    {
      id: 'orchestrator',
      done: input.defaultOrchestrator !== null,
      detail: input.defaultOrchestrator
        ? `Orquestrador padrão: ${input.defaultOrchestrator}.`
        : 'Nenhum orquestrador padrão definido.'
    },
    {
      id: 'aliases',
      done: unbound.length === 0,
      detail:
        unbound.length === 0
          ? 'Todos os apelidos usados têm conta vinculada neste ambiente.'
          : `Apelido sem conta em ${env}: ${unbound.map((agent) => agent.id).join(', ')}.`
    },
    {
      id: 'instructions',
      done: managed.length > 0 && managed.length === existing.length,
      detail:
        managed.length > 0
          ? `Bloco gerenciado presente em ${managed.map((file) => file.path).join(', ')}.`
          : 'As instruções do projeto ainda não citam os agentes (bloco gerenciado ausente).'
    }
  ]
  return { complete: steps.every((step) => step.done), steps }
}
