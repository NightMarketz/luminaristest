# ADR-HARNESS — Motor de estados da linha determinística (`harness/`)

- **Data:** 2026-12-03
- **Status:** **Accepted** em 2026-12-03, junto com o PRE-ADR. Os forks que tocam este ADR (F-HAR-1, F-HAR-5, F-HAR-6,
  F-HAR-8, F-HAR-9 e F-HAR-10) foram **ratificados (a)** pelo dono em 2026-12-03
  ([`PRE-ADR-HARNESS`](PRE-ADR-HARNESS.md) §6.1). O #1507 está na `main` (`f1e852ac2`) e o "executa" do programa está no
  campo `autorizacao` do nó [`HARNESS`](../plano/nos/HARNESS.md) (#1509).
- **Classe:** DECISÃO ARQUITETURAL (processo de desenvolvimento; não é código de produto)
- **Autorização:** a do PRE-ADR (dono, chat, 2026-12-02, "tome as decisões"; escolhas em
  `docs/plano/decisoes/D-2026-12-02-LINHA-DETERMINISTICA.md`, PR #1507 aberto, lido em `fef8cde1f`). K5 manda este ADR
  cobrir **B1, B2, C1 e C5**; o resto do programa está no
  [BRIEF](../operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md).
- **Não colide com:** [`ADR-DOMAIN-MOTOR`](ADR-DOMAIN-MOTOR-rejected.md) (rejeitado). Aquele era motor de domínio no
  `server`; este é de processo, fora do `server` e sem acesso ao banco do produto (PRE-ADR §4).

## 1. Contexto

A transição de uma tarefa (spec travada, plano aprovado, construção, gates, revisão, merge, evidência, sign-off) é
decidida hoje por sessões LLM lendo texto: maestro, rotinas do T3 e prompts. A decisão D-2026-12-02-LINHA-DETERMINISTICA
passa essa decisão para código de 0 token (B2, B9) e fecha os contratos (C1–C5).

## 2. Decisão

### 2.1 Linguagem e lugar (B1)

- Node + TypeScript, executado por `tsx`, validado por **Zod 4** na mesma major do `server` (`^4.6.7`).
- Pasta `harness/`, **3º workspace npm** da raiz (`package.json` → `workspaces: ["server", "my-app", "harness"]`), com
  `zod` e `tsx` próprios. O motor não lê `server/node_modules` e não importa `server/src` (regra de fronteira na fase
  C). A exceção única, pelo F-HAR-9 (a), é a função pura de máscara de PII em `server/src/lib/pii/`, nomeada no teste
  de fronteira. Ela entra na `main` por um PR próprio (J3) antes da fase H.
- Python fica fora: só a frota OpenBot o usa.
- `scripts/worktree-deps.mjs` passa a conhecer o `harness/package.json` (lista fixa, PRE-ADR §0).

### 2.2 Quem chama o motor (B2, B4, B5, B9)

```
   gatilho de tempo                 gatilho de ação                 leitura de fora
 (tarefa agendada do T3)        (ação do t3.json, maestro)       (rotina do OpenBot, B5)
          │                               │                               │
          ▼                               ▼                               ▼
   detector (F-HAR-1) ──MUDOU──▶  harness CLI: transicao/estado  ◀── detector (só lê)
          │                               │
     SEM_MUDANCA → encerra                ▼
                          <git-common-dir>/harness/estado/<task_id>.json   (estado, B5)
                          <git-common-dir>/harness/audit/AAAA-MM.jsonl     (trilha, G6)
```

- **Todas as transições são do motor.** Ações do `t3.json` e a maestro só o chamam. Na transição (B9 b), a maestro
  despacha sessões e mergeia pela tabela; o estado é do motor desde o fim da fase B. A maestro LLM sai depois do H3 e do
  K3 (B9 a).
  **Emenda 2026-12-03 (decisão do dono na L-20261203-182005-b312, opção (b) em passos)** — exceção provisória: nó com
  vários PRs de fase e lacuna sem BRIEF ou sem nó terminam pelo método de hoje, com as saídas e os prazos no
  [BRIEF](../operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md) (fase B, item 9, e Fecho).
- **A tarefa agendada do T3 não é de 0 token** [V pelo esquema]: toda execução abre sessão com modelo. A sessão roda o
  detector primeiro e encerra em `SEM_MUDANCA`. Onde o detector roda é o F-HAR-1.
- **OpenBot → T3:** `t3 thread start|send` (B4). **T3 → OpenBot:** detector lendo o estado (B5).
- **Estado fora do git e comum às worktrees:** `<git-common-dir>/harness/estado/` (B5), como a passagem de turno em
  `<git-common-dir>/turno/`.
- **O motor não mergeia.** `MERGE_QUEUE` observa o merge feito pelos canais de hoje (tabela do `maestro.md`, rotinas do
  T3, lote do dono).
- **Sem Workflows (Labs) do T3** (B2).

### 2.3 Contratos (C1)

- A fonte é o Zod 4 em `harness/schemas/`. O JSON Schema é **gerado** (`z.toJSONSchema` do Zod 4 [I]) para
  `harness/schemas/json/*.schema.json`, versionado. O gate "codegen em sincronia" (E3) falha se o gerado divergir.
- Todo arquivo gravado pelo motor leva `versao` (inteiro). Leitor que encontra versão maior que a sua recusa com
  `INFRA_ERROR`; versão menor é migrada na leitura, sem regravar.
- Esquemas da fase C: `InputEnvelope` (C4), `OutputEnvelope` (C3), `CodigoSaida` (C2), `Estado` e `Evento` (C5),
  `Limites` (C6), `EstadoTarefa` (arquivo do estado), `LinhaAuditoria` (G6). Esboços no BRIEF, fase C.

### 2.4 Máquina de estados (C5)

Ciclo: `INTAKE → SPEC_LOCKED → PLAN_APPROVED → BUILDING → STATIC_GATES → RED_TEAM → MERGE_QUEUE → E2E_LOCAL →
EVIDENCE_READY → HUMAN_SIGNOFF → DONE`. Desvios: `BLOCKED_AMBIGUITY`, `CIRCUIT_BREAKER_TRIPPED`, `FAST_TRACK_HOTFIX`,
`CANCELLED`. Finais: `DONE`, `CANCELLED`.

| De | Para | Evento | Guarda (o motor confere; falhou = transição recusada) |
|---|---|---|---|
| `INTAKE` | `SPEC_LOCKED` | `spec_entregue` | autorização citada não vazia (ORCH-006); BRIEF existe em `spec_id`; motor grava `spec_hash` = SHA-256 do BRIEF (G4) |
| `INTAKE` | `FAST_TRACK_HOTFIX` | `incidente_critico` | entrada de incidente do H1 passada pelo sanitizador (H2); classe na lista do H1 |
| `SPEC_LOCKED` | `PLAN_APPROVED` | `plano_aprovado` | `spec_hash` igual ao do arquivo; nenhum fork com status pendente no BRIEF; `write_set` do nó presente |
| `PLAN_APPROVED`, `FAST_TRACK_HOTFIX` | `BUILDING` | `despacho` | `attempt ≤ max_attempts`; posse tomada (F-HAR-6); teto de sessões do dia; orçamento do papel (I2) |
| `BUILDING` | `STATIC_GATES` | `saida_lida` | Output Envelope válido no schema com código declarado `SUCCESS` e PR aberto |
| `BUILDING` | `BUILDING` | `saida_lida` | código `SCOPE_EXCEEDED`, `GATE_FAILED` ou `NOT_REPRODUCED` com `attempt + 1 ≤ max_attempts` |
| `STATIC_GATES` | `RED_TEAM` | `ci_verde` | CI do PR verde (`gh pr checks`) e PR vermelho de código (`classe-risco`) |
| `STATIC_GATES` | `MERGE_QUEUE` | `ci_verde` | CI verde e PR verde |
| `STATIC_GATES` | `BUILDING` | `ci_vermelho` | `attempt + 1 ≤ max_attempts` |
| `RED_TEAM` | `MERGE_QUEUE` | `revisao_pass` | PASS da revisão no SHA de cabeça do PR |
| `RED_TEAM` | `BUILDING` | `revisao_reprova` | a rodada desta reprova fica abaixo do teto de 3, ou seja, 1ª e 2ª (`D-2026-11-06-REVISAO-CONVERGENCIA`) |
| `RED_TEAM` | `CIRCUIT_BREAKER_TRIPPED` | `revisao_reprova` | a rodada desta reprova é o teto (a 3ª): não volta a `BUILDING`; item na fila do dono marcado "repensar a abordagem" (emenda de 04/12). Reprova acima do teto é recusada |
| `MERGE_QUEUE` | `E2E_LOCAL` | `merge_observado` | o PR está `MERGED` no GitHub |
| `E2E_LOCAL` | `EVIDENCE_READY` | `e2e_ok` | E2E Playwright headless contra o build de produção verde; diff sem superfície de runtime grava `nao_aplicavel` |
| `EVIDENCE_READY` | `HUMAN_SIGNOFF` | `pacote_pronto` | manifesto SHA-256 gravado (G2, G3); item na fila do dono (G5) |
| `HUMAN_SIGNOFF` | `DONE` | `assinado` | assinatura no manifesto (quem, quando, hash); unidade do sign-off = F-HAR-8 |
| `SPEC_LOCKED`, `BUILDING` | `BLOCKED_AMBIGUITY` | `ambiguidade` | código declarado `BLOCKED_AMBIGUITY`; item `fork` na fila do dono |
| `BLOCKED_AMBIGUITY` | `SPEC_LOCKED` | `spec_entregue` | BRIEF mudou (`spec_hash` novo) |
| qualquer não final | `CIRCUIT_BREAKER_TRIPPED` | `limite` | `attempt` passaria de `max_attempts`; teto de rodadas de revisão já gasto; orçamento estourado (I2); 2ª falha seguida do hook de `Stop` (`LOOP_DETECTED`, E1); `NEEDS_HUMAN` |
| `BUILDING` | `BUILDING` | `saida_lida` | código `INFRA_ERROR` com `attempt + 1 ≤ max_attempts`; gasta tentativa (F-HAR-10 a) |
| `E2E_LOCAL` | `CIRCUIT_BREAKER_TRIPPED` | `e2e_falhou` | E2E vermelho depois do merge; motivo na trilha e item na fila do dono (F-HAR-10 a) |
| `MERGE_QUEUE` | `CIRCUIT_BREAKER_TRIPPED` | `pr_fechado` | o PR está `CLOSED` sem merge; motivo na trilha e item na fila do dono (F-HAR-10 a) |
| `HUMAN_SIGNOFF` | `CIRCUIT_BREAKER_TRIPPED` | `assinatura_recusada` | recusa do dono citada; item na fila do dono (F-HAR-10 a) |
| `CIRCUIT_BREAKER_TRIPPED` | `PLAN_APPROVED` | `dono_libera` | frase do dono citada; `attempt` volta a 0 |
| qualquer não final | `CANCELLED` | `dono_cancela` | frase do dono citada |

- O agente **declara** o código (C2); o motor decide. `SUCCESS` final só existe em `DONE`.
- `RED_TEAM` só para vermelho de código; o verde pula do `STATIC_GATES` ao `MERGE_QUEUE` (C5).
- `E2E_STAGING` não existe: não há staging (C5).
- `FAST_TRACK_HOTFIX` pula fila e horário do lote, **não pula gate** (H1); o sign-off é imediato.
- Sem tentativa automática depois de `CIRCUIT_BREAKER_TRIPPED` (I2).
  **Emenda 2026-12-04 (decisão do dono na L-20261203-212230-56ff):** "recusar na 3a reprova: a reprova da rodada = teto
  vai direto ao disjuntor/lote 'repensar a abordagem', sem voltar a BUILDING (D-2026-11-06 item 4, simetrico ao
  cabeTentativa)". Antes a 3ª reprova voltava a `BUILDING`, e uma 4ª rodada com PASS chegava ao `MERGE_QUEUE`. A emenda
  não muda o `dono_libera`: a contagem de rodadas depois da liberação é a L-20261203-220342-d750, com o dono.
- **Saídas de falha que a decisão não desenhava (F-HAR-10 a, ratificado em 03/12).** São quatro: o `INFRA_ERROR`
  no `BUILDING`, o E2E vermelho depois do merge, o PR fechado sem merge e o sign-off recusado. O `INFRA_ERROR` gasta
  tentativa. As outras três param no disjuntor, e cabe ao dono reverter, abrir hotfix ou cancelar.

### 2.5 Gravação e concorrência

- Um arquivo por tarefa, `estado/<task_id>.json`, gravado em temporário + `rename` sob trava `estado/<task_id>.lock`
  criada com `wx` e o PID (o mesmo desenho do `scripts/heavy-slot.cjs`). Trava de processo morto é tomada de volta.
- Cada transição acrescenta uma linha à trilha G6 antes de devolver. Transição repetida com o mesmo evento no mesmo
  estado de destino é idempotente (sai 0, sem linha nova).

## 3. Consequências

- **Positivas:** transição auditável e reproduzível; os limites moram num lugar (`harness/limits.json`, C6); a maestro
  vira despachante e depois sai.
- **Negativas:** um 3º workspace no lockfile e no `worktree-deps.mjs`; o detector abre uma sessão curta com modelo por
  execução (custo medido no I2); dois armazéns de estado para lacuna enquanto a caixa existir (F-HAR-6).
- **Reversão (K4):** tag `pre-harness-AAAAMMDD` antes de cada merge na integração e antes do fecho; o motor sai sem
  migração de dado, porque o estado mora fora do git.

## 4. Forks deste ADR

F-HAR-1 (onde o detector roda), F-HAR-5 (por onde chega o Output Envelope), F-HAR-6 (dono do estado da lacuna),
F-HAR-8 (unidade do sign-off), F-HAR-9 (lugar da máscara de PII) e F-HAR-10 (saídas de falha). Texto, caminhos e recomendação em [`PRE-ADR-HARNESS` §6](PRE-ADR-HARNESS.md).
**Todos ratificados (a)** pelo dono em 2026-12-03 (PRE-ADR §6.1).

## 5. Escolhas tomadas (rotina, declaradas)

- Caminho do código que decide `MERGE_QUEUE`, fixado já para a `LOTE_DURO` (F3): `harness/engine/merge-queue*`.
- `E2E_LOCAL` com diff sem superfície de runtime (`docs/**`, `scripts/**`, `harness/**`) grava `nao_aplicavel` e segue.
- Saída da CLI do motor: `0` ok; `2` uso errado; `3` transição recusada pela guarda; `4` recusa por limite (o mesmo
  código da recusa de teto do `lacunas.mjs`); `1` erro de infraestrutura.
