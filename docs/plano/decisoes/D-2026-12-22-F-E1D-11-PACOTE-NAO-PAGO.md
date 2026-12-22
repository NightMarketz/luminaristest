---
id: "D-2026-12-22-F-E1D-11-PACOTE-NAO-PAGO"
tipo: "decisao"
dominio: "contabil"
titulo: "F-E1D-11 e F-E1D-12: pacote vencido com saldo é devolvido por decisão do operador, com motivo; pacote não pago e usado em parte cancela na hora; o cliente deve só o que foi baixado do saldo, como conta a receber, sem multa (dono, 22/12)"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, questionários 4, 5 e 6 (AskUserQuestion): 'Aqui depende da lei do consumidor'; 'Pesquise o preço por pacote, não só a lei que deve devolver o preço'; 'O que foi baixado do saldo (Recomendado)'. Ratifica o F-E1D-11. 7º questionário, F-E1D-12: 'O operador decide (Recomendado)'. Não é 'executa' do BRIEF."
atualizado: "2026-12-22"
---
# D-2026-12-22 — F-E1D-11 (pacote não pago e usado em parte) e F-E1D-12 (pacote vencido com saldo)

**Fork:** `docs/accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md` §1 e itens F1 a F5. **Lacuna:** L-20261222-133152-a06d.

**O problema.** Cliente compra um pacote de R$ 1.000,00 de saldo, não paga, usa R$ 300,00 e pede para cancelar.
Devolver só o que sobrou deixaria os R$ 300,00 devidos numa venda encerrada, e só venda `Finalized` recebe pagamento
(`server/src/features/sales/services/RegisterPaymentService.ts:62-67`).

## As respostas do dono (literais), na ordem

1. 4º questionário: "Aqui depende da lei do consumidor".
   Pesquisa: [`pesquisas-legais/cancelamento-pacote-consumidor/relatorio.md`](../../../pesquisas-legais/cancelamento-pacote-consumidor/relatorio.md).
   Conclusão: o salão cobra só o usado (CC arts. 603 e 884) e não pode prender o cancelamento ao pagamento do pacote
   inteiro (CDC arts. 39, V, e 51, IV; grau inferido, o Código não cita pacote de serviço).
2. 5º questionário, sobre o preço do usado: "Pesquise o preço por pacote, não só a lei que deve devolver o preço".
   Pesquisa de 22/12: no nosso código o pacote é **saldo em reais**; cada uso baixa o valor da venda do serviço
   (`PackageBalanceService.debitForConsumption`), então o usado já está gravado, uso a uso. No mercado: Phorest deixa
   o operador digitar o valor a devolver (página lida); MyTime não devolve usado em parte, salvo opção ligada (página
   lida); os demais, nada achado. Tribunais: nenhum precedente claro achado, numa busca só.
3. 6º questionário: "O que foi baixado do saldo (Recomendado)" — "Soma o valor real de cada uso, já gravado. Usou 3
   vezes a R$ 100, deve R$ 300. O cliente viu esse preço ao usar, então é o mais fácil de defender. Sem multa."

## O que vira

- O cancelamento (ou a devolução) acontece na hora. Não espera o pagamento.
- O saldo que sobrou sai. O usado, que é a soma do que foi baixado do saldo, vira **conta a receber** do cliente:
  um título de origem própria, aberto com D `1.1.2.03` / C `1.1.2.01`, pelo contrato de título de origem venda do
  BRIEF da `VENDA-PARCELADA` (Emenda 2 do ADR-INCR-AR, F-VP-1).
- Sem multa e sem preço avulso.
- Enquanto o código da `VENDA-PARCELADA` não está na `main`, o caso é recusado com um aviso que **não** manda receber
  o total primeiro: diz que o cliente deve só o usado e que o cancelamento chega em breve.

## F-E1D-12 — pacote pago com saldo vencido (dono, chat, 22/12/2026, 7º questionário)

**Pergunta:** pacote pago que venceu com saldo. O cliente pagou R$ 1.000, usou R$ 300, o prazo passou e ele pede os
R$ 700. Quando vence, o sistema já lança os R$ 700 como receita. O que o sistema faz?
**Resposta (literal):** "O operador decide (Recomendado)". Texto da opção: "Caso a caso, com motivo registrado. Se
devolver, o sistema desfaz a receita dos R$ 700. A validade continua valendo para quem não pede."
**Por que foi ao dono:** Odoo e ERPNext não têm regra para isso, e a lei não tem regra expressa (CDC art. 51, IV pode
ser lido contra a perda total; dossiê, ponto 5).
**O que vira:** opção (c). Sem o pedido do operador, o pacote vencido segue recusado. Com o pedido e o motivo
escrito, o vencimento é desfeito (o saldo e o passivo voltam, a receita `3.4` sai, em lançamento novo datado em
período aberto) e a devolução segue a regra normal. Itens G1 a G8 do BRIEF. A nota fiscal do valor vencido, quando
existe, não é cancelada pelo sistema: fica pendência e pergunta ao contador.

O F-E1D-13 (validade do valor que volta quando um uso é devolvido) **não** foi ao dono: foi respondido pelo Odoo
(D-2026-12-03-ODOO), na opção (b). O registro está no BRIEF, §8.

## O que esta decisão não faz

Não autoriza código: falta o `executa`. Pacote por sessões contadas é
outro planejamento (L-20261222-145541-6cf6, onda 2; o dono respondeu "Sim, na onda 2 (Recomendado)").
