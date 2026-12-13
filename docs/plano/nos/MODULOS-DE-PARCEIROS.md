---
id: "MODULOS-DE-PARCEIROS"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Módulos de parceiros certificados — cobrança da assinatura (Asaas/Stripe), telas declarativas, API /v1 com token de módulo, runtime isolado com autoheal, kit de parceiro e repasse por fatura paga"
estado: "planned"
estado_detalhe: "12/12: PRE-ADR Accepted (F-MP-1..14 ratificados por questionário; F-MP-7 = só PJ e F-MP-14 = mesma VPS, ambos contra a recomendação) e BRIEF escrito (docs/accounting/BE-INCR-MODULOS-DE-PARCEIROS-brief.md, fases E0..E7 + E5a, 70 itens); forks F-MP-15..28 do BRIEF ratificados em 12/12 (F-MP-24 = acesso por papel e F-MP-28 = mantém 08/12, contra a recomendação); F-MP-29 = núcleo todo incluso. Nenhum fork pendente; E7.6 depende do nó de usuários do tenant (lacuna L-20261212-202114-f7b2); sem 'executa', sem código · 12/12: fase E5a (porta de entrada do programa: candidatura, triagem, certificação, kit revogável, piloto) acrescentada a pedido do dono ('Sim, acrescentar'), lacuna L-20261212-160238-065a · 12/12: fase E7 (construção guiada do ERP: catálogo único para a IA, preço, consentimento, instalação tolerante, telas por função, guia contínuo, limite contábil, caminho sem preset) acrescentada a pedido do dono, lacuna L-20261212-160824-e190"
depende_de: ["[[D-2026-12-12-MODULOS-DE-PARCEIROS]]", "[[BUILDER-VERTICAIS]]", "[[MODULE-BOUNDARIES]]?"]
autorizacao: "dono, chat, 2026-12-12: decisões MP-1..12 e 'pode já desenhar' (PRE-ADR) · dono, questionário, 2026-12-12, na sessão de planejamento aberta pela sessão 'custom-systems-level': F-MP-1..14 ratificados e leitura do agente confirmada ('Confirmo as 5'); F-MP-9: '(a) Incremental E0..E6 (Recomendado)' — um nó, 'executa' por fase. Cobre o PRE-ADR, esta nota e o BRIEF (só docs); não é 'executa' de fase nenhuma"
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF §8: E0, E3, E4 e E6 opus-medio (dinheiro com webhook e concorrência; token e escopo por campo; isolamento na mesma VPS; rateio e carência); E1, E2, E5, E5a e E7 sonnet-alto (E7.4 opus-medio)"
atualizado: "2026-12-12"
prs: []
write_set: ["docs/adr/PRE-ADR-MODULOS-DE-PARCEIROS.md", "docs/accounting/modulos-de-parceiros/*.md", "server/src/features/billing/**", "server/src/features/guide/**", "server/src/features/moduleCatalog/**", "server/src/features/interview/**", "server/src/features/onboarding/**", "server/src/features/dynamicTables/services/ModuleInstallService.ts", "server/src/controllers/guideController.ts", "server/src/routes/guide.ts", "server/src/controllers/interviewController.ts", "server/src/controllers/dashboardController.ts", "my-app/features/interview/**", "my-app/features/guide/**", "server/src/features/screens/**", "server/src/features/partnerApi/**", "server/src/features/moduleRuntime/**", "server/src/features/partners/**", "server/src/features/dynamicTables/services/PresetSyncService.ts", "server/src/features/dynamicTables/services/TableStructureService.ts", "server/src/features/dynamicTables/validation/SchemaValidator.ts", "server/src/features/dynamicTables/presets/modules/**", "server/src/controllers/billingController.ts", "server/src/controllers/screensController.ts", "server/src/controllers/dynamicTableStructureController.ts", "server/src/controllers/v1/**", "server/src/controllers/partnersController.ts", "server/src/controllers/platformModulesController.ts", "server/src/middleware/billingAccessGuard.ts", "server/src/middleware/moduleTokenAuth.ts", "server/src/routes/billing.ts", "server/src/routes/screens.ts", "server/src/routes/dynamic-tables.ts", "server/src/routes/v1/**", "server/src/routes/partners.ts", "server/src/routes/platform-modules.ts", "server/src/jobs/BillingCycleScheduler.ts", "server/src/jobs/BillingDunningScheduler.ts", "server/src/jobs/OutboxRelayScheduler.ts", "server/src/jobs/ModuleHealthScheduler.ts", "server/src/jobs/PartnerRightsScheduler.ts", "server/src/jobs/PayoutReleaseScheduler.ts", "server/src/jobs/PartnerApplicationMirrorScheduler.ts", "server/src/controllers/partnerApplicationsController.ts", "server/src/routes/partner-applications.ts", "my-app/pages/partners/**", "server/src/jobs/billingPlanCli.ts", "server/prisma/migrations/**", "services/module-supervisor/**", "partner-kit/**", "my-app/features/screens/**", "my-app/features/billing/**", "my-app/features/partners/**", "my-app/features/dashboard/category-views/kanban/**", "my-app/pages/dashboard/index.tsx", "my-app/pages/billing/**", "my-app/pages/modules/**", "my-app/pages/platform/**", "my-app/public/locales/en/**", "my-app/public/locales/pt/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/app.ts", "server/src/features/accounting/audit/auditCanonical.ts", "server/src/middleware/auth.ts", "server/src/config/env.ts"]
---
# MODULOS-DE-PARCEIROS — Módulos de parceiros certificados

**Estado:** `planned` — 12/12: PRE-ADR Accepted (F-MP-1..14 ratificados por questionário; F-MP-7 = só PJ e F-MP-14 = mesma VPS, ambos contra a recomendação) e BRIEF escrito (fases E0..E7 + E5a, 70 itens); forks F-MP-15..28 do BRIEF ratificados em 12/12 (F-MP-24 = acesso por papel e F-MP-28 = mantém 08/12, contra a recomendação); F-MP-29 = núcleo todo incluso. Nenhum fork pendente; E7.6 depende do nó de usuários do tenant (lacuna L-20261212-202114-f7b2); sem 'executa', sem código · 12/12: fase E5a (porta de entrada do programa: candidatura, triagem, certificação, kit revogável, piloto) acrescentada a pedido do dono ('Sim, acrescentar'), lacuna L-20261212-160238-065a  
**Autorização:** frontmatter. Cobre o PRE-ADR, esta nota e o BRIEF; código só com `executa` por fase (F-MP-9).  
**Depende de:** [[D-2026-12-12-MODULOS-DE-PARCEIROS]], [[BUILDER-VERTICAIS]], [[MODULE-BOUNDARIES]] (pontilhada: as features novas nascem com `public/`)  
**Relação com [[P5]]:** este nó concretiza a parte "API pública/webhooks" e o catálogo de módulos do P5; o marketplace de
presets do P5 segue `deferred`.

## Docs

- [`PRE-ADR-MODULOS-DE-PARCEIROS.md`](../../adr/PRE-ADR-MODULOS-DE-PARCEIROS.md) — 12/12, **Accepted**: peças, ciclo de
  vida, dinheiro; forks F-MP-1..14 ratificados (§8)
- [`D-2026-12-12-MODULOS-DE-PARCEIROS.md`](../decisoes/D-2026-12-12-MODULOS-DE-PARCEIROS.md) — decisões MP-1..12 do dono,
  leitura do agente confirmada e respostas literais do questionário (§4)
- `BE-INCR-MODULOS-DE-PARCEIROS-brief.md`, dividido por fase em `docs/accounting/modulos-de-parceiros/` (#1592 a #1597) — 12/12: BRIEF por
  fase E0..E6 com contratos, models, DoR, gates, tamanho e write-set
- dossiê `repasse-dev-modulo-parceiro/relatorio.md`, fora do repo (cópia local) — base fiscal do F-MP-7

## O que é

Dois caminhos para sistema custom, com o mesmo vocabulário de tela declarativa: (1) dev certificado (PJ) publica módulo
que roda isolado em contêiner nosso e fala com o Luminaris só pela API `/v1` com escopo por tabela e campo; (2) a
empresa monta telas com IA a partir do catálogo de blocos. O módulo é adicional na fatura da assinatura (Asaas; Stripe no
internacional); o dev recebe percentual do adicional pago, líquido da taxa, depois da carência.

## Fases (F-MP-9 a)

| Fase | Entrega | Vale sem parceiro? | Forks que travam |
|---|---|---|---|
| E0 | Cobrança da assinatura base (fatura nossa, Asaas por interface) | Sim | — (F-MP-29 a: núcleo incluso) |
| E1 | Tela declarativa + catálogo de blocos + menu por registro; Kanban reescrito | Sim | — |
| E2 | Rotas de estrutura de tabela + sync completo (F-BV-7) | Sim | F-MP-15 |
| E3 | API `/v1`, token de módulo com escopos, eventos de saída | Parcial | — |
| E4 | Runtime isolado + autoheal + painel | Não | F-MP-16 |
| E5 | Kit de parceiro + submissão + catálogo | Não | — |
| E5a | Porta de entrada: candidatura (landing → API pública, espelho no CRM da plataforma), triagem, adesão com termos, kit público + sandbox revogável, certificação por prova prática, piloto de 3–5 | Não | F-MP-19..23 |
| E6 | Adicional na fatura + repasse por fatura paga | Não | F-MP-17, F-MP-18 |
| E7 | Construção guiada do ERP: catálogo único (núcleo + parceiros) para a IA, preço na conversa, consentimento, instalação tolerante, telas por função com acesso por papel (E7.6, depende do nó de usuários do tenant), guia contínuo depois do setup, módulo do núcleo em somente leitura (apagar só pelo reset), limite contábil explícito. Cada PR entra logo depois da fase de que depende (E7.1 com E1, E7.2 com E0, E7.3 com E5, E7.4 com E4/E6) | Não | F-MP-24..28, F-MP-29 (E7.2) |

## Riscos

- E3–E6 só se pagam com parceiros; E0–E2 se pagam sozinhos (PRE-ADR §7).
- F-MP-14 (mesma VPS): módulo que esgota recurso afeta o Luminaris; o E4 só passa com os tetos do DoR medidos.
- Gate humano: triagem de candidatura, revisão de submissão e de certificação e pagamento do repasse caem no lote do
  dono; por isso o programa abre em piloto fechado (E5a, item 54).
