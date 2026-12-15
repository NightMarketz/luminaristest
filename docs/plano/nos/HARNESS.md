---
id: "HARNESS"
tipo: "no"
dominio: "processo"
titulo: "Linha de produção determinística: motor harness/ (fases P0 a I e J3)"
estado: "inflight"
estado_detalhe: "15/12 (revisão contra a `main`): P0 em `main` (#1512, #1516). As fases C, B, D, E-1, E-2 e CF-1 estão prontas só na `integration/harness`; o dono fechou o PR único (#1582) em 13/12 para refazer em recortes (L-20261215-154207-856e) · Antes — executa do programa inteiro (dono, 03/12); começa pela P0; a lacuna L-20261203-061619-e661 é corrigida antes da fase B"
depende_de: ["[[D-2026-12-02-LINHA-DETERMINISTICA]]"]
autorizacao: "dono, 2026-12-03, questionário (AskUserQuestion) no chat do Configurador T3: alcance do \"executa\" = \"Programa inteiro\" (opção: \"Um \\\"executa\\\" cobre todas as fases do plano; as ações que são só suas continuam parando o avanço.\"), valendo quando os PRs entrarem; coordenação = \"Maestro + eu vigio\"; #1504, #1507 e #1508 = \"Aprovo os três\". Forks F-HAR-1..10 (a) com o ajuste do J3: PRE-ADR-HARNESS §6.1"
ancora_sdd: "—"
atualizado: "2026-12-15"
prs: ["#1512", "#1516", "#1582"]
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF: implementador Sonnet por fase, revisor Opus em cada PR de fase"
write_set: ["scripts/classe-risco.mjs", "scripts/classe-risco.test.mjs", "harness/**", "scripts/worktree-deps.mjs", "scripts/workspace-layout.test.mjs", "scripts/lacunas.mjs", "scripts/lacunas.test.mjs", "scripts/heavy-slot.cjs", "scripts/heavy-slot.test.mjs", ".gitignore", ".claude/prompts/maestro.md", "my-app/.env.example", "my-app/.gitignore", "server/scripts/coverage-gate.js", "server/eslint.config.mjs", "my-app/eslint.config.mjs", "scripts/worktrees-orfas.mjs", "scripts/worktrees-orfas.test.mjs", "scripts/zinc-guard*", ".claude/agents/**", "evidence/**", "scripts/deploy/**", "server/scripts/restore-check.mjs", "server/src/lib/logger.ts", "server/src/app.ts", "server/src/lib/pii/**", "server/src/features/accounting/audit/auditFreeTextMask.ts"]
registros: ["package.json", "package-lock.json", "turbo.json", ".github/workflows/ci.yml", "scripts/classe-risco.mjs"]
---
# HARNESS — Linha de produção determinística: motor harness/ (fases P0 a I e J3)

**Estado:** `inflight` — 15/12 (revisão contra a `main`): P0 em `main` (#1512, #1516). As fases C, B, D, E-1, E-2 e CF-1 estão prontas só na `integration/harness`; o dono fechou o PR único (#1582) em 13/12 para refazer em recortes (L-20261215-154207-856e) · Antes — executa do programa inteiro (dono, 03/12); começa pela P0; a lacuna L-20261203-061619-e661 é corrigida antes da fase B  
**Autorização:** frontmatter.
**Desbloqueia:** —

## Documentos

`docs/adr/PRE-ADR-HARNESS.md`, `docs/adr/ADR-HARNESS.md` e `docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md` (PR #1508).

## Ordem

P0 (PR direto na `main`) → C → B → D → E-1/E-2/E-3 → F → G → H e I; J3 em PR próprio na `main` antes da H.
As ações só do dono (BRIEF §8) e os insumos ausentes (§10) param a fase que os espera.

## Escolhas tomadas

O J3 entra no `write_set` deste nó, porque o fecho (K3) o espera; J1, J2 e J4 ficam em [[HARNESS-LGPD]].
