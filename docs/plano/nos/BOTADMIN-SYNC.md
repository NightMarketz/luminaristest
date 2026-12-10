---
id: "BOTADMIN-SYNC"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Sincronização Luminaris ↔ BotAdmin — cadastros e dias de trabalho dos profissionais para lá, agenda para cá, comandos da tela pelo BotAdmin (BE-INCR-BOTADMIN-SYNC)"
estado: "planned"
estado_detalhe: "03/12 (planejamento): PRE-ADR-INTEGRA-BOTADMIN Accepted, F-IB-1..17 decididos em questionário (D-2026-12-03-BOTADMIN-FORKS); BRIEF BE-INCR-BOTADMIN-SYNC com 36 itens em 5 PRs mais a fase 0 (LGPD). API REST com aviso assinado, sem MCP. Espera a escala na main antes da fase B. Nenhum fork pendente; pedido ao BotAdmin escrito; LGPD (fase 0) não pesquisada. Sem 'executa'."
fecha_regua: false
depende_de: ["[[D-2026-12-03-BOTADMIN-AGENDA]]", "[[D-2026-12-03-BOTADMIN-FORKS]]"]
autorizacao: "dono, chat, 2026-12-03: \"Além disso já planeja como ambos serão sincronizados e como será essa interação, como deixar ambos bem conectados? Via mcp?\". Escopo: planejamento (PRE-ADR + BRIEF + nó), sem 'executa'"
atualizado: "2026-12-03"
prs: []
write_set: ["docs/adr/PRE-ADR-INTEGRA-BOTADMIN.md", "docs/accounting/BE-INCR-BOTADMIN-SYNC-brief.md", "docs/accounting/BE-INCR-BOTADMIN-SYNC-pedido-botadmin.md", "server/src/features/integrations/botadmin/**", "server/src/controllers/BotAdminIntegrationController.ts", "server/src/controllers/__tests__/**", "server/src/routes/botadmin.ts", "server/src/jobs/BotAdminSyncScheduler.ts", "server/src/features/dynamicTables/rules/plugins/AppointmentsPlugin.ts", "server/src/features/dynamicTables/presets/modules/planning/AppointmentsModule.ts", "server/src/features/dynamicTables/presets/modules/core/**", "server/prisma/migrations/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/public/openapi.json", "server/src/features/accounting/audit/auditCanonical.ts", "server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts", "server/test/helpers/db.ts"]
---
# BOTADMIN-SYNC — Luminaris ↔ BotAdmin

**Estado:** `planned` — 03/12 (planejamento): PRE-ADR-INTEGRA-BOTADMIN Accepted, F-IB-1..17 decididos em questionário (D-2026-12-03-BOTADMIN-FORKS); BRIEF BE-INCR-BOTADMIN-SYNC com 36 itens em 5 PRs mais a fase 0 (LGPD). API REST com aviso assinado, sem MCP. Espera a escala na main antes da fase B. Nenhum fork pendente; pedido ao BotAdmin escrito; LGPD (fase 0) não pesquisada. Sem 'executa'.  
**Autorização:** dono, chat, 2026-12-03 (campo `autorizacao`). Cobre só planejamento.
**Depende de:** [[D-2026-12-03-BOTADMIN-AGENDA]], [[D-2026-12-03-BOTADMIN-FORKS]].

## Docs
- [PRE-ADR](../../adr/PRE-ADR-INTEGRA-BOTADMIN.md) — MCP, desenho e decisões.
- [BRIEF](../../accounting/BE-INCR-BOTADMIN-SYNC-brief.md) — checklist, contratos, fases e o pedido ao BotAdmin.
- [Pedido ao BotAdmin](../../accounting/BE-INCR-BOTADMIN-SYNC-pedido-botadmin.md) — a parte do outro projeto, para levar para lá.
- Nó vizinho: ESCALA-BASE (na `integration/escala-base`); fork F-IB-9 e lacuna `L-20261203-134403-acf0`.
