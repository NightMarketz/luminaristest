# ADR-INCR-INVENTORY-AJUSTE — Estoque com valor fora da compra (carga inicial, contagem e perda)

> **Verdade:** hoje só a compra pelo Contas a Pagar dá valor ao estoque; este ADR cria um documento de ajuste com intenção gravada antes dos efeitos.
> **Risco:** as contas das saídas dependem do contador. F-EV-7 e F-EV-8 estão respondidos (22/12/2026, BRIEF §6).

- **Data:** 2026-12-22 (3ª escrita; as duas anteriores reprovaram por afirmar código não aberto).
- **Status:** **Accepted**, ratificado pelo dono no chat em 23/12/2026: "Aprovo os dois", em resposta a "Aprova a decisão do ajuste de estoque e o código dela, sem merge?". Nó: [[ESTOQUE-COM-VALOR]].
- **Emenda de 23/12/2026, antes do merge** (revisão do #1801, 1ª rodada; escolha da sessão): refazer a carga estornada
  (D1), a conta que nasce sob demanda (D4) e o balanço estornado depois da carga (D5). O que o dono respondeu não muda.
- **Emenda ou ADR novo:** ADR novo. O [ADR-INCR-INVENTORY](ADR-INCR-INVENTORY-stock-subledger.md) fechou dois pontos que
  este texto reabre: sem superfície pública (F-INV2, linha 210) e baixa só pela venda (F-INV7, linha 215). Também cria um
  segundo fato gerador de lançamento para o subrazão, além do CMV (D2, linha 133). Isso não cabe em emenda.
- **Autorização para escrever:** dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)"; onda 1, "Buscar
  defeitos e features importantes nos módulos de produto e vendas"; e as respostas aos forks deste assunto (§2). Não autoriza código.
- **Lei lida:** dossiê [`estoque-inicial-perda-consumo`](../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md).
- **Detalhe de comportamento, contratos e PRs:** [BRIEF](../accounting/BE-INCR-ESTOQUE-COM-VALOR-brief.md).

## 1. Contexto (tudo aberto nesta sessão; grau `verificado`, salvo onde dito)

- `receiveStock` grava só o subrazão e nunca lança no razão (`InventoryService.ts:67-68`, `:141-205`). Tem três
  chamadores, todos no Contas a Pagar (`PayableService.ts:504`, `:703`, `:1426`).
- A movimentação manual soma só em `productUnits.stock` (`StockMovementsApplyPlugin.ts:87-99`). Editar e apagar
  movimento também mudam o físico, sem olhar `isSystem` nem a origem da linha (`:101-149`).
- A venda baixa o físico direto pelo repositório, sem passar pelo plugin de movimentação (`stockSync.ts:159`, `:233-251`).
- Produto sem item valorado derruba o custo da venda inteira (`InventoryService.ts:233-239`). O reconcile grava a
  pendência como `FAILED`, sem classificar (`accountingSyncReconcile.job.ts:1198-1217`).
- A passada do CMV só enxerga venda alterada desde a marca d'água (`accountingSyncReconcile.job.ts:1984`, `:2162-2172`).
  Venda antiga só volta pela bandeja de pendências (`retryOneReconcilePendingItem`, `:2615-2636`).
- A baixa do subrazão e o lançamento do CMV são dois commits (`InventoryService.ts:69-73`). Com o mês fechado, o
  subrazão já desceu e o lançamento não existe.
- O CAS de baixa confere só a quantidade (`InventoryRepository.ts:162-173`): um estorno pode deixar o valor negativo
  (lacuna `L-20261222-130603-d3b8`).
- A linha física do Contas a Pagar é idempotente só por leitura antes da escrita; o próprio arquivo declara a corrida
  de dois pedidos simultâneos (`PhysicalStockSync.ts:25-28`).
- A conta de controle é `1.1.3.01` (`ChartOfAccountsFixture.ts:47`, `:256`). O tie-out de estoque já existe:
  `saldo(1.1.3.01) − Σ totalValueCents` (`TieOutDiagnosticService.ts:223-240`, `:276`; rota `routes/accounting.ts:273`).
- O balanço de abertura importado vira **um** lançamento com `sourceType = 'ACCOUNTING_OPENING_BALANCE_IMPORT'`
  (`DataExchangeImportService.ts:291-318`).
- O molde de "intenção antes dos efeitos" é o cancelamento de título: CAS para `CANCELLING` com data, motivo e ator
  (`PayableService.ts:1004-1028`), pré-cheques de leitura (`:1045-1068`) e rotina de passos idempotentes (`:1086-1134`).

## 2. O que o dono já decidiu (22/12/2026, literal em `respostas-dono-2212`, a caminho da `main` no #1748)

| Fork | Resposta | Efeito aqui |
|---|---|---|
| F-EV-1 | "Lançar no estoque (Recomendado)": "Entra como estoque pelo preço de compra, contra uma conta provisória de abertura, como no ERPNext. Vira custo na venda. A tela mostra o que falta o contador classificar, e o sistema não conta em dobro se o balanço de abertura já trouxe o estoque." | D4 e D5 |
| F-EV-6 | "Barrar entrada e saída (Recomendado)" | D3 |
| F-EV-5 | Não é fork: quem já movimenta estoque, com auditoria | hoje é só o dono da conta (D3) |
| F-EV-2 e F-EV-3 | Seguem a lei; o ambíguo vai ao contador; sobra de contagem não lança até ele responder | D6 |

## 3. Decisão proposta

### D1 — Um documento de ajuste, Prisma first-class
`StockAdjustment` (cabeçalho) e `StockAdjustmentLine` (uma linha por produto). Tipos: `OPENING` (carga inicial),
`VALUATION` (dar valor ao físico que já existe), `COUNT` (contagem), `LOSS` (perda, quebra e furto) e `CONSUMPTION`
(uso interno). Aplicado não se edita: corrige-se com estorno e ajuste novo. A carga estornada pode ser refeita: a regra
da carga inicial olha entrada **viva** no subrazão, não qualquer movimento (BRIEF, EV-6).
Por que Prisma: a lei desenha igual para todos (levantamento e avaliação do estoque, RIR/2018 arts. 276, 304 e 305) e o
caso pede atomicidade entre documento e subrazão (Contrato §2.1).

### D2 — Intenção e primeiro efeito na mesma transação; o resto por passos retomáveis
Estados: `DRAFT` → `APPLYING` → `APPLIED` → `REVERSING` → `REVERSED`.

1. **Uma transação** grava a intenção (`APPLYING` ou `REVERSING`, com data, motivo e ator) **e** o movimento do
   subrazão de todas as linhas. É o único passo com CAS autoritativo (quantidade **e** valor). Se uma linha recusa,
   nada é gravado: nem a intenção. Documento e subrazão são Prisma no mesmo banco, então a transação é real.
2. Passos seguintes, cada um idempotente pela chave do ajuste: **físico → razão → retomada das vendas sem custo**.
   O físico vem antes do razão porque é o que pode recusar por reserva (`StockMovementsApplyPlugin.ts:96`, `:156-160`).
3. Fecha em `APPLIED` ou `REVERSED`.

O razão é commit separado (o `postEntry` abre transação raiz, `InventoryService.ts:70-72`). O físico é tabela
dinâmica, fora da transação. Por isso há intenção gravada e retomada pelo reconcile.

**Posse exclusiva (fecha a corrida do `PhysicalStockSync.ts:27-28`).** Só executa passos quem toma a posse do ajuste:
`updateMany` condicional em `leaseOwner`/`leaseUntil`, validade de 120 s, renovada antes de cada linha física. Pedido
repetido e reconcile que acham a posse viva não executam nada. Resíduo: um processo travado por mais de 120 s dentro
de uma única escrita; a passada físico × subrazão acusa (`accountingSyncReconcile.job.ts:1839-1904`).

**Se algo muda depois da transação** (reserva sobe, período fecha): o passo recusa e o ajuste fica na intenção, com
`blockedReason`. Saídas: tentar de novo; trocar a data enquanto o razão não foi lançado (lançamento novo sempre em
período aberto, `ADR-INCR-AP-accounts-payable.md:134-136`; mês `HARD_CLOSED` não reabre, `PeriodService.ts:158-173`);
ou desistir. **Desistir e estornar passam pela mesma transação do item 1**: se a mercadoria já saiu, respondem 409 e o
ajuste **fica onde estava**. Nenhum ajuste fica preso em `REVERSING` por falta de saldo.

### D3 — O motor não recebe serviço Prisma; a barreira é do próprio motor
Nenhum serviço Prisma entra em `DynamicTableService`, `RuleContext` ou plugin. O plugin de movimentação ganha só
validação com dado de tabela dinâmica:
- linha com `detailKey` de prefixo `ACCOUNTING_` só nasce, muda ou some com `isSystem` (hoje só o nascimento da
  `ACCOUNTING_PAYABLE:` é guardado, `StockMovementsApplyPlugin.ts:47-48`);
- produto com `usageType` `Sale` ou `Both` (`SelectPresets.ts:69-76`) não aceita entrada manual, nem edição ou
  exclusão de movimento, sem `isSystem`. A saída manual é barrada quando a perda existir (BRIEF, EV-22).

As rotas novas ficam em `/api/accounting`, família `só dono` no gate do funcionário (`tenantMemberGate.ts:31`, `:63`).
A tabela dinâmica também é `só dono` (`:81`). Este ADR não abre nada ao funcionário.

### D4 — Carga inicial e valoração lançam contra conta provisória de abertura (F-EV-1)
`D 1.1.3.01 Mercadorias para Revenda / C conta provisória de abertura`, pelo custo informado. Vira custo na venda
(Lei 6.404/1976 art. 183, II, e art. 187, II; RIR/2018 arts. 301 e 305). Conta de resultado não serve de contrapartida:
é a regra do ERPNext (`frappe/erpnext@d22758970`, `stock_entry.py:1152-1158`, lida na pesquisa de 22/12).
Código e natureza da conta são do contador. Proposta a levar: `2.3.4.01 Saldos de Abertura a Classificar`, patrimônio
líquido. `2.3.4` está livre na fixture, nos kits, nos PRE-ADRs e nos PRs abertos (busca de 22/12). A conta nasce só na
unidade que lança uma carga; o código é reservado ao sistema em todas. No plano padrão, sem código referencial, ela
tiraria a cobertura do referencial de quem nunca usou a carga.

### D5 — Guarda contra contar em dobro, nos dois sentidos
- **Balanço importado antes.** `I` = saldo devedor de `1.1.3.01` nos lançamentos `ACCOUNTING_OPENING_BALANCE_IMPORT`
  não estornados. `C` = soma das coberturas dos ajustes vivos; a cobertura de um ajuste é o `coveredCents` mais as
  compensações vivas menos os descobertos vivos (itens seguintes). Na transação da intenção, o ajuste grava
  `coveredCents = min(valor, max(0, I − C))` e `postCents = valor − coveredCents`. Só `postCents` vai ao razão. O que o
  balanço já trouxe entra só no subrazão.
- **Balanço importado depois.** O sistema não soma de novo: aceita o balanço e lança `D provisória / C 1.1.3.01` pelo
  que se sobrepõe, por ajuste, com origem própria (`inventory.opening_overlap`), retomada pelo reconcile e estorno
  junto com qualquer um dos dois lados (F-EV-7 a, dono, 22/12/2026). Rejeitado: recusar a
  linha de estoque, como o ERPNext (`journal_entry.py:395-412`), porque deixa a abertura parada na mão do contador.
- **Balanço estornado depois da carga.** O estoque que ele cobria ficou sem valor no razão. O sistema estorna as
  compensações e, para a cobertura que veio da carga, lança `D 1.1.3.01 / C provisória` (`inventory.opening_uncovered`).
  Balanço refeito volta a compensar. Invariante: `C ≤ I`, com a cobertura de cada ajuste entre zero e o valor dele.
- **Limite declarado:** estoque que chegou ao razão por lançamento manual comum não é reconhecido como balanço de
  abertura. O tie-out mostra a diferença.

### D6 — Saídas: o servidor registra o fato que a lei pede; a conta é do contador
Perda e quebra guardam "tem laudo ou certificado?" (RIR/2018 art. 303, II). Furto guarda "tem queixa ou inquérito?"
(art. 376). Falta de contagem, perda sem laudo, furto, sobra e uso interno **não lançam** até a resposta do contador
(BRIEF §7). Movimento do subrazão: `ADJUSTMENT`, que existe e não tem uso (`Inventory.model.ts:16`).

### D7 — Venda com produto sem valor
Fica o D2 de julho: um lançamento de CMV por venda. A pendência passa a nomear o produto (`STOCK_NOT_VALUED`). "Vendido
sem custo" conta só venda `Finalized` **sem movimento `COGS`** do produto: venda cujo subrazão já baixou e cujo
lançamento parou em mês fechado não entra na conta.

### D8 — Movimentos e chaves
`OPENING` e `VALUATION` gravam `INBOUND`. Estorno grava `REVERSAL` ao valor original da linha (D8 de julho) e só passa
se quantidade **e valor** do item cobrem a linha. `sourceType = 'inventory.adjustment'`, `sourceId = id do ajuste`
(estorno: `<id>:reversal`). Linha física: `detailKey = 'ACCOUNTING_ADJUST:<id>:<productRef>'` (estorno: sufixo `:R`).

## 4. O que este ADR não decide
Contas das saídas e da sobra (contador). CMV de venda cujo mês está `HARD_CLOSED` (lacuna
na caixa, BRIEF §8). Transferência entre unidades, fração de quantidade, FIFO, lote e ICMS da perda: fora.

## 5. Consequências
- Uma migration aditiva (duas tabelas). Reverter o código deixa as tabelas órfãs e os lançamentos feitos.
- O plano de contas canônico ganha a conta provisória de abertura e, com o contador, a folha `4.10 Perdas de Estoque`.
  `4.8` é da perda de crédito de cliente (`PRE-ADR-VENDA-RECEBIVEL.md:87`); as duas não dividem código.
- A regra "sem superfície pública" (F-INV2) e "baixa só pela venda" (F-INV7) do ADR de julho deixam de valer.
- O tie-out físico × subrazão × razão passa a ter como fechar para quem não comprou pelo Contas a Pagar.
