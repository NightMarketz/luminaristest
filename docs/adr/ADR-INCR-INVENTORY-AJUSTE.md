# ADR-INCR-INVENTORY-AJUSTE — Estoque com valor fora da compra (estoque inicial, contagem, perda e consumo)

- **Data:** 2026-12-22
- **Status:** **Proposed.** Nenhuma decisão abaixo está ratificada. Os forks estão no
  [BRIEF](../accounting/BE-INCR-ESTOQUE-COM-VALOR-brief.md) §6, todos `PENDENTE`.
- **Emenda ou ADR novo:** ADR novo. O [ADR-INCR-INVENTORY](ADR-INCR-INVENTORY-stock-subledger.md) adiou este assunto
  "cada um ADR próprio" (linhas 225 e 230-231) e fechou três pontos que este texto reabre: sem superfície pública
  (F-INV2, linha 210), baixa só pela venda (F-INV7, linha 215) e subrazão que nunca lança no razão por conta própria
  (D2, linhas 141-142). Mudar três decisões ratificadas não cabe em emenda.
- **Autorização para escrever:** dono, chat, 22/12/2026 (questionário): "Plano agora, código depois (Recomendado)" e,
  na onda 1, "Buscar defeitos e features importantes nos módulos de produto e vendas" (2º questionário, #1736).
  Não autoriza código.
- **Lei lida:** dossiê [`pesquisas-legais/estoque-inicial-perda-consumo`](../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md).

## 1. Contexto

Só a compra pelo Contas a Pagar dá valor ao estoque. `receiveStock` tem três chamadores, todos em
`PayableService.ts` (:504 e, pela lacuna `L-20261222-123505-404d`, :703 e :1426) — `verificado` o :504, `inferido` os
outros dois. A movimentação manual sobe só o físico (`StockMovementsApplyPlugin.ts:87-99`, `verificado`). Na venda, o
produto sem item valorado derruba o custo da venda inteira (`InventoryService.ts:233-239`, `verificado`), e o erro só
vai ao log (`SaleSalesAccountingBridge.ts:188-201`, `verificado`). O reconcile repete a pendência `FAILED` sem saída
(`accountingSyncReconcile.job.ts:1199-1218`, `verificado`).

O ADR de julho previa o "seed manual" para carga inicial (linha 147) e nunca lhe deu porta. Ele também não diz como o
seed chega ao razão: `receiveStock` não lança nada (`InventoryService.ts:67-68`, `verificado`). Um seed sem lançamento
quebraria o tie-out `Σ InventoryItem.totalValueCents == saldo(1.1.3.01)`.

A conta de controle hoje é `1.1.3.01 Mercadorias para Revenda` (`ChartOfAccountsFixture.ts:47` e `:256`,
`verificado`). `1.1.6` é o código de antes da renomeação L8 (`ChartOfAccountsFixture.ts:145`).

## 2. Decisão proposta

### D1 — Um documento de ajuste, Prisma first-class
`StockAdjustment` (cabeçalho) e `StockAdjustmentLine` (uma linha por produto). Tipos: `OPENING` (estoque inicial),
`VALUATION` (dar valor ao físico que já existe), `COUNT` (contagem), `LOSS` (perda e quebra), `CONSUMPTION` (uso
interno). Estados: `DRAFT` → `APPLIED` → `REVERSED`. Aplicado não se edita: corrige-se com estorno.
Por que Prisma: é fato que a lei desenha igual para todos (levantamento e avaliação do estoque, RIR/2018 arts. 276 e
304) e pede atomicidade entre item, movimento e lançamento. Contrato §2.1.

### D2 — O serviço de ajuste é o único que junta subrazão, razão e físico
`StockAdjustmentService` (em `features/accounting/services/`) chama, nesta ordem fixa por sinal:
- **Entrada com custo informado** (`OPENING`, `VALUATION`, sobra de `COUNT`): razão primeiro (`postEntry`, tx própria),
  depois subrazão. É a ordem do Contas a Pagar (`PayableService.ts:487-504`).
- **Saída ao custo médio** (`LOSS`, `CONSUMPTION`, falta de `COUNT`): subrazão primeiro, porque o valor nasce do custo
  médio lido na transação; depois razão. É a ordem do CMV (`SaleSalesAccountingBridge.ts:169-187`).
- **Físico por último**, pelas portas `StockRowPort`/`StockRowWriterPort` que o `PhysicalStockSync` já usa
  (`PhysicalStockSync.ts:16-19`). `VALUATION` não toca o físico.

As três gravações são commits separados (o `postEntry` abre transação raiz; `InventoryService.ts:70-73`). A
convergência é a de sempre: idempotência por leitura antes da escrita, chave `adjustmentId`, e uma passada nova do
reconcile que refaz a perna que faltou.

### D3 — O motor não muda
Nenhum serviço Prisma entra em `DynamicTableService`, `RuleContext` ou plugin. O plugin de movimentação ganha só
validação de linha própria: linha com `detailKey` de prefixo `ACCOUNTING_ADJUST:` não se edita nem se apaga pela API
(mesmo desenho do prefixo `ACCOUNTING_PAYABLE:`, `StockMovementsApplyPlugin.ts:47-48`).

### D4 — Movimento do subrazão
`OPENING` e `VALUATION` gravam `INBOUND`. `COUNT`, `LOSS` e `CONSUMPTION` gravam `ADJUSTMENT`, que existe e não tem
uso (`Inventory.model.ts:13-16`). Estorno grava `REVERSAL` ao valor original da linha (D8 do ADR de julho).
`sourceType = 'inventory.adjustment'`, `sourceId = adjustmentId`.

### D5 — Duplo-ENTRADA e duplo-decremento (riscos nomeados em julho, linhas 232-239)
- Entrada: `OPENING` só passa para produto sem nenhum movimento no subrazão naquela unidade. Produto que já teve
  compra usa `COUNT`. `VALUATION` valora só a diferença `físico − subrazão`, nunca mais que ela.
- Saída: `LOSS` e `CONSUMPTION` nunca levam `saleId`; a venda continua com a ponte de CMV como única origem.

### D6 — Venda com produto sem valor
Ver fork F-EV-4 do BRIEF. A proposta mantém um lançamento de CMV por venda e torna a pendência legível
(`STOCK_NOT_VALUED`, com os produtos) e resolvível pela tela de `VALUATION`.

## 3. O que este ADR não decide
Conta de contrapartida de cada caso (F-EV-1 a F-EV-3: lei e contador). Aprovação por segunda pessoa (F-EV-5).
Onde barrar a movimentação manual de mercadoria de revenda (F-EV-6). Transferência entre unidades, fração de
quantidade, FIFO e lote: fora.

## 4. Consequências
- Uma migration aditiva (duas tabelas). Reverter o código deixa as tabelas órfãs e os lançamentos feitos.
- O plano de contas canônico pode ganhar folhas (F-EV-2, F-EV-3). Folha nova pede mapeamento de DRE e referencial.
- O tie-out físico × subrazão × razão passa a ter como fechar para quem não comprou pelo Contas a Pagar.
