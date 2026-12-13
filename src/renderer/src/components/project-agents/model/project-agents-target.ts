import { useMemo } from 'react'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'

/** O runtime dono dos arquivos do projeto; null = SSH direto, que os agentes de projeto não leem. */
export function projectAgentsTargetForRepo(
  repo: Pick<Repo, 'connectionId' | 'executionHostId'>
): RuntimeClientTarget | null {
  return ipcOrRuntimeTargetForHostId(getRepoExecutionHostId(repo))
}

/** Chave estável do alvo, para refazer a assinatura só quando o host muda. */
export function projectAgentsTargetKey(target: RuntimeClientTarget | null): string {
  if (!target) {
    return 'none'
  }
  return target.kind === 'environment' ? `env:${target.environmentId}` : target.kind
}

function targetFromKey(key: string): RuntimeClientTarget | null {
  if (key === 'none') {
    return null
  }
  return key === 'local' ? { kind: 'local' } : { kind: 'environment', environmentId: key.slice(4) }
}

/** O mesmo objeto enquanto o host não muda, para não refazer cliente, leituras e assinatura. */
export function useStableProjectAgentsTarget(
  target: RuntimeClientTarget | null
): RuntimeClientTarget | null {
  const key = projectAgentsTargetKey(target)
  return useMemo(() => targetFromKey(key), [key])
}
