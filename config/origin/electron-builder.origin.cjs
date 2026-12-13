// ORCA-ORIGIN: configuração de empacotamento do fork. Parte da config do upstream e troca só a
// identidade (appId, nome, pasta de dados, instalador, pacotes Linux, publicação), para o
// Orca Origin conviver com o Orca oficial na mesma máquina.
// Uso: pnpm exec electron-builder --config config/origin/electron-builder.origin.cjs --win --publish never
const { resolve } = require('node:path')
const upstream = require('../electron-builder.config.cjs')
const {
  getWindowsUpdateChannelPublishOptions,
  isWindowsArm64Build
} = require('../windows-package-architecture.cjs')

const ORIGIN_APP_ID = 'dev.mateuus.orca-origin'
const ORIGIN_PRODUCT_NAME = 'Orca Origin'
// Vira o `name` empacotado: o Electron deriva dele a pasta de dados (%APPDATA%\orca-origin).
const ORIGIN_PACKAGE_NAME = 'orca-origin'
const ORIGIN_RELEASE_OWNER = 'Mateuus'
const ORIGIN_RELEASE_REPO = 'orca-origin'
const isLinuxArm64Release = process.env.ORCA_LINUX_ARM64_RELEASE === '1'

// Canais dev (hourly/adhoc) publicam em stablyai/orca-hourly|adhoc; o fork só publica estável.
const DEV_CHANNEL_ENV = [
  'ORCA_WIN_HOURLY',
  'ORCA_WIN_ADHOC',
  'ORCA_LINUX_HOURLY',
  'ORCA_LINUX_ADHOC',
  'ORCA_MAC_HOURLY',
  'ORCA_MAC_ADHOC'
]
const activeDevChannelEnv = DEV_CHANNEL_ENV.filter((name) => process.env[name] === '1')
if (activeDevChannelEnv.length > 0) {
  throw new Error(
    `Orca Origin não empacota canais dev do upstream; remova ${activeDevChannelEnv.join(', ')}.`
  )
}

// Sem assinatura: sem publisherName, senão o electron-updater exige Authenticode e rejeita o update.
const unsignedSigntoolOptions = { ...upstream.win.signtoolOptions }
delete unsignedSigntoolOptions.publisherName

// Sem /usr/bin/orca-ide: o comando pertence ao Orca oficial, então nem o cria nem o remove.
function withoutUpstreamCliLink(linuxPackage) {
  const { afterRemove: _upstreamAfterRemove, ...rest } = linuxPackage
  return { ...rest, afterInstall: 'config/origin/linux/after-install.sh' }
}

/** @type {import('electron-builder').Configuration} */
module.exports = {
  ...upstream,
  appId: ORIGIN_APP_ID,
  productName: ORIGIN_PRODUCT_NAME,
  copyright: 'Copyright © Lovecast Inc. (Orca, MIT) e Mateuus (Orca Origin)',
  // orca:// é do Orca oficial; no Windows o app só o registra se ninguém tiver registrado
  // (src/main/startup/open-routing/orca-protocol-registration.ts).
  protocols: [],
  extraMetadata: {
    ...upstream.extraMetadata,
    name: ORIGIN_PACKAGE_NAME,
    // Electron usa desktopName como app_id/WM_CLASS; com syncDesktopName vira o nome do .desktop.
    desktopName: `${ORIGIN_PACKAGE_NAME}.desktop`,
    author: ORIGIN_RELEASE_OWNER,
    homepage: `https://github.com/${ORIGIN_RELEASE_OWNER}/${ORIGIN_RELEASE_REPO}`
  },
  win: {
    ...upstream.win,
    signtoolOptions: unsignedSigntoolOptions,
    verifyUpdateCodeSignature: false
  },
  nsis: {
    ...upstream.nsis,
    artifactName: isWindowsArm64Build()
      ? 'orca-origin-windows-setup-arm64.${ext}'
      : 'orca-origin-windows-setup.${ext}',
    // Liga ORCA_ORIGIN_BUILD: ProgIDs próprios e nada de limpar o que é do oficial ao desinstalar.
    include: resolve(__dirname, 'nsis', 'origin-installer-hooks.nsh')
  },
  linux: {
    ...upstream.linux,
    maintainer: ORIGIN_RELEASE_OWNER,
    target: ['AppImage', 'deb']
  },
  appImage: {
    ...upstream.appImage,
    artifactName: isLinuxArm64Release
      ? 'orca-origin-linux-arm64.${ext}'
      : 'orca-origin-linux.${ext}'
  },
  deb: {
    ...withoutUpstreamCliLink(upstream.deb),
    packageName: ORIGIN_PACKAGE_NAME,
    artifactName: 'orca-origin_${version}_${arch}.${ext}'
  },
  rpm: {
    ...withoutUpstreamCliLink(upstream.rpm),
    packageName: ORIGIN_PACKAGE_NAME,
    artifactName: 'orca-origin-${version}.${arch}.${ext}'
  },
  dmg: {
    ...upstream.dmg,
    artifactName: 'orca-origin-macos-${arch}.${ext}'
  },
  publish: {
    provider: 'github',
    owner: ORIGIN_RELEASE_OWNER,
    repo: ORIGIN_RELEASE_REPO,
    releaseType: 'release',
    ...getWindowsUpdateChannelPublishOptions()
  }
}
