---
id: "D-2026-12-02-MORATORIA-REVOGADA"
tipo: "decisao"
dominio: "governanca"
titulo: "Revogada a moratória de aparato de auditoria novo (Bloco A com oráculo externo aberto >14d)"
estado: "decided"
estado_detalhe: "Revogada em parte: a escolha de despacho do revisor-independente só em PR vermelho de código, até 3 rodadas; hoje são 2 rodadas e também PR com tema (.claude/prompts/revisor-noturno.md; .claude/skills/_OPERATING-GATES.md, OPS-005 item 8). O resto segue: a moratória caiu e o limite anti-laço do T3 está em REASONING-TRAITS.md."
autorizacao: "dono, chat, 2026-12-02: \"Já derruba pra mim a moratória de aparato novo, pq vamos mudar TUDO agora\""
atualizado: "2026-12-02"
---
# D-2026-12-02-MORATORIA-REVOGADA — Revogada a moratória de aparato de auditoria novo

> Revogada em parte: a escolha de despacho do revisor-independente só em PR vermelho de código, até 3 rodadas; hoje são 2 rodadas e também PR com tema (.claude/prompts/revisor-noturno.md; .claude/skills/_OPERATING-GATES.md, OPS-005 item 8). O resto segue: a moratória caiu e o limite anti-laço do T3 está em REASONING-TRAITS.md.

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-02: "Já derruba pra mim a moratória de aparato novo, pq vamos mudar TUDO agora"  
**Depende de:** —  
**Desbloqueia:** —  

## Decisão

Sai a regra permanente de 2026-08-09 (F2b do `ORACLE-DEFICIT.md`): "enquanto houver item do Bloco A com oráculo
externo aberto há mais de 14 dias, não monte aparato de auditoria novo — nem gate, nem rodada, nem mais um revisor".
A partir de 02/12/2026, criar gate, hook, rodada, runner ou revisor novo **não depende** do estado do Bloco A.

A lista de "exceções ratificadas" (`check:arch`, `no-console`, scheduler/catch, `revisor-independente` em PR vermelho,
contagem da `U10`) perde o papel de exceção: esses gates continuam valendo pelas próprias decisões.

## Escolhas tomadas (o que NÃO muda)

- **`docs/audit/`, `bancada-gate.mjs` e `review-ledger-check.mjs` continuam removidos.** Revogar a moratória não
  recria a bancada de 08/2026; aparato novo entra pelo plano (nó em `docs/plano/nos/`), não restaurando o antigo.
- **T3 mantém o limite anti-laço:** aplique T3 UMA vez por artefato e declare o gap. Sai só a cláusula condicionada
  ao oráculo externo. A medida que motivou a fronteira (5 rodadas, 31 itens, 17 sobre o próprio instrumento, 0 linha
  de aplicação) continua registrada como risco.
- **Despacho do `revisor-independente`** continua só em PR vermelho de código, até 3 rodadas
  (`D-2026-11-06-REVISAO-CONVERGENCIA`, `scripts/classe-risco.mjs`). Ampliar é decisão separada.
- **Geradoras congeladas** (`D-2026-11-10-METODO-FABLE-5-2`) e **gates humanos** (`RUNBOOK-FORMAT.md`) ficam como estão.
- **`BANCADA-RS-RESISTENCIA-DE-SKILL.md`** e o detector suspenso do `GAP-MAP.md` ganham nota de que a cláusula que os
  bloqueava caiu; montá-los é decisão própria.
- Decisões, ADRs, BRIEFs e pesquisas antigas que citam a moratória **não são reescritos** (registro histórico).

## Risco declarado

A moratória existia por medida, não por opinião: auditoria sobre o próprio instrumento consumiu rodadas sem alterar
código de aplicação. Sem ela, a proteção contra esse laço fica no limite do T3 e na triagem do plano.

## Onde a regra foi tirada

`CLAUDE.md` §⛔ · `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md` (duas passagens) · `PLAYBOOK.md` ·
`ORACLE-DEFICIT.md` · `REASONING-TRAITS.md` (fronteira do T3) · notas em `BANCADA-RS-RESISTENCIA-DE-SKILL.md` e
`GAP-MAP.md`.
