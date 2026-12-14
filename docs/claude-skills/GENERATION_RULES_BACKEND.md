# Regras de geração: backend

> Regras de gate que as skills `*-generator` cobravam até serem arquivadas em 29/11/2026 (`.claude/skills-archive/`) e que
> não tinham outra casa ativa. O texto de cada regra é a linha-resumo literal do `governance.md` da skill, com o ID
> original; "caso `<id>`" cita o eval da skill, em `.claude/skills-archive/<skill>/evals/`.
> Paths e nomes por camada: `GENERATION_CONTRACTS.md`. **Em conflito, prevalece `.claude/skills/_ARCHITECTURE-CONTRACT.md`.**
> O que não veio, e por quê: `.claude/skills-archive/README.md`.

## Controller

Origem: `.claude/skills-archive/backend-controller-generator/governance.md`.

- `CTL-002` — `getUserContextFromRequest(req)` extrai o actor; nunca parse manual do token.
- `CTL-006` — `return` antes de cada `res.json` para evitar "headers already sent" (caso `edge-1`).

## DTO

Origem: `.claude/skills-archive/backend-dto-generator/governance.md`.

- `DTO-001` — Update derivado de `Create.partial()` (não redefinir). Regressão conhecida: `UserDto.ts` redefine campo-a-campo → caso `regression-1`.
- `DTO-003` — zero `z.any()`.
- `DTO-005` — companion `I<Resource>` com `id/userId/createdAt/updatedAt/deletedAt?`.
- `DTO-006` — data de payload HTTP usa `z.coerce.date()`/`z.string().datetime()`, nunca `z.date()` cru (caso `edge-1`).

> Nota de 01/12/2026 (não é texto da skill), sobre a `DTO-001`: no Zod 4, `.partial()` mantém os `.default()` do Create, e um
> update parcial grava o default no campo que não veio. Create com `.default()` → monte o Update sem os defaults
> (classe corrigida no motor em #385; guarda `DynamicTableService.partialUpdateDefaults.test.ts`).

## Policy

Origem: `.claude/skills-archive/backend-policy-generator/governance.md`.

- `POL-002` — métodos obrigatórios presentes: `canCreate`, `canView`, `canUpdate`, `canDelete`, `canListAll`.
- `POL-003` — `canListAll` exige `actor?.role === Role.ADMIN` (listar todo o tenant é privilégio admin).
- `POL-004` — ownership em `canView`/`canUpdate`/`canDelete`: `actor?.id === ownerId || actor?.role === Role.ADMIN`.
- `POL-007` — actor `IUser | null`; `null` → `false` (exceto signup público explícito) (caso `edge-1`).
- `POL-008` — imports de `../../users/public/user.types` (`IUser` type-only + `Role` local), nunca `users/models/User.model` direto nem `@prisma/client`.

## Prisma Model

Origem: `.claude/skills-archive/backend-prisma-model-generator/governance.md`.

- `PRISMA-001` — `id String @id @default(cuid())`, nunca `Int @id @default(autoincrement())`.
- `PRISMA-002` — `createdAt @default(now())` + `updatedAt @updatedAt` (regressão: esquecer o atributo `@updatedAt` → caso `regression-1`).
- `PRISMA-003` — `deletedAt DateTime?` presente (soft-delete universal).
- `PRISMA-004` — `userId String` + relação `User` com `onDelete: Cascade` em recurso multi-tenant (caso `edge-1` cobre quando NÃO aplicar a relação).
- `PRISMA-005` — `@@index([userId])` + `@@index([deletedAt])` (evita full-scan).
- `PRISMA-006` — `@@map("table_name")` em snake_case plural.

## Repository

Origem: `.claude/skills-archive/backend-repository-generator/governance.md`.

- `REPO-003` — `findAll` paginado via `prisma.$transaction([findMany, count])`, não duas queries sequenciais.

## Test Suite

Origem: `.claude/skills-archive/backend-test-suite-generator/governance.md`.

- `TEST-001` — mocks padronizados + `jest.clearAllMocks()` no `beforeEach`, sem banco real (repo/prisma mockados).
- `TEST-002` — factory builder `buildService(overrides?)` com `mockRepo`/`mockPolicy`, sem instanciar service inline.
- `TEST-003` — asserção cross-tenant: recurso de outro usuário lança `NotFoundError` (não `ForbiddenError`) + repo chamado com `userId` do actor.
- `TEST-004` — shape real da suíte KPI: rows `{ id, data }`, chamada direta da função pura, suítes Empty/Math/Float Safety e `previousValue` undefined-ou-number.
- `TEST-005` — shape mínimo da suíte service: `getById` ok/`NotFoundError`/`ForbiddenError` + `delete` chama `softDelete`.
- `TEST-006` — shape da suíte middleware: token ausente/inválido rejeita, token válido popula `req`.
- `TEST-008` — assert de log sobre a linha formatada: `jest.spyOn(console, 'log' | 'error')`, `JSON.parse` e
  `LogEntrySchema.parse`, nunca spy no `logger` (Contrato §2.4) — caso `edge-3`.

> Nota de 01/12/2026 (não é texto da skill): estas regras são da suíte **unit**. Que teste prova o quê, e a integração com
> SQLite real, estão em `docs/operating-manual/TESTES.md`.

## CRUD Resource (slice)

Origem: `.claude/skills-archive/crud-resource-generator/governance.md`.

- `CRUD-002` — slice completo presente (`DTO → Repository → Policy → Service → Controller → Route` + frontend service); nenhuma camada faltando ou inlinada.

## Fullstack Feature (slice)

Origem: `.claude/skills-archive/fullstack-feature-generator/governance.md`.

- `FULL-001` — compor a cadeia canônica na ordem (contrato → backend → frontend), sem pular elos.
- `FULL-004` — `Service`/`Repository` livres de React/JSX e de transporte (`Request`/`Response`/`res.json`).
- `FULL-006` — contrato compatível ponta-a-ponta: envelope + nomes de campo do backend == os do frontend service.
- `FULL-007` — testes dos dois lados (backend `jest` policy-first/not-found + frontend) incl. compat de contrato.

## Job / Seed

Origem: `.claude/skills-archive/job-generator/governance.md`.

- `JOB-001` — re-rodar é reentrante: o seed não duplica nem corrompe (marca + limpa antes de reinserir).
- `JOB-002` — cada registro semeado leva `data.__demo = true`; no início, apaga os `__demo` anteriores
  (`findMany` → filtra `r.data.__demo === true` → `deleteMany`) antes de reinserir.
- `JOB-003` — job periódico: agendamento registrado no boot (`server.ts`) com intervalo documentado; one-shot declarado.
- `JOB-004` — padrão dos schedulers (Contrato §2.4): mensagem = constante `JOB`, `log.event` com evento do catálogo
  `LOG_EVENTS`, `alert` injetado (default `sendAlertWebhook`) disparando `job_failed` no `catch` do `runOnce`, que
  relança; teste de falha. Caso `happy-2` (reescrito em 2026-10-23, ADR-OBSERVABILIDADE §6 item 9).
- `JOB-005` — Prisma direto é aceitável em seed/job mas **documentado** no topo (bypassa factory/validação/rules/policy);
  job não usa `getFactory()`.
- `JOB-006` — guard de produção (`process.env.NODE_ENV === 'production'`) no topo do seed; standalone, escopado a `userId`.
- `JOB-008` — cobrir a variabilidade que a view ramifica (múltiplos status/scores, >1 registro-pai, datas passadas/futuras).
