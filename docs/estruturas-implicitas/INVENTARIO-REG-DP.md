# Inventário de regras de domínio regulado e linhagem — parte: folha e departamento pessoal (descoberta)

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

> **O cálculo da folha está desligado; o cadastro do DP está ligado.** Nenhuma das calculadoras de
> `server/src/features/dp/models/folha/` (as 18 do mapa de rubricas e `inssComOutrasFontes`) tem consumidor fora de teste, os leitores agregados `regrasFolha()` e `parametrosFolha()`
> também não, e o schema não tem tabela de folha, de holerite nem de execução: **nenhum valor de folha é calculado em produção,
> gravado, lançado na contabilidade ou enviado a obrigação**. O que roda por rota HTTP é cadastro, vínculo, dependente,
> afastamento, implantação de férias, lançamento de entrada e a leitura dos períodos de férias. Detalhe na Parte 0.

- **Tema:** G, regras de domínio regulado e linhagem de dados. **Prefixo:** REG. **Parte:** folha e DP (`server/src/features/dp/**`).
  **Faixa de ID desta parte:** REG-101 em diante, LIN-101 em diante. As outras partes do tema estão em `INVENTARIO-REG.md`
  (REG-01 a 25), `INVENTARIO-REG-FECHAMENTO.md` (REG-301 a 320) e `INVENTARIO-REG-CLASSIFICACAO.md` (REG-401 a 418).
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
  está certa e não usou pesquisa legal (nem `legal.py`, nem web, nem acervo de leis). "Fonte citada" é cópia do que o código ou um
  documento do repositório escreve, com o local: **a citação não foi conferida contra a norma**. Suspeita de divergência está em
  "Questões abertas" como "suspeita a validar", nunca como achado.

## Legenda e método

- `S/` = `server/src/`; `SD/` = `server/src/features/dp/`; `SL/` = `server/src/features/legalParameters/`;
  `SA/` = `server/src/features/accounting/`; `schema` = `server/prisma/schema.prisma`. `F/` = `SD/models/folha/`;
  `RF` = `SD/models/regrasFolha.ts`; `PF` = `SD/models/parametrosFolha.ts`; `FL` = `SL/models/formatoLinha.ts`;
  `Sv/` = `SD/services/`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha. **[OBS]** sem ✔: a linha veio da coleta (leitores só com
  `Read`/`Grep`/`Glob`, instruídos a copiar o que está escrito, sem classificar) e **não foi reaberta**. **[INF]**: inferido, com a
  base declarada. "não localizado" = busca feita sem achado; não prova inexistência fora do que foi varrido (ver Cobertura).
- **Estado da regra:** *validada* = fonte citada no repositório **e** registro de validação no repositório; *assumida* = qualquer
  outro caso. Runbook de gate sem assinatura do dono não é validação.
- **Registros de validação localizados para o DP: nenhum.** O que o repositório registra é o contrário, a pendência:
  - `RUBRICAS_CONFERIDAS_PELO_CONTADOR = false`, com o comentário "o enquadramento abaixo ainda não foi conferido pelo contador"
    [OBS ✔] `SD/models/rubricas/catalogo.ts:39-40`;
  - "a validação do contador segue aberta. Nada do F2 vale como folha sem o golden conferido" e a lista do que vai ao contador
    (os 11 goldens com `conferidoPor`, as 19 rubricas, o divisor do salário-hora, o sábado no repouso, truncar o INSS por faixa, fatiar
    12/2026, o complemento até o mínimo) [OBS] `docs/accounting/BE-INCR-DP-F2-brief.md:38`, `:725-750`; "ficam `conferidoPor: null`
    até o contador" [OBS] `:376`;
  - a linha de parâmetro `dp-regra-divisor-2026-v2` traz na própria `fonte`: "sem conferência assinada por contador" (atualizado
    em 19/12/2026) `server/prisma/data/legal_parameters_dp_regras_v2.sql:1`;
  - nó do plano `PES-4`: `estado: "planned"` [OBS] `docs/plano/nos/PES-4.md:6`; nenhum gate em `docs/plano/gates/` trata de folha,
    DP ou eSocial [OBS] busca da coleta;
  - a pasta de goldens que o BRIEF prevê (`F/__goldens__/`) não existe; `conferidoPor` não aparece em `SD/` [OBS ✔] busca.
  Por isso **todas as fichas desta parte estão como *assumida***.
- **Cenários de referência:** nenhum teste lido declara esperado de origem externa (holerite, contador, exemplo oficial). Os testes
  de carga comparam as linhas de parâmetro com o arquivo oficial de onde foram transcritas ("gerada … a partir do HTML oficial",
  `SD/models/__tests__/cargaDp.test.ts:2-4`; `dependente.test.ts:2-4`) [OBS]: conferem a transcrição do dado, não o cálculo. O
  teste do INSS escreve "R$ 3.000,00 em 2026: 248,58 truncando por faixa (MOS do S-5001, valor inicial)" [OBS ✔]
  `F/__tests__/encargos.test.ts:17-19`: a frase não diz que o valor 248,58 saiu do manual. Salvo o que a ficha disser, *Cenários
  de referência* = nenhum.
- Ficha de regra, campos: Enunciado · Condições e exceções · Vigência · Entradas · Classe · Fonte normativa · Validador · Estado ·
  Cenários de referência. Regras vizinhas do mesmo cálculo estão agrupadas numa ficha, com as sub-regras numeradas (`REG-nnn.k`).
- Ficha de linhagem (`LIN-nnn`), campos: Valor · Origem · Transformações (Etapa | Regra | Local | Evidência) · Dependentes ·
  Recálculo · Registro.
- **Classe:** a lista do tema (técnica, operacional, contábil, fiscal, produto) não tem classe para regra trabalhista. Nesta parte,
  encargo e tributo sobre a folha (INSS, FGTS, IRRF, salário-família) estão como *fiscal*; regra de contrato, jornada, repouso,
  férias, idade e afastamento, como *operacional (trabalhista)*.
- **Campos comuns** (valem para toda ficha de regra, salvo o que a ficha disser): *Validador* nenhum; *Estado* assumida. A coluna
  "Fonte citada" é cópia do comentário ou do literal do código, com o local. As marcas `[D01]`, `[F1-D05]`, `[S01]` nos comentários
  são índices de dossiês em `pesquisas-legais/` (pasta fora do escopo da varredura; não lida).
- **"Ligado"** = há consumidor fora de teste (pasta `__tests__`, `*.test.ts`, `*.spec.ts`) que chega a uma rota, job ou outro
  serviço. **"Sem consumidor"** = a busca por import e por chamada em `server/src`, fora de teste, só achou a definição.
- Itens já fichados nos outros inventários são citados pelo ID de lá (REG-01, REG-02, REG-19, INV-31, INV-32, INV-36, SM-34,
  SOT-12…), sem ficha nova para o mesmo fato.

---

# Parte 0: o que está ligado

Primeiro passo desta parte. Busca da sessão principal [OBS ✔]: `Grep` em `server/src`, excluído `**/__tests__/**`, por import de
qualquer arquivo de `F/`, de `RF` e de `PF`, e por chamada de cada função exportada.

## 0.1 Cálculo da folha: sem consumidor

| Arquivo | Funções exportadas | Consumidor fora de teste | Gravado, lançado ou emitido? |
|---|---|---|---|
| `F/salario.ts` | `divisorHoras`, `salarioHora`, `diasDevidosMensalista`, `proporcionalMensalista`, `salarioHorista` | só `F/afastamento.ts:13` (`diasDevidosMensalista`, `proporcionalMensalista`) e o mapa `F/rubricaCalculo.ts:17` | não |
| `F/faltas.ts` | `descontoFaltas`, `diasRepousoPerdidos`, `dsrPerdido` | só o mapa `F/rubricaCalculo.ts:16` | não |
| `F/afastamento.ts` | `trechoPagoPelaEmpresa`, `afastamentoEmpresa` | só o mapa `:14` | não |
| `F/adiantamento.ts` | `adiantamento`, `descontoAdiantamento` | só o mapa `:13` | não |
| `F/encargos.ts` | `inssEmpregado`, `inssContribuinteIndividual`, `fgts`, `fgtsDaCategoria`, `irrfMensal` | só `F/outrasRemuneracoes.ts:13` (`inssEmpregado`) e o mapa `:15` | não |
| `F/outrasRemuneracoes.ts` | `inssComOutrasFontes`; constantes `OUTRA_REMUNERACAO_ORDENS`, `OUTRA_REMUNERACAO_CATEGORIAS` | a função: nenhum. As duas constantes: `SD/dtos/DpLancamentoDto.ts:11` (enum do DTO, ligado) | a função, não |
| `F/variaveis.ts` | `adicionalAplicavel`, `horaExtra`, `horasNoturnas`, `adicionalNoturno`, `dsrSobreVariaveis`, `complementoMinimo`, `pisoProporcional`, `valorInformado` | só o mapa `:19` | não |
| `F/salarioFamilia.ts` | `salarioFamilia` | só o mapa `:18` | não |
| `F/fracao.ts`, `F/calcNode.ts` | aritmética de fração, arredondamento, nó de prova, `provaIncoerente` | só os arquivos de `F/` acima | não |
| `F/rubricaCalculo.ts` | `CALCULADORAS`, `RUBRICA_CALCULO` | **nenhum** (só a definição, `:22`, `:49`) | não |
| `F/pendencias.ts` | tipo `DpPendenciaFolha`, lista de códigos | tipo usado por `SD/models/lancamento.ts:8`, `:85` e por `F/salarioFamilia.ts:14` | não |
| `RF` | `regrasFolha()` (o agregado das regras), `regraTexto`, `encargoDaCategoria` | **nenhum** fora do próprio arquivo (`RF:82-103`) | não |
| `PF` | `parametrosFolha()`, `TABELAS_PARAMETROS_FOLHA` | **nenhum** (só a definição, `PF:16`, `:66`) | não |

Evidência [OBS ✔]: saída das duas buscas; cada linha da tabela é import relativo dentro de `F/` ou a própria definição. Os comentários
do código dizem o mesmo: "o motor do PR-4 só consome" (`F/faltas.ts:2-3`, `F/afastamento.ts:2-3`, `F/adiantamento.ts:2-3`,
`F/salarioFamilia.ts:2-3`, `F/rubricaCalculo.ts:7-10`) [OBS ✔]. O motor, a ordem de avaliação ("a lista do item 35 (PR-4)",
`F/rubricaCalculo.ts:9-10`) e a tabela de folha não existem neste commit.

**Tabela de folha:** o schema tem 15 models `Dp*` (linhas 3952 a 4245: `DpModuloAtivacao`, `DpLotacao`, `DpCargo`, `DpJornada`,
`DpSindicato`, `DpConvencaoColetiva`, `DpConvencaoParametro`, `DpTrabalhador`, `DpVinculo`, `DpVinculoVersao`, `DpAfastamento`,
`DpFeriasImplantacao`, `DpDependente`, `DpLancamento`, `DpOutraRemuneracao`) e nenhum model com `Folha`, `Holerite` ou `Payroll` no
nome [OBS ✔] busca `^model (Dp\w+|\w*(Folha|Holerite|Payroll)\w*)` no schema. `DpParametrosFolha` e `folhaId` aparecem só em
comentário e em tipo de entrada (`F/adiantamento.ts:5`, `:16`, `:33`) [OBS ✔].

## 0.2 Leitores de regra com consumidor

| Função | Consumidor fora de teste | Data usada para escolher a linha | Evidência |
|---|---|---|---|
| `regrasIdadeDaCategoria` (`RF:114`) | `Sv/DpVinculoService.ts:181` (criar vínculo) | `input.dataInicio` (admissão) | [OBS ✔] |
| `mesesFerias` (`RF:127`) | `Sv/DpAfastamentoFeriasService.ts:170` (ler períodos e implantar férias) | `v.dataInicio` (admissão) | [OBS ✔] |
| `regraInt` (`RF:55`) | `Sv/DpCadastroService.ts:233` (avisos da jornada) | **hoje** da unidade (`scopeToday(scope)`, `:231`) | [OBS ✔] |
| `regraInt` | `Sv/DpDependenteService.ts:119` (dependente com salário-família) | `d.vigenteDesde` do dependente | [OBS ✔] `:119` |
| `mensagemComRegra` (`RF:109`) | `SD/models/dependente.ts:6`, `:52` | (não lê linha) | [OBS ✔] |

## 0.3 Cadastro do DP: ligado por rota

O roteador `server/src/routes/dp.ts:17-75` é montado em `/dp` sem condição (`server/src/routes/index.ts:104`); feature flag ou
gate de ativação de módulo nas rotas: não localizado [OBS, coleta]. Os serviços são instanciados em `server/src/lib/factory.ts`
(`:1779`, `:1895-1918`) [OBS].

| Rotas (`/dp/...`) | Serviço | O que grava | Regra desta parte que roda |
|---|---|---|---|
| `modules`, `modules/activations` | `Sv/DpModuleService.ts` | `DpModuloAtivacao` | nenhuma (abaixo do piso; os 9 submódulos estão `disponivel: false`) |
| `lotacoes`, `cargos`, `jornadas`, `sindicatos`, `convencoes`, `convencoes/:id/parametros` | `Sv/DpCadastroService.ts` | `DpLotacao`, `DpCargo`, `DpJornada`, `DpSindicato`, `DpConvencaoColetiva`, `DpConvencaoParametro` | REG-129, REG-132 |
| `trabalhadores`, `vinculos`, `vinculos/:id/versoes` | `Sv/DpVinculoService.ts` | `DpTrabalhador`, `DpVinculo`, `DpVinculoVersao` | REG-123 a REG-125 |
| `rubricas` (só leitura) | `Sv/DpRubricaService.ts` | nada | REG-122 |
| `vinculos/:id/afastamentos`, `vinculos/:id/ferias`, `vinculos/:id/ferias/implantacao` | `Sv/DpAfastamentoFeriasService.ts` | `DpAfastamento`, `DpFeriasImplantacao` | REG-126, REG-127 |
| `trabalhadores/:id/dependentes` | `Sv/DpDependenteService.ts` | `DpDependente` | REG-128 |
| `vinculos/:id/lancamentos`, `vinculos/:id/outras-remuneracoes` | `Sv/DpLancamentoService.ts` | `DpLancamento`, `DpOutraRemuneracao` | REG-131 |

Evidência: [OBS] coleta (rota → controller → serviço, linha a linha), não reaberta; os trechos de serviço citados nas fichas foram
lidos pela sessão principal onde há ✔.

- **Jobs:** nenhum job importa `features/dp`. `server/src/jobs/PurgeDeletedRecords.ts:50-62` lista as tabelas `Dp*` na categoria
  `contabil-fiscal` da purga de registros apagados [OBS, coleta; não reaberto; o prazo dessa categoria não foi lido].
- **Lançamento contábil, relatório, obrigação:** nenhum caminho do DP chega a `postEntry`, a SPED, a Reinf ou a documento emitido
  [INF: `features/dp` só é importado por controllers `dp*` e por `lib/factory.ts`, segundo a coleta; nenhum serviço contábil
  importa o DP].
- **Fora do DP, com número de folha:** a simulação fiscal usa `encargosFolhaDe` e `calcularIrrfPf` para custo de folha e pró-labore
  (`SA/models/taxSimulation.ts:35-65`, `:428-445`; `SA/services/TaxSimulationService.ts:153`, `:285`, `:372`) [OBS, coleta], e o
  Simples guarda `SimplesHistoricoMensal.folhaCents` (schema:3417-3426), a folha do fator R, informada pelo usuário (REG-09 do
  `INVENTARIO-REG.md`). Nenhum dos dois lê o DP.
- **Front:** `my-app/` não tem tela, componente nem serviço de DP. Só existem os tipos gerados do contrato
  (`my-app/types/contracts/dp/*.gen.ts`, 6 arquivos), sem conta nenhuma [OBS, coleta: glob e grep em `my-app`, fora de
  `node_modules` e `.next`]. **Nenhum cálculo de DP é feito na tela, porque não há tela.**

---

# Parte A: os leitores de parâmetro do DP

## REG-101 Leitor das regras da folha (`FOLHA_REGRA`, `DP_CATEGORIA_ENCARGO`)

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | lê um número inteiro de `FOLHA_REGRA` vigente na `data` e devolve valor, id da linha e `fonte` da linha | linha ausente ou `valorInt` nulo ⇒ `ParametroLegalAusenteError` com tabela, chave e data; "nunca cai em valor padrão nem na linha de outra vigência"; discriminador opcional por categoria | [OBS ✔] `RF:55-59`, `:5-8` |
| 2 | lê uma regra de texto e só aceita as formas que o código conhece | valor fora da lista ⇒ tratado como ausente. Listas: `SEMANA_DSR_INICIO` = dias da semana; `SALARIO_HORA_DIVISOR` = `SEMANA_SEIS_DIAS` ou `DIAS_DE_TRABALHO_DA_ESCALA`; `ARREDONDAMENTO_INSS` = `TRUNCAR_POR_FAIXA` ou `MEIO_PARA_CIMA_NO_TOTAL`; `ARREDONDAMENTO` = `MEIO_PARA_CIMA_CENTAVO` ou `TRUNCA_CENTAVO` | [OBS ✔] `RF:62-71`; `FL:131-139` |
| 3 | lê o que a categoria recolhe: `inss` (EMPREGADO, CONTRIBUINTE_INDIVIDUAL ou NENHUM), `fgtsChave` (`FGTS_BP`, `FGTS_APRENDIZ_BP` ou nulo), `irrf` (booleano) | JSON fora do formato ⇒ ausente | [OBS ✔] `RF:74-79`; `FL:146-149`, `:366` |
| 4 | monta o agregado das 13 regras da folha mais o encargo das 4 categorias do núcleo, todas na mesma `data` | uma linha ausente derruba o agregado inteiro; **sem consumidor fora de teste** [OBS ✔ busca da Parte 0] | [OBS ✔] `RF:82-103` |
| 5 | as chaves inteiras têm faixa aceita na publicação (ex.: adicionais de 0 a 100.000 bp) | conferida no formato da linha, não na leitura | [OBS ✔] `FL:111-114`, `:353-356` |

- **Vigência:** é dado da linha (REG-01). **A data que escolhe a linha é argumento**, e cada consumidor escolhe a sua (tabela 0.2):
  admissão, início de vigência do dependente ou hoje. Para o agregado da folha (`regrasFolha`) a data não está escrita em lugar
  nenhum fora de teste, porque não há chamador.
- **Entradas:** fotografia do `LegalParameterService` (REG-01.5), tabelas `FOLHA_REGRA` e `DP_CATEGORIA_ENCARGO` (`RF:22`).
- **Classe:** técnica. **Fonte normativa:** por linha, no campo `fonte` (ver REG-103). O cabeçalho cita a "regra de parâmetro do
  dono, 06/11: 'uma mudança em escala ou em leis não pode mudar de fato alguma coisa além de fórmulas pra nós'" [OBS ✔] `RF:2-3`.

## REG-102 Leitor dos parâmetros da folha (`INSS_EMPREGADO`, `ENCARGO_FOLHA`, `SALARIO_MINIMO`, `IRRF_PF_MENSAL`)

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | escolhe as faixas do INSS vigentes na `data`: por chave `FAIXA_n`, a linha em vigor de maior `vigenteDesde`; ordena por n | **a escolha da vigência está reescrita aqui** (filtro `vigenteDesde > data` ou `data > vigenteAte`), em vez de usar a função do model (REG-01.2); nenhuma linha ⇒ `ParametroLegalAusenteError` | [OBS ✔] `PF:42-49` |
| 2 | exige faixas contíguas (`FAIXA_1..n` sem buraco), limites crescentes e só a última sem limite (`ateCents` nulo = até o teto) | cada violação lança `Error` comum, não `ParametroLegalAusenteError`; o número da faixa é lido por `/^FAIXA_(\d)$/` (um dígito) | [OBS ✔] `PF:50-63` |
| 3 | teto do RGPS, FGTS, alíquota do contribuinte individual e alíquota patronal vêm de `encargosFolhaDe` (`SA/models/taxSimulation`, da simulação fiscal); teto nulo ⇒ ausente | reuso declarado: "encargos pela `encargosFolhaDe` (EFICIENCIA-FISCAL)" | [OBS ✔] `PF:68-69`, `:79-83`, `:5-6` |
| 4 | FGTS do aprendiz e salário mínimo nacional lidos por chave (`ENCARGO_FOLHA`/`FGTS_APRENDIZ_BP`, `SALARIO_MINIMO`/`NACIONAL`) | ausente ⇒ erro | [OBS ✔] `PF:72-76`, `:81`, `:84` |
| 5 | tabela do IRRF de pessoa física pela `tabelaIrrfPfDe` (`SA/models/retencaoParams`, REG-19.2): faixas, redução, valor por dependente; mais `DESCONTO_SIMPLIFICADO_BP` | tabela ausente ⇒ erro; `reducaoArt3A` pode ser nula ("`null` antes de 2026-01-01") | [OBS ✔] `PF:70-71`, `:85-90`, `:34` |
| 6 | o resultado é uma estrutura de números **sem o id nem a `fonte` da linha de onde cada um veio** (diferente de REG-101, que devolve `ValorRegra`) | — | [OBS ✔] `PF:19-39` × `RF:31-35` |

- **Condição de aplicação:** `parametrosFolha()` **não tem consumidor fora de teste** [OBS ✔ busca da Parte 0]. `patronalBp` e
  `salarioMinimoCents` são lidos e nenhuma calculadora de `F/` os recebe diretamente (a alíquota patronal não tem calculadora; o
  mínimo chega a `complementoMinimo` como `MinimoReferencia` montado pelo chamador, `F/variaveis.ts:90-95`) [OBS ✔].
- **Vigência:** dado da linha; a `data` é argumento sem chamador. O cabeçalho diz que este leitor "é o insumo legal do snapshot do
  cálculo do F2 (F-DP-8)" [OBS ✔] `PF:2-3`; o snapshot não existe neste commit.
- **Classe:** técnica. **Fonte citada:** "EC 103/2019 art. 28 I–IV e § 1º" (tabela progressiva), "EC 103 art. 28 IV" (teto),
  "Lei 9.250 art. 3º-A, incl. Lei 15.270/2025" (redução) [OBS ✔] `PF:7`, `:18`, `:34`.

## REG-103 As linhas de parâmetro que o DP lê (de onde vem cada número)

| Tabela | Arquivo de dados | Linhas | Vigências presentes | `fonte` (cópia) | Lida por | Evidência |
|---|---|---|---|---|---|---|
| `FOLHA_REGRA` | `server/prisma/data/legal_parameters_dp_regras_v1.sql:1-25` | 25 linhas, 21 chaves | abertas desde a data da norma citada (1943 a 2021), salvo as três chaves com corte em **2026-12-15 / 2026-12-16** (ver abaixo) e as duas de arredondamento (desde 2026-01-01) | por linha; ex.: "Lei 8.213/1991 art. 60 § 3º (redação da Lei 9.876/1999)" | REG-101 | [OBS ✔] |
| `DP_CATEGORIA_ENCARGO` | mesmo arquivo, `:26-29` | 4 (101, 103, 901, 723) | abertas, desde 1991, 2000, 2008 e 1991 | ex.: "Lei 8.212/1991 art. 12 I \"a\" e art. 20; Lei 8.036/1990 art. 15 caput" | REG-101.3 | [OBS ✔] |
| `INSS_EMPREGADO` | `legal_parameters_dp_v1.sql:1-4` | 4 faixas | desde 2026-01-01, abertas; **nenhuma linha antes de 2026** | "Portaria Interministerial MPS/MF nº 13/2026 (EC 103/2019 art. 28 I–IV e § 1º) — tabela oficial do INSS" | REG-102.1 | [OBS] |
| `ENCARGO_FOLHA` | `legal_parameters_encargo_folha_v1.sql:1-4` e `legal_parameters_dp_v1.sql:5` | 5 chaves (`CI_SEGURADO_BP`, `PATRONAL_BP`, `FGTS_BP`, `TETO_RGPS_CENTS`, `FGTS_APRENDIZ_BP`) | abertas; o teto desde 2026-01-01 | por linha | REG-102.3, .4 | [OBS] |
| `SALARIO_MINIMO` | `legal_parameters_simples_v3.sql:3-5` (carga do Simples) | 3 (2024, 2025, 2026) | por ano | ex.: "Decreto nº 12.797/2025 art. 1º (R$ 1.621,00 a partir de 1º/01/2026)" | REG-102.4 | [OBS] |
| `IRRF_PF_MENSAL` | `legal_parameters_retencoes_v1.sql:319-326` (carga das retenções) | 8 | faixas desde 2025-05-01; redução desde 2026-01-01; dependente desde 2015-04-01 | por linha | REG-102.5; REG-19.2 | [OBS] |
| `ESOCIAL_CATEGORIA` | `legal_parameters_dp_v1.sql:6-52` | 47 | ex.: desde 2014-01-01 | "eSocial S-1.3 (cons. até NT 07/2026 rev. 20/10/2026) — Tabela 01" | REG-123 | [OBS] |
| `ESOCIAL_MOTIVO_AFASTAMENTO` | `legal_parameters_dp_v1.sql:393-448` | 56 | não lido | não lido | REG-127 | [OBS, só contagem] |
| `ESOCIAL_TIPO_DEPENDENTE` | `legal_parameters_dp_dependente_v1.sql:1-11` | 11 | ex.: desde 2014-01-01 | não lido | REG-128 | [OBS] |
| `ESOCIAL_NATUREZA_RUBRICA`, `ESOCIAL_INCIDENCIA_RUBRICA` | `legal_parameters_dp_v1.sql:53-392` | 216 e 124 | não lido | não lido | nenhum leitor em `SD/` fora de teste localizado; o catálogo (REG-122) diz que os códigos foram "escolhidos" nelas | [OBS, só contagem] |

- **Linhas de `FOLHA_REGRA` com corte de vigência** [OBS ✔] `legal_parameters_dp_regras_v1.sql:10-16`:
  `JORNADA_LIMITE_SEMANAL_MIN` = 2640 até 2026-12-15, 2520 de 2026-12-16 a 2027-12-15, 2400 de 2027-12-16 em diante;
  `REPOUSO_DIAS_MIN` = 1 até 2026-12-15, 2 de 2026-12-16 em diante; `SALARIO_HORA_DIVISOR` = `SEMANA_SEIS_DIAS` antes e depois de
  2026-12-16 (atualizado em 19/12/2026: `dp_regras_v2.sql:1` substitui a linha da v1, D-2026-12-19-DP-DIVISOR-SEIS-DIAS). A fonte citada nas linhas novas de jornada e repouso é a "EC 141/2026".
- **Linhas cuja `fonte` não é norma** [OBS ✔]: `dp-regra-divisor-2026-v2` (decisão do dono, D-2026-12-19-DP-DIVISOR-SEIS-DIAS,
  "sem conferência assinada por contador", `dp_regras_v2.sql:1`) e `dp-regra-arredondamento-2026`
  ("Decisão registrada no BRIEF BE-INCR-DP-F2 item 65 (não é lei): meio para cima ao centavo nos demais pontos declarados", `:18`).
  As duas têm `fonteUrl` e `fonteSha256` nulos; as outras 27 têm os dois.
- **Sem linha em nenhum arquivo:** cota e limite do salário-família (só existe `SALARIO_FAMILIA_IDADE_MAX`, `:19`) e percentual do
  adiantamento (que o código diz ser parâmetro da instância, REG-109) [OBS] busca da coleta por `SALARIO_FAMILIA` em `server/prisma`.
- **Quem publicou:** `proposedById` e `publishedById` = `migracao:DP-F2-PR0R`; `motivo` cita o BRIEF, o nó PES-4 e "executa: dono,
  chat, 2026-11-06" [OBS ✔] `:1`. O model não tem campo de validador (F-01.1 do `INVENTARIO-REG.md`).
- **Classe:** fiscal e operacional (dado). **Fonte normativa:** a da coluna `fonte`, não conferida. **Recálculo:** estas tabelas
  estão fora do alcance do job de recálculo (REG-02: "qualquer outra tabela → nenhuma família"); o DP não grava valor calculado
  com elas; grava decisões de aceite tomadas com elas (LIN-102 e LIN-104).

---

# Parte B: calculadoras da folha (todas sem consumidor fora de teste)

Vale para REG-104 a REG-121: **sem consumidor fora de teste [OBS ✔: busca feita, Parte 0]**. Todas são funções puras que devolvem
`{ valor, prova }`. Os números de regra chegam como argumento (`ValorRegra` de REG-101 ou número de REG-102); a data que escolhe a
linha é de quem chamar. "Arredonda" = `arredondarCentavos` no modo da linha `ARREDONDAMENTO` (REG-104.2), uma vez, no valor final.

## REG-104 Fração exata e arredondamento ao centavo

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | toda conta intermediária é fração exata de `bigint` (numerador e denominador, normalizada); nenhuma operação usa `number` | inteiro de entrada que não é inteiro seguro ⇒ erro; denominador zero ⇒ erro | [OBS ✔] `F/fracao.ts:4-7`, `:27-46` |
| 2 | arredonda ao centavo em dois modos: `TRUNCA_CENTAVO` corta em direção ao zero; `MEIO_PARA_CIMA_CENTAVO` leva o meio centavo para longe do zero | o sinal é tratado à parte (valor negativo arredonda em módulo) | [OBS ✔] `F/fracao.ts:52-57` |
| 3 | o modo geral é dado (`FOLHA_REGRA`/`ARREDONDAMENTO`); o do INSS é outra linha (`ARREDONDAMENTO_INSS`, REG-110.3) | — | [OBS ✔] `FL:135-138`; `RF:98-99` |

- **Vigência:** o modo é linha com vigência; as duas fórmulas são fixas no código. **Classe:** técnica. **Fonte citada:** "§2 do
  BRIEF, 'arredondamento só no ponto declarado pela regra'" `F/fracao.ts:4`; "truncar em cada faixa, como o MOS do S-5001 item
  2.13" `FL:135` [OBS ✔]. Relação: F-19.2 do `INVENTARIO-REG.md` lista 8 formas de arredondar percentual na contabilidade; esta é
  mais uma, própria do DP.

## REG-105 Divisor mensal e salário-hora

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | divisor em horas pela forma da linha `SALARIO_HORA_DIVISOR`: `SEMANA_SEIS_DIAS` = minutos semanais ÷ 6 × base de dias ÷ 60; `DIAS_DE_TRABALHO_DA_ESCALA` = minutos por dia × base de dias ÷ 60 | o `6` é literal: "é o nome da forma, não um número de regra" (`:16-17`); base de dias = linha `MENSALISTA_BASE_DIAS` | "CLT art. 64 [D02]; D-2026-12-19-DP-DIVISOR-SEIS-DIAS" `:20` | [OBS ✔] `F/salario.ts:15-28` |
| 2 | salário-hora = salário mensal ÷ divisor, **sem arredondar** (a prova mostra ao centavo só para leitura; a conta seguinte usa a fração) | divisor ≤ 0 ⇒ erro "escala sem minutos" | "CLT art. 64" `:48` | [OBS ✔] `F/salario.ts:34-55` |

- **Entradas:** salário mensal (da versão do vínculo, `DpVinculoVersao.salarioCents`, schema:4153 [OBS]); escala da jornada
  (`DpJornada`); as duas linhas de regra. **Classe:** operacional (trabalhista).

## REG-106 Salário proporcional do mensalista e salário do horista

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | dia "comercial": o último dia do mês e os dias acima da base contam como o dia da base | base = linha `MENSALISTA_BASE_DIAS` | "F-DPF-4 a" `:57` | [OBS ✔] `F/salario.ts:58-62` |
| 2 | dias devidos na competência: admitido no dia *d* recebe base − d + 1; desligado no dia *d* recebe *d*; início ou fim fora do mês ⇒ mês cheio daquele lado; período fora do mês ⇒ 0 | "fevereiro e meses de 31 tratados como 30" (comentário, com a base em 30) | "Item 4 / F-DPF-4 (a)" `:65` | [OBS ✔] `F/salario.ts:69-77` |
| 3 | proporcional = salário × dias devidos ÷ base de dias; arredonda | — | "Lei 605/1949 art. 7º § 2º" `:91`; "Dec. 10.854 art. 157 § 2º [D10]" `:79` | [OBS ✔] `F/salario.ts:80-95` |
| 4 | horista = salário-hora contratual × minutos normais ÷ 60; arredonda | os minutos "vêm do lançamento ou da porta de jornada, não do calendário" | "BRIEF DP-F2 item 37" `:108` (documento interno, não norma) | [OBS ✔] `F/salario.ts:97-112` |

- **Classe:** operacional (trabalhista). O mapa aponta `SALARIO_BASE`, `BOLSA_ESTAGIO` e `PRO_LABORE` para a sub-regra 3
  (`F/rubricaCalculo.ts:50-52`) [OBS ✔].

## REG-107 Faltas e repouso perdido

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | desconto das faltas = salário-hora × minutos de falta ÷ 60; arredonda | o lançamento `FALTAS` vem em minutos | "BRIEF DP-F2 item 36" `:24` (interno) | [OBS ✔] `F/faltas.ts:18-28` |
| 2 | início da semana do repouso = dia da linha `SEMANA_DSR_INICIO` | — | "Dec. 10.854 art. 158 § 4º [D10]" `:5` | [OBS ✔] `F/faltas.ts:31-35` |
| 3 | dias de repouso perdidos = os dias `REPOUSO` do mês (fora da escala e feriados, REG-129) que caem em semana com falta | "o dia do repouso que cai no mês seguinte é da folha de lá"; **lacuna escrita no código: "o lançamento `MANUAL` não tem data"**, e a função precisa das datas das faltas | "Lei 605/1949 arts. 6º e 8º" `:57` | [OBS ✔] `F/faltas.ts:37-61` |
| 4 | repouso perdido = valor do dia × dias perdidos; arredonda | o valor do dia é do chamador: "salário ÷ base de dias no mensalista, minutos por dia × salário-hora no horista" | "Lei 605/1949 art. 6º" `:72` | [OBS ✔] `F/faltas.ts:63-76` |

- **Classe:** operacional (trabalhista).

## REG-108 Afastamento pago pela empresa

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | trecho pago = do início do afastamento até início + N − 1, cortado pelo fim do afastamento e pela competência; sem trecho no mês ⇒ nulo | N = linha `AFASTAMENTO_DIAS_EMPRESA`; os N dias são consecutivos e atravessam competências | "Lei 8.213 art. 60 § 3º [D03]" `:6` | [OBS ✔] `F/afastamento.ts:24-29` |
| 2 | valor = REG-106.3 sobre os dias do trecho, contados no mês comercial (REG-106.2) | só a forma do mensalista; **quem decide se o motivo do afastamento dá direito à regra "é o fatiamento (item 32)", que não existe neste commit** | "Lei 8.213/1991 art. 60 § 3º" `:48` | [OBS ✔] `F/afastamento.ts:35-52`, `:6-7` |

- **Classe:** fiscal (previdenciária) e operacional.

## REG-109 Adiantamento e o desconto dele

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | adiantamento = percentual (bp) × salário contratual ÷ 10.000; arredonda; "sem INSS e sem FGTS" | o percentual é "parâmetro da instância (`DpParametrosFolha`, item 50, PR-5), não lei"; **`DpParametrosFolha` não existe no schema** | "Item 42" `:20` (interno) | [OBS ✔] `F/adiantamento.ts:5-6`, `:20-30` |
| 2 | desconto = o que a execução de adiantamento mais recente da mesma competência pagou; sem execução ⇒ nulo | empate de instante desempata pelo `folhaId`; a execução é tipo de entrada, sem tabela | "BRIEF DP-F2 item 43" `:50` (interno) | [OBS ✔] `F/adiantamento.ts:32-53` |

- **Classe:** operacional. **Vigência:** "salário contratual da versão vigente no dia do pagamento" (comentário `:20`).

## REG-110 INSS do empregado (progressivo)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | por faixa: parcela = min(base, topo da faixa) − piso; contribuição = parcela × alíquota ÷ 10.000; o topo da última faixa é o teto | para na faixa que contém a base | "EC 103/2019 art. 28" (literal no nó de cada faixa) `:36` | [OBS ✔] `F/encargos.ts:26-39` |
| 2 | a base é limitada ao teto antes da conta | base negativa vira 0 | "EC 103 art. 28 § 1º [F1-D01]" `:47` | [OBS ✔] `F/encargos.ts:53-54` |
| 3 | arredondamento em dois modos, pela linha `ARREDONDAMENTO_INSS`: `TRUNCAR_POR_FAIXA` soma as faixas truncadas; o outro arredonda o total exato pelo meio para cima e põe a diferença numa linha de "Ajuste do arredondamento no total" | o truncamento por faixa e o meio para cima do total são literais (`'TRUNCA_CENTAVO'`, `'MEIO_PARA_CIMA_CENTAVO'`); o desvio é um `? :` sem verificação exaustiva: hoje a linha só aceita as duas formas (REG-101.2) | "F-DPF-3 revisto" `:50`; "MOS do S-5001 item 2.13" `FL:135` | [OBS ✔] `F/encargos.ts:35`, `:40-42` |
| 4 | com salário de contribuição já tributado antes na competência (`A`): valor = INSS(min(A + base, teto)) − INSS(min(A, teto)), nunca negativo; A ≥ teto ⇒ 0 | `A` = "outros vínculos da instância, item 41; outra empresa com `ordem = ANTES`, item 78"; **cada um dos dois INSS é arredondado antes da subtração** | "EC 103/2019 art. 28; IN RFB 2.110/2022 art. 36" `:61` | [OBS ✔] `F/encargos.ts:46-65` |

- **Entradas:** base (soma das rubricas com incidência de contribuição, que o chamador monta); faixas e teto de REG-102; o modo de
  REG-101. **Classe:** fiscal.

## REG-111 INSS com outras fontes no mês

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | separa as outras remunerações do mês: só as de ordem `ANTES` entram; as `DEPOIS` ficam fora | remuneração negativa vira 0 | "IN RFB 2.110/2022 art. 36 § 1º I" `:49` | [OBS ✔] `F/outrasRemuneracoes.ts:26`, `:41`, `:46-49` |
| 2 | `A` = soma das de empregado; `C` = soma das de contribuinte individual, que "conta só para o teto, não para o enquadramento nas faixas" | base daqui limitada a teto − A − C; depois REG-110.4 com `A` | "IN RFB 2.110/2022 art. 49 § 2º II" `:48`, `:50`; "arts. 36 e 49" `:53` | [OBS ✔] `F/outrasRemuneracoes.ts:42-45` |
| 3 | a contribuição informada pela outra fonte **não entra na conta** ("só conferência") | o tipo de entrada nem tem o campo | cabeçalho `:8-9`, que cita o dossiê `pesquisas-legais/brief-pes4-f2-contador/relatorio.md` §5 | [OBS ✔] `F/outrasRemuneracoes.ts:4-9`, `:18-22` |

- **Entradas:** `DpOutraRemuneracao` (`remuneracaoCents`, `ordem`, `categoriaOutraFonte`; schema:4245 em diante [OBS]). A entrada
  é gravada por rota (ligada, REG-131); a conta, não. **Classe:** fiscal.

## REG-112 INSS do contribuinte individual

- **Enunciado:** alíquota (bp) × base ÷ 10.000, com a base limitada a teto − já contribuído (mínimo 0); arredonda [OBS ✔]
  `F/encargos.ts:71-88`.
- **Entradas:** a alíquota chega como argumento (`ciSeguradoBp`, de REG-102.3). **Classe:** fiscal.
- **Fonte citada:** "Lei 8.212 art. 28 III [F1-D02]; Lei 10.666 [F1-D03]" `:69`; "Lei 8.212/1991 art. 28 III" `:84` [OBS ✔].

## REG-113 FGTS do mês

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | FGTS = base × bp ÷ 10.000; arredonda | base negativa vira 0; a `fonte` do nó é um valor padrão literal do parâmetro da função | "Lei 8.036/1990 art. 15" `:91` | [OBS ✔] `F/encargos.ts:90-94` |
| 2 | a categoria decide qual alíquota: a chave (`FGTS_BP` ou `FGTS_APRENDIZ_BP`) vem da linha `DP_CATEGORIA_ENCARGO`, "não de um `if` por categoria"; chave nula ⇒ não calcula | — | "Item 7" `:97` (interno) | [OBS ✔] `F/encargos.ts:100-111` |

- **Classe:** fiscal.

## REG-114 IRRF mensal da folha

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | chama `calcularIrrfPf` (REG-19.2 do `INVENTARIO-REG.md`: a mesma função da retenção de pessoa física) com a base, o INSS do mês como previdência, o número de dependentes e o que a mesma fonte já pagou e reteve no mês | **pensão = 0 fixo** ("pensão é F3"); dispensa por valor mínimo vem da função reusada | "Lei 7.713/1988 art. 7º § 1º" `:143`; "Lei 9.250 art. 4º IV" `:116`; "Lei 9.430/1996 art. 67" `:151` | [OBS ✔] `F/encargos.ts:126-155` |
| 2 | **a tabela é a da data de pagamento, não a da competência** | `dataPagamento` é entrada | "(D-3)" `:122` (decisão interna) | [OBS ✔] `F/encargos.ts:122-123`, `:135` |
| 3 | o número de dependentes é a contagem dos que têm `deduzIrrf` e estão vigentes na data | o valor por dependente vem da tabela do IRRF | "Lei 9.250/1995 art. 4º III [D05]" `SD/models/dependente.ts:15` | [OBS ✔] `SD/models/dependente.ts:18-20` |

- **Classe:** fiscal. **Vigência:** é a única calculadora de `F/` em que o código escreve qual data escolhe a tabela.

## REG-115 Hora extra

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | adicional que vale = o da lei ou o da convenção coletiva, se informado e maior | "a chave da CCT entra no `CCT_CHAVES` quando a primeira CCT real trouxer a cláusula" | "§5 do BRIEF" `:19` (interno) | [OBS ✔] `F/variaveis.ts:17-23` |
| 2 | hora extra = salário-hora × minutos ÷ 60 × (1 + adicional ÷ 10.000); arredonda uma vez | o adicional da lei são as linhas `HE_ADICIONAL_BP` e `HE_REPOUSO_ADICIONAL_BP` (`RF:89-90`) | "CLT art. 59 § 1º [D02]"; "Lei 605 art. 9º [D01]" `:26-27` | [OBS ✔] `F/variaveis.ts:29-39` |

- **Classe:** operacional (trabalhista).

## REG-116 Adicional noturno

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | horas noturnas = minutos de relógio × 60 ÷ duração da hora noturna em segundos (linha `NOTURNO_HORA_SEGUNDOS`) | — | "CLT art. 73 § 1º [D02]" `:41` | [OBS ✔] `F/variaveis.ts:42-44` |
| 2 | adicional = salário-hora × horas noturnas × adicional ÷ 10.000; arredonda | **a janela noturna não é aplicada aqui**: "os minutos chegam já classificados […]: quem classifica é o `DP-PONTO` ou o operador no lançamento manual". As linhas `NOTURNO_INICIO_MIN` e `NOTURNO_FIM_MIN` são lidas pelo agregado (`RF:91`) e nenhuma calculadora de `F/` as recebe | "CLT art. 73 caput e § 1º [D02]" `:47` | [OBS ✔] `F/variaveis.ts:46-72`; `RF:41`, `:91` |

- **Classe:** operacional (trabalhista).

## REG-117 Repouso remunerado sobre variáveis

- **Enunciado:** variáveis × dias de repouso ÷ dias de trabalho do mês; arredonda [OBS ✔] `F/variaveis.ts:78-88`.
- **Condições:** mês sem dia de trabalho na escala ⇒ erro; os dois números saem de `diasDoMes` (REG-129).
- **Classe:** operacional (trabalhista). **Fonte citada:** "Lei 605 art. 7º 'a'/'b' [D01]; Súm. 172 [D14] e 27 [D13] do TST" `:75-76` [OBS ✔].

## REG-118 Complemento até o mínimo, piso proporcional e valor informado

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | complemento = max(0, mínimo − remuneração), "sem desconto no mês seguinte" | o mínimo de referência (salário mínimo, mínimo-hora do aprendiz ou piso da convenção) é montado pelo chamador | "CLT art. 78 parágrafo único [D02]; CF art. 7º VII [F1-D12]" `:98-99` | [OBS ✔] `F/variaveis.ts:90-111` |
| 2 | piso proporcional = piso × minutos semanais ÷ limite semanal vigente (linha `JORNADA_LIMITE_SEMANAL_MIN`); arredonda | "quem decide se a jornada é de tempo parcial é o chamador (lacuna registrada no PR-0)"; o comentário registra mudança futura: "depois de 16/12/2026 o divisor é o limite vigente, EC 141 art. 2º" | "CLT art. 58-A § 1º [D02]" `:115` | [OBS ✔] `F/variaveis.ts:113-127` |
| 3 | rubrica informada em valor (`COMISSAO`) = o valor do lançamento, sem conta | — | "Item 38" `:130` (interno) | [OBS ✔] `F/variaveis.ts:129-135` |

- **Classe:** operacional (trabalhista).

## REG-119 Salário-família

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | sem dependente elegível ⇒ nulo (sem linha e sem aviso) | a elegibilidade é REG-128 | — | [OBS ✔] `F/salarioFamilia.ts:38` |
| 2 | **sem a tabela de cota e limite ⇒ pendência não bloqueante `SALARIO_FAMILIA_SEM_PARAMETRO`**: "o holerite sai sem o salário-família" | "a cota e o limite são dado com vigência (portaria anual) e **ainda não têm linha** (F-DPF-7)"; decisão citada: "dono, 06/11: 'Calcula e avisa'"; "nunca um valor padrão" | cabeçalho `:5-8` | [OBS ✔] `F/salarioFamilia.ts:39-50` |
| 3 | com tabela: remuneração ≤ limite ⇒ cota × dependentes elegíveis; acima ⇒ 0 (a prova diz por quê) | a remuneração que define o direito "é o salário de contribuição somado de todos os vínculos […]: o chamador a soma"; **sem arredondamento e sem proporção por dias** | "Lei 8.213/1991 arts. 65 e 66" `:63`; "[S01 do dossiê brief-pes4-f2-contador §8]" `:11` | [OBS ✔] `F/salarioFamilia.ts:51-68`, `:10-11` |

- **Classe:** fiscal (previdenciária). **Vigência:** a tabela é argumento (`TabelaSalarioFamilia | null`); não há leitor que a monte.

## REG-120 Prova do cálculo (de onde veio cada número)

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | toda calculadora devolve uma árvore de nós com rótulo, valor e `fonte`; os filhos marcados `soma` somam o valor do pai | `provaIncoerente` lista os nós cuja soma não bate | [OBS ✔] `F/calcNode.ts:4-6`, `:12-23`, `:38-42` |
| 2 | a `fonte` de um nó tem duas origens: **o id da linha do parâmetro** (`LP:<id>`, para os números de REG-101) ou **um texto de artigo escrito no código** (`'CLT art. 64'`, `'Lei 605/1949 art. 7º § 2º'`, `'EC 103/2019 art. 28'`, `'Lei 8.036/1990 art. 15'`, `'Lei 8.213/1991 art. 60 § 3º'`, `'CLT art. 59 § 1º'`, `'CLT art. 73'`, `'Lei 9.430/1996 art. 67'`, e outros) | os números de REG-102 (faixas e alíquotas do INSS, FGTS, teto) entram na prova **sem** `LP:<id>`, porque o leitor não devolve o id (REG-102.6) | [OBS ✔] `F/calcNode.ts:32-35`; `F/salario.ts:48`, `:91`; `F/encargos.ts:36`, `:61`, `:84`, `:91`, `:151`; `F/afastamento.ts:48`; `F/variaveis.ts:35`, `:64` |
| 3 | a prova vive só em memória: não há tabela nem campo que a guarde | — | [OBS ✔] schema (Parte 0) |

- **Classe:** técnica. Relação com a forma-alvo: é a peça que guardaria "a regra e a versão que produziram o valor"; hoje não é
  gravada e, para os parâmetros de REG-102, não carrega a versão.

## REG-121 Mapa rubrica → calculadora

- **Enunciado:** cada uma das 19 rubricas do catálogo (REG-122) aponta para uma ou mais calculadoras; rubrica sem entrada não
  compila (`satisfies Record<RubricaCodigo, …>`) [OBS ✔] `F/rubricaCalculo.ts:22-41`, `:49-69`.
- **Condições:** mais de uma calculadora = "a forma muda com o vínculo (mensalista × horista, empregado × contribuinte individual
  pela linha `DP_CATEGORIA_ENCARGO`, mínimo × piso da CCT)" `:46-47`; **o mapa não diz qual das formas se aplica nem a ordem de
  avaliação** ("a ordem é a lista do item 35 (PR-4)", `:9-10`) [OBS ✔]. Sem consumidor.
- **Classe:** técnica.

---

# Parte C: catálogo de rubricas (ligado só como leitura e como validação do lançamento)

## REG-122 Enquadramento das rubricas (natureza e incidências)

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | guarda, em código, 19 rubricas com tipo, natureza, incidência de contribuição previdenciária (`cp`), de IRRF e de FGTS, categorias aceitas e família de cálculo | "dado em código, sem intérprete e sem fórmula"; valida o formato na carga do módulo | [OBS ✔] `SD/models/rubricas/catalogo.ts:4-7`, `:19-36`, `:46-73`; [OBS] `:74-235` |
| 2 | o enquadramento "é escolha do executor e vai ao contador"; a marca `RUBRICAS_CONFERIDAS_PELO_CONTADOR` é `false` e sai na resposta de `GET /dp/rubricas` (`conferidoPeloContador`) | 4 rubricas com a nota "AMBÍGUO … vai ao contador" (`HORA_EXTRA_100` `:119`, `AFASTAMENTO_EMPRESA_15D` `:196`, `ADIANTAMENTO` `:205`, `SALARIO_FAMILIA` `:224-225`) e 7 com "inferido" (`ADICIONAL_NOTURNO`, `COMISSAO`, `FALTAS`, `DSR_PERDIDO`, `COMPLEMENTO_MINIMO`, `COMPLEMENTO_PISO`, `DESCONTO_ADIANTAMENTO`) | [OBS ✔] `catalogo.ts:9-11`, `:39-40`; [OBS] as notas por rubrica e `Sv/DpRubricaService.ts:21-23` |
| 3 | rubrica publicada não muda de enquadramento: `published.json` guarda o SHA-256 de `{codigo, natureza, incidencia}` das 19 | quem compara é um teste; o serviço não lê o arquivo | [OBS ✔] `catalogo.ts:5-6`; [OBS] `published.json:1-78`, `DpRubricaService.ts` |
| 4 | o catálogo decide, no lançamento, se a rubrica existe, se é informada e se vale para a categoria do vínculo (REG-131.1) | **nenhum cálculo usa as incidências**: as bases de INSS, IRRF e FGTS são "soma das rubricas com incidência" que o chamador das calculadoras montaria (REG-110, REG-114), e não há chamador | [OBS] `SD/models/lancamento.ts:52-57`; [OBS ✔] `F/encargos.ts:114` |

Enquadramento copiado do código ([OBS] coleta, `catalogo.ts`, linha da natureza entre parênteses; `cp / irrf / fgts`):

| Rubrica | Natureza | cp / irrf / fgts | Cálculo | Categorias |
|---|---|---|---|---|
| `SALARIO_BASE` | 1000 (`:51` ✔) | 11 / 11 / 11 | CONTRATUAL | 101, 103 |
| `BOLSA_ESTAGIO` | 1350 (`:60` ✔) | 00 / 11 / 00 | CONTRATUAL | 901 |
| `PRO_LABORE` | 3508 (`:69` ✔) | 11 / 11 / 00 | CONTRATUAL | 723 |
| `INSS_SEGURADO` | 9201 (`:78`) | 31 / 41 / 00 | LEGAL | 101, 103, 723 |
| `IRRF` | 9203 (`:87`) | 00 / 31 / 00 | LEGAL | 101, 103, 901, 723 |
| `FGTS_MES` (informativa) | 9908 (`:96`) | 00 / 9 / 00 | LEGAL | 101, 103 |
| `HORA_EXTRA_50`, `HORA_EXTRA_100` | 1003 (`:110`, `:119`) | 11 / 11 / 11 | INFORMADO | 101 |
| `ADICIONAL_NOTURNO` | 1205 (`:128`) | 11 / 11 / 11 | INFORMADO | 101, 103 |
| `COMISSAO` | 1207 (`:137`) | 11 / 11 / 11 | INFORMADO | 101, 103 |
| `FALTAS` | 9207 (`:146`) | 11 / 11 / 11 | INFORMADO | 101, 103 |
| `DSR_VARIAVEIS` | 1012 (`:160`) | 11 / 11 / 11 | DERIVADO | 101, 103 |
| `DSR_PERDIDO` | 9211 (`:169`) | 11 / 11 / 11 | DERIVADO | 101, 103 |
| `COMPLEMENTO_MINIMO`, `COMPLEMENTO_PISO` | 1099 (`:178`, `:187`) | 11 / 11 / 11 | DERIVADO | 101, 103 |
| `AFASTAMENTO_EMPRESA_15D` | 1050 (`:196`) | 11 / 11 / 11 | CONTRATUAL | 101, 103 |
| `ADIANTAMENTO` | 5501 (`:205`) | 00 / 9 / 00 | CONTRATUAL | 101, 103 |
| `DESCONTO_ADIANTAMENTO` | 9200 (`:214`) | 00 / 9 / 00 | DERIVADO | 101, 103 |
| `SALARIO_FAMILIA` | 1409 (`:223`) | 51 / 79 / 00 | LEGAL | 101, 103 |

- **Vigência:** sem vigência (valor fixo no código; a regra do projeto é "mudança vira código novo", `:5-6`).
- **Entradas:** nenhuma em tempo de execução. Os códigos foram "escolhidos nas tabelas carregadas no PR-2
  (`legal_parameters_dp_v1.sql`)" `:9`; nenhum código confere, em execução, se o código escolhido existe na tabela.
- **Classe:** fiscal (classificação). **Fonte citada:** "natureza: Tabela 03 [D10 …]; `cp`/`fgts`: domínios de `codIncCP` e
  `codIncFGTS` do S-1010 [D09 …]; `irrf`: Tabela 21 [D10 …]" `:12-14` [OBS ✔]. **Validador:** nenhum; o código registra a
  pendência. **Estado:** assumida.

---

# Parte D: cadastro, vínculo e eventos (ligados por rota)

## REG-123 Categorias aceitas e natureza do vínculo

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | só aceita as categorias 101, 103, 901 e 723 | fora da lista ⇒ 400 `DP_CATEGORIA_FORA_DO_NUCLEO`; lista fixa no código | "F-DPB-1, dono, 02/11: '101+103+901+723'" `:11` (decisão, não norma) | [OBS ✔] `SD/models/vinculo.ts:11-12`; [OBS] `Sv/DpVinculoService.ts:411-418` |
| 2 | natureza derivada do `evento` da categoria na linha `ESOCIAL_CATEGORIA`: `S-2200` ⇒ EMPREGO; `S-2300` ⇒ TSVE; outro ⇒ nulo | sem linha vigente ⇒ erro de validação; os dois códigos de evento são literais; **a natureza não é gravada**: é refeita a cada uso | "Item 39 … (item 23)" `:32` (interno) | [OBS ✔] `vinculo.ts:32-37`; `Sv/DpAfastamentoFeriasService.ts:199-205`; [OBS] `Sv/DpVinculoService.ts:284-292` |
| 3 | a mesma leitura da natureza está escrita em dois serviços | os dois leem em `dataInicio` do vínculo | — | idem |
| 4 | vínculo de emprego exige cargo e jornada na versão | — | literal da mensagem "(S-2200)" | [OBS] `Sv/DpVinculoService.ts:301-303` |

- **Vigência:** a linha da categoria é escolhida pela **data de início do vínculo** [OBS ✔] `Sv/DpVinculoService.ts:178`, `:218`.
- **Classe:** operacional (trabalhista) e fiscal (define qual evento do eSocial). **Entradas:** `DpVinculo.categoria`, `dataInicio`.

## REG-124 Idade e prazo por categoria na admissão

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | 101: idade completa na admissão ≥ `EMPREGADO_IDADE_MIN` | senão 400 `DP_IDADE_MINIMA` | [OBS ✔] `SD/models/vinculo.ts:107-112` |
| 2 | 103: idade ≥ `APRENDIZ_IDADE_MIN`; sem `pcd`, idade < `APRENDIZ_IDADE_MAX` na admissão | senão 400 `DP_APRENDIZ_IDADE` | [OBS ✔] `vinculo.ts:113-122` |
| 3 | 103: `dataTermino` obrigatória, **para todos, inclusive `pcd`** (a checagem vem antes do retorno do `pcd`) | senão 400 `DP_APRENDIZ_PRAZO`; o comentário diz "`dataTermino` obrigatória e no máximo `dataInicio` + prazo − 1 dia, salvo `pcd`" (Q-02) | [OBS ✔] `vinculo.ts:123-126`, `:101-103` |
| 4 | 103 sem `pcd`: idade no término < máxima; meses completos do início ao término < `APRENDIZ_PRAZO_MAX_MESES` | — | [OBS ✔] `vinculo.ts:126-133` |
| 5 | 901 e 723: nenhuma regra de idade nem de prazo | — | [OBS ✔] `vinculo.ts:84-89`, `:113` |
| 6 | idade = diferença de anos, menos 1 se o mês-dia da data é menor que o do nascimento (comparação de texto) | "o aniversário conta no próprio dia"; nascido em 29/02: em ano não bissexto a comparação só vira em 01/03 [INF: do texto `'02-28' < '02-29'`] | [OBS ✔] `vinculo.ts:39-43` |
| 7 | a mensagem de erro leva o número e a `fonte` da linha, não do código | — | [OBS ✔] `vinculo.ts:95`; `RF:105-111` |

- **Vigência:** os quatro números são linhas de `FOLHA_REGRA` lidas **na data de admissão** [OBS ✔] `Sv/DpVinculoService.ts:180-184`.
  A checagem roda só ao criar o vínculo (`createVinculo`); mudança posterior de nascimento, `pcd` ou data de término: não lido.
- **Entradas:** `DpTrabalhador.nascimento`, `pcd`; `dataInicio`, `dataTermino` do pedido.
- **Classe:** operacional (trabalhista). **Fonte citada:** "valores iniciais: 16 e 14 anos, CF art. 7º XXXIII [F1-D12]; menos de
  24 anos e 24 meses, CLT arts. 428 caput e § 3º e 433 [F1-D05]" `vinculo.ts:99-100` [OBS ✔]; a `fonte` de cada linha (REG-103).

## REG-125 Versão do vínculo (salário, cargo, jornada) e pró-labore

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | a 1ª versão começa na data de início do vínculo e nasce na mesma transação | — | [OBS ✔] `Sv/DpVinculoService.ts:194-195` |
| 2 | versão nova não começa antes do vínculo; fecha a anterior na véspera; não entra se já houver versão que começa na mesma data ou depois | 400 `DP_VERSAO_ANTES_DO_INICIO`; 409 `DP_VERSAO_SOBREPOSTA`; INV-31 | [OBS ✔] `Sv/DpVinculoService.ts:211-235` |
| 3 | versão vigente numa data: a única que cobre a data; nenhuma ⇒ nulo; mais de uma ⇒ erro | vigência inclusiva nas duas pontas (REG-130) | [OBS ✔] `SD/models/vinculo.ts:168-178`; [OBS] `SD/models/vigencia.ts:57-61` |
| 4 | a unidade do salário é um dos 7 códigos de `undSalFixo` do S-2200, transcritos no código | lista fixa | [OBS ✔] `vinculo.ts:15-28` |
| 5 | pró-labore (723): o trabalhador tem de ser sócio pessoa física com o mesmo CPF; a vigência do vínculo tem de caber na participação do sócio; **recusa se o perfil fiscal do ano da admissão é MEI** | sem perfil fiscal do ano ⇒ aceita; 400 `DP_PRO_LABORE_SEM_SOCIO`, `DP_PRO_LABORE_FORA_DA_SOCIEDADE`, `DP_PRO_LABORE_MEI` | [OBS] `Sv/DpVinculoService.ts:320-337` |
| 6 | correção de versão e de trabalhador grava na auditoria só o HMAC dos campos alterados, nunca o valor | sem a chave ⇒ 503 antes de gravar | [OBS ✔] `vinculo.ts:136-156`; `Sv/DpVinculoService.ts:238` |

- **Vigência:** `vigenteDesde`/`vigenteAte` da versão (INV-31). **Classe:** operacional (trabalhista).
- **Fonte citada:** `undSalFixo`: "leiaute S-1.3 [D09 …, linha 15913]" `vinculo.ts:16-17` [OBS ✔]; pró-labore: "[D11 MOS §2.1]"
  `Sv/DpVinculoService.ts:320-321` [OBS].
- **Efeito:** `DpVinculoVersao.salarioCents` é a entrada de salário de todas as calculadoras da Parte B; hoje ninguém a lê para calcular.

## REG-126 Períodos de férias e implantação

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | só a natureza EMPREGO tem período de férias; TSVE ⇒ lista vazia | — | — | [OBS ✔] `Sv/DpAfastamentoFeriasService.ts:164-169` |
| 2 | aquisitivo: a cada N meses desde a admissão; termina na véspera do aniversário do contrato | N = linha `FERIAS_AQUISITIVO_MESES` | "[D05 CLT art. 130 caput]" `:4` | [OBS ✔] `SD/models/ferias.ts:60-68` |
| 3 | concessivo: os M meses seguintes ao aquisitivo | M = linha `FERIAS_CONCESSIVO_MESES` | "[D05 CLT art. 134 caput]" `:6` | [OBS ✔] `ferias.ts:69` |
| 4 | soma de meses: dia que não existe no mês de destino rola para o dia 1 do mês seguinte (admissão em 29/02 ⇒ aniversário em 01/03 em ano não bissexto) | "leitura adotada no BRIEF; o contador confirma no golden, §5" | — | [OBS ✔] `ferias.ts:9-10`, `:30-48` |
| 5 | lista os períodos cujo aquisitivo começa até a data de referência e até o término do contrato; inclui o aquisitivo em curso | "os períodos têm sempre N meses: o F1 não proporcionaliza"; "fora do F1: dias de direito por faltas [art. 130 I–IV] e perda do direito [art. 133]" | — | [OBS ✔] `ferias.ts:55-72`, `:11` |
| 6 | implantação de férias: o aquisitivo informado tem de ser início de um período da lista; uma viva por (vínculo, aquisitivo); dias gozados de 0 a 30 | 400 `DP_FERIAS_PERIODO_INEXISTENTE`; 409; o `0..30` é limite fixo no DTO | — | [OBS ✔] `Sv/DpAfastamentoFeriasService.ts:119-143`; [OBS] `SD/dtos/DpAfastamentoFeriasDto.ts:43`, schema:4187; INV-32 |
| 7 | a leitura devolve os períodos com os dias gozados implantados; **não calcula saldo** | "sem saldo no F1 (o saldo depende das faltas, CLT art. 130)" | — | [OBS ✔] `Sv/DpAfastamentoFeriasService.ts:102-113`; [OBS] `:36` |

- **Vigência:** N e M são lidos **na data de admissão do vínculo, em toda leitura** [OBS ✔] `Sv/DpAfastamentoFeriasService.ts:170`:
  o contrato usa para sempre a linha vigente no dia em que começou.
- **Entradas:** `DpVinculo.dataInicio`, `dataTermino`; `dataRef` da consulta; `DpFeriasImplantacao`.
- **Classe:** operacional (trabalhista). **Ligado:** `GET /dp/vinculos/:id/ferias` e a implantação.

## REG-127 Afastamento

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | o motivo tem de estar vigente na linha `ESOCIAL_MOTIVO_AFASTAMENTO` na data de início do afastamento | senão erro de validação; o DTO aceita dois dígitos | [OBS ✔] `Sv/DpAfastamentoFeriasService.ts:68`, `:85`, `:191-197`; [OBS] `SD/dtos/DpAfastamentoFeriasDto.ts:18` |
| 2 | início ≥ início do vínculo; fim ≥ início; sem sobreposição com outro afastamento vivo do mesmo vínculo (fim nulo = em aberto) | 409 `DP_AFASTAMENTO_SOBREPOSTO`; não confere o término do vínculo | [OBS ✔] `:84`, `:174-189` |
| 3 | o motivo fica fora da auditoria ("pode ser dado de saúde") | — | [OBS ✔] `:208-209`; [OBS] `:24-26` |
| 4 | **o afastamento gravado não muda nenhum cálculo**: a regra dos dias pagos pela empresa (REG-108) não tem consumidor, e "quem decide se o motivo dá direito" não existe | — | [OBS ✔] Parte 0; `F/afastamento.ts:6-7` |

- **Vigência:** a data de início do afastamento escolhe a linha do motivo. **Classe:** operacional (trabalhista) e fiscal (previdenciária).
- **Fonte citada:** "Tabela 18 do eSocial" `:191`, `:195` [OBS ✔].

## REG-128 Dependente: dedução do IRRF e salário-família

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | o tipo do dependente tem de estar vigente na linha `ESOCIAL_TIPO_DEPENDENTE` no início da vigência do dependente | senão erro de validação | "Tabela 07" | [OBS] `Sv/DpDependenteService.ts:115-118` |
| 2 | marcar `salarioFamilia` exige tipo 03, 06, 10 ou 11 | **lista fixa no código**: "Leitura do executor, registrada no PR" | "Lei 8.213/1991 art. 65 remete ao art. 16 § 2º [D03] … (redação da Lei 15.108/2025)" `:23-26` | [OBS ✔] `SD/models/dependente.ts:22-28`, `:44-49` |
| 3 | marcar `salarioFamilia` exige, se não for inválido, idade < `SALARIO_FAMILIA_IDADE_MAX` **na data de início da vigência do dependente** | "leitura: o direito cessa ao completar a idade"; inválido ignora a idade; **a marca gravada não é reavaliada depois** [INF: a checagem só existe na validação de escrita, `Sv/DpDependenteService.ts:119`] | "Lei 8.213 art. 66: 'até 14 anos de idade ou inválido de qualquer idade' [D03]" `:39-40` | [OBS ✔] `dependente.ts:37-56`; `Sv/DpDependenteService.ts:119` |
| 4 | dependentes que deduzem IRRF numa data = os que têm `deduzIrrf` e estão vigentes | a marca `deduzIrrf` é informada, sem regra de tipo ou idade; **a função não tem consumidor fora de teste** | "Lei 9.250/1995 art. 4º III [D05]" `:15` | [OBS ✔] `dependente.ts:14-20`; [OBS] busca da coleta |

- **Entradas:** `DpDependente` (`tipo`, `nascimento`, `invalido`, `deduzIrrf`, `salarioFamilia`, vigência; schema:4200-4219 [OBS]).
- **Classe:** fiscal. **Ligado:** as sub-regras 1 a 3 rodam na escrita do dependente; a 4, não.

## REG-129 Jornada, escala e dias do mês

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | recusa a escala de tipo `'2'` (12 × 36) | lista fixa `['2']`; "fica para o DP-PONTO (F6)"; 400 `DP_ESCALA_IRREGULAR` | [OBS] `SD/models/escala.ts:19-20`, `:26-29` |
| 2 | minutos semanais = minutos por dia × dias de trabalho; se informado, tem de bater | **o resultado é gravado em `DpJornada.minutosSemanais`** (LIN-103) | [OBS ✔] `Sv/DpCadastroService.ts:218-222`; [OBS] `escala.ts:30-37` |
| 3 | jornada usada por versão de vínculo: os campos de cálculo não mudam mais | 409 `DP_JORNADA_EM_USO`: "mudança = jornada nova + versão nova do vínculo" | [OBS ✔] `Sv/DpCadastroService.ts:199-211` |
| 4 | jornada sem `minutosPorDia` (migrada) não tem escala; "a migração não inventa" | sem escala, o salário-hora (REG-105) não se calcula | [OBS ✔] `Sv/DpCadastroService.ts:212-216` |
| 5 | **avisos, não bloqueios:** minutos semanais acima de `JORNADA_LIMITE_SEMANAL_MIN` ⇒ `JORNADA_ACIMA_DO_LIMITE`; 7 − dias de trabalho abaixo de `REPOUSO_DIAS_MIN` ⇒ `REPOUSO_ABAIXO_DO_MINIMO` | "aviso, não 400, porque a jornada pode ter sido contratada antes da virada; o bloqueio é do cálculo (item 44)", e o cálculo não existe; o aviso sai só na resposta de criar ou alterar e **não é gravado** | [OBS ✔] `Sv/DpCadastroService.ts:225`, `:229-234`; [OBS] `escala.ts:46-68`, `:115-117` |
| 6 | dias do mês: trabalho = dia da semana marcado na escala que não é feriado; repouso = o resto | os feriados vêm de linhas legais (nacional, eleição, local do município), por `isHoliday` (não lido); **sem consumidor fora de `F/`** | [OBS] `escala.ts:119-125`, `:134-145`; busca da coleta |

- **Vigência:** os dois limites do aviso são lidos **na data de hoje da unidade** [OBS ✔] `Sv/DpCadastroService.ts:229-233`. As
  linhas mudam em 2026-12-16 e em 2027-12-16 (REG-103).
- **Classe:** operacional (trabalhista). **Fonte citada:** "Item 71", "F-DPF-2 a" (internos); a `fonte` das linhas (REG-103).

## REG-130 Competência e vigência

| k | O que o código faz | Evidência |
|---|---|---|
| 1 | competência `AAAA-MM`; primeiro e último dia pelo calendário real (`Date.UTC(ano, mes, 0)`) | [OBS] `SD/models/competencia.ts:12-15`, `:27-36`; SOT-12 |
| 2 | vigência inclusiva nas duas pontas; `vigenteAte` nulo = sem fim; sobreposição por interseção; comparação de texto `AAAA-MM-DD` | [OBS] `SD/models/vigencia.ts:39-52`; INV-31 |
| 3 | "no molde do LegalParameter": a mesma regra de REG-01.2, escrita de novo para os dados do DP | [OBS] `vigencia.ts:4-7` |
| 4 | o mês comercial da folha (REG-106.1) é outra contagem, só das calculadoras: os dois calendários convivem | [OBS ✔] `F/salario.ts:58-62` × [OBS] `competencia.ts:34` |

- **Classe:** técnica. **Fonte citada:** "F-DP-8 → b" `vigencia.ts:4` (interno). Sem número de regra legal.

## REG-131 Lançamentos de entrada e outra remuneração

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | lançamento válido: a rubrica existe, é informada (`INFORMADO`) e vale para a categoria do vínculo; a competência cruza o vínculo; só a unidade da rubrica; quantidade > 0 | 400 `DP_LANCAMENTO_INVALIDO` | [OBS] `SD/models/lancamento.ts:51-66` |
| 2 | unidade por rubrica, fixa no código: horas extras, adicional noturno e faltas em minutos; comissão em valor | "FALTAS em minutos (a falta do dia inteiro = os minutos do dia da escala; leitura registrada no PR)"; o lançamento de falta não tem data (REG-107.3) | [OBS] `lancamento.ts:14-24` |
| 3 | pela rota, a origem é sempre `MANUAL` | — | [OBS] `Sv/DpLancamentoService.ts:78`; `SD/dtos/DpLancamentoDto.ts:34` |
| 4 | precedência ponto × manual: com ponto ativo e com itens, cada lançamento manual de rubrica de jornada vira pendência bloqueante | **a função não é chamada por nenhum serviço** | [OBS] `lancamento.ts:76-96`; busca da coleta |
| 5 | outra remuneração: uma viva por (vínculo, competência); remuneração > 0; contribuição ≥ 0; documento obrigatório | 409; INV-32 | [OBS] `Sv/DpLancamentoService.ts:163-169`; `DpLancamentoDto.ts:57-63` |
| 6 | o valor do lançamento e da outra remuneração vai à auditoria só como HMAC | sem a chave ⇒ 503 | [OBS] `Sv/DpLancamentoService.ts:179-200` |
| 7 | gravar, alterar ou apagar lançamento não marca nada como desatualizado | "marcar a folha desatualizada é do PR-5 (item 52), que cria a `DpFolha`" | [OBS] `Sv/DpLancamentoService.ts:53` |

- **Classe:** operacional. **Fonte citada:** "IN 2.110 art. 49 § 3º manda arquivar a declaração ou o holerite" (documento) e "IN RFB
  2.110 art. 36 § 1º I" (ordem) `DpLancamentoDto.ts:59-62` [OBS].
- **Efeito:** os lançamentos são gravados e nenhuma calculadora os lê (Parte 0).

## REG-132 Convenção coletiva e piso

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | a convenção guarda parâmetros com vigência; a única chave aceita é `PISO_SALARIAL_CENTS`, por cargo | lista fixa `CCT_CHAVES`; valor inteiro positivo ("centavos ou bp, pela chave") | [OBS] `SD/models/cadastros.ts:23-28`; `SD/dtos/DpCadastrosDto.ts:103`, `:111`; schema:4071 |
| 2 | a vigência do parâmetro tem de caber na da convenção; sem sobreposição por (convenção, chave, cargo) | 400; 409 `DP_VERSAO_SOBREPOSTA`; INV-31 | [OBS] `Sv/DpCadastroService.ts:342-383`, `:415-427` |
| 3 | parâmetro vigente numa data: o de maior `vigenteDesde` entre os vivos que cobrem a data | **a função não tem consumidor fora de teste**: o piso é gravado e nenhum cálculo o lê (REG-118) | [OBS] `cadastros.ts:38-57`; busca da coleta |

- **Classe:** operacional (trabalhista). **Fonte citada:** "CF art. 7º V [D12]" `cadastros.ts:23-27` [OBS].
- **Fonte do dado:** a convenção exige o campo `fonte` (3 a 500 caracteres) e o parâmetro, a `clausula` [OBS] `DpCadastrosDto.ts:86`, `:104`.

---

# Parte E: linhagem

## LIN-101 Valores das rubricas da folha (salário, descontos, INSS, IRRF, FGTS, líquido)

- **Onde aparece:** **em lugar nenhum.** Não há holerite, folha, resumo, lançamento contábil, guia nem evento que mostre um valor
  calculado pelo DP [OBS ✔ Parte 0].
- **Origem prevista no código:** `DpVinculoVersao.salarioCents` e `unidadeSalario`; `DpJornada` (escala); `DpLancamento`
  (`quantidadeMin`, `valorCents`); `DpOutraRemuneracao.remuneracaoCents`; `DpAfastamento`; `DpDependente`; as tabelas de REG-103.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| ler regras e parâmetros na data | REG-101, REG-102 | `RF:82`, `PF:66` | [OBS ✔], sem chamador |
| calcular cada rubrica | REG-105 a REG-119 | `F/*.ts` | [OBS ✔], sem chamador |
| escolher a calculadora da rubrica e a ordem | REG-121 | "item 35 (PR-4)" | **não existe** |
| montar as bases de incidência a partir do catálogo | REG-122 | — | **não existe** |
| gravar o resultado e a prova | REG-120 | `DpFolha` "do PR-5" | **não existe** |

- **Dependentes:** nenhum. **Recálculo:** não se aplica; quando existir, as tabelas de REG-103 estão fora do alcance do job de
  REG-02. **Registro:** a prova (REG-120) carrega `LP:<id>` para os números de REG-101 e nada para os de REG-102; não é gravada.
- Esta ficha não gera achado de linhagem: a regra está em código sem consumidor.

## LIN-102 Períodos de férias devolvidos pela consulta e o aquisitivo da implantação

- **Onde aparece:** resposta de `GET /dp/vinculos/:id/ferias` (`periodos[]`); `DpFeriasImplantacao.aquisitivoInicio`.
- **Origem:** `DpVinculo.dataInicio`, `dataTermino`, `categoria`; linhas `ESOCIAL_CATEGORIA` e `FOLHA_REGRA`.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| natureza do vínculo na admissão | REG-123.2 | `Sv/DpAfastamentoFeriasService.ts:200-205` | [OBS ✔] |
| meses de aquisitivo e concessivo na admissão | REG-126 (vigência) | `:170` | [OBS ✔] |
| gerar os períodos | REG-126.2 a .5 | `SD/models/ferias.ts:60-72` | [OBS ✔] |
| casar a implantação com o período pelo início do aquisitivo | REG-126.6, .7 | `:106-111`, `:125` | [OBS ✔] |

- **Dependentes:** a validação da implantação; a tela, quando existir.
- **Recálculo:** os períodos são **refeitos a cada leitura** com as linhas de agora. A implantação gravada guarda só a data do
  aquisitivo: se a linha vigente na admissão for revogada e substituída por outra (REG-01.4), ou se a data de início do vínculo
  mudar, a implantação pode deixar de casar com qualquer período e some da resposta sem aviso (`gozados.get(...) ?? null`)
  [INF: do casamento por chave em `:106-111`; nenhum caminho que altere `dataInicio` foi lido].
- **Registro:** não guarda qual linha de `FOLHA_REGRA` gerou os períodos.

## LIN-103 `DpJornada.minutosSemanais` e os avisos da jornada

- **Onde aparece:** cadastro de jornada; entrada do divisor do salário-hora (REG-105.1, sem consumidor).
- **Origem:** `diasTrabalho` e `minutosPorDia` informados; ou `minutosSemanais` informado direto, na jornada migrada sem escala.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| montar a escala | REG-129.4 | `Sv/DpCadastroService.ts:212` | [OBS ✔] |
| calcular e conferir os minutos semanais | REG-129.2 | `:218` | [OBS ✔] |
| gravar | — | `:219-222` | [OBS ✔] |
| avisar limite e repouso com a regra de hoje | REG-129.5 | `:225`, `:229-234` | [OBS ✔] |

- **Dependentes:** versões de vínculo que apontam a jornada (travam os campos, REG-129.3).
- **Recálculo:** `minutosSemanais` só é refeito quando um campo de cálculo muda. O aviso **não é gravado nem refeito**: jornada
  cadastrada antes de uma virada de limite não recebe aviso quando o limite muda.
- **Registro:** não guarda qual linha produziu o aviso; a resposta traz o texto do aviso [OBS, `escala.ts:50-68`, não reaberto].

## LIN-104 Decisões de aceite gravadas como dado (vínculo, dependente, afastamento)

- **Valor:** `DpVinculo` aceito (idade e prazo conferidos), `DpDependente.salarioFamilia = true` (tipo e idade conferidos),
  `DpAfastamento.motivo` (vigente), `DpVinculo.categoria` (com natureza derivada).
- **Origem:** os dados do pedido e a linha vigente na data de cada regra (admissão, início da vigência do dependente, início do
  afastamento).

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| conferir idade e prazo e gravar o vínculo | REG-124 | `Sv/DpVinculoService.ts:181-195` | [OBS ✔] |
| conferir tipo e idade e gravar o dependente | REG-128.1 a .3 | `Sv/DpDependenteService.ts:115-119` | [OBS ✔] `:119`; resto [OBS] |
| conferir o motivo e gravar o afastamento | REG-127.1 | `Sv/DpAfastamentoFeriasService.ts:68-72` | [OBS ✔] |

- **Dependentes:** tudo o que a Parte B leria (categoria ⇒ encargo, REG-101.3; dependentes ⇒ REG-114.3 e REG-119).
- **Recálculo:** nenhuma dessas decisões é reavaliada quando a linha ou o dado de origem muda depois; cada uma vale como foi aceita
  no dia da escrita [INF: as checagens estão só nos caminhos de criar e alterar lidos].
- **Registro:** o registro gravado não guarda o id da linha que o aceitou. A auditoria guarda ids, datas e HMAC, não a regra.

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, pelo que o
diff tocaria. Status inicial de todos: **aberto**. Nenhum achado afirma que uma regra diverge da norma: isso está em Questões abertas.
O risco já desconta o fato de o cálculo estar desligado: achado sobre calculadora sem consumidor não tem efeito em produção hoje.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-101.1 | regra sem vigência | a data que escolhe a linha de `FOLHA_REGRA` é decidida em cada consumidor e não está escrita em lugar único: admissão (idade e prazo; férias, para sempre), início da vigência do dependente, **hoje** (avisos da jornada), data de pagamento (IRRF, só em comentário); para o agregado da folha não há data nenhuma | [OBS ✔] tabela 0.2; `F/encargos.ts:122-123`; soma-se a F-01.3 do `INVENTARIO-REG.md` | DX/AX: quem escrever o motor não tem onde ler "qual data vale para cada regra" | Representação | D1: comentário ou tabela em `RF` | 2 | 2 | 1 | 4.00 | JSDoc em `regrasFolha.ts` com a data de referência de cada leitura, como está hoje | aberto |
| F-103.1 | regra sem fonte | duas linhas publicadas de `FOLHA_REGRA` têm como `fonte` uma decisão interna, sem URL nem hash: o divisor do salário-hora a partir de 2026-12-16 ("sem conferência assinada por contador") e o modo geral de arredondamento ("não é lei") | [OBS ✔] `legal_parameters_dp_regras_v2.sql:1`, `legal_parameters_dp_regras_v1.sql:18` | AX: a linha está `PUBLISHED` como as outras; só o texto da `fonte` diz que não é norma | Produto | D1: nenhuma mudança de código | 2 | 2 | 1 | 4.00 | nenhuma no código; as duas já estão no pacote do contador (BRIEF §5); Q-01 | aberto |
| F-126.1 | regra sem validador | **ligado:** admissão em 29/02 tem aniversário de férias em 01/03 nos anos não bissextos; o código registra que é "leitura adotada no BRIEF; o contador confirma no golden" | [OBS ✔] `SD/models/ferias.ts:9-10`, `:37-41` | UX: os períodos que a consulta devolve e que a implantação aceita seguem leitura não confirmada | Produto | D1 | 2 | 2 | 1 | 4.00 | nenhuma no código; Q-03 | aberto |
| F-128.1 | regra sem validador | **ligado:** a lista de tipos de dependente que podem receber salário-família (03, 06, 10, 11) é literal e o código a declara "leitura do executor, registrada no PR" | [OBS ✔] `SD/models/dependente.ts:22-28`; `Sv/DpDependenteService.ts:119` | UX: a marca `salarioFamilia` é aceita ou recusada por leitura não confirmada | Produto | D1 | 2 | 2 | 1 | 4.00 | nenhuma no código; Q-05 | aberto |
| F-104.1 | regra sem cenário de referência | calculadoras da folha (REG-104 a REG-119): nenhum caso com esperado de origem externa; os goldens do dossiê são "do agente", com `conferidoPor: null`, e a pasta de goldens não existe | [OBS ✔] `F/__tests__/encargos.test.ts:17-19`; busca por `conferidoPor` e `golden` em `SD/`; [OBS] `BE-INCR-DP-F2-brief.md:376`, `:725-750` | AX: não há como dizer se um valor de folha está certo sem o contador | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende da resposta do contador ao pacote do BRIEF §5 | aberto |
| F-122.1 | regra sem validador | natureza e incidências das 19 rubricas são "escolha do executor"; 4 marcadas AMBÍGUO e 7 "inferido"; a marca de conferência é `false` | [OBS ✔] `catalogo.ts:9-11`, `:39-40`; [OBS] notas por rubrica | UX: `GET /dp/rubricas` já expõe o enquadramento, com a marca de não conferido | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código: depende do contador; a marca vira `true` por decisão registrada | aberto |
| F-102.2 | resultado sem registro da regra usada | `parametrosFolha()` devolve faixas, teto e alíquotas sem o id nem a `fonte` da linha; a prova do INSS, do FGTS e do teto cita um artigo literal e nunca `LP:<id>` | [OBS ✔] `PF:19-39`; `F/encargos.ts:36`, `:91`; `F/calcNode.ts:32-35` | AX: da prova não se chega à versão da tabela do INSS que produziu o desconto | Produto | D2: tipo de retorno interno, sem consumidor; muda a prova, não o valor | 3 | 2 | 2 | 3.00 | decidir no BRIEF do motor (antes de gravar a prova) se o leitor passa a devolver o id da linha, como REG-101 já faz; Q-07 | aberto |
| F-102.1 | mesma regra aplicada de formas diferentes | a escolha da linha vigente está reescrita em `faixasInss`, ao lado da função do model (REG-01.2) e da cópia da apuração (F-01.2 do `INVENTARIO-REG.md`) | [OBS ✔] `PF:44-48` | DX: três lugares para a mesma regra de vigência | Representação | D2: troca interna, sem consumidor | 1 | 2 | 1 | 2.00 | `faixasInss` usa a função do model (comparar os corpos antes) | aberto |
| F-110.1 | mesma regra aplicada de formas diferentes | o modo de arredondar o INSS é decidido por um `? :` com dois literais de modo, sem verificação exaustiva; uma terceira forma na lista da linha cairia no ramo "total" sem erro de compilação | [OBS ✔] `F/encargos.ts:35`, `:41`; `FL:136` | DX: forma nova de arredondamento entra na tabela e o cálculo não acusa | Representação | D2: mesmo resultado para as duas formas de hoje | 1 | 2 | 1 | 2.00 | `switch` exaustivo sobre as formas de `ARREDONDAMENTO_INSS`, com verificação `never` | aberto |
| F-120.1 | resultado sem registro da regra usada | a `fonte` de um nó da prova vem ora da linha (`LP:<id>`), ora de um texto de artigo fixo no código, que não acompanha a vigência da linha (ex.: `'CLT art. 64'` ao lado de um divisor cuja linha muda em 2026-12-16) | [OBS ✔] `F/salario.ts:48-51`; `F/encargos.ts:36`, `:61`; `RF:105-107` | AX: não há lista de quais citações são dado e quais são código | Representação | D1: só comentário | 1 | 2 | 1 | 2.00 | cabeçalho de `calcNode.ts` lista as citações literais por calculadora; trocar o literal pela fonte da linha muda a prova e fica para Q-07 | aberto |
| F-125.1 | mesma regra aplicada de formas diferentes | a derivação da natureza do vínculo (ler `ESOCIAL_CATEGORIA` na admissão e traduzir o evento) está escrita em dois serviços | [OBS ✔] `Sv/DpAfastamentoFeriasService.ts:199-205`; [OBS] `Sv/DpVinculoService.ts:284-292` | DX: mudar a regra da natureza exige lembrar dos dois | Representação | D2: função única, mesmo resultado | 1 | 2 | 1 | 2.00 | uma função usada pelos dois serviços | aberto |
| F-129.1 | dependente que não recalcula | **ligado:** o aviso de jornada acima do limite ou de repouso abaixo do mínimo usa a regra de hoje, sai só na resposta de criar ou alterar e não é gravado; as linhas mudam em 2026-12-16 e 2027-12-16, e jornada já cadastrada não é reavaliada | [OBS ✔] `Sv/DpCadastroService.ts:225`, `:229-234`; `legal_parameters_dp_regras_v1.sql:10-14` | UX: depois da virada, ninguém é avisado das jornadas antigas que passaram do limite | Produto | D3: aviso novo, visível | 2 | 2 | 2 | 2.00 | decidir onde o aviso reaparece (lista de jornadas, pendência da folha); Q-04 | aberto |
| F-101.2 | valor fixo que deveria variar por período | o projeto declara que número de regra legal vem de linha (`RF:2-8`), e há valores com efeito legal fixos no código: dias gozados 0..30 (DTO), tipos de dependente do salário-família, tipo de jornada recusado (`'2'`), eventos `S-2200`/`S-2300`, regime `'MEI'` no pró-labore, chave única da convenção, pensão = 0 no IRRF, o `6` do divisor | [OBS ✔] `RF:2-8`; `dependente.ts:28`; `vinculo.ts:34-35`; `F/encargos.ts:133`; `F/salario.ts:17`; [OBS] `DpAfastamentoFeriasDto.ts:43`; `escala.ts:20`; `DpVinculoService.ts:334-336`; `cadastros.ts:28` | AX: parte das regras está na tabela e parte no código, sem lista | Produto | D4: virar linha de tabela é dado novo | 2 | 2 | 3 | 1.33 | decidir, item a item, o que é regra legal e o que é forma do código; Q-06 | aberto |
| F-104.2 | mesma regra aplicada de formas diferentes | constantes de conversão repetidas: `BP = 10_000n` em 3 arquivos, `MINUTOS_POR_HORA = 60n` em 3, `min`/`max` de `bigint` em 2 | [OBS ✔] `F/encargos.ts:16-18`; `F/adiantamento.ts:12`; `F/variaveis.ts:13-14`; `F/salario.ts:15`; `F/faltas.ts:15`; `F/outrasRemuneracoes.ts:24-25` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | uma definição em `F/fracao.ts`, importada pelas outras | aberto |
| F-126.2 | mesma regra aplicada de formas diferentes | último dia do mês por `Date.UTC(ano, mes, 0)` em dois arquivos; aritmética de meses em `somaMeses` e em `mesesCompletos` (soma-se a F-09.2 do `INVENTARIO-REG.md` e a SOT-12) | [OBS ✔] `ferias.ts:33-48`; `vinculo.ts:61-64`; [OBS] `competencia.ts:34` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | `ferias.ts` usa `ultimoDia` de `competencia.ts` | aberto |
| F-119.1 | regra sem fonte | o salário-família não tem linha de cota nem de limite; a calculadora devolve pendência não bloqueante ("o holerite sai sem o salário-família") | [OBS ✔] `F/salarioFamilia.ts:5-8`, `:39-50`; [OBS] busca em `server/prisma` | UX (quando houver folha): rubrica devida fica fora do holerite, com aviso | Produto | D4: tabela e linhas novas | 2 | 1 | 2 | 1.00 | carga da tabela por PR de dado, com fonte; decisão "calcula e avisa" já registrada | aberto |
| F-L102.1 | dependente que não recalcula | **ligado:** a implantação de férias guarda só a data do aquisitivo; os períodos são refeitos a cada leitura com a linha de agora, e implantação que deixar de casar some da resposta sem aviso; não fica registrado qual linha gerou os períodos | [OBS ✔] `Sv/DpAfastamentoFeriasService.ts:106-111`, `:170`; [INF] LIN-102 | UX: dias gozados implantados podem deixar de aparecer se a regra ou a admissão mudar | Produto | D3 | 1 | 2 | 2 | 1.00 | decidir se a leitura lista implantações órfãs; Q-04 | aberto |

Total: **17 achados**: 0 de Correção, 10 de Produto e 7 de Representação. **32 fichas de regra (REG-101 a REG-132) e 4 fichas de
linhagem (LIN-101 a LIN-104).** Estado das 32 fichas de regra: **0 validadas, 32 assumidas**.

---

# Fechamento

## 1. Cobertura

**Lido pela sessão principal** (as linhas com ✔):
- por inteiro: `SD/models/regrasFolha.ts`, `parametrosFolha.ts`, `vinculo.ts`, `ferias.ts`, `dependente.ts`; os 12 arquivos de
  `SD/models/folha/` (`adiantamento`, `afastamento`, `calcNode`, `encargos`, `faltas`, `fracao`, `outrasRemuneracoes`,
  `pendencias`, `rubricaCalculo`, `salario`, `salarioFamilia`, `variaveis`); `server/prisma/data/legal_parameters_dp_regras_v1.sql`;
- em parte: `SD/models/rubricas/catalogo.ts` (linhas 1-75); `Sv/DpCadastroService.ts` (196-239); `Sv/DpVinculoService.ts`
  (160-250); `Sv/DpAfastamentoFeriasService.ts` (60-209); `F/__tests__/encargos.test.ts` (1-40); `SL/models/formatoLinha.ts` (só as
  linhas das chaves de `FOLHA_REGRA`, de `DP_CATEGORIA_ENCARGO` e de `INSS_EMPREGADO`);
- por busca: imports e chamadas de `F/`, `RF` e `PF` em `server/src` fora de teste; `^model Dp|Folha|Holerite|Payroll` no schema;
  `conferidoPor|golden` em `SD/`.

**Lido só pela coleta, não reaberto** (três leitores; tudo o que está como [OBS] sem ✔):
- `SD/README.md`; `SD/models/cadastros.ts`, `competencia.ts`, `erros.ts`, `escala.ts`, `lancamento.ts`, `moduleRegistry.ts`,
  `vigencia.ts`; `catalogo.ts` da linha 76 em diante e `published.json`;
- `Sv/DpDependenteService.ts`, `DpLancamentoService.ts`, `DpModuleService.ts`, `DpRubricaService.ts` e o resto dos três serviços
  lidos em parte; os 6 DTOs; `SD/ports/*`; `SD/policies/DpPolicy.ts`;
- `server/src/routes/dp.ts` e a tabela rota → controller → serviço; os controllers `dp*` só por busca de nome;
- o schema, linhas 3940-4263 (os 15 models `Dp*`);
- os arquivos de dados `legal_parameters_dp_v1.sql` (linhas 1-6 lidas; o resto só contado), `legal_parameters_encargo_folha_v1.sql`,
  `legal_parameters_simples_v3.sql`, `legal_parameters_retencoes_v1.sql:319-326`, `legal_parameters_dp_dependente_v1.sql` (só busca);
- `SA/models/withholdingCalc.ts:100-146`, `retencaoParams.ts:150-184`, `taxSimulation.ts:25-55`;
- cabeçalhos dos testes de `SD/models/__tests__/` e de `F/__tests__/` (primeiras 15 a 30 linhas);
- `docs/plano/nos/PES-4.md` (cabeçalho), `docs/accounting/BE-INCR-DP-F2-brief.md:725-750` e linhas soltas, busca em `docs/plano/gates/`;
- `my-app/`: só glob e busca; os 6 arquivos `types/contracts/dp/*.gen.ts` não foram abertos.

**Não lido por ninguém:**
- `SD/repositories/*` (12 arquivos) e `SD/policies/IDpPolicy.ts`: as consultas, o que cada repositório grava e os filtros de
  soft-delete não foram conferidos;
- o corpo dos controllers `server/src/controllers/dp*.ts` e todos os testes de rota `controllers/__tests__/dp*`;
- o corpo dos testes do DP (além dos cabeçalhos): não sei quais casos existem nem se algum esperado tem origem externa não
  declarada no cabeçalho;
- as linhas das tabelas `ESOCIAL_NATUREZA_RUBRICA`, `ESOCIAL_INCIDENCIA_RUBRICA` e `ESOCIAL_MOTIVO_AFASTAMENTO` (só contadas):
  **não conferi se os códigos de natureza e de incidência do catálogo (REG-122) existem nas tabelas carregadas**;
- `packages/models/validity.ts` (`isHoliday`: de onde vêm os feriados), `SA/models/dates.ts`, `scopeToday`;
- `calcularIrrfPf` por inteiro (a regra é REG-19.2 do `INVENTARIO-REG.md`, lá também só pela coleta);
- as migrações que aplicam os arquivos de dados (só busca de nome);
- `docs/accounting/BE-INCR-DP-F0-F1-brief.md`, `docs/adr/PRE-ADR-DP-DEPARTAMENTO-PESSOAL.md`, as decisões `D-2026-11-06-DP-*` e a
  pasta `pesquisas-legais/` (fora do escopo da varredura): as marcas `[Dnn]` dos comentários não foram resolvidas;
- `server/src/jobs/PurgeDeletedRecords.ts` além das linhas que a busca devolveu.

**Proporção de evidência:** dos 7 achados de Score ≥ 3, todos têm a linha principal reaberta; em F-104.1 e F-122.1 parte da
evidência (linhas do BRIEF; notas por rubrica do catálogo depois da linha 75) veio da coleta. A coleta bruta da primeira sessão
(66 regras) foi usada só como pista: as suas duas afirmações principais foram conferidas e **confirmadas** (não há tabela de folha;
as calculadoras não têm consumidor fora de teste). Uma afirmação dela foi **corrigida**: o ramo do arredondamento do INSS que ela
descreve como "qualquer valor diferente cai no meio para cima" só recebe as duas formas que a linha aceita (`FL:136`, `RF:68-69`).

## 2. Abaixo do piso

Contagem aproximada, a partir da coleta (não reaberta):

| Diretório | O quê | Quantos |
|---|---|---|
| `SD/models` | registro dos 9 submódulos e as regras de ativação (`moduleRegistry.ts`; todos `disponivel: false`) | 8 regras |
| `SD/models`, `SD/ports` | porta `JORNADA_APURADA` e o resolvedor (sem implementação no F0) | 1 |
| `SD/models`, `SD/services` | auditoria por HMAC, chaveiro, catálogo de eventos, máscara de CPF | 4 |
| `SD/services` | unicidade de CPF, matrícula, código de lotação e CNPJ de sindicato (INV-32); bloqueios de exclusão | 7 |
| `SD/dtos` | limites de tamanho de texto, de listagem e formatos (`regex` de CBO, CPF, CNPJ, matrícula; máximos de minutos) | cerca de 40 |
| `SD/models/folha` | conversões de unidade (60 min/h, 60 s/min, base 10.000 dos pontos-base) | 3 |

**Total contado: cerca de 63.** `SD/repositories` e `SD/policies` não foram contados.

## 3. Ações de maior score com Classe = Representação e D ≤ D2

Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois ID. **São 7, não 10:** esta parte não tem mais achados de
Representação. Nenhuma muda resultado calculado.

| # | ID | Score | D | Ação |
|---|---|---|---|---|
| 1 | F-101.1 | 4.00 | D1 | JSDoc em `regrasFolha.ts` com a data de referência de cada leitura de `FOLHA_REGRA` |
| 2 | F-102.1 | 2.00 | D2 | `faixasInss` usa a função de vigência do model |
| 3 | F-110.1 | 2.00 | D2 | `switch` exaustivo no modo de arredondamento do INSS |
| 4 | F-120.1 | 2.00 | D1 | cabeçalho de `calcNode.ts` lista as citações literais da prova |
| 5 | F-125.1 | 2.00 | D2 | função única para a natureza do vínculo |
| 6 | F-104.2 | 1.00 | D1 | constantes de conversão numa definição só |
| 7 | F-126.2 | 1.00 | D1 | `ferias.ts` usa `ultimoDia` de `competencia.ts` |

F-102.1 e F-110.1 mexem em calculadora e em leitor sem consumidor: os testes de caracterização são os de `F/__tests__/` e
`SD/models/__tests__/parametrosFolha*.test.ts`, que precisam passar sem edição.

## 4. Achados de Classe = Correção, por score

**Nenhum.** Nenhum valor calculado pelo DP chega a produção, e nas regras ligadas (Parte D) esta execução não encontrou
comportamento que seja defeito independentemente da norma. O que pode vir a ser Correção está em Questões abertas como suspeita a
validar (Q-01, Q-02, Q-03) e, se confirmado, **exige validador e cenário de referência externo**.

## 5. Questões abertas

| ID | Dúvida | Alternativas | Recomendação e custo | O que bloqueia |
|---|---|---|---|---|
| Q-01 | **Suspeita a validar.** Com salário já tributado antes (REG-110.4), o código arredonda os dois INSS e depois subtrai; arredondar a diferença exata pode dar um centavo de diferença. O mesmo vale para o divisor a partir de 2026-12-16 e para o arredondamento geral, cujas linhas dizem que não são norma (F-103.1) | (a) manter; (b) arredondar a diferença | levar ao contador com um caso numérico, junto do pacote do BRIEF §5; custo: nenhum no código agora | nada hoje (sem consumidor); bloqueia confiar no INSS de quem tem dois vínculos |
| Q-02 | **Suspeita a validar (código × comentário).** Aprendiz com deficiência: o código exige data de término (REG-124.3); o comentário pode ser lido como dispensando | (a) o código está certo e o comentário é ambíguo; (b) o comentário está certo | conferir com o BRIEF F0+F1 item 42 e, se restar dúvida, com o validador; se (b), é Correção em regra ligada | cadastro de aprendiz com deficiência sem data de término (hoje recusado) |
| Q-03 | **Suspeita a validar.** 29/02: aniversário do contrato em 01/03 (REG-126.4) e, por consequência do mesmo tipo de comparação, aniversário de idade em 01/03 (REG-124.6) | (a) 01/03; (b) 28/02 | manter até o contador responder (o código já registra a pendência); custo: nenhum | F-126.1 |
| Q-04 | Qual data vale para cada regra quando houver folha: competência, pagamento (o IRRF já diz pagamento), admissão (férias e idade usam para sempre a linha da admissão) ou hoje (avisos)? E o que fazer com o que foi aceito por uma linha que depois muda (LIN-102, LIN-104, F-129.1, F-L102.1)? | (a) escrever a data por regra num lugar só e deixar os aceites como estão; (b) reavaliar aceites em cada virada de linha | (a) agora (F-101.1, D1); (b) é decisão de produto e custa um job ou uma pendência nova | o desenho do motor (PR-4) e do snapshot (PR-5) |
| Q-05 | Salário-família: a lista de tipos é leitura do executor (F-128.1); a idade é conferida só no início da vigência do dependente e a marca não é reavaliada (REG-128.3); a calculadora recebe "dependentes elegíveis" já contados e ninguém conta | (a) o motor reconta por competência com a idade na competência; (b) o cadastro fecha a vigência do dependente no aniversário | (a), por ser a única que não depende de alguém lembrar; custo: uma função de elegibilidade por data | F-119.1 e a rubrica `SALARIO_FAMILIA` |
| Q-06 | Linhas lidas e não aplicadas: `NOTURNO_INICIO_MIN` e `NOTURNO_FIM_MIN` (quem classifica a janela no lançamento manual é o operador), `PATRONAL_BP` (não há calculadora de encargo patronal no DP), `SALARIO_MINIMO` (chega por outro caminho). E os literais de F-101.2: quais são regra legal? | por item: (a) aplicar no código; (b) tirar do agregado; (c) deixar documentado | (c) agora; (a)/(b) no BRIEF do motor | F-101.2 |
| Q-07 | Onde a prova e a versão dos parâmetros ficarão gravadas (REG-120, F-102.2, F-120.1)? Hoje a prova cita `LP:<id>` só para parte dos números | (a) gravar a prova inteira com `LP:<id>` em todos os números; (b) gravar os ids e o hash da fotografia, como `TaxAssessment` (REG-02) | (a) dá linhagem por número; (b) reaproveita o que existe. Decidir antes de criar `DpFolha` | F-102.2 |
| Q-08 | Quando houver valor de folha gravado, as tabelas do DP (REG-103) entram no job de recálculo de REG-02? Hoje ficam em "qualquer outra tabela → nenhuma família" | (a) entram com aviso; (b) entram com recálculo; (c) ficam fora | (a), pelo mesmo motivo de F-02.1 do `INVENTARIO-REG.md`; custo: uma família nova no alcance | nada hoje |
| Q-09 | A nota do nó `PES-4` diz `estado: "planned"` e "Próximo: autorização nova do dono para o executa do F2", e o campo `autorizacao` traz "EXECUTA F2"; o código do F2 (PR-0 a PR-2) está na `main` [OBS, coleta, não reaberto] | (a) a nota está desatualizada; (b) falta mesmo uma autorização para os PRs seguintes | conferir a nota contra as decisões de 06/11 e 07/11; custo: leitura | quem for continuar o F2 |
| Q-10 | Retenção: as tabelas `Dp*` estão na categoria `contabil-fiscal` da purga de apagados (`PurgeDeletedRecords.ts:50-62`); o prazo e a base dele não foram lidos | — | ler o job numa manutenção do tema D ou G | nada |
| Q-11 | Todas as "fontes citadas" desta parte são cópia do código e das linhas de parâmetro, inclusive as que citam norma de 2026 (ex.: "EC 141/2026", "Portaria Interministerial MPS/MF nº 13/2026", "Lei 15.108/2025"); nenhuma foi conferida | conferência pela triagem, por `docs/operating-manual/VERIFICACAO-LEGAL.md` | conferir primeiro as linhas com corte em 2026-12-16 (REG-103), que mudam o divisor, o limite de jornada e o repouso | o estado *validada* de qualquer ficha |

