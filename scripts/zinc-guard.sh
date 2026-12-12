#!/usr/bin/env bash
# zinc-guard — lista as linhas ADICIONADAS com `zinc-` em my-app/ entre BASE e HEAD (job zinc-guard do ci.yml).
# Uso: bash scripts/zinc-guard.sh <base-ref> <head-ref>
# Imprime os achados (vazio = passou). Sai 2 se o git diff falhar, para não virar falso verde.
set -uo pipefail
BASE="$1"
HEAD_REF="$2"
DIFF=$(git diff --unified=0 "${BASE}...${HEAD_REF}" -- \
  'my-app/**/*.ts' 'my-app/**/*.tsx' 'my-app/**/*.css' 'my-app/**/*.scss') || {
  echo "zinc-guard: git diff ${BASE}...${HEAD_REF} falhou" >&2
  exit 2
}
# Linha adicionada começa com '+'. Só o cabeçalho de arquivo do diff ('+++ b/<caminho>' ou '+++ /dev/null') sai fora:
# um conteúdo que começa com '++' vira '+++ ...' no diff e precisa continuar sendo checado.
printf '%s\n' "${DIFF}" | grep -E '^\+' | grep -vE '^\+\+\+ (b/|/dev/null)' | grep 'zinc-' || true
