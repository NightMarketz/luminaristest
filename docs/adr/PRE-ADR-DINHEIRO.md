# PRE-ADR-DINHEIRO — Tesouraria, conciliação de adquirente e alçada de pagamento

- **Data:** 2026-12-22
- **Status:** **Accepted em 2026-12-22.** Os cinco forks estão `RATIFICADO (dono, 22/12/2026)`, todos na opção
  recomendada: F-DN-1 (a), F-DN-2 (a), F-DN-3 (a), F-DN-4 (a) e F-DN-5 (b). Nenhum código autorizado: falta o BRIEF de
  cada nó e o `executa`.
- **Ratificação:** dono, chat, 2026-12-22, questionário. F-DN-2: *"Já na venda (Recomendado)"*. F-DN-1, 3, 4 e 5:
  *"Aceitar as 5 (Recomendado)"*. Cédula com as falas inteiras:
  [`D-2026-12-22-DINHEIRO-FORKS`](../plano/decisoes/D-2026-12-22-DINHEIRO-FORKS.md).
- **Nós (nascidos em 22/12/2026, com a ratificação):** [`TESOURARIA`](../plano/nos/TESOURARIA.md),
  [`CONC-ADQUIRENTE`](../plano/nos/CONC-ADQUIRENTE.md), [`ALCADA-PAGAMENTO`](../plano/nos/ALCADA-PAGAMENTO.md) e
  [`REPASSE-PARCEIRO`](../plano/nos/REPASSE-PARCEIRO.md), que recebe o F-DN-2 (§3.7).
- **Autorização:** dono, chat, 2026-12-22, questionário e plano aprovado: *"Plano agora, código depois (Recomendado)"* e
  *"Passar o Odoo na régua inteira"*. A nota
  [`D-2026-12-22-LIDER-DE-MERCADO`](../plano/decisoes/D-2026-12-22-LIDER-DE-MERCADO.md), tabela "O que fica autorizado",
  traz a linha **"Dinheiro | PRE-ADR novo | `TESOURARIA`, `CONC-ADQUIRENTE`, `ALCADA-PAGAMENTO`"**.
- **Passo 1 (a autorização cobre o item?):** cobre este PRE-ADR, só documento. Não cobre BRIEF nem código. Nenhum dos
  três nós tem nota em `docs/plano/nos/`: pela regra do vault, a nota nasce depois da resposta do dono. Na primeira
  versão não havia nota; com a ratificação, nasceram as quatro. **BRIEF ainda não existe.**
- **Autor:** `sessao-planejamento` (agente). Os forks são do dono.
- **Base:** `origin/main` = `d0d83da9c` (22/12/2026). Todo `arquivo:linha` foi aberto nesta base, salvo nota.
- **Dossiê legal:** [`pesquisas-legais/pre-adr-dinheiro/relatorio.md`](../../pesquisas-legais/pre-adr-dinheiro/relatorio.md)
  (citado como [Dnn]). A compensação reusa o dossiê `pesquisas-legais/venda-recebivel/`.
- **Graus:** **V** = li o arquivo nesta sessão · **I** = inferido · **A** = assumido.

## TLDR

**Em duas linhas.** Hoje o sistema conhece uma só conta de banco e uma só de caixa por unidade, escritas no código
(`1.1.1.01` e `1.1.1.02`), e **nada baixa a conta do cartão** (`1.1.2.02`): toda venda no cartão entra nela e fica lá
para sempre. O risco principal deste desenho é a migração da conta bancária: ela não pode mudar nenhum saldo já lançado,
e o SQLite não desfaz migração pela metade.

**O que se propõe.**

1. **`TESOURARIA`:** uma entidade `BankAccount` (banco, caixa físico ou saldo em provedor), **uma por conta folha do
   plano**. O saldo de cada conta é o saldo da folha no razão: não existe segundo número. Sobre ela: escolher a conta
   no pagamento e no recebimento, transferência, sessão de caixa (abertura, sangria, suprimento, conferência),
   adiantamento a fornecedor e compensação a pagar × a receber (F-VR-15 (a), já ratificado). O repasse ao
   profissional-parceiro saiu para o nó `REPASSE-PARCEIRO` (§3.7).
2. **`CONC-ADQUIRENTE`:** cadastro da maquininha e das taxas, uma agenda de recebíveis de cartão por parcela, leitura
   do extrato da adquirente e baixa de `1.1.2.02` com a taxa separada. A taxa cobrada é comparada com a contratada.
3. **`ALCADA-PAGAMENTO`:** pagamento de funcionário acima de um valor vira pedido; outra pessoa aprova. O dono paga
   direto, como já vale na aprovação de lançamentos.

Nenhum nó está coberto pelo que existe: os três ficam, e o repasse ao parceiro ganhou nó próprio. Os 5 forks foram
ratificados (§8). São cerca de 33 PRs (§10).

---

## 1. O que existe hoje

Abreviações: `ACC/` = `server/src/features/accounting/` · `schema` = `server/prisma/schema.prisma`.

| # | Fato | Grau | Onde |
|---|---|---|---|
| E1 | `PaymentAccount` é a conta de **cobrança** num provedor. O único provedor é o Mercado Pago. Guarda credencial cifrada e um `glAccountId` imutável. | V | `schema:3269-3298` (`provider` em `:3273`, `glAccountId` em `:3275`) |
| E2 | `BankStatement` (extrato importado) guarda o próprio `glAccountId`, escolhido a cada importação, e um `paymentAccountId` opcional. Não há cadastro de conta bancária. | V | `schema:1052-1074` (`:1056`, `:1066`); `ACC/services/ReconciliationService.ts:114-120` |
| E3 | A conciliação só casa linha de extrato com lançamento **na mesma conta folha** do extrato. | V | `ACC/services/ReconciliationService.ts:425` |
| E4 | No contas a pagar, o meio de pagamento escolhe a conta por um **mapa fixo no código**: `Cash` → `1.1.1.02`; `Pix`, `TED` e `Boleto` → `1.1.1.01`. O pagamento não guarda conta. | V | `ACC/models/Payable.model.ts:163-168`; `schema:1342-1360` |
| E5 | No contas a receber vale o mesmo mapa. Só o recibo `ProviderBalance` guarda a conta (`debitAccountId`), vinda da `PaymentAccount`. | V | `ACC/models/Receivable.model.ts:94-109`; `schema:1425` |
| E6 | Na venda, a conta do meio **não vem do `SaleSettledMapper`**. Vem do vínculo contábil gravado por unidade (`AccountingBinding`), papel `caixa-por-metodo:<meio>`. A classe do mapper não tem `sync()` chamado em produção. | V | `server/src/lib/factory.ts:2789`; `server/src/features/accountingBinding/domain/interpreter/interpret.ts:179-185`; `schema:1632` |
| E7 | O contador já pode trocar a conta de um papel, por unidade, com motivo. Serve para apontar `caixa-por-metodo:Pix` para outra folha. | V | `server/src/features/sectorKits/dtos/RoleAccountOverrideDto.ts:12-18`; `server/src/routes/accounting-kit.ts:13` |
| E8 | Cartão de débito e de crédito debitam `1.1.2.02 A Receber Cartão / Adquirente` pelo valor **bruto**. | V | `ACC/domain/mappers/SaleSettledMapper.ts:41-42`; `ACC/fixtures/ChartOfAccountsFixture.ts:37` |
| E9 | **Nada baixa `1.1.2.02` pelo repasse da adquirente.** A baixa pelo extrato do Mercado Pago atende só título do contas a receber. **Mas a conta é creditada pelo estorno:** o cancelamento da venda estorna o `sale.settled` em espelho, e o espelho credita `1.1.2.02` pelo bruto. Pelo fluxo de tela esse ramo hoje não roda, porque o plugin da venda recusa cancelar venda paga; não provei que nenhum outro caminho o alcança (o reprocessamento em `accountingSyncReconcile.job.ts:1942` não foi lido até o fim). | V para o código do estorno e para a recusa do plugin; I para "não roda hoje". *Corrigido na rodada 1 da revisão: a primeira versão dizia "nenhum serviço credita", e a busca era só pelo código da conta, que não pega estorno* | `ACC/services/bridges/SaleReversalBridge.ts:97-104`; `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts:119-122, 129-132`; `ACC/services/BankSettlementService.ts:161`; `schema:2548-2589` |
| E9b | A venda paga pode ser **devolvida**, inclusive em cartão com o dinheiro ainda por vir. A devolução lança `D 3.2 / C 1.1.2.01` e **não toca** o `sale.settled` nem `1.1.2.02`. A guarda só barra pacote (vendido ou usado como pagamento). O recebimento ainda não liquidado é anulado no subrazão do Simples, não barra (dono, 17/12). *Corrigido em 22/12: a versão anterior dizia que o cartão ficava barrado por prazo; quem faz essa conta, `pendenteEm`, não tem chamador, e o comentário do plugin que diz o contrário está velho (`L-20261222-175614-82df`)* | V | `ACC/services/bridges/SaleReturnGuard.ts:4-10, 29-37`; `ACC/services/ReceitaFiscalRecebimentoService.ts:73, 91`; `ACC/domain/mappers/SaleReturnedMapper.ts:23-24` |
| E10 | A venda guarda uma referência livre do pagamento (`paymentReference`, texto de até 255). A documentação da rota cita "NSU". Não há bandeira, número de parcelas nem adquirente. | V | `server/src/features/sales/dtos/RegisterPaymentDto.ts:23`; `server/src/features/sales/services/RegisterPaymentService.ts:118`; `server/src/routes/docs/sales.paths.ts:89` |
| E11 | O perfil fiscal já tem um prazo de cartão em dias (débito e crédito). Só o Simples pelo regime de caixa o lê. | V | `ACC/dtos/CompanyFiscalProfileDto.ts:151-152`; `ACC/services/ReceitaFiscalRecebimentoService.ts:10, 104` |
| E12 | A tarifa do provedor tem conta configurável por unidade (`providerFeeExpenseAccountId`) e a baixa do Mercado Pago grava `feeCents` e o lançamento da tarifa. | V | `schema:2607-2633`; `schema:2565-2566` |
| E13 | Caixa e equivalentes, para o fluxo de caixa, é tudo sob `1.1.1`. Conta nova de banco ou de caixa precisa nascer ali. | V | `ACC/services/CashFlowReportService.ts:26, 46-47` |
| E14 | **Transferência entre contas:** não existe. | V (2 buscas: `transfer…` em `server/src` e nomes de arquivo em `routes` e `ACC/services`; o único achado é o meio `bank_transfer` do Mercado Pago) | — |
| E15 | **Caixa físico** (sessão, sangria, suprimento, conferência): não existe. `X14-CAIXA` é o regime de caixa do Simples, outro assunto. | V (2 buscas: termos em português e `CashSession`/`cashDrawer`/`CashCount`) | `docs/plano/nos/X14-CAIXA.md` |
| E16 | **Adiantamento a fornecedor:** não existe. Não há conta no plano padrão. | V (busca por `adiantamento a fornecedor`, `SupplierAdvance`, `advanceToSupplier` e `ADVANCE`; o único adiantamento que existe é o pacote pré-pago do cliente) | `ACC/fixtures/ChartOfAccountsFixture.ts:28-131` |
| E17 | **Compensação:** não existe. Cliente e fornecedor com o mesmo CNPJ são duas `Counterparty` sem vínculo. Os tipos de baixa são `PAYMENT`, `DISCOUNT`, `SPLIT_IBS_CBS` e `WITHHOLDING`. | V | `schema:1537`; `ACC/models/BankSettlement.model.ts:71` |
| E18 | A comissão é linha de DynamicTable (`commissions`, `Pending → Paid`). **Nenhum código contábil a lê.** | V | `server/src/features/dynamicTables/rules/plugins/sales/commissions.ts:38-41`; `…/presets/modules/finance/CommissionsModule.ts:25-30`; busca por `commission` em `ACC/` |
| E19 | O percentual de comissão do cadastro do funcionário não é usado por nenhum código. | V (lida a lacuna) | `L-20261222-123137-8b6d` |
| E20 | O contrato salão-parceiro existe (`SalaoParceriaContrato`, com a cota do salão). A cota do profissional já é calculada **por item de venda** e gravada, mas só no subrazão fiscal. | V | `schema:3510-3534`; `schema:3557`; `ACC/services/ReceitaFiscalService.ts:131-136` |
| E21 | No razão, a venda credita a receita pelo valor cheio, com ou sem contrato de parceria. Não há lançamento da dívida com o parceiro. O lançamento do `sale.finalized` tem só três pernas, todas do mesmo valor: débito do recebível, crédito da receita de serviço e crédito da receita de revenda. Quem lê o contrato de parceria são só serviços fiscais e do Simples; nenhum lança. | **V** (era I; conferido em 22/12 depois da ratificação) | `server/src/features/accountingBinding/domain/archetypes/RevenueRecognitionArchetype.ts:60-64`; busca por `contratoEmEfeito`, `parceriaContratoId` e `cotaProfissional` em `server/src`, fora de teste: 18 arquivos, nenhum mapper, ponte ou arquétipo |
| E21b | O subrazão fiscal de receita é o **rateio dos créditos que o razão lançou**, e o amarre dele é "Σ das linhas = razão". A cota do parceiro fica numa coluna ao lado, sem sair do valor da linha. | V | `ACC/services/ReceitaFiscalService.ts:48, 56-61, 92-95, 131-136` |
| E21c | O cancelamento estorna o `sale.finalized` em espelho. A devolução é outro lançamento, `sale.returned`, D `3.2` / C `1.1.2.01` pelo total. | V (lido nos BRIEFs dos PRs #1743 e #1737, fatos R16 e P2, e em `SaleReturnedMapper.ts:23-24`) | `ACC/services/bridges/SaleReversalBridge.ts`; `ACC/domain/mappers/SaleReturnedMapper.ts:23-24` |
| E22 | A dupla aprovação vale só para lançamento contábil. A segregação só é cobrada quando quem age **não é o dono**. | V | `ACC/services/EntryApprovalService.ts:228-239`; `ACC/policies/AccountingPolicy.ts:287-289` |
| E23 | Funcionário só alcança família de rota listada como aberta. Família nova nasce fechada. As capacidades financeiras de hoje são `finance.payables` e `finance.receivables`. | V | `server/src/middleware/tenantMemberGate.ts:8-12`; `server/src/features/tenantAccess/domain/capabilities.ts:10-26` |
| E24 | Efeito em mais de um lugar já tem molde: gravar a intenção (`CANCELLING`), fazer os efeitos e concluir; uma rotina retoma. | V | `ACC/services/PayableService.ts:962, 1187` |
| E25 | O plano padrão é criado por código. Conta do usuário com um código que depois vira padrão fica no lugar. | V | `ACC/fixtures/ChartOfAccountsFixture.ts:196-199` |

**Correções à proposta de outubro** (`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md` §4, F2).

1. "`PaymentAccount` e `BankStatement` com `glAccountId` solto": continua verdade (E1, E2).
2. "Conciliação de adquirente reusando `BankSettlementItem`": **não serve como está.** O item exige um título
   (`titleType`, `titleId`), e a venda no cartão não tem título por cliente (F-VR-4 (a)). O desenho usa uma agenda
   própria (§4).
3. "Comissão → Payable": a comissão de empregado vai pela folha (F-FOL-6, proposto). O que vira título é o **repasse ao
   profissional-parceiro**, e o valor vem do contrato, não do campo de comissão (§3.7).

## 2. Fronteira (critérios da skill `module-boundary-selector`, SEL-001)

Li a skill e apliquei as quatro perguntas e os tripwires. Não rodei a busca no grafo da Etapa 0: a busca por texto do
§1 fez esse papel.

| Entidade | Camada | O que decidiu | Grau |
|---|---|---|---|
| `BankAccount`, transferência, sessão de caixa, adiantamento, compensação, repasse | **Prisma** | Tripwires: dinheiro com aritmética exata; escrita em mais de uma tabela com gate na transação; unicidade que é invariante ("uma sessão aberta por caixa", "uma conta por folha") | V (regra); I (aplicação) |
| Adquirente, taxas, agenda de cartão, extrato da adquirente | **Prisma** | Mesmos tripwires. A tabela de taxas é dado do usuário, mas é lida por serviço Prisma e usa taxa em pontos-base inteiros: fica como dado da adquirente, validado por Zod | I |
| Pedido e aprovação de pagamento | **Prisma** | Trilha de aprovação e gate de segregação dentro da transação | I |
| Venda, comissão, cadastro de funcionário | **DynamicTable** (como hoje) | O usuário desenha. Nada novo entra no motor | V |

**Costura.** Nenhum serviço Prisma entra em `DynamicTableService`, `RuleContext` ou `RulePlugin` (Contrato §2.1). O que
nasce da venda chega por ponte pós-commit em `ACC/services/bridges/`, com `postEntry(sourceType, sourceId)` idempotente
e passada no reconcile.

**Rotas.** Toda família de rota nova nasce "só dono" em `tenantMemberGate.ts` (E23). Abrem ao funcionário, com
capacidade: saldo e transferência (`finance.treasury`), sessão de caixa (`finance.cashier`), importar e casar extrato de
adquirente (`accounting.reconcile`, que já existe) e aprovar pagamento (`finance.payments.approve`). Cadastro de conta,
de adquirente e do limite da alçada fica só com o dono. As três capacidades novas entram no catálogo do
`USUARIOS-DO-TENANT` (`capabilities.ts`), que é arquivo daquele nó: o BRIEF combina a ordem.

## 3. Desenho — `TESOURARIA`

### 3.1 Conta de tesouraria (`BankAccount`)

**Invariante central: uma `BankAccount` = uma conta folha do plano, sob `1.1.1`.** O saldo da conta é o saldo da folha
no razão, lido por `balancesAsOf`. A entidade não guarda saldo.

```prisma
model BankAccount {            // Prisma; AccountingScope (userId + unitId)
  id; userId; unitId
  kind         String          // BANK | CASH | PROVIDER
  label        String
  bankCode String?; branch String?; number String?   // só BANK; texto, sem validação bancária na v1
  glAccountId  String          // FK Account folha, Restrict; IMUTÁVEL
  status       String          // ACTIVE | ARCHIVED (não há delete: a folha tem lançamentos)
  @@unique([userId, unitId, glAccountId])
}
// colunas novas, todas anuláveis:
// BankStatement.bankAccountId · PaymentAccount.bankAccountId
// PayablePayment.bankAccountId · ReceivableReceipt.bankAccountId
```

- **Criar conta nova** cria também a folha no plano (`1.1.1.03`, `1.1.1.04`…), na mesma transação, por
  `PostingService.createAccount` (`ACC/services/PostingService.ts:1015`). Ou adota uma folha existente sem `BankAccount`.
- **Arquivar** só com saldo zero. Conta arquivada não recebe pagamento novo; o histórico fica.
- **Permissão:** cadastro e arquivo são do dono (configuração contábil é "só dono", `capabilities.ts:7-8`). Leitura do
  saldo: capacidade nova `finance.treasury`.
- **Multiunidade:** a conta é da unidade. Conta de outra unidade responde 404.

**Destino do dado que já existe (migração).**

1. A migração só faz `CREATE TABLE` e `ADD COLUMN` anulável. Nada de coluna obrigatória: no SQLite ela reconstrói a
   tabela (lição em `schema:1310-1313`). Prólogo defensivo, porque a migração não é transacional.
2. O preenchimento é uma rotina à parte, repetível: para cada `(unidade, glAccountId)` achado em `BankStatement` e em
   `PaymentAccount`, cria uma `BankAccount` (`BANK`, ou `PROVIDER` quando a folha vem de `PaymentAccount`) e grava o
   `bankAccountId` nas linhas. Cria também "Banco" em `1.1.1.01` e "Caixa" em `1.1.1.02`, quando as folhas existem.
   A unicidade por folha impede duplicar.
3. Folha usada ao mesmo tempo por extrato bancário e por `PaymentAccount`: nasce `BANK` e entra numa lista "conferir".
   **Folha fora de `1.1.1`, que não é do Ativo ou que não aceita lançamento: a rotina não cria `BankAccount`.** As duas
   tabelas aceitam qualquer folha hoje (`ReconciliationService.ts:114-121`; `PaymentAccountService.ts:86-89`), e criar
   a conta quebraria a invariante e deixaria o saldo fora do fluxo de caixa (E13). A linha fica com `bankAccountId`
   nulo, continua funcionando pelo `glAccountId` como hoje, e entra na lista "conferir" com o motivo e a folha. Quem
   resolve é o dono, com o contador: move o saldo para uma folha sob `1.1.1` por lançamento próprio e adota a folha
   nova. A rotina nunca reclassifica nem lança. Extrato novo nessa folha segue aceito pelo caminho antigo; a tela avisa.
4. **Nenhum lançamento é tocado.** Pagamento antigo fica com `bankAccountId` nulo e é lido como "conta padrão do meio".
   Prova: o balancete de cada unidade, antes e depois da rotina, tem de ser idêntico.
5. As colunas `glAccountId` antigas **ficam**, como cópia. Removê-las exigiria reconstruir tabela.
6. **Reverter:** o código antigo ignora as colunas novas. Apagar as tabelas novas não muda saldo.

**`PRE-ADR-OPEN-FINANCE-EXTRATO` (Proposed).** O F-OF-6 de lá recomenda `BankConnection` presa à folha, "migra para
`BankAccount` quando a `TESOURARIA` existir". Nada aqui contradiz: se a `TESOURARIA` entrar antes, a conexão nasce
presa à `BankAccount`; se entrar depois, ganha a coluna na mesma rotina do item 2. O fork continua do dono, lá.

### 3.2 Conta no pagamento e no recebimento

- Pagar ou receber um título aceita `bankAccountId`. O serviço confere: conta da unidade, `ACTIVE`, e tipo que combina
  com o meio (`Cash` só em `CASH`; `Pix`, `TED` e `Boleto` só em `BANK`). Sem `bankAccountId`, vale o mapa de hoje (E4).
- O lançamento usa a folha da conta escolhida. Como a conciliação casa pela folha (E3), o extrato de cada banco passa a
  enxergar só os pagamentos daquele banco.
- **Venda:** não muda neste nó. A conta do meio continua vindo do vínculo da unidade (E6), e o dono aponta o Pix para o
  banco certo pelo ajuste que já existe (E7). Escolher o banco em cada pagamento de venda é do `PAGAMENTO-MISTO`, que já
  prevê a coluna `SalePayment.paymentAccountId` (`PRE-ADR-VENDA-RECEBIVEL.md:278`).

### 3.3 Transferência entre contas

```prisma
model TreasuryTransfer {
  id; userId; unitId
  kind          String   // TRANSFER | SANGRIA | SUPRIMENTO
  fromAccountId String; toAccountId String
  amountCents   BigInt; date DateTime /* dia */; memo String?
  cashSessionId String?
  clientKey     String   // chave da tela; @@unique([userId, unitId, clientKey])
  status        String   // PENDING | POSTED | CANCELLING | CANCELLED
  entryId String?; createdById String?
}
```

| Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|
| Transferência de R$ 1.000,00 do Banco A para o Banco B | folha do B 1.000,00 | folha do A 1.000,00 | `treasury.transfer` / id |
| Sangria de R$ 300,00 do caixa para o banco | `1.1.1.01` 300,00 | `1.1.1.02` 300,00 | idem |
| Suprimento de R$ 100,00 do banco para o caixa | `1.1.1.02` 100,00 | `1.1.1.01` 100,00 | idem |

- **Um lançamento só**, com as duas pernas. Não há conta de "valor em trânsito" na v1: quando o banco credita um dia
  depois, a conciliação casa pela janela de datas.
- **Queda entre os passos.** `postEntry` abre transação própria. Ordem: (1) grava a linha `PENDING` com a `clientKey`;
  (2) `postEntry`; (3) marca `POSTED` com o `entryId`. Caiu depois do 1: não há lançamento. Caiu depois do 2: **há
  lançamento e a linha ainda diz `PENDING`**. Quem retoma é o reconcile, pela mesma chave `sourceType + sourceId`.
  Cancelar segue o molde `CANCELLING` (E24): marca, estorna, conclui.
- **A retomada procura o lançamento antes de lançar** (`findEntryBySource`, `ACC/services/PostingService.ts:831`), como a
  baixa de título já faz (`PayableService.ts:1553-1570`). A recusa por período fechado **não prova** que falta o
  lançamento: o `postEntry` confere o período (`:386`) antes de procurar o que já foi lançado (`:398`).

  | O que achou | A linha vai a | Aviso |
  |---|---|---|
  | lançamento em vigor | `POSTED`, com o `entryId`, mesmo com o mês fechado | nenhum: o dinheiro já está nos livros |
  | lançamento já estornado (`reversedById` preenchido) | `CANCELLED`, com o `entryId` | alerta: alguém desfez no razão |
  | nenhum, e o `postEntry` recusou pelo período | `CANCELLED`, motivo `period_closed`, sem lançamento | na tela, 400; na retomada, alerta com contas, valor e data |

  Antes de cancelar por `period_closed`, procura **mais uma vez, depois da recusa**: o pedido original, ainda em curso,
  pode ter lançado entre a primeira procura e o fechamento do mês. `findEntryBySource` também devolve nulo a quem não
  pode ler (`:836`); a retomada confere a leitura e, sem ela, deixa pendência, nunca cancela. Ninguém muda a data
  sozinho: o operador refaz com data aberta, ou o contador reabre o mês. Sangria ou suprimento `PENDING` impede fechar a sessão de caixa (409) até resolver.
- **Critério que o BRIEF leva.** Dado uma transferência de R$ 1.000,00 lançada, com queda antes do `POSTED` e o mês
  fechado em seguida, quando a retomada roda, então a linha fica `POSTED`, o razão tem um lançamento só e não há alerta.
- **Repetição:** a mesma `clientKey` devolve a mesma transferência. **Uso errado:** contas iguais, valor zero, conta
  arquivada ou de outra unidade → 400. Entre unidades → 400 `transfer_cross_unit_unsupported` (fora da v1, §11).
- **Permissão:** `finance.treasury`. Sangria e suprimento também aceitam `finance.cashier` (§3.4).

### 3.4 Caixa físico

O caixa físico é uma `BankAccount` `CASH`. A unidade nasce com um ("Caixa", em `1.1.1.02`) e pode ter outros, cada um
com a sua folha (gaveta da recepção, cofre).

```prisma
model CashSession {
  id; userId; unitId; cashAccountId
  status String              // OPEN | CLOSED
  openSlot String?           // 'OPEN' enquanto aberta; @@unique([userId, unitId, cashAccountId, openSlot])
  openedById; openedAt; openingCountedCents BigInt; openingExpectedCents BigInt
  closedById?; closedAt?; closingCountedCents BigInt?; closingExpectedCents BigInt?
  openingDiffEntryId String?; closingDiffEntryId String?; notes String?
}
```

- **Esperado = saldo da folha do caixa no razão, até hoje.** A sessão não soma vendas por conta própria: ela confere o
  razão. Assim a venda em dinheiro não precisa saber de sessão, e um lançamento atrasado aparece na conferência seguinte.
- **Abertura:** o operador conta a gaveta. Diferença contra o razão é lançada na hora.
- **Sangria e suprimento:** são transferências (§3.3) com `cashSessionId`.
- **Fechamento:** o operador conta; o sistema mostra esperado, contado e diferença, e lança a diferença. Antes de
  mostrar o esperado, a tela avisa quantas vendas em dinheiro ainda estão sem lançamento na fila do reconcile.
- **Uma sessão aberta por caixa**, garantida pela coluna-slot (precedente em `schema:3210, 3222`). Dois operadores
  abrindo ao mesmo tempo: o segundo recebe 409.

**Exemplo com números.** Abre com R$ 200,00 contados e R$ 200,00 no razão. Vendas em dinheiro: R$ 350,00. Sangria:
R$ 300,00. Razão: 200 + 350 − 300 = R$ 250,00. Contado no fechamento: R$ 245,00.

| Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|
| Falta de R$ 5,00 no fechamento | `4.9 Diferenças de Caixa` 5,00 | `1.1.1.02` 5,00 | `cash.session.difference` / `<sessão>:close` |
| (se sobrassem R$ 5,00) | `1.1.1.02` 5,00 | `4.9 Diferenças de Caixa` 5,00 | idem |

- **Limite de diferença** (regra do Odoo, §6): opcional por unidade, desligado de fábrica. Acima do limite, só fecha
  quem tem `finance.treasury` ou o dono.
- **Permissão:** capacidade nova `finance.cashier` para abrir, fechar, sangrar e suprir. A família de rota nasce
  fechada ao funcionário e abre com a capacidade (E23).
- **Fora:** descontar a falta do salário do operador. É assunto de folha e de CLT, não lido aqui.

### 3.5 Adiantamento a fornecedor

É ativo, não despesa: direito a receber mercadoria ou serviço ([D02] art. 179 I). A despesa nasce quando a nota chega
([D02] art. 177).

```prisma
model SupplierAdvance {
  id; userId; unitId; counterpartyId   // SUPPLIER
  amountCents BigInt; appliedCents BigInt @default(0)
  paidAt DateTime; method String; bankAccountId String?
  clientKey String   // chave da tela; @@unique([userId, unitId, clientKey])
  status String   // PAYING | OPEN | PARTIALLY_APPLIED | APPLIED | REFUNDED | CANCELLING | CANCELLED
  entryId String?; createdById String?
}
// PayablePayment.kind ganha 'ADVANCE' (baixa sem caixa), com supplierAdvanceId
```

Exemplo: adianta R$ 400,00 por Pix; a nota chega de R$ 1.000,00; paga o resto.

| Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|
| Adiantamento pago | `1.1.2.05 Adiantamentos a Fornecedores` 400,00 | banco 400,00 | `ap.advance` / id |
| Nota lançada (como hoje) | despesa ou estoque 1.000,00 | `2.1.2.01` 1.000,00 | `ap.payable` / título |
| Adiantamento aplicado ao título | `2.1.2.01` 400,00 | `1.1.2.05` 400,00 | `ap.payment` / pagamento `ADVANCE` |
| Resto pago | `2.1.2.01` 600,00 | banco 600,00 | `ap.payment` / pagamento |
| (fornecedor devolve o adiantamento) | banco 400,00 | `1.1.2.05` 400,00 | `ap.advance.refund` / id |

- **Amarre:** Σ adiantamentos em aberto = saldo de `1.1.2.05`.
- **Clique duplo e queda.** A mesma `clientKey` devolve o mesmo adiantamento, sem segundo lançamento. Ordem igual à da
  transferência: grava `PAYING` com a chave; `postEntry`; marca `OPEN`. `PAYING` velho é retomado pelo reconcile. Com o
  período fechado no meio vale a tabela do §3.3: achou o lançamento em vigor, marca `OPEN`; só sem lançamento vai a
  `CANCELLED`. Cancelar um adiantamento já lançado quebraria o amarre acima.
- Aplicar exige o **mesmo fornecedor** e relê os dois saldos dentro da transação. O sistema sugere o adiantamento
  aberto quando o usuário vai pagar um título do mesmo fornecedor; não aplica sozinho.
- Adiantamento de **cliente** não entra aqui: é o crédito do cliente e o sinal, do `PAGAMENTO-MISTO` (F-VR-19 (a)).
- **Adiantamento por serviço que sofre retenção:** a retenção nasce no próprio adiantamento, não quando a nota chega.
  A norma que vale para o primeiro cliente, em 2027, é a **IN RFB 2.356/2026, art. 10**: "sobre qualquer forma de
  pagamento, inclusive os pagamentos antecipados em decorrência da prestação de serviços para entrega futura" ([D06]).
  Ela entra em vigor em 01/01/2027 (art. 147) e revoga a IN SRF 459/2004 (art. 146 IV "g"), cujo art. 1º § 7º II dizia
  o mesmo e vale até 31/12/2026 ([D05]). As duas foram lidas na fonte oficial, o Sistema Normas da Receita, em
  22/12/2026. RIR/2018, arts. 714, 716 e 718: "pagas ou creditadas" (não relido nesta volta). A v1 recusa esse adiantamento e manda pagar pelo título; reter no adiantamento é a lacuna
  `L-20261222-165252-1bfd`. Dossiê e desenho vêm no BRIEF do `TESOURARIA`.

### 3.6 Compensação a pagar × a receber (F-VR-15 (a), ratificado)

O desenho está em `PRE-ADR-VENDA-RECEBIVEL.md` §8 (`:591-640`) e vale como está: vínculo `CounterpartyLink` 1↔1,
sugerido pelo `taxId`, e compensação **explícita**, feita pelo operador sobre títulos vencidos dos dois lados.

Reconferido nesta base:

- E17 continua verdade. `SETTLEMENT_KINDS` ganha `NETTING` (e `ADVANCE`, do §3.5).
- A lei continua a mesma: dívidas líquidas, vencidas e fungíveis ([D03] arts. 368–369); não vale em prejuízo de
  terceiro ([D03] art. 380).
- O Odoo não tem compensação no núcleo: a árvore do commit lido não tem caminho com "netting". A regra veio do ERPNext,
  já medida na skill.
- A dúvida fiscal do Simples pelo regime de caixa (P-VR-3) segue como lá: o regime acaba em 01/01/2027, segundo o
  próprio PRE-ADR (grau I, não reli a resolução).

O repasse do parceiro (§3.7) entra na compensação como qualquer título a pagar: o salão desconta do repasse o que o
parceiro deve.

### 3.7 Repasse ao profissional-parceiro

**O que a lei diz** (pesquisado, [D01]): o salão centraliza o recebimento (art. 1º-A § 2º), retém a sua cota e os
tributos do parceiro (§ 3º), e a cota do parceiro **não é receita bruta do salão** (§ 5º). A periodicidade do pagamento
é cláusula obrigatória do contrato (§ 10 III). Sem contrato escrito e homologado, é vínculo de emprego (art. 1º-C I), e
aí a comissão é folha.

**Consequência:** o que o salão deve ao parceiro é **dívida de repasse**, não "comissão que vira despesa". O valor já
existe por item de venda (E20). O campo de comissão da venda (E18, E19) não entra nesta conta.

**Desenho proposto.**

1. O contrato ganha a periodicidade do repasse (semanal, quinzenal ou mensal), lida do contrato de papel.
2. **Fechamento de repasse** por parceiro e período: soma a cota do profissional das vendas do período, mostra a lista e
   gera **um título a pagar** (`Payable.origin = 'PARTNER_SHARE'`, campo que já existe em `schema:1318`).
3. O título é pago, compensado (§3.6) ou tem imposto retido como qualquer outro.
4. Venda cancelada ou devolvida depois do fechamento entra negativa no fechamento seguinte.

**Decisão do dono (F-DN-2 (a), 22/12/2026): a cota do parceiro é separada já na venda.** Venda de R$ 100,00 de
serviço, em que R$ 60,00 são do parceiro (o exemplo da pergunta ao dono; cota do salão de 40 %):

| Fato | Débito | Crédito | `sourceType` |
|---|---|---|---|
| Venda finalizada | `1.1.2.01` 100,00 | `3.1` 40,00 · `2.1.2.02 Repasses a Profissionais-Parceiros` 60,00 | `sale.finalized` |
| Cancelamento (estorno em espelho) | `3.1` 40,00 · `2.1.2.02` 60,00 | `1.1.2.01` 100,00 | `reversal` |
| Devolução | `3.2` 40,00 · `2.1.2.02` 60,00 | `1.1.2.01` 100,00 | `sale.returned` |
| Fechamento do repasse | — (só cria o título de R$ 60,00) | — | — |
| Pagamento do título | `2.1.2.02` 60,00 | banco 60,00 | `ap.payment` |

**Saldos depois de cada desfecho** (é o que o teste confere):

| Desfecho | `3.1` | `3.2` | Receita líquida (`3.1` − `3.2`) | `2.1.2.02` |
|---|---|---|---|---|
| Venda finalizada | 40,00 | 0 | 40,00 | 60,00 |
| Cancelada | 0 | 0 | 0 | 0 |
| Devolvida | **40,00** | **40,00** | **0** | **0** |

Na devolução, `3.1` **não** volta a zero: quem zera é a receita líquida, porque a devolução debita `3.2`. Só no
cancelamento as duas contas zeram.

Venda sem contrato de parceria em vigor, e item de produto, ficam como hoje: a perna do repasse não nasce.

**Nó próprio: `REPASSE-PARCEIRO`.** A peça não mora em `TESOURARIA`. Motivos: (1) muda o lançamento da venda, que é o
vínculo contábil de cada unidade, e não um cadastro de tesouraria; (2) espera a resposta do contador (P-DN-1) e a lei
dos tributos retidos (L-PES-1/2), e `TESOURARIA` não pode esperar por isso; (3) o revisor precisa olhar uma coisa só.

**O que o BRIEF do `REPASSE-PARCEIRO` tem de cobrir** (lido no código em 22/12).

1. **Arquétipo e vínculo.** O `sale.finalized` ganha uma perna opcional de crédito, com papel novo (`repasse-parceiro`),
   e a receita de serviço passa a ser o total menos a cota (E21). Vínculo `Active` de unidade já instalada não tem o
   papel: precisa ser recompilado. Enquanto não for, a venda dessa unidade segue pelo lançamento antigo, com aviso;
   nunca lança pela metade. Precedente de vínculo anterior a um evento: `AccountingSyncService.ts:114-118`.
2. **Quem calcula a cota.** A ponte da venda (`SaleSalesAccountingBridge`), lendo o contrato em vigor no dia, com a
   mesma conta que o subrazão fiscal já faz (`ReceitaFiscalService.ts:131-136`). Uma função só para os dois, para não
   haver dois arredondamentos.
3. **Amarre fiscal.** Hoje a linha fiscal é o rateio dos créditos do razão (E21b). Com a cota fora de `3.1`, o amarre
   passa a ser "Σ (valor da linha − cota do profissional) = créditos de receita". O BRIEF decide se o valor da linha
   continua cheio (e o amarre muda) ou passa a líquido (e a coluna da cota vira só informação).
4. **Devolução (choque com o PR #1737 e com o #1680).** O `sale.returned` lança o total em `3.2` (E21c). Com a cota,
   a parte do parceiro tem de voltar de `2.1.2.02`, não de `3.2`; senão a devolução tira do salão uma receita que ele
   nunca teve. O BRIEF do #1737 deixa "só serviço" como hoje (caso S5): não conflita no texto, mas o
   `SaleReturnedMapper` e o arquétipo de devolução mudam aqui. Devolução parcial por item segue fora
   (`L-20261222-123806-6f79`).
5. **Cancelamento.** O estorno é espelho do lançamento original: a cota volta sozinha. Venda antiga, lançada cheia,
   estorna cheia. Não há migração de venda antiga.
6. **Venda parcelada (choque com o PR #1743).** Os títulos da venda a prazo são pelo valor que o cliente deve (o total):
   não mudam. O BRIEF de lá diz "só o `sale.finalized` toca conta de receita" e estorna `3.1` e `3.3` pelo valor cheio
   no exemplo; com a cota, o estorno em espelho continua certo, mas a tabela de exemplo de lá ganha a perna do repasse.
   Os dois nós mexem no mesmo arquétipo e na mesma ponte: **entram em série, `VENDA-PARCELADA` primeiro.**
7. **Repasse já fechado ou pago quando a venda é devolvida.** A linha entra negativa no fechamento seguinte. Se o
   parceiro saiu, vira título a receber dele.
8. **Fechamento e título:** itens 1 a 4 do desenho acima. O campo novo do contrato diz também **sobre o quê** o repasse
   é pago: vendas feitas ou vendas recebidas (padrão: recebidas, que é o "valor transitório recebido" do § 4º).
9. **Conta nova `2.1.2.02`** e a regra para unidade que já criou conta nesse código (E25).

**Depende de:** `VENDA-PARCELADA` na `main` (mesmo arquétipo); a conta de repasse (lacuna `L-20261120-200002-5fda`);
quais tributos do parceiro o salão retém (L-PES-1/2, abertas desde 10/10, citadas em
`PRE-ADR-FOLHA-CONTABILIZACAO.md:216`); P-DN-1 (§12). A compensação com o que o parceiro deve usa o §3.6.

## 4. Desenho — `CONC-ADQUIRENTE`

Quem deve ao salão na venda em cartão é a adquirente, não o cliente (F-VR-4 (a)). O controle é uma **agenda de
recebíveis de cartão**, com `1.1.2.02` como conta de controle.

```prisma
model CardAcquirer {            // a maquininha contratada
  id; userId; unitId; label; settlementBankAccountId   // BankAccount onde ela deposita
  feeTableJson String           // Zod: [{ brand, modality: DEBIT|CREDIT, installmentsFrom, installmentsTo,
                                //         mdrBp: int, settlementDays: int }]
  status String                 // ACTIVE | ARCHIVED
}
model CardReceivable {          // uma linha por PARCELA
  id; userId; unitId; acquirerId
  salePaymentId String          // *Ref do pagamento da venda (PAGAMENTO-MISTO)
  brand String?; modality String; installmentNo Int; installments Int
  nsu String?; authCode String?
  grossCents BigInt; expectedFeeCents BigInt; feeCents BigInt?   // feeCents nulo até o extrato confirmar
  expectedDate DateTime; status String  // OPEN | CONFIRMED | SETTLED | DISPUTED | CANCELLED
  feeEntryId String?; payoutId String?
  @@unique([userId, unitId, salePaymentId, installmentNo])
}
model AcquirerStatement { id; userId; unitId; acquirerId; sha256; periodStart; periodEnd; attachmentId? }
model AcquirerStatementLine {
  id; statementId; kind String  // SALE | PAYOUT | ANTICIPATION | CHARGEBACK | CANCELLATION | ADJUSTMENT
  nsu String?; installmentNo Int?; grossCents BigInt; feeCents BigInt; netCents BigInt
  saleDate DateTime?; payoutDate DateTime?; lineKey String
  cardReceivableId String?; status String   // UNMATCHED | MATCHED | IGNORED
  @@unique([userId, unitId, acquirerId, lineKey])   // sobrepor arquivos é normal: a linha repetida é ignorada
}
model AcquirerPayout { id; userId; unitId; acquirerId; date; netCents BigInt; discountCents BigInt
  status String /* PENDING | POSTED | CANCELLING | CANCELLED */; entryId String? }
```

**Não se guarda número de cartão, validade nem código de segurança.** Só NSU, código de autorização e bandeira.

**Fluxo e lançamentos.** Venda de R$ 300,00 no crédito em 3 vezes; taxa contratada de 3,49 %.

| # | Fato | Débito | Crédito | `sourceType` / `sourceId` |
|---|---|---|---|---|
| 1 | Pagamento da venda (como hoje, E8). Com o `PAGAMENTO-MISTO`, o lançamento passa a ser um por linha de pagamento (`sale.payment`); a agenda nasce dele | `1.1.2.02` 300,00 | `1.1.2.01` 300,00 | `sale.settled` / venda |
| 2 | A ponte cria 3 `CardReceivable` de R$ 100,00 (30, 60 e 90 dias) | — | — | — |
| 3 | O extrato de vendas confirma o NSU e a taxa de R$ 10,47 | `4.6 Tarifas Bancárias e de Intermediação` 10,47 | `1.1.2.02` 10,47 | `acquirer.fee` / transação |
| 4 | A adquirente paga a 1ª parcela: R$ 96,51 no banco | banco 96,51 | `1.1.2.02` 96,51 | `acquirer.payout` / repasse |
| 5 | Antecipa as outras duas com desconto de R$ 4,00 | banco 189,02 · `4.3.5 Desconto na Antecipação de Recebíveis` 4,00 | `1.1.2.02` 193,02 | `acquirer.payout` / repasse |

Conta: 300,00 − 10,47 − 96,51 − 193,02 = 0,00. **Amarre:** saldo de `1.1.2.02` = Σ (bruto − taxa confirmada) das
parcelas abertas.

Débito de R$ 80,00 com taxa de 1,39 %: passo 3 lança R$ 1,11 e o passo 4, R$ 78,89.

- **Taxa na data da venda** (passo 3): pela competência ([D02] art. 177), a taxa é do período da venda. Período já
  fechado: o lançamento é recusado, a linha fica pendente e o operador escolhe uma data aberta. Nada muda de data sozinho.
- **Sem extrato da adquirente:** o operador baixa pela linha do extrato bancário, escolhendo as parcelas que aquele
  depósito paga. A taxa é a diferença (bruto − líquido) e é lançada na data do depósito. É o que a baixa do Mercado Pago
  já faz (E12).
- **Casamento:** por adquirente + NSU + parcela. Sem NSU, o sistema **sugere** por data, valor e bandeira, e uma pessoa
  confirma (F-DN-4).
- **Cancelar o pagamento em cartão (estorno do `sale.settled` ou do `sale.payment`).** O estorno credita `1.1.2.02`
  pelo **bruto** (E9). A agenda tem de acompanhar, e o passo que pode recusar vem **antes** do estorno, na mesma
  transação que marca as parcelas. Com a venda de R$ 300,00 do exemplo:

  | Momento do cancelamento | O que acontece | `1.1.2.02` | Agenda (Σ aberto) |
  |---|---|---|---|
  | Antes da taxa e do repasse | as 3 parcelas vão a `CANCELLED`; estorno D `1.1.2.01` 300,00 / C `1.1.2.02` 300,00 | 0,00 | 0,00 |
  | Depois da taxa confirmada (10,47), antes do repasse | **recusa** (409). Sem a recusa, a conta ficaria em −10,47 sem parcela aberta. O operador desfaz a confirmação da taxa (estorno do `acquirer.fee`: D `1.1.2.02` 10,47 / C `4.6` 10,47; saldo 300,00) e então cancela | 0,00 | 0,00 |
  | Depois de repasse (1ª parcela paga, 96,51) | **recusa** (409): o dinheiro já está no banco. O caminho é devolver a venda (E9b, não toca a conta do cartão) e reembolsar pelo `ESTORNO-PAGAMENTO` | 193,02 | 193,02 |

  Se, nesse terceiro caso, a venda for desfeita **na maquininha**, a partida do reembolso credita `1.1.2.02` em 300,00
  (saldo −106,98) e a agenda ganha uma linha de ajuste de −300,00 (Σ aberto 193,02 − 300,00 = −106,98). A adquirente
  cancela as duas parcelas, devolve a taxa e debita R$ 96,51 do banco: um repasse com as duas parcelas e o ajuste,
  líquido −96,51. Lançamento: D `1.1.2.02` 106,98 / C banco 96,51 / C `4.6` 10,47. Conta e agenda em 0,00.

  O ramo antigo do `SaleReversalBridge` (E9) roda depois do commit da venda e não pode recusar. Hoje quem recusa antes é o
  plugin da venda (venda paga não se cancela). Se ainda assim o ramo achar parcela com taxa ou repasse, não estorna e
  deixa pendência na bandeja. A devolução não precisa ler a agenda: não toca a conta do cartão (E9b). O detalhe (porta, estados, códigos de erro) é do BRIEF do
  `CONC-ADQUIRENTE`, que já traz a trava do cancelamento e a linha de ajuste.
- **Amarre completo:** saldo de `1.1.2.02` = Σ (bruto − taxa confirmada) das parcelas abertas + Σ ajustes abertos
  (negativos) + saldo "sem agenda" (anterior à agenda). A frase curta acima vale só sem estorno nem contestação.
- **Taxa cobrada × contratada:** a diferença aparece por transação e somada por mês. O sistema avisa; não lança nada
  por conta própria.
- **Queda entre os passos:** cada repasse grava `PENDING`, lança e marca `POSTED`; o reconcile retoma, com a tabela do
  §3.3 quando o mês fechou no meio (procura o lançamento antes de cancelar). A linha do extrato
  bancário é casada depois, pela conciliação que já existe (E3).
- **Estorno e chargeback no extrato:** a linha abre a disputa do `ESTORNO-PAGAMENTO` (conta `1.1.2.04 Recebíveis em
  Contestação`, de lá). Antes de aquele nó existir, fica como linha não tratada, visível.
- **Fluxo de caixa projetado:** passa a ler a agenda (`expectedDate`, líquido). O prazo do perfil fiscal (E11) vira
  reserva para unidade sem adquirente cadastrada.
- **Permissão:** cadastro da adquirente e das taxas é do dono; importar e casar exige `accounting.reconcile`.
- **Multiunidade:** adquirente e agenda são da unidade.
- **Depende de:** `PAGAMENTO-MISTO` (a linha do pagamento, onde entram adquirente, bandeira, parcelas e NSU) e do
  §3.1 (a conta onde a adquirente deposita).

## 5. Desenho — `ALCADA-PAGAMENTO`

O molde é o da aprovação de lançamentos (E22): pedido, aprovação por outra pessoa, gate dentro da transação.

```prisma
// AccountingScopeSettings ganha: paymentApprovalThresholdCents BigInt?   (nulo = alçada desligada)
model PaymentRequest {
  id; userId; unitId
  targetType String       // PAYABLE_PAYMENT | SUPPLIER_ADVANCE | CUSTOMER_REFUND (F-DN-5 (b), ratificado)
  targetId String; payloadJson String; payloadHash String   // o pedido não muda depois de criado
  amountCents BigInt
  status String           // PENDING | APPROVED | EXECUTED | REJECTED | CANCELLED | STALE
  liveSlot String?        // @@unique([userId, unitId, targetType, targetId, liveSlot]): 1 pedido vivo por alvo
  requestedById; decidedById?; decisionReason?; executedRef String?
}
```

- **Quando vira pedido:** quem paga é funcionário **e** o valor comparado é igual ou maior que o limite. Abaixo do
  limite, paga direto, como hoje. O que se compara, em cada alvo (F-DN-5 (b)):

  | Alvo | `targetId` | Valor comparado com o limite | Por quê |
  |---|---|---|---|
  | Pagamento de título a pagar | o título | o maior entre o valor do pagamento e o valor original do título | pagar em pedaços não passa por baixo |
  | Adiantamento a fornecedor | a `clientKey` do adiantamento (ele ainda não existe) | o valor do adiantamento **mais** o saldo de adiantamentos em aberto do mesmo fornecedor | adiantar em pedaços não passa por baixo |
  | Reembolso a cliente | a venda ou o crédito de origem | o valor do reembolso **mais** o que já foi reembolsado da mesma origem | idem |

  A soma é lida dentro da transação que cria o pedido ou executa a saída. Aplicar adiantamento a um título, compensar e
  receber devolução de fornecedor não são saída de dinheiro: ficam fora. Sangria e transferência ficam fora, pela
  resposta do dono. O adiantamento só entra na alçada quando o §3.5 existir, e o reembolso, quando o
  `ESTORNO-PAGAMENTO` existir; o contrato já nasce com os três alvos.
- **O dono paga direto.** É a regra que já vale: a segregação só é cobrada de quem não é o dono (E22).
- **Aprovar:** capacidade nova `finance.payments.approve`, ou o dono. **Quem pediu não aprova** (checado dentro da
  transação). Aprovar grava `APPROVED` e executa o pagamento com o conteúdo guardado; o id do pedido é a chave de
  idempotência do pagamento. Se a execução falhar, o pedido fica `APPROVED` e a retomada repete só a execução.
- **Pedido velho:** se o saldo do título mudou, a aprovação responde 400 `payment_request_stale` e o pedido vira
  `STALE`. Erro de negócio é 400, nunca 401.
- **Fora da alçada:** a confirmação de baixa que vem do extrato bancário. O dinheiro já saiu; aprovar depois não
  protege nada.
- **Limite conhecido:** vários títulos pequenos do mesmo fornecedor passam por baixo do limite. O relatório de
  pagamentos por pessoa e fornecedor mostra; a v1 não bloqueia.
- **Só faz sentido com mais de uma pessoa.** Sem funcionário com acesso financeiro, o limite não tem efeito: tudo é do
  dono. Depende da fase UT-3 do `USUARIOS-DO-TENANT` (capacidades nas policies), que ainda não está na `main`
  (`docs/plano/nos/USUARIOS-DO-TENANT.md`, fases).

## 6. O que o Odoo e o ERPNext fazem (só produto)

### 6.1 Sessão de caixa

**Dúvida:** (1) quantas sessões abertas por caixa; (2) o que acontece com a diferença no fechamento; (3) quem pode
fechar com diferença; (4) como entram sangria e suprimento.
**Fonte:** Odoo, nas quatro partes.
**Regra adotada (D-2026-12-03-ODOO):**
1. Uma sessão não fechada por ponto de venda.
2. A diferença entre contado e esperado vira um movimento de ajuste do caixa, criado pelo sistema no fechamento. Na
   abertura, o contado é comparado com o saldo anterior e a diferença também é ajustada.
3. Há um limite opcional de diferença. Acima dele, só o gerente fecha (regra da tela de fechamento).
4. Entrada e saída de dinheiro são movimentos do caixa com motivo, e exigem permissão própria.
**Sem resposta:** nenhuma.
**Contexto (não é regra):** o ponto de venda do Odoo não vende sem sessão aberta. Isso é do desenho dele (toda venda é
da sessão), e a tela de venda do Luminaris não é um ponto de venda. Por isso virou o F-DN-1.
**Opções configuráveis:** limite de diferença (`set_maximum_difference`), desligado de fábrica; valor em
`amount_authorized_diff`.
**Onde vi:** `odoo/odoo@6f8e8e4` (20.0) — `addons/point_of_sale/models/pos_session.py` (`_check_pos_config`, 375-382;
`try_cash_in_out`, 777-794; ajuste de diferença, 930-966; `get_closing_control_data`, 620-621);
`addons/point_of_sale/models/pos_config.py` (130-131, 176);
`addons/point_of_sale/static/src/app/components/popups/closing_popup/closing_popup.js` (188-201).
**Busca negativa:** não se aplica.
**Configurações e ligações varridas:** `pos_config.py` (aberto nos campos citados); telas de fechamento, abertura e
movimento de caixa: `varrer` 8/8 arquivos, termos `amount_authorized_diff|is_manager`, 6 ocorrências no `closing_popup.js`.
**Não olhei:** as contas de ganho e perda do diário de caixa; o relatório da sessão; extensões `pos_*`.
**No Luminaris:** "ponto de venda" foi traduzido para "caixa físico" (`BankAccount` `CASH`). O esperado vem do razão,
não de uma soma própria da sessão: é desenho nosso. Os nós não têm autorização de código; a regra fica respondida, mas
não autoriza construir.

### 6.2 Alçada de pagamento

Não foi consulta para adotar regra: o modelo é o nosso (E22), como o roteiro pediu. Fica só o **contexto**, com a busca
**incompleta**:

- Odoo Community (`6f8e8e4`): nos modelos de pagamento, diário e configuração de `addons/account` e
  `addons/account_payment` (`varrer` 5/5 arquivos, termos `approv|authori[sz]|two step|threshold`), 0 ocorrências. A
  árvore tem 3 caminhos com `approv`, nenhum de pagamento.
- ERPNext (`frappe/erpnext@d227589`, `version-16`): a regra de autorização por valor
  (`erpnext/setup/doctype/authorization_rule/authorization_rule.json`, lista `transaction`, linha 40) cobre pedido,
  fatura e recebimento, **não** o pagamento.
- **Não varri:** o fluxo de trabalho genérico do Frappe nem os módulos da OCA (fora da cobertura da skill). Por isso
  não afirmo "não respondem".

## 7. Lei (só o que muda o desenho)

| Ponto | Conclusão | Fonte |
|---|---|---|
| Cota do profissional-parceiro | É dívida de repasse do salão e fica fora da receita bruta. A periodicidade vem do contrato. | [D01] art. 1º-A §§ 2º, 3º, 5º e 10 III; art. 1º-C I |
| Adiantamento a fornecedor | Ativo circulante até a nota chegar. | [D02] art. 179 I |
| Taxa da adquirente | Pertence ao período da venda (competência). | [D02] art. 177 |
| Compensação | Dívidas líquidas, vencidas e fungíveis; não em prejuízo de terceiro. | [D03] arts. 368, 369 e 380 |
| Dados de cartão | O desenho não guarda número de cartão. | escolha de desenho, sem norma lida |
| Retenção no adiantamento por serviço | Nasce no próprio adiantamento. Em 2027, pela IN RFB 2.356/2026; até 31/12/2026, pela IN SRF 459/2004. | [D06] arts. 10, 146 IV "g" e 147; [D05] art. 1º § 7º II (fonte oficial: Sistema Normas da Receita) |

**Não li** e declaro: a regra do Simples que exige CNPJ do parceiro para tirar a cota da receita (a lacuna resolvida
`L-20261121-033627-814a` cita a Res. CGSN 140, art. 2º § 5º VI); as normas do Banco Central sobre recebíveis de cartão;
a CLT sobre falta de caixa. Nenhuma muda as entidades propostas.

## 8. Forks — decisão do dono em 22/12/2026

Os cinco estão **RATIFICADOS**, na opção recomendada. As falas literais estão na cédula
[`D-2026-12-22-DINHEIRO-FORKS`](../plano/decisoes/D-2026-12-22-DINHEIRO-FORKS.md). O resto está em "Escolhas tomadas" (§9).

| ID | Pergunta | Opções e o que cada uma custa | Recomendação | Fonte | Decisão (22/12/2026) |
|---|---|---|---|---|---|
| **F-DN-1** | Venda em dinheiro exige caixa aberto? | (a) **Não exige.** A venda entra no caixa de qualquer jeito e a conferência mostra a diferença. Custo: ninguém é obrigado a abrir o caixa; a disciplina é do salão. · (b) **Exige.** Sem sessão aberta, a venda em dinheiro é recusada. Custo: quem esquecer de abrir o caixa não consegue vender; muda a tela de venda e o `RegisterPaymentService`. · (c) **O dono liga por unidade.** Custo: dois comportamentos para testar e manter. | **(a)** | §3.4; Odoo §6.1 (lá exige, mas lá tudo é ponto de venda); `RegisterPaymentService.ts:114` | **RATIFICADO → (a).** "Aceitar as 5 (Recomendado)", item 1 |
| **F-DN-2** | A cota do profissional-parceiro: como entra no balanço? | (a) **Separada já na venda.** A receita do salão nasce só com a cota dele. É o que a lei descreve. Custo: muda o lançamento da venda, que hoje é o vínculo contábil de cada unidade; é a mudança mais delicada deste documento. · (b) **Separada no fechamento do repasse.** A venda fica como está e o fechamento tira a cota do parceiro da receita. Custo: entre a venda e o fechamento, a receita do balanço fica maior que a fiscal. · (c) **Fora por enquanto.** Repasse continua na planilha do salão. Custo: a linha 10 da régua não fecha e o balanço segue com a cota do parceiro como receita. | **(a)**, com a pergunta ao contador do dossiê (§4 do relatório): a dívida entra na venda ou só quando o cliente paga? | [D01] art. 1º-A §§ 2º a 5º; E20, E21 | **RATIFICADO → (a).** "Já na venda (Recomendado)". A pergunta ao contador segue aberta em P-DN-1 (§12); mora no nó `REPASSE-PARCEIRO` |
| **F-DN-3** | Qual é o primeiro formato de extrato da adquirente? | (a) **Planilha genérica**, com as colunas mapeadas uma vez por adquirente. Serve a qualquer maquininha. Custo: o usuário faz o mapeamento; erro de mapeamento vira erro de conciliação. · (b) **Leitor pronto de uma adquirente** (a do primeiro cliente). Custo: só serve a ela; precisa de arquivos reais para escrever. · (c) **Os dois.** Custo: cerca de 2 PRs a mais. | **(a)** primeiro, com o encaixe para (b) pronto | §4; lacuna `L-20261213-044135-2d8a` (faltam arquivos de exemplo de 2 adquirentes) | **RATIFICADO → (a).** "Aceitar as 5 (Recomendado)", item 2 |
| **F-DN-4** | O NSU é obrigatório ao registrar venda em cartão? | (a) **Opcional.** Sem NSU, o sistema sugere o casamento por data, valor e bandeira, e uma pessoa confirma. Custo: mais conferência manual; duas vendas iguais no mesmo dia confundem. · (b) **Obrigatório.** Casamento exato. Custo: mais um campo em cada venda no cartão; se a recepção não digitar, a venda não fecha. | **(a)** | E10; §4 | **RATIFICADO → (a).** "Aceitar as 5 (Recomendado)", item 3 |
| **F-DN-5** | Que saídas de dinheiro passam pela alçada? | (a) **Só pagamento de título a pagar.** Custo: adiantamento, reembolso e sangria ficam de fora. · (b) **Toda saída para fora da empresa:** pagamento de título, adiantamento a fornecedor e reembolso a cliente. Transferência e sangria ficam de fora, porque o dinheiro continua na empresa e a conferência de caixa cobre a sangria. Custo: cerca de 1 PR a mais; depende do `ESTORNO-PAGAMENTO` para o reembolso. · (c) **Tudo, inclusive transferência e sangria.** Custo: a recepção não sangra o caixa sem aprovação; mais atrito no dia a dia. | **(b)** | §5; contexto dos ERPs §6.2 (busca incompleta) | **RATIFICADO → (b).** "Aceitar as 5 (Recomendado)", item 4 |

**Respondido pela consulta, sem pendência:** a diferença de caixa e o limite dela (`RESPONDIDO — D-2026-12-03-ODOO`, §6.1).

## 9. Escolhas tomadas (rotina, declaradas)

1. `BankAccount` é **pai** de `PaymentAccount`, de `BankStatement` e da futura `BankConnection`. Não funde as tabelas:
   `PaymentAccount` é conta de cobrança com credencial.
2. Uma conta = uma folha do plano; saldo lido do razão; a entidade não guarda saldo.
3. Colunas `glAccountId` antigas ficam. Preenchimento por rotina repetível, fora da migração.
4. Arquivar em vez de apagar; unicidade por folha, sem reaproveitar a chave.
5. Sem conta de "valor em trânsito" na v1. Transferência é um lançamento só.
6. Transferência entre unidades: recusada na v1.
7. O esperado da sessão de caixa é o saldo do razão.
8. **Uma conta de resultado para a diferença de caixa** (`4.9`), que recebe falta e sobra. O Odoo usa duas.
9. Taxa da adquirente na conta que já existe (`4.6`); desconto de antecipação em conta nova sob `4.3`, que já tem
   regra de DRE (`ACC/services/StatementMappingFixture.ts:43`).
10. Contas novas resolvidas **por configuração da unidade** (`AccountingScopeSettings`, como a conta de tarifa, E12),
    com criação por código só quando faltam. Evita o choque do E25.
11. A alçada compara o maior entre o valor do pagamento e o valor original do título.
12. O dono não passa pela alçada (E22).
13. Compensação só de títulos vencidos, como no desenho ratificado.
14. A conta do meio na venda não muda neste nó (§3.2).

**Contas novas propostas** (códigos conferidos como livres no plano padrão, nos kits, nos PRE-ADRs e nos BRIEFs da
`main` e das três branches abertas; cada BRIEF reconfere antes de usar):

| Código | Nome | Natureza | Observação |
|---|---|---|---|
| `1.1.1.03` em diante | uma folha por conta de banco ou de caixa nova | Ativo | sob `1.1.1`, para o fluxo de caixa enxergar (E13) |
| `1.1.2.05` | Adiantamentos a Fornecedores | Ativo | `1.1.2.04` já é "Recebíveis em Contestação" (venda e recebível) |
| `2.1.2.02` | Repasses a Profissionais-Parceiros | Passivo | cobre parte da lacuna `5fda` |
| `4.3.5` | Desconto na Antecipação de Recebíveis | Despesa | `4.3.4` é Juros sobre o Capital Próprio |
| `4.9` | Diferenças de Caixa | Despesa | **precisa de regra nova de DRE** no mesmo PR; `4.8` já é "Perdas com Créditos de Clientes" |

O plano antigo de 3 níveis (`CANONICAL_ACCOUNTS_PRE_L8`) é congelado e não recebe conta.

## 10. Corte em incrementos

Tamanho estimado em PRs de até 15 arquivos e 800 linhas, servidor e tela no mesmo BRIEF.

| # | Incremento | Nó | Depende de | PRs | Linha da régua |
|---|---|---|---|---|---|
| T1 | Conta de tesouraria: entidade, rotina de preenchimento, cadastro e saldo por conta | `TESOURARIA` | — | 3 | 13 |
| T2 | Conta no pagamento e no recebimento; extrato preso à conta | `TESOURARIA` | T1 | 2 | 13 |
| T3 | Transferência entre contas | `TESOURARIA` | T1 | 2 | 13 |
| T4 | Caixa físico: sessão, sangria, suprimento, conferência (venda em dinheiro não exige caixa aberto, F-DN-1 (a)) | `TESOURARIA` | T3 | 3 | 13 |
| T5 | Adiantamento a fornecedor | `TESOURARIA` | T2 | 2 | — |
| T6 | Compensação a pagar × a receber | `TESOURARIA` | T2. Já funciona com título avulso; alcança a venda depois do `VENDA-PARCELADA` | 3 | 09 |
| A1 | Adquirente, taxas, dados do cartão no pagamento (NSU opcional, F-DN-4 (a)) e agenda | `CONC-ADQUIRENTE` | T1, `PAGAMENTO-MISTO` | 3 | 15 |
| A2 | Extrato da adquirente por planilha com colunas mapeadas (F-DN-3 (a)): leitura, casamento, taxa, divergência | `CONC-ADQUIRENTE` | A1, arquivos reais | 3 | 15 |
| A3 | Repasse e antecipação: baixa de `1.1.2.02` | `CONC-ADQUIRENTE` | A1 | 2 | 15 |
| A4 | Agenda no fluxo de caixa; chargeback para a disputa | `CONC-ADQUIRENTE` | A3, `ESTORNO-PAGAMENTO` | 2 | 15 |
| L1 | Pedido e aprovação de pagamento: título, adiantamento a fornecedor e reembolso a cliente (F-DN-5 (b)) | `ALCADA-PAGAMENTO` | `USUARIOS-DO-TENANT` UT-3; T5 para o adiantamento; `ESTORNO-PAGAMENTO` para o reembolso | 4 | 19 |
| R1 | Repasse ao profissional-parceiro: cota separada na venda (F-DN-2 (a)), devolução, fechamento e título | `REPASSE-PARCEIRO` | `VENDA-PARCELADA` na `main`, conta de repasse, L-PES-1/2, P-DN-1 | 4 | 10 |

**Total: cerca de 33 PRs.** Ordem: T1 → T2 → T3 → T4 → T5 → T6 → A1 → A3 → A2 → A4 → L1; R1 quando as
dependências dele fecharem. A3 vem antes de A2 porque a baixa pelo extrato bancário funciona sem o arquivo da
adquirente. Isso respeita a `FILA-ORDEM` (§E: `TESOURARIA` na onda 2, `CONC-ADQUIRENTE` na 3, `ALCADA-PAGAMENTO` na 4).

**Nenhuma peça quebra a `main` sozinha:** todas as colunas novas são anuláveis e o comportamento antigo vale quando
estão vazias. Não se pede `integration/<nome>`.

**Fora destes nós:** boleto e CNAB de remessa (`F5`); DDA; extrato automático (`PRE-ADR-OPEN-FINANCE-EXTRATO`); ligação
direta com a maquininha (TEF ou API); crédito do cliente, sinal e escolha de banco por pagamento de venda
(`PAGAMENTO-MISTO`); comissão de empregado (folha, F-FOL-6); base e cálculo da comissão (`L-20261222-123137-8b6d`);
transferência entre unidades; conta em moeda estrangeira; aplicação financeira e empréstimo.

## 11. Riscos e como cada um seria percebido

| Risco | Como se percebe |
|---|---|
| A rotina de preenchimento muda saldo | Balancete por unidade antes e depois: qualquer centavo de diferença reprova. Ela não escreve lançamento, só `BankAccount` e `bankAccountId` |
| Migração cai pela metade no SQLite | Só `CREATE TABLE` e `ADD COLUMN` anulável, com prólogo que confere o que já existe; rodar duas vezes dá o mesmo resultado |
| Folha com lançamentos manuais vira "conta bancária" e o saldo assusta | A tela mostra o saldo do razão com o link para o razão da conta; a lista "conferir" do §3.1 |
| `1.1.2.02` já tem saldo antigo sem agenda | A1 traz uma tela de saldo inicial: a agenda só explica o que nasce depois dela, e o resto aparece como "sem agenda" até ser baixado à mão |
| Extrato real da adquirente difere do sintético | A2 não começa sem arquivos reais (lacuna `2d8a`); o teste usa o arquivo real, sem dado de cartão |
| Taxa lançada duas vezes (pelo extrato da adquirente e pela baixa bancária) | `feeEntryId` por parcela; a baixa bancária só calcula taxa de parcela com `feeCents` nulo; o amarre de `1.1.2.02` fica negativo se dobrar |
| Sessão de caixa confere contra razão atrasado | A tela de fechamento conta as vendas em dinheiro pendentes no reconcile antes de mostrar o esperado |
| Conta nova colide com conta que o usuário criou no mesmo código (E25) | Contas resolvidas por configuração (§9 item 10); a criação confere nome e natureza e, se não bater, pede escolha manual |
| Alçada contornada por títulos pequenos | Declarado como limite da v1; relatório de pagamentos por pessoa e fornecedor |
| Pedido aprovado e pagamento não executado | Estado `APPROVED` visível e retomável; alerta se passar de 1 dia |
| Separar a cota do parceiro na venda (F-DN-2 (a), ratificado) muda lançamento de unidade já em uso | Vale só para venda nova, com contrato em vigor e vínculo recompilado; sem isso, lançamento antigo com aviso. Teste que falharia antes: venda com contrato, `3.1` = cota do salão e `2.1.2.02` = cota do parceiro. **Devolvida:** `2.1.2.02` = 0 e receita líquida (`3.1` − `3.2`) = 0, com `3.1` ainda na cota do salão. **Cancelada:** `3.1` = 0 e `2.1.2.02` = 0 |
| Devolução tira de `3.2` a parte que era do parceiro | Mesmo teste, ramo da devolução: `3.2` só com a cota do salão |
| Amarre fiscal acusa diferença com o razão certo | O amarre muda no mesmo PR da perna nova (§3.7 item 3) |

## 12. Pendente de validação externa, insumos ausentes e achados

**Pendente de validação externa (não entra em checklist).**

- **P-DN-1 (única pergunta aberta; ao contador).** "A cota-parte do profissional-parceiro entra no passivo na data da
  venda ou só quando o cliente paga?" **Leitura mais segura, adotada até a resposta:** passivo na venda, junto com a
  receita, porque o crédito contra o cliente já está no ativo pelo valor cheio. **O que muda em cada resposta:** "na
  venda" → nada muda. "No recebimento" → a perna da venda passa a creditar uma conta de espera (repasse a realizar) e
  um lançamento novo, na liquidação, leva o valor para `2.1.2.02`; o fechamento do repasse não muda, porque o padrão já
  é pagar sobre vendas recebidas (§3.7 item 8). É uma conta e um lançamento a mais, sem mudar entidade.
- P-DN-4: no Simples, a cota só sai da receita bruta se o parceiro tiver CNPJ (a lacuna resolvida
  `L-20261121-033627-814a` cita a Res. CGSN 140, art. 2º § 5º VI; não reli). Se for assim, balanço e apuração do
  Simples diferem para parceiro sem CNPJ, e o amarre do item 3 do §3.7 precisa saber disso.
- P-DN-2: tributos do parceiro que o salão retém (L-PES-1/2).
- P-DN-3: norma do CFC que estende a competência à pequena empresa (não lida; §5 do dossiê).

**Insumos ausentes.**

- Arquivos reais de extrato de pelo menos 2 adquirentes (`L-20261213-044135-2d8a`).
- BRIEF do `PAGAMENTO-MISTO`: o A1 depende do formato final de `SalePayment`.
- Se as unidades de um tenant são o mesmo CNPJ ou empresas diferentes: decide a transferência entre unidades.

**Achados fora de escopo (na caixa).** `L-20261222-151253-3f70`: no razão, a cota do parceiro entra como receita do
salão (E21; fecha com o nó `REPASSE-PARCEIRO`, F-DN-2 (a)). `L-20261222-151254-b8ca` (nit): comentário com código antigo de conta.

## 13. Caso adversarial e checagem (OPS-001)

- **Objetivo sob a letra:** o dono quer saber onde está o dinheiro e se o que a maquininha pagou bate. O desenho
  responde com saldo por conta lido do razão e com o amarre de `1.1.2.02`.
- **Caso adversarial tentado:** "a conta do cartão é baixada por algum caminho que eu não vi". As duas buscas da
  primeira versão (constante e literal) não acharam crédito, **e a conclusão estava errada**: o estorno do
  `sale.settled` credita a conta em espelho, sem citar o código (E9). A revisão achou; a busca certa é por quem estorna
  o lançamento, não pelo código da conta. Continua verdade que nada baixa a conta pelo repasse.
- **A mesma classe de erro, procurada no resto do texto** (rodada 1): E18 (comissão) e E21 (cota do parceiro) dizem que
  nada **lança**; sem lançamento não há estorno a procurar. E14 a E17 são "não existe a entidade". E4 e E5 (conta do
  pagamento de título): o estorno do pagamento é espelho (`PayableService.ts:1279`, `ReceivableService.ts:535`) e por
  isso devolve à mesma folha, inclusive a escolhida pelo §3.2; nada a mudar. E9b nasceu desta volta: a devolução de
  venda paga não toca a conta do cartão.
- **Segundo caso adversarial (rodada 2 da revisão):** "período fechado quer dizer que nada foi lançado". Era o que o
  texto dizia, e é falso quando a queda vem depois do `postEntry`: a retomada cancelaria uma linha com lançamento no
  razão e mandaria o operador refazer, dobrando o valor. O §3.3 passou a procurar o lançamento antes de cancelar. A
  mesma pergunta vale para toda intenção em dois passos deste texto: transferência, adiantamento, devolução de
  adiantamento, sessão de caixa, compensação (§3.6) e repasse da adquirente (§4).
- **Checagem que teria falhado:** a primeira versão deste desenho mudava o `SaleSettledMapper` para escolher a conta do
  banco. `factory.ts:2789` mostra que a produção não o usa; a conta vem do vínculo da unidade (E6). O §3.2 foi refeito.
- **Não verificado:** nada foi executado; a tela não foi aberta; os ERPs foram lidos só nos pontos do §6. O E21 era
  inferido e passou a verificado em 22/12 (arquétipo lido); o comportamento em execução continua sem prova.

## Fontes

- Plano: `docs/plano/PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md` §3.1, §4 (F2) e §4b; `docs/mercado/REGUA-32-2026-12.md`
  linhas 09, 10, 13, 15 e 19; `docs/plano/FILA-ORDEM.md` §E; `docs/plano/decisoes/D-2026-12-22-LIDER-DE-MERCADO.md`.
- ADRs: `PRE-ADR-VENDA-RECEBIVEL.md` (§8, F-VR-4, F-VR-15, F-VR-19); `PRE-ADR-OPEN-FINANCE-EXTRATO.md` (F-OF-6);
  `PRE-ADR-FOLHA-CONTABILIZACAO.md` (§7, F-FOL-6); `ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md`.
- Lei: [D01] Lei 12.592/2012; [D02] Lei 6.404/1976; [D03] Código Civil, todos no acervo `ctresb/leis`, cópia de
  13/10/2026, sem alerta. [D04] (LC 123) foi carregado e não usado. [D05] IN SRF 459/2004 e [D06] IN RFB 2.356/2026: fora do acervo, lidas
  na API do Sistema Normas da Receita em 22/12/2026.
- ERPs: `odoo/odoo@6f8e8e4` (20.0); `frappe/erpnext@d227589` (version-16).
