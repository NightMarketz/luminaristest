# Inventário de regras de domínio regulado e linhagem (descoberta): fechamento, recálculo, SPED e demonstrativos

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

> **Complemento do `INVENTARIO-REG.md`** (parte 3 de 4 da divisão por diretório aprovada pelo dono em 2026-11-10). Cobre
> encerramento do exercício, períodos, ECD, ECF (Presumido e Real), arquivo do MIT, demonstrativos e plano referencial.
> IDs desta parte: `REG-301` em diante, `LIN-301` em diante, achados `F-3nn.k` e `F-L3nn.k`. **Cobertura parcial dentro da
> parte:** ver o item 1 do fechamento antes de usar qualquer contagem.

- **Tema:** G, regras de domínio regulado e linhagem de dados. **Prefixo:** REG.
- **Data:** 2026-11-10. **Commit analisado:** `d3cf331e7` (`main` no #1148; branch `claude/implicit-state-machines-inventory-e766ea`).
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
- **Limite desta execução:** o inventário registra o que o código **aplica**. Não afirma o que a norma, o leiaute do SPED ou a
  prática contábil exigem, não julga se a regra está certa e não usou pesquisa legal (nem `legal.py`, nem web, nem acervo de leis).
  "Fonte normativa" é cópia do que o código ou um documento do repositório cita, com o local: **a citação não foi conferida contra
  a norma nem contra o manual**. Suspeita de divergência está em "Questões abertas" como "suspeita a validar", nunca como achado.

## Legenda e método

- `S/` = `server/src/`; `SA/` = `server/src/features/accounting/`; `Sv/` = `SA/services/`; `M/` = `SA/models/`; `L/` = `S/lib/`;
  `schema` = `server/prisma/schema.prisma`.
- Abreviações de arquivo: `ECS` = `Sv/ExerciseClosingService.ts`; `PerS` = `Sv/PeriodService.ts`; `PS` = `Sv/PostingService.ts`;
  `TAS` = `Sv/TaxAssessmentService.ts`; `SGS` = `Sv/SpedGenerationService.ts` (ECD); `EGS` = `Sv/SpedEcfGenerationService.ts`
  (ECF Presumido); `ERS` = `Sv/SpedEcfRealGenerationService.ts` (ECF Real); `sped` = `L/sped.ts`; `ecf` = `L/ecf.ts`;
  `ecfReal` = `L/ecfReal.ts`; `EL` = `M/taxAssessmentEcfLinhas.ts`; `MIT` = `Sv/MitExportService.ts`;
  `ARS` = `Sv/AccountingReportService.ts`; `SMF` = `Sv/StatementMappingFixture.ts`; `RMS` = `Sv/ReferentialMappingService.ts`;
  `RCS` = `Sv/ReferentialCatalogService.ts`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha. **[OBS]** sem ✔: a linha veio da coleta (quatro leitores só com
  `Read`/`Grep`/`Glob`, instruídos a copiar o que está escrito, sem classificar) e **não foi reaberta**. **[INF]**: inferido, com a
  base declarada. "não localizado" = busca feita sem achado; não prova inexistência fora do que foi varrido (ver Cobertura).
- **Estado da regra:** *validada* = fonte citada no repositório **e** registro de validação no repositório; *assumida* = qualquer
  outro caso. Registro de validação aceito: nota de gate em `docs/plano/gates/` com `estado: "done"` fechada pelo dono. Runbook com
  desfecho em branco, ou com passo assinado só por agente, **não** conta.
- **Registros de validação localizados para esta parte** (lidos pela sessão principal):
  - gate **X2** `done`: "PASSOU 24/09 — catálogo RFB 2025 (1.123 contas) importado, validação viva provada; runbook assinado pelo
    dono (#372)" [OBS ✔] `docs/plano/gates/X2.md:6-7`. Alcance: o conteúdo do catálogo do plano referencial de 2025 e a validação
    de destino analítico. Não alcança regra de cálculo, ECD nem ECF.
  - gate **D3b** `done` ("Corpus ECF/Anexo III (fontes oficiais)") [OBS ✔] `docs/plano/gates/D3b.md:5-7`: é a guarda dos arquivos
    de fonte no repositório, não a conferência de uma regra. Não conta como validador.
  - gate **H1** (PVA em Lucro Presumido: ECD + apuração + ECF): `human-open` [OBS ✔] `docs/plano/gates/H1.md:6`. O detalhe do
    estado registra "22/10 (tentativa 3, #837): ECD validada no PVA com 0 erros … ECF importa depois do L10 e a presunção do PVA
    fecha com a receita; a validação da ECF para porque o PVA só recupera ECD assinada — passo 6 PAUSADO" e "DESFECHO e ASSINATURA
    do dono pendentes" [OBS ✔] `H1.md:7`. **Não conta como validação**: é evidência de execução com o gate aberto.
  - gates **H1b** (2ª passada em Lucro Real), **H3** e **P4** (instalar validadores): `human-open` [OBS ✔] grep de `estado:` em
    `docs/plano/gates/`.
- Ficha de regra, campos: Enunciado · Condições e exceções · Vigência · Entradas · Classe · Fonte normativa · Validador · Estado ·
  Cenários de referência. Regras vizinhas do mesmo cálculo estão agrupadas numa ficha, com as sub-regras numeradas (`REG-3nn.k`).
- Ficha de linhagem (`LIN-3nn`), campos: Valor · Origem · Transformações (Etapa | Regra | Local | Evidência) · Dependentes ·
  Recálculo · Registro.
- Itens já fichados são citados pelo ID de lá, sem ficha nova para o mesmo fato: `REG-01` a `REG-25` e `LIN-01` a `LIN-06` do
  `INVENTARIO-REG.md`; `SM-`, `INV-` e `SOT-` dos inventários de mesmo nome.
- **Campos comuns** (valem para toda ficha de regra, salvo o que a ficha disser): *Validador* nenhum; *Estado* assumida. A coluna
  "Fonte citada" é cópia do comentário do código, com o local.

---

# Parte A: encerramento do exercício e períodos

O ciclo de vida do período (`FUTURE`, `OPEN`, `SOFT_CLOSED`, `HARD_CLOSED`) está em **SM-17**; "só período OPEN recebe lançamento"
em **INV-05**; "HARD_CLOSED não reabre" em **INV-07**. Aqui ficam só as regras com efeito contábil que esses inventários não fichavam.

## REG-301 Encerramento do exercício (lançamento de apuração do resultado)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | recusa encerrar se existir apuração de tributo `CONFIRMED` do ano com provisão pendente | vale para **qualquer** apuração da PJ no ano, não só da unidade que encerra; pendente = `CONFIRMED`, sem lançamento, e valor de provisão ≠ 0 ou crédito/retenção de PIS/COFINS no mês | "ADR §7"; decisão do dono 04/10 (L-D, L-C) | [OBS ✔] `ECS:65-76`; `TAS:173-185` |
| 2 | lê o saldo de cada conta na janela 01/01 a 31/12 do ano (UTC), lançamentos `Posted`, `Reconciled` e `Reversed`, **sem** os de `sourceType = 'closing'` | a janela começa em 01/01 "para o 2º encerramento anual não reinflar o ano anterior" | — | [OBS ✔] `ECS:78-93`; `S/…/repositories/PostingRepository.ts:59-91`; `M/ledgerStatus.ts:18` (grep) |
| 3 | conta entra se `acceptsEntries` e natureza `Revenue` ou `Expense`; saldo = débitos − créditos; uma perna por conta com saldo ≠ 0, no lado oposto | ordem por código (determinismo); saldo zero não gera perna | — | [OBS ✔] `ECS:95-114` |
| 4 | contrapartida única na conta `RETAINED_EARNINGS_CODE` (`'2.3.1.01'`): soma > 0 debita, soma < 0 credita | só existe se a soma ≠ 0 | "Lucros ou Prejuízos Acumulados, `2.3.1`" (o comentário cita `2.3.1`; a constante é `2.3.1.01`) | [OBS ✔] `ECS:29-31`, `:120-131`; `SA/fixtures/ChartOfAccountsFixture.ts:203` (grep) |
| 5 | o lançamento sai datado `AAAA-12-31`, `sourceType 'closing'`, `sourceId` = ano, como gravador automático | um por (dono, unidade, exercício); chamar de novo **devolve o lançamento existente**, sem comparar com o razão atual | — | [OBS ✔] `ECS:40-43`, `:133-143`; `M/closing.ts:8-17`; `PS:356-365` |
| 6 | nenhuma conta de resultado com saldo → 400 "Não há saldo de contas de resultado" | — | — | [OBS ✔] `ECS:116-118` |
| 7 | perna acima de `MAX_CENTS` → 400 | teto de política, não de coluna | "ACC-014" | [OBS ✔] `ECS:146-155` |
| 8 | dezembro do ano tem de estar `OPEN` (o gate é o do `postEntry`) | o serviço **não** consulta o status de janeiro a novembro, não fecha período nenhum e não consulta o e-Lalur | — | [OBS ✔] `ECS:55-58`; arquivo lido inteiro (157 linhas), sem outra leitura de período; INV-05 |

- **Vigência:** sem vigência (regra fixa no código; o ano é parâmetro).
- **Entradas:** `Posting.debitCents`/`creditCents` agregados por `accountId`; `Account.nature`, `acceptsEntries`, `code`;
  `TaxAssessment` do ano (`status`, `provisaoEntryId`, memória).
- **Classe:** contábil.
- **Fonte normativa:** não informada. O cabeçalho cita o incremento (`BE-INCR-SPED-APURACAO`) e regras do validador pelo nome
  ("I155(dez)=0, J100 A=P", "PVA rejeita") [OBS ✔] `ECS:28-33`, `:81-82`, sem norma.
- **Cenários de referência:** nenhum de origem externa. Testes: `Sv/__tests__/ExerciseClosingService*.test.ts` não foram abertos.

## REG-302 Estorno do encerramento (reabrir o exercício)

- **Enunciado:** não existe operação "reabrir exercício": o encerramento se desfaz pelo estorno genérico de lançamento. Quando o
  lançamento estornado é de encerramento, o espelho herda `sourceType 'closing'` e o `sourceId` do original é renomeado para
  `closing:<ano>:reversed:<id>`, o que libera a chave para um novo encerramento [OBS ✔] `PS:638-643`, `:719-733`; `M/closing.ts:19-26`.
- **Condições e exceções:** o estorno exige motivo (400 sem ele) e período `OPEN` **na data do estorno**, que é a data informada
  pelo usuário, não a do original [OBS ✔] `PS:582-590`, `:650`. Nenhuma linha lida prende a data do estorno de um encerramento ao
  mesmo exercício [OBS ✔] `PS:575-768`. Só `Posted` estorna; `Reconciled` exige desconciliar antes (SM-16).
  O nome `reopenExercise` aparece só em comentário [OBS ✔] `M/closing.ts:20`; busca por `reopenExercise` em `server/src` fora de
  teste: só essa linha.
- **Efeito sobre os consumidores** [OBS ✔]: o original fica `Reversed` e continua em `LEDGER_STATUSES`; original e espelho ficam
  fora da DRE e do saldo pré-encerramento, porque os dois são `'closing'` (`PS:638-640`; REG-301.2). A ECD procura o encerramento
  por `findBySource('closing', String(ano))`, então depois do estorno deixa de emitir I350/I355 (`SGS:496-512`).
- **Vigência:** sem vigência. **Entradas:** o lançamento original e suas partidas. **Classe:** contábil.
- **Fonte normativa:** "ITG 2000 (R1) item 32 — o histórico do estorno deve precisar o motivo da retificação" [OBS ✔] `PS:582`.
  Para o tratamento do encerramento estornado: não informada (cita D3/D5 do incremento).
- **Cenários de referência:** nenhum.

## REG-303 Lançamento em período que já foi fechado e reaberto (registro extemporâneo)

- **Enunciado:** período `OPEN` com `closedAt` preenchido é tratado como "fechado e reaberto"; lançar ou estornar nele exige a
  razão do registro extemporâneo, e o histórico do lançamento recebe o sufixo "— registro extemporâneo; ocorrência em dd/mm/aaaa;
  razão: …" [OBS ✔] `PS:141-179`.
- **Condições e exceções:** `closedAt` é gravado ao fechar e **a reabertura não o limpa** [OBS ✔] `PS:151-153`;
  `SA/repositories/AccountingPeriodRepository.ts:65-75`. Pelo HTTP a razão digitada é obrigatória (400 sem ela); gravador
  automático (`automaticWriter`) sem razão recebe a razão fixa "lançamento automático (<sourceType>) processado depois do
  fechamento do período" [OBS ✔] `PS:170-178`. A mesma regra está reescrita na aprovação de rascunho e na importação
  [OBS] `Sv/EntryApprovalService.ts:244-249`, `:303-304`, `:500-507`; `Sv/DataExchangeImportService.ts:397-415` (grep, não reabertos).
- **O que a reabertura faz:** troca o status por CAS, grava a transição e um evento de auditoria. **Não toca nenhum valor
  dependente** (apuração confirmada, lançamento de encerramento, arquivo de ECD/ECF/MIT já gerado, pacote do contador)
  [OBS ✔] `PerS:158-193`, `:60-91`. Quem pode reabrir: SM-17 e o inventário AUT.
- **Vigência:** sem vigência. **Entradas:** `AccountingPeriod.status`, `closedAt`. **Classe:** contábil.
- **Fonte normativa:** "ITG 2000 (R1) item 36" e a decisão `D-2026-11-02-DELEGACAO-DONO` [OBS ✔] `PS:157-160`.
- **Cenários de referência:** nenhum.

## REG-304 Quem exige período fechado, e em que status

| k | Consumidor | O que exige | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | lançar e estornar | mês `OPEN` | — | INV-05; [OBS ✔] `PS:128-154` |
| 2 | encerrar o exercício | dezembro `OPEN`; nada sobre os outros meses | — | REG-301.8 |
| 3 | balancete de suspensão ou redução (Lucro Real anual) | meses anteriores `SOFT_CLOSED` **ou** `HARD_CLOSED`; mês não semeado conta como aberto | "IN RFB 1.700/2017 art. 52 § 4º; X7 BRIEF B item 15" | [OBS ✔] `TAS:203-204`; [OBS] `TAS:462` (grep); REG-06 |
| 4 | pacote ao contador (entrega da ECD/ECF) | **todos** os meses do período do arquivo `HARD_CLOSED`; mês não semeado conta como não fechado | "cédula 10/09 §6, F3"; F-CD7-a | [OBS ✔] `Sv/AccountingDeliveryService.ts:522-547` |
| 5 | gerar ECD, ECF Presumido e ECF Real | **nenhum status**: "no period gate" | "D7", "D8" (ADR do incremento) | [OBS ✔] `SGS:84-86`; `EGS:46-47`; `ERS:103-104` |
| 6 | gerar o arquivo do MIT | nenhum status de período; exige apuração `CONFIRMED` | — | [OBS ✔] `MIT:41-77` (arquivo lido inteiro) |
| 7 | upgrade do kit setorial | ano com `ecfRecibo` ou com algum mês `HARD_CLOSED` é "ano congelado" | "item 31" | [OBS] `S/lib/factory.ts:708-709`, `:737-738` (grep); pertence à parte 4 (classificação) |
| 8 | mudar o regime do ano | recusado depois de `ecfRecibo` gravado ("REGIME_TRAVADO") | "IN RFB 2.004/2021 art. 7º §2º" | [OBS] `Sv/CompanyFiscalProfileService.ts:189` (grep); pode sobrepor REG-07 |

- **Vigência:** sem vigência. **Entradas:** `AccountingPeriod.status`; `CompanyFiscalProfile.ecfRecibo`. **Classe:** operacional
  com efeito contábil e fiscal. **Fonte normativa:** por linha, na coluna. **Cenários de referência:** nenhum.

## LIN-301 Lançamento de encerramento e saldo de Lucros ou Prejuízos Acumulados (`2.3.1.01`)

- **Onde aparece:** Diário e razão; ECD (I200/I250 com `IND_LCTO = 'E'`, I155 de dezembro, I350/I355, J100); balanço (linha do PL).
- **Origem:** `Posting.debitCents`/`creditCents` das contas de resultado no ano, lançamentos `Posted`/`Reconciled`/`Reversed`,
  menos os `'closing'`.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| conferir provisões pendentes do ano | REG-301.1 | `ECS:65-76` | [OBS ✔] |
| somar por conta na janela do ano, sem `'closing'` | REG-301.2 | `ECS:84-93` | [OBS ✔] |
| filtrar contas de resultado analíticas e inverter o lado | REG-301.3 | `ECS:95-114` | [OBS ✔] |
| fechar contra `2.3.1.01` | REG-301.4 | `ECS:120-131` | [OBS ✔] |
| postar em 31/12 com chave `('closing', ano)` | REG-301.5; INV-01, INV-04, INV-05 | `ECS:133-143` | [OBS ✔] |

- **Dependentes:** I355 e I350 da ECD (REG-306), que **recalculam** o saldo pré-encerramento na geração em vez de ler as pernas
  do lançamento; I155 de dezembro e J100 (LIN-302); balanço patrimonial (LIN-307); abertura do ano seguinte na ECD.
- **Recálculo:** o lançamento de encerramento é um retrato do razão no instante do encerramento. Lançamento novo em conta de
  resultado do mesmo ano, feito depois (qualquer mês ainda `OPEN`, ou reaberto), é aceito pelo gate de período e **não refaz nem
  invalida** o encerramento: nenhum gatilho localizado em `ECS`, `PerS` ou `PS` [OBS ✔ dos trechos lidos; a ausência é INF].
  Chamar `closeExercise` de novo devolve o lançamento antigo (REG-301.5). Para refazer é preciso estornar (REG-302) e encerrar de
  novo. Período `HARD_CLOSED`: nada entra, então o retrato não envelhece; `SOFT_CLOSED` reaberto: envelhece em silêncio.
- **Registro:** o lançamento guarda `sourceType`, `sourceId`, autor e número. Não guarda quais contas eram "de resultado" na hora
  (a regra é natureza `Revenue`/`Expense`, lida do cadastro vivo) nem a versão do código [INF: nenhum campo com esse papel em
  `ECS:133-141`].

---

# Parte B: ECD (SPED Contábil)

Para as fichas REG-305 a REG-309: **Classe** fiscal (obrigação acessória) sobre dado contábil. **Fonte normativa** geral citada:
"Manual de Orientação do Leiaute 9 da ECD — Anexo ao ADE Cofis nº 01/2026 (janeiro/2026, 235 p.)" [OBS] `sped:11-12`.
**Validador:** nenhum (gate H1 `human-open`; ver legenda). **Estado:** assumida.
**Cenários de referência:** não há arquivo aceito pelo validador guardado como esperado. Há testes que nasceram de rejeições do
PVA e as citam: "PVA ECD 10.4.1, 13/10: 173 × 'Conteúdo do campo inválido' no I250.HIST", "Registro obrigatório não encontrado → 0007",
"Não deve existir mais de uma linha de nível igual a 1 na DRE" [OBS] `Sv/__tests__/SpedGenerationService.test.ts:599`, `:622`,
`:636`, `:646-647`; `L/__tests__/sped.test.ts:5`, `:150`, `:191`, `:547` (grep da coleta; arquivos de teste não abertos).

## REG-305 ECD: plano de contas, saldos mensais e Diário (I050, I150/I155, I200/I250)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | `COD_NAT` pela natureza: Asset→`01`, Liability→`02`, Equity→`03`, Revenue **e** Expense→`04`, outro→`09` | — | — | [OBS] `SGS:48-62` |
| 2 | nível = número de segmentos do código; conta superior = código sem o último segmento, só se existir no plano; `IND_CTA` = `A` se `acceptsEntries`, senão `S` | — | — | [OBS] `SGS:64-73`, `:381-396` |
| 3 | `DT_ALT` de toda conta = 01/01 do exercício | comentário: "MVP: data de alteração = início do exercício" | — | [OBS] `SGS:385` |
| 4 | saldo de abertura = soma de todos os lançamentos até 31/12 do ano anterior, **sem** excluir `'closing'` e sem data inicial | — | — | [OBS ✔] `SGS:400-403` |
| 5 | universo do I155: contas analíticas com abertura ≠ 0 ou movimento em algum mês | conta apagada do plano sai do universo | — | [OBS ✔] `SGS:405-431` |
| 6 | por mês: débitos e créditos do mês (UTC, dia 1 00:00 ao último dia 23:59:59.999); saldo final = inicial + débito − crédito, levado ao mês seguinte | status `Posted`, `Reconciled`, `Reversed`; nenhum `sourceType` excluído | "D11" | [OBS ✔] `SGS:413-453` |
| 7 | Diário: todos os lançamentos do ano nos mesmos status; partidas ordenadas por código e depois por débito decrescente | — | "D9" | [OBS ✔] `SGS:455-466` |
| 8 | partida: valor = débito se > 0, senão crédito; indicador `D` se débito > 0, senão `C`; histórico = descrição do lançamento | partida com débito e crédito zero sai `C` | — | [OBS ✔] `SGS:467-475` |
| 9 | valor do lançamento = soma dos débitos; número = `entryNumber`; `IND_LCTO` = `E` se `sourceType 'closing'`, senão `N` | o estorno de um encerramento também é `'closing'` (REG-302), então também sai `E` [INF de `PS:642-643`] | "BE-INCR-SPED-APURACAO D7"; "Leiaute 9, I200 field 05" | [OBS ✔] `SGS:477-486`; `M/closing.ts:11-12` |
| 10 | indicador D/C de saldo: < 0 → `C`; zero ou positivo → `D` | — | "I155 obs., p. 133; PVA-3" | [OBS] `sped:72-79` |
| 11 | centavos para texto: magnitude sem sinal, 2 casas, vírgula; valor não inteiro lança erro | — | — | [OBS] `sped:57-65` |

- **Vigência:** sem vigência nas regras 1 a 11 (o ano é parâmetro).
- **Entradas:** `Account` (`code`, `name`, `nature`, `acceptsEntries`) de `accountRepo.findManyByUnit`; `Posting` agregada por
  `PostingRepository.groupByAccount`; `JournalEntry` (`entryNumber`, `date`, `description`, `sourceType`) de `findManyForExport`.

## REG-306 ECD: encerramento do exercício (I350/I355)

- **Enunciado:** I350/I355 só são emitidos se existir lançamento com chave `('closing', ano)`. Os saldos do I355 **não** vêm das
  pernas desse lançamento: são recalculados na geração, com a mesma janela e os mesmos filtros de REG-301.2 e REG-301.3 (analítica,
  `Revenue` ou `Expense`, saldo ≠ 0, ordem por código); `DT_RES` = 31/12 [OBS ✔] `SGS:491-512`.
- **Condições e exceções:** exercício não encerrado, ou encerramento estornado, sai sem I350/I355 e o arquivo é gerado mesmo
  assim: o cabeçalho diz que "o resíduo de valor do bloco J permanece" e manda "gerar depois de encerrar" [OBS ✔] `SGS:96-100`.
- **Vigência:** sem vigência. **Entradas:** as de REG-301.
- **Fonte citada:** "REGRA_VALIDACAO_SALDO_CONTA cai por construção" [OBS ✔] `SGS:494-495`; "(REGRA_ENCERRAMENTO_EXERCICIO /
  REGRA_DATA_INTERVALO_DO_ARQUIVO)" [OBS] `sped:405-406`.

## REG-307 ECD: balanço e DRE do bloco J (J100, J150)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | os valores vêm de `balanceSheet` e `incomeStatement` na data 31/12 (REG-315 a REG-318) | — | "via INCR-4" | [OBS ✔] `SGS:514-519` |
| 2 | J100: duas linhas totalizadoras de nível 1 (`BP_ATIVO`, `BP_PASSIVO_PL`) e uma linha de nível 2 por conta, com `COD_AGL` = código da conta | aglutinação 1:1 com o I052 | "D12" | [OBS ✔] `SGS:594-635` |
| 3 | lado do passivo = passivo + PL + **resultado do exercício**, com sinal negado para sair `C` | — | — | [OBS ✔] `SGS:607-611`, `:624-632` |
| 4 | **valor inicial de toda linha do J100 = 0** | fixo no código, com ou sem saldo de abertura | — | [OBS ✔] `SGS:615`, `:620`, `:626`, `:631` |
| 5 | J150: seções receita, deduções, CMV, resultado financeiro e despesas em nível 2 sob `DRE_RESULTADO`; contas em nível 3; todo valor negado; grupo `R` ou `D` por seção, e pelo sinal no resultado financeiro (≤ 0 → `R`) | resultado líquido em nível 1, grupo `R` fixo | "Manual ECD L9 p. 181"; "L9 (RUNBOOK-H1, PVA 13/10) … REGRA_SOMA_NIVEIS_DRE"; "emenda 3.3, E4; F-ENC-9 a" | [OBS] `SGS:642-697` |

- **Vigência:** sem vigência. **Entradas:** o relatório do `ARS` (strings de centavos, convertidas com `parseInt`).

## REG-308 ECD: plano referencial, versão do leiaute e identificação

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | I051 só para conta analítica com de-para na versão `dto.mappingVersion`; conta sem de-para sai sem I051 e volta na resposta como aviso | não bloqueia | "Manual da ECD (leiaute maio/2026), item 1.17 … facultativo ([D09] de pesquisas-legais/gates-humanos-lei)" | [OBS ✔] `SGS:77`, `:91-94`, `:160-162`; [OBS] `SGS:393`, `sped:927-933` |
| 2 | havendo algum de-para, `0000.COD_PLAN_REF` é obrigatório (400) | — | "L5 (RUNBOOK-H1, PVA 13/10) … Manual ECD L9 p. 63, nota 21" | [OBS ✔] `SGS:163-168` |
| 3 | `COD_VER_LC` do I010 = linha vigente da tabela legal `LEIAUTE_SPED`, chave `ECD`, na data final do exercício | sem linha → erro | "hoje Leiaute 9 = `9.00`, manual capa / p. 108" | [OBS] `SGS:549`; `sped:129-136`; REG-01 |
| 4 | `IND_ESC` fixo `G`; `IDENT_QUALIF` do signatário derivado do `COD_ASSIN`, ignorando o que vier no pedido | — | "Diário Geral (D4)"; "F-C12-1 → (a)" | [OBS] `SGS:548`, `:565-570` |
| 5 | I052: `COD_AGL` = código da própria conta | só analítica | "D12" | [OBS] `SGS:394` |

- **Vigência:** a regra 3 é dado (`LegalParameter`, data = fim do exercício). As demais, sem vigência.
- **Entradas:** de-para de `RMS.listMappings` e `RMS.coverage` (REG-319); tabela `LEIAUTE_SPED`; cadastro do declarante no pedido.

## REG-309 ECD substituta e a ECF retificadora

- **Enunciado:** `IND_FIN_ESC = '1'` marca a ECD como substituta: exige o `.rtf` do Termo de Verificação, aponta o job substituído
  e grava no próprio job `ecfRectificationRequired = true` [OBS ✔] `SGS:145-158`, `:173-182`, `:216-220`. Enquanto a marca estiver
  de pé e sem dispensa, o pacote ao contador é recusado [OBS] `Sv/AccountingDeliveryService.ts:349-354` (grep). Gerar uma ECF
  retificadora do mesmo ano (Presumido ou Real) zera a marca de **todas** as ECD pendentes do ano, na mesma transação
  [OBS] `EGS:328-337`; `ERS:599-604`.
- **Condições e exceções:** `.rtf` enviado numa ECD original é 400; só um sucessor por job (unicidade) [OBS ✔] `SGS:152-158`,
  `:222-226`. O `.rtf` é saneado e recusado se tiver `\bin`, barra vertical ou nome de registro proibido; `HASH_RTF` = SHA-1 do
  texto saneado [OBS] `sped:581-676`; `SGS:577-588`.
- **Vigência:** sem vigência. **Entradas:** o pedido e o job anterior.
- **Fonte citada:** "item 21", "item 22" (BE-INCR-FIXED-ASSETS PR-4); "REGRA_REGISTRO_NAO_DEVE_EXISTIR_NO_RTF, Manual ECD L9 p. 195";
  "dono 23/09, A5 — o manual não declara o algoritmo" (sobre o hash) [OBS] `sped:559-561`, `:590`.
- **Observação de linhagem:** esta é a única regra localizada em que mudar uma obrigação já gerada marca outra como pendente.

## LIN-302 Valores da ECD (I155, I200/I250, I355, J100, J150)

- **Onde aparece:** arquivo `ecd_<cnpj>_<ano>.txt`, entregue ao contador e importado no validador.
- **Origem:** `Posting` (`debitCents`, `creditCents`), `JournalEntry` (`status`, `date`, `sourceType`, `entryNumber`,
  `description`), `Account` (`code`, `nature`, `acceptsEntries`), de-para referencial.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| abertura por conta (tudo até 31/12 do ano anterior) | REG-305.4 | `SGS:400-403` | [OBS ✔] |
| totais mensais e saldo corrido (I155) | REG-305.5, 305.6 | `SGS:405-453` | [OBS ✔] |
| Diário (I200/I250) | REG-305.7 a 305.9 | `SGS:455-489` | [OBS ✔] |
| saldo pré-encerramento (I355) | REG-306 | `SGS:496-512` | [OBS ✔] |
| balanço e DRE em 31/12 (J100/J150) | REG-307; REG-315 a 318 | `SGS:514-521`, `:599-697` | [OBS ✔] até `:635`; [OBS] depois |
| sinal, D/C, texto, Latin-1, contadores | REG-305.10, 305.11 | `sped` | [OBS] |

- **Dependentes:** pacote ao contador (lê o job `EXPORTED`); ECF, na medida em que o cabeçalho da ECF diz que o validador recupera
  os blocos C/E/J/K da ECD [OBS ✔] `EGS:53-55`; `ERS:108-110`.
- **Recálculo:** o arquivo é calculado inteiro do razão a cada geração; não há leitura de arquivo anterior. Depois de gerado, se o
  razão do ano mudar (lançamento extemporâneo, estorno, novo encerramento), o job antigo continua `EXPORTED`, **sem marca de
  defasado**: "não localizado" na coleta de `SGS` inteiro, e a criação do job não guarda nada que permita comparar além do
  `sha256` do arquivo [OBS ✔] `SGS:196-221`. Substituir é ação explícita (REG-309). Período fechado: gerar não depende de status
  (REG-304.5); entregar ao contador exige `HARD_CLOSED` (REG-304.4).
- **Registro:** o job guarda período, nome, tamanho, `sha256`, número de linhas, job substituído. O evento de auditoria
  `sped.ecd_generated` leva `jobId`, `kind`, `year`, `mappingVersion`, `sha256`, `lineCount` [OBS] `SGS:290-303`. **Não ficam
  gravados:** `COD_VER_LC` resolvido, `COD_PLAN_REF`, a versão do mapeamento de demonstrativo (`STATEMENT_MAPPING_VERSION`) nem a
  versão do código [OBS, coleta: "conferido nas linhas 198-221 e 290-303"].

---

# Parte C: ECF (Presumido e Real) e arquivo do MIT

Para as fichas REG-310 a REG-313: **Classe** fiscal. **Fonte normativa** geral citada: "Manual de Orientação do Leiaute 12 da ECF
— Anexo ao ADE Cofis nº 02/2026 (julho/2026, 621 p.)" e a transcrição `docs/accounting/BE-INCR-SPED-ECF-layout-transcription.md`
[OBS] `ecf:1-14`. **Validador:** nenhum (H1 e H1b `human-open`). **Estado:** assumida. **Cenários de referência:** nenhum arquivo
aceito guardado. Testes citam a origem em rejeição do PVA ("PVA ECF 12.2.7, 22/10 (RUNBOOK-H1 passo 6, tentativa 1): com P200 e
P400 intercalados…") e em exemplos do manual [OBS] `L/__tests__/ecf.test.ts:173`, `:239`; na ECF Real, os `sha256` esperados são
os do próprio código em `origin/main (0b26abc5)` [OBS] `Sv/__tests__/SpedEcfRealGenerationService.test.ts:562-565` (grep da coleta).

## REG-310 ECF Presumido: receita bruta por trimestre (P200/P400)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | o serviço **não** calcula base, IRPJ, adicional nem CSLL: emite só a receita bruta por atividade e deixa o cálculo para o validador | — | "ADR §Emenda FASE 2 (pontos 5-6)"; "O PVA-ECF computa toda a presunção e o imposto" | [OBS ✔] `EGS:49-55` |
| 2 | os valores vêm do **razão lido na hora**, por trimestre, e não da apuração `CONFIRMED` gravada | o serviço não importa nada de `TaxAssessment` | "BE-INCR-TAX-ASSESSMENT item 6" | [OBS ✔] `EGS:146-163`; imports [OBS] `EGS:1-30` |
| 3 | gate de exaustividade: toda conta `Revenue` com movimento no ano tem de ser de serviço ou de revenda, senão 400 com a lista | regra dentro de `receitaBrutaPorAtividade` (REG-08; arquivo não lido aqui) | "lição FAIL-1 do PR#66" | [OBS ✔] `EGS:57-60`, `:149-153` |
| 4 | serviço do trimestre = max(0, serviço + receita de pacote não utilizado) | a conta 3.4 entra na base de serviço | "BE-INCR-H1-REFERENCIAL-3-4" | [OBS ✔] `EGS:164-165` |
| 5 | receita hospitalar do trimestre, com teto na receita de serviço; sem perfil do ano → 0 | — | — | [OBS ✔] `EGS:166`; [OBS] `EGS:118-122` |
| 6 | linha do 16%: só se a empresa é prestadora exclusiva e declara não ser profissão regulamentada, hospitalar = 0, revenda do ano = 0 e receita acumulada ≤ limite vigente no fim do trimestre | o comentário diz que "segue as condições da apuração (`regra16`)"; a condição está **reescrita** aqui | — | [OBS ✔] `EGS:155-170`; REG-04 |
| 7 | linhas emitidas: serviço comum = serviço − hospitalar; base de 8%/12% = revenda + hospitalar; só valor > 0; códigos `P200` 8 (ou 6 no 16%) e 4, `P400` 4 e 2 | P200 antes de P400 | "`Tabelas_Dinamicas_ECF_Leiaute_12`, planilhas P200/P400"; "Lei 9.249/1995 art. 15 § 1º III 'a'"; "IN RFB 1.700 art. 215 § 10"; "L10 do RUNBOOK-H1" | [OBS ✔] `ecf:65-82`; [OBS] `ecf:520-535` |
| 8 | trimestres fixos T01 a T04 do ano-calendário | sem tratamento de início ou fim de atividade no meio do ano | — | [OBS] `EGS:33-41` |

- **Vigência:** o limite do 16% é dado (tabela `TAX_ASSESSMENT`, data = fim do trimestre). Os códigos de linha são fixos no código
  e pertencem ao Leiaute 12 (`ecf:65-82`); o `COD_VER` é dado por ano (REG-311.1).
- **Entradas:** razão (via `receitaBrutaPorAtividadeSemGate`); `CompanyFiscalProfile` do ano; subrazão da receita fiscal
  (hospitalar); tabela `TAX_ASSESSMENT`.

## REG-311 ECF: versão do leiaute e parâmetros do bloco 0

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | `0000.COD_VER` = linha vigente de `LEIAUTE_SPED`, chave `ECF`, em 31/12 do ano; ano sem linha é 400; valor informado no pedido vence a tabela (só a ECF Real passa esse valor) | — | "Fork 7→(a), ratificado 2026-09-11"; "2025 ⇒ Leiaute 12, ADE Cofis 02/2026" | [OBS ✔] `ecf:38-63`; [OBS] `EGS:179-184`; `ERS:313-318` |
| 2 | Presumido: o serviço passa só `indRecReceita` e `indAliqCsll`; o resto do 0010 e do 0020 sai de valores fixos: forma de tributação `5`, apuração `T`, qualificação `01`, `PPPP`, escrituração `C`, Refis `N`, 27 indicadores `N`, alíquota da CSLL padrão `1` | — | "ADR §Emenda FASE 2, pontos 5-6 … 0010.TIP_ESC_PRE='C'"; "Conferido no PDF em 06/11/2026" (sobre o indicador da CSLL) | [OBS] `ecf:176-224`, `:199-204`; `EGS:209-210` |
| 3 | blocos sem dado emitidos vazios; o bloco S é emitido "por cautela" | — | "Confirmar no PVA-ECF (sign-off humano); se o PVA rejeitar S p/ não-SAF, removê-lo é uma linha" | [OBS] `ecf:464-493` |
| 4 | Real: `FORMA_APUR` = `A` se a forma efetiva do perfil do ano é anual, senão `T` (sem perfil também `T`); valor informado diferente é 400 | — | "X7 BRIEF B item 18" | [OBS] `ERS:320-328` |
| 5 | Real anual: `MES_BAL_RED` e `FORMA_TRIB_PER` derivados dos meses em atividade e do **modo** das apurações `CONFIRMED` de cada mês (`B` balancete, `E` estimativa, `0` fora de atividade); falta de apuração confirmada de IRPJ e CSLL em algum mês é 400 | o valor informado tem de bater | "Manual p.72"; "Decisão do dono, 05/10 (lacuna 1 do PR-4)" | [OBS ✔] `ERS:119-122`; [OBS] `ERS:67-85`, `:158-171`, `:335-343` |
| 6 | Y600 (sócios e dirigentes) montado do cadastro e do pedido; limites 500 e 499; ordenação | — | "BE-INCR-ECF-Y600"; "Manual ECF L12 p. 570" | [OBS] `EGS:175`; `ecf:348-401`; `M/y600FromPartners.ts` **não lido** |

- **Vigência:** regra 1 é dado; regras 2 e 3 são fixas no código; regras 4 e 5 leem o perfil do ano.
- **Entradas:** tabela `LEIAUTE_SPED`; `CompanyFiscalProfile`; `TaxAssessment.modo` (só leitura); o pedido.

## REG-312 Mapa da memória de cálculo para a linha da ECF

- **Enunciado:** cada passo da memória da apuração (REG-03 a REG-06) recebe o registro e o código de linha da ECF "que o contador
  confere"; o valor de uma linha é a soma dos passos marcados com ela [OBS ✔] `EL:4-21`.
- **Condições e exceções:** tabelas por modo e tributo; dedução por retentor; com a linha do 16% ou com receita hospitalar a linha
  de destino muda; a linha só vale se o período da apuração toca a janela `dtIni..dtFim` da linha [OBS] `EL:194-231` (tabela copiada
  na coleta, não reaberta).
- **Quem usa:** só a exportação da memória de cálculo (`M/taxAssessmentMemoExport.ts:4`). **O gerador da ECF não usa este mapa**
  [OBS ✔] grep do import em `server/src` fora de teste. O gerador do Presumido tem o próprio mapa atividade → linha (`P_LINE`,
  REG-310.7), com os mesmos códigos 8, 6, 4 e 2.
- **Vigência:** **datas escritas no código**: `'2015-01-01'` para toda linha, `'2026-01-01'` (linhas da LC 224 no IRPJ) e
  `'2026-04-01'` (na CSLL) [OBS ✔] `EL:34-39`.
- **Entradas:** `TaxAssessment.memoria`. **Classe:** fiscal (conferência; não altera valor apurado).
- **Fonte citada:** "Tabelas Dinâmicas da ECF, leiaute 12, de 28/05/2026 (dossiê [D02], SHA-256 `366b8d90…`)"; decisão
  `D-2026-11-02-DELEGACAO-DONO §9`; "arts. 64; 34, 30 e 33" para as retidas [OBS ✔] `EL:5-10`; [OBS] `EL:142-146`.
- **Cenários de referência:** `S/controllers/__tests__/taxAssessmentMemoEcf.integration.test.ts:10` cita "a fórmula da tabela
  dinâmica (leiaute 12, 28/05/2026, dossiê [D02])" [OBS] (grep da coleta).

## REG-313 ECF Lucro Real: gates, Parte A, Parte B e sinais (blocos L, M, N)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | não calcula base nem imposto; não lê o serviço de demonstrativos: bloco L sai só com os períodos | — | "os saldos de L100/L300 'não são editáveis' e são recuperados pelo PVA do K155/K156 (pp.224/232)" | [OBS ✔] `ERS:106-117` |
| 2 | exige a Parte B do e-Lalur fechada: os 4 trimestres, ou o `A00` no anual; senão 400 nomeando o primeiro aberto | — | "IN RFB 1.700/2017 art. 50 II; X7 BRIEF B item 20"; "Manual p.271" | [OBS ✔] `ERS:352-364` |
| 3 | compara o saldo materializado com o recalculado dos movimentos; qualquer diferença é 400 "refeche" | — | "BRIEF 3C item 11" | [OBS ✔] `ERS:365-371`; SOT-09 |
| 4 | linha do e-Lalur fora dos períodos emitidos é 400 | no trimestral, linha em `A00..A12` é 400 ("órfã de uma troca de forma") | "defesa em profundidade pedida pelo dono (05/10)" | [OBS ✔] `ERS:374-375`; [OBS] `ERS:236-253` |
| 5 | cada linha da Parte A: descrição e tipo vêm do catálogo; tipo `R` é recusado; conta contábil arquivada é 400; `COD_NAT` fora de `01..04` é 400; lançamento sem número é 400 | — | "REGRA_LINHA_DESPREZADA (p.244)"; "BRIEF 3C itens 17 a 19"; "p.246" | [OBS] `ERS:180-225` |
| 6 | sinal do filho da Parte B: tipo `A` ou `L` → `D`, senão `C`. Sinal do filho contábil: `D` quando "é adição" coincide com "é conta de resultado (`COD_NAT` 04)", senão `C` | — | "REGRA_PEA (p.250)"; "p.246" | [OBS] `ecfReal:242-258` |
| 7 | saldo inicial de cada conta da Parte B = abertura do e-Lalur; só contas vivas criadas até 31/12 do ano | — | "REGRA_SALDOS_M010_E020"; "REGRA_MENOR_IGUAL_DT_FIN (p.237)" | [OBS ✔] `ERS:128-129`; [OBS] `ERS:378-399` |
| 8 | M500 = linhas materializadas do fechamento; M510 = soma dos M500 por (código-padrão, tributo) no período; zero sai `C` | — | "M510 (p.273) … BRIEF 3C item 8" | [OBS] `ERS:422-437`; `ecfReal:341-366` |
| 9 | movimento de prejuízo ou base negativa lançado pelo usuário **e** pelo sistema no mesmo período e tributo é 400 | — | "REGRA_PREJUIZO_FISCAL/REGRA_BC_NEGATIVA, p.269" | [OBS] `ERS:411-418` |
| 10 | linhas N500 a N670: emitidas a partir das linhas do e-Lalur cujo `livro` é `n500` … `n670` | **a origem dessas linhas no serviço não foi localizada pela coleta** | — | [OBS] `ecfReal:505-514` |

- **Vigência:** sem vigência no gerador; o catálogo de linhas é por ano (`resolveLinha(livro, codigo, ano)`, `Sv/LalurService.ts`,
  fora desta parte).
- **Entradas:** `LalurEntry`, `LalurParteB*` (parte 2 da divisão: imobilizado, JCP, lucros e e-Lalur); `Account`; `JournalEntry.entryNumber`.

## REG-314 Arquivo do MIT (DCTFWeb)

- **Enunciado:** gera o JSON de importação do MIT de um período (ano, mês) a partir das apurações `CONFIRMED` e registra a geração
  com `sha256` e a lista de ids das apurações, sem guardar o conteúdo [OBS ✔] `MIT:18-27`, `:79-98`.
- **Condições e exceções**, na ordem do código [OBS ✔] `MIT:41-77`: sem perfil do ano → 400; regime diferente de Presumido ou Real
  → 400; sem CNPJ do declarante → 400; sem contador ativo → 400; liminar contra a LC 224 no perfil de algum ano das apurações →
  409; em março entram também as apurações do ano anterior (`MIT:119-122`). A forma (`ANUAL`/`TRIMESTRAL`) vem da forma efetiva do
  perfil. O código de receita vem da tabela `CODIGO_RECEITA` fotografada na hora (REG-03.7).
- **"Defasado":** calculado **na leitura**: o registro está defasado se o conjunto de ids exportado difere do conjunto de
  apurações `CONFIRMED` vivas do período hoje [OBS ✔] `MIT:103-117`, `:125-143`.
- **Vigência:** a das tabelas legais lidas. **Entradas:** `TaxAssessment` (via `findConfirmedByYear`), `CompanyFiscalProfile`,
  contato do contador, tabela `CODIGO_RECEITA`. **Classe:** fiscal.
- **Fonte citada:** "IN 2.237 art. 8º § 4º" (Simples fora do MIT); "art. 13 § 7º" (invariante do defasado);
  "ADR-INCR-DCTFWEB-MIT D10–D12, §13" [OBS ✔] `MIT:19`, `:48`, `:126`.
- **Cenários de referência:** não procurados. **`L/mit.ts` (`montarArquivoMit`, `apuracoesDoPa`, `anosDoPa`) não foi lido**: as
  regras de seleção e de montagem do arquivo não estão fichadas.

## LIN-303 Valores da ECF Presumido (P200/P400)

- **Onde aparece:** arquivo `ecf_<cnpj>_<ano>.txt`.
- **Origem:** `Posting` das contas de receita (3.1, 3.3, 3.4) por trimestre; `ReceitaFiscalLinha` (hospitalar, LIN-03);
  `CompanyFiscalProfile`.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| gate de exaustividade no ano | REG-310.3; REG-08 | `EGS:149-153` | [OBS ✔] |
| receita por atividade no trimestre | REG-310.2, 310.4 | `EGS:163-165` | [OBS ✔] |
| hospitalar com teto | REG-310.5 | `EGS:166` | [OBS ✔] |
| decisão da linha do 16% | REG-310.6 | `EGS:155-170` | [OBS ✔] |
| escolha do código da linha e emissão | REG-310.7 | `ecf:520-535` | [OBS] |

- **Dependentes:** o validador, que calcula presunção e imposto a partir dessas linhas (segundo o cabeçalho do serviço).
- **Recálculo:** sempre do razão vivo. **A apuração `CONFIRMED` do mesmo trimestre (LIN-01) é outro cálculo sobre a mesma origem,
  gravado em outro momento; o gerador não compara os dois** [OBS ✔] `EGS:146-172`, sem leitura de `TaxAssessment`. Se o razão
  mudou depois da confirmação, a ECF sai com a receita nova e a apuração gravada fica com a antiga, sem aviso em nenhum dos dois
  lados [INF]. Gerar de novo cria outro job, sem comparação com o anterior [OBS, coleta].
- **Registro:** job com `sha256`, período e linhas; auditoria `sped.ecf_generated` com `jobId`, `kind`, `year`, `sha256`,
  `lineCount` [OBS] `EGS:299-313`. Não ficam gravados o `COD_VER`, os indicadores do bloco 0, o total de receita por trimestre nem
  a decisão do 16%.

## LIN-304 Valores da ECF Lucro Real (blocos M e N)

- **Onde aparece:** arquivo `ecf_real_<cnpj>_<ano>.txt`.
- **Origem:** `LalurEntry` (valor, tipo, relação, conta, lançamentos ligados), `LalurParteBMovement`, `LalurParteBBalance`
  materializado no fechamento (SOT-09), `Account.code`/`nature`, `JournalEntry.entryNumber`.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| forma, períodos, `MES_BAL_RED` | REG-311.4, 311.5 | `ERS:320-351` | [OBS] |
| Parte B fechada e sem divergência | REG-313.2, 313.3 | `ERS:352-371` | [OBS ✔] |
| linhas da Parte A e filhos | REG-313.4 a 313.6 | `ERS:374-376`, `:180-228`; `ecfReal:433-448` | [OBS ✔] `:374-376`; [OBS] resto |
| Parte B: abertura, movimentos, saldos | REG-313.7 a 313.9 | `ERS:378-437` | [OBS] |

- **Dependentes:** o validador; a ECD de que o validador recupera os blocos C/E/J/K (LIN-302).
- **Recálculo:** o gerador recusa em vez de gerar com dado velho quando a Parte B não está fechada ou diverge (REG-313.2, 313.3).
  Não há a mesma guarda para a **apuração**: no trimestral nenhuma apuração `CONFIRMED` é exigida; no anual exige-se que exista
  uma por mês, e dela só o `modo` é lido [OBS, coleta: "não localizado"; `ERS:158-171`]. As linhas M300/M350 vêm do e-Lalur vivo.
  Movimento criado na Parte B de período já fechado: SOT-09.
- **Registro:** job com `sha256`; auditoria com `lineCount` e a contagem de linhas do e-Lalur [OBS] `ERS:569-584`. `COD_VER`,
  forma e `MES_BAL_RED` não ficam gravados.

## LIN-305 Arquivo do MIT

- **Onde aparece:** JSON devolvido na resposta da geração; registro `MitExport`.
- **Origem:** `TaxAssessment` `CONFIRMED` do período (LIN-01, LIN-04).
- **Transformações:** seleção (`apuracoesDoPa`) e montagem (`montarArquivoMit`) em `L/mit.ts`, **não lido**; código de receita por
  REG-03.7; registro e auditoria numa transação [OBS ✔] `MIT:59-98`.
- **Dependentes:** nenhum dentro do sistema.
- **Recálculo:** não recalcula sozinho; a listagem mostra `defasado` quando as apurações vivas do período mudaram (REG-314). É o
  único arquivo desta parte com essa marca.
- **Registro:** `sha256` e ids das apurações; cada apuração guarda `parametrosIds`/`parametrosSha256` (LIN-01). O conteúdo do
  arquivo não é guardado; as linhas de `CODIGO_RECEITA` usadas na montagem não ficam no registro [OBS ✔] `MIT:76-83`.

---

# Parte D: demonstrativos e plano referencial

Para as fichas REG-315 a REG-318: **Classe** contábil. **Validador:** nenhum. **Estado:** assumida. **Cenários de referência:**
nenhum de origem externa; um teste registra de onde veio o caso ("O sintoma real (dev.db, seed-presumido, 31/10/2026): BP fora
por…") [OBS] `Sv/__tests__/AccountingReportService.dreDeducaoSinal.test.ts:4-5` (grep da coleta; testes não abertos).

## REG-315 Classificação de conta em balanço e DRE (`STATEMENT_MAPPING_RULES`, versão `statement-mapping.v5`)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | balanço: natureza `Asset` → ativo (débito positivo); `Liability` → passivo e `Equity` → PL (crédito positivo) | só por natureza | — | [OBS ✔] `SMF:15-17` |
| 2 | DRE, receita: prefixo `3.1`, `3.3` e `3.4` → receita bruta; `3.2` e `3.6` → deduções; `3.5` → resultado financeiro | **não existe regra só por natureza para `Revenue`**: conta de receita com outro prefixo fica sem regra | "Lei 6.404 art. 187 I" (para o 3.6); "PROVISÓRIA até o contador (PE-1 …)" (para o 3.4); ADR-INCR-REVENUE-SPLIT; F-PCB-1R a, dono 13/10 | [OBS ✔] `SMF:19-30`, `:39` |
| 3 | DRE, despesa: prefixo `4.3` → resultado financeiro; `4.2` → custo das mercadorias; qualquer outra `Expense` → despesas | a primeira regra que casa vence, na ordem do array; as regras de prefixo vêm antes da regra só por natureza | "emenda 3.3, PR-1, E3; F-ENC-9 a, dono 13/10" | [OBS ✔] `SMF:31-42`, `:48-60` |
| 4 | sinal: `debit_positive` mantém débito − crédito; `credit_positive` e `debit_negative` negam | — | — | [OBS ✔] `SMF:8-11`, `:63-69` |
| 5 | conta sem regra é **pulada** na soma das seções e do resultado; se tiver saldo, entra em `diagnostics.unmappedAccounts` e o relatório sai com `reportStatus 'INVALID'`, sem erro | conta de resultado não é "sem regra" no balanço, e conta patrimonial não é na DRE | os próprios comentários dizem "sem regra, a conta sumiria da DRE em silêncio" | [OBS ✔] `ARS:262-264`, `:291-293`, `:322-337`, `:353-355`; `SMF:20-22`, `:25`, `:29` |

- **Vigência:** sem vigência. A constante `STATEMENT_MAPPING_VERSION` nomeia a versão, mas não há regra por data: um relatório de
  qualquer ano é montado com as regras de hoje.
- **Entradas:** `Account.nature`, `Account.code`.
- **Fonte normativa:** só a citação da linha 2 (uma lei, para um prefixo). Para o restante: não informada.
- **Quem lê o `reportStatus`:** só `Sv/CompanyFiscalProfileService.ts:284`. ECD, apuração do Lucro Real, e-Lalur, declaração do
  Simples e simulação usam o resultado sem ler o diagnóstico [OBS ✔] grep de `reportStatus` nos serviços consumidores.

## REG-316 Balancete, razão e as janelas de data

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | base de todo demonstrativo: débitos e créditos por conta, lançamentos `Posted`, `Reconciled` e `Reversed`; saldo = débito − crédito; conta que não existe mais no plano aparece com natureza `?` e nome "(conta removida)" | rascunho fica fora | [OBS] `ARS:199-228`, `:170-175` |
| 2 | balancete: soma de débitos e de créditos e `balanced` = igualdade inteira exata, sem tolerância | sem data = toda a história | [OBS] `ARS:411-445` |
| 3 | saldo de abertura de uma janela = tudo até 1 ms antes do início | — | [OBS] `ARS:237-241` |
| 4 | razão de conta e razão geral: linha de abertura, partidas da janela e saldo corrido; conta sem partida na janela não aparece no razão geral | — | [OBS] `ARS:471-564`, `:573-651` |
| 5 | data de corte omitida = fim do dia de hoje no fuso do escopo; início do exercício = 01/01 UTC do ano da data de corte | "nunca derivar o dia com `toISOString()`" | [OBS ✔] `ARS:662-681` |
| 6 | agregados por conta para o e-Lalur: débitos e créditos do período, saldo do período e saldo final **em valor absoluto**, sem excluir o encerramento | consumidor `Sv/LalurService.ts:1276` (não lido) | [OBS] `ARS:386-402`; fonte citada "VL_CTA do e-Lalur é ≥ 0, p.244" `ARS:384` |
| 7 | nenhum arredondamento: tudo é soma de inteiros em centavos (`number`) | — | [OBS ✔] `ARS:256-279`, `:289-303` |

- **Vigência:** sem vigência. **Entradas:** `Posting`, `JournalEntry.status`/`date`/`sourceType`, `Account`.
- **Fonte normativa:** não informada (cita "Contract §2.1", ADR-INCR4, ADR-INCR7).

## REG-317 DRE e resultado antes de IRPJ/CSLL

- **Enunciado:** a DRE soma, do início do ano até a data de corte, as contas classificadas por REG-315, **sem** os lançamentos
  `'closing'`; o resultado líquido é a soma das cinco seções com sinal [OBS ✔] `ARS:248-281`; [OBS] `ARS:785-849`. O "resultado
  antes de IRPJ/CSLL" de uma janela qualquer usa a mesma soma, também sem `'closing'`, e ainda tira as contas indicadas pelo
  chamador (as despesas da própria provisão) [OBS ✔] `ARS:736-772`.
- **Condições e exceções:** conta sem regra não entra (REG-315.5); a função do resultado antes de IRPJ/CSLL **não devolve
  diagnóstico** [OBS ✔] `ARS:760-771`. O aviso "resultado do exercício anterior não encerrado" compara o resultado acumulado até
  31/12 do ano anterior, com encerramento incluído, com zero [OBS ✔] `ARS:340-346`; [OBS] `ARS:806-810`.
- **Vigência:** sem vigência. **Entradas:** as de REG-316.
- **Fonte normativa:** não informada ("BE-INCR-SPED-APURACAO D3", "ADR-INCR4 Q3", "nó X7, BRIEF item 7; ADR D4").
- **Consumidores** [OBS, grep da coleta]: J150 da ECD (`SGS:518`); LAIR da apuração do Lucro Real (`TAS:885`, `:917`; REG-06);
  simulação tributária (`Sv/TaxSimulationService.ts:267`); e-Lalur (`Sv/LalurService.ts:946-947`); declaração do Simples
  (`Sv/SimplesDeclaracaoService.ts:108`); fluxo de caixa (`Sv/CashFlowReportService.ts:239`); exportação; tela.

## REG-318 Balanço patrimonial

- **Enunciado:** ativo, passivo e PL somam toda a história até a data de corte (REG-315.1). A linha "resultado do exercício" é o
  resultado do início do ano até a data de corte **com** os lançamentos `'closing'`, de modo que zera depois do encerramento.
  `balanced` = ativo igual a passivo + PL + essa linha, em inteiros [OBS ✔] `ARS:653-734`.
- **Condições e exceções:** o relatório não lança erro quando não fecha nem quando está `INVALID`: devolve as marcas. A ECD usa
  esse relatório no J100 sem ler `balanced` nem `reportStatus` [OBS ✔] `SGS:514-521`, `:599-635`; grep de `reportStatus|balanced`
  em `SGS` (só um comentário, `:607`).
- **Vigência:** sem vigência. **Entradas:** as de REG-316.
- **Fonte normativa:** não informada ("BE-INCR-SPED-APURACAO D3"; "F1(a), GAP-MAP nº 5" para a data de corte).

## REG-319 De-para do plano de contas para o plano referencial

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | um de-para por (conta, `mappingVersion`); gravar é upsert; a versão é texto livre | nenhum campo de ano ou de leiaute é lido | "BE-INCR-9 / ADR-INCR9" | [OBS] `RMS:83-84`, `:215-270` |
| 2 | só conta viva e analítica recebe de-para | 404 ou 400 | "ACC-011", "ACC-019" | [OBS] `RMS:222-231` |
| 3 | destino tem de existir no catálogo da versão e ser analítico; o nome gravado é o do catálogo | **se o catálogo da versão não tem nenhuma linha, qualquer código é aceito** e o nome é o texto enviado | "RFB rule: you never map to a grouping referential account"; "I052 — never invent which codes are analytic" | [OBS] `RMS:284-307` |
| 4 | copiar uma versão para outra, tudo ou nada; não há herança automática entre versões | origem vazia é 404 | — | [OBS] `RMS:139-167` |
| 5 | preenchimento automático do de-para padrão (`REFERENCIAL_PLANO_PADRAO`) em toda versão do escopo, só para conta sem de-para; destino fora do catálogo é pulado com log | sem checagem de permissão; decisão "PROVISÓRIA" | "BE-INCR-IRRF-DISTRIBUICAO PR-1 (item 6; dono 21/10, opção (b), PROVISÓRIA)" | [OBS] `RMS:176-206` |
| 6 | remover é exclusão física da linha, com evento de auditoria | — | — | [OBS] `RMS:313-341` |
| 7 | cobertura: contas analíticas vivas sem de-para na versão; pronto = nenhuma | conta com saldo zero também conta | "a zero-balance leaf still needs a referential code for ECD (D3)" | [OBS] `RMS:352-385` |
| 8 | nenhuma trava por ano fechado, por ECD gerada ou por ECF transmitida | "não localizado" na coleta | — | [OBS] coleta de `RMS` inteiro |

- **Vigência:** a versão é o único eixo, e não é data. **Entradas:** `Account`; `ReferentialAccount` (catálogo); o pedido.
- **Classe:** fiscal (classificação para a ECD). **Fonte normativa:** não informada além das frases da coluna.
- **Cenários de referência:** nenhum. O conteúdo de `REFERENCIAL_PLANO_PADRAO` (`SA/fixtures/ChartOfAccountsFixture.ts`) **não
  foi lido**: é da parte 4 (classificação contábil).

## REG-320 Catálogo do plano referencial (importação)

- **Enunciado:** importa o catálogo oficial de uma versão de leiaute a partir de um arquivo enviado; o serviço "não inventa
  nenhum código": `isAnalytic` é lido de uma coluna, nunca inferido. Tudo ou nada: erro de cabeçalho ou de qualquer linha rejeita
  o arquivo; reimportar a mesma versão atualiza no lugar [OBS ✔] `RCS:49-125`.
- **Condições e exceções:** colunas obrigatórias `code`, `name`, `isAnalytic`; `parentCode` opcional e não conferido; código
  repetido no arquivo é erro [OBS] `L/referentialCatalog.ts:42-122`. O catálogo é global (sem dono); a importação não entra na
  trilha de auditoria, só no log operacional [OBS ✔] `RCS:53-57`, `:116-122`. Reimportar **não** reprocessa os de-para já gravados
  (o nome copiado fica como estava) [OBS, coleta de `RMS`].
- **Vigência:** por `layoutVersion` (texto). **Entradas:** o arquivo. **Classe:** fiscal.
- **Fonte normativa:** "official RFB referential CATALOG … transcribed from the official layout by a human" [OBS ✔] `RCS:50-60`;
  a nota do gate X2 nomeia o arquivo oficial e a origem [OBS ✔] `docs/plano/gates/X2.md:28`.
- **Validador:** dono, gate X2, "PASSOU 24/09 … runbook assinado pelo dono (#372)" [OBS ✔] `X2.md:6-7`.
- **Estado:** **validada**, com alcance restrito: o catálogo de 2025 importado e a validação de destino. Outra versão de leiaute
  importada depois não está coberta por esse registro.
- **Cenários de referência:** o próprio arquivo oficial (1.123 contas), citado na nota do gate; o local do arquivo no repositório
  não foi conferido.

## LIN-306 DRE e resultado antes de IRPJ/CSLL

- **Onde aparece:** tela e exportação da DRE; J150 da ECD; LAIR da apuração do Lucro Real; e-Lalur; simulação; declaração do Simples.
- **Origem:** `Posting.debitCents`/`creditCents`; `JournalEntry.status`, `date`, `sourceType`; `Account.nature`, `code`.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| somar por conta na janela, sem `'closing'` | REG-316.1, REG-317 | `ARS:199-228`, `:765`, `:805` | [OBS ✔] `:765`; [OBS] resto |
| classificar por natureza e prefixo; pular conta sem regra | REG-315.2, 315.3, 315.5 | `SMF:13-60`; `ARS:262-264` | [OBS ✔] |
| aplicar o sinal e somar as seções | REG-315.4, REG-316.7 | `ARS:265-279` | [OBS ✔] |
| diagnóstico (`reportStatus`) | REG-315.5 | `ARS:307-368` | [OBS ✔] |

- **Dependentes:** os consumidores de REG-317; a linha de resultado do balanço usa a mesma soma com outra janela (LIN-307).
- **Recálculo:** o demonstrativo **nunca é gravado**: é calculado a cada leitura, sem cache [OBS, coleta: nenhuma gravação em
  `ARS`]. Mudar o razão, a natureza ou o código de uma conta, ou as regras de REG-315, muda a DRE de **qualquer** período já
  emitido, inclusive de ano fechado, sem aviso. Os valores que saíram dela e foram gravados em outro lugar (apuração confirmada,
  arquivo de ECD) ficam com o número antigo (LIN-01, LIN-302). O relatório não consulta o status do período [OBS, coleta: grep sem resultado].
- **Registro:** a resposta leva `mappingVersion`; nada é guardado. O "resultado antes de IRPJ/CSLL" não devolve nem a versão.

## LIN-307 Balanço patrimonial

- **Onde aparece:** tela e exportação; J100 da ECD.
- **Origem:** as de LIN-306, sobre toda a história até a data de corte.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| somar toda a história por conta | REG-316.1 | `ARS:685` | [OBS ✔] |
| classificar por natureza | REG-315.1 | `ARS:694-696` | [OBS ✔] |
| linha de resultado: janela do ano, com `'closing'` | REG-318 | `ARS:686`, `:698` | [OBS ✔] |
| conferir ativo = passivo + PL + resultado | REG-318 | `ARS:701-705` | [OBS ✔] |
| J100: totalizadoras e negação do lado do passivo | REG-307.2 a 307.4 | `SGS:599-635` | [OBS ✔] |

- **Dependentes:** J100; relatórios comparativos e de vencimento que leem saldos por data (`balancesAsOf`), não fichados.
- **Recálculo:** igual a LIN-306. A linha de resultado depende do lançamento de encerramento (LIN-301): com o encerramento
  defasado, ela deixa de zerar.
- **Registro:** `mappingVersion` na resposta; nada guardado.

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, pelo que o
diff tocaria. Status inicial de todos: **aberto**. Nenhum achado afirma que uma regra diverge da norma ou do leiaute: isso está na
Q-305. "Reaberto" na coluna Evidência = a sessão principal leu as linhas que sustentam o achado.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-315.2 | regra sem cenário de referência | nenhum teste localizado percorre o plano de contas padrão exigindo regra de DRE para toda conta de resultado; a proteção contra "conta some da DRE" são comentários ao lado de cada regra | [OBS ✔] `SMF:20-30`; grep de `findMappingRule` em testes: 2 arquivos, nenhum percorre `CANONICAL_ACCOUNTS`. Reaberto | DX/AX: quem cria uma conta `3.7` no plano padrão não tem teste vermelho; descobre pelo `INVALID` na tela, se olhar | Representação | D1: só teste novo | 3 | 2 | 1 | 6.00 | teste que percorre as contas analíticas de resultado do plano padrão e exige `findMappingRule(…, 'DRE')` definido. Não cobre conta criada pelo usuário ou por kit | aberto |
| F-301.1 | dependente que não recalcula | o lançamento de encerramento não acompanha o razão: lançamento posterior em conta de resultado do ano é aceito (o gate é só o status do mês) e `closeExercise` chamado de novo devolve o lançamento antigo, sem comparar | [OBS ✔] `ECS:40-43`, `:133-143`; `PS:141-154`, `:356-365`. Efeito [INF]. Reaberto | UX: a tela diz "exercício encerrado" com I155 de dezembro diferente de zero e balanço com resultado não zerado; nada avisa | Correção | D3: recusa ou aviso novo, visível (refazer o encerramento muda lançamento: **exige validador e cenário de referência externo**) | 3 | 3 | 2 | 4.50 | depois da Q-301: comparar o saldo pré-encerramento atual com as pernas do lançamento existente e avisar | aberto |
| F-310.1 | mesma regra aplicada de formas diferentes | a condição da linha do 16% está reescrita no gerador da ECF; o comentário diz que "segue as condições da apuração (`regra16`)" | [OBS ✔] `EGS:155-170`. A função da apuração não foi aberta nesta execução (REG-04). Reaberto | DX: mudar a condição na apuração e esquecer o gerador faz a ECF declarar a receita numa linha e o imposto ter sido apurado por outra | Representação | D2: o gerador passa a chamar a função da apuração | 3 | 3 | 2 | 4.50 | uma função para a decisão do 16%, usada pela apuração e pelo gerador. Os testes de caracterização dos dois têm de passar sem edição; não há cenário de referência externo | aberto |
| F-310.2 | dependente que não recalcula | a ECF do Presumido lê a receita do razão na hora da geração e não confere com a apuração `CONFIRMED` do mesmo trimestre; a ECF do Real trimestral não exige apuração confirmada, e a anual lê dela só o modo | [OBS ✔] `EGS:49-55`, `:146-172`; [OBS] `ERS:158-171`, `:346`. Reaberto só o Presumido | UX: ECF entregue com receita diferente da que gerou o DARF, sem aviso em nenhum dos lados | Correção | D3: aviso ou recusa novos (trocar a origem da receita muda resultado: **exige validador e cenário de referência externo**) | 3 | 3 | 2 | 4.50 | depois da Q-303: na geração, comparar a receita do trimestre com a da memória confirmada e avisar a diferença | aberto |
| F-315.1 | mesma regra aplicada de formas diferentes | "conta de resultado" tem duas definições: o encerramento e o I355 pegam toda conta `Revenue`/`Expense`; a DRE, o J150 e o resultado antes de IRPJ/CSLL pulam a conta de receita cujo prefixo não tem regra. Só o perfil fiscal lê o `reportStatus 'INVALID'` | [OBS ✔] `ECS:95-97`; `SGS:505-506`; `ARS:262-264`, `:760-771`; `SMF:19-30`; grep de `reportStatus`. Reaberto | UX: receita em conta sem regra é encerrada contra o PL mas não entra na DRE, no J150 nem no LAIR do Lucro Real; a apuração sai menor sem erro | Correção | D3: recusa nova nos consumidores fiscais (criar regra padrão por natureza muda resultado: **exige validador e cenário de referência externo**) | 3 | 3 | 2 | 4.50 | depois da Q-304: os consumidores fiscais recusam quando há conta de resultado com saldo e sem regra | aberto |
| F-301.2 | regra sem fonte | o encerramento (quais contas, contrapartida única em `2.3.1.01`, data 31/12) não cita norma; cita o incremento e nomes de regra do validador | [OBS ✔] `ECS:28-43`, `:78-83`. Reaberto | AX: não há como dizer por que a contrapartida é essa conta | Produto | D1: nenhuma mudança de código | 2 | 2 | 1 | 4.00 | nenhuma no código; levar ao validador (Q-305) | aberto |
| F-304.1 | mesma regra aplicada de formas diferentes | "período fechado" tem cinco exigências diferentes por consumidor (OPEN em dezembro, SOFT ou HARD, só HARD, nenhuma, HARD ou recibo), cada uma escrita no seu serviço | [OBS ✔] `ECS:55-58`; `TAS:203-204`; `AccountingDeliveryService.ts:522-547`; `SGS:84-86`; `EGS:46-47`; `ERS:103-104`. Reaberto | AX/DX: quem pergunta "o que muda quando fecho o mês?" precisa ler seis arquivos | Representação | D1: só comentário | 2 | 2 | 1 | 4.00 | tabela "consumidor → status exigido" no cabeçalho do `PeriodService`, com o local de cada regra | aberto |
| F-312.2 | regra sem vigência | as datas de vigência das linhas da ECF estão no código (`'2015-01-01'`, `'2026-01-01'`, `'2026-04-01'`) e os códigos de linha do gerador (`P_LINE`) são os do Leiaute 12, sem ligação com o `COD_VER`, que é dado por ano | [OBS ✔] `EL:34-39`; `ecf:38-82`. Reaberto | DX: publicar a linha do leiaute de um ano novo faz o arquivo sair com `COD_VER` novo e códigos de linha antigos, sem erro | Representação | D1: constante renomeada e comentário (levar para a tabela de parâmetros seria D4) | 2 | 2 | 1 | 4.00 | registrar ao lado de `P_LINE` e das datas de `EL` a versão de leiaute a que pertencem, num ponto só | aberto |
| F-315.3 | regra sem fonte | classificação da DRE: uma regra é declarada "PROVISÓRIA até o contador" (prefixo 3.4 em receita bruta) e só uma cita norma; a versão do mapeamento não tem vigência | [OBS ✔] `SMF:1`, `:24-30`. Reaberto | UX: DRE e J150 emitidos com uma classificação que o próprio código marca como provisória | Produto | D1 | 2 | 2 | 1 | 4.00 | nenhuma no código; Q-305 | aberto |
| F-302.1 | alteração retroativa em período fechado | o estorno de um encerramento aceita qualquer data em período `OPEN`. Datado em outro exercício, o espelho (`'closing'`) fica fora da DRE e do saldo pré-encerramento daquele ano, mas dentro dos saldos mensais e do balanço; o original `Reversed` continua nos saldos do ano de origem enquanto a ECD deixa de emitir I350/I355 | [OBS ✔] `PS:582-590`, `:638-650`, `:719-733`; `SGS:400-403`, `:496-512`; `ECS:88-92`. Efeito [INF]. Reaberto | UX: dois exercícios com saldos de resultado que nenhum encerramento fecha | Correção | D3: recusa nova | 3 | 2 | 2 | 3.00 | depois da Q-301: o estorno de lançamento `'closing'` só é aceito com data no exercício do original | aberto |
| F-303.1 | dependente que não recalcula | reabrir um período, ou mudar o razão de um ano, não marca nada: apuração confirmada, arquivo de ECD ou ECF `EXPORTED` e de-para seguem sem aviso. Só o registro do MIT calcula `defasado` | [OBS ✔] `PerS:158-193`; `SGS:196-221`; `MIT:125-143`; [OBS] coleta de `SGS`, `EGS`, `ERS`. Reaberto, menos a ausência nas ECF | UX: arquivo gerado antes de um lançamento extemporâneo continua listado como exportado | Correção | D3: marca nova e visível | 3 | 3 | 3 | 3.00 | depois da Q-302 (e da Q-03 do `INVENTARIO-REG.md`): marca de defasado calculada na leitura, no molde do MIT | aberto |
| F-305.1 | regra sem cenário de referência | ECD (REG-305 a 309): nenhum arquivo aceito pelo validador guardado como esperado; nenhum validador (H1 aberto). Os testes fixam formato e rejeições já vistas no PVA | [OBS ✔] `docs/plano/gates/H1.md:6-7`; [OBS] testes citados na Parte B | AX: não há como dizer se um valor do arquivo está certo sem rodar o PVA | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende do gate H1 | aberto |
| F-306.1 | mesma regra aplicada de formas diferentes | o saldo pré-encerramento das contas de resultado está escrito duas vezes (encerramento e I355) e a exclusão do `'closing'` em pelo menos oito chamadas, uma delas com o literal no repositório | [OBS ✔] `ECS:84-97`; `SGS:499-509`; `PostingRepository.ts:107`; [OBS] grep de `CLOSING_SOURCE_TYPE` (8 serviços). Reaberto | DX: o comentário "mesma janela da DRE" é a única coisa que mantém I355 igual às pernas do encerramento | Representação | D2: uma função compartilhada | 2 | 3 | 2 | 3.00 | uma função "saldos de resultado pré-encerramento do ano" usada por `ECS` e `SGS`. Testes de caracterização passam sem edição | aberto |
| F-310.3 | regra sem cenário de referência | ECF Presumido e Real: nenhum arquivo aceito guardado; na ECF Real os `sha256` esperados são os do próprio código de um commit anterior | [OBS] `SpedEcfRealGenerationService.test.ts:562-565`; [OBS ✔] `H1.md:7` | AX: teste verde prova que o arquivo não mudou, não que está certo | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende dos gates H1 e H1b | aberto |
| F-L302.1 | resultado sem registro da regra usada | o job e a auditoria da ECD e das ECF guardam o `sha256` do arquivo, mas não a versão de leiaute resolvida, o `COD_PLAN_REF`, a versão do mapeamento de demonstrativo nem a decisão da linha do 16% | [OBS ✔] `SGS:196-221`; [OBS] `SGS:290-303`; `EGS:299-313`; `ERS:569-584`. Reaberto só o job da ECD | AX: de um arquivo antigo não se sabe com que regras foi montado sem abrir o `.txt` | Representação | D3: campo novo no evento de auditoria, visível na trilha | 2 | 2 | 2 | 2.00 | acrescentar esses campos ao evento `sped.*_generated` | aberto |
| F-312.1 | mesma regra aplicada de formas diferentes | o mapa "atividade → linha P200/P400" existe duas vezes: `P_LINE` no gerador e a tabela da memória de cálculo, que o gerador não usa | [OBS ✔] `ecf:78-82`; `EL:43-46`; grep do import de `EL`. Reaberto | DX: mudar o código de uma linha num lugar deixa a memória que "o contador confere" apontando outra linha | Representação | D2: um dos dois deriva do outro | 2 | 2 | 2 | 2.00 | a tabela de `EL` passa a ler os códigos de `P_LINE` | aberto |
| F-319.1 | alteração retroativa em período fechado | o de-para referencial de uma versão pode ser alterado ou apagado (exclusão física) depois de a ECD daquele ano ter sido gerada, sem trava e sem marca no arquivo; fica o evento de auditoria | [OBS] `RMS:215-270`, `:313-341`; coleta: nenhuma trava. Não reaberto | UX: ECD entregue com um I051 que o cadastro já não mostra | Produto | D3 | 2 | 2 | 2 | 2.00 | decisão do dono: travar por ano entregue, ou só marcar (Q-302) | aberto |
| F-319.2 | regra sem vigência | `mappingVersion` é texto livre, sem relação com ano ou leiaute; se o catálogo da versão não foi importado, qualquer código de destino é aceito | [OBS] `RMS:284-307`. Não reaberto | UX: de-para gravado numa versão digitada errado passa sem validação e sai no I051 | Produto | D3 | 2 | 2 | 2 | 2.00 | decisão do dono: exigir catálogo importado para aceitar de-para | aberto |
| F-301.3 | mesma regra aplicada de formas diferentes | comentários citam a conta `2.3.1` e a função `reopenExercise`; o código usa `2.3.1.01` e a função não existe | [OBS ✔] `ECS:31`; `ChartOfAccountsFixture.ts:203`; `M/closing.ts:20`; grep. Reaberto | AX: um agente procura uma função e uma conta que não existem | Representação | D1: só comentário | 1 | 2 | 1 | 2.00 | corrigir os dois comentários | aberto |
| F-311.1 | valor fixo que deveria variar por período | os valores do 0010 e do 0020 da ECF Presumido (forma de tributação, forma de apuração, qualificação, `PPPP`, 27 indicadores) estão espalhados em `?? '…'`; o serviço só passa dois deles. Se devem variar é a Q-305 | [OBS] `ecf:176-224`; `EGS:209-210`. Não reaberto | DX: não há um lugar que liste o que a ECF afirma por padrão sobre a empresa | Representação | D1: constante nomeada | 1 | 2 | 1 | 2.00 | reunir os valores padrão numa constante nomeada, com a fonte | aberto |
| F-314.1 | resultado sem registro da regra usada | o registro do MIT guarda `sha256` e ids das apurações, mas não as linhas de `CODIGO_RECEITA` usadas na montagem nem o conteúdo | [OBS ✔] `MIT:76-83`. Reaberto | AX: não dá para refazer o arquivo antigo depois que a tabela mudar | Representação | D4: coluna nova | 1 | 2 | 3 | 0.67 | guardar os ids das linhas legais usadas, como a apuração já faz | aberto |

**Totais:** 21 achados. Por classe: Representação 10, Correção 5, Produto 6. Por tipo: mesma regra aplicada de formas diferentes 6;
dependente que não recalcula 3; regra sem cenário de referência 3; regra sem fonte 2; regra sem vigência 2; alteração retroativa
em período fechado 2; resultado sem registro da regra usada 2; valor fixo que deveria variar por período 1.

---

# Fechamento

## 1. Cobertura

**Caminhos do pedido:** os 14 arquivos existem (conferidos com Glob). O número de linhas real é maior que o informado em vários
(`SGS` 698, `sped` 1035, `EGS` 368, `ERS` 635, `ecfReal` 540, `ARS` 850, `RMS` 404, `EL` 252).

**Lido inteiro pela sessão principal:** `ECS`, `PerS`, `MIT`, `SMF`, `RCS`, `M/closing.ts`.

**Lido inteiro por leitor de coleta (não reaberto, salvo os trechos abaixo):** `SGS`, `sped`, `EGS`, `EL`, `ERS`, `ecfReal`,
`ARS`, `RMS`, `L/referentialCatalog.ts`. `ecf` foi lido pela coleta até a linha 577; o que houver depois não foi lido.

**Trechos reabertos pela sessão principal:** `SGS:74-101`, `:136-225`, `:396-521`, `:594-635`; `EGS:44-65`, `:144-175`;
`ERS:100-135`, `:352-377`; `ecf:36-82`; `EL:1-46`; `ARS:244-368`, `:653-772`; `PS:118-185`, `:352-365`, `:570-768`;
`PostingRepository.ts:59-114`; `AccountingPeriodRepository.ts:56-91`; `AccountingDeliveryService.ts:518-547`; `TAS:166-204`.

**Não lido, dentro do escopo desta parte:**
- `L/mit.ts` (seleção das apurações e montagem do arquivo do MIT): REG-314 e LIN-305 só cobrem o serviço.
- `M/y600FromPartners.ts` e o bloco Y600 de `ecf`: só a existência (REG-311.6).
- `Sv/receitaBrutaPorAtividade.ts` (o gate de exaustividade e a segregação da receita): citado por REG-08, não relido.
- `M/spedRectificationGate.ts` (`resolveSupersededJob`), `M/spedQualifAssinante.ts`, `SA/dtos/Sped*Dto.ts`: não lidos.
- **Origem das linhas N500 a N670 da ECF Real: não localizada** (REG-313.10). O leitor não achou onde o serviço as produz.
- `Sv/LalurService.ts` (`diagnoseYear`, `openingBalances`, `resolveLinha`, consumidor de `accountAggregates`): parte 2 da divisão.
- `Sv/TaxAssessmentRecalcService.ts` e o que acontece com a apuração em período fechado: está no REG-02 do `INVENTARIO-REG.md`;
  o caminho "período fechado: a provisão fica pendente" continua não lido.
- Outros relatórios que leem o razão: `CashFlowReportService`, `DimensionReportService`, `AgingReportService`,
  `PeriodComparisonReportService`, `CashForecastReportService`, `DataExchangeExportService` (exportação de balancete, razão, BP e
  DRE): não lidos. Entram na regra "valor calculado que aparece em relatório" e ficaram sem ficha.
- `Sv/AccountingDeliveryService.ts` (pacote do contador): só `:518-547` e duas linhas por grep.
- `SA/fixtures/ChartOfAccountsFixture.ts` (plano padrão, `REFERENCIAL_PLANO_PADRAO`): só a linha 203. É da parte 4.
- `server/src/controllers/**`, `server/src/jobs/**`, `my-app/**`: não lidos. Cálculo de demonstrativo feito na tela, se houver,
  não foi procurado.
- `schema`: nenhum model lido nesta parte (os campos citados vêm do código que os usa).
- **Todos os arquivos de teste:** nenhum aberto. As citações de teste vêm de grep feito pelos leitores.
- Documentos citados pelo código e não abertos: `docs/accounting/BE-INCR-SPED-ECD-layout-transcription-J801-J932.md`,
  `docs/accounting/BE-INCR-SPED-ECF-layout-transcription.md`, `docs/accounting/RUNBOOK-H1-PVA.md`, os ADR dos incrementos.

**Proporção de evidência:** dos 14 achados de Score ≥ 3, estão reabertos F-315.2, F-301.1, F-310.1, F-315.1, F-301.2, F-304.1,
F-312.2, F-315.3, F-302.1 e F-306.1; parcialmente F-310.2 (só o Presumido) e F-303.1 (a ausência de marca nas ECF vem da coleta);
F-305.1 e F-310.3 apoiam-se na nota do gate (lida) e em citações de teste (não lidas). O efeito de F-301.1 e de F-302.1 é
inferido da leitura; nenhum cenário foi executado.

**Ausências são inferência.** "Não há trava", "não há marca de defasado" e "ninguém mais lê o `reportStatus`" vêm de busca e de
leitura dos arquivos listados; um caminho fora deles (controller, job, tela) pode fazer a conferência.

## 2. Abaixo do piso

Contagem só do que foi visto:

| Diretório | O quê | Quantos |
|---|---|---|
| `S/lib` (`sped`) | montagem de linha, data em texto, Latin-1, CRLF, contagem por registro, bloco 9, `QTD_LIN`, abertura e fecho de bloco | 8 |
| `S/lib` (`ecf`, `ecfReal`) | marcadores de bloco vazio, contadores, CRLF, formato de percentual do Y600 | 8 |
| `SA/services` (`SGS`, `EGS`, `ERS`) | nome do arquivo e hash, ciclo do job (SM-18), tratamento de falha de gravação | 9 |
| `SA/services` (`ARS`) | rótulos e sentinelas ("(conta removida)", "Saldo de abertura"), medição de tempo | 3 |
| `SA/services` (`RCS`, `RMS`) e `S/lib/referentialCatalog.ts` | detecção de formato, resumo de erros, leitura de colunas, esqueleto de autoria | 4 |
| `SA/services` (`PerS`) | semear o ano, listar períodos | 2 |

**Total contado: 34.** O que está abaixo do piso nos arquivos não lidos não foi contado.

## 3. As ações de maior score com Classe = Representação e D ≤ D2

São 8, não 10: os outros dois achados de Representação têm D3 (F-L302.1) e D4 (F-314.1). Ordem: Score; no empate, Impacto maior,
depois Esforço menor, depois ID. Nenhuma muda resultado calculado.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-315.2 | teste que exige regra de DRE para toda conta de resultado do plano padrão | 6.00 | D1 |
| 2 | F-310.1 | uma função para a decisão da linha do 16%, usada pela apuração e pelo gerador da ECF | 4.50 | D2 |
| 3 | F-304.1 | tabela "consumidor → status de período exigido" no cabeçalho do `PeriodService` | 4.00 | D1 |
| 4 | F-312.2 | versão de leiaute anotada ao lado de `P_LINE` e das datas das linhas da ECF | 4.00 | D1 |
| 5 | F-306.1 | uma função para o saldo pré-encerramento, usada pelo encerramento e pelo I355 | 3.00 | D2 |
| 6 | F-312.1 | a tabela da memória de cálculo lê os códigos de `P_LINE` | 2.00 | D2 |
| 7 | F-301.3 | corrigir os comentários que citam `2.3.1` e `reopenExercise` | 2.00 | D1 |
| 8 | F-311.1 | valores padrão do 0010 e do 0020 numa constante nomeada | 2.00 | D1 |

F-310.1, F-306.1 e F-312.1 mexem em código de cálculo ou de geração: os testes de caracterização têm de passar sem edição, e
nenhum dos três tem cenário de referência externo (F-305.1, F-310.3). F-312.1 cruza `S/lib` e `SA/models`: a direção do import
tem de respeitar `check:arch`.

## 4. Achados de Classe = Correção, por score

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-301.1 | o encerramento do exercício não acompanha lançamentos posteriores; encerrar de novo devolve o antigo | avisar quando o saldo pré-encerramento atual difere das pernas do lançamento. Refazer o encerramento **exige validador e cenário de referência externo** | 4.50 | D3 | Q-301 |
| 2 | F-310.2 | a ECF lê o razão vivo e não confere com a apuração confirmada | avisar a diferença na geração. Trocar a origem da receita **exige validador e cenário de referência externo** | 4.50 | D3 | Q-303 |
| 3 | F-315.1 | conta de receita sem regra de prefixo é encerrada, mas fica fora da DRE, do J150 e do LAIR | os consumidores fiscais recusam com conta de resultado sem regra. Criar regra padrão **exige validador e cenário de referência externo** | 4.50 | D3 | Q-304 |
| 4 | F-302.1 | estorno de encerramento aceito com data em outro exercício | aceitar só com data no exercício do original | 3.00 | D3 | Q-301 |
| 5 | F-303.1 | reabrir período ou mudar o razão não marca apuração nem arquivo já gerado | marca de defasado calculada na leitura | 3.00 | D3 | Q-302 |

O efeito dos cinco é [INF]: a leitura mostra a regra e a falta da conferência, não um valor errado reproduzido. Nenhum é
classificado por divergência com a norma.

## 5. Questões abertas

**Q-301: o que deve acontecer quando o razão de um exercício muda depois do encerramento? (F-301.1, F-302.1)**
- Alternativas: (a) aviso calculado na leitura ("encerramento defasado"), sem mexer em lançamento; (b) `closeExercise` recusa
  quando já existe encerramento e o saldo mudou, mandando estornar e encerrar de novo; (c) encerrar passa a exigir os doze meses
  fechados, e o estorno do encerramento só vale dentro do exercício.
- Recomendação: (a) agora, por não mudar número; (c) é a estruturalmente mais sólida e a mais cara: muda o fluxo de fechamento e
  precisa do contador.
- Bloqueado: F-301.1 e F-302.1.

**Q-302: arquivo de ECD ou ECF já gerado deve saber que a origem mudou? (F-303.1, F-L302.1, F-319.1)**
- Alternativas: (a) marca de defasado calculada na leitura, comparando uma impressão digital do razão e do de-para guardada na
  geração (o MIT já faz por ids de apuração); (b) impedir reabertura de período e alteração de de-para com obrigação gerada no
  ano; (c) manter, e documentar que o arquivo é retrato.
- Recomendação: (a). Custo: guardar a impressão digital na geração (campo no evento de auditoria, D3, ou coluna no job, D4). É
  a mesma pergunta da Q-03 do `INVENTARIO-REG.md`, e a resposta deveria ser uma só.
- Bloqueado: F-303.1, F-319.1 e a parte D3 de F-L302.1.

**Q-303: de onde sai a receita da ECF do Presumido, do razão vivo ou da apuração confirmada? (F-310.2)**
- Alternativas: (a) razão vivo, com aviso quando difere da memória confirmada; (b) memória confirmada, recusando gerar sem ela;
  (c) manter.
- Recomendação: (a). Não muda o número que sai hoje e torna a diferença visível. (b) muda resultado e precisa de validador.
- Bloqueado: F-310.2.

**Q-304: o que fazer com conta de resultado que não tem regra de demonstrativo? (F-315.1, F-315.2)**
- Alternativas: (a) só o teste sobre o plano padrão (F-315.2); (b) apuração do Lucro Real, ECD e e-Lalur recusam quando há conta
  de resultado com saldo e sem regra; (c) regra padrão por natureza para `Revenue`.
- Recomendação: (a) já, e (b) depois da resposta. (c) decide em que linha da DRE cai uma receita desconhecida: é decisão do
  contador.
- Bloqueado: F-315.1.

**Q-305: suspeitas a validar (nenhuma é achado; esta execução não conferiu norma nem leiaute)**
Itens em que o código aplica um valor fixo ou uma escolha que só um validador (PVA nos gates H1 e H1b, contador) pode confirmar:
1. J100 com valor inicial 0 em toda linha, havendo ou não saldo de abertura (REG-307.4).
2. I050 com `DT_ALT` = início do exercício para toda conta; o código chama de "MVP" (REG-305.3).
3. `COD_NAT` `04` para receita e para despesa, e `09` para natureza desconhecida (REG-305.1).
4. Saldo de abertura e saldos mensais com lançamentos `Reversed` e com encerramentos anteriores (REG-305.4, 305.6); Diário com o
   original estornado e o espelho (REG-305.7).
5. Indicador D/C: saldo zero sai `D`; partida zerada sai `C` (REG-305.8, 305.10).
6. Estorno de encerramento sai no Diário com `IND_LCTO = 'E'`, e a ECD deixa de emitir I350/I355 (REG-302, REG-305.9).
7. Encerramento sem exigir meses fechados, com contrapartida única em `2.3.1.01` e sem conta intermediária (REG-301).
8. ECF Presumido: trimestres fixos sem início ou fim de atividade; forma de apuração, forma de tributação e qualificação fixas;
   bloco S emitido "por cautela" (REG-310.8, REG-311.2, 311.3).
9. ECF Real trimestral gerada sem exigir apuração confirmada (LIN-304).
10. Receita de pacote não utilizado (3.4) em receita bruta, marcada "PROVISÓRIA até o contador" (REG-315.2), e somada à base de
    serviço na ECF (REG-310.4).
11. Agregados para o e-Lalur em valor absoluto e sem excluir o encerramento (REG-316.6).
12. De-para padrão preenchido automaticamente, marcado "PROVISÓRIA" (REG-319.5).
- Recomendação: levar a lista ao executor do H1 e ao contador com o arquivo gerado; o que for confirmado vira "Fonte" e
  "Validador" na ficha, o que não for vira achado de Correção com cenário de referência. Custo: uma rodada de validador.
- Bloqueado: a passagem de qualquer ficha desta parte de "assumida" a "validada", e F-301.2, F-315.3, F-311.1.

**Q-306: quando o H1 fechar, que registro liga cada regra da ECD e da ECF ao gate?**
- Alternativas: (a) a nota do gate lista os IDs REG cobertos; (b) cada ficha cita o gate; (c) nenhum, e o gate vale para "a ECD".
- Recomendação: (a). Sem isso, "ECD validada no PVA com 0 erros" não diz quais regras ficaram provadas: a nota não registra
  que caminhos o arquivo validado exercitou (substituta, estorno de encerramento, conta sem de-para). Custo: uma lista na nota do gate.
- Bloqueado: F-305.1 e F-310.3.

