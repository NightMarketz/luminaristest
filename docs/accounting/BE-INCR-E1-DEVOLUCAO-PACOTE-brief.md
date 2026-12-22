# BE-INCR-E1-DEVOLUCAO-PACOTE — devolução e cancelamento de venda: estoque, custo e pacote (BRIEF)

> **Verdade:** os 9 forks estão ratificados pelo dono (F-E1D-1 em 28/11; F-E1D-2 a 9 em 22/12/2026). O BRIEF está
> completo, cortado em 5 PRs, e **ainda não tem `executa`**: nenhum código pode começar.
> **Risco:** um ponto do F-E1D-1 e um do F-E1D-7 não fecham com o código de hoje (§3, marcados ⚠). O primeiro foi
> resolvido pela decisão mais nova do dono; o segundo virou o fork **F-E1D-10, PENDENTE**, e não trava os 5 PRs.

## Resumo para o dono

Hoje, devolver uma venda de produto deixa o custo no resultado e o estoque contábil errado. Devolver um pacote lança
uma "devolução de receita" que nunca existiu, e o cliente fica com o saldo. Pacote usado em parte não tem saída.
Depois deste BRIEF: produto devolvido volta ao estoque pelo custo original; pacote não usado é desfeito por inteiro;
pacote usado em parte devolve só o que sobrou, contando primeiro a compra mais antiga; pacote todo usado é recusado
com aviso; e o reprocessamento noturno conserta o que parou no meio. O dinheiro não sai do caixa aqui: o valor fica
como crédito do cliente em `1.1.2.01`, e o reembolso ou o crédito para outra venda é do nó `ESTORNO-PAGAMENTO` (#1735).

## Contexto

Nó: [`docs/plano/nos/E1-DEVOLUCAO.md`](../plano/nos/E1-DEVOLUCAO.md). Origem: linha E-1 e linha CMV do
[`GAP-MAP.md`](../operating-manual/GAP-MAP.md) (Nível 5). O PR #849 (`8daf6632`) corrigiu só o cancelamento de pacote
não consumido e o CMV no cancelamento. Este BRIEF fecha o resto: devolução (`Returned`), pacote consumido em parte ou
por inteiro, e o subrazão de estoque (`InventoryItem`).

| Campo | Conteúdo |
|---|---|
| Autorização (planejar) | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e, no 2º questionário (#1736), F-E1D-2 a 9: "Aceitar as 8 (Recomendado)". Cobre este documento, a nota de decisão e o nó. **Não é `executa`** |
| Ratificações | [`D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE`](../plano/decisoes/D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE.md) e [`D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO`](../plano/decisoes/D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO.md) |
| Insumos | PR #849; #1680 e #1692 (devolução de venda paga, 17/12); dossiê legal [`pesquisas-legais/e1-devolucao-pacote/relatorio.md`](../../pesquisas-legais/e1-devolucao-pacote/relatorio.md); `BE-INCR-PACOTE-VALIDADE-brief.md` §2 e F-PV-8; `BE-INCR-IBS-CBS-2027-brief.md` itens 17–18; o código do §2 |
| Vizinhos | `PACOTE-VALIDADE` (guarda 9.2); `X14` e `X14-CAIXA` (subrazão fiscal e recebimento); `ESTORNO-PAGAMENTO` (#1735: reembolso e crédito, F-VR-9); `FE-INCR-VENDA-PACOTE` (tela da venda) |

Exemplo usado no texto: **pacote de R$ 100,00**. Venda: D `1.1.2.01` / C `2.1.1.01` = 100. Consumo de R$ 40,00 é uma
venda de serviço paga com `Package Balance`: receita D `1.1.2.01` / C `3.1` = 40, liquidação D `2.1.1.01` / C `1.1.2.01`
= 40 e movimento `debit` de 4000 no saldo.

## 1. Forks ratificados

| ID | Pergunta | Resposta do dono | Data e citação |
|---|---|---|---|
| F-E1D-1 | Devolução de pacote não consumido | **(a)** tratar como cancelamento: sem 3.2, tira o saldo e estorna o `sale.package.sold` | 28/11/2026: "(a) Tratar como cancelamento (Recomendado)" |
| F-E1D-2 | Custo e estoque na devolução de produto | **(a)** estorna o `sale.cogs` e devolve o `InventoryItem`, a custo original | 22/12/2026: "Produto: estorna custo e estoque." |
| F-E1D-3 | Pacote usado em parte | **(a)** devolve só o resíduo, com lançamento novo `sale.package.refund` | 22/12/2026: "Pacote usado em parte: devolve só o que não foi usado" |
| F-E1D-4 | Pacote todo usado | **(a)** recusa com 400 antes de mudar o status | 22/12/2026: "Pacote todo usado: recusa com aviso." |
| F-E1D-5 | De qual compra é o saldo | **(a)** a compra mais antiga é consumida primeiro (FIFO) | 22/12/2026: "consumindo primeiro a compra mais antiga" |
| F-E1D-6 | Contrapartida do resíduo | **(a)** C `1.1.2.01` | 22/12/2026: "Aceitar as 8 (Recomendado)" |
| F-E1D-7 | Serviço já prestado e devolvido | **(a)** segue como hoje (3.2) e vai pergunta ao contador sobre o ISS | 22/12/2026: "Serviço já prestado: segue como hoje, com pergunta ao contador sobre o ISS." |
| F-E1D-8 | O reprocessamento refaz a devolução | **(a)** sim, todos os passos | 22/12/2026: "O reprocessamento conserta o que ficou pela metade." |
| F-E1D-9 | Estoque das vendas já canceladas | **(a)** o reprocessamento repara | 22/12/2026: a mesma frase |

As opções não escolhidas de cada fork estão no histórico deste arquivo (`git log -p`, versão de 22/10). Elas saíram do
checklist: não há mais item "se (b)".

**Base legal comum** (dossiê [D04] e [D05], lidos no Planalto em 22/10/2026): o Dec. 12.955/2026 art. 57 § 1º chama de
**cancelamento** o desfazimento antes do fornecimento e de **devolução** o desfazimento depois. O pacote pago antes é a
hipótese da LC 214/2025 art. 10 § 4º; se o serviço não é prestado, o § 5º manda aplicar as regras do cancelamento.

## 2. Fatos, reconferidos na `main` em 22/12/2026 (`6b81af5d7`)

Raiz dos caminhos: `server/src/`. Grau: **V** = lido no arquivo nesta sessão; **I** = inferido, não executado.

| # | Fato | Onde | Grau |
|---|---|---|---|
| F1 | `Returned` lança `sale.returned`: D 3.2 / C `1.1.2.01` pelo `totalAmount` inteiro | `features/accounting/services/bridges/SaleReversalBridge.ts:133-168`; `features/accounting/domain/mappers/SaleReturnedMapper.ts:23-24` | V |
| F2 | O ramo `Returned` não toca `sale.cogs`, `sale.package.sold`, saldo de pacote nem estoque | `SaleReversalBridge.ts:133-174` | V |
| F3 | Venda só de pacote não lança receita; o ramo `Returned` pula o gate de receita e lança o 3.2 assim mesmo | `bridges/SaleSalesAccountingBridge.ts:66`; `SaleReversalBridge.ts:145-151` | V |
| F4 | A guarda 9.2 bloqueia o vencimento de saldo com origem `Returned`; só `Cancelled` com `reversal` é liberado | `jobs/accountingSyncReconcile.job.ts:1778-1790` | V |
| F5 | `reverseCreditFromSale`: saldo menor que o crédito devolve `'consumed'` sem escrever; senão tira o crédito inteiro | `features/packages/services/PackageBalanceService.ts:235-272` | V |
| F6 | Consumo: `sale.settled` com `Package Balance` debita `2.1.1.01`; o movimento `debit` sai depois do commit | `domain/mappers/SaleSettledMapper.ts:32,43`; `features/sales/services/RegisterPaymentService.ts:192` | V |
| F7 | Um saldo por cliente × pacote, com uma validade só (a mais longa); créditos guardados por `saleId` | `PackageBalanceService.ts:75-120` (junção em `:104-107`) | V |
| F8 | `InventoryService.reverseStockForSale` (custo original, idempotente por `reversalEventId`) **não tem chamador** fora do teste unitário | `features/accounting/services/InventoryService.ts:296-370`; `grep -rn reverseStockForSale server/src` (4 arquivos: interface, repositório, serviço, teste) | V |
| F9 | O cancelamento estorna o `sale.cogs` no razão e não devolve o `InventoryItem` | `SaleReversalBridge.ts:113-117` + F8 | V (código) / I (tie-out quebrado) |
| F10 | O estoque físico (DynamicTable) volta em `Cancelled` e `Returned` vindos de `Finalized` | `features/dynamicTables/rules/plugins/sales/stockSync.ts:239-243` | V |
| F11 | `reconcileSaleReturns` só refaz o `sale.returned`; as dependências não têm `findEntry`, `reverse` nem saldo | `accountingSyncReconcile.job.ts:745-753` e `:760` em diante; ligação em `:2105` e `:2559-2566` | V |
| F12 | `reconcileSaleCancellations` refaz saldo, receita, liquidação, CMV e `sale.package.sold`; pacote consumido vira pendência `PACKAGE_ORIGIN_REVERSED` | `accountingSyncReconcile.job.ts:636-689` (pendência em `:670-680`) | V |
| F13 | A devolução é da venda inteira: o DTO tem `tableId`, `saleId` e `reason` | `features/sales/dtos/SalesCancellationDto.ts:12-21` | V |
| F14 | Venda **paga** pode ser devolvida (17/12, #1680); cancelar venda paga segue recusado | `features/dynamicTables/rules/plugins/SalesPlugin.ts:119-120,130` | V |
| F15 | A guarda barra, na devolução de venda paga: (1) consumo pago com saldo de pacote; (2) qualquer venda com item de pacote, inclusive a mista | `bridges/SaleReturnGuard.ts:28-33`; chamada em `features/sales/services/SalesCancellationService.ts:79` | V |
| F16 | Na devolução de venda paga, a liquidação (`sale.settled`) **não** é estornada: o valor fica credor em `1.1.2.01`; o recebimento ainda não liquidado é anulado | `SaleReversalBridge.ts:168-174`; `bridges/ReceitaFiscalRecebimentoBridge.ts:53,80` | V |
| F17 | Venda só de pacote não é recebimento-base do Simples pelo caixa | `ReceitaFiscalRecebimentoBridge.ts:36-37,62` | V |
| F18 | `registrarEstorno` devolve 0 quando a venda não tem linha `VENDA` no subrazão fiscal (pacote com `CONSUMO`) | `features/accounting/services/ReceitaFiscalService.ts:188-190` | V |
| F19 | Venda `Cancelled` ou `Returned` com nota autorizada viva vira pendência `sale_cancelled_with_live_document` | `features/accounting/services/FiscalDocumentEmissionService.ts:670-671` | V |
| F20 | `sale.package.expired` existe só por binding (arquétipo + fixtures), sem classe de mapper; o job confere `hasMapper` antes de mexer no saldo | `features/accountingBinding/domain/archetypes/PerformanceLiabilityReleaseArchetype.ts:17`; `fixtures/saleBinding.ts:70,184`; `fixtures/clinicBinding.ts:52,145`; `accountingSyncReconcile.job.ts:1660` | V |
| F21 | A antecipação de IBS/CBS lê como cancelamento só o `sale.package.sold` estornado no mês | `features/accounting/repositories/IIbsCbsPacoteRepository.ts:15-16` | V |
| F22 | Venda mista com item de pacote lança o total como receita, sem passivo e sem crédito de saldo | `bridges/SalePackageSoldBridge.ts:57`; `SaleSalesAccountingBridge.ts:66` | I |
| F23 | Tela: o modal de devolução tem um texto só ("registra a contra-receita") e o serviço mostra "Devolução registrada." para todo caso | `my-app/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx:228-290`; `my-app/lib/services/sales.service.ts:54-58` | V |

**O que mudou desde 22/10:** as pontes saíram de `accounting/sync/` para `accounting/services/bridges/` e os mappers
para `accounting/domain/mappers/`. O `SaleReturnGuard` mora em `accounting/services/bridges/`, exposto por
`accounting/public/saleReturnGuard.ts` (não em `features/sales/`). F14 a F17, F20 e F21 são novos.

## 3. O que cada desfecho faz (com os forks ratificados)

R = resíduo da venda de pacote (o que não foi usado). C = custo original da baixa.

| Venda | `Cancelled` | `Returned` |
|---|---|---|
| Produto | estorna receita, liquidação e `sale.cogs` (como hoje); **`InventoryItem` +qtd/+C** | 3.2 = total (como hoje); **estorna `sale.cogs`; `InventoryItem` +qtd/+C** |
| Serviço | como hoje | como hoje: 3.2 = total; pergunta do ISS ao contador (§9) |
| Pacote, nada usado | como o #849 | **igual ao cancelamento, sem 3.2** |
| Pacote, usado em parte | **movimento `reversal` = R; `sale.package.refund` D `2.1.1.01` / C `1.1.2.01` = R**; o `sale.package.sold` fica | igual ao cancelamento, sem 3.2 |
| Pacote, todo usado ou vencido | **400 `PACKAGE_FULLY_CONSUMED`**, nada muda | **400 `PACKAGE_FULLY_CONSUMED`**, nada muda |

**Data dos lançamentos novos:** em `Cancelled`, o dia de hoje no fuso da unidade (como hoje, `scopeToday`). Em
`Returned`, o dia da devolução (`returnDay`, o mesmo do 3.2).

**⚠ Ponto 1 — venda de pacote paga e devolvida: a liquidação não é estornada.** A nota de 28/11 dizia "e o
`sale.settled`, se houver". Em 17/12 o dono liberou a devolução de venda paga com o valor **como crédito em
`1.1.2.01`** (F16), e em 22/12 respondeu no F-VR-9: "Enquanto o reembolso não sai, o valor fica em 1.1.2.01, como
hoje." Estornar a liquidação diria que o dinheiro saiu do caixa, e ele não saiu. Então, em `Returned`: estorna-se o
`sale.package.sold` (ou lança-se o `sale.package.refund`) e o `sale.settled` **fica**. Resultado no exemplo pago e não
usado: `2.1.1.01` = 0, caixa = 100, `1.1.2.01` = 100 credor (crédito do cliente). Vale a decisão mais nova; a opção (a)
do F-E1D-1 não muda. Em `Cancelled` nada muda: venda paga não cancela (F14).

**⚠ Ponto 2 — consumo pago com saldo de pacote e devolvido: o F-E1D-7 não cobre.** "Segue como hoje" vale para o
serviço pago em dinheiro (3.2 e crédito em `1.1.2.01`). Para o consumo pago com saldo, "hoje" é a guarda barrar (F15),
porque o 3.2 criaria um crédito em `1.1.2.01` sem dinheiro por trás e o saldo não voltaria. Isso é o fork F-E1D-10 (§8).
Até a resposta, a guarda continua barrando.

### O que a guarda `SaleReturnGuard` passa a fazer (devolução de venda paga)

| Caso | Hoje | Depois deste BRIEF |
|---|---|---|
| Só pacote, nada usado | 400 "aguarda decisão do dono" | **passa**: tira o saldo, estorna o `sale.package.sold`; R$ 100 ficam credores em `1.1.2.01` |
| Só pacote, usado em parte | 400 | **passa**: tira R do saldo, lança o `sale.package.refund`; R fica credor em `1.1.2.01` |
| Só pacote, todo usado ou vencido | 400 | 400 `PACKAGE_FULLY_CONSUMED` (item 9; vale também para venda não paga e para cancelar) |
| Venda mista com item de pacote | 400 | **segue 400**, com texto novo: "Venda com pacote e outros itens não pode ser devolvida." (defeito F22, lacuna `L-20261222-123806-27e0`) |
| Consumo pago com saldo de pacote | 400 | **segue 400**, com texto novo: "Venda paga com saldo de pacote ainda não pode ser devolvida." (F-E1D-10 PENDENTE) |

Venda não paga não passa pela guarda (como hoje).

### Fronteira com o F-VR-9 (reembolso ou crédito)

Este BRIEF **para em `1.1.2.01`**. Ele não paga o cliente, não cria `2.1.1.02`, não escolhe "reembolso ou crédito" e
não mexe em caixa ou banco. Tudo isso é do nó `ESTORNO-PAGAMENTO` (PRE-ADR `VENDA-RECEBIVEL`, #1735). O contrato
entre os dois: depois da devolução, o saldo credor de `1.1.2.01` daquela venda é o valor que o cliente tem a receber,
e `sourceId` = `saleId` nos lançamentos `sale.returned`, estorno do `sale.package.sold` e `sale.package.refund`.

## 4. Checklist (um commit por item, com o id no título)

**PR-0 — contrato: o evento `sale.package.refund`** (nada o chama ainda)
1. `AccountingSyncPort`: `'sale.package.refund'` entra em `SaleSourceType` e nasce `buildSalePackageRefundEvent` (§5).
2. Arquétipo `PerformanceLiabilityRefundArchetype` (D passivo-diferido / C controle-recebível = `refundCents`), no
   catálogo, no molde do `PerformanceLiabilityReleaseArchetype` (F20). Sem classe de mapper.
3. `saleBinding` e `clinicBinding`: a chave `'sale.package.refund': ['refundCents', 'dimension']` e a regra
   D `2.1.1.01` / C `1.1.2.01`. `TieOutDiagnosticService`: a chave entra no mapa de exaustividade (movimenta `1.1.2`).
4. Teste unitário do arquétipo: 6000 centavos geram D `2.1.1.01` 6000 / C `1.1.2.01` 6000; valor 0, negativo, não
   inteiro ou acima de `MAX_CENTS` é recusado com o código de cada guarda.

**PR-1 — estoque e custo (F-E1D-2, F-E1D-8 e F-E1D-9; não depende do PR-0)**
5. Cancelamento devolve o `InventoryItem`: no ramo `Cancelled`, `reverseStockForSale(scope, { saleId,
   reversalEventId: 'sale.cancelled:<saleId>', reversalDate })` **antes** do estorno do `sale.cogs`. Teste T2.
6. Devolução de produto: o ramo `Returned` chama `reverseStockForSale` (`reversalEventId: 'sale.returned:<saleId>'`)
   e depois estorna o `sale.cogs` com `reversalPostingDate` = `returnDay`. O 3.2 não muda. Teste T1.
7. `reconcileSaleCancellations` ganha `reverseStock` e o chama antes de estornar o `sale.cogs`. Repara as vendas já
   canceladas (F-E1D-9). Teste T9.
8. `reconcileSaleReturns` ganha `findEntry`, `reverse` e `reverseStock`, e refaz subrazão → `sale.cogs` de toda venda
   `Returned` com `sale.cogs` ainda `Posted`. `retryOneReconcilePendingItem` (ramo `sale.returned`) recebe as mesmas
   dependências. Teste T8a.

**PR-2 — pacote: saldo, razão e reprocessamento (F-E1D-1, 3, 5, 6, 8; depois do PR-0 e do PR-1)**
9. `PackageBalanceService.residualOfSale(scope, saleId, tx?)` pela regra FIFO do §5. Teste unitário T7.
10. `reverseCreditFromSale` devolve o desfecho tipado do §5 (`reversed`, `partial`, `consumed`, `no_credit`). Em
    `partial`, o movimento `reversal` leva `deltaCents` = R. A chave de idempotência não muda. A validade do saldo não
    é recalculada (escolha E5).
11. Ramo `Cancelled`: em `partial`, lança o `sale.package.refund` com R (lido do movimento `reversal`) e **não**
    estorna o `sale.package.sold`. Antes de tirar o saldo, confere `hasMapper(unitId, 'sale.package.refund')`; sem
    mapper, não mexe no saldo e deixa a pendência `NO_MAPPER_FOR_UNIT` (molde do F20). Testes T4 e T18.
12. Ramo `Returned`, venda de pacote (escolha E2): não lança o 3.2; segue o caminho do item 11 ou o estorno do
    `sale.package.sold`; **não** estorna o `sale.settled` (⚠ ponto 1). No subrazão fiscal, quando há linha `VENDA`
    e o desfecho é `reversed`, grava `CANCELAMENTO` (não `DEVOLUCAO`); em `partial`, não grava linha (§9 item 2).
    Testes T3, T5 e T10.
13. Guarda 9.2 (`findReversedOrigin`): origem `Returned` ou `Cancelled` com movimento `reversal` não bloqueia mais o
    vencimento. Asserção em T3.
14. `reconcileSaleCancellations`: `partial` lança o `sale.package.refund` e fecha a pendência; `consumed` em venda
    **já** cancelada fecha a pendência `PACKAGE_ORIGIN_REVERSED` sem lançamento (escolha E8). Teste T11.
15. `reconcileSaleReturns`, venda de pacote: se existe `sale.returned` `Posted` (o 3.2 errado de antes), estorna-o;
    depois refaz saldo → `sale.package.sold` ou `sale.package.refund`. Não refaz o 3.2 para venda de pacote.
    Testes T8b e T12.
16. `IbsCbsPacoteRepository.dadosDoMes`: `cancelamentos` passa a trazer também o `sale.package.refund` do mês, com o
    valor R, para o mesmo aviso do cancelamento (LC 214 art. 10 § 5º; F21). Sem débito novo. Teste unitário T13.

**PR-3 — borda do servidor: recusa, guarda e prévia (F-E1D-4; depois do PR-2)**
17. `SalesCancellationService.transition`: antes de mudar o status, se a venda tem crédito de pacote e
    `residualOfSale.residualCents === 0`, lança `ValidationError` com `errorCode: 'PACKAGE_FULLY_CONSUMED'`. Vale
    para cancelar e devolver, paga ou não. Teste T6.
18. `SaleReturnGuard`: deixa passar a venda paga só de pacote; mantém as duas recusas da tabela do §3 com os textos
    novos e `errorCode` próprio (`SALE_RETURN_MIXED_PACKAGE`, `SALE_RETURN_PACKAGE_BALANCE`). Teste T14.
19. Rota nova `POST /api/sales/reversal-preview` (Route → Controller → `SalesCancellationService.preview`), só
    leitura, com o DTO do §5. Doc em `routes/docs/sales.paths.ts`; snapshot de shape do DTO; contagem do
    `openapi-paths.test.ts`. Teste T15.
20. A resposta de `POST /api/sales/cancel` e `/return` ganha o campo `packageReversal` (§5). Teste T16.

**PR-4 — tela (depois do PR-3)**
21. `sales.service.ts`: `previewReversal`; `cancelSale` e `returnSale` deixam de mostrar um aviso fixo e devolvem o
    `packageReversal`. Tipos gerados de `SalesCancellationDto`.
22. `SaleReasonModal`: ao abrir, chama a prévia e mostra o desfecho do §6. Estados: carregando, erro com "Tentar de
    novo", recusado (botão de confirmar desabilitado, com o motivo). Textos em `pt` e `en` (`finance_view.json`).
23. Aviso depois de confirmar, por desfecho (§6). Testes Vitest V1 a V5.

**Gates que o diff aciona (em todo PR):** `npx tsc --noEmit` em `server/` e em `my-app/`; `npm run check:arch` (o
serviço de cancelamento chama `PackageBalanceService` pela factory, na orquestração, nunca dentro do motor: Contrato
§2.1); nenhum `eventType` de auditoria novo (`inventory.reversed` já existe); paridade i18n pt/en no PR-4.

## 5. Contratos

```ts
// features/accounting/ports/AccountingSyncPort.ts  (PR-0)
type SaleSourceType = /* … */ | 'sale.package.refund';
buildSalePackageRefundEvent(input: {
  saleId: string; unitId: string;
  refundCents: number;   // inteiro > 0, lido do movimento 'reversal'; nunca reais → centavos
  occurredAt: string;    // date-only do escopo: hoje (Cancelled) ou returnDay (Returned)
  label: string;         // `Devolução de saldo de pacote ${saleId}`
}): AccountingEvent;      // sourceId = saleId; D 2.1.1.01 / C 1.1.2.01 = refundCents

// features/packages/services/PackageBalanceService.ts  (PR-2)
export type PackageReversalOutcome =
  | { kind: 'no_credit' }
  | { kind: 'reversed'; reversedCents: number }                        // R == crédito
  | { kind: 'partial';  reversedCents: number; consumedCents: number } // 0 < R < crédito
  | { kind: 'consumed'; consumedCents: number };                       // R == 0, nada escrito
residualOfSale(scope, saleId, tx?): Promise<{ creditCents: number; residualCents: number } | null>; // null = sem crédito
reverseCreditFromSale(scope, saleId): Promise<PackageReversalOutcome>;

// features/sales/dtos/SalesCancellationDto.ts  (PR-3)
export const ReversalPreviewSchema = z.object({
  tableId: z.string().min(1), saleId: z.string().min(1), target: z.enum(['cancel', 'return']),
}).strict();
export const PackageReversalSchema = z.object({
  kind: z.enum(['full', 'partial']), refundCents: z.number().int().positive(), consumedCents: z.number().int().min(0),
}).strict();
export const ReversalPreviewResultSchema = z.object({
  allowed: z.boolean(),
  refusal: z.object({ errorCode: z.string(), message: z.string() }).strict().nullable(), // preenchido quando allowed = false
  package: PackageReversalSchema.nullable(),                                             // null = venda sem pacote
  restocksProducts: z.boolean(),                                                         // a venda tem linha de produto
}).strict();
// resposta de /cancel e /return: a linha da venda + packageReversal: PackageReversal | null
// (null = venda sem pacote, ou a ponte falhou e o reprocessamento vai refazer)
```

**Regra do resíduo (F-E1D-5, FIFO).** Lida na transação, junto do saldo:
`R(S) = min( crédito(S), max( 0, saldo − Σ créditos mais novos que S e sem movimento 'reversal' ) )`.
"Mais novo" = `createdAt` do movimento `credit` maior; empate pelo `id`. O saldo já reflete consumo e vencimento.
Exemplo: duas compras de 100, consumo de 40, saldo 160. Devolver a mais antiga: `min(100, max(0, 160 − 100))` = 60.
Devolver a mais nova: `min(100, 160)` = 100.

**Bordas de cada comando**

| Borda | `cancel` / `return` | `reversal-preview` |
|---|---|---|
| Dado antigo | Venda já `Cancelled`/`Returned` antes deste BRIEF: o reprocessamento repara (§7). Movimento `reversal` antigo tem sempre o crédito inteiro: lido como `reversed` | Venda que não está `Finalized`: `allowed: false`, `errorCode: 'SALE_NOT_FINALIZED'` |
| Repetição | 2ª chamada: 400 (a venda não está mais `Finalized`). A ponte e o reprocessamento são idempotentes: movimento `reversal` único por venda, `reverseEntry` idempotente, `reversalEventId` no estoque, `sourceId` = `saleId` no `sale.package.refund` | Sem efeito: só lê |
| Concorrência | Duas transições ao mesmo tempo (lacuna `a5c1`): a ponte pode rodar 2 vezes; cada passo é idempotente, então nada dobra **nos passos deste BRIEF**. Consumo entre a conferência do item 17 e a ponte: a ponte recalcula R na transação; se der 0, fica a pendência `PACKAGE_ORIGIN_REVERSED` (único caso em que ela sobra) | A prévia pode envelhecer; o valor que vale é o `packageReversal` da resposta |
| Uso errado | Corpo fora do schema: 400 (Zod). `saleId` de outro tenant, inexistente ou de outra tabela: 404 | Igual |
| Quem pode | Quem pode editar dado da tabela de vendas (`canManageData`); sem isso, 403 e nada muda. Outro tenant: 404 | A mesma permissão da escrita |
| Limite | `refundCents` inteiro, > 0 e ≤ `MAX_CENTS`; acima recusa com `MAX_CENTS_EXCEEDED` | — |
| Efeito ao lado | Quem escreve: `PackageBalanceMovement` (`reversal`) e saldo → `PackageBalanceService`; lançamentos → `PostingService`/`AccountingSyncService`; `StockMovement` e `InventoryItem` → `InventoryService`; pendências → reprocessamento | Nenhum |
| Formato gravado | Movimento `reversal`: `saleId` da venda, `deltaCents` = R. Lançamento: `sourceType` `sale.package.refund`, `sourceId` = `saleId`. Estoque: `reversalEventId` `sale.cancelled:<saleId>` ou `sale.returned:<saleId>` | — |

## 6. Tela: o que o operador vê

Arquivos: `SaleActionModals.tsx` (`SaleReasonModal`), `SaleDetailPanel.tsx`, `SalesTable.tsx`, `useSalesData.ts`,
`sales.service.ts`, `public/locales/{pt,en}/finance_view.json`. O botão Devolver continua onde está.

| Desfecho | No modal, antes de confirmar | Aviso depois de confirmar |
|---|---|---|
| Devolvido (produto ou serviço) | "A devolução registra R$ {total} como devolução de venda." Com produto: "Os produtos voltam ao estoque." Venda paga: "O valor fica como crédito do cliente até o reembolso." | "Devolução registrada." |
| Devolvido (pacote, nada usado) | "O pacote não foi usado. O saldo de R$ {R} sai da conta do cliente." Venda paga: a frase do crédito | "Pacote devolvido: R$ {R}." |
| Devolvido em parte | "O cliente já usou R$ {usado} deste pacote. Só R$ {R} serão devolvidos." Venda paga: a frase do crédito | "Pacote devolvido em parte: R$ {R} de R$ {total}." |
| Recusado | O motivo, no lugar do texto: "Este pacote não tem saldo a devolver: foi todo usado ou venceu." (ou o texto das duas recusas da guarda). Botão de confirmar desabilitado | — |
| Ponte falhou (`packageReversal: null` em venda de pacote) | — | "Devolução registrada. O saldo do pacote será ajustado em seguida." |

O cancelamento usa os mesmos textos, trocando "devolução" por "cancelamento". Valores em reais formatados pelo
utilitário de moeda da tela, a partir dos centavos da prévia.

## Critérios de aceite (DoR)

Caminho feliz e regras:

1. **Dado** uma venda `Finalized` de 2 unidades de um produto com estoque contábil de 10 un / R$ 40,00, **quando** o operador a devolve, **então** `4.2` volta a 0, o `InventoryItem` volta a 10 un / 4000 centavos e o 3.2 fica em 5000 — *Verificação:* `integration` (T1).
2. **Dado** a mesma venda, **quando** o operador a cancela, **então** o `InventoryItem` volta a 10 un / 4000 e Σ `StockMovement.valueCentsDelta` é igual ao saldo de `1.1.6` — *Verificação:* `integration` (T2).
3. **Dado** uma venda não paga de pacote de R$ 100,00 sem consumo, **quando** o operador a devolve, **então** `2.1.1.01` = 0, 3.2 = 0, o saldo do cliente = 0 e a guarda 9.2 não bloqueia o vencimento — *Verificação:* `integration` (T3).
4. **Dado** um pacote de R$ 100,00 com consumo de R$ 40,00, **quando** o operador cancela a venda de origem, **então** existe um movimento `reversal` de 6000, um lançamento `sale.package.refund` D `2.1.1.01` / C `1.1.2.01` de 6000, o `sale.package.sold` segue `Posted`, a receita do consumo (`3.1`) segue em 4000 e não há pendência `PACKAGE_ORIGIN_REVERSED` — *Verificação:* `integration` (T4).
5. **Dado** o mesmo pacote, **quando** o operador devolve a venda de origem, **então** vale o critério 4 e o 3.2 fica em 0 — *Verificação:* `integration` (T5).
6. **Dado** uma venda de pacote de R$ 100,00 **paga** em dinheiro e sem consumo, **quando** o operador a devolve, **então** `2.1.1.01` = 0, o `sale.settled` segue `Posted`, o caixa segue em 10000 e `1.1.2.01` fica credor em 10000 — *Verificação:* `integration` (T10).
7. **Dado** duas compras de R$ 100,00 do mesmo pacote e consumo de R$ 40,00, **quando** o operador cancela a compra mais antiga, **então** o movimento `reversal` é de 6000; **quando** cancela a mais nova no lugar dela, **então** é de 10000 — *Verificação:* `unit` (T7).

Negativos e bordas:

8. **Dado** um pacote todo consumido (saldo 0), **quando** o operador cancela ou devolve a venda de origem, **então** a resposta é 400 com `errorCode` `PACKAGE_FULLY_CONSUMED`, o status segue `Finalized` e nenhum movimento ou lançamento é criado — *Verificação:* `integration` (T6).
9. **Dado** uma venda paga com saldo de pacote, ou uma venda paga mista com item de pacote, **quando** o operador a devolve, **então** a resposta é 400 com o `errorCode` do item 18 e nada muda — *Verificação:* `integration` (T14).
10. **Dado** uma devolução em que a ponte falhou depois do movimento `reversal` e antes do lançamento (falha externa), **quando** o reprocessamento roda duas vezes, **então** depois da 1ª passada valem os critérios 1 e 3 e a 2ª não cria movimento nem lançamento — *Verificação:* `integration` (T8a, T8b).
11. **Dado** uma venda sem nenhum item de pacote nem de produto (só serviço), **quando** o operador a devolve, **então** o resultado é o de hoje (3.2 = total) e `packageReversal` é `null` — *Verificação:* `integration` (T16).
12. **Dado** um usuário sem permissão de editar vendas, **quando** chama `cancel`, `return` ou `reversal-preview`, **então** recebe 403 e nada muda; **dado** um `saleId` de outro tenant, **então** recebe 404 — *Verificação:* `integration` (T15).
13. **Dado** uma venda de pacote da unidade A e um saldo do mesmo cliente e pacote na unidade B, **quando** o operador devolve a venda da unidade A, **então** só o saldo e o razão da unidade A mudam — *Verificação:* `integration` (T17).
14. **Dado** uma venda de pacote já `Returned` com o 3.2 antigo lançado, **quando** o reprocessamento roda, **então** o 3.2 é estornado, `2.1.1.01` e o saldo vão a 0 e a 2ª passada não muda nada — *Verificação:* `integration` (T12).
15. **Dado** uma unidade sem a regra `sale.package.refund` no binding ativo, **quando** o operador cancela um pacote usado em parte, **então** o saldo não muda e nasce a pendência `NO_MAPPER_FOR_UNIT` — *Verificação:* `integration` (T18).

Tela:

- [ ] O modal mostra o texto do desfecho da tabela do §6 para devolvido, devolvido em parte e recusado, com os valores da prévia — *Verificação:* `vitest` (V1, V2, V3).
- [ ] Enquanto a prévia carrega, o modal mostra o indicador de carregamento e o botão de confirmar fica desabilitado — *Verificação:* `vitest` (V4).
- [ ] Se a prévia falha, o modal mostra o erro e o botão "Tentar de novo", que refaz a chamada — *Verificação:* `vitest` (V4).
- [ ] Sem permissão (403 na prévia), o modal mostra "Você não tem permissão para devolver esta venda." e não confirma — *Verificação:* `vitest` (V5).
- [ ] Todos os textos novos existem em `pt` e em `en` — *Verificação:* `vitest` (teste de paridade i18n existente).
- [ ] O modal é usável a 375 px de largura sem rolagem horizontal, e abrir, confirmar e fechar funcionam só pelo teclado (Tab, Enter, Esc) — *Verificação:* `runbook-tela` (Playwright, `--device="iPhone 13"` e desktop).

- [ ] **Não funcional:** `POST /api/sales/reversal-preview` responde em p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant, medido em 20 chamadas (o p95 é o 19º valor), conforme `docs/plano/destino/14-requisitos-nao-funcionais-do-estado-completo.md` — *Verificação:* `integration` (T15, bloco de tempo).

## Fora de escopo

- Reembolso em dinheiro, crédito em `2.1.1.02` e a escolha "reembolso ou crédito" (F-VR-9): nó `ESTORNO-PAGAMENTO`, #1735.
- Devolução de consumo pago com saldo de pacote: fork F-E1D-10, PENDENTE (`L-20261222-123805-be45`).
- Venda mista com item de pacote (F22): `L-20261222-123806-27e0`.
- Devolução parcial por item (`L-20261222-123806-6f79`) e produto devolvido avariado (`L-20261222-123806-62c1`).
- Cancelar venda paga (segue recusado, `D-2026-11-04-H2-21-2-VENDA-PAGA-SEM-CANCELAR`) e cancelar rascunho (`L-20261222-123136-7c91`).
- `stockSync.ts` e o estoque físico da DynamicTable (`L-20261217-213454-b00c`), e a trava de itens de venda encerrada (`5933`, `0e91`).
- NFS-e: cancelar, substituir ou emitir nota de devolução. Só as pendências que já existem (F19).
- Apuração de IBS/CBS além do aviso do item 16.

## 7. Vendas que já estão canceladas ou devolvidas

Sem migração. Quem repara é o reprocessamento (`accountingSyncReconcile.job.ts`), a cada passada, e ele é idempotente.

| Situação gravada | O que o reprocessamento faz | Item |
|---|---|---|
| `Cancelled`, produto, sem movimento `REVERSAL` de estoque | devolve o `InventoryItem` | 7 |
| `Returned`, produto, `sale.cogs` ainda `Posted` | devolve o `InventoryItem` e estorna o `sale.cogs`, datado no dia da devolução | 8 |
| `Returned`, só pacote, com o 3.2 antigo | estorna o 3.2; tira o saldo; estorna o `sale.package.sold` ou lança o `sale.package.refund` | 15 |
| `Cancelled`, pacote usado em parte, com pendência `PACKAGE_ORIGIN_REVERSED` | tira R; lança o `sale.package.refund`; fecha a pendência | 14 |
| `Cancelled`, pacote todo usado, com a mesma pendência | fecha a pendência, sem lançamento (o `2.1.1.01` daquela venda já é 0) | 14 |
| Dia da devolução em mês fechado | não lança; fica a pendência `ACCOUNTING_PERIOD_NOT_OPEN`, que o reprocessamento já usa (grau I: não executado) | — |

**Como reverter:** `git revert` do squash de cada PR. O revert não desfaz o que o reparo gravou: movimentos
`reversal`, movimentos de estoque `REVERSAL` e lançamentos. Eles estão certos sem o código novo e ficam. Para
achá-los: `sourceType = 'sale.package.refund'` no razão; `reversalEventId` começando por `sale.cancelled:` ou
`sale.returned:` no estoque. Não há cliente em produção antes de 2027 (grau: assumido, memória do projeto).

## 8. Fork pendente

| ID | Pergunta | Caminhos | Recomendação | Status |
|---|---|---|---|---|
| F-E1D-10 | Devolver uma venda de serviço paga com saldo de pacote: o saldo volta para o pacote do cliente? | **(a)** o saldo volta: estorna o movimento `debit` e o `sale.settled` do consumo, e lança o 3.2; nada fica em `1.1.2.01` · **(b)** segue barrado: o operador resolve fora do sistema | **(a)**. Parte de produto: Odoo 20.0 (`a01869a`), `pos_loyalty`: a tela recusa devolver a linha da carteira (`ticket_screen.js:45`) e oferece devolver o valor **para a carteira** ("eWallet Refund", `control_buttons.js:58`). Não olhei: se o botão vem ligado de fábrica e o backend. A parte contábil (os lançamentos de (a)) é nossa e precisa do sim do dono | **PENDENTE** — `L-20261222-123805-be45`. Não trava os PRs 0 a 4: a guarda segue barrando |

## 9. Pendente de validação externa (não entra no checklist como decidido)

1. **ISS do serviço já prestado e devolvido (São Paulo).** Pergunta em
   [`PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md`](PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md). O que
   foi lido: a base é o preço do serviço, sem dedução, salvo desconto incondicional (Dec. municipal 53.151/2012 art. 17,
   [D06]); a NFS-e pode ser cancelada antes do pagamento do imposto e, depois, nas condições da Secretaria (art. 94,
   [D06]). Não achei norma que diga se devolver o dinheiro de serviço prestado autoriza cancelar. O subrazão fiscal
   segue gravando `DEVOLUCAO` negativa (X14 PR-3), como hoje.
2. **Pacote com `pacoteFatoGerador = 'VENDA'` e devolução em parte.** A nota saiu inteira na venda. O item 12 não
   grava linha no subrazão fiscal nesse caso e a pendência `sale_cancelled_with_live_document` fica aberta. Pergunta 2
   do mesmo pedido.
3. **IBS/CBS.** O item 16 só leva o valor ao aviso que já existe. Documento fiscal do cancelamento (Dec. 12.955 art.
   57 §§ 3º e 6º II) e estorno do débito (LC 214 art. 47 § 8º) seguem com o nó `M5-ibs-cbs`.

## 10. Escolhas tomadas (rotina)

- **E1.** Em `Returned`, o `sale.settled` não é estornado (⚠ ponto 1): vale a decisão mais nova do dono.
- **E2.** "Venda de pacote" = `isAllPackageSale` **ou** existe movimento `credit` da venda. Assim a regra não depende
  só dos itens, que hoje podem ser alterados depois da venda encerrada (lacunas `5933` e `0e91`).
- **E3.** O evento novo segue o molde do `sale.package.expired`: arquétipo e fixtures, sem classe de mapper (F20).
  Grau: inferido; o implementador confirma lendo `PerformanceLiabilityReleaseArchetype.ts`.
- **E4.** A prévia é rota própria, só leitura. Sem ela o operador confirma uma devolução de dinheiro sem ver o valor.
- **E5.** A validade do saldo não é recalculada depois da devolução: fica a mais longa, a favor do cliente.
- **E6.** `PACKAGE_FULLY_CONSUMED` cobre usado e vencido; o texto diz os dois.
- **E7.** A venda mista com pacote segue barrada até o defeito F22 ser tratado.
- **E8.** Venda já cancelada com pacote todo usado: a pendência fecha sem lançamento. O status não é desfeito.
- **E9.** Sem PR de `integration/`: nenhuma peça sozinha quebra a `main`. O PR-0 é inerte; o PR-2 sem o PR-3 deixa a
  guarda barrando como hoje.

## 11. Fases: o que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes |
|---|---|---|---|
| PR-0 | O evento `sale.package.refund` gera D `2.1.1.01` / C `1.1.2.01` e recusa valor inválido | `cd server && npx jest src/features/accountingBinding --selectProjects unit` | Nenhum chamador novo; golden dos bindings existentes não muda |
| PR-1 | Critérios 1, 2 e 10 (produto) | `cd server && npx jest src/__tests__/saleReturn.reversalGaps.integration.test.ts src/__tests__/saleCancellation.reversalGaps.integration.test.ts --selectProjects integration --runInBand` | Subrazão antes do razão; custo original, nunca o médio atual; 3.2 inalterado; `stockSync.ts` intocado |
| PR-2 | Critérios 3 a 7, 10 (pacote), 13 a 15 | o mesmo comando, mais `npx jest src/features/packages --selectProjects unit` | Saldo antes do razão; `sale.settled` nunca estornado em `Returned`; R em centavos inteiros vindo do movimento; `hasMapper` antes de tocar o saldo; nada de serviço Prisma dentro do motor (§2.1) |
| PR-3 | Critérios 8, 9, 11, 12 e o não funcional | `cd server && npx jest src/features/sales --selectProjects integration --runInBand` e `npx jest src/__tests__/openapi-paths.test.ts --selectProjects unit` | A recusa acontece antes da escrita; a prévia não escreve; DTO `.strict()` |
| PR-4 | Critérios de tela | `cd my-app && npx vitest run features/dashboard/category-views/finance/components/sales` e build de produção | Textos em pt e en; nenhum valor calculado na tela (vem da prévia) |

Cada PR é uma sessão nova do implementador e fecha com handoff ao abrir o PR. Revisor independente obrigatório nos
PRs 0 a 3 (dinheiro).

**Testes-guarda** (PR-1 e PR-2 nascem vermelhos, no molde do `saleCancellation.reversalGaps.integration.test.ts`:
SQLite real, preset `beautySalon`, rota real, pré-condição asserida antes da ação): T1 a T18 conforme os critérios e o checklist
acima. T13: `dadosDoMes` devolve o cancelamento parcial com o valor R. T16: `packageReversal` na resposta.

## 12. Corte em PRs: ficha e `write_set`

Todos saem da `main` e voltam para ela. Ordem: PR-0 e PR-1 em paralelo → PR-2 → PR-3 → PR-4.

### PR-0 — `feat(accounting): evento sale.package.refund (contrato)`

| Campo | Valor |
|---|---|
| Branch | `dev/e1-refund-evento` |
| Destino | `main` |
| Sobreposição | conferir PRs abertos em `accountingBinding/domain/fixtures/**` |
| Dependências | nenhuma |
| Tamanho | 8 arquivos, cerca de 250 linhas |
| Aprovação | revisor (dinheiro) |
| Depois de pronto | Nada muda para quem usa: o evento existe e ninguém o chama |
| Se der errado | `git revert` do squash; sem dado gravado |

`write_set`: `server/src/features/accounting/ports/AccountingSyncPort.ts`,
`server/src/features/accountingBinding/domain/archetypes/PerformanceLiabilityRefundArchetype.ts`,
`server/src/features/accountingBinding/domain/archetypes/catalog.ts`,
`server/src/features/accountingBinding/domain/fixtures/{saleBinding,clinicBinding}.ts`,
`server/src/features/accounting/services/TieOutDiagnosticService.ts`, testes ao lado.

### PR-1 — `fix(accounting): devolução e cancelamento devolvem estoque e custo`

| Campo | Valor |
|---|---|
| Branch | `dev/e1-estoque-custo` |
| Destino | `main` |
| Sobreposição | conferir PRs abertos em `SaleReversalBridge.ts` e `accountingSyncReconcile.job.ts` |
| Dependências | nenhuma |
| Tamanho | 6 arquivos, cerca de 450 linhas |
| Aprovação | revisor (dinheiro) |
| Depois de pronto | Produto devolvido ou cancelado volta ao estoque contábil pelo custo original; a 1ª passada do reprocessamento repara as vendas antigas |
| Se der errado | `git revert` do squash; movimentos `REVERSAL` e estornos de `sale.cogs` já gravados ficam (§7) |

`write_set`: `server/src/features/accounting/services/bridges/SaleReversalBridge.ts`,
`server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/__tests__/saleReturn.reversalGaps.integration.test.ts`
(novo), `server/src/__tests__/saleCancellation.reversalGaps.integration.test.ts`,
`server/src/features/accounting/services/bridges/__tests__/SaleReversalBridge.test.ts`, testes do job.

### PR-2 — `fix(accounting): devolução de pacote devolve só o saldo não usado`

| Campo | Valor |
|---|---|
| Branch | `dev/e1-pacote-saldo` |
| Destino | `main` |
| Sobreposição | os mesmos dois arquivos do PR-1: só abre depois dele mergeado |
| Dependências | espera o PR-0 e o PR-1 |
| Tamanho | 12 arquivos, cerca de 750 linhas |
| Aprovação | revisor (dinheiro) |
| Depois de pronto | Venda **não paga** de pacote devolve certo; a paga segue barrada pela guarda até o PR-3. O reprocessamento repara as antigas e fecha as pendências `PACKAGE_ORIGIN_REVERSED` |
| Se der errado | `git revert` do squash; movimentos `reversal` e lançamentos já gravados ficam (§7) |

`write_set`: `server/src/features/packages/services/PackageBalanceService.ts` e interface,
`server/src/features/accounting/services/bridges/SaleReversalBridge.ts`,
`server/src/jobs/accountingSyncReconcile.job.ts`,
`server/src/features/accounting/repositories/{IbsCbsPacoteRepository,IIbsCbsPacoteRepository}.ts`,
`server/src/features/accounting/models/ibsCbsAntecipacao.ts`, os testes do PR-1 e os de `packages/`.

### PR-3 — `feat(sales): recusa de pacote todo usado, guarda e prévia da devolução`

| Campo | Valor |
|---|---|
| Branch | `dev/e1-recusa-previa` |
| Destino | `main` |
| Sobreposição | `SalesCancellationService.ts` é o mesmo arquivo da lacuna `7c91` (cancelar rascunho): não abrir os dois ao mesmo tempo |
| Dependências | espera o PR-2 |
| Tamanho | 12 arquivos, cerca de 550 linhas |
| Aprovação | revisor (dinheiro e acesso) |
| Depois de pronto | Venda paga de pacote pode ser devolvida; pacote todo usado é recusado com aviso; a API mostra o valor antes |
| Se der errado | `git revert` do squash; a guarda volta a barrar a venda paga de pacote |

`write_set`: `server/src/features/sales/services/SalesCancellationService.ts`,
`server/src/features/sales/dtos/SalesCancellationDto.ts`,
`server/src/features/accounting/services/bridges/SaleReturnGuard.ts`, `server/src/controllers/salesController.ts`,
`server/src/routes/sales.ts`, `server/src/routes/docs/sales.paths.ts`, testes ao lado.
`registros`: `server/public/openapi.json`, `server/src/__tests__/openapi-paths.test.ts`,
`server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts` (o snapshot das vendas fica em
`server/src/features/sales/dtos/__tests__/__dto-shapes__.json`),
`my-app/types/contracts/sales/SalesCancellationDto.gen.ts`.

### PR-4 — `feat(front): modal de devolução mostra o que será devolvido`

| Campo | Valor |
|---|---|
| Branch | `dev/e1-tela-devolucao` |
| Destino | `main` |
| Sobreposição | conferir PRs abertos em `components/sales/**` |
| Dependências | espera o PR-3 |
| Tamanho | 9 arquivos, cerca de 450 linhas |
| Aprovação | revisor (tela de dinheiro) |
| Depois de pronto | O operador vê devolvido, devolvido em parte ou recusado antes de confirmar |
| Se der errado | `git revert` do squash; o modal volta ao texto único |

`write_set`: `my-app/features/dashboard/category-views/finance/components/sales/{SaleActionModals,SaleDetailPanel,SalesTable}.tsx`,
`my-app/features/dashboard/category-views/finance/hooks/sales/useSalesData.ts`, `my-app/lib/services/sales.service.ts`,
`my-app/public/locales/{pt,en}/finance_view.json`, testes ao lado.

## 13. Dependências de merge e ordem com as lacunas vizinhas

- PR-1 · antes · do PR-2: os dois editam `SaleReversalBridge.ts` e o job; invertendo, conflito no mesmo trecho.
- PR-0 · antes · do PR-2: sem o evento, o item 11 não compila.
- PR-2 · antes · do PR-3: sem `residualOfSale`, a recusa e a prévia não existem; e abrir a guarda antes do PR-2 deixaria o cliente com o pacote e com o crédito.
- PR-3 · antes · do PR-4: a tela chama a rota de prévia.

| Lacuna | O que é | Ordem com este BRIEF |
|---|---|---|
| `L-20261217-213454-b00c` | reserva baixada duas vezes em `stockSync.ts:240` | Independente: estoque físico, arquivo que este BRIEF não toca. Qualquer ordem |
| `L-20261217-213453-5933` e `…-0e91` | item de venda encerrada pode ser alterado ou movido | De preferência **antes do PR-2**. Não bloqueia: a escolha E2 e o `reverseStockForSale` (que lê os movimentos, não os itens) não dependem dos itens |
| `L-20261222-123138-a5c1` | duas transições ao mesmo tempo aplicam o efeito em dobro | Independente. Os passos novos são idempotentes; a conferência do item 17 não é a trava final (§5, concorrência). Corrigir a `a5c1` não muda este BRIEF |
| `L-20261222-123136-7c91` | rascunho não cancela | **Não ao mesmo tempo que o PR-3** (mesma função `transition`). Qualquer ordem; a conferência do item 17 olha "tem crédito de pacote", então rascunho passa direto |
| `L-20261124-060703-d838` e `L-20261212-140633-176b` | o 3.2 do pacote devolvido; os forks F-E1D-3/4/5 com o dono | Fechadas por este BRIEF: a `176b` pela ratificação; a `d838` pelo PR-2 (item 12) |

## 14. Insumos ausentes e não verificado

- Nenhum efeito marcado **I** no §2 foi executado. T2 prova ou refuta o tie-out quebrado (F9).
- Odoo e ERPNext para o F-E1D-2: grau **assumido** (não lidos). O fork já está ratificado.
- Instruções normativas da Secretaria da Fazenda de São Paulo sobre cancelamento de NFS-e: não lidas (§9 item 1).
- Se a tela ou o plugin deixam criar venda mista com pacote (F22): não conferido.

## 15. Riscos e vieses

- **Viés de reuso:** quase todo fork ficou na opção que reaproveita o #849. Contra isso, o F-E1D-4 e o F-E1D-5
  **mudam** o que o #849 fazia (pendência para o consumido; "saldo ≥ crédito"), e o dono confirmou em 22/12.
- **Caso adversarial tentado:** "aplicar o F-E1D-1 (a) ao pé da letra e estornar o `sale.settled` na devolução paga".
  Deu caixa zerado sem o dinheiro ter saído (⚠ ponto 1); por isso a escolha E1.
- **Checagem que teria falhado:** o §B1 de 22/10 dizia que o reembolso parcial só precisava de mapper e binding. A
  releitura achou dois consumidores a mais do evento novo: o mapa do `TieOutDiagnosticService` e a antecipação de
  IBS/CBS (F21). Entraram nos itens 3 e 16.

## B8. Decisões de 17/12/2026 sobre a venda paga (registro)

O código cita este trecho como "BRIEF E1 §B8" (`SaleReturnGuard.ts:4`). O texto é o de 17/12, sem mudança de regra.

**Devolução de venda paga liberada (dono, chat, 17/12/2026: "Permitir devolver (Recomendado)"; lacuna
L-20261217-201606-cfda).** Venda `Finalized` + `Paid` pode ir a `Returned` (`SalesPlugin.beforeUpdate`); o
`SaleReturnedMapper` lança D 3.2 / C 1.1.2 e o 1.1.2.01 fica credor pelo valor da venda, como crédito do cliente,
até o reembolso (D2-Q5, D2-Q5a). Cancelar venda paga segue recusado (D-2026-11-04-H2-21-2-VENDA-PAGA-SEM-CANCELAR).
O painel da venda paga volta a mostrar Devolver. Ficavam fora: o reembolso em si (hoje, nó `ESTORNO-PAGAMENTO`) e a devolução de pacote
(F-E1D-3/4/5, ratificados em 22/12; §3). Prova: `server/src/features/sales/services/__tests__/vendaPagaDevolucao.integration.test.ts`.
Seguem barradas com mensagem clara (`accounting/services/bridges/SaleReturnGuard`, laudo r1 do #1680): venda paga com
pacote vendido e consumo pago com saldo de pacote (o saldo não volta).

**Devolução antes do recebimento (dono, chat, 17/12/2026: "Anular o recebimento (Recomendado)"; achado A2 do laudo
r1 do #1680).** No Simples pelo caixa, a venda paga no cartão (D+N) e devolvida antes do crédito da adquirente tem o
recebimento anulado: o `ReceitaFiscalRecebimento` vai de `ACTIVE` a `ANNULLED`, com `diaEstorno` = dia da devolução.
O dinheiro não entrou, então não vira receita de caixa nem DAS em mês nenhum (sem dedução no mês da devolução e sem
recebido no mês do crédito). O recebimento já liquidado (dia do recebimento ≤ dia da devolução) segue o item 14 do
BRIEF do caixa: deduz no mês da devolução. Feito pela ponte da devolução (commit 2, não fatal) e refeito pelo reconcile;
a linha anulada fica gravada, então o reconcile não a regrava. Base de leitura: Res. CGSN 140 art. 16 § 1º (receita
recebida), art. 17 p.ú. e art. 18 § 1º. **Ressalva:** confirmar com o contador antes de usar em apuração real.
Prova: o mesmo teste de integração, bloco "A2".

## 16. Frase de `executa`

Para o dono copiar, quando quiser liberar o código:

> Executa o BE-INCR-E1-DEVOLUCAO-PACOTE: os PRs 0 a 4 do §12, na ordem do §13, com os forks F-E1D-1 a 9 como
> ratificados. O F-E1D-10 fica de fora até eu responder.

Sem essa frase (ou outra do dono com o mesmo alcance), nenhuma sessão de feature, instrumentação ou correção abre.

## Fontes

- Dossiê [`pesquisas-legais/e1-devolucao-pacote/relatorio.md`](../../pesquisas-legais/e1-devolucao-pacote/relatorio.md): [D01] LC 116/2003; [D04] LC 214/2025 compilada; [D05] Dec. 12.955/2026; [D06] Dec. municipal de São Paulo 53.151/2012 (portal da Prefeitura, baixado em 22/12/2026).
- PR #849 (`8daf6632`); PR #1680 e #1692 (devolução de venda paga).
- Odoo 20.0 `a01869aaa7a28d94880ef16e344a08c03d3bfdbc`, `addons/pos_loyalty/static/src/app/screens/` (só para o F-E1D-10).
