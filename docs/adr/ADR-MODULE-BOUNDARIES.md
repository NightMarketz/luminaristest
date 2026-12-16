# ADR-MODULE-BOUNDARIES — Fronteira entre features, peça fora de camada e job como entrypoint (extensão do `check:arch`)

- **Data:** 2026-10-20
- **Status:** **Accepted 2026-11-24** (dono, questionário; forks F-MB-1..12 ratificados — §10 e `docs/plano/decisoes/D-2026-11-24-MODULE-BOUNDARIES-FORKS.md`). **No aceite (PR #1366) não era "executa":** nada ligado, nada movido. **Atualização 24/11 (mesmo dia, depois do aceite):** o dono deu o "executa" do BRIEF inteiro (chat, 24/11; campo `autorizacao` do nó `docs/plano/nos/MODULE-BOUNDARIES.md`), e o PR-0 a PR-1b já moveram código na main (#1375: `BindingScope` por `accountingBinding/public/`, `ActiveAccountant` para `models/AccountantAssignment.model`, ISS máximo e lista LC 116 conferidos no service), pagando entradas do baseline. Nenhuma regra nova deste ADR (M1/M1a/M3/D2/J1…) está ligada no `.dependency-cruiser.cjs` da main; ligar é o PR-2 do BRIEF (aberto) e segue como emenda datada a este ADR (`ADR-ARCH-BOUNDARIES.md` §5). A decisão do ADR (forks F-MB-1..12) não mudou. Texto de 20/10 (nada ligado, nenhum arquivo movido) é o estado de então.
- **Classe:** DECISÃO ARQUITETURAL (gate estático — extensão de regra, não gate novo)
- **Autorização:** pedido do dono no chat, 20/10/2026, de uma **medida** do encapsulamento e de uma **sugestão** de arquitetura para separar melhor os módulos (relayed pela sessão que abriu esta). Cobre **propor**. Não cobre ligar regra nem mover código. Formulário: `sessao-planejamento`.
- **Depende de:** `ADR-ARCH-BOUNDARIES.md` (L1–L6, B1/B7, F1, X1–X3, I6; U1–U7; mecânica de baseline §3; exceção ⛔ §4); `.claude/skills/_ARCHITECTURE-CONTRACT.md` §0 (canônicos do FE), §2 (cadeia de camadas), §2.1 (motor × first-class).
- **Conferido contra:** `ADR-DOMAIN-MOTOR-rejected.md`, `ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md`, `.claude/skills/_REUSE-CRITERION.md` (§6).

## TLDR (2 linhas)

Nas arestas que as regras atuais enxergam, a conformidade é de 99,6% no server (31 de 6.943) e 99,4% no my-app (23 de 3.578). Mas as regras só medem camada. **Entre features não há fronteira nenhuma**: 264 imports de uma feature em outra, nenhum por API pública, e 45 deles vão direto a `repositories/` de outra feature. Há ainda 220 módulos de produção fora de pasta de camada e 10 jobs que tocam Prisma/repositório direto.
Proposta: 5 regras no server (M1a, M1, M2, J1, D1) e 2 no my-app (U8, U9), cada uma com baseline e ordem de pagamento. O primeiro passo é quase grátis: 13 das 45 arestas M1a e 4 das 5 L5 só importam o **tipo** `BindingScope` pelo arquivo errado.

## 1. Medida (20/10/2026, commit `310a92b4`)

Comandos, cada um rodado nesta sessão:

```
cd server && npx depcruise src --config .dependency-cruiser.cjs --output-type json
cd my-app && node ../server/node_modules/dependency-cruiser/bin/dependency-cruise.mjs pages features components lib types --config .dependency-cruiser.cjs --output-type json
```

As regras propostas foram rodadas com uma config temporária fora do repo: a config do pacote mais as regras deste ADR, escritas como estão no §2/§3. Os números do §2/§3 são a saída **dessas regras**, não uma contagem à mão. Prova de que o `$1` (grupo da feature de origem) funciona: 0 violações M1 com origem e destino na mesma feature, e `chatMessages → chatInstances` conta como cruzada (2).

| Pacote | Módulos | Arestas | Violações no baseline | Conformidade |
|---|---|---|---|---|
| server | 1.585 | 6.943 | 31 (L3 2 · L4 4 · L5 5 · L6 4 · X3 16) | 99,6% |
| my-app | 820 | 3.578 | 23 (U2 1 · U3 18 · U7 4) | 99,4% |

**Artefato de ambiente, não violação:** o worktree não tem `my-app/node_modules`, por isso o cruise do my-app usou o binário do server. Assim `next` resolveu para um store pnpm fora do repo, e `…/next/dist/server/next.js` casou com o `U5` (24 falsos). Isso não afeta U8/U9, que só olham arquivos locais. Não investiguei se o `(^|/)server/` do U5 também casa em CI; está em §9.

**Pontos cegos medidos:**

| Ponto cego | Medida |
|---|---|
| Fronteira entre features (server) | 264 arestas cruzadas, saindo de 22 das 23 features; **0** via `index.ts`. Existe 1 `index.ts` de feature (`analytics/index.ts`), e ele tem efeito colateral: `import './dynamic'; import './kpis'` registram processadores. Destino das arestas: `models/` 69 · `services/` 60 · `repositories/` 45 · `presets/` 22 · `scope/` 16 · `dtos/` 15 · `fixtures/` 15 · `sync/` 7 · `core/` 6 · outros 9 |
| Maiores pares | `sectorKits→accountingBinding` 47 · `accounting→legalParameters` 39 · `interview→dynamicTables` 25 · `packages→accounting` 23 · `analytics→dynamicTables` 10 · `crm→dynamicTables` 10 · `onboarding→accounting` 10 |
| Módulo fora de pasta de camada | 220 de 732 módulos `.ts` de produção em `features/` não têm `services|repositories|policies|models|dtos|controllers` no caminho. 208 deles são importados (823 arestas); os outros 12 só por teste ou por ninguém (é assunto do knip). Maiores: `dynamicTables/presets` 50 · `analytics/kpis` 24 · `dynamicTables/rules` 19 · `accounting/sync` 16 · `sectorKits/kits` 16 · `analytics/dynamic` 15 · `analytics/core` 8 · `interview/FieldCustomizationService` 8 · `accountingBinding/archetypes` 8 · `accounting/dfe` 7. Mais recebidos: `accounting/scope` (211 arestas), `dynamicTables/presets` (173) |
| Singleton Prisma fora de repositório | 15 módulos. Tirando `lib/factory.ts` (composition root) e os 2 L3 do baseline (`ChatService`, `ReportService`), sobram **12**: 10 em `src/jobs/` + `app.ts` + `server.ts` |
| Fronteira entre features (my-app) | 40 arestas cruzadas, 0 `index.ts`: `crm→dashboard` 20 · `accounting→dashboard` 15 · `dashboard→accounting` 2 · `dev→dashboard` 2 · `dashboard→crm` 1 |

**Divergência com o brief que abriu a sessão (os números foram remedidos, não copiados):** cruzadas 273 → **264**. A diferença vem de contagem por entrada de dependência; o depcruise deduplica por par `from→to`. Fora de camada, 251 → **220**: não reproduzi o 251, e a definição usada aqui está na linha acima. M1a deu os mesmos **45**, mas o brief dizia "todas interface I\*Repository", e não é isso: os 45 apontam para arquivos `I*Repository.ts`, só que **13 dos 16** `sectorKits→accountingBinding` importam só `BindingScope`/`bindingScopeWhere`. Esse tipo já mora em `accountingBinding/scope/BindingScope.ts` e é reexportado pelo arquivo do repositório (§4, P0).

## 2. Regras propostas — server

Mesmo estilo de `server/.dependency-cruiser.cjs` (`TEST`, `PRISMA` como lá). Toda regra entra como as de hoje, com `severity: 'error'` e as existentes no baseline: o gate barra só violação nova (`ADR-ARCH-BOUNDARIES.md` §3).

### M1a — nenhuma feature importa `repositories/` de outra (prioridade)

```js
{
  name: 'M1a-no-foreign-repository',
  severity: 'error',
  comment: 'Feature A não conhece o repositório de B (nem a interface). B expõe serviço/porta de leitura.',
  from: { path: '^src/features/([^/]+)/', pathNot: TEST },
  to: { path: '^src/features/[^/]+/repositories/', pathNot: '^src/features/$1/' },
},
```

**Baseline 20/10: 45** (39 type-only). Pares: `sectorKits→accountingBinding` 16 · `crm→dynamicTables` 3 · `packages→accounting` 3 · `sales→dynamicTables` 2 · `documents→users` 2 · `accounting→legalParameters` 2 · `onboarding→chat` 2 · 15 pares com 1 aresta cada. Por alvo: `IAccountingBindingRepository` 16 · `IDynamicTableRepository` 7 · `IUserRepository` 4 · `IFiscalProfileRepository` 3 · `IVectorRepository` 3 · `IChatInstanceRepository` 2 · 10 alvos com 1.

As 7 arestas para `IDynamicTableRepository` (`CrmPipelineService`, `CrmAnalyticsService`, `CrmReportService`, `RegisterPaymentService`, `SalesCancellationService`, `PackageAcceptanceService`, `KnowledgeGraphService`) são **leituras** que pulam o `canManageData` do `DynamicTableService`. As escritas passam pelo serviço (`RegisterPaymentService.ts:23-24`). A guarda de tenant das leituras é refeita à mão em cada chamador, por exemplo `CrmPipelineService.ts:58-64`: `findDataById` "is NOT tenant-scoped", então o chamador compara `dynamicTableId`. Isso é guarda copiada, a classe de bug que a regra quer fechar (verificado no `CrmPipelineService`; nos outros 6, inferido pelo shape da chamada).

**Destino:** a feature dona expõe uma porta de leitura no seu `index.ts`. Para o motor, um `DynamicTableReader` (nome no fork F-MB-9) que resolve tabela por `internalName` do usuário e lê linha **dentro** da tabela, com a guarda de posse num lugar só.

### M1 — feature só importa outra pelo `index.ts`

```js
{
  name: 'M1-cross-feature-via-index',
  severity: 'error',
  comment: 'API pública por feature: features/A só importa features/B/index.ts. O index não tem efeito colateral.',
  from: { path: '^src/features/([^/]+)/', pathNot: TEST },
  to: { path: '^src/features/[^/]+/', pathNot: ['^src/features/$1/', '^src/features/[^/]+/index\\.ts$'] },
},
```

**Baseline 20/10: 264** (contém as 45 da M1a). Se `models/` e `dtos/` ficarem liberados como folhas (fork F-MB-2, opção b), a regra ganha mais um `pathNot` (`'^src/features/[^/]+/(models|dtos)/'`) e o baseline cai para **180**.

### M2 — toda peça de feature mora em pasta de camada

```js
const LAYER_DIR = '/(services|repositories|policies|models|dtos|controllers|domain|ports|adapters)/';
{
  name: 'M2-feature-code-in-layer-folder',
  severity: 'error',
  comment: 'Código de feature vive em pasta de camada. Lógica pura → domain/, interface externa → ports/, implementação externa → adapters/.',
  from: { path: '^src/', pathNot: TEST },
  to: { path: '^src/features/[^/]+/.+\\.ts$', pathNot: [LAYER_DIR, '^src/features/[^/]+/index\\.ts$', TEST] },
},
```

**Baseline 20/10: 823 arestas para 208 módulos** (220 módulos fora de pasta; 12 não importados ficam com o knip). A regra é por aresta, porque o depcruise só barra import: ela pega quem passa a **usar** um módulo mal colocado, não o arquivo criado e ainda não importado. Medido sem `domain|ports|adapters` no `LAYER_DIR`, porque essas pastas ainda não existem.

Destino por grupo (o detalhe vai no BRIEF de execução):

| Hoje | Destino | Pureza medida (importa service/repository/prisma/HTTP?) |
|---|---|---|
| `dynamicTables/presets` (50), `analytics/kpis` (24), `analytics/dynamic` (15), `analytics/core` (8; `core/models/` já casa), `sectorKits/kits` (16), `accountingBinding/archetypes` (8), `accountingBinding/interpreter` (3), `dynamicTables/utils` (5), `analytics/utils` (3), `accounting/audit` (2), `crm/constants.ts`, `sectorKits/registry.ts` | `domain/` | 0 dos 136 módulos |
| `dynamicTables/rules` (19) | **fork F-MB-3**. `RuleContext.repository: IDynamicTableRepository` (`rules/RuleTypes.ts:13`) torna as regras do motor **impuras por contrato** | 1 módulo (o próprio `RuleTypes`) |
| `dynamicTables/validation` (2), `analytics/engine` (2) | `services/` (`GovernanceEngine` recebe `IDynamicTableRepository`; `AnalyticsResolver` importa service) | 1 de 2, 1 de 2 |
| `accounting/sync/AccountingSyncService.ts` + `bridges/` + `mappers/` (16) | serviço → `services/`; `AccountingSyncPort.ts` → `ports/`; mappers puros → `domain/` | 2 de 16 |
| `interview/{Interview,Customization,FieldCustomization}Service/` (19) | `interview/services/<x>/` | 3 de 19 |
| `accounting/dfe` (7), `accounting/collection` (3), `fx/clients` (1), `fx/ports` (1), `accounting/ports` (1) | `*Port.ts` → `ports/`; `Manual/Null/MercadoPago*` → `adapters/` (fork F-MB-4) | 0 |
| `accounting/scope` (3; recebe 211 arestas), `accountingBinding/scope` (1) | `AccountingScope`/`BindingScope` (tipo + where-builder) → `models/`; `AccountingScopeResolver` → `services/`. **A regra I6 cita o caminho `accounting/scope/resolveAccountingScopeInternal.ts`** e muda no mesmo PR | 1 de 3 |
| `accounting/fixtures` (1 `.ts` + 2 `.json`), `accountingBinding/fixtures` (4) | **fork F-MB-5**. São dado de produção: `sectorKits/kits/*/kit.v*.ts` importam `saleBinding`/`clinicBinding`, e o X2 isenta `/fixtures/` só no lado `from` | 3 de 5 (`computeCompiledFromHash` de `BindingCompileService`) |
| `structuredData/types` (2), `accountingBinding/runtime` (1) | `models/` · `services/` | 0 · 0 |

### D1 — `domain/` é pura (vale quando a pasta existir)

```js
{
  name: 'D1-domain-is-pure',
  severity: 'error',
  comment: 'Mesma pureza da F1: domain/ lê models/ e outro domain/; nada de service/repository/Prisma/HTTP.',
  from: { path: '/domain/', pathNot: TEST },
  to: { path: `(/repositories/|/services/|/controllers/|^src/routes/|${PRISMA}|node_modules/express/)` },
},
```

**Baseline: 0 por construção.** Nenhum módulo vai para `domain/` se tiver import impuro (coluna "pureza" acima).

### J1 — job é entrypoint

```js
{
  name: 'J1-job-is-entrypoint',
  severity: 'error',
  comment: 'src/jobs/** é entrypoint: lib/factory → service. Não abre o Prisma nem instancia repositório.',
  from: { path: '^src/jobs/', pathNot: [TEST, '^src/jobs/repositories/', '^src/jobs/(migratePlano4NiveisCli|rekeyLegacyUnitCli|seedAccountingFixtureCli)\\.ts$'] },
  to: { path: `(/repositories/|${PRISMA})` },
},
```

**Baseline 20/10: 20 arestas sem exceção, 16 com as 3 CLIs de migração única nomeadas** (fork F-MB-6). As 16:
- `accountingSyncReconcile.job.ts`: 4 repositórios + prisma.
- `accountingSyncReconcileCli.ts`, `PurgeDeletedRecords.ts`, `JobWatermarkRepository.ts`: prisma.
- `grantPlatformAdminCli.ts`: `IUserRepository`, `UserRepository` e prisma.
- `installSectorKitCli.ts`: `IAccountingBindingRepository` e prisma.
- `upgradeSectorKitsCli.ts`: `IAccountingBindingRepository`, `KitInstallationRepository` e prisma.

`JobWatermarkRepository.ts` **é** um repositório na pasta errada; vai para `src/jobs/repositories/`, isento na origem e sob L4. `app.ts`/`server.ts` (bootstrap: conexão/desligamento) ficam fora do J1 e entram como composition roots ao lado de `lib/factory.ts` (F-MB-6). 11 dos 19 jobs já vão por `lib/factory`.

## 3. Regras propostas — my-app

### U8 — `components/` é UI sem domínio

```js
{
  name: 'U8-components-no-domain-service',
  severity: 'error',
  comment: 'components/ é UI compartilhada: não chama lib/services/ (dado de domínio). Widget de domínio mora em features/<x>/widgets/.',
  from: { path: '^components/', pathNot: TEST },
  to: { path: '^lib/services/' },
},
```

**Baseline 20/10: 3**: `Navbar.tsx → user.service`, `CrmReportWidget.tsx → crmReports.service`, `ErpViewWidget.tsx → dynamic-table.service`. O U3 já existente (18) é o outro lado do mesmo problema. Os 4 widgets de domínio (`CrmReportWidget`, `AnalyticsWidget`, `GoldKpiWidgetView`, `ErpViewWidget`) só são importados pelo registro `components/widgets/dashboard-grid/dashboard-grid.tsx` (e `GoldKpiWidgetView` pelo `AnalyticsWidget`). Destino: `CrmReportWidget` → `features/crm/widgets/`; os 3 outros → `features/dashboard/widgets/`; o registro (`dashboard-grid.tsx`) → `features/dashboard/`. Isso paga U3 18 → 0 e U8 2 → 0 (o `Navbar` é o fork F-MB-10).

### U9 — feature só importa outra pelo `index`

```js
{
  name: 'U9-cross-feature-via-index',
  severity: 'error',
  from: { path: '^features/([^/]+)/', pathNot: TEST },
  to: { path: '^features/[^/]+/', pathNot: ['^features/$1/', '^features/[^/]+/index\\.tsx?$'] },
},
```

**Baseline 20/10: 40.** As 35 de `crm`/`accounting` → `dashboard` mostram que `features/dashboard` virou kit compartilhado. O que importam:
- `dynamic-tables.client.ts`: 11 arestas, fan-in total de 95. Tipos de DynamicTable mais um wrapper sobre `lib/services/dynamic-table.service`.
- `StandardPagination`: 8.
- `formatters.ts`: 3.
- `ChartRenderer`, `DashboardKpiCard`, `analytics.types`, `RelationSelector`, `relation-utils.client`: 2 cada.
- `GenericTable`, `GenericTabbedView`, `FloatingActionButton`: 1 cada.

Separar o kit é o fork F-MB-7. **Custo declarado:** `GenericTable`, `StandardPagination` e `formatters.ts` são canônicos do Contrato §0 com caminho escrito (linhas 17, 18, 26). Mover exige atualizar §0, `docs/claude-skills/GENERATION_CONTRACTS.md` e as golden refs das skills no mesmo PR, com `skill-audit` 0 findings.

## 4. Ordem de pagamento

| Passo | O quê | Efeito medido | Tamanho |
|---|---|---|---|
| **P0** | Repontar `BindingScope`/`bindingScopeWhere` para `accountingBinding/scope/BindingScope.ts` (13 arquivos de `sectorKits`, 2 policies de `accountingBinding`, 3 jobs) e tirar o reexport do `IAccountingBindingRepository.ts` | M1a 45 → **32**; L5 5 → **1**; J1 16 → **14** | mecânico, só path de import |
| **P1** | Restante das 15 L3–L6 do baseline (abaixo) | L3 2→0, L4 4→0, L5 1→0, L6 4→0 | pequeno, um PR por item |
| **P2** | Ligar M1a, J1 e U8 com baseline. Mover `JobWatermarkRepository` para `jobs/repositories/`. Jobs passam por `lib/factory` | barra crescimento já; J1 14 → 0 em PRs pequenos | pequeno |
| **P3** | M1a restante (32): porta de leitura do motor para as 7 do `IDynamicTableRepository` (F-MB-9), depois `IUserRepository` (4), `IFiscalProfileRepository` (3), `IVectorRepository` (3), resto | M1a 32 → 0 | médio; toca CRM/vendas, com teste de guarda de posse por chamador |
| **P4** | M2: mover pastas (§2) e ligar M2 + D1 **no mesmo PR da mudança**. Ligar antes trava todo preset novo em `presets/` enquanto os 50 de hoje ainda moram lá | M2 823 → 0 | grande diff de renome; janela sem PR paralelo nas pastas tocadas (`dynamicTables/presets` é choke point) |
| **P5** | FE: widgets para `features/*/widgets/` (U3+U8), depois o kit do dashboard (F-MB-7) | U3 18 → 0, U8 → 0/1, U9 40 → ≤5 | médio; frontend é dívida planejada (memória `frontend-deferred-strategy`), então vai para o fim |
| **P6** | M1 completo: `index.ts` por feature (sem efeito colateral; o registro do `analytics/index.ts` sai para o bootstrap) e ligar M1 com baseline | M1 264 (ou 180) → 0 ao longo do tempo | o maior; só depois de P3/P4, que já tiram 45 + boa parte das 22 de `presets` |

**Pagamento das 15 violações L3–L6 que já estão no baseline (P0 + P1):**

| Regra | Aresta | Pagamento |
|---|---|---|
| L5 ×4 | `AccountingBindingPolicy`, `IAccountingBindingPolicy`, `SectorKitPolicy`, `ISectorKitPolicy` → `IAccountingBindingRepository` | **só o tipo `BindingScope`** (verificado, linha 1 de cada). P0 resolve |
| L5 ×1 | `StructuredDataPolicy` → `IDocumentRepository` | acesso a dado real (`findById`, `:18`). O service carrega o documento e passa o fato para a policy, que nunca recebe interface de repositório |
| L6 ×2 | `accounting/models/{issLimite,lc116ListaNacional}.ts` → `legalParameters/services/legalParameterCache` (`linhasEmCacheSincrono`) | o model recebe as linhas do parâmetro legal por argumento; quem chama (service) lê o cache |
| L6 ×2 | `accounting/models/outstandingLines.ts` → `IPayableRepository`, `IReceivableRepository` | a função recebe as linhas já carregadas (ou o tipo da linha, em `models/`), sem a interface |
| L4 ×2 | `{I,}AccountantAssignmentRepository` → `policies/IAccountingPolicy` (`ActiveAccountant`) | `ActiveAccountant` → `accounting/models/` |
| L4 ×2 | `{I,}KnowledgeGraphRepository` → `services/KnowledgeGraphService` (`KnowledgeGraphData`) | `KnowledgeGraphData` → `chat/models/` |
| L3 ×2 | `ChatService`, `ReportService` → `lib/prisma` (`prisma.document.findMany`) | já está no debt-ledger do ESLint ("migrar para DocumentRepository"): método de leitura no `DocumentRepository`, e a supressão sai junto |

## 5. Por que isto não é bancada nova (regra ⛔ do CLAUDE.md raiz)

Isto **estende o `check:arch`**, a exceção ratificada em 13/10 (`ADR-ARCH-BOUNDARIES.md` §4): regra de import lida estaticamente, como o `tsc`, no mesmo binário, na mesma config, no mesmo baseline e no mesmo passo de CI. Não cria gate novo, rodada, revisor nem relatório de auditoria. As medidas daqui saem do mesmo `depcruise` que o CI já roda. O que **não** proponho: hook de edição novo (o §7 do ARCH-BOUNDARIES segue como está, não ligado), gate de knip/jscpd bloqueante, nem qualquer checagem que dependa de agente.

## 6. Colisões conferidas

| Documento | Risco | Conclusão |
|---|---|---|
| `ADR-DOMAIN-MOTOR-rejected.md` | o nome `domain/` lembrar o "motor de domínio" rejeitado; `ports/`/`adapters/` lembrarem o `PluginRegistry` | **Sem colisão de substância.** `domain/` é pasta de função pura, sem engine, registry ou ciclo de vida. O ADR rejeitado proíbe um segundo `RulePlugin` e um orquestrador, e nada aqui cria isso. O nome é fork (F-MB-4) justamente para evitar a leitura errada. A regra `atomicUntil` não muda |
| `ADR-PERSISTENCE-BOUNDARY` | M1a/F-MB-9 mexem em como consumidores leem DynamicTable | **Alinhado.** A porta de leitura põe a guarda de posse no motor (o §3 do ADR já cobra do motor garantias G1–G5) e a integração continua acima do motor. Nada injeta serviço Prisma no motor (B1/B7 intactos): a direção é consumidor → motor, nunca o contrário |
| `_REUSE-CRITERION.md` | mover canônicos do §0 (F-MB-7) poderia criar uma segunda cópia | **Sem colisão** se for **mover**, não copiar: um canônico continua um só. O `BindingScope` duplicado de `AccountingScope` é divergência de posse já sancionada (`BindingScope.ts:2-10`), e este ADR mantém |
| Contrato §2.1 / CLAUDE.md "PARE" | F-MB-3 opção (b) mexe no `RuleContext` do motor | Registrado no fork. A recomendação é (a), que não toca o motor |

## 7. Forks — RATIFICADOS em 24/11/2026 (decisões no §10; a tabela abaixo é a proposta de 20/10)

| Fork | Caminhos | Recomendação |
|---|---|---|
| **F-MB-1** forma da API pública | (a) `features/<x>/index.ts` barrel com exports nomeados, sem `export *` e sem efeito colateral; (b) pasta `public/` com arquivos explícitos | **(a)**: é o que o `analytics` já tenta, e (b) é mais uma pasta. Condição: o `index.ts` não importa por efeito colateral (o registro de processadores sai para o bootstrap) e não reexporta repositório |
| **F-MB-2** `models/`/`dtos/` precisam passar pelo index? | (a) sim, tudo via index (264); (b) liberados como folhas (180) | **(b)**: L6 já garante que são folhas, e forçar via index gera churn sem ganho de encapsulamento |
| **F-MB-3** `dynamicTables/rules` | (a) pasta nomeada do motor: `rules/` entra no `LAYER_DIR` do M2 como exceção, fora do D1; (b) tirar `repository` do `RuleContext` e mover para `domain/` | **(a)**: (b) muda o contrato do plugin do motor, frente própria fora deste ADR |
| **F-MB-4** nomes das pastas novas | (a) `domain/` + `ports/` + `adapters/`; (b) `logic/` no lugar de `domain/`, contra a leitura "motor de domínio"; (c) adapters em `services/` | **(a)**, com o comentário do D1 dizendo "função pura, não engine". (b) é aceitável se o dono quiser zero ambiguidade |
| **F-MB-5** `fixtures/` usados em produção | (a) dado de kit/binding → `domain/` depois de `computeCompiledFromHash` virar função pura; (b) renomear para `catalog/` e incluir no `LAYER_DIR`; (c) manter `fixtures/` como exceção | **(a)**: é dado de domínio do kit, e o nome `fixtures/` engana X2 e leitor |
| **F-MB-6** exceções do J1 | (a) nomear as 3 CLIs de migração única + `jobs/repositories/`; `app.ts`/`server.ts` = composition roots fora do J1; (b) sem exceção: as 3 CLIs vão por service; (c) apagar as CLIs já executadas | **(a)**; (c) para cada CLI cujo runbook já foi assinado (conferir antes, insumo ausente) |
| **F-MB-7** kit do `features/dashboard` (FE) | (a) UI genérica → `components/`, contrato de dado (`dynamic-tables.client.ts`, `relation-utils.client.ts`) → `lib/`, §0 + skills no mesmo PR; (b) declarar `features/dashboard/index.ts` como kit público e aceitar as 35 | **(a)**, por último (P5); (b) congela o "dashboard virou kit" |
| **F-MB-8** quando ligar | (a) tudo com baseline já na ratificação; (b) por fase: M1a/J1/U8 na ratificação, M2+D1 no PR da mudança, M1/U9 quando houver index | **(b)**: M2 ligado antes da mudança barra preset novo em `presets/`, e M1 sem index barra todo import novo de `models/` |
| **F-MB-9** porta de leitura do motor para M1a | (a) `DynamicTableReader` exposto pelo index de `dynamicTables`, com a guarda de posse (tabela do usuário + linha dentro da tabela); (b) manter a injeção de `IDynamicTableRepository` como "variante de orquestração" sancionada | **(a)**: tira 7 cópias da guarda de tenant. Condição: confirmar antes que nenhuma das 7 leituras roda dentro de `tx` (insumo ausente) |
| **F-MB-10** `Navbar → user.service` (U8) | (a) exceção nomeada (casca do app lê o usuário da sessão); (b) `Navbar` vai para `features/` | **(a)**: não é dado de negócio |

## 8. Checklist (só depois da ratificação; cada item testável sozinho)

1. P0 repontado: `npm run check:arch:baseline` encolhe 4 L5. Com a config proposta, M1a 45 → 32 e J1 16 → 14. Diff só de import.
2. Cada pagamento P1 tira a aresta exata do `.dependency-cruiser-known-violations.json` (o arquivo só encolhe).
3. Cada regra ligada tem prova de que morde (`ADR-ARCH-BOUNDARIES.md` §3): um plantio por regra dá exit ≠ 0, e sem o plantio exit 0. Plantios:
   - M1a: service de `crm` importando `features/accounting/repositories/IPayableRepository`.
   - M1: service importando `features/fx/services/…`.
   - J1: job novo importando `lib/prisma`.
   - D1: `domain/` importando service.
   - U8: componente importando `lib/services/x`.
   - U9: feature importando `features/dashboard/shared/...`.
4. Emenda datada aqui com baseline antes/depois de cada regra ligada.
5. Mudanças de caminho que outra regra cita (I6 → `accounting/scope/resolveAccountingScopeInternal.ts`; F1 não muda) vão no mesmo PR.
6. P4/P5 (renome): `tsc` limpo nos dois pacotes, `npm run test:types` no my-app, jest da feature, snapshot de DTO sem churn (memória `dto-snapshot-update-reordena-no-windows`).
7. F-MB-7 (a): §0 do Contrato, `GENERATION_CONTRACTS.md` e golden refs atualizados, e `node .claude/skills/skill-audit/skill-audit.mjs run` com 0 findings.

## 9. Pendências, insumos ausentes, achados fora de escopo

**Pendente de validação externa:** nenhuma. Nada aqui depende de regra contábil, fiscal ou legal. Em issLimite/lc116 só muda **por onde** o parâmetro legal chega, não o valor.

**Insumos ausentes (não varri):**
- Se alguma das 7 leituras via `IDynamicTableRepository` roda dentro de `tx` (F-MB-9).
- Quais CLIs de `jobs/` já foram executadas e têm runbook assinado (F-MB-6 c).
- Se o resto de `components/widgets/dashboard-grid/` (8 módulos além do registro) importa domínio.
- Os 12 módulos fora de camada sem importador em produção (knip).

**Achados fora de escopo:**
- `U5-no-backend-import` usa a regex `(^|/)server/`, que casa com `next/dist/server/` quando `next` resolve fora de `my-app/node_modules` (24 falsos neste worktree). Não investiguei se o mesmo acontece em CI. Se acontecer, precisa de âncora (`^\.\./server/|^server/`).
- O X3 (16 ciclos) não é tratado aqui.

## 10. Emenda de 24/11/2026 — ratificação dos forks (dono, questionário)

Registro com as respostas literais: `docs/plano/decisoes/D-2026-11-24-MODULE-BOUNDARIES-FORKS.md`. Esta emenda **não
liga regra nem move arquivo**: o que segue é o que o BRIEF de execução tem de cumprir. Onde a decisão diverge do texto
dos §2–§4, vale esta seção.

> `F-MB-1..6` também nomeia os forks de `D-2026-10-31-MODULOS-BASE-SUBMODULOS` (outro assunto). Fora deste ADR, cite
> estes como "F-MB-n do ADR-MODULE-BOUNDARIES".

### 10.1 Decisões

| Fork | Decisão | Efeito sobre o texto de 20/10 |
|---|---|---|
| F-MB-1 | **(b)** pasta `features/<x>/public/` | M1 e U9 trocam o alvo permitido de `index\.ts` para `/public/`. Em todo o ADR, "pelo index" passa a ler "pela pasta `public/`". As condições seguem: sem efeito colateral, sem reexportar repositório; o registro de processadores do `analytics/index.ts` sai para o bootstrap |
| F-MB-2 | **(a)** `models/` e `dtos/` também pela API pública | M1 não ganha o `pathNot` de `(models\|dtos)`. Baseline de 20/10: 264 |
| F-MB-3 | **(c), opção nova** — porta estreita de dados | Ver §10.2. `rules/` entra no `LAYER_DIR` como pasta do motor e fica fora da D1 (como na opção a); o contrato do plugin encolhe |
| F-MB-4 | **(a)** `domain/` + `ports/` + `adapters/` | Como proposto; o comentário da D1 diz "função pura, não engine" |
| F-MB-5 | **(a)** `fixtures/` de produção → `domain/` | `computeCompiledFromHash` vira função pura antes |
| F-MB-6 | **(a)** 3 CLIs de migração única + `jobs/repositories/` isentas por nome; `app.ts`/`server.ts` = composition roots | Como proposto. O `$executeRaw` do `rekeyLegacyUnitCli.ts:412` foi lido em 24/11: `UPDATE` de `unitId` em tx, com conferência de contagem e rollback |
| F-MB-7 | **(a)** separar o kit do `features/dashboard` | Como proposto, com §0 do Contrato e skills no mesmo PR |
| F-MB-8 | **(a)** tudo ligado já, com baseline | Troca a ordem do §4 — ver §10.3 |
| F-MB-9 | **(a)** `DynamicTableReader` na API pública do motor | Insumo fechado em 24/11: nenhuma das chamadas dos 7 serviços passa `tx` (lido pelos argumentos das chamadas, não por execução). São 10 pontos de guarda copiada em `CrmPipelineService` (5), `RegisterPaymentService` (1), `SalesCancellationService` (1) e `PackageAcceptanceService` (3) |
| F-MB-10 | **(b)** `Navbar` vai para uma feature | U8 fica sem exceção nomeada; baseline U8 3 → 0 depois da mudança |
| F-MB-11 (novo) | **(a)** posse de model no ESLint do server | Ver §10.4 |
| F-MB-12 (novo) | **(a)** o PR que liga a M2 move as pastas | Ver §10.3 |

### 10.2 F-MB-3 (c) — `RuleDataAccess`

Medida de 24/11 (leitura de `dynamicTables/rules/**`): os 10 plugins usam **8 dos 31 métodos** do
`IDynamicTableRepository`, para **ler e gravar** outras tabelas (reserva de estoque, comissão, agendamento, métricas
do cliente) com o repositório preso à transação da linha (`DynamicTableService.ts:603-620`, `:809-823`, `:929-943`).
O efeito no mesmo commit é o que o motor entrega, e a decisão o preserva.

```ts
// rules/RuleTypes.ts — hoje: repository: IDynamicTableRepository
interface RuleDataAccess {
  findDataById; findRowsByFieldValue; findDataByTableId;
  findTableByInternalName; findTablesByUserId;
  createData; updateData; deleteData;
}
interface RuleContext { /* … */ data: RuleDataAccess; }
```

- Mudança só de tipo: o `txRepo` que o serviço já passa satisfaz a porta. Comportamento igual, provado pelos testes
  dos plugins sem alteração de asserção.
- O plugin deixa de alcançar `createTable`, `deleteTable`, `deleteTablesByUserId`, `deleteAllDataByUserId` e
  `withTransaction`.
- Funções puras dos plugins (`discountGuard`, cálculos) vão para `domain/` e entram na D1.
- Não é o caso "PARE" do `CLAUDE.md` raiz: nenhum serviço Prisma entra no `RuleContext`.
- **Fica aberto (declarado ao dono na pergunta):** o plugin grava em outra tabela sem passar pela validação dela, e a
  lógica de venda/CRM mora dentro de `features/dynamicTables`. A opção "plugin puro que devolve efeitos" fecha os dois,
  pede PRE-ADR próprio e entra **depois** desta, não no lugar.

### 10.3 Ordem de pagamento com F-MB-8 (a) e F-MB-12 (a)

1. **P0 e P1** como no §4 (repontar `BindingScope`; pagar as 15 L3–L6).
2. **Ligação única:** M1a, M1, J1, D1, U8 e U9 entram com baseline no mesmo PR. Com a M1 ligada e nenhuma `public/`
   existente, todo import novo entre features cria o arquivo em `public/` da feature alvo no mesmo PR.
3. **M2 liga no PR que move as pastas** (o P4 do §4), e esse PR sobe para logo depois da ligação: não há período com
   duas pastas. `dynamicTables/presets` é choke point com PRs abertos (BUILDER-VERTICAIS PR-5/PR-6): o BRIEF marca a
   janela sem PR paralelo e a ordem de rebase.
4. **P3** (M1a 32 → 0, com o `DynamicTableReader`), **F-MB-3 (c)**, **F-MB-11** e **P5** (frontend) seguem, um PR por
   item.

Os baselines deste ADR são de 20/10 (`310a92b4`). O BRIEF mede de novo antes de gravar qualquer baseline.

### 10.4 F-MB-11 (a) — posse de model do Prisma

A M1a barra import; não barra `prisma.<model>.update(...)` de um model alheio, que não importa nada da feature dona.
Medida de 24/11 (regex sobre `server/src`, 146 models, 138 com escrita em produção): **nenhum repositório grava model
de outra feature**. Escritas fora da dona: `DynamicTableService.ts:501` → `user.updateMany` (exceção nominal já
comentada no código, onboarding na tx do install) e jobs/`server.ts` (`PurgeDeletedRecords`, as CLIs do F-MB-6,
`server.ts` → `document`), que a J1 trata.

- Mapa versionado `model → feature dona` (um arquivo, 146 linhas; model compartilhado declara o núcleo dono).
- Regra no ESLint do server, no job de lint que já roda: `create`, `createMany`, `update`, `updateMany`, `upsert`,
  `delete`, `deleteMany` e `$executeRaw*` de um model só dentro de `repositories/` da dona. Baseline = as exceções
  acima, nomeadas.
- **Exceção nova à regra ⛔ do `CLAUDE.md` raiz**, no molde do `no-console` (dono, 23/10): o dependency-cruiser não
  enxerga chamada do Prisma. A linha entra no `CLAUDE.md` raiz no PR que ligar a regra, citando esta data.
- Limite da medida: regex, não AST. A regra de lint é a medida definitiva; se ela achar mais que o baseline acima,
  o achado vai à caixa antes de qualquer supressão.

## 11. Emenda de 24/11/2026 — ligação das regras (PR-2 do BRIEF de execução; §11.5 = `users/public/` e `M4`; §11.6 = renome de `dynamicTables` e `M2`; §11.7 = `M2` sem ponto cego, `D2` e CLI do P2; §11.8 = renome de `analytics` e `sectorKits`; §11.9 = renome de `crm`, `fx`, `interview` e `accountingBinding`; §11.10 = renome da `accounting` e `M2` em `[^/]+`)

Autorização: dono, chat, 24/11/2026: "Executa o BRIEF inteiro". Esta emenda registra o que o §8 item 4 pede: o baseline
antes/depois de cada regra ligada e a prova de que cada uma morde. As regras valem na branch
`integration/module-boundaries-be`; a `main` as recebe no fechamento, com baseline medido de novo.

### 11.1 O que entrou, e onde o texto dos §2–§3 muda

| Regra | Como entrou | Diferença para o texto de 20/10 |
|---|---|---|
| `M1a-no-foreign-repository` | como no §2 | — |
| `M1-cross-feature-via-public` | alvo permitido = `features/<x>/public/` | o §2 dizia "pelo `index.ts`" (F-MB-1 b) |
| `M3-public-no-repository` | `public/` não importa `repositories/` | regra nova, que este ADR não tinha (F-MBE-3 a) |
| `D2-domain-is-pure` | como a "D1" do §2 | o nome muda: `D1` já é `D1-dp-core-not-optional` desde 03/11 (F-MBE-4 a). Onde o §2, o §8 e o §10 dizem "D1" para a pureza de `domain/`, leia `D2` |
| `J1-job-is-entrypoint` | como no §2, com as isenções do F-MB-6 (a) | — |
| `L5`, `L6` (alteradas) | o `to` ganha `PUBLIC_EXEC`: arquivo de `public/` que não é `*.types.ts` | ajuste novo (F-MBE-3 a). O esboço do BRIEF chamava a constante de `FOREIGN_PUBLIC_EXEC`; ela não distingue a feature de origem, então ficou `PUBLIC_EXEC` |
| `U8-components-no-domain-service` | como no §3, sem exceção nomeada (F-MB-10 b) | — |
| `U9-cross-feature-via-public` | alvo permitido = `features/<x>/public/` | o §3 dizia "pelo `index`" |
| `M2` | **não entrou** | liga por feature, no PR que move as pastas (F-MB-12 a, F-MBE-2 c) |

### 11.2 Baseline antes/depois por regra

| Regra | Medida do BRIEF (`main` `d3f3a201c`, 24/11) | Gravado no PR-2 (depois do PR-0, PR-1a e PR-1b) |
|---|---|---|
| `M1` | 393 | **385** (378 em 24/11; ver a re-medição abaixo) |
| `M1a` | 49 | **36** |
| `J1` | 18 | **16** |
| `M3` | — (regra nova) | **0** (não entra no arquivo) |
| `D2` | 0 | **0** (não entra no arquivo) |
| `L5` | 4 | **0** |
| `L6` | 4 | **0** |
| `U8` | 11 | **11** |
| `U9` | 45 | **45** |

A `M1` caiu 13 no PR-0 (os imports de `BindingScope` passaram a `public/`) e mais 2 no PR-1a/PR-1b; o BRIEF previa 380
depois do PR-0. Arquivo de baseline em 24/11: server 11 → 441 entradas, my-app 23 → 79, sem violação retirada. As
contagens por regra da config versionada em 24/11 são iguais às da config temporária da sessão de planejamento rodada na
mesma árvore (`M1` 378, `M1a` 36, `J1` 16, `X3` 11; `U8` 11, `U9` 45).

**Re-medição de 25/11** (commit `eed859c87`, depois do rebase da pilha sobre a `main` `40b6ab8f4`): a `main` tinha criado
8 arestas `M1` entre `accounting` e `legalParameters` e pago 1. `M1` 378 → 385; arquivo do server 441 → 448
(`M1` 385, `M1a` 36, `J1` 16, `X3` 11); my-app segue em 79. Dono, questionário de 25/11 da sessão de integração:
"Absorver + lacuna" (`L-20261125-232827-551c`; detalhe em `ADR-ARCH-BOUNDARIES.md` §8).

### 11.3 Prova de que cada regra morde (saída literal de `npm run check:arch`, 24/11)

Cada plantio é um arquivo de sonda criado, o gate rodado e o arquivo removido. Com o plantio: exit ≠ 0 e a linha
`error` abaixo. Com a contraprova: `✔ no dependency violations found` e exit 0. Baseline ignorado em todas as rodadas:
441 (server, o arquivo de 24/11; desde a re-medição de 25/11 são 448, §11.2) e 79 (my-app).

| Regra | Plantio | Saída | Exit |
|---|---|---|---|
| `M1a` | `crm/services/__sondaM1a.ts` importa `accounting/repositories/IPayableRepository` | `error M1a-no-foreign-repository: src/features/crm/services/__sondaM1a.ts → src/features/accounting/repositories/IPayableRepository.ts` (e a mesma aresta em `M1-cross-feature-via-public`) | 2 |
| `M1` | `crm/services/__sondaM1.ts` importa `fx/services/PtaxSyncService` | `error M1-cross-feature-via-public: src/features/crm/services/__sondaM1.ts → src/features/fx/services/PtaxSyncService.ts` | 1 |
| `D2` | `analytics/domain/__sondaD2.ts` importa `analytics/services/AnalyticsService` | `error D2-domain-is-pure: src/features/analytics/domain/__sondaD2.ts → src/features/analytics/services/AnalyticsService.ts` | 1 |
| `J1` | `jobs/__sondaJ1.ts` importa `lib/prisma` | `error J1-job-is-entrypoint: src/jobs/__sondaJ1.ts → src/lib/prisma.ts` | 1 |
| `M3` | `fx/public/__sondaM3.ts` com `export * from '../repositories/IPtaxRateRepository'` | `error M3-public-no-repository: src/features/fx/public/__sondaM3.ts → src/features/fx/repositories/IPtaxRateRepository.ts` | 1 |
| `L5` | `sectorKits/policies/__sondaL5.ts` importa `accountingBinding/public/bindingScope` | `error L5-policy-is-pure: src/features/sectorKits/policies/__sondaL5.ts → src/features/accountingBinding/public/bindingScope.ts` | 1 |
| `L5` (própria feature) | `accountingBinding/policies/__sondaL5.ts` importa `../public/bindingScope` | `error L5-policy-is-pure: src/features/accountingBinding/policies/__sondaL5.ts → src/features/accountingBinding/public/bindingScope.ts` | 1 |
| `L6` | `sectorKits/models/__sondaL6.ts` importa `accountingBinding/public/bindingScope` | `error L6-model-dto-are-leaves: src/features/sectorKits/models/__sondaL6.ts → src/features/accountingBinding/public/bindingScope.ts` | 1 |
| `U8` | `components/__sondaU8.tsx` importa `lib/services/user.service` | `error U8-components-no-domain-service: components/__sondaU8.tsx → lib/services/user.service.ts` | 1 |
| `U9` | `features/crm/__sondaU9.ts` importa `features/dashboard/shared/utils/formatters` | `error U9-cross-feature-via-public: features/crm/__sondaU9.ts → features/dashboard/shared/utils/formatters.ts` | 1 |

| Regra | Contraprova | Exit |
|---|---|---|
| `M1a` | o mesmo import a partir de `accounting/services/__sondaM1a.ts` (mesma feature) | 0 |
| `M1` | `fx/public/__sonda.ts` plantado e importado por `crm/services/__sondaM1.ts` | 0 |
| `D2` | `analytics/domain/__sondaD2.ts` importa `analytics/core/models/ChartPreset` | 0 |
| `J1` | `jobs/__sondaJ1.ts` importa `lib/factory` | 0 |
| `M3` | `fx/public/__sondaM3.ts` com `export * from '../models/ptax'` | 0 |
| `L5` | `sectorKits/policies/__sondaL5.ts` importa `accountingBinding/public/bindingScope.types` | 0 |
| `L6` | `sectorKits/models/__sondaL6.ts` importa `accountingBinding/public/bindingScope.types` | 0 |
| `U8` | `components/__sondaU8.tsx` importa `lib/utils/nonEmpty` | 0 |
| `U9` | `features/dashboard/public/__sonda.ts` plantado e importado por `features/crm/__sondaU9.ts` | 0 |

Depois de cada caso o arquivo de sonda foi removido e o `git status` não mostrou sobra. A prova rodou no Windows, com
o `node_modules` pela junção do depósito; o resultado do CI (Linux) é o que vale para o my-app.

### 11.4 Declarado

- **`L5`/`L6` na própria feature:** o texto do F-MBE-3 (a) fala em "`public/` de outra feature". A regra gravada barra
  também a policy que importa o `public/` executável da própria feature (linha "própria feature" do §11.3), porque o
  `to` não enxerga a feature do `from`. Hoje a medida é 0 nos dois casos.
- **Lint de `public/`** (`export *` e import por efeito colateral, F-MBE-3 a): o BRIEF não atribuía a regra a nenhum
  PR (lacuna `L-20261124-193620-f833`). Dono, questionário, 24/11: "No PR-2". Entrou como R6 no
  `server/eslint.config.mjs` (`no-restricted-syntax` em `src/features/*/public/**`; spec em
  `docs/architecture/lint-layer-gate.md` §R6), no job de lint que já roda. Baseline 0. Prova (24/11):
  `fx/public/__sondaLint.ts` com `export * from '../models/ptax'` ⇒ `npx eslint` exit 1 (`R6 … export * em public/ de
  feature`); com `import '../models/ptax'` ⇒ exit 1 (`R6 … import por efeito colateral`); com
  `export type { PtaxRate } from '../models/ptax'` ⇒ exit 0; `npm run lint` inteiro ⇒ exit 0. O bloco de `public/`
  repete os seletores do `catch` silencioso (OBS-R8), que seguem valendo ali (plantio: exit 1). A linha de exceção no
  `CLAUDE.md` raiz não foi acrescentada: a decisão do F-MBE-3 não a pede, ao contrário do §10.4 para a regra de posse.
- **Skill `job-generator` × `J1`:** a skill mandava o job usar o Prisma direto e não usar o `getFactory()` (lacuna
  `L-20261124-193622-4901`). Dono, questionário, 24/11: "Regra agora". A regra `JOB-005`, o passo 3 do contrato de
  geração, os anti-padrões, o caso `happy-2` dos evals e o controle do `skill-audit` passam a mandar o job pelo
  `getFactory()`; Prisma direto fica só no seed de volume em `server/scripts/`. `jobs/PurgeDeletedRecords.ts` está
  marcado na skill como dívida do baseline da `J1` até o PR-7.x. O eval comportamental da skill não foi rodado de novo.
- **`IUser` e `Role` × `M1`:** as skills mandam service e policy importarem `IUser` e `Role` de
  `features/users/models/User.model` (`SVC-006`, `POL-008`, linha "Actor" do Contrato §2, `GENERATION_CONTRACTS.md`).
  Plantio de 24/11: `crm/services/__sondaIUser.ts` com esse import ⇒ `error M1-cross-feature-via-public`, exit 1. O
  baseline tem 17 arestas `M1` com esse destino. Dono, questionário, 24/11: "Tudo em user.types.ts":
  `users/public/user.types.ts` reexporta o tipo `IUser` e o enum `Role` de `models/`; `*.types.ts` passa a valer para
  tipo e enum/constante de `models/`, com regra nova que impede o arquivo de importar outra pasta. Vai em PR próprio na
  pilha, antes do PR-3.x, que reponta os imports existentes e as regras das skills. **Até lá as skills citadas seguem
  apontando `users/models/`** (lacuna `L-20261124-194301-a802`). Feito no PR seguinte: §11.5.
- **Contrato e skills:** o §2 do `_ARCHITECTURE-CONTRACT.md`, o `GENERATION_CONTRACTS.md` e as skills geradoras de
  service, repository, policy, dto, workflow, CRUD, fullstack e feature de frontend passam a dizer as duas regras
  (import entre features só por `public/`; peça de feature em pasta de camada).

### 11.5 Emenda de 24/11/2026 — `users/public/user.types.ts`, regra `M4` e `BindingScope` em `models/`

Autorização: dono, chat, 24/11/2026: "Executa o BRIEF inteiro"; questionário de 24/11 (sessão do PR-2): "Tudo em
user.types.ts (Recommended)"; questionário de 24/11 (sessão deste PR): "Mover BindingScope já (Recommended)". PR próprio
na pilha de `integration/module-boundaries-be`, entre o PR-2 e o PR-3.x. Fecha a lacuna `L-20261124-194301-a802`.

**O que entrou**

- `server/src/features/users/public/user.types.ts` reexporta, por nome, o tipo `IUser` e o enum `Role` de
  `models/User.model`. Os 17 arquivos de produção de outras features que importavam `users/models/User.model`
  (20 linhas de import: 12 policies, 4 services, 1 repository) passam a importar a porta. Controller, route, job,
  `lib/` e teste ficam como estavam: estão fora do `from` da `M1`.
- O arquivo `public/<nome>.types.ts` deixa de ser "só tipo": vale para tipo, enum e constante que moram em `models/`
  ou `dtos/` da própria feature. A `L5` e a `L6` seguem deixando policy, model e dto importarem esse arquivo pelo nome.
- Regra nova `M4-public-types-only-models-dtos`: `from ^src/features/([^/]+)/public/.*\.types\.ts$` (fora testes) →
  `to` com `pathNot ^src/features/$1/(models|dtos)/`. O arquivo só importa `models/` e `dtos/` da própria feature.
  Severidade de erro; nasce em 0 e não entra no known-violations.
- `accountingBinding/scope/BindingScope.ts` → `accountingBinding/models/BindingScope.ts` (destino da tabela §5.3 do
  BRIEF, antecipado do PR-3.x dessa feature). Motivo: com o arquivo em `scope/`, a `M4` media 1
  (`accountingBinding/public/bindingScope.types.ts → accountingBinding/scope/BindingScope.ts`; lacuna
  `L-20261124-201656-6a27`). 17 arquivos repontados para `models/BindingScope`; os dois controllers de `sectorKits`
  passam a importar por `accountingBinding/public/` (2 arestas `M1` pagas). A pasta `scope/` de `accountingBinding`
  deixa de existir; as outras pastas dessa feature na tabela §5.3 seguem para o PR-3.x.
- Textos alinhados: `SVC-006` e `POL-008` (SKILL.md e governance.md), a linha "Actor" e a linha de import entre
  features do Contrato §2, `GENERATION_CONTRACTS.md`, o template `example-appointments` do
  `fullstack-feature-generator` e a linha de `*.types.ts` do `backend-dto-generator`. O eval `happy-1` da
  `backend-policy-generator` troca `contains:User.model` por `contains-code:users/public/user.types` e
  `absent-code:users/models/User.model`.

**Baseline antes/depois (server, `.dependency-cruiser-known-violations.json`)**

| Regra | Depois do PR-2 | Depois deste PR |
|---|---|---|
| `M1` | 385 | **366** (−17 para `users/models/User.model`, −2 de `sectorKits/controllers` para `accountingBinding/scope/BindingScope`) |
| `M1a` | 36 | 36 |
| `J1` | 16 | 16 |
| `X3` | 11 | 11 |
| `M4` | — (regra nova) | **0** (não entra no arquivo) |
| Total | 448 | **429** |

Diff do baseline: 19 entradas removidas, 0 acrescentadas (conferido por conjunto de `regra + from → to`). As 4 arestas
`M1` e as 4 `M1a` para `users/repositories/IUserRepository` ficam para o PR-8.x.

**Prova de que a `M4` morde** (saída literal de `depcruise src --config .dependency-cruiser.cjs --ignore-known …
--output-type err`, 24/11; 422 conhecidas ignoradas em todas as rodadas, 429 depois da re-medição de 25/11)

| Caso | Sonda | Saída | Exit |
|---|---|---|---|
| service da própria feature | `fx/public/__sondaM4.types.ts` com `export type { PtaxSyncService } from '../services/PtaxSyncService'` | `error M4-public-types-only-models-dtos: src/features/fx/public/__sondaM4.types.ts → src/features/fx/services/PtaxSyncService.ts` | 1 |
| `public/` executável da mesma feature | `accountingBinding/public/__sondaM4.types.ts` com `export { resolveBindingScope } from './bindingScope'` | `error M4-public-types-only-models-dtos: src/features/accountingBinding/public/__sondaM4.types.ts → src/features/accountingBinding/public/bindingScope.ts` | 1 |
| `*.types.ts` de outra feature | `fx/public/__sondaM4.types.ts` com `export type { IUser } from '../../users/public/user.types'` | `error M4-public-types-only-models-dtos: src/features/fx/public/__sondaM4.types.ts → src/features/users/public/user.types.ts` | 1 |
| pacote externo | `fx/public/__sondaM4.types.ts` com `export type { ZodTypeAny } from 'zod'` | `error M4-public-types-only-models-dtos: src/features/fx/public/__sondaM4.types.ts → ../../../../../../.luminaris-deps/ws-fdb06403b753/server/node_modules/zod/index.js` | 1 |
| contraprova: `models/` da própria feature (tipo e constante) | `fx/public/__sondaM4.types.ts` com `export { PTAX_SOURCE, type PtaxCurrency } from '../models/ptax'` | `✔ no dependency violations found (2168 modules, 10004 dependencies cruised)` | 0 |
| contraprova: `dtos/` da própria feature | `users/public/__sondaM4.types.ts` com `export type { ListUsersQuery } from '../dtos/UserDto'` | `✔ no dependency violations found (2168 modules, 10004 dependencies cruised)` | 0 |
| contraprova: o import do 1º caso fora de `*.types.ts` | `fx/public/__sondaM4.ts` com o mesmo `export type` | `✔ no dependency violations found (2168 modules, 10004 dependencies cruised)` | 0 |

Sem sonda o gate cruza 2167 módulos; com cada sonda, 2168: a sonda entrou no grafo. Depois de cada caso a sonda foi
removida (e a pasta `fx/public/`, criada só para o plantio); `git status` sem sobra. Antes de mover o `BindingScope`, a
mesma regra dava `error M4-public-types-only-models-dtos: src/features/accountingBinding/public/bindingScope.types.ts →
src/features/accountingBinding/scope/BindingScope.ts`, exit 1.

**Declarado**

- **A `M4` é literal:** o `*.types.ts` não importa o `*.types.ts` de outra feature nem pacote externo (casos 3 e 4). Tipo
  que dependa de outro módulo mora em `models/` e sai reexportado.
- **A `M4` olha a aresta, não o símbolo:** função definida dentro de `models/` e reexportada pelo `*.types.ts` passa. O
  `BindingScope.ts`, agora em `models/`, tem duas funções puras; o `bindingScope.types.ts` reexporta só o tipo. Quem
  segura `models/` é a `L6` (folha: não importa camada executável).
- **`Role` é enum, valor em runtime:** policy de outra feature importa um valor por arquivo `*.types.ts`. É o que a
  resposta do dono fixou.
- **Controle do `skill-audit` não gravado:** a assertion nova de `POL-008` ficou sem controle em
  `skill-audit/controls/`, porque o `.claude/settings.json` nega escrita em `.claude/skills/skill-audit/**` (lacuna
  `L-20261124-201658-b9e7`). Prova feita sem ele: `skill-audit.mjs batch-eval backend-policy-generator` com saída boa ⇒
  `happy-1 (9/9)`; com o caminho velho no código e o novo só em comentário ⇒ `happy-1 (7/9)`, `FAIL` nas duas
  assertions. O eval comportamental da skill não foi rodado de novo.
- **Ambiente da prova:** Windows, com o `node_modules` pela junção do depósito (daí o caminho do pacote externo no
  caso 4). O resultado do CI (Linux) é o que vale.

### 11.6 Emenda de 24/11/2026 — renome de `dynamicTables` e regra `M2` (primeiro PR-3.x do BRIEF)

Autorização: dono, chat, 24/11/2026: "Executa o BRIEF inteiro"; questionário de 24/11 (sessão deste PR), quatro
respostas: "Você aplica o patch (Recommended)", "Extrair para models/ (Recommended)", "Quebrar os ciclos (Recommended)"
e "Porta em analytics/public (Recommended)". PR na pilha de `integration/module-boundaries-be`, sobre o PR-2b. Fecha as
lacunas `L-20261124-214606-ba98` e `L-20261124-214609-44a5`.

**O que entrou**

- **Renome (tabela §5.3 do BRIEF):** `dynamicTables/presets/` → `domain/presets/` (67 arquivos), `utils/` → `domain/`
  (5 arquivos e 2 testes), `validation/` → `services/` (2 arquivos e 1 teste). `rules/` fica. 166 imports repontados
  em 100 arquivos; o commit do movimento não muda conteúdo além do caminho.
- **Regra `M2-feature-code-in-layer-folder`**, severidade de erro: `from ^src/` (fora testes) → `to`
  `^src/features/(dynamicTables)/.+\.ts$` com `pathNot` em `LAYER_DIR`
  (`/(services|repositories|policies|models|dtos|controllers|domain|ports|adapters|public)/`),
  `^src/features/dynamicTables/rules/` e testes. Sem exceção para `index.ts` (F-MB-1 b). `M2_FEATURES` cresce uma
  feature por PR de renome (F-MBE-2 c). Nasce em 0 para `dynamicTables` e não entra no known-violations.
- **O renome muda a chave de 45 entradas do baseline** (37 `M1`, 8 `X3`). Nenhuma foi regravada com o caminho novo;
  as 45 foram pagas:
  - 30 `M1` de services de `analytics`, `chat`, `crm`, `interview` e `onboarding`: portas em `dynamicTables/public/`
    (`presets.ts`, `presetKnowledge.ts`, `schemaValidator.ts`), reexport por nome. 18 arquivos repontados.
  - 4 `M1` de `interview/models/InterviewTypes.ts` e de dois DTOs de `interview` ("Extrair para models/"): model e DTO
    só importam `public/*.types.ts`, e a `M4` só deixa esse arquivo ler `models/` e `dtos/`. As chaves, os grupos e o
    seletor de módulo foram para `dynamicTables/models/PresetModuleKeys.ts` e a trava para `models/TableLock.ts`; saem
    por `public/presets.types.ts`. `registry.ts` e `removability.ts` importam de `models/` e reexportam os mesmos nomes.
  - 8 `X3` ("Quebrar os ciclos"): os tipos do preset e as pontes (`PresetTableDefinition`, `PresetSuite`,
    `SelectablePresetSuite`, `PresetAiProfile`, `BRIDGE_*`) saíram do `presets/index.ts`, que também agrega as suítes,
    para o arquivo-folha `domain/presets/presetTypes.ts`. O `index.ts` reexporta; `registry.ts`, `moduleSelection.ts`,
    `removability.ts`, `PresetManager.ts`, `TableFactory.ts`, `CoreSystemPreset.ts` e `CrmModulePreset.ts` importam da
    folha.
  - 3 `M1` com origem em `presets/` para `analytics/core/models/AnalyticsConfiguration` ("Porta em analytics/public"):
    `analytics/public/analyticsConfiguration.ts` reexporta só o tipo. Não é `*.types.ts`, porque a `M4` só aceita
    `models/` e `dtos/` na raiz da feature e o tipo mora em `core/models/`.
- **Caminhos em texto:** skill `dynamic-table-preset-generator` (SKILL.md e o `command:` do governance.md),
  `luminaris-implementer`, `luminaris-reviewer`, `module-boundary-selector`, linha "Field presets" do Contrato §0,
  `GENERATION_CONTRACTS.md`, `ATOM_REGISTRY.md`, README e `docs/` da feature, READMEs de `interview`, comentários que
  citavam a pasta, e as listas de caminho do `jobs/proveP2ZeroDiffCli.ts` (perímetro zero-diff do ADR-P2, traduzido
  1:1; `utils/` virou a lista nominal dos 5 arquivos, `validation/` saiu porque `services/` já a cobre). A skill passa
  a mandar a suíte importar o tipo de `../presetTypes`: importar de `..` fecha ciclo.
- **`check-registries.mjs`** (gate de wiring do `skill-audit run`): 6 caminhos trocados para `domain/presets/`. A pasta
  `.claude/skills/skill-audit/**` é negada para escrita de agente: a troca entra por patch que o dono aplica ("Você
  aplica o patch") e a sessão commita. Sem esse commit o `skill-audit run` reprova o PR com "registro ausente" nos 3
  registros de preset.

**Baseline antes/depois (server, `.dependency-cruiser-known-violations.json`)**

| Regra | Depois do PR-2b | Depois deste PR |
|---|---|---|
| `M1` | 359 | **322** (−34 de outras features para as pastas movidas, −3 de `presets/` para `analytics/core/models/`) |
| `M1a` | 36 | 36 |
| `J1` | 15 | 15 |
| `X3` | 11 | **3** |
| `M2` | — (regra nova) | **0** (não entra no arquivo) |
| Total | 421 | **376** |

Diff do baseline: 45 entradas removidas, 0 acrescentadas (conferido por conjunto de `regra + from → to`; nos ciclos,
regra + conjunto ordenado dos módulos). Antes dos pagamentos, com o movimento feito e a `M2` ligada, a medida dava as
mesmas 421 com 45 chaves trocadas e `M2`, `D2`, `M3`, `M4`, `L5` e `L6` em 0.

**Prova de que a `M2` morde** (saída literal de `npm run check:arch`, 24/11; 376 conhecidas ignoradas; cada caso
planta a sonda e um importador novo)

| Caso | Sonda ← importador | Saída | Exit |
|---|---|---|---|
| raiz da feature, importada por um service | `dynamicTables/__sondaM2.ts` ← `dynamicTables/services/__sondaM2Importer.ts` | `error M2-feature-code-in-layer-folder: src/features/dynamicTables/services/__sondaM2Importer.ts → src/features/dynamicTables/__sondaM2.ts` · `x 1 dependency violations (1 errors, 0 warnings). 2178 modules, 10016 dependencies cruised.` | 1 |
| pasta antiga `presets/` (recriada para o plantio) | `dynamicTables/presets/__sondaM2.ts` ← o mesmo service | `error M2-feature-code-in-layer-folder: src/features/dynamicTables/services/__sondaM2Importer.ts → src/features/dynamicTables/presets/__sondaM2.ts` · 2178 módulos | 1 |
| raiz da feature, importada por um controller de fora | `dynamicTables/__sondaM2.ts` ← `src/controllers/__sondaM2Importer.ts` | `error M2-feature-code-in-layer-folder: src/controllers/__sondaM2Importer.ts → src/features/dynamicTables/__sondaM2.ts` · 2178 módulos | 1 |
| contraprova: a mesma sonda em `domain/` | `dynamicTables/domain/__sondaM2.ts` ← o mesmo service | `✔ no dependency violations found (2178 modules, 10016 dependencies cruised)` | 0 |
| contraprova: `rules/`, isenta por nome | `dynamicTables/rules/__sondaM2.ts` ← o mesmo service | `✔ no dependency violations found (2178 modules, 10016 dependencies cruised)` | 0 |
| contraprova: feature fora de `M2_FEATURES` | `analytics/__sondaM2.ts` ← `analytics/services/__sondaM2Importer.ts` | `✔ no dependency violations found (2178 modules, 10016 dependencies cruised)` | 0 |
| ponto cego: sonda sem importador | `dynamicTables/__sondaM2.ts` | `✔ no dependency violations found (2177 modules, 10015 dependencies cruised)` | 0 |

Sem sonda o gate cruza 2176 módulos; com sonda e importador, 2178; só com a sonda, 2177: a sonda entrou no grafo em
todos os casos. Depois de cada caso os arquivos foram removidos (e a pasta `presets/`, criada só para o plantio);
`git status` sem sobra.

**Declarado**

- **A `M2` casa pelo `to`:** arquivo fora de pasta de camada que ninguém importa não aparece (último caso da tabela).
  O item 10 do checklist do BRIEF foi conferido também por `find` (0 arquivos `.ts` de produção de `dynamicTables` fora
  de `LAYER_DIR`, tirando `rules/`). O gate não cobre isso sozinho: lacuna `L-20261124-222007-2aaa`.
- **`D2` em 0 com uma ressalva:** `domain/RelationUtils.ts` importa `lib/factory` e chama o repositório por ele. A
  `D2` não lista `lib/factory`, então passa. O arquivo e o `TableUtils.ts` não têm importador (nem teste); foram para
  `domain/` porque a tabela §5.3 manda. Lacuna `L-20261124-222009-90dd`.
- **`analytics/public/analyticsConfiguration.ts` é porta executável pelo nome**, embora só reexporte um tipo: policy,
  model e DTO de outra feature não podem importá-lo (`L5`/`L6`). Nenhum importa hoje. Se o PR-3.x da `analytics` levar
  `core/models/` para `models/`, o arquivo pode virar `*.types.ts`.
- **Perímetro do ADR-P2:** a tradução do `proveP2ZeroDiffCli.ts` cobre os mesmos arquivos de antes, mas arquivo novo
  direto em `domain/` fica fora (antes, arquivo novo em `utils/` entrava). O CLI não roda no CI. Lacuna
  `L-20261124-222012-137a`.
- **O que não mudou:** nenhum comportamento. Os testes existentes passam sem mudança de asserção; os únicos testes
  editados trocam caminho (`proveP2ZeroDiffCli.test.ts`, strings de caminho; `analyticsFieldMappingCoupling.test.ts`,
  um `path.resolve` relativo ao arquivo movido). O snapshot de DTO (`__dto-shapes__.json`) não tem diff.
- **Classe do PR:** o BRIEF previa verde. Saiu vermelho com revisor obrigatório: o diff tem arquivo de skill que não é
  `.md` (`skill-audit/check-registries.mjs`) e um comentário em `features/accounting/models/Counterparty.model.ts`.
- **Ambiente da prova:** Windows, com o `node_modules` pela junção do depósito. O resultado do CI (Linux) é o que vale.

### 11.7 Emenda de 25/11/2026 — os três pontos declarados no §11.6: `M2` sem ponto cego, `D2` barra `lib/factory`, CLI do P2 congelado

Autorização: dono, chat, 25/11/2026: "aborda as lacunas"; questionário de 25/11 (mesma sessão), quatro respostas:
"Fechar no check:arch (Recommended)", "Apagar e travar a D2 (Recommended)", "Congelar como histórico (Recommended)" e
"PR novo sobre o #1387 (Recommended)". PR próprio na pilha de `integration/module-boundaries-be`, sobre o #1387. Fecha
as lacunas `L-20261124-222007-2aaa`, `L-20261124-222009-90dd` e `L-20261124-222012-137a`. Os itens "A `M2` casa pelo
`to`", "`D2` em 0 com uma ressalva" e "Perímetro do ADR-P2" do "Declarado" do §11.6 ficam superados por esta emenda.

**O que entrou**

- **`M2` em três regras, todas com o mesmo alvo** (arquivo `.ts` de produção de uma feature de `M2_FEATURES` fora de
  `LAYER_DIR`, tirando `dynamicTables/rules/` e testes; constante `M2_OUTSIDE_LAYER`):
  - `M2-feature-code-in-layer-folder`: o alvo no `to`. O `from` deixa de excluir testes: arquivo fora de camada
    importado só por teste também reprova.
  - `M2b-feature-code-in-layer-folder-importing`: o alvo no `from`, com `to` livre. Pega o arquivo que importa
    qualquer coisa, tenha ou não importador.
  - `M2c-feature-code-in-layer-folder-orphan`: o alvo no `from` com `orphan: true`. Pega o arquivo que não importa
    nada e que ninguém importa.
  Todo arquivo cai em pelo menos uma: tem importador (`M2`), ou importa algo (`M2b`), ou nenhum dos dois (`M2c`). As
  três nascem em 0 e não entram no known-violations.
- **`D2` barra `^src/lib/factory\.ts$`:** `domain/` que chama `getFactory()` alcança repository e service por ele.
  Segue em 0.
- **`dynamicTables/domain/RelationUtils.ts` e `TableUtils.ts` apagados:** nenhum importador de produção nem de teste
  (medida de 24/11). O primeiro era o único arquivo de `domain/` que importava `lib/factory`.
- **`jobs/proveP2ZeroDiffCli.ts` congelado** (emenda de 25/11 no `ADR-P2-second-vertical.md`): a prova da P2 fechou,
  o CLI não roda no CI, e as listas de caminho passam a descrever a árvore como estava no #1387. Os PRs de renome
  seguintes não as traduzem mais. O teste das funções puras fica.
- Contrato §2 (linha das pastas de camada): `domain/` também não importa `lib/factory`.

**Baseline (server):** 376 antes e depois; nenhuma entrada acrescentada ou removida. Módulos cruzados: 2176 → 2174 (os
dois arquivos apagados).

**Remedida em 10/12, sobre a integração com #1384, #1385 e #1387:** 383 antes e depois (`M1` 329, `M1a` 36, `J1` 15, `X3` 3),
2234 módulos cruzados. Dessas 383, 1 já não ocorre e vem da integração, não deste PR
(`SystemProvisioningService.ts` → `accounting/models/dates.ts`).

**Prova de que as regras mordem** (saída literal de `npm run check:arch`, 25/11; 376 conhecidas ignoradas)

| Caso | Sonda | Saída | Exit |
|---|---|---|---|
| órfã na raiz da feature | `dynamicTables/__sondaM2.ts`, sem import | `error M2c-feature-code-in-layer-folder-orphan: src/features/dynamicTables/__sondaM2.ts` · 2175 módulos | 1 |
| sem importador, importa um model | `dynamicTables/__sondaM2.ts` com `import type { ITableSchema } from './models/DynamicTable.model'` | `error M2b-feature-code-in-layer-folder-importing: src/features/dynamicTables/__sondaM2.ts → src/features/dynamicTables/models/DynamicTable.model.ts` · 2175 módulos | 1 |
| sem import, importada só por um teste | `dynamicTables/__sondaM2.ts` ← `dynamicTables/__tests__/__sondaM2.test.ts` | `error M2-feature-code-in-layer-folder: src/features/dynamicTables/__tests__/__sondaM2.test.ts → src/features/dynamicTables/__sondaM2.ts` · 2176 módulos | 1 |
| pasta nova fora de camada, sem importador | `dynamicTables/helpers/__sondaM2.ts` importando o mesmo model | `error M2b-feature-code-in-layer-folder-importing: src/features/dynamicTables/helpers/__sondaM2.ts → src/features/dynamicTables/models/DynamicTable.model.ts` · 2175 módulos | 1 |
| contraprova: órfã em `domain/` | `dynamicTables/domain/__sondaM2.ts` | `✔ no dependency violations found (2175 modules, 10011 dependencies cruised)` | 0 |
| contraprova: arquivo de teste em `__tests__/` da raiz da feature | `dynamicTables/__tests__/__sondaM2.test.ts` | `✔ no dependency violations found (2175 modules, 10012 dependencies cruised)` | 0 |
| contraprova: órfã em `rules/` | `dynamicTables/rules/__sondaM2.ts` | `✔ no dependency violations found (2175 modules, 10011 dependencies cruised)` | 0 |
| contraprova: órfã na raiz de feature fora de `M2_FEATURES` | `analytics/__sondaM2.ts` | `✔ no dependency violations found (2175 modules, 10011 dependencies cruised)` | 0 |
| `D2`: `domain/` importa `lib/factory` | `dynamicTables/domain/__sondaD2.ts` | `error D2-domain-is-pure: src/features/dynamicTables/domain/__sondaD2.ts → src/lib/factory.ts` · 2175 módulos | 1 |
| contraprova: `domain/` importa `lib/logger` | `dynamicTables/domain/__sondaD2.ts` | `✔ no dependency violations found (2175 modules, 10012 dependencies cruised)` | 0 |
| contraprova: `services/` importa `lib/factory` | `dynamicTables/services/__sondaD2.ts` | `✔ no dependency violations found (2175 modules, 10012 dependencies cruised)` | 0 |

Sem sonda o gate cruza 2174 módulos; com sonda, 2175 (2176 no caso com teste importador). Antes da mudança, as mesmas
sondas passavam: a órfã na raiz da feature dava exit 0 em 24/11 (§11.6, último caso) e a sonda de `domain/` →
`lib/factory` dava exit 0 em 25/11, antes de a regra mudar. Sondas removidas depois de cada caso (e a pasta
`helpers/`, criada só para o plantio); `git status` sem sobra.

**Declarado**

- **`M2b` conta uma violação por import:** arquivo fora de camada com N imports gera N linhas. Como a regra nasce em 0
  e não tem baseline, o número não importa; o primeiro já reprova.
- **`M2c` depende de o depcruise enxergar o arquivo:** vale para `.ts` sob `src/`. Arquivo de outra extensão (`.json`,
  `.md`) fora de pasta de camada não é assunto da `M2`.
- **A `D2` continua sem barrar o resto de `lib/`:** `lib/logger`, `lib/errors`, `lib/cnpj` e `lib/cpf` seguem
  permitidos em `domain/` (os presets e o `ValidationUtils` os usam). Só `lib/factory` (composition root) e
  `lib/prisma` são barrados.
- **CLI do P2:** as listas ainda citam os dois arquivos apagados nesta emenda. Não foram tiradas: a lista está
  congelada na árvore do #1387, e mexer nela agora seria a manutenção que a decisão encerrou.
- **Ambiente da prova:** Windows, com o `node_modules` pela junção do depósito. O resultado do CI (Linux) é o que vale.

### 11.8 Emenda de 25/11/2026 — renome de `analytics` e `sectorKits` (segundo PR de renome, em fase)

Autorização: dono, chat, 24/11/2026: "Executa o BRIEF inteiro" e, em 25/11, "Pode seguir executando aqui"; questionário
de 25/11, duas respostas: "Pagar as 29 (Recommended)" e "analytics/models/ (Recommended)"
(`docs/plano/decisoes/D-2026-11-25-MODULE-BOUNDARIES-PR3-ANALYTICS-SECTORKITS-RESPOSTAS.md`). PR de fase em draft (#1422),
sobre o #1411, no regime de `D-2026-11-25-BRANCH-LONGA-E-TURNOS`: um commit por item, as duas features no mesmo PR.

**O que entrou**

| Feature | De | Para | Nota |
|---|---|---|---|
| `analytics` | `kpis/` | `domain/kpis/` | |
| | `dynamic/` | `domain/dynamic/` | |
| | `core/` (registros, `engine/`, `pipeline/`) | `domain/core/` | |
| | `core/models/` | `models/` | resposta 2; o BRIEF §5.3 dizia "`core/models/` já casa" e não o movia |
| | `utils/` | `domain/utils/` | |
| | `engine/` | `services/` | `AnalyticsResolver` e `FieldMapper`, com os 3 testes |
| | `index.ts` | apagado | sem importador de produção nem de teste. Os processadores se registram pelos imports de `services/AnalyticsResolver.ts` em `domain/kpis` e `domain/dynamic` (fecha o insumo ausente do BRIEF §9) |
| `sectorKits` | `kits/` | `domain/kits/` | as 12 versões, `_shared/` e os `published.json` |
| | `registry.ts` | `domain/registry.ts` | |

`M2_FEATURES` passa a `(dynamicTables|analytics|sectorKits)`.

**As 29 entradas `M1` que trocariam de chave, pagas por porta em `public/`** (resposta 1)

| Porta (arquivo novo) | Quem passa a importar por ela | Arestas |
|---|---|---|
| `analytics/public/processor.ts` (contrato do processador, tipos do pipeline, `aggregatePipelineProcessor`) | `crm/services/CrmAnalyticsService.ts`, `CrmReportService.ts` | 4 |
| `analytics/public/crmKpis.ts` (os 7 processadores de KPI do CRM) | `crm/services/CrmAnalyticsService.ts` | 1 |
| `analytics/public/money.ts` (`addMoney`) | `crm/services/CrmReportService.ts` | 1 |
| `dynamicTables/public/dynamicTable.types.ts` (tipos do model) | 4 arquivos de `analytics/domain/` e `analytics/services/AnalyticsResolver.ts` | 5 |
| `dynamicTables/public/dynamicTableService.ts` (só o tipo do serviço) | `analytics/services/AnalyticsResolver.ts` | 1 |
| `crm/public/constants.ts` (ordem dos status e sentinela de etapa) | 3 processadores de `analytics/domain/kpis/crm/` | 3 |
| `sectorKits/public/registry.ts` (`KIT_REGISTRY`, `latestKit`) | `accountingBinding/fixtures/sectorBindingRegistry.ts` | 1 |
| `accountingBinding/public/clinicBinding.ts` e `saleBinding.ts` | as 12 versões de kit | 12 |
| `accounting/public/chartOfAccounts.ts` (`codigoPosL8`) | `sectorKits/domain/kits/_shared/referencial2025Canonico.ts` | 1 |

Todas reexportam por nome (a R6 barra `export *`) e nenhuma importa `repositories/` (`M3`).

**Baseline (server):** 376 → 361 (portas de `analytics`) → **347** (portas de `sectorKits`), só remoção: `M1` 322 → 293;
`M1a` 36, `J1` 15 e `X3` 3 sem mudança. Os dois commits de movimento não mudam nenhuma chave. A `M2` (as três regras) e a
`D2` medem 0 para as duas features e não entram no arquivo. Módulos cruzados: 2174 → 2183 (10 portas novas, 1 arquivo
apagado). my-app sem mudança (79).

**Prova de que a `M2` morde nas duas features** (saída literal de `npm run check:arch`, 25/11; 347 conhecidas ignoradas)

| Caso | Sonda | Saída | Exit |
|---|---|---|---|
| raiz de `analytics`, importada por um service | `analytics/__sondaM2.ts` ← `analytics/services/__sondaImp.ts` | `error M2-feature-code-in-layer-folder: src/features/analytics/services/__sondaImp.ts → src/features/analytics/__sondaM2.ts` | 1 |
| pasta antiga `kpis/` | `analytics/kpis/__sondaM2.ts` ← `analytics/services/__sondaImp.ts` | `error M2-feature-code-in-layer-folder: src/features/analytics/services/__sondaImp.ts → src/features/analytics/kpis/__sondaM2.ts` | 1 |
| órfã na raiz de `analytics` | `analytics/__sondaM2c.ts`, sem import | `error M2c-feature-code-in-layer-folder-orphan: src/features/analytics/__sondaM2c.ts` | 1 |
| contraprova `analytics` | a mesma sonda em `analytics/domain/` | `✔ no dependency violations found (2185 modules, 10020 dependencies cruised)` | 0 |
| pasta antiga `kits/` | `sectorKits/kits/__sondaM2.ts` ← `sectorKits/services/__sondaImp.ts` | `error M2-feature-code-in-layer-folder: src/features/sectorKits/services/__sondaImp.ts → src/features/sectorKits/kits/__sondaM2.ts` | 1 |
| raiz de `sectorKits`, importa um model | `sectorKits/__sondaM2b.ts` com `import type` de `./models/kitInstallTypes` | `error M2b-feature-code-in-layer-folder-importing: src/features/sectorKits/__sondaM2b.ts → src/features/sectorKits/models/kitInstallTypes.ts` | 1 |
| contraprova `sectorKits` | a mesma sonda em `sectorKits/domain/` | `✔ no dependency violations found (2185 modules, 10020 dependencies cruised)` | 0 |

Sondas removidas depois de cada caso.

**Declarado**

- **Teste-guarda do `sectorKits`:** `sectorKits/__tests__/importBoundary.test.ts` tem a lista do que a feature pode
  importar de `accounting` (decisão de 08/10, `D-2026-10-08-KIT-SETOR-FORKS-KB6-KB9`). A lista ganhou a porta
  `accounting/public/chartOfAccounts`, só com `codigoPosL8`, o mesmo nome que ela já aceitava do fixture. Sem isso o
  teste reprovava o import pela porta. O invariante não muda: de `accounting`, só o plano canônico nomeado.
- **`accounting/public/` nasce antes do PR-3.x da `accounting`**, com um arquivo. O plano de contas padrão vai para
  `accounting/paises/br/` naquele PR (F-MBE-6 a); muda então só a linha de reexport. Não conferi se a regra `P1` do
  ADR-PAIS-NA-BORDA aceita `public/` reexportando de `paises/`: ela não está nesta branch.
- **`check-registries.mjs`** (gate de wiring do `skill-audit`) cita `analytics/kpis` em duas linhas, e a pasta
  `.claude/skills/skill-audit/` é negada para escrita de agente. O patch (2 linhas, só caminho) foi aplicado com `git apply`
  no commit `9712ddd9a`, por ordem do dono no chat (25/11: "Aplica o patch vc"; confirmada no questionário da maestro de
  28/11); o `skill-audit run` voltou a 0 findings.
- **`analytics/public/analyticsConfiguration.ts`** segue sem o sufixo `*.types.ts`, embora o tipo agora more em
  `analytics/models/`: a troca mexeria nos importadores criados no §11.6.
- **Arestas que não mudaram de chave seguem no baseline**, por exemplo as de `analytics/services/` para
  `dynamicTables/models/DynamicTable.model`. A resposta 1 cobre só as 29 que o renome deslocava.
- **`dynamicTables/public/dynamicTableService.ts`** expõe só o tipo do serviço. Não substitui o `DynamicTableReader` do
  PR-4, que troca a injeção do repositório.
- **Testes de integração:** não rodaram aqui; valem os do CI.

### 11.9 Emenda de 25/11/2026 — renome de `crm`, `fx`, `interview` e `accountingBinding` (mesma fase do §11.8)

Autorização: dono, chat, 24/11/2026: "Executa o BRIEF inteiro"; 25/11/2026: "Pode seguir aqui"; questionário de 25/11
(esta sessão), quatro respostas: "Pagar as 14 (Recommended)", "crm/models/ (Recommended)", "Portas e lista ajustada
(Recommended)" e "Factory dona da recarga (Recommended)". Commits novos no PR de fase #1422, um por item. A feature
`accounting` fica para depois (BRIEF §3.3 item 4).

**O que entrou**

- **Renome (tabela §5.3 do BRIEF):**
  - `crm/constants.ts` → `crm/domain/constants.ts`.
  - `fx/clients/` → `fx/adapters/`.
  - `interview/{InterviewService,CustomizationService,FieldCustomizationService}/` → `interview/services/<pasta>/`.
  - `accountingBinding/{archetypes,interpreter,fixtures}/` → `accountingBinding/domain/<pasta>/`.
- **`M2_FEATURES`** passa a `(dynamicTables|analytics|sectorKits|interview|crm|fx|accountingBinding)`. As três regras
  (`M2`, `M2b`, `M2c`) medem 0 para as quatro features novas.
- **22 entradas `M1` pagas antes de cada movimento** (o commit de caminho não troca chave nenhuma):
  - `crm` (1): `fx/models/ptax.ts` lia `CURRENCIES` de `crm/constants.ts`. Um model só importa `public/*.types.ts`, e
    esse arquivo só lê `models/` e `dtos/` (`M4`). A lista de moedas foi para `crm/models/currencies.ts` e sai por
    `crm/public/currencies.types.ts` ("crm/models/"); os 2 DTOs e os 2 services do `crm` importam de `models/`.
  - `fx` (1): o cliente da PTAX lê `isValidDateOnly` por `accounting/public/dates.ts`.
  - `interview` (12): `dynamicTables/public/presetService.ts` (a instância `presetService`),
    `public/dynamicTable.types.ts` (`ISchemaField`, que já existia) e `public/dynamicTableDto.types.ts`
    (`AdvancedFieldSchema`, `ADDED_TABLE_KEY_PATTERN`).
  - `accountingBinding` (8): portas em `accounting/public/` — `postingDto.types.ts` (`PostEntryInput`),
    `money.types.ts` (`MAX_CENTS`), `accountingEventMapper.ts` (`IAccountingEventMapper`), `revenueSplit.ts` e a
    `chartOfAccounts.ts` que já existia. São as 7 que o movimento trocaria de chave mais a do
    `AccountingBindingFeederService`, que usa a mesma porta.
- **Três mudanças que a tabela §5.3 não previa**, cada uma forçada por regra que está em 0 e não tem baseline:
  - `interview/FieldCustomizationService/Types.ts` → `interview/models/FieldCustomizationTypes.ts`. É arquivo de
    contrato (tipos e constantes do W6) que `models/InterviewTypes.ts` importa; dentro de `services/` a aresta reprovava
    na `L6`. Mesma classe do "Mover BindingScope já" (dono, 24/11).
  - `accountingBinding/runtime/mapperReload.ts` não foi para `services/`: lá a rota `routes/accounting-binding.ts`
    reprovava na `L1` ("Factory dona da recarga"). A função pura `serializeReload` foi para
    `accountingBinding/domain/serializeReload.ts`; a cadeia serial virou campo da `lib/factory.ts`
    (`reloadAccountingMappersSerialized()`), e a rota, o `dashboardController` e o `installSectorKitCli` pedem a
    recarga ao `getFactory()`. A pasta `runtime/` deixa de existir.
  - `computeCompiledFromHash` saiu do `BindingCompileService` para `accountingBinding/domain/compiledFromHash.ts`
    (função pura; pré-requisito do F-MB-5 a, que o BRIEF já mandava). Corpo sem mudança.
- **Teste-guarda `accountingBinding/__tests__/importBoundary.test.ts`:** a lista permitida passa a citar as portas de
  `accounting/public/`, com os mesmos nomes ("Portas e lista ajustada"). `accounting/models/dates` segue pelo caminho
  direto: o importador é um DTO, que não pode ler porta executável.
- **Ledger de supressões sancionadas** (`docs/architecture/lint-layer-gate.md`): a chave do arquivo trocou de
  `accountingBinding/runtime/mapperReload.ts` para `accountingBinding/domain/serializeReload.ts`.
- **Caminhos em texto:** skill `interview-setup-generator` (SKILL.md e `evals/evals.json`),
  `scripts/activate-salon-binding.mjs`, READMEs de `interview`, comentários. O `jobs/proveP2ZeroDiffCli.ts` não foi
  tocado (congelado, §11.7).
- **Três testes que apontam a pasta por string** (o `tsc` não vê): a lista de caminhos do
  `ChartOfAccountsFixture.plano4niveis.test.ts`; o `accounting/sync/__tests__/renameVocabularyGuard.test.ts`, que lê
  `accountingBinding/domain/fixtures/saleBinding.ts` por `join(__dirname, …)` e quebrava com `ENOENT`; e o
  `accounting/__tests__/core-boundary.test.ts`, cuja lista `CORE_DIRS` citava `accountingBinding/archetypes` e
  `interpreter`. Este último **passava no vazio**: a função que varre a pasta devolve lista vazia quando ela não
  existe. Com a lista corrigida, uma sonda em `domain/interpreter/` importando `crm/public/constants` reprova o teste
  (1 falha em 10); sem a sonda, 10 de 10. O silêncio do guarda foi à caixa (`L-20261126-000119-940b`).

**Baseline antes/depois (server, `.dependency-cruiser-known-violations.json`)**

| Regra | Antes (ponta do §11.8, depois do rebase sobre a `main`) | Depois |
|---|---|---|
| `M1` | 300 | **278** (−1 `crm`, −1 `fx`, −12 `interview`, −8 `accountingBinding`) |
| `M1a` | 36 | 36 |
| `J1` | 15 | 15 |
| `X3` | 3 | 3 |
| `M2`, `M2b`, `M2c` | 0 | **0** (não entram no arquivo) |
| Total | 354 | **332** |

Diff do baseline: 22 entradas removidas, 0 acrescentadas (conferido por conjunto de `regra + from → to` a cada commit
de conteúdo). Os números de baseline dos §11.6 a §11.8 são os de antes do rebase da pilha sobre a `main`; depois dele
todos sobem 7 (376 → 383, 347 → 354).

**Prova de que a `M2` morde nas quatro features** (saída literal de `npm run check:arch`, 25/11; 332 conhecidas
ignoradas; sem sonda, 2244 módulos)

| Caso | Sonda | Saída | Exit |
|---|---|---|---|
| `interview`: pasta antiga recriada | `interview/InterviewService/__sondaM2.ts` importando `../models/InterviewTypes` | `error M2b-feature-code-in-layer-folder-importing: src/features/interview/InterviewService/__sondaM2.ts → src/features/interview/models/InterviewTypes.ts` · 2245 módulos | 1 |
| `crm`: raiz da feature, importada por um service | `crm/__sondaM2.ts` ← `crm/services/__sondaM2Importer.ts` | `error M2-feature-code-in-layer-folder: src/features/crm/services/__sondaM2Importer.ts → src/features/crm/__sondaM2.ts` · 2246 módulos | 1 |
| `fx`: pasta antiga recriada, órfã | `fx/clients/__sondaM2.ts` | `error M2c-feature-code-in-layer-folder-orphan: src/features/fx/clients/__sondaM2.ts` · 2245 módulos | 1 |
| `accountingBinding`: pasta antiga recriada | `accountingBinding/runtime/__sondaM2.ts` importando `lib/logger` | `error M2b-feature-code-in-layer-folder-importing: src/features/accountingBinding/runtime/__sondaM2.ts → src/lib/logger.ts` · 2245 módulos | 1 |
| contraprova: órfã em `interview/services/` | `interview/services/__sondaM2.ts` | `✔ no dependency violations found (2245 modules, 10356 dependencies cruised)` | 0 |
| contraprova: a sonda do `crm` em `domain/` | `crm/domain/__sondaM2.ts` ← o mesmo service | `✔ no dependency violations found (2246 modules, 10357 dependencies cruised)` | 0 |
| contraprova: órfã em `fx/adapters/` | `fx/adapters/__sondaM2.ts` | `✔ no dependency violations found (2245 modules, 10356 dependencies cruised)` | 0 |
| contraprova: órfã em `accountingBinding/domain/` | `accountingBinding/domain/__sondaM2.ts` | `✔ no dependency violations found (2245 modules, 10356 dependencies cruised)` | 0 |
| contraprova: feature fora de `M2_FEATURES` | `accounting/__sondaM2.ts` (órfã na raiz) | `✔ no dependency violations found (2245 modules, 10356 dependencies cruised)` | 0 |

Sondas e pastas criadas para o plantio removidas depois de cada caso; `git status` sem sobra.

**Prova do teste-guarda do binding** (`importBoundary.test.ts`, depois de trocar a lista): sonda
`accountingBinding/domain/__sondaBoundary.ts` com três imports ⇒ o teste reprova citando os três — módulo não permitido
(`accounting/services/PostingService`), nome não permitido numa porta (`OUTRO_NOME` de `accounting/public/money.types`)
e o caminho antigo direto (`accounting/models/money`). Sem a sonda, 2 de 2 passam.

**Declarado**

- **Sem mudança de comportamento esperada, com uma mudança de fiação:** a cadeia da recarga dos mappers era um valor
  de módulo e agora é um campo da factory. Em produção há uma factory por processo, então é a mesma cadeia. Os testes
  de integração da recarga (`dashboardCreate.accountingReload`, `activateDefault.reload`) não rodaram aqui; valem os do
  CI. O teste unitário do CLI (`activateAccountingBindingCli.test.ts`) trocou o nome do método no duplo da factory.
- **`computeCompiledFromHash`:** o corpo veio sem mudança, e os testes que recomputam o hash dos bindings de fixture
  passam. Não há teste com o valor literal do hash fixado.
- **`dynamicTables/public/presetService.ts` expõe uma instância de módulo** (`presetService`), não um serviço da
  factory. A porta paga a aresta; o singleton fora da factory é dívida anterior, registrada na caixa.
- **Arestas de `interview` que ficaram:** `interview/models/InterviewTypes.ts` e `interview/dtos/CustomCreationDraft.dto.ts`
  seguem importando `dynamicTables/models/` e `dynamicTables/dtos/` direto. Não mudaram de chave (os arquivos não se
  moveram), então seguem no baseline.
- **`accounting/public/` ganhou cinco portas antes do PR-3.x da `accounting`.** Quando `sync/` e `fixtures/` da
  `accounting` se moverem, só o caminho de dentro das portas muda.
- **Ambiente da prova:** Windows, com o `node_modules` pela junção do depósito. O resultado do CI (Linux) é o que vale.

### 11.10 Emenda de 27/11/2026 — renome da `accounting` e `M2` em `[^/]+` (última feature da tabela §5.3)

Autorização: dono, chat, 24/11/2026: "Executa o BRIEF inteiro"; questionário de 27/11 (sessão de feature do renome da
`accounting`), quatro respostas: "PR novo sobre o #1422 (Recommended)", "Fica, isenção nomeada (Recommended)",
"Destinos propostos (Recommended)" e "Caixa e sigo (Recommended)"; segundo questionário no mesmo dia: "Cabeçalho neste
PR (Recommended)" (`docs/plano/decisoes/D-2026-11-27-MODULE-BOUNDARIES-PR3-ACCOUNTING-RESPOSTAS.md`). PR de fase próprio, empilhado sobre
o #1422, um commit por item.

**O que entrou**

- **Renome (tabela §5.3 do BRIEF):**
  - `accounting/scope/AccountingScope.ts` e `resolveAccountingScopeInternal.ts` → `accounting/models/`;
    `AccountingScopeResolver.ts` → `accounting/services/`.
  - `accounting/sync/AccountingSyncService.ts` → `services/`; `AccountingSyncPort.ts` → `ports/`; `sync/mappers/` →
    `domain/mappers/`; `sync/bridges/` → `services/bridges/`.
  - `accounting/dfe/{DfeEmissorPort,AssinadorRemotoPort}.ts` e `collection/CollectionProviderPort.ts` → `ports/`; o
    resto de `dfe/` → `adapters/dfe/` (com `sefaz/`, `psc/` e `local/`); o resto de `collection/` →
    `adapters/collection/`; `dfe/splitCents.ts` → `domain/`.
  - `accounting/audit/` → `accounting/domain/audit/`.
  - `accounting/paises/br/{EcdChartStructureRule,LalurAccountDeletionGuard,StatementParserBr,TaxProvisionClosingGuard}.ts`
    → `accounting/paises/br/adapters/` (F-MBE-5 a).
- **`M2_FEATURES` fechou em `[^/]+`:** as três regras (`M2`, `M2b`, `M2c`) valem para toda feature e medem 0 sem
  entrada de baseline. Nenhuma outra feature tinha arquivo de produção fora de pasta de camada (medido no grafo e por
  `git ls-files` antes de ligar).
- **28 entradas `M1` pagas por porta em `accounting/public/`** (o commit de caminho de `sync/` não troca chave; o de
  `scope/` cria as portas e move no mesmo commit, porque a `M4` não deixa um `*.types.ts` apontar para fora de
  `models/` e `dtos/`):
  - `scope/` (25, de `dp`, `packages`, `sales`, `legalParameters`, `onboarding` e `teammates`):
    `accountingScope.types.ts` (o tipo `AccountingScope`), `accountingScope.ts` (`accountingScopeWhere`, para os
    repositórios de `packages`) e `resolveAccountingScopeInternal.ts`.
  - `sync/bridges/` (3, de `sales` e `packages`): `saleItems.ts`, `saleSettlementBridge.ts` e `saleReversalBridge.ts`.
- **Regras que citam caminho (item 14 do BRIEF):**
  - `I6`: o `to` passa a `^src/features/accounting/(models|public)/resolveAccountingScopeInternal\.ts$`. A porta é
    arquivo próprio de propósito: se o reexport morasse numa porta maior, controller alcançaria a função sem casar a
    regra.
  - `C1` (`LEDGER_CORE_ALLOWED`): `audit/` → `domain/audit/`; `scope/` → `models/AccountingScope.ts`, que entrou no
    grupo `models/(…)`. A entrada antiga cobria a pasta inteira (três arquivos); a nova cobre só o arquivo que o
    núcleo importa (19 arestas). A lista ficou mais estreita.
- **Etapa declarada, `accounting/fixtures/`** ("Fica, isenção nomeada"): a pasta não foi para
  `accounting/paises/br/domain/` (F-MBE-6 a). `PostingService` e `ExerciseClosingService` (núcleo da `C1`) e mais 23
  módulos do centro importam o `ChartOfAccountsFixture.ts`; mover poria um caminho de `paises/` na lista fechada da
  `C1` e deixaria 26 arestas centro → `paises/` (os 25 da `accounting` e o DTO do `sectorKits`) para a `P1` que o #1428 traz nascendo em 0. A porta que tira a
  dependência é a do F-PBF1-7 (`BE-INCR-PAIS-NA-BORDA-F1-brief.md`), e o `PAIS-NA-BORDA` está `planned`. O BRIEF
  mandava a pasta "ficar no baseline da `M2`"; como a `M2` nasce em 0 e nunca entra no known-violations, o arquivo
  ficou isento por nome no `pathNot` (`M2_DECLARED_STEP = '^src/features/accounting/fixtures/ChartOfAccountsFixture\.ts$'`).
  Lacuna `L-20261127-122628-dabb`.
- **Um gate de contrato que o movimento acionou e o BRIEF não listava** ("Cabeçalho neste PR"): o teste
  `accounting/__tests__/atomicUntil.boundary.test.ts` calcula a população "todo `.ts` de `features/<x>/services` que
  chama `.postEntry(`" (Contrato §2.3, `[AC-2.3-2]`). O `AccountingSyncService` sempre chamou `postEntry`, mas morava
  em `sync/` e ficava fora da conta; em `services/` o teste reprovou por falta do cabeçalho. O serviço ganhou o
  cabeçalho `atomicUntil` no primeiro JSDoc do arquivo, como serviço de commit único (commit 2 — nenhum; reconcile —
  `runAccountingSyncReconcile()`), citando testes que já existiam. Nenhum comportamento muda. As pontes de
  `services/bridges/` não chamam `.postEntry(` (postam pelo sync ou pelo `ReceivableService`) e ficam fora do predicado.
- **Testes que apontam caminho por string** (o `tsc` não vê), todos ajustados no commit do movimento:
  `jobs/__tests__/purgeVendaLancada.test.ts` (`path.resolve(__dirname, '…/accounting/sync/bridges')`),
  `lib/__tests__/decimalMoney.pontos.test.ts` (lista de 7 caminhos), `__tests__/tsconfigTestCoverage.test.ts`
  (caminho do `auditCanonical.test.ts`), `accounting/__tests__/core-boundary.test.ts` (caminho de `paises/br`) e
  `accounting/domain/audit/__tests__/auditAllowlistCoverage.test.ts`, que monta a raiz da feature por
  `join(__dirname, '..', '..')` e passou a precisar de três níveis. Este último **não** passa no vazio: com a raiz
  errada ele reprova na guarda `expect(emitted.size).toBeGreaterThan(20)` (conferido: 1 falha em 2; restaurado, 2 de 2).
- **Caminhos em texto fora de `server/src`:** nenhum. Skills, `GENERATION_CONTRACTS.md`, `scripts/classe-risco.mjs` e o
  ledger de `docs/architecture/lint-layer-gate.md` não citam as pastas movidas (as skills citam `auditCanonical.ts`
  pelo nome); os três scripts de fixture citam `accounting/fixtures/`, que ficou. O `jobs/proveP2ZeroDiffCli.ts` não
  foi tocado (congelado, §11.7).

**Baseline antes/depois (server, `.dependency-cruiser-known-violations.json`)**

| Regra | Antes (ponta do §11.9) | Depois |
|---|---|---|
| `M1` | 278 | **250** (−25 `scope/`, −3 `sync/bridges/`) |
| `M1a` | 36 | 36 |
| `J1` | 15 | 15 |
| `X3` | 3 | 3 |
| `M2`, `M2b`, `M2c`, `I6`, `C1` | 0 | **0** (não entram no arquivo) |
| Total | 332 | **304** |

Diff do baseline: 28 entradas removidas, 0 acrescentadas (conferido por conjunto de `regra + from → to` a cada commit).
Módulos cruzados sem sonda: 2244 → 2250 (as seis portas novas).

**Prova de que `M2`, `I6` e `C1` mordem depois do renome** (saída literal de `npm run check:arch`, 27/11; 304
conhecidas ignoradas)

| Caso | Sonda | Saída | Exit |
|---|---|---|---|
| `M2c`: pasta antiga `sync/` recriada, órfã | `accounting/sync/__sondaM2.ts` | `error M2c-feature-code-in-layer-folder-orphan: src/features/accounting/sync/__sondaM2.ts` | 1 |
| `M2`: raiz da feature, importada por um service | `accounting/__sondaM2.ts` ← `accounting/services/__sondaImp.ts` | `error M2-feature-code-in-layer-folder: src/features/accounting/services/__sondaImp.ts → src/features/accounting/__sondaM2.ts` | 1 |
| `M2b`: pasta antiga `scope/` recriada, importando um model | `accounting/scope/__sondaM2b.ts` | `error M2b-feature-code-in-layer-folder-importing: src/features/accounting/scope/__sondaM2b.ts → src/features/accounting/models/AccountingScope.ts` | 1 |
| `M2c`: arquivo novo em `fixtures/` (a etapa declarada isenta só o `ChartOfAccountsFixture.ts`) | `accounting/fixtures/__sondaM2.ts` | `error M2c-feature-code-in-layer-folder-orphan: src/features/accounting/fixtures/__sondaM2.ts` | 1 |
| `M2c` em `[^/]+`: feature que nunca esteve na lista | `chat/__sondaM2.ts` | `error M2c-feature-code-in-layer-folder-orphan: src/features/chat/__sondaM2.ts` | 1 |
| `M2c` em `[^/]+`: feature que ainda não existe | `featureNova/__sondaM2.ts` | `error M2c-feature-code-in-layer-folder-orphan: src/features/featureNova/__sondaM2.ts` | 1 |
| contraprova `M2`: a mesma sonda em `domain/` | `accounting/domain/__sondaM2.ts` ← o mesmo service | `✔ no dependency violations found (2252 modules, 10363 dependencies cruised)` | 0 |
| contraprova `M2`: pasta de camada dentro de `paises/<cc>/` | `accounting/paises/br/domain/__sondaM2.ts` | `✔ no dependency violations found (2251 modules, 10362 dependencies cruised)` | 0 |
| `I6`: controller importa pelo caminho novo | `controllers/__sondaI6.ts` → `accounting/models/resolveAccountingScopeInternal` | `error I6-controller-not-internal-scope: src/controllers/__sondaI6.ts → src/features/accounting/models/resolveAccountingScopeInternal.ts` | 1 |
| `I6`: controller importa pela porta | `controllers/__sondaI6.ts` → `accounting/public/resolveAccountingScopeInternal` | `error I6-controller-not-internal-scope: src/controllers/__sondaI6.ts → src/features/accounting/public/resolveAccountingScopeInternal.ts` | 1 |
| contraprova `I6`: controller importa só o tipo | `controllers/__sondaI6.ts` → `accounting/models/AccountingScope` (`import type`) | `✔ no dependency violations found (2251 modules, 10363 dependencies cruised)` | 0 |
| `C1`: o plantio original do `ADR-ARCH-BOUNDARIES` §1.2 (seis imports, um por família), com o caminho novo de `paises/br` | `PostingService → ITaxAssessmentRepository`, `PeriodService → paises/br/adapters/EcdChartStructureRule`, `AuditService → lib/ofx`, `ReconciliationService → lib/cnab`, `ExerciseClosingService → LalurService`, `IPostingRepository → models/taxAssessmentProvisao` | seis linhas `error C1-ledger-core-not-fiscal: <from> → <to>`, uma por import | 6 |
| `C1`: núcleo importa o que o renome moveu e não está na lista | `PostingService → adapters/dfe/selectDfeEmissor`, `PeriodService → ports/DfeEmissorPort`, `AuditService → services/bridges/saleItems`, `ReconciliationService → models/resolveAccountingScopeInternal` | quatro linhas `error C1-ledger-core-not-fiscal: <from> → <to>` | 4 |
| contraprova `C1`: núcleo importa os dois caminhos novos da lista | `ReconciliationService → models/AccountingScope`, `PeriodService → domain/audit/auditFreeTextMask` | `✔ no dependency violations found (2250 modules, 10363 dependencies cruised)` | 0 |

Saída literal dos dois casos de `C1` que falham:

```
  error C1-ledger-core-not-fiscal: src/features/accounting/services/ReconciliationService.ts → src/lib/cnab.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/services/PostingService.ts → src/features/accounting/repositories/ITaxAssessmentRepository.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/services/PeriodService.ts → src/features/accounting/paises/br/adapters/EcdChartStructureRule.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/services/ExerciseClosingService.ts → src/features/accounting/services/LalurService.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/services/AuditService.ts → src/lib/ofx.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/repositories/IPostingRepository.ts → src/features/accounting/models/taxAssessmentProvisao.ts
‼ 304 known violations ignored. Run with --no-ignore-known to see them.
exit 6

  error C1-ledger-core-not-fiscal: src/features/accounting/services/ReconciliationService.ts → src/features/accounting/models/resolveAccountingScopeInternal.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/services/PostingService.ts → src/features/accounting/adapters/dfe/selectDfeEmissor.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/services/PeriodService.ts → src/features/accounting/ports/DfeEmissorPort.ts
  error C1-ledger-core-not-fiscal: src/features/accounting/services/AuditService.ts → src/features/accounting/services/bridges/saleItems.ts
‼ 304 known violations ignored. Run with --no-ignore-known to see them.
exit 4
```

Sondas e pastas criadas removidas depois de cada caso; nos casos da `C1` as linhas plantadas em arquivo existente
saíram por `git checkout --`. `git status` sem sobra em `server/` depois de cada um dos 14 casos.

**Declarado**

- **Sem mudança de comportamento:** o renome é de caminho. O único conteúdo novo são seis arquivos de porta que
  reexportam por nome, a constante `M2_DECLARED_STEP`, os caminhos da `I6` e da `C1` e o cabeçalho `atomicUntil` do
  `AccountingSyncService` (comentário).
- **Entre o commit do movimento de `sync/` e o do cabeçalho, o `atomicUntil.boundary.test.ts` fica vermelho.** O
  jest com escopo só rodou no fim; o cabeçalho entrou em commit próprio, depois da resposta do dono.
- **A lista da `C1` estreitou em um ponto** (`scope/` inteira → `models/AccountingScope.ts`). Não foi pergunta ao dono:
  ele pode reverter no lote.
- **A etapa declarada deixa um arquivo de produção fora de pasta de camada.** Sai com a porta do F-PBF1-7. O resíduo
  `fixtures/ChartOfAccountsFixture.ts` da `LEDGER_CORE_ALLOWED` (`ADR-ARCH-BOUNDARIES` §1.2) é o mesmo arquivo.
- **Encontro com o `PAIS-NA-BORDA`** ("Caixa e sigo", lacuna `L-20261127-122629-0d42`): o #1428 cria
  `accounting/paises/br/legalParameters/*.ts`, pasta fora da `LAYER_DIR`, que a `M2` em `[^/]+` reprova quando as duas
  integrações se encontrarem; a `LEGADO_BR` da `P1` dele cita `accounting/dfe/`, que virou `accounting/adapters/dfe/`
  (e `ports/`). Quem chegar depois ajusta.
  **Emenda 2026-12-15:** dono, "Virar camada oficial": `paises/<cc>/legalParameters/` é pasta de camada na `LAYER_DIR` (PR-F3-P,
  `ADR-ARCH-BOUNDARIES` §1.4).
- **`services/bridges/` importa `lib/factory.ts`** (as pontes chamam `getFactory()`). Nenhuma regra barra service →
  factory; a `D2` barraria em `domain/`, e por isso as pontes não foram para lá.
- **Janela (BRIEF §3.4):** a `main` não andou desde a base da pilha (`40b6ab8f4`), então não houve o que absorver.
  Abertos nas pastas movidas em 27/11: #1146, #1412, #1409, #1427, #1438, #1425 e #1428; rebaseiam depois do
  fechamento da integração.
- **Integração não rodou aqui:** os testes `*.integration.test.ts` das pastas movidas
  (`services/bridges/__tests__/SaleReversalBridge.integration.test.ts`, os dois `rename*Guard.integration.test.ts`) valem
  pelo CI.
- **Ambiente da prova:** Windows, com o `node_modules` pela junção do depósito. O resultado do CI (Linux) é o que vale.
