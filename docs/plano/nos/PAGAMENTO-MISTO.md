---
id: "PAGAMENTO-MISTO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Pagamento misto, parcial e com troco; crédito do cliente e sinal ligado à venda — um lançamento por pagamento"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR Accepted. F-VR-5..8, 10, 11 e 19 ratificados; F-VR-9 (crédito do cliente) PENDENTE com o dono. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[VENDA-PARCELADA]]", "[[BOTADMIN-SYNC]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, que lista 'PAGAMENTO-MISTO (com sinal)'). Ratifica F-VR-5..8, 10, 11 e 19 e cobre só documento: esta nota e o BRIEF. F-VR-9 não está ratificado. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF e com o F-VR-9 pendente. Depois deles, previsão opus-medio: model novo (`SalePayment`), lançamento por pagamento, passivo de crédito do cliente e mudança na chave do recebimento do caixa; revisor obrigatório (dinheiro)"
---
# PAGAMENTO-MISTO — vários meios, parcial, troco, crédito do cliente e sinal

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR Accepted. F-VR-5..8, 10, 11 e 19 ratificados; F-VR-9 (crédito do cliente) PENDENTE com o dono. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]; [[VENDA-PARCELADA]] (o pagamento de venda a prazo vira recibo de parcela); [[BOTADMIN-SYNC]] (pontilhada: o sinal de agendamento aponta para a linha sincronizada)  
**Desbloqueia:** [[ESTORNO-PAGAMENTO]] (precisa do pagamento individual)  
**PRs:** —  
**Régua:** régua F, seção F2 (Q10 (a), 22/12). Segundo dos quatro nós. Traz o sinal, que a proposta punha em `TESOURARIA` (F-VR-19 a).

## Docs

- [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] — a cédula, com a pergunta do F-VR-9
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §4 (pagamento e crédito), §5 (sinal), §10 e §10.1
- [[D-2026-12-03-BOTADMIN-AGENDA]] — a agenda é do BotAdmin, com cópia no Luminaris
- BRIEF: ainda não existe

## O que é

Hoje a venda aceita um meio só, e o valor pago é sempre o total (PRE-ADR M2, M3). O nó troca isso por uma lista de
pagamentos: cada pagamento tem meio, valor e data, e gera o próprio lançamento. Daí saem o pagamento parcial, o troco, o
pagamento a maior que vira crédito do cliente e o sinal pago antes do serviço.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-VR-5 (a) | `SalePayment` Prisma, só acrescenta | a devolução de venda paga (#1680) e o `SaleReturnGuard` leem os `SalePayment`; a chave única do recebimento do caixa (`schema.prisma:3590`) muda para aceitar parcial |
| F-VR-6 (a) | um lançamento por pagamento (`sale.payment`); `sale.settled` antigo intocado | todo leitor de `sale.settled` lê também `sale.payment`: `SaleReversalBridge`, `ReceitaFiscalRecebimentoBridge`, `SaleReturnGuard` e os passes de reconcile |
| F-VR-7 (a) | o razão lança o líquido; entregue e troco ficam na linha | a conferência de caixa é de `TESOURARIA` |
| F-VR-8 (a) | pagamento a maior vira crédito do cliente, por escolha do operador | usa a conta do F-VR-9 |
| **F-VR-9** | **PENDENTE — volta ao dono** | recomendada: saldo separado em `2.1.1.02`, sem validade |
| F-VR-10 (a) | sinal = movimento `ADVANCE` do crédito do cliente | a referência do agendamento aponta para a linha local sincronizada do BotAdmin (inferido) |
| F-VR-11 (a) | reter o sinal só com cláusula registrada; desligado por padrão | a cláusula fica no Luminaris |
| F-VR-19 (a) | o sinal mora neste nó | compensação e adiantamento a fornecedor: `TESOURARIA` |

## O que espera o dono

**F-VR-9.** O valor de uma venda devolvida pode ser usado como crédito em outra venda, ou só ser reembolsado?
Opções e recomendação (a1) na cédula. O BRIEF só fecha o crédito do cliente e o sinal depois da resposta.
Resposta: **PENDENTE**.

## Pendências externas (PRE-ADR §11)

- P-VR-4: conta e tributo do sinal retido. Trava só o passo "reter o sinal".
- P-VR-5 (b): o crédito de pagamento a maior, sem serviço definido, sofre antecipação de IBS/CBS?
- P-VR-8: natureza e referencial da conta `2.1.1.02`.

## Fora deste nó

Fechamento de caixa, sangria e suprimento (`TESOURARIA`); cartão parcelado (`CONC-ADQUIRENTE`); validade do crédito
monetário (sem validade na v1).
