---
id: "HARNESS-COBERTURA-FRONT"
tipo: "no"
dominio: "processo"
titulo: "Regras próprias de cobertura do front (my-app): papéis, presença de teste e linhas alteradas"
estado: "planned"
estado_detalhe: "CF-1 com executa do dono (05/12 11:40), espera o #1523 entrar na integration/harness; forks F-CF-1, F-CF-2 e F-CF-3 ratificados com a opção (a); CF-2 bloqueada até o dependency-auditor da fase F"
depende_de: ["[[HARNESS]]"]
autorizacao: "dono, 2026-12-04 ~20:15, sobre a L-20261204-214358-4cf7: \"Devemos criar regras próprias para o front\"; dono, 2026-12-05 00:40, turno/dono-2026-12-04.md: \"a maestro despacha o planejador no próximo turno; sai um nó em docs/plano com as regras próprias de cobertura do front. A E-2 segue com o aviso PENDENTE; `@vitest/coverage-v8` continua não aprovado.\" Cobre planejar (nó e BRIEF). Dono, 2026-12-05 11:40, chat do Configurador T3, turno/dono-2026-12-05.md, sobre o executa da CF-1 e os forks F-CF-1 a F-CF-3: \"Aprovar as 4 (Recomendado)\" (D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS). Cobre construir a fase CF-1 depois que o #1523 entrar na integration/harness, sem dependência nova. Não cobre merge de PR, instalação nem a fase CF-2"
ancora_sdd: "—"
atualizado: "2026-12-08"
prs: ["#1554"]
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF: implementador Sonnet por fase; harness/gates é vermelho com revisor obrigatório (classe-risco.mjs arquivos, conferido em 05/12)"
write_set: ["harness/gates/front-cobertura.json", "harness/gates/front-papeis.mjs", "harness/gates/front-papeis.test.mjs", "harness/gates/alcance-front.mjs", "harness/gates/alcance-front.test.mjs", "harness/gates/baselines/my-app.sem-teste-direto.json", "harness/gates/baselines/my-app.sem-alcance-de-teste.json", "harness/gates/diff-coverage.mjs", "harness/gates/diff-coverage.test.mjs", "harness/gates/ratchet.mjs", "harness/gates/regras.mjs", "harness/schemas/**", "my-app/vitest.config.ts"]
registros: ["my-app/package.json", "package-lock.json", ".github/workflows/ci.yml"]
---
# HARNESS-COBERTURA-FRONT — Regras próprias de cobertura do front (my-app)

**Estado:** `planned` — CF-1 com executa do dono (05/12 11:40), espera o #1523 entrar na integration/harness; forks F-CF-1, F-CF-2 e F-CF-3 ratificados com a opção (a); CF-2 bloqueada até o dependency-auditor da fase F  
**Autorização:** frontmatter.
**Desbloqueia:** —

## Documentos

`docs/operating-manual/HARNESS-COBERTURA-FRONT-brief.md`.

Decisão: [`D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS.md`](../decisoes/D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS.md) — 05/12, decided: executa
da CF-1 e os três forks com a opção (a).

Origem: lacuna `L-20261204-214358-4cf7` (a fase E-2 do [[HARNESS]] mede cobertura das linhas alteradas só no server; no
front imprime `PENDENTE`). Programa: `docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md`, fase E-2, item 7.

## O que o nó entrega

- **Fase CF-1, sem dependência nova, com executa do dono (05/12):** o front é dividido em papéis (hook, lógica, componente, página). Hook e lógica
  precisam de um teste que os importe sem `vi.mock`; componente e página precisam ser alcançados por algum teste. As
  duas regras entram no ratchet da E-2, com baseline que só encolhe. O que fica de fora (gerado, barril, só tipos, só
  visual) é provado por predicado calculado sobre o arquivo, e não por pasta. Hook e lógica do baseline que tiverem
  linha executável tocada saem do baseline no mesmo PR (F-CF-2).
- **Fase CF-2, bloqueada:** porcentagem de cobertura nas linhas alteradas do front, no `diff-coverage` da E-2. Sem
  executa; espera o F-CF-1 se cumprir.

## Forks ratificados pelo dono (05/12 11:40)

Resposta: "Aprovar as 4 (Recomendado)". As três ficaram na opção (a).

- **F-CF-1 (a):** esperar o `dependency-auditor` da fase F e então propor `@vitest/coverage-v8` por ele. A dependência
  segue não aprovada.
- **F-CF-2 (a):** hook e lógica: tocou linha executável, sai do baseline no mesmo PR; componente e página: só arquivo
  novo.
- **F-CF-3 (a):** 90% em `my-app-critico` e 60% em `my-app`, em faixas próprias do front, em aviso até o dono ver a
  primeira tabela medida.

A resposta não aprova merge de PR (inclusive #1525 e #1523), instalação nem a CF-2 antes de o F-CF-1 se cumprir.

## Ordem

#1523 (E-2) na `integration/harness` → CF-1 → `dependency-auditor` da fase F e a dependência proposta por ele (F-CF-1)
→ CF-2. PRs na `integration/harness`.

## Vizinhos

A lacuna `L-20261204-214952-2c3d` (property-based no `my-app`, respondida "Estender") é trabalho separado; toca
`my-app/package.json` e o lockfile, como a CF-2 (BRIEF §9).
