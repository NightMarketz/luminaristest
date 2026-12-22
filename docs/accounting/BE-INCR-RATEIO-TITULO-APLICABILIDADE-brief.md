# BRIEF — centro de custo e regra de rateio no título a pagar e a receber (R3) e aplicabilidade por eixo (R6) (RATEIO-DIMENSOES, 2ª parte)

> **Verdade:** hoje nenhum título leva centro de custo (0 ocorrências de `dimension` em `PayableService.ts`,
> `ReceivableService.ts`, `PayableDto.ts` e `ReceivableDto.ts`, verificado), e a única amarração é um booleano por conta.
> Por isso uma conta marcada "exige dimensão" **recusa todo título** lançado nela (`PostingService.ts:362-371`; lido, não
> rodei). Este BRIEF
> fecha R3 e R6 do PRE-ADR-GERENCIAL em 8 PRs (RD-PR-9 a RD-PR-16), servidor e tela, e encerra o plano do nó.
> **Risco:** três pontos. (1) O R6 segue o **F-RT-1 (a)**:
> "obrigatório" só recusa onde uma pessoa informa o centro; lançamento de máquina nasce sem centro e só o relatório mostra. Na opção (b), uma regra em `2.1.2` impede pagar título antigo.
> (2) O centro de um título não muda depois do reconhecimento (F-RT-2 a). (3) R3 depende de três PRs que ainda não
> estão na `main`: OR-PR-0 do orçamento, RD-PR-1 e RD-PR-3 do primeiro BRIEF.

```
RESUMO PARA O DONO
O QUE MUDA:     ao lançar uma conta a pagar ou a receber, a pessoa escolhe um centro de custo ou uma regra de rateio.
                O lançamento da despesa ou da receita já nasce dividido. E passa a existir, por eixo e por conta
                (ou prefixo), a regra "obrigatório", "opcional" ou "indisponível".
POR QUÊ:        linha 22 da régua. PRE-ADR-GERENCIAL §3.1 (R3, R6) e R-GE-4, aceitos em 22/12.
VALE PARA:      só o dono (como contas a pagar, a receber e dimensões hoje). Funcionário e contador não alcançam.
COMO FICA:      antes: título sem centro; conta que exige dimensão não aceita título. depois: o título guarda o
                centro, a retomada depois de queda repete a mesma divisão e o estorno leva as mesmas etiquetas.
NÃO FAZ:        não põe centro em pagamento, recebimento, retenção, venda, contrato nem repasse. Não muda título
                antigo. Não troca o centro de título já lançado. Não lança nada sozinho.
CUSTO E RISCO:  8 PRs, 6 com revisão independente. 2 migrations só aditivas.
DECISÃO SUA:    nenhuma aberta. F-RT-1 (a) e F-RT-2 (a), por delegação do dono; ele pode trocar no `executa`.
```

## Contexto

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó [`RATEIO-DIMENSOES`](../plano/nos/RATEIO-DIMENSOES.md), incrementos R3 e R6 do
  [`PRE-ADR-GERENCIAL`](../adr/PRE-ADR-GERENCIAL.md) §3.1 e §10. Primeira parte:
  [`BE-INCR-RATEIO-DIMENSOES`](BE-INCR-RATEIO-DIMENSOES-brief.md), seção "Corte do nó".
- **Autorização:** dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na régua inteira"
  (`D-2026-12-22-LIDER-DE-MERCADO`). Campo `autorizacao` do nó: "Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código".
  Cobre exatamente este documento. **Não há `executa`.**
- **Insumos:** PRE-ADR-GERENCIAL §3.1, §4, §5 (R-GE-4), §9; `ADR-INCR-DIM-COMPLETENESS-mandatory-axis.md` (SEC-B1-1 a 5);
  o primeiro BRIEF; o código da tabela abaixo; lidos por `git show`, sem editar: `BE-INCR-TESOURARIA`,
  `BE-INCR-REPASSE-PARCEIRO`, `BE-INCR-CONTRATOS-RECORRENTES`, `BE-INCR-ORCAMENTO`, `BE-INCR-VENDA-PARCELADA` e
  `BE-INCR-IMPORTACAO-PLANILHA` (os dois últimos na `main`).
- **Vizinhos:** consome `splitByLargestRemainder` (OR-2), os modelos de regra (RD-PR-1) e as validações da prévia (RD-16).
  É consumido pelo orçado × realizado e pelos relatórios por dimensão, que passam a ver a despesa do título no centro.

### O que existe hoje (lido nesta sessão)

`…/` = `server/src/features/accounting/`. Linhas do commit `10e7b26cf`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| T1 | Reconhecimento do título a pagar: D despesa (ou `1.1.6` na compra de estoque) + D contas a recuperar + D imobilizado ou despesa do item + D despesa de insumo / C `2.1.2.01`. Nenhuma perna leva `dimensions` | `…/services/PayableService.ts:1805-1877` | verificado |
| T2 | Baixa: D `2.1.2.01` (ou a conta a recolher, no título de imposto) / C conta do meio. Retenção: D `2.1.2.01` / C conta a recolher. **Nenhuma perna de resultado** | `PayableService.ts:595-609, 2115-2159` | verificado |
| T3 | A receber: reconhecimento D `1.1.2.03` / C conta do título; recebimento D conta do meio / C `1.1.2.03` | `…/services/ReceivableService.ts:943-1038` | verificado |
| T4 | Juros, multa e desconto na baixa **não existem**: 0 ocorrências de `interest`, `discount`, `juros`, `desconto`, `multa`, `fine` nos dois serviços e nos dois DTOs | busca refeita com os 6 termos | verificado |
| T5 | Criar título são dois commits: a linha do título e a auditoria numa transação; depois `postEntry`, em transação própria. Falha síncrona do segundo cancela a linha (`CANCELLED` + `deletedAt`) | `PayableService.ts:369-480, 2231-2252`; `ReceivableService.ts:201-253` | verificado |
| T6 | A retomada relança o reconhecimento **a partir da linha do título**, depois de procurar pela chave. `findBySource` devolve também o lançamento estornado | `PayableService.ts:170-173, 1403-1413, 1479-1490, 2088-2113`; `ReceivableService.ts:640-674, 970-992` | verificado |
| T7 | A retomada do a pagar não repõe as pernas de insumo nem de imobilizado: passa `[]` e manda o valor inteiro para a conta principal | `PayableService.ts:2105-2111` | verificado (o código); inferido (o efeito, não rodei) |
| T8 | Título de imposto retido (`origin = WITHHOLDING_TAX`) não tem reconhecimento. O BRIEF do repasse dá o mesmo tratamento a `PARTNER_SHARE` | `PayableService.ts:1401-1402`; `BE-INCR-REPASSE-PARCEIRO` R12 e RP-4.1 | verificado |
| T9 | Título de venda parcelada e de contrato nasce por ponte, com a conta `1.1.2.01` (balanço) como contrapartida. A receita é lançada pela venda, não pelo título | `BE-INCR-VENDA-PARCELADA` R4 a R6 e linha 104; `BE-INCR-CONTRATOS-RECORRENTES` linhas 238-244 | verificado (os BRIEFs) |
| T10 | Quem cria título hoje: `payableController`, `receivableController`, `CrmReceivableBridge` (`:126`), `NfeImportService` (`:183`) e o semeador | busca `createPayable(` e `createReceivable(` em `server/src`, fora de teste | verificado |
| T11 | O portão do booleano roda dentro da transação de `postEntry` para **toda** origem, menos o encerramento; o estorno não passa por ele. O erro não tem código | `…/services/PostingService.ts:362-371, 416-433`; `…/services/dimensionTagging.ts:89-98` | verificado |
| T12 | O estorno copia as etiquetas de cada perna. Lançamento `ar.`/`ap.` só se estorna pelo título | `PostingService.ts:638-645, 757-769` | verificado |
| T13 | Valor arquivado ou não folha não etiqueta perna nova; dois valores do mesmo eixo na perna: 400 | `dimensionTagging.ts:28-59` | verificado |
| T14 | Na retomada, erro sem código da lista conta como `failed` a cada passada, para sempre | `PayableService.ts:182-187, 1492-1495` | verificado |
| T15 | `payables`, `receivables`, `dimensions` e `accounting` são famílias "só dono": funcionário recebe 403 `MEMBER_ROUTE_NOT_ENABLED` | `server/src/middleware/tenantMemberGate.ts:77, 88, 92, 131` | verificado |
| T16 | Os controllers de título, de dimensão e da flag usam `resolve`: unidade que não é de quem chama responde 404. `auth.ts` só exige token válido (401) e marca o funcionário; não tem regra por rota destas famílias | `payableController.ts:38-172`; `accountingController.ts:219`; `…/services/AccountingScopeResolver.ts:57-66`; `server/src/middleware/auth.ts:29-31, 112, 151` | verificado |
| T17 | Todo modelo com `unitId` precisa de classe em `accountingResetClassification.ts`. Modelo com `deletedAt` precisa de classe em `PURGE_CLASS` | `…/models/accountingResetClassification.ts:1-9`; teste homônimo `:69-78`; `server/src/jobs/__tests__/purgeAllowlist.test.ts:5-7` | verificado |
| T18 | A contagem de paths do OpenAPI é piso congelado; rota sem documentação reprova em outro teste | `server/src/__tests__/openapi-paths.test.ts:10-14` | verificado |
| T19 | `Account.code` é texto livre (`min(1)`); natureza: `Asset`, `Liability`, `Equity`, `Revenue`, `Expense` | `…/dtos/PostingDto.ts:199`; `server/prisma/schema.prisma:692` | verificado |
| T20 | As telas de criar título existem; o plano de contas já tem o botão do booleano | `my-app/features/accounting/components/CreatePayableModal.tsx`, `CreateReceivableModal.tsx`, `ChartOfAccountsPanel.tsx:377-384` | verificado (existem) |

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão, sem subagente)

**Dúvida:** (1) quando o plano é "obrigatório", o que o ERP confere: toda perna, ou só o que a pessoa confirma? (2) em que
linha da fatura fica a distribuição, e o que pagamento e desconto fazem com ela? (3) dá para trocar a distribuição depois de lançada?
**Fonte:** Odoo, nas três.
**Regra adotada (D-2026-12-03-ODOO):** (1) a conferência só roda quando a pessoa confirma o documento na tela (o botão
manda `validate_analytic`), e só nas linhas de item; lançamento feito por código não é conferido. A regra de maior
pontuação vence; sem regra, vale "opcional". (2) A distribuição fica na linha de item (receita ou despesa); a linha de
desconto por pagamento antecipado herda a distribuição da linha de base. (3) O Odoo troca a distribuição de linha já
lançada, apagando e recriando as linhas analíticas.
**Sem resposta:** nenhuma.
**Contexto (não é regra):** "indisponível" no Odoo só esconde o plano na tela; nada recusa no servidor. O ERPNext não foi reaberto.
**Opções configuráveis:** `default_applicability` por plano; de fábrica, `optional`.
**Onde vi:** `odoo/odoo@6f8e8e43` (20.0, o mesmo commit do PRE-ADR) — `addons/analytic/models/analytic_mixin.py:230-244`;
`analytic_plan.py:75-88, 244-266, 452-466`; `addons/account/models/account_analytic_plan.py:6-78`;
`account_move_line.py:1823-1840, 2452-2474, 3590-3626`; `account_move.py:5347-5415`; `addons/account/views/account_move_views.xml:785-789`.
**Busca negativa / configurações varridas:** `varrer` de `validate_analytic` em `account`, `analytic`, `sale`, `purchase`,
`stock_account` e `hr_expense` (`views`, `wizard`, `models`, `static/src`): 25 ocorrências, todas em botão de tela ou no
próprio método; nenhuma em rotina automática. **Não olhei:** `res_config_settings`, módulos pagos, telas em JavaScript além de `hr_expense`.
**No Luminaris:** (1) conflita com o que está implementado: o booleano barra toda origem (T11). Por isso é o fork
**F-RT-1**, não regra adotada. (2) Vira a regra "só perna de resultado" e o aviso aos vizinhos sobre juros e desconto.
(3) Aqui a etiqueta mora na perna do razão, e dividir muda o número de pernas: não dá para copiar. É o fork **F-RT-2**.

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **A etiqueta entra só em perna de resultado do reconhecimento** (conta `Revenue` ou `Expense`): a despesa principal, a
   despesa de insumo e o item de imobilizado lançado como despesa; no a receber, a receita. Fornecedor, cliente, estoque,
   imposto a recuperar e imobilizado ficam sem etiqueta (roteiro: "só resultado"; Odoo, parte 2).
2. **Baixa, recebimento e retenção não levam etiqueta** (T2, T3): não têm perna de resultado. Nenhum construtor deles muda.
3. **O centro mora no título, em tabela filha** (`PayableDimensionLine`, `ReceivableDimensionLine`), gravada na mesma
   transação do título. É o que a retomada lê (T6). Coluna JSON não serve: o relatório por centro precisa de junção.
4. **A regra vira foto.** Ao criar o título, o serviço copia os pontos-base da versão vigente no mês da emissão. Regra
   trocada depois não muda título nenhum. O título guarda `allocationRuleId` e `allocationVersionId` só para mostrar.
5. **Uma regra por título, mais etiquetas fixas em outros eixos.** `dimensionValueIds` (no máximo um por eixo, teto 5)
   vale para todas as pernas de resultado; `allocationRuleId` divide no eixo da regra. O eixo da regra não pode repetir.
6. **Cada perna de resultado é dividida sozinha**, por `splitByLargestRemainder` com os pontos-base como pesos. Parte de
   0 centavo é omitida (o `postEntry` recusa perna zero, `PayableService.ts:1849`). A soma por conta e por lado não muda.
7. **Título sem perna de resultado recusa etiqueta:** compra só de estoque, título de imposto, `PARTNER_SHARE`, título
   de venda e de contrato (T8, T9). Mandar centro responde 400 `title_dimension_no_result_leg`; nada é ignorado em silêncio.
8. **A conta do título tem de estar entre as contas da versão da regra** (400 `allocation_account_not_in_rule`). É a
   mesma checagem da prévia (RD-16), num método novo do mesmo serviço (`resolveForTitle`), que aceita `tx`.
9. **Sem `sourceType` novo.** O reconhecimento continua `ap.payable` e `ar.receivable`, com a chave de hoje. Não há o que
   acrescentar à guarda `SUBLEDGER_OWNED_ENTRY`.
10. **A chave continua ocupada depois do cancelamento** (T6): título `CANCELLED` nunca é reconhecido de novo
    (`PayableService.ts:1400`). "Reconhecimento em vigor" é o lançamento achado pela chave **com `reversedById` nulo**
    (`isReversedEntry`, `PayableService.ts:171`); achado estornado segue o caminho de hoje (concluir o cancelamento).
11. **Centro arquivado entre os dois commits:** a retomada confere as linhas antes de lançar; valor arquivado ou não folha
    vira `blocked` com código `TITLE_DIMENSION_UNAVAILABLE` (entra em `RECONCILE_BLOCKED_CODES`), não `failed` eterno
    (T14). Saída: cancelar o título, que funciona sem reconhecimento (`ReceivableService.ts:435-447`), e criar outro.
12. **Aplicabilidade é tabela própria** (`DimensionApplicability`), não `AccountingScopeSettings`: com contador ativo o
    dono grava e recebe 200. Sem `deletedAt`: remover apaga a linha e grava evento (não entra em `PURGE_CLASS`; evita o
    `@@unique` preso por soft-delete).
13. **Prefixo por segmento.** `4.1` casa `4.1` e `4.1.02`, não `4.10`. Vence o prefixo mais longo; sem regra, "opcional".
    Uma regra por eixo e prefixo (`@@unique`). O Odoo usa `startswith` cru; aqui o código tem ponto (T19).
14. **O booleano continua como está** (PRE-ADR §3.1): não é migrado, não muda de alcance, e o botão da tela fica.
15. **Regra de eixo arquivado não vale.** O portão só lê regras de eixo `ACTIVE`; a tela mostra "eixo arquivado".
16. **Rotas novas em `/api/dimensions`**, com `resolve` (T15, T16). **`tenantMemberGate.ts` e `auth.ts` não mudam.**
17. **Tetos, todos recusam com 400:** 5 etiquetas fixas por título; 200 regras de aplicabilidade por unidade, contadas
    na transação da escrita.
18. **Tela:** um campo só, `TitleDimensionField`, usado nos dois modais; a seção "Aplicabilidade" fica no painel de dimensões.

## Desenho

**Modelos (Prisma).** Todos com `userId` e `unitId`; os três entram em `accountingResetClassification.ts` como `BLOCKING` (T17).

| Modelo | Campos | Trava |
|---|---|---|
| `PayableDimensionLine` | `payableId` (FK, cascata), `position`, `definitionId`, `valueId` (FK), `basisPoints` | `@@unique([payableId, valueId])` |
| `ReceivableDimensionLine` | `receivableId` (FK, cascata), os mesmos | `@@unique([receivableId, valueId])` |
| `Payable`, `Receivable` (colunas novas) | `allocationRuleId?`, `allocationVersionId?` (texto, sem FK) | nulas no título antigo |
| `DimensionApplicability` | `definitionId` (FK, cascata), `accountPrefix`, `mode` (`REQUIRED`, `OPTIONAL`, `UNAVAILABLE`), `createdById` | `@@unique([userId, unitId, definitionId, accountPrefix])` |

Por eixo, a soma de `basisPoints` das linhas de um título é 10.000. Etiqueta fixa é uma linha de 10.000.

**Os lançamentos, com números.** Regra `ADM` 60 % Loja A e 40 % Loja B (versão 2027-01). Título a pagar de R$ 1.000,01
em `4.1`, com R$ 100,00 de imposto a recuperar e R$ 50,00 de retenção, emitido em 15/01/2027.

| Passo | Origem | Lançamento | Etiqueta |
|---|---|---|---|
| Reconhecimento | `ap.payable` | D `4.1` 540,01 · D `4.1` 360,00 · D a recuperar 100,00 / C `2.1.2.01` 1.000,01 | Loja A; Loja B; nenhuma; nenhuma |
| Retenção | `ap.withholding` | D `2.1.2.01` 50,00 / C a recolher 50,00 | nenhuma |
| Pagamento por Pix | `ap.payment` | D `2.1.2.01` 950,01 / C `1.1.1.01` 950,01 | nenhuma |
| Cancelamento (depois de desfeito o pagamento) | `reversal` | C `4.1` 540,01 · C `4.1` 360,00 · C a recuperar 100,00 / D `2.1.2.01` 1.000,01 | Loja A; Loja B (copiadas, T12) |

Centavos: 90.001 × 6.000 ÷ 10.000 = 54.000,6 → piso 54.000; 36.000,4 → piso 36.000; sobra 1 centavo, que vai ao maior
resto (Loja A). Valor que não divide: R$ 0,01 com 60/40 → uma perna só, D `4.1` 0,01 na Loja A.
A receber de R$ 300,00 em `3.1`, centro Loja A: D `1.1.2.03` 300,00 (sem etiqueta) / C `3.1` 300,00 (Loja A). Recebimento
em dinheiro D `1.1.1.02`, por Pix D `1.1.1.01`, no cartão D `1.1.2.02`, sempre contra C `1.1.2.03`: nenhuma etiqueta.

**Passos de criar título (a pagar e a receber):**

1. Confere permissão e contas (como hoje). Monta o conjunto de contas de resultado do reconhecimento (escolha 1).
2. Antes da transação, para erro claro: etiquetas (T13), regra e versão (`resolveForTitle`), escolhas 5, 7 e 8, e a
   aplicabilidade quando a chamada vem do controller.
3. **Transação 1:** repete as checagens do passo 2 com `tx` (é a que vale) e grava título, linhas de dimensão e auditoria.
4. **Commit 2:** `postEntry` com as pernas de `applyTitleDimensions`. Falha síncrona: compensação de hoje (T5); as linhas
   ficam presas ao título cancelado, como histórico.

**Cai no meio?** Entre a transação 1 e o commit 2 o título fica `OPEN` com as linhas gravadas e sem lançamento. Quem
retoma é o `reconcile` de hoje: procura pela chave, e só se não achar relança a partir da linha **e das linhas de
dimensão** (mesma função, mesmos pontos-base: pernas idênticas). Mês fechado nesse intervalo: o `postEntry` recusa, a
passada conta `blocked` e o título espera a reabertura. Achado em vigor pela chave: não lança, mesmo com o mês fechado.
A intenção (as linhas) é gravada antes do efeito; o passo que pode recusar (transação 1) vem antes do que não tem volta.

**O portão da aplicabilidade (R6), pelo F-RT-1 (a).** A função pura `assertLegApplicability(pernas, regras)` recusa,
com 400: `dimension_required` (falta etiqueta de um eixo `REQUIRED` para a conta) e `dimension_unavailable` (a perna traz
etiqueta de um eixo `UNAVAILABLE` para a conta). Ela é chamada em **três portas**, sempre dentro da transação da escrita:

| Porta | Quem chama | Como liga |
|---|---|---|
| Lançamento manual | `POST /api/accounting/post` | o controller põe `applicabilityGate: true` no `PostEntryInput` (campo interno, fora do Zod) |
| Aprovação de rascunho | `EntryApprovalService.approveEntry` | sempre |
| Título pela tela | `POST /api/payables` e `POST /api/receivables` | o controller passa `{ applicabilityGate: true }` ao serviço; confere as pernas de resultado na transação 1 |

Todo o resto (baixa, retenção, retomada, pontes de venda, CRM, contrato, NF-e, folha, depreciação, estorno e
encerramento) **não passa pelo portão novo** e faz zero consulta à tabela. O booleano segue valendo para todos, como hoje.

## Checklist numerado (um commit por item, id no título)

### RD-PR-9 — contrato do título (sem comportamento)

Só começa com OR-PR-0 (orçamento), RD-PR-1 e RD-PR-3 na `main`.

- **RD-38.** `dtos/TitleDimensionDto.ts`: `TitleDimensionInputShape` (os dois campos) e `TitleDimensionLineViewSchema`;
  teste e snapshot de DTO. Os DTOs de título **não mudam aqui** (campo aceito e ignorado seria defeito).
- **RD-39.** `domain/titleDimensions/applyTitleDimensions.ts`: pernas, contas de resultado e linhas do título → pernas.
  Teste de propriedade: soma por conta e lado igual, nenhuma perna ≤ 0, perna fora do conjunto intacta.
- **RD-40.** `AllocationRuleService.resolveForTitle(scope, ruleId, { date, accountIds }, tx?)`: devolve `versionId`,
  `definitionId` e as linhas, com as recusas da prévia e a da escolha 8. Não lê o razão. Teste de unidade.

### RD-PR-10 — a pagar

- **RD-41.** Migration aditiva (2 `CREATE TABLE IF NOT EXISTS`, depois 4 `ADD COLUMN` nulas), `schema.prisma` e as duas
  tabelas em `accountingResetClassification.ts`. Provar `prisma migrate deploy` numa cópia do banco de desenvolvimento.
- **RD-42.** `PayableRepository`: `create` grava as linhas na mesma `tx`; leitura por id, lista e `findAllActive` trazem
  as linhas, ordenadas por `position`, em uma consulta a mais por chamada (sem N+1).
- **RD-43.** `createPayable`: passos 1 a 3 do "Desenho". `payable.created` ganha `dimensionValueIds` e
  `allocationRuleId` (só ids) na lista do `auditCanonical.ts`. Fábrica: `AllocationRuleService` e `IDimensionRepository`.
- **RD-44.** `buildRecognitionInput` e `buildRecognitionInputFromRow` passam por `applyTitleDimensions`. Os construtores
  de baixa e de retenção ficam sem diff; um teste prova zero etiqueta neles.
- **RD-45.** Retomada: checagem das linhas antes de lançar e `TITLE_DIMENSION_UNAVAILABLE` (escolha 11).
- **RD-46.** `CreatePayableSchema` ganha os dois campos; a resposta do título ganha `dimensionLines`,
  `allocationRuleId` e `allocationVersionId`; bloco `@openapi`, `openapi.json` e snapshot. Nenhum path novo.
- **RD-47.** Integração e acceptance (critérios 1, 3 a 12, 19, 23 a 26). `server/src/jobs/measureTitleListCli.ts`:
  semeia 50 mil lançamentos e 5 mil títulos com 2 linhas, lê a lista 20 vezes e imprime o p95.

### RD-PR-11 — a receber

- **RD-48.** `ReceivableRepository`: o mesmo do RD-42.
- **RD-49.** `createReceivable`, os dois construtores de reconhecimento e a retomada. `CrmReceivableBridge` fica sem diff.
- **RD-50.** `CreateReceivableSchema`, resposta, `receivable.created` no `auditCanonical.ts`, `openapi.json`, snapshot, fábrica.
- **RD-51.** Integração e acceptance (critérios 2, 20, 21 e os espelhos de 5, 9 e 12).

### RD-PR-12 — tela do título

- **RD-52.** `accountsPayable.service.ts` e `accountsReceivable.service.ts`: tipos e campos novos.
- **RD-53.** `TitleDimensionField`: um seletor por eixo ativo e "Ratear por regra" (lista de regras ativas). Mostra a
  divisão em reais antes de gravar. Escondido quando o título não tem perna de resultado.
- **RD-54.** Uso em `CreatePayableModal` e `CreateReceivableModal`; a lista e o detalhe dos dois painéis mostram o
  centro ("Loja A 60 % · Loja B 40 %") ou "sem centro".
- **RD-55.** Textos pt e en; vitest do campo e dos dois modais.

### RD-PR-13 — contrato da aplicabilidade

- **RD-56.** `models/DimensionApplicability.model.ts`: modos, teto e códigos de erro.
- **RD-57.** `SetApplicabilitySchema`, `RemoveApplicabilitySchema` e a resposta em `dtos/DimensionDto.ts`; teste e snapshot.
- **RD-58.** `domain/dimensions/resolveApplicability.ts`: regras, código da conta e eixo → modo (escolha 13). Teste.
- **RD-59.** `assertLegApplicability` em `dimensionTagging.ts`, pura, ainda sem quem chame. Teste.
- **RD-60.** Emenda ao `ADR-INCR-DIM-COMPLETENESS-mandatory-axis.md`: o F-RT-1 (a), com a tabela das portas.

### RD-PR-14 — aplicabilidade: dado, serviço e rotas

- **RD-61.** Migration só com `CREATE TABLE`, `schema.prisma` e a classe em `accountingResetClassification.ts`.
- **RD-62.** `DimensionRepository`: `listApplicability`, `upsertApplicability`, `deleteApplicability`,
  `countApplicability`, todos com `tx` e filtro de `userId` e `unitId`.
- **RD-63.** `DimensionService`: listar, gravar e remover. **Na transação da escrita:** eixo `ACTIVE` do escopo; com
  `REQUIRED`, o eixo tem ao menos 1 valor folha ativo; o prefixo casa ao menos 1 conta folha ativa; teto 200. Eventos
  `dimension.applicability_set` (`definitionId`, `accountPrefix`, `from`, `to`) e `dimension.applicability_removed`
  no `auditCanonical.ts`. Gravar o mesmo modo de novo não gera evento. Fábrica: `IAccountRepository` no serviço.
- **RD-64.** `dimensionController`, 2 paths em `routes/dimensions.ts`, `routes/docs/dimensions.paths.ts` e `openapi.json`.
- **RD-65.** Integração e acceptance (critérios 26, 27, 29 e 31).

### RD-PR-15 — o portão nas três portas

- **RD-66.** `PostingService`: campo interno `applicabilityGate` em `PostEntryInput`; com ele, lê as regras com `tx` e
  chama `assertLegApplicability` ao lado do portão do booleano. `accountingController` liga o campo depois do Zod.
- **RD-67.** `EntryApprovalService.approveEntry`: chama sempre, na transação da aprovação.
- **RD-68.** `createPayable` e `createReceivable`: opção `applicabilityGate`, conferida na transação 1; os dois
  controllers passam `true`.
- **RD-69.** Testes: uma integração por porta, a acceptance e a suíte "título antigo" (critérios 13 a 22, 28 e 30). Um
  teste conta as consultas a `dimension_applicabilities` numa baixa e numa retomada: 0.

### RD-PR-16 — tela da aplicabilidade

- **RD-70.** `dimensions.service.ts`: listar, gravar, remover.
- **RD-71.** `DimensionApplicabilityPanel`, dentro do `DimensionsPanel`: por eixo, a lista de regras, o formulário
  (prefixo e modo) e remover.
- **RD-72.** `TitleDimensionField` e `JournalEntryModal` leem as regras: eixo obrigatório ganha marca e trava o botão de
  gravar; eixo indisponível some. Os erros `dimension_required` e `dimension_unavailable` aparecem no campo.
- **RD-73.** Textos pt e en; vitest.

## Critérios de aceite (DoR)

Caminho feliz e regras:

1. **Dado** a regra `ADM` (60 % Loja A, 40 % Loja B, conta `4.1`, versão 2027-01), **quando** o dono cria um título a
   pagar de R$ 1.000,01 em `4.1`, com R$ 100,00 a recuperar, emissão 2027-01-15 e `allocationRuleId`, **então** 201; o
   lançamento `ap.payable` tem D `4.1` 540,01 (Loja A), D `4.1` 360,00 (Loja B), D a recuperar 100,00 e C `2.1.2.01`
   1.000,01 sem etiqueta; e o título devolve 2 linhas (6.000 e 4.000) — *Verificação:* acceptance
2. **Dado** o centro Loja A ativo e folha, **quando** o dono cria um título a receber de R$ 300,00 em `3.1` com
   `dimensionValueIds: [Loja A]`, **então** 201, C `3.1` 300,00 com Loja A e D `1.1.2.03` 300,00 sem etiqueta — *Verificação:* acceptance
3. **Dado** o título do critério 1, **quando** ele é pago por Pix, **então** o lançamento `ap.payment` tem 0 etiquetas e
   o relatório por dimensão de `4.1` não muda — *Verificação:* acceptance
4. **Dado** um título de serviço de R$ 1.000,00 com R$ 50,00 de retenção e centro Loja A, **quando** é criado,
   **então** o reconhecimento sai bruto e etiquetado, o lançamento `ap.withholding` tem 0 etiquetas e o título de imposto
   tem 0 linhas de dimensão — *Verificação:* integration
5. **Dado** o título do critério 1, sem pagamento ativo, **quando** é cancelado com data 2027-01-20, **então** o estorno
   tem C `4.1` 540,01 (Loja A) e C `4.1` 360,00 (Loja B), o relatório por dimensão dá 0,00 nos dois centros e o título
   `CANCELLED` mantém as 2 linhas — *Verificação:* acceptance
6. **Dado** a regra `ADM`, **quando** o título é de R$ 0,01, **então** o reconhecimento tem uma perna de resultado, D
   `4.1` 0,01 na Loja A, e nenhuma perna de 0 — *Verificação:* unit e integration
7. **Dado** valores de 1 a 10^13 centavos e de 1 a 20 destinos sorteados, **quando** `applyTitleDimensions` divide,
   **então** a soma por conta e por lado é igual à de antes e nenhuma perna é ≤ 0 — *Verificação:* unit (propriedade)
8. **Dado** o título do critério 1 e uma versão nova da regra (2027-02, 50/50) gravada depois, **quando** o título é
   lido e quando a retomada roda, **então** as linhas seguem 6.000 e 4.000 — *Verificação:* integration
9. **Dado** um título com regra gravado e sem lançamento (queda simulada entre os dois commits), **quando** o
   `reconcile` roda duas vezes, **então** existe 1 lançamento `ap.payable`, com as pernas do critério 1, e a segunda
   passada lança 0 — *Verificação:* integration
10. **Dado** o estado inicial do critério 9 e o mês fechado em seguida, **quando** o `reconcile` roda, **então**
    `blocked` = 1, `failed` = 0 e o título segue `OPEN` com as linhas; reaberto o mês, lança as pernas do critério 1. **E
    dado** o reconhecimento já lançado e o mês fechado depois, **então** o `reconcile` lança 0 — *Verificação:* integration
11. **Dado** o estado inicial do critério 9 e a Loja B arquivada em seguida, **quando** o `reconcile` roda, **então**
    `blocked` = 1 com `TITLE_DIMENSION_UNAVAILABLE`, `failed` = 0, e cancelar o título responde 200 — *Verificação:* integration
12. **Dado** a Loja B ativa, **quando** criar um título com Loja B e arquivar a Loja B chegam ao mesmo tempo, **então**
    ou 201 com o reconhecimento etiquetado, ou 400 e 0 título `OPEN`; nunca título vivo sem lançamento — *Verificação:* integration
13. **Dado** a regra `REQUIRED` do eixo Centro no prefixo `4.1`, **quando** o dono lança pela rota em `4.1.02` sem
    centro, **então** 400 `dimension_required`; com centro, 201; em `4.10` sem centro, 201; em `2.1.2.01` sem centro, 201 — *Verificação:* acceptance
14. **Dado** `4` `REQUIRED` e `4.1.02` `OPTIONAL` no mesmo eixo, **quando** se lança sem centro, **então** `4.1.02`
    responde 201 e `4.2` responde 400 — *Verificação:* unit e acceptance
15. **Dado** o eixo Projeto `UNAVAILABLE` no prefixo `3`, **quando** um lançamento ou um título a receber em `3.1`
    traz valor de Projeto, **então** 400 `dimension_unavailable` e 0 título gravado — *Verificação:* acceptance
16. **Dado** a regra do critério 13, **quando** o dono cria pela rota um título a pagar em `4.1.02` sem centro,
    **então** 400 `dimension_required` e 0 título; com `allocationRuleId` de regra do eixo Centro, 201 — *Verificação:* acceptance
17. **Dado** um rascunho sem centro criado antes da regra do critério 13, **quando** é aprovado, **então** 400
    `dimension_required`; editado com centro, é aprovado — *Verificação:* integration
18. **Dado** uma conta com o booleano `requiresDimension`, **quando** o dono cria um título nela com centro,
    **então** 201 (hoje é 400); sem centro, 400 como hoje — *Verificação:* acceptance

O que já existe e não pode quebrar:

19. **Dado** dois títulos a pagar antigos em `4.1`, sem linha de dimensão (um deles sem lançamento), e depois a regra
    `REQUIRED` do eixo Centro no prefixo `4`, **quando** o primeiro é pago, tem o pagamento cancelado e é cancelado, e o
    `reconcile` roda, **então** as três chamadas respondem 200, o estorno não tem etiqueta e o segundo título ganha o
    reconhecimento sem etiqueta — *Verificação:* integration
20. **Dado** um título a receber antigo em `3.1` e a regra `REQUIRED` no prefixo `3`, **quando** ele é recebido, tem o
    recebimento cancelado e é cancelado, **então** as três respondem 200 e a lista devolve `dimensionLines: []` — *Verificação:* integration
21. **Dado** a regra `REQUIRED` no prefixo `3`, **quando** `CrmReceivableBridge` cria um título, **então** o título
    nasce com 0 linhas e o reconhecimento é lançado — *Verificação:* integration
22. **Dado** um lançamento manual antigo, sem etiqueta, em conta que virou `REQUIRED`, **quando** é estornado,
    **então** 200 — *Verificação:* integration

Bordas e erros:

23. **Dado** `dimensionValueIds` com dois valores do mesmo eixo, com valor arquivado, com valor que tem filhos, com id
    de outra unidade ou com 6 ids, **quando** o título é criado, **então** 400 em cada caso e 0 título — *Verificação:* acceptance
24. **Dado** `allocationRuleId` de regra arquivada, sem versão no mês da emissão, com destino arquivado, com a conta do
    título fora da versão, ou cujo eixo repete em `dimensionValueIds`, **quando** o título é criado, **então** 400 com
    código próprio em cada um dos 5 casos e 0 título — *Verificação:* acceptance
25. **Dado** uma compra só de estoque, **quando** o corpo traz `dimensionValueIds`, **então** 400
    `title_dimension_no_result_leg` e 0 título — *Verificação:* acceptance
26. **Dado** um título com regra já criado, **quando** o mesmo fornecedor e documento são enviados de novo, **então** 400
    (a recusa de hoje), 1 título e 2 linhas. **E dado** uma regra de aplicabilidade, **quando** o mesmo `PUT` chega duas
    vezes ou em paralelo, **então** 200, 1 linha e 1 evento de auditoria — *Verificação:* acceptance e integration
27. **Dado** as rotas de aplicabilidade, **quando** chama um funcionário, **então** 403 `MEMBER_ROUTE_NOT_ENABLED`; um
    contador que não é dono da unidade, 404; sem token, 401; o dono com contador ativo, 200 — *Verificação:* acceptance
28. **Dado** a regra do critério 13, **quando** o corpo de `POST /api/accounting/post` traz `applicabilityGate: false`
    ou `automaticWriter: true` e a perna em `4.1.02` não tem centro, **então** 400 — *Verificação:* acceptance
29. **Dado** um eixo arquivado, um eixo sem valor ativo, um prefixo que não casa conta nenhuma, ou a unidade com 200
    regras, **quando** se grava uma regra `REQUIRED`, **então** 400 com código próprio em cada um dos 4 casos — *Verificação:* acceptance
30. **Dado** a regra do critério 13 e o eixo Centro arquivado depois, **quando** se lança em `4.1.02` sem centro,
    **então** 201 — *Verificação:* integration
31. **Dado** uma regra `REQUIRED` na unidade A, **quando** se lança sem centro na unidade B, **então** 201; e título da
    unidade A com valor da unidade B responde 400 — *Verificação:* acceptance
32. **Dado** um corpo de título com `costCenter` ou `dimensions`, **quando** chega à rota, **então** 400 por campo
    desconhecido — *Verificação:* unit (snapshot de DTO) e acceptance

Tela (checklist binário):

- [ ] `TitleDimensionField` e `DimensionApplicabilityPanel` mostram os quatro estados: vazio com chamada para criar,
      carregando, erro com botão "Tentar de novo" e sem permissão (403) — *Verificação:* vitest
- [ ] A 375 px de largura os dois modais e o painel não têm rolagem horizontal da página — *Verificação:* vitest e `runbook-tela`
- [ ] Escolher centro, escolher regra, gravar título, gravar e remover regra de aplicabilidade se completam só com
      teclado (Tab, Enter, Esc), com foco visível — *Verificação:* vitest
- [ ] Toda chave nova existe em `pt` e `en` — *Verificação:* teste de paridade i18n
- [ ] Com regra escolhida e valor R$ 1.000,01, o campo mostra "Loja A R$ 600,01 · Loja B R$ 400,00" antes de gravar — *Verificação:* vitest
- [ ] Em conta com eixo obrigatório, o botão de gravar fica desabilitado até haver centro ou regra do eixo — *Verificação:* vitest

- [ ] **Não funcional:** lista de títulos p95 ≤ 500 ms com 50 mil lançamentos e 5 mil títulos de 2 linhas na unidade
      (destino §14, "lista"), medido por `measureTitleListCli.ts` em 20 chamadas; baixa e retomada fazem 0 consulta a
      `dimension_applicabilities`; cada porta humana faz 1 — *Verificação:* RD-47 e RD-69, valores no corpo do PR

## Bordas, por contrato

| Borda | Criar título | Retomada | Regra de aplicabilidade | Portão |
|---|---|---|---|---|
| Dado antigo | — | título sem linha: pernas sem etiqueta, como hoje | não há; nada é reescrito | título, rascunho e lançamento antigos: critérios 17 e 19 a 22 |
| Repetição | 400 de hoje (documento repetido) | 0 lançamento novo | `PUT` igual: 200, sem evento | puro |
| Concorrência | checagem e escrita na transação 1; critério 12 | chave do razão (`@@unique`); o perdedor recebe o existente | `@@unique`; teto contado na transação | lê as regras na transação da escrita |
| Uso errado | critérios 23 a 25 e 32; id de outro escopo: 400 | — | id que não existe: 404; critério 29 | — |
| Quem pode | `canManagePayable` / `canManageReceivable` | a mesma do `reconcile` | ler: `canReadDimension`; gravar e remover: `canManageDimension` | — |
| Contagem | 5 etiquetas fixas, 1 regra; **recusam** | — | 200 por unidade; **recusa** | — |
| Efeito ao lado | `payable.created` / `receivable.created` com os ids | lançamento do reconhecimento | eventos `dimension.applicability_*` | nenhum |
| Formato gravado | `basisPoints` inteiro, soma 10.000 por eixo; `position` a partir de 0 | — | `accountPrefix` sem espaço nas pontas, 1 a 30 caracteres; `mode` em maiúsculas | — |

## Contratos (esboço)

```ts
// dtos/TitleDimensionDto.ts — espalhado em CreatePayableSchema e CreateReceivableSchema (os dois seguem .strict())
export const TitleDimensionInputShape = {
  dimensionValueIds: z.array(z.string().min(1)).max(5).optional(),   // no máximo um por eixo
  allocationRuleId: z.string().min(1).optional(),
};
export const TitleDimensionLineViewSchema = z.object({
  definitionId: z.string(), valueId: z.string(), valueCode: z.string(), valueName: z.string(),
  basisPoints: z.number().int().min(1).max(10_000), position: z.number().int().min(0),
}).strict();
// resposta do título: + dimensionLines: TitleDimensionLineView[], allocationRuleId: string | null, allocationVersionId: string | null

// domain/titleDimensions/applyTitleDimensions.ts
export function applyTitleDimensions(
  lines: PostEntryInput['lines'], resultAccountCodes: ReadonlySet<string>,
  titleLines: ReadonlyArray<{ definitionId: string; valueId: string; basisPoints: number }>,
): PostEntryInput['lines'];

// dtos/DimensionDto.ts
export const SetApplicabilitySchema = z.object({
  unitId: z.string().min(1), definitionId: z.string().min(1),
  accountPrefix: z.string().trim().min(1).max(30), mode: z.enum(['REQUIRED', 'OPTIONAL', 'UNAVAILABLE']),
}).strict();
export const RemoveApplicabilitySchema = z.object({ unitId: z.string().min(1) }).strict();

// domain/dimensions/resolveApplicability.ts e services/dimensionTagging.ts
export function resolveApplicability(rules: ApplicabilityRule[], accountCode: string, definitionId: string): ApplicabilityMode;
export function assertLegApplicability(legs: Array<{ accountCode: string; definitionIds: string[] }>, rules: ApplicabilityRule[]): void;
```

Rotas novas, sob `/api/dimensions`, com `unitId` obrigatório: `GET|PUT /applicability` e
`POST /applicability/:id/remove`. São **2 paths novos**, no RD-PR-14. As rotas de título não ganham path. **O piso
`BASELINE` não é alterado por ninguém** (T18).

## Testes-guarda que falhariam hoje

Critérios 1, 2 e 32 (o DTO recusa os campos), 5 (não há etiqueta para copiar), 9 e 11 (a retomada não lê centro), 13 a
17 (não há regra por eixo), 18 (título em conta com o booleano dá 400) e 27 (as rotas não existem). Os critérios 19 a 22
passam hoje e têm de continuar passando: são a guarda do que já existe.

## Fases

Nenhuma peça quebra a `main` sozinha: tabelas e colunas novas, campos opcionais, portão desligado até o RD-PR-15.
**Não precisa de `integration/*`.**

| PR | Itens | O que se testa junto | Revisão | Onde a sessão fecha |
|---|---|---|---|---|
| RD-PR-9 | RD-38 a 40 | contrato e contas puras | obrigatória (dinheiro) | handoff após os critérios 6, 7 e 24 (unit) |
| RD-PR-10 | RD-41 a 47 | a pagar, do banco à rota, com retomada | obrigatória | handoff após 1, 3 a 5, 8 a 12, 19 e a medição |
| RD-PR-11 | RD-48 a 51 | a receber, do banco à rota | obrigatória | handoff após 2, 20 e 21 |
| RD-PR-12 | RD-52 a 55 | tela do título contra a API | verde | handoff após o checklist de tela |
| RD-PR-13 | RD-56 a 60 | contrato da aplicabilidade e emenda do ADR | obrigatória (ADR) | handoff após 14 (unit) |
| RD-PR-14 | RD-61 a 65 | regra de aplicabilidade, do banco à rota | obrigatória (acesso) | handoff após 26, 27, 29 e 31 |
| RD-PR-15 | RD-66 a 69 | o portão nas três portas e a suíte "título antigo" | obrigatória | handoff após 13 a 22, 28 e 30 |
| RD-PR-16 | RD-70 a 73 | tela da aplicabilidade | verde | fecha o BRIEF e o nó |

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes |
|---|---|---|---|
| 9 | soma por conta e lado preservada; nenhuma perna ≤ 0 | `cd server && npx jest src/features/accounting/domain/titleDimensions src/features/accounting/dtos/__tests__/TitleDimensionDto.test.ts --selectProjects unit` | sem `number` em conta de dinheiro fora de `PostEntryInput`; `splitByLargestRemainder.ts` e `splitCents.ts` sem diff; `PayableDto.ts` e `ReceivableDto.ts` sem diff |
| 10 | pernas do critério 1; retomada idêntica; baixa e retenção sem etiqueta | `npx jest src/features/accounting/services/__tests__/PayableService.dimensions --selectProjects integration --runInBand`; `npx jest src/controllers/__tests__/payableDimensions --selectProjects acceptance` | linhas gravadas na transação do título; `buildSettlementInput*` e `buildWithholdingInput` sem diff; nenhum `sourceType` novo; "em vigor" exige `reversedById` nulo; `PostingService.ts` sem diff |
| 11 | o mesmo, a receber; ponte do CRM intacta | `npx jest src/features/accounting/services/__tests__/ReceivableService.dimensions --selectProjects integration --runInBand` | `CrmReceivableBridge.ts` sem diff; `buildReceiptInput*` sem diff |
| 12, 16 | estados, 375 px, teclado, pt/en | `cd my-app && npx vitest run features/accounting/components` e build de produção | paridade de chaves; divisão mostrada vem do servidor ou de inteiros, nunca de ponto flutuante |
| 13 | prefixo por segmento; mais longo vence | `npx jest src/features/accounting/domain/dimensions src/features/accounting/services/__tests__/dimensionTagging.applicability.test.ts --selectProjects unit` | `assertLegDimensions` sem diff; ninguém chama a função nova |
| 14 | recusas na transação; funcionário 403; contador 404 | `npx jest src/controllers/__tests__/dimensionApplicability --selectProjects acceptance`; `npx jest src/__tests__/route-spec-wiring.test.ts src/__tests__/openapi-paths.test.ts --selectProjects unit` | `BASELINE` sem diff; `tenantMemberGate.ts` e `auth.ts` sem diff; nenhum `resolveGovernance` nem `ownerUserId` no controller; `AccountingScopeSettings*` sem diff |
| 15 | três portas recusam; título antigo paga, recebe, cancela e retoma | `npx jest src/features/accounting/services/__tests__/TitleApplicability src/features/accounting/services/__tests__/PostingService.applicability --selectProjects integration --runInBand`; `npx jest src/controllers/__tests__/applicabilityGate --selectProjects acceptance` | `applicabilityGate` fora de todo esquema Zod; ligado só em 3 controllers; `reverseEntry` sem diff; 0 consulta nova em baixa e retomada |

### Fichas prontas (uma por PR)

Comum a todas: **Destino** `main` · **Se der errado** `git revert` do squash (ver "Destino do dado").

| PR | Branch | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto |
|---|---|---|---|---|---|---|
| RD-PR-9 | `dev/rateio-pr9-contrato-titulo` | snapshot de DTO; `AllocationRuleService.ts` (RD-PR-3 e 4) | espera OR-PR-0, RD-PR-1 e RD-PR-3 | 7 arquivos, ~450 linhas | revisor | nada muda para quem usa |
| RD-PR-10 | `dev/rateio-pr10-pagar` | `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `openapi.json`, `PayableService.ts` (tesouraria, repasse, alçada) | espera RD-PR-9 | 14 arquivos, ~800 linhas | revisor | API aceita centro e regra no a pagar; migration antes do código; anotar o p95 |
| RD-PR-11 | `dev/rateio-pr11-receber` | `ReceivableService.ts` (venda parcelada, contratos, tesouraria), `factory.ts`, `openapi.json` | espera RD-PR-10 | 10 arquivos, ~550 linhas | revisor | API aceita centro e regra no a receber |
| RD-PR-12 | `dev/rateio-pr12-tela-titulo` | os dois modais e os dois painéis; locales | espera RD-PR-10 e 11 | 12 arquivos, ~750 linhas | verde | campo de centro nos dois modais |
| RD-PR-13 | `dev/rateio-pr13-contrato-aplicabilidade` | snapshot de DTO; `dimensionTagging.ts` | espera RD-PR-9 (mesmo snapshot) | 9 arquivos, ~450 linhas | revisor | nada muda para quem usa |
| RD-PR-14 | `dev/rateio-pr14-aplicabilidade` | `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `routes/dimensions.ts`, `openapi.json` (RD-PR-1, 3 e 5) | espera RD-PR-13 | 14 arquivos, ~700 linhas | revisor | API das regras no ar; ainda sem efeito no lançamento; migration antes do código |
| RD-PR-15 | `dev/rateio-pr15-portao` | `PostingService.ts`, `EntryApprovalService.ts`, os dois serviços de título | espera RD-PR-11 e 14 | 12 arquivos, ~700 linhas | revisor | regra obrigatória e indisponível passam a recusar nas três portas |
| RD-PR-16 | `dev/rateio-pr16-tela-aplicabilidade` | `DimensionsPanel.tsx`, `JournalEntryModal.tsx` (RD-PR-3), locales | espera RD-PR-12 e 15 | 9 arquivos, ~650 linhas | verde | seção "Aplicabilidade" no painel de dimensões |

## Forks

### Decididos por delegação

F-RT-1 → **(a)** e F-RT-2 → **(a)**, decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim").
O SEC-B1-1 do ADR fica como está para o booleano `requiresDimension`, que segue valendo em todo escritor; o portão novo só
acrescenta recusas, nas três portas em que uma pessoa escolhe o centro. A emenda (RD-60) diz isso.

| # | Pergunta | Opções e custo | Recomendada | Pesquisa |
|---|---|---|---|---|
| **F-RT-1** (arquitetura) | Onde o "obrigatório" e o "indisponível" por eixo recusam? | **(a)** Em três portas onde uma pessoa informa o centro: lançamento manual, aprovação de rascunho e título criado pela tela. Custo: título e lançamento de máquina (venda, contrato, NF-e, CRM, folha) nascem sem centro mesmo em conta obrigatória, e só o relatório ("sem dimensão") mostra; emenda o SEC-B1-1 do ADR. **(b)** Em todo escritor original, como o booleano (T11). Custo: regra em `3.1` recusa toda venda e todo título de ponte; regra em `2.1.2` impede pagar título antigo; a retomada de título antigo falha para sempre (T14); exige centro padrão em cada ponte (5 escritores, T10, mais folha e depreciação) e uma isenção nova para a retomada; cerca de 3 PRs a mais e mudança em BRIEFs de vizinhos | **(a)** | Odoo, verificado: só confere o que a pessoa confirma na tela. Conflita com o nosso booleano, por isso é fork |
| **F-RT-2** (produto) | Dá para trocar o centro de um título já reconhecido? | **(a)** Não. Corrige-se cancelando e recriando o título, ou com lançamento manual de reclassificação (botão "Ratear", RD-18). Custo: título pago exige desfazer o pagamento antes de cancelar. **(b)** O título ganha "reclassificar": lança D conta no centro novo / C conta no centro antigo. Custo: `sourceType` novo com `seq` na chave (a chave do reconhecimento fica ocupada, T6), entrada na guarda `SUBLEDGER_OWNED_ENTRY`, tratamento de mês fechado; cerca de 2 PRs. **(c)** Trocar a etiqueta na perna já lançada. Custo: só serve quando o número de pernas não muda (centro único por centro único); muda relatório de mês fechado sem lançamento; contraria "lançado não se edita" | **(a)** agora; (b) fica possível depois, é aditiva | Odoo, verificado: troca no lugar, porque lá a distribuição fica fora do razão (`account_move_line.py:1823-1840`). Aqui a etiqueta é perna do razão |

Se o dono trocar o F-RT-1 para (b): RD-66 passa a chamar o portão sem o campo interno, RD-68 vale para toda chamada, os critérios
19 a 22 mudam de resultado e o BRIEF volta ao planejamento antes do RD-PR-13. RD-PR-9 a 12 não dependem do fork.

### Respondidos antes deste BRIEF

R-GE-4 (PRE-ADR §5): por eixo e conta ou prefixo, três modos. PRE-ADR §3.1: o booleano continua valendo. F-GE-1 a 3
(dono, 22/12). F-RD-1 e F-RD-2 (primeiro BRIEF).

## Destino do dado que já existe e como reverter

Nenhum título, lançamento ou conta existente é reescrito. Título antigo fica com 0 linhas e as duas colunas nulas, e é
lido como "sem centro". O booleano `requiresDimension` não é migrado. **Reverter:** `git revert` do squash, do último PR
para o primeiro. As migrations são aditivas: as três tabelas e as quatro colunas ficam órfãs. Lançamento já feito com
etiqueta segue válido (são pernas comuns) e o estorno dele continua copiando as etiquetas. Com o RD-PR-15 revertido, as
regras gravadas deixam de recusar. Com o RD-PR-10 ou 11 revertido, título criado com centro perde o centro **na
retomada** (se ainda não tinha lançamento): rodar o `reconcile` antes de reverter.

## Pendente de validação externa

Nenhuma. Não identifiquei pergunta de lei: R3 e R6 não mudam conta, valor, data nem retenção de nenhum lançamento, e a
ECD gerada não leva centro de custo (PRE-ADR G15, não reaberto). **Não pesquisei o acervo `ctresb/leis`.**

## Insumos ausentes

- O método da prévia (RD-16) e os modelos de regra ainda são plano. `resolveForTitle` supõe a forma do primeiro BRIEF.
- Não abri `my-app/features/accounting/components/DimensionsPanel.tsx` (674 linhas) nem os dois modais por dentro: os
  itens de tela são plano sobre arquivos que existem (T20).
- Não li `EntryApprovalService.approveEntry` além das linhas 273-282 (o portão do booleano na aprovação).

## Achados fora de escopo (na caixa)

- `L-20261222-200905-8886` (defeito): o booleano `requiresDimension` barra escritor automático e a retomada de título,
  com erro sem código, que o `reconcile` conta como `failed` para sempre (T11, T14).
- `L-20261222-200906-6e4d` (defeito): a retomada do a pagar perde as pernas de insumo e de imobilizado (T7).
- `L-20261222-200907-9419` (spec): `accountingResetClassification.ts` fora do write-set do primeiro BRIEF (5 modelos).
- `L-20261222-200908-e918` (feature): centro de custo em título e lançamento de máquina (CRM, NF-e, venda, contrato, repasse).

## Fora de escopo

- Centro de custo em venda, contrato, repasse, NF-e importada, folha e depreciação (títulos e lançamentos de máquina).
- Trocar o centro de título já reconhecido (F-RT-2).
- Etiqueta em baixa, recebimento, retenção, juros, multa e desconto.
- Migrar ou aposentar o booleano `requiresDimension`. Aplicabilidade por produto, parceiro ou categoria.
- Abrir qualquer rota a funcionário ou a contador. Importar título por planilha.
- Rateio entre unidades e rateio dentro do `postEntry` (PRE-ADR §8).

## Dependências de merge

- OR-PR-0 do orçamento (`splitByLargestRemainder`) · antes do RD-PR-9 · sem ele não há função de divisão.
- RD-PR-1 e RD-PR-3 (primeiro BRIEF) · antes do RD-PR-9 · `resolveForTitle` usa os modelos de regra e as recusas da prévia.
- RD-PR-10 · antes do RD-PR-11 · a migration das duas tabelas de título sai no 10.
- RD-PR-9 · antes do RD-PR-13 · os dois mexem no mesmo snapshot de DTO.
- RD-PR-14 · antes do RD-PR-15 · o portão lê a tabela que o 14 cria.
- PRs de `PayableService.ts` e `ReceivableService.ts` dos vizinhos (tesouraria, repasse, venda parcelada, contratos) ·
  junto ou logo depois · quem entrar depois refaz a base; conflito de texto nos construtores de reconhecimento.

## O que muda nos vizinhos (esta sessão não editou nenhum)

| Vizinho | O que muda |
|---|---|
| `TESOURARIA`, `REGUA-COBRANCA` e quem criar juros, multa ou desconto na baixa | Perna de resultado que nascer na baixa de um título com centro leva as linhas do título, por `applyTitleDimensions` (regra do Odoo, parte 2). Hoje não existe perna assim (T4) |
| `REPASSE-PARCEIRO` | Nada. Título `PARTNER_SHARE` não tem reconhecimento e não aceita centro (escolha 7) |
| `VENDA-PARCELADA`, `CONTRATOS-RECORRENTES` | Nada. O título deles tem contrapartida de balanço e nasce por ponte, fora do portão. Receita da venda segue sem centro |
| `IMPORTACAO-PLANILHA` | Nada: não importa título (busca por `pagar`, `receber`, `payable`, `receivable` no BRIEF: 1 ocorrência, sem relação) |
| `ORCAMENTO` | Nada a editar. O orçado × realizado por centro passa a ver a despesa de título no centro |
| `PROVISOES-AGENDADAS` | Rascunho de sistema sem centro, em conta com eixo obrigatório, só é aprovado depois de a pessoa pôr o centro (critério 17) |
| Primeiro BRIEF deste nó | O rascunho do rateio do mês passa pelo portão na aprovação: se **outro** eixo for obrigatório na conta, a pessoa completa antes de aprovar. Os PRs 1 e 4 precisam de `accountingResetClassification.ts` (lacuna na caixa) |

## Write-set

Contagem feita por nome, arquivo a arquivo. **Arquivo novo é plano**; os que existem foram conferidos com `ls` (✓).
Gerados (`*.gen.ts`, `__dto-shapes__.json`) não contam. `…/` = `server/src/features/accounting/`; `C/` = `server/src/controllers/`; `M/` = `my-app/features/accounting/components/`.

| PR | Arquivos | Conta |
|---|---|---|
| RD-PR-9 | `…/dtos/TitleDimensionDto.ts`; `…/dtos/__tests__/TitleDimensionDto.test.ts`; `…/dtos/__tests__/dtoShapeSnapshot.test.ts` ✓; `…/domain/titleDimensions/applyTitleDimensions.ts`; `…/domain/titleDimensions/__tests__/applyTitleDimensions.test.ts`; `…/services/AllocationRuleService.ts`; `…/services/__tests__/AllocationRuleService.resolveForTitle.test.ts` | **7** |
| RD-PR-10 | `server/prisma/schema.prisma` ✓; `server/prisma/migrations/<data>_title_dimension_lines/migration.sql`; `…/models/accountingResetClassification.ts` ✓; `…/repositories/IPayableRepository.ts` ✓; `…/repositories/PayableRepository.ts` ✓; `…/services/PayableService.ts` ✓; `…/dtos/PayableDto.ts` ✓; `…/dtos/__tests__/dtoShapeSnapshot.test.ts` ✓; `server/public/openapi.json` ✓; `…/domain/audit/auditCanonical.ts` ✓; `server/src/lib/factory.ts` ✓; `…/services/__tests__/PayableService.dimensions.integration.test.ts`; `C/__tests__/payableDimensions.acceptance.test.ts`; `server/src/jobs/measureTitleListCli.ts` | **14** |
| RD-PR-11 | `…/repositories/IReceivableRepository.ts` ✓; `…/repositories/ReceivableRepository.ts` ✓; `…/services/ReceivableService.ts` ✓; `…/dtos/ReceivableDto.ts` ✓; `…/dtos/__tests__/dtoShapeSnapshot.test.ts` ✓; `server/public/openapi.json` ✓; `…/domain/audit/auditCanonical.ts` ✓; `server/src/lib/factory.ts` ✓; `…/services/__tests__/ReceivableService.dimensions.integration.test.ts`; `C/__tests__/receivableDimensions.acceptance.test.ts` | **10** |
| RD-PR-12 | `my-app/lib/services/accountsPayable.service.ts` ✓; `my-app/lib/services/accountsReceivable.service.ts` ✓; `M/TitleDimensionField.tsx`; `M/__tests__/TitleDimensionField.test.tsx`; `M/CreatePayableModal.tsx` ✓; `M/CreateReceivableModal.tsx` ✓; `M/AccountsPayablePanel.tsx` ✓; `M/AccountsReceivablePanel.tsx` ✓; `M/__tests__/CreatePayableModal.dimensions.test.tsx`; `M/__tests__/CreateReceivableModal.dimensions.test.tsx`; `my-app/public/locales/pt/accounting.json` ✓; `my-app/public/locales/en/accounting.json` ✓ | **12** |
| RD-PR-13 | `…/models/DimensionApplicability.model.ts`; `…/dtos/DimensionDto.ts` ✓; `…/dtos/__tests__/DimensionApplicabilityDto.test.ts`; `…/dtos/__tests__/dtoShapeSnapshot.test.ts` ✓; `…/domain/dimensions/resolveApplicability.ts`; `…/domain/dimensions/__tests__/resolveApplicability.test.ts`; `…/services/dimensionTagging.ts` ✓; `…/services/__tests__/dimensionTagging.applicability.test.ts`; `docs/adr/ADR-INCR-DIM-COMPLETENESS-mandatory-axis.md` ✓ | **9** |
| RD-PR-14 | `server/prisma/schema.prisma` ✓; `server/prisma/migrations/<data>_dimension_applicability/migration.sql`; `…/models/accountingResetClassification.ts` ✓; `…/repositories/IDimensionRepository.ts` ✓; `…/repositories/DimensionRepository.ts` ✓; `…/services/DimensionService.ts` ✓; `C/dimensionController.ts` ✓; `server/src/routes/dimensions.ts` ✓; `server/src/routes/docs/dimensions.paths.ts` ✓; `server/public/openapi.json` ✓; `…/domain/audit/auditCanonical.ts` ✓; `server/src/lib/factory.ts` ✓; `…/services/__tests__/DimensionService.applicability.integration.test.ts`; `C/__tests__/dimensionApplicability.acceptance.test.ts` | **14** |
| RD-PR-15 | `…/dtos/PostingDto.ts` ✓; `…/services/PostingService.ts` ✓; `C/accountingController.ts` ✓; `…/services/EntryApprovalService.ts` ✓; `…/services/PayableService.ts` ✓; `…/services/ReceivableService.ts` ✓; `C/payableController.ts` ✓; `C/receivableController.ts` ✓; `…/services/__tests__/PostingService.applicability.integration.test.ts`; `…/services/__tests__/EntryApproval.applicability.integration.test.ts`; `…/services/__tests__/TitleApplicability.integration.test.ts`; `C/__tests__/applicabilityGate.acceptance.test.ts` | **12** |
| RD-PR-16 | `my-app/lib/services/dimensions.service.ts` ✓; `M/DimensionApplicabilityPanel.tsx`; `M/__tests__/DimensionApplicabilityPanel.test.tsx`; `M/DimensionsPanel.tsx` ✓; `M/TitleDimensionField.tsx`; `M/JournalEntryModal.tsx` ✓; `M/__tests__/JournalEntryModal.applicability.test.tsx`; locales pt e en ✓ | 7 + 2 = **9** |

O RD-PR-10 fica em 14 de 15 arquivos e no teto de 800 linhas. Se passar, a medição (RD-47, `measureTitleListCli.ts`) e
o RD-45 saem para um PR próprio entre o 10 e o 11; não há outro corte que se teste sozinho.

**Registros (choke points):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/dimensions.ts`,
`server/src/routes/docs/dimensions.paths.ts`, `server/public/openapi.json`, `…/domain/audit/auditCanonical.ts`,
`…/models/accountingResetClassification.ts`, `…/dtos/__tests__/dtoShapeSnapshot.test.ts`, `…/services/PostingService.ts`,
`…/services/EntryApprovalService.ts`, `…/services/dimensionTagging.ts`, `…/services/PayableService.ts`, `…/services/ReceivableService.ts`.
**Não entram:** `tenantMemberGate.ts`, `auth.ts`, `AccountingPolicy.ts`, `PurgeDeletedRecords.ts` (nenhum modelo novo tem
`deletedAt`), `openapi-paths.test.ts`, `splitByLargestRemainder.ts`, `splitCents.ts`, `CrmReceivableBridge.ts`,
`NfeImportService.ts`, `DynamicTableService.ts`, `AccountingScopeSettings*`.

## Caso adversarial e checagem (OPS-001)

- **Adversarial tentado:** "o eixo vira obrigatório e o título antigo não se paga". Segui a baixa (T2): as pernas são
  `2.1.2.01` e a conta do meio. Com F-RT-1 (a) a baixa nem passa pelo portão; com (b), uma regra em `2` a recusaria. Por
  isso (b) não é a recomendada e os critérios 19 a 22 existem.
- **Adversarial tentado:** "a retomada lança outra divisão". A regra pode mudar entre os dois commits; por isso o título
  guarda a foto (escolha 4) e o critério 8 troca a versão antes de retomar.
- **Checagem que teria falhado:** escrevi primeiro que "obrigatório" se liga por `automaticWriter`. Contei: 29 chamadas a
  `postEntry` fora de teste, 16 arquivos com a marca. Escritor sem a marca seria tratado como pessoa. Troquei por um
  campo ligado só em 3 controllers (critério 28).
- **Graus:** T1 a T6, T8 e T10 a T20 verificados com o arquivo aberto; T7 é inferido no efeito; T9 vem dos BRIEFs dos
  vizinhos, não do código; tamanhos em linhas dos PRs são estimativa (assumido).

## Frase de `executa`

> "Executa o BRIEF `BE-INCR-RATEIO-TITULO-APLICABILIDADE` (RD-PR-9 a RD-PR-16), com F-RT-1 em (a) e F-RT-2 em (a)."
