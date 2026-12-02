---
id: "D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE"
tipo: "decisao"
dominio: "processo"
titulo: "Linha de defeitos: teto de tentativas e de sessões, posse por lacuna com prazo de 12 h e limite da fila do lote"
estado: "decided"
autorizacao: "dono, chat, 2026-12-02: \"Vamos focar aqui em disparar uma sessão pra terminar de preparar o ambiente e outra para as correções\" e \"Sim, dispara\" (cobre planejar e escrever as regras; não cobre código nem merge). No questionário da sessão de planejamento, no mesmo dia: custo e parada, \"3 tentativas + 8 sessões/dia (Recomendado)\"; mesma lacuna em duas sessões, \"Posse por lacuna, 12 h (Recomendado)\"; lote do dono, \"Limite 5, só drena (Recomendado)\"; Desktop × T3, \"Rotinas no T3\"."
atualizado: "2026-12-02"
---
# D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE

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
   sessão da maestro; resposta escrita na fila não basta.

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
