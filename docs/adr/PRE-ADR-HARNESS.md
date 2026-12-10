# PRE-ADR-HARNESS — Linha de produção determinística: o motor `harness/` e o programa de fases C a K

- **Data:** 2026-12-03
- **Status:** **Accepted** em 2026-12-03. Os forks F-HAR-1..10 (§6) estão **RATIFICADOS (a)** pelo dono em 2026-12-03,
  com um ajuste no F-HAR-4 + F-HAR-9 (§6.1). O #1507 entrou na `main` (`f1e852ac2`), o #1508 também (`a5dccd7f1`), e o
  "executa" veio depois da ratificação, no mesmo dia (campo `autorizacao` de [`HARNESS`](../plano/nos/HARNESS.md) e [`HARNESS-LGPD`](../plano/nos/HARNESS-LGPD.md), #1509):
  *"Programa inteiro"*. Quem mandou passar a Accepted: dono, brief da sessão maestro de 03/12, repassado pelo
  Configurador T3: *"Antes da primeira fase, passe o PRE-ADR e o ADR do harness para Accepted."*
  As ações que são só do dono (BRIEF §8) continuam parando a fase que as espera.
- **Autorização de planejamento (histórico, de quando o texto nasceu):** dono, chat, 2026-12-02: *"tome as decisões"*, sobre o levantamento do Configurador T3. As 59 escolhas
  estão em `docs/plano/decisoes/D-2026-12-02-LINHA-DETERMINISTICA.md` (PR #1507, **aberto**, lido no commit
  `fef8cde1f` da branch `claude/unruffled-rosalind-4c714f`). A seção "Próximo passo" dela manda a sessão de planejamento
  escrever o PRE-ADR, o `ADR-HARNESS` e o BRIEF por fases (K5). A sessão que abriu esta repassou a ordem.
- **Passo 1 (a autorização cobre o item?; registro de antes do "executa"):** cobre **planejar**: PRE-ADR, ADR e BRIEF. Não cobre código, branch
  `integration/harness` nem nó em `docs/plano/nos/`. **Ressalva:** as 59 escolhas são do agente por delegação e o dono
  ainda não as confirmou no lote. Este rascunho é **condicional** ao #1507: cada parte cita o item (A1–K5) que usa, e a
  tabela de rastreio do BRIEF (§0) diz onde mexer se o dono corrigir um item.
- **Autor:** `sessao-planejamento`, papel `planejador`. Os forks são do dono.
- **Base:** `origin/main` = `98883d874` (03/12). Os PRs #1505 e #1506 entraram depois da base da decisão
  (`ed061d48b`); o efeito deles está em §5.
- **Documentos irmãos:** [`ADR-HARNESS`](ADR-HARNESS.md) (arquitetura do motor: B1, B2, C1, C5) e o
  [BRIEF por fases](../operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md).

## TLDR

**Em duas linhas.** O que se propõe é um motor de estados **de processo** (Node + TypeScript + Zod, em `harness/`,
3º workspace npm) que decide as transições de uma tarefa de desenvolvimento, de `INTAKE` a `DONE`, lendo envelopes
JSON e o CI do PR. Hoje a maestro LLM faz isso. O risco principal é de **sequência**: a maestro classifica PR com o
`classe-risco.mjs` da própria checkout da `main`. Se a ampliação do F3 entrar só no PR da fase C, que vai para a
`integration/harness`, as fases B a K saem **verdes** e entram sem revisor (F-HAR-2).

Ordem proposta (K1): PR prévio do F3 na `main` (se F-HAR-2 = a) → C → B → D → E → F → G → H e I, com J em paralelo a
partir da E (F-HAR-4).

---

## 0. O que foi medido (grau: **V** = li o arquivo ou rodei o comando nesta sessão · **I** = inferido · **?** = não conferido)

| Fato | Resultado | Grau |
|---|---|---|
| Workspaces npm da raiz | `["server", "my-app"]` (`package.json`); não há `harness/` | V |
| `scripts/worktree-deps.mjs` | fixa os manifestos em `ARQUIVOS` (linha 27) e as junções em `PASTAS` (linha 32): um 3º workspace precisa entrar nas duas listas | V |
| Classe de risco de `harness/engine/maquina.ts`, `harness/package.json`, `harness/hooks/pre-tool-use.mjs`, `t3.json` e `package.json` hoje | `verde` (`node scripts/classe-risco.mjs arquivos …`, 03/12) | V |
| `package.json` da raiz no modo `pr` | o `pr` compara dependências (`compararPackageJson`); se acrescentar um workspace sai vermelho não foi conferido | ? |
| Onde a maestro classifica PR | `node scripts/classe-risco.mjs pr <n>` no passo 2 (`.claude/prompts/maestro.md:22`), na própria checkout; as rotinas do T3 rodam em worktree nova de `origin/main` (decisão, I1) | V / I |
| Merge de PR de fase numa `integration/<slug>` | pela tabela do passo 2 da maestro: vermelho de fase com PASS da noite entra na integração (`maestro.md:42`) | V |
| CI em PR para `integration/*` | `ci.yml` roda em `pull_request` sem filtro de base, em `merge_group` e em push só na `main` | V |
| Job de CI para `harness/` | não existe; o job dos scripts de processo roda `scripts/*.test.mjs` | V |
| `integration/harness` no remoto | não existe (`git ls-remote`, 03/12) | V |
| `deny` do `.claude/settings.json` | `skill-audit/**` e o próprio `settings.json`; `.claude/agents/**` e o resto de `.claude/skills/**` estão livres | V |
| Limites de C6 hoje | `lacunas.mjs`: `TETO_DESPACHOS = 3`, `PRAZO_POSSE_H = 12`, `TETO_SESSOES_DIA = 8` (linhas 120–122); `heavy-slot.cjs`: `LUMINARIS_HEAVY_SLOTS`, padrão 2 | V |
| `VERMELHO` do `classe-risco` | lista de pares `[glob, motivo]` sem campo de categoria: "os de domínio" (E5) não se separam por dado, só pela leitura do motivo | V |
| Peças que o plano reusa | `scripts/session-cost.mjs`, `scripts/arch-hook.mjs`, `scripts/baseline-so-encolhe.mjs`, `scripts/test-scope-guard.cjs`, `scripts/paralelo.mjs`, `server/scripts/db-backup.mjs`, `server/src/lib/logger.ts`, `server/src/features/accounting/audit/auditFreeTextMask.ts` existem | V |
| `ADR-DOMAIN-MOTOR` | rejeitou em 21/09 um motor **de domínio** no `server` (MutationEngine, OrchestrationEngine, fila) | V |

## 1. Problema

A cadeia de hoje (maestro → planejador → implementador → revisor → lote) é dirigida por prompt. Quem decide "esta
tarefa pode seguir" é uma sessão LLM que lê texto. Os limites (posse, teto, vagas) já são mecânicos, mas estão
espalhados (`lacunas.mjs`, `heavy-slot.cjs`), e a transição de estado não é. A decisão D-2026-12-02-LINHA-DETERMINISTICA
escolheu trocar a transição por código de 0 token, com contratos fechados, sandbox por caminho, hooks, evidência
assinada, Day 2 e LGPD (A2, B2, B9, C1–C7).

## 2. Proposta

1. **Motor em `harness/`**, 3º workspace npm da raiz (B1). Detalhe da arquitetura no [`ADR-HARNESS`](ADR-HARNESS.md):
   linguagem, onde roda, contratos e máquina de estados (B1, B2, C1, C5).
2. **Um nó do plano, `HARNESS`**, nasce em `docs/plano/nos/` **depois** da ratificação (README do plano, linha 82).
   Rascunho do frontmatter (não criado):

   ```yaml
   id: "HARNESS"
   tipo: "no"
   dominio: "processo"
   estado: "planned"
   depende_de: []
   autorizacao: "<frase do dono que ratificar este PRE-ADR, com data>"
   perfil_previsto: "sonnet-alto"
   write_set: ["harness/**", "evidence/**", "scripts/classe-risco*", "scripts/worktree-deps.mjs", "scripts/lacunas*", "scripts/heavy-slot.cjs", ".claude/agents/**", ".claude/prompts/maestro.md", "my-app/.env.example", "my-app/.gitignore", "server/scripts/restore-*", "server/src/lib/logger.ts"]
   registros: ["package.json", "package-lock.json", "turbo.json", ".github/workflows/ci.yml", "scripts/classe-risco.mjs"]
   ```

   A lista completa é a união do `write_set` das fases no BRIEF §13; o esboço acima é o resumo.

   Se F-HAR-4 for (a), nasce também `HARNESS-LGPD` com o `write_set` da fase J (BRIEF §J).
3. **Execução** pelo método de hoje (A5): `implementador` (Sonnet) por fase, `revisor-independente` (Opus) em cada PR
   de fase, porque `harness/**` passa a vermelho (F3). Branch longa `integration/harness`, um PR por fase (A2, K1).

## 3. Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Manter a maestro LLM decidindo transições | É o que a decisão troca (B9). Continua na transição: a maestro despacha e mergeia pela tabela até o H3 e o K3 ficarem verdes |
| Workflows (Labs) do T3 como orquestrador | Pede `workflowsEnabled` e dá ao T3 um estado que o motor já guarda (B2). Reavaliar só como gatilho, depois da medição de custo (I2) |
| Motor em Python (frota OpenBot) | B1: Python fica só na frota; o repositório é Node |
| Motor dentro do `server/` | Acoplaria o processo de desenvolvimento ao produto e ao `node_modules` do server (B1) |

## 4. Fronteira: não colide com `ADR-DOMAIN-MOTOR` (rejeitado)

O motor rejeitado em 21/09 era **de domínio**: orquestrava mutações de negócio do `server` (razão, subrazão) numa DAG
com fila, e perdeu para a convenção `atomicUntil` do Contrato §2.3. O `harness/` é **de processo**: não importa nada de
`server/src`, não toca banco do produto, não roda em produção e só move uma tarefa de desenvolvimento entre estados.
Para manter a fronteira, o BRIEF põe na fase C uma regra do `dependency-cruiser` (ou teste equivalente) que barra
`harness/** → server/src/**` e `server/** → harness/**`. A única exceção possível é a função pura de máscara de PII,
se o F-HAR-9 sair (a); ela é nomeada no teste, arquivo por arquivo. Se o dono enxergar colisão mesmo assim, o caminho é ADR novo
e o PRE-ADR para aqui.

## 5. Ajustes pela `main` que andou depois da decisão

Conferidos em `98883d874`; nenhum muda escolha, só redação. Ficam para o dono ver ao aprovar o #1507:

- **#1505 e #1506:** quem executa o merge do verde e da tabela passa a ser a rotina do T3 (08:30 e 08:00). A "regra
  3" da decisão ("verde pela maestro") e a D3 ("merge é da maestro ou da rotina do lote") leem-se como "pela tabela do
  `maestro.md`, executada pela maestro ou pelas rotinas do T3". O `MERGE_QUEUE` do C5 continua sendo essa régua.
- **B1 "mexer no `package.json` da raiz é vermelho":** no modo `arquivos` o `classe-risco` devolve `verde` para ele
  [V]; no modo `pr` não foi conferido [?]. Entra no PR do F-HAR-2.

## 6. Forks (ratificados em 2026-12-03)

Cada um: caminhos, recomendação com motivo, status. A ratificação e o ajuste estão no §6.1.

### F-HAR-1 — Onde o detector das rotinas novas roda (B1, B2; "Fica aberto" da decisão)

A decisão diz que a sessão de planejamento "escolhe". Esta sessão recebeu a ordem de **não ratificar fork**; vale a
ordem da tarefa, e a escolha fica com o dono.

Contexto: a tarefa agendada do T3 sempre abre sessão com modelo; o detector roda primeiro e encerra em `SEM_MUDANCA`.
Dois fatos não testados pesam: a estratégia `root` ser a checkout local [I] e o modo `auto` rodar sem parar [I]. E nas
worktrees de rotina examinadas não há `.env` nem `node_modules` [I/V].

| Caminho | O que exige dos fatos não testados | Custo para o B1 |
|---|---|---|
| **(a) Detector sem dependência:** `harness/detect/*.mjs` só com módulos `node:`, sem `tsx` e sem Zod; lê `<git-common-dir>/harness/estado/` e hashes | Nada de `root`; só que `node` esteja no PATH da sessão. Funciona em worktree nova vazia, em `root` e na checkout | O detector fica fora do código tipado. Um teste em `harness/` confere que ele lê o mesmo formato que o schema Zod grava (paridade). O formato do estado leva `versao` |
| (b) A rotina prepara a worktree: 1º passo `node scripts/worktree-deps.mjs` | Que o modo escolhido rode instalação sem aprovação (`auto` [I] ou full access, que é do dono) | Minutos por execução; a worktree segue somando no gate de órfãs, que já reprova (I1); lockfile novo instala no depósito compartilhado |
| (c) A rotina roda na checkout local (`root`) | Que `root` seja a checkout local [I] e que ela tenha `npm install` com o `harness/` | Roda o código da branch que o dono tiver aberta, não o da `main`; o detector lê pasta do dono (B2 já manda só ler) |

**Recomendação: (a).** É o único caminho que não depende de nenhum dos dois fatos [I]. O motor tipado só roda na
sessão despachada com `MUDOU`, que abre worktree própria e preparada (B2). Se o teste do `root` passar, (a) continua
servindo sem mudança. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### F-HAR-2 — Onde entra a ampliação do `classe-risco` (F3, K1)

F3 manda o 1º PR que cria `harness/` acrescentar `harness/**` e `t3.json` ao `VERMELHO` e os caminhos duros à
`LOTE_DURO`, **no mesmo PR**. Mas esse PR é da fase C e vai para a `integration/harness`. A maestro classifica com o
script da própria checkout da `main` (§0). A lista nova só chega lá no fecho. Até lá, os PRs das fases B a K saem
`verde` [V: classificação de hoje] e entram na integração sem revisor, que é o que o F3 quis evitar.

- **(a) PR próprio direto na `main`, antes da fase C**, só com as entradas novas do `VERMELHO` e da `LOTE_DURO`, o teste
  do `classe-risco` e, se o modo `pr` não pegar, `package.json` da raiz com motivo "workspaces". Padrão de caminho que
  ainda não existe não casa com nada: o PR é inerte até a fase C. É PR único, sem irmãos, então vai direto na `main`
  (BRANCH-LONGA §1.1). Toca `scripts/classe-risco*`, que é vermelho, e mexe na `LOTE_DURO`: vai ao lote do dono. Pode
  andar junto da lacuna `L-20261203-005804-141e`, que mexe no mesmo arquivo (as duas no mesmo PR ou em série).
- (b) F3 literal, e a maestro passa a classificar PR de fase com o `classe-risco.mjs` da branch base do PR
  (`git show origin/<base>:scripts/classe-risco.mjs`). Muda `maestro.md` e o script; abre a pergunta de qual lista vale
  quando a base está atrás da `main`.
- (c) F3 literal, sem mais nada. As fases B a K entram verdes na integração; o vermelho só aparece no fecho.

**Recomendação: (a).** Menor diff, sem regra nova na maestro, e protege desde a 1ª fase. Emenda a letra do F3 ("no
mesmo PR" → "no PR anterior à fase C"), não a intenção. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### F-HAR-3 — Fatiar a fase E (A2, K1, E1–E5)

A2 e K1 dizem "um PR por fase"; a BRANCH-LONGA §1.2 diz "o menor número de PRs que a dependência permitir". A fase E
junta o hook de `Stop`, o colar da A4, o ratchet e cerca de 30 linhas do catálogo E3, mais E4, E5 e a trava de
worktrees órfãs. Num PR só, o diff passa do que o revisor fecha em 3 rodadas (`D-2026-11-06-REVISAO-CONVERGENCIA`), e
o PR inteiro vai ao lote do dono porque `harness/hooks/**` é `LOTE_DURO` (F3).

- **(a) E em 3 PRs na mesma integração**, na ordem: **E-1** hooks e gates locais (`harness/hooks/**`, escopo, anti-burla,
  formatação, segredos; o único que vai ao dono pela lista dura); **E-2** gates de código e de teste no CI (ratchet,
  regras ESLint próprias, codegen em sincronia, complexidade, diff-coverage, semente e relógio, flaky 3×, property-based,
  VCR, críticos); **E-3** cadeia de suprimento, migração, API e FE (SCA, licenças, allowlist, gitleaks, SBOM, linter de
  migração, expand-and-contract, `oasdiff`, a11y, i18n, tokens, branded types, trava de worktrees órfãs). Cada um se
  desfaz sozinho, como pede a A2.
- (b) 1 PR, como a letra da A2.

**Recomendação: (a).** As outras fases cabem num PR cada. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### F-HAR-4 — Branch da fase J (A2, K1, J1–J4)

K1 põe J em paralelo a partir da E porque não toca o motor. A2 diz uma branch `integration/harness`.

- **(a) J em `integration/lgpd` própria**, com nó `HARNESS-LGPD`. O fecho é independente do motor.
- (b) J na `integration/harness`, como a letra da A2. O fecho do motor (K3) espera a J.

**Recomendação: (a).** O J2 depende da pesquisa no acervo `ctresb/leis` e de resposta do contador ou advogado
(pendente de validação externa) e seguraria o K3 sem motivo de motor. O J1 mexe em `server/prisma/**` (`LOTE_DURO`) e
o J3 e o J4 no `server`, sem nada em comum com `harness/` a não ser o `ci.yml`, que é registro serial. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).
**Ajuste do dono (com o F-HAR-9):** o J3 (máscara de PII) **não** vai para a `integration/lgpd`. Entra num PR próprio
direto na `main`, antes da fase H. Na `integration/lgpd` ficam o J1, o J2 e o J4.

### F-HAR-5 — Como o Output Envelope chega ao motor (C3)

C3 diz que o envelope JSON é a saída final do agente e que o motor o lê; não diz por onde.

- **(a) Arquivo ignorado pelo git na worktree**, `.harness/saida/<attempt>.json`, com `.harness/` no `.gitignore`. O
  hook libera esse caminho a todo papel; o motor lê e copia para o estado.
- (b) Arquivo em `<git-common-dir>/harness/saida/<task_id>/`. Fora da worktree; se o Claude Code deixa o agente
  escrever dentro de `.git/` não foi conferido [?].
- (c) Última mensagem da sessão, lida do `.jsonl` do Claude Code. Depende do formato do transcript e de a thread do T3
  gravar nele [?] (a mesma dúvida do G6).
- (d) Bloco no corpo do PR. Só existe depois do PR; `BLOCKED_AMBIGUITY` antes do PR fica sem envelope.

**Recomendação: (a).** Não entra no `git diff` (não esbarra no gate de `allowed_paths`), existe antes do PR e não
depende de formato de terceiros. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### F-HAR-6 — Quem guarda o estado de uma tarefa que é lacuna (C5, C6, G4)

Para lacuna, a caixa (`lacunas.mjs` v10) já guarda estado (`aberta`, `em-sessao`, `em-pr`, `com-dono`…), posse e teto.
O motor guarda o ciclo do C5. A decisão unifica só os limites (C6).

- **(a) Cada campo com um dono só:** a caixa continua dona do ciclo da lacuna, da posse e do teto; o motor é dono do
  estado C5 e chama a CLI do `lacunas.mjs` nas fronteiras (`tomar` ao entrar em `BUILDING`, `com-dono` em
  `CIRCUIT_BREAKER_TRIPPED` e `NEEDS_HUMAN`, `em-pr` ao abrir PR, `resolvida` em `DONE`). Para nó, o motor é o único
  dono. O BRIEF traz a tabela de correspondência.
- (b) O motor absorve posse e teto; a caixa vira visão. Mexe no `lacunas.mjs` (`LOTE_DURO`) logo depois da v10.
- (c) Os dois guardam tudo. Duas fontes que divergem.

**Recomendação: (a).** Incremento da estrutural sem reescrever a caixa; a chamada pela CLI respeita a posse mecânica da
v10. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### F-HAR-7 — Lista de módulos críticos "importa" do `classe-risco` (E5)

E5 manda `harness/criticos.json` importar os caminhos de domínio do `classe-risco.mjs`, sem cópia. JSON não importa, e
o `VERMELHO` não marca quais entradas são de domínio (§0).

- **(a) `harness/criticos.ts`** importa o `VERMELHO` do `classe-risco.mjs`, filtra por uma lista de motivos de domínio
  e soma os extras (auth, policies, `AccountingScope`, `features/dp`, centavos); o `criticos.json` é gerado dele e o gate
  "codegen em sincronia" (C1, E3) confere.
- (b) Acrescentar ao `VERMELHO` um 3º campo `dominio: true` e ler o `.mjs` direto. Mexe no formato de uma lista dura.
- (c) Copiar os caminhos para o JSON, com teste de paridade. É a cópia que a E5 proibiu.

**Recomendação: (a).** Mantém um lugar só e não muda o formato do `classe-risco`. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### F-HAR-8 — Unidade do sign-off humano (C5, G5)

C5 diz que `HUMAN_SIGNOFF` é o sign-off **do release** (deploy), não do merge. Entre dois deploys entram várias
tarefas. A decisão não diz se o dono assina cada tarefa ou o release que as junta.

- **(a) Um sign-off por release:** as tarefas em `EVIDENCE_READY` entram no pacote do próximo release (o manifesto do
  release lista os manifestos das tarefas); o dono assina o release e todas passam a `DONE`. Um item na fila por
  release.
- (b) Um sign-off por tarefa: cada tarefa abre item na fila; o release só sai com todas assinadas.

**Recomendação: (a).** É a letra do C5 e mantém a fila do dono curta (LINHA-CUSTO limita itens abertos). O fast-track
(H1) continua com sign-off imediato da tarefa. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### F-HAR-9 — Onde mora a máscara de PII comum ao J3 e ao H2

O J3 põe a máscara no logger e no `auditFreeTextMask` (`server/`). O H2 manda o sanitizador do `harness/` usar **a
mesma** máscara, "com um código só". A fronteira do §4 barra `harness/** → server/src/**`.

- **(a) Módulo puro no `server`**, `server/src/lib/pii/mascara.ts`, sem dependência e sem I/O. O teste de fronteira da
  fase C abre **uma exceção nomeada** para esse arquivo, e só para ele. O H espera o J3.
- (b) Um 4º workspace `packages/pii`, importado pelos dois. Mais um item no lockfile, no `worktree-deps.mjs` e no
  Dockerfile do server.
- (c) Uma cópia no `harness/` com teste de paridade. É a segunda implementação que o H2 proíbe.

**Recomendação: (a).** A fronteira existe para o motor não alcançar banco nem serviço do produto. Uma função pura,
nomeada no teste, não fere isso. A ordem J3 → H2 entra nas dependências do BRIEF (§12). **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).
**Ajuste do dono (com o F-HAR-4):** o J3 é um PR próprio direto na `main`, antes da fase H. A H e o K3 não esperam o
fecho da `integration/lgpd` nem o J2.

### F-HAR-10 — Saídas de falha que o C5 não desenha

A decisão (C2, C5) fixa estados e códigos, mas não diz para onde vai a tarefa em quatro casos. Conferi a tabela do
ADR §2.4 linha a linha contra os 9 códigos do C2 e as 4 falhas possíveis depois do `BUILDING`:

1. `INFRA_ERROR` declarado no `BUILDING`: é o único dos 9 códigos sem linha.
2. E2E vermelho em `E2E_LOCAL`: o PR **já foi mergeado**.
3. PR fechado sem merge em `MERGE_QUEUE`.
4. Sign-off recusado em `HUMAN_SIGNOFF`.

Hoje a única saída dos casos 2 a 4 é `dono_cancela`, e o caso 1 fica sem transição.

- **(a)** `INFRA_ERROR` volta ao `BUILDING` **gastando** tentativa, como o `GATE_FAILED`, e o disjuntor do I2 segura
  o laço. Os casos 2 a 4 vão para `CIRCUIT_BREAKER_TRIPPED`, cada um com o motivo na trilha e um item na fila do dono:
  reverter, abrir hotfix ou cancelar é decisão dele. Saem pelo `dono_libera` ou pelo `dono_cancela` de hoje.
- (b) `INFRA_ERROR` volta sem gastar tentativa. Os casos 2 a 4 abrem uma tarefa nova ligada à original (hotfix no
  caso 2) e a original vai para `CANCELLED`.
- (c) Os quatro vão direto para `CANCELLED`, com tarefa nova aberta pelo dono.

**Recomendação: (a).** Não cria estado nem evento automático depois do merge. Mantém o I2: sem tentativa automática
depois do disjuntor. Na (b), uma falha de infraestrutura que se repete roda sem teto. **RATIFICADO (a)** (dono, chat, 2026-12-03; §6.1).

### 6.1 Ratificação (2026-12-03)

Dono, chat, 2026-12-03, repassado pela sessão que abriu esta:

> "F-HAR-1..10 = a, com um ajuste na combinação F-HAR-4 + F-HAR-9: o J3 (máscara de PII) vai num PR próprio direto
> na main, antes da fase H. Corrija o BRIEF §12 e §J para dizer isso. Assim a H, e o K3, não esperam o fecho da
> integration/lgpd nem o J2. Esta ratificação não é o "executa"."

- Os 10 forks ficam na opção (a). O F-HAR-10 (a) vira linhas da tabela do ADR §2.4.
- O ajuste muda só onde entra o J3 (BRIEF §2, §3 fase J, §12 e §13).
- **Não autoriza:** o nó em `docs/plano/nos/`, a `integration/harness`, o PR do F-HAR-2 nem o despacho de fase.
  Falta o "executa", e o #1507 (as 59 escolhas) segue sem aprovação.

## 7. O que a ratificação destrava

> **Atualização de 03/12:** os itens 1 e 2 abaixo estão cumpridos (#1507 e #1509 na `main`; este PRE-ADR e o
> `ADR-HARNESS` Accepted) e o "executa" do item 3 foi dado. A ordem de execução é a do BRIEF §2: P0 na `main`
> primeiro. A frase "Não autoriza" do §6.1 descreve o momento da ratificação.

Com os forks ratificados, falta o seguinte:

1. Com o #1507 aprovado, o nó `HARNESS` e o `HARNESS-LGPD` (F-HAR-4 = a) em `docs/plano/nos/`, com o `write_set` do
   BRIEF.
2. O `ADR-HARNESS` passa a Accepted junto com este PRE-ADR, que depende do #1507.
3. Com o "executa" do dono: o PR do F-HAR-2 (se a), depois a criação da `integration/harness` e o despacho da fase C.

## 8. Caso adversarial e checagem (OPS-001)

- **Caso tentado:** "a fase C já protege as seguintes". Testei classificando caminhos de `harness/` com o script de hoje:
  sai `verde` [V], e a maestro usa a lista da `main` [V]. Daí o F-HAR-2.
- **Checagem que teria falhado:** se o `worktree-deps.mjs` descobrisse workspaces sozinho, o 3º workspace não precisaria
  dele no `write_set` da fase C. Li: a lista é fixa (linha 27) [V].
