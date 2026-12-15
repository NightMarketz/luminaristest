---
id: "FE-INCR-ESCALA"
tipo: "fe"
dominio: "pessoal"
titulo: "Tela da escala: grade e exceções"
estado: "planned"
estado_detalhe: "15/12: BRIEF com 3 PRs (PR-0 de servidor, grade, exceções); forks respondidos. O encaixe foi para o FE-INCR-AGENDA. Sem 'executa'."
depende_de: ["[[ESCALA-BASE]]"]
autorizacao: "dono, chat, 2026-12-15: \"Sim, as telas\", em resposta a \"Começo planejando as telas que faltam?\". Escopo: BRIEF e nota, sem 'executa'; forks ratificados no mesmo dia (D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES)"
ancora_sdd: "—"
atualizado: "2026-12-15"
prs: []
write_set: ["docs/accounting/FE-INCR-ESCALA-brief.md", "my-app/pages/pessoal/**", "my-app/features/pessoal/**", "my-app/components/layout/Navbar.tsx", "my-app/public/locales/pt/pessoal.json", "my-app/public/locales/en/pessoal.json", "my-app/next-i18next.config.js", "my-app/lib/services/scheduling.service.ts", "my-app/types/contracts/scheduling/**", "my-app/features/dashboard/category-views/planning/InternalPlanningView.tsx", "server/src/features/scheduling/**", "server/src/controllers/schedulingController.ts", "server/src/routes/scheduling.ts", "server/src/features/dynamicTables/services/DynamicTableService.ts"]
registros: ["server/src/lib/factory.ts", "server/public/openapi.json", "server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts"]
---
# FE-INCR-ESCALA — Tela da escala: grade e exceções

**Estado:** `planned` — 15/12: BRIEF com 3 PRs (PR-0 de servidor, grade, exceções); forks respondidos. O encaixe foi para o FE-INCR-AGENDA. Sem 'executa'.  
**Autorização:** frontmatter. Cobre o BRIEF e esta nota; não é `executa`.  
**Depende de:** [[ESCALA-BASE]] (PR-0 a PR-3 na `main`)  
**Desbloqueia:** o uso da escala por quem não abre a tabela genérica

## Docs

- [`FE-INCR-ESCALA-brief.md`](../../accounting/FE-INCR-ESCALA-brief.md) — checklist por PR, contratos, bordas e critérios de aceite
- Decisão: [[D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES]]
