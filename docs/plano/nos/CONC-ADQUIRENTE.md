---
id: "CONC-ADQUIRENTE"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Conciliação de adquirente: cadastro da maquininha e das taxas, agenda de recebíveis de cartão por parcela, extrato por planilha e baixa da conta do cartão com a taxa separada"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito ([`BE-INCR-CONC-ADQUIRENTE`](../../accounting/BE-INCR-CONC-ADQUIRENTE-brief.md)): 12 PRs (PR-0 a PR-11), 43 critérios em Dado/Quando/Então e 6 de checklist, nenhum fork pendente (F-CA-1 ratificado em (b): a contestação de cartão credita sempre a conta do cartão). PR-7 a PR-9 (extrato) esperam arquivos reais de 2 adquirentes (L-20261213-044135-2d8a); o PR-10 espera o ESTORNO-PAGAMENTO; o PR-11, o UT-3. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-DINHEIRO-FORKS]]", "[[TESOURARIA]]", "[[PAGAMENTO-MISTO]]", "[[ESTORNO-PAGAMENTO]]?"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. Dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Dinheiro\"); forks ratificados no mesmo dia: F-DN-3 (a) e F-DN-4 (a) (D-2026-12-22-DINHEIRO-FORKS) e F-CA-1 (b), \"Aceitar as 3 (Recomendado)\" (D-2026-12-22-RESPOSTAS-DOS-BRIEFS); F-VR-4 (a) já vinha ratificado. Cobre só documento: esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF §7: migração de schema, subrazão novo amarrado a conta de controle, lançamento novo no razão, retomada por passe e leitura de arquivo externo; revisor obrigatório em todos os PRs (dinheiro). PR-5, PR-6 e PR-9 (tela) cabem em sonnet-alto"
write_set: ["docs/accounting/BE-INCR-CONC-ADQUIRENTE-brief.md", "pesquisas-legais/conc-adquirente-extrato/**", "server/prisma/migrations/**", "server/src/features/accounting/models/CardAcquirer.model.ts", "server/src/features/accounting/dtos/CardAcquirer*.ts", "server/src/features/accounting/dtos/AcquirerPayoutDto.ts", "server/src/features/accounting/dtos/AcquirerStatementDto.ts", "server/src/features/accounting/dtos/AccountingScopeSettingsDto.ts", "server/src/features/accounting/services/AccountingScopeSettingsService.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/features/accounting/repositories/CardAcquirer*.ts", "server/src/features/accounting/repositories/CardReceivable*.ts", "server/src/features/accounting/repositories/AcquirerPayout*.ts", "server/src/features/accounting/repositories/AcquirerStatement*.ts", "server/src/features/accounting/services/CardAcquirerService.ts", "server/src/features/accounting/services/CardAccountsResolver.ts", "server/src/features/accounting/services/CardReceivableService.ts", "server/src/features/accounting/services/AcquirerPayoutService.ts", "server/src/features/accounting/services/AcquirerStatementService.ts", "server/src/features/accounting/services/AcquirerStatementMatchService.ts", "server/src/features/accounting/services/CardLedgerMirrorService.ts", "server/src/features/accounting/services/bridges/SaleCardReceivableBridge.ts", "server/src/features/accounting/public/CardReceivablePort.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/CashForecastReportService.ts", "server/src/features/accounting/policies/AccountingPolicy.ts", "server/src/features/accounting/__tests__/fixtures/acquirer/**", "server/src/features/sales/services/SalePaymentService.ts", "server/src/lib/cardFees.ts", "server/src/lib/acquirerPayoutMath.ts", "server/src/lib/acquirerStatement.ts", "server/src/controllers/cardAcquirersController.ts", "server/src/routes/cardAcquirers.ts", "server/src/routes/docs/card-acquirers.paths.ts", "my-app/lib/services/cardAcquirers.service.ts", "my-app/features/accounting/components/CardAcquirer*.tsx", "my-app/features/accounting/components/CardReceivable*.tsx", "my-app/features/accounting/components/CardsPanel.tsx", "my-app/features/accounting/components/AcquirerPayout*.tsx", "my-app/features/accounting/components/AcquirerStatement*.tsx", "my-app/features/accounting/components/CashForecastPanel.tsx", "my-app/features/accounting/AccountingView.tsx", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json", "server/src/features/accounting/services/bridges/SaleSettlementBridge.ts", "server/src/features/accounting/services/bridges/SaleReversalBridge.ts", "server/src/features/accounting/services/PostingService.ts"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/jobs/accountingSyncReconcile.job.ts"]
---
# CONC-ADQUIRENTE — o que a maquininha deve e o que ela pagou

**Estado:** `planned` — 22/12: BRIEF escrito (12 PRs, nenhum fork pendente). Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-DINHEIRO-FORKS]], [[TESOURARIA]] (conta onde a adquirente deposita), [[PAGAMENTO-MISTO]] (a linha do pagamento, onde entram adquirente, bandeira, parcelas e NSU), [[ESTORNO-PAGAMENTO]] (pontilhada: só o chargeback)  
**Desbloqueia:** `CONCILIACAO-QUATRO-VIAS` (a via do cartão)  
**PRs:** —  
**Régua:** linha 15 da `docs/mercado/REGUA-32-2026-12.md`. Onda 3 da [[FILA-ORDEM]].

## Docs

- [[D-2026-12-22-DINHEIRO-FORKS]] — a cédula, com as falas do dono
- [`PRE-ADR-DINHEIRO`](../../adr/PRE-ADR-DINHEIRO.md) — §1 (E8 a E12), §4 (desenho e lançamentos), §10 (incrementos A1 a A4), §11 (riscos)
- BRIEF: [`BE-INCR-CONC-ADQUIRENTE`](../../accounting/BE-INCR-CONC-ADQUIRENTE-brief.md) — 12 PRs; F-CA-1 ratificado em (b), cédula [[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]]
- Dossiê legal: [`conc-adquirente-extrato`](../../../pesquisas-legais/conc-adquirente-extrato/relatorio.md)

## O que é

Toda venda em cartão debita `1.1.2.02` pelo valor bruto, e hoje nada baixa essa conta. O nó cria a agenda de recebíveis
de cartão, uma linha por parcela, lê o extrato da adquirente, lança a taxa na data da venda e baixa a conta quando o
dinheiro chega ao banco. A taxa cobrada é comparada com a contratada.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-DN-3 (a) | o extrato entra primeiro por planilha com colunas mapeadas | mapeamento salvo por adquirente; sobrepor arquivos é normal, a linha repetida é ignorada |
| F-DN-4 (a) | NSU opcional | sem NSU, o sistema sugere por data, valor e bandeira; uma pessoa confirma |
| F-VR-4 (a) | cartão parcelado é recebível de adquirente, sem título por cliente | a agenda é por parcela |
| F-CA-1 (b) | a contestação de cartão credita sempre a conta do cartão, pelo bruto | a agenda espelha a partida como linha negativa e a baixa quando a maquininha desconta, no repasse ou no banco |

## O que o BRIEF tem de cobrir

1. Amarre, depois de cada passo: saldo da conta do cartão = Σ (bruto − taxa lançada) das parcelas abertas + Σ ajustes
   abertos (contestação, reembolso e os estornos deles, com sinal) + "sem agenda" (o que veio antes da agenda).
   **Cancelamento:** o estorno do pagamento credita a conta pelo bruto (`SaleReversalBridge.ts:97-104`). Antes da taxa e
   do repasse, as parcelas vão a `CANCELLED`; com taxa confirmada ou com repasse, o cancelamento é recusado antes do
   estorno (PRE-ADR §4, tabela do cancelamento).
2. A taxa não pode ser lançada duas vezes (pelo extrato da adquirente e pela baixa bancária).
3. Saldo antigo de `1.1.2.02`, anterior à agenda: tela de saldo inicial.
4. **Não se guarda número de cartão.** Só NSU, código de autorização e bandeira.
5. O incremento do extrato (A2) não começa sem arquivos reais (`L-20261213-044135-2d8a`); a baixa pelo extrato bancário
   (A3) vem antes, porque não depende deles.
6. Conta nova `4.3.5` (desconto de antecipação); a taxa usa a `4.6`, que já existe.

## O que o BRIEF mudou em relação ao PRE-ADR

- A conta baixada é a folha que o pagamento debitou (o vínculo da unidade pode apontar outra que não `1.1.2.02`).
- Taxa lançada por parcela. Contestação e reembolso no cartão viram linha negativa na agenda, lida do razão.
- O fluxo de caixa de unidade sem agenda fica como hoje; não se projeta cartão por prazo fixo.
- Venda antiga em cartão, do início da agenda em diante, entra na agenda. O estorno do `sale.settled` (cancelamento)
  marca as parcelas antes e não estorna por cima de taxa lançada ou de parcela repassada.
- A devolução de venda em cartão não é barrada hoje (o PRE-ADR dizia que era) e não lê a agenda.

## Fora deste nó

Ligação direta com a maquininha (TEF ou API); split de IBS e CBS no repasse da adquirente; juros ao cliente.
