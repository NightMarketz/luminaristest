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

## 4. Contratos (esboço materializável) e bordas

## Critérios de aceite (DoR)

Verificação pela camada de `docs/operating-manual/TESTES.md`. Enquanto o projeto `acceptance` não estiver no
`server/jest.config.js`, fluxo HTTP + banco vai em `*.integration.test.ts` (regra 3 do DOR-TEMPLATE).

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
