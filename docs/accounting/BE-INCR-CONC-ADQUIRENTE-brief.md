# BE-INCR-CONC-ADQUIRENTE — o que a maquininha deve e o que ela pagou (BRIEF, servidor e tela)

> **Verdade:** o BRIEF cobre o nó inteiro (A1 a A4 do PRE-ADR) em 12 PRs, **sem fork pendente**: o F-CA-1 foi
> respondido em 22/12 (a contestação de cartão credita sempre a conta do cartão). Hoje nada baixa a conta do cartão pelo
> repasse: ele só entra por lançamento manual, e a taxa não entra em lugar nenhum.
> **Risco:** falta o `executa`. A leitura do extrato (PR-7 a PR-9) não começa sem arquivos reais de duas adquirentes
> (`L-20261213-044135-2d8a`). O ponto mais delicado é o amarre: toda partida na conta do cartão precisa de uma linha na
> agenda, inclusive os estornos e as que nascem no `ESTORNO-PAGAMENTO`.

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (base `2d2f85b08`, com a `main` de 22/12) · **I** = inferido, ou lido só no
PRE-ADR ou em BRIEF vizinho · **A** = assumido. `ACC/` = `server/src/features/accounting/` · `schema` =
`server/prisma/schema.prisma`. "Conta do cartão" = a folha que o pagamento em cartão debita (`1.1.2.02` no plano padrão).

## Resumo para o dono

- **O que entrega:** cada venda no cartão vira uma agenda do que a maquininha deve, parcela por parcela, com taxa e
  data esperadas. Quando o dinheiro chega, você diz quais parcelas o depósito paga; o sistema baixa a conta e separa a
  taxa e o desconto de antecipação. Com o extrato da maquininha (planilha), a taxa é conferida venda a venda.
- **O que aparece com valor:** parcela vencida sem repasse; venda do extrato que não está no sistema; taxa diferente
  da contratada; contestação que a maquininha ainda não descontou; saldo antigo que a agenda não explica.
- **Primeiro dia da unidade instalada:** nada muda. A agenda começa quando o dono cadastra a maquininha e liga a agenda
  com uma data. **O sistema não confirma casamento sem NSU, não lança repasse e não corrige taxa sozinho.**
- **Já decidido por você (22/12):** a contestação de cartão entra sempre na conta do cartão (F-CA-1, §8). **Tamanho:**
  12 PRs; três esperam arquivos reais de extrato, um espera o `ESTORNO-PAGAMENTO` e o último, o `UT-3`.

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`CONC-ADQUIRENTE`](../plano/nos/CONC-ADQUIRENTE.md), seção "O que o BRIEF tem de cobrir"; incrementos A1 a A4 do [`PRE-ADR-DINHEIRO`](../adr/PRE-ADR-DINHEIRO.md) §4 e §10 |
| Autorização | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na régua inteira". Campo `autorizacao` do nó: "Cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Forks herdados | F-DN-3 (a): "O extrato da maquininha entra primeiro por planilha com colunas mapeadas, que serve a qualquer marca". F-DN-4 (a): "O número da transação do cartão (NSU) é opcional; sem ele, o sistema sugere e uma pessoa confirma" (7º questionário, itens 2 e 3; cédula [`D-2026-12-22-DINHEIRO-FORKS`](../plano/decisoes/D-2026-12-22-DINHEIRO-FORKS.md)). F-VR-4 (a): cartão parcelado é recebível da adquirente. F-CA-1 (b) e F-PM-1 (a): "Aceitar as 3 (Recomendado)" (11º questionário, 2º bloco; cédula [[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]]) |
| Insumos lidos | PRE-ADR-DINHEIRO (`origin/dev/pre-adr-dinheiro`, `c58f468c7`) §1, §2, §4, §7 a §13, e a revisão do #1753 (achado A1); BRIEF da tesouraria (mesma base); BRIEFs do pagamento misto (`origin/dev/brief-pagamento-misto`) §2 a §4 e do estorno (`origin/dev/brief-estorno-pagamento`, `5b316de97`) §2 a §4, §8 e §13; BRIEF da venda parcelada (itens de cartão); o código da §1; dossiê [`conc-adquirente-extrato`](../../pesquisas-legais/conc-adquirente-extrato/relatorio.md) |
| Nós vizinhos | Consome: `BankAccount` ([[TESOURARIA]]), `SalePayment` e o cancelamento de linha ([[PAGAMENTO-MISTO]]), `PostingService`, `ReconciliationService`, `lib/spreadsheet`. É consumido por: [[ESTORNO-PAGAMENTO]] (contestação de cartão), `CONCILIACAO-QUATRO-VIAS` (a via do cartão), `CashForecastReportService` |

## 1. O que foi medido

| # | Fato | Grau | Onde |
|---|---|---|---|
| C1 | **Nada baixa a conta do cartão pelo repasse da adquirente.** Fora de teste, o único "D banco / C cartão" é dado de demonstração (buscas: a constante `CARTAO_ADQUIRENTE_CODE`, o literal `1.1.2.02` e `adquirente\|acquirer`). **Mas a conta é creditada por estorno:** cancelar a venda estorna o `sale.settled` em espelho, pelo bruto, na ponte e no reprocessamento. A busca pelo código da conta não pega estorno | V. *Corrigido depois da revisão do #1753: a 1ª versão dizia "nenhum serviço credita"* | `server/src/jobs/seedAccountingFixtureCli.ts:204`; `ACC/services/bridges/SaleReversalBridge.ts:97-108`; `server/src/jobs/accountingSyncReconcile.job.ts:653-658` |
| C2 | Pelo fluxo de tela esse estorno não roda hoje: o plugin recusa cancelar venda paga. Não provei que nenhum outro caminho o alcança (I-6). O repasse só existe por lançamento manual, e a taxa não tem caminho | V (a recusa); I ("não roda") | `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts:131-133` |
| C3 | A conta que o cartão debita: no `sale.settled`, a do vínculo da unidade (papel `caixa-por-metodo:Debit Card` e `:Credit Card`), que o contador pode trocar; no `sale.payment`, o código fixo `1.1.2.02` (F-PM-1 a). Não é sempre a mesma folha | V (fixture); I (troca, PRE-ADR E7; misto) | `server/src/features/accountingBinding/domain/fixtures/saleBinding.ts:122-123` |
| C4 | A conciliação bancária acha candidato **na mesma folha do extrato, pelo valor exato, em ±3 dias**, e só casa lançamento `Posted` | V | `ACC/services/ReconciliationService.ts:25, 382-399, 425-432` |
| C5 | `reverseEntry` recusa lançamento conciliado ("desfaça a conciliação antes de estornar") | V | `ACC/services/PostingService.ts:674-678` |
| C6 | O extrato bancário já tem o molde de importação: `sha256` do arquivo com chave única, checagem antes e dentro da transação, e leitura de CSV e XLSX por `parseTable` | V | `ACC/services/ReconciliationService.ts:123-128, 150-151`; `server/src/lib/spreadsheet.ts:17, 94` |
| C7 | A tarifa do provedor já é lançada em separado, em conta configurada por unidade; sem a conta, 400 com o nome do campo | V | `ACC/services/BankSettlementService.ts:519-529, 693-700`; `schema:2625` |
| C8 | Toda família de rota fora `auth`, `users` e `tenant` é "só dono". A capacidade `accounting.reconcile` existe no catálogo; nenhum código a confere ainda (tesouraria, M9) | V (tabela e catálogo); I (M9) | `server/src/middleware/tenantMemberGate.ts:35-100`; `server/src/features/tenantAccess/domain/capabilities.ts:15` |
| C9 | O fluxo de caixa projetado lê só títulos a pagar e a receber, em 90 dias. Cartão não aparece. Título vencido fica fora da projeção | V (entradas e horizonte); I (vencido) | `ACC/services/CashForecastReportService.ts:2-3, 23, 28, 102-107` |
| C10 | Recibo de título não aceita cartão hoje. O BRIEF da venda parcelada põe `Debit Card` e `Credit Card` em `1.1.2.02` (item VP-0.4, cartão em 1×) | V (hoje); I (VP-0.4) | `ACC/models/Receivable.model.ts:94-99` |
| C11 | A retomada despacha por `sourceType` a partir da bandeja de pendências; `reportPendingSafely` grava a pendência | V | `server/src/jobs/accountingSyncReconcile.job.ts:226, 2729-2738` |
| C12 | O plano padrão é completado sozinho: `listAccounts` cria as contas de `CANONICAL_ACCOUNTS` que faltam. Código do plano padrão não se cria à mão. Conta do usuário no mesmo código só vale como a padrão se nome e natureza batem | V | `ACC/services/PostingService.ts:203-221`; `ACC/fixtures/ChartOfAccountsFixture.ts:196-213` |
| C13 | `4.3` (Despesas Financeiras) tem filhas `4.3.1` a `4.3.4`; `4.6` é "Tarifas Bancárias e de Intermediação". `4.3.5` está livre no plano padrão e em todas as branches de BRIEF e PRE-ADR abertas (as outras ocorrências de "4.3.5" são número de seção de manual) | V | `ACC/fixtures/ChartOfAccountsFixture.ts:114-119, 127`; `git grep "4\.3\.5"` em 19 branches |
| C14 | `postEntry` exige `canPost`; conciliar exige `canReconcile` | V | `ACC/services/PostingService.ts:379-381`; `ACC/policies/AccountingPolicy.ts:18, 31` |
| C15 | O pagamento misto grava na linha de cartão `cardBrand`, `cardInstallments`, `nsu`, `authCode` e `acquirerRef`, todos opcionais, e lança o bruto: D conta do cartão / C `1.1.2.01`. Cancelar a linha estorna só ela. `/api/sales/pay` com cartão passa a criar uma linha | I (BRIEF do misto §2.3, §2.4, §2.7, §2.9, §4) | `origin/dev/brief-pagamento-misto` |
| C16 | A tela de contabilidade já tem a aba `conciliacao` | V | `my-app/features/accounting/AccountingView.tsx:85` |
| C17 | Todo estorno é um lançamento com `sourceType = 'reversal'` e `sourceId` = id do lançamento original (só o de encerramento herda o tipo). Quem procura "partidas de `sale.refund`" pelo tipo não acha o estorno delas | V | `ACC/services/PostingService.ts:659, 698-699` |
| C18 | **Devolver venda paga em cartão não é barrado** e não toca a conta do cartão (`sale.returned`: D `3.2` / C `1.1.2.01`). A guarda só barra pacote. `pendenteEm` (dinheiro "ainda não chegou", por prazo estimado) não tem chamador fora do próprio serviço; o recebimento não liquidado é anulado no subrazão do Simples | V (busca por `pendenteEm` e `anularNaoLiquidado` em `server/src`) | `ACC/services/bridges/SaleReturnGuard.ts:9-10, 28-36`; `server/src/features/sales/services/SalesCancellationService.ts:79`; `ACC/services/bridges/ReceitaFiscalRecebimentoBridge.ts:81` |

**Correções ao PRE-ADR, lidas aqui.**

1. "`1.1.2.02` como conta de controle": a folha varia com o caminho e com a unidade (C3). A agenda guarda a folha que
   cada pagamento debitou de fato e baixa nela.
2. "O prazo do perfil fiscal vira reserva para unidade sem adquirente" no fluxo de caixa: hoje o fluxo não projeta
   cartão (C9). Unidade sem agenda segue como hoje; não se cria projeção nova por prazo fixo.
3. Estados da parcela: `CONFIRMED` e `DISPUTED` saem. Taxa confirmada é campo (`feeCents`), não estado; contestação é
   uma linha negativa na agenda (§2.6). Motivo: um mecanismo só para tudo o que mexe na conta.
4. Taxa por parcela, não por transação: o extrato pode trazer as parcelas em arquivos diferentes. `sourceId` do
   lançamento da taxa é a parcela.
5. E9b ("venda em cartão cujo dinheiro ainda não chegou fica barrada"): a barreira não existe (C18); o PRE-ADR já foi
   corrigido na ponta `7eb31b6cd`. Aqui, quem lê a agenda é o **estorno** do `sale.settled` (§2.3); a devolução não
   precisa, porque não toca a conta do cartão, e o reembolso no cartão entra pela §2.6.

## 2. Desenho

### 2.1 Peças

Tabelas na §4: `CardAcquirer` (maquininha, conta de depósito, taxas, mapeamento do extrato), `CardReceivable` (a
agenda), `AcquirerPayout` (o repasse) e `AcquirerStatement` com as linhas (o extrato).

- **A agenda tem uma linha por parcela**, com `kind`: `SALE` (linha de pagamento da venda), `LEGACY_SALE` (venda
  antiga em cartão, com `sale.settled`), `RECEIPT` (recibo de título em cartão), `OPENING` (saldo inicial) e
  `ADJUSTMENT` (partida de outro nó na conta do cartão: contestação, reembolso no cartão e os estornos deles). Só
  `ADJUSTMENT` pode ser negativa.
- **Contas:** taxa em `acquirerFeeExpenseAccountId` (padrão `4.6`); desconto de antecipação em
  `anticipationDiscountAccountId` (padrão `4.3.5 Desconto na Antecipação de Recebíveis`, conta nova do plano padrão).
- **Costura:** rota → controller → serviço → repositório → Prisma, com policy. Nada entra em `DynamicTableService`,
  `RuleContext` ou `RulePlugin` (Contrato §2.1). A agenda nasce por ponte depois do commit, com passe de retomada.
  **Não se guarda número de cartão, validade, código de segurança nem nome do portador.**

**Amarre (vale depois de cada passo).** Por conta do cartão:
`saldo do razão = Σ (grossCents − taxa lançada) das linhas OPEN e SETTLING, ajustes com o seu sinal, + "sem agenda"`.
"Sem agenda" é o que a agenda não explica: venda anterior ao início, saldo antigo e lançamento manual. A tela mostra o
valor e o link para o razão. Numa unidade que ligou a agenda com a conta zerada, "sem agenda" é exatamente 0.

### 2.2 Maquininha, taxas e início da agenda

- Tabela de taxas: faixas `{ brand | '*', modality, installmentsFrom, installmentsTo, mdrBp, settlementDays }`. Não pode
  haver duas faixas para a mesma bandeira, modalidade e parcela. Bandeira sem faixa usa a faixa `'*'`.
- **Taxa esperada da parcela** = `grossCents × mdrBp / 10000`, em inteiro, arredondando meio centavo para cima.
  Fica gravada na linha com o `mdrBp` usado. **Mudar a tabela não mexe em linha já criada** (borda "taxa que mudou").
  Há a ação "recalcular o esperado desde uma data", que só alcança linha sem taxa confirmada.
- **Data esperada** da parcela `k` = data do pagamento + `settlementDays` + 30 × (k − 1) dias corridos. É estimativa; a
  data real vem do repasse.
- **Início da agenda:** `cardAgendaStartDate` na configuração da unidade, gravado uma vez ("ligar a agenda", só dono,
  data ≤ hoje). Pagamento em cartão com data anterior fica fora da agenda. Arquivar maquininha: só sem linha `OPEN`
  ou `SETTLING`; não há apagar.

### 2.3 Agenda: como nasce e como morre

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Gatilho | depois que a linha de pagamento vira `POSTED` (misto §2.2, passo 4), o serviço do misto chama a ponte `SaleCardReceivableBridge`. Falha da ponte não falha o pagamento | não |
| 2. Uma transação | relê a linha de pagamento: `POSTED`, cartão, data ≥ início da agenda. Lê o lançamento dela e pega a folha debitada (`controlAccountId`). Resolve a maquininha: `acquirerRef` válido → ela; ausente e a unidade tem **uma** ativa → ela; senão `acquirerId` nulo. Cria as N linhas | não: sem maquininha a linha nasce assim mesmo, com taxa esperada 0 |
| 3. Retomada | o passe `reconcileCardReceivables` cria o que faltou (pagamento `POSTED` em cartão, depois do início, sem linha) | — |

- **Parcelas:** `cardInstallments` (padrão 1). Valor = bruto ÷ N, com os centavos que sobram na **primeira**. A chave
  única `(kind, sourceId, installmentNo)` impede criar duas vezes.
- **Sem maquininha ou sem bandeira:** a linha aparece no filtro "falta completar". O operador completa (maquininha,
  bandeira, parcelas, NSU, autorização) enquanto **todas** as linhas daquele pagamento estão `OPEN` e sem taxa
  confirmada; mudar o número de parcelas apaga e recria as linhas na mesma transação.
- **Cancelar o pagamento** (misto §2.7): dentro da transação do passo 2 de lá, o serviço chama a porta
  `CardReceivablePort.onPaymentCancelling(tx, paymentId)`. Se alguma linha está `SETTLING` ou `SETTLED` → 409
  `PAYMENT_HAS_CARD_SETTLEMENT`. Se alguma tem taxa confirmada → 409 `PAYMENT_HAS_CARD_FEE` ("desfaça a confirmação da
  taxa"). Senão, todas vão a `CANCELLED` na mesma transação. A checagem e a escrita ficam juntas: um repasse que
  dispute a mesma linha ao mesmo tempo perde ou ganha inteiro (§2.4, passo 2).
- **Venda em dinheiro marcada como cartão** (borda): a parcela nunca aparece em extrato nem em depósito. Passados 5
  dias da data esperada, entra no filtro "vencidas sem repasse", com o valor. O conserto é cancelar a linha de
  pagamento e registrar em dinheiro; a agenda acompanha pelo item acima. O contrário (cartão marcado como dinheiro)
  aparece como venda do extrato sem par (§2.5).
- **Recibo de título em cartão** (`RECEIPT`): mesma regra, uma parcela, pela mesma ponte chamada no fecho do recibo, e
  `cancelReceipt` chama a mesma porta. Só existe depois do VP-0.4 (C10).
- **Venda antiga em cartão** (`LEGACY_SALE`): `sale.settled` em cartão com data ≥ início da agenda ganha uma linha (uma
  parcela, sem bandeira nem NSU, completável), pela `SaleSettlementBridge` e pelo mesmo passe. Venda nova em cartão não
  passa mais por aí (C15); a linha cobre quem liga a agenda com data passada.
- **Estorno do `sale.settled`** (cancelamento de venda antiga, C1). Quem recusa antes é o plugin (C2). A ponte e o
  reprocessamento rodam depois do commit e não podem recusar. Por isso, numa transação, levam as linhas `OPEN` e sem
  taxa da venda a `CANCELLED`, contando; só então estornam. **Se a conta não fecha** (linha com taxa, `SETTLING` ou
  `SETTLED`), não estornam o `sale.settled` e gravam a pendência `CARD_SALE_REVERSAL_BLOCKED`, com alerta: o dinheiro
  já veio ou a taxa já foi lançada; o cliente fica credor em `1.1.2.01` e recebe por reembolso (§2.6). Queda entre
  marcar e estornar: o reprocessamento acha as linhas `CANCELLED` e estorna. Venda anterior ao início não tem linha:
  o estorno segue como hoje e o valor sai do "sem agenda".
- **Devolver a venda** não mexe na agenda nem na conta do cartão (C18).
- **Saldo inicial** (`OPENING`): o operador lança linhas que explicam o saldo anterior (maquininha, valor, data
  esperada). Não gera lançamento. Recusa se a soma passar do "sem agenda" daquela conta (400
  `OPENING_EXCEEDS_UNEXPLAINED`). É conferência antes de gravar, não trava: se o razão mudar depois, o "sem agenda" fica
  negativo e a tela mostra. Linha `OPENING` ainda `OPEN` pode ser cancelada pelo operador.

### 2.4 Repasse: ordem, trava e queda no meio

O operador escolhe as linhas que um depósito paga e informa o líquido. Vale para parcela única, para **várias vendas
num depósito só** (borda "o adquirente junta") e para antecipação.

`aberto = Σ (grossCents − taxa confirmada)` das linhas escolhidas ·
`resto = aberto − líquido − desconto − Σ ajustes`

| `resto` | Leitura | Condição |
|---|---|---|
| 0 | fecha | — |
| > 0 | é a taxa que ainda não estava confirmada | exige ao menos uma linha `SALE`/`RECEIPT`/`OPENING` sem taxa; rateia por bruto, centavos na última; `feeSource = PAYOUT`. Sem linha assim → 400 `PAYOUT_DOES_NOT_CLOSE`, com o valor |
| < 0 | taxa devolvida pela adquirente | só com linha `ADJUSTMENT` negativa no repasse e até a soma das taxas confirmadas dos pagamentos contestados. Senão → 400 `PAYOUT_DOES_NOT_CLOSE` |

Lançamento único `acquirer.payout` / id do repasse, datado no depósito: **D banco (líquido) · D taxa (resto) · D desconto
de antecipação · D ajustes / C conta do cartão (aberto)**. Valor negativo troca de lado. `ajustes` (até 5) cobre o que a
adquirente desconta junto, como o aluguel da maquininha: conta de resultado escolhida, valor e texto.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | maquininha ativa; linhas da unidade, `OPEN`, da mesma maquininha ou sem maquininha (adotam a do repasse), sem taxa aguardando lançamento (senão 409 `FEE_POSTING_PENDING`); conta de depósito ativa; período da data aberto; a conta fecha (tabela acima); contas de taxa e de desconto resolvidas quando usadas; linha do extrato bancário, se veio, é daquela conta, sem par e de valor igual ao líquido | **sim**: 400, 404, 409. Nada gravado |
| 2. Uma transação | (a) mesma `idempotencyKey` → devolve o repasse; (b) **trava**: `OPEN → SETTLING` em todas as linhas, só se o número de linhas trocadas = número pedido; (c) grava a taxa rateada; (d) cria o repasse `PENDING` com todos os valores do lançamento; (e) auditoria | **sim**: é a checagem que vale. Falhou → 409 `RECEIVABLE_NOT_OPEN`, nada muda |
| 3. Depois do commit | `postEntry`. Repasse de líquido 0, resto 0 e sem ajuste não lança (só compensa linhas) | não recusa para sempre |
| 4. Fecho | `PENDING → POSTED` (condicional), linhas `SETTLING → SETTLED`; tenta casar a linha do extrato bancário (falha não desfaz nada: a conciliação de hoje casa depois, C4) | não |

- **Queda entre o 2 e o 4:** o passe `reconcileAcquirerPayouts` procura o lançamento (`findEntryBySource`) antes de lançar
  e de novo se o período recusar, porque o `postEntry` confere o mês antes de procurar (PRE-ADR §3.3). Achou: fecha o
  repasse, mesmo com o mês fechado. **Mês fechou e não há lançamento:** fica `PENDING`, na bandeja com alerta (C11); o
  contador reabre, ou o dono cancela. Cancelar `PENDING` faz a mesma procura: só sem lançamento solta as linhas direto.
- **Dois repasses com a mesma linha ao mesmo tempo:** os dois passam no passo 1; só um passa no 2(b).
- **Cancelar repasse:** passo 1 recusa se o lançamento está conciliado (409 `PAYOUT_RECONCILED`, C5). Transação:
  `POSTED → CANCELLING`. Depois do commit: `reverseEntry` com data de hoje. Fecho: linhas voltam a `OPEN`, a taxa que
  veio do repasse volta a nula, `CANCELLED`. O passe retoma `CANCELLING`.
- **Sem extrato da adquirente** o repasse é o único caminho, e a taxa é lançada na data do depósito (PRE-ADR §4).
  **Antecipação** é um repasse com `discountCents > 0`; sem conta resolvida → 400 `anticipation_account_not_configured`.

### 2.5 Extrato da adquirente (F-DN-3 a, F-DN-4 a)

- **Mapeamento por maquininha**, salvo uma vez: formato (`csv` ou `xlsx`), linha do cabeçalho, formato de data,
  separador decimal, tipo do arquivo (`SALES`, `PAYOUTS` ou `MIXED`, este com a coluna de tipo e o de-para dos valores)
  e as colunas de NSU, autorização, bandeira, parcela, data da venda, data do repasse, bruto, taxa e líquido. Bruto é
  obrigatório; taxa ou líquido, um dos dois. **Não há campo para número de cartão nem para nome do portador, e coluna
  não mapeada não é gravada** (Lei 13.709/2018, art. 6º III; dossiê). O arquivo não é guardado: só o `sha256`.
- **Prévia** (`dryRun`): devolve contagem, as 20 primeiras linhas lidas e as somas de bruto, taxa e líquido. Nada é
  gravado. Trocar o mapeamento exige prévia antes da importação seguinte.
- **Importar:** linha com data ou valor ilegível → o arquivo inteiro é recusado (400, com número da linha e motivo, até
  20). Linha sem bruto e sem líquido (rodapé, total) é ignorada e contada. Teto: 5 MB e 10.000 linhas (400 acima).
- **Mesmo arquivo de novo** (borda): `sha256` igual → 200 com `created: false` e nenhuma linha nova.
- **Arquivos que se sobrepõem** (borda): cada linha tem `lineKey` = hash de (tipo, NSU, autorização, parcela, datas,
  bruto, taxa, líquido, ordem entre linhas idênticas do arquivo). Linha com `lineKey` já gravado é pulada e contada.
- **Casamento exato:** maquininha + NSU + parcela, com bruto igual. Acontece na importação, sem clique. Se o arquivo
  traz todas as parcelas de um NSU e a soma bate com o pagamento, a agenda adota o bruto por parcela do extrato.
- **Sem NSU, ou sem par exato:** o sistema **sugere** linhas `OPEN` da mesma maquininha, bruto igual, data da venda a
  ±1 dia, mesma bandeira quando as duas têm. Nunca confirma sozinho, nem com um candidato só. Confirmar grava o NSU do
  extrato na agenda.
- **Taxa:** ao casar uma linha de venda, na mesma transação: linha do extrato `UNMATCHED → MATCHED`; linha da agenda
  recebe `feeCents`, só se ainda era nula e `OPEN`. Depois do commit: `acquirer.fee` / `<id da parcela>:<feeSeq>`,
  **D taxa / C conta do cartão**, datado na venda (competência: Lei 6.404/1976, art. 177). Taxa 0 não lança. O passe
  `reconcileCardFees` lança o que ficou sem `feeEntryId`.
- **Mês da venda fechado:** a linha do extrato não casa e fica com `blockReason = PERIOD_CLOSED`. O operador confirma
  escolhendo uma data aberta. Nada muda de data sozinho.
- **Desfazer a confirmação da taxa:** só em linha `OPEN`. Transação: `feeCents` volta a nulo, `feeSeq += 1`, guarda o
  lançamento a estornar; a linha do extrato volta a `UNMATCHED`. Depois: `reverseEntry` com data de hoje.
- **Cobrada × contratada:** por parcela, `feeCents − expectedFeeCents`. Até 1 centavo é `ROUNDING`; acima, `DIVERGENT`.
  O relatório soma por maquininha e mês. Não lança nada.
- **Repasse proposto:** linhas de repasse e de antecipação casadas, agrupadas por data de repasse, viram proposta com
  as parcelas, o líquido e o desconto. Uma pessoa confirma; o que lança é o §2.4.
- **Sem par:** venda do extrato sem linha na agenda, contestação e cancelamento sem linha `ADJUSTMENT`, e ajuste
  avulso ficam `UNMATCHED`, com o valor, até alguém tratar ou marcar `IGNORED` com motivo.
  Apagar extrato: só sem linha `MATCHED` (409 `STATEMENT_HAS_MATCHES`).

### 2.6 Contestação, reembolso no cartão e os estornos deles (F-CA-1 b)

A contestação de cartão credita **sempre** a conta do cartão, pelo bruto; o operador não escolhe (estorno §2.4, 400
`DISPUTE_CARD_ACCOUNT_IS_FIXED`). A agenda baixa esse valor quando a maquininha desconta, no repasse ou no banco.

**Toda partida na conta do cartão destas origens ganha uma linha `ADJUSTMENT`**, com o sinal da partida (crédito →
negativa; débito → positiva), única por partida:

- lançamento `payment.dispute.opened`, `payment.dispute.won` ou `sale.refund`;
- lançamento `reversal` cujo original tem um desses tipos (contestação registrada por engano; reembolso cancelado). O
  estorno **não** leva o tipo do original (C17): o passe segue o `sourceId` até o lançamento estornado.

Quem cria é o passe `reconcileCardLedgerMirror`, lendo o razão. A agenda depende só desses três nomes (estorno §4,
"Formato gravado"), não do contrato interno de lá.

- A linha negativa é baixada num repasse: junto com as linhas que a adquirente pagou a menos, ou sozinha, com líquido
  negativo, quando ela debita o banco (§2.4). A positiva (contestação ganha), quando a adquirente devolve.
- **Par que se anula** (uma partida e o estorno dela): o passe compensa os dois sozinho, sem lançamento.
- **Venda sem linha na agenda** (anterior ao início): a contestação cria a linha negativa do mesmo jeito, e o lado
  positivo está em "sem agenda". O operador lança o saldo inicial daquela venda (cabe: a contestação não mexe no "sem
  agenda") e baixa as duas juntas, com líquido 0, se a adquirente ainda não pagou; ou baixa só a negativa contra o
  débito no banco. Até lá a negativa fica na Agenda, aberta, com o valor.
- Linha de contestação ou cancelamento do extrato casa com a linha `ADJUSTMENT` pelo NSU.
- Antes do PR-10 a conta fica credora, e quem avisa é o estorno (pendência `DISPUTE_CARD_ACCOUNT_OPEN`, aos 30 dias).

### 2.7 Fluxo de caixa, permissão e tela

- **Fluxo de caixa projetado:** ganha o tipo `card`. Entra cada linha `OPEN` com data esperada de hoje em diante, pelo
  valor `grossCents − (feeCents ?? expectedFeeCents)`. Linha vencida fica fora, como o título vencido (C9), e aparece em
  "vencidas sem repasse". Unidade sem agenda: relatório igual ao de hoje.
- **Permissão:** família nova `card-acquirers`, **só dono** em `tenantMemberGate.ts`. A policy ganha
  `canConfigureAcquirer` (hoje responde como `canManage`) e `canOperateCardReceivables` (hoje, `canReconcile`). O PR-11
  abre a família ao funcionário com `accounting.reconcile`, depois do `UT-3`; cadastro de maquininha, taxas e início da
  agenda ficam só com o dono. Erro de regra é 400 ou 409; sem permissão, 403; id de outra unidade, 404. **Nunca 401.**
- **Multiunidade:** maquininha, agenda, extrato e repasse são da unidade. Repasse com linha de outra unidade → 404.
- **Tela:** aba nova **Cartões** em `AccountingView` (`?tab=cartoes`), com quatro partes: Maquininhas, Agenda, Repasses
  e Extratos. Cada parte tem os quatro estados: vazio (com o próximo passo: "cadastre a maquininha", "ligue a agenda"),
  carregando, erro com "tentar de novo" e sem permissão. O modal de pagamento da venda (tela do misto) ganha a escolha
  da maquininha quando a unidade tem mais de uma. Textos no namespace `accounting`, em pt e en.

## 3. Simulação dos lançamentos

Maquininha A: débito 1,39 % em 1 dia; crédito à vista 2,99 % em 30 dias; crédito em 2 a 6 vezes 3,49 %, primeira parcela em 30 dias. "Cartão" = conta
do cartão; "Banco" = a folha da conta de depósito. V1 = R$ 300,00 no crédito em 3× (01/03); V2 = R$ 80,00 no débito
(01/03); V3 = R$ 200,00 no crédito à vista (02/03).

| # | Data | Fato | Lançamento | Cartão | Agenda (Σ aberto) |
|---|---|---|---|---|---|
| 1 | 01/03 | V1 paga | `sale.payment`: D Cartão 300,00 / C `1.1.2.01` 300,00 | 300,00 | 3 × 100,00 = 300,00 |
| 2 | 01/03 | V2 paga | D Cartão 80,00 / C `1.1.2.01` 80,00 | 380,00 | 380,00 |
| 3 | 02/03 | V3 paga | D Cartão 200,00 / C `1.1.2.01` 200,00 | 580,00 | 580,00 |
| 4 | 02/03 | extrato confirma as taxas: V1 3 × 3,49; V2 1,11; V3 5,98 | 5 × `acquirer.fee`: D `4.6` / C Cartão, total 17,56, datados na venda | 562,44 | 289,53 + 78,89 + 194,02 = 562,44 |
| 5 | 02/03 | repasse de V2 | `acquirer.payout`: D Banco 78,89 / C Cartão 78,89 | 483,55 | 483,55 |
| 6 | 20/03 | **contestação** de V3, ainda não repassada (estorno, S3) | `payment.dispute.opened`: D `1.1.2.04` 200,00 / C Cartão 200,00 → linha `ADJUSTMENT` −200,00 | 283,55 | 289,53 + 194,02 − 200,00 = 283,55 |
| 7 | 21/03 | a adquirente cancela V3 e devolve a taxa: repasse de líquido 0 com V3 e o ajuste. aberto = −5,98; resto = −5,98 | D Cartão 5,98 / C `4.6` 5,98 | 289,53 | 289,53 |
| 8 | 31/03 | repasse da 1ª parcela de V1 | D Banco 96,51 / C Cartão 96,51 | 193,02 | 193,02 |
| 9 | 05/04 | **antecipação** das parcelas 2 e 3, desconto de 4,00 | D Banco 189,02 · D `4.3.5` 4,00 / C Cartão 193,02 | **0,00** | **0,00** |
| 10 | 10/04 | contestação **perdida** (estorno): V3 volta a dever | `payment.dispute.lost`: D `1.1.2.01` 200,00 / C `1.1.2.04` 200,00 | 0,00 | 0,00 |

Conferência: débitos na conta 580,00 + 5,98 = 585,98; créditos 17,56 + 78,89 + 200,00 + 96,51 + 193,02 = 585,98.
Contas de passagem no fim: Cartão 0,00 e `1.1.2.04` 0,00 (200,00 − 200,00). Os 580,00 viraram Banco 364,42, taxa
(`4.6`) 11,58, desconto (`4.3.5`) 4,00 e, de novo a receber do cliente de V3 (`1.1.2.01`), 200,00.

**Variantes**

| # | Caso | Lançamento | Cartão depois |
|---|---|---|---|
| B | Sem extrato da adquirente: V2 (80,00, sem taxa confirmada), depósito de 78,89. resto = 1,11 | D Banco 78,89 · D `4.6` 1,11 / C Cartão 80,00, na data do depósito | 0,00 |
| C1 | Contestação de venda **já repassada**, descontada do repasse seguinte, com devolução da taxa. V4 = 100,00 no débito (taxa 1,39, repassada 98,61). Contestação: C Cartão 100,00 (saldo −100,00). V5 = 150,00 no débito (taxa 2,09; aberto 147,91). Depósito de 49,30. aberto = 47,91; resto = −1,39 | D Banco 49,30 / C `4.6` 1,39 / C Cartão 47,91 | 0,00 |
| C2 | O mesmo, e a adquirente **fica com a taxa**: depósito de 47,91. resto = 0 | D Banco 47,91 / C Cartão 47,91 | 0,00 |
| D | Contestação já repassada, **debitada no banco**: linha de −194,02 no extrato bancário. Repasse só com o ajuste de −200,00, líquido −194,02. resto = −5,98 | D Cartão 200,00 / C Banco 194,02 / C `4.6` 5,98 | 0,00 |
| E | Aluguel da maquininha de 59,90 descontado de um repasse de 3 parcelas (aberto 289,53): depósito de 229,63, ajuste 59,90 em `4.1` | D Banco 229,63 · D `4.1` 59,90 / C Cartão 289,53 | 0,00 |
| F | Venda em dinheiro marcada como cartão (80,00): cancela a linha de pagamento | misto: D `1.1.2.01` 80,00 / C Cartão 80,00; a linha da agenda vai a `CANCELLED` | 0,00 |
| G | Venda desfeita **na maquininha** depois da 1ª parcela repassada (V1; conta em 193,02). Devolução: D `3.2` 300,00 / C `1.1.2.01` 300,00. Reembolso no cartão: D `1.1.2.01` 300,00 / C Cartão 300,00 (conta −106,98; ajuste −300,00). A adquirente cancela as 2 parcelas, devolve a taxa e debita 96,51 do banco. aberto = −106,98; resto = −10,47 | D Cartão 106,98 / C Banco 96,51 / C `4.6` 10,47 | 0,00 (e `1.1.2.01` 0,00) |
| H | Cancelar o pagamento de V1. Antes da taxa: linhas `CANCELLED` e estorno D `1.1.2.01` 300,00 / C Cartão 300,00. Com a taxa confirmada (conta em 289,53): 409; desfaz a taxa (D Cartão 10,47 / C `4.6` 10,47; conta 300,00) e cancela. Depois da 1ª parcela repassada: 409, e o caminho é a variante G | conforme o caso | 0,00 · 0,00 · 193,02 |
| I | Contestação de 200,00 já repassada e **ganha** (sem taxa): abertura C Cartão 200,00 (ajuste −200,00) · débito no banco, repasse de líquido −200,00 · ganho D Cartão 200,00 / C `1.1.2.04` 200,00 (ajuste +200,00) · a adquirente devolve, repasse de líquido 200,00 | D Cartão 200,00 / C Banco 200,00 · D Banco 200,00 / C Cartão 200,00 | −200,00 → 0,00 → 200,00 → 0,00; `1.1.2.04` 0,00 |

## 4. Contratos (esboço em Prisma e Zod)

```prisma
model CardAcquirer {
  id String @id @default(cuid()); userId String; unitId String
  label String; settlementBankAccountId String      // BankAccount (TESOURARIA), ACTIVE, tipo BANK ou PROVIDER
  feeTableJson String; columnMapJson String?; columnMapPreviewedAt DateTime?
  status String @default("ACTIVE")                  // ACTIVE | ARCHIVED
  @@unique([userId, unitId, label])
}
model CardReceivable {                               // uma linha por parcela; só acrescenta
  id String @id @default(cuid()); userId String; unitId String; acquirerId String?
  kind String                                        // SALE | LEGACY_SALE | RECEIPT | OPENING | ADJUSTMENT
  sourceId String?                                   // id do pagamento, da venda, do recibo ou da partida; null
  installmentNo Int @default(1); installments Int @default(1)
  controlAccountId String                            // a folha debitada pelo pagamento
  brand String?; modality String?                    // DEBIT | CREDIT
  nsu String?; authCode String?
  saleDate DateTime; expectedDate DateTime
  grossCents BigInt                                  // > 0; ADJUSTMENT: ≠ 0, com sinal
  expectedFeeCents BigInt @default(0); expectedMdrBp Int?
  feeCents BigInt?; feeSource String?                // STATEMENT | PAYOUT
  feeSeq Int @default(0); feeDate DateTime?; feeEntryId String?; feeUndoEntryId String?
  status String @default("OPEN")                     // OPEN | SETTLING | SETTLED | CANCELLED
  payoutId String?; createdAt DateTime @default(now())
  @@unique([userId, unitId, kind, sourceId, installmentNo])
  @@index([userId, unitId, status, expectedDate]); @@index([userId, unitId, acquirerId, nsu])
}
model AcquirerPayout {
  id String @id @default(cuid()); userId String; unitId String; acquirerId String; bankAccountId String
  date DateTime; netCents BigInt; feeCents BigInt; discountCents BigInt @default(0)   // net e fee com sinal
  adjustmentsJson String?; idempotencyKey String; bankStatementLineId String?
  status String                                      // PENDING | POSTED | CANCELLING | CANCELLED
  entryId String?; reversalEntryId String?; cancelReason String?; createdById String?
  @@unique([userId, unitId, idempotencyKey])
}
model AcquirerStatement {
  id String @id @default(cuid()); userId String; unitId String; acquirerId String
  sha256 String; periodStart DateTime?; periodEnd DateTime?; lineCount Int; skippedCount Int; ignoredCount Int
  @@unique([userId, unitId, sha256])
}
model AcquirerStatementLine {
  id String @id @default(cuid()); userId String; unitId String; acquirerId String; statementId String
  kind String                                        // SALE | PAYOUT | ANTICIPATION | CHARGEBACK | CANCELLATION | ADJUSTMENT
  nsu String?; authCode String?; brand String?; installmentNo Int?
  grossCents BigInt; feeCents BigInt; netCents BigInt; saleDate DateTime?; payoutDate DateTime?
  lineKey String; cardReceivableId String?; blockReason String?; ignoreReason String?
  status String @default("UNMATCHED")                // UNMATCHED | MATCHED | IGNORED
  @@unique([userId, unitId, acquirerId, lineKey])
}
// AccountingScopeSettings ganha, anuláveis: cardAgendaStartDate, acquirerFeeExpenseAccountId,
// anticipationDiscountAccountId
```

```ts
const Cents = z.string().regex(/^\d{1,13}$/);            // centavos, texto; nunca número com vírgula
const SignedCents = z.string().regex(/^-?\d{1,13}$/);
const FeeBand = z.object({ brand: z.string().min(1).max(30), modality: z.enum(['DEBIT', 'CREDIT']),
  installmentsFrom: z.number().int().min(1).max(24), installmentsTo: z.number().int().min(1).max(24),
  mdrBp: z.number().int().min(0).max(3000), settlementDays: z.number().int().min(0).max(60) }).strict();
export const CardAcquirerCreate = z.object({ label: z.string().min(1).max(60), settlementBankAccountId: z.string(),
  feeTable: z.array(FeeBand).min(1).max(60) }).strict();   // refine: faixas sem sobreposição; DEBIT só 1 parcela
export const CardReceivableComplete = z.object({ acquirerId: z.string(), brand: z.string().max(30), nsu: z.string().max(40),
  installments: z.number().int().min(1).max(24), authCode: z.string().max(40) }).partial().strict();
export const OpeningCreate = z.object({ acquirerId: z.string(), controlAccountId: z.string(), grossCents: Cents,
  expectedDate: DateOnly, memo: z.string().max(120).optional() }).strict();
export const PayoutCreate = z.object({ acquirerId: z.string(), date: DateOnly, netCents: SignedCents,
  discountCents: Cents.default('0'), receivableIds: z.array(z.string()).min(1).max(500),
  adjustments: z.array(z.object({ accountId: z.string(), amountCents: SignedCents, memo: z.string().min(3).max(120) })
    .strict()).max(5).default([]),
  bankAccountId: z.string().optional(), bankStatementLineId: z.string().optional(),
  idempotencyKey: z.string().uuid() }).strict();
export const ColumnMap = z.object({ format: z.enum(['csv', 'xlsx']), headerRow: z.number().int().min(1).max(50),
  dateFormat: z.enum(['DD/MM/YYYY', 'YYYY-MM-DD', 'DD/MM/YY']), decimal: z.enum([',', '.']),
  fileKind: z.enum(['SALES', 'PAYOUTS', 'MIXED']),
  columns: z.object({ gross: z.string(), fee: z.string().optional(), net: z.string().optional(),
    nsu: z.string().optional(), authCode: z.string().optional(), brand: z.string().optional(),
    installmentNo: z.string().optional(), saleDate: z.string().optional(), payoutDate: z.string().optional(),
    kind: z.string().optional() }).strict(),                  // refine: fee ou net; MIXED exige kind e kindValues
  kindValues: z.record(z.string(), StatementLineKind).optional() }).strict();
// de um ou dois campos, todos .strict(): AgendaStart { startDate } · PayoutCancel { reason: 3..200 } ·
// StatementLineConfirm { cardReceivableId, feeDate? } · StatementLineIgnore { reason: 3..200 }
```

Rotas (todas sob `/api/card-acquirers`): `GET|POST /`, `PUT /:id`, `POST /:id/archive`, `POST /agenda/start`,
`GET /receivables` (filtros: estado, maquininha, `incomplete`, `overdue`; página de 50), `GET /tie-out`,
`POST /receivables/opening`, `PUT /receivables/:id/card`, `POST /receivables/recalc-expected`,
`POST /receivables/:id/fee/undo`, `GET|POST /payouts`, `POST /payouts/:id/cancel`, `PUT /:id/column-map`,
`POST /:id/statements` (arquivo; `?dryRun=1`), `GET /statements/:sid/lines`, `GET /statement-lines/:lid/suggestions`,
`POST /statement-lines/:lid/confirm`, `POST /statement-lines/:lid/ignore`, `GET /statements/:sid/payout-proposals`,
`DELETE /statements/:sid`, `GET /fee-divergence?month=`.

**Bordas dos contratos**

| Borda | Resposta |
|---|---|
| Dado antigo | pagamento em cartão anterior ao início da agenda não ganha linha; o saldo dele é "sem agenda". Venda antiga (`sale.settled`) do início em diante ganha `LEGACY_SALE`. Linha sem `acquirerId`, sem bandeira ou sem NSU é válida |
| Repetição | criar repasse: `idempotencyKey`. Importar: `sha256` e `lineKey`. Confirmar linha já `MATCHED` com a mesma parcela → 200 sem efeito; com outra → 409 `LINE_ALREADY_MATCHED`. Ligar a agenda de novo → 400 `agenda_already_started` |
| Concorrência | linha da agenda: troca de estado contada (§2.4). Taxa: só grava com `feeCents` nulo. Resto de execução anterior (`PENDING`, `CANCELLING`, taxa sem lançamento): o passe conclui; quem chega depois recebe 409 e recarrega |
| Uso errado | campo a mais → 400 (`.strict()`); id de outra unidade ou inexistente → 404; valor que não é centavo inteiro → 400; maquininha arquivada em repasse novo → 400 `acquirer_archived` |
| Quem pode | cadastro, taxas, mapeamento e início: `canConfigureAcquirer`. O resto: `canOperateCardReceivables`, e `canPost` no que lança (C14) |
| Contagem e limite | repasse: até 500 linhas e 5 ajustes; arquivo: 5 MB e 10.000 linhas; tabela: 60 faixas. Todos **recusam** (400). "Vencida" (5 dias) e `ROUNDING` (1 centavo) só classificam |
| Efeito ao lado | `SalePaymentService` e `ReceivableService` chamam a ponte e a porta; `CashForecastReportService` lê a agenda; a conciliação bancária casa a perna do banco |
| Formato gravado | `sourceType`: `acquirer.fee` (`sourceId` = `<id da parcela>:<feeSeq>`) e `acquirer.payout` (`sourceId` = id do repasse). Pendências: `acquirer.payout`, `acquirer.payout.cancel`, `acquirer.fee`, `CARD_SALE_REVERSAL_BLOCKED` |

## 5. Checklist numerado

Cada item vira um commit com o id no título.

#### PR-0 — contrato
- **CA-0.1** Migração única, aditiva, com prólogo defensivo (SQLite não desfaz pela metade): as cinco tabelas da §4 e
  as três colunas anuláveis em `AccountingScopeSettings`. Rodar duas vezes dá o mesmo banco.
- **CA-0.2** `ACC/models/CardAcquirer.model.ts`: tipos, estados, códigos de erro e os `sourceType` novos.
- **CA-0.3** DTOs Zod `.strict()` da §4 e o snapshot de shape, inserindo sem reordenar.
- **CA-0.4** `4.3.5 Desconto na Antecipação de Recebíveis` (despesa, aceita lançamento) em `CANONICAL_ACCOUNTS`, logo
  depois de `4.3.4`. Teste que prende a seção de DRE em que ela cai (despesa financeira, como as irmãs). As duas
  contas entram em `AccountingScopeSettingsDto`; a data não: com contador ativo esse PUT dá 409, e quem liga é o dono.
#### PR-1 — maquininha, taxas e início (servidor)
- **CA-1.1** Repositório e `CardAcquirerService`: criar, editar (rótulo, conta de depósito, tabela), arquivar.
- **CA-1.2** `server/src/lib/cardFees.ts`, puro: achar a faixa, taxa esperada (inteiro, meio centavo para cima), data
  esperada, divisão em parcelas (centavos na primeira).
- **CA-1.3** `POST /agenda/start`: único caminho que grava `cardAgendaStartDate`, uma vez, por troca condicional (nulo → data).
- **CA-1.4** Resolvedor das contas de taxa e de desconto: campo da configuração; vazio → a conta do código padrão, só
  se nome e natureza batem (C12); senão 400 `acquirer_fee_account_not_configured` ou
  `anticipation_account_not_configured`. Reusa o resolvedor por configuração do TS-5, se já estiver na `main`.
- **CA-1.5** Controller, rotas, factory, OpenAPI (guarda de contagem de caminhos), entrada `dono('card-acquirers')` no
  gate, métodos novos da policy (§2.7) e os eventos `card_acquirer.created`, `.updated`, `.archived` e
  `card_agenda.started` na allowlist do `auditCanonical.ts` (ids, contagens e datas; nunca NSU nem valor).
#### PR-2 — agenda (servidor)
- **CA-2.1** Repositório e `CardReceivableService.createForSalePayment` (§2.3, passo 2), lendo a folha debitada no
  lançamento do pagamento.
- **CA-2.2** Ponte `SaleCardReceivableBridge`, chamada pelo `SalePaymentService` depois do `POSTED`, sem falhar o
  pagamento; passe `reconcileCardReceivables` no job.
- **CA-2.3** Porta `CardReceivablePort.onPaymentCancelling(tx, paymentId)` e a chamada dentro da transação do
  cancelamento de linha do misto (§2.3). O passe trata a sobra: linha `OPEN` de pagamento `CANCELLED` → `CANCELLED`;
  linha não `OPEN` de pagamento `CANCELLED` → pendência com alerta.
- **CA-2.4** `GET /receivables` (página de 50, filtros) e `GET /tie-out` (razão, agenda e "sem agenda", por conta do
  cartão), com **uma** leitura de saldo para todas as contas.
#### PR-3 — saldo inicial, venda antiga e correções da agenda (servidor)
- **CA-3.1** Linha `OPENING`, com a recusa `OPENING_EXCEEDS_UNEXPLAINED`, e o cancelamento de linha `OPENING` ainda `OPEN`.
- **CA-3.2** `PUT /receivables/:id/card`: completar ou corrigir maquininha, bandeira, parcelas, NSU e autorização,
  recalculando o esperado; trocar parcelas recria as linhas na mesma transação; recusa se alguma linha do pagamento
  não está `OPEN` ou tem taxa (409 `RECEIVABLE_LOCKED`).
- **CA-3.3** `POST /receivables/recalc-expected` (`{ acquirerId, fromDate }`): só linha `OPEN` sem taxa confirmada.
- **CA-3.4** Linha `RECEIPT`: ponte no fecho do recibo em cartão e porta no `cancelReceipt`. **Pré-requisito:** VP-0.4
  na `main`. Se não estiver quando o PR-3 abrir, este item sai sozinho em PR próprio (`PR-3b`), com o mesmo texto.
- **CA-3.5** Linha `LEGACY_SALE`: chamada na `SaleSettlementBridge` e no passe `reconcileCardReceivables` (§2.3).
- **CA-3.6** Estorno do `sale.settled`: `SaleReversalBridge` e `reconcileSaleCancellations` marcam as linhas antes de
  estornar; se a conta não fecha, não estornam e gravam `CARD_SALE_REVERSAL_BLOCKED` (§2.3).
#### PR-4 — repasse e antecipação (servidor)
- **CA-4.1** `AcquirerPayoutService.create` (§2.4), com a conta do `resto` numa função pura testada pelas variantes da §3.
- **CA-4.2** Lançamento `acquirer.payout`, fecho e a tentativa de casar a linha do extrato bancário.
- **CA-4.3** Cancelar repasse (`CANCELLING`, estorno, linhas a `OPEN`); a guarda `SUBLEDGER_OWNED_ENTRY` ganha `acquirer.`.
- **CA-4.4** Passe `reconcileAcquirerPayouts` (`PENDING` e `CANCELLING`), pendências na bandeja e o despacho de
  `acquirer.payout` e `acquirer.payout.cancel` na retomada (C11). Rotas, OpenAPI e os eventos
  `acquirer_payout.created`, `.posted` e `.cancelled` na allowlist.
#### PR-5 — tela: maquininhas e agenda
- **CA-5.1** `my-app/lib/services/cardAcquirers.service.ts`, a aba **Cartões** em `AccountingView`, os quatro estados
  de cada parte e os textos em `pt` e `en` (`accounting.json`).
- **CA-5.2** Parte Maquininhas: lista, criar, editar tabela de taxas, arquivar, ligar a agenda.
- **CA-5.3** Parte Agenda: cabeçalho com o amarre (razão, agenda, "sem agenda" com link para o razão), lista com os
  filtros "falta completar" e "vencidas sem repasse", completar dados do cartão, saldo inicial.
- **CA-5.4** Modal de pagamento da venda: escolha da maquininha quando há mais de uma ativa.
#### PR-6 — tela: repasses
- **CA-6.1** Parte Repasses: lista com estado ("aguardando lançamento" para `PENDING`) e cancelar com motivo.
- **CA-6.2** Novo repasse em três passos: escolher linhas (ou partir de uma linha do extrato bancário) → líquido,
  desconto e ajustes, com o `resto` calculado na tela **e conferido pelo servidor** → confirmar. O erro
  `PAYOUT_DOES_NOT_CLOSE` mostra o valor que falta ou sobra. Textos em `pt` e `en`.
#### PR-7 — extrato: leitura (servidor). Só começa com arquivos reais (I-1)
- **CA-7.1** `server/src/lib/acquirerStatement.ts`, puro: aplica o mapeamento ao resultado de `parseTable`, converte
  valor para centavos **por texto** (nunca `Math.round(x * 100)`), deriva taxa ou líquido, classifica o tipo e calcula o
  `lineKey`.
- **CA-7.2** `PUT /:id/column-map` e a prévia (`dryRun`), que marca `columnMapPreviewedAt`.
- **CA-7.3** Importar: `sha256`, recusa de arquivo com linha ilegível, contagem de puladas e ignoradas, tetos.
- **CA-7.4** Listar linhas, ignorar com motivo, apagar extrato sem casamento. Eventos `acquirer_statement.imported`,
  `.deleted` e `acquirer_statement_line.ignored` na allowlist.
- **CA-7.5** Teste com os arquivos reais, sem dado de cartão, em `ACC/__tests__/fixtures/acquirer/`.
#### PR-8 — extrato: casamento, taxa e divergência (servidor)
- **CA-8.1** Casamento exato na importação e adoção do bruto por parcela (§2.5).
- **CA-8.2** Sugestões e `POST /statement-lines/:lid/confirm`.
- **CA-8.3** Lançamento `acquirer.fee`, `blockReason = PERIOD_CLOSED`, `feeDate` escolhida e o passe
  `reconcileCardFees`.
- **CA-8.4** Desfazer a confirmação da taxa.
- **CA-8.5** `GET /fee-divergence` e `GET /statements/:sid/payout-proposals`.
#### PR-9 — tela: extratos
- **CA-9.1** Assistente: enviar → mapear colunas → prévia → importar, com o resumo (novas, puladas, ignoradas).
- **CA-9.2** Linhas sem par, com valor, sugestões e confirmar; linhas bloqueadas por mês fechado, com escolha de data.
- **CA-9.3** Relatório de taxa cobrada × contratada e as propostas de repasse, que abrem o passo 2 do CA-6.2.
#### PR-10 — fluxo de caixa e espelho do razão (servidor e tela). Depois do `ESTORNO-PAGAMENTO`
- **CA-10.1** `CashForecastReportService`: tipo `card` (§2.7), e a linha na tela do fluxo projetado.
- **CA-10.2** Passe `reconcileCardLedgerMirror`: linha `ADJUSTMENT` por partida das três origens **e dos estornos
  delas**, achados pelo `sourceId` do `reversal` (§2.6, C17); compensação do par que se anula.
- **CA-10.3** Repasse com linha `ADJUSTMENT`: `resto` negativo com o teto da taxa confirmada; líquido negativo.
- **CA-10.4** Linhas `CHARGEBACK` e `CANCELLATION` do extrato casam com a linha `ADJUSTMENT` pelo NSU.
#### PR-11 — abrir ao funcionário. Depois do `UT-3`
- **CA-11.1** A policy responde `canOperateCardReceivables` pela capacidade `accounting.reconcile`, e a família
  `card-acquirers` abre no gate só nas rotas de operação; cadastro, taxas, mapeamento e início seguem só com o dono.

## 6. Testes-guarda que falhariam hoje

Critérios 2 e 21 (hoje não há agenda e a conta fica em 300,00 para sempre), 23, 26 e 37 (não há o que recusar, não há
importação e o fluxo projetado não mostra cartão, C9).

## Critérios de aceite (DoR)

#### Maquininha e agenda
1. **Dado** o dono e uma conta de banco ativa, **quando** cria a maquininha "A" com a tabela da §3, **então** ela é
   listada; **e quando** envia duas faixas para a mesma bandeira, modalidade e parcela, **então** 400
   `fee_table_overlap` e nada é gravado — *Verificação:* `*.acceptance.test.ts`
2. **Dado** a agenda ligada em 01/03 e uma venda de R$ 300,00 paga no crédito em 3× em 01/03 pela maquininha "A",
   **quando** a linha de pagamento vira `POSTED`, **então** existem 3 linhas `SALE` de R$ 100,00, taxa esperada de
   R$ 3,49 cada e datas 31/03, 30/04 e 30/05 — *Verificação:* `*.integration.test.ts`
3. **Dado** uma venda de R$ 100,00 em 3×, **quando** a agenda nasce, **então** as parcelas são 33,34, 33,33 e 33,33 —
   *Verificação:* `*.test.ts`
4. **Dado** o critério 2 com a ponte falhando (falha injetada), **quando** `reconcileCardReceivables` roda duas vezes,
   **então** existem 3 linhas, e não 6 — *Verificação:* `*.integration.test.ts`
5. **Dado** uma venda paga em cartão em 28/02, com a agenda ligada em 01/03, **quando** o passe roda, **então** nenhuma
   linha nasce e o `tie-out` mostra o valor em "sem agenda" — *Verificação:* `*.integration.test.ts`
6. **Dado** uma unidade com duas maquininhas ativas e um pagamento em cartão sem `acquirerRef`, **quando** a agenda
   nasce, **então** a linha tem `acquirerId` nulo, taxa esperada 0 e aparece no filtro `incomplete` —
   *Verificação:* `*.integration.test.ts`
7. **Dado** a linha do critério 6, **quando** o operador completa maquininha, bandeira e 2 parcelas, **então** existem
   2 linhas com a taxa esperada da faixa; **e dado** uma das linhas já repassada, **quando** tenta de novo, **então**
   409 `RECEIVABLE_LOCKED` — *Verificação:* `*.integration.test.ts`
8. **Dado** a tabela com 3,49 % e uma linha já criada, **quando** o dono muda a faixa para 3,99 %, **então** a linha
   antiga segue com taxa esperada de 3,49 e uma venda nova nasce com 3,99 — *Verificação:* `*.integration.test.ts`
9. **Dado** a conta do cartão com R$ 500,00 anteriores à agenda, **quando** o operador lança saldo inicial de
   R$ 400,00, **então** "sem agenda" cai para 100,00 e nenhum lançamento é criado; **e quando** lança mais R$ 200,00,
   **então** 400 `OPENING_EXCEEDS_UNEXPLAINED` — *Verificação:* `*.integration.test.ts`
10. **Dado** a agenda já ligada, **quando** se liga de novo, **então** 400 `agenda_already_started` e a data não muda —
    *Verificação:* `*.acceptance.test.ts`
#### Repasse, antecipação e amarre
11. **Dado** a parcela 1 do critério 2 com taxa confirmada de 3,49, **quando** o operador registra o repasse de
    R$ 96,51, **então** o lançamento é D banco 96,51 / C conta do cartão 96,51, a linha fica `SETTLED` e o `tie-out`
    segue com "sem agenda" = 0 — *Verificação:* `*.integration.test.ts`
12. **Dado** uma parcela de R$ 80,00 sem taxa confirmada, **quando** o repasse informa líquido de R$ 78,89, **então** o
    lançamento é D banco 78,89 · D taxa 1,11 / C conta do cartão 80,00, datado no depósito, e a linha fica com
    `feeCents = 111` e `feeSource = PAYOUT` — *Verificação:* `*.integration.test.ts`
13. **Dado** as parcelas 2 e 3 do critério 2 com taxa confirmada, **quando** o repasse informa líquido de R$ 189,02 e
    desconto de R$ 4,00, **então** o lançamento é D banco 189,02 · D `4.3.5` 4,00 / C conta do cartão 193,02 —
    *Verificação:* `*.integration.test.ts`
14. **Dado** parcelas de três vendas diferentes e uma linha do extrato bancário com a soma dos líquidos, **quando** o
    repasse é criado a partir dela, **então** há **um** lançamento, as três linhas ficam `SETTLED` e a linha do banco
    fica casada — *Verificação:* `*.integration.test.ts`
15. **Dado** parcelas com taxa já confirmada (aberto 193,02), **quando** o repasse informa líquido de R$ 190,00 sem
    desconto, **então** 400 `PAYOUT_DOES_NOT_CLOSE` com `differenceCents = 302`, e as linhas seguem `OPEN` —
    *Verificação:* `*.integration.test.ts`
16. **Dado** a mesma parcela `OPEN`, **quando** dois repasses a pedem ao mesmo tempo, **então** um é criado e o outro
    recebe 409 `RECEIVABLE_NOT_OPEN`; existe um lançamento — *Verificação:* `*.integration.test.ts`
17. **Dado** um repasse gravado e a falha do lançamento (injetada depois da transação), **quando**
    `reconcileAcquirerPayouts` roda duas vezes, **então** existe um lançamento, o repasse está `POSTED` e as linhas,
    `SETTLED`; **dado** o lançamento feito, a queda antes do fecho e o mês fechado, **então** o passe fecha igual, e
    cancelar o repasse estorna o lançamento em vez de só soltar as linhas — *Verificação:* `*.integration.test.ts`
18. **Dado** o mesmo `idempotencyKey`, **quando** o repasse é enviado duas vezes, **então** a 2ª resposta devolve o
    mesmo repasse e existe um lançamento — *Verificação:* `*.integration.test.ts`
19. **Dado** um repasse `POSTED` cujo lançamento está conciliado, **quando** se cancela, **então** 409
    `PAYOUT_RECONCILED` e nada muda; **dado** não conciliado, **então** o lançamento é estornado, as linhas voltam a
    `OPEN` e a taxa que veio do repasse volta a nula — *Verificação:* `*.integration.test.ts`
20. **Dado** o mês da data do repasse fechado, **quando** se cria o repasse, **então** 400 `period_closed` e nenhuma
    linha muda de estado — *Verificação:* `*.integration.test.ts`
21. **Dado** a sequência inteira da §3 (linhas 1 a 10), **quando** executada, **então** depois de **cada** passo o saldo
    da conta do cartão é igual à coluna "Agenda", e no fim é exatamente 0 — *Verificação:* `*.integration.test.ts`
#### Pagamento cancelado e venda marcada errado
22. **Dado** uma venda em dinheiro registrada como débito (R$ 80,00), **quando** passam 5 dias da data esperada sem
    repasse, **então** a linha aparece em `overdue=true` com o valor; **e quando** a linha de pagamento é cancelada,
    **então** a linha da agenda vai a `CANCELLED` na mesma transação e o saldo da conta do cartão volta ao de antes —
    *Verificação:* `*.integration.test.ts`
23. **Dado** uma parcela `SETTLED`, **quando** se cancela a linha de pagamento, **então** 409
    `PAYMENT_HAS_CARD_SETTLEMENT` e o pagamento segue `POSTED` — *Verificação:* `*.integration.test.ts`
24. **Dado** uma parcela `OPEN`, **quando** o cancelamento do pagamento e um repasse com ela chegam ao mesmo tempo,
    **então** só um dos dois conclui e o outro recebe 409 — *Verificação:* `*.integration.test.ts`

40. **Dado** uma venda antiga em cartão, do início da agenda em diante, com a linha `LEGACY_SALE` já repassada,
    **quando** a ponte do cancelamento roda (a recusa do plugin contornada no teste), **então** o `sale.settled` não é
    estornado, a conta do cartão não muda e existe a pendência `CARD_SALE_REVERSAL_BLOCKED`; **dado** a linha `OPEN` e
    sem taxa, **então** ela vai a `CANCELLED`, o estorno acontece e conta e agenda seguem iguais —
    *Verificação:* `*.integration.test.ts`
#### Extrato da adquirente
25. **Dado** um arquivo real com uma coluna de número de cartão mascarado, não mapeada, **quando** importado, **então**
    nenhuma coluna de nenhuma tabela contém aquele valor — *Verificação:* `*.integration.test.ts`
26. **Dado** um extrato já importado, **quando** o mesmo arquivo é enviado de novo, **então** 200 com `created: false`,
    nenhuma linha nova e nenhuma taxa nova — *Verificação:* `*.integration.test.ts`
27. **Dado** o extrato de 01 a 15/03 importado, **quando** se importa o de 10 a 20/03, **então** as linhas de 10 a 15
    contam em `skippedCount`, só as de 16 a 20 são criadas e cada parcela tem uma taxa só —
    *Verificação:* `*.integration.test.ts`
28. **Dado** a parcela 1 do critério 2 com NSU, **quando** o extrato traz o mesmo NSU, parcela 1, bruto 100,00 e taxa
    3,49, **então** a linha casa sem clique e nasce D taxa 3,49 / C conta do cartão 3,49, datado em 01/03 —
    *Verificação:* `*.integration.test.ts`
29. **Dado** duas vendas de R$ 50,00 no mesmo dia, sem NSU, **quando** o extrato traz uma linha de R$ 50,00, **então**
    a linha fica `UNMATCHED`, as sugestões trazem as duas e nenhuma taxa é lançada até alguém confirmar; **dado** um só
    candidato, **então** também não confirma sozinho — *Verificação:* `*.integration.test.ts`
30. **Dado** uma parcela com taxa esperada de 3,49, **quando** o extrato confirma 3,99, **então** a taxa lançada é
    3,99 e `fee-divergence` do mês traz a parcela como `DIVERGENT`, com 0,50; **dado** 3,50, **então** `ROUNDING` —
    *Verificação:* `*.integration.test.ts`
31. **Dado** uma venda de fevereiro com fevereiro fechado, **quando** o extrato a confirma, **então** nenhuma taxa é
    lançada e a linha fica `UNMATCHED` com `PERIOD_CLOSED`; **quando** o operador confirma com data em março,
    **então** a taxa é lançada nessa data — *Verificação:* `*.integration.test.ts`
32. **Dado** uma parcela com taxa confirmada pelo extrato, **quando** entra num repasse cujo líquido é menor que o
    aberto, **então** 400 `PAYOUT_DOES_NOT_CLOSE` e nenhuma segunda taxa é lançada —
    *Verificação:* `*.integration.test.ts`
33. **Dado** um arquivo com a data da linha 7 ilegível, **quando** importado, **então** 400 com a linha 7 e o motivo, e
    nada é gravado; **dado** valores `1,005` e `0,285` em célula de texto, **quando** lidos, **então** 400 (mais de duas
    casas), nunca arredondados — *Verificação:* `*.test.ts`
34. **Dado** o extrato com uma venda de R$ 120,00 sem linha na agenda, **quando** importado, **então** a linha fica
    `UNMATCHED` e é listada com o valor — *Verificação:* `*.integration.test.ts`

41. **Dado** as 3 parcelas do critério 2 com taxa confirmada e nenhuma repassada (conta em 289,53), **quando** se
    cancela a linha de pagamento, **então** 409 `PAYMENT_HAS_CARD_FEE` e a conta não muda; **quando** se desfaz a taxa
    das 3 e se cancela, **então** as linhas vão a `CANCELLED` e a conta, a 0,00 — *Verificação:* `*.integration.test.ts`
#### Contestação e fluxo de caixa
35. **Dado** a contestação da linha 6 da §3 lançada com crédito na conta do cartão, **quando**
    `reconcileCardLedgerMirror` roda duas vezes, **então** existe **uma** linha `ADJUSTMENT` de −200,00 e o `tie-out`
    segue com "sem agenda" = 0 — *Verificação:* `*.integration.test.ts`
36. **Dado** a variante C1 da §3, **quando** o repasse informa líquido de R$ 49,30, **então** o lançamento é D banco
    49,30 / C taxa 1,39 / C conta do cartão 47,91 e o saldo da conta é 0; **dado** `resto` negativo sem linha
    `ADJUSTMENT`, **então** 400 `PAYOUT_DOES_NOT_CLOSE`; **dado** a variante G, **quando** o líquido é −96,51,
    **então** D conta do cartão 106,98 / C banco 96,51 / C taxa 10,47 e saldo 0 — *Verificação:* `*.integration.test.ts`
37. **Dado** uma parcela `OPEN` de R$ 96,51 líquidos com data esperada daqui a 10 dias, **quando** se pede o fluxo de
    caixa projetado, **então** o dia traz uma linha `card` de 96,51; **dado** uma unidade sem agenda, **então** a
    resposta é idêntica à de hoje — *Verificação:* `*.integration.test.ts`

42. **Dado** uma contestação de cartão registrada por engano (a abertura e o `reversal` dela) e um reembolso no cartão
    cancelado, **quando** o passe roda, **então** cada uma das 4 partidas tem a sua linha `ADJUSTMENT`, os dois pares
    ficam compensados sem lançamento e o `tie-out` não muda — *Verificação:* `*.integration.test.ts`
43. **Dado** a contestação de R$ 200,00 de uma venda em cartão anterior ao início da agenda, **quando** o passe roda,
    **então** nasce o ajuste de −200,00 e o "sem agenda" não muda; **quando** o operador lança saldo inicial de 200,00
    e baixa as duas com líquido 0, **então** não há lançamento e as duas ficam `SETTLED` —
    *Verificação:* `*.integration.test.ts`
#### Permissão, multiunidade e tela
38. **Dado** um funcionário com sessão válida, **quando** chama qualquer rota de `/api/card-acquirers` antes do PR-11,
    **então** 403 `MEMBER_ROUTE_NOT_ENABLED` (nunca 401) — *Verificação:* `*.acceptance.test.ts`
39. **Dado** duas unidades do mesmo dono, **quando** um repasse da unidade A recebe uma linha da unidade B, **então**
    404 e nada muda — *Verificação:* `*.integration.test.ts`
- [ ] Aba Cartões: Maquininhas, Agenda, Repasses e Extratos mostram, cada uma, vazio, carregando, erro com "tentar de
  novo" e sem permissão; toda chave nova de texto existe em `pt` e em `en` (`accounting.json`) — *Verificação:* `vitest`
- [ ] Servidor fora do ar ao confirmar o repasse: a tela mostra o erro e "tentar de novo"; a 2ª tentativa usa a mesma
  `idempotencyKey` e não duplica — *Verificação:* `vitest` e critério 18
- [ ] A 375 px de largura nenhuma parte tem rolagem horizontal, e criar um repasse se faz só com Tab, Shift+Tab,
  Enter, Espaço e Esc — *Verificação:* `runbook-tela`
- [ ] O cabeçalho da Agenda mostra razão, agenda e "sem agenda"; "sem agenda" diferente de 0 vem com o link para o
  razão da conta — *Verificação:* `vitest`

- [ ] **Não funcional:** `GET /api/card-acquirers/receivables` (página de 50) com p95 ≤ 500 ms no servidor, com 50 mil
  lançamentos e 20 mil linhas de agenda no tenant (destino §14, "Desempenho, lista"), medido com 20 chamadas seguidas
  contra o build de produção — *Verificação:* `runbook-tela` com a medição colada no PR-2
- [ ] **Não funcional:** exatidão — todo valor em centavo inteiro e amarre com diferença exatamente 0 depois de cada
  passo (destino §14, "Exatidão monetária") — *Verificação:* `*.integration.test.ts` (critério 21)

## Fora de escopo

- Ligação direta com a maquininha (TEF ou API) e extrato automático; leitor pronto de uma adquirente (F-DN-3 b).
- Split de IBS e CBS no repasse da adquirente; juros ao cliente no parcelado.
- Abrir, ganhar ou perder contestação e reembolsar (`ESTORNO-PAGAMENTO`); este nó só espelha a partida na agenda.
- A linha de pagamento da venda, o crédito do cliente e a conta do meio (`PAGAMENTO-MISTO`). Contas de banco e caixa
  (`TESOURARIA`). Alçada (`ALCADA-PAGAMENTO`). Registro de recebíveis em registradora e cessão a banco.
- Agenda para pagamento anterior ao início: fica em "saldo inicial". Barrar a devolução de venda em cartão (C18).
- Lançar sozinho ajuste avulso do extrato (aluguel, tarifa). Data esperada em dia útil e calendário de feriados.
- Código referencial (SPED) da conta `4.3.5`: pendência de mapeamento do contador (P-CA-2).
- Mudar `PostingService` (salvo a guarda do CA-4.3), `ReconciliationService` ou `DynamicTableService`.

## 7. Fases, e o que a revisão deve conseguir provar

Comando de integração: `npx jest <caminho> --selectProjects integration --runInBand` (caminho antes da flag). Em todo
PR: `cd server && npx tsc --noEmit`; nos de tela, `cd my-app && npx tsc --noEmit` e build de produção.

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | CA-0.1 a 0.4 | migração aplicada duas vezes em banco com vendas em cartão; snapshot de DTO; teste da seção de DRE da `4.3.5` | nenhuma linha antiga muda; nenhum lançamento novo | fecha com a migração verde |
| **PR-1** | CA-1.1 a 1.5 | critérios 1, 10 e 38; teste de inventário do gate; testes puros de `cardFees` (critério 3) | taxa em inteiro; família nasce só dono; auditoria sem NSU nem valor | fecha antes da agenda |
| **PR-2** | CA-2.1 a 2.4 | critérios 2, 4, 5, 6, 22, 23 e 24; medição do p95 | uma linha por `(kind, sourceId, parcela)`; a ponte nunca falha o pagamento; cancelar pagamento e mexer na agenda na mesma transação | sessão própria: toca o serviço do misto |
| **PR-3** | CA-3.1 a 3.6 | critérios 7, 8, 9 e 40 | `OPENING` não lança; Σ parcelas = bruto do pagamento depois de recriar; `sale.settled` nunca é estornado com linha repassada ou com taxa | sessão própria: toca duas pontes da venda |
| **PR-4** | CA-4.1 a 4.4 | critérios 11 a 21, sem as linhas 6 e 7 da §3 (entram no PR-10) | D = C em todo lançamento; saldo da conta do cartão = agenda depois de cada passo; um lançamento por repasse | sessão própria; fecha o servidor de A1 e A3 |
| **PR-5** | CA-5.1 a 5.4 | `npx vitest run my-app/features/accounting`; build; checklist de tela | paridade pt/en; a tela nunca calcula valor que o servidor não confira | 1ª entrega visível |
| **PR-6** | CA-6.1 e 6.2 | `vitest`; build; itens de tela do DoR | repasse só com clique de confirmar; a mesma chave na nova tentativa | fecha A1 e A3 |
| **PR-7** | CA-7.1 a 7.5 | critérios 25, 26, 27, 33 e 34, com os arquivos reais | importar não lança nada; coluna não mapeada não é gravada | só começa com I-1 |
| **PR-8** | CA-8.1 a 8.5 | critérios 28 a 32 e 41 | uma taxa por parcela; sem NSU nada é confirmado sozinho; taxa datada na venda ou na data escolhida | sessão própria |
| **PR-9** | CA-9.1 a 9.3 | `vitest`; build | importar exige prévia depois de trocar o mapeamento | fecha A2 |
| **PR-10** | CA-10.1 a 10.4 | critérios 35, 36, 37, 42 e 43; critério 21 com as linhas 6, 7 e 10 | uma linha `ADJUSTMENT` por partida, estorno incluído; `resto` negativo só até a taxa confirmada | só depois do estorno na `main` |
| **PR-11** | CA-11.1 | funcionário com `accounting.reconcile` cria repasse e leva 403 no cadastro de maquininha | dono segue passando; família segue fechada por padrão | curto; depois do `UT-3` |

Todos saem da `main` e voltam para ela. **Nenhum pede `integration/*`:** o PR-0 só acrescenta tabela e coluna, e sem
agenda ligada o comportamento é o de hoje. Todos mexem em dinheiro: `revisor-independente` obrigatório. São 12 PRs
contra os 10 do PRE-ADR: a tela foi cortada em três para caber em 800 linhas, e o saldo inicial saiu do PR da agenda.

### Fichas

| PR | Branch | Destino | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|---|---|
| PR-0 | `dev/ca-0-contrato` | `main` | quem mexer em `schema.prisma`, no snapshot de DTO, em `ChartOfAccountsFixture.ts` e em `AccountingScopeSettingsDto.ts` (TS-5) | PRE-ADR-DINHEIRO e este BRIEF na `main`; PR-1 da tesouraria (`BankAccount`) | cerca de 11 arquivos, 550 linhas | revisor (migração em dinheiro) | rodar a migração; a conta `4.3.5` aparece no plano; nada mais visível | `git revert`; tabelas ficam vazias; a conta `4.3.5` criada fica, sem saldo |
| PR-1 | `dev/ca-1-maquininha` | `main` | `factory.ts`, `docs.paths.ts`, `tenantMemberGate.ts`, `auditCanonical.ts`, `AccountingPolicy.ts` | PR-0 | cerca de 14 arquivos, 700 linhas | revisor | maquininha e início da agenda pela API | `git revert`; cadastros ficam sem uso |
| PR-2 | `dev/ca-2-agenda` | `main` | PR-1 e PR-3 do pagamento misto (`SalePaymentService.ts`); `accountingSyncReconcile.job.ts` | PR-1; `PAGAMENTO-MISTO` PR-1 a PR-3 na `main` | cerca de 14 arquivos, 780 linhas | revisor | toda venda nova em cartão ganha agenda; `tie-out` pela API | `git revert`; linhas da agenda ficam inertes; nenhum lançamento foi criado por este PR |
| PR-3 | `dev/ca-3-saldo-inicial` | `main` | `ReceivableService.ts` (CA-3.4); `SaleSettlementBridge.ts` e `SaleReversalBridge.ts` (PR-1 e PR-3 do misto); job | PR-2; VP-0.4 para o CA-3.4 | cerca de 14 arquivos, 740 linhas | revisor | saldo antigo explicado; dados do cartão corrigíveis | `git revert` |
| PR-4 | `dev/ca-4-repasse` | `main` | `accountingSyncReconcile.job.ts`, `auditCanonical.ts` | PR-2; TS-5 (resolvedor de conta), se já existir | cerca de 14 arquivos, 790 linhas | revisor | repasse e antecipação pela API; a conta do cartão baixa | `git revert` só depois de concluir os repasses `PENDING` e `CANCELLING`; lançamentos feitos ficam |
| PR-5 | `dev/ca-5-tela-agenda` | `main` | `AccountingView.tsx`, `accounting.json`, modal de pagamento (PR-6 do misto) | PR-3 | cerca de 14 arquivos, 780 linhas | revisor | o dono cadastra a maquininha, liga a agenda e vê o amarre | `git revert` |
| PR-6 | `dev/ca-6-tela-repasse` | `main` | `accounting.json` | PR-4 e PR-5 | cerca de 9 arquivos, 600 linhas | revisor | o dono baixa o cartão pela tela | `git revert` |
| PR-7 | `dev/ca-7-extrato-leitura` | `main` | `auditCanonical.ts`, `docs.paths.ts` | PR-1; arquivos reais (I-1) | cerca de 13 arquivos, 750 linhas | revisor | extrato importado pela API, sem efeito no razão | `git revert`; linhas importadas ficam inertes |
| PR-8 | `dev/ca-8-extrato-taxa` | `main` | `accountingSyncReconcile.job.ts` | PR-4 e PR-7 | cerca de 13 arquivos, 790 linhas | revisor | taxa conferida e lançada pelo extrato | `git revert` só depois de o passe lançar as taxas pendentes; taxas lançadas ficam |
| PR-9 | `dev/ca-9-tela-extrato` | `main` | `accounting.json` | PR-6 e PR-8 | cerca de 12 arquivos, 780 linhas | revisor | o dono importa o extrato e vê a divergência | `git revert` |
| PR-10 | `dev/ca-10-espelho` | `main` | `CashForecastReportService.ts`, `CashForecastPanel.tsx`, job | PR-8; `ESTORNO-PAGAMENTO` PR-1 e PR-3 na `main` | cerca de 12 arquivos, 650 linhas | revisor | contestação de cartão aparece na agenda; cartão no fluxo projetado | `git revert`; linhas `ADJUSTMENT` ficam inertes e o valor volta a "sem agenda" |
| PR-11 | `dev/ca-11-funcionario` | `main` | `tenantMemberGate.ts`, `AccountingPolicy.ts` (nó `USUARIOS-DO-TENANT`) | `UT-3` na `main`; PR-9 | cerca de 5 arquivos, 200 linhas | revisor (acesso) | funcionário com a capacidade concilia cartão | `git revert`; a família volta a só dono |

## 8. Forks

**Nenhum fork pendente.**

| ID | Pergunta | Decisão | Fala do dono |
|---|---|---|---|
| **F-CA-1** (contábil; nasceu aqui e vale também no BRIEF do estorno) — **RATIFICADO → (b)** | Na contestação de pagamento em cartão, de que conta a abertura tira o valor? Opções: (a) o operador escolhe banco ou conta do cartão; (b) sempre a conta do cartão, pelo bruto, e a agenda baixa; (c) conta de espera própria | **(b).** O estorno já a aplicou (§2.4 de lá, `5b316de97`). Aqui é a §2.6 | "Aceitar as 3 (Recomendado)", à pergunta: "(3) Contestação de cartão: o valor entra sempre na conta do cartão e é baixado quando a maquininha descontar, no repasse ou no banco, para o operador não ter de adivinhar qual dos dois." Custo dito ao dono: "muda uma regra do estorno que já estava escrita". 11º questionário, 2º bloco, 22/12/2026; cédula [[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]] |

**Sem consulta ao ERP** (skill `consulta-odoo`, §1): conta de taxa, repasse e contestação é contábil, que a skill
exclui; arquivo repetido e casamento sem NSU têm fala do dono e molde nosso (C6); recusar cancelar o já baixado, também.

## 9. Pendente de validação externa

- **P-CA-1 (ao contador, sem travar).** "O desconto que a adquirente cobra para antecipar recebíveis fica em despesa
  financeira (`4.3.5`), separado da taxa da venda (`4.6`)?" **Leitura adotada:** sim, porque é custo de receber antes,
  não de vender. **O que muda:** se o contador quiser outra conta, troca o campo `anticipationDiscountAccountId` da
  unidade; nenhum código muda. Não li norma que classifique (dossiê, §5). **P-CA-2:** o código referencial (SPED) da
  `4.3.5`, que o contador mapeia na tela que já existe.
- **Respondidos pela lei, não vão ao contador:** taxa na data da venda (Lei 6.404/1976, art. 177; a extensão à pequena
  empresa por norma do CFC segue não lida, P-DN-3 do PRE-ADR) e dado do portador (Lei 13.709/2018, arts. 5º I e 6º III).

## 10. Insumos ausentes

- **I-1** Arquivos reais de extrato de pelo menos 2 adquirentes, sem dado de cartão (`L-20261213-044135-2d8a`). Sem
  eles o PR-7 não começa. O que eles respondem: se as parcelas vêm todas na venda ou uma a uma; se a taxa vem com sinal;
  se a contestação vem pelo bruto ou pelo líquido; se o cancelamento devolve a taxa.
- **I-2** O formato final de `SalePayment`, do cancelamento de linha e do fecho `POSTED` (o misto ainda não está na
  `main`). Em especial `acquirerRef`: este BRIEF o lê como o id da `CardAcquirer`. Se for outra coisa, muda o CA-2.1.
- **I-3** Como `parseTable` devolve célula numérica de XLSX. O CA-7.1 começa por ler isso; se for número de ponto
  flutuante, converte por texto com duas casas e recusa o que tiver mais.
- **I-4** O resolvedor de conta por configuração do TS-5 (a tesouraria o cita sem detalhar). O CA-1.4 cria o dele, no
  molde de C7, se o da tesouraria não existir quando o PR-1 abrir.
- **I-5** Como o `UT-3` lê capacidade na policy: por isso o PR-11 espera.
- **I-6** O reprocessamento em `accountingSyncReconcile.job.ts:1942` não foi lido até o fim: não provei que o estorno
  do `sale.settled` de venda paga é inalcançável (C2). O CA-3.6 cobre os dois lugares que estornam (C1).

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. Uma tabela só para a agenda, com `kind`, e linha negativa para o que outro nó credita na conta. Um amarre só.
2. As cinco correções ao PRE-ADR da §1: folha lida do lançamento, taxa por parcela e como campo, fluxo de caixa sem
   prazo fixo, devolução sem ler a agenda.
3. Venda antiga em cartão, do início em diante, entra na agenda; o estorno dela nunca passa por cima de taxa ou repasse.
4. Agenda com data de início explícita, gravada uma vez; nada para trás.
5. Centavos da divisão em parcelas na primeira; data esperada em dias corridos.
6. Casamento exato aplica na importação, sem clique por linha; trocar o mapeamento exige prévia antes.
7. Arquivo com linha ilegível é recusado inteiro. O arquivo não é guardado.
8. Tolerância de 1 centavo só **classifica** a divergência; "vencida sem repasse" a partir de 5 dias da data esperada.
9. Repasse aceita até 5 ajustes avulsos (aluguel da maquininha), para o depósito fechar sem lançamento manual.
10. Rotas só do dono até o `UT-3`. Limites: 500 linhas por repasse, 10.000 linhas e 5 MB por arquivo, 60 faixas.

## 12. Achados fora de escopo

Na caixa: `L-20261213-044135-2d8a` (arquivos reais), `L-20261222-115035-5b1c` (comentário do `SaleSettledMapper` com
código antigo) e, nova, `L-20261222-175614-82df` (`pendenteEm` sem chamador e comentário do plugin, C18).

## 13. Dependências de merge

- `docs/adr/PRE-ADR-DINHEIRO.md` e este BRIEF · antes · o PR-0 não tem ficha de origem na `main`.
- PR-1 da tesouraria (`BankAccount`) · antes do PR-0 · a maquininha aponta para a conta de depósito.
- `PAGAMENTO-MISTO` PR-1 a PR-3 · antes do PR-2 · sem `SalePayment` e sem o cancelamento de linha não há de onde a
  agenda nascer nem onde pôr a porta.
- VP-0.4 da venda parcelada · antes do CA-3.4 · sem cartão no recibo não há linha `RECEIPT`; invertendo, sai em `PR-3b`.
- PR-0 → PR-6 e PR-7 → PR-9, na ordem · antes · cada um usa o anterior. Arquivos reais (I-1) · antes do PR-7.
- `ESTORNO-PAGAMENTO` PR-1 e PR-3 · antes do PR-10 · sem partida de contestação ou de reembolso não há o que espelhar.
  Os nomes `payment.dispute.opened`, `.won` e `sale.refund` não mudam lá sem avisar aqui.
- `UT-3` · antes do PR-11 · sem ele ninguém lê a capacidade (C8). `CONCILIACAO-QUATRO-VIAS` · logo depois · lê a agenda.

## 14. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `ACC/models/CardAcquirer.model.ts`, `ACC/dtos/CardAcquirer*.ts`, `ACC/dtos/AcquirerPayoutDto.ts`, `ACC/dtos/AcquirerStatementDto.ts`, `ACC/dtos/AccountingScopeSettingsDto.ts`, `ACC/services/AccountingScopeSettingsService.ts`, `ACC/fixtures/ChartOfAccountsFixture.ts`, snapshot de DTO, testes |
| PR-1 | `ACC/repositories/CardAcquirer*.ts`, `ACC/services/CardAcquirerService.ts`, `ACC/services/CardAccountsResolver.ts`, `server/src/lib/cardFees.ts`, `ACC/policies/AccountingPolicy.ts`, `server/src/controllers/cardAcquirersController.ts`, `server/src/routes/cardAcquirers.ts`, `server/src/routes/docs/card-acquirers.paths.ts`, testes |
| PR-2 | `ACC/repositories/CardReceivable*.ts`, `ACC/services/CardReceivableService.ts`, `ACC/services/bridges/SaleCardReceivableBridge.ts`, `ACC/public/CardReceivablePort.ts`, `server/src/features/sales/services/SalePaymentService.ts`, controller, rota, job, testes |
| PR-3 | `ACC/services/CardReceivableService.ts`, `ACC/services/ReceivableService.ts`, controller, rota, testes |
| PR-4 | `ACC/repositories/AcquirerPayout*.ts`, `ACC/services/AcquirerPayoutService.ts`, `ACC/services/PostingService.ts` (guarda), `server/src/lib/acquirerPayoutMath.ts`, controller, rota, job, testes |
| PR-5 | `my-app/lib/services/cardAcquirers.service.ts`, `my-app/features/accounting/components/CardAcquirer*.tsx`, `CardReceivable*.tsx`, `CardsPanel.tsx`, `my-app/features/accounting/AccountingView.tsx`, o modal de pagamento do misto, `my-app/public/locales/{pt,en}/accounting.json`, testes |
| PR-6 | `my-app/features/accounting/components/AcquirerPayout*.tsx`, `CardsPanel.tsx`, locais, testes |
| PR-7 | `server/src/lib/acquirerStatement.ts`, `ACC/repositories/AcquirerStatement*.ts`, `ACC/services/AcquirerStatementService.ts`, controller, rota, `ACC/__tests__/fixtures/acquirer/**`, testes |
| PR-8 | `ACC/services/AcquirerStatementMatchService.ts`, `ACC/services/CardReceivableService.ts`, controller, rota, job, testes |
| PR-9 | `my-app/features/accounting/components/AcquirerStatement*.tsx`, `CardsPanel.tsx`, locais, testes |
| PR-10 | `ACC/services/CashForecastReportService.ts`, `ACC/services/CardLedgerMirrorService.ts`, `ACC/services/AcquirerPayoutService.ts`, `ACC/services/AcquirerStatementMatchService.ts`, `my-app/features/accounting/components/CashForecastPanel.tsx`, job, testes |
| PR-11 | `server/src/middleware/tenantMemberGate.ts`, `ACC/policies/AccountingPolicy.ts`, testes |

Registros (PAR-001): `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
`server/src/routes/docs.paths.ts`, `server/src/middleware/tenantMemberGate.ts`, `ACC/domain/audit/auditCanonical.ts`,
`server/src/jobs/accountingSyncReconcile.job.ts`. Caminho de arquivo novo é previsão (grau **A**).

## 15. Frase de `executa`

> Executa o BE-INCR-CONC-ADQUIRENTE, do PR-0 ao PR-6, um PR por vez, da `main` para a `main`. PR-7 a PR-9 começam
> quando os arquivos reais de extrato chegarem; o PR-10, depois do ESTORNO-PAGAMENTO; o PR-11, depois do UT-3.

## 16. OPS-001

1. **Objetivo sob a letra:** saber se o que a maquininha pagou bate com o que vendeu, e quanto custou. A resposta é a
   agenda amarrada ao razão: o que não bate aparece com valor.
2. **Graus:** cada fato da §1 traz grau e lugar; o que veio de BRIEF vizinho está como **I** (C10, C15) e na §10.
3. **Caso adversarial tentado:** "algo credita a conta do cartão sem a agenda ver". Três caminhos: a contestação (§3,
   linha 6), o estorno dela e do reembolso, que não leva o tipo do original (C17), e o estorno do `sale.settled` (C1,
   achado da revisão do #1753). Viraram a §2.6, o CA-10.2, o CA-3.6 e os critérios 35, 40 e 42.
4. **Checagem que teria falhado:** a busca por quem estorna `sale.settled` derruba o "nenhum serviço credita" da 1ª
   versão; e procurar quem chama `pendenteEm` derruba o E9b do PRE-ADR: ninguém chama (C18).
5. **Não verificado:** nada foi executado; nenhum extrato real foi lido (I-1); misto e estorno, só como documento; I-6.
