# BRIEF — relatório contábil montado pelo usuário e demonstrativo gerencial (RB-CONTABIL)

> **Verdade:** o dono monta relatórios sobre o razão, os títulos e o estoque, e um demonstrativo gerencial por linhas. O
> servidor soma no banco, sobre um catálogo fechado de fontes. **Nenhuma tabela nem coluna nova**: tudo cabe no cadastro
> neutro que o `INDICADORES-CUSTOM` entrega (IC-PR-2). 12 PRs, 50 critérios, sem fork aberto (F-RBC-1 → a).
> **Risco:** este BRIEF depende de três vizinhos fora da `main` (IC-PR-0 a 2, OR-PR-3 e a exportação). O total tem de
> bater com o balancete e com a DRE na mesma data: há critério para cada um (3, 4 e 16). A tela **não** reusa o editor do
> CRM, só o gráfico e a tabela (E4).

Nó: [`RB-CONTABIL`](../plano/nos/RB-CONTABIL.md) · desenho: [`PRE-ADR-GERENCIAL`](../adr/PRE-ADR-GERENCIAL.md) §3.3,
§3.4, §5 a §10 · base lida: `10e7b26cf` (`origin/dev/brief-rateio`). Só documento; sem código.

## Contexto

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó `RB-CONTABIL`, incrementos B2 a B6 do PRE-ADR §10. O B1 sai pelo `INDICADORES-CUSTOM`.
- **Autorização:** dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na
  régua inteira"; F-GE-3 (a) no 10º questionário, item 7: "Relatórios do CRM e da contabilidade usam o mesmo cadastro,
  com permissão separada". Campo `autorizacao` do nó: "Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código". Cobre
  exatamente este documento. **Não há `executa`.**
- **Insumos:** PRE-ADR-GERENCIAL; `BE-INCR-ORCAMENTO-brief.md` (OR-17 a OR-23); nos vizinhos, lidos por `git show`:
  `BE-INCR-INDICADORES-CUSTOM-brief.md`, `BE-INCR-EXPORT-RELATORIOS-brief.md`, `BE-INCR-ALERTAS-ASSINATURAS-brief.md`.
- **Nós vizinhos:** consome `INDICADORES-CUSTOM` (cadastro, registro de fontes, regras de período), `ORCAMENTO` (OR-18)
  e `EXPORT-RELATORIOS` (duto). É consumido por `ALERTAS-ASSINATURAS` (agendar o arquivo).

### O que existe hoje (lido nesta sessão)

Graus: **V** li o arquivo · **I** li parte do caminho · **A** assumido. Caminhos a partir de `server/src/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| E1 | O `spec` do CRM tem fonte em lista fechada de 6, 2 junções, 10 filtros, 2 dimensões, 4 medidas e limite de 500 | `features/crm/dtos/CrmReportDto.ts:13,27,92-99` | V |
| E2 | A saída do CRM leva `value: z.number()`. Não serve para centavos exatos | `CrmReportDto.ts:160-170` | V |
| E3 | O executor do CRM carrega as linhas e para em 20 000 | `features/crm/services/CrmReportService.ts:37` | V |
| E4 | O editor do CRM é preso a campo de tabela dinâmica, junção e moeda. O resultado usa `ChartRenderer`, `DashboardKpiCard` e `GenericTable`, que não dependem do CRM | `my-app/features/crm/components/reports/CrmReportEditor.tsx:54-74,721`; `CrmReportResult.tsx:4-7` | V |
| E5 | `crm_report_definitions` hoje: `userId`, sem unidade, sem `domain`, com `deletedAt` | `server/prisma/schema.prisma:143-159` | V |
| E6 | Funcionário só passa em família `aberta`. `accounting` e `crm` são "só dono": 403 `MEMBER_ROUTE_NOT_ENABLED`. Família nova fora da tabela reprova o teste de inventário | `middleware/tenantMemberGate.ts:9-12,62-99,110-119`; `middleware/__tests__/tenantMemberGate.inventory.test.ts:27-29` | V |
| E7 | Sem token: 401. Só `GET` e `DELETE /api/users` exigem `ADMIN`. O acesso do funcionário é posto pelo `auth.ts` | `middleware/auth.ts:67-70,112,151` | V |
| E8 | `resolve` monta o escopo do próprio usuário e confere a unidade contra ele. O contador só alcança a unidade do cliente por `resolveGovernance`, usado na revisão, na versão de política e em um ponto do `dataExchangeController` | `features/accounting/services/AccountingScopeResolver.ts:39-63`; `controllers/accountingReviewController.ts:46`; `controllers/dataExchangeController.ts:113` | V |
| E9 | `canRead` e `canReadInventory` devolvem `!!scope.actorUserId`. `canReadPayable` e `canReadReceivable` devolvem o mesmo | `features/accounting/policies/AccountingPolicy.ts:22-24,47-49,64-66,113-115` | V |
| E10 | `groupByAccount` soma no banco por conta, com estado, janela e exclusão de origem | `features/accounting/repositories/PostingRepository.ts:59-91` | V |
| E11 | Os relatórios fixos usam `LEDGER_STATUSES` e saldo = débito − crédito; o balancete soma o que `getAccountBalances` devolve | `features/accounting/services/AccountingReportService.ts:255,270,445-479`; `models/ledgerStatus.ts:18` | V |
| E12 | O encerramento tem origem `closing` | `features/accounting/models/closing.ts:9` | V |
| E13 | A perna guarda conta, débito e crédito (`BigInt`). Data, estado e origem ficam no lançamento | `schema.prisma:837-880,1022-1042` | V |
| E14 | Título a pagar e a receber: uma linha por título, com `issueDate`, `dueDate`, `amountCents`, `paidCents`/`receivedCents`, `status`, `counterpartyId`, `deletedAt`. "Em aberto" já tem constante | `schema.prisma:1271-1310,1370-1397`; `models/Payable.model.ts:23`; `models/Receivable.model.ts:17`; `repositories/PayableRepository.ts:111`; `repositories/ReceivableRepository.ts:115` | V |
| E15 | `StockMovement` não tem `userId` nem `unitId`: o escopo vem do `InventoryItem`. Quantidade é inteira; custo é `BigInt`; 4 tipos | `schema.prisma:1576-1620`; `models/Inventory.model.ts:16` | V |
| E16 | Definição apagada some 90 dias depois. O reset do sistema apaga todas as definições do usuário, e só roda se a contabilidade não tiver movimento | `jobs/PurgeDeletedRecords.ts:33,152-154`; `features/onboarding/services/SystemProvisioningService.ts:158-163`; `features/accounting/services/AccountingScopeResetService.ts:45-50` | V |
| E17 | O piso de rotas do OpenAPI está congelado: ninguém sobe o número | `__tests__/openapi-paths.test.ts:9-15` | V |
| E18 | O snapshot de DTO lê `features/<domínio>/dtos/` e gera `__dto-shapes__.json` e os `.gen.ts` da tela | `features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts:10-17,62` | V |
| E19 | Exportação: lista `IMPLEMENTED_EXPORT_KINDS`, um `case` por tipo em `buildTable`, porta `IReportReader`, trilha `data_exchange.export_generated` | `features/accounting/dtos/DataExchangeDto.ts:15`; `services/DataExchangeExportService.ts:47,210-473,584`; `domain/audit/auditCanonical.ts:53` | V |
| E20 | A tela contábil tem abas por `Tab` e `?tab=`; a página usa `withAuth` | `my-app/features/accounting/AccountingView.tsx:58,191-200`; `my-app/pages/accounting/index.tsx:29` | V |
| E21 | `AccountingScopeSettings` é governado pelo contador (409 com contador ativo). **Nada deste BRIEF grava ali** | `features/accounting/services/AccountingScopeSettingsService.ts:78-90` | V |
| E22 | `/api/accounting/reports/*` já é dos relatórios fixos | `routes/accounting.ts:268-273` | V |

### O que este BRIEF herda dos vizinhos (contrato lido no documento; nenhum está na `main`)

| De | O quê | Uso aqui |
|---|---|---|
| IC-13 | Colunas `domain`, `unitId`, `key`, `state`, `version`, `visibility` em `crm_report_definitions`; índice `(userId, domain)` | definição contábil = `domain 'accounting'`, `unitId` obrigatório, `version` para editar |
| IC-14 | `features/reports` com model, `ReportDefinitionRepository` e policy; o CRM filtra `domain = 'crm'` | o serviço daqui usa o mesmo repositório |
| IC-6 | Registro de fontes em código (`IndicatorSourceRegistry`): medidas, filtros, permissão, `unitScoped` | cada fonte ganha a faceta `report`; **não nasce segundo catálogo** |
| IC-1, IC-2 | `PERIOD_RULES`, `COMPARE_MODES`, unidades e `resolveIndicatorPeriod(regra, dia)` | período salvo e comparação do demonstrativo |
| IC-PR-1 | `features/accounting/public/**` reexporta os leitores contábeis | as fontes leem a contabilidade só por ali |
| OR-18 | `sumByAccountValueMonth(scope, statuses, { definitionId, from, to, natures?, excludeSourceTypes? })` | consulta única da fonte do razão e do demonstrativo |
| OR-23 | Semeador de 50 mil lançamentos em `measureBudgetVarianceCli.ts` | medição do p95 |
| X-PR-2 a 4 | Job `PROCESSING` → `EXPORTED`/`FAILED`, `failureCode`, filas, `precheck`, tetos | B6 acrescenta **um tipo** |

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão, sem subagente)

**Dúvida:** no demonstrativo por linhas, (1) a mesma conta pode entrar em duas linhas? (2) o que acontece com conta de
resultado que não está em nenhuma linha?
**Fonte:** (1) nenhum dos dois · (2) ERPNext, porque o Odoo Community não tem demonstrativo configurável (PRE-ADR §4).
**Regra adotada (D-2026-12-03-ODOO, fonte ERPNext):** (2) o relatório não cria linha sozinho; a tela de edição do modelo
mostra, a pedido, as contas que ficaram fora. Validações do modelo: código de referência único, campos obrigatórios,
fórmula que só cita referência existente, sem ciclo.
**Sem resposta:** (1). Nada confere conta repetida entre linhas; "o ERP deixa" não é regra. Virou o **F-RBC-1**, decidido em (a).
**Contexto (não é regra):** o ERPNext aceita fórmula livre e "Custom API" por linha; aqui o cálculo é só `+`, `−`, `÷`.
**Opções configuráveis:** nenhuma encontrada para os dois pontos.
**Onde vi:** `frappe/erpnext@d227589` (`version-16`) — `accounts/doctype/financial_report_template/financial_report_template.js:150-240`
("Accounts Missing from Report"); `financial_report_validation.py:176-227,257-331`. Odoo: PRE-ADR §4 (`account_reports` fora da árvore).
**Busca negativa:** 11 arquivos de `financial_report_(template|row)`, termos `same account|twice|multiple rows|double count|exclusive|unique`: 3 ocorrências, nenhuma sobre conta repetida.
**Configurações e ligações varridas:** `hooks.py` e `accounts_settings` (7 arquivos, termo `financial report|report template`): 5 ocorrências, só a lista de métodos de "Custom API" e uma opção de fonte do razão.
**Não olhei:** `financial_report_engine.py` linha a linha; os modelos prontos em `accounts/financial_report_template/*.json`.
**No Luminaris:** (2) vira o campo `unassignedAccounts` do resultado e a lista no editor (RB-31, critério 15).

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **Rotas em `/api/accounting/custom-reports`**, dentro da família `accounting`, que já é "só dono" (E6). Não nasce a
   família `reports` que o PRE-ADR §7 previa: `tenantMemberGate.ts` e `routes/index.ts` ficam sem diff. O prefixo
   `/reports` já é dos fixos (E22).
2. **Quem chega:** o **dono** da conta, com o próprio login (`resolve`, E8). **Funcionário:** 403 no gate, em todo método
   (E6). **Contador:** com o login dele, só alcança a própria conta; pedir a unidade do cliente dá 404 `UNIT_NOT_FOUND`
   (E8). Abrir ao contador é lacuna na caixa, não deste BRIEF. `auth.ts`: 401 sem token; nenhuma rota daqui é `ADMIN` (E7).
3. **A tela é nova, em `my-app/features/accounting/components/custom-reports/`.** Reusa `ChartRenderer` e
   `GenericTable` (E4). `CrmReportEditor.tsx` fica sem diff. O PRE-ADR §3.3 dizia "reusa a tela"; a leitura mostrou que
   o editor não se separa do motor de tabelas.
4. **Demonstrativo gerencial é uma linha do mesmo cadastro**, com `kind = 'statement'`. Sem model, sem migration. Logo
   `PurgeDeletedRecords.ts`, a classificação de reset e o `schema.prisma` ficam sem diff (E16); há critério (39).
5. **A definição é da conta e da unidade:** `userId = scope.ownerUserId`, `unitId = scope.unitId`. Não há coluna de
   autor; ninguém "leva" um relatório ao sair.
6. **`visibility` não entra no DTO.** Hoje `PRIVATE` e `SCOPE` dariam o mesmo resultado (PRE-ADR G9); campo aceito e
   sem efeito é defeito. A coluna do IC-13 fica no padrão. O campo entra junto com o acesso delegado.
7. **Encerramento é declarado, não adivinhado:** `closingEntries` é obrigatório. A tela preenche `INCLUDE` para saldo
   (`BALANCE`, bate com o balancete) e `EXCLUDE` para movimento (bate com a DRE, como o OR-20). Sem `.default()` no Zod.
8. **Período salvo é regra** (`MONTH_TO_DATE`, `PREVIOUS_MONTH`, `YEAR_TO_DATE`, `LAST_N_DAYS`), resolvida por
   `resolveIndicatorPeriod` no dia do escopo (`scopeToday`). A chamada pode mandar datas fixas por cima. Janela máxima:
   1 100 dias.
9. **Valor sai como inteiro em texto** (centavos, unidades, quantidade), nunca `number` (E2). A soma no serviço é em `BigInt`.
10. **Dimensão "origem"** pede a opção `groupBySourceType` na consulta OR-18. É aditiva e entra no RB-PR-2.
11. **Limite da resposta: 500 linhas.** `totals` soma **todos** os grupos, não só os 500. Passou de 50 000 grupos vindos
    do banco: 422 `REPORT_TOO_LARGE`, nunca resultado parcial.
12. **Fonte ainda não registrada responde 400** `REPORT_SOURCE_NOT_AVAILABLE`. O DTO do RB-PR-0 já nomeia as 4 fontes;
    títulos e estoque só passam a rodar no RB-PR-5.
13. **Limite de 200 definições vivas por unidade**, contado na mesma instrução do `INSERT` (molde IC-15).
14. **Trilha:** 3 eventos, `custom_report.created`, `custom_report.updated`, `custom_report.deleted`, com
    `definitionId`, `kind`, `source`, `version`. Sem nome e sem `spec`. Rodar relatório não é auditado (como os fixos).
15. **Repetição ao criar:** dois `POST` iguais criam duas definições (como no CRM). A tela trava o botão no envio.
16. **Arquivo só em CSV e planilha.** `format: 'pdf'` responde 400 (escolha 10 do `EXPORT-RELATORIOS`). PDF vai à caixa.
17. **Cálculo de linha cita só linha de cima.** Ciclo fica impossível por construção. `÷` devolve percentual em
    centésimos de ponto (escala do IC-1); divisor zero devolve `null`, nunca erro.
18. **Sem cartão no painel.** O número no painel é do `INDICADORES-CUSTOM` (IC-PR-7).
19. **Nada a retomar depois de queda:** nenhum passo lança no razão nem tem dois efeitos. Gravar é uma transação (linha +
    trilha). A regra de retomada da leva não se aplica; o critério 42 prova a transação.

## Checklist numerado (um commit por item, id no título)

### RB-PR-0 — contrato (só DTO e funções puras)

- **RB-1. `CustomReportDto.ts`** em `features/reports/dtos/`: `spec` por fonte, período, criar, editar (com `version`),
  rodar, saída. `.strict()` em tudo; sem `.default()`. Snapshot de shape e `.gen.ts`.
- **RB-2. `StatementDto.ts`:** linhas (`accounts`, `calc`, `separator`), colunas, comparação, saída.
- **RB-3. `customReportPlan.ts`** (puro): valida dimensões e medidas contra a declaração da fonte, agrupa por prefixo de
  conta, ordena, corta em 500 e soma `totals` em `BigInt`.
- **RB-4. `statementCalc.ts`** (puro): resolve as linhas em ordem, `+`, `−`, `÷`, e lista conta repetida entre linhas.

### RB-PR-1 — cadastro contábil (serviço, sem rota)

- **RB-5. Repositório neutro:** `createScoped`, `findScoped(userId, unitId, domain, id)`, `listScoped`,
  `updateWithVersion` (`updateMany` com `version` no `where`) e `softDeleteScoped`, todos com `tx`.
- **RB-6. `CustomReportService`:** criar, ler, listar, editar, apagar. Confere a permissão da fonte (RB-10), valida o
  `spec` contra a unidade (conta e eixo existem), aplica o limite de 200 na instrução do `INSERT`.
- **RB-7. Trilha:** os 3 eventos na allowlist do `auditCanonical.ts`, gravados na mesma transação da escrita.
- **RB-8. Fábrica:** `getCustomReportService()` na `factory.ts`.

### RB-PR-2 — fonte do razão e executor

- **RB-9. `sumByAccountValueMonth` ganha `groupBySourceType?: boolean`** (e `sourceType` na linha devolvida). Sem a
  opção, o resultado é idêntico ao de hoje; o teste do OR-19 passa sem edição.
- **RB-10. Faceta `report` no registro de fontes:** cada fonte declara dimensões, medidas, filtros, a checagem de
  permissão e as funções `aggregate` e `page`. O registro é o do IC-6.
- **RB-11. Fonte `ledgerPostings`:** chama OR-18 com `LEDGER_STATUSES` (importada), janela e, se `EXCLUDE`,
  `[CLOSING_SOURCE_TYPE]`. `BALANCE` usa `from = 1900-01-01`. Filtro de conta e de natureza é aplicado sobre o resultado
  já agrupado. Permissão `canRead`.
- **RB-12. `CustomReportRunner`:** resolve o período, confere a permissão **antes** de ler, chama `aggregate`, monta
  com RB-3. No máximo 4 consultas por execução.
- **RB-13. Prova de amarração** (integração): critérios 3 e 4, no dado do OR-17 mais um rascunho e um pendente.

### RB-PR-3 — rotas e medição

- **RB-14. 8 rotas** em `routes/accounting.ts` e `customReportsController.ts`: catálogo, lista, criar, ler, editar,
  apagar, prévia e rodar salvo. Leitura resolve o escopo com `access: 'read'`; escrita, com `'write'`.
- **RB-15. Documentação:** `routes/docs/accounting.custom-reports.paths.ts` e `openapi.json` regenerado. **Não** edite
  `openapi-paths.test.ts` (E17); quem cobre é o `route-spec-wiring.test.ts`.
- **RB-16. Gate:** teste com token de funcionário em cada rota (403) e sem token (401). `tenantMemberGate.ts` sem diff.
- **RB-17. `jobs/measureCustomReportCli.ts`:** reusa o semeador do OR-23, roda cada cenário 20 vezes e imprime JSON
  curto com o p95 (19º valor). Sai com 1 acima do alvo. Acima do alvo: proponha índice no PR e não mergeie sem ele.

### RB-PR-4 — tela do relatório sobre o razão

- **RB-18. `customReports.service.ts`** e hook `useCustomReports`.
- **RB-19. Aba "Relatórios sob medida"** em `AccountingView.tsx` (`?tab=relatorios-sob-medida`), com a lista.
- **RB-20. Editor** guiado pelo catálogo (`GET /sources`): fonte, período, dimensões, medidas, filtros, ordem.
- **RB-21. Resultado:** tabela e gráfico, selo "Relatório gerencial", aviso de corte em 500, total. O `ChartRenderer` conta
  valor em texto como zero e mostra "sem dados" quando a soma dá zero (`ChartRenderer.tsx:105-118`): a tela converte para
  `number` só para desenhar e passa `analysisKind: 'comparison'`, para +100 e −100 aparecerem. A tabela usa o texto.
- **RB-22. Estados e textos:** vazio, carregando, erro com "Tentar de novo", sem permissão; pt e en em `accounting.json`.

### RB-PR-5 — fontes de títulos e de estoque

- **RB-23. `TitleReportSourceRepository`:** soma no banco títulos a pagar e a receber por contraparte, estado e mês
  (emissão ou vencimento). "Em aberto" usa as constantes do E14, importadas. Sempre `deletedAt: null`.
- **RB-24. `StockReportSourceRepository`:** soma movimentos por produto, tipo e mês, com o escopo pelo item (E15).
- **RB-25. Fontes `payables`, `receivables`, `stockMovements`** no registro, com `canReadPayable`,
  `canReadReceivable` e `canReadInventory`.
- **RB-26. Amarração:** critérios 10 e 12. Cenários de títulos e de estoque no `measureCustomReportCli`.

### RB-PR-6 — demonstrativo gerencial (servidor)

- **RB-27. `StatementRunner`:** uma chamada a OR-18 por tipo de saldo e por período comparado (no máximo 6), depois
  `statementCalc`. Colunas: período único, meses (até 12) ou valores de um eixo (até 20).
- **RB-28. `CustomReportService` aceita `kind: 'statement'`** e valida o modelo ao salvar.
- **RB-29. Rodar** pelo mesmo par de rotas (`/run` e `/:id/run`), que escolhe o executor pelo `kind`. Documentação.
- **RB-30. Amarração com a DRE:** critério 16. Cenário de 12 meses e 30 linhas no `measureCustomReportCli`.
- **RB-31. `unassignedAccounts` e `duplicatedAccounts`** no resultado (o segundo pelo F-RBC-1 a).

### RB-PR-7 — demonstrativo gerencial (tela)

- **RB-32. Editor de modelo:** incluir, ordenar e remover linha; escolher contas por código ou prefixo; cálculo.
- **RB-33. Resultado:** tabela por coluna, total, selo, lista de contas fora do modelo e de contas repetidas.
- **RB-34. Estados, textos pt e en, 375 px e teclado.**

### RB-PR-8 — detalhe do razão (servidor)

- **RB-35. `PostingRepository.findPageForReportCell`:** pernas do recorte, 50 por página, ordem `(data, id)`, cursor
  opaco. Mesmo filtro de estado e de encerramento da soma.
- **RB-36. `CustomReportDrill` e rota `POST /custom-reports/drill`.** Recebe o `spec` e a célula; confere a permissão
  da fonte; devolve itens e `nextCursor`. Linha `calc` e `separator`: 400.
- **RB-37. Medição** da página no `measureCustomReportCli`.

### RB-PR-9 — detalhe de títulos e de estoque (servidor)

- **RB-38. Página de títulos** (`TitleReportSourceRepository.findPage`) e **RB-39. página de movimentos**
  (`StockReportSourceRepository.findPage`), com a mesma forma de cursor.

### RB-PR-10 — detalhe (tela)

- **RB-40. Painel de detalhe** aberto pela célula, com "Carregar mais" e a soma do que já veio.
- **RB-41. Ligação para o lançamento ou o título.** O implementador confere se `AccountingView` abre um lançamento por
  URL. Se não abrir, o painel mostra as pernas que a resposta já traz e a ligação **não** é criada (vai à caixa).

### RB-PR-11 — arquivo (depois de X-PR-4 e X-PR-8 na `main`)

- **RB-42. Tipo `EXPORT_CUSTOM_REPORT`** no duto: parâmetro `reportDefinitionId`; `periodStart` e `periodEnd`
  opcionais. `precheck` dentro do pedido: definição existe nesta unidade, é contábil, e a permissão da fonte passa.
- **RB-43. `buildTable`:** lê a porta `ICustomReportReader` (molde `IReportReader`), com teto de `SHEET_MAX_ROWS` em
  vez de 500. Uma linha por grupo; demonstrativo, uma linha por linha do modelo. Fora de `DELIVERABLE_EXPORT_KINDS`.
- **RB-44. `ReportExportMenu`** no resultado e no demonstrativo.

## Critérios de aceite (DoR)

Dado comum, salvo outro: unidade **A** com plano canônico, três lançamentos em janeiro de 2027. **L1** venda:
D `1.1.1.01` 1.000,00 · C `3.1.01` 1.000,00. **L2** despesa: D `4.1.01` 300,00 · C `1.1.1.01` 300,00. **L3** despesa:
D `4.1.02` 200,00 · C `1.1.1.01` 200,00, com a perna de despesa etiquetada "Loja" no eixo "centro de custo".

**Caminho feliz e regras**

1. **Dado** o dono na unidade A, **quando** cria um relatório do razão, **então** recebe 201 com
   `domain: 'accounting'`, `unitId` de A, `version: 0`, e existe 1 evento `custom_report.created`.
2. **Dado** L1 a L3, **quando** roda movimento de janeiro por conta com `debit`, `credit` e `balance`, **então** vêm 4
   linhas: `1.1.1.01` (100000, 50000, 50000), `3.1.01` (0, 100000, −100000), `4.1.01` (30000, 0, 30000), `4.1.02`
   (20000, 0, 20000); **e quando** L2 é estornado em janeiro, **então** `4.1.01` fica (30000, 30000, 0).
3. **Dado** lançamentos em 31/01 23:59:59.999Z e 01/02 00:00:00.000Z, um estorno, um encerramento, um rascunho e um
   pendente de aprovação, **quando** roda saldo até 31/01 com `INCLUDE` por conta, **então** cada `balance` é igual ao
   `balanceCents` da mesma conta em `trialBalance(31/01)`, e `totals.debit` é igual a `totals.credit`.
4. **Dado** o mesmo dado, **quando** roda movimento do ano com `EXCLUDE` e naturezas receita e despesa, **então**
   receita menos despesa em `naturalBalance` é igual ao resultado líquido de `incomeStatement` em 31/12.
5. **Dado** L2 e L3, **quando** roda despesas por valor do eixo "centro de custo", **então** vêm "Loja" com 20000 e
   "Sem etiqueta" com 30000, e o total é 50000.
6. **Dado** L2 e L3, **quando** agrupa por grupo de conta no nível 2, **então** vem uma linha `4.1` com 50000.
7. **Dado** L1 a L3 e um recebimento de origem `ar.receipt`, **quando** agrupa por origem, **então** a soma das linhas
   é igual ao total do mesmo relatório sem a dimensão.
8. **Dado** 600 contas com movimento, **quando** roda com `limit: 500`, **então** vêm 500 linhas,
   `meta.truncated: true`, e `totals` é igual à soma das 600.
9. **Dado** um relatório salvo com `PREVIOUS_MONTH` e o dia do escopo em 01/03/2027, **quando** roda pelo id,
   **então** `meta.period` é `2027-02-01` a `2027-02-28`; **e quando** a chamada manda `2027-01-01` a `2027-01-31`,
   **então** essa janela vale.
10. **Dado** três títulos a pagar (1.000,00 `OPEN`; 500,00 `PARTIALLY_PAID` com 200,00 pagos; 300,00 `CANCELLED`),
    **quando** roda por estado com `amount`, `openAmount` e `count`, **então** vêm (100000, 100000, 1), (50000, 30000, 1)
    e (30000, 0, 1); **e** o total de `openAmount` é igual ao total do relatório de vencidos de hoje, que é 130000.
11. **Dado** dois títulos a receber do mesmo cliente com vencimento em fevereiro e março, **quando** roda por mês de
    vencimento, **então** vêm duas linhas, `2027-02` e `2027-03`, cada uma com `count` 1.
12. **Dado** um produto com entrada de 10 unidades no valor total de 500,00 e saída de 4 no valor de 200,00, **quando** roda por tipo,
    **então** vêm `INBOUND` (10, 50000) e `COGS` (−4, −20000), e os totais 6 e 30000 são iguais a `qtyOnHand` e
    `totalValueCents` do item.
13. **Dado** L1 a L3 e o modelo `REC` (prefixo `3`), `CUS` (prefixo `4.1`), `MB = REC − CUS`, `MG = MB ÷ REC`,
    **quando** roda janeiro, **então** vêm 100000, 50000, 50000 e 5000 (50,00%), com `managerial: true`.
14. **Dado** o modelo do critério 13 e colunas por mês de janeiro a março, **quando** roda, **então** vêm 3 colunas
    mais o total, e em cada linha de contas a soma dos meses é igual ao total.
15. **Dado** o modelo do critério 13 e uma despesa de 80,00 em `4.2.01`, **quando** roda, **então**
    `unassignedAccounts` traz só `4.2.01` e nenhuma linha é criada.
16. **Dado** um modelo com `REC` (todas as contas de receita), `DES` (todas as de despesa) e `RES = REC − DES`,
    **quando** roda o ano, **então** `RES` é igual ao resultado líquido de `incomeStatement` em 31/12.
17. **Dado** uma célula que soma 120 pernas, **quando** pede o detalhe até acabar, **então** vêm 3 páginas (50, 50 e
    20), sem id repetido, em ordem de data e id, e a soma é igual ao valor da célula.
18. **Dado** a linha `CUS` do critério 13, **quando** pede o detalhe, **então** vêm as 2 pernas de despesa.
19. **Dado** o relatório do critério 8 salvo, **quando** pede `EXPORT_CUSTOM_REPORT` em CSV, **então** recebe 202, o
    arquivo tem 600 linhas de dado e existe 1 evento `data_exchange.export_generated`.
20. **Dado** uma definição, **quando** é editada e depois apagada, **então** existem 1 `custom_report.updated` e 1
    `custom_report.deleted`, e nenhum evento traz nome nem `spec`.

**Negativos e bordas**

21. **Dado** uma unidade sem lançamento, **quando** roda, **então** recebe 200 com `rows: []`, totais `"0"` e
    `meta.empty: true`; **e** no demonstrativo as linhas valem 0 e `MG` vale `null`.
22. **Dado** as unidades A e B com dado nas 4 fontes, **quando** roda em A, **então** nenhuma linha de B aparece, em
    cada fonte; **e quando** lê pelo id uma definição de A com `unitId` de B, **então** recebe 404.
23. **Dado** um `spec` com conta `EXACT` que não existe na unidade, **quando** salva ou roda a prévia, **então**
    recebe 400 `REPORT_ACCOUNT_NOT_FOUND`; **dado** uma definição salva cuja conta foi removida depois, **quando**
    roda, **então** recebe 200 com o código em `meta.missingAccounts`; prefixo sem conta devolve resultado vazio.
24. **Dado** um eixo de outra unidade, **quando** salva, **então** recebe 400 `REPORT_DIMENSION_NOT_FOUND`; **dado**
    um eixo apagado depois de salvo, **quando** roda, **então** recebe 422 `REPORT_DIMENSION_GONE`.
25. **Dado** um funcionário com sessão válida, **quando** chama cada uma das 9 rotas, **então** recebe 403
    `MEMBER_ROUTE_NOT_ENABLED` e nenhum serviço é chamado.
26. **Dado** a policy negando a fonte (dublê; hoje a policy real não nega, E9), **quando** salva, roda a prévia, roda
    o salvo, pede o detalhe ou o `precheck` do arquivo, **então** recebe 403 e o repositório da fonte tem 0 chamadas.
27. **Dado** nenhuma sessão, **quando** chama qualquer rota, **então** recebe 401; **dado** sessão válida, **então**
    nenhum erro dos critérios 21 a 41 responde 401.
28. **Dado** o CRM, **quando** cria relatório com fonte `ledgerPostings`, **então** recebe 400
    `REPORT_SOURCE_NOT_ALLOWED`; fonte `leads` em `/custom-reports` dá 400; ler definição contábil por
    `/api/crm/reports/:id` e definição do CRM por `/custom-reports/:id` dá 404; nenhuma lista mistura os dois.
29. **Dado** um contador com vínculo ativo, **quando** chama com o `unitId` do cliente, **então** recebe 404
    `UNIT_NOT_FOUND`.
30. **Dado** uma definição na `version` 0, **quando** dois `PUT` com `version: 0` chegam ao mesmo tempo, **então** um
    recebe 200 e o outro 409 `REPORT_VERSION_CONFLICT`, a versão final é 1 e existe 1 evento.
31. **Dado** uma definição, **quando** é apagada duas vezes, **então** vêm 204 e depois 404.
32. **Dado** 199 definições vivas na unidade, **quando** dois `POST` chegam ao mesmo tempo, **então** um recebe 201
    e o outro 409 `REPORT_LIMIT`; a contagem final é 200.
33. **Dado** cada `spec` inválido da lista (dimensão repetida; `month` com `BALANCE`; dois eixos; medida que a fonte
    não tem; `from` depois de `to`; `2027-02-30`; janela de 1 101 dias; `limit: 501`; chave desconhecida), **quando**
    salva ou roda, **então** recebe 400 com o código da tabela de erros.
34. **Dado** cada modelo inválido (referência repetida; cálculo que cita linha de baixo ou inexistente; `÷` com 3
    termos; 101 linhas), **quando** salva, **então** recebe 400 com o código da tabela de erros.
35. **Dado** um eixo com 21 valores, **quando** roda o demonstrativo com colunas por eixo, **então** recebe 422
    `STATEMENT_TOO_MANY_COLUMNS`.
36. **Dado** uma consulta que devolve 50 001 grupos, **quando** roda, **então** recebe 422 `REPORT_TOO_LARGE`, sem linha.
37. **Dado** uma unidade apagada, **quando** roda um relatório, **então** recebe 200; **quando** cria, **então** 409
    `UNIT_DELETED`.
38. **Dado** uma definição criada, **quando** lida do banco, **então** `userId` é o dono do escopo e não há coluna de
    autor; remover um funcionário não muda a lista do dono.
39. **Dado** cada PR deste BRIEF, **quando** se roda `git diff --stat origin/main -- server/prisma
    server/src/jobs/PurgeDeletedRecords.ts server/src/middleware/tenantMemberGate.ts
    server/src/__tests__/openapi-paths.test.ts`, **então** a saída é vazia; **e** uma definição contábil apagada há 91
    dias some no expurgo.
40. **Dado** um pedido de arquivo com definição de outra unidade ou inexistente, **quando** chega, **então** recebe
    404 e nenhum job nasce; `format: 'pdf'` dá 400; definição apagada entre a fila e a geração deixa o job `FAILED`
    com `failureCode: 'report_invalid'`.
41. **Dado** o RB-PR-3 na `main` e o RB-PR-5 ainda não, **quando** roda fonte `payables`, **então** recebe 400
    `REPORT_SOURCE_NOT_AVAILABLE`, e o catálogo lista só `ledgerPostings`.
42. **Dado** a trilha falhando dentro da transação, **quando** cria ou edita, **então** a linha não é gravada.

**Tela (checklist binário)**

43. [ ] Lista vazia mostra "Nenhum relatório salvo" e o botão "Criar relatório"; carregando mostra esqueleto; erro
    mostra a mensagem e "Tentar de novo", que refaz a mesma chamada; 403 mostra "Sem permissão" e **não** desloga.
44. [ ] Em 375 px, `document.documentElement.scrollWidth` é no máximo 375 na lista, no editor, no resultado e no
    detalhe; a tabela rola dentro do próprio quadro.
45. [ ] Só com teclado dá para criar, rodar, salvar, abrir o detalhe e pedir o arquivo; o foco fica visível.
46. [ ] Toda chave `custom_reports.*` existe em `pt` e em `en` (teste de paridade) e não há texto fixo no componente.
47. [ ] Todo resultado e todo demonstrativo mostram o selo "Relatório gerencial".
48. [ ] Dinheiro aparece em reais com 2 casas a partir do inteiro em texto (29 vira "R$ 0,29"); nenhum `parseFloat`. Com linhas de +100,00 e −100,00, o gráfico
      desenha as duas.
49. [ ] "Salvar" fica desabilitado durante o envio; 409 de versão mostra aviso com "Recarregar".
50. [ ] `npm run build` do `my-app` passa (página com `withAuth`, E20).

**Não funcional:** com 50 000 lançamentos semeados numa unidade, 20 chamadas por cenário e p95 = 19º valor (destino
§14 e PRE-ADR §3.4): relatório do razão de 1 mês **p95 ≤ 3 s**; demonstrativo de 12 meses e 30 linhas **p95 ≤ 3 s**;
página do detalhe **p95 ≤ 500 ms**; títulos com 20 000 linhas e estoque com 50 000 movimentos **p95 ≤ 3 s** (A);
resposta com no máximo 500 linhas; no máximo 4 consultas ao banco por relatório e 6 por demonstrativo.

**Fora de escopo deste BRIEF:** ver a seção `## Fora de escopo`.

## Bordas, por contrato

| Borda | Resposta |
|---|---|
| Dado antigo | Linha de antes do IC-13 fica `domain = 'crm'` e nunca aparece aqui. Definição contábil só nasce por estas rotas |
| Repetição | Criar duas vezes cria duas (escolha 15). Editar com versão velha: 409. Apagar de novo: 404. Rodar é leitura |
| Concorrência | Edição: `updateMany` com `version` no `where`, na mesma transação da trilha (critério 30). Limite: contado no `INSERT` (critério 32) |
| Uso errado | 400 com código (tabela abaixo). Id inexistente, de outra unidade ou de outro domínio: 404 |
| Quem pode | Dono: tudo. Funcionário: 403 no gate. Contador: só a própria conta. A fonte confere a permissão ao salvar **e** ao rodar |
| Contagem | 200 definições vivas por unidade; apagada não conta. 500 linhas por resposta. 50 por página do detalhe |
| Limite que recusa × só avisa | Recusam: 200 definições, 50 000 grupos, 1 100 dias, 100 linhas de modelo, 20 colunas de eixo. Só avisa: corte em 500 (`truncated`) |
| Efeito ao lado | Só a trilha (3 eventos) e, no arquivo, o job e o evento que já existem. Nada no razão |
| Formato gravado | `spec` em JSON na coluna `spec`; `kind` em `chart`, `table` ou `statement`; `domain = 'accounting'`; `unitId` preenchido |
| Queda no meio | Uma transação por escrita. Não há retomada (escolha 19) |

## Contratos (esboço)

```ts
// features/reports/dtos/CustomReportDto.ts (RB-1)
const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);          // + isValidDateOnly no refine
const Code = z.string().regex(/^\d(\.\d+)*$/);
export const ACCOUNTING_REPORT_SOURCES = ['ledgerPostings', 'payables', 'receivables', 'stockMovements'] as const;

const Period = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('RULE'), rule: z.enum(['MONTH_TO_DATE', 'PREVIOUS_MONTH', 'YEAR_TO_DATE', 'LAST_N_DAYS']),
    n: z.number().int().min(1).max(366).optional() }).strict(),      // n obrigatório só em LAST_N_DAYS
  z.object({ mode: z.literal('FIXED'), from: DateOnly, to: DateOnly }).strict(),   // from <= to; até 1 100 dias
]);
const Sort = z.object({ by: z.enum(['dimension', 'measure']), index: z.number().int().min(0).max(3),
  dir: z.enum(['asc', 'desc']) }).strict();

const LedgerDim = z.discriminatedUnion('type', [
  z.object({ type: z.literal('account') }).strict(),
  z.object({ type: z.literal('accountGroup'), level: z.number().int().min(1).max(3) }).strict(),
  z.object({ type: z.literal('nature') }).strict(),
  z.object({ type: z.literal('month') }).strict(),                   // só com balance MOVEMENT
  z.object({ type: z.literal('dimensionValue'), definitionId: z.string().cuid() }).strict(),   // no máximo 1
  z.object({ type: z.literal('sourceType') }).strict(),
]);
const LedgerSpec = z.object({ source: z.literal('ledgerPostings'), period: Period,
  balance: z.enum(['MOVEMENT', 'BALANCE']), closingEntries: z.enum(['INCLUDE', 'EXCLUDE']),
  accounts: z.object({ codes: z.array(Code).min(1).max(20), match: z.enum(['EXACT', 'PREFIX']) }).strict().optional(),
  natures: z.array(z.enum(['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'])).min(1).max(5).optional(),
  dimensions: z.array(LedgerDim).max(2),
  measures: z.array(z.enum(['debit', 'credit', 'balance', 'naturalBalance'])).min(1).max(4),
  sort: Sort.optional(), limit: z.number().int().min(1).max(500) }).strict();

const TitleSpec = z.object({ source: z.enum(['payables', 'receivables']), period: Period,
  dateField: z.enum(['issueDate', 'dueDate']), statuses: z.array(z.string().max(24)).min(1).max(7).optional(),
  dimensions: z.array(z.enum(['counterparty', 'status', 'issueMonth', 'dueMonth'])).max(2),
  measures: z.array(z.enum(['amount', 'openAmount', 'count'])).min(1).max(3),
  sort: Sort.optional(), limit: z.number().int().min(1).max(500) }).strict();   // statuses: conferido contra a lista da fonte

const StockSpec = z.object({ source: z.literal('stockMovements'), period: Period,
  kinds: z.array(z.enum(['INBOUND', 'COGS', 'ADJUSTMENT', 'REVERSAL'])).min(1).max(4).optional(),
  dimensions: z.array(z.enum(['product', 'kind', 'month'])).max(2),
  measures: z.array(z.enum(['quantity', 'cost'])).min(1).max(2),
  sort: Sort.optional(), limit: z.number().int().min(1).max(500) }).strict();

export const CustomReportSpecSchema = z.discriminatedUnion('source', [LedgerSpec, TitleSpec, StockSpec]);
export const CreateCustomReportSchema = z.object({ unitId: z.string().min(1), name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional(), kind: z.enum(['chart', 'table', 'statement']),
  chartType: z.enum(['bar', 'line', 'area', 'pie', 'donut', 'table']),
  spec: z.unknown() }).strict();   // superRefine: kind 'statement' valida StatementSpecSchema; os outros, CustomReportSpecSchema
export const UpdateCustomReportSchema = z.object({ unitId: z.string().min(1), version: z.number().int().min(0),
  name: z.string().trim().min(1).max(80).optional(), description: z.string().max(500).optional(),
  chartType: z.enum(['bar', 'line', 'area', 'pie', 'donut', 'table']).optional(), spec: z.unknown().optional() }).strict();
export const RunCustomReportSchema = z.object({ unitId: z.string().min(1), spec: z.unknown().optional(),   // prévia: obrigatório
  kind: z.enum(['chart', 'table', 'statement']).optional(), from: DateOnly.optional(), to: DateOnly.optional() }).strict();

export type CustomReportOutput = {
  columns: Array<{ kind: 'dimension' | 'measure'; key: string; unit?: 'MONEY' | 'COUNT' | 'QUANTITY' }>;
  rows: Array<{ dims: Array<{ key: string; label: string }>; values: string[] }>;   // inteiros em texto
  totals: string[];                                                                 // todos os grupos
  meta: { source: string; period: { from: string; to: string }; empty: boolean; truncated: boolean;
    groups: number; missingAccounts: string[]; managerial: true } };
```

```ts
// features/reports/dtos/StatementDto.ts (RB-2)
const Ref = z.string().regex(/^[A-Z][A-Z0-9_]{0,19}$/);
const Line = z.discriminatedUnion('type', [
  z.object({ type: z.literal('accounts'), ref: Ref, label: z.string().trim().min(1).max(80),
    codes: z.array(Code).min(1).max(50), match: z.enum(['EXACT', 'PREFIX']),
    balance: z.enum(['MOVEMENT', 'BALANCE']), sign: z.enum(['NATURAL', 'INVERTED']) }).strict(),
  z.object({ type: z.literal('calc'), ref: Ref, label: z.string().trim().min(1).max(80),
    op: z.enum(['+', '-', '/']), terms: z.array(Ref).min(2).max(10) }).strict(),   // '/' exige 2; só cita linha de cima
  z.object({ type: z.literal('separator'), label: z.string().max(80).optional() }).strict(),
]);
export const StatementSpecSchema = z.object({ period: Period,
  columns: z.discriminatedUnion('type', [ z.object({ type: z.literal('period') }).strict(),
    z.object({ type: z.literal('months') }).strict(),                               // janela de até 12 meses
    z.object({ type: z.literal('dimensionValue'), definitionId: z.string().cuid() }).strict() ]),
  compare: z.enum(['NONE', 'PREVIOUS_PERIOD', 'SAME_PERIOD_LAST_YEAR']),             // COMPARE_MODES do IC-1; só com 'period'
  lines: z.array(Line).min(1).max(100) }).strict();
export type StatementOutput = { columns: Array<{ key: string; label: string }>;
  lines: Array<{ ref?: string; label: string; type: 'accounts' | 'calc' | 'separator'; unit: 'MONEY' | 'PERCENT';
    values: Array<string | null>; total: string | null; previous?: Array<string | null> }>;
  unassignedAccounts: Array<{ code: string; name: string }>; duplicatedAccounts: Array<{ code: string; refs: string[] }>;
  meta: { period: { from: string; to: string }; empty: boolean; managerial: true } };
```

```ts
// faceta acrescentada à entrada do registro do IC-6 (RB-10)
report?: { dimensions: readonly string[]; measures: readonly string[];
  can(policy: IAccountingPolicy, scope: AccountingScope): boolean;
  aggregate(scope: AccountingScope, plan: ReportPlan): Promise<GroupRow[]>;          // soma no banco
  page(scope: AccountingScope, plan: ReportPlan, cell: CellRef, cursor: string | null): Promise<{ items: DrillItem[]; nextCursor: string | null }> };

// repositories/IPostingRepository.ts — opção nova na OR-18 (RB-9) e página do detalhe (RB-35)
sumByAccountValueMonth(scope, statuses, options: { /* como hoje */ groupBySourceType?: boolean }):
  Promise<Array<{ accountId: string; valueId: string | null; yearMonth: string; sourceType?: string; debitCents: number; creditCents: number }>>;
findPageForReportCell(scope, statuses, filter: { accountIds: string[]; from: Date; to: Date; valueId?: string | null;
  definitionId?: string; sourceType?: string; excludeSourceTypes?: string[] }, page: { after: string | null; take: 50 }):
  Promise<Array<{ postingId: string; entryId: string; entryNumber: number | null; date: Date; description: string;
    accountId: string; debitCents: bigint; creditCents: bigint }>>;

// DataExchangeDto.ts (RB-42): kind 'EXPORT_CUSTOM_REPORT' + reportDefinitionId: z.string().cuid() (obrigatório nele, 400 nos outros)
```

| Rota (`/api/accounting`) | O quê | Respostas |
|---|---|---|
| `GET /custom-reports/sources?unitId` | fontes registradas que este usuário pode usar, com dimensões e medidas | 200 |
| `GET /custom-reports?unitId` | definições contábeis da unidade | 200 |
| `POST /custom-reports` | cria | 201 · 400 · 403 · 409 `REPORT_LIMIT`, `UNIT_DELETED` |
| `GET /custom-reports/:id?unitId` | lê | 200 · 404 |
| `PUT /custom-reports/:id` | edita com `version` | 200 · 400 · 403 · 404 · 409 `REPORT_VERSION_CONFLICT` |
| `DELETE /custom-reports/:id?unitId` | apaga (soft-delete) | 204 · 404 |
| `POST /custom-reports/run` | prévia, sem gravar | 200 · 400 · 403 · 422 |
| `POST /custom-reports/:id/run` | roda o salvo | 200 · 403 · 404 · 422 |
| `POST /custom-reports/drill` | página do detalhe (RB-PR-8) | 200 · 400 · 403 |

Todas: 401 sem sessão; 403 `MEMBER_ROUTE_NOT_ENABLED` para funcionário; 404 `UNIT_NOT_FOUND` para unidade alheia.
Erros 400: `REPORT_SOURCE_NOT_ALLOWED`, `REPORT_SOURCE_NOT_AVAILABLE`, `REPORT_ACCOUNT_NOT_FOUND`,
`REPORT_DIMENSION_NOT_FOUND`, `REPORT_DIMENSION_DUPLICATE`, `REPORT_MONTH_NEEDS_MOVEMENT`, `REPORT_MEASURE_NOT_ALLOWED`,
`REPORT_PERIOD_INVALID`, `REPORT_PERIOD_TOO_LONG`, `STATEMENT_REF_DUPLICATE`, `STATEMENT_REF_UNKNOWN`,
`STATEMENT_CALC_INVALID`, `REPORT_CELL_NOT_DRILLABLE`. Limite, chave desconhecida e data impossível: o 400 de validação.

**Como o relatório salvo entra na exportação sem caminho novo.** Um tipo na lista (E19), um `case` em `buildTable`, uma
porta estreita na fábrica. Job, fila, tetos, `failureCode`, download e trilha são os do `EXPORT-RELATORIOS`. A guarda
"para sempre" (dono, F-EX-1: "Guardar para sempre") vale igual. O envio agendado é do `ALERTAS-ASSINATURAS`: este nó só
fornece o id (PRE-ADR §3.3). O alerta por número é do `INDICADORES-CUSTOM`.

## Testes-guarda que falhariam hoje

- `customReportRunner.integration.test.ts`: critérios 3 e 4 (não há executor contábil).
- `customReports.integration.test.ts`: critérios 25 e 28 (as rotas não existem; o CRM hoje aceita ler qualquer id do usuário).
- `statementRunner.integration.test.ts`: critério 16.
- `customReportDrill.integration.test.ts`: critério 17.

## Fases

| PR | Itens | Testam-se juntos porque | A revisão deve conseguir provar | Handoff |
|---|---|---|---|---|
| RB-PR-0 | RB-1 a 4 | contrato e conta pura | critérios 13 (cálculo), 33, 34; `npx jest src/features/reports/__tests__ --selectProjects unit`; invariantes: nenhum `number` em valor; sem `.default()`; nenhum model, rota ou serviço | ao abrir o PR |
| RB-PR-1 | RB-5 a 8 | linha, versão e trilha são a mesma transação | critérios 1, 20, 22 (id), 30 a 32, 38, 42; `npx jest src/features/reports/__tests__/customReportService.integration.test.ts --runInBand`; invariantes: todo `where` com `userId`, `unitId` e `domain`; trilha na mesma `tx`; teste do CRM sem edição | ao abrir o PR |
| RB-PR-2 | RB-9 a 13 | a fonte só se prova contra o balancete e a DRE | critérios 2 a 9, 21 a 24, 26, 36; `npx jest src/features/reports/__tests__/customReportRunner.integration.test.ts --runInBand`; invariantes: `LEDGER_STATUSES` importada; SQL só com parâmetro; permissão antes de qualquer leitura; OR-19 sem edição | ao abrir o PR |
| RB-PR-3 | RB-14 a 17 | rota, gate e documentação são a mesma superfície | critérios 25, 27 a 29, 37, 39, 41 e o p95 do razão; `npx jest src/controllers/__tests__/customReports.integration.test.ts --runInBand`; `npx ts-node src/jobs/measureCustomReportCli.ts`; invariantes: `tenantMemberGate.ts` e `openapi-paths.test.ts` sem diff; erro de negócio nunca 401 | ao abrir o PR |
| RB-PR-4 | RB-18 a 22 | lista, editor e resultado são um fluxo | critérios 43 a 50 (razão); `npx vitest run features/accounting/components/custom-reports`; build de produção; invariante: `CrmReportEditor.tsx` sem diff | ao abrir o PR |
| RB-PR-5 | RB-23 a 26 | títulos e estoque usam o mesmo executor | critérios 10 a 12, 22 e 26 (nas 3 fontes) e o p95; invariantes: `deletedAt: null` em título; estoque sempre pelo item do escopo; constantes de "em aberto" importadas | ao abrir o PR |
| RB-PR-6 | RB-27 a 31 | modelo, cálculo e DRE se provam no mesmo dado | critérios 13 a 16, 21, 35 e o p95; invariantes: no máximo 6 consultas; nada vai ao razão; `managerial: true` sempre | ao abrir o PR |
| RB-PR-7 | RB-32 a 34 | editor e resultado do modelo | critérios 43 a 50 (demonstrativo) | ao abrir o PR |
| RB-PR-8 | RB-35 a 37 | página e soma se provam contra a célula | critérios 17, 18, 26 e o p95 de 500 ms; invariante: mesmo filtro de estado e encerramento da soma | ao abrir o PR |
| RB-PR-9 | RB-38, 39 | mesma forma de página | critério 17 repetido em títulos e estoque | ao abrir o PR |
| RB-PR-10 | RB-40, 41 | painel único | critérios 44, 45 (detalhe) | ao abrir o PR |
| RB-PR-11 | RB-42 a 44 | tipo, leitura e botão são o mesmo contrato do duto | critérios 19, 40; invariantes: `DELIVERABLE_EXPORT_KINDS` sem diff; nenhuma fila ou job novo | fecha o nó |

Cada PR é implementado em contexto novo. Nenhum pede `integration/*`: toda peça é aditiva, a rota nasce no RB-PR-3 e a
aba no RB-PR-4.

### Fichas prontas (uma por PR)

Todas: **Destino** `main`. **Aprovação:** revisor independente nos RB-PR-0 a 3, 5, 6, 8, 9 e 11 (leitura de dado
contábil, acesso e contrato); RB-PR-4, 7 e 10, verde, salvo o `classe-risco` dizer outro. **Se der errado:**
`git revert <sha do squash>`; não há migration; definição gravada fica no banco e deixa de ser lida.

| PR | Branch | Sobreposição (conferir no dia) | Dependências | Tamanho | Depois de pronto |
|---|---|---|---|---|---|
| RB-PR-0 | `dev/rb-contabil-pr0-contrato` | `__dto-shapes__.json` de `reports` | espera IC-PR-0 | 10 arquivos (3 gerados), ~600 linhas | nada muda para quem usa |
| RB-PR-1 | `dev/rb-contabil-pr1-cadastro` | `factory.ts`, `auditCanonical.ts`, repositório neutro | espera RB-PR-0 e IC-PR-2 | 7 arquivos, ~550 linhas | nada muda (sem rota) |
| RB-PR-2 | `dev/rb-contabil-pr2-razao` | `PostingRepository.ts` (OR-PR-3), registro de fontes (IC), `factory.ts` | espera RB-PR-1, IC-PR-1 e OR-PR-3 | 10 arquivos, ~750 linhas | nada muda (sem rota) |
| RB-PR-3 | `dev/rb-contabil-pr3-rotas` | `routes/accounting.ts`, `openapi.json` | espera RB-PR-2 | 6 arquivos (1 gerado), ~650 linhas | API no ar, só para o dono; anotar o p95 no PR |
| RB-PR-4 | `dev/rb-contabil-pr4-tela` | `AccountingView.tsx`, `accounting.json` pt e en | espera RB-PR-3 | 14 arquivos, ~800 linhas (passou: o resultado e o teste dele saem em PR próprio) | aba "Relatórios sob medida" aparece |
| RB-PR-5 | `dev/rb-contabil-pr5-titulos-estoque` | registro de fontes, `factory.ts` | espera RB-PR-3 | 13 arquivos, ~780 linhas | o catálogo passa a listar 4 fontes |
| RB-PR-6 | `dev/rb-contabil-pr6-demonstrativo` | `openapi.json`, `factory.ts` | espera RB-PR-3 | 9 arquivos (1 gerado), ~700 linhas | API aceita `kind: 'statement'` |
| RB-PR-7 | `dev/rb-contabil-pr7-demonstrativo-tela` | `accounting.json` pt e en | espera RB-PR-4 e RB-PR-6 | 10 arquivos, ~750 linhas | o dono monta o demonstrativo |
| RB-PR-8 | `dev/rb-contabil-pr8-detalhe-razao` | `PostingRepository.ts`, `routes/accounting.ts`, `openapi.json` | espera RB-PR-3 | 10 arquivos (1 gerado), ~600 linhas | rota do detalhe no ar |
| RB-PR-9 | `dev/rb-contabil-pr9-detalhe-titulos` | nenhuma | espera RB-PR-5 e RB-PR-8 | 7 arquivos, ~450 linhas | detalhe nas 4 fontes |
| RB-PR-10 | `dev/rb-contabil-pr10-detalhe-tela` | `accounting.json` pt e en | espera RB-PR-8 e RB-PR-4 | 9 arquivos, ~500 linhas | clicar na célula abre o detalhe |
| RB-PR-11 | `dev/rb-contabil-pr11-arquivo` | `DataExchangeDto.ts`, `DataExchangeExportService.ts` (OR-PR-7, IC-PR-8) | espera X-PR-4, X-PR-8, RB-PR-6 | 11 arquivos (2 gerados), ~450 linhas | botão de exportar no resultado |

## Forks

| # | Pergunta | Opções e custo real | Recomendada | Status |
|---|---|---|---|---|
| **F-RBC-1** (produto) | No demonstrativo gerencial, a mesma conta pode estar em duas linhas? | **(a)** Pode, e o resultado lista as contas repetidas. Custo: quem ignora o aviso soma a conta duas vezes num subtotal. **(b)** Não pode: salvar responde 400. Custo: impede montar, no mesmo modelo, uma linha "Folha" e uma linha "Custo total" que a inclui sem usar cálculo; e prefixo que contém outro (`4` e `4.1`) passa a ser erro. **(c)** Pode, sem aviso. Custo: soma em dobro sem ninguém ver | **(a)** | **(a)**, decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim"): é relatório gerencial, e o aviso das contas repetidas fica na tela. ERPNext e Odoo não respondem (consulta acima) |

O RB-31 entrega `duplicatedAccounts` e o RB-33 mostra o aviso. O dono pode trocar no `executa`: a (b) acrescenta um 400
no RB-28, a (c) tira o aviso.

### Respondidos antes deste BRIEF

F-GE-3 (a), dono, 22/12 (cadastro único, permissão separada). R-GE-8 (demonstrativo por linhas, ERPNext). F-IC-2, dono:
"Pode misturar": vale para **indicador**; relatório não mistura módulos (PRE-ADR §3.3). F-EX-1, dono: "Guardar para sempre".

## Destino do dado que já existe e como reverter

Nada é convertido. Definição antiga segue `domain = 'crm'`. Reverter qualquer PR é `git revert`: não há migration; a
definição contábil gravada fica na tabela sem leitor e some com o soft-delete e o expurgo de 90 dias se alguém a apagar
antes do revert. O arquivo exportado fica guardado (F-EX-1).

## Pendente de validação externa

Nenhuma. Não achei pergunta de lei: é leitura, nada vai ao razão, e toda saída é marcada "gerencial". **Não pesquisei o
acervo de leis**, por não haver pergunta. Balanço e DRE oficiais seguem os fixos.

## Insumos ausentes

- Caminho do arquivo do registro de fontes: o IC-6 dá o nome (`IndicatorSourceRegistry`), não o arquivo.
- Formato do mês em OR-18: o OR-17 decide entre função de data e janela com parâmetro. A fonte de títulos e a de
  estoque usam a **mesma** forma que ele escolher.
- Se `AccountingView` abre um lançamento por URL (RB-41).
- Props do `ReportExportMenu` (X-PR-8).

## O que muda nos vizinhos (não editei nenhum)

| Vizinho | Mudança | Quando |
|---|---|---|
| `ALERTAS-ASSINATURAS` | `REPORT_PERIOD_MODE` ganha `EXPORT_CUSTOM_REPORT: 'WINDOW'` e o parâmetro `reportDefinitionId` (mesmo molde do IC-36) | depois do RB-PR-11 |
| `INDICADORES-CUSTOM` | IC-6: dizer o arquivo do registro e deixar a entrada aceitar a faceta opcional `report`. IC-13: conferir se o teste-guarda do reset aceita `unitId` num modelo da lista de não contábeis (`accountingResetClassification.test.ts:15-19`) | antes do IC-PR-1 e do IC-PR-2 |
| `ORCAMENTO` | OR-18 ganha a opção `groupBySourceType` pelo RB-PR-2. OR-23: exportar o semeador de 50 mil para reuso | RB-PR-2 e RB-PR-3 |
| `EXPORT-RELATORIOS` | Nenhuma no texto. `EXPORT_CUSTOM_REPORT` segue a escolha 10 (sem PDF) | — |
| Nó `RB-CONTABIL` | `brief-indicadores` e `brief-orcamento` também editaram a nota; quem refizer a base resolve pelo texto desta branch | ao refazer a base |

## Achados fora de escopo

Na caixa (`node scripts/lacunas.mjs add`, 22/12): `L-20261222-200737-c2a6` contador com vínculo não alcança o relatório
montado do cliente · `L-20261222-200738-5835` editor do CRM preso ao motor de tabelas, o contábil nasce como segundo
editor · `L-20261222-200739-1096` relatório montado sem PDF.

## Fora de escopo

- Abrir relatório a funcionário ou ao contador com acesso delegado. Campo `visibility`.
- SQL, campo, junção ou fórmula livre. Multiplicação, constante e parênteses no cálculo de linha.
- Misturar fontes num relatório. Dimensão de centro de custo em título (o título não tem; chega com o R3 do rateio).
- PDF do relatório montado. Envio agendado e alerta. Cartão no painel.
- Trocar o executor do CRM ou o `groupByAccountAndDimension` (`L-20261222-163536-e8ac`).
- Relatório consolidado de várias unidades. Moeda que não o real.
- Balanço e DRE oficiais, que seguem os fixos.

## Dependências de merge

- `PRE-ADR-GERENCIAL` na `main` · antes de tudo · sem ele não há decisão citável.
- IC-PR-0 · antes · do RB-PR-0 · o DTO importa as regras de período e as unidades.
- IC-PR-2 · antes · do RB-PR-1 · sem as colunas `domain`, `unitId` e `version` o serviço não compila.
- IC-PR-1 e OR-PR-3 · antes · do RB-PR-2 · o registro e a consulta OR-18 nascem neles.
- RB-PR-2 → RB-PR-3 → RB-PR-4 · nessa ordem · rota sem executor e tela sem rota.
- RB-PR-5, RB-PR-6 e RB-PR-8 · depois do RB-PR-3, em qualquer ordem entre si.
- X-PR-4 e X-PR-8 (`EXPORT-RELATORIOS`) · antes · do RB-PR-11 · o tipo novo entra no duto e no menu deles.
- RB-PR-11 · antes · da linha nova do `ALERTAS-ASSINATURAS` · sem o tipo o agendamento não tem o que gerar.

## Write-set

Contagem por nome, um arquivo por linha. `S` = `server/src`, `M` = `my-app`. (g) = gerado.

- **RB-PR-0 (10):** `S/features/reports/dtos/CustomReportDto.ts` · `…/dtos/StatementDto.ts` ·
  `…/domain/customReportPlan.ts` · `…/domain/statementCalc.ts` · `…/__tests__/customReportDto.test.ts` ·
  `…/__tests__/customReportPlan.test.ts` · `…/__tests__/statementCalc.test.ts` ·
  `…/dtos/__tests__/__dto-shapes__.json` (g) · `M/types/contracts/reports/CustomReportDto.gen.ts` (g) ·
  `M/types/contracts/reports/StatementDto.gen.ts` (g).
- **RB-PR-1 (7):** `S/features/reports/repositories/ReportDefinitionRepository.ts` ·
  `…/repositories/IReportDefinitionRepository.ts` · `…/services/CustomReportService.ts` ·
  `S/features/accounting/domain/audit/auditCanonical.ts` · `S/lib/factory.ts` ·
  `S/features/reports/__tests__/customReportService.integration.test.ts` ·
  `S/features/accounting/domain/audit/__tests__/auditCanonical.test.ts`.
- **RB-PR-2 (10):** `S/features/accounting/repositories/PostingRepository.ts` · `…/IPostingRepository.ts` ·
  `S/features/accounting/public/` (arquivo de leitores do IC-PR-1) · arquivo do registro de fontes (IC-6) ·
  `S/features/reports/sources/ledgerPostingsReportSource.ts` · `S/features/reports/services/CustomReportRunner.ts` ·
  `S/lib/factory.ts` · `S/features/reports/__tests__/customReportRunner.integration.test.ts` ·
  `S/features/accounting/repositories/__tests__/postingRepository.sourceType.integration.test.ts` ·
  `server/.dependency-cruiser.cjs` (só se `npm run check:arch` reprovar).
- **RB-PR-3 (6):** `S/routes/accounting.ts` · `S/controllers/customReportsController.ts` ·
  `S/routes/docs/accounting.custom-reports.paths.ts` · `server/public/openapi.json` (g) ·
  `S/controllers/__tests__/customReports.integration.test.ts` · `S/jobs/measureCustomReportCli.ts`. O gerador lê
  `routes/**` por pasta (`server/scripts/generate-openapi.js:29-31`): `docs.paths.ts` não muda.
- **RB-PR-4 (14):** `M/lib/services/customReports.service.ts` · `M/features/accounting/hooks/useCustomReports.ts` ·
  `M/features/accounting/lib/customReportDraft.ts` · `M/features/accounting/components/custom-reports/CustomReportsPanel.tsx` ·
  `…/CustomReportEditor.tsx` · `…/CustomReportResult.tsx` · `M/features/accounting/AccountingView.tsx` ·
  `M/public/locales/pt/accounting.json` · `M/public/locales/en/accounting.json` ·
  `…/custom-reports/__tests__/CustomReportsPanel.test.tsx` · `…/__tests__/CustomReportEditor.test.tsx` ·
  `…/__tests__/CustomReportResult.test.tsx` · `M/features/accounting/lib/__tests__/customReportDraft.test.ts` ·
  `M/lib/services/__tests__/customReports.contract.test.ts`.
- **RB-PR-5 (13):** `S/features/accounting/repositories/TitleReportSourceRepository.ts` ·
  `…/ITitleReportSourceRepository.ts` · `…/StockReportSourceRepository.ts` · `…/IStockReportSourceRepository.ts` ·
  `S/features/accounting/public/` (arquivo de leitores) · `S/features/reports/sources/titlesReportSource.ts` ·
  `…/sources/stockMovementsReportSource.ts` · arquivo do registro · `S/lib/factory.ts` ·
  `S/features/reports/__tests__/titlesReportSource.integration.test.ts` ·
  `…/__tests__/stockMovementsReportSource.integration.test.ts` · `S/jobs/measureCustomReportCli.ts` ·
  `M/features/accounting/components/custom-reports/__tests__/CustomReportEditor.sources.test.tsx`.
- **RB-PR-6 (9):** `S/features/reports/services/StatementRunner.ts` · `…/services/CustomReportService.ts` ·
  `S/controllers/customReportsController.ts` · `S/routes/docs/accounting.custom-reports.paths.ts` ·
  `server/public/openapi.json` (g) · `S/lib/factory.ts` ·
  `S/features/reports/__tests__/statementRunner.integration.test.ts` ·
  `S/controllers/__tests__/customReports.statement.integration.test.ts` · `S/jobs/measureCustomReportCli.ts`.
- **RB-PR-7 (10):** `…/custom-reports/StatementEditor.tsx` · `…/StatementResult.tsx` · `…/CustomReportsPanel.tsx` ·
  `M/features/accounting/lib/statementDraft.ts` · `M/lib/services/customReports.service.ts` · `accounting.json` pt ·
  `accounting.json` en · `…/__tests__/StatementEditor.test.tsx` · `…/__tests__/StatementResult.test.tsx` ·
  `M/features/accounting/lib/__tests__/statementDraft.test.ts`.
- **RB-PR-8 (10):** `PostingRepository.ts` · `IPostingRepository.ts` · `S/features/reports/services/CustomReportDrill.ts` ·
  `…/sources/ledgerPostingsReportSource.ts` · `S/controllers/customReportsController.ts` · `S/routes/accounting.ts` ·
  `S/routes/docs/accounting.custom-reports.paths.ts` · `server/public/openapi.json` (g) ·
  `S/features/reports/__tests__/customReportDrill.integration.test.ts` · `S/jobs/measureCustomReportCli.ts`.
- **RB-PR-9 (7):** os 4 arquivos de repositório do RB-PR-5 · `titlesReportSource.ts` · `stockMovementsReportSource.ts` ·
  `S/features/reports/__tests__/customReportDrill.titles.integration.test.ts`.
- **RB-PR-10 (9):** `…/custom-reports/DrillPanel.tsx` · `…/CustomReportResult.tsx` · `…/StatementResult.tsx` ·
  `M/lib/services/customReports.service.ts` · `M/features/accounting/hooks/useCustomReports.ts` · `accounting.json` pt ·
  `accounting.json` en · `…/__tests__/DrillPanel.test.tsx` · `…/__tests__/CustomReportResult.drill.test.tsx`.
- **RB-PR-11 (11):** `S/features/accounting/dtos/DataExchangeDto.ts` ·
  `S/features/accounting/services/DataExchangeExportService.ts` · `S/features/reports/services/CustomReportExportReader.ts` ·
  `S/lib/factory.ts` · `S/features/accounting/dtos/__tests__/__dto-shapes__.json` (g) ·
  `M/types/contracts/accounting/DataExchangeDto.gen.ts` (g) ·
  `S/features/accounting/services/__tests__/dataExchangeCustomReport.integration.test.ts` ·
  `…/custom-reports/CustomReportResult.tsx` · `…/StatementResult.tsx` · `accounting.json` pt · `accounting.json` en.
- **Choke points (PAR-001):** `server/src/lib/factory.ts`, `server/src/routes/accounting.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/public/openapi.json`,
  `server/src/routes/docs/**`, `server/.dependency-cruiser.cjs`.
- **Sem diff em nenhum PR:** `server/prisma/**`, `tenantMemberGate.ts`, `routes/index.ts`, `PurgeDeletedRecords.ts`,
  `accountingResetClassification.ts`, `openapi-paths.test.ts`, `AccountingPolicy.ts`, `DynamicTableService.ts`.

## Caso adversarial e checagem (OPS-001)

1. **Responde ao objetivo sob a letra?** O dono quer montar a própria visão do razão sem planilha. O BRIEF entrega
   isso com soma no banco e amarração com os relatórios oficiais; não entrega motor de consulta.
2. **Graus:** todo fato do código está na tabela E, com arquivo e grau. Contrato de vizinho é "lido no documento".
3. **Caso adversarial tentado:** "é só generalizar o construtor do CRM". Caiu em três pontos lidos: o executor para em
   20 000 linhas (E3), a saída é `number` (E2) e o editor não se separa do motor de tabelas (E4). Segundo caso: "pôr a
   família `reports` no gate". Não precisa: a família `accounting` já fecha (E6), e mexer no gate abriria um choke point.
4. **Checagem que teria falhado:** somar só `Posted` e `Reconciled`, como o PRE-ADR §3.3 escreveu na tabela de fontes.
   O estorno ficaria contado sozinho. O critério 2 (estorno dá zero) e o 3 (balancete) reprovariam; vale `LEDGER_STATUSES`.
5. **Não verificado:** todos os números de linhas por PR e os alvos marcados (A); nada foi executado.

## Frase de `executa`

> executa o BE-INCR-RB-CONTABIL: RB-PR-0 a RB-PR-11, na ordem das dependências de merge, cada PR da `main` para a
> `main`, depois de IC-PR-0 a 2, OR-PR-3 e, para o RB-PR-11, X-PR-4 e X-PR-8 estarem na `main`.
