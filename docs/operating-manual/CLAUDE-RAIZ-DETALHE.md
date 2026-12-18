# CLAUDE.md raiz — detalhe movido (2026-10-07)

> Texto movido **sem alteração de regra** do `CLAUDE.md` raiz para reduzir o contexto sempre-ativo
> (item 3 de `CERIMONIA-POR-RISCO-brief.md`, F-3.2 ratificado: raiz ≤ 120 linhas). O raiz mantém uma
> linha de índice para cada seção abaixo. Em conflito, as duas versões dizem o mesmo; se divergirem, vale o raiz (2026-12-18).

## Codebase-memory — consulta antes de escrever código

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

## Minimalismo × padrão de camada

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

## skill-audit — predicado de ambiente

Desde o PR #203 o SG-005 pergunta o destino (`GITHUB_REF_NAME`/`GITHUB_BASE_REF` = main na CI, além do
checkout local em `main`) — a CI de PR morde; 0 findings **local** fora dessas condições segue não provando
o push com skill `draft`. Classe geral: gate cujo predicado lê ambiente (branch, worktree, modo de sessão,
fuso, SO) se prova **na condição que falha**, ou declara-se "o push/CI é o teste" — nunca trate verde fora
da condição como evidência.

## Bancada de auditoria — a medida que fundamenta a regra ⛔

Removidos em 2026-08-09: `scripts/bancada-gate.mjs`, `scripts/review-ledger-check.mjs`, todo o `docs/audit/`
(34 arquivos) e os dois passos do `ci.yml`. Recuperáveis em `b617d8f1`. A medida: 5 rodadas, 31 itens
triados, **17 sobre o próprio instrumento**, **0 linha de código de aplicação alterada** — contra 28 linhas
de uma única sessão de navegador contra o `dev.db` real. O gargalo é PVA / NF-e real / contador / implantar,
e nenhum deles se resolve com mais processo.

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
---

## Regras detalhadas movidas do CLAUDE.md raiz (2026-11-29)

> Movidas para restaurar o teto F-3.2 (raiz ≤ 120 linhas) sem alterar nenhuma regra operacional.

### Sessões, autorização e caixa de lacunas
- **Autorização citável (ORCH-006):** no vault (`docs/plano/`), o campo `autorizacao` da nota do nó é obrigatório — vazio não roteia, `"só ADR"`/`"sem 'executa'"` não autorizam código, e placeholder equivale a decisão não coberta. Desde 28/10 (`D-2026-10-28-FLUXO-AUTONOMO.md`), `executa` vale para o BRIEF inteiro (PR-0..PR-n, BRIEF ratificado e sem fork pendente); fork novo para o nó e vira pergunta.
- **Uso por natureza:** tarefa autorizada que seja planejar / implementar spec / instrumentar lacuna / corrigir lacuna / integrar branch roda obrigatoriamente pela respectiva `sessao-*` (invocar a skill e trabalhar pelo formulário).
- **Lacunas (`D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md` / `D-2026-11-25-MATRIZ-DE-LACUNAS.md`):** o que está fora do escopo vai para `node scripts/lacunas.mjs add` (nunca via `SendMessage`; em worktree sem o script use `node "$HOME/.claude/tools/lacunas/lacunas.mjs"`), levando `--dominio`, `--gravidade`/`--impacto <G1..G5>`, `--exposicao`, `--deteccao` e `--certeza`. Meta do dreno = P0 + P1 + P2 fiscal; G5 (nit/estilo) fica fora da contagem (critério completo em `D-2026-11-25-CRITERIO-DE-ENTRADA-DA-CAIXA.md`). Registrou alguma? Rode `lacunas.mjs pulso` e, se imprimir `DRENO`, proponha cartão "Drenar a caixa de lacunas" + `pulso --marcar-dreno`. Rodada de revisão usa `--rodada <nome>`.

### Gates humanos e oráculo externo (`RUNBOOK-FORMAT.md`)
- PVA, sign-off de browser, deploy, XML de NF-e e arquivo RFB não têm sessão de agente. O agente prepara o runbook e, sob comando do dono no chat, preenche a EVIDÊNCIA com saída literal executada na sessão. Desfecho e assinatura seguem só do dono — salvo: (a) runbook de conferência na tela do próprio app com todos os passos rodados pelo agente sob comando do dono, em que o agente assina como agente (não vale para H1/H2/M2/X1/X2); (b) emenda 2026-10-29: nos cinco gates, o agente pode assinar como `"AI tester"` (nunca nome de pessoa) só na execução autorizada no chat, atestando execução sem substituir o oráculo.

### Bancada desligada — exceções ratificadas e histórico
- `docs/audit/` (removido em `b617d8f1`): citações históricas em código/ADR usam `git show b617d8f1:<caminho>`.
- A regra de não criar aparato novo foi **revogada em 02/12/2026** (`D-2026-12-02-MORATORIA-REVOGADA`). Os gates que eram exceção a ela continuam valendo pelas próprias decisões: `check:arch` (`ADR-ARCH-BOUNDARIES.md` §4); `no-console` no ESLint do server (`F-OBS-8`); `catch` silencioso com ledger + teste de alerta em `jobs/*Scheduler.ts` (`F-OBS-13/14`); `revisor-independente` em PR vermelho de código (`scripts/classe-risco.mjs` → `revisor: obrigatório`; vermelho só de `.md` vai ao lote sem ele) em até 3 rodadas (`D-2026-11-06-REVISAO-CONVERGENCIA`); a contagem da `U10` no baseline do `my-app` (F-VH-4, 01/12); a guarda de varredura da `LOTE_DURO` no teste da régua (F-MR-4, 02/12); e as quatro peças da `D-2026-12-01-ADOCAO-REVISAO` (dono, chat, 02/12: "Sim, as quatro valem"): `REVIEW.md` lido pelo `revisor-independente`, SAST no CI (aviso até a triagem do 1º resultado, depois bloqueante), hook pre-push opcional em `scripts/git-hooks/` e contador sem LLM no `scripts/session-cost.mjs`, sem arquivo-ledger.

### Como propor solução (`D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL.md`)
Vale para fork, corpo de PR, relatório, pergunta de fim de turno e botões (prevalece sobre "não narre opções que não vai seguir"):
1. Gere sempre a opção estrutural (causa raiz na camada dona). Grande/arriscada → gere a versão incremental dela antes de pensar em remendo.
2. Recomendação padrão = estrutural; remendo só como etapa declarada de contenção (com item na caixa), nunca como destino.
3. Raio, tamanho de PR, classe vermelha e cerimônia são insumo de fatiamento, não argumento para a opção menor.
4. Não sabe descrever a estrutural → leia a camada dona antes de propor; fora do escopo → descreva no relatório/cartão/caixa.

### Branch de integração, pilhas e `GAP-MAP`
- **Desde 11/12 (`D-2026-12-11-FILA-E-FICHA-DE-PR` §2) o 1º e o 3º itens abaixo só valem para `integration/*` aberta antes:** PR sai da `main` e volta, e pilha é proibida.
- `integration/<slug>` recebe pilhas nativas (`gh stack init --base integration/<slug>`, `submit`, `merge`), mergeadas nela com CI verde; a `main` recebe um único PR `integration/<slug> -> main` ao fechar. PR isolado vai direto à `main`; Faixa 1 fica fora da integração (`D-2026-11-10-FAIXA1-MERGE-LIVRE.md`).
- `GAP-MAP`: `GAP-MAP.md` vira índice gerado por fragmentos `docs/gap-map/<ID>.md`; após migração, não edite `GAP-MAP.md` para registrar lacuna.
- Profundidade máxima `main -> integração -> pilha` (2 níveis; livre dentro de `integration/<slug>`, reporte acima de 4 camadas). Ao mergear o pai (squash), faça `git rebase --onto` no filho e troque a base do PR para `main`. O PR de fase junta itens da mesma fase; fora disso vai à caixa.

---

## Texto integral do raiz anterior (movido em 2026-12-02, sem alteração de regra)

> O `CLAUDE.md` raiz foi reduzido ao índice que o dono escreveu em 29/11 (lacuna `L-20261201-235241-0d00`; opção do
> dono em 02/12: "PR com regras restauradas (Recomendado)"). Abaixo está o raiz como estava na `main` em 02/12, linha
> por linha; só os títulos desceram um nível. O resumo de 29/11 (seção acima) e o índice do raiz apontam para cá:
> **em divergência, vale o raiz atual (2026-12-18); este texto fica como detalhe e história.**

Monorepo: `server/` (Express + Prisma, **camadas estritas**) e `my-app/` (Next.js Pages Router).
As regras pesadas vivem nos docs abaixo — este arquivo é só a orientação sempre-ativa que aponta pra eles:

- **Plano (estado, fila, régua, destino):** vault `docs/plano/` — gere e leia `docs/plano/_INDEX.md` (`node scripts/plano-vault.mjs index`; não versionado) → a nota do nó →
  só o trilho/rejeitada que ela linka (protocolo em `docs/plano/README.md`). **É o único plano do projeto**: o SDD e os
  planos/roadmaps/backlogs antigos foram removidos (`docs/plano/REMOVIDOS-2026-12-02.md`); **não crie plano, roadmap nem lista
  paralela fora de `docs/plano/`** (trabalho novo = nó em `docs/plano/nos/`). Citação antiga "master map §N"/"SDD §N" resolve em `docs/plano/_ANCORAS.md`.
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
- **Dúvida de regra de produto (dono, 2026-12-03 — `docs/plano/decisoes/D-2026-12-03-ODOO-REFERENCIA-DE-REGRA.md`):**
  antes de pausar, rode a skill `consulta-odoo`; ela diz quando o Odoo responde e quando a pausa continua.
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

### ⛔ A bancada de auditoria foi DESLIGADA em 2026-08-09 (decisão do dono)

Removidos `docs/audit/`, `bancada-gate.mjs`, `review-ledger-check.mjs` e os passos do `ci.yml`. **Não os recrie.**

**Moratória REVOGADA (dono, 2026-12-02, `D-2026-12-02-MORATORIA-REVOGADA`):** a antiga regra permanente — enquanto
houver item do Bloco A com **oráculo externo** aberto há mais de 14 dias, não montar aparato de auditoria novo (nem gate,
nem rodada, nem revisor) — não vale mais. Aparato novo entra como nó do plano; o limite anti-laço do T3 continua.
Histórico — as exceções abaixo foram ratificadas enquanto a moratória valia e seguem valendo pelas próprias decisões:
Exceção ratificada (dono, 2026-10-13): o gate estático de fronteiras `check:arch` (`ADR-ARCH-BOUNDARIES.md` §4) —
lê o código como o `tsc`; não reabre bancada, rodada nem revisor. Idem (dono, 2026-10-23, F-OBS-8 de
`PRE-ADR-OBSERVABILIDADE.md`): `no-console` no ESLint do server, no job de lint que já roda. Idem (dono,
2026-10-23, F-OBS-13/14 de `ADR-OBSERVABILIDADE.md`): `catch` silencioso no ESLint do server (com o ledger de
dívida que já existe) e o teste que descobre `jobs/*Scheduler.ts` e reprova scheduler sem caso de alerta.
Idem (dono, 2026-10-28, `D-2026-10-28-FLUXO-AUTONOMO`): o `revisor-independente` roda **só em PR vermelho de código**
(`scripts/classe-risco.mjs` → `revisor: obrigatório`; `.md` da área do dono vai ao lote sem ele; ADR e outros `.md` vermelhos pedem PASS, `D-2026-12-11` §4), com o veredito lido pela
tabela de merge do `maestro.md`, em até 2 rodadas por PR, a 2ª só no diff novo (`D-2026-11-06-REVISAO-CONVERGENCIA`, emendada pela `D-2026-12-11` §5).
Idem (dono, 2026-12-01, F-VH-4 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`): um passo no job que já roda o
`check:arch` do `my-app` compara a contagem da `U10` no baseline com a da base do PR
(`scripts/baseline-so-encolhe.mjs`); só a `U10`.
Idem (dono, 2026-12-02, F-MR-4=a de `METODO-REGUA-DE-MERGE-brief.md`): um teste em `scripts/classe-risco.test.mjs`, no job
`scripts-tests` que já roda, varre `git ls-files` e reprova arquivo de código sensível (importa a pasta `accounting/dfe`
ou lib de assinatura, ou tem nome de auth, token, pagamento, migração, assinatura, certificado, PSC ou Reinf) que não
casa a `LOTE_DURO` nem a `LOTE_CONFERIDO`; a `LOTE_CONFERIDO` só encolhe. Não é aparato de auditoria novo: é teste da régua.

**Citação a `docs/audit/**` em comentário de teste, ADR ou doc é HISTÓRICA** — o caminho não existe
mais; use `git show b617d8f1:<caminho>` se precisar.

**Regras path-scoped (CLAUDE.md aninhado — carregam só ao editar cada subtree):**
- `server/CLAUDE.md` — gates de camada backend (cadeia Route→…→Prisma, DTO/factory/soft-delete, gate dentro do tx).
- `my-app/CLAUDE.md` — gates de frontend (reuse canônico, `neutral-*`/`rounded-2xl`, `withAuth`+build de produção) + regras de teste (vitest, shim de `React` global).

### STOP — reflexo obrigatório ANTES de qualquer planejamento ou código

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

### Antes de escrever código — reflexo obrigatório

**1. Confira se o canônico já existe antes de criar** — para achar código (onde está, quem chama,
o que quebra), comece pelo codebase-memory (`cbm_compact.py`; `search_graph`, `semantic_query`, `trace_path`, `detect_changes`);
Grep quando ele não achar ou para texto literal (dono, 2026-12-18, `D-2026-12-18-LEITURA-BARATA`). **[CBM-001]: o cbm localiza, não prova** — toda conclusão sobre o que o código *faz* se
confirma lendo o arquivo/teste. Tabela e regra integral em `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md`.

**2. Reuse o canônico** listado no §0 (GenericTable, Modal, StandardPagination, AnalyticsDashboard,
CrmPipelineService…). Bespoke só com divergência de **shape ou posse** sancionada pelo critério de reuso,
justificada no relatório.

**3. Padrão de camada não é over-engineering**: Route→Controller→Service→Repository→Prisma
(+ Policy), Factory, DTO Zod, soft-delete e rota em 2 toques são requisito (Contrato §2/§3). O minimalismo
morde só no código solto; em dúvida, **o contrato prevalece**.

### Como propor solução (dono, 2026-11-21 — `docs/plano/decisoes/D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL.md`)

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

### Gates rápidos (o resto está no contrato)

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
  Desde 02/12/2026 (MR-5, fork F-MR-6 = a), instrumentação e correção saem num PR só nos dois níveis: `test:` e
  depois `fix:`.

### Higiene de contexto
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

### Recursos da máquina (dono, 2026-11-04 — `docs/plano/decisoes/D-2026-11-04-RECURSOS-LOCAIS.md`)
- **Worktree nova:** `node scripts/worktree-deps.mjs` (depósito compartilhado por lockfile), não `npm ci`. Remover worktree
  com `git worktree remove`, nunca `rm -rf`.
- **Sessão aberta por sessão não abre outra:** propõe o cartão. Prefira continuar a sessão que tem o contexto (`SendMessage`).
- **Onde roda (emenda R3, 04/11):** tarefa curta na mesma worktree, sem instalação → **subagente**; tarefa que o dono
  acompanha à parte → **sessão** (cartão); trabalho pesado → **sessão na nuvem**, quando o dono pedir. Fan-out: até
  **3 subagentes** simultâneos e **3 cartões** por turno. Trabalho pesado: **2 vagas por máquina** (`scripts/heavy-slot.cjs`).
- **Cache de prompt (1 h):** pausa longa no meio da tarefa → handoff e feche. Brief aponta arquivos, não cola conteúdo;
  saída de comando com `tail`/`grep`.

### Ficha, conflito e limites de PR (dono, 2026-12-11)
Texto integral: `docs/plano/decisoes/D-2026-12-11-FILA-E-FICHA-DE-PR.md`. **Prevalece sobre as duas seções seguintes** ("Branch de
integração" e "Pilhas e tamanho"), que só valem para `integration/*` aberta antes do merge dessa decisão.

### Merge por classe de risco (dono, 2026-10-28)
Quem mergeia o quê: tabela "Quem mergeia", abaixo (veio do `CLAUDE.md` em 2026-12-18, sem mudança). O que fazer com cada PR vermelho: tabela do passo 2 do
`.claude/prompts/maestro.md`. Origens, em `docs/plano/decisoes/`: `D-2026-10-28-FLUXO-AUTONOMO.md`,
`D-2026-11-10-METODO-FABLE-5-2.md`, `D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md` (§3-A, §3-B e emenda de 09/12, do listener),
`D-2026-12-11-FILA-E-FICHA-DE-PR.md` (§3, executor único, e §4, classes).

**Quem mergeia.** A classe sai de `node scripts/classe-risco.mjs pr <n>`. Sempre: CI todo verde, sem conflito, fora de draft. Fora desta tabela, ninguém.

| Quem | Pode mergear |
|---|---|
| Maestro (`maestro.md`, passo 2) | Verde. Vermelho `lote: não` com PASS no SHA de cabeça. Vermelho `lote: sim` só com o número confirmado pelo dono |
| Rotina T3 "Merge do verde" (§3-B) | O mesmo da maestro, menos o `lote: sim`; nunca Dependabot; até 5 por rodada |
| Rotina T3 "Merge do lote do dono" (§3-A) | Só o PR que o dono citou por número na fila, no mesmo SHA; com `revisor: obrigatório`, PASS nesse SHA; até 5 por rodada |
| `scripts/merge-listener.mjs` (sem IA) | Verde, ou vermelho `lote: não` com status `revisao` verde no SHA de cabeça; com ficha completa; `main` (merge queue) ou `integration/*`; nunca Dependabot; até 5 por execução, 20 por dia |
| Sessão que coordena um tema | Só para dentro da sua `integration/<slug>`; vermelho de código, só com PASS |
| Qualquer outra sessão ou subagente | Nunca, nem verde |

**Um executor só:** com o segredo `MERGE_LISTENER_TOKEN`, `MERGE_LISTENER_ON=true` e `MERGE_LISTENER_DRY_RUN=false`, quem mergeia é o robô; a maestro e a "Merge do verde" param de mergear, e `lote: sim` segue com o dono (`D-2026-12-11-FILA-E-FICHA-DE-PR` §3 e §7).
Vermelho `lote: sim` ou sem linha na tabela do `maestro.md` → lote diário do dono. §3-A e §3-B: `D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md`.

### Branch de integração e GAP-MAP por feature (dono, 2026-11-10 — `docs/plano/decisoes/D-2026-11-10-BRANCH-DE-INTEGRACAO-E-GAP-MAP-POR-FEATURE.md`)
- **Feature/tema com 2+ PRs** (mesmo nó, mesma faixa, arquivos em comum) usa `integration/<slug>`: os PRs formam uma **pilha
  nativa (`gh stack init --base integration/<slug>`, `submit`, `merge`)** com a integração como base, livre dentro dela (o GitHub
  rebaseia os de cima; sem `rebase --onto` manual; piloto testou 2 camadas); a sessão que coordena o tema mergeia neles com CI verde (vermelho de código, só com PASS da revisão); a `main` só recebe **um** PR
  `integration/<slug>` → `main` quando a feature fecha (classe de risco normal: verde → maestro, vermelho → lote do dono).
- **PR isolado, sem irmãos, vai direto para a `main`** (regra abaixo, de 08/11). **A Faixa 1 de estruturas implícitas fica
  fora da integração:** ela segue direto na `main` pela `D-2026-11-10-FAIXA1-MERGE-LIVRE`.
- **GAP-MAP:** o `GAP-MAP.md` vira índice/glossário gerado; cada achado tem o seu fragmento `docs/gap-map/<ID>.md` (padrão
  towncrier: um arquivo por achado, nenhum PR edita o índice), e a lacuna é uma máquina de estados com estado derivado de
  comando. **Depois da migração, não edite o `GAP-MAP.md` para registrar lacuna** (BRIEF pendente, só roda quando a Faixa 1
  fechar; até lá valem a regra antiga e o escritor único da Faixa 1). Detalhe e sequência na decisão.

### Pilhas e tamanho de PR (dono, 2026-11-08; emendado em 2026-11-10 acima e em 2026-11-25)
- **Branch longa, poucos PRs** (dono, 25/11: "1 teste bem feito valha mais que 100 testes pequenos diários" —
  `docs/plano/decisoes/D-2026-11-25-BRANCH-LONGA-E-TURNOS.md`): o trabalho vive na `integration/<slug>`; o PR é **por fase
  que se testa junta**, nasce em draft e sai dele com CI verde; **cada item do BRIEF ou lacuna é um commit** com o id no
  título. PR-0 de contrato segue próprio. Lacuna P0 ou com gatilho `vazamento` sai em PR próprio, direto na `main`.
- **Turnos:** de dia o maestro (08:00, agendado) abre as sessões que implementam; a revisão de PR vermelho de código é de
  hora em hora desde 11/12 (`.claude/prompts/revisor-noturno.md`), em fatias de até 4 commits de item mais uma passada
  integrada. A passagem entre os dois fica em `<git-common-dir>/turno/`.
  **Emenda de 03/12:** a revisão ganhou a janela das 12:00 e todo PR sai de cada rodada com um próximo passo e um
  responsável (revisão, correção, merge, pergunta ao dono): `docs/plano/decisoes/D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md`.
  Papéis em `.claude/agents/` (dono, 29/11): `planejador` (Fable), `implementador` (Sonnet) e `revisor-independente` (Opus; exceção: filho do plano B do revisor da noite fora da frente fiscal, `D-2026-12-02-REVISOR-FILHO-SONNET`);
  `classificador` e qualquer busca/leitura/coleta em Haiku.
- **Profundidade máxima entre a `main` e o resto: 2** (`main` → integração → pilha). Dentro de uma `integration/<slug>` a pilha é livre
  (acima de 4 camadas, reporte no lote). **Fora de integração**, filho sobre pai não mergeado continua proibido; a raiz entra primeiro.
- Dependência que não cabe em 2 níveis fora de integração: separe o contrato em PR próprio, que entra antes.
- **O PR de fase junta os itens da mesma fase, não tarefa de outro tema:** o que não é do BRIEF ou do grupo vai à caixa.
- Ao mergear o pai (squash), rebaseie o filho com `git rebase --onto` e troque a base do PR para a `main` antes de nova rodada de CI.

### Gates de envio [OPS-001] — antes de fechar resposta/relatório/PR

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

### Política de raciocínio [T1–T8]

Objetivo sob a letra, claim checável, regra vale primeiro pra você, patch não rewrite, vieses nomeados —
lista e detalhe em `docs/operating-manual/REASONING-TRAITS.md` (resumo em `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md`).
