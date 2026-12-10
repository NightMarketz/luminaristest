---
id: "HARNESS-LGPD"
tipo: "no"
dominio: "processo"
titulo: "Fase J (LGPD): J1, J2 e J4 em integration/lgpd"
estado: "planned"
estado_detalhe: "executa dado em 03/12; passa a ready depois da E-2 mergeada e do J3 na main"
depende_de: ["[[D-2026-12-02-LINHA-DETERMINISTICA]]"]
autorizacao: "dono, 2026-12-03, questionário (AskUserQuestion) no chat do Configurador T3: alcance do \"executa\" = \"Programa inteiro\" (opção: \"Um \\\"executa\\\" cobre todas as fases do plano; as ações que são só suas continuam parando o avanço.\"), valendo quando os PRs entrarem; coordenação = \"Maestro + eu vigio\"; #1504, #1507 e #1508 = \"Aprovo os três\". Forks F-HAR-1..10 (a) com o ajuste do J3: PRE-ADR-HARNESS §6.1"
ancora_sdd: "—"
atualizado: "2026-12-03"
prs: []
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF fase J"
write_set: ["server/prisma/schema.prisma", "server/src/lib/logger.ts", "server/src/middleware/**", "server/src/app.ts"]
registros: [".github/workflows/ci.yml"]
---
# HARNESS-LGPD — Fase J (LGPD): J1, J2 e J4 em integration/lgpd

**Estado:** `planned` — executa dado em 03/12; passa a ready depois da E-2 mergeada e do J3 na main
**Autorização:** frontmatter.
**Desbloqueia:** —

## Documentos

`docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md`, fase J (PR #1508). Prazos e bases legais do J2 dependem de validação externa (BRIEF §9).

Irmão: [[HARNESS]].
