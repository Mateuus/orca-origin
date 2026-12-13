// ORCA-ORIGIN: nome exibido da versão e tag de release do fork.
// A versão técnica (package.json, latest.yml, comparações do updater, protocolos) continua
// idêntica à do upstream: no semver 1.4.308-origin < 1.4.308 e getVersionChannel trata
// qualquer "-" como rc. Por isso o sufixo só existe na exibição e no nome da tag.
import { ORIGIN_VERSION_LABEL_SUFFIX } from './origin-product-identity'

function endsWithOriginSuffix(value: string): boolean {
  return value.toLowerCase().endsWith(ORIGIN_VERSION_LABEL_SUFFIX)
}

/** Remove o sufixo -origin, se houver; o resto (inclusive um `v` na frente) fica como veio. */
export function stripOriginVersionLabel(value: string): string {
  return endsWithOriginSuffix(value)
    ? value.slice(0, value.length - ORIGIN_VERSION_LABEL_SUFFIX.length)
    : value
}

/** `1.4.308` ou `v1.4.308` → `1.4.308-origin`; idempotente. Vazio continua vazio. */
export function formatOriginVersionLabel(version: string): string {
  const bare = version.trim().replace(/^v/i, '')
  if (bare.length === 0) {
    return bare
  }
  return endsWithOriginSuffix(bare) ? bare : `${bare}${ORIGIN_VERSION_LABEL_SUFFIX}`
}

/** Tag da release do desktop no repo do fork: `v1.4.308-origin`. */
export function formatOriginReleaseTag(version: string): string {
  return `v${formatOriginVersionLabel(version)}`
}
