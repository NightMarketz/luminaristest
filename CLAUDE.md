# Luminaris — Orientação do Agente

Monorepo: `server/` (Express + Prisma, **camadas estritas**; regras em `server/CLAUDE.md`) e `my-app/` (Next.js Pages Router; regras em `my-app/CLAUDE.md`).
Este raiz traz a regra vigente, escrita por inteiro e uma vez (teto 10 KB); `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md` traz o detalhe. **Em divergência, vale este raiz.** Em `docs/plano/decisoes/`, nota de processo é histórico, não regra (o que vale está aqui e nos roteiros); nota de produto e lei segue valendo e se lê a partir do nó em que se trabalha. Arquivo citado sem caminho vive em `docs/operating-manual/`; prompt em `.claude/prompts/`, ADR em `docs/adr/`, arquivo `_*.md` em `.claude/skills/`. `legal.py`, `vault-search.mjs`, `cbm_compact.py` e os `*_ptc.py` são ferramentas da máquina, fora do repositório.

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
- **Sessão pela natureza do trabalho:** `sessao-planejamento` → `sessao-feature` · `sessao-instrumentacao` → `sessao-correcao` · `sessao-integracao`. Exige autorização citável do dono (`ORCH-006`); `executa` cobre o BRIEF inteiro.
- **Rotina × fork:** escolha de rotina você faz e declara no PR ("Escolhas tomadas"). Pare e pergunte só em fork de produto, lei, arquitetura ou irreversível; na dúvida, é fork. Campo de formulário com placeholder para a sessão.
- **Dúvida de regra de produto:** antes de pausar, rode a skill `consulta-odoo`.
- **Gate humano e dado externo (`RUNBOOK-FORMAT.md`):** sem sessão de agente; assinatura e julgamento são do dono (exceções no detalhe).
- **Lacuna fora do escopo:** registre com `node scripts/lacunas.mjs add` (matriz de 6 eixos; meta = P0+P1+P2 fiscal) e rode `pulso`; não a deixe só no relatório. Filha fora da meta (`add --pai`) vai à caixa de expansão.
- **Sessão aberta por sessão não abre outra:** propõe o cartão. Prefira continuar a sessão que tem o contexto (`SendMessage`).
- **Não use nem recrie:** as skills geradoras e o pipeline orquestrador → implementador → revisor estão congelados (valem o Contrato e os exemplos; `skill-audit` continua gate). Sem bancada de auditoria (`docs/audit/`, `bancada-gate.mjs`, `review-ledger-check.mjs`). Gate, hook ou revisor novo entra como nó do plano.

## Escrever código e propor solução
1. **Confira se o canônico já existe:** comece pelo `cbm_compact.py busca|ler|outline|impacto|afetados` (índice da `origin/main`); Grep quando ele não achar ou para texto literal. `[CBM-001]` o grafo localiza, não prova: confirme no arquivo/teste.
2. **Reuse o canônico (Contrato §0)** e respeite **Route→Controller→Service→Repository→Prisma (+ Policy)**, Factory, DTO Zod e soft-delete. Entre enxugar e seguir a camada, vale o contrato.
3. **Proponha e recomende a solução estrutural.** Grande ou arriscada → a versão incremental dela; "remendo × tudo de uma vez" é dilema falso. Remendo só como contenção declarada na caixa.

## Gates rápidos
- `cd server && npx tsc --noEmit` · `cd my-app && npx tsc --noEmit`: nunca avance vermelho.
- **Teste só com escopo (`TESTES.md`):** `npx jest <caminho> --selectProjects unit` (caminho antes da flag), integração com `--runInBand`, `npx vitest run <caminho>` ou `npm run test:changed`. Suíte inteira é do CI (`FULL_SUITE=1` bloqueado por padrão). Tela com `withAuth` → build de produção. Não repita gate sem ter editado o código que ele cobre.
- Tocou `.claude/skills/**` → `node .claude/skills/skill-audit/skill-audit.mjs run` com 0 findings (SG-005 no detalhe). Cerimônia por risco: `[OPS-006]`.

## Higiene de contexto e máquina
- **Sessão:** ~180k tokens, ou pausa >60m com >150k → handoff e sessão nova. Cada PR, revisado ou implementado, em contexto novo. Sem precisar de `Artifact`/`Visualize`/Chrome, use CLI puro ou `sdk-ts` (prefixo menor).
- **Leitura (`Shared/frota/PTC-GUIA.md`):** não releia arquivo grande já no contexto nem encadeie `Read`/`Grep` inteiros. `cbm_compact.py outline|ler|contexto --budget 1200` antes de `Read` (`offset`/`limit <= 120`); `python "C:/Users/smurf/OpenBot/Shared/frota/luminaris_ptc.py" resumo|lacunas|pacote|pr-check` em vez de `lacunas.mjs list --json`; PR pelas funções mudadas (`Shared/frota/revisao/ler-mudancas.mjs <worktree>`). Nenhum comando devolve mais de ~8 mil caracteres sem filtro.
- **Modelos e papéis (`.claude/agents/`):** `planejador` **Fable** · `implementador` e test/build mecânico **Sonnet** · `classificador` e todo subagente de busca/leitura/coleta **Haiku** (só acha, nunca julga) · `revisor-independente` **Opus**, obrigatório em PR fiscal/contábil/arquitetural (exceção: fora da frente fiscal, o filho do plano B do revisor da noite roda em Sonnet).
- **Máquina:** no tronco `Downloads\Luminaris` só roda `git pull --ff-only`; ninguém edita ali. Worktree nova: `just wt-new <dev|ci-fix|review|scratch> <nome>` em `Shared/frota` (as do T3 nascem pelo T3); dependências por `node scripts/worktree-deps.mjs`, nunca `npm ci`. Remover: `just wt-rm` ou `git worktree remove`, nunca `rm -rf` (segue a junção e apaga o depósito compartilhado). Não faça faxina de worktree alheia. Até 3 subagentes/3 cartões; trabalho pesado em `scripts/heavy-slot.cjs` (2 vagas).

## PR, merge e deploy
- **Ficha antes do código:** PR em draft com commit vazio e a seção `## Ficha` preenchida; mudou o plano, atualize. Concluída = mergeada.
- **Um PR = uma entrega:** sai da base do fluxo (linha Gitflow) e volta para ela, 1 commit por item, até 15 arquivos e 800 linhas (gerados não contam; passou, divida ou explique). PR em cima de PR é proibido, também dentro de `integration/*`; a raiz entra primeiro. Até 10 PRs abertos contando draft (P0/`vazamento` fora da conta).
- **Gitflow (dono, 24/12/2026):** cada feature tem a sua `feature/<nome>`, criada da `develop`; os PRs dela entram nela e, completa, ela volta para a `develop`. Testes e correções do pacote vão na `release/<versão>`, criada da `develop`, que entra na `main` e volta para a `develop`. Urgência: `hotfix/<nome>` da `main`, que volta para `main` e `develop`. PR solto (correção, documento) sai da `develop`. Entre branches longas, merge commit (`--merge`), nunca squash. `integration/*` aberta termina como está; não se cria nova.
- **Quem mergeia (dono, 18/12, 23/12 e 24/12/2026):** o Maestro e o Engenheiro DevOps. Fora da `main` (`develop`, `feature/*`, `release/*`, `integration/*`), sem ok do dono. **Na `main`, todo PR só com o ok do dono citando o número** (dono, 24/12/2026), inclusive `release`, `hotfix` e os já abertos. Um executor por vez. Condições dos dois, todas: CI todo verde na ponta, sem conflito, fora de draft, Ficha completa e `gh pr merge --squash --match-head-commit <ponta lida>` (origem `main`, `develop`, `feature/*`, `release/*` ou `hotfix/*`: `--merge` no lugar de `--squash`). Mais PASS do `revisor-independente` nessa mesma ponta quando `node scripts/classe-risco.mjs pr <n>` disser `revisor: obrigatório` **ou** o PR mexer em dinheiro, login, acesso ou lei. Fora desses temas, verde ou vermelho "só texto" não ganha revisão, nem o resultado de conflito resolvido. PR sem Ficha (Dependabot) só com pergunta ao dono.
- **Os outros mergeadores não ganham poder (dono, 18/12/2026):** as rotinas do T3 e o `merge-listener.mjs` seguem nos limites da tabela "Quem mergeia" do `CLAUDE-RAIZ-DETALHE.md` (nunca Dependabot, teto por rodada), e verde com tema só entra com PASS na ponta. **Qualquer outra sessão ou subagente, nunca, nem verde**, salvo a que coordena um tema, dentro da sua `integration/<slug>`.
- **Deploy (dono, 18/12/2026):** ok permanente. Quem sobe é o Engenheiro DevOps, pelo roteiro `scripts/deploy/README.md`, só com backup recente e restauração testada, migrations antes do código e ensaio do build. Faltou um, não sobe.
- **Segue com o dono:** fork, lei, arquitetura, produto, apagar dados e pausa de builders.
- **Conflito não bloqueia:** vai à "Correção de PR", que mantém as duas intenções pelas fichas. Gerado se recria, não se junta à mão. Revisão: até 2 rodadas.
- **Regra de processo muda no lugar** (neste arquivo ou no roteiro que a lê); **nota de decisão só para produto e lei** (dono, 18/12/2026).
- **Tirar uma regra antes de pôr outra** (dono, 20/12/2026, "sim para as três"): antes de acrescentar regra de processo, teste desligar uma antiga, a que mais custa e menos pega; se nada piora, ela sai no mesmo PR. Não autoriza desligar sozinho gate de dinheiro, login, acesso ou lei, nem decisão do dono.

## Antes de enviar [OPS-001..002] e [T1–T8]
- **[OPS-001] 5 perguntas, com artefato no texto:** (1) responde ao objetivo sob a letra? (2) todo claim traz grau (`verificado`/`inferido`/`assumido`)? (3) citou o caso adversarial tentado? (4) citou checagem que teria falhado? (5) as 2 primeiras linhas entregam verdade + risco?
- **[OPS-002]:** travou 2× sem fato novo → pare e rode checagem executável.
- **[T1–T8]:** objetivo sob a letra, claim checável, regra vale primeiro pra você, patch não rewrite, vieses nomeados (`REASONING-TRAITS.md`).
