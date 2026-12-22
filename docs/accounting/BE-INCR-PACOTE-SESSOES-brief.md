# BE-INCR-PACOTE-SESSOES — pacote por sessões: vender "10 escovas" e contar as visitas (BRIEF, servidor e tela)

> **Verdade:** o BRIEF está completo e sem fork pendente. O pacote por sessões é o **mesmo saldo em reais de hoje, com
> uma régua de sessões por cima**. O pacote em reais que já existe não muda em nenhum campo e não se converte (§3).
> **Risco:** falta o `executa`, e nada foi executado: as contas do §4 são no papel, sobre o código lido. Três PRs daqui
> só fecham depois do código da devolução de pacote (E1), que ainda é BRIEF em branch e pode mudar (§12).

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`4d5073b26`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** o salão cadastra um pacote "10 escovas por R$ 800,00", com a lista de serviços que ele cobre. A
  venda do pacote dá 10 sessões ao cliente. Cada sessão vale R$ 80,00: o preço pago dividido pelo número de sessões.
  Quando a conta não fecha, os centavos que sobram ficam na última sessão (R$ 100,00 em 3: 33,33, 33,33 e 33,34).
- **Como o operador usa:** na venda do serviço, marca "usar sessão do pacote". O preço do item vira o valor da sessão
  e o pagamento sai do pacote. A tela mostra "7 de 10 sessões".
- **O que continua igual:** validade, vencimento, devolução, cancelamento, imposto e nota seguem as regras já
  respondidas para o pacote em reais. Uso devolvido: a sessão volta ao pacote.
- **Quem já tem pacote em reais:** nada muda. O saldo, a validade e a tela ficam como estão. Pacote em reais não vira
  pacote por sessões; o salão cadastra um pacote novo.
- **O que vai ao contador, sem travar:** a conta do passivo (a mesma do pacote) e a nota da sessão pelo valor da
  sessão (§10).
- **Tamanho:** 5 PRs (dado e contrato; crédito e uso; vencimento, estorno e devolução; tela do catálogo e do saldo;
  tela do uso).

## Contexto

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`PACOTE-SESSOES`](../plano/nos/PACOTE-SESSOES.md), os sete itens da lista "O que este nó precisa entregar" |
| Autorização | Dono, chat, 22/12/2026, 6º questionário, à pergunta sobre o pacote por sessões (lacuna `L-20261222-145541-6cf6`): "Sim, na onda 2 (Recomendado)" — "Planejo depois da devolução e da venda parcelada, porque usa as duas. A sessão vale o preço do pacote dividido pelo número de sessões. O pacote em reais continua existindo." **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Insumos lidos | [`PRE-ADR-RECEITA-RECORRENTE`](../adr/PRE-ADR-RECEITA-RECORRENTE.md) §1, §3.2, §3.3, §3.6, §3.7, §7, §8.1, §10; [`BE-INCR-PACOTE-VALIDADE-brief.md`](BE-INCR-PACOTE-VALIDADE-brief.md); o código do §1; em branch, por `git show`: `BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md` (`origin/dev/brief-devolucao-pacote`, `c84c9544e`), `BE-INCR-PAGAMENTO-MISTO-brief.md` (`f5b7e0237`), `BE-INCR-ESTORNO-PAGAMENTO-brief.md` (`5b316de97`), `BE-INCR-COMISSAO-FUNCIONARIO-brief.md` (`402cac9fd`), `BE-INCR-REPASSE-PARCEIRO-brief.md` (`581439263`), `BE-INCR-ESTOQUE-COM-VALOR-brief.md` (`0312d7ae9`, sem ponto de contato) |
| Nós vizinhos | Consome: devolução de pacote (`E1-DEVOLUCAO`, BRIEF em branch), [[VENDA-PARCELADA]] (só pelo título do pacote não pago, que é do E1), [[PACOTE-VALIDADE]]. É consumido por: [[CONTRATOS-RECORRENTES]] (a peça de visitas) |

## 1. O que foi medido

Caminhos a partir de `server/src/`, salvo quando o caminho vem inteiro.

| # | Fato | Onde | Grau |
|---|---|---|---|
| M1 | O catálogo de pacotes é DynamicTable com `name`, `price`, `validityDays` e `active`. Não há quantidade nem lista de serviços | `features/dynamicTables/domain/presets/modules/finance/PackageCatalogModule.ts:15-45` | V |
| M2 | O saldo é Prisma: uma linha por cliente × pacote, em centavos, com **uma** validade. A chave única é `(userId, unitId, customerId, packageId)` | `server/prisma/schema.prisma:1195-1212` | V |
| M3 | Os movimentos só acrescentam. `kind` é texto livre e a chave única é `(userId, unitId, saleId, kind)`. O campo `saleId` já aceita chave que não é venda (`expiry:<saldo>:<dia>`) | `server/prisma/schema.prisma:1218-1233` | V |
| M4 | O crédito nasce na ponte, depois do commit da venda finalizada, pelo `totalAmount`, só para venda toda de pacote com **um** `packageId` e cliente | `features/accounting/services/bridges/SalePackageSoldBridge.ts:93-103, 141-154` | V |
| M5 | O crédito grava o movimento e o saldo na mesma transação; repetir é não fazer nada (movimento primeiro; `P2002` engolido) | `features/packages/services/PackageBalanceService.ts:75-121` | V |
| M6 | Usar o saldo é pagar uma venda com o meio `Package Balance` e um `packageId`, **pelo total da venda** | `features/sales/dtos/RegisterPaymentDto.ts:21-27`; `features/sales/services/RegisterPaymentService.ts:99-108` | V |
| M7 | Hoje a ordem é: confere o saldo (leitura), grava `Paid`, e **só depois** debita, em melhor esforço. O débito que falha fica para o reprocessamento | `RegisterPaymentService.ts:107, 125-130, 146-154, 179-203` | V |
| M8 | A venda finalizada é imutável; o pagamento escreve só cinco campos, por `isSystem` | `RegisterPaymentService.ts:110-130` | V |
| M9 | A receita do uso é a venda do serviço (D `1.1.2.01` / C `3.1`, pelo total). O pagamento com saldo lança D `2.1.1.01` / C `1.1.2.01`, pelo total | `features/accounting/domain/mappers/SaleSettledMapper.ts:38-44, 99-102`; `features/accounting/fixtures/ChartOfAccountsFixture.ts:34, 58, 90` | V |
| M10 | Nove pontos do servidor leem o texto `'Package Balance'`: DTO, serviço de pagamento, mapper, binding (`caixa-por-metodo:Package Balance`), interpretador do binding, três trechos do reprocessamento, recebimento fiscal e montagem da nota | `RegisterPaymentDto.ts:21`; `SaleSettledMapper.ts:43`; `features/accountingBinding/domain/fixtures/saleBinding.ts:124`; `features/accountingBinding/domain/interpreter/interpret.ts:364`; `jobs/accountingSyncReconcile.job.ts:1773, 2281`; `features/accounting/services/ReceitaFiscalRecebimentoService.ts:9`; `features/accounting/models/nfeMontagem.ts:52` | V |
| M11 | A guarda de desconto compara `unitPrice` com o `catalogUnitPrice` **do próprio item**. Nenhum código compara o item com a tabela de serviços | `features/dynamicTables/rules/plugins/sales/discountGuard.ts:20-21, 67-83`; `features/sales/services/SaleFiscalGuardService.ts:280`; busca por `catalogUnitPrice` em `server/src` | V |
| M12 | Uma venda não mistura produto, serviço e pacote. Venda de pacote tem um pacote só | `features/dynamicTables/rules/plugins/sales/saleItems.ts:141-170` | V |
| M13 | O item de serviço da variante "só serviços" não tem quantidade | `features/dynamicTables/domain/presets/modules/finance/SalesItemsServicesOnly.ts:4` | V |
| M14 | O vencimento baixa **todo** o resto do saldo numa transação e depois lança D `2.1.1.01` / C `3.4` | `PackageBalanceService.ts:187-227`; `ChartOfAccountsFixture.ts:98` | V |
| M15 | A comissão nasce na finalização, do valor `commission` digitado no item | `features/dynamicTables/rules/plugins/sales/commissions.ts:36-48` | V |
| M16 | Campo novo de preset só chega à tabela já instalada pelo `POST /api/dynamic-tables/sync-preset`, que só acrescenta | `features/dynamicTables/services/PresetSyncService.ts:26-40`; `routes/dynamic-tables.ts:31` | V |
| M17 | O motor tem campo do tipo `json` e regra declarativa `immutableAfter` | `features/dynamicTables/models/DynamicTable.model.ts:28, 95, 184` | V (o tipo) · I (se a regra cobre "sempre imutável") |
| M18 | As famílias `package-balances` e `sales` são "só dono" no portão de funcionário | `middleware/tenantMemberGate.ts:87, 94` | V |
| M19 | A tela de pagamento lista os saldos do cliente e manda `packageId` quando o meio é saldo de pacote | `my-app/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx:43-94` | V |
| M20 | O texto do aviso de validade fala em "saldo", não em reais | `features/packages/models/validityNotice.ts:36` | V |

**Do que está em branch (pode mudar).** E1: `residualOfSale` (FIFO), `reverseCreditFromSale` com desfecho `partial`,
`returnConsumption` (`debit_reversal`), `reverseExpiry` (`expiry_reversal`), evento `sale.package.refund` e título de
`originType = 'PACKAGE_USED'` (itens B1, B2, E1, G3, A1 e F2 do BRIEF do E1). `PAGAMENTO-MISTO`: saldo de pacote fica
no caminho antigo, sozinho e pelo total (§2.4 dele). Comissão e repasse: "o serviço prestado com saldo de pacote é item
de serviço comum" e segue o preço do item (linhas 84-85 e 96-97 dos BRIEFs).

## 2. Desenho

### 2.1 A ideia

O pacote por sessões **não é um segundo razão**. É o saldo em centavos de hoje (M2, M3) mais um **lote de sessões** por
compra. O lote guarda quantas sessões a compra deu, quanto ela custou e quais serviços cobre. O dinheiro continua em
`CustomerPackageBalance` e em `PackageBalanceMovement`. Por isso vencimento, devolução, antecipação de IBS e CBS, nota
e amarre com o passivo seguem lendo o que já leem.

| Peça | Onde | O que guarda |
|---|---|---|
| Catálogo | DynamicTable `packages` (M1), três campos novos | tipo do pacote, número de sessões, serviços cobertos |
| `PackageSessionLot` | Prisma, novo | uma linha por crédito de origem: sessões, valor, serviços, quanto já foi usado |
| `PackageSessionUse` | Prisma, novo | uma linha por sessão usada: lote, item de venda, valor em centavos |
| Saldo e movimentos | Prisma, **sem mudança de coluna** | o dinheiro, como hoje |

Costura: `Route → Controller → PackageSessionService → repositório → Prisma`, com policy. Nada entra em
`DynamicTableService`, `RuleContext` ou `RulePlugin` (Contrato §2.1). A venda de consumo é linha do motor, como hoje.

### 2.2 Quanto vale uma sessão

- `unitCents = floor(amountCents / sessionsTotal)`, gravado no lote no crédito. Nunca é recalculado.
- Valor do próximo uso do lote: se é a **última sessão restante** do lote, vale **tudo o que resta** no lote
  (`amountCents − consumedCents`); senão, vale `unitCents`.
- A regra não precisa de número de sessão. Depois de um estorno, a sessão devolvida volta a valer o que o lote tem.
  O lote sempre termina em zero centavos.
- `amountCents` é o `totalAmount` da venda do pacote, já com desconto. Vendeu 2 unidades de um pacote de 10 sessões:
  um lote de 20 sessões. O crédito recusa lote com `amountCents < sessionsTotal` (sessão abaixo de R$ 0,01).
- Lotes do mesmo cliente × pacote são gastos do mais antigo para o mais novo (a regra do F-E1D-5).
- O preço de tabela do serviço não entra na conta, nem na compra nem no uso. Mudou a tabela depois: a sessão vale o
  mesmo.

### 2.3 Vender o pacote

Nada muda no fluxo: venda só de pacote, um pacote, com cliente (M4, M12). Na ponte, depois do lançamento
`sale.package.sold`, o crédito lê o tipo no catálogo. Pacote `Sessions`: `creditFromSale` grava, **na mesma
transação**, o movimento `credit`, o saldo e o lote (com a cópia dos serviços). Repetir não faz nada (M5).

Crédito de quem não é venda (o ciclo do contrato): `creditFromOrigin` recebe a chave de quem chama e a grava no campo
`saleId` do movimento (M3). É o mesmo método, com outra porta. O contrato escolhe o `packageId` do saldo: uma chave por
ciclo e peça dá validade própria a cada ciclo; a mesma chave junta as validades (F-PV-2 a).

### 2.4 Usar uma sessão

1. **Cotação.** A tela pede `GET /api/package-balances/session-quote` e recebe o valor de cada sessão que o cliente
   quer usar, o lote e a validade. Não reserva nada.
2. **Venda.** A venda do serviço nasce pelo fluxo de hoje. Cada item de sessão leva `unitPrice` e `catalogUnitPrice`
   iguais ao valor cotado, sem desconto, e o campo novo `packageSessionPackageId`. A guarda de desconto passa (M11).
3. **Finaliza.** Como hoje: receita D `1.1.2.01` / C `3.1` pelo total; comissão pelo valor digitado (M15).
4. **Paga** com `Package Balance` e o `packageId`. Para pacote por sessões, a ordem muda (o passo que pode recusar
   vem antes do que não tem volta):

| Passo | O que faz | Pode recusar? |
|---|---|---|
| a. Leituras | venda `Finalized`, do tenant; todos os itens são de sessão daquele pacote; cabeçalho sem desconto | **sim**: 400 ou 404. Nada gravado |
| b. **Uma transação** | relê saldo e lotes; confere validade; para cada item, pega o lote mais antigo com sessão, confere serviço coberto e **valor igual ao do item**; grava `PackageSessionUse` (`PENDING`); soma `sessionsUsed` e `consumedCents` no lote por atualização condicional; grava o movimento `debit` da venda e baixa o saldo | **sim**: é a checagem que vale. Falhou, desfaz tudo |
| c. Grava `Paid` | a escrita `isSystem` de hoje (M8) | não |
| d. Depois do commit | liquidação `sale.settled` (D `2.1.1.01` / C `1.1.2.01`), como hoje; marca os usos `SETTLED` | não recusa para sempre: fica para o reprocessamento |

- **Duas baixas da última sessão ao mesmo tempo (duas vendas):** as duas passam no passo a. No b, a atualização
  condicional do lote (`sessionsTotal − sessionsUsed ≥ 1`) deixa passar uma. A outra recebe 409
  `PACKAGE_SESSION_UNAVAILABLE` e a venda dela continua `Finalized`, sem pagamento: o operador recebe por outro meio
  (não pode: ver `SALE_PRICED_BY_SESSION`) ou cancela a venda.
- **O mesmo pagamento duas vezes:** a chave única do uso (`saleItemId`) e a do movimento (`saleId`, `debit`) fazem a
  segunda chamada achar tudo gravado. Ela segue para o passo c, que já trata "já está paga" (M6).
- **Queda entre b e c:** a venda fica `Finalized` sem `Paid`, com o débito e os usos `PENDING`. O passe novo
  `reconcilePendingSessionUses` refaz o passo c e o d para uso `PENDING` com mais de 15 minutos. Enquanto isso, cancelar
  essa venda responde 409 `PACKAGE_SESSION_SETTLEMENT_PENDING`.
- **Queda no d:** é o caso de hoje. O reprocessamento lança a liquidação; o passe marca `SETTLED`. Se ela já foi lançada e o
  mês fechou, o `postEntry` confere o período (`PostingService.ts:386`) antes de procurar o
  lançamento já feito (`:398`): o passe acha a liquidação
  pela chave (`findEntryBySource`) e marca `SETTLED`. Senão a venda ficaria presa no 409.
- **Valor mudou entre a cotação e o pagamento:** só acontece quando a divisão não é exata e outra baixa do mesmo pacote
  passou no meio (a venda foi cotada a 33,33 e agora é a última, 33,34). O passo b responde 409
  `PACKAGE_SESSION_PRICE_CHANGED` com o valor certo. A venda finalizada não muda de preço (M8): o operador cancela e
  refaz. A tela cota de novo logo antes de finalizar, para encurtar a janela. Reservar a sessão na cotação está na
  caixa (`L-20261222-182117-5e13`).
- **Serviço fora do pacote:** 400 `PACKAGE_SESSION_SERVICE_NOT_COVERED`. O serviço vai em outra venda (§9).
- **Pacote por sessões pagando venda comum** (itens sem a marca): 400 `PACKAGE_SESSION_ONLY`. **Pacote em reais
  pagando item marcado:** 400 `PACKAGE_KIND_MISMATCH`. **Venda com item marcado e outro meio** (dinheiro, Pix, cartão,
  e a rota de pagamento por linha do `PAGAMENTO-MISTO`): 400 `SALE_PRICED_BY_SESSION`, "Esta venda tem preço de sessão
  de pacote. Pague com o pacote ou cancele a venda."
- **Mês fechado:** a receita e a liquidação seguem a regra de hoje das pontes (pendência com alerta). O saldo e a
  sessão já estão baixados; nada é desfeito.

### 2.5 Vencimento, estorno do uso e devolução

Cada caso reusa o método que já mexe no dinheiro e acrescenta o lote **na mesma transação** dele.

| Caso | Dinheiro (quem faz) | Lote (o que este BRIEF acrescenta) |
|---|---|---|
| Vencimento | `expireDue` baixa o resto e lança `3.4` (M14) | fecha todo lote aberto do saldo (`EXPIRED`), gravando as sessões e os centavos que sobraram e a chave do vencimento |
| Estorno do uso (a venda de consumo é devolvida) | E1, item E1: `returnConsumption` grava `debit_reversal` e soma ao saldo | o uso vira `REVERSED`; o lote **dele** recebe a sessão e os centavos de volta e reabre se estava `EXHAUSTED` |
| Devolução ou cancelamento da venda do pacote | E1, itens B1 e B2: `reverseCreditFromSale` com R | para saldo com lote, **R é lido do lote da venda** (`amountCents − consumedCents`), não da conta FIFO sobre o saldo; o lote fecha `RETURNED`. Lote sem sessão restante: `PACKAGE_FULLY_CONSUMED`, como no E1 |
| Pacote vencido que o operador decide devolver | E1, item G3: `reverseExpiry` | os lotes fechados por aquela chave de vencimento reabrem com o que tinham |
| Pacote não pago, usado em parte | E1, item F2: título de U = crédito − R | nenhum: U sai dos movimentos |
| Validade estendida por outro módulo | novo: `extendValidity`, só para frente e só em saldo não vencido | nenhum |

Por que R vem do lote: depois de um estorno de uso de um lote antigo já esgotado, a conta FIFO sobre o saldo daria o
valor devolvido ao lote mais novo. O lote sabe de onde o uso saiu.

**As respostas do pacote em reais valem iguais para o pacote por sessões.** O dono pediu, em 22/12/2026 (chat), para
tratar este ponto: "Aborda tbm", citando que "validade, devolução e nota continuam com uma regra só". A frase de
`executa` repete a confirmação. São elas: sessão devolvida volta ao pacote (F-E1D-10); pacote vencido, o operador decide caso a
caso (F-E1D-12); o valor usado é a soma do que foi baixado (F-E1D-11); uso devolvido de pacote já vencido volta com
prazo novo (F-E1D-13).

### 2.6 Imposto, nota e comissão

| Ponto | Regra | Fonte | Grau |
|---|---|---|---|
| ISS da sessão | a nota do uso sai pelo valor da venda de consumo, que é o valor da sessão | LC 116/2003, art. 7º, caput: "A base de cálculo do imposto é o preço do serviço" ([texto no acervo](https://github.com/ctresb/leis/blob/ae234474cd3e1e3f6e871eaa102aeb862ec17541/federal/leis-complementares/2003/lcp-116-2003-07-31.md); [fonte oficial](https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2003-07-31;116)) | V (a norma) · I (a aplicação ao pacote: P-PS-2) |
| IBS e CBS | antecipação no pagamento do pacote e acerto no uso, pelo que já existe; o movimento `debit` tem o valor da sessão | LC 214/2025, art. 10, §§ 4º e 5º, e art. 12, § 7º (dossiê [`e1-devolucao-pacote`](../../pesquisas-legais/e1-devolucao-pacote/relatorio.md), [D04]) | V (o dossiê) · I (sem mudança de código: item PS-2.8) |
| Nota do vencido | a mesma do pacote em reais, pelo valor vencido | `BE-INCR-PACOTE-VALIDADE-brief.md` | V |
| Comissão | pelo valor digitado no item, como hoje. O BRIEF da comissão calcula sobre o preço do item, que é o valor da sessão | M15; BRIEF da comissão, linhas 84-85 | V |
| Repasse ao parceiro | o uso é item de serviço comum e gera cota sobre o preço do item | BRIEF do repasse, linhas 96-97 | V |

Nenhuma norma nova foi baixada para o repositório. O dossiê desta sessão ficou fora do commit, com os links oficiais.

## 3. O pacote que já existe: campo a campo

Nenhum dado é migrado, convertido ou recalculado. A migração só cria duas tabelas vazias.

| Onde | Campo | Pacote em reais vendido antes | Pacote em reais vendido depois |
|---|---|---|---|
| Catálogo `packages` | `name`, `price`, `validityDays`, `active` | iguais | iguais |
| Catálogo | `packageKind` (novo) | ausente; ausente se lê como `Credit` | `Credit` (padrão) |
| Catálogo | `sessionCount`, `sessionServiceIds` (novos) | ausentes | ausentes |
| `CustomerPackageBalance` | todas as colunas (`balanceCents`, `expiresAt`, chave única) | iguais; **nenhuma coluna nova** | iguais |
| `PackageBalanceMovement` | todas as colunas e os `kind` de hoje | iguais | iguais |
| `PackageSessionLot`, `PackageSessionUse` | — | **nenhuma linha**: é isso que diz "pacote em reais" | nenhuma linha |
| `PackageValidityAcceptance` | todas | iguais | iguais |
| Venda | `paymentMethod`, `paidWithPackageId` | iguais | iguais |
| Item de venda | `packageSessionPackageId` (novo) | ausente | ausente |
| Pagamento com `Package Balance` | ordem dos passos (M7) | igual | igual: a ordem nova vale só para saldo com lote |

- **Um pacote do catálogo tem um tipo só, para sempre.** `packageKind` não muda depois de criado; linha antiga (sem o
  campo) é `Credit` e não vira `Sessions`: 400 `PACKAGE_KIND_IMMUTABLE`, "Cadastre um pacote novo por sessões." Assim
  um saldo nunca mistura reais livres com sessões.
- **Se a regra do catálogo for burlada** (escrita direta no banco): o crédito por sessões num saldo que tem valor e não
  tem lote é recusado com `PACKAGE_KIND_CONFLICT`, e a ponte deixa a pendência com alerta.
- **Unidade que ainda não rodou o `sync-preset`** (M16): o catálogo não mostra os campos novos; tudo é pacote em reais.
- **Reverter:** `git revert` de cada PR. As duas tabelas ficam, com as linhas gravadas. Depois de reverter o PR-1, um
  saldo que nasceu de pacote por sessões volta a ser gasto como reais pelo fluxo antigo, e o lote para de ser
  atualizado. Por isso, **com pacote por sessões já vendido em produção, o PR-1 não se reverte sozinho**: corrige-se
  para frente, ou desativa-se antes o pacote no catálogo e espera-se o saldo acabar.

## 4. Simulação: R$ 100,00 em 3 sessões

Pacote "3 escovas", R$ 100,00. `unitCents` = 3.333. Serviço de tabela R$ 40,00 (não entra na conta). Positivo = devedor.

**Venda e pagamento do pacote**

| Passo | Lançamento | Saldo do cliente | Sessões | `2.1.1.01` | `1.1.2.01` |
|---|---|---|---|---|---|
| Finaliza a venda (`sale.package.sold`) | D `1.1.2.01` 100,00 / C `2.1.1.01` 100,00 | 100,00 | 3 | −100,00 | 100,00 |
| Paga em **Pix** | D `1.1.1.01` 100,00 / C `1.1.2.01` 100,00 | 100,00 | 3 | −100,00 | 0 |
| ou em **dinheiro** | D `1.1.1.02` 100,00 / C `1.1.2.01` 100,00 | idem | idem | idem | 0 |
| ou no **cartão** | D `1.1.2.02` 100,00 / C `1.1.2.01` 100,00 | idem | idem | idem | 0 |

**Caminho A: usa, estorna um uso e usa tudo**

| Passo | Lançamentos | Saldo | Sessões | `2.1.1.01` | `3.1` | `3.2` |
|---|---|---|---|---|---|---|
| Uso 1 (33,33) | D `1.1.2.01` / C `3.1` 33,33; D `2.1.1.01` / C `1.1.2.01` 33,33 | 66,67 | 2 | −66,67 | 33,33 | 0 |
| Uso 2 (33,33) | os mesmos dois, 33,33 | 33,34 | 1 | −33,34 | 66,66 | 0 |
| Estorno do uso 2 | D `3.2` / C `1.1.2.01` 33,33; D `1.1.2.01` / C `2.1.1.01` 33,33 | 66,67 | 2 | −66,67 | 66,66 | 33,33 |
| Uso 3 (33,33; não é a última) | os mesmos dois, 33,33 | 33,34 | 1 | −33,34 | 99,99 | 33,33 |
| Uso 4 (última: leva o resto, **33,34**) | os mesmos dois, 33,34 | **0** | **0** | **0** | 133,33 | 33,33 |

Fecho: receita líquida `3.1 − 3.2` = 133,33 − 33,33 = **100,00**. Passivo 0. `1.1.2.01` 0. Caixa 100,00.

**Caminhos B a E, a partir de "pago, 1 uso" (saldo 66,67; 2 sessões; `2.1.1.01` −66,67; `3.1` 33,33)**

| # | Caso | Lançamentos | Saldo | Sessões | `2.1.1.01` | Fecho |
|---|---|---|---|---|---|---|
| B | Devolução do pacote (R = 66,67) | `sale.package.refund` D `2.1.1.01` / C `1.1.2.01` 66,67 | 0 | 0 | 0 | caixa 100,00 = receita 33,33 + devido ao cliente 66,67 (`1.1.2.01` credor; o reembolso é do `ESTORNO-PAGAMENTO`) |
| C | Vencimento | `sale.package.expired` D `2.1.1.01` / C `3.4` 66,67 | 0 | 0 | 0 | `3.1` 33,33 + `3.4` 66,67 = 100,00 |
| D | Vencido e o operador devolve | estorno do vencimento (`3.4` volta a 0; `2.1.1.01` −66,67; 2 sessões de volta) e depois o caso B | 0 | 0 | 0 | igual ao B; `3.4` = 0 |
| E | Estorno do único uso e devolução | estorno: `3.2` 33,33, saldo 100,00, 3 sessões; depois refund de 100,00 (ou estorno do `sale.package.sold`, se o E1 tratar como sem uso) | 0 | 0 | 0 | receita líquida 0; devido ao cliente 100,00 |

**Caminho F: pacote não pago, 1 uso, cancelado** (título do E1): refund 66,67; título de U = 33,33 (D `1.1.2.03` /
C `1.1.2.01`). `1.1.2.01` = 100,00 + 33,33 − 33,33 − 66,67 − 33,33 = **0**. `2.1.1.01` = 0. O cliente deve 33,33.

**Outras divisões** (teste unitário do PS-0.2): 800,00 ÷ 10 = 80,00 × 10. 100,00 ÷ 7 = 14,28 × 6 + 14,32. 0,05 ÷ 3 =
0,01 + 0,01 + 0,03. 0,02 ÷ 3 é recusado.

## 5. Contratos (esboço)

```prisma
model PackageSessionLot {
  id, userId, unitId                 // tenancy de dois níveis, como o saldo (M2)
  customerId     String              // linha do cliente no motor
  packageId      String              // chave do saldo (linha do catálogo ou chave de quem credita)
  originKey      String              // igual ao saleId do movimento credit (venda ou chave do chamador)
  sessionsTotal  Int                 // > 0
  sessionsUsed   Int      @default(0)
  amountCents    BigInt              // o crédito de origem
  unitCents      BigInt              // floor(amountCents / sessionsTotal)
  consumedCents  BigInt   @default(0)
  serviceIds     Json                // cópia dos serviços cobertos, no crédito
  status         String              // OPEN | EXHAUSTED | EXPIRED | RETURNED
  closedSessions Int?                // sessões que restavam ao fechar por EXPIRED (para reabrir)
  closedCents    BigInt?
  closedByKey    String?             // chave do movimento expiry ou reversal que fechou
  createdAt, updatedAt
  @@unique([userId, unitId, originKey])
  @@index([userId, unitId, customerId, packageId, createdAt])
}
model PackageSessionUse {
  id, userId, unitId, lotId
  saleId         String              // venda de consumo
  saleItemId     String
  serviceId      String
  valueCents     BigInt
  status         String              // PENDING | SETTLED | REVERSED
  createdAt, updatedAt
  @@unique([userId, unitId, saleItemId])
  @@index([userId, unitId, saleId])
  @@index([status, createdAt])
}
```

Sem `deletedAt`: são registro de dinheiro que só acrescenta, a mesma exceção dos movimentos (M3). Sem FK com cascata
para `User`, pela regra da trilha.

```ts
// catálogo `packages` (DynamicTable): campos novos
packageKind:       select ['Credit', 'Sessions'], padrão 'Credit', imutável depois de criado
sessionCount:      number inteiro, 1..999; obrigatório se Sessions; proibido se Credit
sessionServiceIds: json, lista de 1..50 ids de serviço, sem repetição; obrigatório se Sessions
// item de venda (variantes com serviceId): campo novo, opcional
packageSessionPackageId: string

const SessionQuoteQuerySchema = z.object({
  unitId: z.string().min(1), customerId: z.string().min(1), packageId: z.string().min(1),
  serviceIds: z.array(z.string().min(1)).min(1).max(20),          // um por sessão pedida
}).strict();
// resposta: { sessionsRemaining, sessionsTotal, expiresOn: string | null,
//             lines: [{ serviceId, lotId, valueCents }] }

// GET /api/package-balances ganha, por saldo (aditivo; ausente = pacote em reais):
// sessions?: { remaining: number, total: number, nextValueCents: number | null, serviceIds: string[] }

interface SessionCreditCommand {            // creditFromSale e creditFromOrigin
  customerId: string; packageId: string; originKey: string; amountCents: number;
  sessionsTotal: number; serviceIds: string[]; saleDate: string; validityDays: number | null;
}
interface ConsumeForSaleCommand {
  customerId: string; packageId: string; saleId: string;
  items: Array<{ saleItemId: string; serviceId: string; unitPriceCents: number }>;
}
// extendValidity(scope, customerId, packageId, newLastDay: 'YYYY-MM-DD'): só aumenta; saldo vencido → 400
```

`POST /api/sales/pay` não muda de forma: `Package Balance` + `packageId` (M6).

| Borda | Resposta |
|---|---|
| Dado antigo | Saldo sem lote é pacote em reais e segue o caminho de hoje. Catálogo sem `packageKind` é `Credit`. Item sem `packageSessionPackageId` é item comum |
| Repetição | Crédito: chave do movimento e `originKey` do lote. Uso: chave `saleItemId` e movimento `(saleId, debit)`. Vencimento, estorno e devolução: as chaves do E1 e de hoje. Cotação: só leitura |
| Concorrência | Duas vendas, última sessão: uma passa, a outra 409 `PACKAGE_SESSION_UNAVAILABLE`. Uso × vencimento: os dois releem saldo e lote dentro da transação; quem chega depois acha o lote fechado (409) ou o saldo vazio. Uso × devolução do pacote: o E1 toca a linha do saldo primeiro (item B2); o uso que perde responde 409 |
| Uso errado | Sem `packageId` → 400 (DTO de hoje). Saldo, cliente ou venda inexistente ou de outro dono → 404. Saldo vencido → 400 `PACKAGE_BALANCE_EXPIRED` (o erro de hoje). Serviço fora → 400 `PACKAGE_SESSION_SERVICE_NOT_COVERED`. Item com quantidade ≠ 1 → 400 `PACKAGE_SESSION_QUANTITY`. Venda com desconto no cabeçalho ou no item → 400 `PACKAGE_SESSION_DISCOUNT`. Valor diferente → 409 `PACKAGE_SESSION_PRICE_CHANGED`. Nenhum responde 401 |
| Quem pode | O dono da conta, pela policy do saldo (`canMutate`, `PackageBalancePolicy`). Rotas na família `package-balances`, que é só do dono (M18). **Nada abre ao funcionário** |
| Contagem | Sessões por lote; o lote não recomeça. Limites: 1 a 999 sessões por pacote, 1 a 50 serviços, até 20 sessões por venda |
| Limite que recusa × só impresso | Todos acima recusam. A conferência "soma dos lotes = saldo" (PS-2.7) só avisa |
| Efeito ao lado | Lote e uso: só `PackageSessionService`, dentro da transação de `PackageBalanceService`. Lançamentos: as pontes de hoje. Venda: o fluxo de hoje |
| Formato gravado | `originKey` = id da venda do pacote, ou a chave de quem credita. `closedByKey` = chave do movimento que fechou |

## 6. Checklist numerado (um commit por item, com o id no título)

**PR-0 — dado e contrato (nada muda para quem usa)**
- **PS-0.1** Migração aditiva: tabelas `PackageSessionLot` e `PackageSessionUse` do §5. Prólogo defensivo
  (`IF NOT EXISTS`): migração de SQLite não é transacional.
- **PS-0.2** `features/packages/models/sessionSplit.ts`, funções puras: `unitCentsOf(amountCents, sessionsTotal)` e
  `nextSessionValueCents(lot)` (§2.2). Recusa `amountCents < sessionsTotal`, valor não inteiro e acima de `MAX_CENTS`.
- **PS-0.3** Catálogo: os três campos no `PackageCatalogModule`. Regras, só com dado da própria tabela: `Sessions`
  exige `sessionCount` e `sessionServiceIds`; `Credit` os proíbe; `packageKind` é imutável (ausente = `Credit`). Use
  `immutableAfter` se a regra couber (M17); senão, um plugin de uma tabela só, registrado em `RuleRegistry.ts`.
- **PS-0.4** Item de venda: campo `packageSessionPackageId` nas variantes `SalesItemsMixed` e
  `SalesItemsServicesOnly`, opcional, só leitura depois de finalizada (segue a regra da venda).
- **PS-0.5** `IPackageSessionRepository` e `PackageSessionRepository` (criar lote, listar lotes abertos em ordem,
  atualização condicional do lote, criar e achar uso, listar usos `PENDING` antigos), com `tx` propagado em todo método
  de escrita; `PackageSessionPolicy`; registro na factory.
- **PS-0.6** DTOs Zod `.strict()` do §5 e o snapshot de shape (`__dto-shapes__.json`), inserindo só o novo.

**PR-1 — crédito e uso (depois do PR-0)**
- **PS-1.1** `loadPackageSessionSpec(userId, packageId)` em `bridges/saleItems.ts` (lê tipo, sessões e serviços do
  catálogo; molde `loadPackageValidityDays`). `SalePackageSoldBridge` passa o resultado ao crédito. Sessões do lote =
  `sessionCount` × soma das quantidades dos itens de pacote da venda.
- **PS-1.2** `PackageBalanceService.creditFromSale` aceita a parte de sessões e grava o lote na transação do crédito
  (M5). `creditFromOrigin` (chave do chamador). Saldo com valor e sem lote → `PACKAGE_KIND_CONFLICT`.
- **PS-1.3** `PackageSessionService.consumeForSale` (passo b do §2.4), numa transação, com a validade relida dentro
  dela.
- **PS-1.4** `RegisterPaymentService`: saldo com lote usa o PS-1.3 **antes** de gravar `Paid` e pula o
  `assertSufficient`; o débito depois do commit vira repetição sem efeito. As quatro recusas de tipo do §2.4. A função
  `assertNotSessionPriced(itens, meio)` fica exportada, para a rota de pagamento por linha do `PAGAMENTO-MISTO`.
- **PS-1.5** Passe `reconcilePendingSessionUses` no `accountingSyncReconcile.job.ts`: uso `PENDING` com mais de 15
  minutos → refaz `Paid` e a liquidação, marca `SETTLED`. Venda que não está `Finalized` → pendência
  `PACKAGE_SESSION_USE_ORPHAN`, com alerta. No máximo 200 usos por rodada.
- **PS-1.6** `SalesCancellationService.transition`: venda com uso `PENDING` → 409
  `PACKAGE_SESSION_SETTLEMENT_PENDING`, antes de mudar o status.
- **PS-1.7** Rota `GET /api/package-balances/session-quote` (Route → Controller → Service), e o bloco `sessions` em
  `GET /api/package-balances`. Doc em `routes/docs/`, snapshot de shape e a contagem do `openapi-paths.test.ts`.

**PR-2 — vencimento, estorno do uso e devolução (depois do PR-1; os itens PS-2.3 a 2.6 e o 2.9 esperam o E1 na `main`)**
- **PS-2.1** `expireDue` fecha os lotes abertos do saldo na mesma transação (§2.5).
- **PS-2.2** `PackageBalanceService.extendValidity` (§5), com teste de "só para frente".
- **PS-2.3** `returnConsumption` (E1): usos da venda viram `REVERSED` e o lote de cada um recebe sessão e centavos.
- **PS-2.4** `residualOfSale` e `reverseCreditFromSale` (E1): saldo com lote lê R do lote da venda e o fecha
  `RETURNED`.
- **PS-2.5** `reverseExpiry` (E1): reabre os lotes daquela chave.
- **PS-2.6** Teste de ponta do pacote não pago e usado em parte (E1, item F2), com o caminho F do §4. Sem código novo
  esperado.
- **PS-2.7** Conferência que só avisa, no molde de `reconcilePackageBalanceVsLiability`: para saldo com lote,
  `Σ (amountCents − consumedCents)` dos lotes `OPEN` = `balanceCents`.
- **PS-2.8** Teste da antecipação de IBS e CBS com o caminho A do §4: a soma dos acertos usa 33,33, 33,33, 33,33 e
  33,34. Sem código novo esperado; se o teste falhar, o conserto entra neste item.
- **PS-2.9** Teste gêmeo da **regra única**: a mesma sequência (uma compra; uso; uso devolvido; vencimento; saldo vencido
  devolvido; devolução do pacote), com os mesmos valores, roda num pacote em reais e num por sessões. O resultado tem de
  ser igual (critério 25). Serve de trava: quem mudar validade, devolução ou nota de um tipo só quebra o teste.

**PR-3 — tela do catálogo e do saldo (depois do PR-1)**
- **PS-3.1** Formulário do pacote: tipo, número de sessões e escolha dos serviços (lista com busca). Tipo travado na
  edição.
- **PS-3.2** Venda do pacote por sessões: o resumo mostra "10 sessões de R$ 80,00" (ou "2 de R$ 33,33 e 1 de
  R$ 33,34") e os serviços. O aviso de validade usa o texto de hoje (M20).
- **PS-3.3** Saldos do cliente: "7 de 10 sessões", valor da próxima, validade e serviços. Pacote em reais como hoje.
- **PS-3.4** Textos em pt e en no namespace de finanças; estados vazio, carregando, erro com "tentar de novo" e sem
  permissão.

**PR-4 — tela do uso (depois do PR-3)**
- **PS-4.1** Criação de venda: no item de serviço coberto, a opção "usar sessão do pacote". Marcada, o preço vem da
  cotação e trava. A tela cota de novo antes de finalizar e avisa se mudou.
- **PS-4.2** Pagamento: venda com item de sessão abre com o pacote escolhido e os outros meios desligados, com o
  motivo.
- **PS-4.3** Mensagens das recusas do §2.4, cada código com texto próprio e a ação seguinte.
- **PS-4.4** Detalhe da venda: "paga com 1 sessão do pacote X"; baixa em conclusão mostra "aguardando lançamento".
- **PS-4.5** 375 px e só teclado nas três telas tocadas.

**Gates que o diff aciona:** `npx tsc --noEmit` em `server/` e `my-app/`; `npm run check:arch`; snapshot de shape;
contagem de rotas do OpenAPI; paridade i18n pt e en; nenhum `eventType` de auditoria novo previsto (se nascer, entra
na allowlist de `auditCanonical.ts` na mesma mudança).

## 7. Testes-guarda que falhariam hoje

| Teste | Hoje | Depois |
|---|---|---|
| T-1 catálogo aceita `packageKind = Sessions` com 3 sessões | o campo é removido pelo schema | grava |
| T-2 venda de pacote de 100,00 em 3 sessões cria lote | não existe lote | 1 lote, `unitCents` 3.333 |
| T-3 três usos somam 100,00 | o 3º uso de 33,34 passa por acaso; não há contagem | 33,33 + 33,33 + 33,34, lote `EXHAUSTED` |
| T-4 duas vendas pagando a última sessão ao mesmo tempo | as duas ficam `Paid` e um débito falha depois (M7) | uma `Paid`, a outra 409 |
| T-5 serviço fora do pacote | paga, se o saldo cobre | 400 |
| T-6 vencimento com 2 sessões | baixa o saldo; não há sessão | lote `EXPIRED` com 2 sessões e 66,67 |

## Critérios de aceite (DoR)

Pacote de exemplo: "3 escovas", R$ 100,00, cobre o serviço Escova. Cliente com a venda do pacote finalizada.

1. **Dado** o catálogo, **quando** o dono cria um pacote `Sessions` com 3 sessões e o serviço Escova, **então** a
   linha grava os três campos — *Verificação:* `*.integration.test.ts`
2. **Dado** a venda finalizada de 1 unidade desse pacote, **quando** a ponte roda, **então** existem 1 movimento
   `credit` de 10.000, saldo 10.000 e 1 lote com `sessionsTotal` 3 e `unitCents` 3.333 — *Verificação:*
   `*.integration.test.ts`
3. **Dado** o lote novo, **quando** o cliente usa 3 sessões em 3 vendas, **então** os valores são 3.333, 3.333 e 3.334,
   o saldo é 0, o lote é `EXHAUSTED` e `2.1.1.01` do pacote é 0 — *Verificação:* `*.acceptance.test.ts`
4. **Dado** 2 sessões usadas, **quando** o uso 2 é devolvido e o cliente usa mais duas, **então** a sequência do
   caminho A do §4 se repete centavo a centavo e `3.1 − 3.2` = 10.000 — *Verificação:* `*.acceptance.test.ts`
5. **Dado** 1 sessão usada e a venda do pacote paga, **quando** o pacote é devolvido, **então** R = 6.667, o
   lançamento `sale.package.refund` é de 6.667, o lote é `RETURNED` e o saldo é 0 — *Verificação:*
   `*.acceptance.test.ts`
6. **Dado** 1 sessão usada e a validade passada, **quando** o vencimento roda, **então** o movimento `expiry` é de
   6.667, o lançamento credita `3.4` em 6.667 e o lote fecha `EXPIRED` com 2 sessões — *Verificação:*
   `*.integration.test.ts`
7. **Dado** o lote vencido do critério 6, **quando** o operador devolve com "devolver saldo vencido" e motivo,
   **então** o lote reabre com 2 sessões e 6.667 e fecha `RETURNED`, e `3.4` volta a 0 — *Verificação:*
   `*.integration.test.ts`
8. **Dado** o pacote não pago com 1 sessão usada, **quando** a venda do pacote é cancelada, **então** nasce um título
   de 3.333 e `1.1.2.01` da venda é 0 — *Verificação:* `*.acceptance.test.ts`
9. **Dado** uma venda de 2 unidades do pacote por 180,00 (com desconto), **quando** a ponte roda, **então** o lote tem
   6 sessões de 3.000 — *Verificação:* `*.integration.test.ts`
10. **Dado** dois lotes abertos do mesmo cliente e pacote (100,00 em 3 e 90,00 em 3), **quando** ele usa 4 sessões,
    **então** saem 3.333, 3.333, 3.334 do primeiro e 3.000 do segundo — *Verificação:* `*.integration.test.ts`
11. **Dado** o crédito por `creditFromOrigin` com a chave `ciclo-1:peca-2`, **quando** a mesma chamada se repete,
    **então** existe 1 movimento e 1 lote — *Verificação:* `*.test.ts`
12. **Dado** um saldo com validade em 31/03, **quando** `extendValidity` recebe 30/04 e depois 15/04, **então** a
    validade é 30/04 nas duas leituras — *Verificação:* `*.test.ts`
13. **Dado** 1 sessão restante e duas vendas finalizadas cotadas para ela, **quando** as duas pagam ao mesmo tempo,
    **então** uma fica `Paid`, a outra recebe 409 `PACKAGE_SESSION_UNAVAILABLE`, há 1 uso, 1 movimento `debit` e o
    saldo é 0 — *Verificação:* `*.integration.test.ts` (duas chamadas em `Promise.all`)
14. **Dado** uma venda de sessão já paga, **quando** o pagamento é enviado de novo, **então** a resposta é a venda
    paga, com 1 uso e 1 movimento `debit` — *Verificação:* `*.integration.test.ts`
15. **Dado** uma queda depois da transação do uso e antes de `Paid`, **quando** o passe roda 15 minutos depois,
    **então** a venda fica `Paid`, a liquidação é lançada uma vez e o uso vira `SETTLED` — *Verificação:*
    `*.integration.test.ts`
16. **Dado** uma venda com uso `PENDING`, **quando** o operador a cancela, **então** recebe 409
    `PACKAGE_SESSION_SETTLEMENT_PENDING` e a venda não muda — *Verificação:* `*.integration.test.ts`
17. **Dado** uma venda de Hidratação marcada como sessão do pacote de Escova, **quando** paga, **então** recebe 400
    `PACKAGE_SESSION_SERVICE_NOT_COVERED`, sem uso e sem débito — *Verificação:* `*.integration.test.ts`
18. **Dado** uma venda cotada a 33,33 e outra baixa que deixou só a última sessão (33,34), **quando** paga, **então**
    recebe 409 `PACKAGE_SESSION_PRICE_CHANGED` com `expectedCents` 3.334, sem uso e sem débito — *Verificação:*
    `*.integration.test.ts`
19. **Dado** uma venda com item de sessão, **quando** o operador paga em Pix, **então** recebe 400
    `SALE_PRICED_BY_SESSION`; **e dado** uma venda comum, **quando** paga com pacote por sessões, **então** recebe 400
    `PACKAGE_SESSION_ONLY` — *Verificação:* `*.integration.test.ts`
20. **Dado** o saldo vencido, **quando** o cliente tenta usar a sessão, **então** recebe 400
    `PACKAGE_BALANCE_EXPIRED` — *Verificação:* `*.integration.test.ts`
21. **Dado** um pacote do catálogo criado antes (sem `packageKind`), **quando** alguém o edita para `Sessions`,
    **então** recebe 400 `PACKAGE_KIND_IMMUTABLE`; **e dado** um saldo em reais antigo, **quando** paga uma venda
    comum, **então** os passos e os lançamentos são os de hoje — *Verificação:* `*.integration.test.ts`
22. **Dado** um pacote de 0,02 em 3 sessões, **quando** o crédito roda, **então** é recusado e nada é gravado —
    *Verificação:* `*.test.ts`
23. **Dado** um saldo de outra unidade do mesmo dono, **quando** a cotação ou o pagamento o citam, **então** a
    resposta é 404 — *Verificação:* `*.integration.test.ts`
24. **Dado** um funcionário, **quando** chama a cotação, **então** o portão responde 403 `MEMBER_ROUTE_NOT_ENABLED` (`tenantMemberGate.ts:131`) — *Verificação:*
    `*.integration.test.ts`
25. **Dado** um pacote em reais e um por sessões, do mesmo preço e com uma compra cada, **quando** os dois passam pela
    sequência do PS-2.9 com os mesmos valores, **então** saem iguais: contas, débitos, créditos e centavos de cada
    lançamento, data de validade, valor devolvido, acertos de IBS e CBS e valor da nota de cada uso; a única diferença é
    a contagem de sessões — *Verificação:* `*.integration.test.ts` (PR-2)
26. **Dado** um uso `PENDING` cuja liquidação já foi lançada (falha injetada antes do `SETTLED`) e o mês fechado em seguida,
    **quando** o passe roda, **então** o uso fica `SETTLED`, com uma liquidação só, e cancelar a venda não responde
    `PACKAGE_SESSION_SETTLEMENT_PENDING` — *Verificação:* `*.integration.test.ts`

- [ ] Catálogo sem nenhum pacote: a lista mostra o estado vazio com o botão de criar — *Verificação:* `vitest`
- [ ] Saldos: carregando; erro com "tentar de novo"; sem permissão sem dado — *Verificação:* `vitest`
- [ ] Marcar "usar sessão" trava o preço no valor cotado; desmarcar devolve o de tabela — *Verificação:* `vitest`
- [ ] Cada código de recusa do §2.4 mostra o seu texto em pt e em en — *Verificação:* `vitest`
- [ ] Telas de catálogo, saldo e uso a 375 px, sem rolagem horizontal, e o percurso inteiro com Tab, Shift+Tab, Enter
  e Esc — *Verificação:* `vitest` e roteiro de Playwright
- [ ] **Não funcional:** `GET /api/package-balances` com o bloco `sessions` responde com p95 ≤ 500 ms no servidor, com
  50 mil lançamentos no tenant e 200 saldos (alvo "Desempenho, lista" do destino §14), medido em 20 chamadas —
  *Verificação:* `*.integration.test.ts` com tenant semeado
- [ ] **Não funcional:** o pagamento de uma sessão faz no máximo 1 transação de escrita no saldo, e o passe trata no
  máximo 200 usos por rodada — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- O plano recorrente e o seu ciclo (`CONTRATOS-RECORRENTES`). Aqui só nascem `creditFromOrigin` e `extendValidity`.
- Pacote que mistura sessões e crédito em reais. Converter pacote em reais em sessões.
- Venda de pacote parcelada em títulos e pagamento parcial de venda com pacote (`L-20261222-164537-9ec4`).
- Sessão junto com outro meio na mesma venda. Reservar a sessão na cotação (`L-20261222-182117-5e13`).
- Comissão da sessão por preço de tabela ou valor fixo (`L-20261222-182117-2696`).
- Reembolso em dinheiro (`ESTORNO-PAGAMENTO`) e crédito do cliente (`PAGAMENTO-MISTO`).
- Abrir o uso de sessão ao funcionário. Transferir sessão a outro cliente.
- Mudar a ordem "paga e depois debita" do pacote em reais (M7).

## 8. Fases: o que a revisão da noite deve conseguir provar

| Fase | Itens | Comportamento e comando | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | PS-0.1 a 0.6 | a divisão fecha: `npx jest src/features/packages/models --selectProjects unit`; catálogo aceita e trava o tipo: integração do catálogo com `--runInBand` | nenhuma tabela existente muda de coluna; pacote antigo lê como `Credit` | sessão curta; fecha aqui |
| **PR-1** | PS-1.1 a 1.7 | critérios 2, 3, 9 a 11, 13 a 19 e 21 a 24: `npx jest src/features/packages src/features/sales --selectProjects integration --runInBand` | checagem e escrita do uso na mesma transação; `Paid` nunca sem débito em saldo com lote; pagamento do pacote em reais sem diff de lançamento; `Σ lotes = saldo` | **handoff no fim do PS-1.4**; PS-1.5 a 1.7 em sessão nova |
| **PR-2** | PS-2.1 a 2.9 | critérios 4 a 8, 12, 20 e 25; caminhos A a F do §4 com `2.1.1.01` = 0 | R lido do lote; lote nunca com `consumedCents > amountCents` nem `sessionsUsed > sessionsTotal`; vencimento e devolução do pacote em reais sem diff | handoff depois do PS-2.2 se o E1 não estiver na `main` |
| **PR-3** | PS-3.1 a 3.4 | checklist de tela do catálogo e do saldo: `npx vitest run <pasta>` | pacote em reais aparece como hoje | sessão curta |
| **PR-4** | PS-4.1 a 4.5 | checklist do uso e 375 px | venda sem item de sessão não muda | sessão curta |

Todos saem da `main` e voltam para ela. Nenhum pede `integration/*`: o PR-0 não muda comportamento, e o PR-1 só age em
saldo com lote, que só nasce depois dele.

### Fichas

| Campo | PR-0 | PR-1 | PR-2 | PR-3 | PR-4 |
|---|---|---|---|---|---|
| Branch | `dev/ps-0-dado` | `dev/ps-1-credito-uso` | `dev/ps-2-vencer-devolver` | `dev/ps-3-tela-catalogo` | `dev/ps-4-tela-uso` |
| Destino | `main` | `main` | `main` | `main` | `main` |
| Sobreposição | `schema.prisma` e presets de venda (VP PR-0, PM PR-0) | `RegisterPaymentService` e reconcile (VP PR-1, PM PR-1); `SalePackageSoldBridge` (E1 PR-B) | `PackageBalanceService` e reconcile (E1 PR-B, PR-E, PR-G) | `finance_view.json` (lote da onda 1) | `SaleActionModals` (PM PR-6, E1 PR-D) |
| Dependências | nenhuma | PR-0 | PR-1; E1 PR-B, PR-E, PR-G e PR-F na `main` para PS-2.3 a 2.6 | PR-1 | PR-3 |
| Tamanho | cerca de 14 arquivos, 650 linhas | 15 arquivos, cerca de 800 linhas | cerca de 12 arquivos, 700 linhas | cerca de 10 arquivos, 600 linhas | cerca de 11 arquivos, 650 linhas |
| Aprovação | revisor (migração em dinheiro) | revisor (dinheiro) | revisor (dinheiro e lei) | verde | verde |
| Depois de pronto | rodar a migração; `sync-preset` de `packages` e dos itens de venda; nada visível | pacote por sessões vende e baixa pela API | vence, estorna e devolve | o salão cadastra e vê as sessões | o operador baixa a sessão na venda |
| Se der errado | `git revert`; tabelas ficam vazias | antes da 1ª venda: `git revert`. Depois: corrigir para frente (§3) | `git revert`; lote para de acompanhar vencimento e devolução, o dinheiro segue certo | `git revert` | `git revert` |

## 9. Forks

**Nenhum fork novo pendente.**

### 9.1 Respondido pela consulta — `RESPONDIDO — D-2026-12-03-ODOO`

**Dúvida:** uma sessão do pacote pode ser usada em serviço que não está no pacote (troca de serviço)?
**Fonte:** Odoo.
**Regra adotada (D-2026-12-03-ODOO):** não. O direito comprado fica preso ao que foi vendido; depois da primeira
entrega, o item não troca. Outro serviço é outra venda. O grupo de serviços é definido antes, no cadastro.
**Sem resposta:** nenhuma.
**Contexto (não é regra):** o Odoo Community não tem pacote de sessões, agenda nem assinatura; na árvore só há os
ícones (`odoo/addons/base/static/img/icons/appointment.png`, `sale_subscription.png`).
**Opções configuráveis:** o prêmio de fidelidade aceita um produto ou uma etiqueta de produtos (grupo).
**Onde vi:** `odoo/odoo@b90af5a0c942d287e7a59a7ef7b86421650f2e39` (20.0) —
`addons/sale/models/sale_order_line.py:1701-1713` (`_compute_product_updatable`: a linha com quantidade entregue ou
faturada não troca de produto) e `:1916-1919` (a recusa na escrita); `addons/loyalty/models/loyalty_reward.py:117-127,
233-239` (prêmio por produto ou por etiqueta).
**Busca negativa:** `arvore` com `session.?pack|prepaid|punch|voucher|subscription|appointment`: 112 de 52.478
caminhos, todos de lista de e-mail, localização, imagem ou ícone; nenhum modelo.
**Configurações e ligações varridas:** não varri `res_config_settings` nem `views/` da venda: a regra adotada está no
modelo e a recusa vale na escrita, por qualquer tela.
**Não olhei:** `sale_loyalty` e `pos_loyalty` no uso do prêmio; ERPNext (o Odoo respondeu).
**No Luminaris:** tradução declarada: "pacote de N sessões" foi lido como linha de pedido de serviço com quantidade
pedida N e quantidade entregue. O lote guarda a cópia dos serviços na compra; mudar a lista no catálogo vale para
compra nova. O nó tem autorização só para planejar.

### 9.2 O que não foi à consulta, e por quê

- Valor da sessão quando a tabela muda: já é fala do dono ("o preço do pacote dividido pelo número de sessões").
- Sessão devolvida, pacote vencido, valor usado: já respondidos para o pacote (F-E1D-10 a 13); §2.5.
- Conta do passivo, nota e imposto: contábil e fiscal; §10.

## 10. Pendente de validação externa (perguntas ao contador)

Nenhuma trava o checklist. Cada uma tem a leitura adotada e o que muda.

| # | Pergunta exata | Leitura adotada | O que muda se ele disser o contrário |
|---|---|---|---|
| P-PS-1 | O valor recebido por pacote de sessões fica na mesma conta do pacote em reais (`2.1.1.01 Pacotes Pré-pagos`), ou pede conta própria? | A mesma conta: é adiantamento de cliente por serviço a prestar, nos dois casos | Conta nova no plano e uma constante no mapper do pagamento e no do vencimento; os lotes dizem quais saldos mover |
| P-PS-2 | A nota do serviço prestado com sessão sai pelo valor da sessão (preço do pacote ÷ sessões), sem desconto destacado, mesmo com a tabela do dia diferente? | Sim: a base é o preço do serviço (LC 116/2003, art. 7º), e o preço contratado é o da sessão | O item passa a sair com o preço de tabela e desconto incondicional até o valor da sessão; se a sessão valer mais que a tabela, falta resposta |
| P-PS-3 | Sessão não usada e vencida vira receita de não uso (`3.4`) na data do vencimento, como o saldo em reais? | Sim (herda a resposta do pacote com validade) | Muda o lançamento do vencimento para os dois tipos, num ponto só |
| P-PS-4 | No Simples, a receita da sessão entra no uso e no vencimento, como o pacote hoje? (é a P-RR-10 do PRE-ADR) | Sim | A linha de receita fiscal passa a nascer na venda do pacote |

## 11. Insumos ausentes, e o que não foi verificado

- **Nada foi executado.** Nenhum teste, nenhuma migração, nenhuma tela.
- **Os BRIEFs do E1, da venda parcelada e do pagamento misto estão em branch.** Os nomes `residualOfSale`,
  `returnConsumption`, `reverseExpiry` e os itens citados podem mudar até o código entrar. O PR-2 relê o que entrou.
- **`immutableAfter`** (M17): não li se a regra declarativa cobre "imutável desde a criação". O PS-0.3 decide entre
  ela e o plugin de uma tabela.
- **Como a tela edita campo `json`** no formulário genérico do catálogo: não li. O PS-3.1 traz controle próprio.
- **`SalesCreateModal.tsx` e `SaleItemsManager.tsx`:** li só os nomes e o tamanho. O PS-4.1 começa lendo onde o preço
  do item é montado.
- **A emissão da NFS-e do uso** e a **antecipação de IBS e CBS** não foram relidas linha a linha: o desenho se apoia
  em "a venda de consumo é uma venda de serviço comum" (M9) e no dossiê do E1. O PS-2.8 prova a antecipação.
- **Volume em produção:** não sei quantos saldos em reais existem. O desenho não depende do número.

## 12. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. **Régua por cima do saldo em reais**, e não um segundo razão de sessões. Vencimento, devolução, antecipação e
   amarre seguem lendo centavos (§2.1).
2. **Sem meio de pagamento novo.** O PRE-ADR §3.3, item 3 (corrigido em 22/12), pedia o meio "sessão" com D `2.1.1.01` / C `1.1.2.01` pelo
   valor da sessão. O lançamento é esse mesmo; o meio gravado continua `Package Balance`, porque nove leitores
   dependem do texto (M10) e um meio novo pede recompilar o binding de cada unidade.
3. **A venda de consumo vale o valor da sessão**, com `unitPrice` = `catalogUnitPrice`, sem desconto (M11). A nota
   mostra o preço contratado (P-PS-2).
4. **O uso é o pagamento**, e não um comando que cria a venda. O operador segue o fluxo de venda que já conhece;
   agenda e comissão não mudam. Custo: a corrida do centavo (§2.4), na caixa.
5. **No saldo com lote, o débito vem antes de `Paid`**, na mesma transação da contagem. O pacote em reais fica como
   está (M7).
6. **A última sessão restante leva o que sobra no lote.** Vale depois de estorno, sem numerar sessões.
7. **Tipo do pacote imutável no catálogo**, para um saldo nunca misturar reais e sessões.
8. **Validade no saldo**, com a junção já ratificada (F-PV-2 a). O lote não tem validade própria; quem quer validade
   por crédito usa uma chave de saldo por crédito (§2.3).
9. **Uma sessão por item de serviço**, quantidade 1 (M13). Várias sessões na visita são vários itens.
10. **Lote mais antigo primeiro**, e R da devolução lido do lote.
11. **Passivo em `2.1.1.01`** (P-PS-1) e comissão pelo preço do item, como o BRIEF da comissão já diz.
12. **Rotas na família `package-balances`**: só o dono. Nada abre ao funcionário.
13. **Venda de pacote por sessões parcelada continua recusada**, como todo pacote na venda a prazo.

## 13. Achados fora de escopo (na caixa)

- `L-20261222-182117-2696` — comissão da sessão por preço de tabela ou valor fixo (o plano recorrente promete).
- `L-20261222-182117-5e13` — reservar a sessão na cotação, para acabar com a corrida do centavo.
- Já existia: `L-20261222-164537-9ec4` — pacote com outro meio e pagamento parcial de venda com pacote.

## 14. Dependências de merge

- PR-0 daqui · antes do PR-1 · sem as tabelas, o crédito não compila.
- VP PR-0 e PM PR-0 (`schema.prisma`, presets de venda) · antes ou depois do PR-0, nunca junto · mesmo arquivo de
  schema e de preset; quem entra depois refaz a base.
- PM PR-1 (`RegisterPaymentService` passa a delegar) · antes ou depois do PR-1, nunca junto · a guarda
  `assertNotSessionPriced` tem de ficar antes da delegação; se o PM entrar depois, ele a chama na rota por linha.
- E1 PR-B, PR-E, PR-G e PR-F · antes dos itens PS-2.3 a 2.6 · sem eles não há `returnConsumption`, R parcial,
  `reverseExpiry` nem título do usado. Os itens PS-2.1, 2.2, 2.7 e 2.8 não esperam.
- PR-1 · antes do BRIEF de `CONTRATOS-RECORRENTES` virar código · a peça de visitas chama `creditFromOrigin`.
- `sync-preset` de `packages` e dos itens de venda · logo depois do PR-0, por unidade · sem ele a unidade não vê o
  pacote por sessões (não quebra nada).

## 15. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/migrations/**`, `server/src/features/packages/models/sessionSplit.ts`, `server/src/features/packages/repositories/**`, `server/src/features/packages/policies/**`, `server/src/features/packages/dtos/**`, `server/src/features/dynamicTables/domain/presets/modules/finance/PackageCatalogModule.ts`, `server/src/features/dynamicTables/domain/presets/modules/finance/SalesItemsMixed.ts`, `server/src/features/dynamicTables/domain/presets/modules/finance/SalesItemsServicesOnly.ts`, `server/src/features/dynamicTables/rules/plugins/PackageCatalogPlugin.ts` |
| PR-1 | `server/src/features/packages/services/**`, `server/src/features/sales/services/RegisterPaymentService.ts`, `server/src/features/sales/services/SalesCancellationService.ts`, `server/src/features/accounting/services/bridges/SalePackageSoldBridge.ts`, `server/src/features/accounting/services/bridges/saleItems.ts`, `server/src/controllers/packageBalanceController.ts`, `server/src/routes/packageBalances.ts`, `server/src/routes/docs/**` |
| PR-2 | `server/src/features/packages/services/**`, `server/src/features/accounting/models/ibsCbsAntecipacao.ts` (só se o PS-2.8 falhar) |
| PR-3 | `my-app/features/dashboard/category-views/finance/components/packages/**` (pasta nova), `my-app/lib/services/packageBalances.service.ts`, `my-app/public/locales/**/finance_view.json` |
| PR-4 | `my-app/features/dashboard/category-views/finance/components/sales/**`, `my-app/lib/services/sales.service.ts`, `my-app/public/locales/**/finance_view.json` |

**Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`,
`server/src/features/dynamicTables/rules/RuleRegistry.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`,
`server/src/lib/errors.ts`.

## 16. Frase de `executa`

> "executa o BE-INCR-PACOTE-SESSOES. Confirmo que as respostas do pacote em reais valem para o pacote por sessões:
> sessão devolvida volta ao pacote; pacote vencido, o operador decide; o usado é o que foi baixado; uso devolvido de
> pacote vencido volta com prazo novo. Confirmo que o uso continua gravado como saldo de pacote, sem meio novo."

## 17. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: o dono pediu vender sessões com o valor "preço ÷ sessões" e manter o
   pacote em reais. O §3 mostra que o pacote em reais não muda; o §4 fecha em zero.
2. **Grau de cada afirmação:** tabela do §1 e colunas "Grau" do §2.6; o que é de branch está marcado como tal.
3. **Caso adversarial tentado:** estorno de um uso de lote antigo já esgotado, com lote novo aberto. A conta FIFO sobre
   o saldo daria o valor ao lote errado; por isso R passou a sair do lote (§2.5). Segundo caso: duas vendas cotadas
   antes da última sessão; virou a recusa `PACKAGE_SESSION_PRICE_CHANGED` e a lacuna `5e13`.
4. **Checagem que teria falhado:** a busca por `'Package Balance'` (M10). Com um meio novo, o reprocessamento do
   consumo (`accountingSyncReconcile.job.ts:1773, 2281`) não acharia a venda paga com sessão, e o vencimento passaria
   por cima de um débito pendente.
5. **Verdade e risco nas duas primeiras linhas:** sim, no topo.

## Fontes

- Código: os arquivos e linhas do §1, lidos em `4d5073b26`.
- Dono: `D-2026-12-22-RESPOSTAS-DOS-BRIEFS` (6º e 7º questionários), citado no nó.
- Lei: LC 116/2003, art. 7º (acervo `ctresb/leis@ae234474`, texto compilado, cópia de 13/10/2026, sem alerta);
  LC 214/2025, art. 10, §§ 4º e 5º, e art. 12, § 7º, pelo dossiê `pesquisas-legais/e1-devolucao-pacote` (o acervo só
  tem a republicação; fonte oficial: `https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2025-01-16;214`).
- Odoo: `odoo/odoo@b90af5a0c942d287e7a59a7ef7b86421650f2e39`, ramo 20.0.
