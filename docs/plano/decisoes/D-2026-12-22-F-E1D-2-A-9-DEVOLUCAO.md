---
id: "D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO"
tipo: "decisao"
dominio: "contabil"
titulo: "F-E1D-2 a 9: devolução de produto estorna custo e estoque; pacote usado em parte devolve só o resíduo (FIFO); pacote todo usado é recusado (dono, 22/12)"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, 2º questionário (AskUserQuestion) da rodada D-2026-12-22-LIDER-DE-MERCADO (#1736), pergunta 'F-E1D-2 a 9': 'Aceitar as 8 (Recomendado)'. Ratifica os 8 forks na opção recomendada. Não é 'executa' do BRIEF."
atualizado: "2026-12-22"
---
# D-2026-12-22 — F-E1D-2 a 9: devolução de produto, de pacote e de serviço

**Forks:** [`docs/accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md`](../../accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md) §1.
**Nó:** [[E1-DEVOLUCAO]]. **Fork anterior:** [[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]] (F-E1D-1).
**Lacunas:** L-20261212-140633-176b (forks F-E1D-3/4/5 com o dono) e L-20261124-060703-d838.

**Resposta do dono (literal):** "Aceitar as 8 (Recomendado)". O texto da opção era: "Produto: estorna custo e estoque.
Pacote usado em parte: devolve só o que não foi usado, consumindo primeiro a compra mais antiga. Pacote todo usado:
recusa com aviso. Serviço já prestado: segue como hoje, com pergunta ao contador sobre o ISS. O reprocessamento
conserta o que ficou pela metade."

## O que vira

| Fork | Ratificado |
|---|---|
| F-E1D-2 | (a) Devolução de produto estorna o `sale.cogs` e devolve o `InventoryItem`, a custo original |
| F-E1D-3 | (a) Pacote usado em parte: tira do saldo só o resíduo e lança `sale.package.refund` (D `2.1.1.01` / C `1.1.2.01`) |
| F-E1D-4 | (a) Pacote todo usado: 400 `PACKAGE_FULLY_CONSUMED` antes de mudar o status |
| F-E1D-5 | (a) O consumo sai primeiro da compra mais antiga (FIFO) |
| F-E1D-6 | (a) A contrapartida do resíduo é `1.1.2.01` |
| F-E1D-7 | (a) Serviço já prestado e devolvido segue com o 3.2; o ISS vai ao contador |
| F-E1D-8 | (a) O reprocessamento refaz todos os passos da devolução |
| F-E1D-9 | (a) O reprocessamento repara o estoque das vendas já canceladas |

## Três pontos que a reconferência no código de 22/12 achou

1. **Venda de pacote paga e devolvida.** A nota de 28/11 dizia "e o `sale.settled`, se houver". Depois disso o dono
   liberou a devolução de venda paga com o valor como crédito em `1.1.2.01` (17/12, #1680) e respondeu no F-VR-9
   (22/12): "Enquanto o reembolso não sai, o valor fica em 1.1.2.01, como hoje." A decisão de 17/12 **excluiu o
   pacote** (`SaleReturnGuard.ts:5-8`), então o dono não decidiu este caso com estas palavras. **Leitura da sessão, a
   confirmar pelo dono:** a frase do F-VR-9 vale também para o pacote pago, e na devolução a liquidação **não** é
   estornada. A frase de `executa` do BRIEF (§16) traz a confirmação. A opção (a) do F-E1D-1 não muda.
2. **Consumo pago com saldo de pacote e devolvido.** O F-E1D-7 ("segue como hoje") não cobre esse caso: hoje ele é
   barrado pela guarda (`SaleReturnGuard.ts:30`). Virou o fork **F-E1D-10, PENDENTE** (BRIEF §8;
   L-20261222-123805-be45). A guarda segue barrando até o dono responder.

3. **Pacote não pago e usado em parte.** Aplicar o F-E1D-3 deixaria o cliente devendo o que usou numa venda
   encerrada, e só venda `Finalized` recebe pagamento (`RegisterPaymentService.ts:62-67`). Virou o fork **F-E1D-11,
   PENDENTE** (BRIEF §8). Até a resposta, esse caso fica como hoje; o F-E1D-3 roda só em venda paga.

## O que esta decisão não faz

Não autoriza código: falta o `executa` (frase pronta no BRIEF §16). Não decide reembolso nem crédito para outra venda:
isso é o F-VR-9, no nó `ESTORNO-PAGAMENTO` (#1735). Não ratifica o F-E1D-10 nem o F-E1D-11, e não decide o ponto 1.
