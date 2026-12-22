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

- **Já prontos (não reconstruir):** `P0` (na `main`); `C`, `B`, `D`, `E-1`, `E-2` e `CF-1` (prontos só na
  `integration/harness`, a levar à `main` em fatias); `H4` e `H5` (na `main`, `#1537`/`#1553`);
  `/health` com `release` do `H6` (`server/src/app.ts`); `I1`, `I4` e `I5` (detectores 0-token e ponte OpenBot/T3 já
  ativos em `Shared/frota/`).
- **Escopo ativo restante até `K3`:**
  - **`E-3` (essencial):** cadeia de suprimento, migração e contrato API/FE (cortar perfumaria a11y/i18n/tokens).
  - **`J3` na `main` + `release` no `logger.ts` (`H6`)** e **5 peças em fatias direto na `main`**, uma por PR:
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

## Emenda 2026-12-15 — Fatias direto na `main`

Dono, 2026-12-15 20:36, chat: "Harness: confirmo o corte, executa o PR de documentos, fatias direto na main." Registro: `D-2026-12-10-HARNESS-RECORTE-ENXUTO` §6.

- O recorte de 10/12 está confirmado.
- Cada peça vai à `main` em fatia pequena, com PR próprio, revisor e aprovação do dono. Não há mais PR
  único de fecho `integration/harness` → `main`.
- Onde as fases C a E-2 dizem "PR na integração", o texto é histórico: registra como foram feitas.
- A emenda das 20:36 não autoriza despachar código. A Fase C foi autorizada depois, no mesmo dia: "Harness Fase C:
  executa" (dono, chat).

Respostas do dono às quatro perguntas (2026-12-15, ~21:40, chat; registro no §6 da decisão):

1. **Fase F, itens 7 a 12, e Fase I, item 7:** "Congelar todos". Ficam fora do programa.
2. **Fases prontas só na `integration/harness` (C, B, D, E-1, E-2 e CF-1):** "Por fase, dividindo". Uma fase
   por vez; a que passar de 15 arquivos ou 800 linhas vira mais de um PR.
3. **Critério "Golden tasks" do K3:** "Tirar enquanto congelado". Nada entra no lugar.
4. **Ramo `integration/harness`:** "Guardar e decidir no fim". Apagar só com novo OK do dono.

---

## 0. Rastreio: item da decisão → onde este programa o usa

Se o dono corrigir um item no lote do #1507, mexa só nas linhas desta tabela que citam esse item.

| Item | Onde entra |
|---|---|
| A1 moratória revogada | Libera os gates novos da fase E e a Bancada RS (C7). Pré-condição, não fase |
| A2 branch longa, um PR por fase (substituída em 15/12 por fatias na `main`) | §2; F-HAR-3 (fatia da E); F-HAR-4 (branch da J) |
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
| Healthcheck do server | `app.get('/health', …)` em `server/src/app.ts:134` | V |
| Script de deploy na VPS | Não está no repositório: há `docker-compose.yml`, os 2 `Dockerfile` e `scripts/migrate-deploy.mjs`, e nenhum script de deploy com tag e healthcheck | V (por `git ls-files`) |
| Mutação | `server/scripts/mutation-common.mjs`, `mutation-diff.mjs` e `mutation-slices.mjs` existem | V |
| CLI da caixa de lacunas (v10) | `set <id> --estado …`, `tomar <id> --ferramenta --rotina --sessao`, `soltar <id>`, `sincronizar`. Estados: `aberta`, `em-sessao`, `em-pr`, `resolvida`, `com-dono`, `descartada` | V |

## 2. Fases, ordem e quem faz (K1, A2, A5)

Cada peça é uma fatia com PR próprio para a `main` (emenda de 15/12, no lugar da A2), feita pelo `implementador`
(Sonnet). O `revisor-independente` (Opus) revisa cada PR, porque `harness/**` passa a vermelho (F3), em até 3
rodadas, e o dono aprova cada um.

| Fase | Alvo | Conteúdo | Depende de | Vai ao lote do dono pela `LOTE_DURO`? |
|---|---|---|---|---|
| **P0** (se F-HAR-2 = a) | `main` | Ampliação do `classe-risco` (F3) | #1504 | Sim: toca a `LOTE_DURO` |
| **C** | feita na `integration/harness`; vai à `main` em fatias | Workspace, schemas, limites, fronteira, CI | P0 na `main` | Sim: `harness/limits.json` |
| **B** | feita na `integration/harness`; vai à `main` em fatias | Motor, estados, CLI, trilha e detector | C; lacuna `L-20261203-061619-e661` corrigida (§12) | Sim: `harness/engine/merge-queue*` |
| **D** | feita na `integration/harness`; vai à `main` em fatias | Caminhos, segredo, shell, `.env` sintético, container | B | Sim: `harness/paths.json` e `harness/hooks/**` |
| **E-1 / E-2 / E-3** (F-HAR-3 = a) | E-1/E-2 feitas na `integration/harness`, vão à `main` em fatias; E-3: `main` | Gates de 0 token | D | E-1 sim; E-2 e E-3 só se tocarem a lista dura |
| **F** | `main`, fatia própria | Agentes e contexto JIT | E-1 | Não (`.claude/**` já é vermelho) |
| **G** | `main`, fatia própria | Evidência, manifesto e trilha por ação | B, F | Sim, se o hook do G6 ficar em `harness/hooks/**` |
| **H** | `main`, fatia própria | Day 2 | G; J3 na `main` (F-HAR-9) | Não, salvo hook |
| **I** | `main`, fatia própria | Detectores das rotinas e orçamento | B | Não |
| **J3** (ajuste de 03/12) | `main`, PR próprio | Máscara de PII (`server/src/lib/pii/`), logger e `auditFreeTextMask` | pode começar depois da E-2 (K1); mergeado **antes da H** | Pelo `classe-risco pr` (não toca `server/prisma/**`) |
| **J** (F-HAR-4 = a) | `integration/lgpd` | LGPD: J1, J2 e J4 | começa depois da E-2 | Sim: `server/prisma/**` |
| **Fecho** | `main` | Prova do K3 (§6), sem PR único | Última fatia do recorte na `main` e J3. **Não** espera a `integration/lgpd` nem o J2 | Sim |

Regra comum a todas as fases:
- A sessão de implementação fecha com handoff ao fim de cada fase: PR aberto, CI verde e o retorno.
- Uma fatia só começa com as fatias de que depende já na `main`.
- Antes do merge de cada fatia na `main` entra a tag `pre-harness-AAAAMMDD` (K4).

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
   dia, 2 rodadas, 2 vagas pesadas, 3 builders, e a fórmula do I2 (§4.6).
9. Os scripts passam a ler o `limits.json`:
   - `scripts/lacunas.mjs`: `TETO_DESPACHOS`, `PRAZO_POSSE_H`, `TETO_SESSOES_DIA` (linhas 200–202);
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
     grava, salvo o 4 (teto): esse grava antes de sair a parada, o estado, a trilha e a fila (§5, linha `teto-caixa`).
   - Prova: teste com uma caixa falsa que recusa o `tomar`.
9. Emenda do `maestro.md` (B9 b):
   - o passo que hoje decide estado passa a chamar `npx tsx harness/cli.ts transicao …`;
   - a maestro continua despachando e mergeando pela tabela;
   - tarefa que já estava em voo antes da fase B termina pelo método de hoje, sem importação para o motor. **Escolha
     de rotina, declarar no PR.**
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
   - O `allowed_paths` vem do Input Envelope da sessão (`.harness/entrada.json`). **Escolha de rotina:** a própria sessão
     grava o arquivo com `envelope <task_id> --gravar` (§4.3), e o hook o lê. A opção `--gravar` existe hoje só na branch `integration/harness`; na `main` o comando sai 2 até a fase D entrar.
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
   - A biblioteca (`fast-check` [I]) já é devDependency do `server/` (`^4.11.0`, em `server/package.json`), então não é
     dependência nova ali. No `my-app` ela ainda não está declarada: aí entra pelo `dependency-auditor` e pelo container da
     D quando houver Docker.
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
11. **Handoff:** PR próprio na `main`, com revisor e aprovação do dono.

### Fase F — agentes e contexto (D6, F1, F2)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** **mantidos** apenas item 1 (`revisor-independente` confinado em `**/__adversarial__/**`), item 3 (Output Envelope JSON enxuto) e item 5 (`harness/context/montar.ts`). **Congelado:** item 2 (os 6 subagentes novos).
>
> **Emenda 2026-12-15 (dono, "Congelar todos"):** itens 7 a 12 **congelados**.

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
6. **Handoff:** PR próprio na `main`, com revisor e aprovação do dono.

Os itens 7 a 12 completam a rotina de construção (dono, chat, 08/12: "Pode alterar o plano e adicionar tbm o
portless"). Entram no mesmo PR, antes do handoff do item 6.

7. Ligação do builder com o motor: emendar `.claude/agents/implementador.md`, que hoje não cita nenhum dos dois
   envelopes.
   - Começa por `.harness/entrada.json` (`envelope <task_id> --gravar`, opção que existe hoje só na branch `integration/harness`; na `main` sai 2 até a fase D) e fica nos `allowed_paths` dele.
   - Com `tentativa_anterior` (item 8), continua a branch que ela cita, em vez de começar de novo.
   - Termina com o Output Envelope do item 3, com cada gate rodado em `gates_locais`.
   - Prova: uma tarefa de exemplo vai do envelope de entrada ao de saída, e o motor aceita a saída.
8. Segunda tentativa: o builder recebe o que a anterior fez e por que não passou. Hoje o envelope só leva o número.
   - Campo opcional `tentativa_anterior` no `InputEnvelope` (§4.3): código declarado, gates que falharam, `branch`,
     `head_sha`, `pr`, arquivos tocados e `resumo`.
   - Quem monta é o motor, nunca digitado. O `saidas` do estado guarda só `attempt`, `evento`, `sha256` e
     `codigo_declarado`, então o motor passa a copiar os outros campos ao consumir a saída (`harness/engine/saida.ts`).
     Regerar o JSON Schema.
   - Se a Fase M (PR #1518) entrar antes, usa as medições e o número de despacho dela, sem criar um segundo.
   - Prova: teste em que a 2ª tentativa recebe o gate que falhou na 1ª, e a 1ª não leva o campo.
9. Pacote de leitura, o que o `montar.ts` (item 5) entrega. Hoje o `contexto` leva só o caminho do BRIEF
   (`harness/engine/envelope.ts:73`).
   - Vai no `contexto` do envelope: o BRIEF, os arquivos citados nele que existem e, na 2ª tentativa, os arquivos
     tocados na anterior.
   - **Escolha de rotina:** até 30 entradas, nessa ordem; arquivo com mais de 400 linhas entra por faixas.
   - Prova: teste do teto e da ordem.
10. Endereço por pasta (portless, sem instalar nada): cada worktree sobe o app com nome e portas próprios, como
    `<pasta>.localhost:3010` (front) e `:3011` (back).
    - O `harness/env/gerar-sintetico.mjs` grava `PORT` e `ALLOWED_ORIGIN` no `server/.env` e
      `NEXT_PUBLIC_API_BASE_URL` no `my-app/.env.local`. A porta tem de estar no arquivo: o `server/.env` vence a
      variável do comando (`server/src/config/env.ts:16`).
    - A porta do front vai no comando de subir (`-p`) [?].
    - **Escolha de rotina:** o checkout principal fica em 3000/3001; os pares das worktrees saem de 3010 em diante e
      ficam anotados em `<git-common-dir>/harness/portas.json`, fora do git.
    - Vale para pasta preparada depois da mudança. Pasta com env pronto não é regravada.
    - Conferir nesta fase [?]: login com cookie pelo nome novo; chamada feita pelo Node a `*.localhost`; o Next em
      desenvolvimento aceitar o nome.
    - A ferramenta Portless fica como opção. Instalar é decisão do dono.
    - O botão "Preparar worktree" e os de subir o app no T3 ficam fora do repositório (Configurador T3, K2).
    - Prova: duas worktrees no ar ao mesmo tempo, cada front falando com o próprio back.
11. Banco de teste por pasta, só com dados de mentira.
    - O caminho do `DATABASE_URL` já é próprio de cada worktree. Falta criar, migrar e semear na preparação.
    - Nunca copiar nem apontar para banco com dado real.
    - Prova: worktree nova sobe o back até o healthcheck [?], e o `server/.env` aponta para dentro dela.
12. Conferir a tela antes de entregar, quando o diff mexe em tela.
    - O builder sobe o app no endereço da pasta e abre a tela alterada pelo `scripts/runbook-tela.mjs`, que já existe,
      com `base` e `api` da pasta e a senha `$SEED_ADMIN`.
    - O resultado vai em `gates_locais` (`nome: "tela"`). O print fica fora do commit, porque a pasta de evidência é
      versionada.
    - Os passos entram no `implementador.md` (item 7).
    - Prova: uma tarefa de tela de exemplo entrega o gate `tela`.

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
9. **Handoff:** PR próprio na `main`, com revisor e aprovação do dono.

### Fase H — Day 2 (H1–H6, C7)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** **já entregues na `main`:** itens 6 (`H4`), 7 (`H5`) e `/health` do item 8 (`H6`). **Mantidos:** item 1 (`H2` `harness/sanitize/` usando `J3`) e campo `release` no `logger.ts` (fecho do `H6`). **Congelados:** item 2 (`H1` fast-track) e itens 3–5 (`H3` + `C7` golden tasks / Bancada RS).

1. Sanitizador (H2): `harness/sanitize/` com CLI.
   - Aplica a máscara do J3 em `server/src/lib/pii/` (F-HAR-9 a), pela exceção nomeada no teste de fronteira.
   - **Espera o PR do J3 na `main`**. Não espera a `integration/lgpd`.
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
   - Cria `release-AAAAMMDD-HHMM`, confere o `/health` por 5 minutos e volta sozinho à tag anterior.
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
   - `/health` (`server/src/app.ts:134`) devolve a versão.
9. **Handoff:** PR próprio na `main`, com revisor e aprovação do dono.

### Fase I — rotinas, orçamento e concorrência (I1–I3, B2, B5)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** **já cobertos em `Shared/frota/`:** itens 1, 4 e 5 (`I1`, `I4`, `I5` — não duplicar no repo). **Mantido:** item 3 (`I3` trava de concorrência no despacho). **Congelado:** item 2 (`I2` teto dinâmico `p90 × 1,5` com disjuntor).
>
> **Emenda 2026-12-15 (dono, "Congelar todos"):** item 7 **congelado**.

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
6. **Handoff:** PR próprio na `main`, com revisor e aprovação do dono.
7. Apps no ar (dono, chat, 08/12; entra no mesmo PR, antes do handoff do item 6). Complementa o item 3:
   - o builder encerra o app que subiu antes de entregar, só os próprios processos, nunca por porta ou nome de outra
     worktree;
   - **Escolha de rotina:** no máximo 2 apps no ar ao mesmo tempo, o mesmo número das vagas do `heavy-slot`.
   - Prova: teste com o teto cheio, e conferência de que nada da pasta ficou no ar depois da entrega.

### Fase J — LGPD (J1–J4; F-HAR-4 a, com o ajuste do J3 de 03/12)

> **Emenda 2026-12-10 (`D-2026-12-10-HARNESS-RECORTE-ENXUTO`):** `J3` segue em PR próprio na `main` (pré-requisito do `H2`); `J1`, `J2` e `J4` ficam desacoplados das fases F–I e correm como trabalho de produto/compliance em `integration/lgpd` assim que `J3` entrar na `main`.

1. **J3 primeiro, num PR próprio direto na `main`**, antes da fase H, porque o H2 espera por ele:
   - **Por que fora da `integration/lgpd`** (dono, 03/12): a H e o K3 não esperam o fecho da `integration/lgpd` nem o
     J2, que depende de resposta jurídica.
   - Conteúdo: máscara de CPF e CNPJ com e sem pontuação, validados pelo dígito, mais e-mail e telefone.
   - A máscara entra no logger e no `auditFreeTextMask`, com uma função de saída única para telemetria e analytics.
   - Lugar: `server/src/lib/pii/mascara.ts`, função pura, sem dependência e sem I/O (F-HAR-9 a).
   - Não é pilha: o PR sai da `main` e não depende da `integration/lgpd` nem da `integration/harness`.
   - Depois do merge, a fatia do H2 sai da `main` já com a máscara.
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

### Fecho, sem PR único (K3, K4)

1. Os critérios do §6, todos com prova, depois da última fatia na `main`.
2. Tag `pre-harness-AAAAMMDD` antes do merge de cada fatia (K4).
3. O pacote de evidência do próprio programa vai ao dono como item de sign-off na fila (G5).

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

- 2026-12-08 (dono, chat): a Fase F (item 8) acrescenta o campo opcional `tentativa_anterior`; `versao` continua 1. O
  bloco abaixo é o de hoje.

```ts
export const InputEnvelope = z.object({
  versao: z.literal(1),
  task_id: z.string().regex(/^(L-\d{8}-\d{6}-[0-9a-f]{4}|[A-Z][A-Z0-9-]*)$/), // G4: lacuna ou nó
  no_id: z.string().optional(),
  lacuna_id: z.string().optional(),
  spec_id: z.string(),                         // caminho do BRIEF
  spec_hash: z.string().regex(/^[0-9a-f]{64}$/),
  role: z.enum(['planejador', 'implementador', 'revisor-independente', 'classificador', 'gardening',
    'migration-planner', 'integration-adapter', 'incident-triage', 'merge-resolver', 'dependency-auditor',
    'testador-e2e']),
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

Prova do `e2e_ok` (dono, chat, 2026-12-16):

- **"Papel próprio".** O envelope do E2E declara `papel: testador-e2e`; o de outro papel, inclusive o do implementador,
  é recusado com saída 3. O papel é declarado por quem escreve o envelope: barra engano, não fraude.
- **"A última versão do PR".** O `head_sha` do envelope é obrigatório e igual à cabeça do PR (`headRefOid`) que o
  `merge_observado` já lê e grava na tarefa; o `e2e_ok` não lê o GitHub para isso.
  - Limite: não é o commit do merge. O que foi testado pode diferir do que entrou na `main`, por exemplo quando a base
    andou depois do último push do PR.
- Diff sem superfície de runtime segue valendo `nao_aplicavel`, sem envelope.

```ts
export const OutputEnvelope = z.object({
  versao: z.literal(1),
  task_id: z.string(), attempt: z.number().int().min(1),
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

```ts
export const EstadoTarefa = z.object({
  versao: z.literal(1), task_id: z.string(), tipo: z.enum(['lacuna', 'no']),
  estado: Estado, spec_id: z.string(), spec_hash: z.string().optional(),
  autorizacao: z.string().min(1),
  attempt: z.number().int().min(0), rodada_revisao: z.number().int().min(0),
  pr: z.number().int().optional(), head_sha: z.string().optional(), release: z.string().optional(),
  saidas: z.array(z.object({ attempt: z.number().int(), sha256: z.string(), codigo_declarado: CodigoSaida })),
  atualizado_em: z.string().datetime(),
  linha_pendente: LinhaAuditoria.optional(),   // gravada com o estado; sai quando a trilha a tem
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
{ "versao": 1, "posse_h": 12, "despachos_max": 3, "sessoes_dia": 8, "rodadas_revisao": 2,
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

### 4.10 Bordas (o formulário da skill)

| Borda | Regra |
|---|---|
| **Dado antigo** | Estado com `versao` menor migra na leitura. Tarefa em voo antes da fase B termina pelo método de hoje, sem importação |
| **Repetição** | O mesmo evento no mesmo destino é idempotente (0, sem linha nova). O mesmo Output Envelope lido 2 vezes: compara o `sha256` e não conta tentativa |
| **Concorrência** | Trava `wx` por tarefa. Duas rotinas na mesma tarefa: a segunda sai 1 sem gravar. A trava de processo morto é retomada |
| **Uso errado** | Saída 2, com uma linha de uso |
| **Quem pode** | `dono_libera` e `dono_cancela` exigem `--frase` não vazia, gravada na trilha com `ator: dono`. **O motor não autentica o dono:** registra a frase e quem chamou. Quem chama é a sessão que leu a resposta na fila |
| **Contagem** | `attempt` sobe no `despacho`. `rodada_revisao` sobe no `revisao_reprova`. Sessão que morreu sem envelope consome a tentativa quando a posse vence (12 h). **Uma parada, um ok (dono, 2026-12-17):** a lacuna tem duas contagens com o mesmo teto de 3, `attempt` no motor e as sessões na caixa, e cada uma pode estourar sozinha (a reprova com re-despacho gasta sessão sem gastar `attempt`). No limite de qualquer uma, a lacuna vai à caixa do dono e o motor para, juntos e na mesma chamada, com o motivo na trilha. Um `dono_libera` zera as duas |
| **Recusa × limite impresso** | Todo teto **recusa** (saída 4). Nenhum só imprime aviso |
| **Efeito colateral** | A chamada à caixa vem antes da gravação do estado. Se a caixa aceitou e a gravação falhou, repetir o evento é seguro desde que o `tomar` repetido pela mesma sessão não seja recusado [?]: conferir na fase B e, se for recusado, tratar "já é meu" como sucesso |
| **Formato gravado** | JSON com `versao`. A trilha é JSONL que só acrescenta |

## 5. Correspondência caixa × motor (F-HAR-6 = a)

| Evento do motor | Chamada à caixa (só para `tipo: lacuna`) |
|---|---|
| `despacho` (→ `BUILDING`) | `tomar <id> --ferramenta t3 --rotina <r> --sessao "<s>"`. Se o `tomar` sai 4 (4ª sessão), a caixa já pôs a lacuna em `com-dono`, e o motor vai a `CIRCUIT_BREAKER_TRIPPED` na mesma chamada (linha `teto-caixa`: não gasta `attempt`), grava a recusa dela no `comando` da trilha e anota a fila do dono. A chamada sai 4 do mesmo jeito, e um `despacho` repetido sai 3, nunca "repetido". O `dono_libera` leva a `PLAN_APPROVED` com `attempt` 0 |
| `saida_lida` com PR aberto | `set <id> --estado em-pr --destino "PR #<n>" --pr <n>` |
| `limite` (→ `CIRCUIT_BREAKER_TRIPPED`) e `NEEDS_HUMAN` | `set <id> --estado com-dono --destino "<motivo>"` |
| `ambiguidade` (→ `BLOCKED_AMBIGUITY`) | `set <id> --estado com-dono --destino "fork: <pergunta>"` |
| `dono_libera`, e `spec_entregue` depois de `BLOCKED_AMBIGUITY` | Só se a lacuna está `com-dono` (dono, 2026-12-16). Com PR aberto: `set <id> --estado em-pr --destino "PR #<n>, reaberta pelo dono: <frase>" --pr <n>`, e o próximo `tomar` é correção. Sem PR, ou com ele fechado sem merge: `set <id> --estado aberta --destino "reaberta pelo dono: <frase>" --sem-pr`. A caixa trata essa saída de `com-dono` (para `aberta` ou `em-pr`) como o ok do dono, qualquer que tenha sido a parada, e recomeça a conta de 3 sessões (`tetoBase` = despachos até ali); antes só recomeçava se a parada fosse o teto dela. Com o PR já mergeado (dono, 2026-12-17): correção nova, `set <id> --estado aberta --destino "reaberta pelo dono, correção nova depois do PR #<n> mergeado: <frase>" --sem-pr`. Fechado ou mergeado, o PR sai da tarefa e da lacuna, e a tentativa nova publica outro. O `sincronizar` não resolve a `com-dono` que foi ao dono depois do merge: ela espera a resposta |
| sessão terminou sem PR | `soltar <id> --ferramenta t3 --rotina <r> --sessao "<s>"`: só solta a posse dessa sessão, e a de outra rotina fica (sai 0, "não solta"). A identidade é a da última linha de `despacho` da trilha; sem ela o motor não solta nada, e a posse vence sozinha em 12 h. O `soltar <id>` sem identidade segue soltando qualquer posse, para o dono ou o maestro, a mão |
| `assinado` (→ `DONE`) | nenhuma: o `sincronizar` já marca `resolvida` pelo merge |
| `dono_cancela` | `set <id> --estado descartada --destino "<frase>"` |

Para `tipo: no`, o motor é o único dono. O `fold` do plano continua no PR do trabalho (README do plano).

## 6. Definição de pronto (K3)

O programa está pronto quando **todos** os itens abaixo têm prova registrada depois da última fatia, no
item de sign-off do dono:

1. **Golden tasks: fora do critério enquanto H3 e C7 estiverem congelados** (dono, 2026-12-15: "Tirar enquanto
   congelado"). Nada entra no lugar. O texto original volta a valer se descongelar:
   - as 10 do H3;
   - uma por skill `sessao-*` e por papel (C7).
   - O baseline de pass@1 e de tokens fica gravado. A lista sai da fase H; este BRIEF não nomeia PRs.
2. **Um ciclo completo** `INTAKE → … → DONE` numa tarefa de teste real e pequena, rodado pelo motor. A trilha de transições da fase B
   está completa e o manifesto tem SHA-256 (G2 e a trilha por ação do G6 estão congelados).
3. **Ensaio de reversão (K4)** feito uma vez, como descrito no §7. O resultado vai no item de sign-off.
4. **CI verde** em todo PR de fatia.
5. **Sign-off do dono** no fecho (G5, item na fila).
6. Os forks F-HAR-1..10 ratificados e citados no item de sign-off.
7. **Depois do K3, fora dele:** a maestro LLM sai (B9 a), com a emenda do `maestro.md` em PR próprio.

## 7. Reversão (K4)

- Antes do merge de cada fatia na `main`:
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
| F (fora do repositório) | Trocar as ações de subir back e front para o endereço da pasta (pelo Configurador T3) | Fase F, item 10 |
| G (congelado em 10/12) | Criar a chave de assinatura | G2 |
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
| `L-20261203-061619-e661` (`scripts/lacunas.mjs`, `tomar()` sob corrida) | antes da B; de preferência antes da C | O F-HAR-6 (a) faz o motor confiar na posse da caixa: com dois ganhadores na mesma lacuna, o motor despacha duas vezes. O teste "M2 corrida" (`scripts/lacunas.test.mjs`) já falhou no CI do #1508 (2 ganhadores em 8). A C também toca `scripts/lacunas.mjs`: a correção entra na `main` antes. |
| #1458 (`REVIEW.md`, SAST) | antes da E-3 e da F | O SAST e a D6 citam um texto que não está na `main` |
| PR do J3 (máscara, direto na `main`) | antes da H | O H2 usa a máscara do J3 (F-HAR-9 a). Ajuste do dono de 03/12: o J3 é um PR próprio na `main`, fora da `integration/lgpd`. A H e o K3 não esperam o fecho da `integration/lgpd` nem o J2. |

## 13. Write-set e registros por fase

| Fase | `write_set` | `registros` (choke points, serial) |
|---|---|---|
| P0 | `scripts/classe-risco.mjs`, `scripts/classe-risco.test.mjs` | — |
| C | `harness/package.json`, `harness/tsconfig.json`, `harness/schemas/**`, `harness/limits.json`, `harness/__tests__/**`, `scripts/worktree-deps.mjs`, `scripts/workspace-layout.test.mjs`, `scripts/lacunas.mjs`, `scripts/lacunas.test.mjs`, `scripts/heavy-slot.cjs`, `scripts/heavy-slot.test.mjs`, `.gitignore` | `package.json`, `package-lock.json`, `.github/workflows/ci.yml` |
| B | `harness/engine/**`, `harness/cli.ts`, `harness/detect/estado.mjs`, `harness/__tests__/**`, `.claude/prompts/maestro.md` | — |
| D | `harness/paths.json`, `harness/schemas/paths.ts`, `harness/hooks/pre-tool-use.mjs`, `harness/gates/escopo.mjs`, `harness/env/**`, `harness/sandbox/**`, `my-app/.env.example`, `my-app/.gitignore` | `.github/workflows/ci.yml` |
| E-1 | `harness/hooks/**`, `harness/gates/anti-burla.mjs` | — |
| E-2 | `harness/gates/**`, `harness/criticos.ts`, `harness/criticos.json`, `server/scripts/coverage-gate.js`, `server/eslint.config.mjs`, `my-app/eslint.config.mjs` | `.github/workflows/ci.yml`, `package-lock.json` (se o property-based entrar) |
| E-3 | `harness/gates/**`, `scripts/worktrees-orfas.mjs`, `scripts/worktrees-orfas.test.mjs`, `scripts/zinc-guard*` (ampliar) | `.github/workflows/ci.yml` |
| F | `.claude/agents/**`, `harness/context/**`, `harness/engine/**`, `harness/schemas/**`, `harness/env/**`, `harness/__tests__/**`, `scripts/worktree-deps.mjs`, `scripts/worktree-deps.test.mjs` | — |
| G | `harness/evidence/**`, `evidence/**`, `harness/hooks/post-tool-use.mjs`, `harness/gates/metadados-pr.mjs` | `.github/workflows/ci.yml` |
| H | `harness/sanitize/**`, `harness/golden/**`, `scripts/deploy/**`, `server/scripts/restore-check.mjs`, `server/src/lib/logger.ts`, `server/src/app.ts` | — |
| I | `harness/detect/**`, `harness/orcamento/**`, `harness/rotinas/**`, `harness/engine/**`, `harness/__tests__/**` | — |
| J3 (`main`) | `server/src/lib/pii/**` (F-HAR-9 a), `server/src/lib/logger.ts`, `server/src/features/accounting/audit/auditFreeTextMask.ts` | — |
| J (`integration/lgpd`) | `server/prisma/schema.prisma`, `server/src/lib/logger.ts` (`REDACTED_KEYS`, J1), `server/src/middleware/**` (timeout), `server/src/app.ts` | `.github/workflows/ci.yml` |

- `server/src/lib/logger.ts` está no J3, na H e no J1; `server/src/app.ts`, na H e na J.
  - O J3 entra primeiro na `main`, e a fatia da H e a `integration/lgpd` o recebem pela `main`.
  - Entre a H e a `integration/lgpd`, quem mergear depois rebaseia.
  - O `paralelo.mjs` não as põe na mesma onda.
- O `zinc-guard` é um job do CI. O caminho do script foi conferido só pelo nome do job [?], e a fase E-3 confere.
