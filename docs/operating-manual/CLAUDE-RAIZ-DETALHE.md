# CLAUDE.md raiz — detalhe

> Detalhe das regras resumidas no `CLAUDE.md` raiz. **Em divergência, vale o raiz.** Uma seção por assunto; versão antiga
> de regra não fica aqui, fica no git e na decisão (`docs/plano/decisoes/`). Consolidado em 2026-12-18: até então o arquivo
> guardava também o raiz de 02/12 por extenso, com regra já vencida.

## Sessões, autorização e caixa de lacunas

- **As 5 sessões de agente (um formulário por tipo de trabalho):** `sessao-planejamento` (produz
  BRIEF, não ratifica fork) → `sessao-feature` (executa a spec) · `sessao-instrumentacao`
  (teste-guarda que falha pelo motivo certo) → `sessao-correcao` (fix mínimo) · `sessao-integracao`
  (transporta branch revisada, não melhora). **Toda uma exige autorização citável do dono** (ORCH-006; no vault, o campo `autorizacao` da nota
  do nó — vazio não roteia, e o texto limita o escopo: "só ADR"/"sem 'executa'" não autoriza código),
  recusa o que não é dela, e trata campo com placeholder como decisão não coberta.
  **Desde 28/10 o `executa` vale para o BRIEF inteiro** (todos os PR-0..PR-n, BRIEF ratificado e sem fork
  pendente; fork novo para o nó e vira pergunta) — `docs/plano/decisoes/D-2026-10-28-FLUXO-AUTONOMO.md`.
  **O uso é pela natureza do trabalho, não pela frase-gatilho:** tarefa autorizada que É planejar /
  implementar spec / instrumentar lacuna / corrigir lacuna / integrar branch **roda pela sessão**
  (invoque a skill e trabalhe pelo formulário) — executar esses tipos de mão livre é violação de
  escopo, não atalho. A autorização citável continua obrigatória; a sessão não a substitui.
- **Lacuna achada fora do escopo não fica no relatório** (dono, 2026-11-11): o que é da tarefa a sessão resolve; o resto
  vai à caixa `node scripts/lacunas.mjs add` (nunca por `SendMessage`; worktree antiga sem o arquivo usa a cópia
  `node "$HOME/.claude/tools/lacunas/lacunas.mjs"`, mesma caixa), e o maestro abre a sessão que resolve —
  `docs/plano/decisoes/D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md`. **Matriz** (dono, 25/11): todo `add` leva
  `--dominio`, `--gravidade`/`--impacto <G1..G5>`, `--exposicao`, `--deteccao` e `--certeza`; a prioridade P0–P3 é derivada; a meta do
  dreno é P0 + P1 + P2 fiscal; G5 (nit/estilo) fica fora da contagem — `docs/plano/decisoes/D-2026-11-25-MATRIZ-DE-LACUNAS.md`
  (resto do critério em `D-2026-11-25-CRITERIO-DE-ENTRADA-DA-CAIXA.md`). **Registrou alguma? Rode `lacunas.mjs pulso`:** se
  imprimir `DRENO` (nenhum maestro despachou há 1 dia), proponha um cartão "Drenar a caixa de lacunas" e rode
  `pulso --marcar-dreno` (dono, 21/11). Rodada de revisão pedida pelo dono registra com `--rodada <nome>`.
  **Achado fora da meta (dono, 01/12):** `add --pai` não recusa mais a filha fora da meta — ela entra na **caixa de
  expansão** (visão derivada, `list --expansao`; o maestro não a despacha, o `triar` não a manda ao dono, `paradas` não a
  conta) — `docs/plano/decisoes/D-2026-12-01-CAIXA-DE-EXPANSAO.md`.
- **Custo e trava da Linha de defeitos (dono, 2026-12-02 — `docs/plano/decisoes/D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md`):**
  no máximo 3 despachos por lacuna (o 4º pedido vira `com-dono`), 8 sessões por dia abertas pela Linha e posse de lacuna
  por 12 h; com mais de 5 itens `aprovar-merge` abertos, ou com o mais velho há mais de 2 dias, a rotina que despacha só
  drena. Mecânica em OPS-007 (itens 7 e 8) e OPS-005 (item 7) de `.claude/skills/_OPERATING-GATES.md`.

## Gate humano e dado externo

- **Gate humano e dado externo NÃO têm sessão de agente** — PVA, sign-off de browser, assinatura de runbook de deploy (o deploy em si é do Engenheiro DevOps, condições no raiz), XML de
  NF-e, arquivo RFB. O artefato deles é `docs/operating-manual/RUNBOOK-FORMAT.md`: evidência colada
  (nunca frase), desfecho em 3 estados, assinatura humana. **Agente prepara o runbook e, sob comando
  do dono no chat, preenche a EVIDÊNCIA com a saída literal de comando que ELE executou na sessão**
  (dono, chat, 2026-10-07: "agora quem preenche é vc com meu comando"). **Desfecho e assinatura seguem
  só do dono** — runbook sem assinatura é nulo. Exceção (dono, chat, 2026-10-25): runbook de conferência
  na tela do próprio app, com todos os passos rodados pelo agente — o agente, na persona do revisor e sob
  comando do dono para aquele runbook, marca o desfecho e assina como agente (nunca nome de pessoa);
  não vale para H1/H2/M2/X1/X2 — regra em `RUNBOOK-FORMAT.md` §Fronteira. Emenda (dono, chat, 2026-10-29): nos
  cinco gates o agente assina como "AI tester" (nunca nome de pessoa) **só** no gate e na execução que o dono autorizar
  no chat; a assinatura atesta a execução, não substitui o oráculo (PVA, NF-e, RFB, contador, produção). Agente não substitui oráculo: a tela, o PVA e o
  julgamento do resultado continuam do humano.

## Antes de escrever código

### Codebase-memory

**Para achar código, comece pelo codebase-memory** (dono, 2026-12-18, `docs/plano/decisoes/D-2026-12-18-LEITURA-BARATA.md`, que troca
só este ponto da `D-2026-11-10-METODO-FABLE-5-2`): `cbm_compact.py busca|ler|outline|impacto|afetados`. Grep e leitura
entram quando ele não achar, para texto literal e sempre para confirmar. Sem a ferramenta na máquina, siga por Grep. Ele é o degrau "reuse antes de recriar"
(Contrato §0) e a Etapa 1 do critério de reuso feitos por evidência, não por chute:

| Pergunta | Ferramenta cbm |
|---|---|
| Já existe algo com esse nome/forma? | `search_graph` (name/label/file_pattern) |
| Existe um quase-clone (ilha) que eu deveria reusar? | `semantic_query` + edges `SIMILAR_TO` / `SEMANTICALLY_RELATED` |
| O outro lado está vivo ou é legacy? (Etapa 2) | `trace_path` (in-degree) + `change_count` / `last_modified` |
| Qual o blast radius do meu diff antes de fechar? | `detect_changes` |

> **[CBM-001] Papel do cbm — localizador estrutural, NÃO fonte de verdade.** O grafo reduz o espaço de busca
> (símbolos, dependências, call paths, blast radius, arquitetura); a evidência final é **sempre código/teste/git**.
> Regra dura: **nenhuma conclusão comportamental se sustenta só no grafo** — todo resultado do cbm que vira
> afirmação sobre o que o código *faz* tem de ser confirmado lendo o arquivo (e o teste, quando aplicável).
> Quando a pergunta é estrutural, use **o cbm para localizar** ("quem chama X?", "onde isto é implementado?", "o que quebra se eu mudar Y?",
> "qual a arquitetura deste domínio?"); use **`Read`/`Grep`/teste direto para confirmar** (condição exata,
> string/config, o que um teste afirma, contexto integral do arquivo, geração dinâmica/reflexão). Isto **refina**
> o hook de SessionStart ("cbm FIRST for ANY exploration"): cbm-first vale para *localização estrutural*, não para
> busca exaustiva de call sites nem leitura de contexto integral — aí a leitura nativa ganha (evidência própria:
> `cbm-indegree-underreports-frontend`, composição JSX não é aresta `CALLS`). `manage_adr`/`delete_project` ficam
> fora do uso do agente; ADR/incidente são editados direto no vault de governança.

Projeto indexado como `C-Users-smurf-worktrees-luminaris-main-indice`, padrão do `cbm_compact.py`: uma worktree que segue a
`origin/main` e é reindexada a cada 30 min. O índice não vê a sua branch: o que você mudou se lê na sua worktree.

### Minimalismo × padrão de camada

Menos código, reuso antes de recriar e YAGNI valem neste projeto, e o codebase-memory é o que torna esse
instinto fundamentado. Mas com uma fronteira clara:

- **Padrões de camada NÃO são over-engineering.** A cadeia `Route → Controller → Service → Repository → Prisma`
  (+ Policy), injeção via **Factory**, **DTO Zod**, **soft-delete** e **registro de rota em 2 toques** (`index.ts` + `docs.paths.ts`; auth é deny-by-default no middleware) são
  *requisitos do projeto* (Contrato §2/§3): o que foi explicitamente pedido e o que protege segurança não se
  simplifica. **Não** inline uma policy, **não** pule um DTO, **não** corte o factory "pra ser enxuto".
- O minimalismo morde no **código solto** (um helper, um fix pontual) — aí sim, seja mínimo. Atalho
  deliberado leva um comentário `atalho:` que nomeia o teto e o upgrade.
- Minimalismo é sobre a **forma** do código (sem abstração especulativa), nunca sobre **onde** a correção entra: corrigir
  na causa raiz, no dono certo do dado, é a solução, não excesso. Escolha entre remendo e estrutural segue
  `D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL` (`CLAUDE.md` §Como propor solução).
- Em dúvida entre enxugar e seguir o padrão da camada → **o contrato prevalece**.

Bespoke só com divergência de **shape ou posse** sancionada por `_REUSE-CRITERION.md`, justificada no relatório.

### DynamicTable × Prisma

A tabela e os PAREs estão no raiz. Conta como núcleo de lei: razão, períodos, apuração, SPED e documento fiscal. Decisão do dono
de 14/10: `docs/adr/ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md`; anti-padrões em `_ARCHITECTURE-CONTRACT.md` §2.1.

## Como propor solução (`D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL`)

Vale para fork, corpo de PR, relatório, pergunta de fim de turno e botões — e prevalece sobre "não narre opções que
não vai seguir":
1. **Gere sempre a opção estrutural** (causa raiz no lugar que o Contrato/ADR/camada dona designa). Grande ou arriscada →
   gere a **versão incremental dela** (opt-in, migração por etapa, PR-0 de contrato) antes de pensar em remendo;
   "remendo × tudo de uma vez" é dilema falso (caso: #1250 × `D-2026-11-13-REGRA-GLOBAL-INPUT`).
2. **A recomendação padrão é a estrutural.** O remendo só como alternativa, nomeando o que deixa aberto; recomendado só
   como etapa declarada dela (contenção com item na caixa), nunca como destino.
3. **Raio, tamanho de PR, classe vermelha e cerimônia são insumo de plano** (fatiar), não argumento para a opção menor.
4. **Não sei descrever a estrutural → leio a camada dona antes de propor.** Fora do escopo da sessão → vai descrita no
   relatório e na pergunta/cartão (e na caixa), nunca some.

## Gates rápidos

- `tsc` limpo é gate: `cd server && npx tsc --noEmit` e `cd my-app && npx tsc --noEmit` — não avance vermelho.
- `neutral-*`, **nunca** `zinc-*`; cards `rounded-2xl`/`3xl`; zero `any` evitável.
- **Que teste prova o quê e "mudei X, rodo Y" → `docs/operating-manual/TESTES.md`.**
- **Teste local só com escopo** (dono, 2026-11-03: "isso pesa o pc demais"): `npx jest <caminho> --selectProjects unit`
  (o caminho **antes** do `--selectProjects`, senão roda tudo); integração um arquivo por vez com `--runInBand`;
  `npx vitest run <caminho>`. Suíte inteira é do CI — bloqueada localmente sem `FULL_SUITE=1` (`scripts/test-scope-guard.cjs`).
  "Tudo que depende do que mudei": `npm run test:changed` (unit e front; na integração não existe — puxa quase tudo).
  Não repita gate sem ter editado o código que ele cobre.
- Telas atrás de `withAuth` → verifique contra **build de produção**, não `next dev`.
- Tocou `.claude/skills/**` → `node .claude/skills/skill-audit/skill-audit.mjs run` antes de fechar
  (0 findings é gate). Limite do SG-005: subseção abaixo.
- Nível de cerimônia por risco (leve × completo): **[OPS-006]** em `.claude/skills/_OPERATING-GATES.md`.
  Desde 02/12/2026 (MR-5, fork F-MR-6 = a), instrumentação e correção saem num PR só nos dois níveis: `test:` e
  depois `fix:`.

### skill-audit — predicado de ambiente

Desde o PR #203 o SG-005 pergunta o destino (`GITHUB_REF_NAME`/`GITHUB_BASE_REF` = main na CI, além do
checkout local em `main`) — a CI de PR morde; 0 findings **local** fora dessas condições segue não provando
o push com skill `draft`. Classe geral: gate cujo predicado lê ambiente (branch, worktree, modo de sessão,
fuso, SO) se prova **na condição que falha**, ou declara-se "o push/CI é o teste" — nunca trate verde fora
da condição como evidência.

## Higiene de contexto

- Contexto passou de ~180k tokens, ou fechou um nó/PR → feche a etapa, escreva o handoff (feito · pendente · próximo comando exato · arquivos) e peça sessão nova. Não emende outra tarefa nem espere a compactação.
- Pausa > 60 min com contexto > 150k → retome em sessão nova a partir do handoff.
- Arquivo grande já lido e não editado → não releia; cite o trecho que está no contexto.
- Cliente: CLI puro / `sdk-ts` abre com ~30k–39k de prefixo; `t3-code`, ~80,9k; `claude-desktop`, ~89,9k–110,3k. Use os primeiros quando não precisar de `Artifact`/`Visualize`/Chrome.
- **Leitura barata (dono, 2026-12-18, `docs/plano/decisoes/D-2026-12-18-LEITURA-BARATA.md`):**
  - Cada PR, revisado ou implementado, em contexto novo. Na revisão, a sessão principal guarda só o veredito.
  - PR se lê pelas funções mudadas: `node C:/Users/smurf/OpenBot/Shared/frota/revisao/ler-mudancas.mjs <worktree>`, ou
    `git diff -W <merge-base> HEAD -- <arquivo>` sem a ferramenta. O resto do arquivo, só quando a prova pedir.
  - Subagente em Haiku só acha (onde está, quem chama). Não julga, não dá veredito, não decide.
  - Nenhum comando devolve mais de ~8 mil caracteres sem filtro (`head`, `grep`, `--jq`, caminho no `git diff`).
  - Economia não dispensa prova: leia tudo o que o veredito ou a mudança exigir.

## Recursos da máquina (`D-2026-11-04-RECURSOS-LOCAIS`)

- **Worktree nova:** `node scripts/worktree-deps.mjs` (depósito compartilhado por lockfile), não `npm ci`. Remover worktree
  com `git worktree remove`, nunca `rm -rf`.
- **Sessão aberta por sessão não abre outra:** propõe o cartão. Prefira continuar a sessão que tem o contexto (`SendMessage`).
- **Onde roda (emenda R3, 04/11):** tarefa curta na mesma worktree, sem instalação → **subagente**; tarefa que o dono
  acompanha à parte → **sessão** (cartão); trabalho pesado → **sessão na nuvem**, quando o dono pedir. Fan-out: até
  **3 subagentes** simultâneos e **3 cartões** por turno. Trabalho pesado: **2 vagas por máquina** (`scripts/heavy-slot.cjs`).
- **Cache de prompt (1 h):** pausa longa no meio da tarefa → handoff e feche. Brief aponta arquivos, não cola conteúdo;
  saída de comando com `tail`/`grep`.

## PR e merge (`D-2026-12-11-FILA-E-FICHA-DE-PR`)

Ficha, conflito, tamanho e limites: no raiz e na decisão, que é o texto integral. O que fazer com cada PR vermelho: tabela do
passo 2 do `.claude/prompts/maestro.md`. Origens da régua: `D-2026-10-28-FLUXO-AUTONOMO`, `D-2026-11-10-METODO-FABLE-5-2` e
`D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE` (§3-A, §3-B e emenda de 09/12).

**Quem mergeia.** A classe sai de `node scripts/classe-risco.mjs pr <n>`. Sempre: CI todo verde, sem conflito, fora de draft. Fora desta tabela, ninguém.

| Quem | Pode mergear |
|---|---|
| Maestro (`maestro.md`, passo 2) | Verde e vermelho de qualquer linha, inclusive `lote: sim` (dono, 18/12/2026). PASS no SHA de cabeça quando `revisor: obrigatório` ou o PR mexe em dinheiro, login, acesso ou lei. #1146, #1581, #1582 e #1440 só com ok do dono citando o número |
| Rotina T3 "Merge do verde" (§3-B) | Verde. Vermelho `lote: não` com PASS no SHA de cabeça. Nunca `lote: sim`; PR com a etiqueta `conflito-resolvido` só com PASS; nunca Dependabot; até 5 por rodada |
| Rotina T3 "Merge do lote do dono" (§3-A) | Só #1146, #1581, #1582 e #1440, e só quando o dono citou o número, no mesmo SHA; com `revisor: obrigatório`, PASS nesse SHA; até 5 por rodada |
| `scripts/merge-listener.mjs` (sem IA) | Verde, ou vermelho `lote: não` com status `revisao` verde no SHA de cabeça; com ficha completa; `main` (merge queue) ou `integration/*`; nunca Dependabot; até 5 por execução, 20 por dia |
| Sessão que coordena um tema | Só para dentro da sua `integration/<slug>`; vermelho de código, só com PASS |
| Qualquer outra sessão ou subagente | Nunca, nem verde |

**Um executor só:** com o segredo `MERGE_LISTENER_TOKEN`, `MERGE_LISTENER_ON=true` e `MERGE_LISTENER_DRY_RUN=false`, o robô mergeia o que a linha dele aceita, e a maestro e a "Merge do verde" deixam esse PR para ele. O que o robô recusa (`lote: sim`, PR com a etiqueta `conflito-resolvido` sem status `revisao` verde) é do Maestro, nas condições do raiz.
Linha que não casa com a tabela do `maestro.md` → o Maestro pergunta ao dono no resumo. §3-A e §3-B: `D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md`.

### `integration/*` aberta antes de 11/12

Só ela termina pela regra antiga (`D-2026-12-11` §8): PRs de fase mergeados dentro da integração com CI verde (vermelho de código,
com PASS) e um único PR dela para a `main` no fecho. Ao mergear o pai por squash, rebaseie o filho com `git rebase --onto` e troque
a base do PR antes do CI. Integração nova segue o raiz: exceção, uma aberta, sem pilha.

### `GAP-MAP`

`GAP-MAP.md` vira índice gerado, com um fragmento por achado em `docs/gap-map/<ID>.md`. Depois da migração, não o edite para
registrar lacuna; até lá vale a regra antiga (`D-2026-11-10-BRANCH-DE-INTEGRACAO-E-GAP-MAP-POR-FEATURE`).

## Bancada desligada e gates que continuam

Removidos em 2026-08-09: `scripts/bancada-gate.mjs`, `scripts/review-ledger-check.mjs`, todo o `docs/audit/`
(34 arquivos) e os dois passos do `ci.yml`. Recuperáveis em `b617d8f1`. A medida: 5 rodadas, 31 itens
triados, **17 sobre o próprio instrumento**, **0 linha de código de aplicação alterada** — contra 28 linhas
de uma única sessão de navegador contra o `dev.db` real. O gargalo é PVA / NF-e real / contador / implantar,
e nenhum deles se resolve com mais processo.

- Citação a `docs/audit/**` em teste, ADR ou doc é histórica: `git show b617d8f1:<caminho>`.
- A moratória de aparato novo foi revogada (`D-2026-12-02-MORATORIA-REVOGADA`): gate, hook ou revisor novo entra como nó do plano.
  O limite anti-laço do T3 continua.
- Seguem valendo, cada um pela própria decisão: `check:arch` (`ADR-ARCH-BOUNDARIES.md` §4); `no-console`, `catch` silencioso e alerta
  por scheduler (`ADR-OBSERVABILIDADE.md`, F-OBS-8/13/14); `revisor-independente` quando `classe-risco.mjs` diz `revisor: obrigatório`,
  em até 2 rodadas, a 2ª só no diff novo; contagem da `U10` no baseline do `my-app` (`scripts/baseline-so-encolhe.mjs`, F-VH-4);
  varredura da `LOTE_DURO` em `scripts/classe-risco.test.mjs` (F-MR-4), em que a `LOTE_CONFERIDO` só encolhe; e as quatro peças da
  `D-2026-12-01-ADOCAO-REVISAO` (`REVIEW.md`, SAST, hook pre-push opcional em `scripts/git-hooks/`, contador em `session-cost.mjs`).

## Política de raciocínio T1–T8

O texto integral está em `docs/operating-manual/REASONING-TRAITS.md`. A lista curta que estava no raiz:

1. Nomeie o **objetivo sob a letra** do pedido; se divergem, responda ao objetivo e avise.
2. Claim inverificável → converta em artefato checável por fora, ou declare inverificável.
3. Regra que você criar **se aplica primeiro a você**; declare onde falha em si mesma.
4. Decisão que vai se repetir: formule a regra na 1ª vez, **cite-a** nas seguintes.
5. Input que só confirma o existente não vira texto novo — registre "confirma" e siga.
6. Sobre trabalho já ~certo: **patches no que falha, nunca rewrite**.
7. Instrução que alguém vai rodar = passos numerados; aforismo só como índice.
8. O risco final da entrega **inclui seus próprios vieses**, nomeados.
