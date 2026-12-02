# Luminaris — Orientação do Agente

Monorepo: `server/` (Express + Prisma, **camadas estritas**) e `my-app/` (Next.js Pages Router).
As regras pesadas vivem nos docs abaixo — este arquivo é só a orientação sempre-ativa que aponta pra eles:

- **Plano (estado, fila, régua, destino):** vault `docs/plano/` — gere e leia `docs/plano/_INDEX.md` (`node scripts/plano-vault.mjs index`; não versionado) → a nota do nó →
  só o trilho/rejeitada que ela linka (protocolo em `docs/plano/README.md`). **Não abra o `docs/SDD-LUMINARIS.md`
  inteiro** (snapshot consolidado de 23/09); citação "master map §N" resolve em `docs/plano/_ANCORAS.md`.
- **Memória durável (armadilhas, correções do dono, decisões-marco) = ObsidianVault** — pre-flight: leia
  `c:\Users\smurf\ObsidianVault\30 Projects\Luminaris\MEMORY.md` e busque com
  `node "$env:USERPROFILE\.gemini\config\plugins\engineering-rigor\scripts\vault-search.mjs" --query "<termos>" --top 5`;
  protocolo de leitura/escrita e fronteira repo × vault em `AGENTS.md`. A auto-memória do Claude Code segue em uso
  e vale **o mesmo que o vault** na consulta (dono, 24/11): leia as duas; conflito se resolve pela hierarquia do `AGENTS.md`.
- **Bar de qualidade / camadas:** `.claude/skills/_ARCHITECTURE-CONTRACT.md`
- **Antes de mudar estrutura ou dependência entre camadas, leia `docs/adr/`** (índice em `docs/adr/INDEX.md`).
  Fronteiras mecanizadas: `docs/adr/ADR-ARCH-BOUNDARIES.md` — `npm run check:arch` (server/ e my-app/) bloqueia
  violação nova; o baseline só encolhe.
- **Critério reuse-vs-bespoke:** `.claude/skills/_REUSE-CRITERION.md`
- **Observabilidade (log, nível, PII, alerta) →** `docs/adr/ADR-OBSERVABILIDADE.md`
- **Scaffolding (nomes/paths por camada):** `docs/claude-skills/GENERATION_CONTRACTS.md`
- **Disciplina operacional do agente (OPS-001..007; OPS-007 = lacuna achada vai à caixa do maestro):** `.claude/skills/_OPERATING-GATES.md`
  (versão portável p/ outros projetos: `docs/operating-manual/PORTABLE-GUIDE.md`;
  política de raciocínio T1–T8: `docs/operating-manual/REASONING-TRAITS.md`;
  tuning por modelo — Opus 5.5 ativo: delegar pouco, sem scaffolding de verificação, escopo
  disciplinado + guarda de recall em review: `docs/operating-manual/MODEL-TUNING.md`)
- **Dúvida legal/fiscal/regulatória → método oficial `docs/operating-manual/VERIFICACAO-LEGAL.md`:**
  leia a norma no acervo `ctresb/leis` (`legal.py achar`/`acervo`); fonte oficial (planalto, RFB, tribunais…)
  só com evidência de texto mais novo (versão não compilada, "Vide"/"Redação dada" recente, cópia velha, ausente);
  confira vigência, conclua citando artigo + link; ao dono (ou contador/advogado) só o que for ambíguo, com a ambiguidade explicada.
- **Por que auditoria não substitui oráculo:** `docs/operating-manual/ORACLE-DEFICIT.md`.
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
- **Escolha de rotina × fork (dono, 2026-11-10 — `docs/plano/decisoes/D-2026-11-10-METODO-FABLE-5-2.md`):** escolha de
  rotina a sessão faz e declara no PR ("Escolhas tomadas"); pausa e pergunta só em fork de produto, de lei, de
  arquitetura ou irreversível; na dúvida entre rotina e fork, é fork; campo de formulário com placeholder continua
  parando a sessão.
- **Geradoras congeladas (dono, 2026-11-10, mesma decisão):** as skills geradoras e o pipeline orquestrador →
  implementador → revisor não são invocados nem mantidos; valem o Contrato e os exemplos de referência. O `skill-audit`
  continua gate.
- **Gate humano e dado externo NÃO têm sessão de agente** — PVA, sign-off de browser, deploy, XML de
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

## ⛔ A bancada de auditoria foi DESLIGADA em 2026-08-09 (decisão do dono)

Removidos `docs/audit/`, `bancada-gate.mjs`, `review-ledger-check.mjs` e os passos do `ci.yml`. **Não os recrie.**

**Regra permanente:** enquanto houver item do Bloco A (gates humanos/dado externo em `docs/plano/gates/`, ex-master map §5.1) com **oráculo
externo** aberto há mais de 14 dias (hoje: **4 de 4**), **não monte aparato de auditoria novo** — nem
gate, nem rodada, nem mais um revisor. O gargalo é PVA / NF-e real / contador / implantar (medida em
`docs/operating-manual/CLAUDE-RAIZ-DETALHE.md`).
Exceção ratificada (dono, 2026-10-13): o gate estático de fronteiras `check:arch` (`ADR-ARCH-BOUNDARIES.md` §4) —
lê o código como o `tsc`; não reabre bancada, rodada nem revisor. Idem (dono, 2026-10-23, F-OBS-8 de
`PRE-ADR-OBSERVABILIDADE.md`): `no-console` no ESLint do server, no job de lint que já roda. Idem (dono,
2026-10-23, F-OBS-13/14 de `ADR-OBSERVABILIDADE.md`): `catch` silencioso no ESLint do server (com o ledger de
dívida que já existe) e o teste que descobre `jobs/*Scheduler.ts` e reprova scheduler sem caso de alerta.
Idem (dono, 2026-10-28, `D-2026-10-28-FLUXO-AUTONOMO`): o `revisor-independente` roda **só em PR vermelho de código**
(`scripts/classe-risco.mjs` → `revisor: obrigatório`; vermelho só de `.md` vai ao lote sem ele), antes do lote de merge
do dono, em até 3 rodadas por PR, a 2ª e a 3ª só no diff novo (`D-2026-11-06-REVISAO-CONVERGENCIA`).
Idem (dono, 2026-12-01, F-VH-4 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`): um passo no job que já roda o
`check:arch` do `my-app` compara a contagem da `U10` no baseline com a da base do PR
(`scripts/baseline-so-encolhe.mjs`); só a `U10`.

**Citação a `docs/audit/**` em comentário de teste, ADR ou doc é HISTÓRICA** — o caminho não existe
mais; use `git show b617d8f1:<caminho>` se precisar.

**Regras path-scoped (CLAUDE.md aninhado — carregam só ao editar cada subtree):**
- `server/CLAUDE.md` — gates de camada backend (cadeia Route→…→Prisma, DTO/factory/soft-delete, gate dentro do tx).
- `my-app/CLAUDE.md` — gates de frontend (reuse canônico, `neutral-*`/`rounded-2xl`, `withAuth`+build de produção) + regras de teste (vitest, shim de `React` global).

## STOP — reflexo obrigatório ANTES de qualquer planejamento ou código

**Onde este novo módulo/feature vive?** Esta pergunta tem resposta binária e deve ser feita antes de qualquer linha:

| O dado/módulo é… | Tecnologia |
|---|---|
| Tabela que o usuário cria/configura em runtime (CRM, formulários, fluxos customizados) | **DynamicTable** (preset + plugin) |
| Núcleo que a **lei desenha igual para todos** E exige atomicidade multi-tabela / agregação em volume / imutabilidade por construção (razão, períodos, apuração, SPED, documento fiscal) | **Prisma first-class** (Model + Service + Repo + Policy próprios) |

"Precisa de consistência" sozinho **não** manda para Prisma — o motor deve entregá-la (G1–G5). Em dúvida → DynamicTable + ponte `postEntry`. Decisão do dono 14/10: `docs/adr/ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md`.

**Se você está prestes a:**
- Injetar qualquer serviço Prisma (`PostingService`, `PayrollService`…) em `DynamicTableService`, `RuleContext` ou `RulePlugin` → **PARE. Design errado.**
- Modificar `DynamicTableService.ts` para integrar dois módulos → **PARE. Design errado.**
- Modelar uma entidade contábil/legal como linha de DynamicTable → **PARE. Design errado.**
- Fazer integração cross-módulo dentro do motor de plugins → **PARE. Isso sobe ao nível de controller/route/serviço de integração.**

Regra completa + anti-padrões proibidos em `.claude/skills/_ARCHITECTURE-CONTRACT.md §2.1`.

---

## Antes de escrever código — reflexo obrigatório

**1. Confira se o canônico já existe antes de criar** — por Grep e leitura; para pergunta estrutural (quem chama,
o que quebra), o codebase-memory (`search_graph`, `semantic_query`, `trace_path`, `detect_changes`) é ferramenta
disponível, não passo obrigatório (dono, 2026-11-10). **[CBM-001]: o cbm localiza, não prova** — toda conclusão sobre o que o código *faz* se
confirma lendo o arquivo/teste. Tabela e regra integral em `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md`.

**2. Reuse o canônico** listado no §0 (GenericTable, Modal, StandardPagination, AnalyticsDashboard,
CrmPipelineService…). Bespoke só com divergência de **shape ou posse** sancionada pelo critério de reuso,
justificada no relatório.

**3. Padrão de camada não é over-engineering**: Route→Controller→Service→Repository→Prisma
(+ Policy), Factory, DTO Zod, soft-delete e rota em 2 toques são requisito (Contrato §2/§3). O minimalismo
morde só no código solto; em dúvida, **o contrato prevalece**.

## Como propor solução (dono, 2026-11-21 — `docs/plano/decisoes/D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL.md`)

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

## Gates rápidos (o resto está no contrato)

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
  (0 findings é gate). Gate cujo predicado lê ambiente se prova **na condição que falha** — detalhe
  (SG-005, #203) em `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md`.
- Nível de cerimônia por risco (leve × completo): **[OPS-006]** em `.claude/skills/_OPERATING-GATES.md`.

## Higiene de contexto
- Contexto passou de ~180k tokens, ou fechou um nó/PR → feche a etapa, escreva o handoff (feito · pendente · próximo comando exato · arquivos) e peça sessão nova. Não emende outra tarefa nem espere a compactação.
- Pausa > 60 min com contexto > 150k → retome em sessão nova a partir do handoff.
- Arquivo grande já lido e não editado → não releia; cite o trecho que está no contexto.

## Recursos da máquina (dono, 2026-11-04 — `docs/plano/decisoes/D-2026-11-04-RECURSOS-LOCAIS.md`)
- **Worktree nova:** `node scripts/worktree-deps.mjs` (depósito compartilhado por lockfile), não `npm ci`. Remover worktree
  com `git worktree remove`, nunca `rm -rf`.
- **Sessão aberta por sessão não abre outra:** propõe o cartão. Prefira continuar a sessão que tem o contexto (`SendMessage`).
- **Onde roda (emenda R3, 04/11):** tarefa curta na mesma worktree, sem instalação → **subagente**; tarefa que o dono
  acompanha à parte → **sessão** (cartão); trabalho pesado → **sessão na nuvem**, quando o dono pedir. Fan-out: até
  **3 subagentes** simultâneos e **3 cartões** por turno. Trabalho pesado: **2 vagas por máquina** (`scripts/heavy-slot.cjs`).
- **Cache de prompt (1 h):** pausa longa no meio da tarefa → handoff e feche. Brief aponta arquivos, não cola conteúdo;
  saída de comando com `tail`/`grep`.

## Merge por classe de risco (dono, 2026-10-28)
`node scripts/classe-risco.mjs pr <n>` decide. **Verde** → a sessão maestro (`.claude/prompts/maestro.md`) mergeia
sozinha (squash) com todos os checks verdes, sem conflito e fora de draft. **Vermelho** → revisor-independente e
depois o **lote diário**: liste os PRs (número · título · motivo do vermelho · CI · veredito do revisor) e espere o
dono confirmar por número. Fora da maestro, nenhuma sessão mergeia, nem verde. Regra em
`docs/plano/decisoes/D-2026-10-28-FLUXO-AUTONOMO.md`. Exceção (dono, 2026-11-10): vermelho da faixa 1 da auditoria de
estruturas implícitas entra como verde com revisor PASS — `docs/plano/decisoes/D-2026-11-10-FAIXA1-MERGE-LIVRE.md`.

## Branch de integração e GAP-MAP por feature (dono, 2026-11-10 — `docs/plano/decisoes/D-2026-11-10-BRANCH-DE-INTEGRACAO-E-GAP-MAP-POR-FEATURE.md`)
- **Feature/tema com 2+ PRs** (mesmo nó, mesma faixa, arquivos em comum) usa `integration/<slug>`: os PRs formam uma **pilha
  nativa (`gh stack init --base integration/<slug>`, `submit`, `merge`)** com a integração como base, livre dentro dela (o GitHub
  rebaseia os de cima; sem `rebase --onto` manual; piloto testou 2 camadas); a sessão que coordena o tema mergeia neles com CI verde; a `main` só recebe **um** PR
  `integration/<slug>` → `main` quando a feature fecha (classe de risco normal: verde → maestro, vermelho → lote do dono).
- **PR isolado, sem irmãos, vai direto para a `main`** (regra abaixo, de 08/11). **A Faixa 1 de estruturas implícitas fica
  fora da integração:** ela segue direto na `main` pela `D-2026-11-10-FAIXA1-MERGE-LIVRE`.
- **GAP-MAP:** o `GAP-MAP.md` vira índice/glossário gerado; cada achado tem o seu fragmento `docs/gap-map/<ID>.md` (padrão
  towncrier: um arquivo por achado, nenhum PR edita o índice), e a lacuna é uma máquina de estados com estado derivado de
  comando. **Depois da migração, não edite o `GAP-MAP.md` para registrar lacuna** (BRIEF pendente, só roda quando a Faixa 1
  fechar; até lá valem a regra antiga e o escritor único da Faixa 1). Detalhe e sequência na decisão.

## Pilhas e tamanho de PR (dono, 2026-11-08; emendado em 2026-11-10 acima e em 2026-11-25)
- **Branch longa, poucos PRs** (dono, 25/11: "1 teste bem feito valha mais que 100 testes pequenos diários" —
  `docs/plano/decisoes/D-2026-11-25-BRANCH-LONGA-E-TURNOS.md`): o trabalho vive na `integration/<slug>`; o PR é **por fase
  que se testa junta**, nasce em draft e sai dele com CI verde; **cada item do BRIEF ou lacuna é um commit** com o id no
  título. PR-0 de contrato segue próprio. Lacuna P0 ou com gatilho `vazamento` sai em PR próprio, direto na `main`.
- **Turnos:** de dia o maestro (08:00, agendado) abre as sessões que implementam; a revisão de PR vermelho de código é do
  turno da noite (02:00, `.claude/prompts/revisor-noturno.md`), em fatias de até 4 commits de item mais uma passada
  integrada. A passagem entre os dois fica em `<git-common-dir>/turno/`.
  Papéis em `.claude/agents/` (dono, 29/11): `planejador` (Fable), `implementador` (Sonnet) e `revisor-independente` (Opus);
  `classificador` e qualquer busca/leitura/coleta em Haiku.
- **Profundidade máxima entre a `main` e o resto: 2** (`main` → integração → pilha). Dentro de uma `integration/<slug>` a pilha é livre
  (acima de 4 camadas, reporte no lote). **Fora de integração**, filho sobre pai não mergeado continua proibido; a raiz entra primeiro.
- Dependência que não cabe em 2 níveis fora de integração: separe o contrato em PR próprio, que entra antes.
- **O PR de fase junta os itens da mesma fase, não tarefa de outro tema:** o que não é do BRIEF ou do grupo vai à caixa.
- Ao mergear o pai (squash), rebaseie o filho com `git rebase --onto` e troque a base do PR para a `main` antes de nova rodada de CI.

## Gates de envio [OPS-001] — antes de fechar resposta/relatório/PR

Cinco perguntas binárias; cada uma aponta um artefato **no próprio texto**; qualquer "não" bloqueia:

1. Aponto a frase que responde ao **objetivo** (não à letra) do pedido?
2. Todo claim carrega grau — verificado / inferido / assumido? (só evidência promove grau)
3. Escrevi **qual** caso adversarial tentei contra a conclusão e o que aconteceu?
4. Existe checagem que **teria falhado** se eu estivesse errado?
5. As duas primeiras linhas, sozinhas, entregam a verdade **e** o risco principal?

Travou no raciocínio (claim revisado 2× sem fato novo / aceite não cabe numa frase)? → protocolo de
teto **[OPS-002]**: pare de aprofundar, converta em checagem (executar → teste vermelho → bisect →
ler fonte), declare o aberto — nunca blefe continuidade. Detalhe + OPS-003/004 em
`.claude/skills/_OPERATING-GATES.md`.

## Política de raciocínio [T1–T8]

Objetivo sob a letra, claim checável, regra vale primeiro pra você, patch não rewrite, vieses nomeados —
lista e detalhe em `docs/operating-manual/REASONING-TRAITS.md` (resumo em `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md`).
