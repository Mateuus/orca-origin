import { describe, expect, it } from 'vitest'
import {
  composeProjectAgentBlock,
  hasProjectAgentBlock,
  PROJECT_AGENT_BLOCK_BEGIN,
  PROJECT_AGENT_BLOCK_END,
  upsertProjectAgentBlock
} from './project-agent-managed-block'
import { emptyProjectAgentRouting } from './project-agent-routing'

const block = composeProjectAgentBlock(emptyProjectAgentRouting())

describe('project agent managed block', () => {
  it('acrescenta o bloco sem tocar no texto do usuário', () => {
    const user = '# Projeto\n\nRegras minhas.\n'
    const next = upsertProjectAgentBlock(user, block)
    expect(next.startsWith(user)).toBe(true)
    // Uma linha em branco separa o texto do usuário do bloco.
    expect(next).toBe(`${user}\n${block}\n`)
    expect(hasProjectAgentBlock(next)).toBe(true)
  })

  it('é idempotente', () => {
    const once = upsertProjectAgentBlock('# Projeto\nsem quebra final', block)
    expect(upsertProjectAgentBlock(once, block)).toBe(once)
  })

  it('reescreve só o trecho entre os marcadores', () => {
    const before = 'antes\r\n'
    const after = '\r\ndepois com bytes próprios  \r\n'
    const old = `${before}${PROJECT_AGENT_BLOCK_BEGIN}\r\nvelho\r\n${PROJECT_AGENT_BLOCK_END}${after}`
    const next = upsertProjectAgentBlock(old, block)
    expect(next).toBe(`${before}${block.split('\n').join('\r\n')}${after}`)
  })

  it('arquivo novo recebe só o bloco', () => {
    expect(upsertProjectAgentBlock(null, block)).toBe(`${block}\n`)
  })

  it('o bloco cita o orquestrador quando definido', () => {
    const routing = emptyProjectAgentRouting()
    routing.defaultOrchestrator = 'lead'
    expect(composeProjectAgentBlock(routing)).toContain('`lead` (perfil `.orca/agents/lead.md`)')
  })
})
