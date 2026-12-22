---
id: "E1-DEVOLUCAO"
tipo: "plataforma"
dominio: "contabil"
titulo: "Devolução e cancelamento de venda: estoque, custo e pacote usado em parte (o que sobrou do E-1 do GAP-MAP)"
estado: "planned"
estado_detalhe: "22/12: forks F-E1D-1 a 9 ratificados e BRIEF completo, cortado em 5 PRs. Falta o `executa` do dono. F-E1D-10 (consumo pago com saldo de pacote) e F-E1D-11 (pacote não pago e usado em parte) PENDENTES, não travam; o ponto 1 do §3 (liquidação fica na devolução paga) é leitura da sessão, a confirmar no executa"
depende_de: ["[[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]]", "[[D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e, no 2º questionário (#1736), F-E1D-2 a 9: \"Aceitar as 8 (Recomendado)\". Cobre só documento: esta nota, a decisão e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "regra 1 não casa (F-E1D-1..9 ratificados; F-E1D-10 fica fora do checklist); regra 2: lançamento novo (`sale.package.refund`), saldo de pacote e subrazão de estoque; revisor obrigatório (dinheiro)"
write_set: ["server/src/features/accounting/services/bridges/SaleReversalBridge.ts", "server/src/features/accounting/services/bridges/SaleReturnGuard.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/features/packages/services/**", "server/src/features/sales/**", "server/src/features/accounting/ports/AccountingSyncPort.ts", "server/src/features/accountingBinding/domain/archetypes/**", "server/src/features/accountingBinding/domain/fixtures/**", "server/src/features/accounting/services/TieOutDiagnosticService.ts", "server/src/features/accounting/repositories/IbsCbsPacoteRepository.ts", "server/src/features/accounting/repositories/IIbsCbsPacoteRepository.ts", "server/src/features/accounting/models/ibsCbsAntecipacao.ts", "server/src/features/dynamicTables/repositories/IDynamicTableRepository.ts", "server/src/features/dynamicTables/repositories/DynamicTableRepository.ts", "server/src/controllers/salesController.ts", "server/src/routes/sales.ts", "server/src/routes/docs/sales.paths.ts", "server/src/__tests__/saleReturn.reversalGaps.integration.test.ts", "server/src/__tests__/saleCancellation.reversalGaps.integration.test.ts", "my-app/features/dashboard/category-views/finance/components/sales/**", "my-app/features/dashboard/category-views/finance/hooks/sales/useSalesData.ts", "my-app/lib/services/sales.service.ts", "my-app/public/locales/pt/finance_view.json", "my-app/public/locales/en/finance_view.json"]
registros: ["server/public/openapi.json", "server/src/__tests__/openapi-paths.test.ts", "server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts", "my-app/types/contracts/sales/SalesCancellationDto.gen.ts"]
---
# E1-DEVOLUCAO — devolver ou cancelar uma venda sem deixar número errado

**Estado:** `planned` — 22/12: forks F-E1D-1 a 9 ratificados e BRIEF completo, cortado em 5 PRs. Falta o `executa` do dono. F-E1D-10 (consumo pago com saldo de pacote) e F-E1D-11 (pacote não pago e usado em parte) PENDENTES, não travam; o ponto 1 do §3 (liquidação fica na devolução paga) é leitura da sessão, a confirmar no executa  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota, a decisão e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]]; [[D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO]]  
**Desbloqueia:** o nó `ESTORNO-PAGAMENTO` (#1735) usa o crédito que a devolução deixa em `1.1.2.01`  
**PRs:** —  

Origem: linha E-1 e linha CMV do Nível 5 de `docs/operating-manual/GAP-MAP.md`. O PR #849 corrigiu só o cancelamento
de pacote não usado e o custo no cancelamento. Vizinhos: [[PACOTE-VALIDADE]] (guarda 9.2), [[X14]] e [[X14-CAIXA]]
(subrazão fiscal e recebimento), [[FE-INCR-VENDA-PACOTE]] (tela da venda).

## Docs

- [`docs/accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md`](../../accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md) — BRIEF: forks, fatos com `arquivo:linha` de 22/12, checklist de 25 itens, contratos, aceite, tela, corte em 5 PRs com ficha e `write_set`, frase de `executa`
- [`docs/accounting/PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md`](../../accounting/PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md) — a pergunta do ISS
- [`pesquisas-legais/e1-devolucao-pacote/relatorio.md`](../../../pesquisas-legais/e1-devolucao-pacote/relatorio.md) — dossiê legal

## O que é

Hoje a devolução de produto deixa o custo no resultado e o estoque contábil errado. A devolução de pacote lança uma
redução de receita que nunca existiu e o cliente fica com o saldo. Pacote usado em parte não tem saída. O nó corrige
os três e faz o reprocessamento reparar as vendas antigas.

## Forks

| Fork | Estado |
|---|---|
| F-E1D-1 | ratificado em 28/11 — [[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]] |
| F-E1D-2 a 9 | ratificados em 22/12 — [[D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO]] |
| F-E1D-10 | **PENDENTE**: devolver consumo pago com saldo de pacote devolve o saldo? (BRIEF §8; L-20261222-123805-be45) |

| F-E1D-11 | **PENDENTE**: pacote não pago e usado em parte, cancelado ou devolvido: como receber o que foi usado? (BRIEF §8) |

## Fronteira

O nó para em `1.1.2.01`. Reembolso, crédito em `2.1.1.02` e a escolha entre os dois (F-VR-9) são do nó
`ESTORNO-PAGAMENTO` (#1735).

## Ordem com as lacunas vizinhas

`b00c` e `a5c1`: independentes. `5933` e `0e91`: de preferência antes do PR-2. `7c91`: não ao mesmo tempo que o PR-3.
Detalhe no BRIEF §13.
