# Inventário de regras de domínio regulado e linhagem: imobilizado, depreciação, JCP, distribuição de lucros e e-Lalur (descoberta)

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

> **Parte do tema G.** As outras partes estão em `INVENTARIO-REG.md` (REG-01 a 25, LIN-01 a 06), `INVENTARIO-REG-FECHAMENTO.md`
> (REG-301 a 320, LIN-301 a 307) e `INVENTARIO-REG-CLASSIFICACAO.md` (REG-401 a 418, LIN-401 a 404). Este arquivo usa a faixa
> **REG-201 em diante** e **LIN-201 em diante**. O que ficou de fora está no item 1 do fechamento.

- **Tema:** G, regras de domínio regulado e linhagem de dados. **Prefixo:** REG.
- **Data:** 2026-11-10. **Commit analisado:** `d3cf331e7` (`main` no #1148; branch `claude/implicit-state-machines-inventory-e766ea`).
- **Autorização:** dono, chat, 2026-11-10 ("Sim, complementar G"), repassada pela sessão que coordena.
- **Forma-alvo** (bloco de tema G, copiada por inteiro; o tema não tem campo por repositório): Cada regra em um ponto único,
  identificada pelo ID, com a vigência como dado e não como condicional espalhada; cada valor calculado guarda a regra e a versão
  que o produziram. Tornar explícita uma regra que o código já aplica, sem mudar resultado, é Representação. Mudar qualquer
  resultado calculado é Correção em domínio regulado: só recomendar, com a marca "exige validador e cenário de referência externo".
- **Piso** (bloco de tema G): (a) toda regra aplicada no código que calcula, classifica ou decide algo com efeito contábil, fiscal
  ou legal (alíquota, base de cálculo, adição, exclusão, dedução, compensação, arredondamento, classificação de conta ou de
  natureza, regra que varia por regime ou por período); (b) todo valor calculado que aparece em apuração, relatório, obrigação ou
  documento emitido. Formatação e apresentação ficam abaixo do piso.
- **Natureza:** somente leitura. Este arquivo é o único artefato. Nenhum código, teste, configuração ou dependência foi alterado.
  Nenhum teste, build ou lint foi executado.
- **Limite desta execução:** o inventário registra o que o código **aplica**. Não afirma o que a norma exige, não julga se a regra
  está certa e não usou pesquisa legal (nem `legal.py`, nem web, nem acervo de leis). "Fonte citada" é cópia do que o código ou um
  documento do repositório escreve, com o local: **a citação não foi conferida contra a norma**. Suspeita de divergência está em
  "Questões abertas" como "suspeita a validar", nunca como achado.

## Legenda e método

- `SA/` = `server/src/features/accounting/`; `M/` = `SA/models/`; `Sv/` = `SA/services/`; `R/` = `SA/repositories/`;
  `SL/` = `server/src/features/legalParameters/`; `schema` = `server/prisma/schema.prisma`.
- Abreviações de arquivo: `DS` = `Sv/DepreciationService.ts`; `DRS` = `Sv/DepreciationRateService.ts`;
  `FAS` = `Sv/FixedAssetService.ts`; `FAC` = `Sv/FixedAssetClassService.ts`; `PBR` = `Sv/FixedAssetParteBReader.ts`;
  `FAm` = `M/FixedAsset.model.ts`; `lim` = `M/fixedAssetLimits.ts`; `FAR` = `R/FixedAssetRepository.ts`;
  `ioe` = `M/interestOnEquity.ts`; `IOE` = `Sv/InterestOnEquityService.ts`; `pd` = `M/profitDistribution.ts`;
  `PDS` = `Sv/ProfitDistributionService.ts`; `LS` = `Sv/LalurService.ts`; `Lm` = `M/Lalur.model.ts`; `bF` = `M/lalurBlocoF.ts`;
  `pbB` = `Sv/lalurParteBBalances.ts`; `LR` = `R/LalurRepository.ts`; `TAS` = `Sv/TaxAssessmentService.ts`;
  `ERS` = `Sv/SpedEcfRealGenerationService.ts`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha. **[OBS]** sem ✔: a linha veio de leitor (subagente só com
  `Read`/`Grep`/`Glob`, instruído a copiar o que está escrito, sem classificar) e **não foi reaberta** pela sessão principal.
  **[INF]**: inferido, com a base declarada. "não localizado" = busca feita sem achado; não prova inexistência fora do que foi
  varrido (ver Cobertura).
- **Duas passagens de leitor.** A primeira é a coleta bruta da primeira sessão do tema G (154 linhas, fora do repositório, tratada
  só como pista). A segunda, desta execução, reabriu cada linha da coleta contra o arquivo e devolveu "confere", "linha certa é N"
  ou "difere". Linha marcada **[OBS]** passou pelas duas; onde a segunda corrigiu a primeira, vale a segunda. Das 154 linhas, a
  segunda passagem devolveu "difere" em 10 (A43, B26, C14, C15, D7, D8, D37, D41, D42, D44: local errado, consumidor que existia,
  ou enunciado impreciso) e "linha certa é N" em 5; as fichas já usam a versão corrigida. Os leitores são modelos menores: a
  conferência deles **não** equivale à leitura da sessão principal.
- **Estado da regra:** *validada* = fonte citada no repositório **e** registro de validação no repositório; *assumida* = qualquer
  outro caso. Registro de validação aceito: nota de gate em `docs/plano/gates/` com `estado: "done"` fechada pelo dono. Runbook com
  desfecho em branco, ou com passo assinado só por agente ("AI tester"), **não** conta.
- **Registros de validação localizados para esta parte** (lidos pela sessão principal):
  - gate **D1** `done`, fold de 28/10: "COD_PB_RFB do M010 conferido": a tabela dinâmica da ECF (Leiaute 12) tem 1071 e 2210, e os
    cinco pares linha × conta que `lalurBlocoF.ts` gera existem nela; o mesmo fold marca como **inferido** o sentido "1xxx = saldo
    devedor, 2xxx = saldo credor" e deixa a revisão ao contador [OBS ✔] `docs/plano/gates/D1.md:36-49`. Alcance: os códigos de
    conta e de linha do Bloco F (REG-223.4), não a aritmética.
  - gate **D3b** `done` ("Corpus ECF/Anexo III (fontes oficiais)", #311): registra que o corpus foi trazido ao repositório
    [OBS ✔] `docs/plano/gates/D3b.md:5-7`. Alcance: a origem do arquivo, não a regra que o lê.
  - gates **H1** (PVA em Lucro Presumido) e **H1b** (2ª passada em Lucro Real, 2P-1 a 2P-4): `human-open` [OBS ✔]
    `docs/plano/gates/H1.md:6`, `H1b.md:6`. O código do e-Lalur aponta o PVA do H1b como oráculo de várias regras (REG-220.6, REG-222, REG-223).
    **Não conta como validação.** Gate **H2** (sign-off de browser, com `RUNBOOK-H2-IMOBILIZADO.md`): `human-open` [OBS ✔] `H2.md:6`, `:26`.
- Ficha de regra, campos: Enunciado · Condições e exceções · Vigência · Entradas · Classe · Fonte normativa · Validador · Estado ·
  Cenários de referência. Regras vizinhas do mesmo cálculo estão agrupadas numa ficha, com as sub-regras numeradas (`REG-nnn.k`).
- Ficha de linhagem (`LIN-nnn`), campos: Valor · Origem · Transformações (Etapa | Regra | Local | Evidência) · Dependentes ·
  Recálculo · Registro.
- Itens já fichados nos outros inventários são citados pelo ID de lá (SM-, INV-, SOT-, REG- e os achados F- de cada arquivo, com o
  nome do inventário), sem ficha nova para o mesmo fato.
- **Campos comuns** (valem para toda ficha de regra, salvo o que a ficha disser): *Validador* nenhum; *Estado* assumida;
  *Cenários de referência* nenhum. A coluna "Fonte citada" é cópia do comentário do código, com o local. Os códigos entre
  colchetes ou com prefixo `F-`, `E`, `L-`, "item N", "BRIEF" que aparecem nas citações são referências internas a documentos de
  planejamento do repositório; esta execução **não abriu** esses documentos.

---

# Parte A: imobilizado e depreciação

Para as fichas REG-201 a REG-207: **Classe** contábil, salvo onde a ficha disser fiscal. **Cenários de referência:** nenhum com
esperado de origem externa. A busca por `oráculo|PVA|contador|planilha|externo` nos testes de depreciação e imobilizado não achou
nada [OBS]; o único dado de origem declarada é a fixture do Anexo III ("dados REAIS do fixture do Anexo III (não um exemplo
inventado)" `M/__tests__/FixedAsset.model.test.ts:79` [OBS]), que prova a tabela de taxas, não a quota calculada.

## REG-201 Taxa do bem: de onde vem e com que vigência

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | o catálogo de taxas é a soma de (a) as linhas da tabela de plataforma `DEPRECIACAO_ANEXO_III` vigentes **na data de hoje** e (b) as taxas `CUSTOM` do escopo | "hoje" é o dia civil em America/Sao_Paulo; o comentário diz "Anexo III em vigor HOJE (o catálogo de quem escolhe agora a taxa de um bem novo)" | "BE-INCR-LEGAL-PARAMS PR-3 (item 9, D-3)" `DRS:42` | [OBS ✔] `DRS:62-67`; `SL/models/hoje.ts:6-8` |
| 2 | `resolverTaxa(id)` procura primeiro nas `CUSTOM` do escopo e depois no Anexo vigente hoje; não achou → 404 | nenhum chamador passa data: a data é `hojeDateOnly()` dentro do serviço. A data de aquisição do bem e a data da nota não entram | — | [OBS ✔] `DRS:69-75`; chamadores [OBS] `FAS:96`, `:156` |
| 3 | no cadastro, a taxa é **copiada** para `annualRateBp` do bem; `rateId` (CUSTOM) ou `legalParameterId` (Anexo) guardam de onde veio; sem `rateId`, vale o `annualRateBp` digitado | `rateId` XOR `annualRateBp` pelo DTO | "PR-3 (L-1)" `FAS:93`; "SNAPSHOT no create (item 4)" schema:2697 | [OBS ✔] `FAS:93-97`, `:112-114`; [OBS] schema:2693-2697 |
| 4 | casamento NCM → taxa por prefixo de dígitos; vence o prefixo mais longo; empate entre taxas diferentes é erro | sem NCM → erro; nenhum prefixo → erro; mesma taxa repetida → a primeira serve | exemplo "8417" no comentário, sem norma | [OBS] `FAm:198-235` |
| 5 | o rascunho de bem que nasce de nota de compra usa o mesmo catálogo e o mesmo casamento por NCM | lê `catalogo(scope, …)`, portanto com a data de hoje | — | [OBS] `Sv/PayableService.ts:1399-1403`, `:1669-1684` |
| 6 | taxa contábil própria (`bookAnnualRateBp`) é opcional, exige justificativa e é proibida em benfeitoria | "a quota POSTADA no razão é sempre a contábil" | "F-FA8 → b, item 12" schema:2677-2678 | [OBS] `FAS:164-166`, `:470-474` |
| 7 | taxa `CUSTOM`: `source='CUSTOM'`, `sourceRow=null`, com `justification`; só `CUSTOM` se oculta (linha do Anexo dá 404) | — | "dono 07/10: só CUSTOM se oculta" `DRS:44-45`; "F-FA10 → a" `DRS:91` | [OBS ✔] `DRS:42-45`, `:85-99` |
| 8 | depois de `ACTIVE`, nenhum caminho muda `annualRateBp`, `bookAnnualRateBp`, `costCents` ou `residualValueCents`: a edição só aceita `PENDING_ACTIVATION` | o `update` do repositório grava por id, sem versão nem status no `where` (INV-16, F-16.4 do `INVENTARIO-INV.md`) | "ACC-016" | [OBS] `FAS:139-141`, `:168-183`; `FAR:110-118` |

- **Vigência:** no catálogo é dado (linha com `vigenteDesde`/`vigenteAte`, REG-01 do `INVENTARIO-REG.md`), mas a data que escolhe a
  linha é **hoje**, não a data do fato. No bem, a taxa é fotografia sem data: "sem vigência" depois do cadastro.
- **Entradas:** tabela `DEPRECIACAO_ANEXO_III`: 220 linhas inseridas pela migração
  `server/prisma/migrations/20261007170000_legal_parameters_v3_depreciacao/migration.sql`, a primeira com `fonte` = "IN RFB
  1.700/2017, Anexo III", `vigenteDesde` = `2017-01-01`, `vigenteAte` nulo [OBS] `:68`. Um teste fala em 222 linhas
  (`SL/__tests__/legalParameter.test.ts:56` [OBS]); a diferença não foi reconciliada. Existe também a fixture
  `SA/fixtures/anexo-iii-in-1700-2017.json` (`"origem": "43557-tabela.html"`, com sha256 e `"geradoPor":
  "scripts/anexo-iii-to-fixture.mjs"` [OBS] `:2-4`). Tabela `depreciation_rates` para as `CUSTOM`.
- **Classe:** fiscal (taxa do Anexo) e contábil (taxa própria).
- **Fonte normativa:** "IN RFB 1.700/2017, Anexo III", no campo `fonte` das linhas e no nome da fixture. **Validador:** nenhum. O
  gate D3b (`done`) registra a chegada do corpus, não a conferência das 220 linhas. **Estado:** assumida.

## REG-202 Quota contábil mensal: base, série, contagem de meses e término

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | base = `costCents − residualValueCents` | residual menor que o custo é conferido no DTO de criação e no `updateAsset`, não no `createAsset` | — | [OBS ✔] `DS:223`; [OBS] `SA/dtos/FixedAssetDto.ts:83-87`; `FAS:159-161` |
| 2 | taxa da série contábil = `bookAnnualRateBp ?? annualRateBp` | — | "item 12" `DS:53` | [OBS ✔] `DS:59` |
| 3 | acumulada até o mês `k` = `floor(base × bp × k ÷ 120000)`, limitada à base | 120000 = 12 × 10000; para taxa que não divide 120000 a acumulada passa da base antes do fim, e o teto corta | "Item 12 (BRIEF)" `FAm:34` | [OBS ✔] `FAm:28-41`; `DS:60` |
| 4 | `k` = meses de `activatedAt` até o fim do mês, **contando os dois extremos**: o mês de ativação e o mês de baixa contam inteiros; não há rateio por dia | — | "item 12: mês de ativação e de baixa contam inteiros" `DS:45-46` | [OBS ✔] `DS:45-50`, `:224` |
| 5 | quota do mês = acumulada(`k`) − acumulada(`k−1`), limitada a `base − acumulado`; menor ou igual a zero → o mês é pulado | — | "item 12/13" `DS:210` | [OBS ✔] `DS:243-246` |
| 6 | o bem vira `FULLY_DEPRECIATED` quando `acumulado + quota == base` (igualdade) | no reparo, quando `acumulada(k) == base` | — | [OBS ✔] `DS:268`, `:238`; SM-26; INV-16 |
| 7 | mês que já tem lançamento não é refeito: só se completa o que falta para `acumulada(k)` no campo do bem | — | "[D3]" `DS:231` | [OBS ✔] `DS:229-240` |
| 8 | `monthsBetweenInclusive` está escrita, igual, em `DS` e em `PBR`; os dois comentários dizem que é "a MESMA fórmula de `FixedAssetService`", que não a define | — | — | [OBS ✔] `DS:45-50`; `PBR:12-15`; busca por `monthsBetweenInclusive` em `server/src` sem resultado em `FAS` |

- **Vigência:** sem vigência (fórmula e 120000 fixos no código). **Entradas:** `FixedAsset` (`costCents`, `residualValueCents`,
  `annualRateBp`, `bookAnnualRateBp`, `activatedAt`, `accumulatedDepreciationCents`).
- **Fonte normativa:** não informada (só referências internas "item 12", "[D3]", "[D4]"). **Estado:** assumida.

## REG-203 Benfeitoria em imóvel de terceiro (amortização linear)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | classe `AMORTIZATION_LEASEHOLD`: acumulada = `min(base × k ÷ n, base)`, com `n = nBook = min(nContrato, nVida)`; `nContrato` = meses de `activatedAt` a `leaseEndDate`, extremos inclusos; `nVida = ceil(120000 ÷ annualRateBp)` | sem `leaseEndDate` → erro | "CPC 27 item 56(d): a vida útil considera o término do contrato" `FAm:93-94`; "E11 (F-EM-5 → b só no contábil, revisto 02/10)" `FAm:92` | [OBS ✔] `DS:57-67`; `FAm:43-50`, `:91-109` |
| 2 | no fiscal o prazo é `nFiscal = nContrato` | — | "RIR 333 — prazo restante do contrato" `FAm:93`; "RIR/2018 art. 331 III … art. 333" `FAm:54-55` | [OBS ✔] `FAm:97-99`; `PBR:32-34` |
| 3 | exige `leaseIndemnifiable` declarado e diferente de `true`; exige `leaseEndDate`; na ativação, `leaseEndDate > activatedAt` | campos de locação em classe que não é benfeitoria são recusados | "RIR/2018 art. 331 III e 333; Lei 8.245/91 art. 35; Súmula 335 STJ" `FAS:447`; "RIR/2018 art. 333" `FAS:218` | [OBS ✔] `FAS:215-220`; [OBS] `FAS:462-491` |
| 4 | a classe de benfeitoria exige `depreciable=true` e `amortizationExpenseAccountId`; essa conta em classe comum é recusada; o tipo da classe não muda com bem vivo | — | "lacunas L1/L2 do P2, dono, chat, 2026-10-26" `FAm:61-62` | [OBS ✔] `FAm:60-89`; [OBS] `FAC:93-108` |

- **Vigência:** sem vigência. **Entradas:** `FixedAsset.leaseEndDate`, `leaseIndemnifiable`, `activatedAt`, `annualRateBp`; `FixedAssetClass.kind`.
- **Classe:** contábil (item 1) e fiscal (item 2). **Fonte normativa:** as citadas na coluna. **Estado:** assumida.

## REG-204 Rodada mensal, lançamento da quota e contas

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | a rodada do mês exige a permissão de gerir imobilizado e `depreciationExpenseAccountId` nas configurações; confere classe e conta de depreciação acumulada de todos os ativos **antes** de lançar o primeiro | — | "Item 16" `DS:144` | [OBS] `DS:129-157` |
| 2 | lançamento da quota: D despesa, C depreciação acumulada da classe; data = último dia do mês; `sourceType 'fixed_asset.depreciation'`, `sourceId '<id do bem>:<AAAA-MM>'` | despesa = conta das configurações (depreciação) ou `amortizationExpenseAccountId` da classe (benfeitoria); conta arquivada ou sintética → erro | "E12 (F-EM-7 → b)" `DS:248` | [OBS ✔] `DS:34`, `:222`, `:248-266` |
| 3 | o lançamento e a auditoria guardam o valor da quota, o bem e o mês; **não guardam taxa, `k` nem base** | — | — | [OBS ✔] `DS:255-266`; [OBS] `DS:299` |
| 4 | erro por ativo: só "período não aberto" vai para `failed[]`; qualquer outro erro aborta a chamada | — | — | [OBS] `DS:169-174` |
| 5 | classe não depreciável não tem quota | — | — | [OBS ✔] `DS:195` |
| 6 | `reconcile`: esperado = `openingAccumulatedCents + Σ créditos do razão com o prefixo do bem`; se o campo do bem difere, é regravado | a regravação não tem guarda de versão no `where` (INV-16) | — | [OBS] `DS:318-331`; `FAR:209-210` |
| 7 | classe depreciável exige conta de depreciação acumulada; classe com bem vivo não é apagada | — | "item 7" `FAC:124-126` | [OBS] `FAC:85-92`, `:127-136`; INV-16 |
| 8 | a rodada e o `reconcile` só rodam por chamada da API; não há agendador | — | — | [OBS] `server/src/controllers/fixedAssetController.ts:136`, `:151`; busca em `server/src/jobs/` sem resultado |

- **Vigência:** a competência é o mês informado. **Entradas:** `FixedAsset`, `FixedAssetClass`, `AccountingScopeSettings`.
- **Fonte normativa:** não informada. **Estado:** assumida. O motor de lançamento está em REG-411 (`INVENTARIO-REG-CLASSIFICACAO.md`);
  "um lançamento por origem" é a INV-04; "só período OPEN" é a INV-05.

## REG-205 Ativação e saldo de abertura

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | só `PENDING_ACTIVATION` ativa, com CAS de versão | — | — | [OBS ✔] `FAS:203-208`, `:233` |
| 2 | a ativação é "retroativa" quando `activatedAt` é anterior ao dia 1 do primeiro período `OPEN` ou `SOFT_CLOSED` do escopo; nesse caso `openingAccumulatedCents` é obrigatório; nos demais, vale 0 se não vier | sem nenhum período aberto, nunca é retroativa | "item 9" (na mensagem) `FAS:227` | [OBS ✔] `FAS:221-230` |
| 3 | `accumulatedDepreciationCents` nasce igual a `openingAccumulatedCents` | o valor informado não é comparado com a base nem com a série (F-16.3 do `INVENTARIO-INV.md`) | — | [OBS] `FAR:138-146`; `SA/dtos/FixedAssetDto.ts:157-165` |
| 4 | a série conta `k` desde `activatedAt`, e a rodada lança só a diferença do mês pedido: as quotas dos meses anteriores ao primeiro período aberto **não são lançadas**; o que as representa é o saldo de abertura informado | se a abertura for menor que acumulada(`k−1`), a diferença não é recuperada pelas quotas seguintes [INF: `DS:243-245` lança `acumulada(k) − acumulada(k−1)`; o reparo de `:236` só roda quando o lançamento do mês já existe] | — | [OBS ✔] `DS:224`, `:229-246` |

- **Vigência:** a referência é o estado dos períodos, não a data de hoje. **Entradas:** `AccountingPeriod`, DTO de ativação.
- **Fonte normativa:** não informada. **Estado:** assumida.

## REG-206 Baixa do bem

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | o serviço só baixa bem `ACTIVE`; a versão lida pelo cliente tem de bater antes de qualquer efeito | bem já `FULLY_DEPRECIATED` é recusado no serviço, embora o CAS do repositório aceite os dois status (SM-26) | — | [OBS ✔] `FAS:253-258`; [OBS] `FAR:161-162` |
| 2 | `disposedAt` não pode ser anterior a `activatedAt` | — | — | [OBS ✔] `FAS:262-265` |
| 3 | a quota **inteira** do mês de `disposedAt` é lançada antes do lançamento de baixa | erro de período fechado sobe sem tratamento | "execution-plan Passo 14" `FAS:267` | [OBS ✔] `FAS:267-272`; `DS:187-207` |
| 4 | valor líquido = `costCents − accumulatedDepreciationCents`; resultado = valor recebido − líquido | o residual não entra de novo | "item 18" `FAS:274` | [OBS ✔] `FAS:274-279` |
| 5 | linhas: D depreciação acumulada (se maior que zero), C custo, D contrapartida (obrigatória se houver valor recebido), C ganho ou D perda nas contas das configurações | sem conta de ganho ou de perda → erro | "F-FA13 → a" `FAS:293` | [OBS ✔] `FAS:281-307` |
| 6 | lançamento com `date = disposedAt`, `sourceType 'fixed_asset.disposal'`, `sourceId` = id do bem; depois, CAS de status com a versão relida | — | — | [OBS ✔] `FAS:309-330` |
| 7 | excluir bem: barrado se `DISPOSED`, `FULLY_DEPRECIATED` ou com acumulado maior que zero | — | "item 8" `FAS:186` | [OBS] `FAS:187-197`; INV-16 |

- **Vigência:** a data do fato (`disposedAt`). **Entradas:** `FixedAsset`, `FixedAssetClass.costAccountId`, configurações, DTO.
- **Fonte normativa:** não informada nas regras acima. O DTO da baixa tem o comentário "0 = imprestável (art. 121 §4)"
  `SA/dtos/FixedAssetDto.ts:177` [OBS], sem dizer de qual norma. **Estado:** assumida.

## REG-207 Limite para lançar a compra como despesa

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | `FIXED_ASSET_EXPENSE_LIMIT_CENTS = 120000n` (centavos), fixo no código | — | "IN RFB 1.700/2017 art. 120 (= RIR/2018 art. 313 § 1º I)" `lim:4-5` | [OBS] `lim:10` |
| 2 | custo unitário = `ceil(custo da linha ÷ quantidade)` | o custo é o da linha já rateada, não o da nota | "E2 (F-EM-2 → b)" `lim:16-17` | [OBS] `lim:19-23` |
| 3 | pode ir a despesa se o unitário não passa do limite **ou** se a vida útil de até um ano foi declarada | — | "caput do art. 120" `lim:25`; "(RIR 313 § 2º)" `lim:6` | [OBS] `lim:26-28` |
| 4 | o tratamento (`CAPITALIZE` ou `EXPENSE`) é declarado por item da compra; o limite é conferido no Contas a Pagar | — | "F-EM-1 → a" `lim:7-8` | [OBS] `lim:12`; `Sv/PayableService.ts:1635-1638` |

- **Vigência:** sem vigência: valor fixo (já listado em F-01.5 do `INVENTARIO-REG.md`; não se abre achado novo aqui).
- **Classe:** fiscal. **Fonte normativa:** a citada. **Estado:** assumida. O restante de `PayableService` (rascunho de bem a
  partir da nota) não foi lido; a entrada de estoque por compra é a INV-41 e a REG-25.

## LIN-201 Quota mensal (`fixed_asset.depreciation`) e `FixedAsset.accumulatedDepreciationCents`

- **Onde aparece:** razão (despesa de depreciação ou amortização; depreciação acumulada); daí o balancete, a DRE e o balanço
  (LIN-306, LIN-307) e a ECD (LIN-302); tela do imobilizado; Bloco F do e-Lalur (LIN-205).
- **Origem:** `FixedAsset.costCents`, `residualValueCents`, `annualRateBp`, `bookAnnualRateBp`, `activatedAt`, `leaseEndDate`,
  `openingAccumulatedCents`; `FixedAssetClass.kind` e contas; `AccountingScopeSettings.depreciationExpenseAccountId`.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| escolher a taxa no cadastro (fotografia) | REG-201 | `FAS:95-97`; `DRS:69-75` | [OBS ✔] |
| ativar e semear o acumulado | REG-205 | `FAS:221-233` | [OBS ✔] |
| base, `k`, série, quota do mês | REG-202, REG-203 | `DS:222-246` | [OBS ✔] |
| lançar (1ª transação, do motor) | REG-204.2; INV-04, INV-05 | `DS:255-266` | [OBS ✔] |
| somar ao acumulado por CAS e trocar o status (2ª transação) | REG-202.6; INV-16 | `DS:273-293` | [OBS ✔] |
| reparar o acumulado contra o razão | REG-204.6 | `DS:318-331` | [OBS] |

- **Dependentes:** baixa (LIN-202); Bloco F, que lê as quotas **lançadas** no razão e o saldo de abertura, não o campo do bem
  (`PBR:75-86` [OBS ✔]); demonstrativos e ECD.
- **Recálculo:** não há. Mês lançado fica como foi lançado; a taxa do bem não muda depois de `ACTIVE` (REG-201.8); linha nova do
  Anexo na plataforma não alcança bem já cadastrado (fotografia) e a tabela `DEPRECIACAO_ANEXO_III` está fora do job de recálculo
  (REG-02 e F-02.1 do `INVENTARIO-REG.md`). Período fechado: o motor recusa; na rodada o bem vai para `failed[]`, na baixa o erro
  sobe. Mês que ficou sem rodar: [INF] a rodada de um mês posterior lança só a diferença daquele mês (`DS:243-245`), e não foi
  localizada rotina que recupere o mês pulado (Q-03).
- **Registro:** não. O lançamento guarda valor, bem e mês; taxa, `k`, base e a versão da fórmula não ficam em lugar nenhum
  (REG-204.3). A taxa usada só se reconstrói pelo bem, que não tem histórico de alteração além da trilha de auditoria.

## LIN-202 Lançamento de baixa (`fixed_asset.disposal`) e ganho ou perda

- **Onde aparece:** razão (custo, depreciação acumulada, contrapartida, ganho ou perda); demonstrativos; Bloco F (linhas `91.01` e
  `161` da baixa, REG-223).
- **Origem:** `FixedAsset.costCents`, `accumulatedDepreciationCents` (depois da quota do mês); `proceedsCents`,
  `counterpartAccountId`, `disposedAt` do DTO; contas da classe e das configurações.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| conferir versão, status e data | REG-206.1, 206.2 | `FAS:253-265` | [OBS ✔] |
| lançar a quota do mês da baixa e reler o bem | REG-206.3 | `FAS:271-272` | [OBS ✔] |
| líquido e resultado | REG-206.4 | `FAS:277-279` | [OBS ✔] |
| montar linhas e lançar | REG-206.5, 206.6 | `FAS:281-319` | [OBS ✔] |
| CAS de status e `disposalEntryId` | SM-26 | `FAS:328-330` | [OBS ✔] |

- **Dependentes:** Bloco F do período da baixa; demonstrativos.
- **Recálculo:** não há. O lançamento é reusado por `sourceId` se a chamada repetir. Não foi localizado comando de desfazer a
  baixa no serviço [INF: `FAS` lido em trechos; SM-26 não lista transição de saída de `DISPOSED`].
- **Registro:** `disposalEntryId` aponta o lançamento; o líquido e o resultado não são gravados fora das linhas do lançamento.

---

# Parte B: juros sobre o capital próprio (JCP)

Para as fichas REG-208 a REG-212: **Classe** fiscal. **Cenários de referência:** nenhum. Os testes citam as normas no cabeçalho
(`M/__tests__/interestOnEquity.test.ts:1-4` [OBS]) e calculam o esperado no próprio teste
(`server/src/__tests__/jcpConfirm.integration.test.ts:148-155` [OBS]); a busca por `oráculo|PVA|contador|planilha|externo` não
achou nada. **Validador:** nenhum; nenhuma nota de gate trata de JCP [OBS]. **Estado:** assumida. `ioe` foi lido por inteiro pela
sessão principal; `IOE` não foi reaberto.

## REG-208 JCP: quem pode e quando

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | só com regime `REAL` no perfil do ano; outro regime → 400 `JCP_SO_NO_LUCRO_REAL` | — | "F-IRD-12" `IOE:425` | [OBS] `IOE:426-433` |
| 2 | período `A00` se e só se a forma efetiva do ano é ANUAL; senão `T01` a `T04` | — | "F-IRD-17" | [OBS] `IOE:434-437`; [OBS ✔] `ioe:12` |
| 3 | a data do crédito tem de cair dentro da janela do período | — | "L-IRD-3" | [OBS] `IOE:438-441` |
| 4 | sócios = os vigentes na data do crédito; sócio não residente → erro; a soma das participações tem de fechar o total | — | "F-IRD-7"; "item 22" | [OBS] `IOE:444-451` |
| 5 | o mapa de contas do patrimônio líquido (`jcpBaseContas`, no perfil) é obrigatório; na forma `PL`, a conta debitada tem de ser de natureza patrimônio líquido | — | — | [OBS] `IOE:453-459` |
| 6 | um cálculo vivo por (PJ, ano, período) | — | — | INV-21; SM-25 |

- **Vigência:** o regime e a forma são os do perfil do ano; os sócios, os da data do crédito. **Entradas:** `CompanyFiscalProfile`, `Partner`.
- **Fonte normativa:** "Lei 9.249 art. 9º [D02]; IN 1.700 art. 75 [D11]" `IOE:115-116` [OBS], para o cálculo como um todo.

## REG-209 Juros máximos pela TJLP

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | base de cada dia = saldo, no fim do dia anterior, dos grupos `CAPITAL_INTEGRALIZADO`, `RESERVAS_CAPITAL`, `RESERVAS_LUCROS` e `ACOES_TESOURARIA` do mapa, mais o **menor** entre lucros acumulados até o dia e lucros acumulados no fim do ano anterior | os saldos vêm do razão, pelas contas que o mapa do perfil atribui a cada grupo | "§ 1º VI (L12): lucros acumulados só até o saldo apurado no exercício anterior" `IOE:475` | [OBS] `IOE:471-478` |
| 2 | taxa: linha da tabela `TJLP` com chave `AAAA-T0n` (trimestre do dia), vigente no dia; é a taxa **mensal** em escala 1e6 (0,7742% = 7742) | dia sem linha vigente → recusa (REG-01.2) | "item 5" `ioe:17`, `:37` | [OBS ✔] `ioe:17-18`, `:37-41`; [OBS] `IOE:462-463` |
| 3 | para cada dia, do início do período até a data do crédito (inclusive): base × taxa mensal ÷ dias corridos do mês; juros simples | — | "IN 1.700 art. 75 [D11]: juros limitados à variação pro rata die da TJLP … (L14, SC Cosit 45/2018), por juros simples (L15, SC Cosit 70/2025) com a taxa diária = TJLP mensal ÷ dias do mês (F-IRD-18)" `ioe:6-9` | [OBS ✔] `ioe:54-83` |
| 4 | o total soma as frações exatas (denominador comum 377580, o MMC de 28, 29, 30 e 31) e arredonda **uma vez**, meio para cima; total negativo vira 0 | — | "Item 24" `ioe:55` | [OBS ✔] `ioe:19-20`, `:71`, `:80-82` |
| 5 | as faixas que vão para a memória são arredondadas uma a uma (meio para cima, com sinal) | [INF] a soma das faixas pode diferir do total em centavos, porque o total não é a soma delas | — | [OBS ✔] `ioe:47-52`, `:76-79` |

- **Vigência:** dado, por dia (linha da TJLP vigente no dia da faixa). **Entradas:** razão; `jcpBaseContas`; tabela `TJLP`: quatro
  linhas, `2026-T01` a `2026-T04`, com `fonte` "RFB — Taxa de Juros de Longo Prazo (TJLP), taxa mensal do trimestre (atualizada em
  30/09/2026)" [OBS] `server/prisma/data/legal_parameters_irrf_distribuicao_v1.sql`. [INF] Um período de outro ano não tem linha
  e é recusado.
- **Fonte normativa:** as citadas na coluna.

## REG-210 Limite dedutível, lucro do período e reservas

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | limite = o menor entre os juros pela TJLP e o **maior** de: metade do lucro do período; metade de lucros acumulados mais reservas de lucros | metade = divisão inteira por 2 (trunca); valor menor ou igual a zero conta 0 | "Item 25 (L10; §§ 2º–3º)" `ioe:90`; "Limite dedutível (§ 2º)" `ioe:9` | [OBS ✔] `ioe:90-98` |
| 2 | lucro do período = Σ (crédito − débito) das contas de receita e de despesa na janela do período, **sem** as contas `jcpDespesaAccountId` e `irpjDespesaAccountId` do perfil fiscal e sem os lançamentos de encerramento | — | "antes do JCP, após a CSLL e antes do IRPJ (§§ 2º I e 3º)" `IOE:481` | [OBS] `IOE:483-493` |
| 3 | lucros mais reservas = saldo dos grupos `LUCROS_ACUMULADOS` e `RESERVAS_LUCROS` no dia anterior ao início do período | — | "L-IRD-2" `IOE:482` | [OBS] `IOE:494` |
| 4 | excesso indedutível = total − limite, quando positivo | o total a creditar é informado por quem pede o cálculo; o código calcula o teto e o excesso | — | [OBS] `IOE:521` |

- **Vigência:** sem vigência (os 50% são a divisão por 2 fixa no código). **Entradas:** razão do período; perfil fiscal; mapa do PL.
- **Fonte normativa:** as citadas na coluna.

## REG-211 Rateio, IRRF e guia do JCP

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | rateio: bruto do sócio = `floor(total × participação ÷ 10000)`; o último sócio leva o resto | rateio manual tem de somar o total e só aceita sócio vigente | "Item 26" `ioe:100` | [OBS ✔] `ioe:100-108`; [OBS] `IOE:547-551` |
| 2 | IRRF de cada sócio = bruto × alíquota, meio para cima; a alíquota é a linha `IRRF_DISTRIBUICAO` / `ALIQUOTA_JCP_BP` vigente na data do crédito; vale para PF e PJ | o comentário escreve "17,5%"; o código lê o parâmetro. O arredondamento é por sócio, sem resto no último | "Item 26 (L9)" `ioe:110` | [OBS ✔] `ioe:110-113`; `pd:44-47`; [OBS] `IOE:464` |
| 3 | código de receita da guia: `'5706'`, fixo no código | — | "MAFON 2025 [D14]" `ioe:140` | [OBS ✔] `ioe:140-141` |
| 4 | vencimento = 3º dia útil depois do fim do decêndio da data do crédito; dia útil = segunda a sexta fora da tabela `FERIADO_NACIONAL` (chave `MM-DD` vigente na data) | — | "Lei 11.196 art. 70 I b 1 [D10]" `ioe:150-151` | [OBS ✔] `ioe:143-163`; `pd:108-113` |
| 5 | o IRRF não vira título a pagar nem guia gravada: `irrfMensal` soma na consulta e calcula o vencimento com os feriados vigentes naquele momento | o valor gravado é `irrfCents` na alocação e a linha de crédito em "IRRF a recolher" | — | [OBS] `IOE:274-288`, `:328` |

- **Vigência:** alíquota e feriados são dado; o código `5706` e a regra do decêndio são fixos. **Entradas:** `Partner`, tabelas
  `IRRF_DISTRIBUICAO` (nove linhas, `fonte` da primeira: "Lei 9.250/1995 art. 6º-A (incl. Lei 15.270/2025)") e `FERIADO_NACIONAL`
  (nove linhas, "Lei 662/1949 art. 1º (redação da Lei 10.607/2002)") [OBS] `server/prisma/data/`.

## REG-212 Confirmação, lançamento, efeito no e-Lalur e cancelamento do JCP

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | a prévia valida o lançamento antes de qualquer gravação; a confirmação **recalcula dentro da transação** e recusa com 409 se o hash da prévia mudou ou se já há cálculo vivo no período | o hash cobre faixas, limites, alocações, Parte A prevista, avisos, excesso e o hash dos parâmetros; **não** cobre data do crédito, forma, período nem unidade, e o comentário diz "hash do cálculo inteiro" | "L-IRD-5" `IOE:143-145` | [OBS] `IOE:152-166`, `:587-591`, `:632-651` |
| 2 | grava o cálculo `PENDING_POST` com `memoria`, `parametrosIds`, `parametrosSha256` e `previaSha256` | — | — | [OBS] `IOE:168-190`; `R/InterestOnEquityRepository.ts:77`; schema:2158-2195 |
| 3 | lançamento: D conta debitada (total), C JCP a pagar (total − IRRF), C IRRF a recolher (se houver); `sourceType 'jcp.credit'`, data = data do crédito | forma `DESPESA` debita `jcpDespesaAccountId` do perfil; forma `PL` debita a conta de PL informada; conta ausente no perfil → erro | "Item 28 (L9, L11, F-IRD-11)" `IOE:297` | [OBS] `IOE:297-352` |
| 4 | se o lançamento falha, o cálculo fica `PENDING_POST`; o reenvio só acontece por chamada da API | não há agendador | — | [OBS] `IOE:214-223`; `server/src/controllers/interestOnEquityController.ts:79` |
| 5 | Parte A do e-Lalur e do e-Lacs: forma `PL` → **exclusão** do menor entre total e limite; forma `DESPESA` → **adição** de total − limite, só quando o total passa do limite | uma linha em cada livro | "Item 29 (F-IRD-11; IN 1.700 art. 75 § 6º)" `ioe:122` | [OBS ✔] `ioe:121-138` |
| 6 | os códigos dessas linhas são achados no catálogo do ano **pela descrição**, não por código literal; linha ausente ou fora de vigência no ano → erro | — | "Item 29 … nunca pelo código literal" `IOE:110` | [OBS] `IOE:110-112`, `:568-576` |
| 7 | as linhas são gravadas com `origem 'system'`, `indRelacao '2'`, histórico fixo, conta = a debitada, e ligadas ao lançamento; os ids ficam em `lalurEntryIds` | REG-225 | — | [OBS] `IOE:366-401` |
| 8 | cancelamento: só `POSTED`; recusa se já houve débito em JCP a pagar com data igual ou posterior à do crédito (`JCP_JA_PAGO`); estorna na data do crédito e arquiva as linhas da Parte A | — | — | [OBS] `IOE:245-260`, `:407-412`; SM-25 |

- **Vigência:** o catálogo de linhas é por ano (REG-219). **Entradas:** o cálculo gravado; perfil fiscal; catálogo de linhas.

## LIN-203 `InterestOnEquityCalculation` (`jurosMaxTjlpCents`, `limiteDedutivelCents`, `totalCents`, `irrfCents`, `excessoCents`, `memoria`)

- **Onde aparece:** tela e prévia do JCP; lançamento `jcp.credit`; linhas da Parte A do e-Lalur e do e-Lacs; consulta do IRRF do
  mês; evento da EFD-Reinf (`Sv/ReinfService.ts:314-315` [OBS]; REG-21); simulação tributária, que chama o mesmo cálculo
  (`Sv/TaxSimulationService.ts:357-360` [OBS]).
- **Origem:** razão (saldos diários dos grupos do PL; receitas e despesas do período); `CompanyFiscalProfile.jcpBaseContas`,
  regime e forma; `Partner` (participação, residência, vigência); tabelas `TJLP`, `IRRF_DISTRIBUICAO`, `FERIADO_NACIONAL`; o total
  e a forma informados.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| conferir regime, forma, janela, sócios | REG-208 | `IOE:424-459` | [OBS] |
| juros máximos por dia | REG-209 | `ioe:58-83`; `IOE:462-478` | [OBS ✔] `ioe`; [OBS] `IOE` |
| limite e excesso | REG-210 | `ioe:91-98`; `IOE:483-521` | [OBS ✔] `ioe`; [OBS] `IOE` |
| rateio e IRRF | REG-211.1, 211.2 | `ioe:101-113` | [OBS ✔] |
| confirmar com hash e gravar | REG-212.1, 212.2; INV-21 | `IOE:160-190` | [OBS] |
| lançar | REG-212.3 | `IOE:324-352` | [OBS] |
| gravar a Parte A | REG-212.5 a 212.7 | `IOE:366-401` | [OBS] |

- **Dependentes:** apuração de IRPJ e CSLL, **pela via do razão** (a despesa, na forma `DESPESA`) e **pela via do e-Lalur** (as
  linhas de sistema; REG-06.1 e LIN-01 do `INVENTARIO-REG.md`, LIN-208 aqui); a apuração não lê o cálculo do JCP diretamente
  [OBS: busca por `InterestOnEquity` em `TAS` sem resultado]. ECF (LIN-304). Reinf.
- **Recálculo:** antes da confirmação, recalcula e recusa por hash (REG-212.1). **Depois da confirmação**, nada recalcula nem
  avisa: lançamento novo no razão do período (muda o lucro, as reservas e a base diária), sócio alterado ou linha nova da TJLP ou
  da alíquota deixam o cálculo, o lançamento e as linhas da Parte A como estão [OBS: `lancar` e `gravarParteA` usam os campos
  gravados; `Sv/TaxAssessmentRecalcService.ts` não menciona `TJLP` nem `IRRF_DISTRIBUICAO`; F-02.1 do `INVENTARIO-REG.md`]. O
  caminho para refazer é cancelar e calcular de novo. Período fechado: a prévia já recusa pelo `validateEntry`.
- **Registro:** sim, dos parâmetros e das entradas: `parametrosIds`, `parametrosSha256`, `previaSha256`, `memoria` (faixas,
  limites, Parte A prevista, avisos) [OBS] schema:2168-2179. A versão do código da regra não é gravada.

---

# Parte C: distribuição de lucros

Para as fichas REG-213 a REG-217: **Classe** fiscal, salvo REG-215 (produto: sugestão de prévia). **Cenários de referência:**
nenhum; a busca nos testes de distribuição não achou esperado de origem externa [OBS]. **Validador:** nenhum; a única menção em
nota de gate é uma linha do D1 sobre o IRRF acumulado na PJ (`docs/plano/gates/D1.md:76` [OBS], não lida no contexto).
**Estado:** assumida. `pd` foi lido por inteiro pela sessão principal; `PDS` não foi reaberto.

## REG-213 Evento de distribuição: tipos, contas e sócio

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | tipos de evento: `CREDITO`, `PAGAMENTO`, `EMPREGO`, `ENTREGA` | — | "F-IRD-4" `PDS:98-99` | [OBS ✔] `pd:10` |
| 2 | a conta debitada tem de ser de patrimônio líquido; a contrapartida depende do tipo: `CREDITO` → `dividendosPagarAccountId` (passivo); `EMPREGO` → patrimônio líquido; `PAGAMENTO` e `ENTREGA` → ativo | natureza errada → 400 | "F-IRD-9" `PDS:320` | [OBS] `PDS:316-327` |
| 3 | só sócio residente no Brasil | — | "Lei 9.249 art. 10 §§ 4º–5º" (na mensagem) `PDS:310` | [OBS] `PDS:308-314` |
| 4 | origem do lucro `CORRENTE` ou `TRANSICAO`. `TRANSICAO` exige: `anoResultado ≤ 2025` (constante `ANO_RESULTADO_TRANSICAO_MAX`), ato de aprovação existente na unidade e `aprovadoEm` até a data da linha `TRANSICAO_APROVACAO_ATE` vigente na data do evento | a data-limite é dado (duas linhas: `2025-12-31` e `2026-01-31`); o ano 2025 é fixo no código | "art. 6º-A § 3º I" `pd:21`; "Lei 9.250 art. 6º-A § 3º II" (mensagem) `PDS:343`; "(hoje 2026-01-31, liminar das ADIs 7.912/7.914)" `PDS:337-338` | [OBS ✔] `pd:12`, `:21-22`; [OBS] `PDS:336-350`; `SA/dtos/ProfitDistributionDto.ts:47-48` |

- **Vigência:** a data do evento escolhe a linha de `TRANSICAO_APROVACAO_ATE`; o ano máximo do resultado é fixo.
- **Entradas:** `Partner`, perfil fiscal, DTO. **Fonte normativa:** as citadas na coluna.

## REG-214 IRRF mensal sobre lucros distribuídos

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | parâmetros `ALIQUOTA_PF_BP` e `LIMITE_MENSAL_PF_CENTS` da tabela `IRRF_DISTRIBUICAO`, vigentes na data do evento | sem linha vigente → recusa | — | [OBS] `PDS:329-333` |
| 2 | o mês é `dataEvento[0:7]`; entram na soma os eventos `PENDING_POST` e `POSTED` do mesmo `taxId` em **todas as unidades** da PJ | — | "Item 12" `pd:16`; "A soma do mês é por taxId na PJ inteira" `PDS:99-103` | [OBS ✔] `pd:16-17`; [OBS] `PDS:120`, `:151`, `:167`, `:358` |
| 3 | soma do mês até o limite → IRRF zero. Acima: devido do mês = alíquota × base do mês (meio para cima); IRRF do evento = devido do mês − o que já foi retido nos outros eventos | o resto de centavo cai no último evento do mês | "Lei 9.250 art. 6º-A (incl. Lei 15.270/2025) [D05]: acima de R$ 50 mil no mês, por PJ e por PF residente, retém 10% sobre o total (L1); sem dedução (L2); mais de um evento no mês recalcula pelo total (L3)" `pd:6-7` | [OBS ✔] `pd:44-47`, `:53-69` |
| 4 | lucro de `TRANSICAO` **conta** na soma comparada ao limite e **sai** da base sobre a qual a alíquota incide | — | "Lucro da transição (§ 3º, F-IRD-6 b): sai da base e conta no limite" `pd:7-8` | [OBS ✔] `pd:63-66` |
| 5 | beneficiário PJ: sem retenção e sem somar com os outros eventos | — | "Item 13 (L5)" `pd:50-51` | [OBS ✔] `pd:59-61` |
| 6 | só o evento novo é calculado e gravado; o IRRF dos outros eventos do mês não é refeito, nem na criação nem no cancelamento | a soma é lida dentro da transação da gravação; o cancelamento só aceita o último do mês (REG-217.4) | — | [OBS] `PDS:166-206`, `:266-278` |

- **Vigência:** dado (linha vigente na data do evento). Os números "R$ 50 mil" e "10%" aparecem só no comentário; o código lê a tabela.
- **Entradas:** `ProfitDistributionEvent` do mês; tabela `IRRF_DISTRIBUICAO`. **Fonte normativa:** a citada.

## REG-215 Teto sem retenção, bruto mínimo e recusa

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | teto sem retenção = limite − soma dos outros eventos do mês, com mínimo 0 | para PJ, o limite inteiro | "Item 15 (F-IRD-5R)" `pd:92` | [OBS ✔] `pd:92-96`; [OBS] `PDS:132` |
| 2 | a gravação é recusada quando o IRRF do evento é maior que o bruto do evento | — | — | [OBS] `PDS:169-175` |
| 3 | bruto mínimo = o menor bruto cujo IRRF cabe nele: estimativa fechada, depois ajuste centavo a centavo | — | "Item 16 (F-IRD-5R)" `pd:72` | [OBS ✔] `pd:71-90` |
| 4 | sugestão da prévia: `AUMENTAR_BRUTO` (IRRF maior que o bruto), `MOVER_EXCEDENTE_MES_SEGUINTE` (o evento cruza o limite) ou `NENHUMA` | — | "Item 15/16" `pd:100` | [OBS ✔] `pd:98-106` |

- **Vigência:** a dos parâmetros de REG-214. **Fonte normativa:** não informada (referências internas).

## REG-216 Guia do IRRF sobre lucros

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | código de receita `'1841'`, fixo no código | — | "P&R RFB itens 11 e 23 [D08]" `pd:19` | [OBS ✔] `pd:19-20` |
| 2 | vencimento = dia 20 do mês seguinte à competência; se não for útil, recua até o dia útil anterior | dia útil como em REG-211.4 | "último dia útil do 2º decêndio do mês seguinte à competência (P&R RFB itens 6 e 11 [D08]; Lei 11.196 art. 70 I [D10])" `pd:116-117` | [OBS ✔] `pd:115-125` |
| 3 | `irrfMensal` soma o `irrfCents` dos eventos da competência com IRRF maior que zero, na consulta; nada é gravado como título ou guia | os feriados são os vigentes no momento da consulta | — | [OBS] `PDS:283-294` |

- **Vigência:** código e dia 20 fixos; feriados são dado. A EFD-Reinf lê os eventos `POSTED` da competência
  (`Sv/ReinfService.ts:314-315` [OBS]; REG-21 do `INVENTARIO-REG.md`).

## REG-217 Lançamento, aviso de saldo de lucros e cancelamento

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | lançamento: D conta debitada (bruto), C contrapartida (bruto − IRRF), C IRRF a recolher (se houver); `sourceType 'profit.distribution'`, data = data do evento | IRRF maior que zero sem conta de IRRF no perfil → erro | "Item 17 (F-IRD-9)" `PDS:427` | [OBS] `PDS:413-443` |
| 2 | aviso, que não bloqueia: o distribuído no ano até a data do evento, com o bruto novo, passa do saldo credor das contas de lucro (por **prefixo de código**, `PREFIXOS_SALDO_LUCRO`) mais o resultado do ano | o JCP mede "lucros acumulados" por **grupo do mapa do perfil** (REG-209.1, REG-210.3): dois mecanismos para o mesmo saldo | "IN 1.500 art. 8º § 1º" (texto do aviso) `PDS:59` | [OBS] `PDS:56-59`, `:389-400` |
| 3 | o evento guarda a memória (eventos do mês, soma, limite, alíquota, base, devido, já retido, IRRF, transição) e `parametrosIds`/`parametrosSha256` | — | — | [OBS] `PDS:179`, `:200-201`, `:367-381`; schema:2134-2136 |
| 4 | cancelamento: só o **último** evento `POSTED` do `taxId` na competência; estorno na data do evento | os demais → 409 `NAO_E_O_ULTIMO_DO_MES` | "F-IRD-8" `PDS:247-251` | [OBS] `PDS:257-265`, `:446-461`; SM-24 |
| 5 | lançamento que falha deixa o evento `PENDING_POST`; o reenvio só acontece por chamada da API | — | — | [OBS] `PDS:226-235`, `:405-422`; `server/src/controllers/profitDistributionController.ts:79` |

- **Vigência:** a data do evento. **Entradas:** razão, perfil fiscal, plano de contas (REG-402 do `INVENTARIO-REG-CLASSIFICACAO.md`
  para os códigos fixos). **Fonte normativa:** a citada.

## LIN-204 `ProfitDistributionEvent` (`irrfCents`, `liquidoCents`, `memoria`, `avisoSaldoLucro`)

- **Onde aparece:** tela e prévia da distribuição; lançamento `profit.distribution`; consulta do IRRF do mês; EFD-Reinf.
- **Origem:** os outros eventos do mês do mesmo `taxId` (`brutoCents`, `irrfCents`, `origemLucro`); `Partner.tipoPessoa`,
  `residenteBrasil`; tabela `IRRF_DISTRIBUICAO`; DTO (bruto, data, origem, contas).

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| conferir sócio, contas e transição | REG-213 | `PDS:308-350` | [OBS] |
| ler parâmetros na data do evento | REG-214.1 | `PDS:329-333` | [OBS] |
| somar o mês dentro da transação e calcular o IRRF do evento | REG-214.2 a 214.5 | `PDS:166-167`; `pd:53-69` | [OBS]; [OBS ✔] `pd` |
| recusar se o IRRF passa do bruto | REG-215.2 | `PDS:169-175` | [OBS] |
| gravar com memória e parâmetros | REG-217.3 | `PDS:179-206` | [OBS] |
| lançar | REG-217.1 | `PDS:413-443` | [OBS] |

- **Dependentes:** o próximo evento do mês (lê `irrfCents` como "já retido"); a consulta do mês; a Reinf.
- **Recálculo:** cada evento guarda a conta do momento em que foi criado. Evento novo ou cancelado não refaz os outros; a ordem é
  protegida só no cancelamento (o último primeiro). Linha nova de alíquota ou de limite não recalcula nem avisa os eventos
  gravados (F-02.1 do `INVENTARIO-REG.md`). Período fechado: a prévia valida o lançamento antes.
- **Registro:** sim, dos parâmetros e da memória (REG-217.3). A versão do código da regra não é gravada.

---

# Parte D: e-Lalur e e-Lacs (Parte A e Parte B)

Para as fichas REG-218 a REG-226: **Classe** fiscal. **Cenários de referência:** nenhum com esperado externo. O catálogo de
linhas declara origem em planilha oficial ("DERIVADO do XLSX oficial por scripts/ecf-tabelas-dinamicas-to-catalog.mjs"
`M/__tests__/lalurCatalog.test.ts:3` [OBS]), o que prova o catálogo, não o cálculo; os testes repetem as marcas do código ("zero
sai C (INFERIDO — D-P3.1)" `Sv/__tests__/lalurParteBBalances.test.ts:14`; "a igualdade só o PVA fecha"
`server/src/controllers/__tests__/lalurController.m312Warning.integration.test.ts:64` [OBS]). **Validador:** nenhum; o oráculo que
o próprio código nomeia é o PVA do gate H1b, que está `human-open`. **Estado:** assumida. A sessão principal leu `LS:936-1193`
(resultado, base, Bloco F, fechamento, reabertura), `LS:483-492`, `PBR` e `bF` por inteiro; o restante de `LS`, `Lm`, `pbB` e `LR`
veio dos leitores.

## REG-218 Livros, períodos e forma do ano

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | livros: `lalur`, `lacs`, `n500`, `n620`, `n630`, `n660`, `n670` | — | "(Manual pp.47–48)" `Lm:13` | [OBS] `Lm:16` |
| 2 | períodos: `T01` a `T04`, `A00`, `A01` a `A12` | — | "(Manual p.128)" `Lm:43` | [OBS] `Lm:25`, `:45`, `:51` |
| 3 | a forma do ano é ANUAL só quando a forma efetiva do perfil é ANUAL; sem perfil, TRIMESTRAL | — | "decisão do dono, 05/10 — lacuna 1 do PR-2" `Lm:59` | [OBS] `LS:193-199` |
| 4 | o período tem de pertencer à forma do ano | — | "X7 BRIEF B item 12" (mensagem) `LS:211` | [OBS] `LS:209-213` |
| 5 | mês `A0m` anterior ao mês de início de atividade → 400 | só quando o início é no próprio ano | "IN RFB 1.700/2017 art. 49 I" (mensagem) `LS:216` | [OBS] `LS:214-218` |
| 6 | `n620` e `n660` só nos meses `A01` a `A12`; `n630` e `n670` nunca nos meses | — | "Manual da ECF pp.47–48" `LS:222` | [OBS] `LS:223-230` |
| 7 | movimento da Parte B em mês `A0m` é proibido, e a Parte B só fecha em `T0n` ou `A00` | — | "IN RFB 1.700 art. 50 II" `LS:232`, `:1210` | [OBS] `LS:233-239`, `:743`, `:795`, `:1211-1215`; [OBS ✔] `LS:1057` |

- **Vigência:** a forma é a do perfil do ano. **Entradas:** `CompanyFiscalProfile`. **Fonte normativa:** as citadas.

## REG-219 Linha manual da Parte A

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | o código da linha tem de existir no catálogo, ser do tipo `E` (editável) e viger no ano: `dtIni ≤ 31/12` e `dtFim ≥ 01/01` | linhas calculadas e rótulos ("CNA/CA/R") são recusadas | "Leiaute 12" (mensagem) `LS:246`; "CNA/CA = calculada pelo PVA" `Lm:151` | [OBS] `LS:243-259`; `Lm:231-235` |
| 2 | o catálogo é um arquivo único, `SA/fixtures/ecf-l12-linhas.json` (`"origem": "RFB-Tabelas-Dinamicas-ECF-Leiaute-12.xlsx"`, com sha256, `"leiaute": "0012"`, gerado por script), para qualquer ano | abas `M300A`, `M350A`, `N500`, `N620`, `N630A`, `N660`, `N670`, `PARTEB_PADRAO`; catálogo de outro leiaute: não localizado | — | [OBS] fixture `:2-5`; `Lm:1`, `:181` |
| 3 | linha de tipo `P` (compensação) só aceita `indRelacao = 1` | — | "REGRA_IND_RELACAO (p.247, VERIFICADO)" `LS:312` | [OBS] `LS:313-317` |
| 4 | a conta da Parte B ligada tem de ser do tributo do livro: `lalur` → `I`, `lacs` → `C` | — | "(Manual p.237, REGRA_PARTE_B_PARTE_A)" (mensagem) `LS:324` | [OBS] `LS:321-327`; `Lm:98` |
| 5 | a conta contábil ligada tem de ter `COD_NAT` de 01 a 04 | — | "BRIEF 3C item 18"; "regra do sinal do M310 (p.246)" `LS:331-332` | [OBS] `LS:331-339` |
| 6 | lançamento contábil ligado (M312) precisa de número e de data dentro da janela do período | — | "p.254" `LS:344` | [OBS] `LS:348-370` |
| 7 | uma linha por (ano, período, livro, código); arquivar troca o código por `deleted:<id>:<código>` e libera a chave | — | "D-M2" `LS:132` | [OBS] `LS:133`, `:474-478`, `:557-578`; schema:2969 |
| 8 | criar, alterar e arquivar linha **não consultam** o fechamento da Parte B do período, nem apuração confirmada | o mesmo vale para conta e movimento da Parte B (SOT-09) e para o saldo inicial da conta (`LS:665`) | — | [OBS ✔] busca em `LS` por `findClosing`, `findClosingsForYear` e `primeiroPeriodoFechado`: só em `:887`, `:1066`, `:1072`, `:1174`, `:1179`, `:1207`, `:1218`; nenhuma entre `:424` e `:860` |

- **Vigência:** por linha do catálogo (`dtIni`, `dtFim`), dentro de um catálogo de leiaute fixo. A versão do leiaute da ECF está em
  REG-311 (`INVENTARIO-REG-FECHAMENTO.md`). **Entradas:** DTO; catálogo; `Account`; `JournalEntry`.
- **Fonte normativa:** as citadas (manual da ECF por página; nenhuma lei). A única marca "VERIFICADO" do código está em REG-219.3.

## REG-220 Conta e movimento da Parte B, sinais e saldos

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | conta: o `codPbRfb` tem de existir em `PARTEB_PADRAO` para o tributo (o tributo `A` da tabela serve aos dois) | — | "REGRA_M010_COD_PB_RFB_TRIBUTO" `LS:599` | [OBS] `LS:595-602`; `Lm:223-225` |
| 2 | conta com linha ou movimento vivo não arquiva | — | — | [OBS] `LS:682-693` |
| 3 | movimento: `codTributo` vem da conta, nunca do pedido; contrapartida do mesmo tributo | — | "DERIVADO — nunca input (D-P2)" `LS:756`; "REGRA_MESMO_TRIBUTO, p.269" `LS:724` | [OBS] `LS:740-767` |
| 4 | sinais: D = +, C = −. Parte A: tipos `A` e `L` somam, `E` e `P` subtraem. Parte B: `DB`, `PF` e `BC` somam, `CR` subtrai; a contrapartida recebe o oposto, menos em `PF` e `BC` | — | "(p.237 campo 9)"; "REGRA_PEA (p.250)"; "M410 (p.268)"; "REGRA_NAO_PREENCHER_CTP, p.269" `pbB:11-15`, `:34`, `:39`; `Lm:107` | [OBS] `pbB:10-41`, `:83-90` |
| 5 | saldo final = inicial + Parte A + Parte B; o inicial de um período é o final do anterior; período ausente interrompe a cadeia | — | "(M500, Manual do Leiaute 12 p.271)" `pbB:6`, `:18` | [OBS] `pbB:92`, `:108-125` |
| 6 | magnitude zero sai com indicador `C` | — | "INFERIDO — D-P3.1; o PVA confirma" `pbB:29` | [OBS] `pbB:29-31` |
| 7 | linha de sistema com links usa os links para o valor por conta (M305); as demais usam a conta da própria linha | — | "(E21b)" `LS:911` | [OBS] `LS:912-913` |

- **Vigência:** sem vigência. **Entradas:** `LalurParteBAccount`, `LalurParteBMovement`, `LalurEntry`, catálogo.

## REG-221 Compensação (linha de tipo `P`)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | ao gravar a linha: a compensação não pode deixar credor o saldo final da conta. No mês `A0m`, conta só as `P` daquele mês contra o saldo de abertura do ano; no trimestre, usa o recálculo do ano | — | "BRIEF 3C item 13 (INFERIDO)" `LS:373`; "decisão do dono, 05/10 — lacuna 4" `LS:379-381` | [OBS] `LS:376-404` |
| 2 | no fechamento: conta que recebeu `P` e terminou credora → 400 | — | "item 13" `LS:1134` | [OBS ✔] `LS:1134-1142` |
| 3 | o e-Lalur não tem limite percentual de compensação; o teto fica na apuração (`COMPENSACAO_TETO`, REG-06.1 do `INVENTARIO-REG.md`) | — | — | [OBS] busca em `LS` sem ocorrência; `M/taxAssessmentCalc.ts:713` |

- **Vigência:** sem vigência aqui; o teto da apuração é dado. **Fonte normativa:** não informada (referência interna, marcada INFERIDO).

## REG-222 Base do tributo no fechamento e prejuízo derivado (PF/BC)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | resultado do período = resultado da DRE acumulado até o fim do trimestre, menos o acumulado até o fim do anterior; em `A00`, o acumulado em 31/12 | é lido **fora** da transação do fechamento | "D-P3.3" `LS:939` | [OBS ✔] `LS:938-949` |
| 2 | base = resultado + Σ linhas de tipo `A` − Σ linhas de tipo `E` do livro do tributo no período; `P` e `L` não entram | usa todas as linhas vivas, de usuário e de sistema | "D-P3.3, INFERIDO — oráculo PVA 2P-4" `LS:952` | [OBS ✔] `LS:951-966` |
| 3 | base negativa → movimento `system` de valor `−base`, indicador `PF` (IRPJ) ou `BC` (CSLL), na conta de prejuízo do tributo: `codPbRfb` 1000, 1001 ou 1002 (`I`); 1003 ou 1004 (`C`) | nenhuma conta → 400; mais de uma viva → 400, salvo se houver `PF`/`BC` de usuário no período (aí nada é derivado e o `system` é arquivado) | "Fork F-3C-2 a; C4" `LS:1088`; "BRIEF 3C item 6 … (review M2)" `LS:1103-1104`; "aba PARTEB_PADRAO; BRIEF 3C item 6" `Lm:111` | [OBS ✔] `LS:1088-1124`; [OBS] `Lm:111-115` |
| 4 | base maior ou igual a zero → os `PF`/`BC` de sistema do período são arquivados | — | — | [OBS ✔] `LS:1125-1127` |
| 5 | refechar atualiza o valor do movimento de sistema se a base mudou | — | — | [OBS ✔] `LS:1115-1118` |

- **Vigência:** sem vigência. **Entradas:** `AccountingReportService.incomeStatement` (REG-317, LIN-306); `LalurEntry` do período.
- **Fonte normativa:** não informada: a regra da base está marcada como inferida, com o PVA como oráculo.

## REG-223 Bloco F: diferença entre a depreciação fiscal e a contábil

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | entra o bem com taxa contábil própria, ou com residual maior que zero, ou benfeitoria com prazo contábil menor que o fiscal | os demais dão diferença zero por construção | "E15 … (E20)" `PBR:43` | [OBS ✔] `PBR:43-49` |
| 2 | série fiscal: base = custo, **sem** residual; taxa = `annualRateBp` (nunca a contábil); benfeitoria linear no prazo do contrato; limitada ao custo | — | "E16: base = `costCents`, sem residual — IN 1.700 art. 123"; "RIR 333, E11" `PBR:27-28` | [OBS ✔] `PBR:26-41` |
| 3 | no período (`T0n` = trimestre, `A00` = ano): quota fiscal = fiscal(fim) − fiscal(antes); quota contábil = Σ débitos das quotas **lançadas** no razão no período; saldo anterior do bem = fiscal(antes) − (saldo de abertura + quotas lançadas antes) | bem baixado no período: o fim é a data da baixa | "contábil = a postada (E16)" `PBR:53` | [OBS ✔] `PBR:17-24`, `:62-98` |
| 4 | por bem, com d = fiscal − contábil: d > 0 → exclusão `161`, que primeiro realiza o saldo `1071` do bem e o resto constitui `2210`; d < 0 → adição `86`, que primeiro realiza `2210` e o resto constitui `1071`; baixa com saldo → `91.01`/`2210` ou `161`/`1071` | só valores maiores que zero | "grau 'inferido com 3 fontes oficiais concordantes' — L2 IN 1.700 art. 124 §§ 4º-5º, L3 Tabelas Dinâmicas L12 `PARTEB_PARTEA`, L4 tabela de sinais do Manual" `bF:5-6` | [OBS ✔] `bF:1-68` |
| 5 | gravação: uma linha `system` por (livro, código), em `lalur` **e** `lacs`, com o valor por conta nos links; a conta é achada por `codPbRfb` (1071 ou 2210) mais o tributo: nenhuma ou mais de uma → 400; linha do usuário no mesmo código → 400 | nenhum movimento da Parte B é gravado para o Bloco F | "IN 1.700 art. 124 § 4º, 'e-Lalur e do e-Lacs'" `LS:970`; "E17 … E22" `LS:971-975` | [OBS ✔] `LS:968-1031` |
| 6 | `indRelacao` da linha: a `86` sai `'3'`, com a conta única que as quotas debitaram e os lançamentos das quotas; se as quotas debitaram mais de uma conta, sai `'1'`; `161` e `91.01` saem `'1'` | — | "E17, IN 1.700 art. 310 § 2º, 'quando presentes'; grau INFERIDO — o PVA é o oráculo"; "dono, chat, 2026-10-26" `LS:1034-1039` | [OBS ✔] `LS:1033-1048` |
| 7 | a cada fechamento, as linhas `system` 86, 161 e 91.01 do período são arquivadas e regravadas | — | "Refechar substitui" `LS:976` | [OBS ✔] `LS:982-987` |

- **Vigência:** sem vigência. **Entradas:** `FixedAsset` e classe (REG-201 a 203); razão (quotas lançadas, LIN-201); `LalurParteBAccount`.
- **Fonte normativa:** as citadas. **Validador:** nenhum. **Registro parcial de conferência:** o fold de 28/10 do gate D1 (`done`)
  registra que os pares código × conta de REG-223.4 existem na tabela dinâmica do Leiaute 12 e marca o sentido das contas como
  inferido, a revisar pelo contador [OBS ✔] `docs/plano/gates/D1.md:36-49`. **Estado:** assumida.

## REG-224 Fechamento, refechamento, reabertura e abertura do exercício

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | fechar exige: o período anterior fechado; nenhum posterior fechado; e, no último período do ano, o primeiro do ano seguinte ainda não fechado | — | "ordem limpa, p.271"; "REGRA_SALDOS_M010_E020, p.237"; "Manual p.271" (mensagens) `LS:1069`, `:1074`, `:1077` | [OBS ✔] `LS:1062-1077` |
| 2 | ordem dentro da transação: Bloco F → base → PF/BC → saldos → conferência da compensação → gravação | o resultado contábil vem de fora da transação | "Bloco F … ANTES da base" `LS:1080` | [OBS ✔] `LS:1058-1059`, `:1079-1155` |
| 3 | o fechamento grava, por conta, magnitude e indicador de saldo inicial, Parte A, Parte B e saldo final, mais o `balancesSha256`; refechar apaga o fechamento anterior e grava outro | — | "item 10" | [OBS ✔] `LS:1144-1163`; SOT-09 |
| 4 | abertura do exercício: saldo inicial da conta com sinal; conta criada dentro do ano exige saldo zero; se o ano anterior teve fechamento, o último período dele tem de estar fechado | — | "REGRA_DT_AP_ZERO (p.237)" `LS:865`; "(Manual p.271, REGRA_SALDOS_M010_E020)" `LS:891-892` | [OBS] `LS:866-897` |
| 5 | reabrir apaga o fechamento (o pai e, por cascata, os saldos) e grava auditoria; recusa se houver período posterior fechado ou se o primeiro do ano seguinte estiver fechado | **não toca** em linha da Parte A nem em movimento: as linhas `system` do Bloco F e os `PF`/`BC` de sistema do período continuam vivos, com os valores do último fechamento, até fechar de novo | "ordem limpa, p.271"; "C3" (mensagens) `LS:1178`, `:1181` | [OBS ✔] `LS:1167-1193`; [OBS] `LR:193-194` |
| 6 | quem exige a Parte B fechada: a apuração do Lucro Real, trimestral e ajuste anual, pela **existência** do fechamento; a ECF, pela existência e pela ausência de divergência | — | — | [OBS] `TAS:888`, `:933`; `M/taxAssessmentCalc.ts:659-661`; REG-313.2 e 313.3 |

- **Vigência:** sem vigência. **Entradas:** `LalurParteBClosing`, `LalurParteBBalance`. A coleta bruta relatou que a reabertura
  não remove as linhas de sistema: **confirmado** pela leitura de `LS:1167-1193` e de `LS:982-987` (item 5).

## REG-225 Linha de sistema e linha manual

| Quem grava `origem 'system'` | O quê | O que o usuário pode fazer | Quando é refeita | Evidência |
|---|---|---|---|---|
| fechamento da Parte B (Bloco F) | `LalurEntry` 86, 161, 91.01 em `lalur` e `lacs` | alterar valor, relação, conta ou lançamentos → 400; arquivar pode | a cada fechamento | [OBS ✔] `LS:1024`, `:487-492`, `:982-987` |
| fechamento da Parte B (prejuízo) | `LalurParteBMovement` `PF`/`BC` | alterar valor ou indicador → 400; arquivar pode | a cada fechamento | [OBS ✔] `LS:1092`, `:1121`; [OBS] `LS:783-785` |
| confirmação do JCP | `LalurEntry` de exclusão ou de adição do excesso, em `lalur` e `lacs` | **a guarda de `LS:490` só cobre os códigos do Bloco F**: a linha de sistema do JCP aceita alteração de valor, relação e conta pela API [INF: da condição literal; o resto de `updateEntry` não foi lido] | nunca; só é arquivada no cancelamento do JCP | [OBS] `IOE:385`, `:256-259`; [OBS ✔] `LS:489-492` |

- Linha manual: `createEntry` não informa origem e vale o padrão `user` do schema; `createMovement` grava `origem: 'user'`
  [OBS] schema:2967; `LS:762`.
- Conflito entre as duas: linha do usuário no código que o Bloco F precisa gravar → 400 no fechamento [OBS ✔] `LS:1013-1018`;
  `PF`/`BC` de usuário desfaz a ambiguidade de conta e suprime o de sistema [OBS ✔] `LS:1102-1112`; a ECF recusa `PF`/`BC` de
  usuário e de sistema no mesmo período e tributo (REG-313.9).
- **Classe:** técnica, com efeito fiscal. **Fonte normativa:** não informada ("Fork F-3C-2 a", "C8 emenda 3.2", internas).

## REG-226 Diagnóstico e avisos

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | o diagnóstico compara o saldo materializado com o recalculado das linhas e movimentos vivos: saldo inicial, Parte A, Parte B, saldo final e presença da conta | não bloqueia; a geração da ECF recusa quando há divergência | "BRIEF item 11, §2.4" `LS:1196` | [OBS ✔] `LS:1195-1197`; [OBS] `LS:1217-1258`; SOT-09; REG-313.3 |
| 2 | o recálculo parte das linhas e movimentos gravados, inclusive os de sistema: **não refaz a base nem o Bloco F** | [INF] mudança que só altera a base (linha `A` ou `E` sem conta da Parte B; resultado contábil) não aparece como divergência | — | [OBS] `LS:1217-1258`; [OBS ✔] `LS:1131-1133` (de onde os saldos saem) |
| 3 | aviso, sem bloqueio, quando o valor de um ajuste com lançamento ligado não bate com nenhum de: Σ débitos, Σ créditos, saldo do período, saldo final da conta | conta de resultado: só contra o saldo final | "REGRA_REGISTRO_M312_OBRIGATORIO (p.253)" `LS:1281-1282`; "a igualdade exata só o PVA fecha" `LS:105` | [OBS] `LS:1261-1309` |

- **Vigência:** sem vigência. **Fonte normativa:** a citada.

## LIN-205 Linhas de sistema do Bloco F (`LalurEntry` 86, 161, 91.01) e seus links

- **Onde aparece:** tela do e-Lalur; base do tributo (REG-222.2); saldos da Parte B, pelos links; apuração de IRPJ e CSLL do Lucro
  Real (REG-06.1, LIN-01 do `INVENTARIO-REG.md`); ECF, registros M300/M350 e filhos (REG-313.5, 313.6, LIN-304).
- **Origem:** `FixedAsset` (custo, residual, taxas, ativação, baixa, abertura); quotas lançadas no razão (LIN-201); contas da
  Parte B com `codPbRfb` 1071 e 2210.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| escolher os bens e calcular fiscal, contábil e saldo anterior | REG-223.1 a 223.3 | `PBR:62-98` | [OBS ✔] |
| movimentos por bem | REG-223.4 | `bF:43-68` | [OBS ✔] |
| arquivar as linhas de sistema do período | REG-223.7 | `LS:982-987` | [OBS ✔] |
| achar as contas, somar por código e gravar linha, links e lançamentos ligados | REG-223.5, 223.6 | `LS:989-1030` | [OBS ✔] |

- **Dependentes:** base e `PF`/`BC` do mesmo fechamento (LIN-206); saldos (LIN-207); apuração; ECF.
- **Recálculo:** só no fechamento. Entre fechamentos, nada refaz as linhas: quota lançada ou estornada num mês do período, bem
  ativado ou baixado com data dentro do período e a reabertura da Parte B (REG-224.5) deixam as linhas como estavam. O diagnóstico
  não acusa (REG-226.2). O período posterior fechado impede refechar sem reabrir em ordem (REG-224.1).
- **Registro:** parcial. A linha guarda valor, relação, conta e lançamentos; os links guardam o valor por conta. Não guarda os
  números por bem (fiscal, contábil, saldo anterior) nem a taxa: a memória do cálculo não é reconstruível a partir da linha.

## LIN-206 Base do tributo e movimento de sistema `PF`/`BC`

- **Onde aparece:** o movimento, na tela e na ECF (M410; REG-313.8, 313.9); a base **não é gravada**.
- **Origem:** resultado da DRE (LIN-306); linhas vivas de tipo `A` e `E` do período, de usuário e de sistema (JCP, Bloco F).

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| resultado do período, fora da transação | REG-222.1 | `LS:942-949`, `:1059` | [OBS ✔] |
| Bloco F antes da base | REG-224.2 | `LS:1081` | [OBS ✔] |
| base por tributo | REG-222.2 | `LS:1082-1083` | [OBS ✔] |
| criar, atualizar ou arquivar o movimento | REG-222.3 a 222.5 | `LS:1089-1128` | [OBS ✔] |

- **Dependentes:** saldo da conta de prejuízo (LIN-207) e, por ele, o que a compensação dos períodos seguintes pode usar (REG-221).
- **Recálculo:** só no fechamento. Lançamento novo no razão do período ou linha `A`/`E` criada, alterada ou arquivada depois do
  fechamento (REG-219.8) não refazem o movimento, e a reabertura não o remove (REG-224.5). A apuração do Lucro Real lê as linhas
  vivas do período e confere só a existência do fechamento (REG-224.6): [INF] ela pode usar uma linha que o fechamento não viu.
- **Registro:** não. A base e o resultado usados não ficam gravados; o movimento guarda só o valor e um histórico fixo.

## LIN-207 Saldos da Parte B (`LalurParteBBalance`, `LalurParteBClosing.balancesSha256`)

- **Onde aparece:** ECF, registros M500 e M510 (REG-313.8; LIN-304). A dupla escrita com os movimentos é a **SOT-09**.
- **Origem:** saldo inicial da conta (M010) ou saldo final do período anterior; linhas da Parte A com conta ou links; movimentos.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| saldo inicial | REG-224.4 ou o fechamento anterior | `LS:1084-1086` | [OBS ✔] |
| somar Parte A e Parte B com sinal | REG-220.4, 220.5, 220.7 | `LS:1131-1133`; `pbB:71-125` | [OBS ✔] `LS`; [OBS] `pbB` |
| conferir compensação | REG-221.2 | `LS:1134-1142` | [OBS ✔] |
| gravar magnitude, indicador e hash | REG-224.3 | `LS:1144-1155` | [OBS ✔] |

- **Dependentes:** saldo inicial do período seguinte e do exercício seguinte; ECF.
- **Recálculo:** o materializado não muda sozinho; o diagnóstico compara e a ECF recusa (REG-226.1). Limite do diagnóstico em
  REG-226.2. Reabrir apaga; refechar substitui.
- **Registro:** `balancesSha256` e os valores por conta. Não há registro de qual versão das regras de sinal produziu o saldo.

## LIN-208 Linha manual da Parte A (`LalurEntry.valorCents`) até a apuração e a ECF

- **Onde aparece:** tela; apuração de IRPJ e CSLL do Lucro Real, como adição, exclusão ou compensação; ECF (M300/M350).
- **Origem:** valor, código, relação, conta e lançamentos informados pelo usuário; tipo da linha vem do catálogo.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| validar código, relação, conta e lançamentos | REG-218, REG-219 | `LS:424-478` | [OBS] |
| compensação cabe no saldo | REG-221.1 | `LS:376-404` | [OBS] |
| entrar na base e nos saldos do fechamento | REG-222.2; REG-220 | `LS:1082-1083`, `:1131` | [OBS ✔] |
| entrar na apuração: as linhas vivas do **período**, com o fechamento conferido por existência | REG-06.1 do `INVENTARIO-REG.md` | `TAS:888-893`, `:919-936`; `M/taxAssessmentCalc.ts:659-673` | [OBS] |
| entrar na ECF | REG-313.4 a 313.6 | `ERS:374-376` | ficha de lá |

- **Dependentes:** `TaxAssessment` (LIN-01); `PF`/`BC` derivado (LIN-206); saldos (LIN-207); ECF (LIN-304).
- **Recálculo:** nenhum automático. Alterar a linha depois do fechamento da Parte B não é barrado (REG-219.8); depois da apuração
  confirmada, também não (F-L01.1 do `INVENTARIO-REG.md`). A ECF só recusa quando a mudança altera o saldo de uma conta da Parte B.
- **Registro:** a trilha de auditoria registra a operação; a linha não guarda versão do catálogo além do código.

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, pelo que o
diff tocaria. Status inicial de todos: **aberto**. Nenhum achado afirma que uma regra diverge da norma. Os dois achados de
Correção tratam de coerência interna (o que a API aceita), não de número calculado.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-222.1 | regra sem fonte | cinco regras do e-Lalur que o próprio código marca como inferidas, com o PVA como oráculo: base do tributo (resultado + A − E); `indRelacao` da linha do Bloco F; sentido das contas 1071 e 2210; saldo zero sai `C`; compensação não pode deixar a conta credora | [OBS ✔] `LS:952`, `:1034`; `bF:5-6`; [OBS] `pbB:29`; `LS:373` | UX: prejuízo fiscal e saldos da Parte B gravados por regra que ninguém conferiu fora do código | Produto | D1: nenhuma mudança de código | 3 | 2 | 1 | 6.00 | nenhuma no código; levar as cinco ao gate H1b (Q-01) | aberto |
| F-202.1 | mesma regra aplicada de formas diferentes | a contagem de meses (`monthsBetweenInclusive`) está copiada em `DS` e em `PBR`; os dois comentários dizem que é a fórmula de `FixedAssetService`, que não a define | [OBS ✔] `DS:45-50`; `PBR:12-15`; busca em `server/src` | DX: a série contábil e a fiscal contam meses por cópias separadas; se uma mudar, a diferença aparece como ajuste no Bloco F | Representação | D2: função única em `M/FixedAsset.model.ts`, mesmo resultado | 2 | 2 | 1 | 4.00 | uma definição no model, importada pelos dois; comentários corrigidos | aberto |
| F-224.1 | dependente que não recalcula | reabrir a Parte B apaga só o fechamento: as linhas de sistema do Bloco F e os `PF`/`BC` de sistema continuam vivos com os valores do fechamento desfeito; o JSDoc diz "apaga a materialização do período" | [OBS ✔] `LS:1167-1193`, `:982-987`, `:1089-1127` | AX/UX: quem lê o JSDoc ou a tela depois de reabrir não sabe que há linhas derivadas de um fechamento que não existe mais | Representação | D1: só o JSDoc | 2 | 2 | 1 | 4.00 | o JSDoc de `reopenParteB` passa a dizer o que fica e quando é refeito. Mudar o comportamento é Q-04 | aberto |
| F-225.1 | mesma regra aplicada de formas diferentes | a guarda "linha de sistema só se arquiva" vale para o Bloco F e para o `PF`/`BC`, mas não para a linha de sistema do JCP: `updateEntry` só barra os códigos 86, 161 e 91.01 | [OBS ✔] `LS:489-492`; [OBS] `IOE:385` | UX: o valor de uma exclusão ou adição do JCP gravada pelo sistema pode ser trocado pela API, e a apuração e a ECF passam a usar o número digitado, desligado do cálculo confirmado | Correção | D3: 400 novo, visível | 2 | 2 | 1 | 4.00 | depois de Q-05: a guarda passa a valer para toda linha `origem 'system'`. Não muda número calculado | aberto |
| F-219.1 | alteração retroativa em período fechado | linha da Parte A, conta da Parte B (saldo inicial) e movimento são criados, alterados e arquivados sem consulta ao fechamento do período | [OBS ✔] busca em `LS` (REG-219.8); SOT-09 | UX: ajuste lançado depois do fechamento entra na apuração, que lê as linhas vivas, com o prejuízo derivado e os saldos do fechamento antigo; a ECF só recusa se o saldo de alguma conta mudar | Correção | D3: 400 novo ou marca de "desatualizado", visível | 3 | 2 | 2 | 3.00 | depois de Q-04: recusar a escrita em período fechado ou marcar o fechamento como desatualizado. Refazer o derivado muda resultado calculado: **exige validador e cenário de referência externo** | aberto |
| F-202.2 | regra sem cenário de referência | depreciação, amortização de benfeitoria, baixa e limite de despesa (REG-201 a 207): nenhum caso com esperado externo; nenhum validador | [OBS] busca nos testes (Parte A) | AX: não há como dizer se a quota está certa sem alguém de fora | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código | aberto |
| F-209.1 | regra sem cenário de referência | JCP (REG-208 a 212): o esperado é calculado no próprio teste | [OBS] `jcpConfirm.integration.test.ts:148-155` | AX: idem | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código | aberto |
| F-214.1 | regra sem cenário de referência | IRRF na distribuição de lucros (REG-213 a 217): idem | [OBS] busca nos testes (Parte C) | AX: idem | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código | aberto |
| F-218.1 | regra sem cenário de referência | e-Lalur e e-Lacs (REG-218 a 226): o oráculo declarado é o PVA; gate H1b aberto | [OBS ✔] `docs/plano/gates/H1b.md:6`; `LS:952` | AX: idem | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende do gate H1b | aberto |
| F-204.1 | resultado sem registro da regra usada | o lançamento da quota e a auditoria guardam valor, bem e mês; taxa, `k` e base não ficam em lugar nenhum | [OBS ✔] `DS:255-266`; [OBS] `DS:299` | AX: "por que esta quota tem este valor?" só se responde refazendo a conta com o cadastro atual do bem | Produto | D3: campo novo no payload de auditoria (aditivo) | 2 | 2 | 2 | 2.00 | taxa, `k` e base no payload de auditoria da quota | aberto |
| F-205.1 | valor sem linhagem reconstruível | o saldo de abertura do bem é digitado e não é comparado com a série; os meses anteriores ao primeiro período aberto não têm lançamento | [OBS ✔] `FAS:221-230`; `DS:243-246`; F-16.3 do `INVENTARIO-INV.md` | UX: abertura menor que a série deixa o bem sem nunca chegar a `FULLY_DEPRECIATED` [INF] | Produto | D3: aviso novo | 2 | 2 | 2 | 2.00 | Q-03 | aberto |
| F-L201.1 | dependente que não recalcula | mês que ficou sem rodada não é recuperado pelas rodadas seguintes; não há agendador | [INF] de [OBS ✔] `DS:243-246`; [OBS] busca em `server/src/jobs/` | UX: quota de um mês esquecido só entra se alguém rodar aquele mês com o período ainda aberto | Produto | D3 | 2 | 2 | 2 | 2.00 | Q-03 | aberto |
| F-L203.1 | dependente que não recalcula | JCP confirmado não é refeito nem avisado quando o razão do período, os sócios ou a TJLP mudam | [OBS] LIN-203 | UX: limite dedutível e linhas do e-Lalur ficam com a foto do dia da confirmação | Produto | D3 | 2 | 2 | 2 | 2.00 | Q-03 do `INVENTARIO-REG.md` | aberto |
| F-L205.1 | dependente que não recalcula | as linhas do Bloco F não são refeitas quando uma quota do período é lançada ou um bem é baixado depois do fechamento; o diagnóstico não acusa | [INF] de [OBS ✔] `LS:979-987`; [OBS] `LS:1217-1258` | UX: diferença fiscal × contábil gravada sobre quotas que já mudaram | Produto | D3 | 2 | 2 | 2 | 2.00 | Q-04 | aberto |
| F-L206.1 | resultado sem registro da regra usada | a base do tributo e o resultado contábil usados no fechamento não são gravados; o `PF`/`BC` guarda só o valor | [OBS ✔] `LS:1083`, `:1118-1121`, `:1156-1162` | AX: não há como reconstituir de onde veio o prejuízo derivado | Produto | D3: campo novo no payload de auditoria do fechamento | 2 | 2 | 2 | 2.00 | base e resultado por tributo no payload de auditoria do fechamento | aberto |
| F-217.1 | mesma regra aplicada de formas diferentes | "lucros acumulados" é medido por grupo do mapa do perfil no JCP e por prefixo de código de conta no aviso da distribuição | [OBS] `IOE:473-494`; `PDS:56-59`, `:389-400` | DX/AX: dois caminhos para o mesmo saldo, sem referência cruzada | Representação | D1: só comentário | 2 | 2 | 2 | 2.00 | comentário cruzado nos dois pontos. Unificar muda resultado: fora desta ação | aberto |
| F-202.3 | mesma regra aplicada de formas diferentes | o teto da série acumulada na base está escrito em `DS` e de novo em `PBR` | [OBS ✔] `DS:60`; `PBR:38-39` | DX | Representação | D2 | 1 | 2 | 1 | 2.00 | junto com F-202.1: uma função "acumulada com teto" no model | aberto |
| F-211.1 | valor fixo que deveria variar por período | comentários fixam números que o código lê da tabela: "17,5%", "R$ 50 mil … 10%", "hoje 2026-01-31" | [OBS ✔] `ioe:110`; `pd:6`; [OBS] `PDS:337-338` | AX: o comentário fica errado quando a linha da tabela mudar | Representação | D1: só comentário | 1 | 2 | 1 | 2.00 | o comentário aponta a tabela e a chave, sem o número | aberto |
| F-219.2 | valor fixo que deveria variar por período | catálogo de linhas único, do Leiaute 12, para qualquer ano | [OBS] fixture `:2-5`; `Lm:181` | AX: ano de outro leiaute é validado contra as linhas do L12 | Produto | D3: catálogo novo, aditivo | 2 | 2 | 3 | 1.33 | Q-06 | aberto |
| F-L205.2 | valor sem linhagem reconstruível | a linha do Bloco F guarda o total por conta, sem os números por bem | [OBS ✔] `LS:1019-1027` | AX: não se sabe quais bens formaram a linha | Produto | D3 | 2 | 1 | 2 | 1.00 | junto com F-L206.1: os números por bem no payload de auditoria | aberto |
| F-201.1 | regra sem vigência | a linha do Anexo que dá a taxa é escolhida pela data de hoje, não pela data do bem; hoje há uma só vigência na tabela | [OBS ✔] `DRS:62-75`; F-01.3 do `INVENTARIO-REG.md` | UX: quando houver segunda vigência, bem cadastrado depois recebe a taxa nova qualquer que seja a data de aquisição | Produto | D3 | 2 | 1 | 2 | 1.00 | Q-02 | aberto |
| F-211.2 | regra sem vigência | números com efeito fiscal fixos no código: códigos de receita `5706` e `1841`, ano 2025 da transição, dia 20, 3º dia útil, divisão por 2 do limite do JCP | [OBS ✔] `ioe:92`, `:141`, `:158`; `pd:20`, `:22`, `:122` | AX: parte dos números está na tabela e parte no código | Produto | D4: virar linha de tabela é dado novo | 2 | 1 | 3 | 0.67 | soma à lista de F-01.5 do `INVENTARIO-REG.md` (Q-02 de lá) | aberto |

Total: **22 achados**: 2 de Correção, 15 de Produto e 5 de Representação. **26 fichas de regra e 8 fichas de linhagem.**
Estado das 26 fichas de regra: **0 validadas, 26 assumidas**. Uma sub-regra tem registro parcial de conferência em gate fechado
pelo dono: REG-223.4 (pares código × conta do Bloco F, fold de 28/10 do D1).

---

# Fechamento

## 1. Cobertura

**Caminhos do pedido, conferidos por Glob:** todos existem (`Sv/DepreciationService.ts`, `DepreciationRateService.ts`,
`FixedAssetService.ts`, `InterestOnEquityService.ts`, `ProfitDistributionService.ts`, `LalurService.ts`, `M/Lalur.model.ts`).
`ProfitDistributionEvent` é model do `schema` (`:2114-2152`), sem arquivo próprio. Arquivos do mesmo assunto fora da lista do
pedido, incluídos: `M/FixedAsset.model.ts`, `M/fixedAssetLimits.ts`, `M/interestOnEquity.ts`, `M/profitDistribution.ts`,
`M/lalurBlocoF.ts`, `Sv/FixedAssetParteBReader.ts`, `Sv/FixedAssetClassService.ts`, `Sv/lalurParteBBalances.ts`. O `ParteB.ts` que
a coleta bruta cita não existe: é `Sv/FixedAssetParteBReader.ts`.

**Lido pela sessão principal** (marca ✔):
- por inteiro: `M/interestOnEquity.ts`, `M/profitDistribution.ts`, `M/lalurBlocoF.ts`, `Sv/FixedAssetParteBReader.ts`,
  `SL/models/hoje.ts`;
- em trechos: `Sv/LalurService.ts:483-494` e `:936-1197` (de 1310 linhas); `Sv/DepreciationService.ts:40-89` e `:180-294` (de 354);
  `Sv/FixedAssetService.ts:84-133` e `:200-334` (de 492); `M/FixedAsset.model.ts:26-110` (de 235);
  `Sv/DepreciationRateService.ts:40-101` (de 139); notas de gate `D1.md:34-49`, `D3b.md:1-24` e os cabeçalhos de `H1`, `H1b`, `H2`.

**Só pelos leitores** (duas passagens; nenhuma linha reaberta pela sessão principal):
- **`Sv/InterestOnEquityService.ts` e `Sv/ProfitDistributionService.ts` inteiros.** As fichas REG-208, REG-212, REG-213, REG-217
  e as etapas de LIN-203 e LIN-204 que citam `IOE` e `PDS` dependem só deles.
- `Sv/LalurService.ts:1-482`, `:495-935` e `:1198-1310` (validação de linha, conta, movimento, abertura, diagnóstico, avisos);
  `M/Lalur.model.ts`; `Sv/lalurParteBBalances.ts`; `R/LalurRepository.ts`.
- `Sv/DepreciationService.ts:90-179` e `:295-354` (rodada mensal, `reconcile`); `Sv/FixedAssetService.ts:134-199` e `:335-492`;
  `Sv/FixedAssetClassService.ts`; `M/fixedAssetLimits.ts`; `M/FixedAsset.model.ts:111-235` (casamento por NCM);
  `R/FixedAssetRepository.ts`, `R/DepreciationRateRepository.ts`, `R/InterestOnEquityRepository.ts`,
  `R/ProfitDistributionRepository.ts`; `SA/dtos/FixedAssetDto.ts`; `M/janelaApuracao.ts`.
- `schema`: os models `FixedAsset`, `FixedAssetClass`, `DepreciationRate`, `ProfitDistributionEvent`,
  `InterestOnEquityCalculation`, `InterestOnEquityAllocation`, `LalurEntry`, `LalurParteB*`, `LalurProcess`,
  `LalurEntryParteBLink`, `LalurEntryJournalEntry`, só pela lista de campos com linha.

**Não varrido, ou só por busca:**
- `Sv/PayableService.ts`: o rascunho de bem a partir da nota e a conferência do limite de despesa foram localizados por busca
  (`:1399-1403`, `:1635-1638`, `:1669-1684`); o trecho não foi lido.
- `Sv/TaxAssessmentService.ts` e `M/taxAssessmentCalc.ts`: só as linhas que leem o e-Lalur (`TAS:888-936`; `calc:654-673`);
  `ajustesParteA` lido até `:702`. O outro lado está em REG-06 e LIN-01.
- `Sv/SpedEcfRealGenerationService.ts`: não lido aqui; citado pelas fichas REG-313 e LIN-304. `quarterWindows`
  (`Sv/SpedEcfGenerationService.ts`) e `incomeStatement` (`Sv/AccountingReportService.ts`): não lidos; são REG-317 e LIN-306.
- `Sv/CompanyFiscalProfileService.ts` (`formaEfetiva`), `M/partner.ts` (além de três símbolos), `M/dates.ts`, `M/closing.ts`,
  `M/ledgerStatus.ts`, `SA/fixtures/ChartOfAccountsFixture.ts` (`PREFIXOS_SALDO_LUCRO`): não lidos.
- Consumidores do JCP e da distribuição (`Sv/ReinfService.ts`, `Sv/TaxSimulationService.ts`, `Sv/PartnerService.ts`): só por busca.
- DTOs `DepreciationDto`, `DepreciationRateDto`, `FixedAssetClassDto`, `InterestOnEquityDto`, `LalurDto` e `ProfitDistributionDto`
  (fora das linhas `:47-48`): não lidos. Controllers (`fixedAssetController`, `lalurController`, `interestOnEquityController`,
  `profitDistributionController`): só por busca de chamador.
- **Dados:** das 220 linhas de `DEPRECIACAO_ANEXO_III` só a primeira foi lida; a diferença para as 222 de um teste não foi
  reconciliada. De `TJLP`, `IRRF_DISTRIBUICAO`, `FERIADO_NACIONAL` e `TRANSICAO_APROVACAO_ATE`: contagem e a `fonte` da primeira
  linha. De `ecf-l12-linhas.json`: cabeçalho, nomes das abas e contagem de códigos (1024); nenhuma linha conferida.
- **Testes:** só busca por termos; nenhum arquivo de teste lido por inteiro. **Documentos de planejamento** que os comentários
  citam (BRIEFs, "C8 emenda 3.2", "F-IRD", "[D05]" etc.) e `docs/accounting/RUNBOOK-H2-IMOBILIZADO.md`: não abertos.
- `my-app/**`: não varrido nesta parte (o que a tela repete do imobilizado está na INV-16). `server/src/jobs/**`: só busca por
  agendador de depreciação, de JCP e de distribuição (nenhum achado).
- **Proporção de evidência dos achados de Score ≥ 3:** reabertos pela sessão principal F-222.1 (três das cinco regras), F-202.1,
  F-224.1, F-225.1 (a guarda; a gravação pelo JCP não) e F-219.1 (por busca no arquivo, não por leitura dos nove métodos);
  **não reabertos:** F-202.2, F-209.1 e F-214.1 (busca dos leitores nos testes) e a parte de F-218.1 que depende dos testes.

## 2. Abaixo do piso

Contagem **parcial**, só do que foi visto:

| Diretório | O quê | Quantos |
|---|---|---|
| `SA/models` | texto de apresentação da taxa diária (`taxaDiariaTexto`) | 1 |
| `SA/services` | payloads de auditoria e rótulos de mensagem (taxa criada ou ocultada; movimento da Parte B; `rotuloAtivo`/`rotuloClasse`) | 3 |

**Total contado: 4.** Controle de concorrência (CAS de versão e de status) e unicidade não foram recontados: estão em SM-24, SM-25,
SM-26, INV-16 e INV-21.

## 3. As ações de maior score com Classe = Representação e D ≤ D2

Só cinco achados cumprem o critério; a lista não chega a dez. Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois
ID. Nenhuma muda resultado calculado.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-202.1 | uma definição de `monthsBetweenInclusive` em `M/FixedAsset.model.ts`, usada pela série contábil e pela fiscal | 4.00 | D2 |
| 2 | F-224.1 | JSDoc de `reopenParteB` diz que as linhas de sistema ficam até o próximo fechamento | 4.00 | D1 |
| 3 | F-217.1 | comentário cruzado entre as duas medidas de "lucros acumulados" (JCP e aviso da distribuição) | 2.00 | D1 |
| 4 | F-202.3 | "acumulada com teto" em uma função do model, junto com F-202.1 | 2.00 | D2 |
| 5 | F-211.1 | comentários de alíquota e limite apontam a tabela e a chave, sem o número | 2.00 | D1 |

F-202.1 e F-202.3 mexem em código de cálculo: os testes de caracterização têm de passar sem edição, e não há cenário de
referência externo para a depreciação (F-202.2).

## 4. Achados de Classe = Correção, por score

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-225.1 | a linha de sistema do JCP no e-Lalur aceita alteração de valor, relação e conta pela API; as do Bloco F e o `PF`/`BC` não | a guarda de linha de sistema passa a valer para toda `origem 'system'`. Não muda número calculado | 4.00 | D3 | Q-05 |
| 2 | F-219.1 | linha da Parte A, conta e movimento da Parte B são gravados em período com a Parte B fechada, sem aviso; o derivado do fechamento fica velho | recusar a escrita em período fechado, ou marcar o fechamento como desatualizado. Refazer o derivado é mudar resultado calculado: **exige validador e cenário de referência externo** | 3.00 | D3 | Q-04 |

Os efeitos descritos nos dois são [INF]: a leitura mostra a ausência da guarda, não um caso reproduzido. Nenhum outro achado é de
Correção porque esta execução não julga regra contra a norma.

## 5. Questões abertas

**Q-01: quem valida as regras que o código marca como inferidas, e com que cenário? (F-222.1, F-218.1)**
- Alternativas: (a) esperar o gate H1b e guardar no repositório o arquivo validado pelo PVA com os valores esperados; (b) levar
  as cinco regras ao contador como perguntas fechadas, antes do H1b; (c) manter como está.
- Recomendação: (a), com (b) para o que o PVA não exercita. É a única que deixa um cenário de referência no repositório. Custo:
  rodar o H1b, que é gate humano.
- Bloqueado: F-222.1, F-218.1 e a passagem de qualquer ficha da Parte D de "assumida" a "validada".

**Q-02: qual data escolhe a linha do Anexo III que dá a taxa do bem? (F-201.1)**
- Alternativas: (a) hoje, como está; (b) a data de aquisição; (c) a data de ativação.
- Recomendação: (b) ou (c), decidida pelo validador, com a data passada pelo chamador. Custo: mudar a interface do catálogo e os
  quatro chamadores. Enquanto houver uma só vigência na tabela o resultado é o mesmo; com duas, a taxa escolhida muda: é Correção
  em domínio regulado e **exige validador e cenário de referência externo**.
- Bloqueado: F-201.1.

**Q-03: saldo de abertura do bem e meses sem rodada (F-205.1, F-L201.1)**
- Alternativas: (a) avisar, sem bloquear, quando a abertura difere da série esperada e quando há mês anterior sem lançamento;
  (b) oferecer rodada de recuperação que lance a diferença acumulada; (c) manter e documentar.
- Recomendação: (a). Torna visível sem mudar número. Custo: uma comparação na ativação e na rodada, e um campo de aviso na
  resposta. (b) cria lançamento novo e pede decisão sobre a competência.
- Bloqueado: os dois achados.

**Q-04: o que acontece com o que o fechamento da Parte B derivou quando se reabre, ou quando algo muda depois? (F-219.1, F-224.1,
F-L205.1; SOT-09)**
- Alternativas: (a) recusar escrita em período fechado (linha, conta, movimento) e, ao reabrir, arquivar as linhas e movimentos de
  sistema do período; (b) aceitar a escrita e marcar o fechamento como desatualizado, com o diagnóstico passando a refazer a base
  e o Bloco F; (c) manter, só com o JSDoc de F-224.1.
- Recomendação: (a). Uma regra só ("derivado existe enquanto o fechamento existe"). Custo: 400 novo em nove métodos, mudança
  visível, e quem hoje ajusta sem reabrir passa a ter de reabrir em ordem.
- Bloqueado: os três achados e a divergência possível da SOT-09.

**Q-05: a linha de sistema do JCP no e-Lalur pode ser editada? (F-225.1)**
- Alternativas: (a) não: mesma guarda do Bloco F, e quem quer outro valor cancela e refaz o JCP; (b) sim, e a ficha REG-225 passa
  a dizer que só o Bloco F e o `PF`/`BC` são protegidos.
- Recomendação: (a). Custo: um 400 novo. Bloqueado: F-225.1.

**Q-06: catálogo de linhas por leiaute (F-219.2)**
- Alternativas: (a) um catálogo por leiaute, escolhido pelo ano, como a versão do leiaute em REG-311; (b) manter o do Leiaute 12 e
  registrar que ano de outro leiaute não é suportado.
- Recomendação: (b) agora, (a) quando houver leiaute novo. Custo de (a): script de geração por leiaute e escolha por ano.
- Bloqueado: F-219.2.

**Q-07, fora dos tipos do tema G: bem totalmente depreciado não pode ser baixado pelo serviço**
- `disposeAsset` só aceita `ACTIVE` [OBS ✔] `FAS:256-258`; o CAS do repositório aceita `ACTIVE` e `FULLY_DEPRECIATED`
  [OBS] `FAR:161-162` (o segundo status aparece quando a quota do mês da baixa esgota a base dentro da mesma chamada). Um bem que
  já estava `FULLY_DEPRECIATED` fica sem comando de baixa: custo e depreciação acumulada permanecem no razão, e as linhas de baixa
  do Bloco F (REG-223.4) nunca são geradas para ele.
- Alternativas: (a) o serviço aceita os dois status; (b) manter e registrar a baixa de bem esgotado como lançamento manual.
- Recomendação: (a), como achado da ficha SM-26 do `INVENTARIO-SM.md` (Correção, D3). Esta execução não edita aquele arquivo.

**Q-08: pontos para o validador (nenhuma suspeita formada)**

Esta execução não usou conhecimento de norma e não formou suspeita de divergência. Ficam listadas, para quem validar, as decisões
de cálculo que o código toma sem fonte normativa ao lado ou com fonte só interna:
- mês de ativação e mês de baixa contam inteiros, sem rateio por dia (REG-202.4, REG-206.3);
- a série fiscal usa o custo sem residual e para no custo (REG-223.2);
- o lucro do período para o limite do JCP exclui só as contas de despesa de JCP e de IRPJ do perfil (REG-210.2); a metade é
  truncada (REG-210.1); total de juros negativo vira zero (REG-209.4);
- o IRRF do JCP é arredondado por sócio, sem ajuste do resto (REG-211.2);
- o lucro de transição conta no limite mensal e sai da base (REG-214.4);
- a base do tributo no fechamento ignora as linhas de tipo `P` e `L` (REG-222.2);
- a tabela `TJLP` só tem as quatro linhas de 2026, e a `DEPRECIACAO_ANEXO_III` tem 220 linhas na migração contra 222 citadas num
  teste (REG-209, REG-201).
