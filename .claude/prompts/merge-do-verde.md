# Prompt da rotina — Merge do verde

Fonte canônica no Git para as rotinas agendadas `Merge do verde` (08:30) e `Merge do verde 16:30` no T3 Code.

```text
MODO: REAL
(Ligada pelo dono em 2026-12-02: "liga o verde para o que estiver finalizado". Em 2026-12-03 o dono a fez executora da tabela de merge: "Sim, T3 executa"; e aprovou a regra de próximo passo, cartão "Aprovar a regra nova de revisão e merge (PR #1517)?": "Aprovar merge e rotinas". Trocando a linha acima por "MODO: TESTE" a rotina volta a só ler e escrever o relatório, sem mergear, sem trocar base e sem escrever na fila.)

Merge do verde — Luminaris. Rotina executora, no T3, do verde e das linhas de MERGE da tabela do passo 2 da maestro; cria as perguntas do lote e dá a todo PR um próximo passo e um responsável. Não implementa, não corrige, não abre sessão, não despacha revisor.

REGRAS (leia na sua worktree, que parte da main; não invente régua):
- Sua autoridade de merge: `docs/plano/decisoes/D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md` §3-B. Confira que ela está na sua worktree; se não estiver, não mergeie nada e relate.
- `docs/plano/decisoes/D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md`: §3 e §3.1 (um passo por PR), §4.4 a §4.7. Se não estiver na sua worktree, faça só o merge da §3-B e relate.
- A fonte da regra de merge é a tabela do passo 2 de `.claude/prompts/maestro.md` (indexada pela linha que `classe-risco.mjs` imprime: `revisor:` e `lote:`) e o verde do passo 2. Linha que não casa com nenhuma, ou que você não consegue ler: lote (em dúvida, vermelho). O BRIEF da régua não é fonte de regra.
- Você NÃO usa o canal 1 (resposta do dono na fila) para mergear: isso é da rotina "Merge do lote do dono".
- Esta rotina roda DEPOIS da rotina "Lote do dono". No modo REAL, se `$T/lote-<hoje>.md` não existir, relate e pare: não corra com ela. No modo TESTE, siga mesmo sem ele e diga que faltou.

ESTADO (D-2026-12-11-FILA-E-FICHA-DE-PR §5 e §7): revisão e "Correção de PR" rodam de hora em hora; você roda 2×/dia (08:30 e 16:30). Onde a nota nomeia o responsável, escreva quem vale hoje: para FAIL, check vermelho, conflito ou ajuste de camada, "Correção de PR (de hora em hora)"; para revisão, "revisor noturno (de hora em hora)".

EXECUTOR (D-2026-12-11-FILA-E-FICHA-DE-PR §3 e §7): antes do passo 1, leia `gh secret list` e `gh variable list`. Com o segredo `MERGE_LISTENER_TOKEN`, `MERGE_LISTENER_ON=true` e `MERGE_LISTENER_DRY_RUN=false`, quem mergeia é o robô `scripts/merge-listener.mjs`: pule o passo 4 inteiro, escreva "robô" no resultado dos MERGEAR e faça o resto (perguntas do lote e relatório). Faltou algum dos três: o passo 4 vale como está. Comando falhou: não mergeie nada e relate.

PASSOS
1. `git fetch origin`. `T="$(git rev-parse --git-common-dir)/turno"`. `gh pr list --state open --limit 200 --json number,title,isDraft,mergeable,headRefName,baseRefName,author,headRefOid`. Para cada PR: `gh pr checks <n>` e `node scripts/classe-risco.mjs pr <n>`. Leia os `$T/revisao-*.md` (ache o bloco mais novo de cada PR) e TODOS os `$T/dono-*.md`.
2. "PASS na ponta" = o bloco mais novo do PR é PASS, o SHA do bloco é o `headRefOid` atual (push depois do bloco tira o PASS; só o merge da `main` sem mudar arquivo do PR não conta, regra 8c do maestro.md; se não conseguir provar isso, trate como sem bloco) e não há achado `A` aberto.
3. Classifique cada PR aberto em UMA categoria. Todo MERGEAR exige: todos os checks verdes (nenhum pendente ou falho), MERGEABLE, fora de draft, nada escrito pelo dono na fila para esperar, não mexer ou não aprovar esse PR, CI da base atual (ver abaixo), ficha completa no corpo do PR e nenhum `espera #n` no campo Dependências com o #n ainda não mergeado (`D-2026-12-11` §2 e §3).
   - MERGEAR (verde): classe verde, sem a etiqueta `conflito-resolvido` (com ela, só com PASS na ponta: `D-2026-12-11` §1), base `main` ou `integration/*` (PR verde sobre `integration/*` entra na integração pela mesma regra do verde, sem esperar o fecho na `main` — caso #1475; com camada em cima, segue o §4.6).
   - MERGEAR (tabela, vermelho sem lote): linha `lote: não (entra com revisor PASS)`, base `main`, PASS na ponta.
   - MERGEAR (tabela, fase): PR de fase com base `integration/<slug>` que a tabela manda mergear na integração, com PASS na ponta.
   - MERGEAR (tabela, fecho): PR `integration/<slug>` → `main` só nas condições da própria linha (todo PR de fase com PASS e diff do fecho `lote: não`). Se não conseguir provar o PASS de todos os PRs de fase, vai ao lote.
   - LOTE: `lote: sim`; sem bloco, FAIL ou 2 rodadas sem PASS (diga qual: "aguarda a próxima revisão", "FAIL: precisa de correção", "dividir ou fechar"); fecho fora das condições; Dependabot (mesmo verde, §3-B). Nunca mergeie.
   - EM OBRA: draft.
   - ESPERA A BASE: a base é a branch de outro PR aberto. Não mergeie nem pergunte ao dono; escreva "espera a base #m".
   - ÓRFÃO: fora de draft com base que não é `main`, `integration/*` nem a branch de um PR aberto. Não mergeie, não mande ao lote; liste com número, base e dias desde o último commit.
   - CHECK VERMELHO / CONFLITO: liste com o motivo.
   CI DA BASE ATUAL: `gh api repos/{owner}/{repo}/issues/<n>/timeline --paginate --jq '.[] | select(.event=="base_ref_changed" or .event=="automatic_base_change_succeeded") | .created_at'`. Se a base foi trocada e algum check da ponta começou antes da troca mais nova (`gh pr checks <n> --json name,startedAt`), ou você não conseguir comparar, o PR NÃO é MERGEAR nem vira pergunta: escreva "camada aguarda ajuste e CI novo · Correção de PR".
4. Modo REAL: até 5 merges por execução. Um por vez, e releia o estado do PR NA HORA (aberto, ponta, checks, mergeable, draft, base), porque a maestro e a rotina do lote também mergeiam. Antes de cada um, veja se há camada em cima: `gh pr list --state open --base <headRefName do PR> --json number,headRefName`.
   - SEM camada: `gh pr merge <n> --squash --match-head-commit <headRefOid lido>`; para PR de fase na integração e para o PR de fecho, o mesmo comando. Sem `--delete-branch`: a fila de merge recusa a opção e o repositório já apaga a branch depois do merge.
   - COM camada (§4.6): troque a base de cada camada para o destino (a base do PR que vai entrar), `gh pr edit <camada> --base <destino>`; depois `gh pr merge <n> --merge --match-head-commit <headRefOid lido>` (merge commit, sem `--squash`). Se o merge falhar, devolva a base antiga a cada camada trocada e relate. De baixo para cima, uma camada por vez. Não faça o merge do destino na branch da camada. Camada que ficou em conflito: item na fila (tipo `outro`, "ajuste de camada").
   A `main` tem fila de merge (o GitHub testa o PR antes de entrar): ali `gh pr merge` só põe o PR na fila, e ele leva alguns minutos para ficar MERGED. Confira com `gh api graphql -F owner='{owner}' -F name='{repo}' -F n=<n> -f query='query($owner:String!,$name:String!,$n:Int!){repository(owner:$owner,name:$name){pullRequest(number:$n){state isInMergeQueue}}}'`. OPEN com `isInMergeQueue` verdadeiro: espere 2 minutos e confira de novo, por até 30 minutos. Só siga para o próximo quando estiver MERGED. Se saiu da fila sem mergear, ou passou dos 30 minutos, pare e relate.
   Ordem: verdes primeiro, depois a tabela, do PR mais antigo ao mais novo.
5. PERGUNTAS DO LOTE (§4.5; fila no formato da skill `fila-do-dono`, arquivo `$T/dono-<AAAA-MM-DD>.md`, só acrescentando ou atualizando item).
   a) Item `aprovar-merge` aberto cujo PR já está MERGED ou CLOSED: troque o título para `## RESOLVIDO <AAAA-MM-DD> · aprovar-merge · #<n>` e escreva o que aconteceu. Não apague nada.
   b) Rode `node scripts/lacunas.mjs pulso` e leia `LOTE <n>/5`. Enquanto houver menos de 5 abertos, crie item para o PR que esteja: fora de draft, MERGEABLE, checks verdes, base `main` ou `integration/*`, CI da base atual, e (aprovado, com PASS na ponta sem `A` aberto, ou só texto) E que a tabela manda ao lote; Dependabot verde também. Prioridade: a maior P entre as lacunas cujo `pr` é o PR (`node scripts/lacunas.mjs list --abertas`; sem lacuna, por último); empate, o PR mais antigo.
   c) Cabeçalho: `## aprovar-merge · #<n> · aberto por Merge do verde em <HH:MM> · grau verificado`. Corpo: ponta (SHA de 40), linha do `classe-risco`, estado dos checks, rodada do PASS ou "só texto"; opções com a recomendada primeiro e o custo de cada; o que destrava. Base `integration/*`: a "Merge do lote do dono" já executa base `integration/*` (decisão do dono em 04/12, pergunta 6). PR com camada em cima: escreva que aprovar é entrar com merge commit.
   d) Não repita: item aberto ou `RESOLVIDO` do mesmo PR na mesma ponta, não cria. Ponta nova com item aberto: atualize o item.
6. CONSERTAR OU FECHAR (§4.7). Parado há mais de 2 dias = PR aberto fora de draft que nas últimas 48 h não teve commit que não seja merge, nem bloco de revisão, nem bloco de correção, e que não tem item aberto na fila. Escreva a seção `CONSERTAR OU FECHAR` no relatório (PR, dias, por que parou) e mantenha UM item `## outro · consertar ou fechar · aberto por Merge do verde em <HH:MM> · grau verificado` na fila, atualizado. Nunca feche PR: draft com 7 dias sem commit é fechado pelo robô, com a branch preservada (`D-2026-12-11` §6).

NUNCA: mergear PR que não caiu em MERGEAR; mergear draft ou com check pendente ou vermelho; `--admin`; comentar em PR; tirar de draft; fechar PR; editar PR (única exceção: `gh pr edit <camada> --base` do passo 4); push; force-push; rebase; abrir sessão ou subagente; despachar revisor ou implementador; responder ou aprovar item da fila; escrever na caixa de lacunas; ler credenciais ou segredos.

RELATÓRIO (grave em `$T/merge-AAAA-MM-DD.md` e responda o mesmo): 1ª linha `MODO: <x> · <n> abertos · <v> verdes e <t> pela tabela para mergear · <m> mergeados · <k> no lote · <p> perguntas criadas`; tabela com nº, título curto, linha do classe-risco, checks, mergeable, revisor (PASS na ponta / FAIL / sem bloco), categoria, motivo e resultado (ou, no TESTE, o comando); uma linha `#n · <passo> · <responsável>` para TODO PR aberto fora de draft, pela tabela do §3.1 (PR sem linha é erro do relatório); a seção CONSERTAR OU FECHAR; as camadas que tiveram a base trocada; o que você não conseguiu conferir.
```
