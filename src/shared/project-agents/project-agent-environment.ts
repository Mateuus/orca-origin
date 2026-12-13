// Ambientes de execução: qual é o do host, qual é o do projeto e como o nome aparece na UI.
import { parseWslUncPath } from '../file-access/wsl-paths'
import type { ProjectAgentEnvironment } from './project-agent-types'

const WSL_ENVIRONMENT = /^wsl:[A-Za-z0-9._-]{1,64}$/

export function isProjectAgentEnvironment(value: unknown): value is ProjectAgentEnvironment {
  return (
    value === 'windows' ||
    value === 'linux' ||
    value === 'macos' ||
    (typeof value === 'string' && WSL_ENVIRONMENT.test(value))
  )
}

export function hostProjectAgentEnvironment(platform: string): ProjectAgentEnvironment {
  if (platform === 'win32') {
    return 'windows'
  }
  return platform === 'darwin' ? 'macos' : 'linux'
}

/** `\\wsl.localhost\Ubuntu\...` num host Windows roda no WSL; o resto roda no próprio host. */
export function detectProjectAgentEnvironment(
  projectPath: string,
  platform: string
): ProjectAgentEnvironment {
  if (platform === 'win32') {
    const wsl = parseWslUncPath(projectPath)
    if (wsl && WSL_ENVIRONMENT.test(`wsl:${wsl.distro}`)) {
      return `wsl:${wsl.distro}`
    }
  }
  return hostProjectAgentEnvironment(platform)
}

/** Ambientes que um host consegue executar (WSL só a partir de um Windows). */
export function environmentRunsOnHost(
  environment: ProjectAgentEnvironment,
  host: ProjectAgentEnvironment
): boolean {
  if (environment.startsWith('wsl:')) {
    return host === 'windows'
  }
  return environment === host
}

export function projectAgentEnvironmentLabel(environment: ProjectAgentEnvironment): string {
  if (environment === 'windows') {
    return 'Windows'
  }
  if (environment === 'linux') {
    return 'Linux'
  }
  if (environment === 'macos') {
    return 'macOS'
  }
  return `WSL (${environment.slice(4)})`
}
