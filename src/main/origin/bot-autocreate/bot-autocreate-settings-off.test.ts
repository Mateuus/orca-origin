import { describe, expect, it, vi } from 'vitest'
import {
  BOT_AGENT_CREATE_METHOD,
  BOT_PERSONA_DISCOVER_METHOD
} from '../../../shared/origin/bot-autocreate/bot-autocreate-contract'
import { BOT_AUTOCREATE_METHODS } from './bot-autocreate-methods'
import { botPersonaDiscoveryWanted } from './bot-persona-discovery-schedule'
import type { AutocreateRuntime } from './bot-autocreate-runtime'

type Handler = (params: unknown, context: unknown) => Promise<unknown>

function fakeRuntime(settings: Record<string, unknown>) {
  const create = vi.fn()
  return {
    create,
    runtime: {
      bots: { enabled: () => true, assertEnabled: () => {}, list: () => [], create },
      requireStore: () => ({ getSettings: () => settings, getRepos: () => [] }),
      notifyMcpServersChanged: () => {}
    }
  }
}

function asRuntime(runtime: ReturnType<typeof fakeRuntime>['runtime']): AutocreateRuntime {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: o dublê só traz o que a checagem das opções lê (bots e getSettings).
  return runtime as unknown as AutocreateRuntime
}

function handlerOf(name: string) {
  const method = BOT_AUTOCREATE_METHODS.find((entry) => entry.name === name)
  if (!method) {
    throw new Error(name)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: o teste chama o handler com um contexto mínimo; o schema dos parâmetros é exercitado à parte.
  return method.handler as Handler
}

describe('opções desligadas', () => {
  it('"Agentes podem criar bots" desligada recusa e manda usar --offer, sem criar', async () => {
    const { runtime, create } = fakeRuntime({ botAgentCreateEnabled: false })
    await expect(
      handlerOf(BOT_AGENT_CREATE_METHOD)({ name: 'X', purpose: 'Faz X.' }, { runtime })
    ).rejects.toThrow(/--offer/)
    expect(create).not.toHaveBeenCalled()
  })

  it('descoberta desligada: a rotina não varre e o comando recusa', async () => {
    const { runtime } = fakeRuntime({ botPersonaDiscoveryEnabled: false })
    expect(botPersonaDiscoveryWanted(asRuntime(runtime))).toBe(false)
    await expect(handlerOf(BOT_PERSONA_DISCOVER_METHOD)(undefined, { runtime })).rejects.toThrow(
      /PERSONA\.md/
    )
  })

  it('ausentes valem ligadas', () => {
    expect(botPersonaDiscoveryWanted(asRuntime(fakeRuntime({}).runtime))).toBe(true)
  })
})
