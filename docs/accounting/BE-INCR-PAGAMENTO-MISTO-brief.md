# BE-INCR-PAGAMENTO-MISTO — vários meios, parcial, troco, crédito do cliente e sinal (BRIEF, servidor e tela)

> **Verdade:** o BRIEF está completo, sem fork pendente. O F-PM-1 (de onde o lançamento do pagamento tira as contas) foi
> ratificado em 22/12: contas fixas no serviço. Cinco dúvidas de produto foram respondidas pelo Odoo. Reter o sinal fica fora do checklist até o
> contador responder a P-VR-4.
> **Risco:** falta o `executa`. E a venda paga por linha fica `Paid` sem `sale.settled`: sem a guarda do PM-1.5, o
> reprocessamento de hoje lança a liquidação de novo pelo total. Por isso o PR-1 não se reverte sozinho (§7).

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`57df2ce1c`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** o operador recebe uma venda com vários meios, em partes e em dias diferentes. Dinheiro aceita
  troco. Valor a maior vira crédito do cliente, se o operador escolher. O cliente paga sinal antes do serviço, e o
  sinal paga a venda depois. Na devolução, o operador deixa o valor como crédito, em parte ou inteiro.
- **O que não muda:** venda antiga, saldo de pacote, cartão parcelado, o lançamento da devolução.
- **O que o dono já decidiu:** F-PM-1 (§8), opção (a): contas fixas, nenhuma unidade reconfigurada.
- **O que vai ao contador, sem travar o resto:** conta e imposto do sinal retido (P-VR-4), o código do crédito do
  cliente na nota (P-PM-1) e a natureza da conta `2.1.1.02` (P-VR-8).
- **Tamanho:** 8 PRs (contrato; registrar; crédito e sinal; cancelar e devolver; leitores; nota; duas telas).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`PAGAMENTO-MISTO`](../plano/nos/PAGAMENTO-MISTO.md): tabela "Forks que valem aqui", lista de quem lê `sale.settled` e "Leitura da sessão sobre o F-VR-9" |
| Autorização | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Aceitar as recomendações, com reconferência (Recomendado)"; F-VR-9: "Reembolso ou crédito (Recomendado)". Campo `autorizacao` do nó: "Cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Forks herdados | F-VR-5 (a), 6 (a), 7 (a), 8 (a), 9 (a2), 10 (a), 11 (a), 19 (a) ([`PRE-ADR-VENDA-RECEBIVEL`](../adr/PRE-ADR-VENDA-RECEBIVEL.md) §4, §5, §10, §10.1). De hoje, ainda em branch: F-VP-1 (#1743), F-DN-1 (a) e F-DN-4 (a) (`dev/pre-adr-dinheiro`), F-RR-7 (a) (`dev/pre-adr-receita`) |
| Insumos lidos | PRE-ADR §0, §1, §4, §5, §10, §10.1, §11; `BE-INCR-VENDA-PARCELADA-brief.md` em `origin/dev/brief-venda-parcelada` (#1743); `PRE-ADR-DINHEIRO.md` §3.4 e §4 e os nós `TESOURARIA`, `CONC-ADQUIRENTE`, `REPASSE-PARCEIRO` em `origin/dev/pre-adr-dinheiro`; `PRE-ADR-RECEITA-RECORRENTE.md` §5 em `origin/dev/pre-adr-receita`; os dois BRIEFs do E1 em `origin/dev/e1-devolucao-forks` (#1737) e `origin/dev/brief-devolucao-pacote`; nó [[ESTORNO-PAGAMENTO]]; dossiês [`venda-recebivel`](../../pesquisas-legais/venda-recebivel/relatorio.md), [`simples-regime-caixa`](../../pesquisas-legais/simples-regime-caixa/relatorio.md) e [`e1-devolucao-pacote`](../../pesquisas-legais/e1-devolucao-pacote/relatorio.md); [`TRANSCRICAO-MOC70`](fontes-oficiais/TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md); o código da §1 |
| Nós vizinhos | Consome: [[VENDA-PARCELADA]] (predicado da venda a prazo, espelho de `paymentStatus`, título). É consumido por: [[ESTORNO-PAGAMENTO]], `CONC-ADQUIRENTE`, `TESOURARIA`, `GORJETA-TAXA-SERVICO`, devolução (E1) |

## 1. O que foi medido (22/12/2026, `57df2ce1c`)

Caminhos a partir de `server/src/`, salvo quando o caminho vem inteiro.

| # | Fato | Onde | Grau |
|---|---|---|---|
| R1 | O pagamento de hoje é **um** meio pelo **total**: a rota `POST /api/sales/pay` recebe `paymentMethod` e grava `paymentStatus = 'Paid'` com escrita `isSystem` | `routes/sales.ts:11`; `features/sales/dtos/RegisterPaymentDto.ts:16-28`; `features/sales/services/RegisterPaymentService.ts:112-130` | V |
| R2 | A liquidação nasce depois do commit, por venda `Finalized` + `Paid`, com `amount = totalAmount`; a ponte espera o lançamento de abertura existir | `features/accounting/services/bridges/SaleSettlementBridge.ts:54, 71-77, 94-106` | V |
| R3 | O débito sai de um mapa fechado: dinheiro `1.1.1.02`, Pix `1.1.1.01`, cartão `1.1.2.02`, saldo de pacote `2.1.1.01`. O crédito é `1.1.2.01` | `features/accounting/domain/mappers/SaleSettledMapper.ts:38-44, 99-102`; `features/accounting/fixtures/ChartOfAccountsFixture.ts:272-280` | V |
| R4 | **O reprocessamento lança `sale.settled` para toda venda `Finalized` ou `Returned` com `paymentStatus = 'Paid'` que não o tenha** | `jobs/accountingSyncReconcile.job.ts:883-908, 2030-2038` | V |
| R5 | Em produção as contas de `sale.settled` vêm do binding da unidade (papel `caixa-por-metodo:<meio>`). O arquétipo tem `sourceType` fixo e duas linhas | `features/accountingBinding/domain/archetypes/SettlementArchetype.ts:17-49`; `features/accountingBinding/services/AccountingBindingFeederService.ts:75-99`; `lib/factory.ts:1455-1462` | V |
| R6 | O contas a receber lança **fora** do binding, com código fixo, no molde: trava de soma → cria o recibo → `postEntry` → fecha; o reprocessamento conclui o que ficou no meio | `features/accounting/services/ReceivableService.ts:316-322, 340-362` | V |
| R7 | O lançamento é único por `(userId, unitId, sourceType, sourceId)` | `server/prisma/schema.prisma:874` | V |
| R8 | Existe uma leitura pública de "período aberto" para recusar antes de gravar a intenção. A checagem que vale fica dentro da transação do `postEntry` | `features/accounting/services/PostingService.ts:133-147, 418` | V |
| R9 | O plugin força `Finalized` quando o pagamento vira `Paid`, bloqueia cancelar venda `Paid` e deixa devolver venda `Finalized` paga | `features/dynamicTables/rules/plugins/SalesPlugin.ts:108-113, 119-122, 129-132` | V |
| R10 | Cancelar e devolver passam por um serviço que lê a venda, chama a guarda e só então escreve o status com `isSystem` | `features/sales/services/SalesCancellationService.ts:71-95` | V |
| R11 | A guarda da devolução decide por `paymentStatus` e `paymentMethod` da venda | `features/accounting/services/bridges/SaleReturnGuard.ts:28-30` | V |
| R12 | O cancelamento estorna `sale.finalized` e, se existir, `sale.settled`. O reprocessamento estorna a lista `sale.finalized`, `sale.settled`, `sale.cogs` | `features/accounting/services/bridges/SaleReversalBridge.ts:84-111`; `jobs/accountingSyncReconcile.job.ts:653-655` | V |
| R13 | O saldo de pacote tem **um** débito por venda (`@@unique([userId, unitId, saleId, kind])`) e o débito é pelo total, depois do commit | `server/prisma/schema.prisma:1218-1233`; `RegisterPaymentService.ts:99-108, 144` | V |
| R14 | O recebimento do caixa do Simples é uma linha por `(venda, origem)` e nasce do dia do `sale.settled` | `server/prisma/schema.prisma:3574-3590`; `features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge.ts:68-77` | V |
| R15 | A antecipação de IBS/CBS do pacote e a conferência "venda liquidada sem documento" leem `sale.settled` e tratam `sourceId` como id da venda | `features/accounting/repositories/IbsCbsPacoteRepository.ts:11, 21-25, 47-51`; `features/accounting/services/IbsCbsAssessmentService.ts:406-409` | V |
| R16 | O amarre do PDV tem um mapa fechado de origens que tocam `1.1.2.01` | `features/accounting/services/TieOutDiagnosticService.ts:28, 41-52` | V |
| R17 | A nota sai com um `detPag`. O `tPag` vem do `paymentMethod` da venda; saldo de pacote e meio desconhecido são recusados com nome. O payload já aceita até 100 `detPag` e `vTroco` | `features/accounting/models/nfeMontagem.ts:47-56, 323`; `features/accounting/dtos/NfePayloadDto.ts:201-219` | V |
| R18 | `paymentMethod` tem 5 opções e `paymentStatus` tem `Paid` e `Pending` | `features/dynamicTables/domain/presets/fields/select/SelectPresets.ts:44, 52` | V |
| R19 | A família `sales` é "só dono" para o funcionário. `customer-credits` não existe na tabela | `middleware/tenantMemberGate.ts:62-98` | V |
| R20 | `2.1.1.02` e `2.1.1.03` não aparecem em `server/src` nem em `server/prisma` | `grep -rn "2\.1\.1\.0[23]"` vazio; `ChartOfAccountsFixture.ts:57-58` (só `2.1.1.01`) | V |
| R21 | A tela paga com um modal de **um** meio, que chama `/sales/pay` | `my-app/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx:23-36, 87-100`; `my-app/lib/services/sales.service.ts:41` | V |

**Correção ao nó.** A tabela do nó diz que "o evento novo precisa de entrada no binding" e que o cancelamento "estorna
todos os pagamentos". O binding publicado é congelado por hash (BRIEF da venda a prazo, R3 de lá): entrada nova pede
binding versão 3 em cada unidade. Isso virou o F-PM-1. E o cancelamento continua recusado quando há pagamento (R9; regra
igual à da venda a prazo): não há o que estornar.

## 2. Desenho

### 2.1 Peças

1. **`SaleSettlement`** (Prisma): uma linha por venda, com `totalCents`, `paidCents`, `creditedBackCents`,
   `refundedCents`, `model` (`PAYMENTS` ou `LEGACY`) e `status` (`OPEN`, `CLOSING`, `CLOSED`). É a **trava de soma**
   da venda. A venda é linha de DynamicTable e não aceita atualização condicional; esta linha aceita.
2. **`SalePayment`** (Prisma, F-VR-5): uma linha por meio. Só acrescenta; corrigir é cancelar a linha com estorno.
3. **`CustomerCredit`** e **`CustomerCreditMovement`** (Prisma, F-VR-9): saldo em dinheiro por cliente e unidade, e os
   movimentos `OVERPAY`, `ADVANCE`, `RETURN`, `APPLY`, `APPLY_REVERSAL`, `REFUND` (e `FORFEIT`, reservado).
4. **Conta `2.1.1.02 Créditos de Clientes`** (passivo). **Nasce aqui, no PR-0.** Nenhum outro BRIEF a cria.
5. **Costura:** rota própria → controller → `SalePaymentService` → repositório → Prisma, com policy. Nada entra em
   `DynamicTableService`, `RuleContext` ou `RulePlugin` (Contrato §2.1). A venda só recebe o espelho, por `isSystem`.

### 2.2 Registrar pagamentos: ordem, trava e repetição

`POST /api/sales/:saleId/payments` recebe um **lote** de 1 a 10 linhas e uma `idempotencyKey` gerada pela tela.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | venda existe e é do tenant; `Finalized`; não é a prazo; `paymentStatus ≠ Paid`; não tem `sale.settled`; período de `receivedAt` aberto (R8); regras de cada linha (§4) | **sim**: 400, 404, 409. Nada foi gravado |
| 2. Uma transação | (a) lote com a mesma chave já existe → devolve o lote, sem efeito; (b) cria ou lê o `SaleSettlement`; `LEGACY` → 409; (c) **trava de soma**: `paidCents += Σ` só se `status = OPEN` e `paidCents + Σ ≤ totalCents`; (d) cria as linhas `PENDING`; (e) baixa o crédito usado, só se o saldo cobre; (f) soma o excedente ao crédito; (g) auditoria | **sim**: é a checagem que vale. Falhou, desfaz tudo |
| 3. Depois do commit | um `postEntry` por linha (`sale.payment` / id da linha), que só roda se o lançamento de abertura existir | não recusa para sempre: o que falhar fica `PENDING` |
| 4. Fecho | grava `entryId`, `PENDING → POSTED` (condicional) e regrava o espelho na venda | não |

- **Dois pagamentos ao mesmo tempo:** os dois passam no passo 1; só um passa no 2(c). O outro recebe 409
  `SALE_BALANCE_CHANGED` e a tela recarrega o saldo.
- **Pedido repetido** (duplo clique, nova tentativa depois de timeout): a mesma `idempotencyKey` devolve o lote
  gravado. A mesma chave com conteúdo diferente → 409 `IDEMPOTENCY_KEY_REUSED`.
- **Queda entre o 2 e o 3, ou no 3:** o passe novo `reconcileSalePayments` relança toda linha `PENDING`. O lançamento
  é único pela chave do R7.
- **A retomada procura antes de lançar.** O `postEntry` confere o período (`PostingService.ts:386`) antes de procurar o
  lançamento já feito (`:398`). Por isso o passe procura pela chave (`findEntryBySource`) antes de
  lançar e de novo se o período recusar: achou, marca `POSTED`, mesmo com o mês fechado (molde
  `PayableService.ts:1553-1570`). "Sem lançamento" é sempre "procurei pela chave e não há", nunca "linha sem `entryId`".
- **Mês fechado:** o passo 1 recusa com 400 antes de gravar. Se o mês fechar entre o 1 e o 3, a linha fica `PENDING`,
  entra na bandeja do reprocessamento com alerta (`reportPendingSafely`, `accountingSyncReconcile.job.ts:226`) e a
  tela mostra "aguardando lançamento". Ninguém muda a data sozinho: o contador reabre o mês ou o operador cancela a
  linha (cancelar linha sem lançamento não gera estorno).
- **Abertura ainda não lançada** (a ponte da venda falhou): o pagamento é aceito e fica `PENDING`. A venda não espera
  o razão (alvo "Disponibilidade" do destino §14).

### 2.3 Lançamento por pagamento

Um lançamento por linha, datado em `receivedAt`: **D conta do meio (valor aplicado + excedente) / C `1.1.2.01` (valor
aplicado) / C `2.1.1.02` (excedente, se houver)**. Meio → conta: dinheiro `1.1.1.02`, Pix `1.1.1.01`, cartão de débito
e de crédito `1.1.2.02`, crédito do cliente `2.1.1.02`. O troco não entra no razão (F-VR-7): `tenderedCents` e
`changeCents` ficam na linha, para a conferência de caixa do `TESOURARIA`. Os códigos são fixos no serviço (F-PM-1 a).

### 2.4 Venda antiga e os dois caminhos

- Venda com `sale.settled` continua como está. Não há migração nem linha `SalePayment` criada para trás. A leitura
  `GET /api/sales/:saleId/payments` devolve, para ela, uma linha sintética `legacy: true` montada do `paymentMethod`,
  do total e do `paidAt`.
- **Saldo de pacote continua no caminho antigo** (`/api/sales/pay`, `sale.settled`), sozinho e pelo total: o débito do
  pacote é um por venda (R13) e o BRIEF do E1 estorna o `sale.settled` do consumo. Misturar pacote com outro meio fica
  fora (lacuna na caixa).
- `/api/sales/pay` com dinheiro, Pix ou cartão passa a **delegar**: cria um lote de uma linha pelo saldo, com a chave
  `legacy:<saleId>`. Quem chama a rota antiga não quebra.
- **Um caminho por venda, garantido no banco.** O caminho antigo também cria o `SaleSettlement`, com `model = LEGACY`,
  antes de lançar. A chave única da linha impede os dois. O reprocessamento do R4 pula venda `PAYMENTS`.

### 2.5 Espelho na venda

Depois de cada mudança, o serviço regrava na venda, por `isSystem`: `paymentStatus` (`Pending`, `Partial`, `Paid`),
`paidAt` (dia do pagamento que quitou) e `paymentMethod` (o meio, se todas as linhas vivas têm o mesmo; `Mixed`, se
não). Regras: **só escreve em venda `Finalized`** (senão o R9 traz a devolvida de volta a `Finalized`); a verdade é o
`SaleSettlement`; o reprocessamento usa a mesma função. É a porta que o VP-1.5 da venda a prazo cria; aqui ela ganha
outro chamador.

### 2.6 Crédito do cliente e sinal

- **Saldo por `(dono, unidade, cliente)`**, com o cliente apontado por `customerRef` (linha de `customers`, como o
  saldo de pacote em `schema.prisma:1195-1208`). O razão é por unidade; o crédito de uma unidade não paga venda de
  outra (lacuna na caixa).
- **Entra** por: excedente de pagamento (`OVERPAY`, F-VR-8), sinal (`ADVANCE`, F-VR-10) e devolução (`RETURN`, F-VR-9).
- **Sai** por: pagamento de venda com o meio `Customer Credit` (`APPLY`) e reembolso (`REFUND`).
- **Toda saída** baixa o saldo com atualização condicional (`balanceCents ≥ valor`) **dentro** da transação, antes de
  qualquer lançamento. Dois usos ao mesmo tempo: um perde e recebe 400 `CUSTOMER_CREDIT_INSUFFICIENT`.
- **Sinal:** `POST /api/customer-credits/:customerRef/advances`. Grava o movimento `ADVANCE` com o dia do pagamento, o
  meio, `advanceForType` (`SALE`, `APPOINTMENT` ou nenhum), `advanceForRef` e, se houver, a **cláusula de retenção**
  (texto e data do aceite). Lança D conta do meio / C `2.1.1.02`.
- **Usar o sinal:** o operador escolhe "Crédito do cliente" na tela de pagamento. Se a venda tem sinal ligado, a tela
  já traz a linha preenchida com `min(sinal, saldo da venda)`. Nada é aplicado sem o operador confirmar
  (`RESPONDIDO — D-2026-12-03-ODOO`, §8.2). Sinal maior que a venda: o resto continua no crédito.
- **Devolver o sinal ou qualquer crédito:** `POST /api/customer-credits/:customerRef/refunds`, em dinheiro ou Pix:
  D `2.1.1.02` / C conta do meio. Reembolso no cartão fica fora (depende da adquirente).
- **Reter o sinal** (F-VR-11): **não entra no checklist.** A conta de receita e o imposto são a P-VR-4. Este BRIEF
  guarda a cláusula no movimento e reserva o tipo `FORFEIT`; a rota não existe. Sem cláusula gravada, a retenção
  nunca poderá ser feita, e crédito de devolução ou de excedente nunca é retido.
- **Devolução vira crédito** (F-VR-9): `POST /api/customer-credits/from-return`, só para venda `Returned` com o
  `sale.returned` lançado: D `1.1.2.01` / C `2.1.1.02`. Pode ser **parte** do valor (`RESPONDIDO`, §8.2). Trava, na
  transação: `creditedBackCents + refundedCents + valor ≤ paidCents`. O reembolso em dinheiro é do
  [[ESTORNO-PAGAMENTO]], que soma em `refundedCents` sob a mesma trava.

### 2.7 Cancelar um pagamento lançado errado

`POST /api/sales/:saleId/payments/:paymentId/cancel` desfaz **só aquela linha** (`RESPONDIDO`, §8.2).

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | linha `PENDING` ou `POSTED`; `SaleSettlement` `OPEN`; período de hoje aberto | sim |
| 2. Uma transação | linha → `CANCELLING` (condicional); `paidCents −= valor`; crédito usado volta (`APPLY_REVERSAL`); excedente sai do crédito **só se o saldo ainda cobre** | sim: excedente já gasto → 400 `OVERPAY_CREDIT_ALREADY_USED`, nada muda |
| 3. Depois do commit | estorna o lançamento com data de hoje (`reverseEntry`, idempotente); procura pela chave: linha sem lançamento pula, linha `PENDING` com lançamento estorna | não |
| 4. Fecho | `CANCELLING → CANCELLED`; espelho | não |

A intenção (`CANCELLING`) fica gravada antes do estorno; o `reconcileSalePayments` retoma. Molde: `driveCancelling`
(`features/accounting/services/PayableService.ts:974, 1038`). Venda `Returned` ou `Cancelled` não cancela pagamento:
o dinheiro que volta ao cliente é reembolso, do [[ESTORNO-PAGAMENTO]].

### 2.8 Cancelar e devolver a venda

- **Cancelar:** recusado se houver linha viva (`PENDING`, `POSTED`, `CANCELLING`). Regra de hoje (R9) e da venda a
  prazo. A guarda **fecha a trava antes de escrever o status**: `SaleSettlement` `OPEN → CLOSING` só se
  `paidCents = 0` (cria a linha já `CLOSING` se não existir). Um pagamento que chegue depois recebe 409.
- **Devolver:** permitido com pagamento. `OPEN → CLOSING` com qualquer `paidCents`. O lançamento não muda
  (`sale.returned`: D `3.2` / C `1.1.2.01` pelo total). `1.1.2.01` fica credor pelo que o cliente pagou, e o operador
  escolhe crédito (§2.6) ou reembolso.
- Depois da ponte, `CLOSING → CLOSED`. Se a escrita do status falhar, o serviço volta a `OPEN`. Se cair no meio, o
  reprocessamento decide pela venda: status `Finalized` com trava `CLOSING` → volta a `OPEN`; `Cancelled` ou
  `Returned` → `CLOSED`.
- A guarda da devolução (R11) passa a perguntar ao `SaleSettlement` qual é o caminho da venda. Caminho antigo: como
  hoje. Caminho novo: não há saldo de pacote a barrar.

### 2.9 O que o cartão guarda (para o `CONC-ADQUIRENTE`)

Na linha de cartão: `cardBrand`, `cardInstallments` (1 a 24; acima de 1 só no crédito), `nsu`, `authCode` e
`acquirerRef`, **todos opcionais** (F-DN-4 a). Nunca número de cartão, validade ou código de segurança. A agenda de
recebíveis (`CardReceivable.salePaymentId`) e a taxa são daquele nó; aqui o débito é o bruto em `1.1.2.02`.

### 2.10 Lugares reservados

- **Gorjeta** (`GORJETA-TAXA-SERVICO`): nasce no pagamento, fora do total. O contrato do lote ganha depois a lista
  opcional `tips[]`, e a gorjeta vive em tabela própria (`SaleTip`) que aponta para `SalePayment.id`. Nenhuma coluna de
  `SalePayment` muda. Hoje o schema `.strict()` recusa `tips`.
- **Banco e caixa por pagamento** (`TESOURARIA`): `paymentAccountId` e `cashSessionId` já nascem na linha, nulos.
- **Disputa** ([[ESTORNO-PAGAMENTO]]): `status` é texto; `DISPUTED` e `CHARGED_BACK` entram sem migração.

### 2.11 Imposto e nota

| Ponto | Regra | Fonte | Grau |
|---|---|---|---|
| Sinal no Simples | entra na receita no faturamento, na entrega ou na prestação, o que vier primeiro. O sinal recebido não entra no DAS | Res. CGSN 140, art. 2º, §§ 8º e 9º (dossiê `simples-regime-caixa`, item 5) | V (lido no dossiê; cópia de outubro, menos de 90 dias) |
| Sinal no ISS | o fato gerador é a prestação. **Nenhuma nota sai no recebimento do sinal**; a nota é a da venda | LC 116, art. 1º (dossiê `e1-devolucao-pacote`, item 4) | V |
| Sinal no IBS/CBS (2027, regime regular) | cada valor pago antes do fornecimento gera antecipação sobre esse valor; a exceção de 5 dias não está regulamentada na CBS | LC 214, art. 10, §§ 4º a 7º (red. LC 227/2026); Dec. 12.955, art. 11, §§ 5º e 6º (dossiê `venda-recebivel`, item 8) | V |
| O que este BRIEF faz com isso | grava o dia, o valor e o destino do sinal. **Não calcula a antecipação**: é item do `IBS-CBS-2027` (lacuna na caixa) | PRE-ADR §5 | — |
| Arras | computadas no preço se o contrato é cumprido; quem pagou e desiste pode perdê-las; com direito de arrependimento, só indenizam | CC, arts. 417, 418 e 420 (dossiê `venda-recebivel`, D02) | V |
| Crédito sem validade | não expira (F-VR-9). O CDC anula cláusula que tire a opção de reembolso | CDC, art. 51, II (dossiê `venda-recebivel`, item 10) | V |
| Simples pelo caixa (só 2026) | acaba em 01/01/2027; a apuração pelo caixa **recusa** o mês que tiver pagamento por linha (400 `CAIXA_COM_PAGAMENTO_POR_LINHA`). A chave do R14 não muda | Res. CGSN 190/2026 (dossiê `simples-regime-caixa`, item 6). **Leitura da sessão, a confirmar:** o ajuste do F-VR-5 falava em mudar a chave "em 2026"; o código sai em 2027 | I |
| Nota com vários meios | um `detPag` por pagamento, com o valor aplicado; Σ `vPag` = `vNF`; sem `vTroco` (o valor já é o líquido) | `TRANSCRICAO-MOC70` linhas 136-142 e 190 (regra 865) | V |
| `tPag` do crédito do cliente | **sem fonte lida.** A nota recusa com nome, como já faz com o saldo de pacote (R17), até a P-PM-1 | — | — |

Normas não relidas nesta sessão: valem os dossiês citados. Nenhum texto novo foi baixado.

## 3. Simulação dos lançamentos

Venda de serviço de R$ 300,00. Antes: `sale.finalized` D `1.1.2.01` 300,00 / C `3.1` 300,00.

| # | Caso | Lançamentos | `1.1.2.01` | `2.1.1.02` |
|---|---|---|---|---|
| S1 | Misto exato: dinheiro 100, Pix 120, débito 80 | D `1.1.1.02` 100 / C `1.1.2.01` 100 · D `1.1.1.01` 120 / C `1.1.2.01` 120 · D `1.1.2.02` 80 / C `1.1.2.01` 80 | 0 | 0 |
| S2 | A menor: Pix 100 | D `1.1.1.01` 100 / C `1.1.2.01` 100. Venda `Partial` | 200 | 0 |
| S3 | A maior com troco: entrega 350 em dinheiro | D `1.1.1.02` 300 / C `1.1.2.01` 300. Na linha: entregue 350, troco 50 | 0 | 0 |
| S4 | A maior com crédito: Pix de 350 | D `1.1.1.01` 350 / C `1.1.2.01` 300 / C `2.1.1.02` 50 | 0 | 50 |
| S5 | Sinal usado inteiro: sinal 90 (Pix), depois crédito 210 em 3× | sinal: D `1.1.1.01` 90 / C `2.1.1.02` 90 · aplica: D `2.1.1.02` 90 / C `1.1.2.01` 90 · cartão: D `1.1.2.02` 210 / C `1.1.2.01` 210 | 0 | 0 |
| S6 | Sinal maior que a venda: sinal 400 | sinal: D `1.1.1.01` 400 / C `2.1.1.02` 400 · aplica 300: D `2.1.1.02` 300 / C `1.1.2.01` 300 | 0 | 100 |
| S7 | Sinal devolvido (90, Pix) | D `2.1.1.02` 90 / C `1.1.1.01` 90 | — | 0 |
| S8a | Venda cancelada, sinal 90 **não aplicado** | estorno do `sale.finalized`: D `3.1` 300 / C `1.1.2.01` 300. O sinal não se mexe; o operador devolve (S7) ou deixa | 0 | 90 |
| S8b | Venda com sinal 90 **aplicado**, pedido de cancelar | cancelar → 400 `SALE_HAS_PAYMENTS`. Cancela a linha: estorno D `1.1.2.01` 90 / C `2.1.1.02` 90. Depois cancela como S8a | 0 | 90 |
| S9 | Cartão com taxa: débito 80, taxa 1,39% | aqui: D `1.1.2.02` 80 / C `1.1.2.01` 80. Depois, no `CONC-ADQUIRENTE`: D `4.6` 1,11 / C `1.1.2.02` 1,11 · D banco 78,89 / C `1.1.2.02` 78,89 | 220 | 0 |
| S10 | Devolução da S1; cliente quer 120 de crédito e 180 de volta | `sale.returned`: D `3.2` 300 / C `1.1.2.01` 300 (saldo −300) · crédito: D `1.1.2.01` 120 / C `2.1.1.02` 120 · reembolso ([[ESTORNO-PAGAMENTO]]): D `1.1.2.01` 180 / C conta do meio | 0 | 120 |
| S11 | Devolução da S2 (só 100 pagos) | `sale.returned`: D `3.2` 300 / C `1.1.2.01` 300 (saldo −100). Crédito ou reembolso até 100 | −100 → 0 | até 100 |

**Amarres:** saldo de `2.1.1.02` = Σ `CustomerCredit.balanceCents` da unidade. Por venda viva, `1.1.2.01` = total −
`paidCents`. Em S9, `1.1.2.02` fecha em zero: 80 − 1,11 − 78,89.

**Ordens que quebravam a conta, e como ficam**

| # | Ordem de eventos | Sem a trava | Com este desenho |
|---|---|---|---|
| Q1 | dois pagamentos pelo saldo inteiro ao mesmo tempo | `1.1.2.01` credor pelo dobro | trava de soma na transação (§2.2, 2c): o segundo recebe 409 |
| Q2 | o mesmo pedido chega duas vezes | dois recebimentos | `idempotencyKey` única por venda |
| Q3 | venda cancelada ou devolvida entre um pagamento e outro | pagamento em venda morta | a guarda fecha a trava antes do status (§2.8) |
| Q4 | venda paga por linha vira `Paid`; o reprocessamento roda (R4) | `sale.settled` pelo total: liquidação em dobro | `model` na trava; o passe pula `PAYMENTS` (PM-1.5) |
| Q5 | o mesmo crédito paga duas vendas ao mesmo tempo | saldo negativo | baixa condicional do saldo na transação |
| Q6 | cancela-se o pagamento cujo excedente já foi gasto | crédito negativo | recusa na transação, antes do estorno (§2.7) |
| Q7 | queda entre gravar e lançar | pagamento sem razão | linha `PENDING`; `reconcileSalePayments` relança |
| Q8 | o mês fecha entre a conferência e o lançamento | lançamento recusado, pagamento perdido | linha `PENDING` + bandeja com alerta; nada muda de data |
| Q9 | "virar crédito" clicado duas vezes, ou crédito mais reembolso acima do pago | passivo maior que o dinheiro | trava `creditedBack + refunded ≤ paid` e `idempotencyKey` |
| Q10 | o espelho grava `Paid` em venda devolvida | a venda volta a `Finalized` (R9) | o espelho só escreve em `Finalized` |
| Q11 | o PR-1 é revertido com pagamentos já lançados | Q4 de novo | o PR-1 não se reverte sozinho (§7) |

## 4. Contratos (esboço em Zod e Prisma)

```prisma
model SaleSettlement {   // trava de soma da venda; uma por venda
  id String @id @default(cuid()); userId String; unitId String
  saleRef String          // *Ref → DT `sales`; venda Finalized é imutável e não se apaga (PRE-ADR §1)
  totalCents BigInt; paidCents BigInt @default(0)
  creditedBackCents BigInt @default(0); refundedCents BigInt @default(0)   // refunded: ESTORNO-PAGAMENTO
  model String            // PAYMENTS | LEGACY
  status String @default("OPEN")   // OPEN | CLOSING | CLOSED
  @@unique([userId, unitId, saleRef])
}
model SalePayment {      // só acrescenta; sem soft-delete: cancelar = status + estorno
  id String @id @default(cuid()); userId String; unitId String; saleRef String
  batchKey String; lineNo Int
  method String           // Cash | Pix | Debit Card | Credit Card | Customer Credit
  amountCents BigInt      // aplicado à venda (> 0)
  tenderedCents BigInt?; changeCents BigInt?     // só Cash
  overpaidCents BigInt @default(0)
  cardBrand String?; cardInstallments Int?; nsu String?; authCode String?; acquirerRef String?
  reference String?       // texto livre (antigo paymentReference)
  paymentAccountId String?; cashSessionId String?; receivableReceiptId String?   // reservados
  status String           // PENDING | POSTED | CANCELLING | CANCELLED
  receivedAt DateTime     // dia, no fuso do escopo
  entryId String?; reversalEntryId String?; cancelReason String?
  createdById String?; cancelledById String?; createdAt DateTime @default(now())
  @@unique([userId, unitId, saleRef, batchKey, lineNo])
  @@index([userId, unitId, saleRef]); @@index([userId, unitId, status])
}
model CustomerCredit {
  id String @id @default(cuid()); userId String; unitId String
  customerRef String      // *Ref → DT `customers` (guarda contra órfão: PM-2.7)
  balanceCents BigInt @default(0)
  @@unique([userId, unitId, customerRef])
}
model CustomerCreditMovement {   // só acrescenta
  id String @id @default(cuid()); userId String; unitId String; creditId String
  kind String             // OVERPAY | ADVANCE | RETURN | APPLY | APPLY_REVERSAL | REFUND | FORFEIT (reservado)
  deltaCents BigInt       // > 0; o sinal vem do kind
  method String?          // ADVANCE e REFUND
  sourceType String; sourceId String
  advanceForType String?; advanceForRef String?
  forfeitClauseText String?; forfeitClauseAcceptedAt DateTime?
  status String           // PENDING | POSTED
  occurredAt DateTime; entryId String?; createdById String?; createdAt DateTime @default(now())
  @@unique([userId, unitId, sourceType, sourceId, kind])
}
```

```ts
// server/src/lib/salePaymentLines.ts — puro, sem Prisma
const Cents = z.number().int().positive().max(MAX_CENTS);
const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly);
const Key = z.string().uuid();
const Card = { cardBrand: z.string().max(40).optional(), cardInstallments: z.number().int().min(1).max(24).optional(),
  nsu: z.string().max(40).optional(), authCode: z.string().max(40).optional(), acquirerRef: z.string().optional() };
export const SalePaymentLine = z.object({
  method: z.enum(['Cash', 'Pix', 'Debit Card', 'Credit Card', 'Customer Credit']),
  amountCents: Cents,                                  // aplicado à venda
  tenderedCents: Cents.optional(),                     // só Cash
  overpaidCents: z.number().int().min(0).default(0),
  overpayTo: z.literal('CUSTOMER_CREDIT').optional(),  // obrigatório quando overpaidCents > 0
  reference: z.string().max(255).optional(), ...Card,
}).strict();
// validateSalePaymentLines(lines, { remainingCents, hasCustomer, hasPackageItem }) → erros nomeados (400):
//   PAYMENT_EXCEEDS_BALANCE · CASH_TENDERED_MISMATCH (entregue ≠ aplicado + excedente + troco, troco ≥ 0)
//   TENDERED_ONLY_FOR_CASH · OVERPAY_REQUIRES_CHOICE · OVERPAY_REQUIRES_CUSTOMER · CUSTOMER_CREDIT_REQUIRES_CUSTOMER
//   CUSTOMER_CREDIT_NO_OVERPAY · CARD_FIELDS_ONLY_FOR_CARD · CARD_INSTALLMENTS_ONLY_CREDIT
//   PACKAGE_SALE_REQUIRES_FULL_PAYMENT (venda com item de pacote: Σ do lote = saldo inteiro)

// POST /api/sales/:saleId/payments
export const RegisterSalePaymentsSchema = z.object({ tableId: z.string().min(1), idempotencyKey: Key,
  receivedAt: DateOnly.optional(),                     // padrão: hoje no fuso do escopo; nunca futuro nem antes da venda
  payments: z.array(SalePaymentLine).min(1).max(10) }).strict();
// GET  /api/sales/:saleId/payments?tableId= → { saleId, totalCents, paidCents, remainingCents, creditedBackCents,
//   refundedCents, paymentStatus, model, payments: [{ id, lineNo, method, amountCents, tenderedCents, changeCents,
//   overpaidCents, cardBrand, cardInstallments, nsu, authCode, status, receivedAt, legacy }] }   // centavos em texto
// POST /api/sales/:saleId/payments/:paymentId/cancel  { tableId, reason: z.string().min(3).max(255) }.strict()

// customer-credits (família nova)
// GET  /api/customer-credits/:customerRef?unitId= → { balanceCents, movements: [...] } (página de 50)
export const AdvanceSchema = z.object({ unitId: z.string().min(1), idempotencyKey: Key, amountCents: Cents,
  method: z.enum(['Cash', 'Pix', 'Debit Card', 'Credit Card']), receivedAt: DateOnly.optional(),
  advanceForType: z.enum(['SALE', 'APPOINTMENT']).optional(), advanceForRef: z.string().min(1).optional(),
  forfeitClause: z.object({ text: z.string().min(10).max(2000), acceptedAt: DateOnly }).strict().optional(),
  ...Card }).strict();                                 // POST /:customerRef/advances
export const CreditRefundSchema = z.object({ unitId: z.string().min(1), idempotencyKey: Key, amountCents: Cents,
  method: z.enum(['Cash', 'Pix']), refundedAt: DateOnly.optional(), reason: z.string().min(3).max(255) }).strict();
export const CreditFromReturnSchema = z.object({ tableId: z.string().min(1), saleId: z.string().min(1),
  idempotencyKey: Key, amountCents: Cents }).strict(); // POST /from-return
```

**Bordas.**

| Borda | Resposta |
|---|---|
| Dado antigo | Venda com `sale.settled`: sem `SaleSettlement`, leitura sintética (§2.4), nenhuma migração. `from-return` de venda antiga cria a trava `LEGACY` com `paidCents` = total, se o `sale.settled` existe e não foi estornado |
| Repetição | Mesma `idempotencyKey`: devolve o que foi gravado, sem efeito. `sourceId` do movimento é a chave: P2002 = já feito. Reprocessar não duplica (R7) |
| Concorrência | Trava de soma (venda) e baixa condicional (crédito), as duas na transação. Reprocessamento junto com o pedido: quem perde a troca `PENDING → POSTED` trata como feito |
| Uso errado | Venda inexistente, de outro dono ou `tableId` errado → 404 (guarda de `RegisterPaymentService.ts:55-58`). Venda não `Finalized` → 400. Venda a prazo → 400 `INSTALLMENT_SALE_PAYS_BY_TITLE`. Venda quitada → 400 `SALE_ALREADY_PAID`. `Package Balance` no lote → 400 `PACKAGE_BALANCE_NOT_MIXABLE`. Cliente inexistente → 404. `advanceForType` sem `advanceForRef` → 400. `tips` ou campo desconhecido → 400 |
| Quem pode | Dono da conta. `sales` já é "só dono" (R19); `customer-credits` entra na tabela do gate como "só dono". **Este BRIEF não abre nada ao funcionário.** Escopo de escrita pelo `AccountingScopeResolver` (`controllers/salesController.ts:72`) |
| Código de erro | Regra de negócio é 400, 404 ou 409. Nunca 401 |
| Contagem | 10 linhas por lote e 24 parcelas no cartão: recusa no schema, antes de qualquer escrita. Sem limite de lotes por venda |
| Limite que recusa × impresso | Todos recusam. Nenhum é só aviso |
| Efeito ao lado | Só o `SalePaymentService` escreve `SalePayment`, a trava e o espelho. Só o `CustomerCreditService` escreve saldo e movimento. Só os dois lançam `sale.payment` e `customer.credit.*` |
| Formato gravado | `sourceType`: `sale.payment`, `customer.credit.advance`, `customer.credit.refund`, `customer.credit.return`; `sourceId` = id da linha ou do movimento. Descrição: `Pagamento — Venda <saleId> (<meio>)`. Dias `YYYY-MM-DD` lidos como escritos. Auditoria: `sale.payment.registered`, `sale.payment.cancelled`, `customer.credit.moved` |
| Multiunidade | Tudo leva `unitId`. A unidade do pagamento é a da venda. O crédito é da unidade |

## 5. Checklist numerado

Cada item vira um commit com o id no título.

**PR-0 — contrato**

- **PM-0.1** Migração aditiva dos quatro models da §4, com prólogo defensivo de SQLite. Nenhuma tabela antiga muda.
- **PM-0.2** Conta `2.1.1.02 Créditos de Clientes` (passivo, aceita lançamento) no `ChartOfAccountsFixture`, nos kits
  e no mapa referencial, e a constante `CREDITOS_DE_CLIENTES_CODE`. Unidade existente recebe a conta pelo mesmo
  caminho das contas novas anteriores (insumo ausente I-2).
- **PM-0.3** `server/src/lib/salePaymentLines.ts`: schemas e `validateSalePaymentLines`, com teste unitário de cada
  erro da §4.
- **PM-0.4** Presets: `paymentMethod` ganha `Customer Credit` e `Mixed`. `Partial` em `paymentStatus` vem do VP-0.3.
- **PM-0.5** DTOs e snapshot de shape, inserindo sem reordenar.

**PR-1 — registrar e lançar**

- **PM-1.1** `SalePaymentRepository` (trava de soma, lote, linhas, com `tx`) e `SalePaymentPolicy`.
- **PM-1.2** `SalePaymentService.register` com os quatro passos da §2.2, para dinheiro, Pix e cartão, com troco e
  parcial. Excedente e `Customer Credit` respondem 400 até o PR-2.
- **PM-1.3** Lançamento da §2.3, com as contas fixas no `SalePaymentService` (F-PM-1 a).
- **PM-1.4** Espelho da §2.5 (porta do VP-1.5).
- **PM-1.5** **Um caminho por venda:** o caminho antigo cria a trava `LEGACY`; `maybeSyncSaleSettled` e o filtro do
  reprocessamento (`accountingSyncReconcile.job.ts:2038`) pulam venda `PAYMENTS`; conflito vira pendência
  `SALE_SETTLEMENT_MODEL_CONFLICT`.
- **PM-1.6** `/api/sales/pay` delega (§2.4); `Package Balance` segue como hoje. Se o `BE-INCR-VENDA-MISTA` já tiver
  entrado, a recusa dele a saldo de pacote em venda com item que não é serviço (`PACKAGE_BALANCE_SERVICE_ONLY`; dono,
  22/12: "Só serviço") continua valendo depois da delegação.
- **PM-1.7** Passe `reconcileSalePayments`: relança `PENDING`, conclui `CANCELLING`, corrige o espelho e a trava
  `CLOSING` (§2.8), e registra na bandeja.
- **PM-1.9** Estorno por fora: a guarda `SUBLEDGER_OWNED_ENTRY` do `reverseEntry` (`PostingService.ts:638`, hoje `ar.` e
  `ap.`) passa a cobrir `sale.payment`; o serviço estorna com `automaticWriter`.
- **PM-1.8** Rotas `POST` e `GET /api/sales/:saleId/payments`, `openapi`, guard de contagem de caminhos e allowlist
  do `auditCanonical.ts` para `sale.payment.registered`.

**PR-2 — crédito do cliente e sinal**

- **PM-2.1** `CustomerCreditRepository`, `CustomerCreditService` e policy: `credit`, `debit` (condicional) e extrato.
- **PM-2.2** Excedente vira crédito (`OVERPAY`) e `Customer Credit` vira meio, na transação do PM-1.2.
- **PM-2.3** Sinal: `POST /:customerRef/advances`, com cláusula opcional e lançamento.
- **PM-2.4** Reembolso do crédito em dinheiro ou Pix: `POST /:customerRef/refunds`.
- **PM-2.5** Devolução vira crédito: `POST /from-return`, com a trava da §2.6.
- **PM-2.6** Família `customer-credits`: rotas, `openapi`, guard de caminhos, linha "só dono" no
  `tenantMemberGate.ts` e allowlist de `customer.credit.moved`.
- **PM-2.7** Guarda contra órfão: apagar cliente com saldo de crédito diferente de zero é recusado, no mesmo lugar
  em que o saldo de pacote é protegido (insumo ausente I-3).

**PR-3 — cancelar pagamento; cancelar e devolver a venda**

- **PM-3.1** `SalePaymentService.cancel` (§2.7) e a rota.
- **PM-3.2** `assertSaleClosable` em `features/accounting/public`, chamada pelo `SalesCancellationService` antes da
  escrita: fecha a trava (§2.8); cancelamento com linha viva → 400 `SALE_HAS_PAYMENTS`.
- **PM-3.3** `SaleReversalBridge`: depois do efeito, `CLOSING → CLOSED`; falha da escrita devolve a `OPEN`.
- **PM-3.4** `SaleReturnGuard` lê o caminho da venda na trava (R11).
- **PM-3.5** Pendência `RETURNED_SALE_WITH_OPEN_CREDIT` na bandeja: venda devolvida com `paidCents −
  creditedBackCents − refundedCents > 0` há mais de 30 dias (conta pelo dia do `sale.returned`, que fica no razão).

**PR-4 — leitores e venda a prazo**

- **PM-4.1** `TieOutDiagnosticService`: `sale.payment` e `customer.credit.return` entram nas origens do amarre (R16).
- **PM-4.2** Conferência de IBS/CBS "venda sem documento" (R15) inclui a venda com `sale.payment` no mês, pela
  `saleRef` da linha.
- **PM-4.3** Antecipação do pacote (R15) lê o dia do lote que quitou a venda de pacote. Como essa venda exige
  pagamento inteiro num lote, o valor e o dia são únicos, como hoje.
- **PM-4.4** Apuração do Simples pelo caixa recusa o mês com pagamento por linha (§2.11).
- **PM-4.5** Venda a prazo: a entrada aceita de 1 a 10 recibos (`downPayment.receipts`, VP §2.7).
- **PM-4.6** `Customer Credit` como meio de recibo de **título de origem venda** (entrada e parcela): D `2.1.1.02` /
  C `1.1.2.03`, com a baixa do crédito na mesma transação que cria o recibo (`ReceivableService.ts:340-346`);
  cancelar o recibo devolve o crédito.

**PR-5 — nota fiscal**

- **PM-5.1** `nfeMontagem` e `FiscalDocumentEmissionService`: venda `PAYMENTS` sai com um `detPag` por linha viva; o
  saldo ainda não pago usa o `tPag` do `paymentMethod` da venda, como hoje. Linha `Customer Credit` → recusa nomeada
  (P-PM-1). Venda antiga e venda a prazo: payload igual ao de hoje e ao do VP-3.1.
  **Venda com serviço e produto** (`BE-INCR-VENDA-MISTA`): a NFC-e cobre só o produto, e a soma dos meios passaria do
  valor da nota (regra 865). Com um meio só, `vPag` = valor dos produtos; com mais de um, recusa nomeada
  `MIXED_SALE_MULTIPLE_PAYMENTS` até o contador responder a P-VM-3 (de lá).

**PR-6 — tela de pagamento**

- **PM-6.1** `SalePaymentPanel` no lugar do modal de um meio: linhas (meio, valor), "falta pagar" ao vivo, valor
  entregue e troco no dinheiro, bloco recolhível "dados do cartão" (bandeira, parcelas, NSU, autorização), saldo de
  crédito do cliente e a linha do sinal já sugerida.
- **PM-6.2** Excedente: a tela pergunta "troco" (só dinheiro) ou "deixar como crédito"; sem cliente na venda, a
  segunda opção fica desabilitada com o motivo escrito.
- **PM-6.3** Lista dos pagamentos no painel da venda, com estado (`aguardando lançamento`, `lançado`, `cancelado`) e
  "cancelar pagamento" com motivo.
- **PM-6.4** Quatro estados em tudo que lê do servidor (vazio, carregando, erro com "tentar de novo", sem
  permissão); 409 `SALE_BALANCE_CHANGED` recarrega o saldo e mantém o que foi digitado.
- **PM-6.5** 375 px sem rolagem horizontal; tudo pelo teclado (Tab, Enter adiciona linha, Esc fecha, foco volta ao
  botão que abriu); textos em `finance_view.json`, pt e en; `Partial` e `Mixed` onde a venda mostra pagamento.
- **PM-6.6** "Saldo de pacote" só aparece como meio único, em venda só de serviço, e segue pelo caminho antigo.

**PR-7 — tela de crédito e sinal**

- **PM-7.1** "Crédito do cliente": saldo, extrato paginado, "receber sinal" (com a cláusula opcional e o aviso de
  que ela é exigida para reter) e "devolver crédito".
- **PM-7.2** Na venda devolvida: "deixar como crédito", com o valor máximo calculado e campo para parte do valor.
- **PM-7.3** Os mesmos quatro estados, 375 px, teclado e pt/en do PM-6.4 e PM-6.5.

## 6. Testes-guarda que falhariam hoje

| Teste | Por que falha hoje |
|---|---|
| dois meios numa venda geram dois lançamentos e zeram `1.1.2.01` (S1) | o DTO aceita um meio (R1) |
| Pix de 100 em venda de 300 deixa `Partial` e 200 em `1.1.2.01` (S2) | o valor é sempre o total (R2) |
| dois `register` simultâneos pelo saldo: um 200 e um 409 (Q1) | não há trava |
| venda paga por linha + reprocessamento: nenhum `sale.settled` (Q4) | R4 lança |
| Pix de 350: 50 em `2.1.1.02` e Σ saldos = saldo da conta (S4) | a conta não existe (R20) |
| sinal 90 + venda 300: `2.1.1.02` zera depois de aplicar (S5) | não há sinal |
| cancelar venda com pagamento vivo → 400; cancelar a linha estorna só ela (S8b) | não há linha |
| `from-return` duas vezes com a mesma chave: um movimento (Q9) | não há rota |

## Critérios de aceite (DoR)

1. **Dado** uma venda `Finalized` de R$ 300,00 sem pagamento, **quando** o operador registra dinheiro 100,00, Pix
   120,00 e débito 80,00 num lote, **então** existem 3 linhas `POSTED`, 3 lançamentos `sale.payment`, `1.1.2.01` da
   venda zera e a venda mostra `Paid` e `Mixed` — *Verificação:* `*.acceptance.test.ts`
2. **Dado** a mesma venda, **quando** só um Pix de 100,00 é registrado, **então** a venda mostra `Partial`,
   `remainingCents` é 20000 e nenhum `sale.settled` existe — *Verificação:* `*.integration.test.ts`
3. **Dado** uma venda de 300,00, **quando** o operador informa dinheiro com entregue 350,00 e aplicado 300,00,
   **então** o lançamento é D `1.1.1.02` 300,00 / C `1.1.2.01` 300,00 e a linha guarda troco 50,00 —
   *Verificação:* `*.integration.test.ts`
4. **Dado** uma venda de 300,00 com cliente, **quando** entra um Pix de 350,00 com `overpayTo = CUSTOMER_CREDIT`,
   **então** o lançamento credita 300,00 em `1.1.2.01` e 50,00 em `2.1.1.02`, e o saldo do cliente é 50,00 —
   *Verificação:* `*.integration.test.ts`
5. **Dado** um cliente com sinal de 90,00 ligado à venda de 300,00, **quando** o operador aplica 90,00 de crédito e
   210,00 no cartão de crédito em 3×, **então** `2.1.1.02` e `1.1.2.01` zeram, `1.1.2.02` tem 210,00 e a linha do
   cartão guarda bandeira, 3 parcelas e NSU vazio — *Verificação:* `*.integration.test.ts`
6. **Dado** um sinal de 400,00 e uma venda de 300,00, **quando** o operador tenta aplicar 400,00, **então** a
   resposta é 400 `PAYMENT_EXCEEDS_BALANCE`; aplicando 300,00, o saldo de crédito fica 100,00 —
   *Verificação:* `*.integration.test.ts`
7. **Dado** uma venda com saldo de 300,00, **quando** dois lotes de 300,00 chegam ao mesmo tempo, **então** um
   responde 200 e o outro 409 `SALE_BALANCE_CHANGED`, e existe um lançamento só —
   *Verificação:* `*.integration.test.ts` (no CI, Linux)
8. **Dado** um lote já gravado, **quando** o mesmo pedido chega de novo com a mesma `idempotencyKey`, **então** a
   resposta traz as mesmas linhas e o número de lançamentos não muda — *Verificação:* `*.integration.test.ts`
9. **Dado** uma venda `Paid` por linhas, **quando** o reprocessamento roda, **então** não existe `sale.settled`
   para ela e `1.1.2.01` não muda — *Verificação:* `*.integration.test.ts`
10. **Dado** uma venda com pagamento vivo, **quando** o operador pede para cancelar a venda, **então** a resposta é
    400 `SALE_HAS_PAYMENTS` e nada muda; **quando** um pagamento chega depois de a devolução fechar a trava,
    **então** ele recebe 409 — *Verificação:* `*.integration.test.ts`
11. **Dado** a venda do critério 1 devolvida, **quando** o operador deixa 120,00 como crédito, **então** o
    lançamento é D `1.1.2.01` / C `2.1.1.02` de 120,00; um segundo pedido de 200,00 responde 400
    `RETURN_CREDIT_EXCEEDS_PAID` — *Verificação:* `*.integration.test.ts`
12. **Dado** um pagamento com excedente de 50,00 já usado em outra venda, **quando** o operador cancela esse
    pagamento, **então** a resposta é 400 `OVERPAY_CREDIT_ALREADY_USED` e nenhum estorno existe —
    *Verificação:* `*.integration.test.ts`
13. **Dado** o mês de `receivedAt` fechado, **quando** o lote é enviado, **então** a resposta é 400 e nenhuma
    linha existe; **dado** o fechamento entre gravar e lançar, **então** a linha fica `PENDING` e a bandeja tem a
    pendência — *Verificação:* `*.integration.test.ts`
14. **Dado** uma venda antiga com `sale.settled`, **quando** a tela pede os pagamentos, **então** vem uma linha
    `legacy: true` com o meio e o total, e `POST` de pagamento responde 400 `SALE_ALREADY_PAID` —
    *Verificação:* `*.integration.test.ts`
15. **Dado** um funcionário (não dono), **quando** chama qualquer rota de `sales/*/payments` ou
    `customer-credits`, **então** o gate recusa sem alcançar o serviço — *Verificação:* `*.integration.test.ts`
16. **Dado** um cliente da unidade A com crédito, **quando** uma venda da unidade B tenta usar `Customer Credit`,
    **então** a resposta é 400 `CUSTOMER_CREDIT_INSUFFICIENT` — *Verificação:* `*.integration.test.ts`
17. **Dado** uma venda paga em dinheiro e Pix, **quando** a NFC-e é montada, **então** o payload tem dois `detPag`
    (`01` e `17`) e Σ `vPag` = `vNF`; a venda antiga gera o payload de hoje, byte a byte; **e** a venda com serviço
    de 60,00 e produto de 40,00 paga em dinheiro e Pix recusa a NFC-e com `MIXED_SALE_MULTIPLE_PAYMENTS` —
    *Verificação:* `*.unit.test.ts`
18. **Dado** a tela de pagamento a 375 px, **quando** o operador usa só o teclado para pôr duas linhas e confirmar,
    **então** o lote é enviado sem tocar no mouse e não há rolagem horizontal — *Verificação:* `*.test.tsx`
19. **Dado** a API fora do ar, **quando** a tela de pagamento abre, **então** mostra o erro com "tentar de novo";
    sem pagamentos mostra o vazio; carregando mostra o esqueleto; sem permissão mostra o aviso —
    *Verificação:* `*.test.tsx`
20. **Dado** um pagamento de R$ 80,00 já lançado cuja execução caiu antes do `POSTED` (falha injetada) e o mês fechado em
    seguida, **quando** o passe roda, **então** a linha fica `POSTED`, há um lançamento só e nenhum alerta; **e quando** o
    operador cancela a linha antes de o passe rodar, **então** o lançamento é estornado, com data de hoje — *Verificação:*
    `*.integration.test.ts`

- [ ] **Não funcional:** `GET /api/sales/:saleId/payments` e `GET /api/customer-credits/:customerRef` respondem com p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant (alvo "Desempenho, lista" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** diferença de 0 centavo entre Σ `CustomerCredit.balanceCents` e o saldo de `2.1.1.02`, e entre `totalCents − paidCents` e o saldo da venda em `1.1.2.01`, em todos os passos dos critérios 1 a 12 (alvo "Exatidão monetária" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** a tela de pagamento passa em 375 px de largura, só pelo teclado, com contraste WCAG 2.2 nível AA (alvo "Telas críticas" do destino §14) — *Verificação:* `*.test.tsx`

## Fora de escopo

- Reter o sinal (rota e lançamento): P-VR-4. Fica só a cláusula gravada.
- Reembolso de venda devolvida, chargeback e MED ([[ESTORNO-PAGAMENTO]]). Reembolso de crédito no cartão.
- Agenda de recebíveis, taxa e conciliação do cartão (`CONC-ADQUIRENTE`). Caixa físico e conferência (`TESOURARIA`).
- Gorjeta (`GORJETA-TAXA-SERVICO`); só o lugar fica reservado.
- Saldo de pacote junto com outro meio; pagamento parcial de venda com item de pacote.
- Crédito do cliente entre unidades. Validade do crédito. Antecipação de IBS/CBS do sinal.
- Validar `advanceForRef` de agendamento contra a agenda sincronizada (insumo ausente I-1).
- Migração de venda antiga. Abrir rota ao funcionário. Regime de caixa para pagamento por linha.

## 7. Fases, e o que a revisão deve conseguir provar

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | PM-0.1 a 0.5 | `npx jest src/lib/__tests__/salePaymentLines.test.ts --selectProjects unit`; `npx tsc --noEmit`; migração aplicada num banco com venda antiga | nenhuma tabela antiga muda; snapshot sem reordenar; `2.1.1.02` não colide em fixture, kits e PRs abertos | fecha com a migração e o teste puro verdes |
| **PR-1** | PM-1.1 a 1.9 | integração dos critérios 1, 2, 3, 7, 8, 9, 13, 14 e 20, com `--runInBand`; `npm run check:arch` | um lançamento por linha; `1.1.2.01` da venda = total − `paidCents`; nenhum `sale.settled` em venda `PAYMENTS`; nada de `accounting` importado por `features/dynamicTables/**`; nenhum efeito antes da transação do passo 2 | fecha antes do crédito |
| **PR-2** | PM-2.1 a 2.7 | integração dos critérios 4, 5, 6, 11, 15 e 16 | Σ saldos = `2.1.1.02`; saldo nunca negativo; `creditedBack + refunded ≤ paid`; nenhuma rota `FORFEIT` | fecha com o sinal |
| **PR-3** | PM-3.1 a 3.5 | integração dos critérios 10 e 12 | a trava fecha antes do status; `SaleReturnedMapper` não muda; nenhum estorno antes da transação do cancelamento | fecha com as guardas |
| **PR-4** | PM-4.1 a 4.6 | integração do amarre com diferença 0 nos casos S1, S4, S10; teste da conferência de IBS/CBS; teste do título com `Customer Credit` | venda antiga e venda a prazo sem diff de lançamento; `Σ títulos em aberto = 1.1.2.03` | sessão curta |
| **PR-5** | PM-5.1 | `npx jest src/features/accounting/models/__tests__/nfeMontagem.test.ts --selectProjects unit` (critério 17) | payload da venda antiga e da venda a prazo idênticos | revisor fiscal |
| **PR-6** | PM-6.1 a 6.6 | `npx vitest run` na pasta `sales` (critérios 18 e 19); build de produção | paridade pt/en; `SalesView.totalPago.test.tsx` verde | fecha a tela de pagamento |
| **PR-7** | PM-7.1 a 7.3 | `npx vitest run` nos testes novos; build de produção | paridade pt/en; nenhum botão "reter" | fecha a entrega |

Todos saem da `main` e voltam para ela. Nenhum precisa de `integration/*`: o PR-0 só acrescenta, e nenhuma venda usa
o caminho novo antes do PR-6 (a delegação do PM-1.6 é a única porta, e ela já passa pela guarda do PM-1.5, do mesmo
PR). PR-0 a PR-5: `revisor-independente` obrigatório (dinheiro e documento fiscal).

**Dado que já existe e como reverter.** Nenhum dado antigo é tocado. PR-0, PR-5, PR-6 e PR-7 revertem com
`git revert`. **PR-1 a PR-4 não se revertem sozinhos depois de existir `SalePayment` `POSTED`:** sem a guarda do
PM-1.5, o reprocessamento liquida a venda de novo (Q11). Para voltar atrás, reverta a tela (PR-6) e a delegação
(PM-1.6), e mantenha a guarda. Lançamento feito não se apaga: corrige-se por estorno.

### Fichas

| Campo | PR-0 | PR-1 | PR-2 | PR-3 |
|---|---|---|---|---|
| Branch | `dev/pm-0-contrato` | `dev/pm-1-registrar` | `dev/pm-2-credito-sinal` | `dev/pm-3-cancelar-devolver` |
| Destino | `main` | `main` | `main` | `main` |
| Sobreposição | VP PR-0 (`schema.prisma`, presets); `dev/pre-adr-receita` (`2.1.1.03`) | VP PR-1 (`SaleSettlementBridge`, reconcile, `RegisterPaymentService`) | E1 (#1737) e `dev/brief-devolucao-pacote` (devolução) | VP PR-2 e E1 (`SalesCancellationService`, `SaleReversalBridge`, `SaleReturnGuard`) |
| Dependências | VP PR-0 mergeado (VP-0.3: `Partial`) | PR-0; VP PR-1 (VP-1.4 `isInstallmentSale`, VP-1.5 espelho) | PR-1 | PR-2; VP PR-2 |
| Tamanho | cerca de 12 arquivos, 500 linhas | 15 arquivos, cerca de 800 linhas | cerca de 14 arquivos, 750 linhas | cerca de 10 arquivos, 550 linhas |
| Aprovação | revisor (migração em dinheiro) | revisor | revisor | revisor |
| Depois de pronto | rodar a migração; `sync-preset` de `sales`; nada visível | `/sales/pay` passa a gravar linha; tela igual | sinal e crédito pela API | cancelar e devolver fecham a trava |
| Se der errado | `git revert`; tabelas ficam vazias | não reverter a guarda (§7); reverter só o PM-1.6 | `git revert`; saldos gravados seguem válidos | `git revert`; a trava volta a não fechar |

| Campo | PR-4 | PR-5 | PR-6 | PR-7 |
|---|---|---|---|---|
| Branch | `dev/pm-4-leitores` | `dev/pm-5-nota` | `dev/pm-6-tela-pagamento` | `dev/pm-7-tela-credito` |
| Destino | `main` | `main` | `main` | `main` |
| Sobreposição | VP PR-2 (`TieOutDiagnosticService`, IBS/CBS, apuração do caixa) | VP PR-3 (`nfeMontagem`) | VP PR-4 (`SaleActionModals`, `finance_view.json`); lote da onda 1 (`84e1`, `7c91`) | PR-6 (`finance_view.json`) |
| Dependências | PR-2; VP PR-2 | PR-1; VP PR-3 | PR-1, PR-2, PR-3; VP PR-4 | PR-2, PR-3, PR-6 |
| Tamanho | cerca de 10 arquivos, 500 linhas | 4 arquivos, 200 linhas | cerca de 13 arquivos, 800 linhas | cerca de 10 arquivos, 600 linhas |
| Aprovação | revisor (lei: IBS/CBS e Simples) | revisor (lei) | verde | verde |
| Depois de pronto | amarre e conferências enxergam o pagamento por linha | nota com um `detPag` por meio | o operador recebe com vários meios | o operador recebe sinal e devolve crédito |
| Se der errado | `git revert` | `git revert`; nota emitida não volta | `git revert`; volta o modal de um meio | `git revert` |

## 8. Forks

### 8.1 Ratificado em 22/12

**F-PM-1 — de onde o lançamento do pagamento tira as contas (arquitetura) — RATIFICADO: (a)**

Fala do dono, em pergunta que juntava três recomendações: "Aceitar as 3 (Recomendado)" (`D-2026-12-22-RESPOSTAS-DOS-BRIEFS`).

Evidência: em produção, as contas do `sale.settled` são dado do binding de cada unidade (R5). O binding publicado é
congelado; mudar pede versão nova e ativação por unidade. O contas a receber lança por código fixo, fora do binding
(R6). No F-VP-1, hoje, o dono escolheu a opção em que "nenhuma unidade precisa ser reconfigurada". Os bindings lidos
(`clinicBinding.ts:91-96`, grau V; `saleBinding.ts`, grau I: não abri as linhas dos papéis) usam as mesmas contas por meio.

| Opção | Efeito | Custo real |
|---|---|---|
| **(a) Código fixo no serviço, como o contas a receber** (recomendada) | `SalePaymentService` lança direto pelo `PostingService`, com o mapa da §2.3. Nenhuma unidade é reconfigurada | o pagamento deixa de seguir o binding: se um dia uma unidade tiver conta de caixa diferente no binding, o `sale.settled` antigo e o `sale.payment` novo usam contas diferentes. O recibo do contas a receber já tem esse mesmo limite |
| (b) Binding versão 3 com o evento `sale.payment` | o pagamento segue a conta por papel da unidade, como o `sale.settled` | arquétipo novo (o de hoje tem duas linhas e `sourceType` fixo; o excedente pede a terceira), binding v3 em todos os kits, ativação em cada unidade e mais um PR antes do PR-1. A conta `2.1.1.02` vira papel novo |
| (c) Código fixo, lendo do binding ativo a conta do papel `caixa-por-metodo:<meio>` quando existir | respeita a conta da unidade sem versão nova | mistura as duas fontes; não li se existe leitura pública dos papéis do binding ativo (insumo ausente I-4) |

Pesquisa: Odoo e ERPNext não respondem isto (é arquitetura nossa). Li o arquétipo, o alimentador, os dois bindings e
o molde do contas a receber. **Recomendo (a)**, pela mesma razão do F-VP-1.

### 8.2 Respondidos pela consulta — `RESPONDIDO — D-2026-12-03-ODOO`

Consulta em `odoo/odoo@6f8e8e43d095e1d3f2a822e932acabb9f3e25aae` (20.0), por subagente, conferida pela sessão nos
trechos `button_cancel`, `js_assign_outstanding_line` e `js_remove_outstanding_partial` de
`addons/account/models/account_move.py`. O ERPNext não foi consultado: nenhuma parte ficou sem resposta.

| # | Dúvida | Regra adotada | Onde vi | No Luminaris |
|---|---|---|---|---|
| O1 | A devolução pode ir parte em dinheiro, parte em crédito? | Sim. No PDV a devolução aceita várias linhas de pagamento, inclusive a "conta do cliente" | `point_of_sale`: `pos_order.py` `_refund`; `payment_screen.js` `showPaymentMethod`; `pos_order.js` `hasRemainingDue` | §2.6: `from-return` aceita parte do valor; a soma com o reembolso não passa do pago. Fecha a leitura 2 do nó. Tradução: "conta do cliente" → crédito do cliente |
| O2 | Sinal maior que a venda | A sobra continua em aberto para o cliente; não há limite (inferido na conciliação parcial) | `account_move.py:7003-7012`; `account_payment_register.py` `payment_difference_handling` (padrão `open`) | S6: aplica até o saldo; o resto fica no crédito |
| O3 | O crédito se aplica sozinho à venda nova? | Não. Só quando o operador escolhe. Não há opção de aplicação automática | `account_payment.xml:37` (botão); busca negativa em `res_config_settings.py` | §2.6: a tela sugere a linha, o operador confirma. O PRE-ADR §5 dizia "a ponte aplica"; fica a regra do Odoo, coerente com o "nada automático" do F-VR-9 |
| O4 | Pagamento registrado errado | Desfaz-se só aquele pagamento; a fatura recalcula o saldo. No PDV, pedido pago não se edita: devolve-se | `account_move.py:7014-7021`; `pos_payment.py` `_check_amount` | §2.7: cancela a linha, com estorno. Depois de devolvida a venda, só reembolso |
| O5 | Cancelar venda com pagamento ou crédito aplicado | Na contabilidade, cancelar solta os pagamentos, que voltam a ficar em aberto. No PDV, pedido pago não cancela | `account_move.py:7190-7202`; `pos_order.py` `cancel_order_from_pos` | **Vale o nosso:** venda com pagamento não cancela (R9 e venda a prazo). O caminho é cancelar a linha (o crédito volta) e depois a venda, ou devolver |

**Leituras do nó que este BRIEF fecha:** (1) a passagem `1.1.2.01` → `2.1.1.02` é daqui: confirmado (§2.6); (2)
divisão: O1; (3) só o sinal pode ser retido: mantido como leitura da sessão, e nada é retido neste BRIEF; (4) o
lançamento da devolução não muda: confirmado (§2.8).

## 9. Pendente de validação externa

| # | Ponto | Pergunta exata | Trava o quê |
|---|---|---|---|
| P-VR-4 | Sinal retido: conta e imposto | Contador: "Sinal retido por falta do cliente, com cláusula assinada: é receita de serviço ou outra receita? Entra no DAS? Tem ISS, IBS e CBS?" | A rota de reter (fora do checklist) |
| P-VR-5 (b) | Crédito sem serviço definido | Contador: "Valor pago a maior, ou valor de venda devolvida que o cliente deixou como crédito, sem serviço escolhido: gera antecipação de IBS e CBS em 2027?" | Nada aqui; o cálculo é do `IBS-CBS-2027` |
| P-VR-8 | Conta `2.1.1.02` | Contador: "A conta 'Créditos de Clientes' (passivo circulante, dinheiro do cliente a usar ou devolver): qual conta do plano referencial?" | Nada; o PM-0.2 sai com o mapa provisório e a troca é dado |
| P-PM-1 | `tPag` do crédito do cliente e do sinal | Contador: "Venda paga com crédito que o cliente já tinha na loja (sinal ou devolução): o `detPag` leva `tPag` 05, 99 com descrição, ou outro código?" | A NF-e e a NFC-e de venda paga com crédito (recusa nomeada até a resposta). NFS-e não é afetada |

## 10. Insumos ausentes

- **I-1** Não li o BRIEF `BE-INCR-BOTADMIN-SYNC`: não sei o nome da tabela local de agendamento. Por isso
  `advanceForRef` de `APPOINTMENT` é gravado sem validação. Grau do F-VR-10 nesse ponto: inferido.
- **I-2** Não li como uma conta nova do plano chega às unidades já instaladas (`ensureChartOfAccounts` aparece em
  `PostingService.ts`; não abri). O implementador confirma no PM-0.2, antes da migração.
- **I-3** Não li onde a exclusão de cliente com saldo de pacote é barrada. O PM-2.7 começa por achar esse ponto; se
  não existir, vira lacuna e a guarda entra no serviço que apaga cliente, nunca no motor.
- **I-4** Não li se há leitura pública dos papéis do binding ativo (opção (c) do F-PM-1).
- **I-5** Não li a tela de clientes. A tela do crédito abre a partir da venda e da lista de vendas.
- **I-6** Não li o `ReferentialMappingService` nem os kits para a conta nova; o PM-0.2 confere colisão.
- **I-7** ERPNext não consultado (não foi preciso). Pontos `inferido` da consulta ao Odoo: O2.

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

- Trava de soma em linha Prisma própria (`SaleSettlement`), porque a venda é DynamicTable.
- Lote com `idempotencyKey` gerada pela tela; `receivedAt` único por lote.
- Cliente do crédito por `customerRef` (linha de `customers`), como o saldo de pacote; o PRE-ADR esboçava
  `counterpartyId`.
- Saldo de pacote fica no caminho antigo e não se mistura. Venda com item de pacote paga inteira num lote.
- Reembolso de crédito só em dinheiro e Pix.
- Venda com pagamento não cancela; cancela-se a linha antes.
- O espelho grava `Mixed`; a verdade é a trava e as linhas.
- Recebimento do caixa do Simples não muda de chave (§2.11).
- Nenhuma rota abre ao funcionário.
- Pagamento aceito mesmo sem o lançamento de abertura: fica `PENDING`.

## 12. Achados fora de escopo (na caixa)

- `L-20261222-164536-8248` — os BRIEFs do E1 dizem que o crédito em `2.1.1.02` é do `ESTORNO-PAGAMENTO`; os dois nós
  dizem que é daqui.
- `L-20261222-164537-9cf3` — antecipação de IBS/CBS do sinal em 2027 não tem item no `IBS-CBS-2027`.
- `L-20261222-164537-9ec4` — saldo de pacote junto com outro meio, e pagamento parcial de venda com pacote.
- `L-20261222-164537-a511` — crédito do cliente não vale entre unidades do mesmo dono.

## 13. Dependências de merge

- `BE-INCR-VENDA-PARCELADA` PR-0 (#1743, VP-0.3) · antes do PR-0 · sem `Partial` o espelho grava opção inexistente.
- VP PR-1 (VP-1.4, VP-1.5) · antes do PR-1 · sem o predicado, venda a prazo aceitaria pagamento por linha e
  creditaria `1.1.2.01` já zerada.
- VP PR-2 (VP-2.1, VP-2.7) · antes do PR-3 e do PR-4 · mesmos arquivos; o amarre precisa do estorno na soma.
- VP PR-3 (VP-3.1) · antes do PR-5 · mesmo `nfeMontagem`.
- VP PR-4 · antes do PR-6 · mesma tela.
- E1, #1737 e `dev/brief-devolucao-pacote` · antes ou depois do PR-3, nunca junto · mesmo `SaleReversalBridge` e
  `SaleReturnGuard`. **A conta `2.1.1.02` nasce no PR-0 daqui**; o E1 para em `1.1.2.01` e não a cria.
- `GORJETA-TAXA-SERVICO`, `CONC-ADQUIRENTE`, `TESOURARIA`, [[ESTORNO-PAGAMENTO]] · depois do PR-3 · leem
  `SalePayment` e a trava.

## 14. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/salePaymentLines.ts`, `server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts`, `server/src/features/sectorKits/domain/kits/**`, `server/src/features/dynamicTables/domain/presets/fields/select/SelectPresets.ts`, `server/src/features/sales/dtos/**` |
| PR-1 | `server/src/features/sales/**`, `server/src/features/accounting/services/PostingService.ts` (só a guarda), `server/src/features/accounting/services/bridges/SaleSettlementBridge.ts`, `server/src/features/accounting/public/**`, `server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/controllers/salesController.ts`, `server/src/routes/sales.ts`, `server/src/routes/docs/sales.paths.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts` |
| PR-2 | `server/src/features/customerCredits/**`, `server/src/controllers/customerCreditsController.ts`, `server/src/routes/customerCredits.ts`, `server/src/routes/index.ts`, `server/src/routes/docs/customer-credits.paths.ts`, `server/src/middleware/tenantMemberGate.ts`, `server/src/features/sales/services/SalePaymentService.ts` |
| PR-3 | `server/src/features/sales/services/**`, `server/src/features/accounting/services/bridges/SaleReversalBridge.ts`, `server/src/features/accounting/services/bridges/SaleReturnGuard.ts`, `server/src/features/accounting/public/**` |
| PR-4 | `server/src/features/accounting/services/TieOutDiagnosticService.ts`, `server/src/features/accounting/services/IbsCbsAssessmentService.ts`, `server/src/features/accounting/repositories/IbsCbsPacoteRepository.ts`, `server/src/features/accounting/services/SimplesApuracaoService.ts`, `server/src/lib/installmentPlan.ts`, `server/src/features/accounting/services/ReceivableService.ts`, `server/src/features/accounting/models/**` |
| PR-5 | `server/src/features/accounting/models/nfeMontagem.ts`, `server/src/features/accounting/services/FiscalDocumentEmissionService.ts` |
| PR-6 | `my-app/features/dashboard/category-views/finance/components/sales/**`, `my-app/features/dashboard/category-views/finance/hooks/sales/**`, `my-app/lib/services/sales.service.ts`, `my-app/public/locales/**/finance_view.json` |
| PR-7 | `my-app/features/dashboard/category-views/finance/components/customerCredits/**`, `my-app/lib/services/customerCredits.service.ts`, `my-app/public/locales/**/finance_view.json` |

Registros (PAR-001): `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
`server/src/routes/docs/sales.paths.ts`, `server/src/middleware/tenantMemberGate.ts`. Caminhos de arquivo novo e o de
`SimplesApuracaoService.ts` e das traduções são os do BRIEF da venda a prazo ou previsão: grau **A**.

## 15. Frase de `executa`

> executa o BE-INCR-PAGAMENTO-MISTO, PR-0 a PR-7, na ordem do BRIEF, com o F-PM-1 na opção (a)

## 16. OPS-001

1. **Objetivo sob a letra:** receber de vários jeitos sem que o razão conte dinheiro duas vezes. O centro é a trava
   da §2.2 e a guarda do PM-1.5, não o model.
2. **Graus:** cada linha da §1 e da §2.11 tem grau. Sem grau V: os itens da §10.
3. **Caso adversarial tentado:** Q4. Segui o espelho `Paid` até o filtro do reprocessamento
   (`accountingSyncReconcile.job.ts:2038`) e a ponte (`SaleSettlementBridge.ts:54`): os dois lançariam o total.
4. **Checagem que teria falhado:** `grep -rn "2\.1\.1\.0[23]" server/src server/prisma` (teria achado colisão;
   voltou vazio) e a leitura do `PackageBalanceMovement` (achou a chave de um débito por venda, que tirou o pacote
   do lote).
5. **Duas primeiras linhas:** dizem o fork pendente e o risco da liquidação em dobro.
