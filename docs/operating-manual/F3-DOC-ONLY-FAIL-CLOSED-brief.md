# BRIEF — F3: PR só de documento sem efeito de merge no CI (replanejamento do #1559)

**Nó:** `GOV-FILA-DOCS` (o nó só existe na branch do #1561; ver Dependências de merge) · **Lacunas:** `L-20261209-170415-3d62`, `L-20261209-170415-ed94`, `L-20261209-170416-e984`, `L-20261209-170416-3589`, `L-20261209-194859-f298`, `L-20261210-065311-31f4`
**Estado:** desenho fechado, nenhum fork exigido antes de implementar. Este BRIEF não implementa nada.
**Base lida:** `main` em `4e5178cd1`; #1559 (`ci/f3-doc-only-automerge`) em `1dcea1986`; decisão `D-2026-12-09-FILA-DE-PR-DOCS` na branch `local/regras-fila-docs`; revisões r1 (`86519c75e`), r2 (`d10ce0309`) e r3 (`bc9a654a7`).

## Contexto

O #1559 tentou entregar a F3 da decisão `D-2026-12-09-FILA-DE-PR-DOCS` ("auto-merge só em `docs/**` e `*.md` fora da faixa do CODEOWNERS; `.claude/**`, `CLAUDE.md`, `.github/**` e `scripts/**` seguem com revisão do dono") e foi reprovado 3 vezes. O achado ainda aberto (r3-A1): se o comando que desarma o auto-merge falhar, um head que não é documento chega à fila de merge sem o dono.

**Autorização para planejar, implementar e revisar:** dono, cartão no chat do Engenheiro DevOps, 2026-12-10 19:01 (registro "respondido 2026-12-10 19:01 · correção parada · #1559"). Pergunta: "3 revisões sem aprovação, a falha era um código poder entrar na main sem você se uma etapa de segurança quebrasse. Como seguir?". Resposta: "Replanejar (Recomendado)", definida no cartão como "Refazer o desenho para bloquear quando houver falha. Custa planejamento, nova implementação e revisão."
**O que a autorização não cobre:** merge do #1559 ou do PR que este BRIEF gerar, e fechar o #1559. Os dois ficam com o dono (forks F-7 e F-8).

### Causa comum dos 7 achados

O #1559 pôs um efeito irreversível (armar auto-merge) dentro do `ci.yml`. Daí saem todos os achados:

1. O `ci.yml` de um `pull_request` roda na versão do próprio PR. Um gate escrito ali não protege contra o PR que o altera.
2. O efeito persiste depois da run que o criou. A segurança passou a depender de um segundo efeito (o desarme) dar certo em toda run futura: r1-A1, r2-A1, r3-A1.
3. Para o efeito existir o workflow ganhou permissão de escrita: r2-M1.
4. Para o PR de documento ficar rápido, checks exigidos passaram a ser pulados, e job pulado conta como verde: r1-A3.
5. A faixa protegida foi copiada para dentro do YAML: r1-A4. O detector, em shell sem teste, perdia o lado de origem do rename: r1-A2.

### Desenho escolhido

O `ci.yml` não ganha nenhum efeito de merge: nenhum job com escrita, nenhum `gh pr merge`, nenhum `--auto`, nenhum desarme. Quem enfileira PR de documento sem o dono é o merge listener que já está na `main`, ligado e ratificado pelo dono em 09/12: ele roda sempre a versão da `main`, só age em PR com `mergeStateStatus` `CLEAN` e classe `verde`, e enfileira com `--match-head-commit`. O PR novo entrega só o que sobra de útil do #1559 e é seguro por construção: detector testado que falha para "roda tudo", CODEOWNERS ampliado, e travas para que ninguém reintroduza efeito de merge no CI.

O PR novo não acrescenta caminho de merge e não tira nenhum check de nenhum diff. Por isso não existe cenário em que uma falha dele leve código à `main` sem o dono.

### Desenhos descartados

| Desenho | Por que não |
|---|---|
| (a) 2 PRs, o segundo com auto-merge e gate fail-closed em check exigido, válido também em `merge_group` | O gate moraria no `ci.yml`, que roda a versão do PR. No `merge_group` o lote mistura PR de documento com PR de código aprovado pelo dono: um gate "isto é só documento" exigido ali bloqueia o PR de código ou precisa de uma exceção, e a exceção é o furo. Duplica o listener. |
| (b) Enfileirar direto no `ci.yml` com `--match-head-commit`, sem `--auto` | A documentação do `gh pr merge` diz que, com fila exigida, "If required checks have not yet passed, auto-merge will be enabled": sem `--auto` o comando ainda arma estado persistente. Continua exigindo escrita num workflow que roda a versão do PR. O listener já faz isso a partir da `main`. |
| Patch do DevOps (desarme no `needs` do agregador `server`) | Fecha r3-A1 no caso da falha do comando, mas mantém a proteção como efeito colateral: run cancelada antes do job, rerun antiga e PR que edita o próprio `ci.yml` seguem abertos. |
| Atalho que pula `skill-audit`, `zinc-guard`, `scripts-tests` e `infra-lint` em PR de documento | Ganho medido: cerca de 69 s de relógio. Custo: reabre r1-A3. Fica como fork F-4, não recomendado. |

## Critérios de aceite (DoR)

1. **Dado** um PR cujo único diff é mover `server/src/a.ts` para `docs/a.md`, **quando** o detector recebe a saída de `git diff --no-renames --name-status -z` desse PR, **então** responde `code=true` (hoje a `main` responde `code=false`) — *Verificação:* `node --test scripts/ci-escopo.test.mjs`, caso T-3.
2. **Dado** um PR que só altera `docs/x.md` e `README.md`, **quando** o CI roda, **então** `changes` responde `code=false`, os jobs pesados são pulados como hoje, e `skill-governance`, `governance-presence`, `scripts-tests`, `zinc-guard` e `infra-lint` rodam — *Verificação:* `node --test scripts/ci-escopo.test.mjs`, caso T-1, e a run do PR de prova da fase 1 (`gh run view <id> --json jobs`).
3. **Dado** que o `git` ou o script falha, devolve lista vazia ou uma linha com status desconhecido, **quando** o passo do detector termina, **então** a saída é `code=true` e o job não fica vermelho por isso (erro ou borda) — *Verificação:* `node --test scripts/ci-escopo.test.mjs`, casos T-5 a T-8.
4. **Dado** o `ci.yml` depois do PR, **quando** o teste estrutural o lê, **então** não encontra `gh pr merge`, `enablePullRequestAutoMerge`, `enqueuePullRequest`, `GH_TOKEN`, nenhuma permissão `write`, e encontra `changes` no `needs` do agregador `server` (erro ou borda: a sabotagem que insere qualquer um deles deixa o teste vermelho) — *Verificação:* `npx jest --selectProjects unit src/__tests__/acceptanceCiStage.test.ts` em `server/`.
5. **Dado** um PR que altera `scripts/ci-escopo.mjs` ou `scripts/merge-listener.mjs`, **quando** `classe-risco` o classifica, **então** a classe é `vermelho` e o listener o recusa — *Verificação:* `node --test scripts/classe-risco.test.mjs` e `node scripts/classe-risco.mjs arquivos scripts/ci-escopo.mjs scripts/merge-listener.mjs --json`.

- [ ] **Não funcional:** o job `changes` termina em no máximo 60 s no PR de prova (17 s medidos hoje na run de `merge_group` 48596210015), sem `npm ci` e com 0 dependências novas — *Verificação:* `gh run view <id> --json jobs` na run do PR de prova, comparando `startedAt` e `completedAt` do job.

## Fora de escopo

- Qualquer efeito de merge dentro do `ci.yml` (armar, enfileirar, desarmar).
- Pular check em PR de documento além do que a `main` já pula.
- Mudar proteção da `main`, ruleset ou a variável `MERGE_LISTENER_ON` (atos do dono).
- Mudar o comando de efeito do merge listener (fork F-3).
- Ampliar a faixa vermelha além dos dois scripts do item I-5 (fork F-2).
- Fechar ou mergear o #1559; mergear o PR novo.
- Reaproveitar a branch `ci/f3-doc-only-automerge`.

## Fatos medidos que o desenho usa

| Fato | Grau | Como foi medido |
|---|---|---|
| `ci.yml` da `main` tem só `permissions: contents: read`, sem `gh pr`, sem `GH_TOKEN` | PROVADO | busca no arquivo em `4e5178cd1` |
| `changes` da `main` responde `code=false` para rename de código para `.md` | PROVADO | repositório descartável: `git mv server/src/a.ts docs/a.md`; `git diff --name-only HEAD^1 HEAD` lista só `docs/a.md`; `--no-renames --name-status` lista `A docs/a.md` e `D server/src/a.ts` |
| No `merge_group` o `changes` compara o lote inteiro contra a `main`; lote com 1 arquivo de código dá `code=true` | PROVADO | leitura das linhas 42 a 76 do `ci.yml` |
| Agregador `server` fica vermelho se `changes` falhar, for cancelado, ou se job for pulado sem `code == 'false'` | PROVADO | leitura da linha 349 em diante do `ci.yml` |
| `skill-governance`, `governance-presence`, `scripts-tests`, `zinc-guard`, `infra-lint` rodam sempre, sem `needs` | PROVADO | leitura do `ci.yml` |
| Merge listener: gatilhos `workflow_run`, `schedule`, `workflow_dispatch`; roda a versão da `main`; exige `CLEAN` e classe `verde`; falha do `classe-risco` vira recusa; efeito `gh pr merge <n> --squash --match-head-commit <sha>`, sem `--auto`, sem `--admin`, sem nova tentativa | PROVADO | leitura de `merge-listener.yml` e `scripts/merge-listener.mjs` |
| `MERGE_LISTENER_ON = true`, `MERGE_LISTENER_DRY_RUN = false` | PROVADO | `gh variable list` em 2026-12-10 |
| `.github/**`, `.claude/**`, `**/CLAUDE.md`, `docs/plano/decisoes/**`, `docs/adr/**` são `vermelho` | PROVADO | leitura de `scripts/classe-risco.mjs` |
| `scripts/merge-listener.mjs` e qualquer `scripts/*` fora da lista nominal são `verde` | PROVADO | `node scripts/classe-risco.mjs arquivos scripts/merge-listener.mjs --json` devolve `verde` |
| Job pulado por condicional reporta sucesso em check exigido | PROVADO | documentação do GitHub Actions (uso de condições em jobs) |
| Com fila exigida, `gh pr merge` arma auto-merge se os checks ainda não passaram, mesmo sem `--auto` | PROVADO em doc | manual do `gh pr merge` |
| Auto-merge só é desligado sozinho quando o push vem de quem não tem escrita | PROVADO em doc | documentação de auto-merge do GitHub |
| Checks leves somados: `skill-governance` 69 s, `scripts-tests` 64 s, `infra-lint` 27 s, `governance-presence` 18 s, `zinc-guard` 16 s | PROVADO | run de `merge_group` 48596210015 |
| Nenhum PR foi enfileirado pelo `github-actions[bot]` até hoje; o único PR com rótulo `merge-listener` (#1567) foi enfileirado pelo dono | PROVADO | timeline dos PRs e ledger do listener |

## Checklist de comportamentos

Um commit por item, com o id no título (`ci(governanca): I-1 detector de escopo testado`).

- **I-1.** Criar `scripts/ci-escopo.mjs` e `scripts/ci-escopo.test.mjs`: função pura que decide `code` a partir da saída de `git diff --no-renames --name-status -z`. Contrato em "Contratos". Fecha r1-A2 e `L-20261209-170416-e984`.
- **I-2.** No `ci.yml`, o passo do job `changes` passa a chamar o script. Mantém o id `changes`, o nome do job, a saída `code`, as duas bases de comparação (PR: `HEAD^1 HEAD`; `merge_group`: `FETCH_HEAD HEAD`) e o `fetch-depth`. Nada mais muda no arquivo: nenhum job novo, nenhum `if` novo ou alterado, nenhuma permissão, nenhum `needs` alterado. Fecha r1-A1, r2-A1, r2-M1, r3-A1, r1-A3 e r1-A4 por ausência.
- **I-3.** `.github/CODEOWNERS`: `/.claude/skills/` vira `/.claude/`; acrescenta `/docs/plano/decisoes/`, `/docs/plano/gates/`, `/docs/plano/trilhos/`, `/docs/plano/rejeitadas/` e `/docs/adr/`, todos com o mesmo dono das linhas atuais. Nenhuma linha removida.
- **I-4.** `server/src/__tests__/acceptanceCiStage.test.ts`: casos estruturais do critério 4, mais um caso que falha se `skill-governance`, `governance-presence`, `scripts-tests`, `zinc-guard` ou `infra-lint` ganharem `if:` ou `needs:`. O caso da linha 79 (o `needs` do agregador) fica como está.
- **I-5.** `scripts/classe-risco.mjs`: acrescentar `scripts/ci-escopo*` e `scripts/merge-listener*` à lista `VERMELHO`, no mesmo bloco de `scripts/dor-gate*`, com caso em `scripts/classe-risco.test.mjs`. Sem isso um PR `verde` poderia alterar o detector ou o próprio listener e ser enfileirado pelo listener. RATIFICAÇÃO PENDENTE: o PR já é `vermelho` por tocar `.github/**`, então o merge pelo dono ratifica.

## Contratos

### `scripts/ci-escopo.mjs`

- Exporta `decidirEscopo(saida: string): { code: boolean, motivo: string }`. `saida` é o texto de `git -c core.quotePath=false diff --no-renames --name-status -z <base> <head>` (registros `status\0caminho\0`).
- `code=false` só quando as 3 condições valem juntas: há ao menos 1 registro; todo status é `A`, `M` ou `D`; todo caminho termina em `.md` (minúsculo) e é diferente de `docs/architecture/lint-layer-gate.md`.
- Qualquer outra coisa é `code=true`: lista vazia, status `R`, `C`, `T`, `U`, `X` ou desconhecido, registro sem caminho, número ímpar de campos, entrada que não é texto.
- Sem lista de pastas e sem lista de caminhos protegidos dentro do script. A exceção `lint-layer-gate.md` é a única constante e já existe na `main`.
- CLI: `node scripts/ci-escopo.mjs <base> <head>` roda o `git`, imprime `code=true` ou `code=false` em uma linha e sai com 0. Se o `git` falhar ou houver exceção, imprime `code=true`, escreve o motivo no stderr e sai com 0.
- Sem dependência nova; só módulos nativos do Node.

### Passo do job `changes`

- Eventos que não são `pull_request` nem `merge_group`: `code=true`, como hoje.
- `merge_group`: se o `git fetch` da base falhar, `code=true`.
- A linha que grava a saída usa o resultado do script e cai para `code=true` se o script não imprimir exatamente `code=true` ou `code=false`.
- Borda aceita: PR de diff vazio passa a rodar tudo (hoje pula). É mudança para o lado seguro.

### Invariantes

1. **Sem caminho novo de merge.** O conjunto de PRs que podem entrar na `main` sem o dono depois do PR está contido no conjunto de antes. O I-5 só o encolhe.
2. **Sem check a menos.** Para qualquer diff, o conjunto de jobs que roda depois do PR contém o conjunto que rodava antes. Única exceção: PR só de `.md` fora das raízes de código, que é o objetivo da mudança (T-11 e T-12).
3. **CI só lê.** `ci.yml` continua com `permissions: contents: read` e nenhuma outra permissão.
4. **Detector no agregador.** `changes` continua no `needs` do `server`, que é check exigido.
5. **Dúvida roda tudo.** Erro, borda ou formato inesperado no detector resulta em `code=true`.
6. **Uma faixa só.** A lista do que não entra sem o dono vive em `scripts/classe-risco.mjs` e em nenhum outro arquivo executável.

## Casos de teste (`scripts/ci-escopo.test.mjs`)

| Id | Entrada (registros) | Esperado |
|---|---|---|
| T-1 | `M docs/x.md`, `A README.md` | `code=false` |
| T-2 | `M docs/x.md`, `M server/src/a.ts` | `code=true` |
| T-3 | `A docs/a.md`, `D server/src/a.ts` (rename com `--no-renames`) | `code=true` |
| T-4 | `D docs/velho.md` | `code=false` |
| T-5 | saída vazia | `code=true` |
| T-6 | `R100 a.md b.md` (alguém removeu `--no-renames`) | `code=true` |
| T-7 | `M` sem caminho; número ímpar de campos | `code=true` |
| T-8 | CLI com base inexistente | imprime `code=true`, sai com 0 |
| T-9 | `M docs/architecture/lint-layer-gate.md` | `code=true` |
| T-10 | `M docs/nota.MD`, `M docs/a.md.txt`, `M docs/accounting/fontes-oficiais/x.txt` | `code=true` em cada um |
| T-11 | `A "docs/com espaço e ç.md"` | `code=false` |
| T-12 | caminho com quebra de linha no nome, terminado em `.md` | `code=false`, 1 registro (prova o `-z`) |
| T-13 | CLI num repositório temporário com o rename real de T-3 | imprime `code=true` |

## Matriz de falhas

"Bloqueado" quer dizer: nada chega à `main` sem o dono por causa do cenário.

| Cenário | O que acontece | Resultado |
|---|---|---|
| Push novo depois de o PR ficar `CLEAN` | O CI não armou nada. O listener usa `--match-head-commit` com o SHA que leu; head diferente é recusado pelo GitHub. O CI novo reavalia o head novo. | Bloqueado |
| Push novo depois de enfileirado pelo listener | NÃO PROVADO em doc o que a fila faz. O lote é testado no `merge_group` com diff cumulativo e `code=true` se houver código; a classe do head novo não é reavaliada. Risco pré-existente do listener, não criado por este PR (fork F-3). | Não piora; ver F-3 |
| `changes` falha | Agregador `server` (exigido) fica vermelho. | Bloqueado |
| `changes` cancelado | Agregador vê `cancelled` e fica vermelho. | Bloqueado |
| `changes` pulado | Não tem `if`; se for pulado, o agregador vê job pulado sem `code == 'false'` e fica vermelho. | Bloqueado |
| Detector erra por exceção | `code=true`; roda tudo. | Bloqueado (para o lado seguro) |
| Job pesado falha ou é cancelado | Agregador vermelho. | Bloqueado |
| Job pesado pulado com `code=true` | Agregador vermelho. | Bloqueado |
| Check leve falha (`skill-governance`, `zinc-guard`, `governance-presence`) | Check exigido vermelho. | Bloqueado |
| `scripts-tests` ou `infra-lint` falha | Não são exigidos, mas o PR fica `UNSTABLE`, não `CLEAN`; o listener recusa. O merge manual do dono continua possível (fork F-5). | Bloqueado para o listener |
| Rerun de run antiga | A run não tem efeito de escrita. O listener lê o estado atual do PR pela API, não a run. | Bloqueado |
| Lote do `merge_group` com PR de documento e PR de código | Diff cumulativo dá `code=true`; roda tudo. Não há gate "só documento" no lote, então o PR de código aprovado pelo dono não é barrado. | Código legítimo passa; nada a mais passa |
| API do GitHub falha no listener | `classe-risco` falho vira recusa; `gh pr merge` falho é registrado como `falhou`, sem nova tentativa. | Bloqueado |
| API do GitHub falha no CI | O CI não chama a API para decidir merge. Falha de checkout derruba o job e o agregador. | Bloqueado |
| PR altera o próprio `ci.yml` | `.github/**` é `vermelho`; o listener recusa. O teste I-4 fica vermelho se o PR inserir efeito de merge. Um PR da mesma origem ainda pode pedir permissão de escrita no seu `ci.yml`: NÃO PROVADO em doc, pré-existente, só o ruleset fecha (fork F-1). | Bloqueado para o listener; resto em F-1 |
| PR altera `scripts/ci-escopo.mjs` ou `scripts/merge-listener.mjs` | `vermelho` pelo I-5; o listener recusa. | Bloqueado |
| `cancel-in-progress` cancela a run de um push anterior | Jobs cancelados; a run do head novo decide. Não há estado armado pela run cancelada. | Bloqueado |
| Enfileiramento pelo `GITHUB_TOKEN` não dispara o CI de `merge_group` | Os checks exigidos nunca reportam; o PR fica parado na fila e sai por tempo. Nada entra. | Bloqueado (fork F-6 se confirmar) |
| Auto-merge armado à mão pelo dono | Nenhum job novo desarma nada. | Preservado |

## Fases

**PR único segue direto na `main`.** Branch nova a partir da `main` (sugestão: `ci/f3-doc-only-fail-closed`), PR novo que cita o #1559 no corpo sem a palavra que o fecharia. Ordem dos commits: I-1, I-2, I-3, I-4, I-5.

### Fase 1 (o PR)

O que a revisão prova, com comando:

1. Testes do detector: `node --test scripts/ci-escopo.test.mjs` e `node --test scripts/classe-risco.test.mjs`, saída 0.
2. Teste estrutural: em `server/`, `npx jest --selectProjects unit src/__tests__/acceptanceCiStage.test.ts`, saída 0. Se o projeto do arquivo não for `unit`, usar o projeto que o `jest.config` atribui.
3. Write-set: `git diff --name-only origin/main...HEAD` lista só os 7 arquivos da seção Write-set.
4. Invariante 3: `git grep -n -E "gh pr|GH_TOKEN|: write|enqueuePullRequest|enablePullRequestAutoMerge" -- .github/workflows/ci.yml` não devolve linha.
5. Invariante 2: `git diff origin/main...HEAD -- .github/workflows/ci.yml` não tem linha `+` nem `-` com `if:`, `needs:` ou `permissions:`, e todas as linhas alteradas ficam dentro do job `changes`.
6. Invariante 6: `git grep -n -E "BLOCKED_RE|\.claude/|CODEOWNERS" -- .github/workflows/ci.yml scripts/ci-escopo.mjs` não devolve lista de caminhos protegidos.
7. Rename real: em repositório temporário, `git mv` de um `.ts` para `.md`, commit, e `node <worktree>/scripts/ci-escopo.mjs HEAD^1 HEAD` imprime `code=true`.
8. Sabotagens, uma por vez, cada uma deixando um teste vermelho: tirar `--no-renames` da chamada do `git` (T-13); trocar o retorno do erro para `code=false` (T-8); inserir `permissions: contents: write` no `ci.yml` (I-4); pôr `if:` em `zinc-guard` (I-4); tirar `scripts/merge-listener*` da lista (I-5). Se a sabotagem usar um `gh` falso, provar antes com `command -v gh` que o falso é o primeiro do `PATH` (`L-20261210-065311-31f4`).
9. Classe: `node scripts/classe-risco.mjs arquivos scripts/ci-escopo.mjs scripts/merge-listener.mjs --json` devolve `vermelho`.
10. Run do PR: `gh run view <id> --json jobs` mostra os 5 checks exigidos concluídos com sucesso e nenhum job novo.

### Fase 2 (observação, sem PR)

Depois do merge pelo dono, o primeiro PR só de documento, `verde` e `CLEAN`, serve de prova da F3 de ponta a ponta. O que conferir está em "Pendente de validação externa". Se a prova falhar, o resultado é PR parado, e a decisão vai ao dono (fork F-6).

### Rollback

- Reverter o PR (`git revert` do squash). Não há estado persistente: nenhum auto-merge armado, nenhuma variável, nenhum rótulo.
- Para parar todo merge sem o dono: `gh variable set MERGE_LISTENER_ON --body false` (ato do dono; já existia antes deste BRIEF).

## Mapa achado → item que o fecha

| Achado | Fecha em | Como |
|---|---|---|
| r1-A1 auto-merge armado sobrevive a push não-doc | I-2, I-4 | O CI não arma auto-merge; I-4 impede a volta. |
| r1-A2 rename some no `--name-only` | I-1 | `--no-renames --name-status -z`; T-3, T-6, T-13. |
| r1-A3 check exigido pulado conta verde | I-2, I-4 | Nenhum `if` novo; I-4 falha se um check leve ganhar `if` ou `needs`. |
| r1-A4 faixa duplicada com `classe-risco.mjs` | I-2, I-5 | Sem faixa no YAML nem no detector; a faixa de merge é a lista `VERMELHO`. |
| r2-A1 rerun de run velha arma head novo | I-2, I-4 | Run de CI não tem efeito. |
| r2-M1 desarme com `contents: write` | I-2, I-4 | Não há desarme; `ci.yml` segue só leitura. |
| r3-A1 falha do desarme deixa head não-doc ir à fila | I-2, I-4 | Não há o que desarmar. |
| `L-…-e984` `core.quotePath` | I-1 | `-z` e `core.quotePath=false`; T-11, T-12. |
| `L-…-f298` permissão sobrando | I-2 | Igual a r2-M1. |
| `L-…-3589` F3 sem critério de aceite | este BRIEF | Seção DoR. |
| `L-…-3d62` CODEOWNERS sem efeito | não fecha | Fork F-1 (ruleset é do dono). |
| `L-…-ed94` `GITHUB_TOKEN` e `merge_group` | não fecha | Fase 2 prova; fork F-6. |
| `L-…-31f4` `gh` falso fora do `PATH` | Fase 1, prova 8 | Regra de sabotagem. |

## Forks

Nenhum precisa ser decidido antes de implementar. Todos são do dono.

| Id | Decisão | Recomendação | Estado |
|---|---|---|---|
| I-5 | Dois scripts novos na lista `VERMELHO` | Incluir (já está no PR) | RATIFICAÇÃO PENDENTE (o merge ratifica) |
| F-1 | Ruleset exigir revisão de Code Owners | Sim. Sem isso o CODEOWNERS não trava nada, e um PR da mesma origem que edite o próprio `ci.yml` só é contido pela classe do listener | RATIFICAÇÃO PENDENTE |
| F-2 | Alinhar a faixa do listener com a Opção A da F3. Hoje `scripts/**` genérico, `docs/operating-manual/**`, `governance/**`, `AGENTS.md` e `REVIEW.md` são `verde` e o listener os enfileira, embora a F3 diga que `scripts/**` segue com revisão do dono | Ampliar a lista `VERMELHO`, em PR próprio, porque muda a régua de todos os PRs | RATIFICAÇÃO PENDENTE |
| F-3 | Trocar o efeito do listener de `gh pr merge` para a mutation `enqueuePullRequest` com `expectedHeadOid`, que só enfileira "without enabling auto-merge". Fecha a janela em que um rerun em curso faz o `gh pr merge` armar auto-merge | Sim, em PR próprio. É a mesma classe do r1-A1, hoje latente no listener | RATIFICAÇÃO PENDENTE |
| F-4 | Pular checks leves em PR de documento | Não. Ganha cerca de 69 s e reabre r1-A3 | RATIFICAÇÃO PENDENTE |
| F-5 | Tornar `Scripts – node --test` check exigido | Sim. É onde roda o teste do detector e da régua | RATIFICAÇÃO PENDENTE |
| F-6 | Se a fase 2 mostrar que o `GITHUB_TOKEN` não dispara o CI do `merge_group`: usar token de app ou manter enfileiramento manual | Decidir só com a prova na mão | RATIFICAÇÃO PENDENTE |
| F-7 | Fechar o #1559 | Fechar quando o PR novo abrir, citando-o | RATIFICAÇÃO PENDENTE |
| F-8 | Merge do PR novo | Do dono; o PR é `vermelho` | RATIFICAÇÃO PENDENTE |

## Pendente de validação externa

| Afirmação | Grau | Como a implementação prova |
|---|---|---|
| Enfileiramento feito pelo `GITHUB_TOKEN` dispara o CI de `merge_group` | NÃO PROVADO (a doc diz que eventos do `GITHUB_TOKEN` não criam runs, sem dizer se vale para a fila) | Fase 2: `gh run list --workflow ci.yml --event merge_group` mostra run para o PR e a timeline do PR mostra `added_to_merge_queue` por `github-actions[bot]` |
| O que a fila faz com push em PR já enfileirado | NÃO PROVADO | Em PR de prova enfileirado, dar push e ler a timeline (`removed_from_merge_queue`) |
| `--match-head-commit` é repassado ao auto-merge que o `gh pr merge` arma | NÃO PROVADO | Só importa para o F-3; ler o código do `gh` na versão do runner ou testar em PR de prova |
| PR da mesma origem consegue elevar `permissions` no próprio `ci.yml` | NÃO PROVADO em doc | Não testar na `main`; o F-1 resolve sem depender da resposta |
| O arquivo `acceptanceCiStage.test.ts` pertence ao projeto `unit` do jest | NÃO PROVADO | `npx jest --listTests --selectProjects unit` em `server/` |

## Insumos ausentes

- O nó `GOV-FILA-DOCS` não está na `main`; só na branch do #1561. Este BRIEF não cria nó.
- A decisão `D-2026-12-09-FILA-DE-PR-DOCS` não está na `main`; só em `local/regras-fila-docs`.

## Achados fora de escopo

- O #1559 reimplementava dentro do `ci.yml` o efeito que o merge listener já faz a partir da `main`.
- `changes` da `main` responde `code=false` para rename de código para `.md` (o I-1 fecha).
- `gh pr merge` com fila exigida arma auto-merge mesmo sem `--auto`; o listener tem essa janela (F-3).
- A lista `VERMELHO` é mais estreita que a faixa da Opção A; `scripts/merge-listener.mjs` é `verde` hoje (I-5 fecha os dois scripts; F-2 o resto).
- Nenhum enfileiramento pelo bot foi observado até 2026-12-10; a F3 automática ainda não tem prova de ponta a ponta.
- O comportamento da fila diante de push em PR enfileirado não está documentado.

## Dependências de merge

- #1561 · antes ou depois, indiferente · nada quebra; só o nó `GOV-FILA-DOCS` citado no cabeçalho passa a existir na `main` quando ele entrar.
- #1559 · não mergear · o PR novo toca os mesmos 3 arquivos; se o #1559 entrasse, o I-4 ficaria vermelho.
- PRs abertos que tocam `.github/workflows/ci.yml` ou `scripts/classe-risco.mjs` · antes · conflito de texto no job `changes` ou na lista; rebase simples.

## Write-set

- `scripts/ci-escopo.mjs` (novo)
- `scripts/ci-escopo.test.mjs` (novo)
- `.github/workflows/ci.yml` (só o job `changes`)
- `.github/CODEOWNERS`
- `server/src/__tests__/acceptanceCiStage.test.ts`
- `scripts/classe-risco.mjs`
- `scripts/classe-risco.test.mjs`
