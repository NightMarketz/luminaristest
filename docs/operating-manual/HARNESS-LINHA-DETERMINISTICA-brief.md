# BRIEF — Linha determinística: motor `harness/` e programa de fases (C a K)

- **Data:** 2026-12-03 · **Autor:** `sessao-planejamento`, papel `planejador` · **Perfil previsto:** `sonnet-alto` por
  fase (implementador), `opus-medio` na revisão de cada PR de fase.
- **Status:** **RASCUNHO, forks F-HAR-1..10 ratificados (a)** em 2026-12-03, com o ajuste do J3 (PRE-ADR §6.1). A
  ratificação **não é o "executa"**. Nenhuma fase executa antes de três coisas: o #1507 aprovado, o nó `HARNESS`
  criado e o "executa" do dono.
- **Autorização:** dono, chat, 2026-12-02: *"tome as decisões"*. As escolhas estão em
  `docs/plano/decisoes/D-2026-12-02-LINHA-DETERMINISTICA.md` (PR #1507, **aberto**, lido em `fef8cde1f`). A seção
  "Próximo passo" pede este BRIEF "cortado nas fases do K1" (K5).
- **Passo 1:** a autorização cobre escrever o BRIEF. Não cobre executá-lo. O texto é **condicional** ao #1507: as 59
  escolhas são do agente, por delegação, e o dono ainda não as confirmou. Cada item deste BRIEF cita o item da decisão
  (A1–K5) que o sustenta, e o §0 diz onde mexer se o dono corrigir um item.
- **Documentos irmãos:**
  - [`PRE-ADR-HARNESS`](../adr/PRE-ADR-HARNESS.md): problema, alternativas e forks F-HAR-1..10.
  - [`ADR-HARNESS`](../adr/ADR-HARNESS.md): arquitetura do motor, com a tabela de transições do C5.
- **Base:** `origin/main` = `98883d874` (03/12).

**Graus usados:**
- **V** — li o arquivo ou rodei o comando nesta sessão.
- **I** — inferido.
- **?** — não conferido. A fase que usa o item confere.

---

## Emenda 2026-12-10 — Recorte enxuto de F–I (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`)

Por decisão do dono em 2026-12-10 ([`D-2026-12-10-HARNESS-RECORTE-ENXUTO`](../plano/decisoes/D-2026-12-10-HARNESS-RECORTE-ENXUTO.md)),
o programa abaixo foi enxugado sem reescrever o histórico das seções seguintes:

- **Já entregues (não reconstruir):** `P0`, `C`, `B`, `D`, `E-1`, `E-2` e `CF-1`; `H4` e `H5` (na `main`, `#1537`/`#1553`);
  `/health` com `release` do `H6` (`server/src/app.ts`); `I1`, `I4` e `I5` (detectores 0-token e ponte OpenBot/T3 já
  ativos em `Shared/frota/`).
- **Escopo ativo restante até `K3`:**
  - **`E-3` (essencial):** cadeia de suprimento, migração e contrato API/FE (cortar perfumaria a11y/i18n/tokens).
  - **`J3` na `main` + `release` no `logger.ts` (`H6`)** e **1 lote enxuto de 5 peças** na `integration/harness`:
    1. `H2` (`harness/sanitize/` usando `J3`);
    2. `F2` (`harness/context/montar.ts`);
    3. `I3` (trava mecânica de concorrência no despacho);
    4. `G1` + `G3` enxuto (`harness/evidence/compilar.ts` 0-token + aviso `EVIDENCE_READY` na fila do dono);
    5. `F1` parcial (trava de escrita do `revisor-independente` em `**/__adversarial__/**` + Output Envelope JSON).
- **Congelados / fora deste programa:** 6 subagentes novos do `F1`, `H3` + `C7` (golden tasks + Bancada RS), `I2` (teto
  dinâmico `p90 × 1,5`), `G4` (`spec_hash` em trailer de PR), `G6` (trilha `PostToolUse`), `G2` (tag GPG) e `H1`
  (fast-track de incidente).
- **Desacoplamento:** `HARNESS-LGPD` (`J1`, `J2`, `J4`) segue como trabalho de produto/compliance em `integration/lgpd`
  assim que `J3` entrar na `main`, sem aguardar o fecho do harness.

---

## 0. Rastreio: item da decisão → onde este programa o usa

Se o dono corrigir um item no lote do #1507, mexa só nas linhas desta tabela que citam esse item.

| Item | Onde entra |
|---|---|
| A1 moratória revogada | Libera os gates novos da fase E e a Bancada RS (C7). Pré-condição, não fase |
| A2 branch longa, um PR por fase | §2; F-HAR-3 (fatia da E); F-HAR-4 (branch da J) |
| A3 blocos extras | E-2: injeção de falha com VCR. E-3: a11y, i18n e tokens. H5. J. Exclusões em §11 |
| A4 hooks colados pelo dono | E-1 itens 1–3; §8 (ação do dono) |
| A5 quem implementa | §2, coluna "quem" |
| B1 linguagem e lugar | Fase C itens 1–4; ADR §2.1 |
| B2 orquestração e detector | Fase B; fase I; F-HAR-1 |
| B3 `t3 service install` | §8 (ação do dono, antes da fase I) |
| B4, B5 OpenBot ↔ T3 | Fase I itens 4–5; §10 |
| B6 dono de cada rotina | Fase I, tabela do I1 |
| B7 T3 na 0.1.12 | Restrição: nenhum item usa recurso fora da 0.1.12 |
| B8 papéis como subagente | Fase F |
| B9 maestro: despacha agora, sai depois | Fase B item 9; §6 item 7 (depois do K3) |
| C1 Zod como fonte, JSON Schema gerado | Fase C itens 5–7; §4 |
| C2 códigos de saída | §4.1; ADR §2.4 |
| C3 Output Envelope | §4.4; F-HAR-5 |
| C4 Input Envelope | §4.3; fase B item 6 |
| C5 estados | Fase B; ADR §2.4; F-HAR-8; F-HAR-10 |
| C6 limites numa fonte só | Fase C itens 8–10; §4.6 |
| C7 golden task por skill e papel | Fase H item 4; §6 |
| D1 escopo e segredo | Fase D itens 1–4 |
| D2 isolamento | Fase D item 7 (depende do Docker, ação do dono) |
| D3 allowlist de shell | Fase D item 2; §4.7 |
| D4 `.env` sintético | Fase D itens 5–6 |
| D5 pastas por papel | Fase D item 1; §4.7 |
| D6 red team no escopo | Fase F item 1 |
| E1 hooks Stop e PostToolUse | E-1 |
| E2 ratchet | E-2 item 1 |
| E3 catálogo de gates | E-1, E-2 e E-3 (cada linha do catálogo aparece uma vez) |
| E4 cobertura | E-2 itens 6–7 |
| E5 módulos críticos | E-2 item 5; F-HAR-7 |
| F1 papéis e modelos | Fase F itens 2–7 |
| F2 contexto JIT | Fase F item 8 |
| F3 classe de risco | Fase P0; F-HAR-2 |
| G1–G6 evidência e trilha | Fase G; a linha de transição do G6 entra na fase B |
| H1–H6 | Fase H |
| I1–I3 | Fase I |
| J1–J4 | Fase J; F-HAR-4; F-HAR-9 |
| K1 ordem | §2 |
| K2 Configurador T3 | §8 e §10 (fora do repositório) |
| K3 definição de pronto | §6 |
| K4 reversão | §7 |
| K5 registro formal | Este BRIEF, o PRE-ADR e o ADR |

## 1. Diagnóstico medido (além do PRE-ADR §0)

| Fato | Resultado | Grau |
|---|---|---|
| Teste do layout dos workspaces | `scripts/workspace-layout.test.mjs` monta árvores com o layout `server`/`my-app`. Um 3º workspace pode exigir caso novo | V (li o cabeçalho) / ? (casos) |
| Configs do `dependency-cruiser` | Só `server/.dependency-cruiser.cjs` e `my-app/.dependency-cruiser.cjs`. Não existe config na raiz | V |
| Jobs do `ci.yml` | `changes`, `server-static`, `server-tests`, `server-coverage`, `server`, `frontend`, `docker-build`, `skill-governance`, `governance-presence`, `scripts-tests`, `zinc-guard`. Nenhum para `harness/` | V |
| Agentes em `.claude/agents/` | 4: `classificador`, `implementador`, `planejador`, `revisor-independente` | V |
| Healthcheck do server | `app.get('/health', …)` em `server/src/app.ts:81` | V |
| Script de deploy na VPS | Não está no repositório: há `docker-compose.yml`, os 2 `Dockerfile` e `scripts/migrate-deploy.mjs`, e nenhum script de deploy com tag e healthcheck | V (por `git ls-files`) |
| Mutação | `server/scripts/mutation-common.mjs`, `mutation-diff.mjs` e `mutation-slices.mjs` existem | V |
| CLI da caixa de lacunas (v10) | `set <id> --estado …`, `tomar <id> --ferramenta --rotina --sessao`, `soltar <id>`, `sincronizar`. Estados: `aberta`, `em-sessao`, `em-pr`, `resolvida`, `com-dono`, `descartada` | V |

## 2. Fases, ordem e quem faz (K1, A2, A5)

Cada fase é um PR para a `integration/harness` (A2), feito pelo `implementador` (Sonnet). O `revisor-independente`
(Opus) revisa cada PR de fase, porque `harness/**` passa a vermelho (F3), em até 3 rodadas.

| Fase | Alvo | Conteúdo | Depende de | Vai ao lote do dono pela `LOTE_DURO`? |
|---|---|---|---|---|
| **P0** (se F-HAR-2 = a) | `main` | Ampliação do `classe-risco` (F3) | #1504 | Sim: toca a `LOTE_DURO` |
| **C** | `integration/harness` | Workspace, schemas, limites, fronteira, CI | P0 na `main` | Sim: `harness/limits.json` |
| **B** | idem | Motor, estados, CLI, trilha e detector | C; lacuna `L-20261203-061619-e661` corrigida (§12) | Sim: `harness/engine/merge-queue*` |
| **D** | idem | Caminhos, segredo, shell, `.env` sintético, container | B | Sim: `harness/paths.json` e `harness/hooks/**` |
| **E-1 / E-2 / E-3** (F-HAR-3 = a) | idem | Gates de 0 token | D | E-1 sim; E-2 e E-3 só se tocarem a lista dura |
| **F** | idem | Agentes e contexto JIT | E-1 | Não (`.claude/**` já é vermelho) |
| **G** | idem | Evidência, manifesto e trilha por ação | B, F | Sim, se o hook do G6 ficar em `harness/hooks/**` |
| **H** | idem | Day 2 | G; J3 na `main` e a `main` mergeada na integração (F-HAR-9) | Não, salvo hook |
| **I** | idem | Detectores das rotinas e orçamento | B, H (golden) | Não |
| **J3** (ajuste de 03/12) | `main`, PR próprio | Máscara de PII (`server/src/lib/pii/`), logger e `auditFreeTextMask` | pode começar depois da E-2 (K1); mergeado **antes da H** | Pelo `classe-risco pr` (não toca `server/prisma/**`) |
| **J** (F-HAR-4 = a) | `integration/lgpd` | LGPD: J1, J2 e J4 | começa depois da E-2 | Sim: `server/prisma/**` |
| **M** (proposta de 03/12, §14; forks F-MOD abertos) | `integration/harness`, PR próprio | Modos de operação, tetos e saída do disjuntor | B, I e as dependências do §14.9 | Sim: `harness/limits.json` |
| **Fecho** | `main` | `integration/harness` → `main` | P0 a I, J3 e o K3. **Não** espera a `integration/lgpd` nem o J2 | Sim |

Regra comum a todas as fases:
- A sessão de implementação fecha com handoff ao fim de cada fase: PR aberto, CI verde e o retorno.
- Fase seguinte só começa com a anterior mergeada na integração.
- Antes de cada merge na integração entra a tag `pre-harness-AAAAMMDD` (K4).

## 3. Checklist por fase

Cada item é verificável: o comando ou o teste que o prova vem junto. "Dono:" marca uma ação que só o dono faz (§8). O
implementador **não** a executa: a fase espera por ela ou registra que ficou pendente.

### Fase P0 — ampliação do `classe-risco` na `main` (F3, F-HAR-2 = a)

1. Acrescentar `harness/**` e `t3.json` ao `VERMELHO`, com motivo.
2. Acrescentar à `LOTE_DURO`:
   - `harness/hooks/**`;
   - `harness/paths.json`;
   - `harness/limits.json`;
   - `harness/engine/merge-queue*` (ADR §5).
3. Conferir o `package.json` da raiz no modo `pr` (B1: mudar workspace é vermelho). Se acrescentar um workspace sair
   `verde`, criar a regra com o motivo "workspaces". Prova: caso novo em `scripts/classe-risco.test.mjs`.
4. Casos de teste:
   - os caminhos dos itens 1–2 saem `vermelho` e `LOTE_DURO` no modo `arquivos`;
   - `harness/README.md` sai vermelho. Se ele é vermelho de código ou só de documento é **escolha de rotina, declarada
     no PR**: segue a regra que o `classe-risco` já aplica a `.md` dentro de `.claude/**`.
5. Juntar com a lacuna `L-20261203-005804-141e` (mesmo arquivo), no mesmo PR ou em série. Declarar no PR.
6. **Handoff:** PR aberto na `main`, CI verde, item `aprovar-merge` na fila do dono.

### Fase C — workspace, contratos, limites e fronteira (B1, C1, C2, C6, F-HAR-5, F-HAR-7)

1. Criar `harness/package.json`: `private`, `type: module`, dependências `zod@^4.6.7` e `tsx` na versão que o `server`
   usa.
2. Acrescentar `harness` a `workspaces` no `package.json` da raiz e regenerar o lockfile com `npm install` na checkout
   do implementador. **Não** usar `npm ci` em worktree (`D-2026-11-04-RECURSOS-LOCAIS`; D3).
3. Acrescentar `harness/package.json` a `ARQUIVOS` e `harness/node_modules` a `PASTAS` em `scripts/worktree-deps.mjs`.
   - Prova: teste novo no `workspace-layout.test.mjs`, ou no teste do próprio script se houver, em que a worktree
     nova recebe a junção de `harness/node_modules`.
4. Criar `harness/tsconfig.json`, estrito, sem `any`. Rodar `cd harness && npx tsc --noEmit` verde.
5. Esquemas em `harness/schemas/`, um arquivo por contrato do §4:
   - `codigo-saida.ts`, `estado.ts`, `evento.ts`;
   - `input-envelope.ts`, `output-envelope.ts`;
   - `estado-tarefa.ts`, `linha-auditoria.ts`, `limites.ts`, `manifesto.ts`.
6. Gerador `harness/schemas/gerar-json.ts`: grava `harness/schemas/json/<nome>.schema.json` com `z.toJSONSchema`.
   - O nome da função no Zod 4 é **[I]**: confirmar no pacote instalado antes de escrever.
   - Script `npm run -w harness schemas:check` gera em memória e sai 1 se divergir do versionado. É o gate "codegen em
     sincronia" (C1, E3) já para os schemas.
7. Testes de contrato em `harness/__tests__/schemas.test.ts`: um caso válido e um inválido por borda do §4.
8. `harness/limits.json`, validado por `limites.ts`, com os valores de hoje: posse 12 h, 3 despachos, 8 sessões por
   dia, 3 rodadas, 2 vagas pesadas, 3 builders, e a fórmula do I2 (§4.6).
9. Os scripts passam a ler o `limits.json`:
   - `scripts/lacunas.mjs`: `TETO_DESPACHOS`, `PRAZO_POSSE_H`, `TETO_SESSOES_DIA` (linhas 120–122);
   - `scripts/heavy-slot.cjs`: padrão de vagas. A variável `LUMINARIS_HEAVY_SLOTS` continua vencendo.
   - Leitura com `node:fs` e `JSON.parse`, sem Zod nesses scripts. Arquivo ausente ou inválido = **falha fechada**
     (sai 1 com mensagem). Nunca volta ao valor embutido em silêncio.
   - Prova: `scripts/lacunas.test.mjs` e `scripts/heavy-slot.test.mjs` com um caso de arquivo ausente e um de arquivo
     alterado.
10. Teste de paridade: `harness/__tests__/limites-paridade.test.ts` confere que os dois scripts leem o arquivo e não
    uma constante. Ele falha se alguém reintroduzir o número no script.
11. Fronteira com o produto (PRE-ADR §4). Teste `harness/__tests__/fronteira.test.ts`:
    - nenhum arquivo de `harness/` importa `server/` ou `my-app/`, salvo a exceção nomeada do F-HAR-9;
    - nenhum arquivo de `server/src` ou `my-app` importa `harness/`.
    - Escolha de rotina, declarar no PR: teste em vez de config nova do `dependency-cruiser` na raiz, que não existe (§1).
12. Acrescentar `.harness/` ao `.gitignore` da raiz (F-HAR-5 = a).
13. CI: job `harness` no `ci.yml`, com `npm ci` no runner (o CI pode), `tsc --noEmit`, os testes do `harness/` e o
    `schemas:check`.
    - O job entra no `changes` com filtro `harness/**`, mais `scripts/lacunas*` e `scripts/heavy-slot*`, que agora leem
      `harness/limits.json`.
14. **Handoff:** PR na integração com CI verde, e mais estas duas linhas no PR:
    - o `classe-risco pr <n>` impresso, que tem de sair vermelho por causa da P0;
    - "Escolhas tomadas".

### Fase B — motor de estados, CLI, trilha e detector (B2, B5, B9, C2–C5, G6, F-HAR-1, F-HAR-6, F-HAR-8, F-HAR-10)

1. `harness/engine/maquina.ts`: a tabela do ADR §2.4 como dado (`TRANSICOES satisfies TabelaTransicoes`), guardas como
   funções puras. Prova: um teste por linha da tabela (aceita) e um por guarda (recusa).
   - As quatro saídas de falha do F-HAR-10 (a) entram como linhas (ADR §2.4): `INFRA_ERROR` gasta tentativa;
     `e2e_falhou`, `pr_fechado` e `assinatura_recusada` vão para `CIRCUIT_BREAKER_TRIPPED`, com item na fila do dono.
   - Um teste de cobertura confere que cada um dos 9 códigos do C2 tem ao menos uma linha.
2. `harness/engine/armazem.ts`: estado em `<git-common-dir>/harness/estado/<task_id>.json`.
   - Gravação: temporário + `rename`, sob trava `<task_id>.lock` aberta com `wx` e o PID, como no `heavy-slot.cjs`.
   - Trava de processo morto é retomada.
   - O `git-common-dir` vem de `git rev-parse --git-common-dir`.
   - Prova: teste com dois processos na mesma tarefa, em que um recebe a trava e o outro sai 1 sem gravar.
3. `harness/engine/auditoria.ts`: acrescenta uma `LinhaAuditoria` (§4.5) por transição, **antes** de devolver.
   - Arquivo do mês `AAAA-MM.jsonl`, só acrescenta.
   - Ao abrir o mês, apaga os arquivos de meses com mais de 180 dias (G6).
4. `harness/engine/merge-queue.ts`: guarda de `merge_observado`, que confere o PR `MERGED` por `gh pr view --json state`.
   - O motor **não** chama `gh pr merge` (ADR §2.2).
   - O caminho já está na `LOTE_DURO` (P0).
5. `harness/cli.ts`, com os comandos e saídas do §4.2. Prova:
   - um teste por código de saída (0, 1, 2, 3, 4);
   - um teste de idempotência: mesmo evento repetido no mesmo destino sai 0 sem linha nova na trilha.
6. `harness/engine/envelope.ts`: monta o `InputEnvelope` (§4.3).
   - `allowed_paths` vem do `write_set` do nó (o mesmo parser do `scripts/paralelo.mjs`, reusado por import, sem
     cópia), estreitado pelo BRIEF quando ele declarar.
   - `forbidden_paths` fica vazio até a fase D criar o `paths.json`. O campo existe já.
7. Leitura do Output Envelope (F-HAR-5 = a): de `.harness/saida/<attempt>.json`, na worktree da sessão.
   - Valida no schema e copia o hash para o estado.
   - Envelope de outra `attempt` ou de outro `task_id`: recusa com saída 3.
8. Ponte com a caixa (F-HAR-6 = a): a tabela do §5, chamando `node scripts/lacunas.mjs …` por `execFile`.
   - Ordem: chama a caixa primeiro e grava o estado depois. Se a caixa recusar, o motor sai com o código dela e não
     grava.
   - Prova: teste com uma caixa falsa que recusa o `tomar`.
9. Emenda do `maestro.md` (B9 b):
   - o passo que hoje decide estado passa a chamar `npx tsx harness/cli.ts transicao …`;
   - a maestro continua despachando e mergeando pela tabela;
   - tarefa que já estava em voo antes da fase B (sessão aberta ou PR publicado antes da regra) termina pelo método de
     hoje, sem importação para o motor. **Escolha de rotina, declarar no PR.**
   - nó com vários PRs de fase e lacuna sem BRIEF ou sem nó, mesmo em tarefa nova, também terminam pelo método de hoje,
     sem importação. **Decisão do dono (03/12, L-20261203-182005-b312, opção (b) em passos), exceção provisória**, com
     duas saídas: "uma tarefa por PR de fase" entra em PR próprio antes do fecho `integration/harness` → `main`; a
     lacuna sem BRIEF ou sem nó é planejada junto e entra antes de a maestro LLM sair (§6 item 7).
10. Detector (F-HAR-1 = a):
    - `harness/detect/estado.mjs`, só com módulos `node:`. Lê o diretório de estado e imprime `MUDOU <motivo>` ou
      `SEM_MUDANCA` (§4.8).
    - Teste de paridade em `harness/__tests__/detector-paridade.test.ts`: o detector lê um estado gravado pelo
      `armazem.ts`, e o teste falha se o formato mudar sem o detector.
11. Unidade do sign-off (F-HAR-8):
    - **se (a)**, o evento `assinado` aceita um `--release <tag>` e move para `DONE` todas as tarefas em
      `HUMAN_SIGNOFF` daquele release;
    - **se (b)**, uma por vez.
    - O schema `EstadoTarefa.release` existe nos dois casos.
12. **Handoff:** PR na integração. No PR, o transcript de um ciclo de mentira (`INTAKE → DONE`), feito com estado
    temporário e `gh` falso.

### Fase D — caminhos, segredo, shell e isolamento (D1–D5)

1. `harness/paths.json`, validado pelo schema `paths.ts` (§4.7). Leva:
   - o bloqueio de segredo do D1: `**/.env`, `**/.env.local`, `**/.env.development`, `**/.env.test`,
     `**/.env.production` e o `.local` de cada um, `**/*.pfx` e certificados;
   - o `**/.env.example` liberado;
   - papel → pastas de leitura, escrita e proibidas (D5);
   - a allowlist e a lista de barrados de shell (D3).
2. `harness/hooks/pre-tool-use.mjs`, só com módulos `node:` porque roda em qualquer worktree:
   - Edit/Write fora de `allowed_paths`, ou em caminho de segredo: sai 2 com o motivo;
   - Bash/PowerShell com comando barrado (D3): sai 2.
   - O `allowed_paths` vem do Input Envelope da sessão (`.harness/entrada.json`). **Escolha de rotina:** o despacho do
     motor grava o arquivo, e o hook o lê.
   - Prova: tabela de casos (comando → esperado) com **todo** comando barrado do D3 e um permitido por papel.
3. Gate de escopo em `harness/gates/escopo.mjs` (D1, item 3):
   - compara `git diff --name-only <base_sha>...HEAD` com `allowed_paths` e `forbidden_paths`;
   - roda no `STATIC_GATES` do motor e no CI;
   - no CI, o envelope vem do PR: o corpo leva `task_id` e `spec_id`, e o job remonta o envelope pela CLI.
4. Leitura de segredo: o hook barra também Read em caminho de segredo (D1, opção 4). Prova: caso na tabela do item 2.
5. Criar `my-app/.env.example` com as chaves que o `my-app` lê, sem valor real, e acrescentar `!.env.example` ao
   `my-app/.gitignore`.
   - Prova: `git check-ignore my-app/.env.example` sai 1.
6. `harness/env/gerar-sintetico.mjs`: gera `server/.env` e `my-app/.env.local` a partir dos `.env.example`, com chaves
   de teste.
   - Recusa sobrescrever um `.env` que já existe, salvo com `--forcar`.
   - É o que o Configurador T3 põe na ação "Preparar worktree" (K2, fora do repositório).
7. Container descartável (D2, opção b):
   - `harness/sandbox/instalar.mjs`: `npm install <pacote>` dentro de `node:<versão do .nvmrc ou engines>` com a
     worktree montada só para leitura e o lockfile de saída copiado;
   - `harness/sandbox/red-team.mjs`: teste adversarial com `--network none`.
   - **Pré-condição:** `docker info` sai 0. Isso depende do dono ligar o serviço do Docker (§8). Sem ele, os dois
     scripts saem 1 com "Docker indisponível", e o item fica pendente no PR.
8. **Handoff:** PR na integração. O hook ainda **não** está ligado: ligar é o colar da A4, no fim da E-1.
9. `.env` sintético na preparação da worktree (D4; dono, chat da maestro, 04/12; entra no mesmo PR, antes do handoff do
   item 8):
   - `scripts/worktree-deps.mjs` chama o gerador do item 6 só quando faltam `server/.env` **e** `my-app/.env.local` na
     raiz da worktree e o arquivo do gerador existe. A existência é perguntada por `lstat`; os destinos não são lidos.
   - Faltando só um, não chama. Gerador ausente ou saindo diferente de 0 não muda o exit code das dependências.
   - As duas linhas (`server/.env`, `my-app/.env.local`) saem do `.worktreeinclude`.
   - A chamada por `SessionStart` (`scripts/session-start-deps.mjs`) entra no bloco de hooks da E-1.
   - Prova: `scripts/worktree-deps.test.mjs`, no job `Scripts – node --test`.

### Fase E-1 — hooks e gates locais (E1, A4; F-HAR-3 = a)

1. `harness/hooks/stop.mjs` para `Stop` e `SubagentStop`. Roda os gates "Local" do E3 sobre o diff da sessão:
   - tsc do pacote tocado;
   - escopo (gate da D);
   - anti-burla;
   - formatação;
   - segredos, com gitleaks só se o binário existir (E3, ajuste 6).
   - Falhou: sai 2 com a lista.
   - Com `stop_hook_active`, não repete. A 2ª falha seguida grava `LOOP_DETECTED` no Output Envelope e sai 0, para não
     entrar em laço.
2. `scripts/arch-hook.mjs` entra como `PostToolUse` sem bloquear, como já foi escrito (E1).
3. `harness/hooks/settings-hooks.json` traz o bloco `hooks` pronto (PreToolUse da D, Stop/SubagentStop e PostToolUse),
   mais o `deny` de Edit/Write em `harness/hooks/**`. O PR leva o diff que o dono cola (A4).
   - **Dono:** colar no `.claude/settings.json` (§8).
4. Anti-burla, gate "Sim, com ratchet": `harness/gates/anti-burla.mjs`. Barra no diff:
   - `.skip`, `.only` e `xit` novos;
   - `expect` removido sem teste removido;
   - `// @ts-ignore` e `eslint-disable` novos.
   - O baseline usa o `baseline-so-encolhe.mjs` (E2).
5. **Handoff:** PR na integração (lista dura) e item no lote do dono, que vai junto do colar.

### Fase E-2 — gates de código e de teste no CI (E2–E5)

1. Ratchet por regra com `scripts/baseline-so-encolhe.mjs`: um baseline por regra nova, que só encolhe. Baseline novo
   ou maior só entra por PR vermelho (E2).
2. Regras próprias de código (E3, "Sim"), no ESLint de `server/` e de `my-app/`:
   - `Date.now` fora de `lib/clock`, se existir; senão a regra nomeia o lugar e abre lacuna;
   - `process.env` fora de config;
   - `fetch` fora de adapter.
3. Complexidade e tamanho do diff (E3, "Sim"): os limites são **medidos** sobre os últimos 30 PRs mergeados e gravados
   no PR com a medição. Não se chutam.
4. Codegen em sincronia (E3): soma ao `schemas:check` da C o `criticos.json` do item 5 e o `openapi.json`, se o gerador
   existir.
5. Críticos (E5, F-HAR-7):
   - **se (a)**, `harness/criticos.ts` importa o `VERMELHO` do `classe-risco.mjs`, filtra os motivos de domínio e soma
     auth, policies, `AccountingScope`, `features/dp` e centavos;
   - `harness/criticos.json` é gerado e conferido.
6. Piso de cobertura como ratchet (E4): `server/scripts/coverage-gate.js` só sobe o piso global, até o valor medido.
7. Diff-coverage (E4): `harness/gates/diff-coverage.mjs` exige, nas linhas alteradas, 90% nos críticos, 70% no resto
   do server e 60% no `my-app` fora de componente só visual. Esse "só visual" é definido por glob e declarado no PR.
8. Teste novo rodado 3 vezes (contra flaky), com semente e relógio fixos (E3).
9. Property-based nos invariantes dos críticos: regra para invariante novo e ratchet nos antigos.
   - A biblioteca (`fast-check` [I]) é dependência nova: entra pelo `dependency-auditor` e pelo container da D quando
     houver Docker.
   - Sem Docker, vai ao dono como dependência nova.
10. VCR nos adapters novos ou alterados, com injeção de falha (timeout, 5xx, resposta truncada) (A3, E3).
11. **Handoff:** PR na integração. No PR, a tabela de cada gate com: bloqueia/aviso, baseline inicial e o comando que o
    prova.

### Fase E-3 — cadeia de suprimento, migração, API e FE (E3, I1)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** manter só o essencial (cadeia de suprimento, migração e contrato API/FE); cortar checagens de a11y, i18n e tokens enquanto não houver dor real.

1. SCA high com allowlist de advisory com prazo; licenças; allowlist de dependências (E3, "Sim").
2. gitleaks no CI por action (E3, ajuste 6). Binário local: **Dono:** instalar (§8).
3. SAST como aviso até a triagem do 1º resultado e depois bloqueia, como a `D-2026-12-01-ADOCAO-REVISAO` (#1458).
   **Espera o #1458 na `main`.**
4. SBOM CycloneDX, hadolint e build do Docker: só aviso.
5. Migração:
   - linter de migração destrutiva e expand-and-contract (E3, "Sim");
   - dry-run em snapshot anonimizado só local e por rotina, **nunca no CI** (E3, ajuste 2). No CI, a migração roda sobre
     banco sintético semeado.
6. `oasdiff` entre o `server/public/openapi.json` do PR e o da `main` (E3, ajuste 4).
7. FE:
   - axe nos componentes tocados;
   - i18n sem texto fixo;
   - tokens sem `zinc-*` nem hex. O `zinc-guard` já existe e é ampliado, sem duplicar.
   - Branded types: aviso.
8. Trava de worktrees órfãs no repositório (I1; condição (b) do B2):
   - `scripts/worktrees-orfas.mjs` com `--gate` (sai 1 se reprova, 2 se dá erro) e `--md`;
   - limites de hoje: 40 no total e 5 removíveis;
   - sem caminho absoluto.
   - O `scripts/worktrees-paradas.mjs` continua só listando.
9. Fila de merge do GitHub: **Dono:** ligar, se o plano da conta tiver o recurso [?] (§8). Até lá, a revalidação é a
   branch atualizada mais o CI no `merge_group`.
10. Mutação: rotina semanal, não trava PR. Escore abaixo do baseline do módulo abre lacuna P1 (E3, ajuste 5). Reusa os
    `server/scripts/mutation-*.mjs`.
11. **Handoff:** PR na integração.

### Fase F — agentes e contexto (D6, F1, F2)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** **mantidos** apenas item 1 (`revisor-independente` confinado em `**/__adversarial__/**`), item 3 (Output Envelope JSON enxuto) e item 5 (`harness/context/montar.ts`). **Congelado:** item 2 (os 6 subagentes novos).

1. Emendar `.claude/agents/revisor-independente.md` para o escopo da D6:
   - entrada: BRIEF com invariantes, contratos e `git diff`;
   - escrita só em `**/__adversarial__/**`;
   - Bash só para teste;
   - lê o `REVIEW.md` se o #1458 já estiver na `main`;
   - continua em Opus, `isolation: worktree`, só em PR vermelho de código, até 3 rodadas.
2. Agentes novos (F1), cada um com `model:` no próprio arquivo e a escrita limitada pelo papel no `paths.json`:
   - `gardening` (Sonnet; só achado mecânico do knip);
   - `migration-planner` (Fable);
   - `integration-adapter` (Sonnet);
   - `incident-triage` (Sonnet; lê só a entrada sanitizada e escreve o teste que reproduz);
   - `merge-resolver` (Sonnet; regras da `sessao-integracao`);
   - `dependency-auditor` (Haiku; lê changelog e advisory).
3. Saída de todo agente: Output Envelope em `.harness/saida/<attempt>.json` (C3), com o markdown gerado dele. O texto
   de retorno de cada agente passa a citar o schema.
4. `skill-audit` verde, se a fase tocar `.claude/skills/**`: `node .claude/skills/skill-audit/skill-audit.mjs run`.
5. `harness/context/montar.ts` (F2):
   - filtra por `allowed_paths`;
   - chama `cbm_compact.py` e os `*_ptc.py` por CLI **quando existirem na máquina**;
   - sem eles, monta a lista de arquivos e os trechos por faixa.
   - Prova: teste sem as ferramentas no PATH.
6. **Handoff:** PR na integração.

### Fase G — evidência, sign-off e trilha (G1–G6, F-HAR-8)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** **mantidos** apenas `G1`/`G3` enxutos (itens 1, 3, 4 e 5: compilador 0-token com SHA-256 + `legal.py` + fila do dono). **Congelados:** item 2 (expurgo 30d), item 6 (`G2` GPG), item 7 (`G6` trilha `PostToolUse`) e item 8 (`G4` gate de `spec_hash` em PR).

1. `harness/evidence/compilar.ts`, script de 0 token (F1):
   - grava `evidence/<task_id>/manifest.json` (§4.9) com SHA-256 de cada arquivo;
   - os arquivos vão para a pasta da frota, por variável de ambiente (`LUMINARIS_EVIDENCE_DIR`), **sem caminho
     absoluto no repositório**.
2. Limpeza: o rascunho que não chegou a `EVIDENCE_READY` sai em 30 dias. O pacote assinado fica (G3).
3. Evento `pacote_pronto`:
   - grava o item na fila do dono pela skill `fila-do-dono`, no formato dela;
   - lembrete a cada 24 h sem resposta;
   - nunca assina sozinho (G5).
4. Evento `assinado`: grava a assinatura no manifesto (quem, quando, hash, frase citada). Unidade pelo F-HAR-8.
5. Com parâmetro legal alterado: o pacote leva o dossiê do `legal.py`, para informar, sem travar (G1).
6. Tag assinada: só com chave. **Dono:** criar a chave e o `user.signingkey` (§8). Sem chave, o manifesto SHA-256
   basta (G2).
7. Trilha por ação (G6): um `PostToolUse` acrescenta uma linha por ferramenta (arquivos, comando sanitizado, exit,
   hora).
   - O custo vem do `scripts/session-cost.mjs`. Se a thread do T3 não gravar nos `.jsonl` [?], o motor registra o custo
     que o T3 informar.
   - Conferir isso nesta fase.
8. Gate de metadados do PR (G4, linha do E3): título e trailers levam `task_id`, `spec_id` e `spec_hash`. **Escolha
   de rotina:** entra na G, e não na E, porque o formato é desta fase.
9. **Handoff:** PR na integração.

### Fase H — Day 2 (H1–H6, C7)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** **já entregues na `main`:** itens 6 (`H4`), 7 (`H5`) e `/health` do item 8 (`H6`). **Mantidos:** item 1 (`H2` `harness/sanitize/` usando `J3`) e campo `release` no `logger.ts` (fecho do `H6`). **Congelados:** item 2 (`H1` fast-track) e itens 3–5 (`H3` + `C7` golden tasks / Bancada RS).

1. Sanitizador (H2): `harness/sanitize/` com CLI.
   - Aplica a máscara do J3 em `server/src/lib/pii/` (F-HAR-9 a), pela exceção nomeada no teste de fronteira.
   - **Espera o PR do J3 na `main`** e a `main` mergeada na `integration/harness`. Não espera a `integration/lgpd`.
   - O motor o roda de novo no início de toda entrada de incidente.
2. Fast-track (H1):
   - o evento `incidente_critico` aceita só entrada que passou pelo sanitizador e cuja classe esteja na lista do H1;
   - pula fila e horário do lote, **não pula gate**;
   - teste de regressão obrigatório;
   - sign-off imediato do dono.
3. Golden tasks do motor (H3):
   - 10 tarefas de PRs mergeados: 2 correções, 2 instrumentações, 2 features pequenas, 1 migração, 1 integração,
     1 adapter, 1 dependência;
   - **a escolha e a lista são desta fase**, gravadas em `harness/golden/tarefas.json`.
4. Golden task por skill `sessao-*` e por papel (C7):
   - critério pass@1 em 4 eixos: envelope válido, diff em `allowed_paths`, tokens no orçamento, testes do PR original
     verdes;
   - é a Bancada RS (A1).
5. Runner `harness/golden/rodar.ts` e baseline:
   - alerta com pass@1 caindo 10 p.p. ou mais, ou mediana de tokens subindo 25% ou mais;
   - o alerta trava a promoção da mudança que o disparou.
6. Deploy com rollback por tag (H4): `scripts/deploy/` novo.
   - Cria a tag `release-AAAAMMDD-HHMM`, confere o `/health` por 5 minutos e volta sozinho à tag anterior.
   - Não escolhe o nome: recebe o do manifesto de release assinado (§4.9, emenda de 03/12).
   - Volta só o app.
   - **Insumo ausente:** o procedimento de deploy de hoje não está no repositório (§10).
7. Restore periódico (H5): `server/scripts/restore-check.mjs`, ao lado do `db-backup.mjs`. Faz:
   - restore em diretório limpo;
   - `PRAGMA integrity_check`;
   - contagens-sentinela contra o manifesto do backup;
   - boot até o healthcheck.
   - O cron fica na VPS.
8. Telemetria mínima (H6):
   - `server/src/lib/logger.ts` grava `release` (tag ou SHA) em toda linha;
   - `/health` (`server/src/app.ts:81`) devolve a versão.
9. **Handoff:** PR na integração.

### Fase I — rotinas, orçamento e concorrência (I1–I3, B2, B5)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** **já cobertos em `Shared/frota/`:** itens 1, 4 e 5 (`I1`, `I4`, `I5` — não duplicar no repo). **Mantido:** item 3 (`I3` trava de concorrência no despacho). **Congelado:** item 2 (`I2` teto dinâmico `p90 × 1,5` com disjuntor).

1. Detectores em `harness/detect/`, só `node:` (F-HAR-1 = a). Um por rotina nova do I1:
   - fila do knip mudou (gardening);
   - hash de modelo, prompt ou `harness/` mudou (golden; no dia 1 roda mesmo sem mudança);
   - diff nos críticos desde a última rodada (mutação);
   - `EVIDENCE_READY` (sign-off, lido pelo OpenBot).
   - Prova: um teste por detector com as duas respostas.
2. Orçamento (I2): `harness/orcamento/calcular.ts`.
   - Teto do papel = p90 do custo por sessão em 30 dias × 1,5, pelo `session-cost.mjs`.
   - O resultado vai para `<git-common-dir>/harness/orcamento.json`, **fora do git**. O `limits.json` guarda só a
     fórmula. **Escolha de rotina:** não regravar um arquivo da lista dura todo mês.
   - Sem histórico, o detector só é medido e não dispara `CIRCUIT_BREAKER_TRIPPED`.
3. Concorrência (I3): o despacho do motor recusa com saída 4 nestes casos:
   - acima de 3 builders;
   - acima das 2 vagas do `heavy-slot`;
   - nó com `write_set` que cruza o de um builder ativo, pelo `paralelo.mjs`.
4. Prompts das rotinas novas, versionados em `harness/rotinas/<rotina>.md`: o 1º passo roda o detector e encerra em
   `SEM_MUDANCA`.
   - Criar a rotina no T3 é do Configurador T3 ou do dono (K2, B3; fora do repositório).
5. OpenBot → T3 por `t3 thread start|send` (B4), e T3 → OpenBot pelo detector de estado (B5). Só documentar o
   contrato em `harness/rotinas/README.md`, porque as rotinas do OpenBot moram fora do repositório.
6. **Handoff:** PR na integração.

### Fase J — LGPD (J1–J4; F-HAR-4 a, com o ajuste do J3 de 03/12)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** `J3` segue em PR próprio na `main` (pré-requisito do `H2`); `J1`, `J2` e `J4` ficam desacoplados das fases F–I e correm como trabalho de produto/compliance em `integration/lgpd` assim que `J3` entrar na `main`.

1. **J3 primeiro, num PR próprio direto na `main`**, antes da fase H, porque o H2 espera por ele:
   - **Por que fora da `integration/lgpd`** (dono, 03/12): a H e o K3 não esperam o fecho da `integration/lgpd` nem o
     J2, que depende de resposta jurídica.
   - Conteúdo: máscara de CPF e CNPJ com e sem pontuação, validados pelo dígito, mais e-mail e telefone.
   - A máscara entra no logger e no `auditFreeTextMask`, com uma função de saída única para telemetria e analytics.
   - Lugar: `server/src/lib/pii/mascara.ts`, função pura, sem dependência e sem I/O (F-HAR-9 a).
   - Não é pilha: o PR sai da `main` e não depende da `integration/lgpd` nem da `integration/harness`.
   - Depois do merge, a `main` é mergeada na `integration/harness` antes do PR da H.
2. J1 (na `integration/lgpd`, como o J2 e o J4):
   - `/// @pii` ou `/// @not-pii` em `server/prisma/schema.prisma`;
   - lint no CI que falha quando um campo com nome de dado pessoal não tem nenhuma das duas;
   - `REDACTED_KEYS` do logger gerado do schema e conferido pelo "codegen em sincronia".
3. J2, só o mecanismo:
   - uma política por modelo num arquivo só (prazo, base legal, ação);
   - o job que aplica a política;
   - o fluxo de exclusão a pedido do titular.
   - **Prazos e bases legais não se fixam aqui.** Pesquisa no acervo `ctresb/leis` pelo `legal.py`, e o ambíguo vai
     ao dono com a pergunta exata (§9).
4. J4: medir primeiro e gravar os números no PR. Depois:
   - `timeout` e `maxWait` em toda `$transaction` interativa;
   - middleware de timeout no Express;
   - teto de `take`;
   - rotação de log.
   - O `busy_timeout` de 5000 e o rate-limit de hoje ficam.
5. **Handoff:** por PR de J. O J3 fecha sozinho na `main`. O J1, o J2 e o J4 fecham com a `integration/lgpd` pela
   tabela da maestro, separados do K3.

### Fecho — `integration/harness` → `main` (K3, K4)

1. Os critérios do §6, todos com prova.
2. Tag `pre-harness-AAAAMMDD` antes do merge (K4).
3. O PR de fecho vai ao lote do dono (lista dura) com o pacote de evidência do próprio programa.
4. As duas saídas da exceção provisória do motor (fase B, item 9; L-20261203-182005-b312), cada uma no seu prazo: "uma
   tarefa por PR de fase" entra em PR próprio antes do fecho; "lacuna sem BRIEF ou sem nó" é planejada junto, entra
   antes de a maestro LLM sair (§6 item 7) e **não é trava do fecho**.

## 4. Contratos esboçados

Fonte em Zod 4 (C1). Todo arquivo gravado leva `versao` (inteiro).
- Versão maior que a do leitor: recusa com saída 1 (`INFRA_ERROR`).
- Versão menor: migra na leitura, sem regravar.

### 4.1 `CodigoSaida` (C2)

```ts
export const CodigoSaida = z.enum([
  'SUCCESS', 'BLOCKED_AMBIGUITY', 'SCOPE_EXCEEDED', 'GATE_FAILED', 'LOOP_DETECTED',
  'BUDGET_EXCEEDED', 'NEEDS_HUMAN', 'INFRA_ERROR', 'NOT_REPRODUCED',
]);
```

- O agente **declara**. O motor decide o código final e só emite `SUCCESS` em `DONE` (C2).
- Mapa do formato antigo:
  - PASS → declaração `SUCCESS`;
  - FAIL → `GATE_FAILED`;
  - BLOCKED → `BLOCKED_AMBIGUITY` quando falta spec, `NEEDS_HUMAN` quando falta ação do dono.

### 4.2 CLI do motor

`npx tsx harness/cli.ts <comando>`.

| Comando | Faz | Saída |
|---|---|---|
| `estado <task_id>` | Imprime o `EstadoTarefa` | 0; 2 se a tarefa não existe |
| `abrir <task_id> --spec <caminho> --autorizacao "<frase>"` | Cria a tarefa em `INTAKE` | 0; 3 se já existe com outro `spec_id` |
| `transicao <task_id> <evento> [--saida <arq>] [--pr <n>] [--frase "<dono>"] [--release <tag>]` | Aplica a tabela do ADR §2.4 | 0 aplicada ou repetida; 3 guarda recusou; 4 limite; 1 infra |
| `envelope <task_id>` | Imprime o `InputEnvelope` da próxima tentativa | 0; 3 se o estado não é despachável |
| `listar [--estado <E>]` | Uma linha por tarefa | 0 |
| `validar <arquivo> --schema <nome>` | Valida no schema | 0 ou 3 |

Mais estas saídas:
- 2 = uso errado (argumento faltando, evento desconhecido).
- Toda recusa imprime **uma** linha `RECUSA <motivo>` em stderr.

### 4.3 `InputEnvelope` (C4)

```ts
export const InputEnvelope = z.object({
  versao: z.literal(1),
  task_id: z.string().regex(/^(L-\d{8}-\d{6}-[0-9a-f]{4}|[A-Z][A-Z0-9-]*)$/), // G4: lacuna ou nó
  no_id: z.string().optional(),
  lacuna_id: z.string().optional(),
  spec_id: z.string(),                         // caminho do BRIEF
  spec_hash: z.string().regex(/^[0-9a-f]{64}$/),
  role: z.enum(['planejador', 'implementador', 'revisor-independente', 'classificador', 'gardening',
    'migration-planner', 'integration-adapter', 'incident-triage', 'merge-resolver', 'dependency-auditor']),
  model: z.string(),
  attempt: z.number().int().min(1),
  max_attempts: z.number().int().min(1),       // = limits.despachos_max
  base_sha: z.string().regex(/^[0-9a-f]{40}$/),
  allowed_paths: z.array(z.string()).min(1),   // do write_set do nó; nunca digitado
  forbidden_paths: z.array(z.string()),        // de harness/paths.json
  token_budget: z.number().int().positive(),   // do I2
  regras_jit: z.array(z.string()),             // caminhos de regra que o papel lê
  autorizacao: z.string().min(1),              // citação literal (ORCH-006)
  contexto: z.array(z.object({ caminho: z.string(), faixas: z.array(z.tuple([z.number(), z.number()])).optional() })),
});
```

### 4.4 `OutputEnvelope` (C3, F-HAR-5)

- 2026-12-03 (correção do PR #1515, achado A4, L-20261203-213346-abd1; opção (a) decidida pelo Configurador T3 por delegação do dono): `papel` é campo obrigatório, com o enum de `role` do §4.3, e `revisao_pass` só aceita `revisor-independente`. Limite: o campo é declarado por quem escreve o envelope; barra engano, não fraude.

```ts
export const OutputEnvelope = z.object({
  versao: z.literal(1),
  task_id: z.string(), attempt: z.number().int().min(1),
  papel: InputEnvelope.shape.role,
  codigo_declarado: CodigoSaida,
  branch: z.string(), head_sha: z.string().regex(/^[0-9a-f]{40}$/).optional(),
  pr: z.number().int().optional(),
  arquivos_tocados: z.array(z.string()),
  gates_locais: z.array(z.object({ nome: z.string(), exit: z.number().int() })),
  bloqueio: z.object({ pergunta: z.string(), opcoes: z.array(z.string()).min(2) }).optional(),
  lacunas_registradas: z.array(z.string()),
  resumo: z.string().max(2000),
}).refine(e => e.codigo_declarado !== 'BLOCKED_AMBIGUITY' || e.bloqueio, 'BLOCKED_AMBIGUITY exige bloqueio');
```

### 4.5 `EstadoTarefa` e `LinhaAuditoria` (C5, G6)

- 2026-12-03 (correção do PR #1515, achados A1 e A4): cada item de `saidas` guarda o `evento` que consumiu o Output Envelope. Envelope que já está em `saidas` tem só dois desfechos: sai 0, nada gravado, se for o envelope que a última transição da tarefa consumiu e a tarefa continuar no estado que ela deixou (repetição, §4.10, no mesmo estado de destino). O motor o reconhece sem campo novo: foi este evento que o consumiu, a última transição é este evento e o `para` dela é o estado atual, ele é o último item de `saidas` e a linha dessa transição não é a da sessão morta (`sem_envelope`). Em todos os outros casos, inclusive com o mesmo evento, sai 3 ("o Output Envelope já foi consumido por `<evento>`"), nada gravado nem contado. Envelope consumido nunca é reavaliado pelas guardas. No destino de `limite`, `ambiguidade`, `revisao_pass` e `e2e_ok` o 0 sai antes de o envelope ser lido, e essa regra não chega a ser aplicada.

```ts
export const EstadoTarefa = z.object({
  versao: z.literal(1), task_id: z.string(), tipo: z.enum(['lacuna', 'no']),
  estado: Estado, spec_id: z.string(), spec_hash: z.string().optional(),
  autorizacao: z.string().min(1),
  attempt: z.number().int().min(0), rodada_revisao: z.number().int().min(0),
  pr: z.number().int().optional(), head_sha: z.string().optional(), release: z.string().optional(),
  saidas: z.array(z.object({ attempt: z.number().int(), evento: Evento, sha256: z.string(), codigo_declarado: CodigoSaida })),
  atualizado_em: z.string().datetime(),
});
export const LinhaAuditoria = z.object({
  versao: z.literal(1), ts: z.string().datetime(), ator: z.enum(['motor', 'hook', 'dono']),
  tipo: z.enum(['transicao', 'acao']), task_id: z.string().optional(),
  de: Estado.optional(), para: Estado.optional(), evento: Evento.optional(),
  ferramenta: z.string().optional(), arquivos: z.array(z.string()).optional(),
  comando: z.string().max(500).optional(),     // já sanitizado (H2/J3)
  exit: z.number().int().optional(), custo: z.object({ tokens: z.number().int() }).optional(),
});
```

### 4.6 `Limites` (C6, I2)

```json
{ "versao": 1, "posse_h": 12, "despachos_max": 3, "sessoes_dia": 8, "rodadas_revisao": 3,
  "vagas_pesadas": 2, "builders_paralelos": 3,
  "orcamento": { "percentil": 90, "fator": 1.5, "janela_dias": 30 } }
```

### 4.7 `paths.json` (D1, D3, D5)

```json
{ "versao": 1,
  "segredo": ["**/.env", "**/.env.local", "**/.env.development", "**/.env.development.local", "**/.env.test",
              "**/.env.test.local", "**/.env.production", "**/.env.production.local", "**/*.pfx", "**/*.p12"],
  "segredo_liberado": ["**/.env.example"],
  "barrado_todos": ["rm -rf <fora da worktree>", "git push --force", "git push -f", "git reset --hard",
                    "git clean -fdx", "git stash (sem -m)", "git checkout <outra branch>", "git switch",
                    "gh pr merge", "curl", "wget", "Invoke-WebRequest", "iwr", "irm", "npm install <pacote>",
                    "npm ci", "prisma migrate reset", "prisma migrate deploy", "teste sem escopo"],
  "papeis": { "implementador": { "leitura": ["**"], "escrita": ["<allowed_paths>"], "proibido": [],
                                  "shell": ["git add|commit|diff|log|status|rebase", "node", "npx", "tsx",
                                            "npm run <script>", "prisma generate", "prisma migrate dev"] },
              "revisor-independente": { "escrita": ["**/__adversarial__/**"], "shell": ["<runner de teste>"] },
              "planejador": { "escrita": ["docs/plano/**", "<BRIEF>"], "shell": [] },
              "dependency-auditor": { "shell": ["npm install (só no container da D2)"] } } }
```

O esboço mostra a forma. A tabela do hook (fase D, item 2) é a fonte de verdade dos padrões. O
`--force-with-lease` fica liberado só na branch da própria sessão (D3).

### 4.8 Saída do detector (B2, F-HAR-1)

- Uma linha no stdout: `SEM_MUDANCA` ou `MUDOU <motivo curto>`.
- Sai 0 nos dois casos e 1 em erro de leitura.
- Erro não é `SEM_MUDANCA`: a rotina para e registra o erro.

### 4.9 Manifesto de evidência (G2–G4)

```json
{ "versao": 1, "task_id": "L-…", "spec_id": "docs/…-brief.md", "spec_hash": "<sha256>", "pr": 0,
  "merge_sha": "<sha>", "release": "release-AAAAMMDD-HHMM",
  "arquivos": [{ "caminho": "<relativo à pasta de evidência>", "sha256": "<hex>", "bytes": 0 }],
  "gerado_em": "<ISO>",
  "assinatura": { "quem": "dono", "quando": "<ISO>", "sha256_manifesto": "<hex>", "frase": "<citação>" } }
```

**Emenda de 2026-12-03 (`L-20261203-162316-3216`, opção (b); decidida pelo Configurador T3 por delegação do dono e
registrada na fila do dono desse dia).** A tag só nasce no deploy (fase H item 6), depois do `pacote_pronto`.

- `release` e `assinatura` são **opcionais** no manifesto da tarefa: gravam-se no `assinado` ou depois dele.
- **Hash do manifesto da tarefa** (`sha256_manifesto`): SHA-256 do JSON canônico (chaves em ordem, sem espaço, UTF-8) de
  **todos os campos menos `release` e `assinatura`**. Hoje entram `versao`, `task_id`, `spec_id`, `spec_hash`, `pr`,
  `merge_sha`, `arquivos` e `gerado_em`; campo novo entra por padrão. Função única: `hashDoManifesto`
  (`harness/schemas/manifesto.ts`).
- **Manifesto de release** (F-HAR-8 a; contrato `harness/schemas/manifesto-release.ts`; lugar padrão
  `evidence/<release>/release.json`):

```json
{ "versao": 1, "release": "release-AAAAMMDD-HHMM",
  "tarefas": [{ "task_id": "L-…", "sha256_manifesto": "<hex>" }],
  "gerado_em": "<ISO>",
  "assinatura": { "quem": "dono", "quando": "<ISO>", "sha256_manifesto": "<hex>", "frase": "<citação>" } }
```

- O nome é **criado ao montar o pacote do release**, e o deploy usa o mesmo.
- `assinatura` é opcional também aqui. O `sha256_manifesto` dela cobre o manifesto de release **menos `assinatura`** (o
  nome `release` entra).
- `assinado --release <tag>` confere o pacote e grava o `release` no **estado** das tarefas listadas (`EstadoTarefa.release`).
  Gravar a assinatura (e o `release`) no manifesto da tarefa é a fase G, item 4.

### 4.10 Bordas (o formulário da skill)

| Borda | Regra |
|---|---|
| **Dado antigo** | Estado com `versao` menor migra na leitura. Tarefa em voo antes da fase B termina pelo método de hoje, sem importação |
| **Fora do motor (provisório)** | Nó com vários PRs de fase e lacuna sem BRIEF ou sem nó, mesmo novos, terminam pelo método de hoje, sem importação. Decisão do dono (03/12, L-20261203-182005-b312, opção (b) em passos). Saídas: "uma tarefa por PR de fase" em PR próprio antes do fecho `integration/harness` → `main`; lacuna sem BRIEF ou sem nó planejada junto, antes de a maestro LLM sair (§6 item 7) |
| **Repetição** | O mesmo evento no mesmo destino é idempotente (0, sem linha nova). O mesmo Output Envelope lido 2 vezes: compara o `sha256` e não conta tentativa |
| **Concorrência** | Trava `wx` por tarefa. Duas rotinas na mesma tarefa: a segunda sai 1 sem gravar. A trava de processo morto é retomada |
| **Uso errado** | Saída 2, com uma linha de uso |
| **Quem pode** | `dono_libera` e `dono_cancela` exigem `--frase` não vazia, gravada na trilha com `ator: dono`. **O motor não autentica o dono:** registra a frase e quem chamou. Quem chama é a sessão que leu a resposta na fila |
| **Contagem** | `attempt` sobe no `despacho`. `rodada_revisao` sobe no `revisao_reprova`. Sessão que morreu sem envelope consome a tentativa quando a posse vence (12 h) |
| **Recusa × limite impresso** | Todo teto **recusa** (saída 4). Nenhum só imprime aviso |
| **Efeito colateral** | A chamada à caixa vem antes da gravação do estado. Se a caixa aceitou e a gravação falhou, repetir o evento é seguro desde que o `tomar` repetido pela mesma sessão não seja recusado [?]: conferir na fase B e, se for recusado, tratar "já é meu" como sucesso |
| **Formato gravado** | JSON com `versao`. A trilha é JSONL que só acrescenta |

## 5. Correspondência caixa × motor (F-HAR-6 = a)

| Evento do motor | Chamada à caixa (só para `tipo: lacuna`) |
|---|---|
| `despacho` (→ `BUILDING`) | `tomar <id> --ferramenta t3 --rotina <r> --sessao "<s>"` |
| `saida_lida` com PR aberto | `set <id> --estado em-pr --destino "PR #<n>" --pr <n>` |
| `limite` (→ `CIRCUIT_BREAKER_TRIPPED`) e `NEEDS_HUMAN` | `set <id> --estado com-dono --destino "<motivo>"` |
| `ambiguidade` (→ `BLOCKED_AMBIGUITY`) | `set <id> --estado com-dono --destino "fork: <pergunta>"` |
| sessão terminou sem PR | `soltar <id>` |
| `assinado` (→ `DONE`) | nenhuma: o `sincronizar` já marca `resolvida` pelo merge |
| `dono_cancela` | `set <id> --estado descartada --destino "<frase>"` |

Para `tipo: no`, o motor é o único dono. O `fold` do plano continua no PR do trabalho (README do plano).

## 6. Definição de pronto (K3)

O programa está pronto quando **todos** os itens abaixo têm prova anexada ao PR de fecho:

1. **Golden tasks:**
   - as 10 do H3;
   - uma por skill `sessao-*` e por papel (C7).
   - O baseline de pass@1 e de tokens fica gravado. A lista sai da fase H; este BRIEF não nomeia PRs.
2. **Um ciclo completo** `INTAKE → … → DONE` numa tarefa de teste real e pequena, rodado pelo motor. A trilha G6 tem
   todas as transições, e o manifesto é assinado.
3. **Ensaio de reversão (K4)** feito uma vez, como descrito no §7. O resultado vai no PR.
4. **CI verde** em todo PR de fase e no PR de fecho da `integration/harness`.
5. **Sign-off do dono** no fecho (G5, item na fila).
6. Os forks F-HAR-1..10 ratificados e citados no PR.
7. **Depois do K3, fora dele:** a maestro LLM sai (B9 a), com a emenda do `maestro.md` em PR próprio.

## 7. Reversão (K4)

- Antes de cada merge na integração e antes do fecho:
  - tag `pre-harness-AAAAMMDD`;
  - cópia datada de `t3.json`, `.claude/agents/` e `.claude/settings.json`.
- **Ensaio:** numa worktree descartável, voltar a `main` à tag, conferir que `lacunas.mjs` e `heavy-slot.cjs` rodam
  com os valores embutidos de antes, e conferir que o estado em `<git-common-dir>/harness/` não quebra nada ao ser
  ignorado.
- Desligar um hook é tirar a linha do `settings.json`, e isso é do dono.

## 8. Ações só do dono, por fase (da tabela "Decidido, não executado")

| Fase que espera | Ação | Item |
|---|---|---|
| P0 / C | Ratificar o PRE-ADR e os forks; dar o "executa" | — |
| D | Ligar o serviço do Docker, se quiser o (b) da D2 | D2 |
| D (fora do repositório) | Trocar a ação "Preparar worktree" para o `.env` sintético (pelo Configurador T3) | D4, K2 |
| E-1 | Colar o bloco `hooks` e o `deny` de `harness/hooks/**` no `.claude/settings.json` | A4, E1 |
| E-3 | Instalar o gitleaks e os binários locais; ligar a fila de merge, se o plano tiver | E3 |
| G | Criar a chave de assinatura | G2 |
| I | `t3 service install`; autorizar o modo de cada rotina nova | B3, B2 |
| já | Remover as worktrees removíveis, ou autorizar o Configurador | I1 (`L-20261203-044904-e83b`) |

## 9. Pendente de validação externa

- **J2:** prazos e bases legais de retenção. Saem da pesquisa no acervo `ctresb/leis` (`legal.py`) na fase J. Esta
  sessão não fez pesquisa legal.
- **G1:** com parâmetro legal alterado, o pacote leva o dossiê. Ele informa e não trava.

## 10. Insumos ausentes

| Insumo | Quem fornece | Fase que espera |
|---|---|---|
| Procedimento de deploy de hoje na VPS (não está no repositório, §1) | Dono, ou a leitura da VPS | H (H4) |
| `worktrees_orfas.mjs` e `heartbeat_mudou.py` da frota (não lidos aqui) | Leitura na fase E-3 / I | E-3, I |
| `REVIEW.md` e o SAST da `D-2026-12-01-ADOCAO-REVISAO` (#1458, aberto) | Merge do #1458 | E-3, F |
| Se `root` é a checkout local e se o `auto` roda sem parar | Configurador T3 | I (e F-HAR-1) |
| Se a thread do T3 grava custo nos `.jsonl` | Configurador T3 | G |
| Se o serviço do Docker sobe | Dono | D |
| Se o plano da conta do GitHub tem fila de merge | Dono | E-3 |

## 11. Achados fora de escopo

- **Excluídos pela A3, e que não voltam por este programa:** chaos de infraestrutura, Infracost, clientes antigos, e
  multi-cliente com proveniência.
- **Já registradas pela decisão:** `L-20261203-005804-141e` (F3) e `L-20261203-044904-e83b` (I1). Nenhuma lacuna nova
  nesta sessão.

## 12. Pendente do merge de outros PRs

| Arquivo ou PR | Quando | O que quebra |
|---|---|---|
| #1504 (moratória) | antes da P0 | Sem a A1, os gates novos da E colidem com a regra ⛔ |
| #1507 (esta decisão) | antes de tudo | Sem a decisão aprovada, nenhuma fase tem autorização |
| `L-20261203-005804-141e` (`scripts/classe-risco.mjs`) | junto da P0 | Mesmo arquivo: dois PRs em paralelo conflitam |
| `L-20261203-061619-e661` (`scripts/lacunas.mjs`, `tomar()` sob corrida) | antes da B; de preferência antes da C | O F-HAR-6 (a) faz o motor confiar na posse da caixa: com dois ganhadores na mesma lacuna, o motor despacha duas vezes. O teste "M2 corrida" (`scripts/lacunas.test.mjs`) já falhou no CI do #1508 (2 ganhadores em 8). A C também toca `scripts/lacunas.mjs`: a correção entra na `main` antes, e a `main` é mergeada na integração. |
| #1458 (`REVIEW.md`, SAST) | antes da E-3 e da F | O SAST e a D6 citam um texto que não está na `main` |
| PR do J3 (máscara, direto na `main`) | antes da H | O H2 usa a máscara do J3 (F-HAR-9 a). Ajuste do dono de 03/12: o J3 é um PR próprio na `main`, fora da `integration/lgpd`. Depois do merge, a `main` é mergeada na `integration/harness` antes do PR da H. A H e o K3 não esperam o fecho da `integration/lgpd` nem o J2. |

## 13. Write-set e registros por fase

| Fase | `write_set` | `registros` (choke points, serial) |
|---|---|---|
| P0 | `scripts/classe-risco.mjs`, `scripts/classe-risco.test.mjs` | — |
| C | `harness/package.json`, `harness/tsconfig.json`, `harness/schemas/**`, `harness/limits.json`, `harness/__tests__/**`, `scripts/worktree-deps.mjs`, `scripts/workspace-layout.test.mjs`, `scripts/lacunas.mjs`, `scripts/lacunas.test.mjs`, `scripts/heavy-slot.cjs`, `scripts/heavy-slot.test.mjs`, `.gitignore` | `package.json`, `package-lock.json`, `.github/workflows/ci.yml` |
| B | `harness/engine/**`, `harness/cli.ts`, `harness/detect/estado.mjs`, `harness/__tests__/**`, `.claude/prompts/maestro.md` | — |
| D | `harness/paths.json`, `harness/schemas/paths.ts`, `harness/hooks/pre-tool-use.mjs`, `harness/gates/escopo.mjs`, `harness/env/**`, `harness/sandbox/**`, `my-app/.env.example`, `my-app/.gitignore`, `.worktreeinclude`, `scripts/worktree-deps.mjs`, `scripts/worktree-deps.test.mjs` | `.github/workflows/ci.yml` |
| E-1 | `harness/hooks/**`, `harness/gates/anti-burla.mjs` | — |
| E-2 | `harness/gates/**`, `harness/criticos.ts`, `harness/criticos.json`, `server/scripts/coverage-gate.js`, `server/eslint.config.mjs`, `my-app/eslint.config.mjs` | `.github/workflows/ci.yml`, `package-lock.json` (se o property-based entrar) |
| E-3 | `harness/gates/**`, `scripts/worktrees-orfas.mjs`, `scripts/worktrees-orfas.test.mjs`, `scripts/zinc-guard*` (ampliar) | `.github/workflows/ci.yml` |
| F | `.claude/agents/**`, `harness/context/**` | — |
| G | `harness/evidence/**`, `evidence/**`, `harness/hooks/post-tool-use.mjs`, `harness/gates/metadados-pr.mjs` | `.github/workflows/ci.yml` |
| H | `harness/sanitize/**`, `harness/golden/**`, `scripts/deploy/**`, `server/scripts/restore-check.mjs`, `server/src/lib/logger.ts`, `server/src/app.ts` | — |
| I | `harness/detect/**`, `harness/orcamento/**`, `harness/rotinas/**` | — |
| J3 (`main`) | `server/src/lib/pii/**` (F-HAR-9 a), `server/src/lib/logger.ts`, `server/src/features/accounting/audit/auditFreeTextMask.ts` | — |
| J (`integration/lgpd`) | `server/prisma/schema.prisma`, `server/src/lib/logger.ts` (`REDACTED_KEYS`, J1), `server/src/middleware/**` (timeout), `server/src/app.ts` | `.github/workflows/ci.yml` |

- `server/src/lib/logger.ts` está no J3, na H e no J1; `server/src/app.ts`, na H e na J.
  - O J3 entra primeiro na `main`, e as duas integrações o recebem pela `main`.
  - Entre a H e a `integration/lgpd`, quem mergear depois rebaseia.
  - O `paralelo.mjs` não as põe na mesma onda.
- O `zinc-guard` é um job do CI. O caminho do script foi conferido só pelo nome do job [?], e a fase E-3 confere.

---

## 14. Fase M — modos de operação, tetos e saída do disjuntor (proposta de 2026-12-03, `L-20261203-230417-ca25`)

- **Status:** PROPOSTA. Os forks F-MOD-1..9 do §14.8 estão com **RATIFICAÇÃO PENDENTE**. Nada desta seção executa antes
  de o dono respondê-los.
- **Efeito da marca acima [V]:** `temForkPendente` (`harness/engine/no.ts:24`) passa a valer para este BRIEF, e o
  `plano_aprovado` de uma tarefa do motor com este `spec_id` é recusado (`transicao.ts:139`). As fases deste programa
  correm fora do motor (exceção da L-20261203-182005-b312, §4.10), então nenhuma fase em andamento é barrada.
- **Esta seção não muda nenhuma linha vigente.** As linhas dos §2 a §13 que a fase altera estão listadas no §14.7 e só
  mudam no PR da implementação, junto com a emenda do ADR. A única linha acrescentada fora daqui é a da tabela do §2.
- **Base lida:** `integration/harness` = `b37016c5a` (fase B mergeada, #1515).
- **Graus:** os mesmos do topo (V, I, ?).

### 14.1 Autorização e o que ela cobre

Fonte: `<git-common-dir>/turno/dono-2026-12-03.md`, item da `L-20261203-230417-ca25`. São três blocos, e este BRIEF
não os mistura.

**Palavras do dono (citadas):**
- "Isso é um caso de 0token, deveria ter métodos que vai dizer quando seguir, quando parar a task, quando já engatilhar
  outra, não? Em vez de exigir a minha frase deve ter mais métricas que são importantes"
- "Deve existir modos de operações, um que vai pegar até terminar todas, um que pega um por vez e um que pega só se o
  humano autorizar"
- Em pergunta de opções: modo padrão = "Com autorização"; saída da parada = "Regra libera 1 vez".

**Decidido pelo dono (registro da fila):**
1. Três modos: (a) até acabar, que puxa a próxima sozinho; (b) uma por vez, que pega uma, leva até o fim ou até travar,
   e para; (c) com autorização, que mostra qual seria a próxima e só começa com o ok dele. Padrão: com autorização. A
   leitura de "um por vez" em (b) é do Configurador, apresentada ao dono.
2. Os tetos valem em todos os modos: sessões por dia, builders paralelos, vagas pesadas e orçamento.
3. Saída do disjuntor: falha de infraestrutura (GitHub, rede, máquina) repete sem gastar tentativa. Com erros
   diminuindo e código novo, o motor libera sozinho UMA vez. Sem progresso, ou na 2ª parada, vai para o dono.
4. Seguir, parar e puxar a próxima são regra do motor, sem modelo (0 token).

**Sugestões do Configurador, sem medição** (o dono pode mudar; entram no §14.3 como escolhas declaradas, não como
decisão): ordem da próxima; parada antes do limite; no modo até acabar, travada vai à fila e 3 seguidas pausam; só o
dono troca o modo.

**Continua só do dono, e esta fase não automatiza:** assinar a entrega, cancelar ou descartar, ambiguidade de
requisito, lei, dinheiro, o que não tem volta, e o que já era dele antes. A fase não dá ao motor nenhum merge.

**Passo 1 da skill:** a autorização cobre planejar e, com os forks respondidos, implementar este item em PR próprio
antes do fecho. Ela **não** cobre as lacunas `L-20261203-212230-56ff`, `-220342-d750` e `-222909-1a4d`, que seguem com
o dono; onde esta fase encosta nas mesmas linhas, o ponto está no F-MOD-8, sem resposta minha.

### 14.2 O que o motor mede (0 token) e o que falta para medir

Estado de hoje [V]: `EstadoTarefa` (§4.5) guarda `attempt`, `rodada_revisao`, `pr`, o último `head_sha` e `saidas`. O
coletor do CI (`transicao.ts:90`, `ciDoPr`) lê `gh pr checks --json bucket,name,state` e devolve só `verde` ou
`nao_verde`: os nomes dos checks são descartados, e check pendente conta como `nao_verde`. O Output Envelope (§4.4)
traz `gates_locais: [{nome, exit}]`, que é declaração da sessão. Nada disso responde "o mesmo erro", "diminuíram" ou
"código novo".

**O que passa a ser gravado:** uma **medição** por leitura de CI que não saiu verde, em `medicoes[]` no estado:

```ts
const Medicao = z.object({
  ciclo: z.number().int().min(1),          // sobe a cada liberação (do dono ou da regra)
  despacho: z.number().int().min(1),       // nº do despacho, que nunca volta a 0 (ver item 2 do §14.4)
  ts: z.string().datetime(),
  head_sha: z.string(),                    // lido antes e depois da leitura dos checks; se mudou, não há medição
  diff_hash: z.string(),                   // SHA-256 do `gh pr diff` normalizado (ver "código novo")
  granularidade: z.enum(['check', 'teste']),
  falhas: z.array(z.string()),             // ids ordenados; no máximo 200, o resto vira `…+N` no fim
  n: z.number().int().min(0),              // total de falhas, mesmo quando `falhas` foi cortada
  assinatura: z.string(),                  // SHA-256 da lista completa de ids, ordenada
  infra: z.boolean(),                      // nenhum `fail`, só `cancel` (ver F-MOD-6)
});
```

| Métrica | Como o motor mede | Fonte | O que falta hoje |
|---|---|---|---|
| **CI concluído** | nenhum check com `bucket: pending`; sem isso não há medição e a chamada sai 3 ("CI ainda rodando") | `gh pr checks` (já em `LEITURAS`, `merge-queue.ts:9`) | o coletor não separa pendente de vermelho [V] |
| **O mesmo erro** | `assinatura` igual à da medição anterior do mesmo `ciclo`, as duas com `granularidade: teste`. No grão `check` a assinatura não muda enquanto o mesmo job estiver vermelho, então ali ela **não** conta como mesmo erro | medição | o estado não guarda os nomes das falhas [V]; sem ids de teste a métrica não existe (F-MOD-3) |
| **Os erros diminuíram** | `n` menor que o da medição anterior do mesmo `ciclo`, na **mesma** `granularidade`; granularidades diferentes não se comparam e contam como "sem progresso" | medição | idem; e, no nível de check, um job que cai de 10 testes vermelhos para 3 tem a mesma assinatura e o mesmo `n` (F-MOD-3) |
| **Código novo** | `diff_hash` que não aparece em nenhuma medição anterior do mesmo `ciclo` | `gh pr diff` (já em `LEITURAS`) | o estado guarda só o último `head_sha` [V] |
| **Falha de infraestrutura** | três casos, cada um com a sua pergunta: CI sem `fail` e com `cancel` (F-MOD-6); sessão morta, posse vencida sem envelope (`saida.ts:91`, F-MOD-5); `INFRA_ERROR` declarado no envelope (F-MOD-4) | `gh pr checks`; relógio e ausência do arquivo; envelope | só a sessão morta é medida pelo motor hoje; o resto é declaração [V] |
| **1ª ou 2ª parada; liberação já usada** | contadores `paradas` e `liberacoes_auto` no estado | estado | não existem [V] |
| **Travadas seguidas (modo até acabar)** | contador em `modo.json` (§14.5) | arquivo do modo | não existe [V] |

**Por que `diff_hash` e não o SHA da árvore.** O merge ou o rebase da base muda o `head_sha` e a árvore sem trabalho
novo. O `diff_hash` é o SHA-256 do diff do PR contra a base, sem as linhas `index …` e sem os números das linhas `@@`.
Merge da base que não toca os arquivos do PR dá o mesmo hash. Merge da base que mexe no contexto de um arquivo do PR
dá hash novo e conta como código novo: é um falso positivo aceito, limitado porque a liberação automática é uma só.
Voltar a um estado já medido (A, B, A) **não** é código novo.

**Onde a medição é gravada.** No `ci_vermelho` e **também no `limite`**. Hoje, no teto, o `ci_vermelho` sai 4 sem
gravar (`cabeTentativa`, `maquina.ts`) e o coletor do `limite` não lê o CI (`saida.ts:132`): a tentativa que decide a
liberação ficaria sem medição [V]. O `limite` de tarefa com PR aberto passa a medir antes de decidir.

**O que continua sendo declaração.** `gates_locais` do envelope não entra em medição nem libera nada. Só a medição do
CI, lida pelo motor, sustenta a regra.

**Medição de infraestrutura não entra em comparação.** Medição com `infra: true` tem `n = 0` e pode trazer o diff
novo. As três comparações (mesmo erro, diminuíram, código novo) e as guardas da `regra_libera` usam só medições com
`infra: false`; a de infra fica gravada para o teto de repetições e para a trilha.

**Limite honesto (grau I):** sem o item 4 do §14.4 (falhas por id de teste), a regra "erros diminuindo" quase nunca
dispara no caso comum, porque a contagem por check não desce enquanto o job não fica verde, e "o mesmo erro" não é
medido. A liberação automática fica correta, porém rara, e a parada antecipada só pega o caso "sem código novo". O
mesmo vale quando o artefato falta e a medição cai para `check`. É o F-MOD-3.

### 14.3 Escolhas declaradas (o dono pode mudar; não são forks)

| # | Escolha | De quem | Parâmetro (`harness/limits.json`) |
|---|---|---|---|
| E-1 | Ordem da próxima: `FAST_TRACK_HOTFIX` primeiro; depois lacuna P0, lacuna P1, e a mais antiga entre o resto (lacunas e nós) | Configurador; o hotfix na frente é leitura minha do H1 | — |
| E-2 | Parar antes do limite quando o mesmo erro se repete 2 vezes (só medido por id de teste, §14.2) ou não há código novo | Configurador; a restrição ao grão `teste` é do planejador | `mesmo_erro_max: 2` |
| E-3 | No modo até acabar, a tarefa travada vai à fila do dono e as outras seguem; 3 travadas seguidas pausam | Configurador | `travadas_seguidas_max: 3` |
| E-4 | Só o dono troca o modo; a troca fica na trilha | Configurador | — |
| E-5 | "Diminuíram" é contagem menor. Falha nova entre as que restam não impede | planejador | — |
| E-6 | A regra só libera parada por **teto de tentativas**. Orçamento estourado não libera (os tetos valem em todos os modos); `NEEDS_HUMAN`, E2E vermelho depois do merge, PR fechado e sign-off recusado são do dono (ADR §2.4); a 4ª rodada de revisão é linha da 56ff (F-MOD-8) | planejador | — |
| E-7 | O modo mora em `<git-common-dir>/harness/modo.json`, fora do git. Arquivo ausente = com autorização | planejador | — |
| E-8 | Tarefa gravada antes desta fase não ganha liberação automática (§14.5, "dado antigo") | planejador | — |
| E-9 | `proxima` só ordena tarefas que já estão no motor. Abrir tarefa (`abrir --spec --autorizacao`) continua sendo planejamento, fora do encadeamento | planejador | — |

A ordem "P0, P1, a mais antiga" é da caixa: a prioridade é derivada por `prioridade()` (`scripts/lacunas.mjs:160`) e
não é campo gravado da lacuna [V]; se o `show` e o `list --json` a imprimem não foi reconferido nesta sessão [I], e o motor pode importar a função (`doScript`, `harness/engine/no.ts`). Enquanto a 2ª saída da b312 não
entrar (lacuna sem BRIEF fora do motor), a ordem só alcança as lacunas que têm BRIEF e tarefa aberta.

### 14.4 Checklist

Uma fase, um PR sobre a `integration/harness`, antes do fecho. Os blocos M1 a M4 são a ordem de trabalho e os pontos
de handoff; o PR é um só, porque o dono pediu a emenda do ADR "no mesmo PR".

**M1 — identidade e medição**

1. **Estado na versão seguinte**, com `ciclo`, `despachos`, `paradas`, `liberacoes_auto`, `infra_seguidas` e
   `medicoes` (§14.5). O detector (`harness/detect/estado.mjs`: `CAMPOS_DO_ESTADO`, `VERSAO_LIDA`) acompanha.
   - Prova: teste que lê um estado gravado pela fase B (fixture real, não sintética) e o migra; o teste de paridade
     do detector; teste de que o leitor antigo recusa o arquivo novo com saída 1 (`armazem.ts:54`).
2. **Identidade de despacho no envelope** (consome a `L-20261203-231110-5fcc`): o envelope e o nome do arquivo usam um
   número de despacho que nunca volta a 0. Sem isso, a repetição de infra e a liberação reescrevem `<attempt>.json` e
   a regra do envelope consumido (§4.5) recusa bytes iguais [V: `saida.ts:50` e `:60`].
   - Prova: dois despachos seguidos sem `attempt` subir entregam envelopes distintos e os dois são aceitos; o mesmo
     envelope entregue de novo continua saindo 3 ou 0 pela regra de hoje.
3. **Medição do CI** no `ci_vermelho` e no `limite` (§14.2): só com checks concluídos; `head_sha` lido antes e depois.
   - Prova: testes com `gh` de mentira para pendente (sai 3, nada gravado), cabeça que mudou no meio (sai 1), vermelho
     (medição gravada) e só cancelado (`infra: true`).
4. **Falhas por id de teste** (só se F-MOD-3 = a): os jobs de teste publicam um artefato `harness-falhas.json`
   (`{versao, head_sha, job, falhas: [ids]}`) e o motor o lê.
   - `gh run download` não está em `LEITURAS` [V]: entra como leitura nova, e `merge-queue.ts` é da lista dura.
   - Prova: medição com `granularidade: teste`; artefato ausente ou de outro `head_sha` cai para `check`.

**M2 — saída do disjuntor**

5. **Parada antecipada (E-2):** no `ci_vermelho`, `mesmo_erro_max` medições seguidas com a mesma assinatura no grão
   `teste`, ou medição sem código novo, levam ao `CIRCUIT_BREAKER_TRIPPED` (`LOOP_DETECTED`) mesmo com tentativa sobrando. Esta parada é
   "sem progresso": vai ao dono.
   - Medições de infra ficam fora da conta (§14.2). No grão `check`, o mesmo job vermelho com diff novo **segue**.
   - Prova: casos de tabela (mesmo erro 2 vezes por teste; diff repetido; erro diferente com diff novo segue ao
     `BUILDING`; mesmo check vermelho com diff novo segue; medição de infra no meio não muda o resultado).
6. **`regra_libera`:** evento novo, `CIRCUIT_BREAKER_TRIPPED → PLAN_APPROVED`, ator `motor`. Guardas, todas medidas:
   parada por teto de tentativas (E-6); `paradas = 1`; `liberacoes_auto < liberacoes_auto_max`; as duas últimas
   medições do ciclo mostram erros diminuindo **e** código novo. Efeito: `ciclo + 1`, `liberacoes_auto + 1`, e o que a
   linha do `dono_libera` fizer com `attempt`, `rodada_revisao` e o PR (F-MOD-8).
   - A linha da trilha leva os números que decidiram (`n` antes e depois, os dois `diff_hash` curtos).
   - Prova: a tabela do §14.6, caso a caso; a 2ª parada nunca libera; tarefa migrada nunca libera.
7. **O que vai ao dono diz o porquê:** o item da fila da parada traz "sem progresso" (com a assinatura repetida ou o
   diff repetido) ou "2ª parada", e as opções de hoje (`dono_libera`, `dono_cancela`).
   - Prova: o texto do item em cada um dos três motivos.
8. **Infraestrutura não gasta tentativa:** a linha `BUILDING → BUILDING` do `INFRA_ERROR` deixa de subir `attempt` e
   passa a subir `infra_seguidas`; qualquer outro desfecho zera `infra_seguidas`. O que conta como infraestrutura e o
   teto de repetições saem do F-MOD-4, do F-MOD-5 e do F-MOD-6.
   - Cada repetição é um despacho: conta nas sessões do dia, no orçamento e na concorrência (decisão 2 do dono).
   - Para `tipo: lacuna`, a caixa conta todo `tomar` e recusa o 4º (`scripts/lacunas.mjs:419`) [V]: é o F-MOD-9.
   - Prova: N repetições de infra não mexem em `attempt`; a de número teto + 1 para no disjuntor e vai ao dono.

**M3 — modos e a próxima**

9. **Arquivo do modo e comando `modo`** (§14.5). Só muda com `--frase` do dono; a troca grava uma linha na trilha
   (`ator: dono`, `tipo: acao`, sem `task_id`).
   - Prova: arquivo ausente lê como com autorização; troca sem `--frase` sai 2; a linha da trilha existe.
10. **Comando `proxima`:** imprime a próxima pela ordem E-1 e se ela pode começar agora (modo e tetos), sem mudar nada.
    - Prova: tabela de ordem (hotfix, P0, P1, mais antiga, empate pelo `task_id`); saída estável em duas chamadas.
11. **Guarda de modo no 1º `despacho` da tarefa** (`despachos = 0`): com autorização exige o ok do dono (F-MOD-1);
    uma por vez recusa enquanto a vez estiver usada por outra tarefa; até acabar recusa enquanto estiver pausado.
    - Os despachos seguintes da mesma tarefa (nova tentativa, repetição de infra, liberação) **não** passam pela
      guarda de modo: quem começou termina ou trava. Os tetos continuam valendo em todos.
    - Uma por vez: o 1º despacho grava `vez: {usada_por: <task_id>}`. A vez só volta a `livre` por ato do dono
      (`modo --definir`, inclusive repetindo o mesmo modo): o modo "pega uma, leva até o fim ou até travar, e para".
    - As tarefas fora do motor (exceção da b312) **não** são alcançadas pelos modos enquanto a exceção valer.
    - Prova: matriz modo × situação, com a saída de cada célula (0, 3 ou 4); a 2ª tentativa da tarefa que usou a
      vez passa; outra tarefa é recusada mesmo depois de a primeira chegar a `DONE`.
12. **Os tetos valem nos três modos:** teste em matriz, 3 modos × (sessões do dia, builders, vagas pesadas, orçamento),
    cada célula recusando com saída 4. Esta fase não cria teto: usa as guardas da fase I (item 3) e a de hoje.
13. **Travadas seguidas (E-3):** no modo até acabar, tarefa que entra em `CIRCUIT_BREAKER_TRIPPED` ou
    `BLOCKED_AMBIGUITY` soma 1; tarefa que chega a `EVIDENCE_READY` zera; em `travadas_seguidas_max` o modo fica
    pausado e entra **um** item na fila. Só o dono despausa.
    - Prova: 2 travadas, 1 que chega, 3 travadas: pausa só no fim; o item da fila é um.

**M4 — encadeamento e registro**

14. **Comando `avancar`:** para cada tarefa não final, aplica as transições que o motor observa sozinho
    (`ci_verde`, `ci_vermelho`, `merge_observado`, `pr_fechado`, sessão morta, `regra_libera`) e, no fim, imprime
    `PROXIMA <task_id>` ou `NADA <motivo>`. Idempotente: duas chamadas seguidas sem fato novo não gravam nada.
    - Ele **não abre sessão**. Abrir sessão é de quem o chamou (§14.6, "Encadeamento").
    - Prova: duas chamadas seguidas (a 2ª não acrescenta linha à trilha); duas ao mesmo tempo (a trava por tarefa
      deixa uma passar); tarefa em `CIRCUIT_BREAKER_TRIPPED` com liberação pendente é retomada.
15. **Quem lê o envelope chama o `avancar` no mesmo turno** (`.claude/prompts/maestro.md` e os prompts de rotina da
    fase I): depois do `saida_lida`, roda `avancar` e segue a linha impressa.
    - Prova: revisão do diff do prompt; o trecho cita o comando e as duas respostas.
16. **Emenda datada** do ADR-HARNESS (texto no §14.7), nota no PRE-ADR (F-HAR-10) e as linhas deste BRIEF listadas no
    §14.7, no mesmo PR.
    - Prova: `grep` das frases da tabela do §14.7 não encontra mais a redação antiga sem a emenda ao lado.
17. **`harness/limits.json`** com os parâmetros novos; `VERSAO` do `scripts/lacunas.mjs` sobe (linha 17 do script).
    O `instalar` **não** roda de worktree da integração: fica para depois do fecho, na `main`.
    - Prova: os testes de leitura do `limits.json` em `scripts/lacunas.test.mjs` e `scripts/heavy-slot.test.mjs`.
18. **Handoff:** PR aberto na integração, em draft até o CI verde, com as "Escolhas tomadas" (§14.3) e as respostas
    dos forks citadas. Se a sessão chegar ao limite de contexto, fecha no fim do M2 e a seguinte continua **no mesmo
    PR**.

**O que a revisão deve conseguir provar:** que nenhuma liberação acontece sem as duas medições; que a 2ª parada nunca
se libera sozinha; que nenhum modo passa por cima de um teto; que repetição de infra tem teto; que arquivo antigo e
arquivo novo não se corrompem um ao outro.

### 14.5 Contratos esboçados e bordas

```ts
// EstadoTarefa: o que entra (o resto fica como no §4.5). A versão sobe 1 sobre a que estiver na integração.
ciclo: z.number().int().min(1),
despachos: z.number().int().min(0),        // todo `despacho`, inclusive repetição de infra; nunca volta a 0
paradas: z.number().int().min(0),          // entradas em CIRCUIT_BREAKER_TRIPPED
liberacoes_auto: z.number().int().min(0),
infra_seguidas: z.number().int().min(0),
medicoes: z.array(Medicao).max(20),        // as mais novas; a trilha guarda o resumo de todas

// Evento: + 'regra_libera'

// <git-common-dir>/harness/modo.json
export const Modo = z.object({
  versao: z.literal(1),
  modo: z.enum(['ate_acabar', 'uma_por_vez', 'com_autorizacao']),
  desde: z.string().datetime(), frase: z.string().min(1),
  vez: z.union([z.literal('livre'), z.object({ usada_por: z.string() })]),  // só lida no modo uma_por_vez
  travadas_seguidas: z.number().int().min(0),
  pausado: z.object({ desde: z.string().datetime(), motivo: z.string() }).optional(),
});

// limits.json: + "mesmo_erro_max": 2, "liberacoes_auto_max": 1, "travadas_seguidas_max": 3,
//                "infra_seguidas_max": <F-MOD-4>
```

| Comando | Faz | Saída |
|---|---|---|
| `modo` | Imprime o modo, a vez e a pausa | 0 |
| `modo --definir <m> --frase "<dono>" --sessao <s>` | Troca o modo, libera a vez e tira a pausa | 0; 2 sem `--frase` ou com modo desconhecido |
| `proxima` | Imprime `{modo, proxima?, pode, recusa?}` em JSON; não grava | 0 |
| `avancar` | Item 14 | 0 com `PROXIMA` ou `NADA`; 1 se alguma leitura externa falhou (o que deu certo fica gravado) |
| `transicao <id> regra_libera` | Item 6 | 0; 3 se alguma guarda falha |

| Borda | Regra |
|---|---|
| **Dado antigo, lido pelo motor novo** | Migra na leitura: `ciclo: 1`, `despachos: attempt`, `paradas`: 1 se o estado é `CIRCUIT_BREAKER_TRIPPED`, senão 0; `liberacoes_auto` = o teto (E-8: a trilha pode ter perdido paradas antigas pela retenção de 180 dias, L-20261203-231111-0a8a); `medicoes: []` |
| **Dado novo, lido pelo motor antigo** | O estado é comum às worktrees. Motor antigo recusa com saída 1 (`armazem.ts:54`) e o detector antigo lança (`estado.mjs:49`) [V]. Fecha, não corrompe. Consequência: worktree de rotina criada de uma `main` anterior ao fecho para de ler o estado assim que a 1ª tarefa for gravada pelo motor novo |
| **Repetição** | `regra_libera` repetido no destino sai 0 sem linha nova. `avancar` repetido não grava. `modo --definir` com o mesmo modo regrava `desde` e a linha da trilha (é ato do dono) |
| **Concorrência** | Trava `wx` por tarefa, como hoje; `modo.json` com a mesma trava. Dois `avancar`: o que perde a trava de uma tarefa pula essa tarefa e sai 1 no fim. Processo que morre entre o `limite` e o `regra_libera`: a tarefa fica no disjuntor com a marca `liberavel` na linha do `limite`, sem item na fila; o próximo `avancar` aplica a liberação, ou, se a guarda já não passa, escreve o item e para |
| **Uso errado** | Saída 2: modo desconhecido, `--definir` sem `--frase`, evento sem tarefa |
| **Quem pode** | `regra_libera` e `avancar`: qualquer chamador, porque só guardas medidas decidem. `modo --definir`: frase do dono, gravada com `ator: dono`; o motor não autentica (mesma regra do §4.10) |
| **Contagem** | `attempt` sobe como hoje, menos na repetição de infra. `despachos` sobe em todo despacho e nunca zera. `paradas` nunca zera. `liberacoes_auto`: F-MOD-2. `infra_seguidas` zera em qualquer desfecho que não seja infra. `travadas_seguidas` zera quando uma tarefa chega a `EVIDENCE_READY` e na troca de modo |
| **Recusa × impresso** | Todo teto recusa com saída 4. `proxima` só imprime. Nenhum aviso substitui recusa |
| **Efeito ao lado** | Fila do dono: o motor escreve o item de parada (como hoje) e o item de pausa; **não** escreve item quando a regra libera. Caixa: na liberação pela regra, a lacuna não vai a `com-dono` (F-MOD-9 diz como o `tomar` seguinte passa) |
| **Formato gravado** | `modo.json` e o estado, com `versao`; linha de trilha de `regra_libera` com `comando` = `{n_antes, n_depois, diff_antes, diff_depois}`; linha de `modo` com `{modo, frase, sessao}` |

### 14.6 Como o motor decide, caso a caso, e o encadeamento

| Situação medida | O motor faz | Quem é chamado |
|---|---|---|
| CI vermelho, erro diferente do anterior ou 1ª medição, diff novo, tentativa sobrando | `ci_vermelho` → `BUILDING` (gasta tentativa, como hoje) | ninguém |
| Mesmo erro `mesmo_erro_max` vezes (por id de teste), ou sem código novo | para (`LOOP_DETECTED`) | dono, "sem progresso" |
| Teto de tentativas, 1ª parada, erros diminuindo e código novo, liberação não usada | para e libera pela regra, 1 vez | ninguém; fica na trilha |
| Teto de tentativas sem as duas condições | para | dono, "sem progresso" |
| 2ª parada, por qualquer motivo | para | dono, "2ª parada" |
| Infraestrutura, abaixo do teto de repetições | repete sem gastar tentativa | ninguém |
| Infraestrutura, no teto | para | dono |
| Orçamento, `NEEDS_HUMAN`, E2E vermelho, PR fechado, sign-off recusado, ambiguidade | como hoje | dono |

**Encadeamento.** O que o motor decide sem modelo: se a tarefa segue, para ou libera, e qual é a próxima. O que ele
**não** faz: abrir a sessão do implementador, que é um modelo e custa tokens em qualquer desenho.

- **Fim de sessão:** quem lê o Output Envelope (hoje a maestro; depois as rotinas da fase I) aplica o `saida_lida` e
  chama `avancar` no mesmo turno. O `avancar` devolve `PROXIMA <id>` e essa mesma sessão despacha. Não há sessão extra.
- **Espera externa (o CI):** o estado local não muda quando o CI termina, então o detector de hoje
  (`harness/detect/estado.mjs`) responde `SEM_MUDANCA` [V]. Alguém precisa chamar `avancar`. Quem chama é o F-MOD-7.
  O ADR §2.2 já registra que a tarefa agendada do T3 sempre abre sessão com modelo: com ela, a **decisão** é de 0
  token e a **acordada** custa o prefixo da sessão.
- Esta sessão não criou rotina, tarefa agendada do Windows nem ajuste do repositório. O que o desenho pede nesse
  sentido está escrito como pergunta no F-MOD-7.

### 14.7 Emenda do ADR-HARNESS — TEXTO PROPOSTO (não aplicado; entra no PR da implementação)

A emenda contém só o que as frases do dono decidiram. O que depende de fork está entre colchetes e não entra enquanto
o fork não tiver resposta. As definições de medição ficam neste BRIEF (§14.2), não no ADR.

> **Emenda de AAAA-MM-DD (`L-20261203-230417-ca25`; decidida pelo dono em 2026-12-03, fila `dono-2026-12-03.md`).**
> Frases do dono: "Isso é um caso de 0token, deveria ter métodos que vai dizer quando seguir, quando parar a task,
> quando já engatilhar outra, não? Em vez de exigir a minha frase deve ter mais métricas que são importantes"; "Deve
> existir modos de operações, um que vai pegar até terminar todas, um que pega um por vez e um que pega só se o humano
> autorizar"; modo padrão: "Com autorização"; saída da parada: "Regra libera 1 vez".
>
> 1. **§2.2, modos de operação.** O motor tem três modos: até acabar, uma por vez e com autorização. O padrão é com
>    autorização. Os tetos (sessões por dia, builders paralelos, vagas pesadas e orçamento) valem nos três. Seguir,
>    parar e puxar a próxima são regra do motor, sem modelo. A frase "a maestro despacha sessões" passa a ler-se
>    "despacha a tarefa que o motor indica, quando o modo permite". [Como o ok do modo com autorização é dado: F-MOD-1.]
> 2. **§2.4, linha `BUILDING → BUILDING` (`INFRA_ERROR`).** Falha de infraestrutura (GitHub, rede, máquina) repete
>    **sem gastar tentativa**. Substitui "gasta tentativa (F-HAR-10 a)". [O que o motor mede para aceitar a falha como
>    infraestrutura e o teto de repetições: F-MOD-4, F-MOD-5 e F-MOD-6.]
> 3. **§2.4, linha nova `CIRCUIT_BREAKER_TRIPPED → PLAN_APPROVED` (`regra_libera`).** Com erros diminuindo e código
>    novo, medidos pelo motor, ele libera sozinho uma vez. Sem progresso, ou na 2ª parada, a saída continua sendo o
>    `dono_libera` ou o `dono_cancela`. [O que a liberação faz com `attempt`, `rodada_revisao` e o PR segue a linha do
>    `dono_libera`: F-MOD-8. "Uma vez" por tarefa ou por liberação do dono: F-MOD-2.]
> 4. **§2.4, marcador "Sem tentativa automática depois de `CIRCUIT_BREAKER_TRIPPED` (I2)."** Passa a: "Depois de
>    `CIRCUIT_BREAKER_TRIPPED` há no máximo uma liberação automática, pela regra do item 3. Fora dela, só o dono."
> 5. **§2.4, marcador do F-HAR-10.** "O `INFRA_ERROR` gasta tentativa" passa a "O `INFRA_ERROR` não gasta tentativa".
>    As outras três saídas não mudam: param no disjuntor, e cabe ao dono reverter, abrir hotfix ou cancelar.

**Frases que ficam contraditas** (cada citação conferida por busca literal no arquivo [V], linhas em `b37016c5a`;
citação que atravessa quebra de linha foi lida nas duas linhas):

| Onde | Frase | O que acontece com ela |
|---|---|---|
| `ADR-HARNESS.md:48-50` | "a maestro despacha sessões e mergeia pela tabela" | item 1 da emenda; o merge não muda |
| `ADR-HARNESS.md:83` | guardas do `despacho` | ganha a guarda de modo (item 1); builders e vagas entram pela fase I |
| `ADR-HARNESS.md:97` | linha `limite` | ganha a parada antecipada (E-2), que é **sugestão do Configurador**, não frase do dono; é a mesma linha da 56ff (F-MOD-8) |
| `ADR-HARNESS.md:98` | "gasta tentativa (F-HAR-10 a)" | item 2 |
| `ADR-HARNESS.md:102` | `dono_libera` como única saída do disjuntor | item 3 acrescenta a linha `regra_libera`; a linha do `dono_libera` em si é da 1a4d e da d750 (F-MOD-8) |
| `ADR-HARNESS.md:109` | "Sem tentativa automática depois de `CIRCUIT_BREAKER_TRIPPED` (I2)." | item 4 |
| `ADR-HARNESS.md:110-112` | "O `INFRA_ERROR` gasta tentativa." | item 5 |
| `ADR-HARNESS.md:123-124` | "a maestro vira despachante e depois sai" | continua verdade; lê-se com o item 1 |
| `ADR-HARNESS.md:59` ("O motor não mergeia") e `harness/engine/merge-queue.ts:12` ("o motor só lê o GitHub") | o motor não escreve no GitHub | **só** com F-MOD-6 (a), que dá ao motor o `gh run rerun`; o F-MOD-3 (a) acrescenta uma leitura (`gh run download`), sem contradizer. O merge não muda em nenhum caso |
| `PRE-ADR-HARNESS.md:275-277` | "(a) `INFRA_ERROR` volta ao `BUILDING` **gastando** tentativa … Saem pelo `dono_libera` ou pelo `dono_cancela` de hoje." | nota datada ao lado, apontando a emenda |
| `PRE-ADR-HARNESS.md:282-283` | "Mantém o I2: sem tentativa automática depois do disjuntor. Na (b), uma falha de infraestrutura que se repete roda sem teto." | nota datada; o risco "sem teto" que a recomendação apontava é o que o F-MOD-4 responde |
| `PRE-ADR-HARNESS.md:293` | "O F-HAR-10 (a) vira linhas da tabela do ADR §2.4." | nota datada |
| `D-2026-12-02-LINHA-DETERMINISTICA.md:536-537` (I2) | "Ao estourar: `CIRCUIT_BREAKER_TRIPPED`. … Não há nova tentativa automática." | fora do pedido da emenda, mas contradita: nota datada, se o dono quiser a decisão anotada |
| `D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE` e `CLAUDE.md` raiz | "no máximo 3 despachos por lacuna (o 4º pedido vira `com-dono`)" | contradita para `tipo: lacuna` pela repetição de infra e pela liberação (F-MOD-9); **não** está nas frases do dono |
| Este BRIEF, `:183` (fase B, item 1) | "`INFRA_ERROR` gasta tentativa" | muda no PR da implementação |
| Este BRIEF, §4.2, §4.4, §4.5, §4.6 | CLI, envelope, estado e limites | ganham os contratos do §14.5 |
| Este BRIEF, §4.10 "Contagem" (`:681`) | "Sessão que morreu sem envelope consome a tentativa quando a posse vence (12 h)" | depende do F-MOD-5 |
| Este BRIEF, §5 | tabela caixa × motor | linha nova para `regra_libera` e para a repetição de infra (F-MOD-9) |
| `harness/engine/saida.ts:90-98` | a sessão morta vale como `INFRA_ERROR` e gasta tentativa | depende do F-MOD-5 |

### 14.8 Forks — RATIFICAÇÃO PENDENTE

Cada um traz as opções, a recomendada primeiro, e o custo. Nenhum se ratifica aqui.

**F-MOD-1 — No modo com autorização, o que vale como o ok do dono?** O ADR §2.2 diz que a maestro despacha, e o
`executa` do nó cobre o BRIEF inteiro (`D-2026-10-28-FLUXO-AUTONOMO`). O padrão novo é "só começa com o ok dele".
- (a) **Recomendada.** O ok é por tarefa, exigido só no 1º despacho dela: o motor põe na fila "a próxima seria X" e
  esse `despacho` exige a frase. É a
  letra da decisão. Custo: um item na fila por tarefa enquanto o modo for o padrão; o fluxo autônomo de hoje passa a
  depender de o dono trocar o modo.
- (b) O `executa` do nó já é o ok das tarefas daquele nó; a pergunta só aparece para tarefa sem `executa`. Custo: o
  modo padrão quase não muda o comportamento de hoje, e "com autorização" vira nome sem efeito para nó autorizado.

**F-MOD-2 — "Libera sozinho UMA vez": uma vez por tarefa ou uma vez a cada liberação do dono?**
- (a) **Recomendada.** Uma vez na vida da tarefa. "Na 2ª parada vai para o dono" lê-se assim sem ajuste. Custo: tarefa
  longa que o dono já liberou não ganha outra chance automática.
- (b) Uma vez por ciclo do dono: o `dono_libera` devolve a liberação. Custo: uma tarefa pode alternar parada e
  liberação sem fim visível para o dono, e `paradas` deixa de bastar como contador.

**F-MOD-3 — Em que grão o motor conta "erros"?**
- (a) **Recomendada.** Por id de teste, com um artefato de falhas publicado pelos jobs de teste. Custo: mexe no
  `.github/workflows/ci.yml` (registro; a fase D e a E-2 também o tocam), nos reporters de teste, e dá ao motor a
  leitura `gh run download` (`merge-queue.ts`, lista dura).
- (b) Por check do CI, sem artefato. Custo: nenhum arquivo fora do `harness/`; em troca, a regra do dono fica quase
  inerte, porque um job vermelho continua um job vermelho até ficar verde, e "o mesmo erro" deixa de ser medido (a
  parada antecipada só pega diff repetido).

**F-MOD-4 — `INFRA_ERROR` declarado pela sessão: o que o motor exige para não gastar tentativa, e qual é o teto?** A
decisão do dono não fixa teto, e o PRE-ADR recusou a opção sem teto.
- (a) **Recomendada.** A declaração vale quando o motor mede que não houve código novo desde o despacho (mesmo
  `diff_hash`; sem PR aberto não há o que medir e vale a declaração), com teto de 3 seguidas; no teto, para e vai ao
  dono. Custo: o estado não guarda a branch da tarefa [V], então antes do PR o motor confia na sessão dentro do teto.
- (b) Só não gasta tentativa a falha que o motor mede sozinho (F-MOD-5 e F-MOD-6); `INFRA_ERROR` declarado continua
  gastando. Custo: rede ou GitHub fora do ar durante a sessão consome tentativa, contra a letra da decisão.
- (c) A declaração basta, com o mesmo teto. Custo: sessão que declara infra sem trabalhar ganha repetições grátis.

**F-MOD-5 — Sessão morta (posse de 12 h vencida, sem envelope) é falha de infraestrutura?** Hoje vale como
`INFRA_ERROR` e gasta tentativa (`saida.ts:90`).
- (a) **Recomendada.** Continua gastando tentativa. O motor não distingue máquina reiniciada de sessão que se perdeu,
  e cada repetição custa 12 h de posse. Custo: máquina que cai consome tentativa.
- (b) Não gasta, e conta no teto do F-MOD-4. Custo: até 3 × 12 h de espera antes de o dono ver o item.

**F-MOD-6 — CI sem falha e com check cancelado: quem manda rodar de novo?** O ADR §2.2 diz que o motor não mergeia, e o
`somenteLeitura` (`merge-queue.ts:12`) recusa tudo que não seja leitura do PR.
- (a) **Recomendada.** O motor ganha uma escrita, `gh run rerun <id> --failed`, só quando a medição é `infra: true`,
  contada no teto do F-MOD-4. É o único desenho de 0 token. Custo: emenda a mais no ADR (o motor passa a escrever no GitHub), fora das
  frases do dono, e mudança em `merge-queue.ts` (lista dura).
- (b) O motor não escreve: a repetição é um despacho novo, sem gastar tentativa, e a sessão reexecuta. Custo: uma
  sessão com modelo para apertar um botão, contada nas sessões do dia e no orçamento.

**F-MOD-7 — Quem chama o `avancar` quando o CI termina e nenhuma sessão está acordada?**
- (a) **Recomendada, por ser a que menos supõe.** As rotinas que já existem no T3 chamam o `avancar` no 1º passo.
  Custo: toda acordada abre sessão com modelo (o prefixo, ~30 a 80 mil tokens pelo cliente usado, medida do `CLAUDE.md`
  raiz), e a espera dura até a rotina seguinte. Não cria nada novo.
- (b) Uma tarefa agendada do Windows roda `avancar` a cada N minutos e só abre sessão do T3 (`t3 thread start`, B4)
  quando sair `PROXIMA`. É a única com 0 token durante a espera. Custo: **pergunta ao dono**, porque esta sessão não
  cria tarefa agendada; e depende de dois fatos não conferidos [?]: se `t3 thread start` abre sessão a partir de um
  processo sem janela, e o que acontece depois de reiniciar a máquina.
- (c) A sessão, antes de encerrar, deixa um processo esperando o CI. Custo: depende de o T3 não matar processos
  filhos e de a máquina não reiniciar [?, assumido]; se falhar, falha calada.

**F-MOD-8 — Sobreposição com a 56ff, a d750 e a 1a4d (não decididas; não resolvo).** A `regra_libera` herda as duas
perguntas da linha `ADR-HARNESS.md:102`: se a liberação lê o PR (1a4d) e se zera `rodada_revisao` (d750). A parada
antecipada (E-2) mexe na linha `:97`, a mesma da 4ª rodada (56ff).
- (a) **Recomendada.** O dono responde as três antes de a fase M começar, e a `regra_libera` faz o mesmo que o
  `dono_libera` fizer. Custo: a fase M espera três respostas.
- (b) A fase M copia o comportamento de hoje e é reaberta quando as três saírem. Custo: duas emendas nas mesmas
  linhas do ADR e retrabalho no motor.

**F-MOD-9 — Lacuna da caixa: o teto de 3 despachos da caixa cede à repetição de infra e à liberação pela regra?** A
caixa conta todo `tomar`, recusa o 4º e só o dono recomeça a conta (`scripts/lacunas.mjs:46-48`, `:419`) [V]. É regra
do dono (`D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE`).
- (a) **Recomendada.** A caixa ganha duas entradas para o motor: despacho de infra que não conta, e recomeço da conta
  na liberação pela regra, cada um gravado no histórico da lacuna. Custo: muda `scripts/lacunas.mjs` (com `VERSAO`),
  emenda a decisão de custo e a linha do `CLAUDE.md` raiz.
- (b) O teto da caixa fica absoluto: a repetição de infra e a liberação valem só para `tipo: no`; lacuna vai ao dono
  no 4º despacho. Custo: a decisão nova não vale para a Linha de defeitos, que é onde mais tarefas travam.

### 14.9 Dependências de merge

| Arquivo ou PR | Quando | O que quebra se a ordem inverter |
|---|---|---|
| Fase I (guardas de builders, vagas e orçamento; detectores) | antes | "Os tetos valem em todos os modos" não tem o que testar: hoje só existe a guarda de sessões do dia, e ela é por rotina (`transicao.ts:82`) [V] |
| `L-20261203-231110-5fcc` (identidade de ciclo no envelope) | antes, ou junto como item 2 | Repetição de infra e liberação reescrevem `<attempt>.json` e o envelope consumido recusa |
| 1ª saída da b312 ("uma tarefa por PR de fase") | antes | As duas mudam `EstadoTarefa`: quem entra depois sobe a versão de novo e migra duas vezes. Entrando antes, a fase M parte da versão dela |
| 2ª saída da b312 (lacuna sem BRIEF no motor) | logo depois; não trava | Sem ela a ordem P0, P1 só alcança lacuna com BRIEF e tarefa aberta |
| `L-20261203-212230-56ff`, `-220342-d750`, `-222909-1a4d` | antes (F-MOD-8 a) | Duas emendas nas mesmas linhas do ADR |
| Fase D (`t3/harness-fase-d`: `ci.yml`, hooks, gates) | antes | Com F-MOD-3 (a), o `ci.yml` é registro das duas |
| Fase E-2 (gates de teste no CI) | antes, se F-MOD-3 = a | O artefato de falhas sai dos mesmos jobs |
| Fecho `integration/harness` → `main` | depois | O dono pediu este item em PR próprio antes do fecho |

Ver também, sem mudar por esta fase: `L-20261203-231110-dc0d` (linha fantasma se o `rename` falhar: a `regra_libera`
herda o risco e o `avancar` repetido o expõe mais vezes), `L-20261203-231111-0a8a` (retenção de 180 dias: motivo da
E-8) e `L-20261203-233122-a513` (no destino do `limite`, repetir sai 0 antes de abrir o envelope: a medição do item 3
é gravada na 1ª chamada, e a repetição não mede de novo).

### 14.10 Write-set, registros e ações do dono

| Fase | `write_set` | `registros` |
|---|---|---|
| M | `harness/engine/**`, `harness/cli.ts`, `harness/schemas/**`, `harness/detect/estado.mjs`, `harness/limits.json`, `harness/__tests__/**`, `.claude/prompts/maestro.md`, `docs/adr/ADR-HARNESS.md`, `docs/adr/PRE-ADR-HARNESS.md`, `docs/operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md`, `scripts/lacunas.mjs`, `scripts/lacunas.test.mjs` | `.github/workflows/ci.yml` (só com F-MOD-3 a) |

- `harness/limits.json` e `harness/engine/merge-queue*` estão na lista dura: o PR vai ao lote do dono.
- A nota do nó `HARNESS` **não** foi tocada nesta sessão (o diff ficou só neste BRIEF). O `write_set` do nó já cobre
  `harness/**`; os caminhos de `docs/` e de `scripts/` acima entram na nota quando a fase for autorizada.

**Ações só do dono:** responder os forks F-MOD-1..9; responder a 56ff, a d750 e a 1a4d; trocar o modo quando quiser
(comando `modo --definir`, com a frase dele); com F-MOD-7 (b), criar a tarefa agendada.

**Insumos ausentes:** se `t3 thread start` abre sessão a partir de um processo sem janela e o que o T3 faz com
processos filhos de uma sessão encerrada (Configurador T3; F-MOD-7); como `scripts/heavy-slot.cjs` valida campo novo
do `limits.json` (não lido aqui [?]; o item 17 confere).

**Pendente de validação externa:** nada. Esta fase não tem regra fiscal, contábil nem legal.

**Achados fora de escopo:** nenhum registro novo na caixa. O que apareceu (check pendente contado como vermelho, estado sem a branch da tarefa, teto de despachos da caixa) é deste item e está nos itens 3 e 8 e nos forks F-MOD-4 e F-MOD-9.
