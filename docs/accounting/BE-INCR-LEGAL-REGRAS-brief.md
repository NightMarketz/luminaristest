# BE-INCR-LEGAL-REGRAS — BRIEF: regra legal com variantes de código por vigência (F-ML-0 = b)

**Estado:** reescrito em 13/12/2026 pela `sessao-planejamento`, depois da decisão do dono sobre o F-ML-0
([[D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA]]). **Forks F-VIG-1..6: Ratificados (13/12/2026)**, dono, no questionário da sessão que coordena (§6). Não é `executa`.
**Nó:** [[LEGAL-REGRAS]] (plataforma; continuação do [[LEGAL-PARAMS]]). **Escopo:** backend. Nenhuma tela.
**O que este texto substitui:** o BRIEF de 14–15/11 (motor de leis: `Expr` em `LEI_REGRA`, itens ML-1..27, PR-0..PR-5).
Os forks F-ML-1..14 ficam registrados no Anexo A como **superados**; o texto integral anterior está em
`git show a7df85c30:docs/accounting/BE-INCR-LEGAL-REGRAS-brief.md`.

## 0. Autorização e o que muda

**Autorização (dono, chat, 13/12/2026):** *"(b) Versões por vigência"*, resposta à pergunta do §0.2 do BRIEF anterior,
*"em 2027, quem escreve uma mudança de regra — um agente num PR, ou uma pessoa publicando pela API ou por uma tela, sem
deploy?"*. A resposta, na prática: **um agente, num PR**. Registro: [[D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA]].
Antes dela: [[D-2026-11-14-MOTOR-DE-LEIS]] (direção e nó, 14/11), que esta decisão **emenda**.

**Cobre exatamente o item?** Cobre reescrever o BRIEF e atualizar o nó e a decisão de 14/11. **Não cobre:** o `executa`
(forks da §6 ratificados + `executa` do dono, `D-2026-10-28-FLUXO-AUTONOMO`); o código da licença-paternidade (F3 do
[[PES-4]], sem BRIEF); a varredura das datas de lei em código (lacuna `L-20261114-222632-675c`).

**O que a decisão muda:**
- **F-ML-1 a F-ML-14 caem.** Eram desenho do motor (opção a). Ficam no Anexo A como `SUPERADO (F-ML-0 = b, 13/12)`.
- **A direção de 14/11 fica emendada.** *"Modificar apenas as leis"* passa a significar **"a lei muda num lugar só, com
  data e prova de qual versão rodou"**. O lugar é o PR: a função nova, tipada, com teste, e a data publicada como linha.
- **F-DP-5 / F-PES-9 (a) voltam a valer por inteiro** (dono, 02/11 e 12/10: *"Código + CCT como dado"*). A reabertura de
  14/11 cai junto com o motor. O limite declarado no BRIEF do F2 do DP §0.1 (*"lei que traga uma regra de forma nova
  ainda pede PR de código com teste"*) volta a ser a regra, agora com data e prova.
- **Não nasce:** tabela `LEI_REGRA`, `Expr`, interpretador, vocabulário por domínio (`DOMINIOS_DE_REGRA`), rota
  `simular`, registro de recálculo por domínio, `ADR-MOTOR-DE-LEIS.md`.

**Fronteiras que seguem (não se reabrem):** [[R-motor-regras]] e [[R-motor-dominio]] (`ADR-DOMAIN-MOTOR-rejected.md`):
o ajudante é uma função pura que escolhe outra função; não lança, não orquestra, não tem fila. Fronteira DynamicTable ×
Prisma: só regra que a lei desenha. `ADR-PERSISTENCE-BOUNDARY…md` linha 27 (*"regra legal codificada com tipo em
compilação"*): atendida. [[ADR-PAIS-NA-BORDA]]: o ajudante é conceito universal (centro, nome em inglês); cada variante de
lei brasileira é instância (borda).

### 0.1 Gatilho para reabrir a opção (a)

O motor só volta à mesa quando existirem as **duas** coisas, com nome e data:
1. **Quem publique regra sem PR:** uma tela ou um papel no sistema (contador, administrador) que altere a forma de uma regra
   sem deploy; e
2. **Um conferente que não seja o autor:** pessoa ou oráculo que confira a regra publicada antes de ela valer.

Uma só das duas não reabre. Quem notar as duas abre fork novo no nó, citando este parágrafo; o Anexo A guarda o desenho
que serve de ponto de partida. Até lá, nenhuma variante interpreta regra publicada como dado.

## 1. O que existe (conferido no código em 13/12/2026)

| Peça | Onde | Grau | Papel aqui |
|---|---|---|---|
| `LegalParameter`: valor, `fonte`, `fonteSha256`, vigência date-only, `DRAFT→PUBLISHED→REVOKED`; leitor "ausente ⇒ erro" (`ParametroLegalAusenteError`, `linhasEmVigor`) | `features/legalParameters/models/legalParameter.ts` | lido | Hospeda as datas de troca; erro reusado |
| **Padrão MARCO** — tabela `MARCO_LEGAL` (dono, 24/11, Onda 3.2 fatia 4: *"chave = nome do marco, valorTexto = data, `fonte` obrigatória"*). 4 marcos; `linhaDoMarco` devolve a linha "para a proveniência"; o lookup **não** filtra pela data do fato | `features/accounting/models/marcoLegal.ts:1-48` | lido | A data da troca já é dado: o ajudante lê dela (F-VIG-1) |
| Consumidores do MARCO | `simplesCalc.ts`, `issTransicao.ts`, `taxOptimization.ts`, `CompanyFiscalProfileService.ts`, `SimplesApuracaoService.ts:531` e `:1281`, `SimplesEntradasService.ts` | localizado; só `simplesCalc` e o `:531` lidos | PR-4 classifica (F-VIG-6) |
| **Padrão FORMA** — a linha nomeia a forma: `FOLHA_REGRA_CHAVES_TEXTO` com `SALARIO_HORA_DIVISOR`, `ARREDONDAMENTO_INSS`, `ARREDONDAMENTO`; as formas são código, a escolha é `valorTexto` com vigência; a prova cita a linha (`fonteLp`) | `legalParameters/models/formatoLinha.ts:144-152`; `dp/models/regrasFolha.ts:47-49, 97-99`; `dp/models/folha/salario.ts:20-29`, `encargos.ts:20`, `afastamento.ts:44` | lido | Segundo seletor do ajudante (F-VIG-4) |
| **Padrão LITERAL** — 11 constantes e 23 comparações de data de lei em código fiscal | lacuna `L-20261114-222632-675c` | localizado | Fora deste BRIEF (§8) |
| Proveniência numérica: `parametrosIds` + `parametrosSha256` nas apurações | `withholdingCalc.ts:91`, `ITaxAssessmentRepository.ts:24`, `taxAssessmentMemoExport.ts:31`, `IbsCbsAssessmentService.ts:235` | lido (as linhas) | A proveniência da variante vai ao lado (F-VIG-3) |
| Fila de recálculo: `familiasDaLinha` devolve `[]` para tabela que não conhece, e `MARCO_LEGAL` não está no `switch` | `accounting/services/TaxAssessmentRecalcService.ts:39-55` | lido | Publicar marco novo não avisa ninguém hoje (F-VIG-5) |
| `fast-check` já é dependência | `server/package.json:107` | lido | Teste de propriedade sem dependência nova |

### 1.1 Os três casos de forma conhecidos, conferidos

| Caso | Onde está | Como é hoje | O que falta |
|---|---|---|---|
| **Janela do RBT12** (LC 123 art. 18 §1º × LC 214 art. 517) | `accounting/models/simplesCalc.ts:182-204` (`Janela`, `janelaRbt12` em `:200`), chamada em `:224` e em `SimplesApuracaoService.ts:531`; teste `__tests__/marcoLegalVirada.test.ts:49-63` | As duas formas num `if` da mesma função; a **data** já é a linha `MARCO_LEGAL/INICIO_LC214_RBT12` (o literal `INICIO_LC214 = '2027-01'` citado na lacuna `L-20261114-214052-b25f` não existe mais); a saída tem a etiqueta `regra` | As duas formas como funções separadas, o ajudante e a proveniência com o id da linha do marco (PR-1). Fecha a `b25f` |
| **Divisor do salário-hora depois da EC 141** | `dp/models/folha/salario.ts:20-29` (`divisorHoras`); linha `FOLHA_REGRA/SALARIO_HORA_DIVISOR`, `DIAS_DE_TRABALHO_DA_ESCALA` desde 2026-12-16 (F-DPF-1, dono, 06/11) | Padrão FORMA: já tem data (vigência da linha) e prova (`fonteLp`). O piso proporcional (`variaveis.ts:113-128`, EC 141 art. 2º) é **número** (`JORNADA_LIMITE_SEMANAL_MIN`), não forma | Só a proveniência no formato comum, se F-VIG-4 (a) (PR-2) |
| **Licença e salário-paternidade** (Lei 15.371/2026, vigência 01/01/2027) | **Nenhum código**: `grep -i paternidade server/src` só acha fixtures da ECF. Planejado no F3 do [[PES-4]] ([[D-2026-11-14-DP-ESCOPO-LACUNAS-2]], G1), sem BRIEF | Os 10/15/20 dias são **número** (`LegalParameter` por vigência). A parte de **forma** (*inferido* do registro G1: Lei 8.213 arts. 73-A a 73-H, Lei 8.212 art. 28 §9º a, CLT 473) é quem paga e como entra na base | Nasce no F3 já com o ajudante (VG-11). Conteúdo legal fica para o BRIEF do F3 (§7) |

**Quarto caso possível, não lido:** a Res. CGSN 196 muda quem recebe o excesso do ISS (observação no
`BE-INCR-SIMPLES-CGSN-196-brief.md:360`), em execução no PR #1578 (aberto). Entra na classificação do PR-4.

## 2. Checklist de comportamentos (cada um testável isoladamente)

Convenções: datas date-only `YYYY-MM-DD` (calendário validado, não só regex); nenhum `Date` na proveniência; funções
puras; nomes do centro em inglês (ADR-PAIS-NA-BORDA R1; `porVigencia` é o nome de plano do ajudante).

**A. Centro: o ajudante (PR-0)**
- **VG-1.** `defineDatedRule(ruleKey, { baseline, variants })` monta a regra e a valida **na definição** (ao importar o
  módulo): `ruleKey` em `UPPER_SNAKE`; `id` de variante único na regra; exatamente uma `baseline` (vale antes de toda
  troca); toda variante não-base tem `switch` (F-VIG-1) e `source` não vazio; chave de `switch` repetida na mesma regra é
  recusada. Violação ⇒ `DatedRuleDefinitionError` com `ruleKey` e o motivo. Uma definição inválida derruba o teste e o
  boot, nunca o cálculo em produção.
- **VG-2.** `pickByDate(rule, effectiveDate, switches)` devolve `{ impl, provenance }`: a variante cuja data de troca
  resolvida é a **maior** que seja `<= effectiveDate`; nenhuma ⇒ a `baseline`. `switches` é o mapa
  `{ [switchKey]: { date, lineId } }` que o consumidor monta da fotografia; o ajudante não lê banco nem relógio.
- **VG-3.** Chave de troca da regra sem entrada em `switches` ⇒ `ParametroLegalAusenteError` (400
  `PARAMETRO_LEGAL_AUSENTE`) com a chave; **nunca** cai na `baseline` por falta de dado.
- **VG-4.** Datas resolvidas que não crescem na ordem declarada das variantes, ou duas iguais ⇒
  `DatedRuleOrderError` (400 `VIGENCIA_FORA_DE_ORDEM`) com as duas chaves e datas. É dado publicado incoerente (marco
  prorrogado para depois do seguinte): falha fechado.
- **VG-5.** `pickByName(rule, line)` (F-VIG-4 a, ratificado): escolhe a variante cujo `id` é o `valorTexto` da linha de forma;
  `id` desconhecido ⇒ `DatedRuleDefinitionError` (o `formatoLinha` já recusa no `publish`; isto é a defesa em
  profundidade). A proveniência tem o mesmo formato do VG-6.
- **VG-6.** `provenance` = `RuleVariantProvenance` (§3.1): regra, variante, `source`, data de troca usada (ou `null` na
  base), data de efeito e **os ids de todas as linhas consultadas** — também quando a escolha foi a `baseline` (a linha
  provou que ainda era antes). Serializável em JSON, sem campo opcional ambíguo.
- **VG-7.** Determinismo e monotonia, por propriedade (`fast-check`, 1 000 execuções): mesma entrada ⇒ saída igual em
  profundidade; para `d1 <= d2`, o índice da variante em `d1` é `<=` ao de `d2`; antes da primeira troca é sempre a base.

**B. Consumidores brasileiros**
- **VG-8 (PR-1, fecha a `b25f`).** A janela do RBT12 vira regra `SIMPLES_RBT12_WINDOW`: `baseline` = função
  `rbt12WindowLc123` (id `LC123-art18-§1`, `source` `LC 123/2006 art. 18 §1º; Res. CGSN 140 art. 22 §1º`), variante
  `rbt12WindowLc214` (id `LC214-art517`, `source` `LC 214/2025 art. 517 (efeitos: art. 544 III)`, `switch`
  `INICIO_LC214_RBT12`). Os **ids** são os valores atuais de `Janela.regra`, para que nada que já leia a etiqueta mude.
  As funções ficam em `simplesCalc.ts` (F-VIG-2). A semântica "o mês da data do marco" (`inicioLc214Competencia`) é
  preservada: o consumidor passa como data de troca o 1º dia do mês do marco e como data de efeito o 1º dia da
  competência.
- **VG-9 (PR-1).** `janelaRbt12` passa a devolver também `provenance`; a assinatura recebe o mapa de trocas (com o
  `lineId`) em vez da string de competência. Os chamadores (`simplesCalc.ts:224`, `SimplesApuracaoService.ts:531`) montam
  o mapa com `linhaDoMarco`. Onde a saída já é gravada, a proveniência vai junto (F-VIG-3).
- **VG-10 (PR-2; F-VIG-4 a, ratificado).** As três linhas de forma do DP (`SALARIO_HORA_DIVISOR`, `ARREDONDAMENTO_INSS`,
  `ARREDONDAMENTO`) passam pelo `pickByName`; as funções de cada forma continuam onde estão; a prova (`CalcNode`) ganha a
  proveniência no formato comum. Valor e texto da prova não mudam.
- **VG-11 (regra para o F3, sem código aqui).** A licença e o salário-paternidade da Lei 15.371 nascem com o ajudante:
  número em `LegalParameter`; forma nova como variante datada com troca em `MARCO_LEGAL` (ou linha de forma, se a forma
  for escolha e não data da lei). O BRIEF do F3 cita este item.

**C. Retroativo**
- **VG-12.** Cálculo antigo roda com a variante da época: quem reexecuta a função pura com a **fotografia guardada**
  obtém a mesma variante e a mesma proveniência, mesmo que o marco tenha sido substituído depois. Teste: fotografia
  antiga (marco 2027-01-01) × fotografia nova (marco 2028-01-01) para a competência 2027-03 ⇒ `LC214-art517` × `LC123-art18-§1`.
- **VG-13.** Recalcular com regra nova é **ação explícita**: nenhum consumidor troca a variante de um resultado gravado
  sem o caminho de recálculo que já existe para ele. Publicar ou revogar linha de `MARCO_LEGAL` não recalcula nada
  sozinho; o aviso é o F-VIG-5.

**D. Equivalência (vale para toda adoção)**
- **VG-14.** Todo PR de adoção grava, **antes** de mexer no código, uma tabela-ouro gerada pela função atual e prova que a
  função nova devolve o mesmo valor, campo a campo, para todas as datas anteriores à vigência nova; a única diferença
  aceita é o campo `provenance` novo. Grade do PR-1: competências 2020-01..2031-12 (144) × marcos {2027-01-01,
  2027-01-15, 2028-01-01} = 432 casos. O teste de virada que já existe (`marcoLegalVirada.test.ts`) passa sem edição.

**E. Superfície e documentação**
- **VG-15.** Glossário do `ADR-PAIS-NA-BORDA.md` §2 ganha `DatedRule`, `DatedVariant`, `RuleVariantProvenance`
  (`features/legalParameters/models/datedRule.ts`), e a linha 268 deixa de dizer "F-ML-0 pendente". Nenhum ADR novo,
  nenhuma regra nova no `check:arch`, nenhuma rota, nenhum `eventType`, nenhuma migração de schema.
- **VG-16.** Regra de revisão (por leitura, não mecanizada): variante nova de lei **não** compara data literal em código;
  a troca vem de `MARCO_LEGAL` ou de linha de forma. O corpo do PR diz, por arquivo novo, se é centro ou borda.

## Critérios de aceite (DoR)

1. **Dado** a regra `SIMPLES_RBT12_WINDOW` e a fotografia com `MARCO_LEGAL/INICIO_LC214_RBT12 = 2027-01-01` (linha `L1`),
   **quando** `janelaRbt12` roda para a competência `2026-12`, **então** a janela é `{ de: '2025-12', ate: '2026-11',
   regra: 'LC123-art18-§1' }` e `provenance` = `{ rule: 'SIMPLES_RBT12_WINDOW', variant: 'LC123-art18-§1', switchDate:
   null, effectiveDate: '2026-12-01', lineIds: ['L1'], … }` — *Verificação:* `*.test.ts` (unit)
2. **Dado** a mesma fotografia, **quando** a competência é `2027-01`, **então** a janela é `{ de: '2025-12', ate:
   '2026-11', regra: 'LC214-art517' }` e `provenance.variant = 'LC214-art517'`, `switchDate = '2027-01-01'`,
   `lineIds = ['L1']` — *Verificação:* `*.test.ts` (unit)
3. **Dado** a tabela-ouro gerada pela `janelaRbt12` atual antes do PR-1, **quando** a função nova roda nos 432 casos do
   VG-14 (inclusive o marco no meio do mês, `2027-01-15`), **então** `de`, `ate` e `regra` são iguais em 432 de 432 —
   *Verificação:* `*.test.ts` (unit)
4. **Dado** uma fotografia **sem** linha `INICIO_LC214_RBT12`, **quando** qualquer competência é calculada, **então** sai
   `ParametroLegalAusenteError` (400 `PARAMETRO_LEGAL_AUSENTE`) com a chave do marco e nenhuma janela é devolvida —
   *Verificação:* `*.test.ts` (unit) e `*.integration.test.ts` da apuração do Simples (resposta 400, nada gravado)
5. **Dado** uma regra com duas variantes cujas trocas resolvem para `2028-01-01` e `2027-01-01`, nessa ordem, **quando**
   `pickByDate` roda, **então** sai `DatedRuleOrderError` (`VIGENCIA_FORA_DE_ORDEM`) com as duas chaves; e **dado** uma
   definição com duas `baseline` ou `id` repetido, **quando** o módulo é importado, **então** sai
   `DatedRuleDefinitionError` — *Verificação:* `*.test.ts` (unit)
6. **Dado** uma fotografia antiga (marco 2027-01-01) e uma nova (marco 2028-01-01), **quando** a competência 2027-03 é
   reexecutada com cada uma, **então** a antiga devolve `LC214-art517` e a nova `LC123-art18-§1`, e a mesma chamada
   repetida devolve saída igual em profundidade — *Verificação:* `*.test.ts` (unit)
7. **Dado** a linha `SALARIO_HORA_DIVISOR = DIAS_DE_TRABALHO_DA_ESCALA` e as escalas dos goldens do F2, **quando**
   `divisorHoras` roda pelo `pickByName` (PR-2), **então** a fração é igual à de antes em 100% dos
   goldens e a prova traz `variant = 'DIAS_DE_TRABALHO_DA_ESCALA'` com o id da linha — *Verificação:* `*.test.ts` (unit)

- [ ] O arquivo `datedRule.ts` não importa nada fora de `features/legalParameters/models/` (nem `paises/`, nem
  `features/accounting`) — *Verificação:* `npm run check:arch` sem violação nova + leitura no PR
- [ ] Nenhuma migração Prisma, rota, `eventType` ou entrada de OpenAPI nova nos PR-0..PR-2 — *Verificação:* diff do PR
  (lista de arquivos)

- [ ] **Não funcional:** equivalência 432/432 no PR-1 e 100% dos goldens no PR-2; propriedade VG-7 com 1 000 execuções e
  0 falhas; `datedRule.ts` ≤ 150 linhas e 0 dependência nova no `package.json`; cada PR ≤ 15 arquivos e ≤ 800 linhas
  (tabela-ouro gerada fora da conta) — *Verificação:* `npx jest <caminho> --selectProjects unit` e `git diff --stat`

## Fora de escopo

- O motor de leis (opção a do F-ML-0): `LEI_REGRA`, `Expr`, interpretador, vocabulário por domínio, rota `simular`,
  `ADR-MOTOR-DE-LEIS.md`. Só volta pelo gatilho do §0.1.
- O código da licença e do salário-paternidade (F3 do [[PES-4]]): aqui só a regra VG-11.
- A varredura das 11 constantes e 23 comparações de data de lei em código fiscal (`L-20261114-222632-675c`); o PR-4
  só cobre quem já lê `MARCO_LEGAL`.
- Mostrar a proveniência na tela, no PDF da memória ou no export (`taxAssessmentMemoExport.ts`).
- Regra nova no `check:arch` para proibir data literal: a VG-16 é regra de revisão por leitura.
- Mover o legado brasileiro para `paises/br/` (fatias do [[ADR-PAIS-NA-BORDA]]).
- Convenção coletiva e rubrica da empresa (variam por cliente; seguem em `DpConvencaoParametro` e no catálogo em código).

## 3. Contratos (esboço materializável)

### 3.1 Centro — `server/src/features/legalParameters/models/datedRule.ts`

```ts
export type IsoDate = string; // 'YYYY-MM-DD', calendário validado

export interface DatedVariant<F> {
  readonly id: string;        // estável; gravado na proveniência (ex.: 'LC214-art517')
  readonly impl: F;           // função TypeScript tipada da forma
  readonly source: string;    // norma + artigo (ex.: 'LC 214/2025 art. 517')
}
export interface SwitchedVariant<F> extends DatedVariant<F> {
  readonly switch: string;    // F-VIG-1 (b): chave de MARCO_LEGAL; o valor vem da fotografia
}
export interface DatedRule<F> {
  readonly ruleKey: string;                          // 'SIMPLES_RBT12_WINDOW'
  readonly baseline: DatedVariant<F>;
  readonly variants: readonly SwitchedVariant<F>[];  // em ordem de troca
}
export interface ResolvedSwitch { readonly date: IsoDate; readonly lineId: string }

export interface RuleVariantProvenance {
  readonly rule: string;
  readonly variant: string;
  readonly source: string;
  readonly switchDate: IsoDate | null;  // null = baseline
  readonly effectiveDate: IsoDate;
  readonly lineIds: readonly string[];  // todas as linhas consultadas, ordenadas
}

export function defineDatedRule<F>(ruleKey: string, def: { baseline: DatedVariant<F>; variants: readonly SwitchedVariant<F>[] }): DatedRule<F>;
export function pickByDate<F>(rule: DatedRule<F>, effectiveDate: IsoDate, switches: Readonly<Record<string, ResolvedSwitch>>): { impl: F; provenance: RuleVariantProvenance };
export function pickByName<F>(rule: DatedRule<F>, line: { id: string; valorTexto: string; vigenteDesde: IsoDate }, effectiveDate: IsoDate): { impl: F; provenance: RuleVariantProvenance }; // F-VIG-4 (a), ratificado

export class DatedRuleDefinitionError extends Error {}   // programação: derruba teste e boot
export class DatedRuleOrderError extends Error {}        // dado publicado incoerente: 400 VIGENCIA_FORA_DE_ORDEM
// chave de troca ausente: ParametroLegalAusenteError (legalParameter.ts), 400 PARAMETRO_LEGAL_AUSENTE
```

### 3.2 Borda (legado BR) — janela do RBT12, em `accounting/models/simplesCalc.ts`

```ts
export const SIMPLES_RBT12_WINDOW = defineDatedRule<(comp: string) => Omit<Janela, 'regra'>>('SIMPLES_RBT12_WINDOW', {
  baseline: { id: 'LC123-art18-§1', impl: rbt12WindowLc123, source: 'LC 123/2006 art. 18 §1º; Res. CGSN 140 art. 22 §1º' },
  variants: [{ id: 'LC214-art517', impl: rbt12WindowLc214, source: 'LC 214/2025 art. 517 (efeitos: art. 544 III)', switch: 'INICIO_LC214_RBT12' }],
});
export function janelaRbt12(comp: string, switches: Readonly<Record<string, ResolvedSwitch>>): Janela & { provenance: RuleVariantProvenance };
// o chamador monta: { INICIO_LC214_RBT12: { date: `${linha.valorTexto.slice(0, 7)}-01`, lineId: linha.id } } com linhaDoMarco(...)
```

### 3.3 Códigos de erro

`PARAMETRO_LEGAL_AUSENTE` (existe: `ParametroLegalAusenteError` estende `SemLinhaVigenteError` → `ValidationError`, 400,
`legalParameter.ts:227-245`). `VIGENCIA_FORA_DE_ORDEM` (novo): `DatedRuleOrderError extends ValidationError` com esse
`errorCode`, no mesmo molde; mensagem em português fixo como as vizinhas (o servidor não tem catálogo i18n para elas).
`DatedRuleDefinitionError` estende `Error` e não tem código HTTP: é erro de programação.

### 3.4 Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | Resultado gravado antes do PR-1 não tem `provenance`: é lido como está, sem inferir variante. A etiqueta `Janela.regra` já gravada continua válida (os ids são os mesmos) |
| Repetição | Função pura: a mesma chamada duas vezes dá saída igual em profundidade (VG-7) |
| Concorrência | Sem estado próprio. Dois marcos publicados ao mesmo tempo: a fotografia de cada cálculo decide; incoerência entre eles ⇒ `VIGENCIA_FORA_DE_ORDEM` (VG-4) |
| Uso errado | Definição inválida ⇒ `DatedRuleDefinitionError` na importação; troca sem linha ⇒ 400 `PARAMETRO_LEGAL_AUSENTE`; data inválida (`2027-02-30`) ⇒ `DatedRuleDefinitionError` (o consumidor passa data já validada; chegar aqui é bug) |
| Quem pode | Sem rota. Publicar a linha de `MARCO_LEGAL` ou de forma segue no papel que já publica `LegalParameter` (`exigirGestao`); escrever variante é PR |
| Contagem | Nenhum limite que recusa; o ajudante não conta nada |
| Limite que recusa × impresso | Não há |
| Efeito ao lado | Nenhum: o ajudante não grava. Quem grava a proveniência é o consumidor, no registro que já grava (F-VIG-3) |
| Formato gravado | `RuleVariantProvenance` (§3.1), dentro do JSON que o consumidor já persiste. Quem lê depois: nenhuma rotina hoje (export e tela fora de escopo) |

## 4. Fases e PRs (até 15 arquivos e 800 linhas cada; sai da `main` e volta para ela)

| PR | Conteúdo | Itens | Muda comportamento? | Arquivos (estimativa) |
|---|---|---|---|---|
| **PR-0** | Ajudante, erros, testes de propriedade; glossário do ADR | VG-1..7, 15 | Não (código sem consumidor) | 3–4, ~300 linhas |
| **PR-1** | Janela do RBT12 pelo ajudante; tabela-ouro e equivalência; proveniência gravada | VG-8, 9, 12, 14 | Não no valor; sim na saída (campo novo) | 5–8, ~400 linhas |
| **PR-2** | Linhas de forma do DP pelo `pickByName` (F-VIG-4 a) | VG-5, 10, 14 | Não no valor; prova ganha proveniência | 6–9, ~350 linhas |
| **PR-3** | Aviso de reconfirmação quando muda linha de `MARCO_LEGAL` (F-VIG-5 a) | VG-13 | Sim: aviso novo nas apurações afetadas | 3–5, ~250 linhas |
| **PR-4** | Classificar os consumidores de `MARCO_LEGAL` (forma × portão de data) e passar os de forma pelo ajudante, com equivalência (F-VIG-6 b) | VG-14 | Não no valor | ≤ 15 |

**O que a revisão prova em cada fase:**
- PR-0: as propriedades do VG-7 e os erros do VG-1, 3, 4; o arquivo não importa nada de fora (§DoR).
- PR-1: a tabela-ouro foi gerada **antes** da troca (commit separado, o 1º do PR) e bate 432/432; o
  `marcoLegalVirada.test.ts` não foi editado; a `b25f` fecha com o PR.
- PR-2: goldens do F2 iguais; nenhum texto de prova mudou além do nó de proveniência.
- PR-3: apuração confirmada cujo período cai entre a data velha e a nova do marco recebe `avisoReconfirme`; nenhuma é
  recalculada.
- PR-4: tabela de classificação no corpo do PR (consumidor → forma ou portão, com o porquê); equivalência por consumidor.

**Handoff de sessão:** cada PR é uma sessão de `sessao-feature` que fecha com o PR aberto e a ficha preenchida. O PR-1 e
o PR-2 não dependem um do outro e podem correr em paralelo depois do PR-0.

## 5. Dependências de merge

- `PR-0 deste BRIEF` · antes · PR-1, PR-2 e PR-4 importam `datedRule.ts`; sem ele não compilam.
- `PR #1578 (BE-INCR-SIMPLES-CGSN-196, aberto, toca o Simples)` · antes do PR-1 e do PR-4 · os dois mexem no
  `simplesCalc.ts`/`SimplesApuracaoService.ts`; ao contrário, conflito no mesmo trecho e tabela-ouro gerada sobre código
  que ainda vai mudar.
- `integration/dp-f2-motor` (se ainda aberta) · antes do PR-2 · o PR-2 toca `salario.ts`, `encargos.ts`, `afastamento.ts`;
  a tabela-ouro tem de sair do código que vai para a `main`.
- `PR-1` · antes do PR-4 · o PR-4 segue o molde do PR-1.
- BRIEF do F3 do [[PES-4]] · logo depois do PR-0 · o F3 precisa do ajudante na `main` para o VG-11.

## 6. Forks — Ratificados (13/12/2026)

> **Ratificado (13/12/2026)**, dono, no questionário da sessão que coordena: F-VIG-1 (b) MARCO_LEGAL; F-VIG-2 (a) junto
> de quem usa; F-VIG-3 (a) no JSON do resultado; F-VIG-4 (a) o DP passa pelo ajudante; F-VIG-5 (a) avisa para
> reconfirmar; F-VIG-6 (b) PR-4 agora. Todas seguem a recomendação. Com isso o PR-2, o PR-3 e o PR-4 deixam de ser
> condicionais. Não é `executa`.

| Fork | Caminhos | Recomendação e justificativa | Status |
|---|---|---|---|
| **F-VIG-1** Onde mora a data de troca | (a) literal na variante (`desde: '2027-01-01'`, como na alternativa A1 da revisão e no texto da decisão); (b) chave de `MARCO_LEGAL` na variante, data lida da fotografia | **(b).** O dono já decidiu em 24/11 que marco de lei é dado (*"tabela nova `MARCO_LEGAL` … no lugar do literal em código"*), e o RBT12 já está assim. Prorrogação de vigência é comum e, com (b), é uma linha publicada, sem deploy; o cálculo antigo segue provado pela linha que usou. Custo: a lei nova mexe em dois lugares do mesmo PR (função + linha de carga). (a) reintroduz o padrão LITERAL que a `675c` quer tirar | **Ratificado (13/12/2026): (b) MARCO_LEGAL** |
| **F-VIG-2** Onde moram as variantes brasileiras | (a) ao lado do consumidor: legado BR fica onde está (`simplesCalc.ts`) até a fatia dele; consumidor novo nasce em `features/<d>/paises/br/`; (b) mover já para `accounting/paises/br/models/` e abrir escopo `LEGADO_BR` para o `simplesCalc` | **(a).** (b) pede emenda datada do ADR com sinal do dono (F-PBA-5) só para mover duas funções; a fatia do Simples move tudo de uma vez | **Ratificado (13/12/2026): (a) junto de quem usa** |
| **F-VIG-3** Onde a proveniência é gravada | (a) dentro do JSON que o consumidor já grava (a `Janela` da saída; o `CalcNode` da folha), sem coluna; (b) coluna nova `ruleVariants` em cada model que grava apuração | **(a).** Zero migração; o dado viaja com o resultado que prova. (b) só se alguém precisar consultar por variante (ex.: "quais apurações rodaram com LC 214?"), o que ninguém pediu. Insumo ausente: confirmar que a apuração do Simples persiste a `Janela` (§7) | **Ratificado (13/12/2026): (a) no JSON do resultado** |
| **F-VIG-4** Linhas de forma do DP (EC 141 e arredondamentos) | (a) o ajudante ganha `pickByName` e as 3 linhas passam por ele (PR-2); (b) o padrão FORMA fica como está, documentado como segundo jeito válido | **(a).** Um jeito só de provar "qual forma rodou", com o mesmo formato de proveniência. Custo: ~1 PR pequeno no DP, com goldens. (b) mantém dois formatos de prova sem prazo, o que a revisão de 15/11 apontou como defeito | **Ratificado (13/12/2026): (a) o DP passa pelo ajudante** |
| **F-VIG-5** Marco substituído depois de apuração confirmada | (a) a fila de recálculo passa a tratar `MARCO_LEGAL`: as apurações confirmadas cujo período cai entre a data velha e a nova recebem `avisoReconfirme`, sem recalcular (PR-3); (b) nada automático: o marco novo só vale para cálculo novo ou recálculo pedido | **(a).** Hoje `familiasDaLinha` devolve `[]` para `MARCO_LEGAL` e o job fecha calado: uma prorrogação muda o que um recálculo daria sem ninguém saber. (a) respeita o "recalcular é ação explícita" e só avisa. Insumo ausente: se a apuração do Simples entra nas famílias da fila (§7) | **Ratificado (13/12/2026): (a) avisa para reconfirmar** |
| **F-VIG-6** Os outros consumidores de `MARCO_LEGAL` | (a) por gatilho: cada um passa pelo ajudante quando a lei mexer nele; (b) PR-4 agora: classificar os 6 pontos e passar pelo ajudante os que escolhem **forma** (os que só abrem ou fecham algo por data ficam como portão) | **(b).** Fecha o segundo regime com prazo, que foi a crítica central da revisão ao F-ML-11 (a); o tamanho cabe num PR. Contra: 6 pontos não lidos e o PR #1578 aberto no mesmo arquivo; por isso o PR-4 vem depois do #1578 e do PR-1 | **Ratificado (13/12/2026): (b) PR-4 agora** |

**Escolhas tomadas (rotina, não fork):** nomes do centro em inglês (`defineDatedRule`, `pickByDate`; ADR-PAIS-NA-BORDA
R1, F-PB-4 b ratificado); o ajudante mora em `features/legalParameters/models/` (ao lado do `LegalParameter` e do erro
que reusa; não em `lib/`, que é de serializer puro); `fast-check` já existe; nenhum ADR novo (o glossário do ADR do país
na borda é o lugar previsto para conceito novo do centro).

## 7. Pendências de validação externa e insumos ausentes

- **Conteúdo legal da licença e do salário-paternidade** (quem paga, compensação, incidência): `VERIFICACAO-LEGAL.md` no
  BRIEF do F3, com o acervo `ctresb/leis`. Aqui só se afirma, por inferência do registro G1, que há parte de forma.
- **Insumo ausente — persistência da janela:** não lido se a `SimplesApuracaoService` grava a saída com a `Janela`
  (`simplesCalc.ts:486`) num JSON persistido. O PR-1 confirma antes do primeiro commit; se não gravar, o F-VIG-3 volta ao
  dono antes de seguir.
- **Insumo ausente — fila × Simples:** não lido se a apuração do Simples tem família na fila de recálculo. Decide o
  tamanho do PR-3.
- **Insumo ausente — os 6 consumidores de `MARCO_LEGAL`** e o quarto caso (Res. CGSN 196, PR #1578): localizados, não
  lidos. O PR-4 começa pela leitura.

## 8. Achados fora de escopo

- Datas de lei literais em código fiscal: `L-20261114-222632-675c` (aberta, P2). O ajudante é o molde para ela.
- A plataforma `legalParameters` conhece os domínios (`L-20261114-222614-0d37`); o `datedRule.ts` não piora (não importa
  nada de fora), e a inversão do `formatoLinha.ts` segue na fatia F3 do país na borda.
- Textos vizinhos que ainda esperam o F-ML-0 ou citam o motor: registrados na caixa (relatório da sessão de 13/12) para
  ajuste por quem é dono de cada um.

## 9. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/src/features/legalParameters/models/datedRule.ts` (novo); `server/src/features/legalParameters/models/__tests__/datedRule.test.ts` (novo); `docs/adr/ADR-PAIS-NA-BORDA.md` |
| PR-1 | `server/src/features/accounting/models/simplesCalc.ts`; `server/src/features/accounting/models/marcoLegal.ts` (montar o mapa de trocas); `server/src/features/accounting/services/SimplesApuracaoService.ts`; `server/src/features/accounting/models/__tests__/rbt12WindowEquivalence.test.ts` (novo); `server/src/features/accounting/models/__tests__/fixtures/rbt12-window-golden.json` (novo, gerado); `__dto-shapes__.json` só se a saída for DTO |
| PR-2 | `server/src/features/dp/models/folha/salario.ts`, `encargos.ts`, `afastamento.ts`; `server/src/features/dp/models/regrasFolha.ts`; testes em `server/src/features/dp/models/folha/__tests__/` |
| PR-3 | `server/src/features/accounting/services/TaxAssessmentRecalcService.ts` e teste |
| PR-4 | definido pela classificação; dentro de `server/src/features/accounting/{models,services}/**` |

**Choke points (PAR-001):** nenhum (`factory.ts`, `schema.prisma`, `docs.paths.ts` e `openapi.json` não são tocados).

---

## Anexo A — registro do BRIEF de 14–15/11 (motor de leis), superado

O desenho anterior: regra legal como árvore de expressão fechada (`Expr`) publicada em `LegalParameter`, tabela
`LEI_REGRA`, com exemplos obrigatórios, vocabulário por domínio, rota `simular` e adoção do DP primeiro (ML-1..27,
PR-0..PR-5). A revisão independente de 15/11
([`REVIEW-pais-na-borda-e-motor-de-leis-2026-11-15.md`](../adr/revisoes/REVIEW-pais-na-borda-e-motor-de-leis-2026-11-15.md))
mostrou que o motor muda onde a lei é escrita, não quem a escreve, e abriu o F-ML-0. O dono decidiu (b) em 13/12.

| Fork | Assunto | Recomendação de 14–15/11 | Status |
|---|---|---|---|
| F-ML-0 | Motor × variantes por vigência | (b) agora | **DECIDIDO (b)**, dono, 13/12/2026 |
| F-ML-1 | Linguagem da regra (AST JSON × texto × `eval`) | AST JSON | SUPERADO (F-ML-0 = b, 13/12) |
| F-ML-2 | Onde guardar (`LEI_REGRA` × model novo) | `LEI_REGRA` | SUPERADO (F-ML-0 = b, 13/12) |
| F-ML-3 | Ordem de avaliação (inteiro × grafo) | inteiro | SUPERADO (F-ML-0 = b, 13/12) |
| F-ML-4 | O que mais vira dado no DP | só a regra de valor | SUPERADO (F-ML-0 = b, 13/12); catálogo de rubricas segue em código (F-DP-5 a) |
| F-ML-5 | Ordem frente ao F2 do DP | F2 segue; motor em paralelo | SUPERADO (F-ML-0 = b, 13/12) |
| F-ML-6 | Exemplos obrigatórios no `publish` | obrigatórios, conferidos por outra pessoa | SUPERADO (F-ML-0 = b, 13/12); o papel passa à tabela-ouro e aos testes do PR |
| F-ML-7 | Quem publica regra | o papel que publica `LegalParameter` | SUPERADO (F-ML-0 = b, 13/12) |
| F-ML-8 | Limite que sobra (primitiva nova = PR) | aceitar | SUPERADO (F-ML-0 = b, 13/12); com (b), toda forma nova é PR |
| F-ML-9 | Onde mora o núcleo | `features/legalParameters/models/regra/` | SUPERADO (F-ML-0 = b, 13/12); o ajudante herda a localização (§6, escolhas) |
| F-ML-10 | Retroativo | regras da época; recálculo explícito | SUPERADO (F-ML-0 = b, 13/12); o princípio passa ao VG-12/13 |
| F-ML-11 | Adoção fora do DP | por gatilho; revisto para "só o DP" | SUPERADO (F-ML-0 = b, 13/12); o regime duplo passa ao F-VIG-6 |
| F-ML-12 | ADR antes do código | ADR no PR-0 | SUPERADO (F-ML-0 = b, 13/12); sem ADR novo (§6, escolhas) |
| F-ML-13 | Jurisdição como dado | `jurisdicao: 'BR'` | SUPERADO (F-ML-0 = b, 13/12); a variante brasileira mora na borda (ADR-PAIS-NA-BORDA) |
| F-ML-14 | `LEI_REGRA` na fila de recálculo | fora da fila | SUPERADO (F-ML-0 = b, 13/12); a pergunta da fila passa ao F-VIG-5 para `MARCO_LEGAL` |

**Publicação anterior (24/11):** o BRIEF de 14–15/11 foi escrito na worktree `claude/personal-dept-coverage-c7fea7` e
publicado em 24/11 sem mudar o conteúdo. Lacuna de origem: `L-20261124-032018-f96d`.
