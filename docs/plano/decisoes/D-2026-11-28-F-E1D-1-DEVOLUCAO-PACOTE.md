---
id: "D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE"
tipo: "decisao"
dominio: "contabil"
titulo: "F-E1D-1: devolução (Returned) de venda só de pacote não consumido é tratada como cancelamento (dono, 28/11)"
estado: "decided"
autorizacao: "dono, questionário (AskUserQuestion) da sessão maestro de 2026-11-28, pergunta sobre a L-20261124-060703-d838: '(a) Tratar como cancelamento (Recomendado)'. Ratifica só o F-E1D-1; não é 'executa' do BRIEF, e os forks F-E1D-2..9 seguem abertos."
atualizado: "2026-11-28"
---
# D-2026-11-28 — F-E1D-1: devolução de pacote não consumido = cancelamento

**Fork:** `docs/accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md` §Q1 (F-E1D-1). **Lacuna:** L-20261124-060703-d838 (P0,
`server/src/features/accounting/sync/bridges/SaleReversalBridge.ts:133`).

**Resposta:** (a) tratar como cancelamento, a recomendada. A pergunta trazia evidência e o que cada opção deixava aberto.

**O que vira:** o item 7 do BRIEF, na leitura (a). Para venda só de pacote (`isAllPackageSale`), o ramo `Returned` do bridge
deixa de lançar o 3.2. Ele lança o movimento `reversal` no saldo e estorna o `sale.package.sold` (D 2.1.1.01 / C 1.1.2), e o
`sale.settled` se houver, como o #849 faz no `Cancelled`. A guarda 9.2 (item 9) libera `Returned` com `reversal`. Isso bate
com o art. 57 § 1º II do BRIEF: é cancelamento, com o documento pelo fornecedor.

**O que esta decisão não faz:** não ratifica F-E1D-2..9 nem autoriza executar o BRIEF. Os itens 4, 5 e 9 de que o item 7
depende vêm dos F-E1D-3/4/5, que ainda estão abertos e vão à pergunta do dia.
