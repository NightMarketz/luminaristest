# BRIEF — indicadores personalizáveis, com conjunto pronto por tipo de negócio (INDICADORES-CUSTOM)

> **Verdade:** hoje o sistema tem quatro lugares que produzem "um número de painel" e nenhum deles tem chave estável,
> unidade de medida e unidade do negócio ao mesmo tempo (tabela "O que existe hoje", verificado). Este BRIEF cria **um
> cadastro só** de indicador, dentro do cadastro neutro de relatórios do `PRE-ADR-GERENCIAL` §3.3, e faz o cartão do
> painel, o alerta e o relatório agendado lerem a mesma definição pela mesma porta.
> **Risco:** o número do cartão vira gatilho de e-mail (alerta) e sai em arquivo. Os três pontos que mais pesam: um
> indicador mostrar dado que quem pede não pode ler; "sem dado" aparecer como zero e disparar alerta; e a atualização
> do kit trocar um indicador que o dono mudou. Os dois forks foram respondidos em 22/12: F-IC-1 (a), escolha da
> coordenação; F-IC-2 (a), dono ("Pode misturar"). Indicador que mistura módulos tem três travas (escolhas 21 a 24).

```
RESUMO PARA O DONO
O QUE MUDA:     o dono monta o indicador que quiser: escolhe a fonte (contabilidade, a receber, a pagar, caixa
                previsto, CRM ou qualquer tabela que ele criou), a conta ou o campo, o filtro, o período e a unidade
                de medida. Cada tipo de negócio já começa com um conjunto pronto, que ele pode mudar, copiar ou tirar.
POR QUÊ:        sua resposta de 22/12: "indicadores devem ser 100% custom, com preset de indicadores padrões para
                cada negócio".
VALE PARA:      só o dono cria, edita e vê (como a contabilidade hoje). Funcionário não alcança.
COMO FICA:      antes: número de painel vinha de quatro lugares, sem identificador; alerta não tinha de onde ler.
                depois: um cadastro -> o cartão, o alerta e o relatório agendado leem o mesmo indicador.
CUSTO E RISCO:  9 PRs, 7 com revisão independente. 1 migration (colunas novas numa tabela que já existe).
                Tabela sua com mais de 20 mil linhas não vira indicador nesta entrega (fica "grande demais").
JÁ DECIDIDO:    um indicador pode dividir números de dois módulos ("Pode misturar", 22/12). Exemplo de fábrica:
                ticket médio = receita das vendas, já descontada a devolução ÷ número de vendas, da mesma loja e do mês.
```

## Contexto

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó novo `docs/plano/nos/INDICADORES-CUSTOM.md`. Nasce da resposta ao F-AA-2 do BRIEF
  `BE-INCR-ALERTAS-ASSINATURAS` (branch `dev/brief-alertas`, ainda sem PR na `main`).
- **Autorização:** dono, chat, 22/12/2026, 12º questionário (1º bloco), F-AA-2: "indicadores devem ser 100% custom, com
  preset de indicadores padrões para cada negócio". Mais "Plano agora, código depois (Recomendado)" e "Passar o Odoo
  na régua inteira" (D-2026-12-22-LIDER-DE-MERCADO). Cobre o nó e este BRIEF. **Não há `executa`.**
- **Insumos existentes:** `docs/adr/PRE-ADR-GERENCIAL.md` §3.3 e §10 (Accepted, F-GE-3 (a); emenda de 22/12: o
  indicador combina módulos e o B1 sai por este nó); nó `RB-CONTABIL`;
  `docs/adr/ADR-ANALYTICS-DEFS-write-unblock.md` (F-AD0 (c), F-AD5 (b)); `BE-INCR-KIT-SETOR-brief.md`; o código da
  tabela abaixo.
- **Nós vizinhos:** consome `KIT-SETOR` (conjunto por negócio). É consumido por `RB-CONTABIL` (o cadastro neutro, B1, nasce
  aqui no IC-PR-2), `ALERTAS-ASSINATURAS` (porta `IndicatorSource`, AA-PR-6 a 8) e pelo duto de `EXPORT-RELATORIOS` (um tipo novo).

### O que existe hoje (lido nesta sessão)

Graus: **V** verificado no arquivo · **I** inferido · **A** assumido. Caminhos a partir de `server/src/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| E1 | Construtor do CRM: 6 fontes fixas, até 2 junções, 10 filtros, 2 dimensões, 4 medidas (`count`, `sum`, `avg`), 500 linhas de resposta. `kind` aceita `kpi` | `features/crm/dtos/CrmReportDto.ts:13,92-99,143` | V |
| E2 | A definição salva é `CrmReportDefinition` (`crm_report_definitions`): por `userId`, sem unidade, sem chave, sem `domain`, com `deletedAt` | `prisma/schema.prisma:144-159` | V |
| E3 | O executor do CRM lê as linhas para a memória e para em 20 mil (`CRM_REPORT_ROW_CAP`), com 422 `REPORT_TOO_LARGE` | `features/crm/services/CrmReportService.ts:37,120` | V |
| E4 | `features/analytics`: 9.016 linhas fora de teste. Os presets declaram 26 blocos (`SalesModule` 14, `ExpensesModule` 5, `SalesItemsMixed` 7); 5 são blocos de KPI (`revenueKpis`, `productCostKpis`, `profitKpis`, `cashflowKpis`, `costKpis`). `CustomerModule` cita analytics só em comentário | `features/dynamicTables/domain/presets/modules/finance/*.ts`; `people/CustomerModule.ts:50` | V |
| E5 | Ponto de KPI: `{ name, value }`. `name` é texto de tela em português; `value` é ponto flutuante; sem chave e sem unidade. Só `revenueKpis` devolve 17 pontos | `features/analytics/domain/core/ProcessorRegistry.ts:26-34`; `domain/kpis/revenue/RevenueKpiProcessor.ts:519-628` | V |
| E6 | O `analytics` lê a tabela inteira a cada cálculo (10 chamadas a `getAllTableData`) e usa `user.timeZone \|\| 'UTC'` | `features/analytics/services/AnalyticsResolver.ts:116-720,337`; `AnalyticsService.ts:104` | V |
| E7 | `analyticsDefinitions` é tabela **de sistema** do motor (DynamicTable), com `pipeline` em JSON. Escrita responde 403 a todos, por decisão (F-AD0 (c)). Busca por `analytics/definitions` e `analyticsDefinitions` em `my-app/`: nenhuma ocorrência | `features/dynamicTables/domain/presets/systems/CoreSystemPreset.ts:44-72`; `features/dynamicTables/policies/DynamicTablePolicy.ts:29-45`; `routes/analyticsDefinitions.ts:11-14` | V |
| E8 | O `analytics` tem avaliador de expressão numérica (`+ − × ÷`, parênteses, variáveis), usado por 3 processadores. Só o código de preset escreve a expressão; não há tela | `features/analytics/domain/core/engine/ExpressionEvaluator.ts:1-10` | V |
| E9 | Número contábil pronto em serviço: vencidos por faixa (`a_vencer`, `d1_30`, `d31_60`, `d61_90`, `d90_plus`), em centavos, com permissão por tipo; caixa projetado dia a dia por 90 dias, em centavos | `features/accounting/services/AgingReportService.ts:23,236-243`; `CashForecastReportService.ts:23,182-203` | V |
| E10 | O razão **já agrega no banco** por conta e janela de datas (`groupBy` em `posting`, com `accountingScopeWhere`) | `features/accounting/repositories/PostingRepository.ts:59-91` | V |
| E11 | O motor de tabelas não soma no banco. Lê tudo (`findAllDataByTableId`) ou em lotes de 1.000 (`findDataBatchStreamByTableId`) | `features/dynamicTables/repositories/DynamicTableRepository.ts:169,176`; `services/DynamicTableService.ts:660-668` | V |
| E12 | Campo de tabela dinâmica não tem identificador: a identidade é `name`, que também é a chave do dado gravado | `features/dynamicTables/models/DynamicTable.model.ts:25-47` | V |
| E13 | Kits de setor no código: `beautySalon` ("Salão de beleza") e `aestheticClinic` ("Clínica estética"), 6 versões cada. Versão publicada não se edita; a seguinte é `kit.v7.ts`. A instalação é por unidade (`KitInstallation.unitId`, `kitVersion`) | `features/sectorKits/domain/registry.ts`; `domain/kits/beautySalon/kit.v6.ts:10-19`; `prisma/schema.prisma:1657-1670` | V |
| E14 | O DTO do kit é `.strict()`: bloco novo exige mudar o DTO. Blocos opcionais já usam `.default([])` | `features/sectorKits/dtos/SectorKitDto.ts:85-97` | V |
| E15 | Painel: `DashboardLayout` é por usuário, `config.positions[].widgetConfig` é `z.any()`. A grade tem o tipo `kpi` ("KPIs do motor de Analytics") | `features/dashboardLayout/dtos/DashboardLayoutDto.ts:13-31`; `my-app/components/widgets/dashboard-grid/dashboard-grid.config.ts:8` | V |
| E16 | Funcionário não alcança `analytics`, `crm`, `dashboard`, `dashboard-layout` nem `accounting`: famílias "só dono" | `middleware/tenantMemberGate.ts:63-76` | V |
| E17 | Plano de contas canônico tem `1.1.1` Disponível, `1.1.2.02` A Receber Cartão, `2.1.1.01` Pacotes Pré-pagos, `3.1`, `3.2`, `3.3`, `3.4`, `4.1`, `4.2`, `4.7` | `features/accounting/fixtures/ChartOfAccountsFixture.ts` | V |
| E19 | A tabela de vendas é do dono (não é de sistema), nasce com `internalName = 'sales'`, e tem `unitId` (relação, obrigatório), `date` (data) e `status` com `Draft`, `Finalized`, `Cancelled`, `Returned`. A agenda também tem `unitId` | `features/dynamicTables/domain/presets/modules/finance/SalesModule.ts:20-32`; `domain/presets/fields/**/RelationPresets.ts:16-23`, `SelectPresets.ts:32-38`, `DatePresets.ts:13-19`; `services/DynamicTableService.ts:469`; `modules/planning/AppointmentsModule.ts` | V |
| E20 | O `unitId` gravado na venda **é** a unidade do escopo contábil: a ponte da venda lê `data.unitId` e lança com ele | `features/accounting/services/bridges/SaleSalesAccountingBridge.ts:69,107` | V |
| E21 | Lançamentos da venda: `sale.finalized` (receita, um por venda, na `date` da venda como escrita), `sale.returned` (débito em `3.2` pelo total da venda, no dia da devolução), `sale.package.sold` (pacote contra o passivo, **sem receita**). Venda só de pacote **não** gera `sale.finalized`. Todos usam `sourceId` = id da venda | `features/accounting/domain/mappers/SaleFinalizedMapper.ts:21`, `SaleReturnedMapper.ts:20-23,58`, `SalePackageSoldMapper.ts:20`; `services/bridges/SaleSalesAccountingBridge.ts:62-66,91-102`; `SaleReversalBridge.ts:135-168` | V |
| E22 | Cancelar a venda **estorna** o `sale.finalized`: o original passa a `Reversed` e nasce um lançamento de estorno na data do estorno. O lançamento é único por `(userId, unitId, sourceType, sourceId)` | `services/bridges/SaleReversalBridge.ts:78-93`; `prisma/schema.prisma:844,852,874` | V |
| E18 | O cadastro neutro `features/reports` (B1 do PRE-ADR) **não existe**: sem BRIEF, sem código; o `RB-CONTABIL` é o último dos três BRIEFs do gerencial | `docs/plano/nos/RB-CONTABIL.md` (frontmatter) | V |

### Os caminhos de indicador de hoje e o destino de cada peça

| Caminho | Peça | Destino |
|---|---|---|
| 1. Construtor do CRM | forma do `spec` (filtro, medida `count`/`sum`/`avg`) | **reusa**: a medida do indicador usa os mesmos nomes de operador e de função |
| | tabela `crm_report_definitions` | **reusa**: é o cadastro único; ganha colunas (IC-PR-2) |
| | executor em memória, teto de 20 mil | **reusa** só para fonte do CRM e de tabela do usuário, lendo em lotes (IC-PR-3) |
| | `kind: 'kpi'` | **fica** como visualização de relatório dentro do CRM; não vai a painel, alerta nem arquivo |
| | `crmReportTemplates.ts` (5 modelos) | **fica**; não são indicadores |
| 2. `features/analytics` | `AnalyticsConfiguration.key` e os 26 blocos dos presets | **ficam** na tela de análises financeiras (gráficos); não são fonte de cartão, alerta nem arquivo |
| | os 5 blocos de KPI (E4, E5) | **ficam** na tela de análises; nenhum ponto novo. Retirada ponto a ponto é fork na caixa (`L-20261222-184618-e739`) |
| | `TemplateRegistry`, `ProcessorRegistry`, `ChartPreset` | **ficam** como motor de gráfico; o indicador não registra processador |
| | `ExpressionEvaluator` (E8) | **não se reusa**: o indicador não aceita expressão escrita (F fora de escopo) |
| | `analyticsDefinitions` e as 4 rotas | **ficam congeladas** (F-AD0 (c)); o cadastro novo não escreve nelas |
| | tipo `kpi` da grade do painel (E15) | **fica** para cartão que já existe; o seletor passa a oferecer só `indicator` (IC-PR-7) |
| 3. Número contábil em serviço | `AgingReportService`, `CashForecastReportService` | **viram fonte** do catálogo fechado (IC-PR-1); o serviço não muda |
| | `PostingRepository.groupByAccount` | **vira fonte** `ledgerPostings` na forma de indicador (IC-PR-1) |

**Regra de convivência (uma frase):** número único que vai a cartão do painel, alerta ou arquivo agendado nasce **só**
do cadastro de indicadores; o `analytics` continua desenhando gráfico na tela de análises e não ganha indicador novo.

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão)

**Dúvida:** (1) indicador de fábrica que o usuário mudou: a atualização sobrescreve? (2) apagar indicador em uso;
(3) o que vem pronto e que campos a definição tem; (4) quem não lê a fonte vê o cartão?
**Fonte:** (1) e (4) decisão nossa já existente (kit: "nunca sobrescreve"; gate "só dono"), o ERP entra como
comparação. (2) e (3) ERPNext, porque o Odoo não responde: no Community o indicador é campo fixo do `digest`
(`kpi_*`), sem cadastro que o usuário edite.
**Regra adotada (D-2026-12-03-ODOO, fonte ERPNext):**
- (2) Indicador ligado a um painel não é apagado: o framework recusa e mostra quem usa (bloqueio genérico do
  framework; o alcance em linha de tabela-filha é `inferido`). Adotado: 409 com a lista de quem usa.
- (3) Campos do `Number Card`: tipo de fonte (documento, relatório ou método), função (contar, somar, média, mínimo,
  máximo), campo agregado, filtros em JSON, moeda, e comparação percentual com o intervalo anterior (dia, semana, mês,
  ano). Quando o valor anterior é zero, a comparação **não é mostrada**. Não há meta nem razão entre duas medidas.
- (4) O cartão só aparece para quem lê o documento ou o relatório de origem (`has_permission`).
**Sem resposta:** nenhuma que mude o desenho.
**Contexto (não é regra):** o ERPNext traz 47 `Number Card` de fábrica (contas: 4; vendas: 7; compras: 7; CRM: 4;
estoque, projetos, qualidade e produção o resto). O `digest` do Odoo compara três janelas fixas (24 h, 7 dias, 30
dias) com a janela anterior e devolve 0% quando um dos lados é zero. Os painéis do Odoo (`spreadsheet_dashboard_*`)
são registros de dados sem `noupdate`: a atualização do módulo recarrega o registro (`inferido`).
**Opções configuráveis:** `show_percentage_stats` (padrão ligado), `stats_time_interval` (padrão `Daily`),
`is_public` (padrão desligado).
**Onde vi:** `frappe/frappe@1e59ebb` (version-16) — `frappe/desk/doctype/number_card/number_card.json`,
`number_card.py` (`validate`, `has_permission`, `get_percentage_difference`), `number_card_link.json`,
`dashboard.json`, `frappe/model/delete_doc.py` (`check_if_doc_is_linked`); `frappe/erpnext@d227589` (árvore
`*/number_card/*.json`); `odoo/odoo@b90af5a` (20.0) — `addons/digest/models/digest.py` (`_compute_timeframes`,
`_get_margin_value`, `_raise_if_not_member_of`), `addons/spreadsheet_dashboard_account/data/dashboards.xml`.
**Busca negativa:** Odoo, `arvore` com `digest|spreadsheet_dashboard` em `models|data`: 28 de 52.478 caminhos, nenhum
modelo de indicador definido pelo usuário.
**Configurações e ligações varridas:** `number_card.json` (todos os campos), `number_card.py` (inteiro por `grep` de
métodos); `digest.py` (campos e métodos citados). `res_config_settings` do `digest`: não varri.
**Não olhei:** tela de edição de planilha do Odoo (Enterprise); `Dashboard Chart`; como o Frappe sincroniza cartão
`is_standard` na atualização do app.
**No Luminaris:** (1) vale a regra do kit: o que o dono mudou não é trocado. (2) 409 `INDICATOR_IN_USE`. (3) adotamos
função, filtro e comparação com o período anterior; **acrescentamos** meta, razão e período relativo, que o roteiro
pede. Comparação com anterior zero: não mostra percentual. (4) permissão conferida por fonte, na execução.
Status dos quatro pontos: `RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext` (2, 3) e decisão nossa (1, 4).

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **Indicador é uma linha do cadastro neutro**, com `kind = 'indicator'` e `domain = 'indicators'`. Não nasce tabela
   de indicador. As colunas novas saem em IC-PR-2 (F-IC-1 (a), escolha da coordenação em 22/12: rotina de plano, porque o
   F-GE-3 (a) do dono já escolheu o cadastro neutro; o `RB-CONTABIL` começa no B2).
2. **Indicador de fábrica mora no código do kit**, não em linha gravada. A unidade enxerga o conjunto da versão de kit
   que ela tem instalada (E13). Mudar um indicador de fábrica grava uma linha do dono com a mesma chave
   (`originKey`), que passa a valer no lugar. Tirar um de fábrica grava uma linha `HIDDEN`. Efeito: a atualização do kit
   **não grava nada** em indicador; logo não há passo que caia no meio nem item novo no classificador do kit.
3. **Chave estável.** De fábrica: `fab.<nome>`, escrita no kit, nunca reusada para outro significado. Do dono:
   `ind.<cuid>`, gerada pelo servidor, imutável. Nome de tela muda à vontade; a chave não.
4. **Catálogo fechado de fontes**, em código. Cada fonte declara o que pode ser medida e filtro, a permissão e se é por
   unidade. Sem SQL, sem expressão escrita, sem junção.
5. **Fórmula tem forma fixa:** `(até 3 medidas somadas ou subtraídas) [÷ (até 3 medidas somadas ou subtraídas)]`.
   Cobre ticket médio e margem. Multiplicação, constante e parênteses livres não existem.
6. **Número contábil sai do razão.** Receita, despesa, resultado e saldo de fábrica leem `ledgerPostings`. Nenhum
   indicador de fábrica lê valor de venda em tabela dinâmica (o defeito `L-20261222-123137-b4cf` não chega aqui).
7. **Unidades de medida e escala do inteiro:** `MONEY` centavos de real · `COUNT` inteiro · `QUANTITY` milésimos ·
   `PERCENT` centésimos de ponto percentual (12,34% = 1234) · `DAYS` inteiro. O valor é sempre `bigint`.
8. **O dia é o do escopo** (`scopeToday`, `America/Sao_Paulo`). Nunca o fuso do cabeçalho HTTP nem UTC.
9. **Unidade da fonte.** Razão, títulos e caixa previsto são por unidade. Tabela que tem o campo de relação `unitId`
   (vendas e agenda têm, E19) é **sempre** filtrada pela unidade lida. Fonte sem esse campo (CRM, tabela do dono sem
   `unitId`) vale para a conta inteira, e o cartão mostra "conta inteira".
10. **Tabela do usuário:** leitura em lotes de 1.000, teto de 20.000 linhas **lidas** (o do construtor, E3). Passou:
    `unavailable: 'too_many_rows'`, nunca número parcial. Soma no banco para tabela dinâmica vai à caixa.
11. **Dinheiro em tabela dinâmica** é ponto flutuante em JSON. Cada valor vira centavos pelo conversor exato
    (`lib/decimalMoney.ts`) antes de somar. Valor que não converte conta em `skippedRows` e o cartão avisa.
12. **Moeda:** contabilidade é sempre real. Fonte do CRM com par de moeda declarado soma só as linhas em `BRL`; as
    outras contam em `otherCurrencyRows`. Sem conversão por câmbio. Tabela do usuário sem par: tratada como real (A).
13. **Sem dado não é zero.** Soma e contagem sobre zero linhas devolvem `0` com `empty: true`. Média, razão com
    denominador zero e fonte ilegível devolvem `unavailable`. Alerta não dispara com `unavailable`.
14. **Meta é opcional:** um valor e um sentido (`HIGHER_IS_BETTER` ou `LOWER_IS_BETTER`). Serve à cor do cartão e ao
    "% da meta". Não dispara nada: quem dispara é o alerta.
15. **Família `/api/indicators` nasce "só dono"** em `tenantMemberGate.ts`. Nada abre para funcionário.
16. **Escolha do dono fica fora de `AccountingScopeSettings`** (base da leva): tudo aqui mora na tabela do cadastro.
17. **Cartão repetido:** o painel aceita o mesmo indicador uma vez por painel; a tela recusa o segundo com aviso. O
    servidor não confere (o painel é preferência do usuário, `widgetConfig` livre, E15).
18. **O painel de 12 cartões faz uma chamada só** (`POST /api/indicators/values`), e o servidor lê cada fonte uma vez
    por janela de datas distinta.
19. **Trilha:** 5 eventos `indicators.definition.*` (`created`, `updated`, `copied`, `deleted`, `restored`), sem valor
    de indicador no registro. Entram na allowlist do `auditCanonical.ts` no mesmo PR da rota.
20. **`CrmReportDefinition` com `kind: 'kpi'` não é convertido.** Fica onde está.

**Mistura de módulos (F-IC-2 (a), dono, 22/12: "Pode misturar")**

21. **Mesma unidade nos dois lados.** Indicador com ao menos um termo por unidade só aceita termo de "conta inteira"
    se a conta tiver **uma** unidade ativa. Com duas ou mais: o editor recusa ao salvar (400
    `INDICATOR_UNIT_MISMATCH`) e a leitura devolve `unavailable: 'unit_mismatch'` (a conta pode ganhar a 2ª loja depois).
22. **Mesmo período.** O indicador tem **um** período, e todo termo o usa. Termo de movimento (razão `MOVEMENT`, tabela
    ou CRM com campo de data) soma a janela. Termo de posição (razão `BALANCE`, a receber, a pagar, tabela sem campo de
    data) é lido **no dia da leitura**. Os dois só se combinam quando a janela termina no dia da leitura (`TODAY`,
    `MONTH_TO_DATE`, `YEAR_TO_DATE`): é a combinação declarada ("a receber hoje ÷ receita do mês até hoje"). Qualquer
    outra dá 400 `INDICATOR_PERIOD_MISMATCH`. Com termo de a receber ou a pagar, `compare` tem de ser `NONE` (não há
    vencidos de data passada). `cashForecast` nunca se combina com outra fonte.
23. **Base de data declarada.** O razão conta pela data do lançamento; a tabela, pelo campo de data escolhido no termo.
    O editor mostra a base sob cada termo; quando as bases diferem, o cartão traz a nota "datas de bases diferentes" e
    a dica lista cada uma.
24. **Permissão por termo, tudo ou nada.** O leitor confere a permissão de **todos** os termos antes de ler qualquer
    fonte. Faltou uma: `unavailable: 'permission_denied'`, sem valor, sem anterior e sem prévia de nenhum termo.
25. **Ticket médio sai todo do razão**, da fonte `salesLedger` (medida de vendas, E21 e E22), para valor e contagem
    terem a mesma data, a mesma loja e a mesma devolução. Vale para a fábrica e aparece no editor do dono pelo nome.
    - **Venda válida:** lançamento `sale.finalized` em `Posted` ou `Reconciled`, com data na janela.
    - **Devolução válida:** lançamento `sale.returned` em `Posted` ou `Reconciled`, com data na janela, cujo
      `sourceId` tem venda válida (em qualquer data). Devolução de venda só de pacote não tem e fica fora.
    - **Valor** (`NET_SALES_REVENUE`): crédito menos débito em `3.1` e `3.3` das vendas válidas, menos o débito em
      `3.2` das devoluções válidas. Lançamento manual em `3.x`, estorno e qualquer outro `sourceType` não entram.
    - **Contagem** (`NET_SALES_COUNT`): vendas válidas menos devoluções válidas **que zeram a venda** (o `3.2`
      acumulado da venda, até o fim da janela, é maior ou igual à receita dela). Devolução parcial abate o valor e
      não tira a venda da contagem. Hoje toda devolução é pelo total.
    - **Cancelada:** o `sale.finalized` fica `Reversed` e sai do valor e da contagem do mês de origem; o estorno tem
      outro `sourceType` e não entra. O ticket trata a venda cancelada como se não tivesse existido.
    - **Pacote:** a venda do pacote (`sale.package.sold`) fica fora sozinha, do valor e da contagem. O serviço
      prestado depois é uma venda de serviço, paga com o saldo, e entra pelo `sale.finalized` dela
      (`RegisterPaymentService.ts:62-73`; `SaleSettlementBridge.ts:91-96`).
    - **Contagem zero ou negativa** (mês com mais devolução que venda): `unavailable: 'division_by_zero'`.
    - **Venda com produto e serviço** (BRIEF `BE-INCR-VENDA-MISTA`, `dev/brief-venda-mista`): segue um `sale.finalized`
      por venda; conta uma vez.
    A fábrica não aponta tabela de preset: `preset:` não existe e nenhuma tabela de sistema é aberta.

## Checklist numerado (um commit por item, id no título)

### IC-PR-0 — contrato (só DTO e funções puras)

- **IC-1. `IndicatorDto.ts`** em `features/reports/dtos/`: `IndicatorSpecSchema`, unidades, períodos, comparação,
  meta, motivos de `unavailable`. Snapshot de shape.
- **IC-2. `resolveIndicatorPeriod(regra, dia)`** → `{ from, to }` ou `{ asOf }`, e `previousPeriod(regra, dia, modo)`.
  Só conta de calendário sobre `YYYY-MM-DD`; sem `Date` no meio; dia 29, 30 e 31 recuam para o último dia do mês.
- **IC-3. `combine(termos, valores)`**: soma com sinal e divisão em `bigint`, com a escala de saída da unidade;
  arredondamento meio para cima, declarado; divisor zero → `division_by_zero`.
- **IC-4. `compare(atual, anterior)`** → variação em centésimos de ponto percentual, ou `null` quando o anterior é zero.
- **IC-5. Porta `IndicatorSource`** (tipo, sem implementação), igual à do BRIEF dos alertas mais os campos opcionais.
- **IC-37. Regras de mistura no DTO** (escolha 22): classe de cada termo (movimento, posição, previsão), a tabela de
  combinações aceitas e os dois 400. Função pura `termDateBasis(termo)` para a tela (escolha 23).

### IC-PR-1 — fontes contábeis, conjunto comum e a porta viva (**solta o alerta**)

- **IC-6. `IndicatorSourceRegistry`**: registro em código; cada fonte declara medidas, filtros, permissão, `unitScoped`.
- **IC-7. Fonte `ledgerPostings`** (forma de indicador): contas por lista ou prefixo, tipo `MOVEMENT` (janela) ou
  `BALANCE` (até a data), sinal pela natureza da conta. Lê `groupByAccount` (E10). Permissão `canRead`.
- **IC-8. Fontes `receivables` e `payables`**: medida `OVERDUE_OPEN` (soma das faixas `d1_30` a `d90_plus`) e
  `OPEN_TOTAL`, na data. Leem `AgingReportService.aging`, que já confere `canReadReceivable`/`canReadPayable`.
- **IC-9. Fonte `cashForecast`**: medida `MIN_PROJECTED_BALANCE` nos próximos N dias (1 a 90). Lê `forecast`.
- **IC-41. Fonte `salesLedger`** (escolha 25): medidas `NET_SALES_REVENUE` e `NET_SALES_COUNT`. Repositório de leitura
  novo (`SalesLedgerIndicatorRepository`), que agrega no banco por `sourceType`, estado e janela. Permissão `canRead`.
- **IC-10. Conjunto comum de fábrica** em código (`features/reports/domain/factoryIndicators.ts`): os 13 da tabela de
  presets marcados "comum", com o ticket médio. Teste: toda conta citada existe no plano canônico e toda chave é única.
- **IC-11. `IndicatorReader`** implementa `IndicatorSource`: `list(scope)` e `read(scope, chave, dia)`. Resolve a
  chave (linha do dono vence a de fábrica; neste PR só há fábrica), confere a unidade, confere a permissão de cada
  fonte **antes de ler qualquer uma** (escolha 24), lê, combina. Todo erro esperado vira `unavailable` com motivo;
  erro inesperado sobe.
- **IC-12. Fábrica:** `getIndicatorSource()` na `factory.ts`. Sem rota, sem tabela, sem migration.

### IC-PR-2 — cadastro (colunas, serviço, sem rota)

- **IC-13. Migration aditiva** em `crm_report_definitions`: `domain` (padrão `'crm'`), `unitId` (nulo), `key`,
  `originKey`, `originHash`, `state` (padrão `'ACTIVE'`), `version` (padrão 0), `visibility` (padrão `'PRIVATE'`).
  Índice único parcial `(userId, key) WHERE deletedAt IS NULL AND key IS NOT NULL`. Linha antiga fica `domain = 'crm'`.
- **IC-14. `features/reports`**: model, `ReportDefinitionRepository`, policy. O `CrmReportService` passa a usar o
  repositório neutro filtrando `domain = 'crm'`; **os testes de hoje do construtor passam sem edição**.
- **IC-15. `IndicatorDefinitionService`**: criar, editar (com `version`), copiar, apagar, tirar de fábrica, restaurar a
  de fábrica. Limite de 100 indicadores do dono por conta, contado na mesma instrução do `INSERT`.
- **IC-16. Uso:** porta `IndicatorUsagePort` (quem usa a chave). Apagar e tirar conferem o uso **na mesma transação**
  da escrita; em uso → 409 `INDICATOR_IN_USE` com a lista. Restaurar a de fábrica nunca é bloqueado.
- **IC-17. `IndicatorReader` passa a ler as linhas do dono** (vence a de fábrica; `HIDDEN` some de `list`).

### IC-PR-3 — fontes do CRM e de tabela do usuário

- **IC-18. Fonte `crm:<fonte>`**: as 6 de E1; medida `count`, `sum`, `avg`; até 10 filtros; campo de data para o
  período. Reusa a validação de campo do construtor.
- **IC-19. Fonte `table:<tableId>`**: qualquer tabela do dono que não seja de sistema. Campos lidos do schema na hora.
  Medida sobre campo `number`; período sobre campo `date`/`datetime` ou `_createdAt`.
- **IC-20. Leitor em lotes** com teto de 20.000 linhas lidas, conversão exata de dinheiro, `skippedRows` e
  `otherCurrencyRows`.
- **IC-21. Campo ou tabela que sumiu:** `unavailable: 'field_gone'` ou `'source_gone'`. A definição não é apagada.
- **IC-38. Unidade na tabela** (escolhas 9 e 21): filtro automático por `unitId` quando o campo existe; contagem de
  unidades ativas da conta; `unit_mismatch` na leitura e 400 `INDICATOR_UNIT_MISMATCH` ao salvar.

### IC-PR-4 — conjunto por negócio no kit

- **IC-22. Bloco `indicators`** no DTO do kit (`.default([])`), com refinamento: conta citada existe no plano do kit;
  chave única; chave publicada nunca muda de unidade de medida.
- **IC-23. `kit.v7.ts`** de `beautySalon` e de `aestheticClinic`: os indicadores do setor e a ordem do painel inicial.
  `published.json` atualizado. Nenhum outro conteúdo muda.
- **IC-24. Resolução por unidade:** `IndicatorReader` usa `comum + kit(unidade).indicators`. Unidade sem kit: só o comum.
- **IC-25. "A de fábrica mudou":** `originHash` diferente do hash atual da de fábrica → `list` devolve
  `factoryChanged: true`. Nada é trocado sozinho.

### IC-PR-5 — rotas

- **IC-26. Rotas** `/api/indicators` (lista, cria, lê, edita, apaga, copia, restaura), `/api/indicators/sources`,
  `/api/indicators/preview` e `/api/indicators/values` (lote de até 24 chaves). OpenAPI (+10 caminhos) e contagem.
- **IC-27. Gate:** família `indicators` "só dono" em `tenantMemberGate.ts`, com a linha no teste de inventário.
- **IC-28. Trilha** (escolha 19) e códigos de erro: negócio é 400, 403, 404 ou 409; nunca 401.

### IC-PR-6 — tela de indicadores

- **IC-29. Lista** em `/dashboard/indicators`: nome, fonte, período, valor de hoje, selo "de fábrica", "mudado por
  você", "a de fábrica mudou", "em uso por N".
- **IC-30. Editor** em passos: fonte → medida e filtro → período e comparação → unidade e meta → prévia com o número.
  Sob cada termo, a base de data e o alcance ("desta unidade" ou "conta inteira"); aviso antes de salvar quando a
  mistura não fecha em unidade ou em período (escolhas 21 a 23).
- **IC-31. Estados:** vazio, carregando, erro com "tentar de novo", sem permissão; 375 px; só teclado; pt e en.

### IC-PR-7 — cartão no painel

- **IC-32. Widget `indicator`** na grade: valor formatado pela unidade, variação, meta, selo "conta inteira", e os
  estados "sem movimento", "indisponível: motivo" e "indicador apagado — remover".
- **IC-33. Seletor de cartão** oferece só indicadores; o tipo `kpi` antigo segue renderizando o que já existe.
- **IC-34. Painel inicial:** conta sem painel recebe os cartões da ordem do kit da unidade ativa.

### IC-PR-8 — arquivo do painel de indicadores (depois de `EXPORT-RELATORIOS` e `ALERTAS-ASSINATURAS` na `main`)

- **IC-35. Tipo `EXPORT_INDICATOR_PANEL`** no duto: parâmetro `indicatorKeys` (1 a 24); uma linha por indicador
  (`key`, `name`, `unit`, `valueMinor`, `previousMinor`, `changeBp`, `targetMinor`, `status`). Indisponível sai como
  linha com `status`, nunca como zero.
- **IC-36. Modo de período `AS_OF`** para o tipo, na tabela do agendamento (mudança no BRIEF vizinho, ver lista).

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** uma unidade com R$ 1.000,00 a crédito em `3.1` e R$ 200,00 a débito em `3.2` no mês, **quando** se lê
   `fab.receita_liquida_mes` no dia 15, **então** a resposta é `{ valueMinor: 80000n, unit: 'MONEY' }` —
   *Verificação:* `integration` (`indicatorReader.integration.test.ts`).
2. **Dado** dois títulos a receber vencidos de R$ 300,00 e um a vencer de R$ 500,00, **quando** se lê
   `fab.receber_vencido`, **então** o valor é `60000n` e bate com a soma das faixas vencidas do relatório de vencidos
   na mesma data — *Verificação:* `integration`.
3. **Dado** caixa projetado com menor saldo de −R$ 150,00 no dia 12 dos próximos 30, **quando** se lê
   `fab.menor_saldo_previsto_30d`, **então** o valor é `-15000n` — *Verificação:* `integration`.
4. **Dado** receita de R$ 1.000,00 e despesa de R$ 750,00 no mês, **quando** se lê `fab.margem_mes`, **então** o valor
   é `2500n` com `unit: 'PERCENT'` — *Verificação:* `unit` (`combine.test.ts`) e `integration`.
5. **Dado** o dia `2027-03-31` e a regra `MONTH_TO_DATE` com comparação `PREVIOUS_PERIOD`, **quando** se resolve o
   período, **então** o atual é 01/03 a 31/03 e o anterior é 01/02 a 28/02 — *Verificação:* `unit`
   (`resolveIndicatorPeriod.test.ts`).
6. **Dado** o relógio do servidor em `2027-01-01T01:30Z`, **quando** se lê um indicador `TODAY`, **então** o dia usado
   é `2026-12-31` (fuso do escopo) — *Verificação:* `unit` com relógio fixo.
7. **Dado** o dono com um indicador criado sobre a tabela dele "Reclamações", contando linhas com `status = aberta`,
   **quando** ele pede o valor, **então** recebe a contagem exata e `scope: 'account'` — *Verificação:* `integration`.
8. **Dado** uma unidade com o kit do salão v7, **quando** se chama `list`, **então** vêm os indicadores comuns mais os
   do salão, cada um com `key`, `unit` e `factory: true`; **e** uma unidade com o kit da clínica recebe os da clínica —
   *Verificação:* `integration`.
9. **Dado** o dono que mudou o período de `fab.receita_servicos_mes`, **quando** o kit publica nova versão com outro
   texto para essa chave e a unidade é atualizada, **então** `read` continua devolvendo a versão do dono, `list` traz
   `factoryChanged: true` e nenhuma linha do cadastro foi escrita pela atualização — *Verificação:* `integration`.
10. **Dado** o dono que restaura a de fábrica, **quando** lê de novo, **então** vale a definição do kit e a linha dele
    tem `deletedAt` — *Verificação:* `integration`.
11. **Dado** um painel com 12 cartões, **quando** a tela abre, **então** faz uma chamada a `/api/indicators/values` e
    cada cartão mostra valor, variação e unidade — *Verificação:* `component` (vitest) e `e2e` do build de produção.
12. **Dado** um indicador com meta de R$ 10.000,00 `HIGHER_IS_BETTER` e valor de R$ 7.500,00, **quando** o cartão
    renderiza, **então** mostra "75% da meta" — *Verificação:* `component`.
13. **Dado** o alerta do BRIEF vizinho apontando para `fab.pagar_vencido`, **quando** `evaluateDue` roda, **então** lê
    pela porta `IndicatorSource` e recebe `{ valueMinor, unit: 'MONEY' }` — *Verificação:* `integration` com a porta
    real e o alerta em dublê (`indicatorSourcePort.integration.test.ts`).
14. **Dado** `EXPORT_INDICATOR_PANEL` com 3 chaves, uma delas indisponível, **quando** o arquivo é gerado, **então**
    tem 3 linhas e a indisponível traz `status` com o motivo e `valueMinor` vazio — *Verificação:* `integration`.

**Negativos e bordas**

15. **Dado** um usuário sem `canReadPayable`, **quando** lê `fab.pagar_vencido`, **então** a porta devolve
    `{ unavailable: 'permission_denied' }` e a rota de valores devolve 200 com esse cartão indisponível, sem número —
    *Verificação:* `integration`.
16. **Dado** um indicador que divide por uma medida que vale zero, **quando** é lido, **então** devolve
    `{ unavailable: 'division_by_zero' }`, nunca `0` nem `Infinity` — *Verificação:* `unit`.
17. **Dado** um mês sem nenhum lançamento em `3.1`, **quando** se lê `fab.receita_servicos_mes`, **então** vem
    `{ valueMinor: 0n, empty: true }`; **e** um indicador de média sobre zero linhas devolve
    `{ unavailable: 'no_data' }` — *Verificação:* `integration`.
18. **Dado** uma tabela do dono com 20.001 linhas, **quando** se lê um indicador sobre ela, **então** vem
    `{ unavailable: 'too_many_rows' }` e nenhuma soma parcial; com 20.000, vem o valor — *Verificação:* `integration`.
19. **Dado** um indicador sobre o campo `valor` de uma tabela, **quando** o dono renomeia ou apaga o campo, **então** a
    leitura devolve `{ unavailable: 'field_gone' }`, a definição continua no cadastro e a tela mostra "o campo não
    existe mais: edite o indicador" — *Verificação:* `integration` e `component`.
20. **Dado** um indicador do dono usado por um alerta, **quando** ele tenta apagar, **então** recebe 409
    `INDICATOR_IN_USE` com o nome do alerta e a linha segue sem `deletedAt` — *Verificação:* `integration`.
21. **Dado** dois pedidos ao mesmo tempo, um apagando o indicador e outro registrando uso dele, **quando** os dois
    terminam, **então** ou o apagar recebeu 409, ou o uso foi recusado; nunca os dois com sucesso — *Verificação:*
    `integration` com as duas chamadas em `Promise.all`.
22. **Dado** duas abas editando o mesmo indicador na `version` 3, **quando** a segunda salva, **então** recebe 409
    `INDICATOR_VERSION_CONFLICT` e a tela oferece recarregar — *Verificação:* `integration` e `component`.
23. **Dado** um indicador do dono já apagado, **quando** chega o mesmo `DELETE` de novo, **então** a resposta é 404 e
    nenhuma linha muda; **e** o mesmo `POST` de criação duas vezes cria dois indicadores com chaves diferentes (não há
    chave de repetição na casa) — *Verificação:* `integration`.
24. **Dado** a conta com 100 indicadores próprios, **quando** cria o 101º, **então** recebe 409 `INDICATOR_LIMIT` —
    *Verificação:* `integration` (duas criações simultâneas no 100º: uma só passa).
25. **Dado** uma definição com fonte fora do catálogo, expressão escrita, quarto termo na soma ou chave `fab.*`
    enviada pelo cliente, **quando** chega, **então** a resposta é 400 — *Verificação:* `unit` (DTO).
26. **Dado** um funcionário com sessão válida, **quando** chama qualquer rota de `/api/indicators`, **então** recebe
    403 do gate e a sessão continua — *Verificação:* `integration` (inventário do `tenantMemberGate`).
27. **Dado** a unidade com contador ativo, **quando** o dono cria ou edita um indicador, **então** recebe 200 e nenhuma
    proposta é aberta (nada passa por `AccountingScopeSettings`) — *Verificação:* `integration`.
28. **Dado** um indicador `unitScoped` e um pedido para a unidade B por quem só tem a unidade A, **quando** lê,
    **então** recebe `{ unavailable: 'unit_unavailable' }` e nenhum número de B — *Verificação:* `integration`.
29. **Dado** oportunidades em `BRL` e em `USD`, **quando** se lê um indicador de soma em dinheiro sobre elas, **então**
    o valor soma só as de `BRL` e `otherCurrencyRows` traz a contagem das outras — *Verificação:* `integration`.
30. **Dado** a migration de IC-13 aplicada sobre banco com relatórios do CRM, **quando** os testes de hoje do
    construtor rodam sem edição, **então** passam todos — *Verificação:* `integration`
    (`npx jest src/features/crm --runInBand`).
31. **Dado** falha de leitura do banco numa fonte, **quando** o painel pede 12 valores, **então** os outros cartões
    vêm normais e o que falhou vem `unavailable: 'source_error'`; a tela mostra "tentar de novo" só nele —
    *Verificação:* `integration` e `component`.
32. **Dado** a tela de indicadores a 375 px e só teclado, **quando** o dono cria um indicador do começo ao fim,
    **então** conclui sem rolagem horizontal e com foco visível em cada passo — *Verificação:* `e2e` (Playwright).

**Mistura de módulos**

33. **Dado** a conta com as lojas A e B; em A, no mês, três vendas com `sale.finalized` de R$ 100,00, R$ 200,00 e
    R$ 300,00, e a de R$ 300,00 devolvida (`sale.returned`, D `3.2` 300,00); em B, quatro vendas somando R$ 800,00,
    **quando** se lê `fab.ticket_medio_mes` na loja A, **então** o valor é `15000n` ((600 − 300) ÷ (3 − 1)), com
    `unit: 'MONEY'`; não é `20000n` (600 ÷ 3, o defeito `L-20261222-123137-b4cf`) nem `5000n` (÷ 6, as duas lojas) —
    *Verificação:* `integration`.
34. **Dado** a mesma conta, **quando** se lê `fab.ticket_medio_mes` na loja B, **então** o valor é `20000n`
    (R$ 800,00 ÷ 4) — *Verificação:* `integration`.
35. **Dado** a conta com duas lojas e um indicador "receita ÷ oportunidades ganhas" (razão ÷ CRM, que não tem unidade),
    **quando** o dono salva, **então** recebe 400 `INDICATOR_UNIT_MISMATCH`; **e** com a mesma definição gravada quando
    a conta tinha uma loja, a leitura depois da 2ª loja devolve `{ unavailable: 'unit_mismatch' }` — *Verificação:*
    `integration`.
36. **Dado** a conta com uma loja só, **quando** o mesmo indicador é salvo e lido com R$ 1.000,00 de receita e 4
    oportunidades ganhas, **então** o valor é `25000n` — *Verificação:* `integration`.
37. **Dado** um indicador "a receber ÷ receita" com período `MONTH_TO_DATE`, R$ 500,00 em aberto hoje e R$ 2.000,00 de
    receita no mês, **quando** é lido, **então** o valor é `2500n` em `PERCENT`; **e** a mesma definição com
    `PREVIOUS_MONTH`, ou com `compare: 'PREVIOUS_PERIOD'`, é recusada com 400 `INDICATOR_PERIOD_MISMATCH` —
    *Verificação:* `unit` (DTO) e `integration`.
38. **Dado** um indicador com `cashForecast` e outro termo de qualquer fonte, **quando** chega, **então** 400
    `INDICATOR_PERIOD_MISMATCH` — *Verificação:* `unit` (DTO).
39. **Dado** quem lê o razão mas perdeu `canReadReceivable`, **quando** lê ou pede a prévia do indicador do critério
    37, **então** recebe `{ unavailable: 'permission_denied' }`, sem `valueMinor`, sem `previousMinor`, e nenhuma
    consulta ao razão foi feita — *Verificação:* `integration` (espião no repositório de partidas).
40. **Dado** no mês duas vendas de serviço de R$ 150,00 cada e um pacote de R$ 800,00 vendido (`sale.package.sold`,
    sem `sale.finalized`), **quando** se lê `fab.ticket_medio_mes`, **então** o valor é `15000n` (300 ÷ 2), não
    `10000n` (300 ÷ 3) — *Verificação:* `integration`.
41. **Dado** três vendas de R$ 100,00 e uma delas cancelada (o `sale.finalized` fica `Reversed`), **quando** se lê o
    ticket, **então** o valor é `10000n` (200 ÷ 2) e o lançamento de estorno não entra em nenhum dos lados; **e** um
    lançamento manual de R$ 1.000,00 a crédito em `3.1` no mês não muda o resultado — *Verificação:* `integration`.
42. **Dado** um mês sem venda válida, ou com uma venda e duas devoluções de vendas de meses anteriores, **quando** se
    lê o ticket, **então** vem `{ unavailable: 'division_by_zero' }` (contagem zero ou negativa), nunca valor negativo
    dividido — *Verificação:* `integration`.
43. **Dado** duas vendas, de R$ 300,00 e R$ 100,00, e um lançamento `sale.returned` de R$ 100,00 para a primeira
    (devolução parcial, simulada no teste), **quando** se lê o ticket, **então** o valor é `15000n` (300 ÷ 2): o valor
    abate e a venda segue na contagem — *Verificação:* `integration`.
44. **Dado** uma venda só de pacote devolvida (existe `sale.returned` e não existe `sale.finalized` dela) e duas
    vendas de R$ 150,00, **quando** se lê o ticket, **então** o valor é `15000n`: a devolução sem venda válida fica
    fora do valor e da contagem — *Verificação:* `integration`.
45. **Dado** uma venda com um serviço de R$ 100,00 e um produto de R$ 50,00 (um `sale.finalized` com crédito em `3.1`
    e em `3.3`), **quando** se lê o ticket, **então** a contagem é 1 e o valor é `15000n` — *Verificação:*
    `integration`.
46. **Dado** o editor com um termo do razão e um da tabela de vendas, **quando** o dono chega ao passo do período,
    **então** vê "conta pela data do lançamento" e "conta pelo campo Sale Date", e o cartão salvo mostra a nota "datas
    de bases diferentes" — *Verificação:* `component`.

- [ ] **Não funcional:** com 50 mil lançamentos semeados e uma tabela do dono de 20 mil linhas, medido como o destino
  §14 manda (20 chamadas, p95 = 19º valor): (a) um cartão de fonte contábil, p95 ≤ 500 ms; (b) um cartão sobre a
  tabela de 20 mil linhas, p95 ≤ 3 s; (c) painel de 12 cartões (11 contábeis e 1 de tabela) numa chamada, p95 ≤ 3 s;
  (d) lista de indicadores, p95 ≤ 500 ms. Alvos derivados do §14 pela sessão (grau `assumido`); cada PR mede e grava.

## Bordas, por contrato

| Borda | `IndicatorSource.read` | Rotas do cadastro |
|---|---|---|
| Dado antigo | linha `kind` `chart`/`table`/`kpi` nunca é lida como indicador | linhas antigas ficam `domain = 'crm'`, `key` nulo |
| Repetição | leitura é pura: mesmo `(escopo, chave, dia)` → mesmo valor enquanto o dado não muda | `POST` repetido cria outro; `PUT` com `version`; `DELETE` repetido → 404 |
| Concorrência | sem escrita | `version`; uso conferido na transação do apagar (critério 21) |
| Uso errado | chave inexistente → `unavailable: 'indicator_not_found'`; dia inválido → erro de programação (lança) | 400 validação · 404 id de outra conta ou inexistente · 409 conflito |
| Quem pode | permissão de **cada** fonte, na execução; em job, a do dono do alerta | só dono (gate); policy `canManageIndicators` |
| Contagem | — | 100 por conta; `HIDDEN` e apagados não contam |
| Limite que recusa × impresso | 20.000 linhas recusa; `skippedRows` só informa | 24 chaves por lote recusa (400) |
| Efeito ao lado | nenhum (não grava cache em disco) | trilha; nada no razão |
| Formato gravado | — | `spec` JSON validado por `IndicatorSpecSchema` na leitura; inválido → `unavailable: 'spec_invalid'` |

Cair entre os passos: não há efeito em dois lugares. Criar, editar e apagar gravam uma linha e a trilha na mesma
transação. A atualização do kit não escreve indicador (escolha 2).

## Contratos (esboço)

```ts
// features/reports/dtos/IndicatorDto.ts (IC-1)
export const INDICATOR_UNITS = ['MONEY', 'COUNT', 'QUANTITY', 'PERCENT', 'DAYS'] as const;
export const PERIOD_RULES = ['TODAY', 'YESTERDAY', 'MONTH_TO_DATE', 'MONTH_TO_YESTERDAY', 'PREVIOUS_MONTH',
  'YEAR_TO_DATE', 'LAST_N_DAYS', 'AS_OF_TODAY', 'NEXT_N_DAYS'] as const;      // N: 1..366 (LAST) e 1..90 (NEXT)
export const COMPARE_MODES = ['NONE', 'PREVIOUS_PERIOD', 'SAME_PERIOD_LAST_YEAR'] as const;
export const UNAVAILABLE = ['indicator_not_found', 'permission_denied', 'unit_unavailable', 'source_gone',
  'field_gone', 'too_many_rows', 'no_data', 'division_by_zero', 'spec_invalid', 'source_error', 'unit_mismatch'] as const;

const Filter = z.object({ field: z.string().min(1).max(64),
  op: z.enum(['eq', 'ne', 'in', 'nin', 'gt', 'gte', 'lt', 'lte']), value: z.unknown() }).strict();

const Measure = z.discriminatedUnion('source', [
  z.object({ source: z.literal('ledgerPostings'), accounts: z.array(z.string().regex(/^\d(\.\d+)*$/)).min(1).max(20),
    match: z.enum(['EXACT', 'PREFIX']), balance: z.enum(['MOVEMENT', 'BALANCE']) }).strict(),
  z.object({ source: z.enum(['receivables', 'payables']), measure: z.enum(['OVERDUE_OPEN', 'OPEN_TOTAL']) }).strict(),
  z.object({ source: z.literal('cashForecast'), measure: z.literal('MIN_PROJECTED_BALANCE') }).strict(),
  z.object({ source: z.literal('salesLedger'), measure: z.enum(['NET_SALES_REVENUE', 'NET_SALES_COUNT']) }).strict(),
  z.object({ source: z.string().regex(/^(crm|table):[A-Za-z0-9_-]{1,64}$/), fn: z.enum(['count', 'sum', 'avg']),
    field: z.string().max(64).optional(), dateField: z.string().max(64).optional(),
    filters: z.array(Filter).max(10).optional() }).strict(),
]);
const Term = z.object({ sign: z.enum(['+', '-']), measure: Measure }).strict();

export const IndicatorSpecSchema = z.object({
  numerator: z.array(Term).min(1).max(3),
  denominator: z.array(Term).min(1).max(3).optional(),
  unit: z.enum(INDICATOR_UNITS),
  period: z.object({ rule: z.enum(PERIOD_RULES), n: z.number().int().min(1).max(366).optional() }).strict(),
  compare: z.enum(COMPARE_MODES),
  target: z.object({ valueMinor: z.string().regex(/^-?\d{1,18}$/),
    direction: z.enum(['HIGHER_IS_BETTER', 'LOWER_IS_BETTER']) }).strict().optional(),
}).strict();   // refinamentos: n obrigatório em LAST/NEXT; cashForecast só com NEXT_N_DAYS e sozinho; termo de posição
               // (BALANCE, receivables, payables) com AS_OF_TODAY, ou com TODAY/MONTH_TO_DATE/YEAR_TO_DATE quando há
               // termo de movimento; receivables/payables exigem compare NONE; PERCENT exige denominator; sem .default()
               // salesLedger é termo de movimento; ledgerPostings e salesLedger nunca aceitam filtro livre

export const CreateIndicatorSchema = z.object({ name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional(), spec: IndicatorSpecSchema,
  originKey: z.string().regex(/^fab\.[a-z0-9_]{1,60}$/).optional() }).strict();
export const UpdateIndicatorSchema = z.object({ name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(500).optional(), spec: IndicatorSpecSchema.optional(),
  version: z.number().int().min(0) }).strict();
export const ValuesRequestSchema = z.object({ keys: z.array(z.string().max(80)).min(1).max(24),
  unitId: z.string().cuid().optional(), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict();
```

```ts
// a porta (IC-5) — a mesma forma do BRIEF dos alertas (AA-29), com campos opcionais a mais
export interface IndicatorSource {
  list(scope: AccountingScope): Promise<IndicatorListItem[]>;
  read(scope: AccountingScope, key: string, day: string /* YYYY-MM-DD */): Promise<IndicatorReading>;
}
export type IndicatorListItem = { key: string; name: string; unit: IndicatorUnit; factory: boolean;
  factoryChanged?: boolean; scope: 'unit' | 'account' };
export type IndicatorReading =
  | { valueMinor: bigint; unit: IndicatorUnit; empty?: boolean; previousMinor?: bigint; changeBp?: number | null;
      skippedRows?: number; otherCurrencyRows?: number }
  | { unavailable: (typeof UNAVAILABLE)[number] };

// quem usa uma chave (IC-16); cada consumidor registra o seu
export interface IndicatorUsagePort {
  usages(userId: string, key: string, tx: Prisma.TransactionClient): Promise<Array<{ kind: 'alert' | 'export'; name: string }>>;
}
```

```prisma
// IC-13 — colunas novas em CrmReportDefinition (@@map("crm_report_definitions") não muda)
  domain     String  @default("crm")        // crm | accounting | indicators
  unitId     String?                        // nulo = vale na conta; indicador é sempre nulo (a unidade vem na leitura)
  key        String?                        // ind.<cuid> ou fab.<nome> (linha do dono sobre a de fábrica)
  originKey  String?
  originHash String?                        // hash da de fábrica no momento da cópia
  state      String  @default("ACTIVE")     // ACTIVE | HIDDEN
  version    Int     @default(0)
  visibility String  @default("PRIVATE")    // PRE-ADR-GERENCIAL §3.3
  @@index([userId, domain])
// + SQL na migration: CREATE UNIQUE INDEX ... ON crm_report_definitions(userId, key)
//   WHERE deletedAt IS NULL AND key IS NOT NULL;   (@@unique do Prisma não serve com soft-delete)
```

```
Rotas (IC-26), todas "só dono":
GET    /api/indicators?unitId=          lista (fábrica + do dono), com selo e uso
POST   /api/indicators                  201 · 400 · 409 INDICATOR_LIMIT
GET    /api/indicators/:key             200 · 404
PUT    /api/indicators/:key             200 · 400 · 404 · 409 INDICATOR_VERSION_CONFLICT   (fab.* sem linha: cria a do dono)
DELETE /api/indicators/:key             204 · 404 · 409 INDICATOR_IN_USE   (fab.*: grava HIDDEN; com linha do dono: restaura)
POST   /api/indicators/:key/copy        201
POST   /api/indicators/:key/restore     200 · 404
GET    /api/indicators/sources          catálogo: fontes, medidas, campos e filtros que este usuário pode usar
POST   /api/indicators/preview          { spec, unitId?, day? } → leitura, sem gravar
POST   /api/indicators/values           { keys[1..24], unitId?, day? } → { [key]: leitura }   (sempre 200; falha por chave)
```

## Conjunto de fábrica (IC-10 e IC-23)

Todo indicador abaixo usa fonte, conta e período que **existem hoje** (E9, E10, E17), salvo os marcados com o nó.

| Chave | Nome | Fonte e medida | Período | Unidade | Onde |
|---|---|---|---|---|---|
| `fab.receita_servicos_mes` | Receita de serviços no mês | razão, `3.1`, movimento | mês até hoje × anterior | dinheiro | comum |
| `fab.receita_revenda_mes` | Receita de revenda no mês | razão, `3.3`, movimento | mês até hoje × anterior | dinheiro | comum |
| `fab.receita_liquida_mes` | Receita líquida no mês | razão, prefixo `3`, movimento (devolução `3.2` abate) | mês até hoje × anterior | dinheiro | comum |
| `fab.despesas_mes` | Despesas no mês | razão, prefixo `4`, movimento | mês até hoje × anterior | dinheiro | comum |
| `fab.resultado_mes` | Resultado no mês | razão, `3` − `4` | mês até hoje × anterior | dinheiro | comum |
| `fab.margem_mes` | Margem no mês | razão, (`3` − `4`) ÷ `3` | mês até hoje | percentual | comum |
| `fab.saldo_disponivel` | Dinheiro disponível | razão, `1.1.1`, saldo | hoje | dinheiro | comum |
| `fab.receber_cartao` | A receber de cartão | razão, `1.1.2.02`, saldo | hoje | dinheiro | comum |
| `fab.receber_vencido` | Vencidos a receber | `receivables`, `OVERDUE_OPEN` | hoje | dinheiro | comum · alerta |
| `fab.pagar_vencido` | Vencidos a pagar | `payables`, `OVERDUE_OPEN` | hoje | dinheiro | comum · alerta |
| `fab.menor_saldo_previsto_30d` | Menor saldo previsto em 30 dias | `cashForecast`, mínimo | próximos 30 dias | dinheiro | comum · alerta |
| `fab.receber_aberto` | Total a receber | `receivables`, `OPEN_TOTAL` | hoje | dinheiro | comum |
| `fab.pacotes_a_cumprir` | Pacotes vendidos a cumprir | razão, `2.1.1.01`, saldo | hoje | dinheiro | salão · clínica |
| `fab.pacotes_nao_usados_mes` | Receita de pacotes não usados | razão, `3.4`, movimento | mês até hoje | dinheiro | clínica |
| `fab.custo_servicos_mes` | Custo dos serviços no mês | razão, `4.7`, movimento | mês até hoje × anterior | dinheiro | salão · clínica |
| `fab.cmv_revenda_mes` | Custo da revenda no mês | razão, `4.2`, movimento | mês até hoje × anterior | dinheiro | salão |
| `fab.margem_revenda_mes` | Margem da revenda | razão, (`3.3` − `4.2`) ÷ `3.3` | mês até hoje | percentual | salão |
| `fab.margem_servicos_mes` | Margem dos serviços | razão, (`3.1` − `4.7`) ÷ `3.1` | mês até hoje | percentual | salão · clínica |
| `fab.ticket_medio_mes` | Ticket médio no mês | `salesLedger`: `NET_SALES_REVENUE` ÷ `NET_SALES_COUNT` (escolha 25) | mês até hoje × anterior | dinheiro | comum |

Salão: 13 comuns + 5 = 18 no cadastro; painel inicial com 10. Clínica: 13 comuns + 4 = 17; painel inicial com 10.
**Ticket médio, a venda devolvida e o pacote.** O defeito `L-20261222-123137-b4cf` é somar o valor da venda devolvida;
aqui a devolução abate o valor (`3.2`) e a contagem no mesmo mês, pelo mesmo lançamento. Contar a tabela de vendas
com `Finalized` foi descartado: punha a venda de pacote no divisor com o valor fora do dividendo (E21).
**Ficam para o nó que cria o dado** (não entram no v7): atendimentos no mês e taxa de ocupação (fonte de agenda, não existe no catálogo); comissão a pagar (nó
`COMISSAO`, PR do BRIEF `dev/brief-comissao`); repasse a parceiros (nó `REPASSE-PARCEIRO`); sessões de pacote a
cumprir em quantidade (BRIEF `dev/brief-pacote-sessoes`); estoque parado (fonte `stockMovements`, `RB-CONTABIL` B3).
Comparação com os ERPs: o ERPNext traz 4 cartões de contas (a receber, a pagar, recebido, pago) e 7 de vendas; o
nosso conjunto cobre os 4 de contas e troca os de pedido de venda, que não temos, por resultado e pacote.

## Testes-guarda que falhariam hoje

- `indicatorReader.integration.test.ts`: não existe leitor; critérios 1 a 4 falham por ausência.
- `indicatorSourcePort.integration.test.ts`: hoje nenhum número tem chave e unidade (`L-20261222-175107-d613`).
- `factoryIndicators.test.ts`: conta citada que não existe no plano canônico reprova; chave repetida reprova.
- `crm` atual, rodado sem edição depois de IC-13 e IC-14 (critério 30): prova que o cadastro neutro não quebra o CRM.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| IC-PR-0 | IC-1 a IC-5, IC-37 | é contrato e conta de calendário | critérios 5, 6, 16, 25, 37 (DTO), 38; `npx jest src/features/reports/__tests__ --selectProjects unit`; invariantes: nenhum `Date` na conta de dia; nenhum `number` em valor; nenhum model, rota ou serviço | fecha ao abrir o PR |
| IC-PR-1 | IC-6 a IC-12, IC-41 | fonte, conjunto e porta só se provam lendo o razão e os títulos | critérios 1 a 4, 13, 15, 17, 28, 31, 33, 34, 37, 39 a 45 e não funcional (a); `npx jest src/features/reports/__tests__/indicatorReader.integration.test.ts --runInBand`; invariantes: toda fonte filtra por conta **e** unidade; permissão conferida de **todos** os termos conferida antes de qualquer leitura; nenhum serviço contábil editado; sem migration | fecha ao abrir o PR |
| IC-PR-2 | IC-13 a IC-17 | coluna, serviço e uso mudam o mesmo cadastro | critérios 9 (parte do dono), 10, 20 a 24, 27, 30; `npx jest src/features/reports src/features/crm --runInBand`; invariantes: migration só acrescenta; teste do CRM sem edição; uso e escrita na mesma transação; limite na instrução do `INSERT` | fecha ao abrir o PR |
| IC-PR-3 | IC-18 a IC-21, IC-38 | as fontes de tabela usam o mesmo leitor em lotes e a mesma regra de unidade | critérios 7, 18, 19, 29, 35, 36 e não funcional (b); invariantes: `DynamicTableService.ts` sem diff; nenhum serviço Prisma injetado no motor; nunca soma parcial; tabela com `unitId` nunca lida sem o filtro da unidade | fecha ao abrir o PR |
| IC-PR-4 | IC-22 a IC-25 | o bloco do kit só se prova com a versão publicada e a unidade | critérios 8, 9; `npx jest src/features/sectorKits src/features/reports --runInBand`; invariantes: `kit.v1` a `v6` sem diff; atualização do kit não escreve em `crm_report_definitions` | fecha ao abrir o PR |
| IC-PR-5 | IC-26 a IC-28 | rota, gate e trilha são a mesma superfície | critérios 23, 26 e não funcional (c) e (d); invariantes: erro de negócio nunca 401; trilha sem valor; OpenAPI +10 | fecha ao abrir o PR |
| IC-PR-6 | IC-29 a IC-31 | lista e editor são um fluxo | critérios 19 (tela), 22 (tela), 32, 46; `npx vitest run features/indicators`; build de produção | fecha ao abrir o PR |
| IC-PR-7 | IC-32 a IC-34 | cartão e seletor mudam a mesma grade | critérios 11, 12, 31 (tela); invariante: cartão `kpi` antigo segue renderizando | fecha ao abrir o PR |
| IC-PR-8 | IC-35, IC-36 | tipo e modo de período são o mesmo contrato do duto | critério 14; invariante: `DELIVERABLE_EXPORT_KINDS` não muda | fecha ao abrir o PR |

### Fichas prontas

Todas: **Destino** `main`. **Aprovação** revisor independente obrigatório nos IC-PR-0 a 5 e 8 (acesso a dado contábil,
migration e contrato que dispara e-mail); IC-PR-6 e 7, verde.

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| IC-PR-0 | `dev/indicadores-contrato` | nenhuma | nenhuma | 8 arquivos, ~450 linhas | nada muda para quem usa | `git revert` |
| IC-PR-1 | `dev/indicadores-fontes` | conferir `factory.ts` | IC-PR-0 | 15 arquivos, ~800 linhas (no limite; se passar, o IC-41 sai em PR próprio antes do IC-10) | nada muda na tela; o AA-PR-6 dos alertas pode começar | `git revert` |
| IC-PR-2 | `dev/indicadores-cadastro` | conferir `schema.prisma`, `CrmReportService.ts` | IC-PR-1 | 14 arquivos, ~790 linhas | nada muda na tela (sem rota) | `git revert`; colunas ficam, com padrão |
| IC-PR-3 | `dev/indicadores-tabelas` | nenhuma | IC-PR-2 | 9 arquivos, ~600 linhas | nada muda na tela | `git revert` |
| IC-PR-4 | `dev/indicadores-kit` | conferir `SectorKitDto.ts`, `registry.ts` | IC-PR-1 | 10 arquivos, ~550 linhas | unidade atualizada para o v7 passa a ter os do setor | `git revert`; unidade no v7 volta a ver só o comum |
| IC-PR-5 | `dev/indicadores-rotas` | conferir `tenantMemberGate.ts`, `docs.paths.ts`, `openapi.json` | IC-PR-2, 3 e 4 | 12 arquivos, ~700 linhas | API disponível ao dono | `git revert` |
| IC-PR-6 | `dev/indicadores-tela` | nenhuma | IC-PR-5 | 14 arquivos, ~790 linhas | menu "Indicadores" nas configurações | `git revert` |
| IC-PR-7 | `dev/indicadores-painel` | conferir `dashboard-grid.tsx` | IC-PR-6 | 9 arquivos, ~550 linhas | painel aceita cartão de indicador | `git revert`; cartões `indicator` gravados passam a "tipo desconhecido" |
| IC-PR-8 | `dev/indicadores-arquivo` | `DataExchangeDto.ts`, `ReportSubscriptionDto.ts` | X-PR-4 e AA-PR-3 na `main` | 7 arquivos, ~400 linhas | o painel pode ser agendado por e-mail | `git revert`; agendamentos do tipo ficam `report_invalid` |

Nenhum PR pede `integration/*`: toda peça é aditiva e a rota só nasce no IC-PR-5.

## Forks — respondidos em 22/12/2026 (nenhum pendente)

| Fork | Pergunta | Decisão | Quem e como |
|---|---|---|---|
| **F-IC-1** (plano) | Quem cria as colunas do cadastro neutro (B1 do `PRE-ADR-GERENCIAL`)? | **(a)** Este BRIEF, no IC-PR-2; o `RB-CONTABIL` começa no B2 | escolha da coordenação (rotina de plano; o F-GE-3 (a) do dono já escolheu o cadastro neutro). Registrada no PRE-ADR §10 e no nó `RB-CONTABIL`. **Não é fala do dono** |
| **F-IC-2** (arquitetura) | Um indicador pode combinar medidas de módulos diferentes? | **(a)** Pode, no domínio `indicators`, com a permissão de cada fonte conferida na execução | dono, chat, 22/12, à pergunta "Um indicador pode dividir números de dois módulos, como receita ÷ número de vendas?": "Pode misturar". Emenda no PRE-ADR §3.3 |

As opções não escolhidas: F-IC-1 (b) esperar o `RB-CONTABIL` e (c) tabela própria; F-IC-2 (b) termos de uma fonte só.
As travas de unidade, período e permissão (escolhas 21 a 24) e a medida de vendas do razão (escolha 25) são desenho
desta sessão e da coordenação para a resposta do dono dar número certo; ele disse "Pode misturar", não as travas.

### Pontos respondidos sem fork

| Ponto | Resposta | Origem |
|---|---|---|
| Atualização troca o indicador que o dono mudou? | Não | regra do kit (`BE-INCR-KIT-SETOR-brief.md:119`); ERPNext como comparação |
| Apagar indicador em uso | 409 com a lista de quem usa | `RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext` |
| Comparação com período anterior zero | não mostra percentual | `RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext` |
| Quem não lê a fonte vê o número? | Não: permissão por fonte, na execução | PRE-ADR-GERENCIAL §3.3; ERPNext igual |
| Funcionário alcança? | Não | `tenantMemberGate.ts` (decisão vigente) |

### Leituras desta sessão, adotadas por delegação do dono (22/12/2026: "Decide os outros por mim")

- "100% custom" foi lido como **escolher** fonte, conta, campo, filtro, período e unidade, e não como escrever fórmula
  ou SQL (roteiro da rodada; `R-motor-regras`). O dono não disse essa fronteira com essas palavras.
- "Preset para cada negócio" foi lido como **os setores que o kit já tem** (salão e clínica). Setor novo ganha o seu
  conjunto quando ganhar kit.
- Teto de 100 indicadores por conta e de 24 por painel exportado: números da sessão, sem fala do dono.

## Destino do dado que já existe e como reverter

- Relatórios do CRM salvos: ficam como estão; ganham `domain = 'crm'` pelo padrão da coluna. Reverter o código não
  apaga coluna; a coluna órfã não é lida por ninguém.
- Painéis salvos (`DashboardLayout`): não mudam. Cartão `kpi` antigo segue.
- `analyticsDefinitions`: intocada.
- Nenhum dado é convertido nem apagado por este BRIEF.

## Pendente de validação externa

Nenhuma regra de lei entra aqui. Os indicadores são gerenciais; nenhum é BP, DRE ou apuração oficial, e a tela diz isso.

## Insumos ausentes

- Campos de data e de valor das 6 fontes do CRM aceitos como período e medida: sair da leitura dos módulos no IC-PR-3.
- Como o repositório neutro do B1 expõe o registro de fontes ao construtor de relatório (`RB-CONTABIL` B2): este BRIEF
  cria o registro só com a forma de indicador; a forma com dimensões é do B2.
- Padrão da casa para índice único parcial em migration SQLite: conferir uma migration existente antes do IC-13.

## Achados fora de escopo

- `L-20261222-184618-e739` — os 5 blocos de KPI do `analytics` seguem na tela de análises com número de tabela
  dinâmica, ao lado dos indicadores novos; retirar ponto a ponto é decisão de produto (fork na caixa).
- `L-20261222-184619-0627` — o motor de tabelas não soma no banco; tabela do dono acima de 20 mil linhas não vira
  indicador.
- `L-20261222-184619-023c` — campo de tabela dinâmica não tem identificador estável; renomear quebra quem referencia
  pelo nome (relatório do CRM, `fieldMapping` do analytics, indicador). Grau `inferido`.
- `L-20261222-184620-72e9` — indicador consolidado de várias unidades não existe.
- Fecha `L-20261222-175107-d613` (ponto sem chave nem unidade): o IC-PR-1 dá chave e unidade a quem precisa
  referenciar um número. Não fecha `L-20261222-123137-b4cf` (o processador antigo segue errado).

## Fora de escopo

- Fórmula escrita, SQL, junção, multiplicação e constante em indicador.
- Abrir indicador, painel ou alerta a funcionário.
- Indicador consolidado de várias unidades; conversão de moeda por câmbio.
- Retirar ou reescrever processadores do `analytics`; mexer em `analyticsDefinitions`.
- Fontes `stockMovements`, agenda, comissão, repasse e sessões de pacote: entram com o nó que cria o dado.
- Gráfico com série ou dimensão: é do construtor de relatórios (`RB-CONTABIL`).
- O alerta em si (dado, avaliação, e-mail e tela): BRIEF `BE-INCR-ALERTAS-ASSINATURAS`.

## Dependências de merge

- `PRE-ADR-GERENCIAL` na `main` · antes de tudo · sem ele o cadastro neutro não tem decisão citável.
- IC-PR-0 → IC-PR-1 · nessa ordem · o leitor importa o contrato.
- IC-PR-1 · antes · do AA-PR-6 dos alertas · sem a porta viva o alerta não tem o que ler.
- IC-PR-2 · antes · do B2 do `RB-CONTABIL` · o B1 sai por aqui (PRE-ADR §10); invertendo, a migration duplica coluna.
- IC-PR-2, 3 e 4 · antes · do IC-PR-5 · a rota lista o que eles entregam.
- X-PR-4 (`EXPORT-RELATORIOS`) e AA-PR-3 (`ALERTAS-ASSINATURAS`) · antes · do IC-PR-8 · o tipo novo entra no duto e no
  agendamento deles.
- AA-PR-6 · logo depois · do IC-PR-2 registra o `IndicatorUsagePort` · sem isso apagar indicador em uso não é barrado
  (a leitura cai em `indicator_not_found` e o alerta vai a "precisa de atenção").

## Write-set

- **IC-PR-0:** `server/src/features/reports/dtos/**`, `server/src/features/reports/domain/**`,
  `server/src/features/reports/__tests__/**`.
- **IC-PR-1:** `server/src/features/reports/**`,
  `server/src/features/accounting/repositories/*SalesLedgerIndicatorRepository.ts`, `server/src/features/accounting/public/**` (arquivo novo que
  reexporta os dois serviços de relatório e o repositório de partidas; hoje a pasta não os expõe), `server/src/lib/factory.ts`, `server/.dependency-cruiser.cjs`.
- **IC-PR-2:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/reports/**`,
  `server/src/features/crm/services/CrmReportService.ts`, `server/src/features/crm/repositories/**`,
  `server/src/lib/factory.ts`.
- **IC-PR-3:** `server/src/features/reports/**`, `server/src/features/crm/public/**`,
  `server/src/features/dynamicTables/public/**`.
- **IC-PR-4:** `server/src/features/sectorKits/dtos/SectorKitDto.ts`,
  `server/src/features/sectorKits/domain/kits/*/kit.v7.ts`, `server/src/features/sectorKits/domain/kits/*/published.json`,
  `server/src/features/sectorKits/domain/registry.ts`, `server/src/features/reports/**`.
- **IC-PR-5:** `server/src/routes/indicators.ts`, `server/src/controllers/indicatorsController.ts`,
  `server/src/routes/index.ts`, `server/src/middleware/tenantMemberGate.ts`, `server/src/routes/docs/**`,
  `server/src/routes/docs.paths.ts`, `server/public/openapi.json`, `server/src/features/accounting/domain/audit/auditCanonical.ts`.
- **IC-PR-6:** `my-app/features/indicators/**`, `my-app/pages/dashboard/indicators.tsx`,
  `my-app/lib/services/indicators.service.ts`, `my-app/public/locales/{pt,en}/indicators.json`.
- **IC-PR-7:** `my-app/components/widgets/indicator/**`, `my-app/components/widgets/dashboard-grid/**`.
- **IC-PR-8:** `server/src/features/accounting/dtos/DataExchangeDto.ts`,
  `server/src/features/accounting/services/DataExchangeExportService.ts`,
  `server/src/features/alerts/dtos/ReportSubscriptionDto.ts`, `server/src/features/reports/**`.
- **Choke points (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`,
  `server/src/routes/index.ts`, `server/src/middleware/tenantMemberGate.ts`, `server/src/routes/docs.paths.ts`,
  `server/public/openapi.json`, `server/.dependency-cruiser.cjs`.

## Caso adversarial e checagem (OPS-001)

- **Objetivo sob a letra:** o dono pediu que o indicador seja dele. O risco de ler a letra é entregar um construtor de
  fórmula. O desenho entrega escolha total de fonte e forma fixa de conta, e declara a fronteira como leitura a
  confirmar.
- **Caso adversarial tentado:** "o alerta espera o cadastro inteiro". Não espera: o IC-PR-1 não tem tabela nem rota, e
  as três chaves que o alerta pediu são de fábrica. Tentado também: "a atualização do kit precisa de passo novo e pode
  cair no meio". Não precisa: a de fábrica é lida do código pela versão instalada.
- **Checagem que teria falhado:** a primeira leitura dizia que indicador de receita dependia da consulta nova do
  orçamento (O2). A busca em `PostingRepository.ts` mostrou que `groupByAccount` já agrega no banco por conta e janela
  (E10); a dependência caiu.
- **Caso adversarial do ticket:** loja A de uma conta de duas lojas, com uma devolução e um pacote vendido. Contando
  a tabela de vendas daria R$ 100,00 (pacote no divisor); com o defeito antigo, R$ 200,00; sem unidade, R$ 50,00. Os
  critérios 33 e 40 exigem R$ 150,00.
- **Conferido depois (ticket):** o estorno nasce com `sourceType = 'reversal'` (`PostingService.ts:699, 734`); o
  serviço pago com saldo de pacote é uma venda finalizada, com `sale.finalized` próprio (`SaleSettlementBridge.ts:91-96`).
- **Não verificado (ticket):** se já existe método que conta as unidades ativas da conta.
- **Combinado com a devolução por item** (`BE-INCR-DEVOLUCAO-POR-ITEM`): a chave única aceita um `sale.returned` por
  `sourceId`, então devolver em várias vezes pode exigir outro `sourceId`. Quem entrar depois liga a devolução à venda
  por essa chave nova; a regra "zera a venda" não muda.
- **Não verificado:** o que o motor faz com o dado ao renomear um campo (E12 só prova que a identidade é o nome);
  contagem exata de arquivos e linhas por PR (estimativa); o conteúdo da allowlist do
  `auditCanonical.ts` (arquivo localizado, não aberto); o `.dependency-cruiser.cjs` (regra para `features/reports`).

## Frase de `executa`

> executa o BRIEF `BE-INCR-INDICADORES-CUSTOM`: IC-PR-0 e 1; depois 2, 3 e 4 (o 4 só precisa do 1); depois 5, 6 e 7; IC-PR-8 depois do X-PR-4 e
> do AA-PR-3 na `main`; revisão independente nos PRs 0 a 5 e 8.
