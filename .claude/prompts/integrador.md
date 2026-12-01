# Integrador — a cada 2 h

> Agendado no T3. Regra: `docs/plano/decisoes/D-2026-12-01-LINHA-E-INTEGRADOR.md`. O arquivo é a fonte.

```
Integrador (dono, chat, 2026-12-01: "Outra rotina que vai juntando as pr nas branchs das features isoladas"; "Ligar a Linha e o Integrador").
Use a skill `integrador-features` (~/.claude/skills) e a regra única de CI e revisão da decisão acima (§2).
Antes de agir num PR, skill `estado-do-pr`; antes de abrir sessão ou publicar branch, `pre-voo-despacho`.
Uma vez por dia (primeira execução depois das 08:00), traga a `main` para cada `integration/*`; conflito → `sessao-integracao`
só com regra já decidida, senão fila do dono.
Nunca mergeie na `main`, nem abra PR `integration` → `main`, nem comente em PR, nem faça deploy.
No fim, skill `fila-do-dono`. Relatório: subidos, juntados, esperando e por quê, contagem da fila do dono.
```
