---
id: "HARNESS-COBERTURA-FRONT"
tipo: "no"
dominio: "processo"
titulo: "Regras próprias de cobertura do front (my-app): papéis, presença de teste e linhas alteradas"
estado: "planned"
estado_detalhe: "BRIEF escrito em 05/12; forks F-CF-1, F-CF-2 e F-CF-3 pendentes do dono; a fase CF-1 espera o #1523 (E-2) mergeado"
depende_de: ["[[HARNESS]]"]
autorizacao: "dono, 2026-12-04 ~20:15, sobre a L-20261204-214358-4cf7: \"Devemos criar regras próprias para o front\"; dono, 2026-12-05 00:40, turno/dono-2026-12-04.md: \"a maestro despacha o planejador no próximo turno; sai um nó em docs/plano com as regras próprias de cobertura do front. A E-2 segue com o aviso PENDENTE; `@vitest/coverage-v8` continua não aprovado.\" Cobre planejar (nó e BRIEF). Código, dependência e fork esperam o dono"
ancora_sdd: "—"
atualizado: "2026-12-05"
prs: []
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF: implementador Sonnet por fase; harness/gates é vermelho com revisor obrigatório (classe-risco.mjs arquivos, conferido em 05/12)"
write_set: ["harness/gates/front-cobertura.json", "harness/gates/front-papeis.mjs", "harness/gates/front-papeis.test.mjs", "harness/gates/alcance-front.mjs", "harness/gates/alcance-front.test.mjs", "harness/gates/baselines/my-app.sem-teste-direto.json", "harness/gates/baselines/my-app.sem-alcance-de-teste.json", "harness/gates/diff-coverage.mjs", "harness/gates/diff-coverage.test.mjs", "harness/gates/ratchet.mjs", "harness/gates/regras.mjs", "harness/schemas/**", "my-app/vitest.config.ts"]
registros: ["my-app/package.json", "package-lock.json", ".github/workflows/ci.yml"]
---
# HARNESS-COBERTURA-FRONT — Regras próprias de cobertura do front (my-app)

**Estado:** `planned` — BRIEF escrito em 05/12; forks F-CF-1, F-CF-2 e F-CF-3 pendentes do dono; a fase CF-1 espera o #1523 (E-2) mergeado  
**Autorização:** frontmatter.
**Desbloqueia:** —

## Documentos

`docs/operating-manual/HARNESS-COBERTURA-FRONT-brief.md`.

Origem: lacuna `L-20261204-214358-4cf7` (a fase E-2 do [[HARNESS]] mede cobertura das linhas alteradas só no server; no
front imprime `PENDENTE`). Programa: `docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md`, fase E-2, item 7.

## O que o nó entrega

- **Fase CF-1, sem dependência nova:** o front é dividido em papéis (hook, lógica, componente, página). Hook e lógica
  precisam de um teste que os importe sem `vi.mock`; componente e página precisam ser alcançados por algum teste. As
  duas regras entram no ratchet da E-2, com baseline que só encolhe. O que fica de fora (gerado, barril, só tipos, só
  visual) é provado por predicado calculado sobre o arquivo, e não por pasta.
- **Fase CF-2, depende de fork:** porcentagem de cobertura nas linhas alteradas do front, no `diff-coverage` da E-2.

## Forks pendentes do dono

- **F-CF-1:** ferramenta para medir linha no front. Recomendada: esperar o `dependency-auditor` da fase F e propor
  `@vitest/coverage-v8` por ele.
- **F-CF-2:** arquivo antigo sem teste, quando o PR mexe nele. Recomendada: hook e lógica saem do baseline ao serem
  tocados; componente e página, só arquivo novo.
- **F-CF-3:** pisos da porcentagem. Recomendada: duas faixas próprias do front, 90% nos 134 arquivos críticos e 60%
  no resto, as duas em aviso até a primeira medição.

## Ordem

#1523 (E-2) mergeado → CF-1 → respostas aos forks → CF-2. PRs na `integration/harness`.

## Vizinhos

A lacuna `L-20261204-214952-2c3d` (property-based no `my-app`, respondida "Estender") é trabalho separado; toca
`my-app/package.json` e o lockfile, como a CF-2 (BRIEF §9).
