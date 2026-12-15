---
id: "GOV-FILA-DOCS"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Fila de PR de documento: WIP por arquivo quente, TTL, pilha com base declarada e contador read-only"
estado: "inflight"
estado_detalhe: "15/12 (revisão contra a `main`): F1, F5 e F6 em `main` (#1561); F3 parcial; F4 liberada, porque os scripts já estão na `main` · Antes — 09/12: regras ratificadas (D-2026-12-09-FILA-DE-PR-DOCS). F1, F5 e F6 no PR #1561; F2 descartada; F3 (opção A) com o DevOps; F4 espera os scripts na main."
depende_de: []
autorizacao: "dono, chat com o Engenheiro Luminaris, 2026-12-09: 'Pode Ratificar' (D-2026-12-09-FILA-DE-PR-DOCS)"
ancora_sdd: "fora do SDD consolidado (governança de fila de PR)"
atualizado: "2026-12-15"
perfil_previsto: "sonnet-medio"
perfil_evidencia: "só doc + 1 script read-only com teste de função pura"
write_set: ["docs/operating-manual/FILA-DE-PR-DOCS.md", "docs/plano/nos/GOV-FILA-DOCS.md", ".claude/skills/_OPERATING-GATES.md", "scripts/fila-docs.mjs", "scripts/fila-docs.test.mjs", "scripts/consolidar-docs.mjs", "scripts/consolidar-docs.test.mjs", "docs/plano/decisoes/D-2026-12-09-FILA-DE-PR-DOCS.md"]
registros: []
prs: ["#1561"]
---
# GOV-FILA-DOCS — Fila de PR de documento

**Estado:** `inflight` — 15/12 (revisão contra a `main`): F1, F5 e F6 em `main` (#1561); F3 parcial; F4 liberada, porque os scripts já estão na `main` · Antes — F1, F5 e F6 no PR #1561; F2 descartada; F3 com o DevOps; F4 espera os scripts na `main`.
**Autorização:** [`D-2026-12-09-FILA-DE-PR-DOCS`](../decisoes/D-2026-12-09-FILA-DE-PR-DOCS.md) (ratificada pelo dono em 09/12).
**Depende de:** nada.
**Âncora no SDD consolidado:** fora do SDD consolidado.

## Contexto

PRs de doc travam por conflito em poucos arquivos comuns (`CLAUDE.md` e `GAP-MAP.md` 24 commits/30 d,
`maestro.md` 19, `_OPERATING-GATES.md` 12, `VERSAO` de `lacunas.mjs` 10). Regras em
[`FILA-DE-PR-DOCS.md`](../../operating-manual/FILA-DE-PR-DOCS.md).

## Fases

- **F1 — texto da regra.** `FILA-DE-PR-DOCS.md` + item 9 do OPS-005 + linha no Mapa regra → enforcement.
- **F2 — quebrar arquivos quentes.** Descartada pelo dono em 09/12: o consolidador e o WIP por destino bastam.
- **F3 — auto-merge/merge queue para PR só de doc.** Opção A: só `docs/**` e `*.md` fora da faixa do CODEOWNERS;
  `.claude/**`, `CLAUDE.md`, `.github/**` e `scripts/**` seguem com o dono. Implementação: Engenheiro DevOps.
- **F4 — varredura diária.** Rotina do CI Fixer (dias úteis 08:30): rebase ou "consertar ou fechar" para PR acima
  do TTL. Criar depois que `fila-docs.mjs` e `consolidar-docs.mjs` estiverem na `main`.
- **F5 — contador.** `scripts/fila-docs.mjs` (read-only) imprime PRs por arquivo quente e idade; `OCUPADO`/`CHEIO`/`VELHO`.
  Conta por ramo de destino (`--base`, padrão `main`).
- **F6 — consolidador.** `scripts/consolidar-docs.mjs` simula a junção de N PRs, resolve sozinho a união de
  acréscimos e o `VERSAO` (max+1), marca o resto como pendente e escreve os arquivos + `RELATORIO.md` em `--out`.

## Critérios de aceite (DoR)

1. **Dado** dois PRs abertos fora de draft que tocam o mesmo arquivo quente, **quando** rodar
   `node scripts/fila-docs.mjs`, **então** a linha do arquivo sai com `CHEIO` e os dois números de PR.
2. **Dado** um PR que toca arquivo quente aberto há mais de 48 h, **quando** rodar o contador, **então** ele sai
   marcado `VELHO`.
3. **Dado** um PR em draft, **quando** rodar o contador, **então** ele não conta para o WIP.
4. **Dado** o contador, **quando** ele rodar, **então** ele não escreve nada no GitHub nem no disco (só lê).
5. **Dado** um PR para `integration/*`, **quando** rodar o contador sem `--base`, **então** ele não conta para a `main`.
6. **Dado** dois PRs que acrescentam no mesmo bloco e sobem `VERSAO`, **quando** rodar `consolidar-docs`,
   **então** sai `LIMPO` com as duas linhas e `VERSAO = max+1`, e HEAD, refs e worktree não mudam.
7. **Dado** dois PRs que reescrevem a mesma linha, **quando** rodar `consolidar-docs`, **então** ele sai com `1`,
   o arquivo fica com marcadores e o relatório diz `PENDENTE`.

## Fora de escopo

- Mudar a mecânica de `VERSAO` em `scripts/lacunas.mjs` (continua monotônica; conflito resolve com max+1).
- Fechar PR sem o dono.
