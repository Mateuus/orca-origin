import { AGENT_LAUNCH_ACCOUNT_INVALID_CODE } from './account-pin/agent-account-pin'

// Códigos de erro estruturados do fork que o RPC repassa ao cliente com o `data` intacto:
// - conta fixada recusada: o motivo vai em `data.reason`;
// - conflito de hash dos agentes de projeto: a UI recarrega em vez de mostrar um erro genérico.
export const ORIGIN_STRUCTURED_CODES: readonly string[] = [
  AGENT_LAUNCH_ACCOUNT_INVALID_CODE,
  'project_agent_conflict'
]
