# BE-INCR-PAIS-NA-BORDA-F7 — a folha brasileira vai para a borda e o centro da folha ganha nome em inglês

- **Data:** 23/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F7** (`docs/adr/ADR-PAIS-NA-BORDA.md` §5) · **Prazo:** 30/12/2026 (dono, 23/12;
  era "junto da F3 do Departamento Pessoal", [[PES-4]]). Dia de cada PR: calendário na nota do nó.
- **Autorização:** ADR Accepted em 24/11 (§5, F7), F-PB-4 (b) e dono, chat, 23/12/2026: *"Vamos brifar todos os que estão faltando do país
  na borda"*. Autorizou o **BRIEF**. **Código:** dono, chat, 23/12/2026, *"Executa as seis"*
  (forks do §7 ratificados no mesmo dia).
- **Nome parecido, coisa diferente:** "F2" e "F3" **do DP** são fases da folha; "F2", "F5" e "F6" sem mais nada são fatias deste nó.
- **Base medida:** `origin/main` `b8b776199`. Graus: **V** verificado · **I** inferido · **L** localizado por busca.

```
RESUMO PARA O DONO
O QUE MUDA:     INSS, IRRF, FGTS, salário-família e códigos do eSocial saem do miolo da folha e vão para a pasta do
                Brasil. No miolo ficam contrato, jornada, falta e vigência, com nome em inglês no código.
POR QUÊ:        1. a próxima fase da folha (férias, 13º, rescisão) é grande; se nascer misturada, custa o dobro separar;
                2. hoje a folha lê regra de imposto de dentro da contabilidade;
                3. cinco tabelas legais usadas por mais de um módulo (feriado, salário mínimo...) têm a contabilidade como dona.
VALE PARA:      62 arquivos da folha no servidor. Telas, rotas e valores calculados continuam iguais.
COMO FICA:      antes:  folha [contrato + jornada + INSS + IRRF + eSocial]
                depois: folha [contrato + jornada] ◄── Brasil [INSS, IRRF, eSocial]
CUSTO E RISCO:  5 PRs, 5 revisões. O risco é bater de frente com o motor da folha, que ainda não entrou na versão
                principal: por isso a F7 só começa depois dele.
VOCÊ DECIDIU:   1. nome em inglês só no código, sem mexer em tabela, rota ou tela → sim;
                2. as cinco tabelas legais compartilhadas vão para a pasta comum do Brasil → sim;
                3. a F7 vem antes da próxima fase da folha → sim.
```

## Contexto

Nós [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md) e [`PES-4`](../plano/nos/PES-4.md). A F7 não cria cálculo: o que ela move tem de dar o mesmo centavo.

## 1. Fatos medidos

1. `features/dp`: 62 arquivos de produção, 6.844 linhas, 15 models `Dp*`, 7 controllers, rotas `/dp/*` (V). Na borda só existe
   `dp/paises/br/legalParameters/index.ts` (V).
2. **O motor da folha está fora da `main`.** O snapshot e o fatiamento (F2 do DP, PR-3) entraram em 23/12 (#1798); o motor (PR-4) e a ponte
   contábil seguem só na `integration/dp-f2-motor` (V, nota do [[PES-4]]). Mover pasta antes disso faria o motor pousar no lugar antigo.
3. **Regra brasileira hoje no centro** (V por leitura dos nomes e imports; I no recorte fino):
   - em `models/folha/`: `encargos`, `rubricaCalculo`, `outrasRemuneracoes`, `salarioFamilia`, `licencaPaternidade`;
   - em `models/`: `parametrosFolha`, `regrasFolha`, `legalTables`, `rubricas/catalogo` (com `published.json`);
   - só parte do arquivo: `dependente`, `vinculo` (categorias 101, 103, 723, 901), `snapshot`, `fatiar` (motivo `03`), `escala`, `ferias`;
   - em serviços: conferência das Tabelas 01 e 07 do eSocial, pró-labore × MEI (`DpVinculoService:333-349`), CPF único.
4. **Conceito, fica no centro:** `vigencia`, `competencia`, `fracao`, `calcNode`, `faltas`, `adiantamento`, `salario`, `variaveis`,
   `lancamento`, `moduleRegistry`, `ports/`, `policies/` (I).
5. A folha importa da contabilidade: `withholdingCalc` (2), `retencaoParams` (1), `taxSimulation` (1), e os repositórios de `Partner` e
   `CompanyFiscalProfile` (V).
6. Cinco tabelas legais servem a mais de um domínio e estão com a contabilidade por decisão provisória (F-F3-2 a, "rever na F7"):
   `SALARIO_MINIMO`, `IRRF_PF_MENSAL`, `ENCARGO_FOLHA`, `FERIADO_NACIONAL`, `FERIADO_LOCAL` (V).

## 2. Checklist

### PR-F7-1 — porta das regras do país
1. `dp/ports/PayrollCountryRules.ts` (contrato no §4); adaptador `dp/paises/br/adapters/BrPayrollRules.ts`, ligado só em `lib/factory.ts`.
2. `snapshot`, `fatiar`, `DpVinculoService`, `DpRubricaService` e `DpLancamentoService` pedem a regra pela porta.
3. Os arquivos partidos (fato 3) se dividem: conceito no centro, número e código do Brasil na borda.

### PR-F7-2 — mudança de pasta
4. `git mv` dos arquivos inteiros do fato 3 para `dp/paises/br/models/`, sem renomear (F-PBA-2 a), com a prova de duas etapas do BRIEF da F5 (§4).
   Os que leem `legalParameters/models/legalParameter` trocam para a porta pública, na lista da `L6` desde o PR-F8-1.
5. A borda da folha lê a da contabilidade por `accounting/paises/br/public/` (`calcularIrrfPf`, `tabelaIrrfPfDe`, `encargosFolhaDe`): mesmo
   país em outro domínio é permitido (`P2`), e a `M1` aceita essa porta desde o PR-F2-1. Quem importa são dois models (`folha/encargos` e
   `parametrosFolha`): as portas usadas entram na lista da `L6` neste PR, pelo critério do F-PBF2-3 (só reexportam `models/`).

### PR-F7-3 — tabelas compartilhadas (F-PBF7-2)
6. O registro das 5 tabelas do fato 6 vai para `platform/paises/br/legalParameters/`; contabilidade, folha e pacotes leem dali.
7. Nome, formato e linhas gravadas das tabelas não mudam.

### PR-F7-4 — nomes em inglês no centro (F-PBF7-1)
8. Models Prisma e código do centro mudam de nome; `@@map` e `@map` mantêm tabela e coluna. Lista no §4.

### PR-F7-5 — portas para fora
9. `DpVinculoService` deixa de importar `IPartnerRepository` e `ICompanyFiscalProfileRepository`: duas portas de leitura, com adaptador na
   contabilidade. Tira 2 entradas da `M1a` do known-violations.

## Critérios de aceite (DoR)

1. **Dado** os casos de folha já gravados como golden (salário, falta, afastamento, salário-família, outras remunerações, paternidade), **quando** rodam depois de cada PR, **então** todo valor bate no centavo e nenhum golden é regravado — *Verificação:* unit e integration (CI)
2. **Dado** um adaptador de teste com outra tabela de contribuição, **quando** o snapshot roda, **então** usa a regra do adaptador sem editar arquivo do centro — *Verificação:* unit
3. **Dado** o servidor sem adaptador de país ligado, **quando** alguém pede o cálculo, **então** responde erro `COUNTRY_RULES_MISSING` e não grava snapshot — *Verificação:* integration
4. **Dado** um vínculo com categoria fora da Tabela 01 do eSocial, **quando** é criado, **então** 400 com a mesma mensagem e código de hoje — *Verificação:* integration
5. **Dado** a migration do PR-F7-4 gerada pelo Prisma, **quando** comparada ao schema da `main`, **então** sai vazia (nenhum `ALTER`, `CREATE` ou `DROP`) — *Verificação:* unit (`prisma migrate diff` com código 0)
6. **Dado** as 5 tabelas no registro novo e ainda no antigo, **quando** a factory sobe, **então** recusa por nome repetido — *Verificação:* unit
- [ ] Rotas `/dp/*` e `openapi.json` sem diferença — *Verificação:* unit
- [ ] Nenhum arquivo do centro de `features/dp` contém `INSS`, `IRRF`, `FGTS` ou `eSocial` fora de comentário — *Verificação:* unit (guarda)
- [ ] **Não funcional:** entradas de `features/dp` para `features/accounting` no known-violations = 0 ao fim da F7 (hoje 22 de 34; as outras 12 são de `legalParameters` e `packages`) — *Verificação:* unit

## Fora de escopo

- Férias, 13º, rescisão, eSocial e guias (F3 a F5 do DP): a F7 só prepara o lugar delas.
- Colunas brasileiras de `DpTrabalhador`, `DpDependente`, `DpSindicato`, `DpCargo` e `DpOutraRemuneracao` (F6, onda 6).
- Tela e contrato HTTP em inglês: `FE-INCR` próprio, se você quiser um dia.

## 4. Contratos (esboço)

```ts
// dp/ports/PayrollCountryRules.ts — funções puras; quem lê tabela legal é o serviço, que passa as linhas prontas
export interface PayrollCountryRules {
  country: string;                                                    // 'br'
  contractCategories(): readonly { code: string; allows: readonly ContractFeature[] }[];
  assertPayItem(code: string, on: DateOnly): void;                    // lança o mesmo 400 de hoje
  statutoryItems(input: StatutoryInput): readonly CalcNode[];         // contribuição, imposto, benefício
  splitReasons(): ReadonlySet<string>;                                // afastamentos que fatiam o mês
}
```

Nomes propostos no centro (código; a tabela fica): `DpTrabalhador`→`Worker` · `DpVinculo`→`Employment` · `DpVinculoVersao`→`EmploymentVersion` ·
`DpCargo`→`JobPosition` · `DpLotacao`→`WorkUnit` · `DpJornada`→`WorkSchedule` · `DpSindicato`→`LaborUnion` · `DpConvencaoColetiva`→`CollectiveAgreement` ·
`DpConvencaoParametro`→`CollectiveAgreementTerm` · `DpAfastamento`→`LeaveOfAbsence` · `DpFeriasImplantacao`→`OpeningVacationBalance` ·
`DpDependente`→`Dependent` · `DpLancamento`→`PayrollEntry` · `DpOutraRemuneracao`→`OtherEmployerEarnings` · `DpModuloAtivacao`→`PayrollModuleActivation`.

| Borda | Resposta |
|---|---|
| Dado antigo | snapshot gravado não é recalculado; nome de tabela, coluna e código de rubrica não mudam |
| Repetição | recalcular o mesmo mês com a mesma entrada dá o mesmo snapshot, como hoje |
| Concorrência | porta é função pura; as transações continuam nos serviços |
| Uso errado | sem adaptador → `COUNTRY_RULES_MISSING`; categoria ou rubrica desconhecida → 400 de hoje |
| Quem pode | `DpPolicy` igual |
| Contagem e limite | nenhum novo |
| Efeito ao lado | auditoria: os 43 eventos do DP não mudam de nome |
| Formato gravado | JSON do snapshot idêntico, inclusive a ordem das chaves (golden) |

## 5. Fases

| PR | Itens | O que a revisão prova | Fecha com handoff |
|---|---|---|---|
| PR-F7-1 | 1–3 | critérios 1 a 4 | sim |
| PR-F7-2 | 4–5 | prova por script com 0 linhas | sim |
| PR-F7-3 | 6–7 | registro único; nenhuma linha legal alterada | sim |
| PR-F7-4 | 8 | critério 5: migration vazia | sim |
| PR-F7-5 | 9 | folha sem repositório da contabilidade | encerra a F7 |

## 6. Escolhas tomadas (rotina)

- A porta devolve itens calculados (`CalcNode`), e não tabelas: o centro monta o demonstrativo sem saber o que é INSS.
- `git mv` e renome em PRs separados: juntos, o `git` perderia o histórico e a prova por script não valeria.
- Fork de produto: nenhum, por isso a `consulta-odoo` não se aplica.

## 7. Forks — RATIFICADOS em 23/12/2026 (todos em (a))

Dono, chat, 23/12/2026: *"Ratificar os 14"*, em resposta à lista dos 14 forks com a recomendação de cada um. Vale o caminho **(a)** em todos;
os outros ficam como registro.

- **F-PBF7-1 — até onde vai o nome em inglês** (a F-PB-4 b manda dar nome em inglês aos conceitos, sem dizer onde). (a) código e models
  Prisma, com `@@map` preservando a tabela; (b) também tabela, rota e contrato da tela; (c) só código novo. **Recomendo (a):** (b) renomeia
  15 tabelas e quebra a tela sem ganho para quem usa; (c) deixa duas línguas no mesmo domínio.
- **F-PBF7-2 — dono das 5 tabelas compartilhadas.** (a) pasta comum do Brasil, `platform/paises/br/legalParameters/`; (b) continuam com a
  contabilidade (F-F3-2 a); (c) a folha vira dona de `SALARIO_MINIMO`, `IRRF_PF_MENSAL` e `ENCARGO_FOLHA`. **Recomendo (a):** feriado e
  salário mínimo não são contábeis nem de folha, e a validade de pacote também lê feriado.
- **F-PBF7-3 — ordem com a F3 do DP** (férias, 13º, rescisão). (a) F7 primeiro; (b) F3 do DP primeiro, e a F7 move tudo depois.
  **Recomendo (a):** é o que o ADR previu ("junto do F3 do DP"), e cálculo novo já nasce na borda. Custo: a F3 do DP espera 5 PRs.

## 8. Pendente de validação externa e insumos ausentes

- Nada legal muda. O recorte fino dos arquivos partidos (fato 3) tem de ser refeito depois que o motor pousar: ele muda `snapshot` e `fatiar`.
- Confirmar no PR-F7-4 se `DpLotacao` é setor interno ou lotação tributária do eSocial; se for a segunda, é da borda e não ganha nome em inglês.
  As colunas atuais (`codigo`, `descricao`) indicam setor (I).

## 9. Achados fora de escopo

Nenhum novo. `L-20261215-154207-856e` (pouso da `integration/dp-f2-motor`) segue no [[PES-4]] e é precondição daqui.

## 10. Dependências de merge

- Motor da folha (F2 do DP, PR-4 e ponte) · **antes** do PR-F7-1, até 26/12 · invertido, o motor pousaria no caminho antigo. O que a folha
  ainda não tem escrito (PR-5 e PR-6) vem depois da F7 e já nasce no caminho novo.
- F2 (PR-F2-1 a PR-F2-5) · **antes** do PR-F7-1 · a folha importa data, dinheiro, escopo e auditoria da plataforma.
- F5 (P6) · **antes** do PR-F7-2 · se a F7 vier primeiro, a P6 perde os dois itens da folha e o PR-F7-2 cria a porta pública na contabilidade.
- F3 do DP · **depois** do PR-F7-2 (F-PBF7-3).
- F6, onda 6 · **depois** do PR-F7-4 · a onda cria satélite de model já renomeado.

## 11. Ficha por PR

| Campo | PR-F7-1 | PR-F7-2 | PR-F7-3 | PR-F7-4 | PR-F7-5 |
|---|---|---|---|---|---|
| Branch | `dev/pnb-f7-1-port` | `dev/pnb-f7-2-move` | `dev/pnb-f7-3-tables` | `dev/pnb-f7-4-names` | `dev/pnb-f7-5-readers` |
| Destino | main | main | main | main | main |
| Sobreposição | nenhum PR da folha aberto | idem | conferir na abertura | nenhum PR da folha aberto | conferir na abertura |
| Dependências | motor em `main`; F2 | PR-F7-1; F5 (P6) | PR-F7-2 | PR-F7-3 | PR-F7-1 |
| Tamanho | ~15 arq., 700 lin. | ~40 arq., 150 lin. fora de renome: mecânico | ~12 arq., 250 lin. | ~100 arq.: renome por script, sem lógica | ~10 arq., 250 lin. |
| Aprovação | revisor | revisor | revisor | revisor (`schema.prisma`: `lote: sim`) | revisor |
| Depois de pronto | nada muda para quem usa | idem | idem | idem | idem |
| Se der errado | `git revert` | `git revert` | `git revert` | `git revert`; não há migration | `git revert` |

## 12. Write-set

`server/src/features/dp/**` · `server/src/controllers/dp*.ts` · `server/src/features/platform/paises/br/legalParameters/**` ·
`server/src/features/accounting/paises/br/{public,legalParameters,adapters}/**`. **Choke points (PAR-001):** `server/src/lib/factory.ts`,
`server/prisma/schema.prisma`, `server/.dependency-cruiser.cjs`, `server/.dependency-cruiser-known-violations.json`.
