# Spec — Lint Layer-Gate (fatia P1 · higiene determinística)

> **Status:** implementada e no CI — `server` roda `npm run lint`, `my-app` roda `npm run lint:gate`, e o `zinc-guard` é job próprio (verificado em `.github/workflows/ci.yml`). **Tipo:** build-gate determinístico (núcleo rígido da metodologia reuse-vs-divergência). **Escopo:** *config de lint + CI*, **não** pagamento de dívida nem construção de wrappers.

Esta fatia transforma três regras hoje **convenção-apenas** (contrato `.claude/skills/_ARCHITECTURE-CONTRACT.md`) em **gate lintável determinístico**, sem depender de triggering de skill. O contrato continua sendo o bar de qualidade; este gate é o subconjunto *mecanizável* dele.

## Princípio que governa cada regra

O critério **shape+posse** é **detector de candidatos, não decisor**. O lint automatiza só o detector. A decisão "consolidar vs divergir" continua factual e humana — por isso cada regra abaixo declara explicitamente *qual trabalho ela faz*:

- **Barra ilha** (confinamento real): só onde o estado atual já é o correto e há destino conforme. Ex.: `recharts`.
- **Inventaria** (tripwire de visibilidade): onde o espalhamento é divergência *sancionada*; o `error` não previne ilha, só força a próxima adição a aparecer num diff onde o critério shape+posse deve ser aplicado por julgamento. Ex.: `@dnd-kit`, `@fullcalendar`.
- **Converte dívida oculta em dívida marcada**: onde há violação viva pré-existente; `error` global + supressão **inline por-linha** (não exceção no config). Ex.: `prisma.*` em controller/service.

## Regras

### R1 — `prisma` singleton confinado a Repository (server)
- **Onde:** `server/eslint.config.mjs`, `no-restricted-imports` dos **três** patterns `@/lib/prisma` / `**/lib/prisma` / `*/lib/prisma`, em `controllers/**` e `**/services/**`. O do meio é o que casa a forma relativa (`'../../../lib/prisma'`), que é a maioria dos sites — não o omita ao citar a regra.
- **Trabalho:** barra regressão (novo `prisma` em controller/service = erro) + inventaria dívida viva.
- **PONTO CEGO DECLARADO — o gate é mais estreito que o contrato.** O contrato §2 é categórico (*"Repository: único lugar com `prisma.*`"*), mas os globs cobrem só `controllers/**` e `**/services/**`. Fora deles há acesso ao singleton **vivo, sem supressão e sem erro de lint** — `server/src/app.ts`, `server/src/server.ts` e `server/src/jobs/**`. Verificável por probe: um `src/jobs/zz.job.ts` importando o singleton **não** produz erro. **Não grave aqui a contagem — meça:**
  ```bash
  rg -n 'prisma\.[a-zA-Z$]+' server/src -g '!**/{controllers,services,repositories,__tests__}/**' -g '!**/*.test.ts' -g '!**/lib/prisma.ts' -g '!*.md'
  ```
  (Note o `$` na classe: sem ele o padrão perde `$queryRawUnsafe`/`$disconnect` e devolve um número **menor e plausível** — foi assim que uma redação anterior desta linha registrou "7 acessos" quando eram 10, em 5 arquivos e não 3. Instrumento que erra em silêncio: `[OPS-003]`.) Consequência: **o bloco `debt-ledger` mede a dívida de R1, não a dívida do contrato §2** — ampliar o glob, ou marcar esses sites, é fatia própria.
- **Dívida viva:** enumerada no [bloco `debt-ledger`](#backlog-mensurável-bloco-debt-ledger), não aqui — lista em
  dois lugares diverge, foi o que aconteceu neste próprio spec.
  **Pago desde a redação original:** `authController` e `userController`/`features/users/**` não importam mais
  `lib/prisma` (o único acesso em `features/users/` é `UserRepository.ts`, que é a camada permitida). A lista caiu
  de 5 → 3 por **pagamento de dívida**, não por supressão removida com violação viva — `npx eslint src` verde confirma.
- **Exceção sancionada (supressão inline `SANCTIONED`):** nenhuma hoje. A de `DynamicTableService` (orquestração de `prisma.$transaction`) foi paga em 2026-10-19 (PR #769): a transação virou seam do repositório (`runInTransaction`/`withTransaction`) e o service não importa mais o Prisma.
- `import type` de `generated/prisma` **não** é alvo (tipo, não acesso a dados).

### R1b — Service não importa `express` (server)
- `no-restricted-imports` de `express` em `**/services/**`. Zero violação viva hoje → só barra regressão (contrato §2: "Service: Zero Express").

### R2 — `apiClient` confinado a `lib/services` (frontend)
- `no-restricted-imports` do path `**/api/api-client` fora de `lib/services/**` e `lib/api/**`.
- **Dívida viva: ZERO** — ver o [bloco `debt-ledger`](#backlog-mensurável-bloco-debt-ledger).
  `TotalControlSetup.tsx` e `QuickSetup.tsx` continuam existindo em `my-app/features/interview/setup/`, mas já
  consomem `SetupService` (`lib/services/setup.service`) em vez de `api/api-client`. Varredura
  `rg -l "api/api-client" my-app` retorna só `lib/services/**` (+ config de lint e docs).
- **A regra mudou de natureza.** Foi escrita como *"converte dívida oculta em dívida marcada"* (§Princípio, 3º caso),
  premissa que exigia violação viva pré-existente. Sem dívida aberta, R2 hoje é **barra ilha** (1º caso): o
  confinamento em `lib/services` já é o estado correto e o `error` só impede a próxima regressão — mesmo trabalho
  que R3a faz para `recharts`, e mesmo estado que R1b sempre teve. Reclassifique-a assim ao reler o spec.

### R2b — `fetch()` cru fora da service layer (frontend) — 2026-10-20
- **Onde:** `my-app/eslint.gate.config.mjs`, bloco próprio em `pages/**`, `features/**` e `components/**` (fora testes):
  `no-restricted-globals` de `fetch` + `no-restricted-properties` de `window.fetch`/`globalThis.fetch`/`self.fetch`.
  `lib/**` fica fora: `lib/services` e `lib/api` **são** o lugar do `fetch` (contrato §3).
- **Por que existe:** ponto cego declarado do dependency-cruiser (`docs/adr/ADR-ARCH-BOUNDARIES.md` §2) — `fetch` é
  global, não import, então R2 e o `check:arch` (U1) não o veem. Medido em 13/10 e em 20/10: 24 sites de produção.
- **Trabalho:** **converte dívida oculta em dívida marcada** (3º caso do §Princípio). Cada site vivo carrega
  `// eslint-disable-next-line no-restricted-globals -- DEBT: fetch` e entra no bloco `debt-ledger`; a regra é
  `error`, então o próximo `fetch` cru na UI reprova o lint. Pagar = mover a chamada para um `*.service.ts`
  (`apiClient`, ou `multipart.ts` para upload/download) e apagar o marcador + a entrada.
- **Fora do escopo (ponto cego próprio):** `lib/context/AuthContext.tsx` (2 `fetch` em `lib/`, fora de `lib/services`).
- **Prova de que morde (20/10):** antes dos marcadores, `npx eslint . --config eslint.gate.config.mjs` → exit 1 com
  exatamente 27 `no-restricted-globals` (os 24 de produção + 3 em `features/dev/seed`), e nenhum outro erro.
- **Pagamento (20/10): 27 → 0.** `dashboardLayout.service`, `chat.service`, `interview.service`,
  `DocumentService.listForSelection`, `SetupService.createDashboard` (Entrevista) e `DynamicTableService`
  (`getTablesSsr` no SSR de `pages/dashboard`; o cliente do seed de dev) absorveram os 27 sites. Para isso o `apiClient`
  mudou: rejeição não-2xx **sempre** leva `status` (antes, corpo sem `error`/`message` virava "Network request
  failed"); corpo de erro não-JSON vira `{ status }`, sem `error` sintético; opção `silent` (sem toast) e `token`
  (Bearer explícito para SSR); no servidor não manda `x-user-timezone` (o fuso do Node não é o do usuário).
  A R2b vira **barra ilha**: zero dívida, o `error` só impede o próximo `fetch` cru na UI.

### R3a — `recharts` confinado (frontend, **barra ilha**)
- `error`; allowlist por glob: `**/analytics/charts/**`, `**/analytics/kpi/**`, `components/widgets/analytics/GoldKpiWidgetView.tsx`. Qualquer outro import = erro.

### R3b — `@dnd-kit` / `@fullcalendar` inventariados (frontend, **tripwire**)
- `error`; allowlist reflete os usos **sancionados atuais** + comentário no config declarando o que a lista significa. Adicionar path = afirmar divergência sancionada (shape+posse diferente), **não** ilha. **Não** se constrói wrapper canônico para estas nesta fatia — os usos são legitimamente diferentes.

### R5 — `catch` silencioso (server) — 2026-10-23
- **Onde:** `server/eslint.config.mjs`, bloco próprio em `src/**` (fora testes, `jobs/*Cli.ts` e `scripts/**`, pela
  exceção do OBS-R1): `no-empty` com `allowEmptyCatch: false` + `no-restricted-syntax` para `.catch(...)` cuja arrow
  devolve `undefined`, `null`, literal, `void …` ou bloco vazio (comentário não conta como chamada).
- **Por que existe:** ADR-OBSERVABILIDADE OBS-R8 (F-OBS-13 a, dono 2026-10-23; exceção à regra ⛔ do `CLAUDE.md`).
  Erro engolido não deixa linha nenhuma; o gate obriga a registrar (`logger.warn({ error })` ou acima) ou a declarar
  por que o erro é tratado por outro caminho.
- **Ledger:** `no-empty` e `no-restricted-syntax` entram no conjunto que o `debt-ledger-check` confere. Supressão sem
  `SANCTIONED`/`DEBT:` ou fora do bloco reprova o CI, como as de camada.
- **Medida na ligação (23/10): 11 sites.** 10 são engolimento legítimo e levam `-- SANCTIONED: <por quê>` (bloco
  abaixo): a fila de `mapperReload` e a de `DynamicTableService` (a rejeição chega a quem espera; o `.catch` só mantém
  a fila andando), o `closePdfBrowser` de `lib/pdf.ts` (o launch falho já rejeitou para quem chamou) e os 7
  `tick`/`kick` dos 6 schedulers (o erro já sai como `job.failed` e alerta dentro do `runOnce`). O 11º,
  `KitPendingService` (desfazer do `restoreAccount`), era engolimento real: virou `logger.warn`, sem supressão.
  O ADR (A3) contava 5; os 7 dos schedulers não estavam na conta (arrow de bloco vazio), e incluí-los foi decisão do
  dono por questionário no mesmo dia.

### R6 — `public/` de feature é lista explícita (server) — 2026-11-24

- **Regra:** em `src/features/*/public/**/*.ts`, `no-restricted-syntax` barra `ExportAllDeclaration` (`export *` e
  `export * as ns`) e `ImportDeclaration` sem specifier (`import './x'`, import por efeito colateral).
- **Por que existe:** `ADR-MODULE-BOUNDARIES.md` §11, F-MBE-3 (a) (dono, questionário, 2026-11-24; e chat de 24/11:
  "No PR-2"). `public/` é o que outra feature pode importar: com `export *` a lista do que sai deixa de estar escrita,
  e o import por efeito colateral executa código de quem só pediu um nome. O dependency-cruiser vê a aresta
  (`M3-public-no-repository`), mas não a forma do `export`.
- **Detalhe do flat config:** o bloco de `public/` redefine `no-restricted-syntax` para esses arquivos, então repete os
  seletores do R5 (constante `SILENT_CATCH`).
- **Baseline:** 0. Em 24/11 há 2 arquivos em `public/` (`accountingBinding/public/bindingScope{,.types}.ts`), os dois
  com reexport por nome. Nenhuma supressão; o bloco `debt-ledger` não muda.
- **Prova de que morde (24/11):** `fx/public/__sondaLint.ts` com `export * from '../models/ptax'` e com
  `import '../models/ptax'` ⇒ `npx eslint` exit 1 citando R6; com reexport por nome ⇒ exit 0.

### R7 — centavos por `Math.round(x * 100)` (server) — 2026-12-23

- **Regra:** em `src/features/{accounting,sales,accountingBinding}/**/*.ts`, `no-restricted-syntax` barra `Math.round` cujo
  argumento é uma multiplicação por `100`, à direita ou à esquerda. Testes ficam fora.
- **Por que existe:** `D-2026-11-24-CENTAVOS-EXATOS-FORKS`, F-CE-8 (a). `1.005 * 100` em ponto flutuante dá 100,49999...
  e a conta perde o centavo. O conversor é `lib/decimalMoney.ts`: `roundReaisToCents` (número em reais),
  `multiplyToCentsHalfUp` (quantidade vezes preço) e `decimalTextToScaled` (texto de documento).
- **Detalhe do flat config:** o bloco redefine `no-restricted-syntax` para esses arquivos, então repete os seletores do R5
  (`SILENT_CATCH`); o `public/` dessas features tem bloco próprio, que soma os do R6 (`PUBLIC_EXPLICIT`).
- **Baseline:** 0, sem supressão; o bloco `debt-ledger` não muda.
- **Prova de que morde (23/12):** arquivo-sonda com `Math.round(x * 100)` e `Math.round(100 * x)` nas três features e nos
  dois `public/` que existem ⇒ `npx eslint` exit 1 citando R7 nas dez linhas, e o `.catch` silencioso da mesma sonda segue
  pego pelo R5.
- **O que não pega:** `x * 10 ** n`, `toFixed`, a conta guardada antes numa variável e as outras features.

### R4 — CI gate
- **server**: step `npm run lint` (`eslint src`) entre typecheck e test.
- **my-app**: step `npm run lint:gate` (`eslint . --config eslint.gate.config.mjs`). Usa um config **separado** do `eslint.config.mjs` (next/dev): o frontend nunca foi lintado (`ignoreDuringBuilds: true`) e o ruleset next produz ~6000 erros pré-existentes — adotá-lo é iniciativa própria, não esta fatia. O gate roda isolado, só as regras de camada.
- **zinc-guard** (job próprio, repo-root): a base tem ~33 `zinc-` vivos (o contrato §4 dizia "base é neutral" — falso). Em vez de reprovar nelas, o job é **diff-scoped**: falha só quando a mudança INTRODUZ `zinc-` novo. Mesmo princípio do layer-gate (barra regressão, não força refactor). Backlog: `grep -rn "zinc-" my-app/{features,lib,components,pages,styles}`.
- **debt-ledger**: `node ../scripts/debt-ledger-check.mjs --root <server|my-app>`, como **passo dos jobs `server` e `frontend`** — não job próprio. Motivo duplo: ali o `node_modules` já está instalado (o script roda o próprio ESLint), e o gate herda o *required status check* daqueles dois contextos em vez de precisar ser adicionado à branch protection separadamente. Ver a seção seguinte.

## Backlog mensurável (bloco `debt-ledger`)

Esta é a **única** enumeração da dívida neste documento; as seções R1/R2 apontam para cá de propósito.
Lista escrita em dois lugares diverge — foi exatamente o que aconteceu aqui (o spec declarou 5 `DEBT: prisma`
e 2 `DEBT: apiClient` por semanas depois de a dívida ter caído para 3 e 0, PR #154).

O bloco é lido por `scripts/debt-ledger-check.mjs`, que roda como passo dos jobs `server` e `frontend` do CI
(ali o `node_modules` já existe). Origem: dimensão **C5** do instrumento `AV-L1` (`docs/audit/bancada.html`).

**O script não procura texto — ele pergunta ao ESLint.** Duas rodadas de review adversarial reprovaram
versões que varriam o código com regex: regex não distingue comentário de string, não conhece as **duas**
famílias de diretiva (`eslint-disable*` **e** `/* eslint <regra>: "off" */`) e não sabe quais arquivos o
linter olha — cada lacuna virou um bypass verde com violação viva. O desenho atual são dois passes:

| Passe | Comando | Responde |
|---|---|---|
| A | `eslint --format json` | o que foi **suprimido**, com a `justification` já parseada pelo ESLint |
| B | `eslint --no-inline-config --format json` | **toda** violação real, inclusive a silenciada por inline config |

Violação em B sem supressão correspondente em A = regra desligada por caminho que não deixa marcador → falha.
É assim que `/* eslint no-restricted-imports: "off" */` é pego; nenhuma regex conseguiria, porque no passe A
o ESLint sequer reporta a violação. Como quem escolhe os arquivos é o próprio linter, arquivo de teste (onde
o config desliga a regra de propósito) não exige marcador, e prosa que menciona `eslint-disable` não derruba
o gate.

A contagem é por **ocorrência**, não por arquivo: um arquivo já listado não é depósito ilimitado de dívida
invisível. Só pode existir **um** bloco neste documento — dois blocos são duas listas, e uma seria ignorada
em silêncio (o script falha se achar mais de um).

<!-- debt-ledger:start -->
```json
{
  "DEBT: prisma": {},
  "DEBT: apiClient": {},
  "DEBT: fetch": {},
  "SANCTIONED": {
    "server/src/features/accountingBinding/domain/serializeReload.ts": 1,
    "server/src/features/dynamicTables/services/DynamicTableService.ts": 1,
    "server/src/jobs/AccountingSyncScheduler.ts": 1,
    "server/src/jobs/CollectionChargePollScheduler.ts": 1,
    "server/src/jobs/ComplianceCycleScheduler.ts": 1,
    "server/src/jobs/DataExchangeStaleSweepScheduler.ts": 1,
    "server/src/jobs/DfePollScheduler.ts": 1,
    "server/src/jobs/DocumentMaintenanceScheduler.ts": 1,
    "server/src/jobs/LegalParamsRecalcScheduler.ts": 2,
    "server/src/jobs/MpReleaseReportScheduler.ts": 1,
    "server/src/jobs/ProposalExpiryScheduler.ts": 1,
    "server/src/jobs/PtaxRateScheduler.ts": 1,
    "server/src/jobs/SubledgerRedriveScheduler.ts": 1,
    "server/src/jobs/VecOrphanSweepScheduler.ts": 1,
    "server/src/lib/pdf.ts": 1
  }
}
```
<!-- debt-ledger:end -->

**Direção da correção — não é simétrica.** A dívida real são os marcadores **no código**; este bloco só os
espelha. Divergência é bug **do bloco**, e fecha-se editando-o:

| CI acusa | Significa | O que fazer |
|---|---|---|
| spec declara site que o código não tem | dívida **paga** (se o lint está verde) | remova do bloco |
| idem, mas **lint vermelho** naquele arquivo | supressão apagada com a violação viva | conserte o **código** |
| código tem supressão que o spec não declara | dívida nova entrou fora do backlog | adicione ao bloco, ou pague e remova a supressão |

Nunca adicione supressão no código para casar com o bloco — isso inverte a fonte de verdade e transforma
um gate de governança em teatro.

## Gate de aceitação (verificável)
> Os números abaixo são **medidos**, não declarados — reconfira antes de citá-los (última medição: `dc7fd12`, 2026-07-30).
> Ao medir, normalize o caminho antes de filtrar — `rg -l "api/api-client" my-app | tr '\\' '/' | rg -v "lib/services/"`.
> Sem o `tr`, em win32, o filtro casa zero e a lista inteira vira falso positivo. Regra geral e o auto-probe
> ("o `-v` removeu alguma linha?"): `[OPS-003]` em `.claude/skills/_OPERATING-GATES.md`.

**Nenhum item abaixo repete a contagem da dívida.** Esta seção lista *como checar*; *quanto* é a dívida está
só no bloco `debt-ledger`. Uma redação anterior deste gate afirmava "esta é a única enumeração" e mantinha
duas contagens hard-coded aqui — o bug 5-vs-3 reintroduzido no mesmo commit que o declarava resolvido.

1. `server`: `npx eslint src` verde; os únicos acessos ao singleton em `controllers/**` e `**/services/**` são
   os suprimidos e declarados no bloco, e **nada além**; `tsc` segue verde. (Fora desses globs, ver o ponto
   cego declarado em R1 — o gate não os cobre.)
2. `my-app`: `npx eslint . --config eslint.gate.config.mjs` verde; **zero** import de apiClient fora de
   `lib/services/**`/`lib/api/**` e **zero** import direto de recharts/dnd-kit/fullcalendar fora do
   allowlist; build segue verde.
3. CI: jobs `lint` adicionados; zinc-guard **diff-scoped** verde (a base tem `zinc-` vivos — ver R4; o gate falha só
   quando o diff INTRODUZ `zinc-` novo, não pela base).
4. As **duas metades** do gate C5 verdes — o `cwd` importa, porque o script roda o ESLint daquela raiz:
   ```bash
   cd server && node ../scripts/debt-ledger-check.mjs --root server
   cd my-app && node ../scripts/debt-ledger-check.mjs --root my-app
   ```
   Todo marcador está no bloco com a quantidade certa, todo item do bloco ainda existe, nenhuma regra de
   camada em `warn` e nenhuma entrada com caminho fora das raízes. Backlog mensurável **de R1/R2** = o que o
   script mede, não o que este spec afirma em prosa; divergência é bug **do bloco**, e fechá-la é atualizar o
   bloco — nunca adicionar supressão para casar com a lista.

## Linha que esta fatia não cruza
- Não refatora os sites de dívida (isso é trabalho de domínio, fatia própria; a lista de supressões `DEBT:` **no código**
  é o backlog — este documento só a espelha, e quando os dois divergem quem manda é o código).
- Não constrói wrapper canônico para dnd-kit/fullcalendar (usos sancionados ≠ ilha).
- Não rebaixa nenhuma regra para `warn` (warn não tem dente no CI).
