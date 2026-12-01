# Skills Arquivadas (2026-11-29)

Movidas de `.claude/skills/` para reduzir o prefixo fixo do turno 1 (~9k tokens) sem perder historico.
Motivo: 0 invocacoes nos ultimos 14 dias (30 `*-generator` com 0 usos em todo o historico; regras de camadas absorvidas por `sessao-feature`, `CLAUDE.md` e `depcruise`).
Para restaurar qualquer pasta: `mv .claude/skills-archive/<skill> .claude/skills/` (ou `git mv`).
