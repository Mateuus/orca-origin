#!/usr/bin/env bash
# ORCA-ORIGIN: sincroniza o Orca Origin com um release do Orca oficial (stablyai/orca) por FILA DE PATCHES.
#
# Modelo: a branch `origin-patches` = tag de release do upstream + commits do fork por cima.
# O upstream nao publica releases a partir da main (cada tag vive numa linha propria, com reverts e
# cherry-picks), entao o fork nunca faz merge da main: reaplica os proprios commits sobre a tag nova
#   git rebase --onto <tag nova> <tag atual> origin-patches
#
# Uso (na raiz do repositorio, na branch origin-patches, arvore limpa):
#   origin/scripts/sync-upstream.sh                 # ultima tag estavel vX.Y.Z
#   origin/scripts/sync-upstream.sh v1.4.310        # tag especifica
#   origin/scripts/sync-upstream.sh --dry-run       # so mostra base, alvo, commits e possiveis conflitos
#   origin/scripts/sync-upstream.sh --skip-checks   # pula instalacao/typecheck/lint/testes
#
# Saidas: 0 ok (ou ja em dia), 1 pre-condicao, 2 conflito no rebase, 3 checagem falhou.
# Nunca faz push: no fim imprime os comandos para voce rodar.
set -euo pipefail

PATCH_BRANCH=origin-patches
UPSTREAM_URL=https://github.com/stablyai/orca.git
STABLE_TAG='^v[0-9]+\.[0-9]+\.[0-9]+$'
TARGET=''
DRY_RUN=0
SKIP_CHECKS=0

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --skip-checks) SKIP_CHECKS=1 ;;
    -h | --help)
      sed -n '2,16p' "$0"
      exit 0
      ;;
    -*)
      echo "Opcao desconhecida: $arg" >&2
      exit 1
      ;;
    *) TARGET="$arg" ;;
  esac
done

step() { printf '\033[36m==> %s\033[0m\n' "$1"; }
fail() { printf '\033[31m%s\033[0m\n' "$1" >&2; }

root="$(git rev-parse --show-toplevel 2>/dev/null)" || {
  fail 'Rode dentro do repositorio do Orca Origin.'
  exit 1
}
cd "$root"

# 1. Pre-condicoes
branch="$(git rev-parse --abbrev-ref HEAD)"
if [ "$branch" != "$PATCH_BRANCH" ]; then
  fail "Branch atual: '$branch'. Troque para '$PATCH_BRANCH' antes (git switch $PATCH_BRANCH)."
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  fail 'Ha mudancas nao commitadas. Faca commit ou stash antes de sincronizar:'
  git status --short >&2
  exit 1
fi
if [ "$(git config --get rerere.enabled || true)" != true ] ||
  [ "$(git config --get rerere.autoUpdate || true)" != true ]; then
  step 'Ligando git rerere (reaproveita resolucoes de conflito entre syncs)'
  git config rerere.enabled true
  git config rerere.autoUpdate true
fi
if ! git remote | grep -qx upstream; then
  step "Adicionando o remoto upstream ($UPSTREAM_URL)"
  git remote add upstream "$UPSTREAM_URL"
fi

# 2. Buscar. Tags locais espelham as do upstream (--force); as do fork ficam so no GitHub
# (o release v1.4.x do fork reusa o nome da tag oficial), por isso origin vem sem tags.
step 'Buscando upstream (commits e tags)'
git fetch upstream --tags --prune --force
step 'Buscando origin (sem tags)'
git fetch origin --no-tags --prune

# 3. Alvo e base
if [ -z "$TARGET" ]; then
  TARGET="$(git tag --list 'v*' --sort=-v:refname | grep -E "$STABLE_TAG" | head -n 1 || true)"
  if [ -z "$TARGET" ]; then
    fail 'Nenhuma tag estavel vX.Y.Z encontrada no upstream.'
    exit 1
  fi
fi
if ! git rev-parse --verify --quiet "refs/tags/$TARGET^{commit}" >/dev/null; then
  fail "Tag '$TARGET' nao encontrada (git tag --list 'v*')."
  exit 1
fi
if ! printf '%s' "$TARGET" | grep -Eq "$STABLE_TAG"; then
  echo "Aviso: '$TARGET' nao e uma tag estavel; o updater trata qualquer '-' como RC." >&2
fi
# As tags de release do fork (v<versao>-origin) apontam para commits da propria origin-patches;
# a base do rebase e sempre a tag do upstream, entao elas ficam fora do describe.
current="$(git describe --tags --match 'v[0-9]*' --exclude '*-origin' --abbrev=0 "$PATCH_BRANCH" 2>/dev/null || true)"
if [ -z "$current" ]; then
  fail "Nao achei a tag base de '$PATCH_BRANCH' (git describe)."
  exit 1
fi
# Nome da versao do fork = <versao oficial>-origin (ORIGIN_VERSION_LABEL_SUFFIX); a versao tecnica nao muda.
release_branch="release/$TARGET-origin"
already_rebased=0
if [ "$current" = "$TARGET" ]; then
  if git rev-parse --verify --quiet "refs/heads/$release_branch" >/dev/null; then
    echo "Ja esta em $TARGET e $release_branch existe. Nada a fazer."
    exit 0
  fi
  # Rebase concluido a mao (depois de um conflito): falta checar e criar a branch de release.
  echo "Ja esta em $TARGET; seguindo para as checagens e $release_branch."
  already_rebased=1
fi
older="$(git tag --list "$current" "$TARGET" --sort=v:refname | head -n 1)"
if [ "$already_rebased" = 0 ] && [ "$older" = "$TARGET" ]; then
  fail "'$TARGET' e mais antiga que a base atual '$current'. Recusando voltar versao."
  exit 1
fi

fork_commits="$(git log --oneline "$current..$PATCH_BRANCH")"
echo "Base atual: $current | alvo: $TARGET | commits do fork: $(printf '%s' "$fork_commits" | grep -c . || true)"

if [ "$DRY_RUN" = 1 ]; then
  step 'Commits do fork que seriam reaplicados:'
  printf '%s\n' "$fork_commits" | sed 's/^/  /'
  step 'Arquivos do fork que o upstream tambem mudou (possiveis conflitos):'
  overlap="$(comm -12 <(git diff --name-only "$current" "$PATCH_BRANCH" | sort) \
    <(git diff --name-only "$current" "$TARGET" | sort))"
  if [ -n "$overlap" ]; then printf '%s\n' "$overlap" | sed 's/^/  /'; else echo '  (nenhum)'; fi
  echo 'Dry-run: nada foi alterado.'
  exit 0
fi

# 4. Backup e rebase
backup='(backup criado no sync que fez o rebase: git branch --list "backup/*")'
rebase_ok=1
if [ "$already_rebased" = 0 ]; then
  backup="backup/$PATCH_BRANCH-$(date +%Y%m%d-%H%M%S)"
  step "Backup: $backup"
  git branch "$backup" "$PATCH_BRANCH"
  step "git rebase --onto $TARGET $current $PATCH_BRANCH"
  git rebase --onto "$TARGET" "$current" "$PATCH_BRANCH" || rebase_ok=0
fi
if [ "$rebase_ok" = 0 ]; then
  fail 'Conflito no rebase. Arquivos em conflito:'
  git diff --name-only --diff-filter=U | sed 's/^/  /' >&2
  cat >&2 <<EOF

Procure o marcador ORCA-ORIGIN nos arquivos para lembrar o porque de cada mudanca do fork.
Para continuar: resolva, git add <arquivos>, git rebase --continue e rode este script de novo
                (ele vera a base nova e seguira para as checagens).
Para desistir:  git rebase --abort
Para voltar:    git rebase --abort; git reset --hard $backup
EOF
  exit 2
fi

# 5. Checagens
failed=()
run_check() {
  local name="$1"
  shift
  step "$name"
  if ! "$@"; then failed+=("$name"); fi
}
lint_fork_files() {
  local files=()
  while IFS= read -r file; do files+=("$file"); done < <(
    git diff --name-only --diff-filter=d "$TARGET" HEAD -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.cjs'
  )
  [ "${#files[@]}" -eq 0 ] || corepack pnpm exec oxlint "${files[@]}"
}
if [ "$SKIP_CHECKS" = 0 ]; then
  export ORCA_BACKGROUND_LAUNCH=1
  export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
  store_args=()
  if [ -n "${ORCA_ORIGIN_PNPM_STORE:-}" ]; then store_args=(--store-dir "$ORCA_ORIGIN_PNPM_STORE"); fi
  run_check 'pnpm install' corepack pnpm install "${store_args[@]}" --frozen-lockfile
  run_check 'mobile install' corepack pnpm -C mobile install --frozen-lockfile
  run_check 'identidade do fork' node config/origin/verify-origin-identity.mjs
  run_check 'tc:node' corepack pnpm tc:node
  run_check 'tc:web' corepack pnpm tc:web
  run_check 'tc:cli' corepack pnpm tc:cli
  run_check 'oxlint (arquivos do fork)' lint_fork_files
  run_check 'testes do updater' corepack pnpm test src/shared/updater src/main/updater --maxWorkers=2
fi

if [ "${#failed[@]}" -gt 0 ]; then
  fail "Checagens que falharam: ${failed[*]}"
  echo "Corrija com commits novos em $PATCH_BRANCH e rode o script de novo (a base ja e $TARGET)."
  echo "Para voltar ao estado anterior: git reset --hard $backup"
  exit 3
fi

# 6. Branch de release (o workflow origin-release.yml roda nela)
if git rev-parse --verify --quiet "refs/heads/$release_branch" >/dev/null; then
  echo "Aviso: $release_branch ja existe; nao foi alterada. Recrie com: git branch -f $release_branch HEAD" >&2
else
  git branch "$release_branch" HEAD
fi

cat <<EOF

Sync concluido: $PATCH_BRANCH agora esta sobre $TARGET (backup em $backup).
Revise e publique voce mesmo (este script nunca faz push):
  git push --force-with-lease origin $PATCH_BRANCH
  git push origin $release_branch
Depois, para gerar o release $TARGET-origin (confirme antes):
  gh workflow run origin-release.yml --ref $release_branch -R Mateuus/orca-origin
EOF
