---
id: "TESOURARIA"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Tesouraria: conta bancária e de caixa como entidade (uma por conta folha, saldo lido do razão), conta no pagamento, transferência, caixa físico, adiantamento a fornecedor e compensação a pagar × a receber"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito ([`BE-INCR-TESOURARIA`](../../accounting/BE-INCR-TESOURARIA-brief.md)): 10 PRs (PR-0 a PR-9), 39 critérios em Dado/Quando/Então e 7 de checklist, nenhum fork novo. Revisto contra o PRE-ADR pós-revisão do #1753 (c58f468c7): folha fora de 1.1.1 não vira conta, mês fechado na retomada cancela com alerta, clientKey no adiantamento. Adiantamento por serviço a fornecedor com retenção é recusado na v1 (IN RFB 2.356/2026 art. 10 de 2027 em diante; IN SRF 459/2004 art. 1º § 7º II até 31/12/2026); reter no adiantamento está na caixa (L-20261222-165252-1bfd). Sem `executa`, sem código. O PR-9 (abrir ao funcionário) espera o UT-3 do USUARIOS-DO-TENANT"
depende_de: ["[[D-2026-12-22-DINHEIRO-FORKS]]", "[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[FIN-05]]", "[[F7]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. Dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Dinheiro\"); forks ratificados no mesmo dia: F-DN-1 (a); F-VR-15 (a) e F-VR-19 (a) já vinham ratificados (D-2026-12-22-DINHEIRO-FORKS). Cobre só documento: esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF §6: migração de schema, rotina de preenchimento sobre dado existente, lançamento novo no razão e retomada em três serviços de dinheiro; revisor obrigatório em todos os PRs. PR-4 e PR-8 (tela) cabem em sonnet-alto"
write_set: ["docs/accounting/BE-INCR-TESOURARIA-brief.md", "server/prisma/migrations/**", "server/src/features/accounting/models/Treasury.model.ts", "server/src/features/accounting/models/BankSettlement.model.ts", "server/src/features/accounting/models/Payable.model.ts", "server/src/features/accounting/models/Receivable.model.ts", "server/src/features/accounting/dtos/Treasury*.ts", "server/src/features/accounting/dtos/AccountingScopeSettingsDto.ts", "server/src/features/accounting/repositories/BankAccount*.ts", "server/src/features/accounting/repositories/TreasuryTransfer*.ts", "server/src/features/accounting/repositories/CashSession*.ts", "server/src/features/accounting/repositories/SupplierAdvance*.ts", "server/src/features/accounting/repositories/CounterpartyLink*.ts", "server/src/features/accounting/repositories/Netting*.ts", "server/src/features/accounting/services/BankAccountService.ts", "server/src/features/accounting/services/SettlementAccountResolver.ts", "server/src/features/accounting/services/TreasuryAccountsResolver.ts", "server/src/features/accounting/services/TreasuryTransferService.ts", "server/src/features/accounting/services/CashSessionService.ts", "server/src/features/accounting/services/SupplierAdvanceService.ts", "server/src/features/accounting/services/CounterpartyLinkService.ts", "server/src/features/accounting/services/NettingService.ts", "server/src/features/accounting/services/PayableService.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/BankSettlementService.ts", "server/src/features/accounting/services/ReconciliationService.ts", "server/src/features/accounting/services/AccountingScopeSettingsService.ts", "server/src/features/accounting/policies/AccountingPolicy.ts", "server/src/controllers/treasuryController.ts", "server/src/routes/treasury.ts", "server/src/routes/docs/treasury.paths.ts", "server/src/jobs/backfillBankAccountsCli.ts", "my-app/lib/services/treasury.service.ts", "my-app/features/accounting/components/Treasury*.tsx", "my-app/features/accounting/components/CashSession*.tsx", "my-app/features/accounting/components/SupplierAdvance*.tsx", "my-app/features/accounting/components/Netting*.tsx", "my-app/features/accounting/components/AccountsPayablePanel.tsx", "my-app/features/accounting/components/AccountsReceivablePanel.tsx", "my-app/features/accounting/components/ReconciliationPanel.tsx", "my-app/features/accounting/AccountingView.tsx", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json", "server/src/features/accounting/services/PostingService.ts"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/features/tenantAccess/domain/capabilities.ts", "server/src/jobs/accountingSyncReconcile.job.ts"]
---
# TESOURARIA — onde está o dinheiro, por conta

**Estado:** `planned` — 22/12: BRIEF escrito (10 PRs, nenhum fork novo). Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-DINHEIRO-FORKS]], [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] (compensação), [[FIN-05]] e [[F7]] (extrato e conciliação que já existem)  
**Desbloqueia:** [[CONC-ADQUIRENTE]] (a conta onde a adquirente deposita), [[ALCADA-PAGAMENTO]] (adiantamento a fornecedor), [[REPASSE-PARCEIRO]] (compensação com o que o parceiro deve)  
**PRs:** —  
**Régua:** linhas 09 e 13 da `docs/mercado/REGUA-32-2026-12.md`. Onda 2 da [[FILA-ORDEM]].

## Docs

- [[D-2026-12-22-DINHEIRO-FORKS]] — a cédula, com as falas do dono
- [`PRE-ADR-DINHEIRO`](../../adr/PRE-ADR-DINHEIRO.md) — §1 (o que existe), §3.1 a §3.6 (desenho), §9 (escolhas e contas novas), §10 (incrementos T1 a T6), §11 (riscos)
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §8: o desenho da compensação (F-VR-15 (a))
- [`BE-INCR-TESOURARIA`](../../accounting/BE-INCR-TESOURARIA-brief.md) — o BRIEF: 10 PRs, fichas, critérios de aceite e write-set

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
4. Contas novas: `1.1.2.05` e `4.9`. Conferir colisão de novo antes de usar. (O BRIEF leu o código: `4.9` cai na
   regra de despesa por natureza e não precisa de regra nova de DRE; as duas contas são resolvidas por configuração da
   unidade, fora do plano padrão.)
5. Rotas novas nascem "só dono"; abrem com `finance.treasury` e `finance.cashier`, capacidades que entram no catálogo do
   [[USUARIOS-DO-TENANT]].
6. A conta do meio **na venda** não muda aqui: vem do vínculo da unidade.

## Fora deste nó

Repasse ao profissional-parceiro ([[REPASSE-PARCEIRO]]); cartão ([[CONC-ADQUIRENTE]]); crédito do cliente, sinal e
escolha de banco por pagamento de venda ([[PAGAMENTO-MISTO]]); boleto e CNAB de remessa ([[F5]]); extrato automático
(`PRE-ADR-OPEN-FINANCE-EXTRATO`, Proposed); transferência entre unidades.
