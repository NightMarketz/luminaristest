# BE-INCR-IMPORTACAO-PLANILHA — clientes, produtos e serviços por planilha (BRIEF)

> **Verdade:** o primeiro cliente digita a base inteira; a importação que existe só serve à contabilidade e não lê o CSV que o Excel brasileiro salva (separador `;`).
> **Risco:** o e-mail do cliente deixa de ser obrigatório em todo o sistema, não só na planilha, e as tabelas já instaladas pedem ajuste próprio (IP-21); "desfazer" não tem regra em nenhum dos dois ERPs consultados. O dono respondeu os três forks em 22/12 ([[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]]); nenhum fica pendente.

> Sessão `sessao-planejamento`, 22/12/2026; corrigido nas rodadas 1 e 2 da revisão (§16). Na rodada 2 o PR foi
> dividido: este BRIEF ficou só com a planilha de clientes, produtos e serviços. Servidor e tela no mesmo BRIEF
> (regra da rodada [[D-2026-12-22-LIDER-DE-MERCADO]]). Nó: [BE-INCR-IMPORTACAO-PLANILHA](../plano/nos/BE-INCR-IMPORTACAO-PLANILHA.md).
> Não traz código. Nenhum fork se auto-ratifica.
> **`executa`** do dono, chat, 24/12/2026: "Autorizo", em resposta a "Autoriza o código da importação por planilha, com PR e sem merge?"
> (vale para este BRIEF; não cobre merge, deploy nem apagar dado).

## Resumo para o dono

1. O cliente baixa um modelo, preenche no Excel e envia. Vale CSV e XLSX.
2. Antes de gravar, vê a prévia: quantas linhas criam, quantas atualizam, quantas têm erro e qual erro.
3. Enviar o mesmo arquivo de novo não duplica.
4. Cliente sem e-mail entra: o e-mail passa a ser opcional no cadastro, na tela e na planilha. Preenchido, não repete.
5. Dá para desfazer uma importação, sem prazo. O que já foi usado ou editado fica, e a tela diz por quê.
6. O arquivo é apagado ao confirmar, ou em 7 dias. Os dados pessoais da prévia saem em 30 dias.
7. Estoque por planilha **não entra agora** (§13): espera o estoque com valor.

## 0. Contexto fixo

- **Item a planejar:** lacuna `L-20261222-114014-1bf5` (função, G3).
- **Autorização:** dono, chat, 22/12/2026, 2º questionário (#1736), onda 1: "Importação por planilha". E, do 1º:
  "Plano agora, código depois (Recomendado)". **Cobre exatamente o item?** Sim, para o BRIEF. Código pede `executa`, que veio em 24/12/2026:
  "Autorizo", em resposta a "Autoriza o código da importação por planilha, com PR e sem merge?" (chat). Não cobre merge, deploy nem apagar dado.
- **Insumos lidos:**
  - `server/src/features/accounting/services/DataExchangeImportService.ts:74-195` (envio, validação, job, linhas).
  - `server/src/features/accounting/services/DataExchangeExportService.ts:505-516`.
  - `server/src/features/accounting/models/DataExchange.model.ts:1-70` (tipos e estados).
  - `server/prisma/schema.prisma:996-1016` (tabela de linhas do job).
  - `server/src/lib/spreadsheet.ts:13-118` (leitor de CSV e XLSX).
  - `server/src/routes/accounting.ts:328-336` (rotas).
  - `server/src/features/dynamicTables/services/DynamicTableService.ts:577`, `:774` (assinaturas de gravação).
  - Presets: `people/CustomerModule.ts:33-49`, `product/ProductModule.ts:18-83`, `service/ServiceModule.ts:18-40`,
    `fields/text/TextPresets.ts:13-146`, `fields/number/NumberPresets.ts:35-230`, `fields/select/SelectPresets.ts:69-76`.
  - `my-app/features/dashboard/components/forms/dynamic-form-fields/InputField.tsx:56-82` (máscaras).
  - `server/src/lib/cnpj.ts:27-29`, `:56-58`, `:125-131` e `server/src/lib/cpf.ts:16-18` (tirar a máscara e
    classificar CPF ou CNPJ, com CNPJ alfanumérico).
  - `server/src/features/dynamicTables/services/PresetSyncService.ts:39-40`, `:176`, `:220` (o que a sincronização de
    presets não muda).
  - `server/src/middleware/tenantMemberGate.ts:9-12`, `:81` (o que o funcionário alcança).
  - Dossiê legal [`importacao-planilha-lgpd`](../../pesquisas-legais/importacao-planilha-lgpd/relatorio.md) (LGPD: [D02]).
  - Odoo `odoo/odoo@a01869a` (20.0), `addons/base_import/` e `odoo/addons/base/models/res_partner.py`; Frappe
    `frappe/frappe@1e59ebb` (version-16), `core/doctype/data_import/`.
- **Nós vizinhos:**
  - `BE-INCR-ESTOQUE-COM-VALOR` (BRIEF fora da `main`: saiu do #1738 e volta em PR próprio). **Não é dependência**
    deste BRIEF. O estoque por planilha, que dependia dele, virou fatia seguinte (§13).
  - `BE-INCR6-data-exchange` e `ADR-INCR6B-import-idempotency`: o desenho que este BRIEF reusa.
  - `BE-INCR-DT-VERSION-LEDGER`: versões de linha, usadas no desfazer de uma atualização.
  - Lacuna `0ade` (unidade nova só cria 50 linhas de estoque): limita produto por unidade. Ver §8.

## 1. O que o código faz hoje

| Fato | Onde | Grau |
|---|---|---|
| A importação tem dois passos: envia e valida (job `VALIDATED` com linhas e erro por linha); depois confirma | `DataExchangeImportService.ts:86-93`, `:128-195` | verificado |
| Só três tipos, todos contábeis | `DataExchange.model.ts:8-12` | verificado |
| O tipo do job é texto livre no banco: tipo novo não pede migration | `DataExchange.model.ts:20-21` (comentário) | inferido |
| A linha do job guarda `rawJson`, `normalizedJson`, `status`, erro, `targetType` e `targetId`. Não tem ação prevista, código da planilha nem versão | `schema.prisma:996-1016` | verificado |
| O CSV só separa por vírgula e só lê UTF-8 | `spreadsheet.ts:56`, `:98` | verificado |
| Célula de XLSX vira texto por `String(valor)`: o número 1234,56 chega como `"1234.56"` e a data como ISO com hora | `spreadsheet.ts:76-88` | verificado |
| XLSX já é lido com `exceljs`, que está no projeto. Não precisa de biblioteca nova | `server/package.json:65`; `spreadsheet.ts:100-110` | verificado |
| Só a primeira aba do XLSX é lida | `spreadsheet.ts:90`, `:110` | verificado |
| Teto de 2 milhões de células e envio de até 10 MB | `spreadsheet.ts:35`, `:118` (comentário) | verificado / inferido |
| O arquivo de erros (`EXPORT_IMPORT_ERRORS`) está declarado e **não implementado**; os erros saem em JSON pelas linhas do job | `DataExchangeExportService.ts:510-514` | verificado |
| O arquivo enviado é guardado e não achei rotina que o apague | `DataExchangeImportService.ts:180-182` | inferido |
| A política exigida é a contábil (`canManage`) | `DataExchangeImportService.ts:134` | verificado |
| Gravar linha de tabela dinâmica aceita transação de fora: `createTableData(user, tableId, dto, { tx })` | `DynamicTableService.ts:577`, `:774` | verificado |
| Cliente: `name` e `email` obrigatórios; `email` e `taxId` únicos | `TextPresets.ts:13`, `:36-42`, `:64-70`; `CustomerModule.ts:35-39` | verificado |
| Produto: `name` e `usageType` obrigatórios; `sku` único; `category` opcional | `TextPresets.ts:13`, `:138-143`; `SelectPresets.ts:69-76`; `ProductModule.ts:31-37` | verificado |
| Serviço: `name`, `category`, `price` e `duration` obrigatórios | `ServiceModule.ts:27-36`; `NumberPresets.ts:35`, `:230` | verificado |
| A unicidade é varredura da aplicação, não restrição do banco | memória do projeto e `TextPresets.ts:42` | inferido |
| A tela grava CPF/CNPJ e telefone **com máscara** | `InputField.tsx:52-74`, `:82-104` | verificado |
| O CNPJ pode ter **letras** nas 12 primeiras posições; os 2 dígitos verificadores são numéricos. Tirar a máscara é remover `.`, `/`, `-` e espaço e pôr em maiúsculas, **nunca** "ficar só com os dígitos" | `server/src/lib/cnpj.ts:27`, `:56-58` | verificado |
| O CPF segue numérico (11 dígitos); tirar a máscara dele não completa zero | `server/src/lib/cnpj.ts:29`; `server/src/lib/cpf.ts:16-18` | verificado |
| Já existe a função que diz se um texto é CPF ou CNPJ válido, com dígito verificador (`classifyTaxId`) | `server/src/lib/cnpj.ts:125-131` | verificado |
| A tela aceita letra no campo `taxId` e grava o CNPJ como `AA.AAA.AAA/AAAA-DD` | `InputField.tsx:85-100`; `my-app/lib/cnpj.ts:18-27` | verificado |
| A sincronização de presets nunca muda `required` de campo que já existe; se mudaria, aborta | `PresetSyncService.ts:39-40`, `:176`, `:220` | verificado |
| Família de rota nova nasce fechada ao funcionário e precisa de entrada na tabela do gate (o teste de inventário falha sem ela). `dynamic-tables` é `só dono` | `tenantMemberGate.ts:9-12`, `:81` | verificado |
| Não há rota de importação nas tabelas dinâmicas | lacuna `1bf5` (busca em `32984b0c4`) | inferido |

## 2. O que muda em relação ao desenho contábil

| Ponto | Contábil hoje | Cadastro (este BRIEF) |
|---|---|---|
| Onde grava | `createAccount`/`postEntry` | `DynamicTableService.createTableData`/`updateTableData`, **como o usuário** (sem `isSystem`), para valerem validação, plugins e permissão da tabela |
| Quem chama | serviço contábil | serviço de integração novo, fora do motor. Contrato §2.1: nada entra em `DynamicTableService`, `RuleContext` ou plugin |
| Chave de repetição | hash do arquivo + chave do lançamento (`:430`) | chave por linha (§4) + hash do arquivo |
| Atomicidade | por lançamento, sucesso parcial | **por linha**: o registro e a marca da linha do job na **mesma transação** (`options.tx`); sucesso parcial; lotes de 500 |
| Permissão | contábil | a de gravar naquela tabela. Funcionário não alcança a rota (família `só dono`, como `dynamic-tables`) |
| Linha do job | sem ação nem código | ganha `action`, `externalCode`, `writtenVersion` e `previousVersion` (migration aditiva, IP-6) |
| Arquivo de erros e modelo | erro só em JSON | o serviço novo gera os dois com o escritor de `lib/spreadsheet` |

Reusa sem mudar: tabela de job, estados (`VALIDATED`, `COMMITTING`, `COMMITTED`, `PARTIAL`, `FAILED`) e o repositório.

## 3. Checklist de comportamentos

Cada item vira um commit com o id no título (`IP-1`…). O id **IP-16** (estoque por planilha) saiu deste BRIEF e não
foi reaproveitado: é a fatia seguinte (§13).

**Leitor de planilha (vale também para a importação contábil)**

- **IP-1** — Separador do CSV: detecta `;`, `,` ou tabulação pela linha de cabeçalho (o que der mais colunas; empate
  fica com `;`). Regra do Odoo (`base_import.py:640-657`).
- **IP-2** — Codificação do CSV: tira o BOM; se o arquivo não é UTF-8 válido, lê como Windows-1252.
- **IP-3** — Célula com tipo: o leitor passa a devolver, além do texto, o **tipo** da célula do XLSX (número, data,
  texto). Quem converte usa o tipo, não o texto: célula **numérica** vale o número que o Excel guardou (1234,56 é
  `1234.56`, nunca "milhar"); célula **data** vale o dia escrito (AAAA-MM-DD, sem hora nem fuso); célula **texto** e
  todo campo de CSV seguem a regra do Brasil: `1.234,56` e `1234,56` viram centavos por texto (nunca `float × 100`),
  e `31/12/2026` vira data, validada como dia de calendário. O caminho antigo (`parseTable` só com texto) fica igual
  para a importação contábil.
- **IP-4** — Escritor: CSV de saída com `;` e BOM (abre certo no Excel brasileiro). Célula de texto que começa com
  `=`, `+`, `-` ou `@` sai com apóstrofo na frente.

**Importação de cadastro (servidor)**

- **IP-5** — Tipos novos: `IMPORT_CUSTOMERS`, `IMPORT_PRODUCTS`, `IMPORT_SERVICES`. A lista de
  jobs contábil (`GET /data-exchange/jobs`) **não** mostra esses tipos.
- **IP-6** — Migration aditiva na tabela de linhas do job: `action` (texto), `externalCode` (texto), `writtenVersion`
  e `previousVersion` (inteiros), todos opcionais, e índice por `(userId, externalCode)`. É o **primeiro commit do
  PR-2** e sobe antes do código. Linhas contábeis antigas ficam com os campos vazios.
- **IP-7** — Modelo para baixar: `GET /cadastro-imports/:unitId/templates/:kind?format=csv|xlsx`. Traz o cabeçalho, uma
  linha de exemplo e as colunas obrigatórias marcadas. É a primeira rota da família `cadastro-imports`: no mesmo
  commit a família entra em `MEMBER_GATE_TABLE` como `só dono` (`tenantMemberGate.ts`). Funcionário recebe 403
  `MEMBER_ROUTE_NOT_ENABLED`, como já recebe em `dynamic-tables`. Abrir ao funcionário não é deste BRIEF.
- **IP-8** — Enviar e validar: `POST /cadastro-imports/:unitId` (arquivo + `kind` + modo). Cria job `VALIDATED` com
  uma linha por registro, cada uma `VALID` ou `INVALID`, com a ação prevista (`CREATE`, `UPDATE`, `SKIP`) e os erros.
- **IP-9** — Validação por tipo (tabela do §4): obrigatório, tamanho, CPF/CNPJ com dígito verificador, e-mail, UF,
  número não negativo, chave repetida dentro do arquivo, unidade que não existe. Linha de cliente **sem e-mail** é
  `VALID` (IP-21). A regra lê o `required` da tabela **instalada**, recebido por parâmetro: se naquela conta o e-mail
  ainda for obrigatório, a linha é `INVALID`, campo `email`, com "o cadastro de clientes desta conta exige e-mail".
- **IP-10** — Identificar "o mesmo" (§4) e modo do envio: `CREATE_AND_UPDATE` (padrão) ou `CREATE_ONLY` (existente vira
  `SKIP`). Célula vazia **não apaga** valor que já existe. Linha sem chave sempre cria; se já existe item com o mesmo
  nome, a prévia **avisa** e não bloqueia.
- **IP-11** — CPF/CNPJ e telefone. O **CNPJ pode ter letras** (`lib/cnpj.ts:27`): "só dígitos" apagaria as letras e
  faria dois CNPJs diferentes parecerem o mesmo. Por isso:
  - **CPF/CNPJ, comparação:** pela forma **sem máscara**, dos dois lados (o que veio da planilha e o que já está
    gravado). Sem máscara é: tirar `.`, `/`, `-` e espaço e pôr em maiúsculas, como `stripCnpjMask`
    (`lib/cnpj.ts:56-58`). Letra **nunca** é apagada. CPF fica com 11 dígitos; CNPJ, com 14 posições (letras e dígitos).
  - **CPF/CNPJ, validade:** a de `classifyTaxId` (`lib/cnpj.ts:125-131`), reusada: CPF de 11 dígitos ou CNPJ de 14
    posições, com dígito verificador. O que não for um nem outro é erro de linha.
  - **Telefone, comparação:** só por dígitos (telefone não tem letra; a tela faz o mesmo, `InputField.tsx:56`).
  - **Gravação:** o mesmo formato da tela: `000.000.000-00`, `AA.AAA.AAA/AAAA-DD` (com as letras em maiúsculas; o
    CNPJ só de números fica `00.000.000/0000-00`) e `(00) 00000-0000`. Assim a busca e a unicidade da tabela continuam
    batendo. O servidor ganha o seu formatador de CNPJ (o da tela, `my-app/lib/cnpj.ts:23-27`, não é importável).
  - O que já está gravado **não é reescrito**.
- **IP-12** — Confirmar em lotes: `POST …/jobs/:jobId/commit` grava até 500 linhas `VALID` ainda não gravadas e
  devolve quantas faltam. Cada linha grava o registro, o `targetId`, a versão e o novo `status` **na mesma
  transação**: queda no meio não deixa registro sem marca. A tela chama até zerar. Chamar depois do fim não grava nada.
- **IP-13** — Mesmo arquivo de novo (mesmo hash, mesmo tipo, job anterior `COMMITTED` ou `PARTIAL`): o envio responde
  409 `FILE_ALREADY_IMPORTED` com a data e o job anterior. O operador pode forçar; aí vale a chave por linha.
- **IP-14** — Unidade: coluna `unidade` (nome exato) em clientes e produtos; vazia usa a unidade da sessão. Preço do
  produto grava na linha `productUnits` daquela unidade.
- **IP-15** — Arquivo de erros: `GET …/jobs/:jobId/errors?format=csv|xlsx` devolve as linhas `INVALID` e `FAILED` com
  número da linha, campo e mensagem, mais as colunas originais. É do serviço novo; o `EXPORT_IMPORT_ERRORS` contábil
  continua como está.
- **IP-17** — Desfazer, sem prazo (F-IP-2 (a)): `POST …/jobs/:jobId/undo`. Linha **criada** é desativada (soft-delete) se
  nada a usa. Linha **atualizada** só volta à versão anterior se a versão atual ainda é a que a importação gravou
  (`writtenVersion`); se alguém editou depois, fica como está e sai listada como "editada depois". O que não pôde
  voltar sai listado, com o motivo.
- **IP-18** — Guarda do arquivo (F-IP-3 (a)): o arquivo bruto é apagado ao fim da confirmação e, sem confirmação,
  7 dias depois do envio. As **linhas** da prévia ficam: até 30 dias do envio ainda dá para confirmar por elas. Com 30
  dias elas perdem os dados pessoais (`rawJson`, `normalizedJson`), confirmadas ou não; ficam contagem, hash,
  `targetId`, `externalCode` e versões, que é tudo de que o `undo` precisa. Depois disso, `commit` de linha ainda não
  gravada responde 409 `PREVIEW_EXPIRED` ("envie o arquivo de novo"), e o arquivo de erros traz só linha, campo e motivo.
- **IP-19** — Auditoria: `cadastro_import.uploaded`, `.committed`, `.undone` na allowlist do `auditCanonical.ts`, no
  mesmo commit. Payload só com tipo, contagens e hash: **nenhum** nome, CPF, e-mail ou telefone.
- **IP-20** — OpenAPI e snapshot de shape dos DTOs.
- **IP-21** — Cliente sem e-mail (F-IP-5 (a)):
  - **Tabela nova:** em `CustomerModule.ts:36`, `email` vira `{ ...email, required: false }`. `unique` fica. A clínica
    herda por referência (`AestheticClinicCustomerModule.ts:36`). `TextPresets.email` **não muda**: funcionário e
    fornecedor seguem com e-mail obrigatório.
  - **Tabela já instalada:** ajuste próprio, porque a sincronização de presets nunca muda `required`
    (`PresetSyncService.ts:39-40`, `:220`). Molde: `SchedulingRolloutService.ts:87-100` e `scripts/scheduling-rollout.ts`.
    Para cada conta com a tabela `customers`: se o campo `email` existe e é obrigatório, passa a opcional, e **só isso**
    muda (`updateTableSchemaAsSystem(…, 'none')`: afrouxar não invalida linha). Sem o campo, pula. Repetir não grava nada.
  - **Dois clientes sem e-mail não colidem:** a unicidade pula valor ausente e nulo (`GovernanceEngine.ts:180-187`).
    Pela API, `''` segue recusado como e-mail inválido (`SchemaValidator.ts:74`); ausente ou `null` passa.
  - **Tela:** asterisco e trava somem sozinhos, porque leem o `required` da tabela (`DynamicForm.tsx:222`,
    `PeopleWizardModal.tsx:147`, `:290`). Um conserto: o assistente envia `''` quando a pessoa digita o e-mail e apaga, e a
    API recusa. Ele passa a não enviar campo em branco.
  - **Quem usa o e-mail:** a cobrança pede o e-mail do pagador na hora e continua pedindo
    (`ChargeReceivableModal.tsx:278`, `CollectionChargeDto.ts:35`). A emissão de nota não lê o e-mail do cliente
    (`FiscalDocumentEmissionService.ts`, busca por `email` sem resultado).

**Tela**

- **IP-22** — Botão "Importar" nas listas de clientes, produtos e serviços. Abre o mesmo
  assistente de 3 passos: baixar modelo e enviar → prévia → resultado.
- **IP-23** — Prévia: totais (criar, atualizar, pular, erro), avisos ("já existe item com este nome"), filtro "só
  erros", tabela com linha do arquivo, campo e mensagem, e botão "baixar erros".
- **IP-24** — Confirmação com barra de progresso por lote; se a rede cair, "continuar" retoma do ponto.
- **IP-25** — Aviso antes de enviar clientes: "A planilha tem dados pessoais. Envie só o que você usa para atender."
- **IP-26** — Estados: vazio, carregando, erro com "tentar de novo", sem permissão. 375 px. Só teclado. `pt` e `en`.
- **IP-27** — Desfazer na tela: botão "Desfazer esta importação" no passo de resultado,
  com confirmação. Depois, a tela lista o que voltou e o que ficou (`KEPT`), com o motivo de cada linha.

## Critérios de aceite (DoR)

1. **Dado** uma planilha CSV com `;`, em Windows-1252, com 3 clientes válidos ("José", CPF válido, e-mail), **quando** o operador envia e confirma, **então** existem 3 clientes novos com o nome acentuado certo e o CPF gravado como `000.000.000-00` — *Verificação:* `*.integration.test.ts`
2. **Dado** o critério 1 concluído, **quando** o mesmo arquivo é enviado de novo, **então** a resposta é 409 `FILE_ALREADY_IMPORTED`; **e quando** o operador força, **então** a prévia mostra 3 `UPDATE` e, confirmado, continuam existindo 3 clientes — *Verificação:* `*.integration.test.ts`
3. **Dado** um cliente cadastrado pela tela com CPF com máscara e uma planilha com o mesmo CPF só em dígitos (e outra com o mesmo CPF em célula numérica, sem o zero à esquerda), **quando** enviadas, **então** a prévia mostra `UPDATE` do mesmo cliente nas duas e, confirmado, existe um só cliente com o CPF no formato da tela, igual ao que estava gravado — *Verificação:* `*.integration.test.ts`
4. **Dado** um XLSX de serviços em que o preço da linha 2 é célula numérica `1234,56`, o da linha 3 é texto `"1.234,56"` e o da linha 4 é célula numérica `80`, **quando** enviado e confirmado, **então** os três preços gravados são 1234,56, 1234,56 e 80,00 — *Verificação:* `*.test.ts` (unit, leitor) e `*.integration.test.ts`
5. **Dado** um XLSX com uma célula de data `31/12/2026` e um CSV com o texto `31/12/2026`, **quando** lidos pelo leitor com tipo, **então** a data é `2026-12-31` nos dois casos, sem recuar um dia — *Verificação:* `*.test.ts` (unit, leitor)
6. **Dado** um arquivo de produtos com 5 linhas, uma com `sku` repetido no arquivo e uma com preço `abc`, **quando** enviado, **então** a prévia traz 3 `VALID` e 2 `INVALID`, cada inválida com número da linha, campo e mensagem; **e quando** confirmado, **então** só as 3 válidas são gravadas, o job fica `PARTIAL` e o arquivo de erros traz as 2 linhas — *Verificação:* `*.integration.test.ts`
7. **Dado** um job com 1.200 linhas válidas, **quando** a tela chama `commit` três vezes, **então** as respostas trazem `remaining` 700, 200 e 0, e existem 1.200 registros; **e quando** chama a quarta vez, **então** nada novo é gravado — *Verificação:* `*.integration.test.ts`
8. **Dado** 300 serviços **sem chave** (sem `codigo`) e um `commit` interrompido logo depois de gravar o registro da linha 150 (falha injetada antes de fechar a transação da linha), **quando** a tela chama `commit` de novo até o fim, **então** existem exatamente 300 serviços — *Verificação:* `*.integration.test.ts`
9. **Dado** um cliente já cadastrado com telefone e uma linha do arquivo com o mesmo CPF e telefone vazio, **quando** confirmado em `CREATE_AND_UPDATE`, **então** o telefone do cadastro não muda — *Verificação:* `*.integration.test.ts`
10. **Dado** um arquivo de serviços com uma linha sem `categoria` e outra sem `duracao_min`, **quando** enviado, **então** as duas são `INVALID` com o campo que falta; **e dado** um arquivo de produtos sem a coluna `uso`, **então** os produtos nascem com `usageType = Sale` — *Verificação:* `*.integration.test.ts`
11. **Dado** um arquivo de clientes com 3 linhas, duas delas sem e-mail, **quando** enviado e confirmado, **então** a prévia traz 3 `VALID` e existem 3 clientes novos, dois sem e-mail; **e dado** uma conta em que a tabela de clientes ainda exige e-mail, **então** as duas linhas são `INVALID`, campo `email`, com "o cadastro de clientes desta conta exige e-mail", e nada é gravado por elas — *Verificação:* `*.integration.test.ts`
12. **Dado** um cliente gravado pela tela com o CNPJ alfanumérico `12.ABC.345/01DE-35` e uma planilha de 2 linhas, a primeira com `12abc34501de35` (o mesmo CNPJ, sem máscara e em minúsculas) e a segunda com `12.AAA.345/01FA-35` (outro CNPJ válido, com **os mesmos dígitos** e letras diferentes), **quando** enviada, **então** a prévia mostra `UPDATE` do cliente que já existe na primeira e `CREATE` na segunda; **e quando** confirmado, **então** existem 2 clientes, o novo gravado como `12.AAA.345/01FA-35`, e o primeiro continua `12.ABC.345/01DE-35`; **e dado** uma linha com `12.ABC.345/01DE-36` (dígito verificador errado), **então** ela é `INVALID` no campo `cpf_cnpj` — *Verificação:* `*.test.ts` (unit, regras) e `*.integration.test.ts`
13. **Dado** uma importação que atualizou o telefone de um cliente, e o operador editou esse cliente depois, **quando** o job é desfeito, **então** o cliente fica como o operador deixou e a linha sai como `KEPT`, motivo "editada depois"; **e dado** outro cliente atualizado e não editado, **então** ele volta à versão anterior — *Verificação:* `*.integration.test.ts`
14. **Dado** um arquivo com 5.001 linhas de dados, **quando** enviado, **então** 400 `IMPORT_TOO_MANY_ROWS`, sem job e sem arquivo guardado — *Verificação:* `*.integration.test.ts`
15. **Dado** um arquivo só com o cabeçalho, ou sem a coluna obrigatória `nome`, **quando** enviado, **então** 400 com a coluna que falta, sem job — *Verificação:* `*.test.ts` (unit)
16. **Dado** um usuário sem permissão de gravar na tabela de clientes, **quando** envia `IMPORT_CUSTOMERS`, **então** 403 e nenhum job; **e dado** um job de outra empresa, **quando** consultado, **então** 404 — *Verificação:* `*.integration.test.ts`
17. **Dado** a coluna `unidade` com um nome que não existe, **quando** enviado, **então** a linha é `INVALID` com "unidade não encontrada"; **e dado** `unidade` vazia, **então** o registro nasce na unidade da sessão — *Verificação:* `*.integration.test.ts`
18. **Dado** a gravação de uma linha recusada pela tabela (campo único já usado por outro registro), **quando** o lote roda, **então** só aquela linha fica `FAILED` com a mensagem da tabela e o lote segue — *Verificação:* `*.integration.test.ts`
19. **Dado** um arquivo confirmado, **quando** a confirmação termina, **então** o arquivo bruto não está mais no armazenamento; **e dado** um job `VALIDATED` com 8 dias, **quando** a limpeza roda, **então** o arquivo some, as linhas ficam e o `commit` ainda grava; **e dado** um job com 31 dias, **quando** a limpeza roda, **então** `rawJson` e `normalizedJson` de todas as linhas ficam vazios, o `commit` do que faltava responde 409 `PREVIEW_EXPIRED` e o `undo` do que foi gravado continua funcionando — *Verificação:* `*.integration.test.ts`
20. **Dado** a tabela de clientes com e-mail opcional, **quando** a API recebe dois clientes sem e-mail e um terceiro com o e-mail de um cliente que já existe, **então** os dois primeiros são gravados e o terceiro é recusado por e-mail repetido; **e quando** recebe `email: ""`, **então** responde 400 — *Verificação:* `*.integration.test.ts`
21. **Dado** uma tabela de clientes instalada antes desta mudança, com um campo criado pelo dono, **quando** o ajuste roda duas vezes, **então** só o `required` do `email` muda na primeira, nada é gravado na segunda, o campo do dono continua e as tabelas de funcionários e fornecedores não mudam — *Verificação:* `*.integration.test.ts`
22. **Dado** o assistente de novo cliente com o e-mail digitado e depois apagado, **quando** a pessoa salva, **então** o envio não leva a chave `email` e o cliente é criado — *Verificação:* `vitest`

- [ ] O arquivo de erros baixado abre no Excel brasileiro com acentos e colunas separadas, e nenhuma célula de texto começa com `=`, `+`, `-` ou `@` sem apóstrofo — *Verificação:* `*.test.ts` (unit)
- [ ] A importação contábil que já existe continua passando nos testes dela depois do IP-1 a IP-4, e passa a aceitar CSV com `;` — *Verificação:* `*.integration.test.ts`
- [ ] Nenhum evento de auditoria do fluxo carrega nome, CPF/CNPJ, e-mail ou telefone — *Verificação:* `*.test.ts` (unit, allowlist)
- [ ] `GET /data-exchange/jobs` não devolve job de cadastro — *Verificação:* `*.integration.test.ts`
- [ ] Funcionário (membro do tenant) recebe 403 `MEMBER_ROUTE_NOT_ENABLED` em toda rota de `/api/cadastro-imports`, e o teste de inventário do gate passa com a família nova — *Verificação:* `tenantMemberGate.inventory.test.ts` e `*.integration.test.ts`
- [ ] O assistente mostra os quatro estados, funciona a 375 px sem rolagem horizontal e só com teclado — *Verificação:* `vitest` e `runbook-tela`
- [ ] O passo de resultado tem "Desfazer esta importação", pede confirmação e mostra as linhas `KEPT` com o motivo — *Verificação:* `vitest`
- [ ] Toda chave de texto nova existe em `pt` e `en` — *Verificação:* `vitest` (paridade i18n)
- [ ] **Não funcional:** enviar e validar 5.000 linhas de clientes termina em ≤ 15 s, e cada lote de 500 linhas confirma em ≤ 30 s, medido em teste de integração no CI — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Fornecedores, funcionários, agenda, vendas antigas e pacotes: outra fatia.
- Mapear colunas com nome livre (o cabeçalho é o do modelo; aceita os nomes em `pt` e `en`).
- Mais de uma aba no XLSX; formatos `.xls` e `.ods`.
- Importar de outro sistema por API.
- Mudar `DynamicTableService` ou criar gravação em massa no motor.
- Fotos, anexos e campos personalizados que o cliente criou na tabela.
- **Estoque por planilha** (quantidade e custo): fatia seguinte (§13). Depende do estoque com valor, que saiu do #1738.
- **Tirar o e-mail de um cliente que já tem um:** a edição não apaga campo nenhum, em nenhuma tabela (lacuna
  `L-20261222-150616-c693`, no lote de defeitos da onda 1).
- Abrir a importação ao funcionário (membro do tenant): a família de rotas nasce `só dono`.
- Reescrever CPF, CNPJ ou telefone já gravados para um formato único.
- Nome como chave de produto ou de serviço.

## 4. Colunas, campos obrigatórios, chave e conflito

| Tipo | Colunas (`*` obrigatória na planilha) | "O mesmo" é, nesta ordem |
|---|---|---|
| Clientes | `codigo`, `nome`*, `cpf_cnpj`, `email`, `telefone`, `inscricao_estadual`, `cep`, `rua`, `numero`, `complemento`, `bairro`, `cidade`, `uf`, `unidade` | `codigo` → `cpf_cnpj` → `email`. Sem nenhum dos três: sempre cria |
| Produtos | `codigo`, `nome`*, `marca`, `sku`, `categoria`, `uso`, `preco_venda`, `codigo_barras`, `unidade_medida`, `estoque_minimo`, `ativo`, `unidade` | `codigo` → `sku`. Sem nenhum dos dois: sempre cria. `codigo_barras` não é chave: repetido é erro de linha (as quatro novas são o CP-26 do `BE-INCR-CADASTRO-PRODUTO`) |
| Serviços | `codigo`, `nome`*, `categoria`*, `preco`*, `duracao_min`*, `ativo` | `codigo`. Sem ele: sempre cria |

**Cada campo obrigatório da tabela e de onde ele vem:**

| Tabela | Campo obrigatório | Onde | Na planilha |
|---|---|---|---|
| Clientes | `name` | `TextPresets.ts:13` | coluna `nome`, obrigatória |
| Clientes | `email` | `TextPresets.ts:36` | deixa de ser obrigatório no PR-2b (IP-21); coluna `email`, opcional |
| Produtos | `name` | `TextPresets.ts:13` | coluna `nome`, obrigatória |
| Produtos | `usageType` | `SelectPresets.ts:69-76` | coluna `uso` (`venda`, `interno`, `ambos`); vazia ou ausente vale o padrão declarado **`venda`** |
| Serviços | `name` | `TextPresets.ts:13` | coluna `nome`, obrigatória |
| Serviços | `category` | `ServiceModule.ts:29-32` | coluna `categoria`, obrigatória (como na tela) |
| Serviços | `price` | `NumberPresets.ts:35` | coluna `preco`, obrigatória |
| Serviços | `duration` | `NumberPresets.ts:230` | coluna `duracao_min`, obrigatória (como na tela) |

`category` do produto é opcional (`ProductModule.ts:31-36`). Tabela que o cliente alterou e ganhou outro campo
obrigatório: a linha falha na gravação com a mensagem da tabela (critério 18); campo personalizado está fora de escopo.

- `codigo` é o código do registro na planilha do cliente (o "External ID" do Odoo, `base_import.py:259-264`). Não vira
  campo da tabela: fica em `externalCode` na linha do job, com o `targetId`. A importação seguinte procura ali.
- `cpf_cnpj`, nesta ordem (IP-11):
  1. Tira a máscara: remove `.`, `/`, `-` e espaço e põe em maiúsculas. **Não** apaga letra.
  2. Se sobrou **só dígito** (o Excel come os zeros à esquerda de célula numérica), completa com zeros: de 8 a 10
     dígitos vira CPF de 11; 12 ou 13 vira CNPJ de 14; o dígito verificador do passo 3 decide. A linha completada leva
     o aviso `TAX_ID_PADDED` ("confira o CPF"). Menos de 8 é erro. Valor com letra nunca é completado: célula com
     letra é texto, e o Excel não tira zero de texto. (Mudou em 24/12/2026: decidido pela sessão por delegação do
     dono, 22/12/2026, "Decide os outros por mim"; antes completava só um zero.)
  3. Classifica: 11 dígitos com dígito verificador de CPF é CPF; 14 posições (12 letras ou dígitos e 2 dígitos) com
     dígito verificador de CNPJ é CNPJ. Qualquer outra coisa é erro de linha.
  4. Compara pela forma do passo 1 a 3, contra o gravado sem máscara. Grava no formato da tela.
  Exemplo: `12.ABC.345/01DE-35` e `12.AAA.345/01FA-35` são CNPJs válidos e diferentes; "só dígitos" daria `123450135`
  nos dois (`calculado` nesta sessão pela regra de `cnpjCheckDigits`, `lib/cnpj.ts:80-88`; o teste do PR-2a confirma).
- `email` em minúsculas, sem espaço nas pontas.
- **Conflito:** registro encontrado por uma chave e outro registro diferente encontrado por outra (CPF de um, e-mail
  de outro) → linha `INVALID` "chaves apontam para cadastros diferentes". Duas linhas do arquivo com a mesma chave → a
  segunda é `INVALID`.

## 5. Contratos (esboço Zod) e bordas

```ts
const CadastroImportKind = z.enum(['IMPORT_CUSTOMERS', 'IMPORT_PRODUCTS', 'IMPORT_SERVICES']);

const CreateCadastroImportDto = z.object({         // multipart: campo `file` + estes
  kind: CadastroImportKind,
  mode: z.enum(['CREATE_AND_UPDATE', 'CREATE_ONLY']).default('CREATE_AND_UPDATE'),
  force: z.enum(['true', 'false']).default('false'),          // texto: z.coerce.boolean() inverteria "false"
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
  warnings: z.array(z.object({ code: z.string(), message: z.string() })),   // ex.: NAME_ALREADY_EXISTS
  errors: z.array(z.object({ field: z.string(), code: z.string(), message: z.string() })),
});

// Leitor (IP-3): célula com tipo, ao lado do texto de hoje.
type TypedCell = { text: string; kind: 'string' | 'number' | 'date'; number?: number; isoDate?: string };
```

| Rota (`/cadastro-imports/:unitId`) | O que faz |
|---|---|
| `GET /templates/:kind` | modelo |
| `POST /` | envia e valida |
| `GET /jobs/:jobId`, `GET /jobs/:jobId/rows?status=` | resumo e linhas |
| `GET /jobs/:jobId/errors` | arquivo de erros |
| `POST /jobs/:jobId/commit` | grava o próximo lote |
| `POST /jobs/:jobId/undo` | desfaz, sem prazo |

| Borda | Resposta |
|---|---|
| Dado antigo | Cadastro digitado antes não tem `codigo`: casa por CPF/CNPJ (sem máscara e em maiúsculas, dos dois lados; letra não é apagada), e-mail ou `sku`. Jobs e linhas contábeis antigos não mudam; os campos novos da linha ficam vazios neles |
| Repetição | Mesmo arquivo: 409, ou chave por linha se forçado. `commit` repetido: só grava o que falta. `undo` repetido: devolve o resultado do primeiro |
| Queda no meio | Registro e marca da linha fecham na mesma transação: ou os dois, ou nenhum. O `commit` seguinte retoma da primeira linha ainda `VALID` |
| Concorrência | Dois `commit` do mesmo job ao mesmo tempo: a troca para `COMMITTING` é condicional, o segundo recebe 409 `JOB_BUSY`. Job preso em `COMMITTING` há mais de 5 minutos pode ser retomado. Dois jobs diferentes com a mesma chave: a unicidade da tabela é varredura; o segundo pode duplicar. Risco declarado, não fechado aqui |
| Uso errado | Sem arquivo, tipo desconhecido, extensão que não é CSV nem XLSX: 400. Job que não existe ou de outra empresa: 404. `commit` em job `FAILED` ou `UNDONE`: 409 `INVALID_STATE`. `commit` depois de 30 dias: 409 `PREVIEW_EXPIRED` |
| Quem pode | Quem pode gravar na tabela do tipo. Ler job: quem o criou ou quem pode gravar na tabela. Funcionário (membro do tenant): 403 `MEMBER_ROUTE_NOT_ENABLED` em toda a família, que entra no gate como `só dono` (IP-7) |
| Contagem | 5.000 linhas de dados por arquivo; 10 MB; 500 linhas por chamada de `commit`. A conta é por arquivo e não acumula |
| Limite que recusa × só impresso | Os três recusam. Os tempos do critério não funcional são alvo de teste |
| Efeito ao lado | Arquivo bruto no armazenamento; linhas do job; registros nas tabelas dinâmicas (com os plugins delas, por exemplo linha de estoque por unidade ao criar produto); eventos de auditoria. Nenhum ajuste de estoque |
| Formato gravado | Job com `kind` novo. Linha do job: `action`, `externalCode`, `targetType` (`DT_ROW`), `targetId`, `writtenVersion`, `previousVersion`. CPF/CNPJ e telefone no formato da tela; CNPJ com letra em maiúsculas |

## 6. Forks e escolhas

### Forks do dono — respondidos em 22/12 ([[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]])

As três respostas são a opção **(a)**: "Desfazer sempre e apagar cedo (Recomendado)" para F-IP-2 e F-IP-3; "Sim, opcional
(Recomendado)" para F-IP-5. A tabela abaixo é a pergunta como foi feita.

| Fork | Pergunta | Opções | Recomendada | Fonte |
|---|---|---|---|---|
| **F-IP-2** (produto) | Existe desfazer? | (a) sim, sem prazo, linha a linha: o que está em uso ou foi editado depois fica e sai listado · (b) sim, só até 24 h · (c) não: corrige-se com nova planilha | **(a)**. Sem número arbitrário; quem decide é o uso | Odoo e ERPNext **não têm** desfazer de importação (busca abaixo). Sem regra de ERP: é do dono |
| **F-IP-3** (lei) | Quanto tempo o arquivo e a prévia com dado pessoal ficam guardados? | (a) arquivo apagado ao confirmar, ou em 7 dias sem confirmar; dados pessoais da prévia apagados em 30 dias · (b) guardar sem prazo, como o contábil hoje | **(a)**. LGPD art. 16 ("eliminados após o término de seu tratamento") e art. 6º, III (mínimo necessário) [D02]. Os prazos 7 e 30 são proposta, não vêm da lei | Dossiê §1 |
| **F-IP-5** (produto) | Cliente sem e-mail entra? Hoje o cadastro exige e-mail, na tela e na API | (a) e-mail passa a ser **opcional** no cadastro de clientes (tela e planilha), único só quando preenchido · (b) continua obrigatório: linha sem e-mail é erro, e o salão completa antes de importar · (c) a importação inventa um e-mail | **(a)**. Salão tem muito cliente só com telefone; (b) trava a carga no primeiro arquivo; (c) grava dado falso e não é oferecida. Efeito de (a): muda o cadastro para todos os clientes do sistema, não só a planilha, e abre a fatia seguinte (§13), com ajuste próprio nas tabelas que já existem. Efeito de (b): nada muda no código deste BRIEF; a linha sem e-mail segue inválida | Nosso: `TextPresets.ts:36-42`. Odoo: e-mail do contato é opcional (`res_partner.py:367`; só o nome tem restrição, `:423`). Como já há comportamento nosso, a consulta não decide: é do dono |

### Escolhas tomadas (rotina ou regra já respondida; não são fork)

- **Chave** (era o F-IP-1): `RESPONDIDO — D-2026-12-03-ODOO`. O código da planilha casa o registro; sem chave,
  sempre cria. Somam-se as chaves que os nossos presets já tratam como únicas (`cpf_cnpj`, `email`, `sku`). Nome não
  é chave de nada: a prévia só avisa "já existe item com este nome".
- **Teto de linhas** (era o F-IP-4): 5.000 por arquivo, 500 por lote. Rotina. O PR-2 traz a medição; se o lote de 500
  passar de 30 s no CI, o teto desce antes do merge e o PR diz o número novo e a medição.
- **CPF/CNPJ e telefone:** comparar CPF/CNPJ sem máscara e em maiúsculas, sem apagar letra (regra de `stripCnpjMask`),
  e telefone por dígitos; gravar no formato da tela; não reescrever o que existe. Validador reusado: `classifyTaxId`.
- **Funcionário:** a família `cadastro-imports` nasce `só dono` no gate, como `dynamic-tables`. Abrir é outra decisão.
- **Campos obrigatórios:** `categoria` e `duracao_min` do serviço são obrigatórias na planilha, como na tela; `uso` do
  produto tem padrão `venda`.
- **Tabelas de job reusadas**, com migration aditiva na de linhas, em vez de tabelas novas.
- **Serviço em `features/integration/`** (§14).

**Consulta ao Odoo e ao ERPNext**

- **Dúvida:** (1) o que identifica o mesmo registro numa segunda importação; (2) o que acontece em conflito; (3) existe
  desfazer; (4) prévia e lote; (5) e-mail é obrigatório no contato.
- **Fonte:** (1), (2), (4) e (5) Odoo. (3) nenhum dos dois.
- **Regra adotada (D-2026-12-03-ODOO):** (1) a coluna de identificador externo casa o registro; sem ela, cria.
  (2) com identificador que casa, atualiza (`inferido`: é o `load` do ORM, que não abri). (4) há um "teste de
  importação" que roda tudo e desfaz a transação antes de gravar de verdade, e a importação pode ir em lotes por
  limite de linhas. (5) não adotada: há comportamento nosso (F-IP-5).
- **Sem resposta:** (3) desfazer → foi ao dono (F-IP-2), respondido em 22/12.
- **Contexto (não é regra):** o Odoo adivinha separador e codificação do CSV. O ERPNext tem três modos (só inserir, só
  atualizar, inserir ou atualizar) e um "desfazer pular linha", que não é desfazer a importação. No Odoo o contato só
  exige nome; e-mail e telefone são campos livres.
- **Opções configuráveis:** separador, codificação, formato de data e de número são opções da tela no Odoo; o padrão é
  detectar.
- **Onde vi:** `odoo/odoo@a01869aaa7a28d94880ef16e344a08c03d3bfdbc` (20.0) — `addons/base_import/models/base_import.py`
  (docstring :138-175; `id` externo :259-264; codificação :618-637; separador :640-657; número :724-745; lote :1182,
  :1577); `odoo/addons/base/models/res_partner.py` (:367 `email`, :371 `phone`, :423 `_check_name`).
  `frappe/frappe@1e59ebb8121933131de8bea83d58e8e6c80ac43b` (version-16) —
  `frappe/core/doctype/data_import/data_import.json:51-56`, `data_import.js:240`.
- **Busca negativa:** Odoo, `^addons/base_import/(models|static/src|controllers|wizard)/`, termos
  `undo|revert|un[_ -]?import|delete imported`: 23/23 arquivos, 0 ocorrências. Frappe, `^frappe/core/doctype/data_import/`,
  termos `undo|revert|roll[_ -]?back|delete[_ ]imported`: 18/18 arquivos; as ocorrências são `rollback` de erro e
  "Undo skip".
- **Configurações e ligações varridas:** Odoo: `static/src/` do `base_import` entrou na varredura; `res_config_settings`
  não varri; a tela do contato (`views/`) não abri, então "e-mail opcional" vale para o modelo, não para toda tela.
  Frappe: o `.js` e o `.json` do doctype; `hooks.py` não varri.
- **Não olhei:** `ir.model.load`; `frappe/erpnext` (a importação é do núcleo Frappe).
- **No Luminaris:** "External ID" vira a coluna `codigo`, guardada na linha do job e não na tabela. O "teste de
  importação" vira o job `VALIDATED`, que já existe. O lote vira o `commit` de 500. Somamos as chaves que os presets
  já tratam como únicas. O nó tem autorização de planejamento; não de construir.

## 7. Pendente de validação externa

1. Base legal para o cliente importar dados pessoais dos clientes dele: é do controlador (LGPD art. 5º, VI e VII;
   art. 39 [D02]). O sistema não a escolhe. A tela só avisa (IP-25). Não há pergunta ao advogado aberta, salvo se o
   dono quiser um termo de aceite: aí é texto jurídico.
2. Prazos de 7 e 30 dias do F-IP-3: proposta de produto dentro do art. 16; a lei não dá número.

## 8. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** não abri o multer da rota (`dataExchangeImportUpload`) para confirmar os 10 MB; o número vem de
  comentário (`spreadsheet.ts:118`).
- **Insumo ausente:** não abri como a tabela dinâmica numera versões nem como `restoredFromVersion`
  (`DynamicTableService.ts:774`) restaura. O IP-17 depende disso; o implementador confirma no `BE-INCR-DT-VERSION-LEDGER`.
- **Insumo ausente:** não medi o custo de 5.000 gravações com varredura de unicidade. Daí a medição no PR-2.
- **Validador de CPF/CNPJ (resolvido na rodada 2):** `classifyTaxId`, `stripCnpjMask` e `isValidCnpj` em
  `server/src/lib/cnpj.ts`, e `isValidCpf` em `server/src/lib/cpf.ts` (`verificado`, lidos). São bibliotecas puras, sem
  banco; o serviço de integração pode importá-las. Não usar `dynamicTables/domain/ValidationUtils`: é do motor.
- **Insumo ausente:** valor gravado que não é CPF nem CNPJ válido (digitado antes da validação): a comparação usa a
  forma sem máscara assim mesmo. Não medi quantos existem.
- **Insumo ausente:** a busca da tela por CPF ser exata veio da revisão (executada por ela); não reproduzi.
- **Vizinha:** lacuna `0ade`. Com mais de 50 produtos, unidade nova fica sem linha de estoque. A importação de
  produtos cria muitos de uma vez: o teste do PR-2 roda com 60 produtos e 2 unidades e **registra** o que achar; não
  corrige o plugin.
- **Vizinha:** unicidade por varredura (dois jobs ao mesmo tempo podem duplicar). Limite conhecido do motor; fora
  deste BRIEF.

## 9. Dado que já existe e como reverter

- Cadastros digitados antes continuam como estão, com a máscara que tiverem. A primeira planilha casa com eles por
  CPF/CNPJ (sem máscara, letras mantidas), e-mail ou `sku`.
- Jobs contábeis antigos não mudam. O leitor de CSV fica mais tolerante (aceita `;`); arquivo com vírgula segue igual.
- **Cliente sem e-mail:** quem já existe não muda. Reverter o PR-2b volta a exigir e-mail só em tabela **nova**; nas
  instaladas o opcional fica, e ninguém perde cadastro.
- **Reverter o código:** `git revert` do squash. Registros já importados **ficam**: desfazem-se pelo `undo` antes do
  revert, ou à mão. As colunas novas da linha do job ficam órfãs (migration aditiva; o revert do código basta).

## 10. Testes-guarda (falham antes da mudança)

1. `parseTable` com `nome;email\nJosé;a@b.c` em Windows-1252 devolve 2 colunas e "José". Hoje devolve 1 coluna.
2. Leitura com tipo de um XLSX com célula numérica `1234,56` devolve `kind: 'number'` e `1234.56`. Hoje só há o texto.
3. `POST /cadastro-imports/:unitId` com 3 clientes cria job `VALIDATED`. Hoje é 404.
4. Mesmo arquivo confirmado duas vezes mantém 3 clientes.

## 11. Fases e PRs

Nenhuma peça quebra a `main` sozinha. Não precisa de `integration/*`.

| PR | Itens | O que se testa junto | Onde a sessão fecha |
|---|---|---|---|
| **PR-1** leitor | IP-1 a IP-4 | CSV brasileiro, célula com tipo, e a importação contábil intacta | handoff após a regressão contábil |
| **PR-2a** regras por tipo | IP-9, IP-10, IP-11 (funções puras: validar, achar a chave, comparar e formatar) | cada regra do §4, sem banco | handoff após os testes de unidade |
| **PR-2b** cliente sem e-mail | IP-21 | preset, ajuste das tabelas instaladas e assistente de cadastro | handoff após o critério 22 |
| **PR-2** cadastro | IP-5 a IP-8, IP-12 a IP-15, IP-19, IP-20 (a migration IP-6 é o primeiro commit) | do modelo ao `commit` em lotes, para clientes, produtos e serviços | handoff após o critério 18 |
| **PR-3** desfazer e guarda | IP-17, IP-18 | `undo` e limpeza | handoff após o critério 19 |
| **PR-5** tela | IP-22 a IP-27 | o assistente contra a API | fecha o nó |

O nome **PR-4** não é usado: era do estoque por planilha (§13).

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | a leitura dos critérios 1, 4 e 5 e os dois primeiros itens de checklist | `cd server && npx jest src/lib/__tests__/spreadsheet src/features/accounting/services/__tests__/DataExchange --selectProjects unit integration --runInBand` | arquivo com vírgula e UTF-8 lê igual a antes; célula numérica nunca passa pelo conversor de texto; dinheiro nunca passa por `float × 100`; data não recua um dia; teto de células mantido |
| PR-2a | as regras dos critérios 3, 6, 10, 11, 12 e 15, em unidade | `cd server && npx jest src/features/integration/services/cadastroImport --selectProjects unit` | CPF/CNPJ só aceito com dígito verificador; **nenhuma letra de CNPJ é apagada** (nada de `\D` em CPF/CNPJ); dois CNPJs válidos diferentes nunca comparam iguais; comparação sem máscara nos dois lados; zero à esquerda só é completado em valor só de dígitos; nome nunca é chave; nenhuma função toca banco |
| PR-2b | critérios 20 a 22 | `cd server && npx jest src/features/integration/__tests__/customersEmailOptional --selectProjects integration --runInBand`, `npx jest src/features/dynamicTables/domain/presets --selectProjects unit` e `cd my-app && npx vitest run features/dashboard/category-views/people` | `TextPresets.ts` e `DynamicTableService.ts` sem diff; `unique` do e-mail mantido; só `customers` muda; o ajuste não toca outro campo do esquema |
| PR-2 | critérios 1 a 4, 6 a 12 e 14 a 18, e o item de checklist do funcionário | `cd server && npx jest src/features/integration/services/__tests__/CadastroImport --selectProjects integration --runInBand` e `npm run check:arch` | registro e marca da linha na mesma transação; `DynamicTableService.ts` sem diff; nenhuma gravação com `isSystem`; nenhum dado pessoal em auditoria nem em log; job de outra empresa responde 404; `GET /data-exchange/jobs` não muda de conteúdo; migration só acrescenta coluna; a família `cadastro-imports` está no gate como `só dono`; presets sem diff |
| PR-3 | critérios 13 e 19 | o mesmo do PR-2 | `undo` não apaga registro em uso nem edição posterior; nunca apaga de verdade (soft-delete); limpeza não toca job contábil |
| PR-5 | checklist de tela | `cd my-app && npx vitest run features/dashboard/components/import` e `npx tsc --noEmit` | paridade `pt`/`en`; quatro estados; a tela nunca mostra CPF em mensagem de erro global (só na linha) |

### Fichas

**PR-1**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-leitor-br` |
| Destino | `main` |
| Sobreposição | nenhuma conhecida em `server/src/lib/spreadsheet.ts`; conferir antes de abrir |
| Dependências | nenhuma |
| Tamanho | cerca de 4 arquivos, 350 linhas |
| Aprovação | revisor: a leitura de dinheiro da importação contábil passa por aqui |
| Depois de pronto | A importação contábil passa a aceitar CSV com `;` e Windows-1252 |
| Se der errado | `git revert`; sem dado gravado |

**PR-2a**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-regras-por-tipo` |
| Destino | `main` |
| Sobreposição | nenhuma: arquivos novos |
| Dependências | espera o PR-1 (usa a célula com tipo) |
| Tamanho | cerca de 8 arquivos, 500 linhas |
| Aprovação | revisor: regra de CPF/CNPJ (com CNPJ alfanumérico) e de identidade de cliente |
| Depois de pronto | Nada muda para quem usa: código sem chamador até o PR-2 |
| Se der errado | `git revert`; sem dado gravado |

**PR-2b**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-cliente-sem-email` |
| Destino | `main` |
| Sobreposição | PRs que editem `CustomerModule.ts` ou `PeopleWizardModal.tsx` |
| Dependências | nenhuma; pode entrar antes do PR-1 |
| Tamanho | cerca de 7 arquivos, 300 linhas |
| Aprovação | revisor: cadastro de pessoa e ajuste em tabela de todas as contas |
| Depois de pronto | Rodar o ajuste em cópia do banco e depois no banco. Cliente pode ser salvo sem e-mail |
| Se der errado | `git revert`; clientes sem e-mail ficam |

**PR-2**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-cadastro` |
| Destino | `main` |
| Sobreposição | PRs que editem `schema.prisma`, `lib/factory.ts`, `docs.paths.ts`, `auditCanonical.ts`, `tenantMemberGate.ts` ou o registro de rotas |
| Dependências | espera o PR-2a e o PR-2b |
| Tamanho | cerca de 14 arquivos, 750 linhas |
| Aprovação | revisor: dado pessoal, acesso e migration |
| Depois de pronto | Importação de clientes, produtos e serviços funciona pela API. Rodar a migration antes do código |
| Se der errado | `git revert`; registros já importados ficam; as colunas novas ficam órfãs |

**PR-3**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-desfazer-guarda` |
| Destino | `main` |
| Sobreposição | nenhuma além do PR-2 |
| Dependências | espera o PR-2 |
| Tamanho | cerca de 8 arquivos, 450 linhas |
| Aprovação | revisor: apaga dado e trata lei |
| Depois de pronto | O arquivo com dado pessoal deixa de ficar guardado; existe desfazer |
| Se der errado | `git revert`; arquivos já apagados não voltam |

**PR-5**

| Campo | Valor |
|---|---|
| Branch | `dev/planilha-tela` |
| Destino | `main` |
| Sobreposição | PRs que editem as listas de clientes, produtos ou serviços |
| Dependências | espera os PRs 2 e 3 |
| Tamanho | cerca de 12 arquivos, 750 linhas |
| Aprovação | verde; build de produção se a tela usa `withAuth` |
| Depois de pronto | O cliente importa a base pela tela |
| Se der errado | `git revert`; a API continua |

## 12. Dependências de merge

- PR-1 · antes · do PR-2a: as regras leem a célula com tipo.
- PR-2a · antes · do PR-2: o serviço chama as regras.
- PR-2b · antes · do PR-2: o critério 11 grava cliente sem e-mail.
- Migration IP-6 · antes · do código do PR-2: o serviço grava as colunas novas.
- PR-2 · antes · dos PRs 3 e 5: eles usam o job de cadastro.
- PR-3 · antes · do PR-5: a tela chama o `undo` (IP-27).
- Nenhuma dependência de outro BRIEF ou de PR aberto.

## 13. Fatia seguinte (fora deste BRIEF)

Saiu na rodada 2 da revisão, que mandou dividir o PR. Não tem item, critério, ficha nem `executa` aqui.

**Estoque por planilha** (era o IP-16, o PR-4 e o critério 12 antigo).
- **Motivo:** a planilha de estoque grava quantidade **com custo**, e isso só existe no estoque com valor
  (`BE-INCR-ESTOQUE-COM-VALOR`), que saiu do #1738 e volta em PR próprio, com ADR ainda por ratificar. Sem ele, a
  planilha não tem o que chamar.
- **Voltou (24/12/2026):** é o EV-25 do `BE-INCR-ESTOQUE-COM-VALOR-brief.md`, com o critério 22 de lá. Tipo `IMPORT_STOCK`.
- **O que a revisão já achou (rodada 1, A2):** entrada por planilha em produto que já tem físico dobraria o estoque.
  Quem planejar parte daí: produto com físico é erro de linha.

## 14. Write-set

- **PR-1:** `server/src/lib/spreadsheet.ts`, `server/src/lib/__tests__/spreadsheet*.test.ts`,
  `server/src/features/accounting/services/__tests__/DataExchangeImport*.test.ts`.
- **PR-2a:** `server/src/features/integration/services/cadastroImport/**` (validadores, chaves, comparação e formato; novo).
- **PR-2b:** `server/src/features/dynamicTables/domain/presets/modules/people/CustomerModule.ts` e o teste de presets,
  `server/src/features/integration/services/CustomersEmailRolloutService.ts` (novo), `server/src/scripts/customers-email-rollout.ts`
  (novo), `my-app/features/dashboard/category-views/people/components/PeopleWizardModal.tsx` e os testes. O serviço novo
  entra na lista de isentos de `dynamicTableWritersCallEffects.test.ts:18-24`, como o da escala: quem chama o efeito
  pós-escrita (`afterStructureWrite`) é o script. Sem isso o teste de varredura reprova.
- **PR-2:** `server/prisma/schema.prisma`, `server/prisma/migrations/*_data_exchange_row_cadastro/**`,
  `server/src/features/integration/services/CadastroImportService.ts` (novo),
  `server/src/features/integration/services/cadastroImport/**` (modelo e arquivo de erros),
  `server/src/features/integration/dtos/CadastroImportDto.ts` (novo),
  `server/src/features/integration/policies/CadastroImportPolicy.ts` (novo),
  `server/src/controllers/cadastroImportController.ts` (novo), `server/src/routes/cadastroImport.ts` (novo),
  `server/src/features/accounting/models/DataExchange.model.ts`,
  `server/src/features/accounting/repositories/DataExchangeRepository.ts` (e interface),
  `server/src/middleware/tenantMemberGate.ts` (uma entrada `só dono`).
- **PR-3:** os serviços do PR-2 e um job de limpeza em `server/src/jobs/` (novo ou passada em job que já roda).
- **PR-5:** `my-app/features/dashboard/components/import/**` (novo), `my-app/lib/services/cadastroImport.service.ts`
  (novo), as listas de clientes, produtos e serviços, `my-app/public/locales/pt/*.json` e `en/*.json`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, o registro de rotas,
  `server/src/docs/docs.paths.ts`, `auditCanonical.ts`.
- **Lido, sem diff:** `server/src/lib/cnpj.ts` e `server/src/lib/cpf.ts` (o PR-2a importa). Nenhum PR deste BRIEF toca
  `TextPresets.ts` ou estoque.
- Lugar do serviço (`features/integration/`): `assumido`. Se o `npm run check:arch` recusar integração lendo o
  repositório de jobs contábil, o serviço vai para `features/accounting/services/` com porta de escrita em tabela
  dinâmica, como o `StockRowWriterPort` (`PhysicalStockSync.ts:16-19`). Escolha de rotina: declarar no PR.

## 15. Frase de `executa`

> Executa o BE-INCR-IMPORTACAO-PLANILHA: PR-1, PR-2a, PR-2b, PR-2, PR-3 e PR-5.

## 16. Correções da revisão (rodadas 1 e 2)

Só o que é da planilha. Os achados do estoque com valor (A1 a A8 e os da rodada 2) seguem com o BRIEF dele.

**Rodada 1**

| Achado | O que mudou |
|---|---|
| A9 | Cada campo obrigatório mapeado (§4): coluna obrigatória, padrão declarado ou fork. Cliente sem e-mail virou o F-IP-5; na rodada 2 o item e o PR dele saíram para a fatia seguinte (§13). **Contestado em parte:** `category` do produto é opcional (`ProductModule.ts:31-36`); a obrigatória é a do serviço |
| A10 | Comparação sem máscara, gravação no formato da tela, nada reescrito (IP-11, critério 3). O "só por dígitos" desta correção estava errado para CNPJ com letra: corrigido no A17 |
| A11 | Leitor devolve o tipo da célula; número e data de XLSX não passam pelo conversor de texto (IP-3, critérios 4 e 5) |
| A12 | Registro e marca da linha na mesma transação (IP-12, critério 8) |
| A13 | Arquivo de erros entrou no checklist (IP-15); saiu de "reusa sem mudar" |
| A14 | Desfazer só restaura se a versão ainda é a da importação (IP-17, critério 13) |
| Coordenador | Migration da linha do job planejada: IP-6, primeiro commit do PR-2 |
| Coordenador | Planilha de estoque recusa produto com físico: o item saiu com a fatia do estoque por planilha (§13), que leva o achado |
| Forks | F-IP-1 saiu (regra do Odoo: sem chave, cria; a prévia avisa nome igual). F-IP-4 saiu (rotina, com medição no PR). Ficam F-IP-2, F-IP-3 e F-IP-5 |

**Rodada 2** (reprovou e mandou dividir)

| Achado | O que mudou |
|---|---|
| Dividir | O #1738 ficou só com este BRIEF, o nó e o recorte de LGPD do dossiê. O BRIEF do estoque com valor, o ADR e o dossiê dele saíram e voltam em PR próprio |
| A17 | "Só dígitos" apagava as letras do CNPJ alfanumérico; o revisor executou e dois CNPJs válidos ficaram iguais. Conferido em `lib/cnpj.ts:27`, `:56-58`. Agora: tira só a máscara, mantém letra, valida por `classifyTaxId` (IP-11, §4, critério 12, invariante do PR-2a). O mesmo erro estava na borda "dado antigo" (§5), nas escolhas (§6) e no §9: corrigidos. Telefone segue por dígitos, que é o certo |
| Cliente sem e-mail (achado da rodada 2; id não veio no roteiro desta sessão) | O texto prometia mudar as tabelas instaladas "pela sincronização de presets"; ela não muda `required` (`PresetSyncService.ts:39-40`, `:220`). O item saiu (era o IP-21, PR-2b) e virou fatia seguinte, com o achado registrado e o molde certo (§13). Aqui a linha sem e-mail é `INVALID` com o motivo (IP-9, critério 11) |
| Estoque por planilha | Saiu (era o IP-16, PR-4, critério 12 antigo): depende do estoque com valor. Fatia seguinte (§13) |
| Releitura desta sessão | O PR-5 esperava o PR-3, mas nenhum item de tela chamava o `undo`: entrou o IP-27. Faltava dizer se a rota nova abre ao funcionário: não abre; a família entra no gate como `só dono` (IP-7, §5, checklist, write-set do PR-2). Validador de CPF/CNPJ deixou de ser insumo ausente (§8) |

**Respostas do dono e sobra da rodada 2** (22/12, depois do #1738)

| Ponto | O que mudou |
|---|---|
| F-IP-2, F-IP-3, F-IP-5 | Respondidos na opção (a). O IP-21 e o PR-2b voltam, com o ajuste próprio das tabelas instaladas |
| Contradição do critério 19 com o IP-18 | O critério apagava as linhas em 7 dias; o item, só o dado pessoal em 30. Vale o item: 7 dias para o arquivo, 30 para o dado pessoal. Entrou o que acontece com o `commit` depois disso |
