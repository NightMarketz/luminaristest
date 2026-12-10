---
id: "HARNESS"
tipo: "no"
dominio: "processo"
titulo: "Linha de produção determinística: motor harness/ (P0..E-3 essencial + lote enxuto F-I e J3)"
estado: "ready"
estado_detalhe: "emendado em 10/12 (D-2026-12-10-HARNESS-RECORTE-ENXUTO): P0..E-2 e CF-1 prontos; falta E-3 essencial, lote enxuto de 5 peças (J3+H2+logger H6, F2, I3, G1/G3 enxuto, F1 revisor/envelope) e Fecho K3; 7 blocos de F-I congelados"
depende_de: ["[[D-2026-12-02-LINHA-DETERMINISTICA]]", "[[D-2026-12-10-HARNESS-RECORTE-ENXUTO]]"]
autorizacao: "dono, 2026-12-03, questionário (AskUserQuestion) no chat do Configurador T3: alcance do \"executa\" = \"Programa inteiro\", coordenação = \"Maestro + eu vigio\"; forks F-HAR-1..10 (a) com ajuste J3 (PRE-ADR-HARNESS §6.1). Emenda do dono, 2026-12-10, chat OpenBot (dr eggbot v2): recorte enxuto D-2026-12-10-HARNESS-RECORTE-ENXUTO (mantém E-3 essencial + 5 peças de F-I + J3 + K3; congela os 7 blocos de baixo retorno; desacopla HARNESS-LGPD)"
ancora_sdd: "—"
atualizado: "2026-12-10"
prs: ["#1512", "#1513", "#1515", "#1519", "#1523"]
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF: implementador Sonnet por fase, revisor Opus em cada PR de fase"
write_set: ["scripts/classe-risco.mjs", "scripts/classe-risco.test.mjs", "harness/**", "scripts/worktree-deps.mjs", "scripts/workspace-layout.test.mjs", "scripts/lacunas.mjs", "scripts/lacunas.test.mjs", "scripts/heavy-slot.cjs", "scripts/heavy-slot.test.mjs", "scripts/paralelo.mjs", ".gitignore", ".claude/prompts/maestro.md", "my-app/.env.example", "my-app/.gitignore", "server/scripts/coverage-gate.js", "server/eslint.config.mjs", "my-app/eslint.config.mjs", "scripts/worktrees-orfas.mjs", "scripts/worktrees-orfas.test.mjs", "scripts/zinc-guard*", ".claude/agents/**", "evidence/**", "scripts/deploy/**", "server/scripts/restore-check.mjs", "server/src/lib/logger.ts", "server/src/app.ts", "server/src/lib/pii/**", "server/src/features/accounting/audit/auditFreeTextMask.ts", ".worktreeinclude", "scripts/session-start-deps.mjs", "scripts/worktree-deps.test.mjs"]
registros: ["package.json", "package-lock.json", "turbo.json", ".github/workflows/ci.yml", "scripts/classe-risco.mjs"]
---
# HARNESS — Linha de produção determinística: motor harness/ (P0..E-3 essencial + lote enxuto F-I e J3)

**Estado:** `ready` — emendado em 10/12 (D-2026-12-10-HARNESS-RECORTE-ENXUTO): P0..E-2 e CF-1 prontos; falta E-3 essencial, lote enxuto de 5 peças (J3+H2+logger H6, F2, I3, G1/G3 enxuto, F1 revisor/envelope) e Fecho K3; 7 blocos de F-I congelados  
**Autorização:** frontmatter.
**Desbloqueia:** —

## Documentos

`docs/adr/PRE-ADR-HARNESS.md`, `docs/adr/ADR-HARNESS.md`, `docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md`
(emendado em 2026-12-10) e [[D-2026-12-10-HARNESS-RECORTE-ENXUTO]].

## Ordem (emendada em 2026-12-10)

1. **Concluídos:** `P0` (`main`) → `C` → `B` → `D` → `E-1` → `E-2` → `CF-1` (`integration/harness`); `H4`, `H5` e `/health`
   do `H6` (já na `main`); `I1`, `I4` e `I5` (já operam em `Shared/frota/`).
2. **Em fechamento:** `E-3` essencial (cadeia de suprimento, migração, contrato API/FE; sem perfumaria a11y/i18n/tokens).
3. **PR próprio na `main`:** `J3` (`server/src/lib/pii/mascara.ts`) + `release` em `server/src/lib/logger.ts` (`H6`).
4. **Lote enxuto final na `integration/harness` (5 peças):** `H2` (`harness/sanitize/`), `F2` (`harness/context/montar.ts`),
   `I3` (trava de concorrência no despacho), `G1`/`G3` enxuto (`harness/evidence/compilar.ts` + aviso `EVIDENCE_READY`) e
   `F1` parcial (trava do `revisor-independente` em `**/__adversarial__/**` + Output Envelope JSON).
5. **Fecho (`K3`):** `integration/harness` → `main` e pausa do harness para focar em produto.

As ações só do dono (BRIEF §8) continuam parando o item que as espera.

## Escolhas tomadas

- Os 7 blocos congelados (`F1` 6 subagentes novos, `H3`+`C7` golden tasks/Bancada RS, `I2` p90×1,5, `G4`/`G6`/`G2`, `H1`
  fast-track) ficam fora deste nó ([[D-2026-12-10-HARNESS-RECORTE-ENXUTO]]).
- O `J3` segue neste nó porque o `H2` depende dele; `J1`, `J2` e `J4` ficam em [[HARNESS-LGPD]], agora desacoplado das
  fases F-I.
