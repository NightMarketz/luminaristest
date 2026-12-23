---
id: "CADASTRO-PRODUTO"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Cadastro de produto de uso diário: inativo, estoque mínimo por unidade, código de barras, unidade de medida, variação e validade"
estado: "inflight"
estado_detalhe: "23/12: executa do dono; CP-PR-0 (data que não existe, #1789) e CP-PR-1 servidor (#1813) na main; telas do CP-PR-1 no #1819; CP-PR-2 a 6 seguem · 22/12: BRIEF escrito, 7 PRs. F-CP-1 e F-CP-2 respondidos pelo dono: código de barras e unidade no cadastro do produto; venda recusa produto vencido até corrigir a data. Lote e validade por lote ficaram para BRIEF próprio"
depende_de: []
autorizacao: "dono, chat, 2026-12-22, botão da caixa de próximo passo: \"Sim, planejar os dois\" (cadastro de produto e venda de balcão; lacuna L-20261222-123507-8430). Cobre esta nota e o BRIEF; não cobre código. Forks no 12º questionário do mesmo dia: F-CP-1 \"No cadastro do produto (Recomendado)\"; F-CP-2 \"Recusar até corrigir a data (Recomendado)\" · **EXECUTA** (dono, chat, 2026-12-23): \"Pode começar\", em resposta a \"Começo também o código do cadastro de produto e da recuperação de senha?\" — BRIEF inteiro, sem merge"
perfil_previsto: "sonnet-alto"
perfil_evidencia: "campos aditivos em tabela dinâmica, plugin de regra e telas (Sonnet). CP-PR-2 traz a recusa de produto vencido na venda (revisor). CP-PR-4 mexe na emissão da nota e em migration que recria tabela: opus-medio e revisor obrigatório. CP-PR-3 e CP-PR-5 abrem rota nova (revisor)"
write_set: ["server/src/features/dynamicTables/domain/presets/modules/product/ProductModule.ts", "server/src/features/dynamicTables/rules/plugins/ProductCatalogPlugin.ts", "server/src/features/dynamicTables/rules/plugins/sales/saleItems.ts", "server/src/features/dynamicTables/rules/plugins/sales/expiryGuard.ts", "server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts", "server/src/features/integration/services/ProductCatalogRolloutService.ts", "server/src/features/integration/services/ProductCatalogService.ts", "server/src/features/integration/dtos/ProductCatalogDto.ts", "server/src/features/integration/policies/ProductCatalogPolicy.ts", "server/src/controllers/productCatalogController.ts", "server/src/routes/productCatalog.ts", "server/src/routes/docs/product-catalog.paths.ts", "server/src/lib/gtin.ts", "server/src/scripts/product-catalog-rollout.ts", "server/src/scripts/product-catalog-fiscal-backfill.ts", "server/src/features/accounting/dtos/ProductFiscalProfileDto.ts", "server/src/features/accounting/services/ProductFiscalProfileService.ts", "server/src/features/accounting/services/FiscalDocumentEmissionService.ts", "server/src/features/integration/services/cadastroImport/**", "my-app/features/dashboard/category-views/products/**", "my-app/features/dashboard/category-views/inventory/**", "my-app/features/dashboard/category-views/finance/components/sales/create/SaleItemsManager.tsx", "my-app/features/accounting/components/ProductFiscalProfilesPanel.tsx", "my-app/public/locales/pt/*.json", "my-app/public/locales/en/*.json", "server/src/features/dynamicTables/services/SchemaValidator.ts", "my-app/features/dashboard/components/forms/DynamicForm.tsx", "server/src/features/accounting/repositories/IProductFiscalProfileRepository.ts", "my-app/features/accounting/lib/productFiscalProfileForm.ts", "my-app/lib/services/productFiscalProfile.service.ts"]
registros: ["server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/dynamicTables/rules/RuleRegistry.ts", "server/prisma/schema.prisma", "server/src/features/accounting/domain/audit/auditCanonical.ts"]
ancora_sdd: "—"
atualizado: "2026-12-23"
prs: ["#1819", "#1789", "#1813"]
---
# CADASTRO-PRODUTO — o produto do dia a dia: inativar, mínimo, código, unidade, variação e validade

**Estado:** `inflight` — 23/12: executa do dono; CP-PR-0 (data que não existe, #1789) e CP-PR-1 servidor (#1813) na main; telas do CP-PR-1 no #1819; CP-PR-2 a 6 seguem · 22/12: BRIEF escrito, 7 PRs. F-CP-1 e F-CP-2 respondidos pelo dono: código de barras e unidade no cadastro do produto; venda recusa produto vencido até corrigir a data. Lote e validade por lote ficaram para BRIEF próprio  
**Autorização:** dono, chat, 22/12/2026: "Sim, planejar os dois". Cobre esta nota e o BRIEF. **`executa`:** dono, chat, 23/12/2026, "Pode começar", em resposta a "Começo também o código do cadastro de produto e da recuperação de senha?" (sem merge).  
**Depende de:** —  
**PRs:** #1819, #1789, #1813  
**Desbloqueia:** a venda de balcão (leitor de código de barras usa a busca por código) e as colunas novas da planilha de [[BE-INCR-IMPORTACAO-PLANILHA]]  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacuna `L-20261222-123507-8430`

## O que é
Hoje o produto já vendido não pode ser apagado e também não sai da lista nem da venda. O "estoque baixo" é um 5 fixo
na tela. Código de barras e unidade de medida só existem no perfil fiscal, que pede NCM, CFOP e CST para existir.
Não há variação nem validade.

O nó entrega seis coisas, todas com o produto na tabela dinâmica: campo de ativo com recusa na
venda; mínimo por produto e unidade do negócio; código de barras com dígito conferido e busca por código; unidade de
medida, lidos pela nota a partir do cadastro; variação de cor e tamanho, em que cada variação é um produto; e uma data
de validade por produto e unidade, com recusa na venda enquanto ela estiver vencida.
No motor de tabelas muda uma regra só, em PR próprio (CP-PR-0): data que não existe, como 30/02, passa a ser recusada
em todas as tabelas dinâmicas, em vez de virar outro dia.
Controle por lote não entra: é BRIEF próprio (lacuna `L-20261222-180613-435f`).

## Docs
- [`BE-INCR-CADASTRO-PRODUTO-brief.md`](../../accounting/BE-INCR-CADASTRO-PRODUTO-brief.md) — 27 itens, 7 PRs, servidor e tela
- Dossiê legal: [`produto-vencido-venda`](../../../pesquisas-legais/produto-vencido-venda/relatorio.md) (CDC, art. 18, § 6º, I; Lei 8.137/1990, art. 7º, IX)
- Vizinhos: BRIEF do estoque com valor (branch `dev/brief-estoque-valor`, ainda fora da `main`); [[ALERTAS-ASSINATURAS]] (o aviso por e-mail de estoque baixo é de lá; lacuna `L-20261222-180614-b384`)

## Decisões do dono (22/12/2026, 12º questionário)
- **F-CP-1:** "No cadastro do produto (Recomendado)". Código de barras e unidade de medida moram no cadastro; o perfil fiscal guarda os dois só como exceção.
- **F-CP-2:** "Recusar até corrigir a data (Recomendado)". Produto com a validade vencida não entra em venda nem deixa finalizar rascunho.

## Pendências (dono)
- Nenhum fork.
