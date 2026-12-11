---
id: "D-2026-12-10-CLAUDE-SHIP-E-CORRECAO"
tipo: "decisao"
dominio: "processo"
titulo: "PR acompanhado pelo Claude Ship fica fora da correção automática"
estado: "decided"
autorizacao: "dono, chat com o Engenheiro DevOps, 2026-12-10: 'Temos que usar isso' e 'Altera a rotina do devOps pra isso'"
atualizado: "2026-12-10"
---
# D-2026-12-10-CLAUDE-SHIP-E-CORRECAO

**Estado:** `decided` no pedido de usar o Claude Ship na rotina de PR. A forma abaixo é **(leitura do agente)**: o dono
confirma ou corrige ao aprovar o PR no lote.

**Emenda:** [D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO](D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md) (§3.1 linha 1, §4.2 e §4.6).

## 1. Por que a rotina não roda o Claude Ship

- A documentação do Claude Code diz que, em `bypassPermissions` e em sessão de fundo, nenhum acompanhamento começa.
- As sessões das rotinas do T3 rodam em `bypassPermissions` (conferido nos registros de sessão em 10/12/2026).
- O `/steward` responde comentário de revisão e pede nova revisão, o que a correção automática não pode fazer.

## 2. A regra

- O Claude Ship é usado pelo dono, num chat dele em modo auto: `/steward <número>`, com a branch do PR em checkout.
- Antes, o PR recebe a etiqueta `claude-ship`. A "Correção de PR" não toca em PR com essa etiqueta (nem correção, nem
  ajuste de camada) e o cita no chat como "com o Claude Ship, não toquei".
- Parou o acompanhamento (`/ship stop`): tire a etiqueta. Esquecida, o PR fica sem correção automática até alguém tirar.

## 3. O que não muda

Revisão, aprovação do dono, merge, os tetos da correção e as outras rotinas. O Claude Ship não aprova nem mergeia.
