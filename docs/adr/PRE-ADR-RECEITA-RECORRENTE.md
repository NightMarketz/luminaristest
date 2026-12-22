# PRE-ADR-RECEITA-RECORRENTE — Contratos recorrentes e gorjeta

- **Data:** 2026-12-22
- **Status:** **Proposed.** Os 8 forks (`F-RR-1` a `F-RR-8`, §6) estão `PENDENTE`. Nenhum fork se ratifica aqui.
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

**Em duas linhas.** O Luminaris não tem contrato recorrente nem gorjeta: nenhuma linha de código trata de um ou de
outro (§1). A proposta é o ciclo do contrato **gerar uma venda**, e a venda virar título pelo caminho da venda
parcelada, que ainda está em PR. **O risco principal é essa dependência:** se o desenho do #1743 mudar, a costura dos
contratos muda junto.

**Contratos.** O plano fica em DynamicTable, como o catálogo de pacotes. O contrato do cliente e cada ciclo ficam em
Prisma. Um job diário abre o ciclo, cria a venda e deixa o resto com o que já existe: receita, título, cobrança por
boleto ou Pix, nota e imposto.

**Gorjeta.** A gorjeta é digitada no pagamento, fica fora do total da venda e vai para uma conta de passivo
(`2.1.1.03 Gorjetas a Repassar`, código provisório). O repasse segue o vínculo: empregado recebe pela folha, parceiro
recebe por título a pagar.

**O que a lei mudou no caminho (verificado, §4).**

1. No Simples, a gorjeta repassada inteira **sai da receita bruta em 01/01/2027** (Resolução CGSN 190/2026). Até
   31/12/2026 ela entra.
2. A CLT **não tem mais** percentual de retenção de gorjeta: os parágrafos da Lei 13.419/2017 saíram do texto vigente.
3. No IBS e na CBS, o contrato de execução continuada é tributado **no vencimento ou no pagamento, o que vier
   primeiro** (LC 214, art. 10, § 3º, redação da LC 227/2026). O roteiro citava o § 4º; o § 3º é o mais direto.
4. A exclusão da gorjeta da base do IBS e da CBS vale **só para bar e restaurante** (LC 214, art. 274). O produto não
   tem kit de alimentação (§1, M14), então essa regra fica fora deste desenho.

---

## 0. Divergências registradas (passo 1 da `sessao-planejamento`)

1. **Não há nota de nó.** Os dois nós só existem em `docs/plano/PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md:235, 319`
   e em `docs/plano/FILA-ORDEM.md:117`. Não criei nota nem BRIEF: a regra do vault manda esperar a ratificação.
2. **"Taxa de serviço" está no nome do nó, mas não tem cliente hoje.** Taxa cobrada pela casa é prática de bar e
   restaurante, e os kits são só salão e clínica de estética (M14). Fica como opção do `F-RR-7` e como lacuna.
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

**Do BRIEF da venda parcelada (#1743, em PR, sujeito a mudança).** O título de origem venda nasce numa ponte nova
(`SaleInstallmentBridge`), depois do commit. A chave é `(userId, unitId, originType='SALE', originRef=saleId,
installmentNumber)`. A receita é lançada uma vez, pelo `sale.finalized`. Cada título abre com `D 1.1.2.03 / C 1.1.2.01`.
A venda a prazo **recusa item de pacote** (`INSTALLMENT_SALE_PACKAGE_UNSUPPORTED`) e exige cliente cadastrado.

## 2. Registro de Fronteira (`module-boundary-selector`, Q6 a)

| Entidade | Camada | O que decidiu | Grau |
|---|---|---|---|
| Plano (`subscriptionPlans` e os itens do plano) | **DynamicTable**, canônico | É lista de preços que o usuário desenha, como `Packages` (M4). Nenhum número dela é fonte única de verdade. Critério SEL-002 (b): a ponte do ciclo a lê. | V |
| Contrato do cliente | **Prisma** | Pergunta 3: "um contrato vivo por cliente e plano" e a data do próximo ciclo são invariantes. Tripwire: preço travado em centavos. | I |
| Ciclo do contrato | **Prisma** | Pergunta 3: "um ciclo por contrato e período" é a idempotência do faturamento. Precisa de `@@unique` real. | I |
| Gorjeta recebida (`SaleTip`) | **Prisma** | Pergunta 2: é a fonte única do que a casa deve ao profissional. Tripwire: dinheiro e atomicidade com o razão. | I |
| Campo de gorjeta na tela de pagamento | Entrada do serviço de pagamento | Não é campo da linha da venda: a gorjeta nasce no pagamento (§5.1). | I |

**Alfândega.**

| Fato | Evento | Ponte | Idempotência | Quem refaz |
|---|---|---|---|---|
| Ciclo faturado | os da venda (`sale.finalized` ou `sale.package.sold`) | as da venda (M7), chamadas pelo serviço do ciclo | `@@unique` do ciclo; depois, as chaves da venda e do título | passe novo no reprocessamento |
| Gorjeta recebida | `sale.tip` (novo) | ponte nova, pós-commit do pagamento | `@@unique([userId, unitId, saleId, professionalRef])` e `(sourceType, sourceId)` do razão | passe novo no reprocessamento |

**Contratos implícitos de nome (SEL-003).** O serviço do ciclo lê, do plano: `name`, `price`, `billingInterval`,
`billingMoment`, `kind`, `active` e os itens. Renomear ou apagar um desses campos faz o ciclo parar com pendência, nunca
faturar valor errado.

**Nada entra em `DynamicTableService`, `RuleContext` ou `RulePlugin`** (Contrato §2.1). O serviço do ciclo fica em
`features/sales/services/` ou numa pasta nova `features/contracts/`, e chama o motor por fora, como o
`RegisterPaymentService` (M8).

## 3. Desenho — `CONTRATOS-RECORRENTES`

### 3.1 Dado

```prisma
// Esboço. Nomes finais no BRIEF.
model CustomerContract {
  id, userId, unitId
  customerRef      String   // id da linha do cliente no motor; guarda contra órfão (ADR-PERSISTENCE-BOUNDARY §4)
  planRef          String   // id da linha do plano no motor
  status           String   // ACTIVE | UNPAID | CANCELLED | COMPLETED
  priceCents       BigInt   // preço travado na contratação; só muda pelo reajuste (F-RR-5)
  priceSince       String   // YYYY-MM-DD do preço atual
  startDate, endDate?, nextCycleStart String
  cancelledAt?, cancelReason?
  createdById, updatedById, createdAt, updatedAt, deletedAt
}
model ContractCycle {
  id, userId, unitId, contractId
  periodStart, periodEnd, dueDate String
  amountCents      BigInt
  status           String   // PENDING | BILLING | BILLED | SKIPPED | VOIDED
  claimedAt        DateTime?
  saleRef          String?  // id da venda criada
  @@unique([userId, unitId, contractId, periodStart])
}
```

### 3.2 Estados

- **Contrato:** `ACTIVE → UNPAID → ACTIVE` · `ACTIVE | UNPAID → CANCELLED` · `ACTIVE → COMPLETED`. Tabela
  `<X>_TRANSITIONS` no padrão do `PRE-ADR-LIFECYCLE-TRANSITIONS`.
- **Ciclo:** `PENDING → BILLING → BILLED` · `PENDING → SKIPPED` (contrato cancelado antes) · `BILLED → VOIDED` (a venda
  do ciclo foi cancelada).

### 3.3 Como o ciclo fatura, e o que acontece se cair no meio

O passo que pode recusar vem primeiro. A intenção é gravada antes dos efeitos.

1. **Confere** contrato `ACTIVE`, plano ativo, cliente existente e ciclo anterior sem atraso (§3.5). Recusa aqui não
   deixa efeito.
2. **Grava a intenção:** cria o ciclo `PENDING`. A chave única impede o segundo ciclo do mesmo período.
3. **Toma o ciclo:** `PENDING → BILLING` por troca condicional, com `claimedAt`. Só quem ganhou a troca segue.
4. **Cria a venda** no motor (`isSystem`), com o cliente, os itens do plano, `contractCycleRef` e a condição a prazo de
   uma parcela, com vencimento em `dueDate`.
5. **Finaliza a venda** e chama as pontes da venda (M7). Daqui em diante é o caminho do #1743: receita, título e,
   conforme o `F-RR-2`, cobrança e nota.
6. **Fecha o ciclo:** `BILLING → BILLED`, com `saleRef`, e avança `nextCycleStart`.

| Se caiu depois de… | Estado | Quem retoma | O que refaz |
|---|---|---|---|
| passo 2 | ciclo `PENDING` | o job, na rodada seguinte | segue do passo 3 |
| passo 3 | ciclo `BILLING`, sem venda | passe de reprocessamento, quando `claimedAt` passa de 15 minutos | procura venda com `contractCycleRef`; não achou, cria |
| passo 4 | venda em rascunho | o mesmo passe | acha a venda pelo `contractCycleRef` e finaliza |
| passo 5 | venda finalizada, ciclo `BILLING` | o mesmo passe | fecha o ciclo; receita e título são do reprocessamento da venda |
| período contábil fechado | venda finalizada sem lançamento | bandeja de pendências das pontes, com alerta | lança quando o período abrir ou a data for corrigida |

**Limite contado antes:** o job fatura no máximo o ciclo corrente e **um** atrasado por contrato e por rodada. Não
fatura meses para trás de uma vez. É a regra do ERPNext (`subscription.py:664-672`, §5.5).

### 3.4 Lançamentos com número

Plano de R$ 120,00 por mês, serviços do catálogo. Ciclo de 01/03/2027, vencimento no mesmo dia.

| Passo | Lançamento | `1.1.2.01` | `1.1.2.03` |
|---|---|---|---|
| Ciclo cria e finaliza a venda (`sale.finalized`) | D `1.1.2.01` 120,00 / C `3.1` 120,00 | 120,00 | 0 |
| Abre o título (`ar.receivable`, #1743) | D `1.1.2.03` 120,00 / C `1.1.2.01` 120,00 | 0 | 120,00 |
| Recebe por **Pix ou boleto** (`ar.receipt`) | D `1.1.1.01` 120,00 / C `1.1.2.03` 120,00 | 0 | 0 |
| Recebe em **dinheiro**, no balcão | D `1.1.1.02` 120,00 / C `1.1.2.03` 120,00 | 0 | 0 |
| Recebe no **cartão**, no balcão | D `1.1.2.02` 120,00 / C `1.1.2.03` 120,00 | 0 | 0 |

Plano que entrega **crédito em reais** (opção (b) do `F-RR-3`), mesmo valor:

| Passo | Lançamento |
|---|---|
| Ciclo vende o crédito (`sale.package.sold`) | D `1.1.2.01` 120,00 / C `2.1.1.01` 120,00 |
| Abre o título e recebe | como acima |
| Cliente usa R$ 50,00 num serviço | D `1.1.2.01` 50,00 / C `3.1` 50,00, e D `2.1.1.01` 50,00 / C `1.1.2.01` 50,00 |
| Fim do ciclo, sobram R$ 70,00 | D `2.1.1.01` 70,00 / C `3.4` 70,00 (`sale.package.expired`) |

Nenhuma conta nova. Nenhum mapper novo no caso da mensalidade.

### 3.5 Regras de produto adotadas do ERPNext (§5.5)

- **Atraso:** passados os dias de carência depois do vencimento, o contrato vira `UNPAID`. Enquanto houver ciclo vencido
  em aberto, **não nasce ciclo novo**. O contrato não é cancelado sozinho. Pago o atraso, volta a `ACTIVE`.
- **Fim do prazo:** sem data de fim, o contrato é por prazo indeterminado. Com data de fim, vira `COMPLETED` depois do
  último ciclo. Renovar é prorrogar a data.
- **Cancelar:** para de gerar ciclo. O que já foi faturado segue as regras da venda. O meio do ciclo é o `F-RR-4`.

### 3.6 Permissão, multiunidade e dado que já existe

- **Permissão:** rotas novas só do dono. **Nada abre** em `tenantMemberGate.ts` (M18). Erro de regra é 400, 404 ou 409.
- **Multiunidade:** o contrato pertence a uma unidade. A venda do ciclo nasce nela. O plano é do dono da conta e vale
  nas unidades que o instalarem.
- **Dado que já existe:** nenhum. Não há contrato a migrar (M1). Reverter é desligar o job e cancelar os contratos; as
  vendas já faturadas ficam como vendas comuns.

### 3.7 Nota e imposto do ciclo

- **Simples e ISS:** a venda do ciclo é uma venda de serviço como as outras. Entra na base pela linha de receita fiscal
  (M10), no mês da finalização.
- **IBS e CBS (2027):** o ciclo é faturado no começo do período, e o vencimento é a data em que a parcela se torna
  exigível. Isso atende às duas leituras do art. 10 da LC 214 (A7 do dossiê): o imposto não fica para depois do
  vencimento. A nota sai da venda (M9). Quem a emite é o `F-RR-2`.
- **Plano com crédito:** a antecipação do pacote já existe (M12).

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
| Parceiro | tem `SalaoParceriaContrato` vigente (M13) | título a pagar ao parceiro, junto com a cota dele. Depende do `TESOURARIA`, que ainda não tem nota |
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
| Estados | `Trialing`, `Active`, `Grace Period`, `Cancelled`, `Unpaid`, `Completed` | `subscription.json`, campo `status` | adotado sem teste grátis e sem estado de carência visível (§3.2) |
| Quando fatura | opção: fim do período (padrão), começo, ou dias antes | `subscription.json`, `generate_invoice_at` | **opção por plano, com padrão "começo"**. Difere do padrão do ERPNext: o precedente da casa é o pacote pré-pago, e o imposto nasce no vencimento de qualquer forma (L9) |
| Fatura sozinha? | sim, por padrão (`submit_invoice` = 1) | `subscription.json` | é o `F-RR-2`, por tocar o limite do motor rejeitado |
| Atraso | carência (padrão 1 dia), depois `Unpaid`; cancelar sozinho é opção desligada; não gera fatura nova com outra em aberto, salvo opção | `subscription_settings.json`; `subscription.py:253-275, 295-302, 651-656` | adotado (§3.5) |
| Cancelar | para as próximas; não mexe nas emitidas. No pós-pago, cobra os dias usados. No pré-pago, **não há pro rata** | `subscription.py:751-771, 815-825` | é a opção (a) do `F-RR-4` |
| Preço | fixo no plano, por lista de preços ou "mensal" | `subscription_plan.json`, `price_determination` | preço travado no contrato; reajuste é o `F-RR-5` |
| Trocar de plano no meio do ciclo | **não responde**: não achei código para isso | `subscription.py` (lista de métodos) | vai ao dono, dentro do `F-RR-4` |
| Reajuste por índice | **não responde**: não há campo nem rotina | os três `.json` | vai ao dono (`F-RR-5`), com a lei |
| Recuperar atraso do job | no máximo um ciclo além do período | `subscription.py:664-672` | adotado (§3.3) |

**Gorjeta.** O Odoo responde a entrada; ninguém responde o repasse.

| Pergunta | Odoo | Onde vi | No Luminaris |
|---|---|---|---|
| Gorjeta é o quê? | opção do caixa (`iface_tipproduct`, sem padrão ligado no modelo; não li os modelos prontos do `pos_restaurant`); ligada, vira uma **linha própria** com o produto "Tip" | `addons/point_of_sale/models/pos_config.py:155-157`; `pos_order_line.py:123-124`; `pos_order.py:380-381` | adotado como valor separado do preço. No nosso caso fica fora da venda, no pagamento (§5.1) |
| Sugestão de valor | três percentuais configuráveis, quando a gorjeta é posta depois do pagamento | `views/res_config_settings_views.xml:135-154` | adotado: até três percentuais por unidade |
| Taxa de serviço automática | **não responde**: sem ocorrência de `service charge` ou `gratuity` em 148 arquivos de `point_of_sale`, `pos_restaurant` e `pos_hr` | varredura | vai ao dono (`F-RR-7`) |
| Repasse ao funcionário | **não responde**: nada liga a gorjeta a um funcionário | a mesma varredura | o ERPNext também não: sem gorjeta nos doctypes de venda e de caixa (81 arquivos). O repasse é desenho nosso, guiado pela lei (§5.3) |

**Não olhei:** o JavaScript do caixa do Odoo, o `frappe/hrms` e os testes do `Subscription`.

## 6. Forks — decisão do dono (`PENDENTE`)

| Fork | Tipo | Pergunta | Opções | Recomendada | Fonte |
|---|---|---|---|---|---|
| **F-RR-1** | arquitetura | O ciclo do contrato vira venda, ou vira título direto? | **(a)** Vira venda, e a venda vira título pelo caminho da venda parcelada. Reusa nota, base fiscal, IBS e CBS e devolução. Custo: depende do #1743 pronto; a venda do ciclo aparece na lista de vendas; o serviço passa a chamar as pontes que hoje só o controller chama (M7). **(b)** Vira `Receivable` direto, como o título do CRM. Tudo em Prisma e sem esperar o #1743. Custo: a nota e a base fiscal são por venda (M9, M10), então pede um segundo caminho de nota e de imposto para título sem venda. | **(a)** | M7, M9, M10; BRIEF #1743 §2.1 (em PR) |
| **F-RR-2** | arquitetura | O que o sistema faz sozinho quando o ciclo vira? | **(a)** Gera venda e título; cobrança e nota esperam a pessoa. Custo: trabalho manual todo ciclo. **(b)** Gera venda, título e cobrança (boleto ou Pix); só a nota espera a pessoa. Custo: nota atrasada, se ninguém emitir; aparece na conferência "venda sem documento". **(c)** Tudo sozinho, inclusive a nota. Custo: nota sai sem conferência, e nota errada pede cancelamento no prazo do fisco; hoje não há emissão automática nem em lote (M9). **(d)** Nada sozinho: o ciclo vira rascunho. Custo: esquecer é não faturar. | **(b)** | ERPNext fatura sozinho por padrão; `ADR-PROVISAO-AGENDADA` L3 (limite parecido, para lançamento-modelo); M9 |
| **F-RR-3** | produto | O que o plano entrega a cada ciclo? | **(a)** Mensalidade de serviços: valor fixo, receita no ciclo. Custo: não registra cada atendimento nem a comissão por atendimento. **(b)** Crédito em reais que vence no fim do ciclo, pelo pacote pré-pago: receita no uso, sobra em `3.4`, comissão normal. Custo: a venda a prazo hoje recusa item de pacote (#1743), e isso precisa mudar. **(c)** Sessões ("4 cortes por mês"). Custo: depende do pacote por sessões (`L-20261222-145541-6cf6`, onda 2). **(d)** As três, em etapas: (a), depois (b), e (c) quando o pacote por sessões existir. | **(d)** | ERPNext só tem (a); M4, M5 |
| **F-RR-4** | produto, com CDC | Cancelar ou trocar de plano no meio de um ciclo já cobrado: o que acontece? | **(a)** Vale até o fim do ciclo. Cancelamento e troca entram no ciclo seguinte. Sem devolução automática e sem multa; o operador pode devolver pelo caminho da devolução. **(b)** Pro rata por dia: devolve ou cobra a diferença dos dias que faltam. Custo: crédito ou reembolso a cada cancelamento, ajuste de nota e de imposto. **(c)** O operador escolhe entre (a) e (b) em cada caso. Custo: duas regras para testar e explicar. | **(a)** | ERPNext: pré-pago sem pro rata (`subscription.py:815-825`); L11; resposta do dono no F-E1D-11 ("sem multa") |
| **F-RR-5** | lei e produto | Como o preço de um contrato em curso sobe? | **(a)** Preço novo do plano vale para contrato novo. Contrato em curso só muda no aniversário de 12 meses, com aviso antes, e o valor é digitado. **(b)** Índice automático (IPCA ou IGP-M) no aniversário. Custo: não há fonte de índice no sistema (só PTAX), e o IGP-M é da FGV. **(c)** Sem trava: muda quando quiser, para todos. Custo: reajuste em menos de um ano é nulo (L10). | **(a)** | L10; ERPNext não responde |
| **F-RR-6** | produto | Cobrança automática no cartão de crédito entra agora? | **(a)** Agora só boleto e Pix por ciclo, que o F5 já faz. Cartão recorrente vira incremento próprio, com pesquisa do provedor. **(b)** Cartão recorrente já na primeira entrega. Custo: integração nova (guarda do cartão no provedor, falha e nova tentativa), que atrasa os contratos. **(c)** Não fazer cartão recorrente. Custo: a assinatura continua dependendo de o cliente pagar o boleto ou o Pix a cada ciclo. | **(a)** | M11. **Não li a API de recorrência do Mercado Pago** |
| **F-RR-7** | lei e produto | Que gorjeta o sistema aceita? | **(a)** Só a espontânea, digitada no pagamento, repassada inteira. Fora da receita bruta do Simples em 2027 (L4). Custo: a casa paga a taxa do cartão e os encargos da folha sobre a gorjeta. **(b)** Também taxa de serviço cobrada pela casa (percentual por unidade), repassada inteira. Custo: é valor cobrado pelo fornecedor, então entra na base do IBS e da CBS e vai na nota (L7); o rateio entre empregados não tem regra na lei vigente (L2). **(c)** Com retenção de parte pela casa. Custo: sem amparo no texto vigente da CLT (L2); no Simples de 2027, a leitura mais segura põe a gorjeta inteira na receita bruta (A4 do dossiê). | **(a)** | L1, L2, L4, L7; Odoo: gorjeta é opção, sem taxa automática |
| **F-RR-8** | lei e produto | A gorjeta do profissional-parceiro entra na cota-parte do salão? | **(a)** Não: é 100% do profissional, repassada junto com a cota dele. **(b)** Sim: soma ao serviço e divide pela cota. Custo: a parte do salão vira receita tributada, e o cliente a deu ao profissional. **(c)** Cada contrato de parceria decide. Custo: mais um campo com efeito fiscal, que o contrato homologado precisa espelhar. | **(a)** | L5, L6; M13 |

## 7. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. Plano em DynamicTable; contrato, ciclo e gorjeta em Prisma (§2).
2. O plano escolhe faturar no começo ou no fim do período; o padrão é o começo (§5.5).
3. Atraso, fim de prazo e limite de recuperação seguem o ERPNext (§3.5, §3.3).
4. **Ciclo de até um mês na primeira versão** (semanal, quinzenal, mensal). Plano trimestral ou anual pago de uma vez
   pede receita apropriada mês a mês e conta nova; fica fora e vai à caixa (A8 do dossiê).
5. Sem período de teste, sem pausa de contrato e sem multa de fidelidade na primeira versão.
6. A gorjeta nasce no pagamento, fora do total da venda, com lançamento próprio `sale.tip` (§5.1).
7. Conta `2.1.1.03 Gorjetas a Repassar`: código **provisório até o contador**. Conferi a fixture, os kits, os PRE-ADRs
   e os quatro PRs de BRIEF abertos (M20).
8. Empregado recebe pela folha (rubrica 1209); parceiro, por título a pagar; sem vínculo, pendência (§5.3).
9. Gorjeta já repassada não é estornada sozinha (§5.3).
10. Rotas novas só do dono. Nada abre ao funcionário (M18).
11. A gorjeta entra depois do `PAGAMENTO-MISTO`, para não mexer duas vezes no pagamento da venda.

## 8. Corte em incrementos

| Ordem | Incremento | Depende de | PRs (estimativa) | Entrega |
|---|---|---|---|---|
| 1 | Contrato e ciclo: plano, contrato, job, venda e título | `VENDA-PARCELADA` implementada; `F-RR-1` a `F-RR-4` | 4 de servidor, 2 de tela | contratar, faturar o ciclo, ver atraso, cancelar |
| 2 | Cobrança do ciclo e aviso | F5 (existe), `REGUA-COBRANCA`, `EMAIL-CONECTORES` | 1 a 2 | boleto ou Pix a cada ciclo, com aviso |
| 3 | Plano com crédito em reais | incremento 1; venda a prazo aceitar item de pacote | 2 | opção (b) do `F-RR-3` |
| 4 | Reajuste anual com aviso | incremento 1; `F-RR-5` | 1 a 2 | preço novo no aniversário |
| 5 | Plano por sessões | pacote por sessões (onda 2) | a estimar no BRIEF dele | opção (c) do `F-RR-3` |
| 6 | Gorjeta no pagamento | `PAGAMENTO-MISTO`; `F-RR-7` | 2 de servidor, 1 de tela | registrar, lançar e listar gorjeta |
| 7 | Repasse da gorjeta | incremento 6; folha (rubrica nova); `TESOURARIA` para o parceiro; `F-RR-8` | 2 | folha e título a pagar |

Cada PR cabe em 15 arquivos e 800 linhas; o corte fino é do BRIEF. A ordem respeita a `docs/plano/FILA-ORDEM.md:117`:
os dois nós vêm depois da régua de cobrança.

**Fora deste PRE-ADR:** ciclo maior que um mês; cartão recorrente (se o `F-RR-6` for (a)); taxa de serviço e exclusão
da LC 214, art. 274, para bar e restaurante; período de teste, pausa e multa; índice de reajuste automático; emissão de
nota em lote (já na caixa: `L-20261201-124754-1432`).

## 9. Riscos e como cada um seria percebido

| Risco | Como aparece |
|---|---|
| O #1743 muda (chave do título, recusa de pacote, cliente obrigatório) | o BRIEF dos contratos reconfere o #1743 mergeado antes de fechar o checklist; a tabela "se caiu depois de" deixa de bater |
| Ciclo faturado duas vezes | teste-guarda da chave única do ciclo; no ar, duas vendas com o mesmo `contractCycleRef` no passe de reprocessamento |
| Ciclo não faturado (job parado) | alerta `job.failed` do molde (M19); contrato `ACTIVE` com `nextCycleStart` vencido há mais de um dia entra numa contagem do painel |
| Nota do ciclo esquecida (`F-RR-2` (a) ou (b)) | conferência "venda sem documento" da apuração de IBS e CBS |
| Gorjeta recebida e nunca repassada | saldo de `2.1.1.03` diferente da soma de `SaleTip` em aberto; gorjeta `RECEIVED` com mais de uma competência |
| Gorjeta tributada a menos no regime regular (A1 do dossiê) | só o contador percebe; por isso é pergunta P-RR-1, antes do BRIEF |
| Contrato de cliente apagado do motor | guarda contra órfão no `customerRef`; o ciclo para com pendência |
| Reajuste fora da lei (`F-RR-5` (c)) | sem trava, não aparece no sistema: aparece em reclamação do consumidor |

## 10. Pendente de validação externa (perguntas ao contador ou advogado)

Nenhuma destas entra em checklist de BRIEF antes da resposta. A leitura mais segura de cada uma está no dossiê, §4.

| # | Pergunta exata | Bloqueia |
|---|---|---|
| P-RR-1 | No regime regular de IBS e CBS, a gorjeta espontânea paga junto com o serviço do salão e repassada inteira entra na base do art. 12 da LC 214? Precisa aparecer no documento fiscal? | incremento 6, fora do Simples |
| P-RR-2 | O município (São Paulo) inclui a gorjeta repassada na base do ISS do salão? | incremento 6 |
| P-RR-3 | Em 2027, a gorjeta repassada inteira ao profissional-parceiro fica fora da receita bruta do Simples do salão ("trabalhadores", Resolução CGSN 140, art. 2º, § 4º, II)? | incremento 7 |
| P-RR-4 | O contrato de parceria homologado precisa dizer que a gorjeta é do profissional e fica fora da cota-parte? | `F-RR-8` |
| P-RR-5 | Há convenção coletiva do salão que trate de gorjeta, rateio e retenção? | `F-RR-7` (b) e (c) |
| P-RR-6 | A mensalidade de plano de serviços segue o § 3º ou o § 4º do art. 10 da LC 214? A nota sai no vencimento ou no pagamento? | incremento 1 (data da nota) |
| P-RR-7 | A conta `2.1.1.03 Gorjetas a Repassar` serve, e qual a conta do plano referencial? A gorjeta do empregado pode baixar o passivo direto na folha, sem passar por despesa? | incremento 7 |
| P-RR-8 | Plano trimestral ou anual pago de uma vez: confirma a apropriação mensal e a conta de passivo? | o que ficou fora (§7, item 4) |

## 11. Insumos ausentes

- **`TESOURARIA` não tem nota nem PRE-ADR mergeado.** O repasse ao parceiro por título a pagar depende dele.
- **Pacote por sessões** está só autorizado para planejamento na onda 2.
- **API de recorrência do Mercado Pago:** não lida.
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
- **Graus.** Tudo marcado V foi lido no arquivo e na linha citados, nesta base. O que é do #1743 está em PR.

## Fontes

- Código e documentos: os caminhos das tabelas, na base `171e37f51`.
- BRIEF da venda parcelada: `git show origin/dev/brief-venda-parcelada:docs/accounting/BE-INCR-VENDA-PARCELADA-brief.md`
  (`54785bcda`, PR #1743, em PR).
- Lei: dossiê `pesquisas-legais/receita-recorrente-gorjeta/` (`relatorio.md` e `manifest.json`; as cópias das normas não
  são versionadas).
- ERPs: `odoo/odoo@6f8e8e4` e `frappe/erpnext@d227589`, lidos pelo `scripts/erp.mjs` da skill `consulta-odoo`.
