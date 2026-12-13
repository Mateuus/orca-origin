// ORCA-ORIGIN: `orchestration.workerStart` com `accountId`. Validado antes do Dispatch e de qualquer
// worktree/aba; o worker então nasce fixado na conta (chat ou terminal) como um `agent.launch`.
// `--on` e `--terminal` com conta são recusados já no schema (WorkerStartParams).

import {
  AgentLaunchAccountInvalidError,
  assertPinnedAccountLaunchable,
  pinnedLaunchPlacement,
  type PinnedLaunchRuntime
} from './agent-account-pin-validation'

/** Com o agente e o lugar do worker já resolvidos, e nada criado ainda. */
export async function assertWorkerStartAccountAdmissible(
  start: {
    params: { accountId?: string }
    runtime: PinnedLaunchRuntime
    /** Um Orca pareado coordenando o Run: as contas daqui não são dele. */
    callerSession?: { kind?: string } | null
  },
  placed: {
    agent: string | undefined
    /** Workspace existente do worker. */
    resolvedWorktree: { id: string } | undefined
    /** Repo onde o worktree novo vai ser criado. */
    creationTarget: { repoSelector: string } | undefined
  }
): Promise<void> {
  const { runtime } = start
  const { accountId } = start.params
  if (!accountId) {
    return
  }
  if (start.callerSession?.kind === 'peer') {
    throw new AgentLaunchAccountInvalidError('unsupported_host', accountId, placed.agent ?? '')
  }
  const worktreeId = placed.resolvedWorktree?.id
  const repo = placed.creationTarget?.repoSelector
  const placement = worktreeId
    ? await pinnedLaunchPlacement({ kind: 'existing', worktree: `id:${worktreeId}` }, runtime)
    : repo !== undefined
      ? await pinnedLaunchPlacement({ kind: 'create-worktree', create: { repo } }, runtime)
      : { connectionId: null, paths: [] }
  assertPinnedAccountLaunchable({
    agent: placed.agent ?? '',
    accountId,
    settings: runtime.requireStore().getSettings(),
    connectionId: placement.connectionId,
    paths: placement.paths
  })
}
