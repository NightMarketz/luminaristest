# BE-INCR-PAIS-NA-BORDA-F3 — a plataforma de parâmetros legais deixa de conhecer os domínios

- **Data:** 2026-11-24; **revisão de 13/12/2026** (seções R0–R9 abaixo; onde divergem do texto de 24/11, vale a revisão).
- **Nó:** [[PAIS-NA-BORDA]], fatia **F3** (`docs/adr/ADR-PAIS-NA-BORDA.md` §5).
- **Estado (13/12):** forks F-F3-1..5 **ratificados (a)** com `executa` em 26/11, e F-F3-6..9 ratificados (a) depois de
  implementados ([[D-2026-11-26-PAIS-NA-BORDA-F3-FORKS]]). O código foi mergeado **só na `integration/pais-na-borda-f3`**
  (#1428 em 27/11, #1433 em 28/11). **Forks F-F3-10..14 ratificados pelo dono em 13/12** (questionário da sessão que coordena;
  §R7 e a mesma decisão): F-F3-10 (a), F-F3-11 (a), **F-F3-12 (b), contra a recomendação**, F-F3-13 (a) e F-F3-14 (a). Pelo
  F-F3-12 (b), o pouso na `main` é **um PR só**, integração → `main`, acima do teto 15/800, com merge do dono e revisor
  obrigatório (§R2). Ainda falta o `executa` desta revisão, que é do dono.
- **Numeração:** o questionário de 13/12 chamou estes forks de F-F3-9..13. Eles foram renumerados para F-F3-10..14 porque o
  F-F3-9 já existia (o `tipoValor` misto, ratificado em 26/11 no #1433). A ordem é a mesma: o 9 do questionário é o 10 daqui.
- **Base da revisão:** `origin/main` `a7df85c30` (13/12) e `origin/integration/pais-na-borda-f3` `201d52831`.
- **Sessão:** `sessao-planejamento` (24/11 e 13/12).

## TLDR (2 linhas)

A F3 está pronta numa integração que a `main` deixou para trás há 18 dias. Pelo F-F3-12 (b), ela chega à `main` num PR só
(PR-F3-P, ~80 arquivos), com a explicação exigida pela regra "passou, divida ou explique": o diff fora de uma lista fechada de
resoluções é idêntico à ponta da integração. Depois vêm o gate de dependência no `revoke` (PR-F3-2, lacuna `a381`) e as
datas da `675c` em `MARCO_LEGAL` (PR-F3-3).
**Risco principal:** o PR-F3-P sai do robô de merge, e a revisão tem de ficar nas resoluções; um hunk fora da lista invalida
o PR. Ele também disputa arquivos com o #1584 (item 0 em dobro) e com o #1569 (fato 6).

---

## R0. Por que esta revisão (divergência reportada, sequência passo 1)

O pedido de 13/12 (sessão `local_0a364302`) partiu de "a F3 ainda não tem BRIEF". O repositório mostra outra coisa (V):
o BRIEF existe desde 24/11 (#1339), o dono deu `executa` e ratificou os forks em 26/11, e o código existe na integração. A
tabela "Fatias" da nota do nó na `main` dizia "sem BRIEF" porque o fold do #1428 (`1125638a9`) também ficou só na integração.
Escolha de rotina, declarada: **revisar este BRIEF** (patch, T4) em vez de escrever um segundo. A revisão cobre o que mudou
desde 26/11, sem reabrir fork ratificado.

Graus: **V** = verificado nesta sessão (arquivo, `git`, `gh`); **I** = inferido; **A** = assumido.

## R1. Fatos medidos em 13/12

1. **Integração parada.** `integration/pais-na-borda-f3` = `201d52831`, base `40b6ab8f4` (25/11), dois squashes (#1428 PR-F3-0,
   #1433 PR-F3-1): 82 arquivos, +2101/−991 contra a base (V, `git diff --numstat`). O limite de integração é 5 dias (CLAUDE.md
   §Merge, `D-2026-11-25-BRANCH-LONGA-E-TURNOS`); ela tem 15 dias desde o último merge (V).
2. **A decisão só existe na integração.** `docs/plano/decisoes/D-2026-11-26-PAIS-NA-BORDA-F3-FORKS.md` nasceu em `0af0801b8` e
   não está na `main` (V). Esta revisão a traz como cópia fiel (§R9), porque o BRIEF a cita.
3. **A `main` mudou um schema que a F3 move.** Desde a base, só um commit tocou o `formatoLinha.ts`: #1450 (`e6eed962e`, 09/12,
   L-7694) no `ObrigacaoRegimeJson`. Ele acrescenta `'ingressoComReceitasAnteriores'` ao enum de `condicoes[].chave`,
   `inativa.segueCondicoes` e o array `entregas[]` (`competenciaDe ≤ competenciaAte`, `prazo`, `fonte`), com +14/−3 linhas (V).
   Na integração esse schema mora em `accounting/models/obrigacoesPorRegime.ts` (+22, item 5). O pouso porta as 14 linhas.
4. **Conflitos textuais.** `git merge-tree origin/main integration/pais-na-borda-f3` dá 2 (V):
   - `formatoLinha.ts`: modificado na `main` e apagado na integração (fato 3);
   - `my-app/.../sales/__tests__/pacoteValidade.test.tsx`: correção de data que a integração carregou da época (#1437). Fica
     a versão da `main`, e o arquivo sai do pouso.
5. **Item 0 em dobro.** O #1584 (montador PR-0, aberto, `MERGEABLE`, CI `SUCCESS`, base `main`) traz a guarda `P1`/`P2`/G1–G5
   com a emenda §1.3 datada de 12/12 e o `LEGADO_BR` medido. O #1428 trouxe o mesmo item 0: `.dependency-cruiser.cjs` +55,
   `ADR-ARCH-BOUNDARIES.md` +68, `atomicUntil.boundary.test.ts`, `dtoShapeSnapshot.test.ts`. O `P1-center-not-country` não
   existe na `main` (0 ocorrências, V).
6. **#1569 (module-boundaries, aberto, `MERGEABLE`, 1049 arquivos).** `merge-tree` contra a F3 dá conflito em
   `.dependency-cruiser.cjs`, `accounting/services/WithholdingService.ts` e `formatoLinha.ts` (V). Ele também troca o import do
   `AccountingScope` em `LegalParameterService.ts:4` para `accounting/public/accountingScope.types` e move
   `accounting/paises/br/*.ts` para `paises/br/adapters/`. Nenhum arquivo que a F3 toca é renomeado por ele (V).
7. **`integration/dp-f2-motor`** (`14adb62`, 03/12) mexe em `legalParameter.ts` (+7: `ParametroLegalAusenteError` ganha
   `tabela`, `data` e `chave`), mas não no enum. O `merge-tree` contra a F3 não dá conflito de código (V; só
   `docs/plano/nos/PES-4.md` e o mesmo `pacoteValidade`).
8. **A ponte depende do pouso.** O #1440 (ponte PR-P0, draft, "não mergear") parte da integração da F3 e usa
   `dp/models/legalTables.ts` e `dp/paises/br/legalParameters/index.ts`, que só existem lá (V, corpo e arquivos do PR).
9. **`a381` confirmada.** Na integração, o registro tem `requiredTables(t)` (`formatRegistry.ts:149`) e nenhum inverso. O
   `revoke` (`LegalParameterService.ts:347-363` na integração; `:307` na `main`) só marca `REVOKED` e audita (V). Nenhuma tabela
   real usa `requires` ainda: as 6 da ponte estão no #1440 (draft) e no PR-P1, que foi fechado (#1441, V). Hoje a exposição é
   zero, e passa a existir no dia em que a ponte publicar `RAT_GRAU_ESTABELECIMENTO`.
10. **`b25f` já tem a forma do F-ML-0 (b).** A data saiu para `MARCO_LEGAL/INICIO_LC214_RBT12` (#1393), e
    `janelaRbt12(comp, inicioLc214)` (`simplesCalc.ts:200`) escolhe uma das duas formas pela data (V). Falta só o que o F-ML-0 (b)
    acrescenta: registrar no snapshot qual variante rodou (helper `porVigencia`, `BE-INCR-LEGAL-REGRAS` §0.2).
11. **`675c`: 6 das 11 constantes seguem em código** (V, `export const`; as outras 5 não existem mais com esse nome):

    | Constante | Onde | Natureza (pelo comentário do próprio arquivo) |
    |---|---|---|
    | `INICIO_TRANSICAO_ISS = '2029-01-01'` | `accounting/models/issTransicao.ts:11` | lei: LC 116 art. 8º-B, incluído pela LC 214 art. 508 |
    | `ANO_RESULTADO_TRANSICAO_MAX = 2025` | `accounting/models/profitDistribution.ts:22` | lei: art. 6º-A § 3º I (citado no arquivo) |
    | `IBSCBS_EXIGIDO_DESDE = { crt3Homologacao: '2026-07-01', crt3Producao: '2026-08-03', simples: '2027-01-04' }` | `accounting/dtos/NfeIbsCbsDto.ts:194` | leiaute: NT 2025.002 UB12-10 |
    | `RTC_SIMPLES_DESDE = '2027-01-04'` | `accounting/models/nfeMontagem.ts:58` | leiaute, **a mesma data** do `.simples` acima |
    | `ULTIMO_ANO_RETORNO_DECIDIDO = 2025` | `accounting/models/simplesCaixa.ts:70` | decisão de produto (§5 de um BRIEF), não lei |
    | `PRINCIPAL_ACESSORIO_DESDE = '2027-01-01'` | `accounting/models/taxOptimization.ts:53` | decisão de produto sem norma; o comentário diz que vira `MARCO_LEGAL` quando o dono ratificar |

    As 23 comparações com data ou ano literal, que a `675c` também lista, não foram remedidas (§R8).

## R2. Fases do pouso e das peças novas (cada PR sai da `main` e volta a ela)

Ordem: **#1584 → PR-F3-P → PR-F3-2 → PR-F3-3**. O #1569 pode entrar antes ou depois do PR-F3-P, nunca durante; quem entrar
depois resolve o conflito do fato 6 pela regra da "Correção de PR" (as duas intenções pelas fichas). O corte em 7 PRs
(L1..L7) foi o ramo (a) do F-F3-12, recusado pelo dono em 13/12.

| PR | Itens | Arquivos (não gerados) | Linhas | O que a revisão prova |
|---|---|---|---|---|
| **PR-F3-P** pouso da integração | itens 1–14 do §3 (já feitos no #1428 e no #1433) + resoluções R2.1–R2.6 | ~80 (I: os 82 da integração, menos o `pacoteValidade` e o que o #1584 já trouxe igual) | ~+2100/−990 (V, `--numstat` da integração) | o diff fora das resoluções é **idêntico** à ponta `201d52831`; cada resolução segue a regra fechada abaixo |
| **PR-F3-2** gate de dependência (`a381`) | 15–18 (§R5) | 5 | ~300 | 409 com a lista; sem efeito; contagem de leituras |
| **PR-F3-3** datas da `675c` em `MARCO_LEGAL` | 19–22 (§R5) | ≤ 15 (I, por medir) | ≤ 800 | uma linha por marco com `fonte`; consumidor sem literal |

**Como o PR-F3-P é montado.** Uma branch da `main` (com o #1584 já mergeado) recebe `git merge --no-ff
origin/integration/pais-na-borda-f3`. O commit de merge guarda a história do #1428 e do #1433. As resoluções formam uma lista
fechada, e cada uma tem uma regra:

- **R2.1 `formatoLinha.ts`** (modificado na `main`, apagado na integração): continua apagado. As 14 linhas do #1450 (fato 3)
  são portadas para o `ObrigacaoRegimeJson` em `accounting/models/obrigacoesPorRegime.ts`, que é onde a integração pôs o schema.
- **R2.2 `pacoteValidade.test.tsx`:** fica a versão da `main` (fato 4).
- **R2.3 Item 0** (`P1`/`P2`, `LEGADO_BR`, G1–G5 em `.dependency-cruiser.cjs`, `ADR-ARCH-BOUNDARIES.md` §1.3,
  `atomicUntil.boundary.test.ts`, `dtoShapeSnapshot.test.ts`): fica a versão do #1584. Da integração entram só os trechos da
  F3: a regra `L6` com `paises/[^/]+/legalParameters/`, a `LP1` e a §1.4.
- **R2.4 Documentos do plano** (este BRIEF, a nota do nó, a decisão D-2026-11-26 e o ADR-PAIS-NA-BORDA): fica a versão da
  `main`. O fold que a integração fez no nó (`1125638a9`) é descartado.
- **R2.5 Gerados** (`openapi.json`, `__dto-shapes__.json`, `LegalParameterDto.gen.ts`): são recriados pelo gerador e não se
  juntam à mão.
- **R2.6 Se o #1569 já estiver na `main`:** entram as três resoluções do fato 6 e a resposta do fork `0d42` para a pasta
  `paises/br/legalParameters/` (§R6).

**A explicação exigida por "passou, divida ou explique"** vai no corpo do PR:
1. **Por que não dividir:** é a decisão do dono (F-F3-12 b, 13/12). O código já foi revisado no #1428 e no #1433. Cortá-lo
   em 7 PRs faria revisar de novo o mesmo código, em fatias.
2. **Como a revisão fica pequena:** o script do item 23 imprime `git diff 201d52831 HEAD --stat` sem os arquivos das
   resoluções, e essa lista tem de sair vazia. O revisor lê só os hunks das resoluções R2.1–R2.6 e confere a porta do #1450.
3. **Quem mergeia:** o robô recusa acima de 15/800 (#1580). O merge é do dono, e o `revisor-independente` (Opus) é
   obrigatório: o PR é de classe fiscal e arquitetural.

23. **Script de prova do pouso** (no corpo do PR-F3-P, com a saída colada): (i) a lista de arquivos de `git diff 201d52831
    HEAD`, sem os arquivos das R2.1–R2.6, sai vazia; (ii) a lista das R2.1–R2.6, com o número de linhas de cada uma; (iii)
    `npm run check:arch` com exit 0; (iv) `npx tsc --noEmit` limpo no `server` e no `my-app`; (v) os testes de
    `legalParameters/`, `accounting/models/__tests__/` e `dp/models/__tests__/` com escopo, mais
    `CompanyFiscalProfileService.receitasAnteriores.test.ts` e `obrigacoesPorRegime.test.ts` (os do #1450).

**Onde cada sessão fecha (handoff).** O PR-F3-P numa sessão (`sessao-integracao`, porque transporta conteúdo já revisado e
resolve conflito por regra pré-decidida). O PR-F3-2 e o PR-F3-3 em sessões próprias (`sessao-feature`).

## R3. Contratos novos (esboço materializável)

```ts
// PR-F3-P não cria contrato: o registro, o catálogo e o 400 de tabela desconhecida são os da integração (#1428, #1433).
// O oráculo formatParity.test.ts era do corte L1..L7 (F-F3-12 a, recusado) e não é criado.

// PR-F3-2 — legalParameters/models/formatRegistry.ts (acréscimo ao contrato da integração)
export interface LegalParameterFormatRegistry {
  // … o que já existe (tables, has, formatError, requiredTables, endRequiredError)
  /** Tabelas cujo `requires` inclui `table`. Ordem estável (ordem da composição). */
  dependentsOf(table: string): readonly string[];
}

// PR-F3-2 — legalParameters/dtos/LegalParameterDto.ts (corpo do 409, para o front e o openapi)
export const DependentLegalRowSchema = z.object({
  id: z.string().min(1),
  tabela: z.string().min(1),
  chave: z.string().min(1),
  discriminador: z.string().nullable(),
  erro: z.string().min(1),            // a mensagem do checkAgainst, no envelope "<T>/<chave>: <erro>."
}).strict();
export const LegalParameterDependentsConflictSchema = z.object({
  code: z.literal('PARAMETRO_LEGAL_COM_DEPENDENTE'),
  message: z.string(),
  dependentes: z.array(DependentLegalRowSchema).min(1).max(50),  // corta em 50; `total` diz quantos havia
  total: z.number().int().min(1),
}).strict();

// PR-F3-2 — LegalParameterService
//   revoke(actor, id)  e  publish(actor, id) quando a linha é de tabela com dependentes:
//   dentro do runTransaction: (1) a escrita de status (markRevoked / markPublished + supersede) primeiro;
//   (2) relê pelo tx as PUBLISHED das tabelas de dependentsOf(tabela) cuja vigência cruza a da linha;
//   (3) para cada uma, formatError(dependente, ctx do conjunto já escrito); (4) havendo erro ⇒ throw
//   LinhaLegalComDependenteError (409), e a tx desfaz a escrita do passo 1 e a auditoria.
```

## R4. Bordas (passo 4 da sequência)

| Borda | Pouso (PR-F3-P) | PR-F3-2 (gate de dependência) |
|---|---|---|
| Dado antigo | Nenhuma linha muda: `LegalParameter.tabela` é `String`, sem migração (§2). O CLI `checkLegalParamsFormatoCli` roda sobre as linhas da semente da `main`, inclusive as do #1450 | Linha dependente já publicada antes do gate: não é recusada nem tocada; o gate só olha a escrita nova. O CLI continua acusando o que já estava fora |
| Repetição | `propose` repetido segue o fluxo de hoje (rascunho novo) | `revoke` de linha já `REVOKED` dá o 409 `CONFLICT` de hoje antes do gate (`markRevoked` falha); o gate não roda duas vezes |
| Concorrência | Igual a hoje | Admin A revoga `RAT_ALIQUOTA/GRAU_3` enquanto admin B publica `RAT_GRAU_ESTABELECIMENTO` em `GRAU_3`. **F-F3-13:** escrever o status primeiro e checar depois, na mesma tx. No SQLite a primeira escrita pega a trava de escrita, então a checagem enxerga o estado serializado (I; prova no item 18). Vence quem escreve primeiro, e o outro recebe 409 |
| Uso errado | Tabela fora do registro ⇒ 400 `PARAMETRO_LEGAL_TABELA_DESCONHECIDA` (#1433); id inexistente ⇒ 404 de hoje | O mesmo do `revoke`/`publish` de hoje (404, 409 de status); dependentes ⇒ 409 `PARAMETRO_LEGAL_COM_DEPENDENTE` |
| Quem pode | `PLATFORM_ADMIN` propõe, publica e revoga (`LegalParameterPolicy.ts:13`, sem mudança); `GET /tabelas` com a policy do `list` | Igual; o gate não tem bypass por papel |
| Contagem | PR-F3-P acima do teto 15/800 por decisão do dono (F-F3-12 b), com a prova do item 23; PR-F3-2 e PR-F3-3 dentro do teto, gerados fora | Lista corta em 50 itens, e `total` traz o número real. Leituras por chamada: ≤ 1 + nº de tabelas dependentes |
| Limite que recusa × só impresso | `check:arch` recusa (`L6`, `LP1`); os testes da integração recusam no jest; o script do item 23 recusa hunk fora das R2.1–R2.6 | O 409 recusa; o CLI segue só imprimindo e saindo com 1 |
| Efeito ao lado | `aquecer` e cache (`legalParameterCache.ts`) iteram `registry.tables()` (#1433) | Recusa ⇒ sem `markRevoked`, sem evento `legal_parameter.revoked`, sem job de recálculo |
| Formato gravado | Evento de auditoria e payload sem mudança | Nenhum campo novo no banco; o corpo do 409 segue o §R3 |

## Critérios de aceite (DoR)

1. **Dado** a `main` com o PR-F3-P mergeado, **quando** se roda `npm run check:arch` e o grep do item 11, **então** não há
   violação nova e a plataforma só importa as 3 arestas da F2 nomeadas no `pathNot` da `LP1`. Com o plantio
   `legalParameters/models/__sonda.ts → dp/models/vinculo`, sai exit 1 em `LP1` — *Verificação:* `check:arch` + plantio no
   corpo do PR-F3-P.
2. **Dado** uma linha de `OBRIGACAO_REGIME` com `entregas[]` (#1450) cujo `competenciaDe` é posterior ao `competenciaAte`,
   **quando** é proposta depois do pouso, **então** o registro recusa com a mesma mensagem que o `formatoLinha.ts` dá hoje. E
   a semente do #1450 (`legal_parameters_simples_receitas_anteriores_v1.sql`) passa no `checkLegalParamsFormatoCli` com
   exit 0 — *Verificação:* um caso novo no teste de catálogo da contabilidade + o teste do CLI.
3. **Dado** `RAT_GRAU_ESTABELECIMENTO` publicada com `valorInt = 3`, que requer `RAT_ALIQUOTA/GRAU_3` em vigor (registro de
   brinquedo no unit; o da ponte quando existir), **quando** o admin revoga `RAT_ALIQUOTA/GRAU_3`, **então** recebe 409
   `PARAMETRO_LEGAL_COM_DEPENDENTE` com a linha dependente na lista, a linha revogada continua `PUBLISHED` e nenhum evento de
   auditoria é gravado — *Verificação:* `LegalParameterService.dependentes.test.ts` (unit, repositório falso que registra o
   `tx`) e um caso em `controllers/__tests__/legalParameter.integration.test.ts` (`--runInBand`).
4. **Dado** um rascunho de tabela fora do registro (`tabela: 'NAO_EXISTE'`), **quando** é proposto, **então** 400
   `PARAMETRO_LEGAL_TABELA_DESCONHECIDA` sem linha criada — *Verificação:* `LegalParameterService.tabelaDesconhecida.test.ts`
   (vem da integração).
- [ ] No PR-F3-P, a lista de arquivos de `git diff 201d52831 HEAD`, sem os arquivos das resoluções R2.1–R2.6, sai vazia —
  *Verificação:* saída do script do item 23 no corpo do PR, conferida pelo revisor.
- [ ] **Não funcional:** PR-F3-2 e PR-F3-3 com ≤ 15 arquivos não gerados e ≤ 800 linhas; PR-F3-P com 0 linha divergente da
  ponta `201d52831` fora das R2.1–R2.6 e no máximo 12 arquivos de resolução; e o gate do PR-F3-2 com ≤ 1 +
  `dependentsOf(tabela).length` leituras ao repositório por chamada, medido pelo repositório falso do critério 3 —
  *Verificação:* ficha do PR + script do item 23 + `*.test.ts`.

## Fora de escopo

- O painel do front que lê `GET /tabelas`: lacuna `L-20261124-043454-0e31`, FE-INCR próprio.
- As 3 arestas da F2 (`dates` no DTO, `AuditService` e `AccountingScope` no serviço): fatia F2, lacuna `b556`.
- A forma da regra legal escolhida pela data (o helper `porVigencia` e a adoção na `janelaRbt12`, `b25f`): é o
  `LEGAL-REGRAS` no ramo (b) do F-ML-0 (decisão do dono, 13/12). A F3 trata de **formato de dado**, não de regra.
- As tabelas da ponte (`RAT_*`, `FAP_*`, `TERCEIROS_FPAS`, `FPAS_EMPRESA`) e a do ciclo (`PRAZO_OBRIGACAO`): entram pelos PRs
  deles (#1440 e ciclo PR-0), sobre a `main` com o pouso.
- O `pacoteValidade.test.tsx` do front (fato 4) e qualquer renome de nome português existente (R6).
- Fechar ou apagar a `integration/pais-na-borda-f3`: é do dono ou da rotina das 07:00, depois do PR-F3-P (§R6).

## R5. Itens novos (continuação do checklist do §3)

**PR-F3-2 — gate de dependência (`a381`, ramo (a) do F-F3-10 e do F-F3-13)**

15. `dependentsOf(table)` no registro, derivado do `requires` na composição. **Teste:** com `B.requires = ['A']` e
    `C.requires = ['A']`, `dependentsOf('A')` = `['B','C']` e `dependentsOf('B')` = `[]`.
16. `revoke` com gate: na mesma tx, primeiro o `markRevoked`, depois a releitura pelo `tx` e o `formatError` de cada
    dependente em vigor, contra o conjunto sem a linha revogada. Havendo erro, lança `LinhaLegalComDependenteError`
    (`ConflictError`, código `PARAMETRO_LEGAL_COM_DEPENDENTE`, corpo do §R3), e a tx desfaz. **Teste:** o critério 3 do DoR;
    mais um caso de tabela sem dependentes, em que o caminho de hoje fica igual (mesma contagem de chamadas ao repositório).
17. `publish` com o mesmo gate quando a linha publicada substitui uma de tabela com dependentes (`supersedesId`) ou encurta a
    vigência. **Teste:** `FAP_LIMITES/MAX_X10000` novo, menor que um `FAP_ESTABELECIMENTO` publicado e com vigência que cruza
    ⇒ 409.
18. **Concorrência (F-F3-13):** um teste de integração com duas `runTransaction` intercaladas por barreira (revogar A ×
    publicar B dependente). Exatamente uma termina e a outra recebe 409. No fim não fica B publicada com A revogada.
    `--runInBand`.
    - Gates: o `__dto-shapes__.json` com o schema do 409; o openapi com a resposta 409 nas duas rotas, sem path novo; e a
      `ERROR_CODES`/i18n se a casa exigir para código novo (conferir no PR).

**PR-F3-3 — datas da `675c` em `MARCO_LEGAL` (ramo (a) do F-F3-11, ratificado em 13/12; prazo 26/02/2027, ADR §5 linha F3)**

19. Remedir as 23 comparações literais da `675c` (grep da evidência dela) e classificar cada uma: marco de lei, marco de
    leiaute (F-F3-14) ou decisão de produto. O que for decisão de produto **fica** (com comentário que cita a decisão) e sai da
    `675c` por `set` com motivo.
20. Cada marco de lei vira `MARCOS_LEGAIS` (+ chave, `accounting/models/marcoLegal.ts:15`), com uma linha de semente com
    `fonte` = norma + artigo, pesquisada no acervo `ctresb/leis` (`legal.py`, VERIFICACAO-LEGAL.md). Começa por
    `INICIO_TRANSICAO_ISS` e `ANO_RESULTADO_TRANSICAO_MAX` (fato 11). O consumidor passa a ler da fotografia. Sem linha em
    vigor ⇒ `ParametroLegalAusenteError` (o padrão do `marcoLegal.ts:10`), nunca default em código.
21. `IBSCBS_EXIGIDO_DESDE.simples` e `RTC_SIMPLES_DESDE` viram **uma** linha (mesma data, dois literais; fato 11), no ramo
    (a) do F-F3-14.
22. **Teste:** para cada marco migrado, um caso com a linha em vigor (comportamento igual ao de hoje) e um sem linha (400
    `PARAMETRO_LEGAL_AUSENTE`); `grep` da constante devolve 0 em produção.

## R6. Dependências de merge

- `#1584` (montador PR-0) · **antes** do PR-F3-P · a R2.3 fica com a versão do #1584; pousar antes dele traria o item 0
  pela integração e duplicaria `P1`/`P2` no `.dependency-cruiser.cjs` e na §1.3 do `ADR-ARCH-BOUNDARIES`.
- `#1569` (module-boundaries) · antes ou depois, nunca no meio de um PR do pouso · o segundo a entrar resolve o
  `.dependency-cruiser.cjs`, o `WithholdingService.ts` e o import do `AccountingScope` em `LegalParameterService.ts:4`.
  Se o #1569 entrar primeiro, o PR-F3-P traz `accounting/paises/br/legalParameters/*.ts`, pasta fora da `LAYER_DIR` da regra
  `M2` dele. Esse ponto é o fork `L-20261127-122629-0d42` (com o dono desde 26/11): a resposta decide se a pasta é isenta
  por nome, entra na `LAYER_DIR` ou muda de nome, e a R2.6 segue a resposta (I).
- `L-20261126-201339-28b7` (rascunho do item 0 no worktree do montador) · o sentido se inverteu: o item 0 agora vem pelo
  #1584, e é o pouso da F3 que parte da `main` sem ele. A lacuna pode ser fechada quando o #1584 entrar (I).
- `#1440` (ponte PR-P0) · **logo depois** do PR-F3-P · ele precisa de `dp/models/legalTables.ts` e do índice do DP. A base muda
  de `claude/dp-ponte-p0` → integração para a `main`.
- Ciclo PR-0 (`PRAZO_OBRIGACAO`) · **depois** do PR-F3-P · F-PBA-7 (a); a tabela entra no `index.ts` da contabilidade BR (§9, ramo a).
- `PR-F3-2` · **antes** do PR-P1 da ponte (o primeiro `requires` real) · sem ele, a ponte nasce com a `a381` exposta.
- `integration/pais-na-borda-f3` · **depois** do PR-F3-P · a branch fica sem conteúdo único; quem a apaga é o dono ou a rotina das 07:00.

## R7. Forks novos — RATIFICADOS pelo dono em 13/12

Ratificação: dono, questionário da sessão que coordena (`local_0a364302`), 13/12/2026, repassada a esta sessão. Registrada em
[[D-2026-11-26-PAIS-NA-BORDA-F3-FORKS]] §"Forks da revisão de 13/12". A tabela abaixo guarda a recomendação desta sessão,
para leitura; quem decide é a coluna "Decisão".

| Fork | Decisão (13/12) |
|---|---|
| F-F3-10 | **(a)** recusa com 409 na tx |
| F-F3-11 | **(a)** separa por natureza: a data fica na F3 (PR-F3-3), a forma vai ao `LEGAL-REGRAS` (b); emenda do ADR §5 |
| F-F3-12 | **(b), contra a recomendação (a)**: pouso em 1 PR (PR-F3-P), fora do robô, merge do dono, revisor obrigatório, com a explicação do §R2 |
| F-F3-13 | **(a)** escreve o status, relê pelo `tx` e checa, tudo na mesma tx |
| F-F3-14 | **(a)** `IBSCBS_EXIGIDO_DESDE` e `RTC_SIMPLES_DESDE` vão para `MARCO_LEGAL` com `fonte` = a NT |


| Fork | Evidência | Caminhos | Recomendação (grau) | Trava |
|---|---|---|---|---|
| **F-F3-10** O que fazer quando se revoga uma linha de que outra depende (`a381`) | fato 9; `revoke` sem checagem; a ponte cria 3 pares `requires` | **(a)** recusa: 409 `PARAMETRO_LEGAL_COM_DEPENDENTE` com a lista, na tx (§R3, itens 15–18). **(b)** aceita e avisa: 200 com `avisos[]`, e o CLI acusa depois. **(c)** o CLI basta, e a `a381` fecha como "não fazer" | **(a)** (I). É a regra da casa: gate autoritativo dentro da tx (server/CLAUDE.md, gate 5). Com (b) ou (c), uma linha de FAP fica publicada contra um limite revogado até alguém rodar o CLI, e a folha lê esse par. Custo: 1 PR pequeno, antes do PR-P1 da ponte | PR-F3-2 |
| **F-F3-11** Onde fecham `675c` e `b25f` depois do F-ML-0 (b) | ADR §5 linha F3: *"vira linha com vigência ou regra pela decisão do F-ML-0"*; fatos 10 e 11; pedido de 13/12: *"a F3 trata de formato de dado"* | **(a)** dividir pela natureza: **data** é dado e fica na F3 (PR-F3-3, para `MARCO_LEGAL`, o padrão que o dono fixou em 24/11); **forma** é código e vai ao `LEGAL-REGRAS` (b) (helper `porVigencia` e a `janelaRbt12`, `b25f`); emenda datada do ADR §5, linha F3. **(b)** as duas saem da F3 para o `LEGAL-REGRAS` (b), e a F3 fecha só a `0d37` e a `a381`. **(c)** a F3 faz tudo, inclusive o helper | **(a)** (I). Cada lacuna fica com o dono da sua natureza, sem criar regime duplo. Nada disso trava o ciclo nem a ponte (prazo 26/02/2027). (b) deixa as 6 datas sem dono até o `LEGAL-REGRAS` ser reescrito para o ramo (b). (c) põe regra interpretável na fatia de formato | PR-F3-3; a emenda do ADR |
| **F-F3-12** Pouso na `main`: se e como | o `executa` de 26/11 foi *"sem merge na `main`"* (D-2026-11-26, linha 24), então levar a F3 à `main` é decisão nova do dono; fatos 1, 4, 5 e 6; CLAUDE.md: um PR = uma entrega, ≤ 15 arquivos e 800 linhas, integração ≤ 5 dias; o robô de merge tem gate 15/800 (#1580) | **(a)** o dono autoriza o pouso, e ele vem em 7 PRs da `main` (L1..L7, §R2), copiando o código revisado da integração, depois do #1584. **(b)** um PR só, integração → `main`, sem o item 0 e "explicado" (82 arquivos), já que o código foi revisado no #1428/#1433. **(c)** refazer a F3 do zero sobre a `main` | **(a)** (V para as regras; I para os tamanhos). Cabe no teto, cada PR fica verde sozinho, e o oráculo de paridade (L3) prova a troca antes de ela acontecer. (b) bate no gate 15/800 do robô e mistura o conflito do #1450 com 80 arquivos mecânicos. (c) joga fora trabalho revisado. **Sem o sinal, nada anda:** o ciclo PR-0 e a ponte PR-P0 seguem travados pelo F-PBA-7 (a) | L1..L7; ciclo PR-0; ponte PR-P0 |
| **F-F3-13** Ordem dentro da tx do gate de dependência | fato 9; SQLite com um escritor por vez; o padrão de hoje lê e depois escreve (`publish` `:268-306` na `main`) | **(a)** escrever o status primeiro, depois reler e checar, tudo na mesma tx; o erro desfaz. **(b)** ler e checar primeiro (como hoje), e aceitar a janela de *write skew*, que o CLI pega. **(c)** trava explícita (linha de controle por tabela) | **(a)** (I). Fecha a corrida entre revogar A e publicar B sem estrutura nova; o "efeito antes do gate" é desfeito pela própria tx, sem efeito fora dela (nenhum job sai antes do commit). Prova: item 18 | itens 16–18 |
| **F-F3-14** Data de exigência de leiaute (NT) | fato 11: `IBSCBS_EXIGIDO_DESDE` e `RTC_SIMPLES_DESDE` são da NT 2025.002, não de lei; `MARCO_LEGAL` exige `fonte` = norma + artigo (`marcoLegal.ts:2-3`) | **(a)** vão para `MARCO_LEGAL` com `fonte` = NT e item, e a data repetida vira uma linha só. **(b)** ficam em código, como parte do leiaute (forma por vigência, `LEGAL-REGRAS` b) | **(a)** (I). A NT adia datas com frequência; trocar a data sem deploy é o ganho do dado. O leiaute (campos) continua código | item 21 |

## R8. Pendente de validação externa e insumos ausentes (revisão)

- **Validação externa (PR-F3-3):** a `fonte` de cada marco migrado, pelo acervo `ctresb/leis` (`legal.py`), com fonte oficial
  só se houver texto mais novo: LC 214 art. 508 / LC 116 art. 8º-B (`INICIO_TRANSICAO_ISS`); a norma do art. 6º-A § 3º I
  (`ANO_RESULTADO_TRANSICAO_MAX`, o arquivo não diz a lei); NT 2025.002 UB12-10 (F-F3-14). A F3 não as decide.
- **Insumos ausentes:** as 23 comparações literais da `675c` (item 19 remede); a regra da casa para código de erro novo
  (`ERROR_CODES`, i18n) no PR-F3-2; o `merge-tree` do pouso contra o #1569 **depois** do #1584 (feito contra a integração do
  #1569, sem o #1584).

## R9. Write-set da revisão

| PR | Edita / cria |
|---|---|
| PR-F3-P | os 82 arquivos de `git diff 40b6ab8f4 origin/integration/pais-na-borda-f3 --name-only` (V), com as resoluções R2.1–R2.6; mais `server/src/features/accounting/models/obrigacoesPorRegime.ts` (porta do #1450) |
| PR-F3-2 | `server/src/features/legalParameters/{models/formatRegistry.ts,services/LegalParameterService.ts,dtos/LegalParameterDto.ts,dtos/__tests__/__dto-shapes__.json}`; `server/src/features/legalParameters/services/__tests__/LegalParameterService.dependentes.test.ts` (novo); `server/src/controllers/__tests__/legalParameter.integration.test.ts`; `server/src/routes/docs/legal-parameters.paths.ts`; `server/public/openapi.json` |
| PR-F3-3 | `server/src/features/accounting/models/{marcoLegal,issTransicao,profitDistribution,nfeMontagem}.ts`; `server/src/features/accounting/dtos/NfeIbsCbsDto.ts`; `server/prisma/data/legal_parameters_*.sql` e migração de dados; os testes dos consumidores (por medir, item 19) |

O `legalParameterCache.ts` deixa o enum no PR-F3-P (§12 de 24/11). **Choke points (PAR-001):** `server/src/lib/factory.ts` (PR-F3-P), `server/.dependency-cruiser.cjs` (PR-F3-P),
`server/src/routes/docs/legal-parameters.paths.ts` (PR-F3-P, PR-F3-2), `__dto-shapes__.json` dos parâmetros legais (PR-F3-P, PR-F3-2).
`schema.prisma` não é tocado; o PR-F3-3 só insere linhas por migração de dados.

---

# Texto de 24/11 (histórico; a revisão acima prevalece onde diverge)

---

## 0. Formulário

### 0.1 Contexto fixo

- **Item a planejar:** a fatia F3 do `ADR-PAIS-NA-BORDA` §5, linha "F3 | Plataforma de parâmetros legais não conhece
  domínio". Escopo da linha: *"`formatoLinha.ts` deixa de importar 7 modelos da contabilidade e de definir os formatos do
  DP: cada domínio, e dentro dele cada país, registra os formatos das suas tabelas (`0d37`)"*. Prazo: *"antes do PR-0 do
  ciclo e do PR-P0 da ponte, se o F-PBA-7 for (a)"*.
- **Autorização:**
  - Cédula `D-2026-11-24-ADR-PAIS-NA-BORDA-FORKS`: F-PBA-7, resposta *"Fatia F3 antes"* ⇒ (a), *"a F3 (registro de
    formato por domínio e país) entra antes do PR-0 do ciclo e do PR-P0 da ponte"*. F-PBA-6, *"Aceito esses prazos"* ⇒
    (a), com os prazos e o dono do ADR §5.
  - ADR §5: *"Cada fatia tem BRIEF próprio (sessão de planejamento), `executa` próprio e prazo"*.
  - Nota do nó, `estado_detalhe`: *"Próximo: BRIEF da F1 … e o da F3"*.
  - **Cobertura:** a autorização cobre escrever este BRIEF e mais nada. O `autorizacao` do nó diz *"não é executa de
    nenhuma fatia"*, então o código da F3 espera o `executa` do dono sobre este BRIEF.
  - **Divergência de escopo, reportada (sequência, passo 1):** o pedido diz "a plataforma deixa de conhecer os domínios",
    e isso é mais largo que a linha do ADR, que fala de formatos. O §0.2 separa o que entra na F3, o que é de outra
    fatia e o que vira fork.
- **Insumos (lidos em 24/11, na base acima):**
  - `server/src/features/legalParameters/models/formatoLinha.ts` (496 linhas: imports `:1-22`, `REGRAS` `:175-484`,
    `erroDeFormato` `:486-494`, `TEM_REGRA_DE_FORMATO` `:496`).
  - `models/legalParameter.ts` (`LEGAL_PARAMETER_TABELAS` `:9-87`, com 46 nomes; `TABELAS_MIGRADAS` `:97`; o lookup puro
    `:122-232`).
  - `services/LegalParameterService.ts` (`erroDoFormato` com o fallback `:37-47`; `exigirFormato` no `propose` `:215` e
    no `publish` `:270`, dentro da tx; `aquecer` `:150-153`; `linhasPublicadasForaDoFormato` `:160-170`).
  - `dtos/LegalParameterDto.ts` (`tabela = z.enum(LEGAL_PARAMETER_TABELAS)` `:10`).
  - `src/jobs/checkLegalParamsFormatoCli.ts` e o teste dele.
  - `src/lib/factory.ts:1304-1309` (construção do serviço).
  - `src/routes/legalParameters.ts:17-22`.
  - `server/.dependency-cruiser.cjs` (regras `L1`–`L6`, `F1`, `X1`, `X3`).
  - Os BRIEFs `BE-INCR-CICLO-FISCAL` (PR-0 item 1, §7, write-set) e `BE-INCR-DP-PONTE-RAZAO` (PR-P0 itens 1–3, PR-P1
    item 7, §5.2, write-set).
  - As lacunas `L-20261114-222614-0d37`, `-222632-675c` e `-214052-b25f`.
  - O BRIEF `BE-INCR-LEGAL-REGRAS` (PR #1334; ML-9, F-ML-0, F-ML-13).
  - No front: `my-app/types/contracts/legalParameters/LegalParameterDto.gen.ts:4`, `my-app/features/accounting/lib/legalParameters.ts:9-14`.
- **Nós vizinhos:**
  - **Consome:** o ADR (R2 b, R3, R6, `P1`). A guarda `P1` é a F0, item 0 do PR-0 do montador (`EFICIENCIA-FISCAL`).
  - **É consumida por:**
    - `CICLO-FISCAL` PR-0 item 1: tabela `PRAZO_OBRIGACAO`, formato em
      `features/accounting/paises/br/legalParameters/prazoObrigacao.ts`, e *"o `checkLegalParamsFormatoCli` lê o
      registro"*.
    - `PES-4` / `BE-INCR-DP-PONTE-RAZAO` PR-P0 itens 1–3 e PR-P1 item 7: seis tabelas, formatos em
      `features/dp/paises/br/legalParameters/formatosEncargos.ts`, *"grau nas chaves de `RAT_ALIQUOTA`, FAP entre os
      `FAP_LIMITES` vigentes, FPAS com linha em `TERCEIROS_FPAS`"*.
  - **Vizinho com fork pendente:** `LEGAL-REGRAS` (F-ML-0 pendente; ML-9 é um registro por domínio de mesmo molde, chaveado
    por `(jurisdicao, chave)`). O contrato daqui **não** depende dele (§4.4).

### 0.2 Recorte: o que a F3 fecha e o que fica

| O que a plataforma conhece hoje (lido) | Onde | Destino |
|---|---|---|
| 7 imports de modelos da contabilidade | `formatoLinha.ts:2-21` (`dates`, `regimeEmpresa`, `obrigacoesPorRegime`, `ibsCbsParams`, `simplesCalc`, `retencaoParams`, `segregacaoNcm`) | **F3** (o registro vai para a borda) |
| Formatos do DP (`FOLHA_REGRA`, `DP_CATEGORIA_ENCARGO`, `ESOCIAL_*`, `INSS_EMPREGADO`) | `formatoLinha.ts:100-152` e as regras correspondentes em `REGRAS` | **F3** |
| As 40 regras de `REGRAS` | `formatoLinha.ts:175-484` | **F3** |
| Fallback do PR-1, que nomeia tabelas da contabilidade (`TAX_ASSESSMENT/ARREDONDAMENTO` em texto, `PIS_COFINS` com chave e discriminador, inteiro para o resto) | `LegalParameterService.ts:37-47` | **F3**: é formato, e cobre as 6 tabelas sem regra (`TAX_ASSESSMENT`, `CSLL_ALIQUOTA`, `PIS_COFINS`, `SIMPLES_LIMITE`, `SIMEI_VALOR`, `SALARIO_MINIMO`, contadas em 24/11) |
| Catálogo fechado dos 46 nomes de tabela | `legalParameter.ts:9-87`, DTO `:10` | **fork F-F3-1** |
| `isValidDateOnly` de `accounting/models/dates` | `LegalParameterDto.ts:2` e `formatoLinha.ts:2` | **F2** para o DTO (primitiva `dates`, ADR §5 linha F2). Na F3 a importação do `formatoLinha.ts` some junto com ele |
| `AuditService` e `AccountingScope` (type-only) | `LegalParameterService.ts:3-4` | **F2** (`b556`) |
| Vigência escrita em código (`675c`, `b25f`) | `features/accounting/**` | **fora**: espera o F-ML-0 do `LEGAL-REGRAS` (pedido da tarefa; ADR §5 linha F3) |

**Prova da `0d37` ao fim da F3.** O `comoProvar` dela é uma regra *"`features/legalParameters/**` não importa
`features/accounting/**` nem `features/dp/**`"* que *"falharia hoje em 3 arquivos"*. Ao fim da F3 restam 2 arquivos e 3
arestas: `LegalParameterDto.ts:2`, `LegalParameterService.ts:3` e `:4`, todas da F2. O F-F3-3 decide como a regra nasce com
esse resíduo nomeado.

---

## 1. Fatos lidos que o desenho respeita

1. **O formato é validado em três lugares:** no `propose`, fora da tx (`:215`); no `publish`, dentro da tx (`:270`); e no
   CLI, sobre as linhas `PUBLISHED` (`:160-170`). O CLI só lê e sai 1 se houver linha fora do formato. Ele não chama o
   `formatoLinha.ts` direto: chama o serviço.
2. **A regra de hoje vê uma linha só:** `Regra.checar(l: LinhaParaFormato)` (`:155-160`). Nenhuma regra lê outra tabela.
3. **Sete arquivos de produção fora da plataforma importam do `formatoLinha.ts`.**
   - `accounting/models/FixedAsset.model.ts:7`: `DepreciacaoAnexoJson`.
   - `accounting/models/meiAnexoXi.ts:7`: `MeiAnexoXiJson`.
   - `accounting/models/taxAssessmentParams.ts:11`: o tipo `NomeCodigoReceita`.
   - `dp/models/escala.ts:11`: `DIAS_SEMANA`.
   - `dp/models/folha/fracao.ts:9`: o tipo `FOLHA_REGRA_CHAVES_TEXTO`.
   - `dp/models/parametrosFolha.ts:11`: `InssEmpregadoFaixaJson`.
   - `dp/models/regrasFolha.ts:12-16`: `DpCategoriaEncargoJson`, `FOLHA_REGRA_CHAVES_TEXTO` e os dois tipos de chave.

   Mais cerca de 30 testes chamam `erroDeFormato(l)` (grep de 24/11). Todos esses importadores são código do centro
   (legado BR fora de `paises/`), então **não podem** importar `paises/br/**` (`P1`, R3).
4. **Leitores de cada tabela:** grep de 24/11 por literal `'<TABELA>'` em produção fora da plataforma. Isto é
   localização, não leitura.
   - Só a contabilidade lê 33 tabelas (`lib/` puro também lê algumas).
   - O DP lê `INSS_EMPREGADO`, `ESOCIAL_CATEGORIA`, `ESOCIAL_MOTIVO_AFASTAMENTO`, `FOLHA_REGRA`, `DP_CATEGORIA_ENCARGO` e
     `ESOCIAL_TIPO_DEPENDENTE`. Para `ESOCIAL_NATUREZA_RUBRICA` e `ESOCIAL_INCIDENCIA_RUBRICA` não apareceu literal; o
     comentário do enum (`legalParameter.ts:71-73`) dá o cadastro do DP como consumidor.
   - **Dois domínios leem cinco tabelas:** `SALARIO_MINIMO`, `IRRF_PF_MENSAL` e `ENCARGO_FOLHA` (contabilidade e DP);
     `FERIADO_NACIONAL` e `FERIADO_LOCAL` (contabilidade e `packages`).
5. **O tipo `LegalParameterTabela`** aparece em 5 arquivos de produção fora da plataforma (`SimplesApuracaoService`,
   `TaxSimulationService`, `WithholdingService`, `dp/models/parametrosFolha.ts`, `dp/models/regrasFolha.ts`) e em 8 testes.
6. **O front copia o enum:** `my-app/features/accounting/lib/legalParameters.ts:9-14` tem
   `LEGAL_PARAMETER_TABELAS … satisfies readonly ProposeLegalParameterInput['tabela'][]`, e o tipo gerado
   (`LegalParameterDto.gen.ts:4`) é a união dos 46 nomes.
7. **`lib/factory.ts` é o único arquivo de `lib/` que pode importar lógica de feature** (`X1`). Um arquivo em
   `paises/<cc>/legalParameters/` conta como lógica de feature (`FEATURE_LOGIC` só exclui `models/`), então só a factory e
   os testes o importam. Teste unitário que importa `lib/factory` já existe (`crmController.test.ts` e outros).
8. **Nenhuma regra de camada cobre `paises/<cc>/legalParameters/`.** `L6` casa só `/(models|dtos)/`, então hoje um arquivo
   nessa pasta poderia importar um repositório sem reprovação.

---

## 2. Ordem e precondições

- **Antes de:** ciclo PR-0 e ponte PR-P0. F-PBA-7 (a) diz *"a F3 … entra antes"*, a fatia inteira. Por isso os dois PRs
  da F3 (§3) entram antes desses dois.
- **Depois de, ou junto com:** a F0 (guarda `P1`, `P2`, G1–G5). Ela é item 0 do PR-0 do montador, que não está aberto em
  24/11. Ver F-F3-4.
- **Independente de:** F1 (razão × Lalur), F2 (primitivas) e `LEGAL-REGRAS`.
- **Não muda o banco:** a coluna `LegalParameter.tabela` é `String` (`schema.prisma:3641`). Nenhuma linha muda; não há
  migração nem semente nova.

---

## 3. Checklist (2 PRs; cada item testável sozinho)

Os nomes do contrato novo vão em inglês (F-PBA-1 a). Os campos da linha seguem os do model existente (`chave`,
`discriminador`, `valorInt`…), porque completam um conjunto que já existe.

### PR-F3-0 — contrato, registro da borda e composição na factory

0. **Guarda, se o F-F3-4 for (a):** o item 0 do ADR §3 inteiro (`P1`, `P2`, G1–G5 e a prova por plantio 1–5), copiado do
   ADR sem mudança. No ramo (b) este item não existe e o PR espera o PR-0 do montador.
1. **Contrato do registro** em `features/legalParameters/models/formatRegistry.ts` (plataforma, folha `L6`), com o schema
   do §4.1. É função pura e só importa `zod` e `./legalParameter`. **Teste:** dado um registro de brinquedo com a tabela
   `T` (`value: 'int'`), `formatError({ tabela: 'T', chave: 'X', valorTexto: 'a' })` devolve
   `T: o valor desta tabela é valorInt.`, o mesmo texto de hoje (`formatoLinha.ts:490`).
2. **Composição validada:** `createFormatRegistry(registrations)` recusa com erro nomeado
   (`LegalParameterFormatRegistryError`):
   - (i) duas registrações para a mesma `table`;
   - (ii) `requires` que aponta para tabela não registrada;
   - (iii) `country` fora de `^[a-z]{2}$`;
   - (iv) `domain` vazio.

   **Teste:** um caso por recusa. A lista vem de fora (construtor), nunca de `register()` chamado na importação
   (`ADR-DOMAIN-MOTOR-rejected` §3: composição fixa no código).
3. **Arquivos de registro da borda.** Cada um exporta uma constante `readonly LegalParameterFormatRegistration[]`:
   - `features/accounting/paises/br/legalParameters/index.ts`: as tabelas da contabilidade, divididas por área em
     arquivos irmãos (`simples.ts`, `ibsCbs.ts`, `retencoes.ts`, `documentosFiscais.ts`, `calendario.ts`…). A divisão é
     livre no PR.
   - `features/dp/paises/br/legalParameters/index.ts`: as tabelas do DP.

   A distribuição das 46 tabelas segue a tabela do §5, com o F-F3-2 para as cinco compartilhadas. Cada regra é **a mesma
   de hoje**, movida: mesmo predicado e mesma mensagem.
4. **Fallback vira registro explícito.** As 6 tabelas sem regra (§0.2) ganham registração, sem mudança de comportamento.
   O texto de `TAX_ASSESSMENT/ARREDONDAMENTO` e as chaves e discriminadores de `PIS_COFINS` vão para o registro.
   `erroDoFormato` (`LegalParameterService.ts:37-47`) e `TEM_REGRA_DE_FORMATO` somem. **Teste:** as linhas de
   `TAX_ASSESSMENT` e `PIS_COFINS` da semente passam, e `PIS_COFINS` com discriminador `X` dá o texto de hoje (`:44`).
5. **Símbolos importados pelo centro descem para o leitor.** O destino de cada um está no §6. A regra é: o schema que um
   arquivo do centro lê mora no `models/` desse domínio, e o arquivo de `paises/br/legalParameters/` só o importa e o
   registra (borda → centro, permitido pela R3). O que nenhum arquivo do centro importa mora no arquivo de registro. **Não
   entra nenhum arquivo no escopo `LEGADO_BR`.** **Teste:** `npm run check:arch` exit 0, com o baseline igual ao da F0
   (27 ou o número que a F0 trouxer).
6. **Uma fonte de composição.** O `lib/factory.ts` exporta `LEGAL_PARAMETER_FORMATS` (lista fixa: os registros da
   contabilidade BR e do DP BR) e o passa ao construtor do `LegalParameterService`, como 5º argumento depois do
   `recalcJobRepo`. Os testes transversais (itens 8 e 9) importam essa mesma constante, então uma tabela fora da factory
   não passa no teste. Os testes de domínio podem montar o registro só do próprio domínio.
7. **O serviço usa o registro:**
   - `propose` e `publish` chamam `registry.formatError(linha, ctx)`;
   - `publish` monta o `ctx` com as linhas lidas **na mesma tx** (gate autoritativo dentro da tx);
   - `propose` lê pelo repositório, fora da tx, como hoje;
   - `linhasPublicadasForaDoFormato` monta o `ctx` com o conjunto publicado inteiro.

   **Teste:** com um registro de brinquedo em que `B.requires = ['A']`, o `publish` de uma linha de `B` cuja checagem
   cruzada falha dá 400, e o `ctx` recebido traz as linhas de `A` lidas pelo `tx` (repositório falso que registra o `tx`
   usado).
8. **Paridade:** os ~30 testes que chamam `erroDeFormato` passam a chamar `formatError` do registro composto (item 6).
   Asserções e mensagens não mudam, só o import. **Teste:** a suíte desses arquivos verde, sem mudar nenhum `expect`. O
   diff de cada teste é só a linha de import e a construção do registro.
9. **Cobertura do catálogo:** todo nome do catálogo (enum, ou o registro no ramo (a) do F-F3-1) tem exatamente uma
   registração, e toda registração tem nome no catálogo. **Teste:** igualdade de conjuntos, e o
   `expect(...).toHaveLength(46)` (`legalParameter.test.ts:94`) continua passando.
10. **CLI sem mudança de interface:** `checkLegalParamsFormatoCli` chama o mesmo método do serviço. **Teste:** o
    `checkLegalParamsFormatoCli.test.ts` de hoje, intocado, verde. Mais um caso novo: uma linha publicada de `B` cuja
    dependência `A` foi revogada sai 1 (a checagem cruzada também roda no CLI).
11. **`formatoLinha.ts` apagado.** A plataforma não importa mais nenhum dos 7 modelos. **Teste:**
    `grep -rn "from '../../accounting\|from '../../dp" server/src/features/legalParameters --include=*.ts | grep -v __tests__`
    devolve só `LegalParameterDto.ts:2` e `LegalParameterService.ts:3-4` (resíduo da F2).
12. **Regra de camada para a pasta nova (F-F3-3):** a `L6` passa a casar `paises/[^/]+/legalParameters/`, e o registro
    fica folha como `models/`. No ramo (b) do F-F3-3 este item vira teste de grep; no (c), espera a F2. **Prova por plantio:** um `paises/br/legalParameters/__sonda.ts` que importa
    `features/accounting/repositories/X` dá exit 1 em `L6`; sem o plantio, exit 0.

### PR-F3-1 — nomes de tabela e guarda da plataforma (o conteúdo depende do F-F3-1 e do F-F3-3)

13. **Ramo (a) do F-F3-1, nomes no registro.**
    - O DTO troca `z.enum(LEGAL_PARAMETER_TABELAS)` por `z.string().regex(/^[A-Z][A-Z0-9_]{1,63}$/)`.
    - O serviço recusa tabela fora do registro com 400 `PARAMETRO_LEGAL_TABELA_DESCONHECIDA`, no `propose`, no `list`
      (filtro) e no `vigente`. O código segue o conjunto que já existe (`PARAMETRO_LEGAL_AUSENTE`,
      `PARAMETRO_LEGAL_ILEGIVEL`), pelo F-PBA-1 (a): erro novo de entidade antiga completa o conjunto.
    - Nasce `GET /api/legal-parameters/tabelas`, que devolve `{ tabela, dominio, pais, tipoValor }[]` por
      Route → Controller → Service, sem repositório (o dado vem do registro). Qualquer usuário autenticado lê, a mesma
      policy do `list`. Subpath e chaves seguem o recurso antigo (F-PBA-1 a). O conjunto de subpaths é misto
      (`/vigente`, `/recalc-jobs`); `tabelas` segue o campo `tabela` do mesmo recurso, e `tipoValor` segue o formulário
      do front (`my-app/features/accounting/lib/legalParameters.ts:62`).
    - `LEGAL_PARAMETER_TABELAS`, `TABELAS_MIGRADAS` e o tipo `LegalParameterTabela` somem da plataforma. As funções do
      lookup (`linhaLegalVigente`, `linhasVigentesDaTabela`, `exigirLinhaVigente`, `fotografia`) passam a aceitar
      `string`. Cada domínio declara os próprios nomes `as const` ao lado do leitor, com tipo próprio
      (`AccountingLegalTable`, `DpLegalTable`), e os 5 arquivos do fato 5 trocam o tipo.
    - `aquecer` e o CLI iteram sobre `registry.tables()`.

    **Gates:**
    - snapshot de DTO (`legalParameters/dtos/__tests__/__dto-shapes__.json`) e o `.gen.ts` do front regenerados;
    - guarda de path-count do openapi, com `docs.paths.ts` e `public/openapi.json` (+1 path);
    - paridade i18n, só se a mensagem do 400 for para o usuário (o padrão da casa é mensagem de servidor em pt).

    **Teste:** `propose` com `tabela: 'NAO_EXISTE'` dá 400 com o código; `GET /tabelas` devolve 46 itens, cada um com
    `pais: 'br'`.

    **Ramo (b) do F-F3-1:** este item não existe. O enum fica em `legalParameter.ts`, e o ciclo e a ponte acrescentam os
    seus nomes lá (os write-sets deles já preveem isso).
14. **Guarda da plataforma, pelo ramo do F-F3-3.** No ramo (a), regra nova `LP1-legal-params-platform-not-domain` no
    `.dependency-cruiser.cjs`: de `^src/features/legalParameters/` (não teste) para `^src/features/(?!legalParameters/)`,
    com `pathNot` nomeando as 3 arestas da F2 (escopo que só encolhe, comentário com a fatia F2 e a lacuna `b556`).
    **Prova por plantio:** `features/legalParameters/models/__sonda.ts` importando `features/dp/models/vinculo` dá exit 1
    em `LP1`; sem o plantio, exit 0. É o `comoProvar` da `0d37`, com o resíduo nomeado.

---

## 4. Contratos (esboço materializável)

### 4.1 Registro (plataforma, `features/legalParameters/models/formatRegistry.ts`)

```ts
import type { LinhaLegal } from './legalParameter';

/** A linha como a proposta e a publicação a enxergam (hoje `LinhaParaFormato`, formatoLinha.ts:30-37; sobe para cá). */
export interface LinhaParaFormato {
  tabela: string;               // ramo (b) do F-F3-1: LegalParameterTabela
  chave: string;
  discriminador?: string | null;
  valorInt?: number | null;
  valorTexto?: string | null;
  valorJson?: unknown;
  vigenteDesde?: string;        // novo: a checagem cruzada precisa da vigência da linha (§4.2)
  vigenteAte?: string | null;
}

export type LegalParameterValueKind = 'int' | 'text' | 'json';

/** O que a checagem cruzada pode ler: só linhas em vigor (`linhasEmVigor`) das tabelas declaradas em `requires`. */
export interface FormatCheckContext {
  rowsInForce(table: string): readonly LinhaLegal[];   // tabela fora de `requires` ⇒ throw (programação)
}

export interface LegalParameterFormatRegistration {
  table: string;                // nome da tabela (catálogo: F-F3-1)
  domain: string;               // 'accounting' | 'dp' | … (pasta de features/)
  country: string;              // ISO 3166-1 alfa-2 minúsculo ('br'); dado, sem branch no núcleo (cf. F-ML-13)
  value: LegalParameterValueKind | ((l: LinhaParaFormato) => LegalParameterValueKind);
  /** Erro em português, ou null. Mesmo contrato do `checar` de hoje. */
  check(l: LinhaParaFormato): string | null;
  /** Checagem entre tabelas (ponte do DP, PR-P1 item 7). Ausente = só a linha. */
  requires?: readonly string[];
  checkAgainst?(l: LinhaParaFormato, ctx: FormatCheckContext): string | null;
}

export interface LegalParameterFormatRegistry {
  tables(): readonly { table: string; domain: string; country: string; value: LegalParameterValueKind | 'mixed' }[];
  has(table: string): boolean;
  /** null = no formato. Tabela não registrada ⇒ mensagem "tabela sem formato registrado" (não deveria chegar: o DTO ou o 400 do item 13 barra antes). */
  formatError(l: LinhaParaFormato, ctx?: FormatCheckContext): string | null;
}

export class LegalParameterFormatRegistryError extends Error {}   // composição inválida: duplicata, requires órfão, country
export function createFormatRegistry(registrations: readonly LegalParameterFormatRegistration[]): LegalParameterFormatRegistry;
```

**Ordem de `formatError` (preserva a de hoje, `formatoLinha.ts:486-494`):**
1. Tipo do valor ausente ⇒ `"<T>: o valor desta tabela é valorInt|valorTexto|valorJson."`
2. `check(l)` ⇒ `"<T>/<chave>: <erro>."`
3. Só se 1 e 2 passarem e houver `ctx` e `checkAgainst`: `checkAgainst(l, ctx)` ⇒ `"<T>/<chave>: <erro>."`
   **Sem `ctx`, a checagem cruzada não roda.** Os testes de paridade (item 8) chamam sem `ctx` e continuam iguais.

### 4.2 Como a checagem cruzada recebe as outras linhas

| Onde | De onde vêm as linhas de `requires` | Data |
|---|---|---|
| `propose` | `repo.findPublished(requires)`, fora da tx (como o `exigirFormato` de hoje) | a vigência da linha proposta (F-F3-5) |
| `publish` | o mesmo, **pelo `tx`** (gate dentro da tx, server/CLAUDE.md gate 5) | idem |
| CLI | o conjunto `PUBLISHED` inteiro que o método já lê (`:162`) | idem |

O `ctx` aplica `linhasEmVigor` (L-7: substituída não vale; revogada não conta). **O que fica fora:** revogar a linha `A`
não reprova na hora a linha `B` publicada que dependia dela. Quem acusa é o CLI (item 10) e, na ponte, o leitor do DP vira
pendência (`enquadramentoNaCompetencia`, PR-P1 item 9). A F3 não bloqueia o `revoke` por dependência; isso seria um gate
novo no `revoke`, fora do pedido.

### 4.3 O que os dois consumidores escrevem (forma do registro deles)

```ts
// CICLO-FISCAL PR-0 — features/accounting/paises/br/legalParameters/prazoObrigacao.ts
import { REGRAS_PRAZO } from '../models/cicloFiscal';               // borda → borda, mesmo país
export const PRAZO_OBRIGACAO_FORMAT: LegalParameterFormatRegistration = {
  table: 'PRAZO_OBRIGACAO', domain: 'accounting', country: 'br', value: 'text',
  check: (l) => /* chave = obrigação; discriminador = <modalidade>[@<codMun 7 dígitos>]; valorTexto ∈ REGRAS_PRAZO */ null,
};
// entra no index.ts da contabilidade BR; a factory não muda (a lista já inclui o index).

// PONTE DP PR-P0/PR-P1 — features/dp/paises/br/legalParameters/formatosEncargos.ts
export const FORMATOS_ENCARGOS: readonly LegalParameterFormatRegistration[] = [
  { table: 'RAT_ALIQUOTA', domain: 'dp', country: 'br', value: 'int', check: /* GRAU_1..3, bp 0..10000 */ },
  { table: 'FAP_LIMITES', domain: 'dp', country: 'br', value: 'int', check: /* MIN_X10000|MAX_X10000, 1..30000 */ },
  { table: 'TERCEIROS_FPAS', domain: 'dp', country: 'br', value: 'json', check: /* totalBp = soma */ },
  { table: 'RAT_GRAU_ESTABELECIMENTO', domain: 'dp', country: 'br', value: 'int', check: /* CNPJ_REGEX, 1..3 */,
    requires: ['RAT_ALIQUOTA'], checkAgainst: (l, ctx) => /* existe GRAU_<valorInt> em vigor (F-F3-5) */ null },
  { table: 'FAP_ESTABELECIMENTO', domain: 'dp', country: 'br', value: 'int', check: /* CNPJ, inteiro */,
    requires: ['FAP_LIMITES'], checkAgainst: /* MIN ≤ valorInt ≤ MAX */ },
  { table: 'FPAS_EMPRESA', domain: 'dp', country: 'br', value: 'text', check: /* raiz 8, FPAS 3 dígitos */,
    requires: ['TERCEIROS_FPAS'], checkAgainst: /* existe linha chave = valorTexto */ },
];
```

`FPAS_EMPRESA` tem `valorTexto` e, opcionalmente, `valorJson` (`codigoTerceiros`). O `value` diz qual é obrigatório
(`'text'`); o `check` valida o JSON quando ele vem. É o mesmo padrão das regras de hoje.

### 4.4 Relação com o `LEGAL-REGRAS` (ML-9)

O ML-9 é um registro `DOMINIOS_DE_REGRA` por domínio, chaveado por `(jurisdicao, chave)`, com F-ML-0 pendente. O contrato
daqui tem `domain` e `country` como dado, e o motor, se nascer, registra o formato da `LEI_REGRA` como mais uma
registração. A F3 não cria vocabulário, contexto nem regra, e nada aqui espera o F-ML-0.

---

## 5. Dono de cada tabela (46; ramo recomendado do F-F3-2)

| Domínio (`features/<d>/paises/br/legalParameters/`) | Tabelas |
|---|---|
| `accounting` (33 + 5 compartilhadas) | `TAX_ASSESSMENT`, `CSLL_ALIQUOTA`, `CODIGO_RECEITA`, `PIS_COFINS`, `PIS_COFINS_MONOFASICO_NCM`, `CST_PIS_COFINS`, `CFOP_IMOBILIZADO`, `NFE_CSTAT_AUTORIZADA`, `OBRIGACAO_REGIME`, `LC116_SERVICO`, `ISS_LIMITE`, `DEPRECIACAO_ANEXO_III`, `LEIAUTE_SPED`, `SIMPLES_ANEXO_FAIXA`, `SIMPLES_ANEXO_REPARTICAO`, `SIMPLES_TETO_ISS`, `SIMPLES_ENQUADRAMENTO`, `SIMPLES_LIMITE`, `SIMEI_VALOR`, `MEI_ANEXO_XI`, `IRRF_DISTRIBUICAO`, `TJLP`, `IBS_CBS`, `IBS_CBS_USO_CONSUMO`, `IBS_CBS_PROVISORIA`, `RETENCAO`, `RETENCAO_CODIGO`, `NATUREZA_RENDIMENTO`, `ISS_TRANSICAO`, `NFCE_LIMITE`, `INUT_NAO_SE_APLICA`, `ICMS_ST_NCM_UF`, `IBS_CBS_REDUCAO_NBS`; **compartilhadas (F-F3-2):** `FERIADO_NACIONAL`, `FERIADO_LOCAL`, `SALARIO_MINIMO`, `IRRF_PF_MENSAL`, `ENCARGO_FOLHA` |
| `dp` (8) | `INSS_EMPREGADO`, `ESOCIAL_CATEGORIA`, `ESOCIAL_NATUREZA_RUBRICA`, `ESOCIAL_INCIDENCIA_RUBRICA`, `ESOCIAL_MOTIVO_AFASTAMENTO`, `ESOCIAL_TIPO_DEPENDENTE`, `FOLHA_REGRA`, `DP_CATEGORIA_ENCARGO` |

33 + 5 + 8 = 46. Conferir a divisão no PR contra o grep do fato 4, que é localização e não leitura.

**Dono** quer dizer só quem declara o formato. Qualquer domínio continua lendo qualquer tabela pela plataforma (lookup e
fotografia), como hoje.

---

## 6. Destino de cada símbolo exportado do `formatoLinha.ts`

| Símbolo | Importado por (produção, fora da plataforma) | Destino |
|---|---|---|
| `LinhaParaFormato` | só testes | `legalParameters/models/formatRegistry.ts` (§4.1) |
| `erroDeFormato`, `TEM_REGRA_DE_FORMATO` | `LegalParameterService`; testes | substituídos por `registry.formatError` / `registry.has` |
| `NOMES_CODIGO_RECEITA`, `NomeCodigoReceita` (+ a constante privada) | `accounting/models/taxAssessmentParams.ts:11` | `accounting/models/taxAssessmentParams.ts` |
| `DepreciacaoAnexoJson`, `DEPRECIACAO_ANEXO_III_FONTES` | `accounting/models/FixedAsset.model.ts:7` | `accounting/models/FixedAsset.model.ts` (ou arquivo irmão em `accounting/models/`) |
| `MeiAnexoXiJson` | `accounting/models/meiAnexoXi.ts:7` | `accounting/models/meiAnexoXi.ts` |
| `ObrigacaoRegimeJson` | testes (`ibsCbsPr5`, `reinfPr3Matriz`) | `accounting/models/obrigacoesPorRegime.ts` (já é de onde vêm `ORDEM_OBRIGACOES` e `STATUS_OBRIGACAO`) |
| `InssEmpregadoFaixaJson` | `dp/models/parametrosFolha.ts:11` | `dp/models/parametrosFolha.ts` |
| `DIAS_SEMANA` | `dp/models/escala.ts:11` | `dp/models/escala.ts` |
| `FOLHA_REGRA_CHAVES_INT`, `FOLHA_REGRA_CHAVES_TEXTO`, `FolhaRegraChaveInt`, `FolhaRegraChaveTexto`, `DpCategoriaEncargoJson` | `dp/models/regrasFolha.ts:12-16`, `dp/models/folha/fracao.ts:9` | `dp/models/regrasFolha.ts` (ou `dp/models/folhaRegraCatalogo.ts`, se o tamanho pedir; conferir `X3` sem ciclo com `escala`, `vinculo`, `ferias`) |
| `NcmMonofasicoJson`, `Lc116ServicoJson`, `EsocialCategoriaJson`, `EsocialNaturezaRubricaJson`, `EsocialDescricaoJson` | nenhum fora da plataforma | o arquivo de registro da borda |

Os schemas que hoje vêm de `accounting/models/{simplesCalc,retencaoParams,segregacaoNcm,ibsCbsParams,regimeEmpresa}`
continuam onde estão. Só quem os importa muda: deixa de ser a plataforma e passa a ser a borda.

---

## 7. Forks — RATIFICAÇÃO PENDENTE

A recomendação é a estrutural (D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL). Nenhum fork se ratifica nesta sessão.

| Fork | Evidência | Caminhos | Recomendação | Trava |
|---|---|---|---|---|
| **F-F3-1** Onde moram os **nomes** das tabelas | `LEGAL_PARAMETER_TABELAS` (`legalParameter.ts:9-87`) lista 46 nomes brasileiros, e o DTO os fecha (`:10`). O ciclo e a ponte deixaram em aberto (*"se a F3 mantiver o enum central…"*). Raio lido: DTO, `__dto-shapes__.json`, `LegalParameterDto.gen.ts`, a cópia do front com `satisfies`, `toHaveLength(46)`, `aquecer`, CLI, o tipo em 5 arquivos de produção + 8 testes | **(a)** o registro é o catálogo. DTO com `string` + regex, 400 `PARAMETRO_LEGAL_TABELA_DESCONHECIDA` no serviço, `GET /legal-parameters/tabelas`, tipo por domínio (item 13). O front perde a união no tipo gerado e continua com a lista local até um FE-INCR ler o `GET /tabelas` (vai à caixa). **(b)** o enum de nomes fica central na plataforma, que conhece os nomes mas não os formatos. O ciclo e a ponte põem `PRAZO_OBRIGACAO` e as 6 da ponte no enum (linhas já previstas nos write-sets deles). Front e DTO sem mudança. **(c)** catálogo composto em `lib/` que importa os nomes dos domínios: **desaconselhado**, porque a plataforma passaria a depender da borda por intermédio, contornando a `P1` sem reprovar | **(a).** É a causa raiz da `0d37`: nome de tabela brasileira é dado do país (R2 b). Com (b), a plataforma continua listando `ESOCIAL_*` e `SIMEI_VALOR`, e cada tabela nova de país edita a plataforma. O custo de (a) é um path a mais, o contrato do front e o tipo em 13 arquivos, num PR próprio (PR-F3-1). (b) é alternativa válida e deixa aberto só o catálogo de nomes | PR-F3-1 inteiro; a linha `legalParameter.ts` dos write-sets do ciclo PR-0 e da ponte PR-P0 (§9) |
| **F-F3-2** Dono das 5 tabelas que dois domínios leem | Fato 4: `SALARIO_MINIMO`, `IRRF_PF_MENSAL`, `ENCARGO_FOLHA` (contabilidade e DP); `FERIADO_NACIONAL`, `FERIADO_LOCAL` (contabilidade e `packages`) | **(a)** o dono é o domínio que a criou e cuja regra está escrita hoje: a contabilidade para as cinco (pelos comentários do enum, `legalParameter.ts:24-67`: `ENCARGO_FOLHA` no `EFICIENCIA-FISCAL` PR-3, `IRRF_PF_MENSAL` no `RETENCOES-FONTE` PR-1, `SALARIO_MINIMO` no `SIMPLES-NACIONAL` PR-1, `FERIADO_NACIONAL` no `LEGAL-PARAMS` e `FERIADO_LOCAL` no F-E4-1). Ler continua livre. **(b)** dono pelo **conceito**: `SALARIO_MINIMO`, `ENCARGO_FOLHA` e `IRRF_PF_MENSAL` para o DP (são da folha); feriados para a contabilidade. **(c)** uma pasta de país da própria plataforma (`legalParameters/paises/br/`) para as compartilhadas | **(a).** O registro só decide quem valida o formato, e mudar de dono hoje é movimento sem ganho: quem lê não muda. (b) é defensável para `ENCARGO_FOLHA` e pode ser feito na F7 (DP existente), quando o DP mudar de pasta. (c) põe país na plataforma, que é o que a F3 tira | item 3 (distribuição) |
| **F-F3-3** Guarda mecânica da plataforma | `0d37`, `comoProvar`: *"Regra de check:arch … falharia hoje em 3 arquivos"*. Ao fim da F3 restam 3 arestas, todas da F2 (§0.2). `ADR-ARCH-BOUNDARIES` §5: regra nova é emenda | **(a)** duas mudanças no `check:arch`: a regra `LP1` no PR-F3-1, com as 3 arestas da F2 nomeadas num `pathNot` que só encolhe (a F2 o esvazia), e a `L6` casando também `paises/<cc>/legalParameters/` no PR-F3-0 (fato 8: a pasta que o ciclo e a ponte escolheram não é subpasta de camada, e sem isso o registro poderia importar repositório). **(b)** sem regra no `check:arch`, com testes-guarda de grep em `legalParameters/__tests__/`. **(c)** as regras só nascem na F2, sem exceção | **(a).** É o gate estático da exceção de 13/10 (lê o código como o `tsc`, sem bancada nem rodada) e prova a `0d37` já, com o resíduo nomeado. (b) é um teste que ninguém generaliza para o próximo domínio. (c) deixa a F3 sem prova mecânica por dois meses | itens 12 e 14 |
| **F-F3-4** A F3 cria a primeira pasta `paises/` antes da guarda | ADR §3: a F0 é *"o item 0 do primeiro PR de código, entre os cinco BRIEFs emendados, que receber `executa`"* (o PR-0 do montador). A F3 não é um dos cinco. A cédula diz *"ou do primeiro PR de código emendado que andar antes"*. Em 24/11 não existe pasta `paises/` | **(a)** se o PR-F3-0 andar antes do PR-0 do montador, ele carrega o item 0 (F0) inteiro, e o montador o recebe pronto. Estende a regra do ADR §3 para *"o primeiro PR de código que criar `paises/`"*. **(b)** o PR-F3-0 espera o PR-0 do montador mergear, e com ele o ciclo PR-0 e a ponte PR-P0 também esperam. **(c)** o PR-F3-0 anda sem guarda: os arquivos novos de `paises/` só são importados pela factory, e a `P1` chega depois | **(a).** A pasta não nasce sem a guarda que a define, e a F3 não fica refém da ordem do montador. (c) também é segura neste PR, porque o centro não importa a borda, mas abre o precedente de pasta de país sem guarda. (b) é segura e atrasa a fila do ciclo e da ponte | item 0; a ordem do §2 |
| **F-F3-5** Em que datas a checagem cruzada vale | Ponte §5.2: *"FAP entre `FAP_LIMITES` vigentes"*, *"valorInt 1..3 (∈ chaves de `RAT_ALIQUOTA`)"*, *"FPAS com linha em `TERCEIROS_FPAS`"*. A linha dependente tem vigência própria (FAP anual) | **(a)** a dependência tem de valer em **toda** a vigência da linha: cada versão em vigor de `requires` que cruza `[vigenteDesde, vigenteAte]` passa na checagem, e existe uma em `vigenteDesde`. **(b)** só em `vigenteDesde`. **(c)** só na data da publicação (hoje) | **(a).** Uma linha com vigência de um ano não pode passar por um limite que muda no meio do ano. O custo é iterar as versões que cruzam o intervalo. (b) deixa passar o FAP de 2027 contra o limite de 2026 se o limite mudar em março. (c) mistura a data da publicação com a do fato | itens 7 e 10; o `checkAgainst` da ponte PR-P1 |

---

## 8. Pendente de validação externa

Nenhuma. A F3 move regras sem mudar o conteúdo: mesmo predicado, mesma mensagem. O conteúdo legal de cada tabela segue com
o dossiê e o BRIEF que o criou, e o das tabelas novas, com o ciclo e a ponte.

## 9. O que vale nos write-sets do ciclo PR-0 e da ponte PR-P0 (este BRIEF não os edita)

| Linha do write-set deles | F-F3-1 (a) | F-F3-1 (b) |
|---|---|---|
| ciclo PR-0: `server/src/features/legalParameters/models/legalParameter.ts (nome da tabela, só se a F3 mantiver o enum central)` | **não se aplica** (o nome vem do registro) | aplica: + `PRAZO_OBRIGACAO` no enum |
| ciclo PR-0: `paises/br/legalParameters/prazoObrigacao.ts` | aplica, e entra no `index.ts` da contabilidade BR | aplica |
| ponte PR-P0: `legalParameters/models/legalParameter.ts` e `legalParameters/dtos/__tests__/__dto-shapes__.json` | **não se aplicam** (DTO com `string`; o snapshot não muda por tabela nova) | aplicam: + 3 nomes no PR-P0, + 3 no PR-P1, snapshot regenerado |
| ponte PR-P0: `features/dp/paises/br/legalParameters/formatosEncargos.ts` | aplica, e entra no `index.ts` do DP BR | aplica |
| ponte PR-P0 ramo (b) do F-PBA-7: `formatoLinha.ts` | **morto**: o F-PBA-7 foi (a) e o arquivo some na F3 | morto |

No ramo (a), o snapshot do front (`.gen.ts`) também deixa de mudar por tabela nova, e o front ganha a tabela nova pelo
`GET /tabelas` quando o FE-INCR existir.

## 10. Insumos ausentes

- O conteúdo de cada uma das 40 regras não foi relido regra a regra. O BRIEF só exige movê-las iguais, e a paridade
  (item 8) é o oráculo.
- O `docs.paths.ts`/`openapi.json` e a guarda de path-count não foram lidos. Ramo (a) do F-F3-1: conferir no PR-F3-1.
- O `test/helpers/legalParams.ts` e o `templateDbSeeds.test.ts` foram lidos só no cabeçalho. Conferir se algum usa o enum
  (o write-set da ponte cita o primeiro).
- Os leitores das 46 tabelas foram localizados por grep de literal, não lidos (fato 4).
- O efeito de importar `lib/factory` nos ~30 testes de paridade (tempo de carga) não foi medido. Alternativa no PR: cada
  domínio exporta o seu `index.ts`, e o teste transversal monta a união igual à da factory, com um teste que compara as
  duas listas.

## 11. Achados fora de escopo (na caixa)

- `L-20261124-043454-0e31` (feature): o painel do front lista as tabelas de uma cópia local do enum. Tabela nova do BE
  não aparece, e no ramo (a) do F-F3-1 a cópia perde a checagem de tipo. Deve ler `GET /tabelas` num FE-INCR próprio.
- `L-20261124-043456-a381` (spec): revogar uma linha de que outra depende (`requires`) não reprova nem avisa na hora; só
  o CLI acusa (§4.2).

## 12. Write-set

| PR | Edita / cria |
|---|---|
| PR-F3-0 | `server/src/features/legalParameters/models/formatRegistry.ts` (novo); `server/src/features/legalParameters/models/formatoLinha.ts` (apagado); `server/src/features/legalParameters/services/LegalParameterService.ts`; `server/src/features/accounting/paises/br/legalParameters/**` (novos); `server/src/features/dp/paises/br/legalParameters/**` (novos); `server/src/features/accounting/models/{taxAssessmentParams,FixedAsset.model,meiAnexoXi,obrigacoesPorRegime}.ts`; `server/src/features/dp/models/{escala,parametrosFolha,regrasFolha}.ts`, `server/src/features/dp/models/folha/fracao.ts`; os ~30 testes que importam `formatoLinha` (`server/src/features/{accounting,dp,legalParameters}/**/__tests__/*.test.ts`, `server/src/__tests__/legalParameter*.integration.test.ts`); `server/src/jobs/__tests__/checkLegalParamsFormatoCli.test.ts`; `server/.dependency-cruiser.cjs` (L6; e o item 0 se F-F3-4 a, com `docs/adr/ADR-ARCH-BOUNDARIES.md`) |
| PR-F3-1 | ramo (a) do F-F3-1: `server/src/features/legalParameters/{models/legalParameter.ts,dtos/LegalParameterDto.ts,dtos/__tests__/__dto-shapes__.json,services/LegalParameterService.ts,services/legalParameterCache.ts}`; `server/src/controllers/legalParameterController.ts`; `server/src/routes/legalParameters.ts`; `server/src/routes/docs.paths.ts`; `server/public/openapi.json`; `server/src/features/accounting/services/{SimplesApuracaoService,TaxSimulationService,WithholdingService}.ts`; `server/src/features/dp/models/{parametrosFolha,regrasFolha}.ts`; `my-app/types/contracts/legalParameters/LegalParameterDto.gen.ts`; ramo (a) do F-F3-3: `server/.dependency-cruiser.cjs`, `docs/adr/ADR-ARCH-BOUNDARIES.md` |

**Choke points (PAR-001):** `server/src/lib/factory.ts` (5º argumento do `LegalParameterService` e a constante
`LEGAL_PARAMETER_FORMATS`), `server/.dependency-cruiser.cjs`, `server/src/routes/docs.paths.ts` (PR-F3-1).
`schema.prisma` **não** é tocado.
