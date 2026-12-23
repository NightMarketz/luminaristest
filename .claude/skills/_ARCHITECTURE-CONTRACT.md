# Luminaris — Contrato de Arquitetura & Qualidade de Código

> **Fonte única das regras cross-cutting.** Toda skill de geração/orquestração deste conjunto referencia este arquivo. Ele encoda o que vale para **qualquer** código gerado, independentemente da camada. Cada skill adiciona, por cima, o checklist específico da sua camada — nunca repete estas regras (evita drift, como o `zinc` que divergiu do `neutral`).
>
> **Como usar (implementador/skill):** antes de gerar qualquer arquivo, leia este contrato e o bloco da(s) camada(s) que vai tocar. Ao final, todo item aplicável aqui é um gate — se algo deste contrato não foi cumprido, o trabalho não está pronto. O `revisor-independente` valida contra estas regras.
>
> Documentos irmãos: `docs/claude-skills/GENERATION_CONTRACTS.md` (scaffolding de arquivos por camada — nomes/paths) e `.claude/skills/frontend-design-system/SKILL.md` (linguagem visual detalhada). Este contrato é o **bar de qualidade**; aqueles são o **como/onde**.

---

## 0. Princípio-mestre: reuse antes de recriar

Antes de escrever qualquer componente, classe, helper ou padrão, **procure o canônico que o projeto já tem e reuse-o**. Construir paralelos bespoke produz "módulos ilha" fora do padrão — foi a causa-raiz da revisão reprovada do CRM (`RecordTable`, `CrmKpiCard`, `CrmBarChart`, páginas com `max-w-*` divergentes, detalhe em rota). Se um canônico genuinamente não atende, espelhe o layout dele e justifique o desvio no relatório.

> *Nota (29/11/2026):* as skills `*-generator` citadas na tabela abaixo foram arquivadas em `.claude/skills-archive/` (motivo e restauração no `README.md` de lá). O canônico e as golden refs de cada linha continuam valendo; quem implementa é a `sessao-feature`, com o agente `.claude/agents/implementador.md`.

| Necessidade | Canônico a reusar (NÃO recriar) |
|---|---|
| Tabela de registros (CRUD inline) | `features/dashboard/category-views/shared/components/GenericTable.tsx` + `GenericRow.tsx` + `RowActionsCell.tsx` (via `GenericTabbedView.tsx`). Skill: `frontend-table-screen-generator`. Golden ref verificada: `features/crm/components/CrmTableScreen.tsx`. **Anti-exemplo: `RecordTable.tsx` (deletado).** |
| Paginação | `features/dashboard/shared/components/StandardPagination.tsx` |
| Modal / detalhe de registro | `components/ui/Modal.tsx` (portal) + estado local (padrão `KanbanCardDetailModal.tsx`). Skill: `frontend-modal-generator`. Golden refs verificadas: `features/crm/components/Lead360Modal.tsx` (detalhe), `ProposalCaptureModal.tsx` (captura), `ConfirmDeleteModal.tsx` (confirmação). **Regra: detalhe/edição = modal, nunca `router.push`.** |
| Board/KPIs/charts de analytics | `.../finance/components/analytics/dashboard/AnalyticsDashboard.tsx` + `DashboardKpiCard.tsx` + `charts/ChartRenderer.tsx` + `widgets/analytics/GoldKpiWidgetView.tsx` |
| Board de fluxo de trabalho (Kanban drag-drop entre etapas) | `features/dashboard/category-views/kanban/InternalKanbanView.tsx` (+ `hooks/useKanbanLogic.tsx`, `components/KanbanCardDetailModal.tsx`). Transição com efeitos colaterais → serviço no padrão `server/src/features/crm/services/CrmPipelineService.ts`. Skills: `frontend-kanban-workflow-generator` + `backend-workflow-transition-generator`. **Anti-exemplo (histórico, já remediado): o board estático que existia em `pages/crm/pipeline.tsx` — hoje o arquivo é um wrapper fino de `CrmPipelineBoard`; não recriar o estático.** |
| Erro de API (controller) | `handleApiError` de `lib/apiUtils` |
| Erros tipados (service) | `lib/errors` (`ForbiddenError`, `NotFoundError`, …) |
| Field presets (preset gen) | `server/.../domain/presets/fields/*` |
| Money math | `addMoney` / `DataSanitizer` / `DateUtils` de `features/analytics/domain/utils` |
| Formatação de exibição (data/hora/moeda no **frontend**) | `features/dashboard/shared/utils/formatters.ts` (`formatCurrency` — fan-in 14, `formatDate`, `formatDateBR`) + `useFormatCurrency` de `lib/context/CurrencyContext`. **NÃO** re-rolar `formatTimestamp`/`formatDate`/`formatDayLabel` local em panel/modal. (≠ a linha "Money math", que é cálculo backend/analytics.) **Anti-exemplo: `formatTimestamp` clonado em `LeadTimelinePanel`/`LeadNotesPanel`/`LeadAttachmentsPanel` (jaccard 1.0); `finance/utils/formatters.ts` duplicando `formatDateBR`.** |

---

## 1. Qualidade de código universal (toda linguagem, toda camada)

- [ ] **`tsc` limpo é gate, não meta.** `cd server && npx tsc --noEmit` e `cd my-app && npx tsc --noEmit` devem passar **sem novos erros**. Não avance de passo com `tsc` vermelho.
- [ ] **Zero `any` evitável.** Tipe com interfaces locais mínimas ou `unknown` + narrowing. Exceção contratual única: `Record<string, any>` dos dados dinâmicos da DynamicTable (contrato do engine). Em `catch`, use `catch (e)` (`e: unknown`) com narrowing — `e instanceof Error ? e.message : 'Falha…'`. Nunca `catch (e: any)`.
- [ ] **Imports reais.** Todo import aponta para path existente do repositório — nunca inventado. Se não achar, `Grep` para localizar; não chute.
- [ ] **Nada de segredos no código.** Sem credenciais/keys hardcoded; segredos via `process.env`/`.env`.
- [ ] **Nomes seguem a convenção da camada** (ver bloco da camada). PascalCase para classes/components, `use<X>` para hooks, `I<X>` para interfaces de repo/policy/model.
- [ ] **Sem lógica morta / TODO falso.** Não deixe stubs vazios que aparentam funcionar.
- [ ] **`logger.<nível>(mensagem, contexto)` conforme OBS-R2** (§2.4): mensagem em string literal, sem interpolar dado; o dado vai no objeto de contexto; erro sempre como `{ error }`. Nunca `logger.error(msg, errorObjDireto)`.

---

## 2. Arquitetura backend (cross-cutting)

A arquitetura é em camadas estritas. **Cada camada só fala com a adjacente.**

```
Route → Controller → Service → Repository → Prisma
                        ↘ Policy
```

- [ ] **Separação de responsabilidades é inviolável:**
  - **Route**: só declara `router.<verbo>` + handler. Zero lógica.
  - **Controller**: valida (Zod), extrai actor, chama service, formata resposta, `handleApiError`. Zero regra de negócio. Zero `prisma.*`.
  - **Service**: regra de negócio. Policy-check **primeiro**. Zero `prisma.*` direto (só via repository). Zero `res.json`/Express.
  - **Repository**: único lugar com `prisma.*`. Zero regra de negócio.
  - **Policy**: só decisões `boolean`. Zero `throw`, zero acesso a dados.
- [ ] **Pastas de camada de uma feature** (`docs/adr/ADR-MODULE-BOUNDARIES.md` §10–§11): além de `services/`, `repositories/`, `policies/`, `models/` e `dtos/`, a feature tem `domain/` (lógica pura: não importa repository, service, controller, route, Prisma, Express nem `lib/factory` — regra `D2`), `ports/` (interface do que é externo à feature), `adapters/` (implementação do que é externo) e `public/` (o que outra feature pode importar). Peça nova de feature nasce numa dessas pastas: nada de arquivo solto nem pasta nova na raiz de `features/<x>/`. A regra `M2` (com a `M2b` e a `M2c`, que pegam o arquivo que ninguém importa) liga por feature, no PR que move as pastas antigas dela.
- [ ] **Import entre features só por `features/<x>/public/`** (regras `M1`/`M1a`/`M3`/`M4` do `npm run check:arch`). Nunca `repositories/`, `services/`, `models/` ou `dtos/` de outra feature. Se a porta não existe, crie o arquivo em `public/` da feature **alvo** no mesmo PR: tipo (e enum ou constante de `models/`) em `public/<nome>.types.ts`, função ou porta executável em `public/<nome>.ts`. `public/` não importa nem reexporta `repositories/` (`M3`), e o `public/<nome>.types.ts` só importa `models/` e `dtos/` da própria feature (`M4`). Policy, model e dto só importam de outra feature o `public/<nome>.types.ts` (`L5`/`L6`). Controller, route, job e `lib/factory.ts` são camada de aplicação e ficam fora da `M1`. Molde: `server/src/features/accountingBinding/public/bindingScope{,.types}.ts` e `server/src/features/users/public/user.types.ts`.
- [ ] **Injeção de dependências via Factory.** Service recebe repo + policy por construtor. **Nunca** `new Repository()`/`new Policy()` dentro do service. Registrar em `lib/factory.ts` (repo/policy antes do service) + getter `get<Resource>Service()`.
- [ ] **Policy-first.** Operação sem registro-alvo (criar, listar): `if (!this.policy.canXxx(actor)) throw new ForbiddenError()` na primeira linha, **antes** de tocar o repository. Operação sobre registro com dono: a posse só se sabe lendo o registro, então buscar antes é permitido, desde que a checagem venha **antes de devolver ou alterar qualquer coisa**. Preferível pôr o dono na própria busca (`repo.findLiveById(actor.id, id)`, como `TeammateService` e `LlmCredentialService`), com o acesso de admin em método próprio, chamado só depois da checagem de admin (dono, chat, 21/11).
- [ ] **Erros tipados de `lib/errors`** (`ForbiddenError`, `NotFoundError`, `ValidationError`, `UnauthorizedError`, `ServiceError`) — nunca `res.status(500)` manual no service, nunca `throw new Error('...')` cru.
- [ ] **Cross-tenant = `NotFoundError`, NÃO `ForbiddenError`** (recurso de outro usuário deve parecer inexistente — previne enumeration attack). Exceção aceita (dono, chat, 21/11: "Fica o 403"): `DocumentService` (editar e apagar), `DynamicTableService` (tudo que passa por `getTableById`) e `ChatInstanceService` respondem `ForbiddenError` e assim ficam. Código novo segue o `NotFoundError`. Inegociável nos dois casos: nada do outro dono é devolvido nem alterado.
- [ ] **Soft-delete universal.** Todo `findMany`/`findFirst` filtra `where: { …, deletedAt: null }`. Delete = `update({ data: { deletedAt: new Date() } })`. **Nunca** `prisma.<model>.delete()`.
- [ ] **`findAll` usa `prisma.$transaction([findMany, count])`** — não duas queries sequenciais.
- [ ] **Validação Zod no controller** antes de qualquer lógica: `const parse = Schema.safeParse(req.body); if (!parse.success) return res.status(400).json({ success:false, error: parse.error.flatten() })`.
- [ ] **Actor:** `getUserContextFromRequest(req)` no controller; services aceitam `actor: IUser | null` (importar `IUser` de `features/users/public/user.types`, **NÃO** de `@prisma/client` nem de `users/models/` direto; o enum `Role` sai pelo mesmo arquivo).
- [ ] **Tipos Prisma importam de `'generated/prisma'`, NUNCA `@prisma/client`** (output path customizado).
- [ ] **Resposta padrão:** `{ success: true, data }` (200) ou `.status(201)` em criação. Erro via `handleApiError(error, res)`.
- [ ] **Registro de rota = 2 toques** (auth é **deny-by-default**: toda rota sob `/api/*` já nasce exigindo JWT — montar não concede acesso; esquecer registro falha **fechado** em 401, nunca aberto):
  1. mount em `server/src/routes/index.ts` (`app.use('/api/<resource>', router)`)
  2. bloco `@openapi` em arquivo coberto pelos globs `apis` de `server/scripts/generate-openapi.js` (`src/controllers/**`, `src/routes/**`, `src/features/**/dtos/*.ts` — `docs/<feature>.paths.ts` é só um deles). **Um arquivo por feature** (dono, 2026-10-16): `/api/<A>/…` →
     `src/routes/docs/<A>.paths.ts`; `/api/accounting/<B>/…` → `src/routes/docs/accounting.<B>.paths.ts` — nunca
     um arquivo central de paths. **O `BASELINE`** do `openapi-paths.test.ts` **está congelado** — ninguém
     sobe: o drop silencioso de path com rota já reprova no `route-spec-wiring`. Gate real: `server/src/__tests__/route-spec-wiring.test.ts` (rota Express sem path na spec falha; baseline `KNOWN_UNDOCUMENTED` só encolhe) + `openapi-paths.test.ts` (piso de contagem contra o drop silencioso do swagger-jsdoc)
  - **NÃO edite `middleware/auth.ts` para proteger rota** — o array `protectedApiPaths` não existe mais. Rota **pública** é exceção explícita: regra `{ path, method, match }` no array `publicApiRoutes` do próprio `server/src/middleware/auth.ts` (matching espelha o Express: case-insensitive, whole-segment, SEM percent-decode, HEAD→GET).
- [ ] **Exclusão de campos sensíveis** (password etc.) via `select` explícito em queries públicas.
- [ ] **Domínios DynamicTable (leads/ERP/CRM):** service orquestra `DynamicTableService` (não Repository/Policy próprios); resolve tabelas por `internalName` (preset key), nunca por índice `[0]`; outra feature lê tabela e linha pelo `DynamicTableReader` (`dynamicTables/public/`), que guarda a posse, nunca pelo `IDynamicTableRepository`; o `DynamicTableService` já força `canManageData` em toda escrita.
- [ ] **Money:** acumular com `addMoney()` (nunca `+=` — float drift); excluir negativos e status configurados; `previousValue = count>0 ? total/count : undefined` (**undefined quando sem dados, nunca 0**). Single-pass: iterar `rows` uma vez só.
- [ ] **Escritas via agente de chat** retornam `{ status: 'PROPOSED', proposalId }` — nunca escrevem direto no banco.

### 2.1 DynamicTable vs Módulos ERP first-class Prisma — fronteira inviolável

> **Esta seção é gate obrigatório antes de qualquer decisão de onde um novo módulo ou integração vai viver.**

#### O que é DynamicTable

DynamicTable é um **motor de tabelas definidas pelo usuário em tempo de execução.** O operador do negócio cria uma tabela, define campos, e usa. O dado mora em `DynamicTableData.data: Json`. Presets (Vendas, Agendamentos, Produtos…) são tabelas DynamicTable pré-configuradas — o motor por baixo é o mesmo. Plugins (`SalesPlugin`, `AppointmentsPlugin`…) adicionam lógica de domínio *sobre* esses dados dinâmicos.

**DynamicTable serve para:** CRM, formulários configuráveis pelo usuário, fluxos que o operador adapta sem código.

#### O que é um módulo ERP first-class Prisma

Um módulo first-class Prisma tem **tabelas definidas pelo desenvolvedor com invariantes que o banco deve garantir.** O usuário não configura o esquema — ele opera dentro do módulo. Contabilidade (`Account`, `JournalEntry`, `Posting`) é o módulo canônico: `Σdébito = Σcrédito` exige inteiros reais, `@@unique` real, índice por conta/período e evidência de adulteração independente do caminho de escrita. Em `data: Json` nada disso vem do banco: o motor DynamicTable **consegue** reimplementar quase tudo no serviço (guards, gate in-tx + lock, deleteConstraints), mas sem constraint nem índice de expressão, e com `isSystem` passando pelos guards — é custo de reimplementação sem invariante novo, não impossibilidade (re-leitura do motor 2026-09-21).

**Módulos first-class servem para:** Contabilidade, Folha de Pagamento, Fiscal/NF-e, RH, qualquer domínio com invariantes financeiros/legais/regulatórios.

#### Teste de decisão (obrigatório antes de modelar qualquer novo módulo)

| Pergunta | Sim → |
|---|---|
| O usuário desenha o esquema (catálogo, agenda, venda, pipeline, formulários, campos próprios)? | **DynamicTable** — tese de produto ("segundo banco por usuário"); sem exceção dentro desse conjunto |
| A lei desenha o esquema igual para todos **e** a escrita precisa de atomicidade multi-tabela com gate na tx, agregação em volume, imutabilidade por construção ou regra legal tipada? | **Prisma first-class** — razão, períodos, numeração, apuração, SPED, documento fiscal, cadeia de auditoria |

**"Consistência obrigatória" sozinha não decide** — o motor deve entregar consistência (G1–G5 em
`docs/adr/ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md` §3). Em caso de dúvida entre os
dois critérios: **DynamicTable**, com a ponte `postEntry(sourceType, sourceId)` para o que o razão precisar
registrar (decisão do dono 2026-10-14; substitui o antigo "em caso de dúvida, Prisma"). A faixa
operacional-financeira (AP/AR, contraparte, estoque) está em Prisma hoje e é candidata declarada a voltar
para DynamicTable quando G1–G5 existirem (ADR §2.2) — nunca durante incremento de outro assunto.

#### ANTI-PADRÕES PROIBIDOS — gate reprovado se qualquer um aparecer

> Cada regra tem **ID estável** (`AC-2.1-Bn`), referenciado pelos `governance.md` das skills e verificado pelo `skill-audit governance-check`. Não renumere IDs existentes — são chave de enforcement.

- [ ] **[AC-2.1-B1] NUNCA injete um serviço Prisma first-class (`PostingService`, `PayrollService`, etc.) dentro de `DynamicTableService`, `RuleContext` ou qualquer `RulePlugin`.** Integração entre os dois mundos não acontece dentro do motor DynamicTable.
- [ ] **[AC-2.1-B2] NUNCA modele uma entidade financeira, legal ou regulatória como linha de DynamicTable.** `JournalEntry`, `Posting`, `PayrollEntry`, `FiscalDocument` são Prisma first-class — ponto final.
- [ ] **[AC-2.1-B3] NUNCA use preset DynamicTable como camada de persistência de módulo ERP.** O preset é UI/entrada; o dado autoritativo fica nas tabelas Prisma do módulo.
- [ ] **[AC-2.1-B4] NUNCA modifique `DynamicTableService.ts` para acomodar integração cross-módulo.** Se você está editando `DynamicTableService` para conectar dois domínios, o design está errado — pare e redesenhe.
- [ ] **[AC-2.1-B5] NUNCA confie em `unique`/`compositeUnique` de preset para idempotência financeira.** É SQL `json_extract` (`countByFieldValue`/`countByCompositeFieldValues`) em `validateAdvancedRules` — preflight e re-checagem **dentro** da tx sob `withTableWriteLock` (GAP-MAP 7, 2026-09-23): fecha a corrida de UM processo Node, não é constraint de banco. Idempotência real = `@@unique` no model Prisma do módulo.

#### Onde a integração entre DynamicTable e módulos Prisma deve acontecer

A integração (ex.: "venda finalizada → lançamento contábil") sobe ao **nível de aplicação** — controller, route handler, ou serviço de integração dedicado — nunca dentro do motor DynamicTable. O módulo Prisma first-class expõe sua própria API/rota; quem orquestra decide quando chamá-la.

**O que o B1/B4 NÃO proíbe — capacidade genérica do motor chamada de fora** (dono, questionário, 2026-10-16,
F-DT-3 → (b); análise em `docs/accounting/DT-SERVICE-I11-I7-REVISAO-brief.md`). Acrescentar a `DynamicTableService`
um método que serve a **qualquer** tabela de usuário é permitido quando as quatro condições valem: (1) o método não
conhece o módulo consumidor (sem nome de preset, de tabela ou de domínio no corpo); (2) não importa nem recebe serviço,
repositório ou model Prisma first-class; (3) passa pela policy do motor (`getTableById`/`canView`, ou
`canManageData` para escrita) como os métodos existentes; (4) o acesso a dado fica no repositório do motor (os dois:
`DynamicTableRepository`, classe única — o tx-bound é `withTransaction(tx)` da mesma classe, 2026-10-19). Quem consome, por exemplo o agente de chat,
**chama o motor**. O motor nunca chama o consumidor. Precedente: `searchTableData` (BE-INCR-CHAT-AGENT, I11 PR-2,
#731). Se o método só faz sentido para um consumidor, ou precisa de dado de módulo Prisma para decidir, ele é
integração e cai no B4.

---

### 2.2 Limites da plataforma DynamicTable (caminho de dinheiro / unicidade / hierarquia)

Toda linha de DynamicTable mora em `DynamicTableData.data Json` sobre **SQLite**. Isso impõe quatro limites que **nenhuma skill remove** — assumir o contrário foi o que furou o primeiro plano do módulo de Contabilidade. Respeite-os ou o gate reprova:

- [ ] **[AC-2.2-1] Dinheiro = inteiro em centavos** (`numberFormat:'integer'`), nunca decimal/float. Não existe tipo Decimal; `number` é IEEE-754 e `0.1+0.2` deriva. Invariantes monetários (ex.: `Σdébito=Σcrédito` de um razão) são **igualdade inteira exata, sem epsilon**. (A linha "Money/`addMoney()`" da §2 continua valendo para somatórios de **exibição**; centavos é para **armazenamento** e para qualquer **invariante de fechamento**.)
- [ ] **[AC-2.2-2] `unique`/`compositeUnique` de preset NÃO é constraint de banco.** É SQL `json_extract` em `validateAdvancedRules` (`countByFieldValue`; `compositeUnique` = `countByCompositeFieldValues`, contagem indexada desde 2026-10-19 — o full scan foi removido), executado como preflight **e** re-checado **dentro** de `writeCreate`/`writeUpdate` com o repo tx-bound, sob `runSerializedIfNoOverlap` → `withTableWriteLock(table.id)` (upgrade (b) feito em 2026-09-23, GAP-MAP 7). O teto que sobra: a trava é in-process (UM processo Node por arquivo SQLite — `atalho:` no `DynamicTableService`) e não há índice nem constraint no banco. Para idempotência (ex.: `unique(sourceType,sourceId)`), use `compositeUnique` + check no service e **nomeie o teto** com um comentário `atalho:`. Upgrade com garantia de banco: promover a model Prisma com `@@unique` real — que **porém** perde o path de lentes schema-driven (`@@PRESET_TABLE_KEY::`), trade-off, não grátis.
- [ ] **[AC-2.2-3] Sem self-relation provada.** Nenhum preset aponta uma `relation` para a **própria** tabela; a resolução self-`@@PRESET_TABLE_KEY` é não-testada e não há componente de árvore no frontend (`GenericTable` é plano). Modele hierarquia por **chave codificada** (`1.1.2` → pai = prefixo do code), não por `parentId` auto-relacional; renderize com `GenericTabbedView` plano indentado pela profundidade do code. Relations **cross-table** (por id) continuam normais/provadas.
- [ ] **[AC-2.2-4] Soft-delete cobre só `immutableAfter` scope `'all'`.** Desde #390/#409 (GAP-MAP 8, 2026-09-26/28) `deleteTableData` e `deleteTableDataBatch` recusam linha (e filha CASCADE) com regra `immutableAfter` **scope `'all'`** satisfeita. Regras de **lista de campos** e `lifecycle` seguem rodando só em `updateTableData`; `isSystem` pula os guards do update. Tornar um registro terminal de fato imutável = regra scope `'all'` no preset **mais** guarda de status no serviço para o caminho `isSystem` (ou `deleteConstraints` RESTRICT no pai). *(Redação anterior, "soft-delete ignora `immutableAfter`/`lifecycle`", ficou desatualizada após #390; emendada 2026-10-14.)*

> Evidência de grafo (2026-06-22, corrigida por leitura do motor em 2026-09-21 e emendada 2026-10-19): money em `data Json`/SQLite sem Decimal; `unique`/`compositeUnique` enforced via `countByFieldValue`/`countByCompositeFieldValues` (SQL `json_extract`) em `validateAdvancedRules`, preflight **e** in-tx + lock (desde 2026-09-23 — antes só `noOverlap` tinha gate in-tx); `isSystem` dribla os 3 guards e o `noOverlap` (doc §8); zero preset com self-relation; `deleteTableData` consulta `immutableAfter` scope `'all'` dentro da tx do delete (desde #390; in-tx desde 2026-10-19), nunca `lifecycle`. Detalhe na memória `dynamictable-money-and-uniqueness-limits`.

### 2.3 Orquestração razão + subrazão — teto de atomicidade (decisão 2026-09-21, `docs/adr/ADR-DOMAIN-MOTOR-rejected.md`)

`PostingService.postEntry` abre `runTransaction` **raiz própria** e não aceita `tx` de fora (`PostingService.ts:286/:323`; `ADR-INCR-FIXED-ASSETS.md` §1). Logo todo service Prisma first-class que posta no razão **e** muda um subrazão (AP/AR/estoque/imobilizado/banco) faz **dois commits**. Isso é decisão, não descuido — e é o que um "motor de domínio" genérico (DAG + fila + plugins + AuditLog central) tentou substituir e foi **rejeitado** (master map §4). O padrão se declara no arquivo e se prova por teste; não se abstrai em engine.

- [ ] **[AC-2.3-1] Dois commits + reconcile é o padrão.** Commit 1 = `postEntry` (idempotente por `sourceType/sourceId` no `@@unique`; gate de período **dentro** da tx). Commit 2 = CAS no subrazão em `runTransaction` separado, com `tx` propagado ao repo (`server/CLAUDE.md` gate 5). Convergência = read-first idempotente + `reconcile*()` re-drivável. **Proibido:** tentar "mesma tx"; compensar com `try/catch` + delete; gate autoritativo fora da tx. Precedentes: AP `PayableService.ts:50-54`, estoque `InventoryService.ts:67-71` (precedente do padrão; fora do gate `[AC-2.3-2]` porque quem chama `postEntry` ali é o mapper), C11 `AccountingReviewService.ts:76-80`, C8 `DepreciationService.ts:44-50`.
- [ ] **[AC-2.3-2] Cabeçalho `atomicUntil` obrigatório** em todo service que satisfaz o predicado mecânico "chama `.postEntry(` fora do `PostingService`" — **com ou sem** subrazão: quem só posta (ex.: `ExerciseClosingService`) também declara, com `commit 2 — nenhum` (exclui `PostingService`, que É o commit 1, e as bridges do lado DynamicTable no controller — `crmController.ts:92-107` — que já anotam "post-commit best-effort + reconcile"). É o **primeiro JSDoc do arquivo**, com 5 linhas fixas, no vocabulário do `[SEL-004]` (evento, bridge, idempotência, reconcile). Cada linha aponta o teste que a prova; linha sem teste escreve `teste: [sem teste — GAP-MAP]`, nunca omite. Os 3 testes: (i) gate falha dentro da tx → nada persiste; (ii) commit 2 falha → razão intacto e o reconcile converge; (iii) reconcile 2× = idempotente, **asserindo a segunda chamada** (classe `comentario-de-teste-afirma-o-que-nao-assere`). Template (copiar literal, preencher `<…>`):

  ```ts
  /**
   * <NomeService> — <módulo>. FIRST-CLASS PRISMA.
   *
   * atomicUntil: postEntry
   *   commit 1 — razão: postEntry(sourceType='<x>', sourceId=<id>); gate de período dentro da tx
   *              teste: <arquivo> › "<caso>"
   *   commit 2 — subrazão: CAS <STATUS_A → STATUS_B> + <campo>EntryId, runTransaction próprio
   *              teste: <arquivo> › "<caso>"
   *   reconcile — <reconcileFn>(): read-first, idempotente; fecha "commit 1 ok, commit 2 falhou"
   *              teste: <arquivo> › "<caso — assere a 2ª chamada>"
   *   fora da tx — <nada | emissão fiscal via porta X10b | notificação best-effort>
   */
  ```
  Service de commit único (ex.: fechamento de exercício) está **dentro** do predicado e escreve `commit 2 — nenhum` e `reconcile — n/a (postEntry idempotente por sourceId)`.
- [ ] **[AC-2.3-3] Sem motor.** Não existe engine de workflow/mutação neste repo. A primitiva `commitThenReconcile(...)` **só nasce de incidente** da classe reconcile (ADR-DOMAIN-MOTOR §3, extensão do gatilho (b) do `ADR-RC-SUBLEDGER-AP-AR-reuse-sanction.md`), migrando só o serviço quebrado; não entra em fila. Motor genérico = decisão rejeitada; reabrir exige ADR citando um dos 4 gatilhos.

> Evidência (2026-09-21, leitura direta): 56 services contábeis, 18 com padrão reconcile em prosa livre, 5 orquestrando razão + outro domínio, **8 chamam `.postEntry(` fora do `PostingService` e nenhum tem cabeçalho** (`grep -rlE "\.postEntry\(" server/src/features/*/services --include=*.ts | grep -v -e __tests__ -e PostingService`); 0 ocorrências de "2 commits"/"reconcile" neste contrato antes desta §. Gate executável: `server/src/features/accounting/__tests__/atomicUntil.boundary.test.ts` (entrou no PR-B, #459, 2026-10-01).

### 2.4 Observabilidade (decisão 2026-10-23, `docs/adr/ADR-OBSERVABILIDADE.md`)

A política mora no ADR (regras OBS-R1..R14, catálogo de eventos, `LogEntrySchema`); aqui fica só o checklist do que
toda geração backend cumpre. Em dúvida, o ADR prevalece.

- [ ] **[OBS-R1] Só pelo logger.** Produção não chama `console.*` (exceções fechadas: `jobs/*Cli.ts`, `scripts/**`,
  `config/env.ts`, `lib/logger.ts`, testes). Gate: `no-console` no ESLint do server.
- [ ] **[OBS-R2] Assinatura.** `logger.<nível>(mensagem, contexto)`: mensagem em string literal, sem interpolar dado;
  o dado vai no contexto; erro sempre como `{ error }`, nunca como segundo argumento solto.
- [ ] **[OBS-R4] Nível pelo significado.** `error` = defeito que pede ação (5xx, falha de job/processo, integração
  falhou depois das tentativas); `warn` = degradação ou sinal de segurança (401/403, job lento/parcial, alerta que
  não saiu); `info` = operação normal (demais 4xx); `debug` = só dev.
- [ ] **[OBS-R5] Registrar uma vez, na borda.** Registra quem trata ou converte o erro (`handleApiError`, o `catch`
  do `runOnce` do job, o `catch` que decide seguir). Service que só relança **não** registra. Vale para código novo.
- [ ] **[OBS-R6] Chaves redigidas.** Chave nova de segredo ou dado pessoal entra na lista de redação do `logger.ts`
  **na mesma mudança** que a introduz. Nunca ao log: corpo de requisição/resposta, query string, XML fiscal,
  certificado, mensagem crua de JWT, valor de campo de DynamicTable (OBS-R7).
- [ ] **[OBS-R8] Nenhum `catch` silencioso.** Todo `catch`/`.catch` que não relança registra em `warn`+ com
  `{ error }`, ou leva supressão justificada no ledger de dívida (`docs/architecture/lint-layer-gate.md`).
- [ ] **[OBS-R9] Portão emite evento do catálogo.** Linha de portão (HTTP, erro de API, auth, processo, job,
  integração, alerta) usa `logger.event(nível, evento, mensagem, contexto)` com nome de `LOG_EVENTS`
  (`server/src/lib/logEvents.ts`). Evento novo entra no catálogo na mesma mudança.
- [ ] **[OBS-R10] `fetch` de saída passa por `lib/outboundHttp.ts`** (registra `integration.call`/`integration.failed`,
  nunca o payload). O webhook de alerta fica fora.
- [ ] **[OBS-R11] Falha de job alerta.** Scheduler novo injeta `alert` com padrão `sendAlertWebhook`, dispara
  `job_failed` no `catch` do `runOnce` e tem teste de falha; a fonte nova entra em `AlertPayload.source` na mesma
  mudança.

---

## 3. Arquitetura frontend (cross-cutting)

- [ ] **Pages Router + auth guard.** `withAuth` HOC ou `useAuth()` + redirect. Toda página com `getServerSideProps` incluindo `await serverSideTranslations(locale ?? 'en', [...namespaces])`.
- [ ] **Service layer.** Hooks chamam `lib/services/*.service.ts` (que usa `apiClient`), **nunca** `fetch`/`apiClient` direto no componente/hook/página. Tipos de retorno explícitos; tipos locais (não importar tipos do backend); zero `any` em retornos.
- [ ] **Hook entre a tela e o serviço** (dono, 01/12/2026: "Regra estrita, em etapas"). Quem importa `lib/services/**`:
  - **Pode:** hook, isto é, arquivo `use<Nome>.ts(x)` em `features/<x>/**` fora de pasta `components/` ou em `lib/**`; carregador de servidor (`features/<módulo>/ssr/<nome>.ssr.ts`, abaixo); provedor de contexto (`lib/context/<Nome>Context.tsx`, abaixo); o próprio `lib/services/**`; arquivo de teste.
  - **Não pode:** todo arquivo de `my-app/pages/**`, de `my-app/features/**` e de `my-app/lib/**` fora de `lib/services` que não seja hook, carregador de servidor nem provedor de contexto: página, View, componente, auxiliar de dados da feature (`lib/`, `services/`, `utils/`) e módulo comum de `lib/`. A página e a View recebem do hook o estado (`data`, `loading`, `error`) e as ações; não chamam o serviço. O auxiliar vira hook ou função pura que recebe o dado. O módulo comum de `lib/` vira hook, ou a função dele passa para dentro de `lib/services`.
  - `getServerSideProps` não importa serviço. Na regra geral fica só com `serverSideTranslations`; a tela busca o dado por hook, depois de montar.
  - **Carregador de servidor** (emenda de 02/12/2026; dono, chat: "Emendar o Contrato" para a direção e "Ratifico as quatro" para a forma, que é o F-VH-8 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`). É o segundo chamador permitido de `lib/services/**`, para o caso em que a decisão tem de sair do servidor antes da primeira pintura: redirecionar, validar a sessão, devolver estado de erro. O `getServerSideProps` chama o carregador; o carregador chama o serviço.
    - **Pasta e nome:** `my-app/features/<módulo>/ssr/<nome>.ssr.ts`. Valem os dois juntos: com o sufixo fora da pasta, ou na pasta sem o sufixo, o arquivo é auxiliar e cai no "Não pode".
    - **Quem importa:** só `my-app/pages/**`, outro carregador e arquivo de teste. Hook, View, componente e `lib/` não importam. `import type` é livre.
    - **O que recebe:** o `req` do `GetServerSidePropsContext`, nunca um valor que a tela tenha no navegador. Sem `req` não há como chamar; é isso que mantém o carregador fora do cliente.
    - **O que devolve:** dado ou desfecho (por exemplo "sem sessão", "erro 500", "sem tabelas"). Redirecionar, apagar cookie e montar `props` continuam no `getServerSideProps` da página.
    - **Não é atalho** para buscar no servidor o que a tela pode buscar depois de montar: isso vai por hook.
    - Gate: a `U10` isenta o carregador pelo caminho; a `U11-ssr-loader-so-da-pagina` cobra quem o importa. O gate não vê se a chamada está dentro do `getServerSideProps`, nem se a decisão precisava mesmo ser no servidor: os dois ficam com a revisão (1 página nessa situação em 02/12/2026: `pages/dashboard/index.tsx`).
  - **Provedor de contexto** (emenda de 02/12/2026; dono, chat: "Ratifico as quatro", que é o F-VH-9 de `docs/architecture/FE-VIEW-VIA-HOOK-brief.md`). Em `my-app/lib/**` fora de `lib/services`, só hook e `lib/context/<Nome>Context.tsx` importam serviço. Valem a pasta e o sufixo juntos: `lib/context/x.ts`, `lib/<Nome>Context.tsx` e arquivo em subpasta de `lib/context/` são módulo comum e caem no "Não pode". A tela consome o contexto pelo hook que o arquivo exporta.
  - `import type` de `lib/services` é livre (também na forma `import { type X }`); a regra olha chamada, não tipo.
  - `components/**` compartilhado tem regra própria (`U8`, `ADR-MODULE-BOUNDARIES`).
  - Gate: `U10-view-via-hook` no `npm run check:arch` do `my-app`. O que já violava em 01/12/2026 (em `lib/`, em 02/12/2026) está no baseline, que só encolhe (o CI compara a contagem da `U10` com a da base do PR): arquivo novo nasce conforme, e arquivo movido ou renomeado conta como novo. O gate reconhece o hook pelo nome do arquivo, em qualquer pasta: um `use<Nome>.ts(x)` dentro de `components/` ou de `pages/` passa no gate e continua fora da regra (0 casos em 01/12/2026). O provedor de contexto ele reconhece pelo caminho: função comum exportada de um `<Nome>Context.tsx` que chame serviço passa no gate e continua fora da regra (em 02/12/2026, 5 arquivos casam com o caminho e 1 importa serviço).
- [ ] **Reuse canônicos** (ver §0): tabela → `GenericTable`; paginação → `StandardPagination`; detalhe → `Modal`; analytics → `AnalyticsDashboard`/`ChartRenderer`/`DashboardKpiCard`. Não recrie.
- [ ] **Detalhe/edição de registro = MODAL, não rota.** O padrão dominante é modal (`Modal.tsx` + estado local na view). Reserve `pages/<x>/[id].tsx` só para páginas genuinamente standalone/deep-linkáveis — nunca para "ver um registro da lista".
- [ ] **Paginação ao ler DynamicTable.** `GET /dynamic-tables/:id/data` retorna **máx. 50 por padrão** (cap 200). Hooks que alimentam KPIs/listas/boards buscam **todas as páginas** (fetch-all iterando `page` até `totalPages`, `limit=200`). Referência: `features/crm/lib/crmFetch.ts` (`fetchAllRows`). Sem isso, a view trunca silenciosamente em 50. Sempre validar com **>50 registros**.
- [ ] **`useMemo([deps])` em todo dado derivado** no corpo de render/hook (`filter`/`sort`/`group`/`find`/`reduce`/lookups/agregações). Sem isso recalcula a cada render (inclusive em context updates não relacionados), O(n)/O(n log n).
- [ ] **Container consistente entre telas irmãs.** Use o container full-height do shell (`flex h-full … flex-col`, scroll interno). **Não** fixe `max-w-*` divergentes por página (telas "mudam de tamanho" ao navegar — defeito do CRM).
- [ ] **Dynamic imports** para componentes pesados (`dynamic(() => import(...), { ssr: false })`); manter libs pesadas (FullCalendar/recharts/dnd-kit/grid-layout) fora do `_app`.
- [ ] **SSR-safe.** Sem `localStorage`/`document` no SSR sem `typeof window !== 'undefined'`. Sem `getStaticProps`.
- [ ] **Views agrupadas (Kanban/board)** filtram colunas pelo **registro-pai ativo** (etapas DO pipeline selecionado), nunca todas as etapas da tabela-pai (gera colunas duplicadas/vazias). Default = pai com mais filhos + seletor. Validar com **>1 pai**.
- [ ] **Resolver DynamicTables por `internalName`**, nunca por posição `[0]` (a ordem da API varia).
- [ ] **i18n:** strings em `public/locales/{en,pt}/<namespace>.json`; nada hardcoded em UI nova.

---

## 4. Design system (qualidade visual — cross-cutting)

Detalhe completo em `frontend-design-system/SKILL.md`. Regras-gate:

- [ ] **`neutral-*`, NUNCA `zinc-*`** para superfícies dark (`grep -rn "zinc-" <pasta>` deve retornar **nada**). Borda dark padrão = `dark:border-neutral-800`.
- [ ] **Cards = `rounded-2xl`/`3xl`** (não `rounded-xl`). Inputs/botões/filtros = `rounded-xl`/`lg` (corretos — não confundir). Wrappers de libs e containers de lista/timeline **também são cards**.
- [ ] **Dark mode em toda classe de cor** (`dark:` sempre presente).
- [ ] **Tipografia:** `font-semibold` = corpo; `font-black` = ênfase (títulos/valores KPI/labels uppercase). Labels de seção/KPI = `text-[10px] font-black uppercase tracking-widest`.
- [ ] **Badges** = `color/10` (fundo) + `color/20` (borda) + `color-600` (texto), não sólidos.
- [ ] **Paleta:** acento blue, positivo emerald, negativo rose, warning amber. Não inventar cores.

---

## 5. Testes (cross-cutting)

- [ ] **`beforeEach(() => jest.clearAllMocks())`** sempre.
- [ ] **Floats monetários com `toBeCloseTo(value, 2)`** — nunca `toBe`/`toEqual`.
- [ ] **`referenceDate` fixo** (data hardcoded) — nunca `new Date()` sem âncora.
- [ ] **Cross-tenant testa `NotFoundError`** (não `ForbiddenError`; nas três exceções do §2, `ForbiddenError`) **e** que nada foi devolvido nem escrito.
- [ ] **Factory `buildService(overrides?)`** em testes de service.
- [ ] **KPI processor:** suíte de Empty Safety (rows vazios → 0, nunca `NaN`).

---

## 6. Hierarquia de verificação

`tsc < build/SSR (200) < hidratação (use PROD) < interatividade`. Cada nível esconde defeitos do anterior.

- [ ] Para telas atrás de `withAuth`, verifique contra **build de produção** (`next build && next start`) — o `next dev` tem hidratação não-determinística e pode travar no gate "Authenticating…".
- [ ] Prove cor/raio/conteúdo por **estilos computados** (`preview_inspect`/`preview_snapshot`), não por screenshot: superfície on-brand = `rgb(23,23,23)` (neutral-900); `zinc-900` = `rgb(24,24,27)` = off-brand.
- [ ] Backend: rodar os testes da feature (`npx jest features/<x>`) além do `tsc`.

---

## Anti-omissão — checklist de fechamento

Antes de declarar qualquer geração "pronta", confirme que **nenhum** item aplicável acima ficou sem resposta. Se a skill que você executou não menciona um ponto deste contrato que se aplica à sua camada, **o contrato prevalece** — implemente-o mesmo assim. Omissão na skill nunca é desculpa para omissão no código.

- [ ] log/alerta conforme §2.4.
