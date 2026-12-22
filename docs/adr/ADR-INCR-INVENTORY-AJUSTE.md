# ADR-INCR-INVENTORY-AJUSTE — Estoque com valor fora da compra (estoque inicial, contagem, perda e consumo)

- **Data:** 2026-12-22
- **Status:** **Proposed.** Nenhuma decisão abaixo está ratificada. Os forks do dono estão no
  [BRIEF](../accounting/BE-INCR-ESTOQUE-COM-VALOR-brief.md) §6, todos `PENDENTE`. Sem nó no plano até a ratificação
  (`docs/plano/README.md:82`).
- **Emenda ou ADR novo:** ADR novo. O [ADR-INCR-INVENTORY](ADR-INCR-INVENTORY-stock-subledger.md) adiou este assunto
  "cada um ADR próprio" (linhas 225 e 230-231) e fechou dois pontos que este texto reabre: sem superfície pública
  (F-INV2, linha 210) e baixa só pela venda (F-INV7, linha 215). Também cria um segundo fato gerador de lançamento
  para o subrazão, além do CMV (D2, linhas 133-142). Mudar decisões ratificadas não cabe em emenda.
- **Autorização para escrever:** dono, chat, 22/12/2026 (questionário): "Plano agora, código depois (Recomendado)" e,
  na onda 1, "Buscar defeitos e features importantes nos módulos de produto e vendas" (2º questionário, #1736).
  Não autoriza código.
- **Lei lida:** dossiê [`pesquisas-legais/estoque-inicial-perda-consumo`](../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md).

## 1. Contexto

Só a compra pelo Contas a Pagar dá valor ao estoque. `receiveStock` tem três chamadores, todos em
`PayableService.ts` (:504 e, pela lacuna `L-20261222-123505-404d`, :703 e :1426) — `verificado` o :504, `inferido` os
outros dois. A movimentação manual sobe só o físico (`StockMovementsApplyPlugin.ts:87-99`, `verificado`). Na venda, o
físico desce na hora (`stockSync.ts:236-238`, `verificado`), o produto sem item valorado derruba o custo da venda
inteira (`InventoryService.ts:233-239`, `verificado`) e o erro só vai ao log (`SaleSalesAccountingBridge.ts:188-201`,
`verificado`). O reconcile repete a pendência `FAILED` sem saída (`accountingSyncReconcile.job.ts:1199-1218`, `verificado`).

O ADR de julho previa o "seed manual" para carga inicial (linha 147) e nunca lhe deu porta. Ele também não diz como o
seed chega ao razão: `receiveStock` não lança nada (`InventoryService.ts:67-68`, `verificado`).

A conta de controle hoje é `1.1.3.01 Mercadorias para Revenda` (`ChartOfAccountsFixture.ts:47` e `:256`,
`verificado`). `1.1.6` é o código de antes da renomeação L8 (`ChartOfAccountsFixture.ts:145`).

## 2. Decisão proposta

### D1 — Um documento de ajuste, Prisma first-class
`StockAdjustment` (cabeçalho) e `StockAdjustmentLine` (uma linha por produto). Tipos: `OPENING` (estoque inicial),
`VALUATION` (dar valor ao físico que já existe), `COUNT` (contagem), `LOSS` (perda, quebra e furto), `CONSUMPTION`
(uso interno). Aplicado não se edita: corrige-se com estorno.
Por que Prisma: é fato que a lei desenha igual para todos (levantamento e avaliação do estoque, RIR/2018 arts. 276 e
304) e pede atomicidade entre item, movimento e lançamento. Contrato §2.1.

### D2 — Intenção persistida antes dos efeitos
Estados: `DRAFT` → `APPLYING` → `APPLIED` → `REVERSING` → `REVERSED`. O serviço `StockAdjustmentService`:
1. **Checa antes de tudo:** período aberto; linha de estoque do produto na unidade; em saída, saldo do subrazão e
   `físico − quantidade ≥ reservado` (a conta do plugin, `StockMovementsApplyPlugin.ts:156-160`). Falhou: recusa sem
   gravar nada.
2. **Grava a intenção** (`APPLYING` ou `REVERSING`) com data, motivo e ator.
3. **Executa os passos, todos idempotentes pela chave `adjustmentId`, na ordem fixa subrazão → razão → físico.** O
   físico vai pelas portas `StockRowPort`/`StockRowWriterPort` que o `PhysicalStockSync` já usa
   (`PhysicalStockSync.ts:16-19`). `VALUATION` não toca o físico.
4. **Fecha** em `APPLIED` ou `REVERSED`.

É o molde de `CANCELLING`/`driveCancelling` (`PayableService.ts:1070-1090`). As gravações são commits separados (o
`postEntry` abre transação raiz; `InventoryService.ts:70-73`); o reconcile retoma todo ajuste em `APPLYING` ou
`REVERSING`.

**Se algo muda entre a checagem e o passo** (o período fecha, uma venda reserva o produto): o passo recusa, o ajuste
fica na intenção com o motivo, os passos anteriores ficam feitos e a diferença aparece no tie-out. O operador tenta
de novo quando a causa sumir, ou desiste: `APPLYING` bloqueado vira `REVERSING`, que desfaz o que foi feito. Um
`REVERSING` só anda para a frente.

### D3 — O motor não recebe serviço Prisma
Nenhum serviço Prisma entra em `DynamicTableService`, `RuleContext` ou plugin. O plugin de movimentação ganha só
validação com dado da própria tabela dinâmica: linha com `detailKey` de prefixo `ACCOUNTING_ADJUST:` exige `isSystem`
(mesmo desenho do `ACCOUNTING_PAYABLE:`, `StockMovementsApplyPlugin.ts:47-48`); e, se o fork F-EV-6 mandar, recusa
movimentação manual de produto com `usageType` `Sale` ou `Both` (`SelectPresets.ts:69-76`).

### D4 — Movimento do subrazão
`OPENING` e `VALUATION` gravam `INBOUND`. `COUNT`, `LOSS` e `CONSUMPTION` gravam `ADJUSTMENT`, que existe e não tem
uso (`Inventory.model.ts:13-16`). Estorno grava `REVERSAL` ao valor original da linha (D8 do ADR de julho), e só
passa se quantidade **e valor** do item cobrem a linha (lacuna `L-20261222-130603-d3b8`).
`sourceType = 'inventory.adjustment'`, `sourceId = adjustmentId`.

### D5 — Duplo-ENTRADA e duplo-decremento (riscos nomeados em julho, linhas 232-239)
- Entrada: `OPENING` só passa para produto com físico zero, sem movimento no subrazão e sem venda com CMV pendente.
  Quem já tem físico usa `VALUATION`, que valora no máximo `físico + vendido com CMV pendente − subrazão`.
- Saída: `LOSS` e `CONSUMPTION` nunca levam `saleId`; a venda continua com a ponte de CMV como única origem.

### D6 — Venda com produto sem valor
Fica o D2 de julho: um lançamento de CMV por venda. A pendência passa a nomear o produto (`STOCK_NOT_VALUED`) e se
resolve pela `VALUATION`.

## 3. O que este ADR não decide
Conta de contrapartida de cada caso (F-EV-1 a F-EV-3: lei e contador). Aprovação por segunda pessoa (F-EV-5).
Onde barrar a movimentação manual de produto de venda (F-EV-6). Transferência entre unidades, fração de quantidade,
FIFO e lote: fora.

## 4. Consequências
- Uma migration aditiva (duas tabelas). Reverter o código deixa as tabelas órfãs e os lançamentos feitos.
- O plano de contas canônico pode ganhar a folha `4.10 Perdas de Estoque` (F-EV-3). `4.8` está reservada para perda
  de crédito de cliente (`PRE-ADR-VENDA-RECEBIVEL`, #1735): as duas não dividem código.
- O tie-out físico × subrazão × razão passa a ter como fechar para quem não comprou pelo Contas a Pagar.
