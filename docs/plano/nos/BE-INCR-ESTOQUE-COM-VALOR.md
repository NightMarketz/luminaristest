---
id: "BE-INCR-ESTOQUE-COM-VALOR"
tipo: "plataforma"
dominio: "contabil"
titulo: "Estoque com valor: estoque inicial, contagem, perda e uso interno lançados, custo médio e margem na tela"
estado: "planned"
estado_detalhe: "22/12: BRIEF e ADR Proposed escritos. Seis forks PENDENTES (F-EV-1 a F-EV-6); três esperam o contador. Sem executa."
depende_de: []
autorizacao: "dono, chat, 2026-12-22 (questionário): \"Plano agora, código depois (Recomendado)\" e, na onda 1, \"Buscar defeitos e features importantes nos módulos de produto e vendas\" — cobre BRIEF e ADR Proposed; não cobre código"
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "forks F-EV-1 a F-EV-6 abertos; contrapartidas contábeis dependem do contador. Com os forks fechados: opus-medio (valoração de estoque e lançamento)"
write_set: ["server/src/features/accounting/services/InventoryService.ts", "server/src/features/accounting/services/StockAdjustmentService.ts", "server/src/features/accounting/repositories/StockAdjustmentRepository.ts", "server/src/features/accounting/repositories/InventoryRepository.ts", "server/src/features/accounting/dtos/StockAdjustmentDto.ts", "server/src/features/accounting/models/StockAdjustment.model.ts", "server/src/features/accounting/domain/mappers/StockAdjustmentMapper.ts", "server/src/features/accounting/services/PhysicalStockSync.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/features/dynamicTables/rules/plugins/StockMovementsApplyPlugin.ts", "server/src/controllers/accounting/inventoryController.ts", "my-app/features/dashboard/category-views/inventory/**", "my-app/lib/services/inventory.service.ts", "my-app/public/locales/pt/inventory_view.json", "my-app/public/locales/en/inventory_view.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/accounting.ts"]
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
---
# BE-INCR-ESTOQUE-COM-VALOR — estoque com valor fora da compra

**Estado:** `planned` — 22/12: BRIEF e ADR Proposed escritos. Seis forks PENDENTES (F-EV-1 a F-EV-6); três esperam o contador. Sem executa.  
**Autorização:** dono, chat, 2026-12-22 (questionário): "Plano agora, código depois (Recomendado)" e, na onda 1, "Buscar defeitos e features importantes nos módulos de produto e vendas" — cobre BRIEF e ADR Proposed; não cobre código  
**Depende de:** —  
**PRs:** —  
**Desbloqueia:** [[BE-INCR-IMPORTACAO-PLANILHA]] (só o PR de estoque por planilha)  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacunas `L-20261222-123505-404d` e `L-20261222-123506-31a3`

## O que é
Só a compra pelo Contas a Pagar dá valor ao estoque. Carga inicial ou ajuste manual sobe só o físico: a venda lança
receita e o custo falha. Perda e uso interno baixam o físico e a conta do estoque fica cheia. Este nó abre a porta que
faltava: um documento de ajuste que move subrazão, razão e físico juntos.

## Docs
- [`BE-INCR-ESTOQUE-COM-VALOR-brief.md`](../../accounting/BE-INCR-ESTOQUE-COM-VALOR-brief.md)
- [`ADR-INCR-INVENTORY-AJUSTE.md`](../../adr/ADR-INCR-INVENTORY-AJUSTE.md) (Proposed)
- [`ADR-INCR-INVENTORY-stock-subledger.md`](../../adr/ADR-INCR-INVENTORY-stock-subledger.md) (o que ele reabre)
- Dossiê legal: [`estoque-inicial-perda-consumo`](../../../pesquisas-legais/estoque-inicial-perda-consumo/relatorio.md)

## Pendências (dono)
- F-EV-1: contrapartida do estoque inicial. Recomendada (a): só subrazão quando o balanço de abertura já traz a conta.
- F-EV-2 e F-EV-3: contas de sobra, falta e perda. Dependem do contador.
- F-EV-4: venda com um produto sem valor. Recomendada (a): pendência que nomeia o produto.
- F-EV-5: quem aplica ajuste. Recomendada (a): quem já movimenta estoque, com auditoria.
- F-EV-6: onde barrar a entrada manual sem custo. Recomendada (a): na tela.
- Transferência entre unidades fica para nó próprio (BRIEF §9).
