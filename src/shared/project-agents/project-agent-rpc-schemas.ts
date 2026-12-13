// Parâmetros dos métodos `projectAgents.*` do runtime. Validados no host do projeto, que é quem
// lê e escreve os arquivos e conhece as contas.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { isProjectAgentEnvironment } from './project-agent-environment'
import { isValidProjectAgentAliasName, isValidProjectAgentId } from './project-agent-ids'
import type { ProjectAgentEnvironment } from './project-agent-types'

export const PROJECT_AGENTS_METHODS = {
  snapshot: 'projectAgents.snapshot',
  readProfile: 'projectAgents.readProfile',
  saveProfile: 'projectAgents.saveProfile',
  createProfile: 'projectAgents.createProfile',
  deleteProfile: 'projectAgents.deleteProfile',
  setOrchestrator: 'projectAgents.setOrchestrator',
  setProjectState: 'projectAgents.setProjectState',
  aliases: 'projectAgents.aliases',
  aliasCreate: 'projectAgents.aliasCreate',
  aliasDelete: 'projectAgents.aliasDelete',
  aliasBind: 'projectAgents.aliasBind',
  aliasUnbind: 'projectAgents.aliasUnbind',
  launchPreview: 'projectAgents.launchPreview',
  launch: 'projectAgents.launch',
  sessions: 'projectAgents.sessions',
  fallbackAction: 'projectAgents.fallbackAction',
  instructionsPlan: 'projectAgents.instructionsPlan',
  instructionsApply: 'projectAgents.instructionsApply',
  subscribe: 'projectAgents.subscribe'
} as const

const Repo = lazyZodSchema(() => z.string().min(1, 'Missing repo id'))
const AgentId = lazyZodSchema(() =>
  z.string().refine(isValidProjectAgentId, 'Invalid project agent id')
)
const AliasName = lazyZodSchema(() =>
  z.string().refine(isValidProjectAgentAliasName, 'Invalid account alias')
)
const Environment = lazyZodSchema(() =>
  z.custom<ProjectAgentEnvironment>(isProjectAgentEnvironment, 'Invalid environment')
)
const Provider = lazyZodSchema(() => z.enum(['claude', 'codex', 'gemini']))
const AccountProvider = lazyZodSchema(() => z.enum(['claude', 'codex']))
const Surface = lazyZodSchema(() => z.enum(['chat', 'terminal']))
const Hash = lazyZodSchema(() => z.string().nullable())
const ShortText = lazyZodSchema(() => z.string().max(400))
const Body = lazyZodSchema(() => z.string().max(1024 * 1024))

const Target = lazyZodSchema(() =>
  z.object({
    provider: Provider,
    model: z.string().max(200).nullable(),
    effort: z.string().max(64).nullable(),
    accountAlias: AliasName.nullable(),
    environment: Environment.nullable(),
    surface: Surface
  })
)

const Routing = lazyZodSchema(() =>
  z.object({
    displayName: ShortText.nullable(),
    profile: z.string().max(400),
    role: z.enum(['orchestrator', 'specialist']),
    primary: Target,
    fallback: z.object({
      enabled: z.boolean(),
      allowAccountChange: z.boolean(),
      allowModelChange: z.boolean(),
      allowProviderChange: z.boolean(),
      maxAttempts: z.number().int().min(1).max(10),
      whenLimited: z.enum(['wait', 'next']),
      alternatives: z.array(Target).max(10),
      extra: z.record(z.string(), z.unknown()).optional()
    }),
    extra: z.record(z.string(), z.unknown()).optional()
  })
)

export const ProjectAgentsRepoParams = lazyZodSchema(() => z.object({ repo: Repo }))

export const ProjectAgentsAgentParams = lazyZodSchema(() =>
  z.object({ repo: Repo, agentId: AgentId })
)

export const ProjectAgentsSaveParams = lazyZodSchema(() =>
  z.object({
    repo: Repo,
    agentId: AgentId,
    profile: z
      .object({
        name: ShortText.optional(),
        description: z.string().max(4000).optional(),
        body: Body.optional(),
        expectedHash: z.string()
      })
      .optional(),
    routing: z.object({ entry: Routing, expectedHash: Hash }).optional()
  })
)

export const ProjectAgentsCreateParams = lazyZodSchema(() =>
  z.object({
    repo: Repo,
    agentId: AgentId,
    name: ShortText.optional(),
    description: z.string().max(4000).optional(),
    body: Body.optional(),
    routing: Routing.optional(),
    expectedRoutingHash: Hash.optional()
  })
)

export const ProjectAgentsDeleteParams = lazyZodSchema(() =>
  z.object({ repo: Repo, agentId: AgentId, profileHash: Hash, routingHash: Hash })
)

export const ProjectAgentsSetOrchestratorParams = lazyZodSchema(() =>
  z.object({ repo: Repo, agentId: AgentId.nullable(), expectedRoutingHash: Hash.optional() })
)

export const ProjectAgentsSetProjectStateParams = lazyZodSchema(() =>
  z.object({
    repo: Repo,
    defaultEnvironment: Environment.nullable().optional(),
    autoFallback: z.boolean().optional()
  })
)

export const ProjectAgentsAliasParams = lazyZodSchema(() => z.object({ name: AliasName }))

export const ProjectAgentsAliasBindParams = lazyZodSchema(() =>
  z.object({
    name: AliasName,
    provider: AccountProvider,
    environment: Environment,
    accountId: z.string().min(1).max(200)
  })
)

export const ProjectAgentsAliasUnbindParams = lazyZodSchema(() =>
  z.object({ name: AliasName, provider: AccountProvider, environment: Environment })
)

export const ProjectAgentsLaunchParams = lazyZodSchema(() =>
  z.object({
    repo: Repo,
    agentId: AgentId,
    /** Worktree do projeto onde o agente abre: id do worktree ou seletor `identity:`. */
    worktree: z.string().min(1).max(4096),
    surface: Surface.optional(),
    task: z
      .string()
      .max(64 * 1024)
      .optional(),
    overrides: Target.partial().optional(),
    promptDelivery: z.enum(['submit', 'draft']).optional()
  })
)

export const ProjectAgentsLaunchPreviewParams = lazyZodSchema(() =>
  ProjectAgentsLaunchParams.omit({ worktree: true, promptDelivery: true })
)

export const ProjectAgentsFallbackActionParams = lazyZodSchema(() =>
  z.object({ recordId: z.string().min(1).max(128), action: z.enum(['retry', 'dismiss']) })
)

export const ProjectAgentsInstructionsPlanParams = lazyZodSchema(() =>
  z.object({ repo: Repo, createMissingFiles: z.boolean() })
)

export const ProjectAgentsInstructionsApplyParams = lazyZodSchema(() =>
  z.object({
    repo: Repo,
    createMissingFiles: z.boolean(),
    expected: z.array(z.object({ path: z.string().max(400), hash: Hash })).max(16)
  })
)

export const ProjectAgentsSubscribeParams = lazyZodSchema(() =>
  z.object({ repo: Repo.optional() }).optional()
)
