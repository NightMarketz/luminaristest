# BE-INCR-ESTOQUE-COM-VALOR — carga inicial, contagem e perda de mercadoria, com lançamento (BRIEF)

> **Verdade:** hoje só a compra pelo Contas a Pagar dá valor ao estoque; quem carrega a prateleira por "Ajuste" vende sem custo e não tem como consertar.
> **Risco:** contagem, perda e uso interno dependem do contador (§7) e ficam nos dois últimos PRs; a conta provisória sai antes dele e pode mudar de nome (F-EV-8).

> Sessão `sessao-planejamento`, 22/12/2026, 3ª escrita. As duas anteriores reprovaram porque afirmavam código não aberto.
> Aqui toda afirmação sobre o código de hoje leva `arquivo:linha` aberto nesta sessão; o que não abri está em §8, "Insumo ausente".
> Servidor e tela no mesmo BRIEF (regra da rodada [[D-2026-12-22-LIDER-DE-MERCADO]]). Nó: [[ESTOQUE-COM-VALOR]].
> [ADR-INCR-INVENTORY-AJUSTE](../adr/ADR-INCR-INVENTORY-AJUSTE.md) ratificado e **`executa`** do dono, chat, 23/12/2026:
> "Aprovo os dois", em resposta a "Aprova a decisão do ajuste de estoque e o código dela, sem merge?" (PR-1 a PR-6, com o PR-3b; PR-7 e PR-8 esperam o contador, §13).

## Resumo para o dono

1. Passa a existir "tenho 10 unidades e cada uma custou R$ 12": carga inicial com custo, que **lança** no estoque contra uma conta provisória de abertura (sua resposta ao F-EV-1).
2. Quem já carregou por "Ajuste" ganha a lista "estoque sem valor" e informa o custo ali. As vendas paradas sem custo são resolvidas na mesma hora, inclusive as antigas.
3. O sistema não conta em dobro: se o balanço de abertura já trouxe o estoque, a carga entra só no controle de estoque; se ele chegar depois, o sistema lança sozinho o ajuste, identificado como dele (F-EV-7).
4. Entrada manual de produto de venda deixa de existir, na tela e na API. Editar e apagar movimento também (sua resposta ao F-EV-6).
5. Estoque por planilha entra aqui (saiu do BRIEF da planilha).
6. Contagem, perda, furto e uso interno ficam para os dois últimos PRs: as contas dependem do contador (§7).
7. Nada mais espera decisão sua (ADR e `executa` dados em 23/12/2026, §13). Transferência entre unidades não entra.

## 0. Contexto fixo

- **Item a planejar:** lacunas `L-20261222-123505-404d` (defeito), `L-20261222-123506-31a3` (função) e
  `L-20261222-133815-eeeb` (estoque por planilha, sem BRIEF).
- **Autorização:** dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)"; onda 1, "Buscar defeitos e
  features importantes nos módulos de produto e vendas" e "Importação por planilha"; 5º questionário, F-EV-6: "Barrar
  entrada e saída (Recomendado)"; 6º questionário, F-EV-1: "Lançar no estoque (Recomendado)"; 9º questionário,
  F-EV-7: "Compensar sozinho (Recomendado)", e F-EV-8, item 7 de "Aceitar as 8 (Recomendado)". **Cobre exatamente o
  item?** Cobre o BRIEF e o ADR `Proposed`. Não cobre código: cada PR pede `executa`. O `executa` veio em
  23/12/2026 (cabeçalho).
- **Insumos abertos nesta sessão:** `InventoryService.ts:40-623`; `InventoryRepository.ts:60-197`; `PhysicalStockSync.ts:1-195`;
  `StockMovementsApplyPlugin.ts:1-181`; `accountingSyncReconcile.job.ts:1102-1223`, `:1822-1916`, `:1960-2009`, `:2154-2193`,
  `:2440-2509`, `:2600-2659`; `ReconcilePendingService.ts:1-127`; `TieOutDiagnosticService.ts:143-172` e busca nas linhas 223-284;
  `PayableService.ts:1000-1035`, `:1040-1135`; `SeedInventory.ts:50-140`; `stockSync.ts:120-165` e busca nas linhas 201-251;
  `DataExchangeImportService.ts:240-262`, `:291-346`, `:392-440`; `ProductModule.ts:60-100`; `GovernanceEngine.ts:15-26`;
  `tenantMemberGate.ts:1-100`; `AccountingPolicy.ts:104-116`; `insumoStockCountController.ts:1-20`; `schema.prisma:1576-1619`,
  `:2774-2792`; `ChartOfAccountsFixture.ts` (busca de códigos e `:210-224`); `PeriodService.ts:150-176`;
  `ADR-INCR-AP-accounts-payable.md:128-138`; dossiê legal
  [`estoque-inicial-perda-consumo`](../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md), com os arts. 301,
  303, 305 e 376 do RIR/2018 e os arts. 183 e 187 da Lei 6.404 conferidos no texto; ERPNext `frappe/erpnext@d22758970`,
  `journal_entry.py:395-412`; Odoo `odoo/odoo@6f8e8e4`, `addons/account/models/company.py` (fechamento do estoque).
- **Nós vizinhos:** `BE-INCR-INSUMO-INVENTARIO-PERIODICO` (insumo de serviço, rota `routes/accounting.ts:507-508`; não
  muda); `BE-INCR-INVENTORY-TIEOUT` (o diagnóstico que este BRIEF reusa); `BE-INCR-IMPORTACAO-PLANILHA` (§13 dele manda o
  estoque por planilha para cá); `PRE-ADR-VENDA-RECEBIVEL` (folha `4.8`); `PRE-ADR-FECHAMENTO-ASSISTIDO` (mês fechado).

## 1. O que o código faz hoje (`verificado`: linha aberta nesta sessão)

| Fato | Onde |
|---|---|
| A movimentação manual só soma em `productUnits.stock`; não chama serviço contábil | `StockMovementsApplyPlugin.ts:87-99` |
| Entrada manual com motivo "Compra" é recusada; "Ajuste" passa | `StockMovementsApplyPlugin.ts:52-54` |
| Editar e apagar movimento mudam o físico; não olham `isSystem`, `detailKey` nem o produto | `StockMovementsApplyPlugin.ts:101-149` |
| A venda grava o físico e a linha de movimento direto pelo repositório; o plugin de movimentação não roda para ela | `stockSync.ts:149-159`, `:233-251` |
| `stock` é `readOnly`, e a guarda só roda na edição; criar linha `productUnits` com `stock` não é conferido | `ProductModule.ts:82`; `DynamicTableService.ts:796` (única chamada de `assertReadOnly`); `:577-616` |
| O seed de desenvolvimento carrega o estoque por `In`/`Adjustment` pela API | `SeedInventory.ts:70-80` |
| `receiveStock` grava só o subrazão, com transação própria; nunca lança no razão | `InventoryService.ts:67-68`, `:141-205` |
| `listInventory` existe no serviço e não tem rota; a única rota de estoque é a contagem de insumo | `InventoryService.ts:105-114`; `routes/accounting.ts:507-508` |
| Produto sem item valorado derruba o CMV da venda inteira, dentro de uma transação | `InventoryService.ts:233-239` |
| O reconcile grava a pendência do CMV sempre como `FAILED` | `accountingSyncReconcile.job.ts:1198-1217` |
| A passada do CMV lista só venda alterada desde a marca d'água | `accountingSyncReconcile.job.ts:1984`, `:2162-2172` |
| Venda antiga só é retomada pela bandeja: `rescan` → `retryOneReconcilePendingItem`, caso `sale.cogs` | `ReconcilePendingService.ts:68-126`; `accountingSyncReconcile.job.ts:2615-2636` |
| Essa retomada não confere se a venda ainda está `Finalized` (lacuna `L-20261222-144336-fb39`) | `accountingSyncReconcile.job.ts:2615-2636` |
| Baixa do subrazão e lançamento do CMV são commits separados | `InventoryService.ts:69-73`; `accountingSyncReconcile.job.ts:1173-1194` |
| O CAS de baixa confere só quantidade; o valor pode ficar negativo no estorno de compra | `InventoryRepository.ts:162-173`; `InventoryService.ts:467-474` |
| A linha física do Contas a Pagar é idempotente por leitura antes da escrita; a corrida está declarada no arquivo | `PhysicalStockSync.ts:25-28`, `:91-97` |
| Quantidade do subrazão é inteira | `schema.prisma:1583`; `InventoryService.ts:612-616` |
| Conta de controle `1.1.3.01`; `4.2` é o CMV; não há conta de perda de estoque nem de abertura | `ChartOfAccountsFixture.ts:47`, `:77-84`, `:107-131`, `:256` |
| O tie-out de estoque existe: `saldo(1.1.3.01) − Σ totalValueCents` | `TieOutDiagnosticService.ts:223-240`, `:276`; `routes/accounting.ts:273` |
| O balanço de abertura importado é um lançamento com `sourceType = 'ACCOUNTING_OPENING_BALANCE_IMPORT'` | `DataExchangeImportService.ts:291-318` |
| Política de estoque aceita qualquer ator do escopo; `/api/accounting` e `/api/dynamic-tables` são `só dono` | `AccountingPolicy.ts:109-115`; `tenantMemberGate.ts:31`, `:63`, `:81` |
| Rotas contábeis recebem `unitId` no corpo ou na consulta e resolvem o escopo no controller | `insumoStockCountController.ts:7-14` |
| Motivos do movimento físico: `Purchase`, `Sale`, `Internal Use`, `Return`, `Adjustment`, `SALE`, `RETURN` | `StockMovementsModule.ts:23` |
| O modal de movimentação oferece "Ajuste Manual" e "Uso Interno" e manda o custo como campo solto | `MovementModal.tsx:24`, `:141-146`, `:212-216` |

## 2. Checklist de comportamentos

Cada item vira um commit com o id no título (`EV-1`…).

**PR-1 — subrazão e leitura**

- **EV-1** — `InventoryRepository`: baixa com CAS por quantidade **e** valor (`qtyOnHand ≥ q` e `totalValueCents ≥ v`).
  `InventoryService.applyAdjustmentInTx(scope, tx, { productRef, qtyDelta, valueCents?, kind, sourceId, occurredAt })`:
  roda **dentro da transação de quem chama**. Entrada exige `valueCents`. Saída calcula o valor pelo custo médio com o
  `divHalfUp` do CMV (`InventoryService.ts:258`). Idempotente por leitura antes da escrita. Fecha a `d3b8` neste caminho.
- **EV-2** — `GET /api/accounting/inventory?unitId&page&limit`: por item, `qtyOnHand`, `totalValueCents`,
  `averageCostCents` (derivado, nunca gravado). No topo, `ledgerDifferenceCents` (a conta do tie-out) e
  `openingToClassifyCents` (saldo credor da conta provisória; `null` enquanto ela não existe).
- **EV-3** — CMV com produto sem valor: `recordSaleCogs` lança erro próprio com a lista dos `productRef`. A passada do
  CMV passa a usar `classifyBlockedSyncError` (`accountingSyncReconcile.job.ts:210`) e grava `STOCK_NOT_VALUED` com os
  produtos, ou `ACCOUNTING_PERIOD_NOT_OPEN`. O alfabeto de `ReconcilePendingDto.ts:16-37` ganha o código, com o teste-guarda dele.

**PR-2 — documento e entradas (sem rota)**

- **EV-4** — Modelos `StockAdjustment` e `StockAdjustmentLine`, migration aditiva, repositório com `tx` propagado.
  Estados `DRAFT` → `APPLYING` → `APPLIED` → `REVERSING` → `REVERSED`. Campos no §3.
- **EV-5** — **Aplicar = pré-cheques de leitura, depois uma transação.** Pré-cheques: período aberto na data; linha
  `productUnits` do produto na unidade (senão 400 `PRODUCT_UNIT_MISSING`); regras do tipo (EV-6, EV-7). A transação grava
  o ajuste em `APPLYING` (data, motivo e ator), as linhas, o `coveredCents`/`postCents` (EV-9) e o movimento do
  subrazão de **todas** as linhas (EV-1). Qualquer recusa desfaz tudo: não sobra intenção.
- **EV-6** — **Carga inicial** (`OPENING`): linhas `{ productRef, qty, unitCostCents }`. Só passa para produto de venda
  **sem físico** (`productUnits.stock = 0`), **sem entrada viva no subrazão** da unidade e sem venda sem custo (EV-7).
  Com físico: 400 `OPENING_NOT_ALLOWED`, motivo `HAS_PHYSICAL_STOCK`, e a mensagem aponta "dar valor ao que já existe".
  - **Sem entrada viva:** o item não existe, ou tem `qtyOnHand = 0`, `totalValueCents = 0` e, em cada `sourceType` de
    entrada, `Σ qtyDelta` de `INBOUND` mais `REVERSAL` igual a zero. Senão, motivo `HAS_STOCK_MOVEMENT`. O `REVERSAL` do
    ajuste leva o `sourceType` da entrada, como o da compra já faz (`InventoryService.ts:481-494`). O da venda leva a
    origem do custo, que nunca tem entrada.
  - **Efeito:** carga estornada, desistida ou desfeita pela planilha pode ser refeita com o valor certo. Produto comprado
    pelo Contas a Pagar e já esgotado segue recusado: o que chega depois é compra, não abertura.
  - **"Pode ser refeita" vale quando não há compra viva do produto.** Carga, depois compra pelo Contas a Pagar, depois
    estorno da carga: a carga nova recusa com `HAS_PHYSICAL_STOCK` (é o físico da compra) e a valoração responde
    `NOTHING_TO_VALUE` (a compra já tem valor). A regra fica assim. **Saída:** cancelar a compra, refazer a carga e lançar a
    compra de novo; a mensagem da recusa diz esse caminho. Só aponta "dar valor ao que já existe" quando há unidade sem
    valor (lacuna `c040`, revisão do #1801).
- **EV-7** — **Dar valor ao que já existe** (`VALUATION`) e `listUnvalued`. Por produto de venda:
  `sem valor = físico + vendido sem custo − qtyOnHand`, quando maior que zero. **"Vendido sem custo"** = quantidade do
  produto nas vendas da unidade com pendência `sale.cogs` aberta (`reconcile_pending_items`, índice `schema.prisma:2790`),
  ainda `Finalized`, **sem movimento `COGS`** daquele produto para a venda. Venda cujo subrazão já baixou não conta,
  mesmo sem lançamento (mês fechado). `VALUATION` valora no máximo essa quantidade e **não mexe no físico**.
- **EV-8** — **Passos depois da transação**, na ordem **físico → razão → retomada das vendas → fecho**, todos
  idempotentes. Físico: pelas portas `StockRowPort`/`StockRowWriterPort` (`PhysicalStockSync.ts:16-19`), com
  `ensureProductUnitRow` e leitura antes da escrita por `detailKey`. Razão: `StockAdjustmentMapper`, lançamento de
  `postCents` (nada, se zero). **Posse exclusiva:** só executa quem toma `leaseOwner`/`leaseUntil` por `updateMany`
  condicional; 120 s, renovada antes de cada linha física; sem renovação com menos de 30 s de folga, para.
- **EV-9** — **Conta provisória e guarda do dobro, sentido 1.** A conta de abertura (código e natureza: F-EV-8)
  nasce **só na unidade que lança uma carga**, com o código reservado ao sistema em todas; fora do plano padrão, ela não
  tira a cobertura do referencial de quem não usa a carga (*escolha da sessão, 23/12*; lacuna `40ea`).
  `I` = saldo devedor de `1.1.3.01` nos lançamentos `ACCOUNTING_OPENING_BALANCE_IMPORT` não estornados.
  **Cobertura de um ajuste** = `coveredCents` + compensações vivas − descobertos vivos (os dois são do EV-16; zero até o
  PR-3b), sempre entre zero e `valueCents`. `C` = Σ das coberturas dos ajustes em `APPLYING`, `APPLIED` ou `REVERSING`.
  Na transação do EV-5: `coveredCents = min(valor, max(0, I − C))`, `postCents = valor − coveredCents`. Sem as
  compensações em `C`, a segunda carga depois do balanço sairia coberta duas vezes.

**PR-3 — estorno, desistir, retomada e rotas**

- **EV-10** — **Estorno** (`APPLIED → REVERSING → REVERSED`). Pré-cheque: período aberto na data do estorno. Uma
  transação troca o estado e grava o `REVERSAL` de todas as linhas ao **valor original**. Estorno de entrada usa o CAS
  por quantidade e valor: faltou, 409 `REVERSAL_NEEDS_STOCK` ou `REVERSAL_NEEDS_VALUE`, com os produtos, e o ajuste
  **continua `APPLIED`**. Depois: contra-linha física, `reverseEntry` do lançamento, fecho.
  - **Sem resto.** Estorno ou desistência que deixaria um item com 0 unidade e valor diferente de zero é recusado: 409
    `REVERSAL_LEAVES_VALUE`, com os produtos, e o ajuste não muda de estado. Acontece quando outra entrada, a outro custo,
    entrou na média e parte já saiu. **Saída:** desfazer antes a venda ou a outra entrada. Decidido pela sessão, por
    delegação do dono (chat, 22/12/2026: "Decide os outros por mim"); lacuna `a4f2`.
  - **O físico também responde na transação.** Se a contra-linha deixaria o físico abaixo de zero ou do reservado por venda
    em aberto, é o mesmo 409 `REVERSAL_NEEDS_STOCK`. Sem isso, o ajuste ficaria preso em `REVERSING` por falta de saldo.
  - **Contra-linha só do que o ajuste gravou no físico.** `VALUATION` não gravou linha (EV-7): estornar não mexe no físico,
    e o produto volta à lista "sem valor". Na desistência (EV-11), só das linhas físicas que já existem.
  - **Pela porta certa:** lançamento de origem `inventory.adjustment`, `inventory.opening_overlap` ou
    `inventory.opening_uncovered` não se estorna pela rota comum: 409 `SUBLEDGER_OWNED_ENTRY`, a guarda que já existe para
    `ar.` e `ap.` (`PostingService.ts:634-645`). Os passos do ajuste passam pela porta interna `automaticWriter`.
- **EV-11** — **Desistir** (`APPLYING → REVERSING`). É a mesma transação do EV-10, sobre o que já foi feito. Se a
  entrada já foi consumida: 409 `ABORT_NEEDS_STOCK` e o ajuste **continua `APPLYING`**. Nunca fica preso em `REVERSING`
  por falta de saldo. Falta só de valor e resto sem unidade usam os códigos do EV-10.
- **EV-12** — **Tentar de novo** (`retry`): toma a posse e segue de onde parou. Aceita data nova **só** enquanto o
  lançamento não existe (troca condicional). `REVERSING` bloqueado no razão aceita data nova de estorno pela mesma regra.
  Em `APPLIED`, só há o que tentar quando a compensação do EV-16 está parada; sem ela, devolve o ajuste como está (200).
- **EV-13** — Reconcile: passada nova, por estado e não por marca d'água, que retoma todo ajuste em `APPLYING` ou
  `REVERSING` com mais de 5 minutos e sem posse viva. Passo bloqueado vira pendência `inventory.adjustment` com o
  motivo classificado, não `FAILED` cego.
- **EV-14** — **Retomada das vendas sem custo** (passo do EV-8). Para cada pendência `sale.cogs` aberta da unidade cuja
  venda tem produto do ajuste: confere que a venda segue `Finalized` e chama `ReconcilePendingService.rescan` com o id.
  Falha de uma venda não para as outras nem o fecho. É por isso que a venda antiga, fora da marca d'água, é retomada.
- **EV-15** — Rotas, controller, OpenAPI, snapshot de shape dos DTOs e auditoria (`inventory.adjustment_applied`,
  `inventory.adjustment_reversed`, `inventory.adjustment_aborted` na allowlist, no mesmo commit; sem nome de produto nem
  texto livre no payload).
- **EV-16** (PR-3b) — **Guarda do dobro, sentido 2**: balanço importado depois da carga (F-EV-7 a), estornado ou refeito.
  A importação entra como veio (`DataExchangeImportService.ts:291-318`, um lançamento só). Depois do commit dela, e em
  toda passada do reconcile, o sistema acerta a cobertura (`C`, EV-9) com o balanço (`I`), só em ajuste `APPLIED`:
  1. **`C > I`** (balanço estornado ou menor): estorna as compensações vivas, da mais nova para a mais antiga, até
     `C ≤ I` ou acabarem. Se ainda sobrar, a cobertura veio do sentido 1 e não há o que estornar: lança o **descoberto**,
     `D 1.1.3.01 / C PROV`, do ajuste mais novo ao mais antigo, `valor = min(cobertura do ajuste, C − I)`.
  2. **`C < I`** (balanço novo ou refeito): lança a **compensação**, `D PROV / C 1.1.3.01`, do ajuste mais antigo ao mais
     novo, `valor = min(valueCents − cobertura do ajuste, I − C)`. Balanço refeito depois de um descoberto cai aqui.
  - **Identidade:** `sourceType` `inventory.opening_overlap` (compensação) ou `inventory.opening_uncovered` (descoberto),
    `sourceId = '<id do ajuste>:<n>'`; `n` conta também as estornadas. Duas passadas juntas colidem no `@@unique` do
    lançamento; a que perde relê e recalcula.
  - **Data:** a mais nova entre a do ajuste e a do balanço (no descoberto, a do estorno do balanço). **Texto:** "Ajuste do
    sistema: estoque já contado na carga inicial" ou "Ajuste do sistema: o balanço que cobria este estoque foi
    estornado". A tela da importação e a da conta provisória mostram o valor e apontam o lançamento.
  - **Volta:** o estorno do ajuste (EV-10) estorna também as compensações e os descobertos dele, antes do fecho.
  - **Falha:** não desfaz a importação nem o estorno do balanço. Vira pendência `inventory.opening_overlap`, com o ajuste e
    o motivo (mês fechado: `ACCOUNTING_PERIOD_NOT_OPEN`), e o ajuste `APPLIED` mostra o mesmo motivo em `blockedReason`.
  - **Data nova:** `POST /inventory/adjustments/:id/retry` com `date` lança a compensação ou o descoberto parado **naquela
    data, na mesma chamada**; por isso a data não se guarda. Se recusar de novo, a pendência continua. A re-varredura da
    bandeja (`RescanReconcilePendingDto`) segue sem data: ela só repete com a data da regra.
  - Unidade sem ajuste: nenhuma consulta a mais além da que diz que não há ajuste.

**PR-4 — tela das entradas** (`my-app/features/dashboard/category-views/inventory/`)

- **EV-17** — Aba de estoque: colunas custo médio, valor total e margem (`(preço − custo médio) ÷ preço`, só exibição).
  Produto sem valor mostra "sem custo" com atalho para o EV-18. Faixa "falta o contador classificar: R$ X" quando
  `openingToClassifyCents > 0`.
- **EV-18** — Faixa "N produtos sem valor" e modal para informar o custo (`VALUATION`).
- **EV-19** — "Estoque inicial": modal com data e linhas produto, quantidade, custo unitário. Recusa por físico
  existente mostra o atalho para o EV-18.
- **EV-20** — Lista de ajustes: estado, valor, "estornar"; ajuste parado mostra o motivo e "tentar de novo", "trocar a
  data" e "desistir". Ajuste `APPLIED` com compensação parada mostra o motivo, "tentar de novo" e "trocar a data". Recusa 409 mostra os produtos que faltam.
- **EV-21** — Cada tela: vazio, carregando, erro com "tentar de novo", sem permissão. 375 px. Só teclado. Textos em
  `pt` e `en` (`public/locales/*/inventory_view.json`).

**PR-5 — barreira da movimentação manual (F-EV-6 c)**

- **EV-22** — Plugin de movimentação, sem `isSystem`: (i) linha com `detailKey` de prefixo `ACCOUNTING_` não muda nem
  some; (ii) produto com `usageType` `Sale` ou `Both` não aceita entrada manual; (iii) movimento de produto `Sale` ou
  `Both` não é editado nem apagado. Produto sem `usageType` gravado é tratado como de venda. A **saída** manual desses
  produtos só é barrada no PR-7, junto da perda: barrar antes deixaria a quebra sem registro.
- **EV-23** — Guarda de criação em `productUnits`: sem `isSystem`, `stock` diferente de zero é recusado. *Leitura da
  sessão, adotada por delegação do dono (22/12):* o dono disse "na tela e na API" sobre movimento; este é outro caminho de API para o mesmo efeito.
- **EV-24** — Seed de desenvolvimento: produto de venda passa a entrar pela carga inicial (rota do EV-15). Produto de
  uso interno segue como hoje. O modal de movimentação esconde "entrada" para produto de venda e aponta o estoque inicial.

**PR-6 — estoque por planilha** (era o IP-16 do BRIEF da planilha)

- **EV-25** — Tipo `estoque` na importação por planilha: colunas `sku_ou_codigo`, `quantidade`, `custo_unitario`; data
  no envio. Produto inexistente e produto com físico são erro de linha (mensagem do EV-6). A confirmação cria **um**
  `OPENING`, com `clientKey` derivado do job, até 500 linhas. Se o `OPENING` recusar na hora, o job fica `FAILED` com o
  motivo e nada entra. "Desfazer" (F-IP-2 a) estorna o ajuste; se recusar por consumo, o job lista os produtos.

**PR-7 e PR-8 — saídas (esperam o contador, §7)**

- **EV-26** — **Contagem** (`COUNT`): o operador informa a quantidade contada; o servidor guarda `systemQtyAtCount`.
  Se o saldo mudou entre contar e aplicar: 409 com as linhas (regra do Odoo, `stock_quant.py:230-235` e `:473-489`,
  `D-2026-12-03-ODOO`; lida na 1ª escrita, não reaberta aqui). Falta sai ao custo médio. **Sobra não lança** até o
  contador responder (dono, 22/12).
- **EV-27** — **Perda, quebra e furto** (`LOSS`): saída ao custo médio, motivo obrigatório. Quebra e vencimento guardam
  "tem laudo ou certificado de autoridade?" (RIR/2018 art. 303, II, alíneas a a c). Furto guarda "tem queixa ou
  inquérito?" (art. 376).
- **EV-28** — **Uso interno** (`CONSUMPTION`) de produto de venda: saída ao custo médio.
- **EV-29** — Barrar a saída manual de produto de venda no plugin, no mesmo PR do EV-27.
- **EV-30** — Telas de contagem, perda e uso interno, com os quatro estados do EV-21.

## Critérios de aceite (DoR)

Conta provisória escrita como `PROV`. Valores em reais; o banco guarda centavos.

1. **Dado** um produto de venda com físico zero, sem movimento no subrazão e sem balanço importado, **quando** o dono aplica carga inicial de 10 unidades a R$ 12,00 em período aberto, **então** o item tem `qtyOnHand = 10` e `totalValueCents = 12000`, há um `INBOUND` de `+12000`, `productUnits.stock = 10`, um lançamento `D 1.1.3.01 120,00 / C PROV 120,00`, `postCents = 12000`, `coveredCents = 0`, o ajuste está `APPLIED` e `ledgerDifferenceCents` não muda — *Verificação:* `*.integration.test.ts`
2. **Dado** o estado do critério 1, **quando** uma venda de 2 unidades é finalizada, **então** existe `sale.cogs` de `D 4.2 24,00 / C 1.1.3.01 24,00`, o subrazão fica com 8 unidades e `9600`, e o saldo de `1.1.3.01` é R$ 96,00 — *Verificação:* `*.acceptance.test.ts`
3. **Dado** um balanço de abertura já importado com `D 1.1.3.01 100,00`, **quando** o dono aplica carga inicial de 10 a R$ 12,00, **então** `coveredCents = 10000`, `postCents = 2000`, o lançamento é de R$ 20,00 e o saldo de `1.1.3.01` é R$ 120,00, igual ao subrazão; **e quando** aplica outra carga de 5 a R$ 10,00, **então** ela lança R$ 50,00 inteiros — *Verificação:* `*.integration.test.ts`
4. **Dado** um produto que recebeu 10 unidades por "Ajuste" manual, sem item valorado, com 2 vendidas e pendência `sale.cogs` (físico 8), **quando** o dono abre a lista "sem valor", **então** ela mostra 10; **e quando** aplica `VALUATION` de 10 a R$ 12,00, **então**, ao fim da mesma chamada, o físico segue 8, o subrazão tem 8 unidades e `9600`, existe `sale.cogs` de R$ 24,00 e a pendência está resolvida — *Verificação:* `*.integration.test.ts`
5. **Dado** um produto esgotado (físico 0) com 3 unidades vendidas sem custo, **quando** o dono abre a lista "sem valor", **então** o produto aparece com 3 — *Verificação:* `*.integration.test.ts`
6. **Dado** um produto com 10 unidades e `12000` no subrazão, e uma venda de 2 cujo subrazão baixou (8 e `9600`, movimento `COGS` gravado) e cujo lançamento parou porque o mês fechou, **quando** o dono abre a lista "sem valor", **então** o produto não aparece; **e quando** tenta `VALUATION` de 2, **então** 400 `NOTHING_TO_VALUE` e o subrazão continua com 8 e `9600` — *Verificação:* `*.integration.test.ts`
7. **Dado** uma venda sem custo cuja linha não mudou desde antes da marca d'água do reconcile, **quando** o dono aplica a `VALUATION` do produto, **então** a venda ganha `sale.cogs` na mesma chamada, sem que a linha da venda seja regravada — *Verificação:* `*.integration.test.ts`
8. **Dado** uma pendência `sale.cogs` de venda que depois foi devolvida (`Returned`), **quando** a `VALUATION` do produto é aplicada, **então** a venda não recebe custo nem baixa de estoque, e não entra em "vendido sem custo" — *Verificação:* `*.integration.test.ts`
9. **Dado** um produto com `productUnits.stock = 10` carregado por "Ajuste", **quando** o dono tenta `OPENING` de 10 para ele junto de outro produto válido, **então** 400 `OPENING_NOT_ALLOWED` com o produto e `HAS_PHYSICAL_STOCK`, o físico continua 10 e o outro produto também não entra — *Verificação:* `*.integration.test.ts`
10. **Dado** o mesmo `POST` repetido com o mesmo `clientKey` e o mesmo corpo, **quando** a segunda chamada chega depois do `APPLIED`, **então** responde 200 com o mesmo ajuste e não há segundo movimento, lançamento nem linha física; **e dado** o mesmo `clientKey` com corpo diferente, **então** 409 `ADJUSTMENT_KEY_REUSED` — *Verificação:* `*.integration.test.ts`
11. **Dado** um ajuste em `APPLYING` com a linha física por fazer, **quando** dois `retry` e a passada do reconcile chegam juntos, **então** existe exatamente uma linha física por produto, um lançamento, e quem não tomou a posse recebe 409 `ADJUSTMENT_BUSY` sem executar passo — *Verificação:* `*.integration.test.ts` (`--runInBand`; a corrida real só no CI Linux)
12. **Dado** uma falha injetada depois da transação e antes da linha física, **quando** o reconcile roda 5 minutos depois, **então** o ajuste termina `APPLIED` com uma linha física por produto e um lançamento — *Verificação:* `*.integration.test.ts`
13. **Dado** data do ajuste em período fechado, **quando** o dono aplica, **então** 422 `ACCOUNTING_PERIOD_NOT_OPEN` (`lib/errors.ts:218-224`) e não há ajuste, movimento nem linha física; **e dado** um ajuste cuja transação passou e cujo período fechou antes do lançamento (falha injetada), **então** ele fica `APPLYING` com `blockedReason = ACCOUNTING_PERIOD_NOT_OPEN`; **e quando** o dono tenta de novo com data em período aberto, **então** termina `APPLIED` com o lançamento nessa data — *Verificação:* `*.integration.test.ts`
14. **Dado** o ajuste do critério 1 sem venda, **quando** o dono estorna, **então** há um `REVERSAL` de `−10` e `−12000`, o estorno do lançamento de R$ 120,00, uma linha física `Out` de 10 e o ajuste em `REVERSED` — *Verificação:* `*.integration.test.ts`
15. **Dado** uma carga de 10 unidades da qual 4 já foram vendidas, **quando** o dono estorna, **então** 409 `REVERSAL_NEEDS_STOCK` com o produto e a quantidade que falta, o ajuste continua `APPLIED` e nada é gravado — *Verificação:* `*.integration.test.ts`
16. **Dado** um item com 10 unidades e `totalValueCents = 9000` e um ajuste de entrada cuja linha vale `12000`, **quando** o dono estorna, **então** 409 `REVERSAL_NEEDS_VALUE` e `totalValueCents` nunca fica negativo — *Verificação:* `*.integration.test.ts`
17. **Dado** uma carga em `APPLYING` bloqueada no lançamento, com 4 das 10 unidades já vendidas, **quando** o dono desiste, **então** 409 `ABORT_NEEDS_STOCK` e o ajuste **continua `APPLYING`**; **e quando** tenta de novo com data aberta, **então** termina `APPLIED` — *Verificação:* `*.integration.test.ts`
18. **Dado** uma carga em `APPLYING` bloqueada no lançamento, sem venda, **quando** o dono desiste, **então** o ajuste termina `REVERSED`, com subrazão e físico de volta e nenhum lançamento — *Verificação:* `*.integration.test.ts`
19. **Dado** a carga do critério 1 (saldo `1.1.3.01` R$ 120,00, `PROV` credor R$ 120,00), **quando** o contador importa o balanço de abertura com `D 1.1.3.01 100,00`, **então** existe um lançamento `inventory.opening_overlap` `D PROV 100,00 / C 1.1.3.01 100,00`, o saldo de `1.1.3.01` é R$ 120,00 e `PROV` fica credora em R$ 20,00; **e quando** a passada do reconcile roda mais duas vezes, **então** segue um só — *Verificação:* `*.integration.test.ts`
20. **Dado** um produto com `usageType` `Sale`, **quando** alguém faz `POST` de movimento `In` pela API genérica, ou `PUT`/`DELETE` num movimento dele, **então** 400 com a mensagem que aponta o estoque inicial, e `productUnits.stock` não muda; **e dado** um produto `Internal Use`, **então** os três passam como hoje; **e dado** uma linha `ACCOUNTING_PAYABLE:`, **então** `PUT` e `DELETE` sem `isSystem` respondem 400 — *Verificação:* `*.integration.test.ts`
21. **Dado** o dono de outra conta, **quando** chama qualquer rota de `inventory` com o id de um ajuste alheio, **então** 404 sem revelar se existe; **e dado** um funcionário, **então** 403 `MEMBER_ROUTE_NOT_ENABLED`; **e dado** a unidade A com item valorado, **quando** a unidade B lista, **então** o item de A não aparece — *Verificação:* `*.integration.test.ts`
22. **Dado** um arquivo de estoque com 2 produtos sem físico (10 a R$ 12,00 e 5 a R$ 8,00), um `sku` desconhecido e um produto com 4 no físico, **quando** enviado, **então** a prévia marca os dois últimos como erro; **e quando** confirmado, **então** existe um `OPENING` de 2 linhas, total R$ 160,00, e confirmar de novo não cria outro — *Verificação:* `*.acceptance.test.ts`
23. **Dado** um item com 10 unidades e `totalValueCents = 10001`, **quando** o dono registra perda de 3 (PR-7), **então** o movimento `ADJUSTMENT` vale `−3000` (HALF_UP de 10001 × 3 ÷ 10) e o item fica com 7 e `7001` — *Verificação:* `*.test.ts` (unit) e `*.integration.test.ts`
24. **Dado** uma contagem em rascunho com `systemQtyAtCount = 10`, **quando** uma venda baixa 1 unidade e o dono aplica a contagem (PR-7), **então** 409 `INVENTORY_COUNT_OUTDATED` com a linha, e nada é gravado — *Verificação:* `*.integration.test.ts`
25. **Dado** o critério 19, **quando** o dono faz uma segunda carga, de outro produto, de R$ 50,00, **então** `coveredCents = 0`, `postCents = 5000` e o saldo de `1.1.3.01` é R$ 170,00 — *Verificação:* `*.integration.test.ts`
26. **Dado** o critério 19, **quando** o dono estorna a carga, **então** a compensação é estornada junto, `1.1.3.01` fica em R$ 100,00 (o do contador) e `PROV` em zero; **e dado** o critério 19, **quando** o contador estorna o balanço, **então** a passada seguinte estorna a compensação e `1.1.3.01` volta a R$ 120,00 — *Verificação:* `*.integration.test.ts`
27. **Dado** uma carga em mês que foi fechado depois, **quando** o contador importa o balanço com data anterior, **então** a importação termina `COMMITTED`, nasce a pendência `inventory.opening_overlap` com `ACCOUNTING_PERIOD_NOT_OPEN` e nada é lançado; **e quando** o dono chama o `retry` do ajuste com `date` em período aberto, **então** a compensação é lançada uma vez, nessa data, e a pendência fecha — *Verificação:* `*.integration.test.ts`
28. **Dado** a carga do critério 1 (10 a R$ 12,00) já estornada, **quando** o dono aplica nova `OPENING` de 10 a R$ 15,00, **então** o ajuste fica `APPLIED`, o item tem `qtyOnHand = 10` e `totalValueCents = 15000`, e `1.1.3.01` fica em R$ 150,00; **e** o mesmo vale se 2 unidades foram vendidas e a venda foi cancelada antes do estorno; **e dado** um produto comprado pelo Contas a Pagar e todo vendido (físico 0, item 0 e 0), **quando** tenta `OPENING`, **então** 400 `OPENING_NOT_ALLOWED` com `HAS_STOCK_MOVEMENT` — *Verificação:* `*.integration.test.ts`
29. **Dado** a primeira carga do critério 3 (coberta em R$ 100,00, lançada em R$ 20,00), **quando** o contador estorna o balanço e a passada roda, **então** existe um lançamento `inventory.opening_uncovered` `D 1.1.3.01 100,00 / C PROV 100,00`, `1.1.3.01` fica em R$ 120,00, igual ao subrazão, e `PROV` credora em R$ 120,00; **e quando** a passada roda mais duas vezes, **então** segue um só; **e quando** o contador importa o balanço refeito com `D 1.1.3.01 60,00`, **então** nasce uma compensação de R$ 60,00, `1.1.3.01` segue em R$ 120,00 e `PROV` fica credora em R$ 60,00; **e quando** o dono estorna a carga, **então** `1.1.3.01` fica em R$ 60,00 (o do contador) e `PROV` em zero — *Verificação:* `*.integration.test.ts`
30. **Dado** um produto com 10 no físico, sem venda, valorado por `VALUATION` de 10 a R$ 12,00, **quando** o dono estorna a `VALUATION`, **então** o subrazão volta a 0 e 0, `productUnits.stock` continua 10, nenhuma linha física nasce e a lista "sem valor" mostra 10 de novo — *Verificação:* `*.integration.test.ts`
31. **Dado** o lançamento de uma carga `APPLIED`, **quando** alguém chama `POST /accounting/reverse` com ele, **então** 409 `SUBLEDGER_OWNED_ENTRY`, e o razão, o subrazão e o ajuste não mudam — *Verificação:* `*.integration.test.ts`
32. **Dado** uma carga de 10 a R$ 12,00, uma compra de 10 a R$ 15,00 do mesmo produto e 10 unidades vendidas (item com 10 e `13500`), **quando** o dono estorna a carga, **então** 409 `REVERSAL_LEAVES_VALUE` com o produto e os `1500` que sobrariam, o ajuste continua `APPLIED` e subrazão, físico e razão não mudam; **e dado** a mesma situação com a carga em `APPLYING`, **quando** o dono desiste, **então** o mesmo código, e o ajuste continua `APPLYING` — *Verificação:* `*.integration.test.ts`
33. **Dado** uma carga de 10 a R$ 12,00, uma compra de 5 a R$ 15,00 pelo Contas a Pagar e a carga estornada (item com 5 e `7500`), **quando** o dono tenta nova `OPENING`, **então** 400 `OPENING_NOT_ALLOWED` com `HAS_PHYSICAL_STOCK`, e a mensagem manda cancelar a compra, sem oferecer a valoração; **e quando** tenta `VALUATION`, **então** 400 `NOTHING_TO_VALUE`; **e quando** cancela a compra, refaz a carga a R$ 13,00 e lança a compra de novo, **então** o item fica com 15 e `20500`, e o físico com 15 — *Verificação:* `*.integration.test.ts`

- [ ] Quantidade não inteira, zero ou negativa, custo acima de `MAX_CENTS` e data que não é dia de calendário respondem 400 com o campo — *Verificação:* `*.test.ts` (unit, DTO)
- [ ] O mesmo `productRef` em duas linhas responde 400 `DUPLICATE_PRODUCT_LINE`; a 501ª linha responde 400 e nada entra — *Verificação:* `*.test.ts` (unit, DTO)
- [ ] Produto `Internal Use` em `OPENING` ou `VALUATION` responde 400 `NOT_A_SALE_PRODUCT` — *Verificação:* `*.integration.test.ts`
- [ ] Criar linha `productUnits` com `stock = 50` pela API genérica responde 400; com `stock` ausente ou zero, passa — *Verificação:* `*.integration.test.ts`
- [ ] O seed de desenvolvimento termina sem erro e todo produto de venda semeado tem item valorado — *Verificação:* `runbook-tela` (rodar o seed num banco novo)
- [ ] Lista de estoque vazia mostra o estado vazio com o botão "Estoque inicial"; erro mostra "tentar de novo" e refaz a chamada; 403 mostra "sem permissão" — *Verificação:* `vitest`
- [ ] Recusa 409 de estorno e de desistir mostra os produtos e a quantidade que falta, e a tela não desloga (nenhum erro de negócio responde 401) — *Verificação:* `vitest`
- [ ] As telas novas funcionam a 375 px sem rolagem horizontal e só com teclado (Tab, Enter, Esc) — *Verificação:* `runbook-tela`
- [ ] Toda chave nova existe em `pt` e `en` — *Verificação:* `vitest` (paridade i18n)
- [ ] **Não funcional:** `GET /api/accounting/inventory` com 50 itens por página responde em p95 ≤ 500 ms com 5.000 itens na unidade (destino §14, "Desempenho, lista"); aplicar um ajuste de 500 linhas termina em ≤ 30 s; `listUnvalued` responde em ≤ 2 s com 1.000 pendências `sale.cogs` na unidade; medidos em teste de integração — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Transferência entre unidades (§9). Fração de quantidade, FIFO, lote e validade por lote.
- Documento fiscal e ICMS da perda e do consumo (lacuna `L-20261222-125313-5e45`).
- CMV de venda cujo mês está `HARD_CLOSED`: a pendência fica com o motivo "período fechado" (§8, lacuna nova).
- Dar valor por planilha ao que já existe (`VALUATION`): só pela tela.
- Contagem de insumo de serviço (`BE-INCR-INSUMO-INVENTARIO-PERIODICO`). Livro de Inventário para o SPED.
- Abrir qualquer rota de estoque ao funcionário. Aprovação por segunda pessoa.
- Correção das lacunas `a5c1`, `8d5b`, `d3aa`, `0ade`, `448f` e `fb39` (relação no §8).
- Um lançamento de CMV por produto (fica um por venda, §6).

## 3. Contratos (esboço Zod)

```ts
const AdjustmentKind = z.enum(['OPENING', 'VALUATION']);           // PR-7 acrescenta COUNT, LOSS, CONSUMPTION
const AdjustmentStatus = z.enum(['DRAFT', 'APPLYING', 'APPLIED', 'REVERSING', 'REVERSED']);
const DateOnly = z.string();                                       // AAAA-MM-DD, validada como dia de calendário

const AdjustmentLine = z.object({
  productRef: z.string().min(1),
  qty: z.number().int().positive(),
  unitCostCents: z.number().int().positive().max(MAX_CENTS),
}).strict();

const CreateStockAdjustmentDto = z.object({
  unitId: z.string().min(1),
  clientKey: z.string().uuid(),             // gerado pelo cliente: chave de idempotência por unidade
  kind: AdjustmentKind,
  occurredOn: DateOnly,
  note: z.string().max(280).optional(),
  lines: z.array(AdjustmentLine).min(1).max(500),
}).strict().superRefine(/* productRef único */);

const RetryDto   = z.object({ unitId: z.string(), date: DateOnly.optional() }).strict();   // APPLYING: data só antes do lançamento; APPLIED: só com compensação parada (EV-16)
const ReverseDto = z.object({ unitId: z.string(), reversalDate: DateOnly, reason: z.string().max(280).optional() }).strict();
const AbortDto   = z.object({ unitId: z.string(), reversalDate: DateOnly }).strict();

const StockAdjustmentResponse = z.object({
  id: z.string(), kind: AdjustmentKind, status: AdjustmentStatus, occurredOn: DateOnly,
  valueCents: z.number().int(), coveredCents: z.number().int(), postCents: z.number().int(),
  entryId: z.string().nullable(), reversalEntryId: z.string().nullable(),
  blockedReason: z.string().nullable(),     // ACCOUNTING_PERIOD_NOT_OPEN, PHYSICAL_BLOCKED…
  lines: z.array(z.object({ productRef: z.string(), qtyDelta: z.number().int(), valueCents: z.number().int() })),
});

const InventoryListItem = z.object({
  id: z.string(), productRef: z.string(), description: z.string().nullable(),
  qtyOnHand: z.number().int(), totalValueCents: z.number().int(),
  averageCostCents: z.number().int().nullable(),                   // null com qtyOnHand = 0
});
// GET /inventory → { items, total, ledgerDifferenceCents, openingToClassifyCents }

const UnvaluedItem = z.object({
  productRef: z.string(), physicalQty: z.number().int(), soldWithoutCostQty: z.number().int(),
  valuedQty: z.number().int(), unvaluedQty: z.number().int().positive(),
});
```

Modelo (colunas além de `id`, `userId`, `unitId`, datas): `StockAdjustment { clientKey, bodyHash, kind, status,
occurredOn, reversalDate?, reversalReason?, note?, valueCents, coveredCents, postCents, entryId?, reversalEntryId?, blockedReason?,
leaseOwner?, leaseUntil?, createdById, reversedById?, @@unique([userId, unitId, clientKey]) }` e
`StockAdjustmentLine { adjustmentId, productRef, qtyDelta, valueCents, unitCostCents?, @@unique([adjustmentId, productRef]) }`.
Dinheiro em `BigInt`. `reversalReason` guarda o `reason` do estorno: o histórico do lançamento pede o motivo (ITG 2000, item 32), e quem
termina o estorno pode ser a retomada, não a chamada que o recebeu.

Rotas, todas em `routes/accounting.ts`, `unitId` no corpo ou na consulta (molde `insumoStockCountController.ts:7-14`),
Route → Controller → Service → Repository. Família `accounting`: `só dono` (`tenantMemberGate.ts:63`). **Não abre ao funcionário.**

| Rota | Serviço | Policy |
|---|---|---|
| `GET /inventory` | `InventoryService.listInventory` | `canReadInventory` |
| `GET /inventory/unvalued` | `StockAdjustmentService.listUnvalued` | `canReadInventory` |
| `POST /inventory/adjustments` | `…create` (cria e aplica) | `canManageInventory` |
| `POST /inventory/adjustments/:id/retry` | `…retry` | `canManageInventory` |
| `POST /inventory/adjustments/:id/abort` | `…abort` | `canManageInventory` |
| `POST /inventory/adjustments/:id/reverse` | `…reverse` (inicia ou retoma) | `canManageInventory` |
| `GET /inventory/adjustments`, `GET …/:id` | `…list`, `…get` | `canReadInventory` |

### Simulação dos lançamentos (carga de 10 un. a R$ 12,00)

| Caso | Lançamento | `1.1.3.01` | `PROV` | Subrazão |
|---|---|---|---|---|
| Sem balanço importado | `D 1.1.3.01 120 / C PROV 120` | D 120 | C 120 | 10 un., 120 |
| Depois, venda de 2 | `D 4.2 24 / C 1.1.3.01 24` | D 96 | C 120 | 8 un., 96 |
| Balanço já importado com estoque 100 | `D 1.1.3.01 20 / C PROV 20` | D 120 | C 20 | 10 un., 120 |
| Balanço com estoque 100 importado **depois** (EV-16) | o do contador, mais `D PROV 100 / C 1.1.3.01 100` | D 120 | C 20 | 10 un., 120 |
| Depois, estorno dessa carga | estorno dos dois lançamentos do sistema | D 100 | 0 | 0 |
| Balanço de 100 importado antes e **estornado** depois da carga (EV-16) | `D 1.1.3.01 20 / C PROV 20` da carga, mais `D 1.1.3.01 100 / C PROV 100` | D 120 | C 120 | 10 un., 120 |
| Depois, balanço refeito com estoque 60 | o do contador, mais `D PROV 60 / C 1.1.3.01 60` | D 120 | C 60 | 10 un., 120 |
| Estorno da carga sem venda, sem balanço | estorno do lançamento, na data do estorno | 0 | 0 | 0 |

A carga não passa por meio de pagamento: não há caixa, banco nem cartão nestes lançamentos.

### Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | Item sem ajuste segue valendo. Produto de venda com físico ou venda sem custo, e sem subrazão, aparece em `unvalued`. Produto sem `usageType` é tratado como de venda. Compra pelo Contas a Pagar com perda manual antiga: o subrazão está **acima** do físico; aparece no tie-out físico e só fecha com a contagem (PR-7) |
| Repetição | Mesmo `clientKey` e mesmo corpo: devolve o ajuste (200); se está em `APPLYING` e a posse está livre, retoma. Corpo diferente: 409 `ADJUSTMENT_KEY_REUSED`. `reverse` e `abort` repetidos: retomam ou devolvem o `REVERSED` |
| Concorrência | Dois pedidos no mesmo ajuste: a posse decide; o perdedor recebe 409 `ADJUSTMENT_BUSY`. Duas cargas do mesmo produto: a segunda é recusada na transação (já há entrada viva no subrazão). Dois cálculos de `coveredCents`: a soma `C` é lida na transação de escrita, e o SQLite serializa escritas. Resto de execução anterior: o reconcile retoma pela intenção, depois de 5 minutos e sem posse viva |
| Mudança depois da transação | Reserva sobe ou período fecha: o passo recusa, o ajuste fica na intenção com `blockedReason`, e a diferença aparece no tie-out. Saídas: tentar de novo, trocar a data (só antes do lançamento) ou desistir. Desistir sem saldo: 409 e o ajuste não muda |
| Uso errado | Campo faltando ou a mais: 400 com o campo. `id` inexistente ou de outra conta ou unidade: 404. Estado errado (estornar `APPLYING`, desistir de `APPLIED`): 409 `INVALID_STATE`. Nunca 401 |
| Quem pode | Hoje só o dono da conta chega às rotas (`tenantMemberGate.ts:63`). A policy aceita qualquer ator do escopo (`AccountingPolicy.ts:109-115`). Tudo com auditoria |
| Contagem | 500 linhas por ajuste; a conta é por pedido e não acumula. Sem limite de ajustes por dia |
| Limite que recusa × só impresso | 500 linhas e `MAX_CENTS` recusam. Os tempos do critério não funcional são alvo de teste, não recusa. A posse de 120 s recusa o segundo executor |
| Efeito ao lado | `StockAdjustmentService` → `StockAdjustment*`; `InventoryService` → `InventoryItem`/`StockMovement`; `PostingService` → lançamento; portas de estoque físico → linha em `stockMovements`, e o plugin aplica o saldo; `ReconcilePendingService` → resolve a pendência da venda |
| Formato gravado | `StockMovement`: `sourceType = 'inventory.adjustment'`, `sourceId = <id>` (estorno: `<id>:reversal`). Lançamento: mesmo par. Linha física: `detailKey = 'ACCOUNTING_ADJUST:<id>:<productRef>'` (estorno: sufixo `:R`), `reason = 'Adjustment'`. Pendência: `sourceType = 'inventory.adjustment'` |

## 4. Dado que já existe e como reverter

- **Quem carregou por "Ajuste".** Nada migra sozinho: o custo só o dono sabe. A tela lista o que está sem valor (EV-7,
  EV-18). Informado o custo, as vendas sem custo são retomadas na mesma chamada (EV-14).
- **Venda sem custo em mês já fechado.** O subrazão baixa e o lançamento fica pendente, com o motivo "período fechado".
  Mês `HARD_CLOSED` não reabre (`PeriodService.ts:158-173`): a diferença fica no tie-out até a decisão da lacuna do §8.
- **Compra pelo Contas a Pagar com perda registrada só no físico.** O subrazão subiu pela compra e o físico desceu à
  mão: o subrazão está acima do físico. Não é "nada a fazer": fecha com a contagem (PR-7).
- **Perda e uso interno de produto que nunca teve valor.** O físico já desceu e não há valor a baixar. Nada a fazer.
- **Reverter o código:** `git revert` do squash. A migration é aditiva: as duas tabelas ficam órfãs. Lançamentos e
  movimentos feitos **não voltam** com o revert; cada ajuste aplicado se desfaz por estorno (EV-10), antes.

## 5. Testes-guarda (falham antes da mudança)

1. Carga de 10 unidades com custo e venda de 2: existe `sale.cogs`. Hoje não há rota, e a venda falha com "Estoque insuficiente" (`InventoryService.ts:238`).
2. Venda com um produto valorado e um sem valor: a pendência nomeia o produto. Hoje é `FAILED` com texto livre (`accountingSyncReconcile.job.ts:1214`).
3. `PUT` num movimento de produto de venda pela API genérica: 400. Hoje muda o físico (`StockMovementsApplyPlugin.ts:101-133`).
4. Estorno com valor insuficiente: 409. Hoje o CAS deixa o valor negativo (`InventoryRepository.ts:167-171`).
5. `GET /api/accounting/inventory`: 200. Hoje 404.

## 6. Forks e escolhas

### Decididos pelo dono em 22/12/2026 (não são mais fork)

| Fork | Resposta literal | Onde entra |
|---|---|---|
| F-EV-1 | "Lançar no estoque (Recomendado)": "Entra como estoque pelo preço de compra, contra uma conta provisória de abertura, como no ERPNext. Vira custo na venda. A tela mostra o que falta o contador classificar, e o sistema não conta em dobro se o balanço de abertura já trouxe o estoque." | EV-6, EV-9, EV-16, EV-17 |
| F-EV-6 | "Barrar entrada e saída (Recomendado)" | EV-22, EV-29 |
| F-EV-5 | Não é fork: quem já movimenta estoque, com auditoria | hoje, só o dono da conta |
| F-EV-2 e F-EV-3 | Seguem a lei (RIR arts. 303 e 376); o ambíguo vai ao contador; sobra não lança até ele responder | EV-26 a EV-28, §7 |

### Forks novos — respondidos pelo dono em 22/12/2026 (chat, 9º questionário)

| Fork | Pergunta | Opções e custo de cada uma | Recomendada | Fonte |
|---|---|---|---|---|
| **F-EV-7** (arquitetura e contábil) | O balanço de abertura chega **depois** da carga inicial e traz estoque. Como o sistema evita somar de novo? | **(a)** A importação entra como o contador mandou e o sistema lança sozinho a diferença. Custo: um lançamento que o contador não escreveu; dois commits, com retomada. **(b)** A importação recusa a linha e diz a conta a trocar. Custo: o contador edita e reenvia | **(a)** — "Compensar sozinho (Recomendado)": "Aceita o balanço como veio e lança o ajuste de R$ 100. Ninguém refaz planilha, mas aparece um lançamento que o contador não escreveu, identificado como ajuste do sistema." | Odoo faz (a) na forma geral: no fechamento periódico, padrão de fábrica, lança a diferença entre o valor do estoque e o saldo da conta (`odoo/odoo@6f8e8e4`, `addons/account/models/company.py`, `_get_stock_valuation_account_vals`), só que contra variação de estoque, e não contra conta provisória. ERPNext faz (b) (`frappe/erpnext@d22758970`, `journal_entry.py:395-412`). **A pergunta ao dono dizia "o Odoo não responde"; a consulta feita depois mostrou o contrário, e a favor da escolha dele** |
| **F-EV-8** (contábil) | A conta provisória de abertura sai com o código e a natureza propostos antes de o contador responder? | **(a)** Sai como `2.3.4.01 Saldos de Abertura a Classificar`, patrimônio líquido. Se o contador mudar, a conta é renomeada pelo mapa que já existe (`ChartOfAccountsFixture.ts:141-148`). Custo: o balanço mostra a conta no PL até lá; renomear depois é migração de dado. **(b)** PR-2 em diante esperam o contador | **(a)** — "Aceitar as 8 (Recomendado)", item 7: "A conta provisória do estoque inicial sai no patrimônio líquido e o contador pode renomear." | A lei dá o ativo e o custo (Lei 6.404 art. 183, II; RIR art. 305), não a contrapartida (dossiê §4.1). ERPNext exige conta de balanço, não de resultado (`stock_entry.py:1152-1158`, pesquisa de 22/12). `2.3.4` está livre (busca na fixture, nos kits, nos PRE-ADRs e nos PRs #1737, #1741, #1743, #1746 e #1748) |

### Escolhas tomadas (rotina; não são fork)

- **Um lançamento de CMV por venda.** É o D2 vigente do ADR de julho (linha 133). A venda com produto sem valor
  espera inteira, com pendência que nomeia o produto.
- **Ordem dos passos:** subrazão junto da intenção, depois físico, razão e retomada das vendas. O físico vem antes do
  razão porque é o que pode recusar por reserva.
- **Posse de 120 s** e retomada pelo reconcile depois de 5 minutos.
- **"Vendido sem custo" sai da bandeja de pendências**, não de uma varredura de todas as vendas.
- **Produto `Both` é mercadoria com valor.** Produto sem `usageType` gravado é tratado como de venda.
- **A saída manual só é barrada no PR-7**, quando a perda existir.
- **Planilha de estoque só faz `OPENING`.**

## 7. Pendente de validação externa (contador)

1. Código e natureza da conta provisória de abertura (F-EV-8). Pergunta: "Empresa começa a usar o sistema com
   mercadoria na prateleira. Lanço `D Estoques / C conta de abertura a classificar`. Em que grupo fica essa conta e
   como o senhor a zera?"
2. Falta de contagem e perda **sem laudo**: até onde é "razoável" (RIR art. 303, I) e em que conta fica o resto.
3. Sobra de contagem: reduz o CMV ou é outra receita, e em que linha da DRE. **Não lança até a resposta.**
4. Furto com e sem queixa (RIR art. 376): em que conta.
5. Uso interno de mercadoria de revenda: custo do serviço ou despesa. O dossiê não achou norma.
6. Código referencial e linha de DRE da folha `4.10 Perdas de Estoque`, se ela nascer.
7. ICMS e documento fiscal da perda e do consumo em SP. Não pesquisado (lacuna `L-20261222-125313-5e45`).

**O que a lei já dá, sem contador:** estoque é ativo avaliado pelo custo (Lei 6.404 art. 183, II; RIR art. 305) e vira
custo na venda (Lei 6.404 art. 187, II; RIR art. 301); perda por deterioração só é custo com laudo ou certificado de
autoridade (art. 303, II); furto só é dedutível com queixa ou inquérito (art. 376).
**O que sai sem o contador:** PR-1 a PR-6, com o F-EV-8 (a). **O que espera:** PR-7 e PR-8 (itens 2 a 6).

## 8. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** NBC TG 16 (CPC 16) não está no acervo; não baixei de fonte oficial.
- **Insumo ausente:** não abri como o plugin lê uma linha de outra tabela por id. O EV-22 precisa ler o `usageType`
  do produto; o plugin já acha linhas por campo (`StockMovementsApplyPlugin.ts:166-178`). O implementador confirma.
- **Insumo ausente:** não abri a ordem do seed. O EV-24 precisa do plano de contas e do período abertos quando o
  `SeedInventory` roda.
- **Insumo ausente:** não sei se a porta `StockRowWriterPort` repassa `tx`. `createTableData` aceita
  (`DynamicTableService.ts:577`), mas a lacuna `8d5b` diz que o plugin grava o saldo fora da transação. Por isso o
  físico ficou fora da transação do EV-5.
- **Insumo ausente:** venda finalizada antes de a bandeja de pendências existir não tem linha em
  `reconcile_pending_items` e não entra em "vendido sem custo". `Assumido`: não há base instalada (go-live em 2027).
- **Insumo ausente:** o serviço da planilha (`CadastroImportService`) ainda não existe na `main`; o EV-25 segue o
  BRIEF dele.
- **Insumo ausente:** não abri `SaleSalesAccountingBridge.ts` além das linhas 159-191 por busca, nem as leis de base que o RIR cita (Lei 4.506/1964 e Decreto-Lei 1.598/1977).
- **Vizinhas (não corrigidas aqui):** `d3b8`: o EV-1 traz o CAS por valor para o caminho do ajuste; o estorno de compra
  segue com a lacuna. `fb39`: o EV-14 confere `Finalized` antes de chamar a retomada; a rota de reprocessar segue com a
  lacuna. `8d5b`: a linha física do ajuste herda o risco até ela fechar. `d3aa`: mesmo plugin do EV-22; não rodar em
  paralelo. `0ade` e `448f`: produto sem linha de estoque na unidade recebe 400 `PRODUCT_UNIT_MISSING`. `a5c1`: é do físico.
- **Achados registrados na caixa nesta sessão:** `L-20261222-152401-88bc` (fork contábil: CMV de venda em mês
  `HARD_CLOSED` nunca é lançado) e `L-20261222-152401-8991` (débito, caixa de expansão: o auto-conserto do seed manda
  campo `readOnly`; `inferido`). A `L-20261124-122512-aaf4` (pendência só volta por `rescan` manual) é a razão do EV-14.

## 9. Transferência entre unidades: fatia seguinte

O item valorado é por unidade (`schema.prisma:1591`) e o escopo contábil também: transferir são dois movimentos em dois
escopos, sem transação que os cruze. Com CNPJs diferentes pede nota e ICMS. Vira BRIEF próprio, com ADR curto.

## 10. Fases e PRs

Nenhuma peça quebra a `main` sozinha: tudo é aditivo até o PR-5, e ele vem depois da tela. Não precisa de `integration/*`.

| PR | Itens | O que se testa junto | Onde a sessão fecha |
|---|---|---|---|
| **PR-1** subrazão e leitura | EV-1 a EV-3 | ajuste dentro de transação alheia, lista com custo médio, pendência que nomeia o produto | após os testes do `InventoryService` |
| **PR-2** documento e entradas | EV-4 a EV-9 | carga e valoração, da transação ao `APPLIED`, com posse e guarda do dobro (sentido 1); sem rota | após o critério 9 |
| **PR-3** estorno, desistir, retomada, rotas | EV-10 a EV-15 | o ciclo inteiro pela API, com reconcile | após o critério 18 |
| **PR-3b** balanço importado depois | EV-16 e a cobertura completa do EV-9 | importar o balanço sobre uma carga já lançada, desfazer os dois lados e refazer o balanço | após o critério 29 |
| **PR-4** tela das entradas | EV-17 a EV-21 | telas contra a API | após o checklist de tela |
| **PR-5** barreira | EV-22 a EV-24 | recusa no plugin, guarda de `productUnits`, seed | após o critério 20 |
| **PR-6** planilha de estoque | EV-25 | planilha → `OPENING` | após o critério 22 |
| **PR-7** saídas, servidor | EV-26 a EV-29 | contagem, perda, uso interno, barreira da saída | após o critério 24 |
| **PR-8** saídas, tela | EV-30 | telas contra a API | fecha o BRIEF |

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | critério 16 (parte do subrazão) e a pendência `STOCK_NOT_VALUED` | `cd server && npx jest src/features/accounting/services/__tests__/InventoryService --selectProjects unit integration --runInBand` | `Σ StockMovement.valueCentsDelta = InventoryItem.totalValueCents`; `qtyOnHand ≥ 0` e `totalValueCents ≥ 0`; nenhum float na valoração; `recordSaleCogs` segue idempotente por `saleId`; `applyAdjustmentInTx` não abre transação própria |
| PR-2 | critérios 1 a 6, 9, 11 e 12 | `cd server && npx jest src/features/accounting/services/__tests__/StockAdjustment --selectProjects integration --runInBand` e `npm run check:arch` | intenção e subrazão na mesma transação; recusa não deixa linha gravada; `coveredCents + postCents = valueCents`; `Σ coveredCents` vivos ≤ `I`; `OPENING` nunca soma a físico existente nem a entrada viva no subrazão; só quem tem a posse escreve; nenhum import de `features/accounting` em `features/dynamicTables`; `DynamicTableService.ts` sem diff |
| PR-3 | critérios 7, 8, 10, 13 a 18, 21, 28 e 30 a 33 | o do PR-2, mais `npx jest src/jobs/__tests__ --selectProjects integration --runInBand` | estorno ao valor original; 409 de estorno ou de desistir não muda o estado; nenhum ajuste em `APPLYING`/`REVERSING` sem pendência legível depois de uma passada; venda não `Finalized` nunca recebe custo pela retomada; erro de negócio nunca é 401 |
| PR-3b | critérios 19, 25 a 27 e 29 | `cd server && npx jest src/features/accounting/services/__tests__/OpeningOverlap --selectProjects integration --runInBand` | `C ≤ I` depois de toda passada sem ajuste no meio do caminho; a cobertura de cada ajuste fica entre zero e o `valueCents` dele; `1.1.3.01` = `I` + Σ (`valueCents` − cobertura) quando só há balanço e cargas; falha da compensação nunca derruba a importação; unidade sem ajuste importa como hoje |
| PR-4 | checklist de tela | `cd my-app && npx vitest run features/dashboard/category-views/inventory` e `npx tsc --noEmit` | paridade `pt`/`en`; quatro estados em cada tela; margem só exibição, nada gravado em float |
| PR-5 | critério 20 e os dois itens de checklist do servidor | `cd server && npx jest src/features/dynamicTables/rules/__tests__ --selectProjects integration --runInBand` | linha com `isSystem` (compra, ajuste) segue passando; a venda segue baixando o físico; produto de uso interno segue manual; a saída manual de produto de venda **ainda passa** |
| PR-6 | critério 22 | o comando do BRIEF da planilha, com o arquivo de estoque | um arquivo, um `OPENING`; produto com físico nunca entra |
| PR-7 | critérios 23 e 24 | o do PR-2 | `LOSS`/`CONSUMPTION` sem `saleId`; sobra não lança; folha `4.10` não colide com `4.8` |
| PR-8 | checklist de tela das saídas | o do PR-4 | os do PR-4 |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-subrazao` |
| Destino | `main` |
| Sobreposição | devolução E1 (#1737 lê `InventoryService.ts`); correção da `d3b8` (`InventoryRepository.ts`). Conferir os abertos antes |
| Dependências | ADR ratificado; nenhum fork |
| Tamanho | cerca de 10 arquivos, 500 linhas |
| Aprovação | revisor: mexe em valor de estoque |
| Depois de pronto | Nada muda na tela. A pendência de CMV passa a nomear o produto |
| Se der errado | `git revert`; sem migration |

**PR-2**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-documento` |
| Destino | `main` |
| Sobreposição | qualquer PR que edite `schema.prisma`, `factory.ts` ou `ChartOfAccountsFixture.ts` |
| Dependências | espera o PR-1 |
| Tamanho | cerca de 13 arquivos, 800 linhas. Se passar, o EV-9 (conta e guarda) sai para PR próprio, logo depois |
| Aprovação | revisor: dinheiro, migration e plano de contas |
| Depois de pronto | Nada muda para quem usa: ainda não há rota. Rodar a migration antes do código |
| Se der errado | `git revert`; as duas tabelas ficam órfãs e vazias |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | cinco, nesta ordem: `dev/estoque-valor-porta` (recusas `REVERSAL_LEAVES_VALUE` e `SUBLEDGER_OWNED_ENTRY`, posse conferida no lançamento e contra-linha física, tudo do EV-10), `dev/estoque-valor-estorno` (EV-10, EV-11), `dev/estoque-valor-retomada` (EV-12, EV-14), `dev/estoque-valor-reconcile` (EV-13) e `dev/estoque-valor-rotas` (EV-15) |
| Destino | `main` |
| Sobreposição | PRs que editem `routes/accounting.ts`, `accountingSyncReconcile.job.ts`, `auditCanonical.ts`; correção da `fb39` |
| Dependências | espera o PR-2 |
| Tamanho | passa de 800 linhas com os testes; por isso sai em cinco partes, cada uma até 15 arquivos e 800 linhas |
| Aprovação | revisor: dinheiro |
| Depois de pronto | Carga inicial, valoração, estorno e desistir funcionam pela API, só para o dono da conta |
| Se der errado | `git revert`; ajustes aplicados se desfazem por estorno **antes** do revert |

**PR-3b**

| Campo | Valor |
|---|---|
| Branch | duas, nesta ordem: `dev/estoque-valor-balanco-plano` (a conta pura da guarda e os dois lançamentos, sem ninguém chamar) e `dev/estoque-valor-balanco-depois` (EV-9 completo e EV-16) |
| Destino | `main` |
| Sobreposição | PRs que editem `DataExchangeImportService.ts`, `accountingSyncReconcile.job.ts` ou `ReconcilePendingDto.ts` |
| Dependências | espera o PR-3 |
| Tamanho | passa de 800 linhas com os testes; por isso sai em duas partes, cada uma até 15 arquivos e 800 linhas |
| Aprovação | revisor: dinheiro, lançamento automático |
| Depois de pronto | Importar o balanço depois da carga não soma o estoque duas vezes |
| Se der errado | `git revert`; estornar antes as compensações e os descobertos vivos, que o código antigo não recalcula |

**PR-4**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-tela` |
| Destino | `main` |
| Sobreposição | PRs que editem `my-app/features/dashboard/category-views/inventory/**` |
| Dependências | espera o PR-3 |
| Tamanho | cerca de 14 arquivos, 800 linhas. Se passar, a lista de ajustes (EV-20) sai para PR próprio |
| Aprovação | verde |
| Depois de pronto | O dono vê custo, valor e margem, faz a carga inicial e resolve "sem valor" na tela |
| Se der errado | `git revert`; a API continua |

**PR-5**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-barreira` |
| Destino | `main` |
| Sobreposição | correção da `d3aa` (mesmo plugin): antes ou depois, nunca junto |
| Dependências | espera o PR-4: sem a tela nova, o dono ficaria sem como dar entrada |
| Tamanho | cerca de 8 arquivos, 400 linhas |
| Aprovação | revisor: muda regra do motor e fecha caminho de API |
| Depois de pronto | Entrada manual de produto de venda é recusada, na tela e na API. Editar e apagar movimento também |
| Se der errado | `git revert`; nenhum dado muda |

**PR-6**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-planilha` |
| Destino | `main` |
| Sobreposição | os PRs do `BE-INCR-IMPORTACAO-PLANILHA` |
| Dependências | espera o PR-3 deste e o PR-2 da planilha |
| Tamanho | cerca de 7 arquivos, 400 linhas |
| Aprovação | revisor: dinheiro |
| Depois de pronto | Estoque inicial entra por planilha |
| Se der errado | `git revert`; cargas feitas se desfazem por estorno |

**PR-7**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-saidas` |
| Destino | `main` |
| Sobreposição | `ChartOfAccountsFixture.ts` e `StatementMappingFixture` (folha nova); correção da `d3aa` |
| Dependências | espera o PR-3 e a resposta do contador (§7, itens 2 a 6) |
| Tamanho | cerca de 13 arquivos, 750 linhas |
| Aprovação | revisor: dinheiro, lei e plano de contas |
| Depois de pronto | Contagem, perda e uso interno funcionam pela API. A saída manual de produto de venda passa a ser recusada |
| Se der errado | `git revert`; folha nova, se criada, fica no banco sem uso |

**PR-8**

| Campo | Valor |
|---|---|
| Branch | `dev/estoque-valor-saidas-tela` |
| Destino | `main` |
| Sobreposição | PRs que editem a pasta de telas de estoque |
| Dependências | espera o PR-7 |
| Tamanho | cerca de 10 arquivos, 600 linhas |
| Aprovação | verde |
| Depois de pronto | O dono registra contagem, perda e uso interno na tela |
| Se der errado | `git revert`; a API continua |

## 11. Dependências de merge

- `ADR-INCR-INVENTORY-AJUSTE` ratificado · antes · de qualquer PR: é ele que reabre F-INV2 e F-INV7.
- PR-1 · antes · do PR-2: sem `applyAdjustmentInTx` a transação do documento não tem o que chamar.
- PR-2 · antes · do PR-3: estorno e rotas leem o documento.
- PR-3 · antes · do PR-4 e do PR-6: a tela e a planilha chamariam rota que não existe.
- PR-4 · antes · do PR-5: barrar a entrada manual sem a tela nova deixa o dono sem como dar entrada.
- EV-24 (seed) · junto · do EV-22: senão o seed quebra (`SeedInventory.ts:70-80`).
- EV-29 (barrar saída) · junto · do EV-27 (perda): antes dela, a quebra ficaria sem registro.
- Correção da `d3aa` · antes ou depois, nunca junto · do PR-5 e do PR-7: mesmo arquivo de plugin.
- #1735 (`4.8`) · sem ordem · o PR-7 usa `4.10`.
- Devolução E1 (#1737) · sem ordem · não editar `reverseStockForSale` aqui.
- PR-2 do `BE-INCR-IMPORTACAO-PLANILHA` · antes · do PR-6.

## 12. Write-set

- **PR-1:** `server/src/features/accounting/services/InventoryService.ts`, `…/services/IInventoryService.ts`,
  `…/repositories/InventoryRepository.ts`, `…/repositories/IInventoryRepository.ts`, `…/dtos/ReconcilePendingDto.ts`,
  `…/dtos/InventoryDto.ts` (novo), `server/src/jobs/accountingSyncReconcile.job.ts`,
  `server/src/controllers/inventoryController.ts` (novo), `server/src/routes/accounting.ts`, testes ao lado.
- **PR-2:** `server/prisma/schema.prisma`, `server/prisma/migrations/*_stock_adjustment/**`,
  `…/models/StockAdjustment.model.ts`, `…/dtos/StockAdjustmentDto.ts`, `…/repositories/StockAdjustmentRepository.ts` (e
  interface), `…/services/StockAdjustmentService.ts`, `…/domain/mappers/StockAdjustmentMapper.ts`,
  `…/services/PhysicalStockSync.ts`, `…/fixtures/ChartOfAccountsFixture.ts`, `server/src/lib/factory.ts`, testes.
- **PR-3:** os serviços e DTOs do PR-2, `server/src/controllers/inventoryController.ts`, `server/src/routes/accounting.ts`,
  `server/src/routes/docs/accounting.inventory.paths.ts` (novo), `server/src/jobs/accountingSyncReconcile.job.ts`,
  `…/domain/audit/auditCanonical.ts`, `…/services/PostingService.ts` (só a guarda do estorno manual), testes.
- **PR-3b:** `…/domain/openingOverlapPlan.ts` (novo), `…/domain/mappers/StockAdjustmentMapper.ts`,
  `…/services/OpeningOverlapService.ts` (novo), `…/services/DataExchangeImportService.ts`,
  `…/services/StockAdjustmentService.ts`, os repositórios de `StockAdjustment` e de `JournalEntry` (e interfaces),
  `server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/lib/factory.ts`, texto do `retry` no OpenAPI, testes.
- **PR-4:** `my-app/features/dashboard/category-views/inventory/**`, `my-app/lib/services/inventory.service.ts` (novo),
  `my-app/public/locales/pt/inventory_view.json`, `my-app/public/locales/en/inventory_view.json`.
- **PR-5:** `server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts`, plugin novo de guarda de
  `productUnits` e o registro dele, `my-app/features/dev/seed/modules/SeedInventory.ts`,
  `my-app/features/dashboard/category-views/inventory/components/MovementModal.tsx`, testes.
- **PR-6:** os arquivos do tipo `estoque` em `server/src/features/integration/services/cadastroImport/**` (caminho do
  nó da planilha; `assumido`, o serviço ainda não existe).
- **PR-7 e PR-8:** os do PR-2, PR-3 e PR-4, mais `StatementMappingFixture` (só com folha nova).
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/accounting.ts`,
  `auditCanonical.ts`, o registro de plugins. Caminho do arquivo de OpenAPI e do registro de plugins: `assumido`; o
  implementador confirma pelo `GENERATION_CONTRACTS.md`.
- Quando o ADR for ratificado, o nó nasce em `docs/plano/nos/` com este write-set no frontmatter.

## 13. Frase de `executa`

> Ratifico o ADR-INCR-INVENTORY-AJUSTE. Executa o BE-INCR-ESTOQUE-COM-VALOR, PR-1 a PR-6 (com o PR-3b), nessa ordem.

PR-7 e PR-8 pedem `executa` próprio, depois da resposta do contador.

## 14. O que cada achado da revisão virou

| Achado | O que mudou |
|---|---|
| A15 | "Vendido sem custo" sai da bandeja de pendências, e a valoração retoma essas vendas como passo do ajuste (EV-7, EV-14, critérios 4 e 7). A venda antiga não depende mais da marca d'água |
| A18 | Posse exclusiva antes de executar passo; pedido repetido e reconcile sem a posse não executam (EV-8, critério 11) |
| A19 | Desistir e estornar passam por uma transação que troca o estado e baixa o subrazão juntos; sem saldo, 409 e o ajuste não muda de estado (EV-10, EV-11, critérios 15 e 17) |
| A20 | A barreira cobre criar, editar e apagar, e a criação de `productUnits` com saldo; o seed muda no mesmo PR (EV-22 a EV-24, critério 20) |
| A21 | Estorno, desistir e retomada estão no PR-3 e não dependem do contador (§7) |
| P1 `d3b8` | CAS por quantidade e valor no caminho do ajuste (EV-1, critério 16) |
| Passagem de 22/12, linhas 120-122 | Conta só venda sem movimento `COGS`, com aceite em mês fechado (EV-7, critério 6); "nada a fazer" corrigido para compra com perda manual (§4) |
| F-EV-1 e F-EV-6 | Aplicados como o dono respondeu (§6); a guarda do dobro tem os dois sentidos (EV-9, EV-16) |
| IP-16 | Estoque por planilha é o EV-25, PR-6 |
| Motivo da reprovação | Toda afirmação do §1 tem linha aberta nesta sessão; o resto está no §8 |

**Revisão do #1801, 1ª rodada (23/12/2026):**

| Achado | O que mudou |
|---|---|
| A1 | Carga errada se refaz: a regra passa de "sem movimento" para "sem entrada viva" no subrazão (EV-6, critério 28). Não basta saldo zero, como sugerido: produto comprado e esgotado ganharia abertura |
| A2 | Balanço estornado depois de carga coberta lança o descoberto, e o balanço refeito volta a compensar (EV-16, critério 29). A cobertura passa a ser por ajuste (EV-9) |
| A3 | Contra-linha só do que o ajuste gravou no físico; estornar `VALUATION` não mexe nele (EV-10, critério 30) |
| A4 | A data nova da compensação entra pelo `retry` do ajuste e vale na mesma chamada (EV-12, EV-16, critério 27) |
| M1 `d560` | O lançamento do ajuste só se estorna pelo ajuste (EV-10, critério 31) |
| `a4f2` | Estorno que deixaria 0 unidade com valor é recusado, `REVERSAL_LEAVES_VALUE` (EV-10, critério 32). Decisão da sessão, por delegação do dono (22/12) |
| `c040` | A regra da carga refeita fica; o BRIEF diz quando vale e qual é a saída, e a mensagem também (EV-6, critério 33) |
| Da sessão | Período fechado responde 422, não 409 (critério 13); a conta de abertura nasce só em quem lança carga (EV-9, `40ea`) |
