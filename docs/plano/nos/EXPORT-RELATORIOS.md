---
id: "EXPORT-RELATORIOS"
tipo: "regua-f"
dominio: "contabil"
titulo: "Exportação de relatórios: diário, fluxo de caixa, vencidos e caixa projetado em CSV e planilha, PDF dos oito relatórios e geração fora do pedido"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (8 PRs em fila, 31 critérios). F-EX-1 respondido em 22/12: guardar o arquivo para sempre; F-EX-2 condicional. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-ENTREGA-FORKS]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Entrega | PRE-ADR novo\") e as respostas aos forks F-EN-1..5 nos 8º e 9º questionários (D-2026-12-22-ENTREGA-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["my-app/lib/services/dataExchange.service.ts", "my-app/features/accounting/components/ImportExportPanel.tsx", "my-app/features/accounting/components/RecentExportsList.tsx", "my-app/features/accounting/components/ReportExportMenu.tsx", "my-app/features/accounting/AccountingView.tsx", "my-app/features/accounting/components/LedgerPanel.tsx", "my-app/features/accounting/components/BalanceSheetPanel.tsx", "my-app/features/accounting/components/IncomeStatementPanel.tsx", "my-app/features/accounting/components/DFCPanel.tsx", "my-app/features/accounting/components/DailyJournalPanel.tsx", "my-app/features/accounting/components/AgingPanel.tsx", "my-app/features/accounting/components/CashForecastPanel.tsx", "my-app/public/locales/*/accounting.json", "my-app/types/contracts/accounting/DataExchangeDto.gen.ts", "server/prisma/migrations/**", "server/src/features/accounting/dtos/DataExchangeDto.ts", "server/src/features/accounting/models/DataExchange.model.ts", "server/src/features/accounting/models/exportLimits.ts", "server/src/features/accounting/repositories/IDataExchangeRepository.ts", "server/src/features/accounting/repositories/DataExchangeRepository.ts", "server/src/features/accounting/services/DataExchangeExportService.ts", "server/src/features/accounting/services/ExportJobRunner.ts", "server/src/features/accounting/services/dataExchangeMappers.ts", "server/src/controllers/dataExchangeController.ts", "server/src/routes/docs/accounting.data-exchange.paths.ts", "server/src/server.ts", "server/src/lib/pdf.ts", "server/src/lib/spreadsheet.ts", "server/src/lib/reportPdfHtml/**", "server/src/jobs/measureExportLoadCli.ts", "server/src/jobs/measurePdfReportsCli.ts"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/public/openapi.json", "server/src/features/accounting/dtos/__tests__/__dto-shapes__.json"]
perfil_previsto: "sonnet-medio"
perfil_evidencia: "BRIEF pronto: aditivo sobre o DataExchange, sem lançamento e sem cálculo fiscal; uma coluna nova (migração aditiva). Revisor obrigatório em todo PR (classe-risco: serviço e tela contábil). PDF medido no Chromium por script"
---
# EXPORT-RELATORIOS — o que falta exportar

**Estado:** `planned` — 22/12: BRIEF escrito (8 PRs em fila, 31 critérios). F-EX-1 respondido em 22/12: guardar o arquivo para sempre; F-EX-2 condicional. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-ENTREGA-FORKS]]  
**Desbloqueia:** [[ALERTAS-ASSINATURAS]] (o anexo do relatório agendado)  
**PRs:** —

## Docs

- [`PRE-ADR-ENTREGA`](../../adr/PRE-ADR-ENTREGA.md) — §1 (E3 a E9), §4 (desenho, tetos e relatório grande)
- [`BE-INCR-EXPORT-RELATORIOS-brief`](../../accounting/BE-INCR-EXPORT-RELATORIOS-brief.md) — checklist, 31 critérios, 8 PRs, forks F-EX-1 e F-EX-2

## O que é

CSV e planilha de balancete, razão, balanço e DRE **já existem** (`DataExchangeDto.ts:15-31`). Falta:

1. Diário, fluxo de caixa, vencidos e caixa projetado em CSV e planilha.
2. PDF dos oito relatórios, como "relatório gerencial".
3. Geração fora do pedido HTTP, uma geração de PDF por vez, tetos de linhas e de tempo.
4. Botão de exportar em cada tela de relatório.

Sem modelo novo: reusa o `DataExchangeJob`. Não usa e-mail e não depende de [[EMAIL-CONECTORES]].

## Fora

Livro Diário e Razão como livro oficial (`L-20261222-152450-9021`, sem norma lida). Consolidado de várias unidades.
Exportação por funcionário (hoje a família é "só dono").

## O que o BRIEF resolveu lendo o código

- As telas que exportam **não** esperam o job: pedem e baixam na hora (`dataExchange.service.ts:203-207`). Por isso o PR-1 é da tela.
- O arquivo gerado nunca é apagado. O dono decidiu manter assim (F-EX-1 a, "Guardar para sempre", 22/12).
- Job preso depois de reiniciar fica `PROCESSING` por até cerca de 15 min e vira `FAILED` sem motivo. O BRIEF grava o motivo e limpa no reinício.

## Em aberto, para a implementação

- Medir no Chromium real os tetos (5 000 linhas e 60 s por PDF) e, com 50 mil lançamentos, os números do destino §14.
- Acompanhar o disco: o PR-5 mede o tamanho por PDF.
