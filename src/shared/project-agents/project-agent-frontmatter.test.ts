// Porte de origin-agents/src/lib/frontmatter.test.ts: o perfil do usuário fica byte a byte.
import { describe, expect, it } from 'vitest'
import {
  parseProjectAgentProfile,
  projectAgentFrontmatterValue,
  replaceProjectAgentBody,
  updateProjectAgentFrontmatter
} from './project-agent-frontmatter'

const SAMPLE = [
  '---',
  'name: backend',
  'description: "Especialista: API, filas e banco"',
  'model: opus',
  'color: green',
  'disallowedTools: mcp__editor',
  'skills:',
  '  - api-design',
  '  - testing',
  'custom_flag: true # comentário mantido',
  '---',
  '',
  '# Backend',
  '',
  'Instruções do papel.',
  ''
].join('\n')

describe('project agent frontmatter', () => {
  it('lê escalares, listas e corpo', () => {
    const profile = parseProjectAgentProfile(SAMPLE)
    expect(profile.hasFrontmatter).toBe(true)
    expect(projectAgentFrontmatterValue(profile, 'name')).toBe('backend')
    expect(projectAgentFrontmatterValue(profile, 'description')).toBe(
      'Especialista: API, filas e banco'
    )
    expect(projectAgentFrontmatterValue(profile, 'skills')).toBeNull()
    expect(projectAgentFrontmatterValue(profile, 'custom_flag')).toBe('true')
    expect(profile.body).toBe('\n# Backend\n\nInstruções do papel.\n')
  })

  it('editar uma chave preserva o resto byte a byte', () => {
    expect(updateProjectAgentFrontmatter(SAMPLE, { description: 'Nova descrição' })).toBe(
      SAMPLE.replace(
        'description: "Especialista: API, filas e banco"',
        'description: Nova descrição'
      )
    )
  })

  it('sem mudança efetiva devolve o mesmo texto', () => {
    expect(updateProjectAgentFrontmatter(SAMPLE, { name: 'backend', model: undefined })).toBe(
      SAMPLE
    )
  })

  it('chave ausente entra no fim do frontmatter', () => {
    const next = updateProjectAgentFrontmatter(SAMPLE, { displayName: 'Backend' })
    expect(next).toContain('custom_flag: true # comentário mantido\ndisplayName: Backend\n---\n')
    expect(next.endsWith('Instruções do papel.\n')).toBe(true)
  })

  it('trocar uma chave de lista substitui o bloco e mantém as vizinhas', () => {
    expect(updateProjectAgentFrontmatter(SAMPLE, { skills: 'none' })).toContain(
      'color: green\ndisallowedTools: mcp__editor\nskills: none\ncustom_flag'
    )
  })

  it('respeita CRLF e BOM', () => {
    const crlf = `﻿${SAMPLE.replace(/\n/g, '\r\n')}`
    const next = updateProjectAgentFrontmatter(crlf, { name: 'api' })
    expect(next.startsWith('﻿---\r\nname: api\r\n')).toBe(true)
    expect(next).toBe(crlf.replace('name: backend', 'name: api'))
    expect(parseProjectAgentProfile(next).body).toBe(
      '\r\n# Backend\r\n\r\nInstruções do papel.\r\n'
    )
  })

  it('valores especiais são citados e lidos de volta', () => {
    const next = updateProjectAgentFrontmatter(SAMPLE, { description: 'a: b # c' })
    expect(projectAgentFrontmatterValue(parseProjectAgentProfile(next), 'description')).toBe(
      'a: b # c'
    )
  })

  it('perfil sem frontmatter ganha um e mantém o corpo', () => {
    expect(updateProjectAgentFrontmatter('Só instruções\n', { name: 'x' })).toBe(
      '---\nname: x\n---\nSó instruções\n'
    )
  })

  it('replaceProjectAgentBody troca só as instruções', () => {
    const next = replaceProjectAgentBody(SAMPLE, '\nNovo corpo\n')
    expect(next).toBe(`${SAMPLE.slice(0, SAMPLE.indexOf('---\n\n#') + 4)}\nNovo corpo\n`)
  })
})
