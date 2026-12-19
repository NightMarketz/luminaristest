# Inventário de regras de domínio regulado e linhagem (descoberta)

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

> **Cobertura parcial.** Fichados: parâmetros legais, IRPJ/CSLL, Simples/MEI, PIS/COFINS, IBS/CBS, retenções, Reinf, ISS e
> tributos no documento fiscal. **Não fichados:** folha e DP, depreciação, JCP, distribuição de lucros, e-Lalur, fechamento, SPED
> (ECD, ECF), demonstrativos e classificação contábil. Detalhe no item 1 do fechamento.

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
- **Limite desta execução:** o inventário registra o que o código **aplica**. Não afirma o que a norma exige, não julga se a regra
  está certa e não usou pesquisa legal (nem `legal.py`, nem web, nem acervo de leis). "Fonte normativa" é cópia do que o código ou
  um documento do repositório cita, com o local: **a citação não foi conferida contra a norma**. Suspeita de divergência está em
  "Questões abertas" como "suspeita a validar", nunca como achado.

## Legenda e método

- `S/` = `server/src/`; `SA/` = `server/src/features/accounting/`; `SL/` = `server/src/features/legalParameters/`;
  `SD/` = `server/src/features/dp/`; `schema` = `server/prisma/schema.prisma`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha. **[OBS]** sem ✔: a linha veio da coleta (leitores só com
  `Read`/`Grep`/`Glob`, instruídos a copiar o que está escrito, sem classificar) e **não foi reaberta**. **[INF]**: inferido, com a
  base declarada. "não localizado" = busca feita sem achado; não prova inexistência fora do que foi varrido (ver Cobertura).
- **Estado da regra:** *validada* = fonte citada no repositório **e** registro de validação no repositório; *assumida* = qualquer
  outro caso. Registro de validação aceito: nota de gate em `docs/plano/gates/` com `estado: "done"` fechada pelo dono. Runbook com
  desfecho em branco, ou com passo assinado só por agente ("AI tester"), **não** conta.
- **Registros de validação localizados** (lidos pela sessão principal):
  - gate **X2** `done`: "PASSOU 24/09 — catálogo RFB 2025 (1.123 contas) importado … runbook assinado pelo dono (#372)"
    [OBS ✔] `docs/plano/gates/X2.md:6-7`. Alcance: o catálogo do plano referencial, não regra de cálculo.
  - gates **D1** e **D1f** `done`: fechados pelo dono em 31/10 e 02/11 com o kit `docs/accounting/FECHAMENTO-D1-D1f-2026-10-31.md`
    [OBS ✔] `docs/plano/gates/D1.md:6-8`, `D1f.md:6-8`. O kit marca como "verificado" (conferência em fonte oficial, sem
    profissional nomeado): item da LC 116, alíquota do ISS, cClassTrib, indOp, COD_PB_RFB do M010, data do Simples e as
    confirmações III-4, III-7a, III-8, III-9, III-10 [OBS ✔] kit `:16-23`, `:39-44`.
  - gate **H1** (PVA em Lucro Presumido: ECD + apuração + ECF): `human-open` [OBS ✔] `docs/plano/gates/H1.md:6`. No
    `docs/accounting/RUNBOOK-H1-PVA.md` há passos com "DESFECHO: PASSOU" assinados por agente como "AI tester" (`:243`, `:627`,
    `:710`, `:822`, `:1222`, `:1436`), passos com "DESFECHO: [dono]" em branco e o desfecho final sem marca (`:1563-1566`)
    [OBS ✔]. **Não conta como validação.** Gates **H1b** (Lucro Real) e **H3**: `human-open`, runbook em branco [OBS ✔].
- Ficha de regra, campos: Enunciado · Condições e exceções · Vigência · Entradas · Classe · Fonte normativa · Validador · Estado ·
  Cenários de referência. Regras vizinhas do mesmo cálculo estão agrupadas numa ficha, com as sub-regras numeradas (`REG-nn.k`).
- Ficha de linhagem (`LIN-nn`), campos: Valor · Origem · Transformações (Etapa | Regra | Local | Evidência) · Dependentes ·
  Recálculo · Registro.
- Itens já fichados nos inventários anteriores são citados pelo ID de lá (SM-, INV-, SOT- e os achados F- de cada arquivo, com o
  prefixo do inventário), sem ficha nova para o mesmo fato.
- Abreviações de arquivo: `M/` = `SA/models/`; `Sv/` = `SA/services/`; `L/` = `S/lib/`. `calc` = `M/taxAssessmentCalc.ts`;
  `anual` = `M/taxAssessmentCalcAnual.ts`; `params` = `M/taxAssessmentParams.ts`; `TAS` = `Sv/TaxAssessmentService.ts`;
  `sCalc` = `M/simplesCalc.ts`; `SAS` = `Sv/SimplesApuracaoService.ts`; `WC` = `M/withholdingCalc.ts`;
  `WS` = `Sv/WithholdingService.ts`; `FDE` = `Sv/FiscalDocumentEmissionService.ts`.
- **Campos comuns** (valem para toda ficha de regra, salvo o que a ficha disser): *Classe* fiscal; *Validador* nenhum; *Estado*
  assumida; *Cenários de referência* nenhum. A coluna "Fonte citada" é cópia do comentário do código, com o local.

---

# Parte A: parâmetros legais (a vigência como dado)

## REG-01 Parâmetro legal versionado (`LegalParameter`)

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | guarda cada linha de lei com `tabela`, `chave`, `discriminador`, um de `valorInt`/`valorTexto`/`valorJson`, `fonte`, `vigenteDesde`, `vigenteAte` | `fonte` obrigatória (1 a 500 caracteres); `fonteUrl` e `fonteSha256` opcionais; "exatamente um" dos três valores | [OBS] schema:3635-3661; `SL/dtos/LegalParameterDto.ts:20-31` |
| 2 | escolhe a linha vigente: PUBLISHED não substituída, `vigenteDesde ≤ data ≤ vigenteAte` (nulo = sem fim), maior `vigenteDesde` | comparação de string `AAAA-MM-DD`; tabela vazia na data lança `SemLinhaVigenteError`; `exigirLinhaVigente` lança 400 `PARAMETRO_LEGAL_AUSENTE` | [OBS] `SL/models/legalParameter.ts:122-163`, `:174-200` |
| 3 | a mesma escolha está reescrita na apuração de IRPJ/CSLL (`dentro` + `maisRecente`) | recebe linhas já filtradas pela fotografia | [OBS ✔] `params:133-147` |
| 4 | ciclo DRAFT → PUBLISHED → REVOKED; só o status muda; publicar confere formato, substituída ainda PUBLISHED e empate de `vigenteDesde` | propor exige PLATFORM_ADMIN; `motivo` obrigatório | [OBS] `SL/services/LegalParameterService.ts:201-311`; SM-34; INV-36 |
| 5 | leitura por fotografia em memória, reaquecida no boot e depois de publicar ou revogar | `linhasEmCacheSincrono` lança com tabela fria; `invalidateLegalParameterCache` sem chamador | [OBS] `LegalParameterService.ts:128-145`, `:284`, `:308`; SOT-17 (F-17.1 da SOT) |

- **Vigência:** é dado (`vigenteDesde`/`vigenteAte` por linha). **A data que escolhe a linha é decisão de cada consumidor**, não
  escrita em lugar único [OBS]: fim do período (IRPJ/CSLL `calc:83`, `anual:84`, `TAS:197-201`; PIS/COFINS `fimDoMes`); `AAAA-01-01`
  (teto do Presumido `M/presumidoTeto.ts:47-49`; simulação `Sv/TaxSimulationService.ts:269-270`); `AAAA-MM-01` (faixa do Simples
  `sCalc:324`; vencimento do IBS/CBS `M/ibsCbsParams.ts:73-80`); data do fato gerador (retenção `WS:198`); data da emissão (NCM
  monofásico; crédito de compra `L/nfeCost.ts:147-148`); **a data de hoje** (`Sv/DepreciationRateService.ts:64`, `:72` via
  `SL/models/hoje.ts:6`; `M/lc116ListaNacional.ts:46`; `M/issLimite.ts:17`; `FDE:956`, `:1149`, `:1342`).
- **Entradas:** as linhas vêm de arquivos SQL em `server/prisma/data/legal_parameters_*.sql` (cerca de 30 arquivos) e das migrações
  que os copiam; nenhum seed de valor em `server/src/` [OBS]. **O conteúdo desses arquivos (os números e as fontes de cada linha)
  não foi lido**: a coleta só contou 2.525 ocorrências de `INSERT` em `server/prisma/`.
- **Classe:** técnica (infraestrutura das demais regras).
- **Fonte normativa:** por linha, no campo `fonte`; não lida linha a linha. **Validador:** o model não tem campo de revisor; há
  `proposedById` e `publishedById` [OBS] schema:3651-3653. A nota do gate Z0-a registra como condição do contador "aprovação
  registrada de parâmetro" [OBS ✔] `docs/plano/gates/Z0-a.md:7`. **Estado:** assumida.
- **Cenários de referência:** `SL/__tests__/legalParameterParity.integration.test.ts:18-43` compara as linhas com valores e fontes
  escritos no teste [OBS]; origem externa do esperado não declarada.

## REG-02 Recálculo das apurações quando um parâmetro é publicado ou revogado

- **Enunciado:** publicar ou revogar grava um job PENDING na mesma transação; o agendador recalcula as apurações CONFIRMED vivas do
  alcance e só reconfirma se base, devido, a pagar, saldo ou diferença mudarem [OBS ✔] `Sv/TaxAssessmentRecalcService.ts:56-67`,
  `:79-90`; [OBS] `:105-158`; SM-35.
- **Condições e exceções:** o alcance é por tabela [OBS ✔] `:39-54`: `TAX_ASSESSMENT` e `CSLL_ALIQUOTA` → IRPJ/CSLL; `PIS_COFINS` →
  PIS/COFINS; `CODIGO_RECEITA` → uma das duas pela chave; `IBS_CBS` (menos `VENCIMENTO`) → só grava aviso, não reconfirma [OBS]
  `:246-253`; **qualquer outra tabela → nenhuma família**. O comentário afirma que "as demais tabelas não entram em nenhuma apuração
  confirmada (são lidas na hora: NF-e, LC 116, SPED…)" [OBS ✔] `:36-37`. Sem entrada gravada ou com falha → aviso "reconfirme";
  substituída que entrou em arquivo MIT → aviso "valor mudou depois da entrega" [OBS ✔] `:28-33`. Período fechado: a confirmação
  fica e a provisão fica pendente [OBS ✔] `:87-88` (comentário; o caminho não foi lido).
- **Valores gravados que leem tabelas fora do alcance** [OBS, da coleta]: `SimplesApuracao` (`SIMPLES_ANEXO_FAIXA`,
  `SIMPLES_ANEXO_REPARTICAO`, `SIMPLES_LIMITE`, `SIMPLES_TETO_ISS`, `SALARIO_MINIMO`, `SIMEI_VALOR`); `TaxWithholding`
  (`RETENCAO`, `RETENCAO_CODIGO`, `IRRF_PF_MENSAL`); `ProfitDistributionEvent` (`IRRF_DISTRIBUICAO`);
  `InterestOnEquityCalculation` (`TJLP`, `IRRF_DISTRIBUICAO`); `ReceitaFiscalLinha.excluir` (`PIS_COFINS_MONOFASICO_NCM`,
  `ICMS_ST_NCM_UF`). Todos guardam `parametrosIds`/`parametrosSha256` ou `tabelaVersao` (schema:2099-2100, :2135-2136, :2177-2178,
  :3618), menos a linha de receita fiscal.
- **Vigência:** a do parâmetro. **Entradas:** fila `legal_parameter_recalc_jobs`; a entrada que o usuário gravou na confirmação.
- **Classe:** técnica. **Fonte normativa:** não informada (decisões do dono de 07/10 citadas em `:25-33`).

---

# Parte B: IRPJ e CSLL (Lucro Presumido e Lucro Real)

Para as fichas REG-03 a REG-07: **Cenários de referência:** nenhum. Os próprios testes dizem "um teste verde prova a aritmética
contra a tabela, não contra a lei — o oráculo é H1/X5 × PVA" [OBS ✔] `params:7-8`; [OBS] `M/__tests__/taxAssessmentCalc.test.ts:4-6`,
`:227-228`; `taxAssessmentCalcAnual.test.ts:4`. **Validador:** nenhum (gates H1 e H1b `human-open`). **Estado:** assumida.

## REG-03 Imposto devido, deduções, saldo e arredondamento

| k | O que o código faz | Condições e exceções | Origem do valor · vigência | Fonte citada | Evidência |
|---|---|---|---|---|---|
| 1 | IRPJ = base × `IRPJ_ALIQ` | só IRPJ | tabela `TAX_ASSESSMENT` · fim do período | campo `fonte` da linha | [OBS] `calc:435-462` |
| 2 | adicional = `IRPJ_ADIC_ALIQ` × max(0, base − `IRPJ_ADIC_LIMITE_MES_CENTS` × meses) | meses = n do cálculo | tabela · fim do período | — | [OBS] `calc:449-453` |
| 3 | CSLL = base × alíquota do indicador `ecfIndAliqCsll` do perfil | indicador nulo → 400; no anual, códigos 7 e 8 → 400 | cadastro + tabela `CSLL_ALIQUOTA` [OBS ✔] `params:121-124` | — | [OBS] `calc:361-364`, `:444-447`; `anual:76-81` |
| 4 | deduções: soma só do mesmo tributo; IRRF só no IRPJ, CSLL retida só na CSLL | uma linha `DEDUCAO_n` por dedução | informado pelo usuário | "Lei 9.430/1996 art. 2º § 4º III; ADR F-X7-11 (a)" `calc:783` | [OBS] `calc:774-786` |
| 5 | a pagar = max(0, devido − deduções − acerto do T04); saldo negativo = max(0, −) | — | derivado | "IN RFB 2.305/2025 art. 15 § 7º" `calc:756` | [OBS] `calc:751-757` |
| 6 | arredondamento único `arred`: meia unidade para cima ao centavo, **por linha da memória**; `mulBp` arredonda uma vez por produto | linha `ARREDONDAMENTO` publicada diferente de `HALF_UP` → erro | fixo no código | "Fonte primária de arredondamento não encontrada (P-4); o PVA usa `ARRED(…)`" | [OBS ✔] `params:105-107`, `:170-195` |
| 7 | código de receita pela tabela `CODIGO_RECEITA`; no Real, obrigada × optante por `lucroRealObrigatorio` | sem linha → erro; flag nula → 400 | tabela + cadastro · data fim | "Que o MIT use a mesma tabela é inferido (P-8)" `params:163` | [OBS ✔] `params:125-129`, `:160-164`; [OBS] `calc:662-670`, `anual:109-127` |
| 8 | sem linha vigente: acréscimo da LC 224 vale 0; qualquer outra chave é erro | — | — | — | [OBS ✔] `params:149-158` |

## REG-04 Base de cálculo no Lucro Presumido

| k | O que o código faz | Condições e exceções | Origem do valor · vigência | Fonte citada | Evidência |
|---|---|---|---|---|---|
| 1 | presunção = receita × `PRESUNCAO_IRPJ`/`PRESUNCAO_CSLL` por atividade (SERVICO, REVENDA) | — | tabela · fim do período | "Lei 9.430/1996 art. 25 I" `calc:424` | [OBS] `calc:397-400` |
| 2 | receita hospitalar com presunção própria: parte = min(hospitalar, serviço) | exige finalidade TERAPEUTICA, sociedade empresária e alvará vigente no dia | cadastro (`ServiceFiscalProfile`, empresa) + receita fiscal · dia do fato | "Lei 9.249/1995 art. 15 § 1º III 'a' e § 2º; art. 20 III" `M/presuncaoHospitalar.ts:290` (linha da coleta; o arquivo tem 67 linhas, **local a conferir**) | [OBS] `calc:307-312`, `:406-415`; `params:51-62` |
| 3 | presunção reduzida do prestador exclusivo: acumulada ≤ `RECEITA_LIMITE_REDUZIDA_ANO_CENTS` → `PRESUNCAO_IRPJ_REDUZIDA`, só no IRPJ | revenda no ano → 400; sem `declaraNaoProfissaoRegulamentada` → 400; receita acima do limite da LC 224 com a flag → 400; hospitalar + reduzida → 400 | cadastro + tabela · fim do trimestre | "IN RFB 1.700/2017 art. 215 § 10; Lei 9.250/1995 art. 40" `calc:464`; "art. 40 p.ú." `calc:468` | [OBS] `calc:471-504` |
| 4 | diferença postergada: Σ (IRPJ à presunção cheia − devido confirmado) dos períodos anteriores com redução, gravada no período do excesso | trimestral conta os meses reais do trimestre (`calc:529`); mensal usa 1 mês (`anual:269`) | memórias confirmadas + tabela · fim de cada período anterior | "IN RFB 1.700/2017 art. 215 § 11" `calc:478`; "art. 33 § 8º" `anual:251` | [OBS] `calc:522-538`; `anual:258-277`, `:353` |
| 5 | Presumido com reconhecimento de receita por caixa (`ecfIndRecReceita='1'`) é recusado | 400 | cadastro | "IN RFB 1.700/2017 art. 223" `calc:560` | [OBS] `calc:558-562` |
| 6 | as contas de presunção de serviço e hospitalar estão escritas duas vezes (trimestral e estimativa mensal) | mesma fórmula; a base é escrita de forma diferente (`servicoComum` × `servico − hosp`) | — | — | [OBS] `calc:399`, `:407-408` × `anual:195`, `:232-233` |

## REG-05 Acréscimo da LC 224 sobre a presunção

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | acréscimo = parcela excedente × % de presunção × `LC224_ACRESCIMO_*` | perfil com `lc224AcrescimoSuspenso` → acréscimo 0, limite e sobra seguem contados; sem linha → 0 | "IN RFB 2.305/2025 art. 15 §§ 1º II e 6º" `calc:421`; "F-TA-5 (a)" `calc:590` | [OBS] `calc:372-402`, `:588-592` |
| 2 | limite trimestral + sobra do trimestre anterior; sobra = max(0, limite + sobra − receita); excedente = max(0, receita − (limite + sobra)) | sem linha ou trimestre fora da atividade → não vigente | "art. 15 § 2º", "§ 3º", "§ 4º" [OBS ✔] `calc:145-147` | [OBS ✔] `calc:200-206`; [OBS] `:207-226` |
| 3 | T04: limite anual = trimestres ativos × limite; compara o excesso anual com a soma dos excedentes e escolhe o ramo; no ramo de recálculo, excedente' = arred(exc × E ÷ S) e gera acerto | — | "§ 5º", "§ 9º" [OBS ✔] `calc:148-149`; "§ 5º … b (P-3: sempre aplicada)" `calc:620` | [OBS] `calc:228-255`, `:599-625` |
| 4 | para a CSLL, trimestre anterior a `2026-04-01` conta como fora de atividade | **data escrita no código** (`CSLL_LC224_DESDE`), não na tabela | "art. 3º II; P&R LC 224 v5 item 13; SC Disit/SRRF10 10010/2026" | [OBS ✔] `calc:150-151`, `:203-204` |

- **Vigência:** as linhas `LC224_*` têm vigência na tabela; o início para a CSLL é condicional de código (k=4).

## REG-06 Lucro Real: base, estimativa, balancete e ajuste anual

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | lucro = resultado + Σ adições − Σ exclusões; compensação limitada a `COMPENSACAO_TETO` % do lucro (0 se lucro ≤ 0); base = max(0, lucro − compensação) | compensação acima do teto → 400; o tipo de cada lançamento vem do e-Lalur (`findLinha`, não lido) | "ECF Leiaute 12, Tabela Dinâmica M300A/M350A" `calc:655` | [OBS] `calc:690-731` |
| 2 | estimativa mensal: base = Σ presunções; IRPJ com n = 1 mês | modo `ESTIMATIVA_RECEITA` | "Lei 9.430/1996 art. 2º; IN RFB 1.700/2017 arts. 33, 34 e 38" `anual:165` | [OBS] `anual:174-245` |
| 3 | balancete: devido do mês = max(0, devido do período em curso − Σ anteriores); 0 → SUSPENSAO, maior que 0 → REDUCAO | exige os meses anteriores em atividade fechados (`AccountingPeriod.status`) | "IN RFB 1.700/2017 art. 47 § 5º I / § 6º I; art. 49 II" `anual:306`; "art. 52 § 4º" `TAS:462` | [OBS] `anual:317-368`; `TAS:458-465`, `:989-1004` |
| 4 | ajuste anual: devido sobre a base do ano; deduz estimativas pagas e retenções; pago não informado = confirmado; pago menor que o confirmado não é deduzido | Parte B fechada; todos os meses em atividade confirmados | "Lei 9.430/1996 art. 2º § 4º" `anual:398-411` | [OBS] `anual:412-505` |
| 5 | provisão: período = devido + diferença; ajuste = devido anual − Σ (devido + diferença) dos meses | lançamento em período fechado falha e a provisão fica pendente | "BRIEF X7 B item 16; F-TB-3 (a)" `anual:490` | [OBS] `anual:488-491`; `TAS:107-110`, `:624-635` |

## REG-07 Enquadramento, períodos e teto de opção pelo Presumido

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | período trimestral exige forma TRIMESTRAL; mensal e ajuste exigem ANUAL; SIMPLES e MEI → 400 | — | — | [OBS] `TAS:807-816` |
| 2 | confirmação recusa regime diferente do das confirmações vivas do ano | — | — | [OBS] `TAS:486-492` |
| 3 | meses e trimestres em atividade: mês fracionado conta inteiro; período fora da atividade → 400 | cadastro `inicioAtividadeEm`/`encerramentoAtividadeEm` | "IN RFB 2.305/2025 art. 15 § 9º" `calc:87-90`; "Lei 9.249/1995 art. 3º § 1º" `calc:101-104` | [OBS] `calc:91-120`; `anual:89-99` |
| 4 | teto do Presumido: receita do ano anterior (maior entre razão e declarada) contra `PRESUMIDO_TETO_*_REAIS` (ano cheio ou teto mensal × meses); acima → 400 `PRESUMIDO_TETO_EXCEDIDO` **na confirmação** | ano anterior por caixa → só a declarada; início no ano → não se aplica; vigência lida em `AAAA-01-01` | "Lei 9.718/1998 art. 13 caput e art. 14 I" `M/presumidoTeto.ts:37` | [OBS ✔] `TAS:405-415`; [OBS] `presumidoTeto.ts:47-109` |
| 5 | "fim do período" e "meses em atividade" têm, cada um, mais de uma implementação | mesma data, três escritas; mesma comparação, duas escritas | — | [OBS] `calc:83-85` × `anual:84-86` × `TAS:197-201`; `calc:111-119` × `anual:89-92` |

## LIN-01 `TaxAssessment` de IRPJ e CSLL (`baseCents`, `devidoCents`, `deducoesCents`, `aPagarCents`, `saldoNegativoCents`, `diferencaPostergadaCents`, `memoria`, `rastreio`)

- **Onde aparece:** tela e memória de cálculo exportada (`M/taxAssessmentMemoExport.ts:128-135`), provisão contábil, linhas da ECF
  (`M/taxAssessmentEcfLinhas.ts`, não fichado), arquivo MIT (`Sv/MitExportService.ts`, não lido).
- **Origem:** `CompanyFiscalProfile` do ano; razão (`reportService`, `postingRepo`, `receitaBrutaPorAtividade`); lançamentos do
  e-Lalur/e-Lacs; memórias confirmadas dos períodos anteriores; deduções e estimativas pagas informadas; fotografia das tabelas.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| ler perfil, razão, e-Lalur, anteriores, tabelas | REG-07 | `TAS.calcular` `:803-896` | [OBS] |
| apurar por modo (Presumido trimestral, Real trimestral, estimativa, balancete, ajuste) | REG-04, 05, 06 | `calc`, `anual` | [OBS] |
| fechar com deduções | REG-03 | `calc:740-786` | [OBS] |
| conferir teto, perfil igual ao lido, anteriores iguais, CAS do a pagar | REG-07.4 | `TAS:408-440` | [OBS ✔] |
| gravar a linha CONFIRMED e a anterior como SUPERSEDED | SM-31; INV-20 | `TAS:504-535` | [OBS ✔] |
| provisionar | REG-06.5 | `TAS:665-693` | [OBS] |

- **Dependentes:** apuração do período seguinte (lê a memória anterior, `TAS:846`); provisão; linhas da ECF; MIT; PIS/COFINS lê
  `consumoPisCofins` (`TAS:147`).
- **Recálculo:** origem muda entre a prévia e a confirmação → 409 `TAX_ASSESSMENT_STALE` ou `TAX_ASSESSMENT_CAS` [OBS ✔]
  `TAS:422-439`. **Origem muda depois da confirmação** (lançamento novo no razão do período, ajuste no e-Lalur): nenhum gatilho
  localizado; a linha confirmada fica como está até alguém reapurar [INF: a coleta leu `TAS` inteiro e não achou]. Parâmetro muda →
  REG-02 (recalcula sozinho e reconfirma, ou grava aviso). Período fechado: a confirmação fica, a provisão fica pendente.
- **Registro:** sim, dos parâmetros: `parametrosIds`, `parametrosSha256`, `entradaInformada`, `rastreio`, `avisoParametroLegal`
  [OBS ✔] `TAS:526-531`. `tabelaVersao` grava a constante `'2026-10-24'`, que não muda quando a linha muda [OBS ✔] `params:13-17`.
  A versão do **código** da regra (as funções de `calc`/`anual`) não é gravada [INF: nenhum campo com esse papel no trecho lido].

---

# Parte C: Simples Nacional e MEI

Para as fichas REG-08 a REG-14: **Cenários de referência:** nenhum. Os testes dizem "valores esperados são aritmética sobre a lei,
não oráculo: o oráculo é o DAS do portal (gate humano X14-DAS)" [OBS] `M/__tests__/simplesCalc.test.ts:3-4`;
`Sv/__tests__/simplesApuracao.integration.test.ts:4`; `simplesMei.integration.test.ts:5`; e "o oráculo é uma DEFIS real entregue"
`M/__tests__/simplesDefis.test.ts:3`. A fixture do Anexo XI declara origem em arquivo oficial [OBS]
`M/__tests__/anexoXiFixture.test.ts:3`. **Validador:** nenhum, salvo "data do Simples" no kit do D1 (REG-09.1). **Estado:** assumida.

## REG-08 Receita fiscal: natureza, cota do parceiro e segregação

| k | O que o código faz | Condições e exceções | Origem do valor · vigência | Fonte citada | Evidência |
|---|---|---|---|---|---|
| 1 | rateia o total da venda pelas linhas de item, por natureza SERVICO ou REVENDA (`nature` do item) | sem decomposição → linha única de serviço; resíduo no último item; reais → centavos por `Math.round(amount × 100)` | venda · fixo | — | [OBS] `Sv/ReceitaFiscalService.ts:50-81` (conversão: F-11.1 da SOT) |
| 2 | cota do profissional-parceiro = `round(receita × (10000 − cotaSalaoBp) ÷ 10000)`, abatida da receita bruta | só item de serviço com `employeeRef` e contrato homologado e vigente no dia | `SalaoParceriaContrato.cotaSalaoBp` · dia da venda | "Lei 12.592 art. 1º-A caput … (§ 5º)" | [OBS ✔] `ReceitaFiscalService.ts:122-128` |
| 3 | segregação por NCM na revenda: marca monofásico de PIS/COFINS e ICMS-ST na linha | NCM ausente → sem marca; **monofásico só se `data < '2027-01-01'`**; ST só com linha PUBLISHED na UF do `codMun` | tabelas `PIS_COFINS_MONOFASICO_NCM`, `ICMS_ST_NCM_UF` · data da venda | "LC 214 art. 542 XI" `M/segregacaoNcm.ts:6-9` | [OBS] `segregacaoNcm.ts:19`, `:43-58`; `ReceitaFiscalService.ts:142`, `:156-165` |
| 4 | tributos que cada marca tira do DAS: monofásico → PIS, COFINS; ST → ICMS; ISS retido → ISS | **lista literal no código** | fixo | "§ 12; Res. CGSN 140 art. 25 §§ 7º–8º" `sCalc:110-114` | [OBS] `sCalc:115-120` |
| 5 | receita do mês = subrazão (receita − cota); o histórico informado só vale em mês sem subrazão | mês com os dois → alerta `HISTORICO_IGNORADO` | `ReceitaFiscalLinha`, `SimplesHistoricoMensal` · competência | — | [OBS] `SAS:509-529` |

## REG-09 RBT12, faixa, alíquota efetiva, repartição e fator R

| k | O que o código faz | Condições e exceções | Origem do valor · vigência | Fonte citada | Evidência |
|---|---|---|---|---|---|
| 1 | janela do RBT12: até 2026, os 12 meses anteriores ao PA; a partir de `2027-01`, os 12 anteriores ao mês anterior | **data de corte no código** (`INICIO_LC214`) | fixo | "LC 123 art. 18 § 1º; Res. CGSN 140 art. 22 § 1º"; "red. LC 214 art. 517"; kit do D1: "Data do Simples … verificado" (`:22`) | [OBS ✔] `sCalc:184-201` |
| 2 | RBT12 = soma da janela; mês sem registro soma 0 e gera `RBT12_INCOMPLETO`, que bloqueia o registro do DAS | — | subrazão e histórico | — | [OBS] `sCalc:214-250`; `SAS:74`, `:408-411` |
| 3 | RBT12 zero conta como R$ 1,00 | **literal `100n`** | fixo | "Res. CGSN 140 art. 21 p.ú." `sCalc:204` | [OBS ✔] `sCalc:248` |
| 4 | início de atividade: sem meses → receita do PA × 12; com meses → soma × 12 ÷ n; a partir de 2027 sem meses → valor 0 e faixa 1 | — | — | "Res. CGSN 140 art. 22 §§ 2º–4º"; "red. Res. CGSN 190/2026" `sCalc:231-233` | [OBS] `sCalc:230-243` |
| 5 | faixa pelo RBT12 (limite superior inclusivo; acima da 6ª → 6ª) | — | tabela `SIMPLES_ANEXO_FAIXA` · `AAAA-MM-01` | "Res. CGSN 140 art. 22 § 5º" `sCalc:350` | [OBS] `sCalc:324`, `:351-352` |
| 6 | alíquota efetiva = (RBT12 × nominal − parcela a deduzir) ÷ RBT12, com 4 casas; percentual por tributo = efetiva × repartição | faixa 6 sem sublimite excedido: ICMS/ISS pela repartição e efetiva da faixa 5 | tabela `SIMPLES_ANEXO_REPARTICAO` | "LC 123 art. 18 § 1º-B; Res. CGSN 140 art. 21 III", "III 'b'" `sCalc:365`, `:369` | [OBS] `sCalc:353-377`, `:463` |
| 7 | fator R = folha de 12 meses ÷ receita de 12 meses; ≥ 0,28 → Anexo III, senão V | folha 0 → 0,01; receita 0 → 0,28; regras próprias no mês de início | **literais** `R28` (28/100) e `R01` (1/100) | "Res. CGSN 140 art. 26"; "§§ 6º e 7º"; "red. Res. CGSN 190/2026" `sCalc:258-270` | [OBS ✔] `sCalc:254-255`; [OBS] `:262-286`, `:339-341` |
| 8 | aritmética de mês escrita três vezes | idênticas, segundo a coleta | — | — | [OBS] `SAS:143-147` × `sCalc:187-191` [✔] × `Sv/SimplesEntradasService.ts:176-179` |

## REG-10 ISS dentro do DAS e arredondamento

| k | O que o código faz | Condições e exceções | Origem do valor · vigência | Fonte citada | Evidência |
|---|---|---|---|---|---|
| 1 | teto do ISS: acima do teto, ISS = teto e o excesso vai aos federais (faixa 6) ou a `transferencia` (faixa 5) | outras faixas → `SimplesRegraNaoRegulamentadaError`; sem linha de teto nos Anexos III/IV antes de **2033 (literal)** → erro | tabela `SIMPLES_TETO_ISS` · data | "art. 18 § 1º-B I" `sCalc:384` | [OBS] `sCalc:385-416` |
| 2 | locação de bem móvel: ISS removido antes do teto | `enq.semIss` | enquadramento | "art. 18 § 4º V" `sCalc:380` | [OBS] `sCalc:380-382` |
| 3 | benefício municipal de ISS: redução do cadastro, com piso da linha `ISS_LIMITE` | `VALOR_FIXO` só alerta; subitens `0702`, `0705`, `1601` sem piso; redução por divisão inteira sem arredondar | `IssBeneficioMunicipal` · vigência do cadastro | "Res. CGSN 140 art. 32 § 1º; art. 31 p.ú."; "LC 116 art. 8º-A § 1º" `M/issBeneficio.ts:5-7` | [OBS] `sCalc:418-432`; `SAS:644-675`; `issBeneficio.ts:18-49` |
| 4 | arredondamento: meia unidade para cima ao centavo, por tributo; o resíduo vai ao tributo de maior percentual (empate: ordem do anexo); total = soma dos tributos | função própria do Simples (`sCalc:167`), separada do `arred` de REG-03.6 | fixo | "LC 123 art. 18 § 1º-B II" `sCalc:7-9` | [OBS] `sCalc:441-452`, `:471-474` |

## REG-11 Limites, sublimite e impedimento

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | limites ME/EPP sobre o acumulado do ano; no ano de início, limite × (13 − mês) ÷ 12; exclusão imediata acima de 1,2 × EPP | tabela `SIMPLES_LIMITE` por ano | "LC 123 art. 3º I/II, §§ 9º e 9º-A" `SAS:946` | [OBS] `SAS:931-951` |
| 2 | sublimite excedido tira do DAS ICMS e ISS (2026) e também IBS (2027 em diante); excesso acima de 20% → impedimento no mês seguinte | **anos escritos no código** (`SUBLIMITE`) | "art. 13-A" `sCalc:316`; "Res. CGSN 140 art. 12 § 1º" `SAS:952` | [OBS] `sCalc:317-320`; `SAS:921-971` |
| 3 | o fator "20%" está escrito de três formas (`sub × 12 ÷ 10`, `epp × 12 ÷ 10`, `acumulado × 10 ≤ limite × 12`), e a proporção do ano de início de duas (`(l × (13 − m)) ÷ 12` × `((anual + 6) ÷ 12) × (13 − m)`) | a segunda forma é a do MEI | — | [OBS] `SAS:942`, `:949`, `:954`, `:956`, `:1139`, `:1143` |

## REG-12 Regime de caixa

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | regime por ano (`simplesRegimeApuracao`); no caixa, a base é o recebido no PA, com estorno no mês e devolução limitada ao recebido | venda de ano apurado por competência fica fora | "Res. CGSN 140 art. 16 § 1º" `M/simplesCaixa.ts:1-2`; decisões L1/L2 do dono `:6-10` | [OBS] `SAS:354-357`, `:536`, `:681`; `simplesCaixa.ts:112-154` |
| 2 | tributar sem recebimento em quatro gatilhos (parcela, encerramento, exclusão, retorno) | `ULTIMO_ANO_RETORNO_DECIDIDO = 2025` (**literal**) | `simplesCaixa.ts:69-79` | [OBS] `simplesCaixa.ts:70`, `:80-99` |
| 3 | recebimento em cartão = pagamento + N dias do perfil; pacote no dia da prestação | sem prazo → 0 | "Res. CGSN 140 art. 2º § 9º" `Sv/ReceitaFiscalRecebimentoService.ts:44-45` | [OBS] `ReceitaFiscalRecebimentoService.ts:46-47`, `:75-81` |
| 4 | crédito incobrável: saldo = total − pago − incobrável; valor acima do saldo → 400 | — | "art. 77 § 1º", "§ 3º" `Sv/SimplesRegistroCaixaService.ts:77-95` | [OBS] `SimplesRegistroCaixaService.ts:107`, `:145-152` |
| 5 | "fim do mês" como data real numa função e como `AAAA-MM-31` (comparação de texto) em outras duas | — | — | [OBS] `SAS:153` × `simplesCaixa.ts:62` × `SAS:783` |

## REG-13 MEI

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | limite do MEI (chave `MEI` ou `MEI_TAC`), proporcional no ano de início; efeito por `acumulado × 10 ≤ limite × 12` | tabela `SIMPLES_LIMITE` | "art. 100 caput"; "art. 115 § 2º II 'a'" `SAS:1118-1123` | [OBS] `SAS:1125-1155` |
| 2 | DAS do MEI: CPP = arred(salário mínimo × `CPP_PCT` ou `CPP_TAC_PCT`); ICMS e ISS fixos se contribuinte; CBS/IBS em milésimos | tabelas `SALARIO_MINIMO`, `SIMEI_VALOR` · competência | "Res. CGSN 140 art. 101 I–III"; "LC 123 Anexo VII" `sCalc:517-523` | [OBS] `sCalc:532-580` |
| 3 | CNAE ou ocupação fora do Anexo XI → 400; transportador autônomo só com todas as ocupações na Tabela B | tabela `MEI_ANEXO_XI` + perfil | "art. 100 § 1º-A" `M/meiAnexoXi.ts:56-64` | [OBS] `SAS:984-988`, `:1016-1024`, `:1072-1116`; `meiAnexoXi.ts:66-69` |

## REG-14 Declarações, espelho e valores sugeridos ao documento

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | sugestão de alíquota para o documento: no mês de abertura (e, de 2027 em diante, no seguinte) devolve ISS de retenção **`'2.0000'` (literal)**; PA = competência − 1 até 2026, a própria competência depois | — | "art. 27 II"; "§ 4º I/II" `SAS:1210-1217` | [OBS ✔] `SAS:1236`, `:1241-1242` |
| 2 | DASN-SIMEI: receita total e receita de ICMS (= REVENDA); mês sem subrazão usa o histórico | — | "Res. CGSN 140 art. 109" `Sv/SimplesDeclaracaoService.ts:51-54` | [OBS] `SimplesDeclaracaoService.ts:55-88` |
| 3 | DEFIS: limite de isenção de lucros a partir de `PRESUNCAO_IRPJ` por natureza e do IRPJ do DAS nas memórias CONFIRMED | natureza sem presunção → limite nulo + aviso; `ULTIMO_ANO_DEFIS = 2026` (**literal**) | "Res. CGSN 140 art. 145 § 1º" `M/simplesDefis.ts:5-7`; "art. 72 § 1º" `SimplesDeclaracaoService.ts:32` | [OBS] `simplesDefis.ts:41-68`; `SimplesDeclaracaoService.ts:33`, `:117`, `:147-155` |
| 4 | espelho do PGDAS-D (itens e qualificação) | qualificação por lista literal | "Manual PGDAS-D e DEFIS, v. 17/06/2025, itens 6.5 e 6.6.1" `M/simplesEspelho.ts:4-5` | [OBS] `simplesEspelho.ts:34-79` |
| 5 | divergência do DAS = oficial informado − calculado **agora** | calculado de novo a cada leitura | — | [OBS ✔] `SAS:1350` |
| 6 | provisão do DAS: débito e crédito nas contas do perfil, no último dia do mês | falha só gera aviso em log | — | [OBS] `SAS:1283-1302` |

## LIN-02 `SimplesApuracao` (`totalCalculadoCents`, `memoria`, `divergenciaCents`, `tabelaVersao`)

- **Onde aparece:** tela da apuração, espelho do PGDAS-D, DEFIS (lê as memórias CONFIRMED), provisão do DAS.
- **Origem:** `ReceitaFiscalLinha` (`receitaCents`, `cotaProfissionalCents`, `excluir`); `SimplesHistoricoMensal`;
  `SimplesSegregacaoParcela`; `ReceitaFiscalRecebimento` (caixa); contratos de parceria; folha de 12 meses; fotografia das tabelas.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| montar entradas do PA | REG-08, REG-12 | `SAS.montar` `:494` | [OBS] |
| apurar (RBT12, faixa, efetiva, repartição, ISS, parcelas) | REG-09, REG-10, REG-11 | `sCalc.apurar` `:322-474` | [OBS] |
| registrar o DAS oficial: grava total, memória, versão da tabela; a anterior vira SUPERSEDED | SM-33; INV-20 | `SAS:414-439` | [OBS] |
| provisionar | REG-14.6 | `SAS:1274-1307` | [OBS] |

- **Dependentes:** DEFIS; `divergenciaCents`; provisão; RBT12 dos 12 meses seguintes (pela receita, não pelo total).
- **Recálculo:** a tela **recalcula a cada leitura** com os dados e as tabelas de agora e compara com o DAS oficial gravado
  [OBS ✔] `SAS:1330-1352`; o `totalCalculadoCents` gravado não é refeito. Entrada muda entre a prévia e o registro → 409 [OBS]
  `SAS:417-418`. Venda, estorno ou recebimento depois do registro: mudam as linhas de receita, e a diferença só aparece em
  `divergenciaCents` na leitura seguinte. **Parâmetro muda: fora do alcance do job (REG-02); nenhum aviso localizado.** Período
  fechado: não localizado.
- **Registro:** `memoria.tabela` guarda id, fonte e `vigenteDesde` das linhas usadas [OBS] `sCalc:152`, `:483-487`; `SAS:433-438`.

## LIN-03 `ReceitaFiscalLinha` e `ReceitaFiscalRecebimento` (subrazão da receita fiscal)

- **Onde aparece:** base do Simples (competência e caixa), DASN-SIMEI, tie-out, base do Presumido (`receitaBrutaPorAtividade`).
- **Origem:** venda reconhecida (ponte de vendas, não lida); `ServiceFiscalProfile.cTribNac`; `ProductFiscalProfile.ncm`;
  `FiscalProfile.codMun`; contrato de parceria; `sale.settled` (recebimento).

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| registrar a venda em linhas por item | REG-08.1, .2 | `ReceitaFiscalService.registrarVenda` `:110-150` | [OBS] |
| marcar exclusões por NCM | REG-08.3 | `:156-165` | [OBS] |
| estorno e devolução em linhas negativas | — | `:180-207` | [OBS] |
| registrar e estornar recebimento | REG-12.3 | `ReceitaFiscalRecebimentoService.ts:39-61` | [OBS] |

- **Dependentes:** LIN-02; base do Presumido (LIN-01); DASN-SIMEI.
- **Recálculo:** a marca `excluir` é calculada **uma vez, na venda**; mudança posterior do NCM do produto ou das tabelas de NCM
  não refaz a linha [INF: só há escrita na criação, no estorno e na devolução, segundo a coleta].
- **Registro:** grava as marcas; **não grava qual versão da tabela de NCM as produziu** [OBS] `ReceitaFiscalService.ts:142`.
  Recebimento: `status` e `diaEstorno` mudam na própria linha, sem histórico.

---

# Parte D: PIS/COFINS e IBS/CBS

Para REG-15 a REG-18: **Cenários de referência:** nenhum de origem externa para os cálculos. `M/__tests__/pisCofinsCalc.test.ts:4`
diz "um teste verde prova a aritmética contra a tabela, não contra a lei (oráculo = contador, P-5)" [OBS]. As tabelas de
CST/cClassTrib têm teste que confere o sha256 de planilha extraída do Portal NF-e [OBS] `M/__tests__/ibsCbsTabelas.test.ts:6`.
**Validador:** nenhum, salvo REG-18.4. **Estado:** assumida.

## REG-15 PIS/COFINS mensal

| k | O que o código faz | Condições e exceções | Origem do valor · vigência | Fonte citada | Evidência |
|---|---|---|---|---|---|
| 1 | modalidade pelo regime: PRESUMIDO → cumulativo; REAL → não cumulativo | SIMPLES/MEI → 400; ECF por caixa → 400; `pisCofinsRegime` da unidade deve bater | cadastro · fixo | "IN 2.121 art. 122 … art. 145" `M/pisCofinsCalc.ts:129-130`; "art. 127" `Sv/PisCofinsAssessmentService.ts:346` | [OBS] `pisCofinsCalc.ts:132-139`; `PisCofinsAssessmentService.ts:345-362` |
| 2 | alíquota por tributo e modalidade, da linha vigente no último dia do mês | sem linha → 400 | tabela `PIS_COFINS` | "LC 214/2025 art. 542 (efeito: art. 544 III)" `M/pisCofinsParams.ts:29` | [OBS] `pisCofinsParams.ts:36-62` |
| 3 | base = receita das contas 3.1 + 3.4 + 3.3 − ajustes, com piso 0; ajustes limitados à receita do mês (`ALIQUOTA_ZERO_REVENDA` ≤ revenda; `COTA_PARTE_PARCEIRO` ≤ serviço, com documento) | senão 400 | razão + informado | "Lei 10.147/2000 art. 2º; IN RFB 2.121/2022 art. 487"; "Lei 12.592/2012 art. 1º-A § 5º" `pisCofinsCalc.ts:112-113` | [OBS] `pisCofinsCalc.ts:161-176`, `:221` |
| 4 | débito = `mulBp(base, alíquota)`; no cumulativo, crédito ou saldo informado maior que 0 → 400 | — | — | "IN RFB 2.121/2022 art. 122" `:190` | [OBS] `pisCofinsCalc.ts:189-193`, `:222` |
| 5 | crédito de compra só no não cumulativo: usa o valor da nota; nota sem o valor é derivada pela razão das duas alíquotas | outros créditos: base informada × alíquota, por inciso | títulos de compra + tabela · data da nota | "Lei 10.833/2003 art. 3º I e II, § 1º I" `:114`; "art. 3º {inciso}" `:251` | [OBS] `pisCofinsCalc.ts:228-254`; `pisCofinsParams.ts:87-107` |
| 6 | saldo credor anterior: lido do mês anterior confirmado, ou informado no primeiro mês; retenções abatem o a pagar e o excedente vai para linha própria | mês anterior confirmado + valor informado → 400; sem mês anterior no ano → 409 | apuração confirmada / informado | "Lei 10.833/2003 art. 3º § 4º" `:116`; "IN RFB 2.121/2022 art. 120" `:117` | [OBS] `PisCofinsAssessmentService.ts:105-131`, `:374-380`; `pisCofinsCalc.ts:264-279` |
| 7 | em 2026 grava a linha `PREMISSA_CBS_IBS_2026` com valor 0 | **`ano === 2026` no código** | fixo | "LC 214/2025 art. 348 § 1º" `:126` | [OBS] `pisCofinsCalc.ts:280-289` |
| 8 | arredondamento pelo `arred` de REG-03.6 | — | — | "F-TA-2 a / ADR D8" `:19` | [OBS] `pisCofinsCalc.ts:19` |

- Vencimento de PIS/COFINS: **não localizado** (a linha a pagar leva só o código de receita).

## REG-16 Monofásico por NCM e CST (classificação do item)

- **Enunciado:** o item é MONOFASICO quando o NCM de 8 dígitos casa um prefixo da tabela (primeira regra da ordem; `exceto` exato);
  fora da tabela, o CST decide: CST 04 → TRIBUTADO com alerta; CST da lista sem crédito → MONOFASICO; CST 02 → TRIBUTADO com alerta;
  o resto → UNKNOWN [OBS] `M/pisCofinsMonofasicoNcm.ts:56-118`.
- **Vigência:** tabelas `PIS_COFINS_MONOFASICO_NCM` e `CST_PIS_COFINS`, pela data da emissão. **Entradas:** NCM e CST do item.
- **Fonte normativa:** `fonte` por linha; o teste exige o texto "IN RFB 2.121/2022 art. 452 (Sijut, visão vigente, lida em …)"
  [OBS] `M/__tests__/pisCofinsMonofasicoNcm.test.ts:18`; comentário cita "TRIAGEM-RESPOSTA-CONTADOR-2026-09-23 item 8" `:51`.
- **Validador:** a triagem citada é resposta do contador registrada em documento do repositório; o documento não foi aberto nesta
  execução. **Estado:** assumida.

## REG-17 IBS/CBS: apuração mensal

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | só regime regular e ano ≥ 2027 | SIMPLES/MEI → 400; **`ano < 2027` → 400 (literal)** | "LC 214/2025 art. 41 § 1º" `Sv/IbsCbsAssessmentService.ts:73` | [OBS] `IbsCbsAssessmentService.ts:432-438` |
| 2 | débito = Σ `vIbsCents`/`vCbsCents` dos documentos autorizados do mês (`dCompet`) | a conferência base × alíquota só gera aviso e **nunca roda com base**: o serviço passa `baseCents` nulo | "LC 214/2025 art. 60 § 1º" `M/ibsCbsCompetencia.ts:136` | [OBS] `ibsCbsCompetencia.ts:86-100`, `:164-199`; `IbsCbsAssessmentService.ts:396-403` |
| 3 | venda liquidada sem documento autorizado → aviso, sem débito | — | "F-IBS-3 (a)" `:204` | [OBS] `ibsCbsCompetencia.ts:203-205` |
| 4 | crédito: só o apropriado no mês; só a partir de **`2027-01-01` (literal)**; lista de uso e consumo por prefixo de NCM | sem lista publicada → aviso, nada excluído | "LC 214/2025 art. 47" `:239`; "LC 214 art. 57" `M/ibsCbsCredito.ts:7` | [OBS ✔] `ibsCbsCredito.ts:15`; [OBS] `:36-43`, `:86-101`; `ibsCbsCompetencia.ts:246-265` |
| 5 | alíquotas da tabela `IBS_CBS`; a prévia aceita a taxa provisória da CBS, a confirmação não | sem linha → 400; CBS de 2027 em diante sem linha → mensagem "não publicada" | "LC 214 arts. 343, 344, 346, 347, 349 I" `M/ibsCbsParams.ts:4-6`; "sem fonte oficial" `M/ibsCbsAntecipacao.ts:213` | [OBS ✔] `ibsCbsParams.ts:55`; [OBS] `:27-59` |
| 6 | antecipação do pacote pré-pago: parcela × alíquota da data; acerto no consumo (deduz o antecipado; diferença vira débito ou pagamento indevido), FIFO por cliente e pacote | alíquota cheia, sem a redução de saúde → aviso | "LC 214 art. 10 § 4º; Dec. 12.955 art. 11 § 5º II e § 6º" `ibsCbsAntecipacao.ts:88-89`; "dono 21/10 e 22/10" `:147` | [OBS] `ibsCbsAntecipacao.ts:95-211` |
| 7 | saldo = débitos − créditos; o split entra na memória e só é subtraído no resumo | — | "LC 214/2025 art. 45" `:235`; "Dec. 12.955/2026 arts. 26 III, 27 § 1º e 44 § 3º" `:65` | [OBS] `ibsCbsCompetencia.ts:222-234`; `L/ibsCbsApuracao.ts:84-96` |
| 8 | vencimento = último dia útil do mês seguinte (fim de semana, feriado nacional, estadual e municipal), calculado no resumo | sem `codMun` → só feriados nacionais + aviso; IBS sem linha → nulo + aviso; fica fora do `parametrosSha256` | "Dec. 12.955/2026 art. 45" `ibsCbsApuracao.ts:68` | [OBS] `ibsCbsApuracao.ts:72-105`; `ibsCbsParams.ts:66-80` |
| 9 | arredondamento meia unidade para cima com `+5000n` ÷ 10000, escrito igual em dois arquivos | — | — | [OBS] `ibsCbsCompetencia.ts:155` × `ibsCbsAntecipacao.ts:92` |

## REG-18 IBS/CBS no documento fiscal (CST, cClassTrib, grupo, indicador de operação)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | CST e cClassTrib validados contra tabela estática no código, com vigência `dIniVig`/`dFimVig` por linha | subgrupo sem dado → faltante | "IT 2025.002 v.1.70" `M/ibsCbsTabelas.ts:3-7`; "decisão do dono, 27/10" | [OBS ✔: linhas da tabela `:73-107`] ; [OBS] `M/nfeIbsCbsMontagem.ts:53-89` |
| 2 | vBC = vProd − vDesc − vPIS − vCOFINS − vICMS; valor = `floor((vBC × p + 500000) ÷ 1000000)` em `Number` | CRT 3 recusado | "UB16-10" `:92` | [OBS] `nfeIbsCbsMontagem.ts:96-136` |
| 3 | em 2026 a alíquota municipal vale 0 sem linha; de 2027 em diante, sem linha → 400 | — | "LC 214 art. 343; UB37-10" `:31-32` | [OBS] `nfeIbsCbsMontagem.ts:35-44` |
| 4 | indicador de operação por lista estática; padrão `030101` | — | "NFSe-ANEXO-C-INDOP-IBS-CBS-v1.01.xlsx" `M/indOp.ts:4`; **registro:** kit do D1f, "indOp 030101 … verificado" (`:44`), gate fechado pelo dono em 02/11 | [OBS] `indOp.ts:15-44` |
| 5 | no cadastro do serviço, os 3 primeiros dígitos do cClassTrib têm de ser o CST do perfil | — | "RN E0959" `Sv/ServiceFiscalProfileService.ts:81` | [OBS] `ServiceFiscalProfileService.ts:78-93` |

## LIN-04 Apurações de PIS/COFINS (`TaxAssessment`) e de IBS/CBS (`ConsumptionTaxAssessment`)

- **Origem:** PIS/COFINS: razão (receita), títulos de compra, ajustes e retenções informados, tabelas. IBS/CBS: `vIbsCents` e
  `vCbsCents` dos documentos, créditos apropriados dos títulos, pacotes, recibos de split, tabelas.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| PIS/COFINS: calcular, confirmar com CAS, derrubar posteriores | REG-15; SM-31 | `PisCofinsAssessmentService.ts:193-418` | [OBS] |
| IBS/CBS: calcular, confirmar com CAS e ordem dos meses | REG-17; SM-32 | `IbsCbsAssessmentService.ts:194-266`, `:379-419` | [OBS] |
| IBS/CBS: provisão (receita, a recolher líquido, a recuperar) | REG-17 | `:306-354` | [OBS] |

- **Recálculo:** parâmetro muda → PIS/COFINS recalcula e reconfirma; IBS/CBS só recebe aviso (REG-02). **IBS/CBS: documento
  autorizado ou cancelado depois da confirmação: nenhum gatilho localizado** [OBS: "não localizado" da coleta, que leu o serviço
  inteiro]. PIS/COFINS em período fechado: não localizado. IBS/CBS em período fechado: a confirmação fica e a provisão pendente
  (comentário, `IbsCbsAssessmentService.ts:6`).
- **Registro:** `parametrosIds` e `parametrosSha256` nas duas [OBS] `PisCofinsAssessmentService.ts:276-277`;
  `IbsCbsAssessmentService.ts:235-236`. No IBS/CBS a base de cada documento **não é guardada**: o débito não se refaz de
  base × alíquota (REG-17.2).

---

# Parte E: retenções na fonte, EFD-Reinf e ISS

Para REG-19 a REG-22: **Cenários de referência:** nenhum. Não foram localizados testes de retenção ou de Reinf que declarem
esperado de origem externa; os de ISS dizem "aritmética sobre Res. CGSN 140 … o oráculo (PGDAS-D) é gate humano" [OBS]
`M/__tests__/issBeneficio.test.ts:3-4`. **Validador:** nenhum, salvo REG-22.1. **Estado:** assumida.

## REG-19 Retenção na fonte: quando retém e quanto

| k | O que o código faz | Condições e exceções | Origem do valor · vigência | Fonte citada | Evidência |
|---|---|---|---|---|---|
| 1 | usa o perfil de retenção vigente na data do fato gerador | mais de um → 400; sem perfil → nenhuma linha (PJ: aviso); beneficiário no exterior → 400 | cadastro | "ADR D5" `WC:151` | [OBS] `WS:127-137`; `WC:171-178`; INV-31 |
| 2 | IRRF de pessoa física: base = rendimento do mês − max(deduções, desconto simplificado); imposto por faixa, menos a redução, menos o já retido no mês (acumula por CPF) | dispensa se ≤ mínimo; deduções vêm do usuário | tabela `IRRF_PF_MENSAL`, `RETENCAO MINIMO` · data | "Lei 9.250 arts. 3º-A e 4º"; "Lei 11.482 art. 1º XII" `WC:144`; "RIR/2018 art. 785" `WC:108-110` | [OBS] `WC:111-132`; `M/retencaoParams.ts:186-206`; `WS:149-170` |
| 3 | IRRF de pessoa jurídica: alíquota por natureza | optante do Simples/MEI com declaração → 0; sem declaração → aviso e retém; dispensa por mínimo do regime | tabela `RETENCAO IRRF` · data | "RIR/2018 arts. 714, 716, 718" `WC:234` | [OBS] `WC:232-245` |
| 4 | INSS: alíquota por CPRB ou cessão de mão de obra, no reconhecimento | sem linha → 400 | tabela `RETENCAO INSS` + perfil | "Lei 8.212 art. 31" `retencaoParams.ts:37-38` | [OBS] `WC:190-195` |
| 5 | ISS retido: base = bruto, alíquota = a do perfil | alíquota nula → 400; sem código de receita | cadastro · fixo no perfil | "LC 116/2003 art. 6º + lei municipal" `WC:198` | [OBS] `WC:196-199` |
| 6 | CSRF só na liquidação, por tributo (CSLL, COFINS, PIS); cooperativa só CSLL; linha ausente → pula; total ≤ mínimo → todas zeradas | pagador ou beneficiário optante → não retém | tabela `RETENCAO CSRF` · data | "Lei 10.833 art. 30 § 2º; art. 32 III"; "Lei 10.833 art. 30; LC 214 art. 509" `WC:154-156` | [OBS] `WC:204-214` |
| 7 | bruto da parcela: o maior valor com CSRF acima do mínimo que fecha o pago | nenhum fecha → 409 | — | "Dono 24/10 e 25/10" `WC:258-272` | [OBS] `WC:262-310` |
| 8 | retenção = bruto × bp, meia unidade para cima ao centavo (`divHalfUp`); sobrescrita do usuário só para menos | para mais → 400 | — | "ADR D5" | [OBS] `retencaoParams.ts:151-153`; `WS:210-221` |

## REG-20 Código de receita, título de imposto, vencimento e DARF mínimo

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | código de receita pela natureza do rendimento em `RETENCAO_CODIGO`; CSLL/COFINS/PIS agregados enquanto houver linha `CSRF/COFINS` vigente | sem linha PUBLISHED → código nulo + aviso, sem bloquear; código nulo → sem título | "Lei 10.833 art. 30, até 2026-12-31" `retencaoParams.ts:90-91` | [OBS] `retencaoParams.ts:94-127` |
| 2 | título de imposto por beneficiário de sistema (`UNIAO`, `INSS`, `MUNICIPIO:<codMun>`), código e competência; soma no título aberto sem baixa | com baixa abre título complementar | — | [OBS] `WS:333-370` |
| 3 | vencimento de IRRF/CSRF/INSS: dia 20 do mês seguinte, **recua** em sábado, domingo e feriado nacional, estadual ou municipal | — | "Lei 11.196/2005 art. 70 I 'e'; Lei 10.833 art. 35; Lei 8.212 art. 31" `L/vencimentoRetencao.ts:10-15` | [OBS] `vencimentoRetencao.ts:18-28`; `WS:515-518` |
| 4 | vencimento do ISS retido: dia do perfil; sem dia → **dia 10 (literal)** + aviso | — | "lei municipal" (texto do aviso) | [OBS] `WS:519-525` |
| 5 | DARF abaixo do mínimo: o título é absorvido pela competência seguinte; só IRRF e CSRF | a leitura do mínimo está escrita igual em três pontos | "Lei 9.430 art. 68 § 1º" `WS:35`, `:386` | [OBS] `WS:373-385`, `:452-513`; `WS:374` × `:466` × `:507` |

## REG-21 EFD-Reinf: o que entra em cada evento e os prazos

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | R-4020: só IRRF/CSLL/COFINS/PIS de CNPJ, sem dispensa; agrupa por CNPJ, natureza e data | natureza sem linha vigente → 400 | "F-REINF-8 a" `L/reinf.ts:76` | [OBS] `reinf.ts:78-130` |
| 2 | R-4010: dividendo de PF tributado só se o CPF cruzou o limite no mês; JCP com código próprio | dividendo de PJ fora, com aviso | "NT 02/2026 [D04]" `reinf.ts:275`; "código 5706-02" `:317` | [OBS] `reinf.ts:364-397` |
| 3 | R-2010: só INSS sem dispensa; CPRB divergente → 400 | — | "Item 17" `reinf.ts:449` | [OBS] `reinf.ts:455-493` |
| 4 | prazo mensal: dia 15 do mês seguinte, **avança** ao primeiro dia útil, **só feriado nacional**; prazo trimestral para R-4010 só de isenção | — | "IN RFB 2.043/2021 art. 6º e § 2º", "§ 3º" `L/prazoReinf.ts:9`, `:20-21` | [OBS] `prazoReinf.ts:14-47`; `Sv/ReinfService.ts:122`, `:308` |
| 5 | totais por código somados em dois pontos | iguais, segundo a coleta | — | [OBS] `reinf.ts:151-152` × `:536-540` |

## REG-22 ISS do prestador

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | alíquota do ISS vem do cadastro (`issAliquotaBp`); máxima e mínima pela tabela `ISS_LIMITE`; item da lista de serviços pela tabela `LC116_SERVICO` | sem linha → erro; cache síncrono lido com a data de hoje | "não é permitido alíquota superior a 5%"; "200 de 2025 a 2028 … 180/160/140/120 de 2029 a 2032" `M/issLimite.ts:6-7`, `:22-23`; **registro:** kit do D1f, "Alíquota do ISS … verificado", "Item da LC 116 … verificado" (`:41-42`) | [OBS] `issLimite.ts:9-31`; `M/lc116ListaNacional.ts:34-46` |
| 2 | transição: fator 0 antes de **`2029-01-01`**, da tabela de 2029 a 2032, erro a partir de **`2033-01-01`** (datas no código); alíquota = `floor((aliq × (10000 − fator) + 5000) ÷ 10000)` | não vale no Simples | "LC 116 art. 8º-B I–IV; LC 214 art. 508, 543 IV" `M/issTransicao.ts:5-9` | [OBS] `issTransicao.ts:26-48`; `FDE:1446` |
| 3 | competência pelo `dCompet`; retido e próprio separados; município de incidência pela lista (local do estabelecimento × local da prestação) | — | "LC 116 art. 3º" `M/issCompetencia.ts:95` | [OBS] `issCompetencia.ts:55-101` |
| 4 | carga de IBS/CBS do serviço de saúde: soma das alíquotas × (1 − redução), com `Math.round`; redução só com finalidade diferente de ESTETICA | antes de 2027 → nulo + aviso | "LC 214 art. 130 e Anexo III" `M/servicoFiscalAvaliacao.ts:25`, `:154` | [OBS] `servicoFiscalAvaliacao.ts:145-171` |

## LIN-05 `TaxWithholding`, título de imposto e lote da Reinf

- **Origem:** bruto do título ou da baixa; perfil de retenção vigente; regime da empresa; tabelas `RETENCAO*`, `IRRF_PF_MENSAL`.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| planejar e calcular | REG-19 | `WS.planejar` `:113`; `WC.calcularRetencoes` `:161` | [OBS] |
| aplicar sobrescrita e gravar a linha e a baixa | REG-19.8; SM-14; INV-23 | `WS:210-302` | [OBS] |
| criar ou somar o título de imposto | REG-20 | `WS:333-415` | [OBS] |
| montar os eventos da Reinf | REG-21 | `ReinfService.gerar` `:111-200` → `L/reinf.ts` | [OBS] |

- **Dependentes:** título de imposto (AP), relatório de retenções, lote da Reinf (SM-13), deduções do IRPJ/CSLL (informadas à mão).
- **Recálculo:** estorno desfaz por CAS e cancela o título zerado; título pago bloqueia [OBS] `WS:544-588`. Perfil de retenção
  alterado: a linha não é refeita [OBS: da coleta]. Parâmetro muda: fora do alcance do job (REG-02). Lote já enviado: trecho não lido.
- **Registro:** `aliquotaBp`, `parametrosIds`, `parametrosSha256`, `pfDetalhe` [OBS] `WS:293-302`; `sha256` do evento e do lote
  [OBS] `ReinfService.ts:155-186`. O perfil de retenção não tem versão; a linha copia `natRend` e `naturezaServico`.

---

# Parte F: tributos e códigos no documento fiscal

Para REG-23 a REG-25: **Cenários de referência:** nenhum de origem externa. As fixtures de NF-e são sintéticas e um teste falha
quando forem trocadas por NF-e real [OBS] `L/__tests__/nfe-fixture-provenance.test.ts:6-8` (gate E9); o custo de compra tem
"números esperados calculados à mão" [OBS] `L/__tests__/nfeCost.test.ts:13`. **Validador:** nenhum. **Estado:** assumida.
**`FDE` (1.596 linhas), `L/nfe.ts` e `L/nfse.ts` foram lidos só em trechos.**

## REG-23 NF-e e NFC-e emitidas

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | CRT pelo regime: SIMPLES → 1; PRESUMIDO/REAL → 3 | outro → erro | — | [OBS] `M/nfePrecondicoes.ts:10-14` |
| 2 | CFOP da NFC-e restrito a lista literal de 8 códigos; exige CSOSN (CRT 1) ou CST de ICMS (CRT 3) | — | "I08-150, rej. 725" `:46` | [OBS] `nfePrecondicoes.ts:17`, `:31-52` |
| 3 | ICMS no CRT 1: CSOSN 500 → grupo próprio; os demais → grupo 102, sem valor de ICMS | — | "N10d / N10g" `M/nfeMontagem.ts:156` | [OBS] `nfeMontagem.ts:157-160` |
| 4 | PIS/COFINS no CRT 1: CST 04 a 09 → não tributado; 49 a 99 → "outros" com base, alíquota e valor zero; 01 e 02 → faltante | — | "decisão do dono, 26/10"; **"A prática não teve base legal conferida — pendente do contador"** | [OBS ✔] `nfeMontagem.ts:162-173` |
| 5 | meio de pagamento por mapa literal (dinheiro 01, crédito 03, débito 04, Pix 17); saldo de pacote recusado | — | "YA02" `:43` | [OBS] `nfeMontagem.ts:43-51`; SOT-15 |
| 6 | valor dos itens = crédito da conta de revenda no lançamento da venda, rateado por linha (peso = quantidade × preço), resíduo na última; vNF = Σ vProd; demais totais `'0.00'` | sem frete, desconto, IPI e ST | "W16-10" `:207-208` | [OBS] `FDE:1142-1143`; `SA/dfe/splitCents.ts:8-20`; `nfeMontagem.ts:249`, `:291-296` |
| 7 | NFC-e: valor igual ou acima do limite vedado → recusa; sem documento do cliente acima do limite de identificação → recusa | tabela `NFCE_LIMITE` por UF com reserva nacional, **lida com a data de hoje** | "Aj. SINIEF 19/16 cl. 4ª VII 'a' e § 4º" `:62` | [OBS] `nfeMontagem.ts:70`, `:102-130`; `FDE:1148-1152` |
| 8 | literais de identificação (consumidor final, presencial, operação interna, saída, finalidade normal, sem frete) | — | "B21" `:265` | [OBS] `nfeMontagem.ts:255-299` |

## REG-24 NFS-e emitida

- **Enunciado:** vServ = crédito da conta de serviço no lançamento da venda + desconto incondicional, rateado por item; alíquota:
  no Simples (regime de apuração 1, sem retenção) não informa; no regime normal aplica o fator de transição do ISS (REG-22.2)
  [OBS] `FDE:947-973`, `:1432-1446`.
- **Vigência:** fator pela `dCompet`. **Entradas:** razão, itens da venda, `ServiceFiscalProfile`, `FiscalProfile`.
- **Fonte normativa:** "E0625/E0631", "E0621/E0628" `FDE:1432-1433`; "F-EF-16 a" `FDE:276`.

## REG-25 NF-e de compra: custo, crédito e destino do item

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | custo bruto = vProd − vDesc + vFrete + vSeg + vOutro + vIPI + vST (ICMS não é subtraído aqui) | — | "RIR/2018 art. 301 §1º/§3º" `L/nfeCost.ts:7` | [OBS] `nfeCost.ts:90-92` |
| 2 | crédito de ICMS só com regime contribuinte e destino diferente de insumo de serviço; ST nunca | — | "F-X6-2 a" `:153` | [OBS] `nfeCost.ts:31`, `:155` |
| 3 | crédito de PIS/COFINS só no não cumulativo: base = itens + rateio de cabeçalho − ICMS, × alíquota vigente na emissão | fornecedor do Simples sem flag → 0; monofásico ou UNKNOWN → sem crédito (REG-16) | "Lei 10.637 art. 2º/3º; Lei 10.833 art. 2º/3º" `:9-10` | [OBS] `nfeCost.ts:142-178` |
| 4 | destino do item (imobilizado, revenda, insumo) pelo mapeamento do operador e pelo padrão do produto; **o CFOP não roteia** | sem definição → revenda + aviso | "F-ID-2 a"; "EMENDA 29/09 item 23" `M/itemDestination.ts:3`, `:35` | [OBS] `itemDestination.ts:75-98` |
| 5 | custo total = custo bruto + IBS/CBS não creditável; ≤ 0 ou acima do teto → recusa; aviso se difere do total da nota | — | "IBS-CBS-2027 PR-3 itens 14–15" `Sv/NfeImportService.ts:127` | [OBS] `NfeImportService.ts:137-151` |
| 6 | rateio de centavos em duas formas: `Math.round` com resíduo na última (emissão) × divisão inteira com resíduo na última (compra) | a soma fecha nas duas | — | [OBS] `splitCents.ts:16` × `nfeCost.ts:95-108` |

## LIN-06 Valores do documento emitido (`vProd`, `vNF`, `vServ`, `vIss`) e custo de entrada da compra

- **Origem:** emissão: crédito das contas de receita no lançamento `sale.finalized`, itens da venda, perfis fiscais, `NFCE_LIMITE`,
  `ISS_TRANSICAO`. Compra: totais e itens do XML, regime do fornecedor, destinos, fotografia das tabelas.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| somar o crédito do razão e ratear por item | REG-23.6, REG-24 | `FDE:947-973`, `:1142-1143` | [OBS] |
| montar e numerar a NF-e | REG-23 | `nfeMontagem.ts:211-322` | [OBS] |
| compra: custo bruto → créditos → alocação | REG-25 | `nfeCost.ts:90-178`; `NfeImportService.ts:137-152` | [OBS] |

- **Dependentes:** débito de IBS/CBS (LIN-04) e ISS por competência (REG-22.3) leem o documento; estoque e título de compra leem o custo.
- **Recálculo:** venda ou cadastro fiscal alterado depois da emissão: **não localizado** (leitura parcial do `FDE`).
- **Registro:** o XML guarda os valores; **não foi localizado** campo com o id do parâmetro (`NFCE_LIMITE`, `ISS_TRANSICAO`) nem
  fotografia do cadastro fiscal usado, e nem campo no título de compra com a versão das tabelas da importação [INF: ausência em
  leitura parcial; pode existir fora dos trechos lidos].

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, pelo que o
diff tocaria. Status inicial de todos: **aberto**. Nenhum achado afirma que uma regra diverge da norma: isso está em Questões abertas.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-02.2 | dependente que não recalcula | o comentário de `familiasDaLinha` diz que as tabelas fora do alcance "não entram em nenhuma apuração confirmada"; `SimplesApuracao`, `TaxWithholding`, distribuição de lucros e JCP gravam valor calculado com essas tabelas | [OBS ✔] `TaxAssessmentRecalcService.ts:36-37`, `:51-52`; consumidores [OBS] REG-02 | AX/DX: quem lê o comentário conclui que publicar uma faixa do Simples não deixa nada desatualizado | Representação | D1: só comentário | 2 | 3 | 1 | 6.00 | o comentário passa a listar os valores gravados que ficam fora do job | aberto |
| F-03.2 | regra sem fonte | o arredondamento da apuração é meia unidade para cima **por linha**; o próprio código registra "fonte primária de arredondamento não encontrada (P-4)" | [OBS ✔] `params:170-173` | UX: centavo diferente do validador oficial não tem regra para decidir quem está certo | Produto | D1: nenhuma mudança de código | 2 | 2 | 1 | 4.00 | nenhuma no código; levar a Q-04 ao validador | aberto |
| F-23.2 | regra sem fonte | PIS/COFINS da NF-e no CRT 1 segue prática que o código declara "sem base legal conferida — pendente do contador" | [OBS ✔] `nfeMontagem.ts:163-165` | UX: documento emitido com grupo de PIS/COFINS escolhido por prática | Produto | D1 | 2 | 2 | 1 | 4.00 | nenhuma no código; Q-06 | aberto |
| F-02.1 | dependente que não recalcula | publicar ou revogar linha de `SIMPLES_*`, `RETENCAO*`, `IRRF_*`, `TJLP`, `SALARIO_MINIMO` ou das tabelas de NCM não recalcula nem avisa os valores já gravados; no IBS/CBS só avisa | [OBS ✔] `TaxAssessmentRecalcService.ts:39-54`; schema:3563-3565; consumidores [OBS] | UX: DAS, retenção ou IRRF de distribuição gravados com parâmetro retroativamente trocado ficam como estão, sem aviso | Correção | D3: aviso novo e visível (recalcular muda resultado: **exige validador e cenário de referência externo**) | 3 | 3 | 3 | 3.00 | depois de Q-03: gravar aviso nos valores cujo `parametrosSha256` não bate com o vigente | aberto |
| F-03.1 | regra sem cenário de referência | IRPJ/CSLL (REG-03 a 07): nenhum caso com esperado externo; nenhum validador; os testes declaram que provam só a aritmética | [OBS ✔] `params:7-8`; `docs/plano/gates/H1.md:6` | AX: não há como dizer se o número está certo sem o PVA | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende dos gates H1 e H1b | aberto |
| F-09.1 | regra sem cenário de referência | Simples e MEI (REG-08 a 14): idem; o oráculo declarado é o DAS do portal | [OBS] `simplesCalc.test.ts:3-4` | AX: idem | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende do gate humano X14-DAS | aberto |
| F-15.1 | regra sem cenário de referência | PIS/COFINS e IBS/CBS (REG-15 a 18): idem; "oráculo = contador, P-5" | [OBS] `pisCofinsCalc.test.ts:4` | AX: idem | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código | aberto |
| F-19.1 | regra sem cenário de referência | retenções, Reinf e ISS (REG-19 a 22): nenhum teste com esperado externo localizado | busca da coleta sem resultado | AX: idem | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código | aberto |
| F-23.1 | regra sem cenário de referência | documento fiscal (REG-23 a 25): fixtures sintéticas; esperado calculado à mão | [OBS] `nfe-fixture-provenance.test.ts:6-8` | AX: idem | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende do gate E9 | aberto |
| F-01.1 | regra sem validador | o parâmetro legal exige `fonte`, mas não tem campo de quem validou; publicar exige só o papel de administrador de plataforma | [OBS] schema:3643, :3651-3653; `LegalParameterDto.ts:20-26` | AX: "quem conferiu esta alíquota?" não tem resposta no dado | Produto | D4: campo novo no schema (zona proibida) | 3 | 2 | 3 | 2.00 | Q-01 | aberto |
| F-01.3 | regra sem vigência | a data que escolhe a linha vigente é decidida em cada consumidor (fim do período, 1º de janeiro, 1º do mês, fato gerador, emissão, **hoje**) e não está escrita em lugar único | REG-01, item Vigência [OBS] | DX/AX: tabela nova nasce sem regra de qual data usar | Representação | D1: comentário ou tabela no model | 2 | 2 | 2 | 2.00 | JSDoc em `legalParameter.ts` com a data de referência por tabela, como está hoje | aberto |
| F-01.4 | regra sem vigência | datas e anos de corte como condicional no código: `2027-01` (`sCalc:185` ✔), `2027-01-01` (`segregacaoNcm.ts:19`; `ibsCbsCredito.ts:15` ✔; `ibsCbsParams.ts:55` ✔), `2026-04-01` (`calc:151` ✔), `ano === 2026` (`pisCofinsCalc.ts:280`), `ano < 2027` (`IbsCbsAssessmentService.ts:432-438`), `2029-01-01` e `2033-01-01` (`issTransicao.ts:26-37`), 2033 (`sCalc:389`), 2026 (`SimplesDeclaracaoService.ts:33`), 2025 (`simplesCaixa.ts:70`) | [OBS ✔] nos marcados; demais [OBS] | DX/AX: não há lista das datas em que o cálculo muda | Representação | D1: constante nomeada onde é literal solto + lista única; nenhum valor muda | 2 | 2 | 2 | 2.00 | cada corte vira constante nomeada com a fonte ao lado, e um índice das datas de corte | aberto |
| F-04.1 | mesma regra aplicada de formas diferentes | presunção de serviço e hospitalar escrita no cálculo trimestral e na estimativa mensal | [OBS] `calc:399`, `:407-408` × `anual:195`, `:232-233` | DX: mudar a presunção exige lembrar dos dois | Representação | D2: função interna, mesmo resultado | 2 | 2 | 2 | 2.00 | uma função de presunções usada pelos dois modos | aberto |
| F-19.2 | mesma regra aplicada de formas diferentes | arredondamento de percentual escrito de pelo menos 8 formas: `arred` (`params:175`), o do Simples (`sCalc:167`), `divHalfUp` (`retencaoParams.ts:151`), `+5000n` (IBS/CBS), `floor(+5000)` (`issTransicao.ts:47`), `Math.round` (`servicoFiscalAvaliacao.ts:168`; `splitCents.ts:16`), `Math.floor` em `Number` (`nfeIbsCbsMontagem.ts:106`), divisão inteira sem arredondar (`issBeneficio.ts:46`; `nfeCost.ts:95-108`) | [OBS ✔] `params:175-184`; demais [OBS] | AX: "qual arredondamento vale aqui?" exige ler cada arquivo | Representação | D1: só documentação | 2 | 2 | 2 | 2.00 | tabela em comentário: cálculo → função de arredondamento → motivo. Unificar as que diferem é Q-05 | aberto |
| F-L01.1 | dependente que não recalcula | IRPJ/CSLL confirmados não são avisados quando o razão do período ou o e-Lalur muda depois | [INF] leitura integral de `TAS` pela coleta, sem gatilho | UX: apuração confirmada sobre razão que já mudou | Produto | D3 | 2 | 2 | 2 | 2.00 | Q-03 | aberto |
| F-17.2 | dependente que não recalcula | IBS/CBS confirmado não é avisado quando um documento do mês é autorizado ou cancelado depois | [OBS] coleta: não localizado | UX: idem | Produto | D3 | 2 | 2 | 2 | 2.00 | Q-03 | aberto |
| F-01.2 | mesma regra aplicada de formas diferentes | escolha da linha vigente reescrita na apuração de IRPJ/CSLL | [OBS ✔] `params:133-147` × [OBS] `legalParameter.ts:132-146` | DX | Representação | D1 | 1 | 2 | 1 | 2.00 | a apuração usa a função do model (comparar os corpos antes) | aberto |
| F-03.3 | resultado sem registro da regra usada | `tabelaVersao` grava constante que não acompanha as linhas; o comentário diz que ela vale "até o PR-4 trocar por ids + hash", e os ids e o hash já são gravados | [OBS ✔] `params:13-17`; `TAS:526-528` | AX: dois registros de versão, um deles parado | Representação | D1: só comentário (o literal gravado é zona proibida) | 1 | 2 | 1 | 2.00 | comentário diz que a referência é `parametrosIds`/`parametrosSha256` | aberto |
| F-07.1 | mesma regra aplicada de formas diferentes | "fim do período" em três escritas e "meses em atividade" em duas | [OBS] REG-07.5 | DX | Representação | D1 | 1 | 2 | 1 | 2.00 | uma função para cada, em `M/` | aberto |
| F-17.3 | mesma regra aplicada de formas diferentes | arredondamento `+5000n ÷ 10000` idêntico em dois arquivos | [OBS] `ibsCbsCompetencia.ts:155` × `ibsCbsAntecipacao.ts:92` | DX | Representação | D1 | 1 | 2 | 1 | 2.00 | uma definição, importada pela outra | aberto |
| F-01.5 | regra sem vigência | números com efeito fiscal fixos no código, fora da tabela: 28/100 e 1/100 (`sCalc:254-255` ✔), R$ 1,00 (`sCalc:248` ✔), `'2.0000'` (`SAS:1236` ✔), dia 10 (`WS:519-525`), `120000n` (`M/fixedAssetLimits.ts:10`), `GRANDE_PORTE_*` (`Sv/CompanyFiscalProfileService.ts:35-36`), lista de CFOP da NFC-e (`nfePrecondicoes.ts:17`), listas de tributos da segregação (`sCalc:115-120`) | [OBS ✔] nos marcados; demais [OBS] | AX: parte dos números da lei está na tabela e parte no código | Produto | D4: virar linha de tabela é dado novo | 2 | 2 | 3 | 1.33 | Q-02 | aberto |
| F-08.1 | resultado sem registro da regra usada | a marca de exclusão por NCM é gravada na venda sem a versão da tabela e não é refeita se o NCM ou a tabela mudam | [OBS] `ReceitaFiscalService.ts:142`, `:156-165` | UX: receita antiga segregada pela tabela da época, sem como saber qual | Produto | D4: campo novo | 2 | 2 | 3 | 1.33 | Q-03 | aberto |
| F-17.1 | valor sem linhagem reconstruível | o débito de IBS/CBS é a soma dos valores dos documentos; a base não é guardada e a conferência base × alíquota nunca roda | [OBS] `IbsCbsAssessmentService.ts:403`; `ibsCbsCompetencia.ts:181-199` | AX: o débito não se refaz a partir de base e alíquota | Produto | D4: campo novo | 2 | 2 | 3 | 1.33 | Q-03 | aberto |
| F-09.2 | mesma regra aplicada de formas diferentes | aritmética de mês escrita três vezes | [OBS] REG-09.8 | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | uma função em `M/` | aberto |
| F-12.1 | mesma regra aplicada de formas diferentes | fim do mês como data real e como `AAAA-MM-31` | [OBS] REG-12.5 | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | comentário dizendo que `-31` é limite de comparação de texto | aberto |
| F-20.1 | mesma regra aplicada de formas diferentes | leitura do mínimo de DARF igual em três pontos | [OBS] `WS:374` × `:466` × `:507` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | uma função privada | aberto |
| F-21.1 | mesma regra aplicada de formas diferentes | totais por código da Reinf somados em dois pontos | [OBS] `reinf.ts:151-152` × `:536-540` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | o primeiro chama o segundo | aberto |
| F-25.1 | mesma regra aplicada de formas diferentes | rateio de centavos com `Math.round` na emissão e divisão inteira na compra | [OBS] REG-25.6 | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: a soma fecha nas duas e unificar muda o centavo por linha | aberto |
| F-L06.1 | resultado sem registro da regra usada | documento emitido e título de compra sem o id do parâmetro nem fotografia do cadastro fiscal usado | [INF] ausência em leitura parcial (LIN-06) | AX | Produto | D4 | 1 | 2 | 3 | 0.67 | conferir primeiro (Q-07) | aberto |
| F-L05.1 | dependente que não recalcula | linha de retenção não é refeita quando o perfil de retenção muda; o perfil não tem versão | [OBS] coleta (LIN-05) | AX | Produto | D3 | 1 | 2 | 3 | 0.67 | Q-03 | aberto |

Total: **30 achados**: 1 de Correção, 15 de Produto e 14 de Representação. **25 fichas de regra e 6 fichas de linhagem.**
Estado das 25 fichas de regra: **0 validadas, 25 assumidas**. Três sub-regras têm registro parcial de conferência (kit do D1/D1f,
gates fechados pelo dono): REG-09.1 (data do Simples), REG-18.4 (indOp padrão) e REG-22.1 (alíquota do ISS e item da lista).

---

# Fechamento

## 1. Cobertura

**Varrido** (pela coleta; a sessão principal reabriu só as linhas com ✔):
- `server/src/features/legalParameters/**` (inteiro) e `Sv/TaxAssessmentRecalcService.ts`.
- IRPJ/CSLL: `M/taxAssessment*.ts`, `M/presumidoTeto.ts`, `M/presuncaoHospitalar.ts`, `M/janelaApuracao.ts`, `TAS`,
  `Sv/TaxAssessmentPeriodosService.ts`, `Sv/PresumidoTetoService.ts`.
- Simples e MEI: `M/simples*.ts`, `M/meiAnexoXi.ts`, `M/segregacaoNcm.ts`, `SAS`, `Sv/SimplesDeclaracaoService.ts`,
  `SimplesEntradasService.ts`, `SimplesRegistroCaixaService.ts`, `ReceitaFiscalService.ts`, `ReceitaFiscalRecebimentoService.ts`,
  `receitaBrutaPorAtividade.ts`.
- PIS/COFINS e IBS/CBS: `M/pisCofins*.ts`, `M/ibsCbs*.ts` (`ibsCbsTabelas.ts` sem as linhas 141-254), `M/nfeIbsCbsMontagem.ts`,
  `M/indOp.ts`, os dois serviços de apuração, `L/ibsCbsApuracao.ts`.
- Retenções e ISS: `M/withholding*.ts`, `M/retencaoParams.ts`, `M/reinfLote.ts`, `WS`, `Sv/WithholdingProfileService.ts`,
  `L/vencimentoRetencao.ts`, `L/prazoReinf.ts`, `M/iss*.ts`, `M/servicoFiscalAvaliacao.ts`, `M/lc116ListaNacional.ts`.
- Documento fiscal: `M/nfeMontagem.ts`, `M/nfePrecondicoes.ts`, `M/itemDestination.ts`, `SA/dfe/splitCents.ts`, `L/nfeCost.ts`.
- `schema`: só os models `LegalParameter`, `LegalParameterRecalcJob`, `TaxAssessment`, `ConsumptionTaxAssessment`,
  `SimplesApuracao`, `ReceitaFiscal*`, `TaxWithholding`, `WithholdingProfile`.

**Não varrido. É a maior parte das prioridades 4, 5 e 6 do pedido; o orçamento de contexto acabou antes:**
- **Folha e DP (`server/src/features/dp/**`): não fichado.** Coleta bruta de um leitor, **não conferida**, ficou fora do
  repositório, na pasta de notas das sessões: `REG-coleta-bruta-folha-dp.md` (66 regras listadas). O leitor relata que não há
  tabela de folha no schema e que as calculadoras não têm consumidor fora de teste; nada disso foi conferido.
- **Depreciação, imobilizado, JCP, distribuição de lucros, e-Lalur (`Sv/DepreciationService.ts`, `DepreciationRateService.ts`,
  `FixedAssetService.ts`, `InterestOnEquityService.ts`, `ProfitDistributionService.ts`, `LalurService.ts` e os models): não
  fichado.** Coleta bruta de um leitor, **não conferida**, em `REG-coleta-bruta-depreciacao-jcp-lucros.md`, na mesma pasta de
  notas (154 regras listadas). O leitor relata que `reopenParteB` não remove as linhas de sistema do Bloco F
  (`Sv/LalurService.ts:1168-1193`) e que as taxas do Anexo III são lidas pela data de hoje; nada disso foi conferido.
- **Fechamento, recálculo e obrigações: não coletado nem fichado.** `Sv/ExerciseClosingService.ts`, `PeriodService.ts`,
  `SpedGenerationService.ts` (ECD), `SpedEcfGenerationService.ts`, `SpedEcfRealGenerationService.ts`, `L/sped.ts`, `L/ecf.ts`,
  `L/ecfReal.ts`, `M/taxAssessmentEcfLinhas.ts` (lido pela coleta, não fichado), `Sv/MitExportService.ts`,
  `AccountingReportService.ts` (balancete, DRE, balanço), `StatementMappingFixture.ts`, `ReferentialMappingService.ts`,
  `ReferentialCatalogService.ts`.
- **Classificação contábil: não coletado.** `SA/fixtures/ChartOfAccountsFixture.ts` (plano de contas), `SA/sync/mappers/**` e
  `SA/sync/bridges/**` (venda → lançamento), `server/src/features/accountingBinding/**` (vínculo contábil do kit),
  `server/src/features/sectorKits/**`, `Sv/PostingService.ts`.
- **Parâmetros:** o conteúdo de `server/prisma/data/legal_parameters_*.sql` (números e fontes linha a linha) não foi lido.
- **Documento fiscal:** `FDE` lido em 4 trechos; `L/nfe.ts`, `L/nfse.ts`, `Sv/NfePreviewService.ts` só por busca;
  `Sv/NfeImportService.ts` em 2 trechos. ICMS com valor (CRT 3), `Sv/DanfeService.ts`, `NfceContingenciaService.ts` não lidos.
- **Reinf:** `Sv/ReinfService.ts` só as linhas 111-200; `L/reinf.ts` só por definições.
- Não lidos em nenhuma medida: `Sv/TaxSimulationService.ts`, `M/taxSimulation.ts`, `M/taxOptimization*.ts`,
  `Sv/CompanyFiscalProfileService.ts` (`formaEfetiva`), `M/obrigacoesPorRegime.ts`, `M/Lalur.model.ts`, `L/cnab.ts`, `L/ofx.ts`,
  estoque e CMV (`Sv/InventoryService.ts`, `SaleCogsMapper.ts`), pacotes pré-pagos, `server/src/features/fx/**`, `my-app/**` inteiro
  (cálculo fiscal feito na tela, se houver, não foi procurado), `server/src/controllers/**`, `server/src/jobs/**`.
- **Proporção de evidência:** só as linhas com ✔ foram lidas pela sessão principal. Dos achados de Score ≥ 3, estão reabertos
  F-02.2, F-03.2, F-23.2, F-02.1 (o alcance do job; os consumidores não) e F-03.1; **não reabertos:** F-09.1, F-15.1, F-19.1, F-23.1.
  Um local citado pela coleta está fora do arquivo (REG-04.2: linha 290 num arquivo de 67 linhas) e ficou marcado.
- Recomendação: rodar a descoberta G de novo, dividida por diretório: (1) `features/dp`; (2) imobilizado, JCP, lucros e e-Lalur;
  (3) fechamento, SPED e demonstrativos; (4) plano de contas, pontes de venda e `accountingBinding`.

## 2. Abaixo do piso

Contagem **parcial**, só do que a coleta viu:

| Diretório | O quê | Quantos |
|---|---|---|
| `SA/models` | exportadores de memória de cálculo (formatação): `taxAssessmentMemoExport.ts`, `ibsCbsMemoExport.ts` | 2 |
| `SA/models`, `SA/services` | limiares de alerta sem efeito no valor apurado (`LIMIAR_PROJECAO_BP`, participação > 1000 bp, `LIMIAR_ALERTA_SUBLIMITE_PCT`) | 3 |
| `SA/models` | textos e qualificações do espelho do PGDAS-D | 1 |

**Total contado: 6.** O que está abaixo do piso nos diretórios não varridos não foi contado.

## 3. As 10 ações de maior score com Classe = Representação e D ≤ D2

Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois ID. Achados com ação "nenhuma" não entram. Nenhuma muda
resultado calculado.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-02.2 | o comentário de `familiasDaLinha` lista os valores gravados que ficam fora do recálculo | 6.00 | D1 |
| 2 | F-01.3 | JSDoc com a data de referência da vigência por tabela de parâmetro | 2.00 | D1 |
| 3 | F-01.4 | datas de corte como constantes nomeadas com a fonte, e um índice delas | 2.00 | D1 |
| 4 | F-04.1 | uma função de presunções para o cálculo trimestral e a estimativa mensal | 2.00 | D2 |
| 5 | F-19.2 | tabela em comentário: cálculo → função de arredondamento → motivo | 2.00 | D1 |
| 6 | F-01.2 | a apuração de IRPJ/CSLL usa a função de vigência do model | 2.00 | D1 |
| 7 | F-03.3 | comentário de `TAX_ASSESSMENT_TABELA_VERSAO` aponta `parametrosIds`/`parametrosSha256` | 2.00 | D1 |
| 8 | F-07.1 | uma função para "fim do período" e uma para "meses em atividade" | 2.00 | D1 |
| 9 | F-17.3 | arredondamento do IBS/CBS em uma definição | 2.00 | D1 |
| 10 | F-09.2 | aritmética de mês do Simples em uma função | 1.00 | D1 |

Fora do corte, com Score 1.00: F-12.1, F-20.1 e F-21.1. F-04.1, F-01.2, F-07.1, F-17.3 e F-09.2 mexem em código de cálculo: os
testes de caracterização têm de passar sem edição, e nenhum deles tem cenário de referência externo (F-03.1, F-09.1, F-15.1).

## 4. Achados de Classe = Correção, por score

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-02.1 | valores gravados com parâmetro fora do alcance do job (Simples, retenções, IRRF de distribuição, JCP, NCM) não são recalculados nem avisados quando o parâmetro muda | gravar aviso nos valores afetados. Recalcular é mudar resultado calculado: **exige validador e cenário de referência externo** | 3.00 | D3 | Q-03 |

O efeito de F-02.1 é [INF]: a leitura mostra o alcance do job e os consumidores, não um valor desatualizado reproduzido. Nenhum
outro achado é de Correção porque esta execução não julga regra contra a norma: o que pareceu divergir está em Q-05.

## 5. Questões abertas

**Q-01: onde fica registrado quem validou um parâmetro legal? (F-01.1)**
- Alternativas: (a) campo de revisor e data no model; (b) declarar que `publishedById` + `motivo` são o registro de validação;
  (c) registro fora do sistema, em nota de gate.
- Recomendação: (a). É a única que deixa o dado responder sozinho. Custo: migração em zona proibida (D4) e definir quem pode ser
  revisor. A nota do gate Z0-a registra "aprovação registrada de parâmetro" como condição do contador.
- Bloqueado: F-01.1 e a passagem de qualquer regra de "assumida" a "validada".

**Q-02: quais números fixos no código viram linha da tabela de parâmetros? (F-01.5)**
- Alternativas: (a) todos os listados; (b) só os que o código já sabe que mudam por data; (c) nenhum, e cada um ganha comentário com fonte.
- Recomendação: (c) agora (D1), (b) depois, com o validador dizendo quais variam. Custo de (b): linha nova de dado por número.
- Bloqueado: F-01.5.

**Q-03: o que deve acontecer com um valor já gravado quando a origem ou o parâmetro muda? (F-02.1, F-L01.1, F-17.2, F-08.1, F-17.1, F-L05.1)**
- Alternativas: (a) aviso em todo valor gravado cuja origem ou parâmetro mudou, sem recalcular; (b) recalcular e reconfirmar,
  como já é no IRPJ/CSLL e no PIS/COFINS; (c) manter, e só corrigir o comentário (F-02.2).
- Recomendação: (a). Torna visível sem mudar número. Custo: uma comparação por família na leitura ou no job, e um campo de aviso
  onde não existe. (b) muda resultado calculado e pede validador.
- Bloqueado: os seis achados.

**Q-04, suspeita a validar: arredondar cada linha ou a soma? (F-03.2)**
- O código arredonda cada linha da memória [OBS ✔] `params:170-173`. O runbook do H1 registra, na conferência da ECF: "o PVA
  arredondando a soma, não cada parcela (T02 CSLL: 14.217,7216 + 877,4844 = 15.095,21)" [OBS ✔]
  `docs/accounting/RUNBOOK-H1-PVA.md:1527-1529`. Não foi conferido se o código mudou depois dessa anotação nem qual dos dois vale.
- Alternativas: (a) manter por linha; (b) arredondar a soma onde o PVA soma. Recomendação: nenhuma daqui; é do validador.
- Bloqueado: F-03.2.

**Q-05, suspeitas a validar (não são achados; nenhuma foi conferida contra a norma):**
1. proporção do ano de início escrita de duas formas e o fator de 20% de três (REG-11.3);
2. o prazo da Reinf considera só feriado nacional e avança; o vencimento da retenção considera feriado local e recua (REG-20.3 × REG-21.4);
3. `Sv/DepreciationRateService.ts:64`, `:72`, `M/lc116ListaNacional.ts:46`, `M/issLimite.ts:17` e `FDE:1149` escolhem a vigência pela **data de hoje**, não pela data do fato (REG-01);
4. `'2.0000'` fixo como ISS de retenção sugerido (REG-14.1), ao lado de uma tabela que guarda o mínimo do ISS por ano (REG-22.1);
5. a redução do benefício municipal de ISS usa divisão inteira sem arredondar; os demais cálculos arredondam meia unidade para cima (F-19.2);
6. a diferença postergada conta os meses reais no trimestre e 1 mês na estimativa (REG-04.4);
7. o teto do Presumido lê a tabela em 1º de janeiro; o resto da apuração, no fim do período (REG-07.4);
8. o início da LC 224 para a CSLL é data no código, e não vigência da linha (REG-05.4);
9. na NF-e, o IBS municipal de 2026 vale 0 sem linha; a conferência da apuração não tem essa regra (REG-18.3).
- Recomendação: levar a lista à triagem pelo `docs/operating-manual/VERIFICACAO-LEGAL.md`. Nada bloqueado.

**Q-06: PIS/COFINS da NF-e no CRT 1 (F-23.2).** O código declara a prática "pendente do contador". Alternativas: (a) manter até a
resposta; (b) bloquear a emissão com CST 49 a 99 até a resposta. Recomendação: (a), com a pergunta levada ao contador. Bloqueado: F-23.2.

**Q-07: (reservada, não é pergunta ao dono) conferir ausências de leitura parcial.** Falta ler `FDE` inteiro e o título de compra
para confirmar F-L06.1, e localizar a citação de REG-04.2 em `M/presuncaoHospitalar.ts`. Nada bloqueado.

**Q-08: o fechamento de um gate pelo dono, com conferência em fonte oficial e sem profissional nomeado, conta como "validador"?**
- Alternativas: (a) conta, e REG-09.1, REG-18.4 e REG-22.1 passam a "validada"; (b) não conta, e validador é só contador ou
  validador oficial (PVA, portal).
- Recomendação: (b) para regra de cálculo, (a) para tabela copiada de fonte oficial. Custo de (b): nenhuma regra de cálculo sai de
  "assumida" antes dos gates H1, H1b e X14-DAS. Bloqueado: a contagem de regras validadas.
