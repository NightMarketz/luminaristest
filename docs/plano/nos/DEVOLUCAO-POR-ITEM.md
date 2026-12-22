---
id: "DEVOLUCAO-POR-ITEM"
tipo: "plataforma"
dominio: "financeiro"
titulo: "Devolução por item: devolver parte da venda, em uma ou várias vezes, com receita, custo, estoque, parcelas e crédito proporcionais, e a troca de 1 item no balcão"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito, 6 PRs, 32 critérios (branch `dev/brief-devolucao-item`, sem PR: espera os BRIEFs da VENDA-MISTA, da VENDA-BALCAO e do PAGAMENTO-MISTO entrarem). Um fork pendente (F-DI-1, chave de origem do lançamento; recomendada a opção a). Três perguntas ao contador, que não travam. Sem executa, sem código"
depende_de: ["[[PAGAMENTO-MISTO]]", "[[VENDA-MISTA]]", "[[VENDA-BALCAO]]", "[[VENDA-PARCELADA]]"]
autorizacao: "dono, chat, 2026-12-22, 13º questionário, sobre o fork F-VB-1 e a lacuna L-20261222-123806-6f79: \"Sim, num BRIEF próprio (Recomendado)\" (\"O balcão sai primeiro, com troca só da venda inteira, e a troca de 1 item passa a valer quando a devolução por item ficar pronta.\"). Cobre esta nota e o BRIEF. Não cobre código"
perfil_previsto: "opus-medio"
perfil_evidencia: "PR-0 a PR-4 mexem em razão, estoque contábil, subrazão do Simples, título e crédito do cliente (dinheiro e lei): opus-medio e revisor obrigatório. PR-5 é tela (Sonnet). Duas migrações aditivas e um tipo de lançamento novo (sale.return.cogs)"
write_set: ["server/prisma/migrations/**", "server/src/lib/saleReturnMath.ts", "server/src/lib/saleReturnReceiptHtml.ts", "server/src/lib/saleReceiptHtml.ts", "server/src/features/sales/dtos/SaleReturnDto.ts", "server/src/features/sales/dtos/SaleExchangeDto.ts", "server/src/features/sales/services/SaleReturnService.ts", "server/src/features/sales/services/SalesCancellationService.ts", "server/src/features/sales/services/SalePaymentService.ts", "server/src/features/sales/services/RegisterPaymentService.ts", "server/src/features/sales/services/CustomerCreditService.ts", "server/src/features/sales/services/SaleExchangeService.ts", "server/src/features/sales/repositories/SaleReturnRepository.ts", "server/src/features/sales/repositories/SaleExchangeRepository.ts", "server/src/features/sales/policies/SaleReturnPolicy.ts", "server/src/features/dynamicTables/domain/presets/fields/number/NumberPresets.ts", "server/src/features/dynamicTables/domain/presets/modules/finance/SalesItems*.ts", "server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts", "server/src/features/dynamicTables/rules/plugins/sales/**", "server/src/features/accounting/ports/AccountingSyncPort.ts", "server/src/features/accounting/public/**", "server/src/features/accounting/domain/mappers/SaleReturnCogsMapper.ts", "server/src/features/accounting/services/bridges/SaleReversalBridge.ts", "server/src/features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge.ts", "server/src/features/accounting/services/InventoryService.ts", "server/src/features/accounting/services/ReceitaFiscalService.ts", "server/src/features/accounting/services/SimplesApuracaoService.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/FiscalDocumentEmissionService.ts", "server/src/features/accounting/services/SaleFiscalCoverageService.ts", "server/src/features/accounting/services/TieOutDiagnosticService.ts", "server/src/features/accounting/models/simplesCaixa.ts", "server/src/features/accounting/repositories/**", "server/src/features/accountingBinding/domain/archetypes/**", "server/src/features/accountingBinding/domain/fixtures/**", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/routes/sales.ts", "server/src/controllers/salesController.ts", "my-app/features/dashboard/category-views/finance/components/sales/**", "my-app/features/dashboard/category-views/finance/services/FinanceService.ts", "my-app/features/dashboard/category-views/finance/hooks/sales/**", "my-app/public/locales/pt/finance_view.json", "my-app/public/locales/en/finance_view.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/docs/sales.paths.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts"]
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
---
# DEVOLUCAO-POR-ITEM — devolver parte da venda

**Estado:** `planned` — 22/12: BRIEF escrito, 6 PRs. Um fork pendente (F-DI-1). Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026, 13º questionário: "Sim, num BRIEF próprio (Recomendado)". Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[PAGAMENTO-MISTO]] (trava de soma da venda e crédito do cliente); [[VENDA-MISTA]] (venda com produto e serviço); [[VENDA-BALCAO]] (troca); [[VENDA-PARCELADA]] (baixa do título); devolução de produto com estoque e custo (`E1-DEVOLUCAO`, PR #1737)  
**PRs:** —  
**Desbloqueia:** a troca de 1 item no balcão (PR-4 deste nó); o ticket médio com devolução de parte (`INDICADORES-CUSTOM`, branch `dev/brief-indicadores`)  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacuna `L-20261222-123806-6f79` · fork F-VB-1 da [[VENDA-BALCAO]]

## O que é

Hoje a devolução é sempre da venda inteira: o pedido só leva a venda e o motivo, e o lançamento sai pelo total. Quem
devolve 1 de 3 produtos precisa devolver tudo e vender de novo.

O nó entrega a devolução por item e por quantidade. Cada devolução é um registro próprio, com o valor de cada linha
gravado. O valor da parte já traz o desconto do item e a parte do desconto do total, e o centavo que sobra fica na
última devolução. A receita, o custo, o estoque (físico e contábil) e a subrazão do Simples saem só daquela parte. Na
venda a prazo, o valor abate a parcela que vence primeiro. Na venda paga, o que passa do devido fica à escolha do
operador: crédito ou reembolso. Na venda mista, devolver o produto não toca o serviço nem a nota de serviço.

Dá para devolver em várias vezes. Quando tudo voltou, a venda vira devolvida. Cancelar depois de devolver parte é
recusado. Venda paga com saldo de pacote e venda com pacote continuam só inteiras, pela regra da devolução de pacote.
Produto avariado fica de fora (lacuna `L-20261222-123806-62c1`).

## Docs

- [`BE-INCR-DEVOLUCAO-POR-ITEM-brief.md`](../../accounting/BE-INCR-DEVOLUCAO-POR-ITEM-brief.md) — 32 critérios, 6 PRs, servidor e tela
- Dossiê legal: [`devolucao-por-item`](../../../pesquisas-legais/devolucao-por-item/relatorio.md) (CDC, arts. 18 e 49; Res. CGSN 140/2018, art. 17; RICMS/SP, art. 452; Portaria SRE 41/2023, Anexo IV)
- Regra de produto: [[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]] (uma consulta, duas partes, §8.2 do BRIEF)
- Vizinhos fora da `main`: devolução de produto (#1737), devolução de pacote (`dev/brief-devolucao-pacote`), estorno (`dev/brief-estorno-pagamento`), comissão (`dev/brief-comissao`), repasse (`dev/brief-repasse-parceiro`), indicadores (`dev/brief-indicadores`). O §14 do BRIEF lista o que muda em cada um

## Pendências (dono)

- O `executa` (frase no §17 do BRIEF).
- **F-DI-1:** como identificar o lançamento de cada devolução, se hoje cabe um por venda. Recomendado: (a) o mesmo
  tipo de lançamento, com o id da devolução, e um leitor único que acha a venda.

## Pendências (contador)

- **P-DI-1:** salão do Simples tem de emitir NF-e de entrada do produto devolvido, mesmo sem crédito? Não trava.
- **P-DI-2:** serviço desfeito por item com NFS-e viva: dedução no Simples e no ISS. Não trava.
- **P-DI-3:** produto com substituição tributária ou monofásico devolvido em parte. Não trava.
