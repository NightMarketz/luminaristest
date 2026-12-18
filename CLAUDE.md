# Luminaris — Orientação do Agente

Monorepo: `server/` (Express + Prisma, **camadas estritas**) e `my-app/` (Next.js Pages Router).
As regras detalhadas vivem nos docs abaixo — este raiz mantém o índice ativo (teto F-3.2 ≤ 120 linhas). O texto integral de cada regra resumida aqui está em `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md` (em divergência, vale o detalhe); arquivo citado sem caminho vive em `docs/operating-manual/` (decisões `D-…` em `docs/plano/decisoes/`, prompts em `.claude/prompts/`, ADR em `docs/adr/`, `_OPERATING-GATES.md` em `.claude/skills/`, `AGENTS.md` na raiz; `legal.py`, `vault-search.mjs`, `cbm_compact.py` e os `*_ptc.py` são ferramentas da máquina, fora do repositório):

- **Plano (`docs/plano/`):** gere/leia `docs/plano/_INDEX.md` (`node scripts/plano-vault.mjs index`; não versionado) → nota do nó → trilho/rejeitada linkada (`docs/plano/README.md`). **É o único plano do projeto**: o SDD e os planos/roadmaps/backlogs antigos foram removidos (`docs/plano/REMOVIDOS-2026-12-02.md`); **não crie plano, roadmap nem lista paralela fora de `docs/plano/`** (trabalho novo = nó em `docs/plano/nos/`). Citação antiga "master map §N"/"SDD §N" resolve em `docs/plano/_ANCORAS.md`.
- **Memória durável (ObsidianVault + auto-memória, mesmo peso — `AGENTS.md`):** pre-flight em `c:\Users\smurf\ObsidianVault\30 Projects\Luminaris\MEMORY.md` + `vault-search.mjs` (`vault_ptc.py` local).
- **Arquitetura e qualidade:** `.claude/skills/_ARCHITECTURE-CONTRACT.md` · `docs/adr/INDEX.md` · `docs/adr/ADR-ARCH-BOUNDARIES.md` (`npm run check:arch`) · `.claude/skills/_REUSE-CRITERION.md` · `docs/adr/ADR-OBSERVABILIDADE.md` · `docs/claude-skills/GENERATION_CONTRACTS.md`.
- **Disciplina operacional (`OPS-001..007`):** `.claude/skills/_OPERATING-GATES.md` · `PORTABLE-GUIDE.md` · `REASONING-TRAITS.md` · `MODEL-TUNING.md` (delegar pouco, sem scaffolding genérico de verificação, guarda de recall).
- **Verificação legal/fiscal (`VERIFICACAO-LEGAL.md`):** pesquise antes no acervo `ctresb/leis` (`legal.py`); fonte oficial só com evidência de texto mais novo; detalhe de oráculo em `ORACLE-DEFICIT.md`.
- **As 5 sessões (`sessao-planejamento` → `sessao-feature` · `sessao-instrumentacao` → `sessao-correcao` · `sessao-integracao`):** escolha pela natureza do trabalho e exija autorização citável (`ORCH-006`; `executa` cobre o BRIEF inteiro — `D-2026-10-28-FLUXO-AUTONOMO.md`). Feature nova com BRIEF novo (alcance no template) exige DoR válido com 3+ critérios (`Dado / Quando / Então` ou checklist binário; `docs/operating-manual/DOR-TEMPLATE.md`) antes de gerar código; se faltar, pare e peça o DoR primeiro (exceção: bugfix em `sessao-correcao` com teste-guarda vermelho).
- **Lacuna fora do escopo:** não fica no relatório — registre com `node scripts/lacunas.mjs add` (matriz 6 eixos, meta = P0+P1+P2 fiscal) e rode `pulso` (`CLAUDE-RAIZ-DETALHE.md`).
- **Gate humano / dado externo (`RUNBOOK-FORMAT.md`):** sem sessão de agente; assinatura e julgamento são do dono (exceções em `CLAUDE-RAIZ-DETALHE.md`).

## ⛔ Bancada desligada (2026-08-09) e escopo aninhado
- `docs/audit/`, `bancada-gate.mjs` e `review-ledger-check.mjs` foram removidos (`git show b617d8f1:<caminho>`) e não são recriados. **A moratória de aparato de auditoria novo (Bloco A com oráculo externo aberto >14d) foi revogada em 02/12** (`D-2026-12-02-MORATORIA-REVOGADA`): gate, hook ou revisor novo entra como nó do plano; o limite anti-laço do T3 continua. As antigas exceções (`check:arch`, `no-console`, scheduler/catch, `revisor-independente` em PR vermelho, `U10` no baseline do `my-app`, guarda da `LOTE_DURO`, e as quatro peças da `D-2026-12-01-ADOCAO-REVISAO`: `REVIEW.md`, SAST, hook pre-push, contador de desfechos) seguem pelas próprias decisões (`CLAUDE-RAIZ-DETALHE.md`).
- **Path-scoped:** `server/CLAUDE.md` (camadas backend/tx) · `my-app/CLAUDE.md` (FE canônico, `neutral-*`, vitest).

## STOP — reflexo binário (DynamicTable × Prisma)
| O dado/módulo é… | Tecnologia |
|---|---|
| Tabela que o usuário cria/configura em runtime (CRM, formulários, fluxos customizados) | **DynamicTable** (preset + plugin) |
| Núcleo que a **lei desenha igual para todos** + atomicidade multi-tabela / volume / imutabilidade | **Prisma first-class** (Model + Service + Repo + Policy) |

Em dúvida → DynamicTable + ponte `postEntry` (`ADR-PERSISTENCE-BOUNDARY`). **Nunca** injete serviço Prisma em `DynamicTableService`/`RuleContext`/`RulePlugin` nem faça integração cross-módulo no motor de plugins (`.claude/skills/_ARCHITECTURE-CONTRACT.md §2.1`). "Precisa de consistência" sozinho **não** manda para Prisma — o motor deve entregá-la (G1–G5).

**Se você está prestes a:**
- Injetar qualquer serviço Prisma (`PostingService`, `PayrollService`…) em `DynamicTableService`, `RuleContext` ou `RulePlugin` → **PARE. Design errado.**
- Modificar `DynamicTableService.ts` para integrar dois módulos → **PARE. Design errado.**
- Modelar uma entidade contábil/legal como linha de DynamicTable → **PARE. Design errado.**
- Fazer integração cross-módulo dentro do motor de plugins → **PARE. Isso sobe ao nível de controller/route/serviço de integração.**

## Antes de escrever código e como propor solução
1. **Confira se o canônico já existe antes de criar** — para achar código, comece pelo `cbm_compact.py busca|ler|outline|impacto|afetados` (índice da `origin/main`); Grep quando ele não achar ou para texto literal (`D-2026-12-18-LEITURA-BARATA`). `[CBM-001]` o grafo localiza, não prova — confirme no arquivo/teste (`CLAUDE-RAIZ-DETALHE.md`).
2. **Reuse o canônico (§0)** e respeite **Route→Controller→Service→Repository→Prisma (+ Policy)**, Factory, DTO Zod e soft-delete (contrato prevalece).
3. **Solução estrutural (`D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL`):** proponha e recomende sempre a opção estrutural (ou versão incremental dela); remendo só como contenção declarada na caixa (`CLAUDE-RAIZ-DETALHE.md`).

## Gates rápidos
- `cd server && npx tsc --noEmit` · `cd my-app && npx tsc --noEmit` (nunca avance vermelho) · `neutral-*` (nunca `zinc-*`), `rounded-2xl`/`3xl`, zero `any` evitável.
- **Testes só com escopo (`docs/operating-manual/TESTES.md`):** `npx jest <caminho> --selectProjects unit` (caminho antes da flag), integração com `--runInBand`, `npx vitest run <caminho>`, ou `npm run test:changed` (`FULL_SUITE=1` bloqueado por padrão). Telas com `withAuth` → build de produção.
- Tocou `.claude/skills/**` → `node .claude/skills/skill-audit/skill-audit.mjs run` (0 findings; SG-005 em `CLAUDE-RAIZ-DETALHE.md`). Cerimônia por risco: `[OPS-006]`.

## Higiene de contexto, PTC local e recursos da máquina
- **Sessão e cliente:** limite ~180k tokens (ou pausa >60m com >150k) → feche etapa com handoff e abra sessão nova. Use **CLI puro / `sdk-ts`** (`~30k–39k` de prefixo) quando não precisar de `Artifact`/`Visualize`/Chrome (`t3-code` fica em `~80,9k` vs `~89,9k–110,3k` do `claude-desktop`).
- **Leitura e PTC local (`Shared/frota/PTC-GUIA.md`):** nunca releia arquivo grande já no contexto nem encadeie `Read`/`Grep` inteiros. Use `python "C:/Users/smurf/OpenBot/Shared/frota/luminaris_ptc.py" resumo|lacunas|pacote|pr-check` em vez de `lacunas.mjs list --json`, e `cbm_compact.py outline|ler|contexto --budget 1200` antes de `Read` (`offset`/`limit <= 120`). Nenhum comando devolve mais de ~8 mil caracteres sem filtro; PR se lê pelas funções mudadas (`Shared/frota/revisao/ler-mudancas.mjs <worktree>`); cada PR, revisado ou implementado, em contexto novo (`D-2026-12-18-LEITURA-BARATA`).
- **Modelos e papéis (`.claude/agents/`):** `implementador` (**Sonnet**), `planejador` (**Fable**), `classificador` e qualquer subagente de busca/leitura cega/coleta (**Haiku**; só acha, nunca julga), `revisor-independente` (**Opus**, obrigatório em PR fiscal/contábil/arquitetural; exceção: filho do plano B do revisor da noite fora da frente fiscal, `D-2026-12-02-REVISOR-FILHO-SONNET`); `test/build` mecânico em **Sonnet**.
- **Máquina (`D-2026-11-04-RECURSOS-LOCAIS`):** no tronco `Downloads\Luminaris` só roda `git pull --ff-only`; ninguém edita ali. Worktree nova: `just wt-new <dev|ci-fix|review|scratch> <nome>` em `Shared/frota` (as do T3 nascem pelo T3); dependências por `node scripts/worktree-deps.mjs`, nunca `npm ci`. Remover: `just wt-rm` ou `git worktree remove`, nunca `rm -rf` (segue a junção e apaga o depósito compartilhado). Nenhuma sessão faz faxina de worktree alheia: isso é da tarefa das 07:00. Até 3 subagentes/3 cartões; trabalho pesado em `scripts/heavy-slot.cjs` (2 vagas).

## Merge, branch longa (`D-2026-11-25-BRANCH-LONGA-E-TURNOS`) e turnos
- **Quem mergeia.** A classe sai de `node scripts/classe-risco.mjs pr <n>`. Sempre: CI todo verde, sem conflito, fora de draft. Fora desta tabela, ninguém.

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

- **Ficha antes do código (`D-2026-12-11-FILA-E-FICHA-DE-PR` §2):** abra o PR em draft com commit vazio e a seção `## Ficha` do modelo preenchida; mudou o plano, atualize. Concluída = mergeada.
- **Um PR = uma entrega:** sai da `main` e volta para ela, 1 commit por item, até 15 arquivos e 800 linhas (gerados não contam; passou, divida ou explique). `integration/<nome>` só quando uma peça sozinha quebraria a `main`: 1 aberta, até 5 dias. Até 10 PRs abertos contando draft (P0/`vazamento` fora da conta), depois da limpeza da fila.
- **Conflito não bloqueia:** vai à "Correção de PR", que mantém as duas intenções pelas fichas; o resultado passa pelo revisor, mesmo verde. Gerado se recria, não se junta à mão. Revisão: até 2 rodadas.
- Turno dia = `maestro.md` (08:00); revisão = `revisor-noturno.md` (de hora em hora); todo PR sai de cada rodada com um próximo passo e um responsável (`D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO`); passagem em `<git-common-dir>/turno/`. Detalhe de pilhas e `GAP-MAP` em `CLAUDE-RAIZ-DETALHE.md`.

## Regras que ficam no raiz (texto literal do raiz anterior, restaurado em 2026-12-02)
- **Pilhas:** PR em cima de PR é proibido, também dentro de `integration/*`; a raiz entra primeiro (`D-2026-12-11` §2).
- **Sessão aberta por sessão não abre outra:** propõe o cartão. Prefira continuar a sessão que tem o contexto (`SendMessage`).
- **Como propor:** "remendo × tudo de uma vez" é dilema falso — grande ou arriscada, gere a versão incremental da estrutural antes de pensar em remendo.
- **Gates:** Não repita gate sem ter editado o código que ele cobre.
- **Escolha de rotina × fork (dono, 2026-11-10 — `docs/plano/decisoes/D-2026-11-10-METODO-FABLE-5-2.md`):** escolha de
  rotina a sessão faz e declara no PR ("Escolhas tomadas"); pausa e pergunta só em fork de produto, de lei, de
  arquitetura ou irreversível; na dúvida entre rotina e fork, é fork; campo de formulário com placeholder continua
  parando a sessão.
- **Dúvida de regra de produto (dono, 2026-12-03 — `docs/plano/decisoes/D-2026-12-03-ODOO-REFERENCIA-DE-REGRA.md`):**
  antes de pausar, rode a skill `consulta-odoo`; ela diz quando o Odoo responde e quando a pausa continua.
- **Geradoras congeladas (dono, 2026-11-10, mesma decisão):** as skills geradoras e o pipeline orquestrador →
  implementador → revisor não são invocados nem mantidos; valem o Contrato e os exemplos de referência. O `skill-audit`
  continua gate.
- **Achado fora da meta (dono, 01/12):** `add --pai` não recusa mais a filha fora da meta — ela entra na **caixa de
  expansão** (visão derivada, `list --expansao`; o maestro não a despacha, o `triar` não a manda ao dono, `paradas` não a
  conta) — `docs/plano/decisoes/D-2026-12-01-CAIXA-DE-EXPANSAO.md`.
- **Custo e trava da Linha de defeitos (dono, 2026-12-02 — `docs/plano/decisoes/D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md`):**
  no máximo 3 despachos por lacuna (o 4º pedido vira `com-dono`), 8 sessões por dia abertas pela Linha e posse de lacuna
  por 12 h; com mais de 5 itens `aprovar-merge` abertos, ou com o mais velho há mais de 2 dias, a rotina que despacha só
  drena. Mecânica em OPS-007 (itens 7 e 8) e OPS-005 (item 7) de `.claude/skills/_OPERATING-GATES.md`.

## Gates de envio [OPS-001..002] e Política [T1–T8]
- **[OPS-001] 5 perguntas binárias (com artefato no texto):** (1) responde ao objetivo sob a letra? (2) todo claim traz grau (`verificado`/`inferido`/`assumido`)? (3) citou o caso adversarial tentado? (4) citou checagem que teria falhado? (5) 2 primeiras linhas entregam verdade + risco?
- **[OPS-002]:** travou 2× sem fato novo → pare e rode checagem executável (`_OPERATING-GATES.md`).
- **[T1–T8]:** objetivo sob a letra, claim checável, regra vale primeiro pra você, patch não rewrite, vieses nomeados (`REASONING-TRAITS.md`).
