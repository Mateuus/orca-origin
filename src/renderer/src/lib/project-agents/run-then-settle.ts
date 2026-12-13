/** `try/finally` fica aqui, fora de componentes e hooks: o React Compiler não compila `finally`
 *  (o componente inteiro perde a memoização). `settle` roda depois de `run`, com ou sem erro. */
export async function runThenSettle<T>(run: () => Promise<T>, settle: () => void): Promise<T> {
  try {
    return await run()
  } finally {
    settle()
  }
}
