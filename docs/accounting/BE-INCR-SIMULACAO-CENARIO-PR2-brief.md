# BRIEF — BE-INCR-SIMULACAO-CENARIO PR-2: folha por pessoa, eventos e encargos no cenário

> Nó: `docs/plano/nos/SIMULACAO-CENARIO.md` · PRE-ADR §3 (itens 5–8) e §6 (PR-2) · contrato: BRIEF do PR-0 (`events[]`,
> `registry.team[]`) · motor: BRIEF do PR-1 (folha simplificada, F-SIM-19 a). Sessão `sessao-planejamento`, 13/12/2026.
> **Sem `executa`.** Fork F-SIM-20 ratificado pelo dono em 13/12, na recomendação. Dossiê: `pesquisas-legais/simulacao-cenario-folha-pr2/` (D01–D08, `relatorio.md`).

## TLDR (2 linhas)
O PR-2 troca a premissa `FOLHA_SIMPLIFICADA` do PR-1 pela folha de cada pessoa, mês a mês, com 13º, férias, rescisão e
os eventos `HIRE`, `TERMINATION`, `VACATION` e `OWNER_WITHDRAWAL`. A CPP sai pelo `cppPatronal` da ponte DP. Risco principal:
o DP não tem 13º, férias nem rescisão. Sem essas funções no DP, o cenário criaria uma segunda folha (F-SIM-20).

## 0. Formulário

- **Item:** PR-2 do nó `SIMULACAO-CENARIO` (PRE-ADR §6: "folha por pessoa, eventos e encargos").
- **Autorização:** a mesma do BRIEF do PR-1 (§0): planejamento do PR-1..6 coberto pela ratificação de 13/12; sem `executa`.
- **Insumos:** `server/src/features/dp/models/folha/*.ts`; `dp/models/ferias.ts`; `docs/accounting/BE-INCR-DP-PONTE-RAZAO-brief.md`
  (PR-P0, `cppPatronal`); nó `PES-4` (F3 sem BRIEF); dossiês `simulacao-cenario-folha-pr2`, `salao-provisao-rescisao`,
  `regime-fora-simples-salao`, `salao-lucro-real-adicoes-exclusoes`, `salao-fpas-515`.
- **Nós vizinhos:** consome `PES-4` (funções puras da folha, F2 e a ponte PR-P0). É consumido pelo PR-4 (caixa: data de pagamento
  de cada verba) e pelo PR-1c/1d (LAIR: folha como despesa).

## 1. Fatos medidos

| Fato | Onde |
|---|---|
| Funções puras do DP que existem: `inssEmpregado`, `inssContribuinteIndividual`, `fgts`, `fgtsDaCategoria`, `irrfMensal` | `dp/models/folha/encargos.ts:52`, `:71`, `:91`, `:100`, `:130` |
| Salário proporcional e dias devidos do mensalista | `dp/models/folha/salario.ts:69`, `:80` |
| Fração exata (`fracao`, `arredondarCentavos`) | `dp/models/folha/fracao.ts:27`, `:52` |
| `ferias.ts` só calcula **períodos** (`periodosDeFerias`, `somaMeses`, `aniversario`); não calcula o pagamento | `dp/models/ferias.ts:33`, `:51`, `:60` |
| Não há função de 13º, de pagamento de férias nem de rescisão em `dp/models/folha/` | listagem do diretório (13/12) |
| PES-4 F3 ("folhas especiais": TRCT, rescisão, férias proporcionais) **sem BRIEF** | `docs/plano/nos/PES-4.md:52`, `:61` |
| Ponte PR-P0: `cppPatronal(entrada) → Calculo<CppResultado>` em `features/dp/paises/br/models/folha/cpp.ts`. Regimes: `NO_DAS` (zero), `ANEXO_IV` (patronal + RAT × FAP, terceiros 0) e `GERAL` (patronal 20% + RAT × FAP + terceiros pelo FPAS) | `BE-INCR-DP-PONTE-RAZAO-brief.md:150-158` |
| F-PNT-3 (b): RAT, FAP e FPAS são linhas de `LegalParameter`, com linha por CNPJ publicada pelo admin | idem `:86` |
| O PR-1 calcula a CPP por `patronalBp` só sobre a remuneração (folha simplificada) | BRIEF do PR-1, itens 1.2 e 1.12 |

**Norma (dossiê `simulacao-cenario-folha-pr2`, lido em 13/12):**

| Regra | Fonte | Estado do texto |
|---|---|---|
| 13º = 1/12 da remuneração de dezembro por mês de serviço; fração ≥ 15 dias conta como mês | Lei 4.090 art. 1º § 1º e § 2º [D02] | acervo, compilada |
| 13º: 1ª parcela entre fevereiro e novembro (metade); 2ª até 20/12 | Lei 4.749 arts. 1º e 2º [D03] | Planalto, compilada |
| 13º e férias + 1/3 são direitos constitucionais | CF art. 7º VIII e XVII [D04] | Planalto; alerta de mudança no art. 5º, sem efeito aqui |
| Férias pagas até 2 dias antes do início; 30 dias por 12 meses (escala por faltas) | CLT arts. 145 e 130 [D05] | compilada |
| Rescisão paga em 10 dias; acordo: aviso e multa pela metade | CLT art. 477 § 6º e art. 484-A [D05] | compilada |
| FGTS de 8% sobre a remuneração, incluída a gratificação de Natal; multa de 40% sobre os depósitos | Lei 8.036 art. 15 e art. 18 § 1º [D06] | compilada |
| Aviso prévio de 30 dias + 3 por ano, até 90 | Lei 12.506 art. 1º e p.ú. [D07, D08] | acervo original [D07], conferida no Planalto [D08] em 13/12: sem alteração |
| CPP sobre o 13º e as férias gozadas; férias indenizadas fora | Lei 8.212 art. 28 § 7º e § 9º "d" (dossiê `regime-fora-simples-salao`) | verificado lá |
| Provisão de 13º e de férias é dedutível no Real; a de rescisão é adição (A.178) e o uso dela é exclusão (E.125) | dossiê `salao-lucro-real-adicoes-exclusoes` | verificado lá |
| Custo incremental da rescisão sem justa causa: aviso, reflexos, FGTS sobre aviso e 13º, multa de 40% e adicionais da CCT | dossiê `salao-provisao-rescisao` | verificado lá |
| Salão = FPAS 515 | dossiê `salao-fpas-515` | verificado lá |

## 2. Checklist numerado

### 2.1 PR-2a — funções puras no DP (F-SIM-20 a)

2.1 `decimoTerceiro({ admissao, desligamento, ano, remuneracaoDezembroCents, adiantamentoPagoCents }, tabelas)` em
    `dp/paises/br/models/folha/decimoTerceiro.ts`:
    - avos pela Lei 4.090 art. 1º § 2º;
    - 1ª parcela (metade) e 2ª parcela (o resto menos o adiantamento);
    - INSS e IRRF da 2ª parcela pelas funções de `encargos.ts`;
    - prova `CalcNode`.

    Testes:
    - admissão em 16/03 ⇒ 10 avos (16 dias em março); em 17/03 ⇒ 10 avos (15 dias, a fração conta); em 18/03 ⇒ 9 avos (14 dias);
    - admissão em 18/12 ⇒ 0 avo (14 dias).

2.2 `pagamentoFerias({ inicio, dias, remuneracaoCents, faltas }, tabelas)` em `dp/paises/br/models/folha/pagamentoFerias.ts`:
    - dias por faltas (CLT art. 130);
    - valor + 1/3;
    - data de pagamento = início − 2 dias (CLT art. 145; sem ajuste de dia útil, o texto não pede);
    - INSS e IRRF.

2.3 `rescisao({ admissao, data, motivo, remuneracaoCents, depositosFgtsCents, avosDecimo, feriasVencidas, feriasProporcionais }, tabelas)`
    em `dp/paises/br/models/folha/rescisao.ts`. Por motivo (`SEM_JUSTA_CAUSA`, `PEDIDO`, `JUSTA_CAUSA`, `ACORDO`):
    - aviso de 30 + 3 por ano, até 90 dias (Lei 12.506), pela metade no acordo;
    - reflexos do aviso no 13º e nas férias (CLT art. 487 § 1º, dossiê `salao-provisao-rescisao`);
    - multa de 40% (Lei 8.036 art. 18 § 1º), 20% no acordo (CLT art. 484-A I "b");
    - data de pagamento = data + 10 dias (CLT art. 477 § 6º).

    Um teste por motivo.

2.4 Cada função recebe os números de lei por `LegalParameter` (regra de parâmetro do dono, 06/11: número de lei é dado
    com vigência). Linhas novas: `FOLHA_DECIMO/FRACAO_DIAS` = 15, `RESCISAO/MULTA_FGTS_BP` = 4000,
    `RESCISAO/AVISO_DIAS_BASE` = 30, `RESCISAO/AVISO_DIAS_POR_ANO` = 3 e `RESCISAO/AVISO_DIAS_MAX` = 90, com a fonte de cada uma.

### 2.2 PR-2b — folha do cenário

2.5 **Pessoa por mês.** Para cada `registry.team[]`, a folha mês a mês:
    - proporcional na admissão e no desligamento (`proporcionalMensalista`);
    - comissão de CLT pelo serviço do mês do PR-1 (item 1.6);
    - DSR sobre a comissão (dossiê `simulador-salao-monofasico-dsr`) pela função do DP, quando o F2 a entregar; até lá, premissa `DSR_FORA`;
    - INSS, IRRF e FGTS pelas funções de `encargos.ts`.

2.6 **Eventos.**
    - `HIRE` cria a pessoa a partir da data.
    - `TERMINATION` chama `rescisao`.
    - `VACATION` chama `pagamentoFerias` e marca os dias.
    - `OWNER_WITHDRAWAL`: com `OWNER_PAY` é pró-labore, com INSS de contribuinte individual (`inssContribuinteIndividual`), CPP patronal de 20% e sem FGTS; com `DIVIDEND`, sai do caixa (PR-4) e não da folha.

    Cada evento sai do mapa `CAMPO_SEM_MOTOR` (PR-1b, item 1.15).

2.7 **13º no cenário:** a 1ª parcela em novembro (escolha de rotina: o último mês do prazo da Lei 4.749 art. 2º; a página
    não diz) e a 2ª em dezembro.

2.8 **CPP fora do Simples e no Anexo IV:** `cppPatronal` da ponte PR-P0.
    - Recebe o regime (`NO_DAS`/`ANEXO_IV`/`GERAL`) do regime simulado e do anexo do mês.
    - O grau de RAT, o FAP e o FPAS vêm da extensão BR do perfil. Os campos são novos e opcionais (`profile.br.ratGrau`, `profile.br.fapX10000`, `profile.br.fpas`); é mudança aditiva no contrato, pela recomendação do F-SIM-14.
    - Sem eles, valem RAT 1, FAP 1,0000 e FPAS 515, com a premissa `ENQUADRAMENTO_CPP_PADRAO`.

2.9 A folha do PR-2b substitui a do PR-1 em todos os regimes:
    - a premissa `FOLHA_SIMPLIFICADA` sai;
    - `remuneracaoCents` e `folhaFatorRCents` (PR-1, item 1.2) passam a vir da folha por pessoa;
    - no Real, as provisões de 13º e de férias deduzem no mês da competência;
    - a provisão de rescisão não é feita: o cenário reconhece a rescisão no mês do evento, que é dedutível quando ocorre (dossiê `salao-lucro-real-adicoes-exclusoes`).

## 3. Contratos e bordas

```ts
// server/src/features/dp/paises/br/models/folha/decimoTerceiro.ts — regra BR, na borda do DP (F-SIM-20 a); idem pagamentoFerias.ts e rescisao.ts
export interface EntradaDecimo { admissao: string; desligamento: string | null; ano: number; remuneracaoDezembroCents: bigint; adiantamentoPagoCents: bigint }
export function decimoTerceiro(e: EntradaDecimo, t: TabelasFolha): Calculo<{ avos: number; primeiraCents: bigint; segundaCents: bigint; inssCents: bigint; irrfCents: bigint }>;
export function pagamentoFerias(e: EntradaFerias, t: TabelasFolha): Calculo<{ dias: number; valorCents: bigint; tercoCents: bigint; pagamentoEm: string; inssCents: bigint; irrfCents: bigint }>;
export function rescisao(e: EntradaRescisao, t: TabelasFolha): Calculo<{ verbas: { rubrica: string; cents: bigint }[]; multaFgtsCents: bigint; pagamentoEm: string }>;

// server/src/features/accounting/paises/br/models/cenario/folhaCenario.ts — puro
export function folhaDoCenario(c: CenarioSimulacaoBr, meses: readonly MesDerivado[], t: TabelasFolha): {
  porMes: { competencia: string; remuneracaoCents: bigint; fgtsCents: bigint; inssRetidoCents: bigint; irrfRetidoCents: bigint;
            proLaboreCents: bigint; pagamentos: { data: string; cents: bigint; rubrica: string }[] }[];
  premissas: Assumption[];
};
```

| Borda | Resposta |
|---|---|
| Dado antigo | `registry.team[]` sem os campos novos do perfil (`ratGrau`, `fapX10000`, `fpas`) ⇒ padrão com a premissa (2.8) |
| Repetição | Puro: mesma entrada, mesma saída |
| Uso errado | Evento com `personId` que não existe ⇒ já reprovado no PR-0 (item 11, referência órfã). `TERMINATION` antes do `HIRE` da mesma pessoa ⇒ 400 `EVENTO_FORA_DE_ORDEM` com o índice. `VACATION` sem período aquisitivo (`periodosDeFerias` vazio) ⇒ 400 `FERIAS_SEM_PERIODO` |
| Quem pode | O mesmo do PR-1b (`assertRead`) |
| Contagem | O aviso prévio é limitado a 90 dias pela linha legal; não há outro limite |
| Limite que recusa × impresso | Recusa: os dois 400 acima. Impresso: `DSR_FORA`, `ENQUADRAMENTO_CPP_PADRAO` |
| Efeito ao lado | Nenhum (a rota não grava). As linhas legais novas do 2.4 entram por SQL de dados (`server/prisma/data/legal_parameters_folha_especial_v1.sql`) |
| Formato gravado | O SQL de dados acima; formato pelo `formatoLinha.ts` existente |

## 4. Forks — RATIFICADOS em 13/12/2026

### F-SIM-20 — Onde ficam 13º, férias e rescisão

| Caminho | O que é | Custo |
|---|---|---|
| **(a) funções puras novas no DP** | o PR-2a cria `decimoTerceiro`, `pagamentoFerias` e `rescisao` no DP; o PES-4 F3 as reusa quando ganhar BRIEF (TRCT, eSocial e gravação ficam com o F3). Como são regras do Brasil, o caminho é `features/dp/paises/br/models/folha/`, pela regra do país na borda (o `cpp.ts` da ponte já está lá) | o PR-2a antecipa uma peça do F3; a lacuna de coordenação fica na caixa |
| (b) esperar o PES-4 F3 | o PR-2 para até o F3 ter BRIEF, `executa` e merge | o cenário fica com a folha simplificada sem data |
| (c) provisão de 1/12 como a página | 13º e férias como 1/12 por mês, sem rescisão | não dá a data de pagamento (o caixa do PR-4 erra novembro, dezembro e o mês das férias) e não calcula a rescisão |

**Recomendação: (a)**, na borda do DP. Grau **verificado** quanto à ausência (diretório lido) e **inferido** quanto ao
reuso pelo F3, que não tem BRIEF. Uma regra só, sem segunda folha; (c) é a versão de contenção se o dono não quiser
antecipar o F3.

**Ratificado (13/12):** (a), na recomendação.

## 5. Critérios de aceite (DoR)

Camada: unit (`npx jest <caminho> --selectProjects unit`).

- [ ] `decimoTerceiro` com admissão em 17/03/2027 e sem desligamento devolve 10 avos; em 18/03/2027, 9 avos; em 18/12/2027, 0 avo.
- [ ] **Dado** uma demissão `SEM_JUSTA_CAUSA` após 4 anos e 2 meses de casa, **quando** `rescisao` roda, **então** o aviso
      tem 42 dias, a multa é 40% dos depósitos e `pagamentoEm` = data + 10 dias; com `ACORDO`, aviso de 21 dias e multa de 20%.
- [ ] **Dado** um `VACATION` de 30 dias com início em 10/07/2027, **quando** a folha do cenário roda, **então** o pagamento
      (valor + 1/3) cai em 08/07/2027 e julho mostra a remuneração das férias, não a do mês cheio duas vezes.
- [ ] **Dado** um cenário `REAL_TRIMESTRAL` com 2 CLT e `profile.br.fpas` vazio, **quando** a rota roda, **então** a CPP
      = `cppPatronal` `GERAL` com RAT 1, FAP 1,0000 e FPAS 515, e a saída traz a premissa `ENQUADRAMENTO_CPP_PADRAO`.
- [ ] `TERMINATION` antes do `HIRE` da mesma pessoa ⇒ 400 `EVENTO_FORA_DE_ORDEM`.
- [ ] Depois do PR-2b, a saída não traz mais a premissa `FOLHA_SIMPLIFICADA`, e o mapa `CAMPO_SEM_MOTOR` não tem mais linhas de `events[]`.

**Não funcional:** a folha de 20 pessoas × 12 meses com 10 eventos termina em menos de 100 ms no p95 de 50 execuções
(unit). Cada parte fica abaixo de 15 arquivos e 800 linhas (§6).

## 6. Fases, tamanho, pendências e fora de escopo

| Parte | Itens | Arquivos | Estimativa |
|---|---|---|---|
| **2a** | 2.1–2.4 | `dp/paises/br/models/folha/{decimoTerceiro,pagamentoFerias,rescisao}.ts` + 3 testes, `server/prisma/data/legal_parameters_folha_especial_v1.sql`, `legalParameters/models/formatoLinha.ts` (se a chave pedir formato novo) | 8 arquivos, ~720 linhas |
| **2b** | 2.5–2.9 | `accounting/paises/br/models/cenario/folhaCenario.ts` + teste, `simularCenario.ts` + teste, `camposSemMotor.ts` + teste, `CenarioBrDto.ts` (campos opcionais do 2.8) + snapshot + `.gen.ts` | 9 arquivos, ~700 linhas |

- ~~Lei 12.506 do acervo em texto original~~: conferida no Planalto em 13/12 [D08], sem alteração.
- **Pendente (rotina declarada):** mês da 1ª parcela do 13º = novembro (relatório do dossiê, §4).
- **Pendente:** adicionais da CCT na rescisão (dossiê `salao-provisao-rescisao`, item "e") e piso da CCT. A CCT entra pelo
  campo `COLLECTIVE_AGREEMENT` do PR-0 e pelos dossiês `salao-cct-*`. Fica fora do 2b, com a premissa `CCT_FORA`.
- **Insumo ausente:** a função de DSR sobre comissão do F2 (`BE-INCR-DP-F2-brief.md`) não está na `main`.

## Fora de escopo

- TRCT, eSocial, gravar folha, guias, vale-transporte e salário-família no cenário (F3, F4 e F5 do PES-4).
- PLR.
- Afastamento por doença: o evento não existe no contrato do PR-0.
- Adicionais e piso da CCT (premissa `CCT_FORA`, acima).

## 7. Dependências de merge

- `BE-INCR-SIMULACAO-CENARIO PR-1b` · antes do 2b · o 2b tira linhas do mapa `CAMPO_SEM_MOTOR` e usa `simularCenario`.
- `BE-INCR-DP-PONTE-RAZAO PR-P0` · antes do 2b · `cppPatronal`; sem ele, o 2b fica no `patronalBp` com a premissa de hoje.
- `PR-2a` · antes do 2b.
- `PES-4 F3` · logo depois · deve consumir as funções do 2a. Se o F3 nascer antes com as próprias, o 2a vira consumo do F3 (lacuna de coordenação `L-20261213-044134-cd2d`).

## 8. Write-set

- **Criar:** `server/src/features/dp/paises/br/models/folha/{decimoTerceiro,pagamentoFerias,rescisao}.ts` e testes;
  `server/src/features/accounting/paises/br/models/cenario/folhaCenario.ts` e teste;
  `server/prisma/data/legal_parameters_folha_especial_v1.sql`.
- **Editar:** `simularCenario.ts`, `camposSemMotor.ts`, `CenarioBrDto.ts` (aditivo), os testes deles.
- **Registros:** `server/src/features/accounting/dtos/__tests__/__dto-shapes__.json`, `my-app/types/contracts/accounting/paises/br/CenarioBrDto.gen.ts`, `server/src/features/legalParameters/models/formatoLinha.ts` (se preciso).
