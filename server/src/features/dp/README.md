# dp — Departamento Pessoal (núcleo)

Núcleo first-class em Prisma do Departamento Pessoal (folha + eSocial), nó `PES-4` do vault. Decisões em
[`PRE-ADR-DP-DEPARTAMENTO-PESSOAL`](../../../../docs/adr/PRE-ADR-DP-DEPARTAMENTO-PESSOAL.md) (F-DP-1..14) e spec de
execução em [`BE-INCR-DP-F0-F1-brief.md`](../../../../docs/accounting/BE-INCR-DP-F0-F1-brief.md).

- **O núcleo existe em toda instância, sem ativação** (F-DP-6, dono, 02/11: *"Isso, núcleo sempre ligado"*), como a
  contabilidade. Serve o mínimo legal de qualquer empregador, inclusive a empresa só com sócio de pró-labore (F-DP-11).
- **O que é núcleo:** cadastros, folha, eSocial, guias, fechamento, ponte contábil e SST (F-DP-13). Tudo mora nesta
  feature (D-1 do BRIEF, precedente `features/accounting/`).
- **Opcional é feature própria `features/dp<Nome>/`** (por exemplo `dpPonto`), ligada por instância e por competência,
  sem deploy. Desligado, o núcleo usa o adaptador nulo da porta, com o motivo nomeado.
- **Regra `D1` do `check:arch`** (F-DP-10): nada em `features/dp/` importa `features/dp<Nome>/`. Só o `lib/factory.ts`
  monta as implementações dos opcionais. Emenda em `docs/adr/ADR-ARCH-BOUNDARIES.md` §1.1.

## Model

- `DpModuloAtivacao` (`dp_modulo_ativacoes`, PR-1): ativação de submódulo opcional por instância (só `userId`, R8) e
  por competência (`competenciaInicio`/`competenciaFim` inclusiva, `null` = sem fim), com `motivo`, `motivoFim`,
  `createdById`, `endedById` e soft-delete. Encerrar grava o fim; nada se apaga.
- Cadastros de estrutura (PR-3), todos por instância e com soft-delete: `DpLotacao` (`unitId` = estabelecimento,
  `codigo` vivo único), `DpCargo` (CBO de 6 dígitos), `DpJornada` (`minutosSemanais`, `tipoJornada` do domínio
  `TP_JORNADA` do S-2200), `DpSindicato` (CNPJ vivo único), `DpConvencaoColetiva` (vigência e `fonte`) e
  `DpConvencaoParametro` (`chave` ∈ `CCT_CHAVES` = `PISO_SALARIAL_CENTS`, `discriminador` = `cargoId`, `valorInt`
  `BigInt`, `clausula`, vigência dentro da convenção e sem sobreposição). `models/cadastros.ts` tem os domínios e o
  leitor puro `parametroCctVigente`.
- Convenção do estabelecimento e REPIS (BE-INCR-DP-CONVENCAO PR-1). Só cadastro: **nenhum cálculo lê isto ainda** (PR-2).
  - `DpConvencaoColetiva` ganha `sindicatoPatronalId`, `dataBaseMes`, `temTabelaDeJornada` e `exigeTermoRt`. As duas
    respostas são obrigatórias na criação; convenção antiga fica com `null` e não aceita certificado. `sindicatoId` segue
    sendo o dos empregados.
  - `DpEstabelecimentoConvencao` (`dp_estabelecimento_convencoes`): a convenção da unidade no período, ou nenhuma com o
    motivo. Uma viva por unidade e data. Unidades com o mesmo CNPJ não divergem na mesma data; a comparação usa o CNPJ do
    cadastro no momento da gravação, e trocar o CNPJ depois não reabre a conferência. Sem fim ⇒ assume o da convenção.
  - `DpRepisCertificado` (`dp_repis_certificados`): sempre digitado por pessoa, nunca deduzido do porte. `PLENO` exige as
    duas adoções; `SO_PISO` exige o motivo e, para empresa acima do limite, o benefício e a certidão. Um vivo por unidade e
    data, contando a vigência inteira mesmo depois do desenquadramento. Não exige que a unidade aponte a mesma convenção.
  - `DpConvencaoParametro` ganha `regime` (`GERAL | REPIS`, linha antiga = `GERAL`), faixa de admissão, `funcao` e
    `instrumento`; a sobreposição passa a olhar também regime e admissão, e o piso novo exige fim. O snapshot da folha lê
    só `GERAL` e ainda não filtra por admissão.
  - `DpCargo.pisoEstadualResposta` + `pisoEstadualFonte`: resposta do contador, sempre as duas juntas. `PISO_ESTADUAL` tem
    só o formato no catálogo legal, sem linha semeada.

Registro e portas (`models/moduleRegistry.ts`, `ports/`, PR-1):

- `DP_MODULE_REGISTRY`: os 9 opcionais da spec §2 com chave `DP-<SUFIXO>` (F-DPB-2), `featureDir`, `provides` e
  `disponivel` (todos `false` no F0). `assertDpRegistryInvariants` roda no carregamento (chave/pasta únicas, sem ciclo,
  porta com no máximo um provedor). `resolveDpModuleActivation` decide se um módulo pode ser ativado na competência.
- Porta `JORNADA_APURADA` (provida por `DP-PONTO`) com `NullJornadaApurada`; `DpPortResolver` escolhe por competência a
  implementação do módulo ativo ou o nulo com o motivo nomeado. O mapa de implementações vem do `lib/factory.ts` (vazio
  no F0).

Afastamento e férias (PR-6), sem `userId` (a posse vem do vínculo, como a versão) e com soft-delete:

- `DpAfastamento` (`dp_afastamentos`): `motivo` vigente na `ESOCIAL_MOTIVO_AFASTAMENTO` (Tabela 18) no `inicio`, `inicio`
  ≥ admissão, `fim` inclusivo ou em aberto, `observacao`; sem sobreposição no mesmo vínculo (409
  `DP_AFASTAMENTO_SOBREPOSTO`). Sem CID nem dado clínico; o `motivo` não entra na auditoria.
- Licença-paternidade (motivos 46 a 52, BE-INCR-DP-PATERNIDADE): `dataFato` obrigatória; `responsavelSobrevivente` obrigatório
  no 48. Em 46, 48 de adoção ou guarda e 50, as datas seguem os dias vigentes na `dataFato`
  (`models/folha/licencaPaternidade.ts`) e o `fim` vazio é preenchido; 47, 49, 51, 52 e o sobrevivente entram com aviso. A
  resposta traz `estabilidadeAte` e `avisos`. Nada disso vai para a auditoria.
- `DpFeriasImplantacao` (`dp_ferias_implantacoes`): dias já gozados (0..30) de um período aquisitivo, com `fonte` e
  `informadoPorId`; o aquisitivo tem de casar com um período (400 `DP_FERIAS_PERIODO_INEXISTENTE`) e é vivo único por
  vínculo.
- `models/ferias.ts`: `periodosDeFerias(dataInicio, dataRef, dataFim?)`, pura, só para natureza `EMPREGO` — aquisitivo de
  12 meses até a véspera do aniversário do contrato (CLT art. 130), concessivo nos 12 seguintes (art. 134), 29/02 ⇒ 01/03
  em ano não bissexto. Sem saldo nem faltas no F1.

Catálogo de rubricas (`models/rubricas/`, PR-5):

- `catalogo.ts`: `DP_RUBRICAS` em código (`as const satisfies`, Zod `.strict()`), sem fórmula — `calculo` só nomeia a
  família (`CONTRATUAL | LEGAL | INFORMADO`); a função que calcula é do F2. Natureza (Tabela 03) e incidências
  (`codIncCP`, `codIncIRRF`, `codIncFGTS`) escolhidas nas cargas do PR-2, com a linha do dossiê citada; o enquadramento
  vai ao contador e fica `RUBRICAS_CONFERIDAS_PELO_CONTADOR = false` até a resposta.
- `published.json`: SHA-256 de `{codigo, natureza, incidencia}` de cada rubrica publicada. Mudar o enquadramento de uma
  publicada quebra o teste; a mudança vira código novo.

Tipos puros (`models/`, PR-0):

- `competencia.ts`: `Competencia` (`YYYY-MM`), `primeiroDia`, `ultimoDia` (calendário real), `competenciaDe`, `proxima`,
  `anterior`, `comparar`.
- `vigencia.ts`: vigência só por data de efeito (F-DP-8 → b), inclusiva, no molde do `LegalParameter` — `vigenteEm`,
  `sobrepoe`, `semSobreposicao`, `versaoVigente` (lança `VigenciaSobrepostaError`, 409 `DP_VERSAO_SOBREPOSTA`); e por
  competência (`ativaEm`, `sobrepoeCompetencia`).
- `erros.ts`: `DpErrorReason` (§3.6 do BRIEF). Os erros são `ValidationError`/`ConflictError` de `lib/errors`, com o
  `reason` no `code` da resposta (e em `details.reason` no 400).

## Layering & authorization

`Route → Controller → Service → Repository → Prisma` (+ Policy), injeção pelo `lib/factory.ts`. Escopo por instância
(`AccountingScope`, R8: instância = raiz do CNPJ = empregador; unidade = estabelecimento); o controller resolve pelo
`AccountingScopeResolver` com o `unitId` da query ou do body. Tier-0: registro de outro dono responde 404.
`DpPolicy` (`canRead`, `canManage`) é própria do DP, com a regra de hoje do `canManageFiscalProfile` (D-7).

## API (`/api/dp`)

| Method | Path | Action |
|---|---|---|
| GET | `/modules?unitId=` | Catálogo dos submódulos opcionais |
| GET | `/modules/activations?unitId=` | Ativações da instância |
| POST | `/modules/activations` | Ativa a partir de uma competência (409 indisponível/sobreposta; 400 dependência faltante) |
| POST | `/modules/activations/:id/end` | Encerra numa competência (409 com dependente ativo depois do fim) |
| GET/POST | `/{lotacoes,cargos,jornadas,sindicatos,convencoes}` | Lista (`limit` ≤ 200) / cria (409 `DP_CODIGO_DUPLICADO` em código de lotação e CNPJ) |
| GET/PATCH/DELETE | `/{lotacoes,cargos,jornadas,sindicatos,convencoes}/:id` | Lê / altera parcial / soft-delete |
| (as mesmas) | `/{estabelecimento-convencoes,repis-certificados}[/:id]` | Registros da unidade do `unitId` (409 `DP_CNPJ_OUTRA_CONVENCAO`, `DP_VERSAO_SOBREPOSTA`; 400 `DP_UNIDADE_SEM_CNPJ`, `DP_CONVENCAO_INCOMPLETA`, `DP_CERTIFICADO_INVALIDO`). Apagar convenção em uso ⇒ 409 `DP_CONVENCAO_EM_USO` |
| POST | `/repis-certificados/:id/desenquadramento` | Data e motivo em que o regime volta a ser o geral; repetir corrige |
| GET/POST | `/convencoes/:id/parametros` | Parâmetros da convenção (409 `DP_VERSAO_SOBREPOSTA`; 400 fora da vigência) |
| PATCH/DELETE | `/convencoes/:id/parametros/:parametroId` | Altera parcial / soft-delete |
| GET | `/rubricas?unitId=` | Catálogo de rubricas do núcleo (só leitura), com `conferidoPeloContador` |
| GET/POST | `/vinculos/:id/afastamentos` | Lista / registra afastamento (409 `DP_AFASTAMENTO_SOBREPOSTO`) |
| PATCH/DELETE | `/vinculos/:id/afastamentos/:afastamentoId` | Altera (`fim: null` reabre) / soft-delete |
| GET | `/vinculos/:id/ferias?unitId=&dataRef=` | Períodos aquisitivo/concessivo até `dataRef`, com os dias implantados (sem saldo) |
| GET/POST | `/vinculos/:id/ferias/implantacao` | Lista / implanta dias gozados de um aquisitivo (400 `DP_FERIAS_PERIODO_INEXISTENTE`; 409 duplicado) |
| PATCH/DELETE | `/vinculos/:id/ferias/implantacao/:implantacaoId` | Altera dias e fonte / soft-delete |

## Invariants

- Vigência sem sobreposição: o gate é do serviço, dentro da tx; `semSobreposicao`/`sobrepoe` são o predicado.
- Ativação: resolução do item 11, sobreposição e dependente ativo checados dentro da tx; auditoria
  `dp.module_activation.created/ended` na mesma tx, sem o texto do motivo.
- Cadastros: unicidade viva e vigência do parâmetro checadas dentro da tx; auditoria `dp.<cadastro>.created/updated/
  deleted` com ids, códigos e datas (o piso em string); nome, descrição e cláusula ficam fora.
- Dinheiro em centavos `BigInt`; datas date-only em `String` validadas por `isValidDateOnly` (regex não valida
  calendário).
- PII (CPF, nome, nascimento, salário, motivo de afastamento) nunca entra no `AuditEvent` (F-DPB-3).

## Regras como dado (BE-INCR-DP-F2 §0.1, item 76; dono, 06/11)

Mudança de lei ou de escala que só troca um número, uma data ou um dia da semana muda **dado**, nunca código. O
código guarda só a **forma** da regra; o número, a vigência e a fonte chegam da `FOLHA_REGRA`, da
`DP_CATEGORIA_ENCARGO` ou da jornada. O próximo BRIEF (F3) parte desta tabela.

| Vira dado | Onde | Leitor | Exemplo de mudança sem deploy |
|---|---|---|---|
| INSS, teto, 11%, FGTS 8%/2%, IRRF, dependente, mínimo, feriados, tabelas do eSocial | `LegalParameter` (tabelas do F1) | `parametrosFolha` | Portaria anual do INSS |
| Adicionais (HE comum, HE em repouso, noturno), hora noturna, janela noturna | `FOLHA_REGRA` | `regrasFolha` | CCT ou lei que sobe o adicional legal |
| Dias pagos pela empresa no afastamento, base do mensalista, início da semana do DSR | `FOLHA_REGRA` | `regrasFolha` | Lei que muda os 15 dias |
| Limite semanal de jornada, mínimo de dias de repouso (EC 141/2026 por vigência) | `FOLHA_REGRA` | `regrasFolha`; aviso no cadastro da jornada | 44 h → 42 h → 40 h; 1 → 2 dias |
| Divisor do salário-hora (escolha entre as formas em código) | `FOLHA_REGRA` (`valorTexto`) | `regrasFolha` | Regulamentação da EC 141; hoje `SEMANA_SEIS_DIAS` (D-2026-12-19-DP-DIVISOR-SEIS-DIAS) |
| Idades e prazos do vínculo, meses de férias | `FOLHA_REGRA` | `regrasIdadeDaCategoria`, `mesesFerias` | Lei que muda a idade do aprendiz |
| Licença-paternidade: dias, acréscimo por deficiência, Empresa Cidadã e meses de estabilidade (Lei 15.371/2026, pela data do fato) | `FOLHA_REGRA` | `regrasPaternidade` (sem consumidor até o PR-2) | 10 dias em 2027, 15 em 2028; 2029 pede linha nova |
| O que cada categoria recolhe (INSS de empregado, de CI ou nenhum; qual FGTS) | `DP_CATEGORIA_ENCARGO` | `encargoDaCategoria` | Categoria nova do núcleo |
| Modo de arredondamento (INSS e demais pontos) | `FOLHA_REGRA` (`valorTexto`) | `regrasFolha` | Contador ou eSocial muda a forma (F-DPF-3) |
| Escala: dias de trabalho da semana, minutos por dia | `DpJornada.diasTrabalho`/`minutosPorDia` | `escalaDaJornada`, `diasDoMes` | 6×1 → 5×2: jornada nova |

**Fica em código:** a forma de cada calculadora, a ordem de avaliação, o catálogo de rubricas com natureza e incidência
(F-DP-5 revisto) e as regras de forma lidas na lei (IRRF pela data de pagamento, HE do comissionista pela Súm. 340,
complemento do mínimo sem compensação). **Limite declarado:** lei com regra de forma nova ainda pede PR de código; as
chaves e as formas de texto aceitas estão fechadas em `dp/models/regrasFolha.ts`
(`FOLHA_REGRA_CHAVES_INT`, `FOLHA_REGRA_CHAVES_TEXTO`), e o formato da linha em `dp/paises/br/legalParameters/` (PAIS-NA-BORDA-F3). Linha nova entra pelo fluxo `DRAFT → PUBLISHED → REVOKED` do
`LegalParameter`, sem rota nova. Linha ausente na data ⇒ `PARAMETRO_LEGAL_AUSENTE`, nunca valor padrão.

## Calculadoras da folha (`models/folha/`, BE-INCR-DP-F2 PR-0, itens 1–12)

Funções puras, sem I/O e sem literal numérico de regra legal: os números chegam de `RegrasFolha` (item 67) e de
`parametrosFolha` (G2). Dinheiro em centavos `bigint`; nenhuma conta intermediária arredonda (`Fracao`, `bigint`
num/den); o arredondamento ao centavo acontece só no valor de cada rubrica, pelo modo da linha `ARREDONDAMENTO` (ou
`ARREDONDAMENTO_INSS` no INSS). Toda calculadora devolve `{ valor, prova: CalcNode }`; `fonte` do nó = artigo ou
`LP:<id da linha>`.

- `calcNode.ts` (item 1), `fracao.ts` (item 2).
- `salario.ts`: `salarioHora` pela forma da linha `SALARIO_HORA_DIVISOR` (item 3), `diasDevidosMensalista` no mês
  comercial do F-DPF-4 (a) e `proporcionalMensalista` (item 4).
- `encargos.ts`: `inssEmpregado` progressivo com o já tributado antes (itens 5 e 78), `inssContribuinteIndividual`
  (item 6), `fgtsDaCategoria` pela `DP_CATEGORIA_ENCARGO` (item 7) e `irrfMensal`, adaptador do `calcularIrrfPf` da
  RETENCOES-FONTE pela data de pagamento (item 8).
- `variaveis.ts`: `horaExtra` e `adicionalAplicavel` (item 9), `adicionalNoturno` (item 10), `dsrSobreVariaveis` sobre
  `diasDoMes` (item 11), `complementoMinimo` e `pisoProporcional` (item 12, F-DPF-6 a).
- `outrasRemuneracoes.ts`: `inssComOutrasFontes` (item 78, IN RFB 2.110 arts. 36 e 49): só as fontes `ANTES` entram;
  o contribuinte individual conta só para o teto.

## Entradas da folha (BE-INCR-DP-F2 PR-1, itens 13–22, 77–78)

- **Dependente** (`DpDependente`, posse pelo trabalhador): tipo da Tabela 07 (`ESOCIAL_TIPO_DEPENDENTE`, carga gerada
  do HTML oficial), `deduzIrrf` (contado por `dependentesIrrfNaData`), `salarioFamilia` validado (filho ou equiparado,
  idade da `FOLHA_REGRA`/`SALARIO_FAMILIA_IDADE_MAX` ou inválido); a cota não entra no F2. CPF sai mascarado.
- **Lançamento** (`DpLancamento`, posse pelo vínculo): só rubrica `INFORMADO` (as 5 do PR-1: HE 50/100, adicional
  noturno, comissão, faltas), unidade pela rubrica (`LANCAMENTO_UNIDADE`), competência que cruza o vínculo; erro
  `DP_LANCAMENTO_INVALIDO` com `details.campo`. Pela HTTP é sempre `MANUAL`.
- **Precedência do ponto** (`conflitosComPonto`): `DP-PONTO` ativo com itens ⇒ cada `MANUAL` de rubrica de jornada vira
  pendência bloqueante `LANCAMENTO_DUPLICADO_COM_PONTO`. `JornadaApuradaItem = { rubrica, quantidadeMin, data? }`.
- **Remuneração em outra empresa** (`DpOutraRemuneracao`): viva única por (vínculo, competência), documento obrigatório.
- Auditoria sem PII; valores do lançamento e da outra remuneração só como HMAC (`DP_AUDIT_KEYRING`, F-DPF-9 b): sem o
  chaveiro, todo write deles recusa com 503 antes de gravar.

## Interaction with other features

- Lê, sem tabela nova, os parâmetros legais que já existem (`legalParameters`: IRRF, `ENCARGO_FOLHA`, salário mínimo).
- O sócio do pró-labore é o `Partner` da contabilidade (D-9 do BRIEF).
- O motor DynamicTable nunca é injetado aqui; a leitura de `employees` passa por porta implementada no factory (D-2).
