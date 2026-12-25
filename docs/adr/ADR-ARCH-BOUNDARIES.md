# ADR-ARCH-BOUNDARIES — Fronteiras de camada mecanizadas (dependency-cruiser) + código morto e duplicação em modo relatório

- **Data:** 2026-10-13
- **Status:** **Accepted 2026-10-13 (dono, chat)** — fronteiras aprovadas no checkpoint da Fase 1; exceção à regra ⛔ do `CLAUDE.md` raiz ratificada no mesmo checkpoint (§4).
- **Classe:** DECISÃO ARQUITETURAL (gate estático de produtividade)
- **Depende de:** `.claude/skills/_ARCHITECTURE-CONTRACT.md` §2 (cadeia de camadas), §2.1 (`AC-2.1-B1`), §3 (frontend); `PRE-ADR-FE-CONTRACT-TYPES.md` (FE não importa backend).
- **Complementa, não substitui:** o layer-gate do ESLint (`server/eslint.config.mjs` R1/R1b, `my-app/eslint.gate.config.mjs`) + `scripts/debt-ledger-check.mjs`. O ESLint continua dono da trilha de supressão (debt-ledger); o dependency-cruiser cobre o grafo inteiro (todas as camadas, ciclos, fronteira entre features).

## TLDR (2 linhas)

As regras de camada do contrato viraram 12 regras (server, com a C1 de 24/11) + 7 (my-app) no dependency-cruiser; `check:arch` **bloqueia** o CI, mas só para violação **nova** — as 35 (server) e 18 (my-app) existentes estão congeladas no baseline. `check:dead` (knip) e `check:dup` (jscpd) só reportam.

## 1. Fronteiras aprovadas — server (`server/.dependency-cruiser.cjs`)

```
Route → Controller → Service → Repository → Prisma (lib/prisma.ts)
                        ↘ Policy          models/ dtos/ = folhas
lib/factory.ts = composition root (única peça de lib/ que conhece features)
```

| ID | Regra | Baseline 13/10 |
|---|---|---|
| L1 | `routes/` não importa service/repository/`lib/prisma` | 0 |
| L2 | controller não importa repository nem `lib/prisma` | 3 (interface `IAccountingBindingRepository`) |
| L3 | service não importa controller/route/Express/`lib/prisma` | 3 (= as 3 supressões do ESLint: 1 SANCTIONED `DynamicTableService`, 2 DEBT) |
| L4 | repository não importa service/controller/route/policy | 4 |
| L5 | policy não importa repository/service/`lib/prisma` (nem interface). Emenda 2026-11-24 (§8): nem arquivo executável de `features/<x>/public/` (o `*.types.ts` passa; o que ele pode importar é a `M4`) | 5 (todas type-only) |
| L6 | `models/`, `dtos/` não importam camada executável. Emenda 2026-11-24 (§8): nem arquivo executável de `features/<x>/public/` (o `*.types.ts` passa) | 4 |
| B1 | motor `features/dynamicTables/**` não importa `accounting`, `accountingBinding`, `legalParameters`, `fx`, `sectorKits` (`AC-2.1-B1`) | **0** |
| B7 | motor `features/dynamicTables/**` não importa `features/(chat\|analytics\|integration)/services/` — "o motor nunca chama o consumidor" (Contrato §2.1). Emenda 2026-10-20, BE-INCR-DT-NO-CONSUMER-CALLS (dono, chat, 19/10: opção (b), F5 → β). Baseline antes/depois: 2 → **0** (as duas arestas `DynamicTableService → KnowledgeGraphService/KpiCacheService` removidas no mesmo PR; nunca entraram no arquivo de known violations). Prova de que morde: import plantado em `DynamicTableService.ts` → `B7` exit 1 | **0** |
| C1 | núcleo do razão (`PostingService`, `PeriodService`, `AuditService`, `ExerciseClosingService`, `ReconciliationService` e os repositórios do razão) só importa uma **lista fechada** (§1.2): fiscal e localização (`paises/**`, `TaxAssessment*`, `ILalurRepository`, `lib/ofx\|cnab\|sped\|ecf…`) entram por porta de `ports/LedgerPorts.ts`. Emendas 2026-11-24 (§1.2) e 2026-12-24 (§1.5: a trilha de auditoria mora em `platform/`) | **0** (5 → 0 no PR) |
| P1 | o centro (`features/<d>/` fora de `paises/`) não importa `features/*/paises/**`, salvo o escopo nomeado `LEGADO_BR` (ADR-PAIS-NA-BORDA §3.1). Emenda 2026-12-12 (§1.3) | **0** (em 12/12) |
| P2 | `features/*/paises/<cc>/` não importa `features/*/paises/<outro>/`. Emenda 2026-12-12 (§1.3) | **0** (em 12/12) |
| LP1 | a plataforma `features/legalParameters/**` (fora de teste) não importa outra feature; salvo a porta `platform/public/`, sem resíduo desde 24/12 (PR-F2-3). Emendas 2026-11-26 (§1.4) e 2026-12-24 (§1.5) | **0** (em 26/11) |
| PL1 | a pasta comum `features/platform/`, fora de `paises/`, não importa outra feature; `platform/paises/<cc>/` só por porta `public/` (`PL1b`). Emenda 2026-12-23 (§1.5) | **0** (em 23/12) |
| F1 | libs fiscais puras (`lib/{sped,ecf,ecfReal,nfe*,nfse*,mit,cnab,ofx,cnpj,cpf,referentialCatalog}.ts`) só leem `features/*/models/` e `features/*/paises/<cc>/models/` (G1, §1.3) — nada de service/repository/Prisma/HTTP | 0 |
| X1 | `lib/` (exceto `factory.ts`) não importa lógica de feature (models permitidos, inclusive `paises/<cc>/models/`, §1.3) | 0 |
| X2 | produção não importa teste | 0 |
| X3 | sem ciclo de import (ciclo que passa por `lib/factory.ts` é isento) | 16 |
| D1 | núcleo do DP `features/dp/**` não importa submódulo opcional `features/dp<Nome>/**` (F-DP-10). Emenda 2026-11-03 (§1.1) | **0** (em 03/11) |
| I6 | `src/controllers/` não importa `features/platform/models/resolveAccountingScopeInternal.ts` nem a porta `features/platform/public/resolveAccountingScopeInternal.ts` (até 24/12/2026 a função morava na `accounting`; §1.5 e §8.6) — controller resolve o escopo pelo `AccountingScopeResolver` (F-I6-7; dono, 2026-10-15, [`D-2026-10-15-I6-FORKS`](../plano/decisoes/D-2026-10-15-I6-FORKS.md)) — **exceção nomeada:** `controllers/crmController.ts`, cujo único uso é o hook Won `maybeSyncOpportunityWon` (unitId da oportunidade já gravada → chamador interno, F-I6-1 d; L-I6-3, dono, questionário, 2026-10-16: *"Exceção nomeada"*) | 42 em 16/10 (os controllers ainda não migrados; encolhe nos PR-2…PR-5 do I6 até 0) |
| M1a | feature não importa `repositories/` de outra feature, nem a interface, nem por `import type`. Emenda 2026-11-24 (§8) | 36 (em 24/11) |
| M1 | feature só importa outra por `features/<x>/public/` ou, desde 23/12, `features/<x>/paises/<cc>/public/` (§1.5). Controller, route, job e `lib/factory.ts` ficam fora do `from`. Emenda 2026-11-24 (§8) | 385 (em 25/11; 378 em 24/11 — §8); 366 após emenda §8.1 (#1384); 329 depois da §8.2 |
| M3 | `features/<x>/public/` não importa nem reexporta `repositories/` (F-MBE-3 a). Emenda 2026-11-24 (§8) | **0** |
| D2 | `domain/` é pura: não importa repository, service, controller, route, `lib/prisma` nem Express (F-MBE-4 a). Emenda 2026-11-24 (§8). Desde 25/11 (§8.3), nem `lib/factory.ts` | **0** |
| J1 | `src/jobs/` não importa repository nem `lib/prisma`; fora da regra: `jobs/repositories/` e as CLIs `migratePlano4NiveisCli`, `rekeyLegacyUnitCli`, `seedAccountingFixtureCli`. Emenda 2026-11-24 (§8) | 16 (em 24/11) |
| M4 | `features/<x>/public/<nome>.types.ts` só importa `models/` e `dtos/` da própria feature: carrega tipo, enum e constante, nada executável (dono, questionário, 24/11: "Tudo em user.types.ts"). Emenda 2026-11-24 (§8.1) | **0** |
| M2 | peça de feature mora em pasta de camada (`services`, `repositories`, `policies`, `models`, `dtos`, `controllers`, `domain`, `ports`, `adapters`, `public` e, desde 15/12, `paises/<cc>/legalParameters`, §1.4); sem exceção para `index.ts`; `dynamicTables/rules/` isenta por nome. Entrou por feature (F-MBE-2 c): `dynamicTables` desde 24/11 (§8.2), `analytics` e `sectorKits` desde 25/11 (§8.4), `interview`, `crm`, `fx` e `accountingBinding` desde 25/11 (§8.5); com a `accounting`, desde 27/11 (§8.6), **vale para toda feature** (`[^/]+`), com um arquivo em etapa declarada, isento por nome: `accounting/fixtures/ChartOfAccountsFixture.ts`. Desde 25/11 (§8.3) são três regras com o mesmo alvo — `M2` (arquivo importado, teste inclusive), `M2b` (arquivo que importa algo) e `M2c` (órfão) — e todo `.ts` de produção fora de pasta de camada reprova, com ou sem importador | **0** |

**Imports `type`-only contam.** Interface de repository dentro de policy é exatamente o sinal de policy impura que L5 quer ver.

### 1.1 Emenda 2026-11-03 — D1 (F-DP-10)

- **Decisão:** F-DP-10 → (a), dono, questionário, 02/11/2026: *"Cria a trava"*
  ([`D-2026-11-02-DP-PRE-ADR`](../plano/decisoes/D-2026-11-02-DP-PRE-ADR.md)). Executada pelo item 6 do
  [`BE-INCR-DP-F0-F1`](../accounting/BE-INCR-DP-F0-F1-brief.md), no primeiro PR de código do nó PES-4.
- **Regra:** `D1-dp-core-not-optional`, severidade de erro: `from ^src/features/dp/` (fora testes) →
  `to ^src/features/dp[A-Z][A-Za-z0-9]*/`. O núcleo do DP nunca importa um submódulo opcional; o opcional entra por porta
  com adaptador nulo, e só o `lib/factory.ts` (composition root, X1) importa `features/dp<Nome>/`.
- **Cobertura:** a exceção de 13/10 (§4), como a `B7`: gate estático que lê o código; não é bancada, rodada nem revisor.
- **Baseline antes/depois:** 28 violações conhecidas antes e 28 depois (o `.dependency-cruiser-known-violations.json` não
  mudou); a `D1` nasce com 0 e não entra no arquivo.
- **Prova de que morde (condição que falha, 03/11):** plantados `src/features/dpSondaD1/x.ts` e
  `src/features/dp/__sondaD1.ts`, este importando aquele ⇒ `npm run check:arch` exit 1 com
  `error D1-dp-core-not-optional: src/features/dp/__sondaD1.ts → src/features/dpSondaD1/x.ts`. Sem o plantio: exit 0
  ("no dependency violations found", 28 conhecidas ignoradas). Plantio removido.
- **Ponto cego declarado:** a regra olha `features/dp/`. Controller e rota do núcleo (`src/controllers/dp*.ts`,
  `src/routes/dp.ts`) ficam fora e falam só com o `getFactory()`; se um deles passar a chamar serviço de opcional, nenhuma
  regra pega. A regra entre opcionais (opcional só importa outro opcional declarado em `dependsOn`) também não existe.

### 1.2 Emenda 2026-11-24 — C1, núcleo do razão fechado para fiscal/localização (Onda 1.2)

- **Decisão:** plano de correção de 24/11/2026 (dono, chat, via sessão-mãe; item 1.2 da auditoria fiscal/contábil read-only do mesmo dia) +
  F-PB-1 a ([`ADR-PAIS-NA-BORDA`](ADR-PAIS-NA-BORDA.md), 24/11): o centro é o conceito; o país mora na borda (`features/<domínio>/paises/br/**`).
  O `ADR-MODULE-BOUNDARIES` (Accepted em 24/11; "executa" do BRIEF inteiro dado pelo dono no mesmo dia, PR-0 a PR-1b já na main pelo #1375) trata de fronteira **entre** features; a C1 é o anel **dentro** de `features/accounting`, sem sobreposição de regra: nenhuma regra dele (M1/M1a…) está ligada no `.dependency-cruiser.cjs` e esta emenda não liga nenhuma.
- **Regra:** `C1-ledger-core-not-fiscal` (erro). `from` = `services/{PostingService,PeriodService,AuditService,ExerciseClosingService,ReconciliationService}`
  e `repositories/I?{JournalEntry,Posting,Account,AccountingPeriod,Audit,Reconciliation,SourceProvenance}Repository` de `features/accounting`.
  `to` = **tudo em `src/` fora da lista fechada** `LEDGER_CORE_ALLOWED`: `audit/`, `dtos/{Posting,Reconciliation}Dto`, `models/{AccountantAssignment.model,Reconciliation.model,closing,dates,ledgerStatus,money}`,
  `policies/IAccountingPolicy`, `ports/LedgerPorts`, os repositórios do razão (+ `AccountantAssignment`, `Counterparty`, `Dimension`), `scope/`,
  `services/{AuditService,PostingService,dimensionTagging}`, `fixtures/ChartOfAccountsFixture` (resíduo, abaixo) e `lib/{errors,logger,prisma,spreadsheet}`.
  Allowlist (e não denylist por prefixo) porque o levantamento das arestas de saída do conjunto deu uma lista curta e porque denylist por nome de arquivo
  não pega o fiscal que ainda vai ser escrito. **Import `type` conta.** Precisar de algo novo no núcleo = emenda datada aqui com a porta, não item na lista.
  Emenda de manutenção (24/11, ao atualizar o #1356 sobre a main com o PR-1a do MODULE-BOUNDARIES, #1375): `ActiveAccountant` (contador responsável por escopo, GOV-CONTADOR — núcleo, não fiscal) passou de `policies/IAccountingPolicy` para `models/AccountantAssignment.model`, e o `PeriodService` o importa de lá; a lista ganhou esse modelo (a regra é allowlist: caminho movido e não listado vira erro). O `core-boundary.test.ts` ganhou a trava "todo import relativo do núcleo do razão cai na lista fechada", que acusa essa deriva no jest.
- **Portas** (`features/accounting/ports/LedgerPorts.ts`; todas **argumento obrigatório** do construtor — porta opcional esquecida na factory compila e
  desliga a regra em silêncio): `ChartStructureRule` (BR: Manual da ECD, nível ≥ 4 + conta superior — `paises/br/EcdChartStructureRule`),
  `AccountDeletionGuard` (BR: ajuste vivo do e-Lalur — `LalurAccountDeletionGuard`), `ClosingGuard` (BR: provisão de IRPJ/CSLL/PIS/Cofins pendente —
  `TaxProvisionClosingGuard`), `StatementParser` (OFX/CNAB — `StatementParserBr`). Adaptadores montados só em `lib/factory.ts`.
  `provisaoPendente`/`valorProvisao`/`consumoPisCofins` (puras) foram para `models/taxAssessmentProvisao.ts`; `TaxAssessmentService` as reexporta.
  `StatementFormat` mora em `models/Reconciliation.model.ts`; `lib/ofx` o reexporta.
- **Baseline antes/depois:** **5 → 0** violações da C1 (medidas com a regra final sobre o código do `origin/main` em cópia fora do repo:
  `ReconciliationService → lib/ofx`, `→ lib/cnab`; `PostingService → ILalurRepository`; `ExerciseClosingService → TaxAssessmentService`, `→ ITaxAssessmentRepository`;
  as 4 conhecidas do levantamento + o repositório de apuração, que só o grafo mostrou). O `.dependency-cruiser-known-violations.json` **não mudou**
  (medido pelo autor na base antiga: 24 ativas ignoradas, 27 obsoletas, antes e depois; após o #1375 o baseline da main é 11 ativas / 11 obsoletas, e o PR não o altera); a C1 nasce com 0 e não entra no arquivo.
- **Prova de que morde (condição que falha, 24/11):** seis `import` plantados de uma vez, um por família de alvo — `PostingService → ITaxAssessmentRepository` (`import type`),
  `PeriodService → paises/br/EcdChartStructureRule` (`import type`), `AuditService → lib/ofx`, `ReconciliationService → lib/cnab`, `ExerciseClosingService → LalurService`
  (`import type`), `IPostingRepository → models/taxAssessmentProvisao` (`import type`) ⇒ `npm run check:arch` **exit 6**, `x 6 dependency violations`, cada uma como
  `error C1-ledger-core-not-fiscal: <from> → <to>`; o `core-boundary.test.ts` (detector independente, lista de famílias) acusou os mesmos 6. Plantios removidos:
  `check:arch` exit 0 ("no dependency violations found", 24 conhecidas ignoradas na base de então; hoje, na main pós-#1375, são 11 ativas / 11 obsoletas).
- **Teste de direção:** `features/accounting/__tests__/core-boundary.test.ts` manteve a asserção de módulos de **origem** (item 42 do KIT-SETOR) e ganhou a de
  **direção**: cada arquivo do núcleo do razão existe (renomear fica vermelho, não vácuo), o detector tem autoteste (inclusive `import type` plantado em memória), a regra
  C1 existe no `.cjs` com severidade erro e seu `from` casa todos os arquivos, e a lista de permitidos nunca contém fiscal/`paises/`.
- **Pontos cegos declarados:**
  1. **Resíduo no núcleo:** `fixtures/ChartOfAccountsFixture` (`CANONICAL_ACCOUNTS`, `RETAINED_EARNINGS_CODE`, `isCodigoDoPlanoPadrao`) continua importado pelo `PostingService` e pelo
     `ExerciseClosingService`: é o plano de contas padrão **do Brasil**, ainda dentro do centro. As regras da ECD saíram dele (para `paises/br/EcdChartStructureRule`); o plano em si vai
     para `paises/br/` em fatia própria (lacuna na caixa). Enquanto isso está na lista de permitidos, nomeado.
  2. A regra olha **só os arquivos listados**. Outros serviços do razão (`EntryApprovalService`, `AccountingReportService`, `AccountingSyncService`…) e o resto de `features/accounting` ficam fora;
     estender o `from` é emenda.
  3. A regra lê **import**, não texto: comentários e nomes de domínio brasileiros (NF-e na proveniência, "ECD/I350" no cabeçalho do encerramento) permanecem no núcleo, e a lógica que passou
     para a porta só é protegida contra regressão pelos testes (`ledgerPortsBr.test.ts`, `PostingService.test.ts`, as integrações), não pelo depcruise.

### 1.3 Emenda 2026-12-12 — P1/P2, país na borda (ADR-PAIS-NA-BORDA §3)

- **Decisão:** [`ADR-PAIS-NA-BORDA`](ADR-PAIS-NA-BORDA.md) R3 (F-PB-1 a, F-PBA-5 a; ratificados em 24/11,
  [`D-2026-11-24-ADR-PAIS-NA-BORDA-FORKS`](../plano/decisoes/D-2026-11-24-ADR-PAIS-NA-BORDA-FORKS.md)). Executada pelo item 0 do PR-0 do
  [`BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO`](../accounting/BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO-brief.md) (o 1º PR de código entre os
  BRIEFs emendados, F-MU-13; `executa` de 21/11, "Vale também"). Cobertura: a exceção de 13/10 (§4), como a `B7` e a `D1`.
- **Regras** (erro; import `type` conta; nascem em 0 e nunca entram no known-violations):
  - `P1-center-not-country`: `from ^src/features/[^/]+/(?!paises/)` (fora testes e fora `LEGADO_BR`) → `to ^src/features/[^/]+/paises/`. Precisa do
    país? Porta em `features/<d>/ports/` com adaptador em `paises/<cc>/`, ligados no `lib/factory.ts`.
  - `P2-country-not-other-country`: `from ^src/features/[^/]+/paises/(<cc>)/` → `to ^src/features/[^/]+/paises/` fora de `paises/<cc>/` (o mesmo país em
    outro domínio pode).
  - `LEGADO_BR` (ADR §3.1, a tabela inteira menos o `formatoLinha`, que só entra no ramo (b) do F-PBA-7): em `features/accounting/`, os serviços
    `SimplesApuracao`, `TaxSimulation`, `TaxAssessment`, `PisCofinsAssessment`, `IbsCbsAssessment`, `TaxAssessmentPeriodos`, `CompanyFiscalProfile`,
    `FiscalDocumentEmission`, `FiscalDocumentLifecycle`, `FiscalProfile`, o `models/issCompetencia.ts` e a pasta `adapters/dfe/` (era `dfe/` até a main mover para `adapters/`; as portas e `domain/splitCents` ficam fora, são centro). Conferido em 12/12 contra os write-sets
    dos BRIEFs emendados: nenhum deles importa `paises/` hoje; cada entrada sai na fatia F5/F6 do ADR §5 que a mover.
- **Ajustes de gate que a pasta exige (ADR §3, G1–G5):** **G1** `FEATURE_LOGIC` = `^src/features/[^/]+/(?!models/|paises/[^/]+/models/).+` (o modelo do país é
  folha, como `models/`); **G2** `dtoShapeSnapshot.test.ts` também coleta `features/<d>/paises/<cc>/dtos/`, no JSON do domínio com a chave `paises/<cc>/<arquivo>`, e o
  `.gen.ts` vai para `my-app/types/contracts/<d>/paises/<cc>/`; **G3** `atomicUntil.boundary.test.ts` também varre `features/<x>/paises/<cc>/services/`; **G4**
  `scripts/classe-risco.mjs` já classifica `accounting/paises/**` (fiscal) e `dp/paises/**` (folha): sem mudança; **G5** `testMatch` do jest (`**/__tests__/**`),
  `eslint.config.mjs` (`src/**/services/**`) e `scripts/paralelo.mjs` (sem regra por caminho de feature) já alcançam `features/*/paises/*/**`: sem mudança.
- **Baseline antes/depois:** **11 → 11** ativas ignoradas (só `X3`), 11 obsoletas, medidas em 12/12 com a config da `main` e com a nova sobre o mesmo código
  (o ADR §3 previa 27 → 27 em 24/11; o #1375 encolheu o arquivo depois). O G1 não mudou nenhuma contagem.
- **Prova de que morde (12/12; saídas no corpo do PR):** (1) `paises/br/__sondaP1.ts` importado por `services/__sondaP1.ts` ⇒ exit 1,
  `error P1-center-not-country`; (2) `paises/zz/__sondaP2.ts` importado por `paises/br/__sondaP2.ts` ⇒ exit 1, `error P2-country-not-other-country`;
  (3) `lib/sped.ts` importando `paises/br/models/__sondaG1.ts` ⇒ exit 0 com a regra nova e exit 2 (`X1` e `F1`) com o `FEATURE_LOGIC` da `main`; (4) um DTO de sonda em
  `accounting/paises/br/dtos/` reprova o snapshot ("ARQUIVO NOVO SEM SNAPSHOT") e, com `UPDATE_DTO_SNAPSHOT=1`, entra no JSON como `paises/br/SondaG2Dto.ts` e gera
  `contracts/accounting/paises/br/SondaG2Dto.gen.ts`; (5) um serviço de sonda em `accounting/paises/br/services/` chamando `.postEntry(` sem cabeçalho reprova o G3; sem
  plantio, `check:arch` exit 0. Plantios removidos.
- **Pontos cegos declarados:** a regra lê import, não texto (nome brasileiro no centro, como `Componentes` ou `LinhaLegal`, não é pego); código do país fora de `features/`
  (`src/lib/{sped,ecf,nfe…}`) não é borda nem centro para a P1 e segue pelas regras F1/X1; `LEGADO_BR` é exceção por caminho, e o que um arquivo dele importa de `paises/`
  não é limitado.

### 1.4 Emenda 2026-11-26 — a plataforma de parâmetros legais não conhece domínio (fatia F3 do ADR-PAIS-NA-BORDA)

- **Decisão:** F-F3-3 (a), dono, 26/11 ([`D-2026-11-26-PAIS-NA-BORDA-F3-FORKS`](../plano/decisoes/D-2026-11-26-PAIS-NA-BORDA-F3-FORKS.md)):
  *"(a) LP1 + L6 no check:arch"*. Cobertura: exceção de 13/10 (§4), gate estático.
- **L6 estendida (PR-F3-0, item 12):** o `from` passa a casar também `/paises/[^/]+/legalParameters/`. O registro de formato que cada domínio e país
  declara é folha como `models/`: regra pura, sem repositório, serviço, controller, rota nem Prisma. Sem isso a pasta nova (que não é subpasta de camada)
  poderia ler dado sem reprovar. Baseline 11 → 11. **Prova por plantio (26/11):** `accounting/paises/br/legalParameters/__sonda.ts` com
  `import type { IAccountRepository }` ⇒ `error L6-model-dto-are-leaves: …/__sonda.ts → …/repositories/IAccountRepository.ts`, `x 1 dependency violations`;
  sem o plantio, "no dependency violations found".
- **LP1 nova (PR-F3-1, item 14):** `LP1-legal-params-platform-not-domain`, de `^src/features/legalParameters/` (fora de teste) para
  `^src/features/(?!legalParameters/)`. É o `comoProvar` da lacuna `0d37`: desde o item 11 (o `formatoLinha.ts` saiu) e o item 13 (o enum de nomes saiu),
  a plataforma só lê o formato e o nome das tabelas pelo registro que o `lib/factory.ts` compõe. **Resíduo nomeado, só encolhe:** o `to.pathNot` libera
  `^src/features/accounting/(models/dates|services/AuditService|scope/AccountingScope)\.ts$`, as 3 arestas da fatia F2 (lacuna `b556`:
  `LegalParameterDto.ts → dates`, `LegalParameterService.ts → AuditService` e `→ AccountingScope`). A F2 esvazia o `pathNot`; entrada nova = emenda datada
  deste ADR. Nasce em 0 e nunca entra no known-violations; baseline 11 → 11.
- **Ponto cego declarado da LP1:** o `pathNot` é por arquivo de destino, não por aresta. Qualquer arquivo da plataforma pode importar esses 3 arquivos sem
  reprovar, não só os dois que os importam hoje. O dependency-cruiser não exprime exceção por par (origem, destino) numa regra só; a revisão de PR cobre
  a 4ª aresta até a F2 fechar o `pathNot`.
- **Prova por plantio da LP1 (26/11):** `legalParameters/models/__sonda.ts` com `import { CATEGORIAS_NUCLEO } from '../../dp/models/vinculo'` ⇒
  `error LP1-legal-params-platform-not-domain: src/features/legalParameters/models/__sonda.ts → src/features/dp/models/vinculo.ts`,
  `x 1 dependency violations`, exit 1. Sem o plantio: "no dependency violations found", exit 0. A mesma sonda importando `accounting/models/dates`
  sai com exit 0 (o ponto cego acima, medido).
- **Emenda 2026-12-15 (pouso da F3 na `main`, PR-F3-P, R2.6):** o `MODULE-BOUNDARIES` (#1569) moveu o `AccountingScope` para
  `accounting/public/accountingScope.types.ts`. O `pathNot` da LP1 é hoje
  `^src/features/accounting/(models/dates|services/AuditService|public/accountingScope\.types)\.ts$`: as mesmas 3 arestas, com o caminho novo.
- **Emenda 2026-12-15 (`M2`, fork `L-20261127-122629-0d42`, dono: "Virar camada oficial"):** `paises/<cc>/legalParameters/` entra na `LAYER_DIR`. O nome
  vale só dentro de `paises/<cc>/`: solto, casaria a raiz `features/legalParameters/` e tiraria a feature inteira da `M2`.

### 1.5 Emenda 2026-12-23 — a pasta comum `features/platform/` (`PL1`) e a porta de país na `M1` (fatia F2 do ADR-PAIS-NA-BORDA)

- **Decisão:** F-PBF2-1 (a), dono, 23/12/2026: *"Ratificar os 14"*. Código: *"Executa as seis"*, mesmo dia. BRIEF
  `docs/accounting/BE-INCR-PAIS-NA-BORDA-F2-brief.md`, itens 3, 4 e 6 (PR-F2-1). Cobertura: exceção de 13/10 (§4), gate estático.
- **`PL1-platform-not-domain`:** de `^src/features/platform/(?!paises/)` (fora de teste) para `^src/features/(?!platform/)`. A pasta
  comum é o que todo módulo usa; o que ela precisar de um domínio entra por porta em `platform/ports/`, ligada no `lib/factory.ts`.
- **`PL1b-platform-country-public-only`:** `platform/paises/<cc>/` só alcança outra feature pela porta `public/` dela (a F7 põe ali o
  registro de tabelas legais). As duas nascem em 0 e nunca entram no known-violations.
- **`M1`:** passa a aceitar `features/<x>/paises/<cc>/public/` como porta (F4, F7 e F8 precisam). A `P1` continua por cima: o centro não
  alcança `paises/`, com porta ou sem. A porta de país tem as mesmas cercas de `public/`: `M3` (não importa repositório), `M4`
  (`*.types.ts` só de `models/` e `dtos/`, inclusive os de `paises/`) e a porta executável que a `L5`/`L6` barram.
- **`L6` libera por nome as portas puras (`PORTA_PURA`)**, dono, 23/12/2026: *"Sim, libera"* (chat) e *"Libera por critério"*
  (questionário). Lacuna `L-20261223-205332-ab84`.
  - Critério: a porta só reexporta `models/` da própria feature (ou de `paises/<cc>/models/`), que a própria `L6` já impede de alcançar
    serviço, repositório ou Prisma. Entra pelo nome, no PR que a cria, sem nova pergunta. Porta de serviço, como a auditoria, não entra.
  - `platformBoundary.test.ts` acha pela regra toda porta liberada e reprova a que reexportar outra coisa.
  - Nasce com `platform/public/dates.ts` e `money.ts`, que 59 arquivos de `models/` e `dtos/` usam. Escopo ficou de fora: nenhum model ou
    dto o usa por valor (medido em 23/12). A `L5` não muda.
- **Baseline:** 268 antes e 268 depois; o `.dependency-cruiser-known-violations.json` não mudou.
- **Prova por plantio (23/12):** `platform/models/__sonda.ts` e `platform/paises/br/domain/__sondaBorda.ts` importando
  `accounting/models/AccountingScope`, e `accounting/services/__sondaP1.ts` importando uma porta `dp/paises/br/public/` ⇒
  `npm run check:arch` com `PL1-platform-not-domain`, `PL1b-platform-country-public-only`, `P1-center-not-country` e `M1` (2x, nas
  sondas de `platform/`), `x 5 dependency violations`. Sem o plantio: "no dependency violations found". Para a porta:
  `accounting/paises/br/services/__sondaM1.ts` importando `dp/paises/br/public/` passa; com a config anterior ao item 4, reprova por
  `M1-cross-feature-via-public`. Plantios removidos.
- **Prova da `PORTA_PURA`:** com a troca do PR-F2-5 plantada nos 130 importadores (59 em `models/` e `dtos/`), `check:arch` sai com 0 erro
  `L6`, contra os 68 que a revisão do #1828 contou na regra antiga. Sobram 18 erros de outras regras (`X1`, `F1`, `C1`, `LP1`, `M4`), tratados no item 16 do BRIEF. Desfeito.

- **Emenda 2026-12-24 — o escopo entra na pasta comum (PR-F2-2, itens 7 a 9).** `AccountingScope`, `accountingScopeWhere` e
  `resolveAccountingScopeInternal` moram em `platform/models/`; `accounting/models/{AccountingScope,resolveAccountingScopeInternal}.ts` são ponte.
  - **`I6`:** passa a citar também `platform/{models,public}/resolveAccountingScopeInternal.ts`. Sem isso a regra não falharia: só deixaria de
    proteger. Prova: `controllers/__sondaI6.ts` importando a porta da `platform` saía sem erro `I6` com a regra anterior; com a nova,
    `error I6-controller-not-internal-scope` pela porta e por `models/`, `x 2 dependency violations`. Plantio removido.
  - **`PORTA_PURA` (`L6`):** entram `platform/public/{accountingScope,resolveAccountingScopeInternal}.ts`, pelo critério de 23/12 (só reexportam
    `models/`). O fato que as deixou de fora mudou: as duas pontes são models e as reexportam por valor. Sem as pontes, saem da lista.
  - **`LP1`:** o `pathNot` passa a `^src/features/(platform/public/|accounting/services/AuditService\.ts$)`. Saem `dates` e
    `accountingScope.types`; entra a porta da pasta comum, de onde `legalParameters` lê as duas. O `AuditService` sai no PR-F2-3.
  - **Baseline:** 268 → 267. Sai `LegalParameterDto.ts → accounting/models/dates.ts` (`M1`), que deixou de existir.
- **Emenda 2026-12-24 — a trilha de auditoria entra na pasta comum (PR-F2-3, itens 10 a 12).** `AuditService`, `I?AuditRepository` e
  `domain/audit/` moram em `platform/`. O que o serviço usava da contabilidade entra por `platform/ports/AuditPorts.ts`, com adaptadores em
  `accounting/adapters/AuditAdapters.ts` ligados só no `lib/factory.ts`; `accounting/services/AuditService.ts` é ponte até o PR-F2-5.
  - **`C1`:** `LEDGER_CORE` cobre `platform/services/AuditService` e `platform/repositories/I?AuditRepository`, e mantém a ponte: fora do
    núcleo, um import fiscal nela chegaria ao `PostingService` sem reprovar. `LEDGER_CORE_ALLOWED` perde `domain/audit/` e os repositórios
    `Audit` e `Counterparty` da contabilidade, e ganha o que a trilha importa dentro da `platform` mais `platform/public/audit`. Prova:
    `platform/services/AuditService.ts → accounting/services/TaxAssessmentService.ts` e `accounting/services/AuditService.ts → lib/ofx.ts`
    reprovam com `error C1-ledger-core-not-fiscal`; o `core-boundary.test.ts` acusa os dois. Plantios removidos.
  - **`LP1`:** o `pathNot` fica só `^src/features/platform/public/`. Prova: `legalParameters/models/__sonda.ts →
    accounting/services/AuditService.ts` reprova com `error LP1-legal-params-platform-not-domain`. Plantio removido.
  - **`PORTA_PURA` (`L6`):** entra `platform/public/normalizeName.ts`, pelo critério de 23/12: `accounting/models/Counterparty.model.ts` a
    reexporta. `platform/public/audit.ts` é executável e fica fora: model que a importa reprova na `L6` (plantado).
  - **Baseline:** 267 → 266. Sai `LegalParameterService.ts → accounting/services/AuditService.ts` (`M1`), que deixou de existir.
- **Emenda 2026-12-24 — quem importa passa a usar a pasta comum (PR-F2-5, itens 16 e 17).** Saem as pontes `accounting/models/{dates,money,
  resolveAccountingScopeInternal}.ts` e `accounting/services/AuditService.ts`, as duas reexportações de `accounting/models/AccountingScope.ts` e as
  portas que só repassavam: `accounting/public/{dates,accountingScope,accountingScope.types,resolveAccountingScopeInternal,money.types}.ts`. Troca
  por script (`scripts/importadores-platform.mjs`), que também prova que os arquivos trocados só mudaram de onde importam.
  - **`C1`:** `LEDGER_CORE_ALLOWED` troca `accounting/models/{AccountingScope,dates,money}` e `accounting/services/AuditService` pelas portas
    `platform/public/{accountingScope,accountingScope.types,audit,dates,money}`; `LEDGER_CORE` perde a ponte do `AuditService`.
  - **`PORTA_PURA` (`L6`):** saem `accountingScope` e `resolveAccountingScopeInternal`, como a emenda do PR-F2-2 previa: sem as pontes, nenhum
    model ou dto as importa por valor.
  - **`I6`:** cita só os dois caminhos da `platform`; os da contabilidade deixaram de existir.
  - **Fila do turno (`queueFence.boundary.test.ts`):** a exceção de `accounting` esvazia. `teammates` e `lib/llm` não importam nada da contabilidade.
  - **Baseline:** 266 → 237, 0 entrada nova. São 27 `M1` que apontavam para as pontes e portas, e 2 de `DocumentService.ts → IUserRepository.ts`
    que já não ocorriam.

## 2. Fronteiras aprovadas — my-app (`my-app/.dependency-cruiser.cjs`)

| ID | Regra | Baseline 13/10 |
|---|---|---|
| U1 | `pages/`, `features/`, `components/` não importam `lib/api/api-client` (só `lib/services/*.service.ts`) | 0 |
| U2 | `lib/` não importa `features/`, `components/`, `pages/` | 1 (`ToastContext` → `components/ui/feedback/Toast`) |
| U3 | `components/` não importa `features/`, `pages/` | 13 (`ErpViewWidget`, `AnalyticsWidget`, `GoldKpiWidgetView`) |
| U4 | `features/` não importa `pages/` | 0 |
| U5 | nada importa de `server/` | 0 |
| U6 | produção não importa teste | 0 |
| U7 | sem ciclo de import | 4 |
| U8 | `components/` não importa `lib/services/` (componente é só o visual; a lógica mora em `features/<x>/`). Emenda 2026-11-24 (§8) | 11 (em 24/11) |
| U9 | feature só importa outra por `features/<x>/public/`. Emenda 2026-11-24 (§8) | 45 (em 24/11) |
| U10 | em `pages/`, `features/` e `lib/` (fora de `lib/services`), só hook (`use<Nome>.ts(x)`) importa `lib/services/` por valor; `import type` é livre (emenda 2026-12-01). Também importam o carregador de servidor `features/<módulo>/ssr/<nome>.ssr.ts` (emenda 2026-12-02) e o provedor de contexto `lib/context/<Nome>Context.tsx`; `lib/` entrou no alcance na emenda 2026-12-02 do F-VH-9 | — (regra de 01/12: 164; com `lib/`, em 02/12: 165) |
| U11 | o carregador de servidor só é importado por `pages/`, por outro carregador e por teste; `import type` é livre (emenda 2026-12-02) | — (regra de 02/12: 0) |

**Ponto cego declarado:** `fetch()` cru é global, não import — o dependency-cruiser **não** o vê. Em 13/10 havia 24 chamadas em `features/`/`components/` (fora `features/dev/`). Mecanizar isso é regra ESLint (`no-restricted-globals`), fatia própria.

**Emenda 2026-10-20 (dono, chat: "cria a regra de ESLint contra fetch cru") — ponto cego fechado no lint.** Regra
**R2b** no `my-app/eslint.gate.config.mjs` (`no-restricted-globals` + `no-restricted-properties` de
`window`/`globalThis`/`self.fetch`, em `pages/`, `features/`, `components/`, fora testes); spec em
`docs/architecture/lint-layer-gate.md` §R2b. Baseline antes/depois: 24 sites sem regra (+3 em `features/dev/`, fora da
contagem de 13/10) → **27 marcados `DEBT: fetch`** e declarados no bloco `debt-ledger` (que passou a contar
`no-restricted-globals`/`-properties` como regra de camada). Só encolhe. Prova de que morde: sem os marcadores, o
lint gate dá exit 1 com exatamente esses 27. Fica fora: `lib/context/AuthContext.tsx` (2 `fetch` em `lib/`).

**Emenda 2026-12-01 (dono, chat: "Regra estrita, em etapas"; "ratifico os recomendados nos 7 forks, executa o PR-0") —
hook entre a tela e o serviço (`U10-view-via-hook`).** O Contrato §3 passa a dizer que, em `pages/` e `features/`, só
hook importa `lib/services/`. Spec e forks F-VH-1..7: `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`; lacuna
`L-20261202-002834-7c3a`.

- **Regra:** `from` = `^(pages|features)/`, fora teste e fora hook (`(^|/)use[A-Z][^/]*\.tsx?$`, em qualquer pasta);
  `to` = `^lib/services/` com `dependencyTypesNot: ['type-only']`. `import type { X }` e `import { type X }` saem
  `type-only` e ficam livres; import misto (`import { svc, type X }`) é aresta de valor. `components/` compartilhado
  fica com a `U8` do `ADR-MODULE-BOUNDARIES`.
- **Limite da regra** (declarado no BRIEF, F-VH-1 b): a isenção do hook é pelo nome do arquivo. O Contrato §3 põe o
  hook em `features/<x>/**` fora de pasta `components/`; um `use<Nome>.ts(x)` dentro de `components/` ou de `pages/`
  passa no gate. Em 01/12, 34 hooks importam serviço por valor e nenhum está nesses dois lugares. O `depcruise` vê
  arquivo, não símbolo: tela que importe função comum exportada de um `use*.ts` também passa.
- **Baseline antes/depois** (`main` em `dc761644c`): 23 → **187**. `U10`: 0 → **164 arestas em 122 arquivos**. `U2` 1,
  `U3` 18 e `U7` 4 não mudam; o diff do baseline só acrescenta entradas `U10` (1476 linhas a mais, 0 a menos).
  `features/dev/seed/**` não é isento (F-VH-3 a): a aresta dele está no baseline.
- **Prova de que morde** (01/12, condição que falha; cada plantio revertido depois):
  - antes da regra: `npm run check:arch` exit 0, "no dependency violations found (977 modules, 2889 dependencies
    cruised)", "23 known violations ignored";
  - regra ligada, sem baseline: exit 187, "187 dependency violations (187 errors, 0 warnings)", 164 com `U10-view-via-hook`;
  - regra ligada, com baseline: exit 0, "187 known violations ignored";
  - `import { UserService } from '../lib/services/user.service'` plantado em `pages/index.tsx` → exit 1,
    `error U10-view-via-hook: pages/index.tsx → lib/services/user.service.ts`, "1 dependency violations (1 errors, 0 warnings)";
  - o mesmo import num auxiliar novo `features/crm/plantioU10.ts` (fora de `components/`) → exit 1, mesma regra;
  - `import type { KitInstallationView } from '../lib/services/accountingKit.service'` em `pages/index.tsx` → exit 0;
    na forma `import { type KitInstallationView }` → exit 0;
  - import misto `import { accountingKitService, type KitInstallationView }` em `pages/index.tsx` → exit 1,
    `error U10-view-via-hook: pages/index.tsx → lib/services/accountingKit.service.ts`;
  - contraprova: o import de valor num hook novo `features/crm/usePlantioU10.ts` → exit 0 (e
    `features/accounting/hooks/useUnitKit.ts`, que já importa serviço, não tem entrada no baseline).
- **Trava do "só encolhe" (F-VH-4 a):** `scripts/baseline-so-encolhe.mjs`, passo no job `frontend` do CI, logo depois
  do `check:arch`, em `pull_request` e `merge_group`. Compara a **contagem** de entradas do baseline do checkout com a
  da ponta da base. Cresceu → falha, nomeando as arestas novas. Base ilegível → falha, não pula. Base ainda sem a regra
  (o PR que a cria) → dispensa impressa. Teste: `node --test scripts/baseline-so-encolhe.test.mjs`. Nasceu só para a
  `U10`; **desde 20/12/2026 vale para toda regra dos dois baselines, `my-app` e `server`** (§3.1).
- **O que a trava não pega** (declarado): trocar uma aresta por outra mantendo a contagem, e mover ou renomear arquivo
  regenerando o baseline. Para os dois, o que segura continua sendo o diff do baseline no PR e o `CODEOWNERS` do
  arquivo. Comparar aresta a aresta é mais do que o F-VH-4 ratificou; fica na mesma lacuna.

**Emenda 2026-12-02 (dono, chat: "Emendar o Contrato") — carregador de servidor (`U10` emendada,
`U11-ssr-loader-so-da-pagina`).** O dono ratificou a direção e, no mesmo dia, a forma (pasta, nome, quem importa, o
que recebe, quando pode existir), que é o fork F-VH-8 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md` (chat,
02/12/2026: "Ratifico as quatro").

- **Por que:** o BRIEF §1.4 dizia que nenhuma página chama serviço no `getServerSideProps`. Uma chama:
  `pages/dashboard/index.tsx` valida a sessão, decide dois redirecionamentos e o estado de erro no servidor, com
  `DynamicTableService.getTablesSsr`. Hook não roda no servidor. Sem a emenda a aresta só saía do baseline por
  `lib/`, que a `U10` não vê, ou mudando o comportamento da tela.
- **Regra:** `SSR_LOADER` = `^features/[^/]+/ssr/[^/]+\.ssr\.ts$` (pasta e sufixo, os dois; `.ts`, sem subpasta). A
  `U10` ganha `SSR_LOADER` no `pathNot`. A `U11` tem `from` = tudo que não é `^pages/`, teste ou outro carregador, e
  `to` = `SSR_LOADER` com `dependencyTypesNot: ['type-only']`. A pasta não se chama `server/` porque a `U5` barra todo
  caminho com esse segmento.
- **Limite da regra** (declarado no Contrato §3): o `depcruise` vê arquivo, não função. Não cobra que a chamada esteja
  dentro do `getServerSideProps`, nem que a decisão precisasse ser no servidor; uma página que chame o carregador no
  componente passa no gate. O que segura é o carregador receber o `req` (no navegador não existe) e a revisão.
- **Baseline:** não muda. `U10` segue com 164 entradas; `U11` nasce com 0 (não existe carregador ainda; o primeiro é
  o item `F1-4` da fase 1).
- **Prova de que morde** (02/12, condição que falha; cada plantio apagado depois, e o `check:arch` sem plantio deu
  exit 0 antes e depois, "no dependency violations found (977 modules, 2889 dependencies cruised)"):
  - carregador `features/dashboard/ssr/plantio.ssr.ts` com `import { UserService }` de valor → exit 0;
  - página `pages/plantio-u11.tsx` importando o carregador → exit 0; outro carregador
    (`features/crm/ssr/outro.ssr.ts`) e um teste (`features/dashboard/ssr/__tests__/plantio.test.ts`) → exit 0;
  - componente importando o carregador → exit 1,
    `error U11-ssr-loader-so-da-pagina: features/crm/components/PlantioU11.tsx → features/dashboard/ssr/plantio.ssr.ts`;
  - hook importando o carregador → exit 1,
    `error U11-ssr-loader-so-da-pagina: features/crm/hooks/usePlantioU11.ts → features/dashboard/ssr/plantio.ssr.ts`;
    o mesmo hook com `import type` → exit 0;
  - `lib/plantioU11.ts` importando o carregador → exit 2 (`U2-lib-not-ui` e `U11`); `components/PlantioU11.tsx` →
    exit 2 (`U3-components-not-features` e `U11`);
  - serviço importado por valor de um arquivo que só parece carregador → exit 1 com `U10-view-via-hook` em cada um:
    `features/dashboard/plantio.ssr.ts` (sufixo fora da pasta), `features/dashboard/ssr/plantio.ts` (pasta sem o
    sufixo), `pages/ssr/plantio.ssr.ts`, `features/dashboard/ssr/sub/plantio.ssr.ts` (subpasta) e
    `features/dashboard/ssr/plantio.ssr.tsx`.

**Emenda 2026-12-02 (dono, chat: "Sim, abre o fork"; "Ratifico as quatro"; "Executa o P0-14") — a `U10` cobra
`lib/` (F-VH-9).** É o fork F-VH-9 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`, ratificado nas quatro opções
recomendadas: fechar na origem, hook e provedor de contexto como os que podem, a mesma `U10` antes do merge do PR-0, e
o `fetchAllRows` dentro de `lib/services` (este último é item da fase 2, não desta emenda).

- **Por que:** a `U10` de 01/12 olhava só `pages/` e `features/`. Uma tela que importasse um módulo comum de `lib/`,
  e esse módulo o serviço, saía do baseline sem passar por hook. O caminho existe: `lib/dynamicTableFetch.ts` chama
  `DynamicTableService` e é importado por tela.
- **Regra:** `CONTEXT_PROVIDER` = `^lib/context/[^/]+Context\.tsx$` (pasta e sufixo, os dois; `.tsx`, sem subpasta).
  O `from` da `U10` passa de `^(pages|features)/` para `^(pages|features|lib)/`, e o `pathNot` ganha `^lib/services/`
  e `CONTEXT_PROVIDER`. O `to` e a `U11` não mudam.
- **Limite da regra** (declarado no Contrato §3): o provedor de contexto é reconhecido pelo caminho. Função comum
  exportada de um `<Nome>Context.tsx` que chame serviço passa no gate e fica com a revisão. Em 02/12, 5 arquivos casam
  com o caminho e 1 importa serviço por valor (`lib/context/CurrencyContext.tsx`).
- **Baseline antes/depois** (`ce462f47e`): 187 → **188**. `U10`: 164 → **165 arestas em 123 arquivos**. `U2` 1,
  `U3` 18, `U7` 4 e `U11` 0 não mudam. A entrada nova é uma: `lib/dynamicTableFetch.ts` →
  `lib/services/dynamic-table.service.ts`; o diff do arquivo tem 9 linhas a mais e 0 a menos.
- **Como o baseline foi escrito:** o `npm run check:arch:baseline` foi rodado e comparado por chave (origem, destino,
  regra) com o arquivo comitado: 1 entrada nova, 0 sumidas. Só que o `depcruise` instalado (18.8.0) grava cada entrada
  com dois campos a mais (`unresolvedTo`, `dependencyTypes`) e reescreveria as 187 antigas (1150 linhas a mais, 110 a
  menos). O arquivo comitado foi restaurado e recebeu só a entrada nova, no formato das outras e na posição em que o
  gerador a põe. O formato do arquivo inteiro fica como estava; alinhar com o gerador é trabalho à parte.
- **Prova de que morde** (02/12, condição que falha; cada plantio apagado depois):
  - regra nova contra o baseline de 187, sem plantio → exit 1,
    `error U10-view-via-hook: lib/dynamicTableFetch.ts → lib/services/dynamic-table.service.ts`,
    "1 dependency violations (1 errors, 0 warnings). 977 modules, 2889 dependencies cruised";
  - módulo comum `lib/plantioP014.ts` com `import { UserService }` de valor → exit 1,
    `error U10-view-via-hook: lib/plantioP014.ts → lib/services/user.service.ts`;
  - hook `lib/hooks/usePlantioP014.ts` com o mesmo import → exit 0;
  - `lib/services/plantioP014.ts` importando `lib/services/user.service.ts` → exit 0;
  - provedor `lib/context/PlantioP014Context.tsx` com o mesmo import → exit 0;
  - na pasta, sem o sufixo → exit 1,
    `error U10-view-via-hook: lib/context/plantioP014.ts → lib/services/user.service.ts`;
  - com o sufixo, fora da pasta → exit 1,
    `error U10-view-via-hook: lib/PlantioP014Context.tsx → lib/services/user.service.ts`;
  - em subpasta → exit 1,
    `error U10-view-via-hook: lib/context/sub/PlantioP014Context.tsx → lib/services/user.service.ts`;
  - `lib/plantioP014.ts` com `import type { UserService }` → exit 0;
  - sem plantio, com o baseline de 188 → exit 0, "no dependency violations found (977 modules, 2889 dependencies
    cruised)", "188 known violations ignored"; `grep -c U10-view-via-hook` no baseline = 165.

## 3. Mecânica do gate

- `npm run check:arch` (em `server/` e `my-app/`) — `depcruise … --ignore-known .dependency-cruiser-known-violations.json`. Exit ≠ 0 só com violação fora do baseline.
- `npm run check:arch:baseline` — regenera o baseline. **Só ao PAGAR dívida** (o arquivo encolhe). Regenerar para engolir violação nova é burlar o gate; o diff do baseline aparece no PR. Para toda regra dos dois baselines há trava no CI (emenda 2026-12-20, §3.1; nasceu só com a `U10`, emenda 2026-12-01, §2).
- `npm run check:dead` (knip, `--no-exit-code`) e `npm run check:dup` (jscpd, `--exit-code 0`) — CI com `continue-on-error`. Promover a bloqueante = decisão nova.
- Prova de que o gate morde (13/10, condição que falha): controller plantado importando `PayableRepository` → `L2` exit 1; componente plantado importando `api-client` → `U1` exit 1; arquivo em `dynamicTables/services/` importando `PostingService` → `B1` exit 1. Sem o plantio: exit 0 com "35/18 known violations ignored".

Números de referência em 13/10 (relatório, não meta): duplicação server 3,53% / my-app 4,29% (jscpd, sem testes e sem `*.gen.ts`); knip server 19 arquivos não usados em `src/`, my-app 24 (contratos `*.gen.ts` ignorados).

### 3.1 Emenda 2026-12-20 — a trava do "só encolhe" vale para toda regra, no `my-app` e no `server`

Decisão do dono (chat, 20/12/2026: "sim para as três", sobre a proposta de levar a trava, além do resumo e dos textos de teste, às regras de arquitetura). A trava do F-VH-4 cobria só a `U10` do `my-app`, e só o job `frontend` a rodava; o `server` (303 entradas) e as outras cinco regras do `my-app` seguiam por convenção. Fecha a lacuna `L-20261202-014355-7fff`.

- **O que muda:** `scripts/baseline-so-encolhe.mjs` compara a contagem de **cada regra, separada**, nos dois baselines (`my-app/.dependency-cruiser-known-violations.json` e `server/.dependency-cruiser-known-violations.json`), nunca o total; uma regra não cresce às custas de outra. Passo novo no job `server-static` (`--escopo server`), ao lado do `check:arch`; o do job `frontend` passa a `--escopo my-app`.
- **Falha:** regra cresceu (0 → N também, quando a config da base já define a regra); baseline da base ilegível; config ilegível ou sem nenhuma regra; entrada de regra que nenhuma config define.
- **Dispensa:** só para regra que a **config da base ainda não define** (o PR que cria a regra). O nome é lido de `name: '…'` com os comentários e o conteúdo de strings fora, não por busca de texto; um nome dentro de outro (`M1` dentro de `M1a`) ou em comentário não vale.
- **Regra renomeada ou dividida:** o nome novo só ganha a dispensa até a soma das entradas que as regras retiradas da config tinham na base; acima disso falha. Regra retirada com 0 entradas dá teto 0 (renomear uma regra zerada e plantar entrada sob o nome novo falha). **Efeito declarado:** o mesmo vale para quem retira uma regra e cria outra, sem relação com a primeira, já com mais entradas do que a retirada tinha: reprova, porque a trava não distingue renome de regra nova. A saída é criar a regra nova sem retirar outra no mesmo PR, ou sem entradas novas.
- **Sem exceção e sem chave de dispensa**, como no F-VH-4. Emenda que alarga o alcance de uma regra e faria a contagem subir segue o que o F-VH-11 ratificou para a `U10` (dono, 02/12/2026): o PR da regra move os arquivos e nada entra no baseline.
- **Não pega** (declarado): trocar uma aresta por outra mantendo a contagem da regra; mover ou renomear arquivo regenerando o baseline; regra nova já criada com entradas (a dispensa a aceita, e o que segura é o diff do baseline e o `CODEOWNERS`); regra renomeada sem entradas novas. Comparar aresta a aresta continua fora do ratificado.
- **Baseline antes/depois: nenhum muda neste PR.** `server` 303 (`M1-cross-feature-via-public` 249, `M1a-no-foreign-repository` 36, `J1-job-is-entrypoint` 15, `X3-no-circular` 3); `my-app` 244 (`U10-view-via-hook` 165, `U9-cross-feature-via-public` 45, `U3-components-not-features` 18, `U8-components-no-domain-service` 11, `U7-no-circular` 4, `U2-lib-not-ui` 1).
- **Prova de que morde:** uma entrada plantada em cada baseline → exit 1, nomeando a regra e a aresta (`U9` 45 → 46 no `my-app`, `M1` 249 → 250 no `server`); uma `M1` removida e uma `M1a` plantada no `server` (total 303 igual) → exit 1 na `M1a` 36 → 37; sem plantio → exit 0.

## 4. Exceção à regra ⛔ do CLAUDE.md raiz

A regra "não monte aparato de auditoria novo — nem gate" (bancada desligada em 2026-08-09) foi levantada no checkpoint. Decisão do dono (chat, 13/10): **exceção explícita** — gate estático que lê o código (como o `tsc` e o lint de camada) é ferramenta de produtividade, não bancada de auditoria (rodada/revisor). A exceção cobre **este** gate; não reabre a bancada nem autoriza revisor/rodada nova.

Idem (dono, chat, 2026-12-01, F-VH-4 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`): **um** passo a mais no job que já roda o `check:arch` do `my-app`, comparando a contagem de entradas `U10` do baseline com a da base do PR (`scripts/baseline-so-encolhe.mjs`). Cobria só a `U10`; não é rodada nem revisor. Estendido a toda regra dos dois baselines, com o mesmo passo, pelo dono (chat, 20/12/2026, "sim para as três"; §3.1).

## 5. Mudar uma fronteira

Mexer em regra, severidade ou escopo (inclusive promover `check:dead`/`check:dup`) = ADR novo ou emenda datada aqui, com o número do baseline antes/depois.

## 6. Fase 3 — mutation testing (Stryker, fiscal/contábil) — emenda 2026-10-14

_Pendente: rodada em andamento; resultado entra aqui ao terminar._

## 7. Fase 4 — hook PostToolUse de fronteira (PROPOSTA, não ligada) — emenda 2026-10-14

**Status: proposta.** Nada foi gravado em `.claude/settings.json`; ligar é decisão do dono.

Feedback de fronteira no momento da edição, em vez de só no `check:arch` do CI. O script
`scripts/arch-hook.mjs` lê o JSON do hook no stdin (`tool_input.file_path`), decide o pacote pelo caminho,
roda o dependency-cruiser **só nesse arquivo** com a config e o baseline do pacote
(`--ignore-known`), e devolve as violações novas cujo `from` é o arquivo (ou ciclo que passa por ele) como
`hookSpecificOutput.additionalContext`. **Sai 0 sempre**, inclusive em erro interno, que vira texto.
Ignora: arquivo fora de `server/src/` ou de `my-app/{pages,features,components,lib,types}/`, testes
(`__tests__`, `*.test.*`, `*.spec.*`), `.d.ts` e não-código. Chama o binário com `process.execPath`, sem shell,
então roda igual no Git Bash/Windows e no Linux.

JSON proposto para `.claude/settings.json`:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/scripts/arch-hook.mjs\"", "timeout": 30 }
        ]
      }
    ]
  }
}
```

**Ponto cego declarado:** cruza a partir do arquivo editado. Vê o que ele importa e o ciclo que passa por ele,
mas **não** vê quem passou a importá-lo. O gate continua sendo `npm run check:arch`.

**Prova em seco (14/10, `printf '{"tool_name":"Edit","tool_input":{"file_path":"<abs>"}}' | node scripts/arch-hook.mjs`):**

| Caso | Exit | Saída |
|---|---|---|
| my-app: `features/__archhook_probe/Probe.ts` plantado importando `lib/api/api-client` | 0 | `U1-no-direct-api-client: features/__archhook_probe/Probe.ts → lib/api/api-client.ts` |
| my-app: ciclo plantado `A.ts ↔ B.ts` | 0 | `U7-no-circular: …/A.ts → …/B.ts (ciclo: …/B.ts → …/A.ts)` |
| my-app: `components/ui/feedback/Toast.tsx` (limpo) | 0 | vazio (0 bytes) |
| my-app: `lib/context/ToastContext.tsx` (U2 **no baseline**) | 0 | vazio |
| server: `src/controllers/__archhookProbeController.ts` plantado importando `PayableRepository` | 0 | `L2-controller-not-repository: src/controllers/__archhookProbeController.ts → src/features/accounting/repositories/PayableRepository.ts` |
| server: `src/controllers/accountantAssignmentController.ts` (limpo) | 0 | vazio |
| server: `AccountingBindingPolicy.ts` (L5 **no baseline**) | 0 | vazio; o mesmo arquivo **sem** `--ignore-known` → depcruise exit 2 com L5 |
| arquivo de teste / `scripts/plano-vault.mjs` (fora de escopo) | 0 | vazio |
| stdin não-JSON | 0 | `[arch-hook] erro interno (edição não bloqueada): …` |

Concordância com o gate: com os plantios presentes, `npm run check:arch` deu exit 2 (my-app: U1 + U7) e exit 1
(server: L2), as mesmas violações que o hook apontou. Tempo por chamada: 1,0–1,5 s. Plantios removidos
(`git status` limpo).

## 8. Emenda 2026-11-24 — fronteira entre features (regras do `ADR-MODULE-BOUNDARIES.md`)

- **Decisão:** [`ADR-MODULE-BOUNDARIES.md`](ADR-MODULE-BOUNDARIES.md) §10 (dono, questionário, 24/11/2026: F-MB-8 (a),
  "tudo ligado já, com baseline") e os forks de execução F-MBE-3 (a) e F-MBE-4 (a)
  ([`D-2026-11-24-MODULE-BOUNDARIES-BRIEF-FORKS`](../plano/decisoes/D-2026-11-24-MODULE-BOUNDARIES-BRIEF-FORKS.md)).
  Executada pelo PR-2 do [`MODULE-BOUNDARIES-brief.md`](../architecture/MODULE-BOUNDARIES-brief.md).
- **Onde vale:** as regras entram na branch `integration/module-boundaries-be`. A `main` só as recebe no PR de
  fechamento da integração, que mede de novo e grava o baseline daquele dia.
- **Regras novas no server:** `M1a-no-foreign-repository`, `M1-cross-feature-via-public`, `M3-public-no-repository`,
  `D2-domain-is-pure`, `J1-job-is-entrypoint`. **No my-app:** `U8-components-no-domain-service`,
  `U9-cross-feature-via-public`. Todas com severidade de erro; o texto de cada uma está nas tabelas do §1 e do §2.
- **Regras alteradas:** `L5` e `L6` ganham no `to` a constante `PUBLIC_EXEC`
  (`^src/features/[^/]+/public/(?!.*\.types\.ts$)`): policy, model e dto não importam arquivo executável de `public/`;
  o `public/<nome>.types.ts` passa.
- **Não entra aqui:** a `M2` (peça de feature em pasta de camada) liga por feature, no PR que move as pastas de cada
  uma (F-MBE-2 c).
- **Cobertura:** a exceção de 13/10 (§4): gate estático que lê o código; não é bancada, rodada nem revisor.
- **Uso do `check:arch:baseline` (§3):** o comando rodou três vezes neste PR. Primeiro só para trocar o formato do
  arquivo (o depcruise instalado grava `unresolvedTo` e `dependencyTypes` em toda entrada), com as mesmas violações
  (2 dos ciclos `X3` passam a ser gravados a partir de outra aresta do mesmo ciclo); some o aviso
  `stale known violations`. Depois para gravar as entradas das regras novas, que é o que o §5 pede de quem liga regra.
  Nenhuma violação das regras antigas foi acrescentada. A terceira é a re-medição de 25/11, abaixo.
- **Re-medição de 25/11 (commit `eed859c87`):** a pilha foi rebaseada sobre a `main` (`40b6ab8f4`). Sem a `M1` na
  `main`, ela tinha criado 8 arestas entre `accounting` e `legalParameters` e pago 1
  (`FiscalProfileDto` → `legalParameters/models/hoje`). O baseline do server foi de 441 para 448 (`M1` 378 → 385).
  Absorver violação não é o uso que o §3 dá ao comando (só ao pagar dívida): foi decisão do dono no questionário de
  25/11 da sessão de integração, "Absorver + lacuna". Pagar as 8 por portas em `public/` está na caixa
  (`L-20261125-232827-551c`, que lista as 8).

**Baseline antes/depois (arquivo `.dependency-cruiser-known-violations.json`):**

| Pacote | Antes | Depois | O que entrou |
|---|---|---|---|
| server | 11 (`X3` 11) | 448 | `M1` 385 · `M1a` 36 · `J1` 16 (em 24/11: 441, `M1` 378). `M3`, `D2`, `L5` e `L6` medem 0 e não entram |
| my-app | 23 (`U2` 1 · `U3` 18 · `U7` 4) | 79 | `U9` 45 · `U8` 11 |

O "antes" do server é o da ponta da pilha: 27 na `main` de 24/11 (`d3f3a201c`), 20 depois do PR-0 (`L5` 4 → 0 e 3
`X3` já pagas) e 11 depois do PR-1a e do PR-1b (`L4` 4 → 0, `L6` 4 → 0, `X3` −1). Contra a base, o baseline deste
PR acrescenta 437 entradas das regras novas no server (448 − 11) e 56 no my-app, e não tira violação nenhuma. Por
chave `from` → `to`, 2 entradas `X3` do server trocam de aresta dentro do mesmo ciclo.

**Prova de que morde (condição que falha, 24/11):** um plantio por regra dá exit ≠ 0 citando a regra, e a contraprova
dá exit 0. A saída literal dos 19 casos está no `ADR-MODULE-BOUNDARIES.md` §11.3. Plantios removidos (`git status`
sem arquivo de sonda).

**Pontos cegos declarados:**

- A `M1` olha só `src/features/`. Controller, route, job e `lib/` importam qualquer pasta de feature; para eles valem
  `L2`, `I6`, `X1` e `J1`.
- `PUBLIC_EXEC` não distingue a feature de origem: uma policy que importa o `public/` executável da **própria** feature
  também reprova (medido no plantio). Dentro da feature o import vai direto ao arquivo de camada.
- `export *` e import por efeito colateral em `public/` não são vistos aqui: o dependency-cruiser enxerga a aresta,
  não a forma do `export`. Quem barra é o lint do server, regra R6 de `server/eslint.config.mjs`
  (`docs/architecture/lint-layer-gate.md` §R6; F-MBE-3 a; dono, questionário, 24/11: "No PR-2").
- O baseline do my-app foi gerado no Windows, com o `node_modules` resolvido pela junção do depósito. O resultado que
  vale é o do CI (Linux).

### 8.1 Emenda 2026-11-24 — `M4` e `users/public/user.types.ts`

- **Decisão:** dono, questionário, 24/11/2026: "Tudo em user.types.ts" (como a feature `users` expõe `IUser` e `Role`)
  e "Mover BindingScope já" (o que fazer com a única aresta que a regra nova media). Detalhe, os 7 plantios e os pontos
  declarados estão no [`ADR-MODULE-BOUNDARIES.md`](ADR-MODULE-BOUNDARIES.md) §11.5.
- **Regra nova:** `M4-public-types-only-models-dtos`, severidade de erro:
  `from ^src/features/([^/]+)/public/.*\.types\.ts$` (fora testes) → `to` com
  `pathNot ^src/features/$1/(models|dtos)/`. O `public/<nome>.types.ts` carrega tipo, enum e constante de `models/` e
  `dtos/` da própria feature e não importa mais nada.
- **Onde vale:** como o §8, na branch `integration/module-boundaries-be`.
- **Cobertura:** a exceção de 13/10 (§4): gate estático que lê o código; não é bancada, rodada nem revisor.
- **Baseline antes/depois:** server 448 → **429**, só remoção (`M1` 385 → 366: 17 arestas para
  `users/models/User.model` e 2 para `accountingBinding/scope/BindingScope`, arquivo que foi para `models/`). A `M4`
  nasce em 0 e não entra no arquivo. my-app sem mudança (79). Na medição de 24/11, antes da re-medição de 25/11, eram
  441 → 422 e `M1` 378 → 359.
- **Prova de que morde (condição que falha, 24/11):** `fx/public/__sondaM4.types.ts` reexportando
  `../services/PtaxSyncService` ⇒ exit 1 com `error M4-public-types-only-models-dtos:
  src/features/fx/public/__sondaM4.types.ts → src/features/fx/services/PtaxSyncService.ts`; reexportando
  `../models/ptax` ⇒ exit 0 ("no dependency violations found", 422 conhecidas ignoradas). Sondas removidas.
- **Ponto cego declarado:** a regra olha a aresta, não o símbolo. Função definida em `models/` passa pelo `*.types.ts`;
  `models/` é folha pela `L6`.

### 8.2 Emenda 2026-11-24 — `M2` ligada para `dynamicTables` (primeiro PR de renome)

- **Decisão:** dono, chat, 24/11/2026: "Executa o BRIEF inteiro"; F-MBE-2 (c), a `M2` entra por feature. Questionário
  de 24/11 sobre as 45 entradas do baseline que o renome deslocava: "Extrair para models/", "Quebrar os ciclos" e
  "Porta em analytics/public". Detalhe, os 7 plantios e os pontos declarados estão no
  [`ADR-MODULE-BOUNDARIES.md`](ADR-MODULE-BOUNDARIES.md) §11.6.
- **Regra nova:** `M2-feature-code-in-layer-folder`, severidade de erro: `from ^src/` (fora testes) → `to`
  `^src/features/(dynamicTables)/.+\.ts$` com `pathNot` em
  `/(services|repositories|policies|models|dtos|controllers|domain|ports|adapters|public)/`,
  `^src/features/dynamicTables/rules/` e testes. A lista de features (`M2_FEATURES`) cresce a cada PR de renome e
  termina como `[^/]+`.
- **Onde vale:** como o §8, na branch `integration/module-boundaries-be`.
- **Cobertura:** a exceção de 13/10 (§4): gate estático que lê o código; não é bancada, rodada nem revisor.
- **Baseline antes/depois:** server 421 → **376**, só remoção (`M1` 359 → 322, `X3` 11 → 3; `M1a` 36 e `J1` 15 sem
  mudança). A `M2` nasce em 0 para `dynamicTables` e não entra no arquivo. my-app sem mudança (79).
- **Prova de que morde (condição que falha, 24/11):** `dynamicTables/__sondaM2.ts` importado por
  `dynamicTables/services/__sondaM2Importer.ts` ⇒ exit 1 com `error M2-feature-code-in-layer-folder:
  src/features/dynamicTables/services/__sondaM2Importer.ts → src/features/dynamicTables/__sondaM2.ts`; a mesma sonda em
  `dynamicTables/domain/` ⇒ exit 0 ("no dependency violations found", 376 conhecidas ignoradas). Sondas removidas.
- **Ponto cego declarado:** a regra casa pelo `to`. Arquivo fora de pasta de camada que ninguém importa não aparece
  (lacuna `L-20261124-222007-2aaa`).

### 8.3 Emenda 2026-11-25 — `M2` cobre arquivo sem importador; `D2` barra `lib/factory`

- **Decisão:** dono, chat, 25/11/2026: "aborda as lacunas"; questionário de 25/11: "Fechar no check:arch" e "Apagar e
  travar a D2". Detalhe, os 11 plantios e os pontos declarados estão no
  [`ADR-MODULE-BOUNDARIES.md`](ADR-MODULE-BOUNDARIES.md) §11.7.
- **Regras:** a `M2` deixa de excluir testes do `from` e ganha duas irmãs com o mesmo alvo:
  `M2b-feature-code-in-layer-folder-importing` (o alvo no `from`, `to` livre) e
  `M2c-feature-code-in-layer-folder-orphan` (o alvo no `from` com `orphan: true`). A `D2` acrescenta
  `^src/lib/factory\.ts$` ao `to`. Todas com severidade de erro.
- **Onde vale:** como o §8, na branch `integration/module-boundaries-be`.
- **Cobertura:** a exceção de 13/10 (§4): o mesmo gate estático, sem gate, rodada nem revisor novo.
- **Baseline antes/depois:** server 376 → 376 (383 → 383 sobre a integração de 10/12). As regras novas medem 0 e não entram no arquivo; a `D2` segue em 0
  depois de apagado o único arquivo de `domain/` que importava `lib/factory` (`dynamicTables/domain/RelationUtils.ts`,
  sem importador). my-app sem mudança (79).
- **Prova de que mordem (condição que falha, 25/11):** `dynamicTables/__sondaM2.ts` sem importador e sem import ⇒
  exit 1 com `error M2c-feature-code-in-layer-folder-orphan: src/features/dynamicTables/__sondaM2.ts` (em 24/11 a mesma
  sonda dava exit 0); a mesma sonda em `dynamicTables/domain/` ⇒ exit 0. `dynamicTables/domain/__sondaD2.ts` importando
  `lib/factory` ⇒ exit 1 com `error D2-domain-is-pure: … → src/lib/factory.ts` (antes da mudança, exit 0); importando
  `lib/logger` ⇒ exit 0. Sondas removidas.

### 8.4 Emenda 2026-11-25 — `M2` ligada para `analytics` e `sectorKits`

- **Decisão:** dono, chat, 24/11/2026: "Executa o BRIEF inteiro"; F-MBE-2 (c). Questionário de 25/11 sobre as 29 entradas
  do baseline que o renome deslocava e sobre `analytics/core/models/`: "Pagar as 29" e "analytics/models/". Detalhe, as
  portas criadas, os 7 plantios e os pontos declarados estão no [`ADR-MODULE-BOUNDARIES.md`](ADR-MODULE-BOUNDARIES.md)
  §11.8.
- **Regra:** nenhuma nova. `M2_FEATURES` passa de `(dynamicTables)` a `(dynamicTables|analytics|sectorKits)`; as três
  regras `M2` (§8.3) valem para as três features.
- **Onde vale:** como o §8, na pilha do BRIEF (PR de fase #1422, em draft).
- **Cobertura:** a exceção de 13/10 (§4): o mesmo gate estático, sem gate, rodada nem revisor novo.
- **Baseline antes/depois:** server 376 → **347**, só remoção (`M1` 322 → 293; `M1a` 36, `J1` 15 e `X3` 3 sem mudança).
  A `M2` e a `D2` medem 0 para as duas features e não entram no arquivo. my-app sem mudança (79).
- **Prova de que morde (condição que falha, 25/11):** `analytics/__sondaM2.ts` importado por
  `analytics/services/__sondaImp.ts` ⇒ exit 1 com `error M2-feature-code-in-layer-folder:
  src/features/analytics/services/__sondaImp.ts → src/features/analytics/__sondaM2.ts`; a mesma sonda em
  `analytics/domain/` ⇒ exit 0. `sectorKits/kits/__sondaM2.ts` (pasta antiga) importado por um service ⇒ exit 1; em
  `sectorKits/domain/` ⇒ exit 0. Os 7 casos estão no §11.8. Sondas removidas.

### 8.5 Emenda 2026-11-25 — `M2` ligada para `interview`, `crm`, `fx` e `accountingBinding`

- **Decisão:** dono, chat, 25/11/2026: "Pode seguir aqui"; F-MBE-2 (c). Questionário de 25/11: "Pagar as 14",
  "crm/models/", "Portas e lista ajustada" e "Factory dona da recarga". Detalhe, os 9 plantios e os pontos declarados
  estão no [`ADR-MODULE-BOUNDARIES.md`](ADR-MODULE-BOUNDARIES.md) §11.9.
- **Regra:** nenhuma regra nova. `M2_FEATURES` passa a
  `(dynamicTables|analytics|sectorKits|interview|crm|fx|accountingBinding)`; falta só a `accounting` para a lista virar
  `[^/]+`.
- **Onde vale:** como o §8, na branch `integration/module-boundaries-be`.
- **Cobertura:** a exceção de 13/10 (§4): o mesmo gate estático.
- **Baseline antes/depois:** server 354 → **332**, só remoção (`M1` 300 → 278). `M2`, `M2b` e `M2c` medem 0 para as
  quatro features. O 354 é o 347 do §8.4 depois do rebase da pilha sobre a `main` (todo número de baseline dos §8 a
  §8.4 sobe 7). my-app sem mudança.
- **Prova de que morde (condição que falha, 25/11):** `fx/clients/__sondaM2.ts` (pasta antiga recriada, órfã) ⇒ exit 1
  com `error M2c-feature-code-in-layer-folder-orphan: src/features/fx/clients/__sondaM2.ts`; a mesma sonda em
  `fx/adapters/` ⇒ exit 0 ("no dependency violations found", 332 conhecidas ignoradas). Sondas removidas.
- **Duas regras antigas seguraram o movimento:** a `L6` (o model de `interview` importava um arquivo que ia para
  `services/`) e a `L1` (a rota do binding importava um arquivo que ia para `services/`). Nenhuma ganhou entrada de
  baseline: os dois arquivos foram para o lugar que a regra aceita (§11.9).

### 8.6 Emenda 2026-11-27 — `M2` fecha em `[^/]+` com a `accounting`; `I6` e `C1` seguem o renome

- **Decisão:** dono, chat, 24/11/2026: "Executa o BRIEF inteiro"; F-MBE-2 (c). Questionário de 27/11: "PR novo sobre o
  #1422", "Fica, isenção nomeada", "Destinos propostos" e "Caixa e sigo". Detalhe, as portas, os 14 plantios e os
  pontos declarados estão no [`ADR-MODULE-BOUNDARIES.md`](ADR-MODULE-BOUNDARIES.md) §11.10.
- **Regra:** nenhuma regra nova. Três mudanças de texto na config:
  - `M2_FEATURES` passa a `[^/]+`: `M2`, `M2b` e `M2c` valem para toda feature. Um arquivo fica isento por nome, como
    etapa declarada: `M2_DECLARED_STEP = '^src/features/accounting/fixtures/ChartOfAccountsFixture\.ts$'` (o plano de
    contas padrão espera a porta do F-PBF1-7 do `PAIS-NA-BORDA` para ir a `paises/br/domain/`; lacuna
    `L-20261127-122628-dabb`). Não é entrada de baseline.
  - `I6`: o `to` passa de `accounting/scope/resolveAccountingScopeInternal.ts` para
    `accounting/(models|public)/resolveAccountingScopeInternal.ts` (o arquivo movido e a porta que o reexporta).
  - `C1` (`LEDGER_CORE_ALLOWED`, §1.2): `audit/` → `domain/audit/`; `scope/` → `models/AccountingScope.ts`, dentro do
    grupo `models/(…)`. A entrada `scope/` cobria a pasta; a nova cobre só o arquivo que o núcleo importa. O texto do
    §1.2 fica como foi ratificado; a lista vigente é a desta emenda.
- **Onde vale:** como o §8, na branch `integration/module-boundaries-be`.
- **Cobertura:** a exceção de 13/10 (§4): o mesmo gate estático.
- **Baseline antes/depois:** server 332 → **304**, só remoção (`M1` 278 → 250). `M2`, `M2b`, `M2c`, `I6` e `C1` medem
  0 e não entram no arquivo. my-app sem mudança.
- **Prova de que mordem (condição que falha, 27/11):**
  - `M2`: `accounting/sync/__sondaM2.ts` (pasta antiga recriada, órfã) ⇒ exit 1 com
    `error M2c-feature-code-in-layer-folder-orphan: src/features/accounting/sync/__sondaM2.ts`; `chat/__sondaM2.ts`
    (feature que nunca esteve na lista) ⇒ exit 1 com a mesma regra; `accounting/fixtures/__sondaM2.ts` ⇒ exit 1 (a
    isenção é só do arquivo nomeado); a sonda em `accounting/domain/` ⇒ exit 0.
  - `I6`: `controllers/__sondaI6.ts` importando `accounting/models/resolveAccountingScopeInternal` ⇒ exit 1 com
    `error I6-controller-not-internal-scope: src/controllers/__sondaI6.ts → src/features/accounting/models/resolveAccountingScopeInternal.ts`;
    importando a porta `accounting/public/resolveAccountingScopeInternal` ⇒ exit 1 com a mesma regra; importando só o
    tipo `AccountingScope` ⇒ exit 0.
  - `C1`: o plantio do §1.2 repetido (seis imports, um por família, com `paises/br/adapters/EcdChartStructureRule`) ⇒
    **exit 6**, seis linhas `error C1-ledger-core-not-fiscal`; quatro imports do que o renome moveu e não está na lista
    (`adapters/dfe/selectDfeEmissor`, `ports/DfeEmissorPort`, `services/bridges/saleItems`,
    `models/resolveAccountingScopeInternal`) ⇒ **exit 4**; imports de `models/AccountingScope` e `domain/audit/` ⇒
    exit 0 ("no dependency violations found", 304 conhecidas ignoradas). Plantios removidos, `git status` sem sobra.
- **Nenhuma regra antiga segurou o movimento:** `L1`, `L4`, `L6` e `D2` seguem em 0 depois de cada commit de caminho
  (medido com `npm run check:arch` logo depois de cada `git mv`).
- **Encontro com a `P1`/`P2` do `PAIS-NA-BORDA` (#1428, ainda fora desta branch):** `paises/br/legalParameters/` não
  está na `LAYER_DIR`, e a `LEGADO_BR` cita `accounting/dfe/`. Fork na caixa (`L-20261127-122629-0d42`).
  **Emenda 2026-12-15:** o dono respondeu "Virar camada oficial"; a pasta entrou na `LAYER_DIR` no PR-F3-P (§1.4), e a
  `LEGADO_BR` já cita `adapters/dfe/` desde o #1584 (as portas em `ports/` são centro e ficam fora dela).
