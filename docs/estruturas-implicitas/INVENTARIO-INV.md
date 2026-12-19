# Inventário de invariantes implícitas (descoberta)

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

- **Tema:** B, invariantes implícitas. **Prefixo:** INV.
- **Data:** 2026-11-10. **Commit analisado:** `d3cf331e7`.
- **Forma-alvo** (bloco de tema B, com o campo do repositório preenchido conforme `docs/estruturas-implicitas/CONTEXTO.md`): um ponto
  único de garantia no domínio, que toda escrita atravessa, mais um teste de propriedade por invariante, com `fast-check`, só em
  `server/` (em `my-app/` não há: a propriedade se escreve no server ou vira teste de exemplo em Vitest). Escrever o teste é
  Representação. Constraint de banco é D4: só recomendar.
- **Entrada:** `INVENTARIO-SM.md` (68 fichas, 45 achados). Pré-condição de transição já fichada lá é citada pelo ID (SM-nn, F-nn.n da
  SM) e não é fichada de novo.
- **Natureza:** somente leitura. Este arquivo é o único artefato. Nenhum código, teste, configuração ou dependência foi alterado.
- **Cobertura parcial declarada:** o orçamento de contexto da sessão acabou antes de `my-app/**` e de parte do server. A lista exata
  está no item 1 do fechamento.
- **Complemento de 2026-11-10** (aprovado pelo dono no chat: "Sim, complementar B"), sobre o mesmo commit `d3cf331e7`: varreu
  `my-app/` (em parte, ver item 1 do fechamento), as 6 pontes venda → razão, `server/src/jobs/`, 5 dos 87 controllers por inteiro e os
  demais por busca, e os trechos "não lido" das fichas. Reabriu F-37.1, F-11.2 e F-12.1. Acrescentou as fichas INV-40 a INV-42 e 9
  achados; retirou F-02.2 e F-16.1. Nada foi renumerado nem apagado: o que mudou em ficha existente está marcado
  "(complemento 2026-11-10)". **A cobertura continua parcial**: os módulos de `server/src/features/` listados no item 1 seguem sem
  varredura, e parte do front só foi lida por busca.

## Legenda e método

- `S/` = `server/src/`; `A/` = `server/src/features/accounting/`; `schema` = `server/prisma/schema.prisma`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha. **[OBS] arquivo:linha**: a linha veio da coleta (três leitores, só
  `Read`/`Grep`, trecho literal copiado) e não foi reaberta. **[INF]**: inferido, com a base declarada.
- "não localizado" = busca feita sem achado; "não lido" = trecho que a coleta não abriu.
- **Corrida no SQLite:** o repositório roda um processo Node por arquivo SQLite (teto declarado em
  `S/features/dynamicTables/docs/validation-and-governance.md:70-72` [OBS ✔]). Gate relido **dentro** da transação da escrita é
  tratado aqui como garantia; gate lido **antes** da transação é candidato a "violável por concorrência". Toda corrida é [INF]: a
  descoberta lê código parado.
- "Teste de propriedade": `fast-check` aparece em 7 arquivos de teste do server (5 em `S/features/dp/models/**`, 1 em
  `S/features/sectorKits`, 1 em `S/__tests__`) e em nenhum de `A/` [OBS ✔] (`grep fast-check`). Os testes citados nas fichas são de
  exemplo, salvo indicação.
- **(complemento 2026-11-10)** `M/` = `my-app/`; `DT/` = `server/src/features/dynamicTables/`. No complemento a coleta foi de nove
  leitores (só `Read`/`Grep`/`Glob`, sem classificar). **[OBS ✔]** segue sendo só o que a sessão principal leu; toda linha que
  sustenta achado de Correção novo ou reaberto foi reaberta. "Tela" numa ficha = o que `my-app/` faz com a mesma regra: **repete**
  (a tela barra e o servidor também), **só na tela** (o servidor aceita o que a tela barra) ou **não confere** (só o servidor barra).

---

# Parte A: razão contábil

## INV-01 Partidas dobradas

- **Enunciado:** sempre que um lançamento é gravado, Σ débito = Σ crédito, em centavos inteiros, e a soma é maior que zero.
- **Origem:** [OBS ✔] schema:830 "Σdebit = Σcredit (enforced in the posting service)"; [OBS ✔] schema:1016.
- **Dados:** `JournalEntry`, `Posting`.

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| `PostingService.postEntry` | sim, antes da tx | [OBS] `A/services/PostingService.ts:352` → `assertCentsAndBalance` `:260-283` (`:280`); tx `:376`; sem releitura na tx |
| `PostingService.reverseEntry` | parcial: confere o original, o espelho sai da troca D/C | [OBS] `:632`, `:696-697`, tx `:648` |
| `EntryApprovalService.createDraft` / `updateDraft` | sim, sobre o DTO | [OBS] `A/services/EntryApprovalService.ts:84`, `:133` → `assertBalanced` `:394-400` |
| `submitForApproval` | sim, sobre as partidas gravadas | [OBS] `:180` |
| `approveEntry` | parcial: não soma; confere o hash do conteúdo | [OBS] `:266` |
| importadores, sync, baixa por extrato, revisão | sim, via `postEntry` | [OBS] `DataExchangeImportService.ts:304`, `:355`; `A/sync/AccountingSyncService.ts:153`; `BankSettlementService.ts:490`, `:516`; `AccountingReviewService.ts:343` |

- **Garantia atual:** espalhada no domínio (4 funções de soma em 2 serviços). Banco: nenhuma.
- **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `A/services/__tests__/PostingService.test.ts:206`; `EntryApprovalService.test.ts:132`, `:252`. Espelho do estorno: não localizado.
- **Tela (complemento 2026-11-10):** repete. `isBalanced = totalDebit > 0 && totalDebit === totalCredit` [OBS]
  `M/features/accounting/components/JournalEntryModal.tsx:187`; barra o envio `:236-244`; recusa linha com valor ≤ 0 `:247`; não deixa
  ficar com menos de 2 partidas `:220`; o corpo leva só as partidas, sem total `:269-271`. É a 5ª cópia da soma (F-01.2). Divergência
  entre tela e servidor: não observada.

## INV-02 Lançamento postado é imutável

- **Enunciado:** nunca se altera nem se apaga partida de lançamento postado; a correção é um estorno.
- **Origem:** [OBS ✔] schema:830 "Posted entries are immutable"; [OBS] schema:831.
- **Dados:** `JournalEntry`, `Posting`, `PostingDimension`.

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| `posting.deleteMany` (reedição de rascunho) | sim: só `Draft` | [OBS] `A/repositories/PostingRepository.ts:43`; guarda `EntryApprovalService.ts:130` + CAS `:138` |
| `JournalEntryRepository.casUpdate` | parcial: `where` por id + escopo + versão, sem status | [OBS] `A/repositories/JournalEntryRepository.ts:135-138` |
| `setStatus('Reversed')`, `setReversedBy`, `setSourceId` | parcial: sem status no `where` (ver F-16.1 da SM) | [OBS] `:117-119`, `:178-180`, `:193-195` |
| `ReconciliationRepository.updateEntryStatus` (Posted ↔ Reconciled) | sim para o conteúdo; muda só `status`, com CAS | [OBS] `A/repositories/ReconciliationRepository.ts:416-418` |
| reset de escopo (`deleteMany` de lançamentos, partidas, períodos e contas) | não: apaga por desenho, atrás de `countBlocking` | [OBS] `A/repositories/AccountingScopeResetRepository.ts:86`; `A/models/accountingResetClassification.ts:47-50`; `A/services/AccountingScopeResetService.ts:46-49` |
| `posting.update*`, `posting.delete`, `journalEntry.delete*` | não existem | [OBS] grep da coleta |

- **Garantia atual:** espalhada; a imutabilidade é a ausência de método de alteração. Banco: nenhuma.
- **Caminho de violação:** o reset de escopo, quando `countBlocking` devolve zero; a condição de bloqueio não foi lida.
- **Teste:** [OBS] `EntryApprovalService.test.ts:325`; `PostingService.test.ts:479`. Teste nomeado de imutabilidade: não localizado.
- **Correção da ficha (complemento 2026-11-10):** a linha "reset de escopo" da tabela acima está errada. `JournalEntry`, `Posting` e
  `PostingDimension` estão na lista `ACCOUNTING_RESET_BLOCKING` [OBS ✔] `A/models/accountingResetClassification.ts:46-50`: uma linha
  qualquer delas faz o reset responder 409. O `deleteMany` de `AccountingScopeResetRepository.ts:86` percorre só
  `ACCOUNTING_RESET_SETUP` [OBS ✔] `:84-88`, que não contém lançamento nem partida (`accountingResetClassification.ts:16-44`). A
  contagem bloqueante roda **dentro** da transação do reset [OBS ✔] `A/services/AccountingScopeResetService.ts:46-50`. O reset apaga
  períodos e contas só quando não há nenhum lançamento: não é caminho de violação. **F-02.2 retirado.**
- **Tela (complemento 2026-11-10):** não há botão de editar nem de excluir lançamento postado (não localizado). "Estornar" some para
  `Draft`, `PendingApproval`, `Reversed` e para lançamento já estornado [OBS] `M/features/accounting/components/JournalEntriesPanel.tsx:163-164`.

## INV-03 Numeração sequencial sem lacuna

- **Enunciado:** sempre que um lançamento é postado, recebe o próximo número do exercício, dentro da mesma transação; rascunho não tem número.
- **Origem:** [OBS] schema:864, schema:878-880; [OBS ✔] schema:871.
- **Pontos de escrita:** `nextEntryNumber` [OBS] `A/repositories/PostingRepository.ts:172-185`, chamado só dentro de tx em `PostingService.ts:399`, `:653` e `EntryApprovalService.ts:290`; rascunho com `entryNumber: null` `:99-100`. Todos garantem.
- **Garantia atual:** banco (`@@unique([userId, unitId, fiscalYear, entryNumber])`) + um ponto no domínio.
- **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `PostingService.test.ts:931`, `:1002`; `A/repositories/__tests__/EntryNumberingMigration.replay.integration.test.ts:140`.

## INV-04 Um lançamento por origem; estorno único

- **Enunciado:** nunca existem dois lançamentos para a mesma (escopo, `sourceType`, `sourceId`), e um lançamento é estornado no máximo uma vez.
- **Origem:** [OBS ✔] schema:869-870; [OBS ✔] schema:848 (`reversedById @unique`).
- **Pontos de escrita:** `postEntry` (pré-leitura `PostingService.ts:357-358`, corrida por P2002 `:506-519`); estorno (`:599`, `:609`, `:678-679`, `:717`, P2002 `:749-760`); estorno de encerramento renomeia a chave do original (`:724-732`, `A/models/closing.ts:24`). Todos [OBS]; todos garantem.
- **Garantia atual:** banco + domínio.
- **Caminho de violação:** não encontrado para a duplicidade. O par status/estorno fora da tx é o F-16.1 da SM.
- **Teste:** [OBS] `PostingService.test.ts:235`, `:247`, `:421`, `:462`, `:513`, `:531`.
- **Pontes (complemento 2026-11-10):** as pontes de venda não fazem leitura prévia própria: toda a idempotência delas é esta
  constraint, com a chave `(sourceType, saleId)`. Detalhe e ordem dos eventos na ficha INV-42.

## INV-05 Só período OPEN recebe lançamento

- **Enunciado:** nunca se posta nem se estorna em período que não esteja `OPEN`.
- **Origem:** [OBS] schema:588; `PostingService.ts:125-126`. A transição está em SM-16 e SM-17.

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| `postEntry`, `reverseEntry` | sim, relido na tx | [OBS] `PostingService.ts:141-154` (`assertPeriodOpenTx`), chamadas `:378`, `:650` |
| `approveEntry` | sim, relido na tx | [OBS] `EntryApprovalService.ts:496-508`, `:244` |
| rascunho (criar, editar, enviar, rejeitar) | não confere; rascunho não está no razão | [OBS] `EntryApprovalService.ts:80-116`, `:120-162`, `:165-204`, `:329-363` |
| conciliar / desconciliar (Posted ↔ Reconciled) | não | [OBS] `ReconciliationRepository.ts:409-421`; `A/services/ReconciliationService.ts:524`, `:541` |
| ponte CRM → AR, baixa por extrato | sim | [OBS] `A/sync/bridges/CrmReceivableBridge.ts:195-199`; `BankSettlementService.ts:657` |

- **Garantia atual:** um ponto no domínio por serviço (duas cópias de `assertPeriodOpenTx`). Banco: nenhuma.
- **Caminho de violação:** conciliar em período fechado muda o `status` do lançamento (F-05.1).
- **Teste:** [OBS] `PostingService.test.ts:576-629`; `EntryApprovalService.test.ts:278`.
- **Tela (complemento 2026-11-10):** não confere. Nenhuma tela barra o período fechado; elas tratam o erro
  `ACCOUNTING_PERIOD_NOT_OPEN` do servidor [OBS] `M/features/accounting/components/JournalEntriesPanel.tsx:333`,
  `CreatePayableModal.tsx:199`, `AccountsPayablePanel.tsx:372-373`. O `PeriodsPanel` diz por que: "the backend is the authority on the
  period gate" `PeriodsPanel.tsx:144-146`.
- **Pontes (complemento 2026-11-10):** as pontes de venda não conferem o período antes; o `postEntry` recusa e a ponte **pula e
  registra aviso** (`syncSkipErrorCode`), deixando para o reconcile [OBS] `A/sync/bridges/SaleSettlementBridge.ts:132-139`,
  `SalePackageSoldBridge.ts:119-127`, `SaleReversalBridge.ts:165-172`. Só a ponte CRM confere antes de gravar (linha da tabela acima).

## INV-06 Só conta analítica viva recebe partida; conta com movimento não é apagada

- **Enunciado:** nunca há partida em conta sintética ou apagada, e nunca se apaga conta que tem partida.
- **Origem:** [OBS] schema:681-682 "Only leaf accounts (`acceptsEntries`) receive ledger lines"; [OBS ✔] `PostingService.ts:1049` "cannot delete an account that has postings".

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| `postEntry` (resolve a conta) | parcial: antes da tx | [OBS] `PostingService.ts:240-251` (`:245`), comentário `:369`; lookup com `deletedAt: null` `A/repositories/AccountRepository.ts:17-25` |
| `EntryApprovalService` (resolve a conta) | parcial: antes da tx | [OBS] `EntryApprovalService.ts:440-449` |
| `deleteAccount` | parcial: conta as partidas antes da tx | [OBS ✔] `PostingService.ts:1050-1051` (leitura), `:1059` (abre a tx) |
| `AccountRepository.softDelete` | não (sem guarda no método) | [OBS] `AccountRepository.ts:77-83` |
| mudança de `code` em lote | sim (CLI, com conferência de saldo) | [OBS] `S/jobs/migratePlano4NiveisCli.ts:88-133` |

- **Garantia atual:** um ponto no domínio, fora da transação. Banco: `@@unique([userId, unitId, code])` [OBS ✔] schema:753.
- **Caminho de violação:** lançamento e exclusão da mesma conta ao mesmo tempo (F-06.1).
- **Teste:** [OBS] `PostingService.test.ts:289`, `:694`.
- **Tela (complemento 2026-11-10):** repete a parte "só analítica": as listas de conta filtram `acceptsEntries` [OBS]
  `M/features/accounting/components/CreateReceivableModal.tsx:56`, `AccountsPayablePanel.tsx:312`, `ReconciliationPanel.tsx:924`,
  `EntryApprovalsPanel.tsx:274-285`. Exclusão de conta na tela: não localizada. O reset de escopo apaga `Account` só sem nenhuma
  partida (ver INV-02), o que é coerente com esta regra.

## INV-07 Um período por mês; HARD_CLOSED não reabre

- **Enunciado:** nunca há dois períodos para o mesmo (escopo, ano, mês), e período `HARD_CLOSED` nunca reabre.
- **Origem:** [OBS ✔] schema:613, schema:589. As transições estão em SM-17 (F-17.1 da SM).
- **Pontos de escrita:** só `PeriodService` via `setStatus` com CAS [OBS] `A/repositories/AccountingPeriodRepository.ts:69-82`; semente por `upsert` `:40-44`. Todos garantem.
- **Garantia atual:** banco (unicidade) + um ponto no domínio (terminal).
- **Caminho de violação:** não encontrado. **Teste:** [OBS] `A/services/__tests__/PeriodService.test.ts:109`, `:195`, `:345`.
- **Tela (complemento 2026-11-10):** repete o terminal. O bloco de botões não existe para `HARD_CLOSED` [OBS]
  `M/features/accounting/components/PeriodsPanel.tsx:193`, `:219-221`; "Reabrir" só aparece em `SOFT_CLOSED` `:207-210`.

## INV-08 Trilha de auditoria só cresce e é encadeada

- **Enunciado:** nunca se altera nem se apaga evento de auditoria; cada evento carrega o hash do anterior.
- **Origem:** [OBS ✔] schema:636 "append-only, hash-chained".
- **Pontos de escrita:** `AuditService.append`, com tx obrigatória [OBS] `A/services/AuditService.ts:91-153`; `auditEvent.create` `A/repositories/AuditRepository.ts:8-10`; cabeça por CAS `:40-56`. `auditEvent.update*`/`delete*`: nenhum [OBS] grep.
- **Garantia atual:** um ponto no domínio + banco (`@@unique` de `seq` e de `hash`, schema:657-658).
- **Caminho de violação:** não encontrado no código de aplicação. **Teste:** [OBS] `A/services/__tests__/AuditService.test.ts:144-267`. Teste de "sem update/delete": não localizado.

## INV-09 Um valor por eixo por partida

- **Enunciado:** nunca uma partida carrega dois valores do mesmo eixo de dimensão.
- **Origem:** [OBS ✔] schema:1508. **Garantia atual:** banco + pré-checagem no domínio [OBS] `PostingService.ts:432-440`.
- **Caminho de violação:** não encontrado. **Teste:** [OBS] `PostingService.test.ts:1170`; `A/repositories/__tests__/PostingDimension.integration.test.ts:93`.

## INV-10 Uma contraparte viva por nome normalizado

- **Enunciado:** nunca há duas contrapartes vivas com o mesmo (escopo, tipo, nome normalizado); arquivar libera a chave.
- **Origem:** [OBS ✔] schema:1554.
- **Pontos de escrita:** criação [OBS] `A/services/CounterpartyService.ts:74-120` (P2002 → 400); criação implícita `A/services/counterpartyResolution.ts:118` (tx não verificada); arquivamento com rename `CounterpartyService.ts:146`, `:151`.
- **Garantia atual:** banco. **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `A/repositories/__tests__/CounterpartyRepository.integration.test.ts:210`, `:362`, `:378`.
- **Trecho antes não lido (complemento 2026-11-10):** a criação implícita roda na transação de quem chama (`tx` é parâmetro
  obrigatório) e deriva `nameNormalized` pela mesma função do cadastro [OBS ✔] `A/services/counterpartyResolution.ts:85-91`, `:128`;
  o P2002 da corrida é tratado relendo o vencedor `:140-146`. Garante. O comentário `:81` cita a chave antiga por `name` (mesmo
  desalinho do F-10.1).
- **Tela (complemento 2026-11-10):** não confere. O cadastro só exige nome preenchido [OBS]
  `M/features/accounting/components/CreateCounterpartyModal.tsx:42`, `:65-68`; nome repetido volta como erro do servidor. "Arquivar" só
  aparece para contraparte viva `CounterpartiesPanel.tsx:175`, `:199`.

---

# Parte B: subrazões financeiros e apurações

## INV-11 Pago = soma das baixas vigentes, nunca acima do valor

- **Enunciado:** sempre `paidCents` = Σ baixas `ACTIVE` e 0 ≤ `paidCents` ≤ `amountCents`; idem `receivedCents` no AR.
- **Origem:** [OBS ✔] schema:1286; [OBS] `A/models/Receivable.model.ts:29-32`. As transições de status estão em SM-01 a SM-04.

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| `claimForPayment` / `claimForReceipt` | sim (CAS de soma num só comando) | [OBS] `A/repositories/PayableRepository.ts:205-216` (`:213`); `ReceivableRepository.ts:131-140` (`:137`) |
| `releaseSettlement` | sim (`paidCents >= x`) | [OBS] `PayableRepository.ts:253-262`; `ReceivableRepository.ts:172-180` |
| `revertClaim` | não: `where` só por id | [OBS] `PayableRepository.ts:265-272`; `ReceivableRepository.ts:184-191`; chamadas `PayableService.ts:1849`, `ReceivableService.ts:825` |
| criação com retenção | parcial: `paidCents` nasce com o retido, sem guarda | [OBS] `PayableService.ts:337`, `:356` |

- **Garantia atual:** um ponto no repositório (CAS), com uma escrita sem guarda. Banco: nenhum CHECK.
- **Caminho de violação:** não encontrado; o `revertClaim` é o mesmo sítio do F-01.2 da SM.
- **Teste:** [OBS] `S/controllers/__tests__/payableController.settlements.integration.test.ts:147`; `A/repositories/__tests__/PartialSettlement.integration.test.ts:223`. O teste de corrida que `PayableService.ts:9` e `ReceivableService.ts:9` citam pelo título: não localizado.
- **Linha `revertClaim` reaberta (complemento 2026-11-10; F-11.2 conferido, com a ficha corrigida):** `revertClaim` não é método do
  repositório. É método privado dos dois **serviços** [OBS ✔] `A/services/PayableService.ts:1833-1861`, `ReceivableService.ts:813-837`.
  As linhas citadas na tabela (`PayableRepository.ts:265-272`, `ReceivableRepository.ts:184-191`) são o `updatePayable` e o
  `updateReceivable` genéricos, com `where` por id e escopo [OBS ✔]. O que o `revertClaim` grava: `paidCents: { decrement }` sem a
  condição `paidCents >= x` que o `releaseSettlement` leva [OBS ✔] `PayableService.ts:1849`, `ReceivableService.ts:825`; depois relê a
  linha na mesma transação e grava o status recalculado `:1850-1853`, `:826-829`. Ele só roda depois de um `claimForPayment` que
  **esta mesma chamada** venceu (`claimed === 0` lança antes do `try`) e antes do lançamento no razão [OBS ✔]
  `PayableService.ts:758-768`, `:827-832`; `ReceivableService.ts:268-277`, `:327-332`. Por isso o decremento devolve centavos que a
  chamada somou: **caminho para `paidCents` negativo não encontrado**. "Garante?" passa de "não" para "parcial: sem guarda no `where`,
  protegido pela ordem das chamadas". O erro do `revertClaim` é engolido (só log) `:1855-1860`: se a transação dele falhar, o título
  fica `PAYING` com centavos sem baixa `ACTIVE` até o reconcile.
- **Tela (complemento 2026-11-10):** repete a conta do saldo. O modal de baixa não tem campo de valor: calcula
  `remaining = amountCents − Σ baixas ACTIVE` e manda como `amountCents` [OBS] `M/features/accounting/components/AccountsPayablePanel.tsx:348-354`,
  `AccountsReceivablePanel.tsx:441-447`; o servidor decide pelo CAS de soma. A duplicação do saldo é a SOT-01 (não fichada de novo).
  O texto da tela diz "Pagamento parcial não é suportado" `AccountsPayablePanel.tsx:603`, `AccountsReceivablePanel.tsx:722`, e o
  servidor aceita baixa parcial (`PayableRepository.ts:200-216` [OBS ✔]): a tela é mais estreita que a regra, não a contradiz.

## INV-12 Valor do título só muda sem baixa

- **Enunciado:** nunca se altera `amountCents` de um título que já tem baixa.
- **Origem:** [OBS] `A/services/WithholdingService.ts:455-457` "Título posterior com baixa não muda".
- **Pontos de escrita:** `adjustTaxTitleAmount`, com `status: 'OPEN', paidCents: 0, amountCents: expected` no `where` [OBS] `PayableRepository.ts:370-376`: sim. `desfazerAcumulo`, por `updatePayable` sem condição de saldo [OBS] `WithholdingService.ts:484`: parcial (só `status === 'DEFERRED'`, `:481`).
- **Garantia atual:** espalhada. **Caminho de violação:** [INF] título `DEFERRED` com baixa não deveria existir; nada no `where` o impede.
- **Teste:** [OBS] `S/controllers/__tests__/retencoesFontePr2.integration.test.ts:411`.
- **Linhas reabertas (complemento 2026-11-10; F-12.1 conferido, com a ficha ampliada):** o `desfazerAcumulo` regrava o título
  `DEFERRED` com `{ status: 'OPEN', amountCents: total, documentNumber }` pelo `updatePayable` genérico, sem condição no `where`
  [OBS ✔] `A/services/WithholdingService.ts:481-485`. A lista em que ele acha o `deferido` é lida **na mesma transação** `:350`, `:361`.
  `DEFERRED` não está em `PAYABLE_SETTLEABLE_STATUSES` (`OPEN`, `PARTIALLY_PAID`) [OBS ✔] `A/models/Payable.model.ts:49`, então um
  título já `DEFERRED` não recebe baixa. O caminho real para "DEFERRED com baixa" está um passo antes e a ficha não o citava: o
  `upsertTitulo` lê os títulos `OPEN` com `paidCents: 0` `:376` (`PayableRepository.ts:347-360` [OBS ✔]) e depois grava
  `{ status: 'DEFERRED' }` em cada absorvido **sem** repetir a condição no `where` [OBS ✔] `WithholdingService.ts:399`, `:407`. Uma
  baixa que reivindique o título entre a leitura e a escrita ([INF], corrida) é sobrescrita: o título vira `DEFERRED` com
  `paidCents > 0`, e o `desfazerAcumulo` seguinte troca o `amountCents` dele. "Garante?" do `desfazerAcumulo` segue "parcial"; a
  escrita `OPEN → DEFERRED` entra como "não".

## INV-13 Um título vivo por documento

- **Enunciado:** nunca há dois títulos vivos para o mesmo (fornecedor ou cliente, documento); cancelar renomeia o documento e libera a chave.
- **Origem:** [OBS ✔] schema:1319-1323, schema:1392-1396.
- **Pontos de escrita (rename à mão em cada um):** [OBS] `PayableService.ts:989`, `:1875`; `WithholdingService.ts:566`; `ReceivableService.ts:401`, `:845` (este fora de `runTransaction`). Caminho que grava `deletedAt` sem renomear: não encontrado.
- **Garantia atual:** banco (`@@unique`) + rename espalhado em 5 sítios.
- **Caminho de violação:** não encontrado. **Teste:** não localizado para o rename de AP/AR.
- **Ponte CRM (complemento 2026-11-10):** o título de oportunidade ganha nasce com `documentNumber = "CRM-<id>"` e a própria ponte
  prevê dois vivos com o mesmo documento: depois de criar, relê e, se achar mais de um, cancela os gêmeos `OPEN` (sobrevive o de menor
  id) e só registra aviso para gêmeo `RECEIVING` ou `RECEIVED` [OBS] `A/sync/bridges/CrmReceivableBridge.ts:137-146`, `:160-186`. Por
  que a `@@unique` desta ficha não barra o gêmeo: não lido (Q-14).
- **Tela (complemento 2026-11-10):** não confere. O número do documento é opcional e não há busca de repetido [OBS]
  `M/features/accounting/components/CreatePayableModal.tsx:188-189`, `:305-308`.

## INV-14 Saldo de pacote nunca negativo; movimentos só crescem

- **Enunciado:** nunca `CustomerPackageBalance.balanceCents` < 0, e nunca se altera ou apaga `PackageBalanceMovement`.
- **Origem:** [OBS ✔] schema:1178, schema:1189, schema:1226.
- **Pontos de escrita:** débito por `tryDecrement` com `balanceCents >= x` no `where` [OBS] `S/features/packages/repositories/PackageBalanceRepository.ts:101-111`: sim. Crédito por `upsert` `:63-67`: sem guarda (incremento). `update`/`delete` de movimento: nenhum [OBS] grep.
- **Garantia atual:** um ponto no repositório + banco para a idempotência do movimento. CHECK de saldo: nenhum.
- **Caminho de violação:** não encontrado. **Teste:** [OBS] `S/features/packages/services/__tests__/PackageBalanceService.test.ts:170`.
- **Ponto de escrita que faltava (complemento 2026-11-10):** o crédito nasce na ponte da venda de pacote, **depois** do lançamento de
  origem (D 1.1.2 / C 2.1.1) e em gravação separada. Se a venda não tem `customerId`, ou tem mais de um pacote, o crédito é pulado com
  aviso e o passivo fica lançado sem saldo de cliente [OBS ✔] `A/sync/bridges/SalePackageSoldBridge.ts:89-114`. O servidor aceita
  finalizar venda com "cliente simples" (só nome) [OBS ✔] `DT/rules/plugins/SalesPlugin.ts:163-171`; quem exige cliente cadastrado na
  venda de pacote é a tela [OBS] `M/features/dashboard/category-views/finance/utils/packageSale.ts:60`,
  `…/hooks/sales/useSalesCreateForm.ts:139`, `:234` (F-14.2). "Um pacote por venda" o servidor garante [OBS ✔]
  `DT/rules/plugins/sales/saleItems.ts:162-169`, e a tela repete `packageSale.ts:61`. A diferença entre Σ saldos e o passivo só gera
  aviso no reconcile [OBS] `S/jobs/accountingSyncReconcile.job.ts:1453-1456`.
- **Tela (complemento 2026-11-10):** repete o débito. Saldo menor que o total da venda desabilita "Confirmar pagamento" [OBS]
  `M/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx:80-82`, `:118`; saldo vencido aparece desabilitado
  `:71`, `:176`. O comentário `:18` diz que o bloqueio de verdade é do servidor.

## INV-15 Estoque contábil: quantidade nunca negativa; razão de estoque só cresce

- **Enunciado:** nunca `InventoryItem.qtyOnHand` < 0; há uma linha por produto × unidade; `StockMovement` nunca é alterado e é único por origem.
- **Origem:** [OBS ✔] schema:1586, schema:1611; [OBS] `A/repositories/InventoryRepository.ts:167` (`qtyOnHand >= qty`).
- **Pontos de escrita:** `decrementForCogs` [OBS] `InventoryRepository.ts:152-175` + `A/services/InventoryService.ts:251`, `:260`: sim. `incrementForInbound` `:177-192`: sem guarda de sinal no repositório (chamador não lido). `updateItem` no reconcile, recomposto dos movimentos `InventoryService.ts:506-509`: tx não verificada.
- **Garantia atual:** um ponto no repositório + banco (unicidades). CHECK: nenhum.
- **Caminho de violação:** não encontrado. **Teste:** não localizado para o estoque contábil.
- **Trechos antes não lidos (complemento 2026-11-10):** `receiveStock` confere quantidade e valor antes (`assertQty`: inteiro seguro
  maior que zero) e, numa transação, relê o movimento pela origem (replay não altera nada) e só então incrementa [OBS ✔]
  `A/services/InventoryService.ts:144-145`, `:152-172`, `:574`: garante. `reconcileInventory` **não** usa transação: lê os itens e os
  movimentos e regrava `qtyOnHand` e `totalValueCents` com a soma, por `updateItem` sem condição [OBS ✔] `:498-509`. Um movimento
  gravado entre a leitura `:502` e a escrita `:506` some do retrato até o próximo passe ([INF], corrida; F-15.2). O passe roda pelo
  job de reconcile, a cada 5 minutos por padrão [OBS] `S/jobs/accountingSyncReconcile.job.ts:2350`, `S/jobs/AccountingSyncScheduler.ts:22`.
- **Tela (complemento 2026-11-10):** sem tela de escrita própria; a entrada vem do título de compra (`CreatePayableModal`, braço
  estoque, que exige quantidade inteira maior que zero `M/features/accounting/components/CreatePayableModal.tsx:94-97`).

## INV-16 Imobilizado: depreciação acumulada nunca passa da base; o mês não se repete

- **Enunciado:** nunca a depreciação acumulada passa de `costCents − residualValueCents`; sempre que o mês já foi depreciado, não se deprecia de novo; classe com ativo vivo não é apagada.
- **Origem:** [OBS] `A/services/DepreciationService.ts:223`, `:245`; [OBS ✔] schema:2608, schema:2697.
- **Pontos de escrita:** `addAccumulated` por CAS de versão e de acumulado [OBS] `A/repositories/FixedAssetRepository.ts:184-200`: sim. Mês: chave `<id>:<ano-mês>` no razão `DepreciationService.ts:222`, `:229`: sim (apoia-se na INV-04). `reconcileAccumulated` `:209-211`: sem guarda no `where`. `FixedAssetService.update` grava `costCents`, `residualValueCents` e `annualRateBp` [OBS ✔] `A/services/FixedAssetService.ts:159`, `:168-178`: confere `residual < custo`, não confere contra o acumulado (linhas antes de `:156` não lidas). Classe: `FixedAssetClassService.ts:131-136`: sim.
- **Garantia atual:** espalhada (repositório + serviço). Banco: nenhuma.
- **Caminho de violação:** [INF] reduzir `costCents` de um ativo já depreciado abaixo do acumulado, se nenhuma guarda anterior a `:156` barrar (F-16.1).
- **Teste:** [OBS] `A/services/__tests__/DepreciationService.test.ts:154`; `S/controllers/__tests__/fixedAssetController.integration.test.ts:102`. "Mês não se repete": não localizado.
- **Trecho antes não lido (complemento 2026-11-10):** a guarda existe. `updateAsset` só aceita `PENDING_ACTIVATION` [OBS ✔]
  `A/services/FixedAssetService.ts:135-141`, e nesse status não há acumulado. **F-16.1 retirado** e Q-07 respondida pelo código
  (alternativa a). Restam dois pontos: (1) a conferência de status é lida antes e o `update` do repositório grava por id, sem versão
  nem status no `where` [OBS ✔] `A/repositories/FixedAssetRepository.ts:110-118`, enquanto o `activate` usa CAS de versão `:138-139`:
  editar e ativar ao mesmo tempo pode gravar custo novo num ativo já `ACTIVE` ([INF], corrida; F-16.4). (2) **a ativação aceita
  acumulado de abertura maior que a base**: o DTO só exige `openingAccumulatedCents` entre 0 e o teto [OBS ✔]
  `A/dtos/FixedAssetDto.ts:162`, o serviço não compara com `costCents − residualValueCents` `FixedAssetService.ts:225-233`, e o
  repositório grava `accumulatedDepreciationCents := openingAccumulatedCents` `FixedAssetRepository.ts:138-146`. Daí em diante a cota é
  `min(delta, base − acumulado) ≤ 0` e o mês é pulado para sempre; o ativo fica `ACTIVE` com acumulado acima da base e nunca vira
  `FULLY_DEPRECIATED` (a troca exige igualdade) [OBS ✔] `A/services/DepreciationService.ts:245-246`, `:268` (F-16.3).
  `deleteAsset` barra `DISPOSED`, `FULLY_DEPRECIATED` e acumulado maior que zero `FixedAssetService.ts:187-196` [OBS ✔].
- **Tela (complemento 2026-11-10):** repete edição e exclusão: `canEditAsset` = `PENDING_ACTIVATION`; `canDeleteAsset` = pendente, ou
  `ACTIVE` com acumulado zero [OBS ✔] `M/features/accounting/components/FixedAssetsSection.tsx:39-43` (o comentário diz "O BE é a
  autoridade"); residual maior ou igual ao custo barrado `FixedAssetFormModal.tsx:84-87` [OBS]. **Não confere** o acumulado de abertura
  na ativação: manda `openingAccumulatedCents` sem comparar com custo e residual `FixedAssetCommandModals.tsx:59-65` [OBS].

## INV-17 Extrato e conciliação

- **Enunciado:** nunca o mesmo arquivo de extrato entra duas vezes; nunca se apaga vínculo de conciliação; uma partida tem no máximo um vínculo ativo.
- **Origem:** [OBS ✔] schema:1069, schema:1102, schema:1119; [OBS] `ReconciliationService.ts:431-434`. O status da linha está em SM-08.
- **Pontos de escrita:** import com pré-leitura por sha256 e P2002 [OBS] `ReconciliationService.ts:121-122`, `:143`: sim. `createMatch` com gate na tx `:431-456`: sim. `softUnmatch` e `reactivateMatch` por CAS [OBS] `ReconciliationRepository.ts:316-336`: sim. `reconciliationMatch.delete`: nenhum. Guarda de "linha com dois vínculos ativos" (`ReconciliationService.ts:470-500`): não lido.
- **Garantia atual:** banco (arquivo, par linha × partida) + domínio (vínculo ativo).
- **Caminho de violação:** não encontrado. **Teste:** reimport e desfazer/reativar: não localizado.
- **Trecho antes não lido (complemento 2026-11-10):** `:470-500` cria o vínculo e vira a linha `UNMATCHED → MATCHED` por CAS [OBS ✔]
  `A/services/ReconciliationService.ts:469-487`; não há ali guarda de "linha já vinculada". A guarda está antes: o vínculo manual
  exige a linha `UNMATCHED`, relida na transação `:583`, e Σ das partidas igual ao valor da linha `:599-608` (linhas vistas por busca);
  o automático só busca linhas `UNMATCHED`, na transação `:313` [OBS ✔]. Garante.
- **Tela (complemento 2026-11-10):** não confere valor nem tolerância; manda um `postingId` por clique [OBS]
  `M/features/accounting/components/ReconciliationMatchModal.tsx:67-75`. Reimportar o mesmo arquivo aparece como "já importado"
  `ReconciliationPanel.tsx:402-407`.

## INV-18 Uma cobrança viva por título

- **Enunciado:** nunca há duas cobranças vivas (`CREATING` ou `PENDING`) para o mesmo título.
- **Origem:** [OBS ✔] schema:3261. O ciclo está em SM-05.
- **Pontos de escrita:** criação com gate na tx [OBS] `A/services/CollectionChargeService.ts:140-176`; P2002 do índice tratado `:185-189`. Retorno a `CREATING`/`PENDING` por outro caminho: não encontrado.
- **Garantia atual:** banco **e** domínio: índice único parcial [OBS] `server/prisma/migrations/20261011130000_collection_charge_one_live_per_receivable/migration.sql:11`. O comentário do schema diz o contrário (F-18.1).
- **Caminho de violação:** não encontrado. **Teste:** [OBS] `S/controllers/__tests__/collectionCharge.integration.test.ts:196`.
- **Tela (complemento 2026-11-10):** não confere. Trata os códigos do servidor `CHARGE_LIVE_EXISTS` e `receivable_has_live_charge`
  [OBS] `M/features/accounting/components/ChargeReceivableModal.tsx:113-119`, `AccountsReceivablePanel.tsx:466-472`. O valor da
  cobrança é relido pelo servidor (`ChargeReceivableModal.tsx:195`).

## INV-19 Uma conta de provedor ativa

- **Enunciado:** nunca há duas `PaymentAccount` `ACTIVE` para o mesmo (escopo, provedor).
- **Origem:** [OBS ✔] schema:3227. O ciclo está em SM-06 (F-06.1 da SM).
- **Pontos de escrita:** `update` e `setCredential`, com `assertNoOtherActive` na tx [OBS] `A/services/PaymentAccountService.ts:113-134`, `:147-168`, `:217-225`: sim. Repositório sem condição de status `A/repositories/PaymentAccountRepository.ts:65-74`.
- **Garantia atual:** um ponto no domínio. Banco: nenhuma.
- **Caminho de violação:** não encontrado. **Teste do gate:** não localizado.
- **Tela (complemento 2026-11-10):** não confere. Mostra "Ativar" sem olhar as outras contas e traduz o erro
  `payment_account_already_active` [OBS] `M/features/accounting/components/PaymentProviderPanel.tsx:177-188`, `:349-362`. O JSDoc da
  tela enuncia a regra ("há no máximo uma conta ativa") `:86-90`.

## INV-20 Uma apuração confirmada por período

- **Enunciado:** nunca há duas apurações `CONFIRMED` para o mesmo (PJ, ano, tributo, período); confirmar outra substitui a anterior por CAS.
- **Origem:** [OBS ✔] schema:3298. Os status estão em SM-31 a SM-33.
- **Pontos de escrita (um gate por serviço):** [OBS] `A/services/TaxAssessmentService.ts:494-532`; `PisCofinsAssessmentService.ts:240-280`; `IbsCbsAssessmentService.ts:204-237`; `SimplesApuracaoService.ts:414-421`. Escritas por `prisma` sem tx em `TaxAssessmentRepository.ts:46` e `SimplesApuracaoRepository.ts:54`: não lidas.
- **Garantia atual:** espalhada (4 serviços, 4 códigos de erro). Banco: nenhuma (só `@@index`, schema:3342, schema:3627).
- **Caminho de violação:** não encontrado. **Teste do gate:** não localizado nos 4.
- **Trechos antes não lidos (complemento 2026-11-10):** as duas escritas por `prisma` sem transação são `setProvisaoEntryId`, que
  gravam só `provisaoEntryId` com a condição `provisaoEntryId: null` e não tocam em status [OBS ✔]
  `A/repositories/TaxAssessmentRepository.ts:45-51`, `SimplesApuracaoRepository.ts:53-56`. Não afetam esta regra. `markSuperseded` e
  `supersede` levam `status: 'CONFIRMED'` no `where` `TaxAssessmentRepository.ts:36-43`, `SimplesApuracaoRepository.ts:39-42` [OBS ✔].
- **Tela (complemento 2026-11-10):** depende da regra. A grade escolhe a versão vigente pelo primeiro `CONFIRMED` que acha [OBS]
  `M/features/accounting/lib/taxAssessmentGrid.ts:53`: com dois confirmados, mostraria um e esconderia o outro. O botão de confirmar
  apuração não está nos arquivos lidos (`TaxAssessmentPanel.tsx:24-25` diz que fica fora dele).

## INV-21 Um JCP vivo por período

- **Enunciado:** nunca há dois cálculos de JCP vivos no mesmo (PJ, ano, período); cancelar troca `vivoKey` e libera a chave.
- **Origem:** [OBS ✔] schema:2181, schema:2192. O ciclo está em SM-25.
- **Pontos de escrita:** criação e cancelamento [OBS] `A/repositories/InterestOnEquityRepository.ts:74-80`, `:121-127`. Todos garantem.
- **Garantia atual:** banco. **Caminho de violação:** não encontrado. **Teste:** [OBS] `S/__tests__/jcpConfirm.integration.test.ts:254`.

## INV-22 Dinheiro em centavos inteiros, com teto

- **Enunciado:** sempre que um valor em dinheiro entra no razão, é inteiro em centavos e não passa do teto de política.
- **Origem:** [OBS] `A/models/money.ts:17-20` (`MAX_CENTS = 2_147_483_647`); schema:1278 "MAX_CENTS guarded at the DTO".
- **Pontos de garantia:** [OBS] `A/services/dataExchangeValidators.ts:153-154`, `:219-220`; `A/sync/mappers/SaleCogsMapper.ts:48`; `A/sync/bridges/CrmReceivableBridge.ts:248`. Nenhum DTO importa `MAX_CENTS` [OBS] grep da coleta; os DTOs citam o teto em comentário (`A/dtos/PayableDto.ts:438`, `ReceivableDto.ts:68`).
- **Garantia atual:** espalhada. **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `A/sync/mappers/__tests__/SaleCogsMapper.test.ts:66-91`; `SaleFinalizedMapper.test.ts:83`.
- **Pontes e tela (complemento 2026-11-10):** as pontes de venda recebem `totalAmount` em reais (número de ponto flutuante do JSON),
  exigem finito e maior que zero, e deixam a conversão e o teto para o mapper [OBS ✔]
  `A/sync/bridges/SaleSalesAccountingBridge.ts:79-85`, `SalePackageSoldBridge.ts:104`, `SaleReversalBridge.ts:135-141`. A ponte do
  recebimento fiscal não confere finito (`NaN` segue para o serviço) [OBS] `ReceitaFiscalRecebimentoBridge.ts:109`. Na tela o teto é
  uma cópia literal [OBS] `M/features/accounting/lib/ecfY600.ts:107`, `:113`, e a conversão é `Math.round(valor × 100)` com lixo
  virando 0 `M/features/accounting/lib/parseBrl.ts:39`. As duas duplicações já estão em SOT-11 e SOT-20; não fichadas de novo.

## INV-23 Linha de retenção só muda de status

- **Enunciado:** nunca se altera uma `TaxWithholding` depois de criada, salvo o `status`.
- **Origem:** [OBS] schema:2068 "Imutável salvo `status`". O ciclo está em SM-14.
- **Pontos de escrita:** `markReversed` (status) [OBS] `A/repositories/TaxWithholdingRepository.ts:41`: sim. `repointTaxPayable` troca `taxPayableId` `:49-51`: contorna o enunciado. Criação com `taxPayableId ?? ''` `WithholdingService.ts:320`.
- **Garantia atual:** nenhuma além do enunciado. **Caminho de violação:** o diferimento (`WithholdingService.ts:400`, `:408`, `:491`).
- **Teste:** [OBS] `retencoesFontePr2.integration.test.ts:258`, `:272`.

---

# Parte C: DynamicTable e CRM

## INV-24 Unicidade declarada em preset

- **Enunciado:** nunca há duas linhas com o mesmo valor em campo `unique`, nem com a mesma combinação em `compositeUnique`.
- **Origem:** [OBS ✔] `S/features/dynamicTables/validation/GovernanceEngine.ts:165-170`, `:201-218`. Declarantes: [OBS ✔] `UnitsModule.ts:20`, `SuppliersModule.ts:15`, `StakeholdersModule.ts:15`, `ProductModule.ts:93`, `LeadPipelinesModule.ts:21`, `LeadStagesModule.ts:52`, `FinancialBaselinesModule.ts:44`, `CoreSystemPreset.ts:40`, `TextPresets.ts:42`, `:59`, `:70`, `:143`.
- **Pontos de escrita:** `createTableData` e `updateTableData`, com a regra relida na tx sob trava por tabela [OBS ✔] `S/features/dynamicTables/services/DynamicTableService.ts:1054-1060`: sim, num processo. Escrita de plugin por `ctx.repository.*`: [INF] não passa por `validateAdvancedRules` (o doc `validation-and-governance.md:47-48` só lista as guardas 1 a 3 e o `noOverlap` como puladas).
- **Garantia atual:** um ponto no domínio. Banco: nenhuma; a trava é em processo [OBS ✔] `validation-and-governance.md:70-72`.
- **Caminho de violação:** dois processos Node sobre o mesmo arquivo, ou plugin que grave direto (F-24.1). **Teste:** não pesquisado.
- **Tela (complemento 2026-11-10):** não confere. A edição de linha reconhece a duplicata pela mensagem de erro do servidor
  (`/unique|já existe/i`) [OBS] `M/features/dashboard/components/shared/EditRecordButton.tsx:88-89`. Campo `readOnly` não entra no
  corpo enviado `M/features/dashboard/components/forms/DynamicForm.tsx:215`.

## INV-25 Agenda sem sobreposição

- **Enunciado:** nunca há dois agendamentos do mesmo profissional, na mesma unidade, com intervalos que se cruzam.
- **Origem:** [OBS ✔] `S/features/dynamicTables/presets/modules/planning/AppointmentsModule.ts:52-59`; motor em `GovernanceEngine.ts:105-147`.

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| criar e editar pelo serviço | sim, relido na tx sob trava | [OBS ✔] `DynamicTableService.ts:601`, `:615`, `:801`, `:818`, `:1058-1060` |
| escrita de sistema (`isSystem`) | não | [OBS ✔] `GovernanceEngine.ts:113` |
| linha sem início ou fim, ou com data inválida | não: a regra é pulada | [OBS ✔] `GovernanceEngine.ts:118`, `:121` |
| linha sem `responsibleEmployeeId` | parcial: o escopo encolhe para a unidade | [OBS ✔] `GovernanceEngine.ts:123-129`; efeito [INF], `countOverlaps` não lido |

- **Garantia atual:** um ponto no domínio. Banco: nenhuma.
- **Caminho de violação:** escrita de sistema, ou dois processos. **Teste:** o doc cita um teste de caracterização da normalização ISO [OBS ✔] `validation-and-governance.md:113`; de propriedade: não há.
- **Tela (complemento 2026-11-10):** não confere conflito, fim depois do início nem profissional (não localizado em
  `M/features/dashboard/category-views/planning/**`). O calendário não permite arrastar nem redimensionar [OBS]
  `…/planning/components/PlanningCalendar.tsx:172-211`. A criação do agendamento a partir do item de serviço é do servidor
  (`DT/rules/plugins/SalesPlugin.ts:239-248` [OBS ✔]), como escrita de plugin: se ela passa pela regra de sobreposição, não foi lido.

## INV-26 Estoque do preset: nunca negativo, reserva dentro do disponível

- **Enunciado:** nunca `stock` < 0 em Product Units, e sempre que se reserva, `stock − reserved` ≥ quantidade.
- **Origem:** [OBS ✔] `S/features/dynamicTables/rules/plugins/sales/stockSync.ts:72` "Ensure stock - reserved >= delta"; `:246-248`; `StockMovementsApplyPlugin.ts:80-83`; `ProductModule.ts:82` "managed exclusively via StockMovements".

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| reservar na venda | sim, salvo `isSystem` | [OBS ✔] `stockSync.ts:73-87` (`:75`) |
| concluir a venda | sim, salvo `isSystem` | [OBS ✔] `stockSync.ts:109-120` (`:112`), `:246-248` |
| aplicar o delta da reserva | parcial: trava em zero com `Math.max(0, …)`, sem erro | [OBS ✔] `stockSync.ts:90-98` |
| saída manual de estoque | parcial: confere `newStock >= 0`, não confere contra `reserved` | [OBS ✔] `StockMovementsApplyPlugin.ts:81-86` |

- **Garantia atual:** espalhada em 2 plugins; leitura e escrita do JSON sem CAS, dentro da tx do motor. Banco: nenhuma.
- **Caminho de violação:** produto com `stock` 5 e `reserved` 5; uma saída manual de 3 passa (`newStock` 2 ≥ 0) e deixa `reserved` 5 > `stock` 2; a venda reservada falha ao concluir (F-26.1).
- **Teste:** [OBS] `S/features/dynamicTables/rules/__tests__/plugins.integration.test.ts:339`.
- **Mais um ponto de escrita (complemento 2026-11-10):** editar uma movimentação refaz o estoque com a mesma conferência
  `newStock < 0`, sem olhar `reserved` [OBS ✔] `DT/rules/plugins/StockMovementsApplyPlugin.ts:100-107`, `:118`. Mesmo defeito do F-26.1.
- **Tela (complemento 2026-11-10):** não confere. A venda mostra o disponível (`stock − reserved`) num selo e aceita qualquer
  quantidade a partir de 1 [OBS] `M/features/dashboard/category-views/finance/components/sales/create/SaleItemsManager.tsx:175`,
  `:228-232`; a movimentação manual só barra quantidade ≤ 0 `M/features/dashboard/category-views/inventory/components/MovementModal.tsx:119`
  [OBS ✔]. Quem barra é o servidor.

## INV-27 Um lead converte uma vez

- **Enunciado:** nunca um lead gera duas contas e dois contatos.
- **Origem:** [OBS ✔] `S/features/crm/services/CrmPipelineService.ts:118` "a lead already `Converted` throws ValidationError (idempotency)".
- **Ponto de escrita:** `convertLead`. A guarda lê o status **antes** da transação [OBS ✔] `:172-174` (o próprio comentário `:117` diz que o lead é lido antes); a tx `:201-243` cria conta e contato e grava `Converted` como sistema, sem reler o status [OBS ✔].
- **Garantia atual:** um ponto no domínio, fora da transação. Banco: nenhuma.
- **Caminho de violação:** duas confirmações da conversão (duplo clique, duas abas) passam pela guarda e criam duas contas e dois contatos (F-27.1).
- **Teste:** não localizado (`grep "already converted"` em `*.test.ts`).
- **Tela (complemento 2026-11-10):** fecha o duplo clique numa aba, e só ele. O envio é barrado enquanto `submitting` e o botão fica
  desabilitado [OBS] `M/features/crm/components/LeadConvertModal.tsx:86`, `:144`; lead `Converted` troca as ações
  `M/features/crm/components/Lead360Modal.tsx:85`, `:192-196`. Duas abas, ou duas chamadas diretas à API, continuam passando pela
  guarda do servidor lida fora da transação. O caminho de violação do F-27.1 fica: duas abas ou dois clientes, não o duplo clique.

---

# Parte D: fiscal, departamento pessoal, governança e plataforma

## INV-28 Um documento fiscal vivo por venda

- **Enunciado:** nunca há dois DF-e vivos para a mesma (escopo, venda, tipo, `cTribNac`); cancelar renomeia `saleKey`.
- **Origem:** [OBS ✔] schema:2350, schema:2410. O ciclo está em SM-09.
- **Pontos de escrita:** cancelamento e substituição renomeiam [OBS] `A/services/FiscalDocumentLifecycleService.ts:886`, `:1484`; a substituta autorizada restaura `:1531`; `REJECTED` não renomeia `:1435`.
- **Garantia atual:** banco. **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `A/repositories/__tests__/FiscalDocument.integration.test.ts:75`.

## INV-29 Número fiscal não se repete na série

- **Enunciado:** nunca dois documentos recebem o mesmo número na mesma (unidade, tipo, ambiente, série); o número sai da sequência, dentro da tx do envio.
- **Origem:** [OBS ✔] schema:2462, schema:2474.
- **Pontos de escrita:** `nextNumber` [OBS] `A/repositories/FiscalDocumentRepository.ts:258-272`, chamado na emissão (`FiscalDocumentEmissionService.ts:455-458`), no reenvio (`FiscalDocumentLifecycleService.ts:593-612`) e na contingência (`NfceContingenciaService.ts:149-155`): sim. Número devolvido pela porta, sem sequência (`FiscalDocumentLifecycleService.ts:1523`): não. Outros 4 sítios de `numero:` (`:1095`, `:1580`, `:1672`, `:1795`): não lidos.
- **Garantia atual:** um ponto no repositório. Banco: nenhum `@@unique` sobre (série, número) em `FiscalDocument` [OBS] schema:2366-2367. A faixa inutilizada está em SM-11.
- **Caminho de violação:** não encontrado. **Teste:** [OBS] `A/repositories/__tests__/FiscalNumberVoid.integration.test.ts:87` (sequência). Unicidade no documento: não localizado.
- **Trechos antes não lidos (complemento 2026-11-10):** dos 4 sítios de `numero:`, só um grava a coluna: `numero: nota.dps.nDPS`, o
  número lido da nota autorizada no retorno, sem passar pela sequência [OBS ✔] `A/services/FiscalDocumentLifecycleService.ts:1093-1097`.
  Os outros três (`:1580`, `:1672`, `:1795`) montam JSON de resultado (`resultJson`, `rawJson`) e não gravam `numero` [OBS ✔]. Pontos
  que gravam a coluna, no total: a sequência (3 chamadas), o número devolvido pela porta `:1523` e o número da nota lida `:1095`.
- **Tela (complemento 2026-11-10):** não escolhe série nem número [OBS] `M/features/accounting/components/dfe/EmitNfseButton.tsx:61-67`, `:98`.

## INV-30 Tentativa de DF-e não muda depois de criada

- **Enunciado:** nunca se altera o `payloadJson` de uma tentativa.
- **Origem:** [OBS ✔] schema:2443. **Pontos de escrita:** só `create`; o `update` altera apenas `resultStatus` e `resultJson` [OBS] `FiscalDocumentRepository.ts:222`, `:231`, `:250-253`.
- **Garantia atual:** um ponto no repositório. **Caminho de violação:** não encontrado. **Teste:** [OBS] `FiscalDocument.integration.test.ts:102`.

## INV-31 Vigências sem sobreposição

- **Enunciado:** nunca há duas vigências vivas que se cruzam para a mesma chave.
- **Origem:** [OBS ✔] schema:2033, schema:2303, schema:3950, schema:4063, schema:4138.

| Model (chave) | Garante? | Evidência | Teste |
|---|---|---|---|
| `WithholdingProfile` (contraparte, natureza) | sim, na tx | [OBS] `A/services/WithholdingProfileService.ts:59-81`, `:121` | não localizado |
| `IssBeneficioMunicipal` | sim, na tx | [OBS] `A/services/IssBeneficioMunicipalService.ts:52-73`, `:92` | [OBS] `A/services/__tests__/issBeneficioMunicipal.integration.test.ts:95` |
| `DpModuloAtivacao` (usuário, módulo) | sim, na tx | [OBS] `S/features/dp/services/DpModuleService.ts:66-121`, `:124` | [OBS] `DpModuleService.integration.test.ts:67` |
| `DpConvencaoParametro` | sim, na tx | [OBS] `S/features/dp/services/DpCadastroService.ts:342-383`, `:420-422` | [OBS] `DpCadastroService.integration.test.ts:87` |
| `DpVinculoVersao` | sim, na tx | [OBS] `S/features/dp/services/DpVinculoService.ts:211-235` (`:221`) | não localizado |

- **Garantia atual:** espalhada (5 gates, um por serviço). Banco: nenhuma.
- **Caminho de violação:** não encontrado.
- **Tela (complemento 2026-11-10):** não confere sobreposição em nenhum formulário lido. A tela das parcerias do salão revela um 6º
  model com a mesma regra, fora da tabela acima: "409 = outro contrato do profissional vigente no período" [OBS]
  `M/features/accounting/components/SimplesParceriasPanel.tsx:102`. O gate do servidor (`SalaoParceriaContrato`) não foi lido (Q-15).

## INV-32 Registro vivo único no DP

- **Enunciado:** nunca há dois registros vivos com a mesma chave natural: CPF do trabalhador, matrícula do vínculo, (vínculo, aquisitivo) de férias, (vínculo, competência) de outra remuneração, código de lotação, CNPJ de sindicato.
- **Origem:** [OBS ✔] schema:3973, schema:4084, schema:4120, schema:4181, schema:4244.
- **Pontos de escrita (todos com gate na tx):** [OBS] `DpVinculoService.ts:103-152`, `:346-349` (CPF); `:175-200`, `:351-353` (matrícula); `S/features/dp/services/DpAfastamentoFeriasService.ts:119-142`; `DpLancamentoService.ts:120-152`, `:164-168`; `DpCadastroService.ts:98-116`, `:252-268`, `:394-406`. Cargo, jornada e convenção: sem gate de unicidade no trecho lido (`:135-191`).
- **Garantia atual:** espalhada, sempre na tx. Banco: só `@@index`.
- **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `DpVinculoService.integration.test.ts:87`; `DpAfastamentoFeriasService.integration.test.ts:166`; `S/controllers/__tests__/dpLancamentos.routes.integration.test.ts:147`. Matrícula: não localizado.

## INV-33 Um pendente e um ativo por alvo (slots)

- **Enunciado:** nunca há dois vínculos de contador ativos, nem dois pendentes, no mesmo escopo; idem versão de política e sugestão tributária pendentes por alvo.
- **Origem:** [OBS ✔] schema:3181-3182, schema:3217, schema:3938. Os ciclos estão em SM-29, SM-30 e SM-36.
- **Pontos de escrita:** o slot é gravado junto do status, por CAS [OBS] `A/repositories/AccountantAssignmentRepository.ts:79-108`; `AccountingPolicyVersionRepository.ts:59-83`; `TaxOptimizationRepository.ts:91-107`. Todos garantem.
- **Garantia atual:** banco. **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `A/controllers/__tests__/accountingPolicyVersion.integration.test.ts:198`; `A/services/__tests__/AccountantAssignmentService.test.ts:131`.
- **Tela (complemento 2026-11-10):** repete e depende. O convite de contador fica desabilitado enquanto há um pendente [OBS]
  `M/features/accounting/governance/AccountantAssignmentSection.tsx:67-68`, `:85`; a decisão de versão de política só aparece em
  `PROPOSED` `PolicyVersionDetailModal.tsx:107`; e o salvar governado trata a primeira `PROPOSED` da lista como "a pendente"
  `useGovernedSave.ts:64-70`, contando com a regra de um pendente por alvo.

## INV-34 Um kit por unidade; um override vivo por papel

- **Enunciado:** nunca há dois kits na mesma unidade, nem dois `RoleAccountOverride` vivos para o mesmo (escopo, papel).
- **Origem:** [OBS ✔] schema:1667, schema:1674. O ciclo do kit está em SM-21.
- **Pontos de escrita:** kit [OBS] `S/features/sectorKits/repositories/KitInstallationRepository.ts:16-39`. Override: troca na tx (apaga o anterior, cria o novo, relê) `S/features/sectorKits/services/RoleAccountOverrideService.ts:102-120`, `:136-147`; `revive` no repositório `:33` (chamador não lido).
- **Garantia atual:** kit: banco. Override: um ponto no domínio.
- **Caminho de violação:** não encontrado. **Teste:** kit [OBS] `S/features/sectorKits/__tests__/KitInstallService.integration.test.ts:342`; override: não localizado.
- **Trecho antes não lido (complemento 2026-11-10):** `revive` tem dois chamadores, as duas compensações de recompilação, e os dois
  releem `findLiveByRole` na transação antes de reviver, justamente para não criar a segunda linha viva [OBS ✔]
  `S/features/sectorKits/services/RoleAccountOverrideService.ts:117-123`, `:145-148`. Garante.

## INV-35 Uma versão ativa de vínculo contábil por setor

- **Enunciado:** sempre que uma versão de `AccountingBinding` é ativada, a anterior vira `Superseded` na mesma tx; nunca há duas `Active`.
- **Origem:** [OBS ✔] schema:1625.
- **Pontos de escrita:** `compile` → `activateAtomically` [OBS] `S/features/accountingBinding/services/BindingCompileService.ts:210-279`, `:342-348`; `supersedeIfActive` por CAS `S/features/accountingBinding/repositories/AccountingBindingRepository.ts:64-71`; `create` com tx opcional `:43-55`.
- **Garantia atual:** um ponto no domínio. Banco: unicidade só da versão (schema:1644).
- **Caminho de violação:** não encontrado. **Teste de "no máximo um Active":** não localizado.

## INV-36 Parâmetro legal só muda de status

- **Enunciado:** nunca se altera um `LegalParameter` publicado; a correção é linha nova com `supersedesId`.
- **Origem:** [OBS ✔] schema:3632. O ciclo está em SM-34.
- **Pontos de escrita:** `markPublished` e `markRevoked` por CAS, alterando só status e carimbos [OBS] `S/features/legalParameters/repositories/LegalParameterRepository.ts:30-38`. Escrita nos serviços: não lida.
- **Garantia atual:** um ponto no repositório. **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `S/controllers/__tests__/legalParameter.integration.test.ts:111`. "Só status muda": não localizado.
- **Trecho antes não lido (complemento 2026-11-10):** o serviço só cria (`status: 'DRAFT'`), publica e revoga; não há escrita de
  valor [OBS ✔] `S/features/legalParameters/services/LegalParameterService.ts:216`, `:272`, `:296`;
  `S/features/legalParameters/repositories/LegalParameterRepository.ts:7-9`. Garante.
- **Tela (complemento 2026-11-10):** repete. Não há edição de linha publicada; "Nova versão" abre proposta com `supersedesId` e trava
  tabela, chave e discriminador [OBS] `M/features/accounting/components/LegalParametersPanel.tsx:224-228`, `:309-317`.

## INV-37 Revisão contábil não se apaga nem muda depois de fechada

- **Enunciado:** nunca se apaga revisão ou achado, e nunca se altera o desfecho de uma revisão já assinada ou rejeitada.
- **Origem:** [OBS ✔] schema:2867 "Trilha imutável: sem DELETE"; [OBS] `A/repositories/AccountingReviewRepository.ts:16`. O ciclo está em SM-28.
- **Pontos de escrita:** `signOff` relê na tx [OBS] `A/services/AccountingReviewService.ts:408-437` (`:416`): sim. `reject`: `assertOpen` em `:458`, antes da tx que abre em `:459`; na tx só confere a atribuição `:461-462`: parcial. `update` do repositório sem status no `where` `AccountingReviewRepository.ts:52-60`. `delete`: nenhum.
- **Garantia atual:** espalhada. Banco: `@@unique([ecdJobId, ecfJobId])`.
- **Caminho de violação:** assinar e rejeitar a mesma revisão ao mesmo tempo; a rejeição sobrescreve a assinatura (F-37.1).
- **Teste:** [OBS] `A/repositories/__tests__/AccountingReview.integration.test.ts:124` (sem delete). Rejeitar revisão fechada: não localizado.
- **Linhas reabertas (complemento 2026-11-10; F-37.1 conferido, sem mudança):** `reject` confere `assertOpen` em `:458`, sobre a
  revisão lida fora da transação `:457`; a transação abre em `:459`, relê só a atribuição do contador `:461-462` e grava
  `status: REJECTED` `:463-468` [OBS ✔] `A/services/AccountingReviewService.ts:455-478`. O `signOff` faz o que falta ali: relê a
  revisão na transação e repete o `assertOpen` `:414-416` [OBS ✔]. O `update` do repositório grava por id e escopo, sem status no
  `where` [OBS ✔] `A/repositories/AccountingReviewRepository.ts:52-60`. A corrida segue [INF].
- **Tela (complemento 2026-11-10):** repete a guarda de status. Assinar, rejeitar, adicionar e resolver achado só aparecem com a
  revisão `OPEN` [OBS] `M/features/accounting/components/ReviewDetailModal.tsx:138`, `:165-172`, `:220-226`; "Assinar" fica desabilitado
  com BLOCKER aberto, contado na tela `:139`, `:169`. A tela enuncia "Rejeição é terminal" `:618`.

## INV-38 Um layout de dashboard ativo por usuário

- **Enunciado:** nunca há dois `DashboardLayout` ativos para o mesmo usuário.
- **Origem:** [OBS ✔] schema:184 "At most one active layout (tab) per user".
- **Pontos de escrita:** `setActive` desliga os outros e liga um, no mesmo lote [OBS] `S/features/dashboardLayout/repositories/DashboardLayoutRepository.ts:88-94`: sim. Criar e apagar fazem dois passos sem tx comum `S/features/dashboardLayout/services/DashboardLayoutService.ts:46-54`, `:169-177`: "no máximo um" se mantém; "exatamente um" não.
- **Garantia atual:** um ponto no repositório. Banco: nenhuma.
- **Caminho de violação:** não encontrado para "no máximo um".
- **Teste:** [OBS] `DashboardLayoutService.integration.test.ts:51`, cujo título afirma "exactly ONE".
- **Tela (complemento 2026-11-10):** convive com "nenhum ativo". Escolhe `list.find(l => l.isActive) ?? list[0]` [OBS]
  `M/components/widgets/dashboard-grid/dashboard-grid.tsx:84`; sem nenhuma aba, cria "Dashboard" `:79-82`; sem aba ativa, não salva o
  grid `:104`. O botão de apagar só aparece com mais de uma aba `M/components/widgets/dashboard-grid/DashboardTabsBar.tsx:80-84`, regra
  que o servidor não tem: `deleteLayout` apaga a última sem conferir [OBS ✔]
  `S/features/dashboardLayout/services/DashboardLayoutService.ts:156-177`. Soma à Q-09: a tela já trata a ausência.

## INV-39 Pacote do contador: job uma vez por entrega, item nunca órfão

- **Enunciado:** nunca um job aparece duas vezes na mesma entrega, e nunca um item fica sem a entrega ou sem o job.
- **Origem:** [OBS ✔] schema:982, schema:2848, schema:2860.
- **Pontos de escrita:** `confirmDelivery` cria entrega e itens na mesma tx [OBS] `A/services/AccountingDeliveryService.ts:171-232`.
- **Garantia atual:** banco (`@@unique` + FK `Restrict`). **Caminho de violação:** não encontrado.
- **Teste:** [OBS] `A/repositories/__tests__/AccountingDelivery.integration.test.ts:353`.

---

# Parte E: complemento de 2026-11-10 (vendas, pontes e tela)

Fichas novas, numeradas a partir de INV-40. As duas primeiras nasceram da leitura de `my-app/`; a terceira, das pontes venda → razão.

## INV-40 Total da venda = Σ itens − desconto; venda finalizada tem item

- **Enunciado:** sempre que uma venda é finalizada, ela tem ao menos um item, o desconto não passa do subtotal e
  `totalAmount` = Σ (quantidade × preço unitário dos itens) − desconto; é esse `totalAmount` que vai ao razão como receita.
- **Origem:** [OBS ✔] `DT/rules/plugins/SalesPlugin.ts:142-146` "Must have items and totals consistent" / "Não é possível finalizar
  uma venda sem itens"; `:157-158` "Desconto não pode ser maior que o subtotal"; `:318` "Sempre recompute totais após update";
  `A/sync/bridges/SaleSalesAccountingBridge.ts:79-95` (a receita lançada é `data.totalAmount`).
- **Dados:** linha de `sales` e linhas de `saleItems` (DynamicTable, dinheiro em reais como número do JSON); `JournalEntry` de
  origem `sale.finalized`.

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| atualizar a venda (qualquer campo) | sim: recalcula `subtotal` e `totalAmount` dos itens gravados e regrava | [OBS ✔] `SalesPlugin.ts:318-335` |
| finalizar por atualização (`Draft → Finalized`, ou pagar) | sim: exige item, desconto ≤ subtotal, cliente, agendamento pronto e estoque | [OBS ✔] `SalesPlugin.ts:141-190` |
| **criar a venda** | **não**: o `beforeCreate` do cabeçalho confere só unidade, data e vencimento; `subtotal`, `totalAmount` e `status` ficam como o cliente mandou | [OBS ✔] `SalesPlugin.ts:192-217` |
| **criar a venda já `Finalized`** | **não**: nenhuma das guardas do finalizar roda; o controller chama as pontes logo depois ("A sale may be born Finalized") e a receita é lançada pelo `totalAmount` recebido | [OBS ✔] `S/controllers/dynamicTablesController.ts:121-132`; `SaleSalesAccountingBridge.ts:49`, `:79-101` |
| criar, editar ou apagar item | parcial: confere a linha (um entre produto, serviço e pacote; quantidade; venda não finalizada; estoque), mas **não** regrava o total do cabeçalho | [OBS ✔] `SalesPlugin.ts:218-290`; `DT/rules/plugins/sales/saleItems.ts:108-135`, `:173-181` |
| tela, criação | calcula `subtotal` e `totalAmount` no navegador e os envia no corpo; manda `status: 'Finalized'` quando o botão é "Finalizar Venda" | [OBS ✔] `M/features/dashboard/category-views/finance/hooks/sales/useSalesCreateForm.ts:255-256`, `:270-273` |
| tela, ordem das chamadas | cria o cabeçalho e **depois** os itens, em paralelo, sem desfazer se um item falhar | [OBS ✔] `M/features/dashboard/category-views/finance/services/FinanceService.ts:42-54` |
| restaurar versão antiga da linha | não lido: o serviço confere permissão e linha apagada; se traz de volta `status` ou `totalAmount` de venda já lançada, não foi verificado | [OBS] `DT/services/DynamicTableVersionService.ts:102-111`; `S/controllers/dynamicTableVersionsController.ts:78-93` (Q-13) |

- **Garantia atual:** um ponto no domínio, só na atualização do cabeçalho. Na criação, **só a interface**. Banco: nenhuma.
- **Caminho de violação:**
  1. [OBS ✔, por leitura] `POST` na tabela `sales` com `status: 'Finalized'`, `totalAmount: 500` e nenhum item: a linha é aceita e a
     ponte lança receita de R$ 500 (a chave `sale.finalized` + id da venda impede relançar depois, INV-04). Os testes de integração
     criam vendas assim, direto pelo Prisma [OBS ✔] `S/__tests__/pacoteValidade.e2e.integration.test.ts:76-78`.
  2. [INF] o botão "Finalizar Venda" da criação segue esse caminho: o cabeçalho nasce `Finalized` e, em seguida, cada item bate em
     `assertParentSaleNotFinalized` ("Não é permitido alterar itens de uma venda finalizada") [OBS ✔] `saleItems.ts:173-181`,
     `SalesPlugin.ts:222`. Pela leitura, a venda ficaria finalizada, com receita lançada pelo total da tela, sem itens, sem baixa de
     estoque e sem comissão (esses efeitos rodam na **transição** de status, `SalesPlugin.ts:342-348`). Não foi executado: os testes
     da tela trocam `createSaleWithItems` por um dublê [OBS ✔]
     `M/features/dashboard/category-views/finance/components/sales/__tests__/pacoteValidade.test.tsx:55`, `:98` (Q-11).
  3. [INF] em rascunho, editar item sem tocar o cabeçalho deixa `totalAmount` velho até a próxima atualização da venda; o finalizar
     por atualização recalcula.
- **Teste:** recálculo na atualização, pelo caminho "rascunho → itens → `PUT` Finalized": [OBS ✔]
  `DT/rules/__tests__/SalesPlugin.serviceQuantity.integration.test.ts:66-72`, `SalesPlugin.packageQuantity.integration.test.ts:7-11`.
  Regras da tela: [OBS] `M/…/hooks/sales/__tests__/useSalesCreateForm.packages.test.ts`. "Criar já finalizada" pelo `POST`: não
  localizado (F-40.3).

## INV-41 Entrada de estoque por compra nasce do Contas a Pagar

- **Enunciado:** sempre que entra estoque por compra, a entrada vem de um título de compra de estoque (que valora o produto pelo
  custo médio e lança D Estoques / C Fornecedores); nunca de uma movimentação manual.
- **Origem:** [OBS ✔] `M/features/dashboard/category-views/inventory/components/MovementModal.tsx:95-98` "compra NÃO entra mais pela
  tela de estoque — o custo digitado aqui era descartado (nunca virava AP, razão nem custo médio: receita-sem-CMV silenciosa). O
  caminho único de valoração é o Payable de inventário"; [OBS ✔] `DT/rules/plugins/StockMovementsApplyPlugin.ts:40-41`.
- **Dados:** `stock` de Product Units e linhas de movimentação (DynamicTable); `InventoryItem` e `StockMovement` (Prisma, INV-15).

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| tela de estoque | sim: com tipo "Entrada" e motivo "Compra" o botão fica desabilitado e a tela leva ao Contas a Pagar | [OBS ✔] `MovementModal.tsx:98-104`, `:108` |
| título de compra de estoque | sim: é o caminho que valora | [OBS] `M/features/accounting/components/CreatePayableModal.tsx:181-186`, `:390`; `A/services/InventoryService.ts:140-172` [OBS ✔] |
| **servidor, movimentação manual** | **não**: `In` com motivo `Purchase` é aceito, desde que venha `supplierId` e `cost > 0`, e soma no `stock` | [OBS ✔] `StockMovementsApplyPlugin.ts:52-63`, `:81-86` |
| servidor, linha vinda do título | parcial: o desvio é o prefixo `ACCOUNTING_PAYABLE:` do `detailKey`, que o próprio comentário diz que o cliente pode forjar | [OBS ✔] `StockMovementsApplyPlugin.ts:42-48` |

- **Garantia atual:** só a interface. Banco: nenhuma.
- **Caminho de violação:** `POST` de movimentação `In`/`Purchase` com fornecedor e custo, por fora da tela: o estoque físico sobe, não
  nasce título, lançamento nem custo médio; a venda seguinte do produto reconhece receita sem CMV (o defeito que a tela fechou).
- **Teste:** não localizado para "o servidor recusa compra manual" (o servidor não recusa).

## INV-42 Efeitos contábeis da venda: uma vez por evento, e na ordem

- **Enunciado:** nunca um evento da venda (receita, CMV, liquidação, devolução, origem de pacote) gera dois lançamentos; e nunca se
  lança liquidação ou devolução de uma venda cuja receita (ou origem de pacote) não foi lançada.
- **Origem:** [OBS] `A/sync/bridges/SaleSettlementBridge.ts:11-19`, `:94-106` (a liquidação "exige abertura"); chaves em
  `A/sync/AccountingSyncPort.ts:171-172`, `:204-205`, `:233-234`, `:264-265`, `:321-322`.
- **Dados:** `JournalEntry` com `sourceType` `sale.finalized`, `sale.cogs`, `sale.settled`, `sale.returned`, `sale.package.sold`,
  `sale.package.expired`; `sourceId` = id da venda (ou a chave do movimento, na expiração de pacote).

| Ponto de escrita | Garante? | Evidência |
|---|---|---|
| "uma vez": todas as pontes de venda | sim, pelo banco: nenhuma ponte lê antes; chamam `sync` → `postEntry`, e a duplicata morre na constraint da INV-04 | [OBS] `A/sync/AccountingSyncService.ts:147-178`; `SalePackageSoldBridge.ts:89` [OBS ✔] |
| "uma vez": job de reconcile | sim: confere "já existe lançamento" e só então chama `sync`; a conferência é ler-depois-agir, e quem fecha a corrida é a mesma constraint | [OBS] `S/jobs/accountingSyncReconcile.job.ts:521-530` |
| ponte CRM (título, não lançamento) | parcial: chave = `documentNumber "CRM-<id>"`; gêmeos são desfeitos depois | [OBS] `CrmReceivableBridge.ts:97-110`, `:137-146` (ver INV-13) |
| ordem: liquidação | sim: sem o lançamento de abertura, avisa e não lança; o reconcile marca `OPENING_ENTRY_MISSING` | [OBS] `SaleSettlementBridge.ts:94-106`; `accountingSyncReconcile.job.ts:890-906` |
| **ordem: devolução** | **não**: lança a contra-receita (`sale.returned`) sem procurar o `sale.finalized` | [OBS ✔] `A/sync/bridges/SaleReversalBridge.ts:133-158`; reconcile `accountingSyncReconcile.job.ts:768` [OBS] |
| cancelamento (estorna receita, liquidação, CMV e origem de pacote, nessa ordem) | parcial: estorna só o que acha; erro num passo interrompe os seguintes, sem compensar, e fica para o reconcile | [OBS] `SaleReversalBridge.ts:84-128`, `:161-179` |
| segundos efeitos (CMV, subrazão fiscal, recebimento, saldo de pacote) | parcial: cada um é gravação separada, com chave própria; se falha, só registra e o reconcile refaz | [OBS ✔] `SaleSalesAccountingBridge.ts:103-111`, `:188-200`; `SalePackageSoldBridge.ts:91-114` |
| apagar a linha da venda | não lido: o controller não chama ponte de estorno no `DELETE`; onde a exclusão de venda lançada é barrada não foi localizado | [OBS] `S/controllers/dynamicTablesController.ts:169-185` (Q-12) |

- **Garantia atual:** "uma vez": banco (INV-04). Ordem: um ponto no domínio para a liquidação; nenhuma para a devolução.
- **Caminho de violação:** venda finalizada em mês fechado (a ponte da receita pula com aviso, INV-05) e devolvida em mês aberto: a
  devolução lança D devolução / C cliente sem a receita correspondente ([INF] sobre a sequência; cada passo [OBS ✔]).
- **Teste:** [OBS ✔] `A/sync/bridges/__tests__/SaleSalesAccountingBridge.test.ts:42`, `SaleSettlementBridge.test.ts:40`,
  `SaleReversalBridge.test.ts:70`, `SalePackageSoldBridge.test.ts:40`. "Devolução sem receita": não localizado.

## Tela × invariantes já fichadas (resumo do complemento)

Resultado da verificação pedida para INV-01 a INV-39. "Repete" = a tela barra o mesmo que o servidor; "não confere" = só o servidor
barra; "depende" = a tela conta com a regra para mostrar o dado; "—" = nenhuma tela de escrita localizada. O detalhe e as linhas
estão no bloco "Tela (complemento 2026-11-10)" de cada ficha.

| Resultado | Fichas |
|---|---|
| Repete (sem divergência observada) | INV-01, INV-06 (só a parte "analítica"), INV-07, INV-11 (saldo; ver SOT-01), INV-14 (débito), INV-16 (edição, exclusão, residual), INV-33, INV-36, INV-37 |
| Não confere (servidor é o único ponto) | INV-05, INV-10, INV-13, INV-17, INV-18, INV-19, INV-24, INV-25, INV-26, INV-29, INV-31 |
| Depende da regra para exibir | INV-20, INV-33 (primeira `PROPOSED`), INV-38 |
| Fecha só parte do caminho | INV-27 (duplo clique numa aba) |
| Mais estreita que o servidor | INV-11 (tela só faz baixa integral; o servidor aceita parcial) |
| Só na tela (o servidor aceita) | INV-14, quanto ao cliente cadastrado na venda de pacote (F-14.2); mais as fichas novas INV-40 e INV-41 |
| Contradiz | nenhuma encontrada |
| — (sem tela de escrita localizada) | INV-02, INV-03, INV-04, INV-08, INV-09, INV-12, INV-15, INV-21, INV-22 (cópias em SOT-11 e SOT-20), INV-23, INV-28, INV-30, INV-32, INV-34, INV-35, INV-39 |

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, pelo que o
diff tocaria. Status inicial de todos: **aberto**. Comentário em `schema.prisma` é zona proibida do `CONTEXTO.md`: onde a ação o
cita, exige liberação do dono.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-01.1 | sem teste | partidas dobradas só têm teste de exemplo; nenhum teste de propriedade em `A/` | [OBS ✔] grep `fast-check`; [OBS] `PostingService.test.ts:206` | DX/AX: nada prova a soma para entrada arbitrária nem para o espelho do estorno | Representação | D1: só teste | 3 | 2 | 1 | 6.00 | propriedade com `fast-check`: todo lançamento aceito por `postEntry`, e o estorno dele, somam D = C > 0 | aberto |
| F-02.1 | sem teste | imutabilidade do postado é a ausência de método; 4 escritas de `JournalEntry` não levam status no `where` | [OBS] `JournalEntryRepository.ts:117-119`, `:135-138`, `:178-180`, `:193-195` | DX: um `update` novo no repositório quebra a regra sem teste vermelho | Representação | D1 | 2 | 2 | 1 | 4.00 | teste de caracterização que fixa a lista de mutações permitidas de `JournalEntry` e `Posting` | aberto |
| F-15.1 | sem teste | `qtyOnHand >= 0` do estoque contábil sem teste localizado | [OBS] `InventoryRepository.ts:167`; grep da coleta | DX | Representação | D1 | 2 | 2 | 1 | 4.00 | propriedade: após qualquer sequência de entrada e CMV, `qtyOnHand >= 0` e igual à soma dos movimentos | aberto |
| F-16.2 | sem teste | "o mês não se deprecia duas vezes" sem teste nomeado | [OBS] `DepreciationService.ts:222`, `:229` | DX | Representação | D1 | 2 | 2 | 1 | 4.00 | teste: rodar a depreciação do mês duas vezes deixa uma cota e um lançamento | aberto |
| F-17.1 | sem teste | reimport do mesmo extrato e "um vínculo ativo por partida" sem teste localizado | [OBS] `ReconciliationService.ts:121-122`, `:431-434` | DX | Representação | D1 | 2 | 2 | 1 | 4.00 | testes de exemplo para os dois; propriedade para vincular, desfazer e reativar | aberto |
| F-19.1 | sem teste | gate "uma conta ACTIVE por provedor" sem teste e sem constraint | [OBS] `PaymentAccountService.ts:217-225`; grep da coleta | DX: a regra vive num método privado sem prova | Representação | D1 | 2 | 2 | 1 | 4.00 | teste de integração do gate nos 2 caminhos (`update`, `setCredential`) | aberto |
| F-31.1 | sem teste | sobreposição de vigência sem teste em `WithholdingProfile` e `DpVinculoVersao` | [OBS] `WithholdingProfileService.ts:121`; `DpVinculoService.ts:221` | DX | Representação | D1 | 2 | 2 | 1 | 4.00 | teste de exemplo nos 2 gates | aberto |
| F-35.1 | sem teste | "no máximo um `Active` por setor" sem teste e sem constraint | [OBS] `BindingCompileService.ts:342-348` | DX | Representação | D1 | 2 | 2 | 1 | 4.00 | teste: duas compilações seguidas deixam um `Active` e o resto `Superseded` | aberto |
| F-26.1 | ponto de escrita que contorna a regra | saída manual confere só `newStock >= 0` e ignora `reserved`; o delta da reserva trava em zero sem erro | [OBS ✔] `StockMovementsApplyPlugin.ts:81-86`; `stockSync.ts:72-98` | UX: venda reservada falha ao concluir com "estoque insuficiente" depois de uma saída que o sistema aceitou | Correção | D3: passa a recusar saída que hoje passa | 2 | 2 | 1 | 4.00 | conferir `newStock >= reserved` na saída; depende de Q-02 | aberto |
| F-27.1 | violável por concorrência | `convertLead` confere `Converted` antes da tx e não relê dentro dela | [OBS ✔] `CrmPipelineService.ts:117`, `:172-174`, `:201-243`; corrida [INF] | UX: duas abas (ou duas chamadas à API) criam duas contas e dois contatos para o mesmo lead. (complemento 2026-11-10) O duplo clique numa aba a tela já barra: `LeadConvertModal.tsx:86`, `:144` [OBS] | Correção | D3: a 2ª confirmação passa a dar erro | 2 | 2 | 1 | 4.00 | reler o status do lead dentro da tx (classe "gate autoritativo dentro da tx") | aberto |
| F-37.1 | violável por concorrência | `reject` confere `assertOpen` antes da tx; o `update` não leva status no `where`. **Conferido em 2026-11-10, sem mudança** | [OBS ✔] `AccountingReviewService.ts:455-478` (guarda `:458`, tx `:459`, escrita `:463-468`), `:414-416` (o `signOff` relê); `AccountingReviewRepository.ts:52-60`; corrida [INF] | UX: revisão assinada vira `REJECTED` se as duas ações cruzam | Correção | D3: em corrida passa a dar 409 | 2 | 2 | 1 | 4.00 | reler dentro da tx, como o `signOff` faz em `:416` | aberto |
| F-11.1 | sem teste | o teste de corrida que `PayableService.ts:9` e `ReceivableService.ts:9` citam pelo título não existe; AR sem teste do invariante | [OBS] grep da coleta; `payableController.settlements.integration.test.ts:147` (só AP, cancelamento) | AX: o cabeçalho do serviço aponta para um teste que não está no repositório | Representação | D1 | 3 | 2 | 2 | 3.00 | propriedade: após qualquer sequência de baixa e estorno, `paidCents` = Σ `ACTIVE` e 0 ≤ `paidCents` ≤ `amountCents`, no AP e no AR | aberto |
| F-20.1 | sem teste | "uma só CONFIRMED por período" sem teste nos 4 serviços e sem constraint | [OBS] `TaxAssessmentService.ts:494-501`; `PisCofinsAssessmentService.ts:240-250`; `IbsCbsAssessmentService.ts:204-220`; `SimplesApuracaoService.ts:414-421` | DX: 4 cópias do gate com 4 códigos de erro e nenhuma prova | Representação | D1 | 3 | 2 | 2 | 3.00 | teste de integração por serviço: 2ª confirmação sem nomear a vigente dá 409; com CAS, substitui | aberto |
| F-25.1 | sem teste | agenda sem sobreposição não tem teste de propriedade; a regra some com data ausente ou inválida | [OBS ✔] `GovernanceEngine.ts:118`, `:121` | UX: dois atendimentos no mesmo horário se uma data chega em formato que vira inválido | Representação | D1 | 3 | 2 | 2 | 3.00 | propriedade: após qualquer sequência de criar e editar pelo serviço, não há dois intervalos cruzados no mesmo (unidade, profissional) | aberto |
| F-29.1 | sem teste | unicidade do número fiscal no documento sem teste; só a sequência é testada | [OBS] `FiscalNumberVoid.integration.test.ts:87`; `FiscalDocumentLifecycleService.ts:1523` | DX: número vindo da porta não passa pela sequência nem por constraint | Representação | D1 | 3 | 2 | 2 | 3.00 | teste: nunca dois documentos vivos com o mesmo (tipo, ambiente, série, número), nos 4 caminhos que gravam `numero` | aberto |
| F-01.2 | garantia duplicada e divergente | a soma D = C é conferida por 4 funções em 2 serviços; divergência não observada | [OBS] `PostingService.ts:260-283`, `:632`; `EntryApprovalService.ts:394-400`, `:180` | DX: mudar a regra exige 4 edições no servidor e mais uma na tela (complemento 2026-11-10: `JournalEntryModal.tsx:187` [OBS]) | Representação | D2 | 2 | 2 | 2 | 2.00 | uma função de soma no model, usada pelos 4 sítios; F-01.1 antes. A cópia da tela fica: `my-app/` não importa do servidor | aberto |
| F-02.2 | ponto de escrita que contorna a regra | o reset de escopo apaga lançamentos e partidas por `deleteMany` | [OBS] `AccountingScopeResetRepository.ts:86`; `AccountingScopeResetService.ts:46-49` | AX: "imutável" tem uma exceção que o enunciado não cita | Representação | D1: JSDoc | 1 | 2 | 1 | 2.00 | registrar a exceção no JSDoc do serviço de reset, com a condição de `countBlocking` | **retirado (complemento 2026-11-10):** a premissa era falsa. `JournalEntry` e `Posting` bloqueiam o reset e não estão na lista apagada [OBS ✔] `accountingResetClassification.ts:16-50`; `AccountingScopeResetService.ts:46-50` |
| F-05.1 | ponto de escrita que contorna a regra | conciliar e desconciliar mudam o `status` do lançamento sem conferir o período | [OBS] `ReconciliationRepository.ts:409-421`; `ReconciliationService.ts:524`, `:541` | UX: lançamento de mês fechado muda de `Posted` para `Reconciled` | Produto | D3 | 2 | 1 | 1 | 2.00 | decidir (Q-03) | aberto |
| F-06.1 | violável por concorrência | `deleteAccount` conta partidas antes da tx; `postEntry` resolve a conta antes da tx e não relê | [OBS ✔] `PostingService.ts:1050-1051`, `:1059`; [OBS] `:240-251`, `:369`; corrida [INF] | UX: partida gravada em conta que acabou de ser apagada | Correção | D3: em corrida passa a dar 409 | 2 | 2 | 2 | 2.00 | reler dentro das duas transações | aberto |
| F-08.1 | sem teste | a trilha "só cresce" é a ausência de método; nenhum teste fixa isso | [OBS] grep da coleta; `AuditService.test.ts:144-267` | DX | Representação | D1 | 2 | 1 | 1 | 2.00 | teste: o repositório de auditoria não expõe `update` nem `delete` (molde `AccountingReview.integration.test.ts:124`) | aberto |
| F-13.1 | garantia duplicada e divergente | o rename que libera a chave do título é escrito à mão em 5 sítios, um fora de tx, sem teste | [OBS] `PayableService.ts:989`, `:1875`; `WithholdingService.ts:566`; `ReceivableService.ts:401`, `:845` | DX: um 6º caminho que esqueça o rename quebra o recadastro com P2002 | Representação | D2 | 2 | 2 | 2 | 2.00 | um método de cancelamento no repositório (status + `deletedAt` + rename) e teste "cancelar e recriar o mesmo documento" | aberto |
| F-14.1 | sem teste | saldo de pacote sem teste de propriedade; movimento "só cresce" sem teste | [OBS] `PackageBalanceRepository.ts:101-111`; `PackageBalanceService.test.ts:170` | DX | Representação | D1 | 2 | 1 | 1 | 2.00 | propriedade: saldo = créditos − débitos e nunca negativo | aberto |
| F-18.1 | garantia duplicada e divergente | o schema diz "não @@unique (SQLite sem índice parcial)"; a migração cria o índice único parcial | [OBS ✔] schema:3261; [OBS] `migrations/20261011130000_…/migration.sql:11`; `CollectionChargeService.ts:185-189` | AX: o agente conclui que não há garantia de banco | Representação | D1: comentário (zona proibida) | 1 | 2 | 1 | 2.00 | comentário do schema aponta para a migração | aberto |
| F-22.1 | garantia duplicada e divergente | o schema diz que o teto é do DTO; nenhum DTO importa `MAX_CENTS` | [OBS] schema:1278; `money.ts:20`; grep da coleta; aplicação nos DTOs [INF] por outro literal | AX: não dá para saber onde o teto vale | Representação | D1 | 2 | 1 | 1 | 2.00 | teste: todo campo `*Cents` de DTO recusa valor acima de `MAX_CENTS` | aberto |
| F-26.2 | sem teste | estoque do preset sem teste de propriedade; `isSystem` pula as duas guardas | [OBS ✔] `stockSync.ts:75`, `:112`; [OBS] `plugins.integration.test.ts:339` | DX | Representação | D1 | 2 | 2 | 2 | 2.00 | propriedade: após qualquer sequência de venda e movimento, `stock >= 0` e `reserved >= 0` | aberto |
| F-32.1 | sem teste | matrícula viva única sem teste | [OBS] `DpVinculoService.ts:351-353` | DX | Representação | D1 | 2 | 1 | 1 | 2.00 | teste de exemplo: 2ª matrícula igual dá 409; apagar e recriar passa | aberto |
| F-34.1 | sem teste | override vivo único por papel sem teste e sem constraint | [OBS] `RoleAccountOverrideService.ts:102-120` | DX | Representação | D1 | 2 | 1 | 1 | 2.00 | teste: definir o mesmo papel duas vezes deixa um vivo | aberto |
| F-31.2 | garantia duplicada e divergente | 5 gates de sobreposição escritos à mão; igualdade de semântica nas bordas [INF] | [OBS] `WithholdingProfileService.ts:121`; `IssBeneficioMunicipalService.ts:92`; `DpModuleService.ts:124`; `DpCadastroService.ts:420-422`; `DpVinculoService.ts:221` | DX: borda inclusiva ou exclusiva pode diferir entre módulos | Representação | D2 | 2 | 2 | 3 | 1.33 | propriedade única sobre as funções de sobreposição (`fast-check` já está em `S/features/dp/models/__tests__/vigencia.test.ts`) | aberto |
| F-10.1 | garantia duplicada e divergente | o comentário do schema cita a chave por `name`; a constraint usa `nameNormalized` | [OBS] schema:1521; [OBS ✔] schema:1554 | AX | Representação | D1: comentário (zona proibida) | 1 | 1 | 1 | 1.00 | alinhar o comentário | aberto |
| F-11.2 | ponto de escrita que contorna a regra | `revertClaim` devolve os centavos por decremento sem a condição `paidCents >= x` e regrava o status sem CAS. **Conferido em 2026-11-10, com a ficha corrigida:** o método é dos serviços, não do repositório; só roda depois de um claim que a própria chamada venceu, então caminho para saldo negativo não foi encontrado. Sobra o recálculo de status sem `assertTransition` | [OBS ✔] `PayableService.ts:1833-1861` (decremento `:1849`), `:758-768`; `ReceivableService.ts:813-837` (`:825`), `:268-277`; as linhas antes citadas (`PayableRepository.ts:265-272`, `ReceivableRepository.ts:184-191`) são o `update` genérico | DX: a regra do saldo depende da ordem das chamadas, não do `where` | Correção | D3 | 2 | 1 | 2 | 1.00 | nenhuma nova: coberto pelo F-01.2 da SM | aberto |
| F-12.1 | garantia duplicada e divergente | `desfazerAcumulo` grava `amountCents` sem a condição de saldo que o `adjustTaxTitleAmount` leva. **Conferido em 2026-11-10, com a ficha ampliada:** a mesma falta está na escrita `OPEN → DEFERRED` dos títulos absorvidos, que é o caminho para um `DEFERRED` com baixa; por isso o impacto subiu de 1 para 2 | [OBS ✔] `WithholdingService.ts:481-485`, `:399`, `:407` (escritas sem condição), `:350`, `:376` (leituras na tx) × `PayableRepository.ts:370-376`, `:347-360`; corrida [INF] | UX: baixa em andamento num título de imposto pode ser sobrescrita por `DEFERRED`, e o valor do título muda com baixa | Correção | D2: só muda o resultado em corrida | 2 | 1 | 1 | 2.00 | as três escritas passam a levar `status: 'OPEN', paidCents: 0` (ou `status: 'DEFERRED', paidCents: 0`) no `where`, como o `adjustTaxTitleAmount` | aberto |
| F-16.1 | ponto de escrita que contorna a regra | `FixedAssetService.update` grava `costCents`, `residualValueCents` e `annualRateBp` sem conferir status nem acumulado no trecho lido | [OBS ✔] `FixedAssetService.ts:159`, `:168-178`; guarda anterior a `:156` não lida | UX: ativo em depreciação com base ou taxa editada [INF] | Produto | D3 | 2 | 1 | 2 | 1.00 | decidir (Q-07) | **retirado (complemento 2026-11-10):** a guarda existe, `updateAsset` só aceita `PENDING_ACTIVATION` [OBS ✔] `FixedAssetService.ts:135-141`. O que sobrou virou F-16.3 e F-16.4 |
| F-21.1 | sem teste | "cancelado libera `vivoKey`" sem teste nomeado | [OBS] `InterestOnEquityRepository.ts:121-127` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | teste: cancelar e confirmar outro JCP no mesmo período passa | aberto |
| F-23.1 | ponto de escrita que contorna a regra | o schema diz "imutável salvo status"; `repointTaxPayable` troca `taxPayableId`; a criação aceita `''` | [OBS] schema:2068; `TaxWithholdingRepository.ts:49-51`; `WithholdingService.ts:320` | AX | Representação | D1: comentário (zona proibida) | 1 | 1 | 1 | 1.00 | comentário descreve o repoint do diferimento; Q-10 para o `''` | aberto |
| F-25.2 | ponto de escrita que contorna a regra | agendamento sem profissional é comparado com a unidade inteira; o inverso não vale | [OBS ✔] `GovernanceEngine.ts:123-129`; efeito [INF] | UX: bloqueio ou liberação assimétrica | Produto | D3 | 2 | 1 | 2 | 1.00 | decidir se o profissional é obrigatório no agendamento | aberto |
| F-29.2 | sem garantia | nenhum `@@unique` sobre (série, número) em `FiscalDocument` | [OBS] schema:2366-2367, schema:2474 | DX | Representação | D4: constraint de banco, só recomendar | 3 | 1 | 3 | 1.00 | avaliar na triagem (Q-08); F-29.1 antes | aberto |
| F-36.1 | sem teste | "só status muda" do parâmetro legal sem teste | [OBS] `LegalParameterRepository.ts:30-38` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | teste: o repositório não expõe alteração de valor | aberto |
| F-38.1 | garantia duplicada e divergente | o schema diz "no máximo um"; o teste afirma "exatamente um"; criar e apagar têm dois passos sem tx | [OBS ✔] schema:184; [OBS] `DashboardLayoutService.integration.test.ts:51`; `DashboardLayoutService.ts:46-54`, `:169-177` | UX: usuário sem aba ativa se o 2º passo falhar [INF] | Produto | D2 | 1 | 1 | 1 | 1.00 | decidir qual enunciado vale (Q-09) | aberto |
| F-11.3 | sem garantia | nenhum CHECK de banco para saldos (`paidCents`, `receivedCents`, `balanceCents`, `qtyOnHand`) | [OBS ✔] grep `CHECK (` em `migrations/`: 2 arquivos, ambos de contraparte | DX | Representação | D4: constraint de banco, só recomendar | 2 | 1 | 3 | 0.67 | avaliar na triagem (Q-08) | aberto |
| F-24.1 | violável por concorrência | unicidade e agenda do motor dependem de trava em processo; plugin que grava direto não passa pela regra | [OBS ✔] `DynamicTableService.ts:1054-1060`; `validation-and-governance.md:47-48`, `:70-72`; efeito [INF] | UX: duplicata se houver dois processos | Produto | D3 | 2 | 1 | 3 | 0.67 | nenhuma: teto declarado ("um processo por arquivo SQLite"); rever se o teto mudar | aberto |
| F-16.3 | ponto de escrita que contorna a regra | (complemento 2026-11-10) a ativação aceita depreciação acumulada de abertura maior que `custo − residual`; o ativo fica `ACTIVE` com acumulado acima da base e nunca vira `FULLY_DEPRECIATED` | [OBS ✔] `FixedAssetDto.ts:162`; `FixedAssetService.ts:225-233`; `FixedAssetRepository.ts:138-146`; `DepreciationService.ts:245-246`, `:268`; tela sem a conferência `FixedAssetCommandModals.tsx:59-65` [OBS] | UX: ativação retroativa com acumulado digitado errado é aceita e o bem para de depreciar sem aviso, com valor líquido abaixo do residual | Correção | D3: passa a responder 400 ao que hoje aceita | 2 | 2 | 1 | 4.00 | o `activateAsset` recusa `openingAccumulatedCents > costCents − residualValueCents` | aberto |
| F-40.1 | garantia só na interface | (complemento 2026-11-10) na criação da venda o servidor grava o `subtotal` e o `totalAmount` que o cliente mandou; se a venda nasce `Finalized`, esse total vai ao razão como receita | [OBS ✔] `SalesPlugin.ts:192-217`; `dynamicTablesController.ts:121-132`; `SaleSalesAccountingBridge.ts:79-101`; tela `useSalesCreateForm.ts:255-256`, `:272-273` | UX/AX: a receita do razão pode não bater com os itens da venda, e quem calcula é o navegador | Correção | D3: muda o que o `POST` de venda aceita e grava | 3 | 2 | 2 | 3.00 | o servidor ignora `subtotal` e `totalAmount` recebidos na criação (grava 0 e recalcula na atualização); depende de Q-11 | aberto |
| F-40.2 | ponto de escrita que contorna a regra | (complemento 2026-11-10) venda criada já `Finalized` pula as guardas do finalizar (item, desconto, cliente, agendamento, estoque) e os efeitos da transição; a tela usa esse caminho em "Finalizar Venda" e só depois cria os itens, que o servidor recusa para venda finalizada | [OBS ✔] `SalesPlugin.ts:141-190` × `:192-217`, `:222`; `saleItems.ts:173-181`; `useSalesCreateForm.ts:270`; `FinanceService.ts:42-54`; efeito de ponta a ponta [INF], não executado | UX: [INF] "Finalizar Venda" deixaria uma venda finalizada sem itens, com receita lançada, sem baixa de estoque nem comissão | Correção | D3 | 3 | 2 | 2 | 3.00 | confirmar por execução (Q-11); depois, a criação passa a aceitar só `Draft` de fora do sistema e a tela finaliza por atualização | aberto |
| F-14.2 | garantia só na interface | (complemento 2026-11-10) venda de pacote sem cliente cadastrado: o servidor finaliza (aceita "cliente simples"), a ponte lança o passivo e pula o crédito de saldo; só a tela exige cliente | [OBS ✔] `SalesPlugin.ts:163-171`; `SalePackageSoldBridge.ts:89-114`; tela `packageSale.ts:60` [OBS] | UX: passivo de pacote lançado sem saldo para ninguém consumir; só um aviso no log | Correção | D3: finalizar venda de pacote sem cliente passa a dar erro | 2 | 1 | 1 | 2.00 | a guarda do finalizar exige `customerId` quando a venda é só de pacote | aberto |
| F-15.2 | violável por concorrência | (complemento 2026-11-10) `reconcileInventory` lê item e movimentos e regrava `qtyOnHand` e o valor fora de transação, sem condição; roda no job a cada 5 minutos | [OBS ✔] `InventoryService.ts:498-509`; cadência [OBS] `accountingSyncReconcile.job.ts:2350`, `AccountingSyncScheduler.ts:22`; corrida [INF] | UX: entrada ou CMV gravado durante o passe some do retrato até o passe seguinte | Correção | D2: só muda o resultado em corrida | 2 | 1 | 1 | 2.00 | ler e regravar na mesma transação (ou regravar com o valor lido no `where`) | aberto |
| F-41.1 | garantia só na interface | (complemento 2026-11-10) entrada de estoque por compra: a tela barra e manda ao Contas a Pagar; o servidor ainda aceita a movimentação manual `In`/`Purchase` | [OBS ✔] `MovementModal.tsx:95-108`; `StockMovementsApplyPlugin.ts:52-63`, `:81-86` | UX: por fora da tela, o estoque sobe sem título, sem lançamento e sem custo médio (venda seguinte sem CMV) | Correção | D3: o `POST` passa a recusar; toca plugin do motor (zona proibida) | 2 | 1 | 1 | 2.00 | o plugin recusa `In` com motivo `Purchase` que não venha do título | aberto |
| F-42.1 | ponto de escrita que contorna a regra | (complemento 2026-11-10) a devolução lança a contra-receita sem conferir que a receita da venda foi lançada; a liquidação confere | [OBS ✔] `SaleReversalBridge.ts:133-158` × `SaleSettlementBridge.ts:94-106` [OBS]; reconcile `accountingSyncReconcile.job.ts:768` [OBS] | UX: devolução no razão sem a venda correspondente, quando a receita foi pulada (mês fechado) | Correção | D3: a devolução passa a esperar a receita | 2 | 1 | 1 | 2.00 | mesma guarda de ordem da liquidação, com o motivo no painel de pendências do reconcile | aberto |
| F-40.3 | sem teste | (complemento 2026-11-10) o recálculo do total só tem teste de exemplo no caminho "rascunho → itens → `PUT` Finalized"; nenhum teste fixa o que a **criação** grava (total do cliente, venda já finalizada) nem há propriedade sobre a soma | [OBS ✔] `DT/rules/__tests__/SalesPlugin.serviceQuantity.integration.test.ts:66-72`, `SalesPlugin.packageQuantity.integration.test.ts:7-11`; teste de criação: não localizado (busca por `subtotal` em `DT/rules/**/__tests__`) | DX: o caminho que a tela usa em "Finalizar Venda" não tem prova | Representação | D1: só teste | 2 | 2 | 2 | 2.00 | teste de caracterização do `POST` de venda com `status: 'Finalized'` e total divergente dos itens (documenta o que o servidor faz hoje); propriedade com `fast-check`: depois de qualquer atualização, `totalAmount` = Σ itens − desconto | aberto |
| F-16.4 | violável por concorrência | (complemento 2026-11-10) `updateAsset` confere `PENDING_ACTIVATION` antes e grava por id, sem versão; o `activate` usa CAS de versão | [OBS ✔] `FixedAssetService.ts:138-141`, `:168`; `FixedAssetRepository.ts:110-118`, `:138-139`; corrida [INF] | UX: custo ou taxa editados num ativo que acabou de ser ativado | Correção | D2: só muda o resultado em corrida | 1 | 1 | 1 | 1.00 | o `update` leva `status: 'PENDING_ACTIVATION'` no `where` | aberto |

Total (complemento 2026-11-10): **49 achados registrados**: 30 de Representação, 14 de Correção e 5 de Produto. Dois estão
**retirados** (F-02.2, Representação; F-16.1, Produto). **Abertos: 47**: 29 de Representação, 14 de Correção e 4 de Produto. Antes do
complemento eram 40 (29, 6 e 5).

---

# Fechamento

## 1. Cobertura

### 1.1 Estado depois do complemento de 2026-11-10 (é o que vale)

**Varrido no complemento:**
- **`my-app/`**, por 6 leitores. Lidos por inteiro: 34 arquivos de `M/features/accounting/` (períodos, encerramento, contas a pagar e a
  receber, contrapartes, conciliação, cobrança, aprovação de lançamentos, apuração, Simples, parâmetros legais, revisão, sócios,
  LALUR, NF-e, imobilizado, governança); em `M/features/dashboard/`: venda (criação, itens, detalhe, pagamento, pacote), estoque,
  kanban, agenda, formulário dinâmico e edição de linha; em `M/features/crm/`: conversão, visão 360, capturas e os dois quadros;
  `M/features/interview/` (barra lateral e seleção de módulos); `M/pages/users/**`; 10 serviços de `M/lib/services/`;
  `M/components/widgets/dashboard-grid/`.
- **Pontes venda → razão:** os 6 arquivos de `A/sync/bridges/`, `saleItems.ts`, `AccountingSyncService.ts` e os construtores de evento
  de `AccountingSyncPort.ts` (coleta); a sessão principal releu os trechos que sustentam achado.
- **`server/src/jobs/`:** os 17 arquivos, inteiros (coleta), incluído o job de reconcile (2.690 linhas, 15 passes).
- **`server/src/controllers/`:** 5 inteiros (`dynamicTablesController`, `dynamicTableVersionsController`, `salesController`,
  `userController`, `authController`); os outros 82 só por busca de 9 padrões (`prisma.`, repositório direto, transação, ponte
  pós-commit, checagem de status, conta com centavos, corpo sem DTO, escopo vindo do corpo, `isSystem`). Resultado da busca: nenhum
  controller fala com o banco, abre transação ou grava como sistema; um usa repositório direto (`dashboardController.ts:461`, não aberto).
- **Trechos "não lido" das fichas:** todos os nove foram lidos pela sessão principal: INV-02 (`countBlocking` e a classificação do
  reset), INV-10, INV-15, INV-16, INV-17, INV-20, INV-29, INV-34 e INV-36. O resultado está no bloco de complemento de cada ficha.
- **Servidor da venda** (para conferir o que a tela faz): `DT/rules/plugins/SalesPlugin.ts:60-349`, trechos de
  `DT/rules/plugins/sales/saleItems.ts` e `StockMovementsApplyPlugin.ts:40-124`, pela sessão principal.

**Ainda não varrido, por diretório:**
- **`my-app/`:** `M/features/accounting/`: cerca de 70 dos 127 arquivos não abertos. São os painéis de relatório (balancete, razão,
  DRE, balanço, DFC, aging, previsão de caixa, comparativo, dimensões) e, de escrita, `SpedGenerationPanel`, `SpedEcfRealPanel`,
  `EcfY600Editor`, `CompliancePanel`, `LalurEntryModal`, `LalurParteBMovementsSection`, `MeiEnquadramentoSection`,
  `PresumidoServicosSection`, `ServiceFiscalProfilesPanel`, os modais do Simples (DAS, DASN, DEFIS, histórico, alíquotas),
  `FixedAssetAccountsSection`, `dfe/RetornoManualForm`, `hooks/` e parte de `lib/` (`toParceriaInput`, `toSegregacaoUpsert`,
  `validarProposta`). `M/features/dashboard/`: `finance/components/analytics`, `finance/components/expenses`, `people`, `services`,
  `products` (salvo uma linha), parte de `shared`. `M/features/crm/hooks/`. `M/features/interview/` (`useAiInterview`, `QuickSetup`,
  `TotalControlSetup` só por busca). `M/features/dev`, `M/features/documents`. `M/pages/` fora de `users`. `M/lib/` fora dos 10
  serviços. `M/components/` fora de `widgets/dashboard-grid` e de parte de `widgets/chat`.
- **`server/src/features/`** (prioridade 4 do pedido, **não iniciada**): `chat`, `chatInstances`, `chatMessages`, `teammates`,
  `documents`, `interview`, `onboarding`, `analytics`, `attachments`, `fx`, `integration`, `savedViews`; `sales/services` e `users`
  só em trechos (pela coleta dos controllers).
- **Dentro de `A/`:** LALUR (8 unicidades no schema), `CompanySigner`, `FiscalCertificate`, `PscCredential`, `NfceContingencia`,
  assinador local, `ProfitDistributionEvent`, serviços da receita fiscal e do Simples (histórico, segregação, declaração, parcerias).
- **DynamicTable:** integridade de relação e guarda de exclusão (`checkDeleteRules`), o ledger de versões e a restauração de versão
  (`DynamicTableVersionService`), e os plugins `AppointmentsPlugin`, `CommissionsPlugin`, `EmployeesPlugin`, `GoalsPlugin`,
  `LeadsPlugin`, `ProductAutoStockPlugin`, `UnitAutoStockPlugin`, `sales/{appointmentSync, commissions, customerMetrics, discountGuard}`.
- `server/src/routes/`, seeds e os 82 controllers só buscados.
- Motivo: o orçamento de contexto desta sessão. A ordem de prioridade do pedido foi seguida e parou depois da 3.

**Proporção de evidência:** só as linhas com ✔ foram lidas pela sessão principal. Dos 14 achados de Correção abertos, 13 têm a
linha que os sustenta reaberta; as exceções parciais são a cadência do job (F-15.2), as linhas de `SaleSettlementBridge` e do
reconcile usadas como contraste em F-42.1, e, em F-06.1, a metade do `postEntry` (`PostingService.ts:240-251`, `:369`), que segue
da coleta da 1ª passagem (a metade do `deleteAccount` está conferida). As corridas são todas [INF]. O efeito de ponta a ponta do F-40.2 é [INF] e pede execução (Q-11).

**O tipo "garantia só na interface" foi avaliado** nos arquivos lidos: 3 achados (F-40.1, F-41.1, F-14.2). Regras da tela para as
quais não se conferiu o servidor, e que por isso não viraram ficha: reunião com data futura (`MeetingCaptureModal.tsx:32-33`), o
limite de 20 jobs extras no pacote (`DeliveryPanel.tsx:412`), a regra "não apagar a última aba" (o servidor não a tem, ver INV-38),
o admin não apagar a si mesmo (`pages/users/index.tsx:79-81`; no servidor, só a guarda do último admin foi vista) e o fecho de
dependências de módulos do onboarding (`moduleSelection.ts:15-36`; o servidor tem contraparte em `ModuleInstallService.ts:59`, não lida).

**Visto de outros temas, não fichado aqui:** o `catch` do CMV lê `.code` e as outras pontes leem `errorCode`
(`SaleSalesAccountingBridge.ts:189` [OBS ✔], tema C); o expurgo apaga linhas de DynamicTable com mais de 90 dias sem conferir
referência (`S/jobs/PurgeDeletedRecords.ts:112-116` [OBS], Q-12); o texto "parcial não é suportado" da tela (tema E).

### 1.2 Texto da 1ª passagem (mantido; superado onde 1.1 diz o contrário)

**Varrido:**
- `server/prisma/schema.prisma`: todas as linhas `@unique`, `@@unique` e `@@id`, e os comentários que enunciam regra (busca por
  "nunca", "sempre", "no máximo", "um só", "gate", "sem sobreposição", "append-only", "imutável", "at most", "never", "one live").
- `server/src/features/accounting/` (serviços e repositórios das regras fichadas), `features/packages`, `features/dp`,
  `features/sectorKits`, `features/accountingBinding`, `features/legalParameters`, `features/dashboardLayout`,
  `features/dynamicTables` (`GovernanceEngine.ts`, trechos do `DynamicTableService.ts`, plugins de estoque, presets com `unique`,
  `compositeUnique` e `noOverlap`), `features/crm/services/CrmPipelineService.ts` (conversão de lead).
- `server/prisma/migrations/`: só busca por `CHECK (`, e a migração do índice parcial da cobrança.

**Não varrido, e por quê (o orçamento de contexto da sessão, cerca de 180 mil tokens, acabou):**
- **`my-app/**` inteiro.** Nenhum arquivo do front foi lido. O tipo de achado "garantia só na interface" **não foi avaliado**: é a
  maior lacuna deste inventário.
- `server/src/features/`: `chat`, `chatInstances`, `chatMessages`, `teammates`, `documents`, `interview`, `onboarding`, `analytics`,
  `attachments`, `fx`, `integration`, `savedViews`, `sales` (só o comentário de `RegisterPaymentService.ts:176`), `users` (só o DTO de e-mail).
- `server/src/features/accounting/sync/bridges/` (6 pontes venda → razão): a idempotência da ponte não foi lida; só a constraint do razão (INV-04).
- LALUR (8 unicidades no schema), `CompanySigner`, `FiscalCertificate`, `PscCredential`, `NfceContingencia`, assinador local
  (SM-43), `ProfitDistributionEvent` (só o JCP foi lido), `ReceitaFiscalLinha`/`Recebimento`, Simples (histórico, segregação, declaração).
- `server/src/controllers/`, `server/src/routes/`, `server/src/jobs/` (salvo `migratePlano4NiveisCli.ts`), seeds e importações em
  lote além das chamadas a `postEntry`.
- DynamicTable: integridade de relação e guarda de exclusão (`DynamicTableService.ts:880-886`) e o ledger de versões de linha
  (`repositories/versionLedger.ts:57`, só `create`) foram localizados e **não fichados**.
- Trechos marcados "não lido" nas fichas: INV-02 (`countBlocking`), INV-10 (tx da criação implícita), INV-15
  (`receiveStock`, tx do reconcile), INV-16 (`FixedAssetService.ts` antes de `:156`), INV-17 (`ReconciliationService.ts:470-500`),
  INV-20 (2 escritas por `prisma` sem tx), INV-29 (4 sítios de `numero:`), INV-34 (`revive`), INV-36 (serviços).
- **Proporção de evidência:** só as linhas com ✔ foram lidas pela sessão principal. Dos achados de Correção, F-26.1, F-27.1 e
  F-06.1 (a parte do `deleteAccount`) estão reconferidos; **F-37.1, F-11.2 e F-12.1 não foram reabertos**.
- Recomendação: rodar a descoberta B de novo, com escopo só em `my-app/`, e outra em `A/sync/` + `S/jobs/` + `S/controllers/`.

## 2. Abaixo do piso

Contagem por origem, sem ficha:
- `schema.prisma`, comentários "PII nunca entra na auditoria": 8 (regra do tema F).
- `schema.prisma`, comentários "o segredo nunca é gravado, só o hash": 5 (tema F).
- `schema.prisma`, comentários "o hash é lido do job, nunca recomputado nem copiado": 4 (tema E).
- `S/features/dynamicTables/rules/plugins/`: validações de faixa (probabilidade 0 a 100, valor ≥ 0, custo ≥ 0): 5 (tema C).
- `S/features/dynamicTables/presets/`: regra `compare` "fim depois do início" do agendamento: 1 (tema C).
- `my-app/`: não contado (não varrido).

**(complemento 2026-11-10)** Contagem aproximada, tirada das tabelas da coleta (regra de formato, faixa, tamanho ou campo
obrigatório na tela, sem dado persistido em jogo além do próprio campo; tema C):
- `M/features/accounting/`: 17 (tamanhos e formatos de formulário: credencial e rótulo do provedor, achado e motivo da revisão,
  taxa e vida útil, CPF/CNPJ do sócio, histórico e processo do LALUR, parcelas e linhas do Simples, rejeição manual de DF-e).
- `M/features/dashboard/`: 6 (mínimo e máximo de campo numérico e `requiredIf` do formulário dinâmico, quantidade ≥ 1, preço > 0,
  nome de aba com 3 letras).
- `M/features/crm/`: 5 (valor > 0 e probabilidade de 0 a 100 da proposta, data da reunião, nome e pipeline da oportunidade, 25 MB do anexo).
- `M/features/interview/`: 4 (ciência de dado sensível, regime escolhido, confirmação em dois passos, sessão presente).
- `M/pages/users/`: 3 (senha com 6 caracteres em dois formulários, mínimo de 3 no usuário).
- `server/src/jobs/`: 7 travas "um ciclo por vez" em memória de processo, uma por scheduler (tema D).
- `A/sync/bridges/`: 5 conferências "valor finito e maior que zero" (tema C).
- No complemento, 3 regras foram a ficha (INV-40 a INV-42) e as demais ou caíram numa ficha existente ou ficaram abaixo do piso.

## 3. As 10 ações de maior score com Classe = Representação e D ≤ D2

Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois ID.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-01.1 | propriedade (`fast-check`): todo lançamento aceito, e o estorno dele, somam D = C > 0 | 6.00 | D1 |
| 2 | F-02.1 | teste que fixa a lista de mutações permitidas de `JournalEntry` e `Posting` | 4.00 | D1 |
| 3 | F-15.1 | propriedade: `qtyOnHand >= 0` e igual à soma dos movimentos do estoque contábil | 4.00 | D1 |
| 4 | F-16.2 | teste: depreciar o mesmo mês duas vezes deixa uma cota e um lançamento | 4.00 | D1 |
| 5 | F-17.1 | testes de reimport do extrato e de "um vínculo ativo por partida" | 4.00 | D1 |
| 6 | F-19.1 | teste do gate "uma conta ACTIVE por provedor" nos 2 caminhos | 4.00 | D1 |
| 7 | F-31.1 | teste de sobreposição em `WithholdingProfile` e `DpVinculoVersao` | 4.00 | D1 |
| 8 | F-35.1 | teste: duas compilações deixam um `AccountingBinding` `Active` | 4.00 | D1 |
| 9 | F-11.1 | propriedade: `paidCents` = Σ baixas `ACTIVE` e dentro de [0, `amountCents`], no AP e no AR | 3.00 | D1 |
| 10 | F-20.1 | teste do gate "uma só CONFIRMED por período" nos 4 serviços de apuração | 3.00 | D1 |

Empatados fora do corte, com Score 3.00: F-25.1 (agenda) e F-29.1 (número fiscal). As 10 são só teste: nenhuma toca código de
aplicação. Se uma propriedade ficar vermelha ao ser escrita, ela achou um defeito: vira achado novo de Correção, não se conserta.

**(complemento 2026-11-10)** Recalculado com os 47 achados abertos: **a lista não muda**. O único achado novo de Representação é
F-40.3 (Score 2.00, D1), abaixo do corte; F-02.2, retirado, tinha Score 2.00 e não estava na lista. Dois avisos para quem for
implementar: (a) F-16.2 ("depreciar o mesmo mês duas vezes") deve usar um ativo com acumulado de abertura dentro da base, para não
esbarrar no F-16.3; (b) a propriedade do F-15.1 ("`qtyOnHand` igual à soma dos movimentos") é a mesma conta que o
`reconcileInventory` faz fora de transação (F-15.2): escrita sem concorrência, ela passa.

## 4. Achados de Classe = Correção, por score

Mesma ordem de desempate. Nenhum entra em implementação sem aprovação um a um; pelo `CLAUDE.md`, cada um entra pela
`sessao-instrumentacao` e depois pela `sessao-correcao`.

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-26.1 | saída manual de estoque ignora a reserva; o delta da reserva trava em zero sem erro | conferir `newStock >= reserved` na saída | 4.00 | D3 | Q-02 |
| 2 | F-27.1 | `convertLead` confere `Converted` fora da tx | reler o status do lead dentro da tx | 4.00 | D3 | nada |
| 3 | F-37.1 | `reject` da revisão contábil confere o status fora da tx | reler dentro da tx, como o `signOff` | 4.00 | D3 | nada |
| 4 | F-06.1 | exclusão de conta e lançamento conferem um ao outro fora da tx | reler dentro das duas transações | 2.00 | D3 | nada |
| 5 | F-11.2 | `revertClaim` grava com `where` só por id | nenhuma nova: F-01.2 da SM | 1.00 | D3 | F-01.2 da SM |
| 6 | F-12.1 | `desfazerAcumulo` grava `amountCents` sem a condição de saldo | `paidCents: 0` no `where` | 1.00 | D2 | nada |

As corridas de F-27.1, F-37.1 e F-06.1 são [INF]: a leitura mostra a guarda fora da transação, não a corrida reproduzida. F-37.1,
F-11.2 e F-12.1 vêm de linhas da coleta que a sessão principal não reabriu.

### 4.1 Lista recalculada no complemento de 2026-11-10 (é a que vale)

14 achados de Correção abertos. Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois ID. A tabela acima fica como
registro da 1ª passagem.

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-16.3 | ativação de imobilizado aceita acumulado de abertura acima de `custo − residual`; o bem para de depreciar | recusar na ativação | 4.00 | D3 | nada |
| 2 | F-26.1 | saída manual de estoque ignora a reserva (e a edição de movimentação também) | conferir `newStock >= reserved` | 4.00 | D3 | Q-02 |
| 3 | F-27.1 | `convertLead` confere `Converted` fora da tx; a tela só barra o duplo clique numa aba | reler o status do lead dentro da tx | 4.00 | D3 | nada |
| 4 | F-37.1 | `reject` da revisão contábil confere o status fora da tx | reler dentro da tx, como o `signOff` | 4.00 | D3 | nada |
| 5 | F-40.1 | o total da venda na criação é o que o navegador mandou, e vai ao razão se a venda nasce finalizada | o servidor ignora o total recebido na criação | 3.00 | D3 | Q-11 |
| 6 | F-40.2 | venda criada já finalizada pula as guardas do finalizar; "Finalizar Venda" da tela usa esse caminho | confirmar por execução; criação só em rascunho | 3.00 | D3 | Q-11 |
| 7 | F-12.1 | três escritas em título de imposto (`DEFERRED`, reabertura) sem a condição de saldo | condição de status e `paidCents: 0` no `where` | 2.00 | D2 | nada |
| 8 | F-14.2 | venda de pacote sem cliente cadastrado lança o passivo e não credita saldo; só a tela exige cliente | o finalizar exige `customerId` em venda só de pacote | 2.00 | D3 | nada |
| 9 | F-15.2 | o reconcile do estoque contábil regrava o retrato fora de transação | ler e regravar na mesma transação | 2.00 | D2 | nada |
| 10 | F-41.1 | compra manual de estoque: só a tela barra | o plugin recusa `In`/`Purchase` que não venha do título | 2.00 | D3 | liberação da zona proibida (motor de plugins) |
| 11 | F-42.1 | devolução lança a contra-receita sem conferir a receita | mesma guarda de ordem da liquidação | 2.00 | D3 | nada |
| 12 | F-06.1 | exclusão de conta e lançamento conferem um ao outro fora da tx | reler dentro das duas transações | 2.00 | D3 | nada |
| 13 | F-11.2 | `revertClaim` devolve centavos sem guarda no `where`; caminho para saldo negativo não encontrado | nenhuma nova: F-01.2 da SM | 1.00 | D3 | F-01.2 da SM |
| 14 | F-16.4 | editar ativo confere o status fora da tx e grava sem versão | `status` no `where` do `update` | 1.00 | D2 | nada |

O que mudou nos três reabertos: **F-37.1** conferido, sem mudança. **F-11.2** conferido, com a ficha corrigida (o método é dos
serviços; o saldo é protegido pela ordem das chamadas; score mantido). **F-12.1** conferido, com a ficha ampliada (achado mais um
ponto de escrita sem a condição; impacto de 1 para 2, score de 1.00 para 2.00). Nenhum dos três foi retirado.

As corridas de F-27.1, F-37.1, F-06.1, F-12.1, F-15.2 e F-16.4 são [INF]. F-16.3, F-40.1, F-14.2, F-41.1 e F-42.1 não dependem de
corrida: saem da leitura de um só caminho. Pelo `CLAUDE.md`, cada um entra pela `sessao-instrumentacao` e depois pela
`sessao-correcao`, com aprovação um a um.

## 5. Questões abertas

**Q-01: e-mail de usuário sem distinção de caixa (hipótese [INF], não fichada).**
- Dúvida: "nunca há dois usuários com o mesmo e-mail" vale ignorando maiúsculas? O DTO não normaliza [OBS ✔]
  `S/features/users/dtos/UserDto.ts:26`, `:63`, e o `@unique` do SQLite distingue caixa [OBS ✔] schema:21.
- Alternativas: (a) vale, e falta normalizar na escrita; (b) não vale. Recomendação: (a); custo: D4 se houver duplicata gravada.
- Bloqueado: a ficha da invariante de identidade do usuário.

**Q-02: `reserved <= stock` é invariante? (F-26.1)**
- O código enuncia a regra só no momento de reservar. Alternativas: (a) vale sempre, e a saída manual tem de respeitar a reserva;
  (b) a reserva pode ficar acima do estoque, e a venda falha ao concluir. Recomendação: (a); custo: passa a recusar saídas que hoje passam.
- Bloqueado: F-26.1.

**Q-03: conciliar ou desconciliar lançamento de período fechado (F-05.1).**
- Alternativas: (a) permitir (hoje); (b) barrar em `HARD_CLOSED`; (c) barrar em qualquer fechado. Recomendação: (b); custo: a
  conciliação de meses antigos exige reabrir. Bloqueado: F-05.1.

**Q-04: cargo, jornada e convenção do DP sem gate de unicidade.**
- O comentário do schema:3973 fala em "registro vivo" sem listar os models; lotação e sindicato têm gate, os outros três não
  [OBS] `DpCadastroService.ts:135-191`. Alternativas: (a) a regra vale para os cinco; (b) só para os que têm chave natural.
  Recomendação: (b), com a lista no comentário. Bloqueado: nada; é hipótese a confirmar.

**Q-05: DF-e `REJECTED` segue ocupando a chave viva da venda.**
- `REJECTED` não renomeia `saleKey` [OBS] `FiscalDocumentLifecycleService.ts:1435`. Dúvida: a nova tentativa reusa o mesmo
  documento (e a chave ocupada é o desejado) ou cria outro (e bate em P2002)? Não lido. Recomendação: confirmar pelo teste de
  reemissão após rejeição antes de fichar. Bloqueado: nada.

**Q-06: arquivar contraparte com título vivo (hipótese [INF]).**
- O arquivamento não consulta títulos [OBS] `CounterpartyService.ts:128-166`. Alternativas: (a) é permitido (o título guarda o nome
  em snapshot, schema:1272); (b) deveria barrar. Recomendação: (a), sem mudança. Bloqueado: nada.

**Q-07: editar custo, residual e taxa de ativo já em depreciação (F-16.1).**
- Alternativas: (a) só em `PENDING_ACTIVATION`; (b) permitido, com `novo custo − residual >= acumulado`; (c) como está.
  Recomendação: (a); custo: correção de cadastro de ativo ativo passa a exigir baixa e recadastro. Antes: ler
  `FixedAssetService.ts` até `:156`, porque a guarda pode já existir. Bloqueado: F-16.1.

**Q-08: constraints de banco (F-11.3, F-29.2).**
- Alternativas: (a) nenhuma, manter a garantia no domínio; (b) índice único parcial onde a regra é "um vivo por chave" (precedente:
  migração `20261011130000`); (c) CHECK de saldo. Recomendação: (b) só para o número fiscal, depois do F-29.1; (c) não, porque
  SQLite exige recriar a tabela. Custo: D4, zona proibida, migração. Bloqueado: F-11.3, F-29.2.

**Q-09: layout ativo: "no máximo um" ou "exatamente um"? (F-38.1)**
- Recomendação: "no máximo um" (o que o schema diz), e a tela trata a ausência. Custo: nenhum no server. Bloqueado: F-38.1.

**Q-10: retenção criada com `taxPayableId` vazio (F-23.1).**
- `taxPayableId ?? ''` [OBS] `WithholdingService.ts:320`. Dúvida: retenção `ACTIVE` sem título de imposto é estado válido
  (diferimento) ou falha silenciosa? Hipótese [INF] "retenção ACTIVE sempre aponta para um título vivo" não fichada.
  Recomendação: confirmar com o fluxo de diferimento (SM-14) antes de fichar. Bloqueado: nada.

### Complemento de 2026-11-10

**Q-07: respondida pelo código.** `updateAsset` só aceita `PENDING_ACTIVATION` [OBS ✔] `FixedAssetService.ts:135-141`: é a
alternativa (a). F-16.1 foi retirado. Nada a decidir.

**Q-01 (acréscimo):** a tela também não normaliza o e-mail [OBS] `M/pages/users/create.tsx:57-63`, `signup.tsx:43`; o servidor
confere repetição por igualdade exata antes do `@unique` [OBS] `S/features/users/services/UserService.ts:60-63`. A dúvida segue aberta.

**Q-09 (acréscimo):** a tela já trata "nenhuma aba ativa" (usa a primeira) [OBS] `dashboard-grid.tsx:84`. Reforça a recomendação
"no máximo um".

**Q-11: a venda pode nascer finalizada? (F-40.1, F-40.2)**
- Dúvida: o controller diz que sim ("A sale may be born Finalized") e a tela usa esse caminho em "Finalizar Venda". Pela leitura,
  os itens criados em seguida seriam recusados e a venda ficaria finalizada sem itens. Isso não foi executado.
- Alternativas: (a) a criação só aceita rascunho de quem não é o sistema, e a tela finaliza por atualização depois de criar os itens
  (o caminho que os testes do servidor já cobrem); (b) a criação aceita `Finalized`, mas o servidor recalcula o total e roda as
  guardas quando o último item chega (exige um fim de criação explícito); (c) fica como está.
- Recomendação: (a). Custo: muda a tela (uma chamada a mais) e o `POST` passa a recusar `Finalized`; os testes que criam venda
  finalizada pelo Prisma não mudam. Antes de decidir: rodar o fluxo "Finalizar Venda" contra o build de produção e ver o que fica gravado.
- Bloqueado: F-40.1 e F-40.2.

**Q-12: linha de origem expurgada ou apagada (hipótese [INF], não fichada).**
- Hipótese: "nunca um lançamento, título ou saldo de pacote aponta para uma linha de DynamicTable que não existe mais". O expurgo
  apaga de verdade linhas com `deletedAt` há mais de 90 dias sem conferir referência [OBS] `S/jobs/PurgeDeletedRecords.ts:112-116`, e
  o `DELETE` de linha não chama ponte de estorno [OBS] `S/controllers/dynamicTablesController.ts:169-185`. Onde a exclusão de venda
  finalizada é barrada (`immutableAfter`, `checkDeleteRules`) não foi lido.
- Alternativas: (a) a regra vale e a exclusão de linha com efeito contábil é barrada (falta localizar onde); (b) vale só enquanto a
  linha está na lixeira, e o expurgo pode deixar o lançamento sem origem; (c) não vale.
- Recomendação: ler `DynamicTableService.ts:917-944` e as regras de exclusão do preset de vendas antes de fichar. Bloqueado: a ficha.

**Q-13: restaurar versão antiga de uma venda já lançada (INV-40).**
- A restauração confere permissão e linha apagada, e depois o controller chama as pontes de receita e de pacote [OBS]
  `DynamicTableVersionService.ts:102-111`, `dynamicTableVersionsController.ts:86-88`. Se o `immutableAfter` da venda barra a volta de
  `status` e `totalAmount`, não foi verificado. Recomendação: teste de caracterização antes de fichar. Bloqueado: nada.

**Q-14: por que a `@@unique` do título não barra o gêmeo do CRM? (INV-13)**
- A ponte CRM prevê dois títulos vivos com o mesmo `documentNumber` e os desfaz depois [OBS] `CrmReceivableBridge.ts:137-146`.
  Alternativas: (a) a chave inclui coluna que fica nula no título do CRM, e nulo não colide; (b) a constraint barra e o código é
  defesa sobrando. Recomendação: ler a chave em `schema:1392-1396` contra o que a ponte grava. Bloqueado: nada; é dúvida sobre a
  garantia de banco da INV-13.

**Q-15: vigência das parcerias do salão e regras do LALUR e do Simples (INV-31).**
- A tela mostra que `SalaoParceriaContrato` tem a regra "sem dois contratos vigentes do mesmo profissional" e que a conta da Parte B
  criada no exercício tem saldo inicial zero (`LalurParteBModal.tsx:42-44`, `:143`; no servidor, `LalurService.ts:865-871` [OBS ✔ por
  busca]). Os serviços não foram lidos. Recomendação: descoberta B só em LALUR e Simples. Bloqueado: as fichas dessas regras.
