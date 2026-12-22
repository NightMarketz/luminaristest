---
id: "E1-DEVOLUCAO"
tipo: "plataforma"
dominio: "contabil"
titulo: "Devolução e cancelamento de venda: estoque e custo do produto; depois, pacote usado em parte (o que sobrou do E-1 do GAP-MAP)"
estado: "planned"
estado_detalhe: "22/12: forks F-E1D-1 a 9 ratificados. Parte de produto: BRIEF completo, 2 PRs, falta o `executa`. Parte de pacote: BRIEF completo, 7 PRs, falta o `executa`. F-E1D-11 decidido em 22/12 depois da pesquisa legal: cobra só o que foi baixado do saldo, sem multa. Liquidação na devolução de pacote pago: não se estorna (por delegação do dono). F-E1D-10 ratificado em 22/12: o saldo volta ao pacote"
depende_de: ["[[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]]", "[[D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e, no 2º questionário, F-E1D-2 a 9: \"Aceitar as 8 (Recomendado)\". Cobre só documento: esta nota, a decisão e os BRIEFs. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "parte de produto: regra 1 não casa (F-E1D-2, 8 e 9 ratificados); regra 2: subrazão de estoque e estorno de CMV, com reparo das vendas antigas; revisor obrigatório (dinheiro). Parte de pacote: precisa dos forks F-E1D-10 e 11"
write_set: ["server/src/features/accounting/services/bridges/SaleReversalBridge.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/features/dynamicTables/repositories/IDynamicTableRepository.ts", "server/src/features/dynamicTables/repositories/DynamicTableRepository.ts", "server/src/__tests__/saleReturn.reversalGaps.integration.test.ts", "server/src/__tests__/saleCancellation.reversalGaps.integration.test.ts", "server/src/features/accounting/services/bridges/__tests__/SaleReversalBridge.test.ts", "my-app/features/dashboard/category-views/finance/components/sales/SaleActionModals.tsx", "my-app/public/locales/pt/finance_view.json", "my-app/public/locales/en/finance_view.json"]
registros: []
---
# E1-DEVOLUCAO — devolver ou cancelar uma venda sem deixar número errado

**Estado:** `planned` — 22/12: forks F-E1D-1 a 9 ratificados. Parte de produto: BRIEF completo, 2 PRs, falta o `executa`. Parte de pacote: BRIEF completo, 7 PRs, falta o `executa`. F-E1D-11 decidido em 22/12 depois da pesquisa legal: cobra só o que foi baixado do saldo, sem multa. Liquidação na devolução de pacote pago: não se estorna (por delegação do dono). F-E1D-10 ratificado em 22/12: o saldo volta ao pacote  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota, a decisão e os BRIEFs. **Não há `executa`.**  
**Depende de:** [[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]]; [[D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO]]  
**Desbloqueia:** os nós `ESTORNO-PAGAMENTO` (reembolso) e `PAGAMENTO-MISTO` (crédito) usam o valor que a devolução deixa em `1.1.2.01`  
**PRs:** —  

Origem: linha E-1 e linha CMV do Nível 5 de `docs/operating-manual/GAP-MAP.md`. O PR #849 corrigiu só o cancelamento
de pacote não usado e o custo no cancelamento. Vizinhos: [[PACOTE-VALIDADE]] (guarda 9.2), [[X14]] e [[X14-CAIXA]]
(subrazão fiscal e recebimento), [[FE-INCR-VENDA-PACOTE]] (tela da venda).

## Docs

- [`docs/accounting/BE-INCR-E1-DEVOLUCAO-PRODUTO-brief.md`](../../accounting/BE-INCR-E1-DEVOLUCAO-PRODUTO-brief.md) — **BRIEF do produto** (F-E1D-2, 8 e 9): fatos com `arquivo:linha` de 22/12, simulação com números, checklist de 8 itens, aceite, reparo das vendas antigas, 2 PRs com ficha e `write_set`, frase de `executa`
- [`docs/accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md`](../../accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md) — o questionário de 22/10 com os 9 forks (hoje ratificados) e o registro das decisões de 17/12 (§B8). Não é o BRIEF que se executa
- BRIEF do pacote: ainda não está no repositório. Sai em PR próprio
- [`docs/accounting/PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md`](../../accounting/PEDIDO-CONTADOR-2026-12-22-DEVOLUCAO-SERVICO-ISS.md) — a pergunta do ISS
- [`pesquisas-legais/e1-devolucao-pacote/relatorio.md`](../../../pesquisas-legais/e1-devolucao-pacote/relatorio.md) — dossiê legal

## O que é

Hoje a devolução de produto deixa o custo no resultado e o estoque contábil errado. A devolução de pacote lança uma
redução de receita que nunca existiu e o cliente fica com o saldo. Pacote usado em parte não tem saída.

O nó anda em duas partes. **Produto primeiro:** estoque e custo voltam na devolução e no cancelamento, e uma
varredura única repara as vendas antigas. **Pacote depois:** BRIEF pronto, 7 PRs, decisões na tabela abaixo. Enquanto o
pacote não entra, venda paga com pacote segue barrada na devolução, como hoje.

## Forks

| Fork | Estado |
|---|---|
| F-E1D-1 | ratificado em 28/11 — [[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]] |
| F-E1D-2 a 9 | ratificados em 22/12 — [[D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO]] |
| Liquidação na devolução de pacote pago | **decidido pela sessão, por delegação do dono (22/12: "Decide os outros por mim")**: não estorna; o valor fica em `1.1.2.01` até o reembolso |
| F-E1D-10 | **ratificado em 22/12**: (a) o saldo volta ao pacote — [[D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO]] (L-20261222-123805-be45) |
| F-E1D-11 | **ratificado em 22/12**, depois da pesquisa legal: pacote não pago e usado em parte é cancelado na hora e o cliente deve só o que foi baixado do saldo, sem multa — [[D-2026-12-22-F-E1D-11-PACOTE-NAO-PAGO]] (L-20261222-133152-a06d) |

## Fronteira

O nó para em `1.1.2.01`. O reembolso em dinheiro é do nó `ESTORNO-PAGAMENTO`; o crédito em
`2.1.1.02` e a escolha entre os dois (F-VR-9) são do nó `PAGAMENTO-MISTO`.
