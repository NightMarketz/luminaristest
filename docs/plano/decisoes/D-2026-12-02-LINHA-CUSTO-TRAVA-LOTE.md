---
id: "D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE"
tipo: "decisao"
dominio: "processo"
titulo: "Linha de defeitos: teto de tentativas e de sessões, posse por lacuna com prazo de 12 h e limite da fila do lote"
estado: "decided"
estado_detalhe: "Revogada em parte: §3 e §3-A (lote do dono, limite 5) e o teto de 10 por dia do §3-B; regra vigente em CLAUDE.md (seção PR, merge e deploy); o limite de 5 e o modo só drena seguem em .claude/skills/_OPERATING-GATES.md (OPS-005 item 7), só para os quatro PRs com número"
autorizacao: "dono, chat, 2026-12-02: \"Vamos focar aqui em disparar uma sessão pra terminar de preparar o ambiente e outra para as correções\" e \"Sim, dispara\" (cobre planejar e escrever as regras; não cobre código nem merge). No questionário da sessão de planejamento, no mesmo dia: custo e parada, \"3 tentativas + 8 sessões/dia (Recomendado)\"; mesma lacuna em duas sessões, \"Posse por lacuna, 12 h (Recomendado)\"; lote do dono, \"Limite 5, só drena (Recomendado)\"; Desktop × T3, \"Rotinas no T3\"."
atualizado: "2026-12-09"
---
# D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE

> Revogada em parte: §3 e §3-A (lote do dono, limite 5) e o teto de 10 por dia do §3-B; regra vigente em CLAUDE.md (seção PR, merge e deploy); o limite de 5 e o modo só drena seguem em .claude/skills/_OPERATING-GATES.md (OPS-005 item 7), só para os quatro PRs com número

> **Emendada em 11/12/2026** por [D-2026-12-11-FILA-E-FICHA-DE-PR](D-2026-12-11-FILA-E-FICHA-DE-PR.md) §3: com o robô de merge ativo, a §3-B deixa de mergear, e o teto diário dele passa de 10 para 20. A §3-A continua.

**Estado:** `decided` nas frases do dono citadas acima. Os pontos marcados **(leitura do agente)** são a forma que o agente
deu à resposta; o dono os confirma ou corrige ao aprovar o PR no lote.

**Emenda:** OPS-005 (item 7 novo) e OPS-007 (itens 7 e 8 novos) de `.claude/skills/_OPERATING-GATES.md`, mais as duas
linhas do mapa regra → enforcement. Não reescreve o histórico de
[D-2026-10-28-FLUXO-AUTONOMO](D-2026-10-28-FLUXO-AUTONOMO.md) (lote diário),
[D-2026-11-06-REVISAO-CONVERGENCIA](D-2026-11-06-REVISAO-CONVERGENCIA.md) (3 rodadas por PR) nem de
[D-2026-11-11-LACUNA-VAI-AO-MAESTRO](D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md) (caixa e paradas).

**Regra ⛔ da bancada:** não cria gate, revisor nem rodada. Teto, posse e limite de fila são **regra de despacho**: decidem
se a rotina abre sessão, como `scripts/heavy-slot.cjs` decide a vaga. Não julgam código e não barram merge.

**BRIEF:** `docs/operating-manual/LINHA-CUSTO-TRAVA-LOTE-brief.md` (diagnóstico medido, checklist, mecânica M1..M7,
caminhos não escolhidos).

## O problema (medido em 02/12)

1. **Sem teto de parada.** Lacuna cujo PR é fechado sem merge volta a `aberta` e pode ser despachada de novo sem limite
   (`sincronizar` não conta). O máximo histórico é 3 despachos por lacuna (1 caso; 20 com 2).
2. **Sem dono da marca.** `set --estado em-sessao` sobre lacuna já `em-sessao` não recusa: regrava o destino. Duas rotinas
   (Maestro e Linha, Desktop e T3, 79 worktrees sobre a mesma pasta de registros) podem abrir sessão para a mesma lacuna.
   Sessão que morre deixa a marca: 17 de 137 passagens por `em-sessao` duraram mais de 24 h; nenhuma ficou entre 12 e 24 h.
3. **Lote sem número.** 6 itens `aprovar-merge` abertos na fila do dono, 17 PRs vermelhos fora de draft contra a `main`,
   12 deles há mais de 2 dias. O OPS-005 item 4 ("≥ 3") não distingue o que espera o dono do que espera o agente.

## Decisão

### 1. Custo e parada (dono: "3 tentativas + 8 sessões/dia")

1. Uma lacuna recebe no máximo **3 despachos** a sessão. O 4º pedido não abre sessão: a lacuna vai a `com-dono` com
   `destino "teto de tentativas (3): …"` e ganha um item na fila do dono, com "replanejar com o planejador" como opção
   recomendada.
2. A Linha de defeitos abre no máximo **8 sessões por dia**. No teto, escreve `TETO DO DIA: 8/8` e mantém um item por dia
   na fila do dono.
3. Gasto em dinheiro é **medido, não teto**: hoje nada lê o gasto na hora do despacho (o Desktop dá percentual do plano,
   não valor por sessão; o T3 não foi avaliado).
4. **(leitura do agente)** Como se conta: entradas `em-sessao` sem `semTransicao` no `historico`, mais as marcas de
   correção; a devolução por posse vencida não zera nem soma. A contagem do dia sai da caixa (entradas do `historico` de hoje com destino
   `desktop/linha:` ou `t3/linha:`). O 8 foi oferecido como número assumido (2 vagas × 12 execuções dariam 24)
   e aceito; não saiu de medição de capacidade.

### 2. Mesma lacuna em duas sessões (dono: "Posse por lacuna, 12 h")

1. A marca diz quem a pôs: `destino "<ferramenta>/<rotina>: <sessão> · desde <ISO>"`.
2. **Marca e relê:** depois do `set --estado em-sessao`, a rotina relê e só abre a sessão se o destino gravado for o seu.
3. Correção sobre PR que já existe marca em `em-pr` (o `sincronizar` apaga a marca de `em-sessao` quando acha PR aberto).
4. Marca com mais de **12 h** e sem PR novo é posse vencida: qualquer rotina devolve a lacuna a `aberta`, e a tentativa
   vencida continua contando.
5. Isto é a **ponte**. O destino é a posse no próprio `scripts/lacunas.mjs` (M1..M4 e M7 do BRIEF), por outra sessão.
   Até lá, a janela entre o `set` de uma rotina e o da outra **estreita, não fecha**.
6. **(leitura do agente)** Quem procura a marca vencida é a rotina que despacha, no começo de cada execução (o pré-voo
   só olha candidatos, e `em-sessao` não é candidata). Também é leitura do agente: o formato da marca, a marca de correção em `em-pr` e a tentativa vencida continuar contando.

### 3. Lote do dono (dono: "Limite 5, só drena")

1. A fila do lote são os itens `aprovar-merge` abertos na fila do dono.
2. Com **mais de 5**, ou com o mais velho há **mais de 2 dias**, a rotina que despacha **só drena**: corrige PR com FAIL
   ou check vermelho e não abre sessão para lacuna `aberta`.
3. Nesse modo, a 1ª linha do relatório é `FILA DO LOTE: <n>/5 · mais velho há <d> dias`. O lote segue diário e sem hora.
4. **Consequência conhecida no dia 1:** em 02/12 são 6 itens, então a Linha nasce só drenando (#1380 e #1445 tiveram FAIL
   na revisão de 01/12) até um lote rodar.
5. **(leitura do agente)** Para a rotina que despacha, esta contagem governa no lugar do "≥3 itens não-landados" do
   OPS-005 item 4, que segue valendo para a sessão que abre frente nova fora dela. O dono não respondeu sobre essa
   precedência; sem ela, o item 4 lido ao pé da letra pararia a rotina hoje (17 vermelhos abertos).
6. **(leitura do agente)** O 5 e os 2 dias foram oferecidos como números assumidos e aceitos; quantos PRs vermelhos o dono
   aprova por dia não foi medido.
7. **Onde o dono aprova (dono, chat, 02/12, por questionário: "Só no chat da maestro").** O item `aprovar-merge` na fila
   do dono só informa e conta para o limite do item 2. O merge de PR vermelho sai só com a frase do dono no chat da
   sessão da maestro; resposta escrita na fila não basta. **Emendado em 02/12/2026: a fila escrita passou a valer para a rotina do T3 (canal 1), a frase no chat segue valendo na maestro (canal 2) e o vermelho sem lote entra pela tabela do `maestro.md` (canal 3); os canais 1, 2 e 3 estão em vigor, ver §3-A abaixo.** Quem executa no T3: §3-B (03/12).

### 3-A. Emenda do item 7 (dono, chat com o Configurador T3, 02/12/2026)

**Autorização (frases literais do dono):**

- (a) "Mudar a regra do repositório: a resposta na fila vale para a rotina do T3, já que você vai abolir o Desktop. O Desktop emenda a decisão."
- (b) "Esperar a emenda" (resposta sobre o PR #1500: ele só entra depois que o item 7 estiver coerente com a tabela de merge do `maestro.md` que o #1500 traz).
- (c) "Leva todo o trabalho para resolver os merges corretamente pelo t3code".

O item 7 acima fica como estava escrito de manhã; esta emenda o substitui onde diverge. Há três canais; vale o que está em
vigor na `main` no momento do merge.

**Canal 1 — fila escrita (vale para a rotina "Merge do lote do dono" do T3, e só para ela).** O item `aprovar-merge` que
o dono respondeu **por escrito** na fila (`<git-common-dir>/turno/dono-*.md`) autoriza o merge do PR vermelho feito pela
rotina "Merge do lote do dono" do T3. Nenhuma outra rotina ou sessão mergeia por esse canal. É exceção declarada ao "Fora da maestro, nenhuma
sessão mergeia" do `CLAUDE.md` raiz, autorizada pela frase (a); o `CLAUDE.md` raiz não é tocado por esta emenda. Condições, **todas conferidas na hora do merge**, não na hora da resposta:

1. o dono nomeou o PR **por número** na resposta;
2. a ponta do PR é **igual à registrada na fila**;
3. **todos os checks verdes**;
4. `MERGEABLE`, fora de draft, base `main` (emenda de 04/12/2026, no fim desta nota: ou `integration/*`);
5. PASS do `revisor-independente` **na mesma ponta**, quando a classe do PR tem `revisor: obrigatório`.

Ponta nova ou CI vermelho **devolve o item ao dono** (a rotina não mergeia e escreve o motivo na fila). O limite de 5 por
rodada do §3 item 2 continua valendo.

**Canal 2 — frase no chat da maestro.** Continua valendo na sessão da maestro do Desktop **enquanto essa sessão existir**.
Quando o dono abolir o Desktop do projeto, a fila escrita (canal 1) é o único canal.

**Canal 3 — vermelho de código sem lote (em vigor desde o merge do #1500, `ed061d48b`, 02/12/2026).** O PR vermelho de
código que `scripts/classe-risco.mjs` imprime com `lote: não (entra com revisor PASS)` (fora da lista dura `LOTE_DURO`),
com **PASS do `revisor-independente` na mesma ponta (SHA de cabeça), sem achado `A` aberto, CI verde, `MERGEABLE`, fora de
draft e base `main`**, entra pela tabela de merge do passo 2 de `.claude/prompts/maestro.md` (linhas 34 a 45; a ação é a da
linha 38) **sem nova frase do dono**. A base é a frase do dono já registrada em `D-2026-11-10-METODO-FABLE-5-2.md`, seção
"Lista dura" (linha 75): "Todo vermelho de código com revisor PASS (até 3 rodadas) e CI verde entra sozinho." Valem pela
mesma tabela, sem frase: o PR de fecho de `integration/<slug>` para `main` que sai `lote: não` com PASS em todo PR de fase
(linha 43) e o PR de fase na integração com PASS (linha 42). Sem bloco do revisor na ponta, FAIL ou 3 rodadas sem PASS (linhas
39 a 41), e todo PR com `lote: sim` (linhas 36 e 37) ou em pilha fora de integração (linha 45), **não** entram por este
canal: vão ao lote.

A exigência da frase do item 7 (canais 1 e 2) **vale só para o PR que a tabela manda ao lote**, o `lote: sim`; é o que diz
o item "LOTE VERMELHO" do resumo da maestro (`maestro.md`, linhas 139 a 142). PR que a tabela manda mergear não vira item
`aprovar-merge`, e não conta no limite de 5 do §3 item 2.

**Quem executa o canal 3 (emendado em 03/12/2026, ver §3-B):** a rotina "Merge do verde" do T3 e, enquanto essa sessão
existir, a maestro (Desktop). O texto de 02/12 dava o canal só à maestro e deixava o executor do T3 para uma nova frase do
dono; a frase veio e está na §3-B. A rotina "Merge do lote do dono" do T3 **não** mergeia por este canal: mergeia só pelo
canal 1. O canal 3 não cria gate nem hook, e a lista dura continua sendo a do `classe-risco.mjs`.

**Registro.** Os 4 merges de 02/12/2026 às 19:30 UTC (#1444, #1402, #1409 e #1410) foram feitos pela rotina do T3 sob o
canal 1, com confirmação do dono nesta data.

**Leitura do agente (o dono confirma ou corrige no lote):** o canal 1 não cria gate, hook nem rodada de revisão: é a
conferência que a rotina já faria antes de mergear, escrita num lugar só. A rotina "Merge do lote do dono" vive na tarefa
agendada do T3; este texto não a reescreve.

### 3-B. Executor de merge no T3 (dono, chat com o Configurador T3, 02-03/12/2026; escrito em 03/12/2026)

**Autorização (frases literais do dono):**

- "Leva todo o trabalho para resolver os merges corretamente pelo t3code";
- à pergunta "Para os merges rodarem só pelo T3, a rotina 'Merge do verde' passa a ser também a executora oficial da tabela
  de merge (inclui vermelho de código com 'lote: não', PASS do revisor e CI verde)? Hoje só a maestro do Desktop pode fazer
  isso, e o CLAUDE.md diz que fora da maestro ninguém mergeia, nem verde.", a resposta foi "Sim, T3 executa (Recommended)",
  opção descrita assim: "O T3 abre um PR de regra declarando as rotinas do T3 executoras do verde e da tabela.";
- sobre o verde, antes: "liga o verde para o que estiver finalizado";
- sobre o Dependabot ir ao lote mesmo verde: "sim";
- "pr's sem main ou integration precisam ser tratados como órfãos".

Vale a partir do merge deste texto na `main`. Substitui a §3-A onde diverge (quem executa o canal 3) e, junto com o canal 1,
é exceção ao "Fora da maestro, nenhuma sessão mergeia, nem verde" do `CLAUDE.md` raiz, que passa a remeter para cá.

**Rotina "Merge do verde" do T3.** É executora do verde e das linhas da tabela de merge do passo 2 de
`.claude/prompts/maestro.md` **cuja ação é mergear**: o vermelho `lote: não` na `main` com PASS e sem achado `A` aberto, o
PR de fase na integração com PASS e o fecho de `integration/<slug>` nas condições da própria linha. A tabela continua sendo
a fonte e não se copia aqui. Em todo merge: CI verde, `MERGEABLE`, fora de draft e, onde há veredito, a ponta (SHA de
cabeça) é a que o tem. **(brief do Configurador T3)** Até 5 merges por rodada, um por vez; este 5 é da rodada desta rotina
e não é a fila do lote do §3.

**O que a rotina "Merge do verde" não mergeia:**

- **Dependabot:** vai ao lote, mesmo verde.
- **Órfão:** PR fora de draft cuja base não é `main` nem `integration/*` não se mergeia; é listado ao dono. **(leitura do
  agente)** Isso alcança também a camada de uma pilha, mesmo dentro de uma integração, enquanto a base dela for a branch de
  outro PR.

As duas regras acima são desta rotina; esta subseção não muda o que o `maestro.md` manda a maestro fazer.

**(brief do Configurador T3) O que fica sem executor no T3:** a rotina não despacha `implementador` nem revisor e não
corrige FAIL; lista no relatório. Essa parte da tabela, e a abertura de sessão para verde com check vermelho ou em conflito,
continua sem executor no T3. *(Emendado em 03/12/2026: ver a emenda no fim desta nota.)*

**Rotina "Merge do lote do dono":** continua só pelo canal 1. A frase da §3-A "a fila escrita (canal 1) é o único canal" trata
da aprovação do dono para o PR que a tabela manda ao lote; não retira o canal 3 da rotina "Merge do verde".

**Maestro do Desktop:** continua autorizada enquanto existir. Com mais de um executor, **(brief do Configurador T3)** quem for
mergear relê o estado do PR na hora (aberto ou não, ponta, checks, `mergeable`, draft).

Esta subseção não cria gate, hook nem rodada de revisão.

### 4. Desktop × T3 (dono: "Rotinas no T3")

Maestro, Linha, Integrador e Revisor ficam agendados no T3; o Desktop fica para as sessões que o dono conduz. Era o desenho
do PR #1466, fechado sem merge em 02/12. **Esta nota registra a escolha e não escreve a tabela de "quem despacha o quê":**
ela pede PR próprio, que emenda o passo 2 e o 3b de `.claude/prompts/maestro.md` e traz os prompts da Linha e do
Integrador. As regras 1 a 3 valem por lacuna, em qualquer ferramenta, e não dependem desse PR.

## Onde a regra vive

| Regra | Texto | Quem executa hoje |
|---|---|---|
| Teto de tentativas e de sessões | OPS-007 item 7 | checks 6 e 11 da skill do dono `pre-voo-despacho` (fora do repositório) |
| Posse de 12 h | OPS-007 item 8 | check 12 da mesma skill |
| Fila do lote | OPS-005 item 7 | check 13 da mesma skill |

## O que fica aberto

1. **Mecânica (M1..M7 do BRIEF):** hoje a varredura de marca vencida e a contagem de sessões do dia são feitas à mão pela
   rotina, e nenhum prompt que viva na `main` as manda fazer. A mecânica cobre: posse como campo próprio, `tomar`/`soltar` atômicos, `sincronizar` que devolve posse
   vencida, contador `despachos`, `pulso` com a linha `LOTE`, leitura de gasto, e a cópia global velha do script, que fura
   a trava. Outra sessão (`sessao-feature`), por cartão proposto.
2. **Ponteiros pendentes de merge alheio:** `CLAUDE.md` raiz (colide com #1468 e #1474) e o passo 3b do `maestro.md`
   (colide com #1468 e #1458). Até lá, a regra é lida em `_OPERATING-GATES.md` e na skill `pre-voo-despacho`.
3. **Prompt da Linha:** vive na tarefa agendada do T3 e na branch do #1466; é da sessão que monta a Linha. Precisa
   trocar "lacunas `em-sessao` com sessão ainda rodando" pela leitura da posse e citar os três limites
   (`L-20261202-140409-5ec7`).
4. **"Quem despacha o quê"** (§4): PR próprio.

## Custos conhecidos

- A Linha nasce só drenando; lacuna `aberta` P1 espera o primeiro lote.
- Mais três checks por candidato no pré-voo, todos de leitura.
- Enquanto for texto, a regra depende de cada rotina seguir o pré-voo; sessão do dono que despacha sem ele não é barrada.

## Emenda de 03/12/2026: próximo passo, correção e pilha (dono, chat com o Configurador T3)

Frases, tabela e perguntas em [D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO](D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md).
O texto acima fica como estava; esta emenda o substitui onde diverge, e cada ponto só muda quando a rotina que o executa
existir ou for mudada.

- **§3 (lote).** A "Merge do verde" passa a criar os itens `aprovar-merge` enquanto houver menos de 5 abertos. No modo só
  drena, a correção de PR continua.
- **§3-A (canal 1).** As cinco condições não mudam. PR que é base de PR aberto: antes do merge a rotina troca a base das
  camadas e mergeia com merge commit (§4.6 da nota). A condição "base `main`" não muda (pergunta 6 da nota).
- **§3-B (executor no T3).** A frase "a rotina não despacha `implementador` nem revisor e não corrige FAIL" segue valendo
  para a "Merge do verde"; o que deixa de ficar sem executor é a correção de FAIL, check vermelho e conflito, que passa à
  rotina "Correção de PR". A "Merge do verde" ganha as rodadas das 14:00 e 16:00, cria a pergunta do lote, lista passo e
  responsável de todo PR e a lista "consertar ou fechar". Para a base com camada, a única edição de PR que ela pode fazer é
  `gh pr edit --base` nas camadas. O órfão continua sem merge.
- **Teto do dia (OPS-007 item 7).** A tentativa de correção de PR conta nas 8 sessões.

## Emenda de 04/12/2026: respostas do dono às perguntas da D-2026-12-03

Respostas em [D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO](D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md) §8. O texto acima
fica como estava; esta emenda o substitui onde diverge.

- **§3-A (canal 1), condição 4** (pergunta 6, "Aceitar integration/*"): base `main` **ou `integration/*`**. As outras
  quatro condições não mudam. Método: o que o dono escreveu na resposta; sem método escrito, squash, e merge commit
  quando o PR é base de PR aberto. Substitui a frase "A condição 'base `main`' não muda" da emenda de 03/12.
- **§1.1 (teto de 3 despachos)** (pergunta 7, "Só o teto do PR", contra a recomendação): a correção sobre PR que já
  existe (`tomar --correcao`) não conta no teto da lacuna; conta só no teto de 3 tentativas do PR, da rotina "Correção
  de PR". O teto da lacuna passa a contar só despachos a sessão (`scripts/lacunas.mjs` v11).

## Emenda de 09/12/2026: listener sem IA como executor do verde de `main` (dono, chat)

**Autorização (frases literais do dono, 09/12/2026):**

- "Já implementa nesse pr mesmo" (implementar o listener no PR do PRE-ADR);
- sobre os forks F-LMV-1..6 do [PRE-ADR-LISTENER-MERGE-VERDE](../../adr/PRE-ADR-LISTENER-MERGE-VERDE.md): "1. pode ratificar";
- "2. Pode assinar a emenda e afrase de exceção" (esta emenda e a frase de exceção do `CLAUDE.md` raiz);
- "3. Pode ligar as duas variáveis" (`MERGE_LISTENER_ON` e `MERGE_LISTENER_DRY_RUN`).

O texto acima fica como estava; esta emenda o substitui onde diverge. Vale a partir do merge do PR #1557 (o workflow só
existe na `main` depois dele).

- **Terceiro executor (§3-B).** Além da rotina "Merge do verde" do T3 e da maestro, o `scripts/merge-listener.mjs`, rodado
  por `.github/workflows/merge-listener.yml` (sem IA, 0 token), pode **enfileirar na merge queue da `main`** o PR que cumpre
  todas as travas: base `main`, `mergeStateStatus` `CLEAN`, fora de draft e de fork, autor que não é Dependabot, sem rótulo
  `nao-mergear` nem "não mergear" no título ou na descrição, que não é base de PR aberto, e `classe-risco.mjs pr <n> --json` =
  `verde`. O merge é `--squash --match-head-commit <sha avaliado>`, sem `--admin`, sem `--delete-branch` e sem nova tentativa.
- **Limites.** 5 por execução (o mesmo da §3-B) e 10 por dia UTC, contados pelo rótulo `merge-listener` (mergeados hoje mais
  os ainda abertos na queue). O limite de 5 itens `aprovar-merge` da §3 não é tocado: o listener não cria item de lote.
- **O que o listener não faz.** Vermelho (todo caminho fiscal é vermelho no `classe-risco`, então fiscal não entra e não
  há rótulo `aprovado-dono`), `integration/*`, pilha, órfão, Dependabot, draft e fork. Não resolve conflito, não refaz
  rebase, não conserta CI. Os canais 1 e 3 e o resto da tabela do `maestro.md` seguem com as rotinas do T3 e a maestro.
- **Registro.** Cada decisão vira uma linha em job summary e no artefato `merge-listener-<run>` (30 dias). O ledger de
  `<git-common-dir>/turno/` não existe no runner.
- **Interruptor.** Variável de repositório `MERGE_LISTENER_ON` (só `true` liga) e `MERGE_LISTENER_DRY_RUN` (só `false` merge de
  verdade). Desligar: `gh variable set MERGE_LISTENER_ON --body false`. Credencial própria e a trava `fila` (10/12): `docs/adr/PRE-ADR-LISTENER-MERGE-VERDE.md` §5.2.
- **Ligado direto, sem os 7 dias de dry-run.** O dono mandou ligar as duas variáveis (F-LMV-6, alternativa de ligar direto, em
  vez da recomendação do agente). A primeira execução real é a prova de que o token do Actions enfileira na queue (**não
  testado antes**).
- **(leitura do agente)** A rotina "Merge do verde" e a maestro continuam autorizadas pela §3-B para o verde enquanto o prompt
  da rotina, que vive no T3 fora do repositório, não for ajustado pelo Configurador T3; a merge queue evita merge duplo e
  cada executor relê o estado do PR na hora. O dono confirma ou corrige no lote.

Esta emenda é exceção ao "Fora da maestro, nenhuma sessão mergeia, nem verde" do `CLAUDE.md` raiz, que passa a remeter para
cá também pelo listener. Não cria gate nem hook novo no `.claude/`.
