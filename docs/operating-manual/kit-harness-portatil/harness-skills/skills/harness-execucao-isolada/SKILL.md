---
name: harness-execucao-isolada
description: Instala a execução isolada e a cerca de recursos — worktree por tarefa, `heavy-slot` (vagas para trabalho pesado), instalação de dependências da worktree sem reinstalar tudo, teste com escopo, branch longa `integration/<slug>`, limites de subagentes. Use quando várias sessões de agente colidem na mesma pasta, a máquina trava com build/teste pesado, ou ao instalar o harness em N2+. Triggers "worktree por tarefa", "agentes em paralelo sem conflito", "limitar processos pesados", "branch de integração", "a máquina trava".
---

# harness-execucao-isolada (camada L12)

Dois agentes na mesma pasta = um sobrescreve o outro. Dois builds pesados = máquina de joelhos. `<H>` = pasta `_harness`.

## Entradas do config
`capacidade.{vagas_pesadas, agentes_simultaneos, max_subagentes}`, `qualidade.{deps_cmd, teste_escopo}`, `fluxo.branch_longa`, `convencoes.{prefixo_branch, branch_base}`, `stack.gerenciador_pacotes`.

## Passos
1. **Gate** (`instalar-gates`, N2+): `scripts/heavy-slot.cjs` (+ `.test.mjs`). Vagas = `capacidade.vagas_pesadas` do `harness.config.json` (**alteração do kit**, lida da pasta acima de `scripts/`);
   a variável `LUMINARIS_HEAVY_SLOTS` (prefixo herdado do original) **vence** o config. As travas ficam em `<tmp>/luminaris-heavy-slots` (ou `LUMINARIS_HEAVY_SLOTS_DIR`):
   **compartilhadas entre os projetos da máquina, de propósito** — o limite é da máquina, não do projeto. No CI não faz nada.
   Uso: `node scripts/heavy-slot.cjs run [--label <nome>] -- <comando pesado>` (devolve o exit code do comando) · `node scripts/heavy-slot.cjs status` (`0/2 vagas ocupadas`). O revisor consulta `status` antes de começar.
2. **Worktree por tarefa**: `git worktree add ../<repo>-<slug> -b <prefixo><slug> <base>`. Uma tarefa = uma worktree = uma branch. **Remova só com `git worktree remove`** (nunca `rm -rf`: deixa metadado órfão).
3. **Deps da worktree** (`qualidade.deps_cmd`): reinstalar tudo a cada worktree é lento e quebra tipos/engine gerados. Estratégia por gerenciador:
   `npm/pnpm` → script que faz `junction`/symlink do `node_modules` do checkout principal (**e roda o gerador, ex.: `prisma generate`, na worktree**); `pip` → venv compartilhada; `go/cargo` → cache global (nada a fazer). Escreva isso em `scripts/worktree-deps.mjs` (peça ao dono se `deps_cmd` for `null`) e registre `[P]` até rodar uma vez.
4. **Teste com escopo**: o comando de `qualidade.teste_escopo` com `<caminho>`; suíte completa só no CI (ou `FULL_SUITE=1` explícito). Documente a **armadilha de ordem de argumentos** da sua ferramenta (ex.: a flag engolir o caminho) após rodar uma vez.
5. **Limites**: no máximo `max_subagentes` subagentes e `agentes_simultaneos` sessões; trabalho pesado só dentro do `heavy-slot`. Sessão com > `tokens_sessao` tokens → fecha etapa com **handoff** (o que está feito, decisões, próximos passos, arquivos e faixas de linha em edição).
6. **Branch longa** (`fluxo.branch_longa`): trabalho com 2+ PRs vive em `integration/<slug>`; PR **por fase**, nasce em draft, **1 commit por item do BRIEF** com o id no título; fase fecha com merge da base na branch. **Máximo 2 níveis de pilha** — squash-merge quebra PRs empilhados mais fundos. Filho sobre pai não mergeado é proibido fora de integração.
7. **Segurança da cerca**: `deny` de `rm -rf`, `git push --force`, `git reset --hard` em `settings.json` (da `harness-contexto`); worktree **nunca** compartilha o banco de dev com outra (SQLite/arquivo local → um arquivo por worktree).
8. **Smoke de ambiente**: um comando `scripts/ambiente-ok.mjs` (ou o equivalente) que prova que a worktree sobe: dependências, geração de código, uma consulta ao banco de teste. Sem isso, "funciona na minha worktree" é inverificável.

## Saída
`scripts/heavy-slot.cjs`, `scripts/worktree-deps.mjs` (ou equivalente), convenção de worktree e de branch no `CLAUDE.md`, limites no config.

## Verificação (binária)
- [ ] `node --test scripts/heavy-slot.test.mjs` → exit 0.
- [ ] Com `vagas_pesadas = 1` no config, `node scripts/heavy-slot.cjs status` imprime `0/1 vagas ocupadas` `[V]` (teste H-16b); com a variável de ambiente = 3 imprime `0/3`.
- [ ] `git worktree add` + `worktree-deps` + `ambiente-ok` → exit 0 numa worktree nova.
- [ ] `git worktree remove` limpa; `git worktree list` não mostra a worktree.
- [ ] `grep -c 'rm -rf' .claude/settings.json` ≥ 1 (está no `deny`).

## Lacunas
Dependência que não cabe no esquema de link (binário nativo por worktree), teste que só roda serial, banco compartilhado, máquina sem vaga suficiente → `classe=debito|gate`, `dominio=engenharia`, `exposicao=E2`.
