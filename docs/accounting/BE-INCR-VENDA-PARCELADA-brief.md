# BE-INCR-VENDA-PARCELADA — a venda a prazo vira título (BRIEF, servidor e tela)

> **Verdade:** o BRIEF está completo e sem fork pendente. O dono respondeu o F-VP-1 em 22/12/2026: "Cada parcela
> transfere (Recomendado)". A venda lança como hoje, e cada título criado passa o seu valor de `1.1.2.01` para `1.1.2.03`.
> **Risco:** falta o `executa`. E o amarre do PDV só fecha depois da devolução e do cancelamento se o recibo sem caixa e
> o estorno entrarem na soma (VP-2.7); sem isso o diagnóstico acusa diferença com o razão certo.

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`b510de3af`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** na Nova Venda o operador escolhe "a prazo", monta as parcelas (entrada opcional) e finaliza. Cada
  parcela vira um título no contas a receber, com vencimento. Boleto, Pix do Mercado Pago, aging e a futura régua passam
  a alcançar a venda do salão.
- **O que não muda:** venda à vista, venda antiga, pacote, cartão parcelado.
- **O que o dono já decidiu:** F-VP-1, em 22/12: cada parcela transfere o seu valor para `1.1.2.03` (§8).
- **O que vai ao contador, sem travar:** qual código de meio de pagamento a nota leva para a parcela (P-VP-1).
- **Tamanho:** 5 PRs (contrato, abrir e receber, cancelar e devolver, nota fiscal, tela).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`VENDA-PARCELADA`](../plano/nos/VENDA-PARCELADA.md), seção "O que o BRIEF tem de cobrir" (linhas 50-62), mais os nove pontos do roteiro da rodada `D-2026-12-22-LIDER-DE-MERCADO` |
| Autorização | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Aceitar as recomendações, com reconferência (Recomendado)". Campo `autorizacao` do nó: "cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Forks herdados | F-VR-0 (a), F-VR-1 (a), F-VR-2 (a), F-VR-3 (a), F-VR-4 (a), ratificados em 22/12 ([`PRE-ADR-VENDA-RECEBIVEL`](../adr/PRE-ADR-VENDA-RECEBIVEL.md) §2, §3, §10). F-VR-9 (reembolso ou crédito) vale na devolução |
| Insumos lidos | PRE-ADR §0-§3, §10, §11, §14, §15; [`ADR-INCR-AR`](../adr/ADR-INCR-AR-accounts-receivable.md) "Emenda de 2026-12-22"; nós `PAGAMENTO-MISTO` e `ESTORNO-PAGAMENTO`; BRIEF E1 em `origin/dev/e1-devolucao-forks` (#1737); dossiê [`simples-regime-caixa`](../../pesquisas-legais/simples-regime-caixa/relatorio.md); [`TRANSCRICAO-MOC70`](fontes-oficiais/TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md); o código citado na §1 |
| Nós vizinhos | Consome: AR formal (`ReceivableService`), ponte da venda, motor de DynamicTable (só pelo plugin e por preset). É consumido por: `PAGAMENTO-MISTO`, `ESTORNO-PAGAMENTO`, `REGUA-COBRANCA`, cobrança do F5 |

## 1. O que foi medido (22/12/2026, `b510de3af`)

Caminhos a partir de `server/src/`, salvo quando o caminho vem inteiro.

| # | Fato | Onde | Grau |
|---|---|---|---|
| R1 | **Em produção, a conta do `sale.finalized` vem do binding da unidade, não do mapper.** O `server.ts` troca o `AccountingSyncService` antes de ouvir a porta; o alimentador lê todo binding `Active` do banco e cria um `InterpretedEventMapper` por evento. O `SaleFinalizedMapper` só serve ao arranque síncrono e aos testes | `server.ts:44`; `lib/factory.ts:1455-1462, 2804-2807`; `features/accountingBinding/services/AccountingBindingFeederService.ts:75-99` | V |
| R2 | O arquétipo do `sale.finalized` tem um papel fixo no débito (`controle-recebível`). Papel com sub-chave só existe para `caixa-por-metodo` | `features/accountingBinding/domain/archetypes/RevenueRecognitionArchetype.ts:60-64`; `.../interpreter/interpret.ts:166-185` | V |
| R3 | O binding publicado é congelado por sha256 dentro dos kits. A versão 2 foi derivada da 1 por de-para; não se edita binding publicado | `features/accountingBinding/domain/fixtures/bindingPosL8.ts:7-11` | V |
| R4 | O AR formal lança direto, com código de conta fixo, fora do binding: reconhecimento `ar.receivable` (D `1.1.2.03` / C conta do título) e recibo `ar.receipt` | `features/accounting/services/ReceivableService.ts:943-966, 348-351`; `fixtures/ChartOfAccountsFixture.ts:249` | V |
| R5 | O reconcile do AR relança o reconhecimento de **todo** título vivo sem `ar.receivable`, usando a conta gravada em `revenueAccountId` | `ReceivableService.ts:636-675` | V |
| R6 | `createReceivable` exige conta de natureza `Revenue`; o reconcile não confere a natureza | `ReceivableService.ts:929-941, 667-674` | V |
| R7 | Recibo aceita `Cash`, `Pix`, `TED`, `Boleto` e `ProviderBalance`. Cartão não entra. Recibo sem caixa já existe (`DISCOUNT`, `WITHHOLDING`, `SPLIT_IBS_CBS`), e o do split recebe a conta de débito por parâmetro | `features/accounting/models/Receivable.model.ts:94-109`; `models/BankSettlement.model.ts:71`; `ReceivableService.ts:273-278, 308-313` | V |
| R8 | A baixa é um CAS por soma (`OPEN\|PARTIALLY_RECEIVED → RECEIVING`), e o reconcile conclui recibo preso em `RECEIVING` | `ReceivableService.ts:316-322, 694-760` | V |
| R9 | `cancelReceivable` só cancela título `OPEN` e recusa título com cobrança viva no provedor | `ReceivableService.ts:414-433` | V |
| R10 | A ponte da venda roda **depois** do commit do motor, no controller, e não desfaz a venda se falhar. O reprocessamento refaz | `controllers/dynamicTablesController.ts:131-133, 163-166`; `controllers/dynamicTableVersionsController.ts:87`; `features/accounting/services/bridges/SaleSalesAccountingBridge.ts:39-112` | V |
| R11 | Venda `Finalized` com `paymentStatus = 'Paid'` dispara `sale.settled` na ponte e no reprocessamento. `sale.settled` credita `1.1.2.01` pelo total | `services/bridges/SaleSettlementBridge.ts:54`; `jobs/accountingSyncReconcile.job.ts:884, 2038`; `domain/mappers/SaleSettledMapper.ts:99-102` | V |
| R12 | O plugin da venda, ao finalizar, já carrega os itens e calcula o total em centavos. Já exige cliente cadastrado para venda de pacote | `features/dynamicTables/rules/plugins/SalesPlugin.ts:152-181` | V |
| R13 | A venda `Finalized` é imutável para o usuário; só escrita `isSystem` passa | `features/dynamicTables/domain/presets/modules/finance/SalesModule.ts:178-189`; `features/sales/services/RegisterPaymentService.ts:123-130` | V |
| R14 | `paymentStatus` tem `Paid` e `Pending`. `paymentMethod` tem `Credit Card`, `Debit Card`, `Cash`, `Pix`, `Package Balance` | `features/dynamicTables/domain/presets/fields/select/SelectPresets.ts:44, 52` | V |
| R15 | O `sync-preset` acrescenta campo novo e alarga opção de `select` em tabela já instalada. Não muda tipo nem obrigatoriedade | `features/dynamicTables/services/PresetSyncService.ts:155-208` | V |
| R16 | Devolução lança `sale.returned` (D `3.2` / C `1.1.2.01`) pelo total. Cancelamento estorna o `sale.finalized`. Venda paga não cancela; devolve | `domain/mappers/SaleReturnedMapper.ts:23-24`; `services/bridges/SaleReversalBridge.ts:78-111, 133-168`; `SalesPlugin.ts:130-131`; `features/sales/services/SalesCancellationService.ts:79` | V |
| R17 | O amarre do PDV soma as partidas dos eventos `sale.*` em `1.1.2.01` e compara com o saldo da conta | `services/TieOutDiagnosticService.ts:28, 41-52, 214-218` | V |
| R18 | A nota (NF-e e NFC-e) sai com **um** `detPag`: `tPag` do `paymentMethod` da venda e `vPag` = total. O payload não tem o grupo `cobr` | `features/accounting/models/nfeMontagem.ts:46-55, 323`; `services/FiscalDocumentEmissionService.ts:1118-1120, 1206`; `dtos/NfePayloadDto.ts:201-219` | V |
| R19 | Só a montagem da NF-e lê `paymentMethod`. A NFS-e não leva meio de pagamento | `grep -rln paymentMethod features/accounting/{services,models,adapters}` → 4 arquivos, nenhum de NFS-e | I |
| R20 | O Simples pelo caixa é recusado no perfil a partir de 2027. O Presumido pelo caixa já é recusado na apuração | `services/CompanyFiscalProfileService.ts:197-198, 362`; `models/taxAssessmentCalc.ts:592`; `services/PisCofinsAssessmentService.ts:350` | V |
| R21 | A conferência de IBS/CBS lista "venda liquidada sem documento" lendo `sale.settled` | `services/IbsCbsAssessmentService.ts:406-409` | V |
| R22 | As famílias `sales`, `receivables` e `dynamic-tables` são "só dono" no gate do funcionário | `middleware/tenantMemberGate.ts:81, 92, 94` | V |
| R23 | O modal cria a venda em rascunho, grava os itens e finaliza em outra requisição | `my-app/features/dashboard/category-views/finance/hooks/sales/useSalesCreateForm.ts:269-295` | V |

**Correção ao PRE-ADR.** O §2 dizia que o desenho "toca `SaleFinalizedMapper` e a ponte". Pelo R1, o mapper não é o que
roda em produção. A decisão F-VR-0 continua de pé: parcela = `Receivable` em `1.1.2.03`, receita uma vez só. O
**mecanismo** mudou com a resposta do dono ao F-VP-1 (§8), e a emenda nova está no ADR-INCR-AR ("Emenda 2 de 2026-12-22").

## 2. Desenho (F-VP-1 ratificado: transferência por título)

### 2.1 Quem cria o título, quando e com que chave

1. **A intenção fica na venda.** O modal grava na linha da venda `paymentCondition = 'Installments'` e o
   `installmentPlan` (JSON). O plugin valida o plano **na finalização**, na mesma checagem em que já calcula o total
   (R12). É o passo que pode recusar, e vem antes de qualquer efeito. Venda `Finalized` é imutável (R13): o plano
   gravado é a intenção durável.
2. **O título nasce na ponte, depois do commit.** Uma ponte nova, `SaleInstallmentBridge`, roda no controller logo
   depois de `maybeSyncSaleFinalized` (R10). Ela só lê a linha da venda e chama o `ReceivableService`. Nada entra em
   `DynamicTableService`, `RuleContext` ou `RulePlugin` (Contrato §2.1).
3. **Ordem dentro da ponte:**
   (i) confere que o `sale.finalized` existe no razão; se não, para e deixa para o reprocessamento (mesma trava de ordem
   do `SaleSettlementBridge.ts:92-100`);
   (ii) uma transação: resolve a contraparte do cliente e cria os N títulos `OPEN`;
   (iii) um lançamento de abertura por título (`ar.receivable`, chave = id do título): **D `1.1.2.03` / C `1.1.2.01`**;
   (iv) o recibo da entrada, se houver;
   (v) o espelho de `paymentStatus` na venda.

   > **Emenda de 22/12/2026 (PRE-ADR-RECEITA-RECORRENTE, F-RR-1 a).** O lançamento de origem do passo (i) é o
   > `sale.finalized` ou, na venda criada por ciclo de contrato (cabeçalho com `contractCycleRef`, itens do tipo `Plan`),
   > o `contract.cycle.billed`, com `sourceId` igual ao `contractCycleRef`. A venda de ciclo nunca tem `sale.finalized`
   > nem `sale.package.sold`: `maybeSyncSaleFinalized`, `maybeSyncSalePackageSold` e `reconcileSaleSales` saem sem
   > lançar. A abertura do título não muda, e `reconcileInstallmentSales` aceita as duas âncoras. Teste que falharia
   > antes: venda de ciclo finalizada, sem `sale.finalized`, tem um título aberto e Σ títulos em aberto = saldo de
   > `1.1.2.03`. Quem constrói é o `BE-INCR-CONTRATOS-RECORRENTES` (CR-2.2); este BRIEF não ganha item novo.

4. **Chave de idempotência do título:** `@@unique([userId, unitId, originType, originRef, installmentNumber])`, com
   `originType = 'SALE'` e `originRef = saleId`. Segunda tentativa cai em P2002 e é tratada como "já existe".
5. **Chave do recibo da entrada:** `ReceivableReceipt.originKey = 'sale:<saleId>:down:<i>'`, única por escopo.
6. **O que o reprocessamento refaz** (passe novo `reconcileInstallmentSales` no `accountingSyncReconcile.job.ts`, e o
   `reconcileReceivables` que já existe):

| Se caiu depois de… | Estado | Quem retoma | O que refaz |
|---|---|---|---|
| venda finalizada, sem `sale.finalized` | venda a prazo sem receita | `reconcileSaleSales` (já existe) | lança a receita; o passe novo cria os títulos na rodada seguinte |
| receita lançada, sem títulos | `1.1.2.01` com o total | `reconcileInstallmentSales` | cria os N títulos (P2002 = pula) |
| títulos criados, abertura faltando em algum | título `OPEN` sem `ar.receivable` | `reconcileReceivables` (R5) | relança a abertura do que falta |
| abertura feita, entrada sem recibo | título 1 `OPEN` | `reconcileInstallmentSales` | registra o recibo (a `originKey` impede o segundo) |
| recibo criado, lançamento faltando | título `RECEIVING` | `reconcileReceivables` (R8) | lança e conclui |
| tudo feito, espelho errado | `paymentStatus` desatualizado em venda `Finalized` | `reconcileInstallmentSales` | recalcula pelos recibos **com dinheiro** e regrava; venda `Returned` ou `Cancelled` não é tocada (VP-1.5) |

Erro determinístico (período fechado, conta inativa) vira pendência na bandeja do reprocessamento, com alerta, como as
outras pontes (`reportPendingSafely`, `accountingSyncReconcile.job.ts:226`).

### 2.2 Receita uma vez só

Só o `sale.finalized` toca conta de receita. O lançamento de abertura do título mexe em duas contas de ativo. O título
de origem venda grava em `revenueAccountId` o id da conta `1.1.2.01`: é a contrapartida da abertura, e o reconcile (R5,
R6) a relança certa sem mudar de código. O campo fica com nome impreciso; a migração para renomear não compensa (escolha
tomada, §11).

### 2.3 Lançamentos com número

Venda de R$ 300,00 (serviço 200,00 e produto 100,00), entrada de 100,00 e duas parcelas de 100,00.

| Passo | Lançamento | `1.1.2.01` | `1.1.2.03` | Σ títulos em aberto |
|---|---|---|---|---|
| Finaliza (`sale.finalized`) | D `1.1.2.01` 300,00 / C `3.1` 200,00 / C `3.3` 100,00 | 300,00 | 0 | 0 |
| Abre 3 títulos (`ar.receivable` ×3) | D `1.1.2.03` 100,00 / C `1.1.2.01` 100,00, três vezes | 0 | 300,00 | 300,00 |
| Entrada em **Pix** (`ar.receipt`) | D `1.1.1.01` 100,00 / C `1.1.2.03` 100,00 | 0 | 200,00 | 200,00 |
| Entrada em **dinheiro** | D `1.1.1.02` 100,00 / C `1.1.2.03` 100,00 | 0 | 200,00 | 200,00 |
| Entrada em **cartão de débito ou crédito 1×** | D `1.1.2.02` 100,00 / C `1.1.2.03` 100,00 | 0 | 200,00 | 200,00 |
| Parcela 2 por boleto ou Pix | D `1.1.1.01` 100,00 / C `1.1.2.03` 100,00 | 0 | 100,00 | 100,00 |
| Parcela 3 paga no cartão, no balcão | D `1.1.2.02` 100,00 / C `1.1.2.03` 100,00 | 0 | 0 | 0 |

Resíduo (F-VR-2): R$ 100,00 em 3× = 33,33 + 33,33 + **33,34**. `Package Balance` não paga entrada nem parcela (400).

### 2.4 Cancelar e devolver

A parcela não quitada recebe uma **baixa sem caixa** pelo saldo: recibo `kind = 'SALE_REVERSAL'`, D `1.1.2.01` /
C `1.1.2.03`, pelo mesmo caminho do recibo (R7, R8). Depois roda o que já existe (R16), sem mudar o
`SaleReturnedMapper`: o crédito fixo em `1.1.2.01` passa a estar certo, porque o valor voltou para lá.

| Parcela | Na devolução | No cancelamento |
|---|---|---|
| **Aberta** (nada recebido) | baixa sem caixa pelo valor inteiro; termina `RECEIVED`, com o recibo `SALE_REVERSAL` | igual |
| **Vencida** | igual à aberta. Não há juros nem multa na v1 (F-VR-3) | igual |
| **Recebida em parte** | baixa sem caixa só do saldo; o recibo de caixa fica | não acontece: o cancelamento é recusado antes |
| **Paga** | não muda. O recibo é real e fica | não acontece: recusado antes |

Mesmo exemplo, **devolução** com a entrada paga (100,00 em Pix), parcela 2 vencida e parcela 3 a vencer:

| Passo | Lançamento | `1.1.2.01` | `1.1.2.03` |
|---|---|---|---|
| Antes | — | 0 | 200,00 |
| Baixa sem caixa das parcelas 2 e 3 | D `1.1.2.01` 100,00 / C `1.1.2.03` 100,00, duas vezes | 200,00 | 0 |
| `sale.returned` (como hoje) | D `3.2` 300,00 / C `1.1.2.01` 300,00 | **−100,00** | 0 |

Os 100,00 credores em `1.1.2.01` são a entrada que o cliente pagou. É o estado que o F-VR-9 descreve ("o valor fica em
1.1.2.01, como hoje"). Com a entrada em cartão, o número é o mesmo: o débito de `1.1.2.02` fica.

**Cancelamento** (nenhuma parcela recebida): baixa sem caixa das 3 (`1.1.2.01` = 300,00; `1.1.2.03` = 0) e estorno do
`sale.finalized` (D `3.1` 200,00 / D `3.3` 100,00 / C `1.1.2.01` 300,00). Tudo zera.

**Ordem e queda no meio.**

1. Guardas de leitura, antes de mudar o status (podem recusar): título em `RECEIVING` → 409; título com cobrança viva
   no provedor → 409 `RECEIVABLE_HAS_LIVE_CHARGE` (R9); no cancelamento, qualquer recibo de caixa → 400.
2. O status da venda muda (`Cancelled` ou `Returned`). É a intenção gravada.
3. A ponte baixa as parcelas e lança o estorno ou a devolução. Cada passo é idempotente.

Depois do passo 2 nada recusa para sempre. Se um recibo entrar entre o 1 e o 3, a baixa cobre só o saldo que sobrou, e
o valor recebido vira crédito em `1.1.2.01`, como na devolução. Se isso acontecer num **cancelamento**, o passe
`reconcileInstallmentSales` grava a pendência `CANCELLED_SALE_WITH_RECEIPT` com alerta: o razão está certo, e falta
alguém devolver o dinheiro. Cobrança criada entre o 1 e o 3 deixa a parcela em pendência até a cobrança sair. Quem
retoma: `reconcileSaleCancellations` e `reconcileSaleReturns` (já existem) mais o passe novo.

**Fronteiras.**

- **`ESTORNO-PAGAMENTO`:** este BRIEF para em `1.1.2.01`. Não paga o cliente e não cria `2.1.1.02`. O reembolso
  (D `1.1.2.01` / C conta do meio) é daquele nó; o crédito para outra venda é do `PAGAMENTO-MISTO` (F-VR-9).
- **BRIEF E1 (`#1737`):** a venda a prazo recusa item de pacote na finalização. Assim nenhum caminho do E1 (saldo,
  `sale.package.sold`, `sale.package.refund`) encontra título. O PR-1 do E1 (custo e estoque na devolução de produto)
  vale igual para a venda a prazo, porque roda na mesma ponte e não lê pagamento.

### 2.5 Regime de caixa e Simples

- **Simples pelo caixa:** acaba em 01/01/2027 (Res. CGSN 190/2026, art. 9º; dossiê `simples-regime-caixa` item 6). O
  perfil já recusa `CAIXA` de 2027 em diante (R20). O go-live é em 2027. **Não se constrói caixa para a venda a prazo.**
- **Ano de 2026 com perfil no caixa:** a base do DAS lê o recebimento que nasce do `sale.settled`, e a venda a prazo não
  tem `sale.settled`. Para não calcular a menor em silêncio, a apuração pelo caixa **recusa** o mês que tiver título de
  origem venda emitido em ano de perfil `CAIXA` (400 `CAIXA_COM_VENDA_A_PRAZO`). Leitura da sessão, a confirmar: o dono
  não disse isso; decorre de "regra que só vale em 2026 não tem cliente". A lacuna `L-20261204-051040-5a61` trata do
  mesmo buraco no caixa.
- **Presumido pelo caixa:** a apuração já recusa (R20). Nada muda.
- **RBT12, limites e alíquota** seguem por competência, pelo `sale.finalized`. Nada muda.
- **IBS/CBS:** a conferência "venda sem documento" (R21) passa a incluir a venda a prazo que teve recibo de caixa no mês.

### 2.6 Nota fiscal da venda a prazo

Hoje sai um `detPag` com o meio da venda e o total (R18). Passa a sair, **só para venda a prazo**:

| Parte | `indPag` | `tPag` | `vPag` |
|---|---|---|---|
| Entrada (se houver) | 0 (à vista) | o do meio da entrada (`01`, `03`, `04`, `17`) | valor da entrada |
| Parcelas | 1 (a prazo) | `05` crédito loja | soma das parcelas |

Σ `vPag` = `vNF` (regra 865). Sem grupo `cobr`: a NFC-e o proíbe (rej. 760) e o payload não o transcreve (R18).
Fonte: `TRANSCRICAO-MOC70` linhas 136-142 (YA01b, YA02) e 187-190. Grau do `05`: **inferido**; vai ao contador (P-VP-1).
A NFS-e não muda (R19). Venda à vista não muda.

### 2.7 Entrada e o pagamento misto depois

A entrada é a **parcela 1, com vencimento no dia da venda**, recebida na hora por **um** meio. No contrato ela já é uma
lista: `downPayment.receipts[]`, hoje com tamanho exato 1. O título aceita vários recibos (R8) e cada recibo tem a sua
`originKey`. O `PAGAMENTO-MISTO` só precisa soltar o limite da lista; schema, título e chave não mudam.

### 2.8 Lote da onda 1 no mesmo código

| Lacuna | Onde mexe | Ordem |
|---|---|---|
| `a5c1` | `DynamicTableService.ts:799-846` (duas finalizações ao mesmo tempo) | **antes do PR-1.** Sem ela, duas finalizações rodam a ponte duas vezes. Os títulos não duplicam (chave única), mas o estoque sim |
| `84e1` | `useSalesCreateForm.ts:287-297`, `FinanceService.ts:36-56` (nova venda não é atômica) | **antes do PR-4.** O PR-4 mexe no mesmo `submit`; entra depois para não refazer |
| `7c91` | `SalesTable.tsx:250`, `SaleDetailPanel.tsx:129`, `SalesCancellationService.ts:67-73` (cancelar rascunho) | **antes do PR-2 e do PR-4.** O PR-2 mexe no mesmo `transition`; rascunho a prazo não tem título e cancela como qualquer rascunho |
| `8beb` | `useSalesAnalytics.ts:24-39` ("Total Pago") | **já resolvida** na `main` (caixa: `resolvida`; teste `SalesView.totalPago.test.tsx`). O PR-4 mantém esse teste verde: `Partial` não entra no "Total Pago" |

## 3. Checklist numerado

Cada item vira um commit com o id no título.

**PR-0 — contrato**

- **VP-0.1** Migração aditiva: `Receivable` ganha `originType`, `originRef`, `installmentNumber`, `installmentCount`
  (todos opcionais) e o `@@unique` da §2.1; `ReceivableReceipt` ganha `originKey` opcional e
  `@@unique([userId, unitId, originKey])`. Prólogo defensivo de SQLite. Título antigo fica com `NULL` (o SQLite trata
  `NULL` como distinto).
- **VP-0.2** `server/src/lib/installmentPlan.ts`: schema Zod do plano e as funções puras `computeInstallments` e
  `validateInstallmentPlan` (§4). Teste unitário com a tabela de casos da §5.
- **VP-0.3** Presets: campos `paymentCondition`, `paymentTermId` e `installmentPlan` em `sales`; opção `Partial` em
  `paymentStatus`; módulos novos `paymentTerms` e `paymentTermLines` (relação `paymentTermId`, molde
  `SalesItemsMixed.ts:48-50`). Tabela instalada recebe por `sync-preset` e `install-table` (R15).
- **VP-0.4** `RECEIPT_METHOD_ACCOUNTS` ganha `Debit Card` e `Credit Card` → `1.1.2.02`; `SETTLEMENT_KINDS` ganha
  `SALE_REVERSAL`. Snapshot de shape dos DTOs, inserindo sem reordenar.

**PR-1 — abrir e receber**

- **VP-1.1** `SalesPlugin`: na finalização de venda a prazo, valida o plano (`validateInstallmentPlan`), exige
  `customerId`, recusa item de pacote, recusa `paymentTermDays` junto com o plano e grava `dueDate` = último
  vencimento. Usuário não escreve `installmentPlan` em venda à vista. Erros 400 nomeados (§4).
- **VP-1.2** `ReceivableService.createSaleOriginReceivables(scope, input)`: uma transação cria os N títulos e a
  auditoria `receivable.created`; depois, um `ar.receivable` por título (D `1.1.2.03` / C `1.1.2.01`). P2002 na chave
  de origem = já existe.
- **VP-1.3** `SaleInstallmentBridge.maybeOpenSaleInstallments`, chamada nos três pontos do R10, com a ordem da §2.1 e o
  recibo da entrada com `originKey`.
- **VP-1.4** `sale.settled` não roda em venda a prazo: `SaleSettlementBridge`, o filtro do reprocessamento
  (`accountingSyncReconcile.job.ts:2038`), `ReceitaFiscalRecebimentoBridge.ts:147` e `RegisterPaymentService` (400
  `INSTALLMENT_SALE_PAYS_BY_TITLE`). Um predicado só: `isInstallmentSale(data)`.
- **VP-1.5** Espelho de `paymentStatus` (`Pending` → `Partial` → `Paid`): porta opcional no `ReceivableService`,
  implementada em `features/sales`, escrita `isSystem`, chamada depois de registrar e de cancelar recibo. Três regras:
  (i) **só escreve em venda `Finalized`**; em `Returned` ou `Cancelled` não escreve nada; (ii) **conta só recibo com
  dinheiro** (`kind = 'PAYMENT'`, ativo); baixa `SALE_REVERSAL`, desconto e retenção não contam; (iii) o passe
  `reconcileInstallmentSales` usa a mesma função. Motivo: o plugin força `Finalized` quando o pagamento vira `Paid`
  (`SalesPlugin.ts:108-112`), e a escrita `isSystem` passaria: a venda devolvida voltaria a valer como finalizada.
- **VP-1.6** Passe `reconcileInstallmentSales` com a tabela da §2.1 e o registro na bandeja.
- **VP-1.7** Título de origem venda não se cancela à mão (`cancelReceivable` → 400 `SALE_ORIGIN_TITLE_CANCEL_VIA_SALE`)
  e recibo `SALE_REVERSAL` não se cancela à mão.
- **VP-1.8** `TieOutDiagnosticService`: `ar.receivable` e `ar.receipt` entram na lista de origens do amarre do PDV
  (R17). Lançamento do AR que não toca `1.1.2.01` não altera a soma (`TieOutDiagnosticService.ts:38-39`).
- **VP-1.9** Rotas `POST /api/sales/installments/preview` e `GET /api/sales/:id/installments` (§4), com `openapi`, guard
  de contagem de caminhos e a allowlist do `auditCanonical.ts` para os campos novos de `receivable.created`.

**PR-2 — cancelar, devolver e as guardas**

- **VP-2.1** Guarda `assertInstallmentSaleReversible` em `features/accounting/public`, chamada pelo
  `SalesCancellationService` antes da escrita (§2.4, passo 1).
- **VP-2.2** `closeSaleOriginTitles` (baixa sem caixa `SALE_REVERSAL`) chamada pelo `SaleReversalBridge` antes do
  estorno e antes do `sale.returned`; os dois reprocessamentos e o passe novo a refazem.
- **VP-2.3** Pendência `CANCELLED_SALE_WITH_RECEIPT` com alerta.
- **VP-2.4** Título avulso duplicado: `POST /api/receivables` responde 409 `RECEIVABLE_DUPLICATES_SALE_TITLE` quando
  existe título vivo de origem venda com a mesma contraparte, o mesmo valor e o mesmo vencimento, salvo
  `confirmNotSaleDuplicate: true` (gravado na auditoria). `documentNumber` começando por `VENDA-` é recusado (400).
- **VP-2.5** Apuração do Simples pelo caixa recusa o mês com título de origem venda (§2.5).
- **VP-2.6** Conferência de IBS/CBS inclui a venda a prazo com recibo de caixa no mês (§2.5).
- **VP-2.7** Amarre do PDV depois de devolver e de cancelar: o estorno (`sourceType = 'reversal'`,
  `PostingService.ts:699`) conta na soma quando o lançamento estornado é de origem do PDV. Fecha junto a lacuna
  `L-20261222-140514-317d` (cancelar venda comum já diverge pelo total). As duas faltas se anulam hoje no cancelamento
  da venda a prazo; por isso o recibo (VP-1.8) e o estorno entram com o mesmo teste. Números do exemplo da §2.4:
  devolução, soma = 300 − 300 + 200 − 300 = −100,00 = razão; cancelamento, 300 − 300 + 300 − 300 = 0 = razão.

**PR-3 — nota fiscal**

- **VP-3.1** `nfeMontagem` e `FiscalDocumentEmissionService`: `detPag` da venda a prazo conforme a §2.6; venda à vista
  byte a byte igual a hoje.

**PR-4 — tela**

- **VP-4.1** Nova Venda: escolha "à vista / a prazo"; a prazo mostra número de parcelas, intervalo em dias, primeira
  data, entrada (valor e meio) e a lista editável. A lista vem do `preview`. A soma fica travada no total: ao editar
  uma parcela, a diferença vai para a última; "Finalizar" só habilita com diferença zero.
- **VP-4.2** Condição salva (`paymentTerms`) preenche os campos; sem tabela instalada, o seletor não aparece.
- **VP-4.3** Painel da venda: parcelas com número, vencimento, valor, recebido e estado; atalho para receber e para
  cobrar (modais do AR que já existem).
- **VP-4.4** Contas a receber: filtro "origem: venda" e, na linha, "parcela n/N" com link para a venda. As parcelas do
  cliente são esse filtro mais o de contraparte, que já existe (`ReceivableDto.ts:161`).
- **VP-4.5** `CreateReceivableModal`: mostra o 409 de duplicado com a parcela encontrada e o botão "criar mesmo assim".
- **VP-4.6** `Partial` em todo lugar que mostra `paymentStatus`; textos em `finance_view.json` e `accounting.json`,
  pt e en.

## 4. Contratos (esboço em Zod)

```ts
// server/src/lib/installmentPlan.ts — puro, sem Prisma (o plugin e a ponte importam daqui, como lib/saleLine)
const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly);
const Cents = z.number().int().positive().max(MAX_CENTS);
export const DownPaymentMethod = z.enum(['Cash', 'Pix', 'Debit Card', 'Credit Card']);
export const InstallmentPlanSchema = z.object({
  version: z.literal(1),
  downPayment: z.object({
    receipts: z.array(z.object({ method: DownPaymentMethod, amountCents: Cents }).strict()).length(1), // misto solta o limite
  }).strict().nullable(),
  installments: z.array(z.object({ number: z.number().int().min(1), dueDate: DateOnly, amountCents: Cents }).strict())
    .min(1).max(24),
}).strict();
// validateInstallmentPlan(plan, { totalCents, saleDate }) → erros nomeados:
//   INSTALLMENT_SUM_MISMATCH · INSTALLMENT_DATE_BEFORE_SALE · INSTALLMENT_DATES_NOT_ASCENDING · INSTALLMENT_NUMBERS_NOT_SEQUENTIAL
// computeInstallments({ totalCents, baseDate, downPaymentCents, count, intervalDays, firstDueDate })
//   → { number, dueDate, amountCents }[]  · invariante: Σ + entrada === totalCents; resíduo na última (F-VR-2)

// POST /api/sales/installments/preview — não grava nada
export const InstallmentPreviewSchema = z.object({
  tableId: z.string().cuid(), saleDate: DateOnly, totalCents: Cents,
  downPaymentCents: z.number().int().min(0).default(0),
  count: z.number().int().min(1).max(24), intervalDays: z.number().int().min(1).max(365), firstDueDate: DateOnly,
}).strict();

// GET /api/sales/:id/installments?tableId= → { saleId, paymentStatus, installments: [{ receivableId, number, count,
//   dueDate, amountCents: string, receivedCents: string, status, closedBySaleReversal: boolean }] }

// POST /api/receivables — campo novo
confirmNotSaleDuplicate: z.boolean().optional()

// Linha da condição salva (DynamicTable, F-VR-1 a). `delayType` fica fora da v1: só dias corridos.
PaymentTermLine = { paymentTermId: relation, sequence: int ≥ 1, kind: 'PERCENT' | 'FIXED' | 'BALANCE',
                    valueBps?: int 0..10000, valueCents?: int ≥ 1, days: int ≥ 0 }
```

**Bordas.**

| Borda | Resposta |
|---|---|
| Dado antigo | Venda sem `paymentCondition` é à vista: nada muda, não migra. Título sem `originType` é avulso ou do CRM: nada muda |
| Repetição | Finalizar de novo, rodar a ponte de novo ou o reprocessamento: a chave de origem e a `originKey` impedem o segundo título e o segundo recibo. `preview` não grava |
| Concorrência | Ponte e reprocessamento juntos: quem perde o P2002 ou o CAS do recibo trata como feito. Recibo durante a devolução: §2.4 |
| Uso errado | Plano inválido → 400 com o código da lista; venda inexistente ou de outro dono → 404 (mesma guarda de `RegisterPaymentService.ts:55-58`); `tableId` errado → 404; meio `Package Balance` → 400 `INSTALLMENT_METHOD_UNSUPPORTED`; item de pacote → 400 `INSTALLMENT_SALE_PACKAGE_UNSUPPORTED`; cliente simples → 400 `INSTALLMENT_SALE_REQUIRES_CUSTOMER` |
| Quem pode | Dono da conta. As rotas novas ficam em `sales` e `receivables`, que são "só dono" (R22). **Este BRIEF não abre nada ao funcionário.** Recibo e cancelamento seguem `canManageReceivable` |
| Código de erro | Todo erro de regra dentro da sessão é 400, 404 ou 409. Nunca 401 |
| Contagem | Máximo de 24 parcelas, conferido no schema antes de qualquer escrita. É limite que recusa |
| Efeito ao lado | Só a ponte e o reprocessamento criam título de origem venda. Só a porta do VP-1.5 escreve o espelho. Só o `SaleReversalBridge` cria recibo `SALE_REVERSAL` |
| Formato gravado | `documentNumber = 'VENDA-<saleId>-<n>/<N>'`; `description = 'Venda a prazo — parcela n/N'`; valores do plano em centavos inteiros; datas `YYYY-MM-DD` lidas como escritas (`saleDayAsWritten`) |

## 5. Testes-guarda que falhariam hoje

1. Venda a prazo finalizada tem **um** lançamento em conta de receita, e `Σ títulos em aberto = saldo de 1.1.2.03`
   depois de cada passo da §2.3 (integração, `--runInBand`).
2. Rodar `reconcileReceivables` depois de abrir os títulos **não** lança nada em `3.x` (R5).
3. Marcar a venda a prazo como `Paid` pelo espelho e rodar o reprocessamento **não** cria `sale.settled` (R11).
4. Devolução com a entrada paga deixa `1.1.2.01` credor em exatamente 100,00 e `1.1.2.03` em zero (§2.4).
5. Queda entre criar os títulos e lançar a abertura: o reprocessamento termina e roda uma segunda vez sem efeito.
6. `computeInstallments(10000, 3×)` devolve 3333, 3333, 3334; soma com a entrada é sempre o total.
7. `detPag` da venda a prazo soma `vNF`; o da venda à vista é igual ao de hoje.
8. Entrada no cartão debita `1.1.2.02`, não `1.1.1.01`.

## Critérios de aceite (DoR)

1. **Dado** uma venda em rascunho de R$ 300,00 com cliente cadastrado e plano "entrada 100,00 em Pix + 2× 100,00",
   **quando** ela é finalizada, **então** existem 3 títulos de origem venda, o razão tem um lançamento de receita de
   300,00, `1.1.2.03` tem 200,00 e a venda mostra `Partial` — *Verificação:* `*.acceptance.test.ts`
2. **Dado** essa venda, **quando** a parcela 2 é recebida por boleto, **então** o lançamento é D `1.1.1.01` /
   C `1.1.2.03` de 100,00 e `Σ títulos em aberto = saldo de 1.1.2.03` — *Verificação:* `*.integration.test.ts`
3. **Dado** uma venda a prazo com a entrada no cartão de débito, **quando** finaliza, **então** o recibo debita
   `1.1.2.02` — *Verificação:* `*.integration.test.ts`
4. **Dado** uma venda a prazo com todas as parcelas recebidas, **quando** o reprocessamento roda, **então** não existe
   `sale.settled` para ela e `1.1.2.01` não muda — *Verificação:* `*.integration.test.ts`
5. **Dado** um plano cuja soma difere do total em 1 centavo, **quando** a venda é finalizada, **então** a resposta é
   400 `INSTALLMENT_SUM_MISMATCH`, a venda continua em rascunho e nenhum título existe — *Verificação:* `*.integration.test.ts`
6. **Dado** uma venda a prazo já com títulos, **quando** a ponte ou o reprocessamento roda de novo, **então** o número
   de títulos, de recibos e de lançamentos não muda (repetição) — *Verificação:* `*.integration.test.ts`
7. **Dado** que o lançamento de abertura da parcela 2 falhou (falha externa simulada no `postEntry`), **quando** o
   reprocessamento roda, **então** a abertura é lançada uma vez e o amarre fecha — *Verificação:* `*.integration.test.ts`
8. **Dado** uma venda a prazo com a entrada paga e duas parcelas abertas, uma vencida, **quando** é devolvida,
   **então** as duas recebem baixa sem caixa, `1.1.2.03` zera e `1.1.2.01` fica credor em 100,00 — *Verificação:* `*.acceptance.test.ts`
9. **Dado** uma venda a prazo com uma parcela recebida, **quando** se pede o cancelamento, **então** a resposta é 400
   e nada muda — *Verificação:* `*.integration.test.ts`
10. **Dado** um título de origem venda com cobrança viva, **quando** se pede a devolução, **então** a resposta é 409
    `RECEIVABLE_HAS_LIVE_CHARGE` e o status da venda não muda — *Verificação:* `*.integration.test.ts`
11. **Dado** uma venda de outra unidade ou de outro dono, **quando** se pede `GET /api/sales/:id/installments`,
    **então** a resposta é 404 e nenhum dado sai (multiunidade) — *Verificação:* `*.integration.test.ts`
12. **Dado** um funcionário autenticado, **quando** chama qualquer rota nova, **então** recebe 403
    `MEMBER_ROUTE_NOT_ENABLED` e nunca 401 (permissão) — *Verificação:* `*.test.ts`
13. **Dado** um título vivo de origem venda, **quando** alguém cria um título avulso com a mesma contraparte, o mesmo
    valor e o mesmo vencimento, **então** recebe 409, e com `confirmNotSaleDuplicate` o título é criado e a auditoria
    registra a confirmação — *Verificação:* `*.integration.test.ts`
14. **Dado** uma venda a prazo com entrada em Pix, **quando** a NFC-e é montada, **então** há dois `detPag`
    (`indPag` 0 com `tPag` 17; `indPag` 1 com `tPag` 05) e a soma é `vNF` — *Verificação:* `*.test.ts`

15. **Dado** a devolução do critério 8 e o cancelamento de uma venda a prazo sem recibo, **quando** o diagnóstico de
    amarre roda, **então** a verificação `pos_receivable` tem diferença 0 nos dois casos, e também no cancelamento de
    uma venda à vista — *Verificação:* `*.integration.test.ts`
16. **Dado** uma venda a prazo devolvida ou cancelada, **quando** as baixas sem caixa terminam, um recibo tardio de
    cobrança entra e o reprocessamento roda duas vezes, **então** o `status` da venda continua `Returned` ou
    `Cancelled` e o `paymentStatus` não muda — *Verificação:* `*.integration.test.ts`

- [ ] Lista de parcelas vazia mostra o texto de vazio; carregando mostra esqueleto; erro mostra "tentar de novo"; 403 mostra "sem permissão" — *Verificação:* `vitest`
- [ ] A 375 px o editor de parcelas não tem rolagem horizontal e todo controle tem alvo de toque de pelo menos 24 × 24 px (WCAG 2.2 AA, 2.5.8) — *Verificação:* `runbook-tela`
- [ ] Só com teclado dá para escolher "a prazo", editar uma parcela e finalizar; o foco volta ao campo com erro — *Verificação:* `vitest`
- [ ] "Finalizar" fica desabilitado enquanto a soma das parcelas difere do total, e a diferença aparece em texto — *Verificação:* `vitest`
- [ ] Toda chave nova existe em pt e em en — *Verificação:* `vitest`
- [ ] Venda à vista e venda antiga: o modal, a lista e a nota saem iguais a hoje — *Verificação:* `vitest`

- [ ] **Não funcional:** `GET /api/sales/:id/installments` responde com p95 ≤ 500 ms no servidor, medido com 50 mil lançamentos no tenant (alvo "Desempenho, lista" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** diferença entre `Σ títulos em aberto` e o saldo de `1.1.2.03` = 0 centavo em todos os passos dos critérios 1 a 8 (alvo "Exatidão monetária" do destino §14) — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Venda parcelada com juros, multa e mora (F-VR-3).
- Cartão de crédito parcelado (F-VR-4, `CONC-ADQUIRENTE`).
- Entrada com mais de um meio, troco, pagamento a maior e crédito do cliente (`PAGAMENTO-MISTO`).
- Reembolso e disputa (`ESTORNO-PAGAMENTO`). Régua (`REGUA-COBRANCA`).
- Venda a prazo com item de pacote (`L-20261222-133308-8dbd`).
- Grupo `cobr` na NF-e 55 (`L-20261222-133309-9b2e`).
- Devolução parcial de venda (não existe hoje para venda nenhuma).
- Migração de venda antiga. Abrir rota ao funcionário. Vencimento "fim do mês" na condição salva.
- Regime de caixa para a venda a prazo (§2.5).

## 6. Fases, e o que a revisão deve conseguir provar

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | VP-0.1 a 0.4 | `npx jest src/lib/__tests__/installmentPlan.test.ts --selectProjects unit`; `npx tsc --noEmit`; migração aplicada num banco com título antigo | nenhum título antigo muda; snapshot de DTO sem reordenar | fecha com a migração e o teste puro verdes |
| **PR-1** | VP-1.1 a 1.9 | teste de integração dos critérios 1 a 7, 11 e 12, com `--runInBand`; `npm run check:arch` | uma receita por venda; `Σ aberto = saldo 1.1.2.03`; nada de `accounting` importado por `features/dynamicTables/**`; venda à vista sem diff de lançamento | fecha antes de cancelar e devolver |
| **PR-2** | VP-2.1 a 2.7 | integração dos critérios 8, 9, 10, 13, 15 e 16 | o `SaleReturnedMapper` não muda; `1.1.2.03` zera na devolução; nenhum efeito antes da guarda; amarre do PDV com diferença 0; venda devolvida não volta a `Finalized` | fecha com as guardas |
| **PR-3** | VP-3.1 | `npx jest src/features/accounting/models/__tests__/nfeMontagem.test.ts --selectProjects unit` (critério 14) | payload da venda à vista idêntico | sessão curta; revisor fiscal |
| **PR-4** | VP-4.1 a 4.6 | `npx vitest run` nos testes da pasta `sales` e do AR; build de produção | `SalesView.totalPago.test.tsx` verde; paridade pt/en | fecha a entrega |

Todos saem da `main` e voltam para ela. Nenhum precisa de `integration/*`: PR-0 só acrescenta, e a venda a prazo só
existe na tela depois do PR-4. PR-1, PR-2 e PR-3: `revisor-independente` obrigatório (dinheiro e documento fiscal).

### Fichas

| Campo | PR-0 | PR-1 | PR-2 | PR-3 | PR-4 |
|---|---|---|---|---|---|
| Branch | `dev/vp-0-contrato` | `dev/vp-1-abrir-receber` | `dev/vp-2-cancelar-devolver` | `dev/vp-3-nota` | `dev/vp-4-tela` |
| Destino | `main` | `main` | `main` | `main` | `main` |
| Sobreposição | quem mexer em `schema.prisma` (motor da folha, B1) | lote da onda 1: `a5c1` | lote da onda 1: `7c91`; #1737 (`SaleReversalBridge`) | nenhuma | lote da onda 1: `84e1`, `7c91` |
| Dependências | nenhuma (F-VP-1 ratificado em 22/12) | PR-0; `a5c1` | PR-1; `7c91` | PR-1 | PR-1, PR-2; `84e1` |
| Tamanho | cerca de 12 arquivos, 450 linhas | 15 arquivos, cerca de 800 linhas | cerca de 12 arquivos, 600 linhas | 4 arquivos, 150 linhas | cerca de 14 arquivos, 750 linhas |
| Aprovação | revisor (migração em dinheiro) | revisor | revisor | revisor (lei) | verde |
| Depois de pronto | rodar a migração; nada visível | `sync-preset` de `sales` e `install-table` das condições; ainda sem tela | devolver e cancelar venda a prazo fecham o razão | a nota da venda a prazo sai com dois `detPag` | o operador vende a prazo |
| Se der errado | `git revert`; as colunas ficam vazias | `git revert`; títulos já criados seguem válidos e recebíveis pelo AR | `git revert`; baixas já lançadas ficam | `git revert`; nota emitida não volta | `git revert` |

## 7. Dado que já existe e como reverter

- Venda antiga e venda à vista: sem `paymentCondition`, seguem em `1.1.2.01`. Nenhum dado é reescrito.
- Tabela `sales` instalada: recebe os campos por `sync-preset` (só acrescenta). Sem o sync, o modal não mostra "a prazo".
- Reverter o código não apaga título, recibo nem lançamento. Título de origem venda criado segue recebível pela tela
  do AR. As colunas novas ficam órfãs e inofensivas.

## 8. Forks

**Nenhum fork pendente.**

### F-VP-1 — como o valor da venda a prazo chega a `1.1.2.03` (arquitetura) — **RATIFICADO (dono, 22/12/2026)**

Resposta do dono, chat, 22/12/2026, questionário: **"Cada parcela transfere (Recomendado)"** — "A venda lança como hoje
e cada parcela criada passa o seu valor para clientes a prazo. Venda à vista não muda e nenhuma unidade precisa ser
reconfigurada. Custo: um lançamento a mais por parcela e um ajuste no que você aprovou."

O que ficou decidido: o `sale.finalized` não muda; cada título de origem venda abre com D `1.1.2.03` / C `1.1.2.01`.
Motivo: a conta do `sale.finalized` é dado de binding por unidade (R1 a R3), e a emenda de 22/12 descrevia a troca pelo
mapper. O "ajuste no que você aprovou" é a "Emenda 2 de 2026-12-22" do ADR-INCR-AR, neste mesmo PR.

A opção descartada (trocar o débito do próprio `sale.finalized`) pedia binding versão 3 em todos os kits e ativação em
cada unidade. Não vale mais e nenhum item deste BRIEF depende dela.

**Outra origem de título no futuro.** O contrato aceita origem nova sem refazer nada: `originType` é texto, a chave
única já inclui `originType`, e a abertura D `1.1.2.03` / C `1.1.2.01` serve a qualquer valor que esteja devedor em
`1.1.2.01` (caso do F-E1D-11, pacote não pago e usado em parte, que **não** é planejado aqui). Condição: toda origem
grava `installmentNumber` (1 quando o título é único), porque o SQLite trata `NULL` como distinto na chave.

## 9. Pendente de validação externa

| # | Ponto | Pergunta exata | Trava o quê |
|---|---|---|---|
| P-VP-1 | `tPag` da parcela do crediário próprio | Contador: "Venda a consumidor com parte a prazo, recebida depois pelo próprio salão por boleto ou Pix: o `detPag` da parcela leva `tPag` 05 (crédito loja), 15 (boleto) ou 91 (pagamento posterior)?" | Nada. O VP-3.1 sai com `05` numa constante só |
| P-VP-2 | Conferência do item 7 da apuração de IBS/CBS com venda a prazo | Contador: "Para apontar venda sem documento fiscal, a venda a prazo conta no mês da venda ou no mês do recebimento?" | Nada. O VP-2.6 usa o mês do recebimento, igual à venda à vista |

## 10. Insumos ausentes

- Não li como o `CollectionChargeService` reage a título que termina `RECEIVED` por baixa sem caixa enquanto a cobrança
  está viva. A guarda da §2.4 evita o caso comum; o caso de corrida fica em pendência. Grau: assumido.
- Não medi se algum relatório soma `ReceivableReceipt` como dinheiro sem filtrar `kind`. O implementador roda
  `git grep -n "receipts" -- server/src/features/accounting/services` no PR-2 e filtra `SALE_REVERSAL` onde houver.
- Odoo e ERPNext não foram relidos nesta sessão; valem as referências do PRE-ADR §3 (22/10).

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

- Venda a prazo exige cliente cadastrado (molde: pacote, R12).
- Máximo de 24 parcelas; só dias corridos na condição salva.
- Parcela não quitada fecha por baixa sem caixa, não por `CANCELLED` (um mecanismo só, cobre a recebida em parte).
- `Partial` não entra no "Total Pago" da tela de vendas.
- Título avulso duplicado: 409 com confirmação, em vez de proibição seca.
- `revenueAccountId` não é renomeado.
- O espelho de `paymentStatus` é conveniência; a verdade é o título.

## 12. Achados fora de escopo

- `L-20261222-133308-8dbd` — venda a prazo com pacote.
- `L-20261222-133309-9b2e` — grupo `cobr` na NF-e 55.
- Já na caixa: `L-20261204-051040-5a61` (caixa do Simples e recebimento fora do subrazão de vendas).
- Já na caixa e tratada no VP-2.7: `L-20261222-140514-317d` (cancelar venda comum deixa o amarre do PDV divergente).

## 13. Dependências de merge

- `a5c1` · antes do PR-1 · duas finalizações rodam a ponte e o estoque duas vezes.
- `7c91` · antes do PR-2 e do PR-4 · conflito em `SalesCancellationService.transition` e nos botões de cancelar.
- `84e1` · antes do PR-4 · conflito no `submit` do modal.
- `#1737` (BRIEF E1) · sem ordem · os dois param em `1.1.2.01`; se o código do E1 sair antes, o PR-2 refaz o diff do `SaleReversalBridge`.
- Emenda 2 ao ADR-INCR-AR · já está no PR deste BRIEF · sem ela o ADR diria o contrário do código.
- `L-20261222-140514-317d` · junto, no PR-2 (VP-2.7) · consertar só o recibo ou só o estorno abre diferença no cancelamento.
- PR-0 → PR-1 → PR-2 e PR-3 (em qualquer ordem) → PR-4.

## 14. Write-set

- **PR-0:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/installmentPlan.ts`,
  `server/src/lib/__tests__/installmentPlan.test.ts`, `server/src/features/dynamicTables/domain/presets/**`,
  `server/src/features/accounting/models/Receivable.model.ts`, `server/src/features/accounting/models/BankSettlement.model.ts`,
  `server/src/features/accounting/repositories/*Receivable*`, `server/test/helpers/**`.
- **PR-1:** `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts`,
  `server/src/features/accounting/services/ReceivableService.ts`,
  `server/src/features/accounting/services/bridges/SaleInstallmentBridge.ts`,
  `server/src/features/accounting/services/bridges/SaleSettlementBridge.ts`,
  `server/src/features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge.ts`,
  `server/src/features/accounting/services/TieOutDiagnosticService.ts`, `server/src/features/accounting/public/**`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/features/sales/**`,
  `server/src/controllers/{dynamicTablesController,dynamicTableVersionsController,salesController}.ts`,
  `server/src/routes/sales.ts`, `server/src/routes/docs/sales.paths.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`.
- **PR-2:** `server/src/features/accounting/services/bridges/SaleReversalBridge.ts`,
  `server/src/features/accounting/services/ReceivableService.ts`, `server/src/features/accounting/dtos/ReceivableDto.ts`,
  `server/src/features/sales/services/SalesCancellationService.ts`,
  `server/src/features/accounting/services/SimplesApuracaoService.ts`,
  `server/src/features/accounting/services/IbsCbsAssessmentService.ts`,
  `server/src/features/accounting/services/TieOutDiagnosticService.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`.
- **PR-3:** `server/src/features/accounting/models/nfeMontagem.ts`,
  `server/src/features/accounting/services/FiscalDocumentEmissionService.ts`.
- **PR-4:** `my-app/features/dashboard/category-views/finance/**`, `my-app/features/accounting/components/**`,
  `my-app/public/locales/{pt,en}/{finance_view,accounting}.json`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/docs/sales.paths.ts`.

## 15. Frase de `executa`

> "Executa o BE-INCR-VENDA-PARCELADA, PR-0 a PR-4, depois de `a5c1`, `7c91` e `84e1`, sem merge."

## 16. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: os nove pontos do roteiro estão na §2 e viram itens na §3.
2. **Graus:** na §1, por linha. O que não li está na §10.
3. **Caso adversarial tentado:** "o reconcile do AR relança a receita do título de venda". Li `ReceivableService.ts:636-675`:
   relança, sim, com a conta gravada. Por isso o título de origem venda grava `1.1.2.01` como contrapartida.
4. **Checagem que teria falhado:** busquei quem monta os mappers com dois termos (`initializeAccountingSyncFromBindings`
   e `InterpretedEventMapper`). Se o `SaleFinalizedMapper` fosse o de produção, o F-VP-1 não teria existido.
   Na rodada 2: refiz os números do amarre do PDV com a regra do VP-2.7 (−100,00 e 0); sem o estorno na soma, o
   cancelamento daria −300,00 contra razão 0.
5. **Duas primeiras linhas:** verdade e risco, no topo.
