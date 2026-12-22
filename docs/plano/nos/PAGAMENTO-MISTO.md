---
id: "PAGAMENTO-MISTO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Pagamento misto, parcial e com troco; crédito do cliente e sinal ligado à venda — um lançamento por pagamento"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR Accepted. F-VR-5..11 e 19 ratificados; no F-VR-9 o dono escolheu reembolso ou crédito, pelo operador. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[VENDA-PARCELADA]]", "[[BOTADMIN-SYNC]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, que lista 'PAGAMENTO-MISTO (com sinal)'). Ratifica F-VR-5..8, 10, 11 e 19; F-VR-9 respondido no mesmo dia, por questionário: \"Reembolso ou crédito (Recomendado)\". Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão opus-medio: model novo (`SalePayment`), lançamento por pagamento, passivo de crédito do cliente e mudança na chave do recebimento do caixa; revisor obrigatório (dinheiro)"
---
# PAGAMENTO-MISTO — vários meios, parcial, troco, crédito do cliente e sinal

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR Accepted. F-VR-5..11 e 19 ratificados; no F-VR-9 o dono escolheu reembolso ou crédito, pelo operador. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]; [[VENDA-PARCELADA]] (o pagamento de venda a prazo vira recibo de parcela); [[BOTADMIN-SYNC]] (pontilhada: o sinal de agendamento aponta para a linha sincronizada)  
**Desbloqueia:** [[ESTORNO-PAGAMENTO]] (precisa do pagamento individual)  
**PRs:** —  
**Régua:** régua F, seção F2 (Q10 (a), 22/12). Segundo dos quatro nós. Traz o sinal, que a proposta punha em `TESOURARIA` (F-VR-19 a).

## Docs

- [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] — a cédula, com a resposta literal do F-VR-9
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
| F-VR-9 (a), forma (a2) | saldo separado em `2.1.1.02`, sem validade; o crédito de devolução é utilizável | na devolução o operador escolhe: reembolso (o valor fica em `1.1.2.01` até sair, como hoje) ou crédito (vai para `2.1.1.02` e paga outra venda). Nada automático |
| F-VR-10 (a) | sinal = movimento `ADVANCE` do crédito do cliente | a referência do agendamento aponta para a linha local sincronizada do BotAdmin (inferido) |
| F-VR-11 (a) | reter o sinal só com cláusula registrada; desligado por padrão | a cláusula fica no Luminaris |
| F-VR-19 (a) | o sinal mora neste nó | compensação e adiantamento a fornecedor: `TESOURARIA` |

## O que o F-VR-9 pede ao BRIEF (dono, 22/12)

Resposta literal: "Reembolso ou crédito (Recomendado)". Referência: o Odoo deixa o saldo da nota de crédito em aberto e o
operador escolhe abater ou reembolsar ([[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]]; consulta da sessão coordenadora).

1. A passagem do valor devolvido de `1.1.2.01` para `2.1.1.02` é deste nó, que é o dono do crédito do cliente. O
   lançamento esperado é `D 1.1.2.01 / C 2.1.1.02` (inferido; o BRIEF confirma). O reembolso é do [[ESTORNO-PAGAMENTO]].
2. A escolha é uma só por devolução: o mesmo valor não vira crédito e reembolso.
3. O crédito vindo de devolução e o sinal ficam no mesmo saldo, em movimentos de tipo diferente. Só o sinal pode ser
   retido (F-VR-11).
4. O lançamento da devolução (#1680) não muda.

## Pendências externas (PRE-ADR §11)

- P-VR-4: conta e tributo do sinal retido. Trava só o passo "reter o sinal".
- P-VR-5 (b): o crédito de pagamento a maior, sem serviço definido, sofre antecipação de IBS/CBS? A mesma pergunta vale agora para o crédito vindo de devolução.
- P-VR-8: natureza e referencial da conta `2.1.1.02`.

## Fora deste nó

Fechamento de caixa, sangria e suprimento (`TESOURARIA`); cartão parcelado (`CONC-ADQUIRENTE`); validade do crédito
monetário (sem validade na v1).
