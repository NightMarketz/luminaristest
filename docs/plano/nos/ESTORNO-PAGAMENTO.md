---
id: "ESTORNO-PAGAMENTO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Estorno de pagamento: chargeback, devolução do Pix (MED) e reembolso depois de pago, com lançamento na abertura da disputa e título reaberto quando o salão perde"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR Accepted e F-VR-16..18 ratificados. Vem antes da régua (Q11 (a) com a troca). Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[VENDA-PARCELADA]]", "[[PAGAMENTO-MISTO]]", "[[F5]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, Q11 (a): o estorno vem antes da régua). Ratifica F-VR-16..18 e cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão opus-medio: model novo (`PaymentDispute`), lançamentos de disputa em conta nova, estorno de recibo com retenção e reabertura de título; revisor obrigatório (dinheiro)"
---
# ESTORNO-PAGAMENTO — quando o dinheiro volta para o cliente

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR Accepted e F-VR-16..18 ratificados. Vem antes da régua (Q11 (a) com a troca). Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]; [[VENDA-PARCELADA]] (título que reabre); [[PAGAMENTO-MISTO]] (pagamento individual); [[F5]] (pontilhada: a cobrança pelo Mercado Pago já está no código)  
**Desbloqueia:** [[REGUA-COBRANCA]] (o título reaberto volta à régua)  
**PRs:** —  
**Régua:** régua F, seção F2 (Q10 (a), 22/12). Terceiro dos quatro nós.

## Docs

- [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] — a cédula
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §6 (desenho e lançamentos), §10, §12 (I-4), §13 (E-2)
- BRIEF: ainda não existe

## O que é

Hoje o provedor avisa chargeback e reembolso, e o sistema só troca o status da cobrança. Nenhum lançamento nasce disso
(`CollectionCharge.model.ts:92-93`; PRE-ADR M10). O caixa mostra dinheiro que já voltou ao cliente. É o único dos quatro
nós que deixa **número errado** hoje, e por isso vem antes da régua.

O nó registra a disputa (`PaymentDispute`), lança na abertura, e trata os dois desfechos: ganhou (o dinheiro volta) e
perdeu (o recibo é estornado e o título reabre). Trata também o reembolso que o salão decide dar depois de pago.

## Forks que valem aqui (ratificados em 22/12)

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-VR-16 (a) | lançar chargeback e MED na abertura, em `1.1.2.04` (conta nova, código livre) | — |
| F-VR-17 (a) | perdeu: estorna o recibo e reabre o título | `cancelReceipt` (`ReceivableService.ts:496`) estorna junto as retenções do recibo (#1661): o título reabre pelo caixa mais o retido; a disputa aponta para o recibo de caixa, nunca para o de retenção |
| F-VR-18 (a) | reembolso: lado receita na devolução, lado dinheiro aqui | o lado receita já existe para venda paga sem pacote (#1680, #1692); aqui o reembolso lança `D 1.1.2.01 / C conta do meio` e zera o saldo credor. Pelo F-VR-9, o operador pode escolher crédito em vez de reembolso: aí o valor vai para `2.1.1.02`, no [[PAGAMENTO-MISTO]], e não há reembolso. Pacote continua em F-E1D-3/4/5 |

## O que o BRIEF tem de cobrir

1. A perda de disputa sem título reabrível usa `4.8 Perdas com Créditos de Clientes`, a mesma conta nova do F-VR-14
   (antes `4.5`, que os kits já usam). Confira colisão nos kits e nas contas de tenant.
2. O mapa de status do Mercado Pago junta disputa aberta, perdida e ganha em um status só (PRE-ADR M18).
3. Não se sabe como o MED aparece na API do Mercado Pago (PRE-ADR §12, I-4). A disputa aceita criação manual.
4. F-VR-9 (dono, 22/12: "Reembolso ou crédito"): o reembolso só existe quando o operador o escolhe na devolução.
   Leitura da sessão, a confirmar no BRIEF: ele sai do valor que ainda está em `1.1.2.01`; se a devolução pode ser
   dividida entre reembolso e crédito, o dono não disse (ver [[PAGAMENTO-MISTO]]).
5. **Disputa perdida: o dinheiro sai uma vez só.** O PRE-ADR §6 descreve dois efeitos juntos: estornar o recibo (passo 3)
   e lançar `payment.dispute.lost` (`D 1.1.2.03 / C 1.1.2.04`). Somados à abertura (`D 1.1.2.04 / C banco`), eles baixam
   o dinheiro duas vezes e debitam `1.1.2.03` duas vezes. O BRIEF escolhe a contabilização; o F-VR-17 (a) manda reabrir o
   título, e as retenções do recebimento são estornadas junto (PRE-ADR, N6). Se nenhuma opção couber no F-VR-17, é fork.
   Cuidado: no cartão o pagamento debita `1.1.2.02` (`SaleSettledMapper.ts:41-42`), e no Pix debita o banco. Uma solução
   que fecha no Pix pode deixar saldo trocado entre banco e `1.1.2.02` no cartão já repassado.
   Teste que prova, nos dois casos (Pix; cartão já repassado): venda de R$ 200 recebida, disputa aberta e perdida → banco,
   `1.1.2.02` e `1.1.2.04` fecham em zero, e o título fica com 200 em aberto.

## Pendências externas (PRE-ADR §11)

- P-VR-6 (chargeback na base do Simples pelo caixa): sem objeto na prática, porque o go-live é em 2027.
- P-VR-8: natureza e referencial das contas `1.1.2.04` e `4.8`.

## Fora deste nó

Devolução de mercadoria e de pacote (lado receita, CMV, saldo de pacote); conciliação com a adquirente
(`CONC-ADQUIRENTE`).
