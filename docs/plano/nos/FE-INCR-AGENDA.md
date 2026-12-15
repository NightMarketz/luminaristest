---
id: "FE-INCR-AGENDA"
tipo: "fe"
dominio: "plataforma"
titulo: "Agenda do BotAdmin copiada para o Luminaris"
estado: "planned"
estado_detalhe: "15/12: BRIEF com 7 PRs (PR-0 de servidor, base, calendário, marcar, por profissional, unidade ligada, retirada da tela antiga). F-AG-1 ratificado: página Agenda no menu. Cópia do código do BotAdmin autorizada pelo dono em 15/12. O PR-5 espera as fases A e D do BOTADMIN-SYNC. Sem 'executa'."
depende_de: ["[[ESCALA-BASE]]", "[[BOTADMIN-SYNC]]?", "[[D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES]]"]
autorizacao: "dono, chat, 2026-12-15: \"Vamos copiar a agenda do BotAdmin em código e sincronizar ambas\" e \"Em sistemas que tem o BotAdmin, ele não marca se o BotAdmin cair, caso mudemos isso mudaremos depois.\" Escopo: BRIEF e nota, sem 'executa'"
ancora_sdd: "—"
atualizado: "2026-12-15"
prs: []
write_set: ["docs/accounting/FE-INCR-AGENDA-brief.md", "server/src/features/scheduling/**", "server/src/controllers/schedulingController.ts", "server/src/routes/scheduling.ts", "server/src/routes/docs/scheduling.paths.ts", "my-app/types/contracts/scheduling/**", "my-app/features/agenda/**", "my-app/pages/agenda/**", "my-app/lib/services/agenda.service.ts", "my-app/components/layout/Navbar.tsx", "my-app/public/locales/pt/agenda.json", "my-app/public/locales/en/agenda.json", "my-app/next-i18next.config.js", "my-app/features/dashboard/category-views/planning/**"]
registros: ["server/src/lib/factory.ts", "server/public/openapi.json", "server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts"]
---
# FE-INCR-AGENDA — Agenda do BotAdmin copiada para o Luminaris

**Estado:** `planned` — BRIEF escrito em 15/12; F-AG-1 ratificado; sem `executa`.  
**Autorização:** frontmatter. Cobre o BRIEF e esta nota; não é `executa`.  
**Depende de:** [[ESCALA-BASE]] (leitura da escala, na `main`); pontilhada [[BOTADMIN-SYNC]] (só o PR-5)  
**Desbloqueia:** a marcação pela recepção em unidade ligada ao BotAdmin

## Docs

- [`FE-INCR-AGENDA-brief.md`](../../accounting/FE-INCR-AGENDA-brief.md) — o que se copia, checklist por PR, contratos e critérios
- Decisão: [[D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES]]
