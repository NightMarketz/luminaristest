# BE-INCR-E1-DEVOLUCAO-PRODUTO — devolução e cancelamento de venda de produto: estoque e custo (BRIEF)

> **Verdade:** os três forks deste BRIEF (F-E1D-2, 8 e 9) estão ratificados pelo dono em 22/12/2026. O BRIEF cobre
> **só produto**, está cortado em 2 PRs e **ainda não tem `executa`**: nenhum código pode começar.
> **Risco:** nada de pacote muda aqui. A devolução de venda com pacote segue como hoje, inclusive o que hoje está
> errado (§6). Nenhuma simulação deste texto foi executada: são contas no papel sobre o código lido.

## Resumo para o dono

Hoje, quando uma venda de produto é devolvida, o custo do produto continua no resultado e o estoque contábil não
recebe o produto de volta. No cancelamento, o custo sai do resultado, mas o estoque contábil também não volta.
Depois deste BRIEF, nos dois casos o produto volta ao estoque contábil pelo custo com que saiu, e o custo sai do
resultado. As vendas já canceladas ou devolvidas são consertadas sozinhas, uma vez, pelo reprocessamento.

## Contexto

Nó: [`docs/plano/nos/E1-DEVOLUCAO.md`](../plano/nos/E1-DEVOLUCAO.md). Origem: linha CMV e linha E-1 do Nível 5 de
[`GAP-MAP.md`](../operating-manual/GAP-MAP.md). O PR #849 (`8daf6632`) fez o cancelamento estornar o `sale.cogs` no
razão; ficaram de fora o subrazão de estoque (`InventoryItem`) e toda a devolução (`Returned`).

| Campo | Conteúdo |
|---|---|
| Autorização (planejar) | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e, no 2º questionário, F-E1D-2 a 9: "Aceitar as 8 (Recomendado)". Cobre este documento, a nota de decisão e o nó. **Não é `executa`** |
| Ratificação | [`D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO`](../plano/decisoes/D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO.md) |
| Insumos | PR #849; #1680 e #1692 (devolução de venda paga, 17/12); o questionário de 22/10 em [`BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md`](BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md) (Q2, Q8 e Q9); `BE-INCR-INVENTORY-impl-plan.md` (D6, D8); o código do §2 |
| Vizinhos | o BRIEF do pacote (mesmo nó, PR próprio, ainda não aberto); `ESTORNO-PAGAMENTO` (reembolso em dinheiro) e `PAGAMENTO-MISTO` (crédito do cliente) |

## 1. Forks ratificados que este BRIEF executa

| ID | Pergunta | Resposta do dono | Data e citação |
|---|---|---|---|
| F-E1D-2 | Custo e estoque na devolução de produto | **(a)** estorna o `sale.cogs` e devolve o `InventoryItem`, a custo original | 22/12/2026: "Produto: estorna custo e estoque." |
| F-E1D-8 | O reprocessamento refaz a devolução | **(a)** sim. Aqui, só os passos de produto | 22/12/2026: "O reprocessamento conserta o que ficou pela metade." |
| F-E1D-9 | Estoque das vendas já canceladas | **(a)** o reprocessamento repara | 22/12/2026: a mesma frase |

Os outros forks (F-E1D-1, 3, 4, 5, 6 e 7) e os dois novos (F-E1D-10, ratificado em 22/12, e F-E1D-11, pendente) são do BRIEF do pacote. Nenhum item
daqui depende deles.

## 2. Fatos, conferidos na `main` em 22/12/2026 (`6b81af5d7`)

Raiz dos caminhos: `server/src/`. Grau: **V** = lido no arquivo nesta sessão; **I** = inferido, não executado.

| # | Fato | Onde | Grau |
|---|---|---|---|
| P1 | A venda lança a receita partida: D `1.1.2.01` pelo total, C `3.1` (serviço) e C `3.3` (produto) | `features/accounting/domain/mappers/SaleFinalizedMapper.ts:10-12` | V |
| P2 | `Returned` lança `sale.returned`: D 3.2 / C `1.1.2.01` pelo total; não toca `sale.cogs` nem estoque | `features/accounting/services/bridges/SaleReversalBridge.ts:133-174`; `domain/mappers/SaleReturnedMapper.ts:23-24` | V |
| P3 | `Cancelled` estorna receita, liquidação e `sale.cogs`; não devolve o `InventoryItem` | `SaleReversalBridge.ts:78-117` | V (código) / I (tie-out quebrado) |
| P4 | `InventoryService.reverseStockForSale` devolve a custo original, é idempotente por `reversalEventId`, e **não tem chamador** fora do teste unitário | `features/accounting/services/InventoryService.ts:296-370`; `grep -rn reverseStockForSale server/src` (interface, repositório, serviço, teste) | V |
| P5 | O estoque físico (DynamicTable) já volta em `Cancelled` e `Returned` | `features/dynamicTables/rules/plugins/sales/stockSync.ts:239-243` | V |
| P6 | `reconcileSaleCancellations` refaz receita, liquidação e CMV; não tem dependência de estoque | `jobs/accountingSyncReconcile.job.ts:616-628,636-689` | V |
| P7 | `reconcileSaleReturns` só refaz o `sale.returned`; não tem `findEntry`, `reverse` nem estoque | `accountingSyncReconcile.job.ts:745-753` e `:760` em diante; ligação em `:2105` e `:2559-2566` | V |
| P8 | O reprocessamento só lista venda alterada desde a última marca (`JobWatermark`); venda antiga não entra | `accountingSyncReconcile.job.ts:1976-1989`; `server/prisma/schema.prisma:573-579` | V |
| P9 | Item que falha vira linha de pendência; quem a refaz é o "reprocessar pendências", não a passada comum | `accountingSyncReconcile.job.ts:52-59`; `features/accounting/services/ReconcilePendingService.ts:63-79` | V |
| P10 | Se a própria linha de pendência não grava (`pendingWriteFailed`), a marca do job não avança | `accountingSyncReconcile.job.ts:56-59,300-303` | V |
| P11 | Venda paga pode ser devolvida; a liquidação não é estornada e o valor fica credor em `1.1.2.01`. Cancelar venda paga é recusado | `features/dynamicTables/rules/plugins/SalesPlugin.ts:119-120,130`; `SaleReversalBridge.ts:168-174` | V |
| P12 | Venda paga com item de pacote, ou paga com saldo de pacote, é barrada na devolução | `bridges/SaleReturnGuard.ts:28-33` | V |
| P13 | Tela: o modal de devolução tem um texto só ("registra a contra-receita") | `my-app/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx:228-290`; `my-app/public/locales/pt/finance_view.json:148-151` | V |
| P15 | Mês `HARD_CLOSED` nunca reabre; só o `SOFT_CLOSED` volta a `OPEN` | `features/accounting/services/PeriodService.ts:158-173` | V |
| P16 | Regra da casa para fato de mês fechado: o estorno é lançamento novo, **datado em período aberto** (trilho T5). O cancelamento da venda já faz assim: estorna com a data de hoje | `docs/adr/ADR-INCR-AP-accounts-payable.md:134-136`; `docs/plano/trilhos/T5.md`; `SaleReversalBridge.ts:89,105,116` (`scopeToday`) | V |
| P17 | O "reprocessar pendências" de `sale.cogs` lança o custo sem olhar o status da venda; a baixa repetida reaproveita o movimento já gravado | `accountingSyncReconcile.job.ts:2615-2636`; `InventoryService.ts:241-250` | V |
| P18 | Os outros dois caminhos que lançam `sale.cogs` só agem em venda `Finalized` | ponte: `bridges/SaleSalesAccountingBridge.ts:49` (gate) e `:171`; passada: `accountingSyncReconcile.job.ts:2158-2163` (`classifiedFinalized`) | V |
| P14 | A família `/api/sales` é "só dono" no portão de funcionário. Este BRIEF não cria rota | `middleware/tenantMemberGate.ts:94` | V |

## 3. O que muda, com números

Venda de exemplo: 1 produto de R$ 100,00 (custo R$ 40,00) e 1 serviço de R$ 50,00. Total R$ 150,00.
Na venda: D `1.1.2.01` 150 / C `3.3` 100 / C `3.1` 50; custo D `4.2` 40 / C `1.1.3.01` 40; `InventoryItem` −1 un / −4.000.

Saldos depois da operação (negativo = credor). **Negrito** = o que este BRIEF muda.

| # | Caso | `3.3` | `3.1` | 3.2 | `1.1.2.01` | `4.2` | `1.1.3.01` | `InventoryItem` |
|---|---|---|---|---|---|---|---|---|
| S1 | Não paga, **devolvida** | 100 | 50 | 150 | 0 | **0** (hoje 40) | **0** (hoje −40) | **de volta: +1 un / +4.000** |
| S2 | Paga em dinheiro, **devolvida** | 100 | 50 | 150 | −150 (crédito do cliente; caixa `1.1.1.02` +150) | **0** | **0** | **+1 un / +4.000** |
| S3 | Paga no cartão, **devolvida** | 100 | 50 | 150 | −150 (cartão `1.1.2.02` +150) | **0** | **0** | **+1 un / +4.000** |
| S4 | Não paga, **cancelada** | 0 | 0 | 0 | 0 | 0 (já é assim) | 0 (já é assim) | **+1 un / +4.000** (hoje não volta) |
| S5 | Só serviço, devolvida ou cancelada | — | como hoje | como hoje | como hoje | — | — | nada |

A receita líquida da venda devolvida é 150 − 150 = 0, como hoje. S2 e S3: o reembolso é do nó `ESTORNO-PAGAMENTO` e o uso do
crédito é do `PAGAMENTO-MISTO`; aqui o valor só fica em `1.1.2.01`.

| # | Situação | O que acontece |
|---|---|---|
| S6 | Duas devoluções da mesma venda ao mesmo tempo | A ponte roda 2 vezes: 1 movimento de estoque (chave `sale.reversed:<saleId>`) e 1 estorno do `sale.cogs` (`reverseEntry` é idempotente) |
| S7 | Cancelar e devolver a mesma venda ao mesmo tempo | Estoque: 1 movimento, porque a chave é a mesma nos dois ramos. `sale.cogs`: 1 estorno. **Fora daqui:** o razão recebe o estorno da receita **e** o 3.2 (lacuna `L-20261222-123138-a5c1`, já na caixa) |
| S8 | Queda depois do estoque e antes do estorno do `sale.cogs` | A venda acabou de mudar: entra na janela da próxima passada. O reprocessamento chama o estoque de novo (sem efeito) e estorna o `sale.cogs` |
| S9 | Queda depois de mudar o status e antes de qualquer efeito | O mesmo: a próxima passada faz os dois passos |
| S10 | O dia da devolução cai em mês que não está `OPEN` (venda antiga, ou pendência refeita depois) | O estoque e o estorno do `sale.cogs` são datados **hoje**, no fuso da unidade, e o histórico do estorno leva o dia original da devolução (regra P16). Nada fica esperando reabertura: mês `HARD_CLOSED` nunca reabre (P15) |
| S10b | O mês de **hoje** não está `OPEN` | A guarda roda antes de tocar o estoque: nada muda e fica a pendência `ACCOUNTING_PERIOD_NOT_OPEN`. Ela não é eterna: na próxima vez que o "reprocessar pendências" rodar em dia de mês aberto, conclui com a data desse dia |
| S10c | Venda cancelada com o `sale.cogs` **já estornado** e sem estoque devolvido | Só falta o estoque. Não há lançamento novo no razão, então **não há guarda de período**: o estoque volta, datado no dia daquele estorno, mesmo com o mês fechado |
| S12 | A baixa de estoque gravou, o `sale.cogs` falhou e ficou pendente; a venda foi devolvida ou cancelada; alguém roda o "reprocessar pendências" | O retry de `sale.cogs` **não lança** em venda fora de `Finalized` e fecha a pendência (item 8). O estoque já voltou pelo item 1 ou 2; sem `sale.cogs` não há o que estornar. Custo no resultado: 0 |
| S11 | O mês de hoje fecha entre a guarda e o estorno do `sale.cogs` | O estoque já voltou e o razão recusa: fica a mesma pendência, e subrazão e razão divergem em C até alguém reprocessar. É o desenho de 2 commits da baixa (`recordSaleCogs`): subrazão primeiro, razão depois, reprocessamento fecha |

A intenção fica gravada antes dos efeitos: é o próprio status `Cancelled`/`Returned` da venda. Nenhum passo novo pode
recusar a operação do usuário: a transição de status não muda neste BRIEF.

## 4. Checklist (um commit por item, com o id no título)

**PR-1 — servidor: estoque e custo**
1. Cancelamento devolve o `InventoryItem`. No ramo `Cancelled` do `SaleReversalBridge`, antes do estorno do
   `sale.cogs`: se existe `sale.cogs` ainda `Posted`, confere se o período da data do lançamento (hoje) está aberto
   (fechado → não toca o estoque, deixa a pendência `ACCOUNTING_PERIOD_NOT_OPEN` e sai). Se o `sale.cogs` já está
   estornado, **não há guarda**: só falta o estoque (S10c). Chama `reverseStockForSale(scope, { saleId, reversalEventId:
   'sale.reversed:<saleId>', reversalDate })`; estorna o `sale.cogs` como hoje. Cabeçalho `atomicUntil` no JSDoc
   (Contrato §2.3). Testes T2 e T7.
2. Devolução de produto. No ramo `Returned`: escolhe a **data do lançamento** — `returnDay` se o mês dele está
   `OPEN`; senão, hoje no fuso da unidade (regra P16), com o dia original da devolução no histórico do estorno.
   Depois, a mesma guarda de período sobre essa data; `reverseStockForSale` com a **mesma** chave
   `sale.reversed:<saleId>`; e `reverseEntry` do `sale.cogs` com `reversalPostingDate` = a data escolhida. Venda sem
   `sale.cogs` (só serviço) não faz nada disso. O 3.2 e o tratamento da venda paga não mudam. Testes T1, T3 e T6.
3. `reconcileSaleCancellations` ganha a dependência `reverseStock` e a chama antes de olhar o `sale.cogs`, com a
   guarda de período. `retryOneReconcilePendingItem` (ramo `sale.cancelled`) recebe a mesma dependência. Teste T4.
4. `reconcileSaleReturns` ganha `findEntry`, `reverse` e `reverseStock`: para toda venda `Returned` listada, devolve
   o estoque e estorna o `sale.cogs` ainda `Posted`, datado no dia da devolução. O que ele já faz com o
   `sale.returned` não muda. `retryOneReconcilePendingItem` (ramo `sale.returned`) recebe as mesmas dependências.
   Teste T5.
5. Varredura única das vendas antigas (P8), dentro do job.
   - **Quem dispara:** o próprio job, a cada passada, enquanto a linha `JobWatermark` de chave
     `accounting-sync-reconcile:e1-reparo-produto` não for a data-sentinela `9999-12-31`. A chave é **só deste
     reparo**; outro reparo usa outra chave.
   - **O que faz:** lista as vendas `Cancelled` e `Returned` de todos os tenants, **sem** a marca do reprocessamento,
     com `updatedAt` **estritamente maior** que o cursor (o `watermarkAt` dessa chave; ausente = todas), em ordem de
     `updatedAt` e, no empate, de `id`, **até 200 vendas**. Depois **completa o instante**: busca todas as outras
     vendas com `updatedAt` **igual** ao da última da página e as trata na mesma passada, mesmo passando de 200.
     Assim a página seguinte (`>` cursor) nunca relê nem pula venda, com qualquer número de vendas no mesmo instante.
     Passa cada uma pelas funções dos itens 3 e 4.
   - **Cursor:** depois da página, grava o `updatedAt` da última venda tratada (o instante já completo). **Não grava** se alguma venda da página
     falhou e a linha de pendência dela também não gravou (`pendingWriteFailed`, P10): a página é refeita na passada
     seguinte. Venda que falhou e ficou com pendência gravada não segura o cursor.
   - **Como sabe que terminou:** a busca `>` cursor veio com menos de 200 vendas e o cursor pôde ser gravado → grava a
     sentinela e loga `e1-reparo-produto: terminou` com os totais (vendas, reparadas, pendentes).
   - Sem migração: `JobWatermark` já existe. A listagem em página e em ordem é opção nova de
     `findRowsByFieldValueSince` (repositório da DynamicTable, só leitura; nada em `DynamicTableService`).
   - Teste T8. Ele confere a chave **literal** `accounting-sync-reconcile:e1-reparo-produto` e que a linha da marca
     comum do reprocessamento fica **intacta** (mesmo `watermarkAt` antes e depois da varredura).
8. O "reprocessar pendências" de `sale.cogs` (`retryOneReconcilePendingItem`, ramo `sale.cogs`, P17) passa a olhar o
   status: venda fora de `Finalized` **não** chama `recordSaleCogs` nem lança, e a pendência é dada por resolvida.
   Os outros dois caminhos que lançam `sale.cogs` já só agem em `Finalized` (P18) e não mudam. Teste T9.

**PR-2 — tela: o texto do modal (depois do PR-1)**
6. (PR-2) `SaleReasonModal`, devolução: o texto passa a dizer o que acontece. "A devolução registra o valor como devolução
   de venda. Se a venda tem produtos, eles voltam ao estoque pelo custo da venda. Se a venda já foi paga, o valor
   fica como crédito do cliente até o reembolso." Cancelamento: "O cancelamento desfaz a venda. Se ela tem produtos,
   eles voltam ao estoque pelo custo da venda." Chaves em `finance_view.json`, em `pt` e `en`. Teste V1.
7. (PR-2) O modal não ganha chamada nova: o texto é fixo e os estados de carregando, erro e sem permissão da confirmação
   são os que já existem. Teste V2 (o envio, o erro do servidor mostrado e o fechar por Esc continuam funcionando).

**Gates que o diff aciona:** `npx tsc --noEmit` em `server/` e em `my-app/`; `npm run check:arch` (a ponte chama
`InventoryService` pela factory, na orquestração, nunca dentro do motor: Contrato §2.1); nenhum `eventType` de
auditoria novo (`inventory.reversed` já existe); nenhum DTO, rota ou openapi muda; paridade i18n pt/en no PR-2.

## 5. Contratos

```ts
// features/accounting/services/InventoryService.ts — já existe (D8); passa a ter chamador
reverseStockForSale(scope, { saleId, reversalEventId: `sale.reversed:${saleId}`, reversalDate: Date })
//   reversalDate: Cancelled → dia do estorno do sale.cogs (se já existe; sem guarda de período) ou hoje;
//                 Returned  → returnDay se o mês dele está OPEN; senão hoje (P16), com o dia original no histórico

// jobs/accountingSyncReconcile.job.ts
interface SaleCancellationReconcileDeps { /* + */
  reverseStock: (scope: AccountingScope, saleId: string, day: string) => Promise<void>;
  isPeriodOpen: (scope: AccountingScope, day: string) => Promise<boolean>; }
interface SaleReturnReconcileDeps { /* + */
  findEntry: (scope, sourceType: string, sourceId: string) => Promise<{ id: string; status: string } | null>;
  reverse: (scope, unitId: string, entryId: string, day: string) => Promise<void>;
  reverseStock: (scope, saleId: string, day: string) => Promise<void>;
  isPeriodOpen: (scope, day: string) => Promise<boolean>; }

// varredura única
const E1_REPARO_PRODUTO_JOB = 'accounting-sync-reconcile:e1-reparo-produto'; // linha própria em JobWatermark
const E1_REPARO_PAGINA = 200;
const E1_REPARO_FIM = new Date('9999-12-31T00:00:00.000Z');                   // sentinela = terminou
```

| Borda | Resposta |
|---|---|
| Dado antigo | Venda `Cancelled` com `sale.cogs` já estornado e sem movimento `REVERSAL`: a varredura devolve o estoque, datado no dia daquele estorno. Venda `Returned` com `sale.cogs` `Posted`: devolve o estoque e estorna, datado no dia da devolução |
| Repetição | 2ª chamada de `cancel`/`return`: 400, a venda não está mais `Finalized` (como hoje). Ponte, reprocessamento e varredura repetidos: 1 movimento de estoque por venda e 1 estorno |
| Concorrência | S6 e S7: uma chave de estoque por venda. Dois jobs ao mesmo tempo na varredura: os efeitos são idempotentes; o cursor que vence é o último gravado, e reprocessar uma página não muda nada |
| Uso errado | Nada novo: mesmas entradas de hoje. Venda sem `unitId`: a ponte já sai sem efeito (como hoje) |
| Quem pode | Como hoje: o dono da conta (família "só dono", P14) com permissão de editar vendas. Nenhuma rota nova |
| Limite | 200 vendas por passada na varredura. Recusa nada: só divide o trabalho |
| Efeito ao lado | `StockMovement` e `InventoryItem` → `InventoryService`; estorno → `PostingService`; pendências → o job; `JobWatermark` → o job |
| Formato gravado | Estoque: `reversalEventId` = `sale.reversed:<saleId>`. `JobWatermark.job` = `accounting-sync-reconcile:e1-reparo-produto` |

## Critérios de aceite (DoR)

1. **Dado** a venda de exemplo do §3, não paga, com estoque contábil de 10 un / 40.000 centavos antes dela, **quando** o operador a devolve, **então** `4.2` volta a 0, `1.1.3.01` volta ao saldo de antes da venda, o `InventoryItem` volta a 10 un / 40.000, o 3.2 fica em 15.000 e `3.3` e `3.1` seguem em 10.000 e 5.000 (S1) — *Verificação:* `integration` (T1).
2. **Dado** a mesma venda, **quando** o operador a cancela, **então** o `InventoryItem` volta a 10 un / 40.000 e Σ `StockMovement.valueCentsDelta` do produto é igual ao saldo de `1.1.3.01` (S4) — *Verificação:* `integration` (T2).
3. **Dado** a mesma venda **paga** em dinheiro, **quando** o operador a devolve, **então** vale o critério 1, o `sale.settled` segue `Posted` e `1.1.2.01` fica credor em 15.000 (S2) — *Verificação:* `integration` (T3).
4. **Dado** uma venda só de serviço, **quando** o operador a devolve ou cancela, **então** nenhum movimento de estoque nasce e o razão fica como hoje (S5) — *Verificação:* `integration` (T6).
5. **Dado** uma devolução em que a ponte falhou depois do movimento de estoque e antes do estorno do `sale.cogs` (falha externa), **quando** o reprocessamento roda duas vezes, **então** depois da 1ª passada vale o critério 1 e a 2ª não cria movimento nem lançamento (S8) — *Verificação:* `integration` (T5).
6. **Dado** uma venda de produto, **quando** `cancel` e `return` chegam ao mesmo tempo, **então** existe 1 movimento de estoque `REVERSAL` da venda, não 2 (S7) — *Verificação:* `integration` (T7).
7. **Dado** uma venda de produto devolvida num dia cujo mês está `HARD_CLOSED`, e o mês de hoje `OPEN`, **quando** a varredura a trata, **então** o estoque volta e o `sale.cogs` é estornado com a data de **hoje**, o histórico do estorno traz o dia original da devolução e não nasce pendência (S10) — *Verificação:* `integration` (T4).
13. **Dado** o mês de hoje fora de `OPEN`, **quando** a ponte trata uma devolução de produto, **então** estoque e razão não mudam e existe a pendência `ACCOUNTING_PERIOD_NOT_OPEN`; **quando** o "reprocessar pendências" roda depois, em dia de mês `OPEN`, **então** conclui com a data desse dia (S10b) — *Verificação:* `integration` (T4).
14. **Dado** uma venda cancelada com o `sale.cogs` já estornado, sem movimento `REVERSAL`, e o mês daquele estorno `HARD_CLOSED`, **quando** a varredura a trata, **então** o `InventoryItem` volta, datado no dia do estorno, e não nasce pendência (S10c) — *Verificação:* `integration` (T8).
15. **Dado** uma venda de produto com a baixa de estoque gravada, o `sale.cogs` pendente, e depois devolvida (ou cancelada), **quando** o "reprocessar pendências" trata a linha `sale.cogs`, **então** nenhum `sale.cogs` é lançado, a pendência fica resolvida, o `InventoryItem` está de volta e `4.2` = 0 (S12) — *Verificação:* `integration` (T9).
8. **Dado** uma venda de produto cancelada antes deste BRIEF (sem movimento `REVERSAL`) e a marca do reprocessamento **gravada depois dela**, **quando** o job roda, **então** a varredura devolve o `InventoryItem`, grava a sentinela ao terminar e a passada seguinte não lista nada por ela — *Verificação:* `integration` (T8).
9. **Dado** uma página da varredura em que uma venda falha e a linha de pendência dela também não grava, **quando** a passada termina, **então** o cursor não avança e a passada seguinte refaz a mesma página — *Verificação:* `unit` (T8, bloco do cursor).
10. **Dado** uma lista vazia de vendas canceladas e devolvidas, **quando** o job roda, **então** a varredura grava a sentinela na 1ª passada e não escreve mais nada — *Verificação:* `unit` (T8).
11. **Dado** um usuário sem permissão de editar vendas, **quando** chama `cancel` ou `return`, **então** recebe 403 e nenhum movimento de estoque nasce (controle: comportamento de hoje) — *Verificação:* `integration` (T6).
12. **Dado** uma venda de produto da unidade A e o mesmo produto com estoque na unidade B, **quando** o operador devolve a venda da unidade A, **então** só o `InventoryItem` e o razão da unidade A mudam — *Verificação:* `integration` (T1).

- [ ] O modal de devolução mostra o texto do item 6, em `pt` e em `en` — *Verificação:* `vitest` (V1).
- [ ] O modal de cancelamento mostra o texto do item 6 — *Verificação:* `vitest` (V1).
- [ ] Erro do servidor na confirmação aparece no modal e o operador pode tentar de novo sem fechar — *Verificação:* `vitest` (V2).
- [ ] O modal cabe em 375 px de largura sem rolagem horizontal, e abrir, confirmar e fechar funcionam só pelo teclado (Tab, Enter, Esc) — *Verificação:* `runbook-tela` (Playwright, `--device="iPhone 13"` e desktop).

- [ ] **Não funcional:** cada passada da varredura trata no máximo 200 vendas, e a ponte da devolução acrescenta no máximo 1 transação de estoque e 1 estorno por venda, medido contando chamadas no teste T8 e T1 — *Verificação:* `integration` (T8, T1).

## Fora de escopo

- **Tudo de pacote:** devolução de pacote, pacote usado em parte, pacote todo usado, o evento `sale.package.refund`, a guarda `SaleReturnGuard`, a prévia da devolução e o IBS/CBS do pacote. É o BRIEF do pacote, em PR próprio, depois que o F-E1D-11 for decidido (o F-E1D-10 foi ratificado em 22/12: o saldo volta ao pacote).
- Reembolso em dinheiro: nó `ESTORNO-PAGAMENTO`. Crédito para outra venda e a escolha entre os dois (F-VR-9): nó
  `PAGAMENTO-MISTO`.
- Devolução parcial por item (`L-20261222-123806-6f79`) e produto devolvido avariado (`L-20261222-123806-62c1`).
- `stockSync.ts` e o estoque físico da DynamicTable (`L-20261217-213454-b00c`); a trava de itens de venda encerrada (`L-20261217-213453-5933`, `L-20261217-213453-0e91`); cancelar rascunho (`L-20261222-123136-7c91`).
- A corrida entre cancelar e devolver no razão (`L-20261222-123138-a5c1`): aqui só o estoque fica protegido (S7).
- ISS do serviço devolvido: [`PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md`](PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md). O serviço segue como hoje.

## 6. O que este BRIEF não cobre e o que continua como hoje

Sozinho, este BRIEF **não deixa número novo errado na `main`**. Por caso:

| Caso | Depois deste BRIEF | Por quê |
|---|---|---|
| Venda paga com item de pacote, ou paga com saldo de pacote, devolvida | **segue barrada** (400), como hoje | `SaleReturnGuard` não muda (P12) |
| Venda não paga só de pacote, devolvida | **como hoje, e hoje está errado:** lança um 3.2 contra receita que nunca existiu e o saldo do cliente fica (lacuna `L-20261124-060703-d838`). Este BRIEF não piora nem conserta | O ramo `Returned` só ganha os passos de estoque, que não fazem nada em venda sem `sale.cogs` |
| Venda de pacote cancelada | como hoje (#849) | O ramo do pacote não é tocado |
| Venda com pacote **e** produto | o produto volta ao estoque e o custo sai do resultado; o resto como hoje | Os passos novos olham só o `sale.cogs` e os movimentos de estoque da venda |
| Varredura única | só devolve estoque e estorna `sale.cogs`. Para venda `Cancelled`, ela repassa também o que o reprocessamento já faz hoje (receita, liquidação, pacote não usado), tudo idempotente | Usa as mesmas funções da passada comum |

A varredura do pacote, quando existir, terá **chave própria** em `JobWatermark`. A sentinela deste reparo não a impede.

## 7. Vendas que já estão canceladas ou devolvidas

Sem migração. Quem repara é a varredura do item 5.

| Situação gravada | O que a varredura faz |
|---|---|
| `Cancelled`, produto, `sale.cogs` já estornado, sem movimento `REVERSAL` | devolve o `InventoryItem`, datado no dia do estorno, **sem guarda de período** (S10c) |
| `Returned`, produto, `sale.cogs` `Posted`, mês da devolução `OPEN` | devolve o `InventoryItem` e estorna o `sale.cogs`, datados no dia da devolução |
| `Returned`, dia da devolução em mês que não está `OPEN` | os dois passos saem com a data de hoje e o dia original no histórico (P16, S10) |
| Mês de hoje fora de `OPEN` | nada muda; pendência `ACCOUNTING_PERIOD_NOT_OPEN`; a varredura segue. O "reprocessar pendências" conclui em dia de mês aberto (S10b) |
| Venda sem produto | nada |

**Como reverter:** `git revert` do squash. O revert não desfaz os movimentos `REVERSAL` e os estornos de `sale.cogs`
já gravados; eles estão certos sem o código novo e ficam. Para achá-los: `reversalEventId` começando por
`sale.reversed:`. Para a varredura rodar de novo: apagar a linha `accounting-sync-reconcile:e1-reparo-produto` de
`JobWatermark`. Não há cliente em produção antes de 2027 (grau: assumido, memória do projeto).

## 8. Escolhas tomadas (rotina)

- **E1.** Uma chave de estoque por venda (`sale.reversed:<saleId>`), igual nos dois ramos, para cancelar e devolver
  ao mesmo tempo não dobrarem.
- **E6.** Data em mês fechado: sigo a regra que já existe (P16: estorno datado em período aberto, T5; o
  cancelamento já usa hoje). Não é fork. O F-E1D-2 dizia "no dia da devolução"; isso continua valendo quando o mês
  está aberto. O 3.2 de venda antiga em mês fechado **não** muda aqui: continua como a passada de hoje o trata.
- **E7.** O retry de `sale.cogs` passa a respeitar o status (item 8), porque sem isso o reparo devolveria o estoque
  e o custo seria lançado depois.
- **E2.** A guarda de período vem antes do estoque. A corrida que sobra (S11) fica com o desenho de 2 commits que a
  baixa já usa; não ponho a checagem de período dentro da transação do `InventoryService`, que é de outro incremento.
- **E3.** Reparo por varredura dentro do job, com cursor e sentinela, e não por script manual: não depende de alguém
  lembrar no deploy.
- **E4.** A tela não ganha rota de prévia: para produto o texto fixo basta. A prévia é do BRIEF do pacote.
- **E5.** Sem PR-0 de contrato e sem `integration/`: não há contrato novo entre módulos, e o PR-1 sozinho não quebra
  a `main` (§6).

## 9. Fases: o que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes |
|---|---|---|---|
| PR-1 | Critérios 1 a 15 | `cd server && npx jest src/__tests__/saleReturn.reversalGaps.integration.test.ts src/__tests__/saleCancellation.reversalGaps.integration.test.ts --selectProjects integration --runInBand` e `npx jest src/jobs --selectProjects unit` | Guarda de período antes do estoque; estoque antes do razão; custo original, nunca o médio atual; 1 movimento de estoque por venda; 3.2, `sale.settled`, `SaleReturnGuard` e o ramo do pacote intocados; data em período aberto quando o mês do fato fechou; nenhum `sale.cogs` lançado em venda fora de `Finalized`; a varredura tem chave própria, não toca a marca comum, não avança com `pendingWriteFailed`, não relê página e para sozinha; `stockSync.ts` e `DynamicTableService.ts` intocados |
| PR-2 | Critérios de tela | `cd my-app && npx vitest run features/dashboard/category-views/finance/components/sales` e build de produção | Textos em pt e en; nenhuma chamada nova |

Cada PR é uma sessão nova do implementador e fecha com handoff ao abrir o PR. Revisor independente obrigatório no
PR-1 (dinheiro).

**Testes-guarda** (nascem vermelhos, no molde do `saleCancellation.reversalGaps.integration.test.ts`: SQLite real,
preset `beautySalon`, rota real, pré-condição asserida antes da ação): T1 a T9 conforme os critérios. T8 grava a
marca do reprocessamento **depois** da venda antiga; sem a varredura ele falha.

## 10. Corte em PRs: ficha e `write_set`

### PR-1 — `fix(accounting): devolução e cancelamento de produto devolvem estoque e custo`

| Campo | Valor |
|---|---|
| Branch | `dev/e1-produto-estoque-custo` |
| Destino | `main` |
| Sobreposição | conferir PRs abertos em `SaleReversalBridge.ts` e `accountingSyncReconcile.job.ts` |
| Dependências | nenhuma |
| Tamanho | 9 arquivos, cerca de 720 linhas |
| Aprovação | revisor (dinheiro) |
| Depois de pronto | Produto devolvido ou cancelado volta ao estoque contábil pelo custo original. A varredura repara as vendas antigas, 200 por passada: conferir no log a linha `e1-reparo-produto: terminou` e as pendências `ACCOUNTING_PERIOD_NOT_OPEN` que sobrarem |
| Se der errado | `git revert` do squash; movimentos `REVERSAL` e estornos já gravados ficam (§7) |

`write_set`: `server/src/features/accounting/services/bridges/SaleReversalBridge.ts`,
`server/src/jobs/accountingSyncReconcile.job.ts`,
`server/src/features/dynamicTables/repositories/{IDynamicTableRepository,DynamicTableRepository}.ts`,
`server/src/__tests__/saleReturn.reversalGaps.integration.test.ts` (novo),
`server/src/__tests__/saleCancellation.reversalGaps.integration.test.ts`,
`server/src/features/accounting/services/bridges/__tests__/SaleReversalBridge.test.ts`, testes do job.
`registros`: nenhum.

### PR-2 — `feat(front): modal de devolução e de cancelamento diz o que acontece com produto e valor pago`

| Campo | Valor |
|---|---|
| Branch | `dev/e1-produto-tela` |
| Destino | `main` |
| Sobreposição | conferir PRs abertos em `components/sales/**` |
| Dependências | espera o PR-1 (o texto só é verdade depois dele) |
| Tamanho | 4 arquivos, cerca de 120 linhas |
| Aprovação | verde (só texto de tela e teste) |
| Depois de pronto | O operador lê, antes de confirmar, que o produto volta ao estoque e que o valor pago fica como crédito |
| Se der errado | `git revert` do squash; o modal volta ao texto antigo |

`write_set`: `my-app/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx`,
`my-app/public/locales/{pt,en}/finance_view.json`, teste ao lado.

## 11. Dependências de merge e ordem com as lacunas vizinhas

- PR-1 · antes · do PR-2: o texto da tela promete o que o PR-1 faz.
- PR-1 · antes · do BRIEF do pacote: os dois editam `SaleReversalBridge.ts` e o job; o do pacote parte do PR-1.

| Lacuna | Ordem com este BRIEF |
|---|---|
| `L-20261217-213454-b00c` (reserva baixada duas vezes em `stockSync.ts:240`) | Independente: estoque físico, arquivo que este BRIEF não toca |
| `L-20261217-213453-5933` e `…-0e91` (item de venda encerrada pode mudar) | Independente: `reverseStockForSale` lê os movimentos da venda, não os itens |
| `L-20261222-123138-a5c1` (duas transições ao mesmo tempo) | Independente. O estoque fica protegido pela chave única; o razão continua com o defeito dela (S7) |
| `L-20261222-123136-7c91` (rascunho não cancela) | Independente: este BRIEF não toca `SalesCancellationService` |

## 12. Não verificado

- Nenhuma conta do §3 foi executada. O tie-out quebrado depois do #849 (P3) é dedução; T2 prova ou refuta.
- A assinatura completa de `findRowsByFieldValueSince` e o custo da opção de página: não lidos além da interface.
- Se `reverseStockForSale` tem alguma checagem de período própria (S10c supõe que não): não li o método até o fim.
- Como `reverseEntry` responde a período fechado (código do erro): assumido igual ao da passada de hoje
  (`classifyBlockedSyncError`, `accountingSyncReconcile.job.ts:692`).
- Odoo e ERPNext para o F-E1D-2: grau assumido (não lidos). O fork já está ratificado.

## 13. Frase de `executa`

> Executa o BE-INCR-E1-DEVOLUCAO-PRODUTO: os PRs 1 e 2 do §10, com os forks F-E1D-2, 8 e 9 como ratificados.

Sem essa frase (ou outra do dono com o mesmo alcance), nenhuma sessão de feature, instrumentação ou correção abre.
