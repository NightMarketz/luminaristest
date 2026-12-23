# BE-INCR-USUARIOS-DO-TENANT — BRIEF (fases UT-1..UT-5)

- **Nó:** [`USUARIOS-DO-TENANT`](../plano/nos/USUARIOS-DO-TENANT.md)
- **PRE-ADR:** [`PRE-ADR-USUARIOS-DO-TENANT.md`](../adr/PRE-ADR-USUARIOS-DO-TENANT.md) — **Proposed, forks ratificados** pelo
  dono em 12/12/2026 (PRE-ADR §4). F-UT-6 foi ratificado fora das opções listadas (concessões recomendadas e gravadas,
  editáveis pelo dono) e F-UT-7 em (a), contra a recomendação (instalar módulo segue só `ADMIN`). Este BRIEF já está
  escrito sobre as ratificações (§9). Respostas literais em
  [`D-2026-12-12-USUARIOS-DO-TENANT`](../plano/decisoes/D-2026-12-12-USUARIOS-DO-TENANT.md).
- **Data:** 2026-12-12 · **Código medido em:** `main` `a7df85c30` · **Sessão:** `sessao-planejamento`, papel `planejador`
- **Medido de novo em:** `main` `ffedd30aa` (17/12/2026), só leitura. Nenhum fork nem desenho muda:
  - migração da UT-1.1 com data depois de `20261221120000` (a do #1677, que vem antes);
  - regras de fronteira do #1569 (`.dependency-cruiser.cjs`: entre features só por `public/`; `public/*.types.ts` só com
    tipos, enums e constantes; `public/` sem repositório; policy, model e DTO sem importar porta executável de `public/`).
    O desenho de `tenantAccess/public/` e a chamada da função pura de acesso pela `DynamicTablePolicy` (UT-4.1) se
    resolvem na fatia;
  - `routes/index.ts` tem 45 famílias (eram 43; novas `/proposals` e `/scheduling`): o inventário da UT-1.2 as classifica;
  - caminhos novos: `accounting/scope/**` virou `accounting/models/AccountingScope.ts`,
    `accounting/models/resolveAccountingScopeInternal.ts`, `accounting/public/accountingScope.ts`,
    `accounting/public/accountingScope.types.ts`, `accounting/public/resolveAccountingScopeInternal.ts` e
    `accounting/services/AccountingScopeResolver.ts`; `accounting/audit/auditCanonical.ts` virou
    `accounting/domain/audit/auditCanonical.ts`. O `write_set` do nó já usa os novos; o texto abaixo cita os antigos.
- **Estado:** forks ratificados (12/12/2026); sem código. **`executa` de UT-1 a UT-5 e da PR-PERM-NFCE
  dado pelo dono em 17/12/2026**, sem merge nem deploy
  ([`D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA`](../plano/decisoes/D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA.md)). A UT-1.1 espera a vez da migração
  (depois do #1677 na `main`) e o despacho do Maestro.

## 0. Contexto fixo

- **Item:** nó `USUARIOS-DO-TENANT` — um cliente com vários logins de funcionário, convite e aceite, papel por
  funcionário, policy por papel nas rotas e telas, trilha por pessoa, desligamento sem apagar histórico, dono vê tudo, e
  o papel como `persona` das telas (E7.6 de MODULOS-DE-PARCEIROS).
- **Autorização:** dono, questionário, 12/12/2026 — F-MP-24 **(b)** ratificado no BRIEF de MODULOS-DE-PARCEIROS (PR #1583, fechado sem merge em 13/12 e dividido em #1591..#1597: o F-MP-24 vive em `docs/accounting/modulos-de-parceiros/00-base.md` (#1592), o E7.6 em `docs/accounting/modulos-de-parceiros/e7.md` (#1597) e a decisão em `D-2026-12-12-MODULOS-DE-PARCEIROS` (#1591)): "a etapa 'Telas' sai do E7.1 para o E7.6, que só abre depois do nó de usuários de funcionário e papéis do
  tenant". Lacuna de origem `L-20261212-202114-f7b2` admitida na meta em 12/12 com esse motivo. Essa
  autorização cobre este BRIEF, o PRE-ADR e a nota (só docs). Forks ratificados em 12/12/2026.
- **Executa:** dono, chat, 17/12/2026 (~17:46), relatado pelo Maestro: "1 a 3 e 5 como recomendado; 4: o pacote inteiro de usuários e
  permissões". O item 4 perguntava o alcance do `executa`: vale UT-1 a UT-5 e a PR-PERM-NFCE (§5). Não autoriza merge nem
  deploy. O [`FE-INCR-NFCE-EMENDA-1-brief.md`](FE-INCR-NFCE-EMENDA-1-brief.md) (§14) registra um ok de 16/12/2026 para o mesmo alcance:
  "autorizo criar login de funcionario". Os dois ficam citados.
- **Insumos:** PRE-ADR acima (fatos U1..U18); `PRE-ADR-ACCOUNTANT-GOVERNANCE.md` (precedente `AccountantAssignment`);
  `ADR-INCR-APPROVAL-maker-checker.md` (SoD dinâmica); BRIEF de MODULOS-DE-PARCEIROS (`docs/accounting/modulos-de-parceiros/e7.md`, #1597: item 63;
  `00-base.md`, #1592: §F-MP-24; o #1583 original foi fechado sem merge em 13/12);
  `docs/plano/destino/IV-1-fases-da-plataforma.md:117-119`; código da §1.
- **Nós vizinhos:** consome [[I6]] (resolver de unidade, `done`), [[GOV-CONTADOR]] (`resolveGovernance`, em andamento),
  [[FIX-AUTH-CONTA]] (`tokenVersion`); é consumido por MODULOS-DE-PARCEIROS E7.6 (`persona` → papel, com
  concessões recomendadas gravadas no papel). O E0 de cobrança não consome (F-UT-11 a ratificado).

## 1. Fatos medidos (12/12, `a7df85c30`) — `verificado` salvo marca

Os fatos U1..U18 estão no PRE-ADR §2. Os que mudam o desenho:

| # | Fato | Onde | O que muda |
|---|---|---|---|
| U3/U4 | `AccountingScope` já separa dono e ator; o resolver é o ponto único de 66 controllers | `AccountingScope.ts:14-34`; `AccountingScopeResolver.ts:39-65` | Contabilidade migra em 1 PR, não em 66 |
| U5 | `AccountingPolicy` é placeholder `!!actorUserId`; SoD liga sozinha com dono ≠ ator | `AccountingPolicy.ts:15-40,284-289` | Capacidade entra na policy; SoD vira real para membro |
| U8 | `auth.ts` nega por padrão e lê `tokenVersion` por requisição | `auth.ts:39-60,146-150` | Gate do membro no mesmo estilo; desligar = 401 imediato |
| U9 | `ADMIN` é global; instalar módulo é só `ADMIN`; cadastro cria `USER` | `DynamicTablePolicy.ts:13-15,48-50`; `UserService.ts:68-71` | F-UT-7 (a) ratificado: instalar módulo segue só `ADMIN` |
| U10/U11 | DT: dono pela tabela, ator na versão de linha | `DynamicTablePolicy.ts:41-45`; `DynamicTableService.ts:597,781`; `schema.prisma:368` | Só a posse muda para `tenantUserId`; autoria já certa |
| U12 | `AuditEvent` com `actorUserId` e cadeia por unidade (`unitId` obrigatório) | `schema.prisma:640-660` | Trilha de acesso precisa de cadeia do tenant (F-UT-8) |
| U17 | Sem envio de e-mail | grep vazio | Convite por link (F-UT-9) |
| R1 | 43 arquivos de rota montados em `routes/index.ts:66-108`; 23 controllers fora do resolver | `server/src/routes/index.ts`; `server/src/controllers/` | Tabela de abertura por família (§3, item 20 e 26) |

**Não medido (vira verificação no PR que o usa):** se todo módulo com unidade usa o campo `unitId` (UT-4.1; só os presets
de `RelationPresets` estão `verificado`); se algum leitor da trilha quebra com `unitId = '*'` (UT-2.2: verificador de
cadeia, `rekeyLegacyUnitCli`, exportações); a lista exata de handlers de configuração dentro de `routes/accounting.ts`
que ficam só com o dono (UT-3.1).

## 2. Invariantes de todas as fases

- **I1 — Persistência:** `TenantMembership`, `TenantRole`, `TenantMemberRole` e `TenantInvite` são **Prisma first-class**
  (identidade, acesso e atomicidade com o `tokenVersion`). Nada de identidade em DynamicTable (STOP do `CLAUDE.md`).
- **I2 — Motor fechado:** nenhum serviço novo em `DynamicTableService`, `RuleContext` ou `RulePlugin`; a concessão por
  tabela é decidida na `DynamicTablePolicy` com o `TenantAccess` que já chega no `UserContext` (Contrato §2.1).
- **I3 — Dono não muda:** para o dono, `tenantUserId === userId` e `access === null`; nenhuma resposta, status ou consulta
  do dono muda em nenhuma fase (teste de regressão por família).
- **I4 — Negação por padrão:** membro só alcança família listada no gate; família nova montada em `routes/index.ts` nasce
  fechada para membro. Teste de inventário: toda família montada está na tabela do gate como `aberta (fase)` ou
  `só dono`.
- **I5 — Duas chaves, papéis fixos:** `tenantUserId` vai a todo `where` de posse; `userId` (a pessoa) vai a toda autoria.
  Nunca o contrário. Cabeçalho `x-tenant-user-id` entra no `INBOUND_IDENTITY_HEADERS` (o cliente não injeta).
- **I6 — Sem escalada:** ninguém concede capacidade ou tabela que não tem; ninguém além do dono mexe em quem tem
  `members.manage` (F-UT-12 b). Função pura `canGrant`, testada à parte.
- **I7 — Camada:** Route → Controller → Service → Repository → Prisma (+ Policy), Factory, DTO Zod `.strict()`,
  soft-delete no `TenantRole` (único model editável pelo usuário que some); membership e convite **encerram**, não somem.
- **I8 — Feature com porta:** `server/src/features/tenantAccess/` expõe só `public/` (F-MB-1 b); ninguém importa
  `tenantAccess/repositories`.
- **I9 — PII:** nome, e-mail e usuário do membro nunca entram em payload de auditoria nem em log (só ids, chaves de papel,
  capacidades e contagens); allowlist do `auditCanonical.ts` no mesmo PR de cada evento.
- **I10 — Flag:** `TENANT_MEMBERS_ENABLED` (`false` padrão) desliga criar convite e aceitar; com `false` não existe membro
  novo e o resto é inerte. Go-live é 2027.

## 3. Checklist numerado (comportamentos)

### UT-1 — Fundação (nada muda para o dono)

1. Models `TenantMembership`, `TenantRole`, `TenantMemberRole`, `TenantInvite` + relações no `User` + migração com prólogo
   defensivo (memória "migração SQLite sem transação") (§4.UT-1).
2. Catálogo `CAPABILITIES` em `tenantAccess/domain/capabilities.ts` (§4.UT-1) e funções puras `can`, `tableAccess`,
   `canGrant`, `mergeAccess` (união dos papéis; as concessões de tela já estão gravadas no papel, F-UT-6) e
   `recommendGrants` (blocos de uma tela → concessões recomendadas) em `tenantAccess/domain/access.ts`.
3. DTOs Zod `.strict()` de entrada e saída (§4.UT-2) + snapshot de shape.
4. `TenantAccessRepository` (leitura do acesso por `memberUserId`, com papéis vivos e concessões) + porta
   `ScreenGrantSource` com `NullScreenGrantSource` (devolve `[]`) na Factory. A porta é **gerador de sugestão**: só é
   chamada ao ligar uma tela a um papel (item 25) e nunca é lida na autorização de uma requisição.
5. `UserService.getAuthState` passa a devolver, na **mesma consulta** (`include`), a membership `ACTIVE` com papéis e
   unidades; `auth.ts` injeta `x-tenant-user-id` (dono do tenant ou o próprio usuário) e põe o `TenantAccess` em
   `req.tenantAccess` (declaração de tipo do Express). Membership `REVOKED` → 401 `UNAUTHORIZED` (mesmo corpo do token
   inválido).
6. `UserContext` ganha `tenantUserId`, `actorKind` e `access`; `getUserContext` e `getUserContextFromRequest` preenchem
   (dono: `tenantUserId = userId`, `actorKind = 'OWNER'`, `access = null`).
7. `middleware/tenantMemberGate.ts` montado logo depois do `authMiddleware`: membro em família não listada → 403
   `MEMBER_ROUTE_NOT_ENABLED`; abertas nesta fase só `GET /api/auth/me`, `POST /api/auth/logout`, `GET|PUT
   /api/users/me…` (perfil, senha, preferências da própria pessoa) e `GET /api/tenant/me`. Mesma normalização de caminho
   e de método (`routedMethod`) do `auth.ts`.
8. Teste de inventário (I4): lê as montagens de `routes/index.ts` e falha se alguma família não estiver na tabela do gate
   (`aberta` com a fase, ou `só dono`).

### UT-2 — Ciclo do membro: papéis, convite, aceite, atribuição, desligamento, trilha

9. `TenantRoleService` + rotas `GET/PUT/DELETE /api/tenant/roles[/:key]`: `PUT` cria ou atualiza por `key` com `version`
   (revive linha soft-deletada, precedente `ScreenSpec`); valida que cada `tableId` é tabela viva do tenant (422
   `TABLE_NOT_FOUND`) e que cada capacidade está no catálogo; `DELETE` com membro atribuído → 409 `ROLE_IN_USE`. Toda concessão que o `PUT` cria ou muda grava `origin: 'OWNER'`;
   concessão de origem `SUGGESTED` que o `PUT` remove entra em `dismissedGrants` (item 25).
10. `TenantInviteService` + `POST /api/tenant/invites` (cria; devolve a URL **só nesta resposta**), `GET
    /api/tenant/invites` (lista sem token), `POST /api/tenant/invites/:id/cancel`. Token: 32 bytes aleatórios, base64url,
    grava só o SHA-256; validade 7 dias (F-UT-9 a). Conta para o teto do F-UT-11.
11. Rotas públicas `GET /api/tenant-invites/preview?token=` (rótulos dos papéis e validade; nada do dono) e `POST
    /api/tenant-invites/accept` (cria o `User` com papel `USER`, moeda e idioma do dono, a membership `ACTIVE`, os papéis
    e as unidades do convite, numa transação; transição condicional `PENDING → ACCEPTED`). Entram no `publicApiRoutes`
    do `auth.ts`, com limite de 10 por minuto por IP (molde do `registerLimiter`, `routes/users.ts:9-13`).
12. `TenantMemberService` + `GET /api/tenant/members`, `PATCH /api/tenant/members/:id` (papéis e unidades, com `version`),
    `POST /api/tenant/members/:id/revoke`: `REVOKED` + `revokedById/At/Reason` + `tokenVersion` do membro +1 na mesma
    transação (F-UT-10 a).
13. `TenantAccessPolicy`: dono pode tudo; membro com `members.manage` pode convidar, atribuir e desligar só dentro do
    `canGrant` (I6); `members.manage` não gerencia papel com `members.manage` nem outro membro que o tenha.
14. `UserService`: `DELETE /api/users/:id` de `User` com membership (de membro ou de dono com membro `ACTIVE`) → 409
    `USER_HAS_TENANT_MEMBERSHIP` antes de tocar o banco; promover membro a `ADMIN`/`PLATFORM_ADMIN` → 409
    `MEMBER_CANNOT_HOLD_PLATFORM_ROLE`.
15. Trilha (F-UT-8 a): eventos `tenant.role.upserted`, `tenant.role.deleted`, `tenant.invite.created`,
    `tenant.invite.canceled`, `tenant.member.joined`, `tenant.member.updated`, `tenant.member.revoked` no `AuditEvent` com
    `scopeUserId = tenantUserId`, `unitId = '*'`, `actorUserId` = a pessoa; allowlist no `auditCanonical.ts` (ids, `key`,
    capacidades, contagens; nunca nome, e-mail, usuário, motivo em texto livre sem a máscara de `auditFreeTextMask.ts`).
    Conferir os leitores da trilha com `'*'` (§1, não medido) e registrar o resultado no PR.
16. `GET /api/tenant/me`: `TenantMeResponse` (§4.UT-2) para dono e membro — o FE monta menu e botões só por ela.
17. Gate abre `/api/tenant/**` para membro (a policy decide por método).

### UT-3 — Caminho Prisma (contabilidade, financeiro, fiscal, DP, vendas)

18. `AccountingScope` ganha `access?: TenantAccess | null`. `AccountingScopeResolver.resolve` monta o escopo com
    `ownerUserId = user.tenantUserId`, `actorUserId = user.userId`, `access = user.access`; unidade fora de
    `access.unitIds` → 404 `UNIT_NOT_FOUND` (antes da consulta à `units`, sem revelar existência). `resolveGovernance`
    segue o caminho do contador sem mudança. `resolveAccountingScopeInternal` (jobs e pontes) continua com `access`
    ausente = sistema.
19. As 5 policies que recebem `AccountingScope` (U18) trocam o placeholder `!!scope.actorUserId` por
    `!!scope.actorUserId && can(scope.access, <capacidade>)`, método a método, pela tabela do item 20; configuração do
    escopo do **lado do dono** (perfil fiscal, configurações do escopo, **proposta** de versão de política
    `canProposePolicyVersion`, credencial PSC, certificado, atribuir e encerrar o vínculo do contador, reset, binding e
    kit) passa a `isOwner(scope)`. O que é do **contador** não muda: `canDecidePolicyVersion` e a leitura do contador
    ativo em `canReadPolicyVersions` (`AccountingPolicy.ts:262-273`) seguem pelo `resolveGovernance` (item 18). SoD (`enforcesSegregationOfDuties`) fica como está: liga sozinha.
20. Gate abre as famílias Prisma pela tabela abaixo (membro com **qualquer** capacidade da coluna entra; a policy decide
    o método):

    | Família (`routes/index.ts`) | Capacidades |
    |---|---|
    | `/accounting` (menos configuração, item 19), `/counterparties`, `/dimensions` | `accounting.read`, `accounting.post`, `accounting.close` |
    | `/entry-approvals` | `accounting.approve` |
    | `/reconcile-pending`, `/bank-settlements` | `accounting.reconcile` |
    | `/payables` | `finance.payables` |
    | `/receivables`, `/collection-charges`, `/payment-accounts` (só `GET`) | `finance.receivables` |
    | `/nfe`, `/nfe/dfe`, `/service-fiscal-suggestions` | `fiscal.read`, `fiscal.issue` |
    | `GET` e `PUT /accounting/nfce-contingencia/:unitId` (exceção à 1ª linha, além das capacidades dela) | `fiscal.issue` |
    | `/accounting/tax-assessments`, `/accounting/simples`, `/accounting/mit-exports`, `/accounting/reinf/batches`, `/lalur` | `fiscal.read`, `fiscal.file` |
    | `/dp` | `dp.manage` |
    | `/sales`, `/package-balances`, `/package-acceptances` | `sales.operate` |
    | `/accounting-binding`, `/accounting-kit`, `/legal-parameters` (escrita) | só dono (`PLATFORM_ADMIN` segue como hoje nos parâmetros de lei) |

21. Controllers dessas famílias que ainda leem `ctx.userId` como posse fora do resolver passam a `ctx.tenantUserId`
    (lista no PR; o `crmController`, exceção nomeada do I6, fica para o UT-4.2).

### UT-4 — Caminho DynamicTable e afins

22. `DynamicTablePolicy`: `canView` = `user.role === ADMIN || (user.tenantUserId === table.userId && tableAccess(user.access,
    table.id) !== 'NONE')`; `canManageData` mantém a trava de `presentation === 'system'` e exige `tenantUserId` igual e
    `WRITE`; `canAdministerPresets` **não muda**: só `ADMIN` (F-UT-7 a, ratificado). Dono do tenant e membro recebem 403
    ao instalar ou sincronizar módulo, como hoje.
23. `DynamicTableService` e `dynamicTablesController`/`dynamicTableVersionsController`: posse por `tenantUserId`
    (`findTableByName`, `getTablesForUser`, `afterDataWrite`, `assertNoOpenStock`), autoria por `userId` (já é); lista de
    tabelas filtrada por `tableAccess`. **Sem** serviço novo no motor (I2): a mudança é trocar a chave de posse que o
    serviço já recebe.
24. Filtro por unidade (F-UT-5 b) nas tabelas cujo schema tem campo `unitId`: linha com `unitId` fora de
    `access.unitIds` some da listagem e responde 404 em ler/editar/apagar; criar com `unitId` fora → 403
    `UNIT_NOT_ALLOWED`; linha sem `unitId` segue visível. Feito no controller/serviço de dados pela regra pura
    `rowVisibleForUnits`, não em plugin.
25. Concessões recomendadas (F-UT-6, ratificado 12/12): `TenantAccessPublic.applyRecommendedGrants(tenantUserId,
    roleKey, screenKey, grants)` grava no `TenantRole` as concessões que o `ScreenGrantSource` sugere ao ligar tela e
    papel (`recommendGrants`: tabela com bloco `form`/`kanban` → `WRITE`; só `table`/`calendar`/`chart`/`kpi` → `READ`),
    com `origin: 'SUGGESTED'` e `screenKey`. Regras: (a) tabela que já tem concessão de origem `OWNER` não é tocada;
    (b) tabela em `dismissedGrants` daquela tela não é recriada; (c) concessão `SUGGESTED` intocada pode subir de `READ`
    para `WRITE` quando a tela ganhar `form`/`kanban`, e nunca desce nem some sozinha; (d) tudo na transação do papel,
    com `version`. Nenhuma dedução em tempo de execução: a `DynamicTablePolicy` lê só `tableGrants`. Papéis iniciais
    recomendados vêm do `ensureRole` com `recommended.capabilities` (template por `persona` do guia), também editáveis.
26. Gate abre, com a migração de cada controller para `tenantUserId`: `/dynamic-tables`, `/crm` (tabelas concedidas),
    `/saved-views` e `/dashboard-layout` (da **pessoa**, sobre tabelas concedidas), `/analytics` (só `GET`, definições
    sobre tabelas concedidas), `/documents` (`documents.use`); `/dashboard` inteiro (inclui instalar e sincronizar
    módulo, que segue só `ADMIN`, F-UT-7 a), `setup`, `provision`, `reset`, `/chat*`, `/teammates`,
    `/analytics/definitions` (escrita), `/users` (admin) ficam **só dono** (fora de escopo, §Fora de escopo).
27. `GET /api/tenant/activity` (dono, ou `members.manage`): linha do tempo por pessoa, juntando `AuditEvent`
    (`actorUserId`) e `DynamicTableRowVersion`/`DynamicTableSchemaVersion` (`actorUserId`) das tabelas do tenant;
    paginação por cursor `(at, id)`. Índices novos: `DynamicTableRowVersion @@index([actorUserId, createdAt])` e
    `AuditEvent @@index([scopeUserId, actorUserId, createdAt])`.

### UT-5 — FE (my-app)

28. `my-app/features/tenantAccess` + página **Equipe** (`pages/settings/team`): membros, papéis (capacidades e tabelas
    por módulo, com atalho "todas as tabelas do módulo" que expande no FE), convites com botão copiar link e cancelar,
    desligar com confirmação; i18n pt/en; `neutral-*`, `rounded-2xl`.
29. Página pública de aceite `pages/convite/[token]` (prévia + formulário) e login normal depois.
30. Menu, botões e rotas do dashboard pelo `GET /api/tenant/me`: membro não vê categoria sem tabela concedida nem área
    Prisma sem capacidade; 403 `MEMBER_ROUTE_NOT_ENABLED` vira tela "sem acesso" (não erro genérico).
31. Linha do tempo por pessoa na página Equipe (item 27).

## 4. Contratos (esboço materializável) e bordas

### 4.UT-1 — Models, catálogo e contexto

```prisma
model TenantMembership {
  id           String   @id @default(cuid())
  tenantUserId String   // dono do tenant = userId das linhas
  tenant       User     @relation("MembershipTenant", fields: [tenantUserId], references: [id], onDelete: Restrict)
  memberUserId String   @unique // F-UT-2 a: login exclusivo
  member       User     @relation("MembershipMember", fields: [memberUserId], references: [id], onDelete: Restrict)
  status       String   // ACTIVE | REVOKED
  unitIds      Json?    // string[] de ids de `units`; null = todas (F-UT-5 b)
  invitedById  String
  inviteId     String?  @unique
  revokedById  String?
  revokedAt    DateTime?
  revokeReason String?  // texto do dono; mascarado na trilha
  version      Int      @default(0)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  roles        TenantMemberRole[]
  @@index([tenantUserId, status])
  @@map("tenant_memberships")
}
model TenantRole {
  id           String    @id @default(cuid())
  tenantUserId String
  key          String    // = persona: ^[a-z0-9-]{2,40}$
  label        String
  capabilities Json      // Capability[]
  tableGrants  Json      // { tableId, access: READ|WRITE, origin: OWNER|SUGGESTED, screenKey?: string }[] (F-UT-6)
  dismissedGrants Json   @default("[]") // { tableId, screenKey }[]: sugestão removida pelo dono; a sincronização não recria
  version      Int       @default(0)
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
  deletedAt    DateTime?
  members      TenantMemberRole[]
  @@unique([tenantUserId, key]) // soft-delete revive a linha no PUT (evita P2002 do reimport)
  @@map("tenant_roles")
}
model TenantMemberRole {
  membershipId String
  membership   TenantMembership @relation(fields: [membershipId], references: [id], onDelete: Restrict)
  roleId       String
  role         TenantRole       @relation(fields: [roleId], references: [id], onDelete: Restrict)
  assignedById String
  assignedAt   DateTime         @default(now())
  @@id([membershipId, roleId])
  @@map("tenant_member_roles")
}
model TenantInvite {
  id                   String    @id @default(cuid())
  tenantUserId         String
  tokenHash            String    @unique // sha256(base64url(32 bytes))
  roleIds              Json      // string[] 1..5
  unitIds              Json?     // null = todas
  label                String?   // apelido para o dono reconhecer o convite
  status               String    // PENDING | ACCEPTED | CANCELED (expirado = PENDING com expiresAt < agora)
  expiresAt            DateTime
  createdById          String
  acceptedMemberUserId String?
  acceptedAt           DateTime?
  canceledById         String?
  createdAt            DateTime  @default(now())
  @@index([tenantUserId, status])
  @@map("tenant_invites")
}
```

```ts
// tenantAccess/domain/capabilities.ts — catálogo v1 (só áreas Prisma; DynamicTable é por concessão de tabela)
export const CAPABILITIES = [
  'accounting.read', 'accounting.post', 'accounting.approve', 'accounting.close', 'accounting.reconcile',
  'finance.payables', 'finance.receivables',
  'fiscal.read', 'fiscal.issue', 'fiscal.file',
  'dp.manage', 'sales.operate', 'documents.use',
  'members.manage', 'screens.manage',
] as const;
export type Capability = (typeof CAPABILITIES)[number];
// sem `modules.manage`: instalar/sincronizar módulo é só `ADMIN` (F-UT-7 a, ratificado 12/12).
// só dono, nunca capacidade: cobrança, setup/provision/reset, configuração contábil e fiscal, credenciais (LLM, PSC,
// certificado), vínculo do contador, teammates e chat.

// tenantAccess/domain/access.ts — puras
export type TableAccess = 'NONE' | 'READ' | 'WRITE';
export interface TenantAccess {
  membershipId: string;
  roleKeys: readonly string[];
  capabilities: ReadonlySet<Capability>;
  tableGrants: ReadonlyMap<string, Exclude<TableAccess, 'NONE'>>; // maior acesso vence na união
  unitIds: readonly string[] | null;
}
export function can(access: TenantAccess | null, cap: Capability): boolean;           // null (dono) → true
export function tableAccess(access: TenantAccess | null, tableId: string): TableAccess; // null → 'WRITE'
export function rowVisibleForUnits(access: TenantAccess | null, rowUnitId: string | null | undefined): boolean;
export function canGrant(granter: TenantAccess | null,
  wanted: { capabilities: readonly Capability[]; tableGrants: readonly { tableId: string; access: 'READ' | 'WRITE' }[] },
): { ok: true } | { ok: false; reason: 'ESCALATION'; detail: string };
export function mergeAccess(roles: readonly RoleRow[], m: MembershipRow): TenantAccess; // só concessões gravadas
export type ScreenBlock = { kind: 'form' | 'kanban' | 'table' | 'calendar' | 'chart' | 'kpi'; tableId: string };
export function recommendGrants(blocks: readonly ScreenBlock[]): ScreenGrant[]; // form/kanban → WRITE; resto → READ; maior vence

// types/UserContext.ts (acréscimo)
tenantUserId: string;            // dono dos dados; = userId para o dono
actorKind: 'OWNER' | 'MEMBER';
access: TenantAccess | null;     // null = dono, vê tudo

// tenantAccess/public/index.ts
// gerador de sugestão (F-UT-6): chamado só ao ligar tela e papel; nunca na autorização da requisição
export interface ScreenGrantSource { suggestFor(tenantUserId: string, screenKey: string): Promise<ScreenGrant[]> }
export type ScreenGrant = { tableId: string; access: 'READ' | 'WRITE' };       // E7.6 pluga; Null devolve []
export interface TenantAccessPublic {
  ensureRole(tenantUserId: string, r: { key: string; label: string; recommended?: { capabilities: Capability[] } },
    tx?: Prisma.TransactionClient): Promise<{ roleId: string; created: boolean }>; // papel existente não é tocado
  applyRecommendedGrants(tenantUserId: string, roleKey: string, screenKey: string, grants: readonly ScreenGrant[],
    tx?: Prisma.TransactionClient): Promise<{ added: number; upgraded: number; skipped: number }>; // item 25
  listRoleKeys(tenantUserId: string): Promise<string[]>;
}
```

| Borda | Resposta |
|---|---|
| Dado antigo | Usuário sem membership = dono do próprio tenant (todo usuário existente); nenhuma linha muda; JWT antigo segue válido (o acesso é lido por requisição, não vai no token) |
| Repetição | Requisição repetida do membro relê o acesso; sem cache, então papel trocado vale na próxima requisição |
| Concorrência | Desligamento entre duas requisições do mesmo membro: a que chega depois do commit recebe 401; a que já passou do `auth.ts` termina |
| Uso errado | Cabeçalho `x-tenant-user-id` vindo do cliente é apagado (I5); membro em família fechada → 403 `MEMBER_ROUTE_NOT_ENABLED`; membership `REVOKED` → 401 |
| Quem pode | Gate: só membro é filtrado; dono, `ADMIN` e rotas públicas passam como hoje |
| Contagem | — |
| Limite que recusa × impresso | Gate recusa (403); inventário de famílias falha o teste, não o runtime |
| Efeito ao lado | Só o `auth.ts` escreve `x-tenant-user-id`/`req.tenantAccess`; só o `TenantAccessRepository` lê membership |
| Formato gravado | `TenantRole.capabilities` = array de strings do catálogo; capacidade fora do catálogo na leitura é ignorada e logada (`tenant.access.unknown_capability`), nunca concede |

### 4.UT-2 — Papéis, convite, aceite, membros, trilha

```ts
const RoleKey = z.string().regex(/^[a-z0-9-]{2,40}$/); // mesma regex de ScreenSpecV1.menu.persona
const TableGrant = z.object({ tableId: z.string().min(1).max(64), access: z.enum(['READ', 'WRITE']) }).strict();
export const PutRoleDto = z.object({ label: z.string().min(1).max(60),
  capabilities: z.array(z.enum(CAPABILITIES)).max(CAPABILITIES.length),
  tableGrants: z.array(TableGrant).max(200), version: z.number().int().min(0).optional() /* ausente = criar */ }).strict();
const TableGrantOut = TableGrant.extend({ origin: z.enum(['OWNER', 'SUGGESTED']), screenKey: z.string().nullable() }).strict();
export const RoleOut = z.object({ id: z.string(), key: RoleKey, label: z.string(), capabilities: z.array(z.string()),
  tableGrants: z.array(TableGrantOut), memberCount: z.number().int(), version: z.number().int() }).strict();

export const CreateInviteDto = z.object({ roleIds: z.array(z.string()).min(1).max(5),
  unitIds: z.array(z.string()).min(1).max(50).nullable(), label: z.string().max(60).optional() }).strict();
export const InviteCreatedResponse = z.object({ id: z.string(), url: z.string().url(), expiresAt: z.string().datetime() }).strict();
export const InviteOut = z.object({ id: z.string(), label: z.string().nullable(), roleKeys: z.array(RoleKey),
  status: z.enum(['PENDING', 'ACCEPTED', 'CANCELED', 'EXPIRED']), expiresAt: z.string().datetime() }).strict(); // sem token
export const InvitePreviewResponse = z.object({ roleLabels: z.array(z.string()), expiresAt: z.string().datetime() }).strict();
export const AcceptInviteDto = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  name: z.string().min(2).max(100), email: z.string().email(), username: CreateUserSchema.shape.username,
  password: CreateUserSchema.shape.password }).strict(); // mesma regra do cadastro (features/users/dtos/UserDto.ts:55-69)

export const UpdateMemberDto = z.object({ roleIds: z.array(z.string()).min(1).max(5).optional(),
  unitIds: z.array(z.string()).min(1).max(50).nullable().optional(), version: z.number().int().min(0) }).strict();
export const RevokeMemberDto = z.object({ reason: z.string().max(200).optional(), version: z.number().int().min(0) }).strict();
export const MemberOut = z.object({ id: z.string(), memberUserId: z.string(), name: z.string(), username: z.string(),
  status: z.enum(['ACTIVE', 'REVOKED']), roleKeys: z.array(RoleKey), unitIds: z.array(z.string()).nullable(),
  joinedAt: z.string().datetime(), revokedAt: z.string().datetime().nullable(), version: z.number().int() }).strict();
export const TenantMeResponse = z.object({ actorKind: z.enum(['OWNER', 'MEMBER']), roleKeys: z.array(RoleKey),
  capabilities: z.array(z.string()), tableGrants: z.array(TableGrant), unitIds: z.array(z.string()).nullable() }).strict();
```

| Borda | Resposta |
|---|---|
| Dado antigo | Nenhum dado de membro existe antes; papel com `tableId` de tabela apagada depois: a concessão é ignorada na leitura e o `PUT` seguinte recusa (422) até o dono tirar |
| Repetição | `accept` com token já usado → 409 `INVITE_ALREADY_USED`, sem criar `User`; `revoke` de membro já `REVOKED` → 409 `MEMBER_ALREADY_REVOKED`; `PUT` de papel igual com a mesma `version` → 409 na 2ª; `cancel` de convite não `PENDING` → 409 `INVITE_NOT_PENDING` |
| Concorrência | Dois aceites do mesmo token: `updateMany where status='PENDING' and expiresAt>agora` na transação da criação do `User`; quem perde recebe 409 e a transação desfaz; dois `PATCH`/`revoke` do mesmo membro: `version` → 409 `MEMBER_VERSION_CONFLICT`; teto de membros conferido dentro da transação do aceite |
| Uso errado | Token malformado → 400; token inexistente ou vencido → 404 `INVITE_NOT_FOUND` (sem distinguir, não revela); e-mail ou usuário em uso → 409 `EMAIL_IN_USE`/`USERNAME_IN_USE`; `roleIds` de outro tenant ou apagado → 422 `ROLE_NOT_FOUND`; `unitIds` fora das `units` vivas do tenant → 422 `UNIT_NOT_FOUND`; capacidade fora do catálogo → 400 (Zod); `DELETE` de papel em uso → 409 `ROLE_IN_USE`; `TENANT_MEMBERS_ENABLED=false` → 404 nas rotas de convite e aceite |
| Quem pode | Papéis, convites, membros, atividade: dono; ou membro com `members.manage` sob `canGrant` (escalada → 403 `GRANT_ESCALATION` com `detail`); `preview`/`accept`: público (prova = token); `GET /api/tenant/me`: qualquer autenticado |
| Contagem | Teto `TENANT_MAX_MEMBERS` (padrão 50) = membros `ACTIVE` + convites `PENDING` não vencidos; conferido ao criar convite (409 `MEMBER_LIMIT_REACHED`) e no aceite; libera ao desligar ou cancelar. Aceite: 10 por minuto por IP |
| Limite que recusa × impresso | Teto e limite por IP recusam; convite vencido não é apagado, só lido como `EXPIRED` |
| Efeito ao lado | Só o `TenantMemberService` escreve `TenantMembership` e `tokenVersion` do membro; só o `TenantInviteService` escreve `TenantInvite`; o aceite cria `User` pelo `UserRepository` (não pelo `POST /api/users` público) |
| Formato gravado | Trilha: `AuditEvent` com `unitId='*'`, `targetType` `TenantRole`/`TenantInvite`/`TenantMembership`, payload só com ids, `key`, capacidades e contagens; URL do convite = `<APP_URL>/convite/<token>` (lida pelo FE) |

### 4.UT-3 — Escopo Prisma

```ts
// AccountingScope (acréscimo)
access?: TenantAccess | null; // ausente/null = dono ou chamador interno (jobs, pontes)
// AccountingPolicy (forma de cada método)
canPost(scope: AccountingScope): boolean { return !!scope.actorUserId && can(scope.access ?? null, 'accounting.post'); }
isOwner(scope: AccountingScope): boolean { return scope.access == null && scope.ownerUserId === scope.actorUserId; }
```

| Borda | Resposta |
|---|---|
| Dado antigo | Lançamento, título e documento gravados antes têm `createdById` do dono; a trilha mostra o dono como autor (correto) |
| Repetição | Sem mudança: as idempotências existentes usam `ownerUserId`, que segue igual |
| Concorrência | SoD: membro que criou o rascunho tenta aprovar → recusa da torre de aprovação existente (`ADR-INCR-APPROVAL`); dono aprova |
| Uso errado | Membro sem a capacidade → 403 da policy existente (mesmo código de hoje para recusa de policy); unidade fora da lista → 404 `UNIT_NOT_FOUND` |
| Quem pode | Tabela do item 20; configuração do escopo só dono (`isOwner`); contador pelo `resolveGovernance`, sem mudança |
| Contagem | — |
| Limite que recusa × impresso | Policy recusa; nada só impresso |
| Efeito ao lado | Jobs e pontes seguem em `resolveAccountingScopeInternal` (sistema, sem `access`) |
| Formato gravado | `createdById`, `postedById`, `actorUserId` passam a gravar o membro quando é ele quem age |

### 4.UT-4 — DynamicTable, atividade

```ts
export const ActivityQuery = z.object({ memberUserId: z.string().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cursor: z.string().max(200).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }).strict();
export const ActivityItem = z.object({ at: z.string().datetime(), actorUserId: z.string().nullable(),
  source: z.enum(['AUDIT', 'ROW_VERSION', 'SCHEMA_VERSION']), kind: z.string(), targetType: z.string(),
  targetId: z.string(), unitId: z.string().nullable() }).strict();
export const ActivityResponse = z.object({ items: z.array(ActivityItem), nextCursor: z.string().nullable() }).strict();
```

| Borda | Resposta |
|---|---|
| Dado antigo | Versão de linha sem `actorUserId` (antes do ledger) aparece com `actorUserId: null`; datas `from/to` em dia de calendário `America/Sao_Paulo` (memória "Date ISO UTC recua scopeDay") |
| Repetição | `PUT` de linha repetido segue a idempotência atual do motor; `applyRecommendedGrants` repetido com as mesmas sugestões → `added = upgraded = 0`, nada gravado |
| Concorrência | Papel perde a concessão durante a edição: o `PUT` seguinte recebe 403; dono edita o papel enquanto o E7.6 aplica sugestão: `version` do `TenantRole`, quem perde relê e reaplica as regras do item 25 (edição do dono nunca é desfeita) |
| Uso errado | Tabela sem concessão → 404 (não revela existência) em leitura, 403 em escrita com `READ`; `from > to` → 400; janela > 93 dias → 400 `RANGE_TOO_LARGE` |
| Quem pode | Concessão por tabela (item 22); `system` continua só leitura para todos; atividade: dono ou `members.manage` |
| Contagem | Página ≤ 100 itens |
| Limite que recusa × impresso | Recusa |
| Efeito ao lado | `afterDataWrite(tenantUserId)` (efeitos de escrita do dono, não da pessoa) |
| Formato gravado | `DynamicTableRowVersion.actorUserId` = pessoa; `SavedTableView.userId`/`DashboardLayout.userId` = pessoa (pessoais) |

## Critérios de aceite (DoR)

Verificação pela camada de `docs/operating-manual/TESTES.md`. Enquanto o projeto `acceptance` não estiver no
`server/jest.config.js`, fluxo HTTP + banco vai em `*.integration.test.ts` (regra 3 do DOR-TEMPLATE).

### UT-1 — Fundação

1. **Dado** um usuário sem membership, **quando** chama 20 rotas de famílias diferentes, **então** status e corpo são
   iguais aos de antes e `x-tenant-user-id` chega igual ao `x-user-id` — *Verificação:* `tenantMemberGate.integration.test.ts`
2. **Dado** um membro `ACTIVE` sem papel, **quando** chama `GET /api/dynamic-tables` e `GET /api/accounting/…`, **então**
   recebe 403 `MEMBER_ROUTE_NOT_ENABLED`, e `GET /api/auth/me` e `GET /api/tenant/me` respondem 200 — *Verificação:*
   `tenantMemberGate.integration.test.ts`
3. **Dado** uma requisição com cabeçalho `x-tenant-user-id` forjado, **quando** passa pelo `auth.ts`, **então** o valor
   que chega ao handler é o do servidor — *Verificação:* `auth.middleware.test.ts`
4. **Dado** `HEAD` numa rota fechada a membro, **quando** o membro chama, **então** recebe 403 como no `GET`
   (`routedMethod`) — *Verificação:* `tenantMemberGate.test.ts`
- [ ] Toda família montada em `routes/index.ts` está na tabela do gate; montar uma família nova sem entrada falha o teste — *Verificação:* `tenantMemberGate.inventory.test.ts`
- [ ] `canGrant` recusa conceder capacidade ou tabela que o concedente não tem, e aceita quando tem — *Verificação:* `access.test.ts` (unit)
- [ ] **Não funcional:** `getAuthState` com membership faz 1 consulta (contada no teste); sobrecarga p95 do `auth.ts` ≤ 5 ms com membro de 5 papéis e 200 concessões, 500 requisições no teste de integração com SQLite local — *Verificação:* `auth.perf.integration.test.ts`

### UT-2 — Ciclo do membro

1. **Dado** um convite `PENDING`, **quando** dois aceites chegam ao mesmo tempo, **então** existe 1 `User` novo, 1
   membership `ACTIVE`, o convite está `ACCEPTED` e o outro aceite recebe 409 `INVITE_ALREADY_USED` sem criar `User` —
   *Verificação:* `tenantInvite.accept.integration.test.ts`
2. **Dado** um membro logado, **quando** o dono o desliga, **então** a próxima requisição do membro recebe 401, o `User`
   continua existindo, e os `AuditEvent` com `actorUserId` dele continuam legíveis — *Verificação:*
   `tenantMember.revoke.integration.test.ts`
3. **Dado** um gerente com `members.manage` e sem `finance.payables`, **quando** cria papel ou convite com
   `finance.payables`, **então** recebe 403 `GRANT_ESCALATION` e nada é gravado; **quando** tenta desligar outro membro com
   `members.manage`, **então** 403 — *Verificação:* `tenantAccessPolicy.test.ts` + `tenantMember.integration.test.ts`
4. **Dado** `TENANT_MAX_MEMBERS=2` com 1 membro e 1 convite pendente, **quando** o dono cria outro convite, **então** 409
   `MEMBER_LIMIT_REACHED`; cancelar o convite libera a vaga — *Verificação:* `tenantInvite.integration.test.ts`
5. **Dado** um convite vencido ou inexistente, **quando** alguém faz `preview` ou `accept`, **então** 404
   `INVITE_NOT_FOUND` nos dois casos — *Verificação:* `tenantInvite.accept.integration.test.ts`
- [ ] `DELETE /api/users/:id` de membro, ou de dono com membro ativo, responde 409 `USER_HAS_TENANT_MEMBERSHIP` e não apaga nada — *Verificação:* `userService.membership.integration.test.ts`
- [ ] Cada evento `tenant.*` grava `unitId='*'`, `actorUserId` da pessoa e payload sem nome, e-mail nem usuário; a verificação da cadeia passa — *Verificação:* `auditCanonical.test.ts` + `tenantAudit.integration.test.ts`
- [ ] A URL do convite aparece só na resposta do `POST`; `GET /api/tenant/invites` não traz token nem hash — *Verificação:* `tenantInvite.integration.test.ts`
- [ ] **Não funcional:** token de convite com 256 bits de aleatoriedade (`crypto.randomBytes(32)`), comparado por hash; 11º aceite no mesmo minuto pelo mesmo IP → 429 — *Verificação:* `tenantInvite.accept.integration.test.ts`

### UT-3 — Caminho Prisma

1. **Dado** um membro com `accounting.post` e sem `accounting.approve`, **quando** cria um rascunho de lançamento e tenta
   aprová-lo, **então** o rascunho grava `userId` do dono e autor = membro, e a aprovação é recusada; o dono aprova —
   *Verificação:* `memberAccounting.integration.test.ts`
2. **Dado** um membro com `unitIds = [A]`, **quando** chama uma rota contábil com a unidade B (viva), **então** 404
   `UNIT_NOT_FOUND`, igual a unidade inexistente — *Verificação:* `AccountingScopeResolver.member.test.ts`
3. **Dado** um membro com todas as capacidades, **quando** chama `PUT` do perfil fiscal ou o reset, **então** 403 (só dono) —
   *Verificação:* `memberAccounting.integration.test.ts`
- [ ] Cada família da tabela do item 20 tem 1 teste de membro com a capacidade (200) e 1 sem (403) — *Verificação:* `memberFamilies.integration.test.ts`
- [ ] Caixa (`sales.operate` + `fiscal.issue`) por rota: 200 nas rotas que a tabela do §6.1 de `FE-INCR-NFCE-EMENDA-1-brief.md` abre, inclusive a contingência; 403 da policy na inutilização e nas pendências; 403 nas demais rotas de `/accounting` — *Verificação:* `memberFamilies.integration.test.ts`
- [ ] Jobs e pontes (`resolveAccountingScopeInternal`) seguem com o dono como ator e sem `access` — *Verificação:* `resolveAccountingScopeInternal.test.ts`
- [ ] **Não funcional:** não se aplica — a mudança é de autorização, sem consulta nova (o acesso já vem no contexto)

### UT-4 — DynamicTable e atividade

1. **Dado** um membro com `READ` em `clients` e `WRITE` em `appointments`, **quando** lista tabelas, cria linha em
   `appointments` e tenta editar `clients`, **então** vê só as duas, a linha nova pertence ao dono com versão
   `actorUserId` = membro, e a edição recebe 403 — *Verificação:* `memberDynamicTables.integration.test.ts`
2. **Dado** um membro com `unitIds = [A]`, **quando** lista `appointments` com linhas das unidades A, B e sem unidade,
   **então** vê A e sem unidade; `GET` da linha B → 404; criar com unidade B → 403 `UNIT_NOT_ALLOWED` — *Verificação:*
   `memberDynamicTables.integration.test.ts`
3. **Dado** uma tela ligada ao papel `recepcao` com bloco `form` em `appointments` e `chart` em `clients`, **quando** o
   E7.6 chama `applyRecommendedGrants`, **então** o papel tem `WRITE` em `appointments` e `READ` em `clients` com
   `origin: 'SUGGESTED'`; **quando** o dono troca `appointments` para `READ`, remove `clients` e a tela é sincronizada de
   novo, **então** `appointments` continua `READ` e `clients` não volta — *Verificação:*
   `tenantRole.recommendedGrants.integration.test.ts`
4. **Dado** dois membros que gravaram linhas e lançamentos, **quando** o dono pede a atividade de um deles, **então** vêm só
   as ações dele, em ordem de tempo, com cursor estável entre páginas — *Verificação:* `tenantActivity.integration.test.ts`
- [ ] Instalar ou sincronizar módulo: `ADMIN` 200; dono do tenant (`USER`) e membro 403, como hoje (F-UT-7 a) — *Verificação:* `moduleInstall.adminOnly.integration.test.ts`
- [ ] `recommendGrants` dá `WRITE` a tabela com `form`/`kanban` e `READ` às que só aparecem em `table`/`calendar`/`chart`/`kpi` — *Verificação:* `access.test.ts` (unit)
- [ ] Tabela `system` (ex.: `analyticsDefinitions`) segue só leitura para dono e membro — *Verificação:* `DynamicTableService.systemTableWriteLock.test.ts` (já existe, deve continuar passando)
- [ ] `SavedTableView` e `DashboardLayout` do membro são dele e só referenciam tabelas concedidas — *Verificação:* `memberSavedViews.integration.test.ts`
- [ ] **Não funcional:** atividade de 50 itens p95 ≤ 300 ms com 100 000 versões de linha e 20 000 `AuditEvent` no tenant, SQLite local — *Verificação:* `tenantActivity.perf.integration.test.ts`

### UT-5 — FE

- [ ] A página Equipe lista membros, papéis e convites, cria convite e mostra o link uma vez com botão copiar, em pt e en — *Verificação:* `vitest` `TeamPage.test.tsx` + paridade i18n
- [ ] A página de aceite mostra os papéis, valida o formulário e, com token vencido, mostra "convite inválido ou vencido" — *Verificação:* `vitest` `InviteAcceptPage.test.tsx`
- [ ] Membro sem `finance.payables` não vê o item Contas a Pagar no menu; abrir a URL direto mostra a tela "sem acesso" — *Verificação:* `vitest` `menuByAccess.test.tsx` + build de produção do `my-app`
- [ ] **Não funcional:** o menu do membro é montado com 1 chamada a `GET /api/tenant/me` por carga de página (contada no teste) — *Verificação:* `vitest`

## Fora de escopo

- Filtro do menu e das telas por `persona` e a etapa "Telas" do wizard: é o E7.6 de MODULOS-DE-PARCEIROS (este nó entrega
  o papel, a porta `ScreenGrantSource` nula, o `ensureRole` e o `applyRecommendedGrants`).
- Instalar ou sincronizar módulo pelo dono do tenant ou por membro: segue só `ADMIN` (F-UT-7 a, ratificado). No guia
  contínuo, o dono da conta pede e o `ADMIN` confirma e aplica (BRIEF de MODULOS-DE-PARCEIROS, itens 61–63).
- Login em vários tenants com seletor (F-UT-2 b).
- Envio do convite por e-mail (sem canal; `L-20261212-150532-4a9e`).
- Vínculo do login com o cadastro de funcionário (`employees`, DP) e "ver só os meus atendimentos" (lacuna registrada).
- Agentes de IA (`teammates`, `/chat*`) e entrevista para membro: só dono na v1 (lacuna registrada).
- `ADMIN` global deixar de ler dado de tenant (F-UT-7 c; lacuna registrada).
- Cobrança por assento (F-UT-11 b) e ligar `TENANT_MEMBERS_ENABLED` em produção (go-live 2027).
- ACL por linha e por campo (F-UT-4 c).
- O contador como membro: segue `AccountantAssignment`.
- Transferir a posse do tenant para outro login.

## 5. Fases (branch longa por fase; PR de até 15 arquivos / 800 linhas)

Ficha antes do código (D-2026-12-11 §2): cada PR abre em draft, commit vazio, `## Ficha` preenchida. Um PR = uma
entrega; sem PR em cima de PR. A sessão que implementa fecha com handoff ao fim de cada PR (contexto ~180k).

| Fase | PRs | Itens | O que a revisão prova | Revisor | Perfil |
|---|---|---|---|---|---|
| UT-1 | UT-1.1 models+migração+catálogo+puras+DTOs+repo (≈12 arq/700 l) · UT-1.2 `auth.ts`+contexto+gate+inventário (≈9/550) | 1–8 | dono idêntico; cabeçalho não forjável; família nova nasce fechada | `revisor-independente` em UT-1.2 (autenticação) | opus-medio |
| UT-2 | UT-2.1 papéis+convite+aceite+teto (≈13/750) · UT-2.2 membros+desligamento+recusas no `UserService`+trilha `'*'`+`/tenant/me` (≈11/650) | 9–17 | aceite 1 vez sob corrida; 401 após desligar; sem escalada; trilha sem PII | `revisor-independente` em UT-2.2 (trilha e PII) | sonnet-alto |
| UT-3 | UT-3.1 resolver+5 policies+só dono na configuração (≈12/600) · UT-3.2 abertura das famílias Prisma+testes por família (≈10/650) | 18–21 | dono e membro no mesmo `where`; SoD liga; configuração só dono | `revisor-independente` (contábil e arquitetural, obrigatório) | opus-medio |
| UT-4 | UT-4.1 `DynamicTablePolicy`/serviço/controllers do DT+unidade+`applyRecommendedGrants` (≈10/700) · UT-4.2 CRM, documentos, analytics, visões, layout (≈14/750) · UT-4.3 atividade+índices (≈6/400) | 22–27 | sem serviço novo no motor; posse × autoria; `system` intacto; módulo segue só `ADMIN`; sugestão de tela não desfaz edição do dono | `revisor-independente` em UT-4.1 (toca motor) | opus-medio (UT-4.2/4.3 sonnet-alto) |
| UT-5 | UT-5.1 página Equipe (≈12/750) · UT-5.2 aceite+menu por acesso+"sem acesso"+atividade (≈10/550) | 28–31 | menu = `/tenant/me`; i18n pt/en | se `classe-risco` pedir | sonnet-alto |

Total: 11 PRs, ≈ 119 arquivos e ≈ 7 000 linhas, sem contar a PR-PERM-NFCE.

**PR-PERM-NFCE (entre UT-3.1 e UT-3.2; `executa` de 17/12/2026).** Permissões da NFC-e que a UT-3.1 não cobre, para separar
dono e caixa (fork F-BAL-14, opção b, ratificado em 16/12/2026). A definição (itens, write-set e testes) está no §6.1 da
[`FE-INCR-NFCE-EMENDA-1-brief.md`](FE-INCR-NFCE-EMENDA-1-brief.md).

**Gates por PR:** `cd server && npx tsc --noEmit`; `cd my-app && npx tsc --noEmit`; `npm run check:arch` (feature
`tenantAccess` com `public/`; regra I6 continua zero); jest com escopo (`npx jest <caminho> --selectProjects unit`;
integração com `--runInBand`); `npx vitest run <caminho>`; snapshot de shape dos DTOs; paridade i18n pt/en; allowlist do
`auditCanonical.ts` para todo evento novo no mesmo PR; guard de contagem de caminhos do OpenAPI (`docs.paths.ts`); build
de produção do `my-app` em tela com `withAuth`; `prisma migrate` com prólogo defensivo.

## 6. Dependências de merge

- UT-1.1 · antes de todos · os demais leem os models, o catálogo e as puras.
- UT-1.2 · antes de UT-2.1 · sem o gate, o primeiro membro aceito alcançaria todas as rotas com o próprio `userId` e
  criaria dados num tenant fantasma.
- UT-2.1 · antes de UT-2.2 · desligar e atribuir leem papéis e convites.
- UT-2.2 · antes de UT-3.2 e UT-4.1 · nenhuma família com dado abre antes de o desligamento funcionar.
- UT-3.1 · antes de UT-3.2 · abrir família sem a policy por capacidade daria ao membro tudo que o `!!actorUserId` dá.
- UT-3.1 · antes da PR-PERM-NFCE, e a PR-PERM-NFCE antes de UT-3.2 · as famílias de venda e nota só abrem ao membro com a
  permissão da NFC-e separada. Depende também da [`FE-INCR-NFCE-EMENDA-1-brief.md`](FE-INCR-NFCE-EMENDA-1-brief.md) na `main`.
- UT-4.1 · antes de UT-4.2 e UT-4.3 · CRM, visões e atividade leem a posse e a concessão do DT.
- UT-2.2 e UT-4.1 · antes de UT-5.1/UT-5.2 · o FE lê `/tenant/me` e as concessões.
- [[GOV-CONTADOR]] (PRs que tocam `AccountingScopeResolver`/`AccountantAssignmentService`) · antes de UT-3.1 · os dois
  editam o resolver; rebase na ordem.
- UT-4.1 · antes do E7.6 de MODULOS-DE-PARCEIROS · o E7.6 pluga o `ScreenGrantSource` (sugestão), chama
  `ensureRole` e `applyRecommendedGrants` ao ligar tela e papel, e grava `persona` = `TenantRole.key`.
- E1.1 de MODULOS-DE-PARCEIROS (`ScreenSpec`) · antes do E7.6, independente deste nó · nenhuma ordem entre E1 e UT-*.
- E0.3 de MODULOS-DE-PARCEIROS · sem dependência · F-UT-11 (a) ratificado: sem linha `SEAT` na v1.

## 7. Escolhas de rotina tomadas (declarar no PR)

- O acesso do membro vai em `req.tenantAccess` (tipo do Express), não em cabeçalho; só `tenantUserId` vai em cabeçalho,
  no mesmo padrão dos `x-user-*`.
- O acesso é relido a cada requisição (sem cache): desligar e trocar papel valem na hora; o custo é 1 `include` na
  consulta que já existe.
- Papel com membro atribuído não se apaga (409); o dono tira o papel dos membros primeiro.
- Membro novo nasce com a moeda e o idioma do dono; pode trocar o idioma no perfil.
- Visões salvas e layout do dashboard são da pessoa.
- Tabela sem concessão responde 404 na leitura (não revela) e 403 na escrita de quem só lê.
- Convite expira por leitura (`expiresAt`), sem job.
- O "atalho de módulo" na tela de papel expande em tabelas no FE; o servidor guarda só tabelas.

## 8. Perfil previsto por fase

UT-1, UT-3 e UT-4.1 `opus-medio` (autenticação, escopo contábil, posse no motor). UT-2, UT-4.2, UT-4.3 e UT-5
`sonnet-alto`.

## 9. Forks

Os forks F-UT-1..12 estão no PRE-ADR §4, **ratificados pelo dono em 12/12/2026** (questionário na sessão de
MODULOS-DE-PARCEIROS). O que cada um trava:

| Fork | Ratificado | Trava |
|---|---|---|
| F-UT-1 identidade | (a) `User` + membership | UT-1.1 |
| F-UT-2 login exclusivo | (a) 1 tenant por login | UT-1.1 (`@unique`) |
| F-UT-3 dono × ator | (b) `tenantUserId` explícito + gate 403 `MEMBER_ROUTE_NOT_ENABLED` | UT-1.2 e todo o resto |
| F-UT-4 permissão | (b) papel do tenant: capacidades + tabelas; vários papéis = união | UT-1.1, UT-2.1 |
| F-UT-5 unidade | (b) `unitIds` na membership (nulo = todas; fora → 404) | UT-3.1, UT-4.1 |
| F-UT-6 tela → tabela | nenhuma das opções: concessões recomendadas gravadas no papel, editáveis, nunca sobrescritas (item 25) | UT-4.1, E7.6 |
| F-UT-7 dono × `ADMIN` | (a) instalar módulo segue só `ADMIN` (contra a recomendação); sem `modules.manage` | UT-1.1 (catálogo), UT-4.1 |
| F-UT-8 trilha | (a) `AuditEvent` com `unitId='*'` | UT-2.2 |
| F-UT-9 convite | (a) link de uso único, 7 dias, só o hash | UT-2.1 |
| F-UT-10 desligar | (a) `REVOKED` + `tokenVersion` na mesma transação; `User` fica | UT-2.2 |
| F-UT-11 cobrança | (a) incluso, `TENANT_MAX_MEMBERS` = 50 (ativos + convites pendentes) | UT-2.1 |
| F-UT-12 quem gerencia | (b) `members.manage` sem escalada | UT-2.1, UT-2.2 |

## 10. Pendente de validação externa

- **Jurídico:** base legal e prazo para guardar nome e e-mail do ex-funcionário depois do desligamento (o `User` fica
  pela trilha, F-UT-10 a), e se é preciso anonimizar a pedido do titular mantendo o id. Não pesquisado no acervo
  `ctresb/leis` nesta sessão: a pergunta muda o F-UT-10 só se a resposta for "anonimizar sempre".
- **Dono:** resolvido em 12/12/2026 (F-UT-11 a): incluso no plano, teto 50.

## 11. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** a lista exata de handlers de configuração dentro de `routes/accounting.ts` (item 19) — o PR UT-3.1
  levanta e declara; não muda o desenho.
- **Achado — `ADMIN` global lê dados de qualquer tenant** (`DynamicTablePolicy.ts:13-15`, `DocumentPolicy.ts:30`,
  `AttachmentPolicy.ts:12`): registrado na caixa (`L-20261212-220008-34d4`; F-UT-7 c fica fora).
- **Achado — vínculo login × cadastro de funcionário** para "só os meus" (agenda do profissional): registrado na caixa.
- **Achado — IA (teammates, chat, entrevista) para membro:** registrado na caixa.
- **Achado — texto do item 61 do BRIEF de MODULOS-DE-PARCEIROS** ("ADMIN do tenant, mesma policy do `installModule`"):
  o código tem `ADMIN` global (U9). Resolvido pela ratificação do F-UT-7 (a): instalar módulo segue só `ADMIN`, e a
  sessão de MODULOS-DE-PARCEIROS ajustou os itens 61–63 (hoje em `docs/accounting/modulos-de-parceiros/e7.md`, #1597; o #1583
  foi fechado e dividido) ("só a Luminaris confirma").

## 12. Write-set

- **UT-1:** `server/src/features/tenantAccess/**`, `server/src/middleware/auth.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `server/src/types/UserContext.ts`, `server/src/types/express.d.ts`, `server/src/lib/getUserContext.ts`,
  `server/src/lib/authUtils.ts`, `server/src/features/users/services/UserService.ts`,
  `server/src/features/users/repositories/**`.
- **UT-2:** `server/src/features/tenantAccess/**`, `server/src/controllers/tenantAccessController.ts`,
  `server/src/controllers/tenantInvitesPublicController.ts`, `server/src/routes/tenant.ts`,
  `server/src/routes/tenant-invites.ts`, `server/src/features/users/services/UserService.ts`.
- **UT-3:** `server/src/features/accounting/scope/**`, `server/src/features/accounting/policies/AccountingPolicy.ts`,
  `server/src/features/accounting/policies/AccountingScopeResetPolicy.ts`, `server/src/features/dp/policies/DpPolicy.ts`,
  `server/src/features/packages/policies/PackageAcceptancePolicy.ts`,
  `server/src/features/packages/policies/PackageBalancePolicy.ts`, controllers das famílias do item 20 que leem posse fora
  do resolver.
- **UT-4:** `server/src/features/dynamicTables/policies/DynamicTablePolicy.ts`,
  `server/src/features/dynamicTables/services/DynamicTableService.ts`, `server/src/controllers/dynamicTablesController.ts`,
  `server/src/controllers/dynamicTableVersionsController.ts`, `server/src/controllers/crmController.ts`,
  `server/src/controllers/crmReportsController.ts`, `server/src/controllers/documentsController.ts`,
  `server/src/controllers/attachmentsController.ts`, `server/src/controllers/analyticsController.ts`,
  `server/src/controllers/savedViewsController.ts`, `server/src/controllers/dashboardLayoutController.ts`,
  `server/src/controllers/dashboardController.ts`, `server/src/features/documents/policies/DocumentPolicy.ts`,
  `server/src/features/attachments/policies/AttachmentPolicy.ts`, `server/src/features/savedViews/**`,
  `server/src/features/dashboardLayout/**`.
- **UT-5:** `my-app/features/tenantAccess/**`, `my-app/pages/settings/team/**`, `my-app/pages/convite/**`,
  `my-app/components/layout/**` (menu), `my-app/public/locales/{pt,en}/**`.
- **Todas:** `server/prisma/migrations/**`.
- **Choke points (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs.paths.ts`, `server/src/app.ts` (montagem do gate),
  `server/src/features/accounting/audit/auditCanonical.ts`, `server/src/middleware/auth.ts` (`publicApiRoutes`,
  `INBOUND_IDENTITY_HEADERS`), `server/src/config/env.ts` (`TENANT_MEMBERS_ENABLED`, `TENANT_MAX_MEMBERS`).
