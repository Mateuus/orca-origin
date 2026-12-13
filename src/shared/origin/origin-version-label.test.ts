import { describe, expect, it } from 'vitest'
import {
  getReleaseNotesUrlForVersion,
  getVersionChannel,
  normalizeTagToVersion
} from '../updater/release-channel'
import {
  formatOriginReleaseTag,
  formatOriginVersionLabel,
  stripOriginVersionLabel
} from './origin-version-label'

describe('formatOriginVersionLabel', () => {
  it('adiciona o sufixo -origin à versão oficial', () => {
    expect(formatOriginVersionLabel('1.4.308')).toBe('1.4.308-origin')
  })

  it('aceita v na frente e não duplica o sufixo', () => {
    expect(formatOriginVersionLabel('v1.4.308')).toBe('1.4.308-origin')
    expect(formatOriginVersionLabel('1.4.308-origin')).toBe('1.4.308-origin')
    expect(formatOriginVersionLabel('v1.4.308-ORIGIN')).toBe('1.4.308-ORIGIN')
    expect(formatOriginVersionLabel(formatOriginVersionLabel('1.4.308'))).toBe('1.4.308-origin')
  })

  it('mantém pré-releases e vazio', () => {
    expect(formatOriginVersionLabel('1.4.309-rc.1')).toBe('1.4.309-rc.1-origin')
    expect(formatOriginVersionLabel('')).toBe('')
  })
})

describe('tags do fork', () => {
  it('monta a tag v<versão>-origin', () => {
    expect(formatOriginReleaseTag('1.4.308')).toBe('v1.4.308-origin')
    expect(formatOriginReleaseTag('v1.4.308-origin')).toBe('v1.4.308-origin')
  })

  it('volta para a versão técnica ao ler a tag', () => {
    expect(stripOriginVersionLabel('v1.4.308-origin')).toBe('v1.4.308')
    expect(normalizeTagToVersion('v1.4.308-origin')).toBe('1.4.308')
    expect(normalizeTagToVersion('v1.4.308')).toBe('1.4.308')
    expect(getVersionChannel('v1.4.308-origin')).toBe('stable')
    expect(getVersionChannel('v1.4.309-rc.1-origin')).toBe('rc')
  })

  it('aponta as notas de release para a tag do fork', () => {
    expect(getReleaseNotesUrlForVersion('1.4.308')).toBe(
      'https://github.com/Mateuus/orca-origin/releases/tag/v1.4.308-origin'
    )
    expect(getReleaseNotesUrlForVersion('v1.4.308-origin')).toBe(
      'https://github.com/Mateuus/orca-origin/releases/tag/v1.4.308-origin'
    )
    expect(getReleaseNotesUrlForVersion(null)).toBe(
      'https://github.com/Mateuus/orca-origin/releases'
    )
  })
})
