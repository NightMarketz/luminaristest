# BE-INCR-DEVOLUCAO-POR-ITEM — devolver parte da venda, em uma ou várias vezes (BRIEF, servidor e tela)

> **Verdade:** hoje só se devolve a venda inteira. Este BRIEF planeja a devolução por item e por quantidade, com receita,
> custo, estoque, imposto do Simples, parcelas e crédito do cliente proporcionais, e solta a troca de 1 item no balcão.
> Nenhuma conta nova. Um tipo de lançamento novo (`sale.return.cogs`). Sem fork pendente: o F-DI-1 ficou na opção (a).
> **Risco:** falta o `executa`. Depende de quatro BRIEFs que ainda não têm código (pagamento misto, devolução de produto
> #1737, venda a prazo e balcão). A nota fiscal de entrada do produto devolvido **não** é emitida aqui (lacuna `4ee4`);
> três perguntas vão ao contador. Nada foi rodado: é documento.

## Resumo para o dono

- **O que muda para quem usa:** o cliente devolve 1 xampu de uma venda com corte e 2 xampus. O operador abre a venda,
  marca o item e a quantidade, vê o valor que volta e escolhe: crédito para outra compra ou dinheiro de volta. O corte
  fica. Dá para devolver outra parte depois, até a venda inteira.
- **O que o sistema faz sozinho:** tira da receita só o valor daquela parte, devolve o custo e o estoque daquele produto,
  abate a parcela que vence primeiro (se a venda é a prazo) e mexe só na nota de produto, nunca na de serviço.
- **O que continua igual:** a comissão não diminui (a lei, no BRIEF da comissão). Venda paga com saldo de pacote e venda
  com pacote só se devolvem inteiras, pela regra da devolução de pacote. Produto que volta quebrado continua voltando
  ao estoque (a baixa como perda é outra entrega, lacuna `62c1`).
- **Troca de 1 item no balcão:** passa a valer no **PR-4** deste BRIEF.
- **Tamanho:** 6 PRs (contrato; comando e venda; custo, estoque e imposto; dinheiro e rota; troca e comprovante; tela).
- **Serviço de profissional-parceiro:** só volta com a venda inteira, até o repasse calcular a cota por devolução.
- **Já decidido, por delegação sua (22/12):** F-DI-1, cada devolução tem lançamento próprio, com o id dela.

## 0. Cabeçalho

| Campo | Valor |
|---|---|
| Item | nó [`DEVOLUCAO-POR-ITEM`](../plano/nos/DEVOLUCAO-POR-ITEM.md), lacuna `L-20261222-123806-6f79` e fork F-VB-1 da [[VENDA-BALCAO]] |
| Autorização | dono, chat, 22/12/2026, 13º questionário: "Sim, num BRIEF próprio (Recomendado)" ("O balcão sai primeiro, com troca só da venda inteira, e a troca de 1 item passa a valer quando a devolução por item ficar pronta."). Cobre o nó e este BRIEF. **Não é `executa`.** |
| Fala usada no desenho | F-VR-9 (22/12): "O operador escolhe na devolução. Enquanto o reembolso não sai, o valor fica em 1.1.2.01, como hoje. Se o cliente preferir ficar com crédito, o valor vai para 2.1.1.02 e paga outra venda. Sem validade." · F-VM-1 (22/12): "Só serviço" · F-E1D-2 (22/12): "Produto: estorna custo e estoque." |
| Insumos lidos | BRIEFs da base: [`VENDA-BALCAO`](BE-INCR-VENDA-BALCAO-brief.md) §2.7 e §4, [`VENDA-MISTA`](BE-INCR-VENDA-MISTA-brief.md) §2.3 a §3 (`156f22a86`), [`PAGAMENTO-MISTO`](BE-INCR-PAGAMENTO-MISTO-brief.md) §2.1 a §2.8. Por `git show`: devolução de produto (`origin/dev/e1-devolucao-forks`, #1737), devolução de pacote (`origin/dev/brief-devolucao-pacote`), venda a prazo (`origin/dev/brief-venda-parcelada`, #1743) §2.4, estorno (`origin/dev/brief-estorno-pagamento`), comissão (`origin/dev/brief-comissao`), repasse (`origin/dev/brief-repasse-parceiro`) §2.5, indicadores (`93c90e387`) item 25, régua e mora. Código do §1. Dossiê [`devolucao-por-item`](../../pesquisas-legais/devolucao-por-item/relatorio.md) |
| Vizinhos | consome: `SaleSettlement` e crédito do cliente (PAGAMENTO-MISTO), `reverseStockForSale` ligado (#1737), baixa sem caixa do título (VENDA-PARCELADA), `SaleExchange` (VENDA-BALCAO), cobertura fiscal (VENDA-MISTA). É consumido por: troca do balcão, indicadores (ticket médio), repasse ao parceiro, estorno |
| Ponta lida | `156f22a86` (base desta branch), em 22/12/2026 |

## 1. O que foi medido

Caminhos a partir de `server/src/`. `ACC/` = `features/accounting/`. `DT/` = `features/dynamicTables/`.
Grau: **V** = lido no arquivo nesta sessão; **I** = inferido; **D** = lido só no documento vizinho.

| # | Fato | Onde | Grau |
|---|---|---|---|
| D1 | Devolver e cancelar recebem `tableId`, `saleId` e `reason`. Não há item nem quantidade | `features/sales/dtos/SalesCancellationDto.ts:12-21` | V |
| D2 | A devolução confere `Finalized`, roda a guarda da venda paga, grava `status = Returned` por escrita de sistema e chama a ponte **depois** do commit. Sem transação em volta | `features/sales/services/SalesCancellationService.ts:71-108` | V |
| D3 | A ponte lança `sale.returned` pelo `totalAmount` da venda, com `sourceId` = id da venda | `ACC/services/bridges/SaleReversalBridge.ts:135-168`; `ACC/ports/AccountingSyncPort.ts:225-241` | V |
| D4 | O lançamento é D `3.2` / C `1.1.2.01`, um débito só, sem dividir serviço e produto | `ACC/domain/mappers/SaleReturnedMapper.ts:23-24, 51-60` | V |
| D5 | `JournalEntry` é único por `(userId, unitId, sourceType, sourceId)`: cabe **um** `sale.returned` por venda | `server/prisma/schema.prisma:874` | V |
| D6 | Quantidade do item é número **inteiro**, mínimo 1 | `DT/domain/presets/fields/number/NumberPresets.ts:173-182` | V |
| D7 | Item de venda `Finalized` não muda. Há uma exceção já aberta: escrita de sistema que só grava `custoSnapshotCents` | `DT/rules/plugins/sales/saleItems.ts:173-180`; `DT/rules/plugins/SalesPlugin.ts:80-86` | V |
| D8 | O estoque físico só volta quando o **status da venda** vira `Cancelled` ou `Returned`, pela quantidade inteira de cada item. O movimento "In" também | `DT/rules/plugins/sales/stockSync.ts:205-250, 138-160`; `SalesPlugin.ts:370-377` | V |
| D9 | O custo é um `sale.cogs` por venda. O estoque contábil grava um movimento `COGS` por **produto** da venda (chave por item de estoque), e `reverseStockForSale` devolve tudo de uma vez, pelo custo original, com chave `reversalEventId` | `ACC/services/InventoryService.ts:296-370`; `schema.prisma:1616` | V |
| D10 | O valor de cada linha, depois do desconto, sai de `ratearReceita`: inteiros, resto no último item, e Σ = crédito `3.1` + crédito `3.3` | `ACC/services/ReceitaFiscalService.ts:50-75`; `ACC/services/bridges/saleItems.ts:253` | V |
| D11 | A subrazão do Simples grava a devolução espelhando **todas** as linhas da venda, com `itemRef` + `#devolucao`. A chave é `(venda, itemRef)` | `ReceitaFiscalService.ts:188-215`; `schema.prisma:3539-3570` | V |
| D12 | O Simples por caixa guarda **uma** devolução por venda (`{ dia, cents }`); com duas linhas em meses diferentes, o dia é o da última | `ACC/models/simplesCaixa.ts:32-33, 141-149`; `ACC/services/SimplesApuracaoService.ts:861` | V |
| D13 | O recebimento ainda não liquidado é **anulado** quando existe `sale.returned` com `sourceId` = venda | `ACC/services/bridges/ReceitaFiscalRecebimentoBridge.ts:80-81` | V |
| D14 | O reprocessamento procura venda `Returned` sem `sale.returned` **pelo id da venda** e relança pelo total | `jobs/accountingSyncReconcile.job.ts:756-840, 2209-2223, 2559` | V |
| D15 | Venda `Returned` ou `Cancelled` com nota autorizada ganha a pendência `sale_cancelled_with_live_document`. Nada olha devolução de parte | `ACC/services/FiscalDocumentEmissionService.ts:670-671` | V |
| D16 | Venda paga com `Package Balance`, ou com item de pacote, é barrada na devolução | `ACC/services/bridges/SaleReturnGuard.ts:28-33` | V |
| D17 | A família `/api/sales` é "só dono": funcionário recebe 403 no portão | `middleware/tenantMemberGate.ts:60-98` | V |
| D18 | Busca por `sale.returned`, `DEVOLUCAO`, `'Returned'` e `returnedAt` em `server/src`: nenhum leitor em arquivo de IBS/CBS; os leitores são os do §2.9 | duas buscas, 22/12 | V |
| D19 | `SaleSettlement` (uma linha por venda, `totalCents`, `paidCents`, `creditedBackCents`, `refundedCents`, `status`) é a trava de soma da venda | [`PAGAMENTO-MISTO`](BE-INCR-PAGAMENTO-MISTO-brief.md) §2.1 e §4 | D |
| D20 | Na venda a prazo, cada parcela é um título em `1.1.2.03`; a devolução inteira baixa o saldo aberto com o recibo `SALE_REVERSAL` (D `1.1.2.01` / C `1.1.2.03`) | BRIEF da venda a prazo, §2.4 | D |
| D21 | O ticket médio conta `sale.finalized` menos as devoluções "que zeram a venda" e acha a venda pelo `sourceId` do `sale.returned` | BRIEF dos indicadores (`93c90e387`), linhas 190-199 | D |

## 2. Desenho

### 2.1 Peças

1. **`SaleReturn`** e **`SaleReturnLine`** (Prisma): uma devolução e as suas linhas. É a intenção gravada e a memória do
   que já voltou. Prisma, e não linha de DynamicTable: é fato com valor, imutável, que precisa de trava e de soma.
2. **`SaleSettlement`** ganha `returnedCents` e `returnSeq`. É a mesma trava de soma do pagamento.
3. **`returnedQuantity`** em cada item da venda (campo de tabela dinâmica, só de sistema). O plugin de vendas lê o
   próprio campo para acertar o estoque físico. Nenhum serviço Prisma entra no plugin (Contrato §2.1).
4. **Costura:** rota → controller → `SaleReturnService` → `SaleReturnRepository` → Prisma, com `SaleReturnPolicy`.
   O serviço mora em `features/sales/` e chama a contabilidade pela porta pública (`ACC/public/`).
5. **Leitor único** `ACC/public/saleReturnLedger.ts`: dado um lançamento `sale.returned`, diz de qual venda é; dada uma
   venda, lista os lançamentos de devolução e o dia em que ela ficou toda devolvida. Todo leitor do §2.9 passa por ele.

### 2.2 O que pode ser devolvido

- **Venda `Finalized`**, do tenant. Qualquer item de **produto** ou de **serviço**, por quantidade inteira (D6).
  Quantidade com fração responde 400: o campo não aceita fração hoje. A conta do valor é por proporção de inteiros e
  continua certa se o campo um dia aceitar.
- **Teto por linha:** já devolvido + pedido ≤ vendido (regra do Odoo, §8.2). Passou: 400 `RETURN_QTY_EXCEEDS`, com o
  que ainda pode voltar.
- **Recusas, antes de gravar:**
  - item de pacote ou venda com pacote → 400 `RETURN_ITEM_PACKAGE` (a devolução de pacote tem regra própria);
  - venda com `paymentMethod = Package Balance` → 400 `RETURN_PACKAGE_BALANCE_WHOLE_ONLY`. Vale para a venda **antiga**
    de produto paga com saldo (não nasce mais: F-VM-1, "Só serviço") e para a venda só de serviço paga com saldo em que
    um dos serviços volta. Motivo: a volta do saldo é o `returnConsumption(scope, saleId)` da devolução de pacote, que
    age pela venda inteira. Este BRIEF não cria regra segunda; a venda se devolve inteira pela rota de hoje;
  - item de serviço com cota de parceiro já lançada (linha `VENDA` em `PartnerShare`, BRIEF do repasse) → 400
    `RETURN_PARTNER_SERVICE_WHOLE_ONLY`. Lançar a devolução cheia em `3.2` tiraria do salão uma receita que é do
    parceiro. A venda inteira se devolve pela rota de hoje. A recusa sai quando a cota por devolução existir (§14);
    enquanto o repasse não estiver na `main`, ninguém tem cota e ela não dispara;
  - período do dia de hoje fechado → 400 `ACCOUNTING_PERIOD_NOT_OPEN`. A devolução é sempre datada **hoje**, no fuso
    da unidade. Não há data retroativa;
  - venda a prazo com título em `RECEIVING` ou com cobrança viva → 409, com os códigos da venda a prazo (D20).
- **Sem prazo imposto.** A lei não obriga a aceitar devolução de produto sem defeito comprado na loja (dossiê, §1.3).
  O prazo é política do salão. Motivo é obrigatório: `DEFECT`, `REGRET`, `EXCHANGE`, `OTHER`, mais texto livre.
- **Produto avariado fica de fora.** Toda devolução por item repõe o estoque, como manda o F-E1D-2. A baixa como perda
  continua na lacuna `L-20261222-123806-62c1`; quando ela for planejada, entra como um campo por linha.

### 2.3 Valor da parte

- **Base da linha** = o valor de `ratearReceita` (D10): já traz o desconto do item e a parte do desconto do total.
- **Valor desta devolução, por linha** = `arred(base × devolvidoAcumulado ÷ vendido) − jáDevolvidoEmCentavos`, com
  arredondamento meio para cima, em inteiros. Na devolução que completa a linha, a conta dá exatamente o que sobrou:
  **o centavo que sobra fica na última**.
- **Custo, por produto** (D9): `arred(custoOriginal × unidadesDevolvidasAcumuladas ÷ unidadesVendidas) − custoJáDevolvido`.
- O valor é gravado em `SaleReturnLine`. Ninguém recalcula depois: todo leitor lê o gravado.
- Venda antiga sem decomposição por item (`ratearReceita` devolve uma linha sem item): 400
  `RETURN_SALE_WITHOUT_ITEM_VALUES`. Ela continua devolvendo inteira.

### 2.4 Comando: ordem, trava e repetição

`POST /api/sales/:saleId/returns`, com `idempotencyKey` gerada pela tela.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | venda existe, é do tenant e está `Finalized`; itens são da venda; recusas do §2.2 | **sim**: 400, 404, 409. Nada gravado |
| 2. Uma transação | (a) mesma chave já gravada → devolve a devolução, sem efeito; (b) cria ou lê o `SaleSettlement`; (c) **conta antes de conferir**: `returnSeq += 1` e `returnedCents += valor`, só se `status = OPEN`, `returnSeq` ainda é o lido e `returnedCents + valor ≤ totalCents`; (d) relê as linhas já devolvidas e confere o teto; (e) grava `SaleReturn` `PENDING` e as linhas, com valor; (f) grava `returnedQuantity` em cada item, por escrita de sistema, na mesma transação (o plugin acerta o estoque físico, §2.6); (g) se tudo voltou: `SaleSettlement` → `CLOSING` e a venda → `Returned`, na mesma transação; (h) auditoria | **sim**: é a checagem que vale. Falhou, desfaz tudo |
| 3. Depois do commit | efeitos do §2.5, cada um com chave própria pela devolução | não recusa para sempre: o que falhar fica `PENDING` |
| 4. Fecho | `PENDING → POSTED` (condicional); devolução final: `CLOSING → CLOSED`; regrava o espelho de pagamento | não |

- **A intenção fica gravada antes dos efeitos** (molde `driveCancelling`, `ACC/services/PayableService.ts:974`). Tudo
  o que pode recusar está nos passos 1 e 2.
- **Quem retoma:** o passe novo `reconcileSaleReturnItems`, em `jobs/accountingSyncReconcile.job.ts`. Ele lista
  `SaleReturn` `PENDING` pela própria tabela (não depende da marca de vendas alteradas) e repete os passos 3 e 4.
  O "reprocessar pendências" ganha o ramo `sale.return`.
- **Duas devoluções ao mesmo tempo da última unidade:** as duas passam no passo 1; só uma passa no 2(c). A outra
  recebe 409 `SALE_RETURN_CONFLICT`; ao repetir, 400 `RETURN_QTY_EXCEEDS`.
- **Devolução e pagamento ao mesmo tempo:** os dois mexem no `SaleSettlement` na transação. O pagamento confere
  `paidCents + Σ ≤ totalCents − returnedCents` (§2.7). Quem chega depois vê o saldo novo ou recebe o 409 do pagamento.
- **Devolução e cancelamento ao mesmo tempo:** o cancelamento só fecha a trava se `paidCents = 0` **e**
  `returnedCents = 0`. Um dos dois perde.
- **Pedido repetido:** a mesma chave devolve a devolução gravada. A mesma chave com outro conteúdo → 409
  `IDEMPOTENCY_KEY_REUSED`.
- **A retomada procura antes de lançar.** O `postEntry` confere o período (`PostingService.ts:386`) antes de procurar o
  lançamento já feito (`:398`). Por isso o passe procura pela chave (`findEntryBySource`) antes de
  lançar e de novo se o período recusar: achou, segue para o efeito seguinte, mesmo com o mês fechado (molde
  `PayableService.ts:1553-1570`). "Sem lançamento" é sempre "procurei pela chave e não há", nunca "devolução sem `entryId`".
- **Mês fecha entre o passo 1 e o 3, com efeito por lançar:** a devolução fica `PENDING`, entra na bandeja do reprocessamento com alerta, e a
  tela mostra "aguardando lançamento". Ninguém muda a data sozinho.

### 2.5 Efeitos, na ordem, e o que acontece se cair no meio

| # | Efeito | Chave de repetição | Se cair antes |
|---|---|---|---|
| E1 | `sale.returned`: D `3.2` / C `1.1.2.01` pelo valor da devolução | `sale.returned` / id da devolução (F-DI-1) | passe relança; o razão recusa o segundo |
| E2 | Venda a prazo: baixa sem caixa do saldo aberto, da parcela que vence primeiro para a última (§2.7) | recibo `SALE_REVERSAL` com `originKey = return:<id>:<título>` | passe refaz; recibo com a mesma chave devolve o que existe |
| E3 | Estoque contábil: devolve as unidades de cada produto, a custo original | movimento `REVERSAL`, `sourceId = sale.return:<id>` | passe refaz; movimento existente é reaproveitado |
| E4 | `sale.return.cogs`: D `1.1.6` / C `4.2` pelo custo devolvido | `sale.return.cogs` / id da devolução | passe relança |
| E5 | Subrazão do Simples: linha negativa por item devolvido | `itemRef` = `<item>#devolucao:<id>` | passe regrava; a chave única segura |
| E6 | Espelho de pagamento na venda (`Pending`, `Partial`, `Paid`) pelo saldo novo | função do pagamento misto, idempotente | passe refaz |

- Cada efeito abre a própria transação (`postEntry` abre transação raiz). Entre dois deles o razão fica com metade até
  o passe rodar. A devolução `PENDING` é o registro de que falta algo, e o painel de pendências a mostra.
- E3 antes de E4, como na baixa (`recordSaleCogs`): subrazão primeiro, razão depois.
- Venda sem `sale.finalized` lançado (a ponte da venda falhou): E1 espera, como hoje (`SaleReversalBridge.ts:143-151`).
- Venda só de serviço: E3 e E4 não rodam. Produto sem estoque contábil (sem movimento `COGS`): idem.

### 2.6 Estoque físico e a venda que fica toda devolvida

- **Devolução de parte:** a escrita de `returnedQuantity` é o gatilho. O plugin aceita, em venda `Finalized`, a escrita
  de sistema que **só** muda esse campo (mesmo molde do `custoSnapshotCents`, D7), soma a diferença ao estoque do
  produto e cria o movimento "In" com `detailKey` da devolução. Tudo na transação do passo 2.
- **Venda que vira `Returned`** (pela devolução final, ou pela rota antiga depois de devoluções de parte): o plugin
  devolve `quantity − returnedQuantity` de cada item, e não a quantidade inteira (D8). Sem isso o estoque dobraria.
- **Rota antiga** `POST /api/sales/return`: venda **sem** devolução de parte segue exatamente como hoje (e como o
  #1737 deixa). Venda **com** devolução de parte: a rota delega ao comando novo, com "tudo o que resta" e a chave
  `full:<saleId>`.
- **Ponte e reprocessamento antigos:** para venda que tem `SaleReturn`, o ramo `Returned` da ponte e os passes
  `reconcileSaleReturns` e o do estorno fiscal **não fazem nada** (D14). Os efeitos são os do §2.5, por devolução.
- **Cancelar depois de devolver parte:** recusado, 400 `SALE_HAS_RETURNS`. O cancelamento estorna o lançamento inteiro
  da venda e dobraria com o `3.2` já lançado. O caminho é devolver o resto.
- **Comissão:** a devolução de parte não mexe na comissão. É o que o BRIEF da comissão já decide para a devolução
  inteira, pela lei (lá citada como L3).
- **Agendamento ligado a serviço devolvido:** não é cancelado por este comando. A resposta traz `linkedAppointments`
  e a tela avisa. Lacuna `L-20261222-190837-fa81`.

### 2.7 Dinheiro: quanto o cliente deve e quanto volta

- **Devido** = `totalCents − returnedCents`. **A devolver** = `max(0, paidCents − devido) − creditedBackCents − refundedCents`.
- O operador escolhe o destino do "a devolver" (F-VR-9): **crédito** (`from-return`, PAGAMENTO-MISTO) ou **reembolso**
  (ESTORNO-PAGAMENTO). Enquanto não escolhe, o valor fica credor em `1.1.2.01`, como hoje. Este BRIEF não paga ninguém.
- **Venda não paga:** nada volta. O cliente passa a dever o valor menor.
- **Venda a prazo:** o valor devolvido abate primeiro o saldo aberto das parcelas, **da que vence primeiro para a
  última** (`RESPONDIDO`, §8.2), pela baixa sem caixa que a venda a prazo já define (D20). Parcela paga não muda. O que
  passar do saldo aberto vira "a devolver".
- **Saldo de pacote depois de devolução de parte:** `/api/sales/pay` com `Package Balance` paga pelo total e debita o
  pacote uma vez por venda. Com `returnedCents > 0` ele recusa: 400 `PACKAGE_BALANCE_AFTER_PARTIAL_RETURN`.
- **Cartão ainda não recebido da adquirente:** a devolução de parte não anula o recebimento (D13 só vale para a venda
  toda devolvida). O reembolso no cartão segue a regra do estorno.
- **Arrependimento fora da loja e defeito** (CDC, arts. 49 e 18): a lei manda devolver o valor pago, de imediato, se o
  cliente quiser dinheiro. Com motivo `REGRET` ou `DEFECT`, a tela mostra esse aviso ao lado da escolha. O sistema não
  impõe o destino.

### 2.8 Notas fiscais, comprovante e troca

- **Devolver o xampu só mexe na parte de produto.** A cobertura fiscal da venda (VENDA-MISTA, VM-1.3) passa a mostrar,
  na parte de produto, o valor devolvido e a pendência nova `return_without_entry_document` quando há NFC-e
  autorizada. A parte de serviço não muda. Devolver o corte faz o mesmo na parte de serviço, com a pendência
  `service_returned_with_live_document`.
- **A nota de entrada não é emitida aqui.** Em SP, o documento é a NF-e modelo 55, com os dados do documento original e
  o CPF ou CNPJ de quem devolveu (Portaria SRE 41/2023, Anexo IV, art. 2º). É a lacuna `L-20261222-182411-4ee4`. A
  devolução guarda o que essa nota vai precisar: itens, quantidades, valores e o dia.
- **A devolução nunca é barrada por nota**, como hoje (`SalesCancellationService.ts:49-110`).
- **Comprovante de devolução:** `GET /api/sales/:saleId/returns/:returnId/receipt.pdf`, com itens, valores, destino do
  valor e a frase "NÃO É DOCUMENTO FISCAL" (Ajuste SINIEF 19/16, cl. 10ª, § 4º, já usada no comprovante do balcão). O
  comprovante da venda passa a listar as devoluções e o total líquido.
- **Troca de 1 item (PR-4):** o passo 1 da troca do balcão (§2.7 de lá) deixa de exigir "todos os itens" e "só
  produto"; o passo 3 chama o comando deste BRIEF com os itens escolhidos; o crédito é o "a devolver" do §2.7. A
  troca deixa de ser única por venda e passa a ser única por devolução.

### 2.9 Quem lê `sale.returned` supondo uma por venda

| Leitor | Hoje | O que muda | PR |
|---|---|---|---|
| `SaleReversalBridge.ts:133-174` | lança pelo total, `sourceId` = venda | não age se a venda tem `SaleReturn` | PR-1 |
| `buildSaleReturnedEvent` (`AccountingSyncPort.ts:225-241`) | `sourceId` = venda | aceita `returnId`; a descrição cita a venda | PR-0 |
| `reconcileSaleReturns` (`accountingSyncReconcile.job.ts:756-840`) | relança pelo total se falta | pula venda com `SaleReturn` | PR-1 |
| reprocessar pendência, ramo `sale.returned` (`:2559`) | idem | idem | PR-1 |
| estorno fiscal no reprocessamento (`:2209-2223`) | dia do `sale.returned` da venda | pula venda com `SaleReturn` | PR-2 |
| `ReceitaFiscalService.registrarEstorno` (`:188-215`) | espelha a venda toda | fica para a venda sem `SaleReturn`; método novo por devolução | PR-2 |
| `SimplesApuracaoService.ts:861` e `simplesCaixa.ts:32, 141-149` | uma devolução por venda | lista de devoluções, cada uma no seu mês | PR-2 |
| `ReceitaFiscalRecebimentoBridge.ts:80` | anula se existe `sale.returned` da venda | pergunta ao leitor único o dia em que a venda ficou **toda** devolvida | PR-2 |
| `TieOutDiagnosticService.ts:40-52` | lista de tipos que alimentam `1.1.2` | `sale.returned` fica; entra `sale.return.cogs` (não toca `1.1.2`) | PR-0 |
| `ReversalArchetype.ts:19` e fixtures de vínculo | por tipo de evento | sem mudança; arquétipo novo para o custo | PR-0 |
| `FiscalDocumentEmissionService.ts:670` | só olha o status da venda | pendências novas do §2.8 | PR-3 |
| Indicadores, repasse, estorno, pagamento | documentos | §14 (o que muda em cada vizinho) | — |

Subrazão de IBS/CBS: nenhuma leitura de devolução achada (D18).

## 3. Lançamentos, com números

Venda de exemplo: 1 corte R$ 60,00 com desconto de 6,00 e 2 xampus de R$ 20,00 com desconto de 4,00 no par. Total
R$ 90,00: `3.1` 54,00 e `3.3` 36,00. Custo dos 2 xampus: 15,00. **Devolve-se 1 xampu:** valor 18,00, custo 7,50.

| # | Situação antes | Lançamentos da devolução | `1.1.2.01` depois | A devolver |
|---|---|---|---|---|
| N1 | Não paga | D `3.2` 18,00 / C `1.1.2.01` 18,00 · D `1.1.6` 7,50 / C `4.2` 7,50 | 72,00 (o cliente deve) | 0 |
| N2 | Paga em dinheiro (D `1.1.1.02` 90) | os mesmos | −18,00 | 18,00 |
| N3 | Paga em Pix (D `1.1.1.01` 90) | os mesmos | −18,00 | 18,00 |
| N4 | Paga no cartão (D `1.1.2.02` 90; o débito é a adquirente, não o banco) | os mesmos; `1.1.2.02` não muda | −18,00 | 18,00 |
| N5 | Dois meios: Pix 50 e cartão 40 | os mesmos | −18,00 | 18,00 |
| N6 | Paga em parte: 50 | os mesmos | 22,00 (deve 22) | 0 |
| N7 | Paga em parte: 80 | os mesmos | −8,00 | 8,00 |
| N8 | A prazo, 3 × 30: entrada paga em Pix; parcelas 2 e 3 abertas em `1.1.2.03` (60,00) | os mesmos **e** baixa sem caixa da parcela 2: D `1.1.2.01` 18,00 / C `1.1.2.03` 18,00 | 0 | 0 (parcela 2 = 12,00; parcela 3 = 30,00) |
| N9 | A prazo, as 3 pagas | os mesmos | −18,00 | 18,00 |

Destino do "a devolver" (dos vizinhos, sem mudança de lançamento): crédito = D `1.1.2.01` 18 / C `2.1.1.02` 18;
reembolso em dinheiro = D `1.1.2.01` 18 / C `1.1.1.02` 18; em Pix, C `1.1.1.01`.

- **Segunda devolução, do resto** (1 xampu e o corte): valor 18,00 + 54,00 = 72,00; custo 7,50. Soma das duas: `3.2`
  90,00 = total; custo devolvido 15,00; estoque +2. A venda vira `Returned`. Receita líquida 0, como na devolução
  inteira de hoje.
- **Centavo:** linha de 3 unidades com base 10,00. 1ª unidade: `arred(1000 × 1 ÷ 3)` = 3,33. 2ª: 6,67 − 3,33 = 3,34.
  3ª: 10,00 − 6,67 = 3,33. Soma 10,00.
- **Subrazão do Simples em N1:** linha `REVENDA` de −18,00, no mês da devolução, com as marcas de exclusão da linha da
  venda. Regra: Res. CGSN 140/2018, art. 17, I (dossiê, §1.2).
- **Regime de caixa em N2:** dedução de 18,00 no mês da devolução, limitada ao recebido (regra que já existe,
  `simplesCaixa.ts:141-149`), agora por devolução.
- **Estoque físico:** +1 xampu e um movimento "In" na transação do comando.

## 4. Contratos (esboço em Zod e Prisma)

```ts
const Cents = z.number().int().min(0).max(99_999_999_99);

// POST /api/sales/:saleId/returns
export const SaleReturnBody = z.object({
  idempotencyKey: z.string().uuid(), tableId: z.string().min(1),
  reasonCode: z.enum(['DEFECT', 'REGRET', 'EXCHANGE', 'OTHER']),
  reason: z.string().trim().min(1).max(500),
  items: z.array(z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(9999) }).strict()).min(1).max(200),
}).strict();                                        // itemId repetido no mesmo pedido → 400 VALIDATION_ERROR

export const SaleReturnView = z.object({
  id: z.string(), saleId: z.string(), seq: z.number().int(), status: z.enum(['PENDING', 'POSTED']),
  returnedOn: z.string(),                           // YYYY-MM-DD, fuso da unidade
  totalCents: Cents, lines: z.array(z.object({
    itemId: z.string(), type: z.enum(['Product', 'Service']), name: z.string(),
    quantity: z.number().int(), valueCents: Cents,
  }).strict()),
  saleFullyReturned: z.boolean(),
  money: z.object({ dueCents: Cents, paidCents: Cents, refundableCents: Cents, installmentsWrittenOffCents: Cents }).strict(),
  fiscalWarnings: z.array(z.enum(['PRODUCT_NOTE_NEEDS_ENTRY_DOCUMENT', 'SERVICE_NOTE_STILL_LIVE'])),
  linkedAppointments: z.array(z.string()),
  alreadyRecorded: z.boolean().default(false),
}).strict();

// GET /api/sales/:saleId/returnable?tableId=  → prévia, sem efeito
export const SaleReturnableView = z.object({
  saleId: z.string(), blockedReason: z.string().nullable(),          // código das recusas do §2.2, ou null
  items: z.array(z.object({
    itemId: z.string(), type: z.enum(['Product', 'Service']), name: z.string(),
    soldQuantity: z.number().int(), returnedQuantity: z.number().int(), returnableQuantity: z.number().int(),
    baseCents: Cents, returnedCents: Cents,
  }).strict()),
  returns: z.array(SaleReturnView),
}).strict();
// POST /api/sales/:saleId/returns/preview  { tableId, items } → { totalCents, lines, money }   (mesma conta, sem gravar)
// GET  /api/sales/:saleId/returns/:returnId/receipt.pdf → application/pdf · 503 PDF_UNAVAILABLE

// 400 VALIDATION_ERROR · RETURN_QTY_EXCEEDS { items:[{itemId, returnable}] } · RETURN_ITEM_PACKAGE
//     RETURN_PACKAGE_BALANCE_WHOLE_ONLY · RETURN_PARTNER_SERVICE_WHOLE_ONLY · RETURN_SALE_WITHOUT_ITEM_VALUES · SALE_NOT_FINALIZED · ACCOUNTING_PERIOD_NOT_OPEN
//     SALE_HAS_RETURNS (no cancelamento) · PACKAGE_BALANCE_AFTER_PARTIAL_RETURN (em /api/sales/pay)
// 404 SALE_NOT_FOUND (inclui venda de outra conta) · ITEM_NOT_FOUND · RETURN_NOT_FOUND
// 409 SALE_RETURN_CONFLICT · IDEMPOTENCY_KEY_REUSED · os 409 da venda a prazo (título em RECEIVING, cobrança viva)
// 403 MEMBER_ROUTE_NOT_ENABLED (funcionário, pelo portão). Nenhum erro de negócio responde 401.

// ACC/public/saleReturnLedger.ts
resolveSaleOfReturnEntries(scope, sourceIds: string[]): Promise<Map<string, string>>;      // sourceId → saleId
listReturnsOfSale(scope, saleId): Promise<Array<{ returnId: string | null; sourceId: string; day: string; cents: bigint }>>;
fullReturnDay(scope, saleId): Promise<string | null>;       // dia em que a venda ficou toda devolvida

// InventoryService
reverseStockForSaleItems(scope, { saleId, reversalEventId, reversalDate,
  items: Array<{ productRef: string; quantity: number }> }): Promise<{ totalReversedCents: number }>;
// ReceitaFiscalService
registrarDevolucaoItens(scope, { saleId, returnId, dia,
  linhas: Array<{ itemRef: string; receitaCents: number }> }): Promise<number>;
```

```prisma
model SaleReturn {
  id String @id @default(cuid())
  userId String
  unitId String
  saleRef String                 // *Ref → DT `sales`
  seq Int                        // 1, 2, 3… por venda
  status String @default("PENDING")   // PENDING | POSTED
  returnedOn String              // YYYY-MM-DD
  reasonCode String
  reason String
  totalCents BigInt
  costCents BigInt @default(0)
  idempotencyKey String
  requestHash String             // conteúdo do pedido, para o 409 da chave reusada
  entryId String?                // sale.returned
  cogsEntryId String?            // sale.return.cogs
  closesSale Boolean @default(false)
  actorUserId String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  lines SaleReturnLine[]
  @@unique([userId, unitId, saleRef, seq])
  @@unique([userId, unitId, idempotencyKey])
  @@index([userId, unitId, status])
}
model SaleReturnLine {
  id String @id @default(cuid())
  saleReturnId String
  saleReturn SaleReturn @relation(fields: [saleReturnId], references: [id], onDelete: Restrict)
  itemRef String                 // *Ref → DT `saleItems`
  itemType String                // Product | Service
  productRef String?
  quantity Int
  valueCents BigInt
  @@unique([saleReturnId, itemRef])
  @@index([itemRef])
}
// SaleSettlement (PAGAMENTO-MISTO) ganha: returnedCents BigInt @default(0) · returnSeq Int @default(0)
// Sem soft-delete: devolução não se apaga; engano se corrige com venda nova. Sem FK para a venda (é linha de DT).
```

Campo novo em `saleItems`: `returnedQuantity` (`number`, `integer`, mínimo 0, padrão 0, `readOnly`). Item antigo sem
o campo lê 0. Evento de auditoria novo: `sale.return.recorded` e `sale.return.posted`, na allowlist do
`auditCanonical.ts` no mesmo PR. `reason` é texto livre: fica **fora** do payload de auditoria (só `reasonCode`).

### Bordas

| Borda | Devolver (`POST returns`) | Prévia e leitura | Troca por item | Rota antiga de devolução |
|---|---|---|---|---|
| Dado antigo | venda sem `SaleSettlement`: criado no passo 2 pelas regras do pagamento misto; item sem `returnedQuantity` = 0; venda sem valor por item → 400 | devolução antiga (inteira, `sourceId` = venda) aparece como uma linha sem `returnId` | troca antiga (venda inteira) continua lida | sem `SaleReturn`: como hoje |
| Repetição | mesma chave → a mesma devolução, `alreadyRecorded: true` | sem efeito | mesma chave → a troca gravada | venda já `Returned` → 400 de hoje |
| Concorrência | trava `returnSeq` no `SaleSettlement`; perde → 409 | — | a devolução é a trava | delega; perde → 409 |
| Uso errado | sem item, quantidade 0 ou fração, item repetido → 400; item de outra venda → 404 | venda de outra conta → 404 | item que não é da venda → 404 | — |
| Quem pode | dono (portão). Policy: a mesma permissão de devolver de hoje (`canManageData` da tabela de vendas) | idem | idem | idem |
| Contagem | o que conta: unidades por linha e centavos por venda; nunca recomeça | — | — | — |
| Limite que recusa | teto por linha e `returnedCents ≤ totalCents` | — | — | — |
| Efeito ao lado | §2.5 (razão, título, estoque, subrazão, espelho) e §2.6 (estoque físico) | nenhum | rascunho novo e crédito (balcão) | idem ao comando |
| Formato gravado | `SaleReturn.id` é o `sourceId` dos lançamentos; `itemRef` da subrazão = `<item>#devolucao:<id>` | — | `SaleExchange.saleReturnId` | — |

## 5. Checklist numerado

Cada item é um commit, com o id no título.

**PR-0 — contrato**
- **DI-0.1** Migração: `SaleReturn`, `SaleReturnLine`, e `returnedCents` e `returnSeq` no `SaleSettlement`. Só cria.
- **DI-0.2** `lib/saleReturnMath.ts`: função pura do §2.3 (valor e custo acumulados), com teste de soma exata.
- **DI-0.3** `SaleReturnDto.ts` (Zod `.strict()`), com o snapshot de shape.
- **DI-0.4** Campo `returnedQuantity` nos presets de item de venda. Entra por `sync-preset`.
- **DI-0.5** Tipo `sale.return.cogs`: porta, arquétipo, fixtures de vínculo (salão e clínica) e a lista do tie-out.
  `buildSaleReturnedEvent` aceita `returnId`. Auditoria na allowlist.

**PR-1 — comando e venda**
- **DI-1.1** `SaleReturnRepository` e `SaleReturnPolicy`.
- **DI-1.2** `SaleReturnService.create`: passos 1 e 2 do §2.4, com as recusas do §2.2.
- **DI-1.3** Plugin: aceita a escrita de sistema que só muda `returnedQuantity`; soma a diferença ao estoque físico e
  cria o movimento; em `Returned`, devolve `quantity − returnedQuantity` (§2.6).
- **DI-1.4** `ACC/public/saleReturnLedger.ts` (leitor único) e o efeito E1, com o passo 4.
- **DI-1.5** Passe `reconcileSaleReturnItems` e o ramo `sale.return` do "reprocessar pendências". A ponte antiga e o
  `reconcileSaleReturns` pulam venda com `SaleReturn`.
- **DI-1.6** Cancelamento recusa venda com devolução (`SALE_HAS_RETURNS`) e fecha a trava só com `returnedCents = 0`.
  A rota antiga de devolução delega quando há `SaleReturn`. **Nenhuma rota nova é ligada neste PR.**

**PR-2 — custo, estoque contábil e imposto**
- **DI-2.1** `InventoryService.reverseStockForSaleItems` (E3), com a guarda de período do #1737.
- **DI-2.2** Lançamento `sale.return.cogs` (E4).
- **DI-2.3** `ReceitaFiscalService.registrarDevolucaoItens` (E5); o estorno fiscal do reprocessamento pula venda com
  `SaleReturn`.
- **DI-2.4** Simples por caixa: `devolucoes` vira lista; cada uma deduz no seu mês (D12).
- **DI-2.5** O recebimento não liquidado só é anulado pelo `fullReturnDay` (D13).
- **DI-2.6** Os passes do #1737 que devolvem estoque e custo de venda `Returned` pulam venda com `SaleReturn`.

**PR-3 — dinheiro e rota**
- **DI-3.1** Pagamento: a trava de soma usa `totalCents − returnedCents`; o espelho também (E6).
- **DI-3.2** Crédito e reembolso: o limite passa a ser o "a devolver" do §2.7, e a rota aceita venda `Finalized` com
  devolução `POSTED`.
- **DI-3.3** Venda a prazo: `ReceivableService.abaterPorDevolucao` (E2), da parcela que vence primeiro para a última.
- **DI-3.4** `/api/sales/pay` com `Package Balance` recusa venda com `returnedCents > 0`.
- **DI-3.5** Pendências fiscais novas e o valor devolvido na cobertura fiscal (§2.8).
- **DI-3.6** Rotas `POST returns`, `POST returns/preview` e `GET returnable`, controller, fábrica e openapi (com o
  guard de contagem de caminhos). **É aqui que o comando fica alcançável.**

**PR-4 — troca por item e comprovante**
- **DI-4.1** Troca: `returnItems` vira `[{ itemId, quantity }]`; saem as recusas `PARTIAL_RETURN_UNAVAILABLE` e
  `EXCHANGE_ONLY_PRODUCTS`; o passo 3 chama o comando; `SaleExchange` ganha `saleReturnId`, única por devolução.
- **DI-4.2** Retomada da troca (`resume` e `reconcileSaleExchanges`) lê o estado da devolução.
- **DI-4.3** Comprovante de devolução em PDF e a lista de devoluções no comprovante da venda.

**PR-5 — tela**
- **DI-5.1** Serviço e tipos da tela (`returnable`, `preview`, `returns`).
- **DI-5.2** Modal "Devolver itens": lista com vendido, já devolvido e quantidade a devolver; valor ao vivo pela
  prévia; motivo; destino do valor (crédito, reembolso ou "decidir depois").
- **DI-5.3** Painel da venda: bloco "Devoluções", total líquido, pendências de nota por parte, botão do comprovante.
- **DI-5.4** Tela de troca: escolher itens e quantidades.
- **DI-5.5** Textos em pt e en, com a paridade i18n.

Estados da tela, em todos os itens do PR-5: vazio ("nada a devolver nesta venda"), carregando, erro com "tentar de
novo", sem permissão (403 do portão vira aviso, não desloga); 375 px sem rolagem horizontal; tudo por teclado (Tab,
setas no campo de quantidade, Enter confirma, Esc fecha); foco volta ao botão que abriu.

## 6. Testes-guarda que falhariam hoje

| Teste | Por que falha hoje |
|---|---|
| `saleReturnMath.test.ts` (critérios 3 e 4) | a função não existe |
| `SaleReturnService.integration.test.ts` (1, 2, 9 a 14) | o DTO não aceita item (D1) |
| `SaleReturnService.concurrency.integration.test.ts` (15 a 17) | não há trava nem contagem |
| `SalesPlugin.returnedQuantity.integration.test.ts` (5, 6) | o estoque só volta pelo status (D8) |
| `saleReturn.acceptance.test.ts` (7, 8, 20 a 24) | `sale.returned` é um por venda (D5) |
| `simplesCaixa.devolucoes.test.ts` (19) | uma devolução por venda (D12) |
| `SaleReturnModal.test.tsx` (27 a 31) | não há modal por item |

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** a venda do §3, não paga, **quando** se devolve 1 xampu, **então** a resposta traz `totalCents` 1800,
   `saleFullyReturned: false`, e a venda continua `Finalized` — *Verificação:* `*.integration.test.ts`
2. **Dado** o critério 1, **quando** o passe de efeitos termina, **então** o razão tem D `3.2` 18,00 / C `1.1.2.01`
   18,00 e D `1.1.6` 7,50 / C `4.2` 7,50, com `sourceId` = id da devolução, e a devolução está `POSTED` —
   *Verificação:* `*.acceptance.test.ts`
3. **Dado** uma linha de 3 unidades com base 10,00, **quando** as 3 voltam em três devoluções, **então** os valores
   são 3,33, 3,34 e 3,33 e somam 10,00 — *Verificação:* `*.test.ts`
4. **Dado** uma venda com desconto no total não dividido por item, **quando** todas as linhas voltam em duas
   devoluções, **então** Σ `3.2` = crédito `3.1` + crédito `3.3` da venda, sem centavo de diferença —
   *Verificação:* `*.test.ts`
5. **Dado** o critério 1, **quando** a transação do comando fecha, **então** o estoque físico do xampu subiu 1, há um
   movimento "In" de 1 unidade e o item tem `returnedQuantity` 1 — *Verificação:* `*.integration.test.ts`
6. **Dado** uma venda com 1 de 2 xampus já devolvido, **quando** o resto volta e a venda vira `Returned`, **então** o
   estoque físico sobe 1 (e não 2) — *Verificação:* `*.integration.test.ts`
7. **Dado** a venda do §3 com 1 xampu devolvido, **quando** se devolvem o outro xampu e o corte, **então** a venda
   vira `Returned`, Σ `3.2` = 90,00, o custo devolvido é 15,00 e o `SaleSettlement` fica `CLOSED` —
   *Verificação:* `*.acceptance.test.ts`
8. **Dado** uma venda mista, **quando** só o xampu volta, **então** a subrazão ganha uma linha `REVENDA` negativa de
   18,00 no mês da devolução e nenhuma linha `SERVICO` — *Verificação:* `*.acceptance.test.ts`

**Bordas: recusa, repetição, concorrência, falha no meio, permissão, multiunidade**

9. **Dado** 2 xampus vendidos e 1 devolvido, **quando** se pedem 2, **então** 400 `RETURN_QTY_EXCEEDS` com
   `returnable: 1` e nada é gravado — *Verificação:* `*.integration.test.ts`
10. **Dado** quantidade 1,5, zero, ou o mesmo item duas vezes no pedido, **quando** se devolve, **então** 400
    `VALIDATION_ERROR` — *Verificação:* `*.test.ts`
11. **Dado** uma venda paga com `Package Balance` (de serviço, ou antiga de produto), **quando** se devolve um item,
    **então** 400 `RETURN_PACKAGE_BALANCE_WHOLE_ONLY`, o saldo do pacote não muda, e a rota antiga da venda inteira
    continua respondendo como antes — *Verificação:* `*.integration.test.ts`
12. **Dado** uma venda com item de pacote, **quando** se devolve um item, **então** 400 `RETURN_ITEM_PACKAGE` —
    *Verificação:* `*.integration.test.ts`
13. **Dado** o mês de hoje fechado, **quando** se devolve, **então** 400 `ACCOUNTING_PERIOD_NOT_OPEN` e estoque,
    `SaleSettlement` e itens ficam como estavam — *Verificação:* `*.integration.test.ts`
14. **Dado** uma devolução gravada, **quando** o mesmo pedido chega com a mesma `idempotencyKey`, **então** a resposta
    é a mesma devolução, com `alreadyRecorded: true`, e há um lançamento só; com outro conteúdo, 409
    `IDEMPOTENCY_KEY_REUSED` — *Verificação:* `*.integration.test.ts`
15. **Dado** 1 unidade ainda por devolver, **quando** duas devoluções dela chegam ao mesmo tempo, **então** uma
    responde 200 e a outra 409 `SALE_RETURN_CONFLICT`; o estoque sobe 1 — *Verificação:* `*.integration.test.ts`
16. **Dado** uma venda de 90,00 não paga, **quando** chegam ao mesmo tempo uma devolução de 18,00 e um pagamento de
    90,00, **então** ou o pagamento é recusado com o 409 do pagamento, ou entra antes e a devolução deixa 18,00 a
    devolver; nunca `paidCents` > devido sem "a devolver" — *Verificação:* `*.integration.test.ts`
17. **Dado** uma venda não paga, **quando** chegam ao mesmo tempo um cancelamento e uma devolução de parte, **então**
    só um vence, e o razão nunca tem o estorno da venda **e** um `3.2` — *Verificação:* `*.integration.test.ts`
18. **Dado** uma devolução `PENDING` cujo E1 foi lançado e o processo caiu antes do E3, **quando** o passe roda,
    **então** E3 a E6 são feitos, E1 não se repete e a devolução vira `POSTED` — *Verificação:* `*.integration.test.ts`
19. **Dado** uma venda paga com devoluções em novembro e em dezembro, **quando** se apura o Simples por caixa de cada
    mês, **então** cada mês deduz só a sua devolução — *Verificação:* `*.test.ts`
20. **Dado** uma venda com devolução de parte, **quando** se tenta cancelar, **então** 400 `SALE_HAS_RETURNS` —
    *Verificação:* `*.integration.test.ts`
21. **Dado** uma venda com devolução de parte, **quando** o `reconcileSaleReturns` antigo e a ponte antiga rodam,
    **então** nenhum `sale.returned` com `sourceId` = venda é criado — *Verificação:* `*.integration.test.ts`
22. **Dado** a venda N8 do §3, **quando** se devolve 1 xampu, **então** a parcela 2 fica com saldo 12,00, a parcela 3
    com 30,00, `1.1.2.01` = 0 e `refundableCents` = 0 — *Verificação:* `*.acceptance.test.ts`
23. **Dado** as vendas N2, N4 e N7, **quando** se devolve 1 xampu, **então** `refundableCents` é 1800, 1800 e 800, e
    o crédito do cliente aceita até esse valor e recusa 1 centavo a mais — *Verificação:* `*.acceptance.test.ts`
24. **Dado** uma venda não paga com devolução de parte, **quando** se tenta pagar com `Package Balance`, **então** 400
    `PACKAGE_BALANCE_AFTER_PARTIAL_RETURN` — *Verificação:* `*.integration.test.ts`
25. **Dado** um funcionário, **quando** chama qualquer rota deste BRIEF, **então** 403 `MEMBER_ROUTE_NOT_ENABLED`;
    **dado** o dono de outra conta, **então** 404 — *Verificação:* `*.integration.test.ts`
26. **Dado** duas unidades da mesma conta, **quando** se devolve um item na unidade A, **então** nenhum lançamento,
    estoque ou crédito da unidade B muda — *Verificação:* `*.integration.test.ts`
27. **Dado** uma devolução com os efeitos E1 a E6 feitos, queda antes do `POSTED` (falha injetada) e o mês fechado em
    seguida, **quando** o passe roda, **então** ela fica `POSTED`, com um lançamento por efeito e sem alerta —
    *Verificação:* `*.integration.test.ts`

**Tela (checklist binário)**

- [ ] 27. O modal mostra, por item, vendido, já devolvido e o campo de quantidade limitado ao que resta —
  *Verificação:* `vitest`
- [ ] 28. O valor que volta muda quando a quantidade muda e é o da prévia do servidor — *Verificação:* `vitest`
- [ ] 29. Venda sem nada a devolver mostra o estado vazio; erro da prévia mostra "tentar de novo"; 403 mostra o aviso
  de permissão e não desloga — *Verificação:* `vitest`
- [ ] 30. Em 375 px não há rolagem horizontal; o modal inteiro se opera só com teclado — *Verificação:* `runbook-tela`
- [ ] 31. Com motivo "arrependimento" ou "defeito", aparece o aviso do valor de volta em dinheiro; pt e en têm as
  mesmas chaves — *Verificação:* `vitest`
- [ ] 32. Na troca do balcão, escolher 1 de 3 itens abre o rascunho novo com o crédito daquele item —
  *Verificação:* `*.integration.test.ts`
- [ ] 33. **Dado** uma venda com um corte de parceiro (cota lançada) e um xampu, **quando** se devolve o corte por item,
  **então** 400 `RETURN_PARTNER_SERVICE_WHOLE_ONLY` e nada é gravado; **quando** se devolve o xampu, **então** 200 e a
  cota não muda — *Verificação:* `*.integration.test.ts` (PR-1 se o repasse já estiver na `main`; senão, no PR do repasse)
- [ ] **Não funcional:** `POST /api/sales/:saleId/returns` (passos 1 e 2) e `GET returnable` respondem com p95 ≤
  500 ms no servidor, em venda de 50 itens, com 50 mil lançamentos no tenant (alvo "Desempenho, lista" do destino
  §14, usado aqui por leitura da sessão) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** depois de uma queda entre os efeitos, a devolução fica `POSTED` em até 1 passada do
  reprocessamento, sem ação de ninguém — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Emitir a NF-e de entrada do produto devolvido e cancelar ou substituir NFS-e (lacuna `L-20261222-182411-4ee4`).
- Produto avariado que não volta ao estoque (lacuna `L-20261222-123806-62c1`).
- Devolução de pacote, de item de pacote e de consumo pago com saldo: é do BRIEF da devolução de pacote.
- Pagar o reembolso e criar o crédito: são do ESTORNO-PAGAMENTO e do PAGAMENTO-MISTO; aqui só muda o limite.
- Cota do profissional-parceiro na devolução de parte: aqui o serviço com cota é recusado (§2.2); lacuna `L-20261222-191719-f304`.
- Cancelar agendamento ligado ao serviço devolvido (lacuna `L-20261222-190837-fa81`).
- Desfazer uma devolução. Engano se corrige com venda nova.
- Devolver com data retroativa; quantidade com fração.
- Saldo de devolução maior que a receita do mês no Simples (lacuna `L-20261222-190836-ab10`).

## 7. Fases, e o que a revisão deve conseguir provar

| Fase | Itens | Comando que prova | Invariantes que não podem quebrar | Onde a sessão fecha |
|---|---|---|---|---|
| **PR-0** | DI-0.1 a 0.5 | `npx jest src/lib/saleReturnMath.test.ts --selectProjects unit`; snapshot de DTO; `npx tsc --noEmit` | Σ das partes = base, em qualquer ordem de devolução; nenhuma tabela existente muda de forma | migração aplicada em banco de teste |
| **PR-1** | DI-1.1 a 1.6 | integração dos critérios 1, 5, 6, 9 a 17, 20, 21, com `--runInBand` | nada é gravado quando o passo 1 ou 2 recusa; `returnedCents ≤ totalCents`; por linha, devolvido ≤ vendido; nenhum serviço de `accounting` importado por `features/dynamicTables/**` (`npm run check:arch`); nenhuma rota nova | handoff com o passe rodando |
| **PR-2** | DI-2.1 a 2.6 | aceitação dos critérios 2, 7, 8; integração do 18; unidade do 19 | Σ movimentos de estoque = saldo de `1.1.6`; custo devolvido ≤ custo da venda; subrazão: Σ linhas da venda ≥ 0 por item | handoff com o tie-out do estoque em 0 |
| **PR-3** | DI-3.1 a 3.6 | aceitação dos critérios 22 e 23; integração do 24, 25, 26 | `1.1.2.01` da venda = devido − pago + já devolvido ao cliente; `creditedBack + refunded ≤ max(0, paid − devido)`; guard de caminhos do openapi | handoff com as rotas respondendo |
| **PR-4** | DI-4.1 a 4.3 | integração do critério 32 e da retomada | `1.1.2.01` e `2.1.1.02` das duas vendas somam zero ao fim da troca; uma troca por devolução | handoff |
| **PR-5** | DI-5.1 a 5.5 | `npx vitest run` na pasta da venda; build de produção; `runbook-tela` do 30 | nenhuma conta de dinheiro feita na tela: todo valor vem do servidor; paridade pt/en | fecha o nó |

### Fichas

| Campo | PR-0 | PR-1 | PR-2 |
|---|---|---|---|
| Branch | `dev/di-0-contrato` | `dev/di-1-comando` | `dev/di-2-custo-imposto` |
| Destino | `main` | `main` | `main` |
| Sobreposição | PAGAMENTO-MISTO PR-0 e VENDA-BALCAO PR-0 (`schema.prisma`, presets de item) | VENDA-BALCAO PR-1 e PR-2, VENDA-MISTA PR-1 (`SalesPlugin.ts`, `stockSync.ts`); #1737 PR-1 (`SaleReversalBridge.ts`, reprocessamento) | #1737 PR-1 (`InventoryService.ts`, reprocessamento); REPASSE (`ReceitaFiscalService.ts`) |
| Dependências | PAGAMENTO-MISTO PR-0 (cria `SaleSettlement`) | PR-0; VENDA-MISTA PR-2 (para o teste com venda mista) | PR-1; #1737 PR-1 |
| Tamanho | cerca de 14 arquivos, 500 linhas | 15 arquivos, cerca de 800 linhas | cerca de 13 arquivos, 700 linhas |
| Aprovação | revisor (migração e contabilidade) | revisor (venda e estoque) | revisor (dinheiro e imposto) |
| Depois de pronto | rodar a migração; `sync-preset` de vendas; nada visível | nada visível: sem rota | nada visível |
| Se der errado | `git revert`; tabelas e colunas ficam vazias | `git revert`; sem rota, não há devolução gravada | `git revert`; idem |

| Campo | PR-3 | PR-4 | PR-5 |
|---|---|---|---|
| Branch | `dev/di-3-dinheiro-rota` | `dev/di-4-troca-comprovante` | `dev/di-5-tela` |
| Destino | `main` | `main` | `main` |
| Sobreposição | PAGAMENTO-MISTO PR-1 a PR-3, VENDA-PARCELADA PR-2, ESTORNO (`routes/sales.ts`, `salesController.ts`, `factory.ts`, `ReceivableService.ts`) | VENDA-BALCAO PR-3 e PR-4 (`SaleExchangeService.ts`, comprovante) | VENDA-BALCAO PR-5 e PR-6, PAGAMENTO-MISTO PR-6 e PR-7 (`SaleDetailPanel.tsx`, `finance_view.json`) |
| Dependências | PR-2; PAGAMENTO-MISTO PR-3; VENDA-PARCELADA PR-2; VENDA-MISTA PR-1 (cobertura) | PR-3; VENDA-BALCAO PR-4 | PR-3 e PR-4; VENDA-BALCAO PR-6; PAGAMENTO-MISTO PR-7 |
| Tamanho | cerca de 14 arquivos, 750 linhas | cerca de 11 arquivos, 550 linhas | cerca de 12 arquivos, 700 linhas |
| Aprovação | revisor (dinheiro) | revisor (dinheiro) | CI verde e build de produção |
| Depois de pronto | devolução por item pela API | troca de 1 item pela API; comprovante em PDF | botão "Devolver itens" na venda; troca por item na tela |
| Se der errado | **não reverter com devolução `PENDING`**: rodar o reprocessamento antes; devolução gravada fica e continua lida | `resume` nas trocas no meio, depois `git revert` | `git revert`; a API segue |

Nenhuma `integration/*`: nenhuma peça sozinha quebra a `main`, porque o comando só fica alcançável no PR-3, depois de
receita, custo, estoque e imposto estarem prontos.

## 8. Forks

### 8.1 Respondido pelo dono

| Fork | Fala (22/12/2026) | Onde entra |
|---|---|---|
| F-VB-1 | "Sim, num BRIEF próprio (Recomendado)" | este BRIEF e o PR-4 |
| F-VR-9 | "O operador escolhe na devolução. […] Sem validade." | §2.7 |
| F-VM-1 | "Só serviço" | §2.2 (venda paga com saldo só se devolve inteira) |
| F-E1D-2 | "Produto: estorna custo e estoque." | §2.5, E3 e E4 |

### 8.2 `RESPONDIDO — D-2026-12-03-ODOO`

**Dúvida:** (1) qual o teto da quantidade devolvida por linha; (2) na venda com parcelas abertas, qual parcela a
devolução abate primeiro.
**Fonte:** Odoo, nas duas.
**Regra adotada (D-2026-12-03-ODOO):** (1) a devolução aponta a linha de origem, e o já devolvido mais o pedido não
passa do vendido; devolução cancelada não conta. (2) o crédito é aplicado às parcelas em aberto na ordem do
vencimento, da mais antiga para a mais nova (a ordem é código lido; que a tela do Odoo aplique o crédito à fatura por
esse caminho é `inferido`).
**Sem resposta:** nenhuma.
**Contexto (não é regra):** no caixa do Odoo o desconto do total é uma linha de produto à parte, devolvida como linha;
no Luminaris o desconto já está dividido por item (D10), então a conta é a do §2.3.
**Opções configuráveis:** nenhuma encontrada nas duas partes.
**Onde vi:** `odoo/odoo@b90af5a` (20.0) — `addons/point_of_sale/models/pos_order_line.py` (`refunded_orderline_id` e
`refunded_qty`, :59-61; `_compute_refund_qty`, :96-100; `_prepare_refund_data`, :102-119; recusa em `_onchange_qty`,
:194-203); `addons/account/models/account_move_line.py` (ordenação por `date_maturity` no plano de conciliação,
:3093-3107).
**Busca negativa:** não se aplica.
**Configurações e ligações varridas:** não varri `res_config_settings` nem as telas do caixa para estas duas partes;
por isso nenhuma parte sai como "não responde".
**Não olhei:** ERPNext (`sales_and_purchase_return.py`), citado no roteiro; produto avariado e sucata; comissão;
cancelar pedido com devolução parcial.
**No Luminaris:** (1) vira o teto por linha do §2.2, com a soma lida de `SaleReturnLine` dentro da transação. (2) vira
a ordem do efeito E2. Tradução usada: "nota de crédito conciliada com as linhas a receber da fatura" = "valor
devolvido abatido dos títulos da venda". O nó tem autorização de planejamento; não há `executa`.

### 8.3 Decidido por delegação

| Fork | Pergunta | Opções | Recomendação | Status |
|---|---|---|---|---|
| **F-DI-1** (arquitetura) | Como o lançamento de cada devolução é identificado, se hoje cabe um `sale.returned` por venda (D5)? | **(a)** o mesmo tipo `sale.returned`, com `sourceId` = id da devolução; o antigo continua com o id da venda; um leitor único resolve os dois. Custo: 8 leitores passam pelo leitor único (§2.9) e os indicadores também. **(b)** `sourceId` composto, `<venda>#<n>`. Custo: nenhum leitor novo de tabela, mas toda busca exata vira busca por prefixo e o formato da chave vira contrato. **(c)** tipo novo `sale.item.returned`. Custo: vínculo e arquétipo novos, e todo relatório que soma devolução passa a somar dois tipos | **(a)**: é o molde do pagamento (`sale.payment` / id da linha), não muda relatório que filtra por tipo e deixa a regra do ticket médio possível (§14) | **DECIDIDO → (a)**, decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim") |

O checklist está escrito para a opção (a). Com (b) ou (c) mudam DI-0.5, DI-1.4 e a tabela do §2.9; o resto não.

## 9. Pendente de validação externa

| ID | Pergunta ao contador | O que foi lido | Comportamento seguro até a resposta | Trava o quê |
|---|---|---|---|---|
| P-DI-1 | "Salão do Simples, em SP, recebe de volta um produto vendido com NFC-e a consumidor final. Tem de emitir NF-e de entrada mesmo sem crédito de ICMS? Com que CFOP e CSOSN? Passados 45 dias da venda, muda algo?" | RICMS/SP, art. 452; Portaria SRE 41/2023, Anexo IV, art. 2º (dossiê, D03 e D05) | a devolução não emite nota; a venda mostra a pendência `return_without_entry_document` | nada do checklist |
| P-DI-2 | "Serviço desfeito por item, com NFS-e emitida e fora do prazo de cancelamento: como fica a dedução no Simples e no ISS?" (soma-se ao pedido de 22/12 do PR #1737) | Res. CGSN 140/2018, art. 17, que só fala de mercadoria (dossiê, D02) | lança o `3.2`, grava a linha negativa `SERVICO` no mês e deixa a pendência `service_returned_with_live_document` | nada do checklist |
| P-DI-3 | "Produto com ICMS por substituição ou PIS/Cofins monofásico na venda: a devolução de parte muda o que o salão apura?" | nada além do art. 17 | a linha negativa leva as mesmas marcas de exclusão da linha da venda | nada do checklist |

Lei lida e sem dúvida aberta: dedução no mês da devolução (Res. CGSN 140/2018, art. 17, I); arrependimento só fora
do estabelecimento, com devolução imediata do valor (CDC, art. 49); escolha do consumidor no defeito (CDC, art. 18,
§ 1º); a entrada do produto devolvido pede NF-e modelo 55, não NFC-e (Portaria SRE 41/2023, Anexo IV, art. 2º, I).

## 10. Insumos ausentes

- **`SaleSettlement`, crédito do cliente, baixa sem caixa do título e `SaleExchange` não existem no código.** Foram
  lidos só nos BRIEFs (D19, D20). O implementador confere nomes e assinaturas na `main` antes de cada PR.
- **Gancho de item no plugin:** foi lido que o `beforeUpdate` de item tem a exceção do `custoSnapshotCents`
  (`SalesPlugin.ts:80-86`). O ponto exato do `afterUpdate` de item onde somar o estoque não foi lido. DI-1.3 começa
  por essa leitura; se o plugin não tiver gancho de item depois da escrita, o item vira fork de arquitetura e para.
- **Escrita de DynamicTable dentro da transação do serviço:** o BRIEF do balcão registra que criar e atualizar
  aceitam `options.tx` (`DT/services/DynamicTableService.ts:577, 774`). Não foi relido aqui.
- **Em produção roda o intérprete de vínculos, não o mapper** (registro do BRIEF da venda a prazo, R1). O arquétipo do
  custo devolvido (DI-0.5) segue o `CogsArchetype`; não foi lido.
- **Anexo de NF-e (finalidade 4) e RICMS/SP, art. 136:** não lidos (dossiê, §5).

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. A devolução por item aceita linha de serviço. A devolução inteira de hoje já aceita, e sem isso a venda mista não
   poderia ser devolvida em partes até o fim.
2. Produto avariado fica de fora (lacuna `62c1`); toda devolução por item repõe o estoque.
3. Devolução sempre datada hoje; mês de hoje fechado recusa antes de gravar.
4. Motivo obrigatório, com código e texto. O texto não vai à auditoria.
5. Venda que chega a 100% devolvida vira `Returned`. É o que os indicadores e as pendências de nota esperam.
6. Cancelar depois de devolver parte é recusado; o caminho é devolver o resto.
7. A rota antiga da venda inteira não muda enquanto a venda não tem devolução de parte. Menos risco para o #1737.
8. Venda paga com saldo de pacote, de qualquer natureza, só se devolve inteira.
9. O comando só fica alcançável no PR-3. Por isso não há `integration/*`.
10. Agendamento ligado não é cancelado pela devolução de parte; a tela avisa (lacuna `fa81`).
11. Comprovante de devolução próprio, em PDF, no molde do comprovante do balcão.
12. O alvo de 500 ms do comando usa o número de "lista" do destino §14, por falta de um alvo de comando.

## 12. Achados fora de escopo (na caixa)

| Lacuna | O que é |
|---|---|
| `L-20261222-190836-ab10` | Simples por competência: devolução maior que a receita do mês não passa aos meses seguintes (Res. CGSN 140, art. 17, II). Inferido |
| `L-20261222-190837-fa81` | Serviço devolvido por item não cancela o agendamento ligado (caixa de expansão) |

Já estavam na caixa e continuam: `6f79` (este BRIEF a fecha), `62c1` (avariado), `4ee4` (nota de entrada; a
disciplina da SEFAZ-SP agora está lida no dossiê), `a5c1` (duas finalizações ao mesmo tempo).

## 13. Dependências de merge

- PAGAMENTO-MISTO PR-0 · antes do PR-0 · sem `SaleSettlement` não há onde pôr `returnedCents`.
- VENDA-MISTA PR-2 · antes do PR-1 · sem ela não existe venda mista para o teste do critério 8.
- #1737 PR-1 (devolução de produto) · antes do PR-2 · DI-2.6 muda os passes que ele cria; invertido, a venda devolvida
  por partes tem o custo e o estoque devolvidos duas vezes.
- PAGAMENTO-MISTO PR-3 e VENDA-PARCELADA PR-2 · antes do PR-3 · DI-3.1 a 3.3 mudam a trava, o limite e a baixa que
  eles criam.
- ESTORNO-PAGAMENTO (trava `refundedCents`, EP-4.2) · antes ou logo depois do PR-3 · quem entrar por último aplica o
  limite do §2.7; invertido sem o ajuste, o reembolso de venda com devolução de parte é recusado (seguro).
- VENDA-BALCAO PR-4 · antes do PR-4 · é a troca que o PR-4 muda.
- VENDA-BALCAO PR-6 e PAGAMENTO-MISTO PR-7 · antes do PR-5 · são as telas que o PR-5 muda.
- INDICADORES-CUSTOM (fonte `salesLedger`) · logo depois do PR-1 · passa a achar a venda pelo leitor único (§14).
- REPASSE-PARCEIRO · sem ordem · quem entrar por último liga a recusa `RETURN_PARTNER_SERVICE_WHOLE_ONLY` e o critério 33.
- Cota por devolução (lacuna `L-20261222-191719-f304`) · depois dos dois · só ela solta a recusa (§14).
- COMISSAO-FUNCIONARIO · sem ordem · a devolução de parte não toca a comissão.

## 14. O que muda nos vizinhos (não editados por este BRIEF)

| Vizinho | O que muda | Quem aplica |
|---|---|---|
| VENDA-BALCAO §2.7, §4 | sai "vale só quando todos os itens voltam" e "só de produto"; `returnItems` ganha quantidade; saem `PARTIAL_RETURN_UNAVAILABLE` e `EXCHANGE_ONLY_PRODUCTS`; `SaleExchange` única por devolução, não por venda. P-VB-1: a disciplina da SEFAZ-SP está lida (Portaria SRE 41/2023, Anexo IV); a pergunta encolhe para a P-DI-1 | DI-4.1 |
| PAGAMENTO-MISTO §2.2, §2.5, §2.6, §2.8 | trava de soma e espelho com `totalCents − returnedCents`; `from-return` aceita venda `Finalized` com devolução `POSTED`; limite = "a devolver" do §2.7; cancelar exige `returnedCents = 0` | DI-3.1, DI-3.2, DI-1.6 |
| ESTORNO-PAGAMENTO (reembolso de venda devolvida, EP-4.2) | o mesmo limite; a rota aceita venda com devolução `POSTED` | DI-3.2 ou o PR do estorno, o que entrar por último |
| VENDA-PARCELADA §2.4 | a baixa sem caixa passa a aceitar valor parcial, da parcela que vence primeiro para a última | DI-3.3 |
| Devolução de produto (#1737) | os passos de estoque e custo de venda `Returned` pulam venda com `SaleReturn`; nada muda para a venda devolvida inteira | DI-2.6 |
| Devolução de pacote | nada. A venda paga com saldo continua inteira, pelo `returnConsumption` | — |
| VENDA-MISTA §2.6, VM-1.3 | "devolver só o xampu" deixa de ser promessa; a cobertura mostra o devolvido por parte | DI-3.5 |
| INDICADORES-CUSTOM, item 25 | "devolução válida" acha a venda por `resolveSaleOfReturnEntries`, não pelo `sourceId`; "hoje toda devolução é pelo total" deixa de valer. A regra da contagem **não muda**: a venda só sai quando o `3.2` acumulado alcança a receita dela. Continua possível, porque cada `sale.returned` leva à venda e o acumulado é a soma por venda | PR dos indicadores |
| REPASSE-PARCEIRO §2.5 | `PartnerShare` do tipo `DEVOLUCAO` passa a ser por devolução, e a cota devolvida é a da linha, na proporção da quantidade. Até lá, serviço com cota lançada é recusado por item (`RETURN_PARTNER_SERVICE_WHOLE_ONLY`) | lacuna `L-20261222-191719-f304`, depois dos dois |
| COMISSAO-FUNCIONARIO | nada: a devolução de parte não gera evento de comissão | — |
| REGUA-COBRANCA e mora | título abatido por devolução usa o recibo `SALE_REVERSAL`, que a régua já trata como baixa | — |

## 15. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/saleReturnMath.ts`, `server/src/features/sales/dtos/SaleReturnDto.ts`, `server/src/features/dynamicTables/domain/presets/fields/number/NumberPresets.ts`, `server/src/features/dynamicTables/domain/presets/modules/finance/SalesItems*.ts`, `server/src/features/accounting/ports/AccountingSyncPort.ts`, `server/src/features/accountingBinding/domain/archetypes/**`, `server/src/features/accountingBinding/domain/fixtures/**`, `server/src/features/accounting/services/TieOutDiagnosticService.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts` |
| PR-1 | `server/src/features/sales/services/SaleReturnService.ts`, `server/src/features/sales/repositories/SaleReturnRepository.ts`, `server/src/features/sales/policies/SaleReturnPolicy.ts`, `server/src/features/sales/services/SalesCancellationService.ts`, `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts`, `server/src/features/dynamicTables/rules/plugins/sales/**`, `server/src/features/accounting/public/**`, `server/src/features/accounting/services/bridges/SaleReversalBridge.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/lib/factory.ts` |
| PR-2 | `server/src/features/accounting/services/InventoryService.ts`, `server/src/features/accounting/repositories/*Inventory*`, `server/src/features/accounting/domain/mappers/SaleReturnCogsMapper.ts`, `server/src/features/accounting/services/ReceitaFiscalService.ts`, `server/src/features/accounting/repositories/*ReceitaFiscal*`, `server/src/features/accounting/services/SimplesApuracaoService.ts`, `server/src/features/accounting/models/simplesCaixa.ts`, `server/src/features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge.ts`, `server/src/features/sales/services/SaleReturnService.ts`, `server/src/jobs/accountingSyncReconcile.job.ts` |
| PR-3 | `server/src/features/sales/services/SalePaymentService.ts`, `server/src/features/sales/services/RegisterPaymentService.ts`, `server/src/features/sales/services/CustomerCreditService.ts`, `server/src/features/accounting/services/ReceivableService.ts`, `server/src/features/accounting/services/FiscalDocumentEmissionService.ts`, `server/src/features/accounting/services/SaleFiscalCoverageService.ts`, `server/src/routes/sales.ts`, `server/src/controllers/salesController.ts`, `server/src/routes/docs/sales.paths.ts`, `server/src/lib/factory.ts` |
| PR-4 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/sales/services/SaleExchangeService.ts`, `server/src/features/sales/repositories/SaleExchangeRepository.ts`, `server/src/features/sales/dtos/SaleExchangeDto.ts`, `server/src/lib/saleReturnReceiptHtml.ts`, `server/src/lib/saleReceiptHtml.ts`, `server/src/routes/sales.ts`, `server/src/controllers/salesController.ts`, `server/src/routes/docs/sales.paths.ts` |
| PR-5 | `my-app/features/dashboard/category-views/finance/components/sales/**`, `my-app/features/dashboard/category-views/finance/services/FinanceService.ts`, `my-app/features/dashboard/category-views/finance/hooks/sales/**`, `my-app/public/locales/pt/finance_view.json`, `my-app/public/locales/en/finance_view.json` |

Testes de cada PR ficam ao lado dos arquivos acima. Pontos de disputa (PAR-001): `server/prisma/schema.prisma`,
`server/src/lib/factory.ts`, `server/src/routes/docs/sales.paths.ts`, `auditCanonical.ts`. Os nomes de arquivo dos
vizinhos ainda sem código (PR-3 e PR-4) são os dos BRIEFs deles e se conferem na `main` (§10).

## 16. Dado que já existe e como reverter

- **Vendas já devolvidas inteiras:** nada muda. O lançamento antigo fica com `sourceId` = venda e é lido pelo leitor
  único como uma devolução sem `returnId`. Não há migração de dado.
- **Itens antigos:** sem `returnedQuantity`, leem 0.
- **Reverter o código:** `git revert` de cada PR, do último para o primeiro. As migrações são aditivas: tabelas e
  colunas ficam. Devolução já gravada **não some**: o lançamento, o estoque e o título abatido continuam certos no
  razão; o que deixa de existir é o leitor único. Por isso, com devolução por item gravada, **não reverter o PR-1 nem
  o PR-2 sem antes reverter o PR-3** e rodar o reprocessamento até não haver `PENDING`; e, havendo devolução `POSTED`,
  o PR-1 fica (ele é quem impede o reprocessamento antigo de lançar a venda inteira de novo).

## 17. Frase de `executa`

> "Executa o BRIEF `BE-INCR-DEVOLUCAO-POR-ITEM`, PR-0 a PR-5, na ordem do §7, cada um depois das dependências do §13."

## 18. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: quantidade por item, já devolvido, teto, valor da parte com os dois
   descontos e o centavo, receita, imposto, custo, estoque, comissão, parcelas, vários meios, venda mista, várias
   devoluções e o resto, avariado (decidido: fora), nota e arrependimento estão no desenho; a troca de 1 item sai no
   PR-4.
2. **Graus:** cada fato do §1 tem V, I ou D. O que veio só de documento vizinho está marcado D e listado no §10.
3. **Caso adversarial tentado:** venda devolvida por partes que chega a `Returned` e encontra o reprocessamento antigo,
   que procura `sale.returned` pelo id da venda e relançaria o total (D14, critério 21); estoque físico dobrado na
   devolução final (D8, critério 6); pagamento pelo total depois da devolução de parte (critério 16); saldo de pacote
   pagando o total depois de devolver parte (critério 24).
4. **Checagem que teria falhado:** a leitura de `stockSync.ts:205-250` derrubou "o estoque físico já é por item"; a de
   `simplesCaixa.ts:141-149` derrubou "a subrazão já aguenta várias devoluções"; a de `NumberPresets.ts:173-182`
   derrubou a quantidade com fração; a da Portaria SRE 41/2023 derrubou "a disciplina da SEFAZ não foi lida".
5. **Duas primeiras linhas:** verdade (escopo, nenhuma conta nova, um tipo de lançamento, um fork) e risco (sem
   `executa`, quatro dependências sem código, nota de entrada fora, nada rodado).
