---
id: "USUARIOS-DO-TENANT"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Usuários de funcionário e papéis do tenant — convite e aceite, papel por funcionário, policy por papel, trilha por pessoa, desligamento sem apagar histórico, dono vê tudo; papel = persona das telas"
estado: "inflight"
estado_detalhe: "22/12 (revisão contra a `main`): em curso: UT-1.1a (#1684), UT-1.1b (#1687), UT-1.2a (#1688), UT-1.2b (#1690) e UT-1.2c (#1693) em `main`. Próximo: UT-2.1 (papéis, convite e aceite) e UT-2.2, com a rota `PUT /api/users/me`; depois UT-3 a UT-5 e a PR-PERM-NFCE · Antes — forks ratificados (dono, 12/12/2026: F-UT-1..12; F-UT-6 fora das opções = concessões recomendadas gravadas no papel e editáveis; F-UT-7 (a) = instalar módulo segue só ADMIN). executa de UT-1 a UT-5 e da PR-PERM-NFCE dado pelo dono em 17/12/2026 (D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA), sem merge nem deploy. Ainda sem código: a UT-1.1 espera a vez da migração (depois da paternidade PR-2, #1677, na main) e o despacho do Maestro. PRE-ADR e BRIEF escritos (docs/accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md, fases UT-1..UT-5, 31 itens, 11 PRs). Forma ratificada: tenantUserId explícito no contexto + gate do membro com negação por padrão (F-UT-3 b); as tabelas não mudam de chave. Nasce do F-MP-24 (b) de MODULOS-DE-PARCEIROS (E7.6 depende deste nó) e da lacuna L-20261212-202114-f7b2. Sem código"
depende_de: ["[[I6]]", "[[GOV-CONTADOR]]?", "[[FIX-AUTH-CONTA]]?"]
autorizacao: "dono, questionário, 2026-12-12: F-MP-24 (b) ratificado no BRIEF de MODULOS-DE-PARCEIROS (PR #1583 fechado sem merge em 13/12 e dividido em #1591..#1597; F-MP-24 em docs/accounting/modulos-de-parceiros/00-base.md, #1592) — 'tela por função' é controle de acesso e o E7.6 só abre depois do nó de usuários de funcionário e papéis do tenant; lacuna L-20261212-202114-f7b2 admitida na meta em 12/12 com esse motivo. Cobre o PRE-ADR, esta nota e o BRIEF (só docs). Forks F-UT-1..12 ratificados pelo dono em 12/12/2026 (questionário na sessão de MODULOS-DE-PARCEIROS; respostas literais em D-2026-12-12-USUARIOS-DO-TENANT). Executa: dono, chat, 2026-12-17 (~17:46), relatado pelo Maestro: '1 a 3 e 5 como recomendado; 4: o pacote inteiro de usuários e permissões' (o item 4 perguntava o alcance do executa). Vale UT-1 a UT-5 e a PR-PERM-NFCE; não autoriza merge nem deploy (D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA)"
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF §8: UT-1, UT-3 e UT-4.1 opus-medio (autenticação, escopo contábil, posse no motor DynamicTable); UT-2, UT-4.2, UT-4.3 e UT-5 sonnet-alto"
atualizado: "2026-12-22"
prs: ["#1678", "#1684", "#1687", "#1688", "#1690", "#1693"]
write_set: ["docs/adr/PRE-ADR-USUARIOS-DO-TENANT.md", "docs/accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md", "server/src/features/tenantAccess/**", "server/src/middleware/tenantMemberGate.ts", "server/src/types/UserContext.ts", "server/src/types/express.d.ts", "server/src/lib/getUserContext.ts", "server/src/lib/authUtils.ts", "server/src/features/users/services/UserService.ts", "server/src/features/users/repositories/**", "server/src/controllers/tenantAccessController.ts", "server/src/controllers/tenantInvitesPublicController.ts", "server/src/routes/tenant.ts", "server/src/routes/tenant-invites.ts", "server/src/features/accounting/models/AccountingScope.ts", "server/src/features/accounting/models/resolveAccountingScopeInternal.ts", "server/src/features/accounting/public/accountingScope.ts", "server/src/features/accounting/public/accountingScope.types.ts", "server/src/features/accounting/public/resolveAccountingScopeInternal.ts", "server/src/features/accounting/services/AccountingScopeResolver.ts", "server/src/features/accounting/policies/AccountingPolicy.ts", "server/src/features/accounting/policies/AccountingScopeResetPolicy.ts", "server/src/features/dp/policies/DpPolicy.ts", "server/src/features/packages/policies/PackageAcceptancePolicy.ts", "server/src/features/packages/policies/PackageBalancePolicy.ts", "server/src/features/dynamicTables/policies/DynamicTablePolicy.ts", "server/src/features/dynamicTables/services/DynamicTableService.ts", "server/src/controllers/dynamicTablesController.ts", "server/src/controllers/dynamicTableVersionsController.ts", "server/src/controllers/crmController.ts", "server/src/controllers/crmReportsController.ts", "server/src/controllers/documentsController.ts", "server/src/controllers/attachmentsController.ts", "server/src/controllers/analyticsController.ts", "server/src/controllers/savedViewsController.ts", "server/src/controllers/dashboardLayoutController.ts", "server/src/controllers/dashboardController.ts", "server/src/features/documents/policies/DocumentPolicy.ts", "server/src/features/attachments/policies/AttachmentPolicy.ts", "server/src/features/savedViews/**", "server/src/features/dashboardLayout/**", "server/prisma/migrations/**", "my-app/features/tenantAccess/**", "my-app/pages/settings/team/**", "my-app/pages/convite/**", "my-app/components/layout/**", "my-app/public/locales/en/**", "my-app/public/locales/pt/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/app.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/middleware/auth.ts", "server/src/config/env.ts"]
---
# USUARIOS-DO-TENANT — Usuários de funcionário e papéis do tenant

**Estado:** `inflight` — 22/12 (revisão contra a `main`): em curso: UT-1.1a (#1684), UT-1.1b (#1687), UT-1.2a (#1688), UT-1.2b (#1690) e UT-1.2c (#1693) em `main`. Próximo: UT-2.1 (papéis, convite e aceite) e UT-2.2, com a rota `PUT /api/users/me`; depois UT-3 a UT-5 e a PR-PERM-NFCE · Antes — forks ratificados (dono, 12/12/2026: F-UT-1..12; F-UT-6 fora das opções = concessões recomendadas gravadas no papel e editáveis; F-UT-7 (a) = instalar módulo segue só ADMIN). executa de UT-1 a UT-5 e da PR-PERM-NFCE dado pelo dono em 17/12/2026 (D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA), sem merge nem deploy. Ainda sem código: a UT-1.1 espera a vez da migração (depois da paternidade PR-2, #1677, na main) e o despacho do Maestro. PRE-ADR e BRIEF escritos (docs/accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md, fases UT-1..UT-5, 31 itens, 11 PRs). Forma ratificada: tenantUserId explícito no contexto + gate do membro com negação por padrão (F-UT-3 b); as tabelas não mudam de chave. Nasce do F-MP-24 (b) de MODULOS-DE-PARCEIROS (E7.6 depende deste nó) e da lacuna L-20261212-202114-f7b2. Sem código  
**Autorização:** frontmatter. Cobre o PRE-ADR, esta nota e o BRIEF; forks ratificados em 12/12/2026; `executa` do pacote inteiro (UT-1 a UT-5 e PR-PERM-NFCE) em 17/12/2026, sem merge nem deploy.  
**Depende de:** [[I6]] (resolver de unidade), [[FIX-AUTH-CONTA]] (pontilhada: o `tokenVersion` do lote 1, PR #808, já está na `main`; o nó segue `inflight` por outros lotes), [[GOV-CONTADOR]] (pontilhada: os dois
editam o `AccountingScopeResolver`; rebase na ordem)  
**Desbloqueia:** E7.6 de MODULOS-DE-PARCEIROS (telas por função com acesso por papel, F-MP-24 b; nó em #1591, E7.6 em `docs/accounting/modulos-de-parceiros/e7.md`, #1597).
**Lacuna de origem:** `L-20261212-202114-f7b2`.

## Docs

- [[D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA]] — 17/12: `executa` do pacote inteiro, com a frase literal do dono e o alcance
- [[D-2026-12-12-USUARIOS-DO-TENANT]] — 12/12: F-MP-24 (b) que abriu o nó e as respostas literais do dono aos F-UT-1..12
- [`PRE-ADR-USUARIOS-DO-TENANT.md`](../../adr/PRE-ADR-USUARIOS-DO-TENANT.md) — 12/12, **Proposed, forks ratificados**: fatos U1..U18,
  forma proposta, forks F-UT-1..12 com recomendação, grau e ratificação do dono
- [`BE-INCR-USUARIOS-DO-TENANT-brief.md`](../../accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md) — 12/12: BRIEF por fase
  UT-1..UT-5 com contratos, bordas, DoR, fases, dependências de merge e write-set
- `docs/plano/destino/IV-1-fases-da-plataforma.md:117-119` — origem do item "multi-operador" (Fase P3), trazido para agora
  pelo F-MP-24 (b)

## Decisão M4/L5 (onde moram o catálogo e os tipos do acesso)

Dono, 18/12/2026 00:10: **opção A, "módulo público"**. `CAPABILITIES`, `Capability`, `TableAccess`, `GrantAccess`,
`TenantAccess` e `ScreenGrant` moram em `server/src/features/tenantAccess/models/` e são reexportados por
`public/tenantAccess.types.ts`, o caminho que policy, model, dto e `types/` importam (L5/L6, M4). `can` e `tableAccess`
seguem em `domain/`. Entregue na UT-1.2d.

## O que é

Hoje o tenant é um `User` e quem está logado é sempre o dono. O nó separa, no contexto da requisição, o **dono dos
dados** (`tenantUserId`, a chave que as tabelas já guardam) da **pessoa** (`userId`, autoria e trilha). Funcionário é um
`User` ligado ao tenant por `TenantMembership`, com papéis do tenant (`TenantRole`: capacidades de um catálogo em código
para as áreas Prisma e concessões por tabela para DynamicTable; a chave é a `persona` das telas). Membro só alcança família
de rota já migrada (negação por padrão); o dono não vê diferença. Desligar = `REVOKED` + `tokenVersion` (401 na hora),
com o `User` e a trilha intactos.

## Fases

| Fase | Entrega | Forks (ratificados 12/12) |
|---|---|---|
| UT-1 | Models, catálogo, contexto (`tenantUserId`), gate do membro com inventário de famílias | F-UT-1..4 |
| UT-2 | Papéis, convite por link, aceite, atribuição, desligamento, trilha `'*'`, `/tenant/me` | F-UT-8..12 |
| UT-3 | Contabilidade, financeiro, fiscal, DP e vendas pelo resolver; capacidades nas policies; SoD real | F-UT-5 |
| PR-PERM-NFCE | Entre UT-3.1 e UT-3.2: permissões da NFC-e, dono e caixa separados (F-BAL-14). O código espera a emenda do `FE-INCR-NFCE-brief.md` entrar na `main` | F-BAL-14 (b), 16/12 |
| UT-4 | DynamicTable, CRM, documentos, visões, concessões recomendadas de tela (F-UT-6), atividade por pessoa; módulo segue só `ADMIN` (F-UT-7 a) | F-UT-5..7 |
| UT-5 | FE: Equipe, aceite, menu por acesso | — |

## Riscos

- UT-1.2 mexe no `auth.ts`: um erro ali afeta todo login. Revisor independente obrigatório e teste de regressão do dono.
- A SoD da contabilidade passa a valer para membro (efeito desejado, mas muda o que o membro consegue aprovar).
- Família de rota montada no futuro nasce fechada para membro: quem monta rota nova precisa abrir no gate (teste de
  inventário avisa).
