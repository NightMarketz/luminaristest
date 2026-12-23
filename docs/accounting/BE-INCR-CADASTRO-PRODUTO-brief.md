# BE-INCR-CADASTRO-PRODUTO — produto inativo, estoque mínimo, código de barras, unidade, variação e validade (BRIEF)

> **Verdade:** hoje o produto já vendido não sai da lista nem da venda, o "estoque baixo" é um 5 fixo na tela, e código de
> barras e unidade de medida só existem no perfil fiscal. Este BRIEF planeja os seis pontos em 7 PRs, servidor e tela.
> **Risco:** o CP-PR-4 mexe na emissão da nota e recria a tabela do perfil fiscal; reverter exige desfazer o repasse antes
> (§4). A recusa de produto vencido usa uma data digitada: data errada trava a venda até alguém corrigir (CP-11).
> Lote e validade por lote **não cabem** aqui: ficam em BRIEF próprio (§9). Nenhum fork aberto. Só documento. Não há `executa`.

Nó: [`CADASTRO-PRODUTO`](../plano/nos/CADASTRO-PRODUTO.md). Lacuna de origem: `L-20261222-123507-8430`.
Graus: `verificado` = linha aberta nesta sessão, na `origin/main` `98529498b`; `inferido`; `assumido`.

## Resumo para o dono

- **Inativar produto.** Um botão tira o produto da lista e da venda sem apagar nada. Vendas antigas, estoque e notas
  ficam. Reativar devolve tudo como estava.
- **Estoque mínimo.** Cada produto ganha um mínimo por unidade do negócio. Quem não preencher continua com o 5 de hoje.
- **Código de barras e unidade de medida.** Passam a ser digitados no cadastro do produto, uma vez só. A nota fiscal
  lê de lá (sua resposta ao F-CP-1).
- **Variação.** Cada cor e tamanho vira um produto próprio, com estoque e código próprios, agrupado na lista.
- **Validade.** Versão pequena: uma data por produto e unidade, com lista de "vencendo" e "vencidos". Produto com a
  data vencida não entra em venda até alguém corrigir a data (sua resposta ao F-CP-2). Controle por lote fica para
  outro BRIEF.
- **O que você decide:** só o `executa`. Os dois forks estão respondidos (§6).

## 0. Contexto fixo

- **Item:** nó `CADASTRO-PRODUTO`, começo da onda 2 (`docs/plano/FILA-ORDEM.md`).
- **Autorização:** dono, chat, 22/12/2026, botão da caixa de próximo passo. Pergunta: "Planejo também o cadastro de
  produto e a venda de balcão?". Resposta: **"Sim, planejar os dois"**. Cobre nó e BRIEF da lacuna
  `L-20261222-123507-8430` (produto inativo, estoque mínimo, código de barras, variação, unidade de medida e
  validade). Não é `executa`: nenhum código.
- **Fronteira (não rediscutir):** produto é tabela dinâmica e continua. `DynamicTableService.ts` fica **sem diff**;
  no motor só muda a conferência de data do `SchemaValidator.ts` (CP-0).
  Nenhum serviço Prisma entra no motor, no `RuleContext` nem em `RulePlugin` (`_ARCHITECTURE-CONTRACT.md` §2.1).
  O que cruza catálogo e fiscal sobe para serviço de integração e controller.
- **Insumos lidos:** a tabela do §1; `BE-INCR-IMPORTACAO-PLANILHA-brief.md` (main);
  `BE-INCR-ESTOQUE-COM-VALOR-brief.md` (branch `dev/brief-estoque-valor`); `BE-INCR-ALERTAS-ASSINATURAS-brief.md`
  (branch `dev/brief-alertas`); nó `E1-DEVOLUCAO` (branch `dev/e1-devolucao-forks`); Odoo 20.0 `b90af5a` e ERPNext
  `version-16` `d227589` (§6); dossiê [`produto-vencido-venda`](../../pesquisas-legais/produto-vencido-venda/relatorio.md).
- **Vizinhos:** consome o motor de tabelas e o `PresetSyncService`. É consumido pela venda de balcão (BRIEF irmão,
  lacuna `L-20261222-123507-b254`), que usa a busca por código do CP-12, e pela importação por planilha (CP-25).

## 1. O que o código faz hoje (`verificado`, salvo marca)

| Fato | Onde |
|---|---|
| Catálogo `products`: `name`, `brand`, `description`, `sku`, `category`, `usageType`. Não tem campo de ativo | `ProductModule.ts:26-38` |
| Apagar produto: recusa com estoque físico ou com item de venda; apaga junto as linhas de `productUnits` | `ProductModule.ts:39-60` |
| `productUnits` (produto × unidade do negócio): `salePrice`, `stock`, `reserved`; único por par | `ProductModule.ts:76-98` |
| `sku`: texto, opcional, único | `TextPresets.ts:138-144` |
| Campo `isActive` pronto (booleano, padrão `true`), usado em serviços, funcionários, recursos e unidades | `BooleanPresets.ts:11-18`; `ServiceModule.ts:40` |
| Campo `reorderPoint` pronto (número ≥ 0, opcional). Nenhum módulo usa. **O motor aceita decimal:** `numberFormat: 'integer'` é só rótulo; o que se confere é mínimo e máximo | `NumberPresets.ts:220-228`; `SchemaValidator.ts:103-112`; busca `reorderPoint` nos presets = só a definição |
| Estoque é rotulado inteiro (`numberFormat: 'integer'`), sem conferência no motor | `NumberPresets.ts:210-218`; `SchemaValidator.ts:103-112` |
| Tela: "estoque baixo" é `(stock - reserved) <= 5`, fixo | `useInventoryLogic.tsx:75` e `:120` |
| Tela de produtos já trata `isActive` como coluna estrutural | `ProductsTable.tsx:34` |
| Seletor da venda só filtra pacote inativo; produto não tem filtro | `SaleItemsManager.tsx:23` e `:184` |
| Item de venda: o servidor confere só que há um entre produto, serviço e pacote, e quantidade > 0 | `sales/saleItems.ts:64-90`; chamado em `SalesPlugin.ts:87` e `:244` |
| Plugin lê linha de outra tabela por id com `ctx.repository.findDataById` | `sales/shared.ts:10-13` |
| Produto novo ganha uma linha de `productUnits` por unidade, com repetição sem duplicar | `ProductAutoStockPlugin.ts:29-69` |
| `cEan` e `uCom` vivem no perfil fiscal do produto (Prisma), obrigatórios; `xProd` é opcional | `schema.prisma:2284-2311`; `ProductFiscalProfileDto.ts:36-42` |
| A emissão já lê a linha do catálogo para o nome: `perfil.xProd ?? products.name` | `FiscalDocumentEmissionService.ts:1174-1182` |
| A nota grava `cEAN`/`cEANTrib` = `perfil.cEan` e `uCom`/`uTrib` = `perfil.uCom` | `nfeMontagem.ts:247-257` |
| `cEAN` (I03): GTIN de 8, 12, 13 ou 14 dígitos, ou o literal "SEM GTIN" | `fontes-oficiais/TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md:99` |
| Campo novo de preset não chega a tabela já instalada; quem leva é o `PresetSyncService`, só aditivo | `PresetSyncService.ts:25-40`, `:135`, `:165-173` |
| `unique` pula valor ausente; `compositeUnique` só vale com todos os campos presentes | `GovernanceEngine.ts:188`, `:230` |
| Campo `date` passa por `z.coerce.date()` (grava instante UTC). **Dia que não existe vira outro dia:** `2027-02-30` é aceito e gravado como 02/03/2027 (rodado no Node em 22/12) | `SchemaValidator.ts:119-121`; `datetime` com `Z` faz o mesmo (`:122-132`) |
| Os plugins rodam **depois** da validação: veem o número como veio (2.5) e a data já trocada (2 de março) | `DynamicTableService.ts:798` e `:820` |
| Gravar linha aceita transação de fora: `createTableData(user, tableId, dto, { tx })` | `DynamicTableService.ts:577` |
| Busca exata por valor de campo: `findRowsByFieldValue` (`json_extract`, sem índice próprio) | `DynamicTableRepository.ts:356-368` |
| `ValidationError` responde 400 | `lib/errors.ts:66-79` |
| Funcionário não alcança `dynamic-tables` (família "só dono"); família nova nasce fechada | `tenantMemberGate.ts:9-12`, `:81` |
| Pacote é crédito em reais, sem lista de produtos | `PackageCatalogModule.ts:7-13` |
| Serviço lista produtos em `associatedProducts` (relação múltipla). Nenhum código consome a lista | `RelationPresets.ts:86-94`; busca `associatedProducts|consumedProducts` em `server/src` = só presets |
| Motor sem relação da tabela com ela mesma | `_ARCHITECTURE-CONTRACT.md:146` (AC-2.2-3) |

## 2. Checklist de comportamentos

Cada item é um commit, com o id no título.

### CP-PR-0 — data que não existe é recusada (motor de tabelas)

- **CP-0. Dia conferido antes de converter.** Em `SchemaValidator.ts`, nos tipos `date` e `datetime`: se o valor é texto
  e começa por `AAAA-MM-DD`, esses 10 caracteres passam por `isValidDateOnly` (`lib/dateOnly.ts:9`) **antes** do
  `z.coerce.date()`. Dia que não existe → `ValidationError` 400, com o nome do campo. Fecha `L-20261223-032702-7b64`.
  - **Por que no motor e não no plugin:** o plugin recebe a data já convertida; ali 30 de fevereiro é um 2 de março válido.
  - **Alcance declarado:** todo campo de data de **toda** tabela dinâmica, em toda gravação que passa pelo
    `SchemaValidator` (criar, editar, proposta do assistente, importação). Por isso é PR próprio, com revisão.
  - **Não muda:** o formato gravado (instante UTC); valor que não começa por `AAAA-MM-DD` (data já convertida, número,
    `12/31/2026`); e a recusa de `datetime` sem fuso.
  - **Dado antigo:** nada é relido nem corrigido. O que já rolou está gravado como dia válido e segue passando, também na
    revalidação de linhas ao mudar o esquema (`DynamicTableService.ts:289-298`). Não há como saber quais datas rolaram.

### CP-PR-1 — produto inativo

- **CP-1. Campo.** `productModule.fields` ganha `isActive` (o preset de `BooleanPresets.ts:11`, opcional, padrão
  `true`). Linha antiga sem o campo é **ativa**: toda leitura usa `isActive !== false`, como os serviços
  (`useServicesLogic.tsx:37`).
- **CP-2. Levar o campo às contas que já existem.** `ProductCatalogRolloutService` + `scripts/product-catalog-rollout.ts`,
  no molde de `SchedulingRolloutService.ts:87-100`. Para cada conta, chama
  `PresetSyncService.syncInstalledTableFromPreset` para `products` e `productUnits`. Aditivo, sem revalidar linhas.
  Repetir não grava nada. Conta sem a tabela é pulada. Erro numa conta entra no relatório e as outras seguem.
  Conta cuja tabela já tem um campo com o mesmo nome fica como está (`PresetSyncService.ts:176`: nunca muda tipo).
  O mesmo script roda de novo depois de cada PR que acrescenta campo (CP-PR-2, 3 e 5).
- **CP-3. Venda recusa produto inativo.** `assertProductSellable(ctx, after)` em `sales/saleItems.ts`, chamada em
  `SalesPlugin.beforeCreate` (junto da `:244`) e em `beforeUpdate` quando `productId` muda (`:87`). Lê o produto por
  `findDataById`. `isActive === false` → `ValidationError` 400, código `PRODUCT_INACTIVE`, sem gravar o item.
  **Item que já estava numa venda em rascunho continua:** a venda finaliza, cancela e devolve como hoje (a reserva já
  existe). Só a entrada de item novo é recusada.
- **CP-4. Guarda ao inativar.** `ProductCatalogPlugin` (novo `RulePlugin` da tabela `products`, registrado em
  `RuleRegistry.ts`), em `beforeUpdate`, quando `isActive` vai de ativo para `false`:
  produto presente em `associatedProducts` de serviço ativo → 400 `PRODUCT_IN_SERVICE`, com os nomes dos serviços
  (até 5). Lê só tabelas dinâmicas pelo `ctx.repository`. **Com saldo, inativa.** **Em venda aberta, inativa.**
  Reativar (`false` → `true`) não tem guarda e não mexe em mínimo, validade, preço nem saldo.
- **CP-5. Tela de produtos.** Filtro "Ativos / Inativos / Todos" (padrão Ativos). Selo "Inativo". Ação "Inativar"
  com confirmação que mostra o saldo por unidade (dado já carregado) e diz que vendas abertas continuam. Ação
  "Reativar". Quando apagar falhar por venda ligada (`ProductModule.ts:52-55`), a mensagem oferece "Inativar".
- **CP-6. Seletores e estoque.** `SaleItemsManager.tsx:184` passa `filterRecord` que esconde produto inativo. O
  seletor de `associatedProducts` do serviço também: ele é desenhado pelo formulário genérico
  (`components/forms/DynamicForm.tsx:336-340`), que hoje não passa filtro. O formulário ganha um mapa de filtro por nome
  de campo, só com `associatedProducts`; produto inativo que já estava escolhido continua visível no campo. Na aba de estoque, inativo **com saldo** aparece com selo;
  inativo zerado some da lista padrão. Inativo não conta em "estoque baixo".

### CP-PR-2 — estoque mínimo e validade (versão pequena)

- **CP-7. Mínimo por produto e unidade.** `productUnitModule.fields` ganha `reorderPoint` (preset de
  `NumberPresets.ts:220`, rótulo pt "Estoque mínimo"). Editável na linha da unidade (`UnitStockRow.tsx`) e na aba
  de estoque. Duas unidades do negócio têm mínimos diferentes porque a linha é por par.
  **Inteiro:** o motor não confere (§1). O `ProductCatalogPlugin` (CP-PR-1) passa a valer também para `productUnits`:
  em `beforeCreate` e `beforeUpdate`, `reorderPoint` presente, não nulo e **diferente do gravado** tem de ser inteiro;
  senão 400 `REORDER_POINT_INVALID` e nada é gravado. Negativo o motor já recusa (`minValue: 0`). A regra fica no plugin,
  e não em todo campo `integer` do motor, para não travar linha antiga com decimal em outras tabelas. Só confere quando
  o valor muda porque a conta pode já ter um campo com esse nome (CP-2).
  **Limpar** grava `null` e volta ao padrão do CP-8. A tela nunca manda texto vazio: o motor o leria como 0.
- **CP-8. Regra de "baixo".** Função pura `isLowStock(stock, reserved, reorderPoint)` em
  `my-app/features/dashboard/category-views/inventory/lowStock.ts`: `(stock - reserved) <= mínimo`. Mínimo ausente
  vale **5** (`DEFAULT_REORDER_POINT`, o número de hoje). Mínimo `0` gravado só acusa com disponível ≤ 0.
  `useInventoryLogic.tsx:75` e `:120` passam a chamar a função. Nenhum 5 solto sobra na tela.
- **CP-9. Validade por produto e unidade.** `productUnitModule.fields` ganha `nextExpiryDate` (tipo `date`,
  opcional): "a validade mais próxima na prateleira", digitada à mão. **Leitura:** sempre o dia escrito
  (`String(valor).slice(0, 10)`), nunca `new Date(...)` no fuso do processo (`SchemaValidator.ts:119-121` grava
  instante UTC; armadilha do nó `FIX-SALE-DATE-AS-WRITTEN`). "Hoje" é o dia no fuso da unidade (`UnitsModule.ts:43`).
  **Dia que não existe** é recusado pelo CP-0, que entra antes. Limpar grava `null`.
- **CP-10. Tela de estoque.** Filtros "Vencendo em 30 dias" (`EXPIRY_WARNING_DAYS = 30`) e "Vencidos". Selo na linha.
  Vencido: data menor que hoje. Vencendo: de hoje até hoje + 30 dias. Contador no cabeçalho ao lado do de estoque baixo. Limpar a data tira o produto das duas listas.
- **CP-11. Venda recusa produto vencido (F-CP-2, resposta do dono).** `sales/expiryGuard.ts` (novo):
  `assertProductNotExpired(ctx, productId, saleUnitId)`. Lê a linha de `productUnits` do par com `readProductUnit`
  (`stockSync.ts:101`) e o fuso da unidade com `findDataById`. **Vencido** = dia escrito em `nextExpiryDate` **menor**
  que hoje no fuso da unidade (`localDay`, `scheduling/models/availability.ts:27`; se o `check:arch` recusar o import,
  a função sobe para `lib/`). No dia da validade ainda vende. Unidade sem fuso usa o mesmo padrão da borda que o
  `scripts/scheduling-rollout.ts:95` já usa.
  - **Onde recusa**, sempre antes de qualquer gravação:
    1. item de produto que entra numa venda, nova ou já aberta (`SalesPlugin.beforeCreate`, junto da `:244`);
    2. item existente que troca de produto ou **aumenta** a quantidade (`beforeUpdate`, junto da `:87`);
    3. venda que vai a `Finalized`, para cada item de produto, no laço que já confere o saldo
       (`SalesPlugin.ts:188-197`), antes de `ensureSufficientStock`. É o caso do rascunho feito antes do vencimento.
  - **Erro:** `ValidationError` 400 (nunca 401), código `PRODUCT_EXPIRED`,
    `details: { productId, productName, unitId, nextExpiryDate }`. Mensagem: "Produto vencido em 31/01/2027 nesta
    unidade. Retire os vencidos da prateleira e corrija a validade no estoque para vender." Texto em `pt` e `en`.
  - **Quem corrige:** quem gerencia dados de `productUnits` (`canManageData`; hoje, o dono). Corrigir é gravar data de
    hoje em diante ou limpar o campo, na aba de estoque (CP-10). O motor guarda quem mudou e quando na versão da linha
    (`inferido`: nó `BE-INCR-DT-VERSION-LEDGER`). Não há botão de "vender mesmo assim".
  - **Não recusa:** produto sem data ou com data limpa (vende); venda sem `unitId` (não há linha para ler); diminuir
    quantidade ou tirar o item; cancelar rascunho; **devolver ou cancelar venda finalizada** (o saldo volta, a data não
    muda, e o produto segue recusado em venda nova); movimento manual de estoque (é como se dá baixa no vencido).
    **Venda já finalizada não muda.** Nada é recalculado para trás.
  - **Serviço e pacote:** a venda de serviço não é conferida, porque nenhum código consome `associatedProducts` (§1).
    Pacote é crédito em reais, sem produto. Não existe kit de produtos na venda. A recusa vale também para item
    gravado com `isSystem`.
  - **Tela da venda de hoje** (`SaleItemsManager.tsx`): selo "Vencido" no produto escolhido e a mensagem do erro, com
    a data. A venda de balcão mostra a mesma recusa pelo BRIEF dela; a regra é esta.

### CP-PR-3 — código de barras, unidade de medida e busca por código

- **CP-12. Busca por código.** `GET /api/product-catalog/lookup?code=&unitId=` (contrato no §3).
  Route → `productCatalogController` → `ProductCatalogService` (em `features/integration/services/`) →
  `IDynamicTableRepository`, com `ProductCatalogPolicy` antes de qualquer leitura e Factory. Procura `barcode` exato;
  sem achado, `sku` exato. A resposta diz se o produto está vencido na unidade (`expired`). É a rota que o leitor da venda de balcão chama.
- **CP-13. Campo `barcode`.** Em `products`: texto, opcional, `unique: true`,
  `regex: ^(\d{8}|\d{12}|\d{13}|\d{14})$`. Só dígitos. É o GTIN impresso pelo fabricante. **Código que a própria loja
  cria vai no `sku`** (rótulo pt "Código interno"); nenhum campo novo para isso.
- **CP-14. Dígito verificador.** `server/src/lib/gtin.ts`: `isValidGtin(codigo)` (módulo 10 do GS1, 8/12/13/14
  dígitos), função pura. O `ProductCatalogPlugin` chama em `beforeCreate` e `beforeUpdate` quando `barcode` vem
  preenchido: dígito errado → 400 `BARCODE_INVALID`. A tela valida igual antes de enviar.
- **CP-15. Campo `unitOfMeasure`.** Em `products`: texto, opcional, 1 a 6 caracteres (o mesmo limite do `uCom`,
  `ProductFiscalProfileDto.ts:36`). Produto novo nasce com `UN` (padrão do campo). Linha antiga sem o campo é
  mostrada como `UN`. A tela sugere `UN`, `CX`, `KG`, `L`, `ML`, `PCT`, `PAR`, `KIT` e aceita outro texto.
  **Trocar a unidade com saldo é permitido** e não converte número: a confirmação diz "o saldo continua 10; agora são
  10 CX". Quantidade segue inteira.
- **CP-16. Tela.** Campos "Código de barras" e "Unidade" no formulário do produto e coluna opcional na lista. Busca da
  lista aceita o código. Mensagem própria para código repetido, com o nome do produto que já o usa.
- **CP-17. Registros.** Família `product-catalog` entra em `tenantMemberGate.ts` como **só dono** (fechada ao
  funcionário, como `dynamic-tables` hoje). OpenAPI (`routes/docs/`), guarda de contagem de caminhos e snapshot de
  shape do DTO no mesmo PR.

### CP-PR-4 — a nota lê código e unidade do cadastro

- **CP-18. Coluna opcional.** Migration: `ProductFiscalProfile.cEan` e `.uCom` passam a aceitar nulo. No SQLite é
  recriação de tabela: prólogo defensivo e cópia de todas as colunas, com teste sobre banco com linhas (armadilha
  "migração SQLite não é transacional"). `UpsertProductFiscalProfile`: os dois campos viram `.nullable().optional()`.
  **Nulo = "vale o cadastro"**, o mesmo desenho do `xProd`.
- **CP-19. Resolução na emissão.** No trecho de `FiscalDocumentEmissionService.ts:1174-1182`, que já lê a linha do
  produto: `cEan = perfil.cEan ?? (isValidGtin(barcode) ? barcode : 'SEM GTIN')`;
  `uCom = perfil.uCom ?? unitOfMeasure`. Sem `uCom` nos dois lugares, a emissão **bloqueia** com o faltante nomeado
  ("unidade de medida do produto X"), pelo `bloquear(faltantes)` que já existe. `nfeMontagem.ts` recebe valores já
  resolvidos e não muda de regra. Perfil com valor preenchido emite **byte a byte** como hoje.
- **CP-20. Passar o dado para o cadastro.** `scripts/product-catalog-fiscal-backfill.ts`, por conta, com `--dry-run` e
  relatório em arquivo. Para cada perfil, nesta ordem: (1) cadastro sem `barcode` e `perfil.cEan` é GTIN com dígito
  certo → grava no cadastro; (2) cadastro sem `unitOfMeasure` → grava `perfil.uCom`; (3) só depois, valor do perfil
  **igual** ao do cadastro, ou `cEan = 'SEM GTIN'` com cadastro vazio → perfil vira nulo. Valores **diferentes** nos
  dois lugares: nada muda e a linha sai no relatório como `DIVERGENTE`. O passo que pode recusar (código repetido no
  cadastro) vem antes do que anula. Caiu entre os passos: a próxima execução vê "igual" e termina. `--undo <relatório>`
  devolve os valores anteriores.
- **CP-21. Tela fiscal.** Em `ProductFiscalProfilesPanel.tsx`, `cEan` e `uCom` ficam opcionais e mostram
  "do cadastro: 7891000315507" quando vazios. `toUpsertProductFiscalProfile` (`productFiscalProfileForm.ts:98`) hoje
  devolve `null`, e a tela não salva, se um dos dois está vazio: os dois saem dessa condição e o vazio vai como `null`,
  como os outros campos opcionais. Os tipos `uCom`/`cEan` passam a `string | null` em `productFiscalProfile.service.ts:27-28`
  e, no servidor, em `IProductFiscalProfileRepository.ts:11-12` e `ProductFiscalProfileService.ts:20-21`.

### CP-PR-5 — variação (cor e tamanho)

- **CP-22. Campos.** Em `products`: `variantGroup` (texto, opcional, oculto e `readOnly`: o id do produto que deu origem
  ao grupo), `color` e `size` (texto, opcionais, até 40 caracteres). **Cada variação é uma linha de produto**, com
  `sku`, `barcode`, preço, saldo, mínimo e perfil fiscal próprios. A venda, o estoque e a nota não mudam.
- **CP-23. Gerar variações.** `POST /api/product-catalog/products/:productId/variants` (contrato no §3). Numa
  transação só (`createTableData(…, { tx })`): confere as combinações que o grupo já tem, cria as que faltam, copia
  `brand`, `category`, `description`, `usageType` e `unitOfMeasure` do produto de origem, monta o nome
  (`<nome> <cor> <tamanho>`) e copia o `salePrice` de cada unidade para a linha de `productUnits` que o
  `ProductAutoStockPlugin` criou (hoje ele cria com saldo e reserva 0, sem preço).
  **Por onde grava o preço:** não por `updateTableData(…, { tx })`. Ele procura a linha fora da transação
  (`DynamicTableService.ts:775` e `:799`) e responderia 404 para linha recém-criada. O serviço lê a linha com
  `repository.withTransaction(tx)` (molde de `CrmPipelineService.ts:206`) e grava com `updateData` do mesmo repositório,
  no contexto de versão do ator (`withVersionContext`, origem `RULE`), mandando a linha **inteira** mais o `salePrice`
  (`updateData` troca o objeto todo). O valor vem de linha já validada da mesma tabela. O produto de origem recebe `variantGroup` = o próprio id e, se vierem, `color` e
  `size`. **Ele continua sendo o mesmo produto:** vendas, saldo e notas dele não se movem. Falhou uma linha, nenhuma
  fica. Combinação que já existe é pulada e listada.
- **CP-24. Perfil fiscal das variações.** Depois do commit do CP-23, passo separado no mesmo serviço de integração:
  copia o perfil fiscal do produto de origem para cada variação sem perfil, por
  `ProductFiscalProfileService.upsert`, sem o código de barras (`'SEM GTIN'` enquanto a coluna for obrigatória; nulo
  depois do CP-PR-4, cujo repasse também trata `'SEM GTIN'` como vazio). Sem permissão contábil, ou sem perfil na origem, o passo é pulado e a resposta diz por quê.
  **Caiu entre os passos:** as variações existem sem perfil; a emissão delas bloqueia com o faltante nomeado. Quem
  retoma é `POST …/variants/fiscal-profiles`, que só preenche o que falta (repetir não muda nada).
- **CP-25. Tela.** Na lista, linhas com o mesmo `variantGroup` ficam agrupadas sob o nome de origem, com contagem.
  Ação "Criar variações": duas listas de etiquetas (cores, tamanhos), prévia com o número de produtos que vai criar e
  resumo no fim (criados, pulados, perfis copiados). Auditoria `product_catalog.variants_created` (só contagens) na
  allowlist do `auditCanonical.ts`, no mesmo commit.

### CP-PR-6 — colunas novas na planilha de produtos (espera o código da importação)

- **CP-26.** A importação de produtos (`BE-INCR-IMPORTACAO-PLANILHA`, tabela do §3 de lá) ganha as colunas
  `codigo_barras` → `barcode`, `unidade_medida` → `unitOfMeasure`, `estoque_minimo` → `reorderPoint` da linha
  `productUnits` da unidade da linha, e `ativo` (`sim`/`nao`; vazio = `sim`) → `isActive`. `unidade` continua sendo a
  unidade do negócio. Código com dígito errado ou repetido no arquivo é linha `INVALID`, com campo e mensagem. Variação
  e validade não entram por planilha.

## Critérios de aceite (DoR)

**Data que não existe (CP-PR-0)**

- [ ] `POST` e `PUT` em tabela dinâmica qualquer, com campo `date` = `2027-02-30`, `2027-04-31` ou `2027-02-29`, e `datetime` = `2027-02-30T10:00:00.000Z`: 400 com o nome do campo, e a linha fica como estava — *Verificação:* `SchemaValidator.impossibleDate.test.ts`
- [ ] Controle: `2028-02-29`, `2027-01-31`, data já gravada (`2027-01-31T00:00:00.000Z`), objeto `Date` e `null` em campo opcional passam e gravam o mesmo valor de hoje — *Verificação:* `SchemaValidator.impossibleDate.test.ts`

**Inativo (CP-PR-1)**

1. **Dado** um produto com 2 itens em vendas finalizadas e saldo 7, **quando** `isActive` é gravado `false`, **então** responde 200, as vendas, o saldo e as linhas de `productUnits` ficam iguais, e a lista padrão de produtos não o mostra — *Verificação:* `productCatalogPlugin.integration.test.ts`
2. **Dado** um produto inativo, **quando** alguém faz `POST` de item de venda com esse `productId`, **então** 400 `PRODUCT_INACTIVE` e nenhum item nem reserva é gravado — *Verificação:* `salesPlugin.inactiveProduct.integration.test.ts`
3. **Dado** uma venda em rascunho com 2 unidades reservadas de um produto, **quando** o produto é inativado e depois a venda é finalizada, **então** a venda finaliza, o saldo cai 2 e a reserva cai 2 — *Verificação:* `salesPlugin.inactiveProduct.integration.test.ts`
4. **Dado** uma venda finalizada de produto que hoje está inativo, **quando** a venda é devolvida, **então** o saldo volta, sem erro — *Verificação:* `salesPlugin.inactiveProduct.integration.test.ts`
5. **Dado** um produto listado em `associatedProducts` de um serviço ativo, **quando** é inativado, **então** 400 `PRODUCT_IN_SERVICE` com o nome do serviço, e o produto segue ativo; **e dado** o serviço inativo, **então** a inativação passa — *Verificação:* `productCatalogPlugin.integration.test.ts`
6. **Dado** um produto inativo com mínimo 3 e validade gravados, **quando** é reativado, **então** volta à lista e à venda com mínimo, validade, preço e saldo iguais — *Verificação:* `productCatalogPlugin.integration.test.ts`
7. **Dado** um produto gravado antes da mudança, sem `isActive`, **quando** entra numa venda, **então** é aceito como ativo — *Verificação:* `salesPlugin.inactiveProduct.integration.test.ts`
8. **Dado** uma inativação e um `POST` de item do mesmo produto disparados juntos, **quando** os dois terminam, **então** o resultado é um dos dois permitidos: item recusado com `PRODUCT_INACTIVE`, ou item gravado com reserva e venda que finaliza; nunca item gravado sem reserva — *Verificação:* `salesPlugin.inactiveProduct.integration.test.ts`
9. **Dado** duas contas, uma com `products` instalada sem `isActive` e outra sem a tabela, **quando** o script do CP-2 roda duas vezes, **então** a primeira conta ganha o campo uma vez, a segunda é pulada, nenhuma linha de dado muda e a 2ª execução não grava nada — *Verificação:* `productCatalogRollout.integration.test.ts`
- [ ] Lista de produtos: filtro padrão "Ativos"; "Inativos" mostra só inativos com selo; "Inativar" pede confirmação com o saldo por unidade; falha de apagar por venda ligada oferece "Inativar" — *Verificação:* `vitest`
- [ ] Seletor de produto da venda não lista inativo; aba de estoque mostra inativo com saldo, com selo, e esconde inativo zerado — *Verificação:* `vitest`

**Mínimo e validade (CP-PR-2)**

10. **Dado** o mesmo produto com mínimo 10 na unidade A e 2 na unidade B, e disponível 6 nas duas, **quando** o filtro "estoque baixo" é ligado, **então** aparece só a linha da unidade A — *Verificação:* `vitest` (`lowStock.test.ts`)
11. **Dado** uma linha sem mínimo gravado, **quando** o disponível é 5, **então** é baixo; com 6, não é; **e dado** mínimo `0` gravado e disponível 1, **então** não é baixo — *Verificação:* `vitest` (`lowStock.test.ts`)
12. **Dado** mínimo `-1` ou `2.5`, **quando** gravado, **então** 400 (`2.5` com código `REORDER_POINT_INVALID`) e o valor anterior fica; **e dado** mínimo `null`, **então** 200 e a linha volta ao padrão 5; **e dado** uma linha com `2.5` já gravado, **quando** só a validade muda, **então** 200 — *Verificação:* `productUnits.fields.integration.test.ts`
13. **Dado** validade `2027-01-31` gravada numa unidade de fuso `America/Sao_Paulo`, **quando** o relógio marca 2027-02-01 01:30 UTC (dia 31 em São Paulo), **então** o produto está em "vencendo" e não em "vencidos"; às 03:30 UTC, está em "vencidos" — *Verificação:* `vitest` (`expiry.test.ts`, relógio fixo)
14. **Dado** validade `2027-02-30`, **quando** gravada, **então** 400 e a validade anterior fica (regra do CP-0) — *Verificação:* `productUnits.fields.integration.test.ts`
- [ ] Aba de estoque: filtros "Vencendo em 30 dias" e "Vencidos", selo na linha, contador no cabeçalho; limpar a data tira das duas listas; produto sem data nunca aparece — *Verificação:* `vitest`

**Código de barras, unidade e busca (CP-PR-3)**

15. **Dado** um produto com `barcode` `7891000315507`, **quando** `GET /lookup?code=7891000315507&unitId=U1`, **então** 200 com `match: 'barcode'`, o produto e a linha de `productUnits` da U1 (preço, disponível, mínimo, validade) — *Verificação:* `productCatalog.lookup.integration.test.ts`
16. **Dado** nenhum produto com esse `barcode` e um com `sku` `SH-01`, **quando** `code=SH-01`, **então** 200 com `match: 'sku'`; **e dado** nenhum dos dois, **então** 404 `PRODUCT_CODE_NOT_FOUND` — *Verificação:* `productCatalog.lookup.integration.test.ts`
17. **Dado** dois produtos gravados com o mesmo `barcode` (inseridos direto no banco, como numa corrida), **quando** a busca roda, **então** 409 `PRODUCT_CODE_AMBIGUOUS` com os dois candidatos, e nenhum é escolhido — *Verificação:* `productCatalog.lookup.integration.test.ts`
18. **Dado** um produto com `barcode` `7891000315507`, **quando** outro produto recebe o mesmo código, **então** 400 e a mensagem cita o campo; **e quando** recebe `7891000315508` (dígito errado), **então** 400 `BARCODE_INVALID` — *Verificação:* `productCatalogPlugin.integration.test.ts`
19. **Dado** `code` vazio, com 65 caracteres ou `unitId` de outra conta, **quando** a busca roda, **então** 400, 400 e 404, sem vazar dado da outra conta — *Verificação:* `productCatalog.lookup.integration.test.ts`
20. **Dado** um funcionário autenticado, **quando** chama `/api/product-catalog/lookup`, **então** 403 `MEMBER_ROUTE_NOT_ENABLED`; **e dado** o dono de outra conta, **então** 404 para código que só existe na primeira — *Verificação:* `tenantMemberGate.inventory.test.ts` e `productCatalog.lookup.integration.test.ts`
21. **Dado** um produto inativo, **quando** é achado pela busca, **então** 200 com `isActive: false` (quem recusa a venda é o CP-3) — *Verificação:* `productCatalog.lookup.integration.test.ts`
22. **Dado** um produto com saldo 10 e unidade `UN`, **quando** a unidade vira `CX`, **então** 200, o saldo segue 10 e os movimentos não mudam; **e dado** unidade com 7 caracteres, **então** 400 — *Verificação:* `productCatalogPlugin.integration.test.ts`
- [ ] Formulário do produto: campos "Código de barras", "Código interno" e "Unidade"; dígito errado mostra erro no campo antes de enviar; código repetido mostra o nome do produto que já o usa; troca de unidade com saldo pede confirmação com o texto do CP-15 — *Verificação:* `vitest`
- [ ] OpenAPI lista `GET /api/product-catalog/lookup`; a guarda de contagem de caminhos e o snapshot do DTO passam — *Verificação:* `*.test.ts` (unit)

**A nota lê do cadastro (CP-PR-4)**

23. **Dado** um perfil fiscal com `cEan` e `uCom` preenchidos, **quando** a NFC-e é montada, **então** o XML é idêntico ao de antes da mudança — *Verificação:* `fiscalEmission.catalogSource.integration.test.ts` (fixture gravada antes)
24. **Dado** perfil com `cEan` e `uCom` nulos e cadastro com `barcode` válido e `unitOfMeasure` `CX`, **quando** a nota é montada, **então** `cEAN` = `cEANTrib` = o `barcode` e `uCom` = `uTrib` = `CX`; **e dado** cadastro sem `barcode`, **então** `cEAN` = `SEM GTIN` — *Verificação:* `fiscalEmission.catalogSource.integration.test.ts`
25. **Dado** perfil com `uCom` nulo e cadastro sem `unitOfMeasure`, **quando** se pede a emissão, **então** bloqueia com o faltante que nomeia o produto e a unidade de medida, e nenhum documento é criado — *Verificação:* `fiscalEmission.catalogSource.integration.test.ts`
26. **Dado** 3 perfis (igual ao cadastro; cadastro vazio; diferente do cadastro), **quando** o script do CP-20 roda sem `--dry-run`, **então** o 1º fica nulo, o 2º preenche o cadastro e fica nulo, o 3º não muda e sai como `DIVERGENTE`; rodar de novo não grava nada; `--undo` devolve os três ao estado inicial — *Verificação:* `productCatalogFiscalBackfill.integration.test.ts`
27. **Dado** um banco com 2 perfis gravados antes da migration, **quando** a migration do CP-18 roda, **então** os 2 seguem com todos os campos iguais — *Verificação:* `*.integration.test.ts` (migration sobre banco com linhas)

**Variação (CP-PR-5)**

28. **Dado** um produto "Esmalte" com 4 vendas, saldo 9 e preço R$ 12,00 em 2 unidades, **quando** se pedem cores `[Vermelho, Nude]`, **então** nascem 2 produtos ("Esmalte Vermelho", "Esmalte Nude") com saldo 0, preço R$ 12,00 nas 2 unidades e o mesmo `variantGroup`; o "Esmalte" mantém id, vendas e saldo 9 — *Verificação:* `productCatalog.variants.integration.test.ts`
29. **Dado** o mesmo pedido repetido, **quando** roda de novo, **então** `created: 0`, `skipped: 2` e nenhum produto novo — *Verificação:* `productCatalog.variants.integration.test.ts`
30. **Dado** 3 cores × 2 tamanhos, com a gravação da 4ª linha forçada a falhar, **quando** o pedido roda, **então** nenhum produto nem linha de `productUnits` novo existe — *Verificação:* `productCatalog.variants.integration.test.ts`
31. **Dado** dois pedidos iguais disparados juntos, **quando** terminam, **então** cada combinação existe uma vez só — *Verificação:* `productCatalog.variants.integration.test.ts` (o CI Linux é quem prova a corrida)
32. **Dado** listas vazias, 101 combinações, ou `productId` de outra conta, **quando** o pedido roda, **então** 400, 400 `TOO_MANY_VARIANTS` e 404 — *Verificação:* `productCatalog.variants.integration.test.ts`
33. **Dado** a cópia do perfil fiscal falhando na 2ª variação, **quando** o pedido termina, **então** as variações existem, a resposta lista a que ficou sem perfil, e `POST …/variants/fiscal-profiles` preenche só ela; chamar outra vez responde `copied: 0` — *Verificação:* `productCatalog.variants.integration.test.ts`
- [ ] Lista agrupa as variações sob o nome de origem com contagem; "Criar variações" mostra a prévia do número de produtos e o resumo no fim — *Verificação:* `vitest`

**Planilha (CP-PR-6)**

34. **Dado** um arquivo de produtos com as 4 colunas novas, uma linha com dígito errado e uma com `ativo` = `nao`, **quando** enviado e confirmado, **então** a linha de dígito errado é `INVALID` com o campo `codigo_barras`, e o produto `nao` nasce inativo, com mínimo na unidade da linha — *Verificação:* `CadastroImport.products.integration.test.ts`

**Venda e produto vencido (CP-11, no CP-PR-2)**

35. **Dado** um produto com validade `2027-01-31` na unidade U1, de fuso `America/Sao_Paulo`, **quando** um item dele entra numa venda de U1 às 2027-02-01 02:59 UTC (dia 31 em São Paulo), **então** o item é gravado; **e quando** entra às 03:00 UTC (dia 1º), **então** 400 `PRODUCT_EXPIRED` com `productId`, `unitId` e `nextExpiryDate: '2027-01-31'`, sem item nem reserva — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts` (relógio fixo)
36. **Dado** um rascunho criado no dia 31 com 2 unidades reservadas desse produto, **quando** é finalizado no dia 1º, **então** 400 `PRODUCT_EXPIRED`, a venda segue `Draft`, saldo e reserva ficam iguais e nenhum movimento de estoque nem lançamento nasce; **e dado** a validade corrigida para `2027-06-30`, **então** a mesma finalização passa — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts`
37. **Dado** um item de produto vencido numa venda aberta, **quando** a quantidade sobe de 1 para 3, **então** 400 `PRODUCT_EXPIRED` e a quantidade segue 1; **e quando** cai de 3 para 1 ou o item é apagado, **então** passa — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts`
38. **Dado** o mesmo produto vencido em U1 e com validade futura em U2, **quando** entra numa venda de U2, **então** é aceito; numa venda de U1, recusado — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts`
39. **Dado** um produto sem validade, com a validade limpa, ou uma venda sem `unitId`, **quando** o item entra e a venda finaliza, **então** tudo passa como hoje — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts`
40. **Dado** uma venda finalizada antes do vencimento, **quando** é devolvida ou cancelada depois dele, **então** passa, o saldo volta e a validade gravada não muda; **e quando** se tenta venda nova do produto, **então** 400 `PRODUCT_EXPIRED` — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts`
41. **Dado** a correção da validade e a finalização do rascunho disparadas juntas, **quando** as duas terminam, **então** o resultado é um dos dois: 400 sem nenhum efeito, ou venda finalizada com a baixa do saldo; nunca finalizada sem baixa — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts`
42. **Dado** uma venda de serviço cujo `associatedProducts` tem um produto vencido, e uma venda de pacote, **quando** finalizam, **então** passam; **e dado** um item de produto vencido gravado com `isSystem`, **então** 400 `PRODUCT_EXPIRED` — *Verificação:* `salesPlugin.expiredProduct.integration.test.ts`
- [ ] Tela da venda: produto vencido mostra o selo "Vencido"; a recusa aparece com a data e o caminho para corrigir; a sessão não cai (400, não 401) — *Verificação:* `vitest`

**Todas as telas**

- [ ] Cada tela nova ou alterada mostra os quatro estados: vazio, carregando, erro com "tentar de novo" e sem permissão — *Verificação:* `vitest`
- [ ] A 375 px de largura, sem rolagem horizontal, e só com Tab, Shift+Tab, Enter e Esc se inativa um produto, se grava mínimo e validade e se criam variações — *Verificação:* `vitest` e `runbook-tela`
- [ ] Todo texto novo existe em `pt` e `en`, em namespace já carregado pela tela; o teste de paridade passa — *Verificação:* `vitest`
- [ ] `DynamicTableService.ts` sem diff em todos os PRs; `npm run check:arch` passa — *Verificação:* `check:arch`

- [ ] **Não funcional:** `GET /api/product-catalog/lookup` p95 ≤ 500 ms no servidor, 20 chamadas, conta com 5.000 produtos e 2 unidades (alvo "Desempenho, lista" do destino §14; p95 = 19º valor) — *Verificação:* `productCatalog.lookup.integration.test.ts`

## Fora de escopo

- **Lote e validade por lote** (§9). Aviso de estoque baixo por e-mail (é do nó `ALERTAS-ASSINATURAS`; lacuna
  `L-20261222-180614-b384`).
- Quantidade fracionada, conversão entre unidades e código de balança (peso ou preço no código).
- Atributos de variação além de cor e tamanho; preço diferente por variação na geração (edita-se depois, por linha).
- Pedido de compra automático pelo mínimo. Etiqueta e impressão de código de barras.
- Abrir qualquer rota ao funcionário. Custo, inventário e produto de uso interno (BRIEF do estoque com valor).
- Mudar a mensagem ou as regras de apagar produto (`ProductModule.ts:39-60`). Compra e entrada de nota para produto
  inativo seguem como hoje.

## 3. Contratos (esboço Zod)

```ts
// GET /api/product-catalog/lookup
const LookupQuery = z.object({
  code: z.string().trim().min(1).max(64),
  unitId: z.string().cuid().optional(),
}).strict();

const LookupResponse = z.object({
  match: z.enum(['barcode', 'sku']),
  product: z.object({
    id: z.string(), name: z.string(), brand: z.string().nullable(),
    sku: z.string().nullable(), barcode: z.string().nullable(),
    unitOfMeasure: z.string(),                 // 'UN' quando ausente na linha
    usageType: z.string().nullable(), isActive: z.boolean(),
    variantGroup: z.string().nullable(), color: z.string().nullable(), size: z.string().nullable(),
  }).strict(),
  productUnit: z.object({                      // null sem unitId ou sem linha para a unidade
    id: z.string(), unitId: z.string(),
    salePrice: z.number().nullable(),          // como está gravado no catálogo
    stock: z.number().int(), reserved: z.number().int(), available: z.number().int(),
    reorderPoint: z.number().int().nullable(),
    nextExpiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),  // o dia escrito
    expired: z.boolean(),                      // dia escrito < hoje no fuso da unidade (CP-11)
  }).strict().nullable(),
}).strict();
// Item de venda e finalização (CP-11): 400 PRODUCT_EXPIRED { productId, productName, unitId, nextExpiryDate }
// 400 VALIDATION_ERROR · 404 PRODUCT_CODE_NOT_FOUND · 409 PRODUCT_CODE_AMBIGUOUS { candidates: [{id,name,match}] (até 5) }

// POST /api/product-catalog/products/:productId/variants
const CreateVariantsBody = z.object({
  colors: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  sizes: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  origin: z.object({ color: z.string().trim().max(40).optional(),
                     size: z.string().trim().max(40).optional() }).strict().optional(),
  copyFiscalProfile: z.boolean().default(true),
}).strict().refine((b) => b.colors.length + b.sizes.length > 0, 'informe cor ou tamanho');
// combinações = cores × tamanhos (ou a lista única); mais de 100 → 400 TOO_MANY_VARIANTS

const CreateVariantsResponse = z.object({
  variantGroup: z.string(),
  created: z.array(z.object({ id: z.string(), name: z.string(),
                              color: z.string().nullable(), size: z.string().nullable() }).strict()),
  skipped: z.array(z.object({ color: z.string().nullable(), size: z.string().nullable() }).strict()),
  fiscalProfiles: z.object({
    copied: z.number().int(),
    missing: z.array(z.string()),              // ids de variação sem perfil
    skippedReason: z.enum(['NO_SOURCE_PROFILE', 'NO_FISCAL_PERMISSION', 'NOT_REQUESTED']).nullable(),
  }).strict(),
}).strict();

// POST /api/product-catalog/products/:productId/variants/fiscal-profiles  (corpo vazio)
// → { copied: number, missing: string[] }

// Campos novos nas tabelas dinâmicas (ISchemaField)
// products:     isActive (boolean, default true) · barcode (string, unique, regex) · unitOfMeasure (string, 1–6, default 'UN')
//               variantGroup (string, hidden, readOnly) · color (string, ≤40) · size (string, ≤40)
// productUnits: reorderPoint (number integer ≥ 0) · nextExpiryDate (date)

// Perfil fiscal (CP-18): cEan e uCom → .nullable().optional(); nulo = vale o cadastro
```

**Lançamentos:** nenhum item deste BRIEF gera, muda ou estorna lançamento contábil. Não há conta nova.

### Bordas

| Borda | Inativar / reativar | Busca por código | Gerar variações | Repasse ao cadastro (CP-20) |
|---|---|---|---|---|
| Dado antigo | sem `isActive` = ativo | sem `barcode`: acha por `sku`; sem `unitOfMeasure`: responde `UN` | origem sem `variantGroup` vira o grupo | perfil com valor segue valendo até o script rodar |
| Repetição | gravar o mesmo valor não muda nada | leitura pura | combinação existente é pulada (`skipped`) | 2ª execução não grava |
| Concorrência | critério 8: os dois desfechos são válidos | não escreve | conferência e criação na mesma transação; o SQLite deixa um escritor por vez (critério 31) | um processo por vez (script); `--dry-run` antes |
| Uso errado | id que não existe → 404; `isActive` não booleano → 400 | `code` vazio/longo → 400; nada achado → 404; dois achados → 409 | listas vazias → 400; > 100 → 400; id de outra conta → 404 | conta sem tabela → pulada e listada |
| Quem pode | quem gerencia dados da tabela (`canManageData`); hoje, o dono | dono da conta; funcionário 403 (gate) | `canManageData` em `products`; perfil fiscal exige a permissão contábil | operador do servidor |
| Contagem e limite | serviços citados no erro: até 5 (só impresso) | candidatos no 409: até 5 (só impresso) | 20 por lista e 100 combinações por chamada (**recusa**) | sem limite; relatório por linha |
| Efeito ao lado | nenhum registro apagado; versão da linha pelo motor | nenhum | linhas de `productUnits` pelo `ProductAutoStockPlugin`; perfis fiscais pelo CP-24; 1 evento de auditoria | grava `products` e anula campos do perfil; arquivo de relatório |
| Formato gravado | `isActive: false` | — | `variantGroup` = id do produto de origem | relatório JSON por linha: conta, produto, antes, depois, `status` |

## 4. Dado que já existe e como reverter

- **Campos novos:** aditivos e opcionais. Produto antigo segue válido sem eles (ativo, `UN`, mínimo 5, sem validade,
  sem variação). O script do CP-2 só acrescenta campo ao esquema; reverter o código deixa os campos órfãos, sem dano.
- **Inativo:** nada é apagado. Reverter o PR faz os inativos voltarem a aparecer (o valor gravado fica).
- **Variações:** são produtos comuns. Reverter o PR deixa as linhas criadas como produtos soltos.
- **CP-PR-4:** a migration não volta com o revert. Reverter o código com perfis nulos **quebra a emissão desses
  produtos** (a montagem espera texto). Ordem de volta: `--undo` do CP-20 com o relatório, depois o revert. Por isso o
  relatório é guardado fora do repositório, junto do backup do dia.
- **Mínimo:** quem não preencher não vê diferença (padrão 5).

## 5. Testes-guarda (falham antes da mudança)

| Teste | Hoje |
|---|---|
| Data que não existe (CP-0) | `2027-02-30` é aceito e gravado como 2 de março |
| Critério 12 (`REORDER_POINT_INVALID`) | o motor aceita `2.5` em campo `integer` |
| Critério 36 (`PRODUCT_EXPIRED` ao finalizar) | a venda finaliza: nada lê validade |
| Critério 2 (`PRODUCT_INACTIVE`) | o item é gravado: não há leitura de `isActive` em `saleItems.ts` |
| Critério 10 (mínimos diferentes por unidade) | as duas linhas aparecem ou somem juntas (5 fixo) |
| Critério 18 (`BARCODE_INVALID`) | o campo não existe; nada valida dígito |
| Critério 24 (nota lê o cadastro) | `nfeMontagem.ts:247` só conhece `perfil.cEan` |
| Critério 29 (repetir não duplica) | a rota não existe |

## 6. Forks, respostas do Odoo e escolhas

### Forks RESPONDIDOS pelo dono (chat, 22/12/2026, 12º questionário, 1º bloco)

| Fork | Pergunta | Fala literal | O que vale |
|---|---|---|---|
| **F-CP-1** (arquitetura, toca a nota) | Onde ficam o código de barras e a unidade de medida do produto? | "No cadastro do produto (Recomendado)" | Os dois campos moram em `products` (CP-13, CP-15). O perfil fiscal guarda os dois só como exceção opcional; vazio vale o cadastro, como já é com o nome (`FiscalDocumentEmissionService.ts:1182`). Custo aceito: migration que recria a tabela do perfil, mudança na emissão com revisor e script de repasse (CP-PR-4) |
| **F-CP-2** (lei + produto) | Produto com a validade gravada vencida: a venda deixa passar? | "Recusar até corrigir a data (Recomendado)" | A venda recusa o item e a finalização enquanto a data gravada estiver vencida (CP-11). Custo aceito: data desatualizada trava a venda daquele produto até alguém com acesso corrigir. Base lida: CDC, art. 18, § 6º, I; Lei 8.137/1990, art. 7º, IX (dossiê `pesquisas-legais/produto-vencido-venda`) |

### RESPONDIDO — D-2026-12-03-ODOO

**Dúvida:** (1) inativar produto com saldo, em venda aberta ou em kit, e reativar; (2) código de barras repetido;
(3) trocar a unidade de medida com saldo; (4) mínimo por produto e por local; (5) variação de produto que já tem venda
e saldo; (6) dígito do código; (7) vencido: vende ou avisa.
**Fonte:** (1) a (5) Odoo; (5) também ERPNext, como contexto; (6) nenhum dos dois; (7) Odoo avisa e deixa vender, mas o ponto é de lei
brasileira e o dono decidiu recusar (F-CP-2).
**Regra adotada:**
1. Inativar é um campo do produto. Recusa só se o produto está num combo, citando os combos. Com saldo, inativa, e o
   produto inativo com saldo continua aparecendo no estoque. Inativar e reativar levam junto as regras de mínimo.
2. Código de barras é único por empresa; a gravação recusa e diz qual produto já usa.
3. Trocar a unidade é aceito quando todo movimento usou a unidade do produto; os movimentos passam à unidade nova, sem
   conversão. Se houve movimento em outra unidade, recusa e manda criar outro produto.
4. O mínimo é por produto e por local de estoque, único por par.
5. Cada variação tem código, código de barras e saldo próprios. Variação já usada não é apagada, é arquivada
   (`inferido`: li `_unlink_or_archive`, não o caminho inteiro de mudar atributo).
**Sem resposta:** (6): nenhum código confere o dígito no cadastro. Venda aberta ao inativar: nada trata.
**Contexto (não é regra):** ERPNext recusa transformar em modelo ou variação um item que já tem movimento de estoque
("crie outro item") e recusa item desativado em transação nova. ERPNext recusa lote vencido em saída de estoque.
**Opções configuráveis:** validade por produto (`use_expiration_date`), desligada de fábrica.
**Onde vi:** `odoo/odoo@b90af5a` (20.0) — `addons/product/models/product_product.py:64-66`, `:381-443`, `:906-925`,
`:969-1000`; `product_template.py:848-883`; `addons/stock/models/product.py:698-703`, `:779-803`, `:1228`;
`stock_orderpoint.py:38-57`, `:128`, `:158`; `addons/product_expiry/models/stock_picking.py:13-18`;
`addons/pos_stock/static/src/app/services/pos_store.js:178-183`. `frappe/erpnext@d227589` (version-16) —
`erpnext/stock/doctype/item/item.py:1125-1136`, `:1523-1533`; `erpnext/controllers/stock_controller.py:457-469`.
**Busca negativa:** `varrer` em 11 arquivos de `product`, `stock` e `product_expiry` com `_check_barcode|quantities in
stock|still have`: 0 ocorrência de conferência de dígito e de recusa por saldo ao arquivar.
**Configurações e ligações varridas:** `addons/(product_expiry|point_of_sale|pos_stock|sale_stock)/`, 861 arquivos,
termos `expired|is_expired|expiry_picking|product_expiry_alert`. `res_config_settings` e `views/` de `product`:
**não varri**.
**Não olhei:** `sale` e `sale_stock` ao arquivar produto com pedido aberto; `barcodes` (nomenclatura GS1); a tela de
atributos de variação.
**No Luminaris:** tradução declarada: *combo* → serviço ativo que lista o produto em `associatedProducts` (CP-4);
*local de estoque* → unidade do negócio, na linha `productUnits` (CP-7); *variação* → linha de produto com
`variantGroup` (CP-22), porque o motor não tem relação da tabela com ela mesma. Em (3) os nossos movimentos não guardam
unidade, então a troca é sempre aceita e nada é reescrito (CP-15). Diferenças mantidas, por serem comportamento nosso
já implementado: "baixo" é `<=` (o Odoo usa `<`, `stock_orderpoint.py:158`); o mínimo não é apagado nem desligado ao
inativar (o filtro já tira o inativo da conta).

### Escolhas tomadas (rotina; não são fork)

- Nome dos campos: `isActive` (igual a serviços e à tela; o pacote usa `active`, e não foi copiado), `reorderPoint`
  (preset que já existia), `nextExpiryDate`, `barcode`, `unitOfMeasure`, `variantGroup`, `color`, `size`.
- Código interno da loja é o `sku` que já existe. Não nasce campo novo.
- Venda aberta ao inativar: o item que já entrou segue até o fim. Nenhum dos dois ERPs trata; foi escolhido o que não
  prende reserva nem venda.
- Confere-se o dígito do GTIN (padrão GS1). É validação de formato, não regra de produto.
- Mínimo ausente vale 5, para ninguém perder o aviso que tem hoje. Janela de "vencendo": 30 dias, fixa.
- Variação já existente no grupo é pulada, não é erro. Limites de 20 por lista e 100 por chamada.
- Combinação repetida por edição manual de `color`/`size` não é barrada (`compositeUnique` só vale com todos os
  campos presentes, `GovernanceEngine.ts:230`). Efeito: dois produtos com rótulo parecido; sem dano a saldo ou venda.
- Rota nova fica fechada ao funcionário. Abrir é assunto do nó `USUARIOS-DO-TENANT`.

## 7. Pendente de validação externa

1. **Código de uso interno na nota (só para o CP-19): respondido em 23/12/2026**, em
   `pesquisas-legais/gtin-uso-interno-nfe/relatorio.md`. A SEFAZ não o rejeita (as faixas 020–029, 040–049 e 200–299
   estão na tabela de prefixos), mas ele não é a "Numeração Global" que o Ajuste SINIEF 7/05 manda informar. O CP-19
   imprime `SEM GTIN` quando o código do **cadastro** é de circulação restrita; o que está digitado no perfil fiscal
   segue como está. A tela orienta a pôr código da própria loja no `sku`.
2. **Norma sanitária de produto vencido** (ANVISA, vigilância local): não pesquisada. Não muda o CP-11, que já recusa.

## 8. Insumos ausentes e achados fora de escopo

- **Não verificado, vira checagem do item:**
  - CP-23: se o `afterCreate` do `ProductAutoStockPlugin` grava dentro da transação recebida em `{ tx }`. O critério
    30 prova. Se não gravar, a criação das linhas de `productUnits` sobe para o serviço, na mesma transação. O mesmo
    critério prova que o preço copiado some junto quando uma linha falha.
  - CP-12: custo do `findRowsByFieldValue` com 5.000 produtos (não há índice por campo). O critério não funcional
    mede. Estourando, a saída é índice de expressão por migration, em PR próprio.
  - CP-24: como a emissão recusa produto sem perfil fiscal (li o desenho para serviço, `:850`; para produto é
    `inferido`).
  - CP-9: se a tela genérica envia `YYYY-MM-DD` puro para campo `date`.
- **Achados fora de escopo (na caixa):**
  - `L-20261222-180613-435f` — lote e validade por lote, BRIEF próprio (§9).
  - `L-20261222-180614-b384` — aviso de estoque abaixo do mínimo por e-mail, no nó `ALERTAS-ASSINATURAS`.
  - `L-20261222-180614-e5ef` — pacote inativo só é barrado na tela; a API aceita o item.

## 9. Lote e validade: onde foi cortado

Controle por lote pede uma dimensão nova no saldo (`productUnits` tem um número só por produto e unidade) e nos
movimentos, e toca o subrazão do estoque com valor. Não cabe neste BRIEF nem em PR de 800 linhas.

- **Fica aqui (versão pequena):** CP-9 e CP-10, uma data por produto e unidade, e a recusa na venda pelo CP-11 (por produto e unidade, não por lote).
- **Vai para `BE-INCR-LOTE-VALIDADE`** (ainda sem nó nem autorização; lacuna `L-20261222-180613-435f`): lote e data na
  entrada, saldo por lote, saída pelo que vence primeiro, lote no item da venda, recusa ou aviso **por lote**, baixa de
  vencido como perda e rastreio. Depende deste BRIEF e do estoque com valor na `main`.

## 10. Fases e PRs

| PR | Itens | Testam-se juntos porque | Handoff da sessão |
|---|---|---|---|
| **CP-PR-0** data que não existe | CP-0 | uma regra só, no motor de tabelas | no fim |
| **CP-PR-1** inativo | CP-1 a CP-6 | o campo, a recusa na venda e os filtros são um efeito só | após o critério 9 |
| **CP-PR-2** mínimo e validade | CP-7 a CP-11 | os dois campos vivem em `productUnits`; a recusa na venda só se prova com a data gravada | após o critério 14 (tela) e de novo após o 42 (venda) |
| **CP-PR-3** código, unidade e busca | CP-12 a CP-17 | a busca só se prova com o campo e a validação | após o critério 22 |
| **CP-PR-4** nota lê o cadastro | CP-18 a CP-21 | migration, emissão e repasse só fazem sentido juntos | após o critério 27 |
| **CP-PR-5** variação | CP-22 a CP-25 | gerar, repetir e copiar perfil são uma rota | após o critério 33 |
| **CP-PR-6** planilha | CP-26 | — | no fim |

Nenhum PR precisa de `integration/*`: cada um entra sozinho sem quebrar a `main`. Entre o CP-PR-3 e o CP-PR-4 o
código de barras existe em dois lugares e a nota ainda lê o perfil; é etapa declarada, fechada pelo CP-20.

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes |
|---|---|---|---|
| CP-PR-0 | os 2 itens "Data que não existe" | `cd server && npx jest src/features/dynamicTables/services/__tests__/SchemaValidator --selectProjects unit` | a conferência vem antes da conversão; valor já gravado segue válido; formato gravado igual ao de hoje; `DynamicTableService.ts` sem diff |
| CP-PR-1 | critérios 1 a 9 | `cd server && npx jest src/features/dynamicTables/rules/plugins --selectProjects integration --runInBand` e `npm run check:arch` | `DynamicTableService.ts` sem diff; o plugin novo só usa `ctx.repository`; nenhuma linha apagada; `isActive` ausente = ativo em toda leitura |
| CP-PR-2 | critérios 10 a 14 e 35 a 42 | `cd my-app && npx vitest run features/dashboard/category-views/inventory` e `cd server && npx jest src/features/dynamicTables/rules/plugins/__tests__/salesPlugin.expiredProduct --selectProjects integration --runInBand` | nenhum `5` literal na regra de baixo; data lida pelo dia escrito; "hoje" no fuso da unidade; a recusa vem antes de qualquer gravação; devolução e cancelamento nunca são recusados; venda finalizada não muda |
| CP-PR-3 | critérios 15 a 22 e o não funcional | `cd server && npx jest src/features/integration/services/__tests__/productCatalog --selectProjects integration --runInBand` | policy antes da leitura; conta alheia responde 404; família fechada no gate; nenhum serviço Prisma no plugin |
| CP-PR-4 | critérios 23 a 27 | `cd server && npx jest src/features/accounting/services/__tests__/fiscalEmission.catalogSource --selectProjects integration --runInBand` | XML igual para perfil preenchido; sem `uCom`, bloqueia e não cria documento; o repasse nunca anula valor diferente do cadastro |
| CP-PR-5 | critérios 28 a 33 | `cd server && npx jest src/features/integration/services/__tests__/productCatalog.variants --selectProjects integration --runInBand` | tudo ou nada na criação; o produto de origem mantém id, vendas e saldo; a cópia do perfil roda depois do commit e é retomável |
| CP-PR-6 | critério 34 | `cd server && npx jest src/features/integration/services/__tests__/CadastroImport.products --selectProjects integration --runInBand` | mesma validação da tela; `unidade` segue sendo a unidade do negócio |

### Fichas

| PR | Branch | Destino | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|---|---|
| CP-PR-0 | `dev/cadastro-produto-data-inexistente` | `main` | qualquer PR que edite `SchemaValidator.ts` (a hora gravada sem fuso, `L-20261223-034449-c316`, mexe no mesmo trecho) | nenhuma | 2 arquivos, ~70 linhas | revisor: motor de tabelas, alcança todos os módulos | Data que não existe passa a dar erro em qualquer tabela | `git revert`; volta a aceitar e trocar o dia |
| CP-PR-1 | `dev/cadastro-produto-inativo` | `main` | PRs do estoque com valor (aba de estoque, `StockMovementsApplyPlugin`); PRs que editem `SalesPlugin.ts` (venda parcelada, pagamento misto) | nenhuma | 15 arquivos, ~720 linhas | verde; revisor se `classe-risco` pedir | Produto pode ser inativado. Rodar `product-catalog-rollout` uma vez no servidor | `git revert`; os campos ficam órfãos e os inativos voltam a aparecer |
| CP-PR-2 | `dev/cadastro-produto-minimo-validade` | `main` | aba de estoque (estoque com valor); `ProductModule.ts` (CP-PR-1, 3 e 5); `SalesPlugin.ts` (CP-PR-1, venda parcelada, pagamento misto, venda de balcão) | CP-PR-0 e CP-PR-1 na `main` (recusa da data; script de rollout, `ProductCatalogPlugin.ts` e `SalesPlugin.ts`) | 16 arquivos, ~810 linhas (1 arquivo e 10 linhas acima do teto: a conferência do inteiro mora no plugin; dividir separaria o campo da regra que o guarda) | revisor: regra de venda com base em lei | Mínimo e validade por unidade; produto vencido não entra em venda. Rodar o rollout de novo e avisar o salão antes: data antiga errada passa a travar | `git revert`; o 5 fixo volta e a venda deixa de conferir validade (as datas ficam gravadas) |
| CP-PR-3 | `dev/cadastro-produto-codigo-busca` | `main` | `routes/index.ts`, `factory.ts`, `tenantMemberGate.ts` (importação, sessão segura); `ProductModule.ts` | CP-PR-1 na `main` | 15 arquivos, ~780 linhas | revisor: rota nova e acesso | Código de barras e unidade no cadastro; busca por código pronta para o balcão. Rodar o rollout | `git revert`; os valores digitados ficam órfãos |
| CP-PR-4 | `dev/cadastro-produto-nota-le-cadastro` | `main` | `FiscalDocumentEmissionService.ts` e `schema.prisma` (qualquer PR fiscal aberto) | CP-PR-3 na `main` | 15 arquivos, ~690 linhas, fora os contratos gerados | revisor obrigatório: fiscal e migration | Migration antes do código. Depois: `--dry-run` do repasse, ler o relatório, rodar de verdade e guardar o relatório com o backup | `--undo` com o relatório e **depois** `git revert`; a migration fica (aceitar nulo não perde dado) |
| CP-PR-5 | `dev/cadastro-produto-variacoes` | `main` | `ProductModule.ts`; lista de produtos (CP-PR-1 e 3); `auditCanonical.ts` | CP-PR-1 e CP-PR-3 na `main` (copia `unitOfMeasure`) | 15 arquivos, ~790 linhas | revisor: rota nova e escrita no perfil fiscal | "Criar variações" na lista. Rodar o rollout | `git revert`; as variações criadas ficam como produtos soltos |
| CP-PR-6 | `dev/cadastro-produto-planilha` | `main` | arquivos do PR-2 da importação por planilha | código da importação (PR-2 de lá) e CP-PR-1 a 3 na `main` | 5 arquivos, ~250 linhas | verde | Planilha de produtos aceita 4 colunas novas | `git revert` |

## 11. Dependências de merge

- CP-PR-0 · antes · do CP-PR-2: sem ele a validade `30/02` é gravada como 2 de março e o critério 14 não passa. Não depende de nenhum e pode sair primeiro.
- CP-PR-1 · antes · do CP-PR-2 ao CP-PR-6: traz o script de rollout e o `ProductCatalogPlugin`, que os outros estendem.
- CP-PR-2 · antes · da tela de recusa da venda de balcão: o código `PRODUCT_EXPIRED` e o campo `expired` nascem aqui (o `expired` da busca, no CP-PR-3).
- CP-PR-3 · antes · do CP-PR-4: a emissão leria um campo que não existe e toda nota sairia `SEM GTIN`.
- Migration do CP-18 · antes · do código do CP-PR-4: o serviço gravaria nulo em coluna obrigatória.
- Script do CP-20 · logo depois · do CP-PR-4: sem ele os perfis antigos seguem valendo e o cadastro fica vazio (não quebra, só adia).
- PR-2 da importação por planilha · antes · do CP-PR-6: não há leitor de planilha para estender.
- Estoque com valor · sem ordem · com o CP-PR-1 e o CP-PR-2: mesma tela; quem entrar depois resolve o conflito pelas fichas.

## 12. Write-set

- **CP-PR-0:** `server/src/features/dynamicTables/services/SchemaValidator.ts`,
  `server/src/features/dynamicTables/services/__tests__/SchemaValidator.impossibleDate.test.ts` (novo).
- **CP-PR-1:** `server/src/features/dynamicTables/domain/presets/modules/product/ProductModule.ts`,
  `server/src/features/dynamicTables/rules/plugins/ProductCatalogPlugin.ts` (novo),
  `server/src/features/dynamicTables/rules/plugins/sales/saleItems.ts`,
  `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts`,
  `server/src/features/integration/services/ProductCatalogRolloutService.ts` (novo),
  `server/src/scripts/product-catalog-rollout.ts` (novo), testes em `…/plugins/__tests__/` e
  `…/integration/services/__tests__/`, `my-app/features/dashboard/category-views/products/**`,
  `my-app/features/dashboard/category-views/inventory/**`,
  `my-app/features/dashboard/category-views/finance/components/sales/create/SaleItemsManager.tsx`,
  `my-app/features/dashboard/components/forms/DynamicForm.tsx` (filtro do CP-6),
  `my-app/public/locales/pt/*.json` e `en/*.json`.
- **CP-PR-2:** `ProductModule.ts`, `ProductCatalogPlugin.ts` (inteiro do CP-7), `server/src/features/dynamicTables/rules/plugins/sales/expiryGuard.ts` (novo),
  `SalesPlugin.ts`, `sales/saleItems.ts`, `SaleItemsManager.tsx`,
  `my-app/features/dashboard/category-views/inventory/**` (com `lowStock.ts` e `expiry.ts` novos), `my-app/features/dashboard/category-views/products/components/UnitStockRow.tsx`, locales.
- **CP-PR-3:** `ProductModule.ts`, `ProductCatalogPlugin.ts`, `server/src/lib/gtin.ts` (novo),
  `server/src/features/integration/services/ProductCatalogService.ts` (novo),
  `server/src/features/integration/dtos/ProductCatalogDto.ts` (novo),
  `server/src/features/integration/policies/ProductCatalogPolicy.ts` (novo),
  `server/src/controllers/productCatalogController.ts` (novo), `server/src/routes/productCatalog.ts` (novo),
  `server/src/routes/docs/product-catalog.paths.ts` (novo), `my-app/features/dashboard/category-views/products/**`,
  locales.
- **CP-PR-4:** `server/prisma/migrations/*_product_fiscal_profile_catalog_source/**`,
  `server/src/features/accounting/dtos/ProductFiscalProfileDto.ts`,
  `server/src/features/accounting/services/ProductFiscalProfileService.ts`,
  `server/src/features/accounting/services/FiscalDocumentEmissionService.ts`,
  `server/src/scripts/product-catalog-fiscal-backfill.ts` (novo),
  `server/src/features/accounting/repositories/IProductFiscalProfileRepository.ts` (tipo),
  `my-app/features/accounting/components/ProductFiscalProfilesPanel.tsx`,
  `my-app/features/accounting/lib/productFiscalProfileForm.ts`, `my-app/lib/services/productFiscalProfile.service.ts`,
  contratos gerados (`my-app/types/contracts/accounting/ProductFiscalProfileDto.gen.ts`), locales.
- **CP-PR-5:** `ProductModule.ts`, `ProductCatalogService.ts`, `ProductCatalogDto.ts`, `productCatalogController.ts`,
  `routes/productCatalog.ts`, `routes/docs/product-catalog.paths.ts`,
  `my-app/features/dashboard/category-views/products/**`, locales.
- **CP-PR-6:** `server/src/features/integration/services/cadastroImport/**`.
- **Registros (choke points da PAR-001):** `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/middleware/tenantMemberGate.ts`, `server/src/features/dynamicTables/rules/RuleRegistry.ts`,
  `server/prisma/schema.prisma`, `server/src/features/accounting/domain/audit/auditCanonical.ts`.

## 13. Frase de `executa`

> Executa o BE-INCR-CADASTRO-PRODUTO: CP-PR-0 a CP-PR-6, na ordem do §11.
