#!/usr/bin/env bash
# Regenera os artefatos gerados depois de merge/rebase. Conflito neles não se resolve à mão: o valor certo vem daqui,
# dos fontes. Rode também depois de um merge limpo que tocou os fontes dos dois lados.
#   scripts/regen-generated.sh --setup   → remove o antigo driver `regen` (perdia um lado sem avisar), liga o git rerere
#                                          e os hooks que geram o índice do plano no checkout/merge (1x por clone)
#   scripts/regen-generated.sh           → regenera tudo; revise `git status` e comite
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

if [ "${1:-}" = "--setup" ]; then
  # Quem rodou o --setup antigo tem o driver no config do clone: tirar protege os ramos que ainda têm o atributo.
  git config --remove-section merge.regen 2>/dev/null || true
  git config rerere.enabled true   # grava resolução manual e reaplica no próximo conflito igual
  # Hooks na pasta comum do repositório: valem para o clone e todos os worktrees, inclusive os futuros.
  # O hook instalado só delega ao script versionado da branch em uso (atualizar o script não exige --setup).
  hooks="$(git rev-parse --git-common-dir)/hooks"
  mkdir -p "$hooks"
  for h in post-checkout post-merge; do
    if [ -f "$hooks/$h" ] && ! grep -q 'luminaris-plano-index' "$hooks/$h"; then
      echo "AVISO: $hooks/$h já existe e não é deste repo — não sobrescrevi; chame scripts/git-hooks/plano-index.sh dele"
      continue
    fi
    printf '%s\n' '#!/bin/sh' '# luminaris-plano-index — instalado por scripts/regen-generated.sh --setup' \
      'h="$(git rev-parse --show-toplevel)/scripts/git-hooks/plano-index.sh"' \
      '[ -f "$h" ] && sh "$h" "$@"' 'exit 0' > "$hooks/$h"
    chmod +x "$hooks/$h"
  done
  echo "rerere + hooks post-checkout/post-merge (índice do plano) ligados"
  exit 0
fi

# A geração lê o snapshot atual antes de reescrevê-lo, e marcador de conflito não é JSON: fica o nosso lado só até a
# reescrita logo abaixo. Depois confira o `git status` e faça `git add`.
git diff --name-only --diff-filter=U -- 'server/src/features/*/dtos/__tests__/__dto-shapes__.json' |
  while read -r f; do git checkout --ours -- "$f"; done
# _INDEX/_ANCORAS do plano: gerados na máquina, fora do git (dono, 2026-10-16).
node scripts/plano-vault.mjs index
(
  cd server
  npm run --silent docs:generate
  # reescreve __dto-shapes__.json E os my-app/types/contracts/**/*.gen.ts
  UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot
)
git status --short -- docs/plano server/public server/src/features/accounting/dtos/__tests__ my-app/types/contracts
