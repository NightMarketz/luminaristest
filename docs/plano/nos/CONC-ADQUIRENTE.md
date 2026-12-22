---
id: "CONC-ADQUIRENTE"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Conciliação de adquirente: cadastro da maquininha e das taxas, agenda de recebíveis de cartão por parcela, extrato por planilha e baixa da conta do cartão com a taxa separada"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-DINHEIRO Accepted e os forks ratificados. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-DINHEIRO-FORKS]]", "[[TESOURARIA]]", "[[PAGAMENTO-MISTO]]", "[[ESTORNO-PAGAMENTO]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Dinheiro\"); forks ratificados no mesmo dia: F-DN-3 (a) e F-DN-4 (a); F-VR-4 (a) já vinha ratificado (D-2026-12-22-DINHEIRO-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão opus-medio: subrazão novo com conta de controle e leitura de arquivo externo; revisor obrigatório (dinheiro). O incremento do extrato espera arquivos reais de adquirente"
write_set: ["docs/accounting/BE-INCR-CONC-ADQUIRENTE-brief.md", "server/src/features/accounting/models/CardAcquirer*.ts", "server/src/features/accounting/models/CardReceivable*.ts", "server/src/features/accounting/services/CardAcquirer*.ts", "server/src/features/accounting/services/CardReceivable*.ts", "server/src/features/accounting/services/AcquirerStatement*.ts", "server/src/features/accounting/services/AcquirerPayout*.ts", "server/src/features/accounting/services/bridges/SaleCardReceivableBridge.ts", "server/src/lib/acquirerStatement.ts", "server/src/features/accounting/services/CashForecastReportService.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/routes/cardAcquirers.ts", "my-app/features/accounting/components/CardAcquirer*.tsx"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts"]
---
# CONC-ADQUIRENTE — o que a maquininha deve e o que ela pagou

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR-DINHEIRO Accepted e os forks ratificados. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-DINHEIRO-FORKS]], [[TESOURARIA]] (conta onde a adquirente deposita), [[PAGAMENTO-MISTO]] (a linha do pagamento, onde entram adquirente, bandeira, parcelas e NSU), [[ESTORNO-PAGAMENTO]] (pontilhada: só o chargeback)  
**Desbloqueia:** `CONCILIACAO-QUATRO-VIAS` (a via do cartão)  
**PRs:** —  
**Régua:** linha 15 da `docs/mercado/REGUA-32-2026-12.md`. Onda 3 da [[FILA-ORDEM]].

## Docs

- [[D-2026-12-22-DINHEIRO-FORKS]] — a cédula, com as falas do dono
- [`PRE-ADR-DINHEIRO`](../../adr/PRE-ADR-DINHEIRO.md) — §1 (E8 a E12), §4 (desenho e lançamentos), §10 (incrementos A1 a A4), §11 (riscos)
- BRIEF: ainda não existe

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

## O que o BRIEF tem de cobrir

1. Amarre: saldo de `1.1.2.02` = Σ (bruto − taxa confirmada) das parcelas abertas + Σ ajustes abertos + saldo "sem
   agenda", depois de cada passo.
   **Cancelamento:** o estorno do pagamento credita a conta pelo bruto (`SaleReversalBridge.ts:97-104`). Antes da taxa e
   do repasse, as parcelas vão a `CANCELLED`; com taxa confirmada ou com repasse, o cancelamento é recusado antes do
   estorno (PRE-ADR §4, tabela do cancelamento).
2. A taxa não pode ser lançada duas vezes (pelo extrato da adquirente e pela baixa bancária).
3. Saldo antigo de `1.1.2.02`, anterior à agenda: tela de saldo inicial.
4. **Não se guarda número de cartão.** Só NSU, código de autorização e bandeira.
5. O incremento do extrato (A2) não começa sem arquivos reais (`L-20261213-044135-2d8a`); a baixa pelo extrato bancário
   (A3) vem antes, porque não depende deles.
6. Conta nova `4.3.5` (desconto de antecipação); a taxa usa a `4.6`, que já existe.

## Fora deste nó

Ligação direta com a maquininha (TEF ou API); split de IBS e CBS no repasse da adquirente; juros ao cliente.
