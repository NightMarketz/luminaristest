# BRIEF — hook entre View/página e `lib/services` (Contrato §3, regra `U10`, migração por feature)

- **Data:** 2026-12-01 · **Sessão:** `sessao-planejamento` · **Lacuna:** `L-20261202-002834-7c3a` (sem nó no vault; ver §9)
- **Medido em:** `main` = `dc761644c` (01/12/2026).
- **Estado:** forks F-VH-1..7 **RATIFICADOS** e PR-0 autorizado (dono, chat, 01/12/2026: **"ratifico os recomendados nos 7 forks, executa o PR-0"**; quadro no §7). A fase 1 foi autorizada em 02/12/2026 (dono, chat: **"executa a fase 1 da migração"**; PR #1475, em draft); as fases 2 a 7 seguem sem "executa". Com as variantes ratificadas a regra pega **164 arestas em 122 arquivos** (§1.3), não as 169 do alcance literal que o TLDR cita.
- **Emenda de 02/12/2026:** o §1.4 errou sobre o `getServerSideProps` (corrigido lá). O dono escolheu **"Emendar o Contrato"** (chat, 02/12/2026): o Contrato §3 passa a nomear um carregador de servidor. A direção foi ratificada primeiro; a forma é o fork **F-VH-8 (§7), RATIFICADO em 02/12/2026** (dono, chat: "Ratifico as quatro"). No mesmo dia o dono decidiu entre este carregador, em `features/`, e um em `lib/` que a fase 1 já tinha commitado (`3a5b63f3f`, #1475): **"Vale o F-VH-8"**. Itens novos: `P0-13` e `F1-4` (§6); contrato no §5.4.
- **Fork aberto em 02/12/2026: F-VH-9 (§7), RATIFICAÇÃO PENDENTE.** Fechar no gate o caminho tela → módulo de `lib/` → serviço, que a `U10` não vê (dono, chat, 02/12/2026: **"Sim, abre o fork"**; a frase abre o fork, não ratifica opção). Medido em `ce462f47e`: 2 arestas de origem (164 → 166, ou 165). Nada dele foi escrito em código, regra ou Contrato. Nenhum item da fase 1 nem arquivo do PR-0 toca os dois arquivos de `lib/` (verificado). Pela `D-2026-10-28-FLUXO-AUTONOMO`, fork novo no meio da execução para o nó até a resposta do dono. E a recomendada do 9.3 só vale se a ratificação vier antes de o #1474 ser mergeado.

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
- **Fork aberto em 02/12/2026 (F-VH-9, RATIFICAÇÃO PENDENTE):** o `from` da `U10` não cobre `lib/`. Um módulo de `lib/` fora de `lib/services` que importe serviço passa, e a tela que o importa também. Alargar o `from` fecha o caminho com 1 ou 2 entradas a mais no baseline (165 com as recomendadas; 166 sem a isenção do provedor de contexto); opções, medida e recomendação no §7. Até a ratificação a regra fica como está.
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

Cada item de fase é **um arquivo de tela** (ou um grupo que divide o mesmo hook) e vira **um commit** com o id do item no título. O commit: cria ou estende o hook em `features/<x>/hooks/`, troca a chamada na tela pelo hook, **remove do baseline as arestas daquele arquivo** e ajusta o teste da tela se ele mocava o serviço por um caminho que mudou. Sem mudança de comportamento: nenhuma rota, DTO, texto ou layout muda.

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

### 5.2 Forma do hook (referência: `features/accounting/hooks/useUnitKit.ts`)

O repo não usa `react-query` nem `swr`: o hook é `useState` + `useEffect` + `useCallback`, com guarda de "só a última carga vale".

```ts
// features/<x>/hooks/use<Nome>.ts
import { xService, type XView } from '../../../lib/services/x.service';

// Leitura: um membro por estado (estreita com `&`).
export type XState =
  | { state: 'loading' }
  | { state: 'error'; error: string }
  | { state: 'loaded'; data: XView };

export function useX(id: string, opts?: { enabled?: boolean }): XState & { reload: () => void };

// Escrita: a ação devolve a Promise; a tela decide toast e fechamento de modal.
export function useXActions(): {
  saving: boolean;
  create: (input: XCreateInput) => Promise<XView>;   // XCreateInput de @/types/contracts/<domínio>/*.gen.ts
  remove: (id: string) => Promise<void>;
};
```

- Guarda de corrida: contador em `useRef` (como `reqRef` no `useUnitKit`) ou flag de cancelamento no cleanup do `useEffect` (FEHOOK-005 arquivada).
- A tela não recebe o serviço por prop nem por retorno do hook.
- O hook não importa de `components/**` nem de `pages/**` (`U4` já barra a segunda).
- Tipos de entrada continuam vindo de `@/types/contracts/**` (`my-app/CLAUDE.md`, gates 6 a 8).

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
9. `P0-9` `npm run check:arch` verde no CI do PR-0.
10. `P0-10` (F-VH-4 a) Trava do "só encolhe": `scripts/baseline-so-encolhe.mjs` compara a contagem da `U10` no baseline do PR com a da base; cresceu, falha; base ilegível em PR, falha; a base ainda sem a regra no `.dependency-cruiser.cjs` (o próprio PR-0), dispensa. Teste: `node --test scripts/baseline-so-encolhe.test.mjs`, com o caso que reprova.
11. `P0-11` (F-VH-4 a) Passo no job `frontend` do `ci.yml`, logo depois do `check:arch`, em `pull_request` e `merge_group`. Teste: o passo roda no CI do PR-0 e imprime a dispensa.
12. `P0-12` (F-VH-4 a) Exceção ao CLAUDE.md §⛔ registrada: linha "Idem (dono, 2026-12-01, F-VH-4…)" no `CLAUDE.md` da raiz e no §4 do `ADR-ARCH-BOUNDARIES.md`.
13. `P0-13` (F-VH-8, emenda de 02/12/2026) Carregador de servidor no PR-0: Contrato §3 (a linha do `getServerSideProps` e a lista "Pode"), `SSR_LOADER` no `pathNot` da `U10`, regra `U11-ssr-loader-so-da-pagina`, linha `U11` e emenda 2026-12-02 no `ADR-ARCH-BOUNDARIES.md`, a frase do `getServerSideProps` em `GENERATION_CONTRACTS.md` e em `my-app/CLAUDE.md`. Baseline não muda. Teste: plantios, um por caso (carregador com serviço passa; página, outro carregador e teste importando o carregador passam; hook, componente, `lib/` e `components/` importando falham com `U11`; arquivo com o sufixo fora da pasta, na pasta sem o sufixo, em subpasta, em `pages/` ou `.tsx` importando serviço falha com `U10`). **Estado em 02/12:** escrito no #1474 (commit `91c7a72e8`); o F-VH-8 foi ratificado no mesmo dia e o `c336ea80e` tirou do Contrato e do ADR a marca de pendência e o `ce462f47e` tirou do Contrato o "ou o contexto inteiro" (entrada da opção (b) do 8.3, recusada), sem mudar regra, regex nem baseline.

**Fases 1 a 7 (duas branches em sequência, F-VH-6 b: `integration/view-via-hook-borda` e depois `integration/view-via-hook-accounting`; sem "executa" ainda)**

10. `F1-1..F1-15` (corrigido em 02/12; dizia `F1-13`), `F2-1..F2-26`, `F3-1..F3-19`, `F4-1..F4-14`, `F5-1..F5-14`, `F6-1..F6-16`, `F7-1..F7-19`: um item por arquivo da fase, na ordem da lista do §4.2 (em `pages`, a ordem do §1.2). Cada item: a tela não importa mais `lib/services`, as arestas dela saíram do baseline, o teste da tela passa. Teste do item: `npx depcruise <arquivo> --config .dependency-cruiser.cjs --output-type err` sem `U10` e `npx vitest run <pasta do arquivo>`.
    - **Fase 1, numeração:** o recorte do baseline do PR-0 tem 15 arquivos, não 13; os itens são `F1-1..F1-15`, na ordem que o #1475 lista.
    - **`F1-4` (`pages/dashboard/index.tsx`), depende do `P0-13` na base da fase (o F-VH-8 foi ratificado em 02/12).** Cria o carregador `features/dashboard/ssr/dashboardTables.ssr.ts` do §5.4; o `getServerSideProps` passa a chamá-lo e a mapear o desfecho; as três chamadas de cliente a `getTables()` vão para hook em `features/dashboard/hooks/`; a página deixa de importar `lib/services` por valor e a entrada dela sai do baseline (150 → 149). **Estado em 02/12:** o `3a5b63f3f` do #1475 já tirou a aresta (149) e já criou o hook, mas com o carregador em `my-app/lib/dashboardTablesSsr.ts`; falta levar o carregador para a forma do §5.4 e apagar o de `lib/`, em commit novo por cima (sem amend), com o baseline parado em 149. Nenhuma rota, redirecionamento, `props` ou texto muda; os logs mantêm o texto e um muda de posição (§5.4). Teste do item: os dois comandos acima; teste de unidade do carregador com um caso por desfecho do §5.4 (`no-token`, `unauthorized` com 401 e com 403, `error`, `empty`, `ok`, e o erro sem `status` relançado); conferência em build de produção dos ramos que dá para provocar: sem cookie → login, cookie inválido → login e cookie apagado, conta sem tabelas → setup, conta com tabelas → dashboard.
11. `Fn-FIM` (um por fase): os critérios do §4.4.
12. `F7-FECHA`: baseline com 0 entradas `U10`, emenda final do ADR, frase de transição fora do Contrato.

## 7. Forks — F-VH-1 a 8 RATIFICADOS; F-VH-9 com RATIFICAÇÃO PENDENTE

**Em 02/12/2026:** F-VH-1 a F-VH-8 estão ratificados; o **F-VH-9 está com RATIFICAÇÃO PENDENTE** (última linha da tabela e a seção dele, no fim deste §).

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
| F-VH-9 | **RATIFICAÇÃO PENDENTE** (aberto em 02/12; dono, chat: "Sim, abre o fork") | nenhum enquanto pendente; se ratificado como recomendado, item `P0-14` |

**`features/dev/seed/**` (condição do F-VH-3 a).** A opção dizia "sai da regra por `pathNot` nomeado, se for confirmado que é ferramenta de desenvolvimento". Lido em `dc761644c` (grau: verificado): o `README` de `features/dev` diz que é só de desenvolvimento, mas `pages/dashboard/index.tsx:12` importa `runDevSeed` de forma estática, e o botão liga por `NEXT_PUBLIC_ENABLE_DEV_SEED`, por `?devSeed=1` na URL ou pela chave `enable_dev_seed` do `localStorage` (linhas 103–117). O código vai no bundle de produção: a condição não se confirmou. O PR-0 **não** põe o `pathNot`; a aresta de `features/dev/seed/utils/ApiClient.ts` fica no baseline (164, não 163). Tirar depois é uma linha na regra e uma entrada a menos no baseline, se o dono confirmar. O seed alcançável em produção é achado fora de escopo: vai descrito no corpo do PR-0 e no relatório (filha fora da meta, a caixa recusa: matriz §8b).

**Trava (F-VH-4 a): o que ela não pega.** Compara contagem, como a opção ratificada descreve. Um PR que tire uma aresta da `U10` e ponha outra passa, e arquivo movido com o baseline regenerado também, embora o Contrato diga que "arquivo movido ou renomeado conta como novo": nesse caso quem pega é o diff do baseline e o `CODEOWNERS`. A comparação por aresta fecharia isso; é mais do que foi ratificado e fica anotada no `destino` da `L-20261202-014355-7fff`, junto com `U1`–`U7` e o server.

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

### F-VH-9 — Caminho tela → módulo de `lib/` → serviço (aberto em 02/12/2026, RATIFICAÇÃO PENDENTE)

**Origem.** A `U10` cobra `pages/` e `features/`. `lib/` ficou fora do `from`, e o Contrato §3 lista `lib/**` inteiro em "Pode". Com isso um módulo de `lib/` que importe serviço passa no gate, e a tela que importa esse módulo chega ao serviço sem hook. A fase 1 usou esse caminho uma vez (`my-app/lib/dashboardTablesSsr.ts`, commit `3a5b63f3f`), e o F-VH-8 o desfez. Perguntado "Abro o fork para fechar na `U10` o caminho tela → `lib/` → serviço?", o dono respondeu no chat, em 02/12/2026: **"Sim, abre o fork"**. A frase abre o fork. Nenhuma opção abaixo está ratificada, e nada dele foi escrito no #1474.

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

O `scripts/baseline-so-encolhe.mjs` conta as entradas pelo nome da regra (`U10-view-via-hook`), reprova se a contagem cresceu contra a base do PR e só dispensa quando a config da base ainda não tem esse nome.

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

**Itens que passam a existir se o fork for ratificado como recomendado** (não valem até lá, e não estão no §6):

- **`P0-14`** (no #1474, commit isolado): o `from` da `U10` passa a `^(pages|features|lib)/` com `^lib/services/` e `^lib/context/[^/]+Context\.tsx$` no `pathNot`. O baseline ganha só a aresta `lib/dynamicTableFetch.ts` → `lib/services/dynamic-table.service.ts` (165). Mudam o Contrato §3 (linhas "Pode", "Não pode" e a do gate), o `my-app/CLAUDE.md` (gate que hoje diz "em `pages/` e `features/`") e a emenda do `ADR-ARCH-BOUNDARIES.md`, com as provas plantadas e a saída colada: (1) módulo comum de `lib/` importa serviço por valor e falha; (2) `lib/hooks/useX.ts` passa; (3) `lib/services/a.ts` → `lib/services/b.ts` passa; (4) `lib/context/XContext.tsx` passa; (5) `lib/context/x.ts` falha; (6) `lib/XContext.tsx`, fora da pasta, falha; (7) `import type` a partir de `lib/` passa.
- **Um item na fase 2** (`features/crm` e `features/dashboard`, §4.2): o 9.4 (a). `fetchAllRows`, o tipo `DynamicRow` e as constantes `PAGE_SIZE` e `MAX_PAGES` vão juntos para `lib/services/dynamic-table.service.ts`, sem mudança de comportamento; `lib/dynamicTableFetch.ts` é apagado. `features/crm/lib/crmFetch.ts`, que só reexporta, é apagado: os 6 hooks e o `dynamic-tables.client.ts` importam do serviço, e o `OpportunityCreateModal.tsx` recebe por hook. Baseline: sai a aresta de `lib/` e saem as duas do modal; nenhuma entra.
- **§10, fase 2:** entram `my-app/lib/dynamicTableFetch.ts`, `my-app/lib/services/dynamic-table.service.ts`, `my-app/features/crm/lib/crmFetch.ts` e os quatro testes que citam esses módulos (`features/crm/lib/__tests__/crmFetch.test.ts`, `features/crm/components/__tests__/OpportunityCreateModal.brd.test.tsx`, `features/crm/hooks/__tests__/schemaEnvelope.test.tsx`, `lib/__tests__/swallowedLoadFailures.test.tsx`).

**O que muda no que já foi ratificado.** O alcance do F-VH-1 (b), `pages/**` mais `features/**` que não é hook, ganha `lib/**` fora de `lib/services`. A linha "Pode" do Contrato §3, que hoje diz `lib/**`, passa a nomear hook de `lib/`, provedor de contexto e o próprio `lib/services`. O F-VH-4 não muda: a trava conta o mesmo nome de regra.

**O que o fork toca do que está em andamento.** Fato (verificado): nenhum item `F1-*` e nenhum arquivo do PR-0 toca os dois arquivos de `lib/`. Regra: pela `D-2026-10-28-FLUXO-AUTONOMO`, fork novo no meio da execução para o nó e vira pergunta ao dono; se a fase 1 segue enquanto ele não responde é decisão dele, não deste BRIEF. Para o #1474 há uma dependência de ordem: a recomendada do 9.3 pede a ratificação **antes** de o #1474 entrar no lote de merge.

**O que continua aberto com qualquer opção:**

- `components/**` que não é hook importando serviço por valor: 5 arestas (`components/layout/Navbar.tsx`, `components/widgets/chat/components/DocumentSelector.tsx`, `components/widgets/crm-report/CrmReportWidget.tsx`, `components/widgets/dashboard-grid/dashboard-grid.tsx`, `components/widgets/erp-view/ErpViewWidget.tsx`). É da `U8`, do `MODULE-BOUNDARIES`; não planejo.
- Chamada de rede direta em `lib/`: `lib/context/AuthContext.tsx:72` e `:164` chamam `fetch` (`/auth/me` e `/auth/logout`). `lib/**` está fora da `R2b` e da `U1`. A tela não chega a serviço por aí; é outro assunto, descrito no §11.
- A função comum exportada de dentro de um `use*.ts` (F-VH-1): o `depcruise` não vê símbolo.

## 8. Pendente de validação externa

Nenhuma regra contábil, fiscal ou legal entra neste BRIEF: é refatoração de camada, sem mudança de comportamento. As fases 3 a 7 tocam tela fiscal/contábil; o que as protege é o teste que já existe, a conferência em build de produção (§4.4, item 6) e o revisor independente. Nenhum gate humano (PVA, NF-e, RFB) é acionado.

## 9. Insumos ausentes (não varri)

1. **Nó no vault.** A lacuna tem `no: ""`; não há nota em `docs/plano/nos/` onde gravar `write_set` e `registros`. O write-set fica só no §10 até o dono ou um fold criar a nota.
2. **#1468 fora da `main`:** `skills-archive/README.md` e `GENERATION_RULES_FRONTEND.md` não existem na base do PR-0 (item `P0-8`).
3. **`import { type X }` no `depcruise`:** não testei se o especificador de tipo em import comum sai como `type-only` (prova 4 do §3.3).
4. **Proteção da `main`:** não verifiquei se exige aprovação de code owner para o baseline (pesa em F-VH-4).
5. **`features/dev/**` no build de produção:** não li (pesa em F-VH-3).
6. **Estado do frontend do `MODULE-BOUNDARIES`:** li o BRIEF, não a branch de integração dele (pesa em F-VH-5).
7. **Quantos hooks cada fase cria:** não contei. Depende de quantas telas dividem a mesma leitura; a sessão de feature decide item a item, reusando os hooks que já existem (§1.4).

## 10. Write-set

| PR | Arquivos |
|---|---|
| **PR-0** | `.claude/skills/_ARCHITECTURE-CONTRACT.md`, `my-app/.dependency-cruiser.cjs`, `my-app/.dependency-cruiser-known-violations.json`, `my-app/eslint.gate.config.mjs`, `my-app/CLAUDE.md`, `docs/adr/ADR-ARCH-BOUNDARIES.md`, `docs/claude-skills/GENERATION_CONTRACTS.md`; com F-VH-4 a: `scripts/baseline-so-encolhe.mjs`, `scripts/baseline-so-encolhe.test.mjs`, `.github/workflows/ci.yml`, `CLAUDE.md` (raiz, uma linha no §⛔); com o #1468 na `main`: `.claude/skills-archive/README.md`, `docs/claude-skills/GENERATION_RULES_FRONTEND.md` |
| **Fase 1** | `my-app/pages/{crm/leads,documents,dashboard,users}/**`, `my-app/features/interview/{components,hooks}/**`, `my-app/features/{users,documents,dashboard,crm}/hooks/**` (novos; F-VH-7), baseline; com o F-VH-8 ratificado: `my-app/features/dashboard/ssr/**` (novo; `F1-4`) |
| **Fase 2** | `my-app/features/crm/{components,hooks}/**`, `my-app/features/dashboard/**`, baseline |
| **Fases 3–7** | `my-app/features/accounting/{components,hooks}/**` (com F-VH-1 b também `AccountingView.tsx`, `governance/**`, `lib/**`), baseline; na fase 7, `docs/adr/ADR-ARCH-BOUNDARIES.md` e `.claude/skills/_ARCHITECTURE-CONTRACT.md` |

**Choke points (PAR-001), seriais com o `MODULE-BOUNDARIES` frontend:** `.claude/skills/_ARCHITECTURE-CONTRACT.md`, `my-app/.dependency-cruiser.cjs`, `my-app/.dependency-cruiser-known-violations.json`, `docs/adr/ADR-ARCH-BOUNDARIES.md`. O baseline é editado por todo commit de item: dentro de uma fase os commits são seriais.

## 11. Achados fora de escopo

- `L-20261202-014355-7fff` (débito, engenharia, G4 · E4 · silencioso · verificado): "o baseline só encolhe" não tem trava mecânica em nenhum dos dois pacotes; o CI só roda `npm run check:arch`, e `npm run check:arch:baseline` num PR absorve violação nova de qualquer regra. O F-VH-4 trata disso só para a `U10`; `U1`–`U7` e o server ficam com essa lacuna.

- (02/12, sem id na caixa: saiu P2 de engenharia, fora da meta, e o `add` com `--pai` recusou; matriz §8b) `my-app/lib/context/AuthContext.tsx:72` e `:164` chamam `fetch` direto, sem passar por `lib/services` nem pelo `api-client`. A `R2b` e a `U1` não olham `lib/**`. Classe `spec`, engenharia; o fato é **verificado** (leitura do arquivo), se é desvio ou desenho do bootstrap de sessão é **não avaliado**. Apareceu ao medir o F-VH-9 e não é fechado por ele.

O resto do que apareceu está nos forks (ordem com o `MODULE-BOUNDARIES`, F-VH-5) ou é trabalho já planejado de outro nó (`U8`/`U9` ainda desligadas no `my-app`, do `MODULE-BOUNDARIES` PR-9.x).

## 12. Primeiro comando da sessão de feature (forks F-VH-1 a 7 ratificados e "executa" do PR-0 dados em 01/12/2026)

```bash
git fetch origin && git switch -c contrato/view-via-hook-pr0 origin/main
cd my-app && npm run check:arch      # verde antes de mexer; depois, o comando do §1.1 para conferir N
```

Se N divergir da tabela do §1.3 para a variante ratificada, a sessão registra o número novo na emenda do ADR e segue; divergência acima de 10 arestas vai no corpo do PR com a lista dos arquivos novos.

## Gates de envio [OPS-001]

1. **Objetivo:** o TLDR e os §2 a §4 dão o que a lacuna pede: a redação do §3, a regra no gate existente, a medida por comando, as fases e os forks.
2. **Grau:** os números dos §1.2, §1.3 e §4.2 são **verificados** (comando rodado em `dc761644c`); "o mock do serviço continua valendo" é **inferido**; "`features/dev` é ferramenta de desenvolvimento" é **assumido** (§9).
3. **Caso adversarial tentado:** que a medida de 01/12 estivesse inflada por testes ou por hooks dentro de `components/`. Não estava: o `grep` exclui `__tests__`, e nenhum hook em pasta `components/` importa serviço. O que apareceu foi o inverso: a medida deixa de fora 27 arquivos que acessam serviço sem estar em `components/` (§1.3).
4. **Checagem que teria falhado:** a soma por fase (§4.2) fecha em 121 arquivos e 169 arestas, as mesmas do grafo; a regra candidata rodou no `depcruise` real e a primeira forma do `path` foi recusada (§3.1), o que corrigiu o esboço.
5. **Duas primeiras linhas:** o TLDR traz a medida, o tamanho do PR-0 e da migração, e o risco principal (alcance literal deixa telas e auxiliares de fora).

**F-VH-9 (02/12):** os números são **verificados** (`depcruise` real em `ce462f47e`, quatro formas do `from`). Caso adversarial tentado: que fechar na origem não bastasse, por haver serviço reexportado por valor fora de `lib/services` ou módulo de `lib/` falando com o `api-client`. Não há nenhum dos dois; apareceu só o `fetch` direto do `AuthContext.tsx` (§11). Checagem que teria falhado: o filtro de reexport foi calibrado no reexport conhecido do `crmFetch.ts` antes de eu citar "nenhum", e as contagens 166 e 165 saíram da regra rodada, não de soma à mão.
