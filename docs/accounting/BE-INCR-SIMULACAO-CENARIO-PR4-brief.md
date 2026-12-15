# BRIEF — BE-INCR-SIMULACAO-CENARIO PR-4: vencimentos, caixa, DRE e balanço do cenário

> Nó: `docs/plano/nos/SIMULACAO-CENARIO.md` · PRE-ADR §3 (itens 13–15) e §6 (PR-4) · contrato: BRIEF do PR-0
> (`MonthOut.cash`, `RegimeOut.year.incomeStatement/balanceSheet`, `obligations[]`) · motor: BRIEFs do PR-1, PR-2 e PR-3.
> Sessão `sessao-planejamento`, 13/12/2026. **Sem `executa`.** Forks ratificados pelo dono em 13/12 (todos na recomendação): F-SIM-26, F-SIM-27 e F-SIM-28.

## TLDR (2 linhas)
O PR-4 dá a cada tributo e verba a data real de pagamento, monta o caixa mês a mês por regime e fecha o ano em DRE e
balanço em memória. Risco principal: uma segunda regra de vencimento. O nó CICLO-FISCAL já planeja a tabela `PRAZO_OBRIGACAO`
com intérprete, e o produto já tem quatro funções de vencimento (F-SIM-26).

## 0. Formulário

- **Item:** PR-4 do nó `SIMULACAO-CENARIO` (PRE-ADR §6: "caixa por regime; DRE e balanço em memória").
- **Autorização:** a do BRIEF do PR-1 (§0); sem `executa`.
- **Insumos:**
  - `lib/vencimentoRetencao.ts`, `lib/ibsCbsApuracao.ts`, `models/ibsCbsParams.ts`, `models/taxAssessmentMemoExport.ts`;
  - `models/FixedAsset.model.ts`;
  - BRIEF e nó `CICLO-FISCAL`;
  - dossiês `ciclo-fiscal-prazos`, `regime-fora-simples-salao` e `salao-depreciacao-equipamentos`;
  - CLT do dossiê `simulacao-cenario-folha-pr2` [D05].
- **Nós vizinhos:**
  - consome `CICLO-FISCAL` (tabela `PRAZO_OBRIGACAO` e intérprete) e as funções de depreciação;
  - é consumido pelo PR-5 (sensibilidade sobre o caixa) e pelo FE.

## 1. Fatos medidos

| Fato | Onde |
|---|---|
| Funções de vencimento que existem: `ultimoDiaUtilAteDia20`, `ultimoDiaUtilFederalDoMesSeguinte`, `ultimoDiaUtilDoMesSeguinte`, `vencimentoIbsCbsDe` (lê a linha `IBS_CBS/*/VENCIMENTO`), `vencimentoQuotaUnica` (IRPJ/CSLL trimestral) | `lib/vencimentoRetencao.ts:18`, `:39`; `lib/ibsCbsApuracao.ts:72`; `models/ibsCbsParams.ts:73`; `models/taxAssessmentMemoExport.ts:88` |
| O nó `CICLO-FISCAL` (`planned`, com EXECUTA de 24/11) planeja a tabela `PRAZO_OBRIGACAO` em `legal_parameters`, com uma regra por obrigação (enum `REGRAS_PRAZO`), exceção por município e intérprete na borda (`paises/br/legalParameters/prazoObrigacao.ts`). Ainda não está na `main` | `docs/plano/nos/CICLO-FISCAL.md:6-9`; `BE-INCR-CICLO-FISCAL-brief.md:58`, `:225-249` |
| Depreciação: `quotaCumulativaLinear(base, n, k)`, `lifeMonths(taxaBp)` | `models/FixedAsset.model.ts:106`, `:48` |
| O contrato do PR-0 tem `typical.paymentMix` (soma 10 000 bp), `typical.settlementDays` por forma, `cardFeeBp`, `opening.receivables/inventory/fixedAssets/debts/taxesPayable` e `MonthOut.cash { inflowCents, outflowCents, balanceCents }` | BRIEF do PR-0 §4 |

**Prazos (dossiês já fechados):**

| Obrigação | Regra | Fonte |
|---|---|---|
| DAS | dia 20 do mês seguinte; adia se não houver expediente bancário | Res. CGSN 140 art. 40 caput e § 3º (`ciclo-fiscal-prazos`) |
| IRPJ e CSLL trimestrais | último dia útil do mês seguinte ao trimestre; até 3 quotas | Lei 9.430 arts. 5º e 28 (`ciclo-fiscal-prazos`, `regime-fora-simples-salao`) |
| IRPJ e CSLL por estimativa / ajuste anual | último dia útil do mês seguinte / de março do ano seguinte | Lei 9.430 art. 6º caput e § 1º I |
| CBS | último dia útil do mês seguinte | Decreto 12.955 art. 45 (linha `IBS_CBS/CBS/VENCIMENTO`) |
| IBS | último dia útil do mês seguinte, pelo calendário da matriz | Res. CGIBS 6/2026 art. 45 (`salao-prazo-ibs-icms-revenda`) |
| CPP | dia 20 do mês seguinte; antecipa se não houver expediente | Lei 8.212 art. 30 I "b" e § 2º II (`regime-fora-simples-salao`) |
| ISS de SP | até o dia 10 do mês seguinte | Decreto 53.151 art. 71 (`regime-fora-simples-salao` [D14]) |
| FGTS | até o dia 20 do mês seguinte | Lei 8.036 art. 15 (dossiê `simulacao-cenario-folha-pr2` [D06]) |
| Salário mensal | até o 5º dia útil do mês seguinte | CLT art. 459 § 1º ([D05], lido em 13/12) |
| 13º, férias e rescisão | datas do PR-2 | BRIEF do PR-2 |

## 2. Checklist numerado

### 2.1 PR-4a — vencimentos e caixa

4.1 Cada `TaxLine` ganha o `dueDate` real, pela regra da tabela acima e pelo F-SIM-26. A premissa `VENCIMENTO_APROXIMADO`
    do PR-1 sai. `obligations[]` lista as datas, com a fonte de cada uma.
4.2 **Entradas de caixa.** A receita do mês é repartida pelo `paymentMix`. Cada forma entra em D + `settlementDays`
    (dias corridos, escolha de rotina: o contrato não pede dia útil), já líquida da taxa de cartão (`cardFeeBp` só nas
    formas `DEBITO`, `CREDITO` e `CREDITO_PARCELADO`). Recebimento que cai depois de 31/12 vai para `receivables` do balanço.
    `opening.receivables` entra em janeiro.
4.3 **Saídas de caixa.**
    - Tributos na data de vencimento. `opening.taxesPayable` sai no `dueDate` de cada um.
    - Folha nas datas do PR-2 (salário no 5º dia útil, CLT art. 459 § 1º).
    - Despesas e compras no mês de competência, com a premissa `COMPRAS_E_DESPESAS_A_VISTA`: o contrato não tem prazo de fornecedor.
    - Dívidas pelo F-SIM-27.
    - `FIXED_ASSET_PURCHASE` na data do evento.
    - `LOAN` como entrada na data.
    - `OWNER_WITHDRAWAL` `DIVIDEND` na data.
4.4 `balanceCents` = saldo anterior + entradas − saídas, partindo de `opening.cash`. Saldo negativo é permitido e gera o
    aviso `CAIXA_NEGATIVO` com o primeiro mês em que acontece.

### 2.2 PR-4b — DRE e balanço em memória

4.5 **DRE do ano por regime.** As linhas seguem o F-SIM-28 (ordem da NBC TG 1002 item 5.1): receita bruta, deduções (tributos sobre a receita e cota do
    parceiro), receita líquida, CMV, insumos, folha e encargos, despesas, depreciação, taxa de cartão, juros, resultado
    antes do IRPJ e da CSLL, IRPJ, CSLL e resultado líquido.
4.6 **Depreciação.** Usa `quotaCumulativaLinear` sobre `opening.fixedAssets` e `FIXED_ASSET_PURCHASE`, com
    `usefulLifeMonths` informado. O padrão do Anexo III da IN 1.700 vem do dossiê `salao-depreciacao-equipamentos`
    (cadeira 10 anos, computador 5). Bem até R$ 1.200,00 vira despesa direta (DL 1.598, mesmo dossiê).
4.7 **Balanço de 31/12 por regime.**
    - Ativo: caixa, recebíveis, estoque de abertura + compras de revenda − CMV, imobilizado − depreciação acumulada, saldos credores de tributo.
    - Passivo: tributos a pagar (vencimento em 2028), folha a pagar, dívidas.
    - Patrimônio líquido: abertura + resultado − dividendos.

    O teste exige ativo = passivo + PL, ao centavo, em cada regime.
4.8 A abertura do PL é derivada (ativo − passivo da abertura), porque o contrato não pede o PL. Com isso, a equação de
    abertura fecha por construção.

## 3. Contratos e bordas

```ts
// server/src/features/accounting/paises/br/models/cenario/caixaCenario.ts — puro
export function vencimentosDoCenario(linhas: readonly LinhaPeriodo[], t: TabelasPrazo, feriados: Feriados, codMun: string): TaxLine[];
export function caixaDoCenario(c: CenarioSimulacaoBr, meses: readonly MesDerivado[], folha: FolhaCenario, tributos: readonly TaxLine[]):
  { porMes: { inflowCents: bigint; outflowCents: bigint; balanceCents: bigint }[]; recebiveisFinais: bigint; premissas: Assumption[] };
// server/src/features/accounting/paises/br/models/cenario/demonstrativosCenario.ts — puro
export function dreDoAno(...): AccountLine[];
export function balancoDoAno(...): AccountLine[];   // invariante: Σ ativo = Σ passivo + PL
```

| Borda | Resposta |
|---|---|
| Dado antigo | Sem `settlementDays` de uma forma ⇒ o PR-0 já reprova (todas as chaves do enum são obrigatórias) |
| Repetição | Puro |
| Uso errado | Feriado do município sem linha ⇒ só os feriados nacionais, com o aviso `FERIADOS_MUNICIPAIS_FORA` |
| Quem pode | O do PR-1b |
| Contagem | Parcelas de dívida limitadas pelo `installments` do contrato |
| Limite que recusa × impresso | Nada recusa; `CAIXA_NEGATIVO` é impresso |
| Efeito ao lado | Nenhum |
| Formato gravado | Nenhum |

## 4. Forks — RATIFICADOS em 13/12/2026

### F-SIM-26 — De onde vem a data de vencimento

| Caminho | O que é |
|---|---|
| **(a) intérprete do CICLO-FISCAL** | o PR-4a lê a tabela `PRAZO_OBRIGACAO` e usa o intérprete de `paises/br/legalParameters/prazoObrigacao.ts` do CICLO-FISCAL; até ele entrar, o PR-4a usa as quatro funções que já existem (§1) para DAS, CBS, IBS, IRPJ e CSLL, e a premissa `VENCIMENTO_APROXIMADO` fica só para ISS, CPP e FGTS |
| (b) mapa próprio do cenário | uma regra por tributo no cenário: segunda regra de prazo, que o CICLO-FISCAL teria de unificar |

**Recomendação: (a).** Grau **verificado** quanto às funções e ao plano do CICLO-FISCAL (lidos); **inferido** quanto à data de merge.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-27 — Amortização de `opening.debts` e `LOAN`

| Caminho | O que é |
|---|---|
| (a) Price (parcela fixa) | parcela = saldo × i / (1 − (1 + i)^−n), calculada por `Fracao` com arredondamento por parcela e resíduo na última |
| (b) SAC | amortização constante, juros decrescentes |
| **(c) campo no contrato** | `amortization: 'PRICE' \| 'SAC'` opcional, padrão Price |

**Recomendação: (c)** com padrão Price. Grau **assumido** (a página não foi conferida neste ponto). O empréstimo do
salão pode ser de qualquer tipo. O campo é aditivo e opcional, então não muda a versão 1.

**Ratificado (13/12):** (c), com Price como padrão, na recomendação.

### F-SIM-28 — Forma da DRE e do balanço do cenário

| Caminho | O que é |
|---|---|
| (a) demonstrativo gerencial com as linhas do item 4.5 | rótulo "gerencial" na tela; sem pretensão de norma contábil |
| **(b) linhas da NBC TG 1002, com rótulo "gerencial"** | a DRE segue a ordem do item 5.1 (a)–(n) e abre subcontas pelo item 5.3 (insumos, folha e encargos, depreciação, taxa de cartão dentro de custo e despesas); o balanço usa as contas do item 4.1 que o cenário tem (caixa, recebíveis, estoque, tributos a recolher, imobilizado, empréstimos, provisões, capital, lucros acumulados), separadas em circulante e não circulante pelo item 4.3 |
| (c) usar os códigos do plano de contas padrão do produto | a DRE do cenário fica igual à do razão, mas acopla o cenário ao plano de contas do kit |

**Recomendação: (b).** Grau **verificado** quanto à norma: NBC TG 1002, itens 3.6, 4.1, 4.3, 5.1 e 5.3, lidos em
`pesquisas-legais/parecer-salao-sp-4-pessoas/docs/D16_NBCTG1002-pdf.txt` (linhas 235–322; a ITG 1000 foi revogada por ela,
como registra a caixa). O custo de (b) sobre (a) é só ordem e agrupamento: as linhas do item 4.5 já cabem em 5.1 (a)–(n).
O rótulo "gerencial" continua: o cenário compara regimes e não publica demonstrativo. **Fora de (b):** a empresa de pequeno
porte segue a NBC TG 1000, não lida; o cenário usa a forma da microentidade para todos e diz isso na premissa.

**Ratificado (13/12):** (b), na recomendação.

## 5. Critérios de aceite (DoR)

Camada: unit.

- [ ] **Dado** um DAS da competência 2027-03, **quando** os vencimentos rodam, **então** `dueDate` = 2027-04-20
      (terça-feira, dia útil); para a competência 2027-02, com 20/03/2027 num sábado, a data adia para 2027-03-22
      (Res. CGSN 140 art. 40 § 3º).
- [ ] **Dado** `paymentMix` com 50% em PIX (D+0) e 50% em crédito (D+30), **quando** o caixa de janeiro roda, **então**
      metade da receita de janeiro entra em janeiro e a outra metade, menos a taxa de cartão, entra em fevereiro.
- [ ] Em cada regime, o balanço de 31/12 satisfaz Σ ativo = Σ passivo + PL, ao centavo.
- [ ] **Dado** um cenário com saída maior que a entrada a partir de maio, **quando** o caixa roda, **então** a saída traz
      `CAIXA_NEGATIVO` com `2027-05` e o saldo negativo, sem 400.
- [ ] Depois do PR-4a, nenhuma `TaxLine` de DAS, CBS, IBS, IRPJ ou CSLL leva a premissa `VENCIMENTO_APROXIMADO`.

**Não funcional:** caixa + DRE + balanço de 3 regimes × 12 meses em menos de 40 ms no p95 de 50 execuções (unit). Cada
parte fica abaixo de 15 arquivos e 800 linhas.

## Fora de escopo

- Prazo de pagamento a fornecedor e estoque mínimo (não estão no contrato).
- Parcelamento do IRPJ e da CSLL em 3 quotas (o cenário paga em quota única, com aviso).
- Demonstração do fluxo de caixa em norma contábil e DMPL.
- Gravar o demonstrativo no razão.

## 6. Fases, pendências e dependências

| Parte | Itens | Arquivos | Estimativa |
|---|---|---|---|
| **4a** | 4.1–4.4 | `BR/models/cenario/caixaCenario.ts` + teste, `simularCenario.ts` + teste, `CenarioBrDto.ts` (F-SIM-27 c) + snapshot + `.gen.ts` | 7 arquivos, ~650 linhas |
| **4b** | 4.5–4.8 | `BR/models/cenario/demonstrativosCenario.ts` + teste, `simularCenario.ts` + teste | 4 arquivos, ~560 linhas |

- **Pendente de validação externa:** o arredondamento da tabela Price em contrato bancário; a forma do demonstrativo da
  empresa de pequeno porte (NBC TG 1000, não lida; lacuna `L-20261213-044135-6f93`). A da microentidade foi lida (NBC TG 1002, F-SIM-28).
- **Dependências de merge:**
  - `BE-INCR-SIMULACAO-CENARIO PR-2b` · antes do 4a · datas de pagamento da folha.
  - `BE-INCR-SIMULACAO-CENARIO PR-3b` · antes do 4b · saldos credores no balanço.
  - `CICLO-FISCAL` (tabela `PRAZO_OBRIGACAO`) · antes ou depois do 4a · se entrar depois, o 4a usa as funções existentes e um PR pequeno troca pelo intérprete.
- **Write-set:** criar `server/src/features/accounting/paises/br/models/cenario/{caixaCenario,demonstrativosCenario}.ts`
  e testes; editar `simularCenario.ts`, `CenarioBrDto.ts`; registros: `__dto-shapes__.json`, `CenarioBrDto.gen.ts`.
