---
id: "D-2026-12-22-RECEITA-RECORRENTE-FORKS"
tipo: "decisao"
dominio: "financeiro"
titulo: "Receita recorrente e gorjeta — os 8 forks (F-RR-1..8) decididos pelo dono em 22/12; plano \"completamente custom\" lido como plano montado com peças; cartão recorrente na primeira entrega"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, 8º e 9º questionários: \"Completamente custom\"; \"Já com cartão na 1ª entrega\"; \"Só a que o cliente dá (Recomendado)\"; \"Aceitar as 8 (Recomendado)\" (itens 1, 2 e 3). Registro geral em D-2026-12-22-LIDER-DE-MERCADO (#1731). Não é executa: nenhum código"
atualizado: "2026-12-22"
---
# D-2026-12-22-RECEITA-RECORRENTE-FORKS — cédula de receita recorrente e gorjeta

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-22, questionários. Não é "executa": nenhum código.  
**Depende de:** [[D-2026-12-22-LIDER-DE-MERCADO]]  
**Desbloqueia:** [[CONTRATOS-RECORRENTES]], [[GORJETA-TAXA-SERVICO]], [[PACOTE-SESSOES]]

Desenho, pesquisa e caminhos de cada fork:
[`PRE-ADR-RECEITA-RECORRENTE`](../../adr/PRE-ADR-RECEITA-RECORRENTE.md) §6. Lei:
[`pesquisas-legais/receita-recorrente-gorjeta/relatorio.md`](../../../pesquisas-legais/receita-recorrente-gorjeta/relatorio.md).

## As falas, como foram ditas

| Fork | Pergunta | Fala literal do dono | O que vale |
|---|---|---|---|
| F-RR-1 | O ciclo do contrato vira venda ou título direto? | 9º questionário: "Aceitar as 8 (Recomendado)". Item 1 da pergunta: "cada mês do plano vira uma venda normal, para reusar nota e imposto" | (a) |
| F-RR-2 | O que o sistema faz sozinho quando o ciclo vira? | 8º questionário: "Já com cartão na 1ª entrega". Texto da opção: "Igual, mas o plano só é liberado quando o cartão recorrente estiver pronto. Entrega mais completa e mais tarde." | (b): venda, título e cobrança sozinhos; a nota espera uma pessoa |
| F-RR-3 | O que o plano entrega a cada ciclo? | 8º questionário, campo livre: "Completamente custom". As opções oferecidas eram: os três com visitas primeiro; os três com mensalidade primeiro; só mensalidade fixa | **leitura da sessão** (abaixo) |
| F-RR-4 | Cancelar no meio de um ciclo já cobrado? | 9º questionário, item 3: "Cancelar o plano no meio do mês pago vale até o fim do mês, sem multa e sem devolução automática, como no ERPNext" | (a) |
| F-RR-5 | Como o preço de um contrato em curso sobe? | 9º questionário, item 2: "O preço de contrato em curso só sobe no aniversário de 12 meses, com aviso e valor digitado; a lei anula reajuste antes de um ano" | (a) |
| F-RR-6 | Cartão recorrente entra agora? | 8º questionário: "Já com cartão na 1ª entrega" | (b) |
| F-RR-7 | Que gorjeta o sistema aceita? | 8º questionário: "Só a que o cliente dá (Recomendado)". Texto da opção: "Digitada no pagamento e repassada inteira a quem atendeu: ao funcionário pela folha, ao parceiro junto com a cota dele, sem dividir com o salão. O salão paga a taxa do cartão e os encargos." | (a) |
| F-RR-8 | A gorjeta do parceiro entra na cota-parte? | a mesma fala | (a): 100% do profissional |

## "Completamente custom": o que o dono disse e o que a sessão leu

**O dono disse só as duas palavras.** Tudo abaixo é **leitura da sessão**, adotada por
delegação dele no mesmo dia ("Decide os outros por mim"):

- o sistema não oferece tipos fechados de plano; oferece peças, e o salão combina quantas quiser;
- plano = preço + ciclo + lista de peças;
- as peças são cinco: visitas contadas de um serviço ou grupo, serviço ilimitado, crédito em reais que vence no ciclo,
  desconto em outros itens e mensalidade sem contagem;
- o salão escolhe a combinação e os parâmetros; a receita de cada peça, o rateio do preço, o imposto, o vencimento do
  saldo e o reajuste são regra fixa (PRE-ADR §2 e §3.2).

## O que não foi ao dono, e por quê

| Ponto | Como ficou | Por quê |
|---|---|---|
| Onde o cliente informa o cartão (era F-RR-9) | na página do Mercado Pago, por link ou QR | escolha de rotina, reversível e a de menor risco |
| Baixa do título pago no cartão (era F-RR-10) | não baixa sozinha; sai pela conciliação | já é decisão do dono: resposta 20 de 10/09 (PP-D5 do `ADR-INCR-PAYMENT-PROVIDER-COLLECTION`). Vale até ele mudar |
| Troca de plano no meio do ciclo | entra no ciclo seguinte | leitura da sessão: o ERPNext não responde, e a fala do F-RR-4 cita só o cancelamento |

## Um dado corrigido

A pergunta do cartão dizia ao dono: "4 novas tentativas em 10 dias quando o cartão recusa". Veio de uma busca. As
páginas do Mercado Pago lidas em 22/12 dizem só "Tentativas automáticas se uma cobrança for recusada", sem número e sem
prazo. A resposta do dono não dependia do número.

## O que segue aberto fora do sistema

Dez perguntas ao contador (PRE-ADR §10), cada uma com a leitura adotada e o que muda se a resposta for outra. Nenhuma
segura o planejamento.
