---
id: "CONCILIACAO-QUATRO-VIAS"
tipo: "regua-f"
dominio: "contabil"
titulo: "Conciliação em quatro vias: por mês, a receber × razão × notas emitidas × base do imposto, com ponte de diferenças esperadas, pendência com texto e retrato gravado que alimenta o fechamento"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (`BE-INCR-CONCILIACAO-QUATRO-VIAS-brief.md`): 7 PRs, 29 itens, 36 critérios numerados. F-QV-1 decidido em (b) pela sessão, por delegação do dono. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-PROVA-CONTINGENCIA-FORKS]]", "[[FECHAMENTO-ASSISTIDO]]", "[[X7]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731); forks decididos no mesmo dia: F-PC-5 (a) e F-PC-6 (a) (D-2026-12-22-PROVA-CONTINGENCIA-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF pronto: leitura de razão, notas e apuração, duas tabelas novas e um check que pode recusar o fechamento definitivo; revisor obrigatório nos PRs 0 a 3 (dinheiro, lei e acesso)"
write_set: ["docs/accounting/BE-INCR-CONCILIACAO-QUATRO-VIAS-brief.md","server/src/features/accounting/models/fourWayReconciliation.ts","server/src/features/accounting/models/__tests__/fourWayReconciliation*.test.ts","server/src/features/accounting/dtos/FourWayReconciliationDto.ts","server/src/features/accounting/repositories/IFourWayReconciliationRepository.ts","server/src/features/accounting/repositories/FourWayReconciliationRepository.ts","server/src/features/accounting/repositories/IJournalEntryRepository.ts","server/src/features/accounting/repositories/JournalEntryRepository.ts","server/src/features/accounting/repositories/IFiscalDocumentRepository.ts","server/src/features/accounting/repositories/FiscalDocumentRepository.ts","server/src/features/accounting/repositories/*SimplesApuracaoRepository.ts","server/src/features/accounting/repositories/*TaxAssessmentRepository.ts","server/src/features/accounting/ports/FourWayCountryPort.ts","server/src/features/accounting/paises/br/services/BrFourWayCountry.ts","server/src/features/accounting/services/FourWayReconciliationService.ts","server/src/features/accounting/services/__tests__/FourWayReconciliationService*.test.ts","server/src/features/accounting/services/TieOutDiagnosticService.ts","server/src/features/accounting/services/__tests__/TieOutDiagnosticService.test.ts","server/src/controllers/fourWayReconciliationController.ts","server/src/routes/docs/accounting.four-way.paths.ts","server/src/__tests__/fourWayReconciliation.acceptance.test.ts","my-app/lib/services/accounting.service.ts","my-app/features/accounting/components/FourWayReconciliationPanel.tsx","my-app/features/accounting/components/__tests__/FourWayReconciliationPanel.test.tsx","my-app/features/accounting/components/PeriodsPanel.tsx","my-app/features/accounting/components/ClosingChecklistPanel.tsx","my-app/public/locales/pt/accounting.json","my-app/public/locales/en/accounting.json","server/src/features/accounting/repositories/IFiscalEmissionExpectationRepository.ts","server/src/features/accounting/repositories/FiscalEmissionExpectationRepository.ts","server/src/features/accounting/services/FiscalEmissionExpectationService.ts","server/src/features/accounting/services/__tests__/FiscalEmissionExpectationService.integration.test.ts","server/src/features/accounting/repositories/IPostingRepository.ts","server/src/features/accounting/repositories/PostingRepository.ts","server/src/features/accounting/repositories/__tests__/JournalEntryRepository.ledgerFacts.integration.test.ts","server/src/features/accounting/paises/br/services/__tests__/BrFourWayCountry.test.ts","server/src/features/accounting/models/__tests__/closingChecks*.test.ts","my-app/features/accounting/components/__tests__/PeriodsPanel.test.tsx"]
registros: ["server/prisma/schema.prisma","server/prisma/migrations/**","server/src/lib/factory.ts","server/src/routes/accounting.ts","server/src/routes/docs.paths.ts","server/public/openapi.json","server/src/features/accounting/domain/audit/auditCanonical.ts","server/src/features/accounting/dtos/__tests__/__dto-shapes__.json","server/src/features/accounting/models/accountingResetClassification.ts","server/src/features/accounting/models/closingChecks.ts"]
---
# CONCILIACAO-QUATRO-VIAS — a prova de que os quatro lados do mês batem

**Estado:** `planned` — 22/12: BRIEF escrito (`BE-INCR-CONCILIACAO-QUATRO-VIAS-brief.md`): 7 PRs, 29 itens, 36 critérios numerados. F-QV-1 decidido em (b) pela sessão, por delegação do dono. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-PROVA-CONTINGENCIA-FORKS]], [[FECHAMENTO-ASSISTIDO]] (o registro de checks), [[X7]] (a apuração, que é a quarta via)  
**Desbloqueia:** o check `FOUR_WAY_RECONCILED` do [[FECHAMENTO-ASSISTIDO]] deixa de responder "peça não construída"  
**PRs:** —  
**Régua:** linha 26 da `docs/mercado/REGUA-32-2026-12.md`; régua F, seção F3 (Q10 (a), 22/12).

## Docs

- [[D-2026-12-22-PROVA-CONTINGENCIA-FORKS]] — a cédula, com as falas
- [`PRE-ADR-PROVA-CONTINGENCIA`](../../adr/PRE-ADR-PROVA-CONTINGENCIA.md) — §1.3 (o que existe), §2 (desenho), §6.1 (etapas)
- [`BE-INCR-CONCILIACAO-QUATRO-VIAS-brief`](../../accounting/BE-INCR-CONCILIACAO-QUATRO-VIAS-brief.md) — o BRIEF: servidor e tela, 7 PRs

## O que é

Hoje há três cruzamentos soltos: título × razão na posição do dia, receita fiscal × razão por mês, e uma nota × uma
venda. Ninguém confere os quatro lados do mesmo mês.

O nó grava, por unidade e mês, um retrato com os quatro totais, a ponte de diferenças esperadas e as pendências. Só lê:
não lança nada no razão. Estende o `TieOutDiagnosticService` e reusa o `ReceitaFiscalService.tieOut`.

## Forks que valem aqui (decididos em 22/12)

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-PC-5 (a) | venda sem nota só é pendência na unidade que emite aquele tipo pelo Luminaris | sem emissão ligada, a via das notas responde "não se aplica", o resultado máximo é aviso e a tela diz que as notas não foram conferidas |
| F-PC-6 (a) | cada conferência fica gravada com data | duas tabelas Prisma, retrato imutável; rodar de novo cria outra rodada |

## O que o BRIEF tem de cobrir (lido em `main`, 22/12)

1. A via "a receber" sai do lançamento da venda, não do recebimento: `sale.finalized` e `sale.package.sold` debitam
   `1.1.2.01`; `sale.settled` só move o valor (`server/src/features/accounting/domain/mappers/`; verificado).
2. O pacote emite nota no uso por padrão e na venda se o perfil mandar (`pacoteFatoGerador`,
   `server/prisma/schema.prisma:1886`; verificado). A ponte trata os dois.
3. Cada diferença esperada tem regra no dado e texto na tela (PRE-ADR §2.3). O que nenhuma regra reconhece é pendência.
4. O exemplo do PRE-ADR §2.4 (1.480 / 480 / 450 / 480, uma pendência de R$ 80) vira teste.
5. Os códigos de ponte de fatos ainda em plano (cota do parceiro, gorjeta, venda parcelada, devolução com crédito)
   entram no PR de cada fato, não neste nó.
6. Conferir antes de escrever: o campo que diz se o Simples é por caixa; a base da apuração quando há pacote; se, com
   nota na venda, o uso do pacote deixa de emitir nota (PRE-ADR §8).

## O que o BRIEF mudou sobre esta nota

- A via "a receber" soma o lançamento de abertura da venda, não o débito de uma conta: em produção a conta vem do
  vínculo da unidade. Com isso a venda parcelada não precisa de código de ponte.
- "Emissão ligada" não existia por unidade: a seleção é da instância. F-QV-1 (b), decidido pela sessão, por delegação do
  dono (22/12/2026: "Decide os outros por mim"): chave explícita por unidade e tipo (tabela `FiscalEmissionExpectation`),
  com padrão pela evidência (a unidade já tem documento de produção do tipo) quando ninguém escolheu.
- A via da base lê o DAS no Simples e o PIS no Presumido e no Real; MEI não se aplica. Três leituras são inferidas e
  viram teste antes de ligar o check.
- As rotas ficam em `/api/accounting`, família "só dono": funcionário não alcança; o contador entra por `ownerUserId`.
- Fecha a lacuna `L-20261222-140514-317d` e parte da `L-20261222-150454-a1d2`. Não fecha a `L-20261222-172807-4ece`.

## Ordem

PR-0 contrato · PR-1 vias 1 a 3 · PR-2 via 4 e emissão esperada · PR-3 amarre do balcão por data · PR-4 rodada e check ·
PR-5 rotas · PR-6 tela. O PR-4 espera o PR-1 do `BE-INCR-FECHAMENTO-ASSISTIDO`; o PR-6 espera o PR-4 dele.
