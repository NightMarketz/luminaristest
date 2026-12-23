# BE-INCR-IBSCBS-ORACULO-RFB — paridade do IBS/CBS por documento com as calculadoras oficiais da Receita

> **Retrato de 28/11/2026.** Este brief é o levantamento daquela data; executar qualquer parte exige autorização própria do dono.

DoR: dispensado — documental — PR só de texto que leva o retrato à main; os critérios de aceite e o fora de escopo entram no planejamento antes de qualquer execução.

> Escrito pela sessão de planejamento em 28/11/2026. Este documento é só o BRIEF: nenhum código foi escrito. Os forks abaixo
> estão todos com **RATIFICAÇÃO PENDENTE**, e o BRIEF só segue para a `sessao-feature` depois que o dono decidir os forks e der
> o `executa`.

## Ratificação (dono, questionário no chat, 28/11/2026)

| Fork | Resposta |
|---|---|
| F-RTC-0 | **"Sim, espera o Bloco A".** A suíte conta como aparato novo pela regra §⛔. **Nenhuma fase deste BRIEF roda enquanto houver gate do Bloco A aberto** (hoje: H1, H1b, H2, M2). |
| F-RTC-1 | (a) Casos gravados no repositório. |
| F-RTC-2 | (a) Comparar pelo valor; os campos em reais exigem igualdade exata. |
| F-RTC-3 | (a) O teste reprova, salvo caso marcado com `divergenciaConhecida` que aponte para lacuna aberta. |
| F-RTC-4 | (a) Todas as linhas. |
| F-RTC-5 | (a) Regravar quando a RFB publicar. O `--verificar` só imprime. |
| F-RTC-6 | (a) Adotar HALF_EVEN. A troca é independente desta suíte: é uma correção em `nfeIbsCbsMontagem.ts`, provada por um teste unitário comum, sem caso gravado. Segue pela caixa (`L-20261128-223320-6389`). |

Todos os forks estão decididos, mas o BRIEF fica **suspenso por F-RTC-0**. Ele só volta a rodar com `executa` do dono depois que o
Bloco A fechar.

## Contexto fixo

- **Item a planejar:** a lacuna `L-20261128-222709-2d14` (spec, fiscal, G3·E3·silencioso·verificado, nó X10a). O local é
  `server/src/features/accounting/models/nfeIbsCbsMontagem.ts:135` (`montarIbsCbsItem`).
  - O problema: o CBS/IBS que a nota leva não é conferido com nenhuma fonte de fora do projeto.
  - O teste `nfeIbsCbsMontagem.exatidao.test.ts` (desde a linha 46) confere a montagem com uma conta em BigInt escrita por
    nós, a partir da mesma leitura da regra. Ele mostra que o código faz a conta que pretendemos, e não que a conta está certa.
- **Autorização:** dono, chat, 28/11/2026: "Sim, planeje".
  - Foi a resposta à pergunta "Planejo a suíte de paridade com as calculadoras da Receita?".
  - Cobre este BRIEF e nada mais: nenhum código, branch ou PR de implementação.
- **Insumos existentes (fato consumado):**
  - `nfeIbsCbsMontagem.ts`: a montagem pura do grupo `IBSCBS` (UB12) do regime normal (CRT 3). São cinco funções:
    `aliquotasIbsCbsVigentes`, `ibsCbsDoProduto`, `baseIbsCbsCents`, `montarIbsCbsItem` e `totaisIbsCbs`. A montagem
    preenche só `gIBSCBS` e `gRed`; quando o cClassTrib pede outro subgrupo, ela devolve o que falta pelo nome (decisão do
    dono de 27/10).
  - `NfeIbsCbsDto.ts`: o schema Zod do grupo e dos totais (W34–W56b).
  - A tabela legal `IBS_CBS` (`ibsCbsParams.ts`) e as tabelas de CST e cClassTrib do IT 2025.002 v1.70, transformadas em
    LegalParameter na Onda 3.2 fatia 5. São as 204 linhas de `prisma/data/legal_parameters_ibs_cbs_tabelas_v1.sql`, e a
    paridade semente × banco já é testada em `legalParameterParityIbsCbsTabelas.integration.test.ts`.
  - O DPS da NFS-e (`DpsPayloadDto.ts:137`, `lib/nfse.ts:42`) leva só o CST e o cClassTrib, sem valores.
  - As calculadoras oficiais, ambas com licença MIT, do Serpro para a RFB:
    - `github.com/ReceitaFederal/calculadora-rtc-regime-regular`, HEAD `0d4b073da96d` (26/11/2026). É uma API REST com
      `POST /api/calculadora/observabilidade/regime-geral`, `/base-calculo/base-calculo-unificada`, `/xml/generate`,
      `/xml/validate` e as tabelas de dados abertos (CST, cClassTrib, alíquotas). O banco é montado a partir de
      `flyway/sql/criacao/B0001__sistema_tributario_completo.sql` mais as migrações de `flyway/sql/manutencao/`.
    - `github.com/ReceitaFederal/calculadora-rtc-simples-nacional`, HEAD `a926d5a76095` (20/11/2026). Calcula `pCBSSN` e
      `pIBSSN` por item do CRT 1 a partir da linha de alíquotas efetivas do PGDAS (`AliquotasEfetivasInput.java`).
- **Nós vizinhos:**
  - X10a (dono do item 20 da montagem; está `inflight`).
  - NFE-DANFE-IBSCBS (`done`; o DANFE lê o grupo).
  - A lacuna da NT 2026.005 (grupo `gTribSN` do CRT 1, sem código, ligada ao PR 1439, que mexe em `simplesCalc`).
  - A lacuna `L-20261126-210839-b9d5` (campos do art. 59 da Res. CGSN 140 no documento do optante, com o dono, no mesmo
    arquivo).

## Peso real da Fase 1: ela confere código que hoje não emite nota

- **A montagem é do CRT 3, e o CRT 3 continua recusado.** O ICMS do regime normal não tem especificação
  (`CRT3_ICMS_SEM_SPEC`, `nfeIbsCbsMontagem.ts:21`).
- **O salão é CRT 1.** O grupo dele (`gTribSN`) ainda não existe, então a Fase 3 está parada.
- **Na NFS-e, o DPS manda só o CST e o cClassTrib.**

A Fase 1 prova que a conta está certa antes de qualquer nota sair, e já encontrou uma divergência real (F-RTC-6). Mas ela não
reduz o risco de nenhuma nota emitida hoje. Esse ponto pesa na decisão do F-RTC-0.

## O que a saída oficial confirma do nosso contrato (lido em `docs/exemplos.md` da calculadora regular)

Cada item da resposta traz `tribCalc.IBSCBS = { CST, cClassTrib, gIBSCBS: { vBC, gIBSUF{pIBSUF, gRed?{pRedAliq, pAliqEfet},
vIBSUF}, gIBSMun{…}, vIBS, gCBS{…} } }`, e o total traz `IBSCBSTot`. É o mesmo formato do nosso `NfeIbsCbs` e do nosso
`NfeIbsCbsTot`, então dá para comparar campo a campo.

Há uma diferença de texto: a calculadora escreve `"pIBSUF": "0.05"` e `"pRedAliq": "60.00"`, e a nossa montagem escreve com 4
casas (`"0.0500"`). Ver F-RTC-2.

## Checklist (cada item testável sozinho)

### Fase 0 — contrato do oráculo (PR-0)

1. **Formato do caso gravado.** Um JSON por caso em `server/test/fixtures/rtc-oraculo/regime-regular/<caso>.json`, validado
   pelo schema Zod `CasoOraculoRtcSchema` (abaixo). O teste do schema recusa:
   - um caso sem `origem.commit`;
   - um caso sem `origem.versaoBase` (lido de `GET /versao`);
   - um caso com `saida.objetos[i].estadoItem` desconhecido.
2. **Gravador fora do CI.** `scripts/rtc-oraculo-gravar.mjs --entrada <dir> --url http://127.0.0.1:8080` envia cada entrada à
   calculadora local e grava o caso com a origem. O teste unitário do gravador usa um servidor HTTP falso e prova duas coisas:
   - ele grava commit, versão e data;
   - ele recusa gravar quando a calculadora responde `INCONSISTENCIA_ENTRADA` sem que o caso declare `esperaErro`.

   O CI nunca roda o gravador (F-RTC-1).
3. **Tradutor de entrada.** Uma função pura `entradaRtcDe(caso)` monta a entrada da calculadora (data, município, UF, itens com
   NCM ou NBS, CST, cClassTrib, `baseCalculo`, `aliquotasNominais`) a partir dos mesmos dados que a montagem recebe (perfil do
   produto, `vBCCents`, `AliquotasIbsCbs`). O teste garante que toda entrada gravada sai de `entradaRtcDe`, e não de um JSON
   escrito à mão. Assim o caso não se desencontra do que o Luminaris recebe.

### Fase 1 — paridade da montagem do item e do total (regime geral)

4. **Casos do salão.** Venda de cosmético (NCM de produto do perfil do salão) com CST `000` e cClassTrib `000001`, com 1 e com
   N itens, em 2026 e em 2027. A data de 2027 depende de existir linha vigente da tabela `IBS_CBS` (ver "Pendente de validação
   externa").
5. **Caso com `gRed`.** Um cClassTrib da família `200xxx` com `pRedIBS` e `pRedCBS` da tabela, que exercita `aliqEfet` e o
   arredondamento meio-para-cima de `valorCents`.
6. **Caso sem `gIBSCBS`.** Um CST com `ind_gIBSCBS = 0` (isenção ou imunidade). A montagem devolve só o CST e o cClassTrib, e a
   calculadora tem que devolver o mesmo.
7. **Casos de borda de centavo.** Valores em que `vBC × p` cai exatamente em meio centavo, nos dois sentidos. Também a soma dos
   itens contra o `IBSCBSTot` da calculadora, para pegar diferença entre arredondar por item e arredondar no total.
8. **O teste de paridade.** `nfeIbsCbsMontagem.paridadeRtc.test.ts` faz, para cada caso gravado:
   - compara `montarIbsCbsItem` com `saida.objetos[i].tribCalc.IBSCBS`;
   - compara `totaisIbsCbs` com `saida.total.tribCalc.IBSCBSTot`;
   - compara pela regra de F-RTC-2;
   - uma divergência reprova o teste, salvo se estiver na lista do F-RTC-3.
9. **Prova de que o teste pega erro.** Num caso gravado, o teste muda em memória o valor esperado de `vCBS` em 1 centavo e
   confirma que a comparação reprova. Não há injeção de função: `valorCents` é privada do módulo, e este BRIEF não toca no
   código de aplicação.

### Fase 2 — paridade das tabelas (CST e cClassTrib)

10. **Comparação das tabelas.** O gravador também baixa `GET /dados-abertos/situacoes-tributarias/cbs-ibs` e as
    classificações tributárias, e grava em `server/test/fixtures/rtc-oraculo/tabelas/`. **Ainda a confirmar:** não li se
    esses endpoints trazem os campos `ind_*`, `indNFe` e `dIniVig`. Se não trouxerem, a fonte passa a ser
    `flyway/sql/criacao/B0001__sistema_tributario_completo.sql`. O teste compara com a fotografia de
    `TABELAS_IBS_CBS`: CST, cClassTrib, `pRedIBS`, `pRedCBS`, os `ind_*`, `indNFe`, `indNFCe`, `dIniVig` e `dFimVig`. Uma linha
    que só existe de um dos lados vira divergência pelo nome, sem passar em silêncio. O que entra na comparação depende do
    F-RTC-4.

### Fase 3 — Simples (CRT 1): fica parada, ver "Insumo ausente"

11. Paridade de `pCBSSN` e `pIBSSN` por item com a `calculadora-rtc-simples-nacional`. Não entra no checklist executável
    porque o código que montaria o `gTribSN` ainda não existe. Quando existir, o caso de entrada é a linha de alíquotas
    efetivas do PGDAS mais o código de atividade (`cAtivSN`).

## Contratos (esboço)

```ts
// server/test/fixtures/rtc-oraculo/caso.schema.ts (Fase 0)
export const CasoOraculoRtcSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  descricao: z.string().min(1),
  origem: z.object({
    repositorio: z.enum(['ReceitaFederal/calculadora-rtc-regime-regular', 'ReceitaFederal/calculadora-rtc-simples-nacional']),
    commit: z.string().regex(/^[0-9a-f]{12,40}$/),
    versaoBase: z.string().min(1),          // GET /versao
    gravadoEm: z.string().date(),
  }).strict(),
  luminaris: z.object({                     // o que a montagem recebe; entradaRtcDe deriva a entrada da RFB disto
    data: z.string().date(),
    municipio: z.number().int(), uf: z.string().length(2),
    aliquotas: z.object({ pIBSUF: z.string(), pIBSMun: z.string(), pCBS: z.string() }).strict(),
    itens: z.array(z.object({
      ncm: z.string().optional(), nbs: z.string().optional(),
      cst: z.string(), cClassTrib: z.string(), vBCCents: z.number().int().nonnegative(),
    }).strict()).min(1),
  }).strict(),
  entradaRfb: z.unknown(),                  // exatamente o que foi enviado (auditável)
  saida: z.object({
    objetos: z.array(z.object({
      nObj: z.number().int(),
      estadoItem: z.enum(['CALCULO_SIMULADO', 'INCONSISTENCIA_ENTRADA']),   // lista fechada; valor novo = recusa (item 1)
      tribCalc: z.object({ IBSCBS: z.unknown() }).partial().optional(),
      erros: z.array(z.object({ code: z.string(), detail: z.string() })).optional(),
    })),
    total: z.unknown(),
  }),
  esperaErro: z.string().optional(),         // ex.: 'REG-011'
  divergenciaConhecida: z.object({ lacuna: z.string().regex(/^L-\d{8}-\d{6}-[0-9a-f]{4}$/), campo: z.string() }).optional(),
}).strict();
```

O gravador recebe `--entrada <dir de casos só com luminaris>` e `--url`. Ele lê `/versao` e o commit (via `git -C <checkout>
rev-parse`) e grava o caso completo. A saída é um arquivo por caso e nunca reescreve um caso que já tenha
`divergenciaConhecida`.

## Forks — todos com RATIFICAÇÃO PENDENTE

**F-RTC-0 — Esta suíte é "aparato de auditoria novo" pela regra §⛔ do CLAUDE.md?**
- (a) Não. É teste unitário do comportamento do código contra um dado oficial, como a paridade de tabelas que já existe. Não é
  rodada, revisor nem bancada, e ataca justamente o déficit de oráculo (`ORACLE-DEFICIT.md`).
- (b) Sim, e espera o Bloco A fechar.
- **Recomendo (a).** A regra existe para não trocar oráculo por mais auditoria interna. Aqui o oráculo é de fora e oficial.

**F-RTC-1 — Como a calculadora entra no teste.**
- (a) Casos gravados e versionados no repositório. Um humano ou agente roda a calculadora fora do CI (Java 25 ou Docker) e o
  teste só lê os JSON.
- (b) O CI sobe a calculadora num container Java a cada execução.
- (c) Chamar uma instância online da RFB.
- **Recomendo (a).** O teste fica determinístico e não acrescenta Java ao CI. Contra (b): o CI fica mais pesado e depende do
  build da RFB. Contra (c): não confirmei que existe uma instância pública, então (c) está assumido.
- Efeito de (a): o caso envelhece. Ver F-RTC-5.

**F-RTC-2 — Como comparar números.**
- (a) Comparar o valor do decimal (`"0.05"` é igual a `"0.0500"`), mas exigir igualdade exata nos campos em reais de 2 casas
  (`vBC`, `vIBSUF`, `vCBS`, os totais).
- (b) Exigir o texto idêntico.
- **Recomendo (a).** Li o código da calculadora em `0d4b073da96d`.
  - `CalculoCbsIbsService.java:625-631`: a calculadora arredonda a alíquota efetiva a 4 casas (`publicarAliquota`) e só
    depois multiplica pela base. A nossa `aliqEfet` faz o mesmo.
  - `ArredondamentoUtils`: o texto de 2 casas do exemplo (`"0.02"`) é só a forma de apresentar o número.

  Então a diferença de casas é de formato. A diferença de **regra** que existe está no F-RTC-6. Se o XSD exigir uma forma, isso
  é uma questão à parte (ver "Pendente de validação externa").

**F-RTC-6 — Modo de arredondamento.** Está na caixa como `L-20261128-223320-6389` (fork).
- O que há hoje:
  - **Calculadora oficial:** usa `RoundingMode.HALF_EVEN` (ABNT NBR 5891), conforme `ArredondamentoUtils.MODO`. O arquivo é
    idêntico nas duas calculadoras. Ela própria registra que nenhum dispositivo legal fixa o modo: o art. 349, § 14, da LC 214
    trata só da alíquota de referência.
  - **Luminaris:** usa meio-para-cima (`divHalfUp` em `valorCents` e `aliqEfet`).
- Exemplo: com vBC de R$ 25,00 a 0,1000%, o valor exato é R$ 0,025 (2,5 centavos, meio exato). A calculadora oficial dá
  R$ 0,02 (par) e o meio-para-cima dá R$ 0,03. Só o meio centavo exato separa os modos: R$ 12,50 a 0,1000% (1,25 centavo)
  dá R$ 0,01 nos dois e não serve de caso de paridade (corrigido em 01/12 pela revisão do #1461).
- (a) Adotar HALF_EVEN. Isso alinha com o cálculo oficial e muda `nfeIbsCbsMontagem.ts`, numa `sessao-correcao` à parte.
- (b) Manter meio-para-cima e marcar os casos de meio centavo com `divergenciaConhecida`.
- **Recomendo (a).** Sem regra legal, o cálculo que a Receita publica é a melhor referência que temos, e a divergência
  aparece em toda nota com meio centavo exato. Ainda assim é fork: escolher o modo é decisão sua, de preferência com o
  contador. O teste de paridade fica vermelho nesses casos até você decidir.

**F-RTC-3 — O que fazer quando o oráculo diverge do Luminaris.**
- (a) O teste reprova. Só passa um caso marcado com `divergenciaConhecida`, que aponta para uma lacuna aberta na caixa, e o
  teste reprova se a lacuna citada estiver `resolvida`.
- (b) O teste só avisa.
- **Recomendo (a).** Um aviso some em silêncio, que é exatamente o problema desta lacuna.
- Quem decide se o certo é a RFB ou o Luminaris, caso a caso, é o dono. Uma divergência da calculadora oficial **não** prova
  que o nosso código está errado: a própria NT marca a UB16-10 como "Implementação Futura".

**F-RTC-4 — Que parte das tabelas comparar.**
- (a) Todas as linhas.
- (b) Só os cClassTrib que o perfil do salão usa.
- **Recomendo (a).** O custo é o mesmo, e as linhas que ninguém usa hoje são as que quebram quando um vertical novo entra.

**F-RTC-5 — Quando regravar os casos.**
- (a) Quando a RFB publicar uma versão nova. O gravador ganha `--verificar`, que compara o commit gravado com o HEAD do
  repositório da RFB e só imprime a diferença, sem gate e sem agendamento.
- (b) Uma regravação marcada no calendário.
- **Recomendo (a).** Agendar uma rodada encosta na regra §⛔. O `--verificar` é uma ferramenta, não um gate.

## Pendente de validação externa

- **Casos de 2027.** Dependem da alíquota de referência de 2027 na tabela legal `IBS_CBS`. A montagem lança
  `SemLinhaVigenteError` sem essa linha. A calculadora recebe `aliquotasNominais` informadas, então ela aceita qualquer valor:
  a paridade confere a conta, não a alíquota. A alíquota continua com a norma e o acervo.
- **Formato decimal exigido pelo XSD** (`TDec_0302_04` e parecidos): a validação de casas que a SEFAZ aceita não foi lida.
  O endpoint `/xml/validate` da própria calculadora pode servir de oráculo do XML, mas fica fora deste BRIEF (ver "Achados
  fora de escopo").
- **Onde a calculadora segue a NT em "Implementação Futura" (UB16-10, base de cálculo):** é uma leitura da RFB, não uma norma.
  Se divergir, é fork do dono, e o F-RTC-3 já prevê esse caminho.

## Insumo ausente

- **Java 25 ou Docker na máquina.** `java -version` falhou nesta sessão. Sem um dos dois, ninguém grava os casos da Fase 0.
  O dono instala, ou autoriza instalar, antes do `executa`.
- **Código do `gTribSN` (CRT 1):** não existe. A Fase 3 espera a lacuna da NT 2026.005 e o PR 1439 (`simplesCalc`).
- **Casos de NFS-e:** o DPS leva só o CST e o cClassTrib, porque quem calcula o valor é o ambiente nacional. Não li se o
  Luminaris recebe o valor de volta na NFS-e autorizada. A calculadora regular tem um `NfseController`
  (`/calculadora/nfse`, base de cálculo da NFS-e), mas não li o que ele recebe nem o que devolve. Sem as duas leituras, a
  paridade da NFS-e fica de fora.
- **`GET /versao` na calculadora regular:** está inferido. Ela tem um `VersaoOfflineController`, mas a rota só foi lida no
  README da calculadora do Simples. Confirmar antes do item 2.

## Achados fora de escopo

- **Oráculo do XML:** usar o `POST /xml/validate` da calculadora para validar o grupo `IBSCBS` contra o XSD oficial. Hoje só o
  nosso `NfeIbsCbsSchema` faz essa validação.
  - A caixa **recusou** o registro: como filha desta lacuna, ela fica fora da meta (P3, `D-2026-11-25-MATRIZ-DE-LACUNAS` §8b).
  - Por isso fica descrita aqui e no relatório. Pode virar uma Fase 4 deste BRIEF, se o dono quiser.

## Write-set

- **PR-0:**
  - `server/test/fixtures/rtc-oraculo/caso.schema.ts`
  - `server/test/fixtures/rtc-oraculo/**/*.json`
  - `scripts/rtc-oraculo-gravar.mjs` e `scripts/__tests__/rtc-oraculo-gravar.test.*`
  - `server/src/features/accounting/models/__tests__/rtcOraculoEntrada.test.ts`
  - `server/test/helpers/rtcOraculo.ts`, onde fica `entradaRtcDe`: é código só de teste, nada em `src/`.
- **Fase 1:** `server/src/features/accounting/models/__tests__/nfeIbsCbsMontagem.paridadeRtc.test.ts` e os casos em
  `server/test/fixtures/rtc-oraculo/regime-regular/`.
- **Fase 2:** `server/src/features/legalParameters/__tests__/legalParameterParityRtcTabelas.test.ts` e
  `server/test/fixtures/rtc-oraculo/tabelas/`.
- **Choke points da PAR-001:** nenhum. Não há schema, factory, rota, DTO de API nem openapi. O snapshot de shape dos DTOs não
  muda, porque o schema do caso é só de teste.
- **Código de aplicação:** nenhum. Se a paridade achar divergência, o conserto é outra lacuna, numa `sessao-correcao`.

## Fases da branch longa

Conforme `D-2026-11-25-BRANCH-LONGA-E-TURNOS`:
- **PR-0 de contrato:** itens 1 a 3.
- **Um PR de fase:** itens 4 a 10, com um commit por item.
- Classe de risco esperada: **verde**, porque é só teste e fixture, sem `src/` de aplicação. Quem confirma é
  `classe-risco.mjs`.
