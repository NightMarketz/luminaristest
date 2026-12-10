# Skills Arquivadas (2026-11-29)

Movidas de `.claude/skills/` para reduzir o prefixo fixo do turno 1 (~9k tokens) sem perder historico.
Motivo: 0 invocacoes nos ultimos 14 dias (30 `*-generator` com 0 usos em todo o historico).
Para restaurar qualquer pasta: `mv .claude/skills-archive/<skill> .claude/skills/` (ou `git mv`).

## Para onde foram as 200 regras governadas (conferência de 01/12/2026)

A versão de 29/11 deste arquivo dizia que as regras de camada tinham sido absorvidas por `sessao-feature`, `CLAUDE.md` e
`depcruise`. A leitura regra a regra de 01/12 mostrou que isso valia para 75 das 200. O destino de cada grupo:

| Regras | Destino |
|---:|---|
| 75 | Já cobertas por regra ativa, segundo a leitura de outra sessão contra o Contrato, a `sessao-feature`, os três `CLAUDE.md` e o depcruise. Não refeita. |
| 86 | Levadas, com o texto literal do `governance.md` e o ID: `docs/claude-skills/GENERATION_RULES_BACKEND.md` (37), `GENERATION_RULES_FRONTEND.md` (35) e `GENERATION_RULES_PIPELINES.md` (14). |
| 14 | Já estavam em `docs/claude-skills/GENERATION_CONTRACTS.md`: DTO-002, DTO-004, POL-005, REPO-004, ROUTE-004, AKPI-001, DASHKPI-001, FEKANBAN-003, FEKANBAN-005, FEMODAL-003, FEMODAL-005, FETABLE-003, FETABLE-005, DOCPROC-002. |
| 25 | Não levadas (motivos abaixo). |

As 25 que não foram levadas:

- **Sem sujeito (8):** falam da persona `luminaris-orchestrator` ou da invocação da própria skill geradora, que não rodam
  mais. ORCH-001, ORCH-003, ORCH-004, ORCH-005, ORCH-006, ORCH-008, FULL-002, FULL-008.
- **Coberta pelo Contrato §3 (1):** FEMOD-003 (a View e `components/` consomem estado pelo hook, sem `lib/services`,
  `apiClient` nem `fetch` cru). Desde o #1474 (02/12/2026) é o Contrato §3, "Hook entre a tela e o serviço"
  (`.claude/skills/_ARCHITECTURE-CONTRACT.md`). Gates: `lib/services` pela `U10-view-via-hook` e `apiClient` pela
  `U1-no-direct-api-client`, no `npm run check:arch` do `my-app` (baseline que só encolhe); `fetch` cru pelo lint
  (`my-app/eslint.gate.config.mjs`, R2b), porque o depcruise não vê o global. A decisão é do dono, em 01/12/2026 ("Regra estrita, em
  etapas"); lacuna `L-20261202-002834-7c3a`. A FEMOD-003 não entra na contagem das 75 acima, que não foi refeita.
- **Coberta em parte pelo Contrato §3 (1):** FEPAGE-001. A proibição de `lib/services`, `apiClient` e `fetch` na página é
  hoje o Contrato §3 (mesmos gates da FEMOD-003: `U10`, `U1` e o lint R2b). Duas partes **não foram levadas e não têm regra ativa**: "a página é
  casca de rota" (importa a View do módulo por `dynamic()` e só a renderiza) e "a página não define hook de dados"
  (`export function use<...>`). O Contrato §3 que o dono ratificou em 01/12/2026 deixa a página receber o estado e as
  ações do hook (fork F-VH-13 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`, opção (a), ratificada em 02/12/2026).
- **Vencidas (15):** citam código que não existe mais.
  - FEAPI-002 (classe com `static async`) e FECOMP-002 (`React.FC`): o código não segue mais a forma.
  - CHAT-005, DOCPROC-004 e DOCPROC-005: citam Qdrant, `vectorRepository.search` e a skill de planilha estruturada. As
    duas primeiras são o isolamento por tenant do RAG e foram **reescritas** contra o código atual em
    `GENERATION_RULES_PIPELINES.md` § Document Processing (lacuna `L-20261202-002835-874e`); o texto literal não foi levado.
  - INTV-001, INTV-005 e INTV-006: singleton por `getInstance`, `StateManager` só em memória e `FieldIntentParser`.
  - SDATA-001 a SDATA-007: o subsistema de planilha estruturada foi removido.

O que mudou de natureza: as regras levadas viraram texto de referência. Os evals que as cobravam ficaram nas pastas
arquivadas (`<skill>/evals/`) e o `skill-audit` não as conta mais no coverage. Quem as cobra hoje é a leitura do
`implementador` antes de escrever a camada; o checklist do `luminaris-reviewer` cobre só parte delas.
