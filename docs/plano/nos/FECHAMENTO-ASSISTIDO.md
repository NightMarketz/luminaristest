---
id: "FECHAMENTO-ASSISTIDO"
tipo: "plataforma"
dominio: "contabil"
titulo: "Fechamento assistido: conciliação de contas, DLPA/DMPL, notas explicativas e checklist que trava o fechamento definitivo do período (PRE-ADR-FECHAMENTO-ASSISTIDO)"
estado: "planned"
estado_detalhe: "22/12: PRE-ADR Accepted; forks F-FA-0..13 ratificados ([[D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS]]) e F-FA-14 (a). Nenhum código ainda. Três BRIEFs escritos, cobrindo as cinco peças: fatia 1 (checklist, trava e tela), fatia 2 (conciliação de contas; 4 PRs; `BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS-brief.md`) e fatias 3 a 5 (DLPA/DMPL, notas e ECD J210/J215/J800; 8 PRs; `BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD-brief.md`). Fecha a lacuna `L-20261222-150452-c12b`. Falta: F-FA-15 (quem marca a conta como conferida; só a fatia 2 espera), o `executa` de cada BRIEF e o teste no PVA do H1 para ligar os registros da ECD"
depende_de: ["[[D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS]]", "[[CONT-02]]", "[[CONT-06]]", "[[C7]]", "[[C8]]", "[[C11]]", "[[FIN-11]]", "[[X7]]", "[[X8]]", "[[X14]]", "[[IBS-CBS-2027]]", "[[PAIS-NA-BORDA]]", "[[CICLO-FISCAL]]?", "[[PROVISOES-AGENDADAS]]?"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. Dono, chat, 2026-12-22, questionário: 'Aceitar as recomendações, com reconferência (Recomendado)' (ratifica F-FA-0..13) e 'Plano agora, código depois (Recomendado)' (PRs só de documento; o código sai em ondas, cada uma com um executa do dono). Fonte: D-2026-12-22-LIDER-DE-MERCADO (PR #1731). Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
perfil_previsto: "opus-medio"
perfil_evidencia: "demonstração contábil, leiaute da ECD e trilha de quem aprova: revisor independente em 9 dos 12 PRs das fatias 2 a 5; telas em sonnet-medio. Capacidade da ECD desligada até o PVA do H1"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/features/accounting/services/EquityStatement*.ts", "server/src/features/accounting/services/AccountReconciliation*.ts", "server/src/features/accounting/services/ClosingChecklist*.ts", "server/src/features/accounting/services/FinancialStatementNote*.ts", "server/src/features/accounting/services/PeriodService.ts", "server/src/features/accounting/services/DepreciationService.ts", "server/src/features/accounting/services/SpedGenerationService.ts", "server/src/features/accounting/repositories/*AccountReconciliation*.ts", "server/src/features/accounting/repositories/*ClosingChecklist*.ts", "server/src/features/accounting/repositories/*FinancialStatementNote*.ts", "server/src/features/accounting/dtos/EquityStatementDto.ts", "server/src/features/accounting/dtos/AccountReconciliationDto.ts", "server/src/features/accounting/dtos/ClosingChecklistDto.ts", "server/src/features/accounting/dtos/FinancialStatementNoteDto.ts", "server/src/features/accounting/dtos/SpedEcdDto.ts", "server/src/features/accounting/models/closingChecks.ts", "server/src/features/accounting/models/equityFacts.ts", "server/src/features/accounting/ports/ClosingCountryPort.ts", "server/src/features/accounting/policies/AccountingPolicy.ts", "server/src/features/accounting/policies/IAccountingPolicy.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/features/accounting/paises/br/**", "server/src/lib/sped.ts", "server/src/controllers/accountingClosingController.ts", "server/src/controllers/accountingController.ts", "server/src/features/accounting/repositories/IPostingRepository.ts", "server/src/features/accounting/repositories/PostingRepository.ts", "server/src/features/accounting/repositories/IJournalEntryRepository.ts", "server/src/features/accounting/repositories/JournalEntryRepository.ts", "server/src/features/accounting/dtos/PostingDto.ts", "server/src/lib/errors.ts", "server/src/jobs/seedAccountingFixtureCli.ts", "my-app/features/accounting/components/ClosingChecklistPanel.tsx", "my-app/features/accounting/components/PeriodsPanel.tsx", "my-app/features/accounting/AccountingView.tsx", "my-app/lib/services/accounting.service.ts", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json", "server/src/features/accounting/models/accountReconciliation.ts", "server/src/features/accounting/services/reconciliationSources/**", "server/src/features/accounting/repositories/IReceivableRepository.ts", "server/src/features/accounting/repositories/ReceivableRepository.ts", "server/src/features/accounting/repositories/IPayableRepository.ts", "server/src/features/accounting/repositories/PayableRepository.ts", "server/src/features/accounting/repositories/IFixedAssetRepository.ts", "server/src/features/accounting/repositories/FixedAssetRepository.ts", "server/src/features/accounting/repositories/IReconciliationRepository.ts", "server/src/features/accounting/repositories/ReconciliationRepository.ts", "server/src/features/accounting/repositories/IAccountRepository.ts", "server/src/features/accounting/repositories/AccountRepository.ts", "server/src/controllers/accountReconciliationController.ts", "server/src/controllers/accountingStatementsController.ts", "server/src/controllers/spedController.ts", "server/src/features/accounting/repositories/*EquityFactOverride*.ts", "server/src/features/accounting/ports/FinancialStatementsCountryPort.ts", "server/src/features/accounting/ports/EcdExtraRegistersPort.ts", "server/src/features/accounting/models/noteVariables.ts", "server/src/features/accounting/services/noteRendering.ts", "server/src/features/accounting/dtos/CompanyFiscalProfileDto.ts", "server/src/features/accounting/services/CompanyFiscalProfileService.ts", "server/src/features/accounting/repositories/CompanyFiscalProfileRepository.ts", "server/src/features/accounting/models/DocumentAttachment.model.ts", "my-app/features/accounting/components/AccountReconciliationPanel.tsx", "my-app/features/accounting/components/AccountReconciliationDetail.tsx", "my-app/features/accounting/components/EquityStatementPanel.tsx", "my-app/features/accounting/components/StatementNotesPanel.tsx", "my-app/features/accounting/components/StatementNoteEditor.tsx", "my-app/features/accounting/components/SpedGenerationPanel.tsx", "my-app/features/accounting/components/FiscalProfilePanel.tsx", "docs/accounting/fontes-oficiais/TRANSCRICAO-ITG1000-NBCTG1002-notas-carta-2026-12-22.md", "docs/accounting/fontes-oficiais/MANIFEST.md"]
registros: ["server/src/lib/factory.ts", "server/src/routes/accounting.ts", "server/src/routes/docs.paths.ts", "server/public/openapi.json", "server/src/features/accounting/domain/audit/auditCanonical.ts"]
---
# FECHAMENTO-ASSISTIDO — o contador revisa e assina, em vez de montar

**Estado:** `planned` — 22/12: PRE-ADR Accepted; forks F-FA-0..13 ratificados ([[D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS]]). Nenhum código ainda. Os três BRIEFs das cinco peças estão escritos; o F-FA-15 foi decidido em (a).  
**Autorização:** dono, chat, 2026-12-22: "Aceitar as recomendações, com reconferência (Recomendado)" e "Plano agora, código depois (Recomendado)" (`D-2026-12-22-LIDER-DE-MERCADO`, #1731). **Não há `executa`.**  
**Depende de:** [[CONT-02]] (períodos e o gate do fechamento), [[CONT-06]] (aprovações pendentes), [[C7]] (pendências da ponte), [[C8]] (depreciação do mês), [[C11]] (revisão anual assinada), [[FIN-11]] (tie-out), [[X7]], [[X8]], [[X14]] e [[IBS-CBS-2027]] (apuração confirmada: IRPJ/CSLL no X7, PIS/Cofins no X8, Simples no X14, IBS/CBS no IBS-CBS-2027), [[PAIS-NA-BORDA]] (onde mora o que é Brasil); pontilhadas: [[CICLO-FISCAL]] (situação da apuração por período) e [[PROVISOES-AGENDADAS]] (liga o check "provisões lançadas")  
**Desbloqueia:** `FE-INCR-FECHAMENTO-ASSISTIDO` (tela, sem nota ainda); a linha "fechamento" da régua de 32 (`docs/mercado/REGUA-32-2026-12.md`, #1731)  
**Âncora no SDD consolidado:** —

## Escopo

Quatro peças, todas Prisma first-class, que **só leem** o razão. `postEntry` não muda (F-FA-3).

- **Conciliação de contas:** saldo do razão × composição, por conta e mês. A conferência perde a validade sozinha quando
  entra lançamento depois (F-FA-3, 4 e 5).
- **DLPA/DMPL:** relatório lido do razão, com os fatos do patrimônio líquido classificados (F-FA-6 e 7).
- **Notas explicativas:** texto com variáveis de lista fechada ou `.rtf` enviado; o contador ativo aprova cada versão
  (F-FA-9 e 10).
- **Checklist de fechamento:** checks em código, rodada gravada por período. O fechamento definitivo (`HARD_CLOSED`)
  exige rodada verde e atual, ou override do contador ativo com motivo (F-FA-11 e 12).
- **ECD:** registros J210, J215 e J800, atrás de flag desligado até o teste no PVA do [[H1]] (F-FA-8).
- **Fora:** `RB-CONTABIL` (F-FA-1); provisões ([[PROVISOES-AGENDADAS]]); PDF da DLPA e das notas (`EXPORT-RELATORIOS`);
  históricos padronizados (I075); DFC no J800; a tela.

## Centro × Brasil ([[PAIS-NA-BORDA]])

| Fica no centro (`server/src/features/accounting/`) | Fica em `paises/br/` |
|---|---|
| Conciliação de contas inteira | — |
| Movimentação do patrimônio líquido: tipos de fato, regra por origem e contrapartida, override por partida | Tradução de cada fato para o J215; rótulo "JCP" |
| Pergunta "qual demonstração e notas obrigatórias?" (porta) | Resposta: DLPA × DMPL e obrigatoriedade pelas NBC TG 1001/1002, ITG 1000 e Lei 6.404; porte micro × pequena |
| Notas: texto, versões, aprovação, variáveis | Modelos da ITG 1000 (nota 1, nota 2, carta de responsabilidade); J800 |
| Checklist: registro de checks, rodada, gate do `HARD_CLOSED`, override | Checks de tributo brasileiro (Simples, PIS/Cofins, IBS/CBS, IRPJ/CSLL) |

## Fronteira com o [[CICLO-FISCAL]]

Os dois olham o mesmo período, mas não têm o mesmo checklist. A regra é: **o `CICLO-FISCAL` faz, este nó confere.**

| Assunto | [[CICLO-FISCAL]] | FECHAMENTO-ASSISTIDO |
|---|---|---|
| Objeto | Obrigação fiscal por competência (DAS, DARF, Reinf, MIT, ECD, ECF) | Período contábil (mês e exercício) |
| Lista | Calendário de obrigações, com vencimento pela lei | Checklist de fechamento, sem data de lei |
| Apuração de tributo | Calcula a prévia, confirma pela política do tenant, gera o arquivo | Só **lê** se a apuração do período está confirmada. Não calcula, não confirma, não agenda |
| Prazo e aviso | É dele | Não tem prazo nem aviso |
| ECD | O prazo de entrega no calendário **e** o rascunho anual da ECD e da ECF, gerado depois do encerramento do exercício (BRIEF dele, item 21) | O conteúdo novo do arquivo: J210, J215 e J800. Não gera nem agenda o arquivo |
| Tabela que grava | A ocorrência da obrigação | Conciliação, nota, rodada do checklist |
| Job | Diário, dele | Nenhum. O checklist roda quando alguém pede |
| Fechamento do período | Não espera o fechamento: confirma pelo **dia de corte**, com o período aberto ou fechado. A situação do período só decide se o lançamento da provisão do tributo entra na hora ou fica pendente (BRIEF dele, item 17 e F-CF-6 → a) | É o dono do gate do `HARD_CLOSED` |

Enquanto o `CICLO-FISCAL` não existir, o check de apuração lê direto a situação das apurações do [[X7]]
(IRPJ/CSLL), do [[X8]] (PIS/Cofins), do [[X14]] (Simples) e do [[IBS-CBS-2027]] (IBS/CBS), conforme o regime. Quando existir,
o check continua lendo; nenhum item passa de um nó para o outro.

## Docs

- [`BE-INCR-FECHAMENTO-ASSISTIDO-brief.md`](../../accounting/BE-INCR-FECHAMENTO-ASSISTIDO-brief.md) — BRIEF da **fatia 1**: checklist de fechamento (20 itens, com a fonte de cada um), trava do fechamento definitivo, "fechar mesmo assim" do contador e tela; 24 comportamentos em 4 PRs. Não cobre conciliação de contas, DLPA/DMPL, notas nem ECD (§13 dele)
- [`BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS-brief.md`](../../accounting/BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS-brief.md) — BRIEF da **fatia 2**: conciliação de contas (folha por conta e mês, quatro fontes de sugestão, conferência que perde a validade, item `ACCOUNTS_RECONCILED`) e tela; 23 comportamentos em 4 PRs; F-FA-15 → (a)
- [`BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD-brief.md`](../../accounting/BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD-brief.md) — BRIEF das **fatias 3 a 5**: DLPA/DMPL lida do razão, notas explicativas com aprovação do contador, J210/J215/J800 atrás de capacidade desligada, três itens anuais do checklist e telas; 37 comportamentos em 8 PRs; sem fork
- [`relatorio.md`](../../../pesquisas-legais/fechamento-pecas/relatorio.md) — dossiê de 22/12/2026: leiaute J210/J215/J800 campo a campo, edição vigente do manual, regra dos dois anos do porte, comparativo, linhas mínimas
- [`PRE-ADR-FECHAMENTO-ASSISTIDO.md`](../../adr/PRE-ADR-FECHAMENTO-ASSISTIDO.md) — desenho (§4), forks ratificados (§5), 33 comportamentos candidatos em 5 PRs (§6), contratos esboçados (§7), pendências de PVA e contador (§8 e §9)
- [`D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS.md`](../decisoes/D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS.md) — fork → opção → ajuste
- [`relatorio.md`](../../../pesquisas-legais/fechamento-assistido-dlpa-dmpl-notas/relatorio.md) — dossiê legal de 22/10/2026 (NBC TG 1001/1002, ITG 1000, ITG 2000, Lei 6.404, Manual ECD L9)

## Write-set

Os arquivos da fatia 1 foram conferidos e regravados pelo BRIEF (§14 dele), incluindo a tela. Os das outras quatro
peças foram conferidos e acrescentados pelos BRIEFs delas (fatia 2: §13; fatias 3 a 5: §13). O que veio da previsão do PRE-ADR e não aparece em nenhum BRIEF não foi retirado da lista. `server/src/lib/sped.ts` entra só pelo ponto de inserção no bloco J; os registros novos nascem em `paises/br/`.

## O que espera o dono

- **F-FA-14** (BRIEF §6): a revisão anual assinada (C11) deve impedir o fechamento definitivo de dezembro? **(a) só avisa** (dono, chat, 22/12/2026, 7º questionário: "Aceitar as 5 (Recomendado)", item 5).
- **F-FA-15** (BRIEF da fatia 2, §6): com contador responsável, só ele marca a conta como conferida, ou qualquer pessoa com escrita na contabilidade? **(a) só ele; sem contador, o dono**, decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim").
- O `executa` de cada BRIEF (frase pronta no fim de cada um). A fatia 2 já tem o F-FA-15 em (a).
- PIS/Cofins é lido do [[X8]] e IRPJ/CSLL do [[X7]]; o checklist não espera "período fechado" para a apuração (F-CF-6 → a).
- Pendências externas que seguem abertas: o teste no PVA do [[H1]] (PRE-ADR §8) e as perguntas ao contador (P1 a P5 do PRE-ADR §9 e P6 a P9 dos BRIEFs das fatias 2 a 5). O teste no PVA ganhou cinco hipóteses (BRIEF das fatias 3 a 5, §7).
