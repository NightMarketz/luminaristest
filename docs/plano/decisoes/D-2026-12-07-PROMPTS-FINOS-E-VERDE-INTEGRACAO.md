---
id: "D-2026-12-07-PROMPTS-FINOS-E-VERDE-INTEGRACAO"
tipo: "decisao"
dominio: "processo"
titulo: "Prompts canônicos no Git para rotinas do T3, PR verde sobre integration/* e grade enxuta de 07/12"
estado: "decided"
estado_detalhe: "Revogada em parte: a §2 (grade de horários das rotinas do T3). As 11 rotinas estão desligadas no T3, conferido em 18/12/2026; a tabela fica como registro de 07/12. A §1 vale com duas correções: PR verde com tema só entra com PASS na ponta (`.claude/prompts/merge-do-verde.md:26`; `CLAUDE.md:55`), e quem mergeia o que o robô de merge recusa é o Maestro (`CLAUDE.md`, \"PR, merge e deploy\"); a camada empilhada do 2º ponto fica contra `CLAUDE.md:53` (PR em cima de PR é proibido, também dentro de `integration/*`). Segue valendo: o resto da §1 e a §3 (prompts canônicos no Git)."
autorizacao: "dono, chat com o Configurador T3, 2026-12-07: 'Instalar serviço e reformar tudo (Recomendado)' e 'pode seguir com 2 e 3'"
atualizado: "2026-12-07"
---
# D-2026-12-07-PROMPTS-FINOS-E-VERDE-INTEGRACAO

> Revogada em parte: a §2 (grade de horários das rotinas do T3). As 11 rotinas estão desligadas no T3, conferido em 18/12/2026; a tabela fica como registro de 07/12. A §1 vale com duas correções: PR verde com tema só entra com PASS na ponta (`.claude/prompts/merge-do-verde.md:26`; `CLAUDE.md:55`), e quem mergeia o que o robô de merge recusa é o Maestro (`CLAUDE.md`, "PR, merge e deploy"); a camada empilhada do 2º ponto fica contra `CLAUDE.md:53` (PR em cima de PR é proibido, também dentro de `integration/*`). Segue valendo: o resto da §1 e a §3 (prompts canônicos no Git).

**Estado:** `decided`. Registra formalmente no repositório a reforma operacional aplicada no T3 Code em 07/12/2026 e cria as fontes canônicas no Git para eliminar a deriva entre regras novas e prompts longos colados no banco local do T3.

**Emenda:** [D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO](D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md) (§3.1 linha 8, §4.4 e §9), [D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE](D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md) (§3-B) e passo 2 de `.claude/prompts/maestro.md`. Não conflita com o PR `#1528` (que aplica as respostas de 04/12 ao §8 da `D-2026-12-03`).

## 1. PR verde sobre `integration/*` (caso `#1475`)

- Um PR de classe **verde** (todos os checks verdes, `MERGEABLE`, fora de draft, CI da base atual e sem bloqueio do dono na fila) cuja base é `main` **ou `integration/*`** entra pela rotina **Merge do verde** na própria base de destino, sem esperar o fecho da integração na `main`.
- Se o PR verde sobre `integration/*` tiver camada empilhada em cima, segue a mesma regra do §4.6 da `D-2026-12-03` (trocar a base da camada para a integração e mergear a base com `--merge`).
- A rotina **Merge do lote do dono** já aceita base `main` ou `integration/*` (decisão de 04/12, pergunta 6, emendada no PR `#1528`).

## 2. Grade enxuta das rotinas do T3 (07/12)

| Rotina | Horário | Estado / execução |
|---|---|---|
| Revisor noturno | 02:00 | Ativa (`claudeAgent` / `claude-sonnet-5-5`, worktree) |
| Limpeza de worktrees | 07:00 | Ativa (`antigravity` / `gemini-4-carbon`, pasta principal, `fresh_session` — sem depender da cota `claudeAgent`) |
| Merge do lote do dono | 08:00 | Ativa (`claudeAgent` / `claude-sonnet-5-5`, worktree) |
| Merge do verde | 08:30 e 16:30 | Ativa 2×/dia (rodada das 14:00 removida; 16:00 movida para 16:30) |
| Maestro harness | 09:00, 13:30, 18:00 | Ativa (`claudeAgent` / `claude-sonnet-5-5`, worktree) |
| Revisor do meio-dia | 12:00 | Pausada até `Correção de PR` entrar em operação |
| Correção de PR | 09:00 e 16:30 | Aguardando 1ª execução real limpa da `Limpeza de worktrees` |

## 3. Fontes canônicas no Git (prompts finos no T3)

Para acabar com prompts longos duplicados no SQLite do T3, os textos canônicos das rotinas passam a viver em `origin/main`:

- `.claude/prompts/merge-do-lote.md` → rotina `Merge do lote do dono` (08:00)
- `.claude/prompts/merge-do-verde.md` → rotinas `Merge do verde` (08:30 e 16:30; na rodada das 16:30, a tarefa no T3 adiciona apenas o cabeçalho curto de rodada da tarde)
- `.claude/prompts/limpeza-de-worktrees.md` → rotina `Limpeza de worktrees` (07:00)

Após o merge deste PR na `main`, o Configurador T3 troca os prompts longos no banco do T3 por ponteiros finos que leem o blob de `origin/main` via `git ls-tree` + `git cat-file -p` (mesmo padrão já usado em `Revisor noturno`).
