#!/bin/sh
# pre-push OPCIONAL (D-2026-12-01-ADOCAO-REVISAO, ponto 3): lint, zinc-guard e check:arch só nos arquivos que o push
# leva. Antecipa o vermelho do CI; não o substitui (o CI continua sendo o gate).
#
#   Instalar (1x por clone; vale para todo worktree):  sh scripts/git-hooks/pre-push.sh --install
#   Desinstalar:                                         sh scripts/git-hooks/pre-push.sh --uninstall
#   Pular num push:                                      git push --no-verify
#
# O hook instalado só delega a este script na branch em uso: atualizar o script não exige reinstalar, e branch
# antiga sem ele faz o push passar. Sem node_modules (worktree sem `node scripts/worktree-deps.mjs`), lint e
# check:arch NÃO rodam e o hook diz isso em voz alta; o zinc-guard roda sempre.
#
# O que roda, com os mesmos comandos do CI (.github/workflows/ci.yml):
#   - zinc-guard: linha ADICIONADA com `zinc-` em my-app/**/*.{ts,tsx,css,scss}
#   - lint: server/src → eslint (server/eslint.config.mjs); my-app → eslint --config eslint.gate.config.mjs
#   - check:arch: depcruise com o baseline (--ignore-known) só nos arquivos tocados de server/src e de
#     my-app/{pages,features,components,lib,types}
# Arquivos apagados não entram (--diff-filter=ACMR). Branch apagada no remoto não roda nada.

MARCA='luminaris-pre-push'

case "${1:-}" in
  --install|--uninstall)
    hooks="$(git rev-parse --path-format=absolute --git-path hooks)" || exit 1
    h="$hooks/pre-push"
    if [ -f "$h" ] && ! grep -q "$MARCA" "$h"; then
      echo "AVISO: $h já existe e não é deste repo — não mexi; chame scripts/git-hooks/pre-push.sh dele" >&2
      exit 1
    fi
    if [ "$1" = "--uninstall" ]; then rm -f "$h"; echo "pre-push removido de $hooks"; exit 0; fi
    mkdir -p "$hooks"
    printf '%s\n' '#!/bin/sh' "# $MARCA — instalado por scripts/git-hooks/pre-push.sh --install" \
      'h="$(git rev-parse --show-toplevel)/scripts/git-hooks/pre-push.sh"' \
      '[ -f "$h" ] && exec sh "$h" "$@"' 'exit 0' > "$h"
    chmod +x "$h"
    echo "pre-push instalado em $h (vale para todo worktree deste clone)"
    exit 0
    ;;
esac

root="$(git rev-parse --show-toplevel)" || exit 1
cd "$root" || exit 1
tmp="$(mktemp -d 2>/dev/null || mktemp -d -t prepush)" || exit 1
trap 'rm -rf "$tmp"' EXIT
: > "$tmp/files"
: > "$tmp/zinc"

ok=0
# stdin do git: <ref local> <sha local> <ref remoto> <sha remoto>, uma linha por ref empurrada
while read -r lref lsha rref rsha; do
  case "$lsha" in *[!0]*) ;; *) continue ;; esac            # ref apagada no remoto
  base=""
  case "$rsha" in *[!0]*) git cat-file -e "$rsha^{commit}" 2>/dev/null && base="$rsha" ;; esac
  # ref nova no remoto (ou remoto à frente do que tenho): compara com o ponto em que a branch saiu da main
  [ -z "$base" ] && base="$(git merge-base "$lsha" origin/main 2>/dev/null)"
  if [ -z "$base" ]; then
    echo "pre-push: sem base para $rref (origin/main ausente?) — nada conferido nesta ref" >&2
    continue
  fi
  git diff --name-only --diff-filter=ACMR "$base" "$lsha" >> "$tmp/files"
  git diff --unified=0 "$base" "$lsha" -- \
      'my-app/**/*.ts' 'my-app/**/*.tsx' 'my-app/**/*.css' 'my-app/**/*.scss' \
    | grep '^+' | grep -v '^+++' | grep 'zinc-' >> "$tmp/zinc"
  # '^+++' sem barra: no BRE do GNU grep, '^\+\+\+' casa TODA linha (\+ é "um ou mais") e o -v apagava tudo.
done
sort -u "$tmp/files" -o "$tmp/files"

if [ -s "$tmp/zinc" ]; then
  echo "pre-push ✗ zinc-guard: 'zinc-' novo — superfície escura usa neutral-* (contrato §4):" >&2
  cat "$tmp/zinc" >&2
  ok=1
fi

# lista relativa ao pacote: <arquivo de saída> <prefixo> <regex do caminho relativo>
pick() { grep -E "^$2/" "$tmp/files" | sed "s#^$2/##" | grep -E "$3" > "$tmp/$1"; }
pick srv_lint server '^src/.*\.(ts|tsx|js|mjs|cjs)$'
pick app_lint my-app '\.(ts|tsx|js|jsx|mjs)$'
pick srv_arch server '^src/.*\.(ts|tsx|js|mjs|cjs)$'
pick app_arch my-app '^(pages|features|components|lib|types)/.*\.(ts|tsx|js|jsx|mjs)$'

if ! [ -s "$tmp/srv_lint" ] && ! [ -s "$tmp/app_lint" ]; then
  [ "$ok" = 0 ] && echo "pre-push ✓ zinc-guard (nada de server/src nem de my-app para lint e check:arch)"
  exit "$ok"
fi

if ! [ -d node_modules/eslint ] || ! [ -d node_modules/dependency-cruiser ]; then
  echo "pre-push ⚠ SEM node_modules: lint e check:arch NÃO RODARAM neste push (só o zinc-guard)." >&2
  echo "           Rode: node scripts/worktree-deps.mjs   — o CI vai rodar os dois de qualquer jeito." >&2
  exit "$ok"
fi

run() { # <pasta> <rótulo> <arquivo com a lista> <comando…>
  dir="$1"; label="$2"; list="$3"; shift 3
  [ -s "$list" ] || return 0
  if (cd "$dir" && xargs "$@" < "$list" > "$tmp/out" 2>&1); then
    echo "pre-push ✓ $label ($(wc -l < "$list" | tr -d ' ') arquivos)"
  else
    echo "pre-push ✗ $label:" >&2
    cat "$tmp/out" >&2
    ok=1
  fi
}

run server 'lint server' "$tmp/srv_lint" npx --no-install eslint --no-warn-ignored
run my-app 'lint my-app (gate)' "$tmp/app_lint" npx --no-install eslint --config eslint.gate.config.mjs --no-warn-ignored
run server 'check:arch server' "$tmp/srv_arch" npx --no-install depcruise --config .dependency-cruiser.cjs \
  --ignore-known .dependency-cruiser-known-violations.json --output-type err
run my-app 'check:arch my-app' "$tmp/app_arch" npx --no-install depcruise --config .dependency-cruiser.cjs \
  --ignore-known .dependency-cruiser-known-violations.json --output-type err

[ "$ok" = 0 ] && echo "pre-push ✓ zinc-guard"
[ "$ok" = 0 ] || echo "pre-push: push bloqueado. Corrija, ou 'git push --no-verify' se souber o que faz (o CI vai reprovar igual)." >&2
exit "$ok"
