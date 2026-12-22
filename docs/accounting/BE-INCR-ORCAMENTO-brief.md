# BRIEF — orçamento por conta e mês, comparado com o realizado (ORCAMENTO)

> **Verdade:** hoje não existe orçamento no sistema (PRE-ADR-GERENCIAL G10, verificado). Este BRIEF cria o cadastro
> (conta de resultado × valor de um eixo de dimensão × mês, com versão), a comparação com o razão e a carga por
> planilha. Servidor e tela no mesmo BRIEF, em 8 PRs.
> **Risco:** o número "realizado" precisa bater com a DRE. Três pontos pesam: (1) somar só `Posted` e `Reconciled`,
> como o PRE-ADR escreveu, conta o estorno sozinho e erra o sinal; o certo é a lista `LEDGER_STATUSES` (E4);
> (2) a consulta nova agrega no banco com SQL escrito à mão, e não verifiquei como o Prisma grava a data no SQLite
> (item OR-17 prova antes de usar); (3) o F-OR-1 (meses passados numa revisão) foi decidido: (a).

```
RESUMO PARA O DONO
O QUE MUDA:     o dono digita ou importa quanto espera receber e gastar em cada conta, mês a mês, por centro de
                custo se quiser. Uma tela mostra orçado, realizado, diferença em reais e em percentual.
POR QUÊ:        linha 23 da régua está em "não". PRE-ADR-GERENCIAL §3.2, aceito em 22/12.
VALE PARA:      só o dono vê e edita (como a contabilidade hoje). Funcionário não alcança.
COMO FICA:      antes: orçamento em planilha, fora do sistema. depois: um orçamento vigente por unidade e ano,
                com revisões guardadas, e a comparação sai do razão.
NÃO FAZ:        não bloqueia compra, pagamento nem lançamento. Só compara.
CUSTO E RISCO:  8 PRs, 5 com revisão independente. 1 migration (2 tabelas novas, nada muda nas que existem).
DECISÃO SUA:    nada. F-OR-1 decidido pela sessão, por delegação sua: (a).
```

## Contexto

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó [`ORCAMENTO`](../plano/nos/ORCAMENTO.md), incrementos O1, O2 e O3 do
  [`PRE-ADR-GERENCIAL`](../adr/PRE-ADR-GERENCIAL.md) §10. É o primeiro BRIEF dos três do PRE-ADR.
- **Autorização:** dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na
  régua inteira" (`D-2026-12-22-LIDER-DE-MERCADO`). Campo `autorizacao` do nó: "Cobre o PRE-ADR, esta nota e o BRIEF.
  Não cobre código". Cobre exatamente este documento. **Não há `executa`.**
- **Insumos:** PRE-ADR-GERENCIAL §2, §3.2, §3.4, §5 a §10; cédula `D-2026-12-22-GERENCIAL-FORKS`;
  [`BE-INCR-IMPORTACAO-PLANILHA`](BE-INCR-IMPORTACAO-PLANILHA-brief.md) (na `main`); BRIEFs ainda fora da `main`, lidos
  por `git show`: `BE-INCR-INDICADORES-CUSTOM` (`dev/brief-indicadores`), `BE-INCR-EXPORT-RELATORIOS`
  (`dev/brief-export-relatorios`), `BE-INCR-PROVISOES-AGENDADAS` (`dev/brief-provisoes`); o código da tabela abaixo.
- **Vizinhos:** consome o razão (`PostingRepository`), dimensões (`DimensionRepository`), a importação contábil
  (`DataExchange`) e o duto de exportação. É consumido pelo `RATEIO-DIMENSOES` (R4) e pelo `RB-CONTABIL` (B2), que
  reusam a consulta do OR-PR-3, e pelo alerta de estouro (`BUDGET_OVERRUN`, `PRE-ADR-ENTREGA`), que não é daqui.

### O que existe hoje (lido nesta sessão)

Caminho `services/…`, `repositories/…`, `models/…`, `dtos/…`, `policies/…` parte de `server/src/features/accounting/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| E1 | Não há orçamento: nenhum modelo, rota ou tela | PRE-ADR G10; `server/prisma/schema.prisma` sem `Budget` | verificado |
| E2 | Total por conta agrega **no banco** (`groupBy`), com janela de datas e exclusão por `sourceType` | `repositories/PostingRepository.ts:59-91` | verificado |
| E3 | Total por conta **e valor de dimensão** carrega todas as pernas e soma em memória | `repositories/PostingRepository.ts:132-170` | verificado |
| E4 | Os relatórios leem `LEDGER_STATUSES = ['Posted', 'Reconciled', 'Reversed']`. `Reversed` entra para o lançamento estornado e o estorno darem zero | `models/ledgerStatus.ts:1-18` | verificado |
| E5 | A DRE vai de 1º de janeiro (UTC) até a data pedida e **exclui o encerramento** (`CLOSING_SOURCE_TYPE`) | `services/AccountingReportService.ts:819-839` | verificado |
| E6 | Ano fiscal é o ano civil: a DRE parte de `Date.UTC(ano, 0, 1)` e `JournalEntry.fiscalYear` é inteiro | `services/AccountingReportService.ts:830`; `schema.prisma:867` | verificado |
| E7 | Natureza da conta: `Asset`, `Liability`, `Equity`, `Revenue`, `Expense`. Conta folha é `acceptsEntries = true`. Não há natureza "custo": custo é `Expense` | `schema.prisma:692-693` | verificado |
| E8 | Sinal já usado no resultado por dimensão: receita = crédito − débito; despesa = débito − crédito | `services/DimensionReportService.ts:209-220` | verificado |
| E9 | Soma pela árvore de valores (pai inclui filhos) existe, em memória, sobre o total já agregado | `services/DimensionReportService.ts:320-334` | verificado |
| E10 | Uma perna tem no máximo um valor por eixo; perna sem etiqueta cai em "sem dimensão" | `schema.prisma:1513`; `repositories/PostingRepository.ts:145-147` | verificado |
| E11 | `canManage` e `canRead` só exigem ator no escopo. Há `canReadDimension` como molde de método por assunto | `policies/AccountingPolicy.ts:14-24, 68-74` | verificado |
| E12 | A família `accounting` é "só dono" no gate de funcionário. Rota nova em `/api/accounting/…` herda isso | `server/src/middleware/tenantMemberGate.ts:62-99` | verificado |
| E13 | A importação contábil tem dois passos (envia e valida → confirma), três tipos, e o tipo é texto livre no banco | `models/DataExchange.model.ts:8-12`; `services/DataExchangeImportService.ts:128-206, 212-262` | verificado |
| E14 | O job de importação tem `periodStart` e `periodEnd` | `schema.prisma:933` (modelo `AccountingDataExchangeJob`) | verificado |
| E15 | O modelo de planilha sai de `TEMPLATE_HEADERS[tipo]`, e o DTO aceita `templateKind` de **todo** `IMPORT_KINDS` | `services/DataExchangeExportService.ts:158, 301-302`; `dtos/DataExchangeDto.ts:73` | verificado |
| E16 | `splitCents` soma exato, mas arredonda cada parte e joga a diferença na última: 6 centavos em 12 meses dão onze parcelas de 1 e dezembro com **−5** (`L-20261222-194043-fae2`) | `domain/splitCents.ts:8-21` | verificado |
| E17 | Apagar conta é soft-delete e só confere lançamentos e a porta `AccountDeletionGuard` | `services/PostingService.ts:1071-1115` | verificado |
| E18 | A tela contábil é uma lista de abas (`Tab`), cada painel montado por `activeTab` | `my-app/features/accounting/AccountingView.tsx:58, 540-567` | verificado |
| E19 | O painel de importação lista os tipos por chave de tradução | `my-app/features/accounting/components/ImportExportPanel.tsx:17` | verificado |
| E20 | Eventos de auditoria têm lista de campos permitidos por tipo | `domain/audit/auditCanonical.ts:50-54` | verificado |
| E21 | `AccountingScopeSettings` é governado pelo contador: com contador ativo, o `PUT` do dono responde 409 | `services/AccountingScopeSettingsService.ts:78-90` (roteiro da rodada; não reabri) | inferido |
| E22 | Não há SQL escrito à mão sobre `journal_entries` no servidor. O único uso de `$queryRaw` de produção é o motor de tabelas | busca `\$queryRaw\|\$executeRaw` em `server/src` | verificado |

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão, sem subagente)

**Dúvida:** (1) ao revisar o orçamento no meio do ano, os meses passados podem mudar? (2) linha num valor pai de
dimensão compara com o quê? (3) como se lê a diferença (sinal)?
**Fonte:** ERPNext, porque o Odoo Community não tem orçamento (PRE-ADR §4: 0 caminhos com `budget` em 52 478).
**Regra adotada (D-2026-12-03-ODOO, fonte ERPNext):**
- (2) O realizado de uma linha num valor pai **inclui os filhos**. Conta sintética não recebe orçamento.
- (3) Parcial: o realizado exclui o encerramento do período. O sinal por natureza é nosso (E8), ver "Contexto".
**Sem resposta:** (1). Revisar cancela o orçamento anterior e cria um rascunho com cópia; nenhum código olha se o mês
já passou. Sem condição escrita não é regra (passo 7 da skill). Virou o **F-OR-1**, decidido em (a).
**Contexto (não é regra):** o relatório de variação do ERPNext calcula realizado = débito − crédito para qualquer conta
e variação = orçado − realizado; receita sai negativa (inferido: não rodei). Lá a revisão cancela o anterior na hora;
aqui o anterior vale até a cópia ser aprovada (R-GE-6).
**Opções configuráveis:** nenhuma sobre os três pontos (as de bloqueio estão no PRE-ADR §4, R-GE-7).
**Onde vi:** `frappe/erpnext`@`d227589` (`version-16`) — `accounts/report/budget_variance_report/budget_variance_report.py`
(`get_actual_transactions`, `get_cost_center_with_children`, linhas 121-168, 240-255, 380-390);
`accounts/doctype/budget/budget.py` (`validate_account` 176-190, `validate_existing_expenses` 219-258, `revise_budget`
951-961); `budget.js` (ação "Revise Budget", 38-99).
**Busca negativa:** `budget.py` e `budget.js` por `revis|past|lock|today|nowdate|read_only`: nenhuma condição por mês
decorrido (26 caminhos com `budget` na árvore de 5 828).
**Configurações e ligações varridas:** `budget.js` aberto; `accounts_settings` e `hooks.py`: **não varri**.
**Não olhei:** `budget_controller.py`, os testes, a importação genérica do Frappe (por isso a pergunta "importar soma
ou substitui" não foi levada ao ERP: segue o padrão nosso, escolha 12).
**No Luminaris:** (2) casa com a soma pela árvore que já temos (E9). (3) vale o nosso sinal (E8). "Cost center" foi
traduzido para "valor de um eixo de dimensão".

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **Realizado lê `LEDGER_STATUSES`, a mesma constante da DRE** (E4), fora o encerramento (E5). **Corrige o texto do
   PRE-ADR §3.2**, que diz "`Posted` e `Reconciled`". Simulação: despesa de R$ 300,00 lançada (D) e estornada. O
   original vira `Reversed` (D 300,00) e o estorno nasce `Posted` (C 300,00). Com a constante: 0,00. Só com `Posted` e
   `Reconciled`: −300,00. Rascunho, pendente de aprovação e o `Discarded` do `PROVISOES-AGENDADAS` (PA-17) ficam fora
   porque não estão na constante. O serviço importa a constante; não escreve lista própria.
2. **Um leitor só.** A consulta nova entra no `PostingRepository`, o mesmo repositório que a fonte `ledgerPostings`
   dos indicadores lê (`groupByAccount`, IC-7). Não nasce repositório de leitura novo.
3. **Mês é o mês UTC da data do lançamento**, como a DRE (E5, E6). Ano fiscal = ano civil. `fiscalYear` entre 2000 e 2100.
4. **Trava de "um vigente" sem SQL à mão:** coluna `slot` (`'ACTIVE'`, `'DRAFT'` ou nulo) com
   `@@unique([userId, unitId, fiscalYear, slot])`. No SQLite, nulo não colide: cabem vários `ARCHIVED`, um `ACTIVE` e
   um `DRAFT` por unidade e ano. Não há índice parcial na `main` hoje (busca `CREATE UNIQUE INDEX.*WHERE` em
   `server/prisma/migrations`: 0); por isso não uso.
5. **Um rascunho por unidade e ano.** Consequência: "duas aprovações de rascunhos diferentes" não existe. A segunda
   aprovação do mesmo rascunho devolve o mesmo `ACTIVE` (200). O 400 `budget_already_active` do PRE-ADR §3.2 sai.
6. **Três estados, como no PRE-ADR.** Descartar rascunho e aposentar o vigente são o mesmo comando (`archive`). O
   rascunho descartado fica `ARCHIVED` com `approvedAt` nulo. Não há soft-delete nem exclusão.
7. **O eixo não muda depois de criado.** Trocar de eixo é arquivar o rascunho e criar outro.
8. **Valor por linha:** inteiro em centavos, com sinal (dedução de receita é negativa). Teto do DTO: 10^13 centavos em
   módulo. Linha com 0 é "orçado zero"; linha ausente é "não orçado". Mandar `null` apaga a linha.
9. **Distribuição do anual:** piso mais maior resto, como o PRE-ADR diz: cada mês recebe o piso e os centavos que sobram
   vão um a um, de janeiro em diante. Total negativo: divide o módulo e devolve o sinal. Não usa `splitCents` (E16).
10. **Diferença = realizado − orçado.** Percentual em pontos-base sobre o módulo do orçado; orçado zero ou ausente →
    `null` (a tela mostra "—"). `favorable`: receita com diferença ≥ 0; despesa com diferença ≤ 0.
11. **Total do realizado não soma linhas.** Sai do "próprio" de cada conta e valor, uma vez. Quando pai e filho têm
    linha, o realizado do filho aparece nas duas, e a linha do pai leva `includesBudgetedChildren: true`.
12. **Importar grava por cima, não soma e não apaga o que não veio.** Célula vazia não mexe; `0` grava zero. É o padrão
    do `BE-INCR-IMPORTACAO-PLANILHA` (IP-10). A confirmação é **uma transação só**: ou entram todas as linhas válidas,
    ou nenhuma. Difere do sucesso parcial dos outros tipos porque meio orçamento não serve.
13. **A importação é um tipo novo do `DataExchange` contábil** (`IMPORT_BUDGET`), nas rotas que já existem. Não usa a
    família `cadastro-imports` (ela grava em tabela do usuário). Reusa o leitor com tipo de célula e o escritor do
    PR-1 daquele BRIEF (IP-1 a IP-4). O alvo é o rascunho do ano informado; o ano vai em `periodStart`/`periodEnd` (E14).
14. **Rotas em `/api/accounting/budgets`**, família "só dono" (E12). `tenantMemberGate.ts` **não muda**. Nada abre a
    funcionário.
15. **Orçamento não mora em `AccountingScopeSettings`** (E21). É entidade própria: com contador ativo, o dono grava e
    recebe 200 (critério 22).
16. **Conta apagada depois de orçada:** a linha fica. A tela mostra o nome com "(excluída)". Aprovar revalida todas as
    linhas; conta apagada, sintética ou de balanço reprova a aprovação com a lista. `deleteAccount` não muda (E17).
17. **Tela a 375 px:** a grade mostra conta, um mês escolhido e o total do ano. As 12 colunas aparecem a partir de
    1024 px. Entre os dois, rolagem horizontal com a coluna da conta fixa.
18. **PDF do orçado × realizado** traz o acumulado da janela (orçado, realizado, diferença, %). A planilha traz os
    meses. Doze meses × 4 colunas não cabem numa folha deitada.
19. **Janela padrão da comparação:** janeiro até o mês corrente da unidade (`scopeToday`), se o ano é o corrente;
    senão, o ano inteiro.
20. **Teto:** 12 000 linhas por orçamento (1 000 pares conta × valor); 1 200 linhas por pedido de gravação; a tela
    recebe no máximo 5 000 linhas de comparação. Os três **recusam** (400), não cortam em silêncio.

## Desenho

**Dado (Prisma first-class; Registro de Fronteira no PRE-ADR §2).**

| Modelo | Campos | Travas |
|---|---|---|
| `Budget` (`budgets`) | `id`, `userId`, `unitId`, `fiscalYear`, `version`, `name`, `definitionId?`, `status`, `slot?`, `revisionOfId?`, `rowVersion`, `createdById`, `approvedById?`, `approvedAt?`, `archivedAt?`, datas | `@@unique([userId, unitId, fiscalYear, version])`; `@@unique([userId, unitId, fiscalYear, slot])` |
| `BudgetLine` (`budget_lines`) | `id`, `budgetId`, `userId`, `unitId`, `accountId`, `valueKey` (id do valor, ou `-`), `yearMonth` (`AAAA-MM`), `amountCents` (BigInt) | `@@unique([budgetId, accountId, valueKey, yearMonth])`; `@@index([userId, unitId])`; apaga em cascata com o `Budget` (só usado em teste; não há rota de exclusão) |

`valueKey = '-'` quer dizer: num orçamento **sem eixo**, a conta inteira; num orçamento **com eixo**, as pernas sem
etiqueta naquele eixo (E10).

**Estados.** `DRAFT` → `ACTIVE` → `ARCHIVED`; `DRAFT` → `ARCHIVED` (descartado). Toda mudança de estado e toda gravação
de linha fazem, **na mesma transação**, `updateMany` no `Budget` com `where { id, status, rowVersion }` e
`rowVersion + 1`. Contagem 0 → relê e responde 409 `budget_version_conflict` ou 400 `budget_not_draft`. Aprovar, na
ordem: (1) trava o rascunho; (2) revalida as linhas; (3) o `ACTIVE` anterior vira `ARCHIVED` com `slot` nulo; (4) o
rascunho vira `ACTIVE` com `slot 'ACTIVE'`; (5) evento. Tudo numa transação: não há estado entre os passos.

**Realizado.** Para cada conta de resultado folha, valor e mês da janela: despesa = débito − crédito; receita =
crédito − débito (E8). A linha num valor pai soma os descendentes (E9).

**Simulação (janeiro, um eixo "centro de custo", valores Loja › Balcão):**

| Conta (natureza) | Linha em | Orçado | Lançamentos | Realizado | Diferença | % | Favorável |
|---|---|---|---|---|---|---|---|
| Aluguel (`Expense`) | Loja | 5.000,00 | D 5.600,00 em Loja | 5.600,00 | +600,00 | +12,00 | não |
| Material (`Expense`) | Loja | 1.000,00 | D 400,00 em Loja; D 250,00 em Balcão | 650,00 | −350,00 | −35,00 | sim |
| Serviços (`Revenue`) | `-` | 40.000,00 | C 42.000,00 e D 1.000,00, sem etiqueta | 41.000,00 | +1.000,00 | +2,50 | sim |
| Energia (`Expense`) | (sem linha) | — | D 300,00 em Balcão | 300,00 | — | — | — ("não orçado") |

Total realizado: receita 41.000,00; despesa 5.600,00 + 400,00 + 250,00 + 300,00 = 6.550,00; resultado 34.450,00. É o
número que a DRE de janeiro tem de dar no mesmo dado.

## Checklist numerado (um commit por item, id no título)

### OR-PR-0 — contrato (só DTO e funções puras)

- **OR-1.** `dtos/BudgetDto.ts`: esquemas da seção "Contratos", todos `.strict()`. Snapshot de forma dos DTOs e o
  arquivo gerado em `my-app/types/contracts/accounting/` regenerados.
- **OR-2.** `domain/splitByLargestRemainder.ts`: `(totalCents: bigint, weights: number[]) => bigint[]`, piso mais maior
  resto, empate pela ordem; é a mesma função que o `RATEIO-DIMENSOES` usa. `domain/budget/distributeAnnual.ts` a chama
  com 12 pesos iguais. Teste de propriedade: soma exata, nenhuma parcela com sinal contrário ao do total, total
  negativo, total menor que 12 centavos.
- **OR-3.** `domain/budget/budgetVariance.ts` (pura): recebe linhas, totais por conta, valor e mês, a árvore de
  valores e as contas; devolve as linhas da comparação e os totais (escolhas 10 e 11). Teste com a simulação acima.
- **OR-4.** `models/Budget.model.ts`: tipos, `BUDGET_STATUSES`, `NO_DIMENSION_KEY = '-'`, tetos da escolha 20.

### OR-PR-1 — dado e serviço de rascunho (sem rota)

- **OR-5.** Migration aditiva: `budgets` e `budget_lines`. É o **primeiro commit** e sobe antes do código.
- **OR-6.** `repositories/BudgetRepository.ts` e a interface: tudo filtra por `accountingScopeWhere(scope)`; aceita `tx`.
- **OR-7.** `AccountingPolicy`: `canManageBudget` e `canReadBudget`, que delegam a `canManage` e `canRead` (E11).
- **OR-8.** `services/BudgetService.ts`: `create`, `list`, `get`, `rename`. `create` calcula `version = maior + 1`
  dentro da transação; `P2002` no `slot` → 409 `budget_draft_exists`; com `ACTIVE` no ano → 400 `budget_use_revise`.
- **OR-9.** `BudgetService.putLines`: valida cada linha (conta viva, folha, `Revenue` ou `Expense`; valor `ACTIVE` do
  eixo do orçamento, ou `-`; mês dentro do `fiscalYear`), expande `annual`, grava por `upsert`, apaga as `null`, e
  **conta as linhas depois de gravar, na mesma transação**: acima de 12 000 → desfaz e 400 `budget_too_large`.
- **OR-10.** Eventos `budget.created` e `budget.lines_changed` na lista do `auditCanonical.ts`, só com ids, ano,
  versão e contagem (sem valor).
- **OR-11.** `factory.ts`: `getBudgetService()`.

### OR-PR-2 — aprovar, revisar, arquivar e as rotas

- **OR-12.** `BudgetService.approve` (ordem da seção "Desenho"). Rascunho sem linha → 400 `budget_empty`. Linha que
  não revalida → 400 `budget_lines_invalid` com até 50 linhas. Repetição: já `ACTIVE` → devolve o mesmo, sem evento novo.
- **OR-13.** `BudgetService.revise`: copia o `ACTIVE` e as linhas para um `DRAFT` de versão seguinte, com
  `revisionOfId`. Já existe rascunho no ano → 409 `budget_draft_exists`. Meses passados podem mudar (F-OR-1 a), com a lista
  dos alterados na tela e no evento (critério 9).
- **OR-14.** `BudgetService.archive`: `DRAFT` ou `ACTIVE` → `ARCHIVED`, `slot` nulo. Já `ARCHIVED` → devolve o mesmo.
- **OR-15.** Eventos `budget.approved` (com `archivedBudgetId`) e `budget.archived`.
- **OR-16.** `controllers/budgetController.ts`, as rotas em `routes/accounting.ts` (a estática `/budgets/variance` é
  reservada **antes** de `/budgets/:id`), `routes/docs/accounting.budgets.paths.ts` e `openapi.json` (o teste
  `openapi-paths.test.ts` conta os caminhos).

### OR-PR-3 — a consulta que agrega no banco e o orçado × realizado

- **OR-17.** **Prova de formato, antes da consulta:** teste de integração que grava lançamentos pelo `postEntry` em
  31/01 23:59:59.999Z e 01/02 00:00:00.000Z, com e sem etiqueta, um estorno e um encerramento. Falha hoje (o método
  não existe). É o teste que decide entre função de data do SQLite e janelas com parâmetro (E22; não verifiquei o
  formato gravado).
- **OR-18.** `PostingRepository.sumByAccountValueMonth(scope, statuses, { definitionId | null, from, to, natures?,
  excludeSourceTypes? })` e a linha na interface. Junta perna, lançamento e, havendo eixo, a etiqueta daquele eixo;
  `GROUP BY` conta, valor e mês **no banco**; valores ligados por parâmetro (`Prisma.sql`), nunca por texto montado;
  filtra `userId` e `unitId` nas duas tabelas. `valueId` vem nulo sem eixo e, com eixo, na perna sem etiqueta.
- **OR-19.** Equivalência: no dado do OR-17, para cada mês, o resultado é igual ao de `groupByAccountAndDimension`
  (E3) com a mesma janela. `groupByAccountAndDimension` **não é trocado** aqui (lacuna `L-20261222-163536-e8ac`).
- **OR-20.** `services/BudgetVarianceService.ts`: confere `canReadBudget`, escolhe o orçamento (o pedido, ou o
  `ACTIVE` do ano, ou nenhum), chama OR-18 com `LEDGER_STATUSES` e `[CLOSING_SOURCE_TYPE]`, e monta com OR-3. Porta
  estreita `IBudgetVarianceReader` na fábrica, para a exportação e para o alerta futuro.
- **OR-21.** Rota `GET /accounting/budgets/variance`, documentação e `openapi.json`.
- **OR-22.** Amarração com a DRE: teste de integração em que `totals.resultCents` do ano é igual ao resultado líquido
  de `incomeStatement` em 31/12, no mesmo dado, com estorno e encerramento.
- **OR-23.** `server/src/jobs/measureBudgetVarianceCli.ts`: semeia 50 mil lançamentos numa unidade, chama a
  comparação de 12 meses 20 vezes e imprime o p95 (o 19º valor). Acima de 3 s: propõe índice no PR e não mergeia sem ele.

### OR-PR-4 — tela do orçamento

- **OR-24.** `my-app/lib/services/budgets.service.ts` e a aba `orcamento` em `AccountingView.tsx` (E18).
- **OR-25.** `BudgetPanel`: escolhe o ano; lista as versões com estado, quem aprovou e quando; botões Criar, Revisar,
  Aprovar e Arquivar com confirmação. Estados: vazio ("Ainda não há orçamento para 2027" + Criar), carregando
  (`aria-busy`), erro com "Tentar de novo", sem permissão.
- **OR-26.** `BudgetGrid`: uma linha por conta e valor; 12 meses e o total; "Distribuir o anual"; acrescentar linha
  por busca de conta folha de resultado e de valor. Só `DRAFT` edita. Salva em lote com `expectedVersion`; no 409,
  mostra "outra pessoa mudou este orçamento" e recarrega sem perder o que foi digitado.
- **OR-27.** Entrada de dinheiro: texto `1.234,56` vira centavos **por texto**, nunca `float × 100`. Se o `my-app`
  não tiver a função (não achei por `parse*Cents|*ToCents`), ela nasce em `features/accounting/lib/parseCents.ts`.
- **OR-28.** Escolha 17 (375 px) e teclado: Tab e Shift+Tab entre células, Enter confirma, Esc desfaz a célula; foco
  preso no diálogo de confirmação.
- **OR-29.** Textos em `accounting.json`, pt e en, sob `budget.*`.

### OR-PR-5 — tela do orçado × realizado

- **OR-30.** `BudgetVariancePanel`: ano, versão (padrão: a vigente), janela de meses. Colunas orçado, realizado,
  diferença e %; por mês ou acumulado. Linha "não orçado" marcada. Diferença favorável e desfavorável com texto ou
  ícone, não só cor.
- **OR-31.** Sem orçamento no ano: mostra só o realizado e o aviso "Não há orçamento vigente para 2027".
- **OR-32.** Estados (vazio, carregando, erro com "Tentar de novo", sem permissão, 400 `variance_too_large`), 375 px
  (uma coluna de período por vez), teclado e textos pt e en.

### OR-PR-6 — importar por planilha (depois do PR-1 do `BE-INCR-IMPORTACAO-PLANILHA` na `main`)

- **OR-33.** `IMPORT_BUDGET` em `IMPORT_KINDS`; o DTO de envio ganha `fiscalYear`, obrigatório neste tipo e **400 nos
  outros** (parâmetro aceito e ignorado é defeito).
- **OR-34.** `services/budgetImportValidator.ts` (pura): colunas `conta`, `valor_dimensao`, `jan`…`dez`, `anual`.
  Lê pelo leitor com tipo de célula (IP-3). Erros por linha: conta que não existe, sintética ou de balanço; valor fora
  do eixo; `valor_dimensao` preenchido em orçamento sem eixo; `anual` e meses juntos; chave repetida no arquivo;
  número inválido; módulo acima do teto.
- **OR-35.** Envio: sem rascunho no ano → 400 `budget_draft_not_found` (nada é gravado). Com rascunho: job
  `VALIDATED`, ano em `periodStart`/`periodEnd`.
- **OR-36.** Confirmação: `BudgetService.applyImportedLines` dentro de **uma** transação com a trava do rascunho, as
  linhas, as linhas do job, o job `COMMITTED` e o evento `data_exchange.import_committed`. A transação relê o estado
  do job: já `COMMITTED` → devolve igual. Linha que deixou de valer entre o envio e a confirmação → nada é gravado, o
  job vira `FAILED` e as linhas levam o erro.
- **OR-37.** Modelo para baixar: `TEMPLATE_HEADERS.IMPORT_BUDGET` (E15) com uma linha por conta folha de resultado
  da unidade (código e nome) e os meses vazios. Escritor do IP-4 (`;`, BOM, célula que começa com `=` protegida).
- **OR-38.** Tela: botão "Importar planilha" no rascunho, com baixar modelo, enviar, prévia (válidas, inválidas, erro
  por linha), confirmar. Rótulo do tipo novo no painel de importação (E19), pt e en.

### OR-PR-7 — exportar o orçado × realizado (depois dos PR-4, PR-5 e PR-8 do `EXPORT-RELATORIOS` na `main`)

- **OR-39.** Tipo `EXPORT_BUDGET_VARIANCE` no duto: CSV e planilha com uma linha por conta, valor e mês. Lê
  `IBudgetVarianceReader`. `precheck` com `canReadBudget`. **Não** entra em `DELIVERABLE_EXPORT_KINDS`.
- **OR-40.** PDF (escolha 18) na casca comum do `reportPdfHtml`, com o rodapé "Relatório gerencial"; entra nos
  cenários do `measurePdfReportsCli`.
- **OR-41.** `ReportExportMenu` no `BudgetVariancePanel`, enviando os parâmetros que o servidor devolveu.

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** uma unidade sem orçamento em 2027, **quando** o dono cria "Orçamento 2027" com o eixo "centro de custo",
   **então** recebe 201 com `status: 'DRAFT'`, `version: 1`, `rowVersion: 0` e nenhuma linha.
2. **Dado** o rascunho do critério 1, **quando** grava `annual` de R$ 1.000,00 para uma conta de despesa folha em
   "Loja", **então** existem 12 linhas, janeiro a abril com 8.334 centavos e as outras com 8.333, e a soma é 100.000;
   **e quando** o anual é 6 centavos, **então** janeiro a junho ficam com 1, o resto com 0 e nenhuma linha é negativa.
3. **Dado** um rascunho com linhas válidas, **quando** o dono aprova, **então** ele vira `ACTIVE` com `approvedById` e
   `approvedAt`, e gravar linha nele responde 400 `budget_not_draft`.
4. **Dado** um `ACTIVE` versão 1, **quando** o dono revisa, **então** nasce um `DRAFT` versão 2 com as mesmas linhas e
   `revisionOfId` da versão 1, e a versão 1 **continua** `ACTIVE`.
5. **Dado** o critério 4, **quando** a versão 2 é aprovada, **então**, na mesma resposta, a 1 está `ARCHIVED`, a 2
   `ACTIVE`, e `GET /budgets/:id` da versão 1 ainda devolve as linhas.
6. **Dado** os lançamentos da simulação, **quando** o dono abre o orçado × realizado de janeiro, **então** cada linha
   traz os números da tabela "Simulação", e "Energia" aparece com `budgetCents: null` e `unbudgeted: true`.
7. **Dado** uma despesa de R$ 300,00 lançada e estornada em março, **quando** a comparação é lida, **então** o
   realizado da conta em março é 0 (e não −30.000 centavos).
8. **Dado** um ano com estorno e lançamento de encerramento em 31/12, **quando** se compara `totals.resultCents` do
   ano com o resultado líquido de `incomeStatement` em 31/12, **então** os dois são iguais, centavo a centavo.
9. **Dado** uma revisão em julho (F-OR-1 a), **quando** o dono muda o valor de março, **então** a
   gravação responde 200, a tela lista "meses já passados alterados: março" antes de aprovar, e o evento
   `budget.approved` leva `changedPastMonths: ['2027-03']`.
10. **Dado** um rascunho de 2027 com eixo, **quando** o dono envia a planilha modelo com 3 contas preenchidas e
    confirma, **então** as linhas das 3 contas têm os valores do arquivo e as outras linhas do rascunho não mudam.
11. **Dado** a comparação na tela, **quando** o dono escolhe "Exportar → planilha", **então** o arquivo tem uma linha
    por conta, valor e mês, com os mesmos centavos da resposta da rota.

**Negativos e bordas**

12. **Conta sintética ou de balanço.** **Dado** uma conta com `acceptsEntries = false` ou natureza `Asset`,
    **quando** entra numa linha, **então** 400 `budget_account_not_allowed`, com o código da conta, e nada é gravado.
13. **Vazio.** **Dado** um ano sem orçamento e sem lançamento, **quando** a comparação é pedida, **então** 200 com
    `budget: null`, `rows: []` e totais zero; a tela mostra o estado vazio com "Criar orçamento".
14. **Orçado sem realizado.** **Dado** uma linha de R$ 500,00 numa conta sem lançamento no mês, **então** a linha
    aparece com `actualCents: 0`, diferença −50.000 e −10.000 pontos-base.
15. **Repetição.** **Dado** um orçamento já `ACTIVE`, **quando** `approve` chega de novo, **então** 200 com o mesmo
    corpo e **um** evento `budget.approved` na trilha.
16. **Concorrência, aprovar × editar.** **Dado** um rascunho em `rowVersion 3`, **quando** `approve` e `putLines`
    chegam juntos com `expectedVersion 3`, **então** exatamente um responde 200; o outro, 409
    `budget_version_conflict` ou 400 `budget_not_draft`; e o `ACTIVE` não contém linha gravada depois da aprovação.
17. **Concorrência, dois rascunhos.** **Dado** nenhum rascunho em 2027, **quando** dois `POST /budgets` (ou dois
    `revise`) chegam juntos, **então** um responde 201 e o outro 409 `budget_draft_exists`; existe um `DRAFT` só.
18. **Uso errado.** `fiscalYear` 1999, mês `2028-01` num orçamento de 2027, `valueKey` de outro eixo, id que não
    existe, campo a mais no corpo: 400 (ou 404 no id), cada um com o seu código, e nada é gravado.
19. **Permissão.** **Dado** um funcionário da conta, **quando** chama qualquer rota `/api/accounting/budgets…`,
    **então** 403 `MEMBER_ROUTE_NOT_ENABLED`. **Dado** um ator sem `canReadBudget`, **então** 403, nunca 401.
20. **Multiunidade.** **Dado** duas unidades com orçamento e lançamentos, **quando** a unidade A lê a lista, o
    orçamento e a comparação, **então** nenhuma linha, valor ou centavo da unidade B aparece; o id de um orçamento de
    B responde 404.
21. **Teto.** **Dado** um rascunho com 11 990 linhas, **quando** um pedido grava mais 20, **então** 400
    `budget_too_large` e o rascunho continua com 11 990.
22. **Contador ativo.** **Dado** uma unidade com contador responsável ativo, **quando** o dono cria, edita e aprova
    um orçamento, **então** recebe 200/201 (não 409) e nenhuma proposta é criada.
23. **Conta apagada depois.** **Dado** um rascunho com linha numa conta que foi apagada, **quando** o dono aprova,
    **então** 400 `budget_lines_invalid` com a linha; depois de apagar a linha (`null`), a aprovação passa.
24. **Importação com erro.** **Dado** uma planilha com 10 linhas válidas e 2 com conta sintética, **quando** é
    enviada, **então** o job fica `VALIDATED` com 10 válidas e 2 inválidas, cada inválida com o motivo; confirmar
    grava as 10, numa transação.
25. **Importação repetida e em paralelo.** **Dado** um job `VALIDATED`, **quando** `commit` chega duas vezes ao mesmo
    tempo, **então** as linhas ficam iguais ao arquivo e a trilha tem **um** `data_exchange.import_committed`.
26. **Importação sem rascunho.** **Dado** um ano só com `ACTIVE`, **quando** a planilha é enviada, **então** 400
    `budget_draft_not_found` com o texto "revise o orçamento vigente antes de importar".
27. **Falha no meio da confirmação.** **Dado** um erro forçado depois de gravar metade das linhas, **então** o
    rascunho não tem nenhuma linha do arquivo, o `rowVersion` é o de antes e o job não está `COMMITTED`.
28. **Parâmetro em tipo errado.** `fiscalYear` num envio de `IMPORT_JOURNAL_ENTRIES` → 400. `EXPORT_TEMPLATE` com
    `templateKind: 'IMPORT_BUDGET'` devolve o modelo, não erro 500.
29. **Tela.** Checklist binário: [ ] vazio, carregando, erro com "Tentar de novo" e sem permissão existem nos dois
    painéis; [ ] a 375 px não há rolagem horizontal da página e todo valor do mês escolhido é legível; [ ] criar,
    digitar, distribuir, salvar, aprovar e exportar se fazem só com Tab, Shift+Tab, Enter e Esc; [ ] toda chave
    `budget.*` existe em pt e en; [ ] favorável e desfavorável não dependem só de cor.

**Não funcional:** orçado × realizado de 12 meses, uma unidade, **p95 ≤ 3 s** com 50 mil lançamentos semeados (destino
§14, "Desempenho, relatório"; medição do OR-23, 20 chamadas, p95 = 19º valor). Lista de versões **p95 ≤ 500 ms**.
Telas a 375 px e só pelo teclado, WCAG 2.2 AA (destino §14). Gravação de 1 200 linhas numa transação: mede-se e
anota-se no PR; sem alvo no destino §14 (assumido: abaixo de 2 s).

## Bordas, por contrato

| Borda | Resposta |
|---|---|
| Dado antigo | Não há. Ano sem orçamento mostra só o realizado (critério 13, OR-31) |
| Repetição | `approve` e `archive` devolvem o mesmo estado, sem evento novo; `putLines` igual grava igual (upsert) e sobe `rowVersion`; `commit` de job `COMMITTED` devolve o job |
| Concorrência | `rowVersion` na mesma transação da escrita (critério 16); `slot` único (critério 17). Vence quem grava primeiro; não sobra resto de execução, porque cada comando é uma transação |
| Uso errado | Critério 18. Erro de negócio com sessão válida é 400 ou 409, nunca 401 |
| Quem pode | Escrever, aprovar, revisar, arquivar e importar: `canManageBudget`. Ler e exportar: `canReadBudget`. Funcionário: não alcança |
| Contagem | Linhas do orçamento, contadas depois da gravação e dentro da transação. Não recomeça |
| Limite que recusa × impresso | Os três tetos da escolha 20 recusam. Nenhum é só aviso |
| Efeito ao lado | Só a trilha de auditoria e, na importação, o job e o arquivo guardado. **Nada escreve no razão** |
| Formato gravado | `valueKey`: id do valor ou `-`. `yearMonth`: `AAAA-MM`. `amountCents`: BigInt com sinal. Quem lê: `BudgetVarianceService`, a exportação e, depois, o alerta (chave `orc:<accountId>:<valueKey>:<AAAA-MM>`, compatível com o `orc:<linha>:<período>` de `PRE-ADR-ENTREGA.md:467`) |
| Multiunidade | Orçamento por unidade. Consolidado fica fora (`L-20261222-162326-d81c`) |

## Contratos (esboço)

```ts
// dtos/BudgetDto.ts (OR-1)
const YearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const ValueKey = z.union([z.literal('-'), z.string().cuid()]);
const Cents = z.number().int().min(-1e13).max(1e13);

export const CreateBudgetSchema = z.object({ unitId: z.string().min(1), fiscalYear: z.number().int().min(2000).max(2100),
  name: z.string().trim().min(1).max(80), definitionId: z.string().cuid().nullable() }).strict();
export const RenameBudgetSchema = z.object({ name: z.string().trim().min(1).max(80),
  expectedVersion: z.number().int().min(0) }).strict();
export const PutBudgetLinesSchema = z.object({ expectedVersion: z.number().int().min(0),
  lines: z.array(z.object({ accountId: z.string().cuid(), valueKey: ValueKey, yearMonth: YearMonth,
    amountCents: Cents.nullable() }).strict()).max(1200).default([]),
  annual: z.array(z.object({ accountId: z.string().cuid(), valueKey: ValueKey,
    annualCents: Cents }).strict()).max(100).default([]) }).strict()
  .refine((v) => v.lines.length + v.annual.length > 0);
export const BudgetCommandSchema = z.object({ expectedVersion: z.number().int().min(0) }).strict(); // approve, archive
export const BudgetVarianceQuerySchema = z.object({ unitId: z.string().min(1),
  fiscalYear: z.coerce.number().int().min(2000).max(2100), budgetId: z.string().cuid().optional(),
  fromMonth: z.coerce.number().int().min(1).max(12).optional(),
  toMonth: z.coerce.number().int().min(1).max(12).optional() }).strict();   // fromMonth > toMonth → 400
```

```ts
// respostas
type BudgetResponse = { id: string; unitId: string; fiscalYear: number; version: number; name: string;
  definitionId: string | null; status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED'; revisionOfId: string | null;
  rowVersion: number; approvedById: string | null; approvedAt: string | null; lineCount: number; totalCents: number };
type VarianceCell = { yearMonth: string; budgetCents: number | null; actualCents: number;
  diffCents: number | null; diffBp: number | null };
type VarianceRow = { key: string /* accountId:valueKey */; accountId: string; accountCode: string; accountName: string;
  accountDeleted: boolean; nature: 'Revenue' | 'Expense'; valueKey: string; valueCode: string | null;
  valueName: string | null; unbudgeted: boolean; includesBudgetedChildren: boolean; favorable: boolean | null;
  months: VarianceCell[]; total: Omit<VarianceCell, 'yearMonth'> };
type VarianceResponse = { budget: BudgetResponse | null; fiscalYear: number; fromMonth: number; toMonth: number;
  rows: VarianceRow[]; totals: { budgetRevenueCents: number; budgetExpenseCents: number; actualRevenueCents: number;
    actualExpenseCents: number; resultCents: number } };

// repositories/IPostingRepository.ts (OR-18)
sumByAccountValueMonth(scope: AccountingScope, statuses: string[], options: { definitionId: string | null;
  from: Date; to: Date; natures?: string[]; excludeSourceTypes?: string[] }):
  Promise<Array<{ accountId: string; valueId: string | null; yearMonth: string; debitCents: number; creditCents: number }>>;
```

| Rota (`/api/accounting`) | O quê | Erros próprios |
|---|---|---|
| `GET /budgets?unitId&fiscalYear` | versões do ano, sem linhas | — |
| `POST /budgets` | cria `DRAFT` | 409 `budget_draft_exists`; 400 `budget_use_revise`; 404 eixo |
| `GET /budgets/variance` | orçado × realizado | 400 `variance_too_large`; 404 orçamento |
| `GET /budgets/:id` | cabeçalho e linhas | 404 |
| `PATCH /budgets/:id` | nome | 400 `budget_not_draft`; 409 `budget_version_conflict` |
| `PUT /budgets/:id/lines` | grava, apaga e distribui | 400 `budget_account_not_allowed`, `budget_value_not_allowed`, `budget_month_out_of_year`, `budget_too_large`, `budget_not_draft`; 409 `budget_version_conflict` |
| `POST /budgets/:id/approve` | `DRAFT` → `ACTIVE` | 400 `budget_empty`, `budget_lines_invalid`; 409 `budget_version_conflict` |
| `POST /budgets/:id/revise` | copia o `ACTIVE` | 400 `budget_not_active`; 409 `budget_draft_exists` |
| `POST /budgets/:id/archive` | → `ARCHIVED` | 409 `budget_version_conflict` |
| `POST /data-exchange/imports` (`kind: IMPORT_BUDGET`, `fiscalYear`) | envia e valida | 400 `budget_draft_not_found` |
| `POST /data-exchange/jobs/:jobId/commit` | confirma, atômico | job `FAILED` com erro por linha |

## Testes-guarda que falhariam hoje

1. Critério 8: o total realizado do ano é igual ao resultado da DRE (não há serviço; e com a lista do PRE-ADR daria diferença).
2. Critério 7: estorno dá zero no mês.
3. OR-19: a consulta do banco é igual à soma em memória, mês a mês, nas viradas de mês.
4. Critérios 16 e 17: concorrência de aprovação, edição e criação.
5. Critério 27: falha no meio da confirmação não deixa meia planilha.

## Fases

Nenhuma peça quebra a `main` sozinha: tudo é aditivo. **Não precisa de `integration/*`.**

| PR | Itens | O que se testa junto | Revisão | Onde a sessão fecha |
|---|---|---|---|---|
| OR-PR-0 | OR-1 a 4 | contrato e contas puras | obrigatória | handoff após os testes de unidade |
| OR-PR-1 | OR-5 a 11 | rascunho do modelo ao serviço | obrigatória | handoff após os critérios 1, 2, 12, 21 |
| OR-PR-2 | OR-12 a 16 | ciclo de vida pela rota | obrigatória | handoff após os critérios 3 a 5, 15 a 20, 22, 23 |
| OR-PR-3 | OR-17 a 23 | consulta, comparação, DRE, p95 | obrigatória | handoff após os critérios 6 a 8, 13, 14 e a medição |
| OR-PR-4 | OR-24 a 29 | tela do orçamento contra a API | verde | handoff após o critério 29 (painel 1) |
| OR-PR-5 | OR-30 a 32 | tela da comparação contra a API | verde | handoff após o critério 29 (painel 2) |
| OR-PR-6 | OR-33 a 38 | planilha, do envio à tela | obrigatória | handoff após os critérios 10, 24 a 28 |
| OR-PR-7 | OR-39 a 41 | arquivo = tela | verde, salvo `classe-risco` dizer outro | fecha o nó, critério 11 |

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes |
|---|---|---|---|
| 0 | soma das 12 parcelas = anual; sinal por natureza; total não soma linhas | `cd server && npx jest src/features/accounting/domain/budget src/features/accounting/dtos/__tests__/BudgetDto.test.ts --selectProjects unit` | nenhum `float × 100`; todo esquema `.strict()` |
| 1 | linha só em conta folha de resultado; teto contado na transação | `npx jest src/features/accounting/services/__tests__/BudgetService --selectProjects unit` e a integração com `--runInBand` | toda consulta filtra `userId` e `unitId`; `DynamicTableService` e `postEntry` intocados |
| 2 | um `ACTIVE` e um `DRAFT` por unidade e ano, também em paralelo | integração `BudgetLifecycle` com `--runInBand`; `npx jest src/__tests__/openapi-paths.test.ts --selectProjects unit` | checagem de estado e escrita na mesma transação; `tenantMemberGate.ts` sem diff |
| 3 | banco = memória; total = DRE; estorno = 0 | integração `PostingRepository.sumByAccountValueMonth` e `BudgetVariance` com `--runInBand`; `npx ts-node src/jobs/measureBudgetVarianceCli.ts` | `LEDGER_STATUSES` importada, não copiada; SQL só com parâmetro; `groupByAccountAndDimension` sem diff |
| 4, 5 | estados da tela, 375 px, teclado, pt/en | `cd my-app && npx vitest run features/accounting/components/budget` e build de produção | nenhuma conta de dinheiro em `number` com vírgula; paridade de chaves i18n |
| 6 | confirmação atômica; parâmetro recusado nos outros tipos | integração `DataExchangeImportService.budget` com `--runInBand` | os três tipos antigos sem mudança de comportamento (os testes de hoje passam sem edição) |
| 7 | arquivo = resposta da rota | os testes de `DataExchangeExportService` do `EXPORT-RELATORIOS` | `DELIVERABLE_EXPORT_KINDS` sem diff |

### Fichas prontas (uma por PR)

Comum a todas: **Destino** `main` · **Se der errado** `git revert` do squash (nada no razão depende do orçamento).

| PR | Branch | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto |
|---|---|---|---|---|---|---|
| OR-PR-0 | `dev/orcamento-pr0-contrato` | nenhuma | PRE-ADR-GERENCIAL na `main` | 11 arquivos, ~500 linhas | revisor | nada muda para quem usa |
| OR-PR-1 | `dev/orcamento-pr1-rascunho` | `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `AccountingPolicy.ts` (confira os PRs abertos no dia) | espera OR-PR-0 | 13 arquivos, ~780 linhas | revisor | nada muda; rodar a migration antes do código |
| OR-PR-2 | `dev/orcamento-pr2-ciclo` | `routes/accounting.ts`, `openapi.json`, `auditCanonical.ts` | espera OR-PR-1 | 9 arquivos, ~750 linhas | revisor | API de orçamento no ar, sem tela |
| OR-PR-3 | `dev/orcamento-pr3-realizado` | `PostingRepository.ts`, `IPostingRepository.ts` (IC-PR-1 lê, não edita), `routes/accounting.ts`, `openapi.json`, `factory.ts` | espera OR-PR-2 | 13 arquivos, ~800 linhas | revisor | rota da comparação no ar; anotar o p95 medido no PR |
| OR-PR-4 | `dev/orcamento-pr4-tela` | `AccountingView.tsx` (PR-8 do `EXPORT-RELATORIOS`), `accounting.json` pt e en | espera OR-PR-2 | 11 arquivos, ~800 linhas | verde | aba "Orçamento" aparece para o dono |
| OR-PR-5 | `dev/orcamento-pr5-tela-comparacao` | `accounting.json` pt e en | espera OR-PR-3 e OR-PR-4 | 7 arquivos, ~550 linhas | verde | orçado × realizado na tela |
| OR-PR-6 | `dev/orcamento-pr6-planilha` | `DataExchange*.ts` (PR-1 e PR-4 de outros BRIEFs), `ImportExportPanel.tsx` | espera OR-PR-4 e o PR-1 do `IMPORTACAO-PLANILHA` | 14 arquivos, ~800 linhas | revisor | botão "Importar planilha" no rascunho |
| OR-PR-7 | `dev/orcamento-pr7-exportar` | `DataExchange*.ts`, `reportPdfHtml/**` | espera OR-PR-5 e os PR-4, PR-5 e PR-8 do `EXPORT-RELATORIOS` | 9 arquivos, ~500 linhas | o que `classe-risco` disser | botão "Exportar" na comparação |

Reverter com migration (OR-PR-1): a migration é aditiva; o revert do código basta e as duas tabelas ficam órfãs. No
OR-PR-6, o revert não apaga jobs `IMPORT_BUDGET` já gravados: eles ficam na lista com o tipo sem rótulo.

## Forks

### Decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim")

| # | Pergunta | Opções e custo | Recomendada | Pesquisa |
|---|---|---|---|---|
| **F-OR-1 → (a)** (produto) | Numa revisão feita no meio do ano, os meses que já passaram podem mudar? | **(a)** Sim, tudo edita. A versão anterior fica consultável, com quem aprovou e quando; a tela lista os meses passados alterados antes de aprovar e o evento guarda a lista. Custo: dá para "consertar" o orçado de um mês já estourado; quem quiser ver precisa abrir a versão anterior. **(b)** Não: meses anteriores ao mês corrente vêm copiados e travados; só o futuro edita. Custo: erro de digitação num mês passado nunca se corrige (só arquivando tudo e criando outro orçamento, o que perde a ligação de revisão); precisa da regra "o que é mês passado" por fuso da unidade. **(c)** Trava só os meses de período contábil já fechado. Custo: liga o orçamento ao fechamento, que hoje não se falam; unidade que não fecha período fica igual a (a) | **(a)** | ERPNext: revisar copia tudo e nenhum código olha o mês (consulta acima; não é regra). Odoo Community não tem orçamento. Reconferido em 22/12 (`budget.py:951`, `budget.js:81-92`, 5 arquivos do módulo varridos): cancela o antigo, cria rascunho com cópia, sem olhar mês. O orçamento não bloqueia nada (R-GE-7), então mudar o passado não libera gasto. Código nosso: não há trava parecida para reaproveitar |

O critério 9 e o item OR-13 estão escritos para (a). Com (b): `putLines` recusa mês anterior ao corrente em rascunho
com `revisionOfId` (400 `budget_month_locked`), e o critério 9 vira essa recusa. Com (c): o serviço consulta
`AccountingPeriod` na mesma transação.

### Respondidos antes deste BRIEF

F-GE-1 a 3 (dono, 22/12) e R-GE-5 a 7 (ERPNext), no PRE-ADR §5 e §6. Linha em valor pai inclui os filhos:
`RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext` (consulta acima).

## Destino do dado que já existe e como reverter

Não há dado de orçamento hoje. Nada é migrado. Reverter: `archive` no orçamento (o ano volta a "sem orçamento") ou
`git revert` do PR; as tabelas ficam órfãs e nenhum relatório contábil as lê. O razão não é tocado em nenhum PR.

## Pendente de validação externa

Nenhuma. Orçamento é gerencial: não muda saldo, não sai em ECD nem ECF. **Não pesquisei o acervo de leis**, porque
não identifiquei pergunta legal (mesma posição do PRE-ADR §9).

## Insumos ausentes

- Como o Prisma 6.19 grava `DateTime` no SQLite e como liga `Date` em `$queryRaw`: resolvido pelo teste do OR-17.
- O nome do script que regenera o snapshot de DTO e os `*.gen.ts`: o implementador segue o último PR que tocou
  `my-app/types/contracts/accounting/`.
- Se `resolveError` do `my-app` já traduz os códigos novos: o OR-29 acrescenta as chaves.

## Achados fora de escopo (na caixa)

- `L-20261222-192501-b74f` — fonte de indicador e alerta `BUDGET_OVERRUN` sobre o orçado × realizado não têm BRIEF.
- `L-20261222-192509-0d92` — o PRE-ADR-GERENCIAL §3.2 e o nó dizem "`Posted` e `Reconciled`"; `RATEIO-DIMENSOES` (base do
  mês) e `RB-CONTABIL` (`ledgerPostings`) herdam o texto e errariam o estorno.

## Fora de escopo

- Bloquear ou avisar no lançamento, na compra ou no pagamento (R-GE-7). O alerta de estouro e o indicador de
  orçamento (`L-20261222-192501-b74f`).
- Orçamento consolidado de várias unidades (`L-20261222-162326-d81c`); metas, placar e cenário de caixa
  (`L-20261222-162326-a002`).
- Dois eixos no mesmo orçamento; dois orçamentos vigentes no mesmo ano; orçamento de conta de balanço.
- Abrir a funcionário. Envio agendado do relatório (`PRE-ADR-ENTREGA`).
- Trocar `groupByAccountAndDimension` pela consulta nova (`L-20261222-163536-e8ac`).
- Comparar duas versões lado a lado; previsão (forecast) automática; copiar o orçamento do ano anterior com reajuste.

## Dependências de merge

- `PRE-ADR-GERENCIAL` (`dev/pre-adr-gerencial`) · antes · deste BRIEF e de todo PR: sem ele não há decisão citável.
- OR-PR-0 → 1 → 2 → 3 · nessa ordem · cada um importa o anterior.
- Migration OR-5 · antes · do código do OR-PR-1: o repositório lê as tabelas.
- OR-PR-2 · antes · do OR-PR-4; OR-PR-3 e OR-PR-4 · antes · do OR-PR-5: a tela chama as rotas e usa a aba.
- PR-1 do `BE-INCR-IMPORTACAO-PLANILHA` (IP-1 a IP-4) · antes · do OR-PR-6: o validador lê a célula com tipo; sem ele,
  a célula numérica `1234,56` chega como o texto `"1234.56"`, e a regra brasileira de texto leria o ponto como milhar.
- PR-4, PR-5 e PR-8 do `EXPORT-RELATORIOS` · antes · do OR-PR-7: o tipo novo entra no duto, no PDF e no menu deles.
- OR-PR-3 · antes · do R4 do `RATEIO-DIMENSOES` e do B2 do `RB-CONTABIL`: os dois reusam `sumByAccountValueMonth`.
- IC-PR-1 dos indicadores · sem ordem: lê `groupByAccount`, que este BRIEF não toca.

## O que muda nos vizinhos (esta sessão não editou nenhum)

| Documento | O que muda |
|---|---|
| `PRE-ADR-GERENCIAL` §3.2 e nó `ORCAMENTO` (texto antigo) | "`Posted` e `Reconciled`" → `LEDGER_STATUSES` (escolha 1). O 400 `budget_already_active` sai (escolha 5) |
| `BE-INCR-EXPORT-RELATORIOS` | A lista fechada de 5.4 ("fora dos 8 relatórios, 400") passa a 9 quando o OR-PR-7 entrar; o script 5.6 ganha um cenário. Nenhuma mudança antes disso |
| `BE-INCR-INDICADORES-CUSTOM` | Nada. A frase "a dependência [do O2] caiu" (caso adversarial) continua certa. Uma fonte `budget` futura é a lacuna `L-20261222-192501-b74f` |
| `BE-INCR-IMPORTACAO-PLANILHA` | Nada no texto. O PR-1 dele passa a ter um segundo consumidor (OR-PR-6) |
| `BE-INCR-PROVISOES-AGENDADAS` | Nada. O estado `Discarded` (PA-17) fica fora do realizado por não estar em `LEDGER_STATUSES`; se um dia entrar na constante, o critério 8 acusa |
| BRIEFs futuros `RATEIO-DIMENSOES` e `RB-CONTABIL` | Reusam `sumByAccountValueMonth` (OR-18) e a lista de estados da escolha 1 |
| `BE-INCR-ALERTAS-ASSINATURAS` | Nada. `BUDGET_OVERRUN` segue 400 até o BRIEF próprio; a porta é `IBudgetVarianceReader` |

## Write-set

| PR | Arquivos |
|---|---|
| OR-PR-0 | `server/src/features/accounting/dtos/BudgetDto.ts`, `.../dtos/__tests__/BudgetDto.test.ts`, `.../domain/budget/**`, `.../domain/splitByLargestRemainder.ts` e teste, `.../models/Budget.model.ts`, `my-app/types/contracts/accounting/BudgetDto.gen.ts`, snapshot de DTO |
| OR-PR-1 | `server/prisma/migrations/**`, `.../repositories/BudgetRepository.ts`, `.../repositories/IBudgetRepository.ts`, `.../services/BudgetService.ts`, testes |
| OR-PR-2 | `.../services/BudgetService.ts`, `server/src/controllers/budgetController.ts`, `server/src/routes/docs/accounting.budgets.paths.ts`, testes |
| OR-PR-3 | `.../repositories/PostingRepository.ts`, `.../repositories/IPostingRepository.ts`, `.../services/BudgetVarianceService.ts`, `server/src/controllers/budgetController.ts`, `server/src/jobs/measureBudgetVarianceCli.ts`, testes |
| OR-PR-4 | `my-app/lib/services/budgets.service.ts`, `my-app/features/accounting/components/budget/**`, `my-app/features/accounting/lib/parseCents.ts`, `my-app/features/accounting/AccountingView.tsx`, `my-app/public/locales/{pt,en}/accounting.json` |
| OR-PR-5 | `my-app/features/accounting/components/budget/**`, `my-app/lib/services/budgets.service.ts`, `my-app/public/locales/{pt,en}/accounting.json` |
| OR-PR-6 | `.../models/DataExchange.model.ts`, `.../dtos/DataExchangeDto.ts`, `.../services/budgetImportValidator.ts`, `.../services/DataExchangeImportService.ts`, `.../services/DataExchangeExportService.ts`, `.../services/BudgetService.ts`, `my-app/features/accounting/components/budget/**`, `my-app/features/accounting/components/ImportExportPanel.tsx`, locales |
| OR-PR-7 | `.../models/DataExchange.model.ts`, `.../dtos/DataExchangeDto.ts`, `.../services/DataExchangeExportService.ts`, `server/src/lib/reportPdfHtml/**`, `server/src/jobs/measurePdfReportsCli.ts`, `my-app/features/accounting/components/budget/BudgetVariancePanel.tsx` |

**Registros (choke points):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`,
`server/src/routes/accounting.ts`, `server/src/routes/docs/**`, `server/public/openapi.json`,
`server/src/features/accounting/policies/AccountingPolicy.ts`,
`server/src/features/accounting/domain/audit/auditCanonical.ts`. **Não entram:** `tenantMemberGate.ts`,
`DynamicTableService.ts`, `PostingService.ts`.

## Caso adversarial e checagem (OPS-001)

- **Objetivo sob a letra:** o dono quer saber se gastou mais do que planejou. O risco de ler a letra é entregar um
  cadastro de orçamento cujo "realizado" não bate com a DRE que ele já olha. Por isso o critério 8 é o primeiro
  teste-guarda.
- **Caso adversarial tentado:** "pai e filho com linha dobram o realizado no total". Dobram **nas linhas** (regra do
  ERPNext, adotada) e não no total, que sai do próprio (escolha 11); a linha do pai avisa.
- **Checagem que teria falhado:** seguir o PRE-ADR ao pé da letra ("`Posted` e `Reconciled`"). Abri
  `models/ledgerStatus.ts` e a simulação do estorno deu −300,00 (escolha 1).
- **Segunda checagem:** "um vigente conferido dentro da transação" (PRE-ADR) depende do isolamento entre
  transações, que não medi; uma chave única não depende. Procurei índice parcial na `main` (0) e usei `slot` nulo
  (escolha 4).
- **Não verificado:** o formato de data no SQLite (OR-17 resolve); qual campo de `incomeStatement` o critério 8
  compara (há `netResult` no tipo, `AccountingReportService.ts:159`; não li o cálculo até o fim); a contagem de
  arquivos e linhas por PR (estimativa); `AccountingScopeSettingsService.ts:78-90` (E21, do roteiro); se alguma rota
  de `/api/accounting` devolve 409 geral com contador ativo (critério 22 prova); `accounts_settings` e `hooks.py` do
  ERPNext; os números da gravação de 1 200 linhas.

## Frase de `executa`

> executa o BRIEF `BE-INCR-ORCAMENTO`: OR-PR-0, 1, 2 e 3 em sequência; OR-PR-4 depois do 2 e OR-PR-5 depois do 3 e
> do 4; OR-PR-6 depois do PR-1 do `IMPORTACAO-PLANILHA` na `main`; OR-PR-7 depois dos PR-4, PR-5 e PR-8 do
> `EXPORT-RELATORIOS` na `main`; revisão independente nos PRs 0, 1, 2, 3 e 6. F-OR-1 em (a).
