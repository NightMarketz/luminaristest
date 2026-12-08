---
id: "D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS"
tipo: "decisao"
dominio: "processo"
titulo: "Cobertura do front: executa da fase CF-1 e forks F-CF-1, F-CF-2 e F-CF-3 respondidos com a opção (a)"
estado: "decided"
autorizacao: "dono, chat do Configurador T3, 2026-12-05 11:40: \"Aprovar as 4 (Recomendado)\", em resposta às quatro perguntas da Maestro harness das 09:00 sobre o PR #1525 (executa da CF-1 e forks F-CF-1, F-CF-2 e F-CF-3); registrada em <git-common-dir>/turno/dono-2026-12-05.md, seção \"respondido 2026-12-05 11:40\""
atualizado: "2026-12-05"
---
# D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS — Cobertura do front: executa da CF-1 e os três forks

**Estado:** `decided`  
**Autorização:** dono, chat do Configurador T3, 2026-12-05 11:40: "Aprovar as 4 (Recomendado)"  
**Depende de:** —  
**Desbloqueia:** a fase CF-1 do nó [HARNESS-COBERTURA-FRONT](../nos/HARNESS-COBERTURA-FRONT.md), depois que o #1523 entrar na `integration/harness`  

## De onde vem

O nó `HARNESS-COBERTURA-FRONT` e o BRIEF `docs/operating-manual/HARNESS-COBERTURA-FRONT-brief.md` (PR #1525) nasceram
com autorização só para planejar. A Maestro harness das 09:00 de 05/12 abriu quatro itens na fila do dono
(`<git-common-dir>/turno/dono-2026-12-05.md`, 09:26), lidos no BRIEF na ponta `1ecb5c8606`. O arquivo do turno não é
versionado; por isso as perguntas e a resposta ficam copiadas aqui.

## As quatro perguntas, como foram feitas

Cópia sem alteração dos quatro itens do arquivo do turno (só o nível do título muda). A primeira opção de cada item
é a recomendada. Os graus são os que a maestro declarou.

#### outro · executa da fase CF-1 (PR #1525) · aberto por Maestro harness 09:00 em 09:26 · grau verificado
- o que travou: o nó `HARNESS-COBERTURA-FRONT` e o BRIEF cobrem só planejar; "Código, dependência e fork esperam o dono" (frontmatter do nó e linha 16 do BRIEF, head `1ecb5c8606`). Os turnos de harness cobrem HARNESS e HARNESS-LGPD; este é nó novo.
- opções, a recomendada primeiro: (1) "executa" a CF-1, construída pelos turnos depois do #1523 mergeado (o item CF-1.6 segue o F-CF-2). Custo: as duas regras bloqueiam PR do `my-app` desde o primeiro dia; o legado entra no baseline; mais uma fase na fila dos turnos. (2) Responder os forks primeiro e dar um "executa" só. Custo: o front segue sem regra própria até lá. (3) Não construir agora. Custo: a L-20261204-214358-4cf7 fica parada no BRIEF.
- o que destrava: a maestro pode despachar o implementador da CF-1.

#### fork · F-CF-1, ferramenta para medir linha alterada no front (PR #1525) · aberto por Maestro harness 09:00 em 09:26 · grau verificado (fork lido no BRIEF §6; medições são do planejador, não reconferidas)
- o que travou: não há medição de linha no `my-app`; em 05/12 `@vitest/coverage-v8` ficou não aprovado e nenhuma das três opções de 04/12 foi escolhida.
- opções, a recomendada primeiro: (a) Esperar o `dependency-auditor` da fase F e propor `@vitest/coverage-v8@5.1.1` por ele; a CF-1 não depende disso. Custo: porcentagem por linha só depois da F. (b) Aprovar a dependência agora. Custo: ao menos 7 entradas novas no lockfile sem auditor; changelog e advisory à mão. (c) Sem porcentagem no front: CF-2 cancelada. Custo: o gate nunca prova que a linha alterada rodou; emenda a linha 315 do BRIEF do programa. (d) Provedor próprio sobre a cobertura bruta do V8. Custo: troca o pool do vitest, ainda pede `v8-to-istanbul` e soma código próprio.
- o que destrava: a fase CF-2 (com a/b).

#### fork · F-CF-2, arquivo antigo sem teste tocado por um PR (PR #1525) · aberto por Maestro harness 09:00 em 09:26 · grau verificado (fork lido no BRIEF §6; contagens do planejador)
- o que travou: o baseline nasce com 95 arquivos sem teste direto (8 críticos) e 36 sem alcance; o ratchet da E-2 só cobra arquivo novo.
- opções, a recomendada primeiro: (a) Hook e lógica: tocou linha executável, sai do baseline no mesmo PR; componente e página: só arquivo novo. Custo: correção pequena num dos 95 passa a exigir o primeiro teste. (b) Todos os papéis. Custo: soma os 36 de componente e página, 10 deles páginas do CRM que pedem montar a tela. (c) Só arquivo novo. Custo: os 131 do baseline só ganham teste por iniciativa de alguém.
- o que destrava: o item CF-1.6 entra (a/b) ou sai (c).

#### fork · F-CF-3, pisos da porcentagem no front (só se houver CF-2) (PR #1525) · aberto por Maestro harness 09:00 em 09:26 · grau verificado (fork lido no BRIEF §6)
- o que travou: o BRIEF do programa fixa 90% nos críticos e 60% no front (linhas 314–315); no código da E-2, os 134 arquivos críticos do front entrariam na faixa `critico` do server, a 90% somados e bloqueando; não há medição.
- opções, a recomendada primeiro: (a) Os mesmos números em duas faixas só do front (90% `my-app-critico`, 60% `my-app`), em aviso até você ver a primeira tabela; passar a bloquear é um PR vermelho. Custo: até lá não barra; emenda a linha 314. (b) Pisos por papel desde o início (80% hook/lógica, 60% componente/página, 90% crítico). Custo: números sem medição; mesma emenda. (c) Como a E-2 faria sozinha. Custo: o primeiro PR que tocar tela contábil mal coberta reprova sem ninguém ter visto a medição.
- o que destrava: o item CF-2.4.

## Resposta do dono (literal)

"Aprovar as 4 (Recomendado)" — 05/12/2026 11:40, chat do Configurador T3.

Registro da resposta no arquivo do turno, copiado sem alteração:

- CF-1: executa. Construir depois que o #1523 entrar na integration/harness; sem dependência nova.
- F-CF-1: (a) esperar o dependency-auditor da fase F e então propor @vitest/coverage-v8 por ele. A dependência segue
  não aprovada.
- F-CF-2: (a) hook e lógica: tocou linha executável, sai do baseline no mesmo PR; componente e página: só arquivo
  novo.
- F-CF-3: (a) 90% my-app-critico e 60% my-app, em faixas próprias do front, em aviso até o dono ver a primeira tabela
  medida.
- Não aprova merge de PR (inclusive #1525 e #1523), instalação nem a CF-2 antes do F-CF-1 se cumprir.

## Decisão

| Item | Decidido | Efeito no BRIEF |
|---|---|---|
| Fase CF-1 | executa, depois que o #1523 entrar na `integration/harness`; sem dependência nova | itens CF-1.1 a CF-1.7 autorizados |
| F-CF-1 | (a) | a CF-2 espera o `dependency-auditor` da fase F; `@vitest/coverage-v8` é proposta por ele |
| F-CF-2 | (a) | o item CF-1.6 entra, só para hook e lógica |
| F-CF-3 | (a) | a CF-2.4 cria as faixas `my-app-critico` (90%) e `my-app` (60%), em aviso |

## Limites (não ampliar)

- Não aprova merge de nenhum PR, inclusive o #1525 e o #1523.
- Não aprova instalação. `@vitest/coverage-v8` segue não aprovada.
- Não autoriza a fase CF-2 antes de o F-CF-1 se cumprir.
- As duas faixas do front ficam em aviso até o dono ver a primeira tabela medida.
- Não emenda o BRIEF do programa (`HARNESS-LINHA-DETERMINISTICA-brief.md`) nem `docs/plano/nos/HARNESS.md`: isso é a
  lacuna `L-20261205-121518-4219`, depois do #1523.

## O que a resposta não diz (leitura do planejador, não é decisão)

- Se a CF-2 precisa de um "executa" novo depois de o F-CF-1 se cumprir.
- O que conta como "o F-CF-1 se cumprir": a dependência proposta pelo `dependency-auditor` ou aprovada pelo dono.
- Se a troca das faixas do front de aviso para bloqueio pede resposta nova do dono. A opção (a) como foi perguntada diz
  "passar a bloquear é um PR vermelho".

Nenhum dos três é decidido aqui; voltam ao dono quando a CF-2 for a próxima fase.

## Onde a decisão está escrita

`docs/plano/nos/HARNESS-COBERTURA-FRONT.md` (`autorizacao` e corpo) e
`docs/operating-manual/HARNESS-COBERTURA-FRONT-brief.md` (cabeçalho, §0, §2, §3, §5, §6 e §8). Os dois citam esta
decisão.
