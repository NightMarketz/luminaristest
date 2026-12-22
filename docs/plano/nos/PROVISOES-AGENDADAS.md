---
id: "PROVISOES-AGENDADAS"
tipo: "plataforma"
dominio: "contabil"
titulo: "Provisões e lançamentos recorrentes: o sistema copia um lançamento-modelo para rascunho na data marcada, e nada é postado sem pessoa (ADR-PROVISAO-AGENDADA)"
estado: "planned"
estado_detalhe: "22/12: ADR-PROVISAO-AGENDADA Accepted (F-FA-2 → a; [[D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS]]). BRIEF escrito, com servidor e tela: `docs/accounting/BE-INCR-PROVISOES-AGENDADAS-brief.md` (35 critérios, 6 PRs). Um fork PENDENTE: F-PA-1, a forma da dispensa de rascunho, que trava só o PR-4. Nenhum código. Falta o `executa`"
depende_de: ["[[D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS]]", "[[CONT-06]]", "[[C8]]", "[[T5]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. Dono, chat, 2026-12-22, questionário: 'Aceitar as recomendações, com reconferência (Recomendado)' (ratifica F-FA-2 → a; Q5 a: abrir o ADR que separa a cópia agendada, revisada por pessoa, da R-motor-regras) e 'Plano agora, código depois (Recomendado)'. Fonte: D-2026-12-22-LIDER-DE-MERCADO (PR #1731). Cobre o ADR, esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/features/accounting/models/scheduledEntry.ts", "server/src/features/accounting/repositories/*ScheduledEntry*.ts", "server/src/features/accounting/services/ScheduledEntry*.ts", "server/src/features/accounting/services/IScheduledDraftWriter.ts", "server/src/features/accounting/services/ReservedAccountReader.ts", "server/src/features/accounting/services/EntryApprovalService.ts", "server/src/features/accounting/dtos/ScheduledEntryDto.ts", "server/src/features/accounting/dtos/PostingDto.ts", "server/src/features/accounting/dtos/EntryApprovalDto.ts", "server/src/features/accounting/policies/*AccountingPolicy.ts", "server/src/features/accounting/models/ledgerStatus.ts", "server/src/features/accounting/models/closingChecks.ts", "server/src/jobs/ScheduledEntryScheduler.ts", "server/src/routes/scheduledEntries.ts", "server/src/controllers/scheduledEntriesController.ts", "my-app/features/accounting/components/ScheduledEntries*.tsx", "my-app/features/accounting/hooks/useScheduledEntries.ts", "my-app/features/accounting/AccountingView.tsx", "my-app/features/accounting/components/EntryApprovalsPanel.tsx", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/public/openapi.json", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/server.ts", "server/.dependency-cruiser.cjs"]
perfil_previsto: "opus-medio"
---
# PROVISOES-AGENDADAS — cópia agendada de lançamento-modelo, em rascunho

**Estado:** `planned` — 22/12: ADR-PROVISAO-AGENDADA Accepted (F-FA-2 → a; [[D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS]]). BRIEF escrito (35 critérios, 6 PRs); um fork pendente (F-PA-1). Nenhum código.  
**Autorização:** dono, chat, 2026-12-22: "Aceitar as recomendações, com reconferência (Recomendado)" e "Plano agora, código depois (Recomendado)" (`D-2026-12-22-LIDER-DE-MERCADO`, #1731). **Não há `executa`.**  
**Depende de:** [[CONT-06]] (rascunho e aprovação maker-checker), [[C8]] (molde da idempotência por competência; a depreciação não é agendada, e o molde do job é o `LegalParamsRecalcScheduler` de `server/src/jobs/`), [[T5]] (reversão por estorno)  
**Desbloqueia:** o check "provisões lançadas" do [[FECHAMENTO-ASSISTIDO]], que nasce `NOT_APPLICABLE`  
**Âncora no SDD consolidado:** —

## Escopo

- **Lançamento-modelo** escrito por pessoa, validado como lançamento, com versão.
- **Agenda:** periodicidade, início e fim. Sem condição e sem fórmula.
- **Job** que, na competência marcada, copia o modelo para um **rascunho**. Uma cópia por agenda e competência.
- **Revisão por pessoa:** o rascunho segue o caminho de aprovação que já existe. Com segregação ligada são duas
  pessoas (uma envia, outra aprova); com operador único, uma. O sistema não posta.
- **Reversão no mês seguinte**, quando a agenda pede: outro rascunho, com as partidas invertidas do lançamento que a
  pessoa aprovou. Não é estorno.
- **Tela:** aba "Lançamentos agendados" (regra da rodada de 22/12: servidor e tela no mesmo BRIEF).
- **Fora:** qualquer regra que decida conta, valor ou condição; postagem automática; cálculo de férias e 13º (é do DP).

## Limite (vem do ADR e não se negocia no BRIEF)

Os limites L1 a L9 do [`ADR-PROVISAO-AGENDADA`](../../adr/ADR-PROVISAO-AGENDADA.md) §4. Os dois que resumem os outros:
**o sistema não decide conta, valor nem condição** e **nada é postado sem pessoa**. A [[R-motor-regras]] continua
valendo. Pedido que fure um limite é ADR novo, com decisão do dono.

## Ordem com o [[FECHAMENTO-ASSISTIDO]]

Nenhum dos dois espera o outro para nascer. O PRE-ADR diz que o fechamento "não depende da resposta" do F-FA-2: o check
"provisões lançadas" nasce `NOT_APPLICABLE` e só liga quando este nó existir. A fila do #1731 põe o fechamento antes, por
ordem de valor, não por dependência.

## Fronteira com o [[CICLO-FISCAL]]

Os dois têm job por competência, e só isso é igual. O job do `CICLO-FISCAL` **calcula** tributo com regra de lei em
código e confirma pela política do tenant. O job daqui **não calcula nada**: copia um modelo para rascunho. Este nó não
tem calendário de obrigação, prazo de lei nem aviso de vencimento, e não cria item no calendário do `CICLO-FISCAL`.

## Docs

- [`BE-INCR-PROVISOES-AGENDADAS-brief.md`](../../accounting/BE-INCR-PROVISOES-AGENDADAS-brief.md) — o BRIEF: fronteira em critérios (§2), destino de cada gerador que já existe (§1.2), 6 PRs com ficha
- [`pesquisas-legais/provisoes-agendadas`](../../../pesquisas-legais/provisoes-agendadas/relatorio.md) — o que a norma diz de provisão, dedutibilidade e estorno
- [`ADR-PROVISAO-AGENDADA.md`](../../adr/ADR-PROVISAO-AGENDADA.md) — por que não é o motor rejeitado, limites L1–L9 e os pontos que o BRIEF responde (§7)
- [`PRE-ADR-FECHAMENTO-ASSISTIDO.md`](../../adr/PRE-ADR-FECHAMENTO-ASSISTIDO.md) — fork F-FA-2 (§5)
- [`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md`](../PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md) — linha do nó (§4) e a Q5 (§5)

## Write-set

Gravado no frontmatter (`write_set` e `registros`), pelo BRIEF §14. `EntryApprovalService.ts` e `schema.prisma` são
disputados: o nó entra serial com quem os toca.

## O que espera o dono

- **F-PA-1:** como um rascunho de agenda que não serve é dispensado. Recomendado: estado "Descartado", sem apagar.
  Trava só o PR-4.
- Depois: o `executa` (frase pronta no BRIEF §15).
