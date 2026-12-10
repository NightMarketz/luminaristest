---
id: "HARNESS-LGPD"
tipo: "no"
dominio: "processo"
titulo: "Fase J (LGPD): J1, J2 e J4 em integration/lgpd"
estado: "planned"
estado_detalhe: "desacoplado das fases F-I do HARNESS (D-2026-12-10); entra como produto/compliance em integration/lgpd assim que J3 entrar na main"
depende_de: ["[[D-2026-12-02-LINHA-DETERMINISTICA]]", "[[D-2026-12-10-HARNESS-RECORTE-ENXUTO]]"]
autorizacao: "dono, 2026-12-03, questionário (AskUserQuestion) no chat do Configurador T3: executa do programa inteiro. Emenda do dono, 2026-12-10 (D-2026-12-10-HARNESS-RECORTE-ENXUTO): desacoplado das fases F-I do HARNESS para rodar como trabalho normal de produto/compliance assim que J3 entrar na main"
ancora_sdd: "—"
atualizado: "2026-12-10"
prs: []
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF fase J"
write_set: ["server/prisma/schema.prisma", "server/src/lib/logger.ts", "server/src/middleware/**", "server/src/app.ts"]
registros: [".github/workflows/ci.yml"]
---
# HARNESS-LGPD — Fase J (LGPD): J1, J2 e J4 em integration/lgpd

**Estado:** `planned` — desacoplado das fases F-I do HARNESS (D-2026-12-10); entra como produto/compliance em integration/lgpd assim que J3 entrar na main  
**Autorização:** frontmatter.
**Desbloqueia:** —

## Documentos

`docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md`, fase J (PR #1508) e
[[D-2026-12-10-HARNESS-RECORTE-ENXUTO]]. Prazos e bases legais do J2 dependem de validação externa (BRIEF §9).

Irmão: [[HARNESS]] (não espera mais o fecho das fases F-I, apenas o PR do `J3` na `main`).
