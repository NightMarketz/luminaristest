---
id: "ALERTAS-ASSINATURAS"
tipo: "regua-f"
dominio: "plataforma"
titulo: "Relatório agendado por e-mail e alertas de indicador, de prazo fiscal e de orçamento, por tarefa interna"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-ENTREGA Accepted. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-ENTREGA-FORKS]]", "[[EMAIL-CONECTORES]]", "[[EXPORT-RELATORIOS]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Entrega | PRE-ADR novo\") e as respostas aos forks F-EN-1..5 nos 8º e 9º questionários (D-2026-12-22-ENTREGA-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/features/alerts/**", "server/src/jobs/ReportSubscriptionScheduler.ts", "server/src/jobs/DataAlertScheduler.ts", "server/src/server.ts", "server/src/controllers/alertsController.ts", "server/src/routes/alerts.ts", "server/src/routes/index.ts", "server/src/routes/docs/**", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "my-app/features/alerts/**", "my-app/pages/alerts/**", "my-app/public/locales/*/*.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão sonnet com revisor: envia dado contábil para fora por e-mail"
---
# ALERTAS-ASSINATURAS — relatório agendado e alertas

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR-ENTREGA Accepted. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-ENTREGA-FORKS]]; a caixa do cliente de [[EMAIL-CONECTORES]]; os arquivos de [[EXPORT-RELATORIOS]]  
**Desbloqueia:** —  
**PRs:** —

## Docs

- [[D-2026-12-22-ENTREGA-FORKS]] — F-EN-4 (a) e F-EN-5 (a)
- [`PRE-ADR-ENTREGA`](../../adr/PRE-ADR-ENTREGA.md) — §5 (desenho), §6 (bordas), §3.4 (não enviar duas vezes)
- BRIEF: ainda não existe

## O que é

1. Assinatura de relatório: frequência diária, semanal ou mensal, período relativo, "enviar só se houver dado",
   até 20 por conta. A ocorrência é gravada antes do envio; o mesmo e-mail não sai duas vezes.
2. Alerta de indicador ao cruzar um limite.
3. Alerta de prazo fiscal, só para obrigação com prazo cadastrado como dado com fonte.
4. Alerta de estouro de orçamento, depois do nó `ORCAMENTO`, que ainda não existe.

## Forks que valem aqui

| Fork | Decisão |
|---|---|
| F-EN-4 | (a) só quem tem login na conta e o contador cadastrado recebem |
| F-EN-5 | (a) reenvio por tarefa interna, sem fila externa |

## Em aberto, para o BRIEF

- Os prazos fiscais como dado: hoje só o da CBS está no sistema (PRE-ADR, E17).
- A fatia de orçamento espera o `ORCAMENTO`.
