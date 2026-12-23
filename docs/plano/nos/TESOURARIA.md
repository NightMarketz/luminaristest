---
id: "TESOURARIA"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Tesouraria: conta bancária e de caixa como entidade (uma por conta folha, saldo lido do razão), conta no pagamento, transferência, caixa físico, adiantamento a fornecedor e compensação a pagar × a receber"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-DINHEIRO Accepted e os forks ratificados. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-DINHEIRO-FORKS]]", "[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[FIN-05]]", "[[F7]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Dinheiro\"); forks ratificados no mesmo dia: F-DN-1 (a); F-VR-15 (a) e F-VR-19 (a) já vinham ratificados (D-2026-12-22-DINHEIRO-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão opus-medio: migração de schema com preenchimento de dado existente e lançamento novo no razão; revisor obrigatório (dinheiro)"
write_set: ["docs/accounting/BE-INCR-TESOURARIA-brief.md", "server/src/features/accounting/models/BankAccount*.ts", "server/src/features/accounting/services/BankAccount*.ts", "server/src/features/accounting/services/TreasuryTransfer*.ts", "server/src/features/accounting/services/CashSession*.ts", "server/src/features/accounting/services/SupplierAdvance*.ts", "server/src/features/accounting/services/Netting*.ts", "server/src/features/accounting/repositories/BankAccount*.ts", "server/src/features/accounting/dtos/Treasury*.ts", "server/src/features/accounting/models/Payable.model.ts", "server/src/features/accounting/models/Receivable.model.ts", "server/src/features/accounting/models/BankSettlement.model.ts", "server/src/features/accounting/services/PayableService.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/ReconciliationService.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/features/accounting/services/StatementMappingFixture.ts", "server/src/routes/treasury.ts", "my-app/features/accounting/components/Treasury*.tsx"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/features/tenantAccess/domain/capabilities.ts"]
---
# TESOURARIA — onde está o dinheiro, por conta

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR-DINHEIRO Accepted e os forks ratificados. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-DINHEIRO-FORKS]], [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] (compensação), [[FIN-05]] e [[F7]] (extrato e conciliação que já existem)  
**Desbloqueia:** [[CONC-ADQUIRENTE]] (a conta onde a adquirente deposita), [[ALCADA-PAGAMENTO]] (adiantamento a fornecedor), [[REPASSE-PARCEIRO]] (compensação com o que o parceiro deve)  
**PRs:** —  
**Régua:** linhas 09 e 13 da `docs/mercado/REGUA-32-2026-12.md`. Onda 2 da [[FILA-ORDEM]].

## Docs

- [[D-2026-12-22-DINHEIRO-FORKS]] — a cédula, com as falas do dono
- [`PRE-ADR-DINHEIRO`](../../adr/PRE-ADR-DINHEIRO.md) — §1 (o que existe), §3.1 a §3.6 (desenho), §9 (escolhas e contas novas), §10 (incrementos T1 a T6), §11 (riscos)
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §8: o desenho da compensação (F-VR-15 (a))
- BRIEF: ainda não existe

## O que é

Hoje o sistema conhece uma conta de banco e uma de caixa por unidade, escritas no código. O nó cria a `BankAccount`,
**uma por conta folha do plano**, com saldo lido do razão. Sobre ela: escolher a conta ao pagar e ao receber um título,
transferir entre contas, abrir e conferir o caixa físico (com sangria e suprimento), adiantar a fornecedor e compensar
o que se deve com o que se tem a receber da mesma pessoa.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-DN-1 (a) | venda em dinheiro não exige caixa aberto | o esperado da sessão é o saldo do razão; a tela de venda não muda |
| F-VR-15 (a) | compensação explícita, com vínculo 1↔1 sugerido pelo `taxId` | desenho do PRE-ADR de venda, §8 |
| F-VR-19 (a) | adiantamento a fornecedor e compensação moram aqui; o sinal, não | o sinal é do [[PAGAMENTO-MISTO]] |
| diferença de caixa | respondido pelo Odoo: ajuste automático e limite opcional, desligado de fábrica | PRE-ADR §6.1 |

## O que o BRIEF tem de cobrir (PRE-ADR, base `d0d83da9c`)

1. A migração só cria tabela e coluna anulável; o preenchimento é rotina à parte, repetível. **Nenhum lançamento é
   tocado**: balancete por unidade idêntico antes e depois.
2. Efeito em mais de um lugar grava a intenção antes (molde `CANCELLING` do `PayableService`); `postEntry` abre
   transação própria.
3. Conta nova de banco ou de caixa nasce sob `1.1.1`, para o fluxo de caixa enxergar.
4. Contas novas: `1.1.2.05` e `4.9` (esta com regra de DRE no mesmo PR). Conferir colisão de novo antes de usar.
5. Rotas novas nascem "só dono"; abrem com `finance.treasury` e `finance.cashier`, capacidades que entram no catálogo do
   [[USUARIOS-DO-TENANT]].
6. A conta do meio **na venda** não muda aqui: vem do vínculo da unidade.

## Fora deste nó

Repasse ao profissional-parceiro ([[REPASSE-PARCEIRO]]); cartão ([[CONC-ADQUIRENTE]]); crédito do cliente, sinal e
escolha de banco por pagamento de venda ([[PAGAMENTO-MISTO]]); boleto e CNAB de remessa ([[F5]]); extrato automático
(`PRE-ADR-OPEN-FINANCE-EXTRATO`, Proposed); transferência entre unidades.
