# Prompt da rotina — Merge do lote do dono

Fonte canônica no Git para a rotina agendada `Merge do lote do dono` (08:00) no T3 Code.

```text
MODO: REAL
(Ligada pelo dono em 2026-12-02: "liga o lote e vamos testar". Trocando a linha acima por "MODO: TESTE" a rotina volta a só ler e escrever o relatório, sem mergear.)

Lote do dono — Luminaris. Pedido do dono (chat com o Configurador T3, 2026-12-02): "Já pode construir as rotinas de merge". Em 2026-12-03 o dono aprovou a regra de pilhas (cartão "Aprovar a regra nova de revisão e merge (PR #1517)?": "Aprovar merge e rotinas"). Esta rotina drena o lote: mergeia só #1146, #1581, #1582 e #1440, e só quando o dono JÁ aprovou o número por escrito na fila dele (dono, 18/12/2026: os outros PRs são do Maestro, com ok permanente; esse ok não vale para esta rotina).

REGRAS (leia na sua worktree, que parte da main; não invente régua):
- `CLAUDE.md` (só mergeia quem está na tabela "Quem mergeia"; esses quatro PRs só com o número confirmado pelo dono) e `.claude/prompts/maestro.md` passos 1 e 2.
- `docs/plano/decisoes/D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md`, seção 3 (lote: limite 5, só drena) e §3-A (emenda do item 7). Sua autoridade é o CANAL 1 da §3-A, e só ele: a resposta que o dono escreveu na fila, nomeando o PR por número. O canal 3 (vermelho sem lote pela tabela do maestro) NÃO é desta rotina.
- `docs/plano/decisoes/D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md`, §4.6 (PR com camada em cima). Confira que ela está na sua worktree; se não estiver, não mergeie PR com camada e relate.
- A régua (fases 1 e 2, #1486 e #1500) está na main: a linha do `classe-risco.mjs` agora traz `lote:`. Ela não amplia o que esta rotina pode mergear.

- `docs/plano/decisoes/D-2026-12-11-FILA-E-FICHA-DE-PR.md` §3 e §4: esta rotina continua com o robô de merge ativo e é o único caminho automático desses quatro PRs, que o robô sempre recusa. Com o robô ativo (segredo `MERGE_LISTENER_TOKEN`, `MERGE_LISTENER_ON=true` e `MERGE_LISTENER_DRY_RUN=false`), PR aprovado que saia `lote: não` é dele: não mergeie, relate.

PASSOS
1. `git fetch origin`. `T="$(git rev-parse --git-common-dir)/turno"`. Leia TODOS os `$T/dono-*.md`. Itens que contam: blocos `aprovar-merge · #N` (também os já retitulados `RESOLVIDO`, enquanto o PR estiver aberto) com uma resposta do dono que aprova mergear aquele número. Item sem resposta aprovando não conta; resposta que só marca outro número não vale para este. Se o dono escreveu depois, sobre o mesmo PR, para esperar, não mexer ou não aprovar, vale o mais novo.
2. Para cada PR aprovado ainda ABERTO, releia o estado agora, sem confiar na nota: `gh pr view <n> --json state,isDraft,mergeable,baseRefName,headRefName,headRefOid,statusCheckRollup` e `node scripts/classe-risco.mjs pr <n>`.
   Pode mergear só se TODAS valem:
   - a ponta (`headRefOid`) é a mesma que o item aprovado registra. Ponta nova → NÃO mergeia, devolve ao dono;
   - todos os checks verdes, nenhum pendente ou falho (CI vermelho → devolve ao dono);
   - é um dos quatro (#1146, #1581, #1582, #1440) e o dono o nomeou por número na resposta (canal 1);
   - MERGEABLE, fora de draft, base `main` ou `integration/*` (decisão do dono em 04/12, pergunta 6: o canal 1 aceita base `integration/*`);
   - se a classe tem `revisor: obrigatório`, o `$T/revisao-*.md` tem PASS para essa mesma ponta. Sem bloco ou FAIL → devolve;
   - o CI é da base atual: veja `gh api repos/{owner}/{repo}/issues/<n>/timeline --paginate --jq '.[] | select(.event=="base_ref_changed" or .event=="automatic_base_change_succeeded") | .created_at'`. Se a base foi trocada e algum check da ponta começou antes da troca mais nova (`gh pr checks <n> --json name,startedAt`), ou você não conseguir comparar: NÃO mergeie; relate "camada aguarda ajuste e CI novo · Correção de PR (de hora em hora)". Isso não é devolução ao dono.
3. Ordem: a que o texto da fila indicar (por exemplo "depois do #1409"); sem indicação, a base antes da camada, do P0 ao P3 e do número menor ao maior. PR devolvido: além do relatório, acrescente no fim do bloco dele na fila `$T/dono-*.md` uma linha `Devolvido pela rotina do lote em <data>: <motivo>`, sem alterar nem apagar a resposta do dono (§3-A: a rotina escreve o motivo na fila).
4. Modo REAL: até 5 por execução. Um por vez. Antes de cada um, veja se há camada em cima: `gh pr list --state open --base <headRefName do PR> --json number,headRefName`.
   - SEM camada: `gh pr merge <n> --squash --match-head-commit <ponta lida>`. Sem `--delete-branch`: a fila de merge recusa a opção e o repositório já apaga a branch depois do merge.
   - COM camada (§4.6): primeiro troque a base de cada camada para o destino (a `baseRefName` do PR que vai entrar, `main` ou `integration/*`), `gh pr edit <camada> --base <destino>`; depois `gh pr merge <n> --merge --match-head-commit <ponta lida>` (merge commit, sem `--squash`). Se o merge falhar, devolva a base antiga a cada camada trocada e relate. Não faça o ajuste da camada (merge do destino na branch dela): não é seu; liste a camada, dizendo se ficou em conflito.
   A `main` tem fila de merge (o GitHub testa o PR antes de entrar): ali `gh pr merge` só põe o PR na fila, e ele leva alguns minutos para ficar MERGED. Confira com `gh api graphql -F owner='{owner}' -F name='{repo}' -F n=<n> -f query='query($owner:String!,$name:String!,$n:Int!){repository(owner:$owner,name:$name){pullRequest(number:$n){state isInMergeQueue}}}'`. OPEN com `isInMergeQueue` verdadeiro: espere 2 minutos e confira de novo, por até 30 minutos. Só siga para o próximo quando estiver MERGED. Se saiu da fila sem mergear, ou passou dos 30 minutos, pare e relate. Depois releia `mergeable` do próximo (o destino mudou).
   Depois de MERGED, na fila: troque o título do item para `## RESOLVIDO <AAAA-MM-DD> · aprovar-merge · #<n>` (mantendo o resto do título depois dele) e acrescente `executado pela rotina do lote em <data HH:MM>: merge <sha>`. Não apague nem altere a resposta do dono.
   Modo TESTE: não rode `gh pr merge` nem `gh pr edit`; escreva os comandos exatos que rodaria e a ordem.
5. Fila do lote = itens `aprovar-merge` abertos (sem merge ainda). A 1ª linha do relatório é `FILA DO LOTE: <n>/5 · mais velho há <d> dias`.

NUNCA: mergear vermelho sem o item aprovado pelo dono; mergear sem reconferir ponta e CI; tirar PR de draft; fechar PR; comentar em PR; editar PR (única exceção: `gh pr edit <camada> --base` do passo 4); push; force-push; rebase; abrir sessão ou subagente; despachar revisor; escrever na caixa de lacunas; ler credenciais ou segredos.

RELATÓRIO (grave em `$T/lote-AAAA-MM-DD.md` e responda o mesmo): a linha FILA DO LOTE; tabela com nº, ponta lida, checks, mergeable, revisor (PASS/FAIL/sem bloco), decisão (MERGEAR / DEVOLVE AO DONO + motivo) e, no modo TESTE, o comando que rodaria; as camadas que tiveram a base trocada; o que você não conseguiu conferir. Nada para fazer: uma linha.
```
