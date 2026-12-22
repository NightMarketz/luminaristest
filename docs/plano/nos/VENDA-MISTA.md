---
id: "VENDA-MISTA"
tipo: "plataforma"
dominio: "financeiro"
titulo: "Produto e serviço na mesma venda: uma venda, um pagamento e um comprovante, com a nota de serviço e a nota de produto separadas"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito, 3 PRs (branch `dev/brief-venda-mista`, sem PR: espera os BRIEFs do PAGAMENTO-MISTO e da VENDA-BALCAO entrarem). Varredura: 49 leitores e escritores, 38 já tratam, 9 mudam, 2 recusam. Fork F-VM-1 pendente (saldo de pacote em venda com produto), não trava. Emenda ao ADR-RC feita no mesmo PR. Sem executa, sem código"
depende_de: []
autorizacao: "dono, chat, 2026-12-22, 13º questionário, sobre a lacuna L-20261222-182412-9948: \"Sim, nesta rodada (Recomendado)\" (\"uma venda, um pagamento e um comprovante, com nota de serviço e nota de produto saindo separadas. O pacote continua em venda própria.\"). Cobre esta nota e o BRIEF; não cobre código"
perfil_previsto: "opus-medio"
perfil_evidencia: "PR-1 e PR-2 mexem em venda, pagamento e leitura de nota (dinheiro e lei): opus-medio e revisor obrigatório. PR-3 é tela (Sonnet). Sem migração e sem lançamento novo"
write_set: ["server/src/lib/saleLine.ts", "server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts", "server/src/features/dynamicTables/rules/plugins/sales/**", "server/src/features/sales/services/RegisterPaymentService.ts", "server/src/features/accounting/services/SaleFiscalCoverageService.ts", "server/src/features/accounting/dtos/SaleFiscalCoverageDto.ts", "server/src/features/accounting/policies/**", "server/src/controllers/fiscalDocumentController.ts", "server/src/controllers/__tests__/vendaMista.integration.test.ts", "docs/accounting/RUNBOOK-H2-BROWSER-SIGNOFF.md", "my-app/features/dashboard/category-views/finance/components/sales/**", "my-app/features/dashboard/category-views/finance/hooks/sales/**", "my-app/features/dashboard/category-views/finance/types/sales.types.ts", "my-app/features/accounting/components/dfe/**", "my-app/public/locales/**/finance_view.json"]
registros: ["server/src/lib/factory.ts", "server/src/routes/docs/nfe.paths.ts"]
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
---
# VENDA-MISTA — produto e serviço na mesma venda

**Estado:** `planned` — 22/12: BRIEF escrito, 3 PRs. Um fork pendente que não trava (F-VM-1). Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026, 13º questionário: "Sim, nesta rodada (Recomendado)". Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** nada. Entra antes da [[VENDA-BALCAO]] e não precisa do [[PAGAMENTO-MISTO]]  
**PRs:** —  
**Desbloqueia:** o balcão deixa de ter de explicar a recusa; a devolução por item passa a ter venda mista para devolver  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacuna `L-20261222-182412-9948`

## O que é

Hoje a venda recusa produto e serviço juntos: corte mais xampu viram duas vendas, dois pagamentos e dois comprovantes.
A recusa mora num ponto só (`saleItems.ts:141-170`), e o resto do sistema já foi desenhado para a venda com duas
naturezas: a receita se divide entre `3.1` e `3.3`, o custo só olha as linhas de produto, a subrazão do Simples rateia
por linha e cada nota lê só a sua parte.

O nó libera a mistura depois de provar isso. A varredura do BRIEF achou 49 leitores e escritores de item e de total:
38 já tratam, 9 mudam e 2 recusam. O PR-1 fecha os leitores e roda um teste de ponta a ponta com a recusa ainda de pé;
o PR-2 tira a recusa; o PR-3 muda o modal de venda e mostra, no painel, as duas notas com o valor de cada uma.

Ficam recusados de propósito: pacote junto de outro item (fala do dono), saldo de pacote pagando venda mista (F-VM-1)
e venda mista em conta cuja tabela de itens nasceu só de serviço (lacuna `L-20261222-184945-8e3a`).

## Docs

- [`BE-INCR-VENDA-MISTA-brief.md`](../../accounting/BE-INCR-VENDA-MISTA-brief.md) — 24 critérios, 3 PRs, servidor e tela
- Dossiê legal: [`venda-mista`](../../../pesquisas-legais/venda-mista/relatorio.md) (LC 116/2003, arts. 1º, § 2º, e 7º; LC 87/1996, arts. 2º e 13; LC 123/2006, arts. 3º, § 1º, e 18, § 4º; Res. CGSN 140/2018, arts. 16 a 20)
- ADRs: [`ADR-INCR-REVENUE-SPLIT-by-nature`](../../adr/ADR-INCR-REVENUE-SPLIT-by-nature.md), [`ADR-INCR-DFE-EMISSAO-PARCEIRO`](../../adr/ADR-INCR-DFE-EMISSAO-PARCEIRO.md) e a emenda de 22/12 ao [`ADR-RC-SUBLEDGER-AP-AR-reuse-sanction`](../../adr/ADR-RC-SUBLEDGER-AP-AR-reuse-sanction.md), que tira a "venda mista proibida" da premissa do ponto 2
- Regra de produto: [[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]] (uma consulta, §8.2 do BRIEF)

## Pendências (dono)

- O `executa` (frase no §15 do BRIEF).
- **F-VM-1:** saldo de pacote pode pagar venda que tem produto? Recomendado: recusar agora e, quando o pagamento misto
  aceitar saldo com outro meio, deixar o saldo pagar só os serviços. Não trava o checklist.

## Pendências (contador)

- **P-VM-1:** desconto no total dividido entre a nota de serviço e a de produto. Não trava.
- **P-VM-2:** recebimento parcial no regime de caixa dividido entre as naturezas. Não trava.
- **P-VM-3:** meios de pagamento na nota de produto quando a venda mista tem mais de um meio. Não trava este nó.
