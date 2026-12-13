import { useState } from 'react'

type RowKeysState = { keys: readonly string[]; next: number }

export type RowKeys = {
  keys: readonly string[]
  move: (from: number, to: number) => void
  remove: (at: number) => void
  add: () => void
}

function freshKeys(start: number, count: number): string[] {
  return Array.from({ length: count }, (_, offset) => `row-${start + offset}`)
}

/**
 * Chaves estáveis para uma lista editável cujos itens não têm id (as alternativas de fallback).
 * Subir, descer e remover levam a chave junto, então o foco e o estado de cada linha acompanham
 * o item, e não a posição.
 */
export function useRowKeys(count: number): RowKeys {
  const [state, setState] = useState<RowKeysState>(() => ({
    keys: freshKeys(0, count),
    next: count
  }))
  let current = state
  if (state.keys.length !== count) {
    // Por que: uma releitura externa (Recarregar) troca a lista inteira; as chaves recomeçam.
    current = { keys: freshKeys(state.next, count), next: state.next + count }
    setState(current)
  }
  return {
    keys: current.keys,
    move: (from, to) =>
      setState((previous) => {
        const keys = [...previous.keys]
        const [moved] = keys.splice(from, 1)
        keys.splice(to, 0, moved)
        return { ...previous, keys }
      }),
    remove: (at) =>
      setState((previous) => ({
        ...previous,
        keys: previous.keys.filter((_, position) => position !== at)
      })),
    add: () =>
      setState((previous) => ({
        keys: [...previous.keys, `row-${previous.next}`],
        next: previous.next + 1
      }))
  }
}
