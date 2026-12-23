# BRIEF — BE-INCR-CRM-SALES-STRATEGY — estratégia de vendas selecionável no CRM

> **Retrato de 24/10/2026.** Este brief é o levantamento daquela data; executar qualquer parte exige autorização própria do dono.

DoR: dispensado — documental — PR só de texto que leva o retrato à main; os critérios de aceite e o fora de escopo entram no planejamento antes de qualquer execução.

> Produzido em sessão de planejamento, 2026-10-24, sob a autorização do dono no chat:
> **"Autorizo: sessao-planejamento para o BRIEF de estratégia de vendas selecionável no CRM (só BRIEF, sem
> código)."** — dada logo depois da pergunta original *"Pensando em arquitetura do crm se vc for pesquisar
> sobre insight sales, temos que ter como escolher entre qualquer estratégia que possa ser usada"*.
> Vive em `docs/crm/` como os BRIEFs irmãos (`BE-INCR-CRM-MODULE-COMPOSITION`, `BE-INCR-CRM-SUBMODULES`).
> **Nenhum fork se auto-ratifica.** Executar exige sinal próprio do dono (ORCH-006).
>
> **RATIFICAÇÕES 2026-10-24 (dono, via `AskUserQuestion`, mesma sessão, 3 rodadas):** F-EST-1 → **(a)** dentro
> do CRM-0 · F-EST-2 → **(a)** json no registro · F-EST-3 → **(a)** funil sem estratégia = BANT atual ·
> F-EST-4 → **(a)** por funil · F-EST-5 → **(a)** uma estratégia que mistura papéis · F-EST-6 → **(a)**
> configurável por critério, padrão `warn` · F-EST-7 → **(a)** pelo tipo da etapa · F-EST-8 → **(a)**
> catálogo em código, instanciado ao escolher · F-EST-9 → **(a)** `score` novo na oportunidade ·
> F-EST-10 → **(a)** troca permitida, recálculo no próximo write · F-EST-11 → **(a)** aceitar a leitura
> fora da tx · F-EST-12 → **(a)** os 12 modelos. **12/12 forks RATIFICADOS — o BRIEF está pronto para
> `sessao-feature`**, que segue exigindo autorização própria do dono para executar. §5 (conteúdo editorial
> dos modelos) e §6 (insumos ausentes) continuam abertos e são as primeiras checagens da execução.

## 0. Contexto fixo

- **Item:** permitir que cada funil (pipeline) do CRM use uma **estratégia de vendas** escolhida pelo
  usuário — BANT, CHAMP, ANUM, GPCT, MEDDIC/MEDDPICC, SPIN, SPICED, Challenger, Insight Selling, Sandler,
  Solution Selling ou uma própria —, em vez do BANT fixo de hoje.
- **Autorização:** a frase acima (chat, 2026-10-24). Cobre **escrever este BRIEF**; não cobre código.
  **Divergência de roteamento registrada:** não há nota de nó em `docs/plano/nos/` para este item, e o
  vizinho mais próximo no destino é outro (`destino/06-…` §CRM: *"PROPOSTO Score de lead preditivo (hoje
  BANT por regra)"*). A autorização do dono é explícita para o BRIEF; a criação do nó fica como fold
  posterior (ver §7, pendência 2 do template).
- **Insumos existentes (fatos consumados, lidos no código nesta sessão sobre `origin/main` = `9bd3566a`):**
  - **BANT é fixo no lead.** `LeadsModule.ts:62-76` declara `bantBudget`/`bantAuthority`/`bantNeed`
    (`Low|Medium|High`), `bantTiming` (`Urgent|Short|Medium|Long`) e `score` (inteiro 0–100).
    `LeadsPlugin.ts:43-73` (`calcScore`) pontua High/Medium/Low = 100/60/30, Urgent/Short/Medium/Long =
    100/70/40/20, peso 0,25 cada, ausente = 0; aceita `bantBudget` numérico 1/2/≥3 = 30/60/100.
    `LeadsPlugin.ts:91-99,125-133` só recalcula quando algum `bant*` vem no write; senão preserva o
    `score` anterior. `LeadsPlugin.ts:294-312` valida as opções (400).
  - **Funil já é configurável em runtime.** `leadPipelines` (por unidade, `isDefault`) e `leadStages`
    (`pipelineId`, `name`, `type ∈ init|meeting|proposal|negotiation|closed_won|closed_lost`, `order`,
    `defaultWinProbability`; únicos `(pipelineId,name)` e `(pipelineId,order)`) — `LeadPipelinesModule.ts`,
    `LeadStagesModule.ts`. O seed "Pipeline Padrão" nasce por unidade em `LeadsSeedOnUnitPlugin.ts:19-54`.
  - **Trava de transição existe e é por tipo de etapa.** `LeadsPlugin.ts:135-188` (beforeUpdate): só
    avança uma etapa por vez (volta 1 só saindo de `meeting`), `meeting` exige `nextActionAt` futuro,
    `proposal` exige valor/moeda/probabilidade.
  - **Oportunidade reusa o funil do lead** (`OpportunitiesModule.ts:8-10,61-65`) e avança por
    `CrmPipelineService.advanceOpportunity` (`CrmPipelineService.ts:338-388`), que escreve via
    `dynamicTableService.updateTableData(..., { isSystem: true })`. **Não há plugin para
    `crmOpportunities`** (`rules/plugins/` não tem nenhum que case a tabela).
  - **Plugins rodam também em write `isSystem`** — `DynamicTableService.ts:790-810`: `beforeUpdate` roda
    **fora** da tx (validação), `afterUpdate` dentro. Logo, uma trava num plugin cobre tanto o CRUD
    genérico quanto `advanceStage`/`advanceOpportunity`.
  - **Tipos de campo do motor:** `string|number|boolean|date|datetime|relation|select|textarea|json`
    (`DynamicTable.model.ts:28`).
  - **Composição do CRM por módulos** (`presets/modules/registry.ts`): `CRM-0` é **fixo**
    (`leadPipelines, leadStages, leads, leadActivities`); módulos não-fixos têm **exatamente uma tabela**
    (guarda em `moduleRegistry.test.ts`, regra do corte de `BE-INCR-CRM-SUBMODULES`). `bant*` são
    "selects livres" sem serviço leitor (BRIEF MODULE-COMPOSITION, linha 110, F-CRM-8).
  - **Consumidores do BANT hoje:** backend — `CrmSegmentationProcessors.ts:31-40` (`crmBantProcessor`),
    `CrmAnalyticsService.ts:23,75-100`, `crmReportTemplates.ts`, `routes/docs/crm.paths.ts`; frontend —
    `BantBars.tsx`, `Lead360Modal.tsx`, `CrmAnalyticsDashboard.tsx`, `useCrmAnalytics.ts`,
    `pages/crm/leads/[id].tsx`, kanban genérico. **Este incremento não quebra nenhum deles** (fork F-EST-3).
  - **Fronteira de persistência:** estratégia de venda é desenhada pelo usuário e nenhuma lei a fixa →
    **DynamicTable** (preset + plugin), não Prisma (`docs/adr/ADR-PERSISTENCE-BOUNDARY-…`). Serviço novo
    segue o molde `CrmPipelineService` (orquestra DynamicTable; não injeta serviço Prisma no motor).
- **Nós vizinhos:** consome `CRM-0` (funil) e `CRM-3` (oportunidades); é consumido por um futuro
  `FE-INCR-CRM-SALES-STRATEGY` (tela) e, opcionalmente, pelo analytics/report builder do CRM (§6).

## 1. A forma — três partes numa só estratégia

As metodologias não são do mesmo tipo; uma estratégia é **um conjunto de critérios**, e cada critério pode
ter até três papéis, combináveis:

| Papel | Campo que liga | Exemplo |
|---|---|---|
| **Pontua** | `weight > 0` | BANT Budget peso 25 |
| **Trava (ou avisa) a saída de etapa** | `requiredFromStageType` + `enforcement` | MEDDPICC Economic Buyer obrigatório a partir de `proposal` |
| **Roteiro** | `prompt` (pergunta/orientação), sem peso | SPIN "Implicação: o que acontece se nada mudar?" |

Assim "BANT para qualificar + SPIN como roteiro" é **uma** estratégia (clonada de um modelo e editada), sem
precisar de lista de estratégias por funil (fork F-EST-5).

## 2. Checklist de comportamentos (cada um testável isolado)

1. **Tabela `salesStrategies`** no preset (contrato §3.1), em `CRM-0` (fork F-EST-1).
2. **Tabela `strategyCriteria`** (contrato §3.2): `strategyId` obrigatório; único `(strategyId, key)`;
   `key` com regex `^[a-zA-Z][a-zA-Z0-9_]{0,39}$`.
3. **Campo `leadPipelines.strategyId`** (relação opcional → `salesStrategies`). **Nulo = comportamento BANT
   atual, bit a bit** (`calcScore` inalterado, mesmos gatilhos de recálculo) — fork F-EST-3.
4. **Campos de resposta** `qualification` (json) e `qualificationGaps` (json, readOnly) em `leads` e em
   `crmOpportunities`; `score` (inteiro 0–100, readOnly) passa a existir também em `crmOpportunities`
   (fork F-EST-2).
5. **Validação das respostas** (plugin, `beforeCreate`/`beforeUpdate`): para cada chave **tocada neste
   write** (diferente de `before.qualification[key]`), a chave tem de existir na estratégia do funil e se
   aplicar à entidade (`appliesTo`); o valor tem de casar com `valueType`/`options`. Chave desconhecida ou
   valor fora → **400** nomeando `qualification.<key>` (param aceito e ignorado é bug). Chaves antigas não
   tocadas passam (troca de estratégia não trava edição — F-EST-10).
6. **Pontuação genérica** (função pura `scoreQualification(criteria, answers, entity)`), regra §3.4;
   grava `score` quando o funil tem estratégia e o write toca `qualification` ou o funil/estratégia.
7. **Paridade do BANT:** o modelo `bant` (contrato §3.5) instanciado com `storageField` apontando para
   `bant*` dá **o mesmo `score` que `calcScore`** em toda combinação (4 dimensões × opções + vazio, e
   `bantBudget` numérico 1/2/3). Teste de tabela exaustivo.
8. **Trava de saída de etapa — lead:** no `beforeUpdate` de `leads` que muda `stageId`, critérios com
   `requiredFromStageType = T` são exigidos quando a etapa de destino tem `order ≥` o `order` da **primeira
   etapa do tipo T no mesmo funil**; funil sem etapa do tipo T → critério não trava. `closed_lost` nunca
   trava. `enforcement='block'` → 400 `{ 'qualification.<key>': ['Obrigatório para avançar para <etapa>'] }`.
   `enforcement='warn'` → avança, grava as chaves faltantes em `qualificationGaps` e uma atividade
   `qualification_gap` em `leadActivities` (fork F-EST-6). Roda **depois** das travas atuais de
   `LeadsPlugin.ts:135-188` e não as altera.
9. **Trava de saída de etapa — oportunidade:** plugin novo `SalesStrategyPlugin` (ou ramo do existente —
   escolha do executor, sem mudar comportamento) casando `crmOpportunities`, mesma regra do item 8; aviso
   vai só para `qualificationGaps` (`leadActivities.leadId` é obrigatório e oportunidade pode não ter lead).
   Cobre `advanceOpportunity` porque plugins rodam em `isSystem` (insumo verificado).
10. **Catálogo de modelos em código** (`server/src/features/crm/models/salesStrategyTemplates.ts`), lista
    em §3.5 (fork F-EST-8, F-EST-12). Constante tipada + Zod; guarda de teste: todo modelo passa no próprio
    schema, `key` única por modelo, soma de pesos > 0 quando há critério pontuado.
11. **`GET /api/crm/strategy-templates`** → catálogo (só leitura; sem tocar banco).
12. **`POST /api/crm/strategies/from-template`** `{ templateKey, name? }` → cria a estratégia + critérios
    numa tx (`runInTransaction` com `tx` propagado aos writes do DynamicTable); 404 se o modelo não existe;
    409/400 se o nome já existe (único da aplicação, `(userId,name)`).
13. **`POST /api/crm/strategies/:id/clone`** `{ name }` → cópia editável de uma estratégia do tenant (mesma
    tx; cross-tenant → 404, padrão `advanceOpportunity`).
14. **Escolher a estratégia de um funil = CRUD genérico** em `leadPipelines.strategyId` — sem endpoint novo.
15. **Delete:** estratégia referenciada por funil → `RESTRICT` (400); critério → `CASCADE` com a estratégia.
    Soft-delete como o resto do motor.
16. **Camadas:** Route → Controller → `CrmStrategyService` → (DynamicTableService) + Factory
    `getCrmStrategyService` + DTO Zod `.strict()` para 11–13. Nada de Prisma direto; nada injetado no motor.
17. **Gates do diff no mesmo PR:** `dtoShapeSnapshot` (DTOs novos — inserir só o novo, sem reordenar),
    OpenAPI `crm.paths.ts` + guarda de path-count (+3 paths), gate de wiring (rota/preset/plugin novos
    registrados), `check:arch`, `moduleRegistry.test`/`removability.test` (CRM-0 ganha 2 tabelas),
    `tsc` + `tsconfig.test.json`. `auditCanonical`: **nenhum eventType novo previsto** — se o executor criar
    um, entra na allowlist no mesmo PR.
18. **Tenant já instalado recebe as tabelas/campos novos** pelo caminho aditivo existente
    (`PresetSyncService.syncInstalledTableFromPreset` / `installTableFromPreset`) — **sem backfill**:
    funis existentes ficam com `strategyId = null` = BANT atual (item 3).

## 3. Contratos (esboço materializável)

### 3.1 `salesStrategies` (DynamicTable, `category: 'leads'`)

```ts
fields: [
  { name: 'name', type: 'string', required: true },
  { name: 'description', type: 'textarea', required: false },
  { name: 'templateKey', type: 'string', required: false, readOnly: true }, // origem; null = criada do zero
  { name: 'isActive', type: 'boolean', defaultValue: true },
]
// único da aplicação: name por tenant
```

### 3.2 `strategyCriteria`

```ts
fields: [
  { name: 'strategyId', type: 'relation', required: true, relation: { targetTable: '@@PRESET_TABLE_KEY::salesStrategies' } },
  { name: 'key', type: 'string', required: true },
  { name: 'label', type: 'string', required: true },
  { name: 'group', type: 'string', required: false },          // "M" (MEDDPICC), "Implicação" (SPIN)…
  { name: 'prompt', type: 'textarea', required: false },       // pergunta/orientação do roteiro
  { name: 'valueType', type: 'select', required: true, options: ['select', 'scale5', 'boolean', 'text', 'number', 'date'] },
  { name: 'options', type: 'json', required: false },          // só select: OptionSchema[]
  { name: 'weight', type: 'number', defaultValue: 0 },         // 0 = não pontua
  { name: 'appliesTo', type: 'select', required: true, options: ['lead', 'opportunity', 'both'], defaultValue: 'both' },
  { name: 'requiredFromStageType', type: 'select', required: false, options: ['meeting', 'proposal', 'negotiation', 'closed_won'] },
  { name: 'enforcement', type: 'select', options: ['block', 'warn'], defaultValue: 'warn' },
  { name: 'order', type: 'number', numberFormat: 'integer', defaultValue: 0 },
  { name: 'storageField', type: 'string', required: false, readOnly: true }, // só modelo BANT: 'bantBudget'…
]
compositeUnique: [{ fields: ['strategyId', 'key'] }]
```

```ts
const OptionSchema = z.object({ value: z.string().min(1), label: z.string().min(1), points: z.number().int().min(0).max(100) }).strict();
const CriterionRowSchema = z.object({ /* espelho de 3.2 */ }).strict()
  .refine(c => c.valueType !== 'select' || (c.options?.length ?? 0) >= 2, 'select exige ≥ 2 opções')
  .refine(c => c.valueType === 'select' || c.options == null, 'options só em select');
```

### 3.3 Respostas no registro

```ts
// leads.qualification / crmOpportunities.qualification
type Qualification = Record<string /* criterion.key */, string | number | boolean | null>;
// leads.qualificationGaps / crmOpportunities.qualificationGaps (readOnly, escrito pelo plugin)
type QualificationGaps = { stageId: string; keys: string[]; at: string /* ISO */ } | null;
```
Critério com `storageField` lê/escreve o campo nomeado (ex.: `bantBudget`) em vez de `qualification[key]`.

### 3.4 Pontuação

```
pontos(c, v):  select → option(v).points ; scale5 (1..5) → (v-1)/4·100 ; boolean → v ? 100 : 0 ;
               text/number/date → preenchido ? 100 : 0 ; ausente → 0
score = round( Σ weight·pontos / Σ weight )  sobre critérios com weight > 0 e appliesTo ∈ {entidade, both}
Σ weight = 0  → score não é escrito (estratégia só de roteiro)
```

### 3.5 Catálogo inicial (`salesStrategyTemplates.ts`)

```ts
type StrategyTemplate = { key: string; name: { pt: string; en: string }; description: { pt: string; en: string };
  criteria: Array<Omit<CriterionRow, 'strategyId'>> };
```

| `key` | Critérios (resumo) | Papel dominante |
|---|---|---|
| `bant` | Budget, Authority, Need, Timing — `storageField` = `bant*`, pontos e pesos idênticos ao `calcScore` | pontua |
| `champ` | Challenges, Authority, Money, Prioritization | pontua |
| `anum` | Authority, Need, Urgency, Money | pontua |
| `gpct_ci` | Goals, Plans, Challenges, Timeline, Budget, Authority, Negative consequences, Positive implications | pontua + roteiro |
| `meddic` / `meddpicc` | Metrics, Economic buyer, Decision criteria, Decision process, (Paper process), Identify pain, Champion, (Competition) — `appliesTo: opportunity` | trava |
| `spin` | Situação, Problema, Implicação, Necessidade de solução — perguntas | roteiro |
| `spiced` | Situation, Pain, Impact, Critical event, Decision | roteiro + trava |
| `challenger` | Teach (insight levado), Tailor (por stakeholder), Take control (próximo passo/preço) | roteiro |
| `insight_selling` | Connect, Convince, Collaborate (insight apresentado, caso de valor, plano conjunto) | roteiro + trava |
| `sandler` | Pain, Budget, Decision (+ up-front contract) | trava |
| `solution_selling` | Pain, Vision, Value, Control (plano de avaliação) | roteiro + trava |

O texto exato (rótulos, perguntas, pesos fora do BANT) é **editorial** — ver §5.

### 3.6 Endpoints

```ts
// GET  /api/crm/strategy-templates             → { templates: StrategyTemplate[] }
// POST /api/crm/strategies/from-template
const FromTemplateSchema = z.object({ templateKey: z.string().min(1), name: z.string().trim().min(1).max(120).optional() }).strict();
// POST /api/crm/strategies/:id/clone
const CloneStrategySchema = z.object({ name: z.string().trim().min(1).max(120) }).strict();
// resposta das duas:  { strategy: { id, name, templateKey }, criteria: Array<{ id, key, ... }> }
```

## 4. Forks — RATIFICADOS 2026-10-24 (12/12 no caminho recomendado)

- **F-EST-1 · Casa das tabelas novas.** (a) **dentro de `CRM-0`** (fixo; aceita várias tabelas; todo CRM
  tem estratégia); (b) módulo opcional `CRM-4` de **uma** tabela, critérios como json dentro da estratégia;
  (c) dois módulos opcionais `CRM-4A` (estratégias) + `CRM-4B` (critérios). **Recomendo (a):** a
  qualificação já é de CRM-0 hoje (`bant*` mora em `leads`); (b) perde a edição de critério linha a linha
  pela tabela genérica; (c) cria dependência entre dois módulos opcionais por uma coisa só.
  **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-2 · Onde ficam as respostas.** (a) **json `qualification` no próprio registro**; (b) tabela-filha
  `qualificationAnswers` (registro × critério). **Recomendo (a):** um write só, atômico com o registro,
  validado no plugin que já roda; (b) dá histórico por resposta, mas multiplica linhas e cria relação
  cruzada lead/oportunidade. Custo de (a): json não é filtrável pela tabela genérica (analytics carrega
  as linhas de qualquer jeito). **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-3 · BANT legado.** (a) **`strategyId` nulo = BANT atual intocado; modelo `bant` mapeia `bant*`
  via `storageField`**; (b) migrar `bant*` para `qualification` e aposentar os campos (backfill + mudar FE,
  analytics e report templates no mesmo passo); (c) escrita dupla temporária. **Recomendo (a):** zero
  migração de dado, zero quebra nos 6 consumidores de FE e 4 de BE; o custo é manter `calcScore` ao lado
  do motor genérico, contido pelo teste de paridade (item 7). **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-4 · Granularidade da escolha.** (a) **por funil** (`leadPipelines.strategyId`); (b) por unidade;
  (c) uma por tenant. **Recomendo (a):** o funil já é a unidade de configuração e a oportunidade herda o
  funil. **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-5 · Mais de uma estratégia por funil.** (a) **uma**, que pode misturar papéis (clone + edição);
  (b) lista (ex.: "BANT para pontuar" + "SPIN para roteiro"). **Recomendo (a):** (b) pede regra de
  conflito (duas notas? duas travas na mesma chave?) sem ganho que (a) não dê. **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-6 · Trava de saída.** (a) **configurável por critério (`block`|`warn`), padrão `warn`**;
  (b) sempre bloqueia; (c) sempre só avisa. **Recomendo (a):** MEDDPICC/Sandler querem bloquear, SPIN e
  Challenger não; padrão `warn` não trava tenant que só trocou o modelo. **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-7 · Como o critério aponta a etapa.** (a) **pelo tipo da etapa** + "a partir da primeira etapa
  desse tipo no funil"; (b) por `stageId` (preso a um funil); (c) por `order` numérico. **Recomendo (a):**
  a estratégia serve a vários funis e o código já raciocina por tipo (`LeadsPlugin.ts:156-184`); (b)
  quebra quando a estratégia é compartilhada, (c) quebra quando o funil reordena. **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-8 · Modelos prontos.** (a) **catálogo em código + instanciar sob demanda**; (b) semear todos os
  modelos como linhas em todo tenant. **Recomendo (a):** catálogo versionado no git, tenant só tem o que
  escolheu, sem seed a reconciliar quando um modelo muda. **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-9 · Score da oportunidade.** (a) **campo `score` novo em `crmOpportunities`**, mesma regra §3.4;
  (b) oportunidade só trava/roteiriza, sem nota. **Recomendo (a):** MEDDPICC é pontuação de negócio,
  não de lead. **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-10 · Trocar a estratégia de um funil com registros abertos.** (a) **permitido; respostas ficam
  no json, `score` recalcula no próximo write do registro**; (b) proibido com registro aberto; (c)
  permitido com recálculo em lote no `afterUpdate` do funil. **Recomendo (a):** (c) faz um write de funil
  disparar N writes de lead (e atividades) num plugin; (b) engessa. Custo de (a): `score` fica defasado
  até o próximo toque — documentado na resposta do funil. **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-11 · `beforeUpdate` fora da tx.** A trava lê critérios fora da transação
  (`DynamicTableService.ts:790`). (a) **aceitar** — critério é configuração, não saldo/período; (b) repetir
  a checagem no `afterUpdate` (dentro da tx) e abortar. **Recomendo (a)**, registrado contra a memória
  "gate autoritativo dentro da tx": aqui o invariante não é autoritativo (não há efeito irreversível nem
  valor contábil). **RATIFICADO (a)** — dono, 2026-10-24, questionário.
- **F-EST-12 · Catálogo da v1.** (a) **os 12 modelos de §3.5**; (b) só BANT + MEDDPICC + SPIN +
  Insight Selling, o resto depois. **Recomendo (a):** é dado puro, custo marginal baixo, e o pedido é
  "qualquer estratégia que possa ser usada". **RATIFICADO (a)** — dono, 2026-10-24, questionário.

## 5. Pendente de validação externa

- **Conteúdo editorial dos modelos** (rótulos, perguntas de roteiro, pesos e pontos fora do BANT, e qual
  critério trava em qual etapa) vem de conhecimento geral das metodologias — **assumido, não verificado
  em fonte canônica** (RAIN Group, Gartner/CEB, MEDDICC, Sandler, Winning by Design). Não é norma legal;
  quem valida é o dono (ou quem opera vendas), antes de a `sessao-feature` congelar o catálogo.
- **"Insight Sales"**: a pesquisa achou a consultoria brasileira parceira HubSpot e o conceito *insight
  selling*, sem método proprietário com esse nome. Se o dono se referia a um material específico, ele
  entra como modelo a mais (`insight_sales`) — falta a fonte.

## 6. Insumos ausentes

- **Json no motor:** não verifiquei se a validação do `DynamicTableService` preserva um objeto json
  aninhado sem strip (memória "Zod strip mata discriminador"). A sessão de feature confirma com teste antes
  do item 5.
- **Chegada de tabela nova em módulo fixo para tenant já instalado:** o caminho aditivo existe
  (`PresetSyncService`, `installTableFromPreset`), mas não li se ele cobre **tabela nova** de `CRM-0` sem
  chamada manual de admin. Item 18 depende disso.
- **Único `name` por tenant em `salesStrategies`:** o padrão de unicidade simples por tenant do motor
  (`unique` é só da aplicação — memória DT) não foi relido aqui.

## 7. Achados fora de escopo (não planejados)

- **FE-INCR-CRM-SALES-STRATEGY:** seletor de estratégia no funil, Lead360/Opp360 renderizando critérios
  dinamicamente (substituindo `BantBars` quando `strategyId ≠ null`), editor de critérios.
- **Analytics por estratégia:** processor genérico "força por critério" ao lado do `crmBantProcessor`; e
  report builder lendo `qualification`.
- **Entrevista de onboarding com IA** escolhendo a estratégia pelo tipo de negócio.
- **Score preditivo** (`destino/06`, PROPOSTO) — vizinho, não este item.
- **Nó do plano:** criar `docs/plano/nos/<ID>.md` apontando para este BRIEF (fold; pendência 2 do
  template da sessão).
