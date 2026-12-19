# INVENTARIO-BRD — bordas: validação de entrada e tratamento de erro

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

- **Tema:** C — bordas: validação de entrada e tratamento de erro
- **Prefixo:** BRD
- **Data:** 2026-11-10
- **Commit analisado:** `d3cf331e7`
- **Modo:** descoberta (somente leitura). Skill `estruturas-implicitas`, contexto `docs/estruturas-implicitas/CONTEXTO.md` (confirmado em 2026-11-10).
- **Forma-alvo (copiada do bloco de tema, com o campo do contexto):** Validar na borda e confiar dentro: um schema por ponto de
  entrada, com Zod 4 nos DTOs de `server/` (o tipo é derivado do schema; o front usa os tipos gerados do snapshot de DTO e não importa
  do backend), do qual o tipo é derivado. Erros com tipo próprio por categoria, tratados em um ponto por camada. Mudar o que o usuário
  vê numa falha é Correção ou Produto, nunca Representação.

## Legenda e método

- `S/` = `server/src/`; `M/` = `my-app/`.
- **[OBS ✔]** linha reaberta e lida pela sessão principal. **[OBS]** linha vinda da coleta (leitor ou script de contagem), **não
  reaberta**. **[INF]** inferido; a ficha diz de quê.
- A coleta foi feita por seis leitores (um por família de borda), que copiaram trecho com `arquivo:linha` e não classificaram. Tipo,
  Classe, D e score são da sessão principal.
- **Contagens de handler** vêm de um script de leitura (fora do repositório) que separa cada controller por declaração exportada e
  procura, no corpo de cada handler, leitura de `req.body|query|params|headers|file` e chamada `.parse(`/`.safeParse(`. Limites do
  script: (a) "com schema" quer dizer **ao menos uma** chamada de parse no handler, não que toda fonte lida passou por schema;
  (b) handler montado por fábrica (`crud({...})` no DP, `handler(schema, ...)` em `taxSimulationController`, objeto devolvido por
  `createAccountingBindingController`) conta como uma declaração só, então o total detectado (457) é menor que o de rotas (530).
- **Regra de log e erro do projeto:** `docs/adr/ADR-OBSERVABILIDADE.md` (OBS-R1..R14). O ADR declara que o legado **não é varrido**
  (§8: 477 mensagens e 138 `logger.error`; OBS-R5 "vale para código novo"). Quando um achado daqui já é dívida aceita lá, a linha diz.
- **Zona proibida** (do contexto): achado que cai em pagamento, transmissão fiscal/assinatura, autenticação, contrato de API ou motor
  DynamicTable leva a marca **ZP** e não entra na lista de candidatas do fechamento.
- Não existe fila de mensagens no escopo: nenhuma ocorrência de consumidor (`bullmq`, `amqp`, `kafka`, `subscribe(`) em `S/` fora de
  teste [OBS ✔, grep]. `REDIS_URL` está no schema de ambiente e não tem leitor [OBS ✔, grep].

---

# Parte A: pontos transversais do server

## BRD-01 Envelope de erro e ponto único de tratamento (sai)

- **Borda:** toda resposta de erro HTTP do server.
- **Formato esperado e onde está declarado:** `StandardApiErrorResponse { code, message, details? }`, tipo local de
  `S/lib/apiUtils.ts:9-13` [OBS ✔]. Não há schema de resposta de erro; o snapshot de DTO não cobre erro [INF, não conferido].
- **Ponto de tratamento:** `handleApiError` (`S/lib/apiUtils.ts:19-81`), chamado no `catch` de cada controller (468 `catch` de
  produção respondem por ele ou por `res.status`, contagem do script) e no handler global (`S/app.ts:114-116`) [OBS ✔].
- **Hierarquia de erro:** `AppError` + 37 subclasses em `S/lib/errors.ts` [OBS ✔, contagem]. `details` só sai para 6 subclasses
  listadas à mão (`apiUtils.ts:39`) [OBS ✔].
- **O que o cliente recebe hoje são quatro formatos de corpo de erro:**

| # | Formato | Quem produz | Quantas vezes | Evidência |
|---|---|---|---|---|
| 1 | `{ success:false, error:'<texto>' }` | controllers, direto: 401 (`'Unauthorized'` 330×, `'Authentication required'` 60×) e ~30 respostas 400 com texto | 420 | [OBS ✔, grep] `S/controllers/fiscalCertificateController.ts:38`; `S/controllers/analyticsController.ts:11` |
| 2 | `{ success:false, error:{ formErrors, fieldErrors } }` | controllers, quando `safeParse` falha (`error.flatten()`) | 485 | [OBS ✔] `S/controllers/payableController.ts:34-36`; contagem do script |
| 3 | `{ code, message, details? }`, **sem** `success` | `handleApiError`: `AppError`, `ZodError` lançado por `.parse(` (13 chamadas), Prisma `P2002`/`P2025`, 500 | todo erro lançado | [OBS ✔] `S/lib/apiUtils.ts:26-64`, `:81` |
| 4 | `{ error:'Route not found', message }` | 404 de rota | 1 | [OBS ✔] `S/app.ts:103-108` |

- **Confiança indevida:** `prismaCode = (error as { code?: string })?.code` (`apiUtils.ts:24`) trata qualquer erro com `code`
  `P2002`/`P2025` como Prisma [OBS ✔]. O handler global não confere `res.headersSent` (`app.ts:114-116`) [OBS ✔].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Entrada fora do schema, via `safeParse` | devolve na hora | 400, formato 2 | nada (não passa por `handleApiError`) | [OBS ✔] `payableController.ts:34-36` |
| Entrada fora do schema, via `.parse(` ou `throw new ValidationError` no mesmo controller | lança, cai no `catch` | 400, formato 3 (`VALIDATION_ERROR` com `issues`, ou `code` da `ValidationError`) | `info` `api.error` | [OBS ✔] `apiUtils.ts:26-32`; `S/controllers/accountingController.ts:547-551` (o mesmo handler usa os dois caminhos) |
| Sem sessão no controller | devolve na hora | 401, formato 1, dois textos | nada | [OBS ✔, grep] |
| `AppError` de serviço | converte | status da classe, formato 3 | `info`; `warn` em 401/403 | [OBS ✔] `apiUtils.ts:33-41`, `:75-79` |
| Erro não reconhecido | converte | 500 `INTERNAL_SERVER_ERROR`; com `NODE_ENV=development`, `rawError` e `stack` no corpo | `error` com o erro inteiro | [OBS ✔] `apiUtils.ts:59-74` |
| Rota inexistente | responde | 404, formato 4, ecoa `originalUrl` | nada | [OBS ✔] `app.ts:103-108` |

## BRD-02 Leitura do corpo da requisição (`app.ts`) (entra)

- **Borda:** bytes do corpo de toda requisição `/api`.
- **Formato esperado:** JSON ou `urlencoded`; declarado só pela configuração `json({ verify })` e `urlencoded({ extended:true })`
  (`S/app.ts:55-60`) [OBS ✔]. Sem `limit`: vale o padrão da biblioteca (100 kb) [INF, do padrão do body-parser].
- **Validação:** sintática, da biblioteca. O `verify` guarda os bytes crus em `req.rawBody` para **toda** requisição JSON; só o
  webhook de DF-e lê (`app.ts:52-58`; `S/controllers/fiscalDocumentController.ts:182`) [OBS ✔ / OBS].
- **Confiança indevida:** `(req as express.Request & { rawBody?: Buffer })` (`app.ts:57`) [OBS ✔].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| JSON malformado | o erro do body-parser vai ao handler global; `handleApiError` não o reconhece (não é `ZodError`, `AppError` nem Prisma) | **500** `INTERNAL_SERVER_ERROR` | `error` `api.error`, como defeito | [OBS ✔] `app.ts:55`, `:114-116`; `apiUtils.ts:59-64`, `:73-74`. [INF] o body-parser lança erro com `status` 400; nenhum `entity.parse.failed` no código [OBS ✔, grep] |
| Corpo acima do limite | idem | **500** (a biblioteca sinaliza 413) | `error` | idem; [OBS ✔, grep] nenhum `entity.too.large` |
| Upload acima do limite (multer) | ver BRD-62 | | | |

## BRD-03 Variáveis de ambiente (entra)

- **Borda:** `process.env` no boot e em tempo de execução.
- **Formato esperado e onde:** `buildEnvSchema` (Zod) em `S/config/env.ts:101-119` valida **8** variáveis: `NODE_ENV`, `PORT`,
  `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `OPENAI_API_KEY`, `VECTOR_DB_PATH`, `REDIS_URL` [OBS ✔]. O objeto tipado `env` pede
  "prefira importar isto" (`env.ts:138`); só **1** arquivo de produção importa algo deste módulo por nome
  (`S/lib/attachmentStorage.ts`) [OBS ✔, grep; qual símbolo ele importa não foi conferido].
- **Validação:** falha no boot com mensagem agregada (`env.ts:124-136`) [OBS ✔]. `JWT_SECRET` é exigido de novo, com tamanho ≥ 32, em
  `S/lib/jwt.ts:5-11` [OBS ✔].
- **Lidas fora do schema** (leitura direta de `process.env`, sem tipo nem validação central) [OBS ✔, grep; valores não copiados]:

| Variável | Onde | Conversão e default | Valor inválido |
|---|---|---|---|
| `ALLOWED_ORIGIN` | `S/app.ts:41` | `\|\| 'http://localhost:3000'` | ausente em produção: CORS fica em `localhost`, sem aviso |
| `ALERT_WEBHOOK_URL` | `S/lib/alertWebhook.ts:36-37` | ausente: `return` | alertas de job deixam de sair, sem aviso no boot |
| `MAX_IMPORT_SIZE_BYTES` | 5 controllers (`dataExchangeController.ts:24`, `fiscalDocumentController.ts:194`, `nfeController.ts:35`, `reconciliationController.ts:30`, `referentialCatalogController.ts:18`) | `Number(x) \|\| 10 MB` | não numérico ou `0`: default em silêncio |
| `MAX_ATTACHMENT_SIZE_BYTES` | `documentAttachmentController.ts:20`, `sourceDocumentController.ts:127` | `Number(x) \|\| 50 MB` | idem |
| `DELIVERY_CONFIRM_RATE_LIMIT`, `DFE_SIGNER_RATE_LIMIT` | `S/routes/accounting.ts:396`; `S/middleware/dfeSignerDeviceAuth.ts:59` | `Number(x)`, default no código | inválido ou ≤ 0: default [OBS, coleta A] |
| `LOG_ERROR_DIR`, `LOG_ACCESS_DIR` | `S/lib/logger.ts:34`; `S/lib/accessLog.ts:57` | caminho | não lido |
| `AUDIT_DATA_EXCHANGE_DOWNLOADS`, `AUDIT_DOWNLOAD_ATTACHMENTS` | `DataExchangeExportService.ts:666`; `DocumentAttachmentService.ts:214` | `=== 'true'` | qualquer outro texto: desligado |
| `ATTACHMENTS_DIR` | `S/config/env.ts:162-163` e `S/lib/attachmentStorage.ts` | `\|\|` caminho padrão | não lido |
| `PORT` | `S/server.ts:18` | `\|\| 3001` (o schema valida `PORT`, mas quem usa lê cru) | |
| intervalos de job (`process.env[name]`) | 6 arquivos em `S/jobs/` (`AccountingSyncScheduler.ts:54`, `DfePollScheduler.ts:41`, `dfePollPending.job.ts:14`, `LegalParamsRecalcScheduler.ts:30`, `PtaxRateScheduler.ts:36`, `VecOrphanSweepScheduler.ts:31`) | ver BRD-71 | |
| `DFE_PARTNER*`, `DFE_PARTNER_ENV*`, `DFE_ASSINADOR*`, `REINF_TP_AMB`, `LLM_CALL_TIMEOUT_MS`, chaveiros de segredo | `selectDfeEmissor.ts:44-45`, `selectDfeAssinador.ts:21-25`, `DfeSignerService.ts:296`, `S/lib/reinf.ts:151`, `S/lib/llm/LlmProvider.ts:68-77`, `S/lib/secretBox.ts` | ver BRD-71 | |

- **`NODE_ENV` ausente vale `development`** (`env.ts:105`, `:125`) [OBS ✔]. Dependem dessa leitura: o corpo de 500 com `stack`
  (`apiUtils.ts:66-68`), e as guardas "recusa produção" de `NullEmissor.ts:60`, `NullCollectionProvider.ts:31` e
  `FakePscServer.ts:53`, que só disparam com `NODE_ENV === 'production'` [OBS ✔].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Variável do schema ausente ou inválida | lança no boot | processo não sobe | mensagem agregada | [OBS ✔] `env.ts:126-134` |
| `.env` ilegível no parse manual | `catch` vazio com comentário; segue para o schema | nada | nada (`console` é exceção aceita, OBS-R1) | [OBS ✔] `env.ts:50-54`, `:85-87` |
| Variável fora do schema ausente ou inválida | default em silêncio | nada | nada, salvo `OPENAI_API_KEY` em produção (`env.ts:142-146`) | tabela acima |

---

# Parte B: rotas de API com DTO (entra)

## BRD-04 Padrão das rotas e o que foge dele

- **Borda:** as 530 rotas dos 41 arquivos de `S/routes/` (enumeração em `INVENTARIO-AUT.md`, não refeita).
- **Formato esperado e onde:** um schema Zod por entrada em `S/features/*/dtos/*Dto.ts` (77 arquivos com `z.object`; 1.359 usos de
  `.strict()`; 11 arquivos de DTO sem nenhum `.strict()`) [OBS ✔, grep]. O tipo é derivado do schema.
- **Validação:** no controller, `Schema.safeParse(req.body | req.query | req.params)` e resposta 400 no formato 2 de BRD-01.
- **Contagem (script):** 90 controllers, **457** handlers detectados: **409** com schema no corpo do handler, **10** por auxiliar
  local que faz o parse, **18** que não leem entrada, **20** que leem entrada sem schema.
- **Os 20 handlers que leem entrada sem schema** [OBS, script; 4 reabertos ✔]:
  - `analyticsController`: `getAnalyticsPresets:8` (query ✔), `getPresetAnalyticsPresets:36` (params), `discoverTableKPIs:88` (params)
  - `analyticsDefinitionsController`: `deleteAnalyticsDefinition:79` (params)
  - `attachmentsController`: `downloadAttachment:83`, `deleteAttachment:112` (params)
  - `dashboardController`: `getDashboardPresetByKey:437` (params)
  - `documentsController`: `listDocuments:107` (query ✔)
  - `dfeSignerController`: `gerarCodigoDfeSigner:15`, `getDfeSigner:27`, `revogarDfeSigner:39` (params)
  - `fiscalCertificateController`: `getFiscalCertificate:35` (params ✔), `deleteFiscalCertificate:48` (params)
  - `legalParameterController`: `publishLegalParameter:76` (params ✔), `revokeLegalParameter:87` (params)
  - `nfceContingenciaController`: `getNfceContingencia:28` (params); `nfceCscController`: `listNfceCscs:28` (params)
  - `pscCredentialController`: `getPscCredential:52`, `deletePscCredential:64`, `deletePscProvider:114` (params)
  - Em 18 dos 20 o dado é um identificador de rota (`:unitId`, `:id`) repassado ao resolvedor de escopo ou ao serviço.
- **Confiança indevida:**
  - Paginação por conversão solta: `Math.max(1, Number(req.query.page || 1))` (`S/controllers/documentsController.ts:112-113`);
    `Number(pageRaw) || 1`, `Number(sizeRaw) || 50` (`S/controllers/dynamicTablesController.ts:88-89`) [OBS ✔].
  - Validação à mão ao lado do schema: `parseInt(req.query.year as string, 10)` + `throw new ValidationError`
    (`S/controllers/accountingController.ts:546-549`) [OBS ✔].
  - 156 linhas de controller leem `req.params.x`, `req.query.x` ou `req.body.x` fora de uma chamada de parse (grep). É **teto**: parte
    delas monta o objeto que vai ao `safeParse` na linha seguinte. Não reabertas uma a uma [OBS, grep].
  - `String(req.params...)` 8×, `Number(req.query|params|body...)` 2× [OBS ✔, grep].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Corpo/query/params fora do schema | devolve | 400, formato 2 | nada | BRD-01 |
| `page=abc` em `listDocuments` | `Number('abc')` = `NaN`; `Math.max(1, NaN)` = `NaN` segue ao serviço | não conferido | não conferido | [OBS ✔] `documentsController.ts:112`; efeito [INF] |
| `page=abc` em `getTableData` | `Number(x) \|\| 1`: página 1 em silêncio | 200 com a página 1 | nada | [OBS ✔] `dynamicTablesController.ts:88` |
| Identificador de rota sem schema | repassa a string | 404 ou 403 vindos do serviço | conforme BRD-01 | lista acima |
| Erro de serviço | `catch` → `handleApiError` | formato 3 | conforme BRD-01 | BRD-01 |

## BRD-05 a BRD-44 — uma ficha por arquivo de rota

Rotas: contagem do `INVENTARIO-AUT.md`. Handlers: script (ver limites na legenda). "Lê sem schema": nomes em BRD-04.
Tabela de falhas de todas: a de BRD-04 (o tratamento é o mesmo `safeParse` → 400 formato 2; `catch` → `handleApiError`).

| Ficha | Arquivo de rota | Rotas | Controllers | Handlers detectados | Com schema | Por auxiliar | Sem entrada | Lê sem schema | Observação |
|---|---|---|---|---|---|---|---|---|---|
| BRD-05 | `accounting-binding.ts` | 4 | 1 | 1 | 1 | 0 | 0 | 0 | fábrica: os 4 handlers têm `safeParse` (`accountingBindingController.ts:62`, `:111`, `:134`, `:155`) [OBS ✔]; a **resposta** também passa por schema (`:184`, `:187`) |
| BRD-06 | `accounting-kit.ts` | 8 | 3 | 3 | 3 | 0 | 0 | 0 | fábrica nos 2 controllers de `sectorKits`; não abertos |
| BRD-07 | `accounting.ts` | 207 | 40 | 208 | 195 | 1 | 2 | 10 | `taxSimulationController` (7 rotas) fora da contagem: `handler(schema, ...)` aplica `safeParse` por construção (`taxSimulationController.ts:26`, `:38-43`) [OBS ✔]. Os 10 sem schema: certificado, PSC, assinador, CSC, contingência |
| BRD-08 | `analytics.ts` | 7 | 1 | 7 | 4 | 0 | 0 | 3 | `resolveChartData(ctx, key, { ...req.query })` repassa a query inteira depois de validar só `key` (`analyticsController.ts:26-29`) [OBS ✔] |
| BRD-09 | `analyticsDefinitions.ts` | 4 | 1 | 4 | 2 | 0 | 1 | 1 | |
| BRD-10 | `auth.ts` | 4 | 2 | 4 | 2 | 0 | 2 | 0 | ZP (autenticação) |
| BRD-11 | `bankSettlements.ts` | 5 | 1 | 5 | 5 | 0 | 0 | 0 | |
| BRD-12 | `chat-instances.ts` | 5 | 1 | 5 | 5 | 0 | 0 | 0 | |
| BRD-13 | `chat-messages.ts` | 2 | 1 | 2 | 2 | 0 | 0 | 0 | |
| BRD-14 | `chat.ts` | 1 | 1 | 1 | 1 | 0 | 0 | 0 | a resposta do modelo é a borda que importa: BRD-57 |
| BRD-15 | `collectionCharges.ts` | 7 | 1 | 7 | 7 | 0 | 0 | 0 | inclui o webhook (BRD-46) |
| BRD-16 | `counterparties.ts` | 5 | 1 | 5 | 5 | 0 | 0 | 0 | |
| BRD-17 | `crm.ts` | 19 | 3 | 19 | 15 | 0 | 2 | 2 | os 2 sem schema são de anexo (BRD-66) |
| BRD-18 | `dashboard-layout.ts` | 5 | 1 | 5 | 4 | 0 | 1 | 0 | |
| BRD-19 | `dashboard.ts` | 10 | 2 | 10 | 5 | 0 | 4 | 1 | |
| BRD-20 | `dfe.ts` | 17 | 1 | 17 | 16 | 0 | 1 | 0 | inclui o webhook (BRD-47) e upload de retorno (BRD-64) |
| BRD-21 | `dfeAssinador.ts` | 1 | 1 | 1 | 1 | 0 | 0 | 0 | BRD-48. Os outros 3 handlers do controller estão montados em `accounting.ts` |
| BRD-22 | `dimensions.ts` | 7 | 1 | 7 | 7 | 0 | 0 | 0 | |
| BRD-23 | `documents.ts` | 8 | 1 | 8 | 5 | 0 | 2 | 1 | upload: BRD-66 |
| BRD-24 | `dp.ts` | 66 | 7 | 13 | 5 | 8 | 0 | 0 | fábrica `crud({...})`: o auxiliar `parse(schema, raw, res)` responde 400 formato 2 (`dpCadastrosController.ts:34-39`) [OBS ✔]. Os outros 4 controllers do DP não abertos |
| BRD-25 | `dynamic-tables.ts` | 17 | 2 | 17 | 16 | 0 | 1 | 0 | o schema da **linha** é o do motor: BRD-70 |
| BRD-26 | `entryApprovals.ts` | 6 | 1 | 6 | 6 | 0 | 0 | 0 | |
| BRD-27 | `lalur.ts` | 16 | 1 | 16 | 16 | 0 | 0 | 0 | |
| BRD-28 | `legalParameters.ts` | 6 | 1 | 6 | 4 | 0 | 0 | 2 | `String(req.params.id)` (`legalParameterController.ts:80`) [OBS ✔] |
| BRD-29 | `mitExports.ts` | 2 | 1 | 2 | 2 | 0 | 0 | 0 | |
| BRD-30 | `nfe.ts` | 3 | 1 | 3 | 3 | 0 | 0 | 0 | upload de XML: BRD-63 |
| BRD-31 | `packageAcceptances.ts` | 4 | 1 | 4 | 4 | 0 | 0 | 0 | |
| BRD-32 | `packageBalances.ts` | 1 | 1 | 1 | 1 | 0 | 0 | 0 | |
| BRD-33 | `payables.ts` | 9 | 1 | 9 | 8 | 1 | 0 | 0 | |
| BRD-34 | `paymentAccounts.ts` | 7 | 1 | 7 | 7 | 0 | 0 | 0 | ZP (pagamento) |
| BRD-35 | `receivables.ts` | 9 | 1 | 8 | 7 | 1 | 0 | 0 | |
| BRD-36 | `reconcilePending.ts` | 2 | 1 | 2 | 2 | 0 | 0 | 0 | |
| BRD-37 | `reinfBatches.ts` | 3 | 1 | 3 | 3 | 0 | 0 | 0 | |
| BRD-38 | `sales.ts` | 4 | 1 | 4 | 4 | 0 | 0 | 0 | |
| BRD-39 | `saved-views.ts` | 4 | 1 | 4 | 4 | 0 | 0 | 0 | |
| BRD-40 | `serviceFiscalSuggestions.ts` | 2 | 1 | 2 | 2 | 0 | 0 | 0 | resposta de modelo: BRD-58 |
| BRD-41 | `simples.ts` | 19 | 1 | 19 | 19 | 0 | 0 | 0 | |
| BRD-42 | `taxAssessments.ts` | 8 | 1 | 8 | 8 | 0 | 0 | 0 | |
| BRD-43 | `teammates.ts` | 8 | 2 | 8 | 6 | 0 | 2 | 0 | |
| BRD-44 | `users.ts` | 6 | 1 | 6 | 6 | 0 | 0 | 0 | ZP (autenticação) |

## BRD-45 Rotas sem DTO por natureza: `/health`, documentação e 404

- `GET /health`: sem entrada. `catch (err) { checks.database = 'error' }` não registra a causa (`S/app.ts:85-90`) [OBS ✔]. Usuário
  vê 503 `degraded`. `S/routes/docs.ts:48` tem `catch` vazio (script), não aberto.

---

# Parte C: entradas sem sessão de usuário (entra)

## BRD-46 Webhook do provedor de pagamento — ZP

- **Borda:** `POST /api/payment-collection/webhook/:provider/:accountId`, pública (`S/routes/collectionCharges.ts:31-32`) [OBS].
- **Formato esperado e onde:** `CollectionWebhookParamsSchema` (`.strict()`) para os parâmetros de rota
  (`S/features/accounting/dtos/CollectionChargeDto.ts:74-76`) [OBS]. Cabeçalhos e query: **nenhum schema**; o corpo não é lido
  (`S/controllers/collectionChargeController.ts:111-119`) [OBS].
- **Validação:** assinatura HMAC-SHA256 sobre `data.id` (query), `x-request-id` e `ts`, com comparação em tempo constante e janela
  de repetição (`S/features/accounting/collection/MercadoPagoCollectionProvider.ts:90-120`) [OBS]. Cobre o que é usado: o único dado
  aproveitado é `data.id`, e o estado vem de uma re-consulta ao provedor (`CollectionChargeService.ts:270-274`) [OBS ✔].
- **Confiança indevida:** `req.query as Record<string, unknown>` (`collectionChargeController.ts:119`) [OBS].

| Falha | O que o código faz | O que o provedor vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Parâmetros de rota fora do schema | devolve | 401 `{success:false}` | nada | [OBS] `collectionChargeController.ts:115-116` |
| Conta inexistente, inativa ou de outro provedor | devolve | 401 | nada | [OBS ✔] `CollectionChargeService.ts:258-259` |
| Credencial ilegível ou chave-mestra ausente | `catch {}` → 401 | 401 | **nada** | [OBS ✔] `CollectionChargeService.ts:260-265` |
| Assinatura inválida, cabeçalho malformado, fora da janela | devolve; o motivo (`signature`/`malformed`/`replay_window`) é descartado | 401 | **nada** | [OBS ✔] `CollectionChargeService.ts:267-268`; [OBS] provider `:94-118` |
| `webhookSecret` ausente na credencial decifrada | `createHmac` lança fora de `try` | 500 | `error` | [OBS] provider `:114`; possibilidade de a credencial vir sem o campo [INF] |
| Ordem que não é nossa | devolve | 200 | nada | [OBS ✔] `:270-271` |
| Falha na re-consulta ou ao aplicar | `catch` registra e devolve 200 (o job de poll assume) | 200 | `logger.error` com a mensagem | [OBS ✔] `:272-281` |
| Status do provedor desconhecido ou ausente (`?? ''`) | mantém `PENDING` | 200 | `warn` | [OBS ✔] `CollectionChargeService.ts:455-462`; provider `:246-247` |

## BRD-47 Webhook de documento fiscal — ZP

- **Borda:** `POST /api/nfe/dfe/webhook/:partner`, pública (`S/routes/dfe.ts:58`) [OBS].
- **Formato esperado e onde:** `WebhookParamsSchema` para `:partner` (`FiscalDocumentDto.ts:80`); corpo cru (`rawBody ??
  Buffer.alloc(0)`) e cabeçalhos por cast, sem schema (`S/controllers/fiscalDocumentController.ts:180-183`) [OBS].
- **Validação:** `port.verifyWebhook(headers, rawBody)` do adaptador (`FiscalDocumentLifecycleService.ts:999`) [OBS]. **Nenhum
  adaptador declara `webhook: true`**: `NullEmissor`, `ManualEmissor`, `DfeDisabledEmissor` e `SefazNfeEmissor` devolvem `{ ok:false }`
  [OBS, coleta; a busca por implementações foi truncada em 60 linhas]. Hoje a rota responde 401 em todo caso [INF, da linha anterior].

| Falha | O que o código faz | O que o parceiro vê | O que fica em log | Evidência |
|---|---|---|---|---|
| `:partner` fora do schema | devolve | **400** formato 2 (no webhook de pagamento a mesma falha é 401) | nada | [OBS] `fiscalDocumentController.ts:180-181` |
| Parceiro não habilitado, sem capacidade de webhook, assinatura inválida | devolve | 401 | nada | [OBS] `FiscalDocumentLifecycleService.ts:993-1002` |
| Documento não encontrado | devolve | 200 | nada | [OBS] `:1003-1007` |
| Falha na re-consulta | `catch` registra, devolve 200 | 200 | `logger.error` | [OBS] `:1013-1019` |

## BRD-48 Assinador local: pareamento de dispositivo — ZP

- **Borda:** `POST /api/dfe-assinador/v1/pareamento`, sem JWT (`S/routes/dfeAssinador.ts:13`) [OBS]. É a única rota do canal; tarefas
  e resultado ainda não existem (comentário `:9`) [OBS].
- **Formato esperado e onde:** `DfeSignerPareamentoBodySchema` `.strict()` com tamanhos e regex
  (`S/features/accounting/dtos/DfeSignerDto.ts:15-22`); `Bearer` por regex (`S/middleware/dfeSignerDeviceAuth.ts:20`) [OBS].
- **Validação:** cobre o corpo inteiro. No serviço: código de pareamento (hash, validade, uso único consumido dentro da transação),
  certificado legível, raiz de CNPJ, validade e impressão digital (`DfeSignerService.ts:94-172`) [OBS].
- **Confiança indevida:** `facts.cnpj!`, `token!` (`DfeSignerService.ts:153-154`) [OBS].

| Falha | O que o código faz | O que o dispositivo vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Corpo fora do schema | devolve | 400 formato 2 | nada | [OBS] `dfeSignerController.ts:57-58` |
| Token malformado, desconhecido ou revogado | devolve | 401 formato 1 | `warn` `auth.denied` (sem o token) | [OBS] `dfeSignerDeviceAuth.ts:28-31` |
| Código inválido, vencido, usado; certificado ilegível, de outra raiz, vencido | `AppError` 400 com código próprio | 400 formato 3 | `info` | [OBS] `DfeSignerService.ts:100-137` |
| Limite de taxa | resposta padrão da biblioteca | 429 no formato da biblioteca | não conferido | [OBS] `dfeSignerDeviceAuth.ts:56-68` |

## BRD-49 Callback do PSC (assinatura em nuvem) — ZP

- **Borda:** `GET /api/accounting/psc-credentials/callback`, pública (`S/routes/accounting.ts:297`) [OBS].
- **Formato esperado e onde:** `PscCallbackQuerySchema` `.strict()` (`PscCredentialDto.ts:16-22`) [OBS]. Cobre a query inteira.
- **Validação:** `state` com HMAC e comparação em tempo constante; autorização pendente existente, não usada, não vencida; consumo
  atômico antes de chamar o PSC (`PscCredentialService.ts:138-149`, `:417-425`) [OBS].

| Falha | O que o código faz | O que o navegador vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Query fora do schema | devolve | 400 formato 2 | nada | [OBS] `pscCredentialController.ts:43-44` |
| `state` inválido, vencido, já usado | `AppError` 400 `PSC_STATE_INVALIDO` | 400 formato 3 | `info` | [OBS] `PscCredentialService.ts:141-149` |
| Chaveiro não provisionado | `AppError` 503 | 503 | `error` | [OBS] `S/lib/secretBox.ts:58` |
| Chaveiro malformado | `Error` simples | **500** | `error` | [OBS] `secretBox.ts:65-76` |
| Gancho pós-autorização falha | `catch` registra, mantém a credencial | 200 | `warn` | [OBS] `PscCredentialService.ts:194-201` |

---

# Parte D: respostas de serviço externo (sai a chamada, entra a resposta)

## BRD-50 Wrapper de saída `outboundFetch`

- **Borda:** toda chamada `fetch` a integração (`mercado_pago`, `bcb_ptax`, `psc`, `sefaz` no tipo; `S/lib/outboundHttp.ts:4`) [OBS].
- **O que faz:** uma tentativa, sem retry; **não impõe timeout** (usa o `signal` do chamador; os quatro chamadores passam um);
  não lê o corpo; não lança em status não-2xx; registra `integration.call` e, na rejeição, `integration.failed`, e relança o erro
  como veio (`outboundHttp.ts:13-44`) [OBS]. É a regra OBS-R10 do ADR, já implementada.
- Saídas que não passam por ele: `alertWebhook.ts` (por desenho, para não dar laço), `SefazSoapClient.ts` (`node:https` com mTLS,
  replica os dois eventos à mão, `:97-113`) e os SDKs de LLM [OBS].

## BRD-51 Mercado Pago: ordens e relatório de liberações — ZP

- **Borda:** `S/features/accounting/collection/MercadoPagoCollectionProvider.ts`: `call()` (criar, consultar, cancelar ordem) e
  `raw()` (pedir, listar, baixar relatório).
- **Formato esperado e onde:** `interface MpOrder` (`:213-229`), **só tipo**; nenhum schema Zod sobre a resposta [OBS].
- **Validação:** parcial e à mão: `isRecord(json) && typeof json.id === 'string'` (`:206-208`), depois
  `return json as unknown as MpOrder` (`:209`) [OBS ✔]. Na lista de relatórios: `Array.isArray` e filtro por três campos string, com
  `f.file_name as string` (`:135-139`) [OBS ✔].
- **Timeout:** 15 s em `call()`, 60 s em `raw()`. **Retry:** não [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Rede ou timeout | `CollectionProviderError('inacessível: <nome do erro>', null)` | erro tratado pelo serviço (`CollectionChargeService.ts:214`, `:412`, `:517-521`, não abertos) | `integration.failed` do wrapper | [OBS] `:179-190` |
| Status não-2xx | lança com status e código extraído de `errors[0].code` ou `error` | idem | `integration.call` em `warn` | [OBS ✔] `:198-205` |
| Corpo não é JSON | `json = null` em silêncio; cai em "sem order id" | idem | nada próprio | [OBS ✔] `:191-197`, `:206-208` |
| Ordem sem `status` ou sem `payments` | `?? ''` e `?.`; segue | cobrança fica `PENDING` | `warn` no serviço (BRD-46) | [OBS ✔] `:231-252` |
| Item da lista de relatórios fora do formato | **descartado em silêncio**, sem contagem | nada | nada | [OBS ✔] `:136-139` |
| Lista de relatórios ilegível | lança `CollectionProviderError(..., 200)` | o job conta `failed` | `logger.warn` por conta | [OBS ✔] `:129-135`; [OBS] `ReleaseReportService.ts:175-185` |

## BRD-52 Banco Central: PTAX

- **Borda:** `S/features/fx/clients/BcbPtaxClient.ts`. **É a ficha de referência da forma-alvo.**
- **Formato esperado e onde:** `BcbPtaxResponseSchema` (Zod) em `features/fx/models/ptax` (não aberto) [OBS].
- **Validação:** `safeParse` do corpo inteiro (`:61`); fora do contrato vira `PtaxClientError` com a primeira issue (`:62`) [OBS].
- **Timeout:** 10 s. **Retry:** não; o job tenta de novo no tick seguinte [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Status não-2xx, rede, timeout, corpo fora do contrato | tudo vira `PtaxClientError` | nada (é job); o resumo conta `failed` por moeda | `integration.*` do wrapper; `warn` `job.completed` com `failed>0`; `error` + alerta se o job lança | [OBS] `BcbPtaxClient.ts:45-62`; `PtaxSyncService.ts:55-63`; `S/jobs/PtaxRateScheduler.ts:57-76` |

## BRD-53 PSC: assinatura e OAuth — ZP

- **Borda:** `S/features/accounting/dfe/psc/PscAssinador.ts` (`POST oauth/signature`) e
  `S/features/accounting/services/PscCredentialService.ts` (`POST oauth/token`, `GET oauth/certificate-discovery`).
- **Formato esperado e onde:** nenhum schema. Leitura por cast: `(body as { signatures?: Array<...> }).signatures?.find(...)`
  (`PscAssinador.ts:67`) [OBS ✔]; `(await res.json()) as Record<string, unknown>` (`PscCredentialService.ts:357`) [OBS].
- **Validação:** à mão e suficiente para o que é usado: `raw_signature` presente e em base64 (`PscAssinador.ts:68`); `access_token`
  string não vazia e `expires_in` > 0 (`PscCredentialService.ts:306-310`) [OBS ✔ / OBS].
- **Contrato da função:** `assinarHash` devolve `{ ok:false, code }` em vez de lançar [OBS ✔].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Rede, timeout | `ok:false` `PSC_INDISPONIVEL` | bloqueio de emissão (`AssinaturaRemotaError`) | `integration.failed` do wrapper | [OBS ✔] `PscAssinador.ts:44-56` |
| 401 / 403 / 429 / outro não-2xx | `ok:false` com código por status | idem | `integration.call` `warn` | [OBS ✔] `:57-60` |
| Corpo não é JSON | `ok:false` "ilegível" | idem | nada próprio | [OBS ✔] `:61-66` |
| Corpo é o JSON `null` | `(body as ...).signatures` lança `TypeError` **fora** do `try` | erro não tratado (500) | `error` | [OBS ✔] `:67`; ocorrência [INF] |
| Sem `raw_signature` | `ok:false` | bloqueio | nada próprio | [OBS ✔] `:68-70` |
| Certificado da lista ilegível | `catch { continue }` | 422 se nenhum servir | nada | [OBS] `PscCredentialService.ts:330-333` |

## BRD-54 SEFAZ (SOAP) — ZP

- **Borda:** `S/features/accounting/dfe/sefaz/SefazSoapClient.ts` (transporte) e `SefazNfeEmissor.ts` (leitura do retorno).
- **Formato esperado e onde:** nenhum schema sobre o retorno. Extração do envelope por regex (`SefazSoapClient.ts:57`); XML lido
  com `fast-xml-parser`, e os nós por `no()` (`v && typeof v === 'object' ? v : {}`, `SefazNfeEmissor.ts:85`) e `str()` [OBS].
- **Validação:** a **entrada** do emissor é validada (`NfePayloadSchema.parse`, `:118`, `:178`). A **saída** da SEFAZ não: nó ausente
  vira `{}` e campo ausente vira `''` [OBS].
- **Timeout:** 10 s de conexão, 30 s de resposta. **Retry:** não [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| TLS, rede, timeout | `SefazTransporteError` (`sefaz_tls`/`sefaz_http`/`sefaz_timeout`) | documento fica `SENT` e entra em recuperação (comentário `dfeEnvio.ts:29`, não aberto) | `integration.failed` | [OBS] `SefazSoapClient.ts:93-115` |
| 5xx sem `nfeResultMsg` | `SefazTransporteError('sefaz_http')` | idem | `integration.call` `warn` | [OBS] `:104` |
| Envelope sem `nfeResultMsg` | `SefazTransporteError('sefaz_resposta_ilegivel')` | idem | idem | [OBS] `:58` |
| **Retorno sem `cStat`** | não lança: `emitir` devolve `REJECTED` com código `sefaz_sem_cstat`; `consultar` devolve `PROCESSING`; `cancelar` e `inutilizar` devolvem `REJECTED` | nota marcada como rejeitada | nada próprio | [OBS ✔] `SefazNfeEmissor.ts:146-149`; [OBS] `:192`, `:215`, `:281` |
| XML malformado no corpo | `parser.parse` sem `try` | erro propaga ao ciclo de vida | não conferido | [OBS] `SefazNfeEmissor.ts:146`, `:174` |
| `digVal` do protocolo ≠ nota montada | devolve `AUTHORIZED` sem anexar XML | nota autorizada sem XML | `logger.error` "ação humana" | [OBS ✔] `:360-365` |

## BRD-55 Webhook de alerta (sai)

- **Borda:** `S/lib/alertWebhook.ts`, `fetch` direto, timeout 3 s, sem retry, nunca propaga (`:30-88`) [OBS ✔ `:30-37`; OBS resto].
- Falha de envio: `warn` `alert.failed`. URL ausente: `return` sem linha de log (`:36-37`) [OBS ✔]. Ver F-03.3.

---

# Parte E: respostas de LLM e de embedding (entra)

## BRD-56 Cliente `OpenAIService` (chat, entrevista, sugestão fiscal)

- **Borda:** `S/lib/openai/OpenAIService.ts`, SDK da OpenAI, chave de `OPENAI_API_KEY`, timeout 60 s, `maxRetries: 2` do SDK
  (`:153-162`) [OBS].
- **Formato esperado e onde:** três métodos de texto livre devolvem `choices[0]?.message?.content` sem validação (`:200`, `:244`,
  `:282`); três métodos usam `response_format` `json_schema` estrito e parser próprio em `try` (`parseEnumChoice` `:88-96`,
  `parseEnumSetChoice` `:119-128`, `completeWithJsonSchema` `:330-341`) [OBS].
- **`finish_reason` não é lido em nenhum lugar de `S/`** (grep por `finish_reason|stop_reason|finishReason`: 0) [OBS ✔].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Chave ausente | o construtor lança `Error` genérico | 500 `INTERNAL_SERVER_ERROR` | `logger.error` + `api.error` | [OBS] `:153-156` |
| Timeout, 429, 5xx do provedor (depois das 2 tentativas do SDK) | `logger.error` e `throw new Error('Failed to get response from AI service.')` | 500 genérico | **duas** linhas `error` (aqui e em `handleApiError`) | [OBS] `:201-204`, `:245-248`, `:283-286` |
| Resposta vazia | `null` ao chamador | texto fixo de fallback | nada | [OBS] `ChatService.ts:269`, `:323` |
| Resposta cortada por limite de tokens | tratada como completa | texto cortado, ou JSON inválido (cai no ramo de parse) | nada | [OBS ✔] ausência de leitura de `finish_reason` |
| Valor fora do enum pedido | `null` ou item descartado | sem sugestão | nada | [OBS] `:88-96`, `:119-128` |

## BRD-57 Chat ERP: chamadas de ferramenta e argumentos

- **Borda:** `S/features/chat/services/ChatService.ts:206-270` (laço de até 5 rodadas) e
  `S/features/chat/services/LuminarisAgentService.ts:142-252` (execução da ferramenta).
- **Formato esperado e onde:** argumentos em JSON no texto de `toolCall.function.arguments`. Schema só para `search_documents`
  (`SearchDocumentsToolArgsSchema.safeParse`, `LuminarisAgentService.ts:238`) [OBS ✔]. As outras cinco ferramentas leem por cast:
  `args.tableId as string`, `args.filters as Record`, `args.data` (`:153`, `:166`, `:183`, `:187`, `:214`, `:220`) [OBS].
- **Validação entre a resposta e a escrita:** a proposta (`ActionProposal`, `data: ... as unknown as Prisma.JsonValue`) é gravada só
  com "dados não vazios", permissão e existência do registro (`:182-234`); a validação contra o schema da tabela acontece na
  confirmação do usuário, em `validateDataAgainstSchema` (`DynamicTableService.ts:599`, `:787`) [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Argumentos não são JSON | `continue`: pula a ferramenta **sem** empilhar a mensagem `role:'tool'`, com a mensagem do assistente (e seus `tool_calls`) já no histórico | a rodada seguinte manda ao provedor um histórico com chamada sem resposta; o provedor recusa [INF, do contrato da API de chat] → 500 | `warn` "Failed to parse tool args, skipping" | [OBS ✔] `ChatService.ts:219-234`, `:261-265` |
| Chamada de tipo não-função | idem (`continue` sem mensagem `tool`) | idem | `warn` | [OBS ✔] `ChatService.ts:224-227` |
| Filtro inválido em `query_table_data` | devolve `agentToolError('FILTRO_INVALIDO')` **ao modelo** | o modelo corrige ou explica | nada | [OBS] `LuminarisAgentService.ts:177` |
| Argumentos inválidos em `search_documents` | `throw new ValidationError`; sem `try` em volta de `handleToolCall` | **erro HTTP 4xx** no chat | `info` `api.error` | [OBS ✔] `LuminarisAgentService.ts:238-239`; `ChatService.ts:235-240` |
| Nome de ferramenta desconhecido | `throw new ValidationError('Unknown function')` | **erro HTTP 4xx** no chat | `info` | [OBS ✔] `LuminarisAgentService.ts:250-251` |
| `data` com campo que a tabela não aceita | proposta gravada; falha na confirmação | o usuário confirma e recebe o erro de validação | conforme BRD-01 | [OBS] `:182-234`; `DynamicTableService.ts:599` |
| Limite de 5 rodadas | texto fixo | "O limite de processamento do agente foi atingido." | nada | [OBS] `ChatService.ts:284` |

## BRD-58 Entrevista de onboarding e customização (JSON pedido em texto livre)

- **Borda:** `S/features/interview/**` e `S/features/sectorKits/services/ServiceFiscalSuggestionService.ts`.
- **Formato esperado e onde:**
  - Intenção do usuário: o prompt pede JSON; leitura por regex `\{[\s\S]*\}` + `JSON.parse`; **sem schema**; `return result` devolve
    o objeto cru com o tipo do retorno (`CustomizationService/AIInteractions.ts:82-91`) [OBS ✔].
  - Nova tabela: mesma leitura; só confere que `tableName` e `description` são verdadeiros, não o tipo
    (`CustomizationService/CustomizationService.ts:325-343`) [OBS].
  - Conclusão de estágio: texto livre comparado com `'true'` (`InterviewService/InterviewService.ts:176`); resumo por
    `includes('SUMMARY:')` (`:169`) [OBS].
  - Escolha de preset: texto livre, regex, e a chave tem de existir na base (`InterviewService/PresetMatcher.ts:43-60`) [OBS].
  - Módulos e sugestão fiscal: `json_schema` estrito + filtro pelo conjunto de opções (`ModuleSuggester.ts:72-73`;
    `ServiceFiscalSuggestionService.ts:87-89`) [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Provedor fora do ar | `catch` devolve `null` | mensagem "IA indisponível" do roteiro, HTTP 200 | `logger.error` | [OBS] `StageHandlers.ts:27-42`; `InterviewService.ts:159-164` |
| JSON de intenção ilegível | `{ action: 'unknown' }` | o fluxo segue como "não entendi" | `logger.error` | [OBS ✔] `AIInteractions.ts:92-96` |
| JSON legível fora do formato (ex.: `action` desconhecida, `tableName` não-string) | segue com o objeto como veio | depende do `switch` (`default` não lido) | nada | [OBS ✔] `AIInteractions.ts:89-91`; [OBS] `CustomizationService.ts:330-343` |
| Verificação de conclusão responde outra coisa que não `true` | estágio não conclui | a entrevista repete o estágio | nada | [OBS] `InterviewService.ts:176` |
| Erro inesperado no turno | `catch` devolve `turnError` e estágio `CANNOT_PROCEED` | HTTP 200 com mensagem de erro | `logger.error` | [OBS] `InterviewService.ts:209-217` |
| Sugestão fiscal: provedor fora ou valor fora do catálogo | `[]` | lista sem a sugestão da IA | `warn` | [OBS] `ServiceFiscalSuggestionService.ts:99-102` |

## BRD-59 Customização de campos (saída estruturada)

- **Borda:** `S/features/interview/FieldCustomizationService/index.ts:67-106`. **Segunda ficha de referência da forma-alvo.**
- **Formato esperado e onde:** `json_schema` estrito pedido ao modelo (`ModelOutput.ts:9-57`) e relido por Zod
  (`ModelOutputSchema.safeParse(JSON.parse(content))` em `try`, `ModelOutput.ts:85-93`); cada campo proposto passa por
  `AdvancedFieldSchema.safeParse`, com descarte por campo (`FieldProposal.ts:49`, não aberto) [OBS].
- A resposta vira proposta pendente na sessão; a aplicação exige decisão do usuário (`index.ts:96-124`) [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Provedor fora | registra o turno como falho | mensagem fixa, HTTP 200 | `logger.error` | [OBS] `index.ts:73-82` |
| Resposta fora do schema | idem | "não entendi", HTTP 200 | `logger.warn` | [OBS] `index.ts:84-87` |

## BRD-60 Teammates: adaptadores de provedor e execução do turno

- **Borda:** `S/lib/llm/{OpenAi,Anthropic,Gemini}LlmProvider.ts`, `S/features/teammates/services/TeammateLlmCaller.ts` e
  `TeammateRunner.ts`. Chave do usuário (BYOK), timeout 180 s (`LLM_CALL_TIMEOUT_MS`, valor malformado lança;
  `S/lib/llm/LlmProvider.ts:68-77`), um fallback de provedor, sem retry [OBS].
- **Formato esperado e onde:** erro com tipo próprio por categoria: `LlmProviderError` com `kind` (`RATE_LIMIT`, `SERVER`, `QUOTA`,
  `AUTH`, `BAD_REQUEST`, `TIMEOUT`; `LlmProvider.ts:37-65`) [OBS]. Argumento de proposta validado por
  `ProposalPayloadSchema.parse` (`TeammateRunner.ts:258`) [OBS].
- **Confiança indevida:** `args.data as Record<string, unknown> | undefined`, `String(args.tableId)` (`TeammateRunner.ts:243-253`)
  [OBS]. Instanciação em produção do runner e do `ITeammateToolHost` **não localizada** pela coleta.

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Argumentos de ferramenta não são JSON (OpenAI) | viram `{}` em silêncio | a ferramenta roda com `{}` ou devolve erro ao modelo | nada | [OBS ✔] `S/lib/llm/OpenAiLlmProvider.ts:93-100` |
| Ferramenta desconhecida ou proibida | mensagem `SEM_PERMISSAO` ao modelo; não executa | nada | nada | [OBS] `TeammateRunner.ts:146-163` |
| Erro do provedor, `ZodError` da proposta, qualquer exceção | `catch` grava o turno como `FAILED` com a mensagem | turno falho | **nenhum `logger`**; o prefixo de código lê `error.code`, e o erro do provedor tem `kind` | [OBS ✔] `TeammateRunner.ts:167-170`; [OBS] `LlmProvider.ts:38-47` |
| Sem credencial | `LlmSemCredencialError`, sem chamar o provedor | turno falho | idem | [OBS] `TeammateLlmCaller.ts:60-61` |

## BRD-61 Embeddings

- **Borda:** `S/lib/vector/embedding.ts`, `S/lib/embedding/*`. Timeout 30 s, `maxRetries: 2` do SDK [OBS].
- **Validação:** cada vetor é conferido (é array; dimensão esperada) antes de gravar (`embedding.ts:77-85`, `:130-137`;
  `OpenAIEmbeddingProvider.ts:20-24`) [OBS]. Cobre o que é usado.

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Provedor fora, formato ou dimensão inválidos | lança; o pipeline do documento marca os trechos como falhos e relança | documento com erro de processamento | `logger.error` (em dois níveis) | [OBS] `embedding.ts:94-98`; `DocumentProcessingPipeline.ts:122-129` |
| Chave ausente | `EmbeddingSemCredencialError` (tipo próprio) | idem | conforme BRD-01 | [OBS] `InstanceEmbeddingKeyResolver.ts:15-20` |

---

# Parte F: arquivos enviados ou baixados (entra)

## BRD-62 Infraestrutura de upload (`S/lib/uploadSecurity.ts`)

- **Borda:** 11 pontos de upload por `multer` em memória (10 pelo middleware comum; `documentsController` tem um multer próprio).
- **Formato esperado e onde:** allowlist de MIME **declarado** por chamador, limite de tamanho por chamador (10 MB importações,
  50 MB anexos, 25 MB anexo de CRM, 30 MB RTF, 64 KB certificado), e conferência de assinatura de bytes só para PDF/ZIP/PNG/JPEG;
  `text/*` e XML passam sem conferência (`uploadSecurity.ts:24-53`) [OBS, coleta]. Decisão registrada no código para XML
  (`nfeController.ts:40-44`, "O-3") [OBS].
- **Validação:** parcial por desenho: o tipo é o que o cliente declara; o conteúdo é conferido pelo parser de cada formato.

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Arquivo acima do limite | devolve | 413, formato 1 | nada | [OBS ✔] `uploadSecurity.ts:118-125` |
| Outro erro do multer | devolve | 400 `Upload error: <mensagem da biblioteca>` | nada | [OBS ✔] `:126` |
| Tipo fora da allowlist | devolve | 415 com **texto fixo** "Allowed: PDF, PNG, JPEG, DOCX, XLSX, CSV, TXT", igual em todo chamador (inclusive certificado PKCS#12 e XML) | nada | [OBS ✔] `:129-134` |
| Conteúdo não bate com o tipo declarado | devolve | 415 | nada | [OBS] `:100-106` |
| Outro erro | `next(err)` → handler global | conforme BRD-01 | conforme BRD-01 | [OBS ✔] `:136` |
| Sem arquivo | cada controller responde | 400, formato 1, texto por controller | nada | [OBS] ex.: `reconciliationController.ts:70-72` |

## BRD-63 XML de NF-e recebida

- **Borda:** `S/controllers/nfeController.ts` → `S/lib/nfe.ts`, `S/lib/nfeSignature.ts`.
- **Formato esperado e onde:** parser `fast-xml-parser` com tudo como string; estrutura conferida à mão campo a campo (`reqStr`,
  `moneyToCents`, `dateOnly`); **sem schema Zod** [OBS].
- **Validação:** `<!DOCTYPE` recusado, assinatura XMLDSig verificada antes do parse, `parser.parse` em `try`, modelo 55, protocolo
  obrigatório, homologação recusada (`nfe.ts:335-467`) [OBS]. Não localizados pela coleta: teto `MAX_CENTS` em `moneyToCents`
  (`:166-183`) e validação de calendário em `dateOnly` (`:193-196`) [OBS, "não localizado"; trecho lido termina em `:195`].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| XML malformado, campo ausente, valor com mais de 2 casas, item inválido | `ValidationError` (rejeita a nota inteira) | 400 formato 3 com a mensagem do parser | `info` | [OBS] `nfe.ts:155-159`, `:172-177`, `:342-346` |
| Assinatura inválida, certificado ilegível | `fail` com motivo | 400 | `info` | [OBS] `nfeSignature.ts:171`, `:235`, `:245` (script) |

## BRD-64 Retorno e evento de NFS-e (envio manual) — ZP

- **Borda:** `fiscalDocumentController.ts:212-228`, `:247+` → `S/lib/nfse.ts`, `nfseEvento.ts`, `nfseSignature.ts`.
- **Validação:** como BRD-63, com formato por campo (chave de 50 dígitos, `cStat` em lista, `dhProc` com fuso e data real no retorno;
  `nfse.ts:105-152`) [OBS]. No **evento**, `dhProc` é conferido só quanto à presença (`nfseEvento.ts:69-70`, `:115-116`) [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| XML inválido | `ValidationError` → `AppError` 422 `NFSE_INVALIDA` / `NFSE_EVENTO_INVALIDO` | 422 formato 3 | `info` | [OBS] `FiscalDocumentLifecycleService.ts:1044-1049`, `:1168-1170` |
| Chave do evento ≠ documento | 422 `DFE_EVENTO_DIVERGENTE` | 422 | `info` | [OBS] `:1172-1174` |

## BRD-65 Extrato bancário e relatório de liberações (OFX, CNAB 240, CSV, XLSX)

- **Borda:** `S/controllers/reconciliationController.ts:64-93` → `S/lib/ofx.ts`, `S/lib/cnab.ts`, `S/lib/spreadsheet.ts`,
  `S/lib/mpReleaseReport.ts` → `ReconciliationService.parseLines`.
- **Formato esperado e onde:** o formato é adivinhado pelos bytes e pelo nome (`reconciliationController.ts:47-61`); parsers feitos à
  mão (regex e posições fixas); **um portão único** depois deles: `parseLines` valida data (`isValidDateOnly`), valor inteiro em
  centavos e teto `MAX_CENTS` (`ReconciliationService.ts:216-259`) [OBS].
- **Validação:** cobre data e valor. Tudo ou nada: com qualquer linha inválida, nada é gravado e voltam até 20 erros (`:261-266`)
  [OBS]. Codificação: UTF-8 fixo, sem detecção (`ofx.ts:107`, `cnab.ts:101`, `spreadsheet.ts:97`) [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Linha com data ou valor inválido | acumula e recusa o arquivo | 400 formato 3 com `details.errors` (até 20) | `info` | [OBS] `ReconciliationService.ts:261-266` |
| **XLSX corrompido** | `wb.xlsx.load` sem `try`; o erro da biblioteca sobe | **500** genérico | `error` | [OBS ✔] `spreadsheet.ts:103`; `ReconciliationService.ts:130-136` |
| CNAB: registro que não é segmento E com natureza C/D | pulado, sem contagem | nada | nada | [OBS] `cnab.ts:113-116` |
| CNAB 400 ou mais de uma conta | `ValidationError` | 400 | `info` | [OBS] `cnab.ts:105-107`, `:129-134` |
| Relatório do provedor: coluna ausente, tipo de registro desconhecido, valor fora do formato | `ValidationError` na primeira ocorrência | 400 com `missingColumns` | `info` | [OBS] `mpReleaseReport.ts:142-182` |
| Relatório: data impossível com fuso (ex.: 30/02) | `new Date` aceita e rola o dia; só regex e `NaN` são conferidos | linha gravada em outro dia | nada | [OBS] `mpReleaseReport.ts:127-136`; "round-trip não localizado" pela coleta |
| Arquivo repetido (mesmo sha256) | devolve o existente | 200 `created:false` | nada | [OBS] `ReconciliationService.ts:123-125` |

## BRD-66 Anexos e documentos (CRM, evidência contábil, documento de origem, RAG, custo de tokens)

- **Borda:** `attachmentsController`, `documentAttachmentController`, `sourceDocumentController`, `documentsController` →
  `S/lib/attachmentStorage.ts` e `S/features/documents/services/DocumentProcessingService.ts`.
- **Validação:** assinatura de bytes conferida no handler em 4 dos 5 pontos; nome gravado passa por `sanitizeName` e o caminho por
  `assertInsideBase` (`attachmentStorage.ts:37-65`) [OBS]. `documentsController` duplica o multer e a função de assinatura com regra
  diferente para `application/octet-stream` (só ZIP; o comum aceita ZIP ou PDF) (`documentsController.ts:31-100`) [OBS].
- **Extração de texto:** `pdf-parse`, `mammoth`, `ExcelJS` sem limite de páginas ou de células; o limite de células existe em
  `spreadsheet.ts:34`, `:113` e não em `S/lib/vector/extractors/ExcelExtractor.ts:18-20` [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Conteúdo não bate com o tipo | devolve | 415, formato 1 | nada | [OBS] `attachmentsController.ts:33-39`; `sourceDocumentController.ts:170-171` |
| Falha ao gravar metadado | remove o arquivo e relança | conforme BRD-01 | conforme BRD-01 | [OBS] `DocumentAttachmentService.ts:176-179`; `SourceDocumentUploadService.ts:108-110` |
| Extração falha no documento RAG | documento fica `FAILED` com mensagem | status de falha | `logger.error` | [OBS] `DocumentProcessingService.ts:53-61`; `DocumentService.ts:166-178` |
| Custo de tokens: arquivo que não é o que declara | **sem** conferência de assinatura; o erro do extrator não é `AppError` | **500** genérico | `error` (duas linhas) | [OBS ✔] `documentsController.ts:263-287` |
| Custo de tokens: `data.buffer.slice(0, data.byteLength)` | lê o `ArrayBuffer` de base a partir do zero, sem `byteOffset` | bytes de outro trecho do pool quando o `Buffer` não começa no zero [INF, do contrato de `Buffer`] → extração falha ou conta errado | idem | [OBS ✔] `documentsController.ts:274`; o upload normal copia certo (`:220-222`) [OBS] |

## BRD-67 Importação contábil e catálogo referencial (CSV, XLSX)

- **Borda:** `dataExchangeController.ts:122-150` → `DataExchangeImportService`, `dataExchangeValidators.ts`;
  `referentialCatalogController` → `ReferentialCatalogService` (lido só em trechos).
- **Validação:** por linha, com código de erro (`BAD_DATE`, `BAD_DEBIT`, `NOT_SINGLE_SIDED`...), valor só como inteiro em centavos
  (`parseCents`, `dataExchangeValidators.ts:58-62`), data por `isValidDateOnly` [OBS]. **Aceita parcial**: linhas inválidas ficam
  gravadas e contadas; a confirmação grava só as válidas (`DataExchangeImportService.ts:159-177`, `:220`) [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Cabeçalho sem coluna obrigatória | `ImportHeaderError` → `ValidationError` | 400 | `info` | [OBS] `DataExchangeImportService.ts:148-154` |
| Linha inválida | grava como `INVALID` com código | 201 com `validRows`/`invalidRows` | nada | [OBS] `:159-177` |
| XLSX corrompido | sem `try` em volta de `parseTable` | 500 genérico | `error` | [OBS] `:142` |
| Falha na transação das linhas | remove o arquivo e relança; o registro do job não é removido (coleta: "não localizado") | conforme BRD-01 | conforme BRD-01 | [OBS] `:184-205` |

## BRD-68 Certificado digital PFX — ZP

- **Borda:** `fiscalCertificateController` → `FiscalCertificateService.openPfx` (`:181-240`), `node-forge`.
- **Validação:** completa para o uso: chave e certificado presentes, chave corresponde, CNPJ do certificado igual ao da unidade,
  validade (`:74-97`, `:199-231`) [OBS]. O erro de senha é reconhecido por regex na **mensagem** da biblioteca (`/password|MAC/i`,
  `:188`) [OBS]. Arquivo e senha não vão ao log (comentário `:46`) [OBS].
- Falhas: sempre 422 formato 3 com código por motivo [OBS].

---

# Parte G: dado que volta do banco em formato livre, e configuração lida na chamada

## BRD-69 Colunas de texto ou `Json` com estrutura (módulos contábil, fiscal, pagamento, parâmetros legais)

- **Borda:** 70 colunas listadas pelo leitor em `schema.prisma` (tipo `Json`, ou `String` que guarda JSON). 92 `JSON.parse` em 56
  arquivos de `S/`; 25 dentro de `try`; 17 seguidos de schema Zod (heurística do leitor) [OBS].
- **Formato esperado e onde, por família:**

| Coluna | Escrita | Leitura | Evidência |
|---|---|---|---|
| `PaymentAccount.configJson` | `JSON.stringify(dto.config)` | **Zod, mesmo schema da escrita** (`PaymentAccountConfigSchema.parse`), sem `try` | [OBS ✔] `PaymentAccountService.ts:252` |
| `AccountingBinding.payload` | `JSON.stringify(candidate)` | Zod (`AccountingBindingV1Schema.parse`), sem `try` | [OBS] `AccountingBindingFeederService.ts:83` |
| `TaxAssessment.memoria` e afins | `MemoriaCalculoSchema.parse` | Zod na leitura (4 pontos) | [OBS] `TaxAssessmentService.ts:147`, `:525-531`, `:846` |
| `FiscalDocumentPendingAttachment.resultJson` | — | Zod, sem `try` | [OBS] `FiscalDocumentLifecycleService.ts:1631` |
| `LegalParameter.valorJson` | validada por `exigirFormato` (schemas por tabela em `formatoLinha.ts`) | leitura central `JSON.parse(...) as unknown` **sem `try`**; depois, por leitor: Zod que lança (4), `safeParse` com erro próprio (1), **cast sem checagem (7 arquivos)** | [OBS ✔] `LegalParameterService.ts:75`; [OBS] `lc116ListaNacional.ts:35`, `obrigacoesPorRegime.ts:66`, `retencaoParams.ts:76`, `segregacaoNcm.ts:37`, `pisCofinsMonofasicoNcm.ts:58`, `DpVinculoService.ts:286`, `DpAfastamentoFeriasService.ts:202` |
| `FiscalDocumentAttempt.payloadJson`, `resultJson`; `FiscalDocument.errorsJson`, `contingenciaSuplJson` (ZP) | `JSON.stringify` de objeto montado no ponto | 8 leituras por cast **sem `try`**; 6 com `try` cujo `catch` devolve `null`/`{}`/`undefined` sem log ("a view não quebra"); 1 com Zod | [OBS ✔] `FiscalDocumentEmissionService.ts:131-140`, `:1530`, `:1553-1577`; `FiscalDocumentLifecycleService.ts:107-112`, `:134-139`; `NfceContingenciaService.ts:298-303`. [OBS] demais |
| `CollectionCharge.payerSnapshotJson` (dado pessoal), `instrumentJson` (ZP) | `JSON.stringify(dto.payer)` | `as PayerInput` sem `try` nem schema, inclusive no reenvio ao provedor | [OBS] `CollectionChargeService.ts:374`, `:405-408`, `:653-656` |
| `AccountingDataExchangeRow.normalizedJson` | `JSON.stringify({...})` solto | `as NormalizedLine`/`NormalizedChart` em 6 pontos, sem `try` | [OBS] `DataExchangeImportService.ts:229`, `:298-301`, `:345`, `:397-404` |
| `BankStatementLine.rawJson` | **ora JSON, ora a célula crua**: `cRaw === -1 ? JSON.stringify(row) : row[cRaw] ?? '{}'` | `JSON.parse` em `try`; ilegível → "sem candidato", sem log | [OBS ✔] `ReconciliationService.ts:257`; `BankSettlementService.ts:280-286` |
| `CompanyFiscalProfile.declarante`, `meiOcupacoes`, `jcpBaseContas`; `Partner.outrasParticipacoes`; `SalaoParceriaContrato.checklistDeclarado`; `SimplesSegregacaoManual.parcelas`; `ProfitDistribution.memoria` | cast para `InputJsonValue` | cast para o tipo, sem schema (ex.: `declarante as { cnpj: string }`) | [OBS] `ReinfService.ts:147`; `ProfitDistributionService.ts:530`; `SimplesEntradasService.ts:94`, `:195` |

- **Sem leitura fina** (só listadas): `ActionProposal.data`, `KnowledgeGraph`, `CrmReportDefinition.spec`, `SavedTableView.config`,
  `TeammateRoutine.schedule`, `ReinfBatch.eventos`, `AccountingPolicyVersion.payload`, `TaxOptimizationSuggestion.*`,
  `SimplesDeclaracaoAnual.dados`, `DashboardLayout`, sessão de entrevista.

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| JSON ilegível em coluna lida sem `try` | `SyntaxError` sobe | 500 genérico | `error` | linhas "sem `try`" acima |
| JSON ilegível em coluna lida com `try` | default (`null`, `{}`, "sem candidato") | tela sem o dado, sem aviso | nada | linhas "com `try`" acima |
| JSON legível fora do formato, lido por cast | segue com o objeto | depende do uso | nada | linhas "cast" acima |
| JSON fora do schema, lido com Zod | `ZodError` | **400** `VALIDATION_ERROR` (o `handleApiError` trata todo `ZodError` como erro de entrada do usuário) | `info` | [OBS ✔] `apiUtils.ts:26-32`; leitores com `.parse` acima |

## BRD-70 Motor DynamicTable: linhas e definição de tabela — ZP

- **Borda:** `DynamicTableData.data` e `DynamicTable.schema` (colunas `Json`).
- **Formato esperado e onde:** o schema Zod é **construído em tempo de execução** a partir da definição da tabela
  (`S/features/dynamicTables/validation/SchemaValidator.ts:47-171`): texto com formatos (e-mail, URL, CPF, CNPJ, regex), número e data
  por coerção, relação como `cuid`, seleção como enum; campo `json` é `z.any()` (`:148-152`) [OBS].
- **Validação:** na gravação (`DynamicTableService.ts:599`, `:787`) e na troca de definição, que revalida todas as linhas, salvo no
  modo `none` usado pela sincronização de preset (`:262-299`) [OBS]. **Na leitura não há validação**: as linhas voltam como estão,
  e a definição é lida por `table.schema as unknown as ITableSchema` em 11 pontos [OBS].
- **Confiança indevida:** `row.data as Record<string, unknown>` nos plugins e na agregação; `Number(row.data[campo]) || 0`
  (`DynamicTableService.ts:891`) [OBS ✔].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Dado fora da definição na gravação | `ValidationError('Invalid data provided.', fieldErrors)` | 400 formato 3 com `details` por campo | `debug` só com nomes de campo | [OBS] `SchemaValidator.ts:24-41` |
| Campo removido da definição | a chave antiga fica na linha (`{...currentData, ...validatedData}`) | nada | nada | [OBS] `DynamicTableService.ts:792` |
| Valor não numérico em campo agregado | conta como `0` | total menor, sem aviso | nada | [OBS ✔] `DynamicTableService.ts:891` |
| `supports()` de plugin lança | `catch { return false }`: o plugin não se aplica | a regra deixa de rodar, sem aviso | **nada** | [OBS] `S/features/dynamicTables/rules/RuleRegistry.ts:26-33` (script: `:32`) |
| Relação para tabela apagada | marca `relation.broken` | coluna marcada | `logger.error` se não persistir | [OBS] `DynamicTableService.ts:196-218` |

## BRD-71 Configuração de integração e de job lida na chamada

- **Borda:** variáveis lidas por parâmetro (`env`, `process.env[name]`) fora de `config/env.ts`; complementa BRD-03.
- **Comportamento por grupo** [OBS, coleta E; não reaberto]:

| Grupo | Onde | Valor inválido ou ausente |
|---|---|---|
| Intervalos de 5 schedulers (`*_INTERVAL_MS`, `*_INITIAL_DELAY_MS`) | `readMsEnv` local, **copiado em 5 arquivos** de `S/jobs/` | lança no `start()` |
| `DFE_POLL_AFTER_MS` | `S/jobs/dfePollPending.job.ts:13-21` (sexta cópia) | **default em silêncio** |
| `DFE_PARTNER*`, `DFE_PARTNER_ENV*`, `DFE_ASSINADOR*` | `selectDfeEmissor.ts:44-59`, `selectDfeAssinador.ts:25-29` | não lança: emissão desabilitada com motivo |
| Chaveiros (`DFE_CERT_*`, `DFE_PSC_*`, `LLM_CREDENTIAL_*`, `DP_AUDIT_*`, `PAYMENT_CREDENTIAL_*`) | `S/lib/secretBox.ts:52-76` | ausente: `AppError` 503 na operação; malformado: `Error` simples (500) |
| `REINF_TP_AMB`, `LLM_CALL_TIMEOUT_MS`, `DFE_PSC_REDIRECT_URI` | `S/lib/reinf.ts:150-155`; `S/lib/llm/LlmProvider.ts:69-76`; `PscCredentialService.ts:268-269` | lança na primeira chamada |

---

# Parte H: front (`my-app/`)

## BRD-72 Cliente de API e chamadas `fetch` diretas (sai a chamada, entra a resposta)

- **Borda:** `M/lib/api/api-client.ts` (289 chamadas em 70 arquivos) e 14 `fetch` diretos em 9 arquivos de `M/lib/` (uploads,
  downloads, `/auth/me`, ViaCEP) [OBS, coleta F].
- **Formato esperado e onde:** tipos gerados do snapshot de DTO, aplicados por `return result as T` (`api-client.ts:106`) [OBS ✔].
  **Não há validação em tempo de execução do corpo de sucesso** [OBS]. É o desenho declarado no contexto (front sem Zod).
- **Decisão de erro:** só `!response.ok`; `success === false` em resposta 2xx não é conferido (`:93`) [OBS ✔].
- **Timeout e retry:** nenhum no cliente central nem no ViaCEP; `AuthContext` tem `AbortController` próprio [OBS].
- **Confiança indevida:** `(await response.json()) as Envelope<T>` nos uploads (`multipart.ts:59`, `dataExchange.service.ts:143`);
  `body.data as unknown as IDynamicTable[]` (`M/pages/dashboard/index.tsx:119`) [OBS]. `document.service.ts` monta a URL com
  `process.env.NEXT_PUBLIC_API_BASE_URL` **sem default** (os outros 5 pontos têm) e lê o token com
  `document.cookie.split('auth_token=')[1]` (`:40-41`) [OBS ✔].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Resposta não-2xx, qualquer dos 4 formatos de BRD-01 | extrai a mensagem, mostra toast (salvo `silent`), lança `Error` com os campos do corpo e `status` | toast com a mensagem certa nos formatos 1, 2, 3 e 4 | nada | [OBS ✔] `api-client.ts:93-103`; [OBS] `:11-14`, `M/lib/api/zodFlatten.ts:14-27` |
| Não-2xx com corpo não-JSON (página de proxy) | `result = {}` | toast "Erro 502: <texto do status>" | nada | [OBS ✔] `:86-96` |
| **Erro de rede** (`fetch` rejeita) | relança o `TypeError` como veio, **sem toast** | o que cada tela fizer com `error.message` ("Failed to fetch", em inglês) | nada | [OBS ✔] `:107-112` |
| **2xx com corpo não-JSON** | devolve `{ error: 'Failed to parse server response' }` **como dado de sucesso** | a tela recebe um objeto sem os campos esperados | nada | [OBS ✔] `:105-106` |
| 401 com token enviado | evento de sessão expirada; o contexto apaga o cookie | redireciona pelo `withAuth` | nada | [OBS ✔] `:80`; [OBS] `AuthContext.tsx:117-124` |
| Servidor não responde | espera sem limite | carregando sem fim | nada | [OBS] ausência de `AbortController` no cliente |

## BRD-73 Mensagem de erro e `catch` na tela

- **Extração de mensagem:** ao menos **12 funções** diferentes [OBS, coleta F]. As duas principais têm ordem inversa:
  `resolveError` (`M/features/accounting/lib/resolveError.ts:26`, ~69 arquivos) usa `message` → `error` → Zod;
  `resolveErrorMessage` (`M/lib/utils/error-handler.ts:7`, 17 arquivos) usa `error` → `message` → `details`, não trata o formato 2 e
  cai em "Unexpected error." Três cópias do mesmo parse de erro de upload (`multipart.ts:28`, `dataExchange.service.ts:94`,
  `crm.service.ts:~75`). Ramos por `code` escritos à mão em 3 componentes.
- **Blocos `catch`** (script do leitor, 359 com corpo): 223 mostram erro, 45 só alteram estado, 20 relançam, **19 só `console`**,
  **16 vazios ou só comentário**, 36 devolvem default. Mais 9 `.catch(() => null)` [OBS; não reabertos].
- **Erro de renderização:** `ErrorBoundary` em volta da aplicação mostra `error.toString()` e a pilha de componentes ao usuário
  (`M/components/error-boundaries/ErrorBoundary.tsx:56-69`); não há `pages/_error`, `404` nem `500` [OBS].

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Falha ao carregar dados em painel (Kanban, pessoas, vendas, relatório de CRM, parcerias do Simples) | `.catch(() => null)` ou `catch` vazio | painel vazio, como se não houvesse dado | nada | [OBS] `useKanbanData.tsx:44-45`; `usePeopleData.tsx:133`, `:185`; `M/lib/dynamicTableFetch.ts:19-24`; `CrmReportBuilder.tsx:58`; `SimplesParceriasPanel.tsx:58` |
| Falha ao salvar tarefa do Kanban, carregar usuário para edição, carregar tabelas do widget | só `console.error` | nada | console do navegador | [OBS] `KanbanCardDetailModal.tsx:88`; `M/pages/users/edit/[id].tsx:137`; `ErpViewWidget.tsx:70` |
| Erro de upload no formato 2 lido por `resolveErrorMessage` | cai no default | "Unexpected error." | `console.warn` | [OBS] `error-handler.ts:7-25`; derivado do código pelo leitor, não executado |

## BRD-74 Formulários (entra)

- **Formato esperado e onde:** nenhum schema; validação à mão e atributos HTML (`required`, `type`, `accept`). Sem biblioteca de
  formulário [OBS]. O servidor revalida tudo (Parte B).
- **Dinheiro:** `parseBrl` (centavos, vírgula e ponto) no módulo contábil (`M/features/accounting/lib/parseBrl.ts:18-40`); há um
  segundo `parseBRL` em `finance/utils` (não aberto); no CRM, `Number(amount)` (`OpportunityCreateModal.tsx:100`) [OBS / OBS ✔].
- 8 formulários vistos pelo leitor (ativo fixo, conta a pagar, lançamento, oportunidade, formulário dinâmico, login, upload de
  documento, importação); o total de formulários do front não foi contado.

| Falha | O que o código faz | O que o usuário vê | O que fica em log | Evidência |
|---|---|---|---|---|
| Valor "1.234,56" na conversão de lead | `Number()` dá `NaN`; `hasAmount` falso; envia `amount: undefined` | oportunidade criada **sem valor**, sem aviso | nada | [OBS ✔] `OpportunityCreateModal.tsx:100-114` |
| Campo obrigatório vazio | botão desabilitado ou chave i18n de erro | mensagem no formulário | nada | [OBS] `FixedAssetFormModal.tsx:79-96`; `CreatePayableModal.tsx:105-114` |
| Erro por campo vindo do servidor (formato 2) | vira uma frase única (`campo: msg; ...`) | um texto só, não marcado no campo; `EditRecordButton` e `FloatingActionButton` mapeiam por campo | nada | [OBS] `zodFlatten.ts:14-27`; `EditRecordButton.tsx:65-85` |
| Arquivo grande ou de tipo errado | só `accept`; sem conferência no cliente | o erro vem do servidor depois do envio | nada | [OBS] `M/pages/documents/create.tsx:136-137` |

## BRD-75 Armazenamento local, parâmetros de URL e ambiente do front (entra)

- `localStorage`/`sessionStorage`: 11 leituras; as 3 que fazem `JSON.parse` estão em `try`; `localStorage.getItem('theme') as Theme |
  null` sem checagem (`M/lib/hooks/useTheme.ts:10`) [OBS].
- `router.query`: 8 usos, por `String(...)` ou `as string`, sem formato (`M/pages/crm/leads/[id].tsx:34`;
  `M/pages/dashboard/index.tsx:66`) [OBS].
- `NEXT_PUBLIC_API_BASE_URL`: default `http://localhost:3001/api` repetido em 5 arquivos e ausente em `document.service.ts` [OBS].
- `JSON.parse`: 10 no front, 9 em `try` [OBS].

---

# Achados

Score = Impacto × Risco ÷ Esforço (1 a 3 cada). **ZP** = cai em zona proibida do contexto. Evidência: a da ficha citada.
"nr" = linha que sustenta o achado **não reaberta** pela sessão principal.

| ID | Tipo | Descrição | Evidência | Dimensão | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-01.1 | mesma falha tratada de formas diferentes | Quatro formatos de corpo de erro; a mesma falha de validação sai em dois (`flatten` nos 485 `safeParse`; `issues` quando o schema lança) | BRD-01 | DX: o front mantém 12 extratores (BRD-73). AX: um agente não descobre o formato pela rota | Correção | D4 (contrato de API, ZP) | 3 | 2 | 3 | 2,0 | Decisão do dono sobre um envelope só (questão 1). Sem decisão: nenhuma | aberto |
| F-01.2 | falha sem retorno ao usuário | O handler global de erro não confere `res.headersSent` | BRD-01 | DX: erro depois de resposta parcial vira segundo erro | Representação | D2 | 1 | 1 | 1 | 1,0 | Conferir `headersSent` e delegar ao Express | aberto |
| F-02.1 | mesma falha tratada de formas diferentes | JSON malformado ou corpo acima do limite respondem 500 e entram no log como defeito | BRD-02 | UX: "erro interno" para erro do cliente. DX: ruído de 5xx | Correção | D3 (status visível) | 2 | 2 | 1 | 4,0 | Reconhecer o erro do body-parser em `handleApiError` (400/413) | aberto |
| F-02.2 | borda sem validação | O limite de corpo é o padrão implícito da biblioteca; os bytes crus são guardados para toda rota e lidos por uma | BRD-02 | DX: limite não declarado | Representação | D2 | 1 | 1 | 1 | 1,0 | Declarar o limite atual de forma explícita | aberto |
| F-03.1 | tipo que afirma mais do que o código garante | O schema de ambiente cobre 8 variáveis; cerca de 40 são lidas fora dele; o módulo tipado tem 1 importador por nome | BRD-03, BRD-71 | AX/DX: não há lugar único para saber o que o server lê | Representação | D2 | 2 | 2 | 2 | 2,0 | Declarar as variáveis no schema com os mesmos defaults e conversões de hoje | aberto |
| F-03.2 | fallback silencioso | `Number(process.env.MAX_*_SIZE_BYTES) \|\| default` copiado em 7 controllers | BRD-03 | DX: valor inválido não aparece | Representação | D2 | 1 | 2 | 1 | 2,0 | Um leitor só, com o mesmo default | aberto |
| F-03.3 | fallback silencioso | `ALLOWED_ORIGIN` e `ALERT_WEBHOOK_URL` ausentes em produção não geram aviso: CORS fica em `localhost` e os alertas de job não saem | BRD-03, BRD-55 | DX: a falha de alerta (OBS-R11) fica muda | Representação | D2 (só log de boot) | 2 | 2 | 1 | 4,0 | Aviso de boot em produção, como o de `OPENAI_API_KEY` (`env.ts:142-146`) | aberto |
| F-03.4 | fallback silencioso | `NODE_ENV` ausente vale `development`: o 500 leva `stack` ao cliente e as guardas "recusa produção" dos adaptadores falsos não disparam | BRD-03 | UX: vazamento de pilha; AX | Correção | D3 | 3 | 1 | 1 | 3,0 | Questão 6 (exigir `NODE_ENV` no deploy ou avisar) | aberto |
| F-04.1 | borda sem validação | 20 handlers leem parâmetro de rota ou query sem schema (lista em BRD-04) | BRD-04 | DX | Representação | D2 | 1 | 1 | 2 | 0,5 | Schema de parâmetro com o mesmo aceite; ou nenhuma | aberto |
| F-04.2 | fallback silencioso | Paginação por `Number()`: `listDocuments` deixa `NaN` seguir; `getTableData` troca valor inválido por 1 e 50 | BRD-04 | UX: página errada sem aviso | Correção | D3 | 1 | 2 | 1 | 2,0 | Schema de paginação (400 em valor inválido) | aberto |
| F-04.3 | mesma falha tratada de formas diferentes | Handler com validação à mão (`throw ValidationError`) e `safeParse` responde a mesma falha em dois formatos | BRD-01, BRD-04 | DX | Correção | D3 | 1 | 1 | 1 | 1,0 | Depende de F-01.1 | aberto |
| F-08.1 | validação parcial | `getAnalyticsData` valida só `key` e repassa `{ ...req.query }` inteiro | BRD-08 | DX; destino não aberto | Correção | D3 | 2 | 1 | 2 | 1,0 | Conferir o uso em `resolveChartData` antes de decidir | aberto |
| F-45.1 | falha sem registro | `/health` marca o banco como `error` sem registrar a causa | BRD-45 | DX: 503 sem linha de log | Representação | D2 | 1 | 1 | 1 | 1,0 | `logger.warn` com `{ error }` (OBS-R8) | aberto |
| F-46.1 | falha sem registro | Webhook de pagamento: toda recusa 401 (conta, credencial ilegível, assinatura, janela) sai sem log e o motivo é descartado | BRD-46 | DX: chaveiro ausente em produção parece "provedor não avisa" | Representação | D2, ZP | 2 | 2 | 1 | 4,0 | `warn` `auth.denied` com o motivo, como o assinador já faz (OBS-R4) | aberto |
| F-46.2 | borda sem validação | `webhookSecret` ausente na credencial faria `createHmac` lançar fora de `try` (500) [INF] | BRD-46 (nr) | DX | Correção | D3, ZP | 1 | 1 | 1 | 1,0 | Conferir se o schema da credencial exige o campo | aberto |
| F-47.1 | mesma falha tratada de formas diferentes | Parâmetro de rota inválido: 400 no webhook de DF-e, 401 no de pagamento. A rota de DF-e não tem adaptador com webhook | BRD-46, BRD-47 (nr) | AX | Produto | D3, ZP | 1 | 1 | 1 | 1,0 | Questão 8 | aberto |
| F-49.1 | mesma falha tratada de formas diferentes | Chaveiro ausente é 503 com tipo; chaveiro malformado é `Error` simples (500) | BRD-49, BRD-71 (nr) | DX | Correção | D3 | 1 | 1 | 1 | 1,0 | Mesmo tipo de erro para os dois | aberto |
| F-51.1 | tipo que afirma mais do que o código garante | Resposta do Mercado Pago lida por `as unknown as MpOrder` depois de conferir só `id` | BRD-51 | DX | Representação | D2, ZP | 2 | 1 | 2 | 1,0 | Schema Zod da resposta com os mesmos opcionais (forma de BRD-52) | aberto |
| F-51.2 | fallback silencioso | Itens fora do formato na lista de relatórios são descartados sem contagem nem log | BRD-51 | DX: relatório que some | Representação | D2, ZP | 1 | 2 | 1 | 2,0 | `warn` com a contagem descartada | aberto |
| F-53.1 | erro engolido | `assinarHash` promete `ok:false`, mas corpo JSON `null` lança `TypeError` fora do `try` | BRD-53 | DX | Correção | D3, ZP | 1 | 1 | 1 | 1,0 | Tratar corpo não-objeto como "ilegível" | aberto |
| F-54.1 | fallback silencioso | Retorno da SEFAZ sem `cStat` vira `REJECTED` (`sefaz_sem_cstat`) em emitir, cancelar e inutilizar | BRD-54 | UX: nota dada como rejeitada sem a SEFAZ ter dito | Correção | D4, ZP | 3 | 1 | 2 | 1,5 | Questão 2 | aberto |
| F-54.2 | mesma falha tratada de formas diferentes | `parser.parse` do retorno sem `try`: XML ilegível sobe sem o tipo `SefazTransporteError` | BRD-54 (nr) | DX | Correção | D3, ZP | 1 | 1 | 1 | 1,0 | Converter no mesmo tipo de transporte | aberto |
| F-56.1 | mesma falha tratada de formas diferentes | Falha do provedor de LLM no chat e na entrevista vira `Error` genérico (500), com duas linhas de log; os teammates têm tipo por categoria | BRD-56, BRD-60 | UX: "erro interno" para limite de taxa. O log duplo é legado aceito (ADR §8, OBS-R5) | Correção | D3 | 2 | 2 | 2 | 2,0 | Usar o tipo de erro por categoria que já existe em `LlmProvider.ts` | aberto |
| F-56.2 | borda sem validação | `finish_reason` não é lido em nenhum cliente: resposta cortada por limite de tokens passa por completa | BRD-56 | UX: texto cortado sem aviso | Correção | D3 | 2 | 2 | 2 | 2,0 | Questão 7 | aberto |
| F-57.1 | erro engolido | Chamada de ferramenta com argumentos ilegíveis é pulada sem mensagem `tool`, com o histórico já contendo a chamada | BRD-57 | UX: 500 no chat na rodada seguinte [INF] | Correção | D3 | 2 | 2 | 1 | 4,0 | Devolver ao modelo um erro de ferramenta para aquele `tool_call_id` | aberto |
| F-57.2 | mesma falha tratada de formas diferentes | Erro de argumento do modelo: `query_table_data` devolve erro ao modelo; `search_documents` e nome desconhecido lançam e viram HTTP 4xx para o usuário | BRD-57 | UX: o usuário recebe erro por algo que não fez | Correção | D3 | 2 | 2 | 1 | 4,0 | Mesmo caminho (`agentToolError`) para os três | aberto |
| F-57.3 | validação parcial | Argumentos de ferramenta lidos por cast; a proposta é gravada sem validar contra a tabela, e a falha só aparece na confirmação | BRD-57 (nr) | UX: confirma e recebe erro | Correção | D3 | 2 | 2 | 2 | 2,0 | Validar a proposta contra o schema da tabela ao criá-la | aberto |
| F-58.1 | tipo que afirma mais do que o código garante | Intenção e nova tabela da entrevista: `JSON.parse` devolvido cru com o tipo declarado; `tableName` e `description` só conferidos como verdadeiros | BRD-58 | DX; estado de sessão com valor de tipo errado | Correção | D2 | 2 | 2 | 1 | 4,0 | Schema Zod com o mesmo fallback (`unknown`), na forma de BRD-59 | aberto |
| F-58.2 | fallback silencioso | Conclusão de estágio decidida por texto livre igual a `true` | BRD-58 (nr) | UX: estágio repete | Produto | D3 | 1 | 1 | 2 | 0,5 | Nenhuma, ou saída estruturada como nos módulos | aberto |
| F-60.1 | falha sem registro | Turno de teammate que falha não gera linha de log (só o registro do turno) | BRD-60 | DX | Representação | D2 | 1 | 2 | 1 | 2,0 | `logger.warn` com `{ error }` no `catch` (OBS-R8) | aberto |
| F-60.2 | tipo que afirma mais do que o código garante | O prefixo de código do erro lê `error.code`; o erro do provedor tem `kind` | BRD-60 | DX: categoria não aparece | Correção | D3 (texto gravado) | 1 | 1 | 1 | 1,0 | Ler o campo que o tipo define | aberto |
| F-60.3 | fallback silencioso | Argumentos de ferramenta ilegíveis viram `{}` sem registro | BRD-60 | DX | Representação | D2 | 1 | 1 | 1 | 1,0 | `warn` no ponto, como o `ChatService` faz | aberto |
| F-62.1 | falha sem retorno ao usuário | O 415 de upload tem texto fixo de tipos aceitos, errado para certificado e XML | BRD-62 | UX: mensagem manda enviar tipo que será recusado | Correção | D3 | 1 | 2 | 1 | 2,0 | Mensagem montada da allowlist do chamador | aberto |
| F-63.1 | validação parcial | NF-e recebida: sem teto de valor e sem validação de calendário, segundo a coleta | BRD-63 (nr, [INF]) | DX | Correção | D3 | 2 | 1 | 1 | 2,0 | Reabrir `nfe.ts:166-200` antes de decidir | aberto |
| F-64.1 | validação parcial | Evento de NFS-e: `dhProc` conferido só quanto à presença | BRD-64 (nr) | DX | Correção | D3, ZP | 1 | 1 | 1 | 1,0 | Mesmo formato exigido no retorno | aberto |
| F-65.1 | mesma falha tratada de formas diferentes | XLSX corrompido responde 500 genérico em extrato, importação contábil e catálogo; CSV inválido responde 400 com detalhe | BRD-65, BRD-67 | UX: "erro interno" para arquivo ruim | Correção | D3 | 2 | 2 | 1 | 4,0 | Converter a falha do leitor de planilha em `ValidationError` | aberto |
| F-65.2 | fallback silencioso | CNAB: registros de outro segmento ou natureza são pulados sem contagem | BRD-65 (nr) | UX | Produto | D3 | 1 | 1 | 1 | 1,0 | Nenhuma, ou informar a contagem | aberto |
| F-65.3 | validação parcial | Relatório do provedor: data impossível é aceita e rola o dia | BRD-65 (nr) | DX | Correção | D3 | 1 | 1 | 1 | 1,0 | Validação de calendário, como em `isValidDateOnly` | aberto |
| F-66.1 | borda sem validação | Custo de tokens: sem conferência de assinatura de bytes; erro do extrator responde 500 | BRD-66 | UX | Correção | D3 | 1 | 2 | 1 | 2,0 | Mesma conferência do upload; converter o erro | aberto |
| F-66.2 | tipo que afirma mais do que o código garante | Custo de tokens: `data.buffer.slice(0, byteLength)` ignora `byteOffset` | BRD-66 | UX: contagem errada ou 500 em arquivo pequeno [INF] | Correção | D2 | 2 | 2 | 1 | 4,0 | Copiar os bytes como o upload normal faz | aberto |
| F-66.3 | mesma falha tratada de formas diferentes | `documentsController` duplica o multer e a conferência de bytes com regra diferente para `octet-stream` | BRD-66 (nr) | DX | Correção | D3 | 1 | 1 | 2 | 0,5 | Usar o middleware comum | aberto |
| F-66.4 | validação parcial | Extração de PDF, DOCX e XLSX de documento sem limite de páginas ou células | BRD-66 (nr) | DX: arquivo de 50 MB em memória | Correção | D3 | 2 | 1 | 1 | 2,0 | O limite que `spreadsheet.ts` já tem | aberto |
| F-69.1 | borda sem validação | Leitura central de `LegalParameter.valorJson` faz `JSON.parse` sem `try`: uma linha ilegível derruba toda leitura de parâmetros | BRD-69 | UX: 500 em toda apuração que usa a fotografia | Correção | D3 | 3 | 1 | 1 | 3,0 | Erro com tipo e identificação da linha | aberto |
| F-69.2 | mesma falha tratada de formas diferentes | Leitores de `valorJson`: Zod que lança, `safeParse` com erro próprio e cast sem checagem (7 arquivos), com os schemas por tabela já existindo em `formatoLinha.ts` | BRD-69 (nr nos 7) | DX; AX | Representação | D2 | 2 | 2 | 2 | 2,0 | Ler pelos schemas de `formatoLinha.ts` | aberto |
| F-69.3 | erro engolido | Colunas JSON do documento fiscal: 8 leituras sem `try` (500) e 6 com `catch` que devolve vazio sem log | BRD-69 | DX: dado legado ilegível não aparece em lugar nenhum | Representação | D2, ZP | 2 | 1 | 2 | 1,0 | `warn` nos `catch`; schema por coluna | aberto |
| F-69.4 | tipo que afirma mais do que o código garante | `payerSnapshotJson` relido por `as PayerInput` e reenviado ao provedor | BRD-69 (nr) | DX | Representação | D2, ZP | 2 | 1 | 1 | 2,0 | O schema do DTO de entrada na releitura | aberto |
| F-69.5 | tipo que afirma mais do que o código garante | `BankStatementLine.rawJson` recebe ora JSON, ora a célula crua; o leitor trata ilegível como "sem candidato", sem log | BRD-69 | DX: liberação do provedor que não casa, sem pista | Representação | D2 | 2 | 1 | 1 | 2,0 | `warn` no `catch` do leitor | aberto |
| F-69.6 | tipo que afirma mais do que o código garante | Colunas `Json` de perfil e de memória lidas por cast (`declarante as { cnpj: string }`), ao lado de `TaxAssessment.memoria`, que usa Zod | BRD-69 (nr) | DX | Representação | D2 | 2 | 1 | 2 | 1,0 | Schema de leitura derivado do DTO de escrita | aberto |
| F-69.7 | tipo que afirma mais do que o código garante | `normalizedJson` da importação: escrito solto e relido por cast em 6 pontos | BRD-69 (nr) | DX | Representação | D2 | 2 | 1 | 2 | 1,0 | Um schema para escrita e leitura | aberto |
| F-70.1 | tipo que afirma mais do que o código garante | Linhas do motor não são validadas na leitura; campo removido permanece; agregação troca não numérico por 0 | BRD-70 | UX: total menor sem aviso | Produto | D4, ZP | 2 | 1 | 3 | 0,7 | Nenhuma sem decisão do dono (motor) | aberto |
| F-70.2 | erro engolido | `supports()` de plugin que lança vira "não se aplica", sem registro | BRD-70 (nr) | DX: regra de negócio que para de rodar em silêncio | Representação | D2, ZP | 2 | 2 | 1 | 4,0 | `warn` com o nome do plugin (OBS-R8) | aberto |
| F-71.1 | mesma falha tratada de formas diferentes | `readMsEnv` copiado em 6 arquivos; 5 lançam em valor inválido e 1 (`DFE_POLL_AFTER_MS`) usa o default em silêncio | BRD-71 (nr) | DX | Correção | D2 | 1 | 1 | 1 | 1,0 | Um leitor só; decidir o comportamento | aberto |
| F-71.2 | borda sem validação | Configuração de integração validada só na primeira chamada: o erro aparece para o usuário como 500/503 | BRD-71 (nr) | UX | Correção | D3 | 2 | 1 | 2 | 1,0 | Conferência no boot para o que está habilitado | aberto |
| F-72.1 | mesma falha tratada de formas diferentes | Erro HTTP gera toast; erro de rede não gera e leva a mensagem crua do navegador | BRD-72 | UX: "Failed to fetch" ou nada | Correção | D3 | 2 | 2 | 1 | 4,0 | Mesmo tratamento para a falha de rede | aberto |
| F-72.2 | erro engolido | Resposta 2xx com corpo não-JSON volta como dado de sucesso | BRD-72 | UX: tela vazia ou quebrada | Correção | D3 | 2 | 1 | 1 | 2,0 | Lançar como erro | aberto |
| F-72.3 | tipo que afirma mais do que o código garante | 289 chamadas tipam a resposta por `as T`, sem checagem em execução | BRD-72 | DX: divergência de contrato só aparece na tela | Produto | D3 | 2 | 1 | 3 | 0,7 | Nenhuma: é o desenho declarado (questão 5) | aberto |
| F-72.4 | borda sem validação | Sem timeout no cliente de API e no ViaCEP | BRD-72 | UX: carregando sem fim | Correção | D3 | 2 | 1 | 1 | 2,0 | Limite de tempo com mensagem | aberto |
| F-72.5 | mesma falha tratada de formas diferentes | Três cópias do parse de erro de upload (`multipart.ts`, `dataExchange.service.ts`, `crm.service.ts`) | BRD-72, BRD-73 | DX | Representação | D2 | 1 | 2 | 1 | 2,0 | Usar a de `multipart.ts` nas outras duas | aberto |
| F-72.6 | fallback silencioso | `document.service.ts` sem default de URL base e com leitura do cookie por `split` | BRD-72 | UX: upload vai para `undefined/...` sem a variável | Correção | D2 | 2 | 1 | 1 | 2,0 | Usar `multipart.ts` | aberto |
| F-73.1 | mesma falha tratada de formas diferentes | Doze extratores de mensagem de erro; os dois principais com ordem inversa, e um não trata o formato de validação | BRD-73 | UX: "Unexpected error." onde havia mensagem | Correção | D3 | 2 | 2 | 2 | 2,0 | Um extrator; depende de F-01.1 | aberto |
| F-73.2 | falha sem retorno ao usuário | 44 pontos do front engolem a falha: 16 `catch` vazios, 19 só `console`, 9 `.catch(() => null)` | BRD-73 (nr) | UX: painel vazio no lugar de erro | Correção | D3 | 2 | 2 | 2 | 2,0 | Triar a lista: parte é intencional (comentada) | aberto |
| F-73.3 | falha sem retorno ao usuário | `ErrorBoundary` mostra a pilha de componentes ao usuário; sem páginas de erro | BRD-73 (nr) | UX | Produto | D3 | 1 | 1 | 1 | 1,0 | Decisão de experiência | aberto |
| F-74.1 | fallback silencioso | Conversão de lead: valor com vírgula vira `NaN` e a oportunidade é criada sem valor, sem aviso | BRD-74 | UX: dado perdido | Correção | D3 | 2 | 2 | 1 | 4,0 | Usar `parseBrl`, como o módulo contábil | aberto |
| F-74.2 | validação parcial | Upload sem conferência de tamanho ou tipo no cliente | BRD-74 (nr) | UX: erro só depois de enviar | Produto | D3 | 1 | 1 | 1 | 1,0 | Decisão de experiência | aberto |
| F-75.1 | tipo que afirma mais do que o código garante | `localStorage` e `router.query` lidos por cast, sem checagem | BRD-75 (nr) | DX | Correção | D2 | 1 | 1 | 1 | 1,0 | Conferir o valor contra a lista aceita | aberto |

**Totais:** 75 fichas; 65 achados: 20 de Representação (6 em zona proibida), 38 de Correção (6 em zona proibida), 7 de Produto (2 em
zona proibida).

---

# Fechamento

## 1. Cobertura

**A cobertura é parcial.** O tema tem piso largo e a leitura fina ficou nas bordas sem DTO de rota, como pedido.

**Varrido:**
- `S/app.ts`, `S/config/env.ts`, `S/lib/apiUtils.ts` por inteiro, pela sessão principal; `S/lib/errors.ts` só a lista de classes.
- `S/controllers/` e `S/features/*/controllers/`: os 90 arquivos, **por script** (contagem de handler e de schema). Reabertos à
  mão: 12 handlers.
- `S/` inteiro (1.247 arquivos de produção), **por script**, para os blocos `catch`: 856, dos quais 165 relançam, 468 respondem,
  154 registram, 63 convertem em valor sem registrar, 6 são vazios ou só comentário; mais 4 `.catch` silenciosos. Dos 63, 20 foram
  reabertos; dos outros 43 a sessão principal viu só a linha que o script extraiu.
- Por leitor, por inteiro: `collection/MercadoPagoCollectionProvider.ts`, `CollectionChargeService.ts`, `collectionChargeController.ts`,
  `dfeSignerController.ts`, `dfeSignerDeviceAuth.ts`, `DfeSignerDto.ts`, `outboundHttp.ts`, `alertWebhook.ts`, `BcbPtaxClient.ts`,
  `PtaxSyncService.ts`, `PscAssinador.ts`, `PscCredentialService.ts`, `SefazSoapClient.ts`, `SefazNfeEmissor.ts`, 4 arquivos de job,
  `OpenAIService.ts`, `LlmProvider.ts`, `OpenAiLlmProvider.ts`, `AnthropicLlmProvider.ts`, `PromptSanitizer.ts`, `untrustedData.ts`,
  `InterviewService.ts`, `PresetMatcher.ts`, `AIInteractions.ts`, `uploadSecurity.ts`, `ofx.ts`, `cnab.ts`, `spreadsheet.ts`,
  `mpReleaseReport.ts`, `attachmentStorage.ts`, `reconciliationController.ts`, `attachmentsController.ts`,
  `fiscalCertificateController.ts`, `DocumentProcessingService.ts`, `SchemaValidator.ts`, `DynamicTableRepository.ts`.
- `M/`: `lib/api/` (3 arquivos), `lib/services/multipart.ts`, `lib/utils/error-handler.ts`, `features/accounting/lib/resolveError.ts`
  e `parseBrl.ts` por inteiro; blocos `catch` de todo o front por script do leitor (359).
- Linhas reabertas pela sessão principal: as marcadas [OBS ✔]. Todo achado de score ≥ 3 tem a linha reaberta, **exceto F-70.2**
  (`RuleRegistry.ts`, visto só pelo leitor e pelo script) e a parte [INF] de F-57.1 e F-66.2 (o efeito, não o código).

**Não varrido, ou só em parte, por diretório:**
- `S/routes/` (41 arquivos): não relidos; a enumeração é a do `INVENTARIO-AUT.md`. O formato da resposta 429 dos 8 limitadores não
  foi conferido.
- `S/features/*/dtos/` (77 arquivos): **os schemas não foram lidos**. O inventário diz se há schema, não se ele cobre o formato
  inteiro (datas, centavos, tamanhos). A resposta de sucesso (DTO de saída) também não foi avaliada, salvo em `accounting-binding`.
- `S/features/accounting/services/` (a maior pasta): lidos só os serviços das bordas acima. Não abertos, entre outros:
  `Payable`, `Receivable`, `Simples*`, `Lalur`, `Reinf`, `Sped*`, `TaxAssessment*` (além dos pontos de `memoria`), `PeriodService`,
  `PostingService`. `ReinfService` e `S/lib/reinf.ts`: a existência de chamada HTTP não foi confirmada.
- `S/features/accounting/dfe/`: lidos `psc/PscAssinador.ts` e `sefaz/` (2 arquivos); `selectDfe*`, `DfeDisabledEmissor`, `ManualEmissor`,
  `NullEmissor`, `FakePscServer`, `dfeEnvio.ts` só por trecho ou grep. Cliente de NFS-e nacional: não localizado.
- `S/features/analytics/` (validador de pipeline e 3 processadores de KPI com `catch` sem registro), `crm/`, `onboarding/`,
  `packages/`, `sales/`, `savedViews/`, `dashboardLayout/`, `users/`, `attachments/services/`, `chatInstances/`, `chatMessages/`,
  `integration/`, `accountingBinding/` (além da leitura de `payload`), `sectorKits/` (9 `JSON.parse` nos serviços de kit),
  `dp/` (além dos leitores de `valorJson`): não abertos.
- `S/features/teammates/`: `TeammateRunner.ts` e `TeammateLlmCaller.ts` em parte; `GeminiLlmProvider.ts` em parte; a implementação
  de `ITeammateToolHost`, o cliente MCP e a confirmação de proposta de teammate não foram localizados.
- `S/features/chat/`: `LuminarisAgentService.ts` só `:142-290`.
- `S/jobs/`: `AccountingSyncScheduler`, `accountingSyncReconcile.job`, `CollectionChargePollScheduler`, `LegalParamsRecalcScheduler`,
  `VecOrphanSweepScheduler`, `PurgeDeletedRecords` e os 11 CLIs: só leitura de ambiente e o script de `catch`. Argumentos de linha de
  comando dos CLIs: não varridos.
- `S/middleware/`: `auth.ts` (zona proibida), `accessLog.ts`, `httpTiming.ts`, `requestContext.ts`: não abertos.
- `S/lib/`: `sped.ts`, `ecf*.ts`, `danfe/`, `pdf.ts`, `mit.ts`, `reinf/`, `secretBox.ts` (só `:45-76`), `nfe.ts` e `nfse*.ts` (em
  parte), `jwt.ts` (só o topo): não lidos por inteiro.
- `server/prisma/schema.prisma`: colunas listadas por grep; leitura fina só nas famílias da tabela de BRD-69.
- `M/`: `components/` (quase todo), `lib/hooks/`, `lib/notifications/`, `features/crm/` (salvo 1 modal), `features/interview/`,
  `features/dev/`, `pages/accounting/`, `pages/crm/`, `pages/users/` (salvo login), `types/`: não abertos ou só por grep. Os
  formulários não foram contados; 8 foram vistos.
- Fora de escopo por definição: `docs/`, `scripts/`, testes, `node_modules/`, `.next/`.

## 2. Abaixo do piso (contado, não fichado)

- `S/`: 856 blocos `catch` (distribuição no item 1). Por diretório, os 69 que não registram nem relançam: `features/accounting/services`
  23, `features/accounting/models` 5, `lib/openai` 4, `features/accounting/dfe` 3, `features/analytics/kpis` 3, `lib/nfeSignature.ts` 3,
  `lib/nfseSignature.ts` 3, `config/env.ts` 2, `features/teammates/services` 2, `jobs` 2, e 19 arquivos com 1 cada.
- `S/`: 92 `JSON.parse` em 56 arquivos; fora das famílias fichadas ficam `features/sectorKits` 9, `jobs` (CLIs) 2, `lib/factory.ts` 1,
  `routes/docs.ts` 1, `features/dynamicTables` 3 (clonagem e sincronização de preset).
- `S/`: 8 limitadores de taxa; 11 CLIs em `jobs/`.
- `M/`: 359 blocos `catch` e 75 `.catch(`; 10 `JSON.parse`; 11 leituras de armazenamento local.
- Chamadas entre funções do mesmo módulo: não contadas.

## 3. As 10 ações de maior score com Classe = Representação e D ≤ D2

Fora de zona proibida. Nos empates em 1,0 entraram as de menor esforço e de um arquivo só.

| # | ID | Score | Ação |
|---|---|---|---|
| 1 | F-03.3 | 4,0 | Aviso de boot em produção para `ALLOWED_ORIGIN` e `ALERT_WEBHOOK_URL` ausentes |
| 2 | F-03.1 | 2,0 | Declarar no schema de ambiente as variáveis lidas fora dele, com os mesmos defaults |
| 3 | F-03.2 | 2,0 | Um leitor só para `MAX_IMPORT_SIZE_BYTES` e `MAX_ATTACHMENT_SIZE_BYTES` (7 cópias) |
| 4 | F-60.1 | 2,0 | `logger.warn` no `catch` do turno de teammate |
| 5 | F-69.2 | 2,0 | Ler `LegalParameter.valorJson` pelos schemas de `formatoLinha.ts` nos 7 leitores que usam cast |
| 6 | F-69.5 | 2,0 | `warn` quando `BankStatementLine.rawJson` não é JSON |
| 7 | F-72.5 | 2,0 | Uma função de parse de erro de upload no front (hoje 3 cópias) |
| 8 | F-45.1 | 1,0 | `logger.warn` com a causa no `/health` |
| 9 | F-01.2 | 1,0 | Conferir `res.headersSent` no handler global |
| 10 | F-60.3 | 1,0 | `warn` quando argumentos de ferramenta ilegíveis viram `{}` |

Ficaram de fora com o mesmo score 1,0: F-02.2, F-69.6, F-69.7; e F-04.1 (0,5).
**Representação em zona proibida, não candidatas sem liberação do dono:** F-46.1 (4,0), F-70.2 (4,0), F-51.2 (2,0), F-69.4 (2,0),
F-51.1 (1,0), F-69.3 (1,0).

## 4. Achados de Classe = Correção, por score

| Score | Achados |
|---|---|
| 4,0 | F-02.1 (JSON malformado responde 500) · F-57.1 (chamada de ferramenta pulada sem resposta) · F-57.2 (erro do modelo vira HTTP 4xx) · F-58.1 (JSON da entrevista sem schema) · F-65.1 (XLSX corrompido responde 500) · F-66.2 (`byteOffset` ignorado no custo de tokens) · F-72.1 (erro de rede sem toast) · F-74.1 (valor com vírgula perdido na conversão de lead) |
| 3,0 | F-03.4 (`NODE_ENV` ausente vale `development`) · F-69.1 (`valorJson` ilegível derruba a leitura de parâmetros) |
| 2,0 | F-01.1 (ZP: quatro formatos de erro) · F-04.2 · F-56.1 · F-56.2 · F-57.3 · F-62.1 · F-63.1 · F-66.1 · F-66.4 · F-72.2 · F-72.4 · F-72.6 · F-73.1 · F-73.2 |
| 1,5 | F-54.1 (ZP: retorno da SEFAZ sem `cStat` vira rejeição) |
| 1,0 | F-04.3 · F-08.1 · F-46.2 (ZP) · F-49.1 · F-53.1 (ZP) · F-54.2 (ZP) · F-60.2 · F-64.1 (ZP) · F-65.3 · F-71.1 · F-71.2 · F-75.1 |
| 0,5 | F-66.3 |

## 5. Questões abertas

1. **Envelope de erro (F-01.1).** Alternativas: (a) manter os quatro formatos e documentá-los como contrato; (b) manter `safeParse`
   nos controllers e trocar só o corpo para `{ code, message, details }`; (c) fazer os controllers lançarem e deixar
   `handleApiError` como único ponto. **Recomendação: (c)**, a forma-alvo do tema (um ponto por camada). Custo: toca 485 respostas em
   90 controllers, o contrato de API (zona proibida) e os extratores do front. Bloqueia F-04.3 e F-73.1.
2. **Retorno da SEFAZ sem `cStat` (F-54.1).** Alternativas: (a) manter `REJECTED`; (b) tratar como falha de transporte
   (`sefaz_resposta_ilegivel`), deixando o documento em recuperação; (c) `PROCESSING` com nova consulta, como `consultar` já faz.
   **Recomendação: (b)**: sem código de status não há decisão da SEFAZ para registrar. Custo: muda o estado de um documento fiscal
   (D4, zona proibida) e pede teste com retorno real. Não bloqueia outro achado.
3. **Acrescentar linha de log conta como Representação?** Este inventário tratou assim (o usuário não vê diferença; o operador vê).
   Se o dono entender que log e alerta são saída visível a outro módulo (D3), saem das candidatas: F-03.3, F-45.1, F-60.1, F-60.3,
   F-69.5. **Recomendação:** manter como Representação D2 quando a linha é `warn` sem alerta. Custo: nenhum.
4. **Representação em zona proibida.** F-46.1 e F-70.2 têm o maior score do tema e só acrescentam `warn`. Alternativas: (a) liberar
   um a um; (b) manter a zona fechada. **Recomendação: (a)** para F-46.1 (webhook de pagamento que recusa em silêncio). Bloqueia os
   seis achados listados no item 3.
5. **Resposta da API sem checagem no front (F-72.3).** O contexto diz que o front usa tipos gerados e não tem Zod. Confirmar que é
   decisão, não lacuna. **Recomendação:** manter; a divergência de contrato se fecha no server (snapshot de DTO). Não bloqueia.
6. **`NODE_ENV` ausente (F-03.4).** Alternativas: (a) exigir a variável (o boot falha onde ela não é definida); (b) avisar no boot
   e manter o default; (c) nada. **Recomendação: (a)**, porque três guardas de adaptador falso dependem do valor. Custo: quebra
   ambiente que hoje sobe sem a variável; precisa conferir o deploy.
7. **Resposta de modelo cortada (F-56.2).** O que mostrar: (a) o texto com aviso de corte; (b) erro e nova tentativa; (c) nada.
   Decisão de produto. Bloqueia só F-56.2.
8. **Webhook de DF-e sem adaptador (F-47.1).** A rota é pública e nenhum adaptador aceita webhook. Manter a rota à espera de
   parceiro, ou retirar até existir um? Toca autenticação e transmissão fiscal (zona proibida); sobrepõe a ficha AUT-44.
9. **Achados que dependem de reabertura (marcados "nr").** F-63.1 (teto e calendário na NF-e recebida) veio de um "não localizado"
   do leitor, com o trecho lido terminando antes do fim da função. Antes de triar, reabrir `S/lib/nfe.ts:166-200`. Vale o mesmo para
   F-46.2 e F-08.1.
10. **Schemas de DTO não lidos.** O inventário não diz se cada um dos 77 arquivos de DTO cobre o formato inteiro. Alternativas:
    (a) rodar a descoberta C de novo só em `S/features/*/dtos/`; (b) aceitar a lacuna. **Recomendação: (a)**, por diretório, como a
    skill prevê para repositório grande.
