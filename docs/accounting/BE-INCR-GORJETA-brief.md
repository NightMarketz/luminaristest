# BE-INCR-GORJETA — gorjeta do cliente, do recebimento ao repasse (BRIEF, servidor e tela)

> **Verdade:** o BRIEF está completo para planejar. Os 4 forks novos (§8) foram decididos em (a) pela sessão
> coordenadora, por delegação do dono. Há 6 perguntas novas ao contador, cada uma com o comportamento seguro até a resposta.
> **Risco:** nenhum vizinho tem código (`SalePayment`, fechamento do repasse, agenda do cartão, contestação e ponte da
> folha só existem em BRIEF). A gorjeta do empregado fica no passivo `2.1.1.03` até a ponte da folha existir; a baixa
> até lá é lançamento manual do contador (§2.7). E falta o `executa`.

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`f8ad2dffb`) · **I** = inferido, ou lido em BRIEF de branch · **A** = assumido.

## Resumo para o dono

- **O que entrega:** o operador digita a gorjeta ao receber, ou depois, e diz para quem é. O valor não entra no total
  da venda, nem na nota, nem na comissão. Fica guardado numa conta de "gorjetas a repassar". O funcionário recebe pela
  folha. O parceiro recebe no fechamento do repasse, num título próprio, sem misturar com a cota.
- **O que o dono já decidiu:** "Só a que o cliente dá (Recomendado)" (8º questionário): repasse inteiro, o salão paga a
  taxa do cartão e os encargos. E "Só serviço" (F-VM-1): saldo de pacote não paga gorjeta.
- **Decidido pela sessão, por delegação sua (§8):** na venda devolvida, a gorjeta fica retida e o operador decide, com
  "devolver" já marcado; crédito do cliente não paga gorjeta; a gorjeta do parceiro não abate dívida dele; qualquer
  profissional do cadastro pode receber.
- **Começa desligada.** Cada unidade liga a gorjeta. Desligar é o modo de voltar atrás.
- **Tamanho:** 9 PRs (contrato; registrar; desfazer e reter; folha; parceiro; cartão; contestação; duas telas).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`GORJETA-TAXA-SERVICO`](../plano/nos/GORJETA-TAXA-SERVICO.md), lista "O que o BRIEF tem de cobrir" (7 itens) |
| Autorização | Dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)"; 8º questionário: "Só a que o cliente dá (Recomendado)". Campo `autorizacao` do nó: "Cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Forks herdados | F-RR-7 (a) e F-RR-8 (a) ([`PRE-ADR-RECEITA-RECORRENTE`](../adr/PRE-ADR-RECEITA-RECORRENTE.md) §6; cédula [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]]). F-VM-1 "Só serviço" (dono, 22/12). De branch: F-PM-1 (a) contas fixas; F-RP-1 parceiro sem CNPJ; F-CA-1 (b) cartão |
| Insumos lidos | PRE-ADR §1, §4 a §8, §10 a §13; [`BE-INCR-PAGAMENTO-MISTO-brief.md`](BE-INCR-PAGAMENTO-MISTO-brief.md) (nesta base); os BRIEFs `VENDA-MISTA` (`156f22a86`), `VENDA-BALCAO` (`749a17617`), `ESTORNO-PAGAMENTO` (`5b316de97`), `DEVOLUCAO-POR-ITEM` (`d804bcc40`), `COMISSAO-FUNCIONARIO` (`e57635fb2`), `REPASSE-PARCEIRO` (`bca521e3a`), `CONC-ADQUIRENTE` (`176b88152`) e `TESOURARIA` (`a42c13eb1`), por `git show origin/dev/brief-*`; `BE-INCR-DP-PONTE-RAZAO-brief.md:240-256`; dossiês [`gorjeta`](../../pesquisas-legais/gorjeta/relatorio.md) e [`receita-recorrente-gorjeta`](../../pesquisas-legais/receita-recorrente-gorjeta/relatorio.md); o código da §1 |
| Nós vizinhos | Consome: [[PAGAMENTO-MISTO]] (lote de pagamento, trava da venda), `COMISSAO-FUNCIONARIO` (molde da folha), `REPASSE-PARCEIRO` (fechamento), `TESOURARIA` (pagar título), `CONC-ADQUIRENTE` (agenda), [[ESTORNO-PAGAMENTO]] (contestação), `PES-4` (folha). Ninguém o consome |

**Divergências do PRE-ADR (passo 1 da skill).** Três, todas de desenho, nenhuma muda fala do dono:
(1) a chave do `SaleTip` deixa de ser "venda e profissional" (§5.3 de lá) e passa a ser "venda, lote e linha": o cliente
pode dar gorjeta ao mesmo profissional em dois pagamentos. (2) Os estados `PAYROLL_SENT | PAYABLE_CREATED | PAID_OUT`
viram dois campos (§2.3): o empregado não tem "fecho" por gorjeta, tem competência. (3) "Estornada junto" na devolução
virou o fork F-GJ-1: o Odoo deixa a escolha com o operador.

## 1. O que foi medido (22/12/2026, `f8ad2dffb`)

Caminhos a partir de `server/src/`, salvo quando o caminho vem inteiro.

| # | Fato | Onde | Grau |
|---|---|---|---|
| G1 | Não há gorjeta no servidor: `gorjeta`, `caixinha`, `gratuity`, `tipAmount`, `tip` e `tips` (palavra inteira) não aparecem em `.ts` fora de teste nem no schema | `grep -rniE` em `server/src` e `server/prisma/schema.prisma`: zero arquivos | V (o front, só pelo PRE-ADR, M3: I) |
| G2 | **Nenhum vizinho tem código.** `SalePayment`, `SaleSettlement`, `PartnerPayout`, `CardReceivable`, `PaymentDispute` e `SaleCommission` não existem em `server/src` nem no schema | `grep -rln`: vazio | V |
| G3 | `2.1.1.03` está livre: fora dos documentos deste tema, só o BRIEF do pagamento misto a cita, como reserva. O plano tem duas listas a atualizar | `git grep "2\.1\.1\.03"`; os 8 BRIEFs vizinhos; `origin/dev/{brief,pre-adr,e1}*`; `features/accounting/fixtures/ChartOfAccountsFixture.ts:57-58, 164` | V |
| G4 | O profissional do item é `responsibleEmployeeId`, lido como `employeeRef`. É o mesmo id do contrato de parceria (`profissionalContactId`) | `features/accounting/services/bridges/saleItems.ts:253-269`; `server/prisma/schema.prisma:3508-3534` | V |
| G5 | "Contrato em efeito" por unidade, profissional e dia já existe | `features/accounting/services/SimplesEntradasService.ts:149` | V |
| G6 | A folha tem `COMISSAO` (natureza 1207), informada em valor. Não tem rubrica de gorjeta. Rubrica nova pede três lugares: catálogo, unidade e função de cálculo | `features/dp/models/rubricas/catalogo.ts:134-140`; `features/dp/models/lancamento.ts:18-24`; `features/dp/models/folha/rubricaCalculo.ts:59` | V |
| G7 | O lançamento informado exige valor maior que zero, categoria da rubrica e competência dentro do vínculo | `features/dp/models/lancamento.ts:51-66` | V |
| G8 | `DpLancamento` não tem chave única; tem `origem` e `moduloKey` | `server/prisma/schema.prisma:4278-4296` | V |
| G9 | **A ponte da folha para o razão não é código.** O BRIEF dela manda todo provento de empregado para despesa de salários e tem um teste que reprova rubrica sem papel | `ls features/dp/paises/br` (só `legalParameters`); `docs/accounting/BE-INCR-DP-PONTE-RAZAO-brief.md:243-249` | V |
| G10 | O DP lê o cadastro por porta declarada nele; o inverso é proibido | `features/dp/ports/EmployeeRowLookup.ts:1-12` | V |
| G11 | As famílias `sales` e `dp` são "só dono" para o funcionário | `middleware/tenantMemberGate.ts:62-98` | V |
| G12 | O reprocessamento tem um molde por passe, com bandeja de pendência | `jobs/accountingSyncReconcile.job.ts:226, 884` | V |
| G13 | Título a pagar "sem reconhecimento" só existe para imposto retido | `features/accounting/services/PayableService.ts:783, 887` | V |
| G14 | O amarre do PDV tem um mapa fechado de origens | `features/accounting/services/TieOutDiagnosticService.ts:41-52` | V |
| G15 | Do pagamento misto: lote de 1 a 10 linhas com `idempotencyKey`; trava `SaleSettlement`; lançamento por linha com contas fixas; cancelar e devolver fecham a trava antes do status; `tips` hoje é recusado pelo schema | `BE-INCR-PAGAMENTO-MISTO-brief.md` §2.2, §2.3, §2.8, §2.10, §4 | I (BRIEF, sem código) |
| G16 | Do repasse: fechamento numa transação, com `seq` por parceiro; título `PARTNER_SHARE` sem reconhecimento; total ≤ 0 recusa; parceiro sem CNPJ recusa | BRIEF `REPASSE-PARCEIRO` §2.7, §4 | I |
| G17 | Da comissão: soma por vínculo e competência regravada num `DpLancamento` `MODULO`; trava por competência corrente | BRIEF `COMISSAO-FUNCIONARIO` §2.6, §2.7 | I |
| G18 | Do cartão: a agenda nasce da linha de pagamento; partida de outro nó na conta do cartão vira `ADJUSTMENT` por um passe que lê três nomes de lançamento | BRIEF `CONC-ADQUIRENTE` §2.3, §2.6 | I |
| G19 | Da contestação: alvo de três tipos, reserva no alvo, abertura D `1.1.2.04` / C conta de saída | BRIEF `ESTORNO-PAGAMENTO` §2.1, §2.4 | I |
| G20 | Do caixa físico: o esperado é o saldo da conta no razão; a sessão não soma vendas | BRIEF `TESOURARIA` §2.4 | I |

**Lei** (dossiê [`gorjeta`](../../pesquisas-legais/gorjeta/relatorio.md), D01 a D07; o resto no dossiê anterior).

| # | Regra | Fonte | Grau |
|---|---|---|---|
| L1 | Gorjeta espontânea é remuneração do empregado. Rateio e retenção da Lei 13.419 não estão no texto vigente | CLT, art. 457, caput e § 3º [D01] | V |
| L2 | Entra na base do INSS e do FGTS | Lei 8.212, arts. 22, I, e 28, I [D05]; Lei 8.036, art. 15 [D02] | V |
| L3 | Não é base de aviso-prévio, adicional noturno, hora extra e repouso semanal | TST, Súmula 354 [D07] | I (cópia de 15/10, não reconferida no TST) |
| L4 | O empregador não desconta do salário, salvo adiantamento, lei ou contrato coletivo | CLT, art. 462 [D01] | V |
| L5 | A carteira leva a estimativa da gorjeta. Convenção coletiva pode dispor sobre gorjeta | CLT, arts. 29, § 1º, e 611-A, IX [D01] | V |
| L6 | Verbas rescisórias em até dez dias do término | CLT, art. 477, § 6º [D01] | V |
| L7 | A Lei 12.592 não fala de gorjeta. Compensação civil pede dívidas líquidas e vencidas | Lei 12.592 [D06]; CC, arts. 368 e 369 [D04] | V |
| L8 | eSocial: natureza 1209, "repassadas pelo empregador"; a 1208 é a paga direto pelo cliente | Tabela 03, S-1.3 (dossiê `brief-pes4-f0-f1`, D10, linhas 258-260) | V |
| L9 | Simples em 2027: só entra na receita bruta a gorjeta **não** repassada inteira. IBS/CBS, ISS e parceiro: leituras do PRE-ADR §4 e §10 | dossiê `receita-recorrente-gorjeta` | I (não relido) |

A regra do Simples de 2026 (toda gorjeta na receita bruta) não é implementada: o produto entra em uso em 2027.

**ERP** (`consulta-odoo`; só produto). `odoo/odoo` `20.0` = `b90af5a`.

| Pergunta | Odoo | Onde vi | No Luminaris |
|---|---|---|---|
| A gorjeta volta sozinha no reembolso? | **Não.** A gorjeta é linha do pedido. O reembolso é linha a linha, e a linha de gorjeta é reembolsável como qualquer outra | `static/src/app/models/pos_order_line.js:336-338, 380-382`; `screens/ticket_screen/ticket_screen.js:254-257, 303-321` | F-GJ-1 (§8). O PRE-ADR dizia "estornada junto" |
| Gorjeta depois do pagamento? | Sim, é opção (`set_tip_after_payment`, desligada no modelo) | `models/pos_config.py:157`; `ticket_screen.js:1064-1103` | adotado: gorjeta avulsa (§2.2) |
| Uma gorjeta por pedido? | Sim: `setTip` troca o valor da única linha | `services/pos_store.js:1115-1128` | não adotado: aqui é por profissional (o Odoo não liga gorjeta a pessoa; PRE-ADR §5.5) |

**Não olhei:** os meios de pagamento aceitos para a linha de gorjeta, o `pos_restaurant` e o ERPNext (o PRE-ADR já o
varreu sem achar gorjeta). O ramo `20.0` andou desde o PRE-ADR (`6f8e8e4`) e hoje tem uma "linha de taxa de serviço"
(`pos_order_line.js:458-462`); isso só interessa à lacuna `L-20261222-153217-9ba6`, fora deste nó.

## 2. Desenho

### 2.1 Peças

1. **`SaleTip`** (Prisma): uma linha por recebimento e profissional. Só acrescenta; desfazer é estado mais estorno.
2. **Conta `2.1.1.03 Gorjetas a Repassar`** (passivo). Nasce aqui, no PR-0. Código provisório até a P-RR-7.
3. **`SaleTipSettings`** (Prisma, uma linha por unidade): liga e desliga e até três percentuais sugeridos. É escolha do
   dono, então **não** vai em `AccountingScopeSettings` (governado pelo contador).
4. **`SaleTipPayrollPost`** (Prisma): a trava de banco da soma que vai à folha, por vínculo e competência (G8).
5. **Rubrica `GORJETA`** no catálogo do DP (natureza 1209, L8), informada em valor.
6. **Costura:** rota → controller → `SaleTipService` → repositório → Prisma, com policy. Nada entra em
   `DynamicTableService`, `RuleContext` ou `RulePlugin` (Contrato §2.1). A venda não ganha campo.
7. **Fronteira:** dinheiro de terceiro com repasse, folha e razão. A lei desenha igual para todos e pede atomicidade
   → Prisma (STOP do `CLAUDE.md` raiz).

### 2.2 Registrar: dois caminhos, uma regra

A gorjeta **não entra** no total da venda, não passa por `1.1.2.01` e não mexe no `paidCents` da trava.

**Caminho A — junto do pagamento.** O lote de `POST /api/sales/:saleId/payments` ganha a lista opcional `tips[]`.
Cada gorjeta aponta uma linha do lote (`paymentLineNo`) e herda dela o meio, os dados do cartão e o dia.

**Caminho B — avulsa.** `POST /api/sales/:saleId/tips`, com meio próprio. Serve à venda paga com saldo de pacote, à
venda a prazo, à venda antiga e ao cliente que volta para deixar a gorjeta.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | unidade com gorjeta ligada; venda existe, é do tenant e está `Finalized`; cada profissional existe e está vivo no cadastro; meio permitido; no dinheiro, entregue = aplicado + excedente + gorjetas + troco; período de `receivedAt` aberto | **sim**: 400, 404. Nada gravado |
| 2. Uma transação | (a) mesma chave já gravada → devolve o que existe, sem efeito; (b) lê a trava da venda: `CLOSING` ou `CLOSED` → 409 `TIP_SALE_CLOSED`; (c) cria as linhas `PENDING`, com `payoutCompetencia`; (d) auditoria. No caminho A é a **mesma transação** do passo 2 do pagamento: ou gravam pagamento e gorjeta, ou nada | **sim**: é a checagem que vale |
| 3. Depois do commit | um `postEntry` por linha (`sale.tip` / id da linha): **D conta do meio / C `2.1.1.03`** | não recusa para sempre: o que falhar fica `PENDING` |
| 4. Fecho | grava `entryId`, `PENDING → POSTED` (condicional) e chama a soma da folha (§2.5) | não |

- **Meio → conta** (as mesmas do pagamento, fixas no serviço, F-PM-1 a): dinheiro `1.1.1.02`, Pix `1.1.1.01`, cartão
  de débito e de crédito `1.1.2.02`. **`Package Balance` nunca** (F-VM-1). `Customer Credit` também não (F-GJ-2 a).
- **Quem pode receber:** F-GJ-4. Sem profissional, o pedido é recusado (400). Não existe gorjeta "da equipe".
- **Rateio entre dois ou mais:** o operador informa o valor de cada um (até 5 por pedido). A tela oferece "dividir
  igual": `splitTipEvenly(total, n)` dá a parte inteira a todos e distribui o resto de 1 em 1 centavo, do primeiro em
  diante. O servidor não rateia: soma o que recebeu.
- **O mesmo profissional duas vezes no mesmo pedido:** 400 `TIP_DUPLICATE_PROFESSIONAL`.
- **Pedido repetido:** a chave do lote devolve as mesmas linhas. No caminho A a chave é a do pagamento.
- **Queda entre o 2 e o 4:** o passe novo `reconcileSaleTips` relança toda linha `PENDING` (lançamento único por
  `sourceType` e `sourceId`).
- **A retomada procura antes de lançar.** O `postEntry` confere o período (`PostingService.ts:386`) antes de procurar o
  lançamento já feito (`:398`). Por isso o passe procura pela chave (`findEntryBySource`) antes de
  lançar e de novo se o período recusar: achou, marca `POSTED`, mesmo com o mês fechado (molde
  `PayableService.ts:1553-1570`). "Sem lançamento" é sempre "procurei pela chave e não há", nunca "linha sem `entryId`".
- **Mês fecha entre o 1 e o 3, sem lançamento:** a linha fica `PENDING`, vai à bandeja com alerta e a tela mostra "aguardando
  lançamento". Ninguém muda a data sozinho.
- **Venda devolvida ao mesmo tempo:** a devolução fecha a trava antes do status (misto §2.8); a gorjeta que chegar
  depois recebe 409. Venda sem trava (antiga, pacote, a prazo): a gorjeta entra e o passe a retém (§2.4).
- **`payoutCompetencia`** = o mês mais tarde entre o de `receivedAt` e o de hoje, no fuso da unidade. Gorjeta com data
  retroativa nunca muda folha de mês que já virou.
- **Valor:** maior que zero, até `MAX_CENTS`. Gorjeta acima de 30% do total da venda pede confirmação na tela; o
  servidor não recusa.

### 2.3 Estados

| Campo | Valores | Quem move |
|---|---|---|
| `status` (vida no razão) | `PENDING → POSTED → REVERSING → REVERSED`; `POSTED → CHARGED_BACK` | `SaleTipService`; o passe retoma `PENDING` e `REVERSING` |
| `payoutState` (repasse) | `OPEN ⇄ HELD`; `OPEN → PARTNER_CLOSED → OPEN` (fechamento desfeito) | serviço, guarda da venda, fechamento do repasse |

**Destino**, calculado na leitura, nunca digitado: contrato de parceria em efeito na unidade, para o profissional, no
dia de `receivedAt` (G5) → **parceiro**. Senão, trabalhador do DP com `employeeRef` igual e algum vínculo de categoria
101 ou 103 → **empregado** (se nenhum vínculo cruza a competência, a soma acusa `FORA_DO_VINCULO`, §2.5). Senão →
**sem vínculo**. Os dois ao mesmo tempo: vale o contrato (mesma regra do repasse, §2.1 de lá).

**"Já repassada"** (é o que impede desfazer): parceiro, `PARTNER_CLOSED`; empregado, `payoutCompetencia` anterior ao
mês corrente (mesma trava da comissão, G17). A conferência e a troca de estado ficam na mesma transação.

### 2.4 Desfazer, reter e liberar

**Desfazer** — `POST /api/sales/:saleId/tips/:tipId/reverse`, com `kind` (`ENTRY_ERROR` ou `RETURNED_TO_CUSTOMER`) e motivo.

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Leituras | linha `PENDING` ou `POSTED`; período de hoje aberto | sim |
| 2. Uma transação | confere "já repassada" (§2.3) e contestação aberta; troca `POSTED → REVERSING` (condicional); auditoria | sim: 400 `TIP_ALREADY_PASSED_ON`, 409 `TIP_UNDER_DISPUTE`. Nada muda |
| 3. Depois do commit | `reverseEntry` com data de hoje (idempotente): D `2.1.1.03` / C conta do meio. Procura pela chave: linha sem lançamento pula, `PENDING` com lançamento estorna | não |
| 4. Fecho | `REVERSING → REVERSED`; refaz a soma da folha | não |

A intenção fica gravada antes do estorno (molde `driveCancelling`, `PayableService.ts:974`); o passe retoma. O dinheiro
volta **pelo meio em que entrou** (regra do estorno, §2.7 de lá). O sistema não move dinheiro: registra.

**Reter.** Quando a venda fica **toda** devolvida ou é cancelada, as gorjetas `OPEN` dela passam a `HELD`, na transação
em que a guarda fecha a trava. Quando uma contestação da gorjeta abre, idem. Gorjeta `HELD` não entra em folha nem em
fechamento. O passe `reconcileSaleTips` retém o que escapou (venda `Returned` ou `Cancelled` com gorjeta `OPEN`).
Devolução de parte da venda não retém nada.

**Liberar** — `POST .../tips/:tipId/release`: `HELD → OPEN`, com motivo; `payoutCompetencia` passa ao mês corrente.
O que a tela propõe ao operador na devolução é o F-GJ-1.

**Gorjeta já repassada e o cliente recebe de volta** (devolução ou contestação perdida): nada é descontado de ninguém
(L4). O sistema grava a pendência `TIP_PASSED_ON_AND_CLAIMED` e não lança. É a pergunta P-GJ-1.

### 2.5 Empregado: a soma vai à folha

O DP declara a porta `GorjetaDoMesPort` (molde G10). O `lib/factory.ts` a implementa sobre o repositório de `SaleTip`.
O DP não importa `features/sales`.

| # | Passo | Se cair depois deste passo |
|---|---|---|
| 1 | `DpGorjetaService.sincronizar(dono, competências)` soma as gorjetas `POSTED`, `OPEN`, de destino empregado, por vínculo e `payoutCompetencia` | nada escrito |
| 2 | Numa transação: grava a soma em `SaleTipPayrollPost` (chave única por vínculo e competência; quem perde a chave lê e segue) e regrava o `DpLancamento` `GORJETA`, `origem = MODULO`, `moduloKey = 'GORJETA'`: cria, atualiza ou apaga (soma zero) | não há meio passo: é uma transação |
| 3 | Audita pelos eventos `dp.lancamento.*` que já existem | o passe refaz a soma inteira; nunca soma em cima |

- **Quando roda:** no fecho do registro e do desfazer, e no passe. Sempre para o mês corrente e o anterior.
- **Mês anterior com diferença** (soma que falhou na virada): grava e abre a pendência `TIP_PAYROLL_LATE`. Não some.
- **Sem vínculo:** nada é lançado; pendência `TIP_RECIPIENT_UNCLASSIFIED`. A cada passe a `payoutCompetencia` dessas
  gorjetas anda para o mês corrente. Parada há mais de uma competência: o alerta cita a pergunta P-GJ-6.
- **Mais de um vínculo vivo, sem desempate pela unidade:** pendência `VINCULO_AMBIGUO`; nada lançado.
- **Desligado antes do repasse:** a competência cruza o vínculo → entra na folha do mês da saída. Competência depois
  do término → o lançamento é recusado pelo DP (G7); pendência `FORA_DO_VINCULO`: pagar em rescisão complementar (L6).
- **Já existe `GORJETA` manual no mesmo vínculo e mês:** o `MODULO` é gravado e a pendência
  `LANCAMENTO_DUPLICADO_COM_VENDA` aparece (molde `lancamento.ts:75-80`).
- **Encargos:** são da casa (fala do dono). A folha calcula sobre a rubrica; este BRIEF não calcula.

### 2.6 Parceiro: junto da cota, em título próprio

No fechamento do repasse (`PartnerPayoutService`, G16), dentro da **mesma transação**:

1. a prévia passa a trazer as gorjetas `POSTED`, `OPEN`, de destino parceiro, com `receivedAt` até a data de corte;
2. a confirmação troca essas linhas para `PARTNER_CLOSED` (condicional, contando as linhas: número diferente → 409
   `PARTNER_PAYOUT_STALE`) e cria um **segundo título**: `origin = 'PARTNER_TIP'`, `liabilityAccountId` = `2.1.1.03`,
   documento `GORJETA-<closingId>`, sem lançamento de reconhecimento (a dívida já está no razão);
3. pagar o título debita `2.1.1.03`, pelo contas a pagar, com conta da tesouraria e alçada, como o título da cota.

- **Não há `postEntry` no fechamento**, então não há queda entre passos.
- **Só gorjeta, sem cota a pagar:** o fechamento sai só com o título da gorjeta. `PARTNER_PAYOUT_NOTHING_DUE` passa a
  valer quando a cota é ≤ 0 **e** não há gorjeta.
- **Cota negativa e gorjeta a receber:** F-GJ-3.
- **Parceiro sem CNPJ:** o fechamento recusa (F-RP-1); a gorjeta espera junto, no passivo.
- **Desfazer o fechamento:** as gorjetas voltam a `OPEN` e o título é cancelado, na transação do desfazer.
- **Parceiro que saiu:** contrato encerrado não impede fechar o que é dele (regra do repasse).

### 2.7 O razão do empregado, enquanto a ponte da folha não existe

O PRE-ADR prevê D `2.1.1.03` / C salários a pagar na folha. Essa ponte é só BRIEF (G9) e mandaria a `GORJETA` para
despesa. Até ela existir com o papel novo (§12, lista dos vizinhos), **a baixa do passivo do empregado é lançamento
manual do contador**. A tela de repasses mostra, por competência, quanto foi à folha. O amarre da §3 separa o que não
é dele em "outra origem". Isso foi à caixa (`L-20261222-193216-73ab`).

### 2.8 Cartão e contestação

- **Agenda** (PR-5, depende do `CONC-ADQUIRENTE`): cada gorjeta em cartão ganha linhas `kind = 'TIP'` na agenda, com a
  maquininha, a bandeira, as parcelas e o NSU gravados no `SaleTip` (copiados da linha de pagamento no caminho A). A
  taxa incide sobre a gorjeta e é despesa da casa (`4.6`): `2.1.1.03` não diminui. O extrato casa pelo NSU somando
  pagamento e gorjeta. Desfazer gorjeta com linha da agenda já liquidada → 409 `TIP_HAS_CARD_SETTLEMENT`. Até o PR-5,
  a gorjeta em cartão aparece em "sem agenda" na tela do cartão: visível, não silenciosa.
- **Contestação** (PR-6, depende do [[ESTORNO-PAGAMENTO]]): alvo novo `SALE_TIP` (gorjeta `POSTED` em Pix ou cartão),
  com reserva em `SaleTip.reservedCents`. Abrir retém a gorjeta. Ganhar libera. Perder: gorjeta ainda `HELD` → lança
  `sale.tip.chargeback`: D `2.1.1.03` / C `1.1.2.04`, e a linha vai a `CHARGED_BACK`; gorjeta já repassada → a perda
  segue a regra do estorno (`4.8`) e nasce a pendência da §2.4. A tela da contestação de um pagamento avisa quando ele
  veio com gorjeta.

### 2.9 Imposto, nota e comprovante

- **Nota:** não muda. A gorjeta não entra em item nem em `detPag` (leitura adotada das P-RR-1 e P-RR-2).
- **Comissão e cota-parte:** não mudam. As duas leem o total da venda (F-RR-8 a).
- **Simples, IBS/CBS, ISS:** nenhuma apuração lê `SaleTip` (leituras das P-RR-1 a P-RR-3). Se o contador disser o
  contrário, muda a apuração, não o dado.
- **Comprovante** (`VENDA-BALCAO` §2.6): ganha a linha "Gorjeta", depois do total, com a frase "não compõe o valor da
  nota".

### 2.10 Permissão, unidade e tela

- Rotas na família `sales`, só dono (G11). **Nada abre ao funcionário.** Erro de negócio é 400, 404 ou 409, nunca 401.
- A gorjeta é da unidade da venda. O vínculo do DP pode ser de outra unidade do mesmo dono.
- **Tela de pagamento** (PR-7): bloco "Gorjeta" no `SalePaymentPanel` (misto, PM-6.1), só em unidade ligada.
  Profissionais dos itens já sugeridos; botões dos percentuais; "dividir igual"; em que linha de pagamento ela entra.
  No painel da venda: lista das gorjetas com estado, "Adicionar gorjeta" (avulsa), "Desfazer" e "Liberar".
- **Tela de repasses** (PR-8): "Gorjetas" em Vendas, por profissional e mês: a pagar na folha, a pagar ao parceiro, sem
  vínculo, retidas e pendências. A prévia do fechamento do parceiro mostra as gorjetas em bloco separado da cota.
- Quatro estados em tudo que lê do servidor (vazio, carregando, erro com "tentar de novo", sem permissão); 375 px sem
  rolagem horizontal; tudo pelo teclado; textos em `pt` e `en` no mesmo PR.

## 3. Simulação dos lançamentos

Venda de serviço de R$ 100,00, gorjeta de R$ 10,00. Antes: `sale.finalized` D `1.1.2.01` 100,00 / C `3.1` 100,00.

| # | Caso | Lançamentos | `2.1.1.03` |
|---|---|---|---|
| T1 | Pix de 110,00, junto | `sale.payment`: D `1.1.1.01` 100,00 / C `1.1.2.01` 100,00 · `sale.tip`: D `1.1.1.01` 10,00 / C `2.1.1.03` 10,00 | 10,00 |
| T2 | Dinheiro, entrega 120,00 | D `1.1.1.02` 100,00 / C `1.1.2.01` 100,00 · D `1.1.1.02` 10,00 / C `2.1.1.03` 10,00. Na linha: entregue 120,00, troco 10,00 | 10,00 |
| T3 | Débito de 110,00 numa passada, taxa 1,39% | D `1.1.2.02` 100,00 / C `1.1.2.01` 100,00 · D `1.1.2.02` 10,00 / C `2.1.1.03` 10,00. No cartão, depois: D `4.6` 1,53 / C `1.1.2.02` 1,53 · D banco 108,47 / C `1.1.2.02` 108,47 | 10,00 |
| T4 | Serviço pago com saldo de pacote; gorjeta avulsa em Pix | `sale.settled`: D `2.1.1.01` 100,00 / C `1.1.2.01` 100,00 · D `1.1.1.01` 10,00 / C `2.1.1.03` 10,00 | 10,00 |
| T5 | R$ 10,01 para três | 3,34 + 3,34 + 3,33: três lançamentos `sale.tip` | 10,01 |
| T6 | Empregado, na folha (quando a ponte existir) | D `2.1.1.03` 10,00 / C salários a pagar 10,00. Até lá: manual (§2.7) | 0 |
| T7 | Parceiro | fechamento: título `GORJETA-…` de 10,00, sem lançamento · pagamento por Pix: D `2.1.1.03` 10,00 / C `1.1.1.01` 10,00 | 0 |
| T8 | Desfazer a T1, não repassada | estorno: D `2.1.1.03` 10,00 / C `1.1.1.01` 10,00 | 0 |
| T9 | Venda da T3 devolvida; gorjeta retida e devolvida | estorno: D `2.1.1.03` 10,00 / C `1.1.2.02` 10,00 (ajuste negativo na agenda) | 0 |
| T10 | Gorjeta da T3 contestada e perdida, não repassada | abre: D `1.1.2.04` 10,00 / C `1.1.2.02` 10,00 · perde: D `2.1.1.03` 10,00 / C `1.1.2.04` 10,00 | 0 |
| T11 | A mesma, **já repassada** | abre igual · perde: D `4.8` 10,00 / C `1.1.2.04` 10,00 (regra do estorno) + pendência | 0 (já baixada no repasse) |

**Amarre.** Saldo de `2.1.1.03` = Σ gorjetas com lançamento vivo − Σ baixas de títulos `PARTNER_TIP` − "outra origem".
"Outra origem" é toda partida da conta que não vem de `sale.tip`, do estorno dele, de `sale.tip.chargeback` ou de
baixa de título `PARTNER_TIP`: hoje, a baixa manual da folha. O amarre mostra o valor e o link para o razão. Em T3, a
conta do cartão fecha em zero: 110,00 − 1,53 − 108,47.

**Ordens que quebrariam a conta**

| # | Ordem de eventos | Sem a guarda | Com este desenho |
|---|---|---|---|
| Q1 | o mesmo pedido chega duas vezes | duas gorjetas | chave do lote, única por venda |
| Q2 | queda entre gravar e lançar | gorjeta sem razão | linha `PENDING`; o passe relança |
| Q3 | devolução enquanto a gorjeta é registrada | gorjeta paga de venda devolvida | trava fechada → 409; sem trava, o passe retém |
| Q4 | desfazer e fechamento do parceiro ao mesmo tempo | devolvida ao cliente e paga ao parceiro | duas trocas condicionais; quem perde recebe 409 |
| Q5 | desfazer na virada do mês | folha fechada muda | "já repassada" conferida na transação |
| Q6 | duas somas da folha ao mesmo tempo | dois `DpLancamento` | chave única de `SaleTipPayrollPost` |
| Q7 | mês contábil fecha entre conferir e lançar | gorjeta perdida | `PENDING` + bandeja; ninguém muda a data |
| Q8 | PR de registro revertido com gorjeta lançada | passivo sem dono | não se reverte; desliga-se a unidade (§7) |

## 4. Contratos (esboço em Zod e Prisma)

```prisma
model SaleTip {          // só acrescenta; sem soft-delete: desfazer = status + estorno
  id String @id @default(cuid()); userId String; unitId String; saleRef String   // *Ref → DT `sales`
  batchKey String; lineNo Int
  professionalRef String  // *Ref → DT `employees` (= responsibleEmployeeId = profissionalContactId)
  amountCents BigInt      // > 0
  method String           // Cash | Pix | Debit Card | Credit Card
  salePaymentId String?   // caminho A
  tenderedCents BigInt?; changeCents BigInt?     // só Cash, caminho B
  cardBrand String?; cardInstallments Int?; nsu String?; authCode String?; acquirerRef String?
  paymentAccountId String?                       // reservado (TESOURARIA)
  receivedAt DateTime; payoutCompetencia String  // dia; AAAA-MM
  status String           // PENDING | POSTED | REVERSING | REVERSED | CHARGED_BACK
  payoutState String @default("OPEN")   // OPEN | HELD | PARTNER_CLOSED
  holdReason String?      // SALE_RETURNED | SALE_CANCELLED | DISPUTE
  partnerClosingId String?; reservedCents BigInt @default(0)
  entryId String?; reversalEntryId String?; reverseKind String?; reverseReason String?
  createdById String?; reversedById String?; createdAt DateTime @default(now())
  @@unique([userId, unitId, saleRef, batchKey, lineNo])
  @@index([userId, unitId, saleRef]); @@index([userId, unitId, status])
  @@index([userId, professionalRef, payoutCompetencia])
}
model SaleTipSettings {  // escolha do dono; fora de AccountingScopeSettings
  id String @id @default(cuid()); userId String; unitId String
  enabled Boolean @default(false); suggestedBp String?   // JSON: até 3 inteiros de 1 a 10000
  updatedById String?; updatedAt DateTime @updatedAt
  @@unique([userId, unitId])
}
model SaleTipPayrollPost {   // trava da soma que vai à folha
  id String @id @default(cuid()); userId String; vinculoId String; competencia String
  totalCents BigInt; dpLancamentoId String?; updatedAt DateTime @updatedAt
  @@unique([userId, vinculoId, competencia])
}
```

```ts
// server/src/lib/saleTipLines.ts — puro, sem Prisma. Cents, DateOnly, Key e Card vêm de salePaymentLines.ts (misto §4)
export const TipPart = z.object({ professionalRef: z.string().min(1), amountCents: Cents }).strict();
export const TipInBatch = TipPart.extend({ paymentLineNo: z.number().int().min(0).max(9) }).strict();
// RegisterSalePaymentsSchema (misto) ganha: tips: z.array(TipInBatch).max(5).optional()
export const RegisterSaleTipsSchema = z.object({ tableId: z.string().min(1), idempotencyKey: Key,
  receivedAt: DateOnly.optional(),                     // padrão: hoje; nunca futuro nem antes da venda
  method: z.enum(['Cash', 'Pix', 'Debit Card', 'Credit Card', 'Customer Credit', 'Package Balance']),
  tenderedCents: Cents.optional(), ...Card,            // os dois últimos meios caem no erro nomeado, não no schema
  tips: z.array(TipPart).min(1).max(5) }).strict();    // POST /api/sales/:saleId/tips
export const ReverseTipSchema = z.object({ tableId: z.string().min(1),
  kind: z.enum(['ENTRY_ERROR', 'RETURNED_TO_CUSTOMER']), reason: z.string().min(3).max(255) }).strict();
export const ReleaseTipSchema = z.object({ tableId: z.string().min(1), reason: z.string().min(3).max(255) }).strict();
export const TipSettingsSchema = z.object({ unitId: z.string().min(1), enabled: z.boolean(),
  suggestedBp: z.array(z.number().int().min(1).max(10000)).max(3) }).strict();
// splitTipEvenly(totalCents: bigint, n: number): bigint[]      // resto de 1 em 1 centavo, do primeiro em diante
// validateTips(tips, { payments?, method?, enabled }) → erros nomeados (400):
//   TIP_DISABLED · TIP_DUPLICATE_PROFESSIONAL · TIP_METHOD_NOT_ALLOWED (Package Balance; Customer Credit)
//   TIP_PAYMENT_LINE_NOT_FOUND · CASH_TENDERED_MISMATCH (com as gorjetas na conta) · CARD_FIELDS_ONLY_FOR_CARD
```

| Rota (família `sales`, só dono) | Resposta |
|---|---|
| `POST /api/sales/:saleId/payments` (do misto) | aceita `tips`; a resposta ganha `tips: [...]` |
| `POST /api/sales/:saleId/tips` | 201 com as linhas; repetição devolve 200 com as mesmas |
| `GET /api/sales/:saleId/tips?tableId=` | `[{ id, professionalRef, professionalName, amountCents, method, status, payoutState, holdReason, destination, payoutCompetencia, passedOn }]` |
| `POST /api/sales/:saleId/tips/:tipId/reverse` · `.../release` | 200 com a linha |
| `GET /api/sales/tips/payouts?unitId=&competencia=` | por profissional: `destination` (`PAYROLL`, `PARTNER`, `UNCLASSIFIED`), `openCents`, `heldCents`, `payrollCents`, `partnerClosedCents`, `pendencias[]`; página de 50 |
| `GET` e `PUT /api/sales/tip-settings?unitId=` | `{ enabled, suggestedBp }` |

Centavos saem como texto. Dias são `YYYY-MM-DD`, lidos como escritos. As rotas fixas (`tips/payouts`, `tip-settings`)
são registradas antes de `/:saleId`.

**Bordas.**

| Borda | Resposta |
|---|---|
| Dado antigo | Não há gorjeta gravada (G1). Venda antiga, de pacote ou a prazo aceita gorjeta avulsa. Unidade sem linha de `SaleTipSettings` lê como desligada |
| Repetição | Mesma chave: devolve o gravado, sem efeito; mesma chave com conteúdo diferente → 409 `IDEMPOTENCY_KEY_REUSED`. Desfazer linha `REVERSED`: 200, sem efeito. Liberar linha `OPEN`: 200. A soma da folha é regravada, nunca somada |
| Concorrência | Registro × devolução: trava da venda na transação (409) ou retenção pelo passe. Desfazer × fechamento × retenção: trocas condicionais de `status` e `payoutState`; quem perde recebe 409 `TIP_STATE_CHANGED`. Duas somas da folha: chave única (Q6). Passe junto com o pedido: quem perde `PENDING → POSTED` trata como feito |
| Uso errado | Venda inexistente, de outro dono ou `tableId` errado → 404. Venda não `Finalized` → 400 `TIP_SALE_NOT_ACTIVE`. Profissional inexistente ou apagado → 400 `TIP_PROFESSIONAL_NOT_FOUND`. `tips` vazio ou sem profissional → 400 do schema. Gorjeta de outra venda na URL → 404. Liberar linha que não está `HELD` e está repassada → 400 `TIP_NOT_HELD` |
| Quem pode | Dono da conta. Funcionário: recusado pelo gate, sem alcançar o serviço. Com contador ativo, o `PUT` de `tip-settings` grava e responde 200 |
| Código de erro | 400, 404 ou 409. Nunca 401 |
| Contagem | 5 gorjetas por pedido e 3 percentuais: recusa no schema, antes de qualquer escrita. Sem limite de pedidos por venda |
| Limite que recusa × impresso | Recusam: todos os da lista de erros. Só avisa: gorjeta acima de 30% do total (tela) e gorjeta parada há mais de uma competência (pendência) |
| Efeito ao lado | Só o `SaleTipService` escreve `SaleTip` e lança `sale.tip` e `sale.tip.chargeback`. Só o `DpGorjetaService` escreve `SaleTipPayrollPost` e o `DpLancamento` de gorjeta. Só o `PartnerPayoutService` cria o título `PARTNER_TIP` |
| Formato gravado | `sourceType`: `sale.tip`, `sale.tip.chargeback`; `sourceId` = id da linha. Descrição: `Gorjeta — Venda <saleId> (<meio>)`. `moduloKey = 'GORJETA'`. Documento do título: `GORJETA-<closingId>`. Auditoria: `sale.tip.registered`, `sale.tip.reversed`, `sale.tip.held`, `sale.tip.released`, `sale.tip.settings.changed`. A auditoria não guarda NSU nem código de autorização |
| Multiunidade | Tudo leva `unitId`, menos a trava da folha, que é por vínculo. Configuração de uma unidade não vale em outra |

## 5. Checklist numerado

Cada item vira um commit com o id no título.

**PR-0 — contrato**

- **GJ-0.1** Migração aditiva dos três models da §4, com prólogo defensivo de SQLite. Nenhuma tabela antiga muda.
- **GJ-0.2** Conta `2.1.1.03 Gorjetas a Repassar` (passivo, aceita lançamento) nas duas listas do
  `ChartOfAccountsFixture` (G3) e nos kits; constante `GORJETAS_A_REPASSAR_CODE`. Antes de mergear, refazer a busca de
  colisão do G3 na `main` e nos PRs abertos.
- **GJ-0.3** `server/src/lib/saleTipLines.ts`: schemas, `validateTips` e `splitTipEvenly`, com teste unitário de cada
  erro nomeado e dos casos 10,01 ÷ 3, 0,01 ÷ 2 e 25,00 ÷ 2.
- **GJ-0.4** DTOs e snapshot de shape, inserindo sem reordenar. Eventos novos na lista do `auditCanonical.ts`.

**PR-1 — registrar**

- **GJ-1.1** `SaleTipRepository` (com `tx`) e `SaleTipPolicy`; `SaleTipSettings` com leitura, escrita e rotas.
- **GJ-1.2** `SaleTipService.register` (caminho B), nos quatro passos da §2.2.
- **GJ-1.3** Caminho A: o `SalePaymentService` chama a porta `SaleTipPort.createInBatch(tx, …)` no passo 2 dele; a
  validação do dinheiro passa a contar as gorjetas; a resposta do lote traz `tips`.
- **GJ-1.4** Lançamento `sale.tip` com as contas fixas (§2.2) e fecho `PENDING → POSTED`.
- **GJ-1.5** Passe `reconcileSaleTips`: procura e relança `PENDING` (§2.2) e manda à bandeja o que o período recusar. A
  guarda `SUBLEDGER_OWNED_ENTRY` do `reverseEntry` (`PostingService.ts:638`) passa a cobrir `sale.tip`.
- **GJ-1.6** Rotas `POST` e `GET` de `tips`, `openapi`, guard de contagem de caminhos e policy.

**PR-2 — desfazer, reter e amarre**

- **GJ-2.1** `reverse`, nos quatro passos da §2.4, com "já repassada" conferida na transação.
- **GJ-2.2** `SaleTipPort.holdForSale(tx, saleRef, motivo)`, chamada pela guarda que fecha a trava no cancelamento e
  na devolução inteira; `release`.
- **GJ-2.3** O passe conclui `REVERSING` e retém gorjeta `OPEN` de venda `Returned` ou `Cancelled`.
- **GJ-2.4** Amarre de `2.1.1.03` no `TieOutDiagnosticService` (§3), com "outra origem" à parte; `sale.tip` no mapa de
  origens que o amarre conhece (G14), sem tocar o amarre de `1.1.2.01`.
- **GJ-2.5** Pendência `TIP_PASSED_ON_AND_CLAIMED` (§2.4) e leitura `GET /api/sales/tips/payouts` sem a parte da folha.

**PR-3 — folha**

- **GJ-3.1** Rubrica `GORJETA` no catálogo (provento, natureza 1209, categorias 101 e 103, `INFORMADO`), unidade
  `VALOR` e `valorInformado` (G6). Incidências iguais às da `COMISSAO`, marcadas "a confirmar" (P-GJ-2);
  `RUBRICAS_CONFERIDAS_PELO_CONTADOR` segue `false`.
- **GJ-3.2** Porta `GorjetaDoMesPort` no DP e a implementação no `lib/factory.ts`.
- **GJ-3.3** `DpGorjetaService.sincronizar` com a trava `SaleTipPayrollPost` (§2.5). Se o PR da comissão já tiver
  criado um ajudante comum para "regravar lançamento de módulo", reusar; não criar o segundo.
- **GJ-3.4** Destino calculado (§2.3) e as pendências `TIP_RECIPIENT_UNCLASSIFIED`, `VINCULO_AMBIGUO`,
  `FORA_DO_VINCULO`, `LANCAMENTO_DUPLICADO_COM_VENDA` e `TIP_PAYROLL_LATE`.
- **GJ-3.5** O passe chama a soma do mês corrente e do anterior; `payouts` ganha a parte da folha.

**PR-4 — parceiro** (depois do fechamento do repasse existir)

- **GJ-4.1** `PayableService`: `PARTNER_TIP` entra na lista de título sem reconhecimento (G13 e RP-4.1); cancelamento
  direto recusado; fora do amarre de fornecedores.
- **GJ-4.2** Porta `PartnerTipPort`: listar para a prévia, fechar e reabrir, com `tx`.
- **GJ-4.3** `PartnerPayoutService`: prévia com `tips[]` e `tipTotalCents`; confirmação com `expectedTipCents`, o
  segundo título e a regra de "nada a pagar" da §2.6; desfazer reabre.
- **GJ-4.4** Amarre de `2.1.1.03` passa a descontar as baixas de `PARTNER_TIP`.

**PR-5 — cartão** (depois da agenda do `CONC-ADQUIRENTE` existir)

- **GJ-5.1** Linhas `kind = 'TIP'` na agenda, criadas depois de `POSTED` e pelo passe de retomada dela.
- **GJ-5.2** O espelho do razão da agenda passa a ler o estorno de `sale.tip` e o `sale.tip.chargeback` como ajuste.
- **GJ-5.3** `reverse` consulta a agenda na transação: linha liquidada → 409 `TIP_HAS_CARD_SETTLEMENT`.

**PR-6 — contestação** (depois do `ESTORNO-PAGAMENTO` existir)

- **GJ-6.1** Alvo `SALE_TIP` na contestação, com reserva em `reservedCents` e retenção na abertura.
- **GJ-6.2** Ganhar libera; perder lança `sale.tip.chargeback` ou segue a regra da perda (§2.8).
- **GJ-6.3** `reverse` recusa com 409 `TIP_UNDER_DISPUTE` enquanto há reserva.

**PR-7 — tela de pagamento**

- **GJ-7.1** Cliente de API e hooks de `tips` e `tip-settings`.
- **GJ-7.2** Bloco "Gorjeta" no `SalePaymentPanel` (§2.10), com "dividir igual" e os percentuais.
- **GJ-7.3** Gorjetas no painel da venda: lista com estado, "Adicionar gorjeta", "Desfazer" e "Liberar"; na devolução,
  a escolha do F-GJ-1.
- **GJ-7.4** Configuração da unidade (ligar, percentuais).
- **GJ-7.5** Linha "Gorjeta" no comprovante, se o comprovante do balcão já existir; senão, o item passa ao PR dele.
- **GJ-7.6** Quatro estados, 375 px, teclado, `pt` e `en`.

**PR-8 — tela de repasses**

- **GJ-8.1** "Gorjetas" por profissional e mês, com pendências e os quatro estados.
- **GJ-8.2** Bloco de gorjetas na prévia e no histórico do fechamento do parceiro.
- **GJ-8.3** Textos em `pt` e `en`.

## 6. Testes-guarda que falhariam hoje

1. `POST /api/sales/:saleId/payments` com `tips` responde 400 (schema `.strict()` do misto) — hoje, nem a rota existe.
2. `GORJETA` não está no catálogo: `assertLancamentoValido` recusa a rubrica (G6, G7).
3. Nenhuma partida em `2.1.1.03`: a conta não existe na fixture (G3).
4. Duas chamadas da soma da folha criam dois `DpLancamento` (G8), sem a trava do GJ-3.3.
5. Devolver a venda não toca gorjeta: não há guarda.

## Critérios de aceite (DoR)

1. **Dado** uma unidade com gorjeta ligada e uma venda `Finalized` de R$ 100,00, **quando** o operador registra um Pix
   de 100,00 com gorjeta de 10,00 para a Ana no mesmo lote, **então** existem um `sale.payment` de 100,00 e um
   `sale.tip` D `1.1.1.01` 10,00 / C `2.1.1.03` 10,00, a venda mostra `Paid` e `paidCents` é 10000 —
   *Verificação:* `*.acceptance.test.ts`
2. **Dado** a mesma venda, **quando** o operador informa dinheiro com entregue 120,00, aplicado 100,00 e gorjeta
   10,00, **então** a linha guarda troco 10,00; com entregue 105,00, a resposta é 400 `CASH_TENDERED_MISMATCH` e nada é
   gravado — *Verificação:* `*.integration.test.ts`
3. **Dado** uma venda paga com saldo de pacote, **quando** o operador registra gorjeta avulsa de 10,00 em Pix,
   **então** o lançamento é D `1.1.1.01` / C `2.1.1.03`; **quando** tenta com `Package Balance`, **então** recebe 400
   `TIP_METHOD_NOT_ALLOWED` — *Verificação:* `*.integration.test.ts`
4. **Dado** uma gorjeta de R$ 10,01 para três profissionais, **quando** a tela usa "dividir igual", **então** as partes
   são 3,34, 3,34 e 3,33 e o servidor grava três linhas que somam 1001 centavos — *Verificação:* `*.unit.test.ts`
5. **Dado** um pedido de gorjeta já gravado, **quando** o mesmo pedido chega de novo com a mesma chave, **então** a
   resposta traz as mesmas linhas e o número de lançamentos não muda — *Verificação:* `*.integration.test.ts`
6. **Dado** uma gorjeta gravada cujo lançamento falhou, **quando** o reprocessamento roda, **então** a linha passa a
   `POSTED` com um lançamento só — *Verificação:* `*.integration.test.ts`
7. **Dado** uma funcionária com vínculo 101 e duas gorjetas de 10,00 no mês, **quando** a soma roda duas vezes ao mesmo
   tempo, **então** existe um `DpLancamento` `GORJETA`, `MODULO`, de 20,00, e uma linha de `SaleTipPayrollPost` —
   *Verificação:* `*.integration.test.ts` (no CI, Linux)
8. **Dado** uma gorjeta do mês corrente ainda não repassada, **quando** o operador a desfaz, **então** há um estorno D
   `2.1.1.03` / C conta do meio e o `DpLancamento` cai para a soma nova; **dado** uma gorjeta de competência anterior,
   **então** a resposta é 400 `TIP_ALREADY_PASSED_ON` e nenhum estorno existe — *Verificação:* `*.integration.test.ts`
9. **Dado** uma venda com gorjeta `OPEN`, **quando** a venda é devolvida inteira, **então** a gorjeta fica `HELD`,
   sai da soma da folha e não entra em fechamento; **quando** um pedido de gorjeta chega depois de a trava fechar,
   **então** recebe 409 `TIP_SALE_CLOSED` — *Verificação:* `*.integration.test.ts`
10. **Dado** uma parceira com contrato em efeito, cota de 60,00 a pagar e gorjeta de 10,00, **quando** o dono fecha o
    repasse, **então** nascem dois títulos (60,00 em `2.1.2.02` e 10,00 em `2.1.1.03`) e a gorjeta fica
    `PARTNER_CLOSED`; pago o título, `2.1.1.03` zera; desfeito o fechamento, a gorjeta volta a `OPEN` —
    *Verificação:* `*.integration.test.ts`
11. **Dado** um desfazer e um fechamento de parceiro sobre a mesma gorjeta ao mesmo tempo, **quando** os dois
    terminam, **então** só um teve efeito e o outro recebeu 409 — *Verificação:* `*.integration.test.ts` (no CI, Linux)
12. **Dado** um profissional sem vínculo no DP e sem contrato de parceria, **quando** recebe gorjeta, **então** nada é
    lançado na folha, nenhum título nasce e `payouts` mostra `UNCLASSIFIED` com a pendência —
    *Verificação:* `*.integration.test.ts`
13. **Dado** uma empregada desligada em 10/01 com gorjeta de 05/01, **quando** a soma roda, **então** o lançamento de
    2027-01 existe; **dado** gorjeta de 03/02, **então** nada é lançado e a pendência `FORA_DO_VINCULO` aparece —
    *Verificação:* `*.integration.test.ts`
14. **Dado** uma unidade com gorjeta desligada, **quando** chega `tips` no lote, **então** a resposta é 400
    `TIP_DISABLED` e nem o pagamento é gravado; **dado** contador ativo, **quando** o dono liga a gorjeta, **então**
    recebe 200 — *Verificação:* `*.integration.test.ts`
15. **Dado** um funcionário (não dono), **quando** chama qualquer rota de `tips` ou `tip-settings`, **então** o gate
    recusa sem alcançar o serviço — *Verificação:* `*.integration.test.ts`
16. **Dado** uma venda com gorjeta, **quando** a nota é montada e a comissão é calculada, **então** o payload da nota e
    o valor da comissão são idênticos aos da mesma venda sem gorjeta — *Verificação:* `*.unit.test.ts`
17. **Dado** uma gorjeta de 10,00 em débito com a agenda ligada, **quando** a adquirente paga com taxa de 1,39%,
    **então** a taxa vai a `4.6`, `2.1.1.03` segue 10,00 e "sem agenda" é 0 — *Verificação:* `*.integration.test.ts`
18. **Dado** uma gorjeta em cartão contestada e ainda retida, **quando** a contestação é perdida, **então** o
    lançamento é D `2.1.1.03` / C `1.1.2.04` e a linha fica `CHARGED_BACK` — *Verificação:* `*.integration.test.ts`
19. **Dado** a tela de pagamento a 375 px, **quando** o operador usa só o teclado para pôr a gorjeta, dividir entre
    duas pessoas e confirmar, **então** o lote é enviado sem mouse e sem rolagem horizontal —
    *Verificação:* `*.test.tsx`
20. **Dado** a API fora do ar, **quando** a tela de repasses abre, **então** mostra o erro com "tentar de novo"; sem
    gorjetas mostra o vazio; carregando mostra o esqueleto; sem permissão mostra o aviso — *Verificação:* `*.test.tsx`
21. **Dado** uma gorjeta de R$ 10,00 já lançada cuja execução caiu antes do `POSTED` (falha injetada) e o mês fechado em
    seguida, **quando** o passe roda, **então** a linha fica `POSTED`, com um lançamento só e sem alerta; **e quando** é
    desfeita ainda `PENDING`, **então** o lançamento é estornado — *Verificação:* `*.integration.test.ts`

- [ ] **Não funcional:** `GET /api/sales/:saleId/tips` e `GET /api/sales/tips/payouts` respondem com p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant (alvo "Desempenho, lista" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** diferença de 0 centavo entre o saldo de `2.1.1.03` e a fórmula do amarre da §3, em todos os passos dos critérios 1 a 13 (alvo "Exatidão monetária" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** as duas telas passam em 375 px de largura, só pelo teclado, com contraste WCAG 2.2 nível AA (alvo "Telas críticas" do destino §14) — *Verificação:* `*.test.tsx`

## Fora de escopo

- Taxa de serviço cobrada pela casa, retenção de parte da gorjeta e a exclusão da LC 214, art. 274
  (`L-20261222-153217-9ba6`). Gorjeta "da equipe", sem profissional, e rateio por regra da unidade (P-RR-5).
- Gorjeta entregue em mão ao profissional, sem passar pelo caixa (natureza 1208): o sistema não a conhece.
- Devolver gorjeta como crédito do cliente. Gorjeta em sinal ou em venda ainda não finalizada.
- Cálculo de INSS, FGTS, IRRF, médias de 13º e férias e estimativa na carteira: são do motor da folha.
- Baixa automática de `2.1.1.03` pela folha: é da ponte da folha para o razão (§2.7).
- Lançamento automático da gorjeta já repassada e devolvida ao cliente (P-GJ-1). Desconto de empregado ou de parceiro.
- Funcionário ver as próprias gorjetas. Abrir qualquer rota ao funcionário. Regra do Simples de 2026.
- Gorjeta em qualquer apuração de imposto ou na nota (P-RR-1 a P-RR-3).

## 7. Fases, e o que a revisão deve conseguir provar

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | GJ-0.1 a 0.4 | `npx jest src/lib/__tests__/saleTipLines.test.ts --selectProjects unit`; `npx tsc --noEmit`; migração num banco com venda antiga | nenhuma tabela antiga muda; snapshot sem reordenar; `2.1.1.03` sem colisão | fecha com migração e teste puro verdes |
| **PR-1** | GJ-1.1 a 1.6 | integração dos critérios 1, 2, 3, 5, 6, 14 e 15, com `--runInBand`; `npm run check:arch` | `paidCents` e `1.1.2.01` não mudam por gorjeta; um lançamento por linha; nada de `sales` ou `accounting` importado por `features/dynamicTables/**`; nenhum efeito antes da transação | fecha antes do desfazer |
| **PR-2** | GJ-2.1 a 2.5 | integração dos critérios 8 (sem a folha), 9 e 16; amarre com diferença 0 em T1, T2, T4, T8 | intenção gravada antes do estorno; gorjeta `HELD` nunca é paga; o amarre de `1.1.2.01` não muda | sessão curta |
| **PR-3** | GJ-3.1 a 3.5 | integração dos critérios 7, 8, 12 e 13; `npx jest src/features/dp/models --selectProjects unit` | o DP não importa `features/sales`; a soma é regravada, nunca somada; mês que virou só muda com pendência | revisor fiscal; fecha a entrega do empregado |
| **PR-4** | GJ-4.1 a 4.4 | integração dos critérios 10 e 11 | nenhum `postEntry` no fechamento; título da cota idêntico ao de antes; `2.1.2.02` não recebe gorjeta | fecha a entrega do parceiro |
| **PR-5** | GJ-5.1 a 5.3 | integração do critério 17 | agenda do pagamento idêntica à de antes; "sem agenda" = 0 em unidade nova | sessão curta |
| **PR-6** | GJ-6.1 a 6.3 | integração do critério 18 e do caso T11 | contestação de pagamento e de recibo idênticas às de antes | sessão curta |
| **PR-7** | GJ-7.1 a 7.6 | `npx vitest run` na pasta `sales` (critérios 4 e 19); build de produção | paridade pt/en; unidade desligada não mostra o bloco | fecha a tela de pagamento |
| **PR-8** | GJ-8.1 a 8.3 | `npx vitest run` nos testes novos (critério 20); build de produção | paridade pt/en | fecha a entrega |

Todos saem da `main` e voltam para ela. Nenhum precisa de `integration/*`: o PR-0 só acrescenta e a unidade nasce
desligada; ninguém registra gorjeta antes de ligar. PR-0 a PR-6: `revisor-independente` obrigatório (dinheiro e lei).

**Dado que já existe e como reverter.** Não há gorjeta gravada. **Reverter é desligar a unidade**
(`PUT tip-settings`, `enabled: false`): o bloco some, os pedidos novos recebem 400, e as gorjetas já lançadas seguem
no razão e no repasse. PR-0, PR-7 e PR-8 revertem com `git revert`. **PR-1 a PR-6 não se revertem sozinhos depois de
existir gorjeta `POSTED`:** o passivo ficaria sem leitor (Q8). Lançamento feito não se apaga: corrige-se por estorno.

### Fichas

| Campo | PR-0 | PR-1 | PR-2 |
|---|---|---|---|
| Branch | `dev/gj-0-contrato` | `dev/gj-1-registrar` | `dev/gj-2-desfazer-reter` |
| Destino | `main` | `main` | `main` |
| Sobreposição | misto PR-0 e repasse PR-0 (`schema.prisma`, fixture do plano) | misto PR-1 (`SalePaymentService`, `salePaymentLines.ts`, reconcile) | misto PR-3 e devolução por item (`SalesCancellationService`, guarda); `TieOutDiagnosticService` |
| Dependências | misto PR-0 mergeado | PR-0; misto PR-1 | PR-1; misto PR-3 |
| Tamanho | cerca de 9 arquivos, 400 linhas | cerca de 14 arquivos, 750 linhas | cerca de 10 arquivos, 600 linhas |
| Aprovação | revisor (migração em dinheiro) | revisor | revisor |
| Depois de pronto | rodar a migração; nada visível | gorjeta pela API em unidade ligada | devolução retém gorjeta; amarre novo |
| Se der errado | `git revert`; tabelas vazias | desligar a unidade; não reverter com gorjeta lançada | `git revert` só sem gorjeta `HELD` |

| Campo | PR-3 | PR-4 | PR-5 |
|---|---|---|---|
| Branch | `dev/gj-3-folha` | `dev/gj-4-parceiro` | `dev/gj-5-cartao` |
| Destino | `main` | `main` | `main` |
| Sobreposição | comissão PR da folha (`catalogo.ts`, `lancamento.ts`, `lib/factory.ts`) | repasse PR-4 e PR-5 (`PartnerPayoutService`, `PayableService`) | `CONC-ADQUIRENTE` (agenda e espelho) |
| Dependências | PR-2 | PR-2; repasse PR-4 e PR-5; tesouraria (conta no pagamento) | PR-2; agenda do cartão mergeada |
| Tamanho | cerca de 12 arquivos, 700 linhas | cerca de 9 arquivos, 550 linhas | cerca de 7 arquivos, 400 linhas |
| Aprovação | revisor (lei: folha) | revisor | revisor |
| Depois de pronto | gorjeta do empregado aparece no DP | fechamento do parceiro traz a gorjeta | gorjeta em cartão sai de "sem agenda" |
| Se der errado | `git revert`; os lançamentos do DP ficam e são apagados à mão | `git revert` só sem título `PARTNER_TIP` aberto | `git revert`; volta a "sem agenda" |

| Campo | PR-6 | PR-7 | PR-8 |
|---|---|---|---|
| Branch | `dev/gj-6-contestacao` | `dev/gj-7-tela-pagamento` | `dev/gj-8-tela-repasses` |
| Destino | `main` | `main` | `main` |
| Sobreposição | estorno (alvos da contestação) | misto PR-6 (`SalePaymentPanel`, `finance_view.json`); balcão (comprovante) | repasse PR-6 (aba "Repasses") |
| Dependências | PR-2; estorno mergeado | PR-1, PR-2; misto PR-6 | PR-3, PR-4; repasse PR-6 |
| Tamanho | cerca de 7 arquivos, 450 linhas | cerca de 13 arquivos, 800 linhas | cerca de 8 arquivos, 500 linhas |
| Aprovação | revisor | verde | verde |
| Depois de pronto | gorjeta contestável | o operador registra gorjeta | o dono vê o que deve de gorjeta |
| Se der errado | `git revert` só sem contestação de gorjeta aberta | `git revert`; a API segue | `git revert` |

## 8. Forks

**Os quatro foram decididos em (a) pela sessão coordenadora, por delegação do dono (22/12/2026: "Decide os outros por
mim").** Não é fala do dono sobre cada ponto. O BRIEF já foi escrito com essas opções; a troca de cada um
está na última coluna.

| Fork | Pergunta | Opções e custo de cada uma | Recomendada | Evidência | Se for outra |
|---|---|---|---|---|---|
| **F-GJ-1 → (a)** (produto) | Venda devolvida inteira ou cancelada, com gorjeta ainda não repassada: o que acontece com a gorjeta? | **(a)** fica retida; a tela da devolução pergunta, com "devolver ao cliente" já marcado, e o operador pode manter. Custo: uma decisão a mais por devolução. **(b)** volta sempre sozinha. Custo: tira do profissional a gorjeta de um serviço que ele prestou e o cliente quis pagar; e o sistema teria de escolher o meio do dinheiro. **(c)** nunca volta sozinha. Custo: o cliente que devolve tudo tem de pedir a gorjeta à parte | (a) | Odoo: reembolso linha a linha, por escolha (§1). PRE-ADR §5.3: "estornada junto" (texto da sessão anterior, não fala do dono) | (b): a guarda chama `reverse` em vez de reter. (c): some a retenção por devolução; o critério 9 muda |
| **F-GJ-2 → (a)** (produto) | Crédito do cliente (`Customer Credit`) paga gorjeta? | **(a)** não: 400. Custo: quem tem crédito paga a gorjeta por outro meio. **(b)** sim: D `2.1.1.02` / C `2.1.1.03`. Custo: um tipo de movimento novo no crédito do cliente (BRIEF do misto) e um caminho a mais de teste | (a) | Dono, F-VR-9: o crédito "paga outra venda"; gorjeta não é venda. F-VM-1: saldo de pacote "Só serviço". Odoo (`6f8e8e4`): vale e carteira abatem só as linhas que não são gorjeta (`pos_loyalty/static/src/app/models/loyalty_reward.js:74-92,158-172`, lido em 22/12) | (b): `Customer Credit` sai de `TIP_METHOD_NOT_ALLOWED`; movimento `TIP` no crédito |
| **F-GJ-3 → (a)** (produto, com lei) | Parceiro com cota negativa (devolução depois do repasse) e gorjeta a receber: abate? | **(a)** não abate: a gorjeta sai inteira e o negativo segue para o próximo fechamento. Custo: o salão paga a quem lhe deve. **(b)** abate. Custo: contraria "repassada inteira"; a gorjeta deixa de ser 100% dele naquele mês | (a) | Dono: "repassada inteira a quem atendeu". CC, arts. 368 e 369: a compensação é possível, não obrigatória (L7) | (b): um título só, com a soma; `2.1.1.03` e `2.1.2.02` pedem um lançamento de acerto no fechamento, que passa a ter `postEntry` |
| **F-GJ-4 → (a)** (produto) | Quem pode receber gorjeta numa venda? | **(a)** qualquer profissional vivo do cadastro, com os dos itens já sugeridos. Custo: gorjeta digitada para quem não atendeu. **(b)** só quem está num item da venda. Custo: recepção e auxiliar nunca recebem | (a) | G4: o item guarda um só responsável. Odoo: não liga gorjeta a pessoa (PRE-ADR §5.5) | (b): `validateTips` recusa profissional fora dos itens (400 `TIP_PROFESSIONAL_NOT_IN_SALE`) |

## 9. Pendente de validação externa

Nenhuma trava o BRIEF. Herdadas do PRE-ADR §10, com a leitura adotada de lá: **P-RR-1** (IBS/CBS), **P-RR-2** (ISS),
**P-RR-3** (Simples e parceiro), **P-RR-4** (cláusula no contrato de parceria), **P-RR-5** (convenção coletiva) e
**P-RR-7** (conta `2.1.1.03` e baixa pela folha). Novas:

| # | Pergunta exata | Comportamento seguro até a resposta | O que muda se for outra |
|---|---|---|---|
| P-GJ-1 | Gorjeta já paga na folha, ou já repassada ao parceiro, e depois devolvida ao cliente: pode ser descontada (CLT, art. 462; CC, art. 368), ou é perda do salão? Em que conta? | O salão arca. Nada é descontado. O sistema não lança: abre pendência e o contador lança | Entra um lançamento automático de perda, ou um desconto no fechamento seguinte do parceiro |
| P-GJ-2 | A rubrica de gorjeta usa a natureza 1209 e incide em INSS, IRRF e FGTS? Ela entra na média de 13º e férias e fica fora do repouso, do aviso e da hora extra (Súmula 354)? | 1209, com as três incidências; o catálogo segue marcado como não conferido | Troca de natureza ou de incidência na rubrica (um ponto) |
| P-GJ-3 | Gorjeta paga no cartão entra na folha do mês em que o cliente pagou, ou do mês do depósito da adquirente? | Mês do pagamento do cliente: nunca atrasa remuneração | `payoutCompetencia` da gorjeta em cartão passa a esperar a liquidação da agenda |
| P-GJ-4 | O salão deve anotar a estimativa de gorjeta na carteira (CLT, art. 29, § 1º)? O sistema precisa dar a média? | A tela de repasses dá o total por profissional e mês; nada é anotado sozinho | Um relatório de média entra no DP |
| P-GJ-5 | No Lucro Presumido e no Lucro Real, a gorjeta repassada inteira fica fora da receita bruta? | Fica fora: é passivo, não receita | A apuração passa a somar `SaleTip`; o dado não muda |
| P-GJ-6 | Gorjeta recebida e parada, por falta de vínculo cadastrado, entra na receita bruta do Simples em 2027? A partir de quando? | Continua passivo; alerta depois de uma competência parada | A apuração do Simples passa a somar a gorjeta parada |

## 10. Insumos ausentes

- **Nenhum vizinho tem código** (G2). Os itens dos PR-1, PR-2 e PR-4 a PR-6 citam nomes dos BRIEFs vizinhos; a sessão
  de feature reconfere cada nome no código mergeado antes de escrever.
- **Motor da folha e ponte da folha para o razão:** não existem na `main` (G9). O que a folha faz com a rubrica é dela.
- **Casamento do extrato da adquirente por NSU:** não li a §2.5 do BRIEF do cartão. O GJ-5.1 confere antes.
- **Súmula 354** não foi reconferida no portal do TST. Não sustenta item do checklist.
- **Front:** a ausência de gorjeta nas telas vem do PRE-ADR (M3); não refiz a busca em `my-app`.

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. A gorjeta é por recebimento e profissional, com chave de lote; não por venda e profissional.
2. Dois caminhos de registro (junto e avulsa), para cobrir pacote, venda a prazo e venda antiga.
3. Começa desligada por unidade, em tabela própria. Sem percentual sugerido de fábrica.
4. Contas fixas no serviço, como o pagamento misto (F-PM-1 a). O binding da unidade não muda.
5. "Já repassada" do empregado = competência anterior ao mês corrente, como a trava da comissão.
6. Destino calculado na leitura; contrato de parceria ganha do vínculo de emprego.
7. Parceiro recebe em título próprio (`PARTNER_TIP`), no mesmo fechamento da cota. É a leitura de "junto com a cota
   dele" que não mistura as duas contas.
8. O dinheiro devolvido volta pelo meio em que entrou. Sem devolução como crédito do cliente.
9. Gorjeta em cartão tem linha própria na agenda; a taxa é da casa.
10. Contestação de gorjeta é alvo próprio; a do pagamento não a arrasta.
11. Até 5 gorjetas por pedido e até 3 percentuais. Confirmação na tela acima de 30% do total.
12. Rotas na família `sales`. Nada abre ao funcionário.
13. Regra do Simples de 2026 fora: o produto entra em uso em 2027.

## 12. O que muda nos vizinhos, e achados fora de escopo

Nenhum BRIEF vizinho foi editado. O que cada um precisa ganhar, por quem o mantém:

| Vizinho | Mudança |
|---|---|
| `PAGAMENTO-MISTO` | §4: `tips` opcional no lote e na resposta; `CASH_TENDERED_MISMATCH` conta as gorjetas. §2.2: o passo 2 chama `SaleTipPort.createInBatch`. §2.8: a guarda chama `SaleTipPort.holdForSale`. Borda "`tips` → 400" vira "`tips` em unidade desligada → 400 `TIP_DISABLED`". §2.10 segue certa: nenhuma coluna de `SalePayment` muda |
| `VENDA-BALCAO` | §2.6: linha "Gorjeta" no comprovante, fora do total |
| `VENDA-MISTA` | nada. A recusa do saldo de pacote para gorjeta está aqui (`TIP_METHOD_NOT_ALLOWED`) |
| `ESTORNO-PAGAMENTO` | §2.1: alvo `SALE_TIP`. §2.4: abrir retém a gorjeta. §2.5: perder chama `sale.tip.chargeback` ou a perda. Aviso de gorjeta na contestação de pagamento |
| `DEVOLUCAO-POR-ITEM` | §2.6: quando a venda fica toda devolvida, a mesma `holdForSale`. §2.7: "a devolver" não inclui gorjeta |
| `COMISSAO-FUNCIONARIO` | nada na regra (a base não vê gorjeta). Um ajudante comum de "regravar lançamento de módulo", se couber. "Gorjeta (F-RR-7)" sai do fora de escopo com ponteiro para cá |
| `REPASSE-PARCEIRO` | §2.7 e §4: prévia com gorjetas; `expectedTipCents`; segundo título `PARTNER_TIP`; "nada a pagar" só sem cota **e** sem gorjeta; desfazer reabre gorjetas. RP-4.1: `PARTNER_TIP` na lista. Linha 550 (fora de escopo) aponta para cá |
| `CONC-ADQUIRENTE` | §2.1: `kind = 'TIP'`. §2.6: o espelho lê o estorno de `sale.tip` e `sale.tip.chargeback`. Porta para o desfazer consultar a agenda. Extrato: somar pagamento e gorjeta do mesmo NSU |
| `TESOURARIA` | §2.2: `SaleTip.paymentAccountId` é preenchido como o do pagamento. Caixa físico: nada (G20) |
| `BE-INCR-DP-PONTE-RAZAO` (fora da lista pedida) | papel novo: o provento `GORJETA` debita `2.1.1.03`, não despesa de salários |

**Na caixa:**

- `L-20261222-193216-73ab` — a ponte da folha para o razão não tem papel para a rubrica `GORJETA` (iria a despesa).
- `L-20261222-193217-5b84` — motor da folha: gorjeta fora do repouso, do aviso e da hora extra (Súmula 354), médias
  de 13º e férias e estimativa na carteira.
- `L-20261222-193217-d47b` — devolver gorjeta como crédito do cliente (caixa de expansão).

## 13. Dependências de merge

- `BE-INCR-PAGAMENTO-MISTO` PR-0 e PR-1 · antes do PR-0 e do PR-1 · sem eles não há lote, trava nem `salePaymentLines.ts`
- `BE-INCR-PAGAMENTO-MISTO` PR-3 · antes do PR-2 · sem a guarda que fecha a trava, a retenção não tem onde entrar
- BRIEF `COMISSAO-FUNCIONARIO`, PR da folha · antes ou logo depois do PR-3 · invertendo, o segundo PR reusa o ajudante do primeiro; nada quebra
- BRIEF `REPASSE-PARCEIRO` PR-4 e PR-5 e BRIEF `TESOURARIA` (conta no pagamento) · antes do PR-4 · sem fechamento não há onde pôr o título
- BRIEF `CONC-ADQUIRENTE`, agenda · antes do PR-5 · sem ela, a gorjeta em cartão fica em "sem agenda" (visível)
- BRIEF `ESTORNO-PAGAMENTO` · antes do PR-6 · sem ele não há contestação
- `BE-INCR-PAGAMENTO-MISTO` PR-6 e BRIEF `REPASSE-PARCEIRO` PR-6 · antes do PR-7 e do PR-8 · as telas entram em painéis deles
- `BE-INCR-DP-PONTE-RAZAO` · logo depois do PR-3 · até lá a baixa do passivo do empregado é manual (§2.7)
- `docs/adr/PRE-ADR-RECEITA-RECORRENTE.md` na `main` · antes do PR deste BRIEF · o nó e a cédula vêm dele

## 14. Write-set

| PR | Arquivos (a partir de `server/src/`, salvo `my-app/`) |
|---|---|
| PR-0 | `lib/saleTipLines.ts`, `lib/__tests__/saleTipLines.test.ts`, `features/sales/dtos/SaleTipDto.ts`, `features/accounting/fixtures/ChartOfAccountsFixture.ts`, `features/accounting/domain/audit/auditCanonical.ts`, `features/sectorKits/domain/kits/**`, snapshot de DTO, `server/prisma/migrations/**` |
| PR-1 | `features/sales/repositories/SaleTip*.ts`, `features/sales/services/SaleTipService.ts`, `features/sales/services/SaleTipSettingsService.ts`, `features/sales/policies/SaleTipPolicy.ts`, `features/sales/ports/SaleTipPort.ts`, `features/sales/services/SalePaymentService.ts`, `lib/salePaymentLines.ts`, `controllers/salesController.ts`, `routes/sales.ts`, `features/sales/__tests__/**` |
| PR-2 | `features/sales/services/SaleTipService.ts`, `features/sales/services/SalesCancellationService.ts`, `features/accounting/services/TieOutDiagnosticService.ts`, `features/sales/__tests__/**` |
| PR-3 | `features/dp/models/rubricas/catalogo.ts`, `features/dp/models/lancamento.ts`, `features/dp/models/folha/rubricaCalculo.ts`, `features/dp/ports/GorjetaDoMesPort.ts`, `features/dp/services/DpGorjetaService.ts`, `features/dp/repositories/SaleTipPayrollPost*.ts`, `features/dp/__tests__/**` |
| PR-4 | `features/accounting/services/PartnerPayoutService.ts`, `features/accounting/services/PayableService.ts`, `features/accounting/dtos/PartnerPayoutDto.ts`, `features/sales/ports/PartnerTipPort.ts`, testes |
| PR-5 | `features/accounting/services/bridges/SaleCardReceivableBridge.ts`, serviço e passe da agenda do cartão, `features/sales/services/SaleTipService.ts`, testes |
| PR-6 | `features/accounting/services/PaymentDisputeService.ts`, `features/accounting/dtos/PaymentDisputeDto.ts`, `features/sales/services/SaleTipService.ts`, testes |
| PR-7 | `my-app/features/dashboard/category-views/finance/components/sales/**`, `my-app/lib/services/sales.service.ts`, `my-app/public/locales/{pt,en}/finance_view.json` |
| PR-8 | `my-app/features/dashboard/category-views/finance/components/sales/tips/**`, `my-app/features/accounting/components/**` (prévia do repasse), `my-app/public/locales/{pt,en}/{finance_view,accounting}.json` |

**Registros (choke points da PAR-001):** `server/prisma/schema.prisma` (PR-0), `server/src/lib/factory.ts` (PR-1,
PR-3, PR-4), `server/src/jobs/accountingSyncReconcile.job.ts` (PR-1, PR-2, PR-3), `server/src/routes/docs/sales.paths.ts`
(PR-1, PR-2). O `tenantMemberGate.ts` não muda: as rotas ficam em `sales`.

## 15. Frase de `executa`

> executa o BE-INCR-GORJETA, PR-0 a PR-3 e PR-7 (registrar, desfazer, reter, folha e tela de pagamento), com os forks
> F-GJ-1 a F-GJ-4 em (a); PR-4, PR-5, PR-6 e PR-8 quando o vizinho de cada um estiver na `main`.

## 16. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: recebimento, razão, folha, parceiro, devolução, contestação e tela, com
   as sete bordas do roteiro (sem profissional §2.2; rateio e centavos §2.2 e T5; devolvida §2.4 e F-GJ-1; cartão
   contestado §2.8; desligado §2.5; parceiro × empregado §2.3).
2. **Graus.** V só para o que abri nesta base. Tudo que vem de BRIEF vizinho está como I: nenhum tem código (G2).
3. **Caso adversarial tentado.** "A gorjeta soma no pagamento em cartão e some na agenda." Abri o BRIEF do cartão: a
   agenda nasce da linha de pagamento e o resto vira "sem agenda". Sem o PR-5 a gorjeta apareceria ali para sempre;
   por isso o PR-5 existe e o critério 17 cobra "sem agenda = 0". Segundo: "a folha baixa o passivo". Abri o BRIEF da
   ponte: ela mandaria a rubrica para despesa (G9). Virou a §2.7 e uma lacuna.
4. **Checagem que teria falhado.** (1) O PRE-ADR previa a chave "venda e profissional": o caso de dois pagamentos com
   gorjeta ao mesmo profissional responderia erro de chave. (2) Confiar em "estornada junto": a consulta ao Odoo
   mostrou escolha por linha, e o desenho automático não saberia por que meio devolver. (3) Gravar a escolha do dono
   em `AccountingScopeSettings` responderia 409 com contador ativo.
5. **Duas primeiras linhas.** Verdade (completo, 4 forks pendentes) e risco (vizinhos sem código; baixa manual da
   folha; sem `executa`).
