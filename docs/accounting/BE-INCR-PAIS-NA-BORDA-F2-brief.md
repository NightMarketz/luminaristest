# BE-INCR-PAIS-NA-BORDA-F2 — primitivas de plataforma, allowlist por domínio, moeda e fuso lidos do escopo

- **Data:** 23/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F2** (`docs/adr/ADR-PAIS-NA-BORDA.md` §5) · **Prazo:** 25/12/2026 (dono, 23/12;
  era 29/01/2027). Dia de cada PR: calendário na nota do nó.
- **Autorização:** ADR Accepted em 24/11 (§5, F2) e dono, chat, 23/12/2026: *"Vamos brifar todos os que estão faltando do país na
  borda"*. Autorizou o **BRIEF**. **Código:** dono, chat, 23/12/2026, *"Executa as seis"*
  (forks do §7 ratificados no mesmo dia).
- **Base medida:** `origin/main` `b8b776199`. Graus: **V** verificado no arquivo ou por script · **I** inferido · **L** localizado por busca.

```
RESUMO PARA O DONO
O QUE MUDA:     data, dinheiro, "de quem é este dado" e a trilha de auditoria saem de dentro da contabilidade e
                passam a morar numa pasta comum, que todo módulo usa.
POR QUÊ:        1. hoje folha, pacotes e vendas dependem da contabilidade só para somar dinheiro ou ler uma data;
                2. a lista do que a auditoria pode gravar mistura num arquivo só os eventos de todos os módulos;
                3. "real" e "horário de São Paulo" estão escritos à mão em dezenas de arquivos;
                4. as fatias F5, F6, F7 e F8 precisam desta pasta comum para começar.
VALE PARA:      só o servidor. Nenhuma tela, rota, tabela ou valor muda.
COMO FICA:      antes:  folha ──► contabilidade (data, dinheiro, auditoria)
                depois: folha ──► plataforma ◄── contabilidade
CUSTO E RISCO:  6 PRs, 6 revisões. O maior risco é a trilha de auditoria recusar um evento que antes aceitava:
                um teste compara os 254 eventos antes e depois.
VOCÊ DECIDIU:   1. nome e lugar da pasta comum → features/platform;
                2. trocar o endereço em ~400 arquivos num PR mecânico só → sim.
                3. modelos e contratos podem usar portas de conta pura → sim, por critério e pelo nome.
```

## Contexto

Nó [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md). A F2 fecha `L-20261114-222614-b556` (primitivas), `L-20261115-013846-1cb6`
(allowlist) e `L-20261114-223006-d704` (literais de moeda e fuso).

## 1. Fatos medidos

1. **Os caminhos do ADR mudaram** com o renome de 27/11: `scope/` virou `accounting/models/AccountingScope.ts` e `audit/` virou
   `accounting/domain/audit/{auditCanonical,auditFreeTextMask}.ts` (V).
2. **Importadores (produção/teste, V):** `AccountingScope` 249/135 · `resolveAccountingScopeInternal` 20/128 · `dates` 107/21 ·
   `money` 47/27 · `AuditService` 74/21 · `public/accountingScope.types` 25.
3. **Dívida que some:** 29 das 268 entradas do `.dependency-cruiser-known-violations.json` são destes arquivos (`dates` 16,
   `AuditService` 9, `money` 4), todas da regra `M1` (V). A `LP1` ainda carrega 3 exceções da F2 no `pathNot` (V).
4. **`AuditService` não sai sozinho** (V, `AuditService.ts:45-50`): recebe `IPostingRepository` (só para `runTransaction`),
   `ICounterpartyRepository` (nomes para a máscara de texto livre, na mesma `tx`) e `IAccountingPolicy` (`canRead`).
5. **`AccountingScope` importa `tenantAccess/public/tenantAccess.types`** (`Capability`, `TenantAccess`) (V).
6. **Allowlist:** 254 tipos de evento num objeto só; evento desconhecido lança. O hash usa o `payloadCanonical` já gravado, então
   mudar a lista de lugar não altera hash antigo (V). O teste de classe `auditAllowlistCoverage` varre só a contabilidade (V).
7. **Literais:** `'BRL'` em 68 linhas de 29 arquivos; `'America/Sao_Paulo'` em 22 linhas de 20 (V). Seis pontos montam o escopo à mão:
   `PscProviderService:20`, `LegalParameterService:32`, `Teammate.model:32`, `tenantAudit:34`, `lib/factory.ts:521`,
   `seedAccountingFixtureCli` (V).
8. **Gate que sumiria em silêncio:** `node scripts/classe-risco.mjs arquivos server/src/features/platform/services/AuditService.ts`
   responde **verde** (V). Hoje o mesmo arquivo é vermelho por estar em `features/accounting/**`. Sem a linha nova, a trilha de
   auditoria e o dinheiro perderiam o revisor obrigatório.

## 2. Checklist

### PR-F2-1 — a pasta comum nasce com `dates` e `money`
1. `features/platform/models/{dates,money}.ts` por `git mv`, com porta em `platform/public/{dates,money}.ts`.
2. Os caminhos antigos viram reexportação de uma linha, marcada `// F2: sai no PR-F2-5`.
3. Regra nova `PL1`: `features/platform/`, fora de `paises/`, não importa outra feature. `platform/paises/<cc>/` só importa porta `public/`
   (a F7 põe ali o registro de tabelas legais). Nasce em 0 e nunca entra no known-violations.
4. A `M1` passa a aceitar `features/<x>/paises/<cc>/public/` como porta (F4, F7 e F8 precisam); a `P1` continua valendo por cima.
5. `classe-risco.mjs`: linha `server/src/features/platform/**` (vermelho, revisor obrigatório) e caso no `classe-risco.test.mjs`.
6. A `L6` libera, por nome, as **portas puras**: `platform/public/dates.ts` e `platform/public/money.ts`, que `models/` e `dtos/` passam a
   importar por valor (59 arquivos no PR-F2-5). Critério (dono, §7): a porta só reexporta `models/` da própria feature. O teste das regras
   acha toda porta da lista e reprova a que reexportar outra coisa. Porta nova entra no PR que a cria. A `L5` não muda.
   `ADR-ARCH-BOUNDARIES` ganha a emenda datada de `PL1`, `M1` e `L6`.

### PR-F2-2 — o escopo
7. `AccountingScope`, `accountingScopeWhere` e `resolveAccountingScopeInternal` vão para `platform/models/`, com porta pública. `scopeCan` e
   `scopeIsNotMember` ficam na contabilidade: só a `AccountingPolicy` as usa (V), e policy não importa porta executável (`L5`).
8. `Capability` e `TenantAccess` (só tipos) descem para `platform/models/`; `tenantAccess/public` os reexporta. Fecha a ida e volta.
9. O `pathNot` da `LP1` perde `dates` e `accountingScope.types`.

### PR-F2-3 — a trilha de auditoria
10. `AuditService`, `IAuditRepository`, `AuditRepository` e `domain/audit/**` vão para `platform/`, atrás das 3 portas do §4.
11. Adaptadores na contabilidade (transação, nomes de contraparte, `canRead`), ligados só em `lib/factory.ts`.
12. `C1`/`LEDGER_CORE` passa a apontar para os caminhos novos; a `LP1` fica com `pathNot` só para `platform/public/`.

### PR-F2-4 — allowlist por domínio
13. Cada domínio declara o seu catálogo em `features/<d>/domain/audit/<d>AuditEvents.ts`; a parte brasileira em
    `features/<d>/paises/br/domain/audit/`. Cada evento traz as chaves e quais delas são texto livre.
14. `composeAuditCatalog` junta tudo na factory; evento repetido em dois catálogos **derruba a subida do servidor** com o nome dos dois.
15. O teste de cobertura passa a varrer todos os domínios, não só a contabilidade.

### PR-F2-5 — troca dos importadores (forma no F-PBF2-2)
16. Script troca o caminho em imports, `import type`, `import()` e `jest.mock()`; as reexportações do item 2 saem. Destino por quem importa:
    - feature importa a porta, `platform/public/{dates,money}`; `lib/` importa `platform/models/{dates,money}` (a `X1` e a `F1` só aceitam `models/`);
    - `accounting/public/money.types.ts` sai, e `accountingBinding/domain/interpreter/money.ts` importa a porta de `platform` (senão, `M4`);
    - `LEDGER_CORE_ALLOWED` ganha `platform/public/(dates|money)` (senão, a `C1` reprova o núcleo do razão).
17. O known-violations perde as 29 entradas (268 → 239, ou o número vigente menos 29).

### PR-F2-6 — moeda e fuso
18. Os 6 pontos do fato 7 usam `resolveAccountingScopeInternal`, que fica como **o único lugar** com os dois literais. `teammatesAuditScope` sai de
    `Teammate.model` para `services/`: a porta do escopo não está na lista da `L6`.
19. `?? 'BRL'` passa a ler `scope.baseCurrencyCode` (`accountingSyncReconcile.job`, 4 pontes, `AccountingSyncPort`, `BindingValidationService`).
20. Fuso escrito à mão onde há escopo passa a ler `scope.timeZone` (`ReleaseReport.model`, `janelaEventos`, `CollectionChargeService`, `DfePollScheduler`).
21. Teste com lista fechada dos arquivos que ainda podem ter os literais (lista de moedas do CRM, presets, PTAX, `scheduling/paises/br`).

## Critérios de aceite (DoR)

1. **Dado** o catálogo antigo e o novo, **quando** cada um dos 254 eventos é canonicalizado com todas as chaves permitidas e uma proibida, **então** o texto canônico é igual byte a byte e a chave proibida não aparece — *Verificação:* unit (golden gravado antes do PR-F2-3)
2. **Dado** uma cadeia de auditoria gravada antes da mudança, **quando** `verifyAuditChain` roda depois, **então** devolve íntegra; e com um byte adulterado devolve a posição quebrada — *Verificação:* integration (`--runInBand`)
3. **Dado** dois domínios que declaram o mesmo evento, **quando** a factory compõe o catálogo, **então** lança `DUPLICATE_AUDIT_EVENT` com o evento e os dois donos — *Verificação:* unit
4. **Dado** um evento que nenhum catálogo declara, **quando** `append` é chamado, **então** lança e a transação do chamador desfaz tudo — *Verificação:* integration
5. **Dado** um PR que toca só `features/platform/**`, **quando** `classe-risco.mjs` classifica, **então** responde vermelho com revisor obrigatório — *Verificação:* node --test (`classe-risco.test.mjs`)
6. **Dado** um import de `features/accounting` dentro de `features/platform`, **quando** `npm run check:arch` roda, **então** reprova pela `PL1` — *Verificação:* unit (caso da guarda no teste das regras)
- [ ] Nenhuma rota, DTO, migration ou contrato gerado muda (`git diff --stat` sem `prisma/`, `openapi.json` e `types/contracts/`) — *Verificação:* unit (snapshot de shape sem diferença)
- [ ] **Dado** uma porta da lista da `L6` que passe a reexportar um serviço, **quando** o teste das regras roda, **então** reprova com o nome da porta — *Verificação:* unit
- [ ] **Não funcional:** entradas novas no known-violations = 0, e a contagem cai 29, medida por `check:arch` no CI — *Verificação:* unit

## Fora de escopo

- Outra moeda ou outro fuso por escopo: os tipos `'BRL'` e `'America/Sao_Paulo'` continuam literais (T9 não reabre).
- O escopo contábil passar a usar o fuso cadastrado na unidade (`units.timeZone`): mudaria data de competência; vai à caixa (§9).
- `lib/cpf` e `lib/cnpj` (F8), registro de formato de documento (F4), calendário de dia útil (F8, PR-F8-1).
- Renomear `AccountingScope`: 249 arquivos por um nome; o conjunto já existe e a F-PBA-1 (a) manda seguir o conjunto.

## 4. Contratos (esboço)

```ts
// platform/public/audit.types.ts
export interface AuditEventSpec { keys: readonly string[]; freeText?: readonly string[] }
export type AuditEventCatalog = Readonly<Record<string, AuditEventSpec>>;
// platform/domain/audit/composeAuditCatalog.ts — lança DUPLICATE_AUDIT_EVENT
export function composeAuditCatalog(parts: readonly { owner: string; events: AuditEventCatalog }[]): AuditEventCatalog;
// platform/ports/AuditPorts.ts
export interface AuditUnitOfWork { runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> }
export interface PersonNamesReader { listNames(tx: Tx, scope: AccountingScope): Promise<readonly string[]> }
export interface AuditReadGuard { canRead(scope: AccountingScope): boolean }
```

| Borda | Resposta |
|---|---|
| Dado antigo | linha de auditoria gravada não é relida pelo catálogo; só o `payloadCanonical` conta para o hash |
| Repetição | compor o catálogo duas vezes dá o mesmo objeto; o script do item 16 rodado de novo não muda nada |
| Concorrência | `append` continua na `tx` do chamador; `headCheck` do verify continua em transação própria |
| Uso errado | evento desconhecido lança (como hoje); chave fora da lista é descartada (como hoje) |
| Quem pode | leitura da trilha pela mesma policy da contabilidade, agora atrás de `AuditReadGuard` |
| Contagem e limite | não há limite novo |
| Efeito ao lado | a máscara de nomes lê contrapartes na mesma `tx`; o adaptador não pode abrir outra |
| Formato gravado | `payloadCanonical` e hash idênticos (critérios 1 e 2) |

## 5. Fases

| PR | Itens | O que a revisão prova | Fecha com handoff |
|---|---|---|---|
| PR-F2-1 | 1–6 | as duas regras reprovam um import plantado; `classe-risco` vermelho | sim |
| PR-F2-2 | 7–9 | nenhum import de feature dentro de `platform/` | sim |
| PR-F2-3 | 10–12 | cadeia antiga íntegra; máscara na mesma `tx` | sim |
| PR-F2-4 | 13–15 | golden dos 254 eventos; duplicata derruba a subida | sim |
| PR-F2-5 | 16–17 | diff só de linhas de import; `jest.mock` acompanhou | sim |
| PR-F2-6 | 18–21 | lista fechada de literais | encerra a F2 |

O golden do critério 1 é gravado **antes** do PR-F2-3, contra o código da `main`; gravado depois, ele só provaria que o código novo é igual a si mesmo.

## 6. Escolhas tomadas (rotina)

- `AuditService` recebe 3 portas estreitas em vez dos 3 contratos inteiros da contabilidade: é o que ele usa hoje (fato 4).
- Eventos de `tenantAccess`, `teammates`, `legalParameters` e `accountingBinding` ficam no catálogo do próprio domínio.
- Fork de produto: nenhum, por isso a `consulta-odoo` não se aplica (os três forks são de arquitetura e processo).
- Itens 7 e 16 conferidos por plantio em 23/12, sobre a branch do PR-F2-1: com os 130 importadores trocados, o `tsc` passa e o `check:arch`
  acusa só a `LP1` do `LegalParameterDto`, que o item 12 resolve antes. As entradas de `dates` e `money` (20 das 29) somem.

## 7. Forks — RATIFICADOS em 23/12/2026 (todos em (a))

Dono, chat, 23/12/2026: *"Ratificar os 14"*, em resposta à lista dos 14 forks com a recomendação de cada um. Vale o caminho **(a)** em todos;
os outros ficam como registro.

- **F-PBF2-1 — onde mora a pasta comum.** (a) feature `features/platform/`, com as camadas normais e `public/`; (b) `lib/` para data e
  dinheiro e `features/audit/` para a trilha; (c) dentro de `features/tenantAccess/`. **Recomendo (a):** a cédula de 21/11 pede "camada
  compartilhada, fora de `features/accounting`"; a regra `X1` impede serviço com repositório em `lib/`, o que tira (b) para a auditoria;
  e (c) misturaria permissão com dinheiro.
- **F-PBF2-2 — trocar ~400 importadores.** (a) reexportação temporária e **um PR mecânico** feito por script, acima do teto de 15
  arquivos, com prova de que só mudaram linhas de import; (b) manter a reexportação na contabilidade para sempre; (c) cerca de 27 PRs
  de 15 arquivos. **Recomendo (a):** (b) deixa os outros módulos dependendo da contabilidade, que é o problema que a fatia resolve; (c)
  ocupa a fila por semanas com diff que ninguém lê.
- **F-PBF2-3 — a `L6` proíbe `models/` e `dtos/` de importar porta executável** (achado no PR-F2-1, `L-20261223-205332-ab84`, e na revisão do
  #1828, A1). (a) liberar por nome as portas puras; (b) porta `*.types.ts` com função dentro, que contraria o texto da `M4`; (c) nada muda, e
  os arquivos trocam de pasta. **Ratificado (a)** pelo dono em 23/12/2026: *"Sim, libera"* (chat, para data, dinheiro e escopo) e *"Libera por
  critério"* (questionário, para as portas puras da F7 e da F8). Escopo não entrou na lista: nenhum model ou dto o usa por valor (V).

## 8. Pendente de validação externa e insumos ausentes

Nada fiscal ou legal muda. Insumo ausente: quantos testes fazem `jest.mock()` dos caminhos antigos; o script do item 16 imprime a contagem.

## 9. Achados fora de escopo

- `L-20261223-200557-6d4d`: a contabilidade ignora `units.timeZone` (ESCALA-BASE); recebimento perto da meia-noite em unidade de outro fuso
  entra no razão no dia errado. A F2 deixa o conserto barato (um lugar só), mas não o faz: muda data de lançamento.

## 10. Dependências de merge

- `PR-F2-1` · **antes** de todos os outros PRs da F2, da F7 e da F8 · sem `PL1` e a `M1` ajustada, a porta da borda reprova.
- `PR-F2-4` · **antes** da F5 · sem catálogo por domínio, cada serviço movido levaria o evento de volta ao arquivo central.
- `PR-F2-5` · **junto** de nenhum outro PR de código · conflita em import; o segundo a entrar roda o script de novo.
- MODULE-BOUNDARIES PR-8.x (portas em `public/`) · **depois** do PR-F2-5 · antes dele, criaria porta para arquivo que vai sair.

## 11. Ficha por PR

| Campo | PR-F2-1 | PR-F2-2 | PR-F2-3 | PR-F2-4 | PR-F2-5 | PR-F2-6 |
|---|---|---|---|---|---|---|
| Branch | `dev/pnb-f2-1-platform` | `dev/pnb-f2-2-scope` | `dev/pnb-f2-3-audit` | `dev/pnb-f2-4-catalog` | `dev/pnb-f2-5-imports` | `dev/pnb-f2-6-slots` |
| Destino | main | main | main | main | main | main |
| Sobreposição | conferir na abertura | idem | idem | idem | toda a fila: abrir com ela curta | idem |
| Dependências | nenhuma | espera PR-F2-1 | espera PR-F2-2 | espera PR-F2-3 | espera PR-F2-4 | espera PR-F2-2 |
| Tamanho | ~14 arq., 300 lin. | ~12 arq., 250 lin. | ~15 arq., 600 lin. | ~25 arq., 800 lin.: catálogo só vale inteiro | ~600 arq. com testes: mecânico, F-PBF2-2 | ~20 arq., 250 lin. |
| Aprovação | revisor | revisor | revisor | revisor | revisor | revisor |
| Depois de pronto | nada muda para quem usa | idem | idem | evento novo se declara no domínio | endereço antigo deixa de existir | nada muda |
| Se der errado | `git revert` | `git revert` | `git revert`; nada gravado muda | `git revert` | `git revert` e rodar o script ao contrário | `git revert` |

## 12. Write-set

`server/src/features/platform/**` · `server/src/features/accounting/{models,services,repositories,domain/audit,public,adapters}/**` ·
`server/src/features/{dp,packages,sales,sectorKits,legalParameters,teammates,tenantAccess,accountingBinding}/**` · `scripts/classe-risco{,.test}.mjs` ·
`docs/adr/ADR-ARCH-BOUNDARIES.md`. **Choke points (PAR-001):** `server/src/lib/factory.ts`, `server/.dependency-cruiser.cjs`,
`server/.dependency-cruiser-known-violations.json`.
