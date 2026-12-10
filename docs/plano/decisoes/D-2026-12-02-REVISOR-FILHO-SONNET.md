---
id: "D-2026-12-02-REVISOR-FILHO-SONNET"
tipo: "decisao"
dominio: "governanca"
titulo: "Plano B do revisor da noite: o filho despachado pode ser Sonnet fora da frente fiscal"
estado: "decided"
autorizacao: "dono, chat, 2026-12-02: \"Pode rodar sonnet sim\", em resposta às duas opções do achado A1 do #1468 (1. Opus sempre; 2. exceção registrada em Sonnet); escolhida a opção 2"
atualizado: "2026-12-02"
---
# D-2026-12-02-REVISOR-FILHO-SONNET — Plano B do revisor da noite: o filho pode ser Sonnet fora da frente fiscal

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-02: "Pode rodar sonnet sim" (achado A1 do #1468, opção 2)  
**Depende de:** [D-2026-11-25-BRANCH-LONGA-E-TURNOS](D-2026-11-25-BRANCH-LONGA-E-TURNOS.md)  
**Desbloqueia:** —  

## Decisão

Quando o agente `revisor-independente` não carrega na sessão agendada da noite
(`.claude/prompts/revisor-noturno.md`, passo 4, o caso de 25/11), o turno despacha um **filho** em worktree isolada que
segue `.claude/agents/revisor-independente.md` ao pé da letra. O modelo desse filho é:

- **Opus** em PR fiscal, contábil, de schema ou de auth;
- **Sonnet** fora da frente fiscal.

## Escopo (não ampliar)

- Vale só para o filho do **plano B do revisor da noite**.
- O agente `.claude/agents/revisor-independente.md` continua `model: opus`. A regra do dono de 29/11 (`CLAUDE.md`,
  "Papéis em `.claude/agents/`": `revisor-independente` em Opus) vale inteira para ele.
- Não altera o revisor despachado de dia pelo maestro, nem o recuo do `maestro.md` (passo 2, "Recuo": filho no modelo
  do cabeçalho do agente, maestro.md:64).
- Não cria gate, hook nem rodada nova de revisão, e não mexe no teto de 3 rodadas por PR (regra ⛔ da bancada).

## Motivo

O plano B é raro (só acontece quando o tipo de agente não carrega) e Opus em todo filho custa mais do que o ganho nos
PRs fora da frente fiscal. Na frente fiscal, contábil, de schema e de auth o Opus fica.

## Risco aceito

No plano B, fora da frente fiscal, a revisão é mais fraca do que a do agente em Opus. O dono aceitou isso em
02/12. O revisor continua sendo um agente separado de quem implementou, e a guarda de recall do
`MODEL-TUNING.md` segue valendo para o formulário.

## Relação com decisões anteriores

- [D-2026-09-23-SONNET-PARA-OPUS-LOW](D-2026-09-23-SONNET-PARA-OPUS-LOW.md), linha 24 ("Opus sem dial
  (`revisor-independente`)"): continua verdadeira para o agente. Esta decisão trata só do filho do plano B e não
  emenda aquela.
- [D-2026-11-25-BRANCH-LONGA-E-TURNOS](D-2026-11-25-BRANCH-LONGA-E-TURNOS.md), tabela do §6 (linha 107, revisor em
  Opus 5.5 "o do próprio arquivo"): continua verdadeira para o agente. O filho do plano B é a única exceção.

## Onde a exceção está escrita

`.claude/prompts/revisor-noturno.md` (passo 4), `CLAUDE.md` (seção "Turnos") e `.claude/prompts/maestro.md` (passo 2,
lista de papéis). Os três citam esta decisão.
