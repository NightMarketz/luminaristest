# BE-INCR-E1-DEVOLUCAO-PACOTE — devolução e cancelamento de venda de pacote (BRIEF)

> **Verdade:** os forks F-E1D-1 a 13 estão respondidos (28/11 e 22/12/2026; o F-E1D-13 pelo Odoo). O BRIEF cobre
> **só pacote**, está cortado em 7 PRs e **ainda não tem `executa`**: nenhum código pode começar.
> **Risco:** um ponto foi decidido pela sessão, por delegação do dono (§3, ⚠); ele pode trocar no `executa`. Nenhuma
> simulação foi executada: são contas no papel sobre o código lido. Duas perguntas ao contador seguem abertas (§9).

Este arquivo substitui o questionário de 22/10 (no histórico: `git log -p`). A seção **B8** foi mantida porque o
código a cita.

## Resumo para o dono

O pacote é um **saldo em reais** que o cliente gasta em serviços. Hoje, devolver a venda de um pacote lança uma
"devolução de receita" que nunca existiu e deixa o saldo com o cliente; se o pacote já foi usado em parte, não há
saída. Depois deste BRIEF:

- pacote sem uso é desfeito por inteiro;
- pacote **pago** e usado em parte devolve só o que sobrou, contando primeiro a compra mais antiga;
- pacote **não pago** e usado em parte é cancelado na hora: o cliente fica devendo só o que usou (a soma do que foi
  baixado do saldo), como conta a receber, sem multa;
- pacote sem saldo (todo usado) é recusado com aviso;
- pacote **vencido** com saldo: o operador decide caso a caso, com motivo escrito. Se devolver, a receita lançada no
  vencimento é desfeita. Para quem não pede, a validade continua valendo;
- serviço pago com saldo e devolvido: o valor volta ao pacote. Se o pacote já tinha vencido, esse valor volta com
  prazo novo.

O dinheiro não sai do caixa aqui. O que o salão deve ao cliente fica como crédito em `1.1.2.01`. Devolver esse
dinheiro é do nó `ESTORNO-PAGAMENTO`; deixar como crédito para outra venda é do nó `PAGAMENTO-MISTO`.

## Contexto

Nó: `docs/plano/nos/E1-DEVOLUCAO.md` (nasce no PR #1737). Origem: linha E-1 do Nível 5 de
[`GAP-MAP.md`](../operating-manual/GAP-MAP.md). O PR #849 (`8daf6632`) corrigiu só o cancelamento de pacote sem uso.

| Campo | Conteúdo |
|---|---|
| Autorização (planejar) | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)". Cobre este documento e a nota de decisão. **Não é `executa`** |
| Ratificações | [`D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE`](../plano/decisoes/D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE.md); `docs/plano/decisoes/D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO.md` (F-E1D-2 a 10; nasce no PR #1737); [`D-2026-12-22-F-E1D-11-PACOTE-NAO-PAGO`](../plano/decisoes/D-2026-12-22-F-E1D-11-PACOTE-NAO-PAGO.md) |
| **Depende de** | (1) **BRIEF do produto**, `docs/accounting/BE-INCR-E1-DEVOLUCAO-PRODUTO-brief.md` (PR #1737, ainda aberto): o PR-1 dele (estoque, custo, dependências novas do reprocessamento e a varredura de produto) entra **antes** do PR-B daqui, porque os dois editam a mesma ponte e o mesmo job. (2) **`VENDA-PARCELADA`**, `docs/accounting/BE-INCR-VENDA-PARCELADA-brief.md` (PR #1743, ainda aberto): o contrato do título de origem venda. Só o PR-F daqui depende dele |
| Insumos | #1680 e #1692 (devolução de venda paga); dossiês [`e1-devolucao-pacote`](../../pesquisas-legais/e1-devolucao-pacote/relatorio.md) e [`cancelamento-pacote-consumidor`](../../pesquisas-legais/cancelamento-pacote-consumidor/relatorio.md); `BE-INCR-PACOTE-VALIDADE-brief.md`; `BE-INCR-IBS-CBS-2027-brief.md` itens 17–18; o código do §2 |

## 1. Forks decididos

| ID | Pergunta | Resposta do dono | Data e citação |
|---|---|---|---|
| F-E1D-1 | Devolução de pacote sem uso | **(a)** tratar como cancelamento: sem 3.2, tira o saldo e estorna o `sale.package.sold` | 28/11: "(a) Tratar como cancelamento (Recomendado)" |
| F-E1D-3 | Pacote usado em parte | **(a)** devolve só o resíduo, com lançamento novo `sale.package.refund` | 22/12: "Pacote usado em parte: devolve só o que não foi usado" |
| F-E1D-4 | Pacote todo usado | **(a)** recusa com 400 antes de mudar o status | 22/12: "Pacote todo usado: recusa com aviso." |
| F-E1D-5 | De qual compra é o saldo | **(a)** a compra mais antiga é consumida primeiro (FIFO) | 22/12: "consumindo primeiro a compra mais antiga" |
| F-E1D-6 | Contrapartida do resíduo | **(a)** C `1.1.2.01` | 22/12: "Aceitar as 8 (Recomendado)" |
| F-E1D-7 | Serviço já prestado e devolvido | **(a)** segue como hoje (3.2); o ISS vai ao contador | 22/12: "Serviço já prestado: segue como hoje, com pergunta ao contador sobre o ISS." |
| F-E1D-8 | O reprocessamento refaz a devolução | **(a)** sim | 22/12: "O reprocessamento conserta o que ficou pela metade." |
| F-E1D-10 | Serviço pago com saldo e devolvido | **(a)** o saldo volta ao pacote | 22/12: "Volta ao pacote (Recomendado)" — "O cliente recupera a sessão e usa depois. Não há dinheiro a devolver, porque ele já pagou na compra do pacote." |
| F-E1D-11 | Pacote não pago e usado em parte | cobra só o usado; o usado é a soma do que foi baixado do saldo; vira conta a receber; sem multa; o cancelamento não espera o pagamento | 22/12: "Aqui depende da lei do consumidor" (pesquisa no dossiê) e, depois dela: "O que foi baixado do saldo (Recomendado)" — "Soma o valor real de cada uso, já gravado. Usou 3 vezes a R$ 100, deve R$ 300. O cliente viu esse preço ao usar, então é o mais fácil de defender. Sem multa." |

| F-E1D-12 | Pacote com saldo **vencido**: o cliente pede de volta | **(c)** o operador decide caso a caso, com motivo registrado; se devolver, desfaz a receita do vencimento | 22/12 (7º questionário): "O operador decide (Recomendado)" — "Caso a caso, com motivo registrado. Se devolver, o sistema desfaz a receita dos R$ 700. A validade continua valendo para quem não pede." |
| F-E1D-13 | Validade do valor que volta quando um uso é devolvido | **(b)** se o saldo já venceu, o valor volta com prazo novo; se não venceu, a validade não muda | **RESPONDIDO — D-2026-12-03-ODOO** (não foi ao dono). Detalhe no §8 |

F-E1D-2 e F-E1D-9 (produto) são do BRIEF do produto. Pacote por sessões contadas não existe hoje e não entra aqui: é
a lacuna `L-20261222-145541-6cf6`, onda 2.

**Base legal.** Cancelamento × devolução: Dec. 12.955/2026 art. 57 § 1º e LC 214/2025 art. 10 §§ 4º e 5º (dossiê
`e1-devolucao-pacote`, [D04] e [D05]). Cobrar só o usado e não prender o cancelamento ao pagamento: CC arts. 603 e
884; CDC arts. 39, V, e 51, IV (dossiê `cancelamento-pacote-consumidor`, [D01] e [D02]; a parte do CDC é grau
**inferido**: o Código não cita pacote de serviço).

## 2. Fatos, conferidos na `main` em 22/12/2026 (`d0d83da9c`)

Raiz dos caminhos: `server/src/`. Grau: **V** = lido no arquivo; **I** = inferido, não executado.

| # | Fato | Onde | Grau |
|---|---|---|---|
| F1 | O pacote é crédito em reais: a venda soma o total ao saldo; cada uso baixa o valor da venda do serviço | `features/accounting/services/bridges/SalePackageSoldBridge.ts:69-105`; `features/packages/services/PackageBalanceService.ts:128-170` | V |
| F2 | O crédito nasce na finalização, sem olhar o pagamento; o uso só confere o saldo | `SalePackageSoldBridge.ts:47`; `features/sales/services/RegisterPaymentService.ts:107` | V |
| F3 | Venda só de pacote não lança receita: D `1.1.2.01` / C `2.1.1.01` | `bridges/SaleSalesAccountingBridge.ts:66`; `features/accounting/domain/mappers/SalePackageSoldMapper.ts:20-24` | V |
| F4 | Uso: receita D `1.1.2.01` / C `3.1`; liquidação com `Package Balance` D `2.1.1.01` / C `1.1.2.01`; o movimento `debit` sai depois do commit | `domain/mappers/SaleSettledMapper.ts:32,43`; `RegisterPaymentService.ts:144,192` | V |
| F5 | `Returned` lança D 3.2 / C `1.1.2.01` pelo total, inclusive em venda só de pacote (pula o gate de receita) | `bridges/SaleReversalBridge.ts:133-168` | V |
| F6 | `Cancelled` tira o crédito e estorna o `sale.package.sold` só se o saldo cobre o crédito inteiro; senão `'consumed'` e pendência `PACKAGE_ORIGIN_REVERSED` | `SaleReversalBridge.ts:119-129`; `PackageBalanceService.ts:235-272`; `jobs/accountingSyncReconcile.job.ts:670-680` | V |
| F7 | Um saldo por cliente × pacote, com uma validade só (a mais longa); movimentos por `saleId`; `kind` é texto livre com chave única `(userId, unitId, saleId, kind)` | `PackageBalanceService.ts:104-107`; `server/prisma/schema.prisma:1218-1233` | V |
| F8 | Venda paga pode ser devolvida; a liquidação não é estornada e o valor fica credor em `1.1.2.01`. Cancelar venda paga é recusado. Essa decisão (17/12) **excluiu o pacote** | `features/dynamicTables/rules/plugins/SalesPlugin.ts:119-120,130`; `SaleReversalBridge.ts:168-174`; `bridges/SaleReturnGuard.ts:5-8` | V |
| F9 | A guarda barra, na devolução de venda paga: consumo pago com saldo; e qualquer venda com item de pacote | `SaleReturnGuard.ts:28-33` | V |
| F10 | Só venda `Finalized` recebe pagamento, e o pagamento é do total | `RegisterPaymentService.ts:62-67` | V |
| F11 | O vencimento tem 4 guardas antes de tocar o saldo: consumo com débito pendente, origem estornada, sem mapper, período aberto | `accountingSyncReconcile.job.ts:1652-1662,1762-1790` | V |
| F12 | `sale.package.expired` existe só por binding (arquétipo e fixtures); binding ativo antigo só ganha evento novo quando a unidade recompila | `features/accountingBinding/domain/archetypes/PerformanceLiabilityReleaseArchetype.ts:17`; `fixtures/saleBinding.ts:70,180-184` | V |
| F13 | O FIFO do IBS/CBS trata todo movimento que não é `credit` como consumo da compra mais antiga; o tipo só prevê `credit`, `debit`, `expiry` | `features/accounting/models/ibsCbsAntecipacao.ts:36,160-181` | V |
| F14 | O reprocessamento só lista venda alterada desde a última marca; pendência gravada só é refeita pelo "reprocessar pendências" | `accountingSyncReconcile.job.ts:1976-1989`; `features/accounting/services/ReconcilePendingService.ts:63-79` | V |
| F15 | Venda só de pacote não é recebimento-base do Simples pelo caixa; o consumo é | `bridges/ReceitaFiscalRecebimentoBridge.ts:36-37,62` | V |
| F16 | A família `/api/sales` é "só dono" no portão de funcionário | `middleware/tenantMemberGate.ts:94` | V |
| F17 | Liquidação em cartão debita `1.1.2.02`; em dinheiro, `1.1.1.02`; conta de controle dos títulos: `1.1.2.03` | `features/accounting/fixtures/ChartOfAccountsFixture.ts:249,272-278` | V |
| F18 | Venda mista com item de pacote lança o total como receita, sem passivo e sem saldo (lacuna `L-20261222-123806-27e0`) | `SalePackageSoldBridge.ts:57` | I |
| F20 | O vencimento grava o movimento `expiry` (chave `expiry:<balanceId>:<dia>`, com sufixo `:2`, `:3` se o mesmo saldo vencer de novo) e depois lança `sale.package.expired` D `2.1.1.01` / C `3.4`, com `sourceId` = a chave do movimento, datado no dia seguinte ao vencimento | `PackageBalanceService.ts:174-227`; `features/accounting/ports/AccountingSyncPort.ts:276-290`; `features/accounting/fixtures/ChartOfAccountsFixture.ts:98` | V |
| F21 | Com o perfil da unidade em `CONSUMO`, o vencimento também emite uma NFS-e do valor vencido | `accountingSyncReconcile.job.ts:1558-1559,1603` | V |
| F22 | A validade nova de um saldo vazio é a da compra; saldo com resto fica com a mais longa. O cálculo do último dia válido já existe | `PackageBalanceService.ts:85,104-107,383` | V |
| F19 | Tela: o modal de devolução tem um texto só | `my-app/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx:228-290` | V |

## 3. O que cada caso faz

R = resíduo da venda (o que não foi usado). U = usado = crédito − R (a soma do que foi baixado do saldo e cabe a essa
compra pelo FIFO). "Paga" = `paymentStatus === 'Paid'`. Não existe pagamento em parte: a venda parcelada recusa item
de pacote (BRIEF da `VENDA-PARCELADA`, código `INSTALLMENT_SALE_PACKAGE_UNSUPPORTED`).

| Venda de pacote | `Cancelled` | `Returned` |
|---|---|---|
| Sem uso | como o #849: tira o saldo, estorna o `sale.package.sold` | **igual, sem 3.2** |
| **Paga**, usada em parte | não existe: venda paga não cancela (F8) | **movimento `reversal` = R; `sale.package.refund` D `2.1.1.01` / C `1.1.2.01` = R**; `sale.package.sold` e `sale.settled` ficam; sem 3.2 |
| **Não paga**, usada em parte | **movimento `reversal` = R; `sale.package.refund` = R; título a receber de U** (abertura D `1.1.2.03` / C `1.1.2.01` = U) | igual, sem 3.2 |
| Sem saldo (todo usado) | **400 `PACKAGE_FULLY_CONSUMED`** | **400 `PACKAGE_FULLY_CONSUMED`** |
| Saldo vencido | sem o pedido do operador: **400 `PACKAGE_EXPIRED_BALANCE`**. Com o pedido e o motivo (PR-G): **desfaz o vencimento** (o saldo e o passivo voltam, a receita `3.4` sai) e segue a linha de cima que couber | o mesmo |

A linha "não paga, usada em parte" só existe depois do PR-F. Antes dele, o caso responde 400
`PACKAGE_PARTIAL_UNPAID_PENDING`, com o texto: "O cliente deve só o que usou (R$ {U}). O cancelamento de pacote não
pago e usado em parte chega em breve." O texto **não** manda receber o total primeiro.

| Venda de serviço paga com saldo (consumo) | `Returned` |
|---|---|
| A compra do pacote está viva | **3.2 como hoje; estorno do `sale.settled` do consumo; movimento `debit_reversal`: o valor volta ao saldo** |
| Não há mais compra viva daquele pacote (cancelada ou devolvida) | 400 `SALE_RETURN_PACKAGE_ORIGIN_REVERSED` (lacuna `L-20261222-150611-f6e2`) |

**Leitura adotada pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim") — pacote pago e devolvido: a liquidação não é estornada.** A nota de
28/11 diz "e o `sale.settled`, se houver". A decisão de 17/12 (crédito em `1.1.2.01`) excluiu o pacote (F8). Em 22/12,
no F-VR-9: "Enquanto o reembolso não sai, o valor fica em 1.1.2.01, como hoje." A sessão lê essa frase como valendo
também para o pacote pago: estornar a liquidação diria que o dinheiro saiu do caixa, e ele não saiu. A frase de
`executa` (§14) traz a confirmação.

### Simulação com números (pacote de R$ 1.000,00 de saldo; cada uso de R$ 100,00)

Saldos depois da operação. Negativo = credor.

| # | Caso | Saldo do cliente | `2.1.1.01` | `1.1.2.01` | `1.1.2.03` | Meio | `3.1` | 3.2 |
|---|---|---|---|---|---|---|---|---|
| S1 | Pago em dinheiro, sem uso, devolvido | 0 | 0 | −1.000 | — | `1.1.1.02` +1.000 | 0 | 0 |
| S2 | Pago no cartão, sem uso, devolvido | 0 | 0 | −1.000 | — | `1.1.2.02` +1.000 | 0 | 0 |
| S3 | Pago em dinheiro, 3 usos (U = 300), devolvido | 0 | 1.000 − 300 − 700 = 0 | +1.000 − 1.000 + 300 − 300 − 700 = −700 | — | `1.1.1.02` +1.000 | 300 | 0 |
| S4 | Não pago, sem uso, cancelado ou devolvido | 0 | 0 | 0 | — | — | 0 | 0 |
| S5 | Não pago, 3 usos, cancelado (PR-F) | 0 | 0 | +1.000 + 300 − 300 − 700 − 300 = 0 | +300 (título) | — | 300 | 0 |
| S6 | Compras A (antiga) e B (nova) pagas, 3 usos (saldo 1.700); devolve **A** | 1.000 | −1.000 | −700 | — | +2.000 | 300 | 0 |
| S7 | O mesmo; devolve **B** | 700 | −700 | −1.000 | — | +2.000 | 300 | 0 |
| S8 | Pacote pago, 1 uso de 100 **devolvido** (F-E1D-10) | 900 → 1.000 | −900 → −1.000 | 0 → 0 | — | — | 100 | 100 |

S6: R(A) = min(1.000, max(0, 1.700 − 1.000)) = 700. S7: R(B) = min(1.000, 1.700) = 1.000. S8: o 3.2 credita
`1.1.2.01` em 100 e o estorno da liquidação o debita em 100; receita líquida do uso = 0.

| # | Situação | O que acontece |
|---|---|---|
| S15 | Pacote pago de 1.000, 3 usos, **vencido** (o job baixou 700 do saldo e lançou D `2.1.1.01` / C `3.4` = 700). O operador devolve com "devolver saldo vencido" e motivo | Movimento `expiry_reversal` de 700: saldo 0 → 700. Estorno do `sale.package.expired`: `3.4` 700 → 0; `2.1.1.01` 0 → −700. Depois, a regra do pago usado em parte (S3): `reversal` 700, `sale.package.refund` 700. Final: saldo 0; `2.1.1.01` 0; `3.4` 0; `1.1.2.01` −700; `3.1` 300 |
| S16 | O mesmo, com duas compras vencidas juntas (A e B, 1.700 vencidos) e o operador devolve só A | O vencimento é desfeito **inteiro** (1.700 voltam ao saldo e ao passivo). A leva R(A) = 700. Os 1.000 de B continuam com a validade antiga, já passada, e **vencem de novo** na passada seguinte do job, com chave nova (`…:2`, F20): `3.4` termina em 1.000 |
| S17 | O vencimento foi lançado em mês que já fechou | O estorno é lançamento novo, datado **hoje** (regra do estorno em período aberto: `ADR-INCR-AP-accounts-payable.md:134-136`, trilho T5), com o dia do vencimento e o motivo no histórico. O mês fechado não é tocado |
| S9 | Arrependimento em 7 dias, venda fora do salão (CDC art. 49): não cobrar o usado | Com o que este BRIEF entrega: o operador devolve cada uso (S8, o valor volta ao saldo) e depois devolve o pacote, já sem uso (S1 ou S4). Nada é cobrado. A ordem importa: uso primeiro, pacote depois |
| S10 | Serviço com defeito (CDC art. 20), pacote ainda vivo | O mesmo caminho: devolve o uso; o valor volta ao saldo e U diminui |
| S11 | Duas devoluções da mesma venda ao mesmo tempo | 1 movimento `reversal` (chave única), 1 lançamento por `sourceId`, 1 título (chave única do título). A 2ª lê R do movimento gravado |
| S12 | Queda depois do movimento `reversal` e antes do lançamento | O reprocessamento acha o movimento, lê R e segue: estorna o `sale.package.sold` (R = crédito) ou lança o `sale.package.refund` (R < crédito); depois abre o título, se couber |
| S13 | Um uso grava `Paid`, sem `debit`, entre a conferência e a transação | A guarda repetida **dentro** da transação barra: nada muda; pendência `PACKAGE_CONSUMPTION_PENDING` |
| S14 | O mês de hoje não está `OPEN` | A guarda de período roda antes de tocar o saldo: nada muda; pendência `ACCOUNTING_PERIOD_NOT_OPEN` |

A intenção fica gravada antes dos efeitos: é o status `Cancelled`/`Returned` da venda. Os passos que podem recusar
(itens C1, C2, E3, E4 e G2) vêm antes da mudança de status. Quem retoma: a passada seguinte, se a venda ainda está na janela; o
"reprocessar pendências", para pendência gravada; a varredura única, para as vendas antigas.

### O que a guarda `SaleReturnGuard` passa a fazer (devolução de venda paga)

| Caso | Hoje | Depois |
|---|---|---|
| Só pacote, sem uso ou usado em parte | 400 | **passa** (PR-C) |
| Só pacote, sem saldo | 400 | 400 `PACKAGE_FULLY_CONSUMED` (item C1) |
| Venda mista com item de pacote | 400 | **segue 400**: "Venda com pacote e outros itens não pode ser devolvida." (F18) |
| Consumo pago com saldo | 400 | **passa** (PR-E), salvo sem compra viva |

### Fronteira com o F-VR-9

Este BRIEF **para em `1.1.2.01`** (crédito do cliente) e em `1.1.2.03` (título do que ele deve). O reembolso em dinheiro
é do nó `ESTORNO-PAGAMENTO`. O crédito em `2.1.1.02` e a escolha entre os dois são do nó `PAGAMENTO-MISTO`. Cobrança, baixa e régua do título são do contas a
receber.

## 4. Checklist (um commit por item, com o id no título)

**PR-A — contrato: o evento `sale.package.refund`** (nada o chama ainda)
- **A1.** `AccountingSyncPort`: `'sale.package.refund'` em `SaleSourceType` e `buildSalePackageRefundEvent` (§5).
- **A2.** Arquétipo `PerformanceLiabilityRefundArchetype` (D passivo-diferido / C controle-recebível = `refundCents`),
  no catálogo, no molde do `PerformanceLiabilityReleaseArchetype` (F12). Sem classe de mapper.
- **A3.** `saleBinding` e `clinicBinding`: a chave `'sale.package.refund': ['refundCents', 'dimension']` e a regra
  D `2.1.1.01` / C `1.1.2.01`. `TieOutDiagnosticService`: a chave entra no mapa (movimenta `1.1.2`).
- **A4.** Recompilação por unidade (F12): comentário na fixture e teste T-A2: binding ativo anterior → `hasMapper`
  falso; depois de `POST /api/accounting-binding/compile` → verdadeiro.
- **A5.** Teste unitário do arquétipo (T-A1): 70.000 centavos geram D `2.1.1.01` / C `1.1.2.01` 70.000; valor 0,
  negativo, não inteiro ou acima de `MAX_CENTS` é recusado com o código de cada guarda.

**PR-B — saldo, razão e reprocessamento (depois do PR-A e do PR-1 do BRIEF do produto)**
- **B1.** `PackageBalanceService.residualOfSale(scope, saleId, tx?)` pela regra FIFO do §5. Teste T-B1.
- **B2.** `reverseCreditFromSale` devolve o desfecho tipado do §5. Em `partial`, o movimento `reversal` leva
  `deltaCents` = R. Movimento já existente: o desfecho sai dele, sem recalcular. **Dentro da transação**
  (`runTransaction`, `tx` propagado; `server/CLAUDE.md` regra 5): a primeira escrita é um toque na linha do saldo,
  para segurar a trava; depois relê o saldo, **repete a guarda de consumo pendente** e calcula R. Consumo pendente →
  desfaz e devolve `PACKAGE_CONSUMPTION_PENDING`. Janela que sobra, declarada: um uso que passou no `assertSufficient`
  (F2) antes da transação e gravou `Paid` depois dela; o débito dele falha, e a passada de consumo grava a pendência
  `PACKAGE_CONSUMPTION_AFTER_REVERSAL`. Fechar essa janela pede debitar o saldo na mesma escrita do pagamento, que é
  do fluxo de consumo. Teste T-B2.
- **B3.** Guardas antes da primeira transação, nos dois ramos e no reprocessamento (molde F11). Qualquer uma que
  barre não toca saldo nem razão e deixa a pendência com o código próprio: (i) consumo com débito pendente →
  `PACKAGE_CONSUMPTION_PENDING`; (ii) `partial` em venda não paga, enquanto o PR-F não existe →
  `PACKAGE_ORIGIN_REVERSED`, como hoje; (iii) `partial` sem mapper → `NO_MAPPER_FOR_UNIT`; (iv) período de hoje
  fechado → `ACCOUNTING_PERIOD_NOT_OPEN`; (v) saldo com movimento `expiry` posterior ao crédito da venda e
  ainda não desfeito → `PACKAGE_EXPIRED_BALANCE` (o vencido só volta pelo pedido do operador, PR-G). Passou: tira o saldo e, em `partial`, lança o
  `sale.package.refund` com o R lido do movimento, sem estornar o `sale.package.sold`. Testes T-B3 e T-B4.
- **B4.** Ramo `Returned`, venda de pacote ("de pacote" = `isAllPackageSale` **ou** existe movimento `credit` da
  venda): não lança o 3.2; segue o B3; **não** estorna o `sale.settled` (⚠). Data do lançamento: o dia da devolução
  se o mês está `OPEN`; senão hoje (regra do estorno em período aberto: `ADR-INCR-AP-accounts-payable.md:134-136`,
  trilho T5). No subrazão fiscal, com linha `VENDA` e desfecho `reversed`, grava `CANCELAMENTO`; em `partial`, não
  grava linha (§9). Testes T-B5 e T-B6.
- **B5.** Guarda 9.2 (`findReversedOrigin`): origem `Returned` ou `Cancelled` não bloqueia o vencimento quando tem
  movimento `reversal` **ou** quando `residualOfSale` dela é 0. Teste T-B7.
- **B6.** `reconcileSaleCancellations` e `reconcileSaleReturns` aplicam B3 e B4. Venda de pacote `Returned` com o
  3.2 antigo `Posted`: estorna-o e segue. Venda **já** cancelada com pacote sem saldo: fecha a pendência
  `PACKAGE_ORIGIN_REVERSED` sem lançamento. Os ramos `sale.returned` e `sale.cancelled` do
  `retryOneReconcilePendingItem` recebem as mesmas dependências. Testes T-B8 e T-B9.
- **B7.** IBS/CBS (F13; LC 214 art. 10 § 5º). `MovimentoPacote.kind` ganha `'reversal'`; o repositório passa a
  trazê-lo. No FIFO, o `reversal` **abate da camada do próprio `saleId`**, não é fornecimento e não gera acerto nem
  `PAGAMENTO_INDEVIDO_ART38`: gera o aviso das regras do cancelamento, com o valor R. `cancelamentos` traz também o
  `sale.package.refund` do mês. Teste T-B10: compras A e B de 1.000 pagas, B devolvida inteira, depois uso de 700 →
  o acerto sai sobre 70.000 da camada A; devolução paga sem uso → nenhuma linha `PAGAMENTO_INDEVIDO_ART38`.
- **B8.** Varredura única das vendas antigas **de pacote**, no molde do item 5 do BRIEF do produto, com chave
  própria em `JobWatermark`: `accounting-sync-reconcile:e1-reparo-pacote`. A sentinela do reparo do produto não a
  impede. O cursor não avança com `pendingWriteFailed`. Teste T-B11, que começa com a sentinela do produto gravada e
  a marca do reprocessamento posterior à venda antiga, e confere a chave literal e a marca comum intacta.

**PR-C — borda do servidor: recusa, guarda e prévia (depois do PR-B)**
- **C1.** `SalesCancellationService.transition`, antes de mudar o status, para venda com crédito de pacote: confere
  o consumo pendente (400 `PACKAGE_CONSUMPTION_PENDING`); saldo vencido (400 `PACKAGE_EXPIRED_BALANCE`, "Este pacote venceu. A devolução do saldo vencido depende de decisão
  do responsável." — o PR-G troca o texto e abre o caminho); resíduo 0
  (400 `PACKAGE_FULLY_CONSUMED`, "Este pacote não tem saldo a devolver: foi todo usado."); `partial` sem mapper (400
  `NO_MAPPER_FOR_UNIT`); `partial` em venda não paga (400 `PACKAGE_PARTIAL_UNPAID_PENDING`, texto do §3, até o
  PR-F). Todos `ValidationError` com `errorCode`; nenhum responde 401. Teste T-C1.
- **C2.** `SaleReturnGuard`: deixa passar a venda paga só de pacote; mantém a recusa da venda mista com
  `errorCode` `SALE_RETURN_MIXED_PACKAGE`. Teste T-C2.
- **C3.** Rota `POST /api/sales/reversal-preview` (Route → Controller → `SalesCancellationService.preview`), só
  leitura, DTO do §5. Doc em `routes/docs/sales.paths.ts`; snapshot de shape; contagem do `openapi-paths.test.ts`.
  Fica na família `/api/sales`, "só dono" (F16): não abre nada para funcionário. Teste T-C3.
- **C4.** A resposta de `cancel` e `return` ganha `packageReversal` (§5). Teste T-C4.

**PR-D — tela (depois do PR-C)**
- **D1.** `sales.service.ts`: `previewReversal`; `cancelSale` e `returnSale` devolvem o `packageReversal`.
- **D2.** `SaleReasonModal`: ao abrir, chama a prévia e mostra o desfecho do §6. Estados: carregando, erro com
  "Tentar de novo", recusado (confirmar desabilitado, com o motivo). Textos em `pt` e `en`.
- **D3.** Aviso depois de confirmar, por desfecho (§6). Testes V1 a V5.

**PR-E — serviço pago com saldo e devolvido (F-E1D-10; depois do PR-C)**
- **E1.** `PackageBalanceService.returnConsumption(scope, saleId)`: acha o movimento `debit` da venda de consumo;
  grava o movimento `debit_reversal` com o mesmo valor (chave única por venda: idempotente) e soma ao saldo, na
  mesma transação. Sem `debit` gravado → `PACKAGE_CONSUMPTION_PENDING`. `kind` é texto: sem migração (F7).
- **E2.** Ramo `Returned` de venda paga com `Package Balance`: guarda de período; `returnConsumption` (commit 1);
  o 3.2 como hoje; estorno do `sale.settled` do consumo (D `1.1.2.01` / C `2.1.1.01`), datado como o 3.2. O
  subrazão fiscal e o recebimento do Simples seguem o que a devolução já faz hoje. Teste T-E1 (S8).
- **E3.** `SaleReturnGuard` deixa passar o consumo pago com saldo. Antes de mudar o status, recusa com 400
  `SALE_RETURN_PACKAGE_ORIGIN_REVERSED` quando nenhum crédito daquele cliente × pacote está vivo (todos com
  `reversal`): "O pacote deste serviço já foi cancelado. A devolução deste serviço ainda não está disponível."
  Teste T-E2.
- **E4.** Validade do valor que volta (F-E1D-13 (b)). Saldo ainda dentro da validade: ela não muda. Saldo já
  vencido **e zerado** pelo vencimento: o valor volta com prazo novo, o do pacote contado do dia da devolução, pelo
  mesmo cálculo da compra (F22: saldo vazio recebe a validade nova). Saldo com a validade passada e ainda com resto
  (o job de vencimento ainda não passou): 400 `PACKAGE_EXPIRY_IN_PROGRESS`, "O saldo deste pacote está vencendo.
  Tente de novo amanhã.", para o prazo novo não estender o resto. Teste T-E3.
- **E5.** `reconcileSaleReturns` refaz E2 (saldo → 3.2 → estorno da liquidação), idempotente. Teste T-E4.
- **E6.** IBS/CBS: o `debit_reversal` entra no FIFO **devolvendo o valor à camada de onde o uso saiu** e gera aviso
  das regras da devolução (Dec. 12.955 art. 57 § 1º I), sem débito nem crédito automático (§9). Teste T-E5.
- **E7.** Prévia e tela: o desfecho "o valor volta ao pacote" (§6). Teste V6.

**PR-G — pacote vencido: o operador decide (F-E1D-12; depois do PR-C)**
- **G1.** DTO de `cancel` e `return`: campo novo `refundExpired: boolean` (opcional, padrão falso). Com
  `refundExpired = true`, `reason` é **obrigatório** (1 a 500 caracteres, sem contar espaços nas pontas); sem ele,
  400 `PACKAGE_EXPIRED_REFUND_REASON_REQUIRED`, na validação do DTO, antes de qualquer leitura. Teste T-G1.
- **G2.** `SalesCancellationService.transition`: saldo vencido **sem** `refundExpired` → 400
  `PACKAGE_EXPIRED_BALANCE`, agora com o texto "Este pacote venceu. Para devolver o saldo vencido, marque 'Devolver
  saldo vencido' e escreva o motivo." Com `refundExpired`: confere, antes de mudar o status, que o período de hoje
  está `OPEN` (400 `ACCOUNTING_PERIOD_NOT_OPEN`) e que o lançamento do vencimento não está conciliado (400 com o
  código que o estorno já usa). O motivo é gravado no campo `reason` da venda, como hoje. Quem pode: quem já pode
  devolver venda (o dono da conta, com permissão de editar vendas; F16). Nenhuma permissão nova. Teste T-G2.
- **G3.** `PackageBalanceService.reverseExpiry(scope, movementKey)`: grava o movimento `expiry_reversal` (chave única
  pela chave do vencimento: idempotente) e soma o valor vencido ao saldo, na mesma transação. A validade do saldo
  **não** muda. Teste T-G3.
- **G4.** Ponte, antes do B3: para cada vencimento do saldo posterior ao crédito da venda e ainda não desfeito —
  `reverseExpiry` (commit 1) e `reverseEntry` do `sale.package.expired` daquela chave (commit 2), datado **hoje**,
  com o motivo do operador e o dia do vencimento no histórico (S17). Depois segue o B3: o resíduo já enxerga o valor
  de volta. O que sobrar no saldo e for de outra compra vence de novo na passada seguinte (S16); nada especial.
  Cabeçalho `atomicUntil` (Contrato §2.3). Testes T-G4 e T-G5.
- **G5.** `reconcileSaleReturns` e `reconcileSaleCancellations` refazem o G4 quando a venda tem `refundExpired`
  gravado (o campo vai no registro da venda junto do motivo) e o estorno ainda não saiu. Teste T-G6.
- **G6.** IBS/CBS: o `expiry_reversal` entra no FIFO **desfazendo** o vencimento daquela chave (o valor volta às
  camadas de onde saiu) e gera aviso; sem débito automático (§9). Teste T-G7.
- **G7.** NFS-e do vencido (F21): o sistema **não** cancela a nota. Se ela existe e está autorizada, a devolução
  grava a pendência `PACKAGE_EXPIRY_NFSE_LIVE` para o financeiro, e a prévia avisa (§6). O que fazer com a nota é
  pergunta ao contador (§9). Teste T-G8.
- **G8.** Prévia e tela (§6): o valor vencido, a caixa "Devolver saldo vencido", o motivo obrigatório e o aviso de
  que a receita será desfeita. Testes V8 e V9.

**PR-F — pacote não pago e usado em parte (F-E1D-11; depois do PR-C e do código da `VENDA-PARCELADA` na `main`)**
- **F1.** Sai a recusa `PACKAGE_PARTIAL_UNPAID_PENDING` (C1) e a guarda B3 (ii).
- **F2.** Depois do `sale.package.refund`, a ponte abre **um título a receber** de U, pelo contrato de título de
  origem venda da `VENDA-PARCELADA` ("Outra origem de título no futuro"): `originType = 'PACKAGE_USED'`,
  `originRef = saleId`, `installmentNumber = 1`, vencimento = dia do cancelamento, cliente = o da venda. A abertura
  é a do contrato: D `1.1.2.03` / C `1.1.2.01` = U. Sem multa e sem juros na abertura. Idempotente pela chave única
  do título. Teste T-F1 (S5).
- **F3.** U = crédito da venda − R, os dois lidos dos movimentos gravados (`credit` e `reversal`). Nunca recalculado
  a partir de preço de tabela. Teste T-F2.
- **F4.** `reconcileSaleCancellations` e `reconcileSaleReturns` refazem F2. As pendências `PACKAGE_ORIGIN_REVERSED`
  antigas de venda não paga e usada em parte passam a concluir. Teste T-F3.
- **F5.** Prévia e tela: o desfecho "o cliente fica devendo R$ {U}" (§6). Teste V7.

**Gates que o diff aciona:** `npx tsc --noEmit` em `server/` e `my-app/`; `npm run check:arch` (a orquestração chama
`PackageBalanceService` e o serviço de títulos pela factory, nunca dentro do motor: Contrato §2.1); nenhum
`eventType` de auditoria novo previsto (se nascer, entra na allowlist na mesma mudança); paridade i18n pt/en.

## 5. Contratos

```ts
// features/accounting/ports/AccountingSyncPort.ts  (PR-A)
buildSalePackageRefundEvent(input: {
  saleId: string; unitId: string;
  refundCents: number;   // inteiro > 0, lido do movimento 'reversal'
  occurredAt: string;    // date-only do escopo
  label: string;
}): AccountingEvent;      // sourceType 'sale.package.refund', sourceId = saleId; D 2.1.1.01 / C 1.1.2.01

// features/packages/services/PackageBalanceService.ts  (PR-B, PR-E)
export type PackageReversalOutcome =
  | { kind: 'no_credit' }
  | { kind: 'reversed'; reversedCents: number }                        // R == crédito
  | { kind: 'partial';  reversedCents: number; consumedCents: number } // 0 < R < crédito
  | { kind: 'consumed'; consumedCents: number };                       // R == 0, nada escrito
residualOfSale(scope, saleId, tx?): Promise<{ creditCents: number; residualCents: number } | null>;
reverseCreditFromSale(scope, saleId): Promise<PackageReversalOutcome>;
returnConsumption(scope, saleId): Promise<{ returnedCents: number } | null>;   // movimento 'debit_reversal'
reverseExpiry(scope, movementKey): Promise<{ restoredCents: number }>;         // movimento 'expiry_reversal' (PR-G)

// features/sales/dtos/SalesCancellationDto.ts  (PR-C; PR-E e PR-F acrescentam valores ao enum)
export const ReversalPreviewSchema = z.object({
  tableId: z.string().min(1), saleId: z.string().min(1), target: z.enum(['cancel', 'return']),
}).strict();
// PR-G: CancelSaleSchema / ReturnSaleSchema ganham
//   refundExpired: z.boolean().optional()
//   .superRefine: refundExpired === true exige reason com 1..500 caracteres úteis
export const PackageReversalSchema = z.object({
  kind: z.enum(['full', 'partial', 'partial_owed', 'consumption_returned']),
  refundCents: z.number().int().min(0),   // sai do saldo (full, partial, partial_owed) ou volta a ele (consumption_returned)
  consumedCents: z.number().int().min(0), // U
  owedCents: z.number().int().min(0),     // título aberto; > 0 só em 'partial_owed'
  expiredCents: z.number().int().min(0),  // PR-G: valor vencido que só volta com refundExpired; 0 se não há
  expiryNfseLive: z.boolean(),            // PR-G: há NFS-e do vencido autorizada
}).strict();
export const ReversalPreviewResultSchema = z.object({
  allowed: z.boolean(),
  refusal: z.object({ errorCode: z.string(), message: z.string() }).strict().nullable(),
  package: PackageReversalSchema.nullable(),   // null = venda sem pacote
  paid: z.boolean(),
}).strict();
// resposta de /cancel e /return: a linha da venda + packageReversal: PackageReversal | null
// (null = venda sem pacote, ou a ponte falhou e o reprocessamento vai refazer)
```

**Regra do resíduo (F-E1D-5, FIFO).** Lida na transação, junto do saldo:
`R(S) = min( crédito(S), max( 0, saldo − Σ créditos mais novos que S e sem movimento 'reversal' ) )`.
"Mais novo" = `createdAt` do movimento `credit` maior; empate pelo `id`.

| Borda | Resposta |
|---|---|
| Dado antigo | Venda já `Cancelled`/`Returned`: a varredura do B8 repara. Movimento `reversal` antigo tem sempre o crédito inteiro: lido como `reversed`. Venda `Returned` com o 3.2 errado: estornado no B6 |
| Repetição | 2ª chamada de `cancel`/`return`: 400, a venda não está mais `Finalized`. Ponte e reprocessamento repetidos: 1 movimento `reversal` ou `debit_reversal` por venda, 1 `expiry_reversal` por vencimento, 1 lançamento por `sourceId`, 1 título pela chave única |
| Concorrência | S11 e S13. A conferência do C1 é atalho; a que vale é a de dentro da transação (B2). A pendência `PACKAGE_ORIGIN_REVERSED` sobra em dois casos: R deu 0 numa corrida entre C1 e a ponte; e venda não paga usada em parte antes do PR-F. Em venda já cancelada com pacote sem saldo, ela é fechada (B6) |
| Uso errado | Corpo fora do schema: 400. `saleId` de outro tenant, inexistente ou de outra tabela: 404 |
| Quem pode | O dono da conta (família "só dono", F16) com permissão de editar vendas; sem ela, 403 e nada muda. A prévia pede a mesma permissão da escrita |
| Limite | `refundCents` e `owedCents` inteiros e ≤ `MAX_CENTS`; acima, `MAX_CENTS_EXCEEDED`. Varredura: 200 vendas por passada |
| Efeito ao lado | Saldo e movimentos → `PackageBalanceService`; lançamentos → `PostingService`/`AccountingSyncService`; título e abertura → o serviço de títulos da `VENDA-PARCELADA`; pendências e `JobWatermark` → o job |
| Formato gravado | Movimentos: `reversal` (`saleId` da venda de pacote, `deltaCents` = R), `debit_reversal` (`saleId` da venda de consumo) e `expiry_reversal` (`saleId` = a chave do vencimento desfeito). Venda: `refundExpired` e `reason`. Lançamento: `sale.package.refund`, `sourceId` = `saleId`. Título: `originType` `PACKAGE_USED`, `originRef` = `saleId`, `installmentNumber` 1 |

## 6. Tela: o que o operador vê

Arquivos: `SaleActionModals.tsx` (`SaleReasonModal`), `sales.service.ts`, `useSalesData.ts`,
`public/locales/{pt,en}/finance_view.json`. O texto de produto e de serviço é o do BRIEF do produto (item 6 dele).

| Desfecho | No modal, antes de confirmar | Aviso depois de confirmar |
|---|---|---|
| Pacote sem uso | "O pacote não foi usado. O saldo de R$ {R} sai da conta do cliente." Paga: "O valor pago fica como crédito do cliente até o reembolso." | "Pacote devolvido: R$ {R}." |
| Pago, usado em parte | "O cliente já usou R$ {U} deste pacote. Só R$ {R} serão devolvidos, como crédito do cliente até o reembolso." | "Pacote devolvido em parte: R$ {R} de R$ {total}." |
| Não pago, usado em parte (PR-F) | "O cliente já usou R$ {U} deste pacote. O saldo de R$ {R} sai da conta dele, e os R$ {U} usados viram uma conta a receber em nome dele, com vencimento hoje. Sem multa." | "Pacote cancelado. Conta a receber de R$ {U} aberta." |
| Serviço pago com saldo (PR-E) | "Este serviço foi pago com saldo de pacote. Os R$ {valor} voltam ao saldo do pacote do cliente." | "Devolução registrada. R$ {valor} voltaram ao pacote." |
| Vencido (PR-G) | "Este pacote venceu em {dia}. R$ {vencido} foram lançados como receita no vencimento." Caixa **"Devolver o saldo vencido"**; marcada, aparece: "A receita de R$ {vencido} lançada no vencimento será desfeita. Escreva o motivo." O motivo vira obrigatório e o confirmar só habilita com ele. Com nota do vencido: "Existe uma nota fiscal do valor vencido. Ela não é cancelada aqui; fica uma pendência para o financeiro." Sem marcar a caixa, o confirmar fica desabilitado | "Pacote devolvido: R$ {R}. A receita do vencimento foi desfeita." |
| Recusado | O texto do `errorCode`, no lugar da explicação; confirmar desabilitado | — |
| Ponte falhou (`packageReversal: null` em venda de pacote) | — | "Devolução registrada. O saldo do pacote será ajustado em seguida." |

O cancelamento usa os mesmos textos, trocando "devolvido" por "cancelado". Valores em reais formatados pelo
utilitário de moeda da tela, a partir dos centavos da prévia.

## Critérios de aceite (DoR)

1. **Dado** uma venda não paga de pacote de R$ 1.000,00 sem uso, **quando** o operador a devolve, **então** `2.1.1.01` = 0, 3.2 = 0, o saldo do cliente = 0 e a guarda 9.2 não bloqueia o vencimento (S4) — *Verificação:* `integration` (T-B5).
2. **Dado** um pacote de R$ 1.000,00 **pago** em dinheiro com 3 usos de R$ 100,00, **quando** o operador devolve a venda de origem, **então** existe um movimento `reversal` de 70.000, um `sale.package.refund` D `2.1.1.01` / C `1.1.2.01` de 70.000, `sale.package.sold` e `sale.settled` seguem `Posted`, `2.1.1.01` = 0, `1.1.2.01` fica credor em 70.000, `3.1` segue em 30.000 e o 3.2 em 0 (S3) — *Verificação:* `integration` (T-B6; chamando a ponte direto no PR-B; pela rota a partir do PR-C).
3. **Dado** uma venda de pacote paga em dinheiro e sem uso, **quando** o operador a devolve, **então** `2.1.1.01` = 0, o `sale.settled` segue `Posted`, o caixa segue em 100.000 e `1.1.2.01` fica credor em 100.000 (S1) — *Verificação:* `integration` (T-B6).
4. **Dado** duas compras pagas de R$ 1.000,00 do mesmo pacote e 3 usos de R$ 100,00, **quando** o operador devolve a mais antiga, **então** o `reversal` é de 70.000; **quando** devolve a mais nova no lugar dela, **então** é de 100.000 (S6, S7) — *Verificação:* `unit` (T-B1).
5. **Dado** um serviço de R$ 100,00 pago com saldo de um pacote vivo, **quando** o operador devolve esse serviço, **então** existe um movimento `debit_reversal` de 10.000, o saldo sobe 10.000, o `sale.settled` do serviço está estornado, o 3.2 é de 10.000 e `1.1.2.01` não muda (S8) — *Verificação:* `integration` (T-E1).
6. **Dado** um pacote de R$ 1.000,00 **não pago** com 3 usos de R$ 100,00 e o PR-F na `main`, **quando** o operador o cancela, **então** o `reversal` é de 70.000, o `sale.package.refund` é de 70.000, existe **um** título `PACKAGE_USED` de 30.000 com vencimento hoje, `1.1.2.03` = 30.000, `1.1.2.01` = 0, `2.1.1.01` = 0 e nenhuma multa foi lançada (S5) — *Verificação:* `integration` (T-F1).
7. **Dado** o mesmo pacote **antes** do PR-F, **quando** o operador o cancela ou devolve, **então** a resposta é 400 `PACKAGE_PARTIAL_UNPAID_PENDING`, o texto traz o valor usado e não manda receber o total, e nada muda — *Verificação:* `integration` (T-C1).
8. **Dado** um pacote sem saldo (todo usado), **quando** o operador cancela ou devolve a venda de origem, **então** a resposta é 400 `PACKAGE_FULLY_CONSUMED`, o status segue `Finalized` e nada é gravado — *Verificação:* `integration` (T-C1).
9. **Dado** uma venda paga mista com item de pacote, **quando** o operador a devolve, **então** a resposta é 400 `SALE_RETURN_MIXED_PACKAGE` e nada muda — *Verificação:* `integration` (T-C2).
10. **Dado** um uso do pacote já `Paid` e ainda sem o movimento `debit`, **quando** o operador devolve a venda de origem, **então** a resposta é 400 `PACKAGE_CONSUMPTION_PENDING`; e **dado** que esse uso grava `Paid` depois da conferência e antes da transação, **então** a guarda de dentro da transação barra e nenhum `reversal` nasce (S13) — *Verificação:* `integration` (T-B2, T-C1).
11. **Dado** uma devolução em que a ponte falhou depois do movimento `reversal` e antes do lançamento (falha externa), **quando** o reprocessamento roda duas vezes, **então** depois da 1ª vale o critério 2 e a 2ª não cria movimento, lançamento nem título (S12) — *Verificação:* `integration` (T-B8).
12. **Dado** uma unidade com binding ativo anterior ao evento `sale.package.refund`, **quando** o operador devolve um pacote pago e usado em parte, **então** a resposta é 400 `NO_MAPPER_FOR_UNIT` e nada muda; **quando** a unidade recompila e o operador repete, **então** vale o critério 2 — *Verificação:* `integration` (T-A2, T-C1).
13. **Dado** uma venda de pacote antiga, `Returned` com o 3.2 errado, a sentinela do reparo do produto já gravada e a marca do reprocessamento posterior à venda, **quando** o job roda, **então** a varredura do pacote estorna o 3.2, zera `2.1.1.01` e o saldo, grava a própria sentinela e deixa a marca comum intacta — *Verificação:* `integration` (T-B11).
14. **Dado** um pacote sem saldo cuja venda já está `Cancelled` e uma recompra do mesmo pacote com validade vencida, **quando** o job de vencimento roda, **então** a guarda 9.2 não bloqueia — *Verificação:* `integration` (T-B7).
15. **Dado** compras A e B de R$ 1.000,00 pagas, B devolvida inteira e depois um uso de R$ 700,00, **quando** a antecipação de IBS/CBS do mês é calculada, **então** o acerto sai sobre 70.000 da camada A e não existe linha `PAGAMENTO_INDEVIDO_ART38` — *Verificação:* `unit` (T-B10).
16. **Dado** um serviço pago com saldo cujo pacote já foi cancelado (nenhum crédito vivo), **quando** o operador devolve o serviço, **então** a resposta é 400 `SALE_RETURN_PACKAGE_ORIGIN_REVERSED` e nada muda — *Verificação:* `integration` (T-E2).
17. **Dado** um usuário sem permissão de editar vendas, **quando** chama `cancel`, `return` ou `reversal-preview`, **então** recebe 403 e nada muda; **dado** um `saleId` de outro tenant, **então** recebe 404 — *Verificação:* `integration` (T-C3).
18. **Dado** uma venda de pacote da unidade A e um saldo do mesmo cliente e pacote na unidade B, **quando** o operador devolve a venda da unidade A, **então** só o saldo e o razão da unidade A mudam — *Verificação:* `integration` (T-B5).
19. **Dado** uma venda só de serviço, sem pacote e paga em dinheiro, **quando** o operador a devolve, **então** o resultado é o de hoje e `packageReversal` é `null` — *Verificação:* `integration` (T-C4).

20. **Dado** um pacote pago de R$ 1.000,00 com 3 usos de R$ 100,00 e o saldo de R$ 700,00 já vencido (receita `3.4` = 70.000), **quando** o operador devolve a venda com `refundExpired` e um motivo, **então** existe um movimento `expiry_reversal` de 70.000, o `sale.package.expired` está estornado com o motivo no histórico, `3.4` = 0, `2.1.1.01` = 0, `1.1.2.01` fica credor em 70.000 e o motivo está gravado na venda (S15) — *Verificação:* `integration` (T-G4).
21. **Dado** o mesmo pacote, **quando** o operador manda `refundExpired = true` sem motivo (ausente, vazio ou só espaços), **então** a resposta é 400 `PACKAGE_EXPIRED_REFUND_REASON_REQUIRED` e nada muda; e **quando** devolve sem `refundExpired`, **então** a resposta é 400 `PACKAGE_EXPIRED_BALANCE` e nada muda — *Verificação:* `integration` (T-G1, T-G2).
22. **Dado** o mesmo pacote com o vencimento lançado em mês `HARD_CLOSED` e o mês de hoje `OPEN`, **quando** o operador devolve com `refundExpired` e motivo, **então** o estorno do `sale.package.expired` é datado hoje, traz o dia do vencimento no histórico e nenhum lançamento do mês fechado muda (S17) — *Verificação:* `integration` (T-G5).
23. **Dado** a devolução do critério 20 já feita, **quando** a ponte ou o reprocessamento rodam de novo, **então** não nasce outro `expiry_reversal`, outro estorno nem outro `reversal` — *Verificação:* `integration` (T-G6).
24. **Dado** o mesmo pacote com NFS-e do vencido autorizada, **quando** o operador devolve com `refundExpired` e motivo, **então** a nota continua autorizada e existe a pendência `PACKAGE_EXPIRY_NFSE_LIVE` — *Verificação:* `integration` (T-G8).
25. **Dado** um uso de R$ 100,00 pago com saldo de um pacote que depois venceu e zerou, **quando** o operador devolve esse uso, **então** o saldo fica em 10.000 com validade = dia da devolução + o prazo do pacote; e **dado** um pacote ainda dentro da validade, **então** a validade não muda — *Verificação:* `integration` (T-E3).

- [ ] O modal mostra o texto de cada desfecho da tabela do §6, com os valores da prévia — *Verificação:* `vitest` (V1, V2, V3, V6, V7, V8).
- [ ] No pacote vencido, o confirmar só habilita com a caixa "Devolver o saldo vencido" marcada e o motivo preenchido, e o aviso de que a receita será desfeita aparece ao marcar — *Verificação:* `vitest` (V9).
- [ ] Enquanto a prévia carrega, o modal mostra o indicador e o confirmar fica desabilitado — *Verificação:* `vitest` (V4).
- [ ] Se a prévia falha, o modal mostra o erro e "Tentar de novo", que refaz a chamada — *Verificação:* `vitest` (V4).
- [ ] Sem permissão (403 na prévia), o modal mostra "Você não tem permissão para devolver esta venda." e não confirma — *Verificação:* `vitest` (V5).
- [ ] Todos os textos novos existem em `pt` e em `en` — *Verificação:* `vitest` (paridade i18n existente).
- [ ] O modal cabe em 375 px sem rolagem horizontal, e abrir, confirmar e fechar funcionam só pelo teclado — *Verificação:* `runbook-tela` (Playwright, `--device="iPhone 13"` e desktop).

- [ ] **Não funcional:** `POST /api/sales/reversal-preview` responde em p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant, medido em 20 chamadas (o p95 é o 19º valor), conforme `docs/plano/destino/14-requisitos-nao-funcionais-do-estado-completo.md` — *Verificação:* `integration` (T-C3, bloco de tempo).

## Fora de escopo

- Estoque e custo de produto: BRIEF do produto.
- Reembolso em dinheiro: nó `ESTORNO-PAGAMENTO`. Crédito em `2.1.1.02` e a escolha entre os dois (F-VR-9): nó
  `PAGAMENTO-MISTO`.
- Cobrança, baixa, régua e baixa por perda do título aberto no PR-F: contas a receber e `REGUA-COBRANCA`.
- Pacote por sessões contadas (`L-20261222-145541-6cf6`, onda 2).
- Multa por cancelamento e preço avulso para o usado: o dono decidiu "sem multa" e "o que foi baixado do saldo".
- Venda mista com item de pacote (`L-20261222-123806-27e0`); devolução parcial por item (`L-20261222-123806-6f79`).
- Cancelar ou substituir a NFS-e do valor vencido (pergunta ao contador, §9).
- Regra automática para devolver pacote vencido: a decisão é sempre do operador, caso a caso.
- Devolver uso de pacote já cancelado, e abater a dívida por defeito do serviço depois do cancelamento (`L-20261222-150611-f6e2`).
- NFS-e: cancelar, substituir ou emitir nota de devolução. Só as pendências que já existem.
- Cancelar venda paga (segue recusado) e cancelar rascunho (`L-20261222-123136-7c91`).

## 7. Vendas que já estão canceladas ou devolvidas

Sem migração. Quem repara é a varredura do B8.

| Situação gravada | O que a varredura faz |
|---|---|
| `Returned`, só pacote, com o 3.2 antigo | estorna o 3.2; depois, pelo B3: tira o saldo e estorna o `sale.package.sold`, ou lança o `sale.package.refund` (paga) |
| `Cancelled` ou `Returned`, não paga, usada em parte, com pendência `PACKAGE_ORIGIN_REVERSED` | antes do PR-F: nada, a pendência fica. Depois do PR-F: o "reprocessar pendências" conclui com o título (F4) |
| `Cancelled`, pacote sem saldo, com a mesma pendência | fecha a pendência, sem lançamento |
| Mês de hoje fora de `OPEN` | nada muda; pendência `ACCOUNTING_PERIOD_NOT_OPEN`; a varredura segue |

**Como reverter:** `git revert` do squash de cada PR. O revert não desfaz movimentos, lançamentos e títulos já
gravados; eles estão certos sem o código novo e ficam. Para achá-los: `sourceType = 'sale.package.refund'`;
`kind` `reversal` e `debit_reversal`; `originType = 'PACKAGE_USED'`. Para a varredura rodar de novo: apagar a linha
`accounting-sync-reconcile:e1-reparo-pacote` de `JobWatermark`. Não há cliente em produção antes de 2027 (grau:
assumido, memória do projeto).

## 8. Forks pendentes

Nenhum. Os dois que este BRIEF abriu foram respondidos em 22/12:

**F-E1D-12 — RATIFICADO (dono, 22/12/2026) → (c).** "O operador decide (Recomendado)" — "Caso a caso, com motivo
registrado. Se devolver, o sistema desfaz a receita dos R$ 700. A validade continua valendo para quem não pede."
Odoo e ERPNext não respondem (o caixa do Odoo recusa devolver qualquer recarga, vencida ou não; o ERPNext não tem
saldo pré-pago comprado), por isso foi ao dono. Mecânica: PR-G.

**F-E1D-13 — RESPONDIDO — D-2026-12-03-ODOO → (b).**

- **Dúvida:** quando um uso pago com saldo é devolvido, com que validade o valor volta ao pacote?
- **Fonte:** Odoo.
- **Regra adotada:** na devolução pelo caixa, o valor gasto volta como concessão nova e, no programa com validade,
  nasce com hoje + prazo.
- **Onde vi:** `odoo/odoo@6f8e8e4` (20.0), conferido pela sessão coordenadora no commit:
  `addons/pos_loyalty/models/pos_order.py:241-252` e `_get_refund_reversal_points` (`:298-341`);
  `addons/loyalty/models/loyalty_history.py:71-83`. No cancelamento do pedido de venda, o consumo é apagado e a
  validade antiga fica (`addons/sale_loyalty/models/sale_order.py:268-286`).
- **No Luminaris (adaptação declarada):** no Odoo cada concessão tem a sua validade; o nosso saldo tem **uma validade
  só** por cliente × pacote (F7). Dar prazo novo sempre estenderia o resto do pacote. Por isso a opção (b): prazo
  novo **só se o saldo já venceu e zerou**; dentro da validade, nada muda (item E4).
- **Não olhei:** eu mesmo não reli os trechos; uso a conferência registrada pela sessão coordenadora.

## 9. Pendente de validação externa (não entra no checklist como decidido)

1. **Advogado** (dossiê `cancelamento-pacote-consumidor`): "Salão vende pacote de R$ 1.000 de saldo. No cancelamento
   pelo cliente, com R$ 300 usados: (a) podemos cobrar o usado por preço avulso, se o contrato disser isso com
   destaque? (b) cabe multa, e de quanto? (c) na venda por WhatsApp desfeita em 7 dias, cobramos o que já foi usado?
   (d) vencido o prazo do pacote, o saldo pago e não usado precisa ser devolvido?" Hoje: (a) e (b) não (decisão do
   dono); (c) o operador consegue não cobrar (S9); (d) o operador decide caso a caso (F-E1D-12).
5. **Contador — nota do valor vencido.** "O pacote venceu, o sistema emitiu NFS-e do valor não usado e lançou a
   receita. Depois o salão decide devolver esse valor ao cliente e desfaz a receita. A nota deve ser cancelada? Se o
   prazo de cancelamento passou, qual é o procedimento, e o ISS já pago volta?" Até a resposta: a nota fica, com
   pendência (G7).
6. **Subrazão fiscal de receita e Simples.** Não conferi se o vencimento grava linha no subrazão fiscal de receita.
   Se grava, o estorno do G4 precisa da linha negativa no dia do estorno, no molde da devolução; o implementador
   confere antes do G4 e, se houver linha, o item entra no mesmo PR.
2. **Contador — ISS** do serviço prestado e devolvido, e da nota do pacote emitida na venda e devolvido em parte:
   `docs/accounting/PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md` (nasce no PR #1737). Com
   `pacoteFatoGerador = 'VENDA'` e devolução em parte, o B4 não grava linha no subrazão fiscal e a pendência de nota
   viva fica aberta.
3. **IBS/CBS.** B7 e E6 só levam valores a avisos. Documento fiscal do cancelamento e da devolução (Dec. 12.955 art.
   57 §§ 3º e 6º) e estorno do débito (LC 214 art. 47 § 8º) seguem com o nó `M5-ibs-cbs`.
4. **Decreto 7.962/2013** (arrependimento): o acervo tem o texto original; alteração posterior não conferida. O
   ponto já sai do CDC art. 49.

## 10. Escolhas tomadas (rotina)

- **E-a.** Em `Returned` de pacote pago, o `sale.settled` não é estornado: **leitura da sessão**, adotada por delegação (§3).
- **E-b.** "Venda de pacote" = `isAllPackageSale` ou existe movimento `credit` da venda: não depende só dos itens,
  que hoje podem mudar depois da venda encerrada (lacunas `5933` e `0e91`).
- **E-c.** O evento novo segue o molde do `sale.package.expired` (F12). Grau inferido; o implementador confirma.
- **E-d.** A prévia é rota própria, só leitura: sem ela o operador confirma uma devolução de dinheiro sem ver o valor.
- **E-e.** A validade do saldo não é recalculada quando a compra que a alongou é devolvida: fica a mais longa.
- **E-f.** Antes do PR-F, o pacote não pago e usado em parte é **recusado** com aviso, em vez de aceito com pendência
  (o que o código faz hoje): assim nenhuma venda nova entra num estado sem cobrança.
- **E-g.** O título do usado usa origem própria (`PACKAGE_USED`), não `SALE`, para não se misturar com as parcelas
  da venda a prazo nas regras de cancelamento delas.
- **E-h.** Defeito no serviço e arrependimento usam o que o PR-E entrega (devolver o uso antes do pacote, S9 e S10).
  A baixa por perda do F-VR-14 não serve para defeito: lança em Perdas com Créditos (`4.8`), não em devolução.
- **E-j.** Desfazer o vencimento é sempre do lançamento inteiro (`reverseEntry`), nunca um lançamento parcial: o que
  não for da venda devolvida vence de novo sozinho (S16). Evita evento contábil novo só para isso.
- **E-k.** "O operador" do F-E1D-12 é quem já pode devolver venda. Não crio permissão nova; o registro é o motivo
  obrigatório gravado na venda e no histórico do estorno.
- **E-l.** Pacote vencido fica em PR próprio (G), para o B e o C não passarem de 800 linhas.
- **E-i.** Sem `integration/`: o PR-A é inerte; o PR-B sem o PR-C deixa a guarda barrando o pacote pago, como hoje.

## 11. Fases: o que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes |
|---|---|---|---|
| A | O evento gera D `2.1.1.01` / C `1.1.2.01` e recusa valor inválido | `cd server && npx jest src/features/accountingBinding --selectProjects unit` | Nenhum chamador; golden dos bindings existentes não muda |
| B | Critérios 1 a 4, 10 (parte da transação), 11, 13, 14, 15, 18 | `cd server && npx jest src/__tests__/saleReturn.reversalGaps.integration.test.ts src/__tests__/saleCancellation.reversalGaps.integration.test.ts --selectProjects integration --runInBand` e `npx jest src/features/packages src/features/accounting/models --selectProjects unit` | Guardas antes de tocar o saldo e repetidas na transação; saldo antes do razão; `sale.settled` nunca estornado em `Returned` de pacote; R em centavos vindo do movimento; `reversal` abate a camada da própria venda no IBS/CBS; varredura com chave própria; nada do estoque muda |
| C | Critérios 7 a 10, 12, 17, 19 e o não funcional | `cd server && npx jest src/features/sales --selectProjects integration --runInBand` e `npx jest src/__tests__/openapi-paths.test.ts --selectProjects unit` | Toda recusa antes da escrita e com 400; a prévia não escreve; DTO `.strict()` |
| D | Critérios de tela | `cd my-app && npx vitest run features/dashboard/category-views/finance/components/sales` e build de produção | Textos em pt e en; nenhum valor calculado na tela |
| E | Critérios 5, 16 e 25 | o comando do B, mais `npx jest src/features/packages --selectProjects unit` | Saldo volta uma vez por venda; `1.1.2.01` não muda; nada volta a pacote sem compra viva; prazo novo só para saldo vencido e zerado |
| G | Critérios 20 a 24 | o comando do B, mais `npx jest src/features/sales --selectProjects integration --runInBand` | Nada do vencido volta sem `refundExpired` e motivo; o estorno é datado em período aberto; 1 `expiry_reversal` por vencimento; a validade não muda; a nota do vencido nunca é cancelada pelo sistema |
| F | Critério 6 | o comando do B | Um título por venda; U lido dos movimentos; sem multa; `1.1.2.01` = 0 e `1.1.2.03` = Σ títulos |

Cada PR é uma sessão nova do implementador e fecha com handoff ao abrir o PR. Revisor independente obrigatório em
A, B, C, E, F e G (dinheiro e lei). Testes-guarda de B, E e F nascem vermelhos, no molde do
`saleCancellation.reversalGaps.integration.test.ts`.

## 12. Corte em PRs: ficha e `write_set`

Todos saem da `main` e voltam para ela. Ordem: A (em paralelo com o PR-1 do produto) → B → C → D, E, F e G.
D, E, F e G mexem no DTO, na prévia e no modal: um de cada vez, na ordem em que ficarem prontos.

| PR | Título | Dependências | Tamanho | Aprovação |
|---|---|---|---|---|
| A | `feat(accounting): evento sale.package.refund (contrato)` | nenhuma | 9 arquivos, ~300 linhas | revisor |
| B | `fix(accounting): devolução de pacote devolve só o saldo não usado` | espera A e o PR-1 do BRIEF do produto | 13 arquivos, ~800 linhas; se passar, B7 (IBS/CBS) sai em PR próprio, antes do C | revisor |
| C | `feat(sales): recusas de pacote, guarda e prévia da devolução` | espera B | 12 arquivos, ~550 linhas | revisor |
| D | `feat(front): modal de devolução mostra o que será devolvido` | espera C | 9 arquivos, ~450 linhas | revisor |
| E | `feat(sales): serviço pago com saldo e devolvido volta ao pacote` | espera C | 11 arquivos, ~600 linhas | revisor |
| G | `feat(sales): pacote vencido pode ser devolvido por decisão do operador, com motivo` | espera C | 13 arquivos, ~700 linhas | revisor |
| F | `feat(sales): pacote não pago e usado em parte vira conta a receber` | espera C e o código da `VENDA-PARCELADA` na `main` | 9 arquivos, ~450 linhas | revisor |

Campos iguais nas sete fichas — **Branch:** `dev/e1-pacote-<letra>`; **Destino:** `main`; **Sobreposição:** conferir
PRs abertos em `SaleReversalBridge.ts`, `accountingSyncReconcile.job.ts` e `SalesCancellationService.ts` (a lacuna
`7c91` mexe na mesma função do C: não abrir junto); **Se der errado:** `git revert` do squash; o que já foi gravado
fica (§7).

**Depois de pronto:**
- A: nada muda para quem usa. **Recompilar o binding de cada unidade** depois do deploy.
- B: pacote não pago e sem uso devolve certo; o pago segue barrado até o C. A varredura repara as antigas: conferir
  no log `e1-reparo-pacote: terminou`.
- C: pacote pago pode ser devolvido; pacote sem saldo, vencido, ou não pago e usado em parte é recusado com aviso.
- G: pacote vencido pode ser devolvido quando o operador marca a caixa e escreve o motivo; a receita do vencimento é
  desfeita. Conferir as pendências `PACKAGE_EXPIRY_NFSE_LIVE` e levar a pergunta 5 do §9 ao contador.
- D: o operador vê o desfecho antes de confirmar.
- E: serviço pago com saldo pode ser devolvido; o valor volta ao pacote.
- F: pacote não pago e usado em parte cancela na hora e abre a conta a receber do usado. Rodar o "reprocessar
  pendências" para concluir as antigas.

`write_set`:
- A: `server/src/features/accounting/ports/AccountingSyncPort.ts`,
  `server/src/features/accountingBinding/domain/{archetypes,fixtures}/**`,
  `server/src/features/accounting/services/TieOutDiagnosticService.ts`.
- B: `server/src/features/packages/services/**`,
  `server/src/features/accounting/services/bridges/SaleReversalBridge.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`,
  `server/src/features/accounting/repositories/{IbsCbsPacoteRepository,IIbsCbsPacoteRepository}.ts`,
  `server/src/features/accounting/models/ibsCbsAntecipacao.ts`,
  `server/src/__tests__/{saleReturn,saleCancellation}.reversalGaps.integration.test.ts`.
- C: `server/src/features/sales/**`, `server/src/features/accounting/services/bridges/SaleReturnGuard.ts`,
  `server/src/controllers/salesController.ts`, `server/src/routes/sales.ts`, `server/src/routes/docs/sales.paths.ts`.
  `registros`: `server/public/openapi.json`, `server/src/__tests__/openapi-paths.test.ts`,
  `server/src/features/sales/dtos/__tests__/__dto-shapes__.json`,
  `my-app/types/contracts/sales/SalesCancellationDto.gen.ts`.
- D: `my-app/features/dashboard/category-views/finance/components/sales/**`,
  `my-app/features/dashboard/category-views/finance/hooks/sales/useSalesData.ts`,
  `my-app/lib/services/sales.service.ts`, `my-app/public/locales/{pt,en}/finance_view.json`.
- E: os de B e C que o item tocar, mais os da tela para o texto novo.
- G: `server/src/features/packages/services/**`, `SaleReversalBridge.ts`, o job, `SalesCancellationService.ts`, o
  DTO (com os mesmos `registros` do C), `ibsCbsAntecipacao.ts` e a tela.
- F: `SaleReversalBridge.ts`, o job, `SalesCancellationService.ts`, o DTO e a tela; o serviço de títulos só é
  **chamado** (a origem nova é dado, não código, pelo contrato da `VENDA-PARCELADA`).

## 13. Dependências de merge e ordem com as lacunas vizinhas

- PR-1 do BRIEF do produto (#1737) · antes · do PR-B: os dois editam a ponte e o job; o B usa as dependências de
  reprocessamento e o molde de varredura que o PR-1 cria.
- PR-A · antes · do PR-B: sem o evento, o B3 não compila.
- B7 (IBS/CBS) · antes · do PR-C: o C libera a devolução de pacote pago; sem o B7 ela gera
  `PAGAMENTO_INDEVIDO_ART38` falso.
- Recompilar os bindings · antes · de usar o PR-C em produção: sem isso a devolução em parte responde 400.
- PR-C · antes · de D, E, F e G.
- Código da `VENDA-PARCELADA` (BRIEF no #1743) · antes · do PR-F: o título de origem venda e a abertura
  D `1.1.2.03` / C `1.1.2.01` são dela.
- Este documento · depois · do #1737: os dois PRs editam este arquivo (lá, só o aviso do topo). Na junção vale este
  texto inteiro. O nó `E1-DEVOLUCAO` nasce lá; o `write_set` do pacote entra nele quando este BRIEF abrir PR.

| Lacuna | Ordem |
|---|---|
| `L-20261217-213453-5933` e `…-0e91` (item de venda encerrada pode mudar) | de preferência antes do PR-B; não bloqueia (E-b) |
| `L-20261222-123138-a5c1` (duas transições ao mesmo tempo) | independente: os passos novos são idempotentes |
| `L-20261222-123136-7c91` (rascunho não cancela) | não junto do PR-C |
| `L-20261124-060703-d838`, `L-20261212-140633-176b`, `L-20261222-123805-be45`, `L-20261222-133152-a06d` | respondidas por este BRIEF; fecham com os PRs B, C, E e F |

## 14. Frase de `executa`

> Executa o BE-INCR-E1-DEVOLUCAO-PACOTE: os PRs A a G do §12, na ordem do §13. Confirmo a leitura do §3: na
> devolução de pacote pago a liquidação não é estornada e o valor fica como crédito em 1.1.2.01.

Sem essa frase (ou outra do dono com o mesmo alcance), nenhuma sessão de feature, instrumentação ou correção abre.

## 15. Não verificado

- Nenhuma conta do §3 foi executada.
- O contrato do título de origem venda foi lido no BRIEF da `VENDA-PARCELADA` do PR #1743, ainda aberto: nome do
  serviço, assinatura e a regra de cancelamento manual do título `PACKAGE_USED` podem mudar até o merge.
- Molde do evento sem mapper (E-c): inferido.
- Como o `debit_reversal` deve entrar na apuração de IBS/CBS além do aviso (E6): pendente (§9).
- Se a tela deixa criar venda mista com pacote (F18): não conferido.
- Odoo: eu li só o F-E1D-10 (`pos_loyalty`, 3 trechos de tela, `a01869a`). O F-E1D-12 e o F-E1D-13 foram consultados e conferidos pela sessão coordenadora (`6f8e8e4`); não reli.
- S16 (o resto vence de novo com chave `:2`): lido em `PackageBalanceService.ts:181-186`, não executado.
- Se o vencimento grava linha no subrazão fiscal de receita (§9, item 6), e o código de erro do estorno de lançamento conciliado (G2).
- Se o registro da venda aceita o campo novo `refundExpired` sem mudar o módulo da DynamicTable de vendas: o implementador lê o módulo antes do G2 (os campos `reason` e `returnedAt` já são gravados assim, `SalesCancellationService.ts:81-86`).
- Decisão judicial sobre pacote de salão e lei estadual ou municipal de consumo: não pesquisadas (dossiê, "Lacunas").

## B8. Decisões de 17/12/2026 sobre a venda paga (registro)

O código cita este trecho como "BRIEF E1 §B8" (`SaleReturnGuard.ts:4`). O texto é o de 17/12, sem mudança de regra.

**Devolução de venda paga liberada (dono, chat, 17/12/2026: "Permitir devolver (Recomendado)"; lacuna
L-20261217-201606-cfda).** Venda `Finalized` + `Paid` pode ir a `Returned` (`SalesPlugin.beforeUpdate`); o
`SaleReturnedMapper` lança D 3.2 / C 1.1.2 e o 1.1.2.01 fica credor pelo valor da venda, como crédito do cliente,
até o reembolso (D2-Q5, D2-Q5a). Cancelar venda paga segue recusado (D-2026-11-04-H2-21-2-VENDA-PAGA-SEM-CANCELAR).
O painel da venda paga volta a mostrar Devolver. Ficavam fora: o reembolso em si (hoje, nó `ESTORNO-PAGAMENTO`) e a devolução de pacote
(tratada neste BRIEF). Prova: `server/src/features/sales/services/__tests__/vendaPagaDevolucao.integration.test.ts`.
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

## Fontes

- Dossiês: [`e1-devolucao-pacote`](../../pesquisas-legais/e1-devolucao-pacote/relatorio.md) ([D01] LC 116/2003; [D04] LC 214/2025; [D05] Dec. 12.955/2026) e [`cancelamento-pacote-consumidor`](../../pesquisas-legais/cancelamento-pacote-consumidor/relatorio.md) ([D01] CDC; [D02] Código Civil; [D03] Súmula 543 do STJ, só comparação; [D04] Dec. 7.962/2013).
- PR #849 (`8daf6632`); PR #1680 e #1692; PR #1737 (BRIEF do produto, nota e nó); PR #1743 (BRIEF da `VENDA-PARCELADA` e Emenda 2 do ADR-INCR-AR).
- Pesquisa de mercado de 22/12 sobre o preço do usado (Phorest e MyTime lidos; demais sem achado), resumida na nota de decisão.
- Odoo 20.0 `a01869aaa7a28d94880ef16e344a08c03d3bfdbc`, `addons/pos_loyalty/static/src/app/screens/` (F-E1D-10); `odoo/odoo@6f8e8e4` (F-E1D-13) e `frappe/erpnext@d227589` (F-E1D-12, sem resposta).
