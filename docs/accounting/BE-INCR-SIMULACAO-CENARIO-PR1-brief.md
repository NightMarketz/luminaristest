# BRIEF — BE-INCR-SIMULACAO-CENARIO PR-1: meses do ano, os três regimes e a rota do cenário

> Nó: `docs/plano/nos/SIMULACAO-CENARIO.md` · PRE-ADR: `docs/adr/PRE-ADR-SIMULACAO-COMPLETA-12-MESES.md` §3 (itens 1–4, 9) e
> §6 (PR-1) · contrato: `BE-INCR-SIMULACAO-CENARIO-PR0-brief.md` (ratificado em 13/12, `D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0`).
> Sessão: `sessao-planejamento`, 13/12/2026. **Sem `executa`.** Forks ratificados pelo dono em 13/12 (todos na recomendação): F-SIM-16 a F-SIM-19, F-SIM-21, F-SIM-23 e F-SIM-24.

## TLDR (2 linhas)
O PR-1 transforma o cenário do PR-0 em 12 meses pelos 3 modos da página e calcula Simples, Presumido e Real (trimestral,
estimativa e balancete) mês a mês, numa rota que não grava nada. Ele vem em 4 partes (1a–1d), todas abaixo de 15 arquivos e 800 linhas.
Risco principal: duas máquinas de regime divergirem. A recomendação é extrair por período o que `simularRegimeAno` já faz (F-SIM-23).

## 0. Formulário (sessao-planejamento)

- **Item a planejar:** PR-1 do nó `SIMULACAO-CENARIO` (PRE-ADR §6: "motor de 12 meses: Simples, Presumido e Real; derivação dos meses").
- **Autorização:** campo `autorizacao` do nó (F-SIM-1..8 de 21/11, PRE-ADR ratificado) e ratificação dos F-SIM-9..15 em
  13/12/2026, feita por questionário (`docs/plano/decisoes/D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0.md`). Ela cobre o
  **planejamento** do PR-1..6; não é `executa`.
- **Insumos:** PRE-ADR §3–§10; BRIEF do PR-0 (§4, contrato); `server/src/features/accounting/models/taxSimulation.ts`;
  `taxAssessmentCalc.ts`; `taxAssessmentCalcAnual.ts`; `simplesCalc.ts`; `TaxSimulationService.ts`; a página
  `pesquisas-legais/parecer-salao-sp-4-pessoas/artefatos/simulador-tributario-salao.html` (bloco "Meses do ano"); o PR
  #1584 (montador único, aberto) e o BRIEF dele.
- **Nós vizinhos:**
  - consome: o contrato do PR-0, as funções puras de apuração e o `LegalParameterService.fotografia`;
  - consumido por: PR-2 (folha), PR-3 (créditos), PR-4 (caixa e DRE), PR-5 (proveniência) e FE-INCR.
  - Vizinho de código: o montador único (#1584 e os PR-2 e PR-3 dele, F-SIM-17).

## 1. Fatos medidos (lidos nesta sessão)

| Fato | Onde |
|---|---|
| `simularRegimeAno(e: EntradaRegime)` roda Simples, Presumido e Real **sobre meses** e devolve só o total do ano por componente (`Componentes`), sem linha por período nem vencimento | `models/taxSimulation.ts:362-389`, `:184-208` |
| `MesRegimeEntrada` traz `servicoCents`, `revendaCents`, `naoUsoCents`, `atividadesSimples`, `receitaSimplesCents` e um único `folhaCents` | `taxSimulation.ts:153-163` |
| `cenarioSimples` chama `apurar` mês a mês, mantém o histórico do RBT12 e aplica o sublimite (Res. CGSN 140 art. 12); no Anexo IV, a CPP fica fora do DAS | `taxSimulation.ts:263-294` |
| `cenarioPresumido` soma o trimestre e chama `apurarPresumidoTrimestral` com `deducoes: []` | `taxSimulation.ts:296-326` |
| `cenarioReal` passa `linhasParteA: []`, `parteBFechada: true` e `deducoes: []`, sem compensar prejuízo | `taxSimulation.ts:328-353` (`:340-343`) |
| `cargaComum`: CPP pelo `patronalBp` sobre `folhaCents`; ISS; PIS/COFINS sem créditos antes de 2027; CBS/IBS sobre a receita, sem créditos, de 2027 em diante | `taxSimulation.ts:221-251` |
| O mesmo `folhaCents` é base do fator r **e** da CPP | `taxSimulation.ts:278` (fator r) e `:226`, `:286` (CPP) |
| `apurarRealTrimestral` lança erro sem `parteBFechada`; compensa por linhas `P` limitadas a 30% de L | `models/taxAssessmentCalc.ts:667-668`; `ajustesParteA` `:699` |
| `apurarPresumidoTrimestral` | `taxAssessmentCalc.ts:565` |
| Real anual: `MesConfirmado` `:40`, `PerfilApuracaoAnual` `:52`, `EntradaEstimativa`/`apurarEstimativaReceitaBruta` `:142`/`:174`, `EntradaBalancete`/`apurarBalancete` `:281`/`:317`, `EntradaAjusteAnual`/`apurarAjusteAnual` (exige `parteBFechada`) `:378`/`:412` | `models/taxAssessmentCalcAnual.ts` |
| `apurar` do Simples; o fator r lê `folhaPaCents` e o histórico | `models/simplesCalc.ts:326`, `:270-284`, `:347` |
| `arred(num, den)` meio para cima; `mulBp(cents, ...bps)` arredonda uma vez | `models/taxAssessmentParams.ts:186`, `:198` |
| A simulação existente carrega as tabelas por `legalParams.fotografia(TABELAS_REGIME)` e as converte com `tabelaApuracaoDe`, `tabelaPisCofinsDe`, `tabelaIbsCbsDe`, `tabelaProvisoriaCbsDe` e `encargosFolhaDe`; o ISS nulo cai no `issAliquotaMaxBp` com aviso | `services/TaxSimulationService.ts:49`, `:187-200`, `:269-285` |
| No Simples, a receita do salão-parceiro é a receita menos a cota | `TaxSimulationService.ts:214`; aviso `:263` |
| Padrão das rotas e do controller de simulação: `handler(Schema, 'query'\|'body', 'read'\|'write', fn)`; GET para simular, `POST …/sugestao` para gravar | `routes/accounting.ts:490-495`; `controllers/taxSimulationController.ts:40-45` |
| `assertRead(scope)` | `TaxSimulationService.ts:441` |
| Guarda da contagem de paths do openapi | `server/src/__tests__/openapi-paths.test.ts:119-132`; fiação `route-spec-wiring.test.ts` |
| Página, "Meses do ano": seletor `m_modo` (`IG`/`SZ`/`MM`); `escalaMes` (insumo, `servPor`, `insPor` escalam por k = sv/serv; serviço típico 0 ⇒ o insumo não escala); `mesesX` (`SZ`: k = (fator vazio ? 100 : f)/100; `MM`: serviço vazio = típico, revenda vazia = típico de revenda × m/s, ou o típico de revenda quando s = 0); a soma não reparte a diferença | `simulador-tributario-salao.html:412`, `:1119-1124`, `:2532-2536`, `:2545-2546`, `:2556-2558` |
| PR #1584 (aberto): `LabeledValue<T>` com `Provenance` `FACT`/`ASSUMPTION`/`UNVERIFIED`, `Assumption`, `AssembledInput`, `ASSEMBLY_MODES` `ASSESSMENT`/`HYPOTHESIS`, porta `assemble(scope, period, opts)` | `models/assessmentInput.ts`, `ports/AssessmentInputAssembler.ts` no diff do #1584 |

**Norma verificada no acervo** (dossiê `pesquisas-legais/ef-pr4-sublimite`, baixado em 13/10/2026, texto compilado):
- LC 123 art. 18 § 24: a folha do fator r inclui CPP, FGTS e pró-labore;
- Lei 12.592 art. 1º-A § 5º: a cota-parte do parceiro não entra na receita bruta do salão.

**Dossiês de salão já fechados que este BRIEF cita** (não refeitos):
- `salao-trimestre-adicional-irpj`: adicional de R$ 20 mil × meses, trimestre em 31/3, 30/6, 30/9 e 31/12; Real trimestral ou estimativa, irretratável, pela opção de janeiro;
- `salao-2027-premissas-fora-simples`: presunção de 32% e 32% em 2027, e o acréscimo da LC 224 só acima de R$ 5 milhões;
- `salao-lucro-real-adicoes-exclusoes`: a provisão de rescisão é adição A.178, e o uso dela é exclusão E.125;
- `regime-fora-simples-salao`: a CPP incide sobre o 13º e sobre as férias gozadas.

## 2. Checklist numerado (cada item = ≥ 1 teste)

### 2.1 PR-1a — derivação dos meses e Simples (só funções puras)

1.1 **Extração por período (F-SIM-23 a).**
   - `cenarioSimples`, `cenarioPresumido` e `cenarioReal` passam a devolver também as linhas de cada período (`tributo`, `periodo`, `baseCents`, `devidoCents`).
   - `simularRegimeAno` soma essas linhas.
   - Teste de paridade: os testes já existentes do `taxSimulation` continuam verdes sem editar uma asserção, e a soma das linhas é igual a `componentes`.

1.2 **Duas folhas no `MesRegimeEntrada`.** Campos opcionais:
   - `remuneracaoCents`: a base da CPP (Lei 8.212 art. 22 I);
   - `folhaFatorRCents`: LC 123 art. 18 § 24, com CPP, FGTS e pró-labore.

   Sem os campos, vale o `folhaCents` de hoje, e o legado não muda. O cenário passa os dois. O teste mostra uma CPP diferente com as mesmas remunerações e FGTS > 0.

1.3 **Mês típico.** `derivarTipico(cenario)` calcula:
   - serviço = Σ `price` × `servicesPerType[id]`;
   - revenda = Σ `price` × `salesPerProduct[id]`;
   - insumo = Σ `inputCostPerService` × quantidade;
   - CMV da revenda = Σ `cost` × quantidade;
   - comissão por profissional = `mulBp(receita dos serviços dele, commissionBp)`;
   - a cota-parte do parceiro (`vinculo = PARCEIRO`).

   Tudo em BigInt.

1.4 **`EQUAL`.** Os 12 meses são iguais ao típico, e o ano é 12 × o típico.

1.5 **`SEASONAL`.**
   - O fator é `factors[m] ?? 10 000` bp.
   - Serviço, revenda, insumo, CMV, comissão e cota-parte do mês são `mulBp(típico, fator)`.
   - Fator 0 zera essas linhas.
   - Não há normalização: 12 × 15 000 bp dá um ano de 18 × o típico.

1.6 **`MONTH_BY_MONTH`.**
   - Serviço do mês = `serviceRevenue[m] ?? típico`.
   - k = serviço do mês / serviço típico.
   - Insumo, comissão e cota-parte = `arred(típico × serviço do mês, serviço típico)`.
   - Revenda = `resaleRevenue[m]`; sem ela, `arred(revenda típica × serviço do mês, serviço típico)`.
   - Serviço típico = 0:
     - com serviço do mês = 0 ou vazio, a revenda vazia é a revenda típica, como a página;
     - com serviço do mês > 0, vale o F-SIM-18.

1.7 **O que não escala.** Salário fixo, despesas (`typical.expenses`), depreciação e benefícios ficam iguais nos 3 modos.
   Teste: um `SEASONAL` com fator 0 em julho mantém o salário e as despesas de julho.

1.8 **`receitaNaoUso`.**
   - Não acompanha os serviços (a página só lista revenda, comissão e insumo).
   - `months[i].br.receitaNaoUso` substitui o típico do mês.

1.9 **Camada 2.**
   - `months[i].purchases` é compra, não consumo de insumo: é insumo do PR-3 e do PR-4, e o PR-1 o ignora só se vier vazio (F-SIM-21).
   - `months[i].expenses` segue o F-SIM-24.

1.10 **Histórico do RBT12.**
   - `opening.priorMonths` vira o `historicoAnterior` (receita e folha do fator r).
   - Mês anterior sem linha: segue o perfil do ano corrente, como a página, com o aviso `HISTORICO_ESTIMADO` e o mês citado.

1.11 **Simples.** O mês derivado vira `MesRegimeEntrada`:
   - `atividadesSimples`: uma por `cTribNac` (natureza `SERVICO`), na proporção do típico de cada serviço, mais uma `REVENDA`;
   - `receitaSimplesCents` = receita − cota-parte (Lei 12.592 art. 1º-A § 5º; como `TaxSimulationService.ts:214`).

   Sai o DAS por mês, e a CPP do Anexo IV fica à parte. O resultado confere com o oráculo da página no caso `cenarioSalaoMinimo`, com tolerância de 0 centavo por mês.

1.12 **Folha simplificada (F-SIM-19 a).** Folha do mês:
   - remuneração = Σ `salary` (CLT e SOCIO) + comissão de CLT;
   - FGTS = `mulBp(remuneração CLT, fgtsBp)` (`encargosFolhaDe`);
   - fator r = remuneração + CPP + FGTS (LC 123 art. 18 § 24).

   Fica a premissa `FOLHA_SIMPLIFICADA` (sem 13º, férias nem rescisão até o PR-2b).

### 2.2 PR-1b — rota, serviço, controller e `CAMPO_SEM_MOTOR`

1.13 **Rota** `POST /accounting/simulacoes/cenario/br/calcular`, pela F-PBA-4 (a), com o recurso legado BR sob `simulacoes`.
   - Controller `calcularCenario = handler(CenarioSimulacaoBrSchema, 'body', 'read', …)`, status 200.
   - Não grava nada: o teste conta as linhas das tabelas antes e depois.

1.14 **Serviço** `CenarioSimulacaoService.calcular(scope, cenario)` na borda BR. Faz `assertRead(scope)` e carrega as
     tabelas por `fotografia` (mesma lista que `TABELAS_REGIME`). Na data, o ISS nulo usa `issAliquotaMaxBp` com aviso.
     Não lê razão, subrazão nem histórico do escopo: o cenário é a única fonte dos números.

1.15 **`CAMPO_SEM_MOTOR` (F-SIM-14 a, F-SIM-21).**
   - Um mapa versionado campo → PR que dá motor.
   - Campo preenchido sem motor ⇒ 400 `{ code: 'CAMPO_SEM_MOTOR', path, pr }`, um erro por caminho, todos de uma vez.
   - Um teste por linha do mapa.
   - `SIMPLES_IBS_CBS_REGULAR` em `profile.br.regimes` também dá 400 até as pendências externas 7064 e a3a5 fecharem.
   - `PRESUMIDO`, `REAL_*` e `SIMPLES_IBS_CBS_REGULAR` voltam 400 até 1c e 1d entrarem.

1.16 **Saída** pelo `CenarioSaidaBrSchema`:
   - `regimes[]` só com os regimes pedidos e com motor;
   - `months` com 12 meses;
   - `taxes[]` com a linha de cada período e o vencimento do PR-4 (até lá, `dueDate` = último dia do período, com aviso `VENCIMENTO_APROXIMADO`);
   - `parametersSha256` = `canonicalSha256` da fotografia (`TaxSimulationService.ts:21`).

   O teste faz `CenarioSaidaBrSchema.parse` da resposta.

1.17 **Factory, docs e openapi.**
   - `getCenarioSimulacaoService` na `factory.ts`;
   - path em `routes/docs/accounting.cenario-simulacao.paths.ts`, registrado no `docs.paths.ts`;
   - `openapi.json` regenerado;
   - `openapi-paths.test.ts` com BASELINE +1;
   - `route-spec-wiring` verde.

### 2.3 PR-1c — Presumido e Real trimestral

1.18 **Presumido** pelos trimestres dos meses derivados.
   - Presunção pela `tabelaApuracao`. Em 2027, 32% e 32% (dossiê `salao-2027-premissas-fora-simples`), com acréscimo da LC 224 só acima de R$ 5 milhões.
   - O adicional entra pela própria função pura.
   - Mais `cargaComum` `CUMULATIVO`: CPP sobre a `remuneracaoCents`, ISS, CBS e IBS.

1.19 **LAIR simplificado do cenário.** Resultado antes do IRPJ e da CSLL por trimestre =
   receita − cota-parte − CMV − insumo − comissão − folha (remuneração + CPP + FGTS) − despesas − depreciação linear das
   `opening.fixedAssets` − taxa de cartão (`mulBp(receita no cartão, cardFeeBp)`) − tributos dedutíveis do período (ISS, CBS e IBS).
   - Premissa `LAIR_SIMPLIFICADO`.
   - Juros de `opening.debts` entram como despesa.

1.20 **Real trimestral** por `apurarRealTrimestral` com `parteBFechada: true`, como `taxSimulation.ts:341`.
   - Parte A: `months[i].br.lalur` (A e E com `soIrpj`).
   - Prejuízo a compensar: `opening.taxLossCarryforward` vira linha `P`; base negativa da CSLL: `opening.br.baseNegativaCsll`.
   - Ambos limitados a 30% de L pela própria função.
   - O saldo transportado sai em `carriedBalances` mês a mês.

1.21 `cargaComum` `NAO_CUMULATIVO` no Real, ainda sem créditos de CBS/IBS (PR-3b). Fica o aviso de hoje (`taxSimulation.ts:386`).

### 2.4 PR-1d — Real anual (estimativa e balancete)

1.22 **`REAL_ESTIMATIVA`.**
   - `apurarEstimativaReceitaBruta` mês a mês.
   - A cadeia de `MesConfirmado` fica em memória: cada mês confirmado alimenta o seguinte.
   - `apurarAjusteAnual` em dezembro, com `parteBFechada: true`.
   - Adicional de R$ 240 mil no ajuste e de R$ 20 mil por mês na estimativa (dossiê `salao-trimestre-adicional-irpj`).

1.23 **`REAL_BALANCETE`.**
   - `apurarBalancete` com o LAIR acumulado do item 1.19.
   - Suspensão e redução seguem a própria função pura.
   - Ajuste anual em dezembro.

1.24 A opção pelo Real anual vale o ano inteiro: o perfil não troca no meio. `REAL_TRIMESTRAL`, `REAL_ESTIMATIVA` e
     `REAL_BALANCETE` podem vir juntos em `profile.br.regimes` como comparação.

## 3. Contratos e bordas

```ts
// server/src/features/accounting/models/taxSimulation.ts — legado BR (escopo LEGADO_BR), mudança aditiva (F-SIM-23 a)
export interface LinhaPeriodo { tributo: keyof Componentes; periodo: string /* 'YYYY-MM' | 'YYYY-Tn' | 'YYYY' */; baseCents: bigint; devidoCents: bigint }
export interface CenarioRegime { /* …igual… */ linhas: LinhaPeriodo[] }              // novo; Σ linhas = componentes
export interface MesRegimeEntrada { /* …igual… */ remuneracaoCents?: bigint | null; folhaFatorRCents?: bigint | null } // 1.2

// server/src/features/accounting/paises/br/models/cenario/derivarMeses.ts — puro, sem I/O
export interface MesDerivado {
  competencia: string;
  servicoCents: bigint; revendaCents: bigint; naoUsoCents: bigint;
  cotaParteCents: bigint; cmvCents: bigint; insumoCents: bigint; comissaoCltCents: bigint;
  remuneracaoCents: bigint; fgtsCents: bigint; despesasCents: bigint; depreciacaoCents: bigint;
  servicoPorCTribNac: ReadonlyMap<string, bigint>;
}
export function derivarTipico(c: CenarioSimulacaoBr, encargos: EncargosFolha): Omit<MesDerivado, 'competencia'>;
export function derivarMeses(c: CenarioSimulacaoBr, encargos: EncargosFolha): { meses: MesDerivado[]; premissas: Assumption[] }; // 12, jan..dez
// Assumption = a do #1584 (F-SIM-16 a); códigos BR: FOLHA_SIMPLIFICADA, LAIR_SIMPLIFICADO, HISTORICO_ESTIMADO, VENCIMENTO_APROXIMADO, ISS_MAXIMO_LC116

// server/src/features/accounting/paises/br/models/cenario/simularCenario.ts — puro
export function simularCenario(c: CenarioSimulacaoBr, t: TabelasCenario): CenarioSaidaBr;
export interface TabelasCenario { linhas: readonly LinhaLegal[]; tabelaApuracao: TabelaApuracao; tabelaPisCofins: …; tabelaIbsCbs: …;
  tabelaCbsProvisoria: …; encargos: EncargosFolha; sublimiteCents: bigint; issAliquotaBp: number | null; parametersSha256: string }

// server/src/features/accounting/paises/br/services/CenarioSimulacaoService.ts
calcular(scope: AccountingScope, c: CenarioSimulacaoBr): Promise<CenarioSaidaBr>   // assertRead; fotografia; camposSemMotor; simularCenario
```

| Borda | Resposta |
|---|---|
| Dado antigo | Não há: a rota não grava nada e o legado mantém a saída (paridade do item 1.1). O `MesRegimeEntrada` antigo, sem os campos novos, cai no `folhaCents` |
| Repetição | A mesma chamada devolve o mesmo corpo, byte a byte (teste: duas chamadas, `toEqual`); `parametersSha256` só muda se a fotografia mudar |
| Concorrência | Sem estado: dois autores não se veem |
| Uso errado | Corpo fora do schema ⇒ 400 Zod; campo sem motor ⇒ 400 `CAMPO_SEM_MOTOR`; F-SIM-18 (a) ⇒ 400 `SERVICO_TIPICO_ZERO` com o mês; tabela sem linha vigente ⇒ o regime sai `available: false` com o motivo (como `taxSimulation.ts:291`), não 500 |
| Quem pode | `assertRead(scope)` pela policy de contabilidade (`TaxSimulationService.ts:441`); sem escopo ⇒ 403 |
| Contagem | Nenhum limite de taxa novo; o corpo é limitado pelo contrato (12 meses, 24 meses anteriores) |
| Limite que recusa × impresso | Recusa: `CAMPO_SEM_MOTOR`, `SERVICO_TIPICO_ZERO` e Zod. Só impresso: sublimite e limite da EPP (avisos, como `TaxSimulationService.ts:302-304`) |
| Efeito ao lado | Nenhum: sem auditoria (não grava), sem i18n novo no backend; mensagens em pt no aviso, como o simulador irmão |
| Formato gravado | Nenhum arquivo; o `.gen.ts` vem do PR-0 |

## 4. Forks — RATIFICADOS em 13/12/2026

### F-SIM-16 — Como `ValueWithSource` (cenário) e `LabeledValue` (#1584) se compõem (lacuna `L-20261213-041438-98ef`)

| Caminho | O que é | Custo |
|---|---|---|
| **(a) eixos ortogonais** | `origin` (`DEFAULT`/`ESTIMATED`/`ACTUAL`) diz **quem informou** o número e quão sólido ele é; alimenta a proveniência em bp e a faixa (PR-5). `Provenance` diz se a **entrada da função pura** veio do cenário (`FACT` = "dado do cenário", com emenda de JSDoc em `assessmentInput.ts`) ou foi **suposta pelo motor** (`ASSUMPTION`, com os códigos de premissa do item 1.12 e do 1.19). `UNVERIFIED` fica para o que o motor não conferiu (ISS nulo ⇒ máximo da LC 116). O grau de evidência do cenário é `FACTS_ONLY` ou `WITH_ASSUMPTIONS`, nunca `TIED_OUT` | uma frase de JSDoc no #1584 (ou no PR que entrar depois) e um teste que reprova `TIED_OUT` no cenário |
| (b) mapear um no outro | `ACTUAL` → `FACT` e os demais → `ASSUMPTION`, com uma premissa por campo | inunda a lista de premissas (um cenário típico tem mais de 60 valores `ESTIMATED`) e duplica a proveniência que o PR-5 mede em bp |
| (c) unificar os vocabulários | um tipo só | perde `DEFAULT` × `ESTIMATED`, exigido pelo F-SIM-6, ou `FACT` × `UNVERIFIED`, exigido pelo #1584 |

**Recomendação: (a).** Grau **inferido**: os dois vocabulários foram lidos, mas o uso de `UNVERIFIED` no #1584 só no
diff, sem consumidor na `main`. Os dois respondem a perguntas diferentes, e (a) não muda nenhum tipo já ratificado.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-17 — Onde se monta a entrada da função pura (coordenação com o montador único)

| Caminho | O que é | Custo |
|---|---|---|
| (a) montadores próprios do cenário | `derivarMeses` e `simularCenario` montam `MesRegimeEntrada` e as entradas de IRPJ/CSLL; um teste de paridade com o montador do #1584 no mesmo caso | duas montagens para o mesmo tributo; a paridade pega divergência, mas só no caso testado |
| **(b′) montagem pura compartilhada** | separar **ler** (escopo e razão, porta `assemble(scope, …)` do #1584) de **montar** (leituras → `AssembledInput`), com a parte pura em `paises/br/models/montagem/`. O montador lê e chama a montagem pura; o cenário chama a mesma montagem pura com as leituras derivadas. Quem entrar primeiro cria a função; o outro consome | exige coordenar com os PR-2 e PR-3 do BRIEF do montador; a porta do #1584 não muda |

**Recomendação: (b′).** Grau **inferido**: a porta exige `AccountingScope` e razão, que o cenário não tem (lido no diff),
e a separação não foi testada. É a estrutural: uma regra de montagem por tributo. Se o dono preferir não acoplar os
dois nós agora, (a) com o teste de paridade é a versão incremental. Coordenação na caixa (lacuna nova, §8).

**Ratificado (13/12):** (b′), na recomendação.

### F-SIM-18 — `MONTH_BY_MONTH` com serviço do mês > 0 e serviço típico = 0

| Caminho | O que é |
|---|---|
| **(a) recusar** | 400 `SERVICO_TIPICO_ZERO` com o mês: sem típico, não há k para escalar insumo, comissão e revenda |
| (b) seguir a página | insumo e comissão sem escala (`escalaMes` em `:1119-1124` não escala com típico 0) e revenda vazia = típico de revenda; o mês informado sai sem custo variável |
| (c) escalar pelo preço médio dos serviços | precisa de regra que a página não tem |

**Recomendação: (a).** Grau **verificado** (código da página lido). (b) gera mês com receita e sem custo variável, e o
LAIR do Real sai inflado sem aviso.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-19 — Folha no PR-1, antes do PR-2

| Caminho | O que é |
|---|---|
| **(a) folha simplificada como premissa declarada** | salário + comissão CLT + pró-labore, FGTS pela linha legal, CPP pelo `patronalBp`; sem 13º, sem férias, sem rescisão; premissa `FOLHA_SIMPLIFICADA` na saída |
| (b) PR-2 antes do PR-1 | o PR-1 espera a folha inteira (PR-2a cria funções no DP, PR-2b depende da ponte PR-P0) |
| (c) sem folha | fator r e CPP errados; o Simples do salão (Anexo III × V pelo fator r) muda de anexo |

**Recomendação: (a).** A folha mexe no fator r e no anexo. Se ela ficar de fora, a comparação de regimes perde o sentido. A
premissa diz o que falta, e o PR-2b a retira.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-21 — O que é "preenchido" para o `CAMPO_SEM_MOTOR`

| Caminho | O que é |
|---|---|
| **(a) valor diferente do neutro** | `0`, lista vazia e `null` não disparam; qualquer outro valor dispara. O FE pode mandar o formulário inteiro com os neutros |
| (b) tornar opcional todo campo sem motor | o contrato do PR-0 muda (snapshot e `.gen.ts`), contra o F-SIM-14 (a) |

**Recomendação: (a).** Mantém o contrato do PR-0 e o FE simples. O mapa do item 1.15 diz o neutro de cada caminho.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-23 — Reuso de `simularRegimeAno` pelo cenário

| Caminho | O que é | Custo |
|---|---|---|
| **(a) extrair por período e somar** | `cenarioSimples/Presumido/Real` devolvem as linhas de cada período; o legado soma; o cenário usa as linhas. Os campos novos do `MesRegimeEntrada` são opcionais | edita o legado (`taxSimulation.ts`, previsto no PR-0 §9.2) com paridade |
| (b) funções novas na borda | o cenário chama `apurar`, `apurarPresumidoTrimestral` e `apurarRealTrimestral` direto | duas máquinas de regime: a mesma correção (sublimite, Anexo IV, CPP) precisa ir aos dois lugares |

**Recomendação: (a).** Grau **verificado** (`taxSimulation.ts:263-389` lido). Uma regra por regime; a paridade prova que o legado não mudou.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-24 — `months[i].expenses` substitui ou soma às despesas típicas

| Caminho | O que é |
|---|---|
| **(a) substitui** | a camada 2 é "o que o usuário abriu" daquele mês; vale a lista do mês, como o serviço informado no `MONTH_BY_MONTH` substitui o típico |
| (b) soma | a camada 2 é "despesa extra do mês"; para tirar uma despesa típica num mês o usuário não tem como |

**Recomendação: (a).** Grau **inferido** (F-SIM-3 c fala em camadas, sem dizer se a de baixo some). Com (a), a despesa
eventual vira "típicas + a extra" no FE, que copia a lista.

**Ratificado (13/12):** (a), na recomendação.

## 5. Critérios de aceite (DoR)

Camada: unit para 1a, 1c e 1d (`npx jest <caminho> --selectProjects unit`); integração `--runInBand` para a rota do 1b.

- [ ] **Dado** `cenarioSalaoMinimo` em `EQUAL`, **quando** `derivarMeses` roda, **então** os 12 meses têm o mesmo serviço,
      a mesma revenda e o mesmo insumo do típico, e a soma do ano é 12 × o típico, ao centavo.
- [ ] **Dado** `SEASONAL` com dezembro 14 000 bp, julho 0 e o resto `null`, **quando** `derivarMeses` roda, **então**
      dezembro = `mulBp(típico, 14 000)`, julho tem serviço, revenda, insumo e comissão 0 com o salário e as despesas
      inalterados, e os outros 10 meses = típico.
- [ ] **Dado** `MONTH_BY_MONTH` com serviço de março = 2 × típico e revenda de março `null`, **quando** `derivarMeses` roda,
      **então** a revenda, o insumo e a comissão de março são 2 × os típicos (por `arred`), e um mês `null` repete o típico.
- [ ] **Dado** serviço típico 0 e `serviceRevenue[4]` > 0, **quando** a rota recebe o cenário, **então** responde 400
      `SERVICO_TIPICO_ZERO` com `period = 2027-05` (F-SIM-18 a).
- [ ] **Dado** `profile.br.regimes = ['SIMPLES']` e um evento `HIRE`, **quando** a rota recebe o cenário antes do PR-2b,
      **então** responde 400 `CAMPO_SEM_MOTOR` com `path = events[0]` e `pr = 'PR-2b'`; com `events = []`, responde 200.
- [ ] Os testes de `taxSimulation` que já existem passam sem editar uma asserção, e Σ `linhas` = `componentes` em cada regime (1.1).
- [ ] A rota responde 200 com um corpo que passa no `CenarioSaidaBrSchema.parse`, e o número de linhas das tabelas do banco
      é o mesmo antes e depois da chamada (1.13).

**Não funcional:** `simularCenario` com 3 regimes e 12 meses termina em menos de 150 ms no p95 de 50 execuções (unit,
máquina local), e a rota em menos de 400 ms no p95 de 20 chamadas (integração, SQLite de teste). Cada parte fica abaixo
de 15 arquivos e 800 linhas (§7).

## 6. Fora de escopo

- 13º, férias, rescisão, eventos de folha e encargos por pessoa (PR-2); `events[]` volta 400 `CAMPO_SEM_MOTOR`.
- Créditos de CBS/IBS e de PIS/COFINS, ICMS da revenda e `months[].purchases` (PR-3).
- Vencimento real de cada tributo, caixa, DRE e balanço (PR-4); até lá, `dueDate` aproximado com aviso.
- Faixa, proveniência em bp e sensibilidade (PR-5); até lá, `taxBurdenRangeCents: null`, `provenance` contado só pelos `origin` e `sensitivity: []`.
- `SIMPLES_IBS_CBS_REGULAR` (pendências externas 7064 e a3a5).
- Tela (FE-INCR), importação (PR-6), gravar o cenário (F-SIM-2 a).

## 7. Fases, tamanho e handoff

| Parte | Itens | Arquivos (criar/editar) | Estimativa | Revisão deve provar |
|---|---|---|---|---|
| **1a** | 1.1–1.12 | `models/taxSimulation.ts`, `models/__tests__/taxSimulation.test.ts`, `BR/models/cenario/derivarMeses.ts` + teste, `BR/models/cenario/simularCenario.ts` + teste, `BR/dtos/__tests__/fixtures/cenarioSalao*.ts` (edita os do PR-0) | 7 arquivos, ~690 linhas | paridade do legado; 3 modos; Simples ao centavo da página |
| **1b** | 1.13–1.17 | `BR/services/CenarioSimulacaoService.ts` + teste, `BR/models/cenario/camposSemMotor.ts` + teste, `controllers/cenarioSimulacaoController.ts`, `lib/factory.ts`, `routes/accounting.ts`, `routes/docs/accounting.cenario-simulacao.paths.ts`, `routes/docs.paths.ts`, `__tests__/openapi-paths.test.ts`, teste de integração da rota (`openapi.json` é gerado e não conta) | 11 arquivos, ~560 linhas | não grava nada; 400 por linha do mapa; saída passa no schema |
| **1c** | 1.18–1.21 | `BR/models/cenario/lairCenario.ts` + teste, `simularCenario.ts` + teste, `camposSemMotor.ts` + teste | 6 arquivos, ~620 linhas | LAIR item a item; compensação de 30% com saldo transportado |
| **1d** | 1.22–1.24 | `BR/models/cenario/realAnualCenario.ts` + teste, `simularCenario.ts` + teste, `camposSemMotor.ts` + teste | 6 arquivos, ~640 linhas | cadeia de `MesConfirmado`; ajuste anual; adicional de R$ 240 mil |

`BR` = `server/src/features/accounting/paises/br`. Cada parte é um PR e uma sessão. A sessão fecha com handoff ao abrir o PR.

## 8. Pendente de validação externa / insumos ausentes / achados

- **Pendente:** `SIMPLES_IBS_CBS_REGULAR` (lacunas `7064` e `a3a5`, com o dono).
- **Pendente:** a cota-parte do parceiro na base de CBS/IBS do Presumido e do Real (dossiês `salao-sr27-base-cbs-parceiro-sem-cnpj` e `nfse-2027-salao-parceiro-cbs-ibs`: só sai da base com documento em nome do parceiro, `tpAjusteBC`).
  - O 1c segue o legado e tributa a receita inteira, com o aviso `COTA_PARCEIRO_NA_BASE_CBS_IBS`.
  - A regra fica com o PR-3b.
- **Insumo ausente:** a ficha da página congelada (F-SIM-8). O oráculo do item 1.11 é a página no estado de hoje, com os números anotados na fixture.
- **Achado (já na caixa: `L-20261121-193957-8ae3`, §9):** no legado, o mesmo `folhaCents` é base do fator r (folha com encargos, LC 123 art. 18 § 24) e da CPP (remuneração, Lei 8.212 art. 22 I).
  - A CPP do Presumido e do Real sai sobre a folha com encargos quando o histórico do Simples traz a folha do fator r (`taxSimulation.ts:226`, `:286`).
  - O item 1.2 abre o caminho, mas corrigir o legado é outro PR.
- **Coordenação (lacunas novas, §9):** F-SIM-17 com o BRIEF do montador único.

## 9. Lacunas registradas por este BRIEF

| Id | O quê | Estado |
|---|---|---|
| `L-20261213-041438-98ef` | `ValueWithSource` × `LabeledValue` sem regra de composição | resolvida: F-SIM-16 (a) ratificado em 13/12 |
| `L-20261213-044134-8b7b` | F-SIM-17 (b′) exige que o montador único separe ler de montar | aberta, filha da 98ef: coordenar com o montador único (F-SIM-17 b′ ratificado) |
| `L-20261121-193957-8ae3` (antiga) | mesma `folhaCents` como base da CPP e do fator r no legado | aberta; os campos `remuneracaoCents` e `folhaFatorRCents` do 1a dão o caminho, e o legado só muda quando quem monta a entrada passar os dois |

As lacunas dos outros BRIEFs do nó estão nas §§ de cada um e na nota de passagem.

## 10. Dependências de merge

- `BE-INCR-SIMULACAO-CENARIO PR-0` · antes · o 1a importa `CenarioSimulacaoBrSchema` e as fixtures.
- `PR #1584 (montador único)` · antes do 1a · `Assumption` e `AssembledInput` vêm dele (F-SIM-16). Se ele não entrar, o 1a declara um `Assumption` local com a mesma forma e o PR que entrar depois une os dois.
- `PR-1a` · antes · do 1b (a rota chama `simularCenario`).
- `PR-1b` · antes · do 1c e do 1d (o mapa `CAMPO_SEM_MOTOR` perde as linhas `PRESUMIDO` e `REAL_*`).
- `BRIEF do montador único, PR-2 e PR-3` · junto (F-SIM-17 b′) · quem entrar primeiro cria `paises/br/models/montagem/`; se os dois criarem, há duas montagens.

## 11. Write-set

- **Criar:** `server/src/features/accounting/paises/br/models/cenario/{derivarMeses,simularCenario,camposSemMotor,lairCenario,realAnualCenario}.ts` com os testes em `__tests__/`; `server/src/features/accounting/paises/br/services/CenarioSimulacaoService.ts` + teste; `server/src/controllers/cenarioSimulacaoController.ts`; `server/src/routes/docs/accounting.cenario-simulacao.paths.ts`; teste de integração da rota.
- **Editar:** `server/src/features/accounting/models/taxSimulation.ts` e o teste dele; as fixtures do PR-0.
- **Registros (PAR-001):** `server/src/lib/factory.ts`, `server/src/routes/accounting.ts`, `server/src/routes/docs.paths.ts`, `server/public/openapi.json`, `server/src/__tests__/openapi-paths.test.ts`.
