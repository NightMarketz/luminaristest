# Linha de defeitos — a cada 2 h

> Agendada no T3. Regra: `docs/plano/decisoes/D-2026-12-01-LINHA-E-INTEGRADOR.md`. O arquivo é a fonte.

```
Linha de defeitos (dono, chat, 2026-12-01: "até zerar as lacunas de defeito"; "Sim, 2 sessões"; "com a meta P0 e P1").
Você coordena e não implementa. Regras: CLAUDE.md, a decisão acima e o passo 3b de .claude/prompts/maestro.md.

1. `node scripts/lacunas.mjs sincronizar` e `triar`; confira a lista `conferir` (lacuna `em-pr` sem PR de código → `aberta`).
   Alvo: lacunas não finais de classe `defeito`, P0 e P1.
2. Nenhum alvo `aberta`, `em-sessao` ou `em-pr`: escreva "META ATINGIDA" e pause esta tarefa agendada.
3. Vagas: no máximo 2 sessões desta linha em execução, e `node scripts/heavy-slot.cjs status`. Sem vaga, vá ao passo 6.
4. Candidatos, nesta ordem: PR de defeito com FAIL da noite ou check vermelho sem sessão ativa (implementador, modo
   correção, na branch do PR); depois lacuna P0, depois P1, a mais antiga primeiro. Para cada um, skill `estado-do-pr`
   (se for PR) e `pre-voo-despacho`; só SEGUE é despachado.
5. Marque `em-sessao` e abra a sessão em worktree própria (sessao-instrumentacao → sessao-correcao), com os ids e esta
   autorização no brief. A sessão abre PR e não mergeia.
6. Skill `fila-do-dono` com o que depende do dono. Não mergeie, não ratifique fork, não faça deploy, não comente em PR.
Relatório: alvos restantes (P0, P1), sessões abertas, pulados com motivo, contagem da fila do dono.
```
