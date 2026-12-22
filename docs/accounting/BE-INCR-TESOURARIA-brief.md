# BE-INCR-TESOURARIA — onde está o dinheiro, por conta (BRIEF, servidor e tela)

> **Verdade:** o BRIEF cobre o nó inteiro (T1 a T6 do PRE-ADR) em 10 PRs e não tem fork pendente. Hoje todo pagamento e
> recebimento de título cai em `1.1.1.01` ou `1.1.1.02` por um mapa fixo, e a baixa em lote pelo extrato **recusa**
> qualquer extrato de outra conta (`method_account_mismatch`).
> **Risco:** falta o `executa`. O ponto mais delicado é a retomada: o reconcile de hoje recalcula a conta pelo meio de
> pagamento; se a conta escolhida não entrar nesse mesmo cálculo, uma queda entre os passos lança no banco errado (TS-2.1).

Sessão de planejamento. Não traz código e não é `executa`.
Revisto em 22/12 contra o PRE-ADR em `c58f468c7` (depois da revisão do #1753) e a `main` em `98529498b`; os arquivos de
código citados não mudaram desde `08f904c9b`.
Graus: **V** = li o arquivo nesta sessão · **I** = inferido, ou lido só
no PRE-ADR · **A** = assumido. `ACC/` = `server/src/features/accounting/` · `schema` = `server/prisma/schema.prisma`.

## Resumo para o dono

- **O que entrega:** cada conta de banco e cada caixa aparece com o seu saldo, lido da contabilidade. Dá para escolher a
  conta ao pagar e ao receber, transferir entre contas, abrir e conferir o caixa (com sangria e suprimento), adiantar a
  fornecedor e compensar o que se deve com o que se tem a receber da mesma pessoa.
- **O que a unidade já instalada vê no primeiro dia:** duas contas, "Banco" e "Caixa", com o saldo que a contabilidade já
  tinha, mais uma conta para cada extrato ou conta de cobrança que já existia. Nenhum lançamento muda. Pagamento antigo
  aparece como "conta padrão do meio".
- **O que não muda:** a venda. Vender em dinheiro não exige caixa aberto (sua resposta de 22/12, F-DN-1).
- **O que fica só com o dono por enquanto:** tudo. Funcionário só entra depois que o item de usuários (`UT-3`) chegar.
- **Imposto retido:** a lei manda reter já no adiantamento de serviço. Nesta entrega o sistema **recusa** adiantar por
  serviço a fornecedor que sofre retenção e diz o que fazer (lançar a nota e pagar por ela). Adiantar por mercadoria
  segue livre. Reter no próprio adiantamento ficou para depois (`L-20261222-165252-1bfd`, cerca de 3 PRs).
- **O que vai ao contador, sem travar:** se a compensação de título de serviço também retém (P-TS-1).
- **Tamanho:** 10 PRs. O último (abrir ao funcionário) espera o `UT-3`.

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`TESOURARIA`](../plano/nos/TESOURARIA.md), seção "O que o BRIEF tem de cobrir"; incrementos T1 a T6 do [`PRE-ADR-DINHEIRO`](../adr/PRE-ADR-DINHEIRO.md) §10 |
| Autorização | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na régua inteira". Campo `autorizacao` do nó: "Cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Forks herdados | F-DN-1 (a) "vender em dinheiro não exige caixa aberto; a conferência mostra a diferença" (7º questionário, item 1). F-VR-15 (a) e F-VR-19 (a), de [`PRE-ADR-VENDA-RECEBIVEL`](../adr/PRE-ADR-VENDA-RECEBIVEL.md). Diferença de caixa: respondida pelo Odoo (PRE-ADR §6.1). Cédula: [`D-2026-12-22-DINHEIRO-FORKS`](../plano/decisoes/D-2026-12-22-DINHEIRO-FORKS.md) |
| Insumos lidos | PRE-ADR-DINHEIRO §1 a §3.6, §6, §8 a §12; PRE-ADR-VENDA-RECEBIVEL §8; o código da §1 abaixo; BRIEF da venda parcelada (`origin/dev/brief-venda-parcelada`) §3 e §6 |
| Nós vizinhos | Consome: `PayableService`, `ReceivableService`, `BankSettlementService`, `ReconciliationService`, `PostingService`, `AccountingReportService.balancesAsOf`. É consumido por: `CONC-ADQUIRENTE` (conta onde a adquirente deposita), `ALCADA-PAGAMENTO` (adiantamento), `REPASSE-PARCEIRO` (compensação), `PAGAMENTO-MISTO` (banco por pagamento de venda) |

## 1. O que foi medido

| # | Fato | Grau | Onde |
|---|---|---|---|
| M1 | Pagar título resolve a conta de crédito só pelo meio, antes do CAS. O DTO não leva conta | V | `ACC/services/PayableService.ts:777`; `ACC/models/Payable.model.ts:163-168` |
| M2 | **O reconcile recalcula a conta pelo meio** ao repor um lançamento que faltou | V | `ACC/services/PayableService.ts:1559`; `ACC/services/ReceivableService.ts:709, 834` |
| M3 | Receber título já aceita uma conta gravada (`debitAccountId`), mas só para `ProviderBalance` e para o split | V | `ACC/services/ReceivableService.ts:312-313, 893-895`; `schema:1425` |
| M4 | A baixa em lote pelo extrato exige que a conta fixa do meio seja a conta do extrato; senão `method_account_mismatch`. Extrato de um segundo banco não baixa título | V | `ACC/services/BankSettlementService.ts:683-688` |
| M5 | O extrato guarda `glAccountId` escolhido a cada importação; a conciliação casa só na mesma folha | V | `schema:1056`; `ACC/services/ReconciliationService.ts:114-120, 425` |
| M6 | `createAccount` recusa código do plano padrão, confere a estrutura e abre transação própria. Exige `policy.canManage` | V | `ACC/services/PostingService.ts:1015-1030` |
| M7 | Despesa sem regra por prefixo cai em `dre.expenses` (regra só por natureza). `4.9` **não some** da DRE | V | `ACC/services/StatementMappingFixture.ts:43-48` |
| M8 | Caixa e equivalentes é tudo sob `1.1.1` | V | `ACC/services/CashFlowReportService.ts:26, 46-47` |
| M9 | Toda família de rota, fora `auth`, `users` e `tenant`, é "só dono". `payables` e `receivables` também. Nenhum código confere capacidade (busca por `requireCapability`, `hasCapability` e `capabilities.includes` em `server/src`: zero) | V | `server/src/middleware/tenantMemberGate.ts:35-100`; `server/src/features/tenantAccess/domain/capabilities.ts:10-26` |
| M10 | A retomada de pendência despacha por `sourceType` (`payable.cancel`, …) a partir de `reconcile_pending_items` | V | `server/src/jobs/accountingSyncReconcile.job.ts:2729-2738`; `schema:2774-2792` |
| M11 | `cancelPayment` recusa a baixa `WITHHOLDING` ("estorne pela origem"). É o molde para as baixas novas sem caixa | V | `ACC/services/PayableService.ts:1253-1255` |
| M12 | Há pré-checagem pública do período: `assertPeriodOpenFor(scope, date)`. O gate que vale fica dentro da transação do `postEntry` | V | `ACC/services/PostingService.ts:131-147` |
| M13 | Baixa de título pode gerar CSRF (retenção no pagamento) na mesma transação do pagamento | V | `ACC/services/PayableService.ts:781-802, 820-835` |
| M14 | `Counterparty` tem `type` (`SUPPLIER` ou `CUSTOMER`) e `taxId` opcional, só dígitos, fora da chave única | V | `schema:1542, 1546` |
| M15 | Conta de configuração por unidade já existe (`providerFeeExpenseAccountId` e outras) em `AccountingScopeSettings`, com DTO e serviço. É parâmetro governado: com contador ativo, gravar ali responde 409 e vira proposta dele | V | `schema:2607-2633`; `ACC/services/AccountingScopeSettingsService.ts:78-90, 118-134` |
| M16 | `SETTLEMENT_KINDS` = `PAYMENT`, `DISCOUNT`, `SPLIT_IBS_CBS`, `WITHHOLDING` | V | `ACC/models/BankSettlement.model.ts:71` |
| M17 | Uma linha aberta por chave se garante por coluna-slot anulável com `@@unique` | V | `schema:3210, 3222-3223` |
| M19 | O cálculo de retenção já existe e decide sozinho: `planejar` lê o perfil vigente do fornecedor (`WithholdingProfile`: natureza, `irrf`, `csrf`, `inss`, `issRetido`), o regime de quem paga (Simples não retém CSRF) e o do beneficiário, e devolve as linhas com valor. Sem perfil, na baixa, devolve vazio. `gravar` exige um título a pagar: grava `payableId` e a baixa `WITHHOLDING` nele | V | `ACC/services/WithholdingService.ts:114-178, 224-234, 259-316`; `schema:2044-2064` |
| M20 | Cancelar título com baixa ativa já é recusado, fora e dentro da transação ("Desfaça o pagamento…"). `findActivePayments` e `findActiveReceipt` filtram só `status = 'ACTIVE'`, sem `kind`: as baixas novas `ADVANCE` e `NETTING` entram | V | `ACC/services/PayableService.ts:962-1010`; `ACC/services/ReceivableService.ts:404-430`; `ACC/repositories/PayableRepository.ts:431-433`; `ACC/repositories/ReceivableRepository.ts:229-237` |
| M21 | Extrato e conta de cobrança aceitam **qualquer** folha que receba lançamento, dentro ou fora de `1.1.1`, do Ativo ou não | V | `ACC/services/ReconciliationService.ts:114-121`; `ACC/services/PaymentAccountService.ts:86-89` |
| M22 | Cancelar a venda estorna o `sale.settled` em espelho: credita a conta do meio (o caixa `1.1.1.02` na venda em dinheiro, `1.1.2.02` no cartão). A bandeja já tem o motivo `ACCOUNTING_PERIOD_NOT_OPEN` | V | `ACC/services/bridges/SaleReversalBridge.ts:97-104`; `ACC/dtos/ReconcilePendingDto.ts:18` |
| M18 | Códigos `1.1.1.03+`, `1.1.2.05` e `4.9` estão livres no plano padrão, nos kits e nos documentos das 11 branches de BRIEF e PRE-ADR abertas (busca em 22/12). Testes de kit usam `4.8` e `4.9` como conta fictícia, sem efeito em produção | V | `ACC/fixtures/ChartOfAccountsFixture.ts:28-131`; `server/src/features/sectorKits/__tests__/` |

**Correções ao PRE-ADR, lidas aqui.**

1. "`4.9` precisa de regra nova de DRE": não precisa (M7). Vira teste que prende a seção `expenses`.
2. "Criar conta cria a folha na mesma transação": `createAccount` abre a própria (M6). O desenho passa a dois passos (§2.1).
3. O PRE-ADR não tratou M2 nem M4. Os dois entram no PR-2.

## 2. Desenho

### 2.1 Conta (`BankAccount`)

Uma conta = uma folha do plano sob `1.1.1`. A entidade não guarda saldo: o saldo é o da folha, por `balancesAsOf`, em
**uma** chamada para todas as contas da unidade.

- **Criar:** (1) acha o menor `1.1.1.NN` livre a partir de `03` e cria a folha por `createAccount`; (2) cria a
  `BankAccount` com a folha. **Se cair entre os passos:** sobra uma folha sem conta, com saldo zero. Não muda saldo. Quem
  retoma: o próprio dono, por "adotar folha existente", que lista as folhas sob `1.1.1` sem conta. Código tomado por
  outra criação ao mesmo tempo (P2002): tenta o próximo, até 3 vezes; depois 409 `account_code_race`.
- **Adotar:** a folha tem de estar sob `1.1.1`, aceitar lançamento, ser `Asset` e não ter conta. Senão 400.
- **Arquivar:** só com saldo zero e sem sessão de caixa aberta. Conta arquivada não recebe pagamento, transferência nem
  sessão; o histórico fica. Não há apagar. Desarquivar existe.
- **Folha antiga que não serve (M21).** Extrato ou conta de cobrança em folha fora de `1.1.1`, que não é do Ativo ou que
  não aceita lançamento: a rotina **não cria** conta. A linha fica com `bankAccountId` nulo e segue funcionando pelo
  `glAccountId`. A listagem devolve essas origens em `unlinkedSources`, com o motivo no mesmo vocabulário do
  `reviewNote`: `LEAF_OUTSIDE_CASH`, `LEAF_NOT_ASSET` ou `LEAF_NOT_POSTABLE`. A lista é calculada na leitura, sem
  gravar nada. Quem resolve é o dono, com o contador: move o saldo para uma folha sob `1.1.1` por lançamento próprio e
  adota a folha nova. A rotina nunca reclassifica nem lança.
- **Contas padrão:** "Banco" em `1.1.1.01` (`BANK`) e "Caixa" em `1.1.1.02` (`CASH`), criadas pela rotina de
  preenchimento e, em unidade nova, pelo botão "Criar contas padrão" (`ensure-defaults`), que chama a mesma função.

### 2.2 Conta no pagamento e no recebimento

Um resolvedor único diz a folha de uma baixa. Ele é chamado ao registrar **e** ao retomar (M2):

| Baixa | Folha |
|---|---|
| `kind = PAYMENT`, com `bankAccountId` | a folha da conta |
| `kind = PAYMENT`, sem `bankAccountId` | o mapa de hoje (`1.1.1.01` ou `1.1.1.02`); recibo com `debitAccountId` segue como hoje (M3) |
| `kind = ADVANCE` | a conta de adiantamento da unidade (§2.5) |
| `kind = NETTING` | não passa pelo resolvedor: quem lança é a compensação (§2.6) |

Compatibilidade meio × tipo de conta: `Cash` só em `CASH`; `Pix`, `TED` e `Boleto` só em `BANK`. `ProviderBalance`, split
e cartão (`Debit Card` e `Credit Card`, que o PR-0 da venda parcelada põe em `1.1.2.02`) **não aceitam** `bankAccountId`.

Com números. Título a pagar de R$ 500,00, Pix, conta "Banco B" (`1.1.1.03`); título a receber de R$ 200,00, dinheiro,
conta "Cofre" (`1.1.1.04`):

| Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|
| Pagamento | `2.1.2.01` 500,00 | `1.1.1.03` 500,00 | `ap.payment` / pagamento |
| Recebimento | `1.1.1.04` 200,00 | `1.1.2.03` 200,00 | `ar.receipt` / recibo |
| Recebimento no cartão (fora daqui) | `1.1.2.02` | `1.1.2.03` | sem `bankAccountId`: 400 se vier |

**Baixa em lote pelo extrato (M4).** Quando o extrato tem `bankAccountId`, a baixa passa essa conta ao pagamento ou ao
recibo, e a pré-checagem troca "o código fixo é a conta do extrato?" por "o meio combina com o tipo da conta?". Extrato sem
`bankAccountId` segue a regra de hoje.

### 2.3 Transferência, sangria e suprimento

Um lançamento só, com as duas pernas (PRE-ADR §3.3). `sourceType = treasury.transfer`, `sourceId` = id.

| Fato | Débito | Crédito |
|---|---|---|
| Transferência de R$ 1.000,00 do Banco para o Banco B | `1.1.1.03` 1.000,00 | `1.1.1.01` 1.000,00 |
| Sangria de R$ 300,00 do Caixa para o Banco | `1.1.1.01` 300,00 | `1.1.1.02` 300,00 |
| Suprimento de R$ 100,00 do Banco para o Caixa | `1.1.1.02` 100,00 | `1.1.1.01` 100,00 |

**Ordem e queda.** (1) Confere contas, valor e o período da data (`assertPeriodOpenFor`): o que pode recusar vem antes.
(2) Grava a linha `PENDING` com a `clientKey`. (3) `postEntry`, que abre transação própria e é idempotente pela chave.
(4) Marca `POSTED` com o `entryId`. **Caiu depois do 2:** linha `PENDING` sem lançamento. **Caiu depois do 3:** lançamento
sem `POSTED`. A retomada (M10, `sourceType` `treasury.transfer`) **procura o lançamento antes de lançar**
(`findEntryBySource`), como a baixa de título já faz (`ACC/services/PayableService.ts:1553-1570`): achou em vigor, marca
`POSTED`; achou estornado, `CANCELLED` com o `entryId` e alerta; não achou, chama `postEntry`.

**Mês que fechou no meio.** A recusa por período fechado não prova que falta o lançamento: o `postEntry` confere o
período (`PostingService.ts:386`) antes de procurar o que já foi lançado (`:398`). Na recusa, procura **mais uma vez**:
achou, conclui mesmo com o mês fechado, sem alerta. Só sem lançamento a linha vai a `CANCELLED`, com `failureCode =
'period_closed'`: na tela, 400; na retomada, alerta na bandeja (`reconcile_pending_items`, motivo
`ACCOUNTING_PERIOD_NOT_OPEN`) com contas, valor e data, que fecha quando o dono o marca como visto. **Ninguém muda a data
sozinho.** Todas as intenções seguem essa ordem: procurar, lançar, procurar de novo na recusa, só então desfazer.

| Intenção presa, sem lançamento e com o mês fechado | O que a retomada faz | Quem refaz |
|---|---|---|
| Transferência, sangria ou suprimento `PENDING` | `CANCELLED` + alerta | operador, com data aberta |
| Adiantamento `PAYING` | `CANCELLED` + alerta; nada saiu do banco nos livros | operador |
| Devolução de adiantamento `REFUNDING` | volta ao estado anterior (`OPEN` ou `PARTIALLY_APPLIED`) + alerta | operador |
| Compensação `PENDING` | numa transação: cancela as baixas `NETTING`, devolve os saldos dos títulos, `CANCELLED` + alerta | operador |
| Sessão `CLOSING` ou diferença de abertura (a data é hoje) | fica como está, com pendência; não há o que desfazer, a contagem já foi feita | contador reabre o mês; a retomada conclui |
| Qualquer `CANCELLING` (estorno recusado) | fica `CANCELLING`, com pendência, como o `payable.cancel` de hoje | contador reabre, ou o operador pede o cancelamento com outra data de estorno |

**Cancelar:** confere antes se a perna já foi conciliada com extrato (409 `transfer_reconciled`) e o período da data do
estorno; grava `CANCELLING` com data e motivo; `reverseEntry`; marca `CANCELLED`. Retomada pelo mesmo despacho.

`SANGRIA` e `SUPRIMENTO` exigem sessão `OPEN` do caixa envolvido; a origem (sangria) ou o destino (suprimento) é o caixa
da sessão. Conta `PROVIDER` não entra em transferência na v1 (TS-3.5 diz a checagem que falta).

### 2.4 Caixa físico

O esperado é o saldo da folha do caixa no razão, no momento. A sessão não soma vendas (F-DN-1 (a)).

Exemplo do PRE-ADR: abre com R$ 200,00 contados e R$ 200,00 no razão; vendas em dinheiro R$ 350,00; sangria R$ 300,00;
razão = 250,00; contado no fechamento = 245,00.

| Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|
| Falta de R$ 5,00 no fechamento | `4.9` 5,00 | `1.1.1.02` 5,00 | `cash.session.difference` / `<sessão>:close` |
| Sobra de R$ 5,00 no fechamento | `1.1.1.02` 5,00 | `4.9` 5,00 | idem |
| Diferença na abertura (contou 190,00, razão 200,00) | `4.9` 10,00 | `1.1.1.02` 10,00 | `cash.session.difference` / `<sessão>:open` |

**Abrir.** Confere conta `CASH` ativa e, se houver diferença, a conta de diferença e o período de hoje. Cria a sessão
`OPEN` com `openSlot = 'OPEN'`, o contado e o esperado. Segunda abertura ao mesmo tempo: P2002 no slot → 409
`cash_session_already_open`. Depois lança a diferença. **Caiu antes do lançamento:** sessão aberta com diferença gravada
e `openingDiffEntryId` nulo; a retomada (`cash.session`) lança pela chave `<sessão>:open`.

**Fechar.** O PRE-ADR tinha só `OPEN | CLOSED`. Este BRIEF acrescenta **`CLOSING`**, a intenção gravada:

1. Confere: sessão `OPEN`; nenhuma sangria ou suprimento `PENDING` da sessão (409 `cash_session_has_pending_transfer`);
   conta de diferença resolvida e período aberto, se a diferença não for zero; limite de diferença (abaixo).
2. Numa transação, por CAS `OPEN → CLOSING`: grava contado, esperado (lido agora) e quem fechou. Perdeu o CAS: 409.
3. Diferença ≠ 0: `postEntry` com a chave `<sessão>:close`.
4. Numa transação: `CLOSING → CLOSED`, `openSlot = NULL`, `closingDiffEntryId`.

**Caiu entre 2 e 4:** a sessão fica `CLOSING`. Ninguém abre outra (o slot segue ocupado) e sangria é recusada. A retomada
repete 3 e 4 com os números gravados. Venda em dinheiro lançada depois do passo 2 não entra na diferença desta sessão:
aparece na abertura da próxima. Diferença zero: passos 2 e 4 numa transação só, sem lançamento.

**Limite de diferença** (Odoo, PRE-ADR §6.1): `differenceLimitCents` na `BankAccount` do tipo `CASH`, nulo de fábrica. É
controle do dono, por isso não fica na configuração governada (M15). Acima dele só fecha quem passa em `canOverrideCashDifference` (hoje, o dono). Enquanto as rotas forem só do dono (M9), o limite não barra
ninguém; passa a barrar no PR-9.

**Aviso de razão atrasado.** A prévia do fechamento devolve quantas pendências abertas de `sale.settled` e
`sale.finalized` a unidade tem em `reconcile_pending_items`. A conta não separa dinheiro de outros meios; a tela diz
"vendas ainda sem lançamento", sem dizer "em dinheiro".

### 2.5 Adiantamento a fornecedor

Exemplo: adianta R$ 400,00 por Pix; a nota chega de R$ 1.000,00; aplica e paga o resto.

| Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|
| Adiantamento pago | `1.1.2.05` 400,00 | banco 400,00 | `ap.advance` / id |
| Nota lançada (como hoje) | despesa ou estoque 1.000,00 | `2.1.2.01` 1.000,00 | `ap.payable` / título |
| Aplicado ao título | `2.1.2.01` 400,00 | `1.1.2.05` 400,00 | `ap.payment` / pagamento `ADVANCE` |
| Resto pago | `2.1.2.01` 600,00 | banco 600,00 | `ap.payment` / pagamento |
| Fornecedor devolve o saldo (caso à parte, adiantamento não aplicado) | banco 400,00 | `1.1.2.05` 400,00 | `ap.advance.refund` / id |

- **Pagar o adiantamento:** confere fornecedor (`SUPPLIER`), a retenção (abaixo), conta, meio, conta de adiantamento e
  período; grava
  `PAYING` com `clientKey`; `postEntry`; `OPEN`. Queda e mês fechado: iguais aos da transferência (§2.3). **Clique
  duplo:** a mesma `clientKey` devolve o mesmo adiantamento, sem segundo lançamento.
- **Aplicar:** mesmo fornecedor do título. Numa transação: CAS no adiantamento (`appliedCents += x` só se o saldo
  comporta), `claimForPayment` no título (o CAS de soma que já existe) e a linha de pagamento `kind = ADVANCE`,
  `method = 'NONE'`, `supplierAdvanceId` e `originKey = 'advance:<id>:<clientKey>'` (única por unidade: o clique duplo
  devolve a mesma baixa, mesmo com saldo para duas). Depois o lançamento e a finalização, pelo caminho de dois commits do
  `registerPayment`. **Queda entre os commits:** quem retoma é o `reconcilePayables`, pelo resolvedor (§2.2).
- **Desfazer a aplicação:** `cancelPayment` aceita `ADVANCE`; a transação que conclui o cancelamento devolve o valor ao
  `appliedCents`.
- **Devolução:** só do saldo inteiro, uma vez. `REFUNDING` gravado antes, `postEntry` com `ap.advance.refund` / id,
  `REFUNDED`.
- **Cancelar** (digitou errado): só sem aplicação e sem devolução. `CANCELLING`, `reverseEntry`, `CANCELLED`.
- **Para a alçada (`ALCADA-PAGAMENTO`, F-DN-5 (b), ratificado):** o adiantamento é saída para fora da empresa e passa
  pela alçada quando ela existir. Este nó entrega o que ela lê: a `clientKey` (o alvo do pedido, antes de o adiantamento
  existir) e a soma, dentro de transação, do saldo em aberto de adiantamentos do fornecedor. O valor comparado com o
  limite é o do adiantamento mais essa soma. Aplicar, compensar, receber devolução, sangrar e transferir ficam fora da
  alçada.
- **Amarre:** Σ (valor − aplicado − devolvido) dos adiantamentos vivos = saldo da conta de adiantamento.

**Retenção na fonte no adiantamento.** A retenção nasce no próprio adiantamento de serviço. **Fato de 01/01/2027 em
diante** (o caso do primeiro cliente): IN RFB 2.356/2026, art. 10, "sobre qualquer forma de pagamento, inclusive os
pagamentos antecipados em decorrência da prestação de serviços para entrega futura"; ela entra em vigor em 01/01/2027
(art. 147) e revoga a IN SRF 459/2004 (art. 146 IV "g"). **Fato até 31/12/2026:** IN SRF 459/2004, art. 1º § 7º II, com
a mesma regra. O RIR/2018, arts. 714, 716 e 718, alcança o que é pago ou creditado
([dossiê](../../pesquisas-legais/retencao-adiantamento-compensacao/relatorio.md) §1 a §3). Pagar o adiantamento cheio e
acertar na aplicação deixaria o imposto atrasado. A regra do sistema não muda na virada: quem decide é o cálculo, pela
data do adiantamento.

- **O que a v1 faz: recusa na hora de adiantar.** O adiantamento declara do que se trata: `purpose = GOODS | SERVICE`.
  Com `SERVICE`, o serviço chama o `planejar` que já existe (M19) para os dois eventos (`RECOGNITION` e `SETTLEMENT`), com
  o valor e a data do adiantamento. Qualquer linha com valor maior que zero → 400 `advance_withholding_required`, com a
  mensagem "Este fornecedor sofre retenção na fonte. Lance a conta a pagar com a nota e pague por ela." Nada é gravado.
- **Por que pelo cálculo, e não só pelo perfil:** o cálculo já sabe quando não há retenção: quem paga é do Simples (não
  retém CSRF, mas retém IRRF), beneficiário optante com declaração, valor na dispensa, e a regra de 2027. Olhar só as
  marcas do perfil recusaria esses casos sem motivo. A recusa vale para qualquer tributo da linha (IRRF, CSLL, COFINS,
  PIS, INSS e ISS); INSS e ISS não estão no dossiê e entram por cautela (leitura da sessão).
- **Com `GOODS`** não há checagem: a Lei 10.833, art. 30, só lista serviços. A pessoa declara; a tela mostra o aviso
  "adiantamento por mercadoria não retém imposto; para serviço, escolha serviço".
- **Fornecedor sem perfil de retenção:** passa, como passa hoje o pagamento de um título dele. O cadastro do perfil é a
  fonte única de "quem sofre retenção".
- **Segunda trava, na aplicação:** título cuja baixa geraria CSRF (M13) não recebe adiantamento aplicado: 400
  `advance_withholding_unsupported`. Fecha o caminho "declarou mercadoria e aplicou em nota de serviço".

**Opção estrutural, não incluída: reter no próprio adiantamento.** Exemplo só com a contribuição, pagador no Presumido,
serviço de R$ 1.000,00. Em 2027 (só CSLL, a 1%: IN RFB 2.356/2026, art. 6º; grau V): D `1.1.2.05` 1.000,00 / C banco 990,00 /
C CSLL a recolher 10,00. Em 2026 (CSRF de 4,65%): C banco 953,50 / C tributos a recolher 46,50. Nos dois nasce o título
de imposto. Tamanho medido no código: `gravar` só grava retenção presa a um título a pagar (M19), então faltam (1) retenção
e título de imposto com origem no adiantamento, com migração; (2) abater o que já foi retido quando a nota chega, no
reconhecimento (IRRF) e na baixa (CSRF), para não reter duas vezes; (3) a EFD-Reinf do pagamento antecipado. São cerca de
3 PRs em código fiscal, com revisor. Não cabe em um PR a mais; está na caixa como `L-20261222-165252-1bfd`. A recusa é
contenção declarada até lá.

**Contas `1.1.2.05` e `4.9`.** Não entram no plano padrão (evita o choque do E25 do PRE-ADR e a exigência de código
referencial). Cada uma é um campo de `AccountingScopeSettings`; campo preenchido manda. Com o campo vazio: se
o código está livre, cria a conta por `createAccount`; se o código existe com a mesma natureza e o mesmo nome
normalizado, usa essa. **Nunca grava o campo**: com contador ativo, gravar daria 409 (M15). Se existe diferente, 400 `…_account_not_configured` e o dono escolhe na tela de configuração.
`createAccount` exige `canManage` (M6): funcionário nunca cria; recebe o 400.

### 2.6 Compensação a pagar × a receber

Desenho ratificado (F-VR-15 (a)): vínculo 1↔1 cliente ↔ fornecedor, sugerido pelo `taxId` igual; compensação explícita,
só de títulos vencidos, pelo menor dos dois totais.

Exemplo: o salão deve R$ 500,00 ao parceiro (título vencido) e o parceiro deve R$ 120,00 (título vencido).

| Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|
| Compensação | `2.1.2.01` 120,00 | `1.1.2.03` 120,00 | `netting` / id |
| Depois | a pagar fica com R$ 380,00 em aberto; a receber fica quitado | | |

**Ordem e queda.** O PRE-ADR da venda tinha `ACTIVE | CANCELLED`. Este BRIEF acrescenta `PENDING` e `CANCELLING`.

1. Confere antes: vínculo vivo; cada título do par certo, vencido (`dueDate` < hoje da unidade), aberto ou parcial; título
   de imposto retido fora; título a pagar cuja baixa geraria retenção fora (400 `netting_withholding_unsupported`: a
   leitura mais segura de "qualquer forma de pagamento" alcança a compensação: IN RFB 2.356/2026, art. 10, de 2027 em
   diante; IN SRF 459/2004, art. 1º § 7º II, até 31/12/2026; P-TS-1);
   período da data.
2. Numa transação: cria a compensação `PENDING` com `clientKey` e valor; faz o CAS de soma em cada título (mais antigo
   primeiro; o último pode ficar parcial); cria as baixas `kind = NETTING`, `method = 'NONE'`, com `nettingId`. Qualquer
   CAS perdido desfaz a transação inteira: 409, nada gravado.
3. `postEntry`, um lançamento com o total.
4. Numa transação: finaliza cada título, grava `entryId` nas baixas e marca `ACTIVE`.

**Caiu entre 2 e 4:** títulos em trânsito com baixa `NETTING` sem lançamento. O `reconcilePayables` e o
`reconcileReceivables` **pulam** baixa `NETTING` (senão lançariam pelo meio, M2); quem retoma é o despacho `netting`, que
repete 3 e 4. **Cancelar:** `CANCELLING`, `reverseEntry`, cancela as baixas e devolve os saldos numa transação,
`CANCELLED`.

`cancelPayment` e `cancelReceipt` recusam baixa `NETTING` (molde M11): desfaz-se pela compensação. Cancelar um título com
baixa `ADVANCE` ou `NETTING` viva já é recusado pelo código de hoje, sem mudança: a checagem de baixa ativa não filtra
`kind` (M20). Fica só o teste que prende isso.

### 2.7 Permissão e rotas

Família nova `treasury`, **só dono** em `tenantMemberGate.ts`. A policy ganha `canReadTreasury`, `canOperateTreasury`,
`canConfigureTreasury`, `canOperateCashier` e `canOverrideCashDifference`. Hoje, ler, operar e operar caixa respondem
como `canManagePayable`; configurar e passar do limite respondem como `canManage`. O PR-9 troca a
resposta pelas capacidades `finance.treasury` e `finance.cashier` e abre a família ao funcionário, depois do `UT-3`.
Erro de regra é sempre 400 ou 409; sem permissão é 403; id de outra unidade é 404. Nunca 401.

### 2.8 Tela

Aba nova **Tesouraria** em `AccountingView` (`?tab=tesouraria`), com quatro partes: Contas, Caixa, Adiantamentos e
Compensação. Os modais de pagar e de receber título ganham o campo "Conta", que só lista contas ativas do tipo que
combina com o meio; vazio = "Conta padrão do meio". A importação de extrato troca "conta contábil" por "conta" (com a
opção antiga para folha sem conta). Textos no namespace `accounting`, em pt e en.

## 3. Checklist numerado

Cada item vira um commit com o id no título.

**PR-0 — contrato**

- **TS-0.1** Migração única, aditiva, com prólogo defensivo (SQLite não desfaz pela metade): tabelas `bank_accounts`,
  `treasury_transfers`, `cash_sessions`, `supplier_advances`, `counterparty_links`, `nettings`; colunas anuláveis
  `bankAccountId` em `BankStatement`, `PaymentAccount`, `PayablePayment` e `ReceivableReceipt`; `supplierAdvanceId` e
  `nettingId` em `PayablePayment`; `nettingId` em `ReceivableReceipt`; `supplierAdvanceAccountId`,
  `cashDifferenceAccountId` em `AccountingScopeSettings`; `originKey` anulável em
  `PayablePayment`, com `@@unique([userId, unitId, originKey])` (espelha a `ReceivableReceipt.originKey` da venda
  parcelada). Nenhuma coluna obrigatória em
  tabela existente. Rodar duas vezes dá o mesmo banco.
- **TS-0.2** `ACC/models/Treasury.model.ts`: tipos de conta, estados, tipos de transferência, a tabela meio × tipo de
  conta e os códigos de erro. `SETTLEMENT_KINDS` ganha `ADVANCE` e `NETTING`, **no fim, sem reordenar**.
- **TS-0.3** DTOs Zod `.strict()` da §4 e o snapshot de shape, inserindo sem reordenar.

**PR-1 — contas e saldo (servidor)**

- **TS-1.1** Repositório e `BankAccountService`: criar (dois passos, §2.1), adotar, editar rótulo e dados bancários,
  arquivar, desarquivar. `glAccountId` e `kind` são imutáveis.
- **TS-1.2** Listar com saldo: uma chamada de `balancesAsOf`; `balanceCents` como texto; `defaultsMissing` quando falta
  "Banco" ou "Caixa"; lista das folhas sob `1.1.1` sem conta; `unlinkedSources` com o motivo (§2.1).
- **TS-1.3** Função `ensureBankAccounts(scope)` e o CLI `server/src/jobs/backfillBankAccountsCli.ts` (`--dry-run`, por
  unidade ou todas): cria "Banco" e "Caixa" quando as folhas existem; uma conta por `glAccountId` achado em
  `BankStatement` (`BANK`) e em `PaymentAccount` (`PROVIDER`); grava `bankAccountId` nessas linhas; folha usada pelos dois
  nasce `BANK` com `reviewNote = 'SHARED_LEAF'`. Folha fora de `1.1.1`, que não é do Ativo ou que não aceita lançamento:
  **não cria conta** e não grava `bankAccountId` (§2.1); o relatório do CLI lista a origem e o motivo. Não escreve
  lançamento nem `bankAccountId` em pagamento antigo.
- **TS-1.4** Controller, rotas `/api/treasury/accounts*`, factory, OpenAPI (guarda de contagem de caminhos), entrada
  `dono('treasury')` no gate, métodos novos da policy (§2.7) e, na allowlist do `auditCanonical.ts`, os eventos
  `treasury.account.created`, `.updated`, `.archived`, `.unarchived` **e todos os dos PR-3, 5, 6 e 7** (fora da lista, `:503` lança erro).

**PR-2 — conta no pagamento, no recebimento e no extrato (servidor)**

- **TS-2.1** Resolvedor único da folha da baixa (§2.2), usado em `PayableService.ts:777` e `:1559` e em
  `ReceivableService.ts:313`, `:709` e `:834`. Depois dele, nenhuma chamada direta a `resolvePaymentMethodAccount` ou
  `resolveReceiptMethodAccount` sobra nesses serviços.
- **TS-2.2** Pagar título aceita `bankAccountId`: confere unidade, `ACTIVE` e meio × tipo, **antes** do CAS; grava na
  linha; lança na folha da conta.
- **TS-2.3** Receber título: o mesmo. `ProviderBalance`, split e cartão recusam `bankAccountId` (400
  `bank_account_not_applicable`).
- **TS-2.4** Importar extrato aceita `bankAccountId` no lugar de `glAccountId`; com os dois, têm de apontar a mesma folha
  (400 `statement_account_mismatch`). Importar por `glAccountId` de folha que tem conta grava o `bankAccountId` sozinho;
  de folha que não serve (M21), aceita como hoje e devolve o aviso `LEAF_OUTSIDE_CASH` (ou o motivo que couber).
- **TS-2.5** Baixa em lote: extrato com `bankAccountId` passa a conta ao pagamento ou ao recibo, e a pré-checagem de
  `BankSettlementService.ts:683-688` vira meio × tipo. Extrato sem conta: comportamento de hoje.
- **TS-2.6** Leitura: pagamento e recibo devolvem `bankAccountId` e `bankAccountLabel` (nulos = conta padrão do meio).

**PR-3 — transferência (servidor)**

- **TS-3.1** `TreasuryTransferService.create` na ordem da §2.3, com `clientKey`.
- **TS-3.2** `cancel`, com as duas pré-checagens e o `CANCELLING`.
- **TS-3.3** Retomada: casos `treasury.transfer` e `treasury.transfer.cancel` no despacho de
  `accountingSyncReconcile.job.ts` (M10); linha `PENDING` ou `CANCELLING` com mais de 5 minutos vira pendência. Mês
  fechado: a ordem e a tabela da §2.3, que valem também nas retomadas dos PR-5, PR-6 e PR-7.
- **TS-3.4** Rotas `/api/treasury/transfers*`, listagem por conta e período, eventos `treasury.transfer.posted` e
  `.cancelled`.
- **TS-3.5** Checagem antes de liberar `PROVIDER`: ler como o saque do provedor ao banco é lançado hoje pelo extrato
  `mp_release`. Se nada lança, o implementador libera `PROVIDER → BANK` neste item; se já lança, a recusa fica e o PR
  diz onde. Sem ler, fica a recusa (400 `transfer_provider_unsupported`).
- **TS-3.6** Estorno por fora: a guarda `SUBLEDGER_OWNED_ENTRY` do `reverseEntry` (hoje só `ar.` e `ap.`) passa a cobrir
  `treasury.`, `cash.session.` e `netting`; os serviços daqui estornam com `automaticWriter` (`L-20261222-194418-3e4b`).

**PR-4 — tela: contas, saldo, transferência e conta nos modais**

- **TS-4.1** `my-app/lib/services/treasury.service.ts` e a aba Tesouraria com a parte Contas: lista com saldo e link
  para o razão da folha, criar, adotar, editar, arquivar, "Criar contas padrão", selo "conferir" (`reviewNote`) e o
  bloco "Extratos e contas de cobrança fora do caixa" (`unlinkedSources`), com o motivo e o que fazer.
- **TS-4.2** Modal de transferência e lista de transferências, com cancelar.
- **TS-4.3** Campo "Conta" nos modais de pagar e de receber título e na importação de extrato.
- **TS-4.4** Quatro estados em cada parte (vazio, carregando, erro com "tentar de novo", sem permissão), 375 px, só
  teclado, textos pt e en.

**PR-5 — caixa (servidor)**

- **TS-5.1** Resolver ou criar a conta de diferença (§2.5, última parte) e os dois campos novos no DTO e no serviço de
  `AccountingScopeSettings`. Teste que prende `4.9` na seção `expenses` da DRE (M7).
- **TS-5.2** `CashSessionService.open` (§2.4).
- **TS-5.3** Prévia do fechamento: esperado, pendências de venda, limite.
- **TS-5.4** `close` com `CLOSING` e o limite.
- **TS-5.5** Sangria e suprimento: `TreasuryTransferService` aceita os dois tipos com `cashSessionId`, com as regras da
  §2.3.
- **TS-5.6** Retomada `cash.session`; rotas `/api/treasury/cash-sessions*`; eventos `cash.session.opened`, `.closed` e
  `.difference_posted`.

**PR-6 — adiantamento a fornecedor (servidor)**

- **TS-6.1** Resolver ou criar a conta de adiantamento; `SupplierAdvanceService.create`, com `purpose` e a recusa
  `advance_withholding_required` pelo `planejar` (§2.5), **antes** de gravar a intenção. O serviço recebe o
  `WithholdingService` por injeção, como o `PayableService`; sem ele configurado, `SERVICE` é recusado (falha fechada).
- **TS-6.2** `apply`, com os dois CAS na mesma transação, a `originKey` e a recusa por CSRF; o resolvedor passa a responder `ADVANCE`.
- **TS-6.3** `cancelPayment` de baixa `ADVANCE` devolve o `appliedCents` na transação que conclui.
- **TS-6.4** `refund` e `cancel`.
- **TS-6.5** Amarre (subrazão × razão) na resposta da listagem; `sumOpenBySupplier(scope, counterpartyId, tx)` no
  repositório, para a alçada; retomadas `ap.advance`, `ap.advance.refund` e
  `ap.advance.cancel`; rotas; eventos `supplier_advance.paid`, `.applied`, `.refunded` e `.cancelled`.
- **TS-6.6** Varredura: todo lugar que soma `PayablePayment` ou `ReceivableReceipt` como dinheiro sem filtrar `kind`.
  O implementador roda a busca, cola o resultado no PR e corrige o que somar `ADVANCE` ou `NETTING` como saída de caixa.

**PR-7 — compensação (servidor)**

- **TS-7.1** `CounterpartyLink`: sugestões por `taxId` igual (não nulo) entre um `CUSTOMER` e um `SUPPLIER` sem vínculo;
  criar; desfazer (só sem compensação `PENDING` ou `ACTIVE`).
- **TS-7.2** `NettingService.create` na ordem da §2.6.
- **TS-7.3** `reconcilePayables` e `reconcileReceivables` pulam baixa `NETTING`; `cancelPayment` e `cancelReceipt` a
  recusam. Teste, sem código novo: `cancelPayable` e `cancelReceivable` recusam título com baixa `ADVANCE` ou `NETTING`
  viva (M20).
- **TS-7.4** `cancel` e as retomadas `netting` e `netting.cancel`.
- **TS-7.5** Rotas, eventos `counterparty_link.created`, `.removed`, `netting.posted` e `.cancelled`.

**PR-8 — tela: caixa, adiantamento e compensação**

- **TS-8.1** Parte Caixa: abrir, sangria, suprimento, prévia e fechar, com o aviso de vendas sem lançamento e o estado
  "fechamento em andamento" (`CLOSING`) com "tentar de novo".
- **TS-8.2** Parte Adiantamentos: pagar (com a escolha obrigatória "mercadoria ou serviço" e a mensagem da recusa por
  retenção, com atalho para lançar a conta a pagar), lista com saldo e amarre, aplicar, devolver, cancelar. No modal de pagar título,
  aviso "há adiantamento aberto deste fornecedor" com atalho para aplicar. Nunca aplica sozinho.
- **TS-8.3** Parte Compensação: sugestões de vínculo, vínculos, montar compensação com os títulos vencidos dos dois
  lados e o valor que será compensado, lista e cancelar.
- **TS-8.4** Quatro estados, 375 px, só teclado, pt e en.

**PR-9 — abrir ao funcionário (espera o `UT-3`)**

- **TS-9.1** `finance.treasury` e `finance.cashier` no catálogo (`capabilities.ts`), na ordem combinada com o nó
  `USUARIOS-DO-TENANT`.
- **TS-9.2** A policy passa a responder pelas capacidades; `tenantMemberGate.ts` abre a família `treasury` nas rotas de
  leitura, transferência e caixa. Cadastro de conta, configuração e vínculo seguem só do dono.

## 4. Contratos (esboço em Zod)

```ts
const cents = z.number().int().positive().max(MAX_CENTS);
const day = z.string().refine(isValidDateOnly);          // dia de calendário, nunca instante
const clientKey = z.string().min(8).max(64);             // gerada pela tela; única por unidade em cada tabela

CreateBankAccountDto = z.object({ unitId, kind: z.enum(['BANK', 'CASH', 'PROVIDER']), label: z.string().trim().min(1).max(80),
  bankCode: z.string().max(10).optional(), branch: z.string().max(20).optional(), number: z.string().max(30).optional(),
  adoptGlAccountId: z.string().optional() }).strict();   // sem adoptGlAccountId: cria a folha
UpdateBankAccountDto = z.object({ unitId, label, bankCode, branch, number, reviewNote: z.null().optional(),
  differenceLimitCents: z.number().int().min(0).max(MAX_CENTS).nullable() }).strict(); // campos opcionais; o limite só em CASH, senão 400
BankAccountView = { id, kind, label, bankCode, branch, number, glAccountId, glAccountCode, status, reviewNote, differenceLimitCents: number | null, balanceCents: string };
UnlinkedSource = { source: 'BANK_STATEMENT' | 'PAYMENT_ACCOUNT', glAccountId, glAccountCode, count: number,
  reviewNote: 'LEAF_OUTSIDE_CASH' | 'LEAF_NOT_ASSET' | 'LEAF_NOT_POSTABLE' };   // calculado na leitura

// pagar e receber título: os DTOs que existem ganham
bankAccountId: z.string().optional()
// importar extrato: o DTO ganha bankAccountId opcional; glAccountId passa a opcional; um dos dois é obrigatório

CreateTransferDto = z.object({ unitId, kind: z.enum(['TRANSFER', 'SANGRIA', 'SUPRIMENTO']).default('TRANSFER'),
  fromAccountId: z.string(), toAccountId: z.string(), amountCents: cents, date: day, memo: z.string().max(255).optional(),
  cashSessionId: z.string().optional(), clientKey }).strict();
CancelTransferDto = z.object({ unitId, reversalDate: day, reason: z.string().max(255).optional() }).strict();

OpenCashSessionDto  = z.object({ unitId, cashAccountId: z.string(), countedCents: z.number().int().min(0).max(MAX_CENTS),
  notes: z.string().max(500).optional() }).strict();
CloseCashSessionDto = z.object({ unitId, countedCents: z.number().int().min(0).max(MAX_CENTS), notes }).strict();
ClosingPreview = { expectedCents: string, pendingSalePostings: number, differenceLimitCents: string | null };

CreateSupplierAdvanceDto = z.object({ unitId, counterpartyId: z.string(), purpose: z.enum(['GOODS', 'SERVICE']), // obrigatório, sem padrão
  amountCents: cents, paidAt: day,
  method: z.enum(['Cash', 'Pix', 'TED', 'Boleto']), bankAccountId: z.string().optional(), clientKey }).strict();
ApplySupplierAdvanceDto  = z.object({ unitId, payableId: z.string(), amountCents: cents, date: day, clientKey }).strict();
RefundSupplierAdvanceDto = z.object({ unitId, date: day, method, bankAccountId: z.string().optional() }).strict();

CreateCounterpartyLinkDto = z.object({ unitId, customerId: z.string(), supplierId: z.string() }).strict();
CreateNettingDto = z.object({ unitId, linkId: z.string(), date: day, payableIds: z.array(z.string()).min(1).max(50),
  receivableIds: z.array(z.string()).min(1).max(50), clientKey }).strict();
```

Tabelas novas, todas com `userId`, `unitId`, `createdById`, `createdAt`, `updatedAt` (escopo = `AccountingScope`):

```prisma
BankAccount      { kind; label; bankCode?; branch?; number?; glAccountId /* Restrict, imutável */; status /* ACTIVE|ARCHIVED */;
                   reviewNote?; differenceLimitCents BigInt?; @@unique([userId, unitId, glAccountId]) }
TreasuryTransfer { kind; fromAccountId; toAccountId; amountCents BigInt; date; memo?; cashSessionId?; clientKey;
                   status /* PENDING|POSTED|CANCELLING|CANCELLED */; entryId?; cancelReversalDate?; cancelReason?; failureCode?;
                   @@unique([userId, unitId, clientKey]) }
CashSession      { cashAccountId; status /* OPEN|CLOSING|CLOSED */; openSlot? /* 'OPEN' até fechar */;
                   openedById; openedAt; openingCountedCents; openingExpectedCents; openingDiffEntryId?;
                   closedById?; closedAt?; closingCountedCents?; closingExpectedCents?; closingDiffEntryId?; notes?;
                   @@unique([userId, unitId, cashAccountId, openSlot]) }
SupplierAdvance  { counterpartyId; purpose /* GOODS|SERVICE */; amountCents; appliedCents @default(0); refundedCents @default(0); paidAt; method;
                   bankAccountId?; clientKey; entryId?; refundEntryId?; cancelReversalDate?; cancelReason?; failureCode?;
                   status /* PAYING|OPEN|PARTIALLY_APPLIED|APPLIED|REFUNDING|REFUNDED|CANCELLING|CANCELLED */;
                   @@unique([userId, unitId, clientKey]) }
CounterpartyLink { customerId; supplierId; deletedAt?;   // 1↔1 entre vínculos vivos: slot anulável, como em M17
                   customerSlot?; supplierSlot?; @@unique([userId, unitId, customerSlot]) @@unique([userId, unitId, supplierSlot]) }
Netting          { linkId; date; amountCents; clientKey; entryId?; cancelReversalDate?; cancelReason?; failureCode?;
                   status /* PENDING|ACTIVE|CANCELLING|CANCELLED */; @@unique([userId, unitId, clientKey]) }
```

**Bordas, por comando.**

| Borda | Resposta |
|---|---|
| Dado antigo | Pagamento, recibo e extrato com `bankAccountId` nulo são lidos como hoje: folha pelo meio (ou `glAccountId`, no extrato). Nenhuma leitura exige a coluna. Baixa antiga tem `kind = PAYMENT` por padrão |
| Repetição | Mesma `clientKey` (transferência, adiantamento, aplicação de adiantamento, compensação): devolve a linha que já existe, 200, sem segundo lançamento. Abrir caixa já aberto: 409. Fechar sessão `CLOSED`: devolve a sessão. Arquivar arquivada, `ensure-defaults` e a rotina de preenchimento: sem efeito na 2ª vez. Cancelar o que já está `CANCELLED`: devolve a linha |
| Concorrência | Abrir caixa: o `@@unique` do slot decide; o segundo leva 409. Fechar: CAS `OPEN → CLOSING`. Aplicar adiantamento e compensar: CAS de soma no adiantamento e em cada título, na mesma transação; quem perde leva 409 e nada fica gravado. Criar conta: P2002 no código tenta o próximo, até 3 vezes. Resto de execução anterior (`PENDING`, `PAYING`, `CLOSING`, `CANCELLING`, `REFUNDING`): a chamada repetida conclui em vez de recomeçar |
| Uso errado | Corpo fora do schema, contas iguais, valor zero, meio que não combina, conta arquivada, título não vencido na compensação, fornecedor diferente, saldo insuficiente no adiantamento: 400 com código nomeado. Id que não existe ou de outra unidade: 404. Estado que não aceita a ação: 409 |
| Quem pode | Até o PR-9: só o dono (gate, M9), e a policy da §2.7 dentro do serviço. Depois: leitura e transferência com `finance.treasury`; caixa com `finance.cashier`; cadastro, configuração, vínculo e passar do limite, só o dono |
| Contagem | O limite de diferença compara `|contado − esperado|` da sessão, a cada fechamento; não acumula. A tentativa de criar folha conta até 3 por chamada |
| Limite que recusa × só impresso | Recusam: limite de diferença de caixa (403 para quem não pode passar), saldo do adiantamento, saldo do título, 50 títulos por lado na compensação. Só mostrado: pendências de venda na prévia do fechamento |
| Efeito ao lado | Lançamentos: só por `postEntry` e `reverseEntry`. Folha nova: só por `createAccount`. Pendência: `reconcile_pending_items`, pelos repórteres que já existem. Auditoria: eventos da allowlist, emitidos na transação que conclui cada passo |
| Formato gravado | `sourceType`: `treasury.transfer`, `cash.session.difference`, `ap.advance`, `ap.advance.refund`, `netting`; baixa de adiantamento usa o `ap.payment` que já existe. `sourceId`: o id da linha, ou `<sessão>:open` e `<sessão>:close`. `method = 'NONE'` nas baixas sem caixa (precedente `WITHHOLDING_METHOD`). Dinheiro sempre em centavos inteiros (`BigInt` no banco, texto na resposta de saldo) |

## 5. Testes-guarda que falhariam hoje

1. Pagar título por Pix com conta "Banco B": hoje o DTO `.strict()` recusa o campo. Depois: crédito em `1.1.1.03`.
2. Pagamento com conta, lançamento apagado à mão, `reconcilePayables`: sem o TS-2.1 o lançamento volta em `1.1.1.01`.
3. Baixa em lote de extrato do "Banco B": hoje `method_account_mismatch`.
4. Duas aberturas do mesmo caixa em paralelo: uma só passa (roda no CI; no Windows o SQLite serializa).
5. Fechamento com falha injetada depois do `CLOSING`: a retomada lança a diferença uma vez só.
6. Compensação com falha injetada depois do passo 2, seguida de `reconcilePayables`: nenhum `ap.payment` nasce.
7. Balancete por unidade antes e depois da rotina de preenchimento: igual, conta a conta.
8. `tenantMemberGate.inventory.test.ts`: a família `treasury` tem entrada.
9. Adiantamento de serviço a fornecedor com perfil `csrf`, pagador no Presumido: tem de dar 400. Se alguém tirar a
   checagem, o adiantamento sai cheio, sem retenção, e o teste falha.

## Critérios de aceite (DoR)

Contas, pagamento e extrato:

1. **Dado** uma unidade com lançamentos em `1.1.1.01` e `1.1.1.02`, um extrato em `1.1.1.01` e nenhuma `BankAccount`,
   **quando** a rotina de preenchimento roda duas vezes, **então** existem "Banco" e "Caixa", o extrato tem
   `bankAccountId`, a 2ª rodada não cria nada e o balancete da unidade é idêntico ao de antes, conta a conta —
   *Verificação:* `*.integration.test.ts`
2. **Dado** uma folha usada por um extrato e por uma `PaymentAccount`, **quando** a rotina roda, **então** nasce uma conta
   `BANK` com `reviewNote = 'SHARED_LEAF'` — *Verificação:* `*.integration.test.ts`
3. **Dado** o dono, **quando** cria a conta "Banco B", **então** nasce a folha `1.1.1.03` e a conta, e a listagem devolve
   `balanceCents = "0"` — *Verificação:* `*.acceptance.test.ts`
4. **Dado** um título a pagar de R$ 500,00, **quando** é pago por Pix com a conta "Banco B", **então** o lançamento é
   D `2.1.2.01` 500,00 / C `1.1.1.03` 500,00 e o saldo de "Banco" não muda — *Verificação:* `*.integration.test.ts`
5. **Dado** o pagamento do critério 4 sem o lançamento (falha injetada depois do CAS), **quando** `reconcilePayables`
   roda, **então** o lançamento reposto credita `1.1.1.03` — *Verificação:* `*.integration.test.ts`
6. **Dado** um título pago sem `bankAccountId`, **quando** é lido, **então** o lançamento é o de hoje e a resposta traz
   `bankAccountId: null` — *Verificação:* `*.integration.test.ts`
7. **Dado** um pagamento em dinheiro, **quando** vem com uma conta `BANK`, **então** 400
   `bank_account_method_mismatch` e o título segue aberto, sem linha de pagamento — *Verificação:* `*.integration.test.ts`
8. **Dado** um extrato importado na conta "Banco B" e um título a receber, **quando** a baixa em lote confirma por Pix,
   **então** o recibo debita `1.1.1.03` e a linha do extrato casa — *Verificação:* `*.integration.test.ts`
9. **Dado** uma conta com saldo diferente de zero, **quando** o dono arquiva, **então** 400 `account_has_balance` —
   *Verificação:* `*.integration.test.ts`
10. **Dado** uma conta da unidade B, **quando** a unidade A a usa num pagamento ou a lê, **então** 404 —
    *Verificação:* `*.acceptance.test.ts`

Transferência e caixa:

11. **Dado** "Banco" e "Banco B", **quando** se transferem R$ 1.000,00, **então** há um lançamento D `1.1.1.03` /
    C `1.1.1.01` e a transferência está `POSTED`; **quando** a mesma `clientKey` é enviada de novo, **então** volta a
    mesma linha e o razão tem um lançamento só — *Verificação:* `*.acceptance.test.ts`
12. **Dado** uma transferência `PENDING` sem lançamento (falha injetada), **quando** a retomada roda, **então** fica
    `POSTED` com um lançamento — *Verificação:* `*.integration.test.ts`
13. **Dado** período fechado na data, **quando** se cria a transferência, **então** 400 e nenhuma linha é gravada —
    *Verificação:* `*.integration.test.ts`
14. **Dado** contas iguais, valor zero, conta arquivada ou conta `PROVIDER`, **quando** se cria a transferência,
    **então** 400 com código próprio — *Verificação:* `*.test.ts`
15. **Dado** o caixa com R$ 200,00 no razão, **quando** o operador abre contando R$ 200,00, recebe R$ 350,00 em vendas
    em dinheiro **sem tocar na sessão**, faz sangria de R$ 300,00 e fecha contando R$ 245,00, **então** a prévia mostra
    esperado 250,00, e o fechamento lança D `4.9` 5,00 / C `1.1.1.02` 5,00 e deixa a sessão `CLOSED` —
    *Verificação:* `*.acceptance.test.ts`
16. **Dado** nenhuma sessão aberta, **quando** uma venda em dinheiro é registrada, **então** ela é aceita como hoje
    (F-DN-1 (a)) — *Verificação:* `*.integration.test.ts`
17. **Dado** um caixa com sessão aberta, **quando** outra abertura chega, **então** 409 `cash_session_already_open` —
    *Verificação:* `*.integration.test.ts`
18. **Dado** uma sessão `CLOSING` sem lançamento de diferença (falha injetada), **quando** a retomada roda duas vezes,
    **então** há um lançamento de diferença e a sessão está `CLOSED` — *Verificação:* `*.integration.test.ts`
19. **Dado** `4.9` criada pelo usuário com outro nome, **quando** um fechamento com diferença é pedido, **então** 400
    `cash_difference_account_not_configured` e a sessão segue `OPEN`; **dado** contador ativo e `4.9` livre, a conta nasce, a
    diferença é lançada e o dono grava o limite com 200 — *Verificação:* `*.integration.test.ts`
20. **Dado** sangria sem sessão aberta do caixa, **quando** é pedida, **então** 400 `cash_session_required` —
    *Verificação:* `*.integration.test.ts`

Adiantamento e compensação:

21. **Dado** um adiantamento de R$ 400,00 e um título de R$ 1.000,00 do mesmo fornecedor, **quando** se aplica o
    adiantamento e se paga o resto, **então** os lançamentos são os da §2.5, `1.1.2.05` zera, o título fica `PAID` e o
    amarre dá diferença 0 — *Verificação:* `*.acceptance.test.ts`
22. **Dado** um adiantamento com saldo de R$ 100,00, **quando** duas aplicações de R$ 100,00 chegam, **então** uma passa
    e a outra recebe 409, sem baixa gravada — *Verificação:* `*.integration.test.ts`
23. **Dado** um adiantamento de outro fornecedor, **quando** se aplica ao título, **então** 400
    `advance_supplier_mismatch` — *Verificação:* `*.integration.test.ts`
24. **Dado** uma baixa `ADVANCE`, **quando** é cancelada, **então** o lançamento é estornado, o título reabre e o
    `appliedCents` volta — *Verificação:* `*.integration.test.ts`
25. **Dado** cliente e fornecedor com o mesmo `taxId`, vinculados, um título a pagar vencido de R$ 500,00 e um a receber
    vencido de R$ 120,00, **quando** se compensa, **então** há um lançamento D `2.1.2.01` 120,00 / C `1.1.2.03` 120,00, o
    a pagar fica com 380,00 em aberto e o a receber fica quitado — *Verificação:* `*.acceptance.test.ts`
26. **Dado** um dos títulos ainda não vencido, **quando** se compensa, **então** 400 `netting_title_not_due` e nada muda
    — *Verificação:* `*.integration.test.ts`
27. **Dado** uma compensação `PENDING` sem lançamento (falha injetada), **quando** `reconcilePayables` e
    `reconcileReceivables` rodam e depois a retomada `netting`, **então** existe um lançamento `netting` e nenhum
    `ap.payment` ou `ar.receipt` para as baixas — *Verificação:* `*.integration.test.ts`
28. **Dado** uma baixa `NETTING`, **quando** se chama `cancelPayment`, **então** 400; **quando** se cancela a
    compensação, **então** os dois títulos voltam ao saldo de antes — *Verificação:* `*.integration.test.ts`

Retenção na fonte:

30. **Dado** um fornecedor com perfil de retenção vigente com `csrf`, e a empresa no Lucro Presumido, **quando** se pede
    um adiantamento `SERVICE` de R$ 1.000,00, **então** 400 `advance_withholding_required`, nenhuma linha de adiantamento
    existe, nenhum lançamento `ap.advance` existe e o saldo do banco não muda — *Verificação:* `*.integration.test.ts`
31. **Dado** o mesmo fornecedor, com perfil só de `irrf`, e a empresa no Simples, **quando** se pede o adiantamento
    `SERVICE`, **então** 400 `advance_withholding_required`; **dado** o perfil só de `csrf` e a empresa no Simples,
    **então** o adiantamento é aceito (o Simples não retém CSRF) — *Verificação:* `*.integration.test.ts`
32. **Dado** o fornecedor do critério 30, **quando** se pede um adiantamento `GOODS`, **então** é aceito; **quando** se
    tenta aplicá-lo a um título de serviço cuja baixa geraria CSRF, **então** 400 `advance_withholding_unsupported` e o
    título segue com o mesmo saldo — *Verificação:* `*.integration.test.ts`
33. **Dado** um título a pagar vencido cuja baixa geraria CSRF, **quando** entra numa compensação, **então** 400
    `netting_withholding_unsupported` e nada muda — *Verificação:* `*.integration.test.ts`
34. **Dado** um título com baixa `ADVANCE` ou `NETTING` viva, **quando** se cancela o título, **então** a recusa de hoje
    ("Desfaça o pagamento…") vale e nada muda — *Verificação:* `*.integration.test.ts`

35. **Dado** um adiantamento `GOODS` de R$ 400,00 já pago com a `clientKey` K, **quando** o mesmo pedido chega de novo
    com K, **então** volta o mesmo adiantamento, 200, e o razão tem um lançamento `ap.advance` só; **quando** a mesma
    aplicação de R$ 100,00 chega duas vezes com a mesma chave, **então** `appliedCents` = 100,00 e há uma baixa só —
    *Verificação:* `*.integration.test.ts`
36. **Dado** um extrato antigo na folha `1.1.2.01` (fora de `1.1.1`), **quando** a rotina de preenchimento roda,
    **então** nenhuma conta nasce para ela, o extrato segue com `bankAccountId` nulo e a listagem traz a origem em
    `unlinkedSources` com `LEAF_OUTSIDE_CASH` — *Verificação:* `*.integration.test.ts`
37. **Dado** uma transferência `PENDING` sem lançamento cuja data caiu em mês fechado depois, **quando** a retomada
    roda, **então** ela fica `CANCELLED` com `failureCode = 'period_closed'`, sem lançamento, e a bandeja tem um alerta
    com contas, valor e data; **dado** uma compensação `PENDING` no mesmo caso, **então** os títulos voltam ao saldo de
    antes e não sobra baixa `NETTING` ativa — *Verificação:* `*.integration.test.ts`
38. **Dado** uma transferência de R$ 1.000,00 já lançada cuja execução caiu antes do `POSTED` (falha injetada) e cujo mês
    fechou em seguida, **quando** a retomada roda, **então** a linha fica `POSTED` com o `entryId`, o razão tem um
    lançamento só e não há alerta; **dado** um adiantamento de R$ 400,00 no mesmo caso, **então** fica `OPEN` e o saldo
    de `1.1.2.05` é igual à soma dos adiantamentos abertos — *Verificação:* `*.integration.test.ts`
39. **Dado** uma transferência `POSTED`, **quando** o lançamento dela é estornado pela rota do razão, **então** 409
    `SUBLEDGER_OWNED_ENTRY` e nada muda (cancela-se a transferência) — *Verificação:* `*.integration.test.ts`

Permissão e tela:

29. **Dado** um funcionário com sessão válida, **quando** chama qualquer rota de `/api/treasury` antes do PR-9, **então**
    403 `MEMBER_ROUTE_NOT_ENABLED` (nunca 401) — *Verificação:* `*.acceptance.test.ts`
- [ ] Aba Tesouraria: cada parte mostra vazio, carregando, erro com "tentar de novo" e sem permissão — *Verificação:* `vitest`
- [ ] O campo "Conta" dos modais só lista contas ativas do tipo do meio; trocar o meio limpa a conta que não combina —
  *Verificação:* `vitest`
- [ ] A 375 px de largura nenhuma parte tem rolagem horizontal, e abrir caixa, sangrar e fechar se faz só com Tab,
  Shift+Tab, Enter e Esc — *Verificação:* `runbook-tela`
- [ ] Toda chave nova de texto existe em `pt/accounting.json` e `en/accounting.json` — *Verificação:* `vitest`
- [ ] Servidor fora do ar ao fechar o caixa: a tela mostra o erro e "tentar de novo"; a 2ª tentativa não duplica a
  diferença — *Verificação:* `vitest` e critério 18

- [ ] **Não funcional:** `GET /api/treasury/accounts` com p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant e 10
  contas (destino §14, "Desempenho, lista"), medido com 20 chamadas seguidas contra o build de produção —
  *Verificação:* `runbook-tela` com a medição colada no PR-1
- [ ] **Não funcional:** exatidão — todo valor em centavo inteiro e amarre de adiantamento com diferença exatamente 0
  (destino §14, "Exatidão monetária") — *Verificação:* `*.integration.test.ts` (critério 21)

## Fora de escopo

- Conta do meio **na venda** e banco por pagamento de venda (`PAGAMENTO-MISTO`); crédito do cliente e sinal.
- Cartão, adquirente e baixa de `1.1.2.02` (`CONC-ADQUIRENTE`). Repasse ao parceiro (`REPASSE-PARCEIRO`).
- Alçada de pagamento (`ALCADA-PAGAMENTO`). O adiantamento passa por ela (F-DN-5 (b)), mas o pedido e a aprovação são de lá; daqui saem só a `clientKey` e a soma por fornecedor (§2.5).
- Transferência entre unidades (400 `transfer_cross_unit_unsupported`); conta de valor em trânsito; moeda estrangeira.
- Reter imposto no próprio adiantamento de serviço (`L-20261222-165252-1bfd`); a v1 recusa esse adiantamento.
- Devolução parcial de adiantamento; aplicar adiantamento sozinho; compensação automática; compensação de título a vencer.
- Descontar falta de caixa do salário; validação de dados bancários; boleto e CNAB (`F5`); extrato automático.
- Remover as colunas `glAccountId` antigas. Mudar `DynamicTableService`, a tela de venda, ou o
  `PostingService` além da guarda do TS-3.6.
- Código referencial (SPED) das contas `1.1.2.05` e `4.9`: fica na pendência de mapeamento do contador (P-TS-2).

## 6. Fases, e o que a revisão deve conseguir provar

Comando de integração: `npx jest <caminho> --selectProjects integration --runInBand` (caminho antes da flag). Em todo PR:
`cd server && npx tsc --noEmit`; nos de tela, `cd my-app && npx tsc --noEmit` e build de produção.

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | TS-0.1 a 0.3 | migração aplicada duas vezes num banco com pagamento, recibo e extrato antigos; snapshot de DTO; `tsc` | nenhuma linha antiga muda; `SETTLEMENT_KINDS` só cresce no fim | fecha com a migração verde |
| **PR-1** | TS-1.1 a 1.4 | critérios 1, 2, 3, 9, 10, 29 e 36; teste de inventário do gate; medição do p95 | rotina não escreve lançamento; balancete igual; uma conta por folha; nenhuma conta com folha fora de `1.1.1` | fecha antes de tocar em pagamento |
| **PR-2** | TS-2.1 a 2.6 | critérios 4 a 8; `grep` sem chamada direta aos dois `resolve*MethodAccount` nos serviços | pagamento sem conta lança igual a hoje (diff zero de lançamento); a folha do registro e a da retomada são a mesma | sessão própria: mexe em três serviços grandes |
| **PR-3** | TS-3.1 a 3.6 | critérios 11 a 14, 37 e 38 (transferência) e 39 | um lançamento por transferência; nada gravado quando o período recusa; Σ das contas não muda com a transferência | fecha o servidor de T1 a T3 |
| **PR-4** | TS-4.1 a 4.4 | `npx vitest run my-app/features/accounting`; build; checklist de tela | paridade pt/en; `AccountsPayablePanel` sem regressão nos testes que existem | fecha a 1ª entrega visível |
| **PR-5** | TS-5.1 a 5.6 | critérios 15 a 20 | venda em dinheiro não lê sessão; uma sessão aberta por caixa; uma diferença por abertura e por fechamento | fecha antes do adiantamento |
| **PR-6** | TS-6.1 a 6.6 | critérios 21 a 24, 30 a 32 e 35; resultado da varredura do TS-6.6 colado | Σ adiantamentos vivos = saldo da conta; `appliedCents + refundedCents ≤ amountCents`; Σ a pagar aberto = saldo `2.1.2.01`; nenhum adiantamento `SERVICE` existe para fornecedor com retenção calculada maior que zero | sessão própria |
| **PR-7** | TS-7.1 a 7.5 | critérios 25 a 28, 33, 34 e 37 (compensação) | um lançamento por compensação; nenhum `ap.payment` ou `ar.receipt` para baixa `NETTING`; Σ a receber aberto = saldo `1.1.2.03` | fecha o servidor |
| **PR-8** | TS-8.1 a 8.4 | `vitest`; build; checklist de tela | a tela nunca aplica adiantamento nem compensa sem clique | fecha o nó, salvo o PR-9 |
| **PR-9** | TS-9.1 e 9.2 | funcionário com `finance.cashier` abre e fecha caixa e leva 403 no cadastro de conta | dono segue passando; família nova continua fechada por padrão | curto; só depois do `UT-3` |

Todos saem da `main` e voltam para ela. **Nenhum pede `integration/*`:** o PR-0 só acrescenta coluna e tabela, e o
comportamento antigo vale enquanto as colunas estão vazias. PR-0 a PR-3, PR-5, PR-6, PR-7 e PR-9: `revisor-independente`
obrigatório (dinheiro e acesso). PR-4 e PR-8 mexem em tela de dinheiro: revisor também.

### Fichas

| PR | Branch | Destino | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|---|---|
| PR-0 | `dev/ts-0-contrato` | `main` | PR-0 da venda parcelada (`schema.prisma`, `BankSettlement.model.ts`, snapshot de DTO); quem mexer em `schema.prisma` | PRE-ADR-DINHEIRO e este BRIEF na `main` | cerca de 10 arquivos, 500 linhas | revisor (migração em dinheiro) | rodar a migração; nada visível | `git revert`; tabelas e colunas ficam vazias |
| PR-1 | `dev/ts-1-contas` | `main` | `factory.ts`, `docs.paths.ts`, `tenantMemberGate.ts`, `auditCanonical.ts` | PR-0 | 15 arquivos, cerca de 780 linhas | revisor | rodar `backfillBankAccountsCli` com `--dry-run`, conferir e rodar de verdade; ainda sem tela | `git revert`; contas criadas ficam sem uso e sem efeito em saldo |
| PR-2 | `dev/ts-2-conta-no-pagamento` | `main` | PR-1 da venda parcelada (`ReceivableService.ts`); lote que tocar `PayableService.ts` | PR-1 | cerca de 13 arquivos, 650 linhas | revisor | pagar e receber aceitam conta pela API; extrato de outro banco baixa título | `git revert`; lançamentos feitos em outra folha ficam certos no razão, e a leitura volta a mostrar o meio |
| PR-3 | `dev/ts-3-transferencia` | `main` | `accountingSyncReconcile.job.ts`, `PostingService.ts` | PR-1 | cerca de 13 arquivos, 620 linhas | revisor | transferência pela API | `git revert`; lançamentos feitos ficam |
| PR-4 | `dev/ts-4-tela-contas` | `main` | `AccountingView.tsx`, `AccountsPayablePanel.tsx`, `accounting.json` | PR-2 e PR-3 | cerca de 14 arquivos, 780 linhas | revisor | o dono vê o saldo por conta, cria conta, transfere e escolhe a conta ao pagar | `git revert` |
| PR-5 | `dev/ts-5-caixa` | `main` | `accountingSyncReconcile.job.ts`, `AccountingScopeSettingsDto.ts` | PR-3 | cerca de 13 arquivos, 750 linhas | revisor | caixa pela API | `git revert`; sessões e diferenças lançadas ficam |
| PR-6 | `dev/ts-6-adiantamento` | `main` | `PayableService.ts` | PR-2 e PR-5 (campos de configuração) | cerca de 14 arquivos, 780 linhas | revisor | adiantamento pela API | `git revert`; adiantamentos pagos seguem no razão; os abertos se baixam por lançamento manual |
| PR-7 | `dev/ts-7-compensacao` | `main` | `PayableService.ts`, `ReceivableService.ts` | PR-6 | cerca de 14 arquivos, 780 linhas | revisor | compensação pela API | `git revert` só depois de cancelar as compensações `PENDING` |
| PR-8 | `dev/ts-8-tela-caixa` | `main` | `accounting.json`, `AccountsPayablePanel.tsx` | PR-4, PR-5, PR-6 e PR-7 | 15 arquivos, cerca de 800 linhas; se passar, a parte Compensação sai em PR próprio | revisor | o dono abre e fecha caixa, adianta e compensa pela tela | `git revert` |
| PR-9 | `dev/ts-9-funcionario` | `main` | `capabilities.ts` e `tenantMemberGate.ts` (nó `USUARIOS-DO-TENANT`) | `UT-3` na `main`; PR-8 | cerca de 6 arquivos, 200 linhas | revisor (acesso) | funcionário com a capacidade opera caixa e tesouraria | `git revert`; a família volta a só dono |

## 7. Dado que já existe e como reverter

- **Primeiro dia da unidade instalada:** depois da migração, nada muda. Depois da rotina (PR-1), existem "Banco", "Caixa" e uma conta por extrato ou conta de cobrança antiga, cada uma com o saldo que a folha já tinha. Folha que recebeu lançamento manual mostra esse saldo; a tela liga cada saldo ao razão da folha.
- **Pagamento e recibo antigos:** ficam com `bankAccountId` nulo para sempre. A rotina não os preenche: não há como saber de que banco saíram.
- **Extrato antigo:** ganha `bankAccountId` pela rotina; `glAccountId` fica como cópia.
- **Reverter:** o código antigo ignora tabelas e colunas novas. Lançamento feito em folha nova é lançamento válido e fica. Nenhum dado é apagado em nenhum PR.

## 8. Forks

**Nenhum fork novo.** Os que valem estão ratificados (§0). As decisões de rotina estão na §11. A retenção no
adiantamento foi respondida pela lei (§2.5); a da compensação está na §9, com a leitura mais segura adotada.

## 9. Pendente de validação externa

- **Adiantamento: respondido pela lei, não vai ao contador.** A retenção nasce no adiantamento de serviço (IN RFB 2.356/2026, art. 10, de 01/01/2027 em diante; IN SRF 459/2004, art. 1º § 7º II, até 31/12/2026; RIR/2018, arts. 714, 716 e 718; [dossiê](../../pesquisas-legais/retencao-adiantamento-compensacao/relatorio.md)). A v1 recusa (§2.5).
- **P-TS-1 (ao contador; única pergunta).** "Na compensação de um título a pagar de serviço sujeito a CSRF com um título a receber da mesma empresa, você retém sobre o valor compensado, com base no art. 10 da IN RFB 2.356/2026 (até 31/12/2026, art. 1º § 7º II da IN SRF 459/2004)?" (dossiê §4). **Leitura mais segura, adotada:** sim, "qualquer forma de pagamento" alcança a compensação (grau inferido: a norma não usa a palavra). Até a resposta, o sistema recusa compensar esse título. **O que muda:** "sim" → a compensação desse título espera a feature de retenção; "não" → a recusa sai. O dossiê não procurou Solução de Consulta sobre o ponto, nem leu INSS e ISS retidos em adiantamento.
- **P-TS-2.** Código referencial (SPED) de "Adiantamentos a Fornecedores" e de "Diferenças de Caixa". Não verifiquei se conta sem código referencial barra a geração da ECD; se barrar, o contador mapeia na tela que já existe.
- **P-VR-3** (herdado): se a compensação conta como recebimento no Simples pelo regime de caixa. Segundo o PRE-ADR da venda, o regime acaba em 01/01/2027; não reli a resolução.

## 10. Insumos ausentes

- Como o saque do provedor ao banco é lançado hoje (TS-3.5).
- Se algum relatório soma baixa como dinheiro sem filtrar `kind` (TS-6.6). O formato final de `UT-3`: o PR-9 espera.

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. Migração única no PR-0, com as seis tabelas (precedente: F-FA14 no imobilizado). Menos choque em `schema.prisma`.
2. Criar conta em dois passos, sem mexer no `PostingService` (§2.1).
3. Estado `CLOSING` na sessão e `PENDING`/`CANCELLING` na compensação: intenção gravada antes do efeito.
4. `1.1.2.05` e `4.9` fora do plano padrão, resolvidas por configuração da unidade. Sem regra nova de DRE (M7).
5. Resolvedor único da folha da baixa, e correção da baixa em lote (M4) no mesmo PR.
6. Conta `PROVIDER` fora da transferência até a checagem do TS-3.5. Sangria pode ir a qualquer conta `BANK` ou `CASH`.
7. Devolução de adiantamento só do saldo inteiro; aplicação nunca automática.
8. Rotas só do dono até o `UT-3`; as duas capacidades entram no catálogo só no PR-9.
9. As duas contas reusam a rota e o DTO de `AccountingScopeSettings`; o limite vai na edição da conta do caixa.
10. O aviso do fechamento conta pendências de venda da unidade, sem separar o meio. Compensação: até 50 títulos por lado.
11. Adiantamento por serviço com retenção: recusa decidida pelo cálculo que já existe (`planejar`), não pelas marcas do perfil; vale para qualquer tributo com valor, INSS e ISS por cautela. `purpose` é obrigatório, sem padrão.
12. Folha antiga fora de `1.1.1`: lista "conferir" calculada na leitura (`unlinkedSources`), sem tabela nem conta.
13. `failureCode` nas três tabelas com intenção, e `PayablePayment.originKey` contra o clique duplo na aplicação.

## 12. Achados fora de escopo

- `L-20261222-165252-1bfd` (feature, fiscal): reter IRRF e CSRF no próprio adiantamento a fornecedor por serviço. Cerca de 3 PRs (§2.5, "Opção estrutural"). Os do PRE-ADR já estão na caixa (`3f70`, `b8ca`).

## 13. Dependências de merge

- `docs/adr/PRE-ADR-DINHEIRO.md` e este BRIEF · antes · o PR-0 não tem ficha de origem na `main`.
- PR-0 da venda parcelada (`dev/vp-0-contrato`) · qualquer ordem, o segundo refaz a base · os dois acrescentam a `SETTLEMENT_KINDS`, a `schema.prisma` e ao snapshot; conflito de texto, sem conflito de regra.
- PR-1 da venda parcelada (`RECEIPT_METHOD_ACCOUNTS` com cartão) · antes ou depois do PR-2 · se entrar depois, o PR-2 já recusa `bankAccountId` em meio fora da tabela; se entrar antes, o resolvedor lê o mapa com cartão.
- PR-0 → PR-1 → PR-2 → PR-3 · antes · cada um usa tabela, conta ou resolvedor do anterior.
- PR-5 · antes do PR-6 · o PR-6 reusa os campos de configuração e o resolvedor de conta por configuração.
- PR-6 · antes do PR-7 · o PR-7 estende as recusas de `cancelPayment` que o PR-6 abre.
- `UT-3` · antes do PR-9 · sem ele a capacidade não é lida por ninguém (M9).
- `CONC-ADQUIRENTE`, `ALCADA-PAGAMENTO`, `REPASSE-PARCEIRO` · logo depois · leem `BankAccount`, `SupplierAdvance` e `Netting`.

## 14. Write-set

- **PR-0:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `ACC/models/Treasury.model.ts`, `ACC/models/BankSettlement.model.ts`, `ACC/dtos/Treasury*.ts`, snapshot de DTO, testes.
- **PR-1:** `ACC/repositories/BankAccount*.ts`, `ACC/services/BankAccountService.ts`, `ACC/policies/AccountingPolicy.ts`, `server/src/controllers/treasuryController.ts`, `server/src/routes/treasury.ts`, `server/src/routes/docs/treasury.paths.ts`, `server/src/jobs/backfillBankAccountsCli.ts`, testes.
- **PR-2:** `ACC/services/SettlementAccountResolver.ts`, `ACC/services/PayableService.ts`, `ACC/services/ReceivableService.ts`, `ACC/services/BankSettlementService.ts`, `ACC/services/ReconciliationService.ts`, `ACC/models/Payable.model.ts`, `ACC/models/Receivable.model.ts`, DTOs de pagamento, recibo e importação, repositórios de título, testes.
- **PR-3:** `ACC/repositories/TreasuryTransfer*.ts`, `ACC/services/TreasuryTransferService.ts`, controller, rota, `server/src/jobs/accountingSyncReconcile.job.ts`, `ACC/services/PostingService.ts` (só a guarda do TS-3.6), testes.
- **PR-4:** `my-app/lib/services/treasury.service.ts`, `my-app/features/accounting/components/Treasury*.tsx`, `my-app/features/accounting/AccountingView.tsx`, `AccountsPayablePanel.tsx`, `AccountsReceivablePanel.tsx`, `ReconciliationPanel.tsx`, `my-app/public/locales/{pt,en}/accounting.json`, testes.
- **PR-5:** `ACC/repositories/CashSession*.ts`, `ACC/services/CashSessionService.ts`, `ACC/services/TreasuryAccountsResolver.ts`, `ACC/dtos/AccountingScopeSettingsDto.ts`, `ACC/services/AccountingScopeSettingsService.ts`, `TreasuryTransferService.ts`, controller, rota, job, testes.
- **PR-6:** `ACC/repositories/SupplierAdvance*.ts`, `ACC/services/SupplierAdvanceService.ts`, `PayableService.ts`, `SettlementAccountResolver.ts`, controller, rota, job, testes.
- **PR-7:** `ACC/repositories/CounterpartyLink*.ts`, `ACC/repositories/Netting*.ts`, `ACC/services/CounterpartyLinkService.ts`, `ACC/services/NettingService.ts`, `PayableService.ts`, `ReceivableService.ts`, controller, rota, job, testes.
- **PR-8:** `my-app/features/accounting/components/CashSession*.tsx`, `SupplierAdvance*.tsx`, `Netting*.tsx`, `TreasuryPanel.tsx`, `AccountsPayablePanel.tsx`, locais pt e en, testes.
- **PR-9:** `server/src/features/tenantAccess/domain/capabilities.ts`, `server/src/middleware/tenantMemberGate.ts`, `ACC/policies/AccountingPolicy.ts`, testes.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`, `server/src/routes/docs.paths.ts`, `server/src/middleware/tenantMemberGate.ts`, `ACC/domain/audit/auditCanonical.ts`, `server/src/features/tenantAccess/domain/capabilities.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`.

## 15. Frase de `executa`

> Executa o BE-INCR-TESOURARIA, do PR-0 ao PR-8, um PR por vez, da `main` para a `main`. O PR-9 fica para depois do UT-3.

## 16. OPS-001

1. **Objetivo sob a letra:** o dono quer saber quanto tem em cada conta. O saldo vem do razão, por folha; não há segundo número para divergir.
2. **Graus:** cada fato da §1 traz o grau e o lugar. O que não li está nas §9 e §10.
3. **Caso adversarial tentado:** "pagar com conta escolhida e cair antes do lançamento". Lido o reconcile (`PayableService.ts:1559`): ele reporia o lançamento em `1.1.1.01`. Virou o TS-2.1 e o critério 5.
4. **Checagem que teria falhado:** a afirmação do PRE-ADR "`4.9` precisa de regra de DRE" caiu ao ler `StatementMappingFixture.ts:48`; e "extrato de cada banco enxerga só os pagamentos daquele banco" não bastava, porque a baixa em lote recusava o segundo banco (M4).
5. **Duas primeiras linhas:** verdade e risco estão no topo.
