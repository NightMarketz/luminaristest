# Luminaris — Orientação do Agente

Monorepo: `server/` (Express + Prisma, **camadas estritas**; regras em `server/CLAUDE.md`) e `my-app/` (Next.js Pages Router; regras em `my-app/CLAUDE.md`).
Este raiz traz a regra vigente (teto F-3.2 ≤ 120 linhas); `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md` traz o detalhe e a história. **Em divergência, vale este raiz.** Arquivo citado sem caminho vive em `docs/operating-manual/`; decisão `D-…` em `docs/plano/decisoes/`, prompt em `.claude/prompts/`, ADR em `docs/adr/`, arquivo `_*.md` em `.claude/skills/`. `legal.py`, `vault-search.mjs`, `cbm_compact.py` e os `*_ptc.py` são ferramentas da máquina, fora do repositório.

## Onde está cada coisa
- **Plano:** gere `docs/plano/_INDEX.md` (`node scripts/plano-vault.mjs index`; não versionado) → nota do nó → trilho/rejeitada linkada (`docs/plano/README.md`). É o único plano: **não crie plano, roadmap nem lista fora de `docs/plano/`**; trabalho novo = nó em `docs/plano/nos/`. Citação "master map §N"/"SDD §N" resolve em `docs/plano/_ANCORAS.md`.
- **Memória durável (`AGENTS.md`):** antes de planejar, leia `c:\Users\smurf\ObsidianVault\30 Projects\Luminaris\MEMORY.md`, busque com `vault-search.mjs` (`vault_ptc.py`) e use a auto-memória, com o mesmo peso.
- **Arquitetura:** `_ARCHITECTURE-CONTRACT.md` · `_REUSE-CRITERION.md` · `docs/adr/INDEX.md` · `ADR-ARCH-BOUNDARIES.md` (`npm run check:arch`) · `ADR-OBSERVABILIDADE.md` · nomes e caminhos por camada em `docs/claude-skills/GENERATION_CONTRACTS.md`.
- **Operação (`OPS-001..007`):** `_OPERATING-GATES.md` · `REASONING-TRAITS.md` · `MODEL-TUNING.md` · `PORTABLE-GUIDE.md`.
- **Lei e fiscal (`VERIFICACAO-LEGAL.md`):** pesquise antes no acervo `ctresb/leis` (`legal.py`); fonte oficial só com evidência de texto mais novo. Auditoria não substitui oráculo (`ORACLE-DEFICIT.md`).

## STOP — DynamicTable × Prisma
| O dado/módulo é… | Tecnologia |
|---|---|
| Tabela que o usuário cria/configura em runtime (CRM, formulários, fluxos customizados) | **DynamicTable** (preset + plugin) |
| Núcleo que a **lei desenha igual para todos** + atomicidade multi-tabela / volume / imutabilidade | **Prisma first-class** (Model + Service + Repo + Policy) |

Em dúvida → DynamicTable + ponte `postEntry` (`ADR-PERSISTENCE-BOUNDARY`). "Precisa de consistência" sozinho **não** manda para Prisma: o motor deve entregá-la (G1–G5).

**PARE, design errado (`_ARCHITECTURE-CONTRACT.md` §2.1), se for:**
- injetar serviço Prisma (`PostingService`, `PayrollService`…) em `DynamicTableService`, `RuleContext` ou `RulePlugin`;
- mudar `DynamicTableService.ts` ou usar o motor de plugins para integrar módulos: isso sobe ao controller/route/serviço de integração;
- modelar entidade contábil/legal como linha de DynamicTable.

## Antes de começar
- **Sessão pela natureza do trabalho:** `sessao-planejamento` → `sessao-feature` · `sessao-instrumentacao` → `sessao-correcao` · `sessao-integracao`. Exige autorização citável do dono (`ORCH-006`); `executa` cobre o BRIEF inteiro (`D-2026-10-28-FLUXO-AUTONOMO`).
- **Feature nova com BRIEF novo** (alcance em `DOR-TEMPLATE.md`): sem DoR válido com 3+ critérios (`Dado / Quando / Então` ou checklist binário), pare e peça o DoR. Exceção: bugfix em `sessao-correcao` com teste-guarda vermelho.
- **Rotina × fork (`D-2026-11-10-METODO-FABLE-5-2`):** escolha de rotina você faz e declara no PR ("Escolhas tomadas"). Pare e pergunte só em fork de produto, lei, arquitetura ou irreversível; na dúvida, é fork. Campo de formulário com placeholder para a sessão.
- **Dúvida de regra de produto:** antes de pausar, rode a skill `consulta-odoo` (`D-2026-12-03-ODOO-REFERENCIA-DE-REGRA`).
- **Gate humano e dado externo (`RUNBOOK-FORMAT.md`):** sem sessão de agente; assinatura e julgamento são do dono (exceções no detalhe).
- **Lacuna fora do escopo:** registre com `node scripts/lacunas.mjs add` (matriz de 6 eixos; meta = P0+P1+P2 fiscal) e rode `pulso`; não a deixe só no relatório. Filha fora da meta (`add --pai`) vai à caixa de expansão (`D-2026-12-01-CAIXA-DE-EXPANSAO`).
- **Sessão aberta por sessão não abre outra:** propõe o cartão. Prefira continuar a sessão que tem o contexto (`SendMessage`).
- **Não use nem recrie:** as skills geradoras e o pipeline orquestrador → implementador → revisor estão congelados (valem o Contrato e os exemplos; `skill-audit` continua gate). A bancada de auditoria (`docs/audit/`, `bancada-gate.mjs`, `review-ledger-check.mjs`) foi removida. Gate, hook ou revisor novo entra como nó do plano (`D-2026-12-02-MORATORIA-REVOGADA`).

## Escrever código e propor solução
1. **Confira se o canônico já existe:** comece pelo `cbm_compact.py busca|ler|outline|impacto|afetados` (índice da `origin/main`); Grep quando ele não achar ou para texto literal (`D-2026-12-18-LEITURA-BARATA`). `[CBM-001]` o grafo localiza, não prova: confirme no arquivo/teste.
2. **Reuse o canônico (Contrato §0)** e respeite **Route→Controller→Service→Repository→Prisma (+ Policy)**, Factory, DTO Zod e soft-delete. Entre enxugar e seguir a camada, vale o contrato.
3. **Proponha e recomende a solução estrutural (`D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL`).** Grande ou arriscada → a versão incremental dela; "remendo × tudo de uma vez" é dilema falso. Remendo só como contenção declarada na caixa.

## Gates rápidos
- `cd server && npx tsc --noEmit` · `cd my-app && npx tsc --noEmit`: nunca avance vermelho. `neutral-*` (nunca `zinc-*`), `rounded-2xl`/`3xl`, zero `any` evitável.
- **Teste só com escopo (`TESTES.md`):** `npx jest <caminho> --selectProjects unit` (caminho antes da flag), integração com `--runInBand`, `npx vitest run <caminho>` ou `npm run test:changed`. Suíte inteira é do CI (`FULL_SUITE=1` bloqueado por padrão). Tela com `withAuth` → build de produção. Não repita gate sem ter editado o código que ele cobre.
- Tocou `.claude/skills/**` → `node .claude/skills/skill-audit/skill-audit.mjs run` com 0 findings (SG-005 no detalhe). Cerimônia por risco: `[OPS-006]`.

## Higiene de contexto e máquina
- **Sessão:** ~180k tokens, ou pausa >60m com >150k → handoff e sessão nova. Cada PR, revisado ou implementado, em contexto novo. Sem precisar de `Artifact`/`Visualize`/Chrome, use CLI puro ou `sdk-ts` (prefixo menor).
- **Leitura (`Shared/frota/PTC-GUIA.md`):** não releia arquivo grande já no contexto nem encadeie `Read`/`Grep` inteiros. `cbm_compact.py outline|ler|contexto --budget 1200` antes de `Read` (`offset`/`limit <= 120`); `python "C:/Users/smurf/OpenBot/Shared/frota/luminaris_ptc.py" resumo|lacunas|pacote|pr-check` em vez de `lacunas.mjs list --json`; PR pelas funções mudadas (`Shared/frota/revisao/ler-mudancas.mjs <worktree>`). Nenhum comando devolve mais de ~8 mil caracteres sem filtro.
- **Modelos e papéis (`.claude/agents/`):** `planejador` **Fable** · `implementador` e test/build mecânico **Sonnet** · `classificador` e todo subagente de busca/leitura/coleta **Haiku** (só acha, nunca julga) · `revisor-independente` **Opus**, obrigatório em PR fiscal/contábil/arquitetural (exceção: `D-2026-12-02-REVISOR-FILHO-SONNET`).
- **Máquina (`D-2026-11-04-RECURSOS-LOCAIS`):** no tronco `Downloads\Luminaris` só roda `git pull --ff-only`; ninguém edita ali. Worktree nova: `just wt-new <dev|ci-fix|review|scratch> <nome>` em `Shared/frota` (as do T3 nascem pelo T3); dependências por `node scripts/worktree-deps.mjs`, nunca `npm ci`. Remover: `just wt-rm` ou `git worktree remove`, nunca `rm -rf` (segue a junção e apaga o depósito compartilhado). Não faça faxina de worktree alheia. Até 3 subagentes/3 cartões; trabalho pesado em `scripts/heavy-slot.cjs` (2 vagas).

## PR, merge, deploy e turnos (`D-2026-12-11-FILA-E-FICHA-DE-PR`)
- **Ficha antes do código:** PR em draft com commit vazio e a seção `## Ficha` preenchida; mudou o plano, atualize. Concluída = mergeada.
- **Um PR = uma entrega:** sai da `main` e volta para ela, 1 commit por item, até 15 arquivos e 800 linhas (gerados não contam; passou, divida ou explique). PR em cima de PR é proibido, também dentro de `integration/*`; a raiz entra primeiro. `integration/<nome>` só quando uma peça sozinha quebraria a `main`: 1 aberta, até 5 dias. Até 10 PRs abertos contando draft (P0/`vazamento` fora da conta).
- **Quem mergeia (dono, 18/12/2026):** só o Maestro, com ok permanente do dono e sem número por PR, inclusive `lote: sim`. Condições, todas: CI todo verde na ponta, sem conflito, fora de draft, Ficha completa e `gh pr merge --squash --match-head-commit <ponta lida>`. Mais PASS do `revisor-independente` nessa mesma ponta quando `node scripts/classe-risco.mjs pr <n>` disser `revisor: obrigatório` **ou** o PR mexer em dinheiro, login, acesso ou lei. Fora desses temas, verde ou vermelho "só texto" não ganha revisão, nem o resultado de conflito resolvido. Só com ok do dono citando o número: #1146, #1581, #1582 e #1440.
- **Os outros mergeadores não ganham poder (dono, 18/12/2026):** as rotinas do T3 e o `merge-listener.mjs` seguem nos limites da tabela "Quem mergeia" do `CLAUDE-RAIZ-DETALHE.md` (nunca Dependabot, teto por rodada). **Qualquer outra sessão ou subagente, nunca, nem verde.**
- **Deploy (dono, 18/12/2026):** ok permanente. Quem sobe é o Engenheiro DevOps, pelo roteiro `scripts/deploy/README.md`, só com backup recente e restauração testada, migrations antes do código e ensaio do build. Faltou um, não sobe.
- **Segue com o dono:** fork, lei, arquitetura, produto, apagar dados e pausa de builders.
- **Conflito não bloqueia:** vai à "Correção de PR", que mantém as duas intenções pelas fichas. Gerado se recria, não se junta à mão. Revisão: até 2 rodadas.
- **Regra de processo muda no lugar** (neste arquivo ou no roteiro que a lê); **nota de decisão só para produto e lei** (dono, 18/12/2026).
- **Turnos:** dia = `maestro.md` (08:00); revisão = `revisor-noturno.md` (de hora em hora); passagem em `<git-common-dir>/turno/`. Todo PR sai de cada rodada com um próximo passo e um responsável. Limites de despacho da Linha de defeitos (3 por lacuna, 8 sessões por dia, posse de 12 h, só drena com a fila cheia): `[OPS-005]`, `[OPS-007]` e `D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE`.

## Antes de enviar [OPS-001..002] e [T1–T8]
- **[OPS-001] 5 perguntas, com artefato no texto:** (1) responde ao objetivo sob a letra? (2) todo claim traz grau (`verificado`/`inferido`/`assumido`)? (3) citou o caso adversarial tentado? (4) citou checagem que teria falhado? (5) as 2 primeiras linhas entregam verdade + risco?
- **[OPS-002]:** travou 2× sem fato novo → pare e rode checagem executável.
- **[T1–T8]:** objetivo sob a letra, claim checável, regra vale primeiro pra você, patch não rewrite, vieses nomeados (`REASONING-TRAITS.md`).
