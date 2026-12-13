# ORCA-ORIGIN: sincroniza o Orca Origin com um release do Orca oficial (stablyai/orca) por FILA DE PATCHES.
#
# Modelo: a branch `origin-patches` = tag de release do upstream + commits do fork por cima.
# O upstream nao publica releases a partir da main (cada tag vive numa linha propria, com reverts e
# cherry-picks), entao o fork nunca faz merge da main: ele reaplica os proprios commits sobre a tag nova
#   git rebase --onto <tag nova> <tag atual> origin-patches
#
# Uso (na raiz do repositorio, na branch origin-patches, arvore limpa):
#   powershell -ExecutionPolicy Bypass -File origin/scripts/sync-upstream.ps1              # ultima tag estavel
#   powershell -ExecutionPolicy Bypass -File origin/scripts/sync-upstream.ps1 v1.4.310     # tag especifica
#   ... -DryRun       mostra base atual, alvo, commits do fork e possiveis conflitos; nao muda nada
#   ... -SkipChecks   pula instalacao/typecheck/lint/testes (nao recomendado)
#
# Saidas: 0 ok (ou ja em dia), 1 pre-condicao, 2 conflito no rebase, 3 checagem falhou.
# Nunca faz push: no fim imprime os comandos para voce rodar.
# Arquivo em ASCII puro de proposito (o PowerShell 5.1 le .ps1 sem BOM como ANSI).

[CmdletBinding()]
param(
  [Parameter(Position = 0)][string]$Target = '',
  [switch]$DryRun,
  [switch]$SkipChecks
)

$ErrorActionPreference = 'Stop'
$PatchBranch = 'origin-patches'
$UpstreamUrl = 'https://github.com/stablyai/orca.git'
$StoreDir = if ($env:ORCA_ORIGIN_PNPM_STORE) { $env:ORCA_ORIGIN_PNPM_STORE } else { 'D:/caches/pnpm-store' }
$StableTag = '^v\d+\.\d+\.\d+$'

function Write-Step([string]$Text) { Write-Host "==> $Text" -ForegroundColor Cyan }
function Write-Fail([string]$Text) { Write-Host $Text -ForegroundColor Red }

function Invoke-Git {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$GitArgs)
  & git @GitArgs
  if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' ') falhou (codigo $LASTEXITCODE)." }
}

function Get-GitOutput {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$GitArgs)
  $out = & git @GitArgs 2>$null
  if ($LASTEXITCODE -ne 0) { return $null }
  return (($out | Out-String).Trim())
}

$root = Get-GitOutput rev-parse --show-toplevel
if (-not $root) { Write-Fail 'Rode dentro do repositorio do Orca Origin.'; exit 1 }
Set-Location $root

# 1. Pre-condicoes
$branch = Get-GitOutput rev-parse --abbrev-ref HEAD
if ($branch -ne $PatchBranch) {
  Write-Fail "Branch atual: '$branch'. Troque para '$PatchBranch' antes (git switch $PatchBranch)."
  exit 1
}
$dirty = & git status --porcelain
if ($dirty) {
  Write-Fail 'Ha mudancas nao commitadas. Faca commit ou stash antes de sincronizar:'
  $dirty | ForEach-Object { Write-Host "  $_" }
  exit 1
}
if ((Get-GitOutput config --get rerere.enabled) -ne 'true' -or (Get-GitOutput config --get rerere.autoUpdate) -ne 'true') {
  Write-Step 'Ligando git rerere (reaproveita resolucoes de conflito entre syncs)'
  Invoke-Git config rerere.enabled true
  Invoke-Git config rerere.autoUpdate true
}
$remotes = & git remote
if ($remotes -notcontains 'upstream') {
  Write-Step "Adicionando o remoto upstream ($UpstreamUrl)"
  Invoke-Git remote add upstream $UpstreamUrl
}

# 2. Buscar. As tags locais espelham as do upstream (--force); as do fork ficam so no GitHub
# (o release v1.4.x do fork reusa o nome da tag oficial), por isso origin vem sem tags.
Write-Step 'Buscando upstream (commits e tags)'
Invoke-Git fetch upstream --tags --prune --force
Write-Step 'Buscando origin (sem tags)'
Invoke-Git fetch origin --no-tags --prune

# 3. Alvo e base
if (-not $Target) {
  $Target = & git tag --list 'v*' --sort=-v:refname | Where-Object { $_ -match $StableTag } | Select-Object -First 1
  if (-not $Target) { Write-Fail 'Nenhuma tag estavel vX.Y.Z encontrada no upstream.'; exit 1 }
}
if (-not (Get-GitOutput rev-parse --verify --quiet "refs/tags/$Target^{commit}")) {
  Write-Fail "Tag '$Target' nao encontrada (git tag --list 'v*')."
  exit 1
}
if ($Target -notmatch $StableTag) {
  Write-Host "Aviso: '$Target' nao e uma tag estavel; o updater trata qualquer '-' como RC." -ForegroundColor Yellow
}
# As tags de release do fork (v<versao>-origin) apontam para commits da propria origin-patches;
# a base do rebase e sempre a tag do upstream, entao elas ficam fora do describe.
$current = Get-GitOutput describe --tags --match 'v[0-9]*' --exclude '*-origin' --abbrev=0 $PatchBranch
if (-not $current) { Write-Fail "Nao achei a tag base de '$PatchBranch' (git describe)."; exit 1 }
# Nome da versao do fork = <versao oficial>-origin (ORIGIN_VERSION_LABEL_SUFFIX); a versao tecnica nao muda.
$releaseBranch = "release/$Target-origin"
$alreadyRebased = $current -eq $Target
if ($alreadyRebased) {
  if (Get-GitOutput rev-parse --verify --quiet "refs/heads/$releaseBranch") {
    Write-Host "Ja esta em $Target e $releaseBranch existe. Nada a fazer." -ForegroundColor Green
    exit 0
  }
  # Rebase concluido a mao (depois de um conflito): falta checar e criar a branch de release.
  Write-Host "Ja esta em $Target; seguindo para as checagens e $releaseBranch." -ForegroundColor Yellow
}
$older = & git tag --list $current $Target --sort=v:refname | Select-Object -First 1
if (-not $alreadyRebased -and $older -eq $Target) {
  Write-Fail "'$Target' e mais antiga que a base atual '$current'. Recusando voltar versao."
  exit 1
}

$forkCommits = & git log --oneline "$current..$PatchBranch"
Write-Host "Base atual: $current | alvo: $Target | commits do fork: $(@($forkCommits).Count)"

if ($DryRun) {
  Write-Step 'Commits do fork que seriam reaplicados:'
  $forkCommits | ForEach-Object { Write-Host "  $_" }
  Write-Step 'Arquivos do fork que o upstream tambem mudou (possiveis conflitos):'
  $ours = & git diff --name-only $current $PatchBranch
  $theirs = & git diff --name-only $current $Target
  $overlap = $ours | Where-Object { $theirs -contains $_ }
  if ($overlap) { $overlap | ForEach-Object { Write-Host "  $_" } } else { Write-Host '  (nenhum)' }
  Write-Host 'Dry-run: nada foi alterado.' -ForegroundColor Green
  exit 0
}

# 4. Backup e rebase
$backup = '(backup criado no sync que fez o rebase: git branch --list backup/*)'
if (-not $alreadyRebased) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $backup = "backup/$PatchBranch-$stamp"
  Write-Step "Backup: $backup"
  Invoke-Git branch $backup $PatchBranch

  Write-Step "git rebase --onto $Target $current $PatchBranch"
  & git rebase --onto $Target $current $PatchBranch
}
if (-not $alreadyRebased -and $LASTEXITCODE -ne 0) {
  Write-Fail 'Conflito no rebase. Arquivos em conflito:'
  & git diff --name-only --diff-filter=U | ForEach-Object { Write-Host "  $_" }
  Write-Host ''
  Write-Host 'Procure o marcador ORCA-ORIGIN nos arquivos para lembrar o porque de cada mudanca do fork.'
  Write-Host 'Para continuar: resolva, git add <arquivos>, git rebase --continue e rode este script de novo'
  Write-Host '                (ele vera a base nova e seguira para as checagens).'
  Write-Host 'Para desistir:  git rebase --abort'
  Write-Host "Para voltar:    git rebase --abort; git reset --hard $backup"
  exit 2
}

# 5. Checagens
$failed = @()
if (-not $SkipChecks) {
  $env:ORCA_BACKGROUND_LAUNCH = '1'
  $env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
  if (-not $env:VCToolsVersion) {
    Write-Host 'Dica: se o node-pty falhar com LNK1181 delayimp.lib, defina $env:VCToolsVersion (ex.: 14.44.35207).' -ForegroundColor Yellow
  }
  $checks = @(
    @{ Name = 'pnpm install'; Command = { corepack pnpm install --store-dir $StoreDir --frozen-lockfile } },
    @{ Name = 'mobile install'; Command = { corepack pnpm -C mobile install --frozen-lockfile } },
    @{ Name = 'identidade do fork'; Command = { node config/origin/verify-origin-identity.mjs } },
    @{ Name = 'tc:node'; Command = { corepack pnpm tc:node } },
    @{ Name = 'tc:web'; Command = { corepack pnpm tc:web } },
    @{ Name = 'tc:cli'; Command = { corepack pnpm tc:cli } },
    @{ Name = 'oxlint (arquivos do fork)'; Command = {
        $files = & git diff --name-only --diff-filter=d $Target HEAD -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.cjs'
        if ($files) { corepack pnpm exec oxlint @files } else { $global:LASTEXITCODE = 0 }
      } },
    @{ Name = 'testes do updater'; Command = { corepack pnpm test src/shared/updater src/main/updater --maxWorkers=2 } }
  )
  foreach ($check in $checks) {
    Write-Step $check.Name
    & $check.Command
    if ($LASTEXITCODE -ne 0) { $failed += $check.Name }
  }
}

if ($failed.Count -gt 0) {
  Write-Fail "Checagens que falharam: $($failed -join ', ')"
  Write-Host "Corrija com commits novos em $PatchBranch e rode o script de novo (a base ja e $Target)."
  Write-Host "Para voltar ao estado anterior: git reset --hard $backup"
  exit 3
}

# 6. Branch de release (o workflow origin-release.yml roda nela)
if (Get-GitOutput rev-parse --verify --quiet "refs/heads/$releaseBranch") {
  Write-Host "Aviso: $releaseBranch ja existe; nao foi alterada. Recrie com: git branch -f $releaseBranch HEAD" -ForegroundColor Yellow
} else {
  Invoke-Git branch $releaseBranch HEAD
}

Write-Host ''
Write-Host "Sync concluido: $PatchBranch agora esta sobre $Target (backup em $backup)." -ForegroundColor Green
Write-Host 'Revise e publique voce mesmo (este script nunca faz push):'
Write-Host "  git push --force-with-lease origin $PatchBranch"
Write-Host "  git push origin $releaseBranch"
Write-Host "Depois, para gerar o release $Target-origin (confirme antes):"
Write-Host "  gh workflow run origin-release.yml --ref $releaseBranch -R Mateuus/orca-origin"
exit 0
