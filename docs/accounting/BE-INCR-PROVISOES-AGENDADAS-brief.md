# BE-INCR-PROVISOES-AGENDADAS — BRIEF: lançamento agendado que nasce rascunho, com servidor e tela

> **Verdade:** hoje nada no sistema repete um lançamento manual; provisão mensal é digitada de novo ou vem por CSV
> (busca por `recurr|recorrent` em `server/src/features/accounting` = 0, verificado). **Risco:** este BRIEF cria um
> gerador de rascunhos ao lado de quatro geradores que já postam sozinhos; se a fronteira da §2 ceder, ele vira o motor
> de regras rejeitado. Sem fork pendente: o F-PA-1 ficou na opção (a).

- **Nó:** [`PROVISOES-AGENDADAS`](../plano/nos/PROVISOES-AGENDADAS.md) · **Decisão:** [`ADR-PROVISAO-AGENDADA`](../adr/ADR-PROVISAO-AGENDADA.md)
  (Accepted 22/12/2026, com a emenda do rateio) · **Rejeição que continua valendo:** [[R-motor-regras]]
- **Base lida:** `e0a2b3714` (`origin/main` `65e995417` + `origin/dev/pre-adr-gerencial`). Toda `arquivo:linha` é dessa
  base. Caminhos `services/…`, `dtos/…`, `models/…` partem de `server/src/features/accounting/`.
- **Autor:** `sessao-planejamento` (agente). Não é `executa`. Nenhum código foi escrito.
- **Servidor e tela no mesmo BRIEF** (regra da rodada `D-2026-12-22-LIDER-DE-MERCADO`). A nota do nó dizia "fora: a
  tela"; a regra da rodada é posterior e vale.

## Resumo para o dono

```
RESUMO PARA O DONO
O QUE MUDA:     você escreve um lançamento uma vez, marca "todo mês", e o sistema deixa o rascunho pronto na data.
                Uma pessoa confere, muda o valor se precisar e manda aprovar. Nada entra sozinho na contabilidade.
POR QUÊ:        1) provisão e despesa fixa do mês hoje são redigitadas ou sobem por planilha;
                2) mês esquecido só aparece quando o contador reclama;
                3) o fechamento do mês passa a avisar "tem provisão parada";
                4) Odoo e ERPNext têm lançamento recorrente; a régua de mercado cobra.
VALE PARA:      entra o modelo, a agenda (mensal, trimestral, anual), a cópia em rascunho, a reversão no mês seguinte
                (também em rascunho), o aviso no fechamento e a tela.
                Fica de fora: o sistema calcular valor, escolher conta, testar condição ou lançar sozinho; férias e
                13º calculados (é da folha); rateio (tem decisão própria).
COMO FICA:      antes:  todo mês → Lançamentos → digitar de novo (ou importar CSV).
                depois: Agendados → criar modelo uma vez → todo mês aparece um rascunho → conferir → enviar → aprovar.
CUSTO E RISCO:  6 PRs, 4 com revisão independente (contábil). Risco: alguém pedir "só um percentual" ou "lança
                sozinho quando o valor não mudou". Os dois estão proibidos e têm teste que quebra (§2).
JÁ DECIDIDO:    F-PA-1: um rascunho que não serve é marcado como "Descartado", sem apagar (por delegação sua, 22/12).
```

## 0. Contexto fixo

- **Item:** nó `PROVISOES-AGENDADAS`, linha da `PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20` §4 e a Q5 (§5).
- **Autorização:** dono, chat, 22/12/2026, questionário: "Aceitar as recomendações, com reconferência (Recomendado)"
  (ratifica F-FA-2 → a, que é a Q5 a) e "Plano agora, código depois (Recomendado)". Fonte:
  `D-2026-12-22-LIDER-DE-MERCADO` (#1731) e `D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS`. O campo `autorizacao` do nó diz
  "Cobre o ADR, esta nota e o BRIEF. Não cobre código". Cobre exatamente este documento.
- **Insumos:** `ADR-PROVISAO-AGENDADA` (L1 a L9 e os cinco pontos da §7); `ADR-RATEIO-CALCULADO` (a exceção ao L2, que
  não é deste nó); `ADR-INCR-APPROVAL-maker-checker`; o código da aprovação, da depreciação e dos jobs (§1); o dossiê
  [`pesquisas-legais/provisoes-agendadas`](../../pesquisas-legais/provisoes-agendadas/relatorio.md).
- **Vizinhos:** consome [[CONT-06]] (rascunho e aprovação) e o molde de job de `server/src/jobs/`. É consumido pelo
  [[FECHAMENTO-ASSISTIDO]] (item `PROVISIONS_POSTED`, BRIEF em `origin/dev/brief-fechamento`, §4.3: "o BRIEF da peça
  troca a função de leitura do id") e, depois, pelo rateio do mês (`ADR-RATEIO-CALCULADO` R7 e G20 do
  `PRE-ADR-GERENCIAL`: reusa o descarte de rascunho desenhado aqui).

## 1. O que o código faz hoje

### 1.1 O caminho do rascunho (conferido)

| # | Fato | Onde | Grau |
|---|---|---|---|
| 1 | `createDraft` grava `status 'Draft'`, `sourceType 'manual'`, `sourceId null`, sem número. **Não confere período** | `services/EntryApprovalService.ts:80-117` | verificado |
| 2 | Enviar congela um hash do conteúdo; aprovar confere o hash, o período aberto (dentro da transação) e dá o número | `:166-213`, `:239-310` | verificado |
| 3 | Aprovar em período não aberto responde 422 `ACCOUNTING_PERIOD_NOT_OPEN` | `:485-503`; `server/src/lib/errors.ts:218-224` | verificado |
| 4 | Segregação: criador e quem enviou não aprovam; só vale quando quem opera não é o dono do escopo | `:231-238`; `policies/AccountingPolicy.ts:287-289` | verificado |
| 5 | Rejeitar devolve a `Draft`; só `Draft` é editável | `:131`, `:340-350` | verificado |
| 6 | **Não existe descarte de rascunho.** As 6 rotas criam, editam, enviam, aprovam, rejeitam e listam | `server/src/routes/entryApprovals.ts:20-25`; `journalEntry.delete` em `server/src` = 0 | verificado |
| 7 | `JournalEntry` tem `@@unique([userId, unitId, sourceType, sourceId])`; `status` é texto livre; não tem `deletedAt` | `server/prisma/schema.prisma`, modelo `JournalEntry` | verificado |
| 8 | Saldo e relatório leem por lista positiva: `LEDGER_STATUSES = ['Posted','Reconciled','Reversed']` | `models/ledgerStatus.ts:18` | verificado (a constante); inferido (que todo leitor a usa) |
| 9 | Conta com partida, **mesmo de rascunho**, não pode ser excluída. Conta sem partida pode, mesmo citada em outro cadastro | `services/PostingService.ts:1091-1105`; `repositories/PostingRepository.ts:48-50` | verificado |
| 10 | Conta não tem "ativa/inativa": sai por `deletedAt` ou vira sintética (`acceptsEntries = false`) | `schema.prisma`, modelo `Account`; `:441-449` | verificado |
| 11 | Período: `FUTURE → OPEN → SOFT_CLOSED ⇄ OPEN → HARD_CLOSED`; o definitivo não reabre; a linha do mês pode nem existir | `services/PeriodService.ts:16-21` | verificado |
| 12 | Job: timer no processo, trava só local, desligado em teste; ator `PLATFORM` no escopo | `server/src/jobs/LegalParamsRecalcScheduler.ts:30-90`; `services/TaxAssessmentRecalcService.ts:26,262` | verificado |
| 13 | A tela de aprovações lista rascunhos sem filtro de status no servidor e não lê `sourceType` | `my-app/features/accounting/components/EntryApprovalsPanel.tsx:248-254` | verificado |
| 14 | Funcionário não alcança `accounting` nem `entry-approvals` (famílias "só dono") | `server/src/middleware/tenantMemberGate.ts:30,62-98` | verificado |

### 1.2 Quem já gera lançamento repetido ou provisão, e o destino de cada um

A regra: **cada número tem um caminho só.** O que já tem gerador com regra em código continua nele. O lançamento
agendado serve ao que hoje não tem gerador nenhum.

| Gerador | Onde | Como nasce | Destino |
|---|---|---|---|
| Depreciação e amortização de benfeitoria | `services/DepreciationService.ts:129,219-269`; rota `fixed-assets/depreciation/run` (`routes/accounting.ts:567`) | Cálculo em código, por botão; **posta direto**; chave `<bem>:<AAAA-MM>` | **Fica.** O modelo não pode usar a conta de depreciação acumulada de nenhuma classe (PA-6) |
| Provisão de IRPJ/CSLL, PIS/Cofins, Simples e IBS/CBS | `models/taxAssessmentProvisao.ts:14-25`; `sourceType 'tax_assessment'` | Apuração confirmada por pessoa; posta | **Fica.** Aviso no formulário; trava por conta só depois do insumo ausente 1 |
| Títulos a pagar e a receber, cartão e estoque | subrazões com conta-controle (`services/TieOutDiagnosticService.ts:182-235`) | Evento do subrazão; posta | **Fica.** O modelo não pode usar conta-controle (PA-6): partida ali sem título quebra o tie-out todo mês |
| Pacote vencido, encerramento do exercício, JCP e dividendos | `sale.package.expired`, `closing`, serviços próprios | Regra em código | **Fica.** Não são mensais por agenda |
| Folha: férias, 13º, salários, encargos | `server/src/features/dp/` não chama `postEntry` nem `createDraft` (busca = 0) | **Não gera nada** no razão | Lacunas já na caixa: `L-20261121-181950-5cb9` (ponte folha → razão) e `L-20261120-200002-5fda` (contas de folha). Até a ponte existir, a pessoa pode agendar a provisão com valor digitado. Quando a ponte entrar, o BRIEF dela manda encerrar esses modelos (§7, escolha 9) |
| Apropriação de despesa antecipada (seguro, assinatura) | não existe (busca `prepaid|antecipad` só acha pacote e IBS/CBS) | — | **Entra aqui**, como modelo comum com fim marcado (12 parcelas = `endMonth`) |
| Lançamento recorrente (aluguel sem título, contingência, PCLD estimada) | não existe | — | **Entra aqui** |
| Rateio do mês | `ADR-RATEIO-CALCULADO` (planejado) | Cálculo em código, rascunho | **Outro caminho, de propósito.** Reusa só o descarte (PA-17) |
| Importação CSV de lançamentos | `services/DataExchangeImportService.ts` | Pessoa sobe arquivo | **Fica**, como alternativa |

## 2. A fronteira com o motor rejeitado

A rejeição fala de três coisas: template **no caminho do razão**, ninguém valida que **balanceia**, ninguém responde
pela **versão** (`docs/plano/rejeitadas/R-motor-regras.md:20`). O que este BRIEF pode e não pode, em uma tabela:

| O sistema pode | O sistema não pode (e o critério que quebra) |
|---|---|
| Guardar partidas escritas por pessoa | Ter campo de condição, fórmula, percentual, gatilho ou "lançar sozinho" (critérios 9 e 10) |
| Decidir **quando** copiar, pela data | Decidir **se** copia olhando saldo, venda ou qualquer evento (critério 13) |
| Copiar as partidas da versão vigente, uma a uma | Mudar conta, valor ou dimensão na cópia; trocar conta indisponível (critérios 11 e 16) |
| Criar rascunho | Enviar, aprovar, postar ou estornar (critérios 12 e 14) |
| Inverter as partidas de um lançamento **que uma pessoa aprovou** | Calcular o valor da reversão (critério 15) |
| Pôr `(AAAA-MM)` no fim do histórico | Trocar variável dentro do texto (critério 11) |

As seis linhas da direita são invariantes. Pedido que fure uma delas não é item de BRIEF: é ADR novo, com decisão do
dono (ADR §6). A exceção do rateio (`ADR-RATEIO-CALCULADO`) não passa por este código.

## 3. Desenho em uma página

```
pessoa ──cria/edita──▶ ScheduledEntry (agenda) ──▶ ScheduledEntryVersion (partidas, imutável)
                              │
job de hora em hora ou botão "Gerar agora"
                              ▼
        para cada competência vencida sem execução (a mais antiga primeiro)
                              │  uma transação: ScheduledEntryRun + JournalEntry 'Draft'
                              ▼
   rascunho (sourceType 'scheduled_entry', sourceId '<agenda>:<AAAA-MM>', criador PLATFORM)
                              │  daqui em diante é o caminho de hoje, sem mudança
                              ▼
        pessoa edita ─▶ envia ─▶ (outra) pessoa aprova ─▶ Posted
```

- **Competência** é `AAAA-MM`. A data do rascunho é o `entryDay` da agenda naquele mês (31 = último dia).
- **Vencida** = hoje, em `America/Sao_Paulo`, é igual ou depois da data do rascunho. O relógio é injetado.
- **Reversão** (agenda com `reverseNextMonth`): quando o lançamento da competência está `Posted` e não foi estornado,
  a passada seguinte cria **outro rascunho**, com as partidas invertidas do lançamento aprovado, datado do dia 1 do mês
  seguinte. É lançamento novo, não estorno: o original continua "Lançado" (ITG 2000 (R1), itens 31 e 33; §8, P1).
- **Dois lugares gravados, uma transação.** A execução e o rascunho nascem juntos; `journalEntryRepo.create` e
  `writeLegs` aceitam `tx` (`:89-105`, `:452-473`). Não há passo entre os dois para cair no meio. `postEntry` não é
  chamado.

### Simulação com números

Modelo "Provisão para contingência trabalhista", mensal, dia 31, com reversão. A conta `2.1.9.01 Provisões` é criada
pela pessoa: o plano padrão não tem conta de provisão (`fixtures/ChartOfAccountsFixture.ts:55-76`, verificado).

| Quando | Quem | Lançamento | Estado | Saldo de `2.1.9.01` |
|---|---|---|---|---|
| 31/01 | job | D `4.1` 1.200,00 · C `2.1.9.01` 1.200,00, "Provisão … (2027-01)" | `Draft` | 0,00 |
| 02/02 | pessoa A | edita para 1.350,00 e envia | `PendingApproval` | 0,00 |
| 03/02 | pessoa B | aprova (janeiro aberto) | `Posted`, com número | 1.350,00 C |
| 03/02, passada seguinte | job | D `2.1.9.01` 1.350,00 · C `4.1` 1.350,00, data 01/02, "Reversão: Provisão … (2027-01)" | `Draft` | 1.350,00 C |
| 28/02 | job | cópia de fevereiro, 1.200,00 (o modelo não mudou) | `Draft` | 1.350,00 C |

Sem cartão, banco nem subrazão: o modelo recusa conta-controle (PA-6).

## 4. Checklist de comportamentos

Cada item numerado é **um commit**, com o id `PA-<n>` no título.

### PR-1 — Núcleo: tabelas, modelo, agenda e a fronteira (sem rota)

- **PA-1.** Migração só com `CREATE TABLE`: `ScheduledEntry`, `ScheduledEntryVersion`, `ScheduledEntryVersionLine`,
  `ScheduledEntryRun` (§5.1). Nenhuma tabela existente muda.
- **PA-2.** `models/scheduledEntry.ts`: constantes (`SCHEDULED_ENTRY_SOURCE_TYPE = 'scheduled_entry'`,
  `SCHEDULED_REVERSAL_SOURCE_TYPE = 'scheduled_entry.reversal'`, estados, motivos) e as funções puras
  `competencesOf(agenda)`, `entryDateOf(competência, entryDay)`, `isDue(competência, entryDay, hojeSP)`.
- **PA-3.** Repositórios `ScheduledEntryRepository` e `ScheduledEntryRunRepository` (+ interfaces), todos com `tx`.
  Soft-delete na agenda. Versão e linhas só se criam, nunca se alteram.
- **PA-4.** Policy: `canManageScheduledEntries(scope)` e `canReadScheduledEntries(scope)`, no par manage/read do módulo
  (`policies/AccountingPolicy.ts:119-130`).
- **PA-5.** `ScheduledEntryService`: criar, editar (nova versão), pausar, retomar, encerrar, excluir. Toda mudança é
  CAS em `version`, na mesma transação da escrita e do evento de trilha. Gravar exige partidas que fecham, mínimo 2,
  contas analíticas vivas do escopo e dimensões válidas, pelas mesmas funções do rascunho (`:395-449`); erro é 400.
- **PA-6.** Contas reservadas: `ReservedAccountReader` devolve as contas que outro gerador controla — as quatro
  contas-controle do tie-out (`services/TieOutDiagnosticService.ts:182-235`) e a depreciação acumulada de cada classe
  (`FixedAssetClass.accumulatedDepreciationAccountId`). Modelo com uma delas responde 400
  `SCHEDULED_ENTRY_ACCOUNT_RESERVED`, com o código da conta.
- **PA-7.** DTOs Zod `.strict()` (§5.2), snapshot de shape e a lista fechada de eventos em `auditCanonical.ts` e
  `auditFreeTextMask.ts` (§5.4).
- **PA-8.** Guardas da fronteira: (a) teste que compara as colunas das quatro tabelas com uma lista exata; (b) regra
  `PA1-scheduled-entry-never-posts` no `server/.dependency-cruiser.cjs` (§5.5).

### PR-2 — Cópia, reversão e job

- **PA-9.** Porta `IScheduledDraftWriter`, implementada pelo `EntryApprovalService`, com **um** método:
  `createSystemDraft(tx, scope, { date, description, lines, sourceType, sourceId })`. Reusa `writeLegs` e o evento
  `entry.drafted` (com `actorType 'SYSTEM'`). `createdById` = `PLATFORM`. `createDraft` de hoje não muda.
- **PA-10.** `ScheduledEntryRunService.generate(scope, agenda, competência, origem)`: confere agenda `ACTIVE` e
  competência vencida, lê a versão vigente, confere contas e dimensões, confere o período, e grava execução + rascunho
  numa transação. `P2002` na chave única vira "já existe" e devolve a execução que existe.
- **PA-11.** Desvios com registro (execução `SKIPPED`, sem rascunho): período `HARD_CLOSED` → `PERIOD_HARD_CLOSED`;
  conta excluída ou sintética → `ACCOUNT_UNAVAILABLE` com o código; dimensão inativa → `DIMENSION_UNAVAILABLE`.
  Período ausente, `FUTURE`, `OPEN` ou `SOFT_CLOSED`: o rascunho **nasce** (a aprovação é que confere o período, fato 3).
- **PA-12.** `generateReversal`: para execução `GENERATED` de agenda com `reverseNextMonth`, cujo lançamento está
  `Posted` ou `Reconciled`, com `reversedById` nulo e sem execução `REVERSAL`: rascunho com as partidas do lançamento
  **como aprovado**, débito e crédito trocados, mesmas dimensões, data = dia 1 do mês seguinte à competência.
- **PA-13.** `runDue(limite = 200)`: varre agendas `ACTIVE` de todos os donos, por `(userId, unitId)`, com escopo de
  plataforma; por agenda, até 12 competências vencidas sem execução, a mais antiga primeiro; depois as reversões.
  Erro esperado vira `SKIPPED`; erro inesperado conta em `falhas`, vai ao log e **não** vira `SKIPPED`.
- **PA-14.** `ScheduledEntryScheduler` (clone de `LegalParamsRecalcScheduler`), `SCHEDULED_ENTRIES_INTERVAL_MS`
  (padrão 3.600.000) e `…_INITIAL_DELAY_MS` (60.000); `start()` em `server/src/server.ts`; eventos `job.*` que já existem.
- **PA-15.** `retry(execução)`: só `SKIPPED`; refaz a cópia com a versão vigente; CAS no estado da execução.

### PR-3 — Rotas

- **PA-16.** Família nova `/api/scheduled-entries` (§5.3), controller, `docs.paths.ts`, `openapi.json`, entrada
  `dono('scheduled-entries')` no `tenantMemberGate.ts`. `GET /api/accounting/entries` e a fila de aprovação passam a
  devolver `sourceType` (campo novo na resposta; nada sai).

### PR-4 — Dispensa

- **PA-17.** `EntryApprovalService.discardSystemDraft(scope, id, { expectedVersion, reason })`: só `Draft`, sem número,
  com `sourceType` na lista `DISCARDABLE_SOURCE_TYPES` (os dois deste nó; o rateio acrescenta o dele). F-PA-1 (a):
  CAS para `status 'Discarded'` + evento `entry.discarded`. Entra na porta `IScheduledDraftWriter`.
- **PA-18.** `POST /runs/:runId/dismiss`: execução `GENERATED` com rascunho `Draft`, ou `SKIPPED` → `DISMISSED`, com
  motivo de 10 a 500 caracteres. Uma transação com o PA-17. Dispensada não volta e não é regerada.

### PR-5 — Aviso no fechamento (espera o PR-1 do `BE-INCR-FECHAMENTO-ASSISTIDO`)

- **PA-19.** Troca a leitura do item `PROVISIONS_POSTED` (regra na §5.6) e a contagem do teste do item FA-5 de lá.

### PR-6 — Tela

- **PA-20.** Aba `agendados` no `AccountingView` (`my-app/features/accounting/AccountingView.tsx:58-63`): lista de
  agendas, formulário e lista de execuções por competência. As partidas usam o editor do `JournalEntryModal`.
- **PA-21.** Ações: pausar, retomar, encerrar, excluir, "Gerar agora", "Tentar de novo", "Abrir rascunho" (leva à aba
  `aprovacoes`) e "Dispensar" (só se o PR-4 entrou). Selo "Agendado" no rascunho da aba de aprovações.
- **PA-22.** Quatro estados, 375 px, teclado, chaves `scheduledEntries.*` em `pt` e `en`, textos de aviso da §5.7.

## 5. Contratos e bordas

### 5.1 Tabelas (Prisma first-class, no centro)

```prisma
model ScheduledEntry {
  id String @id @default(cuid())
  userId String               // + unitId (escopo)
  name String                 // até 120
  status String @default("ACTIVE")   // ACTIVE | PAUSED | ENDED
  intervalMonths Int          // 1 | 3 | 12
  startMonth String           // AAAA-MM
  endMonth String?            // AAAA-MM, inclusive
  entryDay Int                // 1..31; 31 = último dia do mês
  reverseNextMonth Boolean @default(false)
  currentVersionNumber Int @default(1)
  version Int @default(1)     // CAS
  createdById String
  deletedAt DateTime?         // + createdAt e updatedAt, como nas outras tabelas
  @@index([userId, unitId, status])
}
model ScheduledEntryVersion {   // imutável
  id String @id @default(cuid())
  scheduledEntryId String
  versionNumber Int
  description String          // histórico, até 500
  createdById String          // + createdAt
  @@unique([scheduledEntryId, versionNumber])
}
model ScheduledEntryVersionLine { // imutável
  id String @id @default(cuid())
  versionId String
  position Int
  accountId String            // FK Account, onDelete: Restrict
  debitCents BigInt @default(0)
  creditCents BigInt @default(0)
  dimensionValueIds String @default("[]")  // JSON de ids, validado por Zod na leitura
}
model ScheduledEntryRun {
  id String @id @default(cuid())
  userId String               // + unitId (escopo)
  scheduledEntryId String
  competence String           // AAAA-MM
  kind String                 // COPY | REVERSAL
  versionNumber Int
  status String               // GENERATED | SKIPPED | DISMISSED
  skipReason String?          // PERIOD_HARD_CLOSED | ACCOUNT_UNAVAILABLE | DIMENSION_UNAVAILABLE
  skipDetail String?
  journalEntryId String?
  trigger String              // JOB | MANUAL
  triggeredById String?
  dismissedById String?
  dismissReason String?       // + createdAt e updatedAt
  @@unique([scheduledEntryId, competence, kind])
  @@index([userId, unitId, competence])
}
```

A lista de colunas acima é a do teste do PA-8 (a). Coluna nova quebra o teste; quem a quiser muda a lista, e a mudança
fica visível para o revisor. Nada disto mora em `AccountingScopeSettings`: é entidade própria (critério 22).

### 5.2 Entradas e saídas (esboço Zod)

```ts
const YearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const CreateScheduledEntrySchema = z.object({
  unitId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(500),
  lines: z.array(PostEntryLineSchema).min(2).max(50),   // dtos/PostingDto.ts:51 — accountCode, centavos, dimensions
  intervalMonths: z.union([z.literal(1), z.literal(3), z.literal(12)]),
  startMonth: YearMonth,
  endMonth: YearMonth.nullable(),
  entryDay: z.number().int().min(1).max(31),
  reverseNextMonth: z.boolean(),
}).strict();
export const UpdateScheduledEntrySchema = CreateScheduledEntrySchema.extend({ expectedVersion: z.number().int().min(1) }).strict();
export const ScheduledEntryStatusSchema = z.object({
  unitId: z.string().min(1), expectedVersion: z.number().int().min(1), action: z.enum(['PAUSE', 'RESUME', 'END']),
}).strict();
export const GenerateRunSchema = z.object({ unitId: z.string().min(1), competence: YearMonth }).strict();
export const DismissRunSchema = z.object({ unitId: z.string().min(1), reason: z.string().trim().min(10).max(500) }).strict();
export const ListRunsQuerySchema = z.object({
  unitId: z.string().min(1), competence: YearMonth.optional(),
  status: z.enum(['GENERATED', 'SKIPPED', 'DISMISSED']).optional(),
  page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(50),
}).strict();

export const ScheduledEntryViewSchema = z.object({
  id: z.string(), name: z.string(), status: z.enum(['ACTIVE', 'PAUSED', 'ENDED']),
  intervalMonths: z.number(), startMonth: YearMonth, endMonth: YearMonth.nullable(), entryDay: z.number(),
  reverseNextMonth: z.boolean(), version: z.number(), currentVersionNumber: z.number(), description: z.string(),
  lines: z.array(z.object({ accountCode: z.string(), accountName: z.string(), debitCents: z.number(),
    creditCents: z.number(), dimensions: z.array(z.string()) })),
  nextCompetence: YearMonth.nullable(),          // null em PAUSED, ENDED ou depois do fim
  unavailableAccountCodes: z.array(z.string()),  // conta do modelo que sumiu; a tela avisa antes do job
});
export const ScheduledEntryRunViewSchema = z.object({
  id: z.string(), scheduledEntryId: z.string(), scheduledEntryName: z.string(), competence: YearMonth,
  kind: z.enum(['COPY', 'REVERSAL']), status: z.enum(['GENERATED', 'SKIPPED', 'DISMISSED']),
  skipReason: z.string().nullable(), skipDetail: z.string().nullable(), versionNumber: z.number(),
  modelChangedSince: z.boolean(),                // versão da execução < versão vigente
  journalEntryId: z.string().nullable(), entryStatus: z.string().nullable(), entryDate: z.string().nullable(),
  originReversed: z.boolean(),                   // só em REVERSAL: o original foi estornado depois
  periodStatus: z.enum(['MISSING', 'FUTURE', 'OPEN', 'SOFT_CLOSED', 'HARD_CLOSED']),
  trigger: z.enum(['JOB', 'MANUAL']), createdAt: z.string(),
});
```

Centavos trafegam como inteiro (`number`, teto `MAX_CENTS`), como no rascunho de hoje, e gravam `BigInt`.

### 5.3 Rotas (família `scheduled-entries`, só dono) e bordas de cada uma

| Rota | Faz | Erros |
|---|---|---|
| `GET /` `?unitId&status&page&pageSize` | lista agendas | 403 sem `canRead` |
| `POST /` | cria agenda e versão 1 | 400 desbalanceado, conta inexistente ou sintética, `…_ACCOUNT_RESERVED`, `START_IN_PAST`, `END_BEFORE_START`, chave desconhecida |
| `GET /:id` | agenda, versão vigente e histórico de versões | 404 |
| `PUT /:id` | edita; cria versão N+1 | 409 `CONFLICT` (versão velha); 400 `START_LOCKED` se já há execução e `startMonth` mudou; 400 em `ENDED` |
| `POST /:id/status` | pausa, retoma, encerra | 409 versão; 400 transição inválida (`ENDED` é final) |
| `DELETE /:id` `?unitId&expectedVersion` | soft-delete | 409 `HAS_OPEN_DRAFTS` se há rascunho `Draft` ou `PendingApproval` dela |
| `GET /runs` | execuções, filtro por competência e estado | — |
| `POST /:id/generate` | "Gerar agora" de uma competência | 400 `NOT_DUE` (competência futura ou fora da agenda); 400 se não `ACTIVE`; 200 com a execução que já existe |
| `POST /runs/:runId/retry` | refaz `SKIPPED` | 400 se não `SKIPPED`; 200 `SKIPPED` de novo se o motivo continua |
| `POST /runs/:runId/dismiss` (PR-4) | dispensa | 400 se o rascunho está `PendingApproval` ou `Posted`; 400 se já `DISMISSED` |

- **Erro de negócio é 400 ou 409, nunca 401.** Id de outro tenant ou de outra unidade responde 404. **Dado antigo:**
  não há; rascunho manual segue `sourceType 'manual'` e lançamento de antes não tem execução.
- **Repetição:** `POST /` duas vezes cria duas agendas (não há chave natural; a tela desliga o botão no envio).
  `generate`, o job e `retry` são idempotentes pela chave `(agenda, competência, tipo)` e pela chave do `JournalEntry`.
- **Concorrência:** duas edições com a mesma `expectedVersion` → uma 200, outra 409. Job e botão na mesma competência →
  uma execução, um rascunho; o perdedor lê a que existe. Pausar enquanto o job roda: a cópia confere `ACTIVE` dentro da
  transação; quem gravar primeiro vence, e não fica rascunho de agenda pausada **depois** da pausa.
- **Quem pode:** `canManageScheduledEntries` para escrever, `canRead…` para ler. O job usa o ator `PLATFORM`. A rota
  `generate` exige pessoa; o criador do rascunho continua `PLATFORM` e a pessoa fica em `triggeredById`.
- **Contagem:** 12 competências por agenda por passada; 200 agendas por passada; o resto fica para a passada seguinte.
  São limites que adiam, não que recusam. `lines` até 50 e `pageSize` até 100 recusam com 400.
- **Efeito ao lado:** só `journal_entries`, `postings`, `posting_dimensions`, as quatro tabelas e a trilha.

### 5.4 Trilha

Eventos novos, com os campos da carga: `scheduled_entry.created` e `.updated` (`name`, `versionNumber`,
`intervalMonths`, `startMonth`, `endMonth`, `entryDay`, `reverseNextMonth`, `lineCount`, `sumDebitCents`);
`.status_changed` (`from`, `to`); `.deleted`; `scheduled_entry.run_generated` (`competence`, `kind`, `versionNumber`,
`journalEntryId`, `trigger`); `.run_skipped` (`competence`, `kind`, `skipReason`, `skipDetail`); `.run_dismissed`
(`competence`, `kind`, `reason`); `entry.discarded` (`sourceType`, `reason`). Texto livre (`name`, `reason`) entra na
máscara de `auditFreeTextMask.ts`.

### 5.5 A regra de arquitetura do PA-8 (b)

`PA1-scheduled-entry-never-posts`, em `server/.dependency-cruiser.cjs`:

- de `**/ScheduledEntry*.ts` (serviços, repositórios, job e controller) é proibido importar `PostingService`,
  `EntryApprovalService`, `services/bridges/**`, `domain/mappers/**`, `features/dynamicTables/**` e `paises/**`.
  O único acesso ao razão é a porta `IScheduledDraftWriter`;
- de `services/bridges/**`, `domain/mappers/**` e `features/dynamicTables/**` é proibido importar `**/ScheduledEntry*`.
  Nenhum evento de venda, título ou plugin dispara cópia.

A porta tem **dois** métodos e nenhum outro: `createSystemDraft` e, depois do PR-4, `discardSystemDraft`. Um teste de
tipo (`// @ts-expect-error`) prova que `approveEntry`, `submitForApproval` e `postEntry` não existem nela.

### 5.6 A leitura do item `PROVISIONS_POSTED` (PA-19)

Para o período P (um mês de um escopo):

- **Não se aplica** (`NO_DATA`): nenhuma agenda não excluída tem competência em P e nenhuma execução tem rascunho
  datado em P.
- **Pendente, recusa** (`FAIL`), com contagem = soma de:
  1. execuções `GENERATED` cujo lançamento está `Draft` ou `PendingApproval` e tem **data** em P;
  2. execuções `SKIPPED` com competência P e motivo diferente de `PERIOD_HARD_CLOSED`;
  3. agendas `ACTIVE` com competência P já vencida (hoje ou o fim de P, o que vier antes) e sem execução.
- **Ok** (`PASS`): nos outros casos. Dispensada, lançada e lançada-e-estornada não contam como pendência.
- `resolveTab = 'agendados'`. A data vale mais que a competência no caso 1: se a pessoa mudou a data do rascunho para o
  mês seguinte, a pendência vai junto. Agenda `PAUSED` não gera pendência no caso 3 (pausar é decisão de pessoa).

### 5.7 Tela

- Aba "Lançamentos agendados". Lista: nome, periodicidade, próxima competência, estado, aviso de conta indisponível.
- Formulário: nome, histórico, partidas, periodicidade (mensal, trimestral, anual), mês de início, mês de fim
  (opcional), dia do lançamento (1 a 28 ou "último dia"), "criar rascunho de reversão no dia 1 do mês seguinte".
- Três avisos fixos no formulário: "O sistema copia este lançamento. Ele não calcula valor: se o valor muda todo mês,
  altere no rascunho."; "Depreciação, tributos apurados, títulos e estoque já são lançados pelo sistema. Não os agende
  aqui."; "No Lucro Real, só as provisões de férias e de 13º são dedutíveis; as outras pedem ajuste no e-Lalur" (Lei
  9.249/1995, art. 13, I; RIR/2018, arts. 339, 342 e 343).
- Execuções: competência, tipo, estado, estado do rascunho, período, selos "modelo mudou depois", "origem estornada"
  e "período não está aberto".

## Critérios de aceite (DoR)

**Caminho feliz**

1. **Dado** uma agenda `ACTIVE` mensal com `entryDay 31`, início `2027-01` e duas partidas de 120000 centavos,
   **quando** o job roda com o relógio em 31/01/2027 12:00 de São Paulo, **então** existe uma execução `COPY`
   `GENERATED` de `2027-01` e um lançamento `Draft`, datado de 2027-01-31, `sourceType 'scheduled_entry'`,
   `sourceId '<agenda>:2027-01'`, sem número, com as duas partidas iguais às do modelo e histórico terminado em
   `(2027-01)` — *Verificação:* `ScheduledEntryRunService.integration.test.ts`
2. **Dado** o rascunho do critério 1 e segregação ligada (quem opera não é o dono), **quando** a pessoa A o envia e
   tenta aprovar, **então** recebe 403; **e quando** a pessoa B aprova com janeiro `OPEN`, **então** o lançamento fica
   `Posted` com número — *Verificação:* `scheduledEntries.acceptance.test.ts`
3. **Dado** operador único (dono do escopo), **quando** ele envia e aprova o rascunho, **então** o lançamento fica
   `Posted` — *Verificação:* acceptance
4. **Dado** uma agenda com `reverseNextMonth` cuja cópia de `2027-01` foi editada para 135000 e aprovada, **quando** o
   job roda em 03/02/2027, **então** nasce uma execução `REVERSAL` e um `Draft` datado de 2027-02-01, com as mesmas
   contas e dimensões, débito e crédito trocados e valor 135000 (o aprovado, não o do modelo) — *Verificação:* integration
5. **Dado** a agenda do critério 1 editada em 10/02 (valor 150000, versão 2), **quando** o job roda em 28/02,
   **então** a cópia de `2027-02` tem 150000 e `versionNumber 2`, e o lançamento de janeiro e a execução dele
   continuam com 120000 e `versionNumber 1` — *Verificação:* integration
6. **Dado** uma agenda trimestral com início `2027-01` e fim `2027-07`, **quando** o job roda todo dia de janeiro a
   dezembro de 2027, **então** existem cópias de `2027-01`, `2027-04` e `2027-07`, e nenhuma outra — *Verificação:*
   `scheduledEntry.test.ts` (função pura) e integration
7. **Dado** o servidor parado de 20/01 a 05/04 com uma agenda mensal ativa, **quando** o job volta a rodar, **então**
   nascem as cópias de `2027-01`, `2027-02` e `2027-03`, da mais antiga para a mais nova, cada uma com a data do seu
   mês — *Verificação:* integration

**A fronteira (cada um quebra se alguém a atravessar)**

8. **Dado** qualquer estado do banco, **quando** o job roda, **então** o balancete de antes e o de depois são iguais e
   a contagem de lançamentos em `LEDGER_STATUSES` não muda — *Verificação:* integration
- [ ] 9. As colunas de `ScheduledEntry`, `ScheduledEntryVersion`, `ScheduledEntryVersionLine` e `ScheduledEntryRun` são
      exatamente as da §5.1, e nenhum nome de coluna ou de chave de DTO casa com
      `/condition|formula|expression|percent|rule|trigger|script|autopost|threshold/i` — *Verificação:*
      `scheduledEntryFrontier.test.ts` (unit, lê o DMMF do Prisma e os schemas Zod)
- [ ] 10. `POST /api/scheduled-entries` com cada uma das chaves `condition`, `formula`, `percentOf`, `autoPost`,
      `triggerEvent` responde 400 e não grava agenda — *Verificação:* acceptance
11. **Dado** 50 modelos válidos gerados ao acaso (2 a 50 partidas, com e sem dimensão) e um histórico que contém
    `{{mes}}` e `${valor}`, **quando** cada um é copiado, **então** as partidas do rascunho são iguais às da versão em
    conta, débito, crédito, dimensões e ordem, e o histórico é o do modelo, caractere a caractere, mais ` (AAAA-MM)`
    — *Verificação:* `ScheduledEntryRunService.test.ts` (unit, com repositórios em memória)
- [ ] 12. `npm run check:arch` falha se um arquivo `ScheduledEntry*` importar `PostingService`, `EntryApprovalService`,
      `bridges/**`, `mappers/**`, `dynamicTables/**` ou `paises/**`, e se `bridges/**`, `mappers/**` ou
      `dynamicTables/**` importarem `ScheduledEntry*`; a regra tem um caso de prova no teste das regras de arquitetura
      — *Verificação:* `npm run check:arch` e o teste da regra
13. **Dado** uma venda finalizada, um título baixado e uma linha de DynamicTable gravada no mesmo dia, sem agenda
    vencida, **quando** o job roda, **então** nenhuma execução nasce — *Verificação:* integration
- [ ] 14. A porta `IScheduledDraftWriter` não tem `approveEntry`, `submitForApproval`, `postEntry` nem `reverseEntry`
      (caso `// @ts-expect-error` para cada um), e depois de qualquer passada do job todo lançamento com `sourceType`
      deste nó criado na passada está `Draft`, com `entryNumber`, `fiscalYear`, `submittedById` e `approvedById` nulos
      — *Verificação:* unit (tipo) e integration
15. **Dado** uma cópia aprovada e depois estornada por pessoa (`reversedById` preenchido), **quando** o job roda,
    **então** não nasce execução `REVERSAL` — *Verificação:* integration
16. **Dado** um modelo cuja conta `2.1.9.01` foi excluída depois de gravado, **quando** o job roda na competência,
    **então** a execução é `SKIPPED` com `ACCOUNT_UNAVAILABLE` e `skipDetail '2.1.9.01'`, não há rascunho, e nenhuma
    outra conta aparece em lugar dela — *Verificação:* integration

**Bordas**

17. **Dado** o job e o "Gerar agora" chamados ao mesmo tempo para a mesma agenda e competência, **quando** os dois
    terminam, **então** há uma execução e um lançamento, e as duas chamadas devolvem a mesma execução — *Verificação:*
    integration (`Promise.all`) e unit (repositório que lança `P2002`)
18. **Dado** duas edições da mesma agenda com a mesma `expectedVersion`, **quando** as duas chegam juntas, **então**
    uma responde 200 e a outra 409 `CONFLICT`, e existe uma versão nova só — *Verificação:* acceptance
19. **Dado** o mês da competência em `HARD_CLOSED`, **quando** o job roda, **então** a execução é `SKIPPED` com
    `PERIOD_HARD_CLOSED` e não há rascunho; **e dado** o mês `SOFT_CLOSED`, `FUTURE` ou sem linha de período,
    **então** o rascunho nasce e a execução mostra o `periodStatus` — *Verificação:* integration
20. **Dado** um rascunho agendado em `PendingApproval`, **quando** alguém tenta editá-lo, **então** recebe 400 (só
    rascunho é editável); **e dado** que foi rejeitado e editado, **quando** é reenviado, **então** o hash novo vale
    — *Verificação:* acceptance (comportamento de hoje, com `sourceType` deste nó)
21. **Dado** uma agenda com rascunho `Draft` aberto, **quando** ela é pausada, **então** o rascunho continua editável
    e aprovável e nenhuma cópia nova nasce; **e quando** se pede a exclusão, **então** responde 409 `HAS_OPEN_DRAFTS`
    — *Verificação:* acceptance
22. **Dado** um escopo com contador ativo, **quando** o dono cria, edita e pausa uma agenda, **então** recebe 201, 200
    e 200, e nenhuma linha de `AccountingScopeSettings` nem de proposta de política é escrita — *Verificação:* acceptance
- [ ] 23. Modelo desbalanceado, com uma partida só, com conta sintética, com conta de outro escopo, com
      `2.1.2.01` (conta-controle) ou com a depreciação acumulada de uma classe responde 400, com o código da conta
      quando for o caso — *Verificação:* `ScheduledEntryService.test.ts` (unit) e acceptance
- [ ] 24. `startMonth` anterior ao mês corrente responde 400 `START_IN_PAST`; `endMonth` anterior ao início responde
      400 `END_BEFORE_START`; `entryDay 31` em fevereiro de 2027 gera data 2027-02-28 — *Verificação:* unit
- [ ] 25. Agenda e execução de outro tenant ou de outra unidade respondem 404; funcionário (não dono) recebe 403
      `MEMBER_ROUTE_NOT_ENABLED` em toda a família — *Verificação:* acceptance e `tenantMemberGate.inventory.test.ts`
- [ ] 26. Uma agenda cuja cópia lança erro inesperado não impede as outras: a passada termina, `falhas = 1`, há
      `job.completed` em nível `warn`, e **não** nasce execução `SKIPPED` para ela — *Verificação:* unit
27. **Dado** uma execução `SKIPPED` por conta indisponível e o modelo corrigido (versão nova), **quando** a pessoa
    pede "Tentar de novo", **então** a execução passa a `GENERATED` com a versão nova e um rascunho — *Verificação:*
    integration
28. **Dado** um rascunho agendado `Draft` (PR-4), **quando** a pessoa o dispensa com motivo,
    **então** a execução fica `DISMISSED`, o lançamento fica `Discarded`, o balancete não muda, o job seguinte não
    cria outro para a mesma competência, e a dispensa de rascunho `manual` responde 400 — *Verificação:* acceptance
29. **Dado** o mês P com um rascunho agendado datado nele, uma execução `SKIPPED` por conta e uma agenda ativa vencida
    sem execução (PR-5), **quando** o checklist roda, **então** `PROVISIONS_POSTED` vem `FAIL` com `count = 3` e
    `resolveTab = 'agendados'`; **e dado** os três resolvidos (aprovado, dispensado, gerado e aprovado), **então**
    vem `PASS`; **e dado** nenhum agendamento em P, **então** `NOT_APPLICABLE` com `NO_DATA` — *Verificação:*
    integration, no arquivo de teste do checklist

**Tela**

- [ ] 30. Os quatro estados aparecem na aba (vazio com chamada "Criar o primeiro", carregando, erro com "Tentar de
      novo", 403) — *Verificação:* vitest
- [ ] 31. O formulário recusa enviar com débito ≠ crédito, mostra a diferença em reais e não oferece campo de
      percentual, fórmula nem condição — *Verificação:* vitest
- [ ] 32. Erro 400 e 409 do servidor aparecem no formulário e a sessão continua aberta (nenhum 401) — *Verificação:* vitest
- [ ] 33. A 375 px não há rolagem horizontal, e todo controle é alcançado por Tab e ativado por Enter ou Espaço —
      *Verificação:* runbook-tela (Playwright headless, `--device="iPhone 13"`, asserção `scrollWidth <= clientWidth`)
- [ ] 34. Toda chave `scheduledEntries.*` existe em `pt` e em `en` — *Verificação:* paridade no molde de
      `my-app/__tests__/lote3/locale-paridade-painel.test.ts`

- [ ] **Não funcional:** `GET /api/scheduled-entries` e `GET …/runs` têm p95 ≤ 500 ms no servidor com 50 mil
      lançamentos e 200 agendas no tenant (linha "Desempenho, lista" do destino §14; 20 chamadas, 19º valor); uma
      passada do job com 200 agendas vencidas termina em ≤ 60 s na máquina de desenvolvimento (número deste BRIEF,
      leitura da sessão) — *Verificação:* medição colada no PR-2 e no PR-3

## Fora de escopo

- Qualquer cálculo de valor, condição, gatilho por evento, postagem ou aprovação automática (ADR §6).
- Cálculo de férias e 13º e a ponte folha → razão (DP; lacunas `L-20261121-181950-5cb9` e `L-20261120-200002-5fda`).
- Rateio do mês (`ADR-RATEIO-CALCULADO`); calendário de obrigações e apuração (`CICLO-FISCAL`).
- Criar conta de provisão no plano padrão ou nos kits. A pessoa cria a conta.
- Descarte de rascunho **manual** (lacuna `L-20261222-190221-8f1f`).
- Agenda semanal, quinzenal ou por dia útil; aviso por e-mail ou WhatsApp de rascunho parado.
- Marca "indedutível" no modelo e ajuste automático no e-Lalur (§8, P2); trava por conta de tributo (insumo ausente 1).
- Abrir a família para funcionário ou para o contador em modo de governança.

## 6. Forks

### F-PA-1 — Como um rascunho de agenda que não serve é dispensado — **DECIDIDO → (a)** (arquitetura)

Que a dispensa precisa existir está respondido (§7, parte 3). O fork era a forma, porque mexe na tabela do razão. Foi
decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim").
Motivos: não apaga nada, dá para voltar atrás, e os relatórios já leem a lista fechada `LEDGER_STATUSES` (`Posted`,
`Reconciled`, `Reversed`; `models/ledgerStatus.ts:18`), que não vê o estado novo.

| Opção | O que faz | Custo real |
|---|---|---|
| **(a) Estado novo `Discarded` no `JournalEntry`** (recomendada) | O rascunho fica na tabela, fora de toda lista e de todo saldo; a chave `(sourceType, sourceId)` continua ocupada, então o job não recria | `status` é texto: sem migração. Risco: algum leitor que filtre "diferente de `Posted`" passar a ver o descartado; a busca achou só comparações positivas (`rg "status !== 'Posted'"`: 9 usos, todos sobre lançamento já postado), grau inferido. O PR-4 leva um teste por relatório |
| (b) Apagar o rascunho e as partidas | Some da tabela; a execução `DISMISSED` e a trilha guardam o motivo | Primeira exclusão física em `journal_entries`; contraria o soft-delete do Contrato; a chave única fica livre, e só a execução impede recriar. É o que o Odoo faz com rascunho nunca lançado |
| (c) Não dispensar | A pessoa deixa o rascunho parado | O item do fechamento reprova todo mês até alguém "fechar mesmo assim"; rascunho acumula na lista |

**Quem reusa:** o rateio do mês (G20 do `PRE-ADR-GERENCIAL`) e, se um dia for feito, o rascunho manual
(`L-20261222-190221-8f1f`).

## 7. Regra de produto consultada — `RESPONDIDO — D-2026-12-03-ODOO`

**Dúvida:** (1) que periodicidades e que fim tem um lançamento recorrente; (2) a reversão no período seguinte nasce
como e com que data; (3) rascunho gerado que não serve pode sair; (4) editar o modelo muda o que já foi gerado;
(5) o que acontece com a cópia quando o período está travado.
**Fonte:** Odoo, nas cinco partes.
**Regra adotada (D-2026-12-03-ODOO):**
1. Mensal, trimestral e anual, com data final opcional e inclusiva. → `intervalMonths` 1, 3, 12 e `endMonth`.
2. A reversão é outro lançamento, com data própria (padrão: o dia seguinte ao original), que nasce rascunho quando a
   data é futura. → rascunho datado do dia 1 do mês seguinte.
3. Rascunho nunca lançado pode ser removido pelo usuário. → a dispensa existe (a forma é o F-PA-1).
4. A cópia seguinte não altera as anteriores. → igual ao L5.
5. A cópia existe como rascunho mesmo com o período travado; a recusa vem na hora de lançar. → o rascunho nasce em
   período ausente, `FUTURE` ou `SOFT_CLOSED`.
**Sem resposta:** nenhuma.
**Contexto (não é regra):** no Odoo a recorrência **lança sozinha** na data (cron) e a cópia seguinte é feita do
último lançamento, não de um modelo fixo. As duas coisas são o contrário do ADR (L3 e L5): vale o nosso. Quando o
lançamento automático falha, o Odoo desliga a recorrência daquela entrada; aqui a agenda continua e a execução fica
`SKIPPED`.
**Opções configuráveis:** `auto_post` (`no`, `at_date`, `monthly`, `quarterly`, `yearly`; padrão `no`) e
`auto_post_until`. Trilha restritiva da empresa impede apagar o que já foi lançado uma vez.
**Onde vi:** `odoo/odoo@b90af5a` (20.0) — `addons/account/models/account_move.py` (campos `auto_post*`,
`_copy_recurring_entries`, `_autopost_draft_entries`, `unlink` e as duas guardas de exclusão, `button_draft`);
`addons/account/wizard/account_move_reversal.py` (`reverse_moves`); `addons/account/wizard/accrued_orders.py`
(`_compute_reversal_date`, `create_entries`).
**Busca negativa:** não se aplica.
**Configurações e ligações varridas:** `account_move.py` aberto nos trechos citados; `res_config_settings`,
`res_company`, `views/` e `static/src/` não varri (nenhuma parte saiu como "não responde").
**Não olhei:** ERPNext (o Odoo respondeu); a tela do Odoo para o campo de recorrência; `account_asset` (Enterprise).
**No Luminaris:** "recurring entry" = lançamento agendado; "lock date" = período não aberto. Conflito com o nosso nas
partes 1 a 5: nenhum. Onde o Odoo lança sozinho, vale o L3.

### Escolhas tomadas (rotina, além do ADR)

1. **Criador do rascunho = `PLATFORM`** (ADR §7.1). É o ator que os jobs já usam (fato 12). Com segregação ligada são
   duas pessoas; com operador único, uma. A regra de segregação não muda.
2. **Período** (ADR §7.2): só `HARD_CLOSED` pula. Nos outros o rascunho nasce, porque a aprovação já recusa período
   não aberto (fato 3) e a pessoa pode mudar a data do rascunho.
3. **Conta indisponível** (ADR §7.3): a cópia é pulada com registro. Não nasce rascunho com conta morta, porque a
   aprovação de hoje não confere se a conta ainda existe (`:276-286` lê a conta e segue se vier nula; inferido).
4. **Rascunho esquecido** (ADR §7.4): regra da §5.6.
5. **Contas reservadas** (PA-6): não está no ADR. É o que impede dois caminhos para o mesmo número. Vale só para o
   modelo; a pessoa ainda pode pôr a conta no rascunho à mão, como em qualquer rascunho manual.
6. **Reversão é lançamento novo**, não estorno (§8, P1), e copia o lançamento **aprovado**. Não cria `reversedById`.
7. **Início não retroativo** (`START_IN_PAST`): criar agenda não despeja rascunhos de meses passados. A recuperação
   do critério 7 vale só para meses depois do início.
8. **Família de rota própria**, só dono, em vez de engordar `routes/accounting.ts`.
9. **Modelo de férias ou 13º digitado convive com a futura ponte da folha** só até ela existir: o BRIEF da ponte
   precisa listar as agendas que usam as contas dela e pedir que a pessoa as encerre. Fica anotado aqui e na lacuna
   `L-20261121-181950-5cb9` (não editada: é nota para quem a pegar).
10. **Sem novo estado de agenda para "conta indisponível"**: a agenda segue `ACTIVE` e cada competência registra o
    desvio. A tela avisa antes, por `unavailableAccountCodes`.

## 8. Pendente de validação externa (contador)

Pesquisa: [`pesquisas-legais/provisoes-agendadas/relatorio.md`](../../pesquisas-legais/provisoes-agendadas/relatorio.md).
Nenhuma das três trava PR.

| # | Pergunta | O que a norma diz | Leitura adotada | Trava? |
|---|---|---|---|---|
| P1 | A reversão mensal de uma provisão correta pode sair como lançamento inverso comum, sem marcar o original como estornado? | ITG 2000 (R1), itens 31 e 33: estorno é correção de lançamento "feito erroneamente" | Lançamento novo. O estorno manual ([[T5]]) continua disponível | Não |
| P2 | Vale uma marca informativa "indedutível" no modelo, ou o controle pelo e-Lalur basta? | Lei 9.249/1995, art. 13, I; RIR/2018, arts. 339, 342 e 343 (só férias e 13º são dedutíveis para a empresa comum); art. 260, caput, I (adição); art. 261, parágrafo único, V (exclusão da reversão) | Sem marca; aviso fixo na tela. O ajuste segue manual no e-Lalur | Não |
| P3 | A lista de contas reservadas (quatro contas-controle e depreciação acumulada) está certa, e falta alguma? | Não é norma: é desenho | A lista do PA-6 | Não |

Não achado no acervo `ctresb/leis`: NBC TG 25, NBC TG 1000 e ITG 1000. Não baixados. O BRIEF não depende deles: o
sistema não decide o que é provisão.

## 9. Insumos ausentes e achados fora de escopo

**Insumos ausentes**

1. Onde cada apuração resolve a conta "a recolher" que a provisão do tributo credita. Vi só o caso das retenções
   (`services/WithholdingService.ts:40`, por papel no perfil fiscal). Sem lista única, a trava por conta de tributo não
   entra; fica o aviso da tela. Quem implementar o PA-6 **não** inventa a lista.
2. Se o contador ativo, em modo de governança, alcança `entry-approvals`. A tela só delega três abas
   (`AccountingView.tsx:114`). Não muda nada aqui; importa para saber quem revisa.
3. O BRIEF do fechamento não está na `main`. Os ids e os estados da §5.6 foram lidos em `origin/dev/brief-fechamento`.

**Achados fora de escopo:** rascunho manual não tem descarte → `L-20261222-190221-8f1f` (caixa de expansão). Folha
sem ponte para o razão e plano sem contas de folha → já na caixa (`…-5cb9`, `…-5fda`); não dupliquei.

## 10. Dado que já existe e como reverter

- Nenhum dado é migrado. As quatro tabelas nascem vazias. `journal_entries` não ganha coluna.
- `git revert` de qualquer PR: as tabelas ficam, vazias ou com agendas que ninguém mais lê. Rascunho já gerado
  continua um rascunho comum, editável e aprovável pelo caminho de hoje. Com o PR-4 revertido, lançamento `Discarded`
  fica fora de toda lista (nenhuma lista o pede).
- Desligar sem reverter: `SCHEDULED_ENTRIES_INTERVAL_MS` não desliga; para parar, pausar as agendas ou reverter o PA-14.

## 11. Testes-guarda (falham antes da mudança)

Critério 1 (não existe agenda nem job); 9 (as tabelas não existem; depois, quebra com coluna nova); 12 (a regra `PA1`
não existe); 14 (a porta não existe); 28 (não há descarte, fato 6); 29 (`PROVISIONS_POSTED` responde sempre "não se
aplica").

## 12. Fases e PRs

| PR | Itens | Testa junto | Arquivos (previsão) | Handoff |
|---|---|---|---|---|
| PR-1 núcleo | PA-1 a PA-8 | Agenda e versões pelo serviço, sem HTTP; a fronteira | 15 | Fecha com unit e integration do serviço verdes e `check:arch` |
| PR-2 cópia e job | PA-9 a PA-15 | Cópia, reversão, desvios e idempotência pelo serviço | 11 | Fecha com a medição do job no corpo do PR; PR-3 em contexto novo |
| PR-3 rotas | PA-16 | As 9 rotas pelo HTTP | 10 | Fecha com o acceptance verde e a medição das listas |
| PR-4 dispensa | PA-17, PA-18 | Dispensa e os relatórios que não podem ver `Discarded` | 9 | Depois do PR-3 |
| PR-5 fechamento | PA-19 | O item do checklist | 3 | Só começa com o PR-1 do fechamento na `main` |
| PR-6 tela | PA-20 a PA-22 | Aba, ações, i18n | 10 | Fecha com vitest verde e o build de produção |

Não cabe em menos: o PR-4 e o PR-5 existem porque cada um espera uma coisa de fora (um fork e um PR vizinho). Nenhum
PR quebra a `main` sozinho; não há `integration/`. O PR-1 tem 15 arquivos porque migração, 2 repositórios com
interface, serviço, DTO, modelo, policy, 3 testes e a regra de arquitetura não se testam separados.

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | Gravar modelo exige lançamento válido; a lista de colunas é exata; a regra `PA1` pega importação proibida | `cd server && npx jest src/features/accounting/services/__tests__/ScheduledEntryService src/features/accounting/models/__tests__/scheduledEntry --selectProjects unit` e `npm run check:arch` | Nenhuma tabela existente muda; nada em `DynamicTableService`, `RuleContext`, `RulePlugin`; `AccountingScopeSettings` intocado |
| PR-2 | A cópia é literal, é rascunho e é uma por competência; o job não posta | `cd server && npx jest src/features/accounting/services/__tests__/ScheduledEntryRunService --selectProjects unit` e o mesmo caminho com `--selectProjects integration --runInBand` | `PostingService` sem diff; `createDraft`, `submitForApproval`, `approveEntry` e `rejectEntry` sem mudança de comportamento; balancete igual antes e depois do job |
| PR-3 | As rotas respondem; outro tenant não lê; funcionário não entra | `cd server && npx jest src/controllers/__tests__/scheduledEntries --selectProjects acceptance` | `openapi-paths` e snapshot de DTO atualizados sem reordenar; erro de negócio nunca 401 |
| PR-4 | Dispensa só de rascunho de sistema; descartado não entra em relatório | `cd server && npx jest src/controllers/__tests__/scheduledEntries src/features/accounting/services/__tests__/EntryApprovalService --selectProjects acceptance unit` | Rascunho manual não é dispensável; nada numerado é tocado; `LEDGER_STATUSES` sem diff |
| PR-5 | O item reprova com rascunho parado, cópia pulada e agenda atrasada | `cd server && npx jest src/features/accounting/services/__tests__/ClosingChecklistService --selectProjects integration --runInBand` | Tabela, rota e DTO do checklist sem diff |
| PR-6 | Quatro estados, formulário sem campo de cálculo, 375 px | `cd my-app && npx vitest run features/accounting/components/__tests__/ScheduledEntriesPanel.test.tsx` | Paridade pt/en; nenhum texto fora de `scheduledEntries.*` |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/pa-1-agendados-nucleo` |
| Destino | `main` |
| Sobreposição | `server/prisma/schema.prisma`, `auditCanonical.ts` e `.dependency-cruiser.cjs` são pontos de registro: conferir os PRs abertos no dia (`gh pr list`) |
| Dependências | nenhuma |
| Tamanho | 15 arquivos, cerca de 780 linhas (migração e snapshot gerados não contam) |
| Aprovação | revisor (contábil e arquitetural: regra nova de fronteira) |
| Depois de pronto | Nada muda para quem usa. Rodar a migração antes do código |
| Se der errado | `git revert`; as quatro tabelas ficam vazias |

**PR-2**

| Campo | Valor |
|---|---|
| Branch | `dev/pa-2-agendados-copia-job` |
| Destino | `main` |
| Sobreposição | `services/EntryApprovalService.ts`, `server/src/lib/factory.ts` e `server/src/server.ts`: conferir os PRs abertos |
| Dependências | espera o PR-1 |
| Tamanho | 11 arquivos, cerca de 750 linhas |
| Aprovação | revisor (contábil: cria lançamento em rascunho) |
| Depois de pronto | O job passa a rodar de hora em hora. Sem agenda cadastrada (não há rota ainda), ele não faz nada |
| Se der errado | `git revert`; rascunho já gerado continua rascunho comum |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | `dev/pa-3-agendados-rotas` |
| Destino | `main` |
| Sobreposição | `server/src/routes/index.ts`, `docs.paths.ts`, `server/public/openapi.json`, `tenantMemberGate.ts`: conferir os PRs abertos |
| Dependências | espera o PR-2 |
| Tamanho | 10 arquivos, cerca de 700 linhas (`openapi.json` não conta) |
| Aprovação | revisor (acesso: família de rota nova) |
| Depois de pronto | A API existe; a tela vem no PR-6 |
| Se der errado | `git revert`; agendas gravadas ficam sem rota e o job continua copiando: pausar antes, por SQL ou revertendo também o PR-2 |

**PR-4**

| Campo | Valor |
|---|---|
| Branch | `dev/pa-4-agendados-dispensa` |
| Destino | `main` |
| Sobreposição | `services/EntryApprovalService.ts` e o futuro BRIEF do rateio (mesmo descarte): conferir os PRs abertos |
| Dependências | espera o PR-3 |
| Tamanho | 9 arquivos, cerca de 450 linhas |
| Aprovação | revisor (contábil: estado novo na tabela do razão) |
| Depois de pronto | Rascunho de agenda pode ser dispensado com motivo |
| Se der errado | `git revert`; o que já está `Discarded` fica fora das listas. Para devolver a rascunho: `UPDATE` pontual, com a trilha citando o motivo |

**PR-5**

| Campo | Valor |
|---|---|
| Branch | `dev/pa-5-agendados-fechamento` |
| Destino | `main` |
| Sobreposição | os arquivos do checklist do `BE-INCR-FECHAMENTO-ASSISTIDO` (PRs 2 a 4 de lá) |
| Dependências | espera o PR-2 daqui e o PR-1 do fechamento |
| Tamanho | 3 arquivos, cerca de 200 linhas |
| Aprovação | revisor (contábil: pode recusar um fechamento) |
| Depois de pronto | O fechamento definitivo passa a recusar mês com provisão parada. Avisar o contador |
| Se der errado | `git revert`; o item volta a "não se aplica". Rodada já gravada não muda (é retrato) |

**PR-6**

| Campo | Valor |
|---|---|
| Branch | `dev/pa-6-agendados-tela` |
| Destino | `main` |
| Sobreposição | `my-app/features/accounting/AccountingView.tsx`, `EntryApprovalsPanel.tsx` e `my-app/public/locales/{pt,en}/accounting.json`: conferir os PRs abertos |
| Dependências | espera o PR-3; o botão "Dispensar" espera o PR-4 (sem ele, o item sai sem o botão, declarado no PR) |
| Tamanho | 10 arquivos, cerca de 780 linhas |
| Aprovação | verde (só tela), salvo se `classe-risco` disser revisor |
| Depois de pronto | A aba "Lançamentos agendados" aparece para o dono. Build de produção antes do deploy (`withAuth`) |
| Se der errado | `git revert`; a API continua |

## 13. Dependências de merge

- PR-1 · antes do PR-2 · sem as tabelas o serviço de cópia não compila.
- PR-2 · antes do PR-3 e do PR-5 · rota e item do checklist chamam o serviço de execução.
- PR-1 do `BE-INCR-FECHAMENTO-ASSISTIDO` · antes do PR-5 · o id `PROVISIONS_POSTED` e o registro de checks nascem lá.
- PR-3 · antes do PR-6 · a tela chama as rotas.
- BRIEF do rateio do mês · logo depois do PR-4 · ele acrescenta o `sourceType` dele a `DISCARDABLE_SOURCE_TYPES`; se
  entrar antes, desenha o descarte lá e o PA-17 passa a reusar.
- `PRE-ADR-GERENCIAL` (`origin/dev/pre-adr-gerencial`) · antes deste BRIEF · a emenda do L2 citada aqui vem dele.

## 14. Write-set

- **PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
  `server/src/features/accounting/models/scheduledEntry.ts`, `…/repositories/{I,}ScheduledEntry*.ts`,
  `…/services/ScheduledEntryService.ts`, `…/services/ReservedAccountReader.ts`, `…/dtos/ScheduledEntryDto.ts`,
  `…/policies/{I,}AccountingPolicy.ts`, os testes ao lado, `server/.dependency-cruiser.cjs`.
- **PR-2:** `…/services/ScheduledEntryRunService.ts`, `…/services/IScheduledDraftWriter.ts`,
  `…/services/EntryApprovalService.ts`, `server/src/jobs/ScheduledEntryScheduler.ts`, `server/src/server.ts`, testes.
- **PR-3:** `server/src/routes/scheduledEntries.ts`, `server/src/controllers/scheduledEntriesController.ts`,
  `…/dtos/PostingDto.ts` e `…/dtos/EntryApprovalDto.ts` (campo `sourceType` na resposta), testes.
- **PR-4:** `…/services/EntryApprovalService.ts`, `…/models/ledgerStatus.ts` (constante do estado, fora de
  `LEDGER_STATUSES`), `…/services/ScheduledEntryRunService.ts`, rota e controller, testes.
- **PR-5:** `…/models/closingChecks.ts` e o teste do checklist (arquivos do vizinho).
- **PR-6:** `my-app/features/accounting/components/ScheduledEntries*.tsx`, `…/hooks/useScheduledEntries.ts`,
  `my-app/features/accounting/AccountingView.tsx`, `…/components/EntryApprovalsPanel.tsx`,
  `my-app/public/locales/{pt,en}/accounting.json`, testes.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs.paths.ts`, `server/public/openapi.json`, `server/src/middleware/tenantMemberGate.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/server.ts`,
  `server/.dependency-cruiser.cjs`.

## 15. Frase de `executa`

> Executa o BRIEF `docs/accounting/BE-INCR-PROVISOES-AGENDADAS-brief.md`, PRs 1, 2, 3, 4 e 6, na
> ordem; o PR-5 quando o PR-1 do fechamento estiver na `main`.

## 16. As cinco perguntas (OPS-001)

1. **Responde ao objetivo sob a letra?** O objetivo é tirar a provisão da planilha sem pôr motor no razão. A agenda
   entrega a repetição; a §2 e os critérios 8 a 16 seguram a fronteira com teste e com regra de arquitetura.
2. **Grau:** a §1 traz o grau por linha. Inferido: que todo leitor de saldo usa `LEDGER_STATUSES` (fato 8) e que a
   aprovação segue com conta nula (escolha 3). Não verificado: os três insumos ausentes da §9.
3. **Caso adversarial tentado:** "a reversão automática não é o sistema decidindo valor?" Ela inverte o lançamento que
   uma pessoa aprovou, e ainda assim nasce rascunho. Se copiasse o modelo, repetiria um valor que a pessoa já tinha
   corrigido; por isso o critério 4 usa 135000, não 120000.
4. **Checagem que teria falhado:** o ADR §7.3 deixava aberto "a cópia nasce e a aprovação recusa". Li a aprovação: ela
   não confere se a conta ainda existe (`:276-286`). Rascunho com conta morta poderia ser lançado. Por isso a cópia é
   pulada (escolha 3 e critério 16).
5. **Verdade e risco nas duas primeiras linhas:** no topo.
