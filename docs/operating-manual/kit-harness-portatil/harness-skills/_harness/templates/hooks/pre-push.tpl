#!/bin/sh
# pre-push (instale com: git config core.hooksPath .githooks). Falhar aqui é mais barato que falhar no CI.
# Escopo: só o que é rápido e determinístico. A suíte completa é do CI.
set -e
echo "[harness] typecheck"
{{TYPECHECK_CMD}}
echo "[harness] DoR gate"
node scripts/dor-gate.mjs --base origin/{{BASE_BRANCH}}
echo "[harness] auditoria"
node .claude/skills/_harness/bin/auditar-harness.mjs
