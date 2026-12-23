# BRIEF — hook entre View/página e `lib/services` (Contrato §3, regra `U10`, migração por feature)

- **Data:** 2026-12-01 · **Sessão:** `sessao-planejamento` · **Lacuna:** `L-20261202-002834-7c3a` (sem nó no vault; ver §9)
- **Medido em:** `main` = `dc761644c` (01/12/2026).
- **Estado:** forks F-VH-1..7 **RATIFICADOS** e PR-0 autorizado (dono, chat, 01/12/2026: **"ratifico os recomendados nos 7 forks, executa o PR-0"**; quadro no §7). A fase 1 foi autorizada em 02/12/2026 (dono, chat: **"executa a fase 1 da migração"**; PR #1475, em draft); as fases 2 a 7 seguem sem "executa". Com as variantes ratificadas a regra pega **164 arestas em 122 arquivos** (§1.3), não as 169 do alcance literal que o TLDR cita.
- **Emenda de 02/12/2026:** o §1.4 errou sobre o `getServerSideProps` (corrigido lá). O dono escolheu **"Emendar o Contrato"** (chat, 02/12/2026): o Contrato §3 passa a nomear um carregador de servidor. A direção foi ratificada primeiro; a forma é o fork **F-VH-8 (§7), RATIFICADO em 02/12/2026** (dono, chat: "Ratifico as quatro"). No mesmo dia o dono decidiu entre este carregador, em `features/`, e um em `lib/` que a fase 1 já tinha commitado (`3a5b63f3f`, #1475): **"Vale o F-VH-8"**. Itens novos: `P0-13` e `F1-4` (§6); contrato no §5.4.
- **Fork F-VH-9 (§7): aberto e RATIFICADO em 02/12/2026.** Fechar no gate o caminho tela → módulo de `lib/` → serviço, que a `U10` não vê. O dono abriu o fork (chat: **"Sim, abre o fork"**) e, perguntado "Ratifica as recomendadas do F-VH-9 (9.1 a 9.4)?", respondeu **"Ratifico as quatro"**. Valem 9.1 (a), 9.2 (b), 9.3 (a) e 9.4 (a): a `U10` passa a cobrar `lib/` fora de `lib/services`, com o provedor de contexto isento (164 → 165 no baseline). Itens novos no §6: `P0-14` (no #1474; texto final no §5.5) e `F2-FETCH` (fase 2). **`P0-14`: escrito em 02/12/2026** (dono, chat: **"Executa o P0-14"**), no commit `3cca8325f` do #1474; a medição confirmou 164 → 165, e a `integration/view-via-hook-borda` avançou até essa ponta por push direto em fast-forward, que a proteção da branch aceitou. O risco de o #1474 ser mergeado sem o item acabou. **`F2-FETCH`: não é desta sessão.** A sessão da fase 1 relatou que o dono escreveu no chat dela "Ratifico as recomendadas do F-VH-9, executa a fase 2"; é relato de outra sessão, que esta não conferiu, e a fase 2 roda em sessão própria.
- **Registro de 02/12/2026, depois da fase 2 (#1478).** Três das quatro "Lacunas de spec" do corpo do #1478 estão escritas no §6. As respostas do dono vieram por relato da sessão "Luminaris skills audit"; esta sessão não leu o chat dele, e nenhuma resposta traz "executa". (1) Export puro de `lib/services` repassado por hook: fica como contenção, e o BRIEF ganha o item `INV-PUROS` (inventário e proposta de destino; §6, item 13). (2) Numeração da fase 2: `F2-1..F2-23` mais `F2-FETCH`, não `F2-26`; o recorte é o do baseline na ponta da fase 1 (§6, item 10). (3) `finance/services/FinanceService.ts`: item novo `BORDA-FINSVC`, em commit próprio na integração depois do #1478 (§6, item 14). A quarta (regra da linha "Forma:" dos hooks) não foi ratificada naquela hora e virou o fork F-VH-10 (linha abaixo). Este parágrafo é o estado na hora do registro: o "executa" de `INV-PUROS` e de `BORDA-FINSVC` e a ratificação do F-VH-10 vieram depois, no mesmo dia.
- **Fork F-VH-10 (§7): aberto e RATIFICADO em 02/12/2026.** Tipos de hook: o que cada um faz, para que serve e a forma dele em cada pasta. O dono mandou abrir (chat, 02/12/2026, por relato da sessão "Luminaris skills audit": **"Sim, abre"**, à pergunta "O planejamento abre o fork dos tipos de hook antes da fase 3?"). No mesmo dia respondeu as cinco escolhas pelo questionário daquela sessão (relato; esta sessão não leu o chat dele): 10.1 (a) **"Catálogo fechado"**, 10.2 (a) em etapas **"União, da fase 3"**, 10.3 (b) **"Dono da janela"**, 10.4 (a) **"Tipo aceito com condições"** e 10.5 (b) em etapas **"Texto + gate, em etapas"**. No mesmo questionário deu "executa" a `INV-PUROS`, `BORDA-FINSVC`, `TIPOS-CONTRATO` e `TIPOS-LINHAS`. Perguntas e rótulos literais no bloco de ratificação do fork (§7). Depois o dono escreveu no chat desta sessão: **"Ratifico as cinco"** (02/12/2026), lido como as cinco escolhas do F-VH-10 nas opções recomendadas. A fase 3 em diante segue sem "executa"; o #1474, o #1475 e o #1478 não mudam.
- **Itens do "executa" de 02/12, feitos neste BRIEF:** `INV-PUROS` (§5.6), `TIPOS-CONTRATO` (§5.2, com o texto para o Contrato no §5.2.6), `TIPOS-LINHAS` (§5.7) e a medida do `TIPOS-PASTA` (§5.8). **Três forks novos, abertos e RATIFICADOS em 02/12/2026 nas opções recomendadas (§7; dono, chat desta sessão: "Ratifico as recomendadas nos três forks"; a frase não traz "executa" para a regra do `TIPOS-PASTA` nem para o `PUROS-MOVER`):** F-VH-11 (a regra do `TIPOS-PASTA` põe 3 arestas a mais na `U10`, e a trava do F-VH-4 reprova baseline que cresce), F-VH-12 (onde mora o módulo puro que sai de `lib/services`) e F-VH-13 (o que o `P0-8` faz com a parte da FEPAGE-001 que o Contrato §3 não tem). Código e contrato não são desta sessão: primeiros comandos no §12.1.
- **Estado dos PRs em 02/12/2026, depois das 18:52Z (verificado):** o PR-0 (#1474) e o #1468 entraram na `main` (`3a89bb94a`). A `integration/view-via-hook-borda` continua em `3cca8325f`, 13 commits atrás da `main`, e as fases 1 (#1475) e 2 (#1478) estão abertas, fora dela. O `P0-8` ficou devido (§6, item 8); esperava o fork F-VH-13, ratificado no mesmo dia na opção (a), e pode começar. Mais tarde no mesmo dia o #1472, que trazia este BRIEF, entrou na `main` (squash `361a737c8`, 21:04Z), e a integração ficou 17 atrás (§12.1). O registro da ratificação dos três forks vem num PR próprio, só deste arquivo. Onde este BRIEF diz "#1474 aberto", leia como o estado da hora em que a frase foi escrita. Quadro e primeiros comandos no §12.1.

## TLDR (2 linhas)

A medida de 01/12 confere: **11 de 26** páginas e **110 de 241** componentes de feature importam `lib/services` (121 arquivos, 169 arestas no `depcruise`). O PR-0 troca a frase do Contrato §3, liga **uma** regra nova (`U10-view-via-hook`) no `check:arch` do `my-app` e põe as 169 arestas no baseline que já existe; a migração são 7 fases, 82 dos 121 arquivos em `features/accounting`.
Risco principal: o alcance que a decisão nomeia (`pages/**` + `features/**/components/**`) deixa de fora 11 telas que não moram em pasta `components/` (entre elas a `AccountingView.tsx`) e todo auxiliar que não é hook: uma View que chama `loadProductOptions()` passa no gate. Fechar isso é o fork F-VH-1, do dono.

## 0. Contexto fixo

- **Item a planejar:** lacuna `L-20261202-002834-7c3a` (`node scripts/lacunas.mjs show L-20261202-002834-7c3a`), classe `spec`, local `.claude/skills/_ARCHITECTURE-CONTRACT.md:208` (na `main` de hoje a frase está na linha 206).
- **Autorização:** dono, chat, 01/12/2026: **"Regra estrita, em etapas"**, em resposta ao fork "View e página podem chamar `lib/services`?". A opção escolhida dizia: o Contrato §3 passa a exigir hook entre View/página e `lib/services`; baseline que só encolhe; uma sessão de planejamento para o PR-0 de contrato. Registrada no `destino` da lacuna e em `.claude/skills-archive/README.md` (PR #1468, linhas 23–27).
  - **O que ela cobre** (grau: verificado, é o texto da opção): a regra, o baseline que só encolhe e uma sessão de planejamento para o PR-0 de contrato.
  - **Leitura desta sessão** (grau: **inferido**): planejar também a medição e a migração por feature cabe em "em etapas" e foi o que a sessão que abriu esta pediu. Se o dono entender que a citação cobre só o PR-0, os §4 e os itens 10 a 12 do checklist ficam como proposta e pedem autorização própria.
  - **O que ela não cobre:** executar. O PR-0 e cada fase pedem o "executa" do dono depois dos forks ratificados (ORCH-006; `D-2026-10-28-FLUXO-AUTONOMO`: o "executa" vale para o BRIEF inteiro).
- **Autorização de execução (só o PR-0):** dono, chat, 01/12/2026: **"ratifico os recomendados nos 7 forks, executa o PR-0"**. Cobre os itens `P0-1..P0-12` do §6. Não cobre as fases 1 a 7: a frase nomeia o PR-0, e cada branch de fase pede o "executa" próprio.
- **Insumos lidos:** `.claude/skills/_ARCHITECTURE-CONTRACT.md` §3; `my-app/.dependency-cruiser.cjs` e o baseline `.dependency-cruiser-known-violations.json`; `my-app/package.json` (scripts `check:arch*`); `docs/adr/ADR-ARCH-BOUNDARIES.md` inteiro; `my-app/eslint.gate.config.mjs`; `docs/claude-skills/GENERATION_CONTRACTS.md` (linhas 84–89); `docs/architecture/MODULE-BOUNDARIES-brief.md` (§1.3, §5.1, §7, §11); as regras arquivadas FEMOD-003/004, FEPAGE-001 e FEHOOK-003/005 (`git show origin/claude/luminaris-skills-audit-d0f9d7:<caminho>`); `my-app/features/accounting/hooks/useUnitKit.ts`; `scripts/lacunas.mjs` e `scripts/classe-risco.mjs`; `.github/CODEOWNERS`.
- **Nós vizinhos:**
  - [`MODULE-BOUNDARIES`](../plano/nos/MODULE-BOUNDARIES.md) (BRIEF ratificado em 24/11, frontend pendente): reserva `U8-components-no-domain-service` (`components/**` → `lib/services`, 11 arestas hoje) e `U9-cross-feature-via-public`; o PR-9.x move widgets de domínio para `features/<x>/widgets/` e o contêiner da Navbar para `features/shell/`. Mesmos choke points deste BRIEF: Contrato §3, `my-app/.dependency-cruiser.cjs`, o baseline e `ADR-ARCH-BOUNDARIES.md`. Critério do dono no §7.2 de lá: `components/` é o visual, `features/<x>/` é a lógica de frontend e chama serviço.
  - PR #1468 (arquivamento de skills, draft): só nele existem `.claude/skills-archive/README.md` e `docs/claude-skills/GENERATION_RULES_FRONTEND.md`.
  - 7 PRs abertos tocam `my-app/features` ou `my-app/pages` (§4.3).

## 1. Medida (01/12, `dc761644c`)

Grau: **verificado** (saída de comando rodado nesta sessão), salvo onde a linha diz outra coisa.

### 1.1 Comandos (rodar em `my-app/`)

Contagem por texto, a mesma de 01/12:

```bash
git ls-files pages | grep -cE '\.tsx?$'                                                              # 26
git grep -lE "from ['\"](@/|(\.\./)+)lib/services" -- pages | wc -l                                  # 11
git ls-files 'features/*/components/**' | grep -E '\.tsx?$' | grep -vc __tests__                     # 241
git grep -lE "from ['\"](@/|(\.\./)+)lib/services" -- 'features/*/components/**' | grep -vc __tests__ # 110
```

No pathspec do git o `*` atravessa `/`: o 241 conta toda pasta `components/` em qualquer profundidade (por exemplo `features/dashboard/category-views/<x>/components/`). Só o primeiro nível (`features/<f>/components/`) dá 103 de 153.

Contagem pelo grafo, a que o gate usa (arestas resolvidas, com `import type` marcado):

```bash
npx depcruise pages features components lib types --config .dependency-cruiser.cjs --output-type json | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
const T=/(__tests__|\.test\.tsx?$|vitest\.setup)/,A=/^(pages\/|features\/.+\/components\/)/,S=/^lib\/services\//,o={};
for(const m of JSON.parse(s).modules){if(!A.test(m.source)||T.test(m.source))continue;
const k=m.source.startsWith("pages/")?"pages":m.source.split("/").slice(0,2).join("/"),e=m.dependencies.filter(d=>S.test(d.resolved||"")),v=e.filter(d=>!d.dependencyTypes.includes("type-only"));
const t=o[k]||(o[k]={arquivos:0,importam:0,soTipo:0,arestas:0,arestasValor:0});t.arquivos++;if(e.length){t.importam++;if(!v.length)t.soTipo++;t.arestas+=e.length;t.arestasValor+=v.length}}
console.table(o)})'
```

Depois do PR-0 a contagem corrente é uma linha: `grep -c '"name": "U10-view-via-hook"' .dependency-cruiser-known-violations.json`.

### 1.2 Por feature (alcance literal: `pages/**` + `features/**/components/**`)

| Grupo | Arquivos | Importam `lib/services` | Só `import type` | Arestas | Arestas de valor |
|---|---|---|---|---|---|
| `pages` | 26 | 11 | 0 | 11 | 11 |
| `features/accounting` | 91 | 82 | 8 | 125 | 106 |
| `features/crm` | 30 | 14 | 4 | 17 | 13 |
| `features/dashboard` | 106 | 12 | 2 | 14 | 12 |
| `features/interview` | 14 | 2 | 0 | 2 | 2 |
| **Total** | **267** | **121** | **14** | **169** | **144** |

121 = 11 páginas + 110 componentes; 169 = 11 + 158 arestas. `features/dev` e `features/documents` não têm arquivo no alcance que importe serviço.

As 11 páginas (todas com import de valor, uma aresta cada): `pages/crm/leads/[id].tsx` → `crm.service`; `pages/documents/{index,create}.tsx` → `document.service`; `pages/dashboard/{index,setup}.tsx` → `dynamic-table.service`; `pages/users/{create,index,profile}.tsx` e `pages/users/edit/[id].tsx` → `user.service`; `pages/users/{login,signup}.tsx` → `auth.service`.

### 1.3 As quatro variantes da regra (forks F-VH-1 e F-VH-2)

Medidas com o `depcruise` real, a regra candidata somada à config do repo:

| Alcance (F-VH-1) | `import type` conta (F-VH-2 a) | `import type` isento (F-VH-2 b) |
|---|---|---|
| **Literal** (`pages/**` + `features/**/components/**`) | 169 arestas / 121 arquivos | 144 / 107 |
| **Por papel** (em `pages/**` e `features/**`, só hook importa) | 206 / 148 | 164 / 122 |

O alcance por papel acrescenta 27 arquivos e 37 arestas:

- **11 telas fora de pasta `components/`** (19 arestas, 15 de valor): `features/accounting/AccountingView.tsx` (3); `features/accounting/governance/{AccountantAssignmentSection,AssignmentModals,ClientModeBars,GovernedSaveBars,PolicyVersionDetailModal,PolicyVersionsPanel}.tsx`; `features/dashboard/DashboardSidebar.tsx`; `features/dashboard/category-views/shared/GenericTabbedView.tsx`; `features/interview/setup/{QuickSetup,TotalControlSetup}.tsx`.
- **16 auxiliares `.ts` que não são hook** (18 arestas, 5 de valor). Com import de valor: `features/accounting/lib/{loadProductOptions,loadServiceOptions,ecfY600}.ts`, `features/dashboard/category-views/finance/services/FinanceService.ts`, `features/dev/seed/utils/ApiClient.ts`. Os outros 11 só importam tipo (`features/accounting/lib/*Form.ts`, `*Grid.ts`, `policyPayload.ts`, `governance/GovernanceScope.ts`, `features/crm/lib/reportBuilder.ts`, `features/interview/types/RightSidebarTypes.ts`).

### 1.4 O que a leitura do código mostrou sobre quem pode importar

- **`getServerSideProps`** (corrigido em 02/12/2026; a frase de 01/12 dizia "24 das 26 páginas têm; nenhuma chama serviço dentro dele" e estava **errada**): `pages/dashboard/index.tsx:331` chama `DynamicTableService.getTablesSsr` dentro do `getServerSideProps`. É a única página que usa `req`/`res`/`redirect` ali; as outras só leem `locale` e chamam `serverSideTranslations` (grau: verificado em 02/12 por duas buscas em `my-app/pages/**`: `req`, `res` e `redirect:` só aparecem neste arquivo, entre os 24 com `getServerSideProps`; `context.params`, `context.query` e desestruturação de `params`/`query` não aparecem em nenhum `getServerSideProps`. As buscas não cobrem página que chegue a serviço no servidor por um módulo de `lib/`). O que ela decide no servidor, nesta ordem: sem token → `/users/login`; chama o serviço; 401/403 → apaga o cookie e manda ao login; outro status ≥ 400 → `props` com `loadError`; sem tabelas → `/dashboard/setup`; senão renderiza com `allTables`. Hook não roda no servidor: esse caso pede o carregador do F-VH-8. O `depcruise` continua sem enxergar dentro do arquivo: o que ele cobra é quem importa o carregador, não onde a chamada está.
- **Providers:** `lib/context/CurrencyContext.tsx` importa serviço. Está em `lib/**`, fora do alcance; é infra.
- **`lib/dynamicTableFetch.ts`** (raiz de `lib/`) importa serviço e é importado por `features/dashboard/components/shared/dynamic-tables.client.ts` e `features/crm/lib/crmFetch.ts`.
- **Hooks:** 65 arquivos `use*.ts(x)` em `features/**`, 34 importam serviço. Nenhum hook dentro de pasta `components/` importa serviço. As pastas de hook que já existem: `features/accounting/hooks/` (4), `features/crm/hooks/` (16), `features/dashboard/category-views/finance/hooks/`, `features/interview/hooks/` (2).
- **Caminho indireto que o gate não vê** (grau: verificado por leitura dos imports): View → auxiliar → serviço. Hoje 7 componentes fazem isso: `CreatePayableModal`, `NfePanel`, `ServiceFiscalProfilesPanel` (via `load*Options`), `SpedGenerationPanel`, `EcfY600Editor`, `SpedEcfRealPanel` (via `ecfY600`), `OpportunityCreateModal` (via `crmFetch`).
- **Testes:** 217 arquivos de teste em `features/**`; 123 fazem `vi.mock` de `lib/services` (accounting 78, crm 14, dashboard 17, interview 3). O mock do serviço continua valendo depois de extrair o hook, porque o hook segue chamando o serviço (grau: inferido; cada fase prova rodando a pasta).

## 2. PR-0 de contrato

Vai sozinho para a `main` (regra de 25/11: PR-0 de contrato segue próprio). Classe: `node scripts/classe-risco.mjs arquivos <os caminhos do §10>` → **vermelho · revisor: não (só texto)**; entra no lote do dono.

### 2.1 Redação nova do §3 (`.claude/skills/_ARCHITECTURE-CONTRACT.md`, hoje linha 206)

Frase de hoje:

> **Service layer.** Componentes/hooks chamam `lib/services/*.service.ts` (que usa `apiClient`), **nunca** `fetch`/`apiClient` direto no componente/hook. Tipos de retorno explícitos; tipos locais (não importar tipos do backend); zero `any` em retornos.

Texto proposto (dois itens no lugar de um; os trechos entre colchetes dependem do fork citado):

> - [ ] **Service layer.** Hooks chamam `lib/services/*.service.ts` (que usa `apiClient`), **nunca** `fetch`/`apiClient` direto no componente/hook/página. Tipos de retorno explícitos; tipos locais (não importar tipos do backend); zero `any` em retornos.
> - [ ] **Hook entre a tela e o serviço** (dono, 01/12/2026: "Regra estrita, em etapas"). Quem importa `lib/services/**`:
>   - **Pode:** hook de feature, isto é, arquivo `use<Nome>.ts(x)` em `features/<x>/**` fora de pasta `components/`; `lib/**` (infra: `lib/context`, `lib/hooks`, o próprio `lib/services`); arquivo de teste.
>   - **Não pode:** arquivo de `my-app/pages/**` e arquivo de `my-app/features/**/components/**` [F-VH-1 b: todo arquivo de `pages/**` e `features/**` que não seja hook]. A página e a View recebem do hook o estado (`data`, `loading`, `error`) e as ações; não chamam o serviço.
>   - [Só com F-VH-1 a: **fora do alcance** fica o arquivo de `features/**` que não está em pasta `components/` nem é hook (View na raiz da feature, `governance/`, `setup/`, `lib/`, `services/`); o gate não o cobra.]
>   - `getServerSideProps` não é exceção: fica com `serverSideTranslations`.
>   - [F-VH-2 b: `import type` de `lib/services` é livre; a regra olha chamada, não tipo.]
>   - `components/**` compartilhado tem regra própria (`U8`, `ADR-MODULE-BOUNDARIES`).
>   - Gate: `U10-view-via-hook` no `npm run check:arch` do `my-app`. O que já violava em 01/12/2026 está no baseline, que só encolhe: arquivo novo nasce conforme, e arquivo movido ou renomeado conta como novo.

**Emenda de 02/12/2026 (F-VH-8).** A linha "`getServerSideProps` não é exceção: fica com `serverSideTranslations`" sai. No lugar dela (texto no #1474, commit `91c7a72e8`): `getServerSideProps` não importa serviço e, na regra geral, fica só com `serverSideTranslations`; quando a decisão tem de sair do servidor antes da primeira pintura, ele chama um **carregador de servidor**, `my-app/features/<módulo>/ssr/<nome>.ssr.ts`, que recebe o `req`, devolve dado ou desfecho e só é importado por `pages/**`, outro carregador e teste. A lista "Pode" ganha o carregador. Gate: a `U10` o isenta pelo caminho e a `U11-ssr-loader-so-da-pagina` cobra quem o importa.

**Emenda de 02/12/2026 (F-VH-9, ratificado).** `lib/**` deixa de estar inteiro em "Pode". As linhas "Pode", "Não pode" e a do gate mudam, e entra uma linha para o provedor de contexto (`lib/context/<Nome>Context.tsx`). O texto final está no §5.5. Ainda não está escrito no #1474: é o item `P0-14` (§6).

A primeira frase só troca "Componentes/hooks chamam" por "Hooks chamam" e acrescenta "página" à lista de quem não usa `fetch`/`apiClient` (o que `U1` e `R2b` já cobram em `pages/`); o alcance de `fetch` em `lib/**` continua como está (`R2b`: `lib/**` é infra e fica fora).

Fora do que foi ratificado, e por isso fora do texto: a página ter de compor uma `<Name>View` por `dynamic import` (o resto da FEPAGE-001). O mínimo é a página chamar um hook.

### 2.2 Onde a frase antiga mora (todos entram no PR-0)

| Arquivo | O que muda |
|---|---|
| `.claude/skills/_ARCHITECTURE-CONTRACT.md:206` | o texto do §2.1 |
| `my-app/.dependency-cruiser.cjs:15` | comentário da `U1` ("página/feature/componente chama `lib/services`") e a regra nova |
| `my-app/.dependency-cruiser-known-violations.json` | entradas da `U10` (só acréscimo) |
| `my-app/eslint.gate.config.mjs:38`, `:61`, `:69` | mensagens da `R2`/`R2b` ("Componentes/hooks chamam um `*.service.ts`") passam a dizer "o hook chama"; nenhuma regra de ESLint muda |
| `docs/claude-skills/GENERATION_CONTRACTS.md:84`, `:89` | "fetch in component with hooks" vira "hook chama o serviço; a View consome o hook" |
| `docs/adr/ADR-ARCH-BOUNDARIES.md` | linha `U10` na tabela do §2 e emenda datada (§5 de lá): baseline antes/depois e a prova de que morde |
| `my-app/CLAUDE.md` | um gate rápido novo, com o comando do §1.1 |
| `.claude/skills-archive/README.md`, `docs/claude-skills/GENERATION_RULES_FRONTEND.md` | **só se o #1468 já estiver na `main`**: tirar "até o PR de contrato entrar, vale o Contrato como está" e apontar FEMOD-003/FEPAGE-001 para a `U10` |

Tocar `.claude/skills/**` exige `node .claude/skills/skill-audit/skill-audit.mjs run` com 0 findings.

## 3. Gate mecânico

### 3.1 Uma regra no gate que já existe

A `U10` entra em `forbidden` de `my-app/.dependency-cruiser.cjs`. Nada mais muda no mecanismo: mesmo comando (`npm run check:arch`), mesmo arquivo de baseline, mesmo `--ignore-known`, mesmo passo de CI. É a exceção já ratificada ao CLAUDE.md §⛔ (`ADR-ARCH-BOUNDARIES` §4).

```js
// Alcance literal (F-VH-1 a), import type contando (F-VH-2 a): 169 arestas em 01/12/2026.
{
  name: 'U10-view-via-hook',
  severity: 'error',
  comment: 'Contrato §3 (dono, 01/12/2026): página e componente de feature não importam lib/services; o hook importa.',
  from: { path: ['^pages/', '^features/.+/components/'], pathNot: TEST },
  to: { path: '^lib/services/' },
  // F-VH-2 b: to: { path: '^lib/services/', dependencyTypesNot: ['type-only'] }                       → 144
  // F-VH-1 b: from: { path: '^(pages|features)/', pathNot: [TEST, '(^|/)use[A-Z][^/]*\\.tsx?$'] }    → 206 (164 com F-VH-2 b)
},
```

- **`path` em lista, não em alternância aninhada.** A forma `'^(pages/|features/(.+/)?components/)'` o `depcruise` 18.8 recusa ("unsafe regular expression. Bailing out"); verificado.
- **Nome `U10`:** `U8` e `U9` são do `ADR-MODULE-BOUNDARIES`.
- **Emenda de 02/12/2026 (F-VH-8, ratificado em 02/12):** o `pathNot` da `U10` ganha o carregador de servidor e nasce a `U11-ssr-loader-so-da-pagina`. Regex e regra no §5.4.
- **Emenda de 02/12/2026 (F-VH-9, ratificado em 02/12):** o `from` da `U10` passa a cobrar também `lib/` fora de `lib/services`, com o provedor de contexto (`lib/context/<Nome>Context.tsx`) isento. Baseline da `U10`: 164 → 165, em 123 arquivos. Regex, texto do Contrato e provas no §5.5; medida e opções no §7. **Ainda não escrito:** até o `P0-14` (§6) rodar, a regra do #1474 é a de `ce462f47e`, que não cobra `lib/`.
- **`import type` existe no grafo** porque a config tem `tsPreCompilationDeps: true`; `dependencyTypesNot: ['type-only']` no `to` funciona (verificado: 169 → 144).

### 3.2 Baseline

- Gerado no PR-0 por `npm run check:arch:baseline` (o script que já existe). Hoje o arquivo tem 23 entradas (`U2` 1, `U3` 18, `U7` 4); sai com 23 + N, N conforme a tabela do §1.3.
- **Condição do PR-0:** o diff do baseline só acrescenta entradas com `"name": "U10-view-via-hook"`. Qualquer outra linha nova é violação absorvida de carona e reprova o PR.
- **O baseline é por aresta** (`from` + `to` + regra). Mover ou renomear um arquivo cria aresta nova, e o `check:arch` falha: quem move, migra. Vale para o PR-9.x do `MODULE-BOUNDARIES` (F-VH-5).
- **"Só encolhe" hoje é convenção:** o `check:arch` barra aresta nova; quem regenera o baseline absorve o que quiser, e o que segura é o `CODEOWNERS` do arquivo (`.github/CODEOWNERS:33-34`) e o diff do PR. Trava mecânica é mais do que uma regra neste gate: fork F-VH-4.

### 3.3 Prova de que morde (vai na emenda do ADR, com a saída colada)

1. Com a regra ligada e o baseline gerado: `npm run check:arch` → verde.
2. Planta: acrescentar `import { userService } from '../lib/services/user.service'` em `pages/index.tsx` (página que hoje não importa serviço) → `npm run check:arch` falha citando `U10-view-via-hook` e o arquivo. Reverter.
3. Contraprova: o mesmo import num hook (`features/accounting/hooks/useUnitKit.ts` já importa) → verde.
4. Se F-VH-2 b: planta com `import type { X }` → verde; planta com `import { type X }` (só especificador de tipo) → registrar o que o `depcruise` responde. Se falhar, o texto do Contrato diz "use `import type`".

## 4. Migração por feature

### 4.1 Forma do hook (contrato de saída, §5.2) e regra de corte

O tipo do hook, a forma e a pasta saem do catálogo do §5.2 (F-VH-10): hook que não cabe em tipo nenhum é lacuna de spec, e a sessão pausa. Cada item de fase é **um arquivo de tela** (ou um grupo que divide o mesmo hook) e vira **um commit** com o id do item no título. O commit: cria ou estende o hook em `features/<x>/hooks/`, troca a chamada na tela pelo hook, **remove do baseline as arestas daquele arquivo** e ajusta o teste da tela se ele mocava o serviço por um caminho que mudou. Sem mudança de comportamento: nenhuma rota, DTO, texto ou layout muda.

### 4.2 Fases (alcance literal; 121 arquivos, 169 arestas)

Branch `integration/view-via-hook` (ou duas, F-VH-6); um PR por fase, em draft até o CI ficar verde.

| Fase | Conteúdo | Arquivos | Só tipo | Arestas | Classe |
|---|---|---|---|---|---|
| 1 | `pages/**` (11) e `features/interview/components` (2) | 13 | 0 | 13 | verde |
| 2 | `features/crm/components` (14) e `features/dashboard/**/components` (12) | 26 | 6 | 31 | verde |
| 3 | accounting: razão, plano de contas, períodos, demonstrativos, dimensões, aprovações | 19 | 1 | 22 | vermelho, revisor |
| 4 | accounting: a pagar, a receber, cobrança, contrapartes, bancos | 14 | 0 | 27 | vermelho, revisor |
| 5 | accounting: imobilizado, LALUR, sócios | 14 | 1 | 22 | vermelho, revisor |
| 6 | accounting: Simples, parâmetros legais, perfil fiscal, apuração | 16 | 1 | 23 | vermelho, revisor |
| 7 | accounting: NF-e, DF-e, SPED, entrega, revisão, kit; **fechamento** | 19 | 5 | 31 | vermelho, revisor |
| | **Total** | **121** | **14** | **169** | |

Classe medida por `node scripts/classe-risco.mjs arquivos <caminho>`: `my-app/pages/**`, `features/{interview,crm,dashboard}/**` → verde; `my-app/features/accounting/**` → vermelho, revisor obrigatório (tela fiscal/contábil), no turno da noite em fatias de até 4 commits.

Arquivos de cada fase de accounting (todos em `features/accounting/components/`):

- **Fase 3:** `AgingPanel`, `BalanceSheetPanel`, `CashForecastPanel`, `ChartOfAccountsPanel`, `CloseExerciseModal`, `DFCPanel`, `DailyJournalPanel`, `IncomeStatementPanel`, `JournalEntriesPanel`, `JournalEntryModal`, `LedgerPanel`, `PeriodComparisonPanel`, `PeriodsPanel`, `ReconciliationMatchModal`, `ReconciliationPanel`, `TrialBalanceTable`, `DimensionReports`, `DimensionsPanel`, `EntryApprovalsPanel`.
- **Fase 4:** `AccountsPayablePanel`, `AccountsReceivablePanel`, `BankSettlementPanel`, `ChargeReceivableModal`, `CollectionChargeParts`, `CollectionChargesList`, `CounterpartiesPanel`, `CreateCounterpartyModal`, `CreatePayableModal`, `CreateReceivableModal`, `PaymentProviderPanel`, `ProviderFeeAccountSection`, `ReceivableChargesDrawer`, `ReconcilePendingPanel`.
- **Fase 5:** `DepreciationRatesSection`, `FixedAssetAccountSelect`, `FixedAssetAccountsSection`, `FixedAssetClassesSection`, `FixedAssetCommandModals`, `FixedAssetFormModal`, `FixedAssetsPanel`, `FixedAssetsSection`, `PartnersSection`, `LalurEntryModal`, `LalurMovementModal`, `LalurPanel`, `LalurParteBModal`, `LalurParteBMovementsSection`.
- **Fase 6:** `SimplesAliquotasSection`, `SimplesApuracaoDetalhe`, `SimplesApuracaoPanel`, `SimplesDasRegistro`, `SimplesDasnSimeiModal`, `SimplesDefisModal`, `SimplesHistoricoModal`, `SimplesParceriasPanel`, `SimplesSegregacaoSection`, `LegalParametersPanel`, `MeiEnquadramentoSection`, `RecalcJobsSection`, `PresumidoServicosSection`, `FiscalProfilePanel`, `ServiceFiscalProfilesPanel`, `TaxAssessmentPanel`.
- **Fase 7:** `NfePanel`, `dfe/{AssinadorLocalSection,EmitNfseButton,FichaModal,FiscalDocumentsSection,ReleituraView}.tsx`, `dfe/{dfeLabels,dfeUi}.ts`, `SpedEcfRealPanel`, `SpedGenerationPanel`, `QualifAssinanteSelect`, `CompliancePanel`, `DeliveryPanel`, `ImportExportPanel`, `ReviewDetailModal`, `ReviewPanel`, `AccountingActivationBanner`, `AccountingKitTab`, `ActivationBlockingList`.

**Ordem e motivo.** Fase 1 primeiro: é a menor, verde, e fixa a forma do hook de página (F-VH-7 precisa estar ratificado). Fase 2 depende de F-VH-5 (os widgets que o `MODULE-BOUNDARIES` move são de crm e dashboard). Em accounting a ordem segue a dependência entre serviços: razão antes do financeiro, porque `accounting.service` é importado por 35 dos 82 arquivos e os hooks de leitura dele (contas, períodos) são reusados pelas fases 4 a 7.

**Se F-VH-1 b for ratificado**, os 27 arquivos do §1.3 entram na fase da pasta deles: `interview/setup/*` e `interview/types/RightSidebarTypes.ts` na fase 1; `DashboardSidebar`, `GenericTabbedView`, `FinanceService`, `crm/lib/reportBuilder.ts` na fase 2; `accounting/lib/*` junto da tela que os usa (fases 4, 6 e 7); `AccountingView.tsx` e `governance/*` na fase 7; `features/dev/seed/utils/ApiClient.ts` conforme F-VH-3.

### 4.3 PRs abertos nas mesmas pastas (01/12, `gh pr list --state open` + `gh pr diff <n> --name-only`)

| PR | Arquivos em `features`/`pages` (sem testes) |
|---|---|
| #1465 | 22 em `features/accounting`, 6 em `features/crm` |
| #1467 | 8 em `features/accounting` |
| #1404 | 2 em `features/accounting` |
| #1470, #1422, #1410 | 1 cada em `features/accounting` |
| #1387 | 1 em `features/crm` |

Seis dos sete estão em accounting. Com a `U10` na `main`, um desses PRs que acrescente import de serviço numa tela passa a falhar no `check:arch` depois do rebase: o corpo do PR-0 avisa, com o comando do §1.1.

### 4.4 Critério de pronto de cada fase (comandos, em `my-app/`)

1. `npx tsc --noEmit` → 0 erros.
2. `npm run check:arch` → verde.
3. `git diff origin/main -- .dependency-cruiser-known-violations.json`: só linhas removidas, todas `U10`; `grep -c '"name": "U10-view-via-hook"'` caiu o número de arestas da fase (tabela do §4.2).
4. `npx vitest run <pasta da fase>` → verde (por exemplo `npx vitest run features/crm features/dashboard`); nenhum teste apagado.
5. `npm run lint:gate` → verde (a `R2`/`R2b` continua valendo para o hook).
6. Telas atrás de `withAuth` conferidas contra **build de produção** por script Playwright headless, com asserção de que a tela carrega os dados (uma por item de menu tocado na fase).
7. **Fase 7 (fechamento):** `grep -c '"name": "U10-view-via-hook"' .dependency-cruiser-known-violations.json` → 0; emenda final no `ADR-ARCH-BOUNDARIES` (N → 0) e a frase "o que já violava está no baseline" sai do Contrato §3.

## 5. Contratos (esboço)

### 5.1 A regra

O objeto do §3.1.

### 5.2 Tipos de hook e a forma de cada um (catálogo fechado do F-VH-10; referência da leitura: `features/accounting/hooks/useUnitKit.ts`)

Reescrito em 02/12/2026 pelo item `TIPOS-CONTRATO`, com as cinco opções ratificadas do F-VH-10 (§7). O texto anterior, com uma forma só (união na leitura, `saving` na escrita), está no histórico deste arquivo até o commit `cb79955a6`. As linhas "Forma:" dos hooks das fases 1 e 2 citam "BRIEF §5.2": a referência continua valendo, e o §5.7 diz o que cada uma vira.

O repo não usa `react-query` nem `swr`: o hook é `useState` + `useEffect` + `useCallback`, com guarda de "só a última carga vale".

**Regra do catálogo (10.1 (a)).** Todo hook de `my-app` é de um dos sete tipos abaixo. Hook que cabe num tipo não declara nada. A linha "Forma:" do cabeçalho fica só para o hook que desvia da forma do seu tipo, e diz o motivo. Hook que não cabe em tipo nenhum é lacuna de spec: a sessão registra e pausa, não inventa tipo. Nada confere o tipo nem a forma por máquina; é item de revisão.

| Tipo | O que faz | Para que serve | Forma |
|---|---|---|---|
| **Leitura** | Chama o serviço ao montar ou quando a chave muda, guarda o resultado, descarta a resposta atrasada e oferece recarga | A tela mostra dado do servidor sem chamar serviço nem guardar "carregando" e "erro" | §5.2.1 |
| **Leitura com ações** | O mesmo, mais as escritas sobre o dado que carregou | Uma lista ou painel que a própria tela altera | A leitura pelo §5.2.1 e cada escrita pelo §5.2.2 |
| **Ação com estado** | Escreve quando a tela pede e guarda o "ocupado" | Botão ou formulário que trava enquanto envia | §5.2.2 |
| **Ação sem estado** | Devolve funções estáveis que chamam o serviço; não guarda nada | A tela dispara uma escrita ou uma consulta num clique, ou dentro do próprio efeito, e cuida ela mesma do "ocupado" | §5.2.3 |
| **Composição** | Junta outros hooks, soma os estados deles e acrescenta uma ação | Uma view que precisa de tabela, relações e uma escrita num lugar só | Objeto com os campos dos hooks que usa; cada parte segue a forma do seu tipo |
| **Estado de tela** | Guarda filtro, ordenação e página; recebe o dado pronto. Não importa serviço | Tirar da View a lógica de interação | Livre |
| **Infra** | Tema, tradução, foco, guarda de requisição, sensores. Não importa serviço | Comportamento comum a várias telas | Livre |

Sobre a composição: nenhuma das cinco escolhas fixa forma própria para ela. "Cada parte segue a forma do seu tipo" é a leitura desta sessão de "a Tabela 1, com a forma que o 10.2 a 10.4 fixarem" (**inferido**).

#### 5.2.1 Leitura: união (10.2 (a), em etapas)

```ts
// features/<x>/hooks/use<Nome>.ts
import { xService, type XView } from '../../../lib/services/x.service';

export type XState =
  | { state: 'loading' }
  | { state: 'error'; error: string }
  | { state: 'loaded'; data: XView; reloading?: boolean };

export function useX(id: string, opts?: { enabled?: boolean }): XState & { reload: () => void };
```

- O discriminante é `state`. Os membros mínimos são `loading`, `error` e `loaded`.
- Membro a mais é permitido quando a tela tem um estado a mais (`none`, `idle`).
- O nome do campo do dado é livre (`data` no esboço).
- Recarregar dado já carregado fica em `loaded`, com `reloading` opcional. É o que mantém a lista anterior na tela.
- `reload` fica fora da união.
- **Desvios aceitos, com a linha "Forma:":** hook que guarda mais de um recurso independente; e valor direto, com um padrão enquanto carrega, quando a tela não tem estado de carga nem de erro (`useInstalledCrmModules`).
- "A tela já lia assim" deixa de ser motivo para hook novo.
- **Em etapas:** vale para hook de leitura criado da fase 3 em diante. Os que já existem com campo solto ficam como estão, listados como conhecidos no §5.7. Converter um deles é item à parte, sem "executa".

#### 5.2.2 Escrita: a ação devolve a Promise, e o indicador mora com quem é dono da janela (10.3 (b))

```ts
// A janela cobre só a chamada do hook: o hook guarda o indicador.
export function useXActions(): {
  saving: boolean;                                   // ou um por ação (`removing`, `uploading`) quando o hook separa
  create: (input: XCreateInput) => Promise<XView>;   // XCreateInput de @/types/contracts/<domínio>/*.gen.ts
  remove: (id: string) => Promise<void>;
};

// A janela cobre mais que a chamada (recarga, fechamento, `onCreated`, por linha): a tela guarda; o hook só devolve a Promise.
export function useXCreate(): { create: (input: XCreateInput) => Promise<XView> };
```

- A ação sempre devolve a Promise. A tela decide aviso e fechamento de modal.
- O hook guarda o indicador quando a janela cobre só a chamada (ou as chamadas) dele. O nome é `saving`, ou um por ação quando o hook separa.
- A tela guarda quando a janela cobre mais que a chamada: recarga, fechamento, `onCreated`, por linha.
- O hook não recebe da tela o que rodar depois do envio. O `afterAdvance` do `useLeadAdvance` fica como conhecido; o `useOpportunityAdvance` tem o mesmo parâmetro e a opção ratificada não o nomeia (tratado como conhecido no §5.7, **inferido**).

#### 5.2.3 Ação sem estado: tipo aceito, com três condições (10.4 (a))

1. **Ações nomeadas**, com entrada e saída declaradas em tipo de `@/types/contracts/**` ou da feature, não com `Parameters<…>` ou `ReturnType<…>` do serviço. Nunca o objeto do serviço.
2. **Identidade estável:** constante do módulo ou `useCallback` com `[]`.
3. **Guard, mapper e constante do serviço não passam por ele.** Vão para onde o `INV-PUROS` definir: o inventário está no §5.6, e o lugar é o do fork F-VH-12 (§7), ratificado em 02/12: `my-app/lib/domain/<domínio>.ts`. Quem move é o item `PUROS-MOVER` (§6, item 15), que não tem "executa"; até ele rodar, esta condição diz o que não fazer.

Conhecidos, sem mudança agora, por falharem na condição 1: `useRecordActions`, `useCepLookup` e `useDashboardTables` (corpo lido); `useSaleActions`, `useFieldCustomization`, `useSetupActions` e `useUserLookup` (corpo não lido).

#### 5.2.4 Lugar de cada hook, por pasta (10.5 (b), parte de texto)

| Pasta | O que mora ali |
|---|---|
| `features/<x>/hooks/` | Todo hook da feature que importa serviço (leitura, leitura com ações, ação com ou sem estado, composição), e o estado de tela da feature. **Hook novo com serviço nasce aqui** |
| `features/dashboard/category-views/<v>/hooks/` | O par: `use<V>Data` importa serviço ou compõe quem importa; `use<V>Logic` é estado de tela e não importa serviço. O `useKanbanLogic` importa serviço e fica como conhecido |
| `features/<x>/**` fora de `hooks/` e de `components/` | Hook sem serviço (tradução, utilitário da feature). Hook novo com serviço não nasce aqui. Os dois de `features/accounting/governance` (`useGovernedSave`, `useActiveAssignment`) ficam como conhecidos até o PR da regra do `TIPOS-PASTA` os mover para uma pasta `hooks/` (F-VH-11 (a), ratificado em 02/12; o item não tem "executa") |
| `lib/hooks` | Infra comum a mais de uma feature. O F-VH-9 9.2 (b) permite hook com serviço em `lib/`, e o F-VH-10 não mexe nisso; hoje não há nenhum |
| `components/ui` | Comportamento de UI, sem serviço |
| `components/widgets/*/hooks` | Não decidido aqui: é da `U8`, do `MODULE-BOUNDARIES` (§11) |
| `features/**/components/` e `pages/` | Nenhum hook |

A Tabela 2 do F-VH-10 (§7) fica como retrato de 02/12, não como regra. Hoje o gate reconhece o hook só pelo nome do arquivo: o lugar é item de revisão até a regra do `TIPOS-PASTA` entrar (medida no §5.8; o fork F-VH-11, §7, foi ratificado em 02/12 na opção (a), e o item da regra segue sem "executa").

#### 5.2.5 O que vale para todos os tipos

- Guarda de corrida: contador em `useRef` (como `reqRef` no `useUnitKit`) ou flag de cancelamento no cleanup do `useEffect` (FEHOOK-005 arquivada).
- A tela não recebe o serviço por prop nem por retorno do hook.
- O hook não importa de `components/**` nem de `pages/**` (`U4` já barra a segunda).
- Tipos de entrada continuam vindo de `@/types/contracts/**` (`my-app/CLAUDE.md`, gates 6 a 8).

#### 5.2.6 Texto para o Contrato §3 (entra em PR próprio de contrato, não neste BRIEF nem no #1474)

O dono escolheu "PR próprio de contrato" (relato, §7): contra a `integration/view-via-hook-borda`, antes da fase 3. O que segue é a spec desse PR. Linhas de `.claude/skills/_ARCHITECTURE-CONTRACT.md` na ponta `3cca8325f`, que é a da integração, base desse PR. Na `main` de 02/12 (`3a89bb94a`) as mesmas frases estão duas linhas abaixo (210, 211 e 223, por uma nota que o #1468 pôs acima da tabela de reuso), e o item "Page-level data" do `GENERATION_CONTRACTS.md` está na linha 94, não na 84. Quem executa procura a frase, não a linha (§12.1, item 1).

**Linha 208 ("Pode").** A frase atual fica inteira e ganha, no fim, o texto por pasta:

> Em `features/`, hook novo que importa serviço nasce em pasta `hooks/`: `features/<x>/hooks/` e, nas category-views, `<v>/hooks/`, onde o `use<V>Data` importa serviço e o `use<V>Logic` não. Fora de `hooks/` fica só hook sem serviço. Os que já existem fora dessa regra são conhecidos e estão listados no `docs/architecture/FE-VIEW-VIA-HOOK-brief.md` §5.2.4.

**Linha 209 ("Não pode").** Só a frase do meio muda. Hoje: "A página e a View recebem do hook o estado (`data`, `loading`, `error`) e as ações; não chamam o serviço." Passa a ser:

> A página e a View recebem do hook o estado e as ações, na forma do tipo do hook, e não chamam o serviço. Os tipos e as formas são o catálogo fechado do `docs/architecture/FE-VIEW-VIA-HOOK-brief.md` §5.2 (F-VH-10): o hook de leitura criado da fase 3 da migração em diante devolve uma união com discriminante `state` (`loading`, `error`, `loaded`); a ação devolve a Promise, e o indicador de ocupado fica com quem é dono da janela; o hook que só repassa ações tem ações nomeadas, com tipos de contrato e identidade estável. O hook que desvia da forma do seu tipo diz o motivo na linha "Forma:" do cabeçalho. O hook que não cabe em tipo nenhum é lacuna de spec.

**Linha 221 ("Gate").** Não muda neste PR. A frase "o gate reconhece o hook pelo nome do arquivo, em qualquer pasta" continua verdadeira até a regra do `TIPOS-PASTA` entrar, e é o PR da regra que a troca.

**Espelhos, na mesma mudança** (repetem a frase do Contrato, mais curta; não acrescentam regra):

- `my-app/CLAUDE.md`, item 9: depois de "recebem do hook o estado e as ações", acrescentar "na forma do tipo do hook (catálogo no BRIEF §5.2); hook novo com serviço nasce em `features/<x>/hooks/`".
- `docs/adr/ADR-ARCH-BOUNDARIES.md`, parágrafo "Limite da regra": a frase que cita o Contrato ("põe o hook em `features/<x>/**` fora de pasta `components/`") ganha "e, desde o F-VH-10, o hook novo com serviço em pasta `hooks/`". O limite em si (o gate vê só o nome do arquivo) continua escrito. A linha da `U10` na tabela não muda: a regra não muda.
- `docs/claude-skills/GENERATION_CONTRACTS.md`, item "Page-level data": o hook de feature mora em `features/<x>/hooks/`, o de leitura devolve a união de `state`, e a frase aponta para o BRIEF §5.2.

**Gates desse PR:** `node .claude/skills/skill-audit/skill-audit.mjs run` com 0 findings (toca `.claude/skills/**`); nenhum arquivo de `skill-audit/**` é editado. Não há código: `tsc` e `check:arch` não são gate dele. **Dependência:** as frases apontam para este BRIEF, que só existia na branch do #1472 quando isto foi escrito; desde o merge do #1472 (02/12, `361a737c8`) ele está na `main`, e a pendência some quando a integração receber a `main`. O `CLAUDE.md` da raiz já cita o arquivo desde o #1474, na mesma condição.

### 5.3 Onde a tela busca o tipo de leitura

Depende de F-VH-2. Com (b), `import type { XView } from 'lib/services/x.service'`. Com (a), o hook reexporta (`export type { XView }`) e a tela importa do hook.

### 5.4 Carregador de servidor (emenda de 02/12/2026; forma do F-VH-8, ratificada em 02/12)

Regra no gate (`my-app/.dependency-cruiser.cjs`, provada no #1474):

```js
const SSR_LOADER = '^features/[^/]+/ssr/[^/]+\\.ssr\\.ts$';
// U10: from.pathNot = [TEST, HOOK, SSR_LOADER]
// U11-ssr-loader-so-da-pagina:
//   from: { pathNot: ['^pages/', TEST, SSR_LOADER] }
//   to:   { path: SSR_LOADER, dependencyTypesNot: ['type-only'] }
```

O único carregador da fase 1 (item `F1-4`), com o comportamento de hoje de `pages/dashboard/index.tsx:283-386`:

```ts
// my-app/features/dashboard/ssr/dashboardTables.ssr.ts
import type { GetServerSidePropsContext } from 'next';

export type DashboardTablesSsr =
  | { kind: 'no-token' }                 // sem cookie auth_token (ou vazio)
  | { kind: 'unauthorized' }             // serviço respondeu 401 ou 403
  | { kind: 'error'; status: number }    // outro status >= 400
  | { kind: 'empty' }                    // sem tabelas
  | { kind: 'ok'; tables: unknown[] };   // o mesmo valor que hoje vai em `allTables`

export function loadDashboardTables(req: GetServerSidePropsContext['req']): Promise<DashboardTablesSsr>;
```

- O carregador lê o `auth_token` do cabeçalho `cookie` (o mesmo recorte de hoje, linhas 288–299) e chama `DynamicTableService.getTablesSsr({ token, cookie })`. Erro sem `status` numérico continua sendo relançado (rede fora do ar).
- A página mapeia o desfecho, sem mudar nada do que o usuário vê: `no-token` e `unauthorized` → `/users/login` (no segundo, `deleteCookie('auth_token', { req, res })` antes); `error` → `props` com `allTables: []` e `loadError: status`; `empty` → `/dashboard/setup`; `ok` → `props` com `allTables`.
- `serverSideTranslations`, a lista de namespaces, os redirecionamentos e o `deleteCookie` ficam na página. A página continua esperando o `serverSideTranslations` **antes** de chamar o carregador, como hoje (linha 303 antes da 331).
- Os `console.log` com prefixo `[Dashboard SSR]` mantêm o texto. Vão para o carregador os que dependem do token ou da resposta do serviço (`Checking auth status...`, `Validating token...`, `API response status:`, `Found tables count:`); ficam na página os que anunciam a ação dela (`No token found, redirecting to login`, `Auth failed (401/403), deleting cookie and redirecting`, `API request failed (not ok), rendering error state`, `No tables, redirecting to setup`, `Auth success, rendering dashboard`). Única diferença: `Checking auth status...` passa a sair depois das traduções carregadas, e não antes (hoje a linha 301 vem antes da 303).
- As três chamadas de cliente a `getTables()` (linhas 133, 148 e 260) vão para hook em `features/dashboard/hooks/`, na forma do §5.2.

### 5.5 A `U10` cobrando `lib/` (emenda de 02/12/2026; F-VH-9, ratificado em 02/12; é o texto do `P0-14`)

**Escrita no #1474 em 02/12/2026, commit `3cca8325f`** (dono, chat: "Executa o P0-14"). Esta seção é o texto do `P0-14`, sem escolha deixada para a sessão de feature. A execução divergiu dela em um ponto, o modo de escrever o baseline (nota no parágrafo "Baseline", abaixo); regra, textos e provas saíram como estão aqui.

**Regra** (`my-app/.dependency-cruiser.cjs`). Entra uma constante e muda o `from` da `U10`; o `to` e a `U11` não mudam.

```js
const CONTEXT_PROVIDER = '^lib/context/[^/]+Context\\.tsx$';

// na U10-view-via-hook:
from: { path: '^(pages|features|lib)/', pathNot: [TEST, HOOK, SSR_LOADER, '^lib/services/', CONTEXT_PROVIDER] },
to: { path: '^lib/services/', dependencyTypesNot: ['type-only'] },
```

É a quarta forma da tabela do F-VH-9 (§7), rodada no `depcruise` real em `ce462f47e`: 165 arestas em 123 arquivos (verificado). No `comment` da regra, "em pages/ e features/, só hook (use<Nome>.ts/tsx) importa lib/services" passa a "em pages/, features/ e lib/ (fora de lib/services), só hook (use<Nome>.ts/tsx) e provedor de contexto (lib/context/<Nome>Context.tsx) importam lib/services", e ganha a frase "Emenda 02/12/2026 (F-VH-9): a regra cobra também lib/.".

**Baseline.** Regenerado por `npm run check:arch:baseline`. O diff acrescenta **uma** entrada, `lib/dynamicTableFetch.ts` → `lib/services/dynamic-table.service.ts` com `U10-view-via-hook`, e não remove nenhuma. Contagens depois: `U10` 165, `U2` 1, `U3` 18, `U7` 4, `U11` 0.

**Nota da execução (02/12/2026): o baseline não foi regenerado, a entrada foi inserida à mão.** Medido na máquina da sessão: o `npm run check:arch:baseline` com o `depcruise` 18.8.0 grava cada entrada com dois campos a mais (`unresolvedTo`, `dependencyTypes`), reescreve as 187 antigas e troca a ordem de 5 entradas `U3` (1150 linhas a mais, 110 a menos). Isso contradiz a frase acima ("o diff acrescenta uma entrada"), que é o resultado que este item pede. A sessão ficou com o resultado: comparou a saída do gerador com o arquivo commitado por chave (`from` + `to` + regra), achou 1 entrada nova e nenhuma a menos, e inseriu só ela, no formato do arquivo, entre a última de `features/` e a primeira de `pages/` (`git diff --numstat` = `9 0`). O `P0-3` já tinha feito o mesmo (corpo do #1474, "Medição"). **Vale para as fases:** enquanto o formato não for decidido, entrada entra e sai do baseline à mão, no formato commitado; "regenerar" dá um diff do arquivo inteiro, em que a entrada a mais ou a menos não se vê. Não sei se o `depcruise` do CI grava no mesmo formato (não verificado). O formato já é lacuna na caixa, a `L-20261124-155357-0d2f` (`em-pr`): o #1380 (PR-2 do `MODULE-BOUNDARIES`, contra `integration/module-boundaries-be`) regrava os dois baselines só no formato. Quando ele e este nó se encontrarem na `main`, o baseline do `my-app` conflita no arquivo inteiro; quem entrar por último regrava o conjunto de entradas no formato que estiver na `main` e confere por chave, não por linha (não testado). Depois disso, "regenerar" volta a dar diff legível e esta nota deixa de valer.

**Contrato §3** (`.claude/skills/_ARCHITECTURE-CONTRACT.md`; em `ce462f47e`, linhas 208, 209 e 220). Três linhas mudam e uma entra, logo depois do bloco do carregador de servidor; o resto do item fica como está.

> - **Pode:** hook, isto é, arquivo `use<Nome>.ts(x)` em `features/<x>/**` fora de pasta `components/` ou em `lib/**`; carregador de servidor (`features/<módulo>/ssr/<nome>.ssr.ts`, abaixo); provedor de contexto (`lib/context/<Nome>Context.tsx`, abaixo); o próprio `lib/services/**`; arquivo de teste.
> - **Não pode:** todo arquivo de `my-app/pages/**`, de `my-app/features/**` e de `my-app/lib/**` fora de `lib/services` que não seja hook, carregador de servidor nem provedor de contexto: página, View, componente, auxiliar de dados da feature (`lib/`, `services/`, `utils/`) e módulo comum de `lib/`. A página e a View recebem do hook o estado (`data`, `loading`, `error`) e as ações; não chamam o serviço. O auxiliar vira hook ou função pura que recebe o dado. O módulo comum de `lib/` vira hook, ou a função dele passa para dentro de `lib/services`.
> - **Provedor de contexto** (emenda de 02/12/2026; dono, chat: "Ratifico as quatro", que é o F-VH-9 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`). Em `my-app/lib/**` fora de `lib/services`, só hook e `lib/context/<Nome>Context.tsx` importam serviço. Valem a pasta e o sufixo juntos: `lib/context/x.ts`, `lib/<Nome>Context.tsx` e arquivo em subpasta de `lib/context/` são módulo comum e caem no "Não pode". A tela consome o contexto pelo hook que o arquivo exporta.
> - Gate: `U10-view-via-hook` no `npm run check:arch` do `my-app`. O que já violava em 01/12/2026 (em `lib/`, em 02/12/2026) está no baseline, que só encolhe (o CI compara a contagem da `U10` com a da base do PR): arquivo novo nasce conforme, e arquivo movido ou renomeado conta como novo. O gate reconhece o hook pelo nome do arquivo, em qualquer pasta: um `use<Nome>.ts(x)` dentro de `components/` ou de `pages/` passa no gate e continua fora da regra (0 casos em 01/12/2026). O provedor de contexto ele reconhece pelo caminho: função comum exportada de um `<Nome>Context.tsx` que chame serviço passa no gate e continua fora da regra (em 02/12/2026, 5 arquivos casam com o caminho e 1 importa serviço).

**`my-app/CLAUDE.md`, gate 9.** "em `pages/` e `features/`, só hook (`use<Nome>.ts(x)`) importa `lib/services/**`; página, View, componente e auxiliar recebem do hook o estado e as ações" passa a "em `pages/`, `features/` e `lib/` (fora de `lib/services`), só hook (`use<Nome>.ts(x)`) e provedor de contexto (`lib/context/<Nome>Context.tsx`) importam `lib/services/**`; página, View, componente, auxiliar e módulo comum de `lib/` recebem do hook o estado e as ações". O resto do gate fica.

**`docs/adr/ADR-ARCH-BOUNDARIES.md`.** A linha `U10` da tabela do §2 (linha 111 em `ce462f47e`) ganha o alcance novo. Entra uma emenda datada 2026-12-02 (F-VH-9) com: a regra, o baseline antes e depois (`U10` 164 → 165, total 187 → 188) e a saída colada das provas abaixo. As emendas anteriores são datadas e não são reescritas.

**Provas** (cada uma plantada, rodada com `npm run check:arch` e revertida; a saída vai colada na emenda do ADR):

1. Módulo comum de `lib/` (arquivo novo `lib/x.ts`) importa serviço por valor → falha com `U10-view-via-hook`.
2. `lib/hooks/useX.ts` importa serviço por valor → passa.
3. `lib/services/a.ts` importa `lib/services/b.ts` → passa.
4. `lib/context/XContext.tsx` importa serviço por valor → passa.
5. `lib/context/x.ts` (na pasta, sem o sufixo) → falha.
6. `lib/XContext.tsx` (com o sufixo, fora da pasta) → falha.
7. `lib/context/sub/XContext.tsx` (subpasta) → falha.
8. `import type` de serviço a partir de `lib/x.ts` → passa.
9. Sem plantar nada: `npm run check:arch` verde e `grep -c U10-view-via-hook .dependency-cruiser-known-violations.json` = 165.

### 5.6 `INV-PUROS`: exports puros de `lib/services` (item 13; medido em 02/12/2026 na ponta do #1478, `8b919d7ca`)

**Como foi medido.** Um script com a API do compilador do TypeScript lê os 48 arquivos de `my-app/lib/services/**` que não são teste, na árvore de `8b919d7ca` extraída com `git archive`, e depois os importadores em `pages/`, `features/`, `components/`, `lib/` e `types/`. O script não entra no repositório (a sessão de planejamento só escreve este documento); ficou na pasta de notas das sessões, como `inv-puros.cjs` (237 linhas), e o critério abaixo basta para refazer.

```bash
git archive 8b919d7ca my-app/lib my-app/features my-app/pages my-app/components my-app/types my-app/tsconfig.json | tar -x -C <dir>
node inv-puros.cjs <dir>/my-app <node_modules>/typescript/lib/typescript.js inv-puros.md inv-puros.json
```

**Critério de "puro" (declarado; a classificação é inferida, ver o fim da seção).** Um export por valor é "com I/O" se, direto ou por outra declaração do mesmo arquivo, ou por um import por valor de outro módulo de `lib/services`, ele alcança um global de rede (`fetch`, `XMLHttpRequest`, `axios`, `EventSource`, `WebSocket`) ou um símbolo importado de módulo cujo caminho case com `(api-client|apiClient|(^|/)api$|axios|dynamic-tables\.client)`. O que não alcança é "puro". Ler configuração ou variável de ambiente conta como puro. Identificador dentro de anotação de tipo não conta como uso.

**Números (saída do script).** 100 exports por valor em 48 arquivos; 53 com I/O; **47 puros, em 21 arquivos**. Dos 47: 24 `const`, 15 funções, 4 guards de tipo, 3 classes e 1 objeto; 37 têm importador fora de `lib/services`; 30 são importados por tela; 10 são usados por valor dentro do próprio arquivo. Nenhum `export *` e nenhum import de namespace (`import * as`) de serviço. O "24 exports em 12 arquivos" do relato (item 13) era teto por regex da outra sessão; não é a mesma conta.

**Onde a tela importa puro.** Todas as importações de símbolo puro por tela estão em `features/accounting` (43 ocorrências de import). Dos pares arquivo → serviço fora de hook e de teste que o script contou (128; ele conta também `components/` da raiz e os arquivos isentos, por isso não é o 121 do baseline, e não conferi a diferença aresta por aresta):

- **4 só importam puro** (a aresta some movendo o símbolo, sem hook): `features/accounting/components/CollectionChargeParts.tsx` → `collectionCharges.service`; `PartnersSection.tsx` → `fixedAssets.service`; `SimplesApuracaoDetalhe.tsx` → `simples.service`; `features/accounting/lib/ecfY600.ts` → `fixedAssets.service` (`percentToBp`).
- **18 importam puro e I/O do mesmo serviço**, todos em `features/accounting/components/`: `AccountsPayablePanel` (accountsPayable); `AccountsReceivablePanel` (accountsReceivable); `BankSettlementPanel` (bankSettlement); `ChargeReceivableModal`, `CollectionChargesList` e `ReceivableChargesDrawer` (collectionCharges); `CreateCounterpartyModal` (counterparties); `DeliveryPanel` (accountingDelivery); `DepreciationRatesSection`, `FixedAssetFormModal` e `FixedAssetsSection` (fixedAssets); `LalurEntryModal`, `LalurMovementModal`, `LalurPanel` e `LalurParteBMovementsSection` (lalur); `PaymentProviderPanel` (paymentAccounts); `ReconcilePendingPanel` (reconcilePending); `ReviewDetailModal` (accountingReview).
- **106 só importam I/O.**

**Tabela (os 47).** Colunas de importador: hook / tela / outro / teste, em número de arquivos.

| Arquivo (`lib/services/`) | Linha | Export | Forma | H/T/O/Te | Tipo | Destino proposto |
|---|---|---|---|---|---|---|
| `accountingDelivery.service.ts` | 26 | `DELIVERABLE_EXPORT_KINDS` | const | 0/1/0/1 | constante de domínio | módulo puro |
| `accountingReview.service.ts` | 32 | `REVIEW_REGISTERS` | const | 0/1/0/1 | constante de domínio | módulo puro |
| `accountingReview.service.ts` | 33 | `RESOLUTION_TARGETS` | const | 0/1/0/1 | constante de domínio | módulo puro |
| `accountsPayable.service.ts` | 36 | `PAYMENT_METHODS` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `accountsReceivable.service.ts` | 33 | `CHARGEABLE_RECEIVABLE_STATUSES` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `accountsReceivable.service.ts` | 40 | `RECEIPT_METHODS` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `bankSettlement.service.ts` | 27 | `BANK_SETTLEMENT_STATUSES` | const | 0/1/0/1 | constante de domínio | módulo puro |
| `bankSettlement.service.ts` | 28 | `BANK_SETTLEMENT_METHODS` | const | 0/0/0/0 | sem importador por valor | fica |
| `bankSettlement.service.ts` | 37 | `methodsFor` | função | 0/1/0/1 | função pura de domínio | módulo puro (12.2) |
| `bankSettlement.service.ts` | 68 | `feeCheck` | função | 0/1/0/1 | função pura de domínio | módulo puro (12.2) |
| `chat.service.ts` | 23 | `ChatApiError` | classe | 2/0/0/0 | classe de erro | fica |
| `collectionCharges.service.ts` | 37 | `COLLECTION_CHARGE_STATUSES` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `collectionCharges.service.ts` | 40 | `LIVE` | const | 0/0/0/0 | sem importador por valor | fica |
| `collectionCharges.service.ts` | 41 | `TERMINAL` | const | 0/0/0/0 | sem importador por valor | fica |
| `collectionCharges.service.ts` | 92 | `toCents` | função | 0/3/0/0 | função pura de domínio | módulo puro (12.2) |
| `collectionCharges.service.ts` | 102 | `chargeBanner` | função | 0/3/0/0 | função pura de domínio | módulo puro (12.2) |
| `collectionCharges.service.ts` | 118 | `docTypeFor` | função | 0/1/0/0 | função pura de domínio | módulo puro (12.2) |
| `collectionCharges.service.ts` | 127 | `PIX_EXPIRY_PRESETS` | const | 0/1/0/0 | constante de domínio; o mapper do mesmo arquivo a usa | módulo puro, e o serviço passa a importá-la de lá |
| `collectionCharges.service.ts` | 184 | `toCreateChargeInput` | função | 0/1/0/0 | mapper do input do serviço | fica com o serviço; a ação do hook recebe o formulário e mapeia; a tela deixa de importá-lo |
| `counterparties.service.ts` | 29 | `COUNTERPARTY_TYPES` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `crmReports.service.ts` | 80 | `resetCrmReportTemplatesCache` | função | 0/0/0/1 | apoio de teste | fica |
| `dynamic-table.service.ts` | 107 | `PAGE_SIZE` | const | 0/0/0/0 | interno do serviço | fica |
| `dynamic-table.service.ts` | 108 | `MAX_PAGES` | const | 0/0/0/0 | interno do serviço | fica |
| `fixedAssets.service.ts` | 37 | `FIXED_ASSET_STATUSES` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `fixedAssets.service.ts` | 124 | `percentToBp` | função | 0/3/1/0 | função pura de domínio | módulo puro (12.2) |
| `fixedAssets.service.ts` | 130 | `bpToPercent` | função | 0/2/0/0 | função pura de domínio | módulo puro (12.2) |
| `interview.service.ts` | 19 | `InterviewApiError` | classe | 2/0/0/0 | classe de erro | fica |
| `lalur.service.ts` | 42 | `LALUR_LIVROS` | const | 0/2/0/0 | constante de domínio | módulo puro |
| `lalur.service.ts` | 43 | `LALUR_QUARTERS` | const | 0/4/0/0 | constante de domínio | módulo puro |
| `lalur.service.ts` | 44 | `LALUR_IND_RELACAO` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `lalur.service.ts` | 45 | `LALUR_INDICADORES` | const | 0/1/0/0 | constante de domínio | módulo puro |
| `lalur.service.ts` | 47 | `isPrejuizoIndicador` | guard | 0/1/0/0 | guard de tipo | módulo puro |
| `lalur.service.ts` | 49 | `isParteALivro` | guard | 0/2/0/0 | guard de tipo | módulo puro |
| `lalur.service.ts` | 51 | `LIVRO_TRIBUTO` | objeto | 0/1/0/0 | constante de domínio | módulo puro |
| `location.service.ts` | 4 | `VIACEP_TIMEOUT_MS` | const | 0/0/0/0 | interno do serviço | fica |
| `multipart.ts` | 16 | `multipartBaseUrl` | função | 0/0/0/0 | interno de `lib/services` (outros serviços usam) | fica |
| `multipart.ts` | 20 | `multipartAuthHeaders` | função | 0/0/0/0 | interno de `lib/services` | fica |
| `multipart.ts` | 28 | `multipartParseError` | função | 0/0/0/0 | interno de `lib/services` | fica |
| `packageAcceptances.service.ts` | 48 | `hasValidity` | guard | 1/0/0/0 | guard de tipo (fase 2: só o hook importa) | módulo puro; a tela que precisa estreitar importa de lá |
| `packageAcceptances.service.ts` | 53 | `toAcceptanceInput` | função | 1/0/0/0 | mapper do input do serviço (fase 2: só o hook chama) | fica |
| `paymentAccounts.service.ts` | 28 | `PAYMENT_ACCOUNT_STATUSES` | const | 0/0/0/0 | sem importador por valor | fica |
| `paymentAccounts.service.ts` | 54 | `patchTargets` | função | 0/1/0/0 | função pura de domínio | módulo puro (12.2) |
| `paymentAccounts.service.ts` | 66 | `webhookUrlFor` | função | 0/1/0/0 | função pura de domínio; o valor padrão de um argumento chama `multipartBaseUrl()` | módulo puro (12.2), com a base passada por quem chama; ou fica e o hook entrega a URL pronta |
| `reconcilePending.service.ts` | 26 | `RECONCILE_PENDING_REASON_CODES` | const | 0/1/0/1 | constante de domínio | módulo puro |
| `sales.service.ts` | 24 | `SALE_PAYMENT_METHODS` | const | 1/0/0/0 | constante de domínio (fase 2: o hook a entrega como dado) | módulo puro; o repasse pelo hook acaba |
| `setup.service.ts` | 61 | `SetupApiError` | classe | 1/0/0/0 | classe de erro | fica |
| `simples.service.ts` | 230 | `ehMei` | guard | 0/1/0/1 | guard de tipo | módulo puro |

**Proposta de destino por tipo.**

| Tipo | Quantos | Destino proposto | Espera o F-VH-12? |
|---|---|---|---|
| Constante de domínio que tela ou hook usa | 18 | módulo puro | sim (12.1) |
| Guard de tipo | 4 | módulo puro | sim (12.1) |
| Função pura de domínio que a tela chama | 9 | módulo puro. É um tipo a mais que os três que a opção do dono nomeou (guard, mapper e constante), por isso é escolha própria | sim (12.2) |
| Mapper do input do serviço | 2 | fica com o serviço, como a opção do dono diz; quem o chama é a ação do hook, nunca a tela, e o hook não o reexporta | não |
| Classe de erro | 3 | fica; só hook importa (`instanceof` dentro do hook) | não |
| Interno de `lib/services` | 6 | fica | não |
| Export sem importador por valor | 4 | fica | não |
| Apoio de teste | 1 | fica | não |

São **31 símbolos em 14 arquivos de serviço** a mover; 29 são importados por tela hoje (todos em `features/accounting`) e 2 só por hook (`hasValidity` e `SALE_PAYMENT_METHODS`, da fase 2). Dos 31, só `PIX_EXPIRY_PRESETS` é usado por valor dentro do próprio serviço.

**Onde o módulo puro pode morar, pelas regras que já existem** (lidas no `my-app/.dependency-cruiser.cjs` de `3cca8325f`; grau: verificado pela leitura, não por rodada):

- Em `lib/services/**`: a tela que o importa por valor cai na `U10`. Não serve sem mudar a regra.
- Em `features/**`: o serviço não pode importá-lo (`U2`: `lib/` não importa `features/`). Serve só para símbolo que o serviço não usa.
- Em `lib/`, fora de `lib/services`: serviço, hook e tela podem importar, e a `U10` (depois do `P0-14`) já o impede de importar serviço por valor.

Daí saíram as opções do fork **F-VH-12 (§7)**, que o dono ratificou em 02/12 nas três recomendadas: o lugar é `my-app/lib/domain/<domínio>.ts`, as 9 funções puras vão para o mesmo destino, e mover é o item `PUROS-MOVER` (§6, item 15), antes da fase 3. A coluna "Espera o F-VH-12?" da tabela acima é do estado de antes da resposta.

**Depois do F-VH-12.** Mover os símbolos é item próprio (`PUROS-MOVER`, sem "executa"), descrito no fork. O hook que hoje só repassa guard ou constante deixa de precisar repassar (`useValidityNotice` e `useSalePaymentOptions`, §5.7).

**Teste do item 13.** A tabela traz o comando que a gerou e a contagem bate com ele (47 linhas; 18 + 4 + 9 + 2 + 3 + 6 + 4 + 1 = 47); `hasValidity`, `toAcceptanceInput` e `SALE_PAYMENT_METHODS` estão nela.

**Grau.** As contagens são saída do script (**verificado** que o script deu esses números; **inferido** que o critério separa puro de I/O sem erro: não conferi os 100 exports um a um). Li o corpo dos dois mappers (`toCreateChargeInput` e `toAcceptanceInput`): são mappers do input, sem I/O. O tipo dos outros 45 vem da forma e da assinatura (**inferido**). **Não medido:** se o módulo puro cria ciclo (`U7`) quando importa tipo do serviço e o serviço importa valor dele; se os 4 exports sem importador por valor servem para derivar tipo; os testes de `lib/services/__tests__` que importam os símbolos (8 dos 31 têm teste que os importa) e para onde iriam.

### 5.7 `TIPOS-LINHAS`: o que cada uma das 22 linhas "Forma:" vira com o catálogo (ponta `8b919d7ca`)

Item do F-VH-10, com "executa" de 02/12 (relato, §7). A saída é esta tabela. **Nenhuma linha sai de arquivo por este item:** tirar ou encurtar linha nas fases 1 e 2 é item separado, sem "executa".

**Comando** (lista as linhas; o script está na pasta de notas das sessões, `formas.cjs`):

```bash
node formas.cjs <árvore de 8b919d7ca>/my-app     # 22 linhas "Forma:", todas em features/
```

**Graus.** O texto de cada linha é **verificado** (saída do comando, 22 linhas). O veredito é **inferido**: sai do texto da linha contra a opção ratificada, sem reler o corpo do hook. Onde reli o corpo, digo.

**Os quatro vereditos:**

- **Dispensável:** a linha só declara o que agora é a forma do tipo. O caso mais comum é "sem `saving`, porque a janela é da tela", que o 10.3 (b) tornou regra, e "só ações", que é o tipo ação sem estado do 10.4 (a).
- **Necessária:** declara desvio que a opção ratificada aceita ou nomeia como conhecido.
- **Conhecido por data:** leitura com campo solto criada antes da fase 3. O 10.2 (a) em etapas a deixa como está. O que torna o hook conhecido é a data (existe na ponta `8b919d7ca`), não a linha: hook de leitura mais antigo, com campo solto, nunca teve linha. Se a linha fica como registro do motivo ou sai, **a opção ratificada não diz**; é ponto que o "executa" do item de retirada tem de trazer.
- **Depende do F-VH-12:** a linha fala de guard ou constante de `lib/services`, e o lugar deles só foi ratificado depois (F-VH-12, 02/12: `my-app/lib/domain`); a linha muda quando o `PUROS-MOVER` rodar.

| # | Hook | O que a linha declara | Cláusula | Veredito |
|---|---|---|---|---|
| 1 | `crm/hooks/useCrmReports` | Lista e `listLoading` soltos; ações sem `saving` | 10.2 (a) em etapas; 10.3 (b) | Leitura: conhecido por data. Ações: dispensável |
| 2 | `crm/hooks/useCrmTables` | `tables`, `isLoading`, `error` soltos "como a tela já lia"; sem `reload` | 10.2 (a) em etapas | Conhecido por data |
| 3 | `crm/hooks/useInstalledCrmModules` | Valor direto, sem carga nem erro | 10.2 (a), desvio aceito e nomeado | **Necessária** |
| 4 | `crm/hooks/useLeadActivities` | `addNote` sem `saving`; a janela da tela cobre a recarga | 10.3 (b) | Dispensável |
| 5 | `crm/hooks/useLeadAdvance` | `advancing`; a ação roda o `afterAdvance` da tela | 10.3 (b), conhecido nomeado | **Necessária** (o `afterAdvance`). O nome `advancing` é indicador por ação, dispensável |
| 6 | `crm/hooks/useLeadAttachments` | Escritas sem `saving`; o "ocupado" é por linha | 10.3 (b) | Dispensável |
| 7 | `crm/hooks/useLeadConvert` | Opções soltas e `loadError`; `convert` sem `saving` | 10.2 (a) em etapas; 10.3 (b) | Leitura: conhecido por data. Ação: dispensável |
| 8 | `crm/hooks/useLeadNoShow` | Só a ação, sem `saving` | 10.4 (a); 10.3 (b) | Dispensável |
| 9 | `crm/hooks/useLeadTasks` | Escritas sem `saving`; o "ocupado" é por linha | 10.3 (b) | Dispensável. A leitura dele tem campo solto (corpo lido em parte) e a linha não fala dela |
| 10 | `crm/hooks/useOpportunityAdvance` | `advancing`; a ação roda o `afterAdvance` da tela | 10.3 (b) | **Necessária**, pelo mesmo desvio do #5. A opção ratificada só nomeia o do `useLeadAdvance`; tratar este como conhecido é leitura desta sessão |
| 11 | `crm/hooks/useOpportunityCreate` | Listas e `loadFailed`; `create` sem `saving` | 10.2 (a) em etapas; 10.3 (b) | Leitura: conhecido por data. Ação: dispensável |
| 12 | `crm/hooks/useReportTemplates` | Campos soltos "já era assim"; `pairsNow`, leitura imperativa | 10.2 (a) em etapas; 10.1 (a) | Leitura: conhecido por data. `pairsNow`: **necessária**. Leitura imperativa devolvida por hook de leitura não está no catálogo; neste hook fica como conhecida, e em hook novo é lacuna de spec |
| 13 | `finance/hooks/sales/usePackageAcceptance` | Só ações, sem `saving` | 10.4 (a) | Dispensável. O hook usa por dentro o mapper `toAcceptanceInput` do serviço (corpo relido): o import depende do F-VH-12, a linha não |
| 14 | `finance/hooks/sales/usePackageSaleValidity` | Aceite na união `loading \| ready \| error`; validade solta | 10.2 (a), desvio aceito | **Necessária** (dois recursos independentes). `ready` no lugar de `loaded`: conhecido por data |
| 15 | `finance/hooks/sales/useSaleActions` | Só ações, sem `saving` | 10.4 (a) | Dispensável como está escrita. O hook é conhecido nomeado no 10.4 (a) pela condição 1 (corpo não lido), e a linha não diz isso |
| 16 | `finance/hooks/sales/useSalePaymentOptions` | `paymentMethods` e `balances` soltos; `paymentMethods` é a constante do serviço entregue como dado | 10.2 (a) em etapas; F-VH-12 | Leitura: conhecido por data. Constante: **depende do F-VH-12** |
| 17 | `finance/hooks/sales/useValidityNotice` | `ready` leva `active`, estreitado pelo guard do serviço | F-VH-12; 10.2 (a) em etapas | **Depende do F-VH-12** (`hasValidity`). O discriminante dele é `status`, não `state` (corpo relido): conhecido por data |
| 18 | `dashboard/hooks/useCepLookup` | Ação que devolve a Promise, sem a união | 10.4 (a) | Dispensável como está escrita. O hook é conhecido nomeado no 10.4 (a) pela condição 1, e a linha não diz isso |
| 19 | `dashboard/hooks/useDashboardSidebar` | Campos soltos "é como a tela já os lia"; `deleteSystem` sem `saving` | 10.2 (a) em etapas; 10.3 (b) | Leitura: conhecido por data. Ação: dispensável |
| 20 | `dashboard/hooks/useRecordActions` | Só ações, com a mesma assinatura do serviço | 10.4 (a), conhecido nomeado | **Necessária**: "mesma assinatura do serviço" é a falha na condição 1 |
| 21 | `dashboard/hooks/useRelatedTableData` | Só `fetchRelated`, leitura imperativa, função estável | 10.4 (a) | Dispensável |
| 22 | `dashboard/hooks/useTableData` | Campos soltos e `refetch` no lugar de `reload`; "só mudou de arquivo" | 10.2 (a) em etapas | Conhecido por data |

Os caminhos da coluna "Hook" são relativos a `my-app/features/`; `finance/` é `dashboard/category-views/finance/`.

**Contagem por linha inteira** (soma 22):

- **8 saem inteiras:** #4, #6, #8, #9, #13, #15, #18, #21.
- **6 continuam necessárias:** #3, #5, #10, #12, #14, #20.
- **6 são só "conhecido por data"**, com no máximo uma cláusula dispensável junto: #1, #2, #7, #11, #19, #22. O destino delas é o ponto aberto acima.
- **2 dependem do F-VH-12:** #16, #17.

**O que a tabela não cobre:**

- Os três hooks conhecidos pela condição 1 do 10.4 (a) que têm linha (#15, #18, #20): só a do #20 diz o motivo. Se a linha do #15 e a do #18 saem ou passam a dizer "falha na condição 1", é do mesmo item de retirada.
- Os hooks sem linha "Forma:". Os de leitura com campo solto que já existiam antes das fases 1 e 2 são conhecidos por data e não estão listados por nome: a classificação dos 95 hooks é por traço mecânico (**inferida**, §7), e não reli os corpos.
- O `#1478` não muda por este item.

### 5.8 `TIPOS-PASTA`: a medida da regra por pasta no `depcruise` (pontas `3cca8325f` e `8b919d7ca`)

Item do F-VH-10, 10.5 (b). O "executa" de 02/12 (relato, §7) cobre só esta parte: medir antes de fixar a regra. **Nenhum arquivo do repositório mudou.** A configuração da medida mora fora dele (pasta de notas das sessões, `depcruise-tipos-pasta.cjs`) e está inteira abaixo.

**O que a variante muda na `U10`.** Em `features/` e `pages/`, só fica isento o `use*.ts(x)` que está dentro de uma pasta `hooks/`. Em `lib/` a isenção segue pelo nome do arquivo, em qualquer pasta, como o F-VH-9 9.2 (b) ratificou. O resto da regra é o do `.dependency-cruiser.cjs` do repositório.

```js
// depcruise-tipos-pasta.cjs — não é a regra: é a conta.
const base = require(process.env.REPO_CFG);   // o .dependency-cruiser.cjs do repositório
const TEST = '(__tests__|\\.test\\.tsx?$|vitest\\.setup)';
const SSR_LOADER = '^features/[^/]+/ssr/[^/]+\\.ssr\\.ts$';
const CONTEXT_PROVIDER = '^lib/context/[^/]+Context\\.tsx$';
const U = 'use[A-Z][^/]*\\.tsx?$';
const HOOK_EM_LIB = ['^lib/' + U, '^lib/.+/' + U];
const HOOK_EM_PASTA_HOOKS = ['^(features|pages)/.+/hooks/' + U, '^(features|pages)/.+/hooks/.+/' + U];
const modo = process.env.MODO || 'estreita';
const forbidden = base.forbidden.map((r) => {
  if (r.name !== 'U10-view-via-hook') return r;
  return { ...r, from: { path: '^(pages|features|lib)/', pathNot: [TEST, ...HOOK_EM_LIB, ...HOOK_EM_PASTA_HOOKS, SSR_LOADER, '^lib/services/', CONTEXT_PROVIDER] } };
});
// Segunda conta: hook debaixo de components/ que importa serviço por valor.
forbidden.push({
  name: 'MEDIDA-hook-debaixo-de-components',
  severity: 'error',
  from: { path: ['^(features|pages)/.+/components/' + U, '^(features|pages)/.+/components/.+/' + U], pathNot: [TEST] },
  to: { path: '^lib/services/', dependencyTypesNot: ['type-only'] },
});
module.exports = { ...base, forbidden: modo === 'estreita' ? forbidden : base.forbidden };
```

**Comando** (de dentro de `my-app`, na árvore de cada ponta; `$DC` é o `bin/dependency-cruiser.mjs` do depósito de dependências):

```bash
export REPO_CFG="$(pwd)/.dependency-cruiser.cjs"
node "$DC" pages features components lib types --config <pasta de notas>/depcruise-tipos-pasta.cjs \
  --ignore-known .dependency-cruiser-known-violations.json --output-type err      # a variante
MODO=repo node "$DC" …                                                             # controle: a regra de hoje
```

**Resultado (verificado, saída do `depcruise` real):**

| Ponta | Módulos e dependências | Baseline da `U10` | Controle (regra de hoje) | Variante: violações novas da `U10` | Hook debaixo de `components/` com serviço |
|---|---|---|---|---|---|
| `3cca8325f` (#1474) | 977 e 2889 | 165 | 0 | **3** | 0 |
| `8b919d7ca` (#1478, fase 2) | 1039 e 3567 | 121 | 0 | **3** | 0 |

As 3 arestas são as mesmas nas duas pontas, e saem de dois arquivos:

- `features/accounting/governance/useGovernedSave.ts` → `lib/services/policyVersions.service.ts`
- `features/accounting/governance/useActiveAssignment.ts` → `lib/services/accountingContacts.service.ts`
- `features/accounting/governance/useActiveAssignment.ts` → `lib/services/accountantAssignments.service.ts`

**O que a medida confirma e o que corrige.** Confirma a contagem inferida do 10.5: fora de `hooks/`, em `features/` e `pages/`, só os dois hooks de `accounting/governance` importam serviço. Corrige o número: são **3 arestas**, não 2 (o baseline conta aresta, não arquivo). O controle em 0 nas duas pontas mostra que as 3 vêm da variante, e não de aresta que já estivesse fora do baseline.

**Três pontos para quem escrever a regra:**

1. **`components/`.** O texto ratificado isenta a pasta `hooks/` "que não esteja debaixo de `components/`". A variante isenta também `components/**/hooks/`, porque a isenção da `U10` é uma lista em `pathNot` e não aceita "exceto". A segunda conta cobre a diferença e dá 0: hoje as duas formas contam o mesmo. A regra final precisa fechar isso; uma regra irmã no molde da segunda conta é um caminho, e entra sem baseline (0 violações).
2. **Forma da regex.** O `depcruise` recusa quantificador aninhado. A isenção por pasta sai como lista de padrões simples (dois por caso), como acima.
3. **`pages/hooks/`.** O padrão pede pelo menos uma pasta entre `pages/` e `hooks/`. `pages/` não tem hook (F-VH-7 (a)), então a conta não muda; a regra final decide se cobre `pages/hooks/use*.ts`.

**Consequência: a trava do F-VH-4.** `scripts/baseline-so-encolhe.mjs` compara a contagem de entradas da `U10` no baseline com a da base do PR e reprova quando cresce (linhas 62 a 71; lido; desde 20/12/2026 conta cada regra dos dois baselines, ADR-ARCH-BOUNDARIES §3.1, e a resolução do F-VH-11 vale igual). A opção ratificada do 10.5 (b) diz que os hooks fora de `hooks/` "entram no baseline como conhecidos". Com a regra escrita como emenda da `U10`, são 3 entradas a mais, e o PR que só traz a regra reprova na trava. A opção ratificada não diz como isso se resolve: é o fork **F-VH-11** (§7), ratificado em 02/12 na opção (a): o PR da regra move os dois hooks, e nada entra no baseline. O 10.5 já tinha marcado o ponto como "não conferi, e é ponto do 'executa'".

**Não medido:**

- A variante com os dois hooks já movidos para uma pasta `hooks/` (opção (a) do F-VH-11). Que ela dê 0 é **inferido**: as 3 arestas saem só desses dois arquivos.
- A `main` depois de outros merges, e a branch da fase 1 sozinha (`4d20af536`); a ponta da fase 2 a contém.
- O teste da regra, no molde do `P0-14`: não existe, porque a regra não foi escrita.
- Outras regras do `depcruise` depois de mover arquivo (`U7`, ciclo): não rodei.

## 6. Checklist numerado (cada item testável sozinho)

**PR-0 (contrato; base `main`)**

1. `P0-1` Contrato §3 com o texto do §2.1, nas variantes ratificadas em F-VH-1 e F-VH-2. Teste: `skill-audit.mjs run` → 0 findings.
2. `P0-2` Regra `U10-view-via-hook` em `my-app/.dependency-cruiser.cjs` (§3.1) e comentário da `U1` corrigido. Teste: `npx depcruise … --output-type err | grep -c U10-view-via-hook` devolve o N do §1.3.
3. `P0-3` Baseline regenerado; o diff só acrescenta entradas `U10`. Teste: `git diff --numstat` do arquivo com 0 remoções; `grep -c` das outras regras igual a antes (`U2` 1, `U3` 18, `U7` 4).
4. `P0-4` Prova de que morde (§3.3, passos 1 a 3, e o 4 se F-VH-2 b), saída colada na emenda.
5. `P0-5` `ADR-ARCH-BOUNDARIES.md`: linha `U10` no §2 e emenda datada com baseline antes/depois.
6. `P0-6` Mensagens da `R2`/`R2b` em `eslint.gate.config.mjs` e as duas linhas do `GENERATION_CONTRACTS.md`. Teste: `npm run lint:gate` sem diferença de contagem.
7. `P0-7` Gate rápido novo em `my-app/CLAUDE.md`.
8. `P0-8` Se o #1468 estiver na `main`: `skills-archive/README.md` e `GENERATION_RULES_FRONTEND.md` (§2.2). Senão, o item fica registrado no corpo do PR-0 como pendente do #1468.
   - **Estado em 02/12/2026 (verificado, `gh pr view`):** o PR-0 (#1474) entrou na `main` às 18:52:50Z **sem** este item, 21 segundos depois do #1468 (18:52:29Z). A condição passou a valer: o item está devido, em PR próprio, direto na `main`. O que cada arquivo tem hoje, o que o item muda em cada um e o primeiro comando estão no §12.1, item 3. Resumo: o `README.md` tem a frase e os dois IDs (linhas 23 a 27) e muda; o `GENERATION_RULES_FRONTEND.md` não tem nem a frase nem os IDs. **O item esperava o fork F-VH-13 (§7):** o texto literal da FEPAGE-001 pede mais do que o Contrato §3 (página como casca de rota, sem hook definido nela), e o item não dizia o que fazer com essa parte. **O fork foi ratificado em 02/12 na opção (a)** (dono, chat desta sessão: "Ratifico as recomendadas nos três forks"): o item muda só o `README.md`, e pode começar.
9. `P0-9` `npm run check:arch` verde no CI do PR-0.
10. `P0-10` (F-VH-4 a) Trava do "só encolhe": `scripts/baseline-so-encolhe.mjs` compara a contagem da `U10` no baseline do PR com a da base; cresceu, falha; base ilegível em PR, falha; a base ainda sem a regra no `.dependency-cruiser.cjs` (o próprio PR-0), dispensa. Teste: `node --test scripts/baseline-so-encolhe.test.mjs`, com o caso que reprova. (Escrito para a `U10`; desde 20/12/2026 vale para toda regra dos dois baselines, ADR-ARCH-BOUNDARIES §3.1.)
11. `P0-11` (F-VH-4 a) Passo no job `frontend` do `ci.yml`, logo depois do `check:arch`, em `pull_request` e `merge_group`. Teste: o passo roda no CI do PR-0 e imprime a dispensa.
12. `P0-12` (F-VH-4 a) Exceção ao CLAUDE.md §⛔ registrada: linha "Idem (dono, 2026-12-01, F-VH-4…)" no `CLAUDE.md` da raiz e no §4 do `ADR-ARCH-BOUNDARIES.md`.
13. `P0-13` (F-VH-8, emenda de 02/12/2026) Carregador de servidor no PR-0: Contrato §3 (a linha do `getServerSideProps` e a lista "Pode"), `SSR_LOADER` no `pathNot` da `U10`, regra `U11-ssr-loader-so-da-pagina`, linha `U11` e emenda 2026-12-02 no `ADR-ARCH-BOUNDARIES.md`, a frase do `getServerSideProps` em `GENERATION_CONTRACTS.md` e em `my-app/CLAUDE.md`. Baseline não muda. Teste: plantios, um por caso (carregador com serviço passa; página, outro carregador e teste importando o carregador passam; hook, componente, `lib/` e `components/` importando falham com `U11`; arquivo com o sufixo fora da pasta, na pasta sem o sufixo, em subpasta, em `pages/` ou `.tsx` importando serviço falha com `U10`). **Estado em 02/12:** escrito no #1474 (commit `91c7a72e8`); o F-VH-8 foi ratificado no mesmo dia e o `c336ea80e` tirou do Contrato e do ADR a marca de pendência e o `ce462f47e` tirou do Contrato o "ou o contexto inteiro" (entrada da opção (b) do 8.3, recusada), sem mudar regra, regex nem baseline.
14. `P0-14` (F-VH-9, ratificado em 02/12/2026) A `U10` cobra `lib/` fora de `lib/services`, com o provedor de contexto isento. **Estado em 02/12: escrito** (dono, chat: "Executa o P0-14"; commit `3cca8325f` no #1474; as nove provas e o `skill-audit` passaram na máquina da sessão; o CI do commit não tinha sido visto quando esta linha foi escrita; a integração avançou até `3cca8325f` por push direto, aceito). O que o item pedia: No #1474, em um commit por cima de `ce462f47e` (sem amend), com tudo do §5.5: regra e `comment` em `my-app/.dependency-cruiser.cjs`, baseline (uma entrada a mais, nenhuma a menos), Contrato §3, gate 9 do `my-app/CLAUDE.md`, linha `U10` e emenda 2026-12-02 (F-VH-9) no `ADR-ARCH-BOUNDARIES.md`. No corpo do #1474, a contagem passa de 164 para 165 e sai a frase de que nada foi escrito. Teste: as nove provas do §5.5; `skill-audit.mjs run` → 0 findings (o item toca `.claude/skills/**`); no CI do #1474 o passo da trava imprime a dispensa, porque a base (`main`) ainda não tem a regra.
    - **Arquivos que não mudam (conferido em 02/12, grep em `ce462f47e`):** o `CLAUDE.md` da raiz, o `docs/claude-skills/GENERATION_CONTRACTS.md` (linhas 84 e 90) e o `my-app/eslint.gate.config.mjs` não dizem que `lib/**` pode chamar serviço. A frase mora só no Contrato §3, no gate 9 do `my-app/CLAUDE.md` e na linha `U10` do ADR, os três já no §5.5.
    - **Antes de começar:** `gh pr view 1474 --json state,mergedAt`. Se o #1474 já estiver mergeado, o item não roda: o 9.3 (a) deixou de ser possível e a escolha entre (b) e (c) volta ao dono.
    - **Depois do push:** a `integration/view-via-hook-borda` avança por fast-forward até a mesma ponta do #1474, por push direto (hoje ela é `ce462f47e`, a ponta do #1474; verificado). Não por PR contra ela: a base já tem a `U10` com 164, e a trava reprovaria os 165. Se a proteção da branch recusar o push, o item para aí e vira pergunta. O #1475 traz a base por merge (sem rebase) e o baseline dele ganha a mesma entrada; a contagem dele continua abaixo da base. Conferido em 02/12: a ponta do #1475 (`7d8c9b883`) não mexe em `my-app/lib` (`git diff --name-status ce462f47e` vazio nesse caminho), então as arestas de origem em `lib/` são as mesmas duas da medida.

**Fases 1 a 7 (duas branches em sequência, F-VH-6 b: `integration/view-via-hook-borda` e depois `integration/view-via-hook-accounting`; sem "executa" ainda)**

10. `F1-1..F1-15` (corrigido em 02/12; dizia `F1-13`), `F2-1..F2-23` mais `F2-FETCH` (corrigido em 02/12; dizia `F2-26`), `F3-1..F3-19`, `F4-1..F4-14`, `F5-1..F5-14`, `F6-1..F6-16`, `F7-1..F7-19`: um item por arquivo da fase, na ordem da lista do §4.2 (em `pages`, a ordem do §1.2). Cada item: a tela não importa mais `lib/services`, as arestas dela saíram do baseline, o teste da tela passa. Teste do item: `npx depcruise <arquivo> --config .dependency-cruiser.cjs --output-type err` sem `U10` e `npx vitest run <pasta do arquivo>`.
    - **Fase 1, numeração:** o recorte do baseline do PR-0 tem 15 arquivos, não 13; os itens são `F1-1..F1-15`, na ordem que o #1475 lista.
    - **Fase 2, numeração (nota de 02/12/2026):** o §7 diz de onde sai o recorte ("O recorte exato de cada fase sai do baseline no primeiro commit da branch de fase"). Esta sessão mediu na ponta da fase 1 (`4d20af536`), que a branch da fase 2 trouxe por merge (`b4a62094e`), e não no primeiro commit dela: 28 entradas `U10` com origem em `features/crm` ou `features/dashboard`, em 23 arquivos, não os 26 da tabela do §4.2, que é do alcance literal. Os itens são `F2-1..F2-23`, na ordem que o #1478 lista, mais o `F2-FETCH`. Conferido em 02/12 (grau: verificado): o baseline tem 150 entradas `U10` em `4d20af536` e 121 na ponta do #1478 (`8b919d7ca`), nenhuma delas de `features/crm` ou `features/dashboard`; 150 − 121 = 29 = 28 + 1 (a aresta de `lib/dynamicTableFetch.ts`, do `F2-FETCH`). Os títulos dos commits do #1478 trazem exatamente esses 24 ids.
    - **Fase 2, export puro de `lib/services` repassado por hook (registro de 02/12/2026; contenção).** O Contrato §3 deixa o hook importar `lib/services` e barra a tela. Guard, mapper e constante que não fazem I/O moram hoje em arquivo de serviço, e a tela só chega neles por um hook. A fase 2 fez assim com três símbolos (verificado em `8b919d7ca`): `hasValidity` e `toAcceptanceInput` (`my-app/lib/services/packageAcceptances.service.ts:48` e `:53`) e `SALE_PAYMENT_METHODS` (`my-app/lib/services/sales.service.ts:24`), importados pelos hooks `usePackageAcceptance.ts`, `useValidityNotice.ts` e `useSalePaymentOptions.ts` de `features/dashboard/category-views/finance/hooks/sales/`. O padrão fica como contenção, não como destino: o destino sai do item 13.
        - **Origem do registro.** A sessão que fala com o dono ("Luminaris skills audit") relatou que, em 02/12/2026, o dono colou no chat dela as quatro "Lacunas de spec" do corpo do #1478 com a frase "Aborda aqui", e que ela perguntou por questionário. Pergunta, como relatada: "Ponto 1. O Contrato §3 já deixa o hook importar lib/services e barra a tela (verificado na linha 208-209 do PR-0), então "o hook importa e repassa" é a única leitura que passa no gate sem mover código. O que sobra: guard, mapper e constante puros moram em arquivo de serviço (contagem aproximada: 24 exports em 12 arquivos, teto por regex), e a tela só chega neles por um hook. O que fazer com esses exports puros?" Resposta do dono, pelo rótulo da opção: **"Repassa agora + item de inventário (Recomendado)"**. Texto da opção: "Estrutural em etapas. O BRIEF ratifica o padrão da fase 2 como contenção e ganha um item: inventariar os exports puros de lib/services e decidir o destino por tipo (mapper do input fica com o serviço; guard e constante que a tela usa vão para módulo puro). Onde esse módulo mora: não avaliado, o planejamento propõe."
        - **Grau.** A pergunta, o rótulo e o texto da opção são relato de outra sessão; esta sessão não leu o chat do dono. "24 exports em 12 arquivos" é conta da outra sessão, teto por regex (**inferido**); desta sessão são só os três símbolos e os três hooks acima (**verificado**). A resposta não traz "executa".
    - **`F1-4` (`pages/dashboard/index.tsx`), depende do `P0-13` na base da fase (o F-VH-8 foi ratificado em 02/12).** Cria o carregador `features/dashboard/ssr/dashboardTables.ssr.ts` do §5.4; o `getServerSideProps` passa a chamá-lo e a mapear o desfecho; as três chamadas de cliente a `getTables()` vão para hook em `features/dashboard/hooks/`; a página deixa de importar `lib/services` por valor e a entrada dela sai do baseline (150 → 149). **Estado em 02/12:** o `3a5b63f3f` do #1475 já tirou a aresta (149) e já criou o hook, mas com o carregador em `my-app/lib/dashboardTablesSsr.ts`; falta levar o carregador para a forma do §5.4 e apagar o de `lib/`, em commit novo por cima (sem amend), com o baseline parado em 149. Nenhuma rota, redirecionamento, `props` ou texto muda; os logs mantêm o texto e um muda de posição (§5.4). Teste do item: os dois comandos acima; teste de unidade do carregador com um caso por desfecho do §5.4 (`no-token`, `unauthorized` com 401 e com 403, `error`, `empty`, `ok`, e o erro sem `status` relançado); conferência em build de produção dos ramos que dá para provocar: sem cookie → login, cookie inválido → login e cookie apagado, conta sem tabelas → setup, conta com tabelas → dashboard.
    - **`F2-FETCH` (F-VH-9, 9.4 (a), ratificado em 02/12/2026; fase 2; o "executa" é o que a sessão da fase 1 relatou do chat dela, não conferido por esta sessão).** Supõe o `P0-14` na base da fase; sem ele a aresta de `lib/` não está no baseline e o item não tira nada de lá. Desde 02/12 a base tem o `P0-14` (`integration/view-via-hook-borda` em `3cca8325f`); a branch da fase traz essa ponta por merge, sem rebase. `fetchAllRows`, o tipo `DynamicRow` e as constantes `PAGE_SIZE` e `MAX_PAGES` saem de `my-app/lib/dynamicTableFetch.ts` e vão para `my-app/lib/services/dynamic-table.service.ts`, como exports avulsos, com a mesma assinatura (`fetchAllRows(tableId)`) e sem mudança de comportamento; não viram método do objeto `DynamicTableService`. `lib/dynamicTableFetch.ts` é apagado. `features/crm/lib/crmFetch.ts`, que só reexporta, é apagado: os 6 hooks que o importam (`useActorNames`, `useCrmData`, `useCrmTable`, `useLeadActivities`, `useLeadTasks`, `useOwnerFilter`) e o `features/dashboard/components/shared/dynamic-tables.client.ts` passam a importar do serviço. O `features/crm/components/OpportunityCreateModal.tsx` deixa de importar o `crmFetch.ts`: se o item por arquivo dele já passou, ele recebe por hook; se não, importa do serviço pela aresta que já está no baseline (`OpportunityCreateModal.tsx` → `dynamic-table.service.ts`), e o item dele a tira depois.
        - **Baseline do item:** sai a aresta `lib/dynamicTableFetch.ts` → `lib/services/dynamic-table.service.ts` e nenhuma entra. O `dynamic-tables.client.ts` e o modal já têm aresta para esse arquivo (verificado no baseline de `ce462f47e`).
        - **Testes que mudam (os quatro que citam os módulos):** `features/crm/lib/__tests__/crmFetch.test.ts` vai para `my-app/lib/services/__tests__/dynamic-table.fetchAllRows.test.ts`, com os mesmos 4 casos; ele hoje faz `vi.mock` do módulo inteiro do serviço, e como a função passa a morar nesse módulo, troca por `vi.spyOn(DynamicTableService, 'getTableData')`. `features/crm/components/__tests__/OpportunityCreateModal.brd.test.tsx` e `features/crm/hooks/__tests__/schemaEnvelope.test.tsx` fazem `vi.mock('../../lib/crmFetch')` e já fazem também `vi.mock` do módulo do serviço (verificado por grep em 02/12): o `fetchAllRows` mockado passa a ser declarado na fábrica desse mock, e o `vi.mock` do `crmFetch` sai. `lib/__tests__/swallowedLoadFailures.test.tsx` importa do serviço. Nenhum caso de teste é apagado.
        - **Outros testes que podem mudar (medido em 02/12, depois da ratificação; o texto do fork não trazia esta conta):** 38 arquivos de teste de `my-app` fazem `vi.mock` do módulo `dynamic-table.service` (verificado: `git grep -lE "vi\.(mock|doMock)\([^)]*dynamic-table\.service" -- my-app`). Deles, 15 alcançam `lib/dynamicTableFetch.ts` pelo grafo de imports sem atravessar módulo que o próprio teste substitui, e o `OpportunityCreateModal.brd.test.tsx` é o 16º (mocka o `crmFetch`, o que corta o caminho). Dos 16, quatro são os de cima; os outros 12 são `__tests__/dashboard/devSeedFailure.test.tsx`, `__tests__/dashboard/loadError.test.tsx`, `features/crm/__tests__/meetingCapture.test.tsx`, `features/crm/components/__tests__/crmSilentFailures.test.tsx`, `features/crm/hooks/__tests__/useReportSources.test.ts`, `features/dashboard/category-views/finance/components/analytics/dashboard/__tests__/KpiDrillDownDrawer.relations.test.tsx`, `features/dashboard/category-views/kanban/__tests__/InternalKanbanView.dropAreaVazia.test.tsx`, `features/dashboard/category-views/kanban/__tests__/InternalKanbanView.vaoMesmaColuna.test.tsx`, `features/dashboard/category-views/kanban/components/__tests__/KanbanCardDetailModal.achados.test.tsx`, `features/dashboard/category-views/kanban/components/__tests__/KanbanCardDetailModal.descricaoVazia.test.tsx`, `features/dashboard/category-views/kanban/components/__tests__/KanbanCardDetailModal.rotulosCampo.test.tsx` e `lib/hooks/__tests__/queryAndStorageCast.test.tsx`. Por que podem quebrar: hoje o `fetchAllRows` real roda sobre o `getTableData` mockado; com a função dentro do módulo mockado, a fábrica do teste deixa de exportá-la, e manter o módulo real com `importActual` não resolve, porque a função real chama o `DynamicTableService` real. O teste que quebrar troca o mock do módulo por `vi.spyOn(DynamicTableService, …)` no objeto real, ou declara `fetchAllRows` na fábrica. **Não medido:** quantos dos 12 chegam a chamar a função em execução. O alcance é pelo grafo (`depcruise` com os testes, corte nos `vi.mock` de cada arquivo); 12 é teto, grau **inferido**. Um teste que monte o caminho por `vi.doMock` com caminho calculado escapa dessa conta.
        - **Teste do item:** `npm run check:arch` verde; `grep -rn "dynamicTableFetch\|crmFetch" my-app --include=*.ts --include=*.tsx` (fora de `node_modules`) sem resultado; `npx vitest run` nos 16 arquivos de teste (os quatro e os 12 da lista), um conjunto por pasta; `npx tsc --noEmit` em `my-app`. A lista dos 12 é por grafo: a prova de que nenhum outro teste quebrou é a suíte do CI do PR da fase.
        - **Citações em doc e skill que ficam mortas (nota de 02/12/2026, achada ao executar o `P0-14`; o item acima não trazia esta conta).** O item apaga dois arquivos que o Contrato e três skills geradoras citam como referência de paginação (verificado: `git grep -n "crmFetch\|dynamicTableFetch" -- .claude docs` em `3cca8325f`): `.claude/skills/_ARCHITECTURE-CONTRACT.md` (§3, linha "Paginação ao ler DynamicTable"), `.claude/skills/frontend-hook-generator/SKILL.md` (linhas 42, 49 e 76; a 42 lista o caminho do arquivo como referência), `.claude/skills/frontend-widget-generator/SKILL.md` (linha 67) e `.claude/skills/frontend-api-service-generator/SKILL.md` (linha 100). A mesma mudança que apaga os arquivos reaponta essas citações para `my-app/lib/services/dynamic-table.service.ts` (`fetchAllRows`); é troca de caminho, nenhuma regra muda de texto. Teste: `node .claude/skills/skill-audit/skill-audit.mjs run` → 0 findings (gate de quem toca `.claude/skills/**`; que ele acuse o caminho apagado é **inferido** de ele conferir se a referência existe, não rodei com o arquivo apagado). Ficam como estão, por serem registro histórico: `.claude/skills/skill-audit/REPORT.md`, `.claude/skills/skill-audit/reports/**`, `docs/claude-skills/SKILL_AUDIT_REPORT.md`, `docs/RELATORIO-CONSOLIDADO.html`, `docs/crm/**`, `docs/estruturas-implicitas/**` e a emenda de 02/12 do `ADR-ARCH-BOUNDARIES.md`, que descreve o estado daquele dia. O diff da fase passa a tocar o Contrato, que foi um dos motivos de o `scripts/classe-risco.mjs` dar vermelho no #1474; a classe do PR da fase se mede com o script, não aqui.
        - **Baseline à mão (nota de 02/12/2026):** a entrada sai por edição do arquivo, no formato commitado, não por `npm run check:arch:baseline` (motivo e medida na nota de execução do §5.5).
11. `Fn-FIM` (um por fase): os critérios do §4.4.
12. `F7-FECHA`: baseline com 0 entradas `U10`, emenda final do ADR, frase de transição fora do Contrato.

**Itens registrados em 02/12/2026, depois da fase 2 (sem "executa"; os ids `INV-PUROS` e `BORDA-FINSVC` são nomes desta sessão)**

As duas respostas abaixo chegaram por relato da sessão "Luminaris skills audit" (origem no item 10, nota "Fase 2, export puro"); esta sessão não leu o chat do dono. Nenhuma das duas trazia "executa". **Atualização de 02/12, mais tarde:** os dois itens receberam "executa" pelo questionário da mesma sessão (relato; bloco de ratificação do F-VH-10, §7).

13. `INV-PUROS` — inventário dos exports puros de `lib/services` e proposta de destino por tipo. É item de planejamento: a saída é uma tabela neste BRIEF e, se couber, um fork; nenhum arquivo de código muda.
    - **O que faz:** lista todo export por valor de `my-app/lib/services/**` que não faz I/O (não chama o `api-client` nem `fetch`, direto ou por outra função do arquivo), com arquivo, linha, tipo (guard de tipo, mapper do input do serviço, constante, outro) e quem importa fora de `lib/services` (hook, tela, teste). Para cada tipo, propõe o destino segundo a opção que o dono escolheu: mapper do input fica com o serviço; guard e constante que a tela usa vão para módulo puro.
    - **O que fica para o dono:** onde o módulo puro mora. A opção diz "não avaliado, o planejamento propõe": a proposta sai deste item, com os caminhos possíveis e uma recomendada, e só vale depois de ratificada. Este BRIEF não escolhe o lugar agora e não abre fork antes do inventário.
    - **Depois da ratificação:** mover os símbolos é outro item, com "executa" próprio; o hook que hoje só repassa guard ou constante deixa de ser necessário para a tela que importar do módulo puro. Se a tela pode importar o módulo puro sem ajuste na `U10` depende de onde ele morar e do que ele importar: confere-se no inventário, não se supõe aqui.
    - **Feito em 02/12 (com o "executa" do mesmo dia):** a tabela, o comando, o critério e a proposta por tipo estão no **§5.6**: 47 exports puros em 21 arquivos, 31 a mover. O lugar do módulo puro virou o fork **F-VH-12 (§7)**, ratificado em 02/12 nas três recomendadas; mover é o item 15 (`PUROS-MOVER`).
    - **Não medido por esta sessão (texto de antes do inventário):** a contagem. "24 exports em 12 arquivos" é teto por regex da outra sessão (**inferido**).
    - **Teste do item:** a tabela traz o comando que a gerou, e a contagem bate com ele; os três símbolos da fase 2 (`hasValidity`, `toAcceptanceInput`, `SALE_PAYMENT_METHODS`) aparecem nela.
    - **Ligação com os tipos de hook (fork F-VH-10, §7, ratificado em 02/12):** sobre a regra da linha "Forma:" o dono não escolheu opção e respondeu, pelo mesmo relato: "Precisamos decidir melhor o que os hooks fazem, pra que fazem e qual a caracteristica em cada local, não?". O hook que só repassa guard ou constante é um dos casos que essa definição tem de cobrir: é a escolha 10.4 do F-VH-10, cuja condição 3 manda guard, mapper e constante para o destino que este inventário propuser. O 10.4 (a) foi ratificado em 02/12: a condição 3 vale, e o destino continua saindo deste inventário.
14. `BORDA-FINSVC` — `features/dashboard/category-views/finance/services/FinanceService.ts` separado por assunto, e a pasta `services/` some. Commit próprio na `integration/view-via-hook-borda`, depois de o #1478 estar nela; **não entra no #1478**.
    - **Origem.** Pergunta, como relatada: "Ponto 3. Depois da fase 2, finance/services/FinanceService.ts só tem 4 funções puras (toSaleItemPayload e 3 montadores de URL de analytics), é o único arquivo da pasta services/, tem 4 hooks e 1 teste como importadores e nenhuma entrada no baseline (verificado). Mexer nele é item novo do BRIEF, então preciso da sua frase. O #1478 não tem mais rodada de revisor, por isso nenhuma opção entra nele. O que fazer?" Resposta do dono, pelo rótulo da opção: **"Separar por assunto, commit próprio (Recomendado)"**. Texto da opção: "Estrutural. Item novo no BRIEF, em commit próprio na integração depois do #1478: o mapper de venda e os montadores de URL vão cada um para o seu módulo em finance/utils/ (a pasta já existe), e a pasta services/ some. Nomes dos arquivos: o planejamento define."
    - **Estado medido (ponta do #1478, `8b919d7ca`; grau: verificado).** O arquivo tem 51 linhas e quatro exports: `toSaleItemPayload(saleId, item)` (linha 13), `chartDataUrl` (30), `discoverKpisUrl(tableId, datePreset)` (43) e `drillDownUrl(queryParams)` (49). Importa o tipo de `finance/types/sales.types` e `lineQuantity` de `../utils/packageSale`; não importa `lib/services`. O baseline não cita o arquivo. Importadores: os hooks `hooks/analytics/useAnalyticsData.ts` (`chartDataUrl`, `discoverKpisUrl`), `hooks/analytics/useDrillDownData.ts` (`drillDownUrl`), `hooks/analytics/useWidgetAnalyticsData.ts` (`chartDataUrl`) e `hooks/sales/useSaleActions.ts` (`toSaleItemPayload`), e dois testes, não um: `services/__tests__/FinanceService.payload.test.ts` e `components/sales/__tests__/SaleItemsManager.serviceQuantity.test.tsx`. Nenhum teste faz `vi.mock` do módulo: `git grep -n "FinanceService" 8b919d7ca -- 'my-app/**/*.ts' 'my-app/**/*.tsx'` devolve só essas seis linhas de `import`. `finance/utils/` já existe, com `packageSale.ts` e um `index.ts` que reexporta cinco módulos (o `packageSale` não está entre eles).
    - **O que faz (nomes de arquivo definidos por esta sessão, como a opção pede):** `toSaleItemPayload` vai para `finance/utils/saleItemPayload.ts`; `chartDataUrl`, `discoverKpisUrl` e `drillDownUrl` vão para `finance/utils/analyticsUrls.ts`. Mesmas assinaturas, mesmo corpo, nenhuma mudança de comportamento. Os quatro hooks e o teste do `SaleItemsManager` passam a importar pelo caminho do arquivo novo, não pelo `utils/index.ts` (o barrel não ganha export). `services/__tests__/FinanceService.payload.test.ts` vai para `utils/__tests__/saleItemPayload.test.ts` com os mesmos casos. `services/FinanceService.ts` e a pasta `services/` são apagados. Nenhum caso de teste é apagado; os montadores de URL não têm teste próprio hoje e o item não cria (não foi pedido).
    - **Baseline:** não muda (nenhuma entrada cita o arquivo, e os módulos novos não importam `lib/services`).
    - **Citações a reapontar na mesma mudança (medido em `8b919d7ca`, `git grep -n "FinanceService"` fora de código):** `my-app/features/dashboard/category-views/finance/README.md` (linhas 20, 36, 92, 237 e 242), `my-app/features/dashboard/category-views/finance/SHARED.md` (linhas 17, 28, 37, 87, 315, 329 e 407) e `my-app/features/dashboard/category-views/planning/README.md` (linha 323). São docs vivos da pasta: passam a citar os dois arquivos de `utils/`. Ficam como estão, por serem registro histórico: `docs/accounting/**` (briefs, runbooks e handoff), `docs/adr/ADR-ANALYTICS-DEFS-write-unblock.md`, `docs/operating-manual/GAP-MAP.md`, `docs/superpowers/specs/**` e o §4.2 deste BRIEF.
    - **Ponto que o "executa" tem de dizer:** `.claude/skills/_REUSE-CRITERION.md:33` cita o arquivo como metade de um par de gêmeos (`category-views/finance/services` e `lib/services/finance.service.ts`), e `.claude/skills/skill-audit/STATE.md:4` conta esse par no `clones_baseline`. O arquivo de `lib/services` já não existe na `main` (verificado); depois deste item o outro também não. Reescrever a linha é mexer em regra de reuso, não trocar caminho, e a opção ratificada não fala disso. Recomendação desta sessão: a mesma mudança atualiza a linha 33 para dizer que o par foi desfeito, com `node .claude/skills/skill-audit/skill-audit.mjs run` em 0 findings como gate; o `STATE.md` só muda se essa rodada medir a contagem menor. Alternativa: o item deixa as duas como estão e a linha fica apontando dois arquivos que não existem. Não rodei o `skill-audit` com o arquivo apagado: se ele acusa o caminho morto é **não medido**. **Respondido em 02/12 (relato): "Atualiza na mesma mudança (Recomendado)".** Texto da opção: "A linha passa a dizer que o par foi desfeito, com o `skill-audit run` em 0 findings como gate. O `skill-audit/STATE.md` não é editado por agente (deny); se a contagem de clones mudar, vira pendência sua. Não medido: se o skill-audit acusa o caminho morto." Vale esse texto, não o "só muda se" da recomendação acima: quem executa não toca em `.claude/skills/skill-audit/**`; se a rodada não fechar em 0 por causa da contagem de clones, para e relata.
    - **Como chega à integração:** a opção diz "commit próprio na integração". Pela regra da casa, mudança entra na `integration/<slug>` por PR; leitura desta sessão (**inferido**): um PR só com esse commit contra a `integration/view-via-hook-borda`. A classe do PR se mede com `node scripts/classe-risco.mjs`, não aqui. **Respondido em 02/12 (relato), no texto da opção do "executa":** "PR próprio contra a `integration/view-via-hook-borda`, só depois de o #1478 estar nela."
    - **Refazer a medida antes de executar:** tudo acima é da ponta do #1478, que ainda não está na integração (`integration/view-via-hook-borda` = `3cca8325f` em 02/12). Quem executar refaz a lista de exports, importadores e citações na ponta da integração depois do merge.
    - **Teste do item:** `git grep -n "services/FinanceService" -- my-app` sem resultado (nenhum import sobrou) e `git grep -n "FinanceService"` nos três docs acima sem resultado; `npx vitest run features/dashboard/category-views/finance/utils features/dashboard/category-views/finance/components/sales features/dashboard/category-views/finance/hooks` (em `my-app/`); `npx tsc --noEmit` em `my-app`; `npm run check:arch` verde com o baseline sem diferença.

**Item registrado em 02/12/2026, com a ratificação do F-VH-12 (sem "executa"; o id `PUROS-MOVER` é nome desta sessão)**

15. `PUROS-MOVER` — os exports puros que tela ou hook usa por valor saem de `my-app/lib/services/**` e vão para `my-app/lib/domain/<domínio>.ts`. Origem: F-VH-12, 12.1 (a), 12.2 (a) e 12.3 (a) (dono, chat desta sessão, 02/12/2026: "Ratifico as recomendadas nos três forks").
    - **O que faz:** um commit por arquivo de serviço (14 arquivos, §5.6), sem mudança de comportamento. Cada commit cria o módulo do domínio, move os símbolos (constantes, guards e funções puras), troca o import em tela, hook, teste e no próprio serviço quando ele usa, e tira do baseline da `U10` as arestas que somem (as 4 telas que só importam símbolo puro; **inferido**, confere-se no commit). O mapper do input do serviço fica com o serviço (§5.6). Com o módulo no lugar, `useValidityNotice` e `useSalePaymentOptions` deixam de repassar guard e constante.
    - **Onde entra:** PR próprio contra a `integration/view-via-hook-borda`, antes da fase 3 (12.3 (a)). O inventário é da ponta do #1478 (`8b919d7ca`): o item só roda com as fases 1 e 2 dentro da integração (**inferido**: 2 dos símbolos e os dois hooks que os repassam são da fase 2), e quem executar refaz a lista do §5.6 nessa ponta antes de mover.
    - **Ponto que o "executa" tem de dizer:** o destino do `webhookUrlFor`. O 12.2 traz uma proposta (fica no serviço, e o hook entrega a URL pronta: 30 símbolos a mover) e uma alternativa (vai ao módulo puro, com a base como argumento obrigatório: 31), as duas fora da linha "Recomendação". Esta sessão não lê a frase do dono como resposta a esse ponto. Recomendada: a proposta.
    - **Não medido (vem do fork):** se o módulo puro cria ciclo (`U7`) quando importa tipo do serviço e o serviço importa valor dele; como cada painel de `features/accounting` usa os símbolos; os testes que importam 8 dos 31 e para onde vão; `lib/cnpj.ts`.
    - **Teste do item:** `npm run check:arch` verde em cada commit, com a contagem da `U10` no baseline igual ou menor; nenhum dos símbolos movidos continua exportado por `my-app/lib/services/**` (`git grep` por nome); `npx tsc --noEmit` em `my-app`; `npx vitest run` nos testes dos arquivos tocados.

## 7. Forks — F-VH-1 a 13 RATIFICADOS (F-VH-11, F-VH-12 e F-VH-13 em 02/12/2026)

**F-VH-11, F-VH-12 e F-VH-13: abertos e ratificados em 02/12/2026 (os três no fim desta seção).** Dono, chat desta sessão, 02/12/2026: **"Ratifico as recomendadas nos três forks"**. Lido como a opção marcada "Recomendação" em cada escolha: 11.1 (a); 12.1 (a), 12.2 (a) e 12.3 (a); 13.1 (a). A frase não traz "executa": a regra do `TIPOS-PASTA` e o `PUROS-MOVER` seguem sem ele, e o `P0-8` já tinha o do PR-0 (01/12). Não há fork com ratificação pendente neste BRIEF. De onde cada um saiu: **F-VH-11** (como a regra do `TIPOS-PASTA` passa pela trava do F-VH-4; saiu da medida do §5.8; uma escolha), **F-VH-12** (onde mora o módulo puro; saiu do `INV-PUROS`, §5.6; três escolhas) e **F-VH-13** (o que o `P0-8` faz com a parte da FEPAGE-001 que o Contrato §3 não tem; saiu da leitura literal das regras arquivadas; uma escolha). A frase "Ratifico as cinco" do dono, de 02/12, é lida como as cinco escolhas do F-VH-10; os três têm frase própria, a que está acima, e ela veio depois.

**Em 02/12/2026:** F-VH-1 a F-VH-10 estão ratificados (o F-VH-10 por relato; bloco de ratificação no próprio fork). Do F-VH-9, o `P0-14` está escrito (commit `3cca8325f` no #1474; dono, chat: "Executa o P0-14"); o `F2-FETCH` é da fase 2, que roda em sessão própria. Os itens 13 e 14 do §6 (`INV-PUROS` e `BORDA-FINSVC`, registrados em 02/12) não abrem fork: o destino do módulo puro sai do inventário como proposta e só então vira pergunta. O item 14 trazia dois pontos que a opção escolhida não cobria (a linha 33 do `_REUSE-CRITERION.md` e como o commit chega à integração); os dois foram respondidos com o "executa" de 02/12 e estão gravados no próprio item. A definição dos tipos de hook, que o dono levantou no mesmo dia, virou o fork F-VH-10: ele mandou abrir ("Sim, abre", por relato) e ratificou as cinco escolhas no mesmo dia, também por relato. Com "executa" em 02/12: `INV-PUROS`, `BORDA-FINSVC`, `TIPOS-CONTRATO` e `TIPOS-LINHAS`. Sem "executa": a fase 3 em diante, tirar a linha "Forma:" dos arquivos das fases 1 e 2, a regra do `TIPOS-PASTA` e o `PUROS-MOVER`.

**Ratificação:** dono, chat, 01/12/2026: **"ratifico os recomendados nos 7 forks, executa o PR-0"**. Vale a opção marcada "Recomendação" em cada fork abaixo; o texto dos forks fica como foi escrito.

| Fork | Ratificado | Efeito no PR-0 |
|---|---|---|
| F-VH-1 | (b) por papel | `from`: todo arquivo de `pages/**` e `features/**` que não seja hook (`use[A-Z]*.ts(x)`) |
| F-VH-2 | (b) `import type` isento | `to.dependencyTypesNot: ['type-only']` |
| F-VH-3 | (a) auxiliar não importa serviço | os auxiliares entram no baseline; **`features/dev/seed/**` não sai da regra** (ver abaixo) |
| F-VH-4 | (a) trava, só a `U10` | itens `P0-10..P0-12` |
| F-VH-5 | (a) PR-0 deste BRIEF primeiro | a linha de emenda no BRIEF do `MODULE-BOUNDARIES` é do dono ou da sessão dele: fica descrita no corpo do PR-0 e no relatório (filha fora da meta, a caixa recusa: matriz §8b) |
| F-VH-6 | (b) duas branches em sequência | nenhum (migração) |
| F-VH-7 | (a) `features/users/hooks/` | nenhum (migração) |
| F-VH-8 | **ratificado em 02/12**: direção ("Emendar o Contrato") e forma, as quatro recomendadas ("Ratifico as quatro") | item `P0-13`, escrito no #1474 num commit isolado |
| F-VH-9 | **ratificado em 02/12**: 9.1 (a), 9.2 (b), 9.3 (a) e 9.4 (a) (dono, chat: "Sim, abre o fork" para abrir e "Ratifico as quatro" para as opções) | item `P0-14`, escrito no #1474 em 02/12 (commit `3cca8325f`; texto no §5.5); na fase 2, item `F2-FETCH` |
| F-VH-10 | **ratificado em 02/12**, por relato (aberto no mesmo dia: "Sim, abre"): 10.1 (a) "Catálogo fechado", 10.2 (a) em etapas "União, da fase 3", 10.3 (b) "Dono da janela", 10.4 (a) "Tipo aceito com condições" e 10.5 (b) em etapas "Texto + gate, em etapas" | nenhum no PR-0. Itens `TIPOS-CONTRATO` e `TIPOS-LINHAS` (com "executa" de 02/12, escritos neste BRIEF) e `TIPOS-PASTA` (a regra no gate, item próprio). A frase do Contrato §3 entra por PR próprio de contrato, antes da fase 3 |
| F-VH-11 | **ratificado em 02/12** (dono, chat desta sessão: "Ratifico as recomendadas nos três forks"; aberto em 02/12 pela medida do `TIPOS-PASTA`, §5.8): 11.1 como a regra por pasta passa pela trava do F-VH-4, já que ela põe 3 entradas a mais no baseline da `U10`. Vale a (a): o PR da regra move os dois hooks de `accounting/governance` para uma pasta `hooks/` | nenhum no PR-0. O item da regra do `TIPOS-PASTA` passa a incluir o movimento dos dois hooks, e segue sem "executa" |
| F-VH-12 | **ratificado em 02/12** (mesma frase; aberto em 02/12 pelo `INV-PUROS`): 12.1 lugar do módulo puro, 12.2 as 9 funções puras, 12.3 quando mover. Valem (a), (a) e (a): `my-app/lib/domain/<domínio>.ts`, as 9 funções puras no mesmo destino, e mover em item próprio antes da fase 3 | nenhum no PR-0. Nasce o item `PUROS-MOVER` (§6, item 15), sem "executa" |
| F-VH-13 | **ratificado em 02/12** (mesma frase; aberto em 02/12 pela leitura literal de FEMOD-003 e FEPAGE-001): 13.1 o que o `P0-8` escreve sobre "a página é casca de rota", que a FEPAGE-001 pede e o Contrato §3 não. Vale a (a): só o `README.md`, dizendo o que está coberto e o que não está. A (c), "página é casca de rota" como regra do Contrato, não era a recomendada e não foi ratificada | nenhum no PR-0, que já entrou. O `P0-8` pode começar |

**`features/dev/seed/**` (condição do F-VH-3 a).** A opção dizia "sai da regra por `pathNot` nomeado, se for confirmado que é ferramenta de desenvolvimento". Lido em `dc761644c` (grau: verificado): o `README` de `features/dev` diz que é só de desenvolvimento, mas `pages/dashboard/index.tsx:12` importa `runDevSeed` de forma estática, e o botão liga por `NEXT_PUBLIC_ENABLE_DEV_SEED`, por `?devSeed=1` na URL ou pela chave `enable_dev_seed` do `localStorage` (linhas 103–117). O código vai no bundle de produção: a condição não se confirmou. O PR-0 **não** põe o `pathNot`; a aresta de `features/dev/seed/utils/ApiClient.ts` fica no baseline (164, não 163). Tirar depois é uma linha na regra e uma entrada a menos no baseline, se o dono confirmar. O seed alcançável em produção é achado fora de escopo: vai descrito no corpo do PR-0 e no relatório (filha fora da meta, a caixa recusa: matriz §8b).

**Trava (F-VH-4 a): o que ela não pega.** Compara contagem, como a opção ratificada descreve. Um PR que tire uma aresta da `U10` e ponha outra passa, e arquivo movido com o baseline regenerado também, embora o Contrato diga que "arquivo movido ou renomeado conta como novo": nesse caso quem pega é o diff do baseline e o `CODEOWNERS`. A comparação por aresta fecharia isso; é mais do que foi ratificado. (Em 20/12/2026 a trava passou a valer para `U1`–`U9` e o server, ADR-ARCH-BOUNDARIES §3.1; a comparação por aresta segue fora.)

**Fases (§4.2).** A tabela é do alcance literal (121 arquivos). Com F-VH-1 b e F-VH-2 b, os arquivos a migrar são os 122 do baseline do PR-0; a distribuição dos 27 de fora de `components/` está no último parágrafo do §4.2. O recorte exato de cada fase sai do baseline no primeiro commit da branch de fase.

### F-VH-1 — Alcance de "quem não pode"

- **(a) Literal:** `pages/**` e `features/**/components/**`, como a opção ratificada nomeia. 169 arestas / 121 arquivos.
- **(b) Por papel:** em `pages/**` e `features/**`, só arquivo de hook importa `lib/services`; todo o resto é proibido. 206 / 148.
- **Recomendação: (b).** A regra é "hook entre a tela e o serviço"; em (a) a tela escapa por endereço: `AccountingView.tsx` (a View principal do maior módulo), as 6 telas de `governance/` e os 2 setups da entrevista ficam fora, e qualquer componente novo criado fora de `components/` também. Precedente de regra por lista de quem pode: `C1` (`ADR-ARCH-BOUNDARIES` §1.2). O custo de (b) é plano, não argumento: 37 arestas a mais no baseline do PR-0 e 27 arquivos distribuídos pelas fases (§4.2).
- **O que (a) deixa aberto:** as 11 telas e o caminho View → auxiliar → serviço (§1.4).
- **Limite que fica nos dois:** o `depcruise` vê arquivo, não símbolo. Uma tela que importe uma função comum exportada de dentro de um `use*.ts`, ou de `lib/**` (`lib/dynamicTableFetch.ts`), passa. Fechar isso pediria regra de ESLint, que é aparato a mais (CLAUDE.md §⛔) e não está proposto. Em (b) a isenção do hook é pelo nome do arquivo (`use[A-Z]*.ts(x)`), em qualquer pasta: um `use*.ts` dentro de `components/` também passaria, embora o texto do Contrato o mande para `features/<x>/hooks/`. Hoje nenhum hook em pasta `components/` importa serviço.
- **Nota de 02/12/2026 (não muda o que foi ratificado):** a frase acima junta dois casos e erra num. A função comum exportada de dentro de um `use*.ts` pede mesmo ESLint, porque o `depcruise` não vê símbolo. O módulo de `lib/**` não pede: basta o `from` da `U10` cobrar também `lib/` fora de `lib/services`, e isso é o fork F-VH-9.

### F-VH-2 — `import type` de `lib/services` numa tela

- **(a) Conta:** como na `U8` do `MODULE-BOUNDARIES`. A tela pega o tipo pelo hook, que reexporta.
- **(b) Isento** (`dependencyTypesNot: ['type-only']`): 25 arestas e 14 arquivos a menos no alcance literal.
- **Recomendação: (b).** O que a decisão proíbe é a tela acessar dado (FEMOD-003: "a View… NÃO acessa dados"); o tipo de leitura é a forma do dado, e a tela precisa dele para renderizar. Contar o tipo obriga a decidir onde moram os tipos de leitura (reexport pelo hook ou `my-app/types/`), decisão que ninguém tomou. Diverge da `U8` de propósito: lá o componente é compartilhado e não deve conhecer domínio; aqui a tela é do domínio.
- **O que (b) deixa aberto:** a tela segue dependendo do arquivo do serviço para o tipo; e a regra passa a depender de o autor escrever `import type` (prova 4 do §3.3).

### F-VH-3 — Auxiliar de dados que não é hook (só existe se F-VH-1 = b)

- **(a) Não importa serviço:** `loadProductOptions`, `loadServiceOptions`, `ecfY600` e `FinanceService` viram hook ou função pura que recebe o dado; `features/dev/seed/**` sai da regra por `pathNot` nomeado, se for confirmado que é ferramenta de desenvolvimento (não li o que vai para o build; grau: assumido).
- **(b) Pode importar, em pastas nomeadas** (`features/<x>/lib/`, `features/<x>/services/`): a regra só barra tela.
- **Recomendação: (a).** Em (b) o caminho View → auxiliar → serviço continua legal, e é o que 7 componentes fazem hoje.
- **O que (b) deixa aberto:** exatamente esse caminho.

### F-VH-4 — "Só encolhe" com trava mecânica

- **(a) Trava:** um passo no job que já roda o `check:arch`, comparando a contagem por regra do baseline com a da base do PR (`git show origin/main:my-app/.dependency-cruiser-known-violations.json`); cresceu, falha. Cerca de 20 linhas de script. É mais do que uma regra no gate, então precisa de exceção expressa do dono ao CLAUDE.md §⛔, como a de 13/10 para o próprio `check:arch`.
- **(b) Convenção de hoje:** o `check:arch` barra aresta nova; regenerar o baseline fica a cargo do `CODEOWNERS` e do diff do PR (como `U1`–`U7` e todo o server).
- **Recomendação: (a), como exceção pedida.** "Baseline que só encolhe" foi o que o dono escolheu, e hoje nada mecânico impede o baseline de crescer; em (b) a garantia é a revisão de um arquivo JSON de centenas de linhas. Versão incremental: a trava olha só a `U10` no PR-0 e é estendida às outras regras depois, se o dono quiser.
- **O que (b) deixa aberto:** `npm run check:arch:baseline` num PR qualquer absorve violação nova; quem pega é o revisor do diff. Não verifiquei se a proteção da `main` exige aprovação de code owner (§9).

### F-VH-5 — Ordem com o frontend do `MODULE-BOUNDARIES` (PR-9.x)

- **(a) PR-0 deste BRIEF primeiro:** os contêineres que o PR-9.x cria em `features/<x>/widgets/` e `features/shell/` nascem com hook (com F-VH-1 b a `U10` cobra isso sozinha; com F-VH-1 a essas pastas ficam fora do alcance). O BRIEF do `MODULE-BOUNDARIES` ganha uma linha de emenda, do dono ou da sessão dele.
- **(b) PR-9.x primeiro:** o baseline da `U10` é medido depois; os contêineres entram como dívida nova e são tocados duas vezes.
- **Recomendação: (a).** Os dois editam o Contrato §3, o `.dependency-cruiser.cjs` e o baseline: são seriais de qualquer jeito, e (a) evita mover dívida para depois migrá-la.
- **O que (b) deixa aberto:** retrabalho nos contêineres e N maior no baseline.

### F-VH-6 — Uma branch longa ou duas

- **(a) Uma:** `integration/view-via-hook`, fases 1 a 7, um PR para a `main` no fim.
- **(b) Duas, em sequência:** `integration/view-via-hook-borda` (fases 1 e 2, verde) fecha na `main`; depois `integration/view-via-hook-accounting` (fases 3 a 7, vermelho).
- **Recomendação: (b).** São dois temas pela regra de 10/11 (classe de risco diferente, arquivos sem interseção); a parte verde não espera 82 arquivos com revisor noturno, e o baseline da `main` encolhe em dois degraus. A parte de accounting disputa pasta com 6 PRs abertos (§4.3), e uma branch só alarga essa janela para tudo.
- **O que (a) deixa aberto:** 39 arquivos prontos parados atrás da trilha vermelha.

### F-VH-7 — Onde mora o hook de página sem módulo de feature

Não existe `features/users` nem `features/auth`; 6 páginas de `pages/users/**` chamam `user.service` ou `auth.service`.

- **(a) Feature nova:** `features/users/hooks/` (e `useLogin`/`useSignup` nela ou em `features/auth/hooks/`). Segue o critério do dono no `MODULE-BOUNDARIES` §7.2: lógica de frontend mora em `features/<x>/`.
- **(b) `lib/hooks/`:** hoje só tem `useStableT.ts` e `useTheme.ts` (infra).
- **Recomendação: (a).** Em (b) `lib/` passa a guardar lógica de domínio, o contrário do critério de 24/11.
- **O que (b) deixa aberto:** `lib/hooks` vira o lugar de todo hook que não tem feature. `pages/documents/**`, `pages/dashboard/**` e `pages/crm/leads/[id].tsx` já têm feature e não dependem deste fork.

### F-VH-8 — Serviço chamado no `getServerSideProps` (aberto e ratificado em 02/12/2026)

**Origem.** A fase 1 parou no `F1-4`: `pages/dashboard/index.tsx:331` chama serviço no `getServerSideProps`, o que o §1.4 dizia não existir. O dono recebeu cinco saídas (carregador em `lib/` só com o write-set emendado; função comum dentro de um `use*.ts`; manter a aresta no baseline; tirar a chamada do servidor; carregador de servidor com emenda do Contrato) e respondeu, no chat, em 02/12/2026: **"Emendar o Contrato"**.

**Ratificado:** a direção. O Contrato §3 nomeia um carregador de servidor como segundo chamador permitido de `lib/services/**`, com pasta e nome fixos, e as três chamadas de cliente da página vão para hook.

**Conflito resolvido (02/12/2026).** O mesmo fork foi perguntado em duas sessões. Na sessão da fase 1 o dono clicou "Carregador em lib/" (relato dela, 01:43), e ela commitou o `F1-4` assim (`3a5b63f3f`, #1475: `my-app/lib/dashboardTablesSsr.ts` e o hook `features/dashboard/hooks/useDashboardTables.ts`). Na sessão do PR-0 ele respondeu "Emendar o Contrato". Perguntado qual vale ("o carregador do F-VH-8 em `features/` ou o que já está em `lib/`?"), respondeu no chat: **"Vale o F-VH-8"**. Com isso o carregador mora em `features/`, não em `lib/` (o lado (a) contra (b) do 8.1), e o de `lib/` sai por commit novo no #1475. Nome e sufixo do arquivo, e os itens 8.2 a 8.4, seguiam pendentes nesse momento.

**RATIFICADO (dono, chat, 02/12/2026): "Ratifico as quatro".** Resposta à pergunta "Ratifica as recomendadas do F-VH-8 (8.1 a 8.4)?". Valem 8.1 (a), 8.2 (a), 8.3 (a) e 8.4 (a). O texto delas é o do #1474 (commit `91c7a72e8`), com dois acertos por cima, só de texto: o `c336ea80e` tira a marca de pendência e o `ce462f47e` tira da linha "O que recebe" do Contrato o "ou o contexto inteiro", que era a entrada da opção (b) do 8.3. As alternativas abaixo ficam como registro do que foi recusado.

**8.1 Onde mora e como se chama**

- **(a) `features/<módulo>/ssr/<nome>.ssr.ts`**, pasta e sufixo juntos.
- **(b) `lib/ssr/<nome>.ssr.ts`.**
- **Recomendação: (a).** É o critério do dono de 24/11 e do F-VH-7 (a): lógica de frontend de um módulo mora em `features/<x>/`. O caminho inteiro entra na regex da regra, então um arquivo só com o sufixo, ou só na pasta, continua barrado (provado). A pasta não se chama `server/` porque a `U5` barra todo caminho com esse segmento. Dentro de `pages/` não dá: no Pages Router todo arquivo de lá vira rota.
- **O que (b) deixa aberto:** `lib/` passa a guardar regra de domínio do dashboard, e a `U10` não olha `lib/`: o carregador ficaria fora do gate, igual ao `lib/dynamicTableFetch.ts` de hoje.

**8.2 Quem pode importar o carregador**

- **(a) Regra nova no gate, `U11-ssr-loader-so-da-pagina`:** só `pages/**`, outro carregador e teste; `import type` livre.
- **(b) Sem regra; fica no texto do Contrato.**
- **Recomendação: (a).** Sem ela, um componente importa o carregador e chega ao serviço por um caminho que a `U10` não vê. Custo: uma regra, zero entradas no baseline.
- **O que (a) não cobre** (declarado no Contrato e no ADR): o `depcruise` vê arquivo, não função. Uma página que chame o carregador dentro do componente passa no gate.

**8.3 O que o carregador recebe e devolve**

- **(a) Recebe o `req`, devolve dado ou desfecho;** redirecionar, apagar cookie e montar `props` ficam no `getServerSideProps` da página (§5.4).
- **(b) Recebe o contexto inteiro e devolve o resultado pronto do `getServerSideProps`** (`redirect` ou `props`).
- **(c) Recebe `{ token, cookie }`,** como o `getTablesSsr` de hoje.
- **Recomendação: (a).** O `req` não existe no navegador: é o que cobre, por construção, o buraco que o gate não vê em 8.2. E a página continua dona da navegação, o que deixa o `F1-4` sem mudança de comportamento fácil de conferir.
- **O que (b) deixa aberto:** rota de login, limpeza de cookie e lista de namespaces de tradução passam a morar na feature; o `F1-4` vira uma mudança maior do que "tirar a aresta". **O que (c) deixa aberto:** dá para chamar do navegador com o cookie lido em `document.cookie`; nada na assinatura impede.

**8.4 Quando pode existir um carregador**

- **(a) Só quando a decisão tem de sair do servidor antes da primeira pintura** (redirecionar, validar a sessão, devolver estado de erro). Dado que a tela pode buscar depois de montar vai por hook. Quem cobra é a revisão; o gate não mede isso.
- **(b) Livre:** qualquer página pode carregar dado no servidor por um carregador.
- **Recomendação: (a).** Hoje há uma página nessa situação. Com (b) o carregador vira um segundo caminho geral para dado de tela, sem estado de carregamento nem de erro no formato do §5.2, e a regra "a tela recebe do hook" perde o sentido.
- **O que (a) deixa aberto:** o critério não é mecânico. Se aparecerem carregadores que só buscam dado, o sinal é a contagem de arquivos `*.ssr.ts`, que hoje é 0 e passa a 1 com o `F1-4`.

**Fora deste fork:** fechar na `U10` o caminho tela → módulo de `lib/` → serviço (`lib/dynamicTableFetch.ts`, reexportado por `features/crm/lib/crmFetch.ts`). Muda o alcance ratificado no F-VH-1 e o tamanho do baseline. Virou o fork F-VH-9, abaixo.

### F-VH-9 — Caminho tela → módulo de `lib/` → serviço (aberto e ratificado em 02/12/2026)

**Ratificação.** Perguntado "Ratifica as recomendadas do F-VH-9 (9.1 a 9.4)?", o dono respondeu no chat, em 02/12/2026: **"Ratifico as quatro"**. Valem **9.1 (a)** fechar na origem, **9.2 (b)** hook e provedor de contexto, **9.3 (a)** a mesma `U10`, no #1474, antes do merge, e **9.4 (a)** `fetchAllRows` para dentro do serviço. O texto das opções abaixo fica como foi escrito, na voz de antes da ratificação. Na hora da resposta o #1474 estava aberto, fora de draft e sem merge (`gh pr view 1474`: `OPEN`, `mergedAt` vazio, ponta `ce462f47e`; verificado), então o 9.3 (a) ainda é possível. A pergunta veio com o aviso de que ratificar não executa: o `P0-14` e o `F2-FETCH` (§6) esperam o "executa" do dono.

**Origem.** A `U10` cobra `pages/` e `features/`. `lib/` ficou fora do `from`, e o Contrato §3 lista `lib/**` inteiro em "Pode". Com isso um módulo de `lib/` que importe serviço passa no gate, e a tela que importa esse módulo chega ao serviço sem hook. A fase 1 usou esse caminho uma vez (`my-app/lib/dashboardTablesSsr.ts`, commit `3a5b63f3f`), e o F-VH-8 o desfez. Perguntado "Abro o fork para fechar na `U10` o caminho tela → `lib/` → serviço?", o dono respondeu no chat, em 02/12/2026: **"Sim, abre o fork"**. A frase abriu o fork, sem ratificar opção; a ratificação veio depois, no mesmo dia (acima).

**Medida (02/12, `ce462f47e`, branch do PR-0; `depcruise` real com saída JSON; 689 módulos fora de teste). Grau: verificado, salvo onde marcado.**

Quem importa `lib/services` por valor, de fora de `lib/services`:

| Origem | Arestas |
|---|---|
| `features/` que não é hook | 153 |
| `pages/` que não é hook | 11 |
| **soma (o baseline da `U10`)** | **164** |
| `features/` hook | 37 |
| `components/` hook | 5 |
| `components/` que não é hook | 5 |
| **`lib/` fora de `lib/services`, que não é hook** | **2** |
| `lib/` hook | 0 |
| `types/` | 0 |

As duas arestas de `lib/`:

1. **`lib/dynamicTableFetch.ts` → `lib/services/dynamic-table.service.ts`.** Exporta `fetchAllRows`, a paginação sobre `DynamicTableService.getTableData`. Importam o módulo: `features/crm/lib/crmFetch.ts`, que só reexporta (tipo e valor), e `features/dashboard/components/shared/dynamic-tables.client.ts`, que já está no baseline pela aresta direta ao mesmo serviço. O `crmFetch.ts` é importado por 6 hooks de `features/crm/hooks/` e por uma tela, `features/crm/components/OpportunityCreateModal.tsx:7` (usa `fetchAllRows` nas linhas 74 e 75). É a única tela que hoje chega a um serviço por dentro de `lib/`; ela já está no baseline por duas arestas diretas.
2. **`lib/context/CurrencyContext.tsx` → `lib/services/user.service.ts`.** A chamada é `UserService.updatePreferences`, na linha 91, dentro do `CurrencyProvider`. 21 arquivos importam o módulo (18 telas de `features/dashboard/**`, `pages/_app.tsx`, `pages/users/profile.tsx` e 1 hook). O que eles importam: `useFormatCurrency` (14), `useCurrency` (5), `CurrencyProvider` (1, o `_app`) e a constante `SUPPORTED_CURRENCIES`. Aqui a tela consome um hook exportado pelo arquivo do contexto; quem chama o serviço é o provedor.

`lib/context/` tem 5 arquivos `<Nome>Context.tsx`; só esse importa serviço por valor. Nenhum módulo fora de `lib/services` reexporta serviço por valor (o filtro foi calibrado no reexport conhecido do `crmFetch.ts`).

A regra candidata, rodada com uma config temporária que troca só o `from` da `U10`:

| `from` da `U10` | Arestas | Arquivos |
|---|---|---|
| como está (`pages/`, `features/`) | 164 | 122 |
| mais `lib/` fora de `lib/services` | 166 | 124 |
| tudo menos `components/` e `lib/services` (cobre também `types/`) | 166 | 124 |
| mais `lib/` fora de `lib/services`, com `lib/context/<Nome>Context.tsx` isento | 165 | 123 |

**Não medido:** a branch da fase 1 (`feat/view-via-hook-fase-1`, `7d8c9b883`). O diff dela contra a `integration/view-via-hook-borda` não toca `my-app/lib/` nem `features/crm/lib/` (verificado por `git diff --name-only`), então as duas arestas são as mesmas lá (inferido).

**Por que basta fechar na origem.** A regra olha a última aresta, a que chega em `lib/services`. Se fora de `lib/services` só hook, carregador de servidor (e, em 9.2 b, provedor de contexto) importam serviço por valor, todo caminho de uma tela até um serviço passa por um deles ou por `components/**`, que é da `U8`. Não é preciso regra que siga o caminho inteiro.

**9.1 Fechar ou deixar declarado**

- **(a) Fechar na origem:** o `from` da `U10` passa a cobrar também `lib/` fora de `lib/services`.
- **(b) Regra transitiva:** barrar a tela que *alcança* serviço por qualquer caminho sem hook (`reachable` do `depcruise`).
- **(c) Deixar como limite declarado,** que é o estado de hoje (F-VH-1).
- **Recomendação: (a).** Custa 1 ou 2 entradas no baseline e nenhuma regra nova. É a mesma forma da `U10`: entra com baseline e o baseline só encolhe.
- **O que (b) deixa aberto:** não rodei essa forma no `depcruise`. Ela cobraria da tela uma aresta que não é dela (a tela importa `lib/x`, quem importa o serviço é `lib/x`), o baseline cresceria por tela e não por origem, e com (a) ela fica redundante.
- **O que (c) deixa aberto:** o caminho continua livre e o gate não avisa quando ele for usado de novo. Já foi usado uma vez durante a própria migração.

**9.2 Que módulo de `lib/` pode chamar serviço**

- **(a) Só hook, pelo nome do arquivo,** como em `features/`. Baseline 166. O `CurrencyContext.tsx` teria de tirar a chamada para um arquivo `use<Nome>.ts`, e esse arquivo teria de ficar em `lib/`, porque a `U2` proíbe `lib/` importar `features/`.
- **(b) Hook e provedor de contexto: `lib/context/<Nome>Context.tsx`,** pasta e sufixo juntos, como o carregador de servidor (8.1). Baseline 165. O `CurrencyContext.tsx` não muda.
- **Recomendação: (b).** Provedor mais hook de consumo é a forma que o React dá ao estado global, e a tela já recebe esse estado por `useCurrency` e `useFormatCurrency`. Tirar a chamada para um `use*.ts` em `lib/` mudaria o nome do arquivo e não quem chama. O Contrato já nomeia `lib/context` em "Pode"; (b) mantém isso e estreita o resto de `lib/`.
- **O que (b) deixa aberto:** uma função comum exportada de um `<Nome>Context.tsx` que chame serviço passa no gate. É a mesma cegueira de símbolo do hook pelo nome. Hoje 5 arquivos casam com o padrão e 1 importa serviço.
- **O que (a) deixa aberto:** um hook de preferência do usuário passa a morar em `lib/`, que é o que o F-VH-7 (a) recusou para página ("`lib/` passa a guardar lógica de domínio"). A outra saída, mover o provedor para `features/`, é assunto do `MODULE-BOUNDARIES`, nó vizinho, e não está planejada aqui.

**9.3 Como a regra entra no gate**

O `scripts/baseline-so-encolhe.mjs` conta as entradas pelo nome da regra (`U10-view-via-hook`), reprova se a contagem cresceu contra a base do PR e só dispensa quando a config da base ainda não tem esse nome. (Para a `U10`; desde 20/12/2026 o script faz o mesmo por regra nos dois baselines, ADR-ARCH-BOUNDARIES §3.1.)

- **(a) A mesma `U10`, no #1474, antes do merge.** O baseline nasce com 165 (ou 166) em vez de 164, dentro da dispensa que o PR-0 já usa. Vira o item `P0-14`, em commit isolado.
- **(b) A mesma `U10`, depois que o #1474 estiver na `main`.** A contagem não pode crescer. O PR que alargar a regra tem de corrigir no mesmo diff os arquivos que ela pega, sem entrada nova no baseline.
- **(c) Regra com nome novo (`U12`).** Fica fora da trava, que por decisão do F-VH-4 conta só a `U10`. Ou nasce com baseline vazio, e custa o mesmo que (b), ou nasce com baseline sem trava, e pôr trava nela pede exceção nova no §⛔ do `CLAUDE.md`.
- **Recomendação: (a).** A regra é contrato e entra com o PR de contrato, enquanto a dispensa vale. Risco: o #1474 já saiu de draft e espera o revisor; ele ganha mais um commit. Se o #1474 for mergeado antes desta ratificação, sobra (b).
- **O que (b) deixa aberto:** mistura mudança de contrato e de código no mesmo PR. **O que (c) deixa aberto:** uma regra de alcance sem "só encolhe" mecânico, ou um aparato novo.

**9.4 Para onde vai o `fetchAllRows`** (só existe se 9.1 = a)

- **(a) Para dentro de `lib/services/dynamic-table.service.ts`,** o mesmo arquivo do serviço que ele pagina. `lib/dynamicTableFetch.ts` deixa de existir.
- **(b) Para um arquivo novo em `lib/services/`.**
- **(c) Para dentro de um arquivo de hook em `features/crm/hooks/`.**
- **Recomendação: (a).** É paginação sobre um método do próprio serviço, sem estado de tela. Na conta do baseline: sai a aresta de `lib/dynamicTableFetch.ts` (−1) e o `dynamic-tables.client.ts` não ganha nenhuma, porque já tem aresta para esse arquivo.
- **O que (b) deixa aberto:** o `dynamic-tables.client.ts` ganha uma aresta nova (alvo novo), e a trava reprova o PR se ele não sair do baseline no mesmo diff. **O que (c) deixa aberto:** vira função comum dentro de arquivo de hook, o caso que o F-VH-1 declara como limite, e `features/dashboard`, que também usa a função, teria de importar de outra feature.
- **Vale para (a) e (b):** o reexport por valor do `crmFetch.ts` passa a ser uma aresta `features/` → `lib/services` e entra na `U10`. O item remove o reexport: os 6 hooks importam do serviço, e o `OpportunityCreateModal.tsx` recebe por hook.
- **Nota de 02/12/2026, escrita depois da ratificação (não muda o que foi ratificado):** o texto acima não dizia o custo de (a) nos testes. Medido ao detalhar o item `F2-FETCH` (§6): 38 arquivos de teste mockam o módulo `dynamic-table.service`, e até 16 deles mudam de forma quando a função passa a morar nesse módulo (4 certos, 12 pelo grafo, teto). Em (b), com a função num arquivo próprio de `lib/services/`, só os 4 mudam, porque o módulo mockado continua sem a função; em troca, (b) deixa um segundo arquivo de serviço para uma função só e troca uma entrada do baseline por outra (`dynamic-tables.client.ts` → arquivo novo), em vez de só tirar. A recomendação continua (a): a função pagina um método do próprio serviço, e o custo é de reescrita de mock, sem caso de teste apagado. Vale o que o dono ratificou; trocar para (b) é decisão dele, e cabe até o "executa" da fase 2, que ainda não existe.

**Itens que passaram a existir com a ratificação** (os dois estão no §6, sem "executa"):

- **`P0-14`** (no #1474, um commit): §6, item 14. O texto final de regra, baseline, Contrato §3, `my-app/CLAUDE.md` e ADR, com as nove provas, está no §5.5.
- **`F2-FETCH`** (fase 2, `features/crm` e `features/dashboard`, §4.2): §6, logo depois do `F1-4`. É o 9.4 (a), com a ordem em relação ao item do `OpportunityCreateModal.tsx`, a conta do baseline e o que muda nos testes (quatro certos; até 16, pela medida de 02/12).
- **§10:** a linha da fase 2 ganhou os arquivos do `F2-FETCH`; a do PR-0 não ganha arquivo novo (o `P0-14` edita arquivos que já estão nela).

**O que muda no que já foi ratificado.** O alcance do F-VH-1 (b), `pages/**` mais `features/**` que não é hook, ganha `lib/**` fora de `lib/services`. A linha "Pode" do Contrato §3, que hoje diz `lib/**`, passa a nomear hook de `lib/`, provedor de contexto e o próprio `lib/services`. O F-VH-4 não muda: a trava conta o mesmo nome de regra.

**O que o fork toca do que está em andamento.** Fato (verificado): nenhum item `F1-*` e nenhum arquivo do PR-0 toca os dois arquivos de `lib/`. Com a ratificação o nó deixa de estar parado pelo fork. A ordem que passa a valer: o `P0-14` entra no #1474 **antes** do merge. O #1474 está fora de draft e é vermelho (revisor e lote do dono); se entrar no lote sem o `P0-14`, o 9.3 (a) deixa de ser possível, e trocar para (b) ou (c) é decisão do dono, não da sessão. Depois do `P0-14`, a `integration/view-via-hook-borda` avança até a mesma ponta e o #1475 traz a base por merge (§6, item 14). **Feito em 02/12:** o `P0-14` está no #1474 (`3cca8325f`) e a integração está nessa ponta; falta o #1475 (`7d8c9b883`) e a branch da fase 2 trazerem a base por merge. Ao trazer, o merge conflita em um arquivo só, o baseline (verificado em 02/12 por `git merge-tree --write-tree origin/feat/view-via-hook-fase-1 origin/integration/view-via-hook-borda`: 1 conflito, 1 bloco). O bloco tem, do lado da base, as 15 entradas que a fase 1 tirou (4 de `features/interview` e 11 de `pages/`) e, no meio delas, a entrada nova de `lib/dynamicTableFetch.ts`; do lado da fase 1, nada. A resolução é ficar, do bloco, só com a entrada de `lib/dynamicTableFetch.ts`. Conferência: o JSON abre (`JSON.parse`), `grep -c U10-view-via-hook` passa de 149 para 150 no #1475, e `npm run check:arch` sai com exit 0. A trava passa: 150 contra 165 na base.

**O que continua aberto com qualquer opção:**

- `components/**` que não é hook importando serviço por valor: 5 arestas (`components/layout/Navbar.tsx`, `components/widgets/chat/components/DocumentSelector.tsx`, `components/widgets/crm-report/CrmReportWidget.tsx`, `components/widgets/dashboard-grid/dashboard-grid.tsx`, `components/widgets/erp-view/ErpViewWidget.tsx`). É da `U8`, do `MODULE-BOUNDARIES`; não planejo.
- Chamada de rede direta em `lib/`: `lib/context/AuthContext.tsx:72` e `:164` chamam `fetch` (`/auth/me` e `/auth/logout`). `lib/**` está fora da `R2b` e da `U1`. A tela não chega a serviço por aí; é outro assunto, descrito no §11.
- A função comum exportada de dentro de um `use*.ts` (F-VH-1): o `depcruise` não vê símbolo.

### F-VH-10 — Tipos de hook: o que cada um faz, para que serve e a forma em cada pasta (aberto e RATIFICADO em 02/12/2026)

**Origem e autorização (relato da sessão "Luminaris skills audit"; esta sessão não leu o chat do dono).** Sobre a quarta "Lacuna de spec" do #1478 (quais hooks levam a linha "Forma:"), o dono não escolheu opção e respondeu: "Precisamos decidir melhor o que os hooks fazem, pra que fazem e qual a caracteristica em cada local, não?". À pergunta "O planejamento abre o fork dos tipos de hook antes da fase 3?" ele respondeu **"Sim, abre"** (chat, 02/12/2026). A frase abre o fork; não ratifica opção nenhuma e não autoriza código.

**Ratificação (02/12/2026; relato da sessão "Luminaris skills audit", que aplicou o questionário; esta sessão não leu o chat do dono).** Pergunta e rótulo da opção escolhida, como relatados:

| Escolha | Pergunta | Resposta (rótulo) | Opção do fork |
|---|---|---|---|
| 10.1 | "F-VH-10 (tipos de hook, BRIEF do PR #1472), escolha 10.1: como o catálogo de tipos vira regra e o que acontece com a linha "Forma:" dos hooks?" | **"Catálogo fechado (Recomendado)"** | (a) |
| 10.2 | "F-VH-10, escolha 10.2: qual é a forma do que um hook de leitura devolve para a tela?" | **"União, da fase 3 (Recomendado)"**. A opção "Medir antes" estava na cédula e não foi escolhida | (a), na versão em etapas: vale para hook criado da fase 3 em diante; os que existem ficam como conhecidos |
| 10.3 | "F-VH-10, escolha 10.3: quem guarda o indicador de "ocupado" (saving) quando a tela dispara uma escrita pelo hook?" | **"Dono da janela (Recomendado)"** | (b) |
| 10.4 | "F-VH-10, escolha 10.4: o que fazer com o hook que só chama o serviço e não guarda nada (11 hoje, como useRecordActions e useCepLookup)?" | **"Tipo aceito com condições (Recomendado)"** | (a) |
| 10.5 | "F-VH-10, escolha 10.5 (a última do fork): o lugar de cada hook, por pasta, vira regra?" | **"Texto + gate, em etapas (Recomendado)"** | (b), em etapas |

**Confirmação direta (dono, chat desta sessão, 02/12/2026): "Ratifico as cinco".** É a primeira frase do dono sobre o F-VH-10 que esta sessão leu. Ela veio depois do relato acima e não nomeia opção. Esta sessão a lê como as cinco escolhas do fork (10.1 a 10.5), nas opções recomendadas, que são as mesmas do relato; é o mesmo molde do "Ratifico as quatro" do F-VH-8 e do F-VH-9. Não cobre o F-VH-11 (uma escolha) nem o F-VH-12 (três), que seguiam pendentes naquela hora e foram ratificados depois, no mesmo dia, e não traz "executa": o "executa" dos quatro itens continua sendo só o do relato abaixo.

Texto da opção do 10.5 como mostrado ao dono: "O texto por pasta entra no §5.2 e no Contrato §3 (hook com serviço nasce em `features/<x>/hooks/`; `use<V>Logic` não importa serviço; nenhum hook em `components/` nem `pages/`). Depois, em item próprio (TIPOS-PASTA), a U10 só isenta `use*` dentro de pasta `hooks/` em `features/` e `pages/`; `lib/` fica como o F-VH-9 ratificou. Não medido: a regra ainda não rodou no depcruise; 2 hooks de `accounting/governance` iriam ao baseline."

Onde o texto curto da cédula e o corpo do fork diferem, esta sessão segue o corpo do fork, que é o que a opção recomendada descreve (**inferido**: a cédula resume, não emenda). O caso que achei: a cédula diz "nenhum hook em `components/` nem `pages/`", e a tabela do 10.5 diz `features/**/components/` e `pages/`, com `components/ui` (comportamento de UI, sem serviço) e `components/widgets/*/hooks` (não decidido, da `U8`) em linhas próprias.

**"Executa" (mesmo questionário).** Pergunta, de múltipla escolha: "Com o fork F-VH-10 respondido, quais itens do BRIEF FE-VIEW-VIA-HOOK recebem "executa" agora? (Hoje nenhum deles tem; a fase 3 fica para depois do contrato escrito.)" Resposta: **"INV-PUROS,BORDA-FINSVC,TIPOS-CONTRATO e TIPOS-LINHAS"**. "Nenhum agora" não foi marcada. Texto das opções marcadas:

- `INV-PUROS`: "Inventário dos exports puros de `lib/services` (guard, mapper, constante) com proposta de destino. É planejamento: a saída é uma tabela no BRIEF e, se couber, um fork sobre onde mora o módulo puro. Nenhum código muda. Alimenta a 3ª condição do 10.4."
- `BORDA-FINSVC`: "Separa `finance/services/FinanceService.ts` em `finance/utils/saleItemPayload.ts` e `analyticsUrls.ts`; a pasta `services/` some. PR próprio contra a `integration/view-via-hook-borda`, só depois de o #1478 estar nela. Sem mudança de comportamento."
- `TIPOS-CONTRATO` e `TIPOS-LINHAS`: "Reescreve o §5.2 do BRIEF com os tipos e formas ratificados, alinha a frase do Contrato §3 e lista quais das 22 linhas "Forma:" continuam necessárias. Com o 10.5 "Texto + gate", inclui o TIPOS-PASTA (medir a regra no depcruise antes de fixar). É o que destrava a fase 3."

Duas perguntas a mais, no mesmo questionário:

- "Onde entra a frase nova do Contrato §3 (`_ARCHITECTURE-CONTRACT.md`) que o F-VH-10 muda?" Resposta: **"PR próprio de contrato (Recomendado)"** (contra a `integration/view-via-hook-borda`, antes da fase 3; o #1474 não muda).
- "BORDA-FINSVC: a linha 33 de `.claude/skills/_REUSE-CRITERION.md` cita o `FinanceService.ts` como metade de um par de arquivos gêmeos; depois do item, nenhum dos dois existe. O que o item faz com ela?" Resposta: **"Atualiza na mesma mudança (Recomendado)"** (texto da opção no item 14 do §6).

**Limites, como a sessão que relatou os leu** (registrados como leitura dela, não como frase do dono):

- A fase 3 em diante segue sem "executa".
- Tirar a linha "Forma:" de arquivo das fases 1 e 2 segue como item separado, sem "executa"; o `TIPOS-LINHAS` marcado é a tabela neste BRIEF.
- O dono não foi perguntado, e portanto não respondeu, sobre: o `P0-8` (depende do #1468 na `main`), a ordem entre os itens, e a exceção do `CLAUDE.md` §⛔ para o `TIPOS-PASTA` (segue como **inferido** que não precisa, como o 10.5 já dizia).
- O que é código (`BORDA-FINSVC`; a regra do `TIPOS-PASTA` no `.dependency-cruiser.cjs`) e o PR de contrato não são trabalho desta sessão de planejamento: o primeiro comando de cada um está no §12.

O corpo do fork, daqui para baixo, fica como foi escrito na abertura. Onde ele diz "se o dono ratificar", "nenhum tem "executa"" ou "até a ratificação", vale este bloco.

**O que o fork segura.** Da fase 3 em diante (as fases 3 a 7 já não têm "executa") e a quarta lacuna de spec do #1478, que continua pendente até a ratificação. **O que não segura:** o #1474, o #1475 e o #1478 não mudam por causa dele. **Ponto para o dono:** pela letra da `D-2026-10-28-FLUXO-AUTONOMO`, fork novo para o nó inteiro. Leitura desta sessão (**inferido**): `P0-8`, `BORDA-FINSVC` e `INV-PUROS` não criam hook nem mudam forma de hook e poderiam seguir; o `INV-PUROS` alimenta o 10.4 e convém vir antes dele. Como a frase relatada só nomeia a fase 3, isso vai como pergunta junto da ratificação.

**Medida** (ponta do #1478, `8b919d7ca`; os 95 arquivos `use<Nome>.ts(x)` de `my-app` fora de teste). Dois graus diferentes: a classificação dos 95 é por traço mecânico (import de `lib/services` por valor e quais primitivas do React o arquivo usa), feita por script, e é **inferida**; o que digo sobre um hook pelo nome saiu do corpo lido e é **verificado**. Li 18 corpos, 14 inteiros (`useUnitKit`, `useLeadNoShow`, `useLeadAdvance`, `useCepLookup`, `useRecordActions`, `useRelatedTableData`, `usePackageAcceptance`, `useInstalledCrmModules`, `useUserActions`, `useDashboardTables`, `useTablesProbe`, `useDocumentList`, `useExpensesData`, `useValidityNotice`) e 4 em parte (`useExpensesLogic`, `useTheme`, `useChatMessages`, `useLeadTasks`), e as 22 linhas "Forma:" inteiras.

| Traço mecânico (inferido) | Hooks | Com linha "Forma:" |
|---|---|---|
| Importa serviço e não usa nenhuma primitiva do React (função que devolve uma constante do módulo) | 4 | 4 |
| Importa serviço e usa só `useCallback`/`useMemo`/`useRef` | 7 | 2 |
| Importa serviço, não tem estado próprio e usa outros hooks do projeto | 7 | 0 |
| Importa serviço e tem estado próprio, sem `useEffect` | 7 | 2 |
| Importa serviço e tem estado próprio e `useEffect` | 45 | 14 |
| Não importa serviço por valor | 25 | 0 |
| **Total** | **95** (70 com serviço) | **22** |

O que a leitura mostrou:

1. **Nenhum hook lido tem a forma literal do §5.2, nem a referência dele.** O `useUnitKit` tem um quarto membro (`none`), o membro `error` não leva mensagem, o dado se chama `kit` e não `data`, `enabled` é obrigatório, e recarregar uma unidade já carregada não volta para `loading`. A união aparece em 4 dos 95 (inferido), e as duas que li diferem entre si: o `useValidityNotice` usa o discriminante `status`, tem `idle`, e devolve `{ state, reload }` com a união aninhada.
2. **Três textos, três formas.** O Contrato §3 (linha 209 em `3cca8325f`) diz que a tela recebe "o estado (`data`, `loading`, `error`) e as ações", campos soltos. O §5.2 deste BRIEF diz união. A referência do §5.2 é uma terceira forma.
3. **Leitura com campos soltos é a maioria, e os nomes variam.** Para "carregando": `loading`, `isLoading`, `listLoading`. Para a falha: `error`, `loadError`, `loadFailed`. Para recarregar: `reload`, `refetch`. (Lidos em corpo ou em linha "Forma:".)
4. **Os motivos que as linhas "Forma:" dão para não usar a união são dois.** Um é de comportamento: a lista anterior fica na tela enquanto a nova carrega (`useCrmReports`, `useLeadConvert`, `useOpportunityCreate`). O outro é de tamanho do diff: "como a tela já lia", "o hook só mudou de arquivo" (`useCrmTables`, `useDashboardSidebar`, `useReportTemplates`, `useTableData`). O primeiro a união resolve sem campo solto, como o `useUnitKit` já faz (fica em `loaded` durante a recarga). O segundo é escolha entre diff menor e forma única.
5. **O "ocupado" da escrita quase nunca cabe no hook.** Das 22 linhas, 11 dizem que a ação não guarda `saving`, quase sempre porque a janela de "salvando" da tela cobre mais que a chamada: a recarga, o fechamento do modal, o `onCreated`, ou é por linha. Onde o hook guarda, o nome também varia: `saving` (`useUserActions`), `advancing` (`useLeadAdvance`, que roda dentro da janela o `afterAdvance` que a tela passa), `removing` (`useDocumentList`), `isSendingMessage` (`useChatMessages`).
6. **Onze hooks com serviço não guardam nada** (as duas primeiras linhas da tabela). Li sete. Três só repetem o método do serviço, com o tipo tirado dele (`useRecordActions`, com `Parameters<…>` e `ReturnType<…>` nas quatro ações; `useCepLookup` e `useDashboardTables`, com `ReturnType<…>` na saída). Três têm assinatura própria e algum trabalho: `useRelatedTableData` (chave vazia devolve `[]`, erro vira `Error` com mensagem), `useTablesProbe` (devolve `boolean`) e `usePackageAcceptance` (monta o input com o `toAcceptanceInput` do serviço, e a tela não importa o mapper). `useLeadNoShow` usa o tipo de `@/types/contracts`. Vieram do F-VH-3 (a): a tela não importa serviço, e quem precisa disparar uma escrita num clique recebe a ação de um arquivo `use*`.
7. **A linha "Forma:" não marca o conjunto dos desvios.** As 22 nasceram todas na fase 2. `useDashboardTables` e `useTablesProbe`, da fase 1, desviam do §5.2 e não têm a linha (o segundo explica o desvio em outras palavras).
8. **Onde meus números diferem do relato que abriu o fork** (os dele são de regex, sem leitura de corpo, como ele mesmo disse): as "18 ações ou consultas sem estado" batem em número com 11 hooks que não guardam nada mais 7 de composição, que não têm estado próprio mas devolvem o estado dos hooks que usam (se são os mesmos 18, não conferi); e há hook que lê e escreve no mesmo arquivo, que a contagem dele não separa: `useDocumentList` (indicador `removing`) e `useLeadTasks` (sem indicador).

**Tabela 1 — tipos de hook que existem hoje.** As quatro colunas são o que o dono pediu. Os exemplos são só de corpos lidos.

| Tipo | O que faz | Para que serve | Forma hoje | Exemplos lidos |
|---|---|---|---|---|
| **Leitura** | Chama o serviço ao montar ou quando a chave muda, guarda o resultado, descarta a resposta que chegou atrasada e oferece recarga | A tela mostra dado do servidor sem chamar serviço nem guardar "carregando" e "erro" | União em 4 (inferido); campos soltos, com nomes que variam, nos demais; um devolve o valor direto, com um padrão enquanto carrega | `useUnitKit`, `useValidityNotice`, `useInstalledCrmModules` |
| **Leitura com ações** | O mesmo, mais as escritas sobre o dado que carregou | Uma lista ou painel que a própria tela altera | Campos soltos mais funções; indicador próprio em um, nenhum no outro | `useDocumentList`, `useLeadTasks` |
| **Ação com estado** | Escreve quando a tela pede e guarda o "ocupado" (e às vezes o que a tela faz depois) | Botão ou formulário que precisa travar enquanto envia | Indicador com nome que varia | `useLeadAdvance`, `useUserActions` |
| **Ação sem estado** | Devolve funções estáveis que chamam o serviço; não guarda nada | A tela dispara uma escrita ou uma consulta num clique ou dentro do próprio efeito e cuida ela mesma do "ocupado" | Constante do módulo ou `useCallback` com `[]` | `useRecordActions`, `useCepLookup`, `usePackageAcceptance`, `useRelatedTableData`, `useLeadNoShow`, `useDashboardTables`, `useTablesProbe` |
| **Composição** | Junta outros hooks, soma os estados deles e acrescenta uma ação | Uma view que precisa de tabela, relações e uma escrita num lugar só | Objeto com os campos dos hooks que usa | `useExpensesData` |
| **Estado de tela** (sem serviço) | Guarda filtro, ordenação e página; recebe o dado pronto | Tirar da View a lógica de interação | Livre | `useExpensesLogic` |
| **Infra** (sem serviço) | Tema, tradução, foco, guarda de requisição, sensores | Comportamento comum a várias telas | Livre | `useTheme` |

**Tabela 2 — o que mora em cada pasta hoje** (total de hooks / com serviço; contagem do script, inferida).

| Pasta | Hooks | O que mora ali | Regra que já existe |
|---|---|---|---|
| `features/<x>/hooks/` (`crm` 24/21, `dashboard` 7/7, `accounting` 4/4, `interview` 4/4, `users` 4/4, `documents` 2/2) | 45/42 | A casa do hook com serviço: leitura, ação e composição da feature | Contrato §3 ("Pode"); F-VH-7 (a): hook de página vai para `features/<x>/hooks/` |
| `features/dashboard/category-views/<v>/hooks/` (`finance` 17/10, `kanban` 3/3, cinco views com 2/1, `shared` 5/2) e `features/dashboard/shared/hooks` (2/1) | 37/21 | O par `use<V>Data` (com serviço; em seis, composição sobre `useTableData`) e `use<V>Logic` (sem serviço, estado de tela) | Nenhuma regra escreve o par. `useKanbanLogic` importa o `DynamicTableService` e chama `updateRecord` (linhas 6, 174 e 177; verificado por `git grep`, corpo não lido) |
| `features/accounting/governance` (2/2) e `features/accounting/lib` (1/0) | 3/2 | Hook fora de pasta `hooks/` | O Contrato aceita hook em qualquer lugar de `features/<x>/**` fora de `components/` |
| `lib/hooks` | 2/0 | Infra | O Contrato e o F-VH-9 9.2 (b) permitem hook com serviço em `lib/`; hoje não há nenhum |
| `components/ui` | 2/0 | Comportamento de UI (foco, modal de confirmação) | Sem serviço, nada a cobrar |
| `components/widgets/*/hooks` | 6/5 | Os hooks do chat, com serviço | Fora do alcance da `U10`, que cobra `pages/`, `features/` e `lib/`. É território da `U8`, do `MODULE-BOUNDARIES` (abaixo) |
| `features/**/components/` e `pages/` | 0 | Nada | O Contrato não aceita hook em `components/`; o gate deixaria passar pelo nome (limite declarado no `P0-1`) |

**10.1 O catálogo vira regra, e o que acontece com a linha "Forma:"** (responde à quarta lacuna de spec do #1478)

- **(a) Catálogo fechado no §5.2.** A Tabela 1 (tipos), com a forma que o 10.2 a 10.4 fixarem, passa a ser o §5.2. A Tabela 2 (pastas) é retrato de hoje; o que dela vira regra é o 10.5. Hook que cabe num tipo não declara nada. A linha "Forma:" fica só para o hook que desvia da forma do seu tipo, e diz o motivo. Hook que não cabe em tipo nenhum é lacuna de spec: a sessão registra e pausa, não inventa tipo.
- **(b) O mesmo, mais uma linha `Tipo:` em todo hook com serviço.**
- **(c) Sem catálogo.** O §5.2 fica como está e a linha "Forma:" continua livre.
- **Recomendação: (a).** A regra passa a morar num lugar só (o §5.2), e a linha no arquivo volta a ser exceção com motivo.
- **O que (b) deixa aberto:** cerca de 70 linhas a acrescentar, das quais as dos hooks das fases 1 e 2 mexem em arquivo que o relato diz que não muda; e linha que ninguém confere envelhece. Conferir a linha por máquina é aparato novo e pede exceção expressa no §⛔ do `CLAUDE.md`, como o F-VH-4 pediu. **O que (c) deixa aberto:** o estado que gerou a lacuna (22 linhas, cada uma descrevendo o desvio a seu modo, e desvios sem linha).
- **Vale para (a) e (b):** nada confere o tipo nem a forma por máquina; é item de revisão. O gate continua vendo só o nome do arquivo.

**10.2 Forma da leitura**

- **(a) União, como forma única dos hooks de leitura novos, com o §5.2 corrigido para caber na própria referência.** Discriminante `state`; membros mínimos `loading`, `error` e `loaded`; membro a mais é permitido quando a tela tem um estado a mais (`none`, `idle`); o nome do campo do dado é livre; recarregar dado já carregado fica em `loaded` (com `reloading` opcional), que é o que mantém a lista anterior na tela; `reload` fica fora da união. Desvio aceito, com a linha "Forma:": hook que guarda mais de um recurso independente, e valor direto, com um padrão enquanto carrega, quando a tela não tem estado de carga nem de erro (`useInstalledCrmModules`). "A tela já lia assim" deixa de ser motivo para hook novo.
- **(b) Duas formas, com critério escrito.** União quando o hook guarda um recurso só e o estado dele troca o conteúdo da tela; campos soltos com nomes fixos (`loading`, `error`, `reload`) quando guarda mais de um recurso ou quando só mudou de arquivo. Nenhuma das duas pede a linha "Forma:".
- **(c) Campos soltos com nomes fixos, forma única.** É o texto literal do Contrato §3 e a forma da maioria dos hooks que já existem.
- **Recomendação: (a).** Estado impossível não se escreve ("carregando" com erro, dado sem ter carregado), e o motivo de comportamento que a fase 2 deu para o campo solto a união corrigida atende. Versão em etapas: vale para hook criado da fase 3 em diante; os hooks de leitura que já existem com campo solto ficam como estão, listados como conhecidos, e converter é item à parte.
- **Custo de (a), dito sem desconto:** nas fases 3 a 7 cada item deixa de só mudar a chamada de lugar e passa a reescrever os `if` de carga e erro da tela, em tela fiscal e contábil. O teste que já existe e a conferência em build de produção (§4.4) cobrem isso, mas o diff por item cresce.
- **O que (b) deixa aberto:** duas formas, e o critério se discute caso a caso na revisão. **O que (c) deixa aberto:** os quatro hooks de união, entre eles a referência do §5.2, viram a exceção, e o estado impossível continua escrevível.
- **Com qualquer opção:** a frase do Contrato §3 e o §5.2 passam a dizer a mesma coisa (hoje não dizem).
- **Não medido (§9, item 8):** quantas telas das fases 3 a 7 guardam mais de um recurso, ou já mantêm o dado antigo durante a recarga. Não li nenhum painel de `features/accounting` (regra 2 da sessão). O dono pode pedir essa medida, por amostra da fase 3, antes de ratificar o 10.2.

**10.3 A ação e o "ocupado"**

- **(a) O hook sempre guarda o indicador (`saving`).** É o §5.2 de hoje.
- **(b) A ação sempre devolve a Promise; o indicador mora com quem é dono da janela.** O hook guarda quando a janela cobre só a chamada (ou as chamadas) dele: nome `saving`, ou um por ação (`removing`, `uploading`) quando o hook separa. A tela guarda quando a janela cobre mais que a chamada: recarga, fechamento, `onCreated`, por linha. O hook não recebe da tela o que rodar depois do envio (o `afterAdvance` do `useLeadAdvance` fica como conhecido).
- **(c) O hook nunca guarda indicador.**
- **Recomendação: (b).** É o que as 11 linhas "Forma:" de escrita já descrevem, e não muda comportamento (§4.1). Por esse motivo nenhuma delas precisa mais existir.
- **O que (a) deixa aberto:** ou a tela guarda um segundo indicador para o resto da janela, ou o hook passa a rodar o que é da tela, como o `afterAdvance`. **O que (c) deixa aberto:** todo botão simples repete o `useState` na tela. **O que (b) deixa aberto:** duas telas da mesma ação guardam cada uma o seu "ocupado".

**10.4 O hook que não guarda nada** (os 11 das duas primeiras linhas da medida; liga-se ao `INV-PUROS`, §6, item 13)

- **(a) Tipo aceito, "ação sem estado", com condições.** (1) Ações nomeadas, com entrada e saída declaradas em tipo de `@/types/contracts/**` ou da feature, não com `Parameters<…>`/`ReturnType<…>` do serviço; nunca o objeto do serviço (o §5.2 já diz). (2) Identidade estável: constante do módulo ou `useCallback` com `[]`. (3) Guard, mapper e constante do serviço não passam por ele: vão para onde o `INV-PUROS` definir. Os que já existem e falham na condição 1 (`useRecordActions`, `useCepLookup`, `useDashboardTables`, lidos; os quatro que não li são `useSaleActions`, `useFieldCustomization`, `useSetupActions` e `useUserLookup`) ficam como conhecidos, sem mudança agora.
- **(b) Contenção com destino.** Não se cria hook novo sem estado quando um hook de leitura ou de ação da mesma tela pode levar a chamada; os 11 ficam listados como débito, sem tipo próprio.
- **(c) Reabrir o F-VH-3 e nomear no Contrato um chamador que não é hook** (um módulo de ações reconhecido por pasta e sufixo, como o carregador de servidor, isento na `U10`).
- **Recomendação: (a).** A tela genérica (botão de criar registro de qualquer tabela) não tem hook de leitura que leve a escrita; o tipo existe de fato e a condição 1 é o que dá sentido à camada: a tela depende de uma ação com nome e tipo da feature, não do formato do serviço.
- **O que (a) deixa aberto:** o nome `use*` promete comportamento de React que o arquivo não tem (não pode ser chamado dentro de um handler); as três condições são item de revisão, o gate não confere; para o hook que só repete o método, o único efeito mecânico da camada é passar na `U10`. **O que (b) deixa aberto:** a tela genérica continua precisando de um, e sem tipo nem condição ele nasce de qualquer jeito. **O que (c) deixa aberto:** um quarto chamador de serviço no Contrato, a mesma cegueira do nome de arquivo, e reabre o que "Regra estrita" fechou em 01/12: a tela chamaria o serviço por uma função importada, com outro nome.

**10.5 A regra por pasta** (a metade "em cada local" da pergunta do dono; a Tabela 2 é o retrato, esta escolha diz o que dela vira regra)

O texto por pasta que as opções (a) e (b) escrevem:

| Pasta | O que mora ali | Já é regra hoje? |
|---|---|---|
| `features/<x>/hooks/` | Todo hook da feature que importa serviço (leitura, leitura com ações, ação com ou sem estado, composição), e o estado de tela da feature | Em parte: o Contrato aceita hook em qualquer lugar de `features/<x>/**` fora de `components/`; o F-VH-7 (a) manda o hook de página para cá |
| `features/dashboard/category-views/<v>/hooks/` | O par: `use<V>Data` importa serviço ou compõe quem importa; `use<V>Logic` é estado de tela e não importa serviço | Não. É o que 7 dos 8 `use<V>Logic` já fazem (contagem do script, inferida); o `useKanbanLogic` importa serviço e fica como conhecido |
| `features/<x>/**` fora de `hooks/` e de `components/` | Hook sem serviço (tradução, utilitário da feature). Hook novo com serviço não nasce aqui | Não. Os dois de `features/accounting/governance` ficam como conhecidos |
| `lib/hooks` | Infra comum a mais de uma feature | O F-VH-9 9.2 (b) já permite hook com serviço em `lib/`; este fork não mexe nisso. Hoje não há nenhum |
| `components/ui` | Comportamento de UI, sem serviço | Não está escrito; nenhum hook dali importa serviço hoje |
| `components/widgets/*/hooks` | Não decido: é da `U8`, do `MODULE-BOUNDARIES` (§11) | — |
| `features/**/components/` e `pages/` | Nenhum hook | Sim (Contrato §3; F-VH-7 (a)) |

- **(a) O texto acima entra no §5.2 e no Contrato §3, cobrado em revisão.** Sem regra nova no gate. O Contrato hoje aceita hook em qualquer lugar de `features/<x>/**` fora de `components/`; a linha "hook novo com serviço não nasce fora de `hooks/`" aperta essa frase, e por isso ela é emendada junto.
- **(b) O mesmo texto, e o gate passa a ver a pasta.** A isenção de hook da `U10`, que hoje é pelo nome do arquivo (`use*.ts(x)` em qualquer lugar), passa a valer, em `features/` e `pages/`, só para `use*.ts(x)` dentro de uma pasta `hooks/` que não esteja debaixo de `components/`. **Em `lib/` a isenção fica como o F-VH-9 9.2 (b) ratificou** (`use*` em qualquer lugar de `lib/`): este fork não estreita escolha ratificada. É regra do `check:arch` que já existe, no molde da `U11`; os hooks com serviço fora de `hooks/` entram no baseline como conhecidos. Fecha, em `features/` e `pages/`, o limite que o `P0-1` declarou: hoje um `use*.ts` dentro de `components/` que importe serviço passa no gate.
- **(c) Pasta sem regra.** A Tabela 2 fica como retrato e o lugar do hook continua livre dentro do que o Contrato já diz.
- **Recomendação: (b), em etapas.** O texto de (a) entra junto com o `TIPOS-CONTRATO`; a regra no gate é item próprio (`TIPOS-PASTA`), que começa rodando a forma candidata no `depcruise` real antes de fixar o texto, como o F-VH-9 fez. A regra passa a morar onde é cobrada, e o lugar deixa de depender de quem revisa.
- **Não medido:** não rodei a forma de (b) no `depcruise`. Pela contagem do script (inferida), dos 70 hooks com serviço, 63 estão em pasta `hooks/` dentro de `features/`, 2 estão em `features/accounting/governance` (entrariam no baseline; quantas arestas, não contei) e 5 em `components/widgets`, que a `U10` não cobra. A regra estreitada aumenta a contagem da `U10` no baseline, e a trava do F-VH-4 compara essa contagem com a da base do PR; como o PR do `TIPOS-PASTA` passa por ela não conferi, e é ponto do "executa". Que uma regra a mais dentro do `check:arch` que já existe não peça exceção nova do `CLAUDE.md` §⛔ é **inferido** (a `U10` e a `U11` entraram assim, sob a exceção de 13/10); se o dono entender diferente, (b) pede a exceção expressa, como o F-VH-4 pediu. **Medido em 02/12, depois da ratificação (§5.8):** são 3 arestas, dos dois hooks de `governance`, nas duas pontas; nenhum hook debaixo de `components/` importa serviço. Como o PR da regra passa pela trava é o fork F-VH-11 (pendente quando esta linha foi escrita; ratificado depois, em 02/12, na opção (a)). O ponto do §⛔ continua inferido: não foi perguntado ao dono.
- **O que (a) deixa aberto:** o limite do `P0-1` continua (o gate aceita qualquer arquivo `use*`), e o lugar vira item de revisão. **O que (b) deixa aberto:** o gate vê a pasta e o nome, não o tipo: um `use<V>Logic` que importe serviço dentro de `hooks/` passa, e o par continua item de revisão; um arquivo chamado `use*` dentro de `hooks/` que não seja hook também passa; em `lib/` nada muda (um `use*` em qualquer pasta de `lib/` segue isento, como ratificado); os dois hooks de `governance` ficam no baseline até alguém movê-los. **O que (c) deixa aberto:** a metade "em cada local" da pergunta fica sem resposta, e a fase 3 (82 arquivos de `features/accounting`) cria hooks sem lugar definido além de "fora de `components/`".

**Itens do fork** (texto da abertura; o estado em 02/12 está no bloco de ratificação acima: `TIPOS-CONTRATO` e `TIPOS-LINHAS` com "executa", e o `TIPOS-PASTA` incluído no mesmo "executa" só na parte de medir):

- **`TIPOS-CONTRATO`:** reescrever o §5.2 deste BRIEF com a Tabela 1 e as formas ratificadas e, com o 10.5 (a) ou (b), o texto por pasta do 10.5 (a Tabela 2 fica como retrato datado); e alinhar o Contrato §3: a frase da linha 209 ("recebem do hook o estado (`data`, `loading`, `error`) e as ações") com o 10.2 e, com o 10.5 (a) ou (b), o trecho que hoje aceita hook em qualquer lugar de `features/<x>/**` fora de `components/`. **Ponto que o "executa" tem de dizer:** onde entra a frase do Contrato. Recomendação desta sessão: PR próprio de contrato contra a `integration/view-via-hook-borda`, antes da fase 3; não o #1474, que já espera o revisor. `_ARCHITECTURE-CONTRACT.md` é choke point com o `MODULE-BOUNDARIES` (§10).
- **`TIPOS-LINHAS`:** tabela, neste BRIEF, de quais das 22 linhas "Forma:" continuam necessárias com as opções ratificadas. Tirar linha de arquivo das fases 1 e 2 é item separado, com "executa" próprio: o relato diz que o #1478 não muda.
- **`TIPOS-PASTA`** (só com o 10.5 (b)): medir no `depcruise` a isenção de hook da `U10` estreitada à pasta `hooks/`, escrever a regra, o baseline e a prova, no molde do `P0-14`. Edita `my-app/.dependency-cruiser.cjs` e o baseline, que são choke point com o `MODULE-BOUNDARIES` (§10).

**O que continua aberto com qualquer opção:**

- Os 5 hooks de `components/widgets` que importam serviço. A `U10` não os alcança. A `U8` proposta no `ADR-MODULE-BOUNDARIES` (§3) cobra `components/` → `lib/services` sem isentar hook: ligada como está escrita, pega os 5. Se o plano daquele nó conta com isso, não li; é nó vizinho e não decido (§11).
- O gate vê nome de arquivo (com o 10.5 (b), também a pasta), não tipo nem forma.
- O par `use<V>Data`/`use<V>Logic` das category-views: só vira regra escrita com o 10.5 (a) ou (b), e mesmo assim cobrado em revisão, não pelo gate.

### F-VH-11 — Como a regra do `TIPOS-PASTA` passa pela trava do F-VH-4 (aberto e RATIFICADO em 02/12/2026)

**Ratificação (dono, chat desta sessão, 02/12/2026): "Ratifico as recomendadas nos três forks".** Vale a 11.1 (a): o PR da regra do `TIPOS-PASTA` também move `useGovernedSave.ts` e `useActiveAssignment.ts` para uma pasta `hooks/`; nada entra no baseline da `U10`, e a trava do F-VH-4 fica como está. A frase não traz "executa": o item da regra continua sem ele (§12.1, item 4). O texto abaixo fica como foi escrito antes da resposta; onde ele diz que nenhuma opção está ratificada, é o estado daquela hora.

**O que a (a) deixou aberto, e a frase não fixa** (o texto da opção diz: "qual das duas é detalhe que a ratificação pode fixar"). São dois pontos para o "executa" do item; esta sessão não escolhe.

- **A pasta.** Recomendada: `features/accounting/hooks/`. Ela existe (em `8b919d7ca` tem `useAccountingData`, `useUnitAccountingActivation`, `useUnitKit` e `useY600Vigencias`; `git ls-tree`, **verificado**) e é a forma `features/<x>/hooks/` que o §5.2.4 e a frase do §5.2.6 nomeiam. Alternativa: `features/accounting/governance/hooks/`, pasta nova ao lado dos painéis de governança que usam os dois; é uma pasta `hooks/` aninhada, que o §5.2.4 não nomeia, e pede conferir que a regra do §5.8 a aceita (**não medido**).
- **A ordem dos commits.** Recomendada: o movimento num commit anterior ao da regra, os dois com o `check:arch` verde. Com a regra antes, o commit do meio fica vermelho.

**Origem.** A medida do `TIPOS-PASTA` (§5.8), feita com o "executa" de 02/12 (relato). O 10.5 do F-VH-10 já dizia, no "Não medido": "como o PR do `TIPOS-PASTA` passa por ela não conferi, e é ponto do 'executa'". O "executa" que veio cobre medir, e a medida mostrou a colisão. **Nenhuma opção abaixo está ratificada.**

**O que está em jogo.** Duas escolhas ratificadas não cabem juntas, pela letra:

- O 10.5 (b): "os hooks com serviço fora de `hooks/` entram no baseline como conhecidos".
- O F-VH-4 (desde 20/12/2026 vale para toda regra dos dois baselines): o baseline da `U10` só encolhe, e `scripts/baseline-so-encolhe.mjs` reprova o PR em que a contagem cresce. Não tem exceção nem chave de dispensa (lido).

A regra por pasta, escrita como emenda da `U10`, põe **3 entradas a mais** no baseline (§5.8, verificado nas duas pontas). O PR que só traz a regra reprova.

**11.1 — O caminho.**

- **(a) O PR da regra também move os dois hooks para uma pasta `hooks/`.** `useGovernedSave.ts` e `useActiveAssignment.ts` saem de `features/accounting/governance/` e vão para `features/accounting/governance/hooks/` (pasta nova) ou `features/accounting/hooks/` (existe); qual das duas é detalhe que a ratificação pode fixar. Nada entra no baseline, e a trava não muda. Custo: troca de import em quem usa os dois. Na ponta `8b919d7ca`, por `git grep`, `useActiveAssignment` aparece em 7 arquivos (1 teste) e `useGovernedSave` em 5 (1 teste) (**inferido**: contagem por nome, não reli cada import). Diverge da letra do 10.5 (b) num ponto: os dois hooks deixam de ser "conhecidos" e passam a cumprir a regra.
- **(b) Regra com nome próprio (`U12`, por exemplo), em vez de emenda da `U10`.** A `U10` fica como está. A regra nova cobra, em `features/` e `pages/`, o `use*.ts(x)` fora de pasta `hooks/` que importa serviço por valor. As 3 arestas entram no baseline com o nome novo, fora da contagem da trava. Segue a letra de "entram no baseline como conhecidos"; diverge de "a `U10` só isenta `use*` dentro de pasta `hooks/`". Custo: o baseline da regra nova não tem trava de "só encolhe" (a do F-VH-4 é só da `U10`, por exceção expressa do `CLAUDE.md` §⛔), e os 3 conhecidos ficam até alguém mover.
- **(c) A regra entra num PR que tira pelo menos 3 entradas da `U10`** (um PR de fase da migração). As 3 entram como conhecidas e a trava passa, porque ela compara contagem. Segue a letra das duas escolhas. Custo: a trava deixa de ver a troca (3 que entram escondidas atrás das que saem), e a regra fica presa a uma fase que ainda não tem "executa".
- **(d) Mudar a trava** para aceitar o crescimento (lista de dispensa, ou comparar por aresta). É mais do que foi ratificado no F-VH-4, enfraquece a única trava mecânica do baseline e mexe em aparato que o `CLAUDE.md` §⛔ só admite por exceção expressa.
- **Recomendação: (a).** É a que resolve a causa: a regra entra sem conhecido nenhum, a trava fica como o dono ratificou, e os dois hooks passam a morar onde o §5.2.4 diz que hook com serviço mora. (b) e (c) guardam os 3 como dívida; (d) troca a trava pela conveniência de um PR.
- **O que (a) deixa aberto:** qual das duas pastas; e se o movimento vai no mesmo commit da regra ou num anterior (com a regra antes, o `check:arch` do commit intermediário fica vermelho). **O que (b) deixa aberto:** dívida sem trava, e duas regras para o mesmo assunto. **O que (c) deixa aberto:** os 3 conhecidos, e a regra sem data. **O que (d) deixa aberto:** o precedente de afrouxar a trava.

**O que este fork segura, e o que não (leitura desta sessão, inferido).** Segura: só o item da regra do `TIPOS-PASTA` (o `.dependency-cruiser.cjs`, o teste dela, a linha 221 do Contrato §3 e o "Limite da regra" do `ADR-ARCH-BOUNDARIES`), que além disso não tem "executa". Não segura: o PR de contrato do F-VH-10 (o texto por pasta do §5.2.6 é cobrado em revisão e não depende do gate), o `BORDA-FINSVC`, a tabela do `TIPOS-LINHAS` e o F-VH-12. Pela letra da `D-2026-10-28-FLUXO-AUTONOMO` ("fork novo para o nó e vira pergunta"), a leitura estrita é que o nó para até a resposta; qual das duas vale é do dono.

**Não medido.** A variante com os dois hooks já movidos; as outras regras do `depcruise` depois do movimento; se a fase 3, que mexe em `features/accounting`, já moveria os dois por conta própria (a fase 3 não tem BRIEF de item por item, e não li os painéis).

### F-VH-12 — Onde mora o módulo puro (aberto e RATIFICADO em 02/12/2026)

**Ratificação (dono, chat desta sessão, 02/12/2026): "Ratifico as recomendadas nos três forks".** Valem: 12.1 (a), o módulo puro mora em `my-app/lib/domain/<domínio>.ts`, um arquivo por domínio de serviço; 12.2 (a), as 9 funções puras vão para o mesmo destino; 12.3 (a), mover é item próprio, antes da fase 3 (`PUROS-MOVER`, §6, item 15), em PR próprio contra a `integration/view-via-hook-borda`. A frase não traz "executa" para o `PUROS-MOVER`. O texto abaixo fica como foi escrito antes da resposta; onde ele diz que nenhuma opção está ratificada, é o estado daquela hora.

**Dois pontos de leitura.** (1) O texto da 12.1 (a) dizia "o nome da pasta é proposta; quem escolhe é o dono". A frase ratifica a opção como escrita, e esta sessão lê `lib/domain` como aceito (**inferido**); se o dono quiser outro nome, é uma palavra no "executa" do item. (2) `webhookUrlFor`: a "Proposta" e a "Alternativa" do 12.2 estão fora da linha "Recomendação", e esta sessão não lê a frase como resposta a elas. Fica como ponto do "executa" do `PUROS-MOVER` (30 ou 31 símbolos a mover).

**Origem e autorização para abrir.** O item 13 (`INV-PUROS`) recebeu "executa" em 02/12 (relato), e o texto da opção marcada diz: "a saída é uma tabela no BRIEF e, se couber, um fork sobre onde mora o módulo puro". A opção que criou o item já deixava o lugar com o dono ("não avaliado, o planejamento propõe"). O inventário está no §5.6; este fork é a pergunta que sai dele. **Nenhuma opção abaixo está ratificada.**

**O que está em jogo.** 31 símbolos de 14 arquivos de serviço que não fazem I/O e que tela ou hook usa por valor: 18 constantes de domínio, 4 guards de tipo e 9 funções puras (§5.6). Hoje 29 deles são importados por tela direto do serviço, todos em `features/accounting`: 22 pares tela → serviço, 4 só por causa deles e 18 junto com chamada de I/O. A condição 3 do 10.4 (a), ratificada, diz que guard, mapper e constante do serviço não passam pelo hook. Falta dizer onde ficam.

**12.1 — O lugar.**

- **(a) Pasta nova em `lib/`, fora de `lib/services`: `my-app/lib/domain/<domínio>.ts`**, um arquivo por domínio de serviço (`lalur.ts`, `fixedAssets.ts`, `collectionCharges.ts`…). Serviço, hook e tela importam dele. O gate não muda: a `U10`, depois do `P0-14`, já impede módulo de `lib/` de importar serviço por valor, e a `U2` já o impede de importar `features/`. O nome da pasta é proposta; quem escolhe é o dono. Custo: até 14 arquivos novos, e o tipo que cada símbolo usa (a união de status, por exemplo) tem de vir junto ou de `@/types/contracts`, para o módulo puro não depender do serviço.
- **(b) Dentro da feature**: `features/accounting/lib/<domínio>.ts` (a pasta existe) para os 29 da contabilidade e `category-views/finance/utils/` para os 2 da fase 2. Sem pasta nova. Só serve para símbolo que o serviço não usa, porque `lib/` não importa `features/` (`U2`): hoje são 30 dos 31; `PIX_EXPIRY_PRESETS`, que o mapper do serviço usa, ficaria no serviço ou duplicado. Símbolo que duas features usem não tem lugar nesta opção (hoje não há; não medido para as fases que faltam).
- **(c) Arquivo irmão dentro de `lib/services`, com sufixo próprio** (`lalur.constants.ts`, por exemplo), isento no `to` da `U10`. Fica ao lado do serviço e ele importa sem volta. Muda a regra do gate, e `lib/services` deixa de significar "módulo que fala com a rede": o gate passa a confiar no sufixo, como já confia no nome `use*` (o limite que o `P0-1` declarou). Pede medida no `depcruise` antes de fixar.
- **Excluída:** entregar pelo hook. Contradiz a condição 3 do 10.4 (a).
- **Recomendação: (a).** É a única em que os três importadores (serviço, hook e tela) usam o mesmo arquivo sem mexer no gate, e a pasta diz o que o módulo é. (b) resolve quase tudo hoje e deixa um símbolo partido; (c) troca uma fronteira por pasta por uma fronteira por nome de arquivo.
- **O que (a) deixa aberto:** nada impede, por máquina, que um módulo de `lib/domain` faça I/O por `fetch` direto (a `U1` não olha `lib/`; mesmo achado do `AuthContext.tsx`, §11); é item de revisão. **O que (b) deixa aberto:** o símbolo que o serviço também usa, e o que duas features dividirem. **O que (c) deixa aberto:** o sufixo vira convenção que só a revisão confere.

**12.2 — Função pura de domínio que a tela chama (9).** A opção que o dono escolheu no item 10 nomeia guard, mapper e constante. Estas nove não são nenhum dos três: `methodsFor`, `feeCheck`, `toCents`, `chargeBanner`, `docTypeFor`, `percentToBp`, `bpToPercent`, `patchTargets` e `webhookUrlFor`.

- **(a) Mesmo destino do guard e da constante** (o módulo puro do 12.1); a tela chama direto.
- **(b) Ficam no serviço e chegam à tela pelo hook**, que devolve a função ou o valor já calculado. `toCents` e `percentToBp` são conversões de formulário usadas por 3 telas cada: por hook, cada tela ganha um repasse, que é o que a condição 3 do 10.4 quis fechar para guard e constante.
- **Recomendação: (a).**
- **`webhookUrlFor`, nas duas opções:** o valor padrão de um argumento chama `multipartBaseUrl()`, de `lib/services/multipart` (lido pela assinatura; não li o corpo). Proposta: fica no serviço e o hook entrega a URL pronta, como dado. Alternativa: vai ao módulo puro com a base como argumento obrigatório. Com a proposta, são 30 os símbolos a mover, não 31.

**12.3 — Quando mover.**

- **(a) Item próprio, antes da fase 3 (`PUROS-MOVER`).** Um commit por arquivo de serviço, sem mudança de comportamento: move os símbolos, troca o import em tela, hook, teste e no próprio serviço quando ele usa, e tira do baseline as arestas que somem (as 4 telas que só importam puro; **inferido**, confere-se no commit). PR próprio contra a `integration/view-via-hook-borda`, com "executa" próprio. As fases 3 a 7 já encontram o módulo no lugar.
- **(b) Junto com o item de cada tela, nas fases 3 a 7.** Sem PR a mais. O mesmo símbolo é importado por até 4 telas: o primeiro item que o tocar move, e os outros passam a depender da ordem dentro da fase.
- **Recomendação: (a).**

**O que este fork segura, e o que não (leitura desta sessão, inferido).** Segura: o item de mover, que não existe sem o lugar; nas fases 3 a 7, de onde as 22 telas do §5.6 importam o símbolo puro; e tirar o repasse de `useValidityNotice` e `useSalePaymentOptions`. Não segura: o PR de contrato do F-VH-10 (a frase diz que o export puro não passa pelo hook e aponta o catálogo do §5.2, sem nomear pasta), o `BORDA-FINSVC`, a tabela do `TIPOS-LINHAS` e a medida do `TIPOS-PASTA`. Pela letra da `D-2026-10-28-FLUXO-AUTONOMO` ("fork novo para o nó e vira pergunta"), a leitura estrita é que o nó para até a resposta; qual das duas vale é do dono. A fase 3 já não tem "executa", então nenhum trabalho em curso depende disso hoje.

**Não medido.** Se o módulo puro cria ciclo (`U7`) quando importa tipo do serviço e o serviço importa valor dele; como cada painel de `features/accounting` usa os símbolos (não li nenhum); os testes que importam 8 dos 31 e para onde vão; `lib/cnpj.ts`, que pelo nome é um módulo puro já em `lib/`, não foi lido.

### F-VH-13 — O que o `P0-8` faz com o que a FEPAGE-001 pede além do Contrato §3 (aberto e RATIFICADO em 02/12/2026)

**Ratificação (dono, chat desta sessão, 02/12/2026): "Ratifico as recomendadas nos três forks".** Vale a 13.1 (a): o `P0-8` muda só o `README.md` de `.claude/skills-archive/`. O grupo "Conflito com o Contrato (2)" sai, a FEMOD-003 passa a "coberta pelo Contrato §3 desde o #1474", a FEPAGE-001 fica entre as não levadas com o motivo novo, e o `GENERATION_RULES_FRONTEND.md` não muda. O `P0-8` é item do PR-0 e já tinha "executa" (dono, chat, 01/12/2026: "ratifico os recomendados nos 7 forks, executa o PR-0"): pode começar (§12.1, item 3). **A (c) não foi ratificada:** não era a recomendada, e o texto da recomendação a deixou como pergunta à parte, sem recomendação desta sessão. "A página é casca de rota" continua sem regra ativa; se o dono quiser, é frente nova, com autorização e BRIEF próprios. O texto abaixo fica como foi escrito antes da resposta.

**De onde saiu.** Do `P0-8` (§6, item 8; §12.1, item 3). O item manda "apontar FEMOD-003/FEPAGE-001 para a `U10`". Antes de propor o cartão dele, li o texto literal das duas regras na `main` (`3a89bb94a`): a linha-resumo do `governance.md` e a regra no `SKILL.md` de `.claude/skills-archive/frontend-feature-module-generator/` e de `frontend-page-generator/`. Comparei com o Contrato §3 e com os nomes das regras do `check:arch` do `my-app`.

| Regra arquivada | O que ela pede | Onde isso está hoje |
|---|---|---|
| FEMOD-003 | View e `components/` consomem estado pelo hook | Contrato §3, "Hook entre a tela e o serviço" |
| FEMOD-003 | Sem `lib/services/*` na View | Contrato §3; `U10-view-via-hook` |
| FEMOD-003 | Sem `apiClient` nem `fetch` cru na View | Contrato §3, "Service layer" ("nunca `fetch`/`apiClient` direto no componente/hook/página"); `U1-no-direct-api-client` |
| FEPAGE-001 | Sem `lib/services` na página | Contrato §3; `U10-view-via-hook` |
| FEPAGE-001 | Sem `fetch` nem `apiClient` na página | Contrato §3, "Service layer"; `U1-no-direct-api-client` |
| FEPAGE-001 | A página é casca de rota: importa a View do módulo por `dynamic()` e só a renderiza | **Em lugar nenhum.** O Contrato §3 diz que "a página e a View recebem do hook o estado […] e as ações": a página pode consumir o hook direto |
| FEPAGE-001 | A página não define hook de dados (`export function use<...>`) | **Em lugar nenhum**, como regra. O que existe é vizinho: pelo Contrato §3, hook que chama serviço mora em `features/` ou em `lib/`, e a `U10` reprova o arquivo de página que importa serviço |

**A FEMOD-003 não pede mais do que o Contrato §3 (verificado, texto lido). A FEPAGE-001 pede**, nas duas últimas linhas. O `P0-8` foi escrito como se as duas coubessem inteiras na `U10`, e não diz o que fazer com o resto.

**O que as páginas fazem hoje** (`main`, `3a89bb94a`; `git ls-tree` e `git grep` por padrão, **inferido**: não abri cada arquivo). São 24 arquivos `.tsx` em `my-app/pages/`, fora de `api/` e dos `_*.tsx`. Desses, 6 usam `dynamic(`; 2 importam de `features/` algo cujo nome termina em `View`; 13 importam algum `use<Nome>` de `features/` ou de `lib/`; nenhum define hook. O `README.md` do arquivo de skills fala em 26 páginas, por um critério que não reli.

**13.1 O que o `P0-8` escreve sobre a parte da FEPAGE-001 que o Contrato não tem**

- **(a) Só o `README.md`, dizendo o que está coberto e o que não está. (Recomendada.)** O grupo "Conflito com o Contrato (2)" sai. A FEMOD-003 passa a "coberta pelo Contrato §3 desde o #1474". A FEPAGE-001 fica entre as não levadas, com o motivo novo: a proibição de `lib/services`, `apiClient` e `fetch` é hoje o Contrato §3 (`U10`, `U1`); "a página é casca de rota" e "a página não define hook" não foram levadas, porque o Contrato §3 que o dono ratificou em 01/12 deixa a página receber do hook. O `GENERATION_RULES_FRONTEND.md` não muda. Cabe no "executa o PR-0". Deixa aberto: "a página é casca" continua sem regra ativa, como está desde 29/11, quando as skills foram arquivadas.
- **(b) A (a), mais a linha literal da FEPAGE-001 na seção "Page" do `GENERATION_RULES_FRONTEND.md`.** É o critério do #1468 aplicado à regra depois que o conflito acabou: regra sem outra casa ativa vai com o texto literal. Efeito: "a página COMPÕE a View do módulo de feature […] sem `export function use<...>` na página" vira regra de geração ativa, sem gate. Pela contagem acima, 2 de 24 páginas compõem uma View e 13 consomem hook direto: a regra nasceria descrevendo a minoria, e mais estrita que o Contrato que o dono acabou de ratificar. Não é contrária a ele, e o próprio arquivo diz que em conflito vale o Contrato. Muda as contagens do `README.md` (86 para 87 levadas, 35 para 36 no arquivo de frontend, 25 para 24 não levadas). Não cabe no "executa o PR-0": acrescenta regra ao arquivo.
- **(c) "A página é casca de rota" vira regra do Contrato §3, com medida, gate e migração.** É o destino estrutural, se o dono quiser a página só como casca. É frente nova: pede autorização e BRIEF próprios (ORCH-006) e não é desta lacuna, que trata do hook entre a tela e o serviço. Enquanto ela não existe, o `P0-8` sai como (a).

**Recomendação: (a).** Ela conserta inteiro o defeito do item, que é o `README.md` afirmar duas coisas que deixaram de ser verdade, e não é remendo: o que sobra da FEPAGE-001 não é defeito, é uma regra que o Contrato ratificado em 01/12 não adotou. A (c) vai como pergunta à parte ("o dono quer a página só como casca?"), sem recomendação desta sessão: não medi o que mudaria em cada uma das 24 páginas.

**O que este fork segura, e o que não (leitura desta sessão, inferido).** Segura só o `P0-8`. Não segura o PR de contrato do F-VH-10 (ele não toca `.claude/skills-archive/` nem os arquivos de regras de geração), o `BORDA-FINSVC`, nem os outros dois forks. Pela letra da `D-2026-10-28-FLUXO-AUTONOMO` ("fork novo para o nó e vira pergunta"), a leitura estrita é que o nó para até a resposta; qual das duas vale é do dono.

**Não medido.** O corpo das 24 páginas (a contagem é por padrão de texto); o critério das "26 páginas" do `README.md`; o alcance (`from`) da `U1` (li só o nome da regra); o que os evals arquivados da FEPAGE-001 (`happy-1`, `regression-1`) cobram além da linha-resumo.

## 8. Pendente de validação externa

Nenhuma regra contábil, fiscal ou legal entra neste BRIEF: é refatoração de camada, sem mudança de comportamento. As fases 3 a 7 tocam tela fiscal/contábil; o que as protege é o teste que já existe, a conferência em build de produção (§4.4, item 6) e o revisor independente. Nenhum gate humano (PVA, NF-e, RFB) é acionado.

## 9. Insumos ausentes (não varri)

1. **Nó no vault.** A lacuna tem `no: ""`; não há nota em `docs/plano/nos/` onde gravar `write_set` e `registros`. O write-set fica só no §10 até o dono ou um fold criar a nota.
2. **#1468 fora da `main`:** `skills-archive/README.md` e `GENERATION_RULES_FRONTEND.md` não existem na base do PR-0 (item `P0-8`). **Deixou de valer em 02/12/2026:** o #1468 entrou na `main` às 18:52:29Z e os dois arquivos foram lidos nela (§12.1, item 3).
3. **`import { type X }` no `depcruise`:** não testei se o especificador de tipo em import comum sai como `type-only` (prova 4 do §3.3).
4. **Proteção da `main`:** não verifiquei se exige aprovação de code owner para o baseline (pesa em F-VH-4).
5. **`features/dev/**` no build de produção:** não li (pesa em F-VH-3).
6. **Estado do frontend do `MODULE-BOUNDARIES`:** li o BRIEF, não a branch de integração dele (pesa em F-VH-5).
7. **Quantos hooks cada fase cria:** não contei. Depende de quantas telas dividem a mesma leitura; a sessão de feature decide item a item, reusando os hooks que já existem (§1.4).
8. **Telas das fases 3 a 7 e a forma da leitura (F-VH-10, 10.2):** não li nenhum painel de `features/accounting`. Quantas telas guardam mais de um recurso, ou mantêm o dado antigo durante a recarga, é **não medido**; pesa no custo da opção (a) do 10.2. Dos 95 hooks, li o corpo de 18; o tipo dos outros 77 vem do traço mecânico (inferido).

## 10. Write-set

| PR | Arquivos |
|---|---|
| **PR-0** | `.claude/skills/_ARCHITECTURE-CONTRACT.md`, `my-app/.dependency-cruiser.cjs`, `my-app/.dependency-cruiser-known-violations.json`, `my-app/eslint.gate.config.mjs`, `my-app/CLAUDE.md`, `docs/adr/ADR-ARCH-BOUNDARIES.md`, `docs/claude-skills/GENERATION_CONTRACTS.md`; com F-VH-4 a: `scripts/baseline-so-encolhe.mjs`, `scripts/baseline-so-encolhe.test.mjs`, `.github/workflows/ci.yml`, `CLAUDE.md` (raiz, uma linha no §⛔); com o #1468 na `main`: `.claude/skills-archive/README.md`, `docs/claude-skills/GENERATION_RULES_FRONTEND.md` |
| **Fase 1** | `my-app/pages/{crm/leads,documents,dashboard,users}/**`, `my-app/features/interview/{components,hooks}/**`, `my-app/features/{users,documents,dashboard,crm}/hooks/**` (novos; F-VH-7), baseline; com o F-VH-8 ratificado: `my-app/features/dashboard/ssr/**` (novo; `F1-4`) |
| **Fase 2** | `my-app/features/crm/{components,hooks}/**`, `my-app/features/dashboard/**`, baseline; com o F-VH-9 ratificado (`F2-FETCH`): `my-app/lib/dynamicTableFetch.ts` (apagado), `my-app/lib/services/dynamic-table.service.ts`, `my-app/lib/services/__tests__/dynamic-table.fetchAllRows.test.ts` (novo), `my-app/features/crm/lib/crmFetch.ts` e `my-app/features/crm/lib/__tests__/crmFetch.test.ts` (apagados), `my-app/lib/__tests__/swallowedLoadFailures.test.tsx` |
| **`BORDA-FINSVC`** (item 14; com "executa" de 02/12; PR próprio contra a integração, só depois de o #1478 estar nela) | `my-app/features/dashboard/category-views/finance/services/**` (apagado), `my-app/features/dashboard/category-views/finance/utils/{saleItemPayload,analyticsUrls}.ts` e `utils/__tests__/saleItemPayload.test.ts` (novos), `my-app/features/dashboard/category-views/finance/hooks/analytics/{useAnalyticsData,useDrillDownData,useWidgetAnalyticsData}.ts`, `hooks/sales/useSaleActions.ts`, `components/sales/__tests__/SaleItemsManager.serviceQuantity.test.tsx`, `finance/README.md`, `finance/SHARED.md`, `my-app/features/dashboard/category-views/planning/README.md`; `.claude/skills/_REUSE-CRITERION.md` (linha 33; "Atualiza na mesma mudança"). **Fora do write-set:** `.claude/skills/skill-audit/**` (agente não edita) |
| **`INV-PUROS`** (item 13) | só este BRIEF |
| **`TIPOS-CONTRATO` e `TIPOS-LINHAS`** (F-VH-10 ratificado; com "executa" de 02/12) | só este BRIEF (§5.2, §4.1 e §5.7) |
| **PR de contrato do F-VH-10** (dono, relato: "PR próprio de contrato"; contra a integração, antes da fase 3; spec no §5.2.6) | `.claude/skills/_ARCHITECTURE-CONTRACT.md` (§3, linhas 208 e 209), `my-app/CLAUDE.md` (item 9), `docs/adr/ADR-ARCH-BOUNDARIES.md` (parágrafo "Limite da regra"), `docs/claude-skills/GENERATION_CONTRACTS.md` (item "Page-level data"). **Fora do write-set:** `.claude/skills/skill-audit/**` |
| **`TIPOS-PASTA`, medida** (10.5 (b); incluída no "executa" de 02/12) | só este BRIEF (§5.8) |
| **`TIPOS-PASTA`, regra** (sem "executa"; F-VH-11 (a) ratificado em 02/12) | `my-app/.dependency-cruiser.cjs`, o teste da regra no molde do `P0-14`, `docs/adr/ADR-ARCH-BOUNDARIES.md`, `.claude/skills/_ARCHITECTURE-CONTRACT.md` (§3, linha 221) e este BRIEF; com o F-VH-11 (a): `my-app/features/accounting/governance/{useGovernedSave,useActiveAssignment}.ts`, movidos para uma pasta `hooks/`, e os arquivos que os importam (7 de `useActiveAssignment` e 5 de `useGovernedSave`, **inferido**). A (b) não foi a ratificada: o baseline não entra no write-set |
| **`PUROS-MOVER`** (item 15; F-VH-12 ratificado em 02/12; sem "executa"; PR próprio contra a integração, antes da fase 3) | `my-app/lib/domain/**` (novo), os 14 arquivos de `my-app/lib/services/**` do §5.6, as telas, os hooks e os testes que importam os símbolos (em `my-app/features/accounting/**` e `my-app/features/dashboard/category-views/finance/**`), `my-app/.dependency-cruiser-known-violations.json` (só para tirar entrada) |
| **`P0-8`** (item 8; "executa o PR-0" de 01/12; F-VH-13 (a) ratificado em 02/12; PR próprio, direto na `main`) | `.claude/skills-archive/README.md` |
| **Fases 3–7** | `my-app/features/accounting/{components,hooks}/**` (com F-VH-1 b também `AccountingView.tsx`, `governance/**`, `lib/**`), baseline; na fase 7, `docs/adr/ADR-ARCH-BOUNDARIES.md` e `.claude/skills/_ARCHITECTURE-CONTRACT.md` |

**Choke points (PAR-001), seriais com o `MODULE-BOUNDARIES` frontend:** `.claude/skills/_ARCHITECTURE-CONTRACT.md`, `my-app/.dependency-cruiser.cjs`, `my-app/.dependency-cruiser-known-violations.json`, `docs/adr/ADR-ARCH-BOUNDARIES.md`. O baseline é editado por todo commit de item: dentro de uma fase os commits são seriais.

## 11. Achados fora de escopo

- `L-20261202-014355-7fff` (débito, engenharia, G4 · E4 · silencioso · verificado): "o baseline só encolhe" não tem trava mecânica em nenhum dos dois pacotes; o CI só roda `npm run check:arch`, e `npm run check:arch:baseline` num PR absorve violação nova de qualquer regra. O F-VH-4 tratou disso só para a `U10`; em 20/12/2026 a trava passou a cobrir toda regra dos dois baselines e fechou a lacuna (ADR-ARCH-BOUNDARIES §3.1).

- (02/12, sem id na caixa: saiu P2 de engenharia, fora da meta, e o `add` com `--pai` recusou; matriz §8b) `my-app/lib/context/AuthContext.tsx:72` e `:164` chamam `fetch` direto, sem passar por `lib/services` nem pelo `api-client`. A `R2b` e a `U1` não olham `lib/**`. Classe `spec`, engenharia; o fato é **verificado** (leitura do arquivo), se é desvio ou desenho do bootstrap de sessão é **não avaliado**. Apareceu ao medir o F-VH-9 e não é fechado por ele.

- (02/12, sem id na caixa: saiu P2 de engenharia, fora da meta, e o `add` com `--pai` recusou; matriz §8b) `.claude/skills/_REUSE-CRITERION.md:33` cita o par de gêmeos `FinanceService` (`category-views/finance/services` e `lib/services/finance.service.ts`), e `.claude/skills/skill-audit/STATE.md:4` conta o par no `clones_baseline`. O arquivo de `lib/services` não existe mais na `main` (**verificado**: `git ls-tree -r --name-only origin/main -- my-app/lib/services/finance.service.ts` devolve nada). Classe `debito`, engenharia, G4 · E2 · silencioso. Já vale hoje, sem o item 14; o item 14 (§6) diz o que recomenda fazer com a linha se o dono mandar executá-lo.

- (02/12, sem id na caixa: é `spec` de engenharia e saiu P3, fora da meta; o `add` com `--pai` recusou, conferido rodando o comando; matriz §8b) Cinco hooks de `my-app/components/widgets/{chat,shared}/hooks/` importam `lib/services` por valor (`useChatInstance` e `useChatMessages` nas duas pastas, e `useChatInstances`; contagem do script, **inferida**; li em parte o `useChatMessages` de `chat/hooks`, que importa o `ChatService`). A `U10` não cobra `components/`. A `U8` proposta no `ADR-MODULE-BOUNDARIES` §3 não isenta hook, e o baseline que o ADR cita para ela (3, em 20/10) não nomeia nenhum desses arquivos. Se o plano daquele nó conta com os 5, **não avaliado**: é nó vizinho. Apareceu ao medir o F-VH-10 e não é fechado por ele.

O resto do que apareceu está nos forks (ordem com o `MODULE-BOUNDARIES`, F-VH-5) ou é trabalho já planejado de outro nó (`U8`/`U9` ainda desligadas no `my-app`, do `MODULE-BOUNDARIES` PR-9.x).

## 12. Primeiro comando da sessão de feature (forks F-VH-1 a 7 ratificados e "executa" do PR-0 dados em 01/12/2026)

```bash
git fetch origin && git switch -c contrato/view-via-hook-pr0 origin/main
cd my-app && npm run check:arch      # verde antes de mexer; depois, o comando do §1.1 para conferir N
```

Se N divergir da tabela do §1.3 para a variante ratificada, a sessão registra o número novo na emenda do ADR e segue; divergência acima de 10 arestas vai no corpo do PR com a lista dos arquivos novos.

### 12.1 Itens de 02/12 (F-VH-10 e o que ficou do PR-0): estado e primeiro comando de cada um

**Estado lido em 02/12, depois das 18:52Z** (`git fetch`, `gh pr view`; **verificado**):

- **#1474 (PR-0) entrou na `main`** às 18:52:50Z, por squash (`a99bfc073`). O #1468 entrou 21 segundos antes (18:52:29Z). A `main` está em `3a89bb94a`.
- **A `integration/view-via-hook-borda` continua em `3cca8325f`**: 13 commits atrás da `main` e 9 à frente (os 9 commits do PR-0, que na `main` são um squash só). As fases 1 (#1475, base na integração) e 2 (#1478, base na fase 1) estão abertas e fora dela.
- **Trazer a `main` para a integração não é desta sessão**: é de quem coordena o tema. Não rodei o merge. O que a `main` mudou depois, nos arquivos do PR-0, foi do #1468: uma nota acima da tabela de reuso do Contrato (duas linhas) e linhas novas no `GENERATION_CONTRACTS.md`. São trechos diferentes dos que o PR-0 e o PR de contrato do F-VH-10 tocam (**inferido**, pelo diff de `3cca8325f` contra a `main`).
- **Números de linha.** O §5.2.6 cita o Contrato na ponta `3cca8325f` (linhas 208, 209 e 221), que é a da integração. Na `main` as mesmas frases estão nas linhas 210, 211 e 223, e o item "Page-level data" do `GENERATION_CONTRACTS.md` passou da 84 para a 94. Os comandos abaixo procuram a frase, não a linha.
- **Mais tarde em 02/12 (verificado, `git fetch` e `gh pr list`):** a `main` foi a `361a737c8`: entraram um commit de `docs(regras)` (`ed843f3ef`), o #1248, o #1469 e o #1472, que é este BRIEF até a rodada do F-VH-13 (mergeado às 21:04Z; a branch dele foi apagada). A integração segue em `3cca8325f`, agora 17 atrás e 9 à frente; o #1475 e o #1478 seguem abertos. Do `ed843f3ef` à ponta, nada toca o Contrato, o `my-app/.dependency-cruiser.cjs`, `.claude/skills-archive/` nem `docs/claude-skills/` (`git diff --stat` vazio nesses caminhos, de `3a89bb94a` a `ed843f3ef` e de `ed843f3ef` a `361a737c8`). O `ed843f3ef` traz ao `CLAUDE.md` a regra "escolha de rotina × fork" (`D-2026-11-10-METODO-FABLE-5-2`): a sessão que executa faz e declara a escolha de rotina, e para só em fork de produto, de lei, de arquitetura ou irreversível; na dúvida, é fork.
- **Forks (02/12, última rodada):** o dono ratificou o F-VH-11, o F-VH-12 e o F-VH-13 nas opções recomendadas (chat desta sessão: "Ratifico as recomendadas nos três forks"; §7). Não há fork pendente neste BRIEF. O quadro abaixo já está nesse estado.

| # | Item | "Executa" | Pode começar em 02/12? |
|---|---|---|---|
| 1 | **PR de contrato do F-VH-10** (spec: §5.2.6) | Sim, por relato de 02/12 (`TIPOS-CONTRATO`; "PR próprio de contrato") | **Sim** |
| 2 | **`BORDA-FINSVC`** (item 14 da segunda lista do §6) | Sim, por relato de 02/12 | **Não**: a fase 2 não está na integração |
| 3 | **`P0-8`** (item 8 do §6) | Sim: é item do PR-0 (dono, chat, 01/12: "executa o PR-0") | **Sim**: o F-VH-13 foi ratificado em 02/12 na opção (a) |
| 4 | **`TIPOS-PASTA`, regra** (F-VH-11 (a) ratificado em 02/12: inclui mover os dois hooks de governança) | Não | Não: falta o "executa", e vem depois do item 1 |
| 5 | **`PUROS-MOVER`** (item 15 do §6; F-VH-12 ratificado em 02/12) | Não | Não: falta o "executa", e as fases 1 e 2 não estão na integração |
| 6 | **Tirar linhas "Forma:"** das fases 1 e 2 | Não | Não. O "executa" dele tem de dizer o destino das 6 linhas "conhecido por data" (§5.7) |
| 7 | **Fase 3 em diante** | Não | Não |

**Como ler o "Sim" do item 1 (parágrafo de antes da ratificação dos três forks).** Em 02/12 o dono ratificou os três ("Ratifico as recomendadas nos três forks", chat desta sessão): não há fork pendente neste BRIEF, a dúvida abaixo deixou de existir, e o item 1 pode começar pelas duas leituras. O texto fica como registro. Era leitura desta sessão (**inferido**). O PR de contrato não toca o que o F-VH-11, o F-VH-12 e o F-VH-13 decidem. Conferido no texto do §5.2.6: a frase por pasta aponta para a lista do §5.2.4 e não nomeia os dois hooks de `accounting/governance`; a linha 221 do Contrato fica para o PR da regra; nada nele cita módulo puro, `lib/domain` nem as skills arquivadas. Pela letra da `D-2026-10-28-FLUXO-AUTONOMO` ("fork novo para o nó e vira pergunta"), os três forks pendentes param o nó inteiro, e por essa leitura o item 1 também espera. O dono não foi perguntado sobre qual das duas vale.

**1. PR de contrato do F-VH-10.** Sessão de feature; a spec é o §5.2.6, inteiro. Só documentação: Contrato §3 e os três espelhos.

```bash
git fetch origin && git switch -c contrato/view-via-hook-tipos origin/integration/view-via-hook-borda
grep -n "recebem do hook o estado" .claude/skills/_ARCHITECTURE-CONTRACT.md      # espera a linha 209
```

PR contra a `integration/view-via-hook-borda`. Gate: `node .claude/skills/skill-audit/skill-audit.mjs run` com 0 findings; nenhum arquivo de `skill-audit/**` é editado. Se o `grep` não achar a frase, a integração mudou e a sessão para e reporta.

**2. `BORDA-FINSVC`.** Só roda com a fase 2 dentro da integração. O sinal é um arquivo que só a fase 2 cria (conferido: não existe em `3cca8325f` nem em `4d20af536`, existe em `8b919d7ca`); serve também se o merge for por squash, quando a ponta `8b919d7ca` deixa de ser ancestral.

```bash
git fetch origin && MSYS_NO_PATHCONV=1 git cat-file -e origin/integration/view-via-hook-borda:my-app/features/dashboard/category-views/finance/hooks/sales/useSaleActions.ts \
  && echo "fase 2 na integração: pode começar" || echo "não roda: a fase 2 não está na integração"
```

(`MSYS_NO_PATHCONV=1` só importa no Git Bash do Windows, que troca o `ref:caminho` por caminho de disco.)

Em 02/12 devolve "não roda" (**verificado**). Quando passar: `git switch -c refactor/borda-finsvc origin/integration/view-via-hook-borda`, e o item 14 do §6 é a spec, com a linha 33 do `_REUSE-CRITERION.md` atualizada na mesma mudança (resposta do dono, por relato, §7).

**3. `P0-8`.** O PR-0 entrou sem ele, como o próprio item previa, e a condição passou a valer na mesma hora. O que a `main` tem hoje (**verificado**, `git grep` em `3a89bb94a`):

- `.claude/skills-archive/README.md`, linhas 23 a 27: o grupo "Conflito com o Contrato (2)" diz que FEMOD-003 e FEPAGE-001 proíbem a View e a página de chamar `lib/services`, que "o Contrato §3 […] manda componente e hook chamarem" e que "Até o PR de contrato entrar, vale o Contrato como está". Com o #1474 na `main`, as duas frases ficaram falsas.
- `docs/claude-skills/GENERATION_RULES_FRONTEND.md`: **não tem** FEMOD-003 nem FEPAGE-001. O #1468 deixou as duas de fora, justamente por esse conflito. A seção "Feature Module" lista FEMOD-001, 002, 004 e 005; a "Page" não tem a 001.

O item mandava "tirar 'até o PR de contrato entrar, vale o Contrato como está' e apontar FEMOD-003/FEPAGE-001 para a `U10`" nos dois arquivos, escrito quando nenhum dos dois existia na base. Aplicado ao que o #1468 entregou:

- **No `README.md` (tem o que mudar).** O grupo deixa de ser "Conflito com o Contrato". Passa a dizer que a proibição de `lib/services`, `apiClient` e `fetch` que as duas traziam é hoje o Contrato §3 (página e View recebem do hook e não chamam o serviço; #1474), cobrada pela `U10-view-via-hook` no `check:arch` do `my-app`, com baseline que só encolhe. O que a FEPAGE-001 pede além disso é o fork F-VH-13, e o texto final do grupo é o da opção (a) do 13.1, ratificada em 02/12 (§7). Sai a frase "Até o PR de contrato entrar, vale o Contrato como está". **Como ler o "sai" do 13.1 (a) contra o arquivo (verificado, `README.md` na `main` `361a737c8`, linhas 17 a 28):** as 25 "não levadas" se dividem em três itens contados, "Sem sujeito (8)", "Conflito com o Contrato (2)" e "Vencidas (15)". As duas regras continuam entre as 25, então elas não somem da lista: saem o rótulo "Conflito com o Contrato" e o texto dele, e as duas seguem contadas, num item só com "(2)" ou em dois itens com "(1)" cada. O que não pode mudar: a soma dos itens das não levadas continua 25, e os números 200, 75, 86 (37, 35 e 14), 14, 25, 8 e 15 ficam como estão. Rótulo e divisão em um ou dois itens são redação (rotina, não fork); a sessão que executa escolhe e declara em "Escolhas tomadas"; o conteúdo é o da opção (a). **Corrigido em 02/12, depois de ler o #1501:** a rodada anterior deste parágrafo (commit `1e2a48eea`) exigia um item só, ainda com "(2)". Era leitura desta sessão, mais estreita que a opção ratificada, e foi publicada depois de a sessão do `P0-8` ter começado. O #1501 pôs dois itens, "Coberta pelo Contrato §3 (1)" (FEMOD-003) e "Coberta em parte pelo Contrato §3 (1)" (FEPAGE-001), com 8 + 1 + 1 + 15 = 25, e isso cabe na opção (a) (**verificado**: diff do #1501, ponta `6b7bcc0fb`, lido contra o texto do 13.1 (a)). Com a opção (a) do F-VH-13, que é a que vale, as duas continuam entre as 25 "não levadas" (o texto literal delas não foi para o arquivo de regras) e muda só o motivo; a (b), que mudaria as contagens, não foi a ratificada. A linha das "75 já cobertas por regra ativa" não muda: o próprio README diz que essa contagem é de outra sessão e não foi refeita.
- **No `GENERATION_RULES_FRONTEND.md` (nada a mudar: vale a opção (a) do F-VH-13, ratificada em 02/12).** O arquivo não tem a frase nem os dois IDs, e não cita a lacuna (`git grep` em `3a89bb94a`: só a linha 6, "Em conflito, prevalece" o Contrato). Ele guarda o texto literal das regras **levadas**; regra coberta por regra ativa não está lá (é o critério das 75). Pelo mesmo critério, a FEMOD-003 não entra: está coberta inteira (**inferido**: é a leitura do item contra o critério que o README declara). A FEPAGE-001 está coberta só em parte, e o resto fica como não levado (F-VH-13, opção (a)).
- **O que essa leitura deixa de fora, e não é do item:** listar FEMOD-003 e FEPAGE-001 no arquivo de regras, com ponteiro para o Contrato §3. Seria acrescentar regra a um arquivo de "texto literal levado". Se o dono quiser, é item novo.
- **Conferido em 02/12 (verificado, texto lido na `main`):** a FEMOD-003 não pede mais do que o Contrato §3 pede. A FEPAGE-001 pede: a página como casca de rota, que compõe a View do módulo por `dynamic()`, e nenhum hook definido na página. É o fork **F-VH-13 (§7), ratificado em 02/12 na opção (a)**. **O `P0-8` pode começar.**

Com o F-VH-13 ratificado, o primeiro comando é:

```bash
git fetch origin && git switch -c docs/view-via-hook-p0-8 origin/main
grep -n "PR de contrato entrar" .claude/skills-archive/README.md                      # espera a linha 26
grep -n -E "FEMOD-003|FEPAGE-001" docs/claude-skills/GENERATION_RULES_FRONTEND.md     # espera nada
```

PR isolado, direto na `main` (não divide arquivo com nenhum outro item). Autorização a citar: dono, chat, 01/12/2026, "ratifico os recomendados nos 7 forks, executa o PR-0" (o `P0-8` é item do PR-0), e dono, chat da sessão de planejamento, 02/12/2026, "Ratifico as recomendadas nos três forks" (13.1 (a)). Pronto é: o rótulo "Conflito com o Contrato" fora do `README.md` (as duas regras seguem contadas entre as 25, em um item ou em dois), sem as duas frases que ficaram falsas, com a FEMOD-003 e a FEPAGE-001 no texto da opção (a) do 13.1 e as contagens do arquivo iguais. Só `.md`; `.claude/skills-archive/` não é `.claude/skills/`, então o `skill-audit` não é gate do item.

**4. Regra do `TIPOS-PASTA` (sem "executa").** Com o F-VH-11 (a) ratificado, o item tem três partes, num PR só contra a integração: (i) mover `useGovernedSave.ts` e `useActiveAssignment.ts` de `features/accounting/governance/` para uma pasta `hooks/` e trocar o import em quem usa; (ii) a regra por pasta no `my-app/.dependency-cruiser.cjs`, na forma medida no §5.8, com o teste dela no molde do `P0-14`; (iii) a linha "Gate" do Contrato §3 e o "Limite da regra" do `ADR-ARCH-BOUNDARIES.md`. A condição da (a) é nenhuma entrada a mais no baseline da `U10`: a primeira coisa que a sessão roda é o `depcruise` com os dois hooks já movidos, que este BRIEF não mediu. O "executa" tem de dizer a pasta e a ordem dos commits (as recomendadas estão no bloco de ratificação do F-VH-11, §7). Gates: `npm run check:arch` e `npx tsc --noEmit` em `my-app`, o teste da regra, e `node .claude/skills/skill-audit/skill-audit.mjs run` com 0 findings (toca o Contrato). Quando houver "executa" e o item 1 estiver na integração:

```bash
git fetch origin && git switch -c refactor/view-via-hook-tipos-pasta origin/integration/view-via-hook-borda
git grep -l -E "useGovernedSave|useActiveAssignment" -- my-app      # refaz a lista de quem importa (7 e 5 arquivos em 8b919d7ca, inferido)
```

**5. `PUROS-MOVER` (sem "executa").** A spec é o item 15 do §6, com o §5.6 e o F-VH-12 (§7). Só roda com as fases 1 e 2 dentro da integração (o mesmo sinal do item 2) e antes da fase 3. O "executa" tem de dizer o destino do `webhookUrlFor`. Quando houver "executa" e o sinal do item 2 passar:

```bash
git fetch origin && git switch -c refactor/view-via-hook-puros-mover origin/integration/view-via-hook-borda
```

**Ordem entre os itens (o dono não foi perguntado; leitura desta sessão, inferida).** Os itens 1, 2 e 3 não dividem arquivo entre si: o 1 edita o Contrato, o `my-app/CLAUDE.md`, o `ADR-ARCH-BOUNDARIES.md` e o `GENERATION_CONTRACTS.md`; o 2, a pasta `finance/` e o `_REUSE-CRITERION.md`; o 3, o `README.md` do arquivo de skills (só ele: vale a opção (a) do F-VH-13). Podem andar em qualquer ordem. O dono fixou só que o 1 entra antes da fase 3. O item 4, quando tiver "executa", vem depois do 1: os dois mexem no Contrato §3 e no "Limite da regra" do ADR. O item 5 vem depois das fases 1 e 2 na integração e antes da fase 3 (12.3 (a)). Ele e o 4 podem tocar os mesmos painéis de `features/accounting` (quem importa um dos dois hooks e também um símbolo puro; **não medido**), então andam em série, em qualquer ordem.

**Exceção do `CLAUDE.md` §⛔ para a regra do `TIPOS-PASTA` (o dono não foi perguntado).** Vale a opção (a) do F-VH-11, ratificada em 02/12, e para ela conta a primeira frase abaixo. Segue **inferido** que não precisa, com a opção (a) ou (c) do F-VH-11: é regra dentro do `check:arch` que já existe. Com a (b), a regra nova também mora no `check:arch`; uma trava de "só encolhe" para ela pediria exceção expressa, como a do F-VH-4. Com a (d), mexe-se na trava, e a exceção de 01/12 cobre a trava como foi ratificada, não uma versão mais frouxa.

## Gates de envio [OPS-001]

1. **Objetivo:** o TLDR e os §2 a §4 dão o que a lacuna pede: a redação do §3, a regra no gate existente, a medida por comando, as fases e os forks.
2. **Grau:** os números dos §1.2, §1.3 e §4.2 são **verificados** (comando rodado em `dc761644c`); "o mock do serviço continua valendo" é **inferido**; "`features/dev` é ferramenta de desenvolvimento" é **assumido** (§9).
3. **Caso adversarial tentado:** que a medida de 01/12 estivesse inflada por testes ou por hooks dentro de `components/`. Não estava: o `grep` exclui `__tests__`, e nenhum hook em pasta `components/` importa serviço. O que apareceu foi o inverso: a medida deixa de fora 27 arquivos que acessam serviço sem estar em `components/` (§1.3).
4. **Checagem que teria falhado:** a soma por fase (§4.2) fecha em 121 arquivos e 169 arestas, as mesmas do grafo; a regra candidata rodou no `depcruise` real e a primeira forma do `path` foi recusada (§3.1), o que corrigiu o esboço.
5. **Duas primeiras linhas:** o TLDR traz a medida, o tamanho do PR-0 e da migração, e o risco principal (alcance literal deixa telas e auxiliares de fora).

**F-VH-9 (02/12):** os números são **verificados** (`depcruise` real em `ce462f47e`, quatro formas do `from`). Caso adversarial tentado: que fechar na origem não bastasse, por haver serviço reexportado por valor fora de `lib/services` ou módulo de `lib/` falando com o `api-client`. Não há nenhum dos dois; apareceu só o `fetch` direto do `AuthContext.tsx` (§11). Checagem que teria falhado: o filtro de reexport foi calibrado no reexport conhecido do `crmFetch.ts` antes de eu citar "nenhum", e as contagens 166 e 165 saíram da regra rodada, não de soma à mão.

**F-VH-9, ratificação (02/12):** a frase do dono e a pergunta que ela respondeu estão citadas no §7. O estado do #1474 na hora (aberto, sem merge) é **verificado** (`gh pr view 1474`). A forma da regra no §5.5 é a que foi medida (**verificado**: 165 arestas, 123 arquivos); as nove provas do §5.5 **não foram rodadas**, são o teste do `P0-14`. Que o push direto na `integration/view-via-hook-borda` seja aceito é **assumido** (não li a proteção da branch). Caso adversarial tentado: que o `F2-FETCH` criasse aresta nova no baseline ao tirar o reexport. Não cria: o modal e o `dynamic-tables.client.ts` já têm aresta para o arquivo do serviço. O que apareceu foi outro custo do 9.4 (a), que o fork não tinha dito ao dono quando ele ratificou: testes que mockam o módulo que passa a conter a função mudam de forma. São 4 certos e até 16 (38 arquivos mockam o módulo; 15 alcançam a função pelo grafo, mais um que mocka o `crmFetch`). Os 38 e os 15 são **verificados** (grep e `depcruise` com os testes); quantos dos 12 além dos quatro quebram de fato é **inferido**, nenhum teste foi rodado. Está no item `F2-FETCH` (§6) e na nota do 9.4 (§7). Checagem que teria falhado: se o #1474 já estivesse mergeado, o 9.3 (a) não poderia ser gravado como possível.

**Registro depois da fase 2 (02/12):** as respostas do dono nos itens 10, 13 e 14 do §6 são **relato de outra sessão**; tentei ler o chat dela pelo histórico da sessão e ele só mostrou as chamadas de ferramenta, não os turnos do dono. Os números da numeração da fase 2 e o estado do `FinanceService.ts` são **verificados** (baseline e `git grep` em `4d20af536` e `8b919d7ca`). Caso adversarial tentado: que os 23 itens do #1478 não fechassem com o baseline. Fecham: 150 − 121 = 29 = 28 entradas de `crm` e `dashboard` mais a do `F2-FETCH`. O que apareceu de diferente do relato: o `FinanceService.ts` tem dois testes que o importam, não um, e o item 14 lista os dois. Checagem que teria falhado: se o baseline citasse o `FinanceService.ts`, o "baseline não muda" do item 14 estaria errado; a busca devolveu 0. **Não medido:** a contagem de exports puros (item 13) e o que o `skill-audit` faz com o caminho apagado (item 14).

**F-VH-10 (02/12):** a autorização ("Sim, abre") e a frase que deu origem ao fork são **relato de outra sessão**, não lidas no chat por esta. A contagem por traço (95 hooks, 70 com serviço por valor, 22 linhas "Forma:", 4 com a união) é de script sobre a ponta `8b919d7ca` e, como o corpo do fork diz, **inferida**: a regra do script está declarada, mas não conferi arquivo a arquivo. O **tipo** que atribuo a cada hook a partir do traço também é **inferido**, salvo nos 18 que li (14 inteiros, 4 em parte) e nas 22 linhas "Forma:", lidas todas. A recomendação de cada escolha é juízo desta sessão, não fato. Caso adversarial tentado, dois: (1) que a referência do §5.2 (`useUnitKit`) seguisse o §5.2 à risca, o que tornaria os desvios da fase 2 simples descumprimento; não segue, e por isso o 10.2 manda corrigir o §5.2 em vez de só cobrá-lo; (2) que a linha "Forma:" marcasse todo hook que desvia; não marca: `useDashboardTables` e `useTablesProbe`, da fase 1, desviam sem ela (existem em `4d20af536` e não em `3cca8325f`, conferido por `git cat-file`). Checagem que teria falhado: a soma por pasta da Tabela 2 tem de dar os 95 e os 70 do total do script; a primeira versão dava 73 (a linha das category-views estava em 24, e são 21) e foi corrigida. O mesmo com "12 linhas sem `saving`": recontadas nas 22 linhas, são 11. Para o 10.5: os hooks com serviço por pasta (63 em `hooks/` de `features/`, 2 fora de `hooks/`, 5 em `components/widgets`) têm de somar os 70, e somam; e a lista de hook com serviço em pasta `hooks/` fora de `features/` e de `components/widgets` saiu vazia, o que sustenta "hoje não há nenhum" em `lib/hooks`. **Não medido:** nenhum painel de `features/accounting` (§9, item 8); o corpo dos outros 77 hooks; os quatro hooks sem estado que não li (`useSaleActions`, `useFieldCustomization`, `useSetupActions`, `useUserLookup`); a regra do 10.5 (b) no `depcruise` (os 63, 2 e 5 por pasta e os 7 de 8 `use<V>Logic` sem serviço saem da lista do script, **inferidos**); e se os 18 "ação ou consulta sem estado" do relato são os mesmos 18 que contei (11 + 7).

**Rodada de 02/12 depois da ratificação do F-VH-10 (§5.2.6, §5.6, §5.7, §5.8, F-VH-11, F-VH-12, §12.1):** "Ratifico as cinco" foi **lido no chat desta sessão**; as cinco respostas escolha a escolha, o "executa" dos quatro itens e as duas respostas de execução são **relato de outra sessão**, e o §7 separa os dois. As medidas são **verificadas**: o `INV-PUROS` saiu de script sobre a ponta `8b919d7ca` com a regra declarada no §5.6; a regra do `TIPOS-PASTA` rodou no `depcruise` real em `3cca8325f` e em `8b919d7ca`; o estado dos PRs e das branches veio de `gh pr view` e `git fetch` depois das 18:52Z; o texto do `README.md` e do `GENERATION_RULES_FRONTEND.md` veio de `git show` e `git grep` na `main`. São **inferidos**: o veredito por linha "Forma:" do §5.7, a contagem de importadores dos dois hooks no F-VH-11, que a integração recebe a `main` sem conflito (o merge não foi rodado), a leitura do `P0-8` no arquivo de regras, a ordem entre os itens e a dispensa de exceção do §⛔. Caso adversarial tentado, três: (1) que as 3 arestas do `TIPOS-PASTA` já existissem fora do baseline e a regra nova só as mostrasse; o controle com a regra de hoje dá 0 nas duas pontas, então são da regra; (2) que a trava do F-VH-4 olhasse entrada por entrada, o que mataria a opção (c) do F-VH-11; ela compara contagem (`scripts/baseline-so-encolhe.mjs`, linhas 62 a 71), e a (c) ficou; (3) que o `P0-8` ainda estivesse pendente do #1468, como o corpo do #1474 dizia; não está, os dois entraram hoje com 21 segundos de diferença, e o item ficou devido. Checagem que teria falhado: as duas pontas dão as mesmas 3 arestas, com os mesmos dois arquivos de origem; se a regra dependesse do que a fase 2 moveu, os números difeririam. E o sinal da fase 2 no §12.1 (`useSaleActions.ts`) foi conferido nas três pontas antes de virar o teste do `BORDA-FINSVC`: ausente em `3cca8325f` e `4d20af536`, presente em `8b919d7ca`. **Não medido:** o merge da `main` na integração; `pages/hooks/` (não existe hoje); as nove provas do §5.5; e nenhum dos comandos do §12.1 foi rodado até o fim, só as checagens que eles abrem.

**F-VH-13 (02/12, depois da rodada acima):** o texto literal de FEMOD-003 e de FEPAGE-001 foi **lido** na `main` (`3a89bb94a`): linha-resumo do `governance.md` e regra do `SKILL.md` de cada skill arquivada. Que a FEMOD-003 cabe inteira no Contrato §3 e que a FEPAGE-001 pede mais são **verificados** por essa leitura. A contagem das páginas (24, 6, 2, 13, 0) é **inferida**: saiu de `git ls-tree` e `git grep` por padrão, sem abrir cada arquivo. Que o PR de contrato do F-VH-10 não toca o que os três forks pendentes decidem é **inferido**, pela leitura do §5.2.6. Caso adversarial tentado: que a parte "sem `fetch` nem `apiClient`" das duas regras também ficasse sem casa, já que a `U10` só olha `lib/services`. Não fica: o Contrato §3 tem o item "Service layer" e o gate tem a `U1-no-direct-api-client`. O que apareceu foi outra sobra, a página como casca de rota. Checagem que teria falhado: se o `git grep` de `function use` ou `const use` em `my-app/pages` devolvesse algum arquivo, "nenhuma página define hook" estaria errado; devolveu vazio. E o §12.1 da rodada anterior dizia que o `P0-8` podia começar e que as duas regras "são hoje o Contrato §3"; a leitura literal, que aquela rodada tinha deixado como "não medido", derrubou as duas frases, e elas foram corrigidas.

**Ratificação de F-VH-11, F-VH-12 e F-VH-13 (02/12, última rodada):** a frase "Ratifico as recomendadas nos três forks" foi **lida no chat desta sessão**; não é relato. Que ela vale para 11.1 (a), 12.1 (a), 12.2 (a), 12.3 (a) e 13.1 (a) é leitura direta: cada escolha tem uma opção marcada como recomendada, e eram três os forks pendentes. São **inferidos**: que o nome `lib/domain` foi aceito junto com a opção; a pasta e a ordem de commits que esta sessão recomenda para o F-VH-11 (a) (a variante com os dois hooks movidos não rodou no `depcruise`); e que o `PUROS-MOVER` depende das fases 1 e 2 na integração. **Verificado** nesta rodada: a `main` em `361a737c8` (o #1472 mergeado), a integração em `3cca8325f` (17 atrás, 9 à frente), o #1475 e o #1478 abertos, e o BRIEF da `main` igual, byte a byte, ao da última ponta do #1472 (`git rev-parse` do blob); e o conteúdo de `features/accounting/hooks/` e de `features/accounting/governance/` em `8b919d7ca` (`git ls-tree`). Caso adversarial tentado: que "as recomendadas" cobrisse também o que o texto dos forks chama de "proposta" ou deixa "aberto" (o destino do `webhookUrlFor`; a pasta e a ordem de commits do F-VH-11 (a)) e a opção (c) do F-VH-13. Não cobre, pela letra: nenhum deles está numa linha "Recomendação", e a (c) foi escrita "sem recomendação desta sessão". Ficaram como pontos do "executa" de cada item e como pergunta à parte. Checagem que teria falhado: depois da edição, a busca pela marca de ratificação pendente no BRIEF não pode devolver título de fork nem linha de quadro; devolveu zero ocorrências da marca em maiúsculas, as três frases novas que dizem que não há fork pendente, e duas frases de antes da resposta que ficam como registro datado (o parágrafo "Como ler o 'Sim' do item 1" e a rodada do F-VH-13 nesta seção). No corpo dos três forks, as frases "Nenhuma opção abaixo está ratificada" e "Segura só o `P0-8`" ficaram como foram escritas, debaixo do bloco de ratificação que diz como lê-las. **Não medido:** nenhum dos itens foi executado; o `depcruise` com os dois hooks movidos; ciclo `U7` no módulo puro; o merge da `main` na integração.
