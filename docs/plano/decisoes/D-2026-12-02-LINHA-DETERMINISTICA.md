---
id: "D-2026-12-02-LINHA-DETERMINISTICA"
tipo: "decisao"
dominio: "processo"
titulo: "Linha de produção determinística (OpenBot + T3 Code): os 59 itens pendentes do levantamento do Configurador T3, de A1 a K5"
estado: "decided"
estado_detalhe: "Revogada em parte: onde cita 3 rodadas de revisão (C6, D6) e o lote do dono ou a LINHA-CUSTO §3 e §3-A como canal de merge (A1 item 3, lista dura da E, H); hoje são 2 rodadas (harness/limits.json) e o Maestro mergeia (CLAUDE.md, PR, merge e deploy). O desenho da linha determinística segue valendo."
autorizacao: "dono, chat, 2026-12-02: \"tome as decisões\", sobre o documento colado \"Decisões pendentes — implantar a linha de produção determinística (OpenBot + T3 Code)\" (Configurador T3, 02/12). Antes, no mesmo chat: \"Já derruba pra mim a moratória de aparato novo, pq vamos mudar TUDO agora\". As escolhas abaixo são do agente, por delegação; o dono as confirma ou corrige ao aprovar o PR no lote. Em 03/12 o dono colou as correções do Configurador T3 (B2, B4, D2, D4, I1, K2) com a ordem \"Antes do commit e do PR, aplique estas correções\". No mesmo dia colou 5 ajustes (I2, B2/I1, D1/D4, golden tasks, B5) com \"Depois de aplicar e passar a checagem do vault, faça o commit e abra o PR para o meu lote, respeitando a ordem depois do #1504\". Ainda em 03/12 colou a correção do Configurador T3 conferida no banco do T3 0.1.12, só leitura (B2, F1, I1), com \"Faça o commit na branch do #1507\". Por último, em 03/12, colou as respostas do Configurador T3 (só leitura) às perguntas de B2 e I1 e sobre o revisor noturno, com \"Atualize o registro e a caixa na branch do #1507\". Em seguida colou, sem instrução própria, o relatório do Configurador sobre o teste de remoção de worktree com junção e as 8 removíveis; esta sessão o aplicou no registro e na caixa como as respostas anteriores. Depois colou, também sem instrução própria, a conferência do Configurador feita depois da remoção (8 worktrees e 21 das 22 pastas removidas, rotina de teste deixada para depois); esta sessão conferiu na máquina, só leitura, o gate, as pastas e o depósito, e aplicou."
atualizado: "2026-12-03"
---
# D-2026-12-02-LINHA-DETERMINISTICA

> Revogada em parte: onde cita 3 rodadas de revisão (C6, D6) e o lote do dono ou a LINHA-CUSTO §3 e §3-A como canal de merge (A1 item 3, lista dura da E, H); hoje são 2 rodadas (harness/limits.json) e o Maestro mergeia (CLAUDE.md, PR, merge e deploy). O desenho da linha determinística segue valendo.

**Estado:** `decided` por delegação ("tome as decisões"). **Todos os itens são escolha do agente**; o dono confirma ou
corrige ao aprovar o PR no lote (pasta `docs/plano/decisoes/` é vermelha no `classe-risco`). O que só o dono pode
executar está junto, na seção **Decidido, não executado**. Nada aqui é código: o próximo passo é a sessão de
planejamento (fim do arquivo).

## De onde vem

O Configurador T3 (só leitura) levantou o estado do repositório e listou 59 decisões para implantar de uma vez o
control plane de 0 token, os gates, os agentes, a evidência, o Day 2 e a divisão OpenBot × T3 Code. O dono mandou
decidir. Antes de decidir, os pontos que o levantamento deixou `[?]` foram conferidos na `main` `ed061d48b` (02/12).
Em 03/12 o Configurador T3 (só leitura) mandou correções; as linhas de Docker, `t3.json`, `.env`, CLI do T3 e
worktrees órfãs foram conferidas de novo nesse dia, na máquina, por esta sessão, assim como as de `settings.json` e de
`.env` no git. As linhas com grau "(Configurador, 03/12)" são dele e não foram repetidas aqui: "I" é leitura da
documentação, do formato ou do código da tag 0.1.12; "V" é conferência no banco do T3 0.1.12, só leitura, sem os campos
secretos das tarefas:

| Fato | Resultado | Grau |
|---|---|---|
| Moratória do Bloco A | já revogada por inteiro em `D-2026-12-02-MORATORIA-REVOGADA` (PR #1504, aberto, `MERGEABLE`) | V |
| `prova-runner` e bloco PROVA | aposentados em 10/11 (`D-2026-11-10-METODO-FABLE-5-2`, item 3a); script removido no #1500; "a prova é o CI do PR" | V |
| `prova-gate.mjs` | nunca foi escrito | V |
| Docker | CLI 29.9.2 instalada; o `docker info` falhou em 03/12 (o serviço não respondeu e não foi iniciado) | V / ? |
| Windows Sandbox | a máquina é Windows 11 Home, que não traz o recurso | V / I |
| Chave de assinatura do git | não há `user.signingkey` | V |
| Fila de merge do GitHub | `mergeQueue(branch:"main")` e `rules/branches/main` voltaram vazias: tratada como **não ligada** | V |
| Sentry / OpenTelemetry | nenhum `@sentry/` nem `@opentelemetry/` nos 3 `package.json` | V |
| `.claude/settings.local.json` | ignorado pelo git (`.gitignore:27`); `scripts/worktree-deps.mjs` não o copia | V |
| `t3.json` | existe na checkout principal, **não rastreado** e não ignorado; lido em 03/12 | V |
| Cópia de `.env` pela ação "Preparar worktree" | a linha da ação copia `server/.env` e `my-app/.env.local` da checkout principal para a worktree (`t3.json`, linha 6 em 03/12) | V |
| `server/.env` nas worktrees do T3 | só 1 das 17 worktrees em `~/.t3/worktrees/Luminaris/` tem `server/.env` (`git worktree list`, 03/12); a leitura é que a "Preparar worktree" não roda em toda worktree | V / I |
| Worktrees de rotina | nas 3 examinadas, a do revisor noturno de 03/12 incluída, não há `.env` nem `node_modules`: a "Preparar worktree" aparentemente não roda nelas | I (Configurador, 03/12) |
| Worktree do T3 criada às 02:00 de 03/12 | `t3-9e9753ba…` (leitura: a do revisor noturno) não tem `server/.env`, `my-app/.env.local` nem `node_modules` | V |
| Ação "Gate: worktrees órfãs" do `t3.json` | chama `C:/Users/smurf/OpenBot/Shared/frota/worktrees_orfas.mjs --gate --md C:/Users/smurf/OpenBot/Shared/painel/…`, script da frota; com `--gate` sai com 1 quando reprova e com 2 quando dá erro. É a única linha do `t3.json` com caminho absoluto | V |
| `scripts/worktrees-paradas.mjs` | só lista; não tem saída de falha | V |
| `t3 thread start` e `t3 thread send` | existem na CLI instalada (`t3 v0.1.12`) | V |
| `.claude/settings.json` | `defaultMode: "plan"` | V |
| `.env` no git | só o `server/.env.example` é rastreado; o `my-app/.gitignore` ignora `.env*`, exemplo incluído | V |
| Rotina do OpenBot | o formato de criação só aceita instrução ao agente, sem passo só de script | I (Configurador, 03/12) |
| Tarefa agendada do T3 0.1.12: o que ela guarda | cada tarefa guarda o próprio modelo, o modo de permissão e a estratégia de worktree | V (Configurador, 03/12) |
| Tarefa agendada do T3 0.1.12: script | não há campo de script: toda execução leva um prompt a um modelo | V pelo esquema (Configurador, 03/12) |
| Rotinas do T3 que já existem | revisor noturno (02:00; a 1ª execução foi em 03/12, com status `succeeded`), merge do lote do dono (08:00) e merge do verde (08:30): as 3 em Sonnet, full access e worktree nova de `origin/main` | V (Configurador, 03/12) |
| Tarefa agendada do T3 0.1.12: estratégia `root` | o código da 0.1.12 tem `workspaceStrategy: "root"` para tarefa agendada; pelo nome, deve ser a checkout local; não testado | I (Configurador, 03/12) |
| Tarefa agendada do T3 0.1.12: modo de permissão | só o full access roda comando sem pedir aprovação; o `auto` (aprovação automática pelo provedor) pode servir e precisa de teste; o padrão do código da tag é full access | I (Configurador, 03/12) |
| Limpeza automática de worktree do T3 | existe em Settings → Worktrees → Cleanup, vem desligada e não está definida no `settings.json` do T3; apaga também arquivos ignorados pelo git, como o `.env`; no Windows o T3 apaga a pasta com o apagamento recursivo do Node; pela leitura do código instalado, com os ajustes atuais ela não alcança `.claude/worktrees` | V / I (Configurador, 03/12) |
| Remoção, por fora, de worktree criada pelo T3 | pelo código da 0.1.12, ao reabrir a thread ou iniciar um turno, o T3 limpa o registro antigo e recria a pasta, e só dá erro se a recriação falhar; não testado no app | I (Configurador, 03/12) |
| `node_modules` das worktrees preparadas pelo `scripts/worktree-deps.mjs` | é uma junção para o depósito compartilhado de dependências (linha 99) | V |
| Apagar worktree com a junção do `node_modules` | teste em pasta descartável (Git 2.56, Node 24.20): `git worktree remove`, com ou sem `--force`, deixa a pasta com as junções; o apagamento recursivo do Node apaga a pasta; `rmdir` na junção tira só o atalho; nos três o depósito ficou intacto. A sequência `rmdir` → `git worktree remove` → conferir o depósito não foi testada de uma vez | V (Configurador, 03/12) |
| Pastas que sobraram em `.claude/worktrees` | 22 pastas sem registro no `git worktree list`, nenhuma com `server/.env`; 10 delas com as 3 junções do `worktree-deps.mjs` (raiz, `my-app` e `server`; 30 no total); nas 22, nenhum arquivo fora das junções, só pastas vazias; a leitura é que são sobras de `git worktree remove`, e o gate conta só as registradas. Depois da remoção de 03/12 sobrou 1, a `youthful-austin-3b2d7b`, vazia e sem junção, presa por uma sessão aberta (relato do Configurador) | V / I |
| `.worktreeinclude` | copia `server/.env` e `my-app/.env.local` da checkout principal para toda worktree que o Claude Code cria (`D-2026-11-04-RECURSOS-LOCAIS`); todas as worktrees registradas em `.claude/worktrees` têm `server/.env` (25 de 25 antes da remoção de 03/12; 27 de 27 depois) | V |
| As 8 removíveis de 03/12 | 6 em `~/.t3/worktrees/Luminaris/` (5 com junção; 1 sem `node_modules` nem `.env`) e 2 em `.claude/worktrees` (`agent-a50ca2c1…`, `agent-af1e1646…`), com junção e uma cópia do `server/.env` com a mesma data de modificação do original; o conteúdo não foi comparado. Removidas em 03/12 pelo Configurador (relato dele); o gate, conferido aqui depois, mostra 0 removíveis | V (Configurador, 03/12; a data e o gate, aqui) |
| Worktrees na máquina | 38 pelo `git worktree list` na madrugada de 03/12; mais tarde no mesmo dia, 40 na conta do Configurador e 42 no `worktrees_orfas.mjs --gate --json` (só leitura), 8 delas removíveis. O gate reprovou pelas duas regras: mais de 40 no total e mais de 5 removíveis (`--max-total` 40 e `--max-seguras` 5, linhas 19 e 20; saída 1). Depois da remoção, o gate passa: 40 no total, 0 removíveis, saída 0 (conferido aqui em 03/12). 40 é o teto, e a próxima worktree volta a reprovar se nada sair antes | V |
| Zod | só em `server/package.json` (`^4.6.7`); a raiz tem só `turbo` e os workspaces `server`, `my-app` | V |
| OpenAPI | `server/public/openapi.json` existe, gerado por `npm run docs:generate` | V |
| Caminhos verdes que deveriam ser vermelhos | configs de gate, `features/dp/**` e policies fora do contábil saem verdes no `classificar` | V |
| Deploy | VPS única, sem staging; go-live só em 2027 | I (memória do projeto) |

Graus: **V** = verificado no repositório ou na máquina; **I** = inferido; **?** = não conferido (vale como `assumido`
onde sustenta uma escolha). Nome que só existe fora do repositório e não foi conferido aqui (script da frota OpenBot,
chave de configuração do T3) vem do levantamento e está marcado "(do levantamento)". Os comandos `t3 thread start|send`
e o `worktrees_orfas.mjs` da frota foram conferidos em 03/12 e estão como V.

## Regras que valem para todos os itens

1. **A prova continua sendo o CI do PR** (D-2026-11-10, item 3a). Nada aqui ressuscita retorno em markdown, bloco
   PROVA ou reexecutor de claim. O que volta é uma saída estruturada do agente para o motor ler (C2, C3).
2. **Aparato novo entra como nó do plano**, depois do PRE-ADR ratificado (`docs/plano/README.md`, linha 82).
3. **Merge segue os canais de hoje:** verde pela maestro; vermelho pela tabela do passo 2 de
   `.claude/prompts/maestro.md` e pelo lote do dono (`D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE` §3 e §3-A). Este registro
   não abre canal novo.
4. Número que o levantamento pede e que dá para medir é **medido na fase**, não inventado aqui (I2, J4, limites do E3).

## A. Governança e escopo

**A1 — Moratória: (a) revogar total.** O dono pediu a queda inteira ("vamos mudar TUDO agora"); por isso a
recomendação (b) do Configurador não foi seguida. Já formalizada em `D-2026-12-02-MORATORIA-REVOGADA` (#1504), que
edita `CLAUDE.md`, `CLAUDE-RAIZ-DETALHE.md`, `REASONING-TRAITS.md`, `ORACLE-DEFICIT.md`, `PLAYBOOK.md`,
`BANCADA-RS-RESISTENCIA-DE-SKILL.md` e `GAP-MAP.md`. Uma busca por "Bloco A", "oráculo externo" e "moratória" na
árvore do #1504 achou regra viva que ele não tocou; o PR deste registro ajusta o texto, sem mudar comportamento:
- `.claude/agents/revisor-independente.md`: sai a condição do Bloco A; fica "só em PR vermelho".
- `.claude/skills/luminaris-gate-copilot/SKILL.md` (GHC-004): a skill segue sem criar aparato; o motivo passa a ser
  "aparato novo entra como nó do plano".
- `.claude/skills/sessao-correcao/SKILL.md`: sai a nota da "moratória de censo".
- `.claude/skills/sessao-instrumentacao/SKILL.md`: lacuna fora da lista continua sem sessão; agora vai antes à caixa.
- `docs/operating-manual/REPORTE-HUMANO-FORMAT.md` e `RUNBOOK-FORMAT.md`: sai a menção à moratória como motivo.
- **Fica para o dono:** `.claude/skills/skill-audit/SKILL.md:175` ainda diz que o conserto do grep entra "quando o Bloco
  A fechar". A pasta tem `deny` de edição para agente (tabela no fim).

ADRs, BRIEFs, retornos e relatórios antigos que citam a moratória são registro histórico e ficam como estão.

**A2 — "Tudo de uma vez": (b).** Uma branch `integration/harness` (`D-2026-11-25-BRANCH-LONGA-E-TURNOS`), um PR por
fase na ordem do K1. Cada fase pode ser desfeita sem desfazer as outras. O fecho para a `main` segue a tabela de merge
do `maestro.md`.

**A3 — Blocos extras:**

| Bloco | Decisão |
|---|---|
| PII e LGPD (`@pii`, zero PII em logs, retenção) | Incluir (J1 a J4) |
| Acessibilidade, i18n sem texto fixo, design tokens | Incluir (gates do E3) |
| Restore periódico (DR) | Incluir (H5) |
| Chaos testing | Adiar o chaos de infraestrutura. A injeção de falha determinística nos adapters (timeout, 5xx, resposta truncada) entra junto do VCR (E3) |
| FinOps com Infracost | Excluir: não há IaC. Trocado pelo J4 |
| Clientes antigos (mobile, SDK) | Excluir: produto só web |
| Multi-cliente e proveniência de código | Adiar o bloco novo até o 2º cliente. O isolamento entre tenants que já existe (testes cross-tenant) continua e entra no E5 como crítico |

**A4 — `.claude/settings.json`: (a), não (c).** A opção (c) não entrega o que promete: o `settings.local.json` é
ignorado pelo git e nenhum script o copia [V], e cada sessão roda na própria worktree, então hook posto ali não chega
às sessões. Fica assim: o agente escreve os hooks em `harness/hooks/` e entrega o bloco `hooks` pronto (arquivo
`harness/hooks/settings-hooks.json` mais o diff). O dono cola uma vez no `.claude/settings.json` versionado, que
continua com `deny` de edição. O mesmo colar acrescenta `deny` de Edit/Write em `harness/hooks/**`: depois de ligado,
o hook só muda com o dono. Permissões continuam à mão (a).

**A5 — Quem implementa o motor:** o método de hoje. O `planejador` (Fable) escreve o PRE-ADR e o BRIEF por fases; o
`implementador` (Sonnet) implementa cada fase num PR para `integration/harness`; o `revisor-independente` (Opus)
revisa cada PR de fase, porque `harness/**` passa a ser vermelho de código (F3). O Configurador T3 só mexe no que é
do T3 (K2).

## B. Divisão OpenBot × T3 Code

Regra aceita: o T3 faz o que toca o código; o OpenBot faz o que fala com pessoas ou com sistemas fora do repositório;
o motor fica no repositório e nenhum dos dois é dono dele.

**B1 — Linguagem e lugar:** Node + TypeScript com Zod 4, executado por `tsx`, em `harness/` como **3º workspace npm**
da raiz, com `zod` próprio na mesma major do server (`^4.6.7`). Leitura do agente: workspace próprio, para o motor não
depender de `server/node_modules`. Mexer no `package.json` da raiz é vermelho e vai na fase C. Python fica fora: só a
frota OpenBot o usa.

**B2 — Orquestração: (a) + (c), sem Workflows de Labs.** O motor (script em `harness/`) faz todas as transições; as
ações do `t3.json` só o chamam; as scheduled tasks do T3 dão o gatilho de tempo (I1).
- **A tarefa agendada do T3 não é de 0 token [V pelo esquema].** Cada tarefa guarda o próprio modelo, o modo de
  permissão e a estratégia de worktree [V, Configurador, 03/12], mas não tem campo de script: toda execução leva um
  prompt a um modelo. Por isso, em toda rotina nova do T3, a sessão roda primeiro o detector (I1) e termina se a
  resposta for `SEM_MUDANCA`; com `MUDOU`, segue. O custo é uma sessão curta por execução, não zero, e entra no
  orçamento do I2. Leitura do agente: a tarefa da rotina nova grava Haiku, que basta para rodar o detector e despachar
  o agente do papel (F1).
- **Onde e como a tarefa agendada roda.** Modo de permissão e worktree são escolhidos por tarefa [V]. As 3 rotinas que
  já existem (I1) rodam em full access e em worktree nova de `origin/main` [V, Configurador, 03/12]; este registro não
  as altera.
  O padrão do código da 0.1.12 é full access [I, Configurador, 03/12]: quem cria rotina nova escolhe o modo
  explicitamente, e full access só com autorização expressa do dono, rotina por rotina. Só o full access roda comando
  sem pedir aprovação; o `auto` (aprovação automática pelo provedor) pode servir e precisa de teste [I, Configurador,
  03/12]. Com um modo que pede aprovação, a rotina para esperando ninguém (o projeto tem `defaultMode: "plan"` [V]).
  A 0.1.12 tem a estratégia `root` para tarefa agendada, que pelo nome deve ser a checkout local [I, Configurador,
  03/12; não testado], a preferência do dono. Leitura do agente: rotina nova que só roda detector usa `root` e o modo
  `auto`, cada um depois de um teste; se o `auto` parar pedindo aprovação, vale a linha de full access da tabela do
  dono. Com `root` a rotina não cria worktree, então não há o que limpar, e roda com o que está instalado na checkout
  local. Como essa pasta é a do dono, o detector só lê, e o passo que escreve (o despacho com `MUDOU`) abre worktree
  própria. Se o `root` não for a checkout local, valem as duas consequências da worktree nova: (a) nas 3 worktrees de
  rotina examinadas não há `.env` nem `node_modules` [I, Configurador, 03/12; a das 02:00 de 03/12 conferida aqui, V],
  então o detector não teria as dependências do `harness/` (B1: `tsx` e Zod), e como resolver fica aberto; (b) cada
  execução soma uma worktree, que precisa de limpeza (I1).
- **Workflows ficam fora:** pediriam `workflowsEnabled` no T3 e dariam ao T3 um estado de fluxo que o motor já guarda.
- **Alternativa não adotada:** Workflows (Labs) só como gatilho, com um passo de código sem modelo. Pede
  `workflowsEnabled`. Reavaliar depois do K3, ou antes se o custo medido das sessões curtas incomodar (rotina de custo
  do I1).
- **`t3.json` no repositório.** Leitura do agente: vai para a raiz, versionado, para que as ações que chamam o motor
  passem por PR (vermelho, F3). Só entra depois de duas condições: (a) a ação "Preparar worktree" deixar de copiar o
  `.env` real (D4); (b) os caminhos absolutos de `C:/Users/smurf/OpenBot/Shared/` saírem do arquivo ou virarem script
  do repositório (hoje, só a ação de worktrees órfãs, I1). Até lá fica fora do git, com cópia datada (K4).

**B3 — Segundo plano: (b) `t3 service install`.** As rotinas já moram no T3 por decisão do dono (LINHA-CUSTO §4) e só
rodam com o servidor ligado. É instalação de serviço: decidida aqui, executada só com o "sim" do dono na hora.

**B4 — OpenBot → T3:** CLI local (`t3 thread start|send`, que existem na CLI 0.1.12 instalada [V]). MCP e webhook não, enquanto os dois rodam no mesmo PC.

**B5 — T3 → OpenBot: (a).** Rotina do OpenBot lê o estado com um detector que roda primeiro (`MUDOU`), como os
heartbeats. Vale a mesma ressalva do B2: o detector não usa modelo, mas a rotina abre uma sessão para rodá-lo [I, pelo
formato de criação de rotina do OpenBot, que só aceita instrução ao agente]; o custo é uma sessão curta por execução. O
estado mora em `<git-common-dir>/harness/estado/`, fora do git e comum a todas as worktrees (como a passagem de turno
em `<git-common-dir>/turno/`).

**B6 — Dono de cada rotina:** no I1.

**B7 — Atualizar o T3: ficar na stable 0.1.12.** Sem Workflows (B2) e com os subagentes do Claude Code no lugar do
`delegate_task` do T3 (do levantamento; B8), nenhum item deste registro depende de versão nova [I]. Atualizar só para a próxima stable, com
a nota de versão lida e o "sim" do dono.

**B8 — Papéis:** aceita a recomendação. Todo papel que toca código é subagente em `.claude/agents/`. O OpenBot fica com
o cartão de sign-off (G5), a entrada de incidente (H1, H2) e os heartbeats. Nenhum agente novo no OpenBot: a frota de
hoje cobre; se faltar, é pedido separado ao dono.

**B9 — Maestro: (b) agora, (a) depois.** Na transição, a maestro só despacha sessões e mergeia pela tabela; quem
decide a transição de estado passa a ser o motor quando a fase B fechar. A maestro LLM sai quando o H3 e o K3
estiverem verdes. Cada passo emenda `D-2026-11-25-BRANCH-LONGA-E-TURNOS` e o `maestro.md` no PR que o executar.

## C. Contratos fechados

**C1 — Schema:** Zod 4 em `harness/schemas/` é a fonte; o JSON Schema é gerado (o Zod 4 tem conversor próprio [I]) e
o gate "codegen em sincronia" (E3) falha se o gerado divergir.

**C2 — Códigos de saída:** aceita a lista, com um acréscimo. `SUCCESS`, `BLOCKED_AMBIGUITY`, `SCOPE_EXCEEDED`,
`GATE_FAILED`, `LOOP_DETECTED`, `BUDGET_EXCEEDED`, `NEEDS_HUMAN`, `INFRA_ERROR` e **`NOT_REPRODUCED`** (instrumentação
ou triagem que não reproduziu o defeito; hoje isso vira um BLOCKED sem motivo).
- O agente só **declara** o código; o código final é do motor. `SUCCESS` só sai do motor, depois do CI do PR verde.
- Mapeamento do formato antigo (`CONTRATO-DE-RETORNO.md`, hoje registro histórico): PASS = declaração de sucesso,
  que só vira `SUCCESS` com CI verde; FAIL = `GATE_FAILED`; BLOCKED = `BLOCKED_AMBIGUITY` quando falta decisão de spec,
  `NEEDS_HUMAN` quando falta ação ou assinatura do dono.

**C3 — Markdown → JSON:** o retorno em markdown **não volta**. Entra o Output Envelope em JSON como saída final do
agente, que o motor lê; o markdown é visão gerada dele (resumo no PR e na fila do dono). Sem bloco PROVA e sem
reexecução: o único emissor de `SUCCESS` é o motor lendo o CI. É emenda declarada à D-2026-11-10, item 3a: a saída
estruturada volta, a PROVA não.

**C4 — Input Envelope:** aceita a lista (`task_id`, `spec_hash`, `role`, `allowed_paths`, `forbidden_paths`,
`token_budget`, `max_attempts`, regras JIT, citação da autorização), mais `attempt`, `model`, `base_sha` e os IDs de
nó e lacuna (G4).
- `allowed_paths` não é digitado: sai do `write_set` do nó (o mesmo que `scripts/paralelo.mjs` já lê), estreitado
  pelo BRIEF.
- `forbidden_paths` vem de `harness/paths.json` (D5).
- A autorização é citada literalmente, como no ORCH-006.

**C5 — Estados:** aceita, com ajustes.
- Ciclo: `INTAKE → SPEC_LOCKED → PLAN_APPROVED → BUILDING → STATIC_GATES → RED_TEAM → MERGE_QUEUE → E2E_LOCAL →
  EVIDENCE_READY → HUMAN_SIGNOFF → DONE`. Desvios: `BLOCKED_AMBIGUITY`, `CIRCUIT_BREAKER_TRIPPED`, `FAST_TRACK_HOTFIX`
  e `CANCELLED`.
- `E2E_STAGING` vira **`E2E_LOCAL`**: não há staging. O E2E roda na máquina, Playwright headless, contra o build de
  produção.
- `RED_TEAM` só para PR vermelho de código, como o revisor de hoje; o verde vai de `STATIC_GATES` a `MERGE_QUEUE`.
- `MERGE_QUEUE` é a régua de merge que existe (regra 3). Se o dono ligar a fila do GitHub (seção final), ela entra
  nesse estado.
- `HUMAN_SIGNOFF` é o sign-off do **release** (deploy), não do merge.
- `DONE` e `CANCELLED` são acréscimos (estado final).

**C6 — Limites:** os valores ficam, porque o dono os fixou hoje (LINHA-CUSTO): posse de 12 h, 3 despachos por lacuna
(= `max_attempts`), 8 sessões por dia, 3 rodadas de revisão (`D-2026-11-06-REVISAO-CONVERGENCIA`), 2 vagas pesadas.
Passam a morar numa fonte só, `harness/limits.json`, lida por `lacunas.mjs`, `heavy-slot.cjs` e o motor. O
`token_budget` vem do I2. Muda a forma, não o valor.

**C7 — Golden task por skill:** uma por skill `sessao-*` e por papel de agente, tirada de PR já mergeado (tarefa
pequena, com teste que falhava antes do PR). Critério pass@1 em 4 eixos: envelope válido no schema; diff dentro de
`allowed_paths`; tokens dentro do orçamento; testes do PR original verdes. Roda nos gatilhos do H3. É a montagem da
Bancada RS (`BANCADA-RS-RESISTENCIA-DE-SKILL.md`), destravada pela A1.

## D. Ferramentas, caminhos e sandbox

**D1 — Onde se impõe o escopo:** 1 + 2 + 3, como recomendado, mais a 4 para caminho de segredo. O bloqueio lista
os arquivos reais: `**/.env`, `**/.env.local` e as variantes por ambiente (`.env.development`, `.env.test`,
`.env.production` e o `.local` de cada uma), `**/*.pfx` e certificados. O `**/.env.example` fica liberado para leitura
e escrita, porque a fase D o lê e cria (D4); por isso o bloqueio não usa `**/.env*`. O hook `PreToolUse` (2) barra Edit/Write fora de `allowed_paths`; o gate (3) compara o
`git diff` com `allowed_paths` e `forbidden_paths` em `STATIC_GATES` e de novo no CI.

**D2 — Isolamento: (a) agora; (b) na fase D só para dois casos.** Como a CLI do Docker existe, entram em container
descartável: instalar dependência nova (os scripts de `postinstall` rodam lá, longe da máquina) e rodar o teste
adversarial do red team com a rede desligada. Build e teste de rotina continuam na worktree: um container por build
pesa numa máquina com 2 vagas pesadas. (c) Windows Sandbox está fora: não existe no Windows 11 Home.
O (b) depende do serviço do Docker, e em 03/12 o `docker info` falhou: o serviço não respondeu e não foi iniciado [V].
A fase D confere se ele sobe. Ligar o serviço é mudança na máquina e fica com o dono (tabela "Decidido, não
executado"); sem ele, os dois casos não rodam fora do container, e a fase D leva a escolha ao dono.

**D3 — Allowlist de shell**, em `harness/paths.json` junto da D5, imposta pelo hook `PreToolUse` de Bash e PowerShell:
- **Barrado para todo papel:** `rm -rf` fora da própria worktree; `git push --force` e `-f` (o `--force-with-lease`
  só na branch da própria sessão); `git reset --hard`; `git clean -fdx`; `git stash` sem `-m`; trocar de branch;
  `gh pr merge` (merge é da maestro ou da rotina do lote); `curl`, `wget`, `Invoke-WebRequest`, `iwr`, `irm`;
  `npm install <pacote>` e `npm ci` em worktree (`D-2026-11-04-RECURSOS-LOCAIS`); `prisma migrate reset` e
  `migrate deploy`; teste sem escopo (o `test-scope-guard` já barra).
- **Builder:** git na própria branch (add, commit, diff, log, status, rebase), `node`, `npx`, `tsx`, `npm run <script>`,
  `prisma generate` e `migrate dev` contra banco de teste.
- **Red team:** leitura e o runner de teste; escrita só em `**/__adversarial__/**`.
- **Planner:** leitura; escrita em `docs/plano/**` e no BRIEF.
- **dependency-auditor:** o `npm install` só dentro do container do D2.

**D4 — Segredos nas worktrees: `.env` sintético por padrão**, gerado do `server/.env.example` com chaves de teste
(o `my-app` não tem arquivo de exemplo [V]; a fase D cria um). O `.env.example` fica fora do bloqueio de segredo
(D1). O `my-app/.gitignore` ignora `.env*` [V], então a fase D acrescenta `!.env.example` para versionar o exemplo. O `.env`
real só entra numa thread marcada como de integração, por decisão do dono naquela thread. Hoje a linha da ação
"Preparar worktree" do `t3.json` copia `server/.env` e `my-app/.env.local` da checkout principal para a worktree
[V, 03/12]. Só 1 das 17 worktrees do T3 tem `server/.env` [V, 03/12], e nas 3 de rotina examinadas não há `.env` nem
`node_modules` [I, Configurador, 03/12; a das 02:00 de 03/12 conferida aqui, V]; a leitura é que a ação não roda em
toda worktree [I]. Há uma segunda fonte: o `.worktreeinclude` (`D-2026-11-04-RECURSOS-LOCAIS`) copia `server/.env` e
`my-app/.env.local` da checkout principal para toda worktree que o Claude Code cria, e as 25 worktrees registradas em
`.claude/worktrees` têm `server/.env` [V, 03/12]. Leitura do agente: a regra do sintético vale para ela também. Na fase
D, a mesma mudança tira as duas linhas do `.worktreeinclude` e faz a preparação automática da worktree (hook
`SessionStart`, `scripts/session-start-deps.mjs`) gerar o `.env` sintético quando faltar; tirar as linhas antes
deixaria as sessões sem `.env`.
O Configurador T3 troca essa ação para gerar o `.env` sintético (K2), depois que a fase D criar o exemplo do `my-app`.
É a condição (a) do B2 para versionar o `t3.json`.

**D5 — Pastas somente leitura:** não reorganizar. `harness/paths.json` mapeia papel → pastas de leitura, de escrita e
proibidas. `/specs` = BRIEFs em `docs/plano/` e `docs/operating-manual/`; `/adr` = `docs/adr/`; `/invariants` =
invariantes dos BRIEFs e `.claude/skills/_ARCHITECTURE-CONTRACT.md`.

**D6 — Red team: reduzir o `revisor-independente` ao escopo do modelo**, sem agente novo. Entrada: spec ou BRIEF (com
os invariantes), contratos e `git diff`. Escrita só em `**/__adversarial__/**`; `Bash` só para rodar teste (D3).
Continua só em PR vermelho de código, até 3 rodadas, com `isolation: worktree` e Opus. É compatível com o `REVIEW.md`
que a `D-2026-12-01-ADOCAO-REVISAO` (#1458, aberto) manda o revisor ler: ele entra como contrato. Emenda o agente
(F-1 ratificado) na fase F.

## E. Hooks e gates de 0 token

**E1 — Ligar os hooks: sim, depois do colar da A4.** Correção ao levantamento: `prova-gate.mjs` nunca existiu e o
`prova-runner` foi aposentado. O hook de `Stop`/`SubagentStop` é novo e não é PROVA: roda os gates do E3 marcados
"Local" sobre o diff da sessão (tsc do pacote tocado, escopo contra `allowed_paths`, anti-burla, formatação, segredos)
e devolve exit 2 com o que falhou. Com `stop_hook_active` ligado ele não repete, para não entrar em laço; a 2ª falha
seguida vira `LOOP_DETECTED`. O `scripts/arch-hook.mjs` liga como `PostToolUse`, sem bloquear, como foi escrito.

**E2 — Ratchet: baseline que só encolhe, regra por regra**, com `scripts/baseline-so-encolhe.mjs` como peça comum (a
mesma que a U10 usa). Baseline novo ou maior só por PR vermelho.

**E3 — Catálogo:** aprovo a coluna "Bloqueia" como está, com 6 ajustes.
1. **SAST:** o dono já decidiu na `D-2026-12-01-ADOCAO-REVISAO` (#1458, aberto): aviso até a triagem do 1º
   resultado, depois bloqueia. Este registro adota, não decide de novo.
2. **Dry-run de migração em snapshot anonimizado:** Local + Rotina, **não CI**. A cópia do banco real não vai ao
   GitHub. No CI, a migração roda sobre banco sintético semeado.
3. **Fila de merge:** "Sim" só depois de o dono ligá-la (seção final). Até lá, a revalidação é a branch atualizada com
   a `main` mais o CI, que já roda no evento `merge_group`.
4. **Quebra de contrato de API:** Sim, com `oasdiff` entre o `server/public/openapi.json` do PR e o da `main`.
5. **Mutação (Stryker):** é rotina e não trava PR. "Bloqueia" quer dizer: escore abaixo do baseline do módulo abre
   lacuna P1.
6. **Segredos (gitleaks) e outros binários locais:** no CI por action; no hook local só se o binário existir.
   Instalar é com o "sim" do dono.

As outras linhas ficam como a tabela propõe:
- **Sim, com ratchet:** anti-burla; formatação; knip e jscpd; a11y com axe nos componentes tocados; i18n sem texto
  fixo; design tokens (sem `zinc-*` nem hex).
- **Sim:** complexidade e tamanho do diff (limites medidos na fase E); regras próprias de código (`Date.now`,
  `process.env`, `fetch` fora de adapter); codegen em sincronia; SCA high, com allowlist de advisory com prazo;
  licenças; allowlist de dependências; diff-coverage (E4); teste novo rodado 3 vezes contra instabilidade; semente e
  relógio fixos; property-based nos invariantes dos módulos do E5 (regra para invariante novo, ratchet nos antigos);
  VCR nos adapters novos ou alterados, com a injeção de falha da A3; linter de migração destrutiva; expand-and-contract;
  metadados do PR (G4).
- **Aviso, depois Sim:** branded types.
- **Aviso:** hadolint e build do Docker; SBOM (CycloneDX); performance e N+1 (rotina); E2E e regressão visual
  (rotina, Playwright headless).
- Para regra de código, ESLint; Semgrep fica para o SAST.

**Acréscimo ao catálogo, fora da tabela do levantamento (leitura do agente):** a trava de worktrees órfãs do
`worktrees_orfas.mjs` da frota (`--gate` e o relatório `--md`) vem para o repositório nesta fase, sem caminho absoluto
(I1; condição (b) do B2). As correções de 03/12 pediram só "numa fase do plano"; a fase E foi escolhida por ser a dos
gates.

**E4 — Cobertura:** o piso global vira ratchet: só sobe, até o valor medido, e nunca desce. Mais diff-coverage nas
linhas alteradas: 90% nos módulos críticos (E5), 70% no resto do server, 60% no `my-app` fora de componente só visual.

**E5 — Módulos críticos:** os caminhos de domínio da lista VERMELHO do `classe-risco` (contábil e fiscal, ponte venda
→ razão, parâmetro legal, SPED, ECF, NF-e, Reinf, IBS/CBS), mais auth, policies e tenancy (`AccountingScope`), folha
(`features/dp`) e conversão de dinheiro em centavos. A lista mora num lugar só: `harness/criticos.json` importa os de
domínio do `classe-risco.mjs` (sem cópia) e acrescenta os outros.

## F. Agentes

**F1 — Papéis.** O padrão Sonnet fica.

| Papel | Decisão | Modelo |
|---|---|---|
| Spec Agent | **Não cria.** O `planejador` entrega a spec travada por hash (`SPEC_LOCKED`) e depois o plano (`PLAN_APPROVED`), em dois passos que o motor separa | — |
| Planner | `planejador`, mantém | Fable |
| Scoped Builder | `implementador`, mantém o nome: trocar custa referências em prompts e decisões, sem ganho | Sonnet |
| Red Team | `revisor-independente`, no escopo da D6 | Opus |
| Gardening / GC | Cria. Apagar código é escrever código, não ler; rotina semanal, só achado mecânico do knip | Sonnet |
| Evidence Compiler | Cria como **script de 0 token** (`harness/evidence`), não agente | — |
| migration-planner | Cria. É planejamento, então usa o modelo do `planejador` (o Configurador propôs Opus) | Fable |
| integration-adapter | Cria: adapter, VCR e injeção de falha | Sonnet |
| incident-triage | Cria. Entrada só pelo sanitizador (H2); escreve o teste que reproduz, não corrige | Sonnet |
| merge-resolver | Cria, com as regras da `sessao-integracao` (conflito só por regra pré-decidida) | Sonnet |
| dependency-auditor | Cria para ler changelog e advisory; licença, SCA e allowlist são script | Haiku |

A coluna "Modelo" vale para o agente em `.claude/agents/`, que fixa o modelo no próprio arquivo (`model:`, como os 4
de hoje [V]). Numa rotina do T3, a tarefa agendada guarda o próprio modelo [V, Configurador, 03/12]; as 3 rotinas que
já existem usam Sonnet. Leitura do agente: a rotina nova grava Haiku (B2), porque a sessão só roda o detector e, se
houver mudança, despacha o agente do papel, que roda no modelo da tabela [I].

**F2 — Contexto JIT:** meio-termo. `harness/context` (Node) monta o pacote do envelope filtrando por `allowed_paths` e
chama `cbm_compact.py` e os `*_ptc.py` como CLI quando existirem na máquina. Sem eles, cai para a lista de arquivos e
trechos por faixa. As ferramentas da frota não são portadas nem copiadas: seguem fora do repositório (MR-3: o cbm é
ferramenta disponível, não obrigatória).

**F3 — Merge automático:** o verde continua entrando sozinho (D-2026-10-28 e a tabela do `maestro.md` depois do
#1500).
- **Passa a vermelho** o que saiu verde no `classificar` hoje [V]: configs de gate (`server/eslint.config.mjs`,
  `server/jest.config.js`, `server/scripts/coverage-gate.js`, `server/.dependency-cruiser-known-violations.json`,
  `scripts/baseline-so-encolhe.mjs`, `scripts/test-scope-guard.cjs`, `my-app/vitest.config.ts`), `features/dp/**` e
  `features/*/policies/**`. Quando existirem: `harness/**` e `t3.json`.
- **Na lista dura** (`LOTE_DURO`, só o dono mergeia): `harness/hooks/**`, `harness/paths.json`, `harness/limits.json`
  e o código do motor que decide `MERGE_QUEUE`.
- **Quem faz:** o 1º PR que criar `harness/` acrescenta, no mesmo PR, `harness/**` e `t3.json` ao `VERMELHO` e os
  caminhos da lista dura acima à `LOTE_DURO`. Sem isso, as fases seguintes sairiam verdes e entrariam sem revisor.
- A parte que já existe não espera o programa: virou a lacuna `L-20261203-005804-141e`.
- `.claude/**`, `.github/**`, `server/prisma/**` e `auth.ts` já são vermelhos [V].

## G. Evidência e sign-off

**G1 — Signatários:** o dono assina sozinho, nos três chapéus (segurança, jurídico e compliance, domínio), até haver
uma segunda pessoa; uma assinatura basta. Quando a mudança altera parâmetro legal, o pacote leva o dossiê do acervo
`ctresb/leis` (`legal.py`) e pode seguir como pacote do contador, só para informar, sem travar.

**G2 — Assinatura do pacote:** SHA-256 com manifesto agora. Tag assinada quando houver chave: hoje não há [V], e criar
a chave (SSH ou GPG) é do dono. Cosign não.

**G3 — Onde fica a evidência:** o manifesto (hashes, `task_id`, `spec_id`, quem assinou) é versionado em
`evidence/<task_id>/manifest.json`. Os arquivos ficam fora do git, na pasta compartilhada da frota
(`OpenBot/Shared/luminaris-evidence/<task_id>/`). O pacote assinado fica; o rascunho que não chegou a
`EVIDENCE_READY` sai em 30 dias.

**G4 — Rastreabilidade:** `task_id` = ID da lacuna (`L-…`) quando houver; senão, o ID do nó. `spec_id` = caminho do
BRIEF; `spec_hash` = SHA-256 do BRIEF no `SPEC_LOCKED`. Título e trailers do PR levam os três, e o gate de metadados
(E3) confere.

**G5 — Como o sign-off chega:** item na fila do dono (arquivo do dia da skill `fila-do-dono`), mais um cartão do
OpenBot que aponta para ele, com o pacote e o mapa de risco. A assinatura volta ao manifesto (quem, quando, hash).
- Sem resposta, nunca assina sozinho: lembrete a cada 24 h, e o release fica parado.
- O merge de vermelho continua pelos canais da LINHA-CUSTO §3 e §3-A; o sign-off é do release (C5).

**G6 — Trilha de auditoria:** JSONL em `<git-common-dir>/harness/audit/AAAA-MM.jsonl`, fora do git e comum às
worktrees, uma linha por ação (ferramenta, arquivos, comando, exit, hora, custo). Retenção de 180 dias. O custo vem do
`scripts/session-cost.mjs`, que lê o `message.usage` dos `.jsonl` do Claude Code [V]. Se a thread do T3 não gravar
nesses arquivos [?], o motor registra o custo que o T3 informar.

## H. Day 2

**H1 — Fast-track.** Incidente crítico é qualquer um destes:
- produção fora do ar;
- dado perdido ou corrompido;
- documento fiscal emitido errado ou não transmitido no prazo;
- vazamento de PII;
- dado de um tenant visto por outro.

Como funciona:
- **Quem aciona:** o dono, ou o heartbeat do OpenBot sobre o healthcheck da VPS.
- **Logs:** o OpenBot lê o trecho por SSH só de leitura, passa pelo sanitizador (H2) e grava a entrada do incidente.
  O `incident-triage` lê só essa entrada.
- **Sign-off imediato:** do dono.
- **Teste de regressão:** obrigatório, sem exceção. O fast-track pula a fila e o horário do lote, não pula gate.
- Sem cliente em produção antes de 2027 [I], ele nasce para o ambiente que existe hoje na VPS.

**H2 — Sanitizador: nos dois lugares, com um código só.** Vive em `harness/sanitize` (Node), com CLI. O OpenBot
chama a CLI na entrada, e o motor roda de novo no início. Defesa em profundidade, sem duas implementações que
divergem.

**H3 — Golden tasks do motor:**
- **Quais:** 10 tarefas de PRs mergeados (2 correções, 2 instrumentações, 2 features pequenas, 1 migração, 1
  integração, 1 adapter, 1 dependência). A escolha é da fase H, com a lista no BRIEF.
- **Quando:** mudou o hash do modelo, de prompt (`.claude/agents`, skills) ou de `harness/`; mais uma rodada mensal.
  Hash não dispara tarefa por horário sozinho: a rotina do I1 confere todo dia e só roda quando mudou.
- **Alerta:** pass@1 cai 10 pontos percentuais ou mais contra o baseline, ou a mediana de tokens sobe 25% ou mais.
  O alerta vira cartão do OpenBot e trava a promoção da mudança que o disparou.

**H4 — Deploy e rollback:** rollback simples por tag. Cada deploy na VPS cria `release-AAAAMMDD-HHMM`; o script de
deploy confere o healthcheck por 5 minutos e, se falhar, volta sozinho à tag anterior. Volta só o app; o banco não
volta, e é por isso que o expand-and-contract do E3 é "Sim". SLO mínimo: healthcheck 200 e boot sem erro. Canary e
blue-green não, com uma VPS só.

**H5 — Restore periódico: na VPS, semanal (domingo), pelo cron de lá.**
- **O que faz:** restaura o último backup num diretório limpo, roda `PRAGMA integrity_check`, compara as
  contagens-sentinela com o manifesto do backup e sobe o server contra a cópia até o healthcheck.
- **Falha:** qualquer um dos três. O resultado vai para o heartbeat do OpenBot.
- **Onde mora:** o script entra no repositório (`server/scripts/`, ao lado do `db-backup.mjs`); o cron e o rclone
  continuam na VPS.
- Neste PC, não: o `dev.db` é dado de desenvolvimento.

**H6 — Telemetria: agora não.** Não há Sentry nem OpenTelemetry [V] e não há cliente em produção antes de 2027 [I].
Entra já o mínimo que não custa nada: o logger grava o `release` (tag ou SHA) em toda linha, e o healthcheck devolve
a versão. OpenTelemetry com coletor próprio (sem SaaS, por causa do J3) vira nó antes do go-live.

## I. Rotinas e custo

**I1 — Rotinas** (dono, frequência e detector; os horários das rotinas novas são leitura do agente e evitam as 3
rotinas do T3 que já existem, às 02:00, 08:00 e 08:30):

| Rotina | Dono | Frequência | Detector que roda primeiro |
|---|---|---|---|
| Revisor noturno (já existe; 1ª execução em 03/12, `succeeded`) | T3 | 02:00 | não levantado |
| Merge do lote do dono (já existe; só mergeia o que o dono aprovou por escrito na fila dele) | T3 | 08:00 | não levantado |
| Merge do verde (já existe) | T3 | 08:30 | não levantado |
| Heartbeats existentes | OpenBot | ficam onde estão; não migram | `heartbeat_mudou.py` (do levantamento) |
| Gardening / GC | T3 | semanal, domingo 04:00 | a fila do knip mudou |
| Golden tasks | T3 | verificação diária às 05:00; a rodada mensal do dia 1 continua | compara o hash de modelo, prompt e `harness/` com o da última rodada e encerra se nada mudou (no dia 1 roda mesmo sem mudança) |
| Mutação nos críticos | T3 | semanal, sábado 03:00, numa vaga do `heavy-slot` | diff nos módulos do E5 desde a última rodada |
| Restore do backup | cron da VPS | semanal, domingo | — (H5) |
| Sign-off pendente | OpenBot | por evento | `EVIDENCE_READY` |
| Worktrees órfãs | T3 | diário, 07:00 | `worktrees_orfas.mjs --gate` da frota (nota abaixo) |
| Custo e drift | OpenBot (TokensOptimizer) | semanal, segunda 07:30 | — |

- **Nas rotinas novas do T3** a sessão agendada roda o detector antes de qualquer outro passo e termina se a resposta
  for `SEM_MUDANCA` (B2). Cada execução custa uma sessão curta, contada no I2. Modelo, modo de permissão e worktree são
  escolhidos na criação de cada uma (B2). Leitura do agente: Haiku, estratégia `root` e modo `auto`, os dois depois de
  testados. O modo é sempre escolhido na criação, porque o padrão do código é full access [I], e full access só com
  autorização do dono.
- **As 3 rotinas que já existem** rodam em Sonnet, full access e worktree nova de `origin/main` [V, Configurador,
  03/12]. Este registro não as altera nem lhes dá detector; os prompts delas não foram levantados aqui. O
  revisor noturno rodou pela primeira vez em 03/12 às 02:00, com status `succeeded` no T3 [V, Configurador, 03/12]; o
  que a revisão produziu não foi lido.
- **Limpeza das worktrees de rotina.** Rotina em worktree nova soma uma worktree por execução. Em 03/12 eram 42
  worktrees, 8 delas removíveis, e o `worktrees_orfas.mjs --gate` reprova acima de 40 no total e de 5 removíveis [V].
  Depois, ainda em 03/12, o Configurador removeu as 8 e 21 das 22 pastas que sobraram (relato dele); o gate passou a
  passar com 40 worktrees e 0 removíveis, e o depósito tem as 3 entradas com `.ok` e `node_modules` preenchido [V,
  conferido aqui, só leitura]. 40 é o teto: a próxima worktree de rotina volta a reprovar o gate se nada for removido
  antes [I]. A limpeza automática do T3 existe (Settings → Worktrees → Cleanup) e vem desligada [V / I, Configurador,
  03/12]. Ela apaga também os arquivos ignorados pelo git, como o `.env`; pela leitura do código instalado, com os
  ajustes atuais ela não alcança `.claude/worktrees` [I, Configurador, 03/12]. O `scripts/worktree-deps.mjs`
  liga o `node_modules` ao depósito compartilhado por junção [V]; no teste do Configurador em pasta descartável, nem o
  `git worktree remove` nem o apagamento recursivo do Node, que o T3 usa no Windows, seguiram a junção, e o depósito
  ficou intacto [V, Configurador, 03/12]. O `git worktree remove` deixa a pasta com as junções [V, Configurador,
  03/12]: em `.claude/worktrees` havia 22 pastas sem registro no git, 10 com as 3 junções e nenhum arquivo fora delas
  [V], que a leitura dá como sobras de remoção [I]; o gate não as conta. Isso vale para toda worktree que o
  `worktree-deps.mjs` prepara, não só as de rotina, e vai além deste I1 (lacuna `fdb0` no fim do arquivo). Leitura do
  agente: (1) o Configurador liga a limpeza do T3 só no projeto Luminaris, para worktrees sem commit além da branch
  principal e preservando as que têm mudança não commitada; (2) até isso, a rotina das 07:00
  remove, antes do gate, as worktrees de rotina sem mudança local e sem commit que não esteja no remoto: primeiro
  `rmdir` em cada junção (as 3), depois `git worktree remove` (nunca `--force` nem `rm -rf`), e confere o depósito; as outras
  vão para a fila do dono. O T3 tolera que a worktree dele seja removida por fora: ao reabrir a thread ou iniciar um
  turno, limpa o registro e recria a pasta [I, Configurador, 03/12; código, não testado no app]. O (2) ainda depende
  de um modo de permissão que deixe a rotina remover; o método da remoção de 03/12 não veio no texto colado. As
  rotinas novas em `root` (B2) não somam worktree. Uma pasta das 22, a `youthful-austin-3b2d7b`, continua lá, vazia e
  sem junção [V], presa por uma sessão aberta (relato do Configurador).
- **Nas linhas do OpenBot** vale a mesma ressalva (B5): o detector não usa modelo, mas a rotina abre uma sessão para
  rodá-lo [I].
- **Worktrees órfãs:** vale o `C:/Users/smurf/OpenBot/Shared/frota/worktrees_orfas.mjs`, que a ação "Gate: worktrees
  órfãs" do `t3.json` já chama com `--gate --md`. Com `--gate` ele sai com 1 quando reprova e com 2 quando dá erro [V].
  O `scripts/worktrees-paradas.mjs` do repositório só lista, sem saída de falha [V], e não o substitui. O script da
  frota vale até a trava (`--gate` e o relatório `--md`) vir para o repositório. Leitura do agente: isso entra na fase
  E, que é a dos gates de 0 token; é também a condição (b) do B2 para versionar o `t3.json`.

**I2 — Orçamento.** Os tetos são calculados, não chutados.
- **Por papel:** p90 do custo por sessão nos últimos 30 dias × 1,5, medido pelo `session-cost.mjs` sobre as worktrees
  que já existem. Recalculado todo mês pela rotina de custo.
- **Por tarefa:** o teto do papel × `max_attempts`.
- **Global por dia:** continua o de 8 sessões por dia da Linha.
- **Sessões curtas dos detectores (B2):** cada execução de rotina do T3 leva um prompt a um modelo [V pelo esquema],
  mesmo quando termina em `SEM_MUDANCA`. Esse custo entra no orçamento: o detector conta como um papel no cálculo "por papel"
  acima (p90 × 1,5), mas o teto dele vale só até a resposta do detector. Se a resposta for `MUDOU`, o gasto seguinte
  conta no teto do agente despachado. Enquanto não houver histórico para o p90, o detector não dispara
  `CIRCUIT_BREAKER_TRIPPED`: só é medido. A rotina de custo mede à parte o total mensal dessas sessões; o limiar que leva a reavaliar a alternativa de Workflows do B2 é do dono,
  depois da 1ª medição ("Fica aberto"). Leitura do agente: essas sessões não contam nas 8 por dia da Linha, que são as
  que despacham trabalho.
- **Ao estourar:** `CIRCUIT_BREAKER_TRIPPED`. A tarefa para, a worktree fica, e entra um item na fila do dono. Não há
  nova tentativa automática.
- Fica como está: Sonnet padrão, compactação em 20%, `idleCompaction: onReturn` (do levantamento).

**I3 — Concorrência:** builders em paralelo respeitam as mesmas 2 vagas pesadas do `heavy-slot.cjs` e o
`test-scope-guard`. No máximo 3 builders ao mesmo tempo (o teto de 3 subagentes da `D-2026-11-04-RECURSOS-LOCAIS`), e
só entre nós com `write_set` disjunto (`paralelo.mjs`).

## J. Dados e privacidade (LGPD)

**J1 — PII no schema:** `/// @pii` (ou `/// @not-pii`) no `schema.prisma`, com lint no CI: campo cujo nome casa com
padrão de dado pessoal (cpf, cnpj, email, telefone, nome, endereço, nascimento…) sem uma das duas anotações falha. A
lista `REDACTED_KEYS` do logger passa a ser gerada do schema, e o gate "codegen em sincronia" a confere.

**J2 — Retenção e exclusão: decide-se o mecanismo, não os prazos.**
- Uma política por modelo Prisma, num arquivo só: prazo, base legal e ação ao vencer (apagar ou anonimizar).
- Um job que aplica a política.
- Um fluxo de exclusão a pedido do titular, que anonimiza o que não tiver guarda legal.

Os prazos e as bases legais **não são fixados aqui**. Saem da pesquisa no acervo `ctresb/leis` (norma e artigo, pelo
`legal.py`) na fase J. O que ficar ambíguo vai ao dono, com a pergunta exata para o contador ou o advogado.

**J3 — Zero PII em logs e telemetria: sim aos dois.**
- **Padrões no texto livre**, no logger e no `auditFreeTextMask`: CPF e CNPJ com e sem máscara (validados pelo dígito,
  para não mascarar qualquer número), e-mail e telefone.
- **Saída única:** tudo o que vai para telemetria ou analytics passa por uma função de saída que aplica a mesma
  máscara. O sanitizador do H2 usa essa máscara no que vai para o agente.

**J4 — Limites sem IaC:** o SQLite não tem `statement_timeout` [I]. No lugar dele:
- `timeout` e `maxWait` em toda `$transaction` interativa do Prisma;
- middleware de timeout de requisição no Express;
- teto de `take` na paginação;
- rotação e retenção dos logs, por tamanho e por dias.

O `busy_timeout` de 5000 e o rate-limit que já existem ficam. Os números saem da medição na fase J.

## K. Implantação, aceite e reversão

**K1 — Ordem:** aceita.
- **Fase 0:** a moratória (#1504) e este registro.
- **Depois:** C → motor e estados (B) → D → E → F → G → H e I. Cada fase é um PR para `integration/harness` (A2).
  O PR da fase C, que cria `harness/`, já leva a ampliação do `classe-risco` descrita no F3.
- **J (LGPD):** corre em paralelo a partir da E, porque não toca o motor (`write_set` disjunto).

**K2 — Configurador T3 (informativo):** aceito. Acréscimo: ele também troca a ação "Preparar worktree" para o `.env`
sintético (D4) e, cumpridas as duas condições do B2, passa o `t3.json` para o repositório, sempre com cópia datada. As
correções e os ajustes que ele mandou em 03/12 já estão neste registro (B2, B4, B5, D1, D2, D4, F1, H3, I1, I2).

**K3 — Pronto:** aceita a proposta, com três acréscimos: o CI da `integration/harness` verde; o ensaio de reversão do K4
feito uma vez; e o sign-off do dono no fecho.

**K4 — Reversão:** aceita.
- Tag `pre-harness-AAAAMMDD` antes de cada merge na integração e antes do fecho.
- Cópia datada de `t3.json`, `.claude/agents` e `.claude/settings.json`. O `settings.local.json` fica sem hooks (A4).
- Desligar um hook é tirar a linha do `settings.json`, o que é do dono.

**K5 — Registro formal:** decisão datada aqui, em `docs/plano/decisoes/`, porque é aqui que o plano mora. O ADR da
arquitetura do motor (`docs/adr/ADR-HARNESS.md`: B1, B2, C1, C5) é escrito pela sessão de planejamento e entra no
`docs/adr/INDEX.md`.

## Decidido, não executado (só o dono)

| Item | Ação | Quando |
|---|---|---|
| A4, E1 | Colar no `.claude/settings.json` o bloco de hooks e o `deny` de `harness/hooks/**` | Fim da fase E |
| B3 | `t3 service install` | Antes de ligar as rotinas novas do I1 |
| B2, I1 | Autorizar full access numa rotina nova, se o `auto` não bastar (o padrão do código é full access [I], por isso a criação escolhe o modo) | Por rotina, na criação |
| I1 | Ligar, pelo Configurador T3, a limpeza automática de worktree do T3 só no projeto Luminaris (pela leitura do código instalado, com os ajustes atuais ela não alcança `.claude/worktrees` [I]); ou autorizar a rotina das 07:00 a remover worktrees de rotina com `rmdir` nas junções e `git worktree remove` | Antes da próxima execução de rotina do T3: o gate passa com 40, no teto |
| I1 | Fechar a sessão "Medição 5 da matriz de achados (onda 2c)", que prende a pasta `youthful-austin-3b2d7b` (vazia, a última das 22 que sobraram), e avisar o Configurador para removê-la | Quando a sessão puder fechar |
| B2 | Autorizar a rotina de teste do `root` e do `auto` no T3: gasta tokens e roda um agente na checkout principal | Antes de criar a 1ª rotina nova do I1; o dono deixou para depois em 03/12 (relato do Configurador) |
| B7 | Atualizar o T3 | Só na próxima stable, com a nota de versão lida |
| E3 | Ligar a fila de merge do GitHub, se o plano da conta tiver o recurso [?] | Fase E |
| E3 | Instalar o gitleaks e outros binários dos gates locais | Fase E |
| G2 | Criar a chave de assinatura (SSH ou GPG) e o `user.signingkey` | Fase G |
| D4 | Pôr o `.env` real numa thread de integração | Por thread, quando precisar |
| D4, K2 | Trocar a ação "Preparar worktree" do `t3.json` para gerar o `.env` sintético (pelo Configurador T3, com cópia datada) | Fase D, depois do exemplo do `my-app` |
| D2 | Ligar o serviço do Docker, se o (b) for usado | Fase D |
| B8 | Criar agente novo no OpenBot | Nenhum previsto |
| B2 | Ligar `workflowsEnabled` (Labs) no T3 | Não: fica desligado; reavaliar se o custo das sessões curtas incomodar |
| A1 | Em `.claude/skills/skill-audit/SKILL.md:175`, trocar "quando o Bloco A (…) fechar (moratória do `CLAUDE.md`)" por "como nó do plano (`D-2026-12-02-MORATORIA-REVOGADA`)". A pasta tem `deny` de edição para agente | Quando quiser; só texto |

**Executado em 03/12, pelo Configurador T3** (relato dele, colado pelo dono; conferido aqui, só leitura, pelo
`worktrees_orfas.mjs --gate`, pela lista de `.claude/worktrees` e pelo depósito): a remoção das 8 removíveis e de 21
das 22 pastas que sobraram em `.claude/worktrees`. O gate passa com 40 worktrees e 0 removíveis [V].

## Fica aberto

- **J2:** prazos e bases legais de retenção. Saem da pesquisa no acervo na fase J; o que for ambíguo vai ao dono com a
  pergunta exata para o contador ou o advogado.
- **A conferir pelo Configurador T3 antes de criar cada rotina nova (B2, I1),** a partir dos relatórios dele de 03/12:
  testar se a estratégia `root` roda na checkout local [I] e se o modo `auto` deixa o detector rodar sem parar [I],
  numa rotina de teste que depende de autorização do dono e que ele deixou para depois em 03/12 (tabela acima).
- **[I] a "Preparar worktree" não roda nas worktrees de rotina** (Configurador, 03/12, 3 examinadas; a das 02:00 de
  03/12 conferida aqui [V]; só 1 das 17 worktrees do T3 tinha `server/.env` [V]). Se o `root` não for a checkout local
  e a rotina nova rodar em worktree nova, o detector fica sem as dependências do `harness/`; a sessão de planejamento
  escolhe entre detector sem dependência, preparar a worktree na rotina ou rodar na checkout local (B1, B2).
- **[?] a conferir na fase que usa:** se o serviço do Docker sobe (D2, fase D; o `docker info` falhou em 03/12); se o
  plano da conta do GitHub tem fila de merge (E3, fase E); se a thread do T3 grava custo nos `.jsonl` do Claude Code
  (G6, fase G).
- **Rotina sempre abre sessão com modelo (B2, B5):** no T3, [V pelo esquema] (a tarefa agendada não tem campo de
  script; Configurador, 03/12); no OpenBot, [I] pelo formato de criação de rotina. Se um dos dois passar a aceitar rotina que só roda script, o detector dele volta a ser
  de 0 token e o B2 ou o B5 é revisto.
- **Custo das sessões curtas dos detectores (B2, I2):** medido pela rotina de custo. O dono fixa, depois da 1ª
  medição, o limiar mensal acima do qual se reavaliam os Workflows (Labs) só como gatilho, com passo de código sem
  modelo; ligar `workflowsEnabled` também é dele.
- **Versionar o `t3.json` (B2, K2):** espera (a) a "Preparar worktree" parar de copiar o `.env` real (D4, fase D) e
  (b) os dois caminhos absolutos de `OpenBot/Shared` (script e relatório da ação de worktrees órfãs) saírem do arquivo,
  quando a trava vier ao repositório (I1, fase E).

## Decisões que este registro emenda

- **D-2026-11-10-METODO-FABLE-5-2, item 3a:** volta uma saída estruturada do agente (Output Envelope), sem PROVA e sem
  reexecução; a prova segue sendo o CI (C2, C3).
- **D-2026-11-25-BRANCH-LONGA-E-TURNOS e `.claude/prompts/maestro.md`:** a transição de estado passa ao motor no fim
  da fase B; a maestro vira despachante (B9 b) e, depois do K3, sai (B9 a). Cada passo é emendado no PR que o
  executar.
- **`.claude/agents/revisor-independente.md` (F-1):** escopo da D6 na fase F. Agora cai só a condição do Bloco A (A1).
- **D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE:** valores iguais; só a fonte vira `harness/limits.json` (C6).
- **D-2026-11-04-RECURSOS-LOCAIS (automático desde 04/11):** o `.worktreeinclude` deixa de copiar o `.env` real na
  fase D, na mesma mudança em que a preparação automática da worktree passa a gerar o sintético (D4).
- **Adotada, não emendada:** `D-2026-12-01-ADOCAO-REVISAO` (#1458, aberto), no SAST do E3 e no `REVIEW.md` da D6.

## Próximo passo

Sessão de planejamento (`planejador`, Fable): escreve o PRE-ADR e o `ADR-HARNESS`, e o BRIEF cortado nas fases do K1.
O nó em `docs/plano/nos/` nasce depois do PRE-ADR ratificado. Nenhum código antes disso.

## Lacunas registradas

- `L-20261203-005804-141e`: a lista VERMELHO do `classe-risco` deixa verdes as configs de gate, a folha e as policies
  fora do contábil (F3).
- `L-20261203-044904-e83b` (gate, ao dono): as 3 rotinas do T3 criam uma worktree nova por execução e a limpeza
  automática do T3 está desligada. O gate de worktrees órfãs reprovou em 03/12 (42 worktrees e 8 removíveis); depois
  da remoção feita pelo Configurador no mesmo dia, passa com 40, no teto, e a próxima worktree de rotina volta a
  reprovar se a limpeza não for ligada ou autorizada. Continua aberta por isso (I1).
- `L-20261203-053422-fdb0` (defeito, operação, caixa de expansão): a regra de remover worktree só com
  `git worktree remove` deixa a pasta de toda worktree preparada pelo `worktree-deps.mjs` com as 3 junções e pastas
  vazias, e o gate não conta pasta sem registro. O remédio estrutural é um comando versionado de remoção (junções,
  `git worktree remove`, pastas vazias sem recursão, conferência do depósito) e o gate contar pasta sem registro.
- `L-20261203-044905-51df`: descartada em 03/12, improcedente. Dizia que o revisor noturno nunca tinha rodado, mas foi
  aberta à 01:49 de 03/12, antes da 1ª execução dele (02:00, `succeeded`) (I1).
