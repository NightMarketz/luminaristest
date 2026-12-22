---
id: "ORCAMENTO"
tipo: "plataforma"
dominio: "contabil"
titulo: "Orçamento por conta de resultado, valor de dimensão e mês, com versão, e o relatório orçado × realizado; não bloqueia nada"
estado: "planned"
estado_detalhe: "22/12: BRIEF `BE-INCR-ORCAMENTO` escrito (8 PRs, 29 critérios). Sem `executa`, sem código. F-OR-1 decidido por delegação do dono: (a) meses passados mudam, com a lista na tela e no evento. O realizado lê `LEDGER_STATUSES`, não só `Posted` e `Reconciled`"
depende_de: ["[[D-2026-12-22-GERENCIAL-FORKS]]","[[CONT-07]]","[[CONT-08]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731); forks F-GE-1..3 decididos no mesmo dia (D-2026-12-22-GERENCIAL-FORKS). Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/accounting/dtos/BudgetDto.ts","server/src/features/accounting/domain/budget/**","server/src/features/accounting/models/Budget.model.ts","server/src/features/accounting/repositories/*Budget*Repository.ts","server/src/features/accounting/repositories/PostingRepository.ts","server/src/features/accounting/repositories/IPostingRepository.ts","server/src/features/accounting/services/Budget*Service.ts","server/src/features/accounting/services/budgetImportValidator.ts","server/src/features/accounting/services/DataExchangeImportService.ts","server/src/features/accounting/services/DataExchangeExportService.ts","server/src/features/accounting/models/DataExchange.model.ts","server/src/features/accounting/dtos/DataExchangeDto.ts","server/src/controllers/budgetController.ts","server/src/routes/docs/accounting.budgets.paths.ts","server/src/jobs/measureBudgetVarianceCli.ts","server/src/jobs/measurePdfReportsCli.ts","server/src/lib/reportPdfHtml/**","server/prisma/migrations/**","my-app/lib/services/budgets.service.ts","my-app/features/accounting/components/budget/**","my-app/features/accounting/components/ImportExportPanel.tsx","my-app/features/accounting/lib/parseCents.ts","my-app/features/accounting/AccountingView.tsx","my-app/public/locales/pt/accounting.json","my-app/public/locales/en/accounting.json","my-app/types/contracts/accounting/BudgetDto.gen.ts", "server/src/features/accounting/domain/splitByLargestRemainder.ts"]
registros: ["server/prisma/schema.prisma","server/src/lib/factory.ts","server/src/routes/accounting.ts","server/src/routes/docs/**","server/src/features/accounting/policies/AccountingPolicy.ts","server/src/features/accounting/domain/audit/auditCanonical.ts","server/public/openapi.json"]
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF: OR-PR-0 a 3 e 6 leem o razão, trazem migration ou gravam em lote (revisor obrigatório); OR-PR-4, 5 e 7 são tela e arquivo (sonnet-medio)"
---
# ORCAMENTO — orçado × realizado

**Estado:** `planned` — 22/12: BRIEF escrito (8 PRs, 29 critérios). Sem `executa`, sem código. F-OR-1 → (a), por delegação do dono.  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-GERENCIAL-FORKS]], [[CONT-07]], [[CONT-08]]; o OR-PR-6 espera o PR-1 de [[BE-INCR-IMPORTACAO-PLANILHA]]; o OR-PR-7 espera os PR-4, PR-5 e PR-8 do nó `EXPORT-RELATORIOS` (branch `dev/brief-export-relatorios`).  
**Desbloqueia:** o R4 do [[RATEIO-DIMENSOES]] e o B2 do [[RB-CONTABIL]] (reusam a consulta do OR-PR-3).  
**PRs:** —  
**Régua:** linha 23 de [`REGUA-32-2026-12`](../../mercado/REGUA-32-2026-12.md).

## Docs

- [`BE-INCR-ORCAMENTO-brief.md`](../../accounting/BE-INCR-ORCAMENTO-brief.md) — BRIEF 22/12, 8 PRs, servidor e tela
- [[D-2026-12-22-GERENCIAL-FORKS]] — a cédula, com as falas
- [`PRE-ADR-GERENCIAL`](../../adr/PRE-ADR-GERENCIAL.md) — desenho, consulta ao Odoo e ao ERPNext, corte

## O que é

Hoje não há orçamento (PRE-ADR G10). O nó cria `Budget` e `BudgetLine` em Prisma (Q6 (a)): conta folha de resultado ×
um eixo de dimensão (ou nenhum) × mês, em centavos. Um vigente e um rascunho por unidade e ano; revisar cria cópia e
aprovar a cópia aposenta a anterior. O realizado vem do razão, pela mesma lista de estados da DRE (`LEDGER_STATUSES`),
fora o encerramento. Não bloqueia nada.

## PRs do BRIEF

| PR | Entrega |
|---|---|
| OR-PR-0 | contrato: DTO e contas puras |
| OR-PR-1 | tabelas, repositório e serviço de rascunho |
| OR-PR-2 | aprovar, revisar, arquivar e as rotas |
| OR-PR-3 | **consulta que agrega no banco** por conta, valor e mês; orçado × realizado; medição do p95 |
| OR-PR-4 | tela do orçamento |
| OR-PR-5 | tela do orçado × realizado |
| OR-PR-6 | importar por planilha (tipo novo do `DataExchange` contábil) |
| OR-PR-7 | exportar o orçado × realizado em CSV, planilha e PDF |

## Fork pendente

**F-OR-1 → (a), decidido por delegação do dono** — numa revisão no meio do ano, os meses que já passaram podem mudar? Recomendada: (a) sim, com a lista dos
meses alterados na tela e no evento. A coordenação decide, por delegação do dono.

## O que o BRIEF corrigiu do PRE-ADR

1. Realizado lê `Posted`, `Reconciled` **e `Reversed`** (a constante dos relatórios). Só os dois primeiros contariam
   o estorno sozinho (lacuna `L-20261222-192509-0d92`).
2. "Um vigente" é chave única no banco (coluna `slot`), não só conferência na transação.
3. A distribuição do anual usa piso mais maior resto (`splitByLargestRemainder`, novo): `splitCents` dá parcela negativa em valor pequeno (`L-20261222-194043-fae2`).

## Fora deste nó

Bloquear compra ou pagamento; orçamento consolidado de várias unidades (`L-20261222-162326-d81c`); metas, placar e
cenário de caixa (`L-20261222-162326-a002`); o alerta de estouro e o indicador de orçamento (`L-20261222-192501-b74f`).
