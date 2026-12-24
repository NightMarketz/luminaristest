---
id: "AGENDA-FISCAL"
tipo: "fe"
dominio: "fiscal"
titulo: "Calendário fiscal: aba com as obrigações do ano, prazo, pendências e ações, configurações do ciclo e confirmação da apuração"
estado: "planned"
estado_detalhe: "24/12: BRIEF com 6 PRs (1 de servidor, 5 de tela); 4 forks ratificados no mesmo dia. Espera as fatias 3a a 4h do CICLO-FISCAL; o PR-4 espera também a correção da lacuna L-20261224-111244-6c11. Sem 'executa'."
depende_de: ["[[D-2026-12-24-AGENDA-FISCAL]]", "[[CICLO-FISCAL]]", "[[X13]]", "[[X7]]", "[[X8]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. Dono, chat, 2026-12-24: \"Sim, planejar\", em resposta a \"Escrevo o plano da tela do calendário fiscal?\". Cobre o BRIEF e esta nota; forks ratificados no mesmo dia (D-2026-12-24-AGENDA-FISCAL)"
ancora_sdd: "—"
atualizado: "2026-12-24"
prs: []
perfil_previsto: "sonnet-medio"
perfil_evidencia: "telas sobre rotas prontas e forks ratificados; o PR-1 (servidor), o PR-5 e o PR-6 mexem em apuração: opus-medio e revisor obrigatório"
write_set: ["docs/accounting/FE-INCR-AGENDA-FISCAL-brief.md", "server/src/features/accounting/services/ComplianceCycleService.ts", "server/src/jobs/ComplianceCycleScheduler.ts", "server/src/features/accounting/dtos/ComplianceCycleDto.ts", "server/src/features/accounting/dtos/__tests__/taxObligationsI18n.test.ts", "server/src/controllers/complianceCycleController.ts", "server/src/routes/taxObligations.ts", "server/src/routes/docs/accounting.tax-obligations.paths.ts", "my-app/features/accounting/components/calendarioFiscal/**", "my-app/features/accounting/components/apuracao/**", "my-app/features/accounting/components/TaxAssessmentPanel.tsx", "my-app/features/accounting/hooks/useCalendarioFiscal.ts", "my-app/features/accounting/hooks/useCicloConfig.ts", "my-app/features/accounting/lib/paises/br/obrigacoes.ts", "my-app/features/accounting/lib/companyFiscalProfileForm.ts", "my-app/lib/services/taxObligations.service.ts", "my-app/lib/services/companyFiscalProfile.service.ts", "my-app/lib/services/taxAssessments.service.ts", "my-app/features/accounting/AccountingView.tsx", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json"]
registros: ["server/public/openapi.json", "server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts"]
---
# AGENDA-FISCAL — aba "Calendário fiscal" e configurações do ciclo

**Estado:** `planned` — 24/12: BRIEF com 6 PRs (1 de servidor, 5 de tela); 4 forks ratificados no mesmo dia. Espera as fatias 3a a 4h do CICLO-FISCAL. Sem 'executa'.  
**Autorização:** frontmatter. Cobre o BRIEF e esta nota; não é `executa`.  
**Depende de:** [[CICLO-FISCAL]] (rotas e campos das fatias 3a a 4h), [[X13]], [[X7]], [[X8]]  
**Desbloqueia:** ver, configurar e concluir as obrigações do ano pela tela

Não confundir com [[FE-INCR-AGENDA]], a agenda de clientes.

## Docs

- [`FE-INCR-AGENDA-FISCAL-brief.md`](../../accounting/FE-INCR-AGENDA-FISCAL-brief.md) — checklist por PR, contratos, bordas e critérios de aceite
- Decisão: [[D-2026-12-24-AGENDA-FISCAL]]
- Origem: régua F de [[D-2026-10-20-COMPLEMENTO-FIN-CTB-FIS]] e lacuna `L-20261224-111322-8764`
