---
id: "D-2026-12-22-VENDA-RECEBIVEL-FORKS"
tipo: "decisao"
dominio: "financeiro"
titulo: "Venda e recebível — os 20 forks (F-VR-0..19) decididos: 18 na recomendação, com reconferência; F-VR-9 (reembolso ou crédito) e F-VR-12 (e-mail e WhatsApp) respondidos pelo dono"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (registro geral em D-2026-12-22-LIDER-DE-MERCADO, #1731); F-VR-9 e F-VR-12 por questionário no mesmo dia: \"Reembolso ou crédito (Recomendado)\" e \"E-Mail e Whatsapp\". Não é executa: nenhum código"
atualizado: "2026-12-22"
---
# D-2026-12-22-VENDA-RECEBIVEL-FORKS — cédula de venda e recebível

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-22, questionário. Não é "executa": nenhum código.  
**Depende de:** [[D-2026-12-22-LIDER-DE-MERCADO]]  
**Desbloqueia:** [[VENDA-PARCELADA]], [[PAGAMENTO-MISTO]], [[ESTORNO-PAGAMENTO]], [[REGUA-COBRANCA]]

Os 20 forks estão decididos. Dezoito ficam ratificados na opção recomendada. Em F-VR-9 e F-VR-12 a reconferência achou
fato novo; os dois voltaram ao dono, sozinhos, e ele respondeu no mesmo dia, fora da recomendação da sessão.

Desenho e caminhos de cada fork: [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) §10. A emenda que o
F-VR-0 exige está no [`ADR-INCR-AR`](../../adr/ADR-INCR-AR-accounts-receivable.md), "Emenda de 2026-12-22".

## Como a resposta foi dada

O dono não respondeu fork a fork. Respondeu uma vez: "Aceitar as recomendações, com reconferência (Recomendado)". A regra
combinada: cada fork é relido contra o código do dia; o que se sustenta fica ratificado na recomendada; o que não se
sustenta volta ao dono. A reconferência rodou em 22/12 na `main` em `32984b0c4`. Placar: nenhum fork caiu, 9 sem ajuste,
11 com ajuste.

Junto vieram, da `PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20` §5: **Q6 (a)**, **Q10 (a)** e **Q11 (a) com o estorno
antes da régua**. A Q7 foi superada pelo e-mail por OAuth ([[D-2026-12-19-EMAIL-TRES-LIGACOES]]). A Q4 está atendida: a
tela de cobrança do F5 existe (`my-app/features/accounting/components/ChargeReceivableModal.tsx`).

## Tabela

| Fork | Assunto | Opção | Ajuste da reconferência | Nó |
|---|---|---|---|---|
| F-VR-0 | venda a prazo vira título | (a) parcela = `Receivable` em `1.1.2.03`; só o `sale.finalized` reconhece a receita | o BRIEF cobre devolução de venda a prazo, `sale.settled` fora da venda a prazo, o recebimento do caixa de 2026 e o `revenueAccountId` obrigatório | [[VENDA-PARCELADA]] |
| F-VR-1 | quem desenha a condição de pagamento | (a) catálogo em DynamicTable, cálculo puro no lado Prisma | nenhum; segue a Q6 (a) | [[VENDA-PARCELADA]] |
| F-VR-2 | resíduo de centavos | (a) na última parcela | nenhum | [[VENDA-PARCELADA]] |
| F-VR-3 | juros na venda parcelada | (a) só sem juros na v1 | nenhum; a lei não foi relida em 22/12 (grau: inferido) | [[VENDA-PARCELADA]] |
| F-VR-4 | cartão parcelado | (a) fora: é recebível de adquirente | nenhum; vai para `CONC-ADQUIRENTE` | [[VENDA-PARCELADA]] |
| F-VR-5 | onde vivem os pagamentos | (a) `SalePayment` Prisma, só acrescenta | a devolução de venda paga e o `SaleReturnGuard` leem os `SalePayment`; a chave única do recebimento do caixa muda para aceitar parcial | [[PAGAMENTO-MISTO]] |
| F-VR-6 | chave do lançamento de liquidação | (a) um por pagamento (`sale.payment`); `sale.settled` antigo intocado | todo leitor de `sale.settled` lê também `sale.payment` | [[PAGAMENTO-MISTO]] |
| F-VR-7 | troco | (a) o razão lança o líquido | nenhum | [[PAGAMENTO-MISTO]] |
| F-VR-8 | pagamento a maior | (a) vira crédito do cliente, por escolha do operador | nenhum; usa a conta do F-VR-9 | [[PAGAMENTO-MISTO]] |
| **F-VR-9** | crédito do cliente × saldo de pacote | (a), na forma (a2): "Reembolso ou crédito (Recomendado)" | saldo separado em `2.1.1.02`, sem validade. Na devolução o operador escolhe: reembolso (o valor fica em `1.1.2.01` até sair, como hoje) ou crédito (vai para `2.1.1.02` e paga outra venda). Contra a recomendação da sessão, que era só reembolso | [[PAGAMENTO-MISTO]] |
| F-VR-10 | sinal | (a) movimento `ADVANCE` do crédito do cliente | a referência do agendamento aponta para a linha local sincronizada do BotAdmin (grau: inferido) | [[PAGAMENTO-MISTO]] |
| F-VR-11 | reter o sinal | (a) só com cláusula registrada; desligado por padrão | a cláusula fica no Luminaris, não só no agendamento do BotAdmin | [[PAGAMENTO-MISTO]] |
| **F-VR-12** | canal da régua na v1 | "E-Mail e Whatsapp" (resposta escrita) | e-mail pelo [[EMAIL-CONECTORES]] (OAuth) e WhatsApp pelo BotAdmin, nunca nativo. O envio de mensagem pelo BotAdmin é peça nova: [[BOTADMIN-SYNC]] não tem essa porta. Contra a recomendação da sessão, que era só e-mail e tarefa manual | [[REGUA-COBRANCA]] |
| F-VR-13 | quando reconhecer multa e juros | (a) no recebimento | reusar as classes de encargo da baixa bancária; em 2027 a mora recebida entra na receita bruta do Simples, com alerta | [[REGUA-COBRANCA]] |
| F-VR-14 | baixa por perda | (a) na régua, com conta nova e gate no Lucro Real | a conta é `4.8 Perdas com Créditos de Clientes`: `4.5` já é "Tributos sobre o Lucro" nos kits; o BRIEF confere colisão em kits e contas de tenant | [[REGUA-COBRANCA]] |
| F-VR-15 | compensação AP × AR | (a) vínculo 1↔1 sugerido por `taxId`, compensação explícita | nenhum; o tema vive no PRE-ADR de `TESOURARIA` | `TESOURARIA` |
| F-VR-16 | quando lançar chargeback e MED | (a) na abertura, em `1.1.2.04` | nenhum | [[ESTORNO-PAGAMENTO]] |
| F-VR-17 | disputa perdida | (a) estorna o recibo e reabre o título | o estorno leva junto as retenções do recibo; a disputa aponta para o recibo de caixa | [[ESTORNO-PAGAMENTO]] |
| F-VR-18 | reembolso depois de pago | (a) lado receita na devolução, lado dinheiro aqui | o lado receita já existe (#1680, #1692); aqui o reembolso lança `D 1.1.2.01 / C conta do meio`; se o operador escolher crédito (F-VR-9), o valor passa para `2.1.1.02` em vez de sair | [[ESTORNO-PAGAMENTO]] |
| F-VR-19 | onde ficam sinal e compensação | (a) sinal em `PAGAMENTO-MISTO`; compensação e adiantamento a fornecedor em `TESOURARIA` | nenhum | [[PAGAMENTO-MISTO]] |

## Os dois que voltaram ao dono

Respondidos por questionário em 22/12/2026, na sessão coordenadora.

| Fork | Pergunta | Resposta do dono (literal) | Contra a recomendação? |
|---|---|---|---|
| F-VR-9 | O valor de uma venda devolvida pode ser usado como crédito em outra venda, ou só ser reembolsado? | "Reembolso ou crédito (Recomendado)": "O operador escolhe na devolução. Enquanto o reembolso não sai, o valor fica em 1.1.2.01, como hoje. Se o cliente preferir ficar com crédito, o valor vai para 2.1.1.02 e paga outra venda. Sem validade." | sim, contra a desta sessão (só reembolso na v1); a pergunta ao dono recomendava a opção escolhida |
| F-VR-12 | Por onde a régua avisa o cliente na v1? | "E-Mail e Whatsapp" | sim: a recomendada era e-mail e tarefa manual |

**F-VR-9, referência.** No Odoo (`odoo/odoo@4535287`, 20.0) o saldo da nota de crédito fica em aberto e o operador escolhe
abater em outra fatura (`js_assign_outstanding_line`) ou reembolsar. Consulta da sessão coordenadora, pela regra de
[[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]].

**F-VR-12, leitura da sessão coordenadora (escolha de rotina; grau: inferido).** O nó só fecha com os dois canais. O
BRIEF corta em fatias para o e-mail não esperar o WhatsApp. A tarefa manual continua como saída quando o cliente não tem
canal.

**Releitura com o F-VR-9 (leitura da sessão, não do dono; o BRIEF confirma).** F-VR-8: nada muda. F-VR-10: sinal e crédito de devolução no mesmo saldo, em movimentos de
tipo diferente. F-VR-11: só o movimento de sinal pode ser retido (inferido). F-VR-18: o reembolso deixa de ser o único
destino do valor devolvido.

## O que esta nota não faz

- Não é `executa`. Cada nó ainda precisa de BRIEF, e o código sai em ondas com `executa` do dono.
- Não responde as perguntas ao contador e ao advogado (P-VR-1, P-VR-2, P-VR-4, P-VR-5 (b), P-VR-8): seguem abertas no
  PRE-ADR §11.
- Não abre `TESOURARIA` nem `CONC-ADQUIRENTE`: têm PRE-ADR próprio.
