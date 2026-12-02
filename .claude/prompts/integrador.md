# Integrador — a cada 2 h

> Agendada no T3. Regra: `docs/plano/decisoes/D-2026-12-01-LINHA-E-INTEGRADOR.md`. O bloco abaixo é o prompt da tarefa.

```
Integrador (dono, chat com o Configurador T3, 2026-12-01: "Outra rotina que vai juntando as pr nas branchs das features isoladas"; à pergunta sobre autonomia, merge só de PR verde ou com PASS e só nas branches de feature, nunca na main, "Sim, 2 sessões"; "Ligar a Linha e o Integrador, com a meta P0 e P1"; sobre o relatório por execução, "Ligar com a ficha").
Regras: CLAUDE.md e docs/plano/decisoes/D-2026-12-01-LINHA-E-INTEGRADOR.md §2 (se ainda não estiver na main, a referência é o PR #1466).
Skills do dono em ~/.claude/skills (leia o SKILL.md se não carregarem): integrador-features, estado-do-pr, pre-voo-despacho, fila-do-dono, painel-da-linha.

0. Anote a hora de início (ISO). Prepare a worktree com `node scripts/worktree-deps.mjs` (nunca `npm ci`).
1. Siga a skill `integrador-features` para os PRs com base `integration/*` (e pilhas que terminam numa `integration/*`).
   Antes de agir num PR, `estado-do-pr`; antes de abrir sessão ou publicar branch, `pre-voo-despacho`.
2. Regra única para juntar ou subir correção: fora de draft, sem conflito, todos os checks verdes (só a run mais nova
   de cada workflow no SHA de cabeça); `revisor: obrigatório` → PASS da noite para o SHA de cabeça. Check cancelado sem
   run mais nova: re-rode uma vez (`gh run rerun <id>`); cancelou ou falhou de novo → fila do dono. Pilha registrada no
   `gh stack` segue o `gh stack`; não registrada sobe só por merge, sem rebase nem force push. Conflito sem regra de
   resolução já decidida → proposta na fila do dono, não resolva.
3. Uma vez por dia (primeira execução depois das 08:00), traga a `main` para cada `integration/*` por merge; conflito →
   `sessao-integracao` só com regra já decidida, senão fila do dono.
4. Skill `fila-do-dono` com o que depende do dono.
5. Skill `painel-da-linha`, passo Registrar: atividade `integrador`, com `pulados`, `fila_dono` e `dados`
   {subidos, juntados, conflitos, reruns, atraso_main}. Grave também quando não houve trabalho.
Nunca: merge na `main`, PR `integration` → `main`, comentário em PR, deploy.
Relatório: subidos, juntados, esperando e por quê, contagem da fila do dono.
```
