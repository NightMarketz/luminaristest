# BE-INCR-ALCADA-PAGAMENTO — quem paga não aprova (BRIEF, servidor e tela)

> **Verdade:** o BRIEF cobre o nó inteiro (L1 do PRE-ADR) em 7 PRs e **não tem fork pendente** (o F-AL-1 foi
> respondido em 22/12). Hoje ninguém é "funcionário" na contabilidade: quem age é sempre o dono (`resolveAccountingScopeInternal.ts:18-19`).
> Por isso os PRs 0 a 3 nascem sem efeito para quem já usa, e a alçada só passa a valer com o PR-4, depois do `UT-3`.
> **Risco:** falta o `executa`. O ponto delicado é a execução depois de aprovar: `registerPayment` faz três gravações
> separadas e não tem chave contra repetição. Sem a chave e sem o estado `EXECUTING`, uma queda no meio paga duas vezes
> ou deixa o pedido aprovado para sempre (AL-2.2 a AL-2.5).

Sessão de planejamento. Não traz código e não é `executa`.
Escrito em 22/12/2026 sobre `b26b20ac2` (`dev/brief-tesouraria`, com o PRE-ADR em `c58f468c7`, depois da revisão do #1753).
Graus: **V** = li o arquivo nesta sessão · **I** = inferido, ou lido só em outro documento · **A** = assumido.
`ACC/` = `server/src/features/accounting/` · `schema` = `server/prisma/schema.prisma`.

## Resumo para o dono

- **O que entrega:** você define um valor por unidade. Quando alguém que **não é você** vai registrar uma saída de
  dinheiro para fora da empresa desse valor para cima, o sistema não registra: cria um pedido. Outra pessoa aprova ou
  recusa. Quem pediu nunca aprova o próprio pedido.
- **O que conta como saída para fora** (sua resposta de 22/12, F-DN-5): pagar conta, adiantar a fornecedor e reembolsar
  cliente. Sangria e transferência ficam de fora.
- **Você não passa pela alçada.** Paga direto, como hoje, e aprova qualquer pedido.
- **O que a unidade já instalada vê no primeiro dia:** nada muda. O limite nasce desligado. Mesmo ligado, só tem efeito
  quando existir funcionário com acesso a pagamentos (item de usuários, `UT-3`).
- **O que o sistema não faz:** não move dinheiro. Ele registra. A alçada protege o registro e a ordem das coisas
  (pedir, aprovar, pagar), não a senha do banco.
- **Dois buracos conhecidos, só mostrados em relatório:** vários títulos pequenos do mesmo fornecedor, e a baixa
  confirmada pelo extrato do banco (`L-20261222-180434-b553`).
- **Reembolso de crédito do cliente:** soma os reembolsos dos últimos 30 dias, como você respondeu (F-AL-1, §8).
- **Tamanho:** 7 PRs. Os três últimos esperam outros itens (usuários, tesouraria, reembolso).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`ALCADA-PAGAMENTO`](../plano/nos/ALCADA-PAGAMENTO.md), seção "O que o BRIEF tem de cobrir"; incremento L1 do [`PRE-ADR-DINHEIRO`](../adr/PRE-ADR-DINHEIRO.md) §10 |
| Autorização | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na régua inteira". Campo `autorizacao` do nó: "Cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Fork herdado | F-DN-5 (b), 7º questionário, item 4, fala literal: "A aprovação por valor vale para toda saída para fora da empresa: conta, adiantamento e reembolso; sangria e transferência ficam de fora." Cédula: [`D-2026-12-22-DINHEIRO-FORKS`](../plano/decisoes/D-2026-12-22-DINHEIRO-FORKS.md) |
| Achado de revisão que este BRIEF fecha | #1753, rodada 1, **A3** (`revisao-2026-12-22.md`): o desenho dizia que os outros alvos "dependem do F-DN-5" e só definia o gatilho do título. O PRE-ADR já corrigiu (§5, tabela dos três alvos). Aqui: §2.3 e os itens AL-2.1, AL-5.1 e AL-6.1 dizem o que se compara em cada alvo, e os critérios 4, 5, 27 e 29 provam |
| Insumos lidos | PRE-ADR-DINHEIRO §1 (E22 a E24), §5, §6.2, §8 a §12; o código da §1 abaixo; `BE-INCR-TESOURARIA-brief.md` §2.5, §4 e §14; `BE-INCR-USUARIOS-DO-TENANT-brief.md` itens 18 a 20 e §4.UT-3; por `git show`: estorno (`origin/dev/brief-estorno-pagamento`, §2.7 e contratos), pagamento misto (`origin/dev/brief-pagamento-misto`, §2.6 e PM-2.4), repasse (`origin/dev/brief-repasse-parceiro`, §2 e R12) e comissão (`origin/dev/brief-comissao`, busca por "alçada" e "título a pagar": nada) |
| Nós vizinhos | Consome: `PayableService.registerPayment`, `AccountingPolicy`, `reconcile_pending_items`, `tenantAccess` (capacidades), `SupplierAdvanceService` (tesouraria: `clientKey` e `sumOpenBySupplier`), `SaleRefundService` (estorno) e o reembolso de crédito (pagamento misto). É consumido por: ninguém. O título do repasse ao parceiro (`origin = 'PARTNER_SHARE'`) é um título a pagar e passa pela alçada sem código próprio |

## 1. O que foi medido

| # | Fato | Grau | Onde |
|---|---|---|---|
| M1 | A segregação de funções só é cobrada quando quem age não é o dono (`ownerUserId !== actorUserId`) | V | `ACC/policies/AccountingPolicy.ts:287-289` |
| M2 | Hoje os dois são sempre iguais: o escopo interno e o das rotas põem o mesmo usuário nos dois campos. Nenhuma alçada tem efeito antes do `UT-3` | V | `ACC/resolveAccountingScopeInternal.ts:18-19`; `AccountingPolicy.ts:283-286` (comentário "hoje owner === actor sempre") |
| M3 | O `UT-3.1` vai montar o escopo com `ownerUserId` = dono, `actorUserId` = funcionário e `access`; as policies passam a `can(scope.access, <capacidade>)`; `isOwner(scope)` = sem `access` e dono = ator. Jobs e pontes seguem sem `access` | I (lido no BRIEF de usuários; ainda não é código) | `BE-INCR-USUARIOS-DO-TENANT-brief.md:148-158, 399-405` |
| M4 | Molde da aprovação: checagem de permissão, estado, segregação (criador e quem submeteu não aprovam), pré-checagem do período, e dentro da transação o gate do período, a conferência do hash e a troca de estado | V | `ACC/services/EntryApprovalService.ts:215-262` |
| M5 | No molde, o motivo da recusa é opcional | V | `ACC/dtos/EntryApprovalDto.ts:111-113` |
| M6 | `registerPayment` faz, em ordem: leituras, CAS de soma (`OPEN\|PARTIALLY_PAID → PAYING`), linha de pagamento, `postEntry` (transação própria) e finalização. Antes do lançamento, a falha devolve o CAS; depois, quem conclui é o `reconcilePayables` | V | `ACC/services/PayableService.ts:740-883` |
| M7 | **O pagamento não tem chave contra repetição.** A linha nasce com id novo a cada chamada; o DTO é `unitId`, `method`, `paidAt`, `amountCents`, `.strict()` | V | `PayableService.ts:819-820`; `ACC/dtos/PayableDto.ts:446-453`; `schema:1342-1360` |
| M8 | O pagamento nunca passa do saldo, e o valor original do título não muda depois de criado (não há serviço que o edite) | V | `PayableService.ts:765-774`; busca por `async update` no serviço: zero |
| M9 | **A baixa pelo extrato chama o mesmo `registerPayment`**, com o escopo de quem confirma | V | `ACC/services/BankSettlementService.ts:465` |
| M10 | Quem chama `registerPayment` de título: `payableController`, `BankSettlementService` e o CLI de fixture. Nenhum job | V (busca por `registerPayment` em `server/src`, fora de teste: 15 arquivos; os outros são da venda e do contas a receber) | `server/src/controllers/payableController.ts`; `server/src/jobs/seedAccountingFixtureCli.ts` |
| M11 | Título preso em `PAYING` por queda é resolvido pelo `reconcilePayables` (volta a `OPEN` se não há pagamento em trânsito) | V | `PayableService.ts:1340-1355` |
| M12 | A configuração por unidade (`AccountingScopeSettings`) é **parâmetro governado**: com contador ativo, o `PUT` do dono responde 409 e a mudança vira proposta que o contador decide | V | `ACC/services/AccountingScopeSettingsService.ts:57-59, 78-90`; `ACC/services/policyVersionApply.ts:18-24` |
| M13 | Funcionário só alcança família de rota listada como aberta. `payables`, `entry-approvals` e `receivables` são "só dono" hoje. Família nova sem entrada reprova o teste de inventário | V | `server/src/middleware/tenantMemberGate.ts:8-12, 82, 88, 92` |
| M14 | O catálogo de capacidades tem `finance.payables` e `finance.receivables`. Não há capacidade de aprovar pagamento | V | `server/src/features/tenantAccess/domain/capabilities.ts:10-26` |
| M15 | A retomada de pendência despacha por `sourceType` a partir de `reconcile_pending_items`; a chave é `(dono, unidade, sourceType, sourceId)` e já existe o motivo `ACCOUNTING_PERIOD_NOT_OPEN` | V | `server/src/jobs/accountingSyncReconcile.job.ts:2729-2745`; `schema:2774-2792`; `ACC/dtos/ReconcilePendingDto.ts:18` |
| M16 | O título guarda quem o criou (`createdById`); o pagamento guarda quem pagou (`paidByUserId`) | V | `schema:1299, 1351` |
| M17 | A tesouraria entrega `PayablePayment.originKey`, anulável, única por unidade (TS-0.1); a `clientKey` do adiantamento, única por unidade, que devolve o mesmo adiantamento na repetição; e `sumOpenBySupplier(scope, counterpartyId, tx)` (TS-6.5) | I (BRIEF vizinho, ainda sem código) | `BE-INCR-TESOURARIA-brief.md:214-218, 226-230, 331-333, 415-416, 502-505` |
| M18 | O reembolso tem duas portas, as duas ainda só em BRIEF: `POST /api/sales/:saleId/refunds` (`SaleRefund`, `idempotencyKey`, trava `creditedBackCents + refundedCents + valor ≤ paidCents`) e `POST /api/customer-credits/:customerRef/refunds` (movimento `REFUND`) | I | `origin/dev/brief-estorno-pagamento`, BRIEF §2.7 e linhas 320-368; `origin/dev/brief-pagamento-misto`, BRIEF §2.6 e PM-2.4 |
| M19 | Evento de auditoria só entra com allowlist de campos, na mesma mudança | V | `ACC/domain/audit/auditCanonical.ts:70, 81-83` |
| M20 | A tela já tem painel de aprovação de lançamentos e de contas a pagar, e os serviços deles | V (nomes de arquivo) | `my-app/features/accounting/components/EntryApprovalsPanel.tsx`, `AccountsPayablePanel.tsx`; `my-app/lib/services/entryApprovals.service.ts`, `accountsPayable.service.ts` |

**Correções ao PRE-ADR, lidas aqui.**

1. **O limite não pode morar em `AccountingScopeSettings`** (PRE-ADR §5). Pelo M12, com contador ativo quem decidiria o
   limite do dono seria o contador, que é justamente um dos sujeitos à alçada. O limite vai para tabela própria, só do dono
   (§2.1). O mesmo problema existe no limite de diferença de caixa da tesouraria: está na caixa (`L-20261222-180433-8fd7`).
2. **"O maior entre o valor do pagamento e o valor original do título" é sempre o valor original** (M8). O texto do
   contrato usa o valor original; o efeito é o mesmo que o PRE-ADR pediu.
3. **"O id do pedido é a chave de idempotência do pagamento" não tem onde gravar hoje** (M7). Usa a `originKey` da
   tesouraria (M17), com o valor `payreq:<id do pedido>`. Por isso o PR-0 daqui vem depois do PR-0 de lá.
4. **A baixa pelo extrato não é outro caminho: é o mesmo serviço** (M9). Ficar "fora da alçada" exige uma exceção escrita,
   alcançável só por esse chamador (§2.8).
5. **Estado novo `EXECUTING`.** Com `APPROVED` sozinho, a retomada e a chamada de quem aprovou podem executar ao mesmo
   tempo, e a retomada não tem como desistir de um pedido sem correr contra um pagamento em curso (§2.6).
6. **A data do pagamento.** O pedido guarda a data pedida. Quem aprova pode informar a data em que o dinheiro saiu de
   fato; ela não faz parte do conteúdo travado (§2.6). Sem isso, pedido aprovado dois dias depois lançaria com data errada.

## 2. Desenho

### 2.1 Peças

1. **`PaymentApprovalPolicy`** (Prisma): uma linha por unidade, com `thresholdCents` anulável. Nulo ou sem linha =
   alçada desligada. Só o dono grava. Fora da política versionada do contador (correção 1).
2. **`PaymentRequest`** (Prisma): o pedido. Guarda o alvo, o conteúdo travado, o valor comparado e o estado.
3. **`PaymentApprovalGate`** (serviço pequeno, só leitura): responde "esta saída precisa de pedido?". É chamado por
   quem executa a saída. Não depende do serviço de pedidos, para não fechar ciclo na `factory`.
4. **`PaymentRequestService`**: criar, listar, aprovar, recusar, cancelar, tentar de novo e a retomada.
5. **Executor por alvo** (`PaymentRequestExecutor`): uma classe fina por tipo de saída, registrada na `factory`. Ela
   valida o conteúdo com o Zod do comando de destino, lê o alvo, diz se já foi executado e executa.

Fronteira (`module-boundary-selector`): Prisma first-class. É controle igual para todos, com transação entre pedido e
pagamento, e trilha. Nada entra em `DynamicTableService` nem em plugin.

### 2.2 Quem está sujeito

| Quem age | Sujeito à alçada? | Pode aprovar? | Como o código sabe |
|---|---|---|---|
| Dono | não (e por isso não cria pedido) | sim, qualquer pedido | `ownerUserId === actorUserId` e, depois do `UT-3.1`, `isOwner(scope)` |
| Funcionário | sim | só com `finance.payments.approve`, e nunca o próprio pedido | `policy.enforcesSegregationOfDuties(scope)` (M1) e `can(scope.access, …)` |
| Contador (vínculo ativo) | sim | não | mesmo predicado: dono ≠ ator; contador não tem `access` de funcionário |
| Job e ponte (escopo interno) | não chamam o pagamento de título (M10). A retomada só **conclui** pedido já aprovado por uma pessoa | não | escopo interno tem dono = ator; a retomada nunca cria nem aprova |

Regra contra o atalho de sistema: nenhum comando aceita um booleano "pular alçada". A execução aprovada entra com
`{ kind: 'APPROVED_REQUEST', requestId }`, e o serviço de destino **lê o pedido** e confere estado e alvo. Um teste
de arquitetura lista quem pode chamar `registerPayment`; chamador novo reprova até ser olhado (AL-2.8).

### 2.3 O que se compara com o limite

Precisa de pedido quando: quem age está sujeito **e** o limite está ligado **e** o valor comparado é **igual ou maior**
que o limite. Exemplos com limite de R$ 1.000,00.

| Alvo (`targetType`) | `targetId` | Valor comparado | Exemplo | PR |
|---|---|---|---|---|
| `PAYABLE_PAYMENT` | id do título | valor **original** do título | Título de R$ 1.500,00; pagar R$ 500,00 dele pede aprovação. Título de R$ 999,99 passa direto | PR-2 |
| `SUPPLIER_ADVANCE` | a `clientKey` do adiantamento | o adiantamento **mais** `sumOpenBySupplier` do fornecedor | Já há R$ 600,00 em aberto; adiantar R$ 400,00 dá 1.000,00 e pede aprovação | PR-5 |
| `CUSTOMER_REFUND`, venda | `sale:<saleRef>` | o reembolso **mais** o que a venda já reembolsou (`refundedCents`) | Venda com R$ 700,00 já devolvidos; devolver R$ 300,00 pede aprovação | PR-6 |
| `CUSTOMER_REFUND`, crédito | `credit:<customerRef>` | o reembolso **mais** os reembolsos de crédito do mesmo cliente **registrados nos últimos 30 dias** (F-AL-1) | R$ 700,00 devolvidos há 10 dias; devolver R$ 300,00 pede aprovação. Se foram há 31 dias, passa direto | PR-6 |

- **Contar antes de conferir.** No título não há soma: o valor original não muda (M8). No adiantamento e no reembolso,
  a linha (ou a reserva) é gravada primeiro e a soma é lida depois, na mesma transação, já com ela dentro. Se precisar
  de pedido e não houver, a transação desfaz tudo. Dois ao mesmo tempo não passam os dois por baixo.
- **O limite é lido na hora de cada saída.** Mudar o limite não mexe em pedido vivo: ele continua esperando decisão.
- **Fora da alçada:** aplicar adiantamento a título, compensar, receber devolução de fornecedor, sangria, suprimento,
  transferência (F-DN-5 (b)) e a baixa pelo extrato (§2.8).
- **Lançamentos:** a alçada não cria lançamento. O pagamento aprovado lança o mesmo de hoje, uma vez: título de
  R$ 1.500,00 por Pix → D `2.1.2.01` 1.500,00 / C `1.1.1.01` 1.500,00, `ap.payment` / id do pagamento. Título a pagar
  não se paga em cartão (meios: `Cash`, `Pix`, `TED`, `Boleto`); `1.1.2.02` não entra aqui.

### 2.4 Estados

| Estado | O que é | Sai para |
|---|---|---|
| `PENDING` | esperando decisão | `APPROVED`, `REJECTED`, `CANCELLED`, `STALE` |
| `APPROVED` | decidido, pagamento ainda não registrado (logo depois de aprovar, ou depois de uma falha) | `EXECUTING`, `STALE` |
| `EXECUTING` | uma execução em curso; só quem ganhou o CAS mexe | `EXECUTED`, `APPROVED` |
| `EXECUTED` | pagamento registrado; `executedRef` aponta para ele | fim |
| `REJECTED`, `CANCELLED`, `STALE` | fim sem pagamento | fim |

Vivo = `PENDING`, `APPROVED` ou `EXECUTING`: `liveSlot = 'LIVE'`. Nos estados finais, `liveSlot` fica nulo. O `@@unique`
com `liveSlot` garante um pedido vivo por alvo (molde: `schema:3210, 3222-3223`, citado no BRIEF da tesouraria, M17 de lá).
Toda troca de estado é um `UPDATE` condicional pelo estado anterior, dentro de transação, com a auditoria junto.

### 2.5 Criar o pedido

Ordem: (1) leituras e recusas: permissão para o comando de destino, conteúdo válido pelo Zod do comando, alvo existe e
aceita a saída (`executor.preflight`), e o gate diz que precisa de pedido. (2) Uma transação: grava o pedido `PENDING`
com `payloadJson`, `payloadHash` (SHA-256 do JSON canônico de alvo e conteúdo), `comparedCents`, `thresholdCents` da
hora e `targetSnapshot`; grava a auditoria. Não toca no alvo: o título segue `OPEN`.

- Dono, limite desligado ou valor abaixo: 400 `payment_request_not_required`. Não nasce pedido à toa.
- Já há pedido vivo no alvo: 409 `payment_request_already_open`, com o id dele. O `@@unique` decide entre dois ao mesmo tempo.
- O pedido não bloqueia o título. O dono ainda pode pagar direto; aí o pedido envelhece (§2.7).

### 2.6 Aprovar e executar: ordem, queda no meio e quem retoma

1. **Leituras (podem recusar, nada gravado):** permissão (403); pedido existe (404); está `PENDING` (409
   `payment_request_already_decided`); quem pediu não é quem aprova, salvo o dono (403 `payment_request_self_approval`);
   hash confere (400 `payment_request_tampered`); o alvo ainda está como no pedido (§2.7); o período da data efetiva
   está aberto (400 `ACCOUNTING_PERIOD_NOT_OPEN`, o pedido segue `PENDING` e quem aprova escolhe outra data).
2. **Transação A:** CAS `PENDING → APPROVED` **com a segregação na própria condição** (`requestedById <> ator`, salvo
   dono), gravando `decidedById`, `decidedAt` e `effectiveDate`; auditoria `payment_request.approved`. Zero linhas: relê e
   responde 409 ou 403. É o gate que vale; o passo 1 só dá a mensagem.
3. **Condução** (a mesma função para quem aprovou, para "tentar de novo" e para a retomada): CAS `APPROVED → EXECUTING`.
   Zero linhas: outro está conduzindo; devolve o pedido como está.
4. **Execução:** `executor.execute`. No título, `registerPayment(scope, id, conteúdo com paidAt = effectiveDate,
   { kind: 'APPROVED_REQUEST', requestId })`. Lá dentro: confere o pedido (`EXECUTING`, mesmo título); se já existe
   pagamento com `originKey = 'payreq:<id>'`, devolve esse; senão segue o fluxo de hoje e grava a `originKey`.
5. **Transação B:** CAS `EXECUTING → EXECUTED`, `executedRef`, `liveSlot` nulo; auditoria `payment_request.executed`;
   resolve a pendência, se havia.

| Cai ou falha | O que fica | Quem retoma e como |
|---|---|---|
| antes da transação A | pedido `PENDING` | ninguém; aprova de novo |
| entre A e o passo 3 | `APPROVED`, sem pagamento | a retomada, ou o botão "tentar de novo" |
| passo 4 recusa antes do lançamento (saldo, período, título em cancelamento) | o `registerPayment` já devolve o CAS (M6); o pedido volta a `APPROVED` com `failureCode`; nasce pendência `payment.request` | a resposta é 200 com o pedido `APPROVED` e o motivo; a tela oferece "tentar de novo" |
| processo morre no passo 4, antes do lançamento | `EXECUTING` parado; título talvez `PAYING` | a retomada, depois de 5 minutos sem mudança: se o título está `PAYING`, espera o `reconcilePayables` (M11); senão volta a `APPROVED` e conduz de novo |
| processo morre depois do lançamento | `EXECUTING`; pagamento com a `originKey` existe | a retomada acha o pagamento pela `originKey` e faz só a transação B. Não lança de novo |
| o alvo deixou de aceitar depois de aprovado (título pago por fora, cancelado, mês fechado) | `APPROVED` com `failureCode` | a retomada confirma, sem pagamento com a `originKey` e sem título em `PAYING`, e faz CAS `APPROVED → STALE`. Quem pediu refaz o pedido |

A retomada é um caso novo no despacho de pendências (`payment.request`, M15) e também varre `APPROVED` e `EXECUTING`
parados da unidade, para o caso de a pendência não ter sido gravada. Ela roda com escopo interno e **só conduz**:
nunca cria, aprova ou recusa. Pedido `APPROVED` ou `EXECUTING` há mais de 1 dia aparece destacado na tela, com a idade.

### 2.7 Recusar, cancelar e pedido velho

- **Recusar:** quem pode aprovar. Motivo obrigatório (3 a 255 caracteres). CAS `PENDING → REJECTED`. Quem pediu pode
  recusar? Não: ele cancela.
- **Cancelar:** quem pediu ou o dono. Só `PENDING`. CAS `PENDING → CANCELLED`.
- **Pedido velho:** na aprovação, se o alvo mudou desde o pedido, o pedido vira `STALE` (transação própria, que
  **fica gravada**) e a resposta é 400 `payment_request_stale`. Mudou = no título, o saldo em aberto é diferente do
  `targetSnapshot`, ou o título não aceita pagamento; no adiantamento, a `clientKey` já foi usada; no reembolso, o valor
  ainda reembolsável é diferente do `targetSnapshot`. Nunca 401.
- **Conteúdo não muda.** Não há rota de edição. Valor, meio, conta e alvo estão no hash. Errou: cancela e pede de novo.
- **Pessoa desligada:** pedido de quem saiu continua `PENDING` e a tela mostra quem pediu; quem aprova decide. Decisão
  de aprovador que saiu depois continua valendo, e a retomada conclui. Pedido sem aprovador disponível: o dono aprova.

### 2.8 Baixa pelo extrato e o relatório

A confirmação de baixa que vem do extrato fica fora (PRE-ADR §5: o dinheiro já saiu). Como ela usa o mesmo serviço
(M9), o `BankSettlementService` passa `{ kind: 'BANK_STATEMENT', settlementItemId }`, e o gate não é consultado. O
controller de pagamento nunca passa origem, e o DTO `.strict()` não tem o campo: pela API não há como pedir a exceção.

O que isso deixa passar, e o que vários títulos pequenos deixam passar, aparece no **relatório de pagamentos diretos**:
pagamentos de título feitos por quem não é o dono, sem pedido, no período, agrupados por pessoa e fornecedor, com
quantidade, soma e maior valor. É só leitura. Decidir se algum desses casos passa a pedir aprovação está na caixa
(`L-20261222-180434-b553`).

### 2.9 Permissão e rotas

Família nova `payment-requests`, **só dono** em `tenantMemberGate.ts` até o PR-4. Policy nova: `canConfigurePaymentApproval`
(só dono), `canApprovePayment` (dono; depois do PR-4, também `finance.payments.approve`), `canReadPaymentRequests` (quem
pode aprovar vê todos; quem só pede vê os seus). Criar pedido exige a permissão do comando de destino (no título,
`canManagePayable`). Na execução aprovada, o comando de destino aceita `canApprovePayment` no lugar da própria
permissão: quem aprova não precisa ter `finance.payables`.

O PR-4 põe `finance.payments.approve` no catálogo e abre a família a quem tem `finance.payables` ou a capacidade nova.
Nenhum papel recomendado ganha a capacidade sozinho: o dono concede. Erro de regra é 400 ou 409; sem permissão, 403; id
de outra unidade, 404. Nunca 401.

### 2.10 Tela

- **Contas a pagar** (`AccountsPayablePanel.tsx`): quando quem usa está sujeito e o título é do limite para cima, o
  botão do modal vira "Pedir aprovação". Título com pedido vivo mostra "Aguardando aprovação" e o botão some.
- **Aba nova "Pagamentos a aprovar"** em `AccountingView` (`?tab=aprovacao-pagamentos`): listas "Para aprovar", "Meus
  pedidos" e "Todos"; aprovar (com o campo "data do pagamento", já preenchido com a data pedida), recusar com motivo,
  cancelar, tentar de novo. Para o dono: o cartão "Limite de aprovação" e o relatório de pagamentos diretos.
- Textos no namespace `accounting`, em pt e en. O cartão do limite diz: "Vale para quem não é o dono."

## 3. Checklist numerado

Cada item vira um commit com o id no título.

**PR-0 — contrato**

- **AL-0.1** Migração única, aditiva, com prólogo defensivo (SQLite não desfaz pela metade): tabelas
  `payment_approval_policies` e `payment_requests` (§4). Nenhuma coluna em tabela existente. Rodar duas vezes dá o
  mesmo banco.
- **AL-0.2** `ACC/models/PaymentRequest.model.ts`: tipos de alvo, estados, o conjunto "vivo", o prefixo `payreq:`, o tipo
  `PaymentOrigin` e os códigos de erro.
- **AL-0.3** DTOs Zod `.strict()` da §4 e o snapshot de shape, inserindo sem reordenar.

**PR-1 — limite e pedido (servidor, só dono)**

- **AL-1.1** Policy: os três métodos da §2.9, na forma de hoje (dono = `ownerUserId === actorUserId`).
- **AL-1.2** `PaymentApprovalPolicyRepository` e `PaymentApprovalPolicyService`: ler e gravar o limite; evento
  `payment_approval.threshold_changed` com o valor antigo e o novo.
- **AL-1.3** `PaymentApprovalGate.requiresRequest(scope, comparedCents, tx?)`: sujeito, limite ligado e valor ≥ limite.
- **AL-1.4** `PaymentRequestRepository`: criar, achar, listar paginado, e os CAS de estado (um método por troca).
- **AL-1.5** Interface `PaymentRequestExecutor` e o executor do título só com `preflight` (valida com
  `RegisterPaymentSchema`, lê o título, devolve valor original, saldo e fornecedor).
- **AL-1.6** `PaymentRequestService`: criar (§2.5), listar, ler, recusar e cancelar (§2.7).
- **AL-1.7** Controller, rotas `payment-requests`, `openapi` com o guard de contagem de caminhos, linha "só dono" no
  `tenantMemberGate.ts`, eventos na allowlist do `auditCanonical.ts`.

**PR-2 — aprovar, executar e retomar (título)**

- **AL-2.1** `registerPayment` ganha o 4º parâmetro `origin?: PaymentOrigin`. Sem origem: consulta o gate com o valor
  original do título, depois de ler o título e **antes** do CAS; se precisa de pedido, 400 `payment_requires_approval`
  com `thresholdCents` e `comparedCents`, e nada é gravado.
- **AL-2.2** Origem `APPROVED_REQUEST`: confere o pedido (`EXECUTING`, alvo = este título), aceita `canApprovePayment`,
  devolve o pagamento que já existir com a `originKey` e grava a `originKey` na linha nova.
- **AL-2.3** Origem `BANK_STATEMENT`: não consulta o gate. `BankSettlementService.ts:465` passa a origem.
- **AL-2.4** Executor do título: `findExecuted` (pela `originKey`), `inFlight` (título `PAYING`) e `execute`.
- **AL-2.5** `PaymentRequestService.approve` e `drive` na ordem da §2.6, com `effectiveDate`.
- **AL-2.6** `retry` (rota) e a retomada: caso `payment.request` no despacho do job e a varredura de `APPROVED` e
  `EXECUTING` parados há mais de 5 minutos; pendência gravada na falha e resolvida no sucesso.
- **AL-2.7** Pedido velho: `STALE` na aprovação (§2.7) e na retomada (§2.6, última linha da tabela).
- **AL-2.8** Teste de arquitetura: lista fechada de quem chama `registerPayment` de título e de quem passa
  `BANK_STATEMENT` (só o `BankSettlementService`).

**PR-3 — tela e relatório**

- **AL-3.1** Servidor: `GET /api/payment-requests/direct-payments` (§2.8), com janela de até 92 dias.
- **AL-3.2** `my-app/lib/services/paymentRequests.service.ts` e os tipos.
- **AL-3.3** `PaymentRequestsPanel.tsx` com as três listas e as ações; estados vazio, carregando, erro com "tentar de
  novo" e sem permissão.
- **AL-3.4** `PaymentApprovalLimitCard.tsx` e `DirectPaymentsReport.tsx`.
- **AL-3.5** `AccountsPayablePanel.tsx`: "Pedir aprovação", "Aguardando aprovação" e o tratamento do 400
  `payment_requires_approval` (a tela oferece criar o pedido com os mesmos dados).
- **AL-3.6** Aba em `AccountingView.tsx` e textos em `pt/accounting.json` e `en/accounting.json`.

**PR-4 — abrir ao funcionário (depois do `UT-3.2`)**

- **AL-4.1** `finance.payments.approve` no catálogo; a policy troca a resposta para a forma do `UT-3.1` (`isOwner` e `can`).
- **AL-4.2** `tenantMemberGate.ts`: a família abre a `finance.payables` e a `finance.payments.approve`; teste por
  capacidade, com funcionário de verdade pela API.

**PR-5 — adiantamento a fornecedor (depois do PR-6 da tesouraria)**

- **AL-5.1** `SupplierAdvanceService` (criar): depois de gravar a linha `PAYING`, na mesma transação, lê
  `sumOpenBySupplier` e consulta o gate; aceita a origem `APPROVED_REQUEST`. **Checar antes:** se a soma já conta a
  linha `PAYING` recém-gravada; se não contar, o valor comparado é a soma mais o adiantamento.
- **AL-5.2** Executor `SUPPLIER_ADVANCE`: `targetId` = `clientKey`; executado = existe adiantamento com a `clientKey`.
- **AL-5.3** Tela de adiantamentos: "Pedir aprovação" e o estado do pedido.

**PR-6 — reembolso a cliente (depois do `ESTORNO-PAGAMENTO` e do `PAGAMENTO-MISTO`)**

- **AL-6.1** Reembolso de venda: depois da reserva na trava, na mesma transação, compara `refundedCents` já com este
  reembolso; aceita a origem aprovada. Executor com `targetId = sale:<saleRef>`; executado = `SaleRefund` com a
  `idempotencyKey` do conteúdo.
- **AL-6.2** Reembolso de crédito: o mesmo, com `targetId = credit:<customerRef>`. A soma é a dos reembolsos de crédito do
  cliente, na mesma unidade, já com o que está em curso e sem os desfeitos (F-AL-1). A janela conta pelo **momento do
  registro** (`createdAt` maior que agora menos 30 × 24 h), nunca pela data digitada: com a data digitada, bastaria
  lançar o reembolso com data antiga para sair da conta.
- **AL-6.3** Telas de reembolso: "Pedir aprovação" e o estado do pedido.

## 4. Contratos (esboço em Zod)

```ts
const cents = z.number().int().positive().max(MAX_CENTS);
const day = z.string().refine(isValidDateOnly);

export const PAYMENT_REQUEST_TARGETS = ['PAYABLE_PAYMENT', 'SUPPLIER_ADVANCE', 'CUSTOMER_REFUND'] as const;
export const PAYMENT_REQUEST_STATUSES =
  ['PENDING', 'APPROVED', 'EXECUTING', 'EXECUTED', 'REJECTED', 'CANCELLED', 'STALE'] as const;
export type PaymentOrigin =
  | { kind: 'APPROVED_REQUEST'; requestId: string }
  | { kind: 'BANK_STATEMENT'; settlementItemId: string };

SetPaymentApprovalPolicyDto = z.object({ unitId, thresholdCents: cents.nullable() }).strict();   // null desliga
PaymentApprovalPolicyView = { thresholdCents: string | null, subject: boolean, canApprove: boolean, canConfigure: boolean };

CreatePaymentRequestDto = z.discriminatedUnion('targetType', [
  z.object({ unitId, targetType: z.literal('PAYABLE_PAYMENT'), payableId: z.string().min(1),
             payload: RegisterPaymentSchema }).strict(),                       // o schema de pagar título, como estiver
  // PR-5: SUPPLIER_ADVANCE com payload CreateSupplierAdvanceDto · PR-6: CUSTOMER_REFUND com origem e payload
]);
ApprovePaymentRequestDto = z.object({ unitId, paidAt: day.optional() }).strict();   // data efetiva; padrão = a pedida
RejectPaymentRequestDto  = z.object({ unitId, reason: z.string().trim().min(3).max(255) }).strict();
CancelPaymentRequestDto  = z.object({ unitId }).strict();
ListPaymentRequestsQuery = z.object({ unitId, status: z.enum([...PAYMENT_REQUEST_STATUSES, 'LIVE']).optional(),
  mine: z.enum(['true', 'false']).optional(),                                  // texto, nunca coerce.boolean
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50) });
DirectPaymentsQuery = z.object({ unitId, from: day, to: day });                   // até 92 dias

PaymentRequestView = { id, targetType, targetId, status, comparedCents: string, thresholdCents: string,
  amountCents: string, method: string | null, requestedDate: string, effectiveDate: string | null,
  counterpartyName: string | null, requestedById, decidedById: string | null, decisionReason: string | null,
  executedRef: string | null, failureCode: string | null, createdAt, decidedAt: string | null };
DirectPaymentsRow = { paidByUserId: string, counterpartyId: string, counterpartyName: string,
  count: number, sumCents: string, maxCents: string };
```

```prisma
PaymentApprovalPolicy { userId; unitId; thresholdCents BigInt?; updatedById; createdAt; updatedAt
                        @@unique([userId, unitId]) }
PaymentRequest { userId; unitId; targetType; targetId; payloadJson; payloadHash; targetSnapshot?
                 amountCents BigInt; comparedCents BigInt; thresholdCents BigInt   // o limite na hora do pedido
                 status; liveSlot?                                                 // 'LIVE' enquanto vivo
                 requestedById; requestedDate; decidedById?; decidedAt?; decisionReason?; effectiveDate?
                 executedRef?; failureCode?; createdAt; updatedAt
                 @@unique([userId, unitId, targetType, targetId, liveSlot])
                 @@index([userId, unitId, status]) }
```

Rotas (`/api/payment-requests`): `GET /policy` · `PUT /policy` · `POST /` · `GET /` · `GET /:id` · `POST /:id/approve` ·
`POST /:id/reject` · `POST /:id/cancel` · `POST /:id/retry` · `GET /direct-payments`.

**Bordas, por comando.**

| Borda | Resposta |
|---|---|
| Dado antigo | Unidade sem linha de limite: alçada desligada, tudo como hoje. Pagamento antigo tem `originKey` nula e entra no relatório como pagamento direto se quem pagou não é o dono (hoje, nenhum: M2). Nenhuma leitura exige as tabelas novas |
| Repetição | Criar pedido para alvo com pedido vivo: 409 com o id do que existe. Aprovar o que já está `APPROVED`, `EXECUTING` ou `EXECUTED`: 409 `payment_request_already_decided` com o estado. `retry` em `EXECUTED`: devolve o pedido, sem efeito. Recusar ou cancelar o que já está no fim: 409. Gravar o mesmo limite: sem evento |
| Concorrência | Dois aprovam, ou um aprova e outro recusa: o CAS de `PENDING` decide; quem perde leva 409 e nada dele fica. Dois criam pedido do mesmo alvo: o `@@unique` decide. Quem aprovou e a retomada conduzem juntos: o CAS `APPROVED → EXECUTING` deixa um só. Resto de execução anterior (`APPROVED`, `EXECUTING` parado): a condução conclui em vez de recomeçar, pela `originKey` |
| Uso errado | Corpo fora do schema, limite zero ou negativo, janela do relatório acima de 92 dias, conteúdo que o comando de destino recusa, pedido desnecessário: 400 com código nomeado. Id que não existe ou de outra unidade: 404. Estado que não aceita a ação: 409 |
| Quem pode | Limite: só o dono. Criar: quem pode o comando de destino **e** está sujeito. Aprovar, recusar e `retry`: dono ou `finance.payments.approve`, nunca quem pediu (salvo dono). Cancelar: quem pediu ou o dono. Ler: quem aprova vê todos; os demais, só os seus (`mine` é forçado). Contador não aprova |
| Contagem | Título: valor original, sem soma. Adiantamento: soma dos adiantamentos vivos do fornecedor, sem janela, lida na transação com a linha já gravada. Reembolso de venda: `refundedCents` da venda, com a reserva já feita. A conta não "recomeça": acompanha o saldo vivo |
| Limite que recusa × só impresso | Recusam: o limite da alçada (400 `payment_requires_approval`), um pedido vivo por alvo, a segregação. Só mostrados: títulos pequenos e baixa pelo extrato (relatório), pedido aprovado há mais de 1 dia (destaque) |
| Efeito ao lado | Pagamento, lançamento e saldo do título: só pelo comando de destino. Pendência: `reconcile_pending_items`, `sourceType = 'payment.request'`, `sourceId` = id do pedido. Auditoria: na transação de cada troca de estado. Nenhum e-mail nem mensagem |
| Formato gravado | `PayablePayment.originKey = 'payreq:<id do pedido>'`. `payloadHash` = SHA-256 em hexadecimal do JSON canônico (chaves em ordem) de `{ targetType, targetId, payload }`. `targetSnapshot` = saldo em centavos, como texto. Datas de pagamento são dia de calendário (`YYYY-MM-DD`). Dinheiro em centavos inteiros (`BigInt` no banco, texto na resposta). Eventos: `payment_request.created`, `.approved`, `.rejected`, `.cancelled`, `.stale`, `.executed`, `.execution_failed` e `payment_approval.threshold_changed`, só com ids, valores, hash e códigos (sem nome de pessoa) |

## 5. Testes-guarda que falhariam hoje

1. Escopo com dono ≠ ator, limite de R$ 1.000,00, pagar título de R$ 1.500,00: hoje paga; depois, 400 e título `OPEN`.
2. Executar o mesmo pedido duas vezes (falha injetada depois do lançamento, depois a retomada): hoje não há chave e
   nasceriam dois pagamentos; depois, um pagamento e um lançamento.
3. Duas aprovações em paralelo do mesmo pedido: um pagamento só (roda no CI; no Windows o SQLite serializa).
4. Quem pediu tenta aprovar, com a pré-checagem removida de propósito no teste: o CAS da transação A ainda recusa.
5. Corpo de `POST /payables/:id/pay` com o campo `origin`: 400 do `.strict()`. Se alguém abrir o campo, o teste falha.
6. `tenantMemberGate.inventory.test.ts`: a família `payment-requests` tem entrada.
7. Unidade com contador ativo: o dono grava o limite e recebe 200 (com o limite em `AccountingScopeSettings` seria 409).
8. Baixa de título de R$ 1.500,00 pelo extrato, por não-dono: paga sem pedido e aparece no relatório.

## Critérios de aceite (DoR)

Nos critérios, "funcionário" é um escopo com dono ≠ ator; "limite" é R$ 1.000,00, salvo outro valor escrito.

Limite e gatilho:

1. **Dado** uma unidade sem limite gravado, **quando** um funcionário paga um título de R$ 50.000,00, **então** o
   pagamento é registrado como hoje e nenhum pedido nasce — *Verificação:* `*.integration.test.ts`
2. **Dado** o dono, **quando** grava o limite de R$ 1.000,00 e depois o lê, **então** recebe `thresholdCents = "100000"`,
   `subject = false` e `canApprove = true`, e a trilha tem `payment_approval.threshold_changed` com o valor antigo e o
   novo — *Verificação:* `*.acceptance.test.ts`
3. **Dado** uma unidade com contador ativo, **quando** o dono grava o limite, **então** 200 e o limite vale na hora;
   **quando** o contador tenta gravar, **então** 403 — *Verificação:* `*.integration.test.ts`
4. **Dado** o limite e um título de R$ 1.500,00, **quando** um funcionário tenta pagar R$ 500,00 dele, **então** 400
   `payment_requires_approval` com `comparedCents = "150000"`, o título segue `OPEN` com `paidCents = 0` e não há linha de
   pagamento nem lançamento — *Verificação:* `*.integration.test.ts`
5. **Dado** o limite, **quando** um funcionário paga um título de R$ 999,99, **então** o pagamento sai direto; **quando**
   paga um de R$ 1.000,00, **então** 400 `payment_requires_approval` — *Verificação:* `*.integration.test.ts`
6. **Dado** o limite, **quando** o dono paga um título de R$ 1.500,00, **então** o pagamento sai direto e o lançamento é
   D `2.1.2.01` 1.500,00 / C `1.1.1.01` 1.500,00 — *Verificação:* `*.integration.test.ts`
7. **Dado** o limite, **quando** o dono ou um funcionário com título abaixo do limite tenta criar pedido, **então** 400
   `payment_request_not_required` e nada é gravado — *Verificação:* `*.integration.test.ts`

Pedido:

8. **Dado** o limite e um título de R$ 1.500,00, **quando** um funcionário cria o pedido de pagar R$ 1.500,00 por Pix,
   **então** nasce um pedido `PENDING` com `comparedCents = "150000"`, o título segue `OPEN` e a trilha tem
   `payment_request.created` — *Verificação:* `*.acceptance.test.ts`
9. **Dado** um pedido vivo de um título, **quando** outro pedido do mesmo título é criado, **então** 409
   `payment_request_already_open` com o id do primeiro; **quando** dois são criados ao mesmo tempo, **então** existe um
   só — *Verificação:* `*.integration.test.ts`
10. **Dado** um pedido `PENDING`, **quando** quem pediu cancela, **então** fica `CANCELLED` e um novo pedido do mesmo
    título é aceito; **quando** outro funcionário sem poder de aprovar tenta cancelar, **então** 403 —
    *Verificação:* `*.integration.test.ts`
11. **Dado** um pedido `PENDING`, **quando** o aprovador recusa sem motivo, **então** 400; **quando** recusa com motivo,
    **então** fica `REJECTED` com o motivo e o título segue `OPEN` — *Verificação:* `*.integration.test.ts`
12. **Dado** dois funcionários sem poder de aprovar, **quando** um lista os pedidos, **então** vê só os seus, mesmo
    mandando `mine=false` — *Verificação:* `*.integration.test.ts`
13. **Dado** um pedido da unidade B, **quando** a unidade A o lê, aprova ou cancela, **então** 404 —
    *Verificação:* `*.acceptance.test.ts`

Aprovar e executar:

14. **Dado** o pedido do critério 8, **quando** o dono aprova, **então** o pedido fica `EXECUTED`, existe **um**
    pagamento de R$ 1.500,00 com `originKey = 'payreq:<id>'`, o lançamento é D `2.1.2.01` 1.500,00 / C `1.1.1.01`
    1.500,00, o título fica `PAID` e `paidByUserId` é quem aprovou — *Verificação:* `*.integration.test.ts`
15. **Dado** um pedido `PENDING`, **quando** quem pediu tenta aprovar, **então** 403 `payment_request_self_approval` e
    o pedido segue `PENDING`; o mesmo vale com a pré-checagem desligada no teste (o CAS recusa) —
    *Verificação:* `*.integration.test.ts`
16. **Dado** um pedido `PENDING`, **quando** duas aprovações chegam ao mesmo tempo, **então** uma responde 200, a outra
    409 `payment_request_already_decided`, e há um pagamento e um lançamento — *Verificação:* `*.integration.test.ts`
17. **Dado** um pedido `PENDING`, **quando** uma aprovação e uma recusa chegam ao mesmo tempo, **então** vale uma só, e
    se valeu a recusa não existe pagamento — *Verificação:* `*.integration.test.ts`
18. **Dado** um pedido criado no dia 10 com data pedida 10, **quando** é aprovado com `paidAt` = dia 12, **então** o
    pagamento e o lançamento têm a data 12 e o pedido guarda as duas — *Verificação:* `*.integration.test.ts`
19. **Dado** um pedido cuja data efetiva cai em mês fechado, **quando** é aprovado, **então** 400
    `ACCOUNTING_PERIOD_NOT_OPEN`, o pedido segue `PENDING` e nada é pago — *Verificação:* `*.integration.test.ts`
20. **Dado** um pedido com `payloadJson` alterado direto no banco, **quando** é aprovado, **então** 400
    `payment_request_tampered` e nada é pago — *Verificação:* `*.integration.test.ts`

Queda no meio e pedido velho:

21. **Dado** um pedido `APPROVED` sem pagamento (falha injetada entre a transação A e a execução), **quando** a
    retomada roda, **então** fica `EXECUTED` com um pagamento e um lançamento — *Verificação:* `*.integration.test.ts`
22. **Dado** um pedido `EXECUTING` cujo pagamento já foi lançado (falha injetada antes da transação B), **quando** a
    retomada roda duas vezes, **então** fica `EXECUTED`, com o mesmo pagamento e um lançamento só —
    *Verificação:* `*.integration.test.ts`
23. **Dado** um pedido de R$ 1.500,00 e o dono pagando R$ 200,00 do título por fora, **quando** o pedido é aprovado,
    **então** 400 `payment_request_stale`, o pedido fica `STALE` (gravado) e um pedido novo é aceito —
    *Verificação:* `*.integration.test.ts`
24. **Dado** um pedido `APPROVED` cujo título foi cancelado depois, **quando** a retomada roda, **então** o pedido fica
    `STALE` com `failureCode`, sem pagamento, e a pendência some da bandeja — *Verificação:* `*.integration.test.ts`
25. **Dado** uma execução que falha antes do lançamento, **quando** a aprovação responde, **então** é 200 com o pedido
    `APPROVED` e `failureCode`, existe uma pendência `payment.request` e o título voltou ao saldo de antes —
    *Verificação:* `*.integration.test.ts`

Extrato, relatório, adiantamento e reembolso:

26. **Dado** o limite e um funcionário confirmando pelo extrato a baixa de um título de R$ 1.500,00, **quando** a baixa
    roda, **então** o pagamento nasce sem pedido e o relatório de pagamentos diretos do período traz a linha dele, com
    soma `"150000"` — *Verificação:* `*.integration.test.ts`
27. **Dado** o limite e R$ 600,00 de adiantamentos em aberto de um fornecedor, **quando** um funcionário adianta
    R$ 400,00, **então** 400 `payment_requires_approval` com `comparedCents = "100000"` e nenhum adiantamento fica
    gravado; **quando** adianta R$ 399,99, **então** sai direto — *Verificação:* `*.integration.test.ts` (PR-5)
28. **Dado** o limite e dois adiantamentos de R$ 600,00 ao mesmo fornecedor ao mesmo tempo, feitos por funcionário,
    **quando** as duas chamadas terminam, **então** no máximo um foi pago direto — *Verificação:* `*.integration.test.ts` (PR-5)
29. **Dado** o limite e uma venda com R$ 700,00 já reembolsados, **quando** um funcionário reembolsa mais R$ 300,00,
    **então** 400 `payment_requires_approval` com `comparedCents = "100000"` e a reserva é desfeita —
    *Verificação:* `*.integration.test.ts` (PR-6)
30. **Dado** o limite e R$ 700,00 de crédito devolvidos ao cliente há 10 dias, **quando** um funcionário devolve mais
    R$ 300,00 de crédito, **então** 400 `payment_requires_approval` com `comparedCents = "100000"` e a reserva é
    desfeita; com os R$ 700,00 registrados há 31 dias, **então** o reembolso passa — *Verificação:* `*.integration.test.ts` (PR-6)
31. **Dado** o limite e R$ 700,00 de crédito devolvidos ontem com data digitada de 60 dias atrás, **quando** um
    funcionário devolve mais R$ 300,00, **então** 400 `payment_requires_approval`: a janela conta pelo registro, não pela
    data digitada — *Verificação:* `*.integration.test.ts` (PR-6)

Permissão e tela:

32. **Dado** um funcionário com sessão válida, **quando** chama qualquer rota de `/api/payment-requests` antes do PR-4,
    **então** 403 `MEMBER_ROUTE_NOT_ENABLED` (nunca 401) — *Verificação:* `*.acceptance.test.ts`
33. **Dado** o PR-4 e um funcionário com `finance.payables` e sem `finance.payments.approve`, **quando** cria um pedido,
    **então** 201; **quando** tenta aprovar o de um colega, **então** 403; **dado** outro com `finance.payments.approve`
    e sem `finance.payables`, **quando** aprova, **então** o pagamento é registrado — *Verificação:* `*.acceptance.test.ts`
34. **Dado** um funcionário desligado com um pedido `PENDING`, **quando** o aprovador lista, **então** o pedido aparece
    e pode ser aprovado ou recusado — *Verificação:* `*.integration.test.ts` (PR-4)

- [ ] Aba "Pagamentos a aprovar": cada lista mostra vazio, carregando, erro com "tentar de novo" e sem permissão —
  *Verificação:* `vitest`
- [ ] No modal de pagar, funcionário com título do limite para cima vê "Pedir aprovação" e nunca "Pagar"; título com
  pedido vivo mostra "Aguardando aprovação" — *Verificação:* `vitest`
- [ ] Pedido `APPROVED` ou `EXECUTING` há mais de 1 dia aparece com destaque e a idade em dias — *Verificação:* `vitest`
- [ ] A 375 px de largura não há rolagem horizontal, e aprovar, recusar e cancelar se faz só com Tab, Shift+Tab, Enter
  e Esc — *Verificação:* `runbook-tela`
- [ ] Toda chave nova de texto existe em `pt/accounting.json` e `en/accounting.json` — *Verificação:* `vitest`
- [ ] Servidor fora do ar ao aprovar: a tela mostra o erro e "tentar de novo"; a 2ª tentativa não cria segundo
  pagamento — *Verificação:* `vitest` e critério 22

- [ ] **Não funcional:** `GET /api/payment-requests` e `GET /api/payment-requests/direct-payments` com p95 ≤ 500 ms no
  servidor, com 50 mil lançamentos no tenant e 500 pedidos (destino §14, "Desempenho, lista"), medido com 20 chamadas
  seguidas contra o build de produção — *Verificação:* `runbook-tela` com a medição colada no PR-3
- [ ] **Não funcional:** exatidão — todo valor em centavo inteiro; um pedido executado tem exatamente 1 pagamento e 1
  lançamento (destino §14, "Exatidão monetária") — *Verificação:* `*.integration.test.ts` (critérios 14 e 22)

## Fora de escopo

- Sangria, suprimento e transferência (F-DN-5 (b)); aplicar adiantamento, compensar, devolução de fornecedor.
- Baixa pelo extrato dentro da alçada e limite somado por fornecedor e período (`L-20261222-180434-b553`).
- Aprovação em mais de um nível; limite por pessoa, por fornecedor ou por natureza de despesa; validade do pedido.
- Avisar o aprovador por e-mail ou WhatsApp (`L-20261222-180433-d9a2`). A v1 mostra a contagem na tela.
- Mover dinheiro: boleto, CNAB, Pix pelo sistema (`F5`). O sistema registra o que a pessoa fez no banco.
- Folha de pagamento e comissão de empregado: não são título a pagar deste módulo (BRIEF da comissão lido: nada sobre alçada).
- Editar pedido; cancelar pedido já aprovado; reabrir pedido recusado.
- Mudar `PostingService`, `DynamicTableService`, a tela de venda ou o limite de diferença de caixa da tesouraria.
- Papel recomendado com a capacidade de aprovar já marcada.

## 6. Fases, e o que a revisão deve conseguir provar

Comando de integração: `npx jest <caminho> --selectProjects integration --runInBand` (caminho antes da flag). Em todo PR:
`cd server && npx tsc --noEmit`; nos de tela, `cd my-app && npx tsc --noEmit` e build de produção.

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | AL-0.1 a 0.3 | migração aplicada duas vezes num banco com títulos e pagamentos; snapshot de DTO; `tsc` | nenhuma tabela existente muda | fecha com a migração verde |
| **PR-1** | AL-1.1 a 1.7 | critérios 2, 3, 7 a 13 e 30; teste de inventário do gate; guard do `openapi` | criar pedido não toca no título; um pedido vivo por alvo; limite só do dono, fora da política versionada | fecha antes de tocar em `PayableService` |
| **PR-2** | AL-2.1 a 2.8 | critérios 1, 4 a 6, 14 a 26; testes-guarda 2 a 5 | sem limite, diff zero no pagamento; pedido `EXECUTED` ⇔ exatamente 1 pagamento com a `originKey`; nenhum pagamento com `payreq:` sem pedido aprovado por pessoa; quem pediu ≠ quem aprovou (salvo dono) | sessão própria: mexe em `PayableService` e no job |
| **PR-3** | AL-3.1 a 3.6 | `npx vitest run my-app/features/accounting`; build; checklist de tela; medição do p95 | a tela nunca chama "pagar" quando a política diz `subject` e o título é do limite para cima; paridade pt/en | fecha a entrega visível ao dono |
| **PR-4** | AL-4.1 e 4.2 | critérios 33 e 34, com funcionário pela API | dono segue passando; família fechada a quem não tem as duas capacidades | curto; só depois do `UT-3.2` |
| **PR-5** | AL-5.1 a 5.3 | critérios 27 e 28 | nada gravado quando o gate recusa; a soma inclui a linha em curso | só depois do PR-6 da tesouraria |
| **PR-6** | AL-6.1 a 6.3 | critérios 29 a 31 | a reserva é desfeita quando o gate recusa; a janela usa `createdAt` | só depois do estorno e do misto |

Todos saem da `main` e voltam para ela. **Nenhum pede `integration/*`:** sem linha de limite a alçada está desligada, e
antes do `UT-3` ninguém está sujeito (M2); cada PR sozinho deixa a `main` como estava para quem usa. Todos mexem em
dinheiro ou acesso: `revisor-independente` obrigatório em todos.

### Fichas

| PR | Branch | Destino | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|---|---|
| PR-0 | `dev/al-0-contrato` | `main` | quem mexer em `schema.prisma` e no snapshot de DTO | PRE-ADR-DINHEIRO e este BRIEF na `main`; PR-0 da tesouraria (traz a `originKey`) | cerca de 7 arquivos, 300 linhas | revisor (migração em dinheiro) | rodar a migração; nada visível | `git revert`; as duas tabelas ficam vazias |
| PR-1 | `dev/al-1-pedido` | `main` | `factory.ts`, `routes/index.ts`, `docs.paths.ts`, `tenantMemberGate.ts`, `auditCanonical.ts`, `AccountingPolicy.ts` | PR-0 | 15 arquivos, cerca de 780 linhas | revisor | o dono grava o limite e cria pedido pela API; ainda sem efeito no pagamento | `git revert`; pedidos gravados ficam sem uso |
| PR-2 | `dev/al-2-aprovar` | `main` | PR-2 e PR-6 da tesouraria (`PayableService.ts`); `BankSettlementService.ts`; `accountingSyncReconcile.job.ts` | PR-1; PR-0 da tesouraria na `main` | cerca de 13 arquivos, 750 linhas | revisor | aprovar e pagar pela API | `git revert` só com zero pedidos `APPROVED` ou `EXECUTING`; pagamentos feitos ficam certos no razão |
| PR-3 | `dev/al-3-tela` | `main` | `AccountingView.tsx`, `AccountsPayablePanel.tsx`, `accounting.json` (PR-4 e PR-8 da tesouraria) | PR-2 | cerca de 14 arquivos, 780 linhas | revisor | o dono vê a aba, o limite e o relatório | `git revert` |
| PR-4 | `dev/al-4-funcionario` | `main` | `capabilities.ts`, `tenantMemberGate.ts` (nó `USUARIOS-DO-TENANT`, PR-9 da tesouraria) | `UT-3.2` na `main`; PR-3 | cerca de 6 arquivos, 250 linhas | revisor (acesso) | funcionário pede; quem tem a capacidade aprova. **A alçada passa a valer** | `git revert`; a família volta a só dono e os pedidos vivos ficam para o dono decidir |
| PR-5 | `dev/al-5-adiantamento` | `main` | `SupplierAdvanceService.ts`, tela de adiantamentos (tesouraria) | PR-2; PR-6 e PR-8 da tesouraria na `main` | cerca de 8 arquivos, 400 linhas | revisor | adiantamento do limite para cima vira pedido | `git revert`; adiantamento volta a sair direto |
| PR-6 | `dev/al-6-reembolso` | `main` | serviços de reembolso do estorno e do misto | PR-2; EP-4 do estorno e PM-2.4 do misto na `main` | cerca de 10 arquivos, 500 linhas | revisor | reembolso do limite para cima vira pedido | `git revert` |

## 7. Dado que já existe e como reverter

- **Primeiro dia da unidade instalada:** depois da migração, nada muda. Não há linha de limite; nenhum pagamento antigo
  é tocado; título e pagamento não ganham coluna.
- **Quando o dono liga o limite:** antes do PR-4, nada muda para ninguém, porque só o dono age. Depois do PR-4, vale
  para o próximo pagamento de funcionário. Pagamento já feito não é revisto.
- **Reverter:** desligar é gravar o limite nulo; pedidos vivos continuam decidíveis. Reverter código: os pagamentos
  executados são pagamentos comuns e ficam; a `originKey` gravada não atrapalha o código antigo. Nenhum dado é apagado.

## 8. Forks

| ID | Pergunta | Opções e o que cada uma custa | Recomendação | Fonte | Status |
|---|---|---|---|---|---|
| **F-AL-1** | No reembolso de **crédito** do cliente, o que se soma ao valor para comparar com o limite? | (a) **Todos os reembolsos de crédito já feitos ao cliente, desde sempre.** É a letra do PRE-ADR ("da mesma origem"). Custo: cliente antigo, com reembolsos legítimos somando o limite, passa a pedir aprovação em todo reembolso, para sempre. · (b) **Os reembolsos de crédito do cliente nos últimos 30 dias.** Custo: quem espera 31 dias passa por baixo; é uma regra a mais para explicar. · (c) **Só o valor deste reembolso.** Custo: reembolsar em pedaços passa por baixo no mesmo dia; contraria o que o PRE-ADR quis evitar. | **(b)** | PRE-ADR §5 (tabela dos alvos); BRIEF do pagamento misto §2.6 (o crédito é saldo por cliente, sem "origem" única). Odoo e ERPNext não têm aprovação por valor em pagamento nem em reembolso nos módulos varridos (PRE-ADR §6.2, busca incompleta: não é "não respondem") | **RATIFICADO (b)** — dono, chat, 22/12/2026, 12º questionário: "Últimos 30 dias (Recomendado)" |

**`RESPONDIDO — D-2026-12-03-ODOO`** (consulta feita pela sessão; a skill foi aplicada parte por parte).

**Dúvida:** (1) quem criou o título pode aprovar o pagamento dele? (2) a recusa exige motivo? (3) pedido tem validade?
(4) o que acontece com pedido pendente quando o limite muda? (5) quem pode aprovar e age acima do limite precisa de
outra pessoa? (6) o limite inclui o próprio valor (≥) ou só acima dele (>)?
**Fonte:** (1) ERPNext (núcleo Frappe), porque o Odoo não tem código para o caso; (5) decisão nossa, não foi consulta;
(6) Odoo; (2), (3) e (4) nenhum dos dois.
**Regra adotada (D-2026-12-03-ODOO):**
1. A restrição de "não aprovar o próprio" olha o **autor do documento que está sendo aprovado**. Aqui, o documento é o
   pedido: quem pediu não aprova. Quem criou o título **pode** aprovar o pagamento pedido por outra pessoa.
6. Valor **igual** ao limite já pede aprovação; só abaixo passa direto. (Bate com o PRE-ADR §5.)
**Sem resposta:** (2), (3) e (4). São escolhas de rotina, declaradas na §11 (itens 6, 7 e 8); nenhuma muda dado nem lei.
**Contexto (não é regra):** no Odoo, o pedido de compra em dois passos não tem recusa, só cancelamento sem motivo; não
tem validade; e nada reavalia pedidos "a aprovar" quando o valor mínimo muda. Lá, quem é gerente de compras confirma
o próprio pedido acima do valor, sem segunda pessoa. No Frappe, permitir a autoaprovação vem **ligado** de fábrica.
Nos dois pontos vale o nosso (parte 5): o PRE-ADR §5 e o molde `EntryApprovalService.ts:228-239` proíbem.
**Opções configuráveis:** Odoo: níveis de aprovação da compra (`po_double_validation`, de fábrica em um passo, isto é,
desligado) e valor mínimo (`po_double_validation_amount`, de fábrica 5000). Frappe: "permitir autoaprovação" por
transição (`allow_self_approval`, de fábrica 1).
**Onde vi:** `odoo/odoo@b90af5a` (20.0) — `addons/purchase/models/purchase_order.py` (`_approval_allowed`, 1339-1348;
`button_approve`, 704-708; `button_confirm`, 714-727); `addons/purchase/models/res_company.py` (33-40);
`addons/purchase/views/purchase_views.xml` (117, 127). `frappe/frappe@1e59ebb` (version-16) — `frappe/model/workflow.py`
(136-143, 307-308); `frappe/workflow/doctype/workflow_transition/workflow_transition.json` (63-69).
**Busca negativa:** Odoo, `varrer` 35/35 arquivos de `addons/purchase/(models|views|wizard|data)`, termos
`expir|validity|valid_until|reject|refus|reason|self[_ -]?approv|create_uid`: 4 ocorrências, todas `create_uid` em dado
de demonstração.
**Configurações e ligações varridas:** Odoo: `res_company.py` e `res_config_settings.py` de `purchase` (abertos nos
campos citados); telas de `purchase` (`varrer` 27/27, termos `double_validation|to approve|_approval_allowed|
button_approve|date_approve`, 69 ocorrências em 8 arquivos). Frappe: `varrer` 4/4 arquivos do fluxo de trabalho. ERPNext
(`frappe/erpnext`): **não varri** nesta sessão; o PRE-ADR §6.2 já tinha olhado a regra de autorização dele.
**Não olhei:** extensões `purchase_*` do Odoo; `hooks.py` do ERPNext; o `.js` do fluxo de trabalho do Frappe; OCA.
**No Luminaris:** tradução usada: "pedido de compra a aprovar" e "documento em fluxo de trabalho" → "pedido de
pagamento". A parte 1 está na §2.6, passo 1: só quem pediu é barrado; quem criou o título não é. O nó tem autorização só
de documento; a regra fica respondida e não autoriza construir.

## 9. Pendente de validação externa

Nada. A alçada não cria lançamento, conta nem obrigação fiscal; não há pergunta ao contador. Não pesquisei norma sobre
controle interno de pagamento em pequena empresa: não conheço obrigação legal e não afirmo que não exista.

## 10. Insumos ausentes

- A forma final do `UT-3.1` (`isOwner`, `can`, `access` no escopo): por isso o PR-4 espera, e os PRs 1 a 3 usam a
  comparação de dono que existe hoje.
- Se `sumOpenBySupplier` conta a linha `PAYING` recém-gravada (AL-5.1 checa antes de usar).
- A assinatura final dos serviços de reembolso (estorno EP-4.1, misto PM-2.4): os dois BRIEFs ainda não estão na `main`.
- Como a tela mostra o nome de quem pediu: depende da listagem de membros do `UT-2`. Até lá, mostra "funcionário".

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. Limite em tabela própria, só do dono, fora da política versionada (correção 1).
2. Estado `EXECUTING` e a `originKey` da tesouraria como chave do pagamento (correções 3 e 5).
3. O pedido é explícito: a rota de pagar responde 400 `payment_requires_approval` e a tela cria o pedido. A rota de
   pagar não muda de formato de resposta.
4. Pedido velho por igualdade estrita do saldo: qualquer mudança no título desde o pedido pede novo pedido.
5. Quem aprova pode informar a data efetiva; o resto do conteúdo é travado por hash (correção 6).
6. Recusa com motivo obrigatório (no molde é opcional, M5): quem pediu precisa saber por quê.
7. Pedido não vence. Fica na lista até alguém decidir ou cancelar.
8. Mudar o limite não reavalia pedido vivo.
9. Contador está sujeito e não aprova. Só dono ou `finance.payments.approve`.
10. Quem aprova não precisa de `finance.payables`: a execução aprovada aceita a permissão de aprovar.
11. Pedido de funcionário desligado continua na lista; sem cancelamento automático.
12. Execução que falha depois de aprovar responde 200 com o pedido `APPROVED` e o motivo: a decisão já foi gravada.
13. Retomada considera `EXECUTING` parado depois de 5 minutos; destaque na tela depois de 1 dia (PRE-ADR §11).
14. Relatório de pagamentos diretos com janela de até 92 dias, sem exportação.
15. Um PR por alvo novo (adiantamento, reembolso), cada um depois do nó que cria o alvo.
16. O título do repasse ao parceiro passa pela alçada como qualquer título, sem código próprio.

## 12. Achados fora de escopo (na caixa)

- `L-20261222-180433-8fd7` (spec, operação): o limite de diferença de caixa da tesouraria cai na política governada
  pelo contador (M12).
- `L-20261222-180433-d9a2` (feature, produto): avisar o aprovador de pedido pendente fora da tela.
- `L-20261222-180434-b553` (fork, produto): baixa pelo extrato e títulos pequenos passam sem aprovação; a v1 só mostra.

## 13. Dependências de merge

- `docs/adr/PRE-ADR-DINHEIRO.md` e este BRIEF · antes · o PR-0 não tem ficha de origem na `main`.
- PR-0 da tesouraria (`dev/ts-0-contrato`) · antes do PR-2 daqui · sem `PayablePayment.originKey` não há chave contra
  o pagamento em dobro.
- PR-2 da tesouraria (conta no pagamento) · antes ou depois do PR-2 daqui · o conteúdo do pedido é validado pelo
  `RegisterPaymentSchema` do momento; se a conta entrar depois, pedidos antigos seguem válidos sem conta.
- PR-0 → PR-1 → PR-2 → PR-3 · antes · cada um usa tabela, serviço ou rota do anterior.
- `UT-3.1` e `UT-3.2` · antes do PR-4 · sem eles ninguém está sujeito e a capacidade não é lida por ninguém.
- PR-6 e PR-8 da tesouraria · antes do PR-5 · o serviço e a tela do adiantamento nascem lá.
- EP-4 do estorno e PM-2.4 do misto · antes do PR-6 · os serviços de reembolso nascem lá.
- PR-9 da tesouraria e PR-4 daqui · qualquer ordem, o segundo refaz a base · os dois acrescentam ao catálogo e ao gate.

## 14. Write-set

- **PR-0:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `ACC/models/PaymentRequest.model.ts`,
  `ACC/dtos/PaymentRequestDto.ts`, snapshot de DTO, testes.
- **PR-1:** `ACC/repositories/PaymentRequest*.ts`, `ACC/repositories/PaymentApprovalPolicy*.ts`,
  `ACC/services/PaymentApprovalPolicyService.ts`, `ACC/services/PaymentApprovalGate.ts`,
  `ACC/services/PaymentRequestService.ts`, `ACC/services/PaymentRequestExecutor.ts`,
  `ACC/services/PayablePaymentRequestExecutor.ts`, `ACC/policies/AccountingPolicy.ts`,
  `server/src/controllers/paymentRequestController.ts`, `server/src/routes/paymentRequests.ts`,
  `server/src/routes/docs/payment-requests.paths.ts`, testes.
- **PR-2:** `ACC/services/PayableService.ts`, `ACC/repositories/PayableRepository.ts`,
  `ACC/services/BankSettlementService.ts`, `PaymentRequestService.ts`, `PayablePaymentRequestExecutor.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`, `ACC/dtos/ReconcilePendingDto.ts`, controller, rota, testes.
- **PR-3:** `ACC/repositories/PayableRepository.ts` (leitura do relatório), controller, rota,
  `my-app/lib/services/paymentRequests.service.ts`, `my-app/features/accounting/components/PaymentRequest*.tsx`,
  `PaymentApprovalLimitCard.tsx`, `DirectPaymentsReport.tsx`, `AccountsPayablePanel.tsx`,
  `my-app/features/accounting/AccountingView.tsx`, `my-app/public/locales/{pt,en}/accounting.json`, testes.
- **PR-4:** `server/src/features/tenantAccess/domain/capabilities.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `ACC/policies/AccountingPolicy.ts`, testes.
- **PR-5:** `ACC/services/SupplierAdvanceService.ts`, `ACC/services/SupplierAdvanceRequestExecutor.ts`,
  `ACC/dtos/PaymentRequestDto.ts`, `my-app/features/accounting/components/SupplierAdvance*.tsx`, testes.
- **PR-6:** os serviços de reembolso do estorno e do misto (caminho final nos BRIEFs deles),
  `ACC/services/CustomerRefundRequestExecutor.ts`, `ACC/dtos/PaymentRequestDto.ts`, telas de reembolso, testes.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs.paths.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `ACC/domain/audit/auditCanonical.ts`, `server/src/features/tenantAccess/domain/capabilities.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`.

## 15. Frase de `executa`

> Executa o BE-INCR-ALCADA-PAGAMENTO, do PR-0 ao PR-3, um PR por vez, da `main` para a `main`, depois do PR-0 da
> tesouraria. O PR-4 fica para depois do UT-3; o PR-5, para depois do adiantamento da tesouraria; o PR-6, para depois do
> reembolso (estorno e pagamento misto).

## 16. OPS-001

1. **Objetivo sob a letra:** o dono quer que dinheiro grande não saia pela mão de uma pessoa só. O desenho exige duas
   pessoas no registro e deixa escrito o que ele não cobre (o banco em si, o extrato, os títulos pequenos).
2. **Graus:** cada fato da §1 traz o grau e o lugar. M3, M17 e M18 são de BRIEFs sem código: por isso os PRs 4, 5 e 6 esperam.
3. **Caso adversarial tentado:** "o funcionário foge da alçada por outro caminho do mesmo serviço". Busca por quem
   chama `registerPayment` achou a baixa pelo extrato (M9), que o PRE-ADR tratava como caminho à parte. Virou a
   exceção escrita, o teste de arquitetura e a lacuna `b553`. Segundo caso: "sistema aprova sozinho". A retomada só
   conduz pedido com `decidedById` de pessoa (§2.6).
4. **Checagem que teria falhado:** "o limite fica em `AccountingScopeSettings`" caiu ao ler
   `AccountingScopeSettingsService.ts:83-85`; "o id do pedido é a chave do pagamento" caiu ao ler `PayableService.ts:819`.
5. **Duas primeiras linhas:** verdade e risco estão no topo.
6. **Não verificado:** nada foi executado; a tela não foi aberta; a idade do alerta da bandeja de pendências; os
   serviços de adiantamento e de reembolso (só BRIEF); como o `UT-3` vai mapear `canManageBankSettlement`; o
   comportamento do SQLite em duas transações de leitura e escrita ao mesmo tempo (critérios 16, 17 e 28 rodam no CI).
