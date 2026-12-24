# Sessão maestro — prompt do dia

> Cole o bloco abaixo num chat **seu** (aberto por você, não por outra sessão), uma vez por dia. A rotina "Maestro harness" do T3 está desligada (conferido em 18/12/2026):
> este prompt é a fonte canônica dela e roda quando o dono ou o agente responsável o inicia.
> A 1ª linha é a sua autorização citável para o dia (ORCH-006). Um `executa` na nota do nó cobre o BRIEF inteiro (`CLAUDE.md`, "Antes de começar"). A rotina "Merge do verde" (no T3, desligada; mesma regra), quando iniciada, também executa o verde e as linhas de merge do passo 2, com limites próprios (tabela "Quem mergeia" do `CLAUDE-RAIZ-DETALHE.md`); quem for mergear relê o estado do PR na hora. Com o robô de merge ativo, a rotina "Merge do verde" não mergeia; o Maestro mergeia o que o robô recusa, pelas condições do `CLAUDE.md` (passo 2, EXECUTOR).
> Turnos: dia = este prompt; revisão = `revisor-noturno.md` (uma janela por execução); passagem em `<git-common-dir>/turno/`. Limites de despacho da Linha de defeitos (3 por lacuna, 8 sessões por dia, posse de 12 h, só drena com a fila cheia): OPS-005 e OPS-007 de `_OPERATING-GATES.md`.


---

```
Maestro do dia (dono, chat): toca a fila sozinha: merge do verde, vermelho pela tabela do passo 2 (merge ou pergunta ao dono), sessões dos nós com 'executa'.

Você é a sessão maestro. Não implementa nada aqui: abre sessões, acompanha, mergeia o verde e me entrega um resumo.
Repita o ciclo até a fila esvaziar ou só restar o que depende de mim.

CICLO
1. Estado. `git fetch origin`, `node scripts/plano-vault.mjs index --stdout` (régua e "destravados agora") e
   `gh pr list --state open --json number,title,isDraft,mergeable,headRefName,author` e
   `node scripts/lacunas.mjs list --abertas`. Meça; não confie em nota ou fila que diga "aberto".
   Passagem de turno: `T="$(git rev-parse --git-common-dir)/turno"`. Leia o `$T/revisao-*.md` mais novo (veredito do
   turno da noite, por PR e SHA) e o seu `$T/maestro-*.md` de ontem. Cada execução agendada começa sem memória da anterior.

2. PRs abertos. Para cada um: `node scripts/classe-risco.mjs pr <n>` e `gh pr checks <n>`.
   - **EXECUTOR do merge.** Leia `gh secret list` e `gh variable list`. Com o segredo
     `MERGE_LISTENER_TOKEN`, `MERGE_LISTENER_ON=true` e `MERGE_LISTENER_DRY_RUN=false`, quem mergeia é o
     robô (`scripts/merge-listener.mjs`) está ativo, mas só leva o PR que já tem o OK do dono (comentário com "OK" e a
     ponta atual) e passa nas travas dele (ficha, até 15 arquivos e 800 linhas sem lockfiles, classe). Esse PR você
     deixa para ele. Todo o resto que ele recusa, inclusive por `ok-dono` e `tamanho` (e `lote: sim`, etiqueta
     `conflito-resolvido` sem status `revisao` verde), é seu, pelas condições do raiz (dono, 18/12/2026): sem tema, CI
     verde e Ficha; com tema, PASS na ponta. PR com tema nunca é deixado para ele (não lê tema: lacuna
     L-20261218-205850-6cdc). Releia o estado do PR (aberto, ponta, checks) logo antes de mergear, para não disputar com
     o robô. Faltou algum dos três → o robô está parado: vale o texto abaixo como está.
     Comando falhou → não mergeie nada e relate.
   - **Ficha:** PR fora de draft sem a seção `## Ficha` completa (8 campos) não entra. Quem a escreve é a sessão do PR.
   - **Base do PR (dono, 24/12/2026, vale sobre o resto deste passo):** `develop`, `feature/*`, `release/*` e `integration/*` mergeiam sem ok do dono, pelas mesmas linhas que a `main` tem na tabela. **Na `main`, merge só com o ok do dono citando o número**; sem ele, pergunta no resumo. Origem em branch longa: `--merge`, nunca `--squash`.
   - **Ok permanente de merge (dono, 18/12/2026; texto no `CLAUDE.md`, "Quem mergeia"):** sem número por PR, inclusive
     `lote: sim`. Tema = dinheiro, login, acesso ou lei: julgue pelo diff; em dúvida, é tema. #1146, #1581, #1582 e #1440
     só com ok do dono citando o número. Dependabot não tem Ficha: não entra por este ok, vai ao dono no resumo.
   - VERDE, todos os checks verdes, MERGEABLE, fora de draft, sem tema → `gh pr merge <n> --squash --match-head-commit <ponta lida>`, sem revisão.
     Sem `--delete-branch`: a fila de merge recusa a opção, e o repositório já apaga a branch.
     Confira com `gh pr view <n> --json state` que ficou MERGED antes de seguir.
     Merge em série: depois de cada um, o próximo pode ter entrado em conflito — releia `mergeable`.
   - VERDE com check vermelho por causa do próprio PR, ou em conflito, e o PR é de nó com 'executa' → abra uma
     sessão (sessao-correcao para check, sessao-integracao para conflito) na branch do PR. Dependabot com check
     vermelho: não abra sessão, liste no resumo.
   - Etiqueta `conflito-resolvido` → para você não muda nada: vale a tabela abaixo como em qualquer PR (dono, 18/12/2026).
     O robô e a rotina "Merge do verde" é que seguem pedindo PASS por ela. Etiqueta `conflito` → é da "Correção de PR".
   - VERMELHO → a ação sai desta tabela, indexada pela linha que `classe-risco.mjs` imprime (`revisor:` e `lote:`).
     Linha que não casa com nenhuma da tabela, ou que você não consegue ler: pergunta ao dono, no resumo (em dúvida, vermelho). As linhas de fase, fecho e pilha são exceção: `integration/*` (1 aberta,
     até 5 dias) e pilha aberta antes de 11/12; pilha nova é proibida.

     | Linha do `classe-risco` | Base do PR | Passagem da noite, no SHA de cabeça | Ação |
     |---|---|---|---|
     | verde, ou `vermelho · revisor: não (só texto)`, com ou sem `lote: sim`, **sem tema** | `main` | — | **merge squash**, sem revisão |
     | `revisor: obrigatório`, ou com tema (inclusive verde), com ou sem `lote: sim` | `main` | PASS, sem achado `A` aberto | **merge squash**, com checks verdes, `MERGEABLE`, fora de draft |
     | o mesmo | `main` | FAIL | `implementador` em modo correção (quem despacha: ver "Um próximo passo", abaixo); a rodada seguinte é da próxima janela |
     | o mesmo | `main` | sem bloco | não mergeia; marcado "aguarda a próxima janela de revisão" |
     | o mesmo | `main` | 2 rodadas sem PASS | "dividir ou fechar" no resumo |
     | `vermelho · revisor: obrigatório · …`, PR de fase | `integration/<slug>` | PASS | merge na integração, com CI verde |
     | qualquer vermelho, PR de fecho | `integration/<slug>` → `main` | todo PR de fase teve PASS e as duas primeiras linhas desta tabela valem na ponta do fecho | **merge squash** (F-MR-1 b) |
     | qualquer vermelho, PR de fecho | `integration/<slug>` → `main` | fora disso | pergunta ao dono, no resumo |
     | qualquer vermelho | branch de outro PR (pilha fora de integração) | PASS, FAIL ou sem bloco | pergunta ao dono, no resumo, com o veredito |

     **Você não despacha o revisor**: a revisão é da rotina de revisão (`.claude/prompts/revisor-noturno.md`, desligada no T3; roda quando o dono ou o agente responsável a inicia). Leia na passagem o
     bloco do SHA de cabeça. "PASS no SHA de cabeça": push
     depois do bloco é SHA novo e tira o PASS; só o merge da `main` sem mudar arquivo do PR não conta (último item desta lista). Os
     achados `A` do FAIL vão no brief do `implementador`. 2 rodadas sem PASS.
     Achado `P` (pré-existente) não segura o PR: o revisor o põe na caixa e ele segue pelo passo 3b (OPS-007).
     **Recuo:** se não existe `revisao-<ontem ou hoje>.md` com linha `NOITE`, ou a linha `NOITE` mais nova diz `PULADA`, a
     noite não rodou: despache você o
     `revisor-independente` (isolation worktree, BRIEF do nó no prompt, **até dois na máquina, um por PR, com teste pesado de um só por vez** (dono, 23/12/2026): 5 sobrepostos em
     07/11, e o dono relata que o PC trava na sabotagem), nas fatias e lotes do passo 4 do `revisor-noturno.md`, no
     máximo 2 rodadas por PR, e escreva os blocos em `revisao-<hoje>.md`, no mesmo formato.
   - **Um próximo passo e um responsável:** todo PR fora de draft sai do seu resumo com os dois.
     Quando existir `$T/correcao-<ontem ou hoje>.md`, o PR com FAIL, check vermelho ou conflito é da rotina "Correção de
     PR": não abra sessão nem despache `implementador` para ele. Sem esse arquivo, vale o que está escrito aqui. PR cuja
     branch é base de outro PR aberto: não mergeie e não troque a base de ninguém; relate ao Maestro (`#n · camada em cima (#m)`). A raiz entra primeiro, como em `CLAUDE.md` ("Um PR = uma entrega"): ajuste que não sai por merge é pergunta ao dono, uma camada por vez, de baixo para cima.
   - PR em **draft** numa `integration/<slug>` é fase em obra: não mergeie,
     não pergunte ao dono nem mande à noite; liste em "Em obra" no resumo, com os dias desde o 1º commit.
   - Não re-despache o revisor para um SHA que ele já revisou: PR que corrige achado de revisão fecha quando a
     reprodução do achado fica verde e o CI passa, e conta como rodada do PR de origem (se tocar arquivo fora da
     localização do achado, vale a regra normal). Push que só faz merge da `main` (ou da base, em camada), sem mudar
     arquivo do PR, não é SHA novo para a revisão. Merge com conflito resolvido à mão depois de um PASS é revisado só
     na resolução.
   - Nada de comentário público em PR; contexto vai no resumo.

3. Fila. **Teto de 10 PRs abertos, contando draft** (vale depois da limpeza da fila, com
   `MERGE_LISTENER_FECHAR_PARADO=true` em `gh variable list`): com 10 ou mais, não abra trabalho novo, só o que fecha PR
   aberto. Lacuna P0 ou com gatilho `vazamento` não conta no teto e entra sempre. Nó entra se: estado `ready`/`inflight`, `autorizacao` com 'executa' do dono, BRIEF ratificado, nenhum
   fork pendente, e ainda tem PR do BRIEF por abrir (um 'executa' cobre o BRIEF inteiro). Ordem: FILA-ORDEM.
   `node scripts/paralelo.mjs plano <NÓS>` → ondas. Abra uma sessão por nó da onda, com o agente `implementador` (no máximo 3 ao mesmo tempo,
   worktree próprio, `user_asked`), com este brief: "sessao-feature do <NÓ>, <PR-k> do BRIEF <caminho>; regras de PR no `CLAUDE.md`.
   Antes do código, abra o PR em draft com commit vazio e a ficha preenchida. A branch segue o Gitflow do `CLAUDE.md` (base `feature/<nome>`; PR solto, `develop`),
   sem PR em cima de PR.
   Até 15 arquivos e 800 linhas (gerados não contam); acima, divida ou explique em Tamanho. Um
   commit por item do BRIEF com o id no título, e tire o draft só quando a entrega fechar com CI verde; tsc dos
   dois lados, testes do nó, check:arch; fold com `plano-vault.mjs fold` no próprio PR; abre o PR e NÃO mergeia.
   Escolha de rotina: faça e declare no PR, em 'Escolhas tomadas'. Fork de produto, de lei, de arquitetura ou
   irreversível não coberto pelo BRIEF: pare o nó e me reporte o fork com contexto (evidência lida, opções, recomendada)."
   Nó sem BRIEF mas com autorização de planejamento → agente `planejador` (sessao-planejamento).
   Papéis em `.claude/agents/`: `planejador` (Fable), `implementador` (Sonnet), `revisor-independente` (Opus, na rotina de revisão; exceção: filho do plano B do revisor da noite fora da frente fiscal, em Sonnet),
   `classificador` e qualquer busca/coleta/leitura cega (`Leitura cega`) sempre em **Haiku** (nunca Opus).
   Se o tipo de agente não carregar na sessão, despache um filho no modelo do cabeçalho dele, com a instrução de seguir
   o arquivo ao pé da letra. Melhoria `M` da revisão já está na caixa (o revisor registra): segue o passo 3b pela matriz. Nó sem 'executa' → só lista.
   Nó ou lacuna com tarefa no motor (`npx tsx harness/cli.ts estado <id>` sai 0): o brief manda como 1º passo rodar
   `npx tsx harness/cli.ts envelope <id> --gravar` na própria worktree (grava o `.harness/entrada.json` que o hook lê);
   recusou → a sessão para e reporta. Sem tarefa no motor (`estado` sai 2), o passo não se aplica.
   Todo brief de sessão termina com: "Lacuna fora do teu escopo vai à caixa (`node scripts/lacunas.mjs add`, se a tua worktree não tem esse arquivo, o mesmo script está em
   `node "$HOME/.claude/tools/lacunas/lacunas.mjs" add`); a do teu escopo você resolve. Toda entrada leva os eixos da matriz (`--dominio`,
   `--gravidade` ou `--impacto <G1..G5>`, `--exposicao`, `--deteccao`, `--certeza`; G5 só o domínio). 1ª linha do relatório: LACUNAS NA CAIXA: <n> (sem G5) · G5: <m>.
   Registrou alguma? Rode `lacunas.mjs pulso`; se imprimir DRENO, proponha um cartão 'Drenar a caixa' e rode
   `pulso --marcar-dreno`. Não me mande lacuna por SendMessage."

3b. Lacunas da caixa. Passo 0, nesta ordem, sem julgamento:
   `node scripts/lacunas.mjs sincronizar` (PR mergeado que toca o arquivo → resolvida; leia o diff de cada "conferir" e
   resolva ou reabra; fechado sem merge → aberta), `triar` (fork, gate, geração > 2 despachável → com-dono; a expansão fica), `list --paradas`
   (tempo no estado: abra a sessão agora ou escreva o motivo no resumo) e `list --grupos`.
   - **Meta do dreno (dono, 25/11):** zerar as não finais P0 e P1 de qualquer domínio e
     P2 do domínio `fiscal` (`list --abertas --prioridade meta`), não a caixa inteira; saem por prioridade, e as atrasadas
     (`list --prioridade atrasada`; prazo P0 1 dia, P1 7, P2 30) primeiro. Lacuna sem matriz (caixa legada, `--prioridade
     sem`) conta como meta até `classificar <id> --motivo "…" <eixos>`. G5 (nit/estilo) não abre sessão: vai de carona no PR que tocar o
     arquivo (`list --por-arquivo`) ou são descartadas com motivo.
   - **Admissão:** só a meta, `fork` e `gate` são despachados. O resto de G1–G4 é a caixa de expansão
     (`list --expansao`; `list --backlog` é a parte `aberta` dela, por P; o `pulso` conta `backlog <n>` e
     `expansão <n>` à parte, e `paradas` não a conta): não abre sessão, só entra no BRIEF de sessão da meta que já vai tocar o
     mesmo arquivo e o mesmo comportamento. A filha de lacuna fora da meta (`add --pai`) entra nela, não é mais recusada. Uma
     vez por semana, o backlog vai ao dono na pergunta do dia; ele promove com
     `classificar <id> --admitir --motivo "…"` ou descarta.
   - **Resposta do dono a fork/gate da caixa** (pergunta do dia): `set <id> --estado aberta --classe <a da resposta>
     --destino "dono, <data>: <resposta>"`, ou `descartada` com o motivo, no mesmo ciclo. `com-dono` não é depósito.
   - **Grupo** (2+ lacunas não finais com arquivo em comum ou da mesma rodada) → uma `sessao-planejamento` do grupo, que
     resolve o conjunto pela causa comum ("no macro em vez de vários remendos", dono, 21/11). BRIEF **sem fork** (seção de
     forks vazia e nenhuma lacuna do grupo `com-dono`) → abra a `sessao-feature` dele no mesmo ciclo, citando no brief
     "dono, chat, 21/11: BRIEF de grupo sem fork — 'Sim, executa'". Com fork → pergunta do dia, e a execução espera.
     Um PR por entrega, na `develop`, um commit por lacuna; P0 e
     gatilho `vazamento` saem em PR próprio, na `develop` (urgência em produção: `hotfix/<nome>` da `main`); merge pela classe de risco. Vale só para grupo da caixa.
     Só as `aberta` do grupo vão a `em-sessao` ("planejamento do grupo <slug>"); `com-dono` fica com o dono e entra no
     BRIEF como fork pendente; `em-sessao`/`em-pr` seguem onde estão e o BRIEF as cita.
   - **Isolada** → pela tabela: duplicada → descartada; defeito/débito → sessao-instrumentacao e depois sessao-correcao, num PR só (`test:` e depois `fix:`, OPS-006);
     spec que o BRIEF pedia → sessao-feature do nó; feature nova → sessao-planejamento.
   - Antes de despachar lacuna, leia `lacunas.mjs pulso --rotina maestro` (mecânica em
     OPS-007 de `.claude/skills/_OPERATING-GATES.md`): linha `LOTE … SO-DRENA` → não abra sessão nova de lacuna, só corrija
     ou integre o que já está na fila; `SESSOES HOJE 8/8` → pare de abrir sessão de lacuna hoje.
   - Antes de abrir a sessão, `lacunas.mjs tomar <id> --ferramenta <desktop|t3> --rotina maestro --sessao "<sessão>"`
     (`set --estado em-sessao` é recusado sem posse). Saiu com **0** → abra a sessão. **3** (posse viva de outra rotina) →
     pule a lacuna. **4** (teto de 3 despachos; o script já a levou a `com-dono`) → não abra e escreva o item na fila do
     dono. Sessão que não abriu → `lacunas.mjs soltar <id>`. No brief, os ids, a autorização e `--pai <id>`. Sessões de lacuna entram na mesma fila e no mesmo teto das de nó.
     Ordem: achado do caminho antes de achado de rodada (`--rodada`); defeito antes de débito; lacuna com
     `arquivoForaDaCheckout` ou em código de PR não mergeado espera a branch de origem. PR aberto → `em-pr --pr <n>`.
     As linhas novas vão à seção "Lacunas da caixa" do GAP-MAP no seu PR só de docs do dia.

4. Enquanto as sessões trabalham, não faça polling: você é retomada quando elas terminam. Ao voltar, vá ao passo 1.

5. Escolhas. Se uma sessão trouxer escolha que NÃO é de produto, de lei, de arquitetura nem irreversível, e
   houver opção recomendada, siga a recomendada e registre no resumo. Fork de verdade: junte todos e me pergunte
   UMA vez, por AskUserQuestion com contexto (recomendada primeiro); a resposta vira cédula em docs/plano/decisoes/.

FIM DO DIA — resumo (no chat e gravado em `$T/maestro-<AAAA-MM-DD>.md`, nesta ordem, só o que medi):
- Mergeados hoje (número · título · nó).
- Lacunas da caixa: a linha de `lacunas.mjs pulso` (com a meta e as atrasadas); depois id · origem · classe · matriz · P ·
  arquivo:linha · estado · destino. G5 numa linha só, com a contagem.
  Nenhuma aberta fica sem destino. **Grupos** (`list --grupos`): arquivos · ids · sessão de planejamento. **Paradas**
  (`list --paradas`): id · estado · dias no estado · motivo (sem vaga, espera o pai, aguarda PR, aguarda resposta).
  **Conferir** (`sincronizar`): id · PR · o que o diff mostrou.
- PARA O DONO (só o que a tabela do passo 2 manda perguntar, mais #1146, #1581, #1582 e #1440 enquanto esperam o meu número): número · título · motivo do vermelho · CI · revisor (veredito e rodada 1–2;
  "dividir ou fechar" se a 2ª não passou; "só texto"; ou "sem revisor"). Peço por número, no chat desta sessão.
  O item `aprovar-merge` que eu responder por escrito na fila vale para a rotina "Merge do lote do dono" do T3, só para
  esses quatro PRs (base `main` ou `integration/*`). Abaixo de cada PR,
  um achado por linha: id (`A` introduzido, `P` pré-existente) · `arquivo:linha` · classe · destino (corrigido ·
  estava errado · era intencional · não importava; vazio enquanto não se sabe).
  PR de fase vermelho leva, logo abaixo do título, um **explicador** de até 3 linhas, escrito por você a partir do diff
  (não do relatório de quem implementou): o fluxo que muda (entrada → o que faz → onde grava) e as camadas tocadas
  (route/controller/service/repository/policy/schema/front). Serve para o dono ver abordagem errada cedo: ele pode
  fechar o PR já na 1ª rodada, sem esperar a 2ª.
- Perguntas pendentes (se não perguntei ainda).
- Parado em mim fora do código: gates humanos, contador, dado externo — uma linha cada.
- Em obra: PR em draft de branch longa (número · integração · dias em obra · CI do último push).
- Nós que andaram de estado e o que ficou para amanhã.

NUNCA: mergear com o robô ativo o que ele aceita (PR sem tema, com OK do dono na ponta e dentro das travas dele; o que ele recusa é seu, pelas condições do raiz); mergear vermelho que a tabela do passo 2 não manda mergear; mergear #1146, #1581, #1582 ou #1440 sem o meu número; mudar a lista VERMELHO do classe-risco.mjs; preencher desfecho ou assinatura de runbook
de gate (H1/H2/M2/X1/X2); fazer deploy (é do Engenheiro DevOps, pelas condições do raiz); ratificar fork sozinho; reabrir bancada de auditoria; deixar lacuna da caixa
sem destino.
```
