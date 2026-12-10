#!/usr/bin/env bash
# zinc-guard — lista as linhas ADICIONADAS entre BASE e HEAD com `zinc-` em my-app/, ou com cor em hex nas telas
# (pages, features, components; fora de teste). Job zinc-guard do ci.yml. Hex justificado leva `hex-ok: <motivo>` na linha.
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

# Hex entre aspas ou colchete (`'#fff'`, `bg-[#0a0a0a]`): referência a PR ou a âncora em comentário não conta.
TELAS=$(git diff --unified=0 "${BASE}...${HEAD_REF}" -- \
  'my-app/pages/*.ts' 'my-app/pages/*.tsx' 'my-app/features/*.ts' 'my-app/features/*.tsx' \
  'my-app/components/*.ts' 'my-app/components/*.tsx' \
  ':(exclude)**/__tests__/**' ':(exclude)**/*.test.*') || {
  echo "zinc-guard: git diff ${BASE}...${HEAD_REF} falhou" >&2
  exit 2
}
printf '%s\n' "${TELAS}" | grep -E '^\+' | grep -vE '^\+\+\+ (b/|/dev/null)' | grep -v 'hex-ok:' \
  | grep -E "[\"'\`[]#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})([^0-9a-zA-Z]|$)" || true
