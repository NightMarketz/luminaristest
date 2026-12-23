---
id: "HARNESS"
tipo: "no"
dominio: "processo"
titulo: "Linha de produção determinística: motor harness/ (P0..E-3 essencial + fatias enxutas F-I e J3)"
estado: "inflight"
estado_detalhe: "23/12: `.env` sintético nas worktrees novas (item 9 da Fase D) no ramo `dev/harness-fase-d-worktree` · Fase D (itens 1 a 6) recortada da `integration/harness` para o ramo `dev/harness-fase-d`, a caminho da `main`; o item 7 (container) fica fora · 22/12 (revisão contra a `main`): as fatias que saíram da `integration/harness` estão entrando direto na `main` em PRs pequenos (#1616 a #1691 e #1724). Faltam a E-3 essencial, as peças restantes do corte de 15/12 e o fecho K3 · Antes — 15/12 (revisão contra a `main`): P0 em `main` (#1512, #1516). As fases C, B, D, E-1, E-2 e CF-1 estão prontas só na `integration/harness`; o dono fechou o PR único (#1582) em 13/12 para refazer em recortes (L-20261215-154207-856e) · 15/12: o dono confirmou o corte e as fatias direto na `main` (D-2026-12-10-HARNESS-RECORTE-ENXUTO §6) e autorizou a Fase C, em curso; falta E-3 essencial, 5 peças e K3 · Antes — executa do programa inteiro (dono, 03/12); começa pela P0; a lacuna L-20261203-061619-e661 é corrigida antes da fase B"
depende_de: ["[[D-2026-12-02-LINHA-DETERMINISTICA]]", "[[D-2026-12-10-HARNESS-RECORTE-ENXUTO]]"]
autorizacao: "dono, 2026-12-03, questionário (AskUserQuestion) no chat do Configurador T3: alcance do \"executa\" = \"Programa inteiro\" (opção: \"Um \\\"executa\\\" cobre todas as fases do plano; as ações que são só suas continuam parando o avanço.\"), valendo quando os PRs entrarem; coordenação = \"Maestro + eu vigio\"; #1504, #1507 e #1508 = \"Aprovo os três\". Forks F-HAR-1..10 (a) com o ajuste do J3: PRE-ADR-HARNESS §6.1. Emenda do dono, 2026-12-10, chat OpenBot (dr eggbot v2): recorte enxuto D-2026-12-10-HARNESS-RECORTE-ENXUTO (mantém E-3 essencial + 5 peças de F-I + J3 + K3; congela os 7 blocos de baixo retorno; desacopla HARNESS-LGPD). Emenda do dono, 2026-12-15 20:36, chat: \"Harness: confirmo o corte, executa o PR de documentos, fatias direto na main.\" Fase C: dono, 2026-12-15, chat: \"Harness Fase C: executa\" (só a Fase C, sem aprovar merge)."
ancora_sdd: "—"
atualizado: "2026-12-23"
prs: ["#1512", "#1516", "#1582", "#1616", "#1618", "#1620", "#1622", "#1623", "#1632", "#1634", "#1646", "#1647", "#1650", "#1651", "#1653", "#1654", "#1656", "#1659", "#1660", "#1662", "#1674", "#1683", "#1691", "#1724"]
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF: implementador Sonnet por fase, revisor Opus em cada PR de fase"
write_set: ["scripts/classe-risco.mjs", "scripts/classe-risco.test.mjs", "harness/**", "scripts/worktree-deps.mjs", "scripts/workspace-layout.test.mjs", "scripts/lacunas.mjs", "scripts/lacunas.test.mjs", "scripts/heavy-slot.cjs", "scripts/heavy-slot.test.mjs", "scripts/paralelo.mjs", ".gitignore", ".claude/prompts/maestro.md", "my-app/.env.example", "my-app/.gitignore", "server/scripts/coverage-gate.js", "server/eslint.config.mjs", "my-app/eslint.config.mjs", "scripts/worktrees-orfas.mjs", "scripts/worktrees-orfas.test.mjs", "scripts/zinc-guard*", ".claude/agents/revisor-independente.md", "evidence/**", "server/src/lib/logger.ts", "server/src/lib/pii/**", "server/src/features/accounting/audit/auditFreeTextMask.ts"]
registros: ["package.json", "package-lock.json", "turbo.json", ".github/workflows/ci.yml", "scripts/classe-risco.mjs"]
---
# HARNESS — Linha de produção determinística: motor harness/ (P0..E-3 essencial + fatias enxutas F-I e J3)

**Estado:** `inflight` — 23/12: `.env` sintético nas worktrees novas (item 9 da Fase D) no ramo `dev/harness-fase-d-worktree` · Fase D (itens 1 a 6) recortada da `integration/harness` para o ramo `dev/harness-fase-d`, a caminho da `main`; o item 7 (container) fica fora · 22/12 (revisão contra a `main`): as fatias que saíram da `integration/harness` estão entrando direto na `main` em PRs pequenos (#1616 a #1691 e #1724). Faltam a E-3 essencial, as peças restantes do corte de 15/12 e o fecho K3 · Antes — 15/12 (revisão contra a `main`): P0 em `main` (#1512, #1516). As fases C, B, D, E-1, E-2 e CF-1 estão prontas só na `integration/harness`; o dono fechou o PR único (#1582) em 13/12 para refazer em recortes (L-20261215-154207-856e) · 15/12: o dono confirmou o corte e as fatias direto na `main` (D-2026-12-10-HARNESS-RECORTE-ENXUTO §6) e autorizou a Fase C, em curso; falta E-3 essencial, 5 peças e K3 · Antes — executa do programa inteiro (dono, 03/12); começa pela P0; a lacuna L-20261203-061619-e661 é corrigida antes da fase B  
**Autorização:** frontmatter.
**Desbloqueia:** —

## Documentos

`docs/adr/PRE-ADR-HARNESS.md`, `docs/adr/ADR-HARNESS.md`, `docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md`
(emendado em 2026-12-10 e 2026-12-15) e [[D-2026-12-10-HARNESS-RECORTE-ENXUTO]].

## Ordem (emendada em 2026-12-10 e 2026-12-15)

1. **Concluídos:** P0, H4, H5 e o `/health` do H6, na `main`; I1, I4 e I5 em `Shared/frota/`.
   Prontos só na `integration/harness`, a levar à `main` uma fase por vez, dividindo a que passar
   de 15 arquivos ou 800 linhas: C → B → D → E-1 → E-2 → CF-1. A Fase C está em curso (C-1: fundação).
2. **Em fechamento:** E-3 essencial (cadeia de suprimento, migração, contrato API/FE; sem a11y, i18n e tokens).
3. **J3** (`server/src/lib/pii/mascara.ts`) e o campo `release` em `server/src/lib/logger.ts` (H6).
4. **Fatias direto na `main`**, cada uma com PR próprio, revisor e aprovação do dono:
   - H2 (`harness/sanitize/`);
   - F2 (`harness/context/montar.ts`);
   - I3 (trava de concorrência no despacho);
   - G1/G3 enxuto (`harness/evidence/compilar.ts` e o aviso `EVIDENCE_READY`);
   - F1 parcial (trava do `revisor-independente` em `**/__adversarial__/**` e Output Envelope JSON).
5. **Fecho (K3), sem PR único:** a prova do BRIEF §6 depois da última fatia e a pausa do harness para
   focar em produto.

As ações só do dono (BRIEF §8) continuam parando o item que as espera.

## Escolhas tomadas

- Os 7 blocos congelados (`F1` 6 subagentes novos, `H3`+`C7` golden tasks/Bancada RS, `I2` p90×1,5, `G4`/`G6`/`G2`, `H1`
  fast-track) ficam fora deste nó ([[D-2026-12-10-HARNESS-RECORTE-ENXUTO]]).
- Também congelados (dono, 15/12): Fase F, itens 7 a 12, e Fase I, item 7. "Golden tasks" sai do K3 enquanto congelado.
- O ramo `integration/harness` fica guardado até a última fatia; apagar só com novo OK do dono.
- O `J3` segue neste nó porque o `H2` depende dele; `J1`, `J2` e `J4` ficam em [[HARNESS-LGPD]], agora desacoplado das
  fases F-I.
