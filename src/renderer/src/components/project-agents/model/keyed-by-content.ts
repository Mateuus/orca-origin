/**
 * Chaves de lista a partir do conteúdo, para listas só de leitura sem id (problemas, avisos,
 * ordem de fallback). Repetições ganham um sufixo de ocorrência, então duas entradas iguais
 * nunca colidem.
 */
export function keyedByContent<T>(
  items: readonly T[],
  keyOf: (item: T) => string
): { key: string; item: T }[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const base = keyOf(item)
    const occurrence = seen.get(base) ?? 0
    seen.set(base, occurrence + 1)
    return { key: occurrence === 0 ? base : `${base}#${occurrence}`, item }
  })
}
