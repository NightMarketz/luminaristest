---
id: "VENDA-BALCAO"
tipo: "plataforma"
dominio: "financeiro"
titulo: "Venda de balcão de uso diário: rascunho editável, orçamento que vira venda, desconto por item, comprovante, troca, leitor de código de barras, busca de cliente e atalhos"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito, 7 PRs (branch `dev/brief-venda-balcao`, sem PR: espera o BRIEF do PAGAMENTO-MISTO entrar). Fork F-VB-1 (troca de parte dos itens) PENDENTE e segura só o PR da troca. Sem executa, sem código"
depende_de: ["[[PAGAMENTO-MISTO]]"]
autorizacao: "dono, chat, 2026-12-22, botão da caixa de próximo passo: \"Sim, planejar os dois\" (cadastro de produto e venda de balcão; lacuna L-20261222-123507-b254). Cobre esta nota e o BRIEF; não cobre código"
perfil_previsto: "sonnet-alto"
perfil_evidencia: "serviço acima do motor, campos aditivos em tabela dinâmica e telas (Sonnet). PR-0 traz migração, PR-1 e PR-2 mexem em venda e reserva de estoque, PR-4 (troca) encadeia devolução e crédito do cliente: opus-medio e revisor obrigatório nesses quatro"
write_set: ["server/prisma/migrations/**", "server/src/lib/saleDraftMath.ts", "server/src/lib/saleQuoteHtml.ts", "server/src/lib/saleReceiptHtml.ts", "server/src/features/sales/**", "server/src/features/dynamicTables/domain/presets/modules/finance/SalesModule.ts", "server/src/features/dynamicTables/domain/presets/modules/product/ProductModule.ts", "server/src/features/dynamicTables/domain/presets/modules/service/ServiceModule.ts", "server/src/features/dynamicTables/domain/presets/fields/**", "server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts", "server/src/features/dynamicTables/rules/plugins/sales/stockSync.ts", "server/src/features/accounting/public/**", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/controllers/salesController.ts", "server/src/routes/sales.ts", "server/scripts/sale-quotes-open.ts", "my-app/types/contracts/sales/**", "my-app/features/dashboard/category-views/finance/components/sales/**", "my-app/features/dashboard/category-views/finance/hooks/sales/**", "my-app/features/dashboard/category-views/finance/views/SalesView.tsx", "my-app/lib/services/counterSale.service.ts", "my-app/public/locales/**/finance_view.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/docs/sales.paths.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts"]
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
---
# VENDA-BALCAO — a venda do dia a dia no balcão

**Estado:** `planned` — 22/12: BRIEF escrito, 7 PRs. Fork F-VB-1 PENDENTE (segura só a troca). Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026: "Sim, planejar os dois". Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[PAGAMENTO-MISTO]] (tela de pagamento e crédito do cliente); `CADASTRO-PRODUTO` (branch `dev/brief-cadastro-produto`: busca por código, produto inativo e vencido); `E1-DEVOLUCAO` (#1737: estoque e custo na devolução, só para a troca)  
**PRs:** —  
**Desbloqueia:** `COMISSAO-FUNCIONARIO` passa a ter desconto por item de verdade para ler  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacuna `L-20261222-123507-b254`

## O que é

Hoje o rascunho de venda só pode ser finalizado ou cancelado. A tela não manda desconto por item, embora o servidor
aceite. Não há orçamento, comprovante de venda, troca, campo de código de barras nem atalho de teclado. O cliente só é
achado pelo nome exato, com acento.

O nó entrega a venda de balcão de uso diário, com a venda ainda na tabela dinâmica e sem tocar o motor: comandos de
rascunho num serviço próprio, com trava para dois operadores; orçamento com número e validade, que não reserva estoque
e vira venda; desconto por item e no total, com teto por produto; comprovante em PDF que diz "não é documento fiscal";
troca como devolução mais venda nova, ligadas pelo crédito do cliente; e a tela de balcão com leitor, atalhos e busca
de cliente por nome, telefone e CPF. Troco e vários meios de pagamento são do [[PAGAMENTO-MISTO]].

## Docs

- [`BE-INCR-VENDA-BALCAO-brief.md`](../../accounting/BE-INCR-VENDA-BALCAO-brief.md) — 36 critérios, 7 PRs, servidor e tela
- Dossiê legal: [`venda-balcao`](../../../pesquisas-legais/venda-balcao/relatorio.md) (Lei 8.846/1994, arts. 1º e 2º; Lei 8.137/1990, art. 1º, V; CDC, arts. 18, 26, 30, 35, 40 e 49; RICMS/SP, art. 452)
- Regra de produto: [[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]] (dez respostas no §8.2 do BRIEF; duas vieram do ERPNext)
- Vizinhos fora da `main`: BRIEF do cadastro de produto (`dev/brief-cadastro-produto`), BRIEF do E1 de produto (#1737), BRIEF da comissão (`dev/brief-comissao`)

## Pendências (dono)

- **F-VB-1:** trocar parte dos itens de uma venda. Recomendada: a troca vale quando todos os itens voltam, e a
  devolução por item ganha nó próprio (lacuna `L-20261222-123806-6f79`). Segura só o PR-4.
- O `executa`. PR-0 a PR-3, PR-5 e PR-6 não dependem do fork.

## Pendências (contador)

- **P-VB-1:** documento de entrada do produto trocado quando a venda teve NFC-e (RICMS/SP, art. 452). Não trava o checklist.
