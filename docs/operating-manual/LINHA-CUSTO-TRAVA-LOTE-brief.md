# BRIEF — Linha de defeitos: custo e parada, trava de mesma lacuna, lote do dono

**Estado:** 2026-12-02 — forks F-LIN-1..4 **RATIFICADOS** pelo dono no chat (§5; frases em
`docs/plano/decisoes/D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md`). As regras estão escritas em `_OPERATING-GATES.md`
(OPS-005 item 7; OPS-007 itens 7 e 8). A parte mecânica (§3) segue sem dono até o cartão ser iniciado.
**Autorização:** dono, chat, 02/12/2026: "Vamos focar aqui em disparar uma sessão pra terminar de preparar o ambiente e
outra para as correções" e "Sim, dispara". Cobre planejar e escrever as regras. **Não cobre código nem merge.**
**Muda:** OPS-005 e OPS-007 em `.claude/skills/_OPERATING-GATES.md`; a skill do dono
`pre-voo-despacho` (checks 6, 11, 12 e 13; o "sim" veio nas respostas de 02/12; fica fora do repositório).
**Não muda:** a regra ⛔ da bancada. Teto, trava e limite de fila são **regra de despacho** (decidem se a rotina abre
sessão), como `scripts/heavy-slot.cjs`: não julgam código, não barram merge, não criam revisor nem rodada.
**Fora desta sessão:** a parte mecânica em `scripts/lacunas.mjs` (§3, itens M1..M7) e os arquivos da sessão irmã
(`sessao-instrumentacao`, `sessao-correcao`, `implementador.md`, `painel-da-linha`, o prompt da Linha).

## 1. Diagnóstico medido (02/12/2026)

Base: `HEAD` = `origin/main` = `2b8a69dd0`. Grau **verificado** quando o número saiu de comando rodado nesta sessão.

| Fato | Número | Fonte |
|---|---|---|
| Caixa de lacunas | 685: aberta 322 · em-pr 48 · com-dono 52 · resolvida 232 · descartada 31 · **em-sessao 0** | `lacunas.mjs list --json` |
| Alvo da Linha (defeito P0 e P1, não final) | **50**: 23 `aberta` (todas P1) · 17 `em-pr` (2 P0, 15 P1) · 10 `com-dono` (2 P0, 8 P1) | `lacunas.mjs list` |
| Lacunas `em-pr` há mais de 2 dias | 41 de 48 (26 PRs); 19 há mais de 7 dias | histórico da caixa |
| Despachos a `em-sessao` por lacuna | 0 → 570 · 1 → 94 · 2 → 20 · 3 → 1 (máximo histórico: 3) | histórico da caixa |
| Duração de `em-sessao` (137 passagens) | < 2 h: 113 · 2–6 h: 4 · 6–12 h: 3 · **12–24 h: 0** · 24–48 h: 1 · > 48 h: 16 | histórico da caixa |
| PRs abertos | 53 (16 draft, 5 dependabot); 32 fora de draft: 26 vermelhos, 6 verdes | `gh pr list` + `classe-risco.mjs` |
| Vermelhos com base `main`, fora de draft | 17 (13 com `revisor: obrigatório`); 12 há mais de 2 dias; 5 há mais de 7 | idem |
| Fila do dono (`turno/dono-2026-12-01.md`) | 33 itens abertos; `aprovar-merge` abertos: 6 (#1444, #1409, #1410, #1402, #1468, #1474) | leitura do arquivo |
| Worktrees | 79 (31 do T3), **todas com o mesmo `git-common-dir`**: a caixa é uma pasta só para as duas ferramentas | `git worktree list` |

O que o código faz hoje (verificado lendo `scripts/lacunas.mjs`):

1. `set --estado em-sessao` numa lacuna que já está `em-sessao` **não é recusado**: só regrava o `destino`
   (`mudar()`, ramo `semTransicao`). A gravação é ler-modificar-escrever, sem trava.
2. Não existe volta automática de `em-sessao` morta para `aberta`. O que existe é listar como parada depois de 2 dias
   (`list --paradas`) e o texto do maestro ("abra a sessão agora ou escreva o motivo no resumo").
3. `sincronizar` troca `em-sessao` com PR aberto por `em-pr` e sobrescreve o `destino` (linhas 359–360). Uma sessão de
   **correção** aberta sobre um PR que já existe perde a marca na execução seguinte de qualquer rotina. Lacuna `em-pr`
   com PR aberto o `sincronizar` não toca.
4. PR fechado sem merge devolve a lacuna a `aberta` sem contador: ela pode ser despachada de novo sem limite.
5. Não há instrumento que meça gasto por sessão na hora do despacho: o Tokens Optimizer é semanal e estimado
   (`OpenBot/Shared/frota/agentes/TokensOptimizer.md`), e a skill `painel-da-linha` declara que gasto de tokens não
   entra na ficha. No Desktop existe leitura de **percentual do plano** (5 horas e semanal); no T3, não avaliado.

Tetos vizinhos que **já existem** e ficam como estão: geração > 2 vai ao dono (OPS-007 item 5); 3 rodadas de revisão
por PR (`D-2026-11-06-REVISAO-CONVERGENCIA`); 2 vagas pesadas por máquina (`heavy-slot.cjs`); 4 sessões do maestro.

### Conferência do relato que originou esta sessão

| Afirmação do relato | Resultado |
|---|---|
| Prazo de parada por estado está em OPS-007 | confirmado (item 6: `aberta` 3 d, `em-sessao` 2 d, `com-dono` 3 d, `em-pr` 7 d) |
| Dependabot vermelho só é listado | confirmado (`maestro.md` linhas 26–28) |
| Vermelho vai ao lote diário | confirmado (`CLAUDE.md`, `D-2026-10-28-FLUXO-AUTONOMO`); sem hora e sem consequência |
| "Não existe limite de fila" | **errado em parte:** OPS-005 item 4 já diz "≥ 3 itens não-landados com gate aberto ⇒ relate a fila em vez de rotear". É genérico, nenhum prompt de rotina o cita, e a prática o ignora (17 vermelhos abertos) |
| "Não existe teto de tentativas" | **errado em parte:** existem geração > 2 e 3 rodadas por PR. Falta o teto de despachos por lacuna e o de gasto |
| "14 PRs parados há mais de 2 dias" | não bateu: medi 12 vermelhos na `main` há mais de 2 dias (ou 26 PRs de lacuna `em-pr` há mais de 2 dias) |

### Estado da Linha (muda o enquadramento)

- O prompt da Linha é uma tarefa agendada do T3 (texto lido da thread de 02/12 03:00Z). Ele manda seguir
  `D-2026-12-01-LINHA-E-INTEGRADOR`, "se ainda não estiver na main, a referência é o PR #1466".
- O **PR #1466 foi fechado sem merge** pelo dono em 02/12 às 03:21Z, sem comentário (verificado, `gh pr view`). Nada dele
  está na `main`: nem a decisão, nem `.claude/prompts/linha-defeitos.md`, nem a emenda do passo 3b do maestro. Na `main`,
  o passo 3b **ainda manda o Maestro despachar defeito P0/P1**.
- A tabela `scheduled_tasks` do T3 está vazia e a Linha só rodou em 02/12 01:00Z e 03:00Z (verificado, leitura só de
  leitura do `statev2.sqlite`). Inferido: os agendamentos do T3 estão desligados agora.

Consequência para o desenho: a trava tem de valer **por lacuna**, não por ferramenta nem por rotina. O par que colide
não é só Desktop × T3; é também Maestro × Linha na mesma ferramenta.

## 2. Checklist do que a regra passa a dizer (cada item é verificável lendo o texto ou rodando o comando)

Os números foram ratificados em 02/12 (§5). O texto está em `_OPERATING-GATES.md`: itens 1–4 = OPS-007 item 7;
itens 5–9 = OPS-007 item 8; itens 10–13 = OPS-005 item 7.

**Custo e parada (F-LIN-1) — emenda ao OPS-007**

1. Uma lacuna recebe no máximo **3** despachos a sessão (o primeiro e duas correções). Conta-se no `historico`:
   entradas `em-sessao` sem `semTransicao`, mais as marcas de correção do item 7.
2. Pedido de despacho acima do teto não abre sessão: a lacuna vai a `com-dono` com
   `destino "teto de tentativas (3): <o que cada tentativa deixou>"` e ganha um item na fila do dono
   (`fila-do-dono`, tipo `outro`, título "teto de tentativas"), com "replanejar com o planejador" como opção
   recomendada, a mesma saída do PR sem PASS na 3ª rodada.
3. A Linha abre no máximo **8** sessões por dia, contadas na caixa (entradas do `historico` de hoje com destino
   `desktop/linha:` ou `t3/linha:`). Atingido o teto, a execução não despacha, escreve
   `TETO DO DIA: 8/8` no relatório e mantém um item por dia na fila do dono (atualiza, não duplica).
4. Gasto em dinheiro é **medido, não teto**, enquanto não houver instrumento que o leia na hora do despacho (M6).

**Mesma lacuna em duas sessões (F-LIN-2) — emenda ao OPS-007**

5. Toda marca de sessão carrega quem a pôs: `destino "<ferramenta>/<rotina>: <sessão> · desde <ISO>"`
   (`desktop` ou `t3`; `maestro`, `linha`, `dono`…).
6. Antes de abrir sessão para lacuna `aberta`: `show <id>`; depois do `set --estado em-sessao`, **relê** e só abre a
   sessão se o `destino` gravado for o seu. Perdeu: PULA, sem desfazer a marca do outro.
7. Sessão de correção sobre PR que já existe **não usa `em-sessao`** (o `sincronizar` apaga): marca
   `set --estado em-pr --destino "<ferramenta>/<rotina>: correção <sessão> · desde <ISO>"` (mesmo estado, só regrava o
   destino). Marca de correção com menos de **12 h** = há sessão viva: PULA.
8. Marca com mais de **12 h** e sem PR novo é posse vencida: qualquer rotina devolve a lacuna a `aberta` com
   `destino "posse vencida: <destino antigo>"` (ou regrava a marca de correção). A tentativa vencida **continua contando**
   para o item 1 (a devolução não zera nem soma).
9. Os itens 5–8 são a ponte. O destino é a posse mecânica (M1..M4): campo próprio, tomada atômica, recusa e devolução
   feitas pelo script.

**Lote do dono (F-LIN-3) — emenda ao OPS-005**

10. A fila do lote é contável: itens `aprovar-merge` abertos na fila do dono (`<git-common-dir>/turno/dono-*.md`).
11. Com mais de **5** itens na fila do lote, **ou** com o mais velho parado há mais de **2 dias**, a rotina que
    despacha entra em modo **só drena**: corrige PR com FAIL ou check vermelho, não abre sessão para lacuna `aberta`
    (é o item 5 do OPS-005, com número e com dono).
12. Em modo só drena, o relatório da rotina abre com `FILA DO LOTE: <n>/5 · mais velho há <d> dias`, logo abaixo da
    linha `LACUNAS NA CAIXA`. Para a rotina que despacha, esta contagem governa; o "≥3" do OPS-005 item 4 segue valendo
    para a sessão que abre frente nova fora dela.
13. O lote segue diário (`D-2026-10-28`), sem hora marcada: a consequência do atraso é o item 11, não um aviso a mais.

## 3. Parte mecânica (não é desta sessão — cartão proposto)

Itens para uma `sessao-feature` sobre `scripts/lacunas.mjs` e o teste dele, depois da ratificação:

- **M1. Posse como campo próprio.** `posse: { ferramenta, rotina, sessao, desde, ate }`, separado de `estado` (assim a
  correção sobre `em-pr` também tem dono).
- **M2. Tomada atômica.** `lacunas.mjs tomar <id> --ferramenta <f> --rotina <r> --sessao <s>` cria `<id>.posse` com
  `wx`, como o `heavy-slot.cjs`. Posse viva de outro: sai com código ≠ 0 e diz de quem é. `soltar <id>` libera.
  `set --estado em-sessao` sem posse própria é recusado.
- **M3. Devolução.** `sincronizar` trata posse com `ate` vencido: `em-sessao` sem PR volta a `aberta` com histórico
  `posse vencida`; marca de correção vencida é limpa. A devolução **não incrementa** `despachos`: a tentativa que
  venceu já foi contada no `tomar`. Substitui a varredura manual do OPS-007 item 8.
- **M4. Contador.** `show` e `list --json` expõem `despachos` (incrementado só pelo `tomar`, nos dois modos); `tomar`
  acima do teto recusa e manda a `com-dono`. `pulso --rotina linha` imprime `SESSOES HOJE <n>/8`, lendo as posses
  tomadas no dia por essa rotina (hoje a rotina conta à mão no `list --json`).
- **M5. Fila do lote no pulso.** `pulso` imprime `LOTE <n>/<L> · mais velho <d> d` lendo os `aprovar-merge` abertos.
- **M6. Gasto.** Avaliar se dá para ler gasto por sessão (percentual do plano no Desktop; equivalente no T3). Sem
  leitura confiável, o teto de gasto segue em sessões por dia.
- **M7. Cópia global.** A cópia `~/.claude/tools/lacunas/lacunas.mjs` está na v8 e o repositório na v9 (verificado). Worktree
  antiga que roda a cópia **fura a trava**. O PR da mecânica termina com `lacunas.mjs instalar` e o aviso de versão
  passa a recusar `tomar`/`set` em cópia velha.

## 4. Contratos esboçados

```ts
// <git-common-dir>/lacunas/<id>.json — campos novos (M1, M4)
type Posse = {
  ferramenta: 'desktop' | 't3';
  rotina: string;          // 'maestro' | 'linha' | 'dono' | …
  sessao: string;          // nome ou id da sessão
  desde: string;           // ISO
  ate: string;             // ISO = desde + PRAZO_POSSE_H (12)
  modo: 'sessao' | 'correcao';
};
type Lacuna = { /* … campos atuais … */ posse?: Posse; despachos: number };

// CLI (M2..M4) — saída e código
// tomar <id> …   → 0 "posse: <id> · <ferramenta>/<rotina>: <sessao> até <ISO>"
//                → 3 "RECUSADO posse viva: <ferramenta>/<rotina>: <sessao> desde <ISO>"
//                → 4 "RECUSADO teto de tentativas (3): <id> → com-dono"
//                  (só o tomar incrementa `despachos`; a devolução por posse vencida não)
// soltar <id>    → 0
// pulso          → acrescenta "LOTE <n>/<L> · mais velho <d> d · SO-DRENA|ABERTO"
// pulso --rotina linha → acrescenta "SESSOES HOJE <n>/8"
```

Constantes propostas (cada uma é número de fork): `TETO_DESPACHOS = 3`, `PRAZO_POSSE_H = 12`, `TETO_SESSOES_DIA = 8`,
`LIMITE_LOTE = 5`, `IDADE_LOTE_D = 2`.

## 5. Forks — ratificados pelo dono em 02/12/2026 (chat, questionário único)

As frases literais estão na nota de decisão. Os caminhos não escolhidos ficam abaixo como registro.

Em todos, a opção **A** é a estrutural e a recomendada (`D-2026-11-21`). "Escrever agora" é sempre texto de regra; a
mecânica é o cartão do §3.

### F-LIN-1 — Custo e parada

**RATIFICADO: A** — dono: "3 tentativas + 8 sessões/dia (Recomendado)".

- **A (recomendada). Teto de tentativas por lacuna (3) + teto diário de sessões da Linha (8).** Itens 1–4. Unidades que
  a rotina consegue contar hoje. O gasto fica limitado por construção (tentativas × fila do lote × sessões por dia) e
  segue medido. Por que 3: é o mesmo número das rodadas de revisão por PR, e o máximo histórico de despachos de uma
  lacuna é 3 (nenhuma teria estourado; é rede de segurança). Por que 8: 12 execuções por dia com 2 vagas dariam até 24;
  8 despacha os 23 P1 abertos em 3 dias se o lote acompanhar. O 8 é **assumido**, o dono ajusta.
  Deixa aberto: teto em dinheiro (M6).
- **B (incremental). Só o teto de tentativas por lacuna (3).** Itens 1, 2 e 4. Deixa aberto: um dia ruim abre quantas
  sessões couberem nas vagas.
- **C (remendo). Deixar como está** (geração > 2 e 3 rodadas por PR). Deixa aberto: lacuna cujo PR é fechado sem merge
  volta a `aberta` e é despachada sem limite; nenhum teto de gasto.
- Teto em US$ por sessão não é opção executável hoje: nada lê o gasto na hora do despacho (§1, fato 5).

### F-LIN-2 — Mesma lacuna em duas sessões e sessão morta

**RATIFICADO: A** — dono: "Posse por lacuna, 12 h (Recomendado)".

- **A (recomendada). Posse por lacuna com prazo de 12 h:** texto-ponte agora (itens 5–9) e a trava mecânica pelo
  cartão (M1..M4, M7). Por que 12 h: das 137 passagens por `em-sessao`, 120 saíram em até 12 h, nenhuma entre 12 e
  24 h, e 17 passaram de 24 h (16 de 48 h). Com teto de 2 sessões, duas sessões mortas param a Linha por 2 dias no
  prazo de hoje; com 12 h, por no máximo 12 h.
  Deixa aberto, até a mecânica entrar: a janela entre o `set` de uma rotina e o da outra (o "relê" estreita, não fecha).
- **B (incremental). Só o texto-ponte (itens 5–8), sem cartão da mecânica.** Deixa aberto: a corrida, a dependência de
  cada rotina seguir o texto, e a cópia v8.
- **C (remendo). Dividir por ferramenta:** só uma ferramenta despacha lacuna (depende do F-LIN-4). Deixa aberto:
  Maestro × Linha na mesma ferramenta, a sessão morta, e a correção sobre PR que perde a marca.

### F-LIN-3 — Lote do dono: cadência e limite de fila

**RATIFICADO: A** — dono: "Limite 5, só drena (Recomendado)".

- **A (recomendada). Limite de 5 na fila do lote, ou mais velho há mais de 2 dias → a rotina só drena.** Itens 10–13.
  **Consequência no dia 1:** hoje são 6 `aprovar-merge` abertos, então a Linha **nasce em modo só drena** e trabalha
  nos PRs com FAIL (#1380 e #1445 na revisão de 01/12) até um lote rodar. É o "fechar antes de abrir" aplicado.
  O 5 é **assumido** (um bloco diário curto); não medi quantos vermelhos o dono aprova por dia.
- **A′. O mesmo, com limite 10.** Folga de 4 hoje; a Linha abre PR novo desde o primeiro dia. Deixa aberto: a fila
  pode dobrar antes de a regra agir.
- **B (incremental). Só contagem visível, sem parada:** a primeira linha do relatório diz o tamanho e a idade da fila.
  Deixa aberto: a fila cresce sem limite (hoje, 17 vermelhos fora de draft na `main`).
- **C (remendo). Citar o OPS-005 item 4 (≥ 3) nos prompts como está.** Com 17 vermelhos abertos, para tudo hoje, e a
  contagem dele ("itens não-landados com gate aberto") não distingue o que espera o dono do que espera o agente.

### F-LIN-4 — Quem faz o quê entre Desktop e T3 (decisão do dono; **não avaliado, sem recomendação**)

**DECIDIDO pelo dono: "Rotinas no T3"** (Maestro, Linha, Integrador e Revisor agendados no T3; Desktop para as sessões
que o dono conduz). O texto de "quem despacha o quê" pede PR próprio (§9); esta sessão não o escreveu.

O documento que respondia "quem despacha o quê" era o PR #1466, fechado sem merge em 02/12. Caminhos descritos, sem
avaliação desta sessão:

- Rotinas agendadas (Maestro, Linha, Integrador, Revisor) no T3; Desktop para sessões que o dono conduz (era o desenho
  do #1466).
- Rotinas agendadas no Desktop; T3 só para trabalho manual.
- Divisão por rotina ou por tipo de trabalho, que o dono descreve.
- Ainda não decidido: a Linha fica desligada até decidir.

As regras F-LIN-1..3 foram escritas para valer em qualquer um dos caminhos.

## 6. Pendente de validação externa

Nenhum item fiscal, contábil ou legal. Depende de terceiro só o que o T3 e o Desktop expõem de gasto (M6).

## 7. Insumos ausentes

1. **Plano da Linha v3:** o extrato disponível é o v2. Nada aqui cita o v3.
2. **Motivo do fechamento do #1466** e se há substituto: não está escrito em lugar nenhum que esta sessão leu.
3. **Agendamentos do T3:** a tabela está vazia; não sei se foram removidos ou só pausados.
4. **Capacidade do lote:** quantos PRs vermelhos o dono aprova por dia (não medido).
5. **Gasto por sessão no T3:** não avaliado.

## 8. Achados fora de escopo

Registrados na caixa em 02/12 (`node scripts/lacunas.mjs show <id>`):

- `L-20261202-140407-4ca2` (débito, caixa de expansão): cópia global do `lacunas.mjs` na v8 com o repositório na v9.
- `L-20261202-140409-5ec7` (débito, operação): o prompt agendado da Linha no T3 manda seguir a decisão e o PR #1466,
  fechado sem merge; religada assim, ela e o passo 3b do maestro despacham a mesma lacuna.

## 9. Pendente do merge de outros PRs (não editado aqui por colisão)

- `CLAUDE.md` raiz: ponteiro curto para as regras novas. Colide com #1468 e #1474.
- `.claude/prompts/maestro.md`: o passo 3b cita o teto de tentativas, a posse e o modo só drena. Colide com #1468 e #1458.
- **"Quem despacha o quê" (F-LIN-4, "Rotinas no T3"):** a tabela de rotinas do #1466 (§1 daquela decisão) precisa de PR
  novo, que emenda o passo 2 e o 3b do `maestro.md` (colide com #1468 e #1458) e traz os prompts da Linha e do
  Integrador (da sessão irmã). Sem esse PR, a Linha religada e o passo 3b do maestro disputam a mesma lacuna
  (`L-20261202-140409-5ec7`); a posse do OPS-007 item 8 reduz o dano, não decide de quem é o trabalho.
- Prompt da Linha (`.claude/prompts/linha-defeitos.md` não existe na `main`; o texto vive na tarefa do T3): é da
  sessão irmã. Precisa trocar "lacunas `em-sessao` com sessão ainda rodando" pela leitura da posse e citar os três
  limites.

## 10. Write-set

- Esta sessão: `docs/operating-manual/LINHA-CUSTO-TRAVA-LOTE-brief.md`, `docs/plano/decisoes/D-2026-12-02-*.md`,
  `.claude/skills/_OPERATING-GATES.md` (OPS-005, OPS-007 e o mapa regra → enforcement) e, com o "sim" do dono,
  `~/.claude/skills/pre-voo-despacho/SKILL.md`.
- Cartão da mecânica: `scripts/lacunas.mjs`, `scripts/lacunas.test.mjs`, `scripts/lacunas-matriz.test.mjs`, `~/.claude/tools/lacunas/` (via
  `instalar`).
