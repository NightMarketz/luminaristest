# Inventário de máquinas de estado implícitas (descoberta)

> **Retrato de 09/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

- **Tema:** A, máquinas de estado implícitas. **Prefixo:** SM.
- **Data:** 2026-11-09. **Commit analisado:** `d3cf331e7` (`main` no #1148).
- **Forma-alvo** (bloco de tema A, com o campo do repositório preenchido conforme `docs/estruturas-implicitas/CONTEXTO.md`): união
  discriminada para os estados, tabela de transições `as const` como fonte única, switch exaustivo com verificação `never`. Neste
  repositório a tabela é `<X>_TRANSITIONS satisfies TransitionTable<Status>` sobre `<X>_STATUSES as const`
  (`server/src/lib/lifecycle.ts`, forma do `docs/adr/PRE-ADR-LIFECYCLE-TRANSITIONS.md`), e a escrita de status no repositório é por CAS
  (`updateMany` com o status de origem no `where`). Sem biblioteca de estado.
- **Formato:** a descoberta rodou com a versão anterior do prompt. Em 2026-11-09 o arquivo foi alinhado ao método
  "Auditoria de estruturas implícitas": nome `INVENTARIO-SM.md`, este cabeçalho e o item 4 do fechamento. Fichas e achados não mudaram.
  Divergência que ficou: 15 achados usam o tipo "fragilidade", que não está na lista de tipos do tema A; a retipagem fica para a triagem.
- **Natureza:** somente leitura. Este arquivo é o único artefato. Nenhum código, teste, configuração ou dependência foi alterado.
- **Relação com `docs/adr/PRE-ADR-LIFECYCLE-TRANSITIONS.md` (#1148):** aquele PRE-ADR traz o inventário agregado e a forma única
  (`<X>_TRANSITIONS satisfies TransitionTable`). Este arquivo desce ao nível de ficha por máquina, com evidência por linha, e
  **corrige três afirmações do PRE-ADR** (F-17.2, F-58.2, F-59.1).
- **Placeholders do pedido:** o pedido chegou com `{{CAMINHO_INVENTARIO}}`, `{{STACK}}`, `{{DIRETÓRIOS}}` e `{{N}}` sem valor. Os valores
  adotados estão logo abaixo, e a escolha está registrada em Q-01.

| Placeholder | Valor adotado |
|---|---|
| Caminho | `docs/estruturas-implicitas/INVENTARIO-SM.md` (na descoberta era `docs/state-machines/INVENTARIO.md`, o exemplo do pedido) |
| Stack | Monorepo: `server/` (Express + Prisma sobre SQLite, camadas Route→Controller→Service→Repository) e `my-app/` (Next.js Pages Router, React, sem xstate/SWR/react-query) |
| Escopo | Repositório inteiro, código de aplicação: `server/src/**`, `server/prisma/schema.prisma` e `my-app/**` |
| Fora de escopo | `node_modules/`, `.next/`, `docs/`, `scripts/`, testes (lidos só como evidência), repositório da landing (separado) |
| N | 10 |

## Legenda e método

- `S/` = `server/src/`; `M/` = `my-app/`; `schema` = `server/prisma/schema.prisma`.
- **[OBS] arquivo:linha**: lido no código. **[OBS ✔]**: a sessão principal reconferiu a linha ao escrever este arquivo. **[OBS]** sem ✔: a
  linha veio da coleta automatizada (três leitores, só `grep -n`/`Read`, trecho literal copiado) e não foi reaberta pela sessão
  principal. **[INF]**: inferido, com a base declarada.
- "não localizado" = busca feita sem achado. Ausência não prova inexistência fora do escopo varrido (ver Cobertura).
- Coleta: `awk` no schema (44 colunas `*status String`), `grep` das escritas `status:` fora de teste (381 linhas em `S/`), e leitura dos
  repositórios, serviços, jobs, presets DynamicTable e telas.
- Estados terminais nas tabelas de transição: linha "— (terminal)".

---

# Parte A: backend Prisma, financeiro e fiscal

## SM-01 Payable (título a pagar)

- **Camada:** domínio Prisma (`Payable`), repositório com CAS.
- **Fonte da verdade:** coluna `Payable.status` (schema:1285). Vocabulário em `PAYABLE_STATUSES` [OBS ✔] `S/features/accounting/models/Payable.model.ts:21`.
  Grafo declarado no piloto `PAYABLE_TRANSITIONS` [OBS ✔] `Payable.model.ts:39-46`.
- **Duplicidade:** o comentário do schema lista 5 estados, sem `DEFERRED` [OBS ✔] schema:1285; a constante tem 6. Tela:
  `STATUS_LABEL`/`STATUS_CLASS` locais [OBS] `M/features/accounting/components/AccountsPayablePanel.tsx:39`, `:48`, literal
  `payable.status === 'PAYING'` [OBS] `:183`; rótulos em `M/public/locales/pt/accounting.json:68-72` [OBS].

| Estado | Significado | Representação | Evidência |
|---|---|---|---|
| OPEN | deve tudo | `'OPEN'` | [OBS ✔] `Payable.model.ts:21` |
| PARTIALLY_PAID | `0 < paidCents < amountCents` | `'PARTIALLY_PAID'` | [OBS ✔] `Payable.model.ts:15` |
| PAYING | portão transitório de corrida da baixa | `'PAYING'` | [OBS ✔] `Payable.model.ts:11-14` |
| PAID | quitado (não terminal) | `'PAID'` | [OBS ✔] `Payable.model.ts:16` |
| DEFERRED | título de imposto < R$ 10 somado à competência seguinte | `'DEFERRED'` | [OBS ✔] `Payable.model.ts:18-19` |
| CANCELLED | terminal | `'CANCELLED'` | [OBS ✔] `Payable.model.ts:45` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos colaterais | Evidência |
|---|---|---|---|---|---|---|
| (criação) | OPEN / PARTIALLY_PAID / PAID | criar título | `PayableRepository`, `WithholdingService` | saldo (`payableStatusForBalance`) | — | [OBS] `S/.../repositories/PayableRepository.ts:354`; [OBS] `S/.../services/WithholdingService.ts:443`; [OBS ✔] `Payable.model.ts:36` |
| OPEN, PARTIALLY_PAID | PAYING | registrar baixa | `PayableRepository` (sum-CAS) | `status in PAYABLE_SETTLEABLE_STATUSES` | `paidCents += x` | [OBS] `PayableRepository.ts:209`, `:215` |
| PAYING | PAID | finalizar | `PayableRepository` | `status='PAYING' and paidCents >= amountCents` | — | [OBS] `PayableRepository.ts:232-233` |
| PAYING | PARTIALLY_PAID | finalizar | `PayableRepository` | `status='PAYING'` | — | [OBS] `PayableRepository.ts:237-238` |
| PAYING | OPEN / PARTIALLY_PAID | reverter o claim | `PayableService` (recálculo) | sem guarda de origem (escrita não condicional) | — | [OBS ✔] `Payable.model.ts:28` (comentário); linha do sítio não reaberta |
| PAID, PARTIALLY_PAID | OPEN / PARTIALLY_PAID | estorno de baixa | `PayableService` (recálculo) | PAID recusado no estorno de baixa | razão estornado | [OBS ✔] `Payable.model.ts:29-30` |
| OPEN | CANCELLED | cancelar | `PayableService.cancelPayable` | `status === 'OPEN'` (CANCELLED idempotente) | — | [OBS] `S/.../services/PayableService.ts:908`, `:918`, `:985` |
| PARTIALLY_PAID, PAID | CANCELLED | compensar reconhecimento falho | `PayableService` | guarda não lida | `deletedAt` junto | [OBS] `PayableService.ts:1875` |
| OPEN | DEFERRED | diferir imposto < R$ 10 | `WithholdingService` | guarda não lida | — | [OBS] `WithholdingService.ts:399`, `:407` |
| DEFERRED | OPEN | somar à competência seguinte | `WithholdingService` | `t.status === 'DEFERRED'`, em tx | `amountCents` novo | [OBS] `WithholdingService.ts:481`, `:484` |
| OPEN | CANCELLED | cancelar título de imposto | `WithholdingService` | `status === 'OPEN' and paidCents === 0`, em tx | `deletedAt` | [OBS] `WithholdingService.ts:548`, `:566` |
| CANCELLED | — (terminal) | | | | | [OBS ✔] `Payable.model.ts:45` |

- **Erro/timeout/retry/cancelamento:** cancelamento existe (acima). Não há timeout nem job: um título que fique em `PAYING` por queda do
  processo depende do `revertClaim` na mesma requisição; recuperação assíncrona não localizada.
- **Persistência e sincronização:** `String` no SQLite, sem enum; corrida resolvida pelo CAS do repositório. As escritas por recálculo
  (`payableStatusForBalance`) não passam por guarda de transição [OBS ✔] `Payable.model.ts:31` e PRE-ADR §1.1.
- **Complexidade:** intencional. `PAYING` é o portão de corrida ratificado (F-PS8).

## SM-02 PayablePayment (baixa do título)

- **Camada:** Prisma. **Fonte:** `PayablePayment.status` (schema:1347); `PAYMENT_STATUSES` [OBS ✔] `Payable.model.ts:76`.

| Estado | Significado | Representação | Evidência |
|---|---|---|---|
| ACTIVE | baixa vigente | `'ACTIVE'` | [OBS ✔] `Payable.model.ts:76` |
| CANCELLED | baixa estornada (terminal; nunca hard delete) | `'CANCELLED'` | [OBS ✔] `Payable.model.ts:75` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | ACTIVE | registrar baixa / pagar retenção | `PayableService`, `WithholdingService` | — | — | [OBS] `PayableService.ts:771`; `WithholdingService.ts:270` |
| ACTIVE | CANCELLED | estornar baixa | `PayableRepository` (CAS) | `status='ACTIVE'`; CANCELLED idempotente | saldo e status do título na mesma tx | [OBS] `PayableRepository.ts:319-320`; `PayableService.ts:1027`, `:1069` |
| ACTIVE | CANCELLED | compensação | `PayableService` | guarda não lida, em tx | — | [OBS] `PayableService.ts:1842` |

- **Erro/timeout/retry:** não existe (síncrono). **Persistência:** CAS. **Complexidade:** intencional, mínima.

## SM-03 Receivable (título a receber)

- **Camada:** Prisma. **Fonte:** `Receivable.status` (schema:1381); `RECEIVABLE_STATUSES` [OBS ✔] `S/features/accounting/models/Receivable.model.ts:15`.
  **Não há** `RECEIVABLE_TRANSITIONS` [OBS ✔] (o `grep` de `_TRANSITIONS` em `S/` acha só Payable e DF-e).
- **Duplicidade:** o subconjunto "cobrável" mora noutro model, `CHARGEABLE_RECEIVABLE_STATUSES` [OBS ✔]
  `S/.../models/CollectionCharge.model.ts:39`. A tela copia a máquina do AP: `AccountsReceivablePanel.tsx:44`, `:52`, `:191` [OBS].

| Estado | Significado | Representação | Evidência |
|---|---|---|---|
| OPEN, PARTIALLY_RECEIVED, RECEIVING, RECEIVED, CANCELLED | espelho do AP (sem DEFERRED) | literais | [OBS ✔] `Receivable.model.ts:15` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | OPEN | criar título | `ReceivableService` | — | — | [OBS] `S/.../services/ReceivableService.ts:173` |
| OPEN, PARTIALLY_RECEIVED | RECEIVING | registrar recebimento | `ReceivableRepository` (sum-CAS) | `in RECEIVABLE_SETTLEABLE_STATUSES` | `receivedCents += x` | [OBS] `ReceivableRepository.ts:135`, `:139` |
| RECEIVING | RECEIVED | finalizar | repo (CAS) | `status='RECEIVING' and receivedCents >= amount` | — | [OBS] `ReceivableRepository.ts:154-155` |
| RECEIVING | PARTIALLY_RECEIVED | finalizar | repo (CAS) | `status='RECEIVING'` | — | [OBS] `ReceivableRepository.ts:159-160` |
| RECEIVED, PARTIALLY_RECEIVED, RECEIVING | OPEN / PARTIALLY_RECEIVED | estorno de recebimento | `ReceivableService` | `in [PARTIALLY_RECEIVED, RECEIVED, RECEIVING]` | — | [OBS] `ReceivableRepository.ts:176`; [INF] destino por espelho do AP, sítio da escrita não localizado |
| OPEN | CANCELLED | cancelar | `ReceivableService` | `status === 'OPEN'`; CANCELLED idempotente | — | [OBS] `ReceivableService.ts:356-357`, `:397` |
| ? | CANCELLED | (não lido) | `ReceivableService` | não lida | — | [OBS] `ReceivableService.ts:843` |

- **Erro/timeout/retry:** não existe. **Persistência:** CAS. **Complexidade:** intencional (espelho do AP); a falta da tabela é acidental.

## SM-04 ReceivableReceipt (recebimento)

- **Fonte:** `ReceivableReceipt.status` (schema:1418). **Sem constante** de vocabulário [OBS] (o par AP tem `PAYMENT_STATUSES`).

| Estado | Significado | Representação | Evidência |
|---|---|---|---|
| ACTIVE / CANCELLED | vigente / estornado | literais | [OBS] schema:1418 |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | ACTIVE | receber | `ReceivableService` | — | — | [OBS] `ReceivableService.ts:287` |
| ACTIVE | CANCELLED | estornar | repo (CAS) | `status='ACTIVE'`; idempotente | saldo na mesma tx | [OBS] `ReceivableRepository.ts:237-238`; `ReceivableService.ts:437`, `:462`, `:822` |

- **Complexidade:** intencional.

## SM-05 CollectionCharge (cobrança no provedor)

- **Camada:** Prisma + integração externa (Mercado Pago) + webhook + varredura.
- **Fonte:** `CollectionCharge.status` (schema:3279); `COLLECTION_CHARGE_STATUSES` [OBS ✔] `S/.../models/CollectionCharge.model.ts:16`.
- **Duplicidade intencional:** `providerStatus` cru do provedor (schema:3277, "cru (M6)") [OBS ✔]. Tela: `M/lib/services/collectionCharges.service.ts:107-110`,
  `M/features/accounting/components/CollectionChargeParts.tsx:17`, `:29`, `ChargeReceivableModal.tsx:217` [OBS].

| Estado | Significado | Evidência |
|---|---|---|
| CREATING | gravada, ainda não aceita pelo provedor | [OBS ✔] `CollectionCharge.model.ts:16` |
| PENDING | aceita, aguardando pagamento | idem |
| PAID, PARTIALLY_REFUNDED, REFUNDED, CHARGED_BACK | desfechos de pagamento | idem |
| EXPIRED, CANCELLED, FAILED | desfechos sem pagamento | idem |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | CREATING | cobrar | `CollectionChargeService` | conta `ACTIVE` | — | [OBS] `CollectionChargeService.ts:171`, `:182`, `:259` |
| CREATING | PENDING | provedor aceitou | service + repo CAS | `status=from` | auditoria from/to | [OBS] `:429`, `:440-441`; repo `CollectionChargeRepository.ts:107` |
| CREATING | FAILED | provedor recusou | service (CAS) | `CREATING` | `failReason` | [OBS] `:415` |
| CREATING | EXPIRED | varredura: venceu antes de enviar | service (CAS) | `expiresAt <= now` | — | [OBS ✔] `:304-306`; [OBS] `:384` |
| CREATING | CREATING (reenvio) | varredura | service | `expiresAt > now` | reenvio ao provedor | [OBS ✔] `:307-308` |
| PENDING | CANCELLED | cancelar | service | `status==='PENDING' and providerRef` | auditoria | [OBS] `:203`, `:222`, `:228`, `:237` |
| PENDING e outros | PAID / REFUNDED / PARTIALLY_REFUNDED / CHARGED_BACK / EXPIRED / CANCELLED | webhook ou poll | service | ignora em CREATING; PAID não volta de REFUNDED; não volta a PENDING | `paidAt` no primeiro PAID | [OBS] `:468`, `:474`, `:482`, `:492`; [INF] pares exatos dependem do mapeador do provedor |

- **Erro/timeout/retry/cancelamento:** existe. Varredura de `CREATING` com reenvio e expiração [OBS ✔] `:295-310`; fila `OR [PENDING, CREATING antigo]`
  [OBS] repo `:95`; scheduler `CollectionChargePollScheduler` [OBS] (coleta B, `S/jobs/CollectionChargePollScheduler.ts:42-45`, `:80-82`).
  Efeito cruzado: credencial recusada leva a `PaymentAccount` para `CREDENTIAL_INVALID` [OBS] `:536-537`.
- **Persistência:** CAS genérico `casStatus(id, from, …)`. **Complexidade:** intencional (provedor externo); o grafo só existe espalhado
  em guardas do webhook, e isso é acidental.

## SM-06 PaymentAccount (conta do provedor de cobrança)

- **Fonte:** `PaymentAccount.status` (schema:3244); `PAYMENT_ACCOUNT_STATUSES` [OBS] `S/.../models/PaymentAccount.model.ts:20`;
  `PAYMENT_ACCOUNT_PATCH_STATUSES` [OBS] `:24`. Grafo em prosa + `PATCH_TARGETS` (PRE-ADR §1.1). Tela: `PaymentProviderPanel.tsx:23`, `:30`, `:377` [OBS].

| Estado | Significado | Evidência |
|---|---|---|
| DRAFT | criada, sem credencial validada | [OBS] `PaymentAccountService.ts:98` |
| ACTIVE | uma por provedor | [OBS] `:128` (`assertNoOtherActive`) |
| CREDENTIAL_INVALID | provedor recusou a credencial | [OBS] `CollectionChargeService.ts:537` |
| DISABLED | desligada pelo operador | [OBS] `PaymentAccountService.ts:119-121` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | DRAFT | cadastrar | `PaymentAccountService` | — | — | [OBS] `:98` |
| ? (DRAFT, CREDENTIAL_INVALID) | ACTIVE | ativar / validar credencial | `PaymentAccountService` | nenhuma outra ACTIVE; origem não confirmada | auditoria from/to | [OBS] `:128`, `:165`, `:171-172`; origem: não localizado |
| ACTIVE | DISABLED; DISABLED → ACTIVE | PATCH | `PaymentAccountService` | par permitido; mesmo status = 409 | — | [OBS] `:119-121` |
| ACTIVE | CREDENTIAL_INVALID | cobrança recusada por credencial | `CollectionChargeService` | releitura `status === 'ACTIVE'` | — | [OBS] `CollectionChargeService.ts:536-537` |

- **Persistência:** o repositório faz `update` genérico, sem CAS de status [OBS] `PaymentAccountRepository.ts:73`; a guarda é a leitura prévia no serviço.
- **Complexidade:** intencional; a falta de CAS é acidental (F-06.1).

## SM-07 BankSettlementItem (baixa por extrato)

- **Fonte:** `BankSettlementItem.status` (schema:2520); `BANK_SETTLEMENT_STATUSES` [OBS] `S/.../models/BankSettlement.model.ts:26`.
  Tela: `BankSettlementPanel.tsx:27` (TONE), `:38-39` (`FAILED || CONFIRMING` → retry), `:239` (STALE) [OBS].

| Estado | Significado | Evidência |
|---|---|---|
| PENDING | sugestão de baixa | [OBS] repo `BankSettlementRepository.ts:38` |
| CONFIRMING | confirmação em voo (etapas idempotentes) | [OBS] `BankSettlementService.ts:594` |
| CONFIRMED | baixa efetivada | [OBS] `:547` |
| FAILED | etapa falhou (`failedStep`) | [OBS] `:576` |
| REJECTED | recusada pelo operador | [OBS] `:214-220` |
| STALE | a linha do extrato deixou de estar livre | [OBS] `:176`, `:186` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) ou REJECTED/STALE | PENDING | sugerir | service | reaproveita item REJECTED/STALE | — | [OBS] `:214-224` |
| PENDING | CONFIRMING / REJECTED | confirmar / recusar | repo CAS genérico | `status=from` | — | [OBS] repo `:113-114`; sítio de chamada não reaberto |
| PENDING | STALE | linha sumiu ou não está UNMATCHED | service | `!line or line.status !== 'UNMATCHED'` | — | [OBS] `:176`, `:186` |
| CONFIRMING | CONFIRMED | etapas concluídas | service, em tx | linha `MATCHED` | `reason=null`, `failedStep=null` | [OBS] `:538`, `:547`, `:594` |
| CONFIRMING | FAILED | etapa falhou | service, em tx | guarda não lida | `failedStep`, `reason` | [OBS] `:576` |
| FAILED, CONFIRMING preso | CONFIRMING | retry | `retry()` + `claimStaleConfirming` | `updatedAt < olderThan` | pula etapas feitas | [OBS] `:404`, `:410`, `:436`; [OBS ✔] repo `:119-123` |

- **Erro/timeout/retry:** existe (retry manual e retomada do CONFIRMING preso). **Complexidade:** intencional (saga idempotente).

## SM-08 BankStatementLine (linha de extrato)

- **Fonte:** `BankStatementLine.status` (schema:1087, default UNMATCHED); tipo `BankStatementLineStatus` [OBS] `S/.../models/Reconciliation.model.ts:11`.

| Estado | Significado | Evidência |
|---|---|---|
| UNMATCHED | livre; é o cursor da conciliação | [OBS] `ReconciliationService.ts:285` |
| MATCHED | conciliada | [OBS] repo `ReconciliationRepository.ts:490` |
| IGNORED | descartada pelo operador | [OBS] `ReconciliationService.ts:417` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (import) | UNMATCHED | importar extrato | repo | — | — | [OBS] repo `:441` |
| UNMATCHED | MATCHED / IGNORED; MATCHED → UNMATCHED | conciliar / ignorar / desfazer | repo CAS `fromStatus → toStatus` | releitura `freshLine.status` | lançamento Posted ↔ Reconciled (SM-16) | [OBS] repo `:245-246`; service `:366`, `:482`, `:583`, `:698-699`; [INF] IGNORED só chega por parâmetro do CAS genérico, literal de escrita não localizado |

- **Complexidade:** intencional.

## SM-09 FiscalDocument (DF-e: NF-e, NFC-e, NFS-e)

- **Camada:** Prisma + porta do emissor (SEFAZ/ADN) + jobs de poll e contingência.
- **Fonte:** `FiscalDocument.status` (schema:2358); `FISCAL_DOCUMENT_STATUSES` com 9 estados [OBS ✔] `S/.../repositories/IFiscalDocumentRepository.ts:18-28`.
  Tabela parcial `VALID_RESULT_TRANSITIONS` (só os resultados da porta) [OBS ✔] `S/.../services/FiscalDocumentLifecycleService.ts:66-74`.
- **Duplicidade:** o comentário do schema lista 7 estados e omite `PENDING_SIGNATURE` e `CONTINGENCY` [OBS ✔] schema:2358.
  `FiscalDocumentAttempt.resultStatus` (schema:2454) repete o resultado da porta por tentativa [OBS] repo `FiscalDocumentRepository.ts:252`.
  Tela: `FiscalDocumentsSection.tsx:25` (TONE), `:34` (`AUTHORIZED || AUTHORIZED_DIVERGENT`), `dfeLabels.ts:8` [OBS].

| Estado | Significado | Evidência |
|---|---|---|
| SENT | gravado/enviado, sem resultado | [OBS] repo `:216` |
| PENDING_SIGNATURE | sessão do PSC vencida, não foi ao fisco | [OBS ✔] `S/.../services/dfeEnvio.ts:50-54` |
| CONTINGENCY | NFC-e offline (tpEmis 9) | [OBS ✔] `dfeEnvio.ts:60-64` |
| PROCESSING | fisco recebeu, sem decisão | [OBS] Lifecycle `:1426` |
| AUTHORIZED / AUTHORIZED_DIVERGENT | autorizado / releitura divergente (F-MAN-2 c) | [OBS] Lifecycle `:1670`; schema:2358 |
| REJECTED | recusado | [OBS] Lifecycle `:1435` |
| CANCEL_ANALYSIS | pedido de análise fiscal do cancelamento pendente (X11 PR-3) | [OBS] Lifecycle `:918-922` |
| CANCELLED | cancelado | [OBS ✔] Lifecycle `:881-887` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | SENT / PENDING_SIGNATURE / CONTINGENCY | emitir | `FiscalDocumentEmissionService` | — | tentativa nº 1 | [OBS] repo `:207-222`; Emission `:506` |
| SENT | PENDING_SIGNATURE | PSC vencida | `dfeEnvio` | `whenStatusIn ['SENT']` | `errorsJson` | [OBS ✔] `dfeEnvio.ts:50-54` |
| SENT | CONTINGENCY | falha de comunicação, NFC-e | `dfeEnvio`, `NfceContingenciaService` | `whenStatusIn ['SENT']` | QR gerado no tick | [OBS ✔] `dfeEnvio.ts:60-64`; [OBS] Nfce `:152-155` |
| SENT | SENT | emissão falhou | `dfeEnvio` | **sem** `whenStatusIn` | `errorsJson`; "sem tentativa automática" | [OBS ✔] `dfeEnvio.ts:80-81` |
| PENDING_SIGNATURE | SENT | reenvio após reautorizar | Lifecycle | `doc.status === 'PENDING_SIGNATURE'` | `attemptNo+1` | [OBS] `:557`, `:605-609`, `:634` |
| SENT, PROCESSING | PROCESSING / REJECTED / AUTHORIZED | resultado da porta | Lifecycle `applyResult` | `guardaDoResultado(doc)`; `VALID_RESULT_TRANSITIONS` | `resultStatus` da tentativa | [OBS] `:1408`, `:1419-1426`, `:1435`, `:1670`; [OBS ✔] `:66-74` |
| AUTHORIZED* | AUTHORIZED* + `cancelRequestedAt` | pedido de cancelamento em voo | Lifecycle | `whenStatusIn AUTHORIZED_STATUSES` | marca/desmarca o pedido | [OBS ✔] `:851`, `:977` |
| AUTHORIZED* | CANCELLED | fisco confirmou o cancelamento | Lifecycle | **sem** `whenStatusIn` na chamada | `cancelledAt`, renomeia `saleKey` | [OBS ✔] `:881-887` |
| AUTHORIZED* | CANCEL_ANALYSIS | pedido de análise registrado | Lifecycle | guarda não reaberta | grava `statusAntesAnalise` | [OBS] `:918-922` |
| CANCEL_ANALYSIS | `statusAntesAnalise` / CANCELLED | análise indeferida / deferida | Lifecycle | `statusAntesAnalise` | — | [OBS] `:948-950` |
| AUTHORIZED* | CANCELLED | substituição (e105102) | Lifecycle | bloqueada em CANCEL_ANALYSIS | `cancelEvento` | [OBS] `:1478-1486`; Emission `:685` |
| AUTHORIZED | AUTHORIZED_DIVERGENT | releitura divergente | não localizado | — | — | escrita não localizada |
| CANCELLED | — (terminal) | | | anexo do evento grava `whenStatusIn ['CANCELLED']` | | [OBS ✔] `:1225` |

- **Erro/timeout/retry:** existe. `listPending` (SENT/PROCESSING com `updatedAt` antigo) [OBS] repo `:127`, chamado em Lifecycle `:318`; `listParaEventos` [OBS] repo `:132`;
  contingência no `tick` [OBS] Nfce `:195-208`; scheduler `DfePollScheduler` [OBS] `S/jobs/DfePollScheduler.ts:64-67`, `:142-144`. O `SENT` com erro de
  emissão não tem tentativa automática [OBS ✔] `dfeEnvio.ts:80`.
- **Persistência:** `transition()` só faz CAS quando recebe `whenStatusIn`; sem ele, grava às cegas e só checa `count === 1` [OBS] repo `:235-248`.
- **Complexidade:** intencional (o fisco impõe o grafo); a tabela parcial e o CAS opcional são acidentais.

## SM-10 FiscalDocumentPendingAttachment (fila de anexo XML/PDF)

- **Fonte:** schema:2425; `PENDING_ATTACHMENT_STATUSES` [OBS ✔] `S/.../dtos/FiscalDocumentPendingAttachmentDto.ts:9`.

| Estado | Significado | Evidência |
|---|---|---|
| PENDING | aguardando gravar o anexo | [OBS] repo `FiscalDocumentRepository.ts:321` |
| DONE | gravado (zera bytes e erro) | [OBS] repo `:344` |
| FAILED | desistiu | [OBS] Lifecycle `:1727` |
| DISCARDED | declarado; **escrita não localizada** | [OBS ✔] grep: só `Dto.ts:9` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PENDING | autorização sem anexo | repo | — | — | [OBS] `:321` |
| PENDING | PENDING (`nextAttemptAt`) | falha retentável | Lifecycle | — | `attempts`, `lastError` | [OBS] `:1736` |
| PENDING | FAILED | falha final | Lifecycle | condição não lida | `lastError` | [OBS] `:1727` |
| PENDING | DONE | gravou | repo | guarda de `where` não lida | zera bytes | [OBS] `:344` |
| FAILED, DONE | — | | | | | saída de FAILED não localizada |

- **Retry:** existe (fila `status='PENDING' and nextAttemptAt <= now`) [OBS] repo `:331`. **Complexidade:** intencional; DISCARDED é resíduo.

## SM-11 FiscalNumberVoid (inutilização de numeração)

- **Fonte:** schema:2491; `FISCAL_NUMBER_VOID_STATUSES` [OBS] `S/.../repositories/IFiscalNumberVoidRepository.ts:5`;
  `OCCUPYING_VOID_STATUSES = ['REQUESTED','HOMOLOGATED']` [OBS ✔] `:9`.

| Estado | Significado | Evidência |
|---|---|---|
| REQUESTED | pedido gravado; ocupa a faixa | [OBS ✔] `IFiscalNumberVoidRepository.ts:9` |
| HOMOLOGATED | fisco homologou | [OBS ✔] `FiscalNumberVoidService.ts:165-173` |
| REJECTED | fisco recusou, ou PSC vencida antes do envio | [OBS ✔] `:146-150` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | REQUESTED | pedir inutilização | service, em tx | faixa sem documento e sem pedido REQUESTED/HOMOLOGATED sobreposto | — | [OBS ✔] `:119-126` |
| REQUESTED | REJECTED | PSC vencida | service | — | `errorsJson` | [OBS ✔] `:146-150` |
| REQUESTED | REQUESTED | porta falhou / fisco PROCESSING | service | — | `errorsJson` | [OBS ✔] `:152-163` |
| REQUESTED | HOMOLOGATED / REJECTED | resultado do fisco | service, em tx | — | — | [OBS ✔] `:165-170` |
| REQUESTED | (saída posterior) | reconsulta, cancelamento | **não localizado** | — | — | grep em `S/jobs` e service sem achado |

- **Erro/timeout/retry:** **não existe** para REQUESTED. A falha da porta "fica REQUESTED" [OBS ✔] `:153-155`, e nenhum código lê REQUESTED para reconsultar.
  Enquanto isso a faixa bloqueia novo pedido [OBS ✔] `:119-124` e emissão com aqueles números [OBS] Lifecycle `:697`, `:709`.
- **Persistência:** `applyResult` sem CAS de status [OBS ✔] repo `FiscalNumberVoidRepository.ts:31`.
- **Complexidade:** intencional no desenho (o fisco é a autoridade); o beco sem saída é acidental (F-11.1).

## SM-12 NfceContingenciaOrfa (NFC-e órfã de contingência)

- **Fonte:** schema:3859 (comentário); **sem constante** de vocabulário [OBS].

| Estado | Significado | Evidência |
|---|---|---|
| PENDING | órfã em tratamento | [OBS] repo `NfceContingenciaRepository.ts:36` |
| CANCELLED_SUBST | cancelada por substituição | [OBS] service `NfceContingenciaService.ts:359` |
| VOID_REQUESTED | inutilização pedida (SM-11) | [OBS] `:378` |
| FAILED | desistiu (gera alerta) | [OBS] `:406`, `:414` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PENDING | órfã detectada | repo | — | — | [OBS] `:36` |
| PENDING | PENDING | rodízio (vai ao fim da fila) | `tick` | — | `tentativas+1`, `ultimoErro` | [OBS] `:334-354` |
| PENDING | CANCELLED_SUBST | substituta cancelada | `tick` | `r.status === 'CANCELLED'` | — | [OBS] `:358-359` |
| PENDING | VOID_REQUESTED | inutilização pedida | `tick` | pedido não REJECTED | `voidId` | [OBS] `:374`, `:378` |
| PENDING | FAILED | falha final | `tick` | guarda não lida | alerta | [OBS] `:406`, `:414` |

- **Retry:** existe, rodízio sem teto de tentativas (desenho de fila com alerta, ver memória "fila de job com teto") [OBS] `:334-354`.
- **Persistência:** `updateOrfa` sem CAS [OBS ✔] repo `:52-53`; o lock do scheduler é por processo (SM-45). **Complexidade:** intencional.

## SM-13 ReinfBatch (lote EFD-Reinf)

- **Fonte:** schema:3390 (comentário); enum no DTO [OBS ✔] `S/.../dtos/ReinfDto.ts:39`.

| Estado | Significado | Evidência |
|---|---|---|
| GERADO | lote montado | [OBS ✔] repo `ReinfBatchRepository.ts:8` |
| TRANSMITIDO, ACEITO, REJEITADO | ciclo de transmissão | **escrita não localizada**; lido em `ReinfService.ts:405` [OBS ✔] |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | GERADO | gerar lote | repo | — | — | [OBS ✔] `:8` |
| GERADO | TRANSMITIDO / ACEITO / REJEITADO | transmitir / consultar | não localizado | — | — | só `create` e `findMany/findFirst` no repo [OBS ✔]; porta `consultar` e `statusDoLoteNaConsulta` sem chamador [OBS ✔] `S/lib/reinf.ts:131`, `:138` |

- **Erro/timeout/retry:** não existe. **Complexidade:** acidental no estado atual: 3 estados declarados, inalcançáveis, com ramo de leitura vivo (F-13.1).

## SM-14 TaxWithholding (retenção na fonte)

- **Fonte:** schema:2101; sem constante [OBS].

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | ACTIVE | reter | repo, em tx | — | — | [OBS] `TaxWithholdingRepository.ts:16` |
| ACTIVE | REVERSED | estornar retenção | repo (CAS em lote) | `status='ACTIVE'` | — | [OBS] `:41` |
| ACTIVE | ACTIVE (troca de título) | diferimento | repo | `status='ACTIVE'` | `taxPayableId` novo | [OBS] `:50` |

- **Complexidade:** intencional, mínima.

## SM-15 ReceitaFiscalRecebimento (recebimento-base do DAS por caixa)

- **Fonte:** schema:3533 (default ACTIVE); sem constante.

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | ACTIVE | `sale.settled` (ponte de sync) | `ReceitaFiscalRecebimentoService` | ausente (`createIfAbsent`) | — | [OBS ✔] `S/.../services/ReceitaFiscalRecebimentoService.ts:48`; ponte `S/.../sync/bridges/ReceitaFiscalRecebimentoBridge.ts:55` |
| ACTIVE | REVERTED | estorno da venda paga | repo `markReverted` | `status='ACTIVE'` | `diaEstorno` | [OBS ✔] `ReceitaFiscalRecebimentoRepository.ts:22-28`; service `:59-60` |

- **Persistência:** `markReverted` usa `prisma` direto e não aceita `tx` [OBS ✔]; o único chamador é a ponte de sync, sem tx externa [OBS ✔]. **Complexidade:** intencional.

## SM-16 JournalEntry (lançamento contábil)

- **Fonte:** `JournalEntry.status` (schema:840); sem constante dos 5 estados no server. `LEDGER_STATUSES = ['Posted','Reconciled','Reversed']`
  (subconjunto, sem `as const`) [OBS ✔] `S/features/accounting/models/ledgerStatus.ts:18`. Tela: tipo `JournalEntryStatus` [OBS] `M/lib/services/accounting.service.ts:96`;
  `JournalEntriesPanel.tsx:33`, `:50`, `:57`, `:164` [OBS]; `EntryApprovalsPanel.tsx:254` [OBS].

| Estado | Significado | Evidência |
|---|---|---|
| Draft | rascunho de aprovação | [OBS] `EntryApprovalService.ts:94` |
| PendingApproval | enviado ao aprovador | [OBS] `EntryApprovalService.ts:224` |
| Posted | no razão | [OBS] `PostingService.ts:407`, `:677` |
| Reconciled | conciliado com extrato | [OBS ✔] `ReconciliationRepository.ts:412-418` |
| Reversed | estornado (terminal) | [OBS ✔] `PostingService.ts:716` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | Posted / Draft | postar / rascunhar | `PostingService`, `EntryApprovalService` | período OPEN | partidas | [OBS] `PostingService.ts:131`, `:148`, `:407`, `:677`; `EntryApprovalService.ts:94` |
| Draft | PendingApproval / Posted; PendingApproval → Posted / Draft | aprovar, rejeitar | `EntryApprovalService` (CAS) | `!== 'Draft'`, `!== 'PendingApproval'` lançam | — | [OBS] `:130`, `:138`, `:175`, `:189`, `:224`, `:292`, `:339`, `:345`; repo `JournalEntryRepository.ts:144-148`, `:232-238` |
| Posted ↔ Reconciled | | conciliar / desfazer | `ReconciliationRepository` (CAS) | `status=fromStatus` | linha do extrato (SM-08) | [OBS ✔] `ReconciliationRepository.ts:412-418` |
| Posted | Reversed | estornar | `PostingService.reverseEntry` | `!== 'Reconciled'`, `=== 'Posted'`, **lidos fora da tx** | lançamento espelho, libera chave de idempotência | [OBS ✔] `PostingService.ts:592`, `:620-626`, `:648`, `:716`; `setStatus` sem status no `where` [OBS ✔] `JournalEntryRepository.ts:117-122` |
| Reversed | — (terminal) | | | | | [OBS ✔] `PostingService.ts:620-626` |

- **Erro/timeout/retry:** não existe (síncrono). Idempotência do estorno por `findBySource` [OBS ✔] `:609-615`.
- **Complexidade:** intencional; a guarda fora da tx no estorno é acidental (F-16.1).

## SM-17 AccountingPeriod (período contábil)

- **Fonte:** coluna `AccountingPeriod.status` **armazenada** (o PRE-ADR §1.1 a classifica como "sem coluna, derivado", e a leitura desmente; ver F-17.2).
  Grafo em prosa [OBS ✔] `S/features/accounting/services/PeriodService.ts:12-22`. Tipo `PeriodStatus` na tela [OBS] `M/lib/services/accounting.service.ts:243`;
  `PERIOD_CHIP` local [OBS] `M/features/accounting/components/PeriodsPanel.tsx:13`.

| Estado | Significado | Evidência |
|---|---|---|
| FUTURE | mês semeado, ainda não aberto | [OBS] repo `AccountingPeriodRepository.ts:42` |
| OPEN | aceita lançamento | [OBS] `PostingService.ts:131` |
| SOFT_CLOSED | fechado, reabrível | [OBS ✔] `PeriodService.ts:17-19` |
| HARD_CLOSED | terminal | [OBS ✔] `PeriodService.ts:20` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (semente) | FUTURE | criar exercício | repo | — | 12 meses | [OBS] repo `:42` |
| FUTURE, SOFT_CLOSED | OPEN | abrir / reabrir | `PeriodService` (CAS, tx) | `=== 'FUTURE' or 'SOFT_CLOSED'`; reabrir só de SOFT_CLOSED | linha `AccountingPeriodTransition` na tx | [OBS] `:69`, `:81`, `:168`, `:173`, `:183`; [OBS ✔] `:22` |
| OPEN | SOFT_CLOSED | fechar | idem | `=== 'OPEN'` | idem | [OBS] `:106`, `:113` |
| OPEN, SOFT_CLOSED | HARD_CLOSED | fechar em definitivo | idem | `in [OPEN, SOFT_CLOSED]` | idem | [OBS] `:138`, `:145` |

- **Persistência:** CAS `where status=fromStatus`, 0 linhas = "recarregue" [OBS] repo `:70-79`. **Complexidade:** intencional; o grafo só em prosa é acidental (F-17.1).

---

# Parte B: backend Prisma, contábil, governança, kits, IA e jobs

## SM-18 AccountingDataExchangeJob (import/export SPED, ECF, Reinf, planilhas)

- **Fonte:** schema:935 (comentário, 8 estados); união TS [OBS ✔] `S/features/accounting/models/DataExchange.model.ts:58-60` (inclui `UPLOADED`, `COMMITTING`).
  Tela: `DeliveryPanel.tsx:327` (`status: 'EXPORTED'`), `ImportExportPanel.tsx:44` (`'FAILED'`), `ReviewPanel.tsx:54` [OBS].

| Estado | Significado | Evidência |
|---|---|---|
| UPLOADED, COMMITTING | declarados; **escrita não localizada** | [OBS ✔] grep: só `DataExchange.model.ts:58`, `:60` |
| VALIDATED | import validado | [OBS] `DataExchangeImportService.ts:169` |
| PROCESSING | export em geração | [OBS] `DataExchangeExportService.ts:535` |
| COMMITTED / PARTIAL / FAILED | desfecho do import | [OBS] `DataExchangeImportService.ts:262` |
| EXPORTED / FAILED | desfecho do export (só EXPORTED depois que o arquivo existe) | [OBS] `DataExchangeExportService.ts:560`, `:578`, `:602` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | VALIDATED | subir e validar import | `DataExchangeImportService` | — | linhas VALID/INVALID (SM-19) | [OBS] `:169`; repo `DataExchangeRepository.ts:30` |
| VALIDATED | COMMITTED / PARTIAL / FAILED | efetivar | `DataExchangeImportService` | COMMITTED = idempotente | — | [OBS] `:218`, `:262`, `:267` |
| (criação) | PROCESSING | gerar export | 5 geradores | — | — | [OBS] `DataExchangeExportService.ts:535`; `ReinfService.ts:223`; `SpedGenerationService.ts:203`; `SpedEcfGenerationService.ts:241`; `SpedEcfRealGenerationService.ts:512` |
| PROCESSING | EXPORTED / FAILED | arquivo gravado / erro | os mesmos 5 | — | `storageKey` | [OBS] `DataExchangeExportService.ts:560`, `:578`, `:602`; `ReinfService.ts:239`, `:267`, `:281`; `SpedGenerationService.ts:266`, `:330`; `SpedEcfGenerationService.ts:282`, `:300`, `:347`; `SpedEcfRealGenerationService.ts:552`, `:570`, `:614` |

- **Erro/timeout/retry:** um job que morra em `PROCESSING` (queda do processo) não tem varredura nem timeout: não localizado. Consumidores exigem EXPORTED
  [OBS] `AccountingDeliveryService.ts:379`, `:442`; `AccountingReviewService.ts:555`.
- **Complexidade:** intencional por tipo; a sequência PROCESSING→EXPORTED|FAILED reescrita em 5 serviços é acidental (F-18.2).

## SM-19 AccountingDataExchangeRow (linha de import)

- **Fonte:** schema:1002; `ROW_STATUSES` [OBS] `DataExchange.model.ts:136`.

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | VALID / INVALID | validar | repo (lote) | — | — | [OBS] `DataExchangeRepository.ts:140`; `dataExchangeValidators.ts:164`, `:178` |
| VALID | COMMITTED / SKIPPED | efetivar | `DataExchangeImportService` | `=== 'VALID'`; sem CAS ("sem guarda vista") | `ACCOUNT_EXISTS` no SKIPPED | [OBS] `:159`, `:231`, `:239`, `:316`, `:370` |

- **Complexidade:** intencional; a idempotência é do job (SM-18), não da linha.

## SM-20 AccountingBinding (vínculo contábil do kit)

- **Fonte:** schema:1637; `ACCOUNTING_BINDING_STATUSES` [OBS ✔] `S/features/accountingBinding/models/accountingBindingStatus.ts:16` (máquina em prosa no mesmo arquivo, PRE-ADR §1.1).

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | Draft | compilar versão | `BindingActivationService` | — | — | [OBS] `:154`, `:163` |
| Draft | Active | ativar | `BindingActivationService` | escrita não reaberta | supersede da anterior | [INF] pela regra "linha nova" do PRE-ADR; linha não localizada |
| Active | Superseded | nova versão ativada | repo (`where status='Active'`) | `status='Active'` | — | [OBS] `AccountingBindingRepository.ts:70-71` |

- **Complexidade:** intencional (versão imutável, linha nova por mudança).

## SM-21 KitInstallation (instalação do kit setorial)

- **Fonte:** schema:1659; tipo em `S/features/sectorKits/models/kitInstallTypes.ts` [OBS] (linha não capturada). Tela: `AccountingKitTab.tsx:173`, `:247`, `:255` [OBS].

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) ou FAILED/INSTALLING | INSTALLING | instalar | repo `upsertInstalling` | um kit por unidade; INSTALLED devolve idempotente; **sem CAS de status** | `steps` | [OBS ✔] `KitInstallationRepository.ts:20-30`; [OBS ✔] `KitInstallService.ts:160-175` |
| INSTALLING | INSTALLED / FAILED | concluir | `KitInstallService` → repo `finish` | `where {id}` sem status | — | [OBS] `KitInstallService.ts:201`, `:214`; repo `:60` |

- **Erro/retry:** retry manual (reinstalar a partir de FAILED ou INSTALLING órfão) [OBS ✔] `KitInstallService.ts:170-175`. Varredura de INSTALLING órfão: não localizado.
- **Complexidade:** intencional.

## SM-22 KitUpgradeRun (status e mode)

- **Fonte:** schema:1706-1707; `KIT_UPGRADE_MODES` [OBS] `kitUpgradeTypes.ts:27`; `KIT_UPGRADE_RUN_STATUSES` [OBS ✔] `:31`.
- **Combinação de campos:** `mode` (DRY_RUN | APPLY) × `status`. DRY_RUN termina sempre PLANNED [OBS] `KitUpgradeService.ts:157-158`.

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PLANNED (DRY_RUN) | simular | `KitUpgradeService` | instalação INSTALLED, versão nova | relatório | [OBS] `:137`, `:145`, `:157-158` |
| (criação) | PLANNED (APPLY) → APPLIED / FAILED | aplicar | `KitUpgradeService` | binding compilado Active | — | [OBS] `:165`, `:269`, `:280`, `:310`, `:315` |
| — | PARTIAL | declarado; **nunca escrito** | — | — | — | [OBS ✔] `KitUpgradeService.ts:66`, `:318` (o tipo de retorno exclui PARTIAL) |

- **Complexidade:** intencional; PARTIAL é resíduo (F-22.1).

## SM-23 KitUpgradePending (pendência de upgrade)

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | OPEN | upgrade com conflito | repo | — | — | [OBS] `KitUpgradeRepository.ts:45`; `KIT_PENDING_STATUSES` `kitUpgradeTypes.ts:34` |
| OPEN | ACCEPTED / REJECTED | operador decide | `KitPendingService` + repo CAS | `status='OPEN'`, relido na tx | `motivo` | [OBS] `KitPendingService.ts:117`, `:130`; repo `:69-73` |

- Tela: `AccountingKitTab.tsx:358` [OBS]. **Complexidade:** intencional, completa.

## SM-24 ProfitDistributionEvent e SM-25 InterestOnEquityCalculation (distribuição de lucro, JCP)

Mesma forma nas duas máquinas: PENDING_POST → POSTED → CANCELLED, com CAS dos dois lados.

| Máquina | De → Para | Pré-condição (CAS) | Evidência |
|---|---|---|---|
| SM-24 | (criação) → PENDING_POST | — | [OBS] `ProfitDistributionService.ts:203` |
| SM-24 | PENDING_POST → POSTED | `status='PENDING_POST' and entryId=null` | [OBS] `ProfitDistributionRepository.ts:45-46`; service `:243`, `:407`, `:423` |
| SM-24 | POSTED → CANCELLED | `status='POSTED'`, em tx | [OBS] repo `:58-59`; service `:268`, `:451` |
| SM-25 | (criação) → PENDING_POST | — | [OBS] `InterestOnEquityRepository.ts:77` |
| SM-25 | PENDING_POST → POSTED | `status='PENDING_POST' and entryId=null` | [OBS] repo `:107-108`; service `:337-357` |
| SM-25 | POSTED → CANCELLED | `status='POSTED'`, em tx | [OBS] repo `:123-124`; service `:231`, `:261`, `:407` |

- Sem constante de vocabulário em nenhuma das duas [OBS]. Sem retry/timeout. **Complexidade:** intencional.

## SM-26 FixedAsset (imobilizado)

- **Fonte:** schema:2702 ("ACC-016: comandos, nunca PATCH status"); `FIXED_ASSET_STATUSES` [OBS] `FixedAsset.model.ts:10`. Tela: `M/lib/services/fixedAssets.service.ts:36-37`,
  `FixedAssetsSection.tsx:40`, `:43`, `:331` [OBS].

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PENDING_ACTIVATION | cadastrar | repo | — | — | [OBS] repo `FixedAssetRepository.ts:14`; schema default |
| PENDING_ACTIVATION | ACTIVE | ativar | service → repo | `=== 'PENDING_ACTIVATION'` | — | [OBS] `FixedAssetService.ts:139`, `:206`; repo `:141` |
| ACTIVE, FULLY_DEPRECIATED | DISPOSED | baixar | repo CAS (status + `version`) | `in [ACTIVE, FULLY_DEPRECIATED]` | — | [OBS] repo `:161-164`; service `:190` |
| ACTIVE | FULLY_DEPRECIATED | depreciação total | repo `nextStatus` opcional | origem do valor não lida | — | [OBS] repo `:195`; [INF] provável caminho da depreciação |

- **Complexidade:** intencional (comandos, ACC-016).

## SM-27 AccountingDeliveryLog (entrega ao contador)

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | QUEUED | confirmar despacho | `AccountingDeliveryService` | revisão SIGNED_OFF, jobs EXPORTED, período não HARD_CLOSED | — | [OBS] `:291`, `:379`, `:442`, `:538` |
| QUEUED | SENT / FAILED | envio | service | SENT existente = idempotente | — | [OBS] `:225`, `:556` |
| FAILED | QUEUED/SENT | reenvio manual | service | `=== 'FAILED'` | — | [OBS] `:285` |

- `DELIVERY_STATUSES` [OBS] `AccountingDelivery.model.ts:19`. QUEUED preso: varredura não localizada. **Complexidade:** intencional.

## SM-28 AccountingReview (revisão do pacote)

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | OPEN | abrir revisão | `AccountingReviewService` | job EXPORTED | — | [OBS] `:165`, `:555` |
| OPEN | SIGNED_OFF | assinar | service | `=== OPEN` | auditoria | [OBS] `:430`, `:517` |
| OPEN | REJECTED | rejeitar | service | `=== OPEN` | `closeReason`, `closedAt`, evento | [OBS ✔] `:454-471` |

- `REVIEW_STATUSES` [OBS ✔] `ledgerStatus.ts:25`; terminais declarados [OBS ✔] `ledgerStatus.ts:22`. Tela: `ReviewDetailModal.tsx:138`, `ReviewPanel.tsx:127`, `:157`, `:184` [OBS].
- **Complexidade:** intencional.

## SM-29 AccountantAssignment (vínculo com o contador)

- `ASSIGNMENT_STATUSES` [OBS ✔] `ledgerStatus.ts:32`. Slots derivados (`pendingSlot`, `activeSlot`) dão a unicidade [OBS] repo `AccountantAssignmentRepository.ts:27`, `:81`.

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PENDING | convidar | repo | — | `pendingSlot` | [OBS] `:81` |
| PENDING / ACTIVE | ACTIVE / ENDED | aceitar, encerrar | repo CAS genérico `from → to` | `status=from`; 0 linhas = 409 `ASSIGNMENT_STATUS_CHANGED` | slots recalculados | [OBS] `:93`, `:96`; contrato `IAccountantAssignmentRepository.ts:37`; service `:185`; pares exatos: chamadas não reabertas |

- Tela: `AccountantAssignmentSection.tsx:19`, `:68` [OBS]. **Complexidade:** intencional; o grafo vive nos chamadores do CAS genérico.

## SM-30 AccountingPolicyVersion (versão de política contábil)

- `POLICY_VERSION_STATUSES` [OBS ✔] `ledgerStatus.ts:41`.

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PROPOSED | propor | `AccountingPolicyVersionService` | um PROPOSED por alvo (`pendingSlot`) | — | [OBS] service `:116`; repo `:36`, `:61` |
| PROPOSED | APPLIED | aprovar | `policyVersionApply` | CAS genérico | snapshot aplicado | [OBS] `policyVersionApply.ts:46`; repo `:73-74`, `:90` |
| PROPOSED | REJECTED / SUPERSEDED | rejeitar / PUT direto | CAS genérico | `status=from` | — | [OBS] repo `:73-74`; chamadas não localizadas; [OBS ✔] tela `useGovernedSave.ts:104` (comentário: o PUT marca a PROPOSED órfã SUPERSEDED) |

- Tela: `PolicyVersionsPanel.tsx:26`, `:33`, `:102`, `:108`, `:162`; `PolicyVersionDetailModal.tsx:107` [OBS]. **Complexidade:** intencional.

## SM-31 TaxAssessment, SM-32 ConsumptionTaxAssessment, SM-33 SimplesApuracao (apurações)

Mesma forma: CONFIRMED → SUPERSEDED por CAS quando se reapura; a nova linha nasce CONFIRMED.

| Máquina | Criação CONFIRMED | CONFIRMED → SUPERSEDED (CAS) |
|---|---|---|
| SM-31 | [OBS] `TaxAssessmentService.ts:532` | [OBS] `TaxAssessmentRepository.ts:31`, `:40`; contrato `ITaxAssessmentRepository.ts:57` |
| SM-32 | [OBS] `IbsCbsAssessmentService.ts:237`; `PisCofinsAssessmentService.ts:280` | [OBS] `ConsumptionTaxAssessmentRepository.ts:47-48`; guarda `IbsCbsAssessmentService.ts:278` |
| SM-33 | [OBS] `SimplesApuracaoRepository.ts:45` | [OBS] `SimplesApuracaoRepository.ts:40`, em tx |

- Sem constante de vocabulário (SM-31 tem tipo local [OBS] `TaxAssessmentService.ts:229`). **Complexidade:** intencional, mínima.

## SM-34 LegalParameter (parâmetro legal versionado)

| De | Para | Gatilho | Responsável | Pré-condição (CAS) | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | DRAFT | rascunhar | repo | — | — | [OBS] `LegalParameterRepository.ts:8` |
| DRAFT | PUBLISHED | publicar | repo | `status='DRAFT'` | `publishedAt`; cria `LegalParameterRecalcJob` (SM-35) | [OBS] `:31` |
| PUBLISHED | REVOKED | revogar | repo | `status='PUBLISHED'` | — | [OBS] `:36` |

- `LEGAL_PARAMETER_STATUS` [OBS] `S/features/legalParameters/models/legalParameter.ts:99`. **Complexidade:** intencional.

## SM-35 LegalParameterRecalcJob (fila de recálculo)

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PENDING | publicar parâmetro | repo, em tx | — | — | [OBS] `LegalParameterRecalcJobRepository.ts:13` |
| PENDING | DONE | recálculo ok | scheduler → repo CAS | `status='PENDING'` | `tentativas+1`, `processedAt` | [OBS] `:22-23` |
| PENDING | PENDING | recálculo falhou | idem | `status='PENDING'` | `ultimoErro`, `tentativas+1` | [OBS] `:36` |

- **Retry:** rodízio por `tentativas asc` [OBS] `:17`; sem teto (desenho de fila, alerta à parte); lock por processo [OBS] `S/jobs/LegalParamsRecalcScheduler.ts:51-54`.
- **Complexidade:** intencional.

## SM-36 TaxOptimizationSuggestion (sugestão de otimização tributária)

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PROPOSED | gerar sugestão | repo | um PROPOSED por slot | — | [OBS] `TaxOptimizationRepository.ts:91` |
| PROPOSED | ACCEPTED / REJECTED | decisão | CAS genérico | `status=from`; 0 linhas = 409 | `decision` | [OBS] repo `:102-103`; contrato `ITaxOptimizationRepository.ts:41`, `:66` |
| PROPOSED | EXPIRED | nova sugestão substitui a viva | service, em tx | `PROPOSED` | — | [OBS] `TaxOptimizationService.ts:192`, `:368`; gatilho do chamador não lido |

- `SUGGESTION_STATUSES` [OBS] `TaxOptimizationDto.ts:13`. **Complexidade:** intencional.

## SM-37 DimensionDefinition, SM-38 DimensionValue, SM-39 InventoryItem (ACTIVE ↔ ARCHIVED)

| Máquina | Vocabulário | Escritas | Guardas |
|---|---|---|---|
| SM-37 | `DIMENSION_STATUSES` [OBS] `Dimension.model.ts:13` | criação ACTIVE [OBS] `DimensionService.ts:175`; arquivar = ARCHIVED + `deletedAt` [OBS] contrato `IDimensionRepository.ts:38` | [OBS] `DimensionService.ts:107`, `:148`, `:160` |
| SM-38 | idem (compartilhado) | idem; valor arquivado mantém vínculo histórico (schema:1477) | [OBS] `DimensionService.ts:213`; `dimensionTagging.ts:41` |
| SM-39 | `INVENTORY_ITEM_STATUSES` [OBS] `Inventory.model.ts:20` | criação ACTIVE [OBS] `InventoryService.ts:562`; arquivar: linha não localizada | não localizado |

- **Combinação:** em SM-37, `status` e `deletedAt` mudam juntos no arquivamento [OBS] contrato `:38`, e por isso coexistem duas representações do mesmo fato
  [INF]. **Complexidade:** intencional.

## SM-40 ActionProposal (proposta de ação do agente de IA)

- **Camada:** chat/agente (`S/features/chat`) e teammates. **Fonte:** schema:416, `status @default("PENDING") // PENDING, EXECUTED, EXPIRED` [OBS ✔].
- **Contradição de vocabulário:** `EXECUTED` e `EXPIRED` nunca são escritos [OBS ✔] (grep em `S/features/chat` e `S/features/teammates` sem achado). O ciclo real
  é PENDING → linha apagada [OBS ✔] `LuminarisAgentService.ts:283-294`. O `status: 'PROPOSED'` em `LuminarisAgentService.ts:203`, `:233` é o **retorno da ferramenta**
  ao modelo, não uma escrita da proposta [OBS ✔].
- **Duplicidade:** `expiresAt` (schema:425) é gravado nas propostas de teammate [OBS ✔] `TeammateRunner.ts:271`, mas o reaper usa `createdAt < agora - 24 h`
  [OBS ✔] `ActionProposalRepository.ts:47-54`.

| Estado | Significado | Representação | Evidência |
|---|---|---|---|
| PENDING | aguarda confirmação do usuário | `'PENDING'` | [OBS ✔] `ActionProposalRepository.ts:15` |
| (apagada) | executada, ou velha demais | ausência da linha | [OBS ✔] `:34-38`, `:47-54` |
| EXECUTED / EXPIRED | só no comentário do schema | — | [OBS ✔] schema:416 |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PENDING | ferramenta `request_record_*` (chat) ou PROPOSTA (teammate) | `LuminarisAgentService`, `TeammateRunner` | permissão na tabela, registro existe | `expiresAt` (só teammate) | [OBS ✔] `LuminarisAgentService.ts:195-233`; `TeammateRunner.ts:258-273` |
| PENDING | (apagada) | usuário confirma | `ChatService` → `executeProposal` | só `findById` + dono; **sem** checar `status`, `expiresAt` nem `kind` | escrita na DynamicTable **antes** de apagar; apagar é best-effort | [OBS ✔] `ChatService.ts:169-171`; `LuminarisAgentService.ts:258-293` |
| PENDING (> 24 h) | (apagada) | outra proposta executada | `deleteOldProposals(24)` | `createdAt < cutoff and status='PENDING'` | — | [OBS ✔] `:291-292`; repo `:47-54` |

- **Erro/timeout/cancelamento:** a expiração por `expiresAt` não existe na execução [OBS ✔]; recusa explícita pelo usuário: não localizado no servidor
  (o descarte é só da tela, ver SM-58). Corrida: duas confirmações simultâneas passam pelo mesmo `findById` e as duas escrevem [INF] da ausência de CAS (F-40.2).
- **Complexidade:** acidental: o vocabulário declarado não é o ciclo real.

## SM-41 Teammate (agente persistente)

| Estado | Significado | Evidência |
|---|---|---|
| ACTIVE / PAUSED | ligado / pausado | [OBS ✔] schema:446; DTO `TeammatesDto.ts:53`; tipo `Teammate.model.ts:50` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| ACTIVE ↔ PAUSED | | PATCH | `TeammateService` → repo `update` | nenhuma lida | — | [OBS] repo `TeammateRepository.ts:26-36` |

- **Efeito de PAUSED:** nenhum leitor no servidor [OBS ✔] (grep de `ACTIVE|PAUSED|.status` em `S/features/teammates` fora de DTO/model só acha o mapeamento
  `TeammateRepository.ts:64`); `findLiveById` filtra só `deletedAt` [OBS ✔] `:21-23`. **Complexidade:** acidental no estado atual (estado sem efeito, F-41.1).

## SM-42 AgentTurn (turno do teammate)

| Estado | Significado | Evidência |
|---|---|---|
| PENDING | na fila | [OBS ✔] `AgentTurnRepository.ts:17` |
| RUNNING | reclamado (`attempts+1`) | [OBS ✔] `:18` |
| DONE / FAILED | desfecho | [OBS ✔] `TeammateRunner.ts:106-120`, `:166-169` |
| PAUSED | declarado; **nunca escrito** | [OBS ✔] `AgentTurn.model.ts:8`; grep sem escrita |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | PENDING | agendamento ou mensagem | **não localizado** (nenhum `agentTurn.create` fora de teste) | — | — | [OBS ✔] grep |
| PENDING | RUNNING | runner reclama | repo CAS, em tx | `status='PENDING'` | `attempts+1` | [OBS ✔] `AgentTurnRepository.ts:15-20`; `TeammateRunner.ts:101-102` |
| RUNNING | DONE / FAILED | fim do laço (até `MAX_TOOL_ROUNDS`) ou exceção | runner → repo `finish` | `where {id}`, **sem** status | tokens, `finishedAt`, proposta criada | [OBS ✔] `TeammateRunner.ts:106-169`; repo `:23-25` |

- **Timeout:** chamada ao LLM com prazo (`withDeadline`, `TIMEOUT`) [OBS] `S/lib/llm/LlmProvider.ts:82-88`; `AnthropicLlmProvider.ts:41`, `:49`; `GeminiLlmProvider.ts:39`, `:47`.
- **Retry/recuperação:** um RUNNING órfão (processo caiu entre o claim e o finish) não volta a PENDING: só se reclama PENDING [OBS ✔], e `attempts` não tem teto
  [OBS ✔] (grep). Varredura de RUNNING: não localizado. **Complexidade:** intencional no desenho; o órfão e o PAUSED são acidentais (F-42.1).

## SM-43 Pareamento do assinador local (DfeSigner: código + dispositivo)

- **Camada:** Prisma sem coluna `status`; o estado é derivado de campos de data [OBS] (grep de `status` em `DfeSignerRepository.ts`/`DfeSigner.model.ts` sem achado).
  Regras no cabeçalho [OBS] `S/features/accounting/services/DfeSignerService.ts:50-60`.

| Estado | Representação | Evidência |
|---|---|---|
| código pendente / consumido / expirado | `expiresAt`, consumo por CAS | [OBS] `:85`, `:97`, `:141` |
| dispositivo ativo / revogado | `revokeDevice(id, at)` | [OBS] `:238-243` |
| vínculo ativo / desvinculado | `desvincular(... 'revogado')`; um ativo por unidade | [OBS] `:221-227`, `:252` |

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| — | código pendente | gerar código | service | — | TTL | [OBS] `:85` |
| código pendente | consumido + vínculo ativo | pareamento do dispositivo | service, CAS em tx | código válido e não consumido | evento `DFE_SIGNER_PAIRED` | [OBS] `:141`, `:166`, `:173` |
| vínculo ativo | desvinculado; último vínculo → dispositivo revogado | revogar ou parear outro | service, em tx | — | evento `DFE_SIGNER_REVOKED`; token dá 401 | [OBS] `:221-252`, `:89` |

- **Complexidade:** intencional (estados de segurança por data; CAS no consumo).

## SM-44 Sessão e autenticação (server + front)

- **Server:** sessão = cookie `auth_token` + `tokenVersion`. Logout revoga incrementando a versão [OBS] `S/controllers/authUtilityController.ts:18-24`; `UserService.ts:331-332`;
  validação [OBS] `S/middleware/auth.ts:147`. Limite por IP/rota [OBS] `S/routes/auth.ts:14`, `:24`, `:28`. Bloqueio por conta, reset de senha e refresh token: não localizados.
- **Front:** `AuthContext` com `user` e `isLoading` [OBS] `M/lib/context/AuthContext.tsx:40-41`; checagem inicial com `AbortController` e corte de 8 s [OBS] `:56` (linha do `setTimeout`
  não impressa); 401 global por `SESSION_EXPIRED_EVENT` → `setUser(null)` [OBS] `:120`; login `:155`; logout limpa o estado **antes** do `fetch` de logout [OBS] `:159-164`, `:174`.

| Estado (front) | Representação | Evidência |
|---|---|---|
| verificando | `isLoading=true`, `user=null` | [OBS] `:40-41` |
| anônimo | `isLoading=false`, `user=null` | [OBS] `:68`, `:91`, `:98` |
| autenticado | `user` preenchido | [OBS] `:155` |
| expirado | evento → anônimo + cookie apagado | [OBS] `:120` |

- **Complexidade:** intencional, mínima.

## SM-45 Schedulers (`S/jobs/*Scheduler.ts`)

Família de fluxos assíncronos (piso e). Todos usam lock **por processo**, com a regra "teto = 1 réplica" (coleta B; comentário "ponytail").

| Scheduler | lock / `skipped` | timers | Estado que move |
|---|---|---|---|
| AccountingSyncScheduler | [OBS] `:90-96` | [OBS] `:201-203` | sync/reconcile do razão |
| CollectionChargePollScheduler | [OBS] `:42-45` | [OBS] `:80-82` | SM-05 |
| DfePollScheduler | [OBS] `:64-67` | [OBS] `:142-144` | SM-09, SM-12; alerta sem teto [OBS] `:55` |
| LegalParamsRecalcScheduler | [OBS] `:51-54` | [OBS] `:100-102` | SM-35 |
| MpReleaseReportScheduler | [OBS] `:43-46` | [OBS] `:81-83` | importa relatório de liberação |
| PtaxRateScheduler | [OBS] `:57-60` | [OBS] `:96-98` | cotação PTAX |
| VecOrphanSweepScheduler | [OBS] `:57-60` | [OBS] `:97-99` | órfãos do índice vetorial |

- **Retry/backoff/teto:** não localizado nos schedulers; o retry mora nas filas (SM-05, SM-07, SM-10, SM-12, SM-35). Lease distribuída: não existe (por desenho).
- **Complexidade:** intencional.

## SM-46 Entrevista de onboarding com IA (server + front)

- **Server:** estágios `GREETING`, `MATCHING_PRESET`, `AWAITING_CREATION_TYPE_CONFIRMATION`, `CUSTOMIZATION_IN_PROGRESS`, `CUSTOMIZATION_COMPLETED`, `DISCOVERING_BUSINESS`
  [OBS] `S/features/interview/InterviewService/InterviewService.ts:74`, `:81`, `:139`, `:143`, `:147`, `:167`, `:180`; config por estágio [OBS] `PromptConfig.ts:15`.
  Onde o estágio é persistido: não localizado.
- **Front:** `useAiInterview` com 18 `useState` [OBS] `M/features/interview/hooks/useAiInterview.ts:82-107`; `AbortController` no efeito [OBS] `:120`, `:141`; criação
  `isCreating`/`creationError` [OBS] `:158-159`, `:177-196`; erro classificado `retryable` [OBS] `:195`, `M/features/interview/setup/classifyCreationError.ts`; reset global [OBS] `:378-379`.
  Proposta de campo com ACK sensível [OBS] `M/features/interview/components/RightSidebar/AIChatMode.tsx:70`, `:87`, `:110-111`, `:143-152`, `:343`.

| Transição | Evidência |
|---|---|
| GREETING → MATCHING_PRESET → AWAITING_CREATION_TYPE_CONFIRMATION → CUSTOMIZATION_IN_PROGRESS → CUSTOMIZATION_COMPLETED; ramo DISCOVERING_BUSINESS decidido por IA | [OBS] `InterviewService.ts:74-180`, `:172`; [INF] a ordem é a do arquivo, o gatilho de cada avanço não foi reaberto |

- **Complexidade:** acidental no front (estágio como `string` cru e 18 flags); intencional no server.

---

# Parte C: DynamicTable (presets) e frontend

## SM-47 Motor de lifecycle da DynamicTable

- **Camada:** motor genérico. **Forma:** `ILifecycleRule { field; transitions: Record<string,string[]>; errorMessage? }` [OBS] `S/features/dynamicTables/models/DynamicTable.model.ts:135-142`,
  `lifecycle?: ILifecycleRule[]` [OBS] `:191`; DTO [OBS] `DynamicTable.dto.ts:139`, `:162`.
- **Aplicação:** `assertLifecycle` [OBS ✔] `S/features/dynamicTables/validation/GovernanceEngine.ts:81-98`. Sem mudança = nada a validar (`:87`); estado
  ausente do mapa = terminal (`:91-92`).
- **Quando roda:** só no update e só quando `!isSystem` [OBS ✔] `S/features/dynamicTables/services/DynamicTableService.ts:794-798`. A criação não passa por ele [OBS] `presets/README.md:518-520`.
  Os serviços que mudam status de preset escrevem com `isSystem: true` [OBS] `SalesCancellationService.ts:89`, `RegisterPaymentService.ts:128`, `CrmPipelineService.ts:241`, `:387`.
- **Consequência:** o lifecycle declarado guarda **só** a edição feita pelo usuário na tela/API genérica; os caminhos de sistema dependem de guarda própria
  no serviço [OBS ✔]. **Complexidade:** intencional (o motor não deve barrar o serviço de domínio); a regra não está escrita junto da interface, e isso é acidental (F-47.1).

## SM-48 Venda (preset Sales: `status` e `paymentStatus`)

- **Fonte:** linha da DynamicTable, campo `status` [OBS] `S/features/dynamicTables/presets/modules/finance/SalesModule.ts:31`, opções `['Draft','Finalized','Cancelled','Returned']`
  [OBS] `.../fields/select/SelectPresets.ts:36`; `paymentStatus` `['Paid','Pending']` [OBS] `SalesModule.ts:32`, `SelectPresets.ts:52`. **Sem `lifecycle`** [OBS].
- **Duplicidade:** a tela compara em minúsculas [OBS] `M/features/dashboard/category-views/finance/components/sales/SalesView.tsx:95`;
  `.../hooks/analytics/useSalesAnalytics.ts:29`, `:30`, `:49`, `:77`, `:78`; `M/features/accounting/components/NfePanel.tsx:104`. O seed compara exato [OBS] `M/features/dev/seed/modules/SeedSales.ts:65`.
  Mapa local `STATUS_COLORS` [OBS] `SalesTable.tsx:15`.
- **Combinação de campos:** `status × paymentStatus` (2 × 4); a regra "só paga se Finalized" está no serviço [OBS] `RegisterPaymentService.ts:62`.

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| (criação) | Draft / Finalized | criar venda | motor genérico | nenhuma (create não valida lifecycle) | — | [OBS] `presets/README.md:518-520` |
| Draft | Finalized | finalizar | **serviço não localizado** (rotas de sales só têm cancel/return/pay) | — | — | [OBS] `S/routes/sales.ts:8-11` |
| Finalized | Cancelled / Returned | cancelar / devolver | `SalesCancellationService` (`isSystem`) | `status === 'Finalized'` | estorno (SM-15 etc.) | [OBS] `SalesCancellationService.ts:36`, `:41`, `:51`, `:70`, `:89` |
| (paymentStatus) Pending | Paid | pagar | `RegisterPaymentService` (`isSystem`) | `status === 'Finalized'` | `sale.settled` | [OBS] `RegisterPaymentService.ts:62`, `:112`, `:128` |
| qualquer | qualquer | edição genérica da linha | motor | **nenhuma** (sem lifecycle) | — | [INF] da ausência de `lifecycle` no módulo |

- **Complexidade:** acidental: o grafo existe só nos serviços de cancelar/pagar e a edição genérica aceita qualquer par (F-48.2).

## SM-49 Lead (status + etapa do funil)

- **Fonte:** `status` `['Open','Won','Lost','Disqualified','Converted']` [OBS] `.../core/LeadsModule.ts:109-112`; etapa por `stageId` (tabela LeadStages, `type`
  `init…closed_lost`) [OBS] `LeadStagesModule.ts:29`. **Sem `lifecycle`.** Tela: `M/features/crm/hooks/useCrmData.ts:64-68`, `Lead360Modal.tsx:85` [OBS].

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| etapa X | etapa Y | avançar no kanban | `CrmPipelineService.advanceStage` | lead não Converted | só `stageId` | [OBS] `CrmPipelineService.ts:54`, `:79`, `:172` |
| Open | Converted | converter | `CrmPipelineService` (`tx`, `isSystem`) | — | cria oportunidade/cliente | [OBS] `:233`, `:239-241` |
| Open | Won / Lost / Disqualified | — | não localizado | — | — | escrita não localizada |

- **Duplicidade:** dois eixos (status e etapa `closed_won/closed_lost`) podem divergir (etapa `closed_lost` com status Open) [INF] da independência das escritas.
- **Complexidade:** intencional por ser tabela desenhada pelo usuário (ADR-PERSISTENCE-BOUNDARY); o duplo eixo é acidental.

## SM-50 Opportunity

- `status` `['Open','Won','Lost']` [OBS] `.../crm/OpportunitiesModule.ts:106-109`; sem `lifecycle`.

| De | Para | Gatilho | Responsável | Pré-condição | Efeitos | Evidência |
|---|---|---|---|---|---|---|
| Open | Won / Lost | etapa `closed_won` / `closed_lost` | `CrmPipelineService.advanceOpportunity` (`isSystem`) | não terminal (guarda em código) | — | [OBS] `:343`, `:355-357`, `:378`, `:387` |
| Won/Lost | outro | edição genérica | motor | nenhuma | — | [INF] sem lifecycle |

## SM-51 LeadProposal, SM-52 Task, SM-53 Campaign (status livres de preset)

| Máquina | Opções | lifecycle | Escritor de domínio | Tela |
|---|---|---|---|---|
| SM-51 | `Draft, Sent, Accepted, Rejected, Expired` [OBS] `LeadProposalsModule.ts:43-46` | não | não localizado | — |
| SM-52 | `To Do, In Progress, In Review, Done` [OBS] `TasksModule.ts:18-22` | não | não localizado | [OBS] `LeadTasksPanel.tsx:67`, `:141` |
| SM-53 | `Planned, Active, Completed` [OBS] `SelectPresets.ts:17` | não | não localizado | — |

- **Expired** de SM-51 não tem escritor nem job [INF da ausência]. **Complexidade:** intencional (o usuário edita à mão).

## SM-54 Commission e SM-55 Appointment (presets com lifecycle declarado)

| Máquina | Opções | Transições declaradas | Escritor de domínio | Tela |
|---|---|---|---|---|
| SM-54 | `Pending, Paid, Cancelled` [OBS] `CommissionsModule.ts:24-27` | `Pending → Paid, Cancelled`; demais terminais [OBS] `:41-49` | não localizado | — |
| SM-55 | `Scheduled, Completed, No-Show, Cancelled` [OBS] `SelectPresets.ts:93` | `Scheduled → Completed, No-Show, Cancelled` [OBS] `AppointmentsModule.ts:34-43` | `recordNoShow` [OBS] `CrmPipelineService.ts:293` (escrita não confirmada) | [OBS] `PlanningFilterBar.tsx:104-126`; `usePlanningData.ts:32-35`; `PlanningRow.tsx:15` |

- **Complexidade:** intencional; é o padrão canônico do motor.

## SM-56 Customer.lifecycleStage

- `['Prospect','New','Active','Loyal','AtRisk','Churned']`, `readOnly` [OBS] `CustomerModule.ts:51`, `SelectPresets.ts:121`. Escritor: não localizado.
  [INF] campo derivado por algum cálculo; não confirmado. **Complexidade:** não avaliável sem o escritor.

## SM-57 Proposta de ação na tela (chat e entrevista)

- **Chat:** `proposalToConfirm` [OBS] `M/components/widgets/chat/components/DocumentChatWidget.tsx:45`; abre quando a última mensagem é `ACTION_PROPOSAL` [OBS] `:122-123`;
  confirma reenviando com `proposalId` [OBS] `:128-132`; modal [OBS] `:232-235`. Guarda contra envio duplo na instância [OBS] `M/components/widgets/chat/hooks/useChatMessages.ts:91` (comentário).
- **Entrevista:** `proposal`, ACK sensível, aplicar/descartar [OBS] `AIChatMode.tsx:70-152`, `:343`.

| Estado (chat) | Representação | Evidência |
|---|---|---|
| sem proposta / proposta aberta / confirmando / resolvida | `proposalToConfirm` + flag de envio | [OBS] `:45`, `:122-132`; [INF] "confirmando" vem da guarda de envio |

- Streaming e `AbortController` no chat: não localizados. **Complexidade:** intencional; a proteção contra confirmação dupla é só da instância da tela (ver F-40.2).

## SM-58 DeliveryPanel (despacho ao contador)

- **Flags:** `manifest`, `builtWith`, `confirmed`, `busy`, `error`, `receipt` [OBS ✔] `M/features/accounting/components/DeliveryPanel.tsx:316-321`; derivado `stale` [OBS ✔] `:345`.

| Estado implícito | Representação | Evidência |
|---|---|---|
| escolhendo | `manifest=null`, `receipt=null` | [OBS ✔] `:316`, `:321` |
| validando / confirmando | `busy=true` | [OBS ✔] `:348`, `:365` |
| validado | `manifest` ≠ null, `stale=false` | [OBS ✔] `:353`, `:442` |
| desatualizado | `stale=true` (seleção mudou) | [OBS ✔] `:345`, `:444` |
| despachado | `receipt` ≠ null (modal) | [OBS ✔] `:370`, `:456` |
| erro | `error` ≠ null | [OBS ✔] `:357`, `:375` |

| De | Para | Gatilho | Evidência |
|---|---|---|---|
| escolhendo / erro | validado / erro | `build()` (zera `error` e `manifest`, não `receipt`) | [OBS ✔] `:347-361` |
| validado (marcado) | despachado / erro | `confirm()` (zera `error`, não `receipt`) | [OBS ✔] `:363-380` |
| despachado | escolhendo | fechar o modal | [OBS ✔] `:456` |

- **Contradição representável:** `receipt` e `error` podem coexistir no estado, mas o recibo abre num modal e só se volta ao painel fechando-o, o que zera
  `receipt` [OBS ✔] `:456`. Na tela a combinação não aparece. O PRE-ADR §1.3 a apresenta como estado possível (F-58.2).
- **Complexidade:** intencional (wizard de 2 passos); 6 flags para 6 estados é acidental, mas barato.

## SM-59 useGovernedSave (salvar política com aprovação do contador)

- **Flags:** `pending`, `busy`, `error`, `offer`, `proposed`, `savedDirect` [OBS ✔] `M/features/accounting/governance/useGovernedSave.ts:54-59`.

| De | Para | Gatilho | Evidência |
|---|---|---|---|
| qualquer | ocioso | `reset()` zera `error/offer/proposed/savedDirect` | [OBS ✔] `:74-80` |
| ocioso | enviando | `run()` zera os mesmos quatro antes de chamar | [OBS ✔] `:88-95` |
| enviando | proposto (`proposed`) / salvo (`savedDirect`) | sucesso de `propose` / `put` | [OBS ✔] `:97-105` |
| enviando | erro + oferta da rota alternativa | `POLICY_APPROVAL_REQUIRED` → `offer='propose'`; `POLICY_NO_ACCOUNTANT` → `offer='put'` | [OBS ✔] `:107-111` |

- `proposed` e `savedDirect` **não coexistem**: cada `run()` zera os dois e grava só um [OBS ✔]. Isso desmente o PRE-ADR §1.3 (F-59.1). `error` + `offer` coexistem por desenho:
  a oferta é o remédio do erro.
- **Complexidade:** intencional.

## SM-60 AssinadorLocalSection (pareamento na tela)

- **Flags:** 13 `useState` [OBS ✔] `M/features/accounting/components/dfe/AssinadorLocalSection.tsx:52-63`; guarda de resposta velha `reqRef` [OBS ✔] `:65`, `:75`, `:78`; guarda
  de troca de unidade `unitRef` [OBS ✔] `:71-72`; releitura a cada 30 s só com a aba visível [OBS ✔] `:101-110`; relógio de 1 s [OBS] `:133`.

| Estado | Representação | Evidência |
|---|---|---|
| carregando | `loaded=false` | [OBS ✔] `:91-92` |
| conhecido | `view` + `loaded`, `desconhecido=false` | [OBS ✔] `:80-82` |
| desconhecido (última vista + erro de releitura) | `view` antigo + `desconhecido=true` + `loadError` | [OBS ✔] `:55` (comentário), `:84-86` |
| código aberto, revogação aberta, ação em voo | `codigoAberto`, `revogarAberto`, `busy` | [OBS ✔] `:58-62` |

- A coexistência de `view` com `loadError` é intencional e comentada [OBS ✔] `:55`. **Complexidade:** intencional; o volume de flags é acidental.

## SM-61 TotalControlSetup (assistente de criação)

- **Flags:** `currentStep`, `isLoading`, `isCreating`, `error`, `askFiscal` [OBS] `M/features/interview/setup/TotalControlSetup.tsx:52-68`.
- Avanço de passo e erro na mesma rotina [OBS] `:126`, `:129`; criação [OBS] `:147-148`, `:174`, `:176`, sem reset de `currentStep`.
  [INF] passo avançado com erro visível pode coexistir; o `try/catch` em volta de `:126-129` não foi confirmado. **Complexidade:** acidental.

## SM-62 EntryApprovalsPanel (aprovação de lançamentos)

- **Flags:** `loading`, `error`, `editing`, `action`, `busy`, `actionError`, `actionPeriodError` [OBS] `M/features/accounting/components/EntryApprovalsPanel.tsx:213-232`; literal `'Draft'` [OBS] `:254`.
- Limpeza mútua de `actionError`/`actionPeriodError`: não confirmada. **Complexidade:** acidental (estado de diálogo em flags).

## SM-63 CrmReportBuilder (montador de relatórios)

- **Flags:** `mode`, `listLoading`, `notice`, `running`, `saving`, `error`, `pendingQueue` [OBS] `M/features/crm/components/reports/CrmReportBuilder.tsx:79-100`.
  Sítios de set não coletados. **Complexidade:** não avaliada além do piso (a).

## SM-64 ReconciliationPanel (conciliação na tela)

- **Flags em 4 blocos de componente:** [OBS] `M/features/accounting/components/ReconciliationPanel.tsx:89-94`, `:329-349` (`error`, `notice`, `uploading`, `deleting`), `:677-683`, `:912-915`.
  Espelha SM-08 e SM-16. **Complexidade:** não avaliada além do piso (a).

## SM-65 Painéis AP/AR (espelho de SM-01/SM-03 na tela)

- `STATUS_LABEL`/`STATUS_CLASS` duplicados [OBS] `AccountsPayablePanel.tsx:39`, `:48`; `AccountsReceivablePanel.tsx:44`, `:52`; literais de corrida `'PAYING'` [OBS] `:183` e
  `'RECEIVING'` [OBS] `AccountsReceivablePanel.tsx:191`; flags [OBS] `AccountsPayablePanel.tsx:237-260`, `AccountsReceivablePanel.tsx:279-314`.
- **Complexidade:** acidental (a mesma máquina, copiada).

## SM-66 FiscalDocumentsSection e FichaModal (espelho de SM-09)

- `loading`, `loadError`, `busy: string | null` [OBS] `M/features/accounting/components/dfe/FiscalDocumentsSection.tsx:54-62`; tom local [OBS] `:25`; predicado
  `AUTHORIZED || AUTHORIZED_DIVERGENT` [OBS] `:34`. `FichaModal`: `ficha`, `error`, `copied` [OBS] `FichaModal.tsx:213-215`.
- **Complexidade:** acidental no predicado (a regra de "autorizado" deveria morar no service do domínio, como `dfeLabels.ts`).

## SM-67 Canônicos de front (referência)

- `useUnitKit`: `{ state: 'loading' | 'none' | 'loaded' | 'error' }` + guarda de resposta velha [OBS] `M/features/accounting/hooks/useUnitKit.ts:20`.
- `useValidityNotice`: `{ status: 'idle' | 'loading' | 'ready' | 'error' }` + `attempt` para recarregar [OBS] `M/features/dashboard/category-views/finance/hooks/sales/useValidityNotice.ts:22-23`, `:39`.
- **Complexidade:** intencional; são o modelo da forma D4 do PRE-ADR. Nenhum achado.

## SM-68 Mapas de status locais no front (família)

Os 14 mapas `STATUS_*` e as comparações literais com status do backend são a mesma máquina do servidor, copiada na tela [OBS], listados na coleta:
`AccountsPayablePanel.tsx:39,48`; `AccountsReceivablePanel.tsx:44,52`; `BankSettlementPanel.tsx:27`; `CollectionChargeParts.tsx:17,29`; `dfe/dfeLabels.ts:8`;
`dfe/FiscalDocumentsSection.tsx:25`; `JournalEntriesPanel.tsx:50,57`; `PaymentProviderPanel.tsx:23,30`; `PeriodsPanel.tsx:13`; `RecalcJobsSection.tsx:15`;
`governance/AccountantAssignmentSection.tsx:19`; `governance/PolicyVersionsPanel.tsx:26`; `SalesTable.tsx:15`; `PlanningRow.tsx:15`.
Literais fora de mapa: `AccountingView.tsx:149`, `AccountingActivationBanner.tsx:61`, `AccountingKitTab.tsx:173,255,269`, `ChargeReceivableModal.tsx:220`,
`DeliveryPanel.tsx:579,584`, `ImportExportPanel.tsx:44`, `ReceivableChargesDrawer.tsx:130`, `pages/documents/index.tsx:109-111,267,272`,
`interview/setup/accountingDraftNotice.ts:12` (todos [OBS], caminhos sob `M/features/accounting/components/` salvo indicação).
- **Complexidade:** acidental.

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, justificada pelo que o diff
tocaria. Status inicial de todos: **aberto**.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-40.2 | corrida + transição faltante | `executeProposal` não consome a proposta antes de escrever, nem confere `status`, `expiresAt` ou `kind` | [OBS ✔] `LuminarisAgentService.ts:258-293`; `ChatService.ts:169-171`; `TeammateRunner.ts:271`; `ActionProposalRepository.ts:47-54`; corrida [INF] da ausência de CAS | UX: duas confirmações (duplo clique, retentativa de rede, duas abas) criam o registro duas vezes; proposta de teammate vencida ainda executa | Correção | D3: muda a resposta da 2ª confirmação para erro, visível ao usuário | 3 | 2 | 1 | 6.00 | consumir com `count === 1` antes da escrita e recusar `expiresAt` vencido; o desfecho de falha depois do consumo depende de Q-03 | aberto |
| F-16.1 | corrida | estorno lê e guarda o status **fora** da tx e grava `Reversed` sem status no `where` | [OBS ✔] `PostingService.ts:592`, `:620-626`, `:648`, `:716`; `JournalEntryRepository.ts:117-122`; `ReconciliationRepository.ts:412-418`; efeito [INF] | UX: lançamento conciliado no mesmo instante fica `Reversed` com a linha do extrato `MATCHED` | Correção | D3: em corrida passa a responder 409/400 | 3 | 2 | 2 | 3.00 | reler dentro da tx e fazer CAS `status='Posted'` no estorno (classe "gate autoritativo dentro da tx") | aberto |
| F-11.1 | beco sem saída | inutilização que fica `REQUESTED` (porta falhou ou fisco `PROCESSING`) não tem reconsulta nem cancelamento, e a faixa fica ocupada | [OBS ✔] `FiscalNumberVoidService.ts:119-124`, `:152-163`; `IFiscalNumberVoidRepository.ts:9`; [OBS] `FiscalDocumentLifecycleService.ts:697`, `:709` | UX: o operador não consegue pedir de novo nem emitir com aqueles números; só sai mexendo no banco | Produto | D3: rota ou job novo, visível | 3 | 2 | 2 | 3.00 | decidir o caminho de saída (Q-02) | aberto |
| F-48.2 | transição faltante (permissiva) | preset Sales sem `lifecycle`: a edição genérica aceita qualquer par de status | [OBS] `SalesModule.ts:31`; `SelectPresets.ts:36`; permissividade [INF] da ausência de `lifecycle` | UX: venda Cancelled/Returned volta a Draft/Finalized pela edição, sem desfazer o estorno | Produto | D3: passa a recusar edições que hoje passam | 3 | 2 | 2 | 3.00 | matriz de transições ratificada pelo dono (Q-04; PRE-ADR D3) | aberto |
| F-03.1 | fragilidade | Receivable sem `RECEIVABLE_TRANSITIONS`; grafo só em repo + service | [OBS ✔] `Receivable.model.ts:15`; grep de `_TRANSITIONS` | AX/DX: o grafo do AR só se reconstrói lendo 2 arquivos; o agente não tem resposta citável | Representação | D1: constante + teste, nenhum caminho de runtime | 2 | 2 | 1 | 4.00 | `RECEIVABLE_TRANSITIONS` + teste amarrando `RECEIVABLE_SETTLEABLE_STATUSES` (fila PRE-ADR item 1) | aberto |
| F-17.1 | fragilidade | grafo do período contábil só em prosa | [OBS ✔] `PeriodService.ts:12-22`; [OBS] guardas `:69`, `:106`, `:138`, `:168`, `:173` | AX/DX: 5 guardas soltas; mudar uma sem a prosa passa despercebido | Representação | D1: constante + teste | 2 | 2 | 1 | 4.00 | `PERIOD_TRANSITIONS` + teste que amarra as guardas | aberto |
| F-01.2 | fragilidade | recálculos de status do AP/AR sem `assertTransition` | [OBS ✔] `Payable.model.ts:28-31`; PRE-ADR §4 item 2 | DX: transição ilegal por recálculo passa calada | Correção | D3: pode passar a responder 400 | 2 | 2 | 2 | 2.00 | já está na fila do PRE-ADR (item 2), via `sessao-instrumentacao` | aberto |
| F-05.1 | fragilidade | CollectionCharge: 9 estados, grafo nas guardas do webhook | [OBS] `CollectionChargeService.ts:203`, `:222`, `:415`, `:429`, `:468-492`; [OBS ✔] `:304-308` | AX: o agente não sabe se PAID → REFUNDED é legal sem ler o webhook | Representação | D1 | 2 | 2 | 2 | 2.00 | `COLLECTION_CHARGE_TRANSITIONS` + teste amarrando as guardas existentes | aberto |
| F-07.1 | fragilidade | BankSettlementItem: 6 estados, CAS genérico sem tabela | [OBS] `BankSettlementRepository.ts:113-114`; service `:176`, `:214-224`, `:547`, `:576` | AX/DX | Representação | D1 | 2 | 2 | 2 | 2.00 | `BANK_SETTLEMENT_TRANSITIONS` + teste | aberto |
| F-09.2 | fragilidade | `transition()` sem `whenStatusIn` grava sem CAS; 2 chamadas sem guarda | [OBS] `FiscalDocumentRepository.ts:235-248`; [OBS ✔] `dfeEnvio.ts:81`; `FiscalDocumentLifecycleService.ts:881-887`; efeito [INF] | UX: em corrida com o poll, `CANCELLED`/`SENT` pode sobrescrever um resultado recém-gravado | Correção | D3: em corrida passa a dar 409 | 2 | 2 | 2 | 2.00 | `whenStatusIn` obrigatório no tipo; passar a guarda nas 2 chamadas | aberto |
| F-16.2 | fragilidade | JournalEntry: 5 estados sem constante completa; `LEDGER_STATUSES` é subconjunto sem `as const` | [OBS ✔] `ledgerStatus.ts:18`; schema:840 | DX/AX: literal digitado errado compila | Representação | D1 | 2 | 2 | 2 | 2.00 | `JOURNAL_ENTRY_STATUSES` + `_TRANSITIONS` + teste | aberto |
| F-18.2 | duplicidade | a sequência PROCESSING → EXPORTED/FAILED está reescrita em 5 geradores | [OBS] `DataExchangeExportService.ts:535-602`; `ReinfService.ts:223-281`; `SpedGenerationService.ts:203-330`; `SpedEcfGenerationService.ts:241-347`; `SpedEcfRealGenerationService.ts:512-614` | DX: mudar a regra A1 exige 5 edições | Representação | D1: tabela + teste por gerador, sem abstração nova | 2 | 2 | 2 | 2.00 | `DATA_EXCHANGE_JOB_TRANSITIONS` + teste que cobre os 5 | aberto |
| F-48.1 | duplicidade | status de venda comparado em minúsculas em 3 arquivos e exato no seed | [OBS] `SalesView.tsx:95`; `useSalesAnalytics.ts:29-78`; `NfePanel.tsx:104`; `SeedSales.ts:65`; `SelectPresets.ts:36` | DX: 4 formas da mesma regra | Representação | D2: troca de predicado, mesmo resultado | 2 | 1 | 1 | 2.00 | união tipada + predicado único no service de vendas (fila PRE-ADR item 5) | aberto |
| F-41.1 | estado sem efeito | `Teammate.PAUSED` é gravável e ninguém o lê | [OBS ✔] `TeammatesDto.ts:53`; `TeammateRepository.ts:21-23`, `:64`; criador de turno não localizado | UX: o usuário pausa e nada muda [INF: o criador de turno ainda não existe] | Produto | D3 | 2 | 1 | 1 | 2.00 | Q-05 | aberto |
| F-01.1 | duplicidade | comentário do schema omite `DEFERRED` | [OBS ✔] schema:1285 × `Payable.model.ts:21` | AX: quem lê o schema não vê o estado | Representação | D1: comentário | 1 | 2 | 1 | 2.00 | comentário aponta para `PAYABLE_STATUSES` | aberto |
| F-09.1 | duplicidade | comentário do schema omite `PENDING_SIGNATURE` e `CONTINGENCY` | [OBS ✔] schema:2358 × `IFiscalDocumentRepository.ts:18-28` | AX | Representação | D1 | 1 | 2 | 1 | 2.00 | comentário aponta para `FISCAL_DOCUMENT_STATUSES` | aberto |
| F-13.1 | estado inalcançável | ReinfBatch: TRANSMITIDO/ACEITO/REJEITADO sem escritor, com ramo de leitura vivo | [OBS ✔] `ReinfBatchRepository.ts:8`; `ReinfDto.ts:39`; `ReinfService.ts:405`; `S/lib/reinf.ts:131`, `:138` | AX: o agente supõe a transmissão implementada | Representação | D1 | 1 | 2 | 1 | 2.00 | comentário "reservado: transmissão não implementada" no schema e no DTO | aberto |
| F-17.2 | contradição | PRE-ADR §1.1 diz que AccountingPeriod é "sem coluna, derivado" | [OBS] `AccountingPeriodRepository.ts:42`, `:70-79` | AX: o agente procura uma derivação que não existe | Representação | D1: doc | 1 | 2 | 1 | 2.00 | corrigir a linha do PRE-ADR | aberto |
| F-40.1 | contradição | schema diz PENDING/EXECUTED/EXPIRED; o ciclo real é PENDING → linha apagada | [OBS ✔] schema:416; `LuminarisAgentService.ts:283-294` | AX | Representação | D1 | 1 | 2 | 1 | 2.00 | comentário do schema descreve o ciclo real (ou a escolha de Q-03) | aberto |
| F-47.1 | fragilidade | `isSystem` pula o lifecycle e a criação não o valida; a interface não diz isso | [OBS ✔] `DynamicTableService.ts:794-798`; `GovernanceEngine.ts:81-98`; [OBS] `DynamicTable.model.ts:135-142` | AX: quem declara `lifecycle` acha que ele guarda os serviços | Representação | D1: JSDoc | 1 | 2 | 1 | 2.00 | JSDoc em `ILifecycleRule` | aberto |
| F-03.2 | duplicidade | subconjunto "cobrável" do AR mora no model da cobrança | [OBS ✔] `CollectionCharge.model.ts:39` | DX | Representação | D2 | 1 | 1 | 1 | 1.00 | teste amarra a `RECEIVABLE_TRANSITIONS` (F-03.1) | aberto |
| F-04.1 | fragilidade | ReceivableReceipt sem constante (o par AP tem `PAYMENT_STATUSES`) | [OBS] schema:1418 | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | `RECEIPT_STATUSES` | aberto |
| F-06.1 | corrida | PaymentAccount: `update` de status sem CAS; PATCH e `CREDENTIAL_INVALID` concorrem | [OBS] `PaymentAccountRepository.ts:73`; `PaymentAccountService.ts:119-121`; `CollectionChargeService.ts:536-537`; efeito [INF] | UX: a reativação do operador pode ser sobrescrita, ou o inverso | Correção | D3 | 2 | 1 | 2 | 1.00 | CAS `status=from` na troca de status | aberto |
| F-10.1 | estado inalcançável | `DISCARDED` declarado, nunca escrito | [OBS ✔] `FiscalDocumentPendingAttachmentDto.ts:9` | AX | Produto | D4: remover do enum do DTO é contrato não aditivo | 1 | 1 | 1 | 1.00 | Q-06 | aberto |
| F-10.2 | beco sem saída | anexo `FAILED` sem reprocesso localizado | [OBS] `FiscalDocumentLifecycleService.ts:1727`; saída não localizada | UX: XML/PDF que falhou não volta [INF] | Produto | D3 | 2 | 1 | 2 | 1.00 | decidir reprocesso manual (junto de Q-06) | aberto |
| F-11.2 | fragilidade | `applyResult` da inutilização sem CAS de status | [OBS ✔] `FiscalNumberVoidRepository.ts:31` | DX | Correção | D2: só muda o resultado em corrida | 1 | 1 | 1 | 1.00 | `where status='REQUESTED'` | aberto |
| F-12.1 | fragilidade | NfceContingenciaOrfa sem constante; `updateOrfa` sem CAS | [OBS] schema:3859; [OBS ✔] `NfceContingenciaRepository.ts:52-53` | DX/AX | Representação | D1 | 1 | 1 | 1 | 1.00 | constante de vocabulário; CAS só se houver 2 réplicas | aberto |
| F-16.3 | duplicidade | a tela nega 3 literais de status do lançamento | [OBS] `JournalEntriesPanel.tsx:164` | DX | Representação | D2 | 1 | 1 | 1 | 1.00 | predicado no service do domínio | aberto |
| F-18.1 | estado inalcançável | `UPLOADED` e `COMMITTING` declarados, nunca escritos | [OBS ✔] `DataExchange.model.ts:58`, `:60` | AX | Produto | D4 | 1 | 1 | 1 | 1.00 | Q-06 | aberto |
| F-18.3 | beco sem saída | job morto em `PROCESSING` sem varredura nem timeout | não localizado | UX: o job fica "processando" para sempre após queda [INF] | Produto | D3 | 2 | 1 | 2 | 1.00 | Q-07 | aberto |
| F-22.1 | estado inalcançável | `KitUpgradeRun.PARTIAL` declarado, excluído do retorno | [OBS ✔] `kitUpgradeTypes.ts:31`; `KitUpgradeService.ts:66`, `:318` | AX | Produto | D4 | 1 | 1 | 1 | 1.00 | Q-06 | aberto |
| F-37.1 | duplicidade | arquivar grava `ARCHIVED` e `deletedAt` juntos | [OBS] `IDimensionRepository.ts:38` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: soft-delete é contrato do projeto | aberto |
| F-42.1 | beco sem saída | AgentTurn `RUNNING` órfão não volta; `PAUSED` nunca escrito; `attempts` sem teto | [OBS ✔] `AgentTurnRepository.ts:15-25`; `AgentTurn.model.ts:8` | UX/AX: turno preso em "executando" após queda [INF] | Produto | D3 | 2 | 1 | 2 | 1.00 | Q-05 | aberto |
| F-49.1 | duplicidade | Lead: status e etapa `closed_*` andam separados | [OBS] `LeadsModule.ts:109-112`; `LeadStagesModule.ts:29`; `CrmPipelineService.ts:79` | UX: funil "ganho" com status Open [INF] | Produto | D3 | 2 | 1 | 2 | 1.00 | Q-04 | aberto |
| F-50.1 | transição faltante | Opportunity terminal guardada só no serviço | [OBS] `CrmPipelineService.ts:355-357` | UX: Won reaberto pela edição genérica [INF] | Produto | D3 | 2 | 1 | 2 | 1.00 | Q-04 | aberto |
| F-58.2 | contradição | PRE-ADR §1.3 apresenta "receipt e error juntos" como estado de tela | [OBS ✔] `DeliveryPanel.tsx:370`, `:456` | AX | Representação | D1 | 1 | 1 | 1 | 1.00 | corrigir o PRE-ADR | aberto |
| F-59.1 | contradição | PRE-ADR §1.3: "`proposed` e `savedDirect` podem coexistir", desmentido | [OBS ✔] `useGovernedSave.ts:88-105` | AX: a fila do PRE-ADR (item 4) inclui trabalho desnecessário | Representação | D1 | 1 | 1 | 1 | 1.00 | corrigir o PRE-ADR e tirar `useGovernedSave` do item 4 | aberto |
| F-65.1 | duplicidade | painéis AP/AR copiam mapas e literais de corrida | [OBS] `AccountsPayablePanel.tsx:39`, `:48`, `:183`; `AccountsReceivablePanel.tsx:44`, `:52`, `:191` | DX | Representação | D2 | 1 | 1 | 1 | 1.00 | predicados e tons no service (fila PRE-ADR item 4) | aberto |
| F-66.1 | duplicidade | predicado "AUTHORIZED ou AUTHORIZED_DIVERGENT" montado na tela | [OBS] `FiscalDocumentsSection.tsx:34` | DX | Representação | D2 | 1 | 1 | 1 | 1.00 | predicado em `dfeLabels.ts`/service | aberto |
| F-09.3 | fragilidade | `VALID_RESULT_TRANSITIONS` é `Partial` (só resultados da porta) | [OBS ✔] `FiscalDocumentLifecycleService.ts:66-74` | AX: a tabela parece completa e não é | Representação | D2 | 2 | 1 | 3 | 0.67 | completar como `TransitionTable` depois de F-09.2 | aberto |
| F-46.1 | fragilidade | `useAiInterview`: 18 flags e estágio `string` cru | [OBS] `useAiInterview.ts:82-107` | DX | Representação | D2 | 2 | 1 | 3 | 0.67 | união discriminada (fila PRE-ADR item 4) | aberto |
| F-68.1 | duplicidade | 14 mapas `STATUS_*` locais e cerca de 25 literais em componentes | lista em SM-68 [OBS] | DX/AX | Representação | D2 | 2 | 1 | 3 | 0.67 | mover para o service do domínio quando o arquivo for tocado | aberto |
| F-21.1 | corrida | reinstalação do kit volta a `INSTALLING` sem CAS | [OBS ✔] `KitInstallationRepository.ts:20-30` | UX: duas instalações simultâneas da mesma unidade [INF] | Correção | D3 | 1 | 1 | 2 | 0.50 | CAS na volta a `INSTALLING` | aberto |
| F-58.1 | fragilidade | DeliveryPanel: 6 flags para 6 estados; `receipt` + `error` representável | [OBS ✔] `DeliveryPanel.tsx:316-321` | DX | Representação | D2 | 1 | 1 | 2 | 0.50 | união discriminada quando o arquivo for tocado | aberto |
| F-61.1 | fragilidade | TotalControlSetup: passo avançado com erro visível | [OBS] `TotalControlSetup.tsx:126`, `:129`; coexistência [INF] | UX [INF] | Representação | D2 | 1 | 1 | 2 | 0.50 | confirmar o `try/catch` antes de agir | aberto |

Total: **45 achados**, 7 de Correção, 11 de Produto e 27 de Representação.

---

# Fechamento

## 1. Cobertura

**Varrido:**
- `server/prisma/schema.prisma`: todas as 44 colunas `*status String` e os campos `stage/state/phase/mode` (só `KitUpgradeRun.mode` apareceu).
- `server/src/features/**` (repositórios, serviços, models, DTOs), `server/src/jobs/*Scheduler.ts`, `server/src/lib/llm`, `server/src/lib/reinf.ts`,
  `server/src/middleware/auth.ts`, `server/src/routes/auth.ts`, `server/src/routes/sales.ts`, presets DynamicTable.
- `my-app/features/**`, `my-app/components/widgets/chat`, `my-app/lib/context`, `my-app/lib/services`, `my-app/pages/documents`.

**Não varrido, ou varrido só em parte, e por quê:**
- `server/src/controllers/` e os CLIs `server/src/jobs/*Cli.ts` (`rekeyLegacyUnitCli`, `migratePlano4NiveisCli`, `installSectorKitCli`): a coleta partiu dos
  repositórios. Escritas diretas de status fora deles podem existir e não estão nas tabelas.
- `server/src/scripts/audit-*.ts`, `server/src/routes/docs/**` (OpenAPI): não são ciclo de vida.
- `my-app/`: **200 arquivos têm 3 ou mais `useState`** (accounting 91, dashboard 70, crm 28, widgets 16, interview 8, users 7, por regex). Destes, só os 16
  listados nas SM-57 a SM-68 foram lidos. Os outros 184 podem atingir o piso (a) e **não foram fichados**: é a maior lacuna deste inventário.
- Streaming de chat, `AbortController` no chat, atualização otimista e refresh token: buscados e não localizados.
- `docs/`, `scripts/`, testes, `node_modules/`, `.next/`: fora de escopo por definição (Q-01).
- Linhas marcadas [OBS] sem ✔ vieram da coleta automatizada e não foram reabertas pela sessão principal; as que sustentam achado de Score ≥ 2 foram
  reabertas, salvo as de F-05.1, F-07.1 e F-18.2, que são de Representação e não afirmam defeito.

## 2. Abaixo do piso

- **Front, arquivos com 1 ou 2 `useState` de loading/erro simples** (contagem por regex): `features/dashboard` 11, `features/crm` 5, `features/accounting` 3,
  `pages/crm` 2, `lib/hooks` 2, `pages/accounting` 1, `lib/context` 1, `components/ui` 1. **Total: 26.**
- **Server, grupos de flags de configuração** que não são ciclo de vida (não há transição; são escolhas de cadastro): `CompanyFiscalProfile` (15 booleanos),
  `FiscalProfile` (7), `WithholdingProfile` (5), `DpDependente` (3), `Account` (2) [OBS ✔] schema. [INF] algumas combinações são inválidas (ex.: flags `mei*`
  com regime diferente de MEI); isso é validação de cadastro, não máquina de estado. **Total: 5 modelos.**
- Coluna de status no server abaixo do piso: **nenhuma**. Toda coluna `status` persistida atinge o piso (c) e está fichada.

## 3. As 10 ações de maior score com Classe = Representação e D ≤ D2

Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois ID.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-03.1 | `RECEIVABLE_TRANSITIONS` + teste amarrando `RECEIVABLE_SETTLEABLE_STATUSES` | 4.00 | D1 |
| 2 | F-17.1 | `PERIOD_TRANSITIONS` + teste que amarra as 5 guardas do `PeriodService` | 4.00 | D1 |
| 3 | F-48.1 | união tipada do status de venda + predicado único no service de vendas | 2.00 | D2 |
| 4 | F-05.1 | `COLLECTION_CHARGE_TRANSITIONS` + teste amarrando as guardas do webhook | 2.00 | D1 |
| 5 | F-07.1 | `BANK_SETTLEMENT_TRANSITIONS` + teste | 2.00 | D1 |
| 6 | F-16.2 | `JOURNAL_ENTRY_STATUSES` completo + `_TRANSITIONS` + teste | 2.00 | D1 |
| 7 | F-18.2 | `DATA_EXCHANGE_JOB_TRANSITIONS` + teste cobrindo os 5 geradores | 2.00 | D1 |
| 8 | F-01.1 | comentário do schema do `Payable` aponta para `PAYABLE_STATUSES` | 2.00 | D1 |
| 9 | F-09.1 | comentário do schema do `FiscalDocument` aponta para `FISCAL_DOCUMENT_STATUSES` | 2.00 | D1 |
| 10 | F-13.1 | marcar TRANSMITIDO/ACEITO/REJEITADO do Reinf como reservados (schema + DTO) | 2.00 | D1 |

Empatados fora do corte, com o mesmo Score 2.00 e o mesmo custo: F-17.2, F-40.1 e F-47.1. Os três são correções de comentário ou de doc e cabem no mesmo PR
de F-01.1/F-09.1 se o dono preferir agrupar (regra de PR do CLAUDE.md: um item por PR, sem juntar extras; então, por padrão, ficam separados).

## 4. Achados de Classe = Correção, por score

Mesma ordem de desempate do item 3. Nenhum entra em implementação sem aprovação um a um. Pelo CLAUDE.md, cada um entra pela
`sessao-instrumentacao` (teste-guarda vermelho) e depois pela `sessao-correcao`, com autorização citável no nó.

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-40.2 | `executeProposal` não consome a proposta antes de escrever, nem confere `status`, `expiresAt` ou `kind` | consumir com `count === 1` antes da escrita e recusar `expiresAt` vencido | 6.00 | D3 | Q-03 |
| 2 | F-16.1 | estorno lê o status fora da tx e grava `Reversed` sem status no `where` | reler dentro da tx e fazer CAS `status='Posted'` | 3.00 | D3 | nada |
| 3 | F-01.2 | recálculos de status do AP/AR sem `assertTransition` | já na fila do PRE-ADR (§4 item 2) | 2.00 | D3 | nada |
| 4 | F-09.2 | `transition()` do `FiscalDocument` grava sem CAS quando falta `whenStatusIn`; 2 chamadas sem guarda | `whenStatusIn` obrigatório no tipo e guarda nas 2 chamadas | 2.00 | D3 | nada |
| 5 | F-06.1 | `PaymentAccount`: troca de status sem CAS; PATCH e `CREDENTIAL_INVALID` concorrem | CAS `status=from` na troca | 1.00 | D3 | nada |
| 6 | F-11.2 | `applyResult` da inutilização sem CAS de status | `where status='REQUESTED'` | 1.00 | D2 | nada |
| 7 | F-21.1 | reinstalação do kit volta a `INSTALLING` sem CAS | CAS na volta a `INSTALLING` | 0.50 | D3 | nada |

Os efeitos de corrida de F-40.2, F-16.1, F-09.2, F-06.1 e F-21.1 são [INF]: a leitura do código mostra a ausência de CAS, não a corrida
reproduzida. O teste-guarda da `sessao-instrumentacao` é o que promove cada um a defeito provado.

## 5. Questões abertas

**Q-01: valores dos placeholders.**
- Dúvida: o pedido chegou sem caminho, stack, escopo e N.
- Alternativas: (a) os valores adotados no topo; (b) escopo só `server/` ou só `my-app/`; (c) outro N.
- Recomendação: (a). Custo: o arquivo é grande e a varredura do front ficou parcial (184 arquivos não fichados).
- Bloqueado: nada; um novo N só reordena o item 3.

**Q-02: saída do `FiscalNumberVoid` em `REQUESTED` (F-11.1).**
- Alternativas: (a) reconsulta automática no `DfePollScheduler`, que leva a HOMOLOGATED ou REJECTED; (b) ação manual "reconsultar" na tela; (c) ação manual
  "desistir", que leva a REJECTED e libera a faixa.
- Recomendação: (a) + (c). A reconsulta mantém o fisco como autoridade; o "desistir" cobre a porta fora do ar. Custo: um estado de fila a mais no scheduler
  e uma rota; (c) arrisca liberar números que o fisco de fato inutilizou, por isso exige reconsulta antes.
- Bloqueado: F-11.1.

**Q-03: semântica de consumo e expiração da `ActionProposal` (F-40.1, F-40.2).**
- Alternativas: (a) apagar com `count === 1` **antes** da escrita (se a escrita falhar, a proposta some e o usuário pede de novo); (b) CAS `PENDING → EXECUTED`
  antes da escrita e volta a `PENDING` se ela falhar; (c) escrita e consumo na mesma tx (exige que a escrita da DynamicTable aceite `tx`).
- Expiração: `expiresAt` vencido recusa com mensagem própria, e o reaper passa a usar `expiresAt` quando houver.
- Recomendação: (c) quando a escrita aceitar `options.tx` (a memória "DT: validações cientes de tx" indica que o motor aceita); senão (b). Custo: (c) toca a
  chamada ao motor; (b) dá vida ao vocabulário `EXECUTED` do schema.
- Bloqueado: F-40.2 (a correção) e F-40.1 (qual comentário escrever).

**Q-04: matriz de transições dos presets Sales, Leads e Opportunities (F-48.2, F-49.1, F-50.1).**
- Alternativas: (a) declarar `lifecycle` em cada preset, com a matriz confirmada pelo dono; (b) manter livre e só fazer a tela esconder as ações ilegais;
  (c) manter como está.
- Recomendação: (a), preset a preset, como manda o PRE-ADR D3. Custo: passa a recusar edições que hoje passam (ex.: lead voltando de etapa no kanban, venda
  cancelada reaberta); exige a matriz do dono.
- Bloqueado: F-48.2, F-49.1, F-50.1. Também falta localizar quem grava `Draft → Finalized` da venda.

**Q-05: `Teammate.PAUSED` e recuperação do `AgentTurn` (F-41.1, F-42.1).**
- Alternativas: (a) PAUSED impede criar e reclamar turno, e `AgentTurn.PAUSED` marca os turnos pendentes de um teammate pausado; (b) PAUSED só impede criar
  turno novo, e `AgentTurn.PAUSED` sai do vocabulário; (c) aguardar o PR que cria os turnos.
- RUNNING órfão: varredura que devolve a PENDING depois de N minutos, com teto de `attempts`, ou FAILED direto.
- Recomendação: (b) + varredura com teto e FAILED no teto. Custo: um campo de prazo e uma consulta no scheduler.
- Bloqueado: F-41.1, F-42.1.

**Q-06: estados declarados sem escritor.**
- Lista: `FiscalDocumentPendingAttachment.DISCARDED`, `AccountingDataExchangeJob.UPLOADED`/`COMMITTING`, `KitUpgradeRun.PARTIAL`, `ReinfBatch.TRANSMITIDO`/`ACEITO`/`REJEITADO`,
  `ActionProposal.EXECUTED`/`EXPIRED`; e `FiscalDocument.AUTHORIZED_DIVERGENT`, cuja escrita não foi localizada nesta varredura.
- Alternativas: (a) remover do vocabulário; (b) manter e marcar "reservado" no comentário; (c) implementar o caminho.
- Recomendação: (b) agora (D1) e (c) só quando a feature chegar. Custo de (a): D4, porque mexe em enum de DTO/contrato e exige conferir que nenhuma linha no
  banco tem o valor.
- Bloqueado: F-10.1, F-18.1, F-22.1; F-13.1 já recomenda (b).

**Q-07: jobs presos em estado intermediário sem varredura (F-18.3; também `AccountingDeliveryLog.QUEUED` e `KitInstallation.INSTALLING`).**
- Alternativas: (a) varredura por `updatedAt` antigo, que leva a FAILED com motivo; (b) só alerta; (c) nada, porque o retry manual já existe.
- Recomendação: (a) para o `AccountingDataExchangeJob` (não tem retry manual) e (c) para `KitInstallation` (a reinstalação já recupera [OBS ✔]
  `KitInstallService.ts:170-175`). Custo: uma consulta por scheduler; segue o padrão do `claimStaleConfirming` (SM-07).
- Bloqueado: F-18.3.
