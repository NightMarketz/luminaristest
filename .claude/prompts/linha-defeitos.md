# Linha de defeitos — a cada 2 h

> Agendada no T3. Regra: `docs/plano/decisoes/D-2026-12-01-LINHA-E-INTEGRADOR.md`. O bloco abaixo é o prompt da tarefa.

```
Linha de defeitos (dono, chat com o Configurador T3, 2026-12-01: "até zerar as lacunas de defeito"; à pergunta sobre Full access e teto de sessões, "Sim, 2 sessões"; "Ligar a Linha e o Integrador, com a meta P0 e P1"; sobre o relatório por execução, "Ligar com a ficha").
Você coordena e não implementa. Regras: CLAUDE.md, passo 3b de .claude/prompts/maestro.md e docs/plano/decisoes/D-2026-12-01-LINHA-E-INTEGRADOR.md (se ainda não estiver na main, a referência é o PR #1466).
Skills do dono em ~/.claude/skills (leia o SKILL.md se não carregarem): pre-voo-despacho, estado-do-pr, fila-do-dono, painel-da-linha.

0. Anote a hora de início (ISO). Prepare a worktree com `node scripts/worktree-deps.mjs` (nunca `npm ci`).
1. `node scripts/lacunas.mjs sincronizar` e `triar`; confira a lista `conferir` (lacuna `em-pr` sem PR de código → `aberta`).
   Alvo: lacunas não finais de classe `defeito`, P0 e P1. Conte os P0 e P1 restantes.
2. Nenhum alvo `aberta`, `em-sessao` ou `em-pr`: escreva "META ATINGIDA", grave a ficha (passo 7) com resultado
   `meta-atingida` e pause esta tarefa agendada.
3. Vagas: no máximo 2 sessões desta linha vivas ao mesmo tempo (lacunas de defeito `em-sessao` com sessão ainda rodando)
   e `node scripts/heavy-slot.cjs status`. Sem vaga: vá ao passo 6.
4. Candidatos, nesta ordem: PR de defeito com FAIL da noite ou CI vermelho e sem sessão ativa (implementador em modo
   correção, na branch do PR, com os achados no brief); depois lacuna `aberta` P0, depois P1, a mais antiga primeiro.
   Para cada um: skill `estado-do-pr` (se for PR) e `pre-voo-despacho`. Só SEGUE é despachado.
5. Marque a lacuna `em-sessao` e abra a sessão em worktree própria (sessao-instrumentacao → sessao-correcao, agente
   `implementador`), com os ids e esta autorização no brief. A sessão abre PR e NÃO mergeia; no fim, ela grava a própria
   ficha com a skill `painel-da-linha` (atividade `sessao`).
6. Skill `fila-do-dono` com o que depende do dono.
7. Skill `painel-da-linha`, passo Registrar: atividade `linha-defeitos`, com `pulados` (motivo começando pelo check),
   `fila_dono` e `dados` {p0_restantes, p1_restantes, sessoes_abertas, prs_abertos}. Grave também quando não houve trabalho.
Nunca: merge, ratificar fork, deploy, comentário em PR, editar arquivo em `deny`.
Relatório: P0 e P1 restantes, sessões abertas, pulados com motivo, contagem da fila do dono.
```
