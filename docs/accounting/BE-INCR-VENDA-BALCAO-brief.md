# BE-INCR-VENDA-BALCAO — rascunho editável, orçamento, desconto por item, comprovante, troca, leitor e atalhos (BRIEF, servidor e tela)

> **Verdade:** o BRIEF cobre os oito pontos da lacuna, em 7 PRs, sem fork pendente (o F-VB-1 foi respondido em 22/12).
> Dez dúvidas de produto foram respondidas pelo Odoo e pelo ERPNext. Nenhum lançamento contábil novo nasce aqui.
> **Risco:** falta o `executa`. A troca depende de três entregas ainda fora da `main` (crédito do cliente, estoque na
> devolução e a correção da reserva dobrada). E a nota da venda nova paga com crédito do cliente é recusada até o contador
> responder a P-PM-1. Nenhum teste foi rodado: são leituras de código e contas no papel.

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`f5b7e0237`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** o operador abre um rascunho e muda itens, quantidade, cliente e desconto. Salva um orçamento com
  número e validade, imprime, e depois o transforma em venda. Dá desconto por item ou no total. Imprime um comprovante
  que diz "não é documento fiscal". Faz a troca de um produto: devolve a venda, o valor vira crédito e paga a venda nova.
  Lê o código de barras e usa a venda só com o teclado. Acha o cliente por nome, telefone ou CPF.
- **O que não muda:** o pagamento (é do `PAGAMENTO-MISTO`), a nota, o lançamento da venda e o da devolução, a venda de pacote.
- **O que você já decidiu:** a troca sai valendo para a venda inteira; trocar 1 produto de uma venda com 3 passa a valer
  quando a devolução por item ficar pronta, em BRIEF próprio (F-VB-1, §8).
- **O que vai ao contador, sem travar o resto:** qual documento registra a entrada do produto trocado quando a venda
  teve nota (P-VB-1).
- **Tamanho:** 7 PRs (contrato; rascunho; orçamento; comprovante; troca; tela de balcão; telas de orçamento, comprovante e troca).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`VENDA-BALCAO`](../plano/nos/VENDA-BALCAO.md), começo da onda 2. Lacuna `L-20261222-123507-b254` |
| Autorização | Dono, chat, 22/12/2026, botão da caixa de próximo passo. Pergunta: "Planejo também o cadastro de produto e a venda de balcão?". Resposta: **"Sim, planejar os dois"**. **Cobre exatamente o item?** Sim: nó e BRIEF da lacuna `b254`, que lista os oito pontos. Não cobre código |
| Forks herdados | F-CP-1 (a) e F-CP-2 (b), dono, 22/12/2026, 12º questionário: "No cadastro do produto (Recomendado)" e "Recusar até corrigir a data (Recomendado)". F-VR-7 (a), 8 (a) e 9 (a2) do [`PRE-ADR-VENDA-RECEBIVEL`](../adr/PRE-ADR-VENDA-RECEBIVEL.md), pelo `PAGAMENTO-MISTO`. F-EF-9 (a) do `EFICIENCIA-FISCAL` (tipo do desconto) |
| Insumos lidos | [`BE-INCR-PAGAMENTO-MISTO-brief.md`](BE-INCR-PAGAMENTO-MISTO-brief.md) (base desta branch); `BE-INCR-CADASTRO-PRODUTO-brief.md` em `origin/dev/brief-cadastro-produto` (`c8d711887`); `BE-INCR-E1-DEVOLUCAO-PRODUTO-brief.md` em `origin/dev/e1-devolucao-forks` (#1737); `BE-INCR-COMISSAO-FUNCIONARIO-brief.md` em `origin/dev/brief-comissao` (só M2, M6 e a base da comissão); [`BE-INCR-EFICIENCIA-FISCAL-brief.md`](BE-INCR-EFICIENCIA-FISCAL-brief.md) (itens 1 e 2); dossiês [`venda-balcao`](../../pesquisas-legais/venda-balcao/relatorio.md) (novo) e [`nfce-balcao-impressao-2026-12`](../../pesquisas-legais/nfce-balcao-impressao-2026-12/relatorio.md); Odoo 20.0 `b90af5a` e ERPNext `version-16` `d227589` (§8.2); o código da §1 |
| Nós vizinhos | Consome: [[PAGAMENTO-MISTO]] (tela de pagamento, crédito do cliente), `CADASTRO-PRODUTO` (busca por código, produto inativo e vencido), `E1-DEVOLUCAO` (#1737: estoque e custo na devolução). É consumido por: `COMISSAO-FUNCIONARIO` (lê o desconto do item) e a NFC-e (lê os itens da venda finalizada) |

## 1. O que foi medido (22/12/2026, `f5b7e0237`)

Caminhos a partir de `server/src/`, salvo quando o caminho vem inteiro. `DT/` = `features/dynamicTables/`.
`FIN/` = `my-app/features/dashboard/category-views/finance/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| B1 | No painel, o rascunho só tem "Finalizar" e "Cancelar". Não há edição de item | `FIN/components/sales/SaleDetailPanel.tsx:112-137` | V |
| B2 | O servidor já deixa mudar item de rascunho: a trava só recusa venda `Finalized` | `DT/rules/plugins/sales/saleItems.ts:173-180`; `DT/rules/plugins/SalesPlugin.ts:86, 243, 327` | V |
| B3 | A tela cria a venda e cada item em pedidos separados, com os itens em paralelo | `FIN/services/FinanceService.ts:35-57`; `FIN/hooks/sales/useSalesCreateForm.ts:287-295` | V |
| B4 | `toSaleItemPayload` não manda `discountCents`, `catalogUnitPrice` nem `discountKind` | `FIN/services/FinanceService.ts:15-29` | V |
| B5 | O servidor aceita desconto por item: exige `discountKind` no cabeçalho, Σ dos itens = desconto da venda (± 1 centavo), 0 ≤ desconto ≤ quantidade × catálogo, e preço = catálogo quando há `catalogUnitPrice` | `DT/rules/plugins/sales/discountGuard.ts:28-82` | V |
| B6 | `catalogUnitPrice` é `readOnly` e **ninguém o grava**: fora de teste, só leitores | `DT/domain/presets/fields/number/NumberPresets.ts:149-158`; busca `catalogUnitPrice` em `server/src` e `my-app` | V |
| B7 | O total da venda só é recalculado quando o **cabeçalho** é atualizado; mudar item não mexe no cabeçalho. Na criação, o total que vem de fora é zerado | `SalesPlugin.ts:218-222, 339-353` | V |
| B8 | Item de produto em rascunho **reserva** estoque ao ser criado, e a reserva segue o item | `SalesPlugin.ts:285-310, 333`; `DT/rules/plugins/sales/stockSync.ts:28-35` | V |
| B9 | Ao finalizar: confere itens, desconto, cliente, agendamento e estoque; baixa estoque e reserva; gera comissão | `SalesPlugin.ts:152-199, 360-367` | V |
| B10 | A venda não mistura produto, serviço e pacote. **Muda antes deste BRIEF:** `BE-INCR-VENDA-MISTA` libera produto com serviço; o pacote continua em venda própria | `saleItems.ts:141-170` | V |
| B11 | Status da venda: `Draft`, `Finalized`, `Cancelled`, `Returned`. Não há orçamento, validade nem número | `DT/domain/presets/fields/select/SelectPresets.ts:32-38`; `DT/domain/presets/modules/finance/SalesModule.ts:28-177` | V |
| B12 | Criar e atualizar linha aceitam transação de fora (`options.tx`); **apagar não aceita** | `DT/services/DynamicTableService.ts:577, 774, 933` | V |
| B13 | A linha de tabela dinâmica não tem coluna de versão para atualização condicional | `server/prisma/schema.prisma:342-354` | V |
| B14 | A ponte do lançamento da venda roda **no controller**, depois do commit, relendo a linha gravada | `controllers/dynamicTablesController.ts:152-166` | V |
| B15 | A devolução é sempre da venda inteira: o DTO tem `tableId`, `saleId` e `reason` | `features/sales/dtos/SalesCancellationDto.ts:12-22`; `features/sales/services/SalesCancellationService.ts:41-110` | V |
| B16 | A devolução não lê nem emite documento fiscal | `SalesCancellationService.ts:49-110` | V |
| B17 | PDF: HTML puro em `lib/` e `htmlToPdf` (um Chromium para o processo). De venda, só existe o de pacote | `lib/pdf.ts:1-27`; `lib/packageSaleReceiptHtml.ts:41`; `features/packages/services/PackageAcceptanceService.ts:163` | V |
| B18 | O seletor de cliente carrega a tabela inteira e filtra pelo rótulo, sensível a acento. Não busca telefone nem CPF | `my-app/features/dashboard/components/forms/RelationSelector.tsx:46-50, 57`; `controllers/dynamicTablesController.ts` (sem `page`/`limit`, devolve tudo) | V |
| B19 | Cliente tem `name`, `email`, `phone` e `taxId` | `DT/domain/presets/modules/people/CustomerModule.ts:32-40` | V |
| B20 | Nenhum `onKeyDown`, campo de código nem atalho na pasta da venda | busca `onKeyDown\|barcode\|autoFocus` em `FIN/components/sales` = vazio | V |
| B21 | As famílias `sales` e `dynamic-tables` são "só dono": o funcionário recebe 403 | `middleware/tenantMemberGate.ts:66-98` | V |
| B22 | Duas finalizações ao mesmo tempo baixam o estoque duas vezes (lacuna `L-20261222-123138-a5c1`) | `DynamicTableService.ts:820` (lido só o registro da lacuna) | I |
| B23 | A busca por código é `GET /api/product-catalog/lookup?code=&unitId=`; responde produto, `isActive`, preço, disponível e `nextExpiryDate`; 404 sem achado, 409 com dois | BRIEF do cadastro, CP-12 e §3 | V (documento) |

## 2. Desenho

### 2.1 Peças

1. **`SaleDraftService`** (`features/sales/services/`), com `SaleDraftPolicy`, controller, rotas em `/api/sales/drafts` e
   Factory. Fica **acima do motor**: chama `createTableData`/`updateTableData` com `options.tx`. Nada entra em
   `DynamicTableService`, `RuleContext` ou `RulePlugin` (Contrato §2.1). A venda continua linha de tabela dinâmica.
2. **`SaleDraftLock`** (Prisma): uma linha por rascunho, com `revision` e `status` (`OPEN`, `FINALIZING`, `CLOSED`). É a
   trava do rascunho, porque a linha da venda não aceita atualização condicional (B13). Mesmo desenho do
   `SaleSettlement` do `PAGAMENTO-MISTO` (§2.1 de lá).
3. **Campos novos em `sales`** (tabela dinâmica, todos `readOnly`): `isQuote`, `quoteValidUntil`, `quotePaymentTerms`,
   `quoteServiceStart`, `quoteServiceEnd`, `exchangeOfSaleId`. Em `products` e no catálogo de serviços (`ServiceModule.ts`): `maxDiscountPercent`.
4. **`SaleDocumentNumber`** (Prisma): número do orçamento e do comprovante, por unidade e tipo.
5. **`SaleExchange`** (Prisma): a intenção da troca e o passo em que ela está.
6. **`SaleReceiptService`** e dois HTML puros em `lib/` (comprovante e orçamento), no molde do B17.
7. **Tela:** `CounterSalePanel` (balcão), com fila de comandos, leitor, atalhos e busca de cliente.

### 2.2 Comandos do rascunho: ordem, trava e repetição

Todo comando que muda o rascunho recebe `expectedRevision` e segue a mesma ordem.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | venda existe, é da conta e está `Draft` (molde `SalesCancellationService.ts:55-66`); regras do comando (§4) | **sim**: 400, 404. Nada gravado |
| 2. Uma transação | (a) cria o `SaleDraftLock` se o rascunho é antigo; (b) **trava**: `revision += 1` só se `status = OPEN` e `revision = expectedRevision`; (c) escreve os itens com `options.tx`; (d) atualiza o cabeçalho com `options.tx`, o que recalcula o total (B7); (e) auditoria | **sim**: é a checagem que vale. Falhou, desfaz tudo |

- **Dois operadores no mesmo rascunho:** os dois passam no passo 1; só um passa no 2(b). O outro recebe 409
  `DRAFT_CHANGED` com a revisão atual, e a tela recarrega o rascunho e mostra "outra pessoa mudou esta venda".
- **Remover item** é a exceção (B12): (i) transação da trava; (ii) `deleteTableData`, que abre a própria transação;
  (iii) atualização do cabeçalho. Caiu depois do (i): o item continua lá e o operador repete. Caiu depois do (ii): o
  total do cabeçalho fica velho. Por isso a leitura do rascunho **sempre soma os itens** e nunca confia no cabeçalho,
  e a finalização recalcula (`SalesPlugin.ts:344`). Rascunho não tem lançamento: nada a estornar.
- **Preço:** o operador não digita preço. O serviço lê o preço do catálogo (produto: `salePrice` da unidade; serviço: o
  preço do cadastro) e grava `unitPrice` e `catalogUnitPrice` iguais, por `isSystem` (B6). Preço menor é desconto.
  Catálogo sem preço: o comando aceita `unitPriceCents`, que vira os dois campos.
- **Rascunho de pacote** fica na tela de hoje: os comandos respondem 400 `DRAFT_KIND_NOT_SUPPORTED`.

### 2.3 Desconto

- **Por item:** `discountCents` na linha. O serviço recusa, antes de gravar: fora de 0 a quantidade × preço (400
  `DESCONTO_ITEM_FORA_DA_FAIXA`, a regra do B5) e acima do teto do cadastro (400 `DISCOUNT_ABOVE_ITEM_LIMIT`, com o teto).
- **No total:** o operador digita valor ou percentual. O serviço divide entre os itens com a função pura que já existe
  (`features/sales/models/discountAllocation.ts`, critério `PROPORCIONAL_CATALOGO`: peso = preço × quantidade, resto no
  último item) e grava o resultado em cada item. Um desconto no total **substitui** os descontos por item.
- **Cabeçalho:** `discountAmount` = Σ dos itens e `discountKind = UNCONDITIONAL`, sempre. Assim as regras (i) e (ii) do
  B5 passam na finalização. `CONDITIONAL` não é oferecido no balcão.
- **Teto:** `maxDiscountPercent` do produto ou do serviço (0 a 100, opcional). Vale para todos, inclusive o dono
  (`RESPONDIDO`, §8.2). Teto por papel fica fora (lacuna `L-20261222-182411-5984`).
- A comissão já planejada usa o valor da linha menos `discountCents` (BRIEF da comissão, linhas 98-99): nada a fazer aqui.

### 2.4 Orçamento

- Orçamento é um rascunho com `isQuote = true` (`RESPONDIDO`, §8.2). Ganha número na criação e validade.
- **Validade:** 10 dias por padrão, de 1 a 365 (CDC, art. 40, § 1º: "salvo estipulação em contrário").
- **Orçamento de serviço** só é emitido com condições de pagamento e datas de início e fim (CDC, art. 40, caput):
  sem elas, 400 `QUOTE_SERVICE_FIELDS_REQUIRED`.
- **Não reserva estoque.** A reserva do B8 passa a pular item cuja venda tem `isQuote = true`, e descartar um
  orçamento não solta reserva (`stockSync.ts:203`), porque ele nunca reservou.
- **Virar venda** (`convert`): uma atualização do cabeçalho `isQuote: true → false`. O plugin, no `beforeUpdate`,
  confere a disponibilidade de **todos** os itens e recusa com a lista dos que faltam (400 `INSUFFICIENT_STOCK`); no
  `afterUpdate`, reserva. Tudo na transação dessa atualização. Depois disso é um rascunho comum.
- **Vencido:** `convert` e `finalize` recusam com 400 `QUOTE_EXPIRED` (`RESPONDIDO`, fonte ERPNext). O operador
  **renova**: nova validade e preços de hoje. Desconto que não couber mais é zerado e vem listado na resposta.
- **Dentro da validade,** o preço do orçamento vale, mesmo que o catálogo tenha mudado (CDC, arts. 30 e 40, § 2º).

### 2.5 Finalizar

`POST /api/sales/drafts/:saleId/finalize`.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | rascunho com item; orçamento não vencido; preço gravado × catálogo; teto de desconto | **sim**. Nada gravado |
| 2. Trava | `OPEN → FINALIZING`, só com a revisão esperada | **sim**: 409 `DRAFT_CHANGED` |
| 3. Orçamento | se `isQuote`, faz o `convert` do §2.4 | **sim**: `INSUFFICIENT_STOCK`; a trava volta a `OPEN` |
| 4. Venda | `updateTableData` com `status: Finalized` e os totais. O plugin baixa estoque e gera comissão (B9) | **sim**: qualquer 400 do plugin; a trava volta a `OPEN` e o erro é repassado |
| 5. Depois do commit | relê a linha e chama as pontes do B14 (`maybeSyncSaleFinalized`, `maybeSyncSalePackageSold`) e `afterDataWrite` | não: o reprocessamento refaz o que faltar (`jobs/accountingSyncReconcile.job.ts:537-585`, **I**) |
| 6. Fecho | `FINALIZING → CLOSED` | não |

- **Queda entre 2 e 4:** venda `Draft` com trava `FINALIZING`. O próximo comando lê a venda: ainda `Draft` → a trava
  volta a `OPEN` e o comando segue.
- **Queda entre 4 e 6:** venda `Finalized` com trava `FINALIZING`. Qualquer leitura fecha a trava. O lançamento é do reprocessamento.
- **Pedido repetido:** venda já `Finalized` e trava `CLOSED` ou `FINALIZING` → 200 com a venda e `alreadyFinalized: true`, sem efeito.
- **Duas finalizações ao mesmo tempo** por esta rota: só uma passa no passo 2. A rota genérica continua exposta ao B22
  (dependência, §13).
- **Preço que mudou** (rascunho comum ou item sem `catalogUnitPrice`): 409 `DRAFT_PRICE_CHANGED`, com o preço gravado e
  o de hoje por item. O operador reenvia com `priceDecision`: `KEEP` (vende pelo gravado) ou `UPDATE` (regrava e
  finaliza). Não há mudança silenciosa (`RESPONDIDO`, §8.2).
- **Estoque que acaba:** rascunho comum reserva ao incluir o item (B8), então não perde o produto. Orçamento não
  reserva: a falta aparece no `convert`.
- **Produto inativo ou vencido:** a recusa é do `CADASTRO-PRODUTO` (CP-3 e CP-11). O balcão repassa o erro e a tela
  mostra o motivo. Nome do código de erro do CP-11: **A** (`PRODUCT_EXPIRED`), a conferir quando aquele PR existir.

### 2.6 Comprovante

- `GET /api/sales/:saleId/receipt.pdf?format=thermal|a4`, só para venda `Finalized` ou `Returned`.
- Traz: nome e CNPJ da unidade, número do comprovante, data e hora, quem vendeu, nome do cliente, itens (quantidade,
  preço, desconto, total), subtotal, desconto, total, os pagamentos (meio, valor, troco) ou "pagamento pendente", e o
  crédito gerado. CPF, telefone e e-mail do cliente **não** saem.
- Em destaque: **"NÃO É DOCUMENTO FISCAL"** (Ajuste SINIEF 19/16, cl. 10ª, § 4º). Se a venda tem nota autorizada, sai a
  chave de acesso; venda com produto e serviço pode ter duas notas, e saem as duas chaves, cada uma com o seu tipo; se está `Returned`, sai "VENDA DEVOLVIDA".
- O número nasce no primeiro pedido e não muda. O PDF é gerado a cada pedido e não é guardado.
- O comprovante **não supre a nota** (Lei 8.846/1994, arts. 1º e 2º; Lei 8.137/1990, art. 1º, V). Ele não muda a
  conferência de venda sem nota (F-PC-5 a).
- **Orçamento:** `GET /api/sales/drafts/:saleId/quote.pdf`, com número, emissão, validade, itens, condições e
  "ORÇAMENTO — NÃO É DOCUMENTO FISCAL".
- **Chromium fora do ar:** 503 `PDF_UNAVAILABLE`. A venda não depende do PDF.

### 2.7 Troca

A troca é **devolução + venda nova**, em dois documentos (`RESPONDIDO`, §8.2). O que as liga é o crédito do cliente.
Vale só quando **todos** os itens da venda voltam (F-VB-1, opção a). A devolução por item, em BRIEF próprio, abre o
subconjunto.

`POST /api/sales/:saleId/exchange`, com `idempotencyKey` e os itens novos.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | venda `Finalized`, só de produto (a que tem serviço junto recusa até a devolução por item), com cliente cadastrado; a guarda da devolução aceitaria (leitura); itens novos válidos; período de hoje aberto | **sim**. Nada gravado |
| 2. Uma transação | grava `SaleExchange` `STARTED` (única por venda de origem) e cria o rascunho novo, com `exchangeOfSaleId` | **sim**: estoque, inativo, vencido, teto. Falhou, desfaz tudo |
| 3. Devolução | `SalesCancellationService.return_` da venda de origem | **sim**: a guarda é a checagem que vale. Recusou → descarta o rascunho novo (solta a reserva), `FAILED`, repassa o 400 |
| 4. Crédito | se a venda de origem estava paga: `from-return` do `PAGAMENTO-MISTO` (§2.6 de lá) pelo valor pago | não recusa para sempre: espera o `sale.returned` lançado; fica `RETURNED` |
| 5. Fecho | `CREDITED → DONE`; a tela abre o rascunho novo | não |

- **A intenção fica gravada antes dos efeitos** (molde `driveCancelling`, `features/accounting/services/PayableService.ts:974`).
  O passo que não tem volta (3) vem depois do que tem (2).
- **Quem retoma:** `POST /api/sales/exchanges/:id/resume` (a tela chama ao abrir uma troca incompleta) e o passe novo
  `reconcileSaleExchanges` do reprocessamento, que repete os passos 4 e 5. Troca `STARTED` com a venda de origem ainda
  `Finalized` há mais de 15 minutos: descarta o rascunho e marca `FAILED`.
- **Pedido repetido:** a mesma `idempotencyKey` devolve a troca gravada. Segunda troca da mesma venda: 409 `EXCHANGE_EXISTS`.
- **Item mais caro:** na tela de pagamento (PM-6.1), a linha "Crédito do cliente" vem com `min(crédito, total)`; o
  resto entra por outro meio. **Mais barato:** a sobra continua como crédito do cliente, sem validade (F-VR-9), ou
  sai em dinheiro pelo `ESTORNO-PAGAMENTO`. Nada é aplicado sem o operador confirmar.
- **Venda de origem não paga:** não há crédito; a venda nova é paga normalmente.
- **Cliente avulso:** 400 `EXCHANGE_NEEDS_CUSTOMER` (o crédito é de um cliente cadastrado). A tela oferece cadastrar.
- **Com nota já emitida:** a troca não cancela a nota (o cancelamento da NFC-e só vale por 30 minutos e antes da saída:
  Ajuste SINIEF 19/16, cl. 15ª). A resposta traz `fiscalWarning: ORIGINAL_HAS_FISCAL_DOCUMENT` e a tela avisa que a
  entrada do produto devolvido precisa de documento próprio (P-VB-1; lacuna `L-20261222-182411-4ee4`). **Não bloqueia**,
  igual à devolução de hoje (B16).
- **Estoque e custo** do produto que volta são do BRIEF do E1 (#1737). Sem ele, a troca repete o defeito de hoje.

### 2.8 Tela de balcão

- **Fila:** a tela manda **um comando por vez** e usa a revisão da resposta no seguinte. Duas leituras seguidas viram
  dois comandos em fila, não dois pedidos ao mesmo tempo.
- **Leitor:** o campo "Código" recebe o foco ao abrir e depois de cada comando. `Enter` nele busca o código (B23) e
  inclui o item. Fora do campo, uma sequência de 6 ou mais teclas com menos de 50 ms entre elas, terminada em `Enter`,
  é tratada como leitura: vai para a busca e o `Enter` **não** aciona botão nem confirma janela.
- **`Enter` nunca finaliza.** Finalizar é `F9` e depois confirmar.
- **Código lido duas vezes:** a segunda leitura soma 1 na linha do mesmo produto, se a linha não tem desconto
  (`RESPONDIDO`). Com desconto, nasce linha nova.
- **Código que não existe** (404): "Código 789… não encontrado", som de erro, nada incluído, foco de volta no campo.
  **Dois produtos** (409): lista com até 5 para escolher. **Inativo ou vencido:** mostra o motivo e não inclui.
- **Atalhos:** `F2` código · `F4` cliente · `F7` buscar produto por nome · `F8` salvar orçamento · `F9` finalizar ·
  `↑` `↓` item · `+` `−` quantidade · `Del` remover · `D` desconto do item · `T` desconto no total · `Esc` fecha ·
  `?` lista os atalhos. Letras e sinais só valem fora de campo de texto. `F5`, `F11` e `F12` ficam com o navegador.
- **Cliente:** busca por nome sem acento e sem maiúscula, por telefone e por CPF/CNPJ (só dígitos, a partir de 3), até
  8 resultados, com `↑` `↓` `Enter`. A lista vem de uma carga só (B18). "Cliente avulso" continua.
- **Editar rascunho:** "Editar" no `SaleDetailPanel` abre o rascunho no mesmo painel. "Descartar" chama `discard`.
- **Depois de finalizar:** a tela abre o pagamento (PM-6.1) e oferece "Imprimir comprovante".
- Quatro estados em tudo que lê do servidor (vazio, carregando, erro com "tentar de novo", sem permissão); 375 px sem
  rolagem horizontal; textos em `pt` e `en` em `finance_view`.

## 3. Lançamentos: o que este BRIEF dispara, com números

**Nenhum tipo de lançamento novo e nenhuma conta nova.** A troca encadeia lançamentos que já existem em outros BRIEFs.
Venda de origem de R$ 100,00, paga; venda nova de R$ 130,00 (mais cara) ou R$ 70,00 (mais barata).

| Passo | Origem paga em Pix ou dinheiro | Origem paga no cartão | Quem lança |
|---|---|---|---|
| Devolução | D `3.2` 100 / C `1.1.2.01` 100 | igual, **se a guarda deixar**: cartão ainda não recebido segue barrado (`SalesPlugin.ts:117`), e a troca é recusada no passo 1 | `sale.returned`, hoje |
| Devolução vira crédito | D `1.1.2.01` 100 / C `2.1.1.02` 100 | igual | `PAGAMENTO-MISTO` §2.6 |
| Venda nova (130) | D `1.1.2.01` 130 / C receita 130 | igual | `sale.finalized`, hoje |
| Paga com o crédito | D `2.1.1.02` 100 / C `1.1.2.01` 100 | igual | `sale.payment`, `PAGAMENTO-MISTO` §2.3 |
| Paga a diferença (30) | dinheiro: D `1.1.1.02` 30 / C `1.1.2.01` 30 · Pix: D `1.1.1.01` 30 · cartão: D `1.1.2.02` 30 | igual | idem |
| Saldo final | `1.1.2.01` = 0 e `2.1.1.02` = 0 | igual | — |
| Venda nova de 70 | crédito aplicado 70: D `2.1.1.02` 70 / C `1.1.2.01` 70. Ficam 30 em `2.1.1.02` (crédito) ou saem pelo reembolso | igual | idem; reembolso é do `ESTORNO-PAGAMENTO` |

O dinheiro do pagamento original não se move na troca: ele já está no caixa, no banco ou em `1.1.2.02`. Desconto: a venda
lança pelo total já líquido, como hoje. Finalizar por `SaleDraftService` gera o mesmo `sale.finalized` da rota genérica.

## 4. Contratos (esboço em Zod e Prisma)

```ts
const Cents = z.number().int().min(0).max(99_999_999_99);
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);          // e data de calendário válida, conferida no serviço
const Rev = z.number().int().min(0);

const DraftItemInput = z.object({
  productId: z.string().min(1).optional(), serviceId: z.string().min(1).optional(),   // exatamente um
  quantity: z.number().int().min(1).max(9999),
  discountCents: Cents.default(0),
  unitPriceCents: Cents.optional(),                 // só quando o catálogo não tem preço
  responsibleEmployeeId: z.string().min(1).optional(),
  mergeSameProduct: z.boolean().default(false),     // leitura de código: soma 1 em linha igual sem desconto
}).strict();

// POST /api/sales/drafts
const CreateDraftBody = z.object({
  unitId: z.string().min(1),
  customerId: z.string().min(1).optional(), simpleCustomerName: z.string().trim().min(1).max(120).optional(),
  kind: z.enum(['SALE', 'QUOTE']).default('SALE'),
  quote: z.object({ validUntil: Day.optional(), paymentTerms: z.string().max(500).optional(),
                    serviceStart: Day.optional(), serviceEnd: Day.optional() }).strict().optional(),
  items: z.array(DraftItemInput).max(200).default([]),
}).strict();

// POST   /api/sales/drafts/:saleId/items           { expectedRevision, item: DraftItemInput }
// PATCH  /api/sales/drafts/:saleId/items/:itemId   { expectedRevision, quantity?, discountCents?, responsibleEmployeeId? }
// DELETE /api/sales/drafts/:saleId/items/:itemId   { expectedRevision }
// PATCH  /api/sales/drafts/:saleId                 { expectedRevision, customerId?, simpleCustomerName?, quote? }
// POST   /api/sales/drafts/:saleId/discount        { expectedRevision, totalDiscountCents }     // divide entre os itens
// POST   /api/sales/drafts/:saleId/convert         { expectedRevision }                          // orçamento → rascunho
// POST   /api/sales/drafts/:saleId/renew-quote     { expectedRevision, validUntil }
// POST   /api/sales/drafts/:saleId/discard         { expectedRevision }
// POST   /api/sales/drafts/:saleId/finalize        { expectedRevision, priceDecision?: 'KEEP' | 'UPDATE' }
// GET    /api/sales/drafts/:saleId
const DraftView = z.object({
  saleId: z.string(), revision: Rev, status: z.enum(['Draft', 'Finalized', 'Cancelled']),
  kind: z.enum(['SALE', 'QUOTE']), unitId: z.string(),
  customer: z.object({ id: z.string().nullable(), name: z.string().nullable() }).strict(),
  quote: z.object({ number: z.number().int(), validUntil: Day, expired: z.boolean() }).strict().nullable(),
  items: z.array(z.object({
    id: z.string(), type: z.enum(['Product', 'Service']), refId: z.string(), name: z.string(),
    quantity: z.number().int(), unitPriceCents: Cents, discountCents: Cents, lineTotalCents: Cents,
    catalogPriceNowCents: Cents.nullable(), maxDiscountPercent: z.number().nullable(),
  }).strict()),
  subtotalCents: Cents, discountCents: Cents, totalCents: Cents,          // somados dos itens, não lidos do cabeçalho
  discountsReset: z.array(z.string()).default([]),                          // ids, na resposta do renew-quote
  alreadyFinalized: z.boolean().default(false),
}).strict();
// 400 VALIDATION_ERROR · DRAFT_KIND_NOT_SUPPORTED · DESCONTO_ITEM_FORA_DA_FAIXA · DISCOUNT_ABOVE_ITEM_LIMIT { limitPercent }
//     QUOTE_EXPIRED · QUOTE_SERVICE_FIELDS_REQUIRED · INSUFFICIENT_STOCK { items:[{itemId, available}] } · NOT_A_QUOTE · SALE_NOT_DRAFT
// 404 SALE_NOT_FOUND (inclui venda de outra conta) · ITEM_NOT_FOUND
// 409 DRAFT_CHANGED { revision } · DRAFT_PRICE_CHANGED { items:[{itemId, recordedCents, nowCents}] }
// 403 MEMBER_ROUTE_NOT_ENABLED (funcionário, pelo gate). Nenhum erro de negócio responde 401.

// POST /api/sales/:saleId/exchange
const ExchangeBody = z.object({
  idempotencyKey: z.string().uuid(), tableId: z.string().min(1),
  reason: z.string().trim().min(1).max(500),
  returnItems: z.array(z.string().min(1)).min(1).optional(),   // ausente = todos; subconjunto → 400 PARTIAL_RETURN_UNAVAILABLE (F-VB-1)
  newItems: z.array(DraftItemInput).max(200).default([]),
}).strict();
const ExchangeView = z.object({
  id: z.string(), status: z.enum(['STARTED', 'RETURNED', 'CREDITED', 'DONE', 'FAILED']),
  originalSaleId: z.string(), newSaleId: z.string().nullable(), creditCents: Cents,
  fiscalWarning: z.enum(['ORIGINAL_HAS_FISCAL_DOCUMENT']).nullable(),
}).strict();
// POST /api/sales/exchanges/:id/resume → ExchangeView
// 400 EXCHANGE_NEEDS_CUSTOMER · EXCHANGE_ONLY_PRODUCTS · PARTIAL_RETURN_UNAVAILABLE · (erros da guarda da devolução, repassados)
// 409 EXCHANGE_EXISTS · IDEMPOTENCY_KEY_REUSED

// GET /api/sales/:saleId/receipt.pdf?format=thermal|a4 → application/pdf · 400 SALE_NOT_FINALIZED · 503 PDF_UNAVAILABLE
// GET /api/sales/drafts/:saleId/quote.pdf             → application/pdf · 400 NOT_A_QUOTE · QUOTE_SERVICE_FIELDS_REQUIRED
```

```prisma
model SaleDraftLock {           // trava do rascunho
  id String @id @default(cuid())
  userId String
  unitId String
  saleId String @unique
  revision Int @default(0)
  status String @default("OPEN")          // OPEN | FINALIZING | CLOSED
  updatedAt DateTime @updatedAt
  @@index([userId, unitId, status])
}
model SaleDocumentNumber {      // número do orçamento (QUOTE) e do comprovante (RECEIPT)
  id String @id @default(cuid())
  userId String
  unitId String
  kind String
  saleId String
  number Int
  createdAt DateTime @default(now())
  @@unique([userId, unitId, kind, saleId])
  @@unique([userId, unitId, kind, number])
}
model SaleExchange {
  id String @id @default(cuid())
  userId String
  unitId String
  originalSaleId String @unique
  newSaleId String?
  status String                            // STARTED | RETURNED | CREDITED | DONE | FAILED
  creditCents BigInt @default(0)
  idempotencyKey String
  reason String
  actorUserId String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([userId, idempotencyKey])
  @@index([userId, unitId, status])
}
```

Campos de tabela dinâmica (`ISchemaField`): `sales.isQuote` (boolean, padrão `false`, `readOnly`) ·
`sales.quoteValidUntil`, `quoteServiceStart`, `quoteServiceEnd` (string `AAAA-MM-DD`, `readOnly`; **texto**, não `date`,
para gravar o dia escrito) · `sales.quotePaymentTerms` (string ≤ 500, `readOnly`) · `sales.exchangeOfSaleId` (string,
`readOnly`) · `products.maxDiscountPercent` e o mesmo campo no catálogo de serviços (number, 0 a 100, opcional).

**Número sem buraco de concorrência:** o número é `max(number) + 1` lido e gravado na mesma transação; a chave
`(userId, unitId, kind, number)` é a última palavra. Colisão (`P2002`) repete até 3 vezes. Pedido repetido acha a
linha pela chave `(…, saleId)` e devolve o mesmo número.

### Bordas

| Borda | Comandos do rascunho | Finalizar | Troca | Comprovante e orçamento |
|---|---|---|---|---|
| Dado antigo | rascunho sem trava: a trava nasce com revisão 0; item sem `catalogUnitPrice`: o preço gravado vale como catálogo (B5, legado); desconto só no cabeçalho: é mostrado como "no total" e o primeiro comando de desconto o divide | igual | venda sem `SalePayment` (caminho antigo): o crédito segue a regra do `PAGAMENTO-MISTO` §2.4 | venda antiga ganha número no primeiro pedido |
| Repetição | revisão já usada → 409 `DRAFT_CHANGED`; a tela recarrega | 200 `alreadyFinalized` | mesma chave → mesma troca | mesmo número |
| Concorrência | um vence na trava; o outro 409 (critério 5) | um vence (critério 13) | chave única por venda de origem (critério 27) | chave única do número (critério 23) |
| Uso errado | id inexistente → 404; venda de outra conta → 404; quantidade 0 → 400; pacote junto de produto ou serviço → 400 do plugin (B10) | rascunho vazio → 400 do plugin | venda `Draft` → 400; serviço → 400 | venda `Draft` → 400 |
| Quem pode | dono da conta com `canManageData` em `sales`; funcionário 403 pelo gate (B21) | igual | igual | igual |
| Contagem e limite | 200 itens por rascunho (**recusa**); 8 clientes na busca (só impresso) | — | 1 troca viva por venda (**recusa**) | — |
| Efeito ao lado | reserva de estoque pelo plugin; 1 evento de auditoria por comando de desconto | estoque, comissão, métricas do cliente (plugin); lançamento (ponte) | devolução, crédito, rascunho novo | linha em `SaleDocumentNumber` |
| Formato gravado | `discountCents` inteiro; `catalogUnitPrice` em reais com 2 casas, como o campo | — | `exchangeOfSaleId` na venda nova | PDF não guardado |

## 5. Checklist numerado

Cada item é um commit, com o id no título.

**PR-0 — contrato**
- **VB-0.1** Migração com `SaleDraftLock`, `SaleDocumentNumber` e `SaleExchange`. Só cria tabela.
- **VB-0.2** Campos novos de `sales`, `products` e do catálogo de serviços nos presets. Chegam às contas instaladas
  pelo `PresetSyncService` (só aditivo). Serviço: `DT/domain/presets/modules/service/ServiceModule.ts` (preço em `price`, linha 34).
- **VB-0.3** DTOs Zod `.strict()` do §4 em `features/sales/dtos/` e snapshot de shape, sem reordenar o que existe.
- **VB-0.4** `server/src/lib/saleDraftMath.ts`, puro: junta leitura repetida, confere teto de desconto, compara preço
  gravado × catálogo, e "vencido" pelo dia escrito (o dia de hoje vem de fora, em `America/Sao_Paulo`).
- **VB-0.5** Eventos novos na allowlist de `features/accounting/domain/audit/auditCanonical.ts`: `sale.draft.discount`,
  `sale.quote.issued`, `sale.quote.converted`, `sale.exchange.started`, `sale.exchange.done`. Nenhum grava nome,
  telefone ou CPF.

**PR-1 — rascunho no servidor**
- **VB-1.1** `SaleDraftRepository` (trava e número) e `SaleDraftPolicy`.
- **VB-1.2** `SaleDraftService.create` e `get`: cabeçalho e itens numa transação; a leitura soma os itens.
- **VB-1.3** Incluir, mudar e remover item, com a ordem do §2.2 e a junção de leitura repetida.
- **VB-1.4** Preço do catálogo, `catalogUnitPrice` por `isSystem`, e a recusa de rascunho de pacote.
- **VB-1.5** Desconto por item, desconto no total e teto (§2.3). Auditoria com valor, item e quem deu.
- **VB-1.6** `discard`: rascunho → `Cancelled` pela atualização comum (o plugin solta a reserva), trava `CLOSED`.
- **VB-1.7** `finalize` com os seis passos do §2.5 e a volta da trava.
- **VB-1.8** Controller, rotas em `routes/sales.ts`, Factory, OpenAPI (`routes/docs/sales.paths.ts`) e a guarda de
  contagem de caminhos. **Nenhuma família nova:** `sales` já está no gate como "só dono" e continua assim.

**PR-2 — orçamento**
- **VB-2.1** Criar orçamento com número, validade padrão de 10 dias e os campos de serviço.
- **VB-2.2** Plugin: item de orçamento não reserva (`stockSync.ts:28-35` e `SalesPlugin.ts:285-297`) e orçamento
  cancelado não baixa reserva (`processSaleStockUpdate`).
- **VB-2.3** Plugin: `isQuote: true → false` confere todos os itens e reserva, na mesma atualização.
- **VB-2.4** `convert` e `renew-quote` no serviço; `finalize` de orçamento passa pelo `convert`.
- **VB-2.5** `lib/saleQuoteHtml.ts` (puro) e a rota do PDF.
- **VB-2.6** `scripts/sale-quotes-open.ts`: lista os orçamentos abertos por conta (usado antes de reverter, §7).

**PR-3 — comprovante**
- **VB-3.1** `lib/saleReceiptHtml.ts`, puro, com `escapeHtml` e `centsToBRL` de `lib/receiptHtml.ts`.
- **VB-3.2** `SaleReceiptService`: lê venda, itens, unidade e pagamentos (leitura pública do `PAGAMENTO-MISTO`; sem
  ela, "pagamento registrado" pelo `paymentMethod` da venda), pede o número e gera o PDF.
- **VB-3.3** Rota, controller, Factory, OpenAPI e 503 `PDF_UNAVAILABLE`.

**PR-4 — troca**
- **VB-4.1** `SaleExchangeRepository` e `SaleExchangeService.start` com os cinco passos do §2.7.
- **VB-4.2** `resume` e o descarte da troca que ficou em `STARTED`.
- **VB-4.3** Passe `reconcileSaleExchanges` em `jobs/accountingSyncReconcile.job.ts`.
- **VB-4.4** `fiscalWarning`: leitura de "a venda tem documento autorizado" por uma porta em
  `features/accounting/public/`, criada neste item (hoje não existe, §10). Só leitura.
- **VB-4.5** Rota, controller, Factory e OpenAPI.

**PR-5 — tela de balcão**
- **VB-5.1** `counterSale.service.ts` (cliente tipado das rotas) e `useCounterSale` (estado, fila de comandos, revisão).
- **VB-5.2** `useBarcodeScanner` (campo de código e a detecção de rajada) e a chamada da busca por código.
- **VB-5.3** `useCounterHotkeys` e a janela `?` com a lista.
- **VB-5.4** `CounterSalePanel`: itens, quantidade, desconto por item e no total, com o teto mostrado.
- **VB-5.5** `CustomerSearchBox` (§2.8).
- **VB-5.6** "Editar" e "Descartar" no `SaleDetailPanel`; botão "Balcão" na `SalesView`.
- **VB-5.7** Quatro estados, 375 px, textos `pt`/`en` e os testes de teclado.

**PR-6 — telas de orçamento, comprovante e troca**
- **VB-6.1** Salvar, renovar e converter orçamento; selo "vence em N dias" e "vencido" na lista de vendas.
- **VB-6.2** Aviso de preço que mudou, com "manter" e "atualizar".
- **VB-6.3** "Imprimir comprovante" e "Imprimir orçamento" (abre o PDF; erro 503 com "tentar de novo").
- **VB-6.4** "Trocar" na venda finalizada de produto: motivo, itens novos, aviso de nota emitida, troca incompleta
  com "continuar".
- **VB-6.5** Quatro estados, 375 px, teclado e `pt`/`en`.

## 6. Testes-guarda que falhariam hoje

| Teste | Hoje |
|---|---|
| `SaleDraftService.concurrency.integration.test.ts` (critério 5) | não existe trava: os dois comandos gravam |
| `SaleDraftService.create.integration.test.ts` (critério 1) | a venda nasce em N+1 pedidos (B3) |
| `discountGuard` com `catalogUnitPrice` gravado (critério 8) | ninguém grava o campo (B6) |
| `SalesPlugin.quote.integration.test.ts` (critério 15) | todo item de rascunho reserva (B8) |
| `saleReceiptHtml.unit.test.ts` (critério 21) | não existe comprovante de venda |
| `SaleExchangeService.integration.test.ts` (critério 25) | não existe troca |
| `CounterSalePanel.scanner.test.tsx` (critérios 30 e 31) | nenhum campo de código (B20) |

## Critérios de aceite (DoR)

**Rascunho**
1. **Dado** uma unidade com o produto A (R$ 50,00), **quando** o operador cria um rascunho com 2 de A, **então** existem
   a venda e o item, `catalogUnitPrice` = 50,00, total 100,00 e reserva de 2, numa só transação —
   *Verificação:* `*.integration.test.ts`
2. **Dado** esse rascunho na revisão 1, **quando** o operador muda a quantidade para 3, **então** a revisão vai a 2, o
   total a 150,00 e a reserva a 3 — *Verificação:* `*.integration.test.ts`
3. **Dado** o rascunho, **quando** o operador remove o item, **então** o item some, a reserva volta e a leitura do
   rascunho mostra total 0,00 — *Verificação:* `*.integration.test.ts`
4. **Dado** uma falha forçada depois de apagar o item e antes de atualizar o cabeçalho, **quando** o rascunho é lido,
   **então** o total devolvido é a soma dos itens que existem — *Verificação:* `*.integration.test.ts`
5. **Dado** dois comandos com a mesma `expectedRevision`, **quando** chegam ao mesmo tempo, **então** um grava e o
   outro recebe 409 `DRAFT_CHANGED` sem efeito — *Verificação:* `*.integration.test.ts`
6. **Dado** um rascunho de outra conta, **quando** qualquer comando é chamado, **então** responde 404 e nada é lido;
   **e** um funcionário recebe 403 `MEMBER_ROUTE_NOT_ENABLED` — *Verificação:* `*.integration.test.ts`
7. **Dado** um rascunho da unidade 1, **quando** entra um produto sem linha de estoque nessa unidade, **então** responde
   400 e o rascunho não muda — *Verificação:* `*.integration.test.ts`

**Desconto**
8. **Dado** um item de 100,00, **quando** o operador dá 10,00 de desconto no item e finaliza, **então** o item tem
   `discountCents` 1000, a venda tem `discountAmount` 10,00, `discountKind` `UNCONDITIONAL` e total 90,00 —
   *Verificação:* `*.acceptance.test.ts`
9. **Dado** itens de 60,00 e 40,00, **quando** o operador dá 10,00 no total, **então** os itens ficam com 600 e 400
   centavos e a soma é igual ao desconto da venda — *Verificação:* `*.unit.test.ts`
10. **Dado** um item de 100,00, **quando** o desconto pedido é 120,00, **então** responde 400
    `DESCONTO_ITEM_FORA_DA_FAIXA` e nada é gravado — *Verificação:* `*.integration.test.ts`
11. **Dado** um produto com `maxDiscountPercent` 20, **quando** o desconto pedido é 25 %, **então** responde 400
    `DISCOUNT_ABOVE_ITEM_LIMIT` com `limitPercent: 20`; **e** com 20 % grava — *Verificação:* `*.integration.test.ts`

**Finalizar**
12. **Dado** um rascunho com item, **quando** o operador finaliza, **então** a venda fica `Finalized`, o estoque baixa,
    existe um `sale.finalized` pelo total e a trava fica `CLOSED` — *Verificação:* `*.acceptance.test.ts`
13. **Dado** duas finalizações ao mesmo tempo pela rota nova, **quando** as duas terminam, **então** o estoque baixou
    uma vez e existe um `sale.finalized` — *Verificação:* `*.integration.test.ts`
14. **Dado** um rascunho comum cujo produto passou de 50,00 a 55,00, **quando** o operador finaliza sem
    `priceDecision`, **então** responde 409 `DRAFT_PRICE_CHANGED` com os dois preços; com `KEEP` vende a 50,00; com
    `UPDATE` vende a 55,00 — *Verificação:* `*.integration.test.ts`

**Orçamento**
15. **Dado** um orçamento com 2 de A, **quando** ele é criado, **então** tem número, validade de hoje + 10 dias e a
    reserva de A **não** muda; **e** descartá-lo também não muda a reserva — *Verificação:* `*.integration.test.ts`
16. **Dado** esse orçamento e A com 1 disponível, **quando** o operador o converte, **então** responde 400
    `INSUFFICIENT_STOCK` com A e o disponível, e ele continua orçamento — *Verificação:* `*.integration.test.ts`
17. **Dado** um orçamento com validade de ontem, **quando** o operador finaliza, **então** responde 400
    `QUOTE_EXPIRED`; **e** depois de `renew-quote` os preços são os de hoje e a finalização passa —
    *Verificação:* `*.integration.test.ts`
18. **Dado** um orçamento dentro da validade cujo produto subiu de preço, **quando** o operador finaliza, **então** a
    venda sai pelo preço do orçamento, sem aviso — *Verificação:* `*.integration.test.ts`
19. **Dado** um orçamento de serviço sem datas de início e fim, **quando** o PDF é pedido, **então** responde 400
    `QUOTE_SERVICE_FIELDS_REQUIRED` — *Verificação:* `*.integration.test.ts`
20. **Dado** o dia 31/12 às 22h de São Paulo e validade 31/12, **quando** o vencimento é calculado, **então** o
    orçamento **não** está vencido — *Verificação:* `*.unit.test.ts`

**Comprovante**
21. **Dado** uma venda finalizada de 90,00 com desconto de 10,00 e pagamento em dinheiro com troco, **quando** o HTML
    é gerado, **então** traz "NÃO É DOCUMENTO FISCAL", os itens, o desconto, o total, o troco e **não** traz CPF,
    telefone nem e-mail — *Verificação:* `*.unit.test.ts`
22. **Dado** uma venda em rascunho, **quando** o comprovante é pedido, **então** responde 400 `SALE_NOT_FINALIZED` —
    *Verificação:* `*.integration.test.ts`
23. **Dado** dois pedidos de comprovante da mesma venda ao mesmo tempo, **quando** terminam, **então** os dois trazem o
    mesmo número e a unidade não tem número repetido — *Verificação:* `*.integration.test.ts`
24. **Dado** o gerador de PDF fora do ar, **quando** o comprovante é pedido, **então** responde 503 `PDF_UNAVAILABLE` e
    a venda não muda — *Verificação:* `*.integration.test.ts`

**Troca**
25. **Dado** uma venda finalizada de 100,00, paga em Pix, de cliente cadastrado, **quando** o operador troca por um
    produto de 130,00, **então** a venda de origem fica `Returned`, o cliente tem 100,00 de crédito, existe um rascunho
    novo de 130,00 com `exchangeOfSaleId` e a troca fica `DONE` — *Verificação:* `*.acceptance.test.ts`
26. **Dado** a troca do critério 25, **quando** a venda nova é paga com 100,00 de crédito e 30,00 no cartão, **então**
    `1.1.2.01` e `2.1.1.02` das duas vendas somam zero — *Verificação:* `*.acceptance.test.ts`
27. **Dado** dois pedidos de troca da mesma venda com chaves diferentes, **quando** chegam juntos, **então** um cria a
    troca e o outro recebe 409 `EXCHANGE_EXISTS`; **e** a mesma chave duas vezes devolve a mesma troca —
    *Verificação:* `*.integration.test.ts`
28. **Dado** uma venda que a guarda da devolução recusa, **quando** a troca é pedida, **então** responde o 400 da
    guarda, não sobra rascunho novo nem reserva e a venda segue `Finalized` — *Verificação:* `*.integration.test.ts`
29. **Dado** uma queda depois da devolução e antes do crédito, **quando** o `resume` ou o reprocessamento roda,
    **então** o crédito é criado uma vez e a troca chega a `DONE` — *Verificação:* `*.integration.test.ts`

**Tela**
30. **Dado** o painel de balcão aberto, **quando** o leitor manda o mesmo código duas vezes, cada uma com `Enter`,
    **então** há uma linha com quantidade 2, foram dois comandos em fila e a venda **não** foi finalizada —
    *Verificação:* `*.test.tsx`
31. **Dado** o painel, **quando** o código lido não existe, **então** aparece "não encontrado", nada entra na venda e o
    foco volta ao campo de código — *Verificação:* `*.test.tsx`
32. **Dado** o foco num campo de quantidade, **quando** chegam 13 dígitos em menos de 50 ms cada e `Enter`, **então** o
    valor do campo não muda e o código vai para a busca — *Verificação:* `*.test.tsx`
33. **Dado** a leitura de um produto vencido ou inativo, **quando** a busca responde, **então** a tela mostra o motivo
    e não inclui o item — *Verificação:* `*.test.tsx`
34. **Dado** clientes "João Souza" e "Joana", **quando** o operador digita "joao", **então** só "João Souza" aparece;
    **e** digitar 4 dígitos do telefone acha o cliente — *Verificação:* `*.test.tsx`
35. **Dado** o painel a 375 px, **quando** o operador usa só o teclado para incluir dois itens, dar desconto e
    finalizar (`F9` e confirmar), **então** a venda é finalizada sem mouse e sem rolagem horizontal —
    *Verificação:* `*.test.tsx`
36. **Dado** a API fora do ar, **quando** o painel abre, **então** mostra o erro com "tentar de novo"; sem itens mostra
    o vazio; carregando mostra o esqueleto; funcionário vê o aviso de sem permissão — *Verificação:* `*.test.tsx`

- [ ] **Não funcional:** da leitura do código até o item na tela, p95 ≤ 1 s no navegador, com 5.000 produtos na conta, em 20 leituras seguidas (o p95 é o 19º valor) — *Verificação:* `runbook-tela`
- [ ] **Não funcional:** `GET /api/product-catalog/lookup` e `POST /api/sales/drafts/:saleId/items` respondem com p95 ≤ 500 ms no servidor, com 5.000 produtos e 50 mil lançamentos no tenant (alvo "Desempenho, lista" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** a busca de cliente filtra 5.000 clientes em ≤ 50 ms por tecla, medido no teste — *Verificação:* `*.test.tsx`

O alvo de 1 s é **leitura da sessão**: o destino §14 só traz o de lista (500 ms no servidor).

## Fora de escopo

- Pagamento, troco, vários meios, crédito do cliente e sinal: [[PAGAMENTO-MISTO]]. Reembolso em dinheiro: `ESTORNO-PAGAMENTO`.
- Devolução por item (`L-20261222-123806-6f79`) e produto devolvido avariado (`L-20261222-123806-62c1`). A primeira tem
  BRIEF próprio autorizado (F-VB-1).
- Produto e serviço na mesma venda (`L-20261222-182412-9948`): é do `BE-INCR-VENDA-MISTA`, que entra **antes** deste. Venda e rascunho de pacote.
- Teto de desconto por papel e abrir `sales` ao funcionário: [[USUARIOS-DO-TENANT]] (`L-20261222-182411-5984`).
- Nota de entrada na troca com NFC-e emitida (`L-20261222-182411-4ee4`). Emissão, cancelamento e impressão de nota.
- Mandar comprovante ou orçamento por e-mail ou WhatsApp (`L-20261222-182412-4c62`).
- Cadastro do código de barras, produto inativo e produto vencido: `CADASTRO-PRODUTO`. Aqui é só a leitura e a mensagem.
- Balança, etiqueta de preço com peso, gaveta de dinheiro, impressora térmica direta (o PDF vai pela impressão do navegador).
- Venda sem internet. Tabela de preço por cliente. Promoção automática.
- Vencer rascunho comum sozinho: rascunho antigo aparece na lista com a idade e é descartado por uma pessoa.

## 7. Fases, e o que a revisão deve conseguir provar

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | VB-0.1 a 0.5 | `npx jest src/lib/__tests__/saleDraftMath.test.ts --selectProjects unit`; `npx tsc --noEmit`; migração num banco com vendas | nenhuma tabela antiga muda; snapshot sem reordenar; campos novos só aditivos | fecha com a migração e o teste puro verdes |
| **PR-1** | VB-1.1 a 1.8 | integração dos critérios 1 a 14, com `--runInBand`; `npm run check:arch` | `DynamicTableService.ts` sem diff; nada de `features/sales` nem de Prisma importado por `features/dynamicTables/**`; toda escrita depois da trava; total lido = Σ itens; nenhum 401 de negócio | fecha com o `finalize` |
| **PR-2** | VB-2.1 a 2.6 | integração dos critérios 15 a 20 | orçamento nunca tem reserva; rascunho comum sempre tem; `reserved` nunca negativo depois de converter e finalizar | fecha com o PDF do orçamento |
| **PR-3** | VB-3.1 a 3.3 | unit do HTML (critério 21); integração 22 a 24 | a frase "NÃO É DOCUMENTO FISCAL" em todo comprovante; nenhum dado pessoal além do nome; número único por unidade | sessão curta |
| **PR-4** | VB-4.1 a 4.5 | integração dos critérios 25 a 29 | intenção gravada antes da devolução; nenhum efeito antes da transação do passo 2; crédito ≤ valor pago; `SalesCancellationService` e `SaleReturnedMapper` sem mudança de regra | revisor obrigatório (dinheiro) |
| **PR-5** | VB-5.1 a 5.7 | `npx vitest run` na pasta `sales/counter` (critérios 30 a 36); build de produção | um comando em voo por vez; `Enter` nunca finaliza; paridade `pt`/`en` | fecha a tela de balcão |
| **PR-6** | VB-6.1 a 6.5 | `npx vitest run` nos testes novos; build de produção; `runbook-tela` do alvo de 1 s | paridade `pt`/`en`; nenhum botão de troca em venda de serviço ou pacote | fecha a entrega |

**Ordem:** PR-0 → PR-1 → PR-2 e PR-3 (em paralelo) → PR-5 → PR-6. O PR-4 entra quando as dependências dele estiverem
na `main` (§13). Não há `integration/<nome>`: cada PR sozinho deixa a `main` inteira, porque rota nova sem tela não é
alcançada por ninguém e a tela só entra depois da rota.

**Dado que já existe e como reverter.** Nenhuma venda antiga é tocada. PR-0, PR-1, PR-3, PR-5 e PR-6 revertem com
`git revert`; as tabelas novas ficam sem uso e os campos novos ficam vazios. **PR-2 não se reverte sozinho:** com o
plugin antigo, finalizar um orçamento aberto tiraria da reserva o que nunca foi reservado. Antes de reverter, rode o
VB-2.6 e converta ou descarte os orçamentos abertos. **PR-4:** troca `DONE` continua válida (são uma devolução e uma
venda comuns); troca no meio precisa do `resume` antes do `revert`.

### Fichas

| Campo | PR-0 | PR-1 | PR-2 | PR-3 |
|---|---|---|---|---|
| Branch | `dev/vb-0-contrato` | `dev/vb-1-rascunho` | `dev/vb-2-orcamento` | `dev/vb-3-comprovante` |
| Destino | `main` | `main` | `main` | `main` |
| Sobreposição | PM PR-0 e VP PR-0 (`schema.prisma`, presets de `sales`); `CADASTRO-PRODUTO` CP-PR-1 (`ProductModule.ts`) | PM PR-1 (`routes/sales.ts`, `salesController.ts`, `factory.ts`); lote da onda 1 (`84e1`, `7c91`, `a5c1`) | `CADASTRO-PRODUTO` CP-PR-1 e CP-PR-2 e a onda 1 (`b00c`) em `SalesPlugin.ts` e `stockSync.ts` | PM PR-1 (leitura dos pagamentos) |
| Dependências | nenhuma de código; entra depois do PM PR-0 para não disputar a migração | PR-0 | PR-1; correção da `b00c` na `main` | PR-1 (número); PM PR-1 para listar pagamentos (sem ele, sai o meio único) |
| Tamanho | cerca de 11 arquivos, 450 linhas | 15 arquivos, cerca de 800 linhas | cerca de 12 arquivos, 600 linhas | cerca de 8 arquivos, 400 linhas |
| Aprovação | revisor (migração) | revisor (venda e estoque) | revisor (estoque) | CI verde; revisor se `classe-risco` pedir |
| Depois de pronto | rodar a migração; `sync-preset` de `sales`, `products` e serviços; nada visível | rotas novas respondem; tela igual | orçamento pela API | PDF pela API |
| Se der errado | `git revert`; tabelas vazias | `git revert`; rascunhos criados seguem válidos como rascunho comum | **não reverter antes do VB-2.6** (§7) | `git revert`; números gravados ficam |

| Campo | PR-4 | PR-5 | PR-6 |
|---|---|---|---|
| Branch | `dev/vb-4-troca` | `dev/vb-5-tela-balcao` | `dev/vb-6-telas-orcamento-troca` |
| Destino | `main` | `main` | `main` |
| Sobreposição | PM PR-2 e PR-3, E1 (#1737): `SalesCancellationService`, reprocessamento | PM PR-6 e VP PR-4 (`SaleDetailPanel`, `finance_view.json`); CP-PR-1 (`SaleItemsManager`) | PR-5 e PM PR-7 (`finance_view.json`, `SaleDetailPanel`) |
| Dependências | PR-1; PM PR-2 e PR-3; E1 PR-1; `b00c` | PR-1; CP-PR-3 (busca por código) e CP-PR-1 e 2 (inativo e vencido); PM PR-6 (pagamento) | PR-2, PR-3, PR-4, PR-5 |
| Tamanho | cerca de 12 arquivos, 700 linhas | 15 arquivos, cerca de 800 linhas | cerca de 13 arquivos, 650 linhas |
| Aprovação | revisor (dinheiro) | CI verde e build de produção | CI verde e build de produção |
| Depois de pronto | troca pela API | botão "Balcão" na tela de vendas | orçamento, comprovante e troca na tela |
| Se der errado | `resume` nas trocas no meio, depois `git revert` | `git revert`; a tela antiga segue | `git revert` |

## 8. Forks

### 8.1 Respondido pelo dono

| Fork | Pergunta | Opções e custo de cada uma | Recomendada |
|---|---|---|---|
| **F-VB-1** (produto, com efeito no razão e na nota) | O cliente quer trocar 1 produto de uma venda com 3. A devolução de hoje é sempre da venda inteira (B15). O que a troca faz? | **(a)** A troca só vale quando todos os itens voltam; trocar parte espera a devolução por item, planejada em nó próprio (lacuna `6f79`). Custo: até lá, quem comprou 3 e quer trocar 1 não é atendido pela tela de troca. **(b)** Planejar a devolução por item dentro deste nó, antes da troca. Custo: muda o lançamento da devolução, o estorno do custo e do estoque e a guarda; pede contador (nota e imposto da devolução parcial); soma cerca de 3 PRs e atrasa o balcão inteiro. **(c)** Devolver tudo e vender de novo o que o cliente ficou. Custo: o sistema registra a volta de produtos que não voltaram; se houve nota, o documento da devolução fica falso para esses itens; a comissão dos itens que ficaram muda de data. É a mais barata de construir | **(a)**, com a devolução por item em nó próprio logo depois. É a versão incremental da solução completa: a troca nasce certa para a venda de um item e ganha a parte quando a devolução por item existir. O contrato já tem `returnItems` |

**RATIFICADO (a)** — dono, chat, 22/12/2026, 13º questionário, à pergunta "Planejo a devolução por item nesta rodada?":
"Sim, num BRIEF próprio (Recomendado)" — "O balcão sai primeiro, com troca só da venda inteira, e a troca de 1 item
passa a valer quando a devolução por item ficar pronta." O PR-4 não espera a devolução por item.

### 8.2 `RESPONDIDO — D-2026-12-03-ODOO` (partes 3 e 9: `, fonte ERPNext`)

**Dúvida:** (1) orçamento é outro registro ou a mesma venda? (2) o orçamento reserva estoque? (3) orçamento vencido
vira venda? (4) o preço do orçamento muda quando o catálogo muda? (5) código lido duas vezes; (6) código que não existe;
(7) desconto por item e no total; (8) quem pode dar desconto; (9) há teto de desconto? (10) como é a troca.
**Fonte:** (1), (2), (4), (5), (6), (7), (8) e (10) Odoo; (3) e (9) ERPNext, porque o Odoo não responde: nada confere a
validade na confirmação interna, e nenhum código limita o valor do desconto.
**Regra adotada (D-2026-12-03-ODOO):**
1. O orçamento é o próprio pedido, num estado anterior; confirmar muda o estado e a data, no mesmo registro.
2. Não reserva: o estoque só é movido para linha de pedido confirmado.
3. Converter orçamento vencido é recusado. Uma opção geral libera; de fábrica vem desligada.
4. O preço fica gravado na linha. Só muda por ação explícita de recalcular, que também refaz os descontos.
5. A leitura repetida soma na linha do mesmo produto, se preço, desconto e observação são iguais e a linha não é de devolução.
6. Som de erro e aviso de "não encontrado"; nada entra no pedido.
7. Desconto por linha é um percentual da linha. O desconto global é uma linha própria calculada sobre as demais (`inferido`: li o começo da função).
8. Desconto por linha é ligado ou desligado por caixa; mudar preço pode ser restrito a gerente.
9. Teto de desconto por item, em percentual, no cadastro do item; acima dele a gravação é recusada, para qualquer usuário.
10. A devolução é por linha e quantidade, em pedido próprio, só de devolução; a tela recusa pôr item de venda nele. A troca são dois pedidos.
**Sem resposta:** nenhuma. Teto por papel: nenhum dos dois tem.
**Contexto (não é regra):** no Odoo, o orçamento vencido só é barrado no portal do cliente (assinar e pagar).
**Opções configuráveis:** desconto por linha no caixa (`manual_discount`, ligado de fábrica); restringir preço a gerente
(`restrict_price_control`, desligado); validade padrão do orçamento por empresa (Odoo: valor de fábrica **não lido**);
ERPNext: aceitar orçamento vencido (`allow_sales_order_creation_for_expired_quotation`, 0 de fábrica).
**Onde vi:** `odoo/odoo@b90af5a` (20.0) — `addons/sale/models/sale_order.py:169-173`, `:553-560`, `:1116-1126`,
`:1625-1689`, `:1835-1843`, `:2421-2449`; `addons/sale_stock/models/sale_order.py:207-210`;
`addons/sale_stock/models/sale_order_line.py:379-395`; `addons/point_of_sale/static/src/app/models/pos_order_line.js:242-290`;
`.../models/pos_order.js:407-409`; `.../screens/product_screen/product_screen.js:361-386`;
`.../screens/ticket_screen/ticket_screen.js:418-481`, `:816-833`; `.../services/pos_store.js:1216-1221`, `:1331`;
`.../plugins/access_right_plugin.js:178-184`; `addons/point_of_sale/models/pos_config.py:126-127`, `:196`;
`addons/pos_discount/static/src/app/services/pos_store.js:59-95`. `frappe/erpnext@d227589` (version-16) —
`erpnext/selling/doctype/quotation/quotation.py:424-434`; `erpnext/selling/doctype/selling_settings/selling_settings.json:221-227`;
`erpnext/controllers/selling_controller.py:413-426`; `erpnext/stock/doctype/item/item.json:741-745`.
**Busca negativa:** `varrer` em 73 arquivos de `sale`, `sale_management`, `pos_sale` e `sale_stock` (`models`, `wizard`,
`controllers`), termos `is_expired|validity_date`: nenhuma ocorrência no caminho de confirmar. `varrer` em 383 arquivos
de `point_of_sale`, `pos_discount` e `pos_hr` (`models`, `static/src/app`, `views`), termos de teto de desconto: só o
valor padrão do botão (`discount_pc`).
**Configurações e ligações varridas:** as duas buscas acima incluem `res_config_settings.py`, `pos_config.py` e `views/`
dos módulos de caixa; a tela foi lida em `static/src/app`. `res_config_settings` e `views/` de `sale`: **não varri**.
ERPNext: `selling_settings.json` aberto; `hooks.py` e o `.js` do orçamento: **não varri**.
**Não olhei:** impressão do recibo do Odoo; `pos_loyalty` e cartão-presente como destino da devolução; o caminho
inteiro do desconto global; dois caixas editando o mesmo pedido; `pos_sale` ("liquidar pedido" no caixa).
**No Luminaris:** tradução declarada: *pedido em orçamento* → venda `Draft` com `isQuote`; *pedido de devolução* → a
devolução de hoje, que é da venda inteira (comportamento nosso; a diferença para o Odoo virou o F-VB-1). Diferenças
mantidas, por serem nossas e já implementadas: o rascunho comum **reserva** estoque (B8); o desconto no total é
dividido entre os itens e não vira linha própria (B5, decisão fiscal do `EFICIENCIA-FISCAL`); o preço não é digitado
(B5, regra iv). A validade padrão de 10 dias vem da lei, não do ERP. Em (8) nada se adota: só o dono alcança a venda (B21).

## 9. Pendente de validação externa

| ID | Pergunta ao contador | O que foi lido | Leitura mais segura | Trava o quê |
|---|---|---|---|---|
| P-VB-1 | "Na troca de produto vendido com NFC-e a consumidor final em SP, qual documento a loja emite para a entrada do produto devolvido? Isso muda para loja do Simples Nacional, que não aproveita crédito?" | RICMS/SP, art. 452: crédito "desde que haja prova cabal da devolução", conforme disciplina da Secretaria da Fazenda, **que não foi lida** (dossiê `venda-balcao`, D04) | emitir nota de entrada referenciando a NFC-e | nada do checklist: a troca avisa e não emite (§2.7) |
| P-PM-1 (herdada) | código do meio de pagamento "crédito do cliente" na nota | `PAGAMENTO-MISTO` §2.11 | a nota recusa até a resposta | a NFC-e da venda nova paga com crédito |

Lei lida e sem dúvida aberta: momento da nota (Lei 8.846/1994, arts. 1º e 2º), crime de não fornecer (Lei 8.137/1990,
art. 1º, V), frase do comprovante (Ajuste SINIEF 19/16, cl. 10ª, § 4º), orçamento (CDC, art. 40), oferta (CDC, arts.
30 e 35), troca e vício (CDC, arts. 18, 26 e 49). Leis do acervo, cópia de 13/10/2026. A lei **não obriga** a trocar
produto sem defeito comprado na loja: a troca por gosto é política do salão, e o sistema não impõe prazo.

## 10. Insumos ausentes

- **Porta pública "documento fiscal por venda".** Não existe: `features/accounting/public/` tem 13 arquivos e nenhum
  lê documento fiscal (**V**, listagem). O VB-4.4 cria a leitura lá.
- **Código de erro do CP-11** (produto vencido) e do CP-3 (inativo): o BRIEF do cadastro ainda não os fixou.
- **Guarda da devolução no caminho novo de pagamento.** Li a regra de hoje ("cartão ainda não recebido" barra). Como
  ela fica depois do `PAGAMENTO-MISTO` PR-3 está no BRIEF de lá; a troca repassa a recusa, seja qual for.
- **Plugin dentro de transação de fora.** Que o `afterUpdate` do cabeçalho lê os itens gravados na mesma transação é
  **inferido** de `DynamicTableService.ts:583-587, 825`. O critério 1 prova.

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

- **Trava em tabela Prisma** (`SaleDraftLock`), e não um campo na venda: a linha dinâmica não aceita atualização
  condicional (B13). É o desenho do `SaleSettlement`. A tabela guarda só a trava; nenhum dado da venda sai da tabela dinâmica.
- **Comandos pequenos** (um item por pedido), e não "regravar o rascunho inteiro": apagar não entra em transação de
  fora (B12; lacuna `L-20261222-182703-4acb`).
- **Preço não é digitado no balcão.** É a regra (iv) do B5, que hoje não age porque ninguém grava `catalogUnitPrice`.
- **`UNCONDITIONAL` sempre.** Desconto dado no ato não depende de evento posterior (BRIEF `EFICIENCIA-FISCAL`, linhas 236-237).
- **Desconto no total substitui o por item**, e usa o critério proporcional que já é o padrão.
- **Validade em texto `AAAA-MM-DD`**, não em campo `date`, que grava instante em UTC e recua um dia.
- **Comprovante sem dado pessoal além do nome**, e PDF não guardado (o disco não cresce; F-EX-1 trata de relatório).
- **`Enter` nunca finaliza** e a rajada do leitor é capturada fora do campo. Limites: 6 teclas, 50 ms.
- **Balcão só de produto para leitor e atalhos;** editar rascunho, desconto, orçamento e comprovante valem para
  produto e serviço. Pacote fica na tela de hoje.
- **Troca incompleta há mais de 15 minutos em `STARTED`** é desfeita. O número é da sessão.
- **Rotas novas dentro da família `sales`,** fechada ao funcionário. Abrir é do [[USUARIOS-DO-TENANT]].
- **Rascunho comum não vence sozinho.** A lista mostra a idade.
- **Alvo de 1 s** da leitura até a tela (§ critérios).

## 12. Achados fora de escopo (na caixa)

| Lacuna | O que é |
|---|---|
| `L-20261222-182411-5984` | teto de desconto por papel, quando `sales` abrir ao funcionário |
| `L-20261222-182411-4ee4` | devolução e troca de produto com NFC-e não geram documento de entrada |
| `L-20261222-182412-9948` | venda não mistura produto e serviço: no salão, corte e xampu viram duas vendas. Coberta pelo `BE-INCR-VENDA-MISTA` |
| `L-20261222-182412-4c62` | mandar comprovante e orçamento por e-mail ou WhatsApp |
| `L-20261222-182703-4acb` | `deleteTableData` não aceita transação de fora |

Já estavam na caixa e são vizinhas: `6f79` (devolução por item), `5933` e `0e91` (item de venda encerrada editável),
`b00c` (reserva baixada duas vezes), `a5c1` (duas finalizações), `84e1` (venda nova em vários pedidos) e `7c91`
(cancelar rascunho pela tela). O painel de balcão não usa os caminhos da `84e1` e da `7c91`; a tela antiga continua
com o lote da onda 1.

## 13. Dependências de merge

- `PAGAMENTO-MISTO` PR-0 · antes do PR-0 · duas migrações no mesmo `schema.prisma` ao mesmo tempo conflitam.
- Correção da `L-20261217-213454-b00c` · antes do PR-2 e do PR-4 · devolver ou cancelar tira reserva de outros
  rascunhos, e o orçamento convertido herdaria a conta errada.
- Correção da `L-20261222-123138-a5c1` · logo depois do PR-1 · a rota genérica segue finalizando sem trava.
- `CADASTRO-PRODUTO` CP-PR-3 · antes do PR-5 · sem a busca por código o leitor não acha nada.
- `CADASTRO-PRODUTO` CP-PR-1 e CP-PR-2 · antes do PR-5 · sem eles o servidor aceita produto inativo e vencido, e a
  tela seria a única barreira.
- `PAGAMENTO-MISTO` PR-6 · antes do PR-5 · "finalizar e receber" abre a tela de pagamento de lá.
- `PAGAMENTO-MISTO` PR-2 e PR-3 · antes do PR-4 · a troca usa o crédito do cliente e a trava da devolução.
- `VENDA-MISTA` PR-2 · antes do PR-5 · sem ele o balcão de salão nasce recusando corte com xampu.
- E1 produto PR-1 (#1737) · antes do PR-4 · sem ele o produto trocado não volta ao estoque contábil nem o custo sai.
- `COMISSAO-FUNCIONARIO` · logo depois do PR-1 · ela lê `discountCents`, que passa a existir de fato.

## 14. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/saleDraftMath.ts`, `server/src/features/sales/dtos/SaleDraftDto.ts`, `server/src/features/sales/dtos/SaleExchangeDto.ts`, `server/src/features/dynamicTables/domain/presets/modules/finance/SalesModule.ts`, `server/src/features/dynamicTables/domain/presets/modules/product/ProductModule.ts`, `server/src/features/dynamicTables/domain/presets/modules/service/ServiceModule.ts`, `server/src/features/dynamicTables/domain/presets/fields/**`, `server/src/features/accounting/domain/audit/auditCanonical.ts`, `my-app/types/contracts/sales/**` |
| PR-1 | `server/src/features/sales/services/SaleDraftService.ts`, `server/src/features/sales/repositories/SaleDraftRepository.ts`, `server/src/features/sales/policies/SaleDraftPolicy.ts`, `server/src/controllers/salesController.ts`, `server/src/routes/sales.ts`, `server/src/routes/docs/sales.paths.ts`, `server/src/lib/factory.ts` |
| PR-2 | `server/src/features/sales/services/SaleDraftService.ts`, `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts`, `server/src/features/dynamicTables/rules/plugins/sales/stockSync.ts`, `server/src/lib/saleQuoteHtml.ts`, `server/src/features/sales/services/SaleReceiptService.ts`, `server/scripts/sale-quotes-open.ts`, `server/src/routes/sales.ts`, `server/src/controllers/salesController.ts` |
| PR-3 | `server/src/lib/saleReceiptHtml.ts`, `server/src/features/sales/services/SaleReceiptService.ts`, `server/src/routes/sales.ts`, `server/src/controllers/salesController.ts`, `server/src/routes/docs/sales.paths.ts`, `server/src/lib/factory.ts` |
| PR-4 | `server/src/features/sales/services/SaleExchangeService.ts`, `server/src/features/sales/repositories/SaleExchangeRepository.ts`, `server/src/features/accounting/public/**`, `server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/routes/sales.ts`, `server/src/controllers/salesController.ts`, `server/src/lib/factory.ts` |
| PR-5 | `my-app/features/dashboard/category-views/finance/components/sales/counter/**`, `my-app/features/dashboard/category-views/finance/hooks/sales/**`, `my-app/features/dashboard/category-views/finance/components/sales/SaleDetailPanel.tsx`, `my-app/features/dashboard/category-views/finance/views/SalesView.tsx`, `my-app/lib/services/counterSale.service.ts`, `my-app/public/locales/**/finance_view.json` |
| PR-6 | `my-app/features/dashboard/category-views/finance/components/sales/**`, `my-app/lib/services/counterSale.service.ts`, `my-app/public/locales/**/finance_view.json` |

**Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/docs/sales.paths.ts`,
`server/src/features/accounting/domain/audit/auditCanonical.ts`. `routes/index.ts` e `tenantMemberGate.ts` **não mudam**.
Testes ficam ao lado de cada arquivo, em `__tests__/`.

## 15. Frase de `executa`

> "Executa o BRIEF `BE-INCR-VENDA-BALCAO`, PR-0 a PR-6, na ordem do §7, cada um depois das dependências do §13."

## 16. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: os oito pontos da lacuna estão no checklist; troco e vários meios não
   foram reescritos.
2. **Graus:** cada fato do §1 tem V, I ou A. O que sustenta o desenho e é inferido está no §10.
3. **Caso adversarial tentado:** leitor que manda `Enter` com o foco no botão de finalizar (critérios 30 e 32); dois
   operadores na mesma revisão (5); queda entre apagar o item e atualizar o cabeçalho (4); orçamento convertido sem
   estoque (16); reverter o PR-2 com orçamento aberto (§7).
4. **Checagem que teria falhado:** a busca por quem grava `catalogUnitPrice` (B6) derrubou a hipótese de que o desconto
   por item já era conferido contra o catálogo; a leitura de `deleteTableData` (B12) derrubou o "regravar o rascunho
   numa transação"; a leitura do `isSaleDisallowed` do Odoo derrubou "troca num pedido só".
5. **Duas primeiras linhas:** verdade (escopo coberto, um fork, nenhum lançamento novo) e risco (sem `executa`, troca
   presa a três entregas, nota recusada com crédito, nada rodado).
