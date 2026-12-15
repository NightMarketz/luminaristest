# BRIEF — BE-INCR-SIMULACAO-CENARIO PR-5: proveniência, faixa, sensibilidade e padrões do kit

> Nó: `docs/plano/nos/SIMULACAO-CENARIO.md` · PRE-ADR §3 (itens 16–17) e §6 (PR-5) · F-SIM-6 (a + b) e F-SIM-7 (a)
> ratificados em 21/11 · contrato: BRIEF do PR-0 (`ValueWithSource.range`, `provenance`, `sensitivity`,
> `taxBurdenRangeCents`). Sessão `sessao-planejamento`, 13/12/2026. **Sem `executa`.** Forks ratificados pelo dono em 13/12 (todos na recomendação): F-SIM-29, F-SIM-30 e F-SIM-31.

## TLDR (2 linhas)
O PR-5 faz a saída dizer quanto dela é padrão, estimativa ou dado real, qual é a faixa da carga e quais números mais a
movem. Ele também põe no kit do salão os padrões de mercado com fonte e faixa. Risco principal: o custo de rodar o motor
várias vezes por chamada (F-SIM-30); o NFR fixa o teto.

## 0. Formulário

- **Item:** PR-5 do nó `SIMULACAO-CENARIO` (PRE-ADR §6: "proveniência, faixa e padrões").
- **Autorização:** a do BRIEF do PR-1 (§0); sem `executa`.
- **Insumos:** contrato do PR-0; `server/src/features/sectorKits/kits/beautySalon/kit.v6.ts` ("nunca edite este
  arquivo"); `server/src/features/sectorKits/kits/_shared/catalogoServicosFiscais.ts` (só códigos); dossiê de mercado
  `pesquisas-legais/salao-padrao-mercado-sp/relatorio.md`; F-SIM-16 (proveniência × `LabeledValue`, BRIEF do PR-1).
- **Nós vizinhos:** consome `sectorKits` (versão nova do kit). É consumido pelo FE-INCR (faixa e sensibilidade na tela).

## 1. Fatos medidos

| Fato | Onde |
|---|---|
| O contrato já tem `range` em todo `ValueWithSource`, `provenance { defaultBp, estimatedBp, actualBp }` (soma 10 000), `sensitivity[] { field, effectCents }` e `taxBurdenRangeCents` | BRIEF do PR-0 §4 |
| Até o PR-5, o PR-1b devolve `taxBurdenRangeCents: null` e `sensitivity: []` | BRIEF do PR-1, §6 |
| O kit do salão está na versão 6, com a nota "nunca edite este arquivo"; versão nova = arquivo novo | `server/src/features/sectorKits/kits/beautySalon/kit.v6.ts` |
| O catálogo fiscal do kit traz só códigos (`cTribNac`), sem valor | `server/src/features/sectorKits/kits/_shared/catalogoServicosFiscais.ts` |
| O dossiê de mercado dá padrão, faixa e fonte, aceitas pelo dono (Sebrae, IBGE, CCT, Banco Central). Exemplos: insumo = 7,2% da receita operacional líquida (faixa de 7,2% a 9,4%, IBGE PAS 2023); MDR médio de 1,79% (faixa de 1,05% a 2,30%). Valor sem fonte fica sem padrão, com aviso | `pesquisas-legais/salao-padrao-mercado-sp/relatorio.md` §1 |

## 2. Checklist numerado

### 2.1 PR-5a — proveniência, faixa e sensibilidade (motor)

5.1 **Proveniência em bp** pelo F-SIM-29.
    - Cada `ValueWithSource` do cenário pesa o valor anual em centavos que ele move: receita, custo ou despesa derivados no PR-1.
    - `defaultBp + estimatedBp + actualBp = 10 000` (o PR-0 já reprova outra soma).
5.2 **Sensibilidade** pelo F-SIM-30.
    - Para cada campo com `range` não nulo, o motor roda nas duas pontas da faixa, um campo por vez.
    - `effectCents` = maior |carga na ponta − carga base| do regime de menor carga, com sinal.
    - A saída traz os 10 de maior efeito, ordenados.
5.3 **Faixa da carga.** Sobre as mesmas rodadas: `taxBurdenRangeCents` = [base + Σ efeitos negativos, base + Σ efeitos positivos] por regime.
5.4 **Teto de rodadas.**
    - No máximo 40 campos com faixa, escolhidos pelo peso do item 5.1. Com isso, são no máximo 80 rodadas.
    - Acima do teto, o aviso `SENSIBILIDADE_PARCIAL` traz o número de campos fora.
5.5 O grau de evidência do F-SIM-16 vai para a saída:
    - `FACTS_ONLY` quando não há premissa do motor;
    - `WITH_ASSUMPTIONS` quando há;
    - nunca `TIED_OUT`.

### 2.2 PR-5b — padrões do kit

5.6 Arquivo `kit.v7.ts` do salão, com os padrões do dossiê `salao-padrao-mercado-sp`.
    - Cada padrão leva `origin = DEFAULT`, `source { type: MARKET, reference: "pesquisa salao-padrao-mercado-sp [Dnn]", referenceDate }` e `range`.
    - Valor sem fonte aceita fica fora do kit.
5.7 O FE (FE-INCR) e o serviço do cenário leem os padrões do kit ativo da unidade pelo F-SIM-31. O motor não completa
    campo vazio com padrão: completar é ação do formulário, e o número fica visível.
5.8 Os padrões em percentual (insumo em % da receita, MDR) viram `ValueBp` no contrato. Na tela, o insumo por serviço sai
    da receita do serviço × bp, regra do FE.

## 3. Contratos e bordas

```ts
// server/src/features/accounting/paises/br/models/cenario/incertezaCenario.ts — puro
export function proveniencia(c: CenarioSimulacaoBr, meses: readonly MesDerivado[]): { defaultBp: number; estimatedBp: number; actualBp: number };
export function sensibilidade(c: CenarioSimulacaoBr, rodar: (c: CenarioSimulacaoBr) => CenarioSaidaBr, teto = 40):
  { itens: { field: string; effectCents: bigint }[]; faixaPorRegime: Map<string, [bigint, bigint]>; camposFora: number };
// server/src/features/sectorKits/kits/beautySalon/kit.v7.ts — dado; padrões no formato ValueWithSource
```

| Borda | Resposta |
|---|---|
| Dado antigo | Cenário sem nenhum `range` ⇒ `sensitivity: []` e `taxBurdenRangeCents` = [base, base] |
| Repetição | Determinístico: a ordem dos campos é a do caminho no JSON e o desempate vai pelo nome |
| Uso errado | O PR-0 já reprova faixa que não contém o valor |
| Quem pode | O do PR-1b |
| Contagem | Até 40 campos e 80 rodadas por chamada (item 5.4); o teto vem de uma constante do produto, não de lei |
| Limite que recusa × impresso | Nada recusa; `SENSIBILIDADE_PARCIAL` é impresso |
| Efeito ao lado | Kit novo: `sectorKits` registra a versão 7 pelo mecanismo de versão existente |
| Formato gravado | `kit.v7.ts` (dado versionado) |

## 4. Forks — RATIFICADOS em 13/12/2026

### F-SIM-29 — Peso da proveniência

| Caminho | O que é |
|---|---|
| **(a) pelo valor anual em centavos que cada campo move** | barato, vem da derivação do PR-1 |
| (b) contagem de campos | um campo de R$ 10 pesa igual a um de R$ 100 mil |
| (c) pelo efeito na carga (sensibilidade) | o mais fiel, mas só existe para campos com faixa e custa as rodadas |

**Recomendação: (a).** Grau **inferido**. Responde "quanto do dinheiro do cenário é padrão" sem rodar o motor de novo.

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-30 — Faixa e sensibilidade

| Caminho | O que é |
|---|---|
| **(a) um campo por vez nas duas pontas, faixa pela soma dos efeitos** | determinístico, conservador (a soma de extremos é larga) e reusa as mesmas rodadas para as duas saídas |
| (b) dois extremos globais (tudo no mínimo, tudo no máximo) | 2 rodadas, mas a carga não é monótona (o fator r troca de anexo) e o extremo pode não ser o pior caso |
| (c) Monte Carlo | não determinístico; precisa de semente e de distribuição que o F-SIM-7 não deu |

**Recomendação: (a).** Grau **inferido**. A não monotonia do fator r invalida (b), e (c) quebra a repetição byte a byte (PR-1, borda "repetição").

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-31 — Como o cenário acha os padrões do kit

| Caminho | O que é |
|---|---|
| **(a) rota de leitura do kit ativo** | o FE lê os padrões pela superfície de `sectorKits` que já existe e preenche o formulário; o motor não conhece o kit |
| (b) o serviço do cenário completa campos vazios com o padrão | o contrato do PR-0 exige todos os campos; completar no motor esconde o número |

**Recomendação: (a).** Grau **assumido**: a superfície de leitura do kit não foi lida nesta sessão. O F-SIM-6 pede o
número visível com a fonte, e o contrato já exige o campo.

**Ratificado (13/12):** (a), na recomendação.

## 5. Critérios de aceite (DoR)

Camada: unit para o 5a; snapshot de dado para o 5b.

- [ ] **Dado** um cenário com 70% do dinheiro anual em campos `ESTIMATED` e 30% em `ACTUAL`, **quando** a simulação roda,
      **então** `provenance` = `{ defaultBp: 0, estimatedBp: 7000, actualBp: 3000 }`.
- [ ] **Dado** um único campo com `range` (`cardFeeBp` de 105 a 230), **quando** a simulação roda, **então**
      `sensitivity` tem 1 item com esse caminho e `taxBurdenRangeCents` do regime contém a carga base.
- [ ] **Dado** 45 campos com faixa, **quando** a simulação roda, **então** o motor roda no máximo 81 vezes (base + 80) e a
      saída traz `SENSIBILIDADE_PARCIAL` com 5 campos fora.
- [ ] Todo padrão do `kit.v7.ts` tem `source.type = MARKET`, `referenceDate` e `range`; um teste reprova padrão sem algum dos três.

**Não funcional:** a rota com 20 campos com faixa (41 rodadas) responde em menos de 2,5 s no p95 de 20 chamadas
(integração, SQLite de teste). Cada parte fica abaixo de 15 arquivos e 800 linhas.

## Fora de escopo

- Distribuição de probabilidade e intervalo de confiança.
- Padrões de outros setores além do salão.
- Pesquisa nova de mercado: o PR-5b só transcreve o dossiê já aceito.
- Completar campos no servidor (F-SIM-31 a).

## 6. Fases, pendências e dependências

| Parte | Itens | Arquivos | Estimativa |
|---|---|---|---|
| **5a** | 5.1–5.5 | `BR/models/cenario/incertezaCenario.ts` + teste, `simularCenario.ts` + teste, `BR/services/CenarioSimulacaoService.ts` + teste | 6 arquivos, ~520 linhas |
| **5b** | 5.6–5.8 | `sectorKits/kits/beautySalon/kit.v7.ts` + teste, registro da versão no `sectorKits` (1–2 arquivos) | 4 arquivos, ~420 linhas |

- **Insumo ausente:** os campos do dossiê de mercado marcados como **candidata** ou sem fonte ficam sem padrão até nova pesquisa.
- **Dependências de merge:**
  - `BE-INCR-SIMULACAO-CENARIO PR-4b` · antes do 5a · a sensibilidade roda o motor inteiro.
  - `PR-5b` · independe do 5a · só depende do contrato do PR-0.
- **Write-set:** criar `server/src/features/accounting/paises/br/models/cenario/incertezaCenario.ts` e teste;
  `server/src/features/sectorKits/kits/beautySalon/kit.v7.ts` e teste; editar `simularCenario.ts`,
  `CenarioSimulacaoService.ts` e o registro de versões `server/src/features/sectorKits/registry.ts`.
