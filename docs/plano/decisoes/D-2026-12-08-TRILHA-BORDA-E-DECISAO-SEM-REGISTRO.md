---
id: "D-2026-12-08-TRILHA-BORDA-E-DECISAO-SEM-REGISTRO"
tipo: "decisao"
dominio: "processo"
titulo: "Uma trilha com um dono, testes de borda antes do PR de produto e decisão sem registro reprova"
estado: "decided"
autorizacao: "dono, chat com o Configurador T3, 2026-12-08: 'Sim, pode aplicar as regras, abrir o pr'"
atualizado: "2026-12-08"
---
# D-2026-12-08-TRILHA-BORDA-E-DECISAO-SEM-REGISTRO

**Estado:** `decided`. Registra três regras de processo. O texto que vale está nos arquivos citados em cada item; aqui ficam a decisão e a origem.

**Emenda:** [`_OPERATING-GATES.md`](../../../.claude/skills/_OPERATING-GATES.md) (OPS-007), [`implementador.md`](../../../.claude/agents/implementador.md) e [`revisor-independente.md`](../../../.claude/agents/revisor-independente.md).

## 1. Uma trilha, um dono

Branch de trilha sob os turnos da maestro não recebe sessão manual em paralelo. Assumir à mão exige pausa declarada pelo dono e handoff fechado. Texto: OPS-007, item 9.

## 2. Testes de borda antes do PR de produto

Volume acima do limite da página, troca de contexto em voo e zero contra histórico, nos casos em que se aplicam. Texto: `implementador.md`.

## 3. Fiscal, contábil e decisão sem registro

Código fiscal ou contábil não entra na `main` com ressalva de "não usar em produção". Decisão `assumido` sem a frase do dono reprova na revisão. Texto: `revisor-independente.md`.
