# BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS — BRIEF da fatia 2: conciliação de contas (servidor e tela)

> **Verdade:** hoje nada no sistema diz do que é feito o saldo de uma conta no fim do mês nem quem o conferiu. O contador
> faz isso em planilha. O que existe é a conciliação **bancária** (linha de extrato × partida), que é outra coisa.
> **Risco:** a sugestão de composição de contas a receber e a pagar para um mês passado é uma reconstrução por datas,
> não uma leitura gravada; título cancelado depois do fim do mês fica de fora e a tela avisa (§4). O fork novo
> (F-FA-15, quem pode marcar "conferida") foi decidido em (a); a pergunta 5 ao contador pode devolver o F-FA-4 ao dono.

- **Nó:** [`FECHAMENTO-ASSISTIDO`](../plano/nos/FECHAMENTO-ASSISTIDO.md) · **Desenho:** [`PRE-ADR-FECHAMENTO-ASSISTIDO`](../adr/PRE-ADR-FECHAMENTO-ASSISTIDO.md) §4.1 e §6 "PR-2" (itens 8 a 15)
- **BRIEFs irmãos:** [fatia 1, checklist](BE-INCR-FECHAMENTO-ASSISTIDO-brief.md) · [fatias 3 a 5, demonstrações, notas e ECD](BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD-brief.md)
- **Base lida:** `6c508e927` (fatia 1 revista; código igual ao da `origin/main` em `d0d83da9c`, 22/12/2026). Toda `arquivo:linha` é dessa base.
- **Autor:** `sessao-planejamento` (agente). Não é `executa`. Nenhum código foi escrito.
- **Lei:** não há norma que mande "conciliar conta". O dever vem do balanço que exprime "a situação real" (Código Civil,
  art. 1.188) e de as análises serem do profissional (ITG 2000 (R1), item 12). Dossiê:
  [`pesquisas-legais/fechamento-pecas/relatorio.md`](../../pesquisas-legais/fechamento-pecas/relatorio.md) §1 item 7.

## Resumo para o dono

```
RESUMO PARA O DONO
O QUE MUDA:     cada conta importante ganha, por mês, uma folha "do que é feito este saldo": a lista de itens, a soma,
                a diferença para a contabilidade e quem conferiu, com data.
POR QUÊ:        1) hoje isso é planilha fora do sistema;
                2) o sistema já sabe os títulos em aberto, os bens e o saldo do extrato, e pode sugerir a lista;
                3) se entrar lançamento depois, a conferência perde a validade sozinha e a tela mostra o que mudou;
                4) o item "contas conferidas" do checklist de fechamento passa a funcionar.
VALE PARA:      contas marcadas como "exige conciliação". Fica de fora: bater extrato linha a linha (já existe),
                maquininha (item CONC-ADQUIRENTE), estoque e tributos como fonte automática, e o PDF da folha.
COMO FICA:      antes:  planilha → conferir de cabeça → fechar o mês.
                depois: Contabilidade → Conciliação de contas → escolher o mês → abrir a conta → "Sugerir itens" →
                        ajustar → "Marcar como conferida". Diferença diferente de zero só passa com justificativa.
CUSTO E RISCO:  4 PRs, 3 com revisão independente. Risco: a sugestão de um mês antigo vir incompleta (título
                cancelado depois). Saída: a diferença aparece na hora e a tela diz quantos títulos ficaram de fora.
VOCÊ DECIDE:    nada. F-FA-15 decidido pela sessão, por delegação sua: quando a empresa tem contador responsável, só
                ele marca "conferida"; sem contador, você.
```

## 0. Contexto fixo

- **Item a planejar:** conciliação de contas do nó (`docs/plano/nos/FECHAMENTO-ASSISTIDO.md:28-29`; PRE-ADR §4.1 e §6
  itens 8 a 15) e a tela dela. Origem: lacuna `L-20261222-150452-c12b`.
- **Autorização:** dono, chat, 22/12/2026, questionário: *"Aceitar as recomendações, com reconferência (Recomendado)"*
  (ratifica F-FA-0..13) e *"Plano agora, código depois (Recomendado)"*. Fonte: `D-2026-12-22-LIDER-DE-MERCADO` (#1731) e
  `docs/plano/decisoes/D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS.md`. O campo `autorizacao` do nó diz: "Cobre o PRE-ADR,
  esta nota e o BRIEF. Não cobre código". **Cobre exatamente este documento.**
- **Forks já ratificados que este BRIEF aplica, sem reabrir:** F-FA-3 (a) (não há trava no lançamento; a conferência
  perde a validade), F-FA-4 (a) (diferença só com justificativa de 10 caracteres ou mais), F-FA-5 (a) (quatro fontes:
  títulos a receber, títulos a pagar, imobilizado e saldo final do extrato), F-FA-12 (a) (lista fechada em código).
- **Nós vizinhos:** consome [[CONT-02]] (períodos), [[FIN-11]] (subrazão × razão), [[C8]] (imobilizado) e a conciliação
  bancária que já existe. É consumido pela fatia 1 (id `ACCOUNTS_RECONCILED`). Não repete `CONC-ADQUIRENTE` nem
  `TESOURARIA` (BRIEFs em `origin/dev/brief-conc-adquirente` e `origin/dev/brief-tesouraria`): ver §8.

## 1. O que o código faz hoje (conferido arquivo a arquivo)

Caminhos a partir de `server/src/features/accounting/`, salvo quando começam em `server/` ou `my-app/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| 1 | Não existe `AccountReconciliation` nem `requiresReconciliation` | buscas por `AccountReconciliation`, `requiresReconciliation` e `account-reconciliation` em `server/src` e `server/prisma` | verificado (três termos) |
| 2 | Saldo por conta numa data: `balancesAsOf(scope, asOf)`, história inteira até `asOf` | `services/AccountingReportService.ts:488-493` | verificado |
| 3 | Soma de débito e crédito por conta com janela de datas e filtro de status: `groupByAccount`. **Não devolve contagem de partidas** | `repositories/IPostingRepository.ts:74-78` | verificado |
| 4 | A partida não tem data nem soft-delete; a data é a do lançamento | `server/prisma/schema.prisma:1022-1042` | verificado |
| 5 | Flag por conta com rota própria, auditada: `requiresDimension` (`PATCH /accounts/:id/requires-dimension`) | `server/prisma/schema.prisma:699`; `server/src/routes/accounting.ts:280`; `server/src/controllers/accountingController.ts:206-222`; `repositories/IAccountRepository.ts:88-94`; `domain/audit/auditCanonical.ts:104` | verificado |
| 6 | Títulos em aberto são lidos na **posição de hoje**. Com data diferente de hoje, o relatório se recusa a comparar com o razão | `services/AgingReportService.ts:262,338-345` | verificado |
| 7 | Título a receber: `issueDate`, `amountCents`, `status`; baixa com `receivedAt` e `status ACTIVE/CANCELLED`. **Título cancelado não guarda a data do cancelamento** | `server/prisma/schema.prisma:1370-1430` | verificado |
| 8 | Título a pagar: pagamento com `paidAt`, `status` e `kind` (`PAYMENT` ou `DISCOUNT`) | `server/prisma/schema.prisma:1342-1356` | verificado |
| 9 | Contas de controle dos títulos: `1.1.2.03` (clientes) e `2.1.2.01` (fornecedores) | `fixtures/ChartOfAccountsFixture.ts:242,249`; `services/AgingReportService.ts:103-106` | verificado |
| 10 | Sinal natural do saldo sai da regra do balanço (`findMappingRule` + `applySign`) | `services/AgingReportService.ts:358-369` | verificado |
| 11 | Bem do imobilizado: `costCents`, `openingAccumulatedCents`, `activatedAt`, `disposedAt`; a classe aponta a conta de custo e a de depreciação acumulada | `server/prisma/schema.prisma:2650-2790` | verificado |
| 12 | Soma das quotas de um bem pelo razão: `sumCreditsBySourcePrefix`, **sem data** | `repositories/IPostingRepository.ts:100-105` | verificado |
| 13 | Extrato importado: conta do razão, `periodEnd` e `closingBalanceCents` (opcional) | `server/prisma/schema.prisma:1052-1078` | verificado |
| 14 | O contador só alcança o escopo do dono nas rotas que recebem `ownerUserId` e chamam `resolveGovernance`; com `ownerUserId` de dono que ele não atende, 403 `ACCOUNTANT_NOT_ASSIGNED` | `services/AccountantAssignmentService.ts:72-83`; `server/src/controllers/accountingController.ts:553-554,713-714` | verificado |
| 15 | No modo cliente (contador), a tela só mostra as abas `periodos`, `compliance` e `politica` | `my-app/features/accounting/AccountingView.tsx:114,191-192` | verificado |
| 16 | "Só o contador ativo; sem contador, o dono": `canReopenPeriod` | `policies/AccountingPolicy.ts:256-259` | verificado |
| 17 | Funcionário não alcança `/api/accounting/**` | `server/src/middleware/tenantMemberGate.ts:62-99` | verificado |
| 18 | A aba `conciliacao` já existe e é a bancária | `my-app/features/accounting/AccountingView.tsx:85` | verificado |

## 2. Desenho em uma página

1. **Folha.** Uma por (unidade, conta, ano, mês). Guarda a lista de itens. O saldo de referência é o do razão no fim
   do mês, no sinal natural da conta. A diferença é `saldo − soma dos itens`, sempre calculada na leitura.
2. **Itens.** Digitados ou aceitos de uma sugestão. A sugestão nunca grava sozinha: quem grava é a pessoa (F-FA-5).
3. **Conferir.** Grava uma linha que não muda mais: quem, quando, saldo, soma, diferença, justificativa, a cópia dos
   itens e a "impressão" da conta (quantas partidas, soma dos débitos e soma dos créditos até o fim do mês).
4. **Perde a validade sozinha.** A situação é calculada na leitura: `NOT_STARTED`, `OPEN`, `CONFERRED` ou `STALE`.
   `STALE` quando a impressão de agora difere da gravada (`LEDGER_CHANGED`) ou quando os itens mudaram depois da
   conferência (`ITEMS_CHANGED`). Nada bloqueia lançamento (F-FA-3).
5. **Checklist.** O item `ACCOUNTS_RECONCILED` da fatia 1 passa a ler as folhas do mês.
6. **Nada lança.** Nenhum item chama `postEntry`. Cada comando grava em **uma** transação, e a conferência do estado
   do período fica dentro dela. Não há efeito em dois lugares, então não há retomada a desenhar.

## 3. Checklist de comportamentos

Cada item numerado é **um commit**, com o id `CC-<n>` no título.

### PR-1 — Núcleo: tabelas, folha, conferência (sem rota)

- **CC-1.** Migração: `ADD COLUMN accounts.requiresReconciliation` (padrão `false`) e `CREATE TABLE` de
  `AccountReconciliation`, `AccountReconciliationItem` e `AccountReconciliationConferral` (§5.1).
- **CC-2.** `models/accountReconciliation.ts`: tipos, as origens, a função pura que deriva a situação
  (`deriveStatus(folha, conferência vigente, impressão de agora, itens de agora)`) e a que resume os itens num hash.
- **CC-3.** Leituras novas em `IPostingRepository`: `accountFingerprint(scope, accountId, até, tx?)` e
  `accountFingerprints(scope, accountIds, até)` → `{ postingCount, debitCents, creditCents }` das partidas da conta cujo
  lançamento tem `date <= até` e status em `LEDGER_STATUSES`. Uma consulta agrupada, não uma por conta.
- **CC-4.** `AccountReconciliationRepository` (+ interface): achar ou criar a folha, trocar os itens (soft-delete dos
  antigos e criação dos novos na mesma transação, com CAS em `version`), gravar a conferência, anular a conferência (CAS
  em `revokedAt IS NULL`), ler a conferência vigente.
- **CC-5.** `AccountReconciliationService.get` e `.listMonth`: saldo no sinal natural (fato 10), soma, diferença,
  situação e "o que mudou" (diferença de partidas, de débitos e de créditos entre a impressão gravada e a de agora).
- **CC-6.** `.replaceItems`: só com período do mês `OPEN` ou `SOFT_CLOSED`, relido dentro da transação. Valida conta
  analítica do escopo, até 5.000 itens e valor dentro de `MAX_CENTS`.
- **CC-7.** `.confer`: dentro da transação relê o período, a folha (`version`), os itens e a impressão; calcula a
  diferença ali; recusa diferença diferente de zero sem justificativa (F-FA-4); grava a conferência e anula a anterior.
- **CC-8.** `.revoke`: anula a conferência vigente, com motivo. A folha volta a `OPEN`.
- **CC-9.** Policy `canEditAccountReconciliation(scope)` (= `canPost`) e `canConferAccountReconciliation(scope, active)`
  (mesmo corpo de `canReopenPeriod`, F-FA-15 → a). Os três eventos deste BRIEF (`account_reconciliation.conferred`,
  `account_reconciliation.reopened` e `account.requires_reconciliation_changed`, que só o PR-3 emite) entram aqui na
  allowlist do `auditCanonical.ts`: evento fora da lista lança erro (`:503-506`). Fábrica.

### PR-2 — Fontes de composição

- **CC-10.** Registro `Record<Exclude<ReconciliationItemOrigin, 'MANUAL'>, CompositionSource>` exaustivo, em
  `services/reconciliationSources/`. Cada fonte tem `appliesTo(scope, conta)` e `suggest(scope, conta, fim do mês)`.
- **CC-11.** `AR_OPEN` e `AP_OPEN`: leituras novas `findOpenAsOf(scope, data)` nos repositórios de título (§4).
- **CC-12.** `FIXED_ASSET`: leitura `findForCompositionAsOf(scope, data)` e `sumCreditsBySourcePrefix` com `até` opcional.
- **CC-13.** `BANK_STATEMENT`: leitura `findLatestStatementUntil(scope, contaId, data)`.
- **CC-14.** `AccountReconciliationService.suggest(scope, conta, mês)`: junta as fontes que se aplicam, devolve itens e
  avisos, **não grava**. Cada item sugerido traz `sourceKey`; a troca de itens recusa `sourceKey` repetido na folha.

### PR-3 — Rotas, flag da conta e item do checklist

- **CC-15.** Controller novo `accountReconciliationController.ts` e as rotas da §5.3 (Route → Controller → Service; DTO
  `.strict()`). Todas recebem `ownerUserId` opcional e resolvem o escopo por `resolveGovernance` (fato 14).
- **CC-16.** `PATCH /api/accounting/accounts/:id/requires-reconciliation` no molde do `requires-dimension` (fato 5),
  com `canConferAccountReconciliation`, evento `account.requires_reconciliation_changed` e conta sintética → 400.
- **CC-17.** `ChartOfAccountsFixture`: `RECONCILIATION_DEFAULT_CODES` e `requiresReconciliation: true` nas contas da
  lista (§5.5) para plano **novo**. `GET …/suggested-accounts` devolve a lista para unidade que já existe.
- **CC-18.** Item `ACCOUNTS_RECONCILED` da fatia 1: troca a leitura reservada pela regra da §5.6 e tira o id do teste
  dos reservados (FA-5 daquele BRIEF, §4.3). **Só depois do PR-1 da fatia 1 na `main`.**
- **CC-19.** Registros: `docs.paths.ts`, `openapi.json` regenerado, snapshot de DTO (inserir só o novo) e teste de
  aceitação HTTP + banco, com um caso de outro tenant e um de contador ativo.

### PR-4 — Tela

- **CC-20.** `accounting.service.ts`: `listAccountReconciliations`, `getAccountReconciliation`,
  `replaceReconciliationItems`, `suggestReconciliationItems`, `conferAccountReconciliation`,
  `revokeAccountReconciliation`, `setAccountRequiresReconciliation`, `listSuggestedReconciliationAccounts`.
- **CC-21.** `AccountReconciliationPanel` (aba nova `conciliacao-de-contas`) e `AccountReconciliationDetail` (§5.4).
- **CC-22.** `AccountingView`: a aba entra em `TABS` e em `DELEGATED_TABS` (fato 15), com o rótulo "Conciliação de
  contas"; a aba `conciliacao` passa a se chamar "Conciliação bancária" nas duas línguas.
- **CC-23.** Quatro estados, 375 px, só teclado e chaves `accountReconciliation.*` em `pt` e `en` no mesmo commit.

## 4. As fontes: de onde vem a sugestão e o que ela não vê

"Fim do mês" é o último dia do mês, fim do dia em UTC, como o balanço já faz (`services/AgingReportService.ts:365`).

| Origem | Vale para a conta que… | Itens sugeridos | Aviso que acompanha |
|---|---|---|---|
| `AR_OPEN` | é a conta de controle dos títulos a receber (fato 9) | um por título com `issueDate <= fim do mês`, não apagado e **não cancelado hoje**: `amountCents − Σ baixas ACTIVE com receivedAt <= fim do mês`, se maior que zero. Descrição = número do documento; referência = nome da contraparte. `sourceKey = 'AR:<id>'` | `CANCELLED_NOT_INCLUDED` com a contagem de títulos cancelados cujo `issueDate <= fim do mês` e `updatedAt > fim do mês` (fato 7) |
| `AP_OPEN` | é a conta de controle dos títulos a pagar | igual, com pagamentos `ACTIVE` (`PAYMENT` e `DISCOUNT`) com `paidAt <= fim do mês`. `sourceKey = 'AP:<id>'` | `CANCELLED_NOT_INCLUDED` |
| `FIXED_ASSET` | é conta de custo ou de depreciação acumulada de alguma classe do escopo | conta de custo: um por bem com `activatedAt <= fim do mês` e sem baixa até lá, valor `costCents`. Conta de depreciação acumulada: um por bem, valor **negativo** = `openingAccumulatedCents + Σ quotas lançadas até o fim do mês e não estornadas (`reversedById` nulo; a busca por origem não filtra estorno)`. `sourceKey = 'FA:<id>:COST'` ou `'FA:<id>:ACC'` | `DISPOSED_AFTER` quando há bem baixado depois do fim do mês (ele entra, porque existia) |
| `BANK_STATEMENT` | tem extrato importado (`glAccountId`) | **um** item: `closingBalanceCents` do extrato mais recente com `periodEnd <= fim do mês`. `sourceKey = 'BANK:<extrato>'` | `STATEMENT_NOT_AT_MONTH_END` se `periodEnd` não é o fim do mês; `NO_CLOSING_BALANCE` se o extrato não trouxe saldo (sem item) |

Regras comuns: sugestão é leitura, nunca grava. Item sugerido pode ser editado antes de aceitar; aceito, guarda a origem
e o `sourceKey`. A diferença que sobrar aparece na folha: é ela, não a sugestão, que diz se a conta fecha.

## 5. Contratos (esboço) e bordas

### 5.1 Tabelas (Prisma first-class; `userId` + `unitId` como as demais)

```prisma
// Account ganha:  requiresReconciliation Boolean @default(false)
model AccountReconciliation {           // a folha; nunca é apagada (sem deletedAt: o @@unique fica livre da armadilha)
  id String @id @default(cuid())
  userId String
  unitId String
  accountId String
  year Int
  month Int
  version Int @default(0)               // sobe a cada troca de itens, conferência e anulação (CAS)
  createdById String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([userId, unitId, accountId, year, month])
}
model AccountReconciliationItem {       // rascunho de trabalho; soft-delete na troca
  id String @id @default(cuid())
  userId String
  unitId String
  reconciliationId String
  position Int
  description String
  amountCents BigInt                    // sinal natural da conta; negativo permitido
  reference String?
  origin String                         // MANUAL | AR_OPEN | AP_OPEN | FIXED_ASSET | BANK_STATEMENT
  sourceKey String?
  createdById String
  createdAt DateTime @default(now())
  deletedAt DateTime?
  @@index([userId, unitId, reconciliationId, deletedAt])
}
model AccountReconciliationConferral {  // trilha: só muda para ganhar revokedAt
  id String @id @default(cuid())
  userId String
  unitId String
  reconciliationId String
  conferredById String
  assignmentId String?                  // contador ativo, quando há
  conferredAt DateTime @default(now())
  ledgerBalanceCents BigInt
  itemsTotalCents BigInt
  diffCents BigInt
  justification String?
  itemsSnapshot Json                    // cópia dos itens conferidos
  itemsDigest String                    // sha256 dos itens, em ordem
  postingCount Int
  debitCents BigInt
  creditCents BigInt
  revokedAt DateTime?
  revokedById String?
  revokeReason String?
  @@index([userId, unitId, reconciliationId, revokedAt])
}
```

### 5.2 DTOs (`dtos/AccountReconciliationDto.ts`; todos `.strict()`)

```ts
const Cents = z.string().regex(/^-?\d+$/);                       // BigInt em string; |v| <= MAX_CENTS no serviço (400)
const Month = z.object({ unitId: z.string().min(1), year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12), ownerUserId: z.string().min(1).optional() });
export const ReconciliationItemOrigin = z.enum(['MANUAL', 'AR_OPEN', 'AP_OPEN', 'FIXED_ASSET', 'BANK_STATEMENT']);
export const ReplaceReconciliationItemsSchema = Month.extend({
  expectedVersion: z.number().int().nonnegative(),
  items: z.array(z.object({ description: z.string().trim().min(1).max(200), amountCents: Cents,
    reference: z.string().max(120).optional(), origin: ReconciliationItemOrigin,
    sourceKey: z.string().max(80).optional() }).strict()).max(5000),
}).strict();
export const ConferReconciliationSchema = Month.extend({
  expectedVersion: z.number().int().nonnegative(),
  justification: z.string().trim().min(10).max(1000).optional(),  // obrigatória se a diferença não é zero (serviço)
}).strict();
export const RevokeConferralSchema = Month.extend({ reason: z.string().trim().min(10).max(500) }).strict();
export const SetRequiresReconciliationSchema = z.object({ unitId: z.string().min(1),
  requiresReconciliation: z.boolean(), ownerUserId: z.string().min(1).optional() }).strict();

export interface AccountReconciliationView {
  accountId: string; code: string; name: string; year: number; month: number; version: number;
  requiresReconciliation: boolean; periodStatus: string; canEdit: boolean; canConfer: boolean;
  ledgerBalanceCents: string; itemsTotalCents: string; diffCents: string;
  status: 'NOT_STARTED' | 'OPEN' | 'CONFERRED' | 'STALE';
  staleReasons: Array<'LEDGER_CHANGED' | 'ITEMS_CHANGED'>;
  conferral: null | { conferredById: string; conferredAt: string; diffCents: string; justified: boolean;
    changedSince: { postings: number; debitCents: string; creditCents: string } };
  items?: Array<{ id: string; position: number; description: string; amountCents: string; reference: string | null;
    origin: string; sourceKey: string | null }>;               // só no detalhe
  availableSources: string[];
}
export interface ReconciliationSuggestionView { items: Array<{ description: string; amountCents: string;
  reference: string | null; origin: string; sourceKey: string }>; caveats: Array<{ code: string; count: number }>; }
```

### 5.3 Rotas (todas em `/api/accounting`, família "só dono"; **não abrem** para funcionário)

| Rota | O que faz | Quem |
|---|---|---|
| `GET /account-reconciliations?unitId&year&month` | lista as contas que exigem conciliação e as que já têm folha no mês | `canRead` |
| `GET /account-reconciliations/suggested-accounts?unitId` | contas da lista padrão que existem no plano e ainda não estão marcadas | `canRead` |
| `GET /account-reconciliations/:accountId?unitId&year&month` | detalhe com itens | `canRead` |
| `GET /account-reconciliations/:accountId/suggestions?unitId&year&month` | sugestão das fontes; não grava | `canRead` |
| `PUT /account-reconciliations/:accountId/items` | troca a lista de itens | `canEditAccountReconciliation` |
| `POST /account-reconciliations/:accountId/confer` | marca como conferida | `canConferAccountReconciliation` |
| `POST /account-reconciliations/:accountId/revoke` | desfaz a conferência | `canConferAccountReconciliation` |
| `PATCH /accounts/:id/requires-reconciliation` | liga ou desliga a exigência | `canConferAccountReconciliation` |

### 5.4 Tela (`AccountReconciliationPanel`, aba `conciliacao-de-contas`)

- [ ] Seletor de mês (padrão: o último mês com período criado). Tabela: conta, saldo, soma dos itens, diferença,
      situação (selo) e "conferida por … em …". Linha `STALE` diz o motivo e quantas partidas entraram.
- [ ] Abrir a conta mostra o detalhe: itens editáveis (descrição, valor, referência), "Adicionar item", "Sugerir
      itens" (lista com caixa de seleção e os avisos da §4 em texto), "Salvar", total e diferença recalculados na hora.
- [ ] "Marcar como conferida" só aparece com `canConfer = true`. Com diferença diferente de zero, pede a
      justificativa e só habilita com 10 caracteres ou mais. "Desfazer conferência" pede o motivo.
- [ ] Sem nenhuma conta marcada: estado vazio com "Marcar as contas sugeridas" (mostra a lista antes de gravar).
- [ ] Mês `HARD_CLOSED`: tudo só leitura, com o aviso "mês fechado em definitivo".
- [ ] **Onde o contador vê:** a aba `conciliacao-de-contas` entra em `DELEGATED_TABS`; no modo cliente ele abre a
      lista, o detalhe, a sugestão e os botões de conferir. Nenhuma parte desta peça fica só em aba que ele não abre.
- [ ] 409 `RECONCILIATION_CHANGED`: aviso "outra pessoa alterou esta folha" e botão "Recarregar"; o que estava
      digitado fica na tela até a pessoa recarregar.
- [ ] Estados: vazio, carregando, erro com "Tentar de novo", sem permissão (403).
- [ ] 375 px: a tabela vira cartões, sem rolagem horizontal. Teclado: Tab, Enter e Espaço, com foco visível; ao abrir
      o detalhe o foco vai para o título e, ao fechar, volta à linha.
- [ ] Visual pelos tokens do `frontend-design-system` (`lumi-*`, `neutral-*`). Valores pelo formatador de moeda da casa.

### 5.5 Lista padrão (`RECONCILIATION_DEFAULT_CODES`)

`1.1.1.01` Banco, `1.1.1.02` Caixa, `1.1.2.01` A Receber, `1.1.2.02` Cartão, `1.1.2.03` Clientes, `2.1.2.01`
Fornecedores, `2.1.7.01`, `2.1.7.02`, `2.1.7.03`, `2.1.8.01`, `2.1.8.02`, `2.3.1.01`, `2.3.2.01`, `2.3.3.01`
(`fixtures/ChartOfAccountsFixture.ts:30-42,62-84`, verificado), mais as contas de custo e de depreciação acumulada de
cada classe de imobilizado do escopo. É o "disponível, clientes, fornecedores, tributos a recolher, imobilizado e PL" do
PRE-ADR §4.1. A pergunta 3 ao contador calibra a lista; mudar é uma linha.

### 5.6 O item `ACCOUNTS_RECONCILED` (mensal)

| Situação no mês | Desfecho |
|---|---|
| Nenhuma conta do escopo exige conciliação | `NOT_APPLICABLE`, motivo `NO_DATA` |
| Toda conta que exige está `CONFERRED` com diferença zero | `PASS` |
| Toda conta que exige está `CONFERRED` e alguma tem diferença justificada | `WARN`, contagem = contas com diferença (F-FA-4) |
| Alguma está `NOT_STARTED`, `OPEN` ou `STALE` | `FAIL`, contagem = essas contas; `resolveTab = 'conciliacao-de-contas'` |

Recusa porque a diferença de uma conta quase sempre se resolve lançando no mês, e mês fechado em definitivo não aceita
lançamento (regra da escolha 2 da fatia 1). O contador pode desligar o item ou fechar mesmo assim, como nos outros.

### 5.7 Bordas, comando a comando

| Borda | `PUT …/items` | `POST …/confer` | `POST …/revoke` | `PATCH …/requires-reconciliation` |
|---|---|---|---|---|
| Dado antigo | Mês sem folha: a primeira gravação cria. Mês anterior a este BRIEF: igual | Folha sem itens e saldo zero: confere com diferença zero | Sem conferência vigente: 409 `NOT_CONFERRED` | Conta antiga nasce `false` |
| Repetição | Mesmo corpo com a `version` nova: grava de novo, itens iguais | Segunda chamada com a `version` antiga: 409 `RECONCILIATION_CHANGED` | Segunda chamada: 409 `NOT_CONFERRED` | Mesmo valor: 200, sem evento novo |
| Concorrência | CAS em `version`: uma vence, a outra 409 `RECONCILIATION_CHANGED` | Duas conferências: CAS em `version`, uma vence. Conferir × fechamento definitivo do mês: o período é relido na transação; se já está `HARD_CLOSED`, 409 `PERIOD_HARD_CLOSED`. Lançamento que entra logo depois: a folha aparece `STALE` na leitura seguinte | CAS em `revokedAt IS NULL` | Última gravação vale |
| Uso errado | Conta de outro escopo ou inexistente: 404. Conta sintética: 400 `ACCOUNT_NOT_ANALYTIC`. Período inexistente ou `FUTURE`: 400 `PERIOD_NOT_STARTED`. `HARD_CLOSED`: 409 `PERIOD_HARD_CLOSED`. `sourceKey` repetido: 400. Valor fora de `MAX_CENTS`: 400 | Diferença ≠ 0 sem justificativa: 400 `JUSTIFICATION_REQUIRED`. Justificativa com diferença zero: aceita e **não** gravada | Motivo curto: 400 | Conta sintética: 400 |
| Quem pode | `canEditAccountReconciliation`; recusa = 403 | `canConferAccountReconciliation`; com contador ativo e ator que não é ele: 403 `ACCOUNTANT_REQUIRED`. Nunca 401 | igual a conferir | igual a conferir |
| Contagem e limite | 5.000 itens por folha (400 acima) | sem limite de conferências | — | — |
| Recusa × só impresso | Diferença só aparece | Diferença sem justificativa recusa | — | — |
| Efeito ao lado | Itens antigos ganham `deletedAt`; `version + 1` | 1 conferência, a anterior ganha `revokedAt`, `version + 1`, evento `account_reconciliation.conferred` | `revokedAt`, `version + 1`, evento `account_reconciliation.reopened` | evento `account.requires_reconciliation_changed` |
| Formato gravado | `amountCents` no sinal natural da conta | `itemsSnapshot` = os itens da resposta, na ordem de `position` | — | — |

- **Trilha sem dado pessoal:** os eventos levam `accountCode`, `year`, `month`, `diffCents`, `itemsCount`, `justified`
  e `assignmentId`. Descrição, referência e justificativa **não** entram no evento (podem trazer nome de pessoa).
- **Multiunidade:** tudo é por escopo (dono + unidade). Conta de outra unidade responde 404.
- **`AccountingScopeSettings` não é tocado.** A exigência mora na conta (`Account`), que não é parâmetro governado.

## Critérios de aceite (DoR)

1. **Dado** uma conta com saldo de R$ 1.000,00 no fim de março e itens que somam R$ 1.000,00, **quando** quem pode
   conferir marca como conferida, **então** a folha vem `CONFERRED`, com quem, quando e diferença zero —
   *Verificação:* `AccountReconciliationService.integration.test.ts`
2. **Dado** essa folha conferida, **quando** entra um lançamento de R$ 50,00 na conta com data de março, **então** a
   leitura seguinte traz `STALE` com `LEDGER_CHANGED`, `changedSince.postings = 1` e saldo R$ 1.050,00, e nenhuma
   linha da conferência mudou — *Verificação:* integration
3. **Dado** essa folha conferida, **quando** alguém troca os itens, **então** a situação vira `STALE` com
   `ITEMS_CHANGED` e a conferência antiga segue legível — *Verificação:* integration
4. **Dado** diferença de R$ 12,00, **quando** confere sem justificativa, **então** 400 `JUSTIFICATION_REQUIRED` e nada
   é gravado; **quando** confere com justificativa de 10 caracteres, **então** grava e o item do checklist vem `WARN`
   — *Verificação:* integration
5. **Dado** um escopo com contador ativo, **quando** o dono chama `confer`, **então** 403 `ACCOUNTANT_REQUIRED`;
   **quando** o contador, logado na conta dele, chama com `ownerUserId` do dono, **então** grava com `assignmentId`;
   **quando** ele manda `ownerUserId` de um dono que não atende, em qualquer das 8 rotas, **então** 403
   `ACCOUNTANT_NOT_ASSIGNED` e nada é lido nem gravado — *Verificação:* `accountReconciliation.acceptance.test.ts` (HTTP)
6. **Dado** duas chamadas de `confer` ao mesmo tempo com a mesma `expectedVersion`, **quando** as duas terminam,
   **então** existe uma conferência vigente e a outra chamada recebeu 409 `RECONCILIATION_CHANGED` — *Verificação:*
   integration (duas promessas)
7. **Dado** uma chamada de `confer` e o fechamento definitivo do mesmo mês ao mesmo tempo, **quando** o fechamento
   termina primeiro, **então** a conferência responde 409 `PERIOD_HARD_CLOSED` e não grava — *Verificação:* integration
8. **Dado** três títulos a receber, um deles baixado em abril, **quando** pede a sugestão de março, **então** vêm três
   itens (o baixado em abril pelo valor cheio) e a sugestão não gravou nada — *Verificação:* `reconciliationSources.test.ts`
9. **Dado** um título cancelado em abril com emissão em março, **quando** pede a sugestão de março, **então** ele não
   vem e o aviso `CANCELLED_NOT_INCLUDED` traz contagem 1 — *Verificação:* unit
10. **Dado** um bem de R$ 6.000,00 com duas quotas de R$ 100,00 até março, **quando** pede a sugestão da conta de
    depreciação acumulada, **então** vem um item de −R$ 200,00 — *Verificação:* integration
11. **Dado** outro tenant, **quando** pede a folha de uma conta que não é dele, **então** 404 e nada é criado —
    *Verificação:* acceptance (isolamento)
12. **Dado** um mês em que toda conta marcada está conferida com diferença zero, **quando** roda o checklist,
    **então** `ACCOUNTS_RECONCILED` vem `PASS`; **quando** uma delas fica `STALE`, **então** vem `FAIL` com contagem 1
    — *Verificação:* `ClosingChecklistService.integration.test.ts`

- [ ] Unidade sem nenhuma conta marcada: o item do checklist vem `NOT_APPLICABLE` com `NO_DATA` — *Verificação:* unit
- [ ] `PUT …/items` em mês `HARD_CLOSED` responde 409 `PERIOD_HARD_CLOSED` — *Verificação:* acceptance
- [ ] Falta uma origem no registro de fontes e o `tsc --noEmit` do servidor falha — *Verificação:* `npx tsc --noEmit`
- [ ] Os três eventos novos passam pela allowlist sem campo de texto livre — *Verificação:* `auditCanonical.test.ts`
- [ ] Tela: os quatro estados aparecem; sem `canConfer` não há botão de conferir — *Verificação:* vitest
- [ ] Tela: a 375 px não há rolagem horizontal e todo controle é alcançado por Tab — *Verificação:* runbook-tela
      (Playwright headless, `--device="iPhone 13"`, asserção de `scrollWidth <= clientWidth`)
- [ ] Toda chave `accountReconciliation.*` existe em `pt` e em `en` — *Verificação:* paridade pt/en
- [ ] **Não funcional:** `GET /account-reconciliations` do mês tem p95 ≤ 3 s no servidor com 50 mil lançamentos no
      tenant e 30 contas marcadas (linha "Desempenho, relatório" do destino §14; 20 chamadas, 19º valor). O detalhe de
      uma conta tem p95 ≤ 500 ms (linha "Desempenho, lista") — *Verificação:* medição colada no PR-3

## Fora de escopo

- Trava de lançamento em conta conferida (F-FA-3 b, rejeitada).
- Conciliação bancária linha a linha, baixa pelo extrato e contas de banco por cadastro (`TESOURARIA`).
- Agenda da maquininha e baixa da conta do cartão (`CONC-ADQUIRENTE`). A conta do cartão entra aqui só como manual.
- Estoque e tributos a recolher como fonte automática (F-FA-5 c, não escolhida).
- Guardar a data do cancelamento do título (`L-20261222-191216-2729`).
- PDF ou planilha da folha (`EXPORT-RELATORIOS`), anexo de documento por item e comentário por item.
- Job. Nada roda sozinho; a situação é calculada quando alguém lê.
- Abrir qualquer rota para funcionário.

## 6. Forks e escolhas

### Fork novo — decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim")

| Id | Pergunta | Opções | Recomendação | Fonte |
|---|---|---|---|---|
| **F-FA-15 → (a)** | Quem pode marcar a conta como conferida (e desfazer, e dizer quais contas exigem)? | (a) **Só o contador ativo; sem contador, o dono.** Custo: com contador, o mês espera por ele; o dono compõe os itens, mas não conclui. (b) **Qualquer pessoa com escrita na contabilidade.** Custo: uma conferência feita por quem não é o profissional conta como "ok" na lista em que o contador se apoia para fechar; a trilha mostra quem foi, mas o item fica verde. (c) (b), com o item do checklist exigindo que a última conferência seja do contador quando há um. Custo: duas regras para explicar e um estado a mais na tela | **(a)** | ITG 2000 (R1) item 12 ("análises… de atribuição e de responsabilidade exclusivas do profissional"); F-FA-10 (a) decidiu o mesmo para nota e para o "fechar mesmo assim", mas **não** falou de conferência; `policies/AccountingPolicy.ts:256-259` |

A skill `consulta-odoo` não foi usada: a pergunta é de atribuição profissional contábil (linha "contábil" da tabela da
skill) e já há decisão nossa vizinha (F-FA-10). O BRIEF está escrito para (a). Trocar para (b) é o corpo de
`canConferAccountReconciliation`; (c) acrescenta uma coluna à tabela da §5.6. **O PR-1 não começa sem a resposta.**

### Escolhas tomadas (rotina; leitura da sessão)

1. **Situação calculada, não gravada.** Assim o lançamento continua livre e nenhuma ponte precisa avisar a folha.
2. **Itens mudam depois da conferência → `STALE`**, em vez de proibir a edição. É o mesmo princípio do F-FA-3.
3. **A conferência guarda a cópia dos itens.** A tabela de itens é rascunho; a prova é a conferência.
4. **Impressão por contagem e somas**, como a fatia 1: a partida não tem data de postagem (fato 4).
5. **Sugestão com data reconstruída**, declarando o que não vê (fatos 6 e 7), em vez de só oferecer a posição de hoje.
6. **Depreciação acumulada com item negativo**: a conta é de ativo com saldo credor; o sinal natural do saldo é negativo.
7. **Extrato vira um item só** (F-FA-5 a, literal). O que está em trânsito aparece como diferença.
8. **Editar itens pede `canPost`; conferir pede a regra do F-FA-15 (a).** Quem lança pode compor.
9. **Unidade já instalada nasce sem nenhuma conta marcada.** Nada muda para ela até alguém marcar.
10. **Renomear a aba `conciliacao` para "Conciliação bancária"**, para as duas não se confundirem. O id da aba não muda.
11. **Folha de mês `HARD_CLOSED` é só leitura** (PRE-ADR §6 item 9).
12. **Reabrir o mês não desatualiza a folha.** Só lançamento na conta ou troca de itens desatualiza. Não há estado
    `PERIOD_REOPENED` aqui; a fatia 1 já marca a rodada do checklist quando o mês volta a `OPEN`.

## 7. Pendente de validação externa (perguntas ao contador)

| # | Pergunta exata | Comportamento seguro até a resposta |
|---|---|---|
| P3 (PRE-ADR §9) | "Quais contas você concilia todo mês e quais só no balanço? A composição por título em aberto e pela ficha do imobilizado serve como papel de trabalho, ou você precisa de outro formato?" | A lista da §5.5 só vale para plano novo, e toda conta pode ser desmarcada. Nenhuma conta é exigida em unidade já instalada |
| P5 (PRE-ADR §9) | "Você aceita conferir uma conta com diferença justificada, ou só com diferença zero?" | Vale F-FA-4 (a): aceita com justificativa e o item do checklist fica em **aviso**, não em "ok". Se a resposta for "só zero", o F-FA-4 volta ao dono |
| P6 (nova) | "Conta sem conferência no mês deve impedir o fechamento definitivo ou só avisar?" | Impede (§5.6); o contador pode desligar o item ou fechar com motivo |

Nenhuma trava o `executa`: cada resposta muda uma linha (lista, justificativa, gravidade), não o desenho.

## 8. Insumos ausentes, vizinhos e achados fora de escopo

**Insumos ausentes**

1. Se `updatedAt` do título cancelado é mesmo a data do cancelamento (pode ter sido tocado depois). Grau: assumido.
   Efeito: a contagem do aviso `CANCELLED_NOT_INCLUDED` pode vir menor. O item CC-11 confere no repositório.
2. Se o `kind = 'DISCOUNT'` do pagamento baixa o título no razão na mesma data `paidAt`. Grau: inferido do comentário
   (`schema.prisma:1354`). O teste do CC-11 usa um pagamento de cada tipo.
3. O limite de tamanho de corpo do Express para 5.000 itens. Se for menor, o CC-15 fixa o teto que couber.

**O que muda nos vizinhos (não editados aqui)**

- **Fatia 1 (#1758):** o id `ACCOUNTS_RECONCILED` deixa de ser reservado (CC-18), a contagem do teste dos reservados
  (FA-5) cai, e a aba nova entra como `resolveTab` do item. A §13 dela ("fatias seguintes") fica velha. A falta de
  `ownerUserId` nas rotas dela (`L-20261222-191214-190b`) foi corrigida na revisão de 22/12 (ponta `6c508e927`).
- **`CONC-ADQUIRENTE`:** quando a agenda existir, vira fonte nova (`ACQUIRER_SCHEDULE`) da conta do cartão, pela
  equação que aquele BRIEF já escreve (saldo = linhas abertas + ajustes + "sem agenda"). É um id a mais no registro.
- **`TESOURARIA`:** quando houver conta de banco cadastrada, a fonte `BANK_STATEMENT` passa a achar o extrato pela
  conta cadastrada; a regra do item único não muda.
- **`VENDA-PARCELADA` (F-VP-1 b):** cada parcela passa pela conta de clientes; a fonte `AR_OPEN` já lê a conta de controle.

**Achados fora de escopo (na caixa)**

- `L-20261222-191216-2729`: título cancelado sem data de cancelamento; títulos sem leitura "em aberto na data".

## 9. Dado que já existe e como reverter

- **Contas que já existem:** ganham `requiresReconciliation = false`. Nenhuma folha é criada sozinha.
- **Meses já fechados:** sem folha; a tela mostra só leitura.
- **Reverter:** `git revert` do PR-3 tira as rotas e devolve o item do checklist a "não se aplica"; o do PR-1 pede
  migração de `DROP TABLE` das três e `DROP COLUMN`. O que se perde: as folhas e conferências feitas (papel de
  trabalho, não lançamento). Nenhum lançamento, título ou bem muda em nenhum momento.

## 10. Testes-guarda (falham antes da mudança)

1. `GET /api/accounting/account-reconciliations` responde 200. Hoje responde 404.
2. Conferir, lançar na conta e ler devolve `STALE`. Hoje não há o que ler (fato 1).
3. O checklist com conta marcada e não conferida devolve `ACCOUNTS_RECONCILED = FAIL`. Com a fatia 1 sozinha devolve "não se aplica".
4. Tela: a aba "Conciliação de contas" aparece no modo cliente. Hoje a lista de abas do contador tem três (fato 15).

## 11. Fases e PRs

| PR | Itens | Testa junto | Arquivos (previsão) | Handoff |
|---|---|---|---|---|
| PR-1 núcleo | CC-1 a CC-9 | Folha, itens, conferência e situação pelo serviço, sem HTTP | 14 | Fecha com unit e integration do serviço verdes; o PR-2 começa em contexto novo |
| PR-2 fontes | CC-10 a CC-14 | As quatro fontes e a sugestão que não grava | 15 | Fecha com `reconciliationSources` verde. Se passar de 15 arquivos, corta em títulos (CC-10, 11, 14) e bens + extrato (CC-12, 13) |
| PR-3 rotas e checklist | CC-15 a CC-19 | As 8 rotas, a flag, o item do checklist e a medição | 14 | Fecha com aceitação verde e a medição no corpo do PR |
| PR-4 tela | CC-20 a CC-23 | Painel, detalhe, sugestão, conferir e i18n | 9 | Fecha com vitest verde e o build de produção |

Ordem: 1 → 2 → 3 → 4. Cada PR sai da `main` e volta para ela. **Não precisa de `integration/`:** os três primeiros só
acrescentam; nada do que existe muda de comportamento até o CC-18, que só troca um item de "não se aplica" para a leitura.

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | Conferir grava retrato; lançar depois deixa `STALE`; duas conferências simultâneas dão uma | `cd server && npx jest src/features/accounting/services/__tests__/AccountReconciliationService --selectProjects unit` e o mesmo caminho com `--selectProjects integration --runInBand` | Nenhum `postEntry`; período relido **dentro** da transação; conferência só muda para ganhar `revokedAt`; diferença calculada no servidor, nunca aceita do cliente |
| PR-2 | Sugestão por data, com aviso do que ficou de fora; não grava | `cd server && npx jest src/features/accounting/services/__tests__/reconciliationSources --selectProjects unit` e `--selectProjects integration --runInBand` | Nenhuma escrita em título, bem ou extrato; registro exaustivo; leituras novas não mudam as antigas (parâmetro `até` opcional) |
| PR-3 | Rotas respondem; contador ativo confere pelo escopo do dono; outro tenant recebe 404; item do checklist segue a §5.6 | `cd server && npx jest src/controllers/__tests__/accountReconciliation --selectProjects acceptance` | Recusa é 403, 404 ou 409, nunca 401; `openapi-paths` e snapshot sem reordenar; nada novo no `tenantMemberGate`; `npm run check:arch` verde |
| PR-4 | Lista, detalhe, sugerir, conferir com e sem diferença, quatro estados | `cd my-app && npx vitest run features/accounting/components/__tests__/AccountReconciliationPanel.test.tsx` | Paridade pt/en; nenhum texto fixo fora do `t()`; a tela nunca calcula a situação, só mostra a do servidor |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/cc-1-conciliacao-nucleo` |
| Destino | `main` |
| Sobreposição | `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `auditCanonical.ts`, `AccountingPolicy.ts` e `IPostingRepository.ts` (a fatia 1 também mexe nos três últimos): conferir os PRs abertos no dia (`gh pr list`) |
| Dependências | nenhum PR |
| Tamanho | 14 arquivos, cerca de 780 linhas (migração não conta) |
| Aprovação | revisor (contábil: trilha e acesso) |
| Depois de pronto | Nada muda para quem usa. Rodar a migração antes do código |
| Se der errado | `git revert`; tabelas vazias. `DROP TABLE` das três e `DROP COLUMN`, se quiser limpar |

**PR-2**

| Campo | Valor |
|---|---|
| Branch | `dev/cc-2-conciliacao-fontes` |
| Destino | `main` |
| Sobreposição | repositórios de título (`VENDA-PARCELADA`, `ESTORNO-PAGAMENTO`), de imobilizado e de conciliação bancária (`TESOURARIA`): conferir no dia |
| Dependências | espera o PR-1 mergeado |
| Tamanho | 15 arquivos, cerca de 700 linhas |
| Aprovação | revisor (lê dinheiro de título e de bem) |
| Depois de pronto | Nada muda para quem usa |
| Se der errado | `git revert`; nenhuma migração |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | `dev/cc-3-conciliacao-rotas` |
| Destino | `main` |
| Sobreposição | `server/src/routes/accounting.ts`, `docs.paths.ts`, `openapi.json`, `factory.ts`, `ChartOfAccountsFixture.ts`, `models/closingChecks.ts`: conferir no dia |
| Dependências | espera o PR-2 e o PR-1 da fatia 1 (`dev/fa-1-checklist-nucleo`) mergeados |
| Tamanho | 14 arquivos, cerca de 720 linhas (`openapi.json` e snapshot não contam) |
| Aprovação | revisor (acesso por escopo e contador) |
| Depois de pronto | A API responde; plano novo nasce com as contas marcadas; o item do checklist passa a valer |
| Se der errado | `git revert`; o item volta a "não se aplica" |

**PR-4**

| Campo | Valor |
|---|---|
| Branch | `dev/cc-4-conciliacao-tela` |
| Destino | `main` |
| Sobreposição | `AccountingView.tsx`, `accounting.service.ts` e os dois `accounting.json`: conferir no dia |
| Dependências | espera o PR-3 mergeado |
| Tamanho | 9 arquivos, cerca de 750 linhas |
| Aprovação | verde (tela; a regra está no servidor) |
| Depois de pronto | Aba "Conciliação de contas" para o dono e para o contador. Build de produção antes de subir |
| Se der errado | `git revert`; a API continua valendo |

## 12. Dependências de merge

- PR-1 · antes · do PR-2: as fontes devolvem o tipo de item do núcleo.
- PR-2 · antes · do PR-3: a rota de sugestão chama o registro de fontes.
- `dev/fa-1-checklist-nucleo` (fatia 1, PR-1) · antes · do PR-3: o CC-18 edita `models/closingChecks.ts`, que nasce lá. Se inverter, o PR-3 não compila.
- PR-3 · antes · do PR-4: a tela chama as rotas.
- Migração do PR-1 · antes · do código do PR-1 no deploy: sem a coluna, toda leitura de conta responde 500.

## 13. Write-set

**PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
`server/src/features/accounting/models/accountReconciliation.ts`,
`server/src/features/accounting/repositories/*AccountReconciliation*.ts`,
`server/src/features/accounting/repositories/IPostingRepository.ts`, `…/PostingRepository.ts`,
`server/src/features/accounting/services/AccountReconciliationService.ts`,
`server/src/features/accounting/dtos/AccountReconciliationDto.ts`,
`server/src/features/accounting/policies/AccountingPolicy.ts`, `…/IAccountingPolicy.ts`,
`server/src/features/accounting/services/__tests__/AccountReconciliationService*.test.ts`.

**PR-2:** `server/src/features/accounting/services/reconciliationSources/**`,
`server/src/features/accounting/repositories/IReceivableRepository.ts`, `…/ReceivableRepository.ts`,
`…/IPayableRepository.ts`, `…/PayableRepository.ts`, `…/IFixedAssetRepository.ts`, `…/FixedAssetRepository.ts`,
`…/IReconciliationRepository.ts`, `…/ReconciliationRepository.ts`, `…/IPostingRepository.ts`, `…/PostingRepository.ts`,
`server/src/features/accounting/services/AccountReconciliationService.ts`.

**PR-3:** `server/src/controllers/accountReconciliationController.ts` (+ teste de aceitação),
`server/src/features/accounting/repositories/IAccountRepository.ts`, `…/AccountRepository.ts`,
`server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts`,
`server/src/features/accounting/models/closingChecks.ts`, `server/src/features/accounting/services/ClosingChecklist*.ts`,
`server/src/features/accounting/dtos/AccountReconciliationDto.ts`, `…/dtos/__tests__/__dto-shapes__.json`.

**PR-4:** `my-app/features/accounting/components/AccountReconciliationPanel.tsx` (+ teste),
`my-app/features/accounting/components/AccountReconciliationDetail.tsx` (+ teste),
`my-app/features/accounting/AccountingView.tsx`, `my-app/lib/services/accounting.service.ts`,
`my-app/public/locales/pt/accounting.json`, `…/en/accounting.json`.

**Registros (pontos de estrangulamento):** `server/src/lib/factory.ts`, `server/src/routes/accounting.ts`,
`server/src/routes/docs.paths.ts`, `server/public/openapi.json`,
`server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/prisma/schema.prisma`.

## 14. Frase de `executa`

> Executa o BRIEF `docs/accounting/BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS-brief.md`, PRs 1 a 4, na ordem, com o F-FA-15 em (a).

## 15. As cinco perguntas (OPS-001)

1. **Responde ao objetivo sob a letra?** O objetivo é o contador revisar em vez de montar (PRE-ADR §1, item 1). A
   sugestão monta; a conferência registra a revisão; a perda de validade impede que a revisão minta depois.
2. **Grau:** a tabela da §1 traz o grau por linha. Assumido: insumo 1. Inferido: insumo 2. Não verificado: insumo 3.
3. **Caso adversarial tentado:** "dá para deixar o checklist verde desmarcando a conta?" Daria, se desmarcar pedisse
   só `canPost`. Por isso a flag pede a mesma permissão de conferir (CC-16).
4. **Checagem que teria falhado:** o PRE-ADR dava as fontes como "adaptadores sobre serviços que já existem". O serviço
   de títulos em aberto só lê a posição de hoje e se recusa a comparar outra data (fato 6). A fonte precisa de leitura
   nova por data, e o título cancelado não tem data (fato 7): virou aviso na tela e lacuna na caixa.
5. **Verdade e risco nas duas primeiras linhas:** no topo.
