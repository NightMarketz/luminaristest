# PRE-ADR-GERENCIAL — Rateio por dimensão, orçamento e relatório contábil configurável

- **Verdade:** os três nós (`RATEIO-DIMENSOES`, `ORCAMENTO`, `RB-CONTABIL`) continuam necessários, mas menores do que a
  proposta de outubro descreve: o resultado por centro de custo já existe em tela, e o construtor do CRM **não** serve ao
  razão como está (lê tudo para a memória, com teto de 20 mil linhas).
- **Risco:** o rateio do mês é uma exceção ao limite L2 do `ADR-PROVISAO-AGENDADA`, aberta pelo dono em 22/12 **só para
  rateio** ([`ADR-RATEIO-CALCULADO`](ADR-RATEIO-CALCULADO.md)). E o total por dimensão de hoje é somado em memória (G17):
  orçamento, rateio do mês e relatório configurável precisam de uma consulta nova, que agregue no banco.
- **Data:** 2026-12-22 · **Status:** **Accepted 2026-12-22** (F-GE-1 (a), F-GE-2 (a) e F-GE-3 (a), dono, questionário;
  cédula [`D-2026-12-22-GERENCIAL-FORKS`](../plano/decisoes/D-2026-12-22-GERENCIAL-FORKS.md)) · **Classe:** PRE-ADR
  (produto + arquitetura). Não é `executa`.
- **Nós:** [`RATEIO-DIMENSOES`](../plano/nos/RATEIO-DIMENSOES.md), [`ORCAMENTO`](../plano/nos/ORCAMENTO.md),
  [`RB-CONTABIL`](../plano/nos/RB-CONTABIL.md).
- **Autorização:** dono, chat, 22/12/2026, questionário: *"Plano agora, código depois (Recomendado)"* e *"Passar o Odoo
  na régua inteira"* (`D-2026-12-22-LIDER-DE-MERCADO`); Q6 (a) da
  [`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20`](../plano/PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md) §5 (fronteira
  do orçamento decidida no PRE-ADR pela `module-boundary-selector`). Cobre este documento. Não cobre nó, BRIEF nem código.
- **Linhas da régua:** 22, 23 e 25 de [`REGUA-32-2026-12`](../mercado/REGUA-32-2026-12.md).
- **Base lida:** `origin/main` = `338685969`. Odoo `20.0` @ `6f8e8e4`; ERPNext `version-16` @ `d227589`.
- **Relaciona:** [`ADR-INCR-DIM-dimensions.md`](ADR-INCR-DIM-dimensions.md),
  [`ADR-INCR-DIM-COMPLETENESS-mandatory-axis.md`](ADR-INCR-DIM-COMPLETENESS-mandatory-axis.md),
  [`ADR-INCR-APPROVAL-maker-checker.md`](ADR-INCR-APPROVAL-maker-checker.md),
  [`ADR-PROVISAO-AGENDADA.md`](ADR-PROVISAO-AGENDADA.md), [`PRE-ADR-CRM-REPORT-BUILDER.md`](PRE-ADR-CRM-REPORT-BUILDER.md),
  [`PRE-ADR-FECHAMENTO-ASSISTIDO.md`](PRE-ADR-FECHAMENTO-ASSISTIDO.md), [`R-motor-regras`](../plano/rejeitadas/R-motor-regras.md),
  `PRE-ADR-ENTREGA` (branch `dev/pre-adr-entrega`, ainda fora da `main`).

## TLDR

1. **Rateio** são duas coisas. *Na partida*: a pessoa aplica uma tabela de percentuais e a tela abre uma perna em várias,
   uma por centro de custo; nada muda no `postEntry`. *No fim do mês*: o sistema calcula percentual × saldo e deixa um
   **rascunho** para uma pessoa aprovar. A segunda parte tem ADR de limite próprio (`ADR-RATEIO-CALCULADO`, F-GE-1 (a)).
2. **Orçamento** é Prisma: conta de resultado × valor de dimensão × mês, com versão. O realizado vem do razão. Não
   bloqueia nada; só compara.
3. **Relatório contábil configurável** reusa a forma (`spec`), a tela e o cadastro do construtor do CRM. Ganha um
   executor novo, que agrega **no banco**, sobre um catálogo fechado de fontes. A definição mora num cadastro neutro,
   com permissão separada por módulo (F-GE-3 (a)).
4. Forks: **3**, os três decididos pelo dono em 22/12 na opção (a) (§6). Oito pontos de produto saíram respondidos pelo Odoo ou pelo ERPNext (§5).

## 0. Graus

**V** = verificado (li o arquivo na base acima). **I** = inferido (li parte do caminho). **A** = assumido (número ou
comportamento a medir). Caminho `services/…`, `dtos/…`, `policies/…` parte de `server/src/features/accounting/`.

## 1. O que existe hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| G1 | Dimensão é Prisma: eixo (`DimensionDefinition`), valor em árvore (`DimensionValue.parentId`) e etiqueta por perna (`PostingDimension`). Tudo por conta e unidade | `server/prisma/schema.prisma:1446,1471,1502` | V |
| G2 | **Uma perna leva no máximo um valor por eixo.** Dividir uma despesa entre dois centros exige duas pernas | `schema.prisma:1513` (`@@unique([postingId, definitionId])`) | V |
| G3 | A perna do lançamento aceita `dimensions` (ids de valor). Conta pode exigir dimensão (`requiresDimension`); estorno e encerramento são isentos | `dtos/PostingDto.ts:68`; `schema.prisma:699`; `services/dimensionTagging.ts:80-89` | V |
| G4 | **Saldo e resultado por dimensão já existem**, com soma pela árvore, em rota e em tela. A proposta de outubro trata "DRE gerencial por CC" como falta; a versão fixa existe | `services/DimensionReportService.ts:97,197`; `server/src/routes/dimensions.ts:29-30`; `my-app/features/accounting/components/DimensionReports.tsx` | V |
| G5 | Não há tabela de rateio, percentual por centro nem rateio mensal. As ocorrências de "rateio" no servidor são rateio de frete e desconto da NF-e, JCP e venda mista | busca `rateio\|allocation` em `server/src` (30 arquivos lidos pelo nome; `dtos/PayableDto.ts:97` é o rateio do cabeçalho da nota) | V |
| G6 | Título a pagar e a receber **não aceitam dimensão** na entrada | busca `dimension\|costCenter\|centro` em `dtos/PayableDto.ts` e `dtos/ReceivableDto.ts`: 0 | V |
| G7 | Rascunho → envio → aprovação existe. O rascunho nasce sempre com `sourceType: 'manual'` e `sourceId: null` | `services/EntryApprovalService.ts:80,96,166,215` | V |
| G8 | O razão tem trava de repetição por origem: `@@unique([userId, unitId, sourceType, sourceId])` | `schema.prisma:874` | V |
| G9 | Segregação de funções só liga quando quem opera não é o dono do escopo. Hoje dono e operador são sempre a mesma pessoa | `policies/AccountingPolicy.ts:283-289`; `models/AccountingScope.ts:4-5` | V |
| G10 | **Não há orçamento.** O que a busca acha é o campo "orçamento" de campanha do CRM, o grupo de despesa do preset e o teto de tokens de IA | busca `budget\|orcament\|orçament` em `server/src` (20 arquivos) | V |
| G11 | O construtor de relatórios lê só seis tabelas do CRM. A fonte é um campo do `spec` (JSON), não coluna | `server/src/features/crm/dtos/CrmReportDto.ts:80,91`; `schema.prisma:144` | V |
| G12 | O construtor **carrega as linhas para a memória** pelo motor de tabelas, com teto de 20 000 linhas, e agrega em JavaScript | `server/src/features/crm/services/CrmReportService.ts:37,379-392` | V |
| G13 | Definição de relatório e painel pertencem a **um usuário** (`userId`); não há compartilhamento | `schema.prisma:144,181` | V |
| G14 | Funcionário não alcança `accounting`, `crm`, `dimensions` nem `analytics`: todas são "só dono" | `server/src/middleware/tenantMemberGate.ts:62-99` | V |
| G15 | A ECD gerada não leva centro de custo. Rateio dentro da mesma conta não muda o arquivo | busca `I100\|COD_CCUS\|ccus` em `server/src/features/accounting`: 0 | V |
| G16 | Relatórios fixos em tela: balancete, razão, BP, DRE, fluxo de caixa, comparativo, diário, vencidos, caixa projetado | `server/src/routes/accounting.ts:263-273` | V |
| G17 | O total por conta e dimensão é somado **em memória**: o repositório busca todas as pernas do período (`findMany`, sem teto) e reduz em JavaScript, porque o `groupBy` do Prisma não cruza a tabela de etiquetas. Total só por conta usa `groupBy` no banco. Não há `$queryRaw` nos repositórios contábeis | `repositories/PostingRepository.ts:77,94,136-170`; `repositories/IPostingRepository.ts:80-91` | V |
| G18 | O estorno copia as dimensões de cada perna para a perna espelho | `services/PostingService.ts:757-765` | V |
| G19 | Editar, enviar e aprovar rascunho olham só o estado; nenhum lê `sourceType`. Rascunho de outra origem passa pelo mesmo caminho | `services/EntryApprovalService.ts:131,176,225,340` (única ocorrência de `sourceType` no arquivo: linha 96) | V |
| G20 | **Não há rota para descartar rascunho.** Existem criar, editar, enviar, aprovar e rejeitar | `server/src/routes/entryApprovals.ts:20-25` | V |

**Nenhum nó sai.** O G4 tira do `RB-CONTABIL` só a "DRE por centro de custo" fixa. Fica a visão configurável.

## 2. Fronteira (Prisma × DynamicTable)

Aplicadas as quatro perguntas da `module-boundary-selector`.

```
## Registro de Fronteira — AllocationRule(+Version,+Line), AllocationRun, Budget(+Line), definição de relatório
- Camada: Prisma first-class   [V: a tabela de rateio vira partida do razão (dinheiro, atomicidade com o rascunho);
                                 o orçamento é agregado em volume contra o razão (Q6 (a)); a definição de relatório
                                 já é Prisma (G11). Nenhuma é tabela que o usuário desenha]
- Tipo (se DT): n/a
- Contratos implícitos de nome: nenhum
- Alfândega: rateio chega ao razão só por rascunho do maker-checker (G7); orçamento e relatório não escrevem no razão
- Riscos anotados: `@@unique` de idempotência × soft-delete (versão de rateio e execução não têm soft-delete);
                   NULL em chave única no SQLite (linha de orçamento "sem dimensão" usa marcador, não NULL)
- Roteamento: Model → Repository → Policy → Service → DTO Zod `.strict()` → Controller → Route, com Factory
- Forks do dono: F-GE-1 a F-GE-3, decididos em 22/12 (§6)
```

Nada entra em `DynamicTableService`, `RuleContext` ou `RulePlugin`. `PostingService.postEntry` não muda.

## 3. Desenho por nó

### 3.1 `RATEIO-DIMENSOES`

**Dado.**

| Modelo | Campos principais | Trava |
|---|---|---|
| `AllocationRule` | escopo (`userId`, `unitId`), `code`, `name`, `definitionId` (o eixo), `sourceValueId` (centro de origem; vazio = perna sem dimensão), contas de resultado alcançadas, `monthly` (entra no rateio do mês), `status` | `@@unique([userId, unitId, code])`; soft-delete |
| `AllocationRuleVersion` | `ruleId`, `validFromYm` (`AAAA-MM`), linhas `(valueId, basisPoints)` | `@@unique([ruleId, validFromYm])`; imutável depois de usada; sem soft-delete |
| `AllocationRun` | `ruleId`, `versionId`, `yearMonth`, `seq`, `baseCents`, `entryId`, `outcome` (`DRAFTED`, `SKIPPED`, `DISCARDED`), `reason`, `createdById` | `@@unique([ruleId, yearMonth, seq])`; sem soft-delete |

- Percentual em **pontos-base inteiros** (10 000 = 100 %). A soma das linhas é exatamente 10 000; senão, 400.
- Vigência por mês de competência. Vale a versão de maior `validFromYm` que não passa do mês do lançamento.
- Destino tem de ser valor **folha** e ativo do mesmo eixo. O centro de origem não pode ser destino da própria regra.
- **Sem cascata:** centro que é destino de uma regra ativa não pode ser origem de outra, e o contrário (R-GE-3).
- Se o lançamento rateado está `Posted`, `Reversed` ou em aprovação se lê **no lançamento**. A execução não repete esse
  estado; assim não há dois lugares para divergir.

**Divisão dos centavos.** Cada destino recebe o piso de `valor × pontos-base ÷ 10 000`. Os centavos que sobram vão um a
um para os maiores restos; empate segue a ordem das linhas. A soma das partes é sempre igual ao valor. Sem `float`.

**(a) Rateio na partida.** A pessoa escolhe a regra na perna do lançamento manual. O servidor devolve as pernas já
divididas (`POST /api/dimensions/allocation-rules/:id/preview`, função pura). A tela mostra as pernas; a pessoa pode
mudar valores antes de gravar. O que é gravado são pernas comuns, com `dimensions` (G3). O sistema não guarda "esta perna
veio da regra X" no razão: a regra é atalho de digitação.

Exemplo, despesa de R$ 100,00, regra 60 % Loja A e 40 % Loja B:

| Conta | Dimensão | D | C |
|---|---|---|---|
| `4.1` Despesas Operacionais | Loja A | 60,00 | |
| `4.1` Despesas Operacionais | Loja B | 40,00 | |
| contrapartida que a pessoa escolheu (banco, fornecedor) | — | | 100,00 |

**(b) Rateio do mês** (F-GE-1 (a); limites no [`ADR-RATEIO-CALCULADO`](ADR-RATEIO-CALCULADO.md)). Primeiro por
botão; a agenda mensal vem depois e chama a mesma função. Para uma regra com `monthly`, no mês M:

1. Base = saldo (débito − crédito) das contas da regra, nas pernas com o centro de origem, de lançamentos `Posted` ou
   `Reconciled` com data em M, fora o lançamento de encerramento.
2. Base ≤ 0, mês não `OPEN`, ou versão sem destino ativo: execução `SKIPPED` com motivo. Nenhum rascunho nasce.
3. Senão, **na mesma transação**: grava a execução (`DRAFTED`) e cria o rascunho com `sourceType: 'allocation'` e
   `sourceId: <ruleId>:<AAAA-MM>:<seq>`. O G8 recusa a repetição no banco. Sem `postEntry`, não há segundo commit.
4. O rascunho segue o caminho de hoje: uma pessoa revisa, envia e aprova (G7, G9). O sistema nunca envia nem aprova.

Exemplo, saldo de `4.1` no centro "Administração" em M = R$ 1.000,01; regra 60 % / 40 %:

| Conta | Dimensão | D | C |
|---|---|---|---|
| `4.1` | Administração | | 1.000,01 |
| `4.1` | Loja A (piso 600,00 + 1 centavo do maior resto) | 600,01 | |
| `4.1` | Loja B | 400,00 | |

O saldo da conta `4.1` não muda. Muda só a distribuição por centro. **Nenhuma conta nova.** BP, DRE, balancete e ECD
ficam iguais (G15).

**Repetição e estorno.** O job e o botão criam só o `seq` 1 de cada regra e mês. Chamar de novo devolve a execução que
já existe. Para refazer, a pessoa **estorna** o lançamento (`reverseEntry`, que copia as dimensões, G18) ou **descarta**
o rascunho; só então pode pedir o `seq` seguinte. Há no máximo um rateio vivo por regra e mês. O descarte de rascunho
não existe hoje (G20): o BRIEF do R4 o desenha, só para rascunho de rateio que nunca foi numerado.

**Base mudou depois do rateio** (F-GE-2 (a)). A tela e o check do fechamento mostram "base atual × base rateada". O
sistema só avisa: a pessoa desfaz (estorna) e refaz. Não há rascunho complementar.

**Bordas.**

| Borda | Resposta |
|---|---|
| Dado antigo | Lançamento de antes não muda. Regra nova só vale a partir do `validFromYm` |
| Mesma chamada duas vezes | Devolve a execução existente (200), sem novo rascunho |
| Dois autores ao mesmo tempo | O `@@unique` do G8 decide; o perdedor recebe a execução do vencedor |
| Versão com `validFromYm` em mês que já tem rateio vivo | 400 `allocation_month_already_allocated`; estorne antes (R-GE-2) |
| Conta da regra desativada, valor arquivado | Prévia e execução respondem 400 dizendo qual; o sistema não troca conta nem centro |
| Conta que exige dimensão e origem "sem dimensão" | Não ocorre: não existe perna sem dimensão nessa conta (G3) |
| Quem pode | Cadastro: `canManageDimension`. Prévia: `canReadDimension`. Rateio do mês: `canManageEntryApproval`. Funcionário não alcança (G14); nada abre no gate |
| Erro de negócio | 400. Sem permissão, 403. Nunca 401 |
| Multiunidade | Regra, versão e execução têm `unitId`. Rateio entre unidades fica fora (§7) |

**Rateio no título** (G6). Título a pagar e a receber passam a aceitar, por linha, um centro ou uma regra de rateio. O
lançamento do título nasce com as pernas divididas. É a etapa R3; o BRIEF lê as pontes antes (insumo ausente, §9).

**Amarração.** Vira "aplicabilidade por eixo": por conta (ou prefixo de conta) e eixo, `obrigatório`, `opcional` ou
`indisponível` (R-GE-4). O `requiresDimension` de hoje equivale a "obrigatório em qualquer eixo" e continua valendo.

**Índice.** "Rateio por índice" (m², pessoas) entra como dado: a pessoa digita a quantidade por centro e o sistema grava
a versão já convertida em pontos-base. Não há fórmula nem leitura automática de outra tabela.

### 3.2 `ORCAMENTO`

**Dado.**

| Modelo | Campos principais | Trava |
|---|---|---|
| `Budget` | escopo, `fiscalYear`, `version`, `name`, `definitionId` (um eixo, ou nenhum), `status` (`DRAFT`, `ACTIVE`, `ARCHIVED`), `revisionOfId`, `approvedById`, `approvedAt` | `@@unique([userId, unitId, fiscalYear, version])`; no máximo um `ACTIVE` por escopo e ano, conferido dentro da transação |
| `BudgetLine` | `budgetId`, `accountId`, `valueKey` (id do valor, ou `-` para "sem dimensão"), `yearMonth`, `amountCents` (BigInt) | `@@unique([budgetId, accountId, valueKey, yearMonth])` |

- Só conta **folha de resultado** (receita, custo, despesa). Conta de balanço ou sintética: 400 (R-GE-5).
- Valor anual pode ser distribuído em 12 partes iguais (centavos pelo maior resto) ou digitado mês a mês (R-GE-5).
- **Estados:** `DRAFT` (edita livre) → `ACTIVE` (aprovado; não edita) → `ARCHIVED`. **Revisar** copia o `ACTIVE` para
  um `DRAFT` de versão seguinte; ao aprová-lo, o anterior vira `ARCHIVED` na mesma transação e continua consultável
  (R-GE-6).
- **Realizado:** lançamentos `Posted` e `Reconciled` do período, fora o de encerramento. Despesa e custo = débito −
  crédito; receita = crédito − débito. Soma pela árvore de valores, como o G4. Rascunho não conta.
- **Orçado × realizado:** uma linha por conta e valor, colunas por mês e total: orçado, realizado, diferença em
  centavos e em percentual. Linha com realizado e sem orçado aparece ("não orçado"). É serviço próprio, com agregação
  no banco (G17); não depende do `RB-CONTABIL`.
- **Carga:** digitação na tela e importação por planilha pelo `DataExchange` (tipo novo de importação).
- **Não bloqueia nada.** Passar do orçamento não recusa lançamento, compra nem pagamento (roteiro; R-GE-7). O aviso de
  estouro é o `BUDGET_OVERRUN` do `PRE-ADR-ENTREGA`, que lê este relatório.

**Bordas.** Dado antigo: não há; anos sem orçamento mostram só o realizado. Repetição: aprovar duas vezes devolve o
mesmo `ACTIVE`. Concorrência: duas aprovações do mesmo ano, vence a primeira; a segunda recebe 400
`budget_already_active`. Quem pode: escrever e aprovar com `canManage`; ler com `canRead`; funcionário não alcança (G14).
Multiunidade: orçamento por unidade; consolidado fica fora. Reverter: arquivar o orçamento; nada no razão depende dele.

### 3.3 `RB-CONTABIL`

**O que se reusa:** a forma do `spec` (fonte, filtros, até 2 dimensões, até 4 medidas, ordem, limite de 500 linhas), o
cadastro de definições, a tela `CrmReportBuilder` e os componentes de gráfico e tabela. **O que não se reusa:** o
executor (G12). Com 50 mil lançamentos, que são mais de 100 mil pernas (A), ele estoura o teto de 20 mil antes de somar.

**Executor contábil.** Um catálogo **fechado** de fontes, escrito em código. Cada fonte declara os campos que podem ser
filtro, dimensão ou medida, e um repositório que agrega no banco. Não há SQL livre, campo livre nem junção livre: é o
que separa isto de um motor de consulta.

| Fonte | Linha | Dimensões permitidas | Medidas |
|---|---|---|---|
| `ledgerPostings` | perna de lançamento `Posted`/`Reconciled` | conta, grupo de conta, natureza, mês, valor de dimensão (por eixo), origem | débito, crédito, saldo |
| `payables` | título a pagar | fornecedor, situação, mês de vencimento, mês de emissão | valor, valor em aberto, contagem |
| `receivables` | título a receber | cliente, situação, mês de vencimento, mês de emissão | valor, valor em aberto, contagem |
| `stockMovements` | movimento de estoque | produto, tipo de movimento, mês | quantidade, custo |

Os campos exatos de `payables`, `receivables` e `stockMovements` saem da leitura dos modelos no BRIEF (insumo ausente).

**Permissão.** Cada fonte tem a sua checagem: `ledgerPostings` exige `canRead`; `payables`, `canReadPayable`;
`receivables`, `canReadReceivable`; `stockMovements`, `canReadInventory`. Rodar um relatório confere a fonte **na
execução**, não só ao salvar. Um **relatório** do CRM nunca roda fonte contábil, e o contrário. As rotas ficam em família
"só dono" (G14).
*Emenda de 22/12/2026 (F-IC-2, dono: "Pode misturar"):* o **indicador** (`domain = 'indicators'`, nó `INDICADORES-CUSTOM`)
pode combinar medidas de módulos diferentes, como receita ÷ número de vendas. A permissão de **cada** fonte é conferida na
execução, e os termos têm de cobrir a mesma unidade e o mesmo período. A regra acima segue valendo para relatório. Toda fonte filtra por conta **e unidade** (`accountingScopeWhere`).

**Cadastro** (F-GE-3 (a)). Um cadastro só, neutro (`features/reports`): a tabela de hoje ganha `domain` (`crm`,
`accounting`; `indicators`, pela emenda acima) e o escopo, sem trocar o nome físico. Cada módulo registra as suas fontes e a sua checagem de permissão.
Definição que já existe vira `domain = crm` e continua rodando igual.

**Visão gerencial** (DRE gerencial configurável). Um modelo de demonstrativo é uma lista ordenada de linhas. Cada linha
é: *contas* (lista ou prefixo de contas, com tipo de saldo: movimento do período ou saldo final), *cálculo* (soma,
subtração ou razão entre linhas já definidas, por código de referência), ou *separador*. Colunas: períodos ou valores de
um eixo (R-GE-8). O cálculo aceita só `+`, `−` e `÷` entre referências de linha. É leitura; nada vai ao razão, então a
`R-motor-regras` não é tocada. Todo demonstrativo sai marcado "gerencial"; BP e DRE oficiais continuam os fixos (G16).

**Detalhe (drill).** Clicar numa célula abre a lista de pernas ou títulos daquele recorte, paginada, e dali o lançamento
ou o título, que já têm tela.

**Compartilhar.** A definição contábil passa a ter `visibility` (`PRIVATE`, `SCOPE`). Hoje não muda nada na prática:
dono e operador são a mesma pessoa (G9). Passa a ter efeito quando o acesso delegado do contador existir. Abrir a
funcionário não é deste documento: o gate de hoje é decisão vigente (G14).

**Onde termina este nó e começa o `PRE-ADR-ENTREGA`.**

| Assunto | `PRE-ADR-ENTREGA` | `RB-CONTABIL` |
|---|---|---|
| Arquivo dos relatórios **fixos** (balancete, razão, BP, DRE, diário, fluxo, vencidos, caixa projetado) | é dele; CSV e planilha de balancete, razão, BP e DRE já existem | não toca |
| Relatório **configurável** em tela (definir, rodar, detalhar) | declara fora | é dele |
| Arquivo de um relatório configurável | dono do duto (`DataExchange`, job, PDF, tetos) | entrega **um tipo** novo no duto, depois que os dois estiverem na `main` |
| Envio agendado | `ReportSubscription` é dele | só fornece o id da definição |
| Aviso de estouro de orçamento | `BUDGET_OVERRUN` é dele | — (a fonte é o §3.2) |

### 3.4 Desempenho (alvos; a medição é de cada BRIEF)

Base: destino §14, "p95 ≤ 3 s para balancete, DRE e BP de um mês, com 50 mil lançamentos no tenant".

| Operação | Alvo com 50 mil lançamentos semeados | Grau |
|---|---|---|
| Prévia do rateio na partida | p95 ≤ 500 ms (não lê o razão) | A |
| Cálculo da base e rascunho do rateio do mês, por regra | p95 ≤ 3 s | A |
| Orçado × realizado, 12 meses, uma unidade | p95 ≤ 3 s | A |
| Relatório configurável sobre `ledgerPostings`, um mês | p95 ≤ 3 s; resposta com no máximo 500 linhas | A |
| Página do detalhe (drill) | p95 ≤ 500 ms | A |

A data fica em `JournalEntry` e a conta em `Posting` (índices `schema.prisma:1038-1040`, V). Se a medição passar do
alvo, o BRIEF propõe índice; este documento não promete tabela de saldos pré-calculados.

**Consulta nova, comum aos três nós.** O método de hoje soma em memória (G17) e não serve de base: um ano com 50 mil
lançamentos são mais de 100 mil pernas carregadas por pedido. O primeiro BRIEF que precisar (O2) cria no
`PostingRepository` uma consulta parametrizada que junta perna, etiqueta e lançamento e faz o `GROUP BY` no banco, por
conta, valor de dimensão e mês. Rateio do mês e fonte `ledgerPostings` reusam a mesma consulta. O BRIEF prova que ela dá
o mesmo resultado que `groupByAccountAndDimension` no mesmo dado, e mede o p95. O relatório por dimensão que já existe
(G4) não é trocado por este documento; a troca está na caixa (`L-20261222-163536-e8ac`).

## 4. O que o Odoo e o ERPNext fazem

| Ponto | Odoo Community 20.0 | ERPNext version-16 |
|---|---|---|
| Rateio na partida | Percentual por conta analítica na linha (`analytic_distribution`); um "modelo de distribuição" sugere o percentual por parceiro, produto ou prefixo de conta. Sem data de vigência. `addons/analytic/models/analytic_mixin.py:17,230-244`; `analytic_distribution_model.py:10-32`; `addons/account/models/account_analytic_distribution_model.py:9-20` | `Cost Center Allocation`: centro principal → filhos, percentual > 0, soma 100, `valid_from`. Ao lançar no centro principal, o razão divide **sozinho**. `cost_center_allocation.py:71-87`; `general_ledger.py:210-245,284-306` |
| Rateio periódico de indiretos | **Não tem.** Varredura de 109 arquivos de `addons/(analytic\|account)/(models\|wizard\|data)` por `re-?allocat\|apportion\|overhead\|ir.cron.*analytic\|periodic.*distribution`: 1 ocorrência, sem relação | **Não tem.** Árvore por `overhead\|apportion\|allocation`: só o `Cost Center Allocation` acima (e itens de pagamento, férias, estoque e ativo) |
| Trocar a tabela com lançamentos feitos | não trata | `valid_from` tem de ser posterior ao último lançamento do centro principal; não aceita duas tabelas na mesma data. `cost_center_allocation.py:89-127` |
| Cascata | não trata | Recusa: centro principal não pode ser filho de outra tabela, e o contrário. `cost_center_allocation.py:187-215` |
| Amarração conta × centro | Aplicabilidade por plano analítico: obrigatório, opcional ou indisponível, por prefixo de conta. `addons/analytic/models/analytic_plan.py:75-88`; `addons/account/models/account_analytic_plan.py:6-21` | não olhei |
| Orçamento | **Não tem no Community** (0 caminhos com `budget` em 52 478; `account_budget` não está na árvore) | `Budget`: centro de custo **ou** projeto × conta × ano(s); só conta de resultado, não sintética; sem sobreposição; distribuição mensal igual por padrão; revisar cancela o anterior e copia com `revision_of`. `budget.json`; `budget.py:140-194,951-961` |
| Passou do orçamento | — | Só age se a opção estiver ligada. De fábrica, **desligada** para despesa realizada (`applicable_on_booking_actual_expenses` = 0). `budget.json` |
| Demonstrativo configurável | **Não tem no Community** (`account_reports` não está na árvore) | `Financial Report Template`: linhas com fonte "dados de conta", "valor calculado" (fórmula) ou separador; tipo de saldo (abertura, fechamento, movimento). Leitura para os papéis contábeis. `financial_report_template.json`; `financial_report_row.json` |

**Não olhei:** telas (`.js`) dos doctypes do ERPNext; `validate_expense_against_budget` além dos nomes; o construtor
genérico de relatórios do Frappe; módulos pagos do Odoo. O que vem dos dois é a regra. O desenho é nosso.

## 5. Pontos de produto já respondidos (`RESPONDIDO — D-2026-12-03-ODOO`)

| # | Dúvida | Regra adotada | Fonte |
|---|---|---|---|
| R-GE-1 | Como é a tabela de rateio? | Um centro de origem, destinos com percentual maior que zero, soma exata de 100 %, vigência a partir de uma data (aqui, mês) | ERPNext (o Odoo não tem vigência) |
| R-GE-2 | Posso trocar a tabela de um mês já rateado? | Não. A vigência nova começa depois do último rateio vivo; uma tabela por regra e mês | ERPNext |
| R-GE-3 | Rateio em cascata? | Não. Origem de uma regra não é destino de outra | ERPNext |
| R-GE-4 | Como restringir conta × centro? | Por eixo e conta (ou prefixo): obrigatório, opcional, indisponível | Odoo |
| R-GE-5 | Sobre o que se orça? | Conta folha de resultado × um eixo (ou nenhum) × ano, distribuído por mês; partes iguais por padrão | ERPNext, porque o Odoo Community não tem orçamento |
| R-GE-6 | Como é a versão? | Uma versão vigente por escopo e ano. Revisar cria cópia; aprovar a cópia aposenta a anterior | ERPNext |
| R-GE-7 | Estourar o orçamento bloqueia? | Não, de fábrica. Aqui: nunca (o bloqueio de compra depende de Compras, fora) | ERPNext |
| R-GE-8 | Como se monta a DRE gerencial? | Lista de linhas: contas, cálculo entre linhas ou separador, com tipo de saldo | ERPNext, porque o Odoo Community não tem |

**Diferença declarada, vale o nosso:** o ERPNext divide a perna **dentro** do caminho do razão, sem a pessoa ver. Aqui
a divisão é explícita, na tela, antes de gravar (proposta de outubro, linha do nó: "aplicação **explícita**";
`R-motor-regras`; Contrato §2.1). O ERPNext recusa orçamento novo menor que o já gasto (`budget.py:219-250`); aqui não
se recusa, porque o orçamento não bloqueia nada.

## 6. Forks — decididos pelo dono em 22/12/2026

Os três saíram na opção **(a)**. Falas literais na cédula
[`D-2026-12-22-GERENCIAL-FORKS`](../plano/decisoes/D-2026-12-22-GERENCIAL-FORKS.md).

| # | Decisão | Fala do dono |
|---|---|---|
| F-GE-1 | **(a)** O sistema calcula o rateio do mês e deixa rascunho; botão primeiro, agenda depois; exceção só para rateio | "Calcula e deixa rascunho (Recomendado)" |
| F-GE-2 | **(a)** Base mudou: o sistema avisa e a pessoa desfaz e refaz | "Aceitar as 7 (Recomendado)", item 6: "Se a despesa mudar depois do rateio, o sistema avisa e a pessoa desfaz e refaz" |
| F-GE-3 | **(a)** Um cadastro só para relatórios do CRM e da contabilidade, com permissão separada | "Aceitar as 7 (Recomendado)", item 7: "Relatórios do CRM e da contabilidade usam o mesmo cadastro, com permissão separada" |

As opções como foram apresentadas:

| # | Pergunta | Opções e efeito | Recomendada | Pesquisa |
|---|---|---|---|---|
| **F-GE-1** (arquitetura) | O sistema pode **calcular** o rateio do mês (percentual × saldo) e deixar em rascunho? | **(a)** Sim, por botão e por agenda mensal, com ADR de limite próprio: a conta é fixa em código, a tabela é dado, sai só rascunho. Custo: emenda o L2 do `ADR-PROVISAO-AGENDADA` e abre o precedente "o sistema calcula valor de rascunho". **(b)** Sim, só por botão: nenhuma agenda cria rascunho de rateio. Custo: alguém precisa lembrar todo mês; o check do fechamento avisa. **(c)** Não: só rateio na partida. Custo: despesa indireta do mês continua em planilha, e a linha 22 da régua fica parcial | **(a)**, em duas etapas: botão primeiro, agenda depois | Odoo e ERPNext não têm rateio periódico (§4, busca negativa nos dois). `ADR-PROVISAO-AGENDADA` L2, L3 e §6 lidos: o L3 (nada postado sem pessoa) fica intacto nas três opções |
| **F-GE-2** (produto) | A base do mês mudou depois do rateio (lançamento atrasado). O que o sistema faz? | **(a)** Mostra a diferença na tela e no check do fechamento; para corrigir, a pessoa estorna o rateio e pede outro. Um rateio vivo por regra e mês. **(b)** Oferece um rascunho complementar só da diferença. Custo: vários rateios vivos no mesmo mês; estornar um deles deixa o mês errado. **(c)** Não avisa. Custo: centro de custo errado sem ninguém ver | **(a)** | Nenhum dos dois ERPs trata (não têm rateio periódico). Só existe com F-GE-1 (a) ou (b) |
| **F-GE-3** (arquitetura) | Onde mora a definição de relatório quando ela passa a servir também ao razão? | **(a)** Um cadastro neutro (`features/reports`): a tabela de hoje ganha a coluna `domain` (`crm`, `accounting`) e o escopo; cada módulo registra as suas fontes e a sua checagem de permissão; o nome físico da tabela não muda. Custo: mexe em código do CRM que funciona; exige teste de que nada do CRM mudou. **(b)** Tabela e cadastro separados dentro de `accounting`, com a mesma forma de `spec`. Custo: dois cadastros e duas telas de lista para manter iguais. **(c)** O CRM passa a ler o razão. Custo: fere a fronteira entre módulos (`ADR-MODULE-BOUNDARIES`) e mistura a permissão | **(a)** | G11 a G13 lidos. ERPNext: um cadastro de modelo por tipo de demonstrativo, com papel contábil (§4). Não é ponto de produto: é fronteira de módulo nossa |

## 7. Escolhas tomadas (rotina; a sessão decidiu e declara)

- Percentual em pontos-base inteiros; sobra de centavos pelo maior resto. Dinheiro em centavos `BigInt`.
- Vigência e competência por mês (`AAAA-MM`), não por dia: evita o erro de fuso em data.
- A regra de rateio vale para **contas de resultado** (receita, custo, despesa). Conta de balanço: 400.
- O estado do rateio se lê no lançamento; a execução guarda só `DRAFTED`, `SKIPPED` ou `DISCARDED`.
- Rateio na partida não deixa marca da regra no razão.
- "Índice" é quantidade digitada e convertida em percentual ao gravar a versão.
- Orçamento: um eixo por orçamento; "sem dimensão" usa marcador na chave, não `NULL`.
- Orçado × realizado é serviço próprio, fora do construtor. Depois pode virar também fonte dele.
- Fontes do relatório contábil são catálogo fechado em código. Cálculo de linha aceita só `+`, `−`, `÷`.
- Rotas novas ficam em famílias "só dono" que já existem (`accounting`, `dimensions`). Família nova (`reports`, se
  F-GE-3 (a)) entra na tabela do gate como "só dono". **Nada abre para funcionário.**
- **Leitura adotada pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim"):** o check "rateios lançados" do fechamento assistido reprova quando há
  rascunho de rateio parado no período ou regra `monthly` sem execução. O `PRE-ADR-FECHAMENTO-ASSISTIDO` não fala de
  rateio (busca por "rateio": 0); a proposta de outubro cita o check na linha do nó.

## 8. Fora de escopo declarado

- Bloquear compra ou pagamento por orçamento (depende de Compras).
- Rateio entre unidades e orçamento consolidado de várias unidades (lacuna `L-20261222-162326-d81c`).
- Metas de indicador, placar e cenário de caixa, que a proposta de outubro pôs no `ORCAMENTO` (lacuna
  `L-20261222-162326-a002`). O roteiro desta rodada limita o nó a orçado × realizado.
- Rateio automático dentro do `postEntry`. Fórmula ou condição configurável que gere lançamento (`R-motor-regras`).
- Abrir relatório, orçamento ou rateio a funcionário. Exportação e envio agendado (são do `PRE-ADR-ENTREGA`).
- Rateio da folha por centro de custo (lacuna já na caixa: `L-20261121-193953-ea64`).

## 9. Insumos ausentes e pendências

- **Insumo ausente:** como as pontes de título a pagar e a receber montam as pernas (etapa R3); os campos dos modelos
  de título e de estoque (fontes do §3.3); como a tela de aprovação lista rascunho de origem `allocation`.
- **Item de BRIEF que a reconferência criou:** descarte de rascunho de rateio (G20) e a consulta que agrega no banco (G17).
- **Pendente de validação externa:** nenhuma. Não achei ponto de lei nos três nós: o rateio não muda saldo de conta
  nem a ECD (G15), e o demonstrativo configurável sai marcado "gerencial". **Não pesquisei o acervo de leis**, porque
  não identifiquei pergunta legal; se a etapa R3 ou a visão gerencial tocar em obrigação, o BRIEF pesquisa antes.

## 10. Corte em incrementos

Cada incremento vira um BRIEF com servidor e tela. Cada PR sai da `main` e volta para ela, até 15 arquivos e 800
linhas. Nenhum pede `integration/*`: toda peça é aditiva.

| Ordem | Incremento | Depende de | PRs (estimativa) |
|---|---|---|---|
| R1 | Regra e versão de rateio: modelo, cadastro, tela | — | contrato + 2 |
| R2 | Rateio na partida no lançamento manual (prévia + tela) | R1 | 2 |
| R3 | Dimensão e rateio na linha do título a pagar e a receber | R1; leitura das pontes | 2 |
| R4 | Rateio do mês por botão: base, execução, rascunho, descarte, estorno e refazer, aviso de base mudada | R1; consulta nova do O2; `ADR-RATEIO-CALCULADO` | 3 |
| R5 | Agenda mensal e check no fechamento | R4; nó `FECHAMENTO-ASSISTIDO` | 2 |
| R6 | Aplicabilidade por eixo (amarração) | — | 2 |
| R7 | Versão por índice (quantidade por centro) | R1 | 1 |
| O1 | Orçamento: modelo, versões, aprovação, tela de digitação | — | contrato + 2 |
| O2 | Orçado × realizado: consulta que agrega no banco (G17), serviço e tela | O1 | 3 |
| O3 | Importar orçamento por planilha | O1 | 1 |
| B1 | Cadastro neutro de definição e registro de fontes, sem mudar o CRM. *22/12: sai pelo nó `INDICADORES-CUSTOM` (IC-PR-1 e IC-PR-2); o `RB-CONTABIL` começa no B2* | — (F-GE-3 (a)) | 2 |
| B2 | Fonte `ledgerPostings`, executor no banco, tela do construtor para o razão | B1; consulta nova do O2 | 3 |
| B3 | Fontes `payables`, `receivables`, `stockMovements` | B2 | 3 |
| B4 | Visão gerencial: modelo de demonstrativo, cálculo de linha, tela | B2 | 3 |
| B5 | Detalhe (drill) até lançamento e título | B2 | 1 |
| B6 | Tipo de exportação do relatório configurável no duto do `PRE-ADR-ENTREGA` | B2; exportação da ENTREGA na `main` | 1 |

Três trilhas: R, O e B. Total estimado: 33 PRs. Nenhum incremento depende mais de fork.

**Ordem dos BRIEFs:** `ORCAMENTO` (O1–O3) → `RATEIO-DIMENSOES` (R1–R7) → `RB-CONTABIL` (B1–B6). O orçamento vem
primeiro porque é a linha da régua em "não" (23), não depende de nada e é o dono natural da consulta que agrega no
banco, que os outros dois reusam. O rateio vem em seguida: R1 a R3 não dependem do orçamento, e o R4 já encontra a
consulta pronta. O relatório configurável fica por último: é o maior, mexe no CRM que funciona e é o único que espera
outro documento (`PRE-ADR-ENTREGA`, para o B6).

## 11. Riscos e como cada um seria percebido

| Risco | Como aparece |
|---|---|
| Deriva para motor: pedido de "só uma condição" ou "postar sozinho" no rateio do mês | Teste de cada limite do ADR de R4; qualquer campo de condição ou fórmula no DTO da regra reprova o snapshot de DTO |
| Rateio duplicado no mês | Teste que chama duas vezes e em paralelo e conta um rascunho; o `@@unique` do G8 é a trava real |
| Centavo perdido na divisão | Teste de propriedade: a soma das partes é igual ao valor, para percentuais e valores sorteados |
| Rateio esquecido em rascunho | Check do fechamento (R5); até lá, a tela de rateio lista execuções `DRAFTED` paradas |
| Base mudou depois do rateio | Tela e check mostram "base atual × base rateada" (F-GE-2) |
| Relatório contábil visto por quem só lê CRM | Teste por fonte: definição `crm` com fonte contábil responde 400; execução sem `canRead` responde 403 |
| Relatório de outra unidade | Teste com duas unidades semeadas: nenhuma linha da outra aparece, em cada fonte |
| Executor lento com 50 mil lançamentos | Medição do §3.4 no BRIEF, com 20 chamadas; p95 acima do alvo reprova |
| Mudança no cadastro neutro quebra o CRM | Os testes de hoje do construtor do CRM passam sem edição no PR de B1 |
| Orçado × realizado diverge da DRE | Teste que compara o total realizado das contas de resultado com a DRE do mesmo período |
| Dois orçamentos ativos no mesmo ano | Teste de duas aprovações em paralelo: uma passa, a outra recebe 400 |

## 12. Caso adversarial e checagem (OPS-001)

- **Caso tentado:** "o rateio do mês em rascunho é só uma provisão agendada; não precisa de fork." Não se sustenta: o
  `ADR-PROVISAO-AGENDADA` L2 nomeia o rateio como o que o sistema **não** calcula, e a §6 dele manda ADR novo para
  qualquer cálculo. Por isso F-GE-1 existe.
- **Checagem que teria falhado:** a proposta de outubro e o roteiro dizem "generalizar `CrmReportDefinition.source`".
  Não há coluna `source` (G11), e o executor não aguenta o volume (G12). Seguir a frase ao pé da letra daria um
  relatório que falha com 20 mil pernas.
- **Reconferência de 22/12 (tarde), três pontos que estavam sem verificar:** o estorno copia as dimensões (G18,
  confirmado); a aprovação aceita rascunho de outra origem (G19, confirmado); o total por dimensão **não** é agregado no
  banco (G17, a suposição caiu). O desenho mudou no §3.4 e no corte: a consulta nova entrou no O2.
- **Não verificado:** se a lista de rascunhos e de pendentes da tela mostra rascunho de origem `allocation` sem ajuste;
  as telas do ERPNext; os números do §3.4 e das estimativas de PR.

## Fontes

- Código: `origin/main` @ `338685969`, nos caminhos da tabela do §1.
- Odoo: `odoo/odoo` @ `6f8e8e43d095e1d3f2a822e932acabb9f3e25aae` (`20.0`).
- ERPNext: `frappe/erpnext` @ `d22758970c61af330a666f1e2720eb8ed78750c4` (`version-16`).
- Plano: proposta de outubro §4 e §4b.1 (linhas 237, 243 e 246); régua, linhas 22, 23 e 25; destino §14.
