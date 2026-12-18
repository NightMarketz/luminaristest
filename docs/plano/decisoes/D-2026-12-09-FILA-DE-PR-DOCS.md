---
id: "D-2026-12-09-FILA-DE-PR-DOCS"
tipo: "decisao"
dominio: "processo"
titulo: "Fila de PR de documento: WIP 1 por arquivo quente e destino, TTL 48 h, VERSAO max+1 e consolidação em lote"
estado: "decided"
estado_detalhe: "Revogada em parte: regra 3 (pilha com base declarada); regra vigente em docs/operating-manual/FILA-DE-PR-DOCS.md"
autorizacao: "dono, chat com o Engenheiro Luminaris, 2026-12-09: '1.a 2. não precisa cortar 3. Pode Ratificar'"
atualizado: "2026-12-09"
---
# D-2026-12-09-FILA-DE-PR-DOCS

> Revogada em parte: regra 3 (pilha com base declarada); regra vigente em docs/operating-manual/FILA-DE-PR-DOCS.md

> **Emendada em 11/12/2026** por [D-2026-12-11-FILA-E-FICHA-DE-PR](D-2026-12-11-FILA-E-FICHA-DE-PR.md) §2 e §6: a regra 3 (pilha com base declarada) cai; draft com 7 dias sem commit pode ser fechado pelo robô.

**Estado:** `decided`. Ratifica as regras de [`FILA-DE-PR-DOCS.md`](../../operating-manual/FILA-DE-PR-DOCS.md)
como canônicas para PR que toca arquivo quente. Nó: [`GOV-FILA-DOCS`](../nos/GOV-FILA-DOCS.md).

**Emenda:** OPS-005 em `.claude/skills/_OPERATING-GATES.md` (novo item 9, que aponta para as regras).
Não altera o item 8 (fechar PR só com o dono) nem a mecânica de `VERSAO` em `scripts/lacunas.mjs`.

## 1. Problema medido (2026-12-09)

- PRs de doc travam por conflito em poucos arquivos: `CLAUDE.md` e `GAP-MAP.md` (24 commits/30 d),
  `maestro.md` (19), `_OPERATING-GATES.md` (12), `VERSAO` de `lacunas.mjs` (10).
- Simulação com `consolidar-docs`: os 7 PRs CLEAN da `main` (1424, 1426, 1501, 1539, 1540, 1543, 1545) juntam
  com **0 conflito**. O gargalo atual é merge, não conflito.

## 2. Regras ratificadas

1. **WIP 1 por arquivo quente, por ramo de destino** (`baseRefName`). PR para `integration/*` não ocupa a vaga
   da `main`. O segundo PR para o mesmo destino espera, entra no existente ou vai para draft.
2. **TTL: 48 h ou 20 commits atrás da `main`.** Acima disso: rebase ou lista "consertar ou fechar".
   Fechar, só com o dono.
3. **Pilha só com base declarada** (`Base: #<n>` na descrição e branch base apontando para o PR de baixo).
4. **Doc separado de código.** A feature leva só a linha mínima (ex.: bump de `VERSAO`).
5. **Rebase cedo:** antes de pedir revisão e logo após merge que toque o mesmo arquivo quente.
6. **Acrescentar no fim da seção**, sem reordenar nem reformatar linhas vizinhas.
7. **`VERSAO` monotônica:** em conflito, `VERSAO = max(base, PR) + 1`, no último rebase antes do merge.
8. **Quem abre conta:** rodar `node scripts/fila-docs.mjs` antes de abrir PR em arquivo quente e citar a linha.
   `CHEIO` = só em draft.

## 3. Ferramentas oficiais (só leitura do git)

- `scripts/fila-docs.mjs`: contador por arquivo quente e destino (`--base`, padrão `main`); marca `CHEIO`/`VELHO`;
  `--json` para saída de máquina, `--entrada <arquivo>` para rodar offline.
- `scripts/consolidar-docs.mjs`: simula a junção de N PRs; resolve sozinho união de acréscimos e `VERSAO`
  (max+1); deixa o resto `PENDENTE` com marcadores; escreve só em `--out`. O resultado vira **um PR consolidado**
  aberto por quem tem permissão; os originais fecham com o dono.
- União automática em `docs/plano/decisoes/D-*.md` não dispensa o dono.

## 4. Fases que dependem de outros donos

| Fase | O quê | Dono | Decisão |
|---|---|---|---|
| F2 | Quebrar `maestro.md`, `_OPERATING-GATES.md`, `CLAUDE.md` em índice + arquivos por regra | Dono | **Não fazer.** O consolidador e o WIP por destino bastam; o corte quebraria referências em `classe-risco.mjs`, `session-cost.mjs` e `ci.yml` e arquivo linkado não é auto-carregado |
| F3 | Auto-merge/merge queue para PR só de doc | Engenheiro DevOps | **Opção A:** auto-merge só em `docs/**` e `*.md` fora da faixa do CODEOWNERS; `.claude/**`, `CLAUDE.md`, `.github/**` e `scripts/**` seguem com revisão do dono |
| F4 | Varredura diária de PRs acima do TTL (dias úteis 08:30) | CI Fixer | Texto da rotina pronto; criar só depois que `fila-docs.mjs` e `consolidar-docs.mjs` estiverem na `main`. Sem push, merge ou fechar PR |

## 5. Fora de escopo

- Mudar a mecânica de `VERSAO` em `scripts/lacunas.mjs`.
- Fechar PR sem o dono.
- Incluir `.claude/**` no auto-merge (opção B, recusada).
- Merge driver no `.gitattributes`: o botão de merge do GitHub o ignora; fica opcional, para uso local.
