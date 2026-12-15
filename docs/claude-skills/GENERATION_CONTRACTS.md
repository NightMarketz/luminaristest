# Generation Contracts

> Regras cross-cutting de arquitetura e qualidade (gate) vivem em `.claude/skills/_ARCHITECTURE-CONTRACT.md`. Este arquivo cobre apenas o scaffolding (paths/nomes) por camada.
>
> Regras de gate por camada que vieram das skills `*-generator` arquivadas em 29/11/2026 (texto literal, com o ID original) ficam em arquivos irmãos, para ler só o da camada tocada:
> - Backend, em `GENERATION_RULES_BACKEND.md`: Controller · DTO · Policy · Prisma Model · Repository · Test Suite · CRUD Resource (slice) · Fullstack Feature (slice) · Job / Seed.
> - Frontend, em `GENERATION_RULES_FRONTEND.md`: Analytics KPI (processor no server) · API Contract Sync · Dashboard KPI ponta a ponta · API Service (lib/services) · Component · Context Provider · Feature Module · Hook · Kanban Workflow · Page · Widget.
> - Pipelines, em `GENERATION_RULES_PIPELINES.md`: Chat (agente e RAG) · Document Processing · Interview Setup.

## Backend Route Contract

- File: `server/src/routes/<resource>.ts`
- Pattern: `import { Router } from 'express'`, named controller imports, `const router = Router()`, `router.get/post/put/patch/delete`, `export default router`
- **Registration = 2 toques (auth is deny-by-default):**
  1. Import + mount in `server/src/routes/index.ts` at `/api/<resource>`
  2. OpenAPI: Add JSDoc `@openapi` blocks in `server/src/routes/docs/<feature>.paths.ts`
  - **Do NOT touch `server/src/middleware/auth.ts` for protected routes** — the middleware denies any `/api/*` request without a valid JWT by default (the old `protectedApiPaths` array no longer exists; forgetting a registration fails closed with 401, never open). A **public** route is the explicit exception: add a `{ path, method, match: 'exact' | 'prefix' }` rule to the `publicApiRoutes` array inside the middleware itself.

## Backend Controller Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_BACKEND.md` § Controller
- File: `server/src/controllers/<Resource>Controller.ts`
- Exports: Named async functions only — no default export
- Signature: `async (req: Request, res: Response) => { ... }`
- Zod validation: Inline schemas named `<Action><Resource>Schema` (e.g., `CreateAppointmentSchema`)
- Validation guard: `const parse = Schema.safeParse(req.body); if (!parse.success) return res.status(400).json({ success: false, error: parse.error.flatten() })`
- User context: `const actor = getUserContextFromRequest(req)`
- Service: `const service = getFactory().get<Resource>Service()`
- Success response: `return res.json({ success: true, data: result })` or `res.status(201).json(...)` for creation
- Error handling: `return handleApiError(error, res)` in catch block
- No business logic in controllers — delegate to service immediately

## Backend Service Contract

- File: `server/src/features/<resource>/services/<Resource>Service.ts`
- Pattern: `export class <Resource>Service { constructor(private repo: I<Resource>Repository, private policy: I<Resource>Policy) {} }`
- Typed error throws: `ServiceError`, `ForbiddenError`, `NotFoundError`, `UnauthorizedError`, `ValidationError` from `lib/errors`
- Auth check: call `this.policy.canXxx(actor, targetId?)` before any data access
- Factory registration: Add to `lib/factory.ts` constructor + getter method `get<Resource>Service()`
- Interface: Create `I<Resource>Service.ts` only if the service has complex public API or is injected into other services
- Actor param: services accept `actor: IUser | null` (import `IUser` from `features/users/public/user.types`, NOT `@prisma/client` and not `users/models/` directly; the `Role` enum comes from the same file); `UserContext` from the controller is structurally assignable to `IUser`
- Never import prisma directly — always via repository
- **Prisma model types** (in repositories/interfaces) import from `'generated/prisma'`, NEVER `@prisma/client` (the project uses a custom Prisma output path)

### Orchestration-over-DynamicTable variant

For DynamicTable-backed domains (leads, ERP, CRM) the service orchestrates `DynamicTableService` instead of owning a Repository/Policy (pattern: `LuminarisAgentService`, `CrmPipelineService`):
- Inject `DynamicTableService` + `IDynamicTableRepository`.
- Resolve tables by `internalName` (preset key): `repository.findTableByInternalName(user.userId, 'leads')`.
- `createTableData(user, tableId, { data })` / `getTableData(user, tableId, page, limit)` take the **tableId**; `updateTableData(user, dataId, { data })` / `deleteTableData(user, dataId)` take the **record dataId** (table resolved internally).
- No redundant policy — `DynamicTableService` already enforces `canManageData` on every write.

## Backend Repository Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_BACKEND.md` § Repository
- File: `server/src/features/<resource>/repositories/<Resource>Repository.ts`
- Interface: `server/src/features/<resource>/repositories/I<Resource>Repository.ts`
- Pattern: `export class <Resource>Repository implements I<Resource>Repository { ... }`
- Always imports: `import prisma from '../../../lib/prisma'`
- Prisma model access: `prisma.<modelName>.findMany/findUnique/create/update/delete`
- Bulk ops: use `prisma.$transaction([])`
- Soft delete: `where: { deletedAt: null }` filter on all finds; set `deletedAt: new Date()` on delete
- Password exclusion: explicit `select: {}` without `password` field in all public-facing queries

## Backend Policy Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_BACKEND.md` § Policy
- File: `server/src/features/<resource>/policies/<Resource>Policy.ts`
- Interface: `server/src/features/<resource>/policies/I<Resource>Policy.ts`
- Pattern: `export class <Resource>Policy implements I<Resource>Policy { canXxx(actor: IUser | null, targetId?: string): boolean {} }`
- Actor type: always `IUser | null` — null means unauthenticated
- Role check: `actor.role === Role.ADMIN` or `actor.id === targetId`
- No throws — return boolean only
- Methods naming: `canCreate`, `canView`, `canUpdate`, `canDelete`, `canListAll`, `canChangeXxx`

## Backend DTO Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_BACKEND.md` § DTO
- File: `server/src/features/<resource>/dtos/<Resource>Dto.ts`
- Pattern: One file per resource with Create, Update, and Read schemas
- OpenAPI JSDoc: `@openapi components: schemas: <Name>:` comment block above each schema
- Types: `export type <Resource>Dto = z.infer<typeof <Resource>Schema>`
- Type guards: `export function is<Resource>Dto(obj: unknown): obj is <Resource>Dto { return <Resource>Schema.safeParse(obj).success }`
- Validation messages: Inline strings like `'Name cannot exceed 100 characters'`
- Domain model: Companion `<resource>/models/<Resource>.model.ts` with `interface I<Resource>` and enums

## Backend Feature Folder Contract

> Gate: `cd server && npm run check:arch` (rules `M1`, `M1a`, `M3`, `M4`, `D2`; decision in `docs/adr/ADR-MODULE-BOUNDARIES.md` §10–§11).

- Layer folders of `server/src/features/<resource>/`: `services/`, `repositories/`, `policies/`, `models/`, `dtos/`, `domain/`, `ports/`, `adapters/`, `public/`. New feature code goes into one of them — no loose file and no new ad-hoc folder at the feature root
- Pure logic (calculation, mapping, static table): `server/src/features/<resource>/domain/` — never imports a repository, service, controller, route, `lib/prisma` or Express
- Interface of something external to the feature: `server/src/features/<resource>/ports/`; its implementation: `server/src/features/<resource>/adapters/`
- Cross-feature import: only `server/src/features/<other>/public/**`. Never `<other>/repositories/`, `services/`, `models/` or `dtos/`
- Missing public file: create it in the **target** feature in the same change — types (and enums or constants that live in `models/`) in `public/<name>.types.ts`, functions or executable ports in `public/<name>.ts`. `public/` only re-exports; it never imports `repositories/`, and a `public/<name>.types.ts` imports only the `models/` and `dtos/` of its own feature (rule `M4`)
- Policies, models and DTOs import from another feature only `public/<name>.types.ts`
- Reference: `server/src/features/accountingBinding/public/bindingScope.ts` and `bindingScope.types.ts`; `server/src/features/users/public/user.types.ts` (`IUser` and `Role`)

## Frontend Page Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_FRONTEND.md` § Page
- File: `my-app/pages/<resource>/index.tsx` and `my-app/pages/<resource>/[id].tsx` if needed
- Auth guard: use `withAuth` HOC from `lib/hoc/withAuth.tsx` OR check `useAuth()` and redirect
- i18n: `export const getServerSideProps = async ({ locale }) => ({ props: { ...(await serverSideTranslations(locale, ['common', '<namespace>'])) } })`
- Dynamic imports: heavy components loaded with `dynamic(() => import(...), { ssr: false })`
- Page-level data: a feature hook (`use<Name>.ts`) calls the `lib/services/*.service.ts`; the page and the View consume the hook and never import the service (Contract §3, rule `U10-view-via-hook`). `getServerSideProps` never imports a service: it stays with `serverSideTranslations`, and when a decision must leave the server before first paint (redirect, session check, error state) it calls a server loader `features/<module>/ssr/<name>.ssr.ts`, which takes `req` and is imported only by `pages/**` (Contract §3, rule `U11-ssr-loader-so-da-pagina`)

## Frontend Feature Module Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_FRONTEND.md` § Feature Module
- Directory: `my-app/features/<name>/`
- Sub-folders: `components/`, `hooks/`, `types/`, `utils/`, `services/` (optional)
- Cross-feature import: only through `my-app/features/<other>/public/` (rule `U9` of `cd my-app && npm run check:arch`); create the file in the target feature's `public/` when it does not exist
- Only hook files (`use<Name>.ts(x)`) import `lib/services/**` by value; components, Views and data helpers receive state and actions from the hook (`import type` is free)
- Category view: `my-app/features/dashboard/category-views/<name>/<Name>View.tsx` as main export
- Registration: Add dynamic import in `my-app/pages/dashboard/index.tsx`

## Frontend Widget Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_FRONTEND.md` § Widget
- Directory: `my-app/components/widgets/<name>/`
- Props: explicit TypeScript interface `<Name>WidgetProps`
- States: must handle loading, error, and empty states explicitly
- Layout: compatible with `react-grid-layout` grid constraints (w/h units)
- Context: read from `DashboardDataContext` for shared state; local state for widget-specific

## Dynamic Table Preset Contract

- File: `server/src/features/dynamicTables/domain/presets/modules/<category>/<Name>Module.ts`
- Export: named `export const <name>Module = { name, description, category, schema: { defaultDisplayField, fields: [...] } }`
- Field types: `string`, `number`, `date`, `datetime`, `boolean`, `select`, `relation`
- Relation fields: `{ type: 'relation', relation: { targetTable: '@@PRESET_TABLE_KEY::<internalName>' } }`
- Field presets: reuse from `domain/presets/fields/` (e.g., `import { email, phone } from '../../fields/text/TextPresets'`)
- Registration: Add to system preset in `domain/presets/systems/<System>Preset.ts`
- **Limites de plataforma (gate — ver Contrato §2.1):** dinheiro = inteiro em **centavos** (`numberFormat:'integer'`), nunca decimal/float; hierarquia por **code codificado** (`parentId` auto-relacional NÃO é suportado — não há precedente nem tree view); `compositeUnique` é app-level/TOCTOU, **não** constraint de DB.

## Analytics KPI Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_FRONTEND.md` § Analytics KPI (processor no server)
- Processor file: `server/src/features/analytics/domain/kpis/<name>/<Name>KpiProcessor.ts`
- Processor type: `export const <name>KpiProcessor: AnalyticsProcessor = async (context): Promise<ChartDataPoint[]> => { ... }`
- Context destructure: `const { rows, params, table } = context`
- Single-pass: iterate rows ONCE accumulating all metrics
- Template file: `server/src/features/analytics/domain/kpis/<name>/<Name>KpiTemplate.ts`
- Registration: Add to `server/src/features/analytics/domain/kpis/index.ts`
- Test: `__tests__/<Name>KpiProcessor.test.ts` with mock rows

## Workflow Transition Service Contract

- Service file: `server/src/features/<domain>/services/<Domain>WorkflowService.ts` (orquestração — sem Repository/Policy próprios)
- Constructor: injects `DynamicTableService` + `IDynamicTableRepository`
- Table resolution: `repository.findTableByInternalName(user.userId, internalName)` → `NotFoundError` se não instalada
- Atomicidade: todas as escritas dentro de `dynamicTableService.runInTransaction(async (tx) => {...})` com `createTableData`/`updateTableData` recebendo `{ tx }`
- Side effects: condicionais ao tipo de etapa de destino (ex.: criar proposta em etapa `proposal`); transição + efeitos commitam/rollback juntos
- DTO: `dtos/<Domain>Transition.dto.ts` (Zod + `@openapi` + type guard); Controller fino (`safeParse` + factory + `handleApiError`); Route 2-toques (`index.ts` + `docs/<feature>.paths.ts`; auth deny-by-default); Factory getter `get<Domain>Service()`
- Test: `buildService` + mock `runInTransaction`/`findTableByInternalName`; assert atomicidade (1× `runInTransaction`) + cross-tenant `NotFoundError`
- Golden ref: `server/src/features/crm/services/CrmPipelineService.ts` (`advanceStage`)
- **Caminho de dinheiro (gate — ver Contrato §2.1):** valores em **centavos inteiros**; invariantes de fechamento (`Σdébito=Σcrédito`) = igualdade inteira exata; idempotência via `compositeUnique(sourceKey)` + check no service com **teto `atalho:` nomeado** (não é constraint de DB); registro postado/terminal imutável exige **guarda de delete** na camada de serviço (soft-delete não consulta `immutableAfter`).

## Frontend Kanban Workflow Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_FRONTEND.md` § Kanban Workflow
- Board file: `my-app/features/<module>/<Name>Board.tsx` — REUSA `InternalKanbanView`/`KanbanColumn`/`KanbanCardDetailModal` + `@dnd-kit` (`DndContext`/`PointerSensor`/`DragOverlay`)
- Hook: `hooks/use<Name>Board.ts` — colunas (status-enum OU stage-relation filtrada pelo pai ativo) + `handleDragEnd`
- Drag-end: `DynamicTableService.updateRecord` (simples) OU endpoint de transição (efeitos colaterais), com optimistic update + rollback
- Card click → `KanbanCardDetailModal` (modal, NUNCA `router.push`)
- Create → `FloatingActionButton`; filters → `KanbanFilterBar`; container full-height; resolve por `internalName`; pagina ao ler
- Golden ref: `my-app/features/dashboard/category-views/kanban/InternalKanbanView.tsx` (+ `hooks/useKanbanLogic.tsx`). Verificada: `my-app/features/crm/components/CrmPipelineBoard.tsx`. Anti-exemplo: `my-app/pages/crm/pipeline.tsx` antigo (board estático)

## Frontend Table Screen Contract

> Skill: `frontend-table-screen-generator`

- Wrapper file: `my-app/features/<module>/components/<Name>TableScreen.tsx` — REUSA `GenericTabbedView` (que traz `GenericTable`/`GenericRow`/`RowActionsCell` + `GenericFilterBar` + `StandardPagination` + relation lookups). **Não** escreva `<table>` próprio.
- Resolve a `IDynamicTable` (com schema) por `internalName` via `DynamicTableService.getTables()` (`find(x => x.internalName === key || x.name === 'Human Name')`, nunca `[0]`); `useMemo`; estados loading/error/não-instalada.
- Render: `<GenericTabbedView tables={[table]} title={t(titleKey)} description={t(descriptionKey)} />` — CRUD (create→`createRecord`, edit→`updateRecord`, delete soft→`deleteRecord`), filtros, sort e paginação (25/pg) vêm do wrapper.
- Página: shell full-height + `withAuth` + `serverSideTranslations(locale, ['common', '<namespace>', 'database'])` — o `database` namespace é obrigatório (cabeçalhos/filtros do `GenericTabbedView`).
- Duas camadas de paginação (não confundir): **rede** = `useTableData` busca TODAS as páginas (limit=200 até `totalPages`, derrota o cap de 50 da API); **display** = `GenericTabbedView` fatia o conjunto carregado em 25/pg via `StandardPagination`. Validar com **>50 registros**.
- Golden ref: `my-app/features/dashboard/category-views/shared/GenericTabbedView.tsx` (+ verificada: `my-app/features/crm/components/CrmTableScreen.tsx`). Anti-exemplo: `RecordTable.tsx` (deletado)

## Frontend Modal Contract

> Skill: `frontend-modal-generator`

- Modal file: `my-app/features/<module>/components/<Name>Modal.tsx` — construído sobre `my-app/components/ui/Modal.tsx` (`{ isOpen, onClose, title?, children, maxWidth?, footer?, headerActions?, isDirty?, themeColor? }`); **não** reimplemente portal/overlay/esc/focus-trap.
- Estado na view-pai: `const [selected, setSelected] = useState<T|null>(null)`; `isOpen={!!selected}` + `onClose={() => setSelected(null)}`. O clique de detalhe **substitui** qualquer `router.push`.
- Tipos: `detail` (conteúdo do registro + ação via service + `onChanged?`), `edit` (form/`DynamicForm` → `updateRecord`, `isDirty`), `confirm` (reusa `ConfirmDeleteModal`/`ConfirmModal`), `capture` (coleta input → `onConfirm(payload)`; cancelar = nenhuma escrita).
- Escritas via service layer; props sem `any`; loading/error; i18n via `t()`; `neutral`/`rounded-2xl`/dark.
- Golden refs: `my-app/components/ui/Modal.tsx`, `KanbanCardDetailModal.tsx`, `ConfirmDeleteModal.tsx` (+ verificadas: `my-app/features/crm/components/Lead360Modal.tsx`, `ProposalCaptureModal.tsx`)

## RAG / Document Processing Contract

- Gate rules (IDs das skills arquivadas): `GENERATION_RULES_PIPELINES.md` § Document Processing
- Extractor: `server/src/lib/vector/extractors/<type>.ts` — exports async fn returning `{ text: string }`
- Chunking: via `server/src/lib/vector/chunking.ts`
- Embedding: por usuário, via `IUserEmbedder` (`server/src/lib/embedding/UserEmbedder.ts`) — `embed(userId, texts)` devolve `{ vectors, stamp, dims }`; o `stamp` gravado na indexação é o mesmo que a busca pede
- Vector storage: `vec0` (`chunk_vec`, `user_id` como PARTITION KEY) em arquivo SQLite próprio (`server/src/lib/vector/sqliteVec.ts`), só por `IChunkVectorRepository` (`server/src/features/documents/repositories/ChunkVectorRepository.ts`). Não há índice externo (o Qdrant saiu no BE-INCR-RAG-DOCUMENTOS)
- Search: um caminho só — `DocumentSearchService.search(user, query, { documentIds?, limit })` (`server/src/features/documents/services/DocumentSearchService.ts`), usado pela rota `POST /documents/search`, pelo chat em modo RAG e pela ferramenta `search_documents` do agente
- Status tracking: update `Document.status` (PENDING → PROCESSING → COMPLETED | ERROR) no pipeline. `FAILED` é escrito fora dele: pelo `DocumentService`, quando o processamento assíncrono lança, e pelo watchdog do `server.ts`, para documento preso em `PROCESSING` há mais de 10 minutos
