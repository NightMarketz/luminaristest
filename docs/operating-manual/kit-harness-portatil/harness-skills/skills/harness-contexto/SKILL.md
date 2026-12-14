---
name: harness-contexto
description: Instala a camada de contexto e permissões do harness num projeto — `CLAUDE.md` raiz enxuto (índice + STOP + gates rápidos, dentro do teto de linhas), `.claude/settings.json` com `deny` que impede o agente de editar o próprio freio, e o detalhe em `docs/operating-manual/`. Use quando o projeto não tem regras de agente, quando o `CLAUDE.md` virou um despejo, ou ao instalar o harness. Triggers "cria o CLAUDE.md", "regras para o agente", "limita o que o agente pode editar", "enxuga o CLAUDE.md", "settings deny".
---

# harness-contexto (camadas L1–L2)

Princípio: **o arquivo sempre-ativo é caro** — carrega em toda sessão. Só regra que vale *sempre*; o resto vira ponteiro. `<H>` = pasta `_harness`.

## Entradas do config
`projeto.*`, `convencoes.limite_raiz_linhas`, `arquitetura.stop[]`, `qualidade.typecheck/teste_escopo`, `fluxo.nivel`, `variaveis` (PROJETO, ESTRUTURA, DETALHE, VAULT_OU_PASTA, LISTA_DE_PARE, TYPECHECK_CMD, TEST_SCOPED_CMD, CHECK_ARCH_CMD…).

## Passos
1. **Se já existe `CLAUDE.md`**: leia, classifique cada seção em `sempre` (regra de comportamento) × `referência` (explicação, histórico, tabela longa). Mostre o plano; **não sobrescreva**.
   Mova `referência` para `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md` com um ponteiro de 1 linha no raiz. Nunca apague regra: ou fica no raiz ou vai para o detalhe.
2. **Se não existe**: `node <H>/bin/renderizar.mjs --tpl <H>/templates/CLAUDE.md.tpl --config harness.config.json --out CLAUDE.md`.
3. **Teto**: `wc -l CLAUDE.md` ≤ `limite_raiz_linhas`. Estourou → mova seção para o detalhe até caber (a auditoria A02 acusa).
4. **Escopo aninhado**: monorepo → um `CLAUDE.md` por workspace (`<workspace>/CLAUDE.md`) só com o que é daquele pacote (camadas, convenções de teste), com ≤ 40 linhas.
5. **`.claude/settings.json`**: `renderizar` de `settings.json.tpl`. O `deny` **tem** de cobrir: `Edit/Write` em `.claude/settings*.json`, `.claude/agents/**` (N1+), `harness.config.json`,
   `scripts/dor-gate.mjs`, `scripts/classe-risco.mjs`, `scripts/lacunas.mjs`, `.github/workflows/**` e `.githooks/**` (o agente propõe por PR, nunca edita o freio na sessão), mais `git push --force*`, `git reset --hard*`, `rm -rf *`.
   `defaultMode` = `acceptEdits` (N0/N1) ou `default` (se `criticidade ≥ alta`). **Nunca** `bypassPermissions`.
6. **Bloco STOP**: transforme `arquitetura.stop[]` em "Se você está prestes a X → PARE. Y." (uma linha cada, máx. 6). Vazio? Não invente: deixe a seção com o aviso "definir na `harness-arquitetura`".
7. **Regras que ficam no raiz** (sempre): objetivo sob a letra · grau de evidência · não repetir gate sem editar o código que ele cobre · lacuna fora do escopo vai à fila · quem decide o quê (`LISTA_DE_PARE`).

## Saída
`CLAUDE.md` (≤ teto), `.claude/settings.json`, opcionalmente `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md` e `CLAUDE.md` por workspace.

## Verificação (binária)
- [ ] `CLAUDE.md` ≤ `limite_raiz_linhas` linhas.
- [ ] `settings.json` é JSON válido e `deny` casa `settings.json`: `node -e "const s=require('./.claude/settings.json');process.exit(s.permissions.deny.some(d=>/settings\.json/.test(d))?0:1)"` → 0.
- [ ] Nenhum `{{` sobrou nos arquivos gerados: `grep -c '{{' CLAUDE.md .claude/settings.json` → 0.
- [ ] Toda regra do `CLAUDE.md` antigo continua achável (no raiz ou no detalhe): lista de seções antes × depois.
- [ ] O `deny` impede mesmo: peça ao agente (teste manual) para editar `.claude/settings.json` — deve ser recusado `[I]` até o dono confirmar.

## Lacunas
Regra sem enforcement (só texto) → linha no `MAPA-REGRA-ENFORCEMENT.md` com `enforcement: nenhum` + lacuna `classe=debito`. Registre também seções do `CLAUDE.md` antigo que você **não** soube classificar.
