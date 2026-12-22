# BE-INCR-IMPORTACAO-PLANILHA — clientes, produtos, serviços e estoque por planilha (BRIEF)

> **Verdade:** o primeiro cliente digita a base inteira; a importação que existe só serve à contabilidade e não lê o CSV que o Excel brasileiro salva (separador `;`).
> **Risco:** "desfazer" não tem regra em nenhum dos dois ERPs consultados, e a retenção do arquivo com CPF é ponto de lei. Os dois estão como fork `PENDENTE`.

> Sessão `sessao-planejamento`, 22/12/2026. Servidor e tela no mesmo BRIEF (regra da rodada
> [[D-2026-12-22-LIDER-DE-MERCADO]]). Nó: [BE-INCR-IMPORTACAO-PLANILHA](../plano/nos/BE-INCR-IMPORTACAO-PLANILHA.md).
> Não traz código nem `executa`. Nenhum fork se auto-ratifica.

## Resumo para o dono

1. O cliente baixa um modelo, preenche no Excel e envia. Vale CSV e XLSX.
2. Antes de gravar, vê a prévia: quantas linhas criam, quantas atualizam, quantas têm erro e qual erro.
3. Enviar o mesmo arquivo de novo não duplica.
4. Estoque entra com custo, pelo estoque inicial do outro BRIEF.
5. Você decide 4 pontos (§6): a chave de quem não tem CPF nem código, o desfazer, a guarda do arquivo e o teto de linhas.

## 0. Contexto fixo

- **Item a planejar:** lacuna `L-20261222-114014-1bf5` (função, G3).
- **Autorização:** dono, chat, 22/12/2026, 2º questionário (#1736), onda 1: "Importação por planilha". E, do 1º:
  "Plano agora, código depois (Recomendado)". **Cobre exatamente o item?** Sim, para o BRIEF. Código pede `executa`.
- **Insumos lidos:**
  - `server/src/features/accounting/services/DataExchangeImportService.ts:74-195` (envio, validação, job, linhas).
  - `server/src/features/accounting/models/DataExchange.model.ts:1-70` (tipos e estados).
  - `server/src/lib/spreadsheet.ts:13-118` (leitor de CSV e XLSX).
  - `server/src/routes/accounting.ts:328-336` (rotas).
  - `server/src/features/dynamicTables/services/DynamicTableService.ts:577`, `:774` (assinaturas de gravação).
  - Presets: `people/CustomerModule.ts:33-49`, `product/ProductModule.ts:18-83`, `service/ServiceModule.ts:18-40`,
    `fields/text/TextPresets.ts:42-143` (campos únicos).
  - Dossiê legal [`estoque-inicial-perda-consumo`](../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md) (LGPD: [D02]).
  - Odoo `odoo/odoo@a01869a` (20.0), `addons/base_import/`; Frappe `frappe/frappe@1e59ebb` (version-16), `core/doctype/data_import/`.
- **Nós vizinhos:**
  - [[BE-INCR-ESTOQUE-COM-VALOR]]: o estoque por planilha chama o estoque inicial dele (`OPENING`).
  - `BE-INCR6-data-exchange` e `ADR-INCR6B-import-idempotency`: o desenho que este BRIEF reusa.
  - `BE-INCR-DT-VERSION-LEDGER`: versões de linha, usadas no desfazer de uma atualização.
  - Lacuna `0ade` (unidade nova só cria 50 linhas de estoque): limita produto por unidade. Ver §8.

## 1. O que o código faz hoje

| Fato | Onde | Grau |
|---|---|---|
| A importação tem dois passos: envia e valida (job `VALIDATED` com linhas e erro por linha); depois confirma | `DataExchangeImportService.ts:86-93`, `:128-195` | verificado |
| Só três tipos, todos contábeis | `DataExchange.model.ts:8-12` | verificado |
| O tipo do job é texto livre no banco: tipo novo não pede migration | `DataExchange.model.ts:20-21` (comentário) | inferido |
| O CSV só separa por vírgula | `spreadsheet.ts:56` | verificado |
| O CSV é lido como UTF-8, sem outra tentativa | `spreadsheet.ts:98` | verificado |
| XLSX já é lido com `exceljs`, que está no projeto. Não precisa de biblioteca nova | `server/package.json:65`; `spreadsheet.ts:100-110` | verificado |
| Só a primeira aba do XLSX é lida | `spreadsheet.ts:90`, `:110` | verificado |
| Teto de 2 milhões de células e envio de até 10 MB | `spreadsheet.ts:35`, `:118` (comentário) | verificado / inferido |
| O arquivo enviado é guardado e não achei rotina que o apague | `DataExchangeImportService.ts:180-182` | inferido |
| A política exigida é a contábil (`canManage`) | `DataExchangeImportService.ts:134` | verificado |
| Gravar linha de tabela dinâmica: `createTableData(user, tableId, dto, options)` | `DynamicTableService.ts:577` | verificado |
| `email`, `cpf`, `taxId` e `sku` são únicos por varredura da aplicação, não por restrição do banco | `TextPresets.ts:42`, `:59`, `:70`, `:143` | verificado |
| Não há rota de importação nas tabelas dinâmicas | lacuna `1bf5` (busca em `32984b0c4`) | inferido |

## 2. O que muda em relação ao desenho contábil

| Ponto | Contábil hoje | Cadastro (este BRIEF) |
|---|---|---|
| Onde grava | `createAccount`/`postEntry` | `DynamicTableService.createTableData`/`updateTableData`, **como o usuário** (sem `isSystem`), para valerem validação, plugins e permissão da tabela |
| Quem chama | serviço contábil | serviço de integração novo, fora do motor. Contrato §2.1: nada entra em `DynamicTableService`, `RuleContext` ou plugin |
| Chave de repetição | hash do arquivo + chave do lançamento (`:430`) | chave por linha (§4) + hash do arquivo |
| Atomicidade | por lançamento, sucesso parcial | por linha, sucesso parcial, em lotes de 500 |
| Permissão | contábil | a de gravar naquela tabela; estoque pede também `canManageInventory` |
| Estoque | — | um ajuste `OPENING` por job, pelo serviço do outro BRIEF |

Reusa sem mudar: tabelas de job e de linha, estados (`VALIDATED`, `COMMITTING`, `COMMITTED`, `PARTIAL`, `FAILED`),
`parseTable`, arquivo de erros (`EXPORT_IMPORT_ERRORS`) e modelo (`EXPORT_TEMPLATE`).

## 3. Checklist de comportamentos

Cada item vira um commit com o id no título (`IP-1`…).

**Leitor de planilha (vale também para a importação contábil)**

- **IP-1** — Separador: detecta `;`, `,` ou tabulação pela linha de cabeçalho (o que der mais colunas; empate fica com
  `;`). Regra do Odoo (`base_import.py:640-657`).
- **IP-2** — Codificação: tira o BOM; se o arquivo não é UTF-8 válido, lê como Windows-1252. "José" e "Conceição" chegam certos.
- **IP-3** — Número e data do Brasil: `1.234,56` e `1234,56` viram centavos por texto (nunca `float × 100`);
  `31/12/2026` vira data, validada como dia de calendário.
- **IP-4** — Arquivo de erros e modelo em CSV saem com `;` e BOM (abrem certo no Excel brasileiro). Célula que começa
  com `=`, `+`, `-` ou `@` sai com apóstrofo na frente.

**Importação de cadastro (servidor)**

- **IP-5** — Tipos novos: `IMPORT_CUSTOMERS`, `IMPORT_PRODUCTS`, `IMPORT_SERVICES`, `IMPORT_OPENING_STOCK`. A lista de
  jobs contábil (`GET /data-exchange/jobs`) **não** mostra esses tipos.
- **IP-6** — Modelo para baixar: `GET /cadastro-imports/:unitId/templates/:kind?format=csv|xlsx`. Traz o cabeçalho, uma
  linha de exemplo e as colunas obrigatórias marcadas.
- **IP-7** — Enviar e validar: `POST /cadastro-imports/:unitId` (arquivo + `kind` + modo). Cria job `VALIDATED` com
  uma linha por registro, cada uma `VALID` ou `INVALID`, com a ação prevista (`CREATE`, `UPDATE`, `SKIP`) e os erros.
- **IP-8** — Validação por tipo (tabela do §4): obrigatório, tamanho, CPF/CNPJ com dígito verificador, e-mail, UF,
  número não negativo, chave repetida dentro do arquivo, unidade que não existe.
- **IP-9** — Identificar "o mesmo" (§4) e modo do envio: `CREATE_AND_UPDATE` (padrão) ou `CREATE_ONLY` (existente vira
  `SKIP`). Célula vazia **não apaga** valor que já existe.
- **IP-10** — Confirmar em lotes: `POST …/jobs/:jobId/commit` grava até 500 linhas `VALID` ainda não gravadas e
  devolve quantas faltam. A tela chama até zerar. Chamar de novo depois do fim devolve o mesmo resultado.
- **IP-11** — Mesmo arquivo de novo (mesmo hash, mesmo tipo, job anterior `COMMITTED` ou `PARTIAL`): o envio responde
  409 `FILE_ALREADY_IMPORTED` com a data e o job anterior. O operador pode forçar; aí vale a chave por linha.
- **IP-12** — Unidade: coluna `unidade` (nome exato) em clientes e produtos; vazia usa a unidade da sessão. Preço do
  produto grava na linha `productUnits` daquela unidade.
- **IP-13** — Estoque por planilha: colunas `sku_ou_codigo`, `quantidade`, `custo_unitario`, e a data de corte no
  envio. A confirmação cria **um** ajuste `OPENING` com `adjustmentId` derivado do job. Produto que não existe é erro
  de linha. Lote não se aplica: é um ajuste só, até 500 linhas.
- **IP-14** — Desfazer (depende do F-IP-2): `POST …/jobs/:jobId/undo`. Linha criada é desativada (soft-delete) se
  nada a usa; linha atualizada volta à versão anterior; estoque é estornado. O que não pôde voltar sai listado.
- **IP-15** — Guarda do arquivo (depende do F-IP-3): o arquivo bruto é apagado ao fim da confirmação e, sem
  confirmação, 7 dias depois do envio. As linhas de prévia perdem os dados pessoais 30 dias depois; ficam contagem,
  hash e chaves internas.
- **IP-16** — Auditoria: `cadastro_import.uploaded`, `.committed`, `.undone` na allowlist do `auditCanonical.ts`, no
  mesmo commit. Payload só com tipo, contagens e hash: **nenhum** nome, CPF, e-mail ou telefone.
- **IP-17** — OpenAPI e snapshot de shape dos DTOs.

**Tela**

- **IP-18** — Botão "Importar" nas listas de clientes, produtos e serviços e na aba de estoque. Abre o mesmo
  assistente de 3 passos: baixar modelo e enviar → prévia → resultado.
- **IP-19** — Prévia: totais (criar, atualizar, pular, erro), filtro "só erros", tabela com linha do arquivo, campo e
  mensagem, e botão "baixar erros".
- **IP-20** — Confirmação com barra de progresso por lote; se a rede cair, "continuar" retoma do ponto.
- **IP-21** — Aviso antes de enviar clientes: "A planilha tem dados pessoais. Envie só o que você usa para atender."
- **IP-22** — Estados: vazio, carregando, erro com "tentar de novo", sem permissão. 375 px. Só teclado. `pt` e `en`.

## Critérios de aceite (DoR)

1. **Dado** uma planilha CSV com `;`, em Windows-1252, com 3 clientes válidos ("José", CPF válido, e-mail), **quando** o operador envia e confirma, **então** existem 3 clientes novos com o nome acentuado certo e o CPF só com dígitos — *Verificação:* `*.integration.test.ts`
2. **Dado** o critério 1 concluído, **quando** o mesmo arquivo é enviado de novo, **então** a resposta é 409 `FILE_ALREADY_IMPORTED`; **e quando** o operador força, **então** a prévia mostra 3 `UPDATE` e, confirmado, continuam existindo 3 clientes — *Verificação:* `*.integration.test.ts`
3. **Dado** um arquivo de produtos com 5 linhas, uma com `sku` repetido no arquivo e uma com preço `abc`, **quando** enviado, **então** a prévia traz 3 `VALID` e 2 `INVALID`, cada inválida com número da linha, campo e mensagem; **e quando** confirmado, **então** só as 3 válidas são gravadas e o job fica `PARTIAL` — *Verificação:* `*.integration.test.ts`
4. **Dado** um job com 1.200 linhas válidas, **quando** a tela chama `commit` três vezes, **então** as respostas trazem `remaining` 700, 200 e 0, e existem 1.200 registros; **e quando** chama a quarta vez, **então** nada novo é gravado — *Verificação:* `*.integration.test.ts`
5. **Dado** um `commit` interrompido depois de 300 linhas (falha injetada), **quando** a tela chama `commit` de novo, **então** as 300 não são gravadas outra vez e o job termina com a contagem total certa — *Verificação:* `*.integration.test.ts`
6. **Dado** um cliente já cadastrado com telefone e uma linha do arquivo com o mesmo CPF e telefone vazio, **quando** confirmado em `CREATE_AND_UPDATE`, **então** o telefone do cadastro não muda — *Verificação:* `*.integration.test.ts`
7. **Dado** um arquivo de estoque com 2 produtos existentes (10 un. a R$ 12,00 e 5 un. a R$ 8,00) e um `sku` desconhecido, **quando** enviado, **então** a prévia marca o desconhecido como erro; **e quando** confirmado, **então** existe um ajuste `OPENING` de 2 linhas, total R$ 160,00, e confirmar de novo não cria outro — *Verificação:* `*.acceptance.test.ts`
8. **Dado** um arquivo com 5.001 linhas de dados, **quando** enviado, **então** 400 `IMPORT_TOO_MANY_ROWS`, sem job e sem arquivo guardado — *Verificação:* `*.integration.test.ts`
9. **Dado** um arquivo só com o cabeçalho, ou sem a coluna obrigatória `nome`, **quando** enviado, **então** 400 com a coluna que falta, sem job — *Verificação:* `*.test.ts` (unit)
10. **Dado** um usuário sem permissão de gravar na tabela de clientes, **quando** envia `IMPORT_CUSTOMERS`, **então** 403 e nenhum job; **e dado** um job de outra empresa, **quando** consultado, **então** 404 — *Verificação:* `*.integration.test.ts`
11. **Dado** a coluna `unidade` com um nome que não existe, **quando** enviado, **então** a linha é `INVALID` com "unidade não encontrada"; **e dado** `unidade` vazia, **então** o registro nasce na unidade da sessão — *Verificação:* `*.integration.test.ts`
12. **Dado** a gravação de uma linha recusada pela tabela (campo único já usado por outro registro), **quando** o lote roda, **então** só aquela linha fica `FAILED` com a mensagem da tabela e o lote segue — *Verificação:* `*.integration.test.ts`
13. **Dado** um arquivo confirmado, **quando** a confirmação termina, **então** o arquivo bruto não está mais no armazenamento; **e dado** um job `VALIDATED` com 8 dias, **quando** a limpeza roda, **então** o arquivo e as linhas somem (vale se o F-IP-3 for (a)) — *Verificação:* `*.integration.test.ts`

- [ ] O arquivo de erros baixado abre no Excel brasileiro com acentos e colunas separadas, e nenhuma célula começa com `=`, `+`, `-` ou `@` sem apóstrofo — *Verificação:* `*.test.ts` (unit)
- [ ] A importação contábil que já existe continua passando nos testes dela depois do IP-1 a IP-3, e passa a aceitar CSV com `;` — *Verificação:* `*.integration.test.ts`
- [ ] Nenhum evento de auditoria do fluxo carrega nome, CPF/CNPJ, e-mail ou telefone — *Verificação:* `*.test.ts` (unit, allowlist)
- [ ] `GET /data-exchange/jobs` não devolve job de cadastro — *Verificação:* `*.integration.test.ts`
- [ ] O assistente mostra os quatro estados, funciona a 375 px sem rolagem horizontal e só com teclado — *Verificação:* `vitest` e `runbook-tela`
- [ ] Toda chave de texto nova existe em `pt` e `en` — *Verificação:* `vitest` (paridade i18n)
- [ ] **Não funcional:** enviar e validar 5.000 linhas de clientes termina em ≤ 15 s, e cada lote de 500 linhas confirma em ≤ 30 s, medido em teste de integração no CI — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Fornecedores, funcionários, agenda, vendas antigas e pacotes: outra fatia.
- Mapear colunas com nome livre (o cabeçalho é o do modelo; aceita os nomes em `pt` e `en`).
- Mais de uma aba no XLSX; formatos `.xls` e `.ods`.
- Importar de outro sistema por API.
- Mudar `DynamicTableService` ou criar gravação em massa no motor.
- Fotos, anexos e campos personalizados que o cliente criou na tabela.
- Valor do estoque fora do `OPENING` (contagem, perda: são do outro BRIEF).

## 4. Colunas, chave e conflito

| Tipo | Colunas (`*` obrigatória) | "O mesmo" é, nesta ordem |
|---|---|---|
| Clientes | `codigo`, `nome`*, `cpf_cnpj`, `email`, `telefone`, `inscricao_estadual`, `cep`, `rua`, `numero`, `complemento`, `bairro`, `cidade`, `uf`, `unidade` | `codigo` → `cpf_cnpj` → `email`. Sem nenhum dos três: sempre cria (a prévia avisa) |
| Produtos | `codigo`, `nome`*, `marca`, `sku`, `categoria`, `uso` (`venda`, `interno`, `ambos`), `preco_venda`, `unidade` | `codigo` → `sku` → F-IP-1 |
| Serviços | `codigo`, `nome`*, `categoria`, `preco`*, `duracao_min`, `ativo` | `codigo` → F-IP-1 |
| Estoque | `sku_ou_codigo`*, `quantidade`*, `custo_unitario`* | o produto pelo `sku` ou `codigo`; o ajuste pelo job |

- `codigo` é o código do cliente na planilha dele (o "External ID" do Odoo, `base_import.py:259-264`). Não vira campo
  da tabela: fica na linha do job, com o id do registro gravado. A importação seguinte procura ali.
- `cpf_cnpj`: tira pontuação. Com 10 ou 13 dígitos (o Excel come o zero à esquerda), completa com zero e só aceita se
  o dígito verificador fechar. Inválido é erro de linha.
- `email` em minúsculas, sem espaço nas pontas.
- **Conflito:** registro encontrado por uma chave e outro registro diferente encontrado por outra (CPF de um, e-mail
  de outro) → linha `INVALID` "chaves apontam para cadastros diferentes". Duas linhas do arquivo com a mesma chave → a
  segunda é `INVALID`.

## 5. Contratos (esboço Zod) e bordas

```ts
const CadastroImportKind = z.enum(['IMPORT_CUSTOMERS', 'IMPORT_PRODUCTS', 'IMPORT_SERVICES', 'IMPORT_OPENING_STOCK']);

const CreateCadastroImportDto = z.object({         // multipart: campo `file` + estes
  kind: CadastroImportKind,
  mode: z.enum(['CREATE_AND_UPDATE', 'CREATE_ONLY']).default('CREATE_AND_UPDATE'),
  force: z.enum(['true', 'false']).default('false'),          // texto: z.coerce.boolean() inverteria "false"
  occurredOn: z.string().optional(),                          // só IMPORT_OPENING_STOCK, AAAA-MM-DD
}).strict();

const CadastroImportJobResponse = z.object({
  id: z.string(), kind: CadastroImportKind,
  status: z.enum(['VALIDATED', 'COMMITTING', 'COMMITTED', 'PARTIAL', 'FAILED', 'UNDONE']),
  totalRows: z.number().int(), validRows: z.number().int(), invalidRows: z.number().int(),
  toCreate: z.number().int(), toUpdate: z.number().int(), toSkip: z.number().int(),
  committedRows: z.number().int(), failedRows: z.number().int(), remaining: z.number().int(),
});

const CadastroImportRowResponse = z.object({
  rowNumber: z.number().int(),                                 // linha do arquivo, contando o cabeçalho como 1
  status: z.enum(['VALID', 'INVALID', 'COMMITTED', 'FAILED', 'SKIPPED', 'UNDONE', 'KEPT']),
  action: z.enum(['CREATE', 'UPDATE', 'SKIP']).nullable(),
  errors: z.array(z.object({ field: z.string(), code: z.string(), message: z.string() })),
});
```

| Rota (`/cadastro-imports/:unitId`) | O que faz |
|---|---|
| `GET /templates/:kind` | modelo |
| `POST /` | envia e valida |
| `GET /jobs/:jobId`, `GET /jobs/:jobId/rows?status=` | resumo e linhas |
| `GET /jobs/:jobId/errors` | arquivo de erros |
| `POST /jobs/:jobId/commit` | grava o próximo lote |
| `POST /jobs/:jobId/undo` | desfaz (F-IP-2) |

| Borda | Resposta |
|---|---|
| Dado antigo | Cadastro digitado antes não tem `codigo`: casa por CPF/CNPJ, e-mail ou `sku`. Jobs contábeis antigos não mudam |
| Repetição | Mesmo arquivo: 409, ou chave por linha se forçado. `commit` repetido: só grava o que falta. `undo` repetido: devolve o resultado do primeiro |
| Concorrência | Dois `commit` do mesmo job ao mesmo tempo: a troca para `COMMITTING` é condicional, o segundo recebe 409 `JOB_BUSY`. Job preso em `COMMITTING` há mais de 5 minutos pode ser retomado. Dois jobs diferentes com a mesma chave: a unicidade da tabela é varredura (`TextPresets.ts:42`); o segundo pode duplicar. Risco declarado, não fechado aqui |
| Uso errado | Sem arquivo, tipo desconhecido, extensão que não é CSV nem XLSX: 400. Job que não existe ou de outra empresa: 404. `commit` em job `FAILED` ou `UNDONE`: 409 `INVALID_STATE` |
| Quem pode | Quem pode gravar na tabela do tipo; estoque pede também `canManageInventory`. Ler job: quem o criou ou quem pode gravar na tabela |
| Contagem | 5.000 linhas de dados por arquivo (500 no estoque); 10 MB; 500 linhas por chamada de `commit`. A conta é por arquivo e não acumula |
| Limite que recusa × só impresso | Os três recusam. Os tempos do critério não funcional são alvo de teste |
| Efeito ao lado | Arquivo bruto no armazenamento; linhas do job; registros nas tabelas dinâmicas (com os plugins delas, por exemplo linha de estoque por unidade ao criar produto); um `StockAdjustment` no tipo estoque; eventos de auditoria |
| Formato gravado | Job com `kind` novo. Linha do job guarda `action`, `targetDataId` (id do registro gravado), `externalCode` e, em `UPDATE`, a versão anterior. Se a tabela de linha não tiver onde guardar, entra coluna nova (migration aditiva): o implementador confere `schema.prisma:996` |

## 6. Forks — todos `PENDENTE`, salvo o marcado

| Fork | Pergunta | Opções | Recomendada | Fonte |
|---|---|---|---|---|
| **Chave com código** | Qual a chave quando a planilha traz identificador? | código da planilha; sem ele, cria | **RESPONDIDO — D-2026-12-03-ODOO**, somado ao que já é nosso: `cpf_cnpj`, `email` e `sku` já são únicos nos presets | `base_import.py:259-264`; `TextPresets.ts:42-143` |
| **F-IP-1** (produto) | Produto sem `sku` e serviço sem `codigo`: o nome serve de chave? | (a) sim: nome igual, sem diferença de maiúscula, acento e espaço (produto: nome + marca) · (b) não: sem chave sempre cria, e só o hash do arquivo evita repetir | **(a)**. Catálogo de salão raramente tem dois itens com o mesmo nome; o Odoo faria (b). Cliente **nunca** casa por nome (homônimo) | Odoo não usa nome como chave; escolha nossa |
| **F-IP-2** (produto) | Existe desfazer? | (a) sim, sem prazo, linha a linha: o que está em uso fica e sai listado · (b) sim, só até 24 h · (c) não: corrige-se com nova planilha | **(a)**. Sem número arbitrário; quem decide é o uso | Odoo e ERPNext **não têm** desfazer de importação (busca abaixo). Sem regra de ERP: é do dono |
| **F-IP-3** (lei) | Quanto tempo o arquivo e a prévia com dado pessoal ficam guardados? | (a) arquivo apagado ao confirmar, ou em 7 dias sem confirmar; dados pessoais da prévia apagados em 30 dias · (b) guardar sem prazo, como o contábil hoje | **(a)**. LGPD art. 16 ("eliminados após o término de seu tratamento") e art. 6º, III (mínimo necessário) [D02]. Os prazos 7 e 30 são proposta, não vêm da lei | Dossiê §1 |
| **F-IP-4** (produto) | Teto de linhas por arquivo | (a) 5.000 · (b) 2.000 · (c) 20.000 | **(a)**, a confirmar pela medição do PR-2: se o lote de 500 passar de 30 s, o teto desce antes do merge | sem medição anterior (`assumido`) |

**Consulta ao Odoo e ao ERPNext**

- **Dúvida:** (1) o que identifica o mesmo registro numa segunda importação; (2) o que acontece em conflito; (3) existe
  desfazer; (4) prévia e lote.
- **Fonte:** (1), (2) e (4) Odoo. (3) nenhum dos dois.
- **Regra adotada (D-2026-12-03-ODOO):** (1) a coluna de identificador externo casa o registro; sem ela, cria.
  (2) com identificador que casa, atualiza (`inferido`: é o `load` do ORM, que não abri). (4) há um "teste de
  importação" que roda tudo e desfaz a transação antes de gravar de verdade, e a importação pode ir em lotes por
  limite de linhas.
- **Sem resposta:** (3) desfazer → F-IP-2, ao dono.
- **Contexto (não é regra):** o Odoo adivinha separador e codificação do CSV. O ERPNext tem três modos (só inserir, só
  atualizar, inserir ou atualizar) e um "desfazer pular linha", que não é desfazer a importação.
- **Opções configuráveis:** separador, codificação, formato de data e de número são opções da tela no Odoo; o padrão é
  detectar.
- **Onde vi:** `odoo/odoo@a01869aaa7a28d94880ef16e344a08c03d3bfdbc` (20.0) — `addons/base_import/models/base_import.py`
  (docstring :138-175; `id` externo :259-264; codificação :618-637; separador :640-657; número :724-745; lote :1182,
  :1577). `frappe/frappe@1e59ebb8121933131de8bea83d58e8e6c80ac43b` (version-16) —
  `frappe/core/doctype/data_import/data_import.json:51-56`, `data_import.js:240`.
- **Busca negativa:** Odoo, `^addons/base_import/(models|static/src|controllers|wizard)/`, termos
  `undo|revert|un[_ -]?import|delete imported`: 23/23 arquivos, 0 ocorrências. Frappe, `^frappe/core/doctype/data_import/`,
  termos `undo|revert|roll[_ -]?back|delete[_ ]imported`: 18/18 arquivos; as ocorrências são `rollback` de erro e
  "Undo skip".
- **Configurações e ligações varridas:** Odoo: `static/src/` do `base_import` entrou na varredura; `res_config_settings`
  não varri. Frappe: o `.js` e o `.json` do doctype; `hooks.py` não varri.
- **Não olhei:** `ir.model.load`; `frappe/erpnext` (a importação é do núcleo Frappe).
- **No Luminaris:** "External ID" vira a coluna `codigo`, guardada na linha do job e não na tabela. O "teste de
  importação" vira o job `VALIDATED`, que já existe. O lote vira o `commit` de 500. Somamos as chaves que os presets
  já tratam como únicas. O nó tem autorização de planejamento; não de construir.

## 7. Pendente de validação externa

1. Base legal para o cliente importar dados pessoais dos clientes dele: é do controlador (LGPD art. 5º, VI e VII;
   art. 39 [D02]). O sistema não a escolhe. A tela só avisa (IP-21). Não há pergunta ao advogado aberta, salvo se o
   dono quiser um termo de aceite: aí é texto jurídico.
2. Prazos de 7 e 30 dias do F-IP-3: proposta de produto dentro do art. 16; a lei não dá número.

## 8. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** não abri o multer da rota (`dataExchangeImportUpload`) para confirmar os 10 MB; o número vem de
  comentário (`spreadsheet.ts:118`).
- **Insumo ausente:** não abri `schema.prisma:933-1010` campo a campo. O implementador confere se a linha do job
  comporta `action`, `targetDataId`, `externalCode` e versão anterior.
- **Insumo ausente:** não medi o custo de 5.000 gravações com varredura de unicidade. Daí o F-IP-4.
- **Insumo ausente:** não confirmei qual validador de CPF/CNPJ reusar; há candidatos em
  `accounting/dtos/AccountingContactDto.ts` e `PartnerDto.ts` (`inferido` pela busca de nome).
- **Vizinha:** lacuna `0ade`. Com mais de 50 produtos, unidade nova fica sem linha de estoque. A importação de
  produtos cria muitos de uma vez: o critério de aceite do PR-2 roda com 60 produtos e 2 unidades e **registra** o que
  achar; não corrige o plugin.
- **Vizinha:** unicidade por varredura (dois jobs ao mesmo tempo podem duplicar). Limite conhecido do motor
  (`TextPresets.ts:42`); fora deste BRIEF.

## 9. Dado que já existe e como reverter

- Cadastros digitados antes continuam como estão. A primeira planilha casa com eles por CPF/CNPJ, e-mail ou `sku`.
- Jobs contábeis antigos não mudam. O leitor de CSV fica mais tolerante (aceita `;`); arquivo com vírgula segue igual.
- **Reverter o código:** `git revert` do squash. Registros já importados **ficam**: desfazem-se pelo `undo` antes do
  revert, ou à mão. Se houve coluna nova na linha do job, ela fica órfã.

## 10. Testes-guarda (falham antes da mudança)

1. `parseTable` com `nome;email\nJosé;a@b.c` em Windows-1252 devolve 2 colunas e "José". Hoje devolve 1 coluna.
2. `POST /cadastro-imports/:unitId` com 3 clientes cria job `VALIDATED`. Hoje é 404.
3. Mesmo arquivo confirmado duas vezes mantém 3 clientes.

## 11. Fases e PRs

Nenhuma peça quebra a `main` sozinha. Não precisa de `integration/*`.

| PR | Itens | O que se testa junto | Onde a sessão fecha |
|---|---|---|---|
| **PR-1** leitor | IP-1 a IP-4 | CSV brasileiro, e a importação contábil intacta | handoff após a regressão contábil |
| **PR-2** cadastro | IP-5 a IP-12, IP-16, IP-17 | do modelo ao `commit` em lotes, para clientes, produtos e serviços | handoff após o critério 5 |
| **PR-3** desfazer e guarda | IP-14, IP-15 | `undo` e limpeza | handoff após o critério 13 |
| **PR-4** estoque | IP-13 | planilha → ajuste `OPENING` | handoff após o critério 7 |
| **PR-5** tela | IP-18 a IP-22 | o assistente contra a API | fecha o nó |

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | critério 1 (leitura) e os dois primeiros itens de checklist | `cd server && npx jest src/lib/__tests__/spreadsheet src/features/accounting/services/__tests__/DataExchange --selectProjects unit integration --runInBand` | arquivo com vírgula e UTF-8 lê igual a antes; dinheiro nunca passa por `float × 100`; teto de células mantido |
| PR-2 | critérios 1 a 6 e 8 a 12 | `cd server && npx jest src/features/integration/services/__tests__/CadastroImport --selectProjects integration --runInBand` e `npm run check:arch` | `DynamicTableService.ts` sem diff; nenhuma gravação com `isSystem`; nenhum dado pessoal em auditoria nem em log; job de outra empresa responde 404; `GET /data-exchange/jobs` não muda de conteúdo |
| PR-3 | critério 13 e o `undo` | o mesmo do PR-2 | `undo` não apaga registro em uso; nunca apaga de verdade (soft-delete); limpeza não toca job contábil |
| PR-4 | critério 7 | `cd server && npx jest src/features/integration/services/__tests__/CadastroImportStock --selectProjects integration --runInBand` | um ajuste por job; `saldo(1.1.3.01)` e subrazão conforme o F-EV-1 ratificado; nenhuma gravação direta em `productUnits.stock` |
| PR-5 | checklist de tela | `cd my-app && npx vitest run features/dashboard/components/import` e `npx tsc --noEmit` | paridade `pt`/`en`; quatro estados; a tela nunca mostra CPF em mensagem de erro global (só na linha) |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-leitor-br` |
| Destino | `main` |
| Sobreposição | nenhuma conhecida em `server/src/lib/spreadsheet.ts`; conferir antes de abrir |
| Dependências | nenhuma |
| Tamanho | cerca de 4 arquivos, 300 linhas |
| Aprovação | revisor: a leitura de dinheiro da importação contábil passa por aqui |
| Depois de pronto | A importação contábil passa a aceitar CSV com `;` e Windows-1252 |
| Se der errado | `git revert`; sem dado gravado |

**PR-2**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-cadastro` |
| Destino | `main` |
| Sobreposição | PRs que editem `lib/factory.ts`, `docs.paths.ts`, `auditCanonical.ts` ou o registro de rotas |
| Dependências | espera o PR-1; F-IP-1 e F-IP-4 ratificados |
| Tamanho | cerca de 15 arquivos, 800 linhas. Se passar, os validadores por tipo (IP-8) saem para PR próprio, antes |
| Aprovação | revisor: dado pessoal e acesso |
| Depois de pronto | Importação de clientes, produtos e serviços funciona pela API |
| Se der errado | `git revert`; registros já importados ficam; coluna nova, se houve, fica órfã |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-desfazer-guarda` |
| Destino | `main` |
| Sobreposição | nenhuma além do PR-2 |
| Dependências | espera o PR-2; F-IP-2 e F-IP-3 ratificados |
| Tamanho | cerca de 8 arquivos, 450 linhas |
| Aprovação | revisor: apaga dado e trata lei |
| Depois de pronto | O arquivo com dado pessoal deixa de ficar guardado; existe desfazer |
| Se der errado | `git revert`; arquivos já apagados não voltam |

**PR-4**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-estoque` |
| Destino | `main` |
| Sobreposição | nenhuma além do PR-2 |
| Dependências | espera o PR-2 deste e o PR-2 do `BE-INCR-ESTOQUE-COM-VALOR`; F-EV-1 ratificado |
| Tamanho | cerca de 5 arquivos, 300 linhas |
| Aprovação | revisor: dinheiro |
| Depois de pronto | Estoque inicial com custo entra por planilha |
| Se der errado | `git revert`; ajustes já aplicados se desfazem por estorno |

**PR-5**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-tela` |
| Destino | `main` |
| Sobreposição | PRs que editem as listas de clientes, produtos, serviços ou a aba de estoque (o PR-4 do estoque com valor) |
| Dependências | espera os PRs 2, 3 e 4 |
| Tamanho | cerca de 12 arquivos, 750 linhas |
| Aprovação | verde; build de produção se a tela usa `withAuth` |
| Depois de pronto | O cliente importa a base pela tela |
| Se der errado | `git revert`; a API continua |

## 12. Dependências de merge

- PR-1 · antes · do PR-2: sem o leitor, o critério 1 falha.
- PR-2 · antes · dos PRs 3, 4 e 5: eles usam o job de cadastro.
- `BE-INCR-ESTOQUE-COM-VALOR` PR-2 · antes · do PR-4: sem o `OPENING`, a planilha de estoque não tem o que chamar.
- PR-4 do estoque com valor (tela) · sem ordem, nunca junto · do PR-5: os dois mexem na aba de estoque.

## 13. Ordem entre os dois BRIEFs

1. **Estoque com valor primeiro** (PR-1 e PR-2 dele). É defeito G1 que pega todo primeiro cliente com prateleira, e a
   planilha de estoque só existe em cima dele.
2. **Em paralelo**, os PRs 1, 2 e 3 deste BRIEF: os arquivos não se cruzam, salvo os registros (`factory.ts`, rotas,
   `auditCanonical.ts`), que entram um de cada vez.
3. **Depois**, o PR-4 deste (estoque por planilha) e as duas telas.

Se o F-EV-1 ficar em (a), a planilha de estoque só valora quem já importou o balanço de abertura. O dono precisa
saber disso ao escolher.

## 14. Write-set

- **PR-1:** `server/src/lib/spreadsheet.ts`, `server/src/lib/__tests__/spreadsheet*.test.ts`,
  `server/src/features/accounting/services/__tests__/DataExchangeImport*.test.ts`.
- **PR-2:** `server/src/features/integration/services/CadastroImportService.ts` (novo),
  `server/src/features/integration/services/cadastroImport/**` (validadores e chaves, novo),
  `server/src/features/integration/dtos/CadastroImportDto.ts` (novo),
  `server/src/features/integration/policies/CadastroImportPolicy.ts` (novo),
  `server/src/controllers/cadastroImportController.ts` (novo), `server/src/routes/cadastroImport.ts` (novo),
  `server/src/features/accounting/models/DataExchange.model.ts`,
  `server/src/features/accounting/repositories/DataExchangeRepository.ts`,
  `server/src/features/accounting/services/DataExchangeExportService.ts` (modelo e arquivo de erros).
- **PR-3:** os serviços do PR-2 e um job de limpeza em `server/src/jobs/` (novo ou passada em job que já roda).
- **PR-4:** `server/src/features/integration/services/cadastroImport/openingStock.ts` (novo) e o serviço do PR-2.
- **PR-5:** `my-app/features/dashboard/components/import/**` (novo), `my-app/lib/services/cadastroImport.service.ts`
  (novo), as listas de clientes, produtos e serviços, a aba de estoque, `my-app/public/locales/pt/*.json` e `en/*.json`.
- **Registros (PAR-001):** `server/src/lib/factory.ts`, o registro de rotas, `server/src/docs/docs.paths.ts`,
  `auditCanonical.ts`; `server/prisma/schema.prisma` só se a linha do job precisar de coluna.
- Lugar do serviço (`features/integration/`): `assumido`. Se o `npm run check:arch` recusar integração lendo o
  repositório de jobs contábil, o serviço vai para `features/accounting/services/` com porta de escrita em tabela
  dinâmica, como o `StockRowWriterPort` (`PhysicalStockSync.ts:16-19`). Escolha de rotina: declarar no PR.

## 15. Frase de `executa`

> Ratifico F-IP-1 (a), F-IP-2 (a), F-IP-3 (a) e F-IP-4 (a). Executa o BE-INCR-IMPORTACAO-PLANILHA, PR-1 a PR-5; o
> PR-4 espera o PR-2 do BE-INCR-ESTOQUE-COM-VALOR.

Para começar já, sem fork: "Executa só o PR-1 do BE-INCR-IMPORTACAO-PLANILHA."
