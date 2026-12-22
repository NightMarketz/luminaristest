# BE-INCR-CONTRATOS-RECORRENTES — plano montado pelo salão, contrato e ciclo que vira venda (BRIEF 1 de 2, servidor e tela)

> **Verdade:** este BRIEF cobre o plano, o contrato, o ciclo, a cobrança por boleto e Pix, o uso das peças, a nota e as
> telas. O cartão recorrente está no BRIEF 2, [`BE-INCR-CONTRATOS-CARTAO-brief.md`](BE-INCR-CONTRATOS-CARTAO-brief.md).
> **Nenhum fork pendente:** o F-CR-1 (dia 29 a 31) foi respondido pelo Odoo (§9). As **três leituras da
> sessão** foram adotadas por delegação do dono (22/12/2026: "Decide os outros por mim") e estão no §15.
> **Risco:** nada foi executado; as contas do §4 são no papel. O desenho se apoia em três BRIEFs que ainda não são
> código (venda parcelada, pacote por sessões e devolução de pacote) e pede a eles quatro coisas que eles não entregam
> (§13). A regra de receita por peça é **assumida** até o contador responder (§10).

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`bc6b61ca0`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** o salão monta um plano com peças (visitas contadas, serviço ilimitado, crédito em reais, desconto,
  mensalidade), contrata para um cliente, e o sistema fatura sozinho a cada ciclo: cria a venda, o título e a cobrança
  por Pix ou boleto. A nota espera uma pessoa.
- **Como você pediu:** nada disso aparece para o salão antes de o cartão recorrente ficar pronto (BRIEF 2). Até lá, a
  chave fica desligada.
- **Regra única com o pacote:** as visitas e o crédito do plano são saldo de pacote. Validade, devolução e nota são as
  do pacote; o contrato não tem saldo próprio nem meio de pagamento próprio (§2.5).
- **O que você precisa saber:**
  1. As visitas e o crédito do mês entram no saldo do cliente **quando o ciclo é faturado**, não quando ele paga. Quem
     atrasa não ganha o ciclo seguinte, mas pode usar o que já recebeu.
  2. O crédito em reais do plano paga só serviço, como todo saldo de pacote (sua resposta de 22/12). Para dar vantagem
     em produto, use a peça de desconto. Limitar o crédito a alguns serviços ficou para depois (caixa).
  3. A comissão da visita continua sendo o valor digitado na venda. A base escolhida no plano fica gravada para o
     cálculo automático, que é de outro BRIEF.
  4. Contrato feito fora do balcão (link por e-mail) pode ser desfeito pelo cliente em 7 dias, com devolução (CDC,
     art. 49). O sistema avisa e abre o caminho; quem devolve o dinheiro é uma pessoa.
- **Plano mensal contratado no dia 31:** em fevereiro cobra no último dia do mês, e em março volta ao dia 31. É a regra
  das faturas recorrentes do Odoo (F-CR-1).
- **Tamanho:** 9 PRs neste BRIEF (6 de servidor, 3 de tela) e 4 no do cartão.

## Contexto

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`CONTRATOS-RECORRENTES`](../plano/nos/CONTRATOS-RECORRENTES.md), incrementos 1, 2 e 4 do [`PRE-ADR-RECEITA-RECORRENTE`](../adr/PRE-ADR-RECEITA-RECORRENTE.md) §8. O incremento 3 (cartão) é o BRIEF 2 |
| Autorização | Dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)" (campo `autorizacao` do nó). Forks no 8º e no 9º questionários: "Completamente custom"; "Já com cartão na 1ª entrega"; "Aceitar as 8 (Recomendado)", itens 1 a 3. **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Insumos lidos | PRE-ADR §1 a §4, §5.5, §6 a §13; [`BE-INCR-PACOTE-SESSOES-brief.md`](BE-INCR-PACOTE-SESSOES-brief.md) §1, §2, §5, §6, §8, §14; `BE-INCR-VENDA-PARCELADA-brief.md` (na `main`, `65e995417`) §1 a §4, §6, §13; em branch, por `git show`: `BE-INCR-ESTORNO-PAGAMENTO-brief.md` §2.6, `BE-INCR-CONC-ADQUIRENTE-brief.md` (C3, C10), `BE-INCR-EMAIL-CONECTORES-brief.md` e `BE-INCR-RECUPERAR-SENHA-brief.md` (contrato de envio), `BE-INCR-REGUA-COBRANCA-brief.md`, `BE-INCR-REGUA-MORA-PERDA-brief.md`, `BE-INCR-PAGAMENTO-MISTO-brief.md`; o código do §1 |
| Nós vizinhos | Consome: [[VENDA-PARCELADA]] (título de origem venda), [[PACOTE-SESSOES]] (saldo das peças), [[F5]] (cobrança por provedor), [[EMAIL-CONECTORES]] (aviso), [[REGUA-COBRANCA]] (título vencido). É consumido por: BRIEF 2 (cartão) |

## 1. O que foi medido

Caminhos a partir de `server/src/`. Os fatos M1 a M26 do PRE-ADR §1 valem e não são repetidos.

| # | Fato | Onde | Grau |
|---|---|---|---|
| N1 | O item de venda exige **exatamente um** entre `productId`, `serviceId` e `packageId`. Não há item "de plano" | `features/dynamicTables/rules/plugins/sales/saleItems.ts:107-135` | V |
| N2 | Doze arquivos fora de teste leem o tipo de item pelo literal `'Package'` | `grep -rln "'Package'" --include=*.ts . \| grep -v __tests__` | V |
| N3 | A mistura de tipos e o "um pacote por venda" só são recusados quando a escrita **não** é `isSystem`. Outro BRIEF desta rodada planeja liberar produto e serviço juntos; não muda nada aqui | `saleItems.ts:155-164` | V |
| N4 | Finalizar exige itens, cliente e, em item de serviço com agenda, o agendamento concluído | `features/dynamicTables/rules/plugins/SalesPlugin.ts:157-183`; `plugins/sales/appointmentSync.ts:60-80` | V |
| N5 | A ponte da receita sai sem lançar em venda toda de pacote; o tipo vem dos itens, nunca do cabeçalho | `features/accounting/services/bridges/SaleSalesAccountingBridge.ts:49-67` | V |
| N6 | A emissão da nota escolhe a âncora pelo tipo da venda: `sale.finalized` ou `sale.package.sold`. "Pacote emite no consumo por padrão" | `features/accounting/services/FiscalDocumentEmissionService.ts:815-826` | V |
| N7 | A cobrança é criada por título, com dado do pagador no pedido, e exige `canManageReceivable`. Boleto exige endereço | `features/accounting/services/CollectionChargeService.ts:142-155` | V |
| N8 | "Uma cobrança viva por título" é índice parcial: `CREATING` e `PENDING`. **Cobrança `PAID` sem baixa não impede outra cobrança no mesmo título** | `prisma/migrations/20261011130000_collection_charge_one_live_per_receivable/migration.sql`; `CollectionChargeService.ts:169-176` | V |
| N9 | A família de rota nova precisa entrar na lista "só dono" do portão do funcionário; rota fora da lista responde 403 ao funcionário | `middleware/tenantMemberGate.ts:76-100, 120-131` | V |
| N10 | O registro de mapper é chaveado por `unidade:evento` e, em produção, vem do binding da unidade. O AR formal lança direto, com código de conta fixo, fora do binding | `features/accountingBinding/services/AccountingBindingFeederService.ts:75-99`; BRIEF da venda parcelada, R1 e R4 | V (o alimentador) · I (o caminho de um evento novo) |
| N11 | O amarre do PDV soma os eventos `sale.*` em `1.1.2.01` | BRIEF da venda parcelada, R17 | I (li o BRIEF, não o arquivo) |
| N12 | O saldo de pacote tem **uma** validade por `(cliente, packageId)`, e `packageId` aceita chave de quem credita. O uso da sessão é gravado como `Package Balance`, sem meio de pagamento novo | BRIEF do pacote por sessões, M2, M3, §2.3 e PS-2.9 | I |
| N13 | Escolha do dono por unidade não cabe em `AccountingScopeSettings`: com contador ativo o `PUT` responde 409 | `roteiros/base.md` da leva, citando `AccountingScopeSettingsService.ts:78-90, 118-134` | I (não reli) |

**Correções ao PRE-ADR.** (1) §3.6, passo 4, "uma linha por peça": o item de venda não aceita linha sem produto, serviço
ou pacote (N1). O BRIEF cria o tipo de item `Plan` (§2.3). (2) §3.2: a comissão por base `TABELA` ou `FIXO` não existe
no pacote por sessões; está na caixa (`L-20261222-182117-2696`). Aqui a base só fica gravada (§2.6). (3) §3.3, item 4:
o acúmulo não precisa de `extendValidity`; cada ciclo credita um saldo próprio, já com a validade final (§2.5).

## 2. Desenho

Costura: `Route → Controller → Service → Repository → Prisma`, com policy, na pasta nova `features/contracts/`. Nada
entra em `DynamicTableService`, `RuleContext` ou `RulePlugin`. O serviço chama o motor por fora, com `isSystem`, como
o `RegisterPaymentService` (PRE-ADR M8). De `features/accounting` e `features/packages` o módulo só importa o que é
público; leitura que faltar entra como função pública no PR que a usa.

### 2.1 Plano e peças (DynamicTable)

Módulos novos `subscriptionPlans` e `subscriptionPlanBenefits` (filha por `relation`, molde de `saleItems`). Campos no
§5. O plugin do plano valida só a própria linha. **Leitura da sessão, adotada por delegação do dono (F-RR-3):** "Completamente custom" =
o salão combina as cinco peças; não cria tipo de peça.

### 2.2 Contrato

- Contratar copia o plano e as peças para `planSnapshot`, em centavos, e calcula o valor de referência de cada peça.
  Editar o plano depois não muda contrato em curso.
- **Um contrato vivo por cliente e plano:** índice parcial único em `(userId, unitId, customerRef, planRef)` para
  `AWAITING_CARD`, `ACTIVE` e `UNPAID`. A segunda tentativa responde 409 `CONTRACT_ALREADY_ACTIVE`.
- Estados e transições na tabela `CONTRACT_TRANSITIONS`. Toda mudança de estado é troca condicional
  (`UPDATE … WHERE status = <esperado>`) na mesma transação da checagem.
- O contrato guarda `remote` (contratado fora do balcão) e `contractedAt`, para o arrependimento (§2.8).
- Cobrança `MANUAL` guarda o tipo (`PIX` ou `BOLETO`) e o pagador, no formato que a cobrança já exige (N7).
- A escolha do dono por unidade (dias de carência, de 0 a 30, padrão 1) fica em `ContractUnitSettings`, tabela própria
  (N13). Com contador ativo, o dono grava e recebe 200.

### 2.3 Ciclo: como fatura e o que acontece se cair no meio

O tipo de item `Plan` é o quarto membro do "exatamente um" (`subscriptionPlanId`). Só escrita `isSystem` cria item
`Plan`. Cada peça com valor maior que zero vira uma linha, com `planBenefitKey`, `planBenefitKind` e o valor do rateio.
O cabeçalho leva `contractCycleRef`, `paymentCondition = 'Installments'` e o plano de uma parcela com vencimento em
`dueDate` (campos da venda parcelada, VP-0.3).

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Confere | contrato `ACTIVE`; cliente existe; retrato válido; nenhum ciclo `BILLED` vencido em aberto; preço vigente em `periodStart` (§2.7); calcula o rateio | **sim**. Nada gravado |
| 2. Intenção | uma transação: relê o contrato (`ACTIVE`), cria o ciclo `PENDING` com o rateio e o preço | P2002 na chave `(contrato, periodStart)` = já existe; segue |
| 3. Toma | `PENDING → BILLING` por troca condicional, com `claimedAt` | só quem trocou segue |
| 4. Venda | cria a venda em rascunho e os itens `Plan`, com `isSystem`; grava `saleRef` no ciclo | — |
| 5. Finaliza | `status = Finalized`, com `isSystem` (o plugin valida itens e cliente, N4) | recusa do plugin vira pendência `CYCLE_SALE_REJECTED`, com alerta |
| 6. Lança | `contract.cycle.billed`, chave `(sourceType, cycleId)` (§4) | mês fechado: procura pela chave (`findEntryBySource`), porque o `postEntry` confere o período (`PostingService.ts:386`) antes do lançamento já feito (`:398`). Achou: segue para o 7. Não achou: bandeja de pendências das pontes |
| 7. Credita | para cada peça `VISITS` e `CREDIT`: `creditFromOrigin`, chave `cycle:<cycleId>:<benefitKey>` (§2.5) | repetir não faz nada |
| 8. Título | `maybeOpenSaleInstallments` da venda parcelada, com a âncora do ciclo (§13, emenda A) | P2002 = já existe |
| 9. Fecha | `BILLING → BILLED`; avança `nextCycleStart`; aplica troca de plano e de preço agendadas | — |
| 10. Cobra | contrato `MANUAL`: emite a cobrança do título (§2.4). Contrato `CARD`: nada (BRIEF 2) | falha do provedor: fica para o passe |

| Se caiu depois de… | Estado | Quem retoma | O que refaz |
|---|---|---|---|
| passo 2 | ciclo `PENDING` | o job, na rodada seguinte | segue do 3 |
| passo 3 | `BILLING` sem `saleRef` | passe `reconcileContractCycles`, com `claimedAt` há mais de 15 min | procura venda com `contractCycleRef`; não achou, cria |
| passo 4 ou 5 | venda em rascunho ou finalizada, sem lançamento | o mesmo passe | finaliza e segue do 6 |
| passo 6 ou 7 | lançamento feito, saldo faltando | o mesmo passe | credita o que falta; a chave impede o segundo |
| passo 8 | sem título | `reconcileInstallmentSales` (venda parcelada) e o mesmo passe | cria o título |
| passo 9 | `BILLED` sem cobrança | passe de cobrança (§2.4) | emite a cobrança que falta |

- **Dois jobs ao mesmo tempo:** a chave do passo 2 e a troca do passo 3 deixam um só seguir.
- **Limite contado antes:** por contrato e por rodada, no máximo o ciclo corrente e **um** atrasado (regra do ERPNext,
  PRE-ADR §3.6). Por rodada, no máximo 200 contratos; o resto fica para a seguinte.
- **Calendário** (função pura `cycleCalendar.ts`): semanal = 7 dias; quinzenal = 14 dias; mensal = mês de calendário,
  pelo dia-âncora da contratação. O primeiro ciclo é cheio, a partir de `startDate` (§9.1). Dia 29 a 31: último dia
  do mês curto, e volta ao dia-âncora; a conta parte sempre de `startDate`, nunca do ciclo anterior (F-CR-1 a).
  `dueDate` = `periodStart` no plano que fatura no começo, e `periodEnd` no que fatura no fim.
- **Fim do prazo:** com `endDate`, o último ciclo é o que começa até ela; depois, `COMPLETED`.

### 2.4 Cobrança sozinha, atraso e pagamento já aprovado

- **Emissão (emenda B ao F-PP-10, §13):** o passe emite Pix ou boleto do título do ciclo, com o pagador do contrato,
  por `CollectionChargeService.createForCycle` (ator de sistema, auditado como tal). Pix com prazo até
  `dueDate` + carência, limitado a 30 dias. A chave `título:tentativa` e a "uma viva por título" seguem valendo.
- **Aviso:** depois da cobrança, um e-mail ao cliente pela caixa do salão (`enqueue`, finalidade nova
  `CONTRACT_CYCLE_CHARGE`, chave `cycle-charge:<cycleId>`), com o link do boleto ou o Pix copia e cola. Cliente sem
  e-mail ou caixa não ligada: a cobrança existe, a tela mostra o instrumento e a pendência `CYCLE_NOTICE_NOT_SENT`.
  WhatsApp sai pelo BotAdmin, na régua de cobrança; aqui, nada.
- **Não reemite sozinho.** Cobrança vencida segue a régua de cobrança e a 2ª via do `REGUA-MORA-PERDA`.
- **Atraso (ERPNext, PRE-ADR §3.8):** passe diário. Ciclo `BILLED`, título com saldo, `dueDate` + carência no passado
  e nenhuma cobrança `PAID`: contrato `ACTIVE → UNPAID`. Título sem saldo: `UNPAID → ACTIVE`. Enquanto `UNPAID`, o
  passo 1 recusa ciclo novo. Baixa por perda do título (`ar.writeoff`) **não** reativa: o contrato fica `UNPAID` até
  uma pessoa cancelar.
- **Pago no provedor, baixa pendente (PRE-ADR §3.9, vale para todo tipo de cobrança):** título com cobrança `PAID` e
  sem recibo ligado recusa nova cobrança com 409 `RECEIVABLE_PAID_AT_PROVIDER` e a frase "Pagamento aprovado em
  ‹data›. A baixa ainda não ocorreu: sai na conciliação." O recebimento manual no balcão recebe o mesmo 409. A
  confirmação da conciliação passa. Hoje esse título aceita outra cobrança (N8).

### 2.5 Peças com saldo: visitas e crédito (regra única com o pacote)

O contrato **não tem saldo próprio, não cria meio de pagamento e não define validade, devolução nem nota diferentes
das do pacote**. Ele só credita; o resto é do pacote por sessões e da devolução de pacote, sem linha nova aqui.

- O ciclo credita por `creditFromOrigin`, com `packageId = plan:<contractId>:<benefitKey>:<periodStart>`.
  Um saldo por ciclo e peça dá a cada ciclo a sua validade (N12).
- `VISITS`: crédito com `sessionsTotal` = quantidade e `serviceIds` do retrato. `CREDIT`: crédito em reais, sem lote.
- O uso é a venda de consumo paga com `Package Balance`, como no pacote, e só de serviço (`PACKAGE_BALANCE_SERVICE_ONLY`,
  VM-1.1 da `VENDA-MISTA`; dono, 22/12: "Só serviço"). O teste gêmeo PS-2.9 vale para o saldo de
  plano sem mudança.
- **Validade:** a regra é a do pacote (uma data por saldo; vencido vira `3.4`). O contrato só informa o prazo no
  crédito: até `periodEnd`, ou até o fim do N-ésimo ciclo seguinte quando o plano diz "acumula por N ciclos".
- **Devolução:** uso devolvido, saldo vencido e devolução do crédito seguem a devolução de pacote. A única coisa que o
  contrato acrescenta é a porta "estornar o crédito pela chave de origem" (CR-4.4), que chama a mesma conta.
- **Nota:** visitas e crédito emitem no uso, como o pacote (N6).
- **Uma diferença, declarada:** a venda de ciclo não é "venda toda de pacote", então quem lança o passivo é o
  `contract.cycle.billed`, não o `sale.package.sold`. O motivo: o mesmo ciclo tem receita (`FEE`, `UNLIMITED`) e
  passivo. Débito, crédito e conta do passivo são os mesmos do pacote (`2.1.1.01`).
- A lista de saldos mostra o nome do plano e da peça para chave `plan:` (o catálogo `packages` não tem essa linha).
- **Cancelar o contrato não mexe no saldo:** ele segue até vencer (F-RR-4 a).

### 2.6 Peças sem saldo: ilimitado, desconto e mensalidade

- `UNLIMITED`: cada atendimento é um registro `ContractBenefitUse`, **sem lançamento** (a receita já foi reconhecida
  no ciclo). Recusa: contrato `UNPAID` (409 `CONTRACT_UNPAID`), benefício vencido, serviço fora da peça. Repetir o mesmo
  `requestId` devolve o registro que existe.
- **Comissão do atendimento ilimitado:** o operador informa o profissional e o valor (o padrão é o `commissionFixed` da
  peça). O serviço grava o uso `PENDING_COMMISSION`, cria a linha na tabela de comissões com `isSystem` e a chave do
  uso, e marca `DONE`. Queda no meio: o passe conclui. A comissão calculada sobre preço de tabela é da lacuna
  `L-20261222-182117-2696`.
- `DISCOUNT`: `GET /api/contracts/benefits` devolve o percentual vigente do cliente. A tela da venda o sugere como
  desconto do item. **O servidor não confere o direito** (o plugin da venda não lê Prisma). Está na caixa.
- `FEE`: nada depois do ciclo.
- `commissionBase` fica gravada no plano e no retrato. Nenhum cálculo a lê neste BRIEF.

### 2.7 Preço, reajuste e troca de plano

- **Reajuste (F-RR-5 a; Lei 10.192, art. 2º, § 1º):** `POST …/price-change` com valor digitado e data. Aumento só
  vale com data ≥ `priceSince` + 12 meses **e** ≥ hoje + 30 dias de aviso; senão 400 `PRICE_INCREASE_TOO_EARLY`. O
  aviso sai por e-mail na criação (`CONTRACT_PRICE_NOTICE`). Redução vale no ciclo seguinte, sem prazo.
  *Leitura da sessão:* os 30 dias de aviso e a redução livre. O dono disse "com aviso"; não disse o número.
- A troca fica em `ContractPriceChange`. O passo 1 do ciclo lê o preço vigente em `periodStart`; o passo 9 grava
  `priceCents` e `priceSince`. Ciclo já faturado não muda.
- Preço novo menor que a soma dos créditos em reais do retrato: 400 `PRICE_BELOW_CREDIT`.
- **Troca de plano** (*leitura da sessão*, PRE-ADR §3.8): entra no ciclo seguinte, com retrato e preço novos, e zera
  `priceSince`. Não é reajuste: é contratação nova pedida pelo cliente. Ciclo já faturado fica como está.

### 2.8 Cancelar, arrependimento e anular ciclo

- **Cancelar (F-RR-4 a):** `ACTIVE | UNPAID | AWAITING_CARD → CANCELLED`, com motivo. `benefitsUntil` = fim do último
  ciclo faturado. Sem multa, sem devolução. Ciclo em aberto continua devido. Ciclo `PENDING` vira `SKIPPED`.
- **Arrependimento (CDC, art. 49; Decreto 7.962, art. 5º):** contrato `remote`, até 7 dias corridos de `contractedAt`.
  `benefitsUntil` = hoje, e nasce a pendência `CONTRACT_WITHDRAWAL_REFUND` com os ciclos a anular. O sistema não
  devolve dinheiro: a pessoa anula cada ciclo (abaixo) e reembolsa pelo `ESTORNO-PAGAMENTO`.
- **Anular ciclo** (`BILLED → VOIDING → VOIDED`): 1) confere, na transação da troca: nenhum uso da peça (nenhum
  `ContractBenefitUse`, saldos só com o movimento `credit`); senão 409 `CYCLE_HAS_USAGE`; 2) estorna os créditos das
  peças (`reverseCreditFromOrigin`); 3) cancela a venda (sem recibo) ou devolve (com recibo) por
  `SalesCancellationService`, que estorna o `contract.cycle.billed` e trata o título pelas regras da venda parcelada;
  4) `VOIDED`. Queda no meio: o passe retoma o ciclo `VOIDING`. Ciclo com uso: primeiro devolve-se o uso, pela
  devolução de pacote.

### 2.9 Nota e imposto do ciclo

| Ponto | Regra | Fonte | Grau |
|---|---|---|---|
| Nota do ciclo | emitida por uma pessoa, da venda do ciclo. Cobre as linhas `FEE` e `UNLIMITED`, com o serviço fiscal do plano (`invoiceServiceId`). `VISITS` e `CREDIT` seguem o pacote: nota no uso | F-RR-2 (b); N6; PRE-ADR §3.11 | A (P-RR-6) |
| Base de receita (Simples, ISS) | `FEE` e `UNLIMITED` no mês do ciclo; `VISITS` e `CREDIT` no uso ou no vencimento, como o pacote | PRE-ADR §3.11; LC 116, art. 7º | A (P-RR-10) |
| IBS e CBS | o que vier primeiro entre vencimento e pagamento, pelo valor do ciclo; visitas e crédito entram na antecipação do pacote pelo movimento `credit` | LC 214, art. 10, §§ 3º a 5º (dossiê `receita-recorrente-gorjeta`, [D10]) | V (a norma) · I (o código do pacote alcança o crédito por chave) |

## 3. Dado que já existe e como reverter

Não há contrato a migrar (PRE-ADR M1). Venda, título e pacote antigos não mudam: os campos novos são opcionais, e
ausente = venda comum. Reverter: desligar a chave `CONTRACTS_RECURRING_ENABLED` (rotas respondem 404 e o job não roda);
contratos e ciclos ficam gravados; vendas e títulos já faturados continuam válidos e recebíveis pelo AR.

## 4. Lançamentos com número

Contas da fixture (`ChartOfAccountsFixture.ts`, PRE-ADR M5 e M20). Nenhuma conta nova. `contract.cycle.billed` lança
com código fixo, fora do binding, como o AR formal (N10).

**Plano misto, R$ 150,00 por mês:** 4 cortes (tabela R$ 50,00), R$ 30,00 de crédito, prioridade (referência
R$ 20,00) e 10% de desconto. Rateio: crédito 30,00; resto 120,00 entre cortes (200,00) e prioridade (20,00): cortes
**109,09** (sessões de 27,27, 27,27, 27,27 e 27,28), prioridade **10,91**; desconto 0.

| Passo | Lançamento | `1.1.2.01` | `1.1.2.03` | `2.1.1.01` |
|---|---|---|---|---|
| Ciclo faturado | D `1.1.2.01` 150,00 / C `3.1` 10,91 / C `2.1.1.01` 139,09 | 150,00 | 0 | 139,09 |
| Abre o título (`ar.receivable`) | D `1.1.2.03` 150,00 / C `1.1.2.01` 150,00 | 0 | 150,00 | 139,09 |
| Recebe por Pix ou boleto | D `1.1.1.01` 150,00 / C `1.1.2.03` 150,00 | 0 | 0 | 139,09 |
| *ou* em dinheiro, no balcão | D `1.1.1.02` 150,00 / C `1.1.2.03` 150,00 | 0 | 0 | 139,09 |
| *ou* no cartão (balcão ou recorrente) | D `1.1.2.02` 150,00 / C `1.1.2.03` 150,00 (VP-0.4) | 0 | 0 | 139,09 |
| 3 cortes usados | cada um: D `1.1.2.01` 27,27 / C `3.1` 27,27 e D `2.1.1.01` 27,27 / C `1.1.2.01` 27,27 | 0 | 0 | 57,28 |
| R$ 20,00 do crédito em produto | D `1.1.2.01` 20,00 / C `3.3` 20,00 e D `2.1.1.01` 20,00 / C `1.1.2.01` 20,00 | 0 | 0 | 37,28 |
| Fim do ciclo: 1 corte e R$ 10,00 | D `2.1.1.01` 27,28 / C `3.4` 27,28 e D `2.1.1.01` 10,00 / C `3.4` 10,00 | 0 | 0 | 0 |

Receita total: 10,91 + 81,81 + 20,00 + 37,28 = **150,00**.

**Anular o ciclo sem uso e sem recibo:** estorno do `contract.cycle.billed` (D `3.1` 10,91 / D `2.1.1.01` 139,09 /
C `1.1.2.01` 150,00) e baixa do título pelo caminho da venda parcelada (D `1.1.2.01` 150,00 / C `1.1.2.03` 150,00).
Tudo zera. **Com recibo:** a devolução deixa 150,00 a favor do cliente em `1.1.2.01`, até o reembolso.

**Plano de uma peça `FEE`, R$ 120,00:** D `1.1.2.01` 120,00 / C `3.1` 120,00; título e recebimento como acima.

## 5. Contratos (esboço)

```prisma
model CustomerContract {
  id, userId, unitId
  customerRef   String            // linha do cliente no motor
  planRef       String            // linha do plano no motor
  planSnapshot  Json              // PlanSnapshot (abaixo)
  status        String            // AWAITING_CARD | ACTIVE | UNPAID | CANCELLED | COMPLETED
  collection    String            // MANUAL | CARD
  chargeKind    String?           // PIX | BOLETO (só MANUAL)
  payerJson     String?           // PayerInput da cobrança; PII, fora da auditoria
  priceCents    BigInt
  priceSince    String            // YYYY-MM-DD
  anchorDay     Int               // 1..31
  startDate, nextCycleStart String; endDate String?
  remote        Boolean; contractedAt DateTime
  benefitsUntil String?
  nextPlanRef String?; nextPlanSnapshot Json?; nextPriceCents BigInt?
  cancelRequestedAt DateTime?; cancelMode String?  // END_OF_CYCLE | WITHDRAWAL
  cancelledAt DateTime?; cancelReason String?
  createdById, updatedById, createdAt, updatedAt, deletedAt
}  // índice parcial único (migração): (userId, unitId, customerRef, planRef) WHERE status IN (…vivos) AND deletedAt IS NULL
model ContractCycle {
  id, userId, unitId, contractId
  periodStart, periodEnd, dueDate String
  amountCents   BigInt
  allocation    Json              // [{ benefitKey, kind, cents }]; soma = amountCents
  status        String            // PENDING | BILLING | BILLED | SKIPPED | VOIDING | VOIDED
  claimedAt DateTime?; saleRef String?; providerChargeRef String?   // o último é do BRIEF 2
  @@unique([userId, unitId, contractId, periodStart])
  @@unique([userId, unitId, contractId, providerChargeRef])
}
model ContractPriceChange {
  id, userId, unitId, contractId
  priceCents BigInt; effectiveFrom String; noticeSentAt DateTime?; appliedAt DateTime?; cancelledAt DateTime?
  providerSyncedAt DateTime?      // BRIEF 2
  createdById, createdAt
  @@unique([userId, unitId, contractId, effectiveFrom])
}
model ContractBenefitUse {
  id, userId, unitId, contractId, cycleId
  benefitKey, serviceId String; professionalRef String?; usedOn String
  requestId String; appointmentRef String?
  commissionCents BigInt?; commissionRowRef String?; status String   // PENDING_COMMISSION | DONE
  createdById, createdAt
  @@unique([userId, unitId, contractId, requestId])
}
model ContractUnitSettings { id, userId, unitId, graceDays Int @default(1), updatedById, updatedAt  @@unique([userId, unitId]) }
```

Ciclo, troca de preço e uso não têm `deletedAt`: são registro que só acrescenta. Sem FK com cascata para `User`.

```ts
// DynamicTable `subscriptionPlans`
name: text; price: money > 0; billingInterval: select ['Weekly','Biweekly','Monthly'];
billingMoment: select ['Start','End'] (padrão 'Start'); invoiceServiceId: relation services (obrigatório se houver FEE ou UNLIMITED);
active: boolean
// DynamicTable `subscriptionPlanBenefits` (relation planId)
kind: select ['VISITS','UNLIMITED','CREDIT','DISCOUNT','FEE']  // imutável depois de criado
serviceIds: json (1..50 ids; VISITS e UNLIMITED); quantity: inteiro 1..999 (VISITS); rolloverCycles: inteiro 0..12 (VISITS)
creditAmount: money > 0 (CREDIT); discountPercent: 1..100 (DISCOUNT); referenceValue: money > 0 (UNLIMITED, FEE)
commissionBase: select ['RATEADO','TABELA','FIXO']; commissionFixed: money (FIXO)
// venda: `contractCycleRef` (texto, só leitura). Item: `subscriptionPlanId`, `planBenefitKey`, `planBenefitKind`; tipo 'Plan'

const Cents = z.number().int().positive().max(MAX_CENTS);
const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly);
const BenefitSnapshot = z.object({
  key: z.string().min(1), kind: z.enum(['VISITS','UNLIMITED','CREDIT','DISCOUNT','FEE']),
  serviceIds: z.array(z.string()).max(50), quantity: z.number().int().min(1).max(999).nullable(),
  rolloverCycles: z.number().int().min(0).max(12), creditCents: Cents.nullable(),
  discountPercent: z.number().int().min(1).max(100).nullable(), referenceCents: Cents.nullable(),
  commissionBase: z.enum(['RATEADO','TABELA','FIXO']).nullable(), commissionFixedCents: Cents.nullable(),
}).strict();
const PlanSnapshot = z.object({
  planName: z.string().max(120), interval: z.enum(['Weekly','Biweekly','Monthly']), moment: z.enum(['Start','End']),
  invoiceServiceId: z.string().nullable(), benefits: z.array(BenefitSnapshot).min(1).max(20),
}).strict();

const CreateContractSchema = z.object({
  unitId: z.string().min(1), customerId: z.string().min(1), planId: z.string().min(1), startDate: DateOnly,
  endDate: DateOnly.optional(), collection: z.enum(['MANUAL','CARD']), remote: z.boolean(),
  chargeKind: z.enum(['PIX','BOLETO']).optional(), payer: PayerInputSchema.optional(),   // obrigatórios se MANUAL
}).strict();
const CancelContractSchema = z.object({ reason: z.string().min(3).max(500), mode: z.enum(['END_OF_CYCLE','WITHDRAWAL']) }).strict();
const PriceChangeSchema = z.object({ newPriceCents: Cents, effectiveFrom: DateOnly }).strict();
const PlanChangeSchema = z.object({ planId: z.string().min(1) }).strict();
const BenefitUseSchema = z.object({
  benefitKey: z.string().min(1), serviceId: z.string().min(1), usedOn: DateOnly, requestId: z.string().min(8).max(80),
  professionalRef: z.string().optional(), appointmentRef: z.string().optional(), commissionCents: Cents.optional(),
}).strict();
// puros, sem Prisma:
// allocatePlanPrice(priceCents, benefits) → [{ benefitKey, kind, cents }]   (PRE-ADR §3.2)
// cyclePeriod(interval, anchorDay, periodStart) → { periodEnd, nextStart }; benefitExpiry(interval, anchorDay, periodEnd, rollover)
```

| Rota (família `contracts`, só dono) | Entrada → saída | Erros de negócio |
|---|---|---|
| `POST /api/contracts` | `CreateContractSchema` → contrato | 400 `PLAN_INVALID`, `PRICE_BELOW_CREDIT`, `REFERENCE_REQUIRED`, `PAYER_REQUIRED`; 404 cliente ou plano; 409 `CONTRACT_ALREADY_ACTIVE` |
| `GET /api/contracts`, `GET /api/contracts/:id` | filtros `unitId`, `status`, `customerId`, página → lista ou contrato com ciclos | 404 |
| `POST /api/contracts/:id/cancel` | `CancelContractSchema` → contrato | 400 `WITHDRAWAL_NOT_AVAILABLE`; 409 `CONTRACT_NOT_ACTIVE` |
| `POST /api/contracts/:id/price-change`, `DELETE …/price-change/:changeId` | `PriceChangeSchema` → troca | 400 `PRICE_INCREASE_TOO_EARLY`, `PRICE_BELOW_CREDIT`; 409 `PRICE_CHANGE_APPLIED` |
| `POST /api/contracts/:id/plan-change` | `PlanChangeSchema` → contrato | 400 `PLAN_INVALID`; 409 `CONTRACT_NOT_ACTIVE` |
| `POST /api/contracts/:id/uses` | `BenefitUseSchema` → uso | 400 `BENEFIT_SERVICE_NOT_COVERED`, `BENEFIT_NOT_UNLIMITED`; 409 `CONTRACT_UNPAID`, `BENEFIT_EXPIRED` |
| `POST /api/contracts/cycles/:id/void` | `{ reason }` → ciclo | 409 `CYCLE_HAS_USAGE`, `CYCLE_NOT_BILLED` |
| `GET /api/contracts/benefits?unitId&customerId` | → benefícios vigentes (desconto, ilimitado, saldos por chave) | 404 cliente |
| `GET|PUT /api/contracts/settings?unitId` | `{ graceDays }` | 400 fora de 0..30 |

| Borda | Resposta |
|---|---|
| Dado antigo | venda sem `contractCycleRef` é venda comum; item sem `subscriptionPlanId` é item comum; unidade sem `ContractUnitSettings` usa carência 1; saldo sem prefixo `plan:` é pacote do catálogo |
| Repetição | contratar: índice parcial (409). Ciclo: chave `(contrato, periodStart)`. Lançamento: `(sourceType, cycleId)`. Crédito: `cycle:<id>:<key>`. Título: chave da venda parcelada. Cobrança: `título:tentativa`. Uso: `requestId`. Cancelar duas vezes: a segunda responde 409 `CONTRACT_NOT_ACTIVE` |
| Concorrência | dois jobs no mesmo ciclo: um segue (passos 2 e 3). Cancelar × faturar: o passo 2 relê o contrato na transação; quem perde a troca de estado desiste sem efeito. Anular × usar a peça: a troca `BILLED → VOIDING` e a checagem de uso ficam na mesma transação; o uso relê o ciclo e recebe 409 `CYCLE_NOT_BILLED` |
| Uso errado | campo a mais ou faltando → 400 (Zod `.strict()`). Id inexistente ou de outro dono ou unidade → 404. Nenhum erro de negócio responde 401 |
| Quem pode | só o dono da conta (`ContractPolicy`). Família `contracts` entra na lista "só dono" do portão (N9). **Nada abre ao funcionário** |
| Contagem | 200 contratos por rodada do job; ciclo corrente + 1 atrasado por contrato e rodada; 20 peças por plano; 50 serviços por peça. A conta é feita antes de faturar |
| Limite que recusa × só impresso | todos acima recusam ou adiam. A conferência "Σ saldos de peça = passivo dos ciclos" só avisa |
| Efeito ao lado | venda e itens: `DynamicTableService` com `isSystem`. Lançamento: `ContractCycleBridge`. Saldo: `PackageBalanceService`. Título: `ReceivableService`, pela ponte da venda parcelada. Cobrança: `CollectionChargeService`. E-mail: `EmailDeliveryService.enqueue` |
| Formato gravado | `contractCycleRef` = id do ciclo. `packageId` = `plan:<contractId>:<benefitKey>:<periodStart>`. `originKey` = `cycle:<cycleId>:<benefitKey>`. `sourceId` do lançamento = id do ciclo |

## 6. Checklist numerado (um commit por item, com o id no título)

**PR-0 — contrato (nada muda para quem usa)**
- **CR-0.1** Migração aditiva: as cinco tabelas do §5 e o índice parcial do contrato, com prólogo `IF NOT EXISTS`.
- **CR-0.2** `features/contracts/models/allocatePlanPrice.ts`, puro: crédito pelo valor de face, desconto zero, resto
  pela referência, resíduo na última peça. Recusa preço menor que o crédito e peça sem referência em plano misto.
- **CR-0.3** `features/contracts/models/cycleCalendar.ts`, puro: `cyclePeriod` e `benefitExpiry`, com a âncora
  fixa do F-CR-1 (a): soma os meses a `startDate`, não ao ciclo anterior.
- **CR-0.4** Presets `subscriptionPlans` e `subscriptionPlanBenefits`, registro em `registry.ts`, e o plugin de uma
  tabela só (campos por `kind`, `kind` imutável).
- **CR-0.5** Venda: campo `contractCycleRef`. Item: `subscriptionPlanId`, `planBenefitKey`, `planBenefitKind` e o tipo
  `Plan` em `validateSaleItemXor` e em `validateNoMixedItemTypesOnInsert`; item `Plan` só por `isSystem`.
- **CR-0.6** Varredura dos doze leitores de tipo de item (N2): cada um ganha o caso `Plan` ou um teste que prova que
  não precisa. A lista e o resultado entram no corpo do PR.
- **CR-0.7** DTOs Zod `.strict()` do §5, `CONTRACT_TRANSITIONS` e `CYCLE_TRANSITIONS`, snapshot de shape (só insere).
- **CR-0.8** Chave `CONTRACTS_RECURRING_ENABLED` (padrão desligada), lida em um ponto só.

**PR-1 — contratar, cancelar e ajustar (depois do PR-0)**
- **CR-1.1** `IContractRepository` e `ContractRepository` (com `tx` em toda escrita), `ContractPolicy`, factory.
- **CR-1.2** `ContractService.create`: lê plano e peças, monta o retrato, calcula as referências e grava. Recusas do §5.
- **CR-1.3** `cancel` no modo `END_OF_CYCLE` e a troca de plano agendada.
- **CR-1.4** `ContractPriceChange`: criar, cancelar, as duas recusas e o aviso por e-mail (`CONTRACT_PRICE_NOTICE`).
- **CR-1.5** `ContractUnitSettings`: `GET` e `PUT`; teste "com contador ativo, o dono grava e recebe 200".
- **CR-1.6** Rotas, controller, doc em `routes/docs/`, contagem do `openapi-paths.test.ts`, família `contracts` no
  portão do funcionário e no teste de inventário, `eventType` novos na allowlist de `auditCanonical.ts`.

**PR-2 — faturar o ciclo (depois do PR-1; espera a venda parcelada PR-1 e o pacote por sessões PR-1 na `main`)**
- **CR-2.1** `ContractCycleBilledMapper` e `ContractCycleBridge`: lançamento do §4 pelo rateio do ciclo. Começa lendo
  `lib/factory.ts:1455-1462, 2804-2813`: se evento fora do binding não puder ser registrado, lança direto pelo
  `PostingService`, como `ReceivableService.ts:943-966`.
- **CR-2.2** Emenda A em código: `maybeSyncSaleFinalized` e `maybeSyncSalePackageSold` saem sem lançar em venda com
  `contractCycleRef`; `SaleInstallmentBridge` e `reconcileInstallmentSales` aceitam a âncora `contract.cycle.billed`;
  `reconcileSaleSales` pula a venda de ciclo.
- **CR-2.3** `PackageBalanceService.creditFromOrigin` em reais (sem lote), se o pacote por sessões não o tiver
  entregue (§13). Teste: crédito por chave `cycle:` entra na antecipação de IBS e CBS do mês; e a sequência do PS-2.9
  roda igual em saldo de chave `plan:`.
- **CR-2.4** `CycleBillingService.billCycle` com os passos 1 a 9 do §2.3.
- **CR-2.5** Passe `reconcileContractCycles` (tabela "se caiu depois de") e o registro na bandeja de pendências.
- **CR-2.6** `ContractCycleScheduler` (molde `ProposalExpiryScheduler`): trava local, sem timer em teste, `job.failed`
  com alerta. Não roda com a chave desligada.
- **CR-2.7** `TieOutDiagnosticService`: `contract.cycle.billed` entra nas origens do amarre do PDV.
- **CR-2.8** Conferência que só avisa: `Σ` saldos de chave `plan:` = crédito de `2.1.1.01` dos ciclos menos os usos.

**PR-3 — cobrar sozinho e atraso (depois do PR-2)**
- **CR-3.1** `CollectionChargeService.createForCycle` e o passe de cobrança (passo 10).
- **CR-3.2** Guarda `RECEIVABLE_PAID_AT_PROVIDER` na criação de cobrança e no recebimento manual. Começa lendo por
  onde a confirmação da conciliação registra o recibo, para ela passar.
- **CR-3.3** E-mail `CONTRACT_CYCLE_CHARGE`: finalidade nova em `EMAIL_PURPOSE_SENDER`, modelo em pt e en, pendência
  `CYCLE_NOTICE_NOT_SENT`.
- **CR-3.4** Passe de atraso (`ACTIVE ↔ UNPAID`) e a recusa de ciclo novo em `UNPAID`.

**PR-4 — peças sem saldo, arrependimento e anular ciclo (depois do PR-2; CR-4.4 espera a devolução de pacote)**
- **CR-4.1** `POST …/uses` com a comissão em dois passos e o passe que conclui.
- **CR-4.2** `GET /api/contracts/benefits`, e o bloco `origin` em `GET /api/package-balances` para chave `plan:`.
- **CR-4.3** `cancel` no modo `WITHDRAWAL` e a pendência `CONTRACT_WITHDRAWAL_REFUND`.
- **CR-4.4** `PackageBalanceService.reverseCreditFromOrigin` (a mesma conta de `reverseCreditFromSale`, com a chave
  de origem) e `POST …/cycles/:id/void` com os quatro passos do §2.8; `SaleReversalBridge` aprende a origem
  `contract.cycle.billed`.
- **CR-4.5** Varredura dos leitores de `packageId` que buscam a linha no catálogo (aviso de validade, nota do vencido,
  aceite de pacote): cada um trata a chave `plan:` ou ganha teste. Lista no corpo do PR.

**PR-5 — nota e base fiscal do ciclo (depois do PR-2; revisor fiscal)**
- **CR-5.1** Emissão: terceira âncora `contract.cycle.billed`; linhas `FEE` e `UNLIMITED` com o serviço de
  `invoiceServiceId`; venda só com `VISITS` e `CREDIT` responde a recusa do pacote ("emite no consumo").
- **CR-5.2** Base de receita por item: linhas `FEE` e `UNLIMITED` gravadas depois do `contract.cycle.billed`.
- **CR-5.3** Teste: a venda de ciclo sem nota aparece na mesma conferência em que a venda a prazo sem nota aparece. Se
  a venda a prazo não aparecer em nenhuma, registrar na caixa e não inventar conferência aqui.

**PR-6 — tela do plano (depois do PR-1)**
- **CR-6.1** Lista e formulário do plano, com as peças: campos por tipo, serviços com busca, prévia do rateio.
- **CR-6.2** Textos em pt e en no namespace novo `contracts`, registrado no mesmo PR; vazio, carregando, erro com
  "tentar de novo" e sem permissão.

**PR-7 — tela do contrato (depois do PR-6 e do PR-3)**
- **CR-7.1** Contratar: cliente, plano, início, cobrança, "contratado fora do balcão", pagador.
- **CR-7.2** Detalhe: estado, próximo ciclo, ciclos com venda, título e cobrança, e a frase do pagamento aprovado.
- **CR-7.3** Cancelar (com o aviso dos 7 dias quando couber), reajuste e troca de plano; configuração da carência.

**PR-8 — tela do uso (depois do PR-7 e do PR-4)**
- **CR-8.1** Registrar atendimento ilimitado; saldos de plano com o nome do plano; sugestão do desconto na venda.
- **CR-8.2** Anular ciclo e a pendência de arrependimento. 375 px e só teclado nas telas dos PRs 6 a 8.

**Gates que o diff aciona:** `npx tsc --noEmit` nos dois lados; `npm run check:arch`; snapshot de shape; contagem do
OpenAPI; paridade i18n; allowlist do `auditCanonical.ts`; teste de inventário do `tenantMemberGate`.

## 7. Testes-guarda que falhariam hoje

| Teste | Hoje | Depois |
|---|---|---|
| T-1 rateio de 150,00 no plano do §4 | não existe função | 30,00 · 109,09 · 10,91 · 0 |
| T-2 item de venda com `subscriptionPlanId` | 400 "informe exatamente um" (N1) | grava, só por `isSystem` |
| T-3 faturar duas vezes o mesmo período | não existe ciclo | 1 venda, 1 lançamento, 1 título |
| T-4 venda de ciclo finalizada | o reprocessamento lançaria `sale.finalized` | nenhum `sale.finalized`; um `contract.cycle.billed` |
| T-5 título com cobrança `PAID` sem baixa | aceita outra cobrança (N8) | 409 `RECEIVABLE_PAID_AT_PROVIDER` |
| T-6 aumento com 11 meses | não existe contrato | 400 `PRICE_INCREASE_TOO_EARLY` |

## Critérios de aceite (DoR)

Plano de exemplo: o plano misto do §4, mensal, fatura no começo. Cliente com cadastro e e-mail. Chave ligada no teste.

1. **Dado** o plano de exemplo, **quando** o dono contrata para o cliente com início em 01/03/2027 e cobrança por Pix,
   **então** o contrato nasce `ACTIVE` com o retrato em centavos e `priceCents` 15.000 — *Verificação:*
   `*.integration.test.ts`
2. **Dado** o contrato do critério 1, **quando** o job roda em 01/03/2027, **então** existem 1 ciclo `BILLED`, 1 venda
   `Finalized` com 3 itens `Plan`, 1 lançamento `contract.cycle.billed` (C `3.1` 1.091, C `2.1.1.01` 13.909), 2
   saldos de chave `plan:` (10.909 em 4 sessões e 3.000) e 1 título `OPEN` de 15.000 — *Verificação:*
   `*.acceptance.test.ts`
3. **Dado** o ciclo do critério 2, **quando** o título é recebido por Pix, por dinheiro e por cartão (três casos),
   **então** o débito é `1.1.1.01`, `1.1.1.02` e `1.1.2.02`, e `1.1.2.03` fecha em 0 nos três — *Verificação:*
   `*.acceptance.test.ts`
4. **Dado** o ciclo do critério 2, **quando** o cliente usa 3 cortes e R$ 20,00 do crédito e o ciclo termina, **então**
   `2.1.1.01` do contrato é 0, a receita soma 15.000 (§4) e cada uso está gravado como `Package Balance` —
   *Verificação:* `*.acceptance.test.ts`
5. **Dado** o contrato `ACTIVE`, **quando** duas rodadas do job faturam o mesmo período ao mesmo tempo, **então** há 1
   ciclo, 1 venda, 1 lançamento e 1 título — *Verificação:* `*.integration.test.ts`
6. **Dado** uma queda depois de cada passo de 2 a 9 do §2.3 (oito casos), **quando** o passe roda, **então** o ciclo
   chega a `BILLED` com 1 venda, 1 lançamento, cada saldo creditado uma vez e 1 título — *Verificação:*
   `*.integration.test.ts`
7. **Dado** uma venda de ciclo finalizada, **quando** o reprocessamento das vendas roda, **então** não existe
   `sale.finalized` nem `sale.package.sold` para ela — *Verificação:* `*.integration.test.ts`
8. **Dado** o contrato `MANUAL` com Pix, **quando** o ciclo fecha, **então** existe 1 cobrança `PENDING` do título e 1
   e-mail `QUEUED` com a chave `cycle-charge:<cycleId>`; repetir o passe não cria outra — *Verificação:*
   `*.integration.test.ts`
9. **Dado** o provedor fora do ar no passo 10, **quando** o passe roda de novo com ele de volta, **então** a cobrança
   é emitida uma vez e o ciclo já estava `BILLED` — *Verificação:* `*.integration.test.ts`
10. **Dado** um ciclo com `dueDate` + carência no passado e título aberto, **quando** o passe de atraso roda, **então**
    o contrato vira `UNPAID` e o job não cria o ciclo seguinte; recebido o título, volta a `ACTIVE` e o ciclo
    atrasado é faturado na rodada seguinte, um por rodada — *Verificação:* `*.integration.test.ts`
11. **Dado** um título de ciclo com cobrança `PAID` e sem recibo, **quando** se pede outra cobrança ou um recebimento
    manual, **então** 409 `RECEIVABLE_PAID_AT_PROVIDER`; o contrato **não** vira `UNPAID`; a confirmação da
    conciliação baixa o título — *Verificação:* `*.integration.test.ts`
12. **Dado** o contrato com ciclo pago até 31/03, **quando** o dono cancela em 10/03 no modo `END_OF_CYCLE`, **então**
    o estado é `CANCELLED`, `benefitsUntil` é 31/03, nenhum ciclo novo nasce, nenhum lançamento é feito e os saldos
    seguem com a validade que tinham — *Verificação:* `*.integration.test.ts`
13. **Dado** cancelar e faturar ao mesmo tempo, **quando** os dois terminam, **então** ou o ciclo existe e o contrato
    está `CANCELLED` com `benefitsUntil` no fim dele, ou não existe ciclo; nunca um ciclo `BILLING` de contrato
    cancelado — *Verificação:* `*.integration.test.ts`
14. **Dado** um contrato `remote` com 5 dias, **quando** o dono cancela no modo `WITHDRAWAL`, **então**
    `benefitsUntil` é hoje e nasce a pendência `CONTRACT_WITHDRAWAL_REFUND`; com 8 dias, ou com `remote = false`, 400
    `WITHDRAWAL_NOT_AVAILABLE` — *Verificação:* `*.integration.test.ts`
15. **Dado** um ciclo `BILLED` sem uso e sem recibo, **quando** o dono o anula, **então** os saldos voltam a 0, o
    lançamento é estornado, o título é baixado, `1.1.2.01`, `1.1.2.03` e `2.1.1.01` fecham em 0 e o ciclo é
    `VOIDED`; com 1 corte usado, 409 `CYCLE_HAS_USAGE` e nada muda — *Verificação:* `*.acceptance.test.ts`
16. **Dado** `priceSince` em 01/03/2027, **quando** o dono pede aumento para 01/02/2028, **então** 400
    `PRICE_INCREASE_TOO_EARLY`; para 01/03/2028, pedido com 30 dias ou mais de antecedência, grava, enfileira o aviso
    e o ciclo de 01/03/2028 sai com o preço novo e o rateio refeito; o de 01/02/2028, com o antigo —
    *Verificação:* `*.integration.test.ts`
17. **Dado** o plano trocado com um ciclo já faturado, **quando** o ciclo seguinte é faturado, **então** ele usa o
    retrato e o preço novos e o ciclo anterior não mudou — *Verificação:* `*.integration.test.ts`
18. **Dado** uma peça `UNLIMITED`, **quando** o operador registra o atendimento duas vezes com o mesmo `requestId`,
    **então** há 1 uso, 1 linha de comissão e nenhum lançamento; com o contrato `UNPAID`, 409 `CONTRACT_UNPAID` —
    *Verificação:* `*.integration.test.ts`
19. **Dado** o plano editado depois da contratação, **quando** o ciclo fatura, **então** usa o retrato do contrato —
    *Verificação:* `*.integration.test.ts`
20. **Dado** um plano com crédito de R$ 30,00 e preço de R$ 25,00, **quando** o dono contrata, **então** 400
    `PRICE_BELOW_CREDIT` e nada é gravado — *Verificação:* `*.integration.test.ts`
21. **Dado** um contrato de outra unidade ou de outro dono, **quando** se pede qualquer rota com o id dele, **então**
    404 — *Verificação:* `*.integration.test.ts`
22. **Dado** um funcionário, **quando** chama `GET /api/contracts`, **então** 403 `MEMBER_ROUTE_NOT_ENABLED` —
    *Verificação:* `*.integration.test.ts`
23. **Dado** um contador ativo na unidade, **quando** o dono grava `graceDays = 5`, **então** 200 —
    *Verificação:* `*.integration.test.ts`
24. **Dado** a venda do ciclo do critério 2, **quando** a pessoa emite a nota, **então** o documento tem 1 linha de
    serviço de 10,91, com o serviço de `invoiceServiceId`; um plano só de visitas responde a recusa "emite no
    consumo" — *Verificação:* `*.integration.test.ts`
25. **Dado** a chave desligada, **quando** se chama qualquer rota de `contracts`, **então** 404 e o job não fatura —
    *Verificação:* `*.integration.test.ts`
26. **Dado** o período contábil de março fechado, **quando** o ciclo de 01/03 fatura, **então** a venda existe, o
    lançamento vira pendência na bandeja com alerta, e ele é feito quando o período abre — *Verificação:*
    `*.integration.test.ts`
27. **Dado** um contrato mensal com início em 31/01/2027, **quando** o calendário calcula os ciclos, **então** eles
    começam em 31/01, 28/02, 31/03 e 30/04 de 2027; e com início em 31/01/2028, o segundo começa em 29/02 —
    *Verificação:* `*.unit.test.ts`
28. **Dado** um ciclo já lançado, queda antes de creditar o saldo (falha injetada) e o mês fechado em seguida, **quando** o
    passe roda, **então** o saldo é creditado, o ciclo fica `BILLED` e há um `contract.cycle.billed` só —
    *Verificação:* `*.integration.test.ts`

- [ ] Lista de planos vazia mostra o estado vazio com o botão de criar; carregando; erro com "tentar de novo"; sem
  permissão sem dado — *Verificação:* `vitest`
- [ ] O formulário do plano mostra só os campos do tipo de peça escolhido e a prévia do rateio em reais —
  *Verificação:* `vitest`
- [ ] O detalhe do contrato mostra a frase "Pagamento aprovado em ‹data›. A baixa ainda não ocorreu: sai na
  conciliação." quando há cobrança `PAID` sem recibo — *Verificação:* `vitest`
- [ ] Cancelar um contrato `remote` com até 7 dias mostra a opção de arrependimento e o texto do art. 49 —
  *Verificação:* `vitest`
- [ ] Cada código de erro do §5 tem texto em pt e em en — *Verificação:* `vitest`
- [ ] Telas de plano, contrato e uso a 375 px, sem rolagem horizontal, e o percurso inteiro com Tab, Shift+Tab, Enter
  e Esc — *Verificação:* `vitest` e roteiro de Playwright
- [ ] **Não funcional:** `GET /api/contracts` responde com p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant
  e 500 contratos (alvo "Desempenho, lista" do destino §14), medido em 20 chamadas — *Verificação:*
  `*.integration.test.ts` com tenant semeado
- [ ] **Não funcional:** uma rodada do job trata no máximo 200 contratos e, por contrato, no máximo 2 ciclos —
  *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Cartão recorrente (BRIEF 2). Ciclo maior que um mês (`L-20261222-153217-7cd9`).
- Período de teste, pausa, multa de fidelidade, índice de reajuste automático, cobrança proporcional.
- Comissão calculada pela base do plano (`L-20261222-182117-2696`). Conferir o desconto do plano no servidor e
  restringir onde o crédito vale (caixa, §12).
- Validade, uso, estorno do uso, vencimento e nota do saldo: são do pacote por sessões e da devolução de pacote.
- Devolver dinheiro sozinho no arrependimento. Anular ciclo com peça usada. Reemitir cobrança vencida.
- Abrir qualquer rota ao funcionário. WhatsApp nativo. Emissão de nota sozinha ou em lote.
- Mudar a baixa do título: continua humana, pela conciliação (PP-D5).

## 8. Fases: o que a revisão da noite deve conseguir provar

| Fase | Itens | Comportamento e comando | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | CR-0.1 a 0.8 | T-1, T-2 e o calendário: `npx jest src/features/contracts/models --selectProjects unit`; presets com `--runInBand` | nenhuma tabela existente muda; venda comum e item comum sem diff; soma do rateio = preço | **handoff depois do CR-0.4** |
| **PR-1** | CR-1.1 a 1.6 | critérios 1, 12 (sem ciclo), 16 (recusas), 17 (agendar), 20 a 23, 25: `npx jest src/features/contracts --selectProjects integration --runInBand` | checagem de estado e escrita na mesma transação; um contrato vivo por cliente e plano | fecha aqui |
| **PR-2** | CR-2.1 a 2.8 | critérios 2 a 7, 19 e 26 | 1 ciclo = 1 venda = 1 lançamento = 1 título; venda de ciclo nunca tem `sale.finalized`; `Σ` rateio = valor do título; saldo de plano passa no teste gêmeo do pacote; nada de `accounting` importado por `features/dynamicTables/**` | **handoff depois do CR-2.4** |
| **PR-3** | CR-3.1 a 3.4 | critérios 8 a 11 | nenhum aviso do provedor baixa título; cobrança manual de título comum sem diff, salvo a guarda nova | sessão curta |
| **PR-4** | CR-4.1 a 4.5 | critérios 13 a 15 e 18 | anular fecha as três contas em 0; nenhum efeito antes da guarda de uso; nenhuma conta de devolução fora de `PackageBalanceService` | handoff depois do CR-4.3 se a devolução de pacote não estiver na `main` |
| **PR-5** | CR-5.1 a 5.3 | critério 24: `npx jest src/features/accounting/services/__tests__ --selectProjects integration --runInBand` | nota de venda comum e de pacote com payload idêntico | sessão curta |
| **PR-6 a 8** | CR-6.1 a 8.2 | checklist de tela: `npx vitest run <pasta>`; build de produção | paridade pt e en; tela de venda sem contrato não muda | uma sessão por PR |

Todos saem da `main` e voltam para ela. Nenhum pede `integration/*`: tudo fica atrás da chave desligada, e o PR-0 só
acrescenta.

### Fichas

| Campo | PR-0 | PR-1 | PR-2 | PR-3 | PR-4 |
|---|---|---|---|---|---|
| Branch | `dev/cr-0-contrato` | `dev/cr-1-contratar` | `dev/cr-2-faturar` | `dev/cr-3-cobrar` | `dev/cr-4-pecas-anular` |
| Destino | `main` | `main` | `main` | `main` | `main` |
| Sobreposição | `schema.prisma`, presets de venda e `saleItems.ts` (VP PR-0, PM PR-0, PS PR-0, BRIEF da venda mista) | `tenantMemberGate.ts`, `auditCanonical.ts` | pontes da venda e reconcile (VP PR-1, PS PR-1, E1 PR-B) | `CollectionChargeService` (EP PR-1, RM), `EmailDto.ts` (EC) | `PackageBalanceService` (PS PR-2, E1), `SaleReversalBridge` (VP PR-2) |
| Dependências | PRE-ADR e este BRIEF na `main`; VP PR-0 | PR-0; EC-PR-0 para o aviso do CR-1.4 | PR-1; VP PR-1; PS PR-1 | PR-2; envio `TENANT` do e-mail (EC-14) | PR-2; E1 PR-B para o CR-4.4; VP PR-2 |
| Tamanho | 15 arquivos, cerca de 780 linhas | cerca de 14 arquivos, 750 linhas | 15 arquivos, cerca de 800 linhas | cerca de 10 arquivos, 550 linhas | cerca de 14 arquivos, 750 linhas |
| Aprovação | revisor (migração em dinheiro) | revisor (dinheiro e lei) | revisor (dinheiro) | revisor (dinheiro) | revisor (dinheiro e lei) |
| Depois de pronto | migração; `install-table` dos planos; `sync-preset` de venda e itens; nada visível | contrato pela API, com a chave ligada só em teste | ciclo fatura pela API | cobrança sozinha e atraso | uso, arrependimento e anulação |
| Se der errado | `git revert`; tabelas vazias | `git revert`; contratos ficam gravados e inertes | desligar a chave; `git revert`; vendas e títulos já feitos seguem válidos | `git revert`; cobranças emitidas seguem vivas no provedor | `git revert` |

| Campo | PR-5 | PR-6 | PR-7 | PR-8 |
|---|---|---|---|---|
| Branch | `dev/cr-5-nota` | `dev/cr-6-tela-plano` | `dev/cr-7-tela-contrato` | `dev/cr-8-tela-uso` |
| Destino | `main` | `main` | `main` | `main` |
| Sobreposição | `FiscalDocumentEmissionService` (VP PR-3) | menu de finanças | telas de título do AR | `SaleActionModals` (PM PR-6, PS PR-4) |
| Dependências | PR-2 | PR-1 | PR-6, PR-3 | PR-7, PR-4, PS PR-3 |
| Tamanho | cerca de 6 arquivos, 350 linhas | cerca de 12 arquivos, 700 linhas | cerca de 14 arquivos, 780 linhas | cerca de 10 arquivos, 600 linhas |
| Aprovação | revisor (lei) | verde | verde | verde |
| Depois de pronto | a nota do ciclo sai pela tela de hoje | o salão monta o plano (chave ligada só em teste) | contrata, cancela e reajusta | registra uso e anula ciclo |
| Se der errado | `git revert`; nota emitida não volta | `git revert` | `git revert` | `git revert` |

## 9. Forks

### F-CR-1 — dia 29, 30 ou 31 no plano mensal (produto) — `RESPONDIDO — D-2026-12-03-ODOO`

Vale para o contrato `MANUAL`. No cartão, quem marca a data é o provedor (BRIEF 2).

| Opção | Como fica | Custo |
|---|---|---|
| **(a) adotada** — âncora fixa | contratou em 31/01: fevereiro cobra no último dia (28 ou 29), março volta ao dia 31 | o intervalo entre cobranças varia de 28 a 31 dias; o ciclo de fevereiro é mais curto pelo mesmo preço |
| (b) âncora que escorrega | fevereiro cobra dia 28 e os meses seguintes ficam no dia 28 | o cliente perde o "meu dia"; depois de um fevereiro, ninguém mais cobra no dia 30 ou 31. É o que a conta de datas do ERPNext produz |
| (c) só dias 1 a 28 | contrato feito em 29, 30 ou 31 pede outro dia, de 1 a 28 | uma pergunta a mais na contratação; é o limite do `billing_day` do Mercado Pago (BRIEF 2, P-c) |

Fonte: Odoo Community, nas faturas recorrentes: a próxima data soma os meses à data da **primeira** fatura e mantém o
dia do mês quando ele existe (§9.1, parte 1).

### 9.1 Respondido pela consulta — `RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext`

**Dúvida:** (1) plano mensal contratado em 29, 30 ou 31: em que dia cai o ciclo nos meses curtos? (2) trocar o plano
com ciclo faturado e não pago: o ciclo muda? (3) o primeiro ciclo é cheio ou proporcional?
**Fonte:** (1) Odoo, faturas recorrentes (o módulo de assinatura não está no Community, mas esta parte está); (2) decisão e comportamento nossos; (3) ERPNext, porque o Odoo não responde: o módulo
de assinatura não está no Community.
**Regra adotada (D-2026-12-03-ODOO):** (1) âncora fixa na data original: mês sem aquele dia usa o último, e o seguinte
volta ao dia. (3) o primeiro ciclo é cheio, a partir da data de início; plano pago adiantado
não tem proporcional.
**Sem resposta:** nenhuma.
**Contexto (não é regra):** (1) o ERPNext calcula o fim do período somando um mês ao início e começa o seguinte no dia
depois do fim; `inferido`: num mês curto o dia recua e não volta. Nenhum código trata o caso no
`Subscription`. Já a repetição automática do Frappe guarda o dia do mês e aplica a mesma regra do Odoo.
**Opções configuráveis:** `follow_calendar_months` (padrão desligado; exige data de fim; o primeiro período vai até o
fim do mês); `prorate` nas configurações (só alcança plano pós-pago).
**Onde vi:** `frappe/erpnext@d22758970c61af330a666f1e2720eb8ed78750c4` (version-16) —
`erpnext/accounts/doctype/subscription/subscription.py:159-198` (`get_current_invoice_end`), `:226-251`
(`get_billing_cycle_data`), `:402-412`, `:626-636` (próximo início = fim + 1) e `:815-825` (`get_prorata_factor`
devolve 1 no pré-pago). Parte (1): `odoo/odoo@6f8e8e4` (20.0), `addons/account/models/account_move.py:4974-4988`
(`_apply_delta_recurring_entries`); `frappe/frappe@1e59ebb`, `automation/doctype/auto_repeat/auto_repeat.py:363, 517-520`. Odoo, módulos: `odoo/odoo@b90af5a0c942d287e7a59a7ef7b86421650f2e39` (20.0).
**Busca negativa:** Odoo, `arvore` com `subscription|recurring|recurrence`: só `mysubscription` (a assinatura do
próprio Odoo), recorrência de tarefa de projeto e um ícone. ERPNext, `subscription.py`: nenhuma ocorrência de
`has_value_changed` nem de reação a mudança em `plans`.
**Configurações e ligações varridas:** `subscription.json` (campos e padrões) aberto; `subscription.js` aberto (só
botões de cancelar, reiniciar e buscar atualizações). Não varri `subscription_settings.json` nem `hooks.py`.
**Não olhei:** a tela das faturas recorrentes do Odoo, os testes do `Subscription`.
**No Luminaris:** (2) a venda finalizada é imutável (`SalesModule.ts:178-189`, R13 da venda parcelada) e o PRE-ADR
§3.8 pôs a troca no ciclo seguinte: o ciclo aberto fica como está. (3) adotado no §2.3. Tradução declarada:
"assinatura" do ERPNext = o nosso contrato; "fatura" = a venda do ciclo.

### 9.2 O que não foi à consulta, e por quê

- Receita por peça, nota e imposto: contábil e fiscal (§10). Arrependimento: lei (§2.8).
- Saldo creditado no faturamento e não no pagamento: decorre de F-RR-1 (a) e do pacote, que credita na venda.

## 10. Pendente de validação externa

Nenhuma trava o checklist. Herdadas do PRE-ADR §10, com a leitura adotada: **P-RR-6** (nota do ciclo), **P-RR-9**
(rateio e receita por peça) e **P-RR-10** (Simples). Novas:

| # | Pergunta exata | Leitura adotada | O que muda se a resposta for outra |
|---|---|---|---|
| P-CR-1 (advogado) | Contrato fechado no balcão, com o cartão autorizado pelo cliente no próprio celular, é "fora do estabelecimento" para o art. 49 do CDC? E o contrato fechado por link enviado por e-mail? | Balcão: não. Link por e-mail: sim. O campo `remote` é marcado por quem contrata | Se o balcão também contar, `remote` passa a ser sempre verdadeiro: um ponto, a regra do `WITHDRAWAL` |
| P-CR-2 (advogado) | No arrependimento, o serviço já prestado nos 7 dias pode ser descontado da devolução? | Não desconta: o parágrafo único manda devolver os valores pagos. Por isso ciclo com uso não se anula sozinho; uma pessoa decide | Se puder descontar, a anulação passa a aceitar ciclo com uso e cobra o usado |
| P-CR-3 (contador) | A receita de `FEE` e `UNLIMITED` pode ir para `3.1`, a mesma conta dos serviços, com código fixo? | Sim | Troca de um código de conta no mapper; ciclo já lançado não muda |

Lei lida: CDC, art. 49 e parágrafo único ([acervo](https://github.com/ctresb/leis/blob/b7ec7b79cc380cc70b633c8b6c303c25c5b1825c/federal/leis-ordinarias/1990/lei-8078-1990-09-11.md), texto compilado, cópia de 13/10/2026; fonte oficial: `https://normas.leg.br/?urn=urn:lex:br:federal:lei:1990-09-11;8078`). Decreto 7.962/2013, art. 5º ([acervo](https://github.com/ctresb/leis/blob/39239e708b021186cea3d407a5fc7984f2c725f5/federal/decretos/2013/dec-7962-2013-03-15.md), **texto original, não compilado**; fonte oficial: `https://normas.leg.br/?urn=urn:lex:br:federal:decreto:2013-03-15;7962`). Relatório: [`pesquisas-legais/contratos-recorrentes/relatorio.md`](../../pesquisas-legais/contratos-recorrentes/relatorio.md).

## 11. Insumos ausentes, e o que não foi verificado

- **Não li** `lib/factory.ts` no trecho do registro de mapper: o CR-2.1 começa por ele (N10).
- **Não li** por onde a confirmação da conciliação registra o recibo: o CR-3.2 começa por ele.
- **Não li** o plugin de comissões linha a linha: o CR-4.1 copia os campos de `commissions.ts:36-48` depois de lê-lo.
- **Não li** `TieOutDiagnosticService.ts` nem `AccountingScopeSettingsService.ts`: N11 e N13 vêm de outros BRIEFs.
- **Não conferi** se o Decreto 7.962, art. 5º, foi alterado depois de 2013 (o acervo só tem o texto original).
- **Não medi** o tamanho real de cada PR; os números das fichas são estimativa.
- A venda parcelada, o pacote por sessões e a devolução de pacote são BRIEF, não código: os nomes de função podem mudar.

## 12. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. Tipo de item `Plan` em vez de reusar `Service` ou `Package`: um item de serviço puxaria a regra de agenda (N4), e um
   de pacote, a ponte do pacote (N5).
2. Um saldo por ciclo e peça, com o prazo informado no crédito. Dispensa `extendValidity` e não cria regra de validade.
3. `contract.cycle.billed` com código de conta fixo, fora do binding, como o AR formal. Custo: unidade que trocou a
   conta de receita de serviço no binding continua recebendo `FEE` e `UNLIMITED` em `3.1` (P-CR-3).
4. Saldo creditado no faturamento, não no pagamento. Custo: quem não paga pode usar o ciclo já faturado.
5. Carência de 1 dia por padrão (o padrão do ERPNext), de 0 a 30, por unidade, em tabela própria.
6. Aviso de reajuste com 30 dias; redução de preço sem prazo.
7. Troca de plano no ciclo seguinte, sem contar como reajuste.
8. Baixa por perda não reativa o contrato.
9. A guarda "pago no provedor, baixa pendente" vale para Pix e boleto de qualquer título, não só de ciclo: é o mesmo
   defeito (N8). Custo: muda um comportamento do F5 que já está em uso.
10. Quinzenal = 14 dias.
11. Anular ciclo só sem uso. Arrependimento não devolve dinheiro sozinho.
12. Chave de ambiente única, desligada até o último PR do BRIEF 2.
13. A comissão do atendimento ilimitado é valor digitado, com o padrão da peça.

**Achados fora de escopo (na caixa):** `L-20261222-185849-0d1e` (desconto do plano sem conferência no servidor) ·
`L-20261222-185850-2550` (crédito do plano sem "em quais serviços vale") · `L-20261222-185851-3894` (título pago no provedor aceita
outra cobrança hoje; o CR-3.2 fecha) · `L-20261222-185852-a788` (Decreto 7.962 só no texto original, no acervo).

## 13. Dependências de merge, e o que este BRIEF pede aos vizinhos

- PRE-ADR-RECEITA-RECORRENTE e este BRIEF · antes de tudo · sem eles não há o que executar.
- VP PR-0 (`paymentCondition`, `installmentPlan`, cartão no recibo) · antes do PR-0 · o cabeçalho do ciclo usa os campos.
- VP PR-1 (`SaleInstallmentBridge`) · antes do PR-2 · sem ela o ciclo não vira título.
- PS PR-1 (`creditFromOrigin`, lote) · antes do PR-2 · sem ele a peça `VISITS` não credita.
- PS PR-2 (teste gêmeo PS-2.9) · antes do CR-2.3 fechar · o saldo de plano tem de passar no mesmo teste.
- E1 PR-B (`reverseCreditFromSale`) · antes do CR-4.4 · o estorno por chave nasce em cima dele.
- EC-PR-0 e o envio `TENANT` · antes do CR-1.4 e do PR-3 · sem eles não há aviso.
- PR-0 → PR-1 → PR-2 → PR-3, PR-4 e PR-5 (em qualquer ordem) → telas.
- `sync-preset` de `sales` e dos itens · logo depois do PR-0, por unidade · sem ele a venda de ciclo é recusada.

**Pedidos aos vizinhos:**

| # | A quem | O que | Se não vier |
|---|---|---|---|
| V1 | venda parcelada | **Emenda A**, aplicada neste PR | o CR-2.2 a faz em código, no PR-2 |
| V2 | pacote por sessões | `creditFromOrigin` também em reais, sem lote | CR-2.3 |
| V3 | devolução de pacote | estorno de crédito por chave de origem, com a conta de `reverseCreditFromSale` | CR-4.4 |
| V4 | e-mail | finalidades `CONTRACT_CYCLE_CHARGE`, `CONTRACT_PRICE_NOTICE` e `CONTRACT_CARD_LINK` (`TENANT`) | CR-1.4, CR-3.3 e o BRIEF 2 acrescentam |

**Emenda A — `BE-INCR-VENDA-PARCELADA-brief.md`, §2.1, passo 3 (i).** Aplicada neste PR. Substitui
o texto do PRE-ADR §8.2, com o item `Plan`:

> **Emenda de 22/12/2026 (PRE-ADR-RECEITA-RECORRENTE, F-RR-1 a).** A ponte `SaleInstallmentBridge` confere que a venda
> tem lançamento de origem no razão antes de criar os títulos. Esse lançamento é `sale.finalized` ou, na venda criada
> por ciclo de contrato (cabeçalho com `contractCycleRef`, itens do tipo `Plan`), `contract.cycle.billed`, com
> `sourceId` igual ao `contractCycleRef`. A venda de ciclo nunca tem `sale.finalized` nem `sale.package.sold`:
> `maybeSyncSaleFinalized`, `maybeSyncSalePackageSold` e `reconcileSaleSales` saem sem lançar. A abertura do título não
> muda: D `1.1.2.03` / C `1.1.2.01`, chave `(userId, unitId, 'SALE', saleId, 1)`. `reconcileInstallmentSales` aceita
> as duas âncoras. Teste que falharia antes: venda de ciclo finalizada, sem `sale.finalized`, tem um título aberto e
> `Σ títulos em aberto = saldo de 1.1.2.03`.

**Emenda B** (F-PP-10) está aplicada neste PR, no `ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md`, §8.1.

## 14. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/migrations/**`, `server/src/features/contracts/models/**`, `server/src/features/contracts/dtos/**`, `server/src/features/dynamicTables/domain/presets/modules/finance/SubscriptionPlan*.ts`, `…/finance/SalesModule.ts`, `…/finance/SalesItems*.ts`, `server/src/features/dynamicTables/rules/plugins/sales/saleItems.ts`, `server/src/features/dynamicTables/rules/plugins/SubscriptionPlanPlugin.ts`, `server/src/lib/saleLine.ts`, `server/src/features/accounting/services/bridges/saleItems.ts` |
| PR-1 | `server/src/features/contracts/{repositories,policies,services}/**`, `server/src/controllers/contractsController.ts`, `server/src/routes/contracts.ts`, `server/src/routes/docs/**`, `server/src/middleware/tenantMemberGate.ts` |
| PR-2 | `server/src/features/contracts/services/**`, `server/src/features/accounting/domain/mappers/ContractCycleBilledMapper.ts`, `server/src/features/accounting/services/bridges/{ContractCycleBridge,SaleSalesAccountingBridge,SalePackageSoldBridge,SaleInstallmentBridge}.ts`, `server/src/features/accounting/services/TieOutDiagnosticService.ts`, `server/src/features/packages/services/PackageBalanceService.ts`, `server/src/jobs/ContractCycleScheduler.ts` |
| PR-3 | `server/src/features/accounting/services/{CollectionChargeService,ReceivableService}.ts`, `server/src/features/accounting/models/CollectionCharge.model.ts`, `server/src/features/email/**` (finalidade e modelos), `server/src/features/contracts/services/**` |
| PR-4 | `server/src/features/contracts/services/**`, `server/src/features/packages/services/**`, `server/src/controllers/packageBalanceController.ts`, `server/src/features/accounting/services/bridges/SaleReversalBridge.ts` |
| PR-5 | `server/src/features/accounting/services/FiscalDocumentEmissionService.ts`, `server/src/features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge.ts`, `server/src/features/accounting/models/nfeMontagem.ts` |
| PR-6 a 8 | `my-app/features/contracts/**` (pasta nova), `my-app/lib/services/contracts.service.ts`, `my-app/public/locales/**/contracts.json`, `my-app/features/dashboard/category-views/finance/components/sales/**` (só o PR-8) |

**Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
`server/src/features/dynamicTables/domain/presets/modules/registry.ts`,
`server/src/features/dynamicTables/rules/RuleRegistry.ts`, `server/src/features/accounting/ports/AccountingSyncPort.ts`,
`server/src/jobs/accountingSyncReconcile.job.ts`, `server/src/lib/errors.ts`.

## 15. Frase de `executa`

> "executa o BE-INCR-CONTRATOS-RECORRENTES, com a chave desligada até o cartão ficar pronto. Leituras adotadas por delegação em 22/12, que eu posso mudar aqui: (1) 'completamente
> custom' é o salão combinar as cinco peças, sem criar tipo de peça; (2) trocar de plano vale no ciclo seguinte e não
> conta como reajuste; (3) aviso de reajuste com 30 dias, e baixar o preço não tem prazo."

## 16. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: o dono pediu plano livre, cada mês como venda normal, cobrança sozinha e
   uma regra só com o pacote. O §2 entrega os quatro sem tocar no motor e o §4 fecha em zero.
2. **Grau de cada afirmação:** coluna "Grau" do §1 e do §2.9; o que vem de BRIEF vizinho está marcado **I**.
3. **Caso adversarial tentado:** a venda do ciclo com item de serviço, "para reusar a nota". O plugin pediria
   agendamento concluído (N4) e a ponte lançaria `sale.finalized` pelo total, dobrando a receita das visitas. Virou o
   item `Plan`. Segundo caso: cliente paga o Pix e o operador emite outro no mesmo título; o código de hoje deixa (N8).
4. **Checagem que teria falhado:** a busca pelo literal `'Package'` (N2). Sem ela, o tipo novo entraria em dois
   arquivos e dez leitores o tratariam como produto.
5. **Verdade e risco nas duas primeiras linhas:** sim, no topo.

## Fontes

- Código: os arquivos e linhas do §1, lidos em `bc6b61ca0`.
- BRIEFs vizinhos: `origin/main` `65e995417` (venda parcelada); `origin/dev/brief-estorno-pagamento`,
  `-conc-adquirente`, `-email-conectores`, `-regua-mora` e `-pagamento-misto`, lidos por `git show` em 22/12/2026.
- Dono: 8º e 9º questionários, 22/12/2026 ([`D-2026-12-22-RECEITA-RECORRENTE-FORKS`](../plano/decisoes/D-2026-12-22-RECEITA-RECORRENTE-FORKS.md)).
- Lei e ERPs: §10 e §9.1.
