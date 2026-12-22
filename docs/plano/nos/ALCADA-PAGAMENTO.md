---
id: "ALCADA-PAGAMENTO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Alçada de pagamento: saída de dinheiro para fora da empresa, feita por funcionário e acima de um valor, vira pedido que outra pessoa aprova"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (`docs/accounting/BE-INCR-ALCADA-PAGAMENTO-brief.md`): 7 PRs, 40 critérios, 1 fork pendente (F-AL-1, só trava o PR-6). PR-0 a PR-3 esperam o PR-0 da tesouraria; PR-4 espera o UT-3; PR-5, o adiantamento da tesouraria; PR-6, o reembolso. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-DINHEIRO-FORKS]]", "[[USUARIOS-DO-TENANT]]", "[[FIN-01]]", "[[TESOURARIA]]?", "[[ESTORNO-PAGAMENTO]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Dinheiro\"); forks ratificados no mesmo dia: F-DN-5 (b) (D-2026-12-22-DINHEIRO-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF §6: gate de segregação dentro da transação, execução retomável com estado EXECUTING e chave contra pagamento em dobro, mudança em PayableService; revisor obrigatório em todos os PRs (dinheiro e acesso). PR-3 (tela) cabe em sonnet-alto"
write_set: ["docs/accounting/BE-INCR-ALCADA-PAGAMENTO-brief.md", "server/prisma/migrations/**", "server/src/features/accounting/models/PaymentRequest.model.ts", "server/src/features/accounting/dtos/PaymentRequestDto.ts", "server/src/features/accounting/repositories/PaymentRequest*.ts", "server/src/features/accounting/repositories/PaymentApprovalPolicy*.ts", "server/src/features/accounting/services/PaymentRequest*.ts", "server/src/features/accounting/services/PaymentApproval*.ts", "server/src/features/accounting/services/*RequestExecutor.ts", "server/src/features/accounting/policies/AccountingPolicy.ts", "server/src/features/accounting/services/PayableService.ts", "server/src/features/accounting/repositories/PayableRepository.ts", "server/src/features/accounting/services/BankSettlementService.ts", "server/src/features/accounting/services/SupplierAdvanceService.ts", "server/src/features/accounting/dtos/ReconcilePendingDto.ts", "server/src/controllers/paymentRequestController.ts", "server/src/routes/paymentRequests.ts", "server/src/routes/docs/payment-requests.paths.ts", "my-app/lib/services/paymentRequests.service.ts", "my-app/features/accounting/components/PaymentRequest*.tsx", "my-app/features/accounting/components/PaymentApprovalLimitCard.tsx", "my-app/features/accounting/components/DirectPaymentsReport.tsx", "my-app/features/accounting/components/AccountsPayablePanel.tsx", "my-app/features/accounting/AccountingView.tsx", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/features/tenantAccess/domain/capabilities.ts", "server/src/jobs/accountingSyncReconcile.job.ts"]
---
# ALCADA-PAGAMENTO — quem paga não aprova

**Estado:** `planned` — 22/12: BRIEF escrito (`docs/accounting/BE-INCR-ALCADA-PAGAMENTO-brief.md`): 7 PRs, 40 critérios, 1 fork pendente (F-AL-1, só trava o PR-6). PR-0 a PR-3 esperam o PR-0 da tesouraria; PR-4 espera o UT-3; PR-5, o adiantamento da tesouraria; PR-6, o reembolso. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-DINHEIRO-FORKS]], [[USUARIOS-DO-TENANT]] (fase UT-3: capacidades nas policies; sem funcionário a alçada não tem efeito), [[FIN-01]]; pontilhadas: [[TESOURARIA]] (adiantamento a fornecedor) e [[ESTORNO-PAGAMENTO]] (reembolso a cliente)  
**Desbloqueia:** —  
**PRs:** —  
**Régua:** linha 19 da `docs/mercado/REGUA-32-2026-12.md`. Onda 4 da [[FILA-ORDEM]].

## Docs

- [[D-2026-12-22-DINHEIRO-FORKS]] — a cédula, com as falas do dono
- [`PRE-ADR-DINHEIRO`](../../adr/PRE-ADR-DINHEIRO.md) — §1 (E22, E23), §5 (desenho), §6.2 (contexto dos ERPs, busca incompleta), §10 (incremento L1)
- BRIEF: [`BE-INCR-ALCADA-PAGAMENTO-brief.md`](../../accounting/BE-INCR-ALCADA-PAGAMENTO-brief.md) — 7 PRs; fork F-AL-1 pendente (reembolso de crédito: o que somar); lacunas `L-20261222-180433-8fd7`, `L-20261222-180433-d9a2` e `L-20261222-180434-b553`

## O que é

Hoje a dupla aprovação vale só para lançamento contábil. O nó faz o pagamento de funcionário, acima de um limite da
unidade, virar um pedido. Outra pessoa aprova, e a aprovação executa o pagamento com o conteúdo guardado.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-DN-5 (b) | passa pela alçada toda saída para fora da empresa | pagamento de título, adiantamento a fornecedor e reembolso a cliente. Sangria e transferência ficam de fora |
| F-AL-1 | **pendente** (BRIEF §8) | no reembolso de crédito do cliente, o que se soma ao valor para comparar com o limite. Recomendado: reembolsos dos últimos 30 dias. Só trava o PR-6 |

## O que o BRIEF tem de cobrir

1. O dono paga direto: a segregação só é cobrada de quem não é o dono (`AccountingPolicy.ts:287-289`).
2. Quem pediu não aprova, checado dentro da transação. Um pedido vivo por alvo.
3. Aprovado e não executado: estado visível e retomável; o id do pedido é a chave de idempotência do pagamento.
4. Pedido velho (saldo mudou) responde 400, nunca 401.
5. A alçada compara o maior entre o valor do pagamento e o valor original do título. Vários títulos pequenos passam por
   baixo: limite declarado da v1.
6. Adiantamento e reembolso só entram quando os nós deles existirem; a primeira entrega pode cobrir só o título, com os
   outros dois alvos previstos no contrato.

## O que o BRIEF mudou em relação ao PRE-ADR

1. O limite mora em tabela própria, só do dono: `AccountingScopeSettings` é governada pelo contador.
2. O valor comparado no título é o valor original (o pagamento nunca passa dele).
3. A chave contra pagamento em dobro é a `PayablePayment.originKey` da tesouraria.
4. Estado `EXECUTING` entre aprovado e executado.
5. Quem aprova pode informar a data efetiva do pagamento.
6. A baixa pelo extrato usa o mesmo serviço de pagamento: a exceção é escrita e só esse chamador a alcança.

## Fora deste nó

Confirmação de baixa que vem do extrato bancário (o dinheiro já saiu); aprovação em mais de um nível; limite por
fornecedor ou por natureza de despesa.
