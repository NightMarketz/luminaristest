# BRIEF — exportação dos 8 relatórios contábeis em planilha e PDF, fora do pedido (EXPORT-RELATORIOS)

> **Verdade:** hoje 4 relatórios saem em CSV e planilha, 4 não saem, nenhum sai em PDF, e o arquivo é montado dentro do
> pedido HTTP. A tela que exporta **não** espera o job: pede e baixa na mesma hora.
> **Risco:** gerar fora do pedido quebra essa tela se o servidor mudar antes dela; e PDF cortado passa em todo teste do CI,
> porque o CI troca o Chromium por um boneco. Este BRIEF põe a tela na frente e mede o PDF no Chromium de verdade.
> **Forks:** F-EX-1 respondido em 22/12 (o arquivo fica guardado para sempre). 1 condicional (F-EX-2).

```
RESUMO PARA O DONO
O QUE MUDA:     cada tela de relatório contábil ganha um botão "Exportar" com três saídas: CSV, planilha e PDF.
                O sistema continua respondendo enquanto o arquivo é gerado.
POR QUÊ:        1) o contador e o banco pedem PDF e hoje não existe nenhum;
                2) diário, fluxo de caixa, vencidos e caixa projetado não saem nem em planilha;
                3) hoje um arquivo grande segura o servidor inteiro até terminar;
                4) o relatório agendado por e-mail (outro item) precisa deste arquivo pronto para anexar.
VALE PARA:      balancete, razão, balanço, DRE, diário, fluxo de caixa, vencidos (a pagar e a receber) e caixa projetado.
                Fica de fora: livro oficial com termo de abertura, balancete comparativo, várias unidades num arquivo
                só, exportação por funcionário e o envio por e-mail.
COMO FICA:      antes: aba "Importação e exportação" -> escolhe o relatório -> espera com a tela parada -> baixa.
                depois: na própria tela do relatório -> "Exportar" -> escolhe o formato -> aparece "Gerando…" ->
                o arquivo baixa sozinho quando fica pronto. Se demorar ou falhar, a tela diz por quê e oferece
                "tentar de novo". O que foi gerado fica numa lista "Exportações recentes".
CUSTO E RISCO:  8 PRs pequenos, em fila, todos com revisão independente (mexem em tela e serviço contábil).
                O que pode dar errado: PDF sair com linha cortada (por isso é medido no navegador real, folha a
                folha); PDF muito grande travar (por isso há teto de 5 000 linhas e 60 segundos, e acima disso a
                tela sugere planilha). O PDF sai marcado "relatório gerencial": banco que exigir assinatura do
                contador continua precisando dela por fora.
JÁ DECIDIDO:    F-EX-1 — os arquivos gerados ficam guardados para sempre, como hoje. O disco de cada cliente cresce
                sem teto; a medição do PR-5 diz quanto pesa um PDF.
VOCÊ DECIDE:    nada.
```

## Contexto

Nó [`EXPORT-RELATORIOS`](../plano/nos/EXPORT-RELATORIOS.md). Desenho: [`PRE-ADR-ENTREGA`](../adr/PRE-ADR-ENTREGA.md) §4 e §11,
incrementos 5 e 6. Não usa e-mail. Destrava o anexo do relatório agendado (nó `ALERTAS-ASSINATURAS`, incremento 7).

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item:** nó `EXPORT-RELATORIOS`, `docs/plano/nos/EXPORT-RELATORIOS.md`; PRE-ADR-ENTREGA §4 (linhas 352-401) e §11 (linhas 531-532).
- **Autorização:** dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)"
  (`D-2026-12-22-LIDER-DE-MERCADO`, linha "Entrega | PRE-ADR novo") e as respostas a F-EN-1..5
  (`D-2026-12-22-ENTREGA-FORKS`). Cobre a nota do nó e este BRIEF. **Não há `executa`: nenhum código.** Cobre exatamente o item.
- **Insumos:** PRE-ADR-ENTREGA §1 (E3 a E9, E12, E13), §4, §6, §7 (escolhas 10 e 12), §10, §11;
  `D-2026-11-28-LOTE-DA-NOITE-FORKS.md:38-40` (exportação de demonstrativo INVALID recusa); destino §14, linhas 16-17 e 27-30.
- **Vizinhos:** consome os serviços de relatório que as telas usam; é consumido por `ALERTAS-ASSINATURAS` (gera o anexo pelo
  mesmo `DataExchangeJob`) e pelo pacote do contador (`AccountingDeliveryService`, que só aceita job `EXPORTED`).

### O que existe hoje (lido nesta sessão)

Graus: **V** = li o arquivo nesta sessão · **I** = inferido do que li · **A** = assumido.

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | A tela que exporta **não espera**: `exportAndDownload` faz o POST e baixa em seguida pelo id devolvido. Job sem arquivo responde 404 "Artefato não encontrado" | `my-app/lib/services/dataExchange.service.ts:203-207`; `DataExchangeExportService.ts:669`; chamadores em `ImportExportPanel.tsx:137,156` | V |
| H2 | `DeliveryPanel` e `ReviewPanel` não exportam: só listam jobs `EXPORTED`. Job em `PROCESSING` não aparece e nada quebra. O servidor também exige `EXPORTED` | `DeliveryPanel.tsx:334`; `ReviewPanel.tsx:55`; `AccountingDeliveryService.ts:379,442`; `AccountingReviewService.ts:560` | V |
| H3 | Hoje o conteúdo é montado **antes** de o job nascer: `buildTable` e `serializeTable` rodam, e só então `createJob` grava `PROCESSING` com tamanho, hash e linhas | `DataExchangeExportService.ts:529-552` | V |
| H4 | O job não tem coluna de motivo. A falha só vai para o log e para o alerta da equipe | `schema.prisma:933-975`; `DataExchangeStaleSweepScheduler.ts:5-7` | V |
| H5 | Job preso: vira `FAILED` quando `updatedAt` tem mais de 10 min. A varredura roda a cada 5 min e começa 90 s depois de o servidor subir. Depois de reiniciar, a geração em memória some e o job fica `PROCESSING` até essa varredura | `DataExchange.model.ts:114`; `DataExchangeRepository.ts:21-45`; `DataExchangeStaleSweepScheduler.ts:16-17` | V |
| H6 | O fecho `EXPORTED` não confere o estado anterior: `updateJob` filtra só por id e escopo. Um job que a varredura já levou a `FAILED` pode voltar a `EXPORTED` | `DataExchangeRepository.ts:141-144` | V |
| H7 | **O arquivo gerado nunca é apagado.** Os únicos `deleteFile` de exportação são compensações de falha. Nenhum job agendado limpa artefato `EXPORTED`. Segunda busca (`unlink\|rmSync\|retention\|purge\|expires`): `PurgeDeletedRecords.ts:164-171` só trata `CrmAttachment` | `DataExchangeExportService.ts:615`; `server/src/jobs/` | V |
| H8 | O nome do arquivo no disco tem prefixo aleatório; a pasta é `dono/unidade/jobId` | `attachmentStorage.ts:57-60` | V |
| H9 | `htmlToPdf` não tem tempo máximo, nem limite de páginas abertas, nem rodapé, nem folha deitada | `server/src/lib/pdf.ts:41-56` | V |
| H10 | **Nenhum teste do CI abre o Chromium:** o jest troca `puppeteer` por um boneco nos três projetos | `server/jest.config.js:31-33`; `server/src/lib/__tests__/pdf.test.ts:4-7` | V |
| H11 | O formatador de dinheiro do recibo recebe `number`. Os relatórios devolvem centavos em texto | `server/src/lib/receiptHtml.ts:45`; `AccountingReportService` (`amountCents: string`) | V |
| H12 | O POST de exportação resolve o escopo com `access: 'write'`: unidade apagada recusa. As telas leem com `'read'` | `dataExchangeController.ts:45`; `AccountingScopeResolver.ts:57-63`; `accountingController.ts:324` | V |
| H13 | Cada relatório tem a sua permissão: vencidos usa `canReadPayable` ou `canReadReceivable`; caixa projetado exige as duas; diário e fluxo de caixa usam `canRead` | `AgingReportService.ts:243`; `CashForecastReportService.ts:141`; `DailyJournalReportService.ts:79`; `CashFlowReportService.ts:196` | V |
| H14 | Parâmetros que cada tela tem: balancete, nenhum; razão, só a conta; balanço, DRE e fluxo de caixa, `asOf` opcional; diário, `from` e `to`; vencidos, tipo (pagar ou receber) e `asOf` opcional; caixa projetado, `asOf` opcional | `AccountingView.tsx:436`; `LedgerPanel.tsx:40`; `BalanceSheetPanel.tsx:72`; `IncomeStatementPanel.tsx:73`; `DFCPanel.tsx:80`; `DailyJournalPanel.tsx:60`; `AgingPanel.tsx:57-73`; `CashForecastPanel.tsx:42` | V |
| H15 | As telas convertem `asOf` para o fim do dia; a exportação atual usa o início do dia. Como a data do lançamento é gravada sem hora, o resultado é o mesmo | `accountingController.ts:262,296,325`; `DataExchangeExportService.ts:213,269,283`; `PostingDto.ts:92`; `PostingService.ts:445` | I |
| H16 | `ExportRequestSchema` não é `.strict()`: chave desconhecida é descartada em silêncio | `DataExchangeDto.ts:64-76` | V |
| H17 | Decisão do dono de 28/11: `EXPORT_BALANCE_SHEET` e `EXPORT_INCOME_STATEMENT` recusam quando o demonstrativo vem `INVALID`. O código ainda não recusa (lacunas `L-20261128-000550-e5db` e `L-20261127-074910-cc8d`, abertas) | `D-2026-11-28-LOTE-DA-NOITE-FORKS.md:38-40`; `DataExchangeExportService.ts:268-300` | V |
| H18 | Os 4 tipos que já exportam estão na lista do pacote do contador. Um PDF deles passa a ser candidato a "extra" do pacote | `AccountingDelivery.model.ts:28-41` | I |
| H19 | ECD, ECF e Reinf usam a mesma tabela, com `direction = EXPORT`. A ECD ou ECF que substitui outra guarda `supersedesJobId`, que é `@unique`: se ela vira `FAILED` com o campo preenchido, o original nunca mais aceita retificação (`409`). Por isso a varredura e os geradores zeram o campo **na mesma escrita** do `FAILED` | `schema.prisma:971`; `DataExchangeRepository.ts:32-34`; `SpedGenerationService.ts:266,330`; `SpedEcfGenerationService.ts:282,347`; `SpedEcfRealGenerationService.ts:552,614` | V |

**Respostas às três perguntas do roteiro:** (1) as telas não esperam o job (H1, H2); (2) o arquivo fica guardado para sempre (H7);
(3) job preso depois de reiniciar fica `PROCESSING` por até cerca de 15 min e vira `FAILED` sem motivo visível (H4, H5).

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **A tela muda antes do servidor.** PR-1 faz a tela esperar o job. Com o servidor de hoje ela já encontra `EXPORTED` e segue
   igual. Assim nenhuma peça sozinha quebra a `main` e não há `integration/*`.
2. **Sem PR-0 de contrato.** Aceitar `pdf` no DTO antes de o PDF existir seria parâmetro aceito e ignorado. Cada PR do servidor
   leva o seu pedaço do contrato junto com o código que o lê.
3. **Uma coluna nova, nenhum modelo novo:** `failureCode String?` em `AccountingDataExchangeJob`. Migração aditiva. Sem ela a
   tela não tem como dizer "passou de 60 s, use planilha" (H4). O PRE-ADR diz "sem modelo novo"; coluna não é modelo.
4. **O POST passa a responder `202` com o job em `PROCESSING`** (hoje `201` com `EXPORTED`). Vale para todos os tipos de
   `POST /data-exchange/exports`, inclusive modelo de importação e memórias fiscais: um caminho só.
5. **Teto de linhas do PDF vira falha do job, não `400`.** O PRE-ADR pede `400 export_too_large_for_pdf`. O número de linhas só
   é conhecido depois de ler o relatório, e ler dentro do pedido quebra o alvo de 500 ms. O job vira `FAILED` com
   `failureCode = export_too_large_for_pdf` e a tela mostra a mesma sugestão de planilha.
6. **O que pode recusar vem antes.** Permissão e parâmetro são conferidos dentro do pedido. Recusou, nenhum job nasce.
7. **Duas filas em memória, uma geração por vez em cada:** uma de PDF, uma de CSV e planilha. Até 4 esperando em cada.
   A 5ª espera é recusada com `409 EXPORT_QUEUE_FULL`. Pior espera: 4 × 60 s no PDF e 4 × 120 s na planilha, abaixo dos
   10 min da varredura (H5).
8. **Tempo máximo de CSV e planilha: 120 s** (o PRE-ADR só dá o do PDF). A medir no PR-3.
9. **PDF só em português.** É documento para contador e banco no Brasil. Os textos da tela seguem em pt e en.
10. **PDF só para os 8 relatórios.** Nos outros tipos, `format: 'pdf'` responde `400`.
11. **Os 4 tipos novos não entram na lista do pacote do contador** (`DELIVERABLE_EXPORT_KINDS` não muda).
12. **Nenhum evento de auditoria novo.** `data_exchange.export_generated` continua na transação do `EXPORTED`. Falha não é
    auditada (como hoje); vai ao alerta da equipe com o motivo.
13. **Medição do PDF é script, não teste do jest** (H10). O script roda com o Chromium real, sai com 0 ou 1 e imprime JSON
    curto. Quem implementa e quem revisa rodam. Pôr isso no CI é gate novo: lacuna `L-20261222-165710-adb5`.
14. **Recusa de `INVALID` entra aqui para balanço, DRE e fluxo de caixa, em todo formato** (H17). É decisão do dono já tomada,
    e entregar ao banco um PDF de balanço inválido é pior que a planilha de hoje. Fecha `e5db` e a metade de exportação da `cc8d`.
15. **Repetição:** dois pedidos iguais geram dois jobs e dois arquivos (PRE-ADR §4.2). O teto da fila é a proteção.
16. **`ExportRequestSchema` vira `.strict()`** (H16), no PR-4, junto dos campos novos.
17. **A retomada no reinício (3.1) só mexe nos tipos de `POST /exports`.** ECD, ECF e Reinf seguem com a varredura de 10 min, que já
    sabe soltar a retificação (H19). Descartado: incluir todos e zerar `supersedesJobId` também em 3.1. Seria uma segunda cópia da
    mesma regra, em arquivos que este BRIEF diz não mudar. Tipo esquecido na lista cai na varredura: demora mais, não trava nada.
18. **A aba de importar e exportar continua oferecendo os 4 relatórios de hoje.** Os 4 novos saem pelo botão da própria tela (PR-8),
    que já tem os parâmetros. Do PR-4 ao PR-7 eles existem só pela API.

## Checklist numerado (um commit por item, id no título)

### PR-1 — a tela espera o job (só tela; funciona com o servidor de hoje)

- **1.1** `dataExchangeService.waitForJob(jobId, unitId)`: consulta `GET /jobs/:id` a cada 1 s nos primeiros 10 s e a cada 3 s
  depois. Para em `EXPORTED`, em `FAILED` ou aos 10 min. Aceita sinal de cancelamento e para quando a tela sai.
- **1.2** `exportAndDownload` e `downloadTemplate` passam a usar 1.1. `FAILED` vira erro com o `failureCode` (campo opcional:
  o servidor de hoje não o envia). Aos 10 min: erro `export_wait_timeout`, sem baixar.
- **1.3** `ImportExportPanel`: estado "Gerando…" com botão desabilitado; erro com "tentar de novo"; texto por `failureCode`,
  com um texto genérico quando o código não vem ou é desconhecido.
- **1.4** Lista "Exportações recentes" no `ImportExportPanel`: `GET /jobs?direction=EXPORT&limit=20` (rota que já existe),
  com tipo, formato, data, estado e botão "baixar" só em `EXPORTED`. Estados: vazio, carregando, erro com "tentar de novo".
  A lista traz também ECD, ECF e Reinf (H19). O nome do tipo vem de `accounting.json`, por uma chave com o próprio tipo; sem
  chave, aparece o tipo cru.
- **1.5** Textos novos em `accounting.json`, pt e en, no namespace que já existe.

### PR-2 — servidor: geração fora do pedido

- **2.1** Migração aditiva: `failureCode String?` em `AccountingDataExchangeJob`. Job antigo fica com `null`.
- **2.2** Repositório: `finishExport(scope, id, dados, tx)` e `failExport(scope, id, failureCode)`, as duas com
  `where status = 'PROCESSING'` e retorno "mudou ou não mudou". `claimForGeneration(scope, id)` renova o `updatedAt` do job
  com a mesma condição. Fecha H6.
- **2.3** `ExportJobRunner` (arquivo novo em `accounting/services/`): duas filas em memória, uma geração por vez em cada,
  até 4 esperando. Sem `prisma.*`, sem Express. Erro de uma geração não derruba a fila.
- **2.4** `DataExchangeExportService.export` se divide em três:
  `precheck` (permissão e parâmetro, dentro do pedido) → `createJob` em `PROCESSING`, com tamanho, hash e linhas nulos →
  `enqueue`. A geração (`buildTable`, serializar, `saveFile`, transação `finishExport` + auditoria) roda na fila.
  Ordem na fila: `claimForGeneration` primeiro; se não mudou, o job já foi encerrado e a geração nem começa.
- **2.5** Toda falha da geração chama `failExport` com um código da lista fechada do contrato, manda o alerta que já existe e
  apaga o arquivo se ele já foi gravado. `finishExport` que não mudou nada (a varredura venceu) apaga o arquivo e não audita.
- **2.6** A varredura de job preso passa a gravar `failureCode = stale_processing`, **na mesma escrita** que hoje grava
  `status = FAILED` e `supersedesJobId = null` (H19). Ela continua valendo para todo tipo.
- **2.7** Controller responde `202`. `toJobResponse` e o item da lista ganham `failureCode`. Anotação OpenAPI atualizada.

### PR-3 — servidor: limites e retomada

- **3.1** Ao subir, **antes** de aceitar tráfego (`bootstrap()`, `server.ts:43`, antes do `app.listen`), todo job em `PROCESSING`
  **de um tipo que `POST /exports` aceita** (`IMPLEMENTED_EXPORT_KINDS`, `DataExchangeDto.ts:15`) vira `FAILED` com
  `failureCode = server_restarted`. Método próprio no repositório, que recebe a lista de tipos do serviço. **ECD, ECF e Reinf
  ficam de fora** e seguem com a varredura (H19, escolha 17). Erro neste passo vai ao log e o servidor sobe assim mesmo: 2.6
  cobre o que sobrar. Pré-condição a conferir pelo implementador no roteiro `scripts/deploy/README.md`: o processo
  antigo para antes de o novo subir. Se não parar, **não** implemente 3.1; registre e fique só com 2.6.
- **3.2** Teto de 200 000 linhas em CSV e planilha: acima, `failExport('export_too_large')`, antes de serializar.
- **3.3** Tempo máximo de 120 s em CSV e planilha: conferido depois da leitura e a cada bloco da serialização; estourou,
  `failExport('timeout')`.
- **3.4** `serializeTable` cede a vez ao servidor a cada 1 000 linhas (CSV e planilha). O arquivo gerado é igual, byte a byte
  no CSV e célula a célula na planilha, ao de hoje.
- **3.5** `server/src/jobs/measureExportLoadCli.ts`: semeia 50 000 lançamentos num banco de teste (procure antes um semeador
  pronto em `seedAccountingFixtureCli.ts`), sobe o build de produção e mede os três números da linha "Não funcional".
  Imprime JSON curto e sai com 0 ou 1. **Se a lista passar de 500 ms durante a geração: pare e devolva (F-EX-2).**
- **3.6** `gracefulShutdown` (`server.ts:130`): a fila para de aceitar e de começar geração, e `closePdfBrowser` é chamado (hoje
  ninguém o chama fora de teste). O que estava em memória fica para 3.1. O teste `serverProcessLifecycle.guard.test.ts` ganha o caso.

### PR-4 — servidor: os 4 tipos novos em CSV e planilha, e a recusa de `INVALID`

- **4.1** Contrato: 4 tipos (`EXPORT_DAILY_JOURNAL`, `EXPORT_CASH_FLOW`, `EXPORT_AGING`, `EXPORT_CASH_FORECAST`), campo
  `agingKind`, regras por tipo e `.strict()`. Snapshot de DTO e `DataExchangeDto.gen.ts` regenerados.
- **4.2** `EXPORT_DAILY_JOURNAL`: lê `DailyJournalReportService.dailyJournal`. Uma linha por partida. Período = a janela.
- **4.3** `EXPORT_CASH_FLOW`: lê `CashFlowReportService.cashFlowStatement` com `asOf` no fim do dia, como a tela. Período = 1º de janeiro até `asOf`.
- **4.4** `EXPORT_AGING`: lê `AgingReportService.aging`. Uma linha por documento. Período nulo.
- **4.5** `EXPORT_CASH_FORECAST`: lê `CashForecastReportService.forecast`. Coluna `rowType` (`OPENING`, `DAY`, `TOTAL`). Período nulo.
- **4.6** `precheck` aplica a permissão de cada relatório (H13) dentro do pedido: vencidos pelo tipo; caixa projetado, as duas.
- **4.7** Balanço, DRE e fluxo de caixa com `reportStatus = INVALID`: `failExport('report_invalid')`, em todo formato. Sem arquivo.
- **4.8** `factory.ts` injeta os 4 serviços de relatório por interface estreita (molde `IReportReader`).

### PR-5 — servidor: motor do PDF, balancete e razão

- **5.1** `htmlToPdf` ganha opções: rodapé com "página n de N", folha deitada e tempo máximo. Estourou o tempo, a página é
  fechada e o erro é próprio (`PdfTimeoutError`). Recibo, aceite de pacote e DANFE não mudam: sem opção, tudo igual a hoje.
- **5.2** `server/src/lib/reportPdfHtml/layout.ts`: casca comum. Cabeçalho com empresa, unidade, nome do relatório, período ou
  data da posição e data e hora da geração. Rodapé "Relatório gerencial — não substitui livro oficial". Cabeçalho da tabela
  repetido em cada folha. Linha não quebra entre folhas. Nenhum `overflow: hidden` em célula com dado. Todo texto escapado.
- **5.3** Formatador de centavos em texto para "R$ 1.234,56", com `BigInt`, sem passar por `number` (H11).
- **5.4** Contrato: `format` aceita `pdf`; fora dos 8 relatórios, `400`. Fila de PDF, teto de 5 000 linhas
  (`export_too_large_for_pdf`) e 60 s (`timeout`). Arquivo `<tipo>.pdf`, `application/pdf`.
- **5.5** Modelos do balancete e do razão (conta única em pé; razão geral deitado).
- **5.6** `server/src/jobs/measurePdfReportsCli.ts`: a medição no Chromium real (seção "Como o PDF é medido").
- **5.7** Teste de integração: pacote do contador com um extra em PDF de tipo já aceito (H18). Se o serviço recusar pelo
  formato, registre na caixa e siga: fazer aceitar não é deste BRIEF.

### PR-6 — servidor: PDF do balanço, da DRE e do fluxo de caixa

- **6.1** Modelo do balanço.
- **6.2** Modelo da DRE.
- **6.3** Modelo do fluxo de caixa.
- **6.4** `reportStatus = WARNING`: o PDF imprime o mesmo aviso que a tela mostra, antes da tabela.
- **6.5** Os três entram nos cenários do script 5.6.

### PR-7 — servidor: PDF do diário, dos vencidos e do caixa projetado

- **7.1** Modelo do diário (um bloco por lançamento; o bloco não quebra entre folhas se couber numa).
- **7.2** Modelo dos vencidos (deitado; grupo por contraparte, faixas em colunas, total).
- **7.3** Modelo do caixa projetado.
- **7.4** Os três entram nos cenários do script 5.6.

### PR-8 — tela: botão em cada relatório

- **8.1** `ReportExportMenu` (componente novo): botão "Exportar" com menu de três itens (CSV, planilha, PDF), linha de estado
  com `aria-live="polite"`, erro com "tentar de novo". Usa `waitForJob` (1.1).
- **8.2** O botão entra nas 8 telas. Envia **os parâmetros do relatório que está na tela** (os devolvidos pelo servidor, não
  os campos digitados depois). Sem relatório carregado, fica desabilitado com o texto "Gere o relatório para exportar".
- **8.3** Nome dos 4 tipos novos (para "Exportações recentes") e textos por `failureCode`, pt e en. `export_too_large_for_pdf` e `timeout` em PDF oferecem "Exportar em planilha".
- **8.4** `ExportKind` da tela ganha os 4 tipos; `SpreadsheetFormat` vira `ExportFormat` com `pdf`.

## Critérios de aceite (DoR)

1. **Dado** um balancete na tela, **quando** o dono clica "Exportar → PDF", **então** o POST responde `202` com o job em `PROCESSING`, a tela mostra "Gerando…" e, quando o job vira `EXPORTED`, o arquivo `export_trial_balance.pdf` baixa sem outro clique — *Verificação:* `integration` (rota) + `vitest` (`ReportExportMenu`)
2. **Dado** os mesmos parâmetros da tela, **quando** qualquer um dos 8 relatórios é exportado em CSV, **então** cada valor em centavos do arquivo é igual ao valor que o serviço de relatório devolve para a tela, e a soma das linhas bate com o total da tela — *Verificação:* `integration`, um caso por relatório
3. **Dado** o diário de 01/03 a 31/03 com 3 lançamentos, **quando** exporta em planilha, **então** o arquivo tem uma linha por partida, na ordem (data, número), e o job grava o período 01/03 a 31/03 — *Verificação:* `integration`
4. **Dado** vencidos "a receber" na tela, **quando** exporta, **então** o pedido leva `agingKind: 'receivable'`, o arquivo só traz títulos a receber e a soma de `amountCents` é o `totalCents` da tela — *Verificação:* `integration`
5. **Dado** um job em `PROCESSING`, **quando** a geração termina, **então** o arquivo existe no disco **antes** de a linha virar `EXPORTED`, e a auditoria `data_exchange.export_generated` é gravada na mesma transação — *Verificação:* `unit` (ordem das chamadas) + `integration`
6. **Dado** um job que a varredura já levou a `FAILED`, **quando** a geração dele termina depois, **então** o job continua `FAILED`, o arquivo é apagado e nenhuma auditoria é gravada — *Verificação:* `integration` (falha hoje: H6)
7. **Dado** um PDF em geração e outro pedido de PDF, **quando** o segundo chega, **então** ele espera e só uma página do Chromium fica aberta por vez — *Verificação:* `unit` (`ExportJobRunner`, contador de gerações simultâneas = 1)
8. **Dado** 1 PDF em geração e 4 esperando, **quando** chega o 6º pedido de PDF, **então** a resposta é `409` com `EXPORT_QUEUE_FULL` e nenhum job é criado — *Verificação:* `integration`
9. **Dado** um razão com 5 001 linhas, **quando** exporta em PDF, **então** o job vira `FAILED` com `export_too_large_for_pdf`, nenhum arquivo é gravado e a tela oferece "Exportar em planilha" — *Verificação:* `unit` + `vitest`
10. **Dado** um PDF que passa de 60 s, **quando** o tempo estoura, **então** a página do Chromium é fechada, o job vira `FAILED` com `timeout` e o próximo da fila começa — *Verificação:* `unit` (relógio falso)
11. **Dado** um balanço com `reportStatus = INVALID`, **quando** exporta em qualquer formato, **então** o job vira `FAILED` com `report_invalid` e nenhum arquivo é gravado — *Verificação:* `integration` (falha hoje: H17)
12. **Dado** um usuário sem permissão de ler contas a receber, **quando** pede `EXPORT_AGING` de "a receber", **então** a resposta é `403` dentro do pedido e nenhum job nasce — *Verificação:* `unit`
13. **Dado** `format: 'pdf'` com `kind: 'EXPORT_TEMPLATE'`, **quando** o pedido chega, **então** a resposta é `400` e nenhum job nasce — *Verificação:* `unit` (DTO)
14. **Dado** um pedido com chave desconhecida ou com `agingKind` num tipo que não é `EXPORT_AGING`, **quando** o pedido chega, **então** a resposta é `400` — *Verificação:* `unit` (DTO; falha hoje: H16)
15. **Dado** dois pedidos iguais em seguida, **quando** os dois terminam, **então** existem dois jobs `EXPORTED` e dois arquivos — *Verificação:* `integration`
16. **Dado** um job de relatório em `PROCESSING` e o servidor reiniciado, **quando** o servidor volta, **então** o job está `FAILED` com `server_restarted` antes da primeira resposta HTTP, e a tela aberta mostra "tentar de novo" na consulta seguinte — *Verificação:* `integration` + `vitest`
17. **Dado** um relatório sem nenhuma linha no período, **quando** exporta em PDF, **então** sai um PDF de 1 folha com cabeçalho, a frase "Sem movimento no período" e o rodapé "página 1 de 1" — *Verificação:* script `measurePdfReportsCli` (cenário vazio)
18. **Dado** a unidade A e a unidade B da mesma conta, **quando** o dono pede `GET /jobs/:id` de um job da A com `unitId` da B, **então** a resposta é `404` — *Verificação:* `integration`
19. **Dado** um funcionário (não dono), **quando** chama `POST /api/accounting/data-exchange/exports`, **então** o `tenantMemberGate` recusa como hoje, porque a família `accounting` segue "só dono" — *Verificação:* `integration` (inventário do gate não muda)
20. **Dado** um job antigo, gravado antes da coluna, **quando** é lido, **então** `failureCode` vem `null` e a lista e o download funcionam como hoje — *Verificação:* `integration`
21. **Dado** uma ECD substituta em `PROCESSING` e o servidor reiniciado, **quando** o servidor volta, **então** ela continua `PROCESSING` até a varredura, que a leva a `FAILED` com `stale_processing` e `supersedesJobId` nulo, e uma nova retificação do mesmo original é aceita, sem `409` — *Verificação:* `integration` (falha se 3.1 pegar todos os tipos)

- [ ] Em cada um dos 8 PDFs, nos cenários do script (vazio, 1 linha, 5 000 linhas, valor de 9 dígitos, nome de 120 letras "W"): nenhuma célula com `scrollWidth > clientWidth`, tabela dentro da largura útil da folha, cada linha inteira numa folha só, número de linhas no texto extraído igual ao número de linhas de entrada, rodapé "página n de N" em toda folha com N igual ao total de folhas — *Verificação:* `measurePdfReportsCli` no Chromium real, saída JSON no PR
- [ ] Recibo, aceite de pacote e DANFE geram o mesmo PDF de antes: `htmlToPdf` sem opções chama `page.pdf` com os mesmos argumentos de hoje — *Verificação:* `unit` (`pdf.test.ts`)
- [ ] O botão "Exportar" está nas 8 telas e fica desabilitado, com texto explicando, enquanto não há relatório carregado — *Verificação:* `vitest`, um caso por tela
- [ ] Em 375 px de largura, com o menu aberto, `document.documentElement.scrollWidth <= 375` nas 8 telas — *Verificação:* script Playwright contra o build de produção, saída JSON
- [ ] Só com teclado: Tab chega ao botão, Enter ou Espaço abre, setas andam, Enter escolhe, Esc fecha e devolve o foco ao botão — *Verificação:* `vitest`
- [ ] Falha de rede durante a espera mostra erro com "tentar de novo" e não deixa "Gerando…" preso; sair da tela encerra a consulta — *Verificação:* `vitest`
- [ ] Toda chave de texto nova existe em `pt` e em `en` — *Verificação:* teste de paridade i18n que já existe
- [ ] "Exportações recentes" mostra vazio, carregando, erro com "tentar de novo" e só oferece "baixar" em `EXPORTED` — *Verificação:* `vitest`
- [ ] `failureCode` desconhecido pela tela cai no texto genérico, sem quebrar — *Verificação:* `vitest`

- [ ] **Não funcional:** com 50 000 lançamentos no tenant e build de produção, 20 chamadas seguidas, p95 = 19º valor: (a) `POST /data-exchange/exports` ≤ 500 ms; (b) uma página de lista ≤ 500 ms **enquanto** roda uma planilha de 100 000 linhas e, em outra rodada, um PDF de 5 000 linhas; (c) balancete, DRE e balanço de um mês, do pedido até `EXPORTED`, ≤ 3 s em cada formato, com o Chromium já aberto; (d) PDF de 5 000 linhas ≤ 60 s — *Verificação:* `measureExportLoadCli` e `measurePdfReportsCli`, JSON no PR

## Bordas, por contrato

| Borda | `POST /exports` | Geração na fila | `GET /jobs/:id` e download |
|---|---|---|---|
| Dado antigo | — | — | job sem `failureCode` lê `null`; job `EXPORTED` antigo baixa como hoje |
| Repetição | dois jobs, dois arquivos | cada job gera uma vez; `claimForGeneration` impede a segunda | leitura; sem efeito |
| Concorrência | 1 gerando + 4 esperando por fila; a 5ª espera recebe `409` | fecho e falha por troca condicional de `PROCESSING`; quem chega depois não muda nada e limpa o seu arquivo | — |
| Uso errado | tipo, formato ou campo inválido: `400`; `pdf` fora dos 8: `400`; unidade inexistente: `404`; unidade apagada: recusa como hoje (H12) | — | id de outro escopo: `404`; job sem arquivo: `404` |
| Quem pode | dono da conta (H12, E13) com a permissão do relatório (H13) | roda com o escopo do pedido | quem lê; contador pelo par que já existe (`resolveGovernance`) |
| Contagem | fila: conta jobs em memória, por processo; zera no reinício | linhas: as da tabela impressa (partidas no diário; documentos e cabeçalhos de grupo nos vencidos) | — |
| Limite que recusa | fila cheia | 5 000 linhas e 60 s no PDF; 200 000 linhas e 120 s na planilha. Todos recusam; nenhum é só impresso | — |
| Efeito ao lado | linha `AccountingDataExchangeJob` | arquivo em `dono/unidade/jobId/`; auditoria `export_generated`; alerta da equipe na falha | auditoria de download, se a env já existente estiver ligada |
| Formato gravado | `status`, `kind`, `periodStart/End` como hoje | `originalName = <tipo>.<formato>`; `mimeType`; `failureCode` da lista fechada | — |

**Efeito em mais de um lugar (linha, arquivo, auditoria). Se cair entre os passos:**

| Cai… | Fica | Quem retoma |
|---|---|---|
| depois de criar a linha, antes ou durante a geração | linha `PROCESSING`, sem arquivo | 3.1 no reinício (`server_restarted`) ou 2.6 em até ~15 min (`stale_processing`). A pessoa clica de novo; é leitura, refazer não duplica nada |
| depois do `saveFile`, antes da transação | linha `PROCESSING` e arquivo sem dono | a linha: igual acima. O arquivo fica órfão no disco: lacuna `L-20261222-165710-b2d4` (já acontece hoje) |
| a transação do `EXPORTED` falha | — | 2.5: `failExport` e apaga o arquivo (o código de hoje já faz, `:600-623`) |

## Contratos (esboço)

```ts
// DataExchangeDto.ts — o que muda em ExportRequestSchema (o resto fica)
kind: z.enum([...IMPLEMENTED_EXPORT_KINDS,            // + os 4 novos
  'EXPORT_DAILY_JOURNAL', 'EXPORT_CASH_FLOW', 'EXPORT_AGING', 'EXPORT_CASH_FORECAST']),
format: z.enum(['csv', 'xlsx', 'pdf']),
agingKind: z.enum(['payable', 'receivable']).optional(),   // obrigatório em EXPORT_AGING; 400 nos outros
// .strict() no objeto. Regras por tipo no superRefine que já existe:
//   EXPORT_DAILY_JOURNAL  periodStart e periodEnd obrigatórios; nada mais
//   EXPORT_CASH_FLOW      asOf obrigatório (como BP/DRE); nada mais
//   EXPORT_AGING          agingKind obrigatório; asOf opcional (ausente = hoje no fuso do escopo)
//   EXPORT_CASH_FORECAST  asOf opcional; nada mais
//   format 'pdf'          só nos 8 tipos de relatório

// Resposta do job (toJobResponse e item da lista): campo novo
failureCode: 'timeout' | 'export_too_large_for_pdf' | 'export_too_large' | 'report_invalid'
           | 'server_restarted' | 'stale_processing' | 'internal_error' | null

// POST /data-exchange/exports: 202 { success: true, data: <job em PROCESSING> }
//   400 validação · 403 permissão do relatório · 404 unidade · 409 { errorCode: 'EXPORT_QUEUE_FULL' }

// Colunas de CSV e planilha (centavos em inteiro, como os tipos que já existem)
// EXPORT_DAILY_JOURNAL : entryNumber, date, description, accountCode, accountName, debitCents, creditCents
// EXPORT_CASH_FLOW     : section, code, name, amountCents   (seções e totais como linhas, molde do EXPORT_INCOME_STATEMENT)
// EXPORT_AGING         : counterpartyName, documentNumber, dueDate, daysOverdue, bucket, amountCents
// EXPORT_CASH_FORECAST : rowType, periodStart, periodEnd, inflowCents, outflowCents, netCents, projectedBalanceCents

// lib/pdf.ts
htmlToPdf(html, opts?: { margin?, landscape?: boolean, footerTemplate?: string, timeoutMs?: number })

// Tetos num arquivo só (models/exportLimits.ts, nasce no PR-3)
PDF_MAX_ROWS = 5_000 · PDF_TIMEOUT_MS = 60_000 · SHEET_MAX_ROWS = 200_000 · SHEET_TIMEOUT_MS = 120_000
// No ExportJobRunner (PR-2): QUEUE_MAX_WAITING = 4
```

## Como o PDF é medido (script `measurePdfReportsCli`, Chromium real)

Teste em jsdom ou de texto não vê página cortada (H10; caso real: DANFE do #922, 102 testes verdes com o código de barras
cortado). O script usa o `puppeteer` do `node_modules`, sem boneco, e para cada modelo × cenário confere:

1. **Antes de imprimir**, na página: toda célula com `scrollWidth <= clientWidth`; largura da tabela ≤ largura útil da folha;
   nenhum elemento com dado sob `overflow: hidden`.
2. **Depois de imprimir**, no PDF, com o `pdf-parse` que já é dependência: total de folhas = o "N" do rodapé; cada linha
   leva um marcador único e aparece **uma vez**, com o marcador e o valor na **mesma folha**; nenhuma linha de entrada falta.
3. **Tempo e memória:** segundos e pico de memória do processo no cenário de 5 000 linhas.

Regra do teto: se 5 000 linhas não passam em 60 s, baixe `PDF_MAX_ROWS` para o maior de 2 500 ou 1 000 que passe, grave o
número medido no PR e ajuste o critério 9. Não suba o tempo.

## Testes-guarda que falhariam hoje

- Critério 6 (job `FAILED` volta a `EXPORTED`), 11 (balanço `INVALID` exporta), 14 (chave desconhecida aceita).
- `exportAndDownload` com o POST devolvendo `PROCESSING` tenta baixar na hora e recebe 404 (H1).
- Cada um dos 4 tipos novos e `format: 'pdf'`: `400` hoje.

## Fases

| Fase | PR | Itens | O que a revisão da noite deve conseguir provar | Comando | Invariantes que não podem quebrar | Handoff |
|---|---|---|---|---|---|---|
| A | PR-1 | 1.1–1.5 | Com o servidor de hoje a exportação segue igual; com um POST que devolve `PROCESSING`, a tela espera e baixa | `cd my-app && npx vitest run features/accounting/components/__tests__/ImportExportPanel.test.tsx lib/services/__tests__` | Modelo de importação continua baixando; nenhuma consulta fica viva depois de sair da tela | fecha ao abrir o PR |
| B | PR-2 | 2.1–2.7 | O POST volta em `PROCESSING`; o arquivo existe antes do `EXPORTED`; `FAILED` nunca volta a `EXPORTED`; permissão e parâmetro recusam antes de criar job | `cd server && npx jest src/features/accounting/services/__tests__/DataExchangeExportService.test.ts src/features/accounting/services/__tests__/ExportJobRunner.test.ts --selectProjects unit` e a integração da rota com `--runInBand` | SPED, Reinf e pacote do contador não mudam; auditoria na mesma transação do `EXPORTED`; nenhum `prisma.*` no serviço | sessão nova para o PR-3 |
| C | PR-3 | 3.1–3.6 | Job de relatório preso some no reinício; retificação de ECD e ECF nunca trava; tetos recusam antes de serializar; arquivo igual ao de antes; os números de carga | `npx jest src/lib/__tests__/spreadsheet --selectProjects unit` e `npx ts-node -r tsconfig-paths/register src/jobs/measureExportLoadCli.ts` | CSV com BOM e defesa contra fórmula iguais a hoje; importação não muda; ECD, ECF e Reinf só são tocados pela varredura | sessão nova |
| D | PR-4 | 4.1–4.8 | Arquivo = tela nos 4 tipos; permissão por relatório; `INVALID` recusa | `npx jest src/features/accounting/dtos/__tests__ src/features/accounting/services/__tests__/DataExchangeExportService.test.ts --selectProjects unit` e a integração "arquivo = tela" | Os 4 tipos antigos geram o mesmo arquivo; `DELIVERABLE_EXPORT_KINDS` intacto | sessão nova |
| E | PR-5 | 5.1–5.7 | PDF de balancete e razão sem corte em todos os cenários; recibo e DANFE iguais; teto e tempo recusam | `npx ts-node -r tsconfig-paths/register src/jobs/measurePdfReportsCli.ts` (saída 0) e `npx jest src/lib/__tests__/pdf.test.ts --selectProjects unit` | Um Chromium só; uma página por vez; dinheiro sem `number` | sessão nova |
| F | PR-6 | 6.1–6.5 | Os 3 demonstrativos sem corte; aviso de `WARNING` impresso; totais do PDF = totais da tela | o script de E, cenários novos | idem E | sessão nova |
| G | PR-7 | 7.1–7.4 | Diário, vencidos e caixa projetado sem corte; lançamento não quebra entre folhas | o script de E, cenários novos | idem E | sessão nova |
| H | PR-8 | 8.1–8.4 | Botão nas 8 telas; exporta o que está na tela; teclado; 375 px; pt e en | `cd my-app && npx vitest run features/accounting/components/__tests__` e o script Playwright contra o build de produção | Nenhuma tela de relatório muda o que mostra; sem namespace novo de i18n | fecha o nó |

### Fichas prontas (uma por PR)

Comum a todas: **Destino** `main` · **Aprovação** revisor (`classe-risco`: vermelho, `revisor: obrigatório`, serviço e tela
contábil) · **Se der errado** `git revert <sha do squash>`.

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado (além do revert) |
|---|---|---|---|---|---|---|
| PR-1 | `dev/export-relatorios-1-tela-espera` | PR-2 do BRIEF da sessão em cookie (`BE-INCR-FIX-AUTH-CONTA-19`) edita `dataExchange.service.ts:84,111,137`: quem entrar depois resolve o conflito mantendo as duas intenções | nenhuma | 8 arquivos, ~450 linhas | A aba de exportação mostra "Gerando…" e a lista de exportações recentes | nada a desfazer |
| PR-2 | `dev/export-relatorios-2-fora-do-pedido` | lacuna `e5db` (mesmo arquivo) | espera PR-1 | 15 arquivos, ~750 linhas | O POST passa a responder `202`. Tela e servidor sobem juntos; aba antiga aberta precisa recarregar | Migração aditiva: a coluna `failureCode` fica órfã, sem dano |
| PR-3 | `dev/export-relatorios-3-limites` | nenhuma | espera PR-2 | 13 arquivos, ~600 linhas | Job de relatório preso some no reinício; tetos valem | nada a desfazer |
| PR-4 | `dev/export-relatorios-4-tipos` | lacunas `e5db` e `cc8d` (este PR as fecha na exportação) | espera PR-3 | 10 arquivos, ~650 linhas, fora os gerados | 4 relatórios novos em CSV e planilha pela API (o botão chega no PR-8); balanço `INVALID` deixa de exportar | Jobs dos tipos novos ficam na lista; a tela mostra o tipo cru |
| PR-5 | `dev/export-relatorios-5-pdf-motor` | nenhuma | espera PR-4 | 13 arquivos, ~780 linhas | PDF de balancete e razão pela API | Jobs em PDF ficam na lista e baixam |
| PR-6 | `dev/export-relatorios-6-pdf-demonstrativos` | nenhuma | espera PR-5 | 8 arquivos, ~600 linhas | PDF de balanço, DRE e fluxo de caixa pela API | idem |
| PR-7 | `dev/export-relatorios-7-pdf-operacionais` | nenhuma | espera PR-6 | 8 arquivos, ~650 linhas | PDF de diário, vencidos e caixa projetado pela API | idem |
| PR-8 | `dev/export-relatorios-8-botoes` | nenhuma | espera PR-7 | 15 arquivos, ~700 linhas | Botão "Exportar" nas 8 telas | nada a desfazer |

## Forks

| Fork | Pergunta | Opções e custo de cada uma | Recomendação | Fonte | Status |
|---|---|---|---|---|---|
| **F-EX-1** | Por quanto tempo guardar o arquivo de relatório gerado? | **(a)** Para sempre, como hoje (H7). Custo: o disco de cada cliente cresce sem teto; com botão em 8 telas, cresce mais rápido; o tamanho por PDF só sai da medição do PR-5. **(b)** Apagar o arquivo, não a linha, 30 dias depois, só dos 8 relatórios e só se nenhum pacote do contador aponta para o job. Custo: uma tarefa interna a mais; quem quiser o arquivo de novo gera outro; o número pode mudar se houve lançamento retroativo. **(c)** Apagar em 7 dias. Custo: o mesmo de (b), com mais chance de o contador abrir o link e não achar | **(b)** | ERPNext apaga o relatório preparado em 14 dias por padrão, ajustável (`frappe/hooks.py:606`, `log_settings.py:85-95`, version-16 `1e59ebb`; conferido em 22/12). Os 30 dias daqui cobrem um fechamento mensal inteiro com o contador. Odoo: não consultado nesta sessão. Apagar dado é decisão do dono | **RATIFICADO: (a)**, dono, 22/12/2026: "Guardar para sempre" (`D-2026-12-22-RESPOSTAS-DOS-BRIEFS`), contra a recomendação · caixa: `L-20261222-165711-6503` |
| **F-EX-2** (só abre se 3.5 reprovar) | A lista passou de 500 ms durante a geração, mesmo cedendo a vez a cada 1 000 linhas. O que fazer? | **(a)** Baixar o teto de linhas até o número que passa. Custo: razão de um ano de uma conta grande sai em mais de um arquivo. **(b)** Gerar numa thread separada do mesmo processo. Custo: segunda conexão ao banco e mais uma peça para vigiar; não reabre o T11. **(c)** Fila externa. Custo: reabre o T11 por ADR e põe um componente novo em cada instância | **(a)** | destino §14, linha 16; `docs/plano/destino/05-arquitetura-de-referencia.md:27-31` (T11) | **CONDICIONAL**: nenhum item depende dele hoje |

Os 8 PRs já estão escritos com (a), que é o comportamento de hoje: nada muda no checklist. Consequência a acompanhar: o
espaço em disco. O PR-5 grava o tamanho médio por PDF no corpo do PR; se um dia o disco apertar, apagar volta como
pergunta ao dono, com esse número.

## Destino do dado que já existe e como reverter

- Jobs antigos seguem válidos: tipos e formato são aditivos; `failureCode` é `null` neles.
- Reverter o PR-2 volta o POST a `201` síncrono. A coluna fica órfã e nenhum dado se perde.
- Jobs dos 4 tipos novos e em PDF ficam na tabela depois de um revert. A lista os mostra com o tipo cru; o download funciona.
- Nada aqui escreve no razão.

## Pendente de validação externa

| Item | Por quê | Com quem |
|---|---|---|
| Números de carga na máquina do deploy | O destino §14 pede a medição "na máquina do deploy". O PR traz a medição local | Engenheiro DevOps, no ensaio do build |
| O banco aceita "relatório gerencial" sem assinatura do contador? | Depende de cada banco; o sistema não assina | dono, com o contador |
| Livro Diário e Razão como livro oficial | Sem norma lida (`L-20261222-152450-9021`) | pesquisa legal própria |

## Insumos ausentes

- De onde vêm a razão social e o CNPJ do cabeçalho do PDF: não li. O implementador usa a mesma fonte do DANFE ou do recibo
  (`DanfeService.ts`, `ReceiptService.ts`) e cita o arquivo no PR. Sem fonte, o cabeçalho leva só o nome da unidade.
- Se o processo antigo para antes de o novo subir no deploy: não achei no `scripts/deploy/README.md` (item 3.1).
- Se já existe semeador de 50 000 lançamentos: não li (item 3.5).
- Como o `apiClient` da tela trata `202` e `409`: não li. O PR-1 confere antes de escrever `waitForJob`.
- Se o `resolveExtras` do pacote do contador aceita um job em PDF: não li até o fim (item 5.7).
- Tempo e memória reais do Chromium por folha: sai do PR-5.

## Achados fora de escopo

- `L-20261222-165710-adb5` — nenhum teste do CI abre o Chromium; leiaute de PDF só por script à mão.
- `L-20261222-165710-b2d4` — arquivo órfão quando o servidor cai entre o `saveFile` e a transação (caixa de expansão).
- `L-20261222-165710-85cd` — balancete comparativo sem exportação (caixa de expansão).
- `L-20261222-165711-6503` — F-EX-1, respondido: guardar para sempre.

## Fora de escopo

- Livro Diário e Razão com termo de abertura e encerramento (livro oficial).
- Balancete comparativo, tie-out e relatórios do construtor do CRM.
- Consolidado de várias unidades num arquivo só.
- Exportação por funcionário: a família `accounting` segue "só dono" (PRE-ADR, escolha 10).
- Envio do arquivo por e-mail e relatório agendado (`ALERTAS-ASSINATURAS`).
- Apagar arquivos antigos (F-EX-1) e o arquivo órfão (`b2d4`).
- Geração fora do pedido para ECD, ECF e Reinf: têm serviço próprio e não mudam. Só a varredura toca neles, como hoje, e passa a
  gravar o motivo (2.6).
- Os 4 tipos novos na lista da aba de importar e exportar (escolha 18).
- PDF em inglês; PowerPoint.
- Pôr os 4 tipos novos no pacote do contador.
- Medição de PDF como passo do CI (`adb5`).

## Dependências de merge

- PR-1 · antes · do PR-2 · se inverter, a aba de exportação tenta baixar um job sem arquivo e mostra 404.
- PR-2 → PR-3 → PR-4 → PR-5 → PR-6 → PR-7 · antes, nesta ordem · todos editam `DataExchangeExportService.ts`; fora de ordem, conflito no mesmo `switch`.
- PR-5 · antes · do PR-6 e do PR-7 · os modelos usam a casca e o script do PR-5.
- PR-7 · antes · do PR-8 · o botão ofereceria PDF de relatório que responde `400`.
- PRE-ADR-ENTREGA na `main` · antes · de qualquer PR deste BRIEF, inclusive o de documento.
- BRIEF da sessão em cookie, PR-2 · qualquer ordem · com o PR-1 daqui; conflito de texto em `dataExchange.service.ts`, sem dependência de comportamento.

## Write-set

| PR | Arquivos |
|---|---|
| PR-1 | `my-app/lib/services/dataExchange.service.ts`, `my-app/features/accounting/components/ImportExportPanel.tsx`, `my-app/features/accounting/components/RecentExportsList.tsx` (novo), testes dos três, `my-app/public/locales/{pt,en}/accounting.json` |
| PR-2 | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/accounting/models/DataExchange.model.ts`, `.../repositories/{IDataExchangeRepository,DataExchangeRepository}.ts`, `.../services/{ExportJobRunner (novo),DataExchangeExportService,dataExchangeMappers}.ts`, `server/src/controllers/dataExchangeController.ts`, `server/src/routes/docs/accounting.data-exchange.paths.ts`, `server/src/lib/factory.ts`, testes |
| PR-3 | `server/src/server.ts`, `server/src/lib/spreadsheet.ts`, `.../models/exportLimits.ts` (novo), `.../repositories/{IDataExchangeRepository,DataExchangeRepository}.ts`, `.../services/{DataExchangeExportService,ExportJobRunner}.ts`, `server/src/jobs/measureExportLoadCli.ts` (novo), testes |
| PR-4 | `.../dtos/DataExchangeDto.ts`, `.../models/DataExchange.model.ts`, `.../services/DataExchangeExportService.ts`, `server/src/lib/factory.ts`, `server/src/routes/docs/accounting.data-exchange.paths.ts`, testes; gerados: `__dto-shapes__.json`, `my-app/types/contracts/accounting/DataExchangeDto.gen.ts`, `server/public/openapi.json` |
| PR-5 | `server/src/lib/pdf.ts`, `server/src/lib/reportPdfHtml/{layout,money,trialBalance,ledger}.ts` (novos), `.../dtos/DataExchangeDto.ts`, `.../services/DataExchangeExportService.ts`, `server/src/jobs/measurePdfReportsCli.ts` (novo), testes; gerados como no PR-4 |
| PR-6 | `server/src/lib/reportPdfHtml/{balanceSheet,incomeStatement,cashFlow}.ts` (novos), `.../services/DataExchangeExportService.ts`, `server/src/jobs/measurePdfReportsCli.ts`, testes |
| PR-7 | `server/src/lib/reportPdfHtml/{dailyJournal,aging,cashForecast}.ts` (novos), `.../services/DataExchangeExportService.ts`, `server/src/jobs/measurePdfReportsCli.ts`, testes |
| PR-8 | `my-app/features/accounting/components/ReportExportMenu.tsx` (novo), `my-app/features/accounting/AccountingView.tsx`, `.../components/{LedgerPanel,BalanceSheetPanel,IncomeStatementPanel,DFCPanel,DailyJournalPanel,AgingPanel,CashForecastPanel}.tsx`, `my-app/lib/services/dataExchange.service.ts`, `my-app/public/locales/{pt,en}/accounting.json`, testes |

**Registros (choke points):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/public/openapi.json`,
`server/src/features/accounting/dtos/__tests__/__dto-shapes__.json`.

**Gates que o diff aciona:** snapshot de DTO (PR-4, PR-5), paridade pt/en (PR-1, PR-8), `npm run check:arch` (serviço novo
sem `prisma.*`), `tsc` nos dois lados. **Não** aciona: allowlist do `auditCanonical.ts` (nenhum evento novo), contagem de rotas
do OpenAPI (nenhuma rota nova), inventário do `tenantMemberGate` (nenhuma família nova).

## Caso adversarial e checagem (OPS-001)

- **Adversarial tentado:** "a tela já espera o job, então basta mudar o servidor" (o PRE-ADR §4.3 deixava em aberto). Lido:
  `exportAndDownload` baixa na hora (H1). Mudar o servidor primeiro quebraria a aba de exportação. Por isso o PR-1 é da tela.
- **Segundo:** "a varredura de 10 min protege a fila". Lido: o fecho não confere o estado (H6); job varrido voltaria a
  `EXPORTED` com a tela já mostrando falha. Por isso 2.2.
- **Terceiro (achado da revisão do PR #1765):** "todo job de exportação preso vira `FAILED` no reinício". Lido: a mesma tabela guarda a
  ECD que substitui outra, e o `FAILED` sem zerar `supersedesJobId` trava o original (H19). Por isso 3.1 tem lista de tipos e critério 21.
- **Checagem que teria falhado:** busca por quem apaga artefato (`deleteFile(`, depois `unlink|rmSync|retention|purge|expires`):
  se houvesse limpeza, F-EX-1 não existiria. Não há (H7).

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-EXPORT-RELATORIOS-brief.md` (nó EXPORT-RELATORIOS), PR-1 a PR-8, com F-EX-1 em (a).
