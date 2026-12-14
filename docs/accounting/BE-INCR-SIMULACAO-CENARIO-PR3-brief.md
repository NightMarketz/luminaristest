# BRIEF — BE-INCR-SIMULACAO-CENARIO PR-3: créditos de CBS/IBS e ICMS da revenda no cenário

> Nó: `docs/plano/nos/SIMULACAO-CENARIO.md` · PRE-ADR §3 (itens 10–12) e §6 (PR-3) · contrato: BRIEF do PR-0
> (`months[].purchases`, `Expense.givesCredit`, `opening.taxCredits`, `carriedBalances`) · motor: BRIEF do PR-1.
> Sessão `sessao-planejamento`, 13/12/2026. **Sem `executa`.** Forks F-SIM-22 e F-SIM-25 **ratificados pelo dono em 13/12**
> (F-SIM-25 **contra a recomendação**: (b), alíquota de referência sobre toda a compra; §4).

## TLDR (2 linhas)
O PR-3 tira dois avisos de superestimação do Real e do Presumido: "CBS/IBS sem créditos" e "ICMS da revenda fora". O
crédito de CBS/IBS é a alíquota de referência sobre toda a compra com crédito do mês (F-SIM-25 b, ratificado). Risco principal:
o crédito sai superestimado quando o fornecedor é do Simples, e isso vai à saída como premissa. O ICMS espera a função pura
do nó ICMS-EFD (F-SIM-22).

## 0. Formulário

- **Item:** PR-3 do nó `SIMULACAO-CENARIO` (PRE-ADR §6: "créditos e ICMS").
- **Autorização:** a do BRIEF do PR-1 (§0); sem `executa`.
- **Insumos:** `models/ibsCbsCompetencia.ts`, `models/ibsCbsCredito.ts`, `models/pisCofinsCalc.ts`, `models/taxSimulation.ts`;
  `docs/accounting/BE-INCR-ICMS-RPA-brief.md` (nó `ICMS-EFD`); dossiês `salao-2027-premissas-fora-simples`,
  `regime-fora-simples-salao`, `salao-difal-insumo-lucro-real` e `salao-sr27-base-cbs-parceiro-sem-cnpj`.
- **Nós vizinhos:** consome `ICMS-EFD` (PR-2 e PR-3 do BRIEF ICMS-RPA). É consumido pelo PR-4 (caixa e saldo credor no balanço).

## 1. Fatos medidos

| Fato | Onde |
|---|---|
| Débito de CBS/IBS do simulador: `mulBp(receita, cbsBp(e, data))` e IBS pelas linhas `ALIQUOTA_UF` e `ALIQUOTA_MUN` de `parametroIbsCbsVigente` | `models/taxSimulation.ts:245-249`, `cbsBp` `:254` |
| `ApuracaoIbsCbsInput` recebe `documentos`, `creditos?: IbsCbsCreditoNota[]`, `antecipacao?` e `splits?`; o crédito é **por nota** | `models/ibsCbsCompetencia.ts:103-118`; `apurarIbsCbsMes` `:162` |
| `creditoIbsCbsEntrada({ dataEmissao, regimeRegular, itens, linhas })`: sem regime regular, antes de 2027 ou sem o grupo IBSCBS ⇒ zero | `models/ibsCbsCredito.ts:78-90` |
| `IbsCbsCreditoNota` tem `payableId`, `documentNumber`, `issueDate`, `tributo` e a apropriação | `ibsCbsCredito.ts:120-126` |
| A simulação calcula CBS/IBS sobre a receita bruta, sem créditos, e avisa a superestimação | `models/taxSimulation.ts:245-249`, `:386` |
| A simulação avisa que o ICMS da revenda fora do Simples não entra | `taxSimulation.ts:370` |
| PIS/COFINS: `EntradaPisCofins` com `saldoAnterior: OrigemSaldoAnterior`; `apurarPisCofinsMensal` | `models/pisCofinsCalc.ts:64`, `:69`, `:223` |
| O produto não apura ICMS. O nó `ICMS-EFD` está `planned` com o BRIEF ICMS-RPA ratificado: PR-2 = "ICMS por item na saída (função pura)", PR-3 = "apuração mensal do ICMS próprio" | `docs/plano/nos/ICMS-EFD.md:6-10`; `BE-INCR-ICMS-RPA-brief.md:130-140` |
| O contrato do PR-0 traz `months[].purchases { input, resale, consumables }`, `Expense.givesCredit` e `opening.taxCredits` com as chaves `PIS`, `COFINS`, `ICMS`, `CBS` e `IBS` | BRIEF do PR-0 §4 |

**Norma (dossiês já fechados):**
- `salao-2027-premissas-fora-simples` (b): na compra de optante do Simples, o adquirente do regime regular credita o valor pago no DAS.
- `regime-fora-simples-salao`: ICMS de SP a 25% no cosmético (18% em xampu 33.05.10, 33.07.20 e antissolar) e 18% no resto, não cumulativo.
- `salao-difal-insumo-lucro-real`: o DIFAL do insumo de uso e consumo deduz no lucro real; não há crédito de ICMS até 2032.
- `salao-sr27-base-cbs-parceiro-sem-cnpj`: com o parceiro formalizado e documento em nome dele, a cota sai da base de CBS/IBS.
- O crédito de CBS/IBS na aquisição é a regra geral da LC 214 art. 47, citada no aviso `taxSimulation.ts:386`.

## 2. Checklist numerado

### 2.1 PR-3a — ICMS da revenda (depende do ICMS-RPA)

3.1 Fora do Simples, ou no Simples acima do sublimite, o ICMS da revenda de cada mês é calculado pela função pura de ICMS
    por item do ICMS-RPA PR-2. As alíquotas vêm das linhas legais `ICMS` de SP, e o débito é calculado por produto (`registry.products[].br.ncm`).
3.2 Crédito da compra de revenda (`months[].purchases.resale`) pela apuração mensal do ICMS-RPA PR-3 (função pura).
    - O saldo credor é transportado em `carriedBalances.taxCredits.ICMS`.
    - A abertura vem de `opening.taxCredits.ICMS`.
3.3 `ICMS` entra em `Componentes` e no `taxes[]` do mês; o aviso de `taxSimulation.ts:370` sai do cenário.
3.4 Até o ICMS-RPA PR-3 entrar, o regime fora do Simples com revenda > 0 sai com a premissa `ICMS_NAO_CALCULADO` e o
    aviso de hoje (F-SIM-22). Isso não é 400: o campo tem motor, e o que falta é a regra de outro nó.

### 2.2 PR-3b — créditos de CBS/IBS

3.5 Por F-SIM-25 (b), ratificado: fora do Simples, em 2027 em diante, o crédito do mês é a alíquota de referência sobre
    toda a compra com crédito.
    - Base: `compraComCredito = purchases.input + purchases.resale + purchases.consumables + Σ expenses[givesCredit = true]`
      do mês (já resolvido pelas camadas do PR-1, F-SIM-24).
    - `creditoCbs = mulBp(compraComCredito, cbsBp(e, data))`; `creditoIbs = mulBp(compraComCredito, aliquotaUf) +
      mulBp(compraComCredito, aliquotaMun)`, com as **mesmas** linhas e a mesma `data` (`fimDoMes`) do débito
      (`taxSimulation.ts:245-249`). Uma função só lê as alíquotas para débito e crédito.
    - Sem nota sintética, sem `apurarIbsCbsMes` e sem `creditoIbsCbsEntrada`; sem campo novo no contrato.
3.5a Todo mês com crédito > 0 põe na saída a premissa `CREDITO_IBS_CBS_ALIQUOTA_REFERENCIA`, com o texto: "crédito de
    CBS/IBS pela alíquota de referência sobre toda a compra; fica superestimado quando o fornecedor é optante do Simples
    (o crédito real é o valor pago no DAS dele)". A premissa sai uma vez por regime, com os meses em que valeu.
3.6 Saldo credor de CBS e de IBS transportado mês a mês (`carriedBalances.taxCredits.CBS/IBS`); abertura por
    `opening.taxCredits.CBS/IBS`. Compensação e ressarcimento do saldo seguem pendentes de validação externa (§6): o saldo
    só se acumula, com o aviso `SALDO_CREDOR_SEM_RESSARCIMENTO`.
3.7 Os avisos de `taxSimulation.ts:368` (PIS/COFINS sem créditos, só ano < 2027) e `:386` saem do cenário quando
    houver compra; com compras zeradas, o aviso continua.
3.8 Cada campo de compra sai do mapa `CAMPO_SEM_MOTOR` (PR-1b, item 1.15).

## 3. Contratos e bordas

```ts
// server/src/features/accounting/paises/br/models/cenario/creditosCenario.ts — puro
export function creditosIbsCbsDoMes(m: MesDerivado, compraComCreditoCents: bigint, aliquotas: AliquotasIbsCbsDoMes):
  { cbsCents: bigint; ibsCents: bigint; premissas: Assumption[] };   // F-SIM-25 b: mulBp(compra, alíquota de referência)
// AliquotasIbsCbsDoMes = { cbsBp: number; ibsUfBp: number; ibsMunBp: number }, lida pela mesma função que o débito usa
export function icmsDoMes(m: MesDerivado, produtos: readonly ProdutoBr[], compras: ComprasDoMes, saldoAnterior: bigint, t: TabelasIcms):
  { debitoCents: bigint; creditoCents: bigint; aPagarCents: bigint; saldoCredorCents: bigint };   // função do ICMS-RPA por baixo
```

| Borda | Resposta |
|---|---|
| Dado antigo | Sem compras ⇒ crédito zero, sem a premissa, e o aviso atual; o contrato do PR-0 não muda |
| Repetição | Puro |
| Uso errado | Produto sem `ncm` não passa no PR-0; NCM sem linha de alíquota ⇒ o regime sai `available: false` com o motivo, como `taxSimulation.ts:291` |
| Quem pode | O do PR-1b |
| Contagem | Saldo credor sem teto (é saldo, não entrada); entrada até `MAX_CENTS` pelo PR-0 |
| Limite que recusa × impresso | Nada recusa além do PR-0; as premissas `ICMS_NAO_CALCULADO`, `CREDITO_IBS_CBS_ALIQUOTA_REFERENCIA` e `SALDO_CREDOR_SEM_RESSARCIMENTO` são só impressas |
| Efeito ao lado | Nenhum (a rota não grava) |
| Formato gravado | Nenhum |

## 4. Forks — RATIFICADOS em 13/12/2026

### F-SIM-22 — ICMS da revenda fora do Simples

| Caminho | O que é |
|---|---|
| **(a) consumir a função pura do ICMS-RPA** | o PR-3a espera os PR-2 e PR-3 do ICMS-RPA; até lá, premissa `ICMS_NAO_CALCULADO` |
| (b) o PR-3a cria a própria função de ICMS | anda antes, mas cria a segunda regra de ICMS do produto, que o ICMS-RPA teria de unificar |

**Recomendação: (a).** Grau **verificado** quanto ao plano do ICMS-RPA (BRIEF lido) e **inferido** quanto à data. Uma regra de ICMS só.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-25 — Crédito de CBS/IBS sobre compra agregada

| Caminho | O que é | O que deixa aberto |
|---|---|---|
| (a) nota sintética por mês e categoria | o cenário vira notas sintéticas, e `creditoIbsCbsEntrada` e `apurarIbsCbsMes` calculam, como na apuração real; o regime do fornecedor sai de `comprasDeSimplesBp` | um campo novo opcional; a nota sintética não tem item, e a alíquota do fornecedor do Simples é a do DAS dele, que o cenário estima |
| **(b) crédito pela alíquota de referência sobre toda compra** | `mulBp(compra, alíquota)` | superestima o crédito quando o fornecedor é do Simples; segunda regra de crédito |
| (c) crédito zero (hoje) | nada muda | superestima a carga do Real e do Presumido, como avisa `taxSimulation.ts:386` |

**Recomendação: (a).** Grau **inferido**: a forma de `ItemEntradaIbsCbs` foi lida só pela assinatura. Usa as funções da apuração real; a estimativa fica num número visível.

**Ratificado (13/12): (b), contra a recomendação.** O crédito é `mulBp(compra, alíquota de referência)`, sem nota
sintética (itens 3.5 e 3.5a). O que (b) deixa aberto vai declarado: a superestimação com fornecedor do Simples sai como
premissa na saída; a segunda regra de crédito (o cenário × `creditoIbsCbsEntrada` da apuração real) vai à caixa como
lacuna de unificação (§7).

## 5. Critérios de aceite (DoR)

Camada: unit.

- [ ] **Dado** um cenário `REAL_TRIMESTRAL` em 2027 com `purchases.input` = R$ 10.000,00 em março e mais nenhuma compra
      com crédito, **quando** a simulação roda, **então** a CBS de março = débito − `mulBp(1_000_000n, cbsBp)` e o IBS =
      débito − `mulBp(1_000_000n, ibsUfBp)` − `mulBp(1_000_000n, ibsMunBp)`, com as alíquotas das mesmas linhas do débito,
      ao centavo; o aviso "sem créditos" não aparece.
- [ ] **Dado** o mesmo cenário, **quando** a simulação roda, **então** a saída traz a premissa
      `CREDITO_IBS_CBS_ALIQUOTA_REFERENCIA` com março na lista de meses; **e dado** compras zeradas no ano, **então** a
      premissa não aparece.
- [ ] **Dado** crédito de março maior que o débito, **quando** abril roda, **então** `carriedBalances.taxCredits.CBS` de
      março entra como saldo anterior de abril e a saída traz `SALDO_CREDOR_SEM_RESSARCIMENTO`.
- [ ] **Dado** revenda > 0 no `PRESUMIDO` antes do ICMS-RPA PR-3, **quando** a simulação roda, **então** a saída traz
      `ICMS_NAO_CALCULADO` e não responde 400.
- [ ] Depois do PR-3a, o `ICMS` de um mês com venda de um cosmético de NCM 3304 em SP = débito a 25% − crédito da compra
      do mês, ao centavo, contra a função pura do ICMS-RPA.

**Não funcional:** o acréscimo de tempo do PR-3 no `simularCenario` fica abaixo de 30 ms no p95 de 50 execuções com 12
meses e 30 produtos (unit). Cada parte fica abaixo de 15 arquivos e 800 linhas.

## Fora de escopo

- Saldo credor de PIS/COFINS depois de 01/01/2027 (transição da LC 214 não lida, §6).
- Compensação e ressarcimento do saldo de CBS/IBS.
- ST de ICMS (acabou para cosmético em SP em 01/04/2026; memória do projeto), DIFAL e CIAP.
- Crédito por nota real ou importação de compras (PR-6).
- Regime do fornecedor (Simples × regular) e o crédito pelo valor pago no DAS (F-SIM-25 b; lacuna de unificação, §7).

## 6. Fases, pendências e dependências

| Parte | Itens | Arquivos | Estimativa |
|---|---|---|---|
| **3a** | 3.1–3.4 | `BR/models/cenario/icmsCenario.ts` + teste, `simularCenario.ts` + teste, `models/taxSimulation.ts` (`icms` em `Componentes`, aditivo) + teste | 6 arquivos, ~520 linhas |
| **3b** | 3.5–3.8 | `BR/models/cenario/creditosCenario.ts` + teste, `simularCenario.ts` + teste, `camposSemMotor.ts` + teste | 6 arquivos, ~420 linhas |

- **Pendente de validação externa:** compensação e ressarcimento do saldo de CBS/IBS (LC 214, não lida); saldo de
  PIS/COFINS na extinção (LC 214 art. 542, regra de transição não lida).
- **Dependências de merge:**
  - `BE-INCR-SIMULACAO-CENARIO PR-1c` · antes · o 3a e o 3b mexem no Real e no Presumido do 1c.
  - `BE-INCR-ICMS-RPA PR-2 e PR-3` · antes do 3a · função pura de ICMS por item e apuração mensal.
  - `PR-3b` · independe do 3a.
- **Write-set:** criar `server/src/features/accounting/paises/br/models/cenario/{icmsCenario,creditosCenario}.ts` e testes;
  editar `simularCenario.ts`, `camposSemMotor.ts`, `server/src/features/accounting/models/taxSimulation.ts` (`icms` em
  `Componentes` e a leitura das alíquotas de CBS/IBS exportada para o crédito usar a mesma); registros: nenhum (o contrato
  não muda com F-SIM-25 b).

## 7. Lacunas

- `L-20261213-131306-39d9` — unificação do crédito de CBS/IBS (cenário por alíquota de referência × `creditoIbsCbsEntrada`
  por nota). Aberta.
