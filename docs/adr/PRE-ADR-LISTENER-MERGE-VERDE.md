# PRE-ADR-LISTENER-MERGE-VERDE — Gatilho sem IA que enfileira PR verde na merge queue

> **Emendado em 11/12/2026** por [D-2026-12-11-FILA-E-FICHA-DE-PR](../plano/decisoes/D-2026-12-11-FILA-E-FICHA-DE-PR.md) (§3 a §7): o robô passa a
> mergear também PR vermelho com PASS e PR para `integration/*`, exige ficha, e o teto diário vai de 10 para 20.

- **Data:** 2026-12-09
- **Status:** **Accepted** em 2026-12-09, valendo a partir do merge do PR #1557. Os forks F-LMV-1..6 (§5) estão **ratificados** pelo dono (§5.1). A implementação (script, testes, workflow) está no mesmo PR, junto com a emenda de 09/12 de `D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE` e a frase de exceção do `CLAUDE.md` raiz.
- **Autorização (passo 1 — a autorização cobre o item?):** dono, chat, 2026-12-09, duas frases: o desenho ("só o desenho",
  rascunho `LISTENER-MERGE-VERDE` do CI Fixer) e, depois, *"Sim, redigir PRE-ADR"*. Cobre **planejar**: este PRE-ADR.
  **Não cobre** script, workflow, nó em `docs/plano/nos/` (`docs/plano/README.md`: só depois de PRE-ADR ratificado),
  emenda de decisão nem alteração do `CLAUDE.md`. Nenhum merge automático novo está autorizado por este texto.
  **Emenda do mesmo dia, mesmo chat:** *"Já implementa nesse pr mesmo"*. O dono mandou implementar neste PR sem esperar a ratificação
  dos forks. Isso cobre **script, testes e workflow, entregues desligados** (sem `MERGE_LISTENER_ON` o job nem roda; ligado, fica em
  dry-run). **Não cobre** ligar, a emenda da §3-B, nem o `CLAUDE.md` raiz: continuam do dono.
- **Autor:** sessão do Claude Code (papel de planejamento). Os forks são do dono.
- **Base:** `origin/main` = `b7ab3d5ba` (fetch de 09/12). Não foi aberto PR; o arquivo está só na worktree.
- **Documento de origem:** rascunho `LISTENER-MERGE-VERDE` (CI Fixer, 09/12), que **não está no repositório** (colado no
  chat). Este PRE-ADR o substitui como texto de referência e corrige cinco pontos dele (§1).
- **Depende de:** [`D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE`](../plano/decisoes/D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md) §3-A e
  §3-B (quem pode mergear, e o limite de 5 por rodada).

## TLDR

**O que se propõe.** Um script Node **sem IA** (`scripts/merge-listener.mjs`), disparado pelo GitHub Actions a cada check
concluído (com cron de reserva), que decide **só uma coisa**: o PR já é **verde** pela `classe-risco`, está `CLEAN` e
sem pilha? Se sim, **enfileira** na merge queue que já existe na `main`. Custo: 0 token.

**O risco principal não é o script, é a regra.** O `CLAUDE.md` raiz diz "fora da maestro, nenhuma sessão mergeia, nem
verde", com exceção para as rotinas do T3 nos limites da §3-A/§3-B. Um listener é um **terceiro executor** de merge.
Sem emenda do dono à §3-B, ele nasce fora da regra. Por isso o PRE-ADR pede, antes do código, a ratificação dos forks.

**O que mudou em relação ao rascunho (todos medidos, §0):**
1. **A trava 6 (fiscal só com `aprovado-dono`) é inútil para um listener só de verde.** Todo caminho fiscal já é
   **vermelho** no `classe-risco`. Fiscal nunca chega ao listener; não precisa de rótulo (F-LMV-1).
2. **A merge queue já existe e faz as travas 7 e 8.** Ela serializa, retesta contra a `main` e faz squash. O listener
   deixa de "mergear" e passa a **enfileirar**.
3. **O ledger em `<git-common-dir>/turno/` não existe no Actions.** O runner não vê o disco da máquina. O registro tem de
   ir para outro lugar (F-LMV-5).
4. **Faltam duas exclusões que a §3-B já manda:** Dependabot (vai ao lote mesmo verde) e PR órfão (base que não é `main`
   nem `integration/*`).
5. **A afirmação "hoje só pegaria o #1387" não se confirma em 09/12** (§0).

---

## 0. O que foi medido (grau: **V** = rodei o comando ou li o arquivo nesta sessão · **I** = inferido · **?** = não conferido)

| Fato | Resultado | Grau |
|---|---|---|
| Merge queue na `main` | ruleset `main-merge-queue`, `enforcement: active`, método **SQUASH**, agrupamento `ALLGREEN`, até 5 entradas, sem `bypass_actors` (`gh api …/rulesets`) | V |
| `merge_group` no CI | `ci.yml` declara `merge_group` (linhas 7–16); a queue testa cada PR em branch temporária | V |
| Proteção da `main` | 5 checks obrigatórios: `Frontend – build`, `Server – typecheck & test`, `Design – no new zinc-`, `Governance – OPS-001 layer present`, `Skill governance – skill-audit run --all`; `strict: false`; sem revisão obrigatória; `enforce_admins: false` | V |
| Checks advisory | `Docker – build … (advisory)` e os passos `audit`, `check:dead`, `check:dup` são advisory e não entram nos 5 obrigatórios | V |
| Fiscal no `classe-risco` | `server/src/features/accounting/**`, `accountingBinding/**`, `my-app/features/accounting/**`, controllers/rotas/jobs fiscais (G1–G9) estão na lista de caminhos vermelhos (`scripts/classe-risco.mjs:14–116`) | V |
| #1545 (docs, base `main`, `CLEAN`, CI verde) | `classe-risco` imprime **lote** (vermelho de texto + lista dura de decisão do dono e de regra de gate). **Não** seria verde. | V |
| #1387 (citado como "o único que pegaria") | base `claude/mb-pr-2b-jobwatermark` (**pilha**, não `main`) e `classe-risco` com **lote** (`DynamicTableService.ts`, baseline do `check:arch`). Reprovaria nas travas 1, 3 e 4 do próprio rascunho. | V |
| Dependabot | #1548 (bump de 23 dependências) foi **fechado sem merge** em 09/12; a §3-B manda Dependabot ao lote mesmo verde | V |
| Dry-run real do script contra os PRs abertos (09/12, sem escrita) | 38 PRs avaliados em **13,7 s**; 0 verde: 17 draft, 12 base fora da `main`, 6 `classe` vermelha (#1424, #1426, #1501, #1539, #1540, #1545), 2 `estado`, 1 Dependabot | V |
| `.github/workflows/**` no `classe-risco` | vermelho ("CI e automação do repositório", #1539): **este PR também sai vermelho** e vai ao lote; o listener nunca se mergearia | V |
| `gh pr merge` com merge queue ativa enfileira ou exige `--auto`? | não testado | ? |
| `GITHUB_TOKEN` basta para enfileirar sem bypass? | **I**: sem `bypass_actors` e sem revisão obrigatória, não há proteção a dispensar; **?** se a queue aceita o token do Actions sem permissão extra | I / ? |
| Evento disparado por `GITHUB_TOKEN` não dispara outro workflow | comportamento documentado do GitHub, **não rodado aqui** | I |

**Leitura.** Hoje, em 09/12, nenhum dos PRs citados no rascunho passaria pelo listener: #1545 e #1387 são lote, #1384 e
#1432 têm base `integration/*`, #1146 é fiscal. Um PR verde de código em `main` é exatamente o que o listener serviria;
o volume dele é **não medido** (F-LMV-2 usa 10/dia como chute do rascunho).

## 1. Problema

PR verde espera a rodada da maestro (08:00) ou da rotina "Merge do verde" do T3, embora a CI feche antes. A rotina do T3
é uma **sessão de IA** (gasta token, roda em janela). O que se quer é trocar o **gatilho** por um evento barato, sem mudar
**quem decide** o que é verde: a decisão continua sendo `scripts/classe-risco.mjs`.

## 2. Opções

| | Opção | Prós | Contras |
|---|---|---|---|
| a | **Listener sem IA no Actions que enfileira na merge queue** (recomendada) | 0 token; reage ao evento; a queue já dá serialização e retestes; sem disco local | exige emenda do dono (§3-B); ledger precisa de outro lugar; `classe-risco` roda no runner |
| b | Mesmo script, numa rotina local/T3 em cron | tem `<git-common-dir>/turno/` e o ledger do desenho original | só roda com a máquina ligada; é de novo "rotina" |
| c | Só ligar `gh pr merge --auto` no PR verde | zero código | o `--auto` não conhece `classe-risco`: mergearia vermelho |
| d | Manter só a rotina "Merge do verde" | sem emenda | continua com a espera de janela e o gasto de token |

Recomendação: **(a)**. A opção (c) é a armadilha: auto-merge é por CI, e CI verde **não** é "verde" no sentido do
repositório (vermelho de código com CI verde existe e vai ao revisor).

## 3. Desenho recomendado

**Gatilho.** Workflow `.github/workflows/merge-listener.yml` em `workflow_run` (CI concluído) e `schedule` de 10 min.
Roda a partir da `main`; **nunca** executa código do PR (só lê o diff pela API e roda o `classe-risco.mjs` da `main`).
Interruptor: variável de repositório `MERGE_LISTENER_ON` (padrão ausente = desligado).

**Por PR candidato, na ordem em que o script avalia** (a primeira trava que falha encerra e vai ao registro com o nome dela;
a classe de risco, que custa várias chamadas de API, fica depois das travas baratas):

| Trava (nome no registro) | Regra | Fonte |
|---|---|---|
| `repo` | mesmo repositório (fork fora) | API |
| `draft` | fora de draft | API |
| `base` | base `== main`; fora `integration/*`, pilha e órfão (fila e turno próprios) | API |
| `estado` | `mergeStateStatus == CLEAN` (o GitHub já calcula com os 5 checks obrigatórios; **não** reimplementar a lista) | API |
| `autor` | autor não é Dependabot (§3-B: vai ao lote mesmo verde) | API (**novo**) |
| `rotulo` | sem rótulo `nao-mergear` nem "não mergear" no título ou na descrição | API |
| `pilha` | o PR não é base de outro PR aberto (o squash deixaria a filha órfã) | API (**novo**) |
| `teto` / `teto-dia` | até 5 por execução e 10 por dia UTC (F-LMV-2); antes da classe, para não gastar chamadas | contagem |
| `classe` | `node scripts/classe-risco.mjs pr <n> --json` devolve `verde`; erro, JSON ilegível ou qualquer outra classe **recusa** | `classe-risco` |
| `fila` | o commit que já saiu da merge queue (falha, timeout, retirada à mão) não volta sozinho: só com commit novo ou à mão. Histórico ilegível recusa. Limite aceito: commit feito antes da saída e enviado depois também é recusado | API (**2026-12-10**) |
| `merge` | `gh pr merge --squash --match-head-commit <SHA avaliado>`, sem `--admin` e sem `--delete-branch`; falha é registrada e não repetida | API |

O rascunho tinha "classe verde → fiscal com rótulo → fila por base". Aqui a **fila por base** é a própria merge queue e o
**rótulo fiscal** sai (F-LMV-1).

**Freios.** (i) Até **5 enfileiramentos por execução** (mesmo limite da §3-B) e **10 por dia UTC** (F-LMV-2); o dia conta os PRs com o rótulo `merge-listener` já mergeados hoje (UTC) mais os ainda abertos na queue. (ii)
Falha de merge nunca é repetida na mesma execução: registra e passa ao próximo. (iii) Interruptor acima. (iv) Fase de
**dry-run obrigatória** (F-LMV-6): decide e registra, sem enfileirar.

**Registro (F-LMV-5).** Cada decisão = uma linha `{pr, sha, hora, trava_que_decidiu, acao}` em (a) *job summary* do
workflow e (b) artefato `merge-listener.jsonl` da execução. Não vai para commit no repositório (seria um PR por merge).

**O que não faz.** Não mergeia vermelho, pilha, `integration/*`, draft nem fiscal; não resolve conflito, não faz rebase,
não conserta CI, não despacha sessão. Não substitui a maestro nem a rotina "Merge do lote do dono" (F-LMV-4).

## 4. Critérios de aceite (esboço para o DoR; formato Dado / Quando / Então)

1. **Verde entra.** Dado PR aberto, base `main`, `CLEAN`, `classe-risco` verde, autor não Dependabot, fora de draft;
   quando o listener roda; então o PR entra na merge queue e o ledger tem uma linha com `acao: enfileirou`.
2. **Vermelho nunca entra.** Dado PR `CLEAN` com `classe-risco` vermelho (inclui todo caminho fiscal); quando o
   listener roda; então nenhuma chamada de merge é feita e o ledger registra `trava: classe`.
3. **Pilha e `integration/*` ficam de fora.** Dado PR com base fora de `main`; então `trava: base` e nenhuma chamada de merge.
4. **Dependabot fica de fora**, mesmo verde: `trava: autor`.
5. **Commit novo entre avaliar e mergear.** Dado SHA avaliado ≠ SHA atual; então o merge é recusado pelo GitHub e a
   execução registra a falha sem repetir.
6. **Teto.** Dado 5 PRs elegíveis numa execução; então só 5 entram e o sexto registra `trava: teto`. Dado 10 já
   enfileirados no dia UTC; então os seguintes registram `trava: teto-dia`.
7. **Interruptor e dry-run.** Dado `MERGE_LISTENER_ON` ausente ou `false`; então o script sai com 0 sem chamar merge.
   Dado modo dry-run; então decide e registra e **nunca** chama merge.
8. **Isolamento.** O workflow não faz checkout nem executa código do ramo do PR (checklist: grep do workflow sem
   `github.event.pull_request.head` em `run:`/`checkout`).
9. **NFR com número.** O script termina em até 60 s por execução com até 50 PRs abertos e usa 0 chamada de LLM.

**Fora de escopo desta tarefa:** merge de vermelho, de pilha, de `integration/*`, de draft e de fiscal; conflito, rebase
e CI quebrada; qualquer alteração em `classe-risco.mjs` (ele é a fonte, não se mexe aqui).

## 5. Forks (do dono)

| Fork | Pergunta | Recomendação | Alternativa |
|---|---|---|---|
| **F-LMV-1** | Fiscal | **(a) Fica fora, sem rótulo.** Fiscal é vermelho no `classe-risco`; o listener só vê verde, então a trava de fiscal do rascunho não faz nada. | (b) Rótulo `aprovado-dono` e o listener passa a mergear vermelho fiscal. **Não recomendada:** amplia o escopo de "verde" para "vermelho", que hoje exige revisor e lote. |
| **F-LMV-2** | Teto | **(a) 5 por execução e 10 por dia UTC.** O 5 é o da §3-B; o 10 é do rascunho e **não tem medida** de volume. | (b) Sem teto diário; (c) outro número, depois de contar quantos PRs verdes de `main` entram por dia (dry-run mede). |
| **F-LMV-3** | Onde roda | **(a) GitHub Actions**, enfileirando na merge queue (sem bypass: a proteção não tem revisão obrigatória e a queue não tem `bypass_actors`). **?** Falta provar que o token do Actions enfileira sem permissão extra; a fase de dry-run prova. | (b) Rotina local/T3 em cron: mantém `<git-common-dir>/turno/`, mas só roda com a máquina ligada. |
| **F-LMV-4** | Relação com os executores atuais | **(a) O listener passa a ser o gatilho do verde de `main`.** A rotina "Merge do verde" do T3 e a maestro **ficam** para o vermelho `lote: não` com PASS, o fecho de `integration/*` e o resto da tabela. Pede **emenda da §3-B** e da frase de exceção do `CLAUDE.md` raiz (texto a cargo do dono). | (b) Coexistir sem emenda de substituição: a queue evita merge duplo, mas há dois executores no mesmo PR e dois ledgers. |
| **F-LMV-5** | Onde mora o registro | **(a) Job summary + artefato do workflow**; o ledger local do desenho original não existe no runner. | (b) Gravar em `turno/` por uma rotina local que baixa o artefato; (c) commit no repo (**não**: um PR por merge). |
| **F-LMV-6** | Liga direto ou com dry-run | **(a) 7 dias de dry-run** (decide e registra, sem enfileirar), depois liga. Mede o volume real (F-LMV-2), prova o token (F-LMV-3) e confere as decisões contra o que a maestro mergeou. | (b) Liga direto com o teto de 5/dia nos primeiros dias. |

### 5.1 Ratificação (dono, chat, 2026-12-09)

Frases literais: "1. pode ratificar"; "2. Pode assinar a emenda e afrase de exceção"; "3. Pode ligar as duas variáveis".

| Fork | Resultado |
|---|---|
| F-LMV-1 a F-LMV-5 | **(a)**, como recomendado (fiscal fora e sem rótulo; 5 por execução e 10 por dia UTC; Actions; o listener é o gatilho do verde de `main`; registro em job summary e artefato) |
| F-LMV-6 | **liga direto**: o dono mandou ligar `MERGE_LISTENER_ON` e `MERGE_LISTENER_DRY_RUN`, em vez dos 7 dias de dry-run recomendados. O teto de 10 por dia (F-LMV-2) é o freio dos primeiros dias. |

O que isso deixa sem prova: o token do Actions enfileirar na queue (**?** do §0). A primeira execução real é a prova; o
interruptor é `gh variable set MERGE_LISTENER_ON --body false`. A emenda e a frase de exceção estão em
`D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE` (emenda de 09/12) e no `CLAUDE.md` raiz.

### 5.2 Credencial própria (2026-12-10)

A prova do §5.1 falhou: o #1572, enfileirado pelo token do Actions, não recebeu o CI do `merge_group` e saiu da fila por
`checks_timed_out`. O robô passa a enfileirar com o segredo `MERGE_LISTENER_TOKEN` (token fine-grained só deste repositório,
Contents e Pull requests em leitura e escrita). Sem o segredo ele só avalia e registra, mesmo com
`MERGE_LISTENER_DRY_RUN=false`. Falta provar: que o enfileiramento com esse token dispara o CI, o que só se vê depois de
criado o segredo. Também **não verificado**: se o token precisa da permissão "Merge queues" e se a organização precisa
aprová-lo. Falha no enfileiramento deixa o job verde, só com `falhou` no registro: conferir a primeira execução.

Na noite de 10/12 o robô devolveu à fila um PR que o dono não tinha aprovado (#1571, 20:33 BRT). Daí a trava `fila` (§3):
sem ela, cada execução de 10 min repetiria o enfileiramento de um commit que a fila já recusou.

## 6. Riscos

- **Terceiro executor sem emenda** (F-LMV-4): se ligado antes da §3-B, quebra o "fora da maestro ninguém mergeia".
- **Classificação errada vira merge errado.** O listener herda os erros do `classe-risco`. A mitigação é o dry-run (F-LMV-6)
  e o fato de que a queue retesta contra a `main`; **não** há revisão humana ou de IA no verde, por desenho.
- **Código do PR no runner.** Se o workflow fizer checkout do ramo do PR, um PR malicioso executa no runner com token de
  escrita. Mitigação: critério 8.
- **Pilha de mudanças que alteram o próprio `classe-risco.mjs`.** O workflow usa o da `main`; um PR que o altera é
  vermelho (lista dura) e não entra.

## 7. Próximo passo

1. ~~O dono responde F-LMV-1..6~~ — feito em 09/12 (§5.1).
2. ~~Emenda da §3-B e frase de exceção~~ — escritas neste PR, por ordem do dono. Faltam, se o dono quiser, o
   `ADR-LISTENER-MERGE-VERDE` e o nó em `docs/plano/nos/` (o BRIEF por fase foi dispensado pelo "Já implementa nesse pr mesmo").
3. Ligar as duas variáveis (`MERGE_LISTENER_ON=true`, `MERGE_LISTENER_DRY_RUN=false`): ordenado pelo dono em 09/12 (§5.1).
   Só faz efeito depois do merge do #1557, porque o workflow precisa estar na `main`.

## 8. O que está implementado neste PR

| Peça | Arquivo |
|---|---|
| Script (lógica pura + I/O injetável) | `scripts/merge-listener.mjs` |
| Testes (`node --test scripts/merge-listener.test.mjs`, 15 casos) | `scripts/merge-listener.test.mjs` |
| Workflow: `workflow_run` (CI), cron de 10 min e `workflow_dispatch`; job só com `vars.MERGE_LISTENER_ON == 'true'` | `.github/workflows/merge-listener.yml` |

Mapa dos critérios de §4 para os testes: 1 → caso 1; 2 → casos 2 e 2b; 3 → caso 3; 4 → caso 4; 5 → `--match-head-commit` no caso 1
(a recusa em si é do GitHub, **?** não simulada) e caso 5 para a falha sem repetição; 6 → caso 6 e 6b; 7 → casos 7 e 7b; 8 → caso 8;
trava `fila` → casos 9 e 9b;
9 → o dry-run real do §0 (13,7 s com 38 PRs, 0 chamada de LLM; o teto de 60 s com 50 PRs é **I**, extrapolado).
