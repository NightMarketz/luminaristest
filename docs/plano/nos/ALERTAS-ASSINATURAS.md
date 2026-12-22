---
id: "ALERTAS-ASSINATURAS"
tipo: "regua-f"
dominio: "plataforma"
titulo: "Relatório agendado por e-mail e alertas de indicador, de prazo fiscal e de orçamento, por tarefa interna"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (docs/accounting/BE-INCR-ALERTAS-ASSINATURAS-brief.md) para os incrementos 7 e 8, assinatura de relatório e alerta de indicador: 9 PRs, 36 itens, 41 critérios. F-AA-1 respondido pelo Odoo (continua tentando e avisa); F-AA-2 respondido pelo dono (o alerta lê o cadastro de indicadores); os 3 PRs do alerta esperam o IC-PR-1 do BRIEF de indicadores (branch dev/brief-indicadores). Prazo fiscal e orçamento ficam para BRIEF próprio. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-ENTREGA-FORKS]]", "[[EMAIL-CONECTORES]]", "[[EXPORT-RELATORIOS]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Entrega | PRE-ADR novo\") e as respostas aos forks F-EN-1..5 nos 8º e 9º questionários (D-2026-12-22-ENTREGA-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/features/alerts/**", "server/src/features/email/services/EmailDeliveryService.ts", "server/src/features/email/repositories/**", "server/src/features/email/templates/**", "server/src/jobs/ReportSubscriptionScheduler.ts", "server/src/jobs/__tests__/**", "server/src/server.ts", "server/src/lib/factory.ts", "server/src/lib/alertWebhook.ts", "server/src/lib/logEvents.ts", "server/src/controllers/alertsController.ts", "server/src/routes/alerts.ts", "server/src/routes/index.ts", "server/src/routes/docs/alerts.paths.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/middleware/__tests__/tenantMemberGate.*", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/public/openapi.json", "my-app/pages/settings/alerts/**", "my-app/features/alerts/**", "my-app/lib/services/alerts.service.ts", "my-app/components/layout/Navbar.tsx", "my-app/public/locales/*/common.json", "my-app/__tests__/settings/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/server.ts", "server/src/lib/alertWebhook.ts", "server/src/lib/logEvents.ts", "server/public/openapi.json", "my-app/public/locales/*/common.json"]
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF com 9 PRs de até 15 arquivos; revisor independente obrigatório em todos (envia dado contábil para fora e decide quem recebe); retomada de ocorrência e contagem atômica pedem esforço alto; sem cálculo fiscal. Os incrementos 9 e 10 ainda pedem BRIEF"
---
# ALERTAS-ASSINATURAS — relatório agendado e alertas

**Estado:** `planned` — 22/12: BRIEF escrito para os incrementos 7 e 8; nenhum fork pendente. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-ENTREGA-FORKS]]; a caixa do cliente de [[EMAIL-CONECTORES]]; os arquivos de [[EXPORT-RELATORIOS]]  
**Desbloqueia:** —  
**PRs:** —

## Docs

- [[D-2026-12-22-ENTREGA-FORKS]] — F-EN-4 (a) e F-EN-5 (a)
- [`PRE-ADR-ENTREGA`](../../adr/PRE-ADR-ENTREGA.md) — §5 (desenho), §6 (bordas), §3.4 (não enviar duas vezes)
- BRIEF: [`BE-INCR-ALERTAS-ASSINATURAS`](../../accounting/BE-INCR-ALERTAS-ASSINATURAS-brief.md) — incrementos 7 e 8 (assinatura de relatório e alerta de indicador), servidor e tela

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

## Forks do BRIEF (respondidos)

| Fork | Pergunta | Recomendação |
|---|---|---|
| F-AA-1 | O envio de uma assinatura falhou 3 vezes seguidas: só avisa ou pausa? | **Respondido pelo Odoo:** (a) continua tentando; selo na tela e um alerta à equipe |
| F-AA-2 | De onde vem o número do alerta de indicador? | **Respondido pelo dono (22/12, 12º questionário):** "indicadores devem ser 100% custom, com preset de indicadores padrões para cada negócio". O alerta lê qualquer indicador do cadastro do nó `INDICADORES-CUSTOM` (branch `dev/brief-indicadores`), pela porta `IndicatorSource` |

## Em aberto, fora do BRIEF

- Alerta de prazo fiscal (incremento 9): espera os prazos como dado; hoje só o da CBS está no sistema (PRE-ADR, E17).
- Alerta de orçamento (incremento 10): espera o `ORCAMENTO`.
