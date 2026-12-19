// ORCA-ORIGIN: "Mostrar só os bots do projeto aberto". O projeto é o `Project` do Orca (o da seção
// Projetos), e um bot é dele quando está vinculado a ele (`bot.projectId`, o "Projeto vinculado" das
// configurações). Sem projeto aberto, ou sem nenhum bot vinculado a ele, a lista é a completa: a
// seção nunca fica vazia sem motivo. Busca, notificações e avisos não passam por aqui.

export type BotScopeOpen = {
  /** O `Project` do workspace aberto. */
  projectId: string | null
  /** O `bot.projectId` do bot cuja casa está aberta (uma pasta, sem projeto). */
  botProjectId: string | null
}

/** O projeto que a opção segue: o do workspace aberto e, aberta a casa de um bot, o do próprio bot,
 *  para a lista não mudar ao abrir um bot dela. */
export function botScopeProjectId(open: BotScopeOpen): string | null {
  return open.projectId ?? open.botProjectId
}

/** As entradas do projeto, ou todas quando a opção não tem efeito. `entryProjectId` é o
 *  `bot.projectId` da entrada (null para grupos e bots sem vínculo). */
export function scopeBotEntriesToProject<E>(
  entries: E[],
  projectId: string | null,
  entryProjectId: (entry: E) => string | null | undefined
): E[] {
  if (!projectId) {
    return entries
  }
  const visible = entries.filter((entry) => entryProjectId(entry) === projectId)
  return visible.length > 0 ? visible : entries
}
