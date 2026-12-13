---
id: "D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0"
tipo: "decisao"
dominio: "fiscal"
titulo: "SIMULACAO-CENARIO: forks F-SIM-9..15 do PR-0 e F-SIM-16..34 do PR-1..6 e do FE ratificados (dono, questionário, 13/12); F-SIM-15 = os 3 modos da página (IG, SZ, MM); F-SIM-25 = alíquota de referência sobre toda a compra"
estado: "decided"
autorizacao: "dono, chat, 2026-12-13, questionário (AskUserQuestion) repassado pela sessão que abriu o planejamento do nó. Ratifica forks; não é 'executa': o PR-0 continua sem 'executa' e nenhum código está autorizado (ORCH-006)"
atualizado: "2026-12-13"
---
# D-2026-12-13 — SIMULACAO-CENARIO: forks do PR-0 ratificados

**Estado:** `decided`. **Autorização:** dono, chat, 13/12/2026, por questionário. A sessão de planejamento do nó registra o
resultado. A ratificação **não** dá `executa` a nenhum PR do nó.

**Origem dos forks:** §5 de [`BE-INCR-SIMULACAO-CENARIO-PR0-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR0-brief.md),
escritos em 21/11 e emendados em 24/11 (país na borda).

| Fork | Decisão do dono | Contra a recomendação? | Efeito no PR-0 |
|---|---|---|---|
| F-SIM-9 unidade do valor | **(b)** família tipada: `ValueCents`, `SignedValueCents`, `ValueBp`, `ValueQty`, `ValueDays`, com nomes em inglês pela regra País na borda (F-PBA-1 a) | não | os schemas `Value*Schema` do centro; a unidade aparece no snapshot e no `.gen.ts` |
| F-SIM-10 forma da fonte | **(b)** `{ type, reference, referenceDate }`; a data é obrigatória quando `type = MARKET` | não | `SourceSchema` + refine do item 8 |
| F-SIM-11 sinal e teto | **(b)** valor ≥ 0 até `MAX_CENTS`; sinal só onde o domínio permite (caixa de abertura) | não | `nonNegCents` + `SignedValueCentsSchema` só em `opening.cash` (item 9) |
| F-SIM-12 ano aceito | **(a)** só `2027` | não | `profile.year: z.literal(2027)` |
| F-SIM-13 país na borda | **(d)** esqueleto no centro + extensão BR (como o BRIEF já estava escrito desde 24/11) | não | `ScenarioDto.ts` (centro) + `paises/br/dtos/CenarioBrDto.ts` |
| F-SIM-14 campo sem motor | **(a)** contrato inteiro no PR-0; campo preenchido sem motor ⇒ 400 `CAMPO_SEM_MOTOR` (no serviço do PR-1) | não | nada no DTO; a regra entra no PR-1 |
| F-SIM-15 sazonalidade | **Os 3 modos da página** (escolhido depois de ler o bloco "Meses do ano" do protótipo) | **sim**: a recomendação era (b) só (fator livre); o dono escolheu o seletor completo da página, que contém (b) como um dos modos | `revenueProfile` com 3 modos substitui `seasonality` e a receita de `months[]` |

## F-SIM-15 — o que o dono escolheu, nas palavras da decisão

A página `pesquisas-legais/parecer-salao-sp-4-pessoas/artefatos/simulador-tributario-salao.html` tem o bloco "Meses do ano"
(linha 412, seletor `m_modo`; estado `MS` e regras nas linhas 2524–2561). O contrato espelha a página:

- **`IG` (iguais):** 12 × o mês típico.
- **`SZ` (sazonalidade):** fator livre sobre o mês típico. Vazio = 100%; 0 = mês fechado; sem normalizar; teto de 5× por
  fator; cada fator com origem, fonte e faixa.
- **`MM` (mês a mês):** o valor de cada mês em centavos; a revenda vazia acompanha os serviços.
- Em `SZ` e `MM`, revenda, comissão e insumo acompanham os serviços; salário fixo, despesas, depreciação e benefícios ficam
  iguais.

**Nomes no contrato.** Os valores do discriminador seguem a F-PBA-1 (a) (todo identificador novo do centro em inglês):
`EQUAL` = `IG`, `SEASONAL` = `SZ`, `MONTH_BY_MONTH` = `MM`. É escolha de rotina, declarada no BRIEF do PR-0 (§4) com a
tabela de correspondência; o sentido de cada modo é o da página.

**Itens testáveis** que saem desta decisão: itens 12a–12g do BRIEF do PR-0 (contrato) e itens 1.4–1.9 do BRIEF do PR-1
(derivação dos 12 meses).

## Fato novo registrado com a ratificação

- **`MAX_CENTS` mudou de valor depois que o F-SIM-11 foi escrito.** O BRIEF de 21/11 citava `money.ts:20`, 2³¹−1
  (≈ R$ 21,47 mi). Em 24/11 o dono decidiu o F-W2B-2 (b), e hoje o teto é 2⁴³−1 = 8 796 093 022 207 centavos
  (≈ R$ 87,96 bi; `server/src/features/accounting/models/money.ts:29`). A decisão do F-SIM-11 cita `MAX_CENTS` pelo nome,
  então o contrato acompanha o valor vigente; o argumento "guarda de digitação" do BRIEF de 21/11 perdeu força com o teto
  novo. Registro, não fork: a decisão do dono foi pelo nome da constante.

## Consequências

- O BRIEF do PR-0 passa a ter os sete forks em "Ratificados" (§5), o contrato da §4 com `revenueProfile` e o checklist
  12a–12g. O PR-0 continua **sem `executa`**.
- Os BRIEFs do PR-1 ao PR-6 e do FE-INCR foram escritos na mesma sessão (nó [[SIMULACAO-CENARIO]]), com os forks novos
  F-SIM-16 a F-SIM-34. Foram ratificados no mesmo dia, na segunda rodada abaixo.

## Segunda rodada — F-SIM-16..34 (dono, questionário, 13/12/2026)

Respondida no questionário da sessão que coordena e repassada à sessão de planejamento. Ratifica forks; **não é
`executa`** de nenhum PR (ORCH-006).

| Fork | BRIEF | Decisão do dono | Contra a recomendação? |
|---|---|---|---|
| F-SIM-16 composição `ValueWithSource` × `LabeledValue` | PR-1 | (a) eixos ortogonais; resolve `L-20261213-041438-98ef` | não |
| F-SIM-17 onde se monta a entrada | PR-1 | (b′) montagem pura compartilhada com o montador único; coordenação em `L-20261213-044134-8b7b` | não |
| F-SIM-18 `MONTH_BY_MONTH` sem serviço típico | PR-1 | (a) 400 `SERVICO_TIPICO_ZERO` | não |
| F-SIM-19 folha antes do PR-2 | PR-1 | (a) folha simplificada como premissa | não |
| F-SIM-21 o que é "preenchido" | PR-1 | (a) diferente do neutro | não |
| F-SIM-23 reuso de `simularRegimeAno` | PR-1 | (a) extrair por período, com paridade | não |
| F-SIM-24 despesa do mês × típica | PR-1 | (a) substitui | não |
| F-SIM-20 13º, férias e rescisão | PR-2 | (a) funções puras na borda BR do DP | não |
| F-SIM-22 ICMS da revenda | PR-3 | (a) consumir a função do ICMS-RPA | não |
| F-SIM-25 crédito de CBS/IBS | PR-3 | **(b)** `mulBp(compra, alíquota de referência)` sobre toda a compra, sem nota sintética | **sim**: a recomendação era (a) |
| F-SIM-26 data de vencimento | PR-4 | (a) intérprete do CICLO-FISCAL | não |
| F-SIM-27 amortização | PR-4 | (c) campo no contrato, Price como padrão | não |
| F-SIM-28 forma da DRE e do balanço | PR-4 | (b) linhas da NBC TG 1002, com rótulo gerencial | não |
| F-SIM-29 peso da proveniência | PR-5 | (a) valor anual | não |
| F-SIM-30 faixa e sensibilidade | PR-5 | (a) um campo por vez, soma dos efeitos | não |
| F-SIM-31 padrões do kit | PR-5 | (a) o FE lê o kit | não |
| F-SIM-32 importar com ou sem estado | PR-6 | (a) rota sem estado que devolve patch | não |
| F-SIM-33 onde fica a tela | FE | (a) aba própria na contabilidade | não |
| F-SIM-34 quando recalcular | FE | (a) botão "Calcular" | não |

**Efeito do F-SIM-25 (b) no PR-3:** o PR-3b não cria nota sintética nem campo novo (`comprasDeSimplesBp` saiu); o crédito
usa as mesmas linhas de alíquota do débito (`taxSimulation.ts:245-249`); a saída declara a premissa
`CREDITO_IBS_CBS_ALIQUOTA_REFERENCIA` (crédito superestimado com fornecedor do Simples). A segunda regra de crédito
(cenário × `creditoIbsCbsEntrada`) está na caixa como `L-20261213-131306-39d9`. O 3b caiu de 9 para 6 arquivos.
