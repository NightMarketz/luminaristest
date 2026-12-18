---
id: "D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO"
tipo: "decisao"
dominio: "processo"
titulo: "Todo PR sai de cada rodada com um próximo passo e um responsável: revisão em duas janelas, correção sozinha até 3 tentativas e merge logo depois da revisão"
estado: "decided"
estado_detalhe: "Revogada em parte: §3.1 linhas 7 e 8 e §4.5 (pergunta do lote); a tabela vigente está em .claude/skills/_OPERATING-GATES.md (OPS-005 item 8)"
autorizacao: "dono, chat com o Configurador T3, 2026-12-03: \"Temos que ter uma regra melhor para as revisões e para a rotina de Merges\"; correção = 'Corrigir sozinho'; revisão = '02:00 e meio-dia'; aplicação = 'PR de regra no T3' (frases literais no §1)"
atualizado: "2026-12-05"
---
# D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO

> Revogada em parte: §3.1 linhas 7 e 8 e §4.5 (pergunta do lote); a tabela vigente está em .claude/skills/_OPERATING-GATES.md (OPS-005 item 8)

> **Emendada em 11/12/2026** por [D-2026-12-11-FILA-E-FICHA-DE-PR](D-2026-12-11-FILA-E-FICHA-DE-PR.md) §1 e §5: conflito sem regra deixa de sempre parar (a sessão resolve pelas fichas e o revisor confere, até 2 tentativas); revisão e correção rodam de hora em hora.

**Estado:** `decided` no que as frases do §1 e a tabela do §3 dizem. **(escolha do Configurador)** marca o que o dono não
respondeu e pode ajustar (§6). **(leitura do agente)** marca a forma que o agente deu à regra (§7). O dono confirma ou
corrige ao aprovar o PR no lote. As perguntas do §8 foram respondidas pelo dono em 04/12/2026; o §8 registra as respostas
e o que cada uma mudou.

**Emenda:** [D-2026-11-25-BRANCH-LONGA-E-TURNOS](D-2026-11-25-BRANCH-LONGA-E-TURNOS.md) (§2.1, §2.2, §2.6, §3, §4, §5 e §6),
[D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE](D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md) (§3, §3-A e §3-B) e
[D-2026-11-25-MATRIZ-DE-LACUNAS](D-2026-11-25-MATRIZ-DE-LACUNAS.md) §8 (8c).

**Não muda:** o que exige aprovação do dono (a `LOTE_DURO` e a linha que `scripts/classe-risco.mjs` imprime), um revisor
por vez na máquina, o teto de 3 rodadas de revisão por PR. Não cria tipo de gate, hook ou revisor: a segunda janela é o
mesmo `revisor-independente` com o mesmo prompt, e a correção é uma rotina que despacha o `implementador` que já existe.
Nenhum script novo confere nada disto.

**Quando vale:** o texto vale no merge; as rotinas vivem na tarefa agendada do T3, fora do repositório, e o Configurador as
muda depois. **Enquanto a rotina que executa uma linha não existir ou não tiver sido mudada, aquela linha segue como antes.**

## 1. Autorização (frases literais do dono, 03/12/2026)

- "Temos que ter uma regra melhor para as revisões e para a rotina de Merges".
- Pergunta: "PR reprovado, com teste vermelho ou em conflito hoje fica parado: as rotinas de merge só listam. O que fazer?"
  Resposta: "Corrigir sozinho (Recomendado)", opção descrita assim: "Uma sessão de correção por vez, até 3 tentativas por
  PR; para antes se o mesmo erro se repetir e aí pergunta a você. Gasta tokens."
- Pergunta: "Hoje a revisão só roda às 02:00 (fora do harness, de dia é proibido). Quando ela deve rodar?" Resposta:
  "02:00 e meio-dia (Recomendado)", opção: "Segunda janela ao meio-dia, um revisor por vez, com merge logo depois. Reduz a
  espera; gasta mais e ocupa o PC de dia."
- Pergunta: "Como aplico a regra nova de revisão e merge (todo PR com próximo passo e responsável)?" Resposta: "PR de regra
  no T3 (Recomendado)", opção: "Autoriza uma sessão T3 (Sonnet, Full access, commit e push) a escrever a regra em um PR, sem
  merge. Mudo as rotinas depois que você aprovar o PR."

## 2. Problema medido (retrato de 03/12/2026)

34 PRs fora de draft. Pelo Configurador: 11 empilhados sobre outro PR (8 com PASS); 8 quebrados sem ninguém consertar (CI
vermelho #1477 #1317 #1315 #1313; conflito #1432 #1424 #1146; FAIL #1465); 6 prontos para o dono sem item `aprovar-merge`
(#1450 e #1412 com PASS; #1501 #1457 #1454 #1426 só texto); 5 esperando a noite (#1516 #1514 #1470 #1455 #1467); 1 pergunta
aberta sem resposta (#1380); 3 outros (#1515 harness, #1476 que o dono mandou deixar no lote, #1475 com camada em cima).
Conferido pela sessão que escreveu esta nota: 55 abertos, 34 fora de draft, 21 em draft, 11 empilhados; em conflito fora
de draft: #1432, #1424, #1384 e #1146.

## 3. A regra que o dono viu e escolheu

Todo PR sai de cada rodada com **um** próximo passo e **um** responsável.

| Situação | Próximo passo |
|---|---|
| Teste verde, sem conflito, exige revisor | revisão, um revisor por vez; camada de cima espera a base |
| Reprovado, teste vermelho ou conflito | sessão de correção, até 3 tentativas; para antes se o mesmo erro se repetir e aí pergunta ao dono |
| Conflito resolvido depois de aprovado | revisor olha só o que a resolução mudou |
| Aprovado e fora do lote | entra logo depois da revisão, não só às 08:30 |
| Aprovado ou só texto, mas é do lote | a rotina cria a pergunta na fila do dono, até 5 por vez, por prioridade |
| Empilhado | entra a base e a camada de cima é ajustada em seguida |
| Parado há dias sem solução | lista "consertar ou fechar"; nada é fechado sem o dono |

Revisão: duas janelas, 02:00 e meio-dia.

### 3.1 Um passo por PR: vale a primeira linha que casar (leitura do agente)

Vale para PR aberto e fora de draft. Draft é obra: fica fora, como em `D-2026-11-25-BRANCH-LONGA-E-TURNOS` §1.4.

| # | Condição | Próximo passo | Responsável |
|---|---|---|---|
| 0 | o dono escreveu na fila o que fazer com o PR (esperar, não mexer, não aprovo) e isso ainda vale | o que ele escreveu | dono |
| 1 | em conflito, check vermelho, ou FAIL no SHA de cabeça | correção (§4.2). Check vermelho em Dependabot: só listado. Correção parada: pergunta | "Correção de PR"; listado ou parado: dono |
| 2 | check ainda rodando | esperar o CI | CI; quem ler depois reclassifica |
| 3 | item aberto na fila do dono sobre o PR | resposta | dono |
| 4 | a base é a branch de outro PR aberto e ainda não está resolvida | esperar a base `#m` | o responsável de `#m` |
| 5 | a base não é `main`, `integration/*` nem a branch de um PR aberto | órfão: listado (§3-B da LINHA) | dono |
| 6 | `revisor: obrigatório` sem veredito no SHA de cabeça, ou BLOCKED | revisão na próxima janela (§4.1); conflito resolvido depois do PASS: só a resolução (§4.3) | revisor da janela |
| 7 | aprovado (PASS sem `A` aberto) ou só texto, e a tabela do `maestro.md` manda ao lote; Dependabot verde | pergunta na fila (§4.5); respondida, merge | "Merge do verde" cria; dono responde; "Merge do lote do dono" mergeia |
| 8 | verde, ou aprovado e a tabela manda mergear | merge (§4.4) | "Merge do verde" |

**Base resolvida (leitura do agente).** Para **revisar** a camada: a base já entrou, ou tem PASS na ponta atual, ou não
exige revisor. Para **mergear** ou **perguntar ao dono**: a base já entrou e a camada aponta para o destino (§4.6).

O relatório de cada rodada da "Merge do verde" (`merge-<data>.md`) lista **todo** PR aberto fora de draft como
`#n · <passo> · <responsável>`. PR sem linha é erro do relatório.

## 4. Quem executa cada linha no T3

| Linha | Rotina | Quando | Trava | Nunca |
|---|---|---|---|---|
| revisão | "Revisor noturno" (existe) e "Revisor do meio-dia" (nova), as duas com `.claude/prompts/revisor-noturno.md` | 02:00 e 12:00 | um revisor por vez na máquina; 3 rodadas por PR | mergear, corrigir, abrir sessão, comentar em PR |
| correção | "Correção de PR" (nova), com `.claude/prompts/correcao-de-pr.md` | 09:00 e 16:30 | uma rodando por vez; um `implementador` por vez; 3 tentativas por PR; mesmo erro; 8 sessões por dia; posse da lacuna (a correção fica fora do teto de 3 despachos da lacuna: pergunta 7) | mergear, force-push, rebase, mexer no `classe-risco`, pular teste, revisar, tocar draft ou outro PR |
| revisão da resolução | as duas janelas de revisão | idem | as da revisão; uma por conflito resolvido, fora das 3 rodadas (pergunta 3) | reler o PR inteiro por causa da resolução |
| merge depois da revisão | "Merge do verde" (existe) | 08:30 (existe), 14:00 e 16:00 (novas) | condições da §3-B, até 5 merges por rodada | as da §3-B; despachar, corrigir |
| pergunta do lote | "Merge do verde" cria; "Merge do lote do dono" (existe, 08:00) mergeia o respondido | com as rodadas acima | no máximo 5 `aprovar-merge` abertos; canal 1 aceita base `main` ou `integration/*` (pergunta 6) | aprovar sozinha; item de PR em draft, em conflito, vermelho ou com FAIL |
| empilhado | quem mergeia a base ("Merge do verde" ou "Merge do lote do dono"); "Correção de PR" ajusta a camada | no merge; ajuste na rodada seguinte | base por baixo; sem force-push | mergear numa base que não é `main` nem `integration/*` por causa desta linha |
| consertar ou fechar | "Merge do verde" | 08:30 | mais de 2 dias parado | fechar PR |

### 4.1 Revisão (escopo)

Entra: fora de draft, `revisor: obrigatório`, todos os checks verdes, sem conflito e base resolvida (§3.1). O resto é o que
já valia: rodadas, fatias, um despacho por vez, achados na passagem. O prompt escolhe a janela pela hora em que começa. As
duas escrevem no mesmo `revisao-AAAA-MM-DD.md`; a do meio-dia só **acrescenta**, com linha própria `MEIO-DIA …`, e não
reescreve a linha `NOITE`.

### 4.2 Correção

Mecânica inteira em `.claude/prompts/correcao-de-pr.md` (arquivo novo: a regra não cabia em nenhum existente, porque nenhum
prompt na `main` manda uma rotina do T3 corrigir PR).

- **FAIL:** `implementador` em modo correção; a reprodução do revisor é o teste-guarda. A revisão seguinte é da próxima janela.
- **Check vermelho:** `sessao-correcao` sobre o teste que falha.
- **Conflito:** `sessao-integracao`; resolve só por regra pré-decidida (regra 3 da skill). Conflito sem regra **sempre para** e
  vira item `conflito-sem-regra` na fila, com os dois lados (pergunta 2).
- **Até 3 tentativas por PR.** A conta é a dos blocos `iniciada` do PR na passagem desde a última resposta do dono a um item
  "correção parada". É conta própria e é **o único teto da correção** (pergunta 7, respondida contra a recomendação): não é
  a das 3 rodadas de revisão, e a tentativa não conta no teto de 3 despachos da lacuna (OPS-007 item 7). O
  `lacunas.mjs tomar --correcao` dá a posse de 12 h e, da v11 do script em diante, nunca manda a lacuna ao dono pelo teto.
  FAIL na 3ª rodada de revisão não tem correção: pergunta ao dono.
- **O mesmo erro se repete (escolha do Configurador: conferível sem julgamento).** Cada tentativa anota a assinatura do erro
  antes dela, uma linha por item: `ci:<check> | <arquivo> | <teste ou código>` (falha sem teste nem arquivo: só
  `ci:<check>`), `fail:A<k> <arquivo:linha>` ou `conflito:<arquivo>`. Repetiu quando, depois de uma tentativa (CI
  terminado na ponta nova), a assinatura nova tem **ao menos um item igual** ao de uma assinatura anterior do mesmo PR;
  para achado de revisão, quando a reprodução continua falhando ou a rodada seguinte o marca "não resolvido". Tentativa
  que não empurrou commit conta e é repetição.
- **Parou** (repetiu, 3 tentativas, sem rodada de revisão, revisão da resolução reprovada, ou conflito sem regra): item na fila do dono
  (skill `fila-do-dono`), uma vez, com as opções e uma recomendada.
- **Teto do dia (escolha do Configurador):** a tentativa conta nas 8 sessões por dia (OPS-007 item 7). Com o lote cheio
  (`SO-DRENA`), corrigir continua: é dreno (OPS-005 itens 5 e 7).

### 4.3 Conflito resolvido depois de aprovado

SHA novo depois de um PASS, feito de merges em que alguém resolveu conflito à mão
(`git show --remerge-diff --name-only <merge>` não vazio): o revisor recebe só esse remerge-diff. Merge com remerge-diff
vazio e sem mudar arquivo do PR continua não sendo SHA novo (8c); commit que não é merge, ou arquivo do PR mudado por
merge automático, segue a regra normal de SHA novo. A revisão da resolução **tem contador próprio, fora das 3 rodadas**
(pergunta 3), com teto de **uma por conflito**: um merge com remerge-diff não vazio recebe uma revisão da resolução, e só
uma. PASS: o PR segue no passo em que estava. FAIL: não há correção nem segunda revisão; o PR para e vai ao dono (a
"Correção de PR" escreve o item "correção parada" sem despachar).

### 4.4 Merge logo depois da revisão

"Logo depois" é a rodada seguinte da "Merge do verde": 08:30 depois da noite (para 07:30), 14:00 e 16:00 depois do
meio-dia (para 15:30) **(leitura do agente: horários)**. Condições da §3-B sem mudança. O limite de 5 é por rodada, então o
dia passa a admitir até 15 merges por essa rotina.

### 4.5 Pergunta do lote

Em cada rodada, a "Merge do verde" cria itens `aprovar-merge` (skill `fila-do-dono`) enquanto o total de `aprovar-merge`
abertos for **menor que 5** (o `LOTE <n>/5` de `node scripts/lacunas.mjs pulso`).

- **Entra:** fora de draft, `MERGEABLE`, checks verdes, base `main` ou `integration/*`, linha 7 do §3.1; com
  `revisor: obrigatório`, PASS na ponta sem `A` aberto.
- **O item registra:** a ponta (SHA de 40), a linha do `classe-risco`, o estado dos checks e a rodada do PASS (ou
  "só texto").
- **Sem repetir:** já existe item aberto ou `RESOLVIDO` do mesmo PR na mesma ponta, não cria. Ponta nova com item aberto:
  atualiza o item.
- **Prioridade (leitura do agente):** a maior P entre as lacunas cujo `pr` é o PR (sem lacuna, por último); empate, o PR
  mais antigo.

### 4.6 Empilhado

Quem mergeia um PR cuja branch é base de PR aberto faz, nesta ordem:

1. troca a base de cada camada para o destino: `gh pr edit <camada> --base <destino>`;
2. mergeia a base com **merge commit** (`gh pr merge <base> --merge`), não squash: com squash e sem force-push a camada
   conflitaria com os próprios commits da base (pergunta 5). Merge falhou: devolve a base antiga às camadas;
3. a "Correção de PR" faz merge do destino na camada e empurra (sem force-push, sem rebase), para o CI rodar. É passo
   mecânico: não conta como tentativa nem como sessão.

**Ajuste que não sai por merge:** pergunta ao dono **(escolha do Configurador)**. De baixo para cima, uma camada por vez.
Base em `integration/*` com pilha segue o mesmo caminho; base que é branch de PR não recebe merge desta regra.

### 4.7 Consertar ou fechar

**Parado há dias = mais de 2 dias (escolha do Configurador, o número do lote):** PR aberto fora de draft que nas últimas 48 h
não teve commit que não seja merge, nem bloco de revisão, nem bloco de correção, e que não tem item aberto na fila do dono.
A "Merge do verde" das 08:30 escreve a seção `CONSERTAR OU FECHAR` no relatório (PR, dias, por que parou) e mantém **um**
item `outro` "consertar ou fechar" na fila, atualizado. Nenhum PR é fechado sem o dono.

## 5. Custos conhecidos

- Mais tokens: até duas janelas de revisão e duas rodadas de correção por dia.
- A janela do meio-dia ocupa o PC de dia, e o revisor continua um por vez.
- Até 15 merges por dia pela "Merge do verde" (5 por rodada).
- Pilha com merge commit deixa a `main` com os commits da base, não um squash.
- Mais execuções agendadas criam mais worktrees, e a limpeza das worktrees de rotina ainda não foi conferida
  (`L-20261203-044904-e83b`, `com-dono`): resolver antes de ligar as rotinas novas, ou junto.
- Tudo é texto: a rodada que não cumprir não é barrada por script.

## 6. Escolhas do Configurador (o dono não respondeu; ajustáveis)

1. "Parado há dias" = mais de 2 dias.
2. Sessão de correção conta no teto de 8 por dia; com o lote cheio, corrigir continua.
3. Dependabot com check vermelho continua só listado (pergunta 1; o dono confirmou em 04/12).
4. "O mesmo erro se repetir" pela assinatura do §4.2.
5. Camada de pilha: merge da base na camada, sem force-push; se não der, pergunta ao dono.

## 7. Leituras do agente (o dono confirma ou corrige no lote)

A precedência e a definição de base resolvida (§3.1); a janela escolhida pela hora e o mesmo arquivo de passagem (§4.1); os
horários 09:00 e 16:30 da correção e 14:00 e 16:00 do merge; Sonnet nas rotinas novas; a detecção por `--remerge-diff`
(§4.3); a prioridade da pergunta (§4.5); o merge commit na pilha (§4.6); o "sem commit, sem bloco, sem item" do §4.7.

## 8. Respostas do dono (04/12/2026)

Respondidas no chat da sessão "Hook gaps e perguntas", por questionário, e registradas em `turno/dono-2026-12-04.md`.
As perguntas 4 e 5 se resolveram com o merge desta nota (#1517), que as dava por escolhidas.

1. **Dependabot com check vermelho:** "Só listar". Continua só listado; não entra na correção.
2. **Conflito sem regra pré-decidida:** "Sempre para". Vale a regra 3 da `sessao-integracao`: a correção não resolve e
   escreve o item `conflito-sem-regra` com os dois lados (§4.2). Também em PR com `revisor: obrigatório`.
3. **A revisão da resolução gasta uma das 3 rodadas?** Palavras do dono: "Tem contador à parte". Depois, o teto: uma
   revisão por conflito; reprovou, o PR para e vai ao dono (§4.3).
4. **Ajustar camada de pilha:** (a), pelo merge deste texto. A camada é ajustada como no §4.6.
5. **Método de merge da base com camada:** (a), pelo merge deste texto. Merge commit quando há camada (§4.6).
6. **PR de lote com base `integration/*`:** "Aceitar integration/*". O canal 1 ("Merge do lote do dono") passa a
   executar o item `aprovar-merge` de PR com base `integration/*`, nas mesmas condições da §3-A da
   `D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE` (emenda de 04/12 lá). **Método:** o que o dono escreveu na resposta; sem método
   escrito, squash, e merge commit quando o PR é base de PR aberto (§4.6) **(escolha do agente)**.
7. **PR ligado a lacuna:** "Só o teto do PR", **contra a recomendação**. A correção conta só no teto de 3 tentativas do PR;
   o teto de 3 despachos da lacuna passa a contar só despachos a sessão (`lacunas.mjs` v11, OPS-007 item 7).

**O que cada resposta mudou:** 1 e 2 já eram o padrão dos prompts. 3 mudou o §4.3, o passo 2 do
`.claude/prompts/revisor-noturno.md` e o passo 5 do `.claude/prompts/correcao-de-pr.md`. 6 mudou a §3-A da
`D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE` e o resumo do `.claude/prompts/maestro.md`; a tarefa agendada "Merge do lote do
dono" vive nos ajustes do T3 e precisa do texto novo colado lá. 7 mudou o §4.2, os passos 5 e 6 do `correcao-de-pr.md`
e o `scripts/lacunas.mjs`.

## 9. Onde a regra vive

| O quê | Texto | Quem executa |
|---|---|---|
| janelas e escopo da revisão | `.claude/prompts/revisor-noturno.md` | "Revisor noturno" e "Revisor do meio-dia" |
| correção | `.claude/prompts/correcao-de-pr.md` | "Correção de PR" |
| o que muda para a maestro e a tabela de merge | passo 2 do `.claude/prompts/maestro.md` | maestro e "Merge do verde" |
| um passo e um responsável; teto do dia | OPS-005 item 8 e OPS-007 item 7 (`_OPERATING-GATES.md`) | as rotinas |
| merge, pergunta, pilha, consertar ou fechar | esta nota, §4.4 a §4.7 | "Merge do verde" e "Merge do lote do dono", pela tarefa agendada |
