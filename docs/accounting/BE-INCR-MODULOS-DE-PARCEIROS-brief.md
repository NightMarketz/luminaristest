# BE-INCR-MODULOS-DE-PARCEIROS — BRIEF (fases E0..E7)

- **Nó:** [`MODULOS-DE-PARCEIROS`](../plano/nos/MODULOS-DE-PARCEIROS.md)
- **PRE-ADR:** [`PRE-ADR-MODULOS-DE-PARCEIROS.md`](../adr/PRE-ADR-MODULOS-DE-PARCEIROS.md) — **Accepted** 12/12 (F-MP-1..14, §8)
- **Decisão:** [`D-2026-12-12-MODULOS-DE-PARCEIROS.md`](../plano/decisoes/D-2026-12-12-MODULOS-DE-PARCEIROS.md) (MP-1..12; §4 respostas literais)
- **Data:** 2026-12-12 · **Código medido em:** `main` `3674623ab` (11/12) · **Sessão:** `sessao-planejamento`, papel `planejador`
- **Estado:** forks do PRE-ADR ratificados; forks F-MP-15..28 deste BRIEF **ratificados pelo dono em 12/12/2026** (§9, um a um); F-MP-29 **(a)** também (núcleo todo incluso). Nenhum fork pendente. Fase E5a (porta de entrada
  do programa) acrescentada em 12/12 a pedido do dono ("Sim, acrescentar"), lacuna `L-20261212-160238-065a`. Fase E7
  (construção guiada do ERP: catálogo único para a IA, preço, consentimento, instalação tolerante, telas por função, guia
  contínuo, limite contábil; o caminho sem preset saiu pelo F-MP-28 a) acrescentada em 12/12 a pedido do dono ("Sim, acrescentar"), lacuna
  `L-20261212-160824-e190`. Sem código, sem `executa`.

## 0. Contexto fixo

- **Item:** nó `MODULOS-DE-PARCEIROS`, fases E0..E6 do PRE-ADR §5 (F-MP-9 a) + E5a e E7, acrescentadas pelo dono no
  chat de 12/12 ("Sim, acrescentar", duas vezes; repassado pela sessão "Nível para sistemas custom").
- **Autorização:** dono, chat, 12/12/2026 — decisões MP-1..12 e "pode já desenhar"; dono, questionário, 12/12/2026 —
  F-MP-1..14 ratificados, leitura do agente confirmada, F-MP-9 "(a) Incremental E0..E6 (Recomendado)" com `executa`
  por fase. **Cobre este BRIEF (só docs). Não é `executa` de fase nenhuma.** Cada fase pede `executa` próprio.
- **Insumos:** PRE-ADR e decisão acima; `pesquisas-legais/repasse-dev-modulo-parceiro/relatorio.md`;
  `PRE-ADR-BUILDER-VERTICAIS.md` (F-BV-1..7, emenda F-BV-6 pela D-2026-12-12); `ADR-MODULE-BOUNDARIES.md` §10;
  Contrato `.claude/skills/_ARCHITECTURE-CONTRACT.md` §2.1; código da §1.
- **Nós vizinhos:** consome [[BUILDER-VERTICAIS]] (registro de módulos, `install-table`, `sync-preset`),
  [[MODULE-BOUNDARIES]] (pasta `public/`, `DynamicTableReader`), DT-VERSION-LEDGER (ledger de versão de linha e de
  schema). É consumido por [[P5]] (parte API pública/webhooks).
- **`consulta-odoo`:** não rodada. Os forks pendentes (§9) são de infraestrutura, de dado e de meio de pagamento; o
  Odoo Community não tem marketplace com repasse no código (a loja de apps é serviço externo) — grau `assumido`.

## 1. Fatos medidos (12/12, `3674623ab`) — `verificado` salvo marca

| # | Fato | Onde |
|---|---|---|
| M1 | 146 models; nenhum de plano, assinatura, fatura ou repasse; nenhum Asaas/Stripe em `server/src` | `server/prisma/schema.prisma`; grep `asaas\|stripe` só acha comentário em `FiscalDocumentLifecycleService.ts` |
| M2 | Tenancy = `userId` (dono da conta) + `unitId` (linha de DynamicTable). Não há `tenantId`/`companyId` | `schema.prisma:583-584` |
| M3 | Papéis: `USER`, `ADMIN`, `PLATFORM_ADMIN` (concedido só por CLI) | `schema.prisma:228-233`, `jobs/grantPlatformAdminCli.ts` |
| M4 | Já existe porta de provedor de cobrança **do tenant** (recebíveis do cliente, com efeito contábil): `CollectionProviderPort` com `createCharge`, `getCharge`, `cancelCharge(…, idempotencyKey)`, `verifyWebhook(req, secret, now)`; `MercadoPago…` e `Null…` | `server/src/features/accounting/collection/` |
| M5 | Corpo bruto disponível para verificar webhook (`req.rawBody`, `json({ verify })`) | `server/src/app.ts:53-60` |
| M6 | HTTP de saída com regra de idempotência (chamada com chave não é reenviada às cegas) | `server/src/lib/outboundHttp.ts:22` |
| M7 | Jobs com marca d'água: `JobWatermarkRepository`; padrão de scheduler (`CollectionChargePollScheduler`, `DfePollScheduler`) | `server/src/jobs/` |
| M8 | Telas: imports fixos por categoria em `pages/dashboard/index.tsx`, fallback `GenericTabbedView`; Kanban = 7 arquivos, 751 linhas, + `hooks/` (`useKanbanData`, `useKanbanLogic`, `kanbanOrder`, `useRelationLookups`) e `__tests__/` | `my-app/pages/dashboard/index.tsx:20-51`; `my-app/features/dashboard/category-views/kanban/` |
| M9 | Config de UI por usuário já é Prisma: `DashboardLayout` (`layoutData Json`), `SavedTableView` (`config Json`, `deletedAt`) | `schema.prisma:105-118`, `:179-190` |
| M10 | Rotas de DynamicTable: sem rota de estrutura após instalar (só `sync-preset` e `install-table`); `updateTableSchema` existe no repositório e só é chamado pelo serviço em `updateTableSchemaAsSystem` | `server/src/routes/dynamic-tables.ts:27-58`; `DynamicTableService.ts:215,262-299` |
| M11 | Ledger de versões: `DynamicTableSchemaVersion` (`op`, `origin` DIRECT\|RULE\|SYSTEM) e `DynamicTableRowVersion` (`op` CREATE\|UPDATE\|DELETE\|RESTORE, snapshot `data`, `@@index([dynamicTableId, createdAt])`) | `schema.prisma:358-391` |
| M12 | `PresetSyncService` leva só campo, opção e `immutableAfter` (união por igualdade estrutural); `lifecycle`, `deleteConstraints`, `noOverlap`, `compositeUnique` não chegam ao tenant instalado | `PresetSyncService.ts:190-208` (320 linhas); lacuna `L-20261127-005112-ebaa` (aberta) |
| M13 | 7 categorias de módulo (`crm, pessoas, vendas, estoque, agenda, financeiro, gestao`) | `presets/modules/registry.ts:64` |
| M14 | Nenhuma marca de campo pessoal no schema de DynamicTable (só comentário de redação de log) | `dynamicTables/validation/SchemaValidator.ts:32` |
| M15 | Provedor de LLM no servidor: `lib/llm/LlmProvider.ts`, `AnthropicLlmProvider.ts` | `server/src/lib/llm/` |
| M16 | Não há envio de e-mail no servidor (grep `nodemailer\|sendMail\|resend\|MailService` vazio) | `server/src` |
| M17 | Limite de taxa global com `express-rate-limit` em `/api/` | `server/src/app.ts:6,64-70` |
| M18 | Analytics: código (`TemplateRegistry`) + dado (`analyticsDefinitions`) lado a lado | `features/analytics/core/`, `controllers/analyticsDefinitionsController.ts` |
| M19 | A IA da entrevista sugere módulos só do `MODULE_REGISTRY` estático (+ `moduleKnowledge`), escolhendo dentro do conjunto; módulo de parceiro no banco é invisível a ela | `features/interview/InterviewService/ModuleSuggester.ts:4-5,16-24` |
| M20 | Setup é de uma vez: `assertCanProvision` dá 403 "Setup já foi concluído" se o tenant tem tabelas; o `provision` é chamado pelo `dashboardController` | `features/onboarding/services/SystemProvisioningService.ts:123-128`; `controllers/dashboardController.ts:61,346,384` |
| M21 | Depois do setup só há `POST /api/dashboard/modules/install` (ADMIN, liga 1 módulo do registro, recusa dependência ausente); não existe remover módulo — só `resetUserSystem`, que apaga tudo | `controllers/dashboardController.ts:533-545`; `features/dynamicTables/services/ModuleInstallService.ts:39-62` |
| M22 | Ponte contábil só existe para venda: `BRIDGE_KEYS = ['sales@1']`, exige `PES-0` e `VEN-0`; seleção sem eles → `BRIDGE_REQUIRES_MODULE` | `features/dynamicTables/presets/index.ts:11-19` |
| M23 | `Role` é só `USER`/`ADMIN`/`PLATFORM_ADMIN`; não há usuário por função dentro do tenant. `ActionProposal` é proposta de ação sobre linha de tabela (`CREATE/UPDATE/DELETE`), não de módulo ou tela | `server/prisma/schema.prisma:228-232,407-413` |
| M24 | Wizard em três modos no FE: `QuickSetup`, `TotalControlSetup`, entrevista (`AiInterviewSetup`, com `FiscalQuestion`); nenhum mostra preço, escopo ou etapa de telas. Caminho sem preset chega a `COMPLETED` sem pergunta fiscal (`L-20261208-200309-1003`) | `my-app/features/interview/setup/`, `my-app/features/interview/components/AiInterviewSetup/`, `my-app/features/interview/hooks/useAiInterview.ts:287` |

**Não medido (vira verificação no PR que o usa):** se a versão de linha é gravada na mesma transação da linha (E3,
item 30 — `inferido` pelo nome DT-VERSION-LEDGER); como o `origin` chega ao ledger (E3, item 29); se
`dynamicTables/public/DynamicTableReader` já existe quando E1 abrir (depende do andamento de [[MODULE-BOUNDARIES]]).

## 2. Invariantes de todas as fases

- **I1 — Persistência (reflexo DynamicTable × Prisma):** plano, conta de cobrança, assinatura, fatura, linha, evento de
  webhook, instalação, token, entrega de evento, saúde, parceiro, submissão, cessão e repasse são **Prisma first-class**
  (dinheiro, atomicidade, trilha). A especificação de tela também é Prisma, como `DashboardLayout`/`SavedTableView` (M9).
  Só as **tabelas do módulo** são DynamicTable.
- **I2 — Motor fechado (Contrato §2.1):** nenhum serviço novo é injetado em `DynamicTableService`, `RuleContext` ou
  `RulePlugin`; nenhum plugin de terceiro. Eventos de saída leem o ledger de versão de linha (M11) **fora** do motor.
- **I3 — T10:** a API `/v1` expõe só DynamicTable. Razão, fiscal, arquétipo e ponte contábil não têm rota `/v1`; as
  pontes da Luminaris continuam traduzindo o documento operacional.
- **I4 — Navegador:** só código da Luminaris roda no navegador do assinante (F-MP-4 a).
- **I5 — Dinheiro:** centavos `BigInt`; conversão para o provedor por string exata (nunca `x*100` em float — memória
  "centavos exatos"); `MAX_CENTS` é política do 400, não da persistência.
- **I6 — Fronteira de feature:** cada feature nova (`billing`, `screens`, `partnerApi`, `moduleRuntime`, `partners`)
  expõe só `public/` (F-MB-1 b); nenhuma importa `repositories/` alheio (M1a).
- **I7 — Camada:** Route → Controller → Service → Repository → Prisma (+ Policy), Factory, DTO Zod `.strict()`,
  soft-delete onde o model é editável pelo usuário.
- **I8 — Ligado por flag:** `BILLING_PROVIDER` (`null` padrão), `BILLING_ENFORCEMENT` (`off` padrão) e
  `PARTNER_CATALOG_ENABLED` (`false` até E6). Go-live é 2027: nada liga em produção sem decisão do dono.
- **I9 — Datas de ciclo:** dia de calendário de `America/Sao_Paulo`, gravado como data (memória "Date ISO UTC recua
  scopeDay"); teste de "hoje" fora da janela 00:00–03:00 UTC.

## 3. Checklist numerado (comportamentos)

### E0 — Cobrança da assinatura base

1. Models `BillingPlan`, `BillingAccount`, `Subscription`, `Invoice`, `InvoiceLine`, `BillingWebhookEvent`,
   `BillingNotice` e migração (§4.E0).
2. DTOs Zod `.strict()` de entrada e saída + snapshot de shape.
3. `BillingProviderPort` (forma espelhada da `CollectionProviderPort`, M4, mas **porta própria**: a de cobrança é do
   tenant e tem efeito contábil; esta é receita da plataforma, fora dos livros do tenant) + `NullBillingProvider`;
   seleção por `BILLING_PROVIDER` na Factory.
4. `AsaasBillingProvider`: `ensureCustomer`, `createCharge` (`externalReference` = `invoice.id`), `getCharge`,
   `findChargeByExternalReference`, `cancelCharge`, `verifyWebhook` (token do cabeçalho, comparação em tempo constante)
   e normalização de eventos. Usa `lib/outboundHttp.ts` (M6). Nomes de campo e eventos do Asaas: `assumido` — conferir
   na documentação oficial no PR-E0.2 antes do código (§10).
5. `billingPlanCli.ts` (molde do `grantPlatformAdminCli`): cria/atualiza plano por `code`; sem rota HTTP de plano.
6. `BillingService` + repositórios + `BillingPolicy`: cadastrar conta (CPF/CNPJ com dígito válido), assinar plano
   (assinatura + 1ª fatura + cobrança), cancelar no fim do período.
7. `BillingCycleScheduler` (diário): gera a fatura do período seguinte 5 dias antes de `currentPeriodEnd`, uma linha
   `BASE`, e cria a cobrança; idempotente por `@@unique([subscriptionId, periodStart])`.
8. `POST /api/billing/webhooks/:provider` (sem login, token do provedor): verifica, grava `BillingWebhookEvent`
   (dedupe por `@@unique([provider, providerEventId])`) e aplica a transição da fatura na mesma transação;
   `PAID` grava `paidAt`, `grossCents`, `feeCents`, `netCents`.
9. `BillingDunningScheduler` + `billingAccessGuard` (F-MP-11): aviso no vencimento e a cada 5 dias (`BillingNotice`,
   mostrado no app); com 15 dias de atraso a conta vira `READ_ONLY`; o guard responde 402 `BILLING_READ_ONLY` a
   `POST/PUT/PATCH/DELETE` fora da lista liberada (`/api/billing/**`, `/api/auth/**`, webhooks); `GET` e exportações
   seguem; pagamento confirmado devolve `ACTIVE` na transação do webhook. Desligado com `BILLING_ENFORCEMENT=off`.
10. FE `my-app/features/billing` + `pages/billing`: plano, faturas, link de pagamento, faixa de atraso/só leitura;
    i18n pt/en.

### E1 — Tela declarativa, catálogo de blocos, menu por registro

11. Model `ScreenSpec` + migração; `ScreenSpecV1` Zod (§4.E1) com união discriminada por tipo de bloco.
12. `ScreenSpecValidator` puro em `screens/domain/`: resolve tabela por `internalName` e campo no schema do tenant pela
    porta pública do motor (`DynamicTableReader`; se ainda não existir, o PR cria a porta mínima em
    `dynamicTables/public/`, M1); confere tipo de campo por bloco (ex.: agrupar Kanban só por `select`/`relation`).
13. Rotas `GET /api/screens`, `GET /api/screens/:key`, `PUT /api/screens/:key` (com `version`), `DELETE
    /api/screens/:key` (soft), `POST /api/screens/validate` (simulação, não grava).
14. Telas de sistema em código (`screens/system/*.ts`, como o `TemplateRegistry`, M18) + telas do tenant em dado; o
    `GET` junta as duas; chave de sistema é reservada (409 `SCREEN_KEY_RESERVED`).
15. FE catálogo `my-app/features/screens/blocks/` (`BLOCK_REGISTRY`) + `ScreenRenderer` com limite de erro por bloco
    ("bloco indisponível", o resto da tela segue).
16. FE `KanbanBlock`: a lógica de `category-views/kanban` (hooks e ordem) muda para o bloco; `KanbanView` vira
    `ScreenRenderer` com a tela de sistema `kanban`. Os testes de `kanban/__tests__` passam com as mesmas asserções.
17. FE menu por registro: `pages/dashboard/index.tsx` monta as entradas de `/api/screens` (`menu.section`,
    `menu.order`); as outras visões fixas continuam até migrarem (fora deste nó).
18. `POST /api/screens/draft` `{ prompt }`: LLM (M15) devolve uma especificação; o validador roda; a resposta traz a
    tela e os erros, **sem gravar**; o usuário grava pelo `PUT`. Limite de 20 rascunhos por hora por usuário (429).

### E2 — Estrutura de tabela pós-instalação e sync completo

19. `TableStructureService` (em `dynamicTables/services/`, caminho do usuário): toda mudança passa por
    `repository.updateTableSchema` e grava `DynamicTableSchemaVersion` (`op` UPDATE, `origin` DIRECT); exige
    `expectedSchemaVersion` (409 `SCHEMA_VERSION_CONFLICT`).
20. Rotas: `POST /api/dynamic-tables/:tableId/structure/fields`, `PATCH …/structure/fields/:name`,
    `DELETE …/structure/fields/:name` (arquiva: some da tela, dado fica), `POST /api/dynamic-tables/custom`.
21. Travas: campo marcado por preset ou lido por ponte contábil → 409 `FIELD_LOCKED` (`reason` PRESET\|BRIDGE); troca
    de tipo só nas ampliações da lista (`text→longText`, `int→decimal`); `required` novo com linhas sem valor → 422
    com a contagem.
22. `PresetSyncService` leva `lifecycle`, `deleteConstraints`, `noOverlap`, `compositeUnique` e `personal` (item 25)
    por união estrutural (acrescenta, nunca remove) e preserva `selectOverrides`; fecha `L-20261127-005112-ebaa`.
23. Regra nova de preset que o dado existente viola (F-MP-15 **(b) RATIFICADO**, dono, 12/12/2026): a regra é ligada
    para todo dado novo; as linhas que já violam são marcadas "a corrigir", listadas no `SyncReport` (contagem + ids) e
    numa lista na configuração da tabela; editar uma delas exige corrigi-la (422 com a regra violada).
24. FE: edição de campos na configuração da tabela (adicionar, renomear rótulo, opções, arquivar), com o 409 de versão
    explicado ao usuário; i18n pt/en.

### E3 — API `/v1`, token de módulo, eventos de saída

25. Campo `personal: boolean` no schema de DynamicTable (padrão `false`; `SchemaValidator` aceita); os presets marcam
    nome, CPF, telefone, e-mail, endereço e nascimento nos módulos de pessoas; tenants instalados recebem pela sync
    (item 22).
26. `ModuleManifestV1` Zod em `partnerApi/public/` (o kit do E5 importa o mesmo arquivo): id, versão semver,
    `apiVersion: '1'`, tabelas, telas (`ScreenSpecV1[]`), escopos pedidos, eventos assinados, preço proposto, contato,
    domínios de saída pedidos (F-MP-16).
27. Models `PartnerModule`, `PartnerModuleVersion` (mínimos; E5 estende), `ModuleInstallation`, `ModuleAccessToken`,
    `ModuleDataAccessLog`, `EventDelivery`; CLI `registerModuleCli` para cadastrar versão antes do E5.
28. Instalação `POST /api/modules/installations` `{ moduleVersionId, acceptedScopes, acceptedPersonalFields }`: escopo
    aceito tem de ser igual ao pedido (tudo ou nada na v1); campo pessoal só com eco explícito na lista; cria as
    tabelas pelo `TableStructureService`; emite token (hash SHA-256 gravado, segredo nunca mostrado ao assinante —
    vai ao runtime no E4; até lá, ao CLI de teste). Desinstalar revoga o token e mantém tabelas e dados, em somente
    leitura pelo mesmo mecanismo do item 65 (F-MP-25: dado só sai pelo reset do sistema).
29. `moduleTokenAuth` + router `/api/v1`: `GET /tables`, `GET|POST /tables/:internalName/rows`,
    `GET|PATCH|DELETE /tables/:internalName/rows/:id`; projeção por escopo; campo pessoal só com escopo; uma linha em
    `ModuleDataAccessLog` por requisição que toca campo pessoal; escrita pelo `DynamicTableService` como o dono da
    instalação, com `origin` MODULE no ledger (só o tipo do `origin` muda; nenhuma lógica de módulo no motor); 600
    requisições por minuto por token (429).
30. `OutboxRelayScheduler`: lê `DynamicTableRowVersion` desde a marca d'água `(createdAt, id)` das tabelas assinadas
    por instalação ativa e cria `EventDelivery` (`@@unique([sourceKey, installationId])`); entrega `POST` assinado
    (HMAC-SHA256 do corpo, cabeçalho de chave de idempotência); retentativas 1 min, 5 min, 30 min, 2 h, 12 h; depois
    `DEAD`. Entrega pelo menos uma vez. Eventos de ciclo (`module.installed`, `module.uninstalled`) pelo mesmo caminho.
31. Payload do evento projetado pelo escopo da instalação no momento da entrega (escopo revogado não recebe).
32. OpenAPI própria do `/v1` (arquivo separado do `/api`), guard de contagem de caminhos, tipos gerados para o kit.

### E4 — Runtime isolado, autoheal, painel

33. `services/module-supervisor/`: processo próprio (unidade de sistema separada), único com acesso ao Docker; o
    servidor do Luminaris fala com ele por API local autenticada (segredo compartilhado em socket Unix) e **nunca**
    recebe o socket do Docker.
34. Contêiner por versão de módulo, na mesma VPS (F-MP-14), com os tetos do DoR E4: CPU, memória, processos, disco,
    rootfs só leitura, sem capacidades, usuário não root, rede própria que só alcança a API do Luminaris e, por proxy de saída, os domínios aprovados do `egress` (F-MP-16 a
    com guardas: sem domínio genérico de armazenamento, lista nova = versão nova, bytes por domínio com alerta).
35. Tokens das instalações entregues ao contêiner por arquivo em `tmpfs`, regravado pelo supervisor a cada instalação
    ou revogação; nunca em variável de ambiente nem na imagem.
36. Saúde: `GET /health` a cada 30 s, timeout 2 s; 3 falhas seguidas → reinício; mais de 3 reinícios em 10 min → fora
    do ar (F-MP-2).
37. Orçamento de erro por módulo em janela de 1 h = (entregas com resposta não 2xx ou timeout + sondas falhas) / total;
    > 2% → `ModuleHealthAlert` ao dev e ao dono; > 10% ou 3 alertas em 7 dias → versão `OFFLINE`: token responde 503
    `MODULE_OFFLINE`, entregas ficam `PENDING` (não `DEAD`), telas mostram "módulo indisponível", dados ficam. Volta ao
    ar só por ação de `PLATFORM_ADMIN`.
38. Models `ModuleRuntimeState`, `ModuleHealthSample` (agregado de 5 min, retenção 30 dias), `ModuleHealthAlert`;
    `ModuleHealthScheduler` calcula a janela.
39. FE `pages/platform/modules` (`PLATFORM_ADMIN`): estado, disponibilidade 7 d, erro 1 h, reinícios, alertas, ação
    "voltar ao ar". O alerta externo (e-mail/WhatsApp) não existe (M16): o painel e o registro são o canal até lá
    (§11, insumo ausente).

### E5 — Kit de parceiro, submissão, catálogo

40. `partner-kit/` no monorepo, **distribuído à parte** (MP-9: o dev recebe o kit, não o monorepo): modelo de módulo,
    tipos do `/v1` (item 32) e o `ModuleManifestV1` (item 26), CLI `validate | test | submit | events`, **sem imagem do Luminaris** (F-MP-21 c): o kit é
    público (tipos, esquema do manifesto, CLI e documentação) e o dev desenvolve contra o **sandbox hospedado** (tenant
    de sandbox por parceiro na nossa infraestrutura, dado fictício semeado). `events` busca por consulta os eventos de
    saída do sandbox, sem túnel até a máquina do dev. Mesmo arquivo de contrato dos dois lados: o kit não diverge do servidor.
41. Models `PartnerDeveloper` (só PJ, F-MP-7 b: CNPJ, regime `SIMPLES|PRESUMIDO|REAL`, declaração de optante anexada
    quando Simples, `certifiedAt` gravado pela certificação do E5a, item 58), `ModuleSubmission`, `CessionAgreement` (aditivo por
    versão: versão do contrato, hash do documento, aceite); `PartnerModuleVersion` ganha `priceCents` e
    `revenueShareBps` (F-MP-13).
42. Submissão `POST /api/partners/modules/:moduleId/versions` (artefato fonte) → checagens automáticas num contêiner
    de sandbox (mesmo isolamento do E4): tipos, lint, testes do kit, SAST, manifesto, testes de contrato contra o `/v1`,
    varredura de escopo (o que o código lê/grava ⊆ o declarado) → `IN_REVIEW` ou `CHECKS_FAILED`.
43. Revisão humana (`PLATFORM_ADMIN`): aprova (fixa preço e percentual; exige `CessionAgreement` aceito para a
    versão) ou devolve com notas.
44. Catálogo do assinante: lista `LISTED`, detalhe com escopos, campos pessoais destacados e preço; tela de
    consentimento que chama o item 28; atrás de `PARTNER_CATALOG_ENABLED` até E6.
45. `PartnerRightsScheduler` (mensal, F-MP-8): 3 meses sem instalação ativa e sem versão nova aprovada → aviso; 6 meses
    → `DELISTED` e `revenueShareEndedAt`; instalações existentes seguem.

### E5a — Porta de entrada do programa (candidatura, triagem, certificação, kit)

52. `POST /api/public/partner-applications` (sem login: entra em `publicApiRoutes` de `middleware/auth.ts:39`; CORS
    desta rota só para a origem da landing, `PARTNER_LANDING_ORIGIN`): candidatura PJ com CNPJ (dígito válido), regime
    `SIMPLES|PRESUMIDO|REAL` (MEI não é opção, F-MP-7 b), razão social, contato (nome, e-mail, telefone — pessoais),
    portfólio/GitHub, stack, setor, ideia do 1º módulo e aceite da política de privacidade. Antiabuso: campo isca, 5
    envios por hora por IP, 1 candidatura aberta por CNPJ. Grava `PartnerApplication` `RECEIVED` (F-MP-20). A landing
    (repo separado) só chama este contrato.
53. Espelho no CRM da plataforma (dogfood): o serviço de `partners` cria um lead na tabela `leads` (`LeadsModule`, core)
    do tenant da plataforma (`PLATFORM_TENANT_USER_ID`) pela porta pública do motor, com `origin` SYSTEM, e guarda
    `crmLeadId`. Espelho de mão única (F-MP-20 a): cada mudança de estado da candidatura atualiza o estágio do lead;
    editar o lead não muda a candidatura; anonimizar o candidato anonimiza o lead. Falha do espelho não falha a candidatura: `PartnerApplicationMirrorScheduler` refaz a cada 5 min, até 12
    tentativas, e depois mostra alerta no painel. Integração no nível de serviço, nunca no motor (Contrato §2.1).
54. Abertura por flag `PARTNER_APPLICATIONS_MODE` (`closed` padrão, `invite`, `public`): `closed` → 403
    `APPLICATIONS_CLOSED`; `invite` exige `inviteCode` do piloto (`PartnerPilotInvite`, uso único). Piloto de 3–5
    devs/agências convidados depois do E5: no máximo `PARTNER_PILOT_MAX` = 5 aceites; o 6º → 409 `PILOT_FULL`. Passar a
    `public` é decisão do dono depois do piloto (o gargalo é a revisão humana).
55. Triagem (`PLATFORM_ADMIN`, fila em `pages/platform/partners`): `ACCEPT` exige o checklist inteiro (CNPJ ativo e não
    MEI — conferido à mão pelo admin com os comprovantes da Receita anexados, F-MP-19 a; reconferência anual —, portfólio, ideia que não duplica módulo do catálogo) e a proposta
    comercial do 1º módulo (preço e percentual, F-MP-13); `REJECT` exige nota. O aceite gera `PartnerInvite` (token com
    hash, 14 dias, uso único); o link aparece para o admin enviar, enquanto não houver canal de e-mail
    (`L-20261212-150532-4a9e`).
56. Adesão: o convidado abre o link, entra ou cria o login, aceita o termo de parceria e o termo de dado pessoal
    (MP-12) — `PartnerTermsAcceptance` por tipo e versão, com hash do documento — e vira `PartnerDeveloper` `PENDING`
    (item 41) com os dados da candidatura. Sem os dois aceites não há kit.
57. Acesso ao sandbox por concessão revogável (`PartnerSandboxGrant`, F-MP-21 c): emitida depois dos termos; cria o
    tenant de sandbox do parceiro e um token de sandbox (só o hash no banco; o segredo aparece uma vez); revogada quando
    o parceiro passa 6 meses sem módulo `LISTED` e sem submissão (relógio do F-MP-8) ou é desligado do programa; a
    suspensão do F-MP-22 **mantém** o sandbox, para o conserto. Revogar
    desliga o token na hora (próxima chamada → 401) e congela o tenant de sandbox; não há canal externo nem confirmação
    manual. O kit público não é revogado: o que se corta é o sandbox e a submissão.
58. Certificação por prova prática: o kit traz o exercício (`partner-kit/certification/`, módulo pequeno; testes de
    contrato do exercício ficam no servidor). A entrega vai pela **mesma esteira do E5** (item 42) com `purpose:
    CERTIFICATION` (nunca listada nem instalável): checagens automáticas → revisão curta → `CertificationAttempt`
    `PASSED` grava `certifiedAt`, `apiMajorCertified` e `ACTIVE`. Tentativas (F-MP-23 a'): `CHECKS_FAILED` não conta
    (teto antiabuso de 10 por dia → 429); `FAILED` na revisão humana conta: a 3ª em 30 dias → 409
    `CERTIFICATION_COOLDOWN` até a mais antiga sair da janela; a 4ª no total encerra a candidatura (`CLOSED`), com
    nova candidatura aceita só 6 meses depois.
59. Recertificação e suspensão: `/v1` sobe de versão maior → parceiro com `apiMajorCertified` menor fica
    `RECERT_REQUIRED` (submissão nova → 409 `RECERTIFICATION_REQUIRED`; módulos no ar seguem); módulo do parceiro posto
    `OFFLINE` pelo autoheal 2 vezes em 90 dias → `SUSPENDED` (F-MP-22 c + correção): módulos do parceiro saem do
    catálogo para novos assinantes (instalação nova → 409 `PARTNER_SUSPENDED`), assinantes atuais seguem, repasse segue;
    submissão só de versão patch de módulo já `LIVE`/`OFFLINE` (`purpose: FIX`, revisão prioritária; módulo novo → 409
    `PARTNER_SUSPENDED`); sandbox segue para o conserto. A suspensão cai sozinha quando a correção fica 30 dias `LIVE`
    sem `ModuleHealthAlert`; nova queda nesse prazo reinicia a contagem.
60. FE: triagem, convites do piloto e alertas do espelho em `pages/platform/partners` (`PLATFORM_ADMIN`); portal do
    parceiro em `pages/partners/onboarding` (convite, termos, estado do sandbox, certificação); i18n pt/en.

### E6 — Adicional na fatura e repasse

46. `SubscriptionItem` `ADDON` por instalação (`@@unique([moduleInstallationId])`), com preço e percentual
    congelados; criado na instalação (a partir do E7.4, na transição para `ACTIVE`, F-MP-26), encerrado no fim do ciclo em curso ao desinstalar (sem devolução, F-MP-12).
47. A fatura do ciclo seguinte traz `ADDON` cheio + `PRORATION` dos dias já usados: `floor(preço × diasUsados /
    diasDoCiclo)` em `BigInt` (o arredondamento favorece o assinante; escolha declarada). Crédito por queda (F-MP-26):
    o supervisor grava `ModuleOutage` (início/fim) a cada `OFFLINE` do autoheal; no fechamento do ciclo, cada 24 h
    completas de queda da versão instalada viram linha `OUTAGE_CREDIT` negativa na fatura seguinte,
    `−floor(preço × diasFora / diasDoCiclo)`, limitada ao valor do `ADDON` do ciclo. Queda da VPS ou deploy nosso e
    `RETIRED` não geram crédito.
48. Rateio da taxa no `PAID`: a taxa da fatura vai às linhas pelo valor, pelo método do maior resto (soma exata).
49. `PayoutEntry` por linha `ADDON`/`PRORATION` paga: base = linha − taxa rateada; valor = `floor(base × bps / 10000)`;
    linha `OUTAGE_CREDIT` gera entrada negativa `−floor(|linha| × bps / 10000)` no mesmo extrato (o dev paga a queda);
    `HELD` até `paidAt + 30 dias` para qualquer meio (F-MP-18 b, que emenda o F-MP-6 a) e então `AVAILABLE` (`PayoutReleaseScheduler`).
50. Estorno/contestação: antes da liberação → `REVERSED`; depois → `PayoutAdjustment` negativo no extrato seguinte;
    saldo negativo carrega (F-MP-6 a).
51. Extrato mensal `PartnerPayout` (entradas `AVAILABLE` + ajustes; total ≤ 0 carrega; saldo negativo em mais de 2
    extratos seguidos trava o pagamento até zerar, F-MP-18); pagamento manual pelo
    dono (F-MP-17 a): estados `DRAFT → APPROVED → INVOICE_ATTACHED → PAID`; `PAID` exige nota da PJ no valor do extrato e
    comprovante; só para `PartnerDeveloper` com CNPJ e cessão aceita; telas de extrato do parceiro e do
    admin; `PARTNER_CATALOG_ENABLED` só liga depois desta fase.

### E7 — Construção guiada do ERP (wizard, guia contínuo, catálogo único)

Cada PR do E7 entra logo depois da fase de que depende (§6), não depois do E6: E7.1 com o E1, E7.2 com o E0, E7.3 com
o E5, E7.4 com o E4/E6. Regra comum: **a IA propõe, o dono da conta pede, o `ADMIN` da Luminaris confirma, o serviço dono executa** (F-UT-7 a +
resposta do dono de 12/12: "só a Luminaris confirma"); o guia nunca grava tabela, tela, instalação ou cobrança por conta
própria. O setup inicial (wizard, modos Rápido/Controle Total/Entrevista) continua do próprio cliente, como hoje.

61. Guia contínuo (E7.1): `POST /api/guide/sessions` e `POST /api/guide/sessions/:id/turns` reaproveitam a conversa da
    entrevista (`InterviewService`, M19) num modo `EXTEND`, aberto só **depois** do setup (o inverso do
    `assertCanProvision`, M20: sem tabelas → 409 `SETUP_NOT_DONE`). Cada turno devolve texto + até 5 `GuideProposal`
    (§4.E7) de tipo `ADD_MODULE`, `ADD_PARTNER_MODULE` (só com E7.3), `ADD_SCREEN` ou `READ_ONLY_MODULE`. Proposta nova
    nasce `PROPOSED` e expira em 24 h. Conversa e pedido: **dono da conta** (funcionário nunca: F-UT-7 a; rota fora do gate
    do membro, F-UT-3 b). Confirmação: **`ADMIN` da plataforma** (mesma policy do `installModule`, `canAdministerPresets`,
    M21; F-UT-7 a — não existe "ADMIN do tenant").
62. Pedir e aplicar proposta (E7.1): o dono da conta pede com `POST /api/guide/proposals/:id/request` (`PROPOSED →
    REQUESTED`, condicional; leva o `InstallDto` do consentimento em `ADD_PARTNER_MODULE`, item 28, porque o consentimento é
    do cliente; `REQUESTED` expira 7 dias após `requestedAt`). O `ADMIN` vê a fila em `GET /api/admin/guide/proposals?status=REQUESTED`
    e aplica com `POST /api/admin/guide/proposals/:id/confirm`, que faz a transição condicional `REQUESTED → APPLYING`
    (quem perde recebe 409 `PROPOSAL_ALREADY_APPLIED`) no tenant de `GuideProposal.userId`, com o `ADMIN` como autor na
    trilha (`AuditEvent.actorUserId`), e chama o serviço dono: `ModuleInstallService.installModule`
    (M21), `PUT /api/screens/:key` do E1 (item 13), instalação do item 28 ou o desligamento do item 65; termina
    `APPLIED` ou `FAILED` com o erro do serviço dono, sem reescrever a mensagem. Recusar: o dono (`PROPOSED`/`REQUESTED`) ou o
    `ADMIN` (`REQUESTED`, com motivo) → `REJECTED`.
63. Telas por função (**E7.6**, separado do E7.1 pelo F-MP-24 b): depois dos módulos, os modos Controle Total e Entrevista ganham a etapa "Telas": a IA
    propõe até 4 funções (ex.: `recepcao`, `gerente`) e, por função, uma tela pelo rascunho do E1 (item 18, que valida
    sem gravar); o usuário vê a prévia no `ScreenRenderer` (item 15) e grava pelo `PUT` com `version`. `ScreenSpecV1`
    ganha `menu.persona` opcional (§4.E1) — **controle de acesso** (F-MP-24 b): a função é um papel do tenant, e cada
    funcionário com login vê e chama só as telas das funções que lhe foram atribuídas; o dono da conta vê tudo. O acesso
    às tabelas da tela **não é deduzido em tempo de execução** (F-UT-6, do dono: "crie recomendados intuitivos e deixe o
    dono editar as permissões a vontade"): ao ligar a tela ao papel, o E7.6 grava no `TenantRole` concessões
    **recomendadas** (tabela com bloco `form`/`kanban` → `WRITE`; só em `table`/`calendar`/`chart`/`kpi` → `READ`) como
    concessões comuns, já valendo, que o dono edita ou remove no editor de papel; edição do dono nunca é sobrescrita.
    Depende do nó `USUARIOS-DO-TENANT` (F-UT-1..12 ratificados em 12/12; lacuna `L-20261212-202114-f7b2`), que entrega
    login por funcionário, papel e a policy por papel nas rotas; o E7.6 só liga a `persona` a esse papel. O guia contínuo (item 61) usa a mesma etapa para "adicionar tela" quando o E7.6 entrar.
64. Limite contábil explícito (E7.1): função pura `accountingCoverage(seleção)` em `onboarding/domain/` diz quais pontes
    a seleção liga (hoje só `sales@1`, M22). Sem ponte, o wizard e o guia mostram um **texto fixo** (chave i18n, não
    gerado pela IA) dizendo que a contabilidade automática daquele ramo ainda não existe e que o operacional funciona.
    A IA nunca oferece módulo de parceiro como substituto: o manifesto não tem efeito contábil (I3) e o validador do
    item 67 recusa proposta que cite razão, lançamento, imposto ou ponte.
65. Módulo do núcleo em somente leitura (E7.1, F-MP-25 **somente leitura RATIFICADO**): `READ_ONLY_MODULE` grava
    `ModuleActivation.readOnlySince` (§4.E7) e marca as tabelas do módulo como somente leitura; telas e dados continuam
    visíveis no menu, com aviso "somente leitura"; toda escrita nessas tabelas (tela, API, regra, automação, agente)
    → 409 `MODULE_READ_ONLY`; o módulo sai do guia e da cotação. **Nada é apagado**: dado de módulo do núcleo só sai pelo
    reset do sistema inteiro. Voltar a usar = `ADD_MODULE`, que limpa `readOnlySince` (o sync do preset roda e aplica o
    que entrou no meio, F-MP-15 b). Recusa: módulo em que outro ativo escreve → 409 `MODULE_HAS_DEPENDENTS`; módulo com
    `lockedBy: 'accounting'` → 409 `MODULE_LOCKED_BY_ACCOUNTING`.
    Módulo de parceiro não usa isto: desinstala pelo item 28, e as tabelas dele ficam em somente leitura pelo mesmo mecanismo.
66. Preço na conversa (E7.2): `POST /api/onboarding/quote` `{ moduleKeys }` — leitura pura: base do plano padrão
    (`BILLING_DEFAULT_PLAN_CODE`, `BillingPlan` do E0) + adicionais dos módulos de parceiro (`priceCents` da versão, E5)
    = total do mês, e a pró-rata do 1º ciclo pela mesma função pura do item 47 (movida para `billing/domain/` no E6.1;
    até lá o E7.2 mostra só a base). O wizard mostra o resumo na confirmação e o guia em cada `ADD_PARTNER_MODULE`.
    Desligado por `WIZARD_PRICING_ENABLED=false` até o go-live (I8): com a flag desligada a rota responde 404
    `FEATURE_DISABLED` e o FE não mostra preço. **Módulo do núcleo é incluso no plano** (F-MP-29 a, dono, 12/12/2026):
    a cotação soma só a base e os adicionais de parceiro.
67. Catálogo único (E7.3): porta `ModuleCatalogPort` em `features/moduleCatalog/public/` junta o `MODULE_REGISTRY` (chave
    `core:<ModuleKey>`) e as versões de parceiro `LISTED` (chave `partner:<slug>@<semver>`) com o texto para a IA
    aprovado na revisão (F-MP-27); `GET /api/onboarding/catalog` serve os três modos do wizard. O `ModuleSuggester`
    recebe a porta por injeção da Factory (sem flag `PARTNER_CATALOG_ENABLED`, a porta devolve só o núcleo) e continua
    escolhendo só dentro do conjunto, com **núcleo primeiro** (F-MP-27): parceiro só para necessidade que o núcleo não
    cobre ou pedido explícito do usuário, sempre com preço; o texto aprovado entra no prompt delimitado como dado; a
    revisão grava `overlapsCoreApproved` (chaves do núcleo que o módulo do parceiro sobrepõe) e o
    `CatalogSelectionValidator` descarta da **sugestão** o parceiro cujo núcleo sobreposto está disponível, salvo
    pedido explícito (o usuário escolheu o parceiro no catálogo ou o nomeou); `CatalogSelectionValidator` recusa no servidor toda chave fora do catálogo (422
    `MODULE_NOT_IN_CATALOG`) — vale para sugestão, confirmação e proposta do guia. O modo Rápido só instala a suíte
    padrão, sem parceiro.
68. Consentimento no wizard (E7.3): para cada módulo de parceiro escolhido, a etapa mostra escopos e campos pessoais
    lidos do manifesto, preço (item 66) e o nome do parceiro; nada vem marcado. A confirmação monta o `InstallDto` do
    item 28 com o eco explícito; sem aceite o módulo sai da seleção e não é instalado (o item 28 já devolve 422
    `PERSONAL_FIELD_NOT_ACCEPTED`/`SCOPE_MISMATCH`).
69. Instalação tolerante e compensação (E7.4): o setup do núcleo continua atômico e de uma vez (M20); os módulos de
    parceiro instalam **depois** do commit do núcleo, um a um, pelo item 28. Contêiner fora do ar (`ModuleRuntimeState`
    do E4 ≠ `RUNNING`) → tabelas criadas e `ModuleInstallation.status = PENDING_RUNTIME`; o supervisor (item 35) leva a
    `ACTIVE` quando o contêiner sobe. Falha depois de criar tabelas → compensação: revoga o token, apaga (soft) as
    tabelas criadas nesta tentativa que tenham 0 linhas, `status = FAILED`; a falha de um parceiro nunca desfaz o núcleo
    nem os outros parceiros. O `SubscriptionItem` do item 46 nasce só na transição para `ACTIVE` (F-MP-26); com 72 h em
    `PENDING_RUNTIME`, o assinante vê aviso com "cancelar sem custo". O wizard termina com relatório por módulo.
70. ~~Caminho sem preset (E7.5)~~ — **fora do BRIEF** (F-MP-28 **(a) RATIFICADO**, dono, 12/12/2026: mantém a decisão
    de 08/12). O caminho sem preset segue sem pergunta fiscal até existir motor fiscal geral; o item 64 mostra o limite
    contábil; `L-20261208-200309-1003` continua aberta. O E7 fecha com os itens 61–69.

## 4. Contratos (esboço materializável) e bordas

### 4.E0 — Cobrança

> Forma de `BillingPlan` e de `InvoiceLine` **definitiva**: F-MP-29 (a) ratificado (dono, 12/12/2026) — todo o núcleo é
> incluso no plano padrão; só módulo de parceiro gera `ADDON`.

```prisma
model BillingPlan { id String @id @default(cuid()); code String @unique; name String; priceCents BigInt
  currency String @default("BRL"); interval String @default("MONTHLY"); active Boolean @default(true)
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }
model BillingAccount { id String @id @default(cuid()); userId String @unique; provider String // ASAAS|STRIPE|NULL
  providerCustomerRef String?; legalName String; taxId String /* PII: guarda de log/auditoria */; email String
  status String @default("ACTIVE") // ACTIVE|PAST_DUE|READ_ONLY|CANCELED
  readOnlySince DateTime?; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }
model Subscription { id String @id @default(cuid()); billingAccountId String; planId String
  status String // ACTIVE|CANCEL_AT_PERIOD_END|CANCELED
  currentPeriodStart DateTime; currentPeriodEnd DateTime; anchorDay Int; version Int @default(0)
  canceledAt DateTime?; @@index([status, currentPeriodEnd]) }
model Invoice { id String @id @default(cuid()); subscriptionId String; billingAccountId String
  periodStart DateTime; periodEnd DateTime; dueDate DateTime; totalCents BigInt
  status String // OPEN|PAID|OVERDUE|REFUNDED|CHARGEBACK|CANCELED
  providerChargeRef String? @unique; paymentUrl String?; paidAt DateTime?; paymentMethod String?
  grossCents BigInt?; feeCents BigInt?; netCents BigInt?; createdAt DateTime @default(now())
  @@unique([subscriptionId, periodStart]); @@index([status, dueDate]) }
model InvoiceLine { id String @id @default(cuid()); invoiceId String; kind String // BASE|ADDON|PRORATION|ADJUSTMENT|OUTAGE_CREDIT (F-MP-26)
  description String; amountCents BigInt; subscriptionItemId String? /* E6 */; feeAllocatedCents BigInt? /* E6 */
  periodStart DateTime; periodEnd DateTime }
model BillingWebhookEvent { id String @id @default(cuid()); provider String; providerEventId String; type String
  payload Json /* sem PII além do ref */; receivedAt DateTime @default(now()); outcome String // APPLIED|IGNORED|REJECTED
  @@unique([provider, providerEventId]) }
model BillingNotice { id String @id @default(cuid()); billingAccountId String; invoiceId String; kind String // DUE|OVERDUE_5|OVERDUE_10|READ_ONLY
  createdAt DateTime @default(now()); @@unique([invoiceId, kind]) }
```

```ts
// features/billing/provider/BillingProviderPort.ts
export interface BillingProviderPort {
  readonly name: 'ASAAS' | 'STRIPE' | 'NULL';
  ensureCustomer(a: { accountId: string; legalName: string; taxId: string; email: string; existingRef?: string }): Promise<{ customerRef: string }>;
  createCharge(i: { customerRef: string; invoiceId: string; amountCents: bigint; dueDate: string /* YYYY-MM-DD */; description: string }): Promise<ChargeRef>;
  findChargeByExternalReference(invoiceId: string): Promise<ChargeRef | null>;
  getCharge(ref: string): Promise<ChargeRef>;
  cancelCharge(ref: string, idempotencyKey: string): Promise<ChargeRef>;
  verifyWebhook(req: { headers: Record<string, string | undefined>; rawBody: Buffer }, secret: string, now: Date): WebhookResult;
}
type ChargeRef = { providerRef: string; status: 'PENDING' | 'PAID' | 'OVERDUE' | 'REFUNDED' | 'CHARGEBACK' | 'CANCELED'; paymentUrl?: string };
type WebhookResult = { ok: true; event: BillingEvent } | { ok: false; reason: 'BAD_TOKEN' | 'MALFORMED' };
type BillingEvent = { providerEventId: string; type: 'CHARGE_PAID' | 'CHARGE_OVERDUE' | 'CHARGE_REFUNDED' | 'CHARGE_CHARGEBACK' | 'CHARGE_CANCELED' | 'IGNORED';
  providerRef: string; invoiceId?: string; paidAt?: string; method?: 'PIX' | 'BOLETO' | 'CARD'; grossCents?: bigint; netCents?: bigint };

// dtos
export const CreateBillingAccountDto = z.object({ legalName: z.string().min(2).max(200),
  taxId: z.string().regex(/^\d{11}$|^\d{14}$/), email: z.string().email() }).strict(); // dígito verificador no refine
export const SubscribeDto = z.object({ planCode: z.string().regex(/^[a-z0-9-]{2,40}$/) }).strict();
export const BillingSummaryResponse = z.object({ account: AccountOut, subscription: SubscriptionOut.nullable(),
  openInvoices: z.array(InvoiceOut), status: z.enum(['ACTIVE', 'PAST_DUE', 'READ_ONLY', 'CANCELED']) }).strict();
```

| Borda | Resposta |
|---|---|
| Dado antigo | Conta sem `BillingAccount` = sem assinatura; o guard só age com `BILLING_ENFORCEMENT=on` **e** conta `READ_ONLY` (usuário antigo nunca bloqueia por ausência de registro) |
| Repetição | `subscribe` com assinatura ativa → 409 `SUBSCRIPTION_EXISTS`; job rodando 2× no dia → `@@unique([subscriptionId, periodStart])` não duplica; webhook repetido → `@@unique([provider, providerEventId])`, 200 sem efeito; `createCharge` reexecutado com `providerChargeRef` nulo → `findChargeByExternalReference` antes de criar |
| Concorrência | Webhook × job na mesma fatura: transição por `updateMany where status in (...)`; quem chega depois vê 0 linhas e registra `IGNORED`. Duas abas assinando → `Subscription` com unique por conta ativa (`@@unique([billingAccountId])` sobre assinatura não cancelada: implementado como checagem na tx + `version`) |
| Uso errado | CPF/CNPJ inválido → 400 `INVALID_TAX_ID`; plano inexistente/inativo → 404 `PLAN_NOT_FOUND`; provedor desconhecido no webhook → 404; token errado → 401 sem gravar evento |
| Quem pode | Conta/assinatura: o próprio usuário (`BillingPolicy`, dono = `userId`); webhook: só o token do provedor; plano: só CLI |
| Contagem | Atraso conta dias corridos de `dueDate` (calendário SP); recomeça no pagamento |
| Limite que recusa × impresso | Guard recusa (402) só com `BILLING_ENFORCEMENT=on`; com `off` só registra `BillingNotice` |
| Efeito ao lado | Só o `BillingService` escreve `Invoice`/`BillingAccount.status`; o job escreve via serviço |
| Formato gravado | `externalReference` no provedor = `Invoice.id`; `BillingWebhookEvent.payload` sem CPF/CNPJ |

### 4.E1 — Tela declarativa

```prisma
model ScreenSpec { id String @id @default(cuid()); userId String; key String; title String
  origin String // TENANT|MODULE
  moduleInstallationId String?; specVersion Int; spec Json; version Int @default(0)
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; deletedAt DateTime?
  @@unique([userId, key]) }  // soft-delete reaproveita a linha no PUT (evita P2002 do reimport)
```

```ts
export const BLOCK_TYPES = ['table', 'form', 'kanban', 'calendar', 'chart', 'kpi'] as const;
const FieldName = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/);
const BlockBase = { id: z.string().regex(/^[a-z0-9-]{1,40}$/), table: z.string().min(1).max(64) };
export const BlockSpec = z.discriminatedUnion('type', [
  z.object({ ...BlockBase, type: z.literal('table'), columns: z.array(FieldName).min(1).max(30),
    defaultSort: z.object({ field: FieldName, dir: z.enum(['asc', 'desc']) }).strict().optional() }).strict(),
  z.object({ ...BlockBase, type: z.literal('form'), fields: z.array(FieldName).min(1).max(40) }).strict(),
  z.object({ ...BlockBase, type: z.literal('kanban'), groupBy: FieldName, cardTitle: FieldName,
    cardFields: z.array(FieldName).max(6), orderField: FieldName.optional() }).strict(),
  z.object({ ...BlockBase, type: z.literal('calendar'), start: FieldName, end: FieldName.optional(), title: FieldName }).strict(),
  z.object({ id: BlockBase.id, type: z.literal('chart'), analyticsDefinitionId: z.string() }).strict(),
  z.object({ id: BlockBase.id, type: z.literal('kpi'), analyticsDefinitionId: z.string() }).strict(),
]);
export const ScreenSpecV1 = z.object({ specVersion: z.literal(1), title: z.string().min(1).max(80),
  layout: z.enum(['single', 'tabs', 'grid']), blocks: z.array(BlockSpec).min(1).max(12),
  menu: z.object({ section: z.enum([...MODULE_CATEGORIES, 'custom']), order: z.number().int().min(0).max(999),
    persona: z.string().regex(/^[a-z0-9-]{2,40}$/).optional() /* E7.6 item 63; papel do tenant que controla acesso (F-MP-24 b) */ }).strict() }).strict();
export const PutScreenDto = z.object({ spec: ScreenSpecV1, version: z.number().int().min(0) }).strict();
export const ScreenValidationError = z.object({ path: z.string(), code: z.enum(['TABLE_NOT_FOUND', 'FIELD_NOT_FOUND',
  'FIELD_TYPE_MISMATCH', 'ANALYTICS_NOT_FOUND', 'DUPLICATE_BLOCK_ID']), detail: z.string() }).strict();
```

| Borda | Resposta |
|---|---|
| Dado antigo | Tenant sem nenhuma `ScreenSpec` vê só as telas de sistema; `specVersion` desconhecida na leitura → tela marcada "precisa atualizar", sem quebrar o menu |
| Repetição | `PUT` igual com a mesma `version` → 409 na 2ª (versão já avançou); `PUT` após `DELETE` revive a linha |
| Concorrência | `PUT` com `version` velha → 409 `SCREEN_VERSION_CONFLICT` (update condicional) |
| Uso errado | Spec inválida → 422 `SCREEN_SPEC_INVALID` com `ScreenValidationError[]`; chave de sistema → 409 `SCREEN_KEY_RESERVED`; tela inexistente → 404 |
| Quem pode | Dono da conta (`userId`); `origin` MODULE só pelo fluxo de instalação (E3), nunca pelo `PUT` |
| Contagem | 20 rascunhos de IA por hora por usuário (janela deslizante) → 429 |
| Efeito ao lado | Campo renomeado/arquivado depois (E2) → a tela continua salva; o validador roda na leitura e o bloco afetado mostra "campo indisponível" |
| Formato gravado | `spec` JSON no formato `ScreenSpecV1` (lido pelo FE e pelo kit) |

### 4.E2 — Estrutura de tabela

```ts
export const AddFieldDto = z.object({ expectedSchemaVersion: z.number().int().min(1),
  field: FieldDefinitionInput /* o schema de campo que o SchemaValidator já aceita */ }).strict();
export const PatchFieldDto = z.object({ expectedSchemaVersion: z.number().int().min(1),
  label: z.string().min(1).max(80).optional(), addOptions: z.array(z.string().min(1).max(80)).max(100).optional(),
  required: z.boolean().optional(), widenTo: z.enum(['longText', 'decimal']).optional() }).strict();
export const ArchiveFieldDto = z.object({ expectedSchemaVersion: z.number().int().min(1) }).strict();
export const CreateCustomTableDto = z.object({ name: z.string().min(1).max(80), category: TableCategory,
  fields: z.array(FieldDefinitionInput).min(1).max(60) }).strict();
export const StructureChangeResult = z.object({ tableId: z.string(), schemaVersion: z.number().int() }).strict();
export const SyncReport = z.object({ applied: z.array(z.object({ table: z.string(), rule: z.string() }).strict()),
  pending: z.array(z.object({ table: z.string(), rule: z.string(), reason: z.string(),
    sampleRowIds: z.array(z.string()).max(10) }).strict()) }).strict();
```

| Borda | Resposta |
|---|---|
| Dado antigo | Tabela com `schemaVersion` 1 e sem ledger de BASELINE → o serviço grava BASELINE antes da 1ª mudança (como o DT-VERSION-LEDGER já faz) |
| Repetição | Mesmo `AddField` 2× → 2ª com versão velha → 409; nome de campo existente → 409 `FIELD_EXISTS` |
| Concorrência | Mudança do usuário × `sync-preset` na mesma tabela: ambos exigem a versão esperada; o perdedor recebe 409 e o sync reprocessa no próximo ciclo |
| Uso errado | Tabela de outro usuário → 404; campo travado → 409 `FIELD_LOCKED`; ampliação fora da lista → 422 `TYPE_CHANGE_NOT_ALLOWED`; `required` com linhas vazias → 422 `REQUIRED_WITH_EMPTY_ROWS` + `count` |
| Quem pode | Dono da conta; `ADMIN` para `sync-preset` (como hoje) |
| Efeito ao lado | Só o `TableStructureService` escreve schema pelo caminho do usuário; telas (E1) revalidam na leitura |
| Formato gravado | `DynamicTableSchemaVersion` com `op` UPDATE e `origin` DIRECT |

### 4.E3 — API `/v1`, token, eventos

```prisma
model PartnerModule { id String @id @default(cuid()); slug String @unique; name String; partnerId String? /* E5 */
  status String @default("DRAFT") /* DRAFT|LISTED|DELISTED */; revenueShareEndedAt DateTime? /* E5 */ }
model PartnerModuleVersion { id String @id @default(cuid()); moduleId String; version String; manifest Json
  status String /* SUBMITTED|CHECKS_FAILED|IN_REVIEW|RETURNED|APPROVED|LIVE|OFFLINE|RETIRED */
  priceCents BigInt? /* E5 */; revenueShareBps Int? /* E5 */; approvedAt DateTime?; @@unique([moduleId, version]) }
model ModuleInstallation { id String @id @default(cuid()); userId String; moduleVersionId String
  grantedScopes Json; grantedPersonalFields Json; endpointUrl String? /* E3 teste; E4 interno */
  status String /* ACTIVE|SUSPENDED|UNINSTALLED; E7: PENDING_RUNTIME|FAILED */; installedAt DateTime @default(now()); uninstalledAt DateTime?
  @@index([userId, status]) }
model ModuleAccessToken { id String @id @default(cuid()); installationId String; prefix String @unique
  tokenHash String; createdAt DateTime @default(now()); revokedAt DateTime?; lastUsedAt DateTime? }
model ModuleDataAccessLog { id String @id @default(cuid()); installationId String; userId String; table String
  fields Json; op String /* READ|WRITE */; rowCount Int; at DateTime @default(now()); @@index([userId, at]) }
model EventDelivery { id String @id @default(cuid()); installationId String; sourceKey String /* rowVersion.id | lifecycle id */
  type String; status String /* PENDING|DELIVERED|DEAD */; attempts Int @default(0); nextAttemptAt DateTime
  lastError String?; deliveredAt DateTime?; @@unique([sourceKey, installationId]); @@index([status, nextAttemptAt]) }
```

```ts
export const ScopeGrant = z.record(z.string() /* internalName */, z.object({ read: z.boolean(), write: z.boolean(),
  fields: z.array(FieldName).min(1).max(100) }).strict());
export const ModuleManifestV1 = z.object({ id: z.string().regex(/^[a-z0-9-]{3,40}$/),
  version: z.string().regex(/^\d+\.\d+\.\d+$/), apiVersion: z.literal('1'), name: z.string().min(2).max(80),
  tables: z.array(ModuleTableDef).max(20), screens: z.array(ScreenSpecV1).max(20), scopes: ScopeGrant,
  events: z.array(z.enum(['row.created', 'row.updated', 'row.deleted', 'module.installed', 'module.uninstalled'])),
  egress: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)).max(10) /* F-MP-16 */,
  ai: z.object({ summary: z.string().min(20).max(400), sectors: z.array(z.string().max(40)).max(10),
    keywords: z.array(z.string().max(30)).max(20) }).strict() /* proposta do parceiro; a IA lê o texto aprovado (E7, F-MP-27) */,
  priceProposalCents: z.string().regex(/^\d+$/), contact: z.object({ email: z.string().email() }).strict() }).strict();
export const InstallDto = z.object({ moduleVersionId: z.string(), acceptedScopes: ScopeGrant,
  acceptedPersonalFields: z.array(z.object({ table: z.string(), field: FieldName }).strict()) }).strict();
export const V1ListRowsQuery = z.object({ cursor: z.string().optional(), limit: z.coerce.number().int().min(1).max(100).default(50),
  updatedSince: z.string().datetime().optional() }).strict();
export const V1Event = z.object({ id: z.string() /* = EventDelivery.sourceKey, chave de idempotência */,
  type: z.string(), installationId: z.string(), table: z.string().optional(), rowId: z.string().optional(),
  version: z.number().int().optional(), data: z.record(z.unknown()).optional(), occurredAt: z.string().datetime() }).strict();
// Cabeçalhos da entrega: X-Luminaris-Signature: sha256=<hmac do corpo bruto>; X-Luminaris-Event-Id
// Token: Authorization: Bearer lmod_<prefix>_<segredo 32 bytes base64url>
```

| Borda | Resposta |
|---|---|
| Dado antigo | Campo sem `personal` = `false`; tabela instalada antes da marca recebe pela sync (item 22) — até a sync rodar, o campo **não** é pessoal, então o E3 só abre instalação depois da sync dos módulos de pessoas (dependência de merge) |
| Repetição | Instalar a mesma versão 2× → 409 `ALREADY_INSTALLED`; entrega repetida carrega o mesmo `id` (o módulo deduplica); `POST /v1/rows` aceita `Idempotency-Key` (24 h) |
| Concorrência | Relay em 2 processos → `@@unique([sourceKey, installationId])` impede duplicar a entrega; marca d'água `(createdAt, id)` evita perder linha com mesmo `createdAt` |
| Uso errado | Token ausente/revogado → 401 `MODULE_TOKEN_INVALID`; tabela fora do escopo → 403 `SCOPE_TABLE`; campo fora do escopo na escrita → 403 `SCOPE_FIELD` (nunca descarte silencioso); escopo aceito ≠ pedido → 422 `SCOPE_MISMATCH`; campo pessoal sem eco → 422 `PERSONAL_FIELD_NOT_ACCEPTED` |
| Quem pode | Instalar/desinstalar: dono da conta; `/v1`: só token de instalação `ACTIVE` de versão não `OFFLINE` |
| Contagem | 600 req/min por token, janela de 60 s; tentativas de entrega contam por `EventDelivery` |
| Limite que recusa × impresso | 429 recusa; `ModuleDataAccessLog` só registra |
| Efeito ao lado | Escrita do módulo passa pelas regras e pontes normais; o ledger marca `origin` MODULE |
| Formato gravado | `V1Event` (lido pelo módulo do parceiro); `ModuleManifestV1` (lido pelo kit) |

### 4.E4 — Runtime

```prisma
model ModuleOutage { id String @id @default(cuid()); moduleVersionId String; startedAt DateTime; endedAt DateTime?
  reason String /* AUTOHEAL */ } // F-MP-26: base do crédito por queda (item 47)
model ModuleRuntimeState { id String @id @default(cuid()); moduleVersionId String @unique; containerRef String?
  state String /* STARTING|RUNNING|RESTARTING|OFFLINE */; restartsWindow Json; offlineReason String?; updatedAt DateTime @updatedAt }
model ModuleHealthSample { id String @id @default(cuid()); moduleVersionId String; bucketStart DateTime
  total Int; errors Int; probeFailures Int; @@unique([moduleVersionId, bucketStart]) }
model ModuleHealthAlert { id String @id @default(cuid()); moduleVersionId String; kind String /* ERROR_RATE|RESTARTS|OFFLINE */
  value Float; createdAt DateTime @default(now()); @@index([moduleVersionId, createdAt]) }
```

```ts
// API local do supervisor (socket Unix, segredo compartilhado)
export const SupervisorCommand = z.discriminatedUnion('op', [
  z.object({ op: z.literal('deploy'), moduleVersionId: z.string(), imageDigest: z.string().regex(/^sha256:[a-f0-9]{64}$/) }).strict(),
  z.object({ op: z.literal('stop'), moduleVersionId: z.string(), reason: z.enum(['OFFLINE', 'RETIRED']) }).strict(),
  z.object({ op: z.literal('syncTokens'), moduleVersionId: z.string() }).strict(),
]);
```

| Borda | Resposta |
|---|---|
| Repetição | `deploy` do mesmo digest → no-op; `stop` de parado → no-op |
| Concorrência | Um supervisor por máquina (trava de arquivo); comando com `moduleVersionId` em operação → 409 |
| Uso errado | Digest sem assinatura aprovada (E5) → recusa |
| Quem pode | Só o servidor do Luminaris (segredo do socket); voltar ao ar: `PLATFORM_ADMIN` |
| Contagem | Janela de reinícios 10 min deslizante; janela de erro 1 h em baldes de 5 min; alertas em 7 dias |

### 4.E5 — Parceiro e submissão

```prisma
model PartnerDeveloper { id String @id @default(cuid()); userId String @unique; legalName String; cnpj String @unique
  taxRegime String /* SIMPLES|PRESUMIDO|REAL */; simplesDeclarationAttachmentId String?; certifiedAt DateTime?
  regimeCheckedAt DateTime /* F-MP-19 a: conferência manual; > 12 meses trava o extrato */; regimeProofFileIds Json
  status String /* PENDING|ACTIVE|SUSPENDED */; createdAt DateTime @default(now()) }
model ModuleSubmission { id String @id @default(cuid()); moduleVersionId String @unique; artifactDigest String
  checks Json; status String /* RUNNING|CHECKS_FAILED|IN_REVIEW|RETURNED|APPROVED */; reviewNotes String?
  submittedAt DateTime @default(now()); decidedAt DateTime?; decidedByUserId String? }
model CessionAgreement { id String @id @default(cuid()); partnerId String; moduleVersionId String @unique
  contractVersion String; documentHash String; acceptedAt DateTime; acceptedByUserId String }
```

```ts
export const RegisterPartnerDto = z.object({ legalName: z.string().min(2).max(200), cnpj: z.string().regex(/^\d{14}$/),
  taxRegime: z.enum(['SIMPLES', 'PRESUMIDO', 'REAL']), simplesDeclarationAttachmentId: z.string().optional() }).strict()
  .refine(d => d.taxRegime !== 'SIMPLES' || !!d.simplesDeclarationAttachmentId, { path: ['simplesDeclarationAttachmentId'] });
export const ReviewDecisionDto = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('APPROVE'), priceCents: z.string().regex(/^\d+$/), revenueShareBps: z.number().int().min(0).max(10000) }).strict(),
  z.object({ decision: z.literal('RETURN'), notes: z.string().min(10).max(4000) }).strict(),
]);
```

| Borda | Resposta |
|---|---|
| Repetição | Submeter a mesma versão 2× → 409 `VERSION_EXISTS`; aprovar já aprovada → 409 |
| Uso errado | CNPJ com dígito inválido → 400; Simples sem declaração → 422; aprovar sem cessão aceita → 409 `CESSION_MISSING`; MEI: não há campo para ele (regime fora da lista) |
| Quem pode | Parceiro `ACTIVE` e certificado submete só módulo próprio; revisão e certificação: `PLATFORM_ADMIN` |
| Contagem | Prazo do F-MP-8 conta desde a última instalação ativa **e** a última versão aprovada; o que vier depois zera |

### 4.E5a — Porta de entrada do programa

```prisma
model PartnerApplication { id String @id @default(cuid()); cnpj String; openKey String? @unique /* = cnpj enquanto RECEIVED */
  legalName String; taxRegime String /* SIMPLES|PRESUMIDO|REAL */; contactName String; contactEmail String
  contactPhone String? /* PII: fora de log e da auditoria */; portfolioUrls Json; stack Json; sector String
  firstModuleIdea String; privacyVersion String; privacyAcceptedAt DateTime; pilotInviteId String?
  status String /* RECEIVED|ACCEPTED|REJECTED|EXPIRED */; triage Json?; firstModuleProposal Json? /* { priceCents, revenueShareBps } */
  crmLeadId String?; mirrorAttempts Int @default(0); sourceIpHash String; decidedAt DateTime?; decidedByUserId String?
  createdAt DateTime @default(now()); @@index([status, createdAt]); @@index([cnpj]) }
model PartnerPilotInvite { id String @id @default(cuid()); codeHash String @unique; label String; expiresAt DateTime; usedAt DateTime? }
model PartnerInvite { id String @id @default(cuid()); applicationId String @unique; tokenHash String @unique
  expiresAt DateTime; usedAt DateTime?; usedByUserId String? }
model PartnerTermsAcceptance { id String @id @default(cuid()); partnerId String; kind String /* PARTNERSHIP|DATA_PROCESSING */
  termVersion String; documentHash String; acceptedByUserId String; acceptedAt DateTime @default(now())
  @@unique([partnerId, kind, termVersion]) }
model PartnerSandboxGrant { id String @id @default(cuid()); partnerId String @unique; sandboxTenantUserId String
  tokenHash String @unique; issuedAt DateTime @default(now()); revokeReason String?; revokedAt DateTime? } // F-MP-21 c
model CertificationAttempt { id String @id @default(cuid()); partnerId String; moduleVersionId String @unique; apiMajor Int
  status String /* RUNNING|CHECKS_FAILED|IN_REVIEW|PASSED|FAILED */; startedAt DateTime @default(now()); decidedAt DateTime?
  @@index([partnerId, startedAt]) }
// PartnerDeveloper (item 41) ganha: applicationId String @unique; apiMajorCertified Int?;
// status PENDING|ACTIVE|RECERT_REQUIRED|SUSPENDED
```

```ts
export const PartnerApplicationDto = z.object({
  cnpj: z.string().regex(/^\d{14}$/), legalName: z.string().min(2).max(200),
  taxRegime: z.enum(['SIMPLES', 'PRESUMIDO', 'REAL']),
  contact: z.object({ name: z.string().min(2).max(120), email: z.string().email(),
    phone: z.string().regex(/^\+?\d{10,13}$/).optional() }).strict(),
  portfolioUrls: z.array(z.string().url().startsWith('https://')).min(1).max(5),
  stack: z.array(z.string().min(1).max(40)).min(1).max(15), sector: z.string().min(2).max(80),
  firstModuleIdea: z.string().min(30).max(2000), privacyVersion: z.string().min(1).max(20), privacyAccepted: z.literal(true),
  inviteCode: z.string().min(8).max(64).optional(),
  website: z.string().max(0).optional(), // isca: preenchida = robô
}).strict(); // dígito verificador do CNPJ no refine
export const PartnerApplicationReceipt = z.object({ applicationId: z.string(), status: z.literal('RECEIVED') }).strict();
export const TriageDecisionDto = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('ACCEPT'),
    checklist: z.object({ cnpjActive: z.literal(true), notMei: z.literal(true), portfolioOk: z.literal(true),
      ideaNotDuplicated: z.literal(true) }).strict(),
    firstModuleProposal: z.object({ priceCents: z.string().regex(/^\d+$/),
      revenueShareBps: z.number().int().min(0).max(10000) }).strict(),
    notes: z.string().max(4000).optional() }).strict(),
  z.object({ decision: z.literal('REJECT'), notes: z.string().min(10).max(4000) }).strict(),
]);
export const TriageAcceptResponse = z.object({ inviteUrl: z.string().url(), expiresAt: z.string().datetime() }).strict();
export const AcceptTermsDto = z.object({ inviteToken: z.string().min(32).max(128),
  acceptances: z.array(z.object({ kind: z.enum(['PARTNERSHIP', 'DATA_PROCESSING']), termVersion: z.string().min(1).max(20),
    documentHash: z.string().regex(/^[a-f0-9]{64}$/) }).strict()).length(2) }).strict()
  .refine(d => new Set(d.acceptances.map(a => a.kind)).size === 2);
export interface PartnerSandboxPort { // F-MP-21 c: tudo na nossa infra, revogação imediata
  issue(partnerId: string): Promise<{ grantId: string; token: string /* mostrado uma vez */ }>;
  revoke(grantId: string, reason: string): Promise<void>; // token → 401 na próxima chamada; tenant congelado
}
```

| Borda | Resposta |
|---|---|
| Dado antigo | `PartnerDeveloper` criado pelo E5 antes do E5a (sem `applicationId`) → tratado como convite direto do dono; só o `PLATFORM_ADMIN` cria assim |
| Repetição | 2ª candidatura do mesmo CNPJ com uma `RECEIVED` → 409 `APPLICATION_OPEN`; depois de `REJECTED` pode voltar após 90 dias (409 `REAPPLY_TOO_SOON` antes); convite usado 2× → 410 `INVITE_USED`; termos aceitos 2× na mesma versão → 200 sem nova linha |
| Concorrência | Duas candidaturas simultâneas do mesmo CNPJ → `openKey @unique` deixa só uma (a outra 409); dois admins decidindo a mesma → transição condicional `RECEIVED→…`, o segundo recebe 409 `ALREADY_DECIDED`; 6º aceite simultâneo no piloto → contagem dentro da tx com a transição |
| Uso errado | CNPJ com dígito inválido → 400 `INVALID_CNPJ`; regime fora da lista (MEI) → 400; código de piloto inválido/expirado → 403 `INVITE_CODE_INVALID`; isca preenchida → 202 sem gravar (não revela ao robô); token de convite expirado → 410 `INVITE_EXPIRED` |
| Quem pode | Candidatura: anônimo (por modo e limite); triagem, convites do piloto, revogação: `PLATFORM_ADMIN`; termos e portal: o usuário que usou o convite |
| Contagem | 5 envios por hora por IP (janela deslizante, IP só como hash); piloto conta `ACCEPTED`; certificação: automático livre até 10/dia, revisão humana até 2 reprovações por 30 dias e 4 no total (F-MP-23 a'); relógio de revogação do sandbox = o do F-MP-8 |
| Limite que recusa × impresso | 429/409/403 recusam; falha do espelho no CRM só registra e alerta |
| Efeito ao lado | Só o serviço de `partners` escreve no lead do tenant da plataforma (pela porta do motor); o FE da landing não fala com o CRM |
| Formato gravado | Lead no CRM com `source` = `partner-application` e referência `applicationId`; `PartnerApplication.triage` com o checklist e a nota |

### 4.E6 — Adicional e repasse

```prisma
model SubscriptionItem { id String @id @default(cuid()); subscriptionId String; kind String @default("ADDON")
  moduleInstallationId String @unique; priceCents BigInt; revenueShareBps Int; startedAt DateTime; endsAt DateTime? }
model PayoutEntry { id String @id @default(cuid()); partnerId String; invoiceLineId String @unique; invoiceId String
  baseCents BigInt; shareBps Int; amountCents BigInt; status String /* HELD|AVAILABLE|REVERSED|PAID */
  availableAt DateTime; payoutId String?; createdAt DateTime @default(now()); @@index([partnerId, status]) }
model PayoutAdjustment { id String @id @default(cuid()); partnerId String; sourceEntryId String @unique
  amountCents BigInt /* negativo */; reason String /* REFUND|CHARGEBACK */; payoutId String?; createdAt DateTime @default(now()) }
model PartnerPayout { id String @id @default(cuid()); partnerId String; periodMonth String /* YYYY-MM */
  totalCents BigInt; carriedInCents BigInt; status String /* DRAFT|APPROVED|INVOICE_ATTACHED|PAID|CARRIED */
  invoiceFileId String? /* nota da PJ, valor = totalCents (F-MP-17 a) */; proofFileId String?; paidAt DateTime?
  @@unique([partnerId, periodMonth]) }
```

Regra de soma (invariante testável): para cada fatura paga,
`Σ linhas = grossCents`; `Σ feeAllocatedCents = feeCents`; e para cada linha de adicional,
`amountCents(parceiro) + parte da Luminaris + feeAllocatedCents = amountCents(linha)`.

| Borda | Resposta |
|---|---|
| Dado antigo | Fatura do E0 sem linhas de adicional → nenhum `PayoutEntry`; linha sem `feeAllocatedCents` (paga antes do E6) → rateio feito na 1ª leitura do repasse, nunca retroativo a extrato `PAID` |
| Repetição | Webhook `PAID` repetido → `@@unique([invoiceLineId])` não duplica entrada; estorno repetido → `@@unique([sourceEntryId])` |
| Concorrência | Liberação (job) × estorno (webhook) na mesma entrada: transição condicional `HELD→AVAILABLE` × `HELD→REVERSED`; quem perde vê 0 linhas e, se a entrada já está `AVAILABLE`, o estorno cria ajuste |
| Uso errado | Parceiro sem CNPJ/cessão → extrato fica `DRAFT` com motivo; percentual > 10000 bps → 400 |
| Quem pode | Extrato: o parceiro dono e `PLATFORM_ADMIN`; aprovar/pagar: `PLATFORM_ADMIN` |
| Contagem | Carência única de 30 dias corridos desde `paidAt` (F-MP-18 b); extrato por mês civil de `availableAt` (calendário SP) |
| Formato gravado | Extrato CSV `payout-<partnerId>-<YYYY-MM>.csv` com uma linha por entrada/ajuste (lido pelo dono para pagar, F-MP-17 a) |

### 4.E7 — Construção guiada

```prisma
model GuideProposal { id String @id @default(cuid()); userId String; sessionId String; kind String /* ADD_MODULE|ADD_PARTNER_MODULE|ADD_SCREEN|READ_ONLY_MODULE */
  payload Json /* GuideAction */; status String @default("PROPOSED") /* PROPOSED|REQUESTED|APPLYING|APPLIED|REJECTED|FAILED|EXPIRED */
  install Json? /* InstallDto do pedido, ADD_PARTNER_MODULE */; requestedAt DateTime?; confirmedBy String? /* ADMIN */; rejectReason String?
  result Json?; error String?; expiresAt DateTime; appliedAt DateTime?; createdAt DateTime @default(now())
  @@index([userId, status]) @@index([sessionId]) }
model ModuleActivation { id String @id @default(cuid()); userId String; moduleKey String; readOnlySince DateTime?
  updatedAt DateTime @updatedAt; @@unique([userId, moduleKey]) } // F-MP-25 somente leitura; só módulo do núcleo
// PartnerModuleVersion (E3/E5) ganha: aiSummaryApproved String? /* texto que a IA lê; gravado na revisão, F-MP-27 */
//   e overlapsCoreApproved Json /* ModuleKey[] do núcleo sobreposto; gravado na revisão; núcleo primeiro, F-MP-27 */
// ModuleInstallation (E3) ganha os estados PENDING_RUNTIME e FAILED (item 69)
```

```ts
export const CatalogKey = z.string().regex(/^(core:[A-Z0-9-]{2,20}|partner:[a-z0-9-]{3,40}@\d+\.\d+\.\d+)$/);
export const CatalogEntry = z.object({ key: CatalogKey, origin: z.enum(['core', 'partner']), name: z.string(),
  category: z.string(), aiSummary: z.string().max(400).nullable(), priceCents: z.string().regex(/^\d+$/).nullable(),
  partnerName: z.string().nullable(), personalFields: z.array(z.object({ table: z.string(), field: FieldName }).strict()),
  scopes: ScopeGrant.nullable(), dependsOn: z.array(CatalogKey) }).strict();
export const CatalogResponse = z.object({ entries: z.array(CatalogEntry).max(500), generatedAt: z.string().datetime() }).strict();
export const QuoteDto = z.object({ moduleKeys: z.array(CatalogKey).max(50) }).strict();
export const QuoteResponse = z.object({ planCode: z.string(), baseCents: z.string(), addons: z.array(z.object({
  key: CatalogKey, priceCents: z.string(), firstCycleProrationCents: z.string().nullable() }).strict()),
  monthlyTotalCents: z.string() /* base + Σ adicionais */ }).strict();
export const GuideAction = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ADD_MODULE'), moduleKey: CatalogKey }).strict(),
  z.object({ kind: z.literal('ADD_PARTNER_MODULE'), moduleKey: CatalogKey }).strict() /* confirmação exige InstallDto (item 28) */,
  z.object({ kind: z.literal('ADD_SCREEN'), key: z.string().regex(/^[a-z0-9-]{2,40}$/), spec: ScreenSpecV1 }).strict(),
  z.object({ kind: z.literal('READ_ONLY_MODULE'), moduleKey: CatalogKey }).strict(),
]);
export const GuideTurnDto = z.object({ message: z.string().min(1).max(2000) }).strict();
export const GuideTurnResponse = z.object({ reply: z.string(), proposals: z.array(z.object({ id: z.string(),
  action: GuideAction, expiresAt: z.string().datetime() }).strict()).max(5),
  accountingNotice: z.enum(['NONE', 'NO_BRIDGE_FOR_SECTOR']) /* item 64: o FE mostra o texto fixo */ }).strict();
export const RequestProposalDto = z.object({ install: InstallDto.optional() /* obrigatório em ADD_PARTNER_MODULE; dono da conta */ }).strict();
export const ConfirmProposalDto = z.object({}).strict(); /* ADMIN; aplica o install gravado no pedido */
export const RejectProposalDto = z.object({ reason: z.string().min(3).max(500).optional() /* obrigatório quando ADMIN */ }).strict();
export const GuidedSetupReport = z.object({ core: z.literal('OK'), partners: z.array(z.object({ key: CatalogKey,
  status: z.enum(['ACTIVE', 'PENDING_RUNTIME', 'FAILED', 'SKIPPED_NO_CONSENT']), error: z.string().optional() }).strict()) }).strict();
```

| Borda | Resposta |
|---|---|
| Dado antigo | Tenant que fez o setup antes do E7 entra no guia sem marca nenhuma; `ScreenSpec` sem `persona` aparece no menu como hoje; versão de parceiro aprovada sem `aiSummaryApproved` não aparece para a IA (aparece no Controle Total e no catálogo) — o servidor nunca inventa o texto; instalação gravada antes do E7 só tem os estados antigos, todos válidos |
| Repetição | Pedir a mesma proposta 2× → 409 `PROPOSAL_ALREADY_REQUESTED`; confirmar a mesma proposta 2× → 1 aplicação, a 2ª recebe 409 `PROPOSAL_ALREADY_APPLIED`; a cotação é leitura pura; reenviar o setup com o mesmo módulo de parceiro → 409 `ALREADY_INSTALLED` do item 28, que o relatório trata como `ACTIVE`/`PENDING_RUNTIME` já existente |
| Concorrência | Dois `ADMIN` confirmando a mesma proposta: `updateMany where status = REQUESTED`, quem perde vê 0 linhas e recebe 409; dono recusando × `ADMIN` confirmando: a primeira transição vence, a outra recebe 409; supervisor levando `PENDING_RUNTIME → ACTIVE` × usuário desinstalando: transição condicional, a desinstalação vence e nenhum `SubscriptionItem` nasce; dois `READ_ONLY_MODULE` → `@@unique([userId, moduleKey])` |
| Uso errado | Chave fora do catálogo → 422 `MODULE_NOT_IN_CATALOG`; proposta vencida → 410 `PROPOSAL_EXPIRED`; guia antes do setup → 409 `SETUP_NOT_DONE`; `ADD_PARTNER_MODULE` pedido sem `install` → 422 `CONSENT_REQUIRED`; confirmar proposta não pedida → 409 `PROPOSAL_NOT_REQUESTED`; desligar com dependente → 409 `MODULE_HAS_DEPENDENTS`; com trava contábil → 409 `MODULE_LOCKED_BY_ACCOUNTING`; cotação com a flag desligada → 404 `FEATURE_DISABLED`; proposta que cite razão, lançamento, imposto ou ponte → descartada pelo validador (item 64) |
| Quem pode | Guia, pedir proposta e aceitar escopo de parceiro (item 28): o dono da conta; confirmar, aplicar e recusar com motivo (inclusive pôr em somente leitura): `ADMIN` da plataforma (`canAdministerPresets`, M21; F-UT-7 a); catálogo e cotação: usuário logado do tenant; funcionário do tenant: nenhum destes (F-UT-7 a) |
| Contagem | 30 turnos do guia por hora por usuário (429), janela deslizante de 60 min; proposta expira 24 h após `createdAt` se não for pedida; pedida, 7 dias após `requestedAt`; aviso de `PENDING_RUNTIME` aos 72 h desde `installedAt`; o catálogo entregue à IA tem no máximo 200 entradas (pré-filtradas por setor e palavra-chave) |
| Limite que recusa × impresso | 429/409/410/422 recusam; o aviso de 72 h e o `accountingNotice` só mostram |
| Efeito ao lado | O guia só chama os serviços donos (`ModuleInstallService`, telas do E1, instalação do item 28, `ModuleActivation`); auditoria `guide.proposal.applied`, `module.read_only`, `module.enabled` entram na allowlist do `auditCanonical.ts` no mesmo PR; o texto do parceiro entra no prompt como dado citado e a saída da IA é restrita ao conjunto de chaves |
| Formato gravado | `GuideProposal.payload` = `GuideAction` (lido pelo aplicador); chave de catálogo `core:<ModuleKey>` ou `partner:<slug>@<semver>` (lida por wizard, guia, cotação e validador) |

## Critérios de aceite (DoR)

Verificação pela camada de `docs/operating-manual/TESTES.md`. Enquanto o projeto `acceptance` não estiver no
`server/jest.config.js`, fluxo HTTP + banco vai em `*.integration.test.ts` (regra 3 do DOR-TEMPLATE).

### E0 — Cobrança

1. **Dado** uma conta com `BillingAccount` e plano `base` ativo, **quando** o usuário assina, **então** existem 1
   `Subscription` ACTIVE, 1 `Invoice` OPEN com 1 linha BASE igual a `priceCents` e `providerChargeRef` gravado (provedor
   falso) — *Verificação:* `billing.subscribe.integration.test.ts`
2. **Dado** uma fatura OPEN, **quando** chega o webhook `CHARGE_PAID` duas vezes com o mesmo `providerEventId`, **então**
   a fatura fica PAID com `paidAt`, `feeCents` e `netCents`, há 1 `BillingWebhookEvent` APPLIED e a 2ª resposta é 200
   sem efeito — *Verificação:* `billing.webhook.integration.test.ts`
3. **Dado** um webhook com token errado ou corpo malformado, **quando** chega, **então** a resposta é 401/400 e nada é
   gravado — *Verificação:* `AsaasBillingProvider.test.ts` + `billing.webhook.integration.test.ts`
4. **Dado** `BILLING_ENFORCEMENT=on` e fatura vencida há 15 dias, **quando** o dunning roda e o usuário faz `POST` numa
   tabela, **então** a conta está READ_ONLY, a resposta é 402 `BILLING_READ_ONLY`, `GET` e exportação respondem 200, e o
   webhook de pagamento devolve ACTIVE na mesma transação — *Verificação:* `billing.dunning.integration.test.ts`
5. **Dado** o job de ciclo rodando 2 vezes no mesmo dia, **quando** termina, **então** há exatamente 1 fatura por
   `(subscriptionId, periodStart)` e 1 cobrança no provedor (a 2ª passada acha pela `externalReference`) —
   *Verificação:* `BillingCycleScheduler.integration.test.ts`
- [ ] Valor de 4990 centavos vai ao provedor como `"49.90"` e 1 centavo como `"0.01"` (conversão por string, sem float) — *Verificação:* `money.toProviderValue.test.ts`
- [ ] A tela de assinatura mostra plano, faturas, link e a faixa de só leitura em pt e en — *Verificação:* `vitest` `BillingPage.test.tsx` + paridade i18n
- [ ] **Não funcional:** webhook processado em p95 ≤ 300 ms e job de ciclo com 1 000 assinaturas ≤ 30 s, medidos no teste de integração com SQLite local — *Verificação:* `billing.perf.integration.test.ts`

### E1 — Telas declarativas

1. **Dado** uma especificação com bloco `kanban` agrupado por campo `text`, **quando** o usuário faz `PUT`, **então** a
   resposta é 422 `SCREEN_SPEC_INVALID` com `path` `blocks[0].groupBy` e código `FIELD_TYPE_MISMATCH`, e nada é gravado —
   *Verificação:* `ScreenSpecValidator.test.ts` + `screens.integration.test.ts`
2. **Dado** duas abas com a mesma tela na `version` 3, **quando** as duas fazem `PUT`, **então** uma grava (versão 4) e a
   outra recebe 409 `SCREEN_VERSION_CONFLICT` — *Verificação:* `screens.integration.test.ts`
3. **Dado** um prompt de tela, **quando** chama `POST /api/screens/draft` com LLM falso, **então** volta a tela e os
   erros do validador e nenhuma `ScreenSpec` é criada; o 21º pedido na hora recebe 429 — *Verificação:*
   `screens.draft.integration.test.ts`
- [ ] O Kanban abre pela tela de sistema `kanban` via `ScreenRenderer`, e os testes de `kanban/__tests__` passam com as mesmas asserções (só caminhos de import mudam) — *Verificação:* `vitest`
- [ ] Bloco com erro de render mostra "bloco indisponível" e os outros blocos da tela continuam — *Verificação:* `vitest` `ScreenRenderer.test.tsx`
- [ ] O menu do dashboard lista as telas de `/api/screens` na seção e ordem da especificação — *Verificação:* `vitest` + build de produção do `my-app`
- [ ] **Não funcional:** validação de uma tela de 12 blocos ≤ 50 ms (média de 100 execuções no teste unitário) — *Verificação:* `ScreenSpecValidator.perf.test.ts`

### E2 — Estrutura e sync

1. **Dado** uma tabela na `schemaVersion` 4, **quando** o usuário adiciona um campo com `expectedSchemaVersion` 4,
   **então** a tabela vai a 5 e há 1 `DynamicTableSchemaVersion` UPDATE/DIRECT; repetir com 4 → 409
   `SCHEMA_VERSION_CONFLICT` — *Verificação:* `tableStructure.integration.test.ts`
2. **Dado** o campo `total` de `sales` lido por ponte contábil, **quando** o usuário tenta arquivá-lo ou mudar o tipo,
   **então** a resposta é 409 `FIELD_LOCKED` com `reason` BRIDGE e o schema não muda — *Verificação:*
   `tableStructure.integration.test.ts`
3. **Dado** um tenant instalado antes da escala (sem o `deleteConstraints` de `employees → schedules`), **quando** o
   `sync-preset` roda, **então** a restrição chega ao tenant, os `selectOverrides` continuam e apagar funcionário com
   escala viva passa a ser recusado (fecha `L-20261127-005112-ebaa`) — *Verificação:* `presetSync.full.integration.test.ts`
4. **Dado** `required: true` num campo com 7 linhas vazias, **quando** o usuário aplica, **então** 422
   `REQUIRED_WITH_EMPTY_ROWS` com `count` 7 — *Verificação:* `tableStructure.integration.test.ts`
- [ ] A tela de configuração adiciona, renomeia e arquiva campo e explica o 409 de versão — *Verificação:* `vitest` `TableFieldsEditor.test.tsx`
- [ ] **Não funcional:** sync de preset num tenant de 20 tabelas ≤ 5 s e checagem de `required` em tabela de 10 000 linhas ≤ 2 s, em SQLite local — *Verificação:* `presetSync.perf.integration.test.ts`

### E3 — API `/v1`, token, eventos

1. **Dado** uma instalação com escopo `customers.read` nos campos `name` e `tier` (sem pessoais aceitos além de
   `name`), **quando** o módulo lista linhas, **então** cada linha traz só `id`, `name`, `tier`, e há 1
   `ModuleDataAccessLog` READ com `fields` `["name"]` — *Verificação:* `v1.rows.integration.test.ts`
2. **Dado** o mesmo token, **quando** o módulo grava `phone` (fora do escopo), **então** 403 `SCOPE_FIELD` e nenhuma
   versão de linha nova — *Verificação:* `v1.rows.integration.test.ts`
3. **Dado** token revogado (desinstalação), **quando** o módulo chama `/v1`, **então** 401 `MODULE_TOKEN_INVALID`; as
   tabelas do módulo e os dados continuam no tenant — *Verificação:* `modules.install.integration.test.ts`
4. **Dado** 3 linhas criadas na tabela assinada e o relay rodando em 2 execuções simultâneas, **quando** terminam,
   **então** há exatamente 3 `EventDelivery` e o receptor falso recebe 3 eventos com assinatura HMAC válida; o 5º erro
   seguido do receptor põe a entrega em `DEAD` — *Verificação:* `outboxRelay.integration.test.ts`
5. **Dado** escopo aceito diferente do pedido no manifesto, **quando** instala, **então** 422 `SCOPE_MISMATCH` e nada
   é criado (nem tabela, nem token) — *Verificação:* `modules.install.integration.test.ts`
- [ ] Nenhuma rota `/v1` alcança model Prisma de contabilidade ou fiscal (teste que percorre o router e confere a lista de serviços injetados) — *Verificação:* `v1.boundary.test.ts`
- [ ] **Não funcional:** `GET /v1/tables/:t/rows?limit=100` em tabela de 10 000 linhas p95 ≤ 200 ms; autenticação do token ≤ 10 ms p95; atraso do relay p95 ≤ 60 s com o job a cada 15 s — *Verificação:* `v1.perf.integration.test.ts`

### E4 — Runtime e autoheal

1. **Dado** um módulo cujo `/health` falha, **quando** passam 3 sondas (≤ 90 s), **então** o supervisor reinicia o
   contêiner; no 4º reinício em 10 min a versão fica OFFLINE, o token responde 503 `MODULE_OFFLINE` e as entregas ficam
   PENDING — *Verificação:* `supervisor.autoheal.test.ts` (Docker falso) + `moduleHealth.integration.test.ts`
2. **Dado** 100 entregas na hora com 3 falhas (3%), **quando** o `ModuleHealthScheduler` roda, **então** há 1 alerta
   ERROR_RATE e o módulo segue no ar; com 11 falhas (11%) fica OFFLINE — *Verificação:* `moduleHealth.integration.test.ts`
3. **Dado** um contêiner de teste, **quando** tenta abrir conexão com o banco do host, com a internet ou ler o socket do
   Docker, **então** as três falham; com a API do Luminaris, passa — *Verificação:* `runbook-tela` E4 (VPS de
   homologação; roteiro no PR)
- [ ] Os tokens chegam ao contêiner só por arquivo em `tmpfs` (inspeção do contêiner não mostra token em `Env`) — *Verificação:* `supervisor.tokens.test.ts`
- [ ] O painel `platform/modules` mostra estado, erro 1 h, reinícios e a ação "voltar ao ar" só para `PLATFORM_ADMIN` (outro papel recebe 403) — *Verificação:* `vitest` + `platformModules.integration.test.ts`
- [ ] **Não funcional:** por contêiner, CPU ≤ 0,5 núcleo, memória ≤ 256 MiB, ≤ 128 processos, disco gravável ≤ 512 MiB; todos os módulos juntos ≤ 25% da CPU e ≤ 1,5 GiB da VPS; com 5 módulos a 100% dos seus tetos, o p95 da API do Luminaris piora ≤ 10% (teste de carga na VPS de homologação) — *Verificação:* `runbook-tela` E4

### E5 — Kit e submissão

1. **Dado** um módulo do kit que lê `customers.phone` sem declarar no manifesto, **quando** é submetido, **então** a
   varredura de escopo reprova, a submissão fica `CHECKS_FAILED` com o achado e nada vai à revisão humana —
   *Verificação:* `submission.checks.integration.test.ts`
2. **Dado** uma versão em revisão sem `CessionAgreement` aceito, **quando** o admin aprova, **então** 409
   `CESSION_MISSING` e a versão não vai ao catálogo — *Verificação:* `partners.review.integration.test.ts`
3. **Dado** um módulo sem instalação ativa e sem versão nova há 6 meses, **quando** o job mensal roda, **então** fica
   DELISTED com `revenueShareEndedAt`, instalações existentes continuam ACTIVE; aos 3 meses só há aviso —
   *Verificação:* `PartnerRightsScheduler.integration.test.ts`
- [ ] Cadastro de parceiro recusa CPF (campo só aceita 14 dígitos) e Simples sem declaração (422) — *Verificação:* `partners.register.integration.test.ts`
- [ ] O kit e o servidor usam o mesmo `ModuleManifestV1` (o build do kit falha se o arquivo divergir) — *Verificação:* `node --test` em `partner-kit/test/manifest-sync.test.mjs`
- [ ] **Não funcional:** checagens automáticas de uma submissão do kit-exemplo ≤ 15 min; a varredura de escopo acha 10 de 10 violações plantadas no conjunto de fixtures — *Verificação:* `submission.checks.integration.test.ts`

### E5a — Porta de entrada do programa

1. **Dado** `PARTNER_APPLICATIONS_MODE=invite` e um código de piloto válido, **quando** a landing envia candidatura
   válida, **então** a resposta é 201 com `RECEIVED`, o código fica usado, e em até 5 min existe um lead no CRM do
   tenant da plataforma com `crmLeadId` gravado na candidatura — *Verificação:* `partnerApplications.integration.test.ts`
2. **Dado** uma candidatura `RECEIVED` do CNPJ X, **quando** chegam mais duas do mesmo CNPJ ao mesmo tempo, **então**
   as duas recebem 409 `APPLICATION_OPEN` e existe 1 registro só — *Verificação:* `partnerApplications.concurrency.integration.test.ts`
3. **Dado** modo `closed`, **quando** chega candidatura, **então** 403 `APPLICATIONS_CLOSED`; com a isca preenchida,
   202 sem gravar; o 6º envio na hora pelo mesmo IP recebe 429 — *Verificação:* `partnerApplications.integration.test.ts`
4. **Dado** 5 parceiros aceitos no piloto, **quando** o admin aceita a 6ª candidatura, **então** 409 `PILOT_FULL` e a
   candidatura segue `RECEIVED` — *Verificação:* `partnerTriage.integration.test.ts`
5. **Dado** convite usado e só o termo de parceria aceito, **quando** o parceiro pede o kit, **então** 403
   `TERMS_MISSING` e nenhum `PartnerSandboxGrant` é criado — *Verificação:* `partnerOnboarding.integration.test.ts`
6. **Dado** o exercício de certificação que lê campo fora do escopo, **quando** é submetido, **então** a tentativa fica
   `CHECKS_FAILED` e não há `certifiedAt`; o exercício correto aprovado na revisão grava `certifiedAt`, `ACTIVE` e
   `apiMajorCertified`, e a versão de certificação nunca aparece no catálogo — *Verificação:* `certification.integration.test.ts`
7. **Dado** parceiro certificado no `/v1` 1, **quando** o `/v1` passa a 2, **então** ele fica `RECERT_REQUIRED`, submissão
   nova recebe 409 `RECERTIFICATION_REQUIRED` e os módulos no ar seguem; e **quando** um módulo dele é posto `OFFLINE`
   pela 2ª vez em 90 dias, **então** ele fica `SUSPENDED`, os módulos dele somem do catálogo para novos assinantes (409 `PARTNER_SUSPENDED`), a
   submissão de módulo novo recebe 409 e a de versão patch `purpose: FIX` é aceita; e **quando** a correção completa 30
   dias `LIVE` sem alerta, **então** ele volta a `ACTIVE` — *Verificação:* `partnerLifecycle.integration.test.ts`
- [ ] Espelho no CRM que falha 12 vezes deixa a candidatura `RECEIVED` e mostra alerta no painel de triagem — *Verificação:* `PartnerApplicationMirrorScheduler.integration.test.ts`
- [ ] Nenhum log nem evento de auditoria leva e-mail, telefone ou IP em claro da candidatura (só hash do IP) — *Verificação:* `partnerApplications.pii.test.ts`
- [ ] A fila de triagem e o portal do parceiro aparecem em pt e en; outro papel em `platform/partners` recebe 403 — *Verificação:* `vitest` + paridade i18n + build de produção do `my-app`
- [ ] **Não funcional:** `POST` de candidatura p95 ≤ 300 ms; espelho no CRM p95 ≤ 5 min; certificação automática ≤ 15 min (mesma meta do E5), medidos em SQLite local e no exercício do kit — *Verificação:* `partnerApplications.perf.integration.test.ts` + `certification.integration.test.ts`

### E6 — Adicional e repasse

1. **Dado** módulo de 3000 centavos instalado com 20 dias restantes num ciclo de 30 dias, **quando** a próxima fatura é gerada,
   **então** ela tem linha ADDON 3000 e PRORATION `floor(3000 × 20 / 30)` = 2000 — *Verificação:*
   `addonInvoice.integration.test.ts`
2. **Dado** fatura paga de 10 000 (base 7000 + adicional 3000) com taxa 199, 2000 bps de percentual, **quando** o
   webhook `PAID` chega, **então** a taxa rateada fica 139 na base e 60 no adicional (139,3 e 59,7; o centavo que sobra
   vai ao maior resto), a entrada do parceiro é `floor((3000 − 60) × 0,2)` = 588, `HELD` até `paidAt` + 30 dias, e a regra de soma fecha no centavo —
   *Verificação:* `payout.integration.test.ts`
   **E dado** adicional de 3000 num ciclo de 30 dias com `ModuleOutage` somando 74 h, **quando** o ciclo fecha, **então** a
   fatura seguinte traz `OUTAGE_CREDIT` de `−floor(3000 × 3 / 30)` = −300 e o extrato do parceiro uma entrada de
   `−floor(300 × 0,2)` = −60; queda marcada como da VPS não gera linha — *Verificação:* `outageCredit.integration.test.ts`
3. **Dado** entrada já `AVAILABLE`, **quando** chega `CHARGE_CHARGEBACK`, **então** nasce 1 `PayoutAdjustment` de −588 e
   o extrato seguinte desconta; extrato com total negativo fica `CARRIED` — *Verificação:* `payout.integration.test.ts`
4. **Dado** liberação e estorno da mesma entrada ao mesmo tempo, **quando** os dois rodam, **então** a entrada termina
   em um só estado final e nunca há ajuste sem entrada liberada — *Verificação:* `payout.concurrency.integration.test.ts`
- [ ] O extrato CSV tem uma linha por entrada/ajuste e o total bate com `PartnerPayout.totalCents` — *Verificação:* `payoutStatement.test.ts`
- [ ] **Não funcional:** extrato de 1 000 entradas gerado em ≤ 10 s; diferença de soma = 0 centavo em 10 000 faturas geradas aleatoriamente (teste de propriedade) — *Verificação:* `payout.property.test.ts`

### E7 — Construção guiada

1. **Dado** um módulo de parceiro `LISTED` com `aiSummaryApproved` e `PARTNER_CATALOG_ENABLED=true`, **quando** a entrevista
   chega a `MATCHING_PRESET`, **então** as opções do `ModuleSuggester` incluem `partner:<slug>@<versão>`; com a flag
   desligada, as opções são só `core:*` — *Verificação:* `ModuleSuggester.catalog.test.ts`
2. **Dado** que a IA devolve uma chave que não está no catálogo, **quando** o servidor valida a sugestão, a confirmação ou
   a proposta do guia, **então** a chave é descartada da sugestão e a confirmação responde 422 `MODULE_NOT_IN_CATALOG`
   sem instalar nada; e **dado** parceiro com `overlapsCoreApproved = ['EST-0']` e `EST-0` disponível ao tenant,
   **quando** a IA o sugere sem pedido explícito, **então** ele sai da sugestão, e **quando** o usuário o escolhe no
   catálogo, **então** ele fica — *Verificação:* `CatalogSelectionValidator.test.ts` + `guide.integration.test.ts`
3. **Dado** um módulo de parceiro que lê um campo pessoal, **quando** o usuário confirma o wizard sem marcar o campo,
   **então** o módulo não é instalado, o relatório traz `SKIPPED_NO_CONSENT` e o núcleo fica instalado — *Verificação:*
   `guidedSetup.integration.test.ts`
4. **Dado** o contêiner do parceiro fora do ar, **quando** o wizard instala o módulo, **então** as tabelas existem, a
   instalação fica `PENDING_RUNTIME` e não há `SubscriptionItem`; **quando** o supervisor vê o contêiner `RUNNING`,
   **então** a instalação vira `ACTIVE` e nasce exatamente 1 `SubscriptionItem` — *Verificação:*
   `guidedInstall.integration.test.ts`
5. **Dado** uma falha na emissão do token depois de criar as tabelas, **quando** a instalação do parceiro roda, **então**
   o token fica revogado, as tabelas vazias criadas na tentativa ficam apagadas (soft), a instalação fica `FAILED` e o
   núcleo e os outros parceiros seguem intactos — *Verificação:* `guidedInstall.compensation.integration.test.ts`
6. **Dado** um tenant com setup concluído cujo dono pediu ao guia um módulo do núcleo, **quando** dois `ADMIN` confirmam a
   proposta pedida em paralelo, **então** o módulo é instalado uma vez no tenant do dono, com o `ADMIN` como autor na trilha (sem o 403 do `assertCanProvision`) e a outra confirmação
   recebe 409 `PROPOSAL_ALREADY_APPLIED` — *Verificação:* `guide.concurrency.integration.test.ts`
7. **Dado** um setor sem ponte contábil (seleção sem `PES-0`+`VEN-0`), **quando** a entrevista ou o guia termina,
   **então** a resposta traz `accountingNotice = NO_BRIDGE_FOR_SECTOR` e nenhuma proposta cita razão, lançamento,
   imposto ou ponte — *Verificação:* `accountingCoverage.test.ts` + `guide.integration.test.ts`
8. **Dado** plano base de 9900 centavos e dois adicionais de 3000 e 1500, **quando** o wizard pede a cotação com
   `WIZARD_PRICING_ENABLED=true`, **então** `monthlyTotalCents` = 14400; com a flag desligada, 404 `FEATURE_DISABLED`
   — *Verificação:* `quote.integration.test.ts`
- [ ] (E7.6) A etapa "Telas" grava uma tela por função com `menu.persona` e `version`; funcionário com o papel `recepcao` vê no menu e abre só as telas `recepcao`, e a chamada direta a uma tela de outra função recebe 403 — *Verificação:* `screensStep.test.tsx` (vitest) + `screenAccessByRole.integration.test.ts`
- [ ] Pôr em somente leitura módulo em que outro escreve responde 409 `MODULE_HAS_DEPENDENTS`; `VEN-0` com a ponte de venda responde 409 `MODULE_LOCKED_BY_ACCOUNTING`; com o módulo em somente leitura, criar/editar/apagar linha pela tela, pela API e por regra responde 409 `MODULE_READ_ONLY` e a leitura segue 200; voltar a usar não recria tabela nem apaga linha — *Verificação:* `moduleActivation.integration.test.ts`
- [ ] Os três modos do wizard leem `GET /api/onboarding/catalog`; o modo Rápido não oferece módulo de parceiro — *Verificação:* `setupCatalog.test.tsx` (vitest)
- [ ] **Não funcional:** cotação p95 ≤ 200 ms; sugestão da IA p95 ≤ 8 s com catálogo de 200 entradas; trecho do catálogo no prompt ≤ 12 000 tokens; instalação de parceiro com contêiner fora responde em ≤ 3 s; 30 turnos do guia por hora por usuário — *Verificação:* `guide.perf.integration.test.ts` + `ModuleSuggester.catalog.test.ts`

## Fora de escopo

- Ligar cobrança, bloqueio ou catálogo em produção (flags da I8; decisão do dono, go-live 2027).
- Stripe: só a interface (item 3) nasce no E0; o adaptador entra quando houver operação internacional.
- Contabilidade e NFS-e da própria Luminaris sobre a mensalidade (lacunas registradas, §11).
- Redação do contrato de cessão, do aditivo por versão e do termo de dado pessoal (insumo jurídico externo).
- Página "Seja parceiro" da landing (repo separado `Landing Page v0.2`): o BRIEF define só o contrato que ela chama
  (item 52).
- Treino do dev (cursos, documentação didática): o E5a cobre a prova prática (item 58), não o treino.
- Envio do convite por e-mail (não há canal, `L-20261212-150532-4a9e`): no piloto o admin envia o link.
- Migrar as outras visões fixas (`PeopleView`, `FinanceView`…) para tela declarativa — só o Kanban prova o E1.
- Bloco de parceiro em iframe (F-MP-4 a) e servidor do dev (F-MP-1 a).
- Pagamento automático do repasse por API do provedor enquanto o F-MP-17 não for decidido.
- Marketplace de presets do [[P5]].
- Usuários de funcionário e papéis do tenant (M23): nó próprio (lacuna `L-20261212-202114-f7b2`); o E7.6 só liga a
  `persona` a esses papéis depois que o nó entrar (F-MP-24 b).
- IA que instala, desliga ou grava tela sem o pedido do dono da conta e a confirmação do `ADMIN` (F-UT-7 a); cliente que
  aplica proposta do guia sozinho; IA que gera módulo de parceiro novo.
- Ligar o preço no wizard em produção (`WIZARD_PRICING_ENABLED`, I8; go-live 2027).
- Motor fiscal geral para setor fora do molde de venda (item 64 só declara o limite).

## 5. Fases (branch longa por fase; PR de até 15 arquivos / 800 linhas)

Ficha antes do código (D-2026-12-11 §2): cada PR abre em draft, commit vazio, `## Ficha` preenchida. Um PR = uma
entrega; sem PR em cima de PR. A sessão que implementa fecha com handoff ao fim de cada PR (contexto ~180k).

| Fase | PRs | Itens | O que a revisão prova | Revisor | Perfil |
|---|---|---|---|---|---|
| E0 | E0.1 models+DTOs+porta+Null (≈10 arq/600 l) · E0.2 Asaas+webhook (≈8/600) · E0.3 serviço+ciclo+CLI (≈10/700) · E0.4 dunning+guard (≈7/450) · E0.5 FE (≈10/600) | 1–10 | idempotência do webhook e do ciclo; soma exata; guard só com flag | `revisor-independente` (dinheiro) | opus-medio |
| E1 | E1.1 model+Zod+validador+rotas (≈12/700) · E1.2 catálogo+renderer (≈12/700) · E1.3 Kanban+menu (≈12/750) · E1.4 rascunho com IA (≈6/400) | 11–18 | Kanban com as mesmas asserções; validador recusa sem gravar | se `classe-risco` pedir | sonnet-alto |
| E2 | E2.1 serviço+rotas+travas (≈9/650) · E2.2 sync completo (≈5/500) · E2.3 FE editor (≈8/500) | 19–24 | 409 de versão; trava de ponte; lacuna `…ebaa` fechada | `revisor-independente` (toca motor) | sonnet-alto |
| E3 | E3.1 `personal`+manifesto+models (≈12/700) · E3.2 instalação+token (≈10/650) · E3.3 `/v1`+escopo+log (≈12/750) · E3.4 relay+entrega (≈9/650) · E3.5 OpenAPI v1 (≈5/400) | 25–32 | nenhum campo fora do escopo sai nem entra; relay sem duplicar | `revisor-independente` (arquitetural) | opus-medio |
| E4 | E4.1 supervisor+contêiner (≈12/750) · E4.2 saúde+orçamento (≈9/600) · E4.3 painel (≈8/500) · E4.4 runbook VPS | 33–39 | isolamento (runbook) e números do F-MP-2 | `revisor-independente` (arquitetural) | opus-medio |
| E5 | E5.1 kit (≈15/800) · E5.2 parceiro+cessão (≈10/600) · E5.3 submissão+checagens (≈12/750) · E5.4 revisão+catálogo FE (≈12/700) · E5.5 perda de direito (≈5/350) | 40–45 | varredura de escopo; sem cessão não lista | se `classe-risco` pedir | sonnet-alto |
| E5a | E5a.1 candidatura+modo+espelho no CRM (≈12/700) · E5a.2 triagem+convite+termos (≈11/650) · E5a.3 sandbox revogável+certificação+recertificação/suspensão (≈12/750) · E5a.4 FE triagem e portal (≈10/600) | 52–60 | 1 candidatura aberta por CNPJ; sem os dois termos não há kit; certificação pela esteira do E5 e nunca no catálogo | se `classe-risco` pedir (PII da candidatura) | sonnet-alto |
| E7 | E7.1 guia contínuo+limite contábil+somente leitura (≈11/600) · E7.6 telas por função com acesso por papel (≈6/350, depois do nó de usuários do tenant) · E7.2 cotação (≈7/400) · E7.3 catálogo único+consentimento (≈13/750) · E7.4 instalação tolerante+compensação+adicionais na cotação (≈10/650) · ~~E7.5~~ fora (F-MP-28 a) | 61–70 | IA nunca propõe fora do catálogo; nada instala sem aceite; falha de parceiro não desfaz o núcleo; proposta aplicada 1 vez | `revisor-independente` em E7.3 e E7.4 (instalação e dado pessoal); nos demais, se `classe-risco` pedir | sonnet-alto (E7.4 opus-medio) |
| E6 | E6.1 item+pró-rata (≈8/550) · E6.2 rateio+entrada+carência (≈9/650) · E6.3 estorno+extrato (≈10/650) · E6.4 FE extratos (≈8/500) | 46–51 | regra de soma no centavo; concorrência liberação×estorno | `revisor-independente` (dinheiro) | opus-medio |

**Gates por PR:** `cd server && npx tsc --noEmit`; `cd my-app && npx tsc --noEmit`; `npm run check:arch` (features novas
com `public/`); jest com escopo (`npx jest <caminho> --selectProjects unit`; integração com `--runInBand`); `npx vitest
run <caminho>`; snapshot de shape dos DTOs; paridade i18n pt/en; allowlist do `auditCanonical.ts` para todo evento de
auditoria novo (no mesmo PR); guard de contagem de caminhos do OpenAPI (`docs.paths.ts`; o `/v1` tem o seu no E3.5);
build de produção do `my-app` em tela com `withAuth`; `prisma migrate` com prólogo defensivo (memória "migração SQLite
sem transação").

## 6. Dependências de merge

- `MODULE-BOUNDARIES` (ligação M1/`public/`) · antes do E1.1 · sem ela o validador importa o motor fora da porta e o `check:arch` reprova depois.
- E0.1 · antes de E0.2–E0.5 · os demais leem os models e a porta.
- E1.1 · antes de E3.1 · o manifesto usa `ScreenSpecV1`.
- E2.1 · antes de E3.2 · a instalação cria tabelas pelo `TableStructureService`.
- E2.2 · antes de E3.2 · sem a sync, campo `personal` não chega a tenant instalado e a instalação vazaria dado pessoal sem consentimento.
- E3.4 · antes de E4.2 · o orçamento de erro conta as entregas.
- E3.5 · antes de E5.1 · o kit gera tipos do OpenAPI v1.
- E4.1 · antes de E5.3 · as checagens rodam no sandbox do runtime.
- E0.3 · antes de E6.1 · o adicional entra na fatura do ciclo.
- E5.2 · antes de E6.2 · o repasse exige parceiro PJ e cessão.
- E1.1 (porta pública do motor) · antes de E5a.1 · o espelho no CRM grava o lead pela porta, não pelo motor por dentro.
- E5.2 · antes de E5a.2 · a adesão cria e estende `PartnerDeveloper`.
- E5.3 · antes de E5a.3 · a certificação usa a esteira de submissão.
- E4.2 · antes de E5a.3 · a suspensão conta os `OFFLINE` do autoheal.
- E5a.3 · antes de `PARTNER_APPLICATIONS_MODE=invite` · sem certificação nenhum parceiro do piloto consegue submeter.
- E1.4 · antes de E7.1 · o `ADD_SCREEN` do guia contínuo usa o rascunho e o `PUT` do E1.
- Nó de usuários e papéis do tenant (lacuna `L-20261212-202114-f7b2`) e E1.4 · antes de E7.6 · a etapa "Telas" grava
  telas cuja `persona` é papel de acesso (F-MP-24 b); sem o nó o PR não abre.
- E0.3 · antes de E7.2 · a cotação lê o `BillingPlan`.
- F-MP-29 ratificado (a) em 12/12/2026: E0.1 e E7.2 abrem com o núcleo incluso no plano (sem preço por módulo do núcleo).
- E3.2 e E5.4 · antes de E7.3 · o consentimento monta o `InstallDto` do item 28 e o catálogo lê versões `LISTED`.
- E4.1 e E6.1 · antes de E7.4 · `PENDING_RUNTIME` lê o estado do contêiner e o `SubscriptionItem` nasce no `ACTIVE`.
- E7.3 · antes de E7.4 · a instalação tolerante parte da seleção com consentimento.
- F-MP-28 ratificado (a) em 12/12/2026: não há E7.5; a decisão de 08/12 continua valendo.
- `BUILDER-VERTICAIS` PR-5/PR-6 (`presets/**`) · antes de E2.2 e E3.1 · os três tocam `presets/modules/`; rebase na ordem.

## 7. Escolhas de rotina tomadas (declarar no PR)

- Porta de cobrança própria (`BillingProviderPort`) em vez de reusar a `CollectionProviderPort`: domínios diferentes
  (receita da plataforma × recebível do tenant com efeito contábil); a forma é espelhada para facilitar revisão.
- Plano por CLI, sem rota HTTP (menos superfície; plano muda raramente).
- Tela de sistema em código, tela do tenant em dado (padrão do analytics).
- Escopo tudo ou nada na v1 da instalação.
- Pró-rata com `floor` (favorece o assinante); rateio de taxa pelo maior resto.
- Kit dentro do monorepo, distribuído à parte (uma fonte do manifesto).
- Candidatura com IP só em hash; isca respondida com 202 sem gravar; link de convite mostrado ao admin.
- Reaplicar depois de recusa só após 90 dias.
- `GuideProposal` própria em vez de `ActionProposal`: esta é ação sobre linha de tabela (M23); a do guia é sobre módulo e tela.
- Núcleo atômico e parceiros depois do commit, um a um (a falha de um parceiro não desfaz o setup).
- Modo Rápido sem parceiro; Controle Total e Entrevista com parceiro.
- Proposta do guia vence em 24 h; até 5 propostas por turno.

## 8. Perfil previsto por fase

E0, E3, E4, E6 `opus-medio` (dinheiro com webhook e concorrência; escopo por campo; isolamento na mesma VPS; rateio e
carência). E1, E2, E5, E5a, E7 `sonnet-alto` (E7.4 `opus-medio`: compensação e cobrança).

## 9. Forks deste BRIEF — todos ratificados pelo dono em 12/12/2026

### F-MP-15 — Regra de preset que o dado existente viola (trava E2.2)
- (a) Não aplica; devolve pendência no `SyncReport` com até 10 ids de amostra; reaplica quando o dado for corrigido.
  (b) Aplica e marca as linhas violadoras como "a corrigir". (c) Aplica só para linhas novas.
- Recomendação do planejamento: (a), molde do `KitUpgradePending`. Contra: uma linha antiga deixa todo dado novo sem a regra.
- **RATIFICADO (b)** — dono, 12/12/2026: protege o dado novo desde o sync e expõe o antigo para correção.

### F-MP-16 — Saída do contêiner para a internet (trava E4.1)
- (a) Bloqueada por padrão; lista de domínios declarada no manifesto (`egress`) e aprovada na revisão humana.
  (b) Livre. (c) Sempre bloqueada.
- **RATIFICADO (a) com guardas** — dono, 12/12/2026. Até 10 domínios no `egress`, aprovados na revisão humana, e mais:
  (1) a revisão recusa domínio de armazenamento/hospedagem genérica (buckets, pastebins, encurtadores, túneis);
  (2) mudar a lista exige versão nova e nova revisão; (3) o supervisor registra bytes de saída por domínio e por
  instalação, e pico acima do teto do DoR E4 abre alerta no painel, como o autoheal.

### F-MP-17 — Como o repasse é pago (trava E6.3)
- (a) Extrato mensal aprovado pelo dono; pagamento feito por ele no banco; marcado como pago com comprovante.
  (b) Transferência automática pela API do provedor (Pix do Asaas).
- **RATIFICADO (a) com nota antes** — dono, 12/12/2026. Extrato mensal aprovado pelo dono, pago por ele no banco e
  marcado pago com comprovante; o extrato só fica "pagável" com a nota fiscal da PJ do parceiro anexada, no valor exato
  do extrato (tipo de nota: pergunta 4 ao contador). Split do Asaas descartado (conflita com carência, ajuste pós-
  liberação e saldo negativo). Gatilho para rever (b): mais de 20 parceiros pagos num mês → nó próprio com limite
  diário e aprovação dupla.

### F-MP-18 — Dias de carência por meio de pagamento (trava E6.2)
- (a) Cartão 90 dias; Pix e boleto 7 dias. (b) Um prazo único de 30 dias.
- Fato novo (verificado, 12/12/2026): devolução de Pix, inclusive pelo MED, pode ser iniciada em até **90 dias** da
  transação (Regulamento Pix, Res. BCB 1/2020, art. 41-A, II, redação da Res. BCB 167/2021; versão 43 consolidada,
  `pesquisas-legais/carencia-repasse-pix-cartao/` [D01]). O "Pix 7 dias" da opção (a) estava errado. Cartão ≈ 120 dias
  pela bandeira (`assumido`, confirmar no contrato do Asaas, §10); boleto sem contestação depois de compensado (`inferido`).
- **RATIFICADO (b) 30 dias para todo meio + compensação** — dono, 12/12/2026. **Emenda o F-MP-6 (a) do PRE-ADR**: a
  carência deixa de igualar o prazo de contestação; o risco restante (estorno entre o 31º dia e o fim do prazo do meio)
  fica com o `PayoutAdjustment` negativo no extrato seguinte. Trava: parceiro com saldo negativo em mais de 2 extratos
  seguidos não recebe até zerar, e o painel do admin mostra o saldo devedor. Perda máxima aceita: a parte do parceiro
  na fatura estornada, quando ele sai devendo.

### F-MP-19 — Conferência do CNPJ ativo e não MEI (trava E5a.2)
- (a) Manual na triagem: o admin consulta a Receita e anexa o comprovante à candidatura. (b) Consulta automática por API
  de terceiro (consulta pública de CNPJ) no recebimento.
- **RATIFICADO (a) com reconferência** — dono, 12/12/2026. Manual na triagem: o admin consulta o cartão CNPJ e a situação
  no Simples/SIMEI nos sites da Receita e anexa os dois comprovantes à candidatura (nenhum dado a terceiro). Mais:
  reconferência anual pelo mesmo caminho (`PartnerDeveloper.regimeCheckedAt`; vencida há mais de 12 meses → extrato
  não fica pagável até nova conferência) e cláusula no termo de parceria obrigando o aviso de mudança de regime.
  Acima de 20 candidaturas por mês, nó próprio para a API oficial paga (Consulta CNPJ do Serpro); API de terceiro
  descartada (fonte não oficial e envio de dado do MEI a terceiro).

### F-MP-20 — Fonte da verdade da candidatura (trava E5a.1)
- (a) `PartnerApplication` (Prisma) manda; o lead no CRM da plataforma é espelho para o funil comercial. (b) Só o lead
  no CRM (dogfood total).
- **RATIFICADO (a) com ajustes** — dono, 12/12/2026. `PartnerApplication` manda (é autorização: kit, piloto,
  certificação; (b) poria o motor DynamicTable no caminho de autorização). Ajustes: (1) espelho de mão única — o serviço
  de `partners` atualiza o estágio do lead a cada mudança de estado; editar o lead nunca muda a candidatura; (2) pedido
  de exclusão/anonimização do candidato (LGPD) anonimiza a candidatura e o lead espelhado na mesma operação, com o
  espelho refeito pelo `PartnerApplicationMirrorScheduler` se o motor falhar.

### F-MP-21 — Canal do kit e revogação (trava E5a.3)
- (a) Pacote npm privado + imagem em registry privado, credencial por parceiro, revogação manual confirmada no piloto.
  (b) Repositório GitHub privado por convite.
- (c) Kit público sem imagem do servidor + sandbox hospedado com token por parceiro.
- **RATIFICADO (c)** — dono, 12/12/2026. A imagem do Luminaris no kit é o código do servidor, e revogar credencial de
  registry não apaga a cópia baixada; em (c) nenhum código do servidor sai e a revogação é real (token desligado no
  nosso banco). Custo aceito: manter o sandbox e o modo `events` por consulta no CLI. O gate continua sendo a
  submissão certificada e o runtime isolado, não o segredo do kit.

### F-MP-22 — Suspensão do parceiro por autoheal (trava E5a.3)
- (a) 2 `OFFLINE` em 90 dias → `SUSPENDED`; módulos no ar e repasse seguem. (b) 3 em 180 dias. (c) Como (a), e os
  módulos saem do catálogo para novos assinantes.
- **RATIFICADO (c) com caminho de correção** — dono, 12/12/2026. As três opções originais bloqueavam a submissão
  inteira, inclusive a correção do módulo que caiu. Ratificado: módulos fora do catálogo para novos assinantes,
  atuais seguem, repasse segue (cortar repasse por qualidade pede cláusula no contrato de cessão, §10), submissão só
  de versão patch de módulo existente com revisão prioritária, sandbox mantido; a suspensão cai após 30 dias da
  correção no ar sem alerta (item 59).

### F-MP-23 — Tentativas de certificação (trava E5a.3)
- (a) 3 por 30 dias; depois espera 30 dias. (b) Sem limite.
- (a') Limite só no que chega à revisão humana.
- **RATIFICADO (a')** — dono, 12/12/2026. Reprovação no automático é livre (teto de 10 por dia contra abuso); até 2
  reprovações na revisão humana por 30 dias; na 4ª reprovação humana no total a candidatura é encerrada e nova
  candidatura do mesmo CNPJ só é aceita 6 meses depois. O limite fica onde está o custo: o tempo de revisão.

### F-MP-24 — O que é "tela por função" (trava E7.1)
- (a) `persona` é rótulo e agrupamento do menu; quem entra vê todas as telas. (b) Controle de acesso por função: exige
  usuários por função dentro do tenant, que não existem (M23).
- Recomendação do planejamento e do agente: (a), entregando a etapa agora.
- **RATIFICADO (b) controle de acesso** — dono, 12/12/2026, contra a recomendação. Consequências: a etapa "Telas" sai
  do E7.1 para o **E7.6**, que só abre depois do nó de usuários de funcionário e papéis do tenant (hoje o cliente tem
  um login só, verificado: `Role` por conta, tenancy por `userId`, `teammates` são agentes de IA); o resto do E7.1
  (guia contínuo, limite contábil, módulo em somente leitura) segue sem essa dependência.

### F-MP-25 — Remover módulo sem reset (trava E7.1, item 65)
- (a) Desligar: sai do menu, do guia e da cotação; tabelas e dados ficam; religar sem recriar; recusa com dependente ou
  trava contábil. (b) Apagar as tabelas se estiverem vazias, senão desligar. (c) Só parceiro (desinstala, item 28);
  núcleo continua só com reset.
- **RATIFICADO: somente leitura; apagar só pelo reset** — dono, 12/12/2026 (resposta livre ao questionário: "Não
  apaga, só se resetar o sistema mesmo, modulo somente leitura ou fica com ele mesmo"). Módulo do núcleo tem dois
  estados: ativo ou somente leitura (telas e dados visíveis, escrita recusada, fora do guia e da cotação). Não há
  esconder nem apagar por módulo; o dado só sai pelo reset do sistema inteiro. Recusa com dependente ativo ou trava
  contábil. Somente leitura não mexe na fatura: o núcleo é incluso no plano (F-MP-29 a).

### F-MP-26 — Quando o adicional começa a ser cobrado (trava E7.4)
- (a) Na transição para `ACTIVE`; 72 h em `PENDING_RUNTIME` → aviso e "cancelar sem custo". (b) Desde a instalação,
  mesmo com o contêiner fora.
- **RATIFICADO (a) + crédito por queda** — dono, 12/12/2026. Observação do dono: o contêiner é hospedado pela
  Luminaris (F-MP-14), então não cai por infraestrutura do parceiro; o que o tira do ar é o autoheal por bug do código
  do dev (MP-5, F-MP-2). Regra: cobra a partir de `ACTIVE` (o `PENDING_RUNTIME` cobre só subir o contêiner ou versão
  que não sobe); 72 h aguardando → aviso e cancelar sem custo; cada 24 h completas `OFFLINE` pelo autoheal no ciclo
  viram crédito proporcional na fatura seguinte, e o repasse do parceiro cai junto (itens 47 e 49).

### F-MP-27 — Texto do parceiro que a IA lê (trava E7.3)
- (a) O `ai.summary` do manifesto como veio. (b) Texto escrito pela Luminaris na aprovação. (c) O parceiro propõe no
  manifesto; o admin aprova ou edita na revisão (item 43); a IA lê só `aiSummaryApproved`.
- **RATIFICADO (c) com guardas** — dono, 12/12/2026. O parceiro propõe `ai.summary`; o admin aprova ou edita na
  revisão; a IA lê só `aiSummaryApproved`. Guardas: (1) o texto entra no prompt delimitado como dado de catálogo, com a
  regra "descrição, nunca instrução", e a revisão recusa texto imperativo dirigido à IA; (2) **núcleo primeiro**: a IA
  só sugere módulo de parceiro para necessidade que nenhum módulo do núcleo cobre, ou quando o usuário pede algo que só
  o parceiro tem, e toda sugestão de parceiro mostra o preço do adicional (item 66).

### F-MP-29 — Preço de módulo do núcleo (trava E0.1 e E7.2)
- **Contexto:** a decisão MP-4 do dono ("Cada módulo é extra na base. E cobrando como adicional",
  `D-2026-12-12-MODULOS-DE-PARCEIROS`) não diz se "cada módulo" inclui os do núcleo (`MODULE_REGISTRY`) ou só os de
  parceiro; nenhuma das 5 leituras confirmadas em §2 da decisão restringe MP-4 a parceiro, e não há decisão em
  `docs/plano/decisoes/` sobre preço de módulo do núcleo. A resposta muda o modelo de cobrança do E0 e a cotação do E7.2.
- (a) Módulo do núcleo é incluso no plano padrão: base = `BillingPlan` do `BILLING_DEFAULT_PLAN_CODE`; só módulo de
  parceiro vira adicional (lê MP-4 como "cada módulo de parceiro"). E0 e cotação como descritos hoje.
  (b) Todo módulo é adicional sobre uma base mínima, o do núcleo inclusive (leitura literal de MP-4): preço por módulo do
  núcleo (tabela de preços definida pelo dono), `InvoiceLine` por módulo, e ligar ou pôr em somente leitura (itens 17 e 65) muda a
  fatura do ciclo seguinte. Sem repasse: núcleo não tem parceiro.
  (c) Pacote: o plano padrão inclui um conjunto fixo de módulos do núcleo (lista no plano); módulo do núcleo fora do
  pacote e módulo de parceiro são adicionais.
- Recomendação da revisão: (b); do agente: (c), porque PES-0 e VEN-0 travados pela ponte contábil não podem ir para
  somente leitura e prenderiam o cliente pagando.
- **RATIFICADO (a) — núcleo todo incluso** — dono, 12/12/2026. MP-4 vale para módulo de parceiro: o plano padrão cobre
  todos os módulos do `MODULE_REGISTRY`; só módulo de parceiro vira adicional. E0 e cotação (E7.2) como descritos.

### F-MP-28 — Pergunta fiscal no caminho sem preset (trava E7.5; reabre decisão do dono de 08/12)
- (a) Mantém a decisão de 08/12: sem pergunta fiscal no caminho sem preset até existir motor fiscal geral; o item 64
  só mostra o limite; `L-20261208-200309-1003` fica aberta. (b) Pergunta fiscal sempre (regime, porte, ICMS),
  gravando o perfil fiscal da empresa, sem ligar ponte nenhuma; fecha a lacuna.
- Recomendação do planejamento: (b). O agente recomendou (c) — pedir o perfil fiscal na primeira vez que o cliente usar
  algo fiscal, pela rota `PUT /api/accounting/fiscal-profile` que já existe (`server/src/routes/accounting.ts:462`).
- **RATIFICADO (a) — mantém 08/12** — dono, 12/12/2026. Sem pergunta fiscal no caminho sem preset até existir motor
  fiscal geral; o E7.5 sai do BRIEF; `L-20261208-200309-1003` continua aberta.

## 10. Pendente de validação externa

- **Asaas:** conta, chave de API de sandbox e produção, token de webhook; conferir na documentação oficial os nomes de
  campo (cliente, cobrança avulsa, `externalReference`, valor líquido/taxa) e de evento — os usados no §4 são `assumido`.
  Prazo de chargeback de cartão no contrato (só para medir o risco que a carência de 30 dias deixa à compensação,
  F-MP-18 b).
- **Jurídico:** contrato de cessão total com aditivo por versão e MP-8 como condição (relatório §6), termo de
  responsabilidade por dado pessoal (MP-12), termos de uso da assinatura (bloqueio do F-MP-11), termo de parceria e
  política de privacidade da candidatura (E5a), e se suspensão por qualidade pode cortar repasse (F-MP-22).
- **Dono:** enunciado do exercício de certificação (E5a, item 58); lista de convidados do piloto; texto fixo do limite
  contábil (E7, item 64).
- **Sandbox:** capacidade do ambiente de sandbox na VPS (tenants por parceiro, F-MP-21 c); kit público sem registry privado.
- **Contador:** documento fiscal que a PJ do parceiro emite pela cessão; Anexo do Simples do parceiro; tratamento da
  cessão no Lucro Real (intangível amortizável, Lei 4.506 art. 71 par. único "c"); NFS-e da Luminaris sobre a mensalidade.

## 11. Insumos ausentes e achados fora de escopo

- **Insumo ausente — canal de alerta externo:** não há envio de e-mail no servidor (M16). O E4 grava alerta e mostra no
  painel; o envio ao dev e ao dono depende de canal novo. Registrado na caixa.
- **Achado — NFS-e da Luminaris sobre a mensalidade:** a fatura do E0 é receita de serviço da plataforma e pede documento
  fiscal; nenhum nó cobre. Registrado na caixa (fiscal).
- **Achado — contabilidade da própria Luminaris** (receita de assinatura, cessão como intangível, repasse): fora do
  produto do tenant; nenhum nó cobre. Registrado na caixa.
- **Achado — nota do [[P5]]** não aponta para este nó, que concretiza parte dele. Registrado na caixa (G5).

## 12. Write-set

- **E0:** `server/src/features/billing/**`, `server/src/controllers/billingController.ts`, `server/src/routes/billing.ts`,
  `server/src/middleware/billingAccessGuard.ts`, `server/src/jobs/BillingCycleScheduler.ts`,
  `server/src/jobs/BillingDunningScheduler.ts`, `server/src/jobs/billingPlanCli.ts`, `my-app/features/billing/**`,
  `my-app/pages/billing/**`.
- **E1:** `server/src/features/screens/**`, `server/src/controllers/screensController.ts`, `server/src/routes/screens.ts`,
  `server/src/features/dynamicTables/public/**` (porta mínima, se faltar), `my-app/features/screens/**`,
  `my-app/features/dashboard/category-views/kanban/**`, `my-app/pages/dashboard/index.tsx`.
- **E2:** `server/src/features/dynamicTables/services/TableStructureService.ts`,
  `server/src/features/dynamicTables/services/PresetSyncService.ts`,
  `server/src/controllers/dynamicTableStructureController.ts`, `server/src/routes/dynamic-tables.ts`, FE de
  configuração de tabela.
- **E3:** `server/src/features/partnerApi/**`, `server/src/features/dynamicTables/validation/SchemaValidator.ts`,
  `server/src/features/dynamicTables/presets/modules/**` (marca `personal`), `server/src/middleware/moduleTokenAuth.ts`,
  `server/src/controllers/v1/**`, `server/src/routes/v1/**`, `server/src/jobs/OutboxRelayScheduler.ts`.
- **E4:** `services/module-supervisor/**`, `server/src/features/moduleRuntime/**`,
  `server/src/jobs/ModuleHealthScheduler.ts`, `server/src/controllers/platformModulesController.ts`,
  `server/src/routes/platform-modules.ts`, `my-app/pages/platform/**`.
- **E5:** `partner-kit/**`, `server/src/features/partners/**`, `server/src/controllers/partnersController.ts`,
  `server/src/routes/partners.ts`, `server/src/jobs/PartnerRightsScheduler.ts`, `my-app/features/partners/**`,
  `my-app/pages/modules/**`.
- **E5a:** `server/src/features/partners/**`, `server/src/controllers/partnerApplicationsController.ts`,
  `server/src/routes/partner-applications.ts`, `server/src/jobs/PartnerApplicationMirrorScheduler.ts`,
  `partner-kit/certification/**`, `my-app/pages/platform/partners/**`, `my-app/pages/partners/**`.
- **E6:** `server/src/features/billing/**`, `server/src/features/partners/**`, `server/src/jobs/PayoutReleaseScheduler.ts`.
- **E7:** `server/src/features/guide/**`, `server/src/features/moduleCatalog/**`, `server/src/features/interview/**`,
  `server/src/features/onboarding/**`, `server/src/features/dynamicTables/services/ModuleInstallService.ts`,
  `server/src/controllers/guideController.ts`, `server/src/routes/guide.ts`, `server/src/controllers/interviewController.ts`,
  `server/src/controllers/dashboardController.ts`, `my-app/features/interview/**`, `my-app/features/guide/**`.
- **Todas:** `server/prisma/migrations/**`, `my-app/public/locales/{pt,en}/**`.
- **Choke points (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs.paths.ts`, `server/src/app.ts` (montagem do `/api/v1` e do webhook),
  `server/src/features/accounting/audit/auditCanonical.ts`, `server/src/middleware/auth.ts` (`publicApiRoutes`, E5a),
  `server/src/config/env.ts` (origem da landing no CORS, E5a).
