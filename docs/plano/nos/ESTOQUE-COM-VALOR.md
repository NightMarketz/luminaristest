---
id: "ESTOQUE-COM-VALOR"
tipo: "plataforma"
dominio: "contabil"
titulo: "Estoque com valor fora da compra: carga inicial, valoração, contagem e perda, com lançamento"
estado: "inflight"
estado_detalhe: "23/12: ADR ratificado e executa do dono para PR-1 a PR-6 (com o PR-3b). PR-7 e PR-8 (contagem, perda e uso interno) esperam o contador e pedem executa próprio"
depende_de: []
autorizacao: "dono, chat, 2026-12-23: \"Aprovo os dois\", em resposta a \"Aprova a decisão do ajuste de estoque e o código dela, sem merge?\" — ratifica o ADR-INCR-INVENTORY-AJUSTE e é o executa do BRIEF BE-INCR-ESTOQUE-COM-VALOR, PR-1 a PR-6 com o PR-3b, sem merge. BRIEF e ADR escritos sob a autorização de 22/12 (D-2026-12-22-LIDER-DE-MERCADO)"
perfil_previsto: "opus-medio"
perfil_evidencia: "valor de estoque, lançamento, migration e plano de contas (Opus e revisor obrigatório); telas (PR-4) em Sonnet"
write_set: ["server/src/features/accounting/services/InventoryService.ts", "server/src/features/accounting/services/IInventoryService.ts", "server/src/features/accounting/repositories/InventoryRepository.ts", "server/src/features/accounting/repositories/IInventoryRepository.ts", "server/src/features/accounting/dtos/ReconcilePendingDto.ts", "server/src/features/accounting/dtos/InventoryDto.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/controllers/inventoryController.ts", "server/prisma/migrations/*_stock_adjustment/**", "server/src/features/accounting/models/StockAdjustment.model.ts", "server/src/features/accounting/dtos/StockAdjustmentDto.ts", "server/src/features/accounting/repositories/StockAdjustmentRepository.ts", "server/src/features/accounting/services/StockAdjustmentService.ts", "server/src/features/accounting/domain/mappers/StockAdjustmentMapper.ts", "server/src/features/accounting/services/PhysicalStockSync.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/routes/docs/accounting.inventory.paths.ts", "server/src/features/accounting/services/OpeningOverlapService.ts", "server/src/features/accounting/services/DataExchangeImportService.ts", "my-app/features/dashboard/category-views/inventory/**", "my-app/lib/services/inventory.service.ts", "my-app/public/locales/pt/inventory_view.json", "my-app/public/locales/en/inventory_view.json", "server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts", "my-app/features/dev/seed/modules/SeedInventory.ts"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/accounting.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/features/dynamicTables/rules/RuleRegistry.ts"]
ancora_sdd: "—"
atualizado: "2026-12-23"
prs: ["#1815"]
---
# ESTOQUE-COM-VALOR — dar valor ao estoque que não veio pela compra

**Estado:** `inflight` — 23/12: ADR ratificado e executa do dono para PR-1 a PR-6 (com o PR-3b). PR-7 e PR-8 (contagem, perda e uso interno) esperam o contador e pedem executa próprio  
**Autorização:** dono, chat, 23/12/2026: "Aprovo os dois", em resposta a "Aprova a decisão do ajuste de estoque e o código dela, sem merge?". Sem merge.  
**Depende de:** —  
**PRs:** #1815  
**Desbloqueia:** estoque por planilha ([[BE-INCR-IMPORTACAO-PLANILHA]], §13) e o tie-out de quem não compra pelo Contas a Pagar  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacunas `L-20261222-123505-404d`, `L-20261222-123506-31a3` e `L-20261222-133815-eeeb`

## O que é
Hoje só a compra pelo Contas a Pagar dá valor ao estoque. Quem carrega a prateleira por movimentação manual vende sem
custo, e não há tela que conserte. O nó cria um documento de ajuste com quantidade e custo, que lança contra uma conta
provisória de abertura, compensa sozinho o balanço de abertura que já trouxe (ou vier a trazer) o estoque e resolve as
vendas paradas sem custo. Entrada manual de produto de venda deixa de existir.

## Docs
- [`BE-INCR-ESTOQUE-COM-VALOR-brief.md`](../../accounting/BE-INCR-ESTOQUE-COM-VALOR-brief.md) — 30 itens, 9 PRs
- [`ADR-INCR-INVENTORY-AJUSTE.md`](../../adr/ADR-INCR-INVENTORY-AJUSTE.md) — Accepted em 23/12/2026
- Dossiê legal: [`estoque-inicial-perda-consumo`](../../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md)

## Decisões do dono
- **F-EV-1:** "Lançar no estoque (Recomendado)". **F-EV-6:** "Barrar entrada e saída (Recomendado)".
- **F-EV-7:** "Compensar sozinho (Recomendado)". **F-EV-8:** conta provisória própria ("Aceitar as 8 (Recomendado)").

## Pendências
- **Contador:** nome e natureza da conta provisória (não segura o código) e as contas de perda, furto, falta, sobra e uso interno (seguram PR-7 e PR-8).
