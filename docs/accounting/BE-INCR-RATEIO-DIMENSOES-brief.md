# BRIEF — rateio por centro de custo: tabela de percentuais, divisão na partida e rateio do mês em rascunho (RATEIO-DIMENSOES)

> **Verdade:** hoje não existe tabela de rateio nem rateio do mês (PRE-ADR-GERENCIAL G5; busca refeita: 0 ocorrências de
> `AllocationRule`, `AllocationRun`, `'allocation'` e `allocation-rules` em `server/src`, `schema.prisma`, `my-app/features`
> e `my-app/lib`, verificado). Este BRIEF cobre R1, R2, R4, R5 e R7 do PRE-ADR em 9 PRs, servidor e tela. **R3 (rateio no
> título) e R6 (aplicabilidade por eixo) ficam para um segundo BRIEF** (motivo em "Corte do nó").
> **Risco:** três pontos. (1) A base do `ADR-RATEIO-CALCULADO` §2, lida ao pé da letra (`Posted` e `Reconciled`), dobra o
> valor depois de um rateio desfeito: a simulação dá R$ 2.050,02 onde o certo é R$ 1.050,01 (escolha 1). (2) A mesma
> letra ("base ≤ 0 não gera rascunho") nunca rateia receita: o F-RD-1 ficou em (a), só despesa. (3) O rateio depende de
> quatro PRs de vizinhos que ainda não estão na `main` (a divisão por maior resto, `sumByAccountValueMonth`, o rascunho
> de sistema e o descarte).

```
RESUMO PARA O DONO
O QUE MUDA:     o dono cadastra "a despesa da Administração vai 60% para a Loja A e 40% para a Loja B". Ao lançar, um
                botão divide a linha. No fim do mês, o sistema faz a conta do que sobrou na Administração e deixa um
                rascunho; uma pessoa confere e aprova.
POR QUÊ:        linha 22 da régua. PRE-ADR-GERENCIAL §3.1 e ADR-RATEIO-CALCULADO, aceitos em 22/12 (F-GE-1 e F-GE-2 em a).
VALE PARA:      só o dono (como a contabilidade hoje). Funcionário e contador não alcançam as telas novas.
COMO FICA:      antes: rateio em planilha, digitado perna a perna. depois: tabela com vigência por mês, uma execução
                viva por regra e mês, aviso quando a despesa muda depois do rateio.
NÃO FAZ:        não lança nada sozinho, não muda o total de nenhuma conta, não cria conta, não rateia entre unidades.
CUSTO E RISCO:  9 PRs, 6 com revisão independente. 2 migrations só com tabela nova.
DECISÃO SUA:    nada. F-RD-1 (só despesa no rateio do mês) e F-RD-2 (só mês terminado) decididos pela sessão, por
                delegação sua: (a) nos dois.
```

## Contexto

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó [`RATEIO-DIMENSOES`](../plano/nos/RATEIO-DIMENSOES.md), incrementos R1, R2, R4, R5 e R7 do
  [`PRE-ADR-GERENCIAL`](../adr/PRE-ADR-GERENCIAL.md) §10.
- **Autorização:** dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na régua inteira"
  (`D-2026-12-22-LIDER-DE-MERCADO`). Campo `autorizacao` do nó: "Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código".
  F-GE-1: "Calcula e deixa rascunho (Recomendado)". Cobre exatamente este documento. **Não há `executa`.**
- **Insumos:** PRE-ADR-GERENCIAL §2, §3.1, §3.4, §5 a §10; [`ADR-RATEIO-CALCULADO`](../adr/ADR-RATEIO-CALCULADO.md);
  [`BE-INCR-ORCAMENTO`](BE-INCR-ORCAMENTO-brief.md) (base desta branch); lidos por `git show`, sem editar:
  `BE-INCR-PROVISOES-AGENDADAS` (`dev/brief-provisoes`), `BE-INCR-FECHAMENTO-ASSISTIDO` (`dev/brief-fechamento`) e os três
  BRIEFs de `dev/brief-fechamento-pecas`; o código da tabela abaixo.
- **Vizinhos:** consome dimensões, a divisão por maior resto (OR-2) e a consulta OR-18 do orçamento, o rascunho de sistema (PA-9) e o descarte (PA-17) das
  provisões e o maker-checker. É consumido pelo checklist do fechamento (`COST_ALLOCATION_POSTED`).

### O que existe hoje (lido nesta sessão)

Caminho `services/…`, `repositories/…`, `models/…`, `dtos/…`, `domain/…` parte de `server/src/features/accounting/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| E1 | `/api/dimensions` tem 7 rotas: catálogo e dois relatórios | `server/src/routes/dimensions.ts:21-29` | verificado |
| E2 | Os controllers de dimensões e de aprovação resolvem o escopo com `resolve` (só o dono). `resolveGovernance` (contador) aparece em 5 controllers: `accountingController`, `accountingPolicyVersionController`, `accountingReviewController`, `dataExchangeController`, `taxOptimizationController` | `server/src/controllers/dimensionController.ts:27`; `entryApprovalController.ts:31-103`; busca `resolveGovernance` em `server/src/controllers/*.ts`; unidade que não é de quem chama: 404 (`services/AccountingScopeResolver.ts:57-59`; `server/src/lib/errors.ts:488-490`) | verificado |
| E3 | `dimensions`, `entry-approvals` e `accounting` são famílias "só dono" no gate de funcionário, que responde 403 `MEMBER_ROUTE_NOT_ENABLED` | `server/src/middleware/tenantMemberGate.ts:62-99,131` | verificado |
| E4 | `canManageDimension`, `canReadDimension` e `canManageEntryApproval` só exigem ator no escopo | `policies/AccountingPolicy.ts:68-74,119-121` | verificado |
| E5 | `createDraft` grava `sourceType 'manual'`, `sourceId null` e `createdById` = quem chamou. A lista de linhas do rascunho tem mínimo 2 e **não tem teto** | `services/EntryApprovalService.ts:80-117`; `dtos/EntryApprovalDto.ts:40` | verificado |
| E6 | O estorno devolve o que já existe quando `reversedById` está preenchido ou quando acha `('reversal', id do original)`. **Quem estorna escolhe a data.** Só o encerramento libera a chave de origem depois do estorno | `services/PostingService.ts:649-661,705,718,775-788`; `dtos/PostingDto.ts:132` | verificado |
| E7 | O estorno copia as dimensões de cada perna e só recusa origem `ar.`/`ap.` | `services/PostingService.ts:638-645,757-769` | verificado |
| E8 | `LEDGER_STATUSES = ['Posted','Reconciled','Reversed']`; `Reversed` entra para o original e o estorno darem zero | `models/ledgerStatus.ts:7,18` | verificado |
| E9 | `splitCents` usa `number`, `Math.round` e joga a diferença na última parte. **Dá parte negativa:** 2 centavos em 4 pesos iguais → `[1,1,1,-1]` | `domain/splitCents.ts:8-21`; rodei o corpo da função em `node` | verificado |
| E10 | Só valor `ACTIVE` e folha pode etiquetar uma perna; o rascunho passa por essa checagem | `services/dimensionTagging.ts:28-45`; `schema.prisma:1471-1494` | verificado |
| E11 | O `sourceType` do `POST /api/accounting/post` é texto livre vindo do corpo | `dtos/PostingDto.ts:94` | verificado (o campo); inferido (que a rota o grava sem filtro) |
| E12 | A aba Aprovações lista rascunhos com `listEntries({ limit: 200 })` e filtra `Draft` no navegador | `my-app/features/accounting/components/EntryApprovalsPanel.tsx:246-260` | verificado |
| E13 | A linha do lançamento manual já tem seletor de dimensão por eixo | `my-app/features/accounting/components/JournalEntryModal.tsx:37,91-92,454-470` | verificado |
| E14 | Model com `deletedAt` precisa de classe em `PURGE_CLASS`; `contabil-fiscal` nunca é apagado | `server/src/jobs/PurgeDeletedRecords.ts:11-14,48-49` | verificado |
| E15 | Rota registrada sem bloco de documentação reprova; a contagem de paths é piso (`>= BASELINE`) | `server/src/__tests__/route-spec-wiring.test.ts:1-12`; `openapi-paths.test.ts:128-133` | verificado |
| E16 | Período: `FUTURE`, `OPEN`, `SOFT_CLOSED`, `HARD_CLOSED`; a linha do mês pode não existir | `services/PeriodService.ts:15-21`; fato 11 do BRIEF das provisões | verificado (estados); inferido (linha ausente) |
| E17 | Job de hora em hora no processo, com ator `PLATFORM` | `server/src/jobs/LegalParamsRecalcScheduler.ts`; `server/src/server.ts:16,59-62`; `services/TaxAssessmentRecalcService.ts:26` | verificado (existem); inferido (o molde, pelo BRIEF das provisões) |
| E18 | `sumByAccountValueMonth`, `createSystemDraft`, `discardSystemDraft`, `Discarded` e `closingChecks.ts` **não existem na `main`**: são OR-18, PA-9, PA-17 e FA-2 | BRIEFs vizinhos; busca de `sumByAccountValueMonth`, `createSystemDraft`, `discardSystemDraft`, `Discarded` e `closingChecks` em `server/src`: 0 | verificado |

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão, sem subagente)

A consulta completa está no PRE-ADR §4 e §5 (R-GE-1 a R-GE-4). Reabri só o ERPNext, no mesmo commit
(`frappe/erpnext@d22758970c61af330a666f1e2720eb8ed78750c4`, `version-16`):

**Dúvida:** (1) centro desativado ou sintético pode ser destino? (2) existe rateio periódico de saldo?
**Fonte:** (1) ERPNext; (2) nenhum dos dois.
**Regra adotada (D-2026-12-03-ODOO, fonte ERPNext):** (1) a tabela recusa centro que é grupo e centro desativado
(`cost_center_allocation.py:160-185`).
**Sem resposta:** (2). Vale a busca negativa do PRE-ADR §4. Por isso mês em curso (F-RD-2) e sinal da base (F-RD-1) foram forks.
**Contexto (não é regra):** o ERPNext divide a perna dentro do razão, a débito e a crédito (`general_ledger.py:210-245`).
**Opções configuráveis:** nenhuma encontrada no doctype.
**Onde vi:** os dois arquivos acima; o Odoo não foi reaberto (PRE-ADR §4, `odoo/odoo@6f8e8e43`).
**Busca negativa / configurações varridas:** não refiz; valem as do PRE-ADR §4. **Não olhei:** telas do ERPNext, `hooks.py`.
**No Luminaris:** destino tem de ser folha e `ACTIVE` ao gravar a versão (RD-9) e de novo ao calcular (RD-23).

### Corte do nó

Este BRIEF fica em R1, R2, R4, R5 e R7. R3 (centro ou regra na linha do título) e R6 (aplicabilidade por eixo) vão para o
segundo BRIEF ([`BE-INCR-RATEIO-TITULO-APLICABILIDADE`](BE-INCR-RATEIO-TITULO-APLICABILIDADE-brief.md)), em contexto novo: com os dois, este passaria de 800 linhas e de 13 PRs.
Ele não depende de fork daqui e reusa a prévia (RD-16). O que ele precisa ler:

- R3, entrada: `dtos/PayableDto.ts:241` (`CreatePayableSchema`; `:97` é o rateio do cabeçalho da nota, outra coisa) e
  `dtos/ReceivableDto.ts:42`. Nenhum dos dois aceita dimensão (PRE-ADR G6).
- R3, pernas: `services/PayableService.ts:472-474,1805` e `services/ReceivableService.ts:249,943` (`buildRecognitionInput`).
- R3, retomada: o reconhecimento é refeito **a partir da linha do título** (`PayableService.ts:1413,1490,2088`;
  `ReceivableService.ts:674,970`). O centro ou a divisão tem de estar gravado no título, senão a retomada o perde.
- R3, estorno: lançamento `ar.`/`ap.` só se estorna pelo título (`services/PostingService.ts:638-645`).
- R6: `server/prisma/schema.prisma:699` (`requiresDimension`); `services/dimensionTagging.ts:62-89`
  (`assertLegDimensions`); `services/PostingService.ts:356-363` (isenção do encerramento);
  `server/src/routes/accounting.ts:280` (rota da flag); regra R-GE-4 do PRE-ADR §5.

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **A base lê `LEDGER_STATUSES`** (E8), fora o encerramento, **e inclui o próprio rateio**. O resultado é "o que ainda
   está no centro de origem". Corrige o texto do ADR §2 item 1 e fecha, para o rateio, a lacuna `L-20261222-192509-0d92`.
   Simulação em "Desenho". O serviço importa a constante; não escreve lista própria.
2. **A conta é feita por conta contábil.** Regra com duas contas gera, para cada uma, a perna da origem e as dos
   destinos. É a única leitura que cumpre o R6 do ADR (o rateio não move valor entre contas).
3. **Divisão dos centavos: `splitByLargestRemainder`** (`domain/splitByLargestRemainder.ts`, criada no OR-2 do
   orçamento), com os pontos-base como pesos: `BigInt`, piso mais maior resto, empate pela ordem (ADR §2 item 2). Uma
   função só para os dois nós. Não usa `splitCents` (E9, lacuna `L-20261222-194043-fae2`).
4. **Contas e percentuais moram na versão**, não na regra. Versão usada por uma execução não muda nem sai (ADR R2).
   Versão sem uso pode ser removida. Origem e eixo não mudam depois de criados: trocar é arquivar e criar outra regra.
5. **Origem é um valor folha, exato** (sem somar filhos), ou "sem dimensão" (`sourceValueId` nulo).
6. **Uma conta e uma origem pertencem a no máximo uma regra mensal ativa.** Duas regras sobre o mesmo saldo rateariam
   duas vezes. Recusa: 400 `allocation_rule_overlap`.
7. **Refazer usa `seq`.** A chave de origem do rascunho é `<ruleId>:<AAAA-MM>:<seq>`. Depois do estorno ou do descarte a
   chave antiga continua ocupada (E6); a execução seguinte nasce com `seq + 1`. Não há `setSourceId` nem `findBySource`.
8. **"Viva"** é a execução `DRAFTED` cujo lançamento está `Draft`, `PendingApproval`, `Posted` ou `Reconciled` **e tem
   `reversedById` nulo**. O estado se lê no lançamento, pelo `entryId` da execução.
9. **Descarte: o mesmo mecanismo das provisões** (F-PA-1 (a), PA-17). Este BRIEF só acrescenta `'allocation'` a
   `DISCARDABLE_SOURCE_TYPES` e grava a execução `DISCARDED` na mesma transação. Não nasce outro estado nem outra rota
   de aprovação.
10. **O rascunho nasce com `createdById = PLATFORM`** (PA-9), também pelo botão. Quem pediu fica em `requestedById`.
    Com segregação ligada, quem envia não aprova (regra de hoje, intacta).
11. **Desfazer é o estorno de hoje** (`POST /api/accounting/reverse`). A tela preenche a data do estorno com a data do
    rascunho. Estorno com data em outro mês não é recusado (não mexo no `reverseEntry`): a tela marca a execução como
    "estornada fora do mês" e o valor volta para a base do mês em que o estorno caiu.
12. **Data do rascunho:** último dia do mês rateado. Histórico: `Rateio <código> <AAAA-MM> (execução <seq>)`.
13. **Mês fechado:** `SOFT_CLOSED` ou `HARD_CLOSED` → execução `SKIPPED` com `PERIOD_CLOSED`. Linha de período ausente
    ou `OPEN`: o rascunho nasce. Quem recusa de verdade é a aprovação, que confere o período na transação dela.
14. **A base é lida antes da transação.** Um lançamento que entre no intervalo cai no aviso de "base mudou" (F-GE-2 (a)).
15. **A agenda roda só para o mês anterior, uma vez por regra.** Não refaz, não repete `SKIPPED`. Liga e desliga é o
    campo `monthly` da regra, entidade própria: não mora em `AccountingScopeSettings`.
16. **Rascunho editado depois do cálculo** não é recusado (a edição de rascunho é a de hoje). O detalhe marca
    `editedAfterCalc` quando o crédito da origem no rascunho difere da base gravada.
17. **Rotas em `/api/dimensions`**, família "só dono" (E3), com `resolve` (E2). **`tenantMemberGate.ts` não muda; nenhum
    controller novo usa `ownerUserId` nem `resolveGovernance`.** Funcionário e contador não alcançam.
18. **Tetos, todos recusam com 400:** 200 regras ativas por unidade; 20 contas e 20 destinos por versão (até 420 pernas
    por rascunho); 60 versões por regra.
19. **Código de regra arquivada continua ocupado** (`@@unique` com soft-delete): criar com o mesmo código dá 400
    `allocation_rule_code_taken`. `AllocationRule` entra em `PURGE_CLASS` como `contabil-fiscal` (E14).
20. **Arquivar centro usado em regra ativa não é recusado** (`DimensionService` não muda). A lista de regras mostra o
    aviso; a prévia responde 400 e o rateio do mês vira `SKIPPED`, os dois dizendo qual centro.
21. **Índice (R7):** a pessoa digita quantidade por destino (até 3 casas). O servidor converte em pontos-base com a mesma
    função de maior resto e guarda a quantidade digitada ao lado, só para mostrar.
22. **Aba nova `rateio`** no `AccountingView`, com "Regras" e "Rateio do mês". A 375 px as tabelas viram cartões.

## Desenho

**Modelos (Prisma).** Todos com `userId` e `unitId`.

| Modelo | Campos | Trava |
|---|---|---|
| `AllocationRule` | `code`, `name`, `definitionId`, `sourceValueId?`, `monthly`, `status` (`ACTIVE`, `ARCHIVED`), `createdById`, `deletedAt` | `@@unique([userId, unitId, code])` |
| `AllocationRuleVersion` | `ruleId`, `validFromYm`, `createdById` | `@@unique([ruleId, validFromYm])`; sem soft-delete |
| `AllocationRuleVersionAccount` | `versionId`, `accountId` | `@@unique([versionId, accountId])` |
| `AllocationRuleVersionLine` | `versionId`, `position`, `valueId`, `basisPoints`, `quantityMilli?` | `@@unique([versionId, valueId])` |
| `AllocationRun` | `ruleId`, `versionId?`, `yearMonth`, `seq`, `baseCents` (BigInt), `entryId?` (único), `outcome` (`DRAFTED`, `SKIPPED`, `DISCARDED`), `reason?`, `origin` (`BUTTON`, `SCHEDULE`), `requestedById`, `discardReason?` | `@@unique([ruleId, yearMonth, seq])`; sem soft-delete |

**A conta do mês, com números.** Regra `ADM`: origem "Administração", conta `4.1`, 60 % Loja A e 40 % Loja B. Mês 2027-01.

| Passo | Lançamentos no razão em 2027-01 | "Ainda na origem" (débito − crédito, `LEDGER_STATUSES`) |
|---|---|---|
| 1. Despesas do mês | D `4.1` Adm 1.000,01 | 1.000,01 |
| 2. Execução 1 (rascunho) | nada entra (rascunho não está na lista) | 1.000,01 |
| 3. Aprovada | C `4.1` Adm 1.000,01 · D Loja A 600,01 · D Loja B 400,00 | 0,00 |
| 4. Despesa atrasada | D `4.1` Adm 50,00 | 50,00 → aviso "falta ratear R$ 50,00" |
| 5. Desfeita (estorno em 31/01) | original vira `Reversed`; estorno `Posted`: D Adm 1.000,01 · C A 600,01 · C B 400,00 | 1.050,01 |
| 6. Execução 2 (`seq` 2) | C Adm 1.050,01 · D Loja A 630,01 · D Loja B 420,00 | 0,00 depois de aprovada |

Centavos do passo 3: 100.001 × 6.000 ÷ 10.000 = 60.000,6 → piso 60.000; 40.000,4 → piso 40.000; sobra 1 centavo, que vai
para o maior resto (Loja A). **Pela letra do ADR** (`Posted` e `Reconciled`), o passo 5 somaria só o estorno:
1.050,01 + 1.000,01 = **2.050,02**. Em todos os passos o saldo de `4.1` na empresa é o das despesas: 1.000,01 e depois
1.050,01. **O rateio soma zero em cada conta.**

**Passos de `run(regra, mês, origem)`:**

1. Confere a permissão, o mês (terminado na data da unidade, F-RD-2 (a)) e a regra (`ACTIVE`, `monthly`).
2. Lê a versão vigente, o período, as contas, os destinos e a base por conta (OR-18, um mês, o eixo da regra).
3. **Numa transação:** lê a última execução da regra e do mês e o estado do lançamento dela. Viva → devolve (200). Senão
   grava a execução com `seq` = maior + 1. Com base, chama `createSystemDraft(tx, …)` (PA-9) com
   `sourceType 'allocation'` e a chave da escolha 7, e grava o `entryId`. Sem base ou com desvio: `SKIPPED` com motivo.
   Se a última já é `SKIPPED`, atualiza o motivo dela em vez de criar outra.
4. Chave repetida (`P2002`): relê e devolve a execução vencedora. Chave ocupada sem execução (E11): 400
   `allocation_source_key_taken`, nada gravado.

**Cai no meio?** Execução e rascunho nascem na mesma transação; descarte e execução `DISCARDED`, também. O estorno é
do `reverseEntry`, numa transação dele, e não grava nada na execução (escolha 8). **Não há passo com dois commits**,
então não há retomada. `postEntry` não é chamado por nenhum arquivo deste BRIEF.

**Check do fechamento `COST_ALLOCATION_POSTED`** (o id já está reservado no BRIEF do fechamento, FA-5). Para o mês P:
*não se aplica* (`NO_DATA`) sem regra mensal ativa com versão vigente em P e sem execução em P. *Pendente, recusa*
(`FAIL`), contagem = execuções vivas com lançamento `Draft` ou `PendingApproval` + regras mensais ativas sem execução
viva e com base maior que zero. *Aviso* (`WARN`): execução viva lançada e base atual diferente de zero (F-GE-2 (a): só
avisa). *Ok* nos outros casos. `resolveTab = 'rateio'`. **Quem acrescenta é este BRIEF** (RD-PR-8), como o PA-19 faz
com `PROVISIONS_POSTED`.

## Checklist numerado (um commit por item, id no título)

### RD-PR-0 — contrato (DTO e funções puras)

- **RD-1.** `models/Allocation.model.ts`: `ALLOCATION_SOURCE_TYPE = 'allocation'`, estados, motivos de `SKIPPED`
  (`NO_BASE`, `NO_VERSION`, `PERIOD_CLOSED`, `ACCOUNT_UNAVAILABLE`, `DIMENSION_UNAVAILABLE`), tetos (escolha 18) e
  `allocationSourceId(ruleId, yearMonth, seq)`.
- **RD-2.** `dtos/AllocationDto.ts` (todos `.strict()`), teste e snapshot de DTO. O teste prova que `condition`,
  `formula`, `expression`, `trigger` e `autoPost` são recusados em regra e em versão (ADR R3 e R4).
- **RD-3.** Teste de propriedade do rateio sobre `splitByLargestRemainder` (OR-2), com pontos-base como pesos: soma =
  total e nenhuma parte negativa, para totais de 0 a 10^13 e de 1 a 20 partes; e o caso 100.001 com 6.000 e 4.000 →
  60.001 e 40.000. **Não cria função de divisão.** Só começa com o OR-PR-0 na `main`.
- **RD-4.** `domain/allocation/quantitiesToBasisPoints.ts`: quantidades em milésimos → pontos-base que somam 10.000,
  chamando a mesma função (total 10.000, pesos = quantidades).
- **RD-5.** `domain/allocation/buildAllocationLegs.ts`: bases por conta, origem e linhas → pernas. Conta com base ≤ 0
  fica fora (F-RD-1 (a)). Teste: cada conta fecha em zero e débito total = crédito total.

### RD-PR-1 — regra e versão: dado, serviço e rotas

- **RD-6.** Migration só com `CREATE TABLE` (os quatro modelos de regra), o `schema.prisma` e a classe `BLOCKING` deles em
  `accountingResetClassification.ts` (o teste-guarda reprova modelo com `unitId` fora da lista).
- **RD-7.** `AllocationRuleRepository` e interface. Toda leitura filtra `userId` e `unitId`; toda escrita aceita `tx`.
- **RD-8.** `AllocationRuleService`: criar, listar, ler, arquivar. Eixo `ACTIVE` do escopo; origem folha e `ACTIVE` do
  mesmo eixo, ou nula; teto de regras contado na transação. Eventos `allocation.rule_created` e
  `allocation.rule_archived` no `auditCanonical.ts`; `AllocationRule` em `PURGE_CLASS`; fábrica.
- **RD-9.** Versões: `addVersion` e `removeVersion`. Soma exata de 10.000; destinos distintos, folha, `ACTIVE`, do eixo,
  diferentes da origem; contas folha, não excluídas, de resultado (e só despesa se `monthly`, F-RD-1 (a)); sem cascata
  (R-GE-3) e sem sobreposição (escolha 6), **conferidas na mesma transação da escrita**. Aceita `basisPoints` ou
  `quantities` (RD-4), nunca os dois. Eventos `allocation.version_created` e `allocation.version_removed`.
- **RD-10.** `server/src/controllers/allocationController.ts`, 5 paths em `routes/dimensions.ts`,
  `routes/docs/dimensions.paths.ts` e `server/public/openapi.json`.
- **RD-11.** Acceptance das rotas (critérios 1, 3, 15 a 17, 24 a 27); as validações da regra se provam aqui e na
  integração, sem arquivo de teste de unidade do serviço.

### RD-PR-2 — tela das regras

- **RD-12.** `my-app/lib/services/allocations.service.ts`.
- **RD-13.** Aba `rateio` no `AccountingView`, casca `AllocationPanel` e `AllocationRulesPanel` (lista, estados).
- **RD-14.** `AllocationRuleFormModal`: regra e versão; modo percentual ou quantidade; soma ao vivo; botão de gravar só
  com 100,00 %.
- **RD-15.** Textos pt e en; vitest dos dois componentes.

### RD-PR-3 — rateio na partida

- **RD-16.** `AllocationRuleService.preview(scope, ruleId, { date, accountId, amountCents, side })`: pura sobre a versão
  vigente no mês de `date`; não lê o razão; devolve as linhas com `dimensions`. Não exige `monthly`.
- **RD-17.** `POST /api/dimensions/allocation-rules/:id/preview`, documentação e `openapi.json`; acceptance.
- **RD-18.** `JournalEntryModal`: botão "Ratear" na linha com conta e valor. Troca a linha pelas linhas da prévia, que
  seguem editáveis. Nada da regra é gravado no lançamento.
- **RD-19.** Vitest do botão e textos pt e en.

### RD-PR-4 — rateio do mês: execução, rascunho e descarte (sem rota)

Só começa com OR-PR-3 do orçamento e os PR-2 e PR-4 das provisões na `main`.

- **RD-20.** Migration só com `CREATE TABLE allocation_runs`, o `schema.prisma` e a classe `BLOCKING` em `accountingResetClassification.ts`.
- **RD-21.** `AllocationRunRepository` e interface (`findLatest`, `create`, `updateSkipped`, `markDiscarded`, todos com `tx`).
- **RD-22.** `AllocationRunService.run` (passos do "Desenho"). Depende só de `IPostingRepository`, dos repositórios do
  rateio e da porta `IScheduledDraftWriter`. Um teste de tipo prova que `postEntry`, `submitForApproval` e
  `approveEntry` não estão ao alcance do serviço.
- **RD-23.** Desvios com registro (`SKIPPED`), cada um com teste: os cinco motivos do RD-1.
- **RD-24.** `discard(scope, runId, { reason, expectedVersion })`: execução `DRAFTED` com lançamento `Draft` → numa
  transação, `discardSystemDraft` (PA-17) e execução `DISCARDED`. Acrescenta `'allocation'` a
  `DISCARDABLE_SOURCE_TYPES`. Evento `allocation.run_discarded`; `allocation.run_drafted` e `allocation.run_skipped` no RD-22.
- **RD-25.** Travas na regra, com a execução: versão nova com `validFromYm` em mês que tem execução viva → 400
  `allocation_month_already_allocated`; remover versão usada → 400 `allocation_version_in_use`; arquivar regra com
  rascunho aberto → 400 `allocation_rule_has_open_draft`.
- **RD-26.** `monthView(scope, yearMonth)`: por regra mensal, a execução mais recente, se é viva, a base atual, a base
  rateada e as marcas `baseChanged`, `reversedOutsideMonth` e `editedAfterCalc`.
- **RD-27.** `server/src/jobs/measureAllocationRunCli.ts`: semeia 50 mil lançamentos, roda `run` 20 vezes em regras
  diferentes e imprime o p95. Acima de 3 s: propõe índice no PR e não mergeia sem ele.

### RD-PR-5 — rotas do rateio do mês

- **RD-28.** `GET` e `POST /api/dimensions/allocation-runs`, `GET /…/allocation-runs/:id`,
  `POST /…/allocation-runs/:id/discard`; documentação e `openapi.json`.
- **RD-29.** Acceptance (critérios 5 a 12, 18 a 25).

### RD-PR-6 — tela do rateio do mês

- **RD-30.** `AllocationMonthPanel`: seletor de mês, uma linha por regra, botão "Calcular", estado do rascunho, aviso
  de base mudada com os dois valores.
- **RD-31.** `AllocationRunDetail`: pernas do rascunho, "Enviar para aprovação" (rota de hoje), "Descartar" (com
  motivo), "Desfazer" (estorno de hoje, data preenchida) e o caminho "desfazer e refazer". Não depende da lista de
  rascunhos da aba Aprovações (E12).
- **RD-32.** Textos pt e en; vitest dos dois componentes.

### RD-PR-7 — agenda mensal

- **RD-33.** `AllocationRunService.runDue(limite = 200)`: por unidade com regra mensal ativa, o mês anterior ao corrente
  da unidade; chama `run` com origem `SCHEDULE` e ator `PLATFORM` só onde **não há nenhuma execução**. Erro inesperado
  vai ao log e conta em `falhas`; não vira `SKIPPED`.
- **RD-34.** `server/src/jobs/AllocationMonthlyScheduler.ts` (molde E17), `ALLOCATION_MONTHLY_INTERVAL_MS` (padrão
  3.600.000) e `…_INITIAL_DELAY_MS` (60.000) no `.env.example`; `start()` em `server/src/server.ts`.

### RD-PR-8 — item do checklist do fechamento

Só começa com o PR-1 do `FECHAMENTO-ASSISTIDO` na `main`.

- **RD-35.** `AllocationRunService.closingStatus(scope, yearMonth)` com a regra do "Desenho".
- **RD-36.** Troca a leitura de `COST_ALLOCATION_POSTED` em `models/closingChecks.ts` e baixa em um a contagem do teste
  dos checks reservados (FA-5). Fábrica.
- **RD-37.** Textos pt e en dos `detailCode` (`ALLOCATION_DRAFT_PENDING`, `ALLOCATION_NOT_RUN`, `ALLOCATION_BASE_CHANGED`).

## Critérios de aceite (DoR)

Caminho feliz e regras:

1. **Dado** um eixo com Administração, Loja A e Loja B ativos e folha, **quando** o dono cria a regra `ADM` e uma versão
   `2027-01` com a conta `4.1` e 6.000 + 4.000 pontos-base, **então** a resposta é 201 e a leitura devolve a regra com
   a versão — *Verificação:* acceptance
2. **Dado** a regra do critério 1, **quando** a prévia recebe `4.1`, R$ 100,00 a débito e data em 2027-01, **então**
   devolve duas linhas, 60,00 na Loja A e 40,00 na Loja B, e nada é gravado — *Verificação:* acceptance
3. **Dado** uma versão com quantidades 150, 100 e 50, **quando** é gravada, **então** os pontos-base são 5.000, 3.333 e
   1.667 e somam 10.000 — *Verificação:* unit e acceptance
4. **Dado** valores de 0 a 10^13 centavos e de 1 a 20 partes sorteadas, **quando** `splitByLargestRemainder` divide,
   **então** a soma das partes é igual ao total e nenhuma parte é negativa — *Verificação:* unit (propriedade)
5. **Dado** R$ 1.000,01 lançados em `4.1` na Administração em 2027-01, **quando** o dono pede o rateio do mês,
   **então** nasce a execução 1 `DRAFTED` e um lançamento `Draft`, datado de 2027-01-31, origem `allocation`, com
   C 1.000,01 na Administração, D 600,01 na Loja A e D 400,00 na Loja B, e o balancete não muda — *Verificação:* acceptance
6. **Dado** o rascunho do critério 5 enviado e aprovado por pessoa, **quando** se lê o balancete e a DRE de 2027-01,
   **então** o saldo de cada conta é igual, centavo a centavo, ao de antes do rateio, e o relatório por dimensão mostra
   0,00 na Administração — *Verificação:* acceptance
7. **Dado** a execução aprovada e uma despesa nova de R$ 50,00 na Administração no mesmo mês, **quando** a tela do mês
   é lida, **então** a regra vem com `baseChanged`, base atual 50,00, e nenhum rascunho novo existe — *Verificação:* acceptance
8. **Dado** o estado do critério 7 e o lançamento estornado com data 2027-01-31, **quando** o dono pede o rateio de
   novo, **então** nasce a execução 2 com base 1.050,01 (não 2.050,02), chave `…:2027-01:2`, e a execução 1 continua
   gravada — *Verificação:* acceptance
9. **Dado** uma execução `DRAFTED` com lançamento `Draft`, **quando** o dono descarta com motivo, **então** o lançamento
   fica `Discarded`, a execução `DISCARDED`, o balancete não muda e o próximo pedido cria a execução seguinte — *Verificação:* acceptance
10. **Dado** uma unidade com regra mensal ativa e nenhuma execução no mês anterior, **quando** o job roda duas vezes,
    **então** existe uma execução com origem `SCHEDULE` e nenhum lançamento `PendingApproval` ou `Posted` de origem
    `allocation` — *Verificação:* integration
11. **Dado** um rascunho de rateio parado no mês, **quando** o checklist do fechamento roda, **então**
    `COST_ALLOCATION_POSTED` vem `FAIL`, `count = 1`, `resolveTab = 'rateio'`; sem regra mensal, vem `NOT_APPLICABLE`
    com `NO_DATA`; com base mudada depois de lançado, vem `WARN` — *Verificação:* integration

Negativos e bordas:

12. **Dado** uma execução viva, **quando** o mesmo pedido chega de novo, **então** a resposta é 200 com a mesma execução
    e há um só lançamento de origem `allocation` no mês — *Verificação:* acceptance
13. **Dado** nenhuma execução, **quando** dois pedidos iguais chegam ao mesmo tempo, **então** existe uma execução e um
    rascunho, e os dois recebem a mesma execução — *Verificação:* integration (`Promise.all`, `--runInBand`)
14. **Dado** uma execução estornada, **quando** dois pedidos de refazer chegam ao mesmo tempo, **então** existe uma só
    execução 2 — *Verificação:* integration
15. **Dado** percentuais que somam 9.999 ou 10.001, destino repetido, destino igual à origem, destino sintético ou
    arquivado, conta de balanço ou conta sintética, **quando** a versão é gravada, **então** cada caso responde 400 com
    código próprio e nada é gravado — *Verificação:* acceptance
16. **Dado** a regra A com destino Loja A, **quando** se cria a regra B com origem Loja A (ou o contrário), **então**
    400 `allocation_rule_cascade`; **e dado** duas regras mensais com a mesma origem e a conta `4.1`, **então** 400
    `allocation_rule_overlap` — também quando as duas gravações chegam juntas — *Verificação:* acceptance e integration
17. **Dado** uma versão usada por execução, **quando** se tenta removê-la, **então** 400 `allocation_version_in_use`;
    **e dado** execução viva em 2027-01, **quando** se grava versão com `validFromYm` 2027-01, **então** 400
    `allocation_month_already_allocated` — *Verificação:* acceptance
18. **Dado** base zero ou negativa em todas as contas, **quando** se pede o rateio, **então** a execução é `SKIPPED`
    com `NO_BASE`, sem lançamento; pedir de novo não cria outra linha `SKIPPED` — *Verificação:* acceptance
19. **Dado** o mês `SOFT_CLOSED` ou `HARD_CLOSED`, **quando** se pede o rateio, **então** `SKIPPED` com
    `PERIOD_CLOSED`; reaberto o mês, o pedido seguinte cria o rascunho — *Verificação:* acceptance
20. **Dado** um destino arquivado depois de gravada a versão, **quando** se pede a prévia, **então** 400
    `allocation_dimension_unavailable` com o código do centro; **quando** se pede o rateio do mês, **então** `SKIPPED`
    com `DIMENSION_UNAVAILABLE`. O mesmo para conta excluída ou tornada sintética — *Verificação:* acceptance
21. **Dado** um lançamento de rateio estornado com data em 2027-02, **quando** a tela de 2027-01 é lida, **então** a
    execução vem com `reversedOutsideMonth` e a base de 2027-02 inclui o valor que voltou — *Verificação:* acceptance
22. **Dado** um lançamento já gravado com a chave `<regra>:2027-01:1` por outra rota, **quando** se pede o rateio,
    **então** 400 `allocation_source_key_taken` e nenhuma execução é gravada — *Verificação:* integration
23. **Dado** o rascunho em `PendingApproval` ou lançado, **quando** se pede o descarte, **então** 400
    `allocation_draft_not_discardable` e nada muda; mês ainda em curso (F-RD-2 (a)) → 400
    `allocation_month_not_finished` — *Verificação:* acceptance
24. **Dado** duas unidades com regras e lançamentos, **quando** a unidade A lista, calcula ou lê execução da B pelo id,
    **então** não vê nada da B e recebe 404 — *Verificação:* acceptance
25. **Dado** um funcionário (membro do tenant) e um contador ativo do dono, **quando** chamam qualquer rota nova,
    **então** o funcionário recebe 403 `MEMBER_ROUTE_NOT_ENABLED`; o contador recebe 404 `UNIT_NOT_FOUND` com a unidade
    do dono e 400 se mandar `ownerUserId` (campo desconhecido); nenhum recebe 401 nem dado, e `tenantMemberGate.ts` não
    tem diff — *Verificação:* acceptance
26. **Dado** um contador ativo na unidade, **quando** o dono cria regra, versão e pede o rateio, **então** recebe 201 ou
    200, nunca 409 — *Verificação:* acceptance
27. **Dado** um corpo com `condition`, `formula` ou `autoPost`, **quando** chega a qualquer rota de regra, **então** 400
    por campo desconhecido — *Verificação:* unit (snapshot de DTO) e acceptance

Tela (checklist binário):

- [ ] Cada painel novo mostra os quatro estados: vazio com chamada para criar, carregando, erro com botão "Tentar de
      novo" e sem permissão (403) — *Verificação:* vitest
- [ ] A 375 px de largura nenhum painel tem rolagem horizontal da página; as tabelas viram cartões — *Verificação:* vitest e `runbook-tela`
- [ ] Criar regra, gravar versão, calcular, descartar e desfazer se completam só com teclado (Tab, Enter, Esc), com
      foco visível e retorno do foco ao fechar o modal — *Verificação:* vitest
- [ ] Toda chave nova existe em `pt` e `en` — *Verificação:* teste de paridade i18n
- [ ] O botão de gravar a versão fica desabilitado enquanto a soma não é 100,00 %, e a soma aparece ao lado — *Verificação:* vitest
- [ ] "Ratear" troca uma linha de R$ 100,00 por duas, de 60,00 e 40,00, com o centro preenchido, e as duas seguem
      editáveis — *Verificação:* vitest

- [ ] **Não funcional:** prévia p95 ≤ 500 ms; `run` por regra p95 ≤ 3 s com 50 mil lançamentos na unidade (destino §14),
      medido por `measureAllocationRunCli.ts` em 20 chamadas; leitura do mês com 200 regras ≤ 3 s — *Verificação:* RD-27, valor no corpo do PR

## Bordas, por contrato

| Borda | Regra e versão | Prévia | Rateio do mês | Descarte |
|---|---|---|---|---|
| Dado antigo | não há; lançamento de antes não muda | — | mês sem versão vigente: `SKIPPED NO_VERSION` | rascunho `manual` não é descartável aqui |
| Repetição | mesmo código: 400 | pura | 200 com a mesma execução | segunda vez: 400 (já `DISCARDED`) |
| Concorrência | `@@unique` + checagem na transação | — | `@@unique` da execução e do razão; o perdedor recebe a vencedora | CAS por `expectedVersion` do lançamento |
| Uso errado | id de outro escopo: 404; corpo inválido: 400 | regra arquivada: 400 | regra sem `monthly`: 400 `allocation_rule_not_monthly` | motivo fora de 10 a 500: 400 |
| Quem pode | `canManageDimension` | `canReadDimension` | `canManageEntryApproval` | `canManageEntryApproval` |
| Contagem | 200 regras, 60 versões, 20 + 20 linhas; contadas na transação; **recusam** | — | uma viva por regra e mês | — |
| Efeito ao lado | eventos `allocation.*` | nenhum | um `JournalEntry` `Draft`, `entry.drafted` (PA-9) | `entry.discarded` (PA-17) |
| Formato gravado | `validFromYm` e `yearMonth`: `AAAA-MM` | — | `sourceId` = `<ruleId>:<AAAA-MM>:<seq>` | — |

## Contratos (esboço)

```ts
const Ym = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const CreateAllocationRuleSchema = z.object({
  unitId: z.string().min(1), code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(120),
  definitionId: z.string().min(1), sourceValueId: z.string().min(1).nullable(), monthly: z.boolean(),
}).strict();
export const AllocationVersionLineSchema = z.object({
  valueId: z.string().min(1),
  basisPoints: z.number().int().min(1).max(10_000).optional(),
  quantity: z.string().regex(/^\d{1,9}(\.\d{1,3})?$/).optional(),   // R7; nunca junto com basisPoints
}).strict();
export const CreateAllocationVersionSchema = z.object({
  unitId: z.string().min(1), validFromYm: Ym,
  accountIds: z.array(z.string().min(1)).min(1).max(20),
  lines: z.array(AllocationVersionLineSchema).min(1).max(20),
}).strict();   // superRefine: todas com basisPoints (soma 10 000) ou todas com quantity (soma > 0)
export const AllocationPreviewSchema = z.object({
  unitId: z.string().min(1), date: DateOnly, accountId: z.string().min(1),
  amountCents: z.number().int().min(1).max(MAX_CENTS), side: z.enum(['debit', 'credit']),
}).strict();
export const RunAllocationSchema = z.object({ unitId: z.string().min(1), ruleId: z.string().min(1), yearMonth: Ym }).strict();
export const DiscardAllocationRunSchema = z.object({
  unitId: z.string().min(1), reason: z.string().trim().min(10).max(500), expectedVersion: z.number().int().min(1),
}).strict();
export const AllocationRunViewSchema = z.object({
  id: z.string(), ruleId: z.string(), versionId: z.string().nullable(), yearMonth: Ym, seq: z.number().int().min(1),
  outcome: z.enum(['DRAFTED', 'SKIPPED', 'DISCARDED']), reason: z.string().nullable(),
  origin: z.enum(['BUTTON', 'SCHEDULE']), baseCents: z.string(),            // BigInt como texto
  entryId: z.string().nullable(), entryStatus: z.string().nullable(), live: z.boolean(),
  currentBaseCents: z.string(), baseChanged: z.boolean(), reversedOutsideMonth: z.boolean(), editedAfterCalc: z.boolean(),
}).strict();
```

Rotas (todas sob `/api/dimensions`, com `unitId` obrigatório): `GET|POST /allocation-rules` · `GET /allocation-rules/:id` ·
`POST /allocation-rules/:id/archive` · `POST /allocation-rules/:id/versions` ·
`POST /allocation-rules/:id/versions/:versionId/remove` · `POST /allocation-rules/:id/preview` ·
`GET|POST /allocation-runs` · `GET /allocation-runs/:id` · `POST /allocation-runs/:id/discard`. São **9 paths novos**
(5 no RD-PR-1, 1 no RD-PR-3, 3 no RD-PR-5). O piso `BASELINE` não é alterado por ninguém (E15).

## Testes-guarda que falhariam hoje

Critérios 5 e 12 a 14 (não há execução nem trava), 8 (a base pela letra do ADR dá 2.050,02), 4 (com `splitCents` a
propriedade falha em 2 centavos e 4 partes), 9 (não há descarte), 11 (o item responde sempre `PIECE_NOT_BUILT`), 25 (as
rotas não existem) e 27 (não há DTO).

## Fases

Nenhuma peça quebra a `main` sozinha: tudo é aditivo. **Não precisa de `integration/*`.**

| PR | Itens | O que se testa junto | Revisão | Onde a sessão fecha |
|---|---|---|---|---|
| RD-PR-0 | RD-1 a 5 | contrato e contas puras, sobre a função do OR-2 | obrigatória | handoff após os critérios 3, 4 e 27 (unit) |
| RD-PR-1 | RD-6 a 11 | regra e versão, do banco à rota | obrigatória | handoff após 1, 15 a 17, 24 a 27 |
| RD-PR-2 | RD-12 a 15 | tela das regras contra a API | verde | handoff após o checklist de tela |
| RD-PR-3 | RD-16 a 19 | prévia e botão "Ratear" | obrigatória (dinheiro) | handoff após 2 e 20 (prévia) |
| RD-PR-4 | RD-20 a 27 | execução, rascunho, descarte, pelo serviço | obrigatória | handoff após 13, 14, 22 e a medição |
| RD-PR-5 | RD-28, 29 | o mês pela rota | obrigatória | handoff após 5 a 9, 12, 18 a 21, 23 |
| RD-PR-6 | RD-30 a 32 | tela do mês contra a API | verde | handoff após o checklist de tela |
| RD-PR-7 | RD-33, 34 | agenda | obrigatória | handoff após o critério 10 |
| RD-PR-8 | RD-35 a 37 | item do fechamento | o que `classe-risco` disser | fecha o BRIEF, critério 11 |

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes |
|---|---|---|---|
| 0 | soma das partes = total; nenhuma parte negativa; cada conta fecha em zero | `cd server && npx jest src/features/accounting/domain/allocation src/features/accounting/dtos/__tests__/AllocationDto.test.ts --selectProjects unit` | sem `number` em dinheiro; todo esquema `.strict()`; `splitCents.ts` e `splitByLargestRemainder.ts` sem diff; nenhuma outra função de divisão |
| 1 | sem cascata, sem sobreposição, também em paralelo | `npx jest src/controllers/__tests__/allocationRules --selectProjects acceptance` e a integração com `--runInBand` | checagem e escrita na mesma transação; `tenantMemberGate.ts`, `DimensionService.ts` e `PostingService.ts` sem diff; nenhum `resolveGovernance` no controller |
| 2, 6 | estados, 375 px, teclado, pt/en | `cd my-app && npx vitest run features/accounting/components/allocation` e build de produção | paridade de chaves; nenhuma conta de dinheiro em ponto flutuante |
| 3 | prévia não grava e não lê o razão | `npx jest src/controllers/__tests__/allocationPreview --selectProjects acceptance`; vitest do `JournalEntryModal` | o lançamento gravado não leva id de regra; `PostingDto.ts` sem diff |
| 4 | uma viva por regra e mês; base 1.050,01 depois de desfazer; nada postado pelo sistema | `npx jest src/features/accounting/services/__tests__/AllocationRunService --selectProjects unit` e a integração com `--runInBand`; `npx ts-node src/jobs/measureAllocationRunCli.ts` | `LEDGER_STATUSES` importada; nenhum `postEntry`, `submitForApproval` ou `approveEntry` no serviço; leitura de execução viva exige `reversedById` nulo; nenhum `findBySource` |
| 5 | repetição devolve 200; total por conta igual antes e depois | `npx jest src/controllers/__tests__/allocationRuns --selectProjects acceptance`; `npx jest src/__tests__/route-spec-wiring.test.ts src/__tests__/openapi-paths.test.ts --selectProjects unit` | `BASELINE` sem diff; rota nova sem `ownerUserId` |
| 7 | duas passadas, uma execução; nada enviado nem aprovado | integração `AllocationRunService.runDue` com `--runInBand` | o job chama a mesma função do botão; sem retry de `SKIPPED` |
| 8 | `FAIL`, `WARN`, `NOT_APPLICABLE` e `PASS` do item | o teste do checklist do vizinho e a integração `closingStatus` | os outros checks sem mudança |

### Fichas prontas (uma por PR)

Comum a todas: **Destino** `main` · **Se der errado** `git revert` do squash (nada no razão depende do rateio).

| PR | Branch | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto |
|---|---|---|---|---|---|---|
| RD-PR-0 | `dev/rateio-pr0-contrato` | snapshot de DTO (todo PR de contrato do dia) | PRE-ADR-GERENCIAL e ADR-RATEIO-CALCULADO na `main`; espera o OR-PR-0 do orçamento | 9 arquivos, ~480 linhas | revisor | nada muda para quem usa |
| RD-PR-1 | `dev/rateio-pr1-regra` | `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `PurgeDeletedRecords.ts`, `openapi.json` | espera RD-PR-0 | 15 arquivos, ~780 linhas | revisor | API de regras no ar, sem tela; migration antes do código |
| RD-PR-2 | `dev/rateio-pr2-tela-regras` | `AccountingView.tsx`, `accounting.json` pt e en (OR-PR-4, PR-6 das provisões) | espera RD-PR-1 | 9 arquivos, ~750 linhas | verde | aba "Rateio" aparece para o dono |
| RD-PR-3 | `dev/rateio-pr3-partida` | `JournalEntryModal.tsx`, `openapi.json`, locales | espera RD-PR-1 e RD-PR-2 | 13 arquivos, ~650 linhas | revisor | botão "Ratear" no lançamento manual |
| RD-PR-4 | `dev/rateio-pr4-mes` | `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `EntryApprovalService.ts` (PR-4 das provisões) | espera RD-PR-1, OR-PR-3, PR-2 e PR-4 das provisões | 14 arquivos, ~800 linhas | revisor | nada muda; anotar o p95 no PR |
| RD-PR-5 | `dev/rateio-pr5-rotas-mes` | `routes/dimensions.ts`, `openapi.json` | espera RD-PR-4 | 5 arquivos, ~450 linhas | revisor | API do rateio do mês no ar |
| RD-PR-6 | `dev/rateio-pr6-tela-mes` | locales | espera RD-PR-2 e RD-PR-5 | 8 arquivos, ~700 linhas | verde | "Rateio do mês" na tela |
| RD-PR-7 | `dev/rateio-pr7-agenda` | `server.ts`, `.env.example` | espera RD-PR-5 | 5 arquivos, ~300 linhas | revisor | rascunho do mês anterior aparece sozinho |
| RD-PR-8 | `dev/rateio-pr8-fechamento` | `closingChecks.ts` (PA-19 das provisões edita o mesmo arquivo e a mesma contagem) | espera RD-PR-5 e o PR-1 do fechamento | 7 arquivos, ~300 linhas | o que `classe-risco` disser | o item deixa de responder "não se aplica" |

## Forks

### Decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim")

Nenhum dos dois é fala do dono sobre o ponto.

| # | Pergunta | Opções e custo | Decisão | Pesquisa |
|---|---|---|---|---|
| **F-RD-1** (arquitetura) | O rateio do mês rateia receita e saldo credor? O ADR §2 diz "base ≤ 0 não gera rascunho"; o PRE-ADR §7 diz que a regra vale para receita. Receita tem base sempre negativa | **(a)** Só despesa: regra mensal aceita só conta `Expense`; conta com base ≤ 0 fica fora do rascunho. Receita se rateia só na partida. Custo: receita indireta do mês segue manual. **(b)** Espelhar o sinal: base negativa gera D na origem e C nos destinos. Custo: emenda o ADR §2, dobra os casos de teste da conta e abre o rateio de receita, que ninguém pediu por escrito | **(a)**: é o que o ADR aceito já escreve; (b) fica possível depois, com emenda do ADR | A fala do dono no F-GE-2 fala de "despesa". O ERPNext divide débito e crédito, mas na partida (`general_ledger.py:210-245`); nenhum dos dois tem rateio periódico |
| **F-RD-2** (produto) | O botão aceita ratear o mês que ainda não acabou? | **(a)** Não: só mês terminado na data da unidade; mês em curso responde 400. Custo: quem quer ver o centro já rateado no meio do mês espera o dia 1. **(b)** Sim, com aviso. Custo: toda despesa nova depois do rateio dispara "base mudou" e pede desfazer e refazer; o mês acumula execuções estornadas | **(a)**; é reversível: abrir o mês em curso depois é tirar uma validação | Odoo e ERPNext não têm rateio periódico (PRE-ADR §4): sem regra para adotar |

### Respondidos antes deste BRIEF

F-GE-1 (a) e F-GE-2 (a), dono, 22/12/2026 (`D-2026-12-22-GERENCIAL-FORKS`). R-GE-1 a R-GE-4 (PRE-ADR §5). F-PA-1 (a): o
descarte é o estado `Discarded` (BRIEF das provisões).

## Destino do dado que já existe e como reverter

Nenhuma tabela existente muda. Lançamento antigo não é tocado nem ganha marca. `JournalEntry.sourceType` é texto: o
valor `allocation` não pede migration. As duas migrations só criam tabelas. **Reverter:** `git revert` do squash de
cada PR, do último para o primeiro. As tabelas ficam órfãs. Rascunho `allocation` já criado segue um rascunho comum
(editável e aprovável pelo caminho de hoje); lançamento de rateio já aprovado segue válido, são pernas comuns;
`Discarded` segue fora das listas. Com o RD-PR-8 revertido, o item do fechamento volta a "não se aplica".

## Pendente de validação externa

Nenhuma. Não identifiquei pergunta de lei: o rateio não muda saldo de conta, e a ECD gerada não leva centro de custo
(PRE-ADR G15). **Não pesquisei o acervo `ctresb/leis`.**

## Insumos ausentes

1. `splitByLargestRemainder` (OR-2), `sumByAccountValueMonth` (OR-18), `createSystemDraft` (PA-9),
   `discardSystemDraft` (PA-17) e `closingChecks.ts` (FA-2) só existem em BRIEF. O RD-PR-0, o RD-PR-4 e o RD-PR-8
   começam lendo o código que entrou e ajustam nomes.
2. As pontes de título (R3) e a tabela de aplicabilidade (R6): segundo BRIEF.

## Achados fora de escopo (na caixa)

- `L-20261222-194043-fae2` — `splitCents` devolve parte negativa (E9). Alcança a emissão fiscal; o orçamento já saiu dela.
- `L-20261222-194044-7e15` — rascunho some da aba Aprovações depois de 200 lançamentos (E12).
- Já estavam: `L-20261222-192509-0d92` (base `Posted` e `Reconciled`; este BRIEF fecha a parte do rateio),
  `L-20261222-162326-d81c` (rateio entre unidades), `L-20261121-193953-ea64` (folha por centro).

## Fora de escopo

- R3 (rateio e centro no título a pagar e a receber) e R6 (aplicabilidade por eixo): segundo BRIEF.
- Rateio entre unidades; rateio da folha; cascata; condição, fórmula ou gatilho (`R-motor-regras`).
- Rascunho complementar da diferença, estorno automático e refazer automático (ADR R9).
- Enviar ou aprovar pelo sistema; rateio dentro do `postEntry`.
- Abrir qualquer rota a funcionário ou a contador. Exportação da tela.
- Corrigir `splitCents`, a lista de rascunhos da aba Aprovações e o `sourceType` livre do `POST /accounting/post`.
- Trocar `groupByAccountAndDimension` (lacuna `L-20261222-163536-e8ac`).

## Dependências de merge

- `PRE-ADR-GERENCIAL` e `ADR-RATEIO-CALCULADO` · antes · de tudo: sem eles não há decisão citável.
- RD-PR-0 → 1 → 2 → 3 · nessa ordem · cada um importa o anterior (o 3 usa a casca da aba do 2).
- OR-PR-0 do `BE-INCR-ORCAMENTO` (OR-2) · antes · do RD-PR-0: `quantitiesToBasisPoints`, `buildAllocationLegs` e o teste
  do RD-3 importam `splitByLargestRemainder`. Invertida a ordem, o RD-PR-0 não compila.
- OR-PR-3 do `BE-INCR-ORCAMENTO` (OR-18) · antes · do RD-PR-4: a base chama `sumByAccountValueMonth`.
- Nenhum outro PR do orçamento é dependência: OR-PR-1, 2 e 4 a 7 só dividem arquivos de registro (`schema.prisma`,
  `factory.ts`, `auditCanonical.ts`, `openapi.json`, `AccountingView.tsx`, locales), sem ordem.
- PR-2 e PR-4 do `BE-INCR-PROVISOES-AGENDADAS` · antes · do RD-PR-4: o rascunho usa a porta e o descarte usa o PA-17.
  Invertida a ordem, o RD-PR-4 não compila.
- Migration RD-20 · antes · do código do RD-PR-4.
- RD-PR-4 → 5 → 6; RD-PR-5 · antes · do 7 e do 8.
- PR-1 do `BE-INCR-FECHAMENTO-ASSISTIDO` · antes · do RD-PR-8: o arquivo `closingChecks.ts` nasce lá.
- PA-19 (PR-5 das provisões) · sem ordem com o RD-PR-8 · os dois baixam em um a mesma contagem; o segundo rebaseia.

## O que muda nos vizinhos (esta sessão não editou nenhum)

| Documento | O que precisa mudar |
|---|---|
| `ADR-RATEIO-CALCULADO` §2 item 1 e `PRE-ADR-GERENCIAL` §3.1 (b) passo 1 | "`Posted` ou `Reconciled`" → `LEDGER_STATUSES` (escolha 1). §2 item 3: a conta é feita por conta contábil (escolha 2). "Base ≤ 0" fica como está (F-RD-1 (a)) |
| `PRE-ADR-GERENCIAL` §3.1 e §7 | "mês não `OPEN`" → só `SOFT_CLOSED` e `HARD_CLOSED` (escolha 13); contas na versão, não na regra (escolha 4); "vale para contas de resultado" → no rateio do mês, só despesa (F-RD-1 (a)) |
| `BE-INCR-ORCAMENTO` | Nada pendente. Os dois pedidos entraram em `124440c51`: OR-2 cria `splitByLargestRemainder` e OR-18 devolve `valueId` nulo na perna sem etiqueta |
| `BE-INCR-PROVISOES-AGENDADAS` | PA-17: a assinatura de `discardSystemDraft` precisa receber `tx` (o RD-24 grava a execução na mesma transação; o PA-18 já pede isso em prosa). `DISCARDABLE_SOURCE_TYPES` exportada de um arquivo de modelo. A regra de dependência do §5.5 não alcança `Allocation*`: nada a mudar |
| `BE-INCR-FECHAMENTO-ASSISTIDO` | Fato 26 e a linha de `COST_ALLOCATION_POSTED` na §4.1: o nó existe (`RATEIO-DIMENSOES`) e a leitura é do RD-PR-8; "Resolver em" = `rateio`. `APPROVALS_PENDING_ZERO` também conta o rascunho de rateio: dois itens apontam a mesma pendência, sem erro |
| BRIEFs de `dev/brief-fechamento-pecas` | Nada. Demonstrações e conciliação somam por conta; o critério 6 prova que o rateio não muda nenhum total por conta |

## Write-set

Contagem feita pela lista abaixo, arquivo a arquivo. **Arquivo novo é plano, não medição**; os que já existem foram
conferidos com `ls` nesta sessão (marcados ✓). Gerados (`*.gen.ts`, JSON do snapshot) não contam. `…/` = `server/src/features/accounting/`.

| PR | Arquivos | Conta |
|---|---|---|
| RD-PR-0 | `…/models/Allocation.model.ts`; `…/dtos/AllocationDto.ts`; `…/dtos/__tests__/AllocationDto.test.ts`; `…/dtos/__tests__/dtoShapeSnapshot.test.ts` ✓; `…/domain/allocation/quantitiesToBasisPoints.ts`; `…/domain/allocation/buildAllocationLegs.ts`; `…/domain/allocation/__tests__/` (3 testes: propriedade do RD-3, quantidades, pernas) | 1+1+1+1+2+3 = **9** |
| RD-PR-1 | `server/prisma/schema.prisma` ✓; `server/prisma/migrations/<data>_allocation_rules/migration.sql`; `…/repositories/IAllocationRuleRepository.ts`; `…/repositories/AllocationRuleRepository.ts`; `…/services/AllocationRuleService.ts`; `…/services/__tests__/AllocationRuleService.integration.test.ts`; `server/src/lib/factory.ts` ✓; `…/domain/audit/auditCanonical.ts` ✓; `server/src/jobs/PurgeDeletedRecords.ts` ✓; `server/src/controllers/allocationController.ts`; `server/src/controllers/__tests__/allocationRules.acceptance.test.ts`; `server/src/routes/dimensions.ts` ✓; `server/src/routes/docs/dimensions.paths.ts` ✓; `server/public/openapi.json` ✓; `…/models/accountingResetClassification.ts` ✓ | 2+2+2+3+2+3+1 = **15** |
| RD-PR-2 | `my-app/lib/services/allocations.service.ts`; `my-app/features/accounting/components/allocation/AllocationPanel.tsx`; `…/AllocationRulesPanel.tsx`; `…/AllocationRuleFormModal.tsx`; `…/allocation/__tests__/` (2 testes); `my-app/features/accounting/AccountingView.tsx` ✓; `my-app/public/locales/pt/accounting.json` ✓; `…/en/accounting.json` ✓ | 1+3+2+1+2 = **9** |
| RD-PR-3 | `…/services/AllocationRuleService.ts`; `…/services/__tests__/AllocationRuleService.preview.test.ts`; `server/src/controllers/allocationController.ts`; `server/src/controllers/__tests__/allocationPreview.acceptance.test.ts`; `server/src/routes/dimensions.ts` ✓; `server/src/routes/docs/dimensions.paths.ts` ✓; `server/public/openapi.json` ✓; `my-app/lib/services/allocations.service.ts`; `my-app/features/accounting/components/JournalEntryModal.tsx` ✓; `…/components/allocation/SplitLineByRule.tsx`; `…/components/__tests__/JournalEntryModal.allocation.test.tsx`; locales pt e en ✓ | 2+2+3+1+3+2 = **13** |
| RD-PR-4 | `server/prisma/schema.prisma` ✓; `server/prisma/migrations/<data>_allocation_runs/migration.sql`; `…/repositories/IAllocationRunRepository.ts`; `…/repositories/AllocationRunRepository.ts`; `…/services/AllocationRunService.ts`; `…/services/__tests__/AllocationRunService.test.ts`; `…/services/__tests__/AllocationRunService.integration.test.ts`; `…/services/AllocationRuleService.ts`; `…/services/__tests__/AllocationRuleService.integration.test.ts`; `…/services/EntryApprovalService.ts` ✓ (ou o arquivo de modelo onde o PA-17 puser a lista); `server/src/lib/factory.ts` ✓; `…/domain/audit/auditCanonical.ts` ✓; `server/src/jobs/measureAllocationRunCli.ts`; `…/models/accountingResetClassification.ts` ✓ | 2+2+3+2+1+2+1+1 = **14** |
| RD-PR-5 | `server/src/controllers/allocationController.ts`; `server/src/controllers/__tests__/allocationRuns.acceptance.test.ts`; `server/src/routes/dimensions.ts` ✓; `server/src/routes/docs/dimensions.paths.ts` ✓; `server/public/openapi.json` ✓ | **5** |
| RD-PR-6 | `my-app/lib/services/allocations.service.ts`; `…/allocation/AllocationPanel.tsx`; `…/allocation/AllocationMonthPanel.tsx`; `…/allocation/AllocationRunDetail.tsx`; `…/allocation/__tests__/` (2 testes); locales pt e en ✓ | 1+3+2+2 = **8** |
| RD-PR-7 | `…/services/AllocationRunService.ts`; `…/services/__tests__/AllocationRunService.runDue.integration.test.ts`; `server/src/jobs/AllocationMonthlyScheduler.ts`; `server/src/server.ts` ✓; `server/.env.example` ✓ | **5** |
| RD-PR-8 | `…/services/AllocationRunService.ts`; `…/services/__tests__/AllocationRunService.closing.integration.test.ts`; `…/models/closingChecks.ts` (vizinho); o teste do checklist (vizinho); `server/src/lib/factory.ts` ✓; locales pt e en ✓ | 2+2+1+2 = **7** |

O RD-PR-1 fica em 15 de 15 arquivos e perto das 800 linhas. Se passar de um dos dois, o RD-9 (versões) sai para um PR
próprio, entre o RD-PR-1 e o RD-PR-2; não há outro corte que se teste sozinho. `splitByLargestRemainder.ts` não está em
nenhuma linha: é arquivo do OR-PR-0.

**Registros (choke points):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/dimensions.ts`,
`server/src/routes/docs/dimensions.paths.ts`, `server/public/openapi.json`, `…/domain/audit/auditCanonical.ts`,
`server/src/jobs/PurgeDeletedRecords.ts`, `…/dtos/__tests__/dtoShapeSnapshot.test.ts`, `server/src/server.ts`,
`…/services/EntryApprovalService.ts`, `…/models/closingChecks.ts`, `my-app/features/accounting/AccountingView.tsx`.
**Não entram:** `splitByLargestRemainder.ts` (do orçamento), `tenantMemberGate.ts`, `AccountingPolicy.ts`, `PostingService.ts`, `PostingDto.ts`, `DimensionService.ts`,
`dimensionTagging.ts`, `DynamicTableService.ts`, `splitCents.ts`, `AccountingScopeSettings*`.

## Caso adversarial e checagem (OPS-001)

- **Objetivo sob a letra:** o dono quer ver quanto cada loja custa de verdade, sem que o rateio mexa no resultado da
  empresa. O critério 6 (total por conta igual, centavo a centavo) é o primeiro teste-guarda da rota.
- **Caso adversarial tentado:** "excluir da base os lançamentos de origem `allocation` resolve a base mudada". Não: o
  original estornado sairia da soma e o estorno (origem `reversal`) ficaria, inflando a base. Por isso a base inclui
  tudo e o que se lê é o que sobrou na origem (escolha 1).
- **Checagem que teria falhado:** seguir o roteiro e usar `splitCents`. Rodei a função: 2 centavos em 4 partes dá −1.
- **Segunda checagem:** "refazer depois do estorno reusa a chave". Li `PostingService.ts:775-788`: só o encerramento
  libera a chave. O `seq` na chave resolve sem tocar no `reverseEntry`.
- **Graus:** os fatos E1 a E18 trazem o grau na tabela. As escolhas e o desenho são plano (`assumido` até o código).
- **Não verificado:** as assinaturas finais de OR-2, OR-18, PA-9 e PA-17 (só existem em BRIEF); a ordem da lista de `GET /accounting/entries` (E12); se o
  `POST /accounting/post` grava mesmo o `sourceType` do corpo (E11); o molde do scheduler além dos nomes (E17); linhas
  por PR (estimativa); os números de p95; as telas do ERPNext; o Odoo nesta sessão (vale o PRE-ADR §4).

## Frase de `executa`

> executa o BRIEF `BE-INCR-RATEIO-DIMENSOES`: RD-PR-0 depois do OR-PR-0 do orçamento na `main`; RD-PR-1, 2 e 3 em
> sequência; RD-PR-4 depois do OR-PR-3 do orçamento e dos PR-2 e PR-4 das provisões na `main`; RD-PR-5 e 6 em seguida;
> RD-PR-7 depois do 5; RD-PR-8 depois do PR-1 do fechamento na `main`; revisão independente nos PRs 0, 1, 3, 4, 5 e 7.
> F-RD-1 em (a) e F-RD-2 em (a).
