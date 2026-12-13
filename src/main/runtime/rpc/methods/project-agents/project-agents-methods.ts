// ORCA-ORIGIN: grupo `projectAgents.` carregado sob demanda (lazy-rpc-method-groups.ts).
import { PROJECT_AGENTS_HOST_METHODS } from './project-agents-host-methods'
import { PROJECT_AGENTS_PROJECT_METHODS } from './project-agents-project-methods'

export const PROJECT_AGENTS_METHODS = [
  ...PROJECT_AGENTS_PROJECT_METHODS,
  ...PROJECT_AGENTS_HOST_METHODS
]
