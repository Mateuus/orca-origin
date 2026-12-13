#!/usr/bin/env node
// ORCA-ORIGIN: trava de identidade do fork. Falha se o updater do desktop (fontes ou out/main)
// apontar para os releases do Orca oficial, ou se a config de empacotamento publicar fora de
// Mateuus/orca-origin, ou se o nome de versão "<versão>-origin" vazar para a versão técnica.
// Roda no sync (origin/scripts/sync-upstream.*) e no workflow de release.
// Uso: node config/origin/verify-origin-identity.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..', '..')
const require = createRequire(import.meta.url)

const EXPECTED = {
  owner: 'Mateuus',
  repo: 'orca-origin',
  appId: 'dev.mateuus.orca-origin',
  productName: 'Orca Origin',
  packageName: 'orca-origin',
  versionLabelSuffix: '-origin'
}
// Formas literais e escapadas (regex) da URL de releases do upstream.
const UPSTREAM_RELEASES_IN_SOURCE = [
  /github\.com\/stablyai\/orca\/releases/,
  /stablyai\\\/orca\\\/releases/
]
// No bundle, MAIN_RELEASE_REPO pode ser dobrado em URLs legítimas (orcad, regras); só olha as do updater.
const UPSTREAM_UPDATER_IN_BUNDLE = [
  /github\.com\/stablyai\/orca\/releases\/latest/,
  /github\.com\/stablyai\/orca\/releases\.atom/,
  /stablyai\\+\/orca\\+\/releases\\+\/(?:tag|download)/
]
const UPDATER_SOURCE_DIRS = ['src/main/updater', 'src/shared/updater']

const failures = []
const notes = []

function listFiles(dir, accept) {
  if (!existsSync(dir)) {
    return []
  }
  const files = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) {
      files.push(...listFiles(path, accept))
    } else if (accept(path)) {
      files.push(path)
    }
  }
  return files
}

function scan(files, patterns, label) {
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const pattern of patterns) {
      if (pattern.test(text)) {
        failures.push(
          `${label}: ${relative(root, file)} aponta para os releases do upstream (${pattern}).`
        )
      }
    }
  }
}

function checkUpdaterSources() {
  const isSource = (path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path)
  const files = UPDATER_SOURCE_DIRS.flatMap((dir) => listFiles(join(root, dir), isSource))
  if (files.length === 0) {
    failures.push('fontes do updater não encontradas (src/main/updater, src/shared/updater).')
  }
  scan(files, UPSTREAM_RELEASES_IN_SOURCE, 'fonte')
  const identity = readFileSync(join(root, 'src/shared/origin/origin-product-identity.ts'), 'utf8')
  if (!identity.includes(`DESKTOP_UPDATE_REPO = '${EXPECTED.owner}/${EXPECTED.repo}'`)) {
    failures.push(`DESKTOP_UPDATE_REPO deve ser '${EXPECTED.owner}/${EXPECTED.repo}'.`)
  }
}

function checkBuiltMain() {
  const outMain = join(root, 'out', 'main')
  const files = listFiles(outMain, (path) => /\.(?:c|m)?js$/.test(path))
  if (files.length === 0) {
    notes.push('out/main não existe; bundle não verificado (rode depois do build).')
    return
  }
  scan(files, UPSTREAM_UPDATER_IN_BUNDLE, 'out/main')
  const mentionsFork = files.some((file) =>
    readFileSync(file, 'utf8').includes(`${EXPECTED.owner}/${EXPECTED.repo}`)
  )
  if (!mentionsFork) {
    failures.push(
      `out/main não menciona ${EXPECTED.owner}/${EXPECTED.repo}; o build é anterior ao fork?`
    )
  }
}

function expectEqual(label, actual, expected) {
  if (actual !== expected) {
    failures.push(`${label}: esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}.`)
  }
}

function checkBuilderConfig() {
  const config = require(join(root, 'config/origin/electron-builder.origin.cjs'))
  const publishList = Array.isArray(config.publish) ? config.publish : [config.publish]
  if (publishList.length === 0 || publishList.some((entry) => !entry)) {
    failures.push('config: bloco publish ausente.')
  }
  for (const publish of publishList.filter(Boolean)) {
    expectEqual('publish.provider', publish.provider, 'github')
    expectEqual('publish.owner', publish.owner, EXPECTED.owner)
    expectEqual('publish.repo', publish.repo, EXPECTED.repo)
    expectEqual('publish.releaseType', publish.releaseType, 'release')
  }
  expectEqual('appId', config.appId, EXPECTED.appId)
  expectEqual('productName', config.productName, EXPECTED.productName)
  expectEqual('extraMetadata.name', config.extraMetadata?.name, EXPECTED.packageName)
  if (config.extraMetadata?.productName) {
    failures.push('extraMetadata.productName mudaria a pasta de dados; não defina.')
  }
  if (config.win?.signtoolOptions?.publisherName || config.win?.publisherName) {
    failures.push('win.publisherName definido: o updater rejeitaria builds sem assinatura.')
  }
  if (!String(config.nsis?.artifactName ?? '').startsWith('orca-origin-windows-setup')) {
    failures.push(`nsis.artifactName inesperado: ${config.nsis?.artifactName}.`)
  }
  expectEqual('deb.packageName', config.deb?.packageName, EXPECTED.packageName)
}

// Versão técnica = a do upstream (X.Y.Z); o sufixo -origin é só do nome exibido e da tag do release.
function checkVersionLabel() {
  const version = require(join(root, 'package.json')).version
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    failures.push(`package.json version deve ser X.Y.Z como no upstream; veio ${version}.`)
  }
  const identity = readFileSync(join(root, 'src/shared/origin/origin-product-identity.ts'), 'utf8')
  if (!identity.includes(`ORIGIN_VERSION_LABEL_SUFFIX = '${EXPECTED.versionLabelSuffix}'`)) {
    failures.push(`ORIGIN_VERSION_LABEL_SUFFIX deve ser '${EXPECTED.versionLabelSuffix}'.`)
  }
  const channel = readFileSync(join(root, 'src/shared/updater/release-channel.ts'), 'utf8')
  if (!channel.includes('releases/tag/${formatOriginReleaseTag(')) {
    failures.push('getReleaseNotesUrlForVersion deve montar a tag com formatOriginReleaseTag.')
  }
  const workflow = readFileSync(join(root, '.github/workflows/origin-release.yml'), 'utf8')
  if (
    !workflow.includes(`label="$version${EXPECTED.versionLabelSuffix}"`) ||
    !workflow.includes('echo "tag=v$label"')
  ) {
    failures.push(`origin-release.yml deve publicar a tag v<versão>${EXPECTED.versionLabelSuffix}.`)
  }
}

// app-update.yml gerado pelo electron-builder dentro do app empacotado (se houver build em dist/).
function checkPackagedUpdateConfig() {
  const dist = join(root, 'dist')
  if (!existsSync(dist)) {
    return
  }
  const manifests = readdirSync(dist)
    .map((entry) => join(dist, entry, 'resources', 'app-update.yml'))
    .filter((path) => existsSync(path))
  for (const manifest of manifests) {
    const text = readFileSync(manifest, 'utf8')
    const owner = text.match(/^owner:\s*(\S+)/m)?.[1]
    expectEqual(`${relative(root, manifest)} owner`, owner, EXPECTED.owner)
  }
}

checkUpdaterSources()
checkBuiltMain()
checkBuilderConfig()
checkVersionLabel()
checkPackagedUpdateConfig()

for (const note of notes) {
  console.log(`[origin] aviso: ${note}`)
}
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`[origin] ERRO: ${failure}`)
  }
  process.exit(1)
}
console.log(
  `[origin] identidade ok: publica em ${EXPECTED.owner}/${EXPECTED.repo}, appId ${EXPECTED.appId}.`
)
