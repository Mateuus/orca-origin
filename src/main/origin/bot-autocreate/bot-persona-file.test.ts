import { describe, expect, it } from 'vitest'
import {
  parsePersonaFrontmatter,
  personaAgentPath,
  personaAgentSetup,
  personaBotName,
  personaSoulPurpose
} from './bot-persona-file'

const BILLING = [
  '---',
  'name: billing',
  'description: Bot "Cobrança e fiscal" do Orca — dono da área (Asaas, NFS-e). Sessão principal que coordena. Não escreve código.',
  '---',
  '',
  '# Cobrança e fiscal',
  'agent: codex',
  ''
].join('\r\n')

describe('parsePersonaFrontmatter', () => {
  it('lê só o frontmatter, com CRLF, e ignora linhas do corpo', () => {
    const fields = parsePersonaFrontmatter(`\uFEFF${BILLING}`)
    expect(fields).toEqual({
      name: 'billing',
      description:
        'Bot "Cobrança e fiscal" do Orca — dono da área (Asaas, NFS-e). Sessão principal que coordena. Não escreve código.'
    })
  })

  it('aceita aspas, blocos dobrados e comentários', () => {
    const fields = parsePersonaFrontmatter(
      [
        '---',
        "bot-name: 'RDM-Orquestrador'",
        'agent: "claude"',
        'model: claude-opus-5-5 # o padrão',
        'description: >',
        '  Coordena os bots',
        '  do RDM.',
        '---'
      ].join('\n')
    )
    expect(fields).toEqual({
      'bot-name': 'RDM-Orquestrador',
      agent: 'claude',
      model: 'claude-opus-5-5',
      description: 'Coordena os bots do RDM.'
    })
  })

  it('sem frontmatter fechado não há campos', () => {
    expect(parsePersonaFrontmatter('# Só título\nname: x')).toEqual({})
    expect(parsePersonaFrontmatter('---\nname: x\n')).toEqual({})
  })
})

describe('personaBotName', () => {
  it('usa bot-name quando existe', () => {
    expect(
      personaBotName({ 'bot-name': ' RDM Cobrança ' }, 'billing', 'RDM Rastreamento', null)
    ).toBe('RDM Cobrança')
  })

  it('senão, a primeira palavra do projeto, depois a do repositório, mais a pasta', () => {
    expect(personaBotName({}, 'billing', 'RDM Rastreamento', 'rdm')).toBe('RDM-billing')
    expect(personaBotName({}, 'core', null, 'my-repo')).toBe('my-core')
    expect(personaBotName({}, 'core', '—', null)).toBe('core')
  })

  it('bot-name com caractere de controle não vale', () => {
    expect(personaBotName({ 'bot-name': 'a\u0007b' }, 'infra', 'RDM', null)).toBe('RDM-infra')
  })
})

describe('personaAgentPath', () => {
  it('converte o UNC do WSL no caminho que o agente vê', () => {
    expect(
      personaAgentPath(
        '\\\\wsl.localhost\\Ubuntu\\home\\mateuus\\rdm\\.orca\\bot\\billing\\PERSONA.md'
      )
    ).toBe('/home/mateuus/rdm/.orca/bot/billing/PERSONA.md')
    expect(personaAgentPath('//wsl$/Ubuntu/home/m/r/.orca/bot/x/PERSONA.md')).toBe(
      '/home/m/r/.orca/bot/x/PERSONA.md'
    )
  })

  it('mantém caminhos locais', () => {
    expect(personaAgentPath('/home/m/r/.orca/bot/x/PERSONA.md')).toBe(
      '/home/m/r/.orca/bot/x/PERSONA.md'
    )
    expect(personaAgentPath('C:\\repo\\.orca\\bot\\x\\PERSONA.md')).toBe(
      'C:\\repo\\.orca\\bot\\x\\PERSONA.md'
    )
  })
})

describe('personaSoulPurpose', () => {
  const path = '/home/m/rdm/.orca/bot/billing/PERSONA.md'

  it('primeira frase da description mais o ponteiro para a persona', () => {
    expect(personaSoulPurpose('Cobra os clientes. Não escreve código.', path)).toEqual({
      purpose: `Cobra os clientes. Before any work, read and follow ${path}.`,
      full: `Cobra os clientes. Before any work, read and follow ${path}.`,
      fits: true
    })
  })

  it('corta a frase para caber no limite do seed, mantendo o ponteiro inteiro', () => {
    const { purpose, fits } = personaSoulPurpose(`${'a'.repeat(1500)}.`, path)
    expect(fits).toBe(true)
    expect(purpose.length).toBeLessThanOrEqual(1000)
    expect(purpose.endsWith(`Before any work, read and follow ${path}.`)).toBe(true)
  })

  it('sem caber nem o ponteiro, pede para escrever o SOUL.md depois', () => {
    const long = `/${'x'.repeat(1100)}/PERSONA.md`
    const soul = personaSoulPurpose('Faz algo.', long)
    expect(soul.fits).toBe(false)
    expect(soul.purpose.length).toBeLessThanOrEqual(1000)
    expect(soul.full).toBe(`Before any work, read and follow ${long}.`)
  })
})

describe('personaAgentSetup', () => {
  it('mantém o que vale e ignora o resto', () => {
    expect(personaAgentSetup('claude', 'claude-opus-5-5', 'high')).toEqual({
      agent: 'claude',
      launch: { model: 'claude-opus-5-5', options: { effort: 'high' } },
      ignored: []
    })
    const bad = personaAgentSetup('skynet', undefined, 'banana')
    expect(bad.agent).toBeUndefined()
    expect(bad.launch).toBeUndefined()
    expect(bad.ignored).toEqual(['agent: skynet', 'effort: banana'])
  })
})
