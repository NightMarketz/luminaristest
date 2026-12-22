# BE-INCR-FECHAMENTO-ASSISTIDO — BRIEF da fatia 1: checklist de fechamento, trava do fechamento definitivo e tela

> **Verdade:** hoje "Fechar definitivo" fecha o mês sem conferir nada, e o fechamento definitivo não reabre
> (`PeriodService.ts:21,126-156`, verificado). **Risco:** depois deste BRIEF o fechamento passa a ser recusado quando há
> pendência; a regra de quais pendências recusam é leitura desta sessão (§6), ainda não vista pelo contador.

- **Nó:** [`FECHAMENTO-ASSISTIDO`](../plano/nos/FECHAMENTO-ASSISTIDO.md) · **Desenho:** [`PRE-ADR-FECHAMENTO-ASSISTIDO`](../adr/PRE-ADR-FECHAMENTO-ASSISTIDO.md) (Accepted 22/12/2026)
- **Base lida:** `origin/main` = `d0d83da9c` (22/12/2026). Toda `arquivo:linha` abaixo é dessa base.
- **Autor:** `sessao-planejamento` (agente). Não é `executa`. Nenhum código foi escrito.
- **Servidor e tela no mesmo BRIEF** (regra da rodada `D-2026-12-22-LIDER-DE-MERCADO`).

## Resumo para o dono

```
RESUMO PARA O DONO
O QUE MUDA:     antes de fechar o mês de vez, o sistema confere uma lista e mostra o que falta, com o link para resolver.
POR QUÊ:        1) fechamento definitivo não reabre, então erro ali não tem conserto;
                2) hoje o contador confere de cabeça;
                3) a régua de mercado cobra "fechamento" como linha própria;
                4) as outras peças do nó (conciliação de contas, DLPA, notas) se ligam nesta lista depois, sem redesenho.
VALE PARA:      entra a lista do mês, a trava no "Fechar definitivo", o "fechar mesmo assim" do contador e a tela.
                Fica de fora: conciliação de contas, DLPA/DMPL, notas explicativas e ECD (BRIEFs seguintes, §13).
COMO FICA:      antes:  Períodos → Fechar definitivo → fechado.
                depois: Períodos → Conferir mês → lista (ok, pendente, não se aplica) → resolver → Fechar definitivo.
                        Com pendência: recusa. O contador responsável pode fechar mesmo assim, com motivo escrito.
CUSTO E RISCO:  4 PRs, 3 com revisão independente (contábil). Risco: a lista recusar um fechamento que o contador
                considera certo. Saída: o "fechar mesmo assim" com motivo, ou desligar o item (os dois ficam na trilha).
VOCÊ DECIDE:    nada pendente. Em 22/12 você decidiu (F-FA-14) que fechar dezembro sem a revisão anual assinada (C11)
                só avisa, não impede.
```

## 0. Contexto fixo

- **Item a planejar:** o checklist de fechamento do nó (`docs/plano/nos/FECHAMENTO-ASSISTIDO.md:33-34`; PRE-ADR §4.4 e
  §6 "PR-3", itens 16 a 22) e a tela dele (`FE-INCR-FECHAMENTO-ASSISTIDO`, sem nota, citada em `…FECHAMENTO-ASSISTIDO.md:21`).
- **Autorização:** dono, chat, 22/12/2026, questionário: *"Aceitar as recomendações, com reconferência (Recomendado)"*
  (ratifica F-FA-0..13) e *"Plano agora, código depois (Recomendado)"*. Fonte: `D-2026-12-22-LIDER-DE-MERCADO` (#1731) e
  `docs/plano/decisoes/D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS.md`. O campo `autorizacao` do nó diz: "Cobre o PRE-ADR,
  esta nota e o BRIEF. Não cobre código". **Cobre exatamente este documento.**
- **Divergência registrada (passo 1 da skill):** o nó tem cinco peças. Este BRIEF planeja **uma** (checklist, trava e
  tela). O pedido desta sessão listou oito pontos, todos do checklist, e mandou cortar para fatia seguinte o que
  depende do contador ou do dono. As outras quatro peças ficam na §13, com o motivo de cada uma, e na caixa de lacunas.
- **Forks já ratificados que este BRIEF aplica, sem reabrir:** F-FA-3 (`postEntry` não muda), F-FA-10 (só o contador
  ativo passa por cima; sem contador, o dono), F-FA-11 (c) (trava no fechamento definitivo, aviso no parcial),
  F-FA-12 (a) (checks em código, liga/desliga por escopo; tributo brasileiro em `paises/br/`).
- **Nós vizinhos:** consome [[CONT-02]] (períodos), [[CONT-06]] (aprovações), [[C7]] (pendências da ponte), [[C8]]
  (depreciação), [[C11]] (revisão anual), [[FIN-11]] (tie-out), [[X7]] (IRPJ/CSLL), [[X8]] (PIS/Cofins), [[X14]]
  (Simples), [[IBS-CBS-2027]]. É consumido pelas fatias seguintes do próprio nó e por [[PROVISOES-AGENDADAS]] (só a
  fronteira: o item "provisões lançadas" nasce "não se aplica" e quem o liga é o BRIEF daquele nó).
- **Fronteira com o [[CICLO-FISCAL]]:** este checklist só **lê** se a apuração está confirmada. A apuração **não**
  espera o fechamento do período (F-CF-6 → a; tabela do nó, linha "Fechamento do período"). Nada aqui calcula, confirma
  ou agenda tributo.

## 1. O que o código faz hoje (conferido arquivo a arquivo)

Caminhos a partir de `server/src/features/accounting/`, salvo quando o caminho começa em `server/` ou `my-app/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| 1 | `hardClosePeriod` checa só a policy e o status de origem. Não lê pendência nenhuma | `services/PeriodService.ts:127-156` | verificado |
| 2 | `HARD_CLOSED` é terminal: `reopenPeriod` recusa | `services/PeriodService.ts:21,169-173` | verificado |
| 3 | `softClosePeriod` devolve só o período | `services/PeriodService.ts:95-124` | verificado |
| 4 | Reabrir (`SOFT_CLOSED → OPEN`) exige o contador ativo, com conferência fora e dentro da transação | `services/PeriodService.ts:41-47,164,182-183` | verificado |
| 5 | `canReopenPeriod`: com contador ativo, só ele; sem contador, o dono com `canClosePeriod` | `policies/AccountingPolicy.ts:256-259` | verificado |
| 6 | `canClosePeriod` e `canRead` valem para qualquer usuário autenticado do escopo | `policies/AccountingPolicy.ts:22-29` | verificado |
| 7 | Lançar só em período `OPEN`, conferido fora e dentro da transação | `services/PostingService.ts:135-136,161-162` | verificado |
| 8 | Balancete em data, com `balanced` por igualdade inteira | `services/AccountingReportService.ts:445-471,488` | verificado |
| 9 | Pendências da ponte: `findUnresolved(scope)` devolve as não resolvidas do escopo. O item **não tem competência**, só `firstSeenAt` | `repositories/IReconcilePendingRepository.ts:83-87`; `server/prisma/schema.prisma:2774-2800` | verificado |
| 10 | Fila de aprovação: `findManyByStatus(scope, ['PendingApproval'], …)` devolve `total`, **sem** filtro de data | `repositories/IJournalEntryRepository.ts:153-158`; `services/EntryApprovalService.ts:371-380` | verificado |
| 11 | Linhas de extrato sem par, por conta e janela de datas | `repositories/IReconciliationRepository.ts:263`; `services/ReconciliationService.ts:720-760`; extratos por `findStatements` `:56` | verificado |
| 12 | Tie-out devolve `OK` ou `DIVERGENT` na **posição de hoje**. Não aceita data | `services/TieOutDiagnosticService.ts:91-97,143` | verificado |
| 13 | Depreciação do mês: um lançamento por bem, chave `fixed_asset.depreciation` + `<bem>:<AAAA-MM>`; bens do mês por `findActiveDepreciable(scope, fim do mês)` | `services/DepreciationService.ts:5,33,141-142,222`; `repositories/IFixedAssetRepository.ts:88-92` | verificado |
| 14 | Situação da apuração por período e família (X7 IRPJ/CSLL, X8 PIS/Cofins, Simples): `CONFIRMED`, `SO_SUPERSEDED`, `SEM_APURACAO`, `FORA_DA_ATIVIDADE`, `REVOGADO`; família não apurável traz o motivo | `services/TaxAssessmentPeriodosService.ts:36-41,73-93,95-112,117-140,148` | verificado |
| 15 | IBS/CBS: apuração mensal própria, fora do serviço acima. Não vale para Simples/MEI nem antes do início legal (parâmetro, não ano fixo) | `services/IbsCbsAssessmentService.ts:2,73,423-427,441`; `repositories/IConsumptionTaxAssessmentRepository.ts:38-40` | verificado |
| 16 | Encerramento do exercício: lançamento `closing`, chave = o ano | `services/ExerciseClosingService.ts:5,39,127` | verificado |
| 17 | Revisão anual (C11): `status` `OPEN`, `SIGNED_OFF` ou `REJECTED`, por ano. O `year` "tem de bater com o `periodStart` dos jobs" de ECD/ECF | `server/prisma/schema.prisma:2912-2940`; `dtos/AccountingReviewDto.ts:25,208-214`; `services/AccountingReviewService.ts:189` | verificado |
| 18 | "Verificar cadeia" recalcula só os eventos da trilha. Não lê lançamento nem partida | `services/AuditService.ts:159-215` | verificado |
| 19 | O lançamento não tem data de postagem: só `date`, `createdAt` e `updatedAt` | `server/prisma/schema.prisma:837-873` | verificado |
| 20 | Status que contam no razão: `Posted`, `Reconciled`, `Reversed` | `models/ledgerStatus.ts:18` | verificado |
| 21 | Funcionário não alcança `/api/accounting/**` (família "só dono") | `server/src/middleware/tenantMemberGate.ts:62-99` | verificado |
| 22 | Tela: `PeriodsPanel` chama `softClosePeriod` e `hardClosePeriod` com motivo opcional e mostra o erro genérico da transição | `my-app/features/accounting/components/PeriodsPanel.tsx:98-104,209,241-268` | verificado |
| 23 | Abas existentes que servem de destino: `balancete`, `periodos`, `lancamentos`, `aprovacoes`, `conciliacao`, `imobilizado`, `apuracao`, `pendencias`, `perfil-fiscal` | `my-app/features/accounting/AccountingView.tsx:60-79` e seguintes | verificado |
| 24 | Trilha: `period.hard_closed` aceita `year, month, fromStatus, toStatus, reason` | `domain/audit/auditCanonical.ts:40-43` | verificado |
| 25 | Chamam o fechamento definitivo: o controller, o CLI de fixture e **2** arquivos de teste (`controllers/__tests__/accountingController.periods.integration.test.ts` e `services/__tests__/PeriodService.test.ts`) | busca por `hardClosePeriod` em `server/src` = 6 arquivos no total, contando a rota e o próprio serviço (refeita em `020eacb16`) | verificado |
| 26 | Não existe nó de rateio nem de conciliação de quatro vias em `docs/plano/nos/` | `ls docs/plano/nos` com os termos `rateio`, `quatro`, `vias` | verificado (duas buscas) |
| 27 | Não existe `ClosingChecklist` em `server/src` | PRE-ADR §5.0; busca por `ClosingChecklist` e `closing-checklist` | verificado |
| 28 | Todo `setStatus` grava uma transição, inclusive a do próprio fechamento | `repositories/AccountingPeriodRepository.ts:53-93` | verificado |
| 29 | O estorno só libera a chave de origem do lançamento `closing`. Depreciação estornada segue com a chave ocupada, e rodar o mês de novo conta o bem como `skipped`, sem avisar | `services/PostingService.ts:638,698-699,780`; `services/DepreciationService.ts:229-240` | verificado |
| 30 | `closeExercise` recusa ano sem saldo em conta de resultado. O saldo é lido por conta, de 1/1 a 31/12, sem os lançamentos `closing` | `services/ExerciseClosingService.ts:78-85,106-107` | verificado |
| 31 | O contador ativo só alcança o livro do dono por `resolveGovernance` com `ownerUserId`. `reopenPeriod` usa os dois; `hardClosePeriod` usa `resolve`, que devolve o escopo do próprio usuário | `server/src/controllers/accountingController.ts:681,714`; `dtos/PostingDto.ts:337-344`; `services/AccountantAssignmentService.ts:72-83` | verificado |
| 32 | No modo cliente (contador no livro do dono) a tela esconde "Fechar definitivo" e só abre as abas de `DELEGATED_TABS` | `my-app/features/accounting/components/PeriodsPanel.tsx:205,217`; `AccountingView.tsx:114,192` | verificado |

**Fato do PRE-ADR que ficou velho** (não muda esta fatia; muda a da DLPA): o PRE-ADR §2.2 diz que não há lançamento
automático de distribuição de lucros (`PRE-ADR-FECHAMENTO-ASSISTIDO.md:110`). Hoje há: `profit.distribution`
(`services/ProfitDistributionService.ts:53,162`) e `jcp.credit` (`services/InterestOnEquityService.ts:5`). Verificado.

## 2. Desenho em uma página

1. **Registro de checks em código.** Cada check tem id, periodicidade (mensal ou anual), gravidade (recusa ou avisa),
   se pode ser desligado e uma função de leitura. O registro mora no centro. Os checks de tributo brasileiro moram em
   `paises/br/` e entram por uma porta, montada na fábrica (F-FA-12).
2. **Rodada.** Rodar grava um retrato imutável: o resultado de cada check e a "impressão" do razão do mês
   (quantos lançamentos, soma dos débitos, soma dos créditos). Rodada nunca é editada nem apagada.
3. **Trava.** `hardClosePeriod` **roda o checklist na hora**, grava a rodada e só fecha se ela estiver verde. Assim a
   rodada que autoriza o fechamento é sempre a última e a atual (F-FA-11). Dentro da transação do fechamento o serviço
   relê a impressão do razão e o status do período; se algo mudou no meio, recusa.
4. **Fechar mesmo assim.** Com rodada não verde, o contador ativo (ou o dono, se não há contador) fecha informando o
   motivo e a lista das pendências de que está ciente. Se a rodada da hora tiver pendência fora dessa lista, recusa.
5. **Fechamento parcial** (`SOFT_CLOSED`) não muda de regra: fecha e devolve a rodada junto, só como aviso.
6. **Nada lança.** Nenhum item deste BRIEF chama `postEntry`. Não há efeito em dois lugares: a rodada é gravada antes,
   sozinha, e é só um retrato; o fechamento grava status, transição, registro do "fechar mesmo assim" e trilha em **uma**
   transação. O passo que pode recusar (rodada, policy, releitura) vem antes do `setStatus`, que não tem volta.

## 3. Checklist de comportamentos

Cada item numerado é **um commit**, com o id `FA-<n>` no título.

### PR-1 — Núcleo: tabelas, registro, rodada (sem rota)

- **FA-1.** Migração só com `CREATE TABLE`: `ClosingChecklistRun`, `ClosingChecklistOverride`, `ClosingCheckSetting`
  (§5.1). Nenhuma tabela existente muda.
- **FA-2.** `models/closingChecks.ts`: os ids, os tipos e o registro `Record<ClosingCheckId, ClosingCheckDefinition>`
  exaustivo (falta um id, o `tsc` quebra). Molde: `POS_FEEDER_SOURCE_TYPE_MAP` (`services/TieOutDiagnosticService.ts:55`).
- **FA-3.** Repositório `ClosingChecklistRepository` (+ interface): gravar rodada, ler a última e a penúltima do
  período, gravar e ler `ClosingCheckSetting`, gravar `ClosingChecklistOverride` (com `tx`). Leitura nova em
  `IPostingRepository`: `periodFingerprint(scope, de, até, tx?)` → `{ entryCount, debitCents, creditCents }` dos
  lançamentos com `date` no mês e status em `LEDGER_STATUSES`. Leitura nova em `IJournalEntryRepository`:
  `countByStatusInWindow(scope, statuses, de, até)`.
- **FA-4.** Checks do centro, um teste "ok" e um "pendente" por check (tabela da §4): `TRIAL_BALANCE_BALANCED`,
  `RECONCILE_PENDING_ZERO`, `APPROVALS_PENDING_ZERO`, `BANK_LINES_UNMATCHED_ZERO`, `TIE_OUT_OK`, `DEPRECIATION_POSTED`,
  `AUDIT_CHAIN_OK`, `EXERCISE_CLOSING_POSTED`, `PROFESSIONAL_REVIEW_SIGNED`.
  `DEPRECIATION_POSTED` lê um método novo, só de leitura, `DepreciationService.quotasDoMes(scope, 'AAAA-MM')` → por bem:
  `POSTED`, `MISSING`, `REVERSED` ou `NO_QUOTA`, com a mesma conta de quota do `postQuotaStep` (uma função só).
- **FA-5.** Checks reservados, que respondem sempre "não se aplica" com motivo `PIECE_NOT_BUILT`:
  `ACCOUNTS_RECONCILED`, `PROVISIONS_POSTED`, `COST_ALLOCATION_POSTED`, `FOUR_WAY_RECONCILED`,
  `EQUITY_STATEMENT_TIES_OUT`, `NOTES_APPROVED`, `MANAGEMENT_LETTER_ATTACHED`. Um teste só prova que todos respondem assim.
- **FA-6.** `ClosingChecklistService.run(scope, periodId, trigger)`: confere a policy, lê o período, executa os checks
  ligados, grava a rodada com a impressão do razão e audita `closing_checklist.ran`. Check cuja leitura lança exceção
  vira resultado `ERROR` (a rodada não quebra e não fica verde).
- **FA-7.** `ClosingChecklistService.latest(scope, periodId)`: devolve a última rodada, se ela está atual e, se não, por
  quê (`LEDGER_CHANGED`, `PERIOD_REOPENED`, `CHECKS_CHANGED`), e o que mudou em relação à rodada anterior (§5.3).
- **FA-8.** Policy: `canRunClosingChecklist(scope)` (= `canClosePeriod`) e
  `canOverrideClosingChecklist(scope, active)` (mesmo corpo de `canReopenPeriod`, `AccountingPolicy.ts:256-259`).
  Fábrica e allowlist do `auditCanonical.ts` com `closing_checklist.ran` no mesmo commit do item que o emite.

### PR-2 — Rotas e país na borda

- **FA-9.** Porta `ports/ClosingCountryPort.ts`: `taxChecks(): ClosingCheckDefinition[]`. O centro não importa nada
  de `paises/br/`; a fábrica injeta.
- **FA-10.** `paises/br/services/BrClosingTaxChecks.ts`: `TAX_SIMPLES_CONFIRMED`, `TAX_PIS_COFINS_CONFIRMED`,
  `TAX_IRPJ_CSLL_CONFIRMED` (lidos de `TaxAssessmentPeriodosService.listar`) e `TAX_IBS_CBS_CONFIRMED` (lido do
  repositório de IBS/CBS), pelas regras da §4. Um teste por desfecho de cada um.
- **FA-11.** `GET /api/accounting/periods/:id/closing-checklist` e `POST /api/accounting/periods/:id/closing-checklist/run`
  (Route → Controller novo `accountingClosingController.ts` → Service; DTO `.strict()`).
  As quatro rotas do PR-2 aceitam `ownerUserId` e resolvem o escopo por `resolveGovernance` (`read` no `GET`, `write` no
  resto), como o `reopenPeriod` (fato 31). Sem isso o contador ativo não alcança o livro do dono.
- **FA-12.** `GET /api/accounting/closing-checks` (catálogo com ligado/desligado) e
  `PUT /api/accounting/closing-checks/:checkId` (liga/desliga com motivo; só quem pode passar por cima; audita
  `closing_check.setting_changed`). Check com `canDisable: false` responde 400.
- **FA-13.** Registros: `docs.paths.ts`, `openapi.json` regenerado (guard de contagem em
  `server/src/__tests__/openapi-paths.test.ts`), snapshot de shape dos DTOs
  (`dtos/__tests__/dtoShapeSnapshot.test.ts`: inserir só o novo, sem reordenar) e um teste de aceitação HTTP + banco.

### PR-3 — A trava

- **FA-14.** O fechamento definitivo ganha schema próprio, `HardClosePeriodSchema` = `ClosePeriodSchema`
  (`dtos/PostingDto.ts:318-323`, hoje dividido com o parcial) + `overrideChecklist` e `ownerUserId` opcionais (§5.2). O
  controller do fechamento definitivo troca `resolve` por `resolveGovernance`. O parcial segue no `ClosePeriodSchema`,
  sem mudar de entrada e só com o dono.
- **FA-15.** `hardClosePeriod`: roda o checklist (`trigger = HARD_CLOSE`). Verde → fecha. Não verde e sem
  `overrideChecklist` → 409 `CHECKLIST_NOT_GREEN`, com a rodada no corpo, e o período fica como estava.
- **FA-16.** Dentro da transação, antes do `setStatus`: relê a impressão do razão do mês e reconta as aprovações
  pendentes do mês e as pendências da ponte (check desligado não é recontado). Qualquer diferença para a rodada → 409
  `CHECKLIST_STALE`, sem fechar. O `setStatus` segue com o CAS de status que já tem
  (`repositories/IAccountingPeriodRepository.ts:40-49`).
- **FA-17.** "Fechar mesmo assim": exige `canOverrideClosingChecklist` fora e dentro da transação (molde
  `PeriodService.ts:164,182-183`), motivo de 10 a 1000 caracteres e `acknowledgedFailures` cobrindo **todas** as
  pendências (`FAIL` e `ERROR`) da rodada da hora. Faltou uma → 409 `CHECKLIST_CHANGED` com a rodada. Grava
  `ClosingChecklistOverride` na mesma transação.
- **FA-18.** Trilha: `period.hard_closed` ganha `checklistRunId`, `checklistGreen`, `overridden`, `assignmentId` na
  allowlist. `AccountantRequiredError` ganha a ação `'fechar o período com pendência'` (`server/src/lib/errors.ts:279-288`).
- **FA-19.** `softClosePeriod`: fecha como hoje e, **depois** da transação, roda o checklist (`trigger = SOFT_CLOSE`).
  A resposta HTTP ganha `checklist` ao lado de `data`. Se a rodada falhar, o fechamento parcial continua feito e
  `checklist` vem `null`.
- **FA-20.** Chamadores que já existem: os 2 arquivos de teste do fato 25 e o `seedAccountingFixtureCli.ts` passam a fechar com
  rodada verde ou com `overrideChecklist` (o dono sem contador pode). Nenhum teste é apagado.

### PR-4 — Tela

- **FA-21.** `accounting.service.ts`: `getClosingChecklist`, `runClosingChecklist`, `listClosingChecks`,
  `setClosingCheck`; `hardClosePeriod` aceita `overrideChecklist`; todos levam `ownerUserId` no modo cliente; tipos
  espelham os DTOs.
- **FA-22.** `ClosingChecklistPanel`: a lista do mês em quatro grupos (pendente, aviso, ok, não se aplica), com
  contagem, texto, link "Resolver" e a marca "mudou desde a última conferência" (§5.4).
- **FA-23.** `PeriodsPanel`: botão "Conferir mês" em cada mês criado; "Fechar definitivo" trata 409
  `CHECKLIST_NOT_GREEN`, `CHECKLIST_CHANGED` e `CHECKLIST_STALE` abrindo o painel; formulário de "fechar mesmo assim" só
  quando a API diz `canOverride: true`. No modo cliente aparecem "Conferir mês" e "Fechar definitivo", hoje escondidos
  (fato 32); "Fechar parcial" e "Encerrar exercício" continuam só do dono. "Resolver" para aba fora de
  `DELEGATED_TABS` vira texto ("peça ao dono"), sem link.
- **FA-24.** Quatro estados (vazio, carregando, erro com "Tentar de novo", sem permissão), 375 px, só teclado, e as
  chaves `closingChecklist.*` em `my-app/public/locales/pt/accounting.json` e `en/accounting.json` no mesmo commit
  (um rótulo e um texto de ajuda por id de check, nas duas línguas).

## 4. Os itens do checklist: de onde vem o dado e o que é ok, pendente e não se aplica

"Ok" = `PASS`. "Pendente" = `FAIL` (recusa o fechamento definitivo) ou `WARN` (só avisa). "Não se aplica" =
`NOT_APPLICABLE`, sempre com motivo. O mês conferido é o do período; "fim do mês" é o último dia, em UTC, como a
depreciação já calcula (`services/DepreciationService.ts:78,141`).

### 4.1 Mensais

| Id | Fonte do dado (já existe) | Ok | Pendente | Não se aplica | Resolver em |
|---|---|---|---|---|---|
| `TRIAL_BALANCE_BALANCED` | `AccountingReportService.trialBalance(scope, fim do mês)` `:445`; campo `balanced` `:471` | `balanced = true` | **Recusa** se `false`; contagem = 1 | nunca | `balancete` |
| `RECONCILE_PENDING_ZERO` | `IReconcilePendingRepository.findUnresolved(scope)` `:83` | zero itens | **Recusa** se > 0; contagem = itens. Conta o **escopo inteiro**: o item não tem competência (fato 9) | nunca | `pendencias` |
| `APPROVALS_PENDING_ZERO` | leitura nova `countByStatusInWindow(scope, ['PendingApproval'], mês)`; a fila de hoje não filtra data (fato 10) | zero | **Recusa** se > 0 | nunca | `aprovacoes` |
| `BANK_LINES_UNMATCHED_ZERO` | contas com extrato: `IReconciliationRepository.findStatements` `:56`; por conta, `findUnmatchedLinesByAccount(scope, conta, { to: fim do mês })` `:263` | zero linhas sem par até o fim do mês | **Recusa** se > 0; contagem = linhas | sem extrato importado no escopo (`NO_DATA`) | `conciliacao` |
| `TIE_OUT_OK` | `TieOutDiagnosticService.tieOut(scope)` `:143`, posição de hoje (fato 12) | `status = 'OK'` | `DIVERGENT` e **nenhum** lançamento do razão com data depois do fim do mês → **recusa**. `DIVERGENT` com lançamento posterior → **avisa** (não dá para dizer de qual mês é). O texto diz quais conferências divergem | nunca | sem link na v1 (o texto traz a conta-controle) |
| `DEPRECIATION_POSTED` | bens: `IFixedAssetRepository.findActiveDepreciable(scope, fim do mês)` `:88`; por bem, `quotasDoMes` (FA-4) | todo bem com quota no mês tem o lançamento, **sem estorno** (`reversedById` nulo) | **Recusa** se falta algum (`DEPRECIATION_MISSING`) ou se algum foi estornado (`DEPRECIATION_REVERSED`); contagem = soma dos dois. Hoje o estornado não se relança (fato 29, lacuna `L-20261222-192326-f16e`): o texto diz isso e manda ao "fechar mesmo assim" | nenhum bem com quota a lançar no mês (`NO_DATA`) | `imobilizado` |
| `TAX_SIMPLES_CONFIRMED` (Brasil) | `TaxAssessmentPeriodosService.listar(scope, { anoCalendario })` `:73`, família `SIMPLES`, competência do mês | `CONFIRMED` | **Recusa** se `SEM_APURACAO` ou `SO_SUPERSEDED` | família não apurável (`REGIME`); `FORA_DA_ATIVIDADE` (`OUT_OF_ACTIVITY`) | `apuracao` |
| `TAX_PIS_COFINS_CONFIRMED` (Brasil, [[X8]]) | mesma chamada, família `X8`, período do mês, tributos `PIS` e `COFINS` | os dois `CONFIRMED` | **Recusa** se algum `SEM_APURACAO` ou `SO_SUPERSEDED` | não apurável (`REGIME`); `REVOGADO` ou `FORA_DA_ATIVIDADE` | `apuracao` |
| `TAX_IRPJ_CSLL_CONFIRMED` (Brasil, [[X7]]) | mesma chamada, família `X7`. Forma `TRIMESTRAL`: período `T0n` só no mês que fecha o trimestre (3, 6, 9, 12). Forma `ANUAL`: `A<mês>` todo mês e, em dezembro, também `A00` | `IRPJ` e `CSLL` `CONFIRMED` em todo período que vence no mês | **Recusa** se algum `SEM_APURACAO` ou `SO_SUPERSEDED` | não apurável (`REGIME`); trimestral em mês que não fecha trimestre (`NOT_THIS_MONTH`); `FORA_DA_ATIVIDADE` | `apuracao` |
| `TAX_IBS_CBS_CONFIRMED` (Brasil, [[IBS-CBS-2027]]) | `IConsumptionTaxAssessmentRepository.findMany(owner, ano)` `:38`, linhas `CONFIRMED` do mês, por tributo | há linha `CONFIRMED` de cada tributo que o serviço apura | **Recusa** se falta | regime Simples/MEI (`:73`, `REGIME`); competência antes do início legal, pela mesma função que o serviço usa (`:423-427`, `NOT_THIS_MONTH`) | `apuracao` |
| `AUDIT_CHAIN_OK` | `AuditService.verifyAuditChain(scope)` `:159` | `ok = true` | **Recusa** se `false`; o texto traz o `reason` | nunca | `lancamentos` (onde está o botão "Verificar cadeia") |
| `ACCOUNTS_RECONCILED` | — (fatia "conciliação de contas") | — | — | sempre, `PIECE_NOT_BUILT` | — |
| `PROVISIONS_POSTED` | — ([[PROVISOES-AGENDADAS]]) | — | — | sempre, `PIECE_NOT_BUILT` | — |
| `COST_ALLOCATION_POSTED` | — (rateio; sem nó, fato 26) | — | — | sempre, `PIECE_NOT_BUILT` | — |
| `FOUR_WAY_RECONCILED` | — (conciliação de quatro vias; sem nó, fato 26) | — | — | sempre, `PIECE_NOT_BUILT` | — |

Perfil fiscal do ano ausente: as três famílias vêm não apuráveis com `PERFIL_AUSENTE`
(`TaxAssessmentPeriodosService.ts:79-84`). Nesse caso os quatro checks de tributo respondem **aviso** ("cadastre o perfil
fiscal"), com link `perfil-fiscal`. Não dá para dizer que não se aplica sem saber o regime.

### 4.2 Anuais (só no mês 12; nos outros meses, `NOT_APPLICABLE` com `NOT_THIS_MONTH`)

| Id | Fonte do dado | Ok | Pendente | Não se aplica | Resolver em |
|---|---|---|---|---|---|
| `EXERCISE_CLOSING_POSTED` | `findBySource(scope, 'closing', '<ano>')` (`ExerciseClosingService.ts:127`; estornado, a chave é liberada e a busca não acha) e o saldo por conta de resultado, de 1/1 a 31/12, lido duas vezes: sem e com os lançamentos `closing` | o encerramento existe, `reversedById` é nulo e, **contando ele**, toda conta de resultado tem saldo zero | **Recusa**: há saldo a encerrar e não há encerramento válido (`CLOSING_MISSING`), ou sobrou saldo porque algo foi lançado depois dele (`RESULT_AFTER_CLOSING`: estornar o encerramento e encerrar de novo) | **sem** contar o encerramento, nenhuma conta de resultado tem saldo no ano, que é quando o `closeExercise` também recusa (fato 30) (`NO_DATA`) | `periodos` (botão "Encerrar exercício", `PeriodsPanel.tsx:159`) |
| `PROFESSIONAL_REVIEW_SIGNED` | `AccountingReviewService.listReviews(scope, { year, status: 'SIGNED_OFF' })` `:189` | há revisão assinada do ano | **Avisa** se não há (F-FA-14 (a)) | nunca | sem link na v1 |
| `EQUITY_STATEMENT_TIES_OUT` | — (fatia DLPA/DMPL) | — | — | sempre, `PIECE_NOT_BUILT` | — |
| `NOTES_APPROVED` | — (fatia notas) | — | — | sempre, `PIECE_NOT_BUILT` | — |
| `MANAGEMENT_LETTER_ATTACHED` | — (fatia notas) | — | — | sempre, `PIECE_NOT_BUILT` | — |

### 4.3 Como um item reservado liga depois, sem mudar o desenho

O BRIEF da peça troca a função de leitura do id e a contagem do teste do item FA-5. Não muda tabela, rota, DTO nem
tela: a tela desenha qualquer id do catálogo. A rodada antiga continua dizendo "não se aplica", porque é retrato.

### 4.4 A lacuna `L-20261222-172807-4ece` ("Verificar cadeia" não lê o razão)

Entra das duas formas, sem misturar:

- **Como item:** `AUDIT_CHAIN_OK` lê o que existe hoje. O rótulo na tela é "Trilha de eventos íntegra", **não** "razão
  íntegro". O texto de ajuda diz: "confere a sequência de eventos; ainda não confere conta e data de cada lançamento".
- **Como dependência:** a correção da lacuna (o verificador passar a ler lançamento e partida) fica fora deste BRIEF.
  Quando ela entrar, o check ganha a cobertura sozinho, porque chama a mesma função. A lacuna segue aberta na caixa.

## 5. Contratos (esboço Zod) e bordas

### 5.1 Tabelas (Prisma first-class; `userId` + `unitId` como as demais)

```prisma
model ClosingChecklistRun {            // retrato imutável: sem update, sem deletedAt (trilha, como AccountingPeriodTransition)
  id String @id @default(cuid())
  userId String
  unitId String
  periodId String                       // AccountingPeriod.id
  year Int
  month Int
  trigger String                        // MANUAL | SOFT_CLOSE | HARD_CLOSE
  ranAt DateTime @default(now())
  ranById String
  green Boolean                         // nenhum FAIL e nenhum ERROR
  results Json                          // ClosingCheckResult[] (mesmo tipo de coluna da `memoria` da apuração de IBS/CBS)
  enabledCheckIds Json                  // ids ligados na hora da rodada
  ledgerEntryCount Int
  ledgerDebitCents BigInt
  ledgerCreditCents BigInt
  @@index([userId, unitId, periodId, ranAt])
}
model ClosingChecklistOverride {       // nasce na transação do fechamento definitivo
  id String @id @default(cuid())
  userId String
  unitId String
  periodId String
  runId String @unique
  justification String
  acknowledgedFailures Json             // ClosingCheckId[]
  actorUserId String
  assignmentId String?                  // contador ativo, quando há
  createdAt DateTime @default(now())
}
model ClosingCheckSetting {
  id String @id @default(cuid())
  userId String
  unitId String
  checkId String
  enabled Boolean
  reason String
  updatedById String
  updatedAt DateTime @updatedAt
  @@unique([userId, unitId, checkId])  // não é chave de idempotência com soft-delete: a linha é atualizada no lugar
}
```

### 5.2 DTOs (`dtos/ClosingChecklistDto.ts`; todos `.strict()`)

```ts
export const ClosingCheckId = z.enum([
  'TRIAL_BALANCE_BALANCED', 'RECONCILE_PENDING_ZERO', 'APPROVALS_PENDING_ZERO', 'BANK_LINES_UNMATCHED_ZERO',
  'TIE_OUT_OK', 'DEPRECIATION_POSTED', 'AUDIT_CHAIN_OK',
  'TAX_SIMPLES_CONFIRMED', 'TAX_PIS_COFINS_CONFIRMED', 'TAX_IRPJ_CSLL_CONFIRMED', 'TAX_IBS_CBS_CONFIRMED',
  'ACCOUNTS_RECONCILED', 'PROVISIONS_POSTED', 'COST_ALLOCATION_POSTED', 'FOUR_WAY_RECONCILED',
  'EXERCISE_CLOSING_POSTED', 'PROFESSIONAL_REVIEW_SIGNED',
  'EQUITY_STATEMENT_TIES_OUT', 'NOTES_APPROVED', 'MANAGEMENT_LETTER_ATTACHED',
]);
export const ClosingCheckOutcome = z.enum(['PASS', 'FAIL', 'WARN', 'NOT_APPLICABLE', 'ERROR']);
export const ClosingCheckNaReason = z.enum(['REGIME', 'NO_DATA', 'OUT_OF_ACTIVITY', 'NOT_THIS_MONTH', 'PIECE_NOT_BUILT', 'DISABLED']);

export const ClosingCheckResultSchema = z.object({
  checkId: ClosingCheckId,
  outcome: ClosingCheckOutcome,
  naReason: ClosingCheckNaReason.optional(),      // obrigatório quando outcome = NOT_APPLICABLE
  count: z.number().int().nonnegative(),           // quantos itens pendentes; 0 quando PASS ou NOT_APPLICABLE
  detailCode: z.string().max(60).optional(),       // código estável que a tela traduz; nunca texto livre de cliente
  resolveTab: z.string().max(40).optional(),       // id de aba do AccountingView (coluna "Resolver em" da §4)
}).strict();

export const ClosingChecklistRunViewSchema = z.object({
  id: z.string(), periodId: z.string(), year: z.number().int(), month: z.number().int(),
  trigger: z.enum(['MANUAL', 'SOFT_CLOSE', 'HARD_CLOSE']),
  ranAt: z.string(), ranById: z.string(),
  green: z.boolean(),
  results: z.array(ClosingCheckResultSchema),
}).strict();

export const ClosingChecklistLatestViewSchema = z.object({
  periodStatus: z.enum(['FUTURE', 'OPEN', 'SOFT_CLOSED', 'HARD_CLOSED']),
  run: ClosingChecklistRunViewSchema.nullable(),   // null = mês nunca conferido
  current: z.boolean(),                            // false quando staleReasons não é vazio ou run é null
  staleReasons: z.array(z.enum(['LEDGER_CHANGED', 'PERIOD_REOPENED', 'CHECKS_CHANGED'])),
  ledgerEntriesDelta: z.number().int(),            // lançamentos do mês agora − na rodada
  changedSincePrevious: z.array(z.object({         // rodada atual × rodada anterior
    checkId: ClosingCheckId,
    from: ClosingCheckOutcome, to: ClosingCheckOutcome,
    countFrom: z.number().int(), countTo: z.number().int(),
  }).strict()),
  canRun: z.boolean(), canOverride: z.boolean(),
}).strict();

// ownerUserId: o dono que o contador atende (GOV-CONTADOR), igual ao ReopenPeriodSchema (PostingDto.ts:342); ausente = o próprio usuário
export const ClosingScopeQuerySchema = z.object({ unitId: z.string().min(1), ownerUserId: z.string().min(1).optional() }).strict(); // os dois GET
export const RunClosingChecklistSchema = ClosingScopeQuerySchema;

export const HardCloseOverrideSchema = z.object({
  justification: z.string().trim().min(10).max(1000),
  acknowledgedFailures: z.array(ClosingCheckId).min(1).max(20),
}).strict();
export const HardClosePeriodSchema = z.object({
  unitId: z.string().min(1),                      // igual ao ClosePeriodSchema (PostingDto.ts:320)
  reason: z.string().optional(),
  ownerUserId: z.string().min(1).optional(),
  overrideChecklist: HardCloseOverrideSchema.optional(),
}).strict();

export const SetClosingCheckSchema = z.object({
  unitId: z.string().min(1),
  ownerUserId: z.string().min(1).optional(),
  enabled: z.boolean(),                            // z.boolean no corpo JSON; nunca coerce (classe "false vira true")
  reason: z.string().trim().min(10).max(500),
}).strict();
```

`unitId` segue o `ClosePeriodSchema` de hoje: `z.string().min(1)` (`dtos/PostingDto.ts:320`, verificado).

### 5.3 "Atual" e "o que mudou"

- **Atual** (só informa a tela; a trava não depende disto, porque roda na hora):
  `LEDGER_CHANGED` = a impressão do razão do mês agora difere da gravada. `PERIOD_REOPENED` = há
  `AccountingPeriodTransition` do período com `toStatus = 'OPEN'` e `occurredAt` depois do `ranAt`
  (`schema.prisma:621-637`). O próprio fechamento também grava transição, sempre depois da rodada (fato 28): contar
  qualquer uma marcaria todo mês recém-fechado como reaberto.
  `CHECKS_CHANGED` = o conjunto de ids ligados agora difere de `enabledCheckIds`.
- **Reabertura:** reabrir um mês em fechamento parcial não apaga rodada nenhuma. A última passa a `PERIOD_REOPENED`.
  O "fechar mesmo assim" não sobrevive à reabertura: ele só existe dentro de um fechamento definitivo, que é terminal.
- **O que mudou desde a última conferência:** `changedSincePrevious` (rodada atual × anterior, check a check) e
  `ledgerEntriesDelta`.
- A impressão usa contagem e somas porque o lançamento não tem data de postagem (fato 19) e `updatedAt` muda quando a
  conciliação bancária troca o status para `Reconciled`, sem mexer em valor.

### 5.4 Tela (`ClosingChecklistPanel`, dentro da aba `periodos`)

- [ ] Abre pelo botão "Conferir mês" do cartão do mês; o foco vai para o título do painel e, ao fechar, volta ao botão.
- [ ] Cabeçalho: mês, status do período, "Última conferência: <data e hora>" e o selo "Atual" ou "Desatualizada", com
      o motivo traduzido e o número de lançamentos novos.
- [ ] Quatro grupos, nesta ordem: Pendentes (`FAIL`, `ERROR`), Avisos (`WARN`), Ok, Não se aplica (recolhido). Cada
      linha: rótulo, contagem, texto do `detailCode`, link "Resolver" (troca para a aba `resolveTab`) e a marca "mudou"
      quando o id está em `changedSincePrevious`.
- [ ] "Conferir de novo" chama a rodada e redesenha.
- [ ] "Fechar mesmo assim" só aparece com `canOverride = true` e rodada não verde: uma caixa de "ciente" por pendência
      e o campo de motivo. O botão só habilita com todas marcadas e motivo de 10 caracteres ou mais.
- [ ] Estados: vazio ("Este mês ainda não foi conferido" + botão), carregando, erro com "Tentar de novo", sem permissão (403).
- [ ] 375 px: uma coluna, sem rolagem horizontal. Teclado: tudo por Tab, Enter e Espaço, com foco visível.
- [ ] Visual pelos tokens do `frontend-design-system` (`lumi-*`, `neutral-*`), como o `PeriodsPanel`.

### 5.5 Bordas, comando a comando

| Borda | `POST …/closing-checklist/run` | `POST …/hard-close` | `PUT …/closing-checks/:checkId` |
|---|---|---|---|
| Dado antigo | Mês fechado antes deste BRIEF não tem rodada: `GET` devolve `run: null`. Sem preenchimento retroativo | Período já `HARD_CLOSED` responde como hoje (400, `PeriodService.ts:139-143`) | Sem linha em `ClosingCheckSetting` = ligado |
| Repetição | Duas chamadas = duas rodadas. É retrato, não efeito | Segunda chamada acha `HARD_CLOSED` e responde 400, como hoje | Mesmo valor duas vezes: 200, uma linha, dois eventos de trilha |
| Concorrência | Duas rodadas ao mesmo tempo: as duas gravam; a última por `ranAt` vale | Dois fechamentos: o CAS de status do `setStatus` deixa passar um; o outro responde 409 `PERIOD_STATUS_CHANGED` (se hoje o repositório lança outro erro, o `PeriodService` converte). Lançamento que entra entre a rodada e a transação: FA-16 recusa | Última gravação vale |
| Uso errado | Período inexistente: 400 (mensagem de hoje, `PeriodService.ts:136-138`). Período `FUTURE`: 400 `PERIOD_NOT_STARTED`. `HARD_CLOSED`: permitido rodar, só leitura | `overrideChecklist` com rodada verde: ignorado e **não** gravado. Motivo curto: 400. `acknowledgedFailures` incompleto: 409 `CHECKLIST_CHANGED` | Id fora do enum: 400. `canDisable: false`: 400 `CHECK_NOT_DISABLEABLE` |
| Quem pode | O dono, ou o contador ativo com `ownerUserId`. `canRunClosingChecklist` (escrita no escopo). `GET`: `canRead`. `ownerUserId` de quem ele não atende: 403 `ACCOUNTANT_NOT_ASSIGNED` | Os mesmos dois. `canClosePeriod`; com override, `canOverrideClosingChecklist`. Recusa = **403** (`FORBIDDEN` ou `ACCOUNTANT_REQUIRED`), nunca 401 | `canOverrideClosingChecklist` |
| Contagem e limite | Sem limite de rodadas. Nada conta tentativa | Sem contador de tentativas | — |
| Recusa × só impresso | `FAIL`/`ERROR` só aparecem; rodar nunca recusa | `FAIL`/`ERROR` recusam; `WARN` só aparece | — |
| Efeito ao lado | Grava 1 `ClosingChecklistRun` e 1 evento `closing_checklist.ran` | Grava a rodada (antes), depois, em uma transação: status, transição, override (se houver) e `period.hard_closed` | Grava a linha e `closing_check.setting_changed` |
| Formato gravado | `results` no formato de `ClosingCheckResultSchema`; a tela e as fatias seguintes leem esse formato | Trilha com os 4 campos novos do FA-18 | `checkId` = valor do enum |

- **Contador ativo, efeito declarado:** os handlers que aceitam `ownerUserId` ganham cinco: os quatro do PR-2 e o
  fechamento definitivo. Nenhum escreve no razão, como pede o F-GOV-7 (a+); o molde é o que a versão de política fez
  (`BE-INCR-ACCOUNTING-POLICY-VERSION-brief.md`, "Efeito declarado").
- **Funcionário:** as rotas novas ficam em `/api/accounting/**`, família "só dono" do `tenantMemberGate`. **Não abrem**
  para funcionário. Este BRIEF não toca `tenantMemberGate.ts`.
- **Multiunidade:** tudo é por escopo (dono + unidade). Os checks de IRPJ/CSLL, PIS/Cofins e IBS/CBS leem a apuração da
  pessoa jurídica inteira (`schema.prisma:3349`: "Chave lógica = a PJ"), então dão o mesmo resultado em toda unidade.
- **Trilha sem dado pessoal:** `detailCode` é código, não texto. O motivo do override e do liga/desliga é texto do
  operador e entra na trilha como o `reason` do período já entra (`auditCanonical.ts:41-43`).
- **Checks desligáveis:** todos, menos `TRIAL_BALANCE_BALANCED` e `AUDIT_CHAIN_OK` (`canDisable: false`).

## Critérios de aceite (DoR)

1. **Dado** um mês `OPEN` com balancete fechado, zero pendências, zero aprovações e nenhum bem, **quando** o operador
   roda o checklist, **então** a resposta traz `green = true`, uma linha por id do catálogo e uma rodada gravada —
   *Verificação:* `ClosingChecklistService.integration.test.ts`
2. **Dado** um mês com 2 lançamentos em `PendingApproval` datados nele, **quando** roda o checklist, **então**
   `APPROVALS_PENDING_ZERO` vem `FAIL` com `count = 2` e `resolveTab = 'aprovacoes'` — *Verificação:* integration
3. **Dado** uma rodada não verde e nenhuma `overrideChecklist`, **quando** chama o fechamento definitivo, **então**
   responde 409 `CHECKLIST_NOT_GREEN`, o período continua no status anterior e não há evento `period.hard_closed` —
   *Verificação:* `accountingClosing.acceptance.test.ts`
4. **Dado** uma rodada verde, **quando** chama o fechamento definitivo, **então** o período vira `HARD_CLOSED` e a
   trilha traz `checklistRunId` e `checklistGreen = true` — *Verificação:* acceptance
5. **Dado** um escopo com contador ativo e rodada com `FAIL`, **quando** o dono (que não é o contador) manda
   `overrideChecklist`, **então** responde 403 `ACCOUNTANT_REQUIRED` e nada é gravado; **quando** o contador ativo,
   logado na conta dele, manda pela mesma rota HTTP o mesmo corpo mais `ownerUserId`, com todas as pendências em
   `acknowledgedFailures`, **então** fecha o mês do dono e grava um `ClosingChecklistOverride` com `actorUserId` do
   contador e `assignmentId` — *Verificação:* acceptance
6. **Dado** um override que cita só uma de duas pendências, **quando** chama o fechamento definitivo, **então** 409
   `CHECKLIST_CHANGED` com a rodada no corpo e o período não fecha — *Verificação:* integration
7. **Dado** uma rodada verde feita pelo fechamento, **quando** um lançamento entra no mês antes da transação (simulado
   pelo teste entre os dois passos), **então** 409 `CHECKLIST_STALE` e o período não fecha — *Verificação:* integration
8. **Dado** um mês em fechamento parcial com rodada gravada, **quando** o contador reabre o mês, **então**
   `GET …/closing-checklist` devolve `current = false` com `PERIOD_REOPENED` — *Verificação:* integration
9. **Dado** um mês `OPEN`, **quando** faz o fechamento parcial, **então** o período vira `SOFT_CLOSED` mesmo com `FAIL`
   e a resposta traz `checklist` com a rodada — *Verificação:* acceptance
10. **Dado** regime Simples, **quando** roda o checklist de um mês sem apuração confirmada, **então**
    `TAX_SIMPLES_CONFIRMED` vem `FAIL` e os outros três de tributo vêm `NOT_APPLICABLE` com `REGIME` —
    *Verificação:* `BrClosingTaxChecks.test.ts`
11. **Dado** forma trimestral, **quando** roda fevereiro, **então** `TAX_IRPJ_CSLL_CONFIRMED` vem `NOT_APPLICABLE` com
    `NOT_THIS_MONTH`; **quando** roda março sem `T01` confirmado, **então** vem `FAIL` — *Verificação:* unit
12. **Dado** um check cuja leitura lança exceção, **quando** roda o checklist, **então** esse id vem `ERROR`, os outros
    vêm normais, `green = false` e a resposta é 200 — *Verificação:* unit
13. **Dado** outro tenant, **quando** pede o checklist de um período que não é dele, **então** recebe a mesma resposta
    de período inexistente e nenhuma rodada é gravada — *Verificação:* acceptance (isolamento)
14. **Dado** a mesma rodada pedida duas vezes seguidas, **quando** lê o histórico, **então** há duas rodadas e o
    período não mudou de status — *Verificação:* integration
15. **Dado** um mês que acabou de fechar em definitivo com rodada verde, **quando** se lê `GET …/closing-checklist`,
    **então** `current = true` e `staleReasons` vem vazio — *Verificação:* integration
16. **Dado** a depreciação do mês lançada e depois estornada, **quando** roda o checklist, **então**
    `DEPRECIATION_POSTED` vem `FAIL` com `count = 1` e `detailCode = 'DEPRECIATION_REVERSED'`; **dado** um bem com custo
    igual ao valor residual (sem quota), **então** ele não conta como pendente — *Verificação:* integration
17. **Dado** dezembro de um ano só com integralização de capital, **quando** roda o checklist, **então**
    `EXERCISE_CLOSING_POSTED` vem `NOT_APPLICABLE` com `NO_DATA` — *Verificação:* integration
18. **Dado** o exercício encerrado e uma despesa de R$ 100,00 lançada em dezembro depois dele, **quando** roda o
    checklist, **então** `EXERCISE_CLOSING_POSTED` vem `FAIL` com `RESULT_AFTER_CLOSING`; **quando** o encerramento é
    estornado e refeito, **então** vem `PASS` — *Verificação:* integration
19. **Dado** o contador ativo do dono A, **quando** chama as quatro rotas do PR-2 com `ownerUserId` de A, **então**
    recebe 200 com os dados de A; com o de um dono que não atende, 403 `ACCOUNTANT_NOT_ASSIGNED`; e, encerrada a
    atribuição, 403 também para A — *Verificação:* acceptance
20. **Dado** uma aprovação que entra no mês entre a rodada e a transação, **quando** o fechamento definitivo segue,
    **então** 409 `CHECKLIST_STALE` e o período não fecha — *Verificação:* integration

- [ ] Os 7 ids reservados respondem `NOT_APPLICABLE` com `PIECE_NOT_BUILT` — *Verificação:* unit
- [ ] Falta um id no registro e o `tsc --noEmit` do servidor falha — *Verificação:* `npx tsc --noEmit` (o teste do FA-2
      tem um caso `// @ts-expect-error`)
- [ ] `PUT …/closing-checks/TRIAL_BALANCE_BALANCED` com `enabled: false` responde 400 `CHECK_NOT_DISABLEABLE` —
      *Verificação:* acceptance
- [ ] Check desligado aparece na rodada como `NOT_APPLICABLE` com `DISABLED`, e a mudança está na trilha —
      *Verificação:* integration
- [ ] Tela: os quatro estados aparecem (vazio, carregando, erro com "Tentar de novo", 403) — *Verificação:* vitest
- [ ] Tela: 409 `CHECKLIST_NOT_GREEN` no "Fechar definitivo" abre o painel com as pendências; sem `canOverride` não há
      formulário — *Verificação:* vitest
- [ ] Tela: a 375 px não há rolagem horizontal e todo controle é alcançado por Tab e ativado por Enter ou Espaço —
      *Verificação:* runbook-tela (Playwright headless, `--device="iPhone 13"`, asserção de `scrollWidth <= clientWidth`)
- [ ] Toda chave `closingChecklist.*` existe em `pt` e em `en` — *Verificação:* paridade pt/en no molde de `my-app/__tests__/lote3/locale-paridade-painel.test.ts`
- [ ] **Não funcional:** rodar o checklist de um mês tem p95 ≤ 5 s no servidor, e `GET …/closing-checklist` tem
      p95 ≤ 500 ms, com 50 mil lançamentos no tenant, medidos como manda o destino §14 ("Como medir": 20 chamadas, 19º
      valor). O 500 ms é a linha "Desempenho, lista" do §14; o 5 s é número deste BRIEF (balancete de 3 s do §14 mais
      as outras leituras), leitura da sessão — *Verificação:* medição colada no PR-2

## Fora de escopo

- Conciliação de contas, DLPA/DMPL, notas explicativas e registros J210, J215 e J800 da ECD (§13).
- Provisões ([[PROVISOES-AGENDADAS]]): só a fronteira. O id `PROVISIONS_POSTED` existe e responde "não se aplica".
- Corrigir a lacuna `L-20261222-172807-4ece`. O check lê o verificador como ele é.
- Dar data ao tie-out ou competência à pendência da ponte (lacunas novas, no fim).
- Item de checklist que o contador pedir na pergunta 4 do PRE-ADR §9 (por exemplo "rascunhos no mês"): entra depois, como id novo.
- Prazo, aviso, calendário e cálculo de tributo: são do [[CICLO-FISCAL]].
- Job. O checklist roda só quando alguém pede ou quando o período fecha.
- Check criado pelo usuário (F-FA-12 b, rejeitado).
- PDF do checklist (`EXPORT-RELATORIOS`).
- Abrir qualquer rota para funcionário.
- Preencher rodada para meses já fechados.

## 6. Forks e escolhas

### Fork do dono — `RATIFICADO` (22/12/2026)

| Id | Pergunta | Opções | Recomendação | Fonte |
|---|---|---|---|---|
| **F-FA-14** | A revisão anual assinada (C11) deve **impedir** o fechamento definitivo de dezembro? | (a) **Só avisa.** Custo: dezembro pode ser fechado sem a revisão; o aviso fica na rodada e na trilha. (b) **Impede.** Custo: a revisão é aberta sobre a ECD e a ECF, que saem com dezembro ainda aberto (a geração não olha o status do período). Dezembro ficaria aberto a lançamento até o contador assinar, ou fecharia com "fechar mesmo assim". (c) Não entra no checklist. Custo: o contador perde o lembrete | **(a)** | A revisão é aberta sobre os jobs de ECD/ECF (`dtos/AccountingReviewDto.ts:25`; `schema.prisma` `@@unique([ecdJobId, ecfJobId])`). A geração não exige mês fechado (`SpedGenerationService.ts:86`, "no period gate"; os registros de encerramento dependem do lançamento de encerramento, `:491-496`). PRE-ADR §3 lista o item, sem dizer se recusa |

**Resposta do dono** (chat, 22/12/2026, 7º questionário): "Aceitar as 5 (Recomendado)", item 5: "Fechar dezembro sem a
revisão anual assinada do contador só avisa, não impede." Vale a opção **(a)**: o item entra como **aviso**. A skill `consulta-odoo` não se aplica: a pergunta é de rito contábil brasileiro (revisão do
profissional sobre ECD/ECF), que a skill declara fora do alcance dela.

### Escolhas tomadas (rotina; leitura da sessão, a confirmar onde indicado)

1. **O fechamento definitivo roda o checklist na hora**, em vez de exigir uma rodada anterior. Cumpre "última rodada
   verde e atual" (F-FA-11) sem depender de comparar estados que não estão no razão (pendência da ponte, aprovação,
   apuração substituída). A releitura dentro da transação cobre, no intervalo entre a rodada e o fechamento, o razão, as
   aprovações e as pendências da ponte. Não cobre linha de extrato importada nem apuração substituída nesse mesmo
   intervalo: o risco é aceito, porque a janela é a de uma chamada só e nenhuma das duas muda o razão.
2. **O que recusa e o que avisa.** Regra: recusa o que só se conserta lançando no mês, porque depois do fechamento
   definitivo não se lança mais (fato 7). Avisa o que não dá para atribuir ao mês ou não depende de lançamento. A
   coluna "Pendente" da §4 aplica a regra. **A confirmar com o contador** (pergunta 4 do PRE-ADR §9). Mudar um item é
   uma linha no registro.
3. **Pendência da ponte conta o escopo inteiro.** O item não tem competência (fato 9). Contar só pelo `firstSeenAt`
   deixaria passar uma venda do mês que a ponte só viu depois.
4. **Tie-out divergente com lançamento posterior é aviso.** A posição é a de hoje (fato 12).
5. **Tributo em quatro ids, não em um.** O PRE-ADR §7 esboçava `TAX_ASSESSMENT_CONFIRMED` e `IRPJ_CSLL_CONFIRMED`.
   Quatro ids dão um link e um texto por família, e seguem a divisão do nó: IRPJ/CSLL é do [[X7]], PIS/Cofins do [[X8]].
6. **IRPJ/CSLL trimestral entra no mês que fecha o trimestre**, não só em dezembro: a provisão do tributo é lançada no
   período, e período fechado não aceita lançamento.
7. **`ERROR` como quinto desfecho.** Uma leitura que quebra não pode derrubar a rodada nem contar como ok.
8. **Liga/desliga exige quem pode passar por cima.** `canClosePeriod` vale para qualquer usuário do escopo (fato 6);
   se bastasse, desligar o item seria o atalho para furar a trava.
9. **`TRIAL_BALANCE_BALANCED` e `AUDIT_CHAIN_OK` não desligam.** Continuam passáveis pelo "fechar mesmo assim".
10. **Override em tabela própria**, não em coluna da rodada: a rodada fica imutável.
11. **Rodada sem soft-delete.** É trilha, como `AccountingPeriodTransition`, que também não tem `deletedAt`.
12. **Controller novo** (`accountingClosingController.ts`), não mais funções no `accountingController.ts`.
13. **Perfil fiscal ausente vira aviso**, não recusa nem "não se aplica".
14. **Ids `COST_ALLOCATION_POSTED` e `FOUR_WAY_RECONCILED` nascem reservados** a pedido do roteiro desta sessão, mesmo
    sem nó (fato 26).
15. **O contador ativo também fecha mês verde**, não só com pendência. Ele já reabre e, pelo F-FA-10, já passa por
    cima; recusar só o caso sem pendência não protegeria nada. O dono segue fechando mês verde como hoje.

## 7. Pendente de validação externa

- **Contador, pergunta 4 do PRE-ADR §9:** "No checklist mensal, falta algum item que você confere hoje antes de fechar
  o mês?" Somar: "Destes itens, quais devem impedir o fechamento e quais só avisar?" Calibra a escolha 2. Não trava o
  `executa`: a resposta muda linhas do registro, não o desenho.
- As outras quatro perguntas do §9 e o teste no PVA do [[H1]] são das fatias da §13.

## 8. Insumos ausentes e achados fora de escopo

**Insumos ausentes**

1. ~~Se a geração da ECD/ECF exige o exercício fechado.~~ Resolvido por leitura: não exige (ver F-FA-14).
2. Se `findActiveDepreciable(scope, fim do mês)` devolve um bem que estava ativo naquele mês e foi baixado depois. A
   leitura do comentário (`IFixedAssetRepository.ts:84-87`) sugere que não. Grau: inferido. Efeito: o check pode deixar
   de cobrar a quota de um bem já baixado; a baixa já lança a quota pendente (`DepreciationService.ts:187`).
3. O erro exato que `setStatus` lança quando o CAS falha. O BRIEF fixa a resposta (409 `PERIOD_STATUS_CHANGED`), não o erro interno.
4. Se `handleApiError` leva um corpo extra na resposta de erro. Se não levar, o controller novo monta a resposta 409
   com a rodada (é camada de controller).
5. Os nomes exatos dos tributos gravados em `ConsumptionTaxAssessment.tributo`. O check lê a constante do serviço, não repete a lista.

**Achados fora de escopo** (na caixa; ids no corpo do PR)

- `L-20261222-150452-c12b`: as quatro peças do nó sem BRIEF (§13) e o fato velho do PRE-ADR (`:110`).
- `L-20261222-150453-ba9f`: pendência da ponte sem competência (fato 9).
- `L-20261222-150454-a1d2`: tie-out sem data (fato 12).
- `L-20261222-192326-f16e`: depreciação estornada não se relança (fato 29). Recomendado corrigir antes do PR-3: sem isso,
  a única saída do mês é o "fechar mesmo assim".

## 9. Dado que já existe e como reverter

- **Meses já fechados:** ficam como estão, sem rodada. A tela mostra "Este mês ainda não foi conferido".
- **Meses abertos:** nada muda até alguém rodar ou tentar o fechamento definitivo.
- **Reverter:** `git revert` do PR-3 tira a trava; o fechamento volta a ser o de hoje. As três tabelas novas ficam
  vazias de uso e não são lidas por mais ninguém. Reverter o PR-1 pede uma migração de `DROP TABLE` das três; nenhum
  dado de cliente se perde (são retratos e configuração). O que **não** se reverte: um mês fechado em definitivo
  enquanto a trava esteve ligada continua fechado, como qualquer fechamento definitivo.

## 10. Testes-guarda (falham antes da mudança)

1. Fechamento definitivo com aprovação pendente no mês responde 409. Hoje responde 200 (fato 1).
2. A trilha de `period.hard_closed` traz `checklistRunId`. Hoje a allowlist não tem o campo (fato 24).
3. `softClosePeriod` devolve `checklist`. Hoje devolve só o período (fato 3).
4. `GET /api/accounting/periods/:id/closing-checklist` responde 200. Hoje responde 404.
5. Tela: clicar em "Fechar definitivo" com pendência mostra a lista. Hoje mostra só a mensagem genérica (fato 22).

## 11. Fases e PRs

| PR | Itens | Testa junto | Arquivos (previsão) | Handoff |
|---|---|---|---|---|
| PR-1 núcleo | FA-1 a FA-8 | Rodada gravada e lida pelo serviço, sem HTTP | 15 | Fecha com os testes de integração do serviço verdes; a sessão do PR-2 começa em contexto novo |
| PR-2 rotas e Brasil | FA-9 a FA-13 | As 4 rotas, os checks de tributo e a medição de tempo | 13 | Fecha com o teste de aceitação verde e a medição no corpo do PR |
| PR-3 trava | FA-14 a FA-20 | Fechamento definitivo e parcial pelo HTTP, com e sem override, pelo dono e pelo contador | 10 | Fecha com os 2 testes antigos ajustados e verdes |
| PR-4 tela | FA-21 a FA-24 | Painel, fluxo de 409 e i18n | 9 | Fecha com vitest verde e o build de produção |

Ordem: 1 → 2 → 3 → 4. Cada PR sai da `main` e volta para ela. **Não precisa de `integration/`:** o PR-1 e o PR-2 só
acrescentam; o PR-3 muda o fechamento, mas a tela de hoje segue funcionando (mostra a mensagem do 409 como erro). Entre
o PR-3 e o PR-4, o "fechar mesmo assim" só existe pela API. Não há cliente em produção (go-live em 2027).

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | Rodar grava um retrato com uma linha por id; os reservados dizem "não se aplica" | `cd server && npx jest src/features/accounting/services/__tests__/ClosingChecklistService --selectProjects unit` e o mesmo caminho com `--selectProjects integration --runInBand` | Nenhum `postEntry`; nenhuma tabela existente alterada; rodada sem `update`; registro exaustivo; centro sem import de `paises/br/` |
| PR-2 | As rotas respondem; tributo segue a tabela da §4; outro tenant não lê | `cd server && npx jest src/controllers/__tests__/accountingClosing --selectProjects acceptance` | `openapi-paths` e snapshot de DTO atualizados sem reordenar; `npm run check:arch` verde; nada novo no `tenantMemberGate` |
| PR-3 | Não verde recusa com 409; verde fecha; override só do contador ativo, com tudo citado; lançamento no meio recusa | `cd server && npx jest src/controllers/__tests__/accountingClosing src/features/accounting/services/__tests__/PeriodService --selectProjects integration --runInBand` | A releitura está **dentro** da transação, antes do `setStatus`; recusa é 403 ou 409, nunca 401; fechamento parcial nunca recusa; override grava na mesma transação do status |
| PR-4 | Lista em grupos, link de resolver, fluxo do 409, quatro estados | `cd my-app && npx vitest run features/accounting/components/__tests__/ClosingChecklistPanel.test.tsx features/accounting/components/__tests__/PeriodsPanel.test.tsx` | Paridade pt/en; nenhum texto fixo fora do `t()`; sem cor fora dos tokens |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/fa-1-checklist-nucleo` |
| Destino | `main` |
| Sobreposição | `server/prisma/schema.prisma`, `server/src/lib/factory.ts` e `auditCanonical.ts` são pontos de registro: conferir os PRs abertos no dia (`gh pr list`) |
| Dependências | nenhuma |
| Tamanho | 15 arquivos, cerca de 780 linhas (migração e snapshot gerados não contam) |
| Aprovação | revisor (contábil: mexe na trilha) |
| Depois de pronto | Nada muda para quem usa. Rodar a migração antes do código |
| Se der errado | `git revert`; as tabelas novas ficam vazias. `DROP TABLE` das três, se quiser limpar |

**PR-2**

| Campo | Valor |
|---|---|
| Branch | `dev/fa-2-checklist-rotas-br` |
| Destino | `main` |
| Sobreposição | `server/src/routes/accounting.ts`, `docs.paths.ts`, `openapi.json`, `factory.ts`: conferir no dia |
| Dependências | espera o PR-1 mergeado |
| Tamanho | 13 arquivos, cerca de 700 linhas (`openapi.json` e snapshot não contam) |
| Aprovação | revisor (lê apuração de tributo; acesso por escopo) |
| Depois de pronto | A API passa a responder o checklist. A tela ainda não usa |
| Se der errado | `git revert`; nenhuma migração |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | `dev/fa-3-trava-fechamento` |
| Destino | `main` |
| Sobreposição | `PeriodService.ts`, `accountingController.ts`, `errors.ts`, `auditCanonical.ts`: conferir no dia |
| Dependências | espera o PR-2 mergeado |
| Tamanho | 10 arquivos (2 são testes antigos ajustados), cerca de 500 linhas |
| Aprovação | revisor (contábil e acesso: quem fecha com pendência) |
| Depois de pronto | "Fechar definitivo" passa a recusar com pendência. Avisar o contador do "fechar mesmo assim" |
| Se der errado | `git revert`: o fechamento volta ao de hoje. Mês já fechado segue fechado |

**PR-4**

| Campo | Valor |
|---|---|
| Branch | `dev/fa-4-checklist-tela` |
| Destino | `main` |
| Sobreposição | `PeriodsPanel.tsx`, `AccountingView.tsx`, `accounting.service.ts` e os dois `accounting.json`: conferir no dia |
| Dependências | espera o PR-3 mergeado |
| Tamanho | 9 arquivos, cerca de 700 linhas |
| Aprovação | verde (tela; a regra está no servidor) |
| Depois de pronto | Aba Períodos ganha "Conferir mês" e o fluxo de fechar com pendência. Build de produção antes de subir |
| Se der errado | `git revert`; a API continua valendo |

## 12. Dependências de merge

- PR-1 · antes · do PR-2: as rotas chamam o serviço e as tabelas.
- PR-2 · antes · do PR-3: a trava usa os checks de tributo; sem eles a rodada do fechamento sairia verde demais.
- PR-3 · antes · do PR-4: a tela trata códigos 409 que só existem com a trava.
- Migração do PR-1 · antes · do código do PR-1 no deploy: sem as tabelas, rodar o checklist responde 500.
- `L-20261222-172807-4ece` · sem ordem · o check `AUDIT_CHAIN_OK` funciona antes e depois da correção.
- [[PROVISOES-AGENDADAS]] · logo depois (BRIEF dele) · troca a leitura de `PROVISIONS_POSTED`; nada aqui espera por ele.

## 13. Fatias seguintes (fora deste BRIEF)

> **22/12, depois deste BRIEF:** as quatro fatias da tabela já têm BRIEF:
> [`CONCILIACAO-CONTAS`](BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS-brief.md) (a primeira) e
> [`DEMONSTRACOES-NOTAS-ECD`](BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD-brief.md) (as outras três). Eles ligam os ids
> reservados pelo §4.3, e valem no lugar da coluna "por que foi cortada".

| Fatia | O que é | Por que foi cortada | O que já fica pronto aqui |
|---|---|---|---|
| Conciliação de contas (PRE-ADR §6 itens 8 a 15) | Saldo × composição por conta e mês | Pergunta 5 ao contador decide entre F-FA-4 (a) e (b) e pode devolver o fork ao dono; pergunta 3 calibra quais contas | Id `ACCOUNTS_RECONCILED` |
| DLPA/DMPL (itens 1 a 7) | Relatório lido do razão | O PRE-ADR `:110` ficou velho (hoje há `profit.distribution` e `jcp.credit`): a regra de classificação do F-FA-6 precisa ser reescrita com esses dois tipos antes do BRIEF | Id `EQUITY_STATEMENT_TIES_OUT` |
| Notas explicativas (itens 23 a 28) | Texto, versões, aprovação | Perguntas 1 e 2 ao contador (microentidade; Ltda. com regência da Lei das S.A.) | Ids `NOTES_APPROVED`, `MANAGEMENT_LETTER_ATTACHED`; a policy do "só o contador ativo" |
| ECD J210, J215, J800 (itens 29 a 33) | Registros novos, atrás de flag | Só se prova no PVA do [[H1]] (PRE-ADR §8); depende das duas fatias acima | Nada |

## 14. Write-set

**PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
`server/src/features/accounting/models/closingChecks.ts`,
`server/src/features/accounting/repositories/*ClosingChecklist*.ts`,
`server/src/features/accounting/repositories/IPostingRepository.ts`, `…/PostingRepository.ts`,
`…/IJournalEntryRepository.ts`, `…/JournalEntryRepository.ts`,
`server/src/features/accounting/services/ClosingChecklist*.ts`,
`server/src/features/accounting/services/DepreciationService.ts` (só o método de leitura do FA-4),
`server/src/features/accounting/dtos/ClosingChecklistDto.ts`,
`server/src/features/accounting/policies/AccountingPolicy.ts`, `…/IAccountingPolicy.ts`,
`server/src/features/accounting/services/__tests__/ClosingChecklist*.test.ts`.

**PR-2:** `server/src/features/accounting/ports/ClosingCountryPort.ts`,
`server/src/features/accounting/paises/br/services/BrClosingTaxChecks.ts` (+ teste),
`server/src/controllers/accountingClosingController.ts` (+ teste de aceitação),
`server/src/features/accounting/services/ClosingChecklist*.ts`, `…/dtos/__tests__/__dto-shapes__.json`.

**PR-3:** `server/src/features/accounting/services/PeriodService.ts`, `server/src/features/accounting/dtos/PostingDto.ts` (`ClosePeriodSchema`, `:318`),
`server/src/controllers/accountingController.ts`, `server/src/lib/errors.ts`,
`server/src/jobs/seedAccountingFixtureCli.ts`, os 2 testes do fato 25 e
`server/src/features/accounting/services/__tests__/PeriodService.test.ts`.

**PR-4:** `my-app/features/accounting/components/ClosingChecklistPanel.tsx` (+ teste),
`my-app/features/accounting/components/PeriodsPanel.tsx` (+ teste), `…/__tests__/GovernancePanels.test.tsx`, `my-app/features/accounting/AccountingView.tsx`,
`my-app/lib/services/accounting.service.ts`, `my-app/public/locales/pt/accounting.json`, `…/en/accounting.json`.

**Registros (pontos de estrangulamento):** `server/src/lib/factory.ts`, `server/src/routes/accounting.ts`,
`server/src/routes/docs.paths.ts`, `server/public/openapi.json`,
`server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/prisma/schema.prisma`.

## 15. Frase de `executa`

> Executa o BRIEF `docs/accounting/BE-INCR-FECHAMENTO-ASSISTIDO-brief.md`, PRs 1 a 4, na ordem.

## 16. As cinco perguntas (OPS-001)

1. **Responde ao objetivo sob a letra?** O objetivo é o contador revisar em vez de montar (PRE-ADR §1, item 4). A lista
   com link e a trava entregam isso para o fechamento. As outras peças não estão aqui, e isso está dito no topo.
2. **Grau:** a tabela da §1 traz o grau por linha. Inferido: insumo ausente 2. Não verificado: insumos 1, 3, 4 e 5.
3. **Caso adversarial tentado:** "dá para furar a trava desligando o item?" Dava, porque `canClosePeriod` vale para
   todo usuário (fato 6). Por isso o liga/desliga exige quem pode passar por cima (escolha 8).
4. **Checagem que teria falhado:** o PRE-ADR definia "atual" como "nenhuma partida depois do `ranAt`". O lançamento não
   tem data de postagem (fato 19); a definição não era implementável. Trocada pela impressão do razão (§5.3).
5. **Verdade e risco nas duas primeiras linhas:** no topo.
