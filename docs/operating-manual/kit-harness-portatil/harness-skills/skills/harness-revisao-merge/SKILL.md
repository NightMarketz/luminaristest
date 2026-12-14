---
name: harness-revisao-merge
description: Instala revisão independente e merge por risco — `REVIEW.md`, revisor sem acesso ao transcript (PASS/FAIL/BLOCKED, ≤ N rodadas), `classe-risco` (caminhos vermelhos × verdes), tabela de decisão de merge, corpo-padrão do PR e hook pre-push. Use ao definir quem pode mergear o quê, quando exigir revisor, ou quando PR de agente vai para a main sem olho independente. Triggers "revisão independente", "regras de merge", "quais PRs mergeiam sozinhos", "classe de risco do PR", "REVIEW.md", "revisor de PR".
---

# harness-revisao-merge (camadas L10–L11)

Princípios: **PASS de quem implementou não vale**; **risco decide o caminho, não a vontade**; **todo PR sai de cada rodada com um próximo passo e um responsável**. `<H>` = pasta `_harness`.

## Entradas do config
`red_paths[]` (`{glob, motivo, texto?, lote?}`), `fluxo.{merge, revisao.max_rodadas, nivel}`, `risco.*`, `convencoes.branch_base`, `variaveis` (MAX_RODADAS, LIMITE_LOTE, OWNER).

## Passos
1. **`classe-risco`** (N2+): `scripts/classe-risco.mjs` vem do `instalar-gates` (N2+). Modos: `pr <n>` (usa `gh`), `arquivos <...>`, `stdin`. Lê `red_paths` do config. Saída:
   `verde` ou `vermelho · revisor: obrigatório|não (só texto) · lote: sim|não (entra com revisor PASS)`. Exit 0 (classificou) · 2 (uso).
2. **Caminhos vermelhos**: valide a lista com o dono (`motor-de-decisao §2`). `texto: true` → só `.md`; dispensa revisor independente mas **não** dispensa humano. `lote: sempre` → o merge é decisão do dono; `lote: nao` → entra com revisor PASS.
3. **Tabela de merge** (cole no `CLAUDE.md`/prompt do maestro, parametrizada — `templates/prompts/maestro.md.tpl` passo 2):
   | Classe | Revisor | Checks | Ação |
   |---|---|---|---|
   | verde | — | verdes + MERGEABLE + fora de draft | merge squash (N2+ automático se `merge.automatico_verde`) |
   | vermelho · só texto · lote:sim | não | — | lote do dono |
   | vermelho · lote:sim | PASS/FAIL/sem | — | lote do dono, com o veredito |
   | vermelho · lote:não | PASS sem achado `A` | verdes | merge squash |
   | vermelho · lote:não | FAIL | — | correção; nova rodada |
   | vermelho · lote:não | sem bloco | — | aguarda a janela |
   | vermelho · lote:não | `MAX_RODADAS` rodadas sem PASS | — | "repensar a abordagem" → `planejador` |
   | linha ilegível | — | — | **lote** (em dúvida, vermelho) |
   Fora do maestro, **nenhuma sessão mergeia, nem verde** (N3). Em N1–N2 o dono mergeia, mas lê a mesma tabela.
4. **Revisor independente** (`.claude/agents/revisor-independente.md`, da `harness-papeis-sessoes`): recebe **BRIEF + SHA**, nunca a conversa do implementador.
   **Ordem obrigatória**: (1) invariantes do BRIEF **antes** de ler o diff; (2) roda a "máquina" (testes, gate) e **sabota** um caso; (3) só então lê o diff. Reporta só **corretude e requisito declarado**.
   Formato de saída fixo: `## #<n> · <SHA> · rodada <k> · PASS|FAIL|BLOCKED` + achados `A` (bloqueia) / `P` (pré-existente → caixa) / `M` (melhoria → caixa) + exit codes.
   Rodadas ≤ `MAX_RODADAS` (3); PR grande: fatias de ≤ 4 commits + **uma passada integrada**; re-revisão só do que mudou desde o SHA anterior.
5. **`REVIEW.md`** (raiz): `renderizar` de `REVIEW.md.tpl` — o que cobrar, o que ignorar (estilo que o lint cobre), severidades. É lido por humano **e** pelo revisor.
6. **Corpo-padrão do PR**: `corpo-do-pr.md.tpl` → `.github/pull_request_template.md`: objetivo, `Escolhas tomadas` (rotina decidida), `Fora de escopo`, `Lacunas` (ids), próximo passo + responsável, evidência (comando e saída), classe de risco.
7. **Hook pre-push** (da `harness-ci-cd`): roda `classe-risco arquivos <diff>`; se vermelho, lembra o revisor e **roda** typecheck + arquitetura + testes com escopo antes de subir.
8. **Limite de revisão (anti ping-pong)**: passou de 2 rodadas de comentários **humanos** sem convergência → trave os comentários escritos e escale ao dono para decisão direta.
9. **Contador de desfechos**: registre, por PR, `PASS|FAIL|BLOCKED` e rodadas, para medir se o revisor acha algo (revisor que nunca reprova é teatro — meta de auditoria).

## Saída
`scripts/classe-risco.mjs`, `REVIEW.md`, `.github/pull_request_template.md`, tabela de merge no `CLAUDE.md`, `red_paths` no config.

## Verificação (binária)
- [ ] `node scripts/classe-risco.mjs arquivos <arquivo de caminho vermelho>` → contém `vermelho`.
- [ ] `node scripts/classe-risco.mjs arquivos README-qualquer.txt` → `verde` (e não casa nenhum glob).
- [ ] Caminho `texto: true` + `.md` → `revisor: não (só texto)`; o mesmo glob com `.ts` → `revisor: obrigatório`.
- [ ] Revisor: `grep -E '^tools:' .claude/agents/revisor-independente.md` não contém `Edit|Write`.
- [ ] Revisor **achou** algo num PR sabotado (teste prático: plante um bug, rode a revisão, espere FAIL) `[V]` ou fica declarado `[P]` até o 1º PR real.

## Lacunas
Caminho vermelho sem oráculo (ninguém sabe validar) → lacuna `classe=fork`, `dominio=<crítico>`, `impacto=G1`. PR antigo sem desfecho; achados `P/M` do revisor → `lacunas.mjs add` (o revisor devolve, quem despacha registra).
