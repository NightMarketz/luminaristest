---
id: "REPASSE-PARCEIRO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Repasse ao profissional-parceiro: a cota do parceiro sai da receita do salão já na venda e vira dívida de repasse; devolução devolve a cota; fechamento por período gera o título a pagar"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (`BE-INCR-REPASSE-PARCEIRO-brief.md`, 7 PRs, 37 critérios e a tela). Sem fork pendente: F-RP-1 respondido em 22/12 (parceiro sem CNPJ: recusa e explica). Sem `executa`, sem código. P-DN-1 segue com o contador e não trava"
depende_de: ["[[D-2026-12-22-DINHEIRO-FORKS]]", "[[VENDA-PARCELADA]]", "[[X14]]", "[[KIT-SETOR]]", "[[TESOURARIA]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Dinheiro\"); forks ratificados no mesmo dia: F-DN-2 (a) (D-2026-12-22-DINHEIRO-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF pronto. 7 PRs; PR-2 e PR-4 em sessão própria. Muda o lançamento do `sale.finalized` e do `sale.returned`, o intérprete do vínculo, o amarre fiscal e o `PayableService`; revisor obrigatório em todos (dinheiro e lei)"
write_set: ["docs/accounting/BE-INCR-REPASSE-PARCEIRO-brief.md", "pesquisas-legais/repasse-parceiro-cota-e-retencao/**", "server/prisma/migrations/*repasse_parceiro*/**", "server/src/features/accounting/models/Payable.model.ts", "server/src/features/accounting/models/PartnerShare.model.ts", "server/src/features/accounting/dtos/PartnerPayoutDto.ts", "server/src/features/accounting/dtos/SimplesDto.ts", "server/src/features/accounting/ports/AccountingSyncPort.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/features/accountingBinding/models/types.ts", "server/src/features/accounting/domain/mappers/revenueSplit.ts", "server/src/features/accounting/domain/mappers/partnerShareSplit.ts", "server/src/features/accounting/domain/mappers/partnerShare.ts", "server/src/features/accounting/public/revenueSplit.ts", "server/src/features/accountingBinding/domain/archetypes/RevenueRecognitionArchetype.ts", "server/src/features/accountingBinding/domain/archetypes/ReversalArchetype.ts", "server/src/features/accountingBinding/domain/interpreter/interpret.ts", "server/src/features/accountingBinding/domain/fixtures/saleBinding.ts", "server/src/features/sectorKits/**", "server/src/features/accounting/services/AccountingSyncService.ts", "server/src/features/accounting/repositories/IPartnerShareRepository.ts", "server/src/features/accounting/repositories/PartnerShareRepository.ts", "server/src/features/accounting/services/PartnerShareService.ts", "server/src/features/accounting/services/bridges/saleEvent.ts", "server/src/features/accounting/services/bridges/SaleSalesAccountingBridge.ts", "server/src/features/accounting/services/bridges/SaleReversalBridge.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/features/accounting/services/ReceitaFiscalService.ts", "server/src/features/accounting/repositories/ReceitaFiscalRepository.ts", "server/src/features/accounting/models/taxOptimizationAlertas.ts", "server/src/features/accounting/services/PayableService.ts", "server/src/features/accounting/repositories/PayableRepository.ts", "server/src/features/accounting/services/SaleReceivedReader.ts", "server/src/features/accounting/services/PartnerPayoutService.ts", "server/src/features/accounting/repositories/PartnerPayoutRepository.ts", "server/src/features/accounting/policies/*AccountingPolicy.ts", "server/src/controllers/partnerPayoutController.ts", "server/src/routes/partnerPayouts.ts", "server/src/routes/docs/accounting.partnerPayouts.paths.ts", "server/src/features/accounting/services/SimplesEntradasService.ts", "server/src/features/accounting/services/TieOutDiagnosticService.ts", "server/src/features/accounting/services/ReceivableService.ts", "my-app/features/accounting/components/PartnerPayouts*.tsx", "my-app/features/accounting/hooks/usePartnerPayouts.ts", "my-app/features/accounting/lib/partnerPayoutsApi.ts", "my-app/features/accounting/AccountingView.tsx", "my-app/features/accounting/components/SimplesParceriasPanel.tsx", "my-app/features/accounting/lib/simplesForms.ts", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts"]
---
# REPASSE-PARCEIRO — a parte do parceiro não é receita do salão

**Estado:** `planned` — 22/12: BRIEF escrito (`BE-INCR-REPASSE-PARCEIRO-brief.md`, 7 PRs, 37 critérios e a tela). Sem fork pendente: F-RP-1 respondido em 22/12 (parceiro sem CNPJ: recusa e explica). Sem `executa`, sem código. P-DN-1 segue com o contador e não trava  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-DINHEIRO-FORKS]], [[VENDA-PARCELADA]] (mexe no mesmo lançamento da venda; entra depois), [[X14]] (contrato de parceria e subrazão fiscal, já na `main`), [[KIT-SETOR]] (recompilar o vínculo das unidades); pontilhada: [[TESOURARIA]] (compensar o repasse com o que o parceiro deve)  
**Desbloqueia:** linha 10 da régua  
**PRs:** —  
**Régua:** linha 10 da `docs/mercado/REGUA-32-2026-12.md`. Sem onda na [[FILA-ORDEM]]: nasceu da resposta do dono em 22/12.

**Por que nó próprio.** O PRE-ADR punha o repasse como último incremento de `TESOURARIA`. A resposta do dono, "Já na
venda", faz a peça mudar o lançamento da venda. Isso não é tesouraria, espera o contador, e pede revisão separada.
O dono confirmou o nó próprio
(chat, 22/12/2026, 9º questionário: "Aceitar as 8 (Recomendado)", item 8: "O repasse ao profissional-parceiro ganha um
item próprio no plano, porque muda o lançamento da venda.").

## Docs

- [[D-2026-12-22-DINHEIRO-FORKS]] — a cédula, com a fala do dono e a pergunta ao contador
- [`PRE-ADR-DINHEIRO`](../../adr/PRE-ADR-DINHEIRO.md) — §1 (E18 a E21c), §3.7 (lei, lançamentos e os nove pontos do BRIEF), §12 (P-DN-1, P-DN-2, P-DN-4)
- [`pesquisas-legais/pre-adr-dinheiro/relatorio.md`](../../../pesquisas-legais/pre-adr-dinheiro/relatorio.md) — Lei 12.592, art. 1º-A
- BRIEF: [`BE-INCR-REPASSE-PARCEIRO-brief.md`](../../accounting/BE-INCR-REPASSE-PARCEIRO-brief.md) — 7 PRs, 37 critérios, simulação S1 a S6, tela na mesma entrega
- [`pesquisas-legais/repasse-parceiro-cota-e-retencao/relatorio.md`](../../../pesquisas-legais/repasse-parceiro-cota-e-retencao/relatorio.md) — Res. CGSN 140, art. 2º § 5º VI, na redação de 2027; o que o salão retém

## O que é

Hoje, com contrato de parceria em vigor, a venda de R$ 100,00 credita R$ 100,00 de receita do salão. A lei diz que a
cota do parceiro não é receita do salão. O nó faz a venda creditar a receita só pela cota do salão e a diferença numa
conta de repasse a pagar. A devolução devolve as duas partes. Um fechamento por período, na periodicidade do contrato,
gera o título a pagar ao parceiro.

## Fork que vale aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-DN-2 (a) | cota separada já na venda | os nove pontos do PRE-ADR §3.7 |
| F-RP-1 | respondido (dono, 22/12): a lei não prevê parceiro sem inscrição; o fechamento recusa e explica | "Pesquise na lei se existe parceiro do salão sem cnpj, se não tiver, recusar e explicar" |

## O que o BRIEF tem de cobrir

1. Perna nova e opcional no lançamento da venda; unidade com vínculo antigo segue pelo lançamento antigo, com aviso, até
   recompilar. Nunca lança pela metade.
2. Uma função só calcula a cota, para o razão e para o subrazão fiscal.
3. O amarre fiscal ("Σ das linhas = razão") muda junto, no mesmo PR.
4. Devolução: a parte do parceiro volta de `2.1.2.02`, não de `3.2`. Cancelamento: o estorno em espelho já devolve.
5. Venda antiga não migra. Repasse já pago de venda devolvida entra negativo no fechamento seguinte.
6. Teste que falharia antes: venda com contrato, `3.1` = cota do salão e `2.1.2.02` = cota do parceiro. **Devolvida:**
   `2.1.2.02` = 0 e receita líquida (`3.1` − `3.2`) = 0; `3.1` segue na cota do salão, porque a devolução debita `3.2`.
   **Cancelada:** `3.1` = 0 e `2.1.2.02` = 0.

## Pendente de fora

- **P-DN-1 (contador):** a dívida nasce na venda ou no recebimento? Adotado até a resposta: na venda. Se for no
  recebimento, entra uma conta de espera e um lançamento na liquidação.
- **L-PES-1/2 (pesquisado em 10/10 e relido em 22/12):** parceiro com CNPJ (MEI ou ME), nada federal a reter; parceiro
  pessoa física, INSS de 11 % e IRRF pela tabela, com o enquadramento ainda inferido. Virou o **F-RP-1** do BRIEF,
  respondido em 22/12: a lei não prevê parceiro sem inscrição, e o fechamento recusa e explica.
- **P-DN-4 (respondido pela norma, 22/12):** sim. Res. CGSN 140, art. 2º § 5º VI: a cota só sai da receita bruta do
  Simples se o parceiro tiver CNPJ. As Res. CGSN 190, 196 e 198 não mudam o inciso em 2027. O balanço segue a Lei 12.592
  (sem a condição); a apuração do Simples está errada nesse ponto hoje (`L-20261222-175126-067c`, fora deste nó).
- Conta de repasse no plano padrão: `L-20261120-200002-5fda`. Defeito de origem: `L-20261222-151253-3f70`.

## Fora deste nó

Comissão de empregado (vai pela folha, F-FOL-6, proposto); base e cálculo do campo de comissão
(`L-20261222-123137-8b6d`); devolução parcial por item.
