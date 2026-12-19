export function reasonClause(reason: string | null | undefined): string {
  return (reason ?? 'no reason given').replace(/[.\s]+$/, '')
}
