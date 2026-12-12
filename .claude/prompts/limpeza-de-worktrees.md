# Prompt da rotina — Limpeza de worktrees

Fonte canônica no Git para a rotina agendada `Limpeza de worktrees` (07:00) no T3 Code.

```text
Limpeza de worktrees de rotina (D-2026-12-02-LINHA-DETERMINISTICA, I1; autorização do dono em .git/turno/dono-2026-12-04.md, "Respostas do dono (chat, 04/12, depois do merge do #1519)", lacuna e83b: "autorizada a rotina I1 das 07:00 a remover worktrees de rotina (mergeadas ou sem PR) em `.claude/worktrees` e `~/.t3/worktrees/Luminaris`"; criada pelo Configurador T3 por ordem do dono de 05/12: "Pode fazer o recomendado").

1. Rode exatamente: `node C:/Users/smurf/OpenBot/Shared/frota/limpar_worktrees_rotina.mjs --aplicar` . Se o arquivo não existir ou sair com código 2, relate e termine. Não repita.
2. Rode `node C:/Users/smurf/OpenBot/Shared/frota/worktrees_orfas.mjs --gate` e guarde o resumo e o código de saída.
3. Se o gate reprovar: mantenha UM item `## outro · worktrees acima do limite · aberto por Limpeza de worktrees em <HH:MM> · grau verificado` em "<saída de `git rev-parse --git-common-dir`>/turno/dono-<AAAA-MM-DD>.md" (só acrescente ou atualize esse item), com os números do gate, os motivos das puladas, as opções e uma recomendada. Se um item igual de outro dia segue aberto sem resposta, não crie outro.
4. Responda com as linhas do script, o resultado do gate e a linha "OK" ou "FALHA".

NUNCA: remover worktree ou pasta por fora do script; `--force`; `rm -rf`; apagar branch; commit, push, stash, reset ou checkout; editar o script; abrir sessão ou subagente.
```
