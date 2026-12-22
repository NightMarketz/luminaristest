---
id: "PACOTE-SESSOES"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Pacote por sessões: saldo contado em visitas de um serviço ou grupo, com valor por sessão, consumo por venda e vencimento"
estado: "planned"
estado_detalhe: "22/12: nó aberto para planejamento na onda 2. Sem PRE-ADR, sem BRIEF, sem `executa`, sem código"
depende_de: ["[[VENDA-PARCELADA]]", "[[PACOTE-VALIDADE]]"]
autorizacao: "dono, chat, 2026-12-22, 6º questionário, à pergunta sobre o pacote por sessões (lacuna L-20261222-145541-6cf6): \"Sim, na onda 2 (Recomendado)\" (texto da opção: \"Planejo depois da devolução e da venda parcelada, porque usa as duas. A sessão vale o preço do pacote dividido pelo número de sessões. O pacote em reais continua existindo.\"). Registro em D-2026-12-22-RESPOSTAS-DOS-BRIEFS (#1748, em PR). Cobre só planejamento: PRE-ADR ou BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/packages/**", "server/src/features/dynamicTables/domain/presets/modules/finance/PackageCatalogModule.ts", "server/src/features/sales/services/RegisterPaymentService.ts", "server/src/features/sales/dtos/RegisterPaymentDto.ts", "server/src/features/accounting/services/bridges/SalePackageSoldBridge.ts", "server/src/features/accounting/domain/mappers/SaleSettledMapper.ts", "my-app/features/dashboard/category-views/finance/components/sales/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/features/dynamicTables/domain/presets/fields/select/SelectPresets.ts", "server/src/jobs/accountingSyncReconcile.job.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão opus-medio: saldo e passivo de cliente, lançamento e imposto do pacote; revisor obrigatório (dinheiro). `write_set` e `registros` são previsão; o BRIEF confirma"
---
# PACOTE-SESSOES — vender "10 escovas" e contar as visitas

**Estado:** `planned` — 22/12: nó aberto para planejamento na onda 2. Sem PRE-ADR, sem BRIEF, sem `executa`  
**Autorização:** dono, chat, 22/12/2026, 6º questionário (campo `autorizacao`). Cobre só planejamento. **Não há `executa`.**  
**Depende de:** [[VENDA-PARCELADA]], [[PACOTE-VALIDADE]]; e a devolução de pacote (`BE-INCR-E1-DEVOLUCAO-PACOTE`, #1737, em PR)  
**Desbloqueia:** [[CONTRATOS-RECORRENTES]] (a peça de visitas contadas do plano)  
**PRs:** —  
**Régua:** onda 2. Origem: lacuna `L-20261222-145541-6cf6`.

## Docs

- `D-2026-12-22-RESPOSTAS-DOS-BRIEFS` (#1748, em PR) — a resposta do dono no 6º questionário
- [`PRE-ADR-RECEITA-RECORRENTE`](../../adr/PRE-ADR-RECEITA-RECORRENTE.md) — §3.3: o que o contrato recorrente precisa deste nó
- PRE-ADR ou BRIEF próprio: ainda não existe

## O que é

Hoje o pacote é só crédito em reais: vendeu por R$ 1.000, entram R$ 1.000 de saldo
(`server/src/features/dynamicTables/domain/presets/modules/finance/PackageCatalogModule.ts:15-45`). Não há como vender
"10 escovas por R$ 800" e contar as visitas. O dono decidiu: a sessão vale o preço do pacote dividido pelo número de
sessões, e o pacote em reais continua existindo.

## O que este nó precisa entregar (os sete itens que o contrato recorrente espera)

1. **Saldo em sessões**, em Prisma, por cliente e por serviço **ou grupo de serviços**, com validade.
2. **Valor da sessão gravado em centavos** no crédito de origem: preço ÷ quantidade, com o resíduo na última.
3. **Consumo por venda**: meio de pagamento "sessão", com `D 2.1.1.01 / C 1.1.2.01` pelo valor da sessão.
4. **Vencimento** com receita de não uso, e validade que outro módulo possa estender (o acúmulo do plano).
5. **Crédito de origem com chave própria de quem chama**: hoje o crédito nasce só de venda toda de pacote, com um
   pacote (`SalePackageSoldBridge.ts:4, 13-15`). O ciclo do contrato credita com a chave `(ciclo, peça)`.
6. **Imposto e nota** da sessão no mesmo regime do pacote em reais (antecipação de IBS e CBS, nota no uso ou no
   vencimento).
7. **Devolução** pelas regras já respondidas do pacote: o valor usado é o que foi baixado do saldo.

Os itens 1 a 5 são o mínimo para o [[CONTRATOS-RECORRENTES]] ter a peça de visitas.

## O que o planejamento tem de decidir

A conta do passivo das sessões (a do pacote, `2.1.1.01`, ou outra), a base da comissão na sessão e o que acontece com
sessão vencida quando o cliente pede o dinheiro de volta (o dono respondeu "O operador decide" para o pacote em reais).

## Fora deste nó

O plano recorrente e o seu ciclo ([[CONTRATOS-RECORRENTES]]). Pacote que mistura sessões e crédito na mesma venda.
