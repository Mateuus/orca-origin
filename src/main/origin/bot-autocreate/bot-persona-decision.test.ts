import { describe, expect, it } from 'vitest'
import {
  decidePersona,
  freePersonaBotName,
  type PersonaDecisionInput
} from './bot-persona-decision'

const PATH = '/home/mateuus/rdm/.orca/bot/orchestrator/PERSONA.md'
const UNC = '\\\\wsl.localhost\\Ubuntu\\home\\mateuus\\rdm\\.orca\\bot\\orchestrator\\PERSONA.md'

function input(overrides: Partial<PersonaDecisionInput> = {}): PersonaDecisionInput {
  return {
    key: 'key-orchestrator',
    citedAs: [PATH, UNC],
    wantedName: 'RDM-orchestrator',
    handled: {},
    bots: [],
    soulOf: () => null,
    ...overrides
  }
}

describe('decidePersona', () => {
  it('cria quando ninguém tratou nem cita a persona', () => {
    expect(decidePersona(input())).toEqual({ kind: 'create', name: 'RDM-orchestrator' })
  })

  it('liga a um bot existente cujo SOUL.md cita o caminho, em vez de duplicar', () => {
    const decision = decidePersona(
      input({
        bots: [
          { id: 'other', name: 'Outro' },
          { id: 'orq', name: 'RDM-Orquestrador' }
        ],
        soulOf: (id) =>
          id === 'orq'
            ? `# RDM-Orquestrador\n\nCoordinator. Before any work, read and follow ${PATH}.`
            : 'nada'
      })
    )
    expect(decision).toEqual({ kind: 'link', botId: 'orq' })
  })

  it('não liga um bot que já pertence a outra persona', () => {
    const decision = decidePersona(
      input({
        handled: { 'key-core': 'orq' },
        bots: [{ id: 'orq', name: 'RDM-Orquestrador' }],
        soulOf: () => `read ${PATH}`
      })
    )
    expect(decision.kind).toBe('create')
  })

  it('ignora persona já tratada cujo bot existe', () => {
    expect(
      decidePersona(
        input({ handled: { 'key-orchestrator': 'b1' }, bots: [{ id: 'b1', name: 'X' }] })
      )
    ).toEqual({ kind: 'known', botId: 'b1' })
  })

  it('não recria bot que o dono apagou, mesmo com outro bot citando o caminho', () => {
    expect(
      decidePersona(
        input({
          handled: { 'key-orchestrator': 'gone' },
          bots: [{ id: 'b2', name: 'Y' }],
          soulOf: () => PATH
        })
      )
    ).toEqual({ kind: 'deleted', botId: 'gone' })
  })

  it('resolve conflito de nome com sufixo, contando bots e criações da mesma passada', () => {
    expect(
      decidePersona(
        input({
          bots: [{ id: 'b1', name: 'rdm-ORCHESTRATOR' }],
          takenNames: ['RDM-orchestrator-2']
        })
      )
    ).toEqual({ kind: 'create', name: 'RDM-orchestrator-3' })
  })
})

describe('freePersonaBotName', () => {
  it('respeita o limite de 64 caracteres ao pôr o sufixo', () => {
    const wanted = 'n'.repeat(64)
    const name = freePersonaBotName(wanted, [wanted])
    expect(name).toBe(`${'n'.repeat(62)}-2`)
  })
})
