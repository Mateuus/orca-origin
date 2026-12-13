// Roteamento salvo em .orca/agent-routing.json e ids/caminhos que chegam ao disco.
import { describe, expect, it } from 'vitest'
import { detectProjectAgentEnvironment } from './project-agent-environment'
import { isSafeProjectRelativePath, isValidProjectAgentId } from './project-agent-ids'
import {
  defaultProjectAgentFallback,
  derivedProjectAgentRouting,
  parseProjectAgentRouting,
  serializeProjectAgentRouting
} from './project-agent-routing'

const target = { provider: 'claude', model: 'claude-opus-5-5', accountAlias: 'dev' }

describe('project agent routing', () => {
  it('ida e volta estável e campos desconhecidos preservados', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      defaultOrchestrator: 'lead',
      custom: { keep: true },
      agents: {
        lead: { role: 'orchestrator', profile: '.orca/agents/lead.md', primary: target, note: 'x' },
        api: { primary: target, fallback: { stickUntilDone: true, maxAttempts: 4 } }
      }
    })
    const parsed = parseProjectAgentRouting(raw)
    expect(parsed.errors).toEqual([])
    const text = serializeProjectAgentRouting(parsed.routing)
    expect(serializeProjectAgentRouting(parseProjectAgentRouting(text).routing)).toBe(text)
    expect(text).toContain('"note": "x"')
    expect(text).toContain('"custom": {')
    expect(text).toContain('"stickUntilDone": true')
    expect(parsed.routing.agents.api.fallback.maxAttempts).toBe(4)
    expect(parsed.routing.agents.api.profile).toBe('.orca/agents/api.md')
    expect(text.endsWith('}\n')).toBe(true)
  })

  it('sem superfície abre em Chat; ambiente ausente segue o projeto', () => {
    const { routing } = parseProjectAgentRouting(
      JSON.stringify({
        schemaVersion: 1,
        agents: { a: { primary: { provider: 'claude' } }, b: { primary: { surface: 'terminal' } } }
      })
    )
    expect(routing.agents.a.primary.surface).toBe('chat')
    expect(routing.agents.a.primary.environment).toBeNull()
    expect(routing.agents.b.primary.surface).toBe('terminal')
    expect(routing.agents.a.fallback).toEqual(defaultProjectAgentFallback())
  })

  it('erros não derrubam a leitura', () => {
    expect(parseProjectAgentRouting('{').errors[0]).toMatch(/inválido/)
    const parsed = parseProjectAgentRouting(
      JSON.stringify({
        schemaVersion: 1,
        defaultOrchestrator: 'ghost',
        agents: { a: { primary: { provider: 'gpt', environment: 'wsl:../x' } } }
      })
    )
    expect(parsed.errors).toEqual([
      'a: provedor desconhecido "gpt".',
      'a: ambiente inválido "wsl:../x".',
      'defaultOrchestrator "ghost" não existe em agents.'
    ])
    expect(parsed.routing.agents.a.primary.provider).toBe('claude')
  })

  it('sem roteamento salvo, o modelo do frontmatter é só sugestão e ninguém vira orquestrador', () => {
    expect(derivedProjectAgentRouting('lead', 'inherit').primary.model).toBeNull()
    expect(derivedProjectAgentRouting('lead', 'claude-fable-5').primary.model).toBe(
      'claude-fable-5'
    )
    expect(derivedProjectAgentRouting('lead', null).role).toBe('specialist')
  })
})

describe('project agent ids e caminhos', () => {
  it('id de agente não carrega separador, travessia nem nome reservado', () => {
    expect(isValidProjectAgentId('backend-api.v2')).toBe(true)
    for (const bad of ['../x', 'a/b', 'a\\b', '.hidden', 'con', 'COM1', 'x.', '', 'a..b']) {
      expect(isValidProjectAgentId(bad)).toBe(false)
    }
  })

  it('caminho relativo seguro recusa absoluto, drive, `..` e barra invertida', () => {
    expect(isSafeProjectRelativePath('.orca/agents/a.md')).toBe(true)
    for (const bad of ['../a.md', '.orca/../../a', '/etc/passwd', 'C:/x', 'a\\b', 'a//b', '']) {
      expect(isSafeProjectRelativePath(bad)).toBe(false)
    }
  })

  it('projeto no WSL é detectado pelo caminho UNC só em host Windows', () => {
    expect(detectProjectAgentEnvironment('\\\\wsl.localhost\\Ubuntu\\home\\u\\app', 'win32')).toBe(
      'wsl:Ubuntu'
    )
    expect(detectProjectAgentEnvironment('C:\\code\\app', 'win32')).toBe('windows')
    expect(detectProjectAgentEnvironment('/home/u/app', 'linux')).toBe('linux')
  })
})
