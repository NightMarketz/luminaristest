---
id: "D-2026-12-22-F-E1D-2-A-9-DEVOLUCAO"
tipo: "decisao"
dominio: "contabil"
titulo: "F-E1D-2 a 9 e F-E1D-10: devolução de produto estorna custo e estoque; pacote usado em parte devolve só o resíduo (FIFO); pacote todo usado é recusado (dono, 22/12)"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, 2º questionário (AskUserQuestion) da rodada D-2026-12-22-LIDER-DE-MERCADO (#1736), pergunta 'F-E1D-2 a 9': 'Aceitar as 8 (Recomendado)'. Ratifica os 8 forks na opção recomendada. Não é 'executa' do BRIEF."
atualizado: "2026-12-22"
---
# D-2026-12-22 — F-E1D-2 a 9 e F-E1D-10: devolução de produto, de pacote e de serviço

**Forks:** questionário em [`docs/accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md`](../../accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md) (Q2 a Q9).
**BRIEF que executa a parte de produto (F-E1D-2, 8 e 9):** [`BE-INCR-E1-DEVOLUCAO-PRODUTO-brief.md`](../../accounting/BE-INCR-E1-DEVOLUCAO-PRODUTO-brief.md).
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

## Três pontos que a reconferência no código de 22/12 achou (todos da parte de pacote)

Nenhum deles toca a parte de produto. Os três ficam para o BRIEF do pacote, que sai em PR próprio.

1. **Venda de pacote paga e devolvida: estornar a liquidação?** A nota de 28/11 dizia "e o `sale.settled`, se houver".
   Em 17/12 o dono liberou a devolução de venda paga com o valor como crédito em `1.1.2.01` (#1680), mas essa decisão
   **excluiu o pacote** (`SaleReturnGuard.ts:5-8`). Em 22/12, no F-VR-9: "Enquanto o reembolso não sai, o valor fica em
   1.1.2.01, como hoje." **Leitura da sessão, a confirmar pelo dono:** a frase do F-VR-9 vale também para o pacote
   pago, e a liquidação não é estornada. O dono não decidiu este caso com estas palavras.
   *Depois, no mesmo dia:* adotada pela sessão, por delegação do dono ("Decide os outros por mim").
2. **Consumo pago com saldo de pacote e devolvido.** O F-E1D-7 ("segue como hoje") não cobre: hoje esse caso é barrado
   (`SaleReturnGuard.ts:30`). Virou o fork F-E1D-10 (L-20261222-123805-be45), **ratificado no mesmo dia** (seção
   abaixo).
3. **Pacote não pago e usado em parte.** Aplicar o F-E1D-3 deixaria o cliente devendo o que usou numa venda encerrada,
   e só venda `Finalized` recebe pagamento (`RegisterPaymentService.ts:62-67`). Fork **F-E1D-11, PENDENTE**
   (L-20261222-133152-a06d). Perguntado ao dono em 22/12, ele respondeu: "Aqui depende da lei do consumidor". O fork
   ficou pendente até a pesquisa legal. *Depois, no mesmo dia:* ratificado em
   [[D-2026-12-22-F-E1D-11-PACOTE-NAO-PAGO]].

## F-E1D-10 — ratificado (dono, chat, 22/12/2026)

**Pergunta:** cliente pagou um serviço usando o saldo do pacote e depois o serviço foi devolvido. A sessão volta para
o pacote dele?
**Resposta (literal):** "Volta ao pacote (Recomendado)". Texto da opção: "O cliente recupera a sessão e usa depois.
Não há dinheiro a devolver, porque ele já pagou na compra do pacote."
**O que vira:** opção (a) do F-E1D-10. Na devolução do consumo pago com saldo, o saldo volta ao pacote e nada fica em
`1.1.2.01`. O desenho dos lançamentos entra no BRIEF do pacote, que ainda não está no repositório. Até lá a guarda
segue barrando esse caso. Não é `executa`.

## O que esta decisão não faz

Não autoriza código: falta o `executa` (frase pronta no BRIEF do produto, §13). Não decide reembolso nem crédito para
outra venda: isso é o F-VR-9 (reembolso no nó `ESTORNO-PAGAMENTO`, crédito no `PAGAMENTO-MISTO`). Não ratifica o F-E1D-11 e não decide o
ponto 1. Nada de pacote muda no código até o BRIEF do pacote ter PR e `executa` próprios.
