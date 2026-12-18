# PRE-ADR-USUARIOS-DO-TENANT — Logins de funcionário, papéis do tenant e escopo do dono × ator

- **Data:** 2026-12-12
- **Status:** **Proposed — forks ratificados** (dono, questionário na sessão de MODULOS-DE-PARCEIROS, 12/12/2026; §4).
  Respostas literais: [`D-2026-12-12-USUARIOS-DO-TENANT`](../plano/decisoes/D-2026-12-12-USUARIOS-DO-TENANT.md).
  F-UT-6 ratificado fora das opções listadas e F-UT-7 contra a recomendação (§4). Sem código. **"executa" de UT-1 a UT-5 e da PR-PERM-NFCE
  em 17/12/2026**: [`D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA`](../plano/decisoes/D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA.md).
- **Autorização:** dono, questionário, 12/12/2026 — F-MP-24 **(b)** ratificado no BRIEF de MODULOS-DE-PARCEIROS (PR #1583, fechado sem merge em 13/12 e dividido em #1591..#1597: o F-MP-24 vive em `docs/accounting/modulos-de-parceiros/00-base.md` (#1592), o E7.6 em `docs/accounting/modulos-de-parceiros/e7.md` (#1597) e a decisão em `D-2026-12-12-MODULOS-DE-PARCEIROS` (#1591)): "tela por função" é controle de acesso, e o E7.6 só abre depois de um nó de usuários de funcionário e
  papéis do tenant. Lacuna de origem `L-20261212-202114-f7b2` (feature, admitida na meta em 12/12 com esse motivo).
  Planejamento despachado pela sessão de planejamento de MODULOS-DE-PARCEIROS. Cobre este PRE-ADR, a nota do nó e o
  BRIEF (só docs). O "executa" veio depois: [`D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA`](../plano/decisoes/D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA.md).
- **Respeita:** `.claude/skills/_ARCHITECTURE-CONTRACT.md` §2/§2.1, `ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md`,
  `ADR-ARCH-BOUNDARIES.md` (`check:arch`, regra I6), `ADR-MODULE-BOUNDARIES.md` (feature nova com `public/`),
  `ADR-INCR-APPROVAL-maker-checker.md` (SoD dinâmica), `PRE-ADR-ACCOUNTANT-GOVERNANCE.md` (o contador continua no
  caminho de governança próprio).
- **Nó:** [`USUARIOS-DO-TENANT`](../plano/nos/USUARIOS-DO-TENANT.md) · BRIEF:
  [`BE-INCR-USUARIOS-DO-TENANT-brief.md`](../accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md).

## TLDR

Hoje "tenant" é um `User`: toda linha leva `userId` do dono e quem está logado é sempre o dono. A proposta separa as
duas coisas **no contexto da requisição**, não nas tabelas:

- `tenantUserId` = dono dos dados (a chave que as 114 tabelas com `userId` já guardam);
- `userId` = a pessoa que está logada (autoria, trilha, "quem fez o quê").

Funcionário é um `User` comum ligado ao tenant por uma `TenantMembership`, com papéis do tenant (`TenantRole`, cuja
chave é a mesma `persona` das telas). O dono não tem membership e vê tudo. Membro só alcança rotas que já foram
migradas para `tenantUserId` (**negação por padrão**, como o `publicApiRoutes` do `auth.ts`); cada família de rotas
abre num PR próprio. O código já reservou esse corte: `AccountingScope` separa `ownerUserId` de `actorUserId`, e a
SoD da `AccountingPolicy` liga sozinha quando os dois diferem.

## 1. Objetivo (sob a letra)

Uma empresa cliente com vários logins de funcionário, cada um com papel atribuível pelo dono; policy por papel nas
rotas e telas; trilha "quem fez o quê" por pessoa; desligar o funcionário sem apagar histórico; o dono vê tudo; e a
`persona` das telas declarativas (E7.6 de MODULOS-DE-PARCEIROS) passa a ser um papel de acesso.

## 2. Evidência — código lido em 12/12/2026 (`main` `a7df85c30`) — `verificado` salvo marca

| # | Fato | Onde |
|---|---|---|
| U1 | `enum Role { USER, ADMIN, PLATFORM_ADMIN }`, papel no `User` (por conta) | `server/prisma/schema.prisma:228-233`, `:23` |
| U2 | 146 models; 114 têm coluna `userId`; a chave é o dono ("scope owner (AccountingScope.ownerUserId)") | `schema.prisma` (awk por model); comentários em `:906`, `:932`, `:1264` |
| U3 | `AccountingScope` já separa `ownerUserId` (dono, vai ao `where`) de `actorUserId` (autoria); hoje os dois saem do mesmo usuário | `server/src/features/accounting/scope/AccountingScope.ts:14-34`; `resolveAccountingScopeInternal.ts:11-25` |
| U4 | `AccountingScopeResolver` é o ponto único dos controllers HTTP de contabilidade (valida `unitId` contra `units` do dono) | `AccountingScopeResolver.ts:39-65`; 66 de 89 controllers o usam |
| U5 | `AccountingPolicy` é toda `!!scope.actorUserId` (placeholder "membership check entra quando unidade for compartilhada"); a SoD liga sozinha quando `ownerUserId !== actorUserId` | `features/accounting/policies/AccountingPolicy.ts:15-40`, `:26`, `:284-289` |
| U6 | Repositórios: 195; 136 filtram por `userId`; 91 pelo `accountingScopeWhere`/`ownerUserId`; os 45 restantes estão em accounting (18), teammates (8), documents (6), chat (4), dp (3) e outros | `find src -path '*repositories*'` + grep |
| U7 | 88 de 89 controllers leem o usuário do contexto; 23 não passam pelo resolver (DynamicTable, CRM, documentos, dashboard, analytics, chat, teammates, users/auth…) | `server/src/controllers/*.ts` |
| U8 | `auth.ts` só conhece o JWT do usuário: injeta `x-user-id`/`x-user-role` e apaga esses cabeçalhos se vierem do cliente; nega por padrão rota não listada; lê `tokenVersion` a cada requisição (logout → 401 imediato) | `server/src/middleware/auth.ts:15-23`, `:39-60`, `:146-150`, `:153-164` |
| U9 | `ADMIN` é papel **global**: vê tabela e documento de qualquer conta; `canAdministerPresets` (instalar/sincronizar módulo) é só `ADMIN`; o cadastro público sempre cria `USER` | `DynamicTablePolicy.ts:13-15`, `:48-50`; `DocumentPolicy.ts:30`; `AttachmentPolicy.ts:12`; `UserService.ts:68-71` |
| U10 | DynamicTable: a tabela é do dono (`DynamicTable.userId`, cascade no `User`); a linha não tem `userId`; `canManageData` = `user.userId === table.userId`; regras rodam com `table.userId`; a versão de linha grava `actorUserId: user.userId` | `schema.prisma:315-336`; `DynamicTablePolicy.ts:41-45`; `DynamicTableService.ts:597,603,781` |
| U11 | Ledger do DT já tem ator por versão: `DynamicTableRowVersion.actorUserId` e `DynamicTableSchemaVersion.actorUserId` (sem FK) | `schema.prisma:368`, `:385` |
| U12 | `AuditEvent` separa `scopeUserId` de `actorUserId`/`actorType`, cadeia por `(scopeUserId, unitId)` com `unitId` obrigatório; sem FK para não apagar a trilha | `schema.prisma:635-660` (comentário `:635-639`, model `:640`) |
| U13 | Allowlist de payload de auditoria: só chaves listadas sobrevivem; nome, e-mail e texto livre ficam fora | `features/accounting/audit/auditCanonical.ts:9-18` |
| U14 | Precedente de segundo login no escopo de outro: `AccountantAssignment` (dono × `accountantUserId`, FK `Restrict`, `ENDED` em vez de apagar) e `resolveGovernance` | `schema.prisma:3176-3205`; `AccountingScopeResolver.ts:47-55` |
| U15 | `features/teammates` são agentes de IA (`Teammate.playbook`, `provider`), não pessoas | `schema.prisma:433-441` |
| U16 | Unidade = linha da DynamicTable `units`; o preset `unitId` (relação) aparece em módulos como `Employees` ("Assigned Unit") | `schema.prisma:581-584`; `presets/modules/core/EmployeesModule.ts:25` |
| U17 | Não há envio de e-mail no servidor | grep `nodemailer\|sendMail\|resend` vazio (M16 do BRIEF de parceiros) |
| U18 | 5 policies concretas recebem `AccountingScope` (`AccountingPolicy`, `AccountingScopeResetPolicy`, `DpPolicy`, `PackageAcceptancePolicy`, `PackageBalancePolicy`) | grep em `features/*/policies` |

**Plano anterior:** `docs/plano/destino/IV-1-fases-da-plataforma.md:117-119` já previa "multi-operador: ativar a separação
`ownerUserId`≠`actorUserId` que o `AccountingScope` já reserva" na Fase P3 ("só quando os tenants existirem"). O F-MP-24 (b)
traz esse item para agora; a forma abaixo é a que o código reservou.

## 3. Forma proposta

### 3.1 Peças

| Peça | O que é | Persistência |
|---|---|---|
| `TenantMembership` | Liga um `User` (funcionário) a um tenant (`tenantUserId` = `User` dono). Estado `ACTIVE`/`REVOKED`, unidades permitidas | Prisma first-class (identidade e acesso; atomicidade com o `tokenVersion`) |
| `TenantRole` | Papel do tenant: `key` (mesma regex da `persona`), rótulo, capacidades do catálogo em código, concessões por tabela | Prisma first-class |
| `TenantMemberRole` | Papéis atribuídos a cada membro (N:N) | Prisma |
| `TenantInvite` | Convite de uso único com token (hash), papéis e unidades pré-definidos, validade | Prisma |
| Catálogo de capacidades | Lista fixa em código para as áreas Prisma (contabilidade, financeiro, fiscal, DP, vendas, gestão de membros, telas; instalar módulo fica fora: é só `ADMIN`, F-UT-7 a) | Código (`tenantAccess/domain/capabilities.ts`) |
| `TenantAccess` no contexto | `tenantUserId`, `actorKind` (`OWNER`/`MEMBER`) e, para membro, papéis, capacidades, concessões e unidades — carregado no `auth.ts` | Memória da requisição |
| Gate do membro | Lista de famílias de rota abertas a membro; o resto responde 403 `MEMBER_ROUTE_NOT_ENABLED` | Código (`middleware/tenantMemberGate.ts`) |

Nenhuma peça é DynamicTable (STOP do `CLAUDE.md`): identidade e acesso não são tabela que o usuário desenha.

### 3.2 Regras que não mudam

- As tabelas **não** ganham `tenantId`: `userId` das linhas continua sendo o dono (U2). Nenhuma migração de dado.
- O dono continua sendo um `User`; não há "empresa" como entidade nova nesta fase.
- `ADMIN` e `PLATFORM_ADMIN` continuam papéis da plataforma; membro nunca recebe nenhum dos dois.
- O contador continua pelo `AccountantAssignment` e pelo `resolveGovernance` (U14); não vira membro.
- Motor DynamicTable fechado: a concessão por tabela é decidida na `DynamicTablePolicy`, sem serviço novo injetado em
  `DynamicTableService`, `RuleContext` ou `RulePlugin` (Contrato §2.1).

### 3.3 Encaixe com a `persona` (E7.6 de MODULOS-DE-PARCEIROS)

`TenantRole.key` usa a mesma regex de `ScreenSpecV1.menu.persona` (`^[a-z0-9-]{2,40}$`). Este nó entrega a porta
`tenantAccess/public` com `ensureRole`, `listRoles`, `applyRecommendedGrants` e uma porta `ScreenGrantSource` com
implementação nula. Pelo F-UT-6 ratificado, a porta é um **gerador de sugestão**, não fonte de acesso: nada é deduzido em
tempo de execução. Quando uma tela com `persona` é ligada a um papel, o E7.6 chama a porta, que lê os blocos da tela e
devolve as concessões recomendadas (`form`/`kanban` → `WRITE`; só `table`/`calendar`/`chart`/`kpi` → `READ`).
O `applyRecommendedGrants` grava essas concessões no `TenantRole` como concessões comuns. Elas valem na hora, e o dono
as edita ou remove no editor de papel. Concessão que o dono editou ou removeu nunca é sobrescrita por uma nova sincronização
da tela. A `DynamicTablePolicy` só lê as concessões gravadas no papel. Assim `tenantAccess` não importa `screens` e o E1
não importa `tenantAccess`.

## 4. Forks — ratificados pelo dono em 12/12/2026

Respostas do dono em questionário na sessão de planejamento de MODULOS-DE-PARCEIROS, repassadas a esta sessão no mesmo
dia. Pergunta e rótulo marcado, fork a fork, em [`D-2026-12-12-USUARIOS-DO-TENANT`](../plano/decisoes/D-2026-12-12-USUARIOS-DO-TENANT.md) §2. Cada fork abaixo leva a linha **Ratificado**; as opções e a recomendação ficam como registro.

`consulta-odoo` **não rodada**. Leitura de memória do modelo do Odoo Community, grau `assumido`: `res.users` com grupos
(`res.groups`), acesso por model (`ir.model.access`: ler/escrever/criar/apagar), regras por registro e empresas permitidas
por usuário (`company_ids`). F-UT-4 (b) e F-UT-5 (b) seguem esse desenho; F-UT-1, F-UT-3 e F-UT-8 são de arquitetura
deste repositório e o Odoo não responde.

### F-UT-1 — O que é o login do funcionário
- (a) Um `User` comum (mesma tabela, senha, `tokenVersion`, login e logout de hoje) ligado ao tenant por `TenantMembership`.
- (b) Credencial própria do tenant (`TenantMember` com senha e sessão separadas do `User`).
- (c) Provedor de identidade externo (OIDC).
- **Recomendação: (a)**, grau `verificado` quanto ao reuso: o `auth.ts` já lê `tokenVersion` a cada requisição (U8), então
  desligar = 401 imediato sem sessão nova; (b) duplicaria login, logout, troca de senha e limites; (c) não tem demanda.
- **Ratificado (12/12/2026): (a)** — `User` comum ligado por `TenantMembership`.

### F-UT-2 — O login do funcionário é exclusivo de um tenant?
- (a) Sim: um `User` é membro de no máximo 1 tenant (`memberUserId @unique`) e não tem dados próprios (setup, onboarding
  e tabelas próprias ficam atrás do gate). O aceite sempre cria um login novo; e-mail ou usuário já usados → 409, e a
  pessoa que já é cliente usa outro e-mail.
- (b) Não: o mesmo login entra em vários tenants com seletor de empresa na sessão.
- **Recomendação: (a)** na v1, grau `inferido`: com (b) toda requisição precisaria carregar o tenant escolhido e o
  `tenantUserId` deixaria de ser derivável do login; (a) evolui para (b) trocando o `@unique` por seletor, sem migrar dado.
- **Ratificado (12/12/2026): (a)** — login exclusivo de 1 tenant na v1.

### F-UT-3 — Como o dono chega às rotas (escopo do tenant × ator)
- (a) `x-user-id` passa a carregar o **dono**; a pessoa vai num campo novo. Diff pequeno: as 136 consultas por `userId`
  seguem iguais. Risco: rotas de identidade (`/api/users/me`, troca de senha, preferências) e as 187 atribuições
  `actorUserId: scope.…/user.…` passariam a agir ou gravar **no dono** sem erro — falha aberta e silenciosa.
- (b) `UserContext` ganha `tenantUserId` explícito; `userId` continua sendo a pessoa. Cada família de rotas migra para
  `tenantUserId` num PR; até migrar, o gate do membro responde 403 `MEMBER_ROUTE_NOT_ENABLED`. Para o dono nada muda
  (`tenantUserId === userId`). O `AccountingScopeResolver` leva os 66 controllers de contabilidade de uma vez (U4).
- (c) Coluna `tenantId` em todos os models (migração das 114 tabelas).
- **Recomendação: (b)**, grau `verificado` (U3, U4, U8, U10). É a forma estrutural que o código já reservou, fecha por
  padrão como o `publicApiRoutes`, e a autoria (`actorUserId`, ledger do DT, `AuditEvent`) fica certa sem tocar nas 187
  atribuições. (c) troca a chave de todas as tabelas sem ganho: `userId` do dono já é a chave do tenant.
- **Ratificado (12/12/2026): (b)** — `tenantUserId` explícito + gate 403 `MEMBER_ROUTE_NOT_ENABLED`.

### F-UT-4 — Modelo de permissão
- (a) Papéis fixos num enum (`GERENTE`, `ATENDENTE`, `FINANCEIRO`…).
- (b) Papel do tenant (`TenantRole`): chave = `persona`, **capacidades** de um catálogo fixo em código para as áreas
  Prisma, **concessões por tabela** (`READ`/`WRITE`) para DynamicTable, e as tabelas das telas com aquela `persona`
  (F-UT-6). Membro com vários papéis recebe a união.
- (c) ACL por linha e por campo.
- **Recomendação: (b)**, grau `inferido`: a `persona` é criada pela IA por tenant (`recepcao`, `gerente`), então o papel
  tem de ser dado; capacidade em código segue o padrão código + dado do analytics; (c) é caro e nenhum caso pede.
- **Ratificado (12/12/2026): (b)** — `TenantRole` por tenant com capacidades + concessões por tabela; vários papéis = união.
  As tabelas das telas entram no papel como concessões gravadas (F-UT-6 ratificado), não por dedução.

### F-UT-5 — Restrição por unidade
- (a) Membro vê todas as unidades do tenant.
- (b) `TenantMembership.unitIds` (nulo = todas). Aplicado no `AccountingScopeResolver` (unidade fora da lista = 404
  `UNIT_NOT_FOUND`, igual a inexistente, sem revelar) e nas tabelas DynamicTable que têm campo `unitId` (linha de outra
  unidade some da lista e responde 404; linha sem unidade continua visível).
- (c) Unidades no papel, não no membro.
- **Recomendação: (b)**, grau `inferido`: a recepcionista é de uma unidade, o papel é o mesmo nas duas; o resolver já
  é o ponto único da contabilidade (U4). A convenção de nome `unitId` nos presets é `verificado` (U16); que todo módulo
  com unidade use esse nome é `inferido` — o PR UT-4.1 confere.
- **Ratificado (12/12/2026): (b)** — `TenantMembership.unitIds` (nulo = todas); fora da lista → 404.

### F-UT-6 — Que acesso uma tela com `persona` dá às tabelas dela
- (a) `WRITE` em todas as tabelas dos blocos.
- (b) `WRITE` na tabela que tem bloco `form` ou `kanban`; `READ` nas que só aparecem em `table`, `calendar`, `chart`, `kpi`.
- (c) Nenhum: a tela só aparece; a tabela depende de concessão explícita no papel.
- **Recomendação: (b)**, grau `inferido`. O F-MP-24 (b) diz "vê e chama só as telas (e as tabelas delas)"; (b) é a leitura
  mais estreita que mantém a tela usável; (c) obriga o dono a configurar duas vezes. Concessão explícita no papel soma.
- **Ratificado (12/12/2026): nenhuma das opções.** Texto literal do dono: "Em vez de vc tentar advinhar, crie
  recomendados intuitivos e deixe o dono editar as permissões a vontade". Leitura registrada (opção **(d)**):
  - nada é deduzido em tempo de execução; o acesso é só o que está gravado no papel;
  - ao ligar uma tela com `persona` a um papel, o sistema grava no `TenantRole` concessões **recomendadas**: tabela com
    bloco `form`/`kanban` → `WRITE`; tabela só em `table`/`calendar`/`chart`/`kpi` → `READ`;
  - essas concessões são comuns, já valem, e o dono as edita ou remove à vontade no editor de papel;
  - edição ou remoção do dono nunca é sobrescrita por sincronização de tela (a concessão guarda a origem e se o dono
    a tocou);
  - papéis iniciais recomendados (um template por `persona` do guia) também são editáveis;
  - `ScreenGrantSource` vira gerador de sugestão, chamado ao ligar tela e papel, e deixa de ser fonte de acesso (§3.3).

### F-UT-7 — Dono do tenant × `ADMIN` global
- (a) Mantém: instalar/sincronizar módulo segue só `ADMIN` (U9); papel do tenant não toca nisso.
- (b) Separa: o dono tem tudo do próprio tenant, inclusive instalar módulo (`canAdministerPresets` = dono do tenant ou
  `ADMIN`); membro só com a capacidade `modules.manage`; `ADMIN` segue operador da plataforma.
- (c) (b) e, além disso, `ADMIN` deixa de ler dado de tenant fora de um fluxo de suporte com trilha.
- **Recomendação: (b)**, grau `verificado` quanto ao fato: hoje um cliente (`USER`) não instala módulo depois do setup,
  e o item 61 do BRIEF de parceiros lê "ADMIN do tenant" onde o código tem `ADMIN` global. (c) é segurança/LGPD de
  outra ordem: vai à caixa como lacuna, fora deste nó.
- **Ratificado (12/12/2026): (a), contra a recomendação.** Instalar e sincronizar módulo continua só `ADMIN`
  (`canAdministerPresets`). Não existe capacidade `modules.manage` no catálogo. No guia contínuo de MODULOS-DE-PARCEIROS
  "só a Luminaris confirma": o dono da conta conversa e pede; o `ADMIN` confirma e aplica (aplicado pela sessão-mãe nos
  itens 61–63 do BRIEF de parceiros, hoje em `docs/accounting/modulos-de-parceiros/e7.md`, #1597). A leitura de tenant pelo `ADMIN` global (c) segue como lacuna
  `L-20261212-220008-34d4`.

### F-UT-8 — Onde fica a trilha das ações de acesso (convite, papel, desligamento)
- (a) No `AuditEvent`, numa cadeia do tenant com `unitId` reservado `'*'` (id real de unidade é cuid, nunca `'*'`).
- (b) Model próprio `TenantAccessEvent` com cadeia própria.
- **Recomendação: (a)**, grau `inferido`: uma trilha só, mesma allowlist e mesmo hash (U12, U13). Que nenhum leitor da
  trilha quebre com `'*'` (verificador de cadeia, `rekeyLegacyUnitCli`, exportações) é verificação do PR UT-2.2.
- **Ratificado (12/12/2026): (a)** — `AuditEvent` com `unitId` reservado `'*'`.

### F-UT-9 — Convite
- (a) Link com token de uso único (32 bytes, só o hash gravado), validade de 7 dias, mostrado ao dono para ele enviar
  (WhatsApp, mensagem); o funcionário cria nome, e-mail, usuário e senha no aceite.
- (b) E-mail enviado pelo servidor.
- **Recomendação: (a)**, grau `verificado` quanto ao canal: não há envio de e-mail (U17; lacuna `L-20261212-150532-4a9e`).
  Quando houver canal, o envio entra como um botão a mais, sem mudar o model.
- **Ratificado (12/12/2026): (a)** — link de uso único, válido 7 dias, só o hash gravado.

### F-UT-10 — Desligar o funcionário
- (a) `TenantMembership` vai a `REVOKED` e o `tokenVersion` do membro sobe **na mesma transação** (401 na próxima
  requisição); o `User` fica (FK `Restrict`), login recusado; a trilha e a autoria continuam apontando para ele.
  Readmitir = novo convite para um login novo.
- (b) Apagar o `User`.
- **Recomendação: (a)**, grau `verificado`: o `DELETE /api/users/:id` apagaria o `User`, e o precedente do contador é
  `ENDED` com FK `Restrict` (U14). Retenção do dado pessoal do ex-funcionário vai à validação jurídica (BRIEF §10).
- **Ratificado (12/12/2026): (a)** — `REVOKED` + `tokenVersion` na mesma transação; o `User` fica (FK `Restrict`).

### F-UT-11 — Cobrança por funcionário
- (a) Incluso no plano; teto técnico de membros ativos + convites pendentes por tenant (`TENANT_MAX_MEMBERS`, padrão 50).
- (b) Por assento: linha `SEAT` na fatura do E0 de MODULOS-DE-PARCEIROS.
- **Recomendação: (a)** na v1, grau `assumido` (decisão de preço é do dono). (b) depende do E0.3, que não existe.
- **Ratificado (12/12/2026): (a)** — incluso no plano; `TENANT_MAX_MEMBERS` = 50 (ativos + convites pendentes).

### F-UT-12 — Quem gerencia membros
- (a) Só o dono.
- (b) O dono e quem tem a capacidade `members.manage`, sem escalada: não concede capacidade nem tabela que não tem, não
  mexe no dono nem em outro membro com `members.manage`, não cria nem edita papel com `members.manage`.
- **Recomendação: (b)**, grau `assumido`: o gerente convidar a recepcionista é o caso comum; a regra de não escalada
  é a do Odoo (grupo de administração de usuários) e cabe numa função pura testável.
- **Ratificado (12/12/2026): (b)** — dono + `members.manage`, sem escalada.

## 5. Consequências

- **SoD liga sozinha:** com membro, `ownerUserId !== actorUserId` e a `AccountingPolicy.enforcesSegregationOfDuties` passa
  a valer (U5): quem fez o rascunho não aprova. A torre de aprovação (`ADR-INCR-APPROVAL`) deixa de ser só staging.
- **Rota não migrada não vaza:** membro recebe 403 até a família abrir; o dono não vê diferença em nenhuma fase.
- **Autoria certa sem migração:** as gravações de autoria já usam a pessoa (`user.userId`, `scope.actorUserId`).
- **Custo por requisição:** a leitura da membership entra na consulta que o `auth.ts` já faz (`getAuthState`).

## 6. Fora deste PRE-ADR

Seletor de vários tenants (F-UT-2 b); e-mail de convite; vínculo do login com o cadastro de funcionário (`employees`/DP)
para "só os meus atendimentos"; agentes de IA (`teammates`, chat) para membro; `ADMIN` sem leitura de tenant (F-UT-7 c);
filtro do menu por `persona` (é o E7.6).
