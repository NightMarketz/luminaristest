---
id: "GOV-AUDITORIA-LACUNAS"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Fechamento das lacunas de auditoria: DoR (Dado/Quando/Então ou checklist binário), job acceptance no CI, catálogo declarativo de alertas e auto-healing pós-M2"
estado: "inflight"
estado_detalhe: "15/12 (revisão contra a `main`): Sprints 1 a 3 em `main` (#1538, #1539, #1540). Falta só a Sprint 4, depois do [[M2]] · Antes — 07/12: plano de 4 sprints aprovado pelo dono (F-AUD-1..3 → a). Sprints 1 (DoR), 2 (job acceptance no CI) e 3 (catálogo declarativo de alertas com teste de paridade) em execução em PRs independentes; Sprint 4 (auto-healing via workflow_dispatch/webhook + rollback automático) bloqueado até o provisionamento concreto do [[M2]] e fechamento da Onda 0 do [[OBS]]"
depende_de: ["[[OBS]]?", "[[M2]]?"]
autorizacao: "dono, chat, 2026-12-07: aprovação do plano remediacao-auditoria-repo-plan.md (F-AUD-1 a, F-AUD-2 a, F-AUD-3 a — executar Sprints 1, 2 e 3 em PRs separados e registrar Sprint 4 dependente do M2); dono, chat, 2026-12-08: ratificação de F-DOR-1..8 — requisito não funcional no DoR e gate mecânico no CI (docs/operating-manual/DOR-GATE-MECANICO-brief.md)"
ancora_sdd: "fora do SDD consolidado (auditoria de repositório 2026-12-07)"
atualizado: "2026-12-15"
perfil_previsto: "opus-medio"
perfil_evidencia: "3 PRs ortogonais: (1) template de DoR + skills + revisor + CLAUDE.md; (2) projeto Jest acceptance + job no ci.yml com COVERAGE_SHARDS=8 + test-scope-guard; (3) alertRules.json/ts + ALERTAS.md + alertRulesParity.test.ts"
write_set: ["docs/operating-manual/DOR-TEMPLATE.md", "docs/plano/nos/GOV-AUDITORIA-LACUNAS.md", ".claude/skills/sessao-planejamento/SKILL.md", ".claude/skills/sessao-feature/SKILL.md", ".claude/agents/revisor-independente.md", "CLAUDE.md", "server/CLAUDE.md", "my-app/CLAUDE.md", "server/jest.config.js", "server/package.json", "scripts/test-scope-guard.cjs", "scripts/test-scope-guard.test.mjs", ".github/workflows/ci.yml", "docs/operating-manual/TESTES.md", "docs/operating-manual/MERGE-POR-RISCO-brief.md", "server/src/config/alertRules.json", "server/src/config/alertRules.ts", "server/src/config/__tests__/alertRulesParity.test.ts", "docs/observability/ALERTAS.md", "docs/adr/ADR-OBSERVABILIDADE.md", "docker-compose.yml", "scripts/dor-gate.mjs", "scripts/dor-gate.test.mjs", "scripts/classe-risco.mjs", "scripts/classe-risco.test.mjs"]
registros: []
prs: ["#1542", "#1538", "#1539", "#1540"]
---
# GOV-AUDITORIA-LACUNAS — Fechamento das lacunas de auditoria do repositório

**Estado:** `inflight` — 15/12 (revisão contra a `main`): Sprints 1 a 3 em `main` (#1538, #1539, #1540). Falta só a Sprint 4, depois do [[M2]] · Antes — 07/12: plano de 4 sprints aprovado pelo dono (F-AUD-1..3 → a). Sprints 1 (DoR), 2 (job acceptance no CI) e 3 (catálogo declarativo de alertas com teste de paridade) em execução em PRs independentes; Sprint 4 (auto-healing via workflow_dispatch/webhook + rollback automático) bloqueado até o provisionamento concreto do [[M2]] e fechamento da Onda 0 do [[OBS]]  
**Autorização:** dono, chat, 2026-12-07: aprovação do plano `remediacao-auditoria-repo-plan.md` (F-AUD-1 a, F-AUD-2 a, F-AUD-3 a); dono, chat, 2026-12-08: ratificação de F-DOR-1..8 — requisito não funcional no DoR e gate mecânico no CI (docs/operating-manual/DOR-GATE-MECANICO-brief.md)  
**Depende de:** [[OBS]] (pontilhada, Onda 0 para Sprint 4) · [[M2]] (pontilhada, host VPS e pipeline de deploy para Sprint 4)  
**Desbloqueia:** estágio Auto-healing (13–15) na régua de maturidade operacional do repositório  
**Âncora no SDD consolidado:** fora do SDD consolidado (auditoria de repositório 2026-12-07)

## Contexto

A auditoria objetiva de 15 itens do repositório classificou o projeto no estágio **Orquestração (11/15 existem, 2 parciais, 2 ausentes)**. Este nó rastreia o fechamento estrutural dos 4 itens restantes em ordem de dependência: Definition of Ready (Sprint 1), stage explícito de aceitação no CI (Sprint 2), observabilidade/alertas declarativos (Sprint 3) e auto-healing pós-deploy (Sprint 4, condicional ao [[M2]]).

## Critérios de aceite (DoR)

1. **Dado** um novo incremento de feature sendo preparado ou revisado no repositório, **quando** a `sessao-planejamento`, a `sessao-feature` ou o `revisor-independente` avaliarem o BRIEF/spec, **então** exigem a seção `Critérios de aceite (DoR)` com no mínimo 3 critérios, em `Dado / Quando / Então` ou checklist binário conforme o comportamento, segundo [`DOR-TEMPLATE.md`](../../operating-manual/DOR-TEMPLATE.md), preservando exceção explícita para `sessao-correcao` com teste-guarda vermelho — *Verificação:* `node .claude/skills/skill-audit/skill-audit.mjs run` e `node scripts/plano-vault.mjs check`.
2. **Dado** um PR com mudança de código (`changes.outputs.code == 'true'`) submetido ao GitHub Actions, **quando** o workflow `.github/workflows/ci.yml` executar, **então** um job explícito `acceptance` roda os testes do projeto Jest `acceptance` (`*.acceptance.test.ts` e `*.e2e.integration.test.ts`) separadamente de `unit` e `integration`, publica o shard `coverage-acceptance` para `server-coverage` (`COVERAGE_SHARDS=8`) e bloqueia o check agregador `Server – typecheck & test` em caso de falha — *Verificação:* `npx jest --selectProjects acceptance --listTests` e `node --test scripts/test-scope-guard.test.mjs`.
3. **Dado** o conjunto de fontes em `AlertPayload['source']` de `server/src/lib/alertWebhook.ts`, **quando** todas as 14 fontes estiverem declaradas em `server/src/config/alertRules.json` e documentadas em `docs/observability/ALERTAS.md`, **então** o schema Zod em `alertRules.ts` valida sem erro e `alertRulesParity.test.ts` passa — *Verificação:* `alertRulesParity.test.ts` (`unit`).
4. **Dado** a adição de uma nova `source` em `AlertPayload` sem a entrada correspondente em `server/src/config/alertRules.json` ou em `docs/observability/ALERTAS.md`, **quando** a suíte unitária rodar `alertRulesParity.test.ts`, **então** o teste falha (vermelho) apontando explicitamente a fonte não catalogada — *Verificação:* prova negativa em `alertRulesParity.test.ts`.
5. **Dado** que o host concreto do [[M2]] ainda não foi provisionado em produção ([`RUNBOOK-M2-DEPLOY-SMOKE.md`](../../accounting/RUNBOOK-M2-DEPLOY-SMOKE.md)), **quando** os Sprints 1–3 forem entregues, **então** o Sprint 4 (`.github/workflows/auto-heal.yml` + `scripts/deploy-rollback.mjs`) permanece registrado neste nó com `autoHealEligible: false` nas regras atuais até a conclusão do [[M2]] — *Verificação:* inspeção do catálogo declarativo e integridade de `node scripts/plano-vault.mjs check`.

## Fora de escopo

- Alterar `AlertPayload.event` em `server/src/lib/alertWebhook.ts` (contrato externo congelado em [`ADR-OBSERVABILIDADE.md`](../../adr/ADR-OBSERVABILIDADE.md) §4).
- Executar rollback automático de banco SQLite em produção antes do provisionamento do host VPS no [[M2]] e da definição do agregador externo na Onda 0 do [[OBS]].

## Docs

- [`docs/operating-manual/DOR-TEMPLATE.md`](../../operating-manual/DOR-TEMPLATE.md) — template canônico e regras do gate de entrada `Dado / Quando / Então` ou checklist binário
- BRIEF [`docs/operating-manual/DOR-GATE-MECANICO-brief.md`](https://github.com/NightMarketz/luminaristest/pull/1541) — requisito não funcional no DoR e gate mecânico no CI (`F-DOR-1..8` ratificados; o arquivo entra pelo #1541)
- [`docs/adr/ADR-OBSERVABILIDADE.md`](../../adr/ADR-OBSERVABILIDADE.md) — política definitiva dos 6 portões e regras `OBS-R1..R14`
- [`docs/accounting/RUNBOOK-M2-DEPLOY-SMOKE.md`](../../accounting/RUNBOOK-M2-DEPLOY-SMOKE.md) — pré-condições de deploy e backup como rollback (§A5)
