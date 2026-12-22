# BE-INCR-ESTOQUE-COM-VALOR — estoque inicial, contagem, perda e consumo com valor (BRIEF)

> **Verdade:** hoje só a compra pelo Contas a Pagar dá valor ao estoque; quem carrega a prateleira por "Ajuste" vende sem custo e não tem como consertar.
> **Risco:** três contrapartidas contábeis (estoque inicial sem balanço, sobra e perda) não têm norma no acervo. Estão como fork `PENDENTE` com pergunta ao contador. Sem resposta, só o PR-1 e parte do PR-2 podem sair.

> Sessão `sessao-planejamento`, 22/12/2026. Servidor e tela no mesmo BRIEF (regra da rodada
> [[D-2026-12-22-LIDER-DE-MERCADO]]). Nó: [BE-INCR-ESTOQUE-COM-VALOR](../plano/nos/BE-INCR-ESTOQUE-COM-VALOR.md).
> Não traz código nem `executa`. Nenhum fork se auto-ratifica.

## Resumo para o dono

1. Passa a existir um jeito de dizer "tenho 10 unidades e cada uma custou R$ 12": estoque inicial com custo.
2. Quem já carregou por "Ajuste" ganha uma lista "estoque sem valor" e informa o custo ali. As vendas paradas sem custo se resolvem sozinhas na passada seguinte.
3. Contagem, perda, quebra e uso interno passam a lançar na contabilidade. A conta do estoque fecha com a prateleira.
4. A tela de estoque mostra custo médio, valor total e margem.
5. Transferência entre unidades **não entra**: vira fatia seguinte (motivo no §9).
6. Você decide 6 pontos (§6). Três deles dependem do contador.

## 0. Contexto fixo

- **Item a planejar:** lacunas `L-20261222-123505-404d` (defeito, G1) e `L-20261222-123506-31a3` (função, G1), achadas
  na busca de 22/12 no módulo de produto.
- **Autorização:** dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)"; onda 1 (2º
  questionário, #1736): "Buscar defeitos e features importantes nos módulos de produto e vendas" e "Importação por
  planilha" (que precisa deste estoque com custo). **Cobre exatamente o item?** Cobre o BRIEF e o ADR `Proposed`.
  Não cobre código: cada PR pede `executa`. A autorização não nomeia "estoque com valor"; ela vem da busca que o dono
  pediu e do "plano agora". Se o dono entender que isso é frente nova, este BRIEF espera a palavra dele.
- **Insumos lidos:**
  - `docs/adr/ADR-INCR-INVENTORY-stock-subledger.md` linhas 140-239 (D3 "seed manual", F-INV2, F-INV7, riscos de duplo).
  - `server/src/features/accounting/services/InventoryService.ts:92-284` (`listInventory`, `receiveStock`, `recordSaleCogs`).
  - `server/src/features/accounting/models/Inventory.model.ts:1-63`.
  - `server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts:30-139`.
  - `server/src/features/accounting/services/PhysicalStockSync.ts:1-25`.
  - `server/src/features/accounting/services/bridges/SaleSalesAccountingBridge.ts:165-205`.
  - `server/src/jobs/accountingSyncReconcile.job.ts:1196-1218`.
  - `server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts:20-145`.
  - Dossiê legal [`estoque-inicial-perda-consumo`](../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md).
  - Odoo `odoo/odoo@a01869a` (ramo 20.0), `addons/stock/models/stock_quant.py`.
- **Nós vizinhos:**
  - `BE-INCR-INSUMO-INVENTARIO-PERIODICO`: insumo de serviço é inventário periódico, com rota própria
    (`routes/accounting.ts:507-508`). Este BRIEF trata **mercadoria de revenda**. Não muda a contagem de insumo.
  - `BE-INCR-INVENTORY-TIEOUT` (LAC-E): diagnóstico físico × contábil (`TieOutDiagnosticService.ts:128`). A lista
    "estoque sem valor" (item 6) lê a mesma diferença. `inferido`: não abri o cálculo do diagnóstico.
  - Devolução E1 (`BE-INCR-E1-DEVOLUCAO-PACOTE`, PR em escrita): usa `reverseStockForSale`. Não muda.
  - Lacunas do lote da onda 1: `a5c1` (duas finalizações baixam em dobro), `8d5b` (saldo físico fora da transação),
    `d3aa` (editar ou apagar movimento corrompe o saldo), `0ade` (unidade nova só cria 50 linhas de estoque) e `448f`
    (venda confere o saldo de outra unidade). Relação de cada uma no §8.

## 1. O que o código faz hoje

| Fato | Onde | Grau |
|---|---|---|
| A movimentação manual só soma em `productUnits.stock`. Não chama serviço contábil | `StockMovementsApplyPlugin.ts:87-99` | verificado |
| Entrada manual com motivo "Compra" é recusada; "Ajuste" passa | `StockMovementsApplyPlugin.ts:52-54` | verificado |
| `receiveStock` grava só o subrazão; nunca lança no razão | `InventoryService.ts:67-68`, `:141-205` | verificado |
| `receiveStock` e `listInventory` não têm rota | `routes/accounting.ts` (busca por `inventory`: só a linha 507) | verificado |
| Produto sem item valorado lança erro dentro da transação única da venda | `InventoryService.ts:233-239` | verificado |
| O erro do CMV vai só ao log; a receita já foi lançada | `SaleSalesAccountingBridge.ts:188-201` | verificado |
| O reconcile grava pendência `FAILED` a cada passada | `accountingSyncReconcile.job.ts:1199-1218` | verificado |
| A conta de controle é `1.1.3.01` (era `1.1.6` antes da L8) | `ChartOfAccountsFixture.ts:47`, `:145`, `:256` | verificado |
| Não há conta de perda de estoque nem de sobra de inventário no plano canônico | `ChartOfAccountsFixture.ts:27-131` | verificado |
| Quantidade do subrazão é inteira | `InventoryService.ts:257`, `:612` | verificado |
| Toda política contábil aceita qualquer usuário autenticado do escopo | `AccountingPolicy.ts:14-115` | verificado |
| A tela de movimentação oferece "Ajuste Manual" e "Uso Interno" e manda o custo como campo solto | `MovementModal.tsx:24`, `:141-146`, `:212-216` | verificado |

## 2. Checklist de comportamentos

Cada item vira um commit com o id no título (`EV-1`…).

**Subrazão**

- **EV-1** — `InventoryService.applyAdjustment(scope, { productRef, qtyDelta, valueCents?, sourceId, occurredAt })`.
  Entrada (`qtyDelta > 0`): exige `valueCents`; soma quantidade e valor. Saída (`qtyDelta < 0`): calcula o valor pelo
  custo médio na transação, com o mesmo `divHalfUp` do CMV (`InventoryService.ts:258`), e baixa pelo CAS
  (`decrementForCogs` ou irmão). Grava movimento `ADJUSTMENT`. Idempotente por leitura antes da escrita.
- **EV-2** — `listInventory` devolve, por item, `qtyOnHand`, `totalValueCents` e `averageCostCents` (derivado, nunca
  gravado). Rota `GET /accounting/:unitId/inventory` com paginação.
- **EV-3** — Venda com produto sem valor: a pendência do reconcile passa a ter `reasonCode: 'STOCK_NOT_VALUED'` e a
  lista dos `productRef` sem valor. A passada do CMV passa a usar `classifyBlockedSyncError`, como as outras sete (`accountingSyncReconcile.job.ts:1199-1202`): período fechado deixa de sair como `FAILED`. Depende do fork F-EV-4.

**Documento de ajuste**

- **EV-4** — Modelos `StockAdjustment` e `StockAdjustmentLine`, migration aditiva, repositório com `tx` propagado.
- **EV-5** — **Estoque inicial** (`OPENING`): `POST /accounting/:unitId/inventory/adjustments` com `kind: 'OPENING'`,
  data de corte e linhas `{ productRef, qty, unitCostCents }`. Recusa produto que já tem movimento no subrazão
  daquela unidade. Lança no razão conforme F-EV-1, grava `INBOUND` e cria a entrada no físico.
- **EV-6** — **Dar valor ao que já está na prateleira** (`VALUATION`): `GET /accounting/:unitId/inventory/unvalued`
  lista os produtos de revenda com `físico − subrazão > 0`. O ajuste `VALUATION` valora só essa diferença, ao custo
  informado, e **não mexe no físico**. É o caminho do cliente que carregou por "Ajuste".
- **EV-7** — **Contagem** (`COUNT`): o operador informa a quantidade contada. O servidor guarda a quantidade do
  sistema lida na hora (`systemQtyAtCount`). A diferença nasce ao aplicar. Se o saldo mudou entre contar e aplicar,
  responde 409 com as linhas desatualizadas (regra do Odoo: `stock_quant.py:230-235` e `:473-489`). Falta sai ao custo
  médio. Sobra entra ao custo médio corrente; com saldo zero, exige custo informado. Contas: F-EV-2.
- **EV-8** — **Perda e quebra** (`LOSS`): saída ao custo médio, com motivo obrigatório (`quebra`, `vencimento`,
  `furto`, `outro`) e campo "tem laudo?" (RIR/2018 art. 303, II). Contas: F-EV-3.
- **EV-9** — **Uso interno** (`CONSUMPTION`): saída ao custo médio. Destino escolhido na tela: "usado em serviço"
  debita `4.7 Custo dos Serviços Prestados`; "uso da casa" debita `4.1 Despesas Operacionais`. As duas contas existem
  (`ChartOfAccountsFixture.ts:107`, `:131`). A `4.7` como custo do insumo do serviço é decisão do dono de 21/11
  (`ChartOfAccountsFixture.ts:128-130`).
- **EV-10** — **Estorno** (`POST …/adjustments/:id/reverse`): gera `REVERSAL` pelo valor original de cada linha e
  `reverseEntry` do lançamento. Estorno de entrada exige saldo: se a mercadoria já saiu, responde 409 com os produtos.
- **EV-11** — Passada nova no reconcile: ajuste `APPLIED` com perna faltando (razão, subrazão ou físico) é refeito
  pela chave `adjustmentId`. Erro de período fechado usa `classifyBlockedSyncError`, não `FAILED` cego.
- **EV-12** — Guarda no plugin: linha de `stockMovements` com `detailKey` de prefixo `ACCOUNTING_ADJUST:` só nasce,
  muda ou some com `isSystem`. Mesmo desenho do `ACCOUNTING_PAYABLE:` (`StockMovementsApplyPlugin.ts:45-48`).
- **EV-13** — Eventos de auditoria novos na allowlist do `auditCanonical.ts`, no mesmo commit do serviço:
  `inventory.adjustment_applied`, `inventory.adjustment_reversed`. Sem nome de produto nem texto livre no payload.
- **EV-14** — OpenAPI (`docs.paths.ts`) e snapshot de shape dos DTOs.

**Tela** (`my-app/features/dashboard/category-views/inventory/`)

- **EV-15** — Aba de estoque: colunas custo médio, valor total e margem (`(preço − custo médio) ÷ preço`, só
  exibição). Produto sem valor mostra "sem custo" com atalho para EV-16.
- **EV-16** — Faixa "N produtos sem valor" e modal para informar o custo (chama EV-6).
- **EV-17** — "Estoque inicial": modal com data de corte e linhas produto, quantidade, custo unitário (chama EV-5).
- **EV-18** — "Contagem": lista com quantidade do sistema, campo contado e diferença; botão aplicar; tela de conflito.
- **EV-19** — "Perda" e "Uso interno": o modal de movimentação deixa de gravar direto na tabela para mercadoria de
  revenda e chama EV-8 e EV-9. Depende do fork F-EV-6.
- **EV-20** — Estados de cada tela: vazio, carregando, erro com "tentar de novo", sem permissão. 375 px. Só teclado.
  Textos em `pt` e `en` (`public/locales/*/inventory_view.json`).

## Critérios de aceite (DoR)

1. **Dado** um produto de revenda sem nenhum movimento no subrazão, **quando** o operador aplica estoque inicial de 10 unidades a R$ 12,00 com data em período aberto, **então** existem um `InventoryItem` com `qtyOnHand = 10` e `totalValueCents = 12000`, um movimento `INBOUND` de `+12000` e `productUnits.stock` subiu 10; no razão, vale o F-EV-1 ratificado: em (a), nenhum lançamento novo e `GET /inventory` devolve `ledgerDifferenceCents = saldo(1.1.3.01) − Σ totalValueCents`; em (b) ou (c), um lançamento de R$ 120,00 a débito de `1.1.3.01` — *Verificação:* `*.integration.test.ts`
2. **Dado** o estado do critério 1 e `saldo(1.1.3.01)` de R$ 120,00 (importado no balanço de abertura ou lançado, conforme o F-EV-1), **quando** uma venda de 2 unidades é finalizada, **então** existe o lançamento `sale.cogs` de R$ 24,00 e `saldo(1.1.3.01) = Σ totalValueCents = 9600` — *Verificação:* `*.acceptance.test.ts`
3. **Dado** um produto com `productUnits.stock = 10`, sem `InventoryItem`, e uma venda finalizada com pendência de CMV, **quando** o operador aplica `VALUATION` com custo de R$ 12,00 e o reconcile roda uma vez, **então** `productUnits.stock` continua 10, o subrazão tem 10 unidades valoradas menos a venda, e a pendência da venda está resolvida — *Verificação:* `*.integration.test.ts`
4. **Dado** um item com 10 unidades e `totalValueCents = 10001`, **quando** o operador registra perda de 3, **então** o movimento `ADJUSTMENT` vale `-3000` (HALF_UP de 10001 × 3 ÷ 10), o item fica com 7 unidades e `7001`, e o lançamento credita `1.1.3.01` em R$ 30,00 — *Verificação:* `*.test.ts` (unit) e `*.integration.test.ts`
5. **Dado** uma contagem em rascunho com `systemQtyAtCount = 10`, **quando** uma venda baixa 1 unidade e depois o operador aplica a contagem, **então** a resposta é 409 `INVENTORY_COUNT_OUTDATED` com a linha, e nada é gravado — *Verificação:* `*.integration.test.ts`
6. **Dado** o mesmo `POST` de ajuste repetido com o mesmo `adjustmentId` (ou a aplicação chamada duas vezes), **quando** a segunda chamada chega, **então** a resposta é a mesma e não há segundo movimento nem segundo lançamento — *Verificação:* `*.integration.test.ts`
7. **Dado** duas perdas simultâneas de 6 unidades num item com 10, **quando** as duas aplicam, **então** uma vence e a outra recebe 409 `INSUFFICIENT_STOCK`; `qtyOnHand` nunca fica negativo — *Verificação:* `*.integration.test.ts` (`--runInBand`; a corrida real só no CI Linux)
8. **Dado** data do ajuste em período fechado, **quando** o operador aplica, **então** a resposta é 409 `ACCOUNTING_PERIOD_NOT_OPEN` e não há movimento no subrazão nem linha no físico — *Verificação:* `*.integration.test.ts`
9. **Dado** que o lançamento no razão falhou depois do subrazão gravado (falha injetada), **quando** o reconcile roda, **então** o lançamento é criado uma vez e o ajuste fica com `entryId` preenchido — *Verificação:* `*.integration.test.ts`
10. **Dado** um produto que já tem movimento no subrazão, **quando** o operador tenta `OPENING` para ele, **então** 400 `OPENING_NOT_ALLOWED` com o produto; os outros produtos do pedido também não entram — *Verificação:* `*.integration.test.ts`
11. **Dado** uma venda com dois produtos, um valorado e um sem valor, **quando** a venda é finalizada, **então** a pendência do CMV traz `STOCK_NOT_VALUED` e o `productRef` sem valor, e a tela mostra o produto na faixa "sem valor" — *Verificação:* `*.integration.test.ts` e `vitest`
12. **Dado** um ajuste de entrada de 10 unidades do qual 4 já foram vendidas, **quando** o operador estorna, **então** 409 `REVERSAL_NEEDS_STOCK` com o produto e a quantidade que falta — *Verificação:* `*.integration.test.ts`
13. **Dado** um usuário de outra empresa ou de unidade a que não tem acesso, **quando** chama qualquer rota de `inventory`, **então** 404 ou 403 sem revelar se o ajuste existe — *Verificação:* `*.integration.test.ts`
14. **Dado** a unidade A com item valorado, **quando** a unidade B lista o estoque, **então** o item de A não aparece e um ajuste em B não altera A — *Verificação:* `*.integration.test.ts`

- [ ] Quantidade não inteira, zero ou negativa onde não cabe, e custo acima de `MAX_CENTS`, respondem 400 com o campo — *Verificação:* `*.test.ts` (unit, DTO)
- [ ] O mesmo `productRef` em duas linhas do mesmo ajuste responde 400 `DUPLICATE_PRODUCT_LINE` — *Verificação:* `*.test.ts` (unit, DTO)
- [ ] Linha `ACCOUNTING_ADJUST:` não é editada nem apagada por `PUT`/`DELETE` genérico da tabela: 400 — *Verificação:* `*.integration.test.ts`
- [ ] Lista de estoque vazia mostra o estado vazio com o botão "Estoque inicial"; erro mostra "tentar de novo" e refaz a chamada — *Verificação:* `vitest`
- [ ] As cinco telas novas funcionam a 375 px sem rolagem horizontal e só com teclado (Tab, Enter, Esc) — *Verificação:* `runbook-tela`
- [ ] Toda chave nova existe em `pt` e `en` — *Verificação:* `vitest` (paridade i18n)
- [ ] **Não funcional:** `GET /accounting/:unitId/inventory` com 50 itens por página responde em p95 ≤ 500 ms com 5.000 itens na unidade (destino §14, "Desempenho, lista"), e aplicar um ajuste de 500 linhas termina em ≤ 30 s, medido em teste de integração — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Transferência entre unidades (§9).
- Fração de quantidade, FIFO, lote e validade por lote.
- Documento fiscal da perda ou do consumo e estorno de crédito de ICMS (§7).
- Contagem de insumo de serviço (é do `BE-INCR-INSUMO-INVENTARIO-PERIODICO`).
- Aprovação por segunda pessoa, salvo se o F-EV-5 mandar.
- Correção das lacunas `a5c1`, `8d5b`, `d3aa`, `0ade` e `448f`.
- Relatório de Livro de Inventário (registro de inventário para o SPED).

## 3. Contratos (esboço Zod)

```ts
const AdjustmentKind = z.enum(['OPENING', 'VALUATION', 'COUNT', 'LOSS', 'CONSUMPTION']);

const AdjustmentLine = z.object({
  productRef: z.string().min(1),
  qty: z.number().int().positive().optional(),           // OPENING, VALUATION, LOSS, CONSUMPTION
  countedQty: z.number().int().nonnegative().optional(),  // COUNT
  unitCostCents: z.number().int().positive().max(MAX_CENTS).optional(), // entradas
}).strict();

const CreateStockAdjustmentDto = z.object({
  adjustmentId: z.string().uuid(),          // gerado pelo cliente: chave de idempotência
  kind: AdjustmentKind,
  occurredOn: z.string(),                   // AAAA-MM-DD, validada como data de calendário
  reason: z.enum(['quebra', 'vencimento', 'furto', 'outro']).optional(),      // LOSS
  hasProof: z.boolean().optional(),                                           // LOSS
  destination: z.enum(['servico', 'casa']).optional(),                        // CONSUMPTION
  note: z.string().max(280).optional(),
  apply: z.boolean().default(true),         // false só para COUNT em rascunho
  lines: z.array(AdjustmentLine).min(1).max(500),
}).strict().superRefine(/* campos obrigatórios por kind; productRef único */);

const StockAdjustmentResponse = z.object({
  id: z.string(), kind: AdjustmentKind, status: z.enum(['DRAFT', 'APPLIED', 'REVERSED']),
  occurredOn: z.string(), entryId: z.string().nullable(), totalValueCents: z.number().int(),
  lines: z.array(z.object({
    productRef: z.string(), qtyDelta: z.number().int(), valueCents: z.number().int(),
    systemQtyAtCount: z.number().int().nullable(),
  })),
});

const InventoryListItem = z.object({
  id: z.string(), productRef: z.string(), description: z.string().nullable(),
  qtyOnHand: z.number().int(), totalValueCents: z.number().int(),
  averageCostCents: z.number().int().nullable(),   // null com qtyOnHand = 0
});
// Resposta de GET /inventory: { items, total, ledgerDifferenceCents } — saldo(1.1.3.01) − Σ totalValueCents da unidade.
```

Rotas (todas em `routes/accounting.ts`, sob `/:unitId`, Route → Controller → Service → Repository):

| Rota | Serviço | Quem pode |
|---|---|---|
| `GET /inventory` | `InventoryService.listInventory` | `canReadInventory` |
| `GET /inventory/unvalued` | `StockAdjustmentService.listUnvalued` | `canReadInventory` |
| `POST /inventory/adjustments` | `StockAdjustmentService.create` | `canManageInventory` |
| `POST /inventory/adjustments/:id/apply` | `…apply` (contagem em rascunho) | `canManageInventory` |
| `POST /inventory/adjustments/:id/reverse` | `…reverse` | `canManageInventory` |
| `GET /inventory/adjustments`, `GET …/:id` | `…list`, `…get` | `canReadInventory` |

### Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | Item sem ajuste nenhum segue valendo. Produto com físico e sem subrazão aparece em `unvalued`. Movimento `ADJUSTMENT` nunca existiu antes: não há dado antigo desse tipo |
| Repetição | Mesmo `adjustmentId` e mesmo corpo: devolve o ajuste existente (200). Mesmo `adjustmentId` e corpo diferente: 409 `ADJUSTMENT_ID_REUSED` |
| Concorrência | Duas saídas: o CAS decide, a perdedora recebe 409. Aplicar a mesma contagem duas vezes: a troca `DRAFT → APPLIED` é condicional (`updateMany where status = 'DRAFT'`), uma vence. Resto de execução anterior: o reconcile completa pela chave |
| Uso errado | Campo faltando ou a mais: 400 com o campo. `id` que não existe ou de outra unidade: 404. Estado errado (aplicar o aplicado, estornar o rascunho): 409 `INVALID_STATE` |
| Quem pode | `canManageInventory` para escrever, `canReadInventory` para ler. Hoje as duas aceitam qualquer usuário autenticado do escopo (`AccountingPolicy.ts:109-115`); o limite real é a resolução do `AccountingScope`. Ver F-EV-5 |
| Contagem | Até 500 linhas por ajuste; a 501ª responde 400 e nada entra. Não há limite de ajustes por dia |
| Limite que recusa × só impresso | 500 linhas recusa. `MAX_CENTS` recusa. O tempo do critério não funcional é alvo de teste, não recusa |
| Efeito ao lado | Quem grava cada coisa: `StockAdjustmentService` → `StockAdjustment*`; `InventoryService` → `InventoryItem`/`StockMovement`; `PostingService` → lançamento; `PhysicalStockSync` (ou serviço irmão pelas mesmas portas) → linha em `stockMovements`, e o plugin aplica o saldo |
| Formato gravado | `StockMovement.sourceType = 'inventory.adjustment'`, `sourceId = adjustmentId`. Lançamento com `sourceType = 'inventory.adjustment'`, `sourceId = adjustmentId`. Linha física com `detailKey = 'ACCOUNTING_ADJUST:<adjustmentId>:<productRef>'` e `reason = 'Adjustment'` (perda e contagem) ou `'Internal Use'` (consumo) |

## 4. Dado que já existe e como reverter

- **Cliente que carregou por "Ajuste".** Nada é migrado sozinho: custo ninguém sabe além do dono. A tela lista o que
  está sem valor (EV-6, EV-16). O operador informa o custo. As vendas antigas sem CMV entram na passada seguinte do
  reconcile, pelo custo informado. Se a venda é de período já fechado, a pendência fica com o motivo "período
  fechado" e vai ao fechamento assistido: este BRIEF não reabre período.
- **Perdas e usos internos já registrados só no físico.** O físico já desceu e o subrazão nunca subiu por eles: não
  há valor a baixar. Nada a fazer.
- **Reverter o código:** `git revert` do squash. A migration é aditiva: as duas tabelas ficam órfãs. Lançamentos e
  movimentos já feitos **não voltam** com o revert; cada ajuste aplicado se desfaz por estorno (EV-10) antes.

## 5. Testes-guarda (falham antes da mudança)

1. Ajuste de entrada de 10 unidades com custo, venda de 2 finalizada: existe `sale.cogs` e `1.1.3.01` fecha com o
   subrazão. Hoje falha com "Estoque insuficiente" (`InventoryService.ts:238`).
2. Venda com um produto valorado e um sem valor: a pendência nomeia o produto. Hoje o motivo é texto livre com `FAILED`.
3. Perda de 3 unidades: `1.1.3.01` desce pelo custo médio. Hoje a conta não muda.
4. `GET /accounting/:unitId/inventory` responde 200. Hoje é 404.

## 6. Forks — todos `PENDENTE`

| Fork | Pergunta | Opções | Recomendada | Fonte |
|---|---|---|---|---|
| **F-EV-1** (lei/contábil) | Contra qual conta entra o estoque inicial? | (a) se o saldo de abertura importado já traz `1.1.3.01`, o estoque inicial grava **só o subrazão** e a tela mostra a diferença entre os dois; sem saldo importado, **recusa** e pede o balanço de abertura · (b) sem saldo importado, lança contra `2.3.1.01 Lucros ou Prejuízos Acumulados` · (c) sem saldo importado, lança contra conta nova de abertura, zerada depois | **(a)**: não cria patrimônio sem origem. Custo: o cliente sem contador não valora o estoque até importar o balanço. Se o dono quer o caminho sem contador, é (c) | Dossiê §4.1; a norma geral (NBC TG 16) não está no acervo. **Pergunta ao contador** |
| **F-EV-2** (lei/contábil) | Sobra de contagem credita o quê? Falta debita o quê? | (a) as duas no CMV `4.2` · (b) falta em conta nova de perda; sobra em outra receita | **(a)** para falta dentro do "razoável" (RIR art. 303, I); sobra depende do contador | Dossiê §4.2 e §4.3 |
| **F-EV-3** (lei/contábil) | Perda e quebra debitam o quê? | (a) tudo em `4.2` · (b) com laudo ou "razoável" em `4.2`; sem laudo em folha nova `4.8 Perdas de Estoque`, marcada indedutível no Lucro Real | **(b)**: segue a letra do art. 303, II | RIR/2018 art. 303 [D01]. Folha nova pede linha de DRE e código referencial: contador |
| **F-EV-4** (arquitetura) | Venda com um produto sem valor: o custo dos outros produtos entra? | (a) um lançamento de CMV por venda, como hoje; a venda inteira espera, com pendência que nomeia o produto · (b) um lançamento por produto (`sourceId = saleId:productRef`); muda a chave de idempotência e o estorno passa a ler N lançamentos | **(a)** agora. Com EV-5 e EV-6 o caso vira exceção com saída. (b) mexe em chave gravada e no estorno da venda (E1) | `InventoryService.ts:233-283`; `SaleCogsMapper.ts:30-62` |
| **F-EV-5** (produto) | Quem aplica ajuste com valor? | (a) quem já movimenta estoque, com trilha de auditoria · (b) (a) e, acima de um valor, segunda pessoa aprova | **(a)**. O fluxo contar → aplicar e o conflito vêm do Odoo (`RESPONDIDO — D-2026-12-03-ODOO` para o fluxo). A segunda pessoa o Odoo Community não tem no trecho lido (`inferido`: não varri `views/` nem `wizard/`) | `stock_quant.py:473-489` |
| **F-EV-6** (arquitetura) | Onde barrar a entrada manual sem custo de mercadoria de revenda? | (a) na tela: o modal passa a chamar as rotas novas; a API genérica da tabela continua aceitando, e a lista "sem valor" acusa · (b) no plugin: recusar toda entrada manual sem `isSystem`; insumo e produto sem destino também passam a precisar de rota | **(a)**. O plugin não enxerga o destino do produto (revenda × insumo vive em Prisma, `routes/accounting.ts:505-506`) e levar esse dado ao motor fere o Contrato §2.1 | `StockMovementsApplyPlugin.ts:47-54` |

**Consulta ao Odoo (parte de produto do F-EV-5 e do item EV-7)**

- **Dúvida:** como se registra a contagem e o que acontece se o saldo mudou entre contar e aplicar.
- **Fonte:** Odoo.
- **Regra adotada (D-2026-12-03-ODOO):** o operador grava a quantidade contada; a diferença é contada menos saldo;
  aplicar gera o movimento da diferença; se o saldo mudou desde a contagem, a tela abre o conflito em vez de aplicar.
- **Sem resposta:** aprovação por segunda pessoa (F-EV-5 b). Conta contábil não é pergunta para o ERP.
- **Opções configuráveis:** não varri.
- **Onde vi:** `odoo/odoo@a01869aaa7a28d94880ef16e344a08c03d3bfdbc` (20.0) — `addons/stock/models/stock_quant.py`,
  campos `inventory_quantity` e `inventory_diff_quantity` (:99-108, :218-224), `is_outdated` (:230-235) e
  `action_apply_inventory` (:473-490).
- **Busca negativa:** não se aplica.
- **Configurações e ligações varridas:** não varri `res_config_settings`, `views/` nem `wizard/`.
- **Não olhei:** `stock_account` (valoração), `stock.scrap`, `_apply_inventory`.
- **No Luminaris:** "quant" vira a linha do ajuste `COUNT`; `inventory_quantity` vira `countedQty`; o conflito vira o
  409 `INVENTORY_COUNT_OUTDATED`. Não conflita com decisão nossa: o ADR de julho só adiou o assunto.

## 7. Pendente de validação externa

1. Contrapartida do estoque inicial sem balanço de abertura (F-EV-1).
2. Conta e linha da DRE da sobra de contagem (F-EV-2).
3. Limite do "razoável" do art. 303, I, e conta da perda sem laudo (F-EV-3).
4. Código referencial e linha de DRE de qualquer folha nova.
5. ICMS e documento fiscal da perda e do consumo em SP. Não pesquisado. Lacuna `L-20261222-125313-5e45`.

Enquanto 1 a 4 não voltam, saem: EV-1 a EV-4, EV-6 (só se F-EV-1 = a, que não lança), EV-9, EV-11 a EV-16.

## 8. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** NBC TG 16 (CPC 16) não está no acervo. Não baixei de fonte oficial.
- **Insumo ausente:** não abri `TieOutDiagnosticService` além da linha 128 nem a regra de `product-destinations`.
  O implementador confirma como se sabe que um produto é de revenda antes do EV-6.
- **Vizinhas (não corrigidas aqui):**
  - `8d5b`: a linha física do ajuste passa pelo mesmo caminho fora da transação. O ajuste herda o risco até ela fechar.
  - `d3aa`: mexe no mesmo plugin que o EV-12. Não rodar os dois em paralelo.
  - `0ade` e `448f`: produto sem linha de estoque na unidade. O ajuste recusa com 400 `PRODUCT_UNIT_MISSING` em vez de
    criar a linha.
  - `a5c1`: a baixa dupla é do físico. O subrazão já é idempotente por `saleId` (`InventoryService.ts:241-250`).
- **Achados registrados na caixa:** ver "Lacunas" no PR deste BRIEF.

## 9. Transferência entre unidades: fatia seguinte

Motivos, os três `verificado` no código ou na caixa:
1. O item valorado é por unidade (`@@unique([userId, unitId, productRef])`, `schema.prisma:1591`) e o escopo contábil
   é por unidade. Transferir são dois movimentos em dois escopos, e hoje não há transação que cruze unidades.
2. Com unidades de CNPJ diferente, transferência pede nota e ICMS. É assunto fiscal, com pesquisa própria.
3. As lacunas `0ade` e `448f` mostram que o produto por unidade ainda falha no físico. Transferir sobre isso espalha o erro.

Vira nó próprio depois deste, com ADR curto.

## 10. Fases e PRs

Nenhuma peça quebra a `main` sozinha: tudo é aditivo e a tela vem por último. Não precisa de `integration/*`.

| PR | Itens | O que se testa junto | Onde a sessão fecha |
|---|---|---|---|
| **PR-1** subrazão | EV-1, EV-2, EV-3, EV-14 (parte) | ajuste ± no subrazão, lista com custo médio, pendência legível | handoff após os testes de integração do `InventoryService` |
| **PR-2** documento e entradas | EV-4, EV-5, EV-6, EV-11, EV-13, EV-14 | estoque inicial e valoração, do `POST` ao tie-out | handoff após o critério 3 |
| **PR-3** saídas e estorno | EV-7, EV-8, EV-9, EV-10, EV-12 | contagem, perda, consumo, estorno, guarda do plugin | handoff após o critério 12 |
| **PR-4** tela | EV-15 a EV-20 | as cinco telas contra a API | fecha o nó |

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | critérios 4, 7 e 11 | `cd server && npx jest src/features/accounting/services/__tests__/InventoryService --selectProjects unit integration --runInBand` | `Σ StockMovement.valueCentsDelta = InventoryItem.totalValueCents`; `qtyOnHand ≥ 0`; nenhum float na valoração; `recordSaleCogs` segue idempotente por `saleId` |
| PR-2 | critérios 1, 2, 3, 6, 8, 9, 10, 13, 14 | `cd server && npx jest src/features/accounting/services/__tests__/StockAdjustment --selectProjects integration --runInBand` e `npm run check:arch` | `saldo(1.1.3.01) = Σ totalValueCents` depois de cada caso; nenhum import de `features/accounting` dentro de `features/dynamicTables`; `DynamicTableService.ts` sem diff; gate de período antes de qualquer gravação |
| PR-3 | critérios 4, 5, 7, 12 e os três de checklist do servidor | o mesmo do PR-2, mais `npx jest src/features/dynamicTables/rules/__tests__/plugins.integration.test.ts --selectProjects integration --runInBand` | estorno ao valor original, nunca ao custo médio corrente; `LOSS`/`CONSUMPTION` sem `saleId`; linha `ACCOUNTING_ADJUST:` imutável sem `isSystem` |
| PR-4 | checklist de tela | `cd my-app && npx vitest run features/dashboard/category-views/inventory` e `npx tsc --noEmit` | paridade `pt`/`en`; quatro estados em cada tela; nenhum cálculo de dinheiro em float gravado (margem é só exibição) |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-subrazao` |
| Destino | `main` |
| Sobreposição | devolução E1 (lê `InventoryService.ts`; não edita os mesmos métodos). Conferir PRs abertos antes de abrir |
| Dependências | F-EV-4 ratificado (para o EV-3) |
| Tamanho | cerca de 9 arquivos, 450 linhas |
| Aprovação | revisor: mexe em valor de estoque |
| Depois de pronto | Nada muda na tela. A pendência de CMV passa a nomear o produto |
| Se der errado | `git revert`; sem migration |

**PR-2**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-documento` |
| Destino | `main` |
| Sobreposição | qualquer PR que edite `schema.prisma`, `factory.ts`, `docs.paths.ts`, `routes/accounting.ts` ou `auditCanonical.ts` |
| Dependências | espera o PR-1; F-EV-1 ratificado |
| Tamanho | cerca de 15 arquivos, 800 linhas. Se passar, o EV-11 (reconcile) sai para PR próprio |
| Aprovação | revisor: dinheiro e migration |
| Depois de pronto | Estoque inicial e valoração funcionam pela API. Rodar a migration antes do código |
| Se der errado | `git revert`; as duas tabelas ficam órfãs; ajustes aplicados se desfazem por estorno (só existe a partir do PR-3: até lá, lançamento manual de estorno) |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-saidas` |
| Destino | `main` |
| Sobreposição | correção da `d3aa` (`StockMovementsApplyPlugin.ts`) |
| Dependências | espera o PR-2; F-EV-2, F-EV-3 e F-EV-5 ratificados; resposta do contador |
| Tamanho | cerca de 12 arquivos, 700 linhas |
| Aprovação | revisor: dinheiro, lei e plano de contas |
| Depois de pronto | Contagem, perda, uso interno e estorno funcionam pela API |
| Se der errado | `git revert`; folha nova do plano de contas, se criada, fica no banco sem uso |

**PR-4**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-tela` |
| Destino | `main` |
| Sobreposição | PRs que editem `my-app/features/dashboard/category-views/inventory/**` |
| Dependências | espera o PR-3; F-EV-6 ratificado |
| Tamanho | cerca de 14 arquivos, 800 linhas. Se passar, a contagem (EV-18) sai para PR próprio |
| Aprovação | verde; build de produção se a tela usa `withAuth` |
| Depois de pronto | O operador vê custo, valor e margem, e resolve "sem valor" na tela |
| Se der errado | `git revert`; a API continua |

## 11. Dependências de merge

- PR-1 · antes · do PR-2: sem `applyAdjustment` o documento não tem o que chamar.
- PR-2 · antes · do PR-3: o estorno e as saídas leem o documento.
- PR-3 · antes · do PR-4: a tela chamaria rota que não existe.
- Correção da `d3aa` · antes ou depois, nunca junto · do PR-3: mesmo arquivo de plugin.
- Devolução E1 · sem ordem · mas não editar `reverseStockForSale` aqui.
- `BE-INCR-IMPORTACAO-PLANILHA` PR-3 (estoque por planilha) · logo depois · do PR-2 deste: chama o `OPENING`.

## 12. Write-set

- **PR-1:** `server/src/features/accounting/services/InventoryService.ts`, `…/services/IInventoryService.ts`,
  `…/repositories/InventoryRepository.ts`, `…/repositories/IInventoryRepository.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`, `…/services/__tests__/InventoryService*.test.ts`,
  `server/src/controllers/accounting/inventoryController.ts` (novo), `server/src/routes/accounting.ts`.
- **PR-2:** `server/prisma/schema.prisma`, `server/prisma/migrations/*_stock_adjustment/**`,
  `server/src/features/accounting/models/StockAdjustment.model.ts`, `…/dtos/StockAdjustmentDto.ts`,
  `…/repositories/StockAdjustmentRepository.ts` (e interface), `…/services/StockAdjustmentService.ts`,
  `…/domain/mappers/StockAdjustmentMapper.ts`, `…/services/PhysicalStockSync.ts`,
  `server/src/controllers/accounting/inventoryController.ts`, `server/src/routes/accounting.ts`.
- **PR-3:** os serviços e DTOs do PR-2, `…/fixtures/ChartOfAccountsFixture.ts` e `StatementMappingFixture` (só se
  houver folha nova), `server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts`.
- **PR-4:** `my-app/features/dashboard/category-views/inventory/**`, `my-app/lib/services/inventory.service.ts`
  (novo), `my-app/public/locales/pt/inventory_view.json`, `my-app/public/locales/en/inventory_view.json`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/docs/docs.paths.ts`,
  `server/src/routes/accounting.ts`, `auditCanonical.ts`. Caminhos de `docs.paths.ts`, do controller e do
  `auditCanonical.ts`: `assumido`; o implementador confirma pelo `GENERATION_CONTRACTS.md`.

## 13. Frase de `executa`

> Ratifico F-EV-1 (…), F-EV-2 (…), F-EV-3 (…), F-EV-4 (a), F-EV-5 (a) e F-EV-6 (a). Executa o
> BE-INCR-ESTOQUE-COM-VALOR, PR-1 a PR-4, nessa ordem.

Para começar sem o contador: "Ratifico F-EV-4 (a). Executa só o PR-1 do BE-INCR-ESTOQUE-COM-VALOR."
