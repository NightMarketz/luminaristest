# PRE-ADR-RECEITA-RECORRENTE — Contratos recorrentes e gorjeta

- **Data:** 2026-12-22
- **Status:** **Proposed.** O dono respondeu seis forks em 22/12/2026 (8º questionário, §6). Seguem `PENDENTE`:
  `F-RR-1` e `F-RR-5` (em pergunta) e os dois novos, `F-RR-9` e `F-RR-10`. Nenhum fork se ratifica aqui.
  **Não é `executa`:** nenhum código, nó ou BRIEF está autorizado por este documento.
- **Nós propostos (ainda sem nota):** `CONTRATOS-RECORRENTES` e `GORJETA-TAXA-SERVICO`. A nota de cada um só nasce
  depois da resposta do dono (`docs/plano/README.md`, §Fold).
- **Autorização:** dono, chat, 22/12/2026, questionário: *"Plano agora, código depois (Recomendado)"*. A nota
  `docs/plano/decisoes/D-2026-12-22-LIDER-DE-MERCADO.md:38` autoriza "PRE-ADR novo" para o tema "Receita recorrente",
  com estes dois nós, e a linha 47 registra a **Q6 (a)**: a fronteira de `CONTRATOS-RECORRENTES` se decide no PRE-ADR,
  pelo `module-boundary-selector`. Cobre este documento e nada além dele.
- **Autor:** `sessao-planejamento` (agente). Os forks são do dono.
- **Base:** `origin/main` = `171e37f51`.
- **Dossiê legal:** [`pesquisas-legais/receita-recorrente-gorjeta/relatorio.md`](../../pesquisas-legais/receita-recorrente-gorjeta/relatorio.md)
  (22/12/2026). As referências `[Dnn]` deste documento são as do dossiê.
- **Depende de documento em PR:** o BRIEF da venda parcelada (#1743, `dev/brief-venda-parcelada`, lido em `54785bcda`).
  Tudo que cito dele está **em PR, sujeito a mudança**.

## TLDR

**Em duas linhas.** O Luminaris não tem contrato recorrente, cartão recorrente nem gorjeta: nenhuma linha de código
trata deles (§1). A proposta é o ciclo do contrato **gerar uma venda**, e a venda virar título pelo caminho da venda
parcelada. **Riscos principais:** esse caminho ainda está em PR (#1743), e o plano montado pelo salão depende do pacote
por sessões, que ainda não foi planejado.

**O que o dono decidiu em 22/12 (§6).**

- **Plano "completamente custom"** (`F-RR-3`). *Leitura da sessão, a confirmar:* o salão monta o plano com peças, sem
  tipos fechados (§3.1).
- **Cartão recorrente já na primeira entrega** (`F-RR-6`), com venda, título e cobrança sozinhos e a nota esperando uma
  pessoa (`F-RR-2`).
- **Gorjeta só a que o cliente dá**, repassada inteira, fora da cota-parte (`F-RR-7`, `F-RR-8`).

**Contratos.** O plano e as suas peças ficam em DynamicTable: é o salão que desenha. O contrato, o ciclo, o saldo de
cada peça e o rateio do preço ficam em Prisma: é dinheiro e regra igual para todos. Cinco peças: visitas contadas,
serviço ilimitado, crédito em reais, desconto e mensalidade sem contagem. A receita de cada peça tem regra fixa (§3.2).

**Cartão.** Só há um caminho na documentação do Mercado Pago: a **assinatura do provedor** (`/preapproval`). O cartão
guardado exige o código de segurança digitado pelo cliente a cada cobrança, então não serve para cobrar sozinho (§3.9).
No cartão, **quem manda no calendário é o provedor**; o contrato espelha.

**Gorjeta.** Digitada no pagamento, fora do total da venda, em conta de passivo (`2.1.1.03 Gorjetas a Repassar`,
código provisório). Empregado recebe pela folha; parceiro, por título a pagar.

**O que a lei mudou no caminho (verificado, §4).**

1. No Simples, a gorjeta repassada inteira **sai da receita bruta em 01/01/2027** (Resolução CGSN 190/2026).
2. A CLT **não tem mais** percentual de retenção de gorjeta.
3. No IBS e na CBS, o contrato de execução continuada é tributado **no vencimento ou no pagamento, o que vier
   primeiro** (LC 214, art. 10, § 3º, redação da LC 227/2026).
4. A exclusão da gorjeta da base do IBS e da CBS vale **só para bar e restaurante** (LC 214, art. 274).

---

## 0. Divergências registradas (passo 1 da `sessao-planejamento`)

1. **Não há nota de nó.** Os dois nós só existem em `docs/plano/PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md:235, 319`
   e em `docs/plano/FILA-ORDEM.md:117`. Não criei nota nem BRIEF: a regra do vault manda esperar a ratificação.
2. **"Taxa de serviço" está no nome do nó, mas não tem cliente hoje.** Taxa cobrada pela casa é prática de bar e
   restaurante, e os kits são só salão e clínica de estética (M14). O dono respondeu `F-RR-7` (a): só a gorjeta espontânea. A taxa da casa fica na caixa (`L-20261222-153217-9ba6`).
3. **A proposta de outubro citava a LC 214, art. 10, § 4º.** O texto de hoje tem o § 3º reescrito pela LC 227/2026,
   que trata direto de execução continuada (§4).

## 1. O que existe hoje (grau: **V** = li o arquivo · **I** = inferido · **A** = assumido)

Caminhos relativos a `server/src/`, salvo indicação.

| # | Fato | Grau | Onde |
|---|---|---|---|
| M1 | **Não existe contrato, assinatura nem ciclo de cobrança de cliente.** Busquei `recorren`, `recurring`, `subscription`, `mensalidade`, `billingCycle`, `renewal` e `renova` em `server/src` e no schema. Só voltam indicadores de análise. | V | `features/analytics/domain/kpis/revenue/RevenueKpiProcessor.ts:459` ("Receita Recorrente (%)" é a fatia de clientes fiéis, não contrato) |
| M2 | A página `subscription` do front é o plano do **próprio Luminaris**, sem cobrança no backend. Não é contrato do cliente do salão. | V | `my-app/pages/users/subscription.tsx:104, 127-133` |
| M3 | **Não existe gorjeta nem taxa de serviço.** Busquei `gorjeta`, `tip`, `tipAmount`, `serviceCharge`, `serviceFee` e "taxa de serviço" em `server/src`, no schema, em `my-app/features`, `my-app/pages` e nas traduções. Só volta uma fixture de teste com a lista de serviços do ISS. | V | `features/legalParameters/__tests__/__fixtures__/tabelas-antigas-pr2.json:1707` |
| M4 | O precedente de catálogo é o pacote pré-pago: preço, validade e ativo em DynamicTable, **sem** invariante financeira na linha. O saldo e o passivo ficam em Prisma. | V | `features/dynamicTables/domain/presets/modules/finance/PackageCatalogModule.ts:15-45`; `server/prisma/schema.prisma:1195` |
| M5 | Vender pacote não é receita: `D 1.1.2.01 / C 2.1.1.01`. Usar o saldo debita `2.1.1.01`. A sobra vencida vai para `3.4`. | V | `features/accounting/domain/mappers/SalePackageSoldMapper.ts:9-11`; `.../SaleSettledMapper.ts:38-44`; `features/accounting/fixtures/ChartOfAccountsFixture.ts:57-58, 98` |
| M6 | A venda é linha de DynamicTable, com valor em reais (float). A conversão para centavos acontece no mapper. | V | `features/accounting/domain/mappers/SaleFinalizedMapper.ts:27-39` |
| M7 | As pontes contábeis da venda são chamadas **só pelo controller** do motor, depois do commit. | V | `controllers/dynamicTablesController.ts:131-133, 165-166` |
| M8 | Um serviço pode criar e alterar linha do motor com `isSystem`. Precedente: registrar pagamento e cancelar venda. | V | `features/dynamicTables/services/DynamicTableService.ts:577`; `features/sales/services/RegisterPaymentService.ts:125-129` |
| M9 | A nota fiscal é emitida **por venda** (`saleId`), a pedido da tela, uma venda por vez. Não há emissão em lote nem automática. | V | `features/accounting/services/FiscalDocumentEmissionService.ts:323`; `controllers/fiscalDocumentController.ts:63` (único chamador) |
| M10 | A base fiscal de receita é uma linha por **item de venda**, gravada depois do `sale.finalized`. | V | `server/prisma/schema.prisma:3536-3538` |
| M11 | A cobrança no Mercado Pago só emite **boleto e Pix**, e só para um `Receivable`. Não há cartão recorrente. | V | `features/accounting/models/CollectionCharge.model.ts:12`; `server/prisma/schema.prisma:3303` |
| M12 | A antecipação de IBS e CBS do pacote pré-pago (LC 214, art. 10, § 4º) já entra na apuração. | V | `features/accounting/services/IbsCbsAssessmentService.ts:411-417` |
| M13 | O contrato salão-parceiro existe em Prisma, com a cota do salão em pontos-base e a homologação. Não fala de gorjeta. | V | `server/prisma/schema.prisma:3510-3534` |
| M14 | Os kits de setor são dois: salão de beleza e clínica de estética. Não há bar nem restaurante. | V | `features/sectorKits/domain/kits/` (`beautySalon`, `aestheticClinic`) |
| M15 | A comissão é linha de DynamicTable criada pelo plugin na finalização. Comissão já paga não é cancelada sozinha. | V | `features/dynamicTables/rules/plugins/sales/commissions.ts:21-64, 87-93` |
| M16 | A folha tem a rubrica `COMISSAO` (natureza 1207), informada em valor, e aceita lançamento de origem `MODULO`. **Não tem rubrica de gorjeta.** | V | `features/dp/models/rubricas/catalogo.ts:134-137`; `features/dp/models/lancamento.ts:18-24, 29` |
| M17 | O pagamento da venda aceita um meio entre cinco, e a rota é `POST /api/sales/pay`. | V | `features/sales/dtos/RegisterPaymentDto.ts:21`; `routes/sales.ts:11` |
| M18 | Funcionário só alcança `auth/me`, `auth/logout`, `users/me` e `tenant/me`. As rotas de venda e de título são só do dono. | V (o gate) · I (as rotas de venda, pelo BRIEF #1743, R22) | `middleware/tenantMemberGate.ts:40-60` |
| M19 | O job com data segue um molde: trava local, sem timer em teste, falha com alerta e nova tentativa no ciclo seguinte. | V | `jobs/ProposalExpiryScheduler.ts:1-5` |
| M20 | `2.1.1.03` não aparece em `server/src`, em `docs/` nem nos quatro PRs de BRIEF abertos. `2.1.1.02` é o crédito do cliente (PRE-ADR-VENDA-RECEBIVEL). `2.1.9` está reservada para tributos retidos. | V | `git grep "2\.1\.1\.0[3-9]"` vazio; `docs/accounting/BE-INCR-RETENCOES-FONTE-brief.md:567` |

**Fatos lidos para a segunda rodada (22/12, tarde).**

| # | Fato | Grau | Onde |
|---|---|---|---|
| M21 | A ponte do pacote só trata venda **toda de pacote**, com **um** pacote. Venda que mistura receita e passivo não tem caminho. | V | `features/accounting/services/bridges/SalePackageSoldBridge.ts:4, 13-15` |
| M22 | O mapper da receita recusa venda de valor zero ou negativo. | V | `features/accounting/domain/mappers/SaleFinalizedMapper.ts:45-49` |
| M23 | A emissão da nota já aceita duas âncoras no razão: `sale.finalized` e `sale.package.sold`. O vencimento do pacote tem âncora própria. | V | `features/accounting/services/FiscalDocumentEmissionService.ts:816-825, 1349` |
| M24 | **Nenhum aviso do provedor baixa título** (resposta 20 do dono, 10/09): pago no provedor fica "aguardando confirmação", e a baixa é humana, pela conciliação. | V | `docs/adr/ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md:174-179` (PP-D5) |
| M25 | A cobrança é disparada **à mão, por título** (F-PP-10 a). O aviso do provedor é conferido pela assinatura, o recurso é consultado de novo e a troca de estado é condicional: repetir o aviso não faz nada. | V | `docs/adr/ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md:157-172, 416`; `features/accounting/services/CollectionChargeService.ts:492` |
| M26 | A credencial do Mercado Pago é do próprio salão (BYOK), cifrada. A porta de cobrança só tem boleto e Pix. | V | `docs/adr/ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md:407`; `features/accounting/ports/CollectionProviderPort.ts:11-21, 97-109` |

**Do BRIEF da venda parcelada (#1743, em PR, sujeito a mudança).** O título de origem venda nasce numa ponte nova
(`SaleInstallmentBridge`), depois do commit. A chave é `(userId, unitId, originType='SALE', originRef=saleId,
installmentNumber)`. A receita é lançada uma vez, pelo `sale.finalized`. Cada título abre com `D 1.1.2.03 / C 1.1.2.01`.
A venda a prazo **recusa item de pacote** (`INSTALLMENT_SALE_PACKAGE_UNSUPPORTED`) e exige cliente cadastrado.

## 2. Registro de Fronteira (`module-boundary-selector`, Q6 a) e o STOP do `CLAUDE.md` raiz

O STOP diz: tabela que o usuário configura em runtime é DynamicTable; núcleo que a lei desenha igual para todos, com
atomicidade ou imutabilidade, é Prisma. "Completamente custom" cai dos dois lados, e a linha de corte é esta:

| O salão desenha (DynamicTable) | Igual para todos (Prisma e código) |
|---|---|
| nome, preço e ciclo do plano | o contrato do cliente e cada ciclo faturado |
| quantas peças o plano tem e quais | os **tipos** de peça: lista fechada de cinco, porque cada tipo tem um tratamento contábil escrito em código |
| os parâmetros de cada peça: serviço ou grupo, quantidade, valor do crédito, percentual do desconto, valor de referência | o saldo de cada peça por cliente (visitas e crédito) e os seus movimentos |
| por quantos ciclos a visita não usada acumula (0 = não acumula) | o rateio do preço entre as peças, gravado em centavos no ciclo |
| a base da comissão da visita do plano | quando a receita é reconhecida, o imposto, a nota, o vencimento do saldo e o reajuste |
| campos próprios que o salão quiser pôr no plano | a idempotência de tudo acima |

**O salão não cria tipo de peça.** Tipo novo é código, com mapper e teste. "Custom" é a combinação e os parâmetros.

| Entidade | Camada | O que decidiu | Grau |
|---|---|---|---|
| Plano (`subscriptionPlans`) e peças (`subscriptionPlanBenefits`, filha por `relation`, como `saleItems`) | **DynamicTable**, canônico | É lista de preços e combinação que o usuário desenha, como `Packages` (M4). Nenhum número dela é fonte única de verdade: o contrato copia o que vale. SEL-002 (b): a ponte do ciclo a lê. | V |
| Contrato do cliente | **Prisma** | Pergunta 3: "um contrato vivo por cliente e plano" é invariante. Tripwire: preço travado em centavos. | I |
| Retrato do plano no contrato (`planSnapshot`) | **Prisma** | Pergunta 1: editar o plano não pode mudar contrato em curso. O dinheiro do motor é float. | I |
| Ciclo e rateio do ciclo | **Prisma** | Pergunta 3: "um ciclo por contrato e período". Pergunta 2: o rateio é a fonte do valor de cada peça. | I |
| Saldo de visitas e de crédito | **Prisma** | É o pacote pré-pago (M4) e o pacote por sessões. Nunca linha do motor. | V (crédito) · I (sessões) |
| Vínculo com a assinatura do provedor | **Prisma** | Pergunta 3: uma assinatura viva por contrato. | I |
| Gorjeta recebida (`SaleTip`) | **Prisma** | Pergunta 2: fonte única do que a casa deve ao profissional. | I |

**Os três "PARE" do STOP, conferidos.** (1) Nenhum serviço Prisma entra em `DynamicTableService`, `RuleContext` ou
`RulePlugin`: o serviço do ciclo e o do pagamento chamam o motor por fora, como o `RegisterPaymentService` (M8). (2) O
motor de plugins não integra módulo: quem lê o plano e fatura é serviço de integração. (3) Nenhuma entidade contábil é
linha do motor: saldo, rateio e ciclo são Prisma. O plugin do plano só valida a própria linha (peça sem serviço,
quantidade zero).

**Alfândega.**

| Fato | Evento | Ponte | Idempotência | Quem refaz |
|---|---|---|---|---|
| Ciclo faturado | `contract.cycle.billed` (novo; substitui `sale.finalized` na venda do ciclo) | ponte nova, chamada pelo serviço do ciclo | `@@unique` do ciclo e `(sourceType, sourceId)` do razão | passe novo no reprocessamento |
| Peça consumida | os do pacote (consumo e vencimento) | as do pacote | as do saldo | os do pacote |
| Cobrança no cartão | nenhum lançamento (M24) | serviço de cobrança | troca condicional de estado (M25) | job de consulta |
| Gorjeta recebida | `sale.tip` (novo) | ponte nova, pós-commit do pagamento | `@@unique([userId, unitId, saleId, professionalRef])` e a chave do razão | passe novo no reprocessamento |

**Contratos implícitos de nome (SEL-003).** O serviço lê do plano `name`, `price`, `billingInterval`, `billingMoment`,
`active`, e de cada peça `kind`, `serviceIds`, `quantity`, `creditAmount`, `discountPercent`, `referenceValue`,
`rolloverCycles` e `commissionBase`. Campo renomeado ou apagado faz a contratação recusar e o ciclo parar com
pendência. Nunca fatura valor errado: o ciclo usa o retrato gravado no contrato.

## 3. Desenho — `CONTRATOS-RECORRENTES`

### 3.1 O plano é montado pelo salão (`F-RR-3`: "Completamente custom")

*Leitura da sessão, a confirmar.* A fala do dono foi "Completamente custom", escrita no campo livre. Leio assim: o
sistema não vende "tipos de plano"; dá as peças, e o salão combina quantas quiser num plano.

**Plano = preço + ciclo + lista de peças.**

| Peça (`kind`) | Exemplo | Parâmetros que o salão escolhe |
|---|---|---|
| `VISITS` — visitas contadas | 4 cortes por mês; ou 4 visitas de "corte ou barba" | serviço ou grupo de serviços, quantidade, ciclos de acúmulo |
| `UNLIMITED` — serviço ilimitado | escova à vontade | serviço ou grupo, valor de referência |
| `CREDIT` — crédito em reais | R$ 30 em produtos por mês | valor, onde vale |
| `DISCOUNT` — desconto | 10% nos outros serviços | percentual, onde vale |
| `FEE` — mensalidade sem contagem | prioridade na agenda | valor de referência |

Um plano pode ter só uma peça (mensalidade simples) ou várias. O ciclo é semanal, quinzenal ou mensal (§7).

### 3.2 Regras fixas: receita, rateio e sobra

Estas regras não são configuráveis. O grau é **assumido** até o contador responder a P-RR-9.

**Quando a receita é reconhecida, por peça.**

| Peça | No faturamento do ciclo | No uso | No fim do ciclo |
|---|---|---|---|
| `FEE` | **receita** (`3.1`), pelo valor rateado | nada | nada |
| `UNLIMITED` | **receita** (`3.1`), pelo valor rateado: não há unidade para medir | registra o atendimento, sem lançamento | nada |
| `VISITS` | passivo (`2.1.1.01`), pelo valor rateado | **receita** de uma visita (valor rateado ÷ quantidade) | a visita não usada vira **receita de não uso** (`3.4`), salvo acúmulo |
| `CREDIT` | passivo (`2.1.1.01`), pelo **valor de face** | **receita** do que foi usado, como o pacote hoje (M5) | a sobra vira receita de não uso (`3.4`) |
| `DISCOUNT` | nada: não recebe parte do preço | a venda sai com o preço menor | nada |

**Como o preço se reparte em plano misto.** Ordem fixa:

1. `CREDIT` leva o seu valor de face. O saldo em reais tem de valer um real por real (M4).
2. `DISCOUNT` leva zero.
3. O resto do preço se divide entre `VISITS`, `UNLIMITED` e `FEE`, na proporção do **valor de referência** de cada uma.
   Em `VISITS`, a referência é quantidade × preço de tabela do serviço (o mais barato do grupo). Em `UNLIMITED` e
   `FEE`, é o valor que o salão digita. Divisão em centavos, com o resíduo na última peça (regra do F-VR-2).
4. O resultado é gravado no ciclo, em centavos. Nunca é recalculado.

A contratação recusa plano com preço menor que o crédito, ou com `UNLIMITED` ou `FEE` sem valor de referência quando
há mais de uma peça.

**Visita não usada.** Por padrão, vence no fim do ciclo e vira receita de não uso. O salão pode pôr no plano "acumula
por N ciclos": a visita ganha validade até o fim do N-ésimo ciclo seguinte e só então vence. Não há devolução
automática. O pedido de devolução de saldo vencido segue o que o dono decidiu para o pacote: o operador decide
(7º questionário, 22/12).

**Comissão na visita do plano.** A visita é uma venda de consumo, com o item do serviço e o profissional, paga com o
saldo do plano. A comissão nasce nela, pelo caminho de hoje (M15). O salão escolhe no plano a **base**:

| `commissionBase` | Base da comissão | Quando serve |
|---|---|---|
| `RATEADO` (padrão em `VISITS`) | o valor da visita no rateio (preço da peça ÷ quantidade) | segue a regra do dono para a sessão do pacote: preço dividido pelo número de sessões |
| `TABELA` | o preço de tabela do serviço | o salão não quer que o plano reduza a comissão |
| `FIXO` | um valor por visita, digitado | obrigatório ou `TABELA` em `UNLIMITED`, que não tem valor por visita |

A visita de `UNLIMITED` é uma venda de valor zero. Hoje o mapper recusa valor zero (M22): o BRIEF precisa de um
registro de atendimento sem lançamento, que ainda gere a comissão.

### 3.3 O que o pacote por sessões precisa entregar antes

A peça `VISITS` é o pacote por sessões (`L-20261222-145541-6cf6`, autorizado para planejamento na onda 2). O contrato
não reimplementa nada dele. Antes, ele precisa entregar:

1. **Saldo em sessões**, em Prisma, por cliente e por serviço **ou grupo de serviços**, com validade.
2. **Valor da sessão gravado em centavos** no crédito de origem (preço ÷ quantidade, resíduo na última).
3. **Consumo por venda**: meio de pagamento "sessão", com `D 2.1.1.01 / C 1.1.2.01` pelo valor da sessão.
4. **Vencimento** com receita de não uso, e validade que outro módulo possa estender (o acúmulo).
5. **Crédito de origem com chave própria de quem chama**: hoje o crédito nasce só de venda toda de pacote (M21). O
   ciclo precisa creditar com a chave `(ciclo, peça)`.
6. **Imposto e nota** da sessão no mesmo regime do pacote (M12, M23).
7. **Devolução** pelas regras já respondidas do pacote (valor usado = o que foi baixado do saldo).

Sem os itens 1 a 5, o contrato sai sem a peça `VISITS`. **Ordem recomendada:** pacote por sessões primeiro, e o
contrato já com as cinco peças.

### 3.4 Dado

```prisma
// Esboço. Nomes finais no BRIEF.
model CustomerContract {
  id, userId, unitId
  customerRef      String   // id da linha do cliente no motor; guarda contra órfão (ADR-PERSISTENCE-BOUNDARY §4)
  planRef          String   // id da linha do plano no motor
  planSnapshot     Json     // retrato do plano e das peças na contratação, com dinheiro em centavos
  status           String   // ACTIVE | UNPAID | CANCELLED | COMPLETED
  priceCents       BigInt   // preço travado; só muda pelo reajuste (F-RR-5)
  priceSince       String   // YYYY-MM-DD do preço atual
  collection       String   // MANUAL (boleto ou Pix por ciclo) | CARD (assinatura do provedor)
  startDate, endDate?, nextCycleStart String
  cancelledAt?, cancelReason?
  createdById, updatedById, createdAt, updatedAt, deletedAt
}
model ContractCycle {
  id, userId, unitId, contractId
  periodStart, periodEnd, dueDate String
  amountCents      BigInt
  allocation       Json     // rateio por peça, em centavos; soma = amountCents
  status           String   // PENDING | BILLING | BILLED | SKIPPED | VOIDED
  claimedAt        DateTime?
  saleRef          String?
  @@unique([userId, unitId, contractId, periodStart])
}
model ContractCardSubscription {   // §3.9
  id, userId, unitId, contractId, paymentAccountId
  providerRef      String   // id do /preapproval
  providerStatus   String   // pending | authorized | paused | cancelled (cru)
  amountCents      BigInt   // valor que o provedor tem gravado
  replacedById     String?  // troca de cartão por assinatura nova
  @@unique([userId, unitId, contractId, providerRef])
}
```

### 3.5 Estados

- **Contrato:** `ACTIVE → UNPAID → ACTIVE` · `ACTIVE | UNPAID → CANCELLED` · `ACTIVE → COMPLETED`. Tabela
  `<X>_TRANSITIONS` no padrão do `PRE-ADR-LIFECYCLE-TRANSITIONS`.
- **Ciclo:** `PENDING → BILLING → BILLED` · `PENDING → SKIPPED` (contrato cancelado antes) · `BILLED → VOIDED` (a venda
  do ciclo foi cancelada).

### 3.6 Como o ciclo fatura, e o que acontece se cair no meio

O passo que pode recusar vem primeiro. A intenção é gravada antes dos efeitos.

1. **Confere** contrato `ACTIVE`, cliente existente, retrato do plano válido e ciclo anterior sem atraso (§3.8).
   Calcula o rateio. Recusa aqui não deixa efeito.
2. **Grava a intenção:** cria o ciclo `PENDING`, com o rateio. A chave única impede o segundo ciclo do período.
3. **Toma o ciclo:** `PENDING → BILLING` por troca condicional, com `claimedAt`. Só quem ganhou a troca segue.
4. **Cria a venda** no motor (`isSystem`), com o cliente, uma linha por peça, `contractCycleRef` e a condição a prazo de
   uma parcela, com vencimento em `dueDate`.
5. **Finaliza a venda** e chama a ponte do ciclo: lançamento `contract.cycle.billed`, crédito dos saldos de `VISITS` e
   `CREDIT` (chave `(ciclo, peça)`) e título pelo caminho do #1743.
6. **Cobrança** (`F-RR-2` (b)): contrato `MANUAL` emite boleto ou Pix do título; contrato `CARD` não emite nada, porque
   o provedor cobra (§3.9). A nota espera uma pessoa.
7. **Fecha o ciclo:** `BILLING → BILLED`, com `saleRef`, e avança `nextCycleStart`.

| Se caiu depois de… | Estado | Quem retoma | O que refaz |
|---|---|---|---|
| passo 2 | ciclo `PENDING` | o job, na rodada seguinte | segue do passo 3 |
| passo 3 | ciclo `BILLING`, sem venda | passe de reprocessamento, quando `claimedAt` passa de 15 minutos | procura venda com `contractCycleRef`; não achou, cria |
| passo 4 | venda em rascunho | o mesmo passe | acha a venda e finaliza |
| passo 5, no meio | lançamento feito, saldo ou título faltando | o mesmo passe | credita o saldo que falta (a chave impede o segundo) e cria o título |
| passo 6 | título sem cobrança | o mesmo passe | emite a cobrança, com a chave `título:tentativa` que o F5 já usa (M25) |
| período contábil fechado | venda finalizada sem lançamento | bandeja de pendências das pontes, com alerta | lança quando o período abrir |

**Limite contado antes:** o job fatura no máximo o ciclo corrente e **um** atrasado por contrato e por rodada. É a
regra do ERPNext (`subscription.py:664-672`, §5.5).

**O que isto pede ao #1743 (em PR):** a ponte do título hoje só segue se achar `sale.finalized` no razão. Para a venda
do ciclo, a âncora é `contract.cycle.billed`. A nota já convive com duas âncoras (M23).

### 3.7 Lançamentos com número

**Plano de uma peça** (`FEE`, R$ 120,00 por mês), ciclo de 01/03/2027:

| Passo | Lançamento | `1.1.2.01` | `1.1.2.03` |
|---|---|---|---|
| Ciclo faturado (`contract.cycle.billed`) | D `1.1.2.01` 120,00 / C `3.1` 120,00 | 120,00 | 0 |
| Abre o título (`ar.receivable`, #1743) | D `1.1.2.03` 120,00 / C `1.1.2.01` 120,00 | 0 | 120,00 |
| Recebe por **Pix ou boleto** (`ar.receipt`) | D `1.1.1.01` 120,00 / C `1.1.2.03` 120,00 | 0 | 0 |
| Recebe em **dinheiro**, no balcão | D `1.1.1.02` 120,00 / C `1.1.2.03` 120,00 | 0 | 0 |
| Recebe no **cartão** (balcão ou recorrente) | D `1.1.2.02` 120,00 / C `1.1.2.03` 120,00 | 0 | 0 |

**Plano misto**, R$ 150,00 por mês: 4 cortes (tabela R$ 50,00), R$ 30,00 de crédito, prioridade na agenda (referência
R$ 20,00) e 10% de desconto nos outros serviços.

Rateio: crédito 30,00 (face). Resto 120,00 entre cortes (referência 200,00) e prioridade (20,00): cortes **109,09**
(27,27 + 27,27 + 27,27 + 27,28) e prioridade **10,91**. Desconto 0. Soma 150,00.

| Passo | Lançamento | Passivo `2.1.1.01` |
|---|---|---|
| Ciclo faturado | D `1.1.2.01` 150,00 / C `3.1` 10,91 / C `2.1.1.01` 139,09 | 139,09 |
| Título e recebimento | como acima, por 150,00 | 139,09 |
| Cada corte usado (3 no mês) | D `1.1.2.01` 27,27 / C `3.1` 27,27, e D `2.1.1.01` 27,27 / C `1.1.2.01` 27,27 | 57,28 |
| Usa R$ 20,00 do crédito em produto | D `1.1.2.01` 20,00 / C `3.3` 20,00, e D `2.1.1.01` 20,00 / C `1.1.2.01` 20,00 | 37,28 |
| Fim do ciclo: 1 corte e R$ 10,00 sem uso | D `2.1.1.01` 37,28 / C `3.4` 37,28 | 0 |

Nenhuma conta nova. A conta do passivo das sessões é a do pacote, a confirmar no BRIEF do pacote por sessões.

### 3.8 Regras de produto adotadas do ERPNext (§5.5)

- **Atraso:** passados os dias de carência depois do vencimento, o contrato vira `UNPAID`. Enquanto houver ciclo vencido
  em aberto, **não nasce ciclo novo**. O contrato não é cancelado sozinho. Pago o atraso, volta a `ACTIVE`.
- **Fim do prazo:** sem data de fim, prazo indeterminado. Com data de fim, vira `COMPLETED` depois do último ciclo.
  Renovar é prorrogar a data.
- **Cancelar no meio do ciclo pago (`F-RR-4` (a), respondido pelo ERPNext):** vale até o fim do ciclo. Cancelamento e
  troca de plano entram no ciclo seguinte. Sem devolução automática e sem multa. O saldo das peças segue até vencer.

### 3.9 Cartão recorrente (`F-RR-6` (b): já na primeira entrega)

**O que a documentação pública do Mercado Pago diz** (lida em 22/12/2026; endereços nas Fontes).

| # | Fato | Página |
|---|---|---|
| P1 | A assinatura sem plano nasce por `POST /preapproval`. Com `status: authorized`, leva o `card_token_id`. Com `status: pending`, não leva cartão: devolve um `init_point`, o cliente escolhe o meio de pagamento **no checkout do Mercado Pago**, e só o pagador autoriza. | `authorized-payments`, `pending-payments` |
| P2 | **O Mercado Pago agenda e gera as cobranças.** `frequency_type` é `days` ou `months`. O dia de cobrança (`billing_day`) não muda depois de criada. | `authorized-payments`, referência, `subscription-management` |
| P3 | O valor muda por `PUT /preapproval/{id}`. Vale para as cobranças geradas **depois**. Cobrança já gerada mantém o valor antigo, inclusive nas novas tentativas. Não dá para mudar valor de assinatura pausada. | `subscription-management` |
| P4 | Recusa pode gerar novas tentativas **até o vencimento, sem calendário fixo**. A cobrança tem estado `scheduled`, `recycling`, `processed` ou `cancelled`, e `processed` não quer dizer aprovada. | `authorized-payments`, `reasons-for-rejection` |
| P5 | Vencida sem pagar, a assinatura pode ficar `paused`. Vencimentos seguidos podem levá-la a `cancelled`. Pausada por 90 dias, é cancelada e não reativa. Cancelada é definitivo. | `reasons-for-rejection`, `subscription-management` |
| P6 | Pausar ou cancelar **não** cancela a cobrança em andamento nem as suas novas tentativas. | `subscription-management` |
| P7 | Trocar o cartão é `PUT` com um `card_token_id` novo. O token nasce **no navegador**, pela biblioteca do Mercado Pago, vale 7 dias e uma vez, e exige o código de segurança. O servidor só recebe o token. | `subscription-management`, `cardtoken` |
| P8 | **Cartão guardado** (`/v1/customers/{id}/cards`): para cobrar, o comprador escolhe o cartão e **digita o código de segurança de novo**, porque o Mercado Pago não o guarda. A página não descreve cobrança sem o comprador presente. | `save-cards` |
| P9 | Avisos: tópicos `subscription_preapproval`, `subscription_authorized_payment` e `payment`. Sem resposta 200 ou 201 em 22 segundos, o aviso se repete a cada 15 minutos, sem máximo declarado. | `webhooks` |
| P10 | Reembolso por `POST /v1/payments/{id}/refunds`, até 180 dias da aprovação, com chave de idempotência. | `cancellations-and-refunds` |

**Decisão de desenho: assinatura do provedor.** A alternativa "cartão guardado e cobrança disparada por nós" não existe
na documentação: ela exige o código de segurança a cada cobrança (P8). Não é escolha; é o único caminho lido.

| Critério | Assinatura do provedor (adotada) | Cartão guardado, cobrança nossa |
|---|---|---|
| Quem manda no calendário | **o provedor** (P2). O contrato usa o mesmo dia-âncora e espelha | nós, mas não há como cobrar sem o cliente (P8) |
| Valor que muda no mês | não muda a cobrança já gerada (P3). Reajuste e troca de plano: `PUT` **antes** da virada; extra do mês é venda à parte | mudaria livremente, se existisse |
| Cancelamento | `PUT cancelled` é definitivo, e uma cobrança em andamento ainda pode entrar (P6) | só pararíamos de cobrar |

**Como encaixa no ciclo.**

- **Calendário.** No contrato `CARD`, o dia do ciclo é o dia de cobrança da assinatura. O job cria o ciclo (venda e
  título) na mesma data. Se o aviso da cobrança chegar antes do job, a mesma função cria o ciclo; a chave única impede
  dois.
- **Valor.** A cobrança do provedor tem de bater com o valor do ciclo. Diferença vira pendência; nada é ajustado
  sozinho. Mudar o preço do contrato `CARD` faz primeiro o `PUT` no provedor (o passo que pode recusar) e só depois
  grava o preço novo.
- **Cobrança.** Cada cobrança do provedor vira uma `CollectionCharge` do título do ciclo, de um tipo novo, criada pelo
  aviso ou pelo job de consulta, nunca por nós. Emenda ao F-PP-10: o disparo deixa de ser só manual, **para ciclo de
  contrato** (M25).
- **Baixa.** A cobrança aprovada **não baixa o título** (M24). Para não chamar de inadimplente quem pagou, o estado do
  contrato olha a cobrança: "pago no provedor, aguardando confirmação" não conta como atraso. A baixa automática é o
  `F-RR-10`.

| Situação | O que acontece |
|---|---|
| Cartão recusado | a cobrança fica `recycling`; o título segue aberto; o contrato segue `ACTIVE` na carência. O provedor tenta de novo sem calendário fixo (P4). Não contamos tentativa: lemos o estado |
| Recusa até o vencimento | o provedor pode pausar a assinatura (P5). Contrato vira `UNPAID` pela regra da §3.8, e a tela oferece boleto ou Pix do mesmo título |
| Cartão vencido ou trocado | o cliente informa o cartão de novo (`F-RR-9`). Com assinatura viva, `PUT` do cartão (P7); com assinatura cancelada, assinatura nova, ligada à antiga por `replacedById` |
| Assinatura cancelada pelo provedor | o contrato **não** é cancelado: vira `UNPAID` com o aviso "cartão desligado pelo provedor" |
| Cancelamento do contrato | primeiro `PUT cancelled` no provedor (pode recusar); depois o contrato. Cobrança que ainda entrar (P6) é do ciclo já faturado, devido pela `F-RR-4` (a) |
| Contestação ou estorno | a cobrança já recebe `CHARGED_BACK` e `REFUNDED` do provedor. O efeito no título e no razão é do `ESTORNO-PAGAMENTO` (PRE-ADR-VENDA-RECEBIVEL §6). O contrato só lê o título reaberto |
| Aviso repetido (P9) | assinatura do aviso conferida, recurso consultado de novo e troca condicional de estado (M25). Aviso de cobrança que já virou `CollectionCharge` não cria outra: chave única pelo id da cobrança do provedor |
| Aviso perdido | o job de consulta lista as cobranças da assinatura e aplica a mesma função |
| Número do cartão | **nunca passa pelo nosso servidor**. Ou o cliente digita na página do Mercado Pago, ou na biblioteca dele dentro da nossa tela; o servidor só vê um token de uso único (P7). Nada de cartão em log, auditoria ou banco |

**Não verifiquei:** tarifa do Mercado Pago por cobrança de assinatura; se o cliente precisa de conta Mercado Pago no
`init_point`; o efeito de uma contestação sobre a assinatura; se `notification_url` vale por assinatura; os "4 em 10
dias" de novas tentativas (a página de hoje fala em "sem calendário fixo"). Tudo isso se confere em conta de teste,
antes do BRIEF.

### 3.10 Permissão, multiunidade e dado que já existe

- **Permissão:** rotas novas só do dono. **Nada abre** em `tenantMemberGate.ts` (M18). O aviso do provedor entra pela
  rota pública que já existe, com a assinatura conferida antes de tudo (M25). Erro de regra é 400, 404 ou 409.
- **Multiunidade:** o contrato pertence a uma unidade e usa a conta de pagamento ativa dela. A venda do ciclo nasce
  nela.
- **Dado que já existe:** nenhum. Não há contrato a migrar (M1). Reverter é desligar o job, cancelar as assinaturas no
  provedor e os contratos; as vendas já faturadas ficam.

### 3.11 Nota e imposto do ciclo

- **IBS e CBS (2027):** o ciclo inteiro é tributado na data mais cedo entre vencimento e pagamento, pelo valor da
  parcela. Vale para todas as peças, e atende às duas leituras do art. 10 da LC 214 (A7 do dossiê). No uso da visita ou
  do crédito há só o acerto, como no pacote (M12).
- **Simples e ISS:** a receita entra no mês em que é reconhecida (§3.2): `FEE` e `UNLIMITED` no ciclo; `VISITS` e
  `CREDIT` no uso ou no vencimento, como o pacote hoje. *Inferido*; é a P-RR-6.
- **Nota:** sai da venda (M9), por uma pessoa (`F-RR-2` (b)). A venda do ciclo sem nota aparece na conferência "venda
  sem documento".

## 4. O que a lei diz (resumo; texto e fontes no dossiê)

| # | Ponto | Dispositivo | Grau |
|---|---|---|---|
| L1 | Gorjeta é remuneração do empregado, seja espontânea ou cobrada pela empresa para distribuir. | CLT, art. 457, caput e § 3º [D01]. [Acervo](https://github.com/ctresb/leis/blob/f3db126e93c366f938bd927bbf184a8fcf64b2ea/federal/decretos-lei/1943/del-5452-1943-05-01.md) | V |
| L2 | Rateio e retenção da Lei 13.419/2017 (§§ 5º a 11) **não estão no texto vigente**. | CLT, art. 457 [D01]; compilação do Planalto [D13] | V |
| L3 | Gorjeta entra na remuneração para a previdência. Rubricas do eSocial: 1208 e 1209. | Lei 8.212, arts. 22, I, e 28, I [D15]. [Acervo](https://github.com/ctresb/leis/blob/9b29f44078e25755cfaf358456dd815043075924/federal/leis-ordinarias/1991/lei-8212-1991-07-24.md) | V |
| L4 | Simples até 2026: toda gorjeta entra na receita bruta. **Em 2027:** só entra a que não for repassada inteira aos trabalhadores. | Resolução CGSN 140, art. 2º, § 4º, II [D14], na redação da Resolução CGSN 190/2026 [D17] | V |
| L5 | O que é repassado ao profissional-parceiro não integra a receita bruta do salão. | LC 123, art. 13, § 1º-A [D11]; Lei 12.592, art. 1º-A, § 5º [D06]. [Acervo](https://github.com/ctresb/leis/blob/a31cf3cd12073c7b195933a53e733b85c00cfe02/federal/leis-ordinarias/2012/lei-12592-2012-01-18.md) | V |
| L6 | A Lei 12.592 **não fala de gorjeta**. | Lei 12.592, art. 1º-A, §§ 1º a 11 [D06] | V |
| L7 | Base do IBS e da CBS: tudo que o fornecedor cobra, a qualquer título. Exclusão da gorjeta só no regime de bares e restaurantes, até 15% e com repasse integral ao empregado. | LC 214, arts. 12, §§ 1º e 2º, e 274, parágrafo único, I [D10]; Decreto 12.955, art. 399 [D12] | V |
| L8 | Base do ISS: o preço do serviço. | LC 116, art. 7º [D03]. [Acervo](https://github.com/ctresb/leis/blob/ae234474cd3e1e3f6e871eaa102aeb862ec17541/federal/leis-complementares/2003/lcp-116-2003-07-31.md) | V |
| L9 | Execução continuada: IBS e CBS no vencimento da parcela ou no pagamento, o que vier primeiro. Pagamento antes do fornecimento: antecipação. | LC 214, art. 10, §§ 3º a 7º (LC 227/2026) [D10] | V |
| L10 | Reajuste em menos de um ano é nulo. Variação unilateral de preço é cláusula nula. | Lei 10.192, art. 2º, § 1º [D07]. [Acervo](https://github.com/ctresb/leis/blob/b6897c2dca52e9c9b90b8a0e365d388be6879f39/federal/leis-ordinarias/2001/lei-10192-2001-02-14.md). CDC, arts. 39, XIII, e 51, X [D08]. [Acervo](https://github.com/ctresb/leis/blob/b7ec7b79cc380cc70b633c8b6c303c25c5b1825c/federal/leis-ordinarias/1990/lei-8078-1990-09-11.md) | V |
| L11 | O CDC não tem regra própria de cancelamento de assinatura. Valem os arts. 49 e 51, II e IV. | CDC [D08] | V |

A LC 214 e a LC 123 do acervo não são o texto vigente. Usei a compilação do Planalto, baixada em 22/12/2026 (dossiê §3).

## 5. Desenho — `GORJETA-TAXA-SERVICO`

### 5.1 Onde a gorjeta nasce

**No pagamento, não na venda.** A gorjeta só existe quando o cliente paga. Por isso:

- ela **não entra** no `totalAmount` da venda. A receita, a nota, a comissão e a base do Simples leem o total da venda
  e não mudam (M6, M10, M15);
- ela **não passa** por `1.1.2.01`. Não é valor a receber: é dinheiro que entrou e já é devido a outra pessoa;
- o `sale.settled` não muda. Quem o lê (antecipação de IBS e CBS, amarre do caixa) continua lendo só o preço.

O pagamento ganha um campo opcional: a lista `tips[] = { professionalRef, amountCents }`. O profissional sugerido é o
do item da venda. Com mais de um profissional, o operador divide. A tela sugere até três percentuais, configurados por
unidade (como o Odoo, §5.5).

### 5.2 Lançamentos com número

Venda de R$ 100,00 de serviço, gorjeta de R$ 10,00.

| Passo | Lançamento | `2.1.1.03` |
|---|---|---|
| Finaliza a venda | D `1.1.2.01` 100,00 / C `3.1` 100,00 | 0 |
| Paga em **Pix** (`sale.settled`) | D `1.1.1.01` 100,00 / C `1.1.2.01` 100,00 | 0 |
| Gorjeta em **Pix** (`sale.tip`) | D `1.1.1.01` 10,00 / C `2.1.1.03` 10,00 | 10,00 |
| Gorjeta em **dinheiro** | D `1.1.1.02` 10,00 / C `2.1.1.03` 10,00 | 10,00 |
| Gorjeta no **cartão** | D `1.1.2.02` 10,00 / C `2.1.1.03` 10,00 | 10,00 |
| Repasse a **empregado** pela folha | D `2.1.1.03` 10,00 / C conta de salários a pagar da folha | 0 |
| Repasse a **parceiro** | D `2.1.1.03` 10,00 / C `2.1.2.01` 10,00 (título a pagar), e depois D `2.1.2.01` / C banco | 0 |

A gorjeta nunca toca conta de receita. `Package Balance` não paga gorjeta (400). A taxa do cartão sobre a gorjeta é
despesa da casa (`4.6`): com repasse integral, a casa a absorve.

### 5.3 Repasse

| Vínculo do profissional | Como se sabe | Caminho |
|---|---|---|
| Empregado | tem vínculo na folha | lançamento informado de origem `MODULO`, rubrica nova `GORJETA`, natureza **1209** do eSocial. A folha calcula INSS, FGTS e IRRF (L3) |
| Parceiro | tem `SalaoParceriaContrato` vigente (M13) | título a pagar ao parceiro, junto com a cota dele e **fora da cota-parte** (`F-RR-8` (a)). Depende do `TESOURARIA`, que ainda não tem nota |
| Sem vínculo cadastrado | nenhum dos dois | pendência "classificar o profissional". Nada é pago sozinho |

**Estados da gorjeta:** `RECEIVED → PAYROLL_SENT | PAYABLE_CREATED → PAID_OUT` · `RECEIVED → REVERSED`.

**Devolução ou cancelamento da venda.** Gorjeta ainda `RECEIVED` é estornada junto (`D 2.1.1.03 / C` crédito ou
reembolso do cliente, pelo caminho da devolução). Gorjeta já repassada **não** volta sozinha: vira pendência, como a
comissão paga (M15).

**O que cai no meio.** O pagamento grava a venda paga e a lista de gorjetas na mesma chamada. A ponte cria `SaleTip`
(chave única por venda e profissional) e lança `sale.tip` (chave do razão). Caiu depois da linha e antes do
lançamento: o reprocessamento relança. O repasse só lê `SaleTip` com lançamento feito.

### 5.4 Permissão, multiunidade e dado que já existe

Rota de pagamento só do dono (M18); nada abre ao funcionário. A gorjeta pertence à unidade da venda. Não há dado
antigo (M3). Reverter é esconder o campo: as gorjetas já lançadas ficam no razão e seguem o repasse.

### 5.5 O que os ERPs fazem (`consulta-odoo`; só produto)

Commits fixados: `odoo/odoo` `20.0` = `6f8e8e4`; `frappe/erpnext` `version-16` = `d227589`. O que vem deles é regra de
produto. Lançamento, imposto e folha são nossos.

**Contratos.** O Odoo Community não responde: não há `sale_subscription` na árvore (o módulo é do Enterprise; o
`mysubscription` que aparece é a assinatura do próprio Odoo). Vale o ERPNext:

| Pergunta | ERPNext | Onde vi | No Luminaris |
|---|---|---|---|
| Estados | `Trialing`, `Active`, `Grace Period`, `Cancelled`, `Unpaid`, `Completed` | `subscription.json`, campo `status` | adotado sem teste grátis e sem estado de carência visível (§3.5) |
| Quando fatura | opção: fim do período (padrão), começo, ou dias antes | `subscription.json`, `generate_invoice_at` | **opção por plano, com padrão "começo"**. Difere do padrão do ERPNext: o precedente da casa é o pacote pré-pago, e o imposto nasce no vencimento de qualquer forma (L9) |
| Fatura sozinha? | sim, por padrão (`submit_invoice` = 1) | `subscription.json` | `F-RR-2` (b), respondido: fatura e cobra sozinho; a nota espera uma pessoa |
| Atraso | carência (padrão 1 dia), depois `Unpaid`; cancelar sozinho é opção desligada; não gera fatura nova com outra em aberto, salvo opção | `subscription_settings.json`; `subscription.py:253-275, 295-302, 651-656` | adotado (§3.8) |
| Cancelar | para as próximas; não mexe nas emitidas. No pós-pago, cobra os dias usados. No pré-pago, **não há pro rata** | `subscription.py:751-771, 815-825` | adotado: `F-RR-4` (a), respondido por esta consulta |
| Preço | fixo no plano, por lista de preços ou "mensal" | `subscription_plan.json`, `price_determination` | preço travado no contrato; reajuste é o `F-RR-5` (pendente) |
| Trocar de plano no meio do ciclo | **não responde**: não achei código para isso | `subscription.py` (lista de métodos) | leitura da sessão: a troca entra no ciclo seguinte, como o cancelamento (§3.8) |
| Reajuste por índice | **não responde**: não há campo nem rotina | os três `.json` | vai ao dono (`F-RR-5`), com a lei |
| Recuperar atraso do job | no máximo um ciclo além do período | `subscription.py:664-672` | adotado (§3.6) |

**Gorjeta.** O Odoo responde a entrada; ninguém responde o repasse.

| Pergunta | Odoo | Onde vi | No Luminaris |
|---|---|---|---|
| Gorjeta é o quê? | opção do caixa (`iface_tipproduct`, sem padrão ligado no modelo; não li os modelos prontos do `pos_restaurant`); ligada, vira uma **linha própria** com o produto "Tip" | `addons/point_of_sale/models/pos_config.py:155-157`; `pos_order_line.py:123-124`; `pos_order.py:380-381` | adotado como valor separado do preço. No nosso caso fica fora da venda, no pagamento (§5.1) |
| Sugestão de valor | três percentuais configuráveis, quando a gorjeta é posta depois do pagamento | `views/res_config_settings_views.xml:135-154` | adotado: até três percentuais por unidade |
| Taxa de serviço automática | **não responde**: sem ocorrência de `service charge` ou `gratuity` em 148 arquivos de `point_of_sale`, `pos_restaurant` e `pos_hr` | varredura | fora: o dono respondeu `F-RR-7` (a), só gorjeta espontânea |
| Repasse ao funcionário | **não responde**: nada liga a gorjeta a um funcionário | a mesma varredura | o ERPNext também não: sem gorjeta nos doctypes de venda e de caixa (81 arquivos). O repasse é desenho nosso, guiado pela lei (§5.3) |

**Não olhei:** o JavaScript do caixa do Odoo, o `frappe/hrms` e os testes do `Subscription`.

## 6. Forks

### 6.1 Respondidos pelo dono em 22/12/2026 (8º questionário) e pela consulta ao ERP

| Fork | Pergunta | Resposta | O que vale |
|---|---|---|---|
| **F-RR-2** | O que o sistema faz sozinho quando o ciclo vira? | "Já com cartão na 1ª entrega" (texto da opção: "Igual, mas o plano só é liberado quando o cartão recorrente estiver pronto. Entrega mais completa e mais tarde.") | **(b)**: venda, título e cobrança sozinhos; a nota espera uma pessoa |
| **F-RR-3** | O que o plano entrega a cada ciclo? | "Completamente custom" (campo livre; não é nenhuma das opções oferecidas) | **Leitura da sessão, a confirmar:** plano montado com peças (§3.1 a §3.3) |
| **F-RR-4** | Cancelar ou trocar de plano no meio de um ciclo já cobrado? | `RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext` (`subscription.py:751-771, 815-825`, commit `d227589`) | **(a)**: vale até o fim do ciclo; sem pro rata, sem devolução automática, sem multa |
| **F-RR-6** | Cobrança automática no cartão entra agora? | "Já com cartão na 1ª entrega" | **(b)**: cartão recorrente na primeira entrega, junto de boleto e Pix (§3.9) |
| **F-RR-7** | Que gorjeta o sistema aceita? | "Só a que o cliente dá (Recomendado)" ("Digitada no pagamento e repassada inteira a quem atendeu: ao funcionário pela folha, ao parceiro junto com a cota dele, sem dividir com o salão. O salão paga a taxa do cartão e os encargos.") | **(a)** |
| **F-RR-8** | A gorjeta do parceiro entra na cota-parte? | a mesma fala | **(a)**: 100% do profissional |

### 6.2 Pendentes

| Fork | Tipo | Pergunta | Opções | Recomendada | Fonte | Status |
|---|---|---|---|---|---|---|
| **F-RR-1** | arquitetura | O ciclo do contrato vira venda, ou vira título direto? | **(a)** Vira venda, e a venda vira título pelo caminho da venda parcelada. Reusa nota, imposto, comissão e devolução. Custo: depende do #1743 pronto e de ele aceitar a âncora do ciclo (§3.6); a venda do ciclo aparece na lista de vendas. **(b)** Vira `Receivable` direto, como o título do CRM. Tudo em Prisma e sem esperar o #1743. Custo: nota e base fiscal são por venda (M9, M10), então pede um segundo caminho de nota e de imposto. | **(a)**. **O documento já está redigido para (a).** | M7, M9, M10; BRIEF #1743 §2.1 (em PR) | PENDENTE (em pergunta) |
| **F-RR-5** | lei e produto | Como o preço de um contrato em curso sobe? | **(a)** Preço novo do plano vale para contrato novo. Contrato em curso só muda no aniversário de 12 meses, com aviso antes, e o valor é digitado. **(b)** Índice automático (IPCA ou IGP-M) no aniversário. Custo: não há fonte de índice no sistema (só PTAX), e o IGP-M é da FGV. **(c)** Sem trava. Custo: reajuste em menos de um ano é nulo (L10). | **(a)**. **Redigido para (a):** o contrato guarda `priceSince`; a troca recusa antes de 12 meses; no cartão, o `PUT` do valor vai antes (§3.9). | L10; ERPNext não responde | PENDENTE (em pergunta) |
| **F-RR-9** | produto e risco | Onde o cliente informa o cartão da assinatura? | **(a)** Na página do Mercado Pago: mandamos um link (`init_point`), o cliente autoriza lá. Nenhum campo de cartão em tela nossa. Custo: o cliente sai do sistema; não li se precisa de conta Mercado Pago; link sem uso por 3 meses é cancelado. **(b)** Na nossa tela, com o formulário do Mercado Pago embutido: o salão digita no balcão ou o cliente num link nosso. O número não passa pelo servidor, mas a página é nossa. Custo: passamos a responder pela segurança dessa página; exige a chave pública do salão no cadastro; não li as exigências de PCI. **(c)** As duas. Custo: duas telas e dois caminhos de teste. | **(a)**, com teste em conta de teste antes do BRIEF | P1, P7; M26 | PENDENTE |
| **F-RR-10** | produto, reabre decisão | A mensalidade aprovada no cartão baixa o título sozinha? | **(a)** Não: fica "pago no provedor, aguardando confirmação", e a baixa sai pela conciliação do relatório de liberações, em lote. Mantém a resposta 20. Custo: uma confirmação por mês para cada lote de assinantes. **(b)** Sim, só para ciclo de contrato pago no cartão. Custo: reabre a resposta 20 para um caso; contestação depois da baixa passa a depender do `ESTORNO-PAGAMENTO` pronto. | **(a)** | M24; ADR-INCR-PAYMENT-PROVIDER-COLLECTION, PP-D5 | PENDENTE |

## 7. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. Plano e peças em DynamicTable; contrato, ciclo, rateio, saldo e gorjeta em Prisma (§2).
2. Os tipos de peça são lista fechada de cinco. Tipo novo é código (§2).
3. Rateio do preço: crédito pelo valor de face, desconto zero, o resto pela referência (§3.2). Vai ao contador.
4. Visita não usada vence no fim do ciclo, salvo o acúmulo que o salão configurar (§3.2).
5. Base da comissão da visita: escolha do salão, com padrão `RATEADO` (§3.2).
6. O contrato guarda o retrato do plano. Editar o plano só vale para contrato novo (§2).
7. Assinatura do provedor, e não cartão guardado: é o único caminho na documentação lida (§3.9).
8. No cartão, o calendário é do provedor e o contrato espelha (§3.9).
9. O plano escolhe faturar no começo ou no fim do período; o padrão é o começo (§5.5).
10. Atraso, fim de prazo e limite de recuperação seguem o ERPNext (§3.8, §3.6).
11. **Ciclo de até um mês** (semanal, quinzenal, mensal). Ciclo maior está na caixa (`L-20261222-153217-7cd9`).
12. Sem período de teste, sem pausa de contrato e sem multa de fidelidade na primeira versão.
13. A gorjeta nasce no pagamento, fora do total da venda, com lançamento próprio `sale.tip` (§5.1).
14. Conta `2.1.1.03 Gorjetas a Repassar`: código **provisório até o contador** (M20).
15. Empregado recebe pela folha (rubrica 1209); parceiro, por título a pagar; sem vínculo, pendência (§5.3).
16. Rotas novas só do dono. Nada abre ao funcionário (M18).
17. A gorjeta entra depois do `PAGAMENTO-MISTO`, para não mexer duas vezes no pagamento da venda.

## 8. Corte em incrementos

O dono pediu a entrega "mais completa e mais tarde": o plano só é liberado com o cartão pronto. Por isso a primeira
entrega ao usuário é o conjunto 1 a 3.

| Ordem | Incremento | Depende de | PRs (estimativa) | Entrega |
|---|---|---|---|---|
| 0 | Pacote por sessões (outro PRE-ADR, onda 2) | devolução de pacote e `VENDA-PARCELADA` | do PRE-ADR dele | os sete itens da §3.3 |
| 1 | Plano com peças, contrato, ciclo, rateio, venda e título | incremento 0; `VENDA-PARCELADA` implementada, aceitando a âncora do ciclo; `F-RR-1` | 5 de servidor, 3 de tela | montar plano, contratar, faturar, consumir peça |
| 2 | Cobrança do ciclo por boleto e Pix, com aviso | F5 (existe), `REGUA-COBRANCA`, `EMAIL-CONECTORES` | 1 a 2 | cobrança sozinha a cada ciclo |
| 3 | Cartão recorrente | incremento 1; `F-RR-9`, `F-RR-10`; teste em conta de teste do provedor | 3 de servidor, 1 a 2 de tela | assinatura, troca de cartão, recusa, cancelamento |
| 4 | Reajuste anual com aviso | incremento 1; `F-RR-5` | 1 a 2 | preço novo no aniversário |
| 5 | Gorjeta no pagamento | `PAGAMENTO-MISTO` | 2 de servidor, 1 de tela | registrar, lançar e listar gorjeta |
| 6 | Repasse da gorjeta | incremento 5; folha (rubrica nova); `TESOURARIA` para o parceiro | 2 | folha e título a pagar |

Os incrementos 1 a 3 ficam atrás de uma chave desligada até o 3 fechar. Cada PR cabe em 15 arquivos e 800 linhas; o
corte fino é do BRIEF. A ordem respeita a `docs/plano/FILA-ORDEM.md:117`.

**Fora deste PRE-ADR:** ciclo maior que um mês; taxa de serviço e exclusão da LC 214, art. 274, para bar e restaurante;
período de teste, pausa e multa; índice de reajuste automático; emissão de nota em lote (`L-20261201-124754-1432`);
outro provedor de cartão além do Mercado Pago.

## 9. Riscos e como cada um seria percebido

| Risco | Como aparece |
|---|---|
| O #1743 muda (chave do título, recusa de pacote, cliente obrigatório) | o BRIEF dos contratos reconfere o #1743 mergeado antes de fechar o checklist; a tabela "se caiu depois de" deixa de bater |
| Ciclo faturado duas vezes | teste-guarda da chave única do ciclo; no ar, duas vendas com o mesmo `contractCycleRef` no passe de reprocessamento |
| Ciclo não faturado (job parado) | alerta `job.failed` do molde (M19); contrato `ACTIVE` com `nextCycleStart` vencido há mais de um dia entra numa contagem do painel |
| Nota do ciclo esquecida (`F-RR-2` (b): a nota espera uma pessoa) | conferência "venda sem documento" da apuração de IBS e CBS |
| Gorjeta recebida e nunca repassada | saldo de `2.1.1.03` diferente da soma de `SaleTip` em aberto; gorjeta `RECEIVED` com mais de uma competência |
| Gorjeta tributada a menos no regime regular (A1 do dossiê) | só o contador percebe; por isso é pergunta P-RR-1, antes do BRIEF |
| Contrato de cliente apagado do motor | guarda contra órfão no `customerRef`; o ciclo para com pendência |
| Reajuste fora da lei (`F-RR-5` (c)) | sem trava, não aparece no sistema: aparece em reclamação do consumidor |
| Li "completamente custom" errado | o dono confirma a §3.1 antes de qualquer BRIEF; a leitura está marcada como leitura |
| Rateio do plano misto não aceito pelo contador (P-RR-9) | passivo `2.1.1.01` diferente da soma dos saldos de peça; por isso o rateio fica gravado no ciclo e a regra é um ponto só no código |
| Calendário do provedor e o nosso se afastam | cobrança do provedor sem ciclo do mesmo período, ou ciclo sem cobrança depois de 2 dias: contagem no painel e pendência |
| Cobrança do provedor com valor diferente do ciclo | pendência "valor divergente"; nada é ajustado sozinho |
| Cliente pago no cartão tratado como inadimplente | teste-guarda: cobrança aprovada e título aberto não vira `UNPAID` |
| O provedor muda a regra de nova tentativa ou de pausa | não contamos tentativa: lemos o estado da cobrança e da assinatura; o job de consulta cobre aviso perdido |
| Dado de cartão em log ou banco | teste-guarda no DTO: a rota só aceita token; lista de campos da auditoria sem o token |

## 10. Pendente de validação externa (perguntas ao contador ou advogado)

Nenhuma destas entra em checklist de BRIEF antes da resposta. A leitura mais segura de cada uma está no dossiê, §4.

| # | Pergunta exata | Bloqueia |
|---|---|---|
| P-RR-1 | No regime regular de IBS e CBS, a gorjeta espontânea paga junto com o serviço do salão e repassada inteira entra na base do art. 12 da LC 214? Precisa aparecer no documento fiscal? | incremento 5, fora do Simples |
| P-RR-2 | O município (São Paulo) inclui a gorjeta repassada na base do ISS do salão? | incremento 5 |
| P-RR-3 | Em 2027, a gorjeta repassada inteira ao profissional-parceiro fica fora da receita bruta do Simples do salão ("trabalhadores", Resolução CGSN 140, art. 2º, § 4º, II)? | incremento 6 |
| P-RR-4 | O contrato de parceria homologado precisa dizer que a gorjeta é do profissional e fica fora da cota-parte? | incremento 6 |
| P-RR-5 | Há convenção coletiva do salão que trate de gorjeta e obrigue rateio diferente do repasse a quem atendeu? | incremento 6 |
| P-RR-6 | A mensalidade de plano de serviços segue o § 3º ou o § 4º do art. 10 da LC 214? A nota sai no vencimento ou no pagamento, e uma nota cobre o ciclo inteiro ou cada visita tem a sua? | incremento 1 (data e conteúdo da nota) |
| P-RR-7 | A conta `2.1.1.03 Gorjetas a Repassar` serve, e qual a conta do plano referencial? A gorjeta do empregado pode baixar o passivo direto na folha, sem passar por despesa? | incremento 6 |
| P-RR-8 | Plano trimestral ou anual pago de uma vez: confirma a apropriação mensal e a conta de passivo? | o que ficou fora (§7, item 11) |
| P-RR-9 | Plano com várias peças: serve repartir o preço com o crédito pelo valor de face, o desconto em zero e o resto pelo valor de tabela? A visita não usada pode virar receita no fim do ciclo? O serviço ilimitado e a mensalidade podem ser receita no faturamento do ciclo? | incremento 1 |
| P-RR-10 | No Simples, a parte do plano que é visita ou crédito entra na receita bruta no uso (como o pacote) ou no faturamento do ciclo? | incremento 1 |

## 11. Insumos ausentes

- **`TESOURARIA` não tem nota nem PRE-ADR mergeado.** O repasse ao parceiro por título a pagar depende dele.
- **Pacote por sessões** está só autorizado para planejamento na onda 2. A §3.3 diz o que ele precisa entregar.
- **Mercado Pago, o que a documentação lida não diz:** tarifa da assinatura; se o `init_point` exige conta; efeito da
  contestação sobre a assinatura; `notification_url` por assinatura; exigências de PCI para o formulário embutido.
- **Norma contábil do rateio** (NBC TG 47 ou NBC TG 1000): não li. A regra da §3.2 é assumida e vai ao contador.
- **Como o título do CRM chega à base fiscal e à nota:** não li. Sustenta só o custo da opção (b) do `F-RR-1`, que
  apoio em M9 e M10.

## 12. Achados fora de escopo (na caixa)

- `L-20261222-153217-7cd9` — plano com ciclo maior que um mês (receita a apropriar).
- `L-20261222-153217-9ba6` — taxa de serviço e exclusão da gorjeta para bar e restaurante, sem kit de alimentação.
- `L-20261222-153217-8aa6` — acervo de leis sem as LC 239 a 242/2026.

## 13. Caso adversarial e checagem (OPS-001)

- **Caso adversarial tentado.** "Não existe contrato recorrente" poderia ser falso por causa da página `subscription` e
  do indicador "Receita Recorrente". Abri os dois: um é o plano do próprio Luminaris, sem backend (M2); o outro é a
  fatia de clientes fiéis (M1). Refiz a busca com sete termos antes de escrever "não existe".
- **Checagens que teriam falhado.** (1) A primeira conta que pensei para a gorjeta foi `2.1.9`; a busca mostrou que ela
  está reservada para tributos retidos (M20). (2) Só pelo acervo, a regra do Simples seria "toda gorjeta entra": a
  mudança de 2027 só aparece no texto da Resolução CGSN 190 [D17]. (3) O roteiro apontava o art. 10, § 4º; o texto
  compilado de hoje mostrou o § 3º reescrito pela LC 227.
- **Segunda rodada (22/12, tarde).** Caso adversarial: "guardar o cartão e cobrar por nossa conta" parecia a opção
  com mais controle. A página de cartão guardado do provedor exige o código de segurança a cada cobrança (P8), então a
  opção não existe como cobrança sozinha. Checagem que teria falhado: a pesquisa anterior dizia "4 tentativas em 10
  dias"; a página lida hoje diz "sem calendário fixo" (P4), e o desenho deixou de contar tentativa.
- **Graus.** Tudo marcado V foi lido no arquivo e na linha citados, nesta base. O que é do #1743 está em PR. O que é do
  Mercado Pago foi lido por resumo da página pública, em 22/12/2026, e não foi testado em conta de teste.

## Fontes

- Código e documentos: os caminhos das tabelas, na base `171e37f51`.
- BRIEF da venda parcelada: `git show origin/dev/brief-venda-parcelada:docs/accounting/BE-INCR-VENDA-PARCELADA-brief.md`
  (`54785bcda`, PR #1743, em PR).
- Lei: dossiê `pesquisas-legais/receita-recorrente-gorjeta/` (`relatorio.md` e `manifest.json`; as cópias das normas não
  são versionadas).
- ERPs: `odoo/odoo@6f8e8e4` e `frappe/erpnext@d227589`, lidos pelo `scripts/erp.mjs` da skill `consulta-odoo`.
- Mercado Pago, documentação pública, lida em 22/12/2026, sob `https://www.mercadopago.com.br/developers/pt/`:
  `docs/subscriptions/integration-configuration/subscription-no-associated-plan/authorized-payments` e
  `.../pending-payments`; `docs/subscriptions/subscription-management`;
  `docs/subscriptions/additional-content/cardtoken`, `.../cancellations-and-refunds` e
  `.../your-integrations/notifications/webhooks`;
  `docs/subscriptions/how-tos/improve-payment-approval/reasons-for-rejection`;
  `docs/checkout-api-payments/how-tos/improve-payment-approval/save-cards`;
  `reference/online-payments/subscriptions/create-preapproval/post`.
- Respostas do dono: 8º questionário, chat, 22/12/2026 (falas literais na §6.1).
