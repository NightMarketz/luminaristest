# BE-INCR-ESTORNO-PAGAMENTO — contestação de cartão, devolução do Pix (MED) e reembolso (BRIEF, servidor e tela)

> **Verdade:** o BRIEF está completo e **sem fork pendente** (F-EP-1, F-CA-1 e F-PM-1 respondidos em 22/12, §8). A
> disputa perdida tira o dinheiro **uma vez só**: o recibo não é estornado no razão; o par "abertura + perda" faz esse
> papel (§2.2). O caminho principal é o registro à mão, porque o provedor só emite boleto e Pix.
> **Risco:** falta o `executa`. No cartão, a contestação credita a conta do cartão; **enquanto o `CONC-ADQUIRENTE` não
> estiver na `main`, essa conta fica credora pelo valor contestado até um lançamento à mão** (§2.4). A doc pública do
> Mercado Pago não diz como o MED aparece; ele entra à mão. Três PRs dependem do `PAGAMENTO-MISTO`.

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`640ffeffd`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** quando o cliente contesta o cartão ou o Pix volta, o operador registra a contestação. O dinheiro
  sai do banco no razão no mesmo dia e fica numa conta de espera (`1.1.2.04`). Ganhou: volta ao banco. Perdeu: o
  título reabre e segue para a cobrança, ou a venda volta a "falta pagar". O reembolso de venda devolvida sai em
  dinheiro, Pix ou cartão, até o que o cliente pagou.
- **O que não muda:** o lançamento da devolução, o crédito do cliente, a conta `2.1.1.02` e a baixa pela conciliação.
- **O que o dono já decidiu (22/12):** o aviso do provedor tira o dinheiro do caixa sozinho e devolve sozinho se o
  salão ganhar; a perda espera uma pessoa. No cartão, a contestação entra sempre na conta do cartão.
- **O que vai ao contador, sem travar:** natureza e referencial de `1.1.2.04` e `4.8` (P-VR-8).
- **Tamanho:** 8 PRs. Cinco não dependem do pagamento misto e podem sair antes dele.

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`ESTORNO-PAGAMENTO`](../plano/nos/ESTORNO-PAGAMENTO.md): "Forks que valem aqui" e os cinco pontos de "O que o BRIEF tem de cobrir" |
| Autorização | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Aceitar as recomendações, com reconferência (Recomendado)"; Q11 (a), "com o estorno antes da régua". Campo `autorizacao` do nó: "cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Forks herdados | F-VR-16 (a), F-VR-17 (a), F-VR-18 (a), F-VR-9 (a2), F-VR-14 (a, só o código `4.8`) ([`PRE-ADR-VENDA-RECEBIVEL`](../adr/PRE-ADR-VENDA-RECEBIVEL.md) §6, §10, §10.1). PP-D5 ([`ADR-INCR-PAYMENT-PROVIDER-COLLECTION`](../adr/ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md), linha 174). Respondidos em 22/12 (§8.1): F-EP-1 (c), F-CA-1 (b), F-PM-1 (a). Ainda em branch: F-VP-1 (#1743) |
| Insumos lidos | PRE-ADR §0, §6, §10, §11, §12, §13; `BE-INCR-PAGAMENTO-MISTO-brief.md` em `origin/dev/brief-pagamento-misto` (§1 a §4, §7, §8, §13, §14); `BE-INCR-CONC-ADQUIRENTE-brief.md` em `origin/dev/brief-conc-adquirente` (§2.1, §2.6, §3, §8); `BE-INCR-VENDA-PARCELADA-brief.md` em `origin/dev/brief-venda-parcelada` (§1, §2.1 a §2.5); o código da §1; a doc pública do Mercado Pago (§1, M1 a M5, lida em 22/12 sem enviar dado do projeto) |
| Nós vizinhos | Consome: AR formal (`ReceivableService`), cobrança do F5 (`CollectionChargeService`), [[VENDA-PARCELADA]] (título de origem venda), [[PAGAMENTO-MISTO]] (`SalePayment`, a trava `SaleSettlement`, o crédito). É consumido por: [[REGUA-COBRANCA]] (título reaberto), `CONC-ADQUIRENTE` e `TESOURARIA` |

## 1. O que foi medido (22/12/2026, `640ffeffd`)

Caminhos a partir de `server/src/features/accounting/`, salvo quando o caminho vem inteiro.

| # | Fato | Onde | Grau |
|---|---|---|---|
| R1 | O aviso do provedor só troca o status da cobrança. `charged_back/*` vira um status só; o detalhe (`in_process`, `settled`, `reimbursed`) fica gravado cru e ninguém o lê | `models/CollectionCharge.model.ts:78-100`; `services/CollectionChargeService.ts:544-594` | V |
| R2 | O provedor só emite **boleto e Pix**. Não há cartão pelo provedor | `models/CollectionCharge.model.ts:12` | V |
| R3 | O webhook chega com o id da ordem, o serviço re-consulta a ordem e aplica o status. Falha na re-consulta "fica para o job" | `services/CollectionChargeService.ts:272-303` | V |
| R4 | O job só re-consulta cobrança `PENDING` e `CREATING`. Cobrança `PAID` nunca é re-consultada | `repositories/CollectionChargeRepository.ts:91-98` | V |
| R5 | A cobrança paga **não** baixa o título. A baixa nasce da linha `payment` do relatório de liberações, com confirmação humana (PP-D5). As outras linhas do relatório não casam com cobrança | `services/BankSettlementService.ts:271-316`; `models/BankSettlement.model.ts:56`; ADR do F5, linha 174 | V |
| R6 | Não há coluna que ligue recibo e cobrança. O caminho é a linha do extrato (`externalRef` = id da cobrança) e o item de baixa confirmado | `server/prisma/schema.prisma:1413-1432, 3307-3342` | I (não abri o item de baixa) |
| R7 | `cancelReceipt` estorna o lançamento do recibo com `reverseEntry` (D `1.1.2.03` / C conta de débito do recibo), estorna as retenções e só depois reabre o título, em outra transação | `services/ReceivableService.ts:496-548, 556-595` | V |
| R8 | O reprocessamento do AR só olha recibo `ACTIVE`. Recibo `CANCELLED` com lançamento de pé não é lido como erro | `services/ReceivableService.ts:693-700` | V |
| R9 | O amarre do AR compara Σ (valor − recebido) dos títulos em aberto com o saldo de `1.1.2.03`. Não soma recibos | `services/TieOutDiagnosticService.ts:172-190` | V |
| R10 | A conciliação bancária lista partida em conta de banco que não tem linha de extrato (`unmatchedPostings`) | `services/ReconciliationService.ts:736-756` | V |
| R11 | Estorno manual de lançamento `ar.*` e `ap.*` é recusado; só o serviço do título estorna | `services/PostingService.ts:638` | V |
| R12 | Conta nova do plano padrão chega à unidade existente no próximo lançamento. Código já ocupado por conta do usuário **fica com a conta do usuário**, e sai só um aviso no log | `services/PostingService.ts:218-227` | V |
| R13 | `1.1.2.04` não aparece em `server/src` nem em `server/prisma`. `4.8` só aparece em teste, como conta criada pelo usuário | `grep -rn "1\.1\.2\.04"` vazio; `server/src/features/sectorKits/__tests__/KitInstallService.integration.test.ts:37` | V |
| R14 | Nenhum PRE-ADR ou BRIEF em branch aberta usa `1.1.2.04` para outra coisa. O BRIEF de estoque usa `4.10` e cita `4.8` como desta frente | `git grep` em todas as `origin/dev/*`; `BE-INCR-ESTOQUE-COM-VALOR-brief.md:467` (`origin/dev/brief-estoque-valor`) | V |
| R15 | O funcionário não alcança `receivables`, `sales`, `collection-charges` nem `bank-settlements`: são "só dono" | `server/src/middleware/tenantMemberGate.ts:62-98` | V |
| R16 | O amarre do PDV tem um mapa fechado de origens que tocam `1.1.2.01`; origem fora do mapa aparece como divergência | `services/TieOutDiagnosticService.ts:39-52, 205-218` | V |
| R17 | O molde "intenção gravada antes do efeito" existe: `CANCELLING` no contas a pagar | `services/PayableService.ts:11-18, 562-563` | V |
| R18 | A tela do contas a receber e a da cobrança existem | `my-app/features/accounting/components/AccountsReceivablePanel.tsx`, `ReceivableChargesDrawer.tsx` | V |

**Mercado Pago, doc pública (lida em 22/12).**

| # | O que a página diz | Página | Grau |
|---|---|---|---|
| M1 | O aviso de contestação é `action: order.charged_back`, com `transactions.chargebacks[]` (`id`, `transaction_id`, `case_id`, `status`, `amount`). O exemplo é de cartão de crédito | `checkout-api-orders/payment-management/chargebacks/notifications` | V |
| M2 | O evento "Contestações" é marcado à parte no painel do Mercado Pago, além de "Order" | mesma página | V |
| M3 | Na transação: `charged_back/in_process` = "o valor está sendo revertido"; `settled` = "reembolsado ao comprador"; `reimbursed` = "disponibilizado ao vendedor"; `refunded` = devolvido inteiro; `processed/partially_refunded` = parte devolvida | `.../status/transaction-status` | V |
| M4 | `GET /v1/chargebacks/{id}` traz `coverage_applied`, `documentation_status` e `date_documentation_deadline`. A resolução "pode levar até 6 meses" | `.../chargebacks/management` | V |
| M5 | **Pix, MED e bloqueio cautelar não aparecem** em nenhuma das três páginas. O relatório de liberações tem linhas `refund`, `chargeback`, `dispute` e `mediation` | as três páginas; glossário do relatório lido **por busca** | V (ausência) · I (glossário) |

**Correções ao PRE-ADR §6.** (1) "Quem cria: o `CollectionChargeService` na transição" supõe que o provedor avisa
contestação de cartão. Pelo R2 e pelo M1, isso não acontece hoje: o aviso que chega é o reembolso de Pix ou boleto.
A contestação de cartão vem da maquininha, à mão. (2) `coverageApplied` e `documentationSentAt` saem do contrato: sem
cartão pelo provedor, nada os preenche (lacuna `L-20261222-165832-b0cf`).

## 2. Desenho

### 2.1 Peças

1. **`PaymentDispute`** (Prisma): uma linha por contestação, com alvo, valor, conta de onde o dinheiro saiu e estado.
2. **Alvo**, um de três: recibo de título (`RECEIVABLE_RECEIPT`), pagamento de venda do caminho novo (`SALE_PAYMENT`)
   ou venda antiga com `sale.settled` (`LEGACY_SALE`). O recibo de retenção nunca é alvo (F-VR-17).
3. **Conta `1.1.2.04 Recebíveis em Contestação`** (ativo) e **`4.8 Perdas com Créditos de Clientes`** (despesa).
   **As duas nascem aqui, no PR-0.** A régua, que vem depois, reusa a `4.8` (F-VR-14).
4. **`SaleRefund`** (Prisma): o reembolso em dinheiro de venda devolvida (lado dinheiro do F-VR-18).
5. **Costura:** rota → controller → `PaymentDisputeService` → repositório → Prisma, com policy. O serviço chama o
   `ReceivableService` e a porta pública do pagamento misto. Nada entra em `DynamicTableService`, `RuleContext` ou
   `RulePlugin` (Contrato §2.1).
6. **Do `PAGAMENTO-MISTO`, sem redefinir:** a conta `2.1.1.02`, o crédito do cliente, a escolha entre reembolso e
   crédito (inclusive dividida), o `SalePayment` e a trava `SaleSettlement` (§2.3, §2.6, §4 e §8.2 de lá).

### 2.2 A contabilização da perda (ponto 5 do nó)

O PRE-ADR somava dois efeitos: estornar o recibo e lançar a perda. Venda de R$ 200,00 recebida por Pix:

| Caminho | Lançamentos | Banco | `1.1.2.03` | `1.1.2.04` |
|---|---|---|---|---|
| PRE-ADR (errado) | abertura D `1.1.2.04` / C banco · estorno do recibo D `1.1.2.03` / C banco · perda D `1.1.2.03` / C `1.1.2.04` | **−200** | **400** | 0 |
| (A) estorno do recibo + desfazer a abertura | abertura · estorno do recibo · D banco / C `1.1.2.04` | 0 | 200 | 0 |
| **(B) escolhida: só abertura e perda** | abertura D `1.1.2.04` / C banco · perda D `1.1.2.03` / C `1.1.2.04` | 0 | 200 | 0 |

(A) e (B) fecham no saldo. No cartão isso vale desde o F-CA-1 (b): a abertura credita a mesma conta que o
pagamento debitou. O que separa as duas é o que sobra no caminho:

- **Pix:** (A) deixa no banco duas partidas sem linha de extrato (o estorno e o desfazimento), que a conciliação
  lista para sempre como pendência (R10). Em (B), o banco tem só o que o extrato tem: a entrada e a saída.
- **Cartão:** (A) estorna um pagamento que a adquirente pode já ter repassado. O `CONC-ADQUIRENTE` recusa cancelar
  pagamento de parcela repassada (409 `PAYMENT_HAS_CARD_SETTLEMENT`, Q4 de lá) e só espelha na agenda as partidas
  `payment.dispute.*` e `sale.refund` (§2.6 de lá). O estorno do recibo ficaria fora da agenda.

**O que (B) pede:** na perda, o recibo vai a `CANCELLED` e o título reabre **sem** `reverseEntry` do `ar.receipt`.
O lançamento do recibo fica de pé: o dinheiro entrou mesmo. O F-VR-17 (a) continua cumprido: recibo cancelado,
título reaberto pelo caixa mais o retido, retenções estornadas (as retenções, essas sim, com `reverseEntry`, como
hoje). R8 e R9 mostram que nenhuma leitura de hoje estranha recibo `CANCELLED` com lançamento de pé.

### 2.3 Estados e quem move

`PROPOSED → OPENING → OPEN → CLOSING → WON | LOST | CANCELLED`

| Estado | O que quer dizer | Lançamento |
|---|---|---|
| `PROPOSED` | aviso do provedor guardado, sem efeito. Tem `blockReason`: `AWAITING_CONFIRMATION`, `AWAITING_RECEIPT`, `TARGET_NOT_ACTIVE` ou `AMOUNT_UNKNOWN` | nenhum |
| `OPENING` | intenção de abrir gravada; a reserva no alvo já foi feita | pendente |
| `OPEN` | dinheiro em `1.1.2.04` | abertura feita |
| `CLOSING` | desfecho gravado (`outcome`, `resolution`, `closedOn`) | pendente |
| `WON`, `LOST`, `CANCELLED` | finais. `CANCELLED` = registrada por engano | feito |

Registro à mão entra direto em `OPENING`. Aviso do provedor entra em `PROPOSED` e segue a regra da §2.6 (F-EP-1 c).

### 2.4 Abrir: ordem, trava e queda no meio

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | alvo existe, é do tenant e está vivo (recibo `ACTIVE` de caixa; linha `POSTED`; venda antiga `Finalized` ou `Returned` com `sale.settled`); valor > 0; período de `openedOn` aberto; a conta de saída segue a regra abaixo (cartão: não se escolhe) | **sim**: 400, 404, 409. Nada gravado |
| 2. Uma transação | (a) mesma `idempotencyKey` ou mesmo `providerRef` → devolve a linha, sem efeito; (b) **reserva**: `reservedCents += valor` no alvo, só se `reservedCents + valor ≤ valor do pagamento`; (c) cria a disputa `OPENING`; (d) auditoria | **sim**: é a checagem que vale. Falhou, desfaz tudo → 409 `DISPUTE_EXCEEDS_PAYMENT` |
| 3. Depois do commit | `postEntry` `payment.dispute.opened` / id da disputa: **D `1.1.2.04` / C `fundsAccountId`**, datado em `openedOn` | não recusa para sempre |
| 4. Fecho | `OPENING → OPEN` (condicional), grava `openEntryId` | não |

- **Queda entre o 2 e o 4:** o passe novo `reconcilePaymentDisputes` relança toda `OPENING`. O lançamento é único por
  `(sourceType, sourceId)`.
- **A retomada procura antes de lançar.** O `postEntry` confere o período (`PostingService.ts:386`) antes de procurar o
  lançamento já feito (`:398`). Por isso o passe procura pela chave (`findEntryBySource`) antes de
  lançar e de novo se o período recusar: achou, marca `OPEN`, mesmo com o mês fechado (molde
  `PayableService.ts:1553-1570`). "Sem lançamento" é sempre "procurei pela chave e não há", nunca "disputa sem `entryId`".
- **Mês fecha entre o 1 e o 3, sem lançamento:** a disputa fica `OPENING`, vai à bandeja do reprocessamento com alerta, e a tela mostra
  "aguardando lançamento". Ninguém muda a data sozinho: o contador reabre o mês, ou o dono usa "lançar em outra data"
  (`redrive`, só enquanto o lançamento não existe).
- **Enquanto há reserva**, o alvo não se desfaz por fora: `cancelReceipt` → 409 `RECEIPT_HAS_DISPUTE`; cancelar a
  linha de pagamento (misto §2.7) → 409 `PAYMENT_HAS_DISPUTE`; reembolso daquela linha → 409 `PAYMENT_UNDER_DISPUTE`.
  É o que fecha o golpe do PRE-ADR §6: reembolso e MED sobre o mesmo dinheiro.
- **De onde o dinheiro saiu** (`fundsAccountId`), por meio do pagamento:

  | Pagamento | Conta creditada na abertura | Quem escolhe |
  |---|---|---|
  | Cobrança do provedor | a folha da conta do provedor (`PaymentAccount.glAccountId`) | ninguém |
  | **Cartão** (débito ou crédito) | **a conta do cartão que o pagamento debitou**, lida da partida do lançamento dele, pelo **valor bruto** (F-CA-1 b) | ninguém. Pedido com `fundsAccountId` → 400 `DISPUTE_CARD_ACCOUNT_IS_FIXED` |
  | Pix, TED, boleto fora do provedor | a conta de banco que o pagamento debitou, como sugestão | o operador confirma ou troca por outra conta de banco |
  | Dinheiro, saldo de pacote, crédito do cliente | não se contesta | 400 `DISPUTE_METHOD_NOT_DISPUTABLE` |

- **Cartão: quem baixa a conta do cartão.** A contestação deixa a conta do cartão credora pelo valor contestado. A
  agenda do `CONC-ADQUIRENTE` espelha essa partida como linha negativa e a baixa quando o débito aparece, no repasse
  seguinte (a adquirente paga a menos) ou no banco (ela debita a conta). A taxa devolvida também é de lá.
  **Enquanto o `CONC-ADQUIRENTE` não estiver na `main`:** nada baixa essa conta sozinho. Ela fica credora até o
  contador lançar à mão o débito da adquirente (D conta do cartão / C banco) ou o repasse a menor. A tela da
  contestação de cartão diz isso, e o passe grava a pendência `DISPUTE_CARD_ACCOUNT_OPEN` (sem alerta) para toda
  contestação de cartão aberta ou perdida há mais de 30 dias, contados de `openedOn`, enquanto a agenda não existir.

### 2.5 Fechar

**Ganhou** (dinheiro voltou; MED rejeitado ou devolução cancelada): transação `OPEN → CLOSING` → `postEntry`
`payment.dispute.won`: **D conta em que voltou / C `1.1.2.04`** (cartão: sempre a conta do cartão; os demais: a
conta da abertura, ou outra de banco que o operador informar), datado em `closedOn` → transação: solta a reserva,
`CLOSING → WON`. É lançamento novo, não estorno: o extrato mostra uma entrada nova, em outro dia.

**Registrada por engano:** `PROPOSED`, ou `OPENING` sem lançamento (procurado pela chave, §2.2) → `CANCELLED` direto,
soltando a reserva. `OPEN`, ou `OPENING` com lançamento →
`CLOSING` → `reverseEntry` da abertura → solta a reserva → `CANCELLED`.

**Perdeu.** A resolução sai do alvo; o operador só pode trocá-la por `WRITE_OFF`.

| Alvo | Resolução | Lançamento (`sourceId` = id da disputa) | Efeito fora do razão |
|---|---|---|---|
| Recibo de título | `REOPEN` | `payment.dispute.lost`: D `1.1.2.03` / C `1.1.2.04` | título `receivedCents −= valor`; recibo `lostCents += valor`; se `lostCents` = valor do recibo: recibo `CANCELLED` e retenções estornadas (título reabre pelo caixa mais o retido) |
| Pagamento de venda `Finalized` | `REOPEN` | `payment.dispute.lost`: D `1.1.2.01` / C `1.1.2.04` | trava `paidCents −= valor`; linha `lostCents += valor` (`CHARGED_BACK` quando zera); espelho `Partial` ou `Pending` |
| Pagamento de venda `Returned` (ou venda antiga `Returned`) | `REFUND_OFFSET` | `payment.dispute.lost`: D `1.1.2.01` / C `1.1.2.04` | trava `refundedCents += valor`: o cliente já levou de volta pela contestação |
| O mesmo, quando a trava não cabe (já houve crédito ou reembolso) | `WRITE_OFF` | `payment.dispute.writeoff`: D `4.8` / C `1.1.2.04` | pendência `DISPUTE_AFTER_REFUND` com alerta: o cliente recebeu duas vezes |
| Venda antiga `Finalized` | `WRITE_OFF` | `payment.dispute.writeoff`: D `4.8` / C `1.1.2.04` | nenhum. Venda antiga não reabre (§11) |

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | disputa `OPEN`; período de `closedOn` aberto; retenções do recibo todas lançadas (senão 409 `RECEBIMENTO_EM_ANDAMENTO`, como hoje) | **sim** |
| 2. Transação da intenção | `OPEN → CLOSING` com `outcome`, `resolution` e `closedOn`. Nos alvos de venda, **a trava já se move aqui**; se `REFUND_OFFSET` não cabe, a resolução gravada é `WRITE_OFF` | **sim**: perdeu a troca de estado → 409 |
| 3. Depois do commit | `postEntry` da perda; em perda total de recibo, `reverseEntry` de cada retenção | não recusa para sempre |
| 4. Transação do fecho | recibo e título (alvo de título); espelho (alvo de venda); `CLOSING → LOST` | não: a reserva garante o saldo |

O passo que pode recusar (2) vem antes dos que não têm volta (3 e 4). A reserva feita na abertura é o que garante o
passo 4: ninguém cancelou o recibo nem a linha no meio. `reconcilePaymentDisputes` retoma toda `CLOSING`, repetindo
só o que é idempotente. Perda **não se desfaz** na v1: se o dinheiro voltar depois (art. 41-G), entra como recebimento
novo do título reaberto.

**Parcial.** A contestação pode ser de parte do pagamento, e pode haver várias (art. 41-D, par. único), até o valor
dele. Perda parcial em recibo: o recibo continua `ACTIVE`, as retenções não se mexem, e o título reabre só pelo valor
perdido. Quando a soma das perdas chega ao valor do recibo, vale a regra da perda total.

### 2.6 Aviso do provedor

- **O que chega hoje** (R2, M3): `refunded` e `processed/partially_refunded` (alguém devolveu pelo painel do Mercado
  Pago) e, se o provedor um dia usar para Pix, `charged_back/*`. Mapa puro novo `mapProviderDispute(status, detail)`:
  `charged_back/in_process` → contestação aberta; `settled` → provedor diz perdida; `reimbursed` → provedor diz ganha;
  `refunded` → reembolso total, já perdido; `partially_refunded` → reembolso parcial, **valor desconhecido**. O
  status da cobrança continua o de hoje.
- **O que é sozinho e o que espera (F-EP-1 c).** Com alvo vivo e valor conhecido, o aviso de contestação aberta ou
  de reembolso **abre sozinho** (passos 2 a 4 da §2.4; dia do aviso; conta do provedor). `reimbursed` **fecha como
  ganha sozinho**, no dia do aviso. `settled`, `refunded` e `partially_refunded` gravam `providerOutcome = LOST` e
  **param**: a disputa fica `OPEN`, com a pendência `DISPUTE_LOSS_AWAITING` e alerta, até uma pessoa marcar "perdeu".
  Reabrir título, reabrir venda e baixar como perda nunca acontecem sem uma pessoa. Sem alvo, sem valor ou com dado
  antigo, nem a abertura é sozinha.
- **Onde nasce a disputa:** na mesma transação em que `applyProviderResult` troca o status ou o detalhe cru (R1). A
  chave `(kind, providerRef)` usa o id da ordem: aviso repetido ou dois avisos juntos dão uma linha só (P2002 = já
  existe). O desfecho que o provedor informa depois fica em `providerOutcome`.
- **Aviso antes da baixa** (R5): a cobrança está paga no provedor e o título ainda não tem recibo. A disputa fica
  `PROPOSED` com `AWAITING_RECEIPT`, **sem lançamento**: o razão ainda não tem o dinheiro, então não há o que tirar. O
  item de baixa daquela cobrança ganha o aviso "há reembolso ou contestação". Se a pessoa confirmar a baixa, o passe
  liga a disputa ao recibo e ela segue a regra acima.
- **Título ou recibo já cancelado:** `PROPOSED` com `TARGET_NOT_ACTIVE`, sem lançamento, e pendência com alerta. Quem
  cancelou o recibo já tirou o dinheiro do razão; abrir a disputa tiraria de novo.
- **Servidor fora do ar quando o aviso chega** (R3, R4): o provedor reenvia o webhook. Se ainda assim se perder, a
  rede de segurança é o **relatório de liberações**: linha `refund`, `chargeback`, `dispute` ou `mediation` com
  `externalRef` de cobrança nossa cria a mesma disputa (mesma chave) e traz valor e dia, o que resolve o
  `AMOUNT_UNKNOWN`. O job de re-consulta não muda.
- **MED:** a doc pública não diz como aparece (M5). Entra à mão, com `kind = PIX_MED`. A tela mostra o prazo e o aviso
  de que cada transação admite **uma só** contestação pelo banco (PRE-ADR §6: Res. BCB 1/2020, arts. 41-D e 41-G;
  Manual do DICT, §20.1.1 e §20.1.9; normas não relidas nesta sessão, cópia de outubro).
- **Dado antigo:** cobrança que já está `CHARGED_BACK`, `REFUNDED` ou `PARTIALLY_REFUNDED` ganha, na primeira rodada
  do passe, uma disputa `PROPOSED` com `AWAITING_CONFIRMATION`, mesmo com o F-EP-1 (c). Nada antigo é lançado
  sem uma pessoa olhar.

### 2.7 Reembolso de venda devolvida (lado dinheiro do F-VR-18)

`POST /api/sales/:saleId/refunds`, só para venda `Returned` com o `sale.returned` lançado. Lança `sale.refund` / id do
reembolso: **D `1.1.2.01` / C conta do meio** (dinheiro `1.1.1.02`, Pix `1.1.1.01`, cartão `1.1.2.02`).

- **Limite:** a trava do pagamento misto, na transação: `creditedBackCents + refundedCents + valor ≤ paidCents`. É a
  mesma trava do "deixar como crédito" (misto §2.6). A divisão entre reembolso e crédito é a do misto (§8.2, O1).
- **Pix e cartão só voltam pelo pagamento original** (PRE-ADR §6, item 7). A linha do reembolso aponta o
  `salePaymentId` e reserva nele (`reservedCents`), com o mesmo meio. **Não existe campo de chave Pix nem de conta
  de destino.** Dinheiro não aponta linha.
- **Venda antiga:** a trava `LEGACY` nasce como o misto descreve (§4, "Dado antigo"); Pix e cartão só no meio da
  venda, até o total.
- **Venda a prazo:** a trava não existe em nenhum dos dois BRIEFs. Nasce aqui, com `model = 'TITLES'` e `paidCents`
  lido, na transação, da soma dos recibos de caixa vivos dos títulos da venda (lacuna `L-20261222-165831-ace9`).
- **Ordem:** leituras → transação (chave, trava, reserva, linha `PENDING`, auditoria) → `postEntry` → `POSTED`. O
  passe do reprocessamento relança `PENDING`. Reembolso lançado errado desfaz-se por estorno, pela rota de cancelar.
- O sistema **não move dinheiro**: registra o que o operador fez no banco, na maquininha ou no caixa.

## 3. Simulação dos lançamentos

Venda ou título de R$ 200,00, sem taxa (a taxa é do `CONC-ADQUIRENTE`). "Banco" = `1.1.1.01`; "cartão" = a conta do
cartão que o pagamento debitou (`1.1.2.02` no plano padrão). "a → b" = saldo antes e depois do débito da adquirente.

| # | Caso | Lançamentos | Banco | `1.1.2.02` | `1.1.2.04` | Fica em aberto |
|---|---|---|---|---|---|---|
| S1 | **Pix em título, perdeu** | recibo D banco / C `1.1.2.03` · abertura D `1.1.2.04` / C banco · perda D `1.1.2.03` / C `1.1.2.04` | 0 | — | 0 | título 200 |
| S2 | **Cartão em título, já repassado, perdeu** | recibo D cartão / C `1.1.2.03` · repasse D banco / C cartão · abertura D `1.1.2.04` / C cartão · perda D `1.1.2.03` / C `1.1.2.04` · **débito da adquirente** (agenda, ou à mão): D cartão / C banco | 200 → 0 | −200 → 0 | 0 | título 200 |
| S3 | Cartão ainda não repassado, perdeu | recibo D cartão / C `1.1.2.03` · abertura D `1.1.2.04` / C cartão · perda. A adquirente não paga; a agenda baixa a venda contra a linha negativa, sem lançamento | — | 0 | 0 | título 200 |
| S4 | Pix, ganhou | recibo · abertura · D banco / C `1.1.2.04` | 200 | — | 0 | nada |
| S4b | Cartão já repassado, ganhou | recibo · repasse · abertura C cartão · débito da adquirente D cartão / C banco · devolução da adquirente D banco / C cartão · ganho D cartão / C `1.1.2.04` | 200 | −200 → 0 → −200 → 0 | 0 | nada |
| S5 | Cobrança do provedor devolvida | recibo D folha do provedor / C `1.1.2.03` · abertura D `1.1.2.04` / C folha do provedor · perda | folha: 0 | — | 0 | título 200 |
| S6 | **Venda à vista (linha de Pix), perdeu** | `sale.payment` D banco / C `1.1.2.01` · abertura · perda D `1.1.2.01` / C `1.1.2.04` | 0 | — | 0 | venda 200 (`Pending`) |
| S7 | Venda à vista no cartão, já repassado, perdeu | `sale.payment` D cartão / C `1.1.2.01` · repasse · abertura D `1.1.2.04` / C cartão · perda D `1.1.2.01` / C `1.1.2.04` · débito da adquirente D cartão / C banco | 200 → 0 | −200 → 0 | 0 | venda 200 |
| S8 | Venda devolvida, contestação perdida | `sale.returned` D `3.2` / C `1.1.2.01` (−200) · abertura · perda D `1.1.2.01` / C `1.1.2.04` | 0 | — | 0 | `1.1.2.01` = 0; nada a devolver |
| S9 | Venda devolvida, reembolso de 200 já feito, depois MED de 200 | reembolso D `1.1.2.01` / C banco · abertura · D `4.8` / C `1.1.2.04` | −200 | — | 0 | perda de 200 em `4.8` |
| S10 | Parcial: 50 de um Pix de 200, perdeu | abertura 50 · perda D `1.1.2.03` 50 / C `1.1.2.04` 50 | 150 | — | 0 | título 50 (`PARTIALLY_RECEIVED`) |
| S11 | Título de 200 = caixa 190 + retido 10; contestação de 190 perdida | abertura 190 · perda 190 · estorno da retenção D `1.1.2.03` 10 / C conta do tributo 10 | 0 | — | 0 | título 200 |
| S12 | Venda antiga `Finalized` no cartão, ainda não repassado, perdeu | `sale.settled` D `1.1.2.02` / C `1.1.2.01` · abertura D `1.1.2.04` / C `1.1.2.02` · D `4.8` / C `1.1.2.04` | — | 0 | 0 | nada; perda de 200 em `4.8` |
| S13 | Reembolso de 180 de venda devolvida (S10 do misto) | D `1.1.2.01` 180 / C banco, caixa ou `1.1.2.02` | — | — | — | — |
| S14 | Registrada por engano | abertura · estorno da abertura | 200 | — | 0 | nada |

**Conferência das contas de espera.** `1.1.2.04` fecha em 0 em todas as linhas: cada abertura (+200, ou +50 na S10,
+190 na S11) tem um par de mesmo valor (perda, ganho, baixa em `4.8` ou estorno). A conta do cartão fecha em 0 em S2,
S3, S4b, S7 e S12; em S2, S4b e S7 só depois do débito da adquirente, e até lá fica em −200.

**Amarres:** saldo de `1.1.2.04` = Σ valor das disputas `OPEN` e `CLOSING` (mais as `OPENING` já lançadas). Σ títulos
em aberto = `1.1.2.03` (R9). Por venda viva, `1.1.2.01` = total − `paidCents` (misto §3).

**Ordens que quebravam a conta, e como ficam**

| # | Ordem de eventos | Sem a trava | Com este desenho |
|---|---|---|---|
| Q1 | o provedor manda o mesmo aviso duas vezes, ou webhook e relatório trazem o mesmo fato | duas aberturas | chave `(kind, providerRef)`; P2002 = já existe |
| Q2 | operador registra à mão o que o provedor também avisou | dobro | a reserva recusa o que passa do valor do pagamento (409) |
| Q3 | reembolso e MED sobre o mesmo Pix | o salão paga duas vezes | reserva na linha: o segundo recebe 409; na ordem inversa, S9 com alerta |
| Q4 | operador cancela o recibo com disputa aberta | título reaberto duas vezes | 409 `RECEIPT_HAS_DISPUTE` |
| Q5 | "perdeu" clicado duas vezes, ou clique junto com o passe | duas perdas | troca condicional `OPEN → CLOSING`; lançamento único por disputa |
| Q6 | queda entre a intenção e o lançamento | dinheiro no banco que já saiu | `OPENING` e `CLOSING` retomadas pelo passe |
| Q7 | estorno manual do lançamento da disputa | disputa `OPEN` sem lançamento | recusa do R11 estendida a `payment.dispute.*` e `sale.refund` |
| Q8 | contestação de cartão lançada e o débito da adquirente nunca registrado | conta do cartão credora para sempre, em silêncio | com o `CONC-ADQUIRENTE`: linha negativa na agenda até a baixa. Sem ele: pendência `DISPUTE_CARD_ACCOUNT_OPEN` depois de 30 dias (§2.4) |

## 4. Contratos (esboço em Zod e Prisma)

```prisma
model PaymentDispute {
  id String @id @default(cuid()); userId String; unitId String
  kind String              // CHARGEBACK | PIX_MED | PROVIDER_REFUND
  origin String            // MANUAL | PROVIDER | RELEASE_REPORT | BACKFILL
  targetType String?       // RECEIVABLE_RECEIPT | SALE_PAYMENT | LEGACY_SALE (null só em PROPOSED sem alvo)
  receivableReceiptId String?; salePaymentId String?; saleRef String?   // saleRef: *Ref → DT `sales` (Finalized não se apaga)
  collectionChargeId String?
  providerRef String?      // id da ordem no provedor; null = à mão (SQLite: nulos não colidem)
  idempotencyKey String?   // à mão
  amountCents BigInt?      // null só em PROPOSED com AMOUNT_UNKNOWN
  fundsAccountId String?   // conta creditada na abertura; no cartão, a conta do cartão do pagamento (nunca escolhida)
  returnAccountId String?  // WON: conta em que voltou
  openedOn DateTime; closedOn DateTime?; contestDeadline DateTime?   // dias, lidos como escritos
  status String            // PROPOSED | OPENING | OPEN | CLOSING | WON | LOST | CANCELLED
  blockReason String?      // AWAITING_CONFIRMATION | AWAITING_RECEIPT | TARGET_NOT_ACTIVE | AMOUNT_UNKNOWN
  providerOutcome String?  // WON | LOST: o que o provedor disse por último
  outcome String?          // WON | LOST | CANCELLED (gravado em CLOSING)
  resolution String?       // REOPEN | REFUND_OFFSET | WRITE_OFF (só LOST)
  openEntryId String?; closeEntryId String?; note String?
  createdById String?; closedById String?; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@unique([userId, unitId, kind, providerRef])
  @@unique([userId, unitId, idempotencyKey])
  @@index([userId, unitId, status]); @@index([userId, unitId, receivableReceiptId]); @@index([userId, unitId, salePaymentId])
}
model SaleRefund {         // só acrescenta; desfazer = status + estorno
  id String @id @default(cuid()); userId String; unitId String; saleRef String
  salePaymentId String?    // obrigatório para Pix e cartão no caminho novo
  method String            // Cash | Pix | Debit Card | Credit Card
  amountCents BigInt; refundedOn DateTime; reason String
  idempotencyKey String; status String   // PENDING | POSTED | CANCELLING | CANCELLED
  entryId String?; reversalEntryId String?; createdById String?; createdAt DateTime @default(now())
  @@unique([userId, unitId, saleRef, idempotencyKey])
}
// Colunas novas, todas BigInt @default(0):
//   ReceivableReceipt.reservedCents, ReceivableReceipt.lostCents            (PR-0)
//   SalePayment.reservedCents, SalePayment.lostCents; SaleSettlement.disputedCents (só LEGACY)   (PR-3)
```

```ts
// server/src/lib/paymentDispute.ts — puro, sem Prisma
const Cents = z.number().int().positive().max(MAX_CENTS);
const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly);
const Target = z.discriminatedUnion('targetType', [
  z.object({ targetType: z.literal('RECEIVABLE_RECEIPT'), receivableReceiptId: z.string().min(1) }).strict(),
  z.object({ targetType: z.literal('SALE_PAYMENT'), salePaymentId: z.string().min(1) }).strict(),
  z.object({ targetType: z.literal('LEGACY_SALE'), tableId: z.string().min(1), saleId: z.string().min(1) }).strict(),
]);
// POST /api/payment-disputes
export const OpenDisputeSchema = z.object({ unitId: z.string().min(1), idempotencyKey: z.string().uuid(),
  kind: z.enum(['CHARGEBACK', 'PIX_MED']), target: Target, amountCents: Cents,
  openedOn: DateOnly,                       // nunca futuro, nunca antes do pagamento
  fundsAccountId: z.string().min(1).optional(),   // obrigatório fora do cartão; proibido no cartão (400)
  contestDeadline: DateOnly.optional(),
  note: z.string().max(500).optional() }).strict();
// POST /api/payment-disputes/:id/confirm   (PROPOSED → OPENING)
export const ConfirmDisputeSchema = z.object({ amountCents: Cents.optional(),   // obrigatório se AMOUNT_UNKNOWN
  target: Target.optional(),                // obrigatório se a disputa não tem alvo
  openedOn: DateOnly.optional(), fundsAccountId: z.string().min(1).optional() }).strict();
// POST /api/payment-disputes/:id/close
export const CloseDisputeSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('WON'), closedOn: DateOnly, returnAccountId: z.string().min(1).optional() }).strict(),   // proibido no cartão
  z.object({ outcome: z.literal('LOST'), closedOn: DateOnly, writeOff: z.boolean().default(false) }).strict(),
]);
// POST /api/payment-disputes/:id/cancel    { reason: z.string().min(3).max(255), reversalDate: DateOnly.optional() }.strict()
// POST /api/payment-disputes/:id/redrive   { postingDate: DateOnly.optional() }.strict()   // só OPENING ou CLOSING sem lançamento
// GET  /api/payment-disputes?unitId=&status=&cursor=   → página de 50, centavos em texto
// GET  /api/payment-disputes/:id           → a linha + alvo resumido (título ou venda, valor do pagamento, reserva, prazo)

// POST /api/sales/:saleId/refunds
export const SaleRefundSchema = z.object({ tableId: z.string().min(1), idempotencyKey: z.string().uuid(),
  refundedOn: DateOnly.optional(), reason: z.string().min(3).max(255),
  lines: z.array(z.object({ method: z.enum(['Cash', 'Pix', 'Debit Card', 'Credit Card']), amountCents: Cents,
    salePaymentId: z.string().min(1).optional() }).strict()).min(1).max(10) }).strict();
// POST /api/sales/:saleId/refunds/:refundId/cancel   { tableId, reason }.strict()

// Funções puras, testadas com a tabela da §3:
//   mapProviderDispute(status, detail) → { kind, phase: 'OPEN' | 'LOST' | 'WON', amountKnown } | null
//   disputeOpenPostings(d) · disputeWonPostings(d) · disputeLostPostings(d, controlCode) · disputeWriteOffPostings(d)
//   defaultResolution(targetType, saleStatus) → 'REOPEN' | 'REFUND_OFFSET' | 'WRITE_OFF'
```

**Bordas.**

| Borda | Resposta |
|---|---|
| Dado antigo | Cobrança já contestada ou devolvida: disputa `PROPOSED` pelo passe (§2.6). Recibo e linha antigos: colunas novas com 0. Venda antiga: alvo `LEGACY_SALE` |
| Repetição | Mesma `idempotencyKey` ou mesmo `providerRef`: devolve a linha gravada. Mesma chave com conteúdo diferente → 409 `IDEMPOTENCY_KEY_REUSED`. `close`, `cancel` e `confirm` repetidos: devolvem o estado atual, sem segundo lançamento |
| Concorrência | Dois avisos juntos: a chave única deixa um. Duas aberturas sobre o mesmo pagamento: a reserva deixa passar só o que cabe. Pedido junto com o passe: quem perde a troca condicional trata como feito |
| Uso errado | Disputa, recibo, linha ou venda inexistente ou de outro dono → 404. Recibo de retenção → 400 `DISPUTE_TARGET_IS_WITHHOLDING`. Alvo morto → 409 `DISPUTE_TARGET_NOT_ACTIVE`. Valor acima do disponível → 409 `DISPUTE_EXCEEDS_PAYMENT`. `close` fora de `OPEN` → 409 `DISPUTE_NOT_OPEN`. `LOST` já fechada pedindo `cancel` → 409 `DISPUTE_LOSS_IS_FINAL`. Mês fechado → 400. Dinheiro, saldo de pacote e crédito do cliente como alvo → 400 `DISPUTE_METHOD_NOT_DISPUTABLE`. `fundsAccountId` ou `returnAccountId` em pagamento de cartão → 400 `DISPUTE_CARD_ACCOUNT_IS_FIXED`; fora do cartão sem `fundsAccountId`, ou com conta que não é de banco → 400. Campo desconhecido → 400. Reembolso em venda não devolvida → 400 `REFUND_REQUIRES_RETURNED_SALE`; acima do pago → 400 `REFUND_EXCEEDS_PAID`; Pix ou cartão sem `salePaymentId` no caminho novo → 400 `REFUND_REQUIRES_ORIGINAL_PAYMENT` |
| Quem pode | Dono da conta. A família nova `payment-disputes` entra no gate como "só dono"; `sales` já é (R15). **Este BRIEF não abre nada ao funcionário.** Policy: `canManageReceivable` para alvo de título; a policy do pagamento misto para alvo de venda |
| Código de erro | Regra de negócio é 400, 404 ou 409. Nunca 401 |
| Contagem | O que conta para o limite do pagamento: disputas `OPENING`, `OPEN`, `CLOSING` e `LOST`, mais reembolsos vivos da linha. `WON` e `CANCELLED` devolvem a reserva. A conta é feita por atualização condicional, antes de criar a linha |
| Limite que recusa × impresso | Todos recusam. O prazo (`contestDeadline`) é só impresso: não bloqueia nada |
| Efeito ao lado | Só o `PaymentDisputeService` escreve `PaymentDispute` e lança `payment.dispute.*`. Recibo e título: só pelo `ReceivableService`. Linha, trava e espelho: só pela porta do pagamento misto. `SaleRefund` e `sale.refund`: só o `SaleRefundService` |
| Formato gravado | `sourceType`: `payment.dispute.opened`, `.won`, `.lost`, `.writeoff`, `sale.refund`; `sourceId` = id da disputa ou do reembolso. Descrição: `Contestação — <Pix\|cartão> de R$ <valor> (<título ou venda>)`, sem cuid. Auditoria: `payment_dispute.proposed`, `.opened`, `.closed`, `.cancelled`, `sale.refund.registered`, `sale.refund.cancelled`. Pendências: `DISPUTE_AWAITING`, `DISPUTE_LOSS_AWAITING`, `DISPUTE_AFTER_REFUND`, `DISPUTE_POSTING_BLOCKED`, `DISPUTE_CARD_ACCOUNT_OPEN`. **Para a agenda do cartão:** a partida na conta do cartão leva `sourceType` `payment.dispute.opened`, `.won` ou `sale.refund`; o estorno de uma delas (registro por engano, reembolso cancelado) sai pelo `reverseEntry`, com o `sourceType` de estorno |
| Multiunidade | Tudo leva `unitId`. A unidade da disputa é a do pagamento. `fundsAccountId` de outra unidade → 404 |

## 5. Checklist numerado

Cada item vira um commit com o id no título.

**PR-0 — contrato**

- **EP-0.1** Migração aditiva: `PaymentDispute` e as duas colunas de `ReceivableReceipt`, com prólogo defensivo de
  SQLite. Nenhuma linha antiga muda.
- **EP-0.2** Contas `1.1.2.04 Recebíveis em Contestação` (ativo) e `4.8 Perdas com Créditos de Clientes` (despesa) no
  `ChartOfAccountsFixture`, nos kits e no mapa referencial provisório, com as constantes. **Colisão no tenant:**
  comando só de leitura que lista unidades com conta viva do usuário nesses códigos (R12, R13); o lançamento em
  unidade com colisão responde 400 `DISPUTE_ACCOUNT_CODE_TAKEN` em vez de usar a conta errada.
- **EP-0.3** `server/src/lib/paymentDispute.ts`: schemas, `mapProviderDispute`, as funções de partidas e
  `defaultResolution`, com teste unitário de cada linha da §3 e de cada par status/detalhe do M3.
- **EP-0.4** DTOs e snapshot de shape, inserindo sem reordenar.

**PR-1 — abrir, ganhar e cancelar (alvo: recibo de título)**

- **EP-1.1** `PaymentDisputeRepository` (chave, reserva condicional, trocas de estado, com `tx`) e a policy.
- **EP-1.2** `PaymentDisputeService.open` com os quatro passos da §2.4 e a tabela da conta de saída: no cartão, a
  conta vem da partida de débito do lançamento do pagamento, e o pedido não a informa.
- **EP-1.3** `close` com `WON` e `cancel` (§2.5).
- **EP-1.4** `cancelReceipt` recusa recibo com `reservedCents > 0` (409 `RECEIPT_HAS_DISPUTE`).
- **EP-1.5** Recusa de estorno manual estendida a `payment.dispute.*` e `sale.refund` (R11).
- **EP-1.6** Passe `reconcilePaymentDisputes`: relança `OPENING`, conclui `CLOSING`, grava na bandeja o que travar e
  a pendência `DISPUTE_CARD_ACCOUNT_OPEN` (§2.4), que deixa de ser gravada quando a agenda do cartão existir.
- **EP-1.7** Família `payment-disputes`: rotas `POST`, `GET`, `close`, `cancel`, `redrive`; `openapi`; guard de
  contagem de caminhos; linha "só dono" no `tenantMemberGate.ts`; allowlist do `auditCanonical.ts`.

**PR-2 — perder em título**

- **EP-2.1** `ReceivableService.reopenByDispute(scope, receiptId, valor, tx)`: perda parcial (título e `lostCents`) e
  perda total (recibo `CANCELLED`, retenções, título), reusando o fecho do cancelamento de recibo com a `tx`
  recebida. Não chama `reverseEntry` do `ar.receipt`.
- **EP-2.2** `close` com `LOST` para recibo: os quatro passos da §2.5, com `payment.dispute.lost` em `1.1.2.03`.
- **EP-2.3** `writeOff: true`: `payment.dispute.writeoff` em `4.8`, sem tocar no título.
- **EP-2.4** O passe conclui `CLOSING` de perda, inclusive o estorno de retenção que ficou no meio.
- **EP-2.5** Teste de integração do ponto 5 do nó: S1 e S2, com banco, `1.1.2.02` e `1.1.2.04` em zero e título com
  200 em aberto; e o amarre do AR com diferença 0.

**PR-3 — alvo de venda** (depende do pagamento misto)

- **EP-3.1** Migração: `SalePayment.reservedCents` e `lostCents`; `SaleSettlement.disputedCents`.
- **EP-3.2** `open` para `SALE_PAYMENT` e `LEGACY_SALE`, com a reserva na linha ou na trava.
- **EP-3.3** `LOST` em venda `Finalized`: `REOPEN` (trava, linha, espelho pela porta do misto), `1.1.2.01` por código
  fixo, como o contas a receber (F-PM-1 a).
- **EP-3.4** `LOST` em venda `Returned`: `REFUND_OFFSET` ou, se a trava não cabe, `WRITE_OFF` com a pendência
  `DISPUTE_AFTER_REFUND`. Venda antiga `Finalized`: `WRITE_OFF`.
- **EP-3.5** Cancelar linha de pagamento com reserva → 409 `PAYMENT_HAS_DISPUTE` (misto §2.7).
- **EP-3.6** `TieOutDiagnosticService`: `payment.dispute.lost` e `sale.refund` entram nas origens do amarre (R16).

**PR-4 — reembolso de venda devolvida** (depende do pagamento misto)

- **EP-4.1** Migração `SaleRefund`; `SaleRefundRepository`, `SaleRefundService.register` e `cancel` (§2.7).
- **EP-4.2** Trava: `refundedCents` no `SaleSettlement`; trava `LEGACY` para venda antiga; trava `TITLES` para venda
  a prazo.
- **EP-4.3** Pix e cartão só pela linha original, com reserva; linha sob contestação → 409 `PAYMENT_UNDER_DISPUTE`.
- **EP-4.4** Rotas `POST /api/sales/:saleId/refunds` e `.../cancel`, `openapi`, guard de caminhos, allowlist.
- **EP-4.5** O passe relança `SaleRefund` `PENDING` e conclui `CANCELLING`.

**PR-5 — aviso do provedor**

- **EP-5.1** `applyProviderResult` cria ou atualiza a disputa na mesma transação da troca de status (§2.6), pela
  chave do provedor. O mapa de status da cobrança não muda.
- **EP-5.2** Depois de criada (F-EP-1 c, §2.6): abre sozinha quando há alvo vivo e valor; fecha sozinha como ganha
  no `reimbursed`; no aviso de perda ou de reembolso, grava `providerOutcome = LOST`, a pendência
  `DISPUTE_LOSS_AWAITING` com alerta, e para. Nenhum caminho sem pessoa chama o `close` com `LOST`.
- **EP-5.3** Ligação recibo ↔ cobrança (R6): leitura pelo item de baixa confirmado. `AWAITING_RECEIPT` e
  `TARGET_NOT_ACTIVE` na bandeja; o passe liga quando o recibo aparece.
- **EP-5.4** Relatório de liberações: linha `refund`, `chargeback`, `dispute` ou `mediation` de cobrança nossa cria ou
  completa a disputa (valor e dia). O implementador confere os nomes na página "Campos do relatório" antes de fixar.
- **EP-5.5** Aviso no item de baixa de cobrança com disputa viva.
- **EP-5.6** Dado antigo: disputa `PROPOSED` para cobrança já contestada ou devolvida.
- **EP-5.7** `confirm` (`PROPOSED → OPENING`), com valor e alvo quando faltarem.

**PR-6 — tela de contestações**

- **EP-6.1** Lista "Contestações" no contas a receber: estado, tipo, valor, prazo, alvo; filtro por estado; página
  de 50.
- **EP-6.2** "Registrar contestação" a partir do recibo: tipo, valor (até o disponível), dia e prazo. **No cartão não há
  campo "de onde saiu"**: a tela mostra a conta do cartão e o texto de quem a baixa (§2.4). Nos outros meios, a
  conta de banco sugerida, que o operador pode trocar. No Pix (MED), o texto do prazo e o aviso da contestação única.
- **EP-6.3** Detalhe com as ações: confirmar aviso do provedor, "ganhou", "perdeu" (mostra antes o que vai acontecer:
  título reabre por R$ X), "registrada por engano", "lançar em outra data".
- **EP-6.4** Selo "em contestação" no recibo e no título; botão de estornar recibo desabilitado com o motivo escrito.
- **EP-6.5** Quatro estados em tudo que lê do servidor (vazio, carregando, erro com "tentar de novo", sem
  permissão); 375 px sem rolagem horizontal; tudo pelo teclado (Tab, Enter confirma, Esc fecha, foco volta ao botão
  que abriu); textos em `accounting.json`, pt e en.

**PR-7 — tela de reembolso e contestação na venda** (depende do pagamento misto)

- **EP-7.1** Na venda devolvida, ao lado de "deixar como crédito" (misto PM-7.2): "reembolsar", com o máximo
  calculado, uma linha por pagamento original e o meio travado no Pix e no cartão.
- **EP-7.2** Na lista de pagamentos da venda (misto PM-6.3): "registrar contestação" e o selo "em contestação".
- **EP-7.3** Os mesmos quatro estados, 375 px, teclado e pt/en do EP-6.5, em `finance_view.json`.

## 6. Testes-guarda que falhariam hoje

| Teste | Por que falha hoje |
|---|---|
| Pix de 200 em título, contestação aberta e perdida: banco, `1.1.2.02` e `1.1.2.04` em zero, título com 200 (S1) | não há disputa; o status muda e nada é lançado (R1) |
| cartão já repassado, mesma sequência (S2) | idem; e o caminho do PRE-ADR daria banco −200 |
| dois avisos iguais do provedor: uma disputa, um lançamento (Q1) | não há linha para ser única |
| estornar recibo com disputa aberta → 409 (Q4) | `cancelReceipt` não conhece disputa (R7) |
| reembolso de 180 em venda devolvida zera a parte de `1.1.2.01` (S13) | não há rota de reembolso |
| reembolso por Pix sem pagamento original → 400 | idem |
| queda depois da intenção: o passe lança e conclui (Q6) | não há passe |
| aviso de reembolso com o título ainda sem recibo: nenhum lançamento, uma pendência | hoje só muda o status |

## Critérios de aceite (DoR)

1. **Dado** um título de R$ 200,00 recebido por Pix, **quando** o operador registra uma contestação de 200,00 que
   saiu do banco e depois marca "perdeu", **então** existem os lançamentos D `1.1.2.04` / C `1.1.1.01` e
   D `1.1.2.03` / C `1.1.2.04`, o recibo está `CANCELLED`, o `ar.receipt` **não** foi estornado, o título está `OPEN`
   com 200,00 em aberto, e os saldos de banco e `1.1.2.04` vindos desse título são zero —
   *Verificação:* `*.acceptance.test.ts`
2. **Dado** um título de 200,00 recebido no cartão e já repassado ao banco, **quando** a contestação é aberta e
   perdida, **então** a abertura credita a conta do cartão sem o pedido informar conta, `1.1.2.04` fecha em zero, o
   título fica com 200,00 em aberto e a conta do cartão fica em −200,00; **quando** o débito da adquirente é lançado
   (D conta do cartão / C banco), **então** banco e conta do cartão fecham em zero; pedido de cartão com
   `fundsAccountId` responde 400 `DISPUTE_CARD_ACCOUNT_IS_FIXED` — *Verificação:* `*.integration.test.ts`
3. **Dado** uma disputa `OPEN` de 200,00, **quando** o operador marca "ganhou" com outro dia, **então** o lançamento
   é D banco / C `1.1.2.04` nesse dia, o recibo segue `ACTIVE`, a reserva volta a zero e o título segue `RECEIVED` —
   *Verificação:* `*.integration.test.ts`
4. **Dado** um recibo de 200,00, **quando** uma contestação de 50,00 é perdida, **então** o título fica
   `PARTIALLY_RECEIVED` com 50,00 em aberto, o recibo fica `ACTIVE` com `lostCents` 5000, e uma segunda contestação
   de 160,00 responde 409 `DISPUTE_EXCEEDS_PAYMENT` — *Verificação:* `*.integration.test.ts`
5. **Dado** um título de 200,00 baixado com 190,00 de caixa e 10,00 de retenção, **quando** a contestação de 190,00 é
   perdida, **então** a retenção é estornada e o título reabre com 200,00; contestação sobre o recibo de retenção
   responde 400 `DISPUTE_TARGET_IS_WITHHOLDING` — *Verificação:* `*.integration.test.ts`
6. **Dado** um recibo com disputa `OPEN`, **quando** o operador tenta estornar o recibo, **então** a resposta é 409
   `RECEIPT_HAS_DISPUTE` e nada muda — *Verificação:* `*.integration.test.ts`
7. **Dado** uma disputa já aberta, **quando** o mesmo pedido chega de novo com a mesma `idempotencyKey`, ou o
   provedor reenvia o mesmo aviso, **então** existe uma disputa e um lançamento de abertura —
   *Verificação:* `*.integration.test.ts`
8. **Dado** dois pedidos de abertura de 200,00 sobre o mesmo recibo ao mesmo tempo, **então** um responde 201 e o
   outro 409, e há um lançamento só — *Verificação:* `*.integration.test.ts` (no CI, Linux)
9. **Dado** o mês de `openedOn` fechado, **quando** o operador registra a contestação, **então** a resposta é 400 e
   nenhuma linha existe; **dado** o fechamento entre gravar e lançar, **então** a disputa fica `OPENING`, a bandeja tem
   `DISPUTE_POSTING_BLOCKED`, e `redrive` com outro dia lança — *Verificação:* `*.integration.test.ts`
10. **Dado** uma disputa `CLOSING` cujo processo caiu depois da intenção, **quando** o passe roda duas vezes,
    **então** há um lançamento de perda, o título reabriu uma vez e a disputa está `LOST` —
    *Verificação:* `*.integration.test.ts`
11. **Dado** uma cobrança paga no provedor com o título ainda sem recibo, **quando** chega o aviso de reembolso,
    **então** nasce uma disputa `PROPOSED` com `AWAITING_RECEIPT`, nenhum lançamento e uma pendência; com o servidor
    fora do ar no aviso, a linha `refund` do relatório de liberações cria a mesma disputa —
    *Verificação:* `*.integration.test.ts`
12. **Dado** um aviso para cobrança cujo recibo já foi cancelado, **então** a disputa fica `PROPOSED` com
    `TARGET_NOT_ACTIVE` e nenhum lançamento — *Verificação:* `*.integration.test.ts`
13. **Dado** uma venda `Finalized` de 200,00 paga por uma linha de Pix, **quando** a contestação é perdida,
    **então** o lançamento é D `1.1.2.01` / C `1.1.2.04`, a venda mostra `Pending`, `paidCents` é 0 e o amarre do
    PDV dá diferença 0 — *Verificação:* `*.integration.test.ts`
14. **Dado** uma venda devolvida com 200,00 pagos por Pix e reembolso de 200,00 já feito, **quando** uma
    contestação de 200,00 é perdida, **então** o lançamento é D `4.8` / C `1.1.2.04` e existe a pendência
    `DISPUTE_AFTER_REFUND`; **dado** a contestação aberta primeiro, **então** o reembolso daquela linha responde 409
    `PAYMENT_UNDER_DISPUTE` — *Verificação:* `*.integration.test.ts`
15. **Dado** a venda devolvida do caso S10 do pagamento misto (120,00 já viraram crédito), **quando** o operador
    reembolsa 180,00 (100,00 em dinheiro e 80,00 pela linha do cartão de débito), **então** `1.1.2.01` da venda zera; um segundo reembolso de 1 centavo
    responde 400 `REFUND_EXCEEDS_PAID`; Pix sem `salePaymentId` responde 400 `REFUND_REQUIRES_ORIGINAL_PAYMENT` —
    *Verificação:* `*.integration.test.ts`
16. **Dado** um funcionário (não dono), **quando** chama qualquer rota de `payment-disputes` ou de `sales/*/refunds`,
    **então** o gate recusa sem alcançar o serviço — *Verificação:* `*.integration.test.ts`
17. **Dado** uma disputa da unidade A, **quando** o pedido vem com `fundsAccountId` da unidade B, **então** a
    resposta é 404 e nada é gravado — *Verificação:* `*.integration.test.ts`
18. **Dado** uma unidade em que o usuário já criou uma conta com o código `4.8`, **quando** uma perda vai a baixa,
    **então** a resposta é 400 `DISPUTE_ACCOUNT_CODE_TAKEN` e nenhum lançamento usa a conta do usuário —
    *Verificação:* `*.integration.test.ts`
19. **Dado** a tela de contestações a 375 px, **quando** o operador usa só o teclado para registrar e marcar
    "perdeu", **então** tudo é feito sem mouse e sem rolagem horizontal — *Verificação:* `*.test.tsx`
20. **Dado** a API fora do ar, **quando** a lista de contestações abre, **então** mostra o erro com "tentar de
    novo"; sem contestações mostra o vazio; carregando mostra o esqueleto; sem permissão mostra o aviso —
    *Verificação:* `*.test.tsx`

21. **Dado** uma cobrança do provedor com recibo `ACTIVE`, **quando** chega `charged_back/in_process`, **então** a
    disputa abre sem ninguém clicar, com D `1.1.2.04` / C folha do provedor; **quando** chega `reimbursed`, **então**
    ela fecha `WON` sozinha, com D folha do provedor / C `1.1.2.04` — *Verificação:* `*.integration.test.ts`
22. **Dado** a mesma disputa aberta, **quando** chega `settled` (ou o aviso é `refunded`), **então** ela continua
    `OPEN`, com `providerOutcome = LOST` e a pendência `DISPUTE_LOSS_AWAITING`; o recibo segue `ACTIVE`, o título
    segue `RECEIVED` e não existe `payment.dispute.lost`, mesmo depois de o passe rodar duas vezes; só o `close` de
    uma pessoa reabre o título — *Verificação:* `*.integration.test.ts`
23. **Dado** uma contestação de cartão aberta há 31 dias e a agenda do cartão ainda fora do código, **quando** o
    passe roda, **então** existe uma pendência `DISPUTE_CARD_ACCOUNT_OPEN` para ela, e só uma —
    *Verificação:* `*.integration.test.ts`
24. **Dado** uma disputa com a abertura já lançada, queda antes do `OPEN` (falha injetada) e o mês fechado em seguida,
    **quando** o passe roda, **então** ela fica `OPEN`, com um lançamento só; **e quando** se pede `redrive` com outra data ou
    cancelamento antes de o passe rodar, **então** nenhum segundo lançamento nasce, e o cancelamento estorna o que existe —
    *Verificação:* `*.integration.test.ts`

- [ ] **Não funcional:** `GET /api/payment-disputes` responde com p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant (alvo "Desempenho, lista" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** diferença de 0 centavo entre o saldo de `1.1.2.04` e a soma das disputas abertas, e entre Σ títulos em aberto e `1.1.2.03`, em todos os passos dos critérios 1 a 15 (alvo "Exatidão monetária" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** as telas de contestação e de reembolso passam em 375 px de largura, só pelo teclado, com contraste WCAG 2.2 nível AA (alvo "Telas críticas" do destino §14) — *Verificação:* `*.test.tsx`

## Fora de escopo

- Lado receita da devolução (`3.2`, CMV, pacote): já está na `main` e no E1. Crédito do cliente e a conta `2.1.1.02`:
  `PAGAMENTO-MISTO`.
- Mover dinheiro: o sistema não chama a API de reembolso do provedor nem faz Pix. Só registra.
- Consulta de contestação no Mercado Pago (cobertura, prazo, envio de documentos) e venda antiga que reabre
  (`L-20261222-165832-b0cf`).
- Contestação de sinal ou de excedente que virou crédito (`L-20261222-165832-5e43`). Contorno: devolver o crédito
  pela rota do misto.
- Tarifa de contestação: já entra pela conciliação, em `4.6`.
- Conciliação com a adquirente e agenda de recebíveis (`CONC-ADQUIRENTE`). Régua e baixa por perda do título reaberto
  ([[REGUA-COBRANCA]]).
- Base do Simples pelo caixa (P-VR-6: só 2026, sem cliente). Dedução da perda no Lucro Real e efeito em IBS/CBS
  (`L-20261222-165832-6287`).
- Desfazer uma perda já fechada. Abrir rota ao funcionário.

## 7. Fases, e o que a revisão deve conseguir provar

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | EP-0.1 a 0.4 | `npx jest src/lib/__tests__/paymentDispute.test.ts --selectProjects unit`; `npx tsc --noEmit`; migração num banco com recibos | nenhuma linha antiga muda; snapshot sem reordenar; `1.1.2.04` e `4.8` sem colisão em fixture, kits e branches abertas | fecha com o teste puro verde |
| **PR-1** | EP-1.1 a 1.7 | integração dos critérios 3, 6, 7, 8, 9, 16, 17 e 23, com `--runInBand`; `npm run check:arch` | saldo de `1.1.2.04` = Σ disputas abertas; nenhum efeito antes da transação do passo 2; reserva ≤ valor do pagamento; no cartão, a conta creditada é a que o pagamento debitou | fecha antes da perda |
| **PR-2** | EP-2.1 a 2.5 | integração dos critérios 1, 2, 4, 5, 10 e 18 | **nenhum `reverseEntry` de `ar.receipt` no caminho da disputa**; Σ títulos em aberto = `1.1.2.03`; perda lançada uma vez por disputa | revisor; sessão própria |
| **PR-3** | EP-3.1 a 3.6 | integração dos critérios 13 e 14; amarre do PDV com diferença 0 em S6, S7 e S8 | `1.1.2.01` da venda = total − `paidCents`; `creditedBack + refunded ≤ paid`; nada de `accounting` importado por `features/dynamicTables/**` | fecha com o amarre |
| **PR-4** | EP-4.1 a 4.5 | integração do critério 15 e do S13 nos três meios | nenhum campo de chave Pix ou conta de destino no contrato; reembolso ≤ pago | fecha com a rota |
| **PR-5** | EP-5.1 a 5.7 | integração dos critérios 11, 12, 21 e 22; unitário do `mapProviderDispute` | disputa e troca de status na mesma transação; dado antigo nunca lança sozinho; **nenhum caminho sem pessoa chega a `LOST`**; `mapMercadoPagoStatus` sem diff | sessão própria |
| **PR-6** | EP-6.1 a 6.5 | `npx vitest run` nos testes novos (critérios 19 e 20); build de produção | paridade pt/en; nenhum cuid em texto de tela | fecha a tela do AR |
| **PR-7** | EP-7.1 a 7.3 | `npx vitest run` nos testes novos; build de produção | paridade pt/en; nenhum campo de chave Pix | fecha a entrega |

Todos saem da `main` e voltam para ela. Nenhum precisa de `integration/*`: o PR-0 só acrescenta, e nada cria disputa
antes do PR-1. PR-0 a PR-5: `revisor-independente` obrigatório (dinheiro).

**Dado que já existe e como reverter.** Nenhum dado antigo é tocado; cobrança antiga contestada vira só proposta. PR-0,
PR-6 e PR-7 revertem com `git revert`. **PR-1 a PR-5 não se revertem sozinhos depois de existir disputa `OPEN`:** o
dinheiro ficaria em `1.1.2.04` sem tela para fechar. Para voltar atrás, feche ou cancele as disputas abertas e depois
reverta. Lançamento feito não se apaga: corrige-se por estorno.

### Fichas

| Campo | PR-0 | PR-1 | PR-2 | PR-3 |
|---|---|---|---|---|
| Branch | `dev/ep-0-contrato` | `dev/ep-1-abrir-ganhar` | `dev/ep-2-perder-titulo` | `dev/ep-3-alvo-venda` |
| Destino | `main` | `main` | `main` | `main` |
| Sobreposição | VP PR-0 e PM PR-0 (`schema.prisma`, `ChartOfAccountsFixture`, kits) | PM PR-2 (`tenantMemberGate.ts`, `routes/index.ts`); VP PR-1 (reconcile) | VP PR-2 (`ReceivableService.ts`) | PM PR-3 e PR-4 (`features/sales/**`, `TieOutDiagnosticService.ts`) |
| Dependências | nenhuma | PR-0 | PR-1 | PR-2; PM PR-0 a PR-4 |
| Tamanho | cerca de 11 arquivos, 500 linhas | 15 arquivos, cerca de 800 linhas | cerca de 8 arquivos, 600 linhas | cerca de 12 arquivos, 700 linhas |
| Aprovação | revisor (migração em dinheiro) | revisor | revisor | revisor |
| Depois de pronto | rodar a migração; rodar o comando de colisão de contas; nada visível | contestação pela API; recibo contestado não estorna | título reabre na perda | venda reabre ou vai a perda |
| Se der errado | `git revert`; tabela vazia | fechar as disputas abertas antes de reverter (§7) | idem | idem |

| Campo | PR-4 | PR-5 | PR-6 | PR-7 |
|---|---|---|---|---|
| Branch | `dev/ep-4-reembolso` | `dev/ep-5-provedor` | `dev/ep-6-tela-contestacao` | `dev/ep-7-tela-reembolso` |
| Destino | `main` | `main` | `main` | `main` |
| Sobreposição | PM PR-2 e PR-3 (`routes/sales.ts`, trava) | `CollectionChargeService.ts`, `BankSettlementService.ts` (nenhum BRIEF aberto os toca) | nenhuma (`accounting.json` e a pasta do AR não estão em BRIEF aberto) | PM PR-6 e PR-7 (`finance_view.json`, painel de pagamentos) |
| Dependências | PR-3; PM PR-3 | PR-2 | PR-2 (PR-5 para a ação "confirmar") | PR-3, PR-4, PR-6; PM PR-6 e PR-7 |
| Tamanho | cerca de 12 arquivos, 700 linhas | cerca de 11 arquivos, 650 linhas | cerca de 12 arquivos, 800 linhas | cerca de 9 arquivos, 550 linhas |
| Aprovação | revisor | revisor | verde | verde |
| Depois de pronto | reembolso pela API | marcar "Contestações" no painel do Mercado Pago (gate humano, M2); aviso do provedor vira disputa | o operador registra e fecha contestação | o operador reembolsa e contesta pela venda |
| Se der errado | `git revert` depois de cancelar reembolsos `PENDING` | reverter só o EP-5.2: o aviso volta a ser só proposta | `git revert` | `git revert` |

## 8. Forks

### 8.1 Ratificados em 22/12/2026 (dono, chat, 11º questionário; cédula [[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]])

| Fork | Pergunta | Fala literal | O que vale |
|---|---|---|---|
| **F-EP-1** (produto) — **RATIFICADO → (c)** | O aviso do provedor lança sozinho ou espera uma pessoa? Opções: (a) tudo espera; (b) tudo sozinho; (c) abertura e ganho sozinhos, perda espera | "Só a perda espera (Recomendado)" :: "O dinheiro sai do caixa na hora do aviso e volta sozinho se o salão ganhar. Se perder, reabrir a cobrança do cliente espera a confirmação de uma pessoa." | §2.6 e EP-5.2. Leitura da sessão, a confirmar: "reabrir a cobrança" cobre também reabrir a venda e baixar como perda; dado antigo e aviso sem alvo esperam uma pessoa |
| **F-CA-1** (contábil; nasceu no BRIEF do `CONC-ADQUIRENTE`) — **RATIFICADO → (b)** | Na contestação de pagamento em cartão, de que conta a abertura tira o valor? | "Aceitar as 3 (Recomendado)", à pergunta: "(3) Contestação de cartão: o valor entra sempre na conta do cartão e é baixado quando a maquininha descontar, no repasse ou no banco, para o operador não ter de adivinhar qual dos dois." Custo dito: "muda uma regra do estorno que já estava escrita" | §2.4: conta do cartão que o pagamento debitou, valor bruto; o operador não escolhe. Muda S2, S3, S7 e Q8 |
| **F-PM-1** (arquitetura; do BRIEF do `PAGAMENTO-MISTO`) — **RATIFICADO → (a)** | De onde o lançamento do pagamento tira as contas? | a mesma resposta: "(1) Pagamento da venda: usar contas contábeis fixas, como o contas a receber já faz, para nenhuma unidade precisar ser reconfigurada." Custo dito: "uma unidade com conta de caixa diferente segue a conta fixa" | EP-3.3 e §2.7 usam código fixo. Venda antiga: a conta do cartão é a que o `sale.settled` debitou, lida do lançamento |

Antes da resposta ao F-EP-1 a sessão coordenadora refez a consulta aos ERPs: no reembolso avisado pelo provedor, o Odoo
posta sozinho o pagamento de saída e não reabre a fatura (`odoo/odoo@6f8e8e4`, `addons/payment/models/payment_transaction.py:873-908`;
`addons/account_payment/models/payment_transaction.py:133,177-252`; a parte da fatura é `inferido`). É o mesmo corte da
opção (c). Contestação, nem o Odoo nem o `frappe/payments@64b7f30` tratam.

**Cancelamento e reembolso de cartão seguem a mesma lógica?** Conferido contra o `CONC-ADQUIRENTE` (§2.3, §2.6, Q4):

- **Reembolso no cartão** (§2.7 daqui): sim. `sale.refund` já credita a conta do cartão pelo bruto, e a agenda o
  espelha como linha negativa. Nada muda neste BRIEF.
- **Ganho de contestação de cartão:** sim, pelo lado do débito. `payment.dispute.won` debita a conta do cartão.
- **Cancelar o pagamento** (misto §2.7): não. Lá o lançamento é estornado e a agenda solta as linhas; parcela já
  repassada recusa com 409. Não passa por este BRIEF.



- **Contabilização da perda** (ponto 5 do nó): decidida na §2.2. O nó delegou a escolha ao BRIEF, e a opção (B) cabe
  no F-VR-17 (a). Vai em "Escolhas tomadas".
- **Reembolso dividido com crédito** (ponto 4 do nó): respondido no misto (§8.2, O1, `D-2026-12-03-ODOO`).

## 9. Pendente de validação externa

| # | Ponto | Pergunta exata | Trava o quê |
|---|---|---|---|
| P-VR-8 | Contas `1.1.2.04` e `4.8` | Contador: "A conta 'Recebíveis em Contestação' (ativo circulante, dinheiro bloqueado ou debitado em disputa) e a conta 'Perdas com Créditos de Clientes': qual conta do plano referencial para cada uma?" | Nada; o EP-0.2 sai com o mapa provisório |
| P-VR-6 | Contestação perdida no Simples pelo caixa | já no PRE-ADR §11; só 2026 | Nada: fora de escopo |
| P-EP-1 | Perda em `4.8` sem título | Contador: "Contestação de cartão perdida em venda à vista, baixada como perda: é dedutível no Lucro Real? Precisa de ajuste no LALUR?" | Nada aqui; a perda é lançada e o ajuste fiscal não é feito (`L-20261222-165832-6287`) |

## 10. Insumos ausentes

- **I-1** Não abri o item de baixa (`BankSettlementItem`) para confirmar como achar o recibo de uma cobrança (R6). O
  EP-5.3 começa por aí; se não houver caminho, a ligação vira coluna nova no recibo, no mesmo PR.
- **I-2** A resposta de `GET` da ordem no Mercado Pago: não li se traz `chargebacks[]` e o valor devolvido. Por isso o
  reembolso parcial nasce com `AMOUNT_UNKNOWN`.
- **I-3** Como o MED aparece na API do Mercado Pago (PRE-ADR I-4): continua sem resposta pública (M5).
- **I-4** O glossário do relatório de liberações foi lido por busca, não na página (M5). O EP-5.4 confere.
- **I-5** O repasse da adquirente não entra no razão por código hoje (C1 do BRIEF do `CONC-ADQUIRENTE`; não refiz a
  busca). S2, S4b e S7 supõem o repasse e o débito lançados à mão ou pela agenda.
- **I-6** Não li a porta pública que o pagamento misto vai expor (ela ainda não existe): os nomes do EP-3.3 são dele.
- **I-7** Não li como as retenções ficam depois de `reverterNaTx`; o EP-2.4 (retomar o estorno de retenção) começa por
  esse ponto.
- **I-8** A doc em inglês do Mercado Pago diz que o valor "remains on hold" na contestação (PRE-ADR §6, lida em
  22/10); a página de gerenciamento em português diz que "será descontado" na decisão. Se o provedor só bloqueia, o
  extrato mostra a saída depois da abertura, e a conciliação casa à mão.

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

- **Perda sem estornar o recibo no razão** (§2.2). É a mudança sobre o PRE-ADR.
- O alvo decide a resolução; o operador só pode trocar por baixa como perda.
- Venda à vista não tem título: na perda, é a própria venda que volta a "falta pagar".
- Venda antiga (`sale.settled`) não reabre: vai a perda em `4.8`. Pagar de novo não geraria lançamento, porque o
  `sale.settled` é único por venda.
- Contestação parcial em recibo deixa o recibo `ACTIVE` com `lostCents`.
- Ganho é lançamento novo no dia em que o dinheiro volta; só o registro por engano é estorno.
- Perda fechada não se desfaz; o dinheiro que voltar entra como recebimento novo.
- A `4.8` nasce aqui e a régua reusa, porque este nó vem antes.
- Fora do cartão, a conta de onde o dinheiro saiu é escolha do operador, com sugestão. No cartão é fixa (F-CA-1 b).
- Pendência `DISPUTE_CARD_ACCOUNT_OPEN` aos 30 dias, enquanto a agenda do cartão não existir: é aviso, não bloqueio.
- Reembolso por Pix e cartão só pela linha original, com o mesmo meio; sem campo de destino.
- Venda a prazo devolvida ganha a trava `TITLES`.
- O job de re-consulta não muda; a rede de segurança é o relatório de liberações.
- `coverageApplied` e `documentationSentAt` do esboço do PRE-ADR ficaram de fora.
- Nenhuma rota abre ao funcionário.

## 12. Achados fora de escopo (na caixa)

- `L-20261222-165831-ace9` — o `from-return` do pagamento misto não cobre venda a prazo devolvida.
- `L-20261222-165832-5e43` — contestação de sinal ou de excedente que virou crédito não tem alvo.
- `L-20261222-165832-6287` — dedução da perda no Lucro Real e efeito em IBS/CBS não pesquisados.
- `L-20261222-165832-b0cf` — consulta de contestação no Mercado Pago e venda antiga que reabre.

## 13. Dependências de merge

- `PRE-ADR-VENDA-RECEBIVEL` (já na `main`) · antes de tudo · é a fonte dos forks.
- `BE-INCR-PAGAMENTO-MISTO` PR-0 a PR-4 · antes do PR-3 · sem `SalePayment` e a trava, o alvo de venda não existe.
- PM PR-3 (trava que fecha na devolução) · antes do PR-4 · o reembolso soma na mesma trava.
- PM PR-6 e PR-7 · antes do PR-7 · mesma tela.
- `BE-INCR-VENDA-PARCELADA` PR-2 (#1743) · antes ou depois do PR-2, nunca junto · mesmo `ReceivableService.ts`. A
  trava `TITLES` do EP-4.2 precisa do título de origem venda (VP PR-1).
- [[REGUA-COBRANCA]] · depois do PR-2 · lê o título reaberto e reusa a `4.8`.
- `CONC-ADQUIRENTE` PR-10 (espelho na agenda) · logo depois do PR-1 e do PR-3 · sem ele, a conta do cartão fica credora
  pelo valor de cada contestação de cartão até um lançamento à mão (§2.4). O espelho lê `payment.dispute.*` e
  `sale.refund` na conta do cartão; os nomes estão na §4 ("Formato gravado") e não mudam sem avisar aquele BRIEF.

## 14. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/paymentDispute.ts`, `server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts`, `server/src/features/sectorKits/domain/kits/**`, `server/src/features/accounting/dtos/**` |
| PR-1 | `server/src/features/accounting/services/PaymentDisputeService.ts`, `server/src/features/accounting/repositories/**`, `server/src/features/accounting/policies/**`, `server/src/features/accounting/services/ReceivableService.ts`, `server/src/features/accounting/services/PostingService.ts`, `server/src/controllers/paymentDisputesController.ts`, `server/src/routes/paymentDisputes.ts`, `server/src/routes/index.ts`, `server/src/routes/docs/payment-disputes.paths.ts`, `server/src/middleware/tenantMemberGate.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/lib/factory.ts` |
| PR-2 | `server/src/features/accounting/services/PaymentDisputeService.ts`, `server/src/features/accounting/services/ReceivableService.ts`, `server/src/features/accounting/repositories/**` |
| PR-3 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/accounting/services/PaymentDisputeService.ts`, `server/src/features/sales/**`, `server/src/features/accounting/public/**`, `server/src/features/accounting/services/TieOutDiagnosticService.ts` |
| PR-4 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/sales/**`, `server/src/controllers/salesController.ts`, `server/src/routes/sales.ts`, `server/src/routes/docs/sales.paths.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts` |
| PR-5 | `server/src/features/accounting/services/CollectionChargeService.ts`, `server/src/features/accounting/services/BankSettlementService.ts`, `server/src/features/accounting/services/ReleaseReportService.ts`, `server/src/features/accounting/models/CollectionCharge.model.ts`, `server/src/features/accounting/services/PaymentDisputeService.ts`, `server/src/jobs/accountingSyncReconcile.job.ts` |
| PR-6 | `my-app/features/accounting/components/**`, `my-app/lib/services/paymentDisputes.service.ts`, `my-app/public/locales/**/accounting.json` |
| PR-7 | `my-app/features/dashboard/category-views/finance/components/sales/**`, `my-app/lib/services/sales.service.ts`, `my-app/public/locales/**/finance_view.json` |

Registros (PAR-001): `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
`server/src/routes/docs/sales.paths.ts`, `server/src/middleware/tenantMemberGate.ts`. Caminhos de arquivo novo e os de
`features/sales/**` (que nascem no pagamento misto) são previsão: grau **A**. O F-CA-1 (b) não acrescenta arquivo: a
conta do cartão é lida do lançamento do pagamento, no `PaymentDisputeService`, e a agenda é do `CONC-ADQUIRENTE`.

## 15. Frase de `executa`

> executa o BE-INCR-ESTORNO-PAGAMENTO, PR-0 a PR-7, na ordem do BRIEF

PR-0, PR-1, PR-2, PR-5 e PR-6 podem sair antes do pagamento misto.

## 16. OPS-001

1. **Objetivo sob a letra:** o caixa parar de mostrar dinheiro que já saiu, sem tirá-lo duas vezes. O centro é a
   §2.2 e a reserva da §2.4, não o model.
2. **Graus:** cada linha da §1 tem grau. Sem grau V: R6, o glossário do M5 e os itens da §10.
3. **Caso adversarial tentado:** o cartão já repassado (S2). Com o F-CA-1 (b), refiz a conta: a conta do cartão
   fica em −200 até o débito da adquirente, e nada no código de hoje a baixa. Virou texto (§2.4), pendência e
   critério 23. Depois procurei quem estranharia recibo `CANCELLED` com
   lançamento de pé: o reprocessamento do AR (R8) e o amarre (R9) não leem isso.
4. **Checagem que teria falhado:** `grep -rn "1\.1\.2\.04"` em `server/` e em todas as `origin/dev/*` (acharia
   colisão; voltou vazio) e a leitura de `CHARGE_KINDS` (R2), que derrubou a premissa de que o provedor avisa
   contestação de cartão.
5. **Duas primeiras linhas:** dizem que não há fork pendente, a escolha da contabilização e a conta do cartão credora
   enquanto a agenda não existe.
