# Regras de geração: frontend e analytics

> Regras de gate que as skills `*-generator` cobravam até serem arquivadas em 29/11/2026 (`.claude/skills-archive/`) e que
> não tinham outra casa ativa. O texto de cada regra é a linha-resumo literal do `governance.md` da skill, com o ID
> original; "caso `<id>`" cita o eval da skill, em `.claude/skills-archive/<skill>/evals/`.
> Paths e nomes por camada: `GENERATION_CONTRACTS.md`. **Em conflito, prevalece `.claude/skills/_ARCHITECTURE-CONTRACT.md`.**
> O que não veio, e por quê: `.claude/skills-archive/README.md`.

## Analytics KPI (processor no server)

Origem: `.claude/skills-archive/analytics-kpi-generator/governance.md`.

- `AKPI-002` — processor é função pura do `context`: sem `import React`, sem Express (`res.json`/`res.status`/`req`), sem `prisma.*` direto (DOMAIN-BOUNDARY backend-só-processor, não camada HTTP).
- `AKPI-005` — registro em `kpis/<category>/index.ts` via `registerProcessor` + `import` do template (auto-`registerTemplate`); KPI não-registrado é órfão.

## API Contract Sync

Origem: `.claude/skills-archive/api-contract-sync-generator/governance.md`.

- `SYNC-003` — path **e** verbo do `apiClient` batem com a rota em `routes/<resource>.ts`.
- `SYNC-006` — resposta envelopada (`{ success, data }` / paginação) é desempacotada, não tratada como `T` cru.

## Dashboard KPI ponta a ponta

Origem: `.claude/skills-archive/dashboard-kpi-end-to-end-generator/governance.md`.

- `DASHKPI-002` — template do KPI registrado (`registerProcessor` + `import` do template no index).
- `DASHKPI-003` — hook de dados analíticos que busca via service layer (`analytics.service`/`DashboardDataContext`), nunca `apiClient`/`fetch` direto.
- `DASHKPI-004` — KPI card widget que consome o hook e reusa o card canônico `DashboardKpiCard`, sem `zinc-*`; regressão `regression-1` cobre o anti-padrão CRM (card/gráfico bespoke).
- `DASHKPI-005` — cadeia inteira ligada (widget→hook→service→template→processor registrado); um elo faltando = FAIL.

## API Service (lib/services)

Origem: `.claude/skills-archive/frontend-api-service-generator/governance.md`.

- `FEAPI-001` — toda chamada via `apiClient` (`../api/api-client`); nunca `fetch`/`process.env` direto.
- `FEAPI-003` — métodos expõem o envelope `{ success, data }` (com `pagination` nas listagens).
- `FEAPI-004` — tipos locais, mesmo nome do `Response` DTO, sem import de `server/` (regressão: drift de import → `regression-1`).
- `FEAPI-006` — path bate exatamente com `/api/<x>` registrado no backend.

## Component

Origem: `.claude/skills-archive/frontend-component-generator/governance.md`.

- `FECOMP-001` — interface de props tipada no mesmo arquivo, zero `any`; caso dedicado `edge-1` (form field tipado).
- `FECOMP-005` — tipo `modal`: props `isOpen`/`onClose`/`onConfirm?`.
- `FECOMP-006` — tipo `form-field`/`card` com dados: loading (`LoadingSpinner`) e empty state.

## Context Provider

Origem: `.claude/skills-archive/frontend-context-provider-generator/governance.md`.

- `FECTX-001` — Context tipado via `createContext<...Type | undefined>(undefined)` (import de `react`).
- `FECTX-002` — Provider exportado que envolve `children` com `<...Context.Provider>`.
- `FECTX-003` — hook de consumo `use<Name>()` que lê via `useContext`.
- `FECTX-004` — o hook lança erro quando usado fora do Provider (`if (!ctx) throw ...`); caso dedicado `edge-1`.
- `FECTX-005` — `value` memoizado com `useMemo` (evita re-render de todos os consumidores).

## Feature Module

Origem: `.claude/skills-archive/frontend-feature-module-generator/governance.md`.

- `FEMOD-001` — scaffold multi-arquivo: View principal (named export) + hook de dados separados; a View não declara fetch inline.
- `FEMOD-002` — barrel público `index.ts` re-exporta a View; o app importa pela API pública, não pelo caminho profundo.
- `FEMOD-004` — acesso a dados vive no hook (service layer / `DynamicTableService`); caso dedicado `edge-1`.
- `FEMOD-005` — registro do dynamic import (`{ ssr: false }`) em `pages/dashboard/index.tsx` + switch do dashboard.

## Hook

Origem: `.claude/skills-archive/frontend-hook-generator/governance.md`.

- `FEHOOK-003` — estado tripartido `data`/`loading`/`error` exposto via `useState`.
- `FEHOOK-005` — `useEffect` com cleanup e deps array correto (flag de cancelamento).
- `FEHOOK-006` — sem regra de negócio no hook; dados derivados em `useMemo([deps])`.

## Kanban Workflow

Origem: `.claude/skills-archive/frontend-kanban-workflow-generator/governance.md`.

- `FEKANBAN-004` — detalhe do card via modal canônico (`KanbanCardDetailModal`), nunca `router.push` para rota de detalhe; modal de captura quando a etapa exige input.

## Page

Origem: `.claude/skills-archive/frontend-page-generator/governance.md`.

- `FEPAGE-005` — dynamic imports `{ ssr: false }` para a View e libs pesadas, fora do `_app`.

## Widget

Origem: `.claude/skills-archive/frontend-widget-generator/governance.md`.

- `FEWIDGET-001` — superfície raiz `h-full w-full` compatível com `react-grid-layout`; nunca dimensões fixas em px (caso dedicado `edge-1`).
- `FEWIDGET-002` — estado **loading** explícito (skeleton/spinner durante `isLoading`).
- `FEWIDGET-003` — estado **error** explícito com retry button.
- `FEWIDGET-004` — estado **empty** explícito e distinto de loading/error.
- `FEWIDGET-005` — dados via `DashboardDataContext` (`useDashboardData()`) ou hook dedicado.
- `FEWIDGET-006` — props interface tipada e exportada, sem `any`.
