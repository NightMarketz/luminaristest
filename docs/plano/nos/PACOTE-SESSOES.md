---
id: "PACOTE-SESSOES"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Pacote por sessões: saldo contado em visitas de um serviço ou grupo, com valor por sessão, consumo por venda e vencimento"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (BE-INCR-PACOTE-SESSOES), 5 PRs, sem fork pendente. Sem `executa`, sem código. Os itens PS-2.3 a 2.6 esperam o código da devolução de pacote (E1)"
depende_de: ["[[VENDA-PARCELADA]]", "[[PACOTE-VALIDADE]]"]
autorizacao: "dono, chat, 2026-12-22, 6º questionário, à pergunta sobre o pacote por sessões (lacuna L-20261222-145541-6cf6): \"Sim, na onda 2 (Recomendado)\" (texto da opção: \"Planejo depois da devolução e da venda parcelada, porque usa as duas. A sessão vale o preço do pacote dividido pelo número de sessões. O pacote em reais continua existindo.\"). Registro em D-2026-12-22-RESPOSTAS-DOS-BRIEFS (#1748, em PR). Cobre só planejamento: PRE-ADR ou BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/migrations/**", "server/src/features/packages/**", "server/src/features/dynamicTables/domain/presets/modules/finance/PackageCatalogModule.ts", "server/src/features/dynamicTables/domain/presets/modules/finance/SalesItemsMixed.ts", "server/src/features/dynamicTables/domain/presets/modules/finance/SalesItemsServicesOnly.ts", "server/src/features/dynamicTables/rules/plugins/PackageCatalogPlugin.ts", "server/src/features/sales/services/RegisterPaymentService.ts", "server/src/features/sales/services/SalesCancellationService.ts", "server/src/features/accounting/services/bridges/SalePackageSoldBridge.ts", "server/src/features/accounting/services/bridges/saleItems.ts", "server/src/features/accounting/models/ibsCbsAntecipacao.ts", "server/src/controllers/packageBalanceController.ts", "server/src/routes/packageBalances.ts", "server/src/routes/docs/**", "my-app/features/dashboard/category-views/finance/components/packages/**", "my-app/features/dashboard/category-views/finance/components/sales/**", "my-app/lib/services/packageBalances.service.ts", "my-app/lib/services/sales.service.ts", "my-app/public/locales/**/finance_view.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/features/dynamicTables/rules/RuleRegistry.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/lib/errors.ts"]
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF BE-INCR-PACOTE-SESSOES: saldo e passivo de cliente, migração aditiva e mudança na ordem do pagamento com pacote; revisor obrigatório nos PR-0, PR-1 e PR-2 (dinheiro). PR-3 e PR-4 são tela (sonnet)"
---
# PACOTE-SESSOES — vender "10 escovas" e contar as visitas

**Estado:** `planned` — 22/12: BRIEF escrito, 5 PRs, sem fork pendente. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026, 6º questionário (campo `autorizacao`). Cobre só planejamento. **Não há `executa`.**  
**Depende de:** [[VENDA-PARCELADA]], [[PACOTE-VALIDADE]]; e a devolução de pacote (`BE-INCR-E1-DEVOLUCAO-PACOTE`, #1737, em PR)  
**Desbloqueia:** [[CONTRATOS-RECORRENTES]] (a peça de visitas contadas do plano)  
**PRs:** —  
**Régua:** onda 2. Origem: lacuna `L-20261222-145541-6cf6`.

## Docs

- `D-2026-12-22-RESPOSTAS-DOS-BRIEFS` (#1748, em PR) — a resposta do dono no 6º questionário
- [`PRE-ADR-RECEITA-RECORRENTE`](../../adr/PRE-ADR-RECEITA-RECORRENTE.md) — §3.3: o que o contrato recorrente precisa deste nó
- [`BE-INCR-PACOTE-SESSOES-brief.md`](../../accounting/BE-INCR-PACOTE-SESSOES-brief.md) — o BRIEF: desenho, simulação de R$ 100,00 em 3 sessões, 5 PRs

## O que é

Hoje o pacote é só crédito em reais: vendeu por R$ 1.000, entram R$ 1.000 de saldo
(`server/src/features/dynamicTables/domain/presets/modules/finance/PackageCatalogModule.ts:15-45`). Não há como vender
"10 escovas por R$ 800" e contar as visitas. O dono decidiu: a sessão vale o preço do pacote dividido pelo número de
sessões, e o pacote em reais continua existindo.

## O que este nó precisa entregar (os sete itens que o contrato recorrente espera)

1. **Saldo em sessões**, em Prisma, por cliente e por serviço **ou grupo de serviços**, com validade.
2. **Valor da sessão gravado em centavos** no crédito de origem: preço ÷ quantidade, com o resíduo na última.
3. **Consumo por venda**, com `D 2.1.1.01 / C 1.1.2.01` pelo valor da sessão, gravado como `Package Balance` (sem meio de
   pagamento novo: a sessão é contagem sobre o saldo em reais).
4. **Vencimento** com receita de não uso, e validade que outro módulo possa estender (o acúmulo do plano).
5. **Crédito de origem com chave própria de quem chama**: hoje o crédito nasce só de venda toda de pacote, com um
   pacote (`SalePackageSoldBridge.ts:4, 13-15`). O ciclo do contrato credita com a chave `(ciclo, peça)`.
6. **Imposto e nota** da sessão no mesmo regime do pacote em reais (antecipação de IBS e CBS, nota no uso ou no
   vencimento).
7. **Devolução** pelas regras já respondidas do pacote: o valor usado é o que foi baixado do saldo.

Os itens 1 a 5 são o mínimo para o [[CONTRATOS-RECORRENTES]] ter a peça de visitas.

## O que o BRIEF decidiu

- O pacote por sessões é o saldo em reais de hoje com um lote de sessões por compra. Não há segundo razão.
- O passivo fica em `2.1.1.01`, a conta do pacote (pergunta P-PS-1 ao contador, sem travar).
- O uso continua gravado como saldo de pacote; não nasce meio de pagamento novo.
- A comissão segue o preço do item, que é o valor da sessão. Base por tabela ou valor fixo: `L-20261222-182117-2696`.
- Sessão vencida que o cliente pede de volta: vale a resposta do pacote em reais ("O operador decide").
- Validade, devolução e nota têm uma regra só para os dois tipos (dono, chat, 22/12: "Aborda tbm"). O teste gêmeo do
  PS-2.9 (critério 25) trava isso.
- Pacote em reais que já existe não muda e não se converte.

## Fora deste nó

O plano recorrente e o seu ciclo ([[CONTRATOS-RECORRENTES]]). Pacote que mistura sessões e crédito na mesma venda.
