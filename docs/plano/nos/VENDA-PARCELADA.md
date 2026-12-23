---
id: "VENDA-PARCELADA"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Venda parcelada sem juros: condição de pagamento, uma parcela = um título no contas a receber, e a costura venda → título que as cobranças precisam"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (#1743), F-VR-0..4 e F-VP-1 ratificados. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731). Ratifica F-VR-0..4 e cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/lib/installmentPlan.ts", "server/src/features/dynamicTables/domain/presets/**", "server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/bridges/**", "server/src/features/accounting/services/TieOutDiagnosticService.ts", "server/src/features/accounting/services/SimplesApuracaoService.ts", "server/src/features/accounting/services/IbsCbsAssessmentService.ts", "server/src/features/accounting/services/FiscalDocumentEmissionService.ts", "server/src/features/accounting/models/**", "server/src/features/accounting/dtos/ReceivableDto.ts", "server/src/features/accounting/public/**", "server/src/features/sales/**", "server/src/controllers/dynamicTablesController.ts", "server/src/controllers/dynamicTableVersionsController.ts", "server/src/controllers/salesController.ts", "server/src/routes/sales.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "my-app/features/dashboard/category-views/finance/**", "my-app/features/accounting/components/**", "my-app/public/locales/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/docs/sales.paths.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "BRIEF em docs/accounting/BE-INCR-VENDA-PARCELADA-brief.md. Previsão opus-medio: abre título com lançamento de transferência, migra o schema de `Receivable` e emenda o ADR-INCR-AR; revisor obrigatório (dinheiro)"
---
# VENDA-PARCELADA — a venda a prazo vira título

**Estado:** `planned` — 22/12: BRIEF escrito (#1743), F-VR-0..4 e F-VP-1 ratificados. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]  
**Desbloqueia:** [[PAGAMENTO-MISTO]], [[ESTORNO-PAGAMENTO]], [[REGUA-COBRANCA]]; a cobrança do [[F5]] passa a alcançar a venda do salão  
**PRs:** —  
**Régua:** régua F, seção F2 (Q10 (a), 22/12). É o primeiro dos quatro nós (PRE-ADR §9).

## Docs

- [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] — a cédula: fork, opção e ajuste
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §2 (F-VR-0), §3 (desenho), §10 (forks), §15 (caso adversarial)
- [`ADR-INCR-AR`](../../adr/ADR-INCR-AR-accounts-receivable.md) — "Emenda de 2026-12-22" (o que muda na proibição antiga) e "Emenda 2 de 2026-12-22" (o mecanismo, F-VP-1)
- [`BE-INCR-VENDA-PARCELADA-brief.md`](../../accounting/BE-INCR-VENDA-PARCELADA-brief.md) — BRIEF de 22/12, servidor e tela, em 5 PRs. F-VP-1 ratificado em 22/12 ("Cada parcela transfere"): o `sale.finalized` não muda e cada título passa o seu valor de `1.1.2.01` para `1.1.2.03`

## O que é

Hoje a venda do salão não cria título. Ela é lançada em `1.1.2.01`, sem vencimento por parcela. Por isso boleto, Pix do
Mercado Pago, aging e régua não alcançam a venda (PRE-ADR M5 a M7).

O nó faz a venda com condição a prazo criar um `Receivable` por parcela, na conta de controle `1.1.2.03`. A receita
continua reconhecida uma vez só, pelo `sale.finalized`. Venda à vista não muda. Venda antiga não migra.

## Forks que valem aqui (ratificados em 22/12)

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-VR-0 (a) | parcela = `Receivable` em `1.1.2.03`, sem reconhecimento próprio | os cinco pontos e o teste abaixo |
| F-VR-1 (a) | condição de pagamento em DynamicTable; cálculo puro no lado Prisma | não existe `PaymentTerm`; hoje só `paymentTermDays` |
| F-VR-2 (a) | resíduo de centavos na última parcela | — |
| F-VR-3 (a) | só sem juros na v1 | com juros vira gatilho (CET e taxa, CDC arts. 52 e 54-B) |
| F-VR-4 (a) | cartão parcelado fica fora | é de `CONC-ADQUIRENTE` |

## O que o BRIEF tem de cobrir (reconferência de 22/12, `main` em `32984b0c4`)

1. `Receivable` não tem `originRef` nem parcela, e `revenueAccountId` é obrigatório mesmo com rateio `3.1`/`3.3`
   (`server/prisma/schema.prisma:1370, 1382`; verificado).
2. Devolução de venda a prazo: `SaleReturnedMapper.ts:24` credita `1.1.2.01` fixo, e a venda paga já pode ser devolvida
   (#1680; verificado).
3. `sale.settled` (ponte, reconcile e `RegisterPaymentService`) não roda em venda a prazo; o recebimento do caixa de 2026
   nasce do `sale.settled` (verificado).
4. O amarre do PDV (`TieOutDiagnosticService`) e o do AR: a venda a prazo sai de um e entra no outro (verificado em 22/10).
5. Título avulso duplicado: barrar o título criado à mão para uma venda a prazo que já gerou o seu (risco 1 da §6 do
   ADR-INCR-AR, na emenda de 22/12).
6. Teste que falharia antes: venda a prazo finalizada gera um só lançamento de receita, e
   `Σ Receivable em aberto = saldo de 1.1.2.03` depois de cada recebimento.

## Fora deste nó

Juros na venda, cartão parcelado, pagamento com mais de um meio ([[PAGAMENTO-MISTO]]) e migração de venda antiga.
