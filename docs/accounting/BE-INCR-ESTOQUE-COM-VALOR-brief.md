# BE-INCR-ESTOQUE-COM-VALOR — estoque inicial, contagem, perda e consumo com valor (BRIEF)

> **Verdade:** hoje só a compra pelo Contas a Pagar dá valor ao estoque; quem carrega a prateleira por "Ajuste" vende sem custo e não tem como consertar.
> **Risco:** as contrapartidas contábeis (estoque inicial sem balanço, sobra, perda, furto e uso interno) não têm norma completa no acervo. Estão como fork `PENDENTE` com pergunta ao contador. Sem resposta, só o PR-1 e a valoração do PR-2 podem sair.

> Sessão `sessao-planejamento`, 22/12/2026; corrigido na rodada 1 da revisão (§14). Servidor e tela no mesmo BRIEF
> (regra da rodada [[D-2026-12-22-LIDER-DE-MERCADO]]). **Sem nó no plano:** `docs/plano/README.md:82` só admite nó de
> proposta nova depois do ADR ratificado, e o `ADR-INCR-INVENTORY-AJUSTE` está `Proposed`. O rastro fica aqui e no
> `destino` das lacunas `L-20261222-123505-404d` e `L-20261222-123506-31a3`. O nó nasce na ratificação.
> Não traz código nem `executa`. Nenhum fork se auto-ratifica.

## Resumo para o dono

1. Passa a existir um jeito de dizer "tenho 10 unidades e cada uma custou R$ 12": estoque inicial com custo.
2. Quem já carregou por "Ajuste" ganha uma lista "estoque sem valor" e informa o custo ali. As vendas paradas sem custo se resolvem na passada seguinte.
3. Contagem, perda, furto e uso interno passam a lançar na contabilidade. A conta do estoque fecha com a prateleira.
4. A tela de estoque mostra custo médio, valor total e margem.
5. Transferência entre unidades **não entra**: vira fatia seguinte (motivo no §9).
6. Você decide 5 pontos (§6). Três deles dependem do contador.

## 0. Contexto fixo

- **Item a planejar:** lacunas `L-20261222-123505-404d` (defeito, G1) e `L-20261222-123506-31a3` (função, G1), achadas
  na busca de 22/12 no módulo de produto.
- **Autorização:** dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)"; onda 1 (2º
  questionário, #1736): "Buscar defeitos e features importantes nos módulos de produto e vendas" e "Importação por
  planilha" (que precisa deste estoque com custo). **Cobre exatamente o item?** Cobre o BRIEF e o ADR `Proposed`.
  Não cobre código: cada PR pede `executa`. A autorização não nomeia "estoque com valor"; ela vem da busca que o dono
  pediu e do "plano agora". Se o dono entender que isso é frente nova, este BRIEF espera a palavra dele.
- **Insumos lidos:**
  - `docs/adr/ADR-INCR-INVENTORY-stock-subledger.md` linhas 140-239 (D2, D3 "seed manual", F-INV2, F-INV7, riscos de duplo).
  - `server/src/features/accounting/services/InventoryService.ts:92-284`.
  - `server/src/features/accounting/models/Inventory.model.ts:1-63`.
  - `server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts:30-161`.
  - `server/src/features/dynamicTables/rules/plugins/sales/stockSync.ts:230-240`.
  - `server/src/features/accounting/services/PhysicalStockSync.ts:1-25`.
  - `server/src/features/accounting/services/PayableService.ts:1070-1090` (`driveCancelling`).
  - `server/src/features/accounting/services/bridges/SaleSalesAccountingBridge.ts:165-205`.
  - `server/src/jobs/accountingSyncReconcile.job.ts:1196-1218`.
  - `server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts:20-145`.
  - `server/src/features/dynamicTables/domain/presets/fields/select/SelectPresets.ts:69-76` (`usageType`).
  - Dossiê legal [`estoque-inicial-perda-consumo`](../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md).
  - Odoo `odoo/odoo@a01869a` (ramo 20.0), `addons/stock/models/stock_quant.py`.
- **Nós vizinhos:**
  - `BE-INCR-INSUMO-INVENTARIO-PERIODICO`: insumo de serviço é inventário periódico, com rota própria
    (`routes/accounting.ts:507-508`). Este BRIEF trata **mercadoria de revenda**. Não muda a contagem de insumo.
  - `BE-INCR-INVENTORY-TIEOUT` (LAC-E): diagnóstico físico × contábil (`TieOutDiagnosticService.ts:128`).
  - Devolução E1 (`BE-INCR-E1-DEVOLUCAO-PACOTE`, PR em escrita): usa `reverseStockForSale`. Não muda.
  - `PRE-ADR-VENDA-RECEBIVEL` (#1735): reserva a folha `4.8` (§6, F-EV-3).
  - Lacunas do lote da onda 1: `a5c1`, `8d5b`, `d3aa`, `0ade`, `448f` e `d3b8`. Relação de cada uma no §8.

## 1. O que o código faz hoje

| Fato | Onde | Grau |
|---|---|---|
| A movimentação manual só soma em `productUnits.stock`. Não chama serviço contábil | `StockMovementsApplyPlugin.ts:87-99` | verificado |
| Entrada manual com motivo "Compra" é recusada; "Ajuste" passa | `StockMovementsApplyPlugin.ts:52-54` | verificado |
| Baixa manual que deixa o saldo abaixo do reservado é recusada | `StockMovementsApplyPlugin.ts:96`, `:156-160` | verificado |
| A venda finalizada baixa o físico na hora, com ou sem custo | `stockSync.ts:236-238` | verificado |
| `receiveStock` grava só o subrazão; nunca lança no razão | `InventoryService.ts:67-68`, `:141-205` | verificado |
| `receiveStock` e `listInventory` não têm rota | `routes/accounting.ts` (busca por `inventory`: só a linha 507) | verificado |
| Produto sem item valorado lança erro dentro da transação única da venda | `InventoryService.ts:233-239` | verificado |
| O erro do CMV vai só ao log; a receita já foi lançada | `SaleSalesAccountingBridge.ts:188-201` | verificado |
| O reconcile grava pendência `FAILED` a cada passada | `accountingSyncReconcile.job.ts:1199-1218` | verificado |
| A conta de controle é `1.1.3.01` (era `1.1.6` antes da L8) | `ChartOfAccountsFixture.ts:47`, `:145`, `:256` | verificado |
| Não há conta de perda de estoque nem de sobra no plano canônico | `ChartOfAccountsFixture.ts:27-131` | verificado |
| O produto diz se é de venda, de uso interno ou dos dois (`usageType`, obrigatório) | `SelectPresets.ts:69-76`; `ProductModule.ts:37` | verificado |
| Quantidade do subrazão é inteira | `InventoryService.ts:257`, `:612` | verificado |
| Toda política contábil aceita qualquer usuário autenticado do escopo | `AccountingPolicy.ts:14-115` | verificado |
| Cancelamento de título persiste a intenção (`CANCELLING`) e refaz os efeitos por passos idempotentes | `PayableService.ts:1070-1090` | verificado |
| A tela de movimentação oferece "Ajuste Manual" e "Uso Interno" e manda o custo como campo solto | `MovementModal.tsx:24`, `:141-146`, `:212-216` | verificado |

## 2. Checklist de comportamentos

Cada item vira um commit com o id no título (`EV-1`…).

**Subrazão**

- **EV-1** — `InventoryService.applyAdjustment(scope, { productRef, qtyDelta, valueCents?, sourceId, occurredAt })`.
  Entrada (`qtyDelta > 0`): exige `valueCents`; soma quantidade e valor. Saída (`qtyDelta < 0`): calcula o valor pelo
  custo médio na transação, com o mesmo `divHalfUp` do CMV (`InventoryService.ts:258`), e baixa por CAS. Grava
  movimento `ADJUSTMENT`. Idempotente por leitura antes da escrita.
- **EV-2** — `listInventory` devolve, por item, `qtyOnHand`, `totalValueCents` e `averageCostCents` (derivado, nunca
  gravado). Rota `GET /accounting/:unitId/inventory` com paginação e `ledgerDifferenceCents`.
- **EV-3** — Venda com produto sem valor: a pendência do reconcile passa a ter `reasonCode: 'STOCK_NOT_VALUED'` e a
  lista dos `productRef` sem valor. A passada do CMV passa a usar `classifyBlockedSyncError`, como as outras sete
  (`accountingSyncReconcile.job.ts:1199-1202`): período fechado deixa de sair como `FAILED`. Continua um lançamento de
  CMV por venda (escolha declarada no §6).

**Documento de ajuste**

- **EV-4** — Modelos `StockAdjustment` e `StockAdjustmentLine`, migration aditiva, repositório com `tx` propagado.
  Estados: `DRAFT` → `APPLYING` → `APPLIED` → `REVERSING` → `REVERSED`. A intenção (`APPLYING`, `REVERSING`) é gravada
  **antes** do primeiro efeito, com data, motivo e ator na linha. Uma rotina `driveApplying`/`driveReversing` executa
  os passos, todos idempotentes, na ordem fixa **subrazão → razão → físico**. É o molde de `CANCELLING`/`driveCancelling`
  (`PayableService.ts:1070-1090`).
- **EV-5** — **Checagens antes do primeiro efeito** (valem para aplicar e para estornar): período aberto na data;
  linha `productUnits` do produto na unidade existe; em saída, `saldo físico − quantidade ≥ reservado` e `≥ 0`
  (a mesma conta do plugin, `StockMovementsApplyPlugin.ts:156-160`); em saída, `qtyOnHand ≥ quantidade`. Falhou
  qualquer uma: 409 ou 400, e nada é gravado, nem a intenção.
- **EV-6** — **Estoque inicial** (`OPENING`): `POST /accounting/:unitId/inventory/adjustments` com data de corte e
  linhas `{ productRef, qty, unitCostCents }`. Só passa para produto **sem físico** (`productUnits.stock = 0`), sem
  movimento no subrazão naquela unidade e sem venda com CMV pendente. Com físico maior que zero responde 400
  `OPENING_NOT_ALLOWED`, motivo `HAS_PHYSICAL_STOCK`, e a mensagem aponta "dar valor ao que já existe" (EV-7). Assim
  quem carregou por "Ajuste" não dobra a prateleira. Lança no razão conforme F-EV-1, grava `INBOUND` e cria a entrada no físico.
- **EV-7** — **Dar valor ao que já está na prateleira** (`VALUATION`): `GET /accounting/:unitId/inventory/unvalued`
  lista, por produto de venda (`usageType` `Sale` ou `Both`), a quantidade sem valor:
  `físico + vendido com CMV pendente − qtyOnHand do subrazão`, quando maior que zero. O "vendido com CMV pendente"
  entra porque a venda já baixou o físico (`stockSync.ts:236-238`): sem ele, o produto esgotado sumiria da lista e a
  venda ficaria sem custo para sempre. O ajuste `VALUATION` valora no máximo essa quantidade, ao custo informado, e
  **não mexe no físico**.
- **EV-8** — **Contagem** (`COUNT`): o operador informa a quantidade contada. O servidor guarda a quantidade do
  sistema lida na hora (`systemQtyAtCount`). A diferença nasce ao aplicar. Se o saldo mudou entre contar e aplicar,
  responde 409 com as linhas desatualizadas (regra do Odoo: `stock_quant.py:230-235` e `:473-489`). Falta sai ao custo
  médio. Sobra entra ao custo médio corrente; com saldo zero, exige custo informado. Contas: F-EV-2.
- **EV-9** — **Perda, quebra e furto** (`LOSS`): saída ao custo médio, com motivo obrigatório (`quebra`,
  `vencimento`, `furto`, `outro`). Para quebra e vencimento, o campo é "tem laudo ou certificado?" (RIR/2018
  art. 303, II). Para furto, o campo é "tem queixa policial ou inquérito?" (RIR/2018 art. 376). Contas: F-EV-3.
- **EV-10** — **Uso interno** (`CONSUMPTION`): saída ao custo médio. A conta de débito **não está decidida**: o
  dossiê deixa o consumo como pergunta ao contador (F-EV-3, parte c). Não sai antes da resposta.
- **EV-11** — **Estorno** (`POST …/adjustments/:id/reverse`): grava `REVERSING`, depois `REVERSAL` pelo valor
  original de cada linha, `reverseEntry` do lançamento e a contra-linha no físico; fecha em `REVERSED`. Estorno de
  entrada exige, na checagem e no CAS, `qtyOnHand ≥ quantidade` **e** `totalValueCents ≥ valor original`: se a
  mercadoria já saiu ou o custo médio desceu, responde 409 com os produtos. Depende da `L-20261222-130603-d3b8`.
- **EV-12** — Reconcile: passada nova que chama `driveApplying` para todo ajuste em `APPLYING` e `driveReversing`
  para todo ajuste em `REVERSING`. Passo bloqueado (período fechou ou reserva subiu depois da checagem) vira pendência
  com motivo (`classifyBlockedSyncError`), não `FAILED` cego. `POST …/adjustments/:id/abort` leva um `APPLYING`
  bloqueado para `REVERSING`, que desfaz os passos já feitos.
- **EV-13** — Guarda no plugin: linha de `stockMovements` com `detailKey` de prefixo `ACCOUNTING_ADJUST:` só nasce,
  muda ou some com `isSystem`. Mesmo desenho do `ACCOUNTING_PAYABLE:` (`StockMovementsApplyPlugin.ts:45-48`).
- **EV-14** — Barrar a movimentação manual de produto de venda (depende do F-EV-6).
- **EV-15** — Eventos de auditoria novos na allowlist do `auditCanonical.ts`, no mesmo commit do serviço:
  `inventory.adjustment_applied`, `inventory.adjustment_reversed`. Sem nome de produto nem texto livre no payload.
- **EV-16** — OpenAPI (`docs.paths.ts`) e snapshot de shape dos DTOs.

**Tela** (`my-app/features/dashboard/category-views/inventory/`)

- **EV-17** — Aba de estoque: colunas custo médio, valor total e margem (`(preço − custo médio) ÷ preço`, só
  exibição). Produto sem valor mostra "sem custo" com atalho para EV-18.
- **EV-18** — Faixa "N produtos sem valor" e modal para informar o custo (chama EV-7).
- **EV-19** — "Estoque inicial": modal com data de corte e linhas produto, quantidade, custo unitário (chama EV-6).
  Recusa por físico existente mostra o atalho para EV-18.
- **EV-20** — "Contagem": lista com quantidade do sistema, campo contado e diferença; botão aplicar; tela de conflito.
- **EV-21** — "Perda" e "Uso interno" de produto de venda: o modal de movimentação chama EV-9 e EV-10 em vez de
  gravar direto na tabela. Produto de uso interno segue como hoje.
- **EV-22** — Ajuste parado em `APPLYING` ou `REVERSING` aparece com o motivo e os botões "tentar de novo" e "desistir".
- **EV-23** — Estados de cada tela: vazio, carregando, erro com "tentar de novo", sem permissão. 375 px. Só teclado.
  Textos em `pt` e `en` (`public/locales/*/inventory_view.json`).

## Critérios de aceite (DoR)

1. **Dado** um produto de venda com físico zero e sem movimento no subrazão, **quando** o operador aplica estoque inicial de 10 unidades a R$ 12,00 com data em período aberto, **então** existem um `InventoryItem` com `qtyOnHand = 10` e `totalValueCents = 12000`, um movimento `INBOUND` de `+12000`, `productUnits.stock = 10` e o ajuste em `APPLIED`; no razão, vale o F-EV-1 ratificado: em (a), nenhum lançamento novo e `ledgerDifferenceCents` desce R$ 120,00; em (b) ou (c), um lançamento de R$ 120,00 a débito de `1.1.3.01` e `ledgerDifferenceCents` não muda — *Verificação:* `*.integration.test.ts`
2. **Dado** o estado do critério 1, **quando** uma venda de 2 unidades é finalizada, **então** existe o lançamento `sale.cogs` de R$ 24,00, o subrazão fica com 8 unidades e `9600`, e `ledgerDifferenceCents` não muda com a venda — *Verificação:* `*.acceptance.test.ts`
3. **Dado** um produto que recebeu 10 unidades por "Ajuste" manual, sem `InventoryItem`, com 2 unidades vendidas e CMV pendente (físico = 8), **quando** o operador abre a lista "sem valor", **então** ela mostra 10 para o produto; **e quando** aplica `VALUATION` de 10 a R$ 12,00 e o reconcile roda uma vez, **então** o físico continua 8, o subrazão fica com 8 unidades e `9600`, existe `sale.cogs` de R$ 24,00 e a pendência está resolvida — *Verificação:* `*.integration.test.ts`
4. **Dado** um produto esgotado (físico = 0) com 3 unidades vendidas e CMV pendente, **quando** o operador abre a lista "sem valor", **então** o produto aparece com 3 — *Verificação:* `*.integration.test.ts`
5. **Dado** um produto com `productUnits.stock = 10` carregado por "Ajuste", **quando** o operador tenta `OPENING` de 10 para ele junto de outro produto válido, **então** 400 `OPENING_NOT_ALLOWED` com o produto e o motivo `HAS_PHYSICAL_STOCK`, o físico continua 10 e o outro produto também não entra — *Verificação:* `*.integration.test.ts`
6. **Dado** um item com 10 unidades e `totalValueCents = 10001`, **quando** o operador registra perda de 3, **então** o movimento `ADJUSTMENT` vale `-3000` (HALF_UP de 10001 × 3 ÷ 10), o item fica com 7 unidades e `7001`, e o lançamento credita `1.1.3.01` em R$ 30,00 — *Verificação:* `*.test.ts` (unit) e `*.integration.test.ts`
7. **Dado** uma contagem em rascunho com `systemQtyAtCount = 10`, **quando** uma venda baixa 1 unidade e depois o operador aplica a contagem, **então** a resposta é 409 `INVENTORY_COUNT_OUTDATED` com a linha, e nada é gravado — *Verificação:* `*.integration.test.ts`
8. **Dado** o mesmo `POST` de ajuste repetido com o mesmo `adjustmentId`, **quando** a segunda chamada chega, **então** a resposta é a mesma e não há segundo movimento, segundo lançamento nem segunda linha no físico — *Verificação:* `*.integration.test.ts`
9. **Dado** duas perdas simultâneas de 6 unidades num item com 10, **quando** as duas aplicam, **então** uma termina em `APPLIED` e a outra não baixa nada (409 `INSUFFICIENT_STOCK` na checagem, ou `APPLYING` bloqueada sem movimento no subrazão); `qtyOnHand` nunca fica negativo — *Verificação:* `*.integration.test.ts` (`--runInBand`; a corrida real só no CI Linux)
10. **Dado** data do ajuste em período fechado, **quando** o operador aplica, **então** a resposta é 409 `ACCOUNTING_PERIOD_NOT_OPEN` e não há intenção gravada, movimento no subrazão nem linha no físico — *Verificação:* `*.integration.test.ts`
11. **Dado** um produto com físico 5 e reservado 4, **quando** o operador registra perda de 2, **então** 409 `BELOW_RESERVED` na checagem, sem nenhum efeito — *Verificação:* `*.integration.test.ts`
12. **Dado** um ajuste de saída cuja checagem passou e cuja linha física foi recusada depois (reserva subiu no meio; falha injetada), **quando** a chamada termina, **então** o ajuste está em `APPLYING` com pendência `PHYSICAL_BLOCKED`, subrazão e razão feitos uma vez; **e quando** o operador desiste, **então** o ajuste termina em `REVERSED`, com subrazão e razão de volta ao valor anterior — *Verificação:* `*.integration.test.ts`
13. **Dado** um estorno interrompido depois do `REVERSAL` no subrazão e antes do `reverseEntry` (falha injetada), **quando** o reconcile roda, **então** o ajuste termina em `REVERSED` com um só `REVERSAL` e um só lançamento de estorno — *Verificação:* `*.integration.test.ts`
14. **Dado** uma venda com dois produtos, um valorado e um sem valor, **quando** a venda é finalizada, **então** a pendência do CMV traz `STOCK_NOT_VALUED` e o `productRef` sem valor, e a tela mostra o produto na faixa "sem valor" — *Verificação:* `*.integration.test.ts` e `vitest`
15. **Dado** um ajuste de entrada de 10 unidades do qual 4 já foram vendidas, **quando** o operador estorna, **então** 409 `REVERSAL_NEEDS_STOCK` com o produto e a quantidade que falta, sem intenção gravada — *Verificação:* `*.integration.test.ts`
16. **Dado** um usuário de outra empresa ou de unidade a que não tem acesso, **quando** chama qualquer rota de `inventory`, **então** 404 ou 403 sem revelar se o ajuste existe — *Verificação:* `*.integration.test.ts`
17. **Dado** a unidade A com item valorado, **quando** a unidade B lista o estoque, **então** o item de A não aparece e um ajuste em B não altera A — *Verificação:* `*.integration.test.ts`

- [ ] Quantidade não inteira, zero ou negativa onde não cabe, e custo acima de `MAX_CENTS`, respondem 400 com o campo — *Verificação:* `*.test.ts` (unit, DTO)
- [ ] O mesmo `productRef` em duas linhas do mesmo ajuste responde 400 `DUPLICATE_PRODUCT_LINE` — *Verificação:* `*.test.ts` (unit, DTO)
- [ ] Linha `ACCOUNTING_ADJUST:` não é editada nem apagada por `PUT`/`DELETE` genérico da tabela: 400 — *Verificação:* `*.integration.test.ts`
- [ ] Lista de estoque vazia mostra o estado vazio com o botão "Estoque inicial"; erro mostra "tentar de novo" e refaz a chamada — *Verificação:* `vitest`
- [ ] As telas novas funcionam a 375 px sem rolagem horizontal e só com teclado (Tab, Enter, Esc) — *Verificação:* `runbook-tela`
- [ ] Toda chave nova existe em `pt` e `en` — *Verificação:* `vitest` (paridade i18n)
- [ ] **Não funcional:** `GET /accounting/:unitId/inventory` com 50 itens por página responde em p95 ≤ 500 ms com 5.000 itens na unidade (destino §14, "Desempenho, lista"), e aplicar um ajuste de 500 linhas termina em ≤ 30 s, medido em teste de integração — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Transferência entre unidades (§9).
- Fração de quantidade, FIFO, lote e validade por lote.
- Documento fiscal da perda ou do consumo e estorno de crédito de ICMS (§7).
- Contagem de insumo de serviço (é do `BE-INCR-INSUMO-INVENTARIO-PERIODICO`).
- Um lançamento de CMV por produto (§6, escolha declarada).
- Aprovação por segunda pessoa, salvo se o F-EV-5 mandar.
- Correção das lacunas `a5c1`, `8d5b`, `d3aa`, `0ade`, `448f` e `d3b8`.
- Relatório de Livro de Inventário (registro de inventário para o SPED).

## 3. Contratos (esboço Zod)

```ts
const AdjustmentKind = z.enum(['OPENING', 'VALUATION', 'COUNT', 'LOSS', 'CONSUMPTION']);
const AdjustmentStatus = z.enum(['DRAFT', 'APPLYING', 'APPLIED', 'REVERSING', 'REVERSED']);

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
  reason: z.enum(['quebra', 'vencimento', 'furto', 'outro']).optional(),  // LOSS
  hasProof: z.boolean().optional(),         // LOSS: laudo/certificado (quebra, vencimento) ou queixa/inquérito (furto)
  destination: z.string().optional(),       // CONSUMPTION: valores fechados só depois do F-EV-3 (c)
  note: z.string().max(280).optional(),
  apply: z.boolean().default(true),         // false só para COUNT em rascunho
  lines: z.array(AdjustmentLine).min(1).max(500),
}).strict().superRefine(/* campos obrigatórios por kind; productRef único */);

const StockAdjustmentResponse = z.object({
  id: z.string(), kind: AdjustmentKind, status: AdjustmentStatus,
  occurredOn: z.string(), entryId: z.string().nullable(), totalValueCents: z.number().int(),
  blockedReason: z.string().nullable(),     // PHYSICAL_BLOCKED, ACCOUNTING_PERIOD_NOT_OPEN…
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
// GET /inventory: { items, total, ledgerDifferenceCents } — saldo(1.1.3.01) − Σ totalValueCents da unidade.

const UnvaluedItem = z.object({
  productRef: z.string(), physicalQty: z.number().int(), pendingSoldQty: z.number().int(),
  valuedQty: z.number().int(), unvaluedQty: z.number().int().positive(),
});
```

Rotas (todas em `routes/accounting.ts`, sob `/:unitId`, Route → Controller → Service → Repository):

| Rota | Serviço | Quem pode |
|---|---|---|
| `GET /inventory` | `InventoryService.listInventory` | `canReadInventory` |
| `GET /inventory/unvalued` | `StockAdjustmentService.listUnvalued` | `canReadInventory` |
| `POST /inventory/adjustments` | `StockAdjustmentService.create` | `canManageInventory` |
| `POST /inventory/adjustments/:id/apply` | `…apply` (contagem em rascunho, ou retomar `APPLYING`) | `canManageInventory` |
| `POST /inventory/adjustments/:id/abort` | `…abort` (`APPLYING` bloqueado → `REVERSING`) | `canManageInventory` |
| `POST /inventory/adjustments/:id/reverse` | `…reverse` (inicia ou retoma) | `canManageInventory` |
| `GET /inventory/adjustments`, `GET …/:id` | `…list`, `…get` | `canReadInventory` |

### Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | Item sem ajuste nenhum segue valendo. Produto de venda com físico ou venda pendente e sem subrazão aparece em `unvalued`. Movimento `ADJUSTMENT` nunca existiu antes: não há dado antigo desse tipo |
| Repetição | Mesmo `adjustmentId` e mesmo corpo: devolve o ajuste existente (200) e, se estiver em `APPLYING`, retoma. Mesmo `adjustmentId` e corpo diferente: 409 `ADJUSTMENT_ID_REUSED`. `reverse` repetido: retoma ou devolve o `REVERSED` |
| Concorrência | Duas saídas: o CAS decide; a perdedora recebe 409 antes de gravar intenção (checagem) ou, se a corrida for depois da checagem, fica `APPLYING` bloqueada no primeiro passo, sem efeito, e o operador desiste. Aplicar a mesma contagem duas vezes: a troca `DRAFT → APPLYING` é condicional (`updateMany where status = 'DRAFT'`), uma vence. Resto de execução anterior: o reconcile retoma pela intenção gravada |
| Mudança entre a checagem e o passo | Período fecha ou reserva sobe depois da checagem: o passo recusa, o ajuste fica em `APPLYING` (ou `REVERSING`) com `blockedReason`, os passos anteriores ficam feitos e a diferença aparece no tie-out. Saídas: "tentar de novo" quando a causa sumir, ou "desistir" (só de `APPLYING`). Um `REVERSING` bloqueado só anda para a frente |
| Uso errado | Campo faltando ou a mais: 400 com o campo. `id` que não existe ou de outra unidade: 404. Estado errado (estornar rascunho, desistir de `APPLIED`): 409 `INVALID_STATE` |
| Quem pode | `canManageInventory` para escrever, `canReadInventory` para ler. Hoje as duas aceitam qualquer usuário autenticado do escopo (`AccountingPolicy.ts:109-115`); o limite real é a resolução do `AccountingScope`. Ver F-EV-5 |
| Contagem | Até 500 linhas por ajuste; a 501ª responde 400 e nada entra. Não há limite de ajustes por dia |
| Limite que recusa × só impresso | 500 linhas recusa. `MAX_CENTS` recusa. O tempo do critério não funcional é alvo de teste, não recusa |
| Efeito ao lado | Quem grava cada coisa: `StockAdjustmentService` → `StockAdjustment*`; `InventoryService` → `InventoryItem`/`StockMovement`; `PostingService` → lançamento; `PhysicalStockSync` (ou serviço irmão pelas mesmas portas) → linha em `stockMovements`, e o plugin aplica o saldo |
| Formato gravado | `StockMovement.sourceType = 'inventory.adjustment'`, `sourceId = adjustmentId` (estorno: `adjustmentId:reversal`). Lançamento com `sourceType = 'inventory.adjustment'`, `sourceId = adjustmentId`. Linha física com `detailKey = 'ACCOUNTING_ADJUST:<adjustmentId>:<productRef>'` (estorno: sufixo `:R`) |

## 4. Dado que já existe e como reverter

- **Cliente que carregou por "Ajuste".** Nada é migrado sozinho: custo ninguém sabe além do dono. A tela lista o que
  está sem valor, contando o que já foi vendido (EV-7, EV-18). O operador informa o custo. As vendas antigas sem CMV
  entram na passada seguinte do reconcile, pelo custo informado. Se a venda é de período já fechado, a pendência fica
  com o motivo "período fechado" e vai ao fechamento assistido: este BRIEF não reabre período.
- **Perdas e usos internos já registrados só no físico.** O físico já desceu e o subrazão nunca subiu por eles: não
  há valor a baixar. Nada a fazer.
- **Reverter o código:** `git revert` do squash. A migration é aditiva: as duas tabelas ficam órfãs. Lançamentos e
  movimentos já feitos **não voltam** com o revert; cada ajuste aplicado se desfaz por estorno (EV-11) antes.

## 5. Testes-guarda (falham antes da mudança)

1. Estoque inicial de 10 unidades com custo, venda de 2 finalizada: existe `sale.cogs` e o subrazão desce. Hoje falha
   com "Estoque insuficiente" (`InventoryService.ts:238`).
2. Venda com um produto valorado e um sem valor: a pendência nomeia o produto. Hoje o motivo é texto livre com `FAILED`.
3. Perda de 3 unidades: `1.1.3.01` desce pelo custo médio. Hoje a conta não muda.
4. `GET /accounting/:unitId/inventory` responde 200. Hoje é 404.

## 6. Forks e escolhas

### Forks do dono — todos `PENDENTE`

| Fork | Pergunta | Opções | Recomendada | Fonte |
|---|---|---|---|---|
| **F-EV-1** (lei/contábil) | Contra qual conta entra o estoque inicial e a valoração? | (a) nunca lança: grava só o subrazão e mostra `ledgerDifferenceCents`; o valor chega ao razão pelo balanço de abertura importado · (b) lança contra `2.3.1.01 Lucros ou Prejuízos Acumulados` · (c) lança contra conta nova de abertura, zerada quando o balanço entrar | **(a)**: não cria patrimônio sem origem. Custo: sem balanço de abertura, a conta `1.1.3.01` não fecha com o subrazão, e o CMV de cada venda a deixa com saldo credor, até o contador importar. A tela mostra a diferença. Se o dono quer fechar sem contador, é (c) | Dossiê §4.1; a norma geral (NBC TG 16) não está no acervo. **Pergunta ao contador** |
| **F-EV-2** (lei/contábil) | Sobra de contagem credita o quê? Falta debita o quê? | (a) as duas no CMV `4.2` · (b) falta em folha nova de perda; sobra em outra receita | **(a)** para falta dentro do "razoável" (RIR art. 303, I); sobra depende do contador | Dossiê §4.2 e §4.3 |
| **F-EV-3** (lei/contábil) | Saídas sem venda debitam o quê? **(parte a)** quebra e vencimento · **(parte b)** furto · **(parte c)** uso interno | (a1) tudo em `4.2` · (a2) com laudo ou "razoável" em `4.2`; sem laudo em folha nova **`4.10 Perdas de Estoque`**, indedutível no Lucro Real. (b1) furto em `4.10`: dedutível com queixa ou inquérito, indedutível sem · (b2) furto sempre indedutível. (c1) usado em serviço em `4.7`, uso da casa em `4.1` · (c2) tudo em `4.1` | **(a2)**, **(b1)** e, para o consumo, **não lançar até o contador responder**; a proposta a levar a ele é (c1), por analogia com a decisão de 21/11 sobre insumo (`ChartOfAccountsFixture.ts:128-131`) | RIR/2018 arts. 303 e 376 [D01]; dossiê §4.3, §4.5 e §4.6. Folha nova pede linha de DRE e código referencial: contador |
| **F-EV-5** (produto) | Quem aplica ajuste com valor? | (a) quem já movimenta estoque, com trilha de auditoria · (b) (a) e, acima de um valor, segunda pessoa aprova | **(a)**. O fluxo contar → aplicar e o conflito vêm do Odoo (`RESPONDIDO — D-2026-12-03-ODOO` para o fluxo). A segunda pessoa o Odoo Community não tem no trecho lido (`inferido`: não varri `views/` nem `wizard/`) | `stock_quant.py:473-489` |
| **F-EV-6** (arquitetura) | Onde barrar a movimentação manual de produto de venda, que muda o físico sem mudar o valor? | (a) só na tela: o modal chama as rotas novas; a API genérica da tabela continua aceitando, e a lista "sem valor" acusa · (b) no plugin, **entrada**: recusa `In` manual (sem `isSystem`) de produto com `usageType` `Sale` ou `Both`, com a mensagem apontando o estoque inicial; uso interno segue manual · (c) (b) e também a **saída** manual desses produtos, apontando perda e uso interno | **(c)**. O plugin lê `usageType` na própria tabela de produtos (`SelectPresets.ts:69-76`): é tabela dinâmica validando tabela dinâmica, sem serviço Prisma no motor, e já há precedente de recusa (`StockMovementsApplyPlugin.ts:52-54`). Fecha o buraco também para quem chama a API. Custo: produto `Both` passa a ser tratado como mercadoria com valor | `StockMovementsApplyPlugin.ts:47-54`; `ProductModule.ts:37` |

A folha `4.10` é o próximo código livre: `4.1` a `4.4`, `4.6` e `4.7` estão no plano canônico
(`ChartOfAccountsFixture.ts:107-131`), `4.5` é dos kits (`conteudoFiscalCanonico.ts:20-21`, `:79`), **`4.8` está
reservada para `Perdas com Créditos de Clientes`** (F-VR-14, `PRE-ADR-VENDA-RECEBIVEL`, #1735) e `4.9.x` aparece como
tributos sobre o lucro em planos de teste (`legalParamsRecalc.integration.test.ts:30-31`). Perda de estoque e perda de
crédito **não podem dividir o código**. `4.10` não cai sob `4.1`: a hierarquia compara com ponto
(`ChartOfAccountsFixture.ts:220`). O implementador confere de novo na hora, com os PRE-ADRs abertos.

### Escolhas tomadas (rotina ou decisão vigente; não são fork)

- **Um lançamento de CMV por venda** (era o F-EV-4). É o D2 vigente do ADR de julho (linhas 133-142) e a chave
  gravada hoje (`SaleCogsMapper.ts:30-62`). A venda com produto sem valor espera inteira, com pendência que nomeia o
  produto (EV-3) e saída pela tela (EV-7). Um lançamento por produto mudaria chave gravada e o estorno da devolução.
- **Ordem dos passos** subrazão → razão → físico, com intenção persistida. Molde do `driveCancelling`.
- **`VALUATION` não mexe no físico**; `OPENING` recusa físico maior que zero.

**Consulta ao Odoo (parte de produto do F-EV-5 e do item EV-8)**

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
3. Limite do "razoável" do art. 303, I, e conta da perda sem laudo (F-EV-3 a).
4. Conta do furto com e sem queixa (F-EV-3 b; RIR art. 376).
5. Conta do uso interno de mercadoria (F-EV-3 c). O dossiê não achou norma: é pergunta, não regra.
6. Código referencial e linha de DRE de qualquer folha nova.
7. ICMS e documento fiscal da perda e do consumo em SP. Não pesquisado. Lacuna `L-20261222-125313-5e45`.

**O que sai sem o contador:** EV-1 a EV-5, EV-11 a EV-13, EV-15 e EV-16; e EV-6 (estoque inicial) e EV-7
(valoração) **só se o F-EV-1 for (a)**, em que nada lança. EV-8, EV-9 e EV-10 esperam os itens 2 a 6.

## 8. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** NBC TG 16 (CPC 16) não está no acervo. Não baixei de fonte oficial.
- **Insumo ausente:** não abri a consulta com que `reconcileSaleCogs` acha venda finalizada sem `sale.cogs`. O EV-7
  reusa essa consulta para o "vendido com CMV pendente"; o implementador confirma que ela dá quantidade por produto.
- **Insumo ausente:** não confirmei se as linhas que a venda e a devolução gravam em `stockMovements` levam
  `isSystem`. O EV-14 (opção b ou c) depende disso; se não levarem, os motivos `SALE` e `RETURN` ficam isentos.
- **Insumo ausente:** não abri `TieOutDiagnosticService` além da linha 128.
- **Vizinhas (não corrigidas aqui):**
  - `d3b8` (`InventoryRepository.ts:162`, `inferido`): o CAS só confere quantidade, e um estorno pode deixar o valor
    negativo. **Dependência do EV-11**: o estorno de ajuste precisa do CAS por valor. Se a correção dela entrar antes,
    o EV-11 reusa; se não, o EV-11 traz o CAS por valor só para o caminho dele e cita a lacuna.
  - `8d5b`: a linha física do ajuste passa pelo mesmo caminho fora da transação. O ajuste herda o risco até ela fechar.
  - `d3aa`: mexe no mesmo plugin que EV-13 e EV-14. Não rodar em paralelo.
  - `0ade` e `448f`: produto sem linha de estoque na unidade. A checagem (EV-5) recusa com 400 `PRODUCT_UNIT_MISSING`.
  - `a5c1`: a baixa dupla é do físico. O subrazão já é idempotente por `saleId` (`InventoryService.ts:241-250`).
- **Achados registrados na caixa:** `L-20261222-125313-5e45` (ICMS da perda e do consumo) e, G5,
  `L-20261222-125315-48d2` (bloco duplicado no plugin).

## 9. Transferência entre unidades: fatia seguinte

1. O item valorado é por unidade (`@@unique([userId, unitId, productRef])`, `schema.prisma:1591`) e o escopo contábil
   é por unidade. Transferir são dois movimentos em dois escopos, e hoje não há transação que cruze unidades.
2. Com unidades de CNPJ diferente, transferência pede nota e ICMS. É assunto fiscal, com pesquisa própria.
3. As lacunas `0ade` e `448f` mostram que o produto por unidade ainda falha no físico. Transferir sobre isso espalha o erro.

Vira BRIEF próprio depois deste, com ADR curto.

## 10. Fases e PRs

Nenhuma peça quebra a `main` sozinha: tudo é aditivo e a tela vem por último. Não precisa de `integration/*`.

| PR | Itens | O que se testa junto | Onde a sessão fecha |
|---|---|---|---|
| **PR-1** subrazão | EV-1, EV-2, EV-3, EV-16 (parte) | ajuste ± no subrazão, lista com custo médio, pendência legível | handoff após os testes de integração do `InventoryService` |
| **PR-2** documento e entradas | EV-4, EV-5, EV-6, EV-7, EV-12 (só a retomada de `APPLYING`), EV-15, EV-16 | estoque inicial e valoração, da checagem ao `APPLIED`, com retomada | handoff após o critério 5 |
| **PR-3** saídas e estorno | EV-8, EV-9, EV-10, EV-11, EV-12 (`REVERSING` e "desistir"), EV-13 | contagem, perda, consumo, estorno, guarda das linhas do ajuste | handoff após o critério 15 |
| **PR-4** tela e recusa manual | EV-14, EV-17 a EV-23 | as telas contra a API; a recusa no plugin entra com o modal novo | fecha o BRIEF |

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | critérios 14 e a parte de subrazão do 6 e do 9 | `cd server && npx jest src/features/accounting/services/__tests__/InventoryService --selectProjects unit integration --runInBand` | `Σ StockMovement.valueCentsDelta = InventoryItem.totalValueCents`; `qtyOnHand ≥ 0` e `totalValueCents ≥ 0`; nenhum float na valoração; `recordSaleCogs` segue idempotente por `saleId` |
| PR-2 | critérios 1 a 5, 8, 10, 16 e 17 | `cd server && npx jest src/features/accounting/services/__tests__/StockAdjustment --selectProjects integration --runInBand` e `npm run check:arch` | intenção gravada antes de qualquer efeito; nenhuma checagem falha deixa linha gravada; `ledgerDifferenceCents` muda só como o F-EV-1 ratificado manda (em (a), desce o valor do ajuste; em (b)/(c), não muda); `OPENING` nunca soma a físico existente; nenhum import de `features/accounting` dentro de `features/dynamicTables`; `DynamicTableService.ts` sem diff |
| PR-3 | critérios 6, 7, 9, 11, 12, 13, 15 e os três de checklist do servidor | o mesmo do PR-2, mais `npx jest src/features/dynamicTables/rules/__tests__/plugins.integration.test.ts --selectProjects integration --runInBand` | estorno ao valor original, nunca ao custo médio corrente; nenhum ajuste fica em `APPLYING` ou `REVERSING` sem pendência legível; `LOSS`/`CONSUMPTION` sem `saleId`; linha `ACCOUNTING_ADJUST:` imutável sem `isSystem`; folha `4.10` não colide com `4.8` |
| PR-4 | checklist de tela e, com o EV-14, entrada e saída manual de produto de venda recusadas e as de uso interno aceitas | `cd my-app && npx vitest run features/dashboard/category-views/inventory`, `npx tsc --noEmit` e, com o EV-14, o teste de integração dos plugins | linha gravada com `isSystem` (compra, ajuste, venda) continua passando; paridade `pt`/`en`; quatro estados em cada tela; nenhum cálculo de dinheiro em float gravado (margem é só exibição) |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-subrazao` |
| Destino | `main` |
| Sobreposição | devolução E1 (lê `InventoryService.ts`; não edita os mesmos métodos). Conferir PRs abertos antes de abrir |
| Dependências | ADR ratificado; nenhum fork |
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
| Tamanho | cerca de 15 arquivos, 800 linhas. Se passar, a retomada do EV-12 sai para PR próprio, logo depois. Até o PR-3, um `APPLYING` bloqueado só tem "tentar de novo": "desistir" depende do estorno |
| Aprovação | revisor: dinheiro e migration |
| Depois de pronto | Estoque inicial e valoração funcionam pela API. Rodar a migration antes do código |
| Se der errado | `git revert`; as duas tabelas ficam órfãs; ajustes aplicados se desfazem por estorno (só existe a partir do PR-3: até lá, lançamento manual de estorno) |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-saidas` |
| Destino | `main` |
| Sobreposição | correção da `d3aa` e da `d3b8` (`StockMovementsApplyPlugin.ts`, `InventoryRepository.ts`); #1735 (folha `4.8`) |
| Dependências | espera o PR-2; F-EV-2, F-EV-3 e F-EV-5 ratificados; resposta do contador |
| Tamanho | cerca de 13 arquivos, 750 linhas. Se passar, o EV-13 (plugin) sai para PR próprio |
| Aprovação | revisor: dinheiro, lei e plano de contas |
| Depois de pronto | Contagem, perda, uso interno e estorno funcionam pela API |
| Se der errado | `git revert`; folha nova do plano de contas, se criada, fica no banco sem uso |

**PR-4**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-tela` |
| Destino | `main` |
| Sobreposição | PRs que editem `my-app/features/dashboard/category-views/inventory/**`; correção da `d3aa` (mesmo plugin, pelo EV-14) |
| Dependências | espera o PR-3; F-EV-6 ratificado. O EV-14 (recusa no plugin, se F-EV-6 = b ou c) entra **neste PR**, junto do modal novo: sem a tela nova, o modal antigo receberia recusa |
| Tamanho | cerca de 14 arquivos, 800 linhas. Se passar, a contagem (EV-20) sai para PR próprio |
| Aprovação | verde; com o EV-14 dentro, revisor |
| Depois de pronto | O operador vê custo, valor e margem, e resolve "sem valor" na tela. Com F-EV-6 (b) ou (c), a movimentação manual de produto de venda passa a ser recusada |
| Se der errado | `git revert`; a API continua |

## 11. Dependências de merge

- `ADR-INCR-INVENTORY-AJUSTE` ratificado · antes · de qualquer PR: é ele que reabre F-INV2 e F-INV7.
- PR-1 · antes · do PR-2: sem `applyAdjustment` o documento não tem o que chamar.
- PR-2 · antes · do PR-3: o estorno e as saídas leem o documento.
- PR-3 · antes · do PR-4: a tela chamaria rota que não existe.
- EV-14 (recusa no plugin) · junto · do modal novo (EV-21): antes dele, o modal antigo quebraria.
- Correção da `d3aa` · antes ou depois, nunca junto · do PR-3 e do PR-4: mesmo arquivo de plugin.
- Correção da `d3b8` · antes · do EV-11, de preferência: senão o PR-3 traz o CAS por valor.
- #1735 (`4.8`) · sem ordem · mas o PR-3 não usa `4.8`.
- Devolução E1 · sem ordem · mas não editar `reverseStockForSale` aqui.
- `BE-INCR-IMPORTACAO-PLANILHA` PR-4 (estoque por planilha) · logo depois · do PR-2 deste: chama o `OPENING`.

## 12. Write-set

- **PR-1:** `server/src/features/accounting/services/InventoryService.ts`, `…/services/IInventoryService.ts`,
  `…/repositories/InventoryRepository.ts`, `…/repositories/IInventoryRepository.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`, `…/services/__tests__/InventoryService*.test.ts`,
  `server/src/controllers/accounting/inventoryController.ts` (novo), `server/src/routes/accounting.ts`.
- **PR-2:** `server/prisma/schema.prisma`, `server/prisma/migrations/*_stock_adjustment/**`,
  `server/src/features/accounting/models/StockAdjustment.model.ts`, `…/dtos/StockAdjustmentDto.ts`,
  `…/repositories/StockAdjustmentRepository.ts` (e interface), `…/services/StockAdjustmentService.ts`,
  `…/domain/mappers/StockAdjustmentMapper.ts`, `…/services/PhysicalStockSync.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/controllers/accounting/inventoryController.ts`,
  `server/src/routes/accounting.ts`.
- **PR-3:** os serviços e DTOs do PR-2, `…/repositories/InventoryRepository.ts`, `…/fixtures/ChartOfAccountsFixture.ts`
  e `StatementMappingFixture` (só se houver folha nova),
  `server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts`.
- **PR-4:** `my-app/features/dashboard/category-views/inventory/**`, `my-app/lib/services/inventory.service.ts`
  (novo), `my-app/public/locales/pt/inventory_view.json`, `my-app/public/locales/en/inventory_view.json` e, com o
  EV-14, `server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/docs/docs.paths.ts`,
  `server/src/routes/accounting.ts`, `auditCanonical.ts`. Caminhos de `docs.paths.ts`, do controller e do
  `auditCanonical.ts`: `assumido`; o implementador confirma pelo `GENERATION_CONTRACTS.md`.
- Quando o ADR for ratificado, o nó nasce em `docs/plano/nos/` com este write-set no frontmatter.

## 13. Frase de `executa`

> Ratifico o ADR-INCR-INVENTORY-AJUSTE e os forks F-EV-1 (…), F-EV-2 (…), F-EV-3 (a…, b…, c…), F-EV-5 (a) e
> F-EV-6 (c). Executa o BE-INCR-ESTOQUE-COM-VALOR, PR-1 a PR-4, nessa ordem.

Para começar sem o contador: "Ratifico o ADR-INCR-INVENTORY-AJUSTE. Executa só o PR-1 do BE-INCR-ESTOQUE-COM-VALOR."

## 14. Correções da revisão (rodada 1)

| Achado | O que mudou |
|---|---|
| A1 | "Sem valor" soma o vendido com CMV pendente; produto esgotado aparece (EV-7, critérios 3 e 4) |
| A2 | `OPENING` recusa físico maior que zero e aponta a valoração (EV-6, critério 5) |
| A3 | Intenção persistida (`APPLYING`, `REVERSING`) e rotinas de retomada; reconcile refaz as duas (EV-4, EV-12, critério 13) |
| A4 | Checagem de reserva e de saldo antes do primeiro efeito; mudança no meio vira pendência com "desistir" (EV-5, bordas, critérios 11 e 12) |
| A5 | Uso interno voltou a ser pergunta ao contador; não sai sem resposta (EV-10, F-EV-3 c, §7) |
| A6 | Furto segue o RIR art. 376: queixa ou inquérito, não laudo (EV-9, F-EV-3 b) |
| A7 | F-EV-6 refeito com `usageType`; a recomendada passou a ser barrar no plugin, entrada e saída |
| A8 | Nó retirado; rastro no BRIEF e nas lacunas |
| Coordenador | Folha de perda de estoque é `4.10`; `4.8` é da perda de crédito (#1735) |
| Coordenador | Invariante do PR-2 reescrito para valer nas três opções do F-EV-1 |
| Coordenador | EV-11 cita a `d3b8` como dependência |
| Forks | F-EV-4 saiu: é o D2 vigente, declarado em "Escolhas tomadas" |
