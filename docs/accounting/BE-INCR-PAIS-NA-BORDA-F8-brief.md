# BE-INCR-PAIS-NA-BORDA-F8 — as bibliotecas fiscais saem de `lib/` e vão para a borda

- **Data:** 23/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F8** (`docs/adr/ADR-PAIS-NA-BORDA.md` §5) · **Prazo:** 31/12/2026 (dono, 23/12;
  era 30/06/2027, e 31/10/2027 para `cpf`/`cnpj`). Dia de cada PR: calendário na nota do nó.
- **Autorização:** ADR Accepted em 24/11 (§5, F8) e dono, chat, 23/12/2026: *"Vamos brifar todos os que estão faltando do país na
  borda"*. Autorizou o **BRIEF**. **Código:** dono, chat, 23/12/2026, *"Executa as seis"*
  (forks do §7 ratificados no mesmo dia).
- **PR próprio:** saiu do #1828 em 24/12/2026 (dono, chat: *"Sim, divide"*), que traz os BRIEFs da F2 e da F4 à F7, o ADR e a nota do nó.
- **Base medida:** `origin/main` `b8b776199`. Graus: **V** verificado por script no grafo de imports · **I** inferido · **L** localizado por busca.

```
RESUMO PARA O DONO
O QUE MUDA:     os geradores de SPED, ECF, notas fiscais, Reinf e boleto saem da pasta geral de ferramentas e vão
                para a pasta do Brasil. Nenhum arquivo gerado muda um byte.
POR QUÊ:        1. a pasta geral deveria ter só ferramenta que serve a qualquer país;
                2. a regra que protege esses geradores é uma lista de nomes, e 8 arquivos ficaram fora dela;
                3. CPF e CNPJ são usados por três módulos e precisam de um lugar comum.
VALE PARA:      25 arquivos do servidor.
COMO FICA:      antes:  ferramentas gerais [data, erro, SPED, ECF, NF-e, CPF, CNPJ, ...]
                depois: ferramentas gerais [data, erro] · Brasil [SPED, ECF, NF-e, CPF, CNPJ, ...]
CUSTO E RISCO:  5 PRs, 5 revisões, quase todos mecânicos. O risco é a proteção automática das notas fiscais
                parar de valer porque ela olha o endereço do arquivo: a proteção muda junto, com teste.
VOCÊ DECIDIU:   1. CPF e CNPJ vão para a pasta comum do Brasil, por último → sim, até 31/12/2026;
                2. levar junto 5 arquivos que o plano original esqueceu → sim.
```

## Contexto

Nó [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md). Mesma técnica da F1 e da F5: `git mv` sem renomear, com prova por script.

## 1. Fatos medidos

1. O ADR lista 19 bibliotecas. Outras **6 são igualmente brasileiras** e ficaram de fora: `reinf` (com `lib/reinf/xsd`), `danfe/danfeHtml`,
   `danfe/danfeModel`, `danfe/code128`, `dfeXmlSign` e `diaUtil` (V). O `code128` parece genérico e não é: segue o MOC e a NT 2026.004, valida a chave da
   NF-e e só o `danfeHtml` o usa. `ofx` e `mpReleaseReport` não são de país.
2. **Depois da F5, só `cnpj` e `cpf` ainda têm importador no centro** (V). As outras 23 não têm nenhum: saem sem porta.
3. Os 8 arquivos do centro que usam `cnpj` ou `cpf`: `PartnerDto`, `Counterparty.model`, `bridges/saleItems`, `AccountingContactDto`,
   `DpCadastrosDto`, `DpLancamentoDto`, `DpDependenteDto` e `DpVinculoDto` (V). **Só os 6 DTOs recusam** documento inválido; os outros dois
   não (item 9). O nono, `dynamicTables/domain/ValidationUtils`, sai na F4.
4. **O destino que o ADR dá a `cpf` e `cnpj` não funciona.** Em `accounting/paises/br/models/`, a folha e o motor de tabelas importariam a
   contabilidade: reprovam `M1` e `B1`, e o centro reprova na `P1` (V, regras lidas).
5. Quatro libs (`diaUtil`, `prazoReinf`, `vencimentoRetencao`, `ibsCbsApuracao`) importam o calendário de `packages/models/validity.ts` (V). Em
   `lib/` isso passa; dentro de `features/accounting/` reprova na `M1`.
6. `validity.ts` mistura os dois (V): `weekdayOf`, `easterSunday` e a validade de pacote são gerais. Todo o feriado é do Brasil: `isHoliday`,
   `isNationalHoliday` e `isLocalHoliday` leem `FERIADO_NACIONAL` e `FERIADO_LOCAL`, o domingo de eleição e o código do IBGE, e
   `naoEhDiaUtilFederal` e `isFeriadoMovelFederal` partem delas.
7. **Proteções presas ao caminho** (V): a regra `F1` usa lista de nomes (`FISCAL_LIB`) e não cobre `nfeXml`, `reinf`, `danfe*`, `dfeXmlSign`,
   `prazoReinf`, `vencimentoRetencao` nem `ibsCbsApuracao`. Em `classe-risco.mjs`, `server/src/lib/nfse*` e `server/src/lib/reinf/**` estão na
   lista dura, e `server/src/lib/nfe.ts` está na lista conferida, cujo teste reprova entrada que não acha arquivo.

## 2. Checklist

### PR-F8-1 — calendário
1. `weekdayOf` e `easterSunday` vão para `platform/models/businessCalendar.ts`. As funções de feriado do fato 6 vão para
   `platform/paises/br/models/holidays.ts`, e `diaUtil`, para a mesma pasta. Validade de pacote (`lastValidDay`, `isDueForExpiry`…) fica em `packages`.
2. O centro recebe a regra de feriado pronta, e não as linhas da tabela: `lastValidDay`, `buildValidityNotice` e `feriadosDoMes` trocam os
   parâmetros `feriados` e `codMun` por uma `HolidayRule` (§4). Quem a monta é o `BrHolidayCalendar`, em `platform/paises/br/adapters/`, ligado só
   em `lib/factory.ts` e entregue a `PackageAcceptanceService`, `PackageBalanceService` e `DpSnapshotService`. O serviço lê as mesmas linhas,
   na mesma consulta de hoje.
   - `lib/` importa `platform/paises/br/models/holidays` (a `X1` permite `models/`); `prazoObrigacao` lê a porta de `diaUtil`.
   - `legalParameters/public/legalParameter.ts` passa a exportar `linhasVigentesDaTabela`, que `holidays` usa.
   - Entram na lista da `L6`, pelo critério do F-PBF2-3 da F2: `platform/public/businessCalendar.ts`, `platform/paises/br/public/diaUtil.ts` e
     `legalParameters/public/legalParameter.ts`.

### PR-F8-2 — SPED, ECF e MIT (5 arquivos, 2.537 linhas)
3. `sped`, `ecf`, `ecfReal`, `mit` e `referentialCatalog` vão para `accounting/paises/br/models/`, com testes e fixtures.
   `sped` e `ecf` passam a ler a porta de `legalParameters`, que ganha `SemLinhaVigenteError`; o tipo `LinhaLegal` vem de `legalParameter.types`.
4. A `F1` passa a valer para `features/<d>/paises/<cc>/models/`, sem os testes. Quem ainda não mudou de pasta segue por nome até o PR dele, e `ofx` fica por
   nome. Continua proibido alcançar serviço, repositório, Prisma, rota e controller, **sem exceção**. O que ela aceita é só folha: a lista de portas puras da
   `L6`, `public/*.types.ts`, `dtos/` (a `L6` já trata como folha) e JSON de `fixtures/`. Isso resolve as 4 ligações antigas, sem editar os arquivos:
   `regimeElegibilidade.ts` lê três tipos de DTO, e `Lalur.model.ts` lê a tabela `ecf-l12-linhas.json`.

### PR-F8-3 — notas fiscais (12 arquivos, 3.001 linhas)
5. `nfe`, `nfeCost`, `nfeSignature`, `nfeXml`, `nfse`, `nfseEvento`, `nfseReadback`, `nfseSignature`, `dfeXmlSign`, `danfeHtml`, `danfeModel` e
   `code128`, com testes e fixtures (duas suítes abrem o XML pelo caminho da pasta).
6. `classe-risco.mjs`: `**/nfse*` na lista dura e o caminho novo de `nfe.ts` na lista conferida, no mesmo PR, com caso de teste. As entradas de
   `server/src/lib/` que ficam sem arquivo saem no PR que as esvazia.

### PR-F8-4 — Reinf, retenção, IBS/CBS e boleto (5 arquivos, 907 linhas)
7. `reinf` e os XSD, `prazoReinf`, `vencimentoRetencao`, `ibsCbsApuracao` e `cnab`; `classe-risco.mjs` e a linha do
   `.gitattributes` (`reinf/xsd/*.xsd -text`) acompanham a pasta dos XSD; sem a segunda, o Windows altera 26 dos 28
   (medido na revisão).
   `prazoReinf`, `vencimentoRetencao` e `ibsCbsApuracao` leem o feriado pela porta `platform/paises/br/public/holidays.ts`, que nasce e entra na
   lista da `L6` e da `F1` neste PR.

### PR-F8-5 — CPF e CNPJ (F-PBF8-1)
8. `cpf` e `cnpj` vão para `platform/paises/br/models/`, com porta pública. Resolve junto `L-20261127-014343-2b9f` (`formatCnpj`).
   Os 16 DTOs e models da borda que hoje importam `lib/cpf` ou `lib/cnpj` passam a ler a porta, que entra na lista da `L6` e da `F1` neste PR.
   O `classe-risco.mjs` ganha `platform/paises/br/models/cnpj*`: no endereço novo ele passaria de vermelho para verde.
9. Os 8 arquivos do fato 3 deixam de importar a regra e passam a usar a porta `TaxIdRules` (§4), cada um do jeito que se comporta hoje:

   | Arquivo | Hoje (V) | Depois |
   |---|---|---|
   | `PartnerDto`, `AccountingContactDto`, `DpCadastrosDto`, `DpLancamentoDto`, `DpDependenteDto`, `DpVinculoDto` | recusam formato ou dígito errado, cada um com a sua mensagem | o DTO aceita texto, e o serviço chama `check`: 400 com a mesma mensagem e o mesmo `path` |
   | `Counterparty.model` | só tira a máscara e põe maiúscula; **não recusa nada**, por decisão registrada (F-W2A-4) | recebe `normalize` por parâmetro; nada passa a ser recusado |
   | `bridges/saleItems` | classifica; documento que não reconhece vira `NAO_IDENTIFICADO` | chama `classify`; `null` continua virando `NAO_IDENTIFICADO` |

## Critérios de aceite (DoR)

1. **Dado** os goldens de ECD, ECF, MIT, NF-e, NFS-e, DANFE, Reinf e CNAB, **quando** rodam depois de cada PR, **então** cada arquivo sai igual byte a byte e nenhum golden é regravado — *Verificação:* unit e integration (CI)
2. **Dado** um PR de mudança de pasta (F8-2, F8-3 ou F8-4), **quando** a prova do §4 roda, **então** o passo 1 só mostra linha que o item do PR declara (porta, regra ou `classe-risco`), e o passo 2 sai vazio, menos `platform/paises/br/public/holidays.ts` no F8-4 — *Verificação:* unit (saída colada no PR)
3. **Dado** um gerador movido que passe a importar um serviço ou o Prisma, **quando** `npm run check:arch` roda, **então** reprova pela `F1` — *Verificação:* unit (caso plantado no teste das regras)
4. **Dado** um PR que toca `accounting/paises/br/models/nfseSignature.ts`, **quando** `classe-risco.mjs` classifica, **então** responde `lote: sim`, como hoje — *Verificação:* node --test
5. **Dado** um sócio com CPF de dígito errado, **quando** é cadastrado depois do PR-F8-5, **então** 400 com a mesma mensagem e o mesmo `path` de hoje, e nada é gravado — *Verificação:* integration (um caso para cada um dos 6 DTOs que recusam)
6. **Dado** uma contraparte com `529.982.247-26` (dígito errado) ou `PT501964843`, **quando** é cadastrada depois do PR-F8-5, **então** grava normalizada, como hoje; e a venda de cliente com esse documento segue `NAO_IDENTIFICADO` — *Verificação:* integration
7. **Dado** 07/09, terça de Carnaval, Corpus Christi e 31/12 em dois municípios, **quando** o calendário novo e o antigo respondem, **então** dão a mesma resposta nos 1.096 dias de 2026 a 2028 — *Verificação:* unit
8. **Dado** um calendário de teste em que nenhum dia é feriado, **quando** `lastValidDay` calcula um prazo que cai em 07/09, **então** devolve 07/09 sem ler regra do Brasil — *Verificação:* unit
- [ ] `ls server/src/lib` não tem nenhum dos 25 arquivos ao fim da F8 — *Verificação:* unit (guarda)
- [ ] **Não funcional:** entradas novas no known-violations = 0 e `LEGADO_BR` sem entrada nova, medidos por `check:arch` no CI — *Verificação:* unit

## Fora de escopo

- `ofx`, `mpReleaseReport`, `decimalMoney` e `dateOnly`: não são de país.
- Corrigir leiaute, regra fiscal ou nome de campo achado no caminho: vai à caixa.
- Front (`my-app`): máscara de CPF e CNPJ na tela é incremento próprio.
- Trocar o tipo de documento gravado (F6, ondas 5 e 6).

## 4. Contratos (esboço)

```ts
// platform/ports/TaxIdRules.ts (PR-F8-5)
export interface TaxIdRules {
  normalize(raw: string): string;                                       // só máscara e maiúscula; nunca recusa
  classify(raw: string): { type: string; normalized: string } | null;   // não reconheceu → null, sem erro; 'cpf' | 'cnpj' vêm da borda
  check(field: string, value: string): string | null;                   // null = aceito; texto = a mensagem de hoje daquele campo
  format(normalized: string): string;
}
// platform/models/businessCalendar.ts (PR-F8-1) — weekdayOf e easterSunday, mesmas assinaturas de hoje
// platform/models/holidayCalendar.ts, com porta platform/public/holidayCalendar.types.ts (PR-F8-1)
export type HolidayRule = (dateOnly: string) => boolean;
export interface HolidayCalendar<Row> {            // Row é de quem usa: a PL1 proíbe platform de citar LinhaLegal, até como tipo
  readonly tables: readonly string[];              // tabelas que o serviço pede junto com as que já lê
  ruleFor(rows: readonly Row[], placeCode: string | null): HolidayRule;
}
```

Prova do critério 2. É a da F5 (§4) com duas mudanças: troca o caminho antigo pelo novo antes de comparar, porque há teste e script que citam o
caminho em texto, e olha também `server/test`, onde dois auxiliares importam essas libs (`legalParams.ts`, pelo apelido `@/lib`, e `fakeSefaz.ts`).

```bash
N='((src/)?features/)?([a-z]+/)?paises/br/models/|(src/)?lib/(danfe/|reinf/)?'
D() { git diff origin/main...HEAD -M90% --diff-filter=RM -U0 -- server/src server/test my-app | grep -E "^[$1][^+-]" \
  | grep -vE "from '|import\(|jest\.mock\(|require\(" | sed -E "s/^.//; s#/?($N)##g" | sort; }
diff <(D -) <(D +)                                                                                # passo 1
git diff origin/main...HEAD -M90% --diff-filter=AD --name-only -- server/src server/test my-app   # passo 2
```

Testada em 24/12 no ensaio do PR-F8-2: as 12 linhas que a prova da F5 acusava viram 0, e uma constante trocada de propósito no `sped` aparece.

| Borda | Resposta |
|---|---|
| Dado antigo | documento gravado não é revalidado; a leitura não chama a porta |
| Repetição | script rodado de novo não muda nada |
| Concorrência | funções puras |
| Uso errado | documento de tamanho desconhecido → `classify` devolve `null`; quem hoje recusa responde o 400 de hoje, e quem hoje aceita segue aceitando |
| Quem pode | policies iguais |
| Contagem e limite | nenhum novo |
| Efeito ao lado | o 400 sai do serviço, e não mais do DTO: o status e a mensagem são os mesmos; o `path` do erro também tem de ser |
| Formato gravado | documento normalizado como hoje, com letra maiúscula no CNPJ |

## 5. Fases

| PR | Itens | O que a revisão prova | Quando | Fecha com handoff |
|---|---|---|---|---|
| PR-F8-1 | 1–2 | critérios 7 e 8 | depois da F2 | sim |
| PR-F8-2 | 3–4 | critérios 1 a 3 | depois da F5 (M6) | sim |
| PR-F8-3 | 5–6 | critérios 1, 2 e 4 | depois do PR-F8-2 | sim |
| PR-F8-4 | 7 | critérios 1 e 2 | depois do PR-F8-1 e do PR-F8-2 | sim |
| PR-F8-5 | 8–9 | critérios 5 e 6 | depois da F4, da F7 e da F6 (W5 e W6) | encerra a F8 |

## 6. Escolhas tomadas (rotina)

- Destino `paises/br/models/`, e não `domain/`: é o que o ADR §5 escreve, e a `L6` já trata a pasta como folha.
- PR por família de arquivo: cada família tem golden próprio, então a revisão confere um assunto por vez.
- Fork de produto: nenhum, por isso a `consulta-odoo` não se aplica.
- Portas puras na `L6` e na `F1`: critério ratificado pelo dono em 23/12/2026 (*"Libera por critério"*, F-PBF2-3 no BRIEF da F2). Medido por
  simulação sobre o grafo de imports: 24 arquivos da F8 dependem dele.
- O feriado inteiro fica na borda, com porta para o centro. Descer a leitura da tabela legal para `platform/models/` também passaria nas regras,
  mas deixaria feriado nacional, eleição e IBGE no centro, que é o que o ADR proíbe.
- PR-F8-1 plantado inteiro em 23/12 sobre a branch do PR-F2-1: `tsc` e `check:arch` exit 0, e 4 entradas antigas somem do known-violations.
- **PR-F8-2 plantado em 24/12**, depois da revisão: com a regra do item 4, `F1` e `L6` dão 0; sem aceitar `dtos/` e `fixtures/`, a `F1` acusa exatamente as 4
  ligações antigas; um serviço importado no `mit` é reprovado. Nenhum erro de tipo nos arquivos de produção tocados, e 220 testes passam. Sobram 6 `P1`, de serviços
  que a F5 move antes. O trio do DANFE com o `code128`, plantado por cima, também dá 0 na `F1`. O resto do F8-3, o F8-4 e o F8-5 foram só simulados.
- `code128` vai com o DANFE pelo mesmo critério do F-PBF8-2 (*"são do Brasil pela mesma pergunta"*); corrige um erro meu na leitura do arquivo.

## 7. Forks — RATIFICADOS em 23/12/2026 (todos em (a))

Dono, chat, 23/12/2026: *"Ratificar os 14"*, em resposta à lista dos 14 forks com a recomendação de cada um. Vale o caminho **(a)** em todos;
os outros ficam como registro.

- **F-PBF8-1 — CPF e CNPJ.** (a) `platform/paises/br/`, no último PR, com prazo de **31/12/2026** (era 31/10/2027), depois que F4, F6 e F7 esvaziarem os
  importadores; (b) a letra do ADR, `accounting/paises/br/models/`, que reprova em três regras (fato 4); (c) ficam em `lib/` para
  sempre, como exceção escrita. **Recomendo (a):** cumpre a regra do país sem fazer a folha depender da contabilidade, e ainda cabe no fim
  da convivência. Emenda duas coisas no ADR §5: o destino e o prazo desses dois arquivos.
- **F-PBF8-2 — os 5 arquivos fora da lista** (`reinf`, `danfeHtml`, `danfeModel`, `dfeXmlSign`, `diaUtil`). (a) entram na F8; (b) ficam em
  `lib/`. **Recomendo (a):** são do Brasil pela mesma pergunta que classificou os outros, e `reinf` sozinho tem 479 linhas de leiaute da
  Receita. Custa uma linha de emenda na lista do ADR.

## 8. Pendente de validação externa e insumos ausentes

- Nada fiscal muda. Insumo ausente: nenhum. Os arquivos da borda que reprovam na `F1` por pasta foram medidos em 24/12: 2, com 4 ligações (item 4).

## 9. Achados fora de escopo

`lib/phone.ts` se declara telefone brasileiro e não está em lista nenhuma do nó (`L-20261224-105346-99bc`): o dono da fatia decide se vai com CPF e CNPJ.
`L-20261127-014343-2b9f` entra no PR-F8-5, e `L-20261224-105321-ee5d` (`.gitattributes`), no PR-F8-4.

## 10. Dependências de merge

- F2 (PR-F2-1) · **antes** do PR-F8-1 · a pasta `platform/` e a porta da borda nascem lá.
- F5 (M6) · **antes** do PR-F8-2 ao PR-F8-4 · as libs importam `ibsCbsParams`, `taxAssessmentCalc*` e `pisCofins*`, que mudam de pasta na F5; e
  os importadores delas só então estão na borda (fato 2).
- F4, F7 e F6 (W5 e W6) · **antes** do PR-F8-5 · os DTOs do fato 3 mudam nelas.
- `legalParameters/public/legalParameter.ts` · **junto** · as libs movidas trocam `models/` pela porta pública, ou a `M1` reprova.
- PR-F8-1 · **antes** da M1 da F5 e do PR-F7-2 · os models movidos leem a tabela legal pela porta, que entra na lista da `L6` ali.

## 11. Ficha por PR

| Campo | PR-F8-1 | PR-F8-2 | PR-F8-3 | PR-F8-4 | PR-F8-5 |
|---|---|---|---|---|---|
| Branch | `dev/pnb-f8-1-calendar` | `dev/pnb-f8-2-sped` | `dev/pnb-f8-3-dfe` | `dev/pnb-f8-4-reinf` | `dev/pnb-f8-5-taxid` |
| Destino | main | main | main | main | main |
| Sobreposição | conferir na abertura | tem de ser "nenhuma" | tem de ser "nenhuma" | tem de ser "nenhuma" | conferir na abertura |
| Dependências | PR-F2-1 | F5 (M6) | PR-F8-2 | PR-F8-1 e PR-F8-2 | F4, F6 (W5, W6), F7 |
| Tamanho | ~31 arq. (22 de produção), 400 lin.: a assinatura de feriado muda em todos os consumidores juntos | ~30 arq.: mecânico, com testes e goldens | ~45 arq.: mecânico | ~25 arq.: mecânico | ~35 arq., 500 lin.: a porta só vale com todos os importadores |
| Aprovação | revisor | revisor (`.dependency-cruiser`: `lote: sim`) | revisor (`lote: sim`) | revisor (`lote: sim`) | revisor |
| Depois de pronto | nada muda para quem usa | idem | idem | idem | idem |
| Se der errado | `git revert` | `git revert` | `git revert` | `git revert` | `git revert` |

## 12. Write-set

`server/src/lib/**` · `server/test/helpers/{legalParams,fakeSefaz}.ts` · `.gitattributes` · `server/src/features/accounting/paises/br/models/**` · `server/src/features/platform/{models,ports,paises/br}/**` ·
`server/src/features/{packages,dp,accounting}/**` (imports) · `scripts/classe-risco{,.test}.mjs` · `docs/adr/ADR-PAIS-NA-BORDA.md` (emendas do §7).
**Choke points (PAR-001):** `server/src/lib/factory.ts`, `server/.dependency-cruiser.cjs`,
`server/src/features/accounting/dtos/__tests__/__dto-shapes__.json`.
