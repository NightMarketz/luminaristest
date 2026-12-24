# BE-INCR-PAIS-NA-BORDA-F5 — o fiscal brasileiro sai do centro da contabilidade

- **Data:** 23/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F5** (`docs/adr/ADR-PAIS-NA-BORDA.md` §5) · **Prazo:** 28/12/2026 (dono, 23/12;
  era 31/03/2027). Dia de cada PR: calendário na nota do nó.
- **Autorização:** ADR Accepted em 24/11 (§5, F5) e dono, chat, 23/12/2026: *"Vamos brifar todos os que estão faltando do país na
  borda"*. Autorizou o **BRIEF**. **Código:** dono, chat, 23/12/2026, *"Executa as seis"*
  (forks do §7 ratificados no mesmo dia).
- **Base medida:** `origin/main` `b8b776199`. Graus: **V** verificado por script no grafo de imports · **I** inferido · **L** localizado por busca.

```
RESUMO PARA O DONO
O QUE MUDA:     Simples, ECF, PIS/COFINS, ISS, notas fiscais e Reinf mudam de pasta: saem do miolo da contabilidade
                e vão para a pasta do Brasil. O cálculo não muda uma linha.
POR QUÊ:        1. metade do código da contabilidade é regra brasileira misturada com o que vale em qualquer país;
                2. a lista de exceções que tolera essa mistura tem de zerar até 31/12/2026;
                3. enquanto a mistura existir, código brasileiro novo continua nascendo no lugar errado.
VALE PARA:      209 arquivos (39 mil linhas) do servidor. Tabelas do banco, telas e rotas ficam como estão.
COMO FICA:      antes:  contabilidade [razão + Simples + ECF + notas + ...]
                depois: contabilidade [razão] ◄── Brasil [Simples, ECF, notas, ...]
CUSTO E RISCO:  13 PRs: 6 preparam, 6 mudam de pasta, 1 trata o plano de contas. O risco é atrapalhar quem
                estiver mexendo no fiscal ao mesmo tempo; cada mudança de pasta entra com a fila curta.
VOCÊ DECIDIU:   1. mudar de pasta em 6 PRs grandes e mecânicos → sim;
                2. tirar também o plano de contas padrão do miolo → sim, no fim da F5.
```

## Contexto

Nó [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md). Continua a F1, que moveu o LALUR pela mesma técnica. O schema não muda: os models Prisma
brasileiros (`Simples*`, `Nfce*`, `ReinfBatch`, `MitExport`, `IssBeneficioMunicipal`) mantêm nome e tabela; só o código muda de pasta.

## 1. Fatos medidos

1. `features/accounting` tem 477 arquivos de produção fora de `paises/` (82.592 linhas) e 35 em `paises/br` (V). São brasileiros 245;
   sem os perfis e models mistos, que são da F6, ficam **209 arquivos e 39.421 linhas** (V).
2. **A ordem existe e não tem ciclo** (V). Como o `LEGADO_BR` só encolhe (R7), quem importa muda antes de quem é importado. Dá 10 rodadas:

| PR | Rodadas | Arquivos | Linhas | Testes vizinhos | Importadores | O que sai do `LEGADO_BR` |
|---|---|---|---|---|---|---|
| M1 | 1 | 57 | 10.829 | 39 | 81 | `FiscalDocumentLifecycle`, `IbsCbsAssessment`, `SpedEcfRealGeneration`, `TaxAssessmentPeriodos`, `TaxSimulation` |
| M2 | 2 | 40 | 9.846 | 35 | 112 | `FiscalDocumentEmission`, `InterestOnEquity`, `PisCofinsAssessment`, `SimplesApuracao`, `taxAssessmentMemoExport` |
| M3 | 3 | 34 | 5.874 | 34 | 116 | `TaxAssessmentService`, `taxAssessmentEcfLinhas` |
| M4 | 4 | 31 | 4.470 | 27 | 108 | `TaxAssessmentDto`, `issCompetencia` |
| M5 | 5 | 24 | 2.257 | 17 | 98 | — |
| M6 | 6 a 10 | 23 | 6.145 | até 61 | até 297 somados | `adapters/dfe/`, `taxAssessmentCalcAnual`, `taxAssessmentCalc` |

3. Depois da M6 o `LEGADO_BR` fica só com `CompanyFiscalProfileService` e `FiscalProfileService`, que são as duas primeiras ondas da F6 (V).
4. **45 dos 209 arquivos estão presos** por 34 consumidores que não se movem na F5 (V). Os dois serviços do item 3 já estão no
   `LEGADO_BR`, e 3 são de `lib/` (`ibsCbsApuracao`, `nfeCost`, `mit`), que a `X1` e a `F1` deixam ler `paises/<cc>/models/`. Sobram
   **29 que precisam de preparo antes**.
5. O teto de 15 arquivos é impossível em vários casos: a rodada 10 move **um** arquivo (`ibsCbsTabelas`) e já toca 21 (V).
6. **Gates presos ao caminho** (V, `scripts/classe-risco.mjs`): `accounting/adapters/dfe/**` está na lista dura (lote do dono). Movida para
   `paises/br/adapters/dfe/`, a pasta continua vermelha, mas **sai do lote em silêncio**.
7. 49 arquivos do `my-app` importam `types/contracts/(accounting|dp)`; DTO movido muda o caminho do contrato gerado (V).
8. Plano de contas padrão (`accounting/fixtures/ChartOfAccountsFixture.ts` e 3 JSON): dado brasileiro com ~26 importadores no centro (V). A
   porta dele era o F-PBF1-7, **retirado**: nenhuma fatia o cobre hoje. `L-20261127-122628-dabb`.

## 2. Checklist

### Preparação — 6 PRs de porta (P1 a P6), até 15 arquivos cada
1. **P1, aritmética no lugar errado:** `divHalfUp` (de `retencaoParams`) e `brl` (de `presumidoTeto`) sobem para `platform/models/money`;
   não é porta, é conceito universal preso em arquivo fiscal. Solta `InventoryService`, `revenueSplit` e `CollectionCharge.model`.
2. **P2, exportação de dados (2):** `DataExchangeExportService` (prende 9 arquivos) recebe um registro de geradores, um por tipo de
   arquivo; `DocumentAttachmentService`.
3. **P3, pagar, receber e liquidar (6):** `PayableService`, `PayableRepository` e contrato, `PayableDto`, `BankSettlementService` e
   `ReceivableService` pedem a retenção e o split por porta.
4. **P4, vendas (4):** `SaleFiscalGuardService`, `SaleReversalBridge`, `SaleSettlementBridge` e `SaleReturnGuard`.
5. **P5, cadastros (11):** `PartnerService`, `AccountingReviewService`, `CompanySignerDto`, `CounterpartyDto`, `CompanyFiscalProfileDto`,
   `WithholdingProfile*` (4) e `ServiceFiscalProfile*` (2). DTO não recebe porta: aceita texto com formato, e o serviço confere pela porta
   com 400 tipado (molde do F-F3-1 a).
6. **P6, outros módulos (3):** `dp/parametrosFolha` e `dp/encargos` (fecha `L-20261124-035406-20f4`) e `onboarding/SystemProvisioningService`.
7. Cada porta: contrato em `accounting/ports/`, adaptador em `accounting/paises/br/adapters/`, ligação só em `lib/factory.ts`.

### Mudança de pasta — 6 PRs mecânicos (M1 a M6)
8. `git mv` para `accounting/paises/br/<camada>/`, com testes e fixtures ao lado, **sem renomear nada** (F-PBA-2 a).
9. Todos os importadores mudam no mesmo PR; reexportação no caminho antigo é proibida (seria o centro importando a borda: `P1`).
   O known-violations guarda o caminho de quem importa, então arquivo movido levaria violação antiga como se fosse nova (95 entradas tocam os
   arquivos da F5, V). Model, dto e serviço movido que lê `legalParameters/models/legalParameter` (40) troca para a porta pública, e a entrada
   some. As outras 55 (27 são de `LegalParameterService`) só têm o caminho reescrito no mesmo PR: a contagem cai ou fica igual, nunca sobe.
10. `LEGADO_BR` perde as entradas da tabela no mesmo PR. Entrada nova reprova o PR.
11. `classe-risco.mjs`: `accounting/**/adapters/dfe/**` na lista dura no PR que mover o primeiro arquivo da pasta (M1), com teste.
12. Contratos do front regenerados e imports do `my-app` ajustados no mesmo PR; `openapi.json` sem diferença.
13. `IssBeneficioMunicipal`, `ReinfBatch` e `MitExport` movem com serviço, repositório e DTO; `schema.prisma` não é tocado.

### Plano de contas — 1 PR (C1, se o F-PBF5-2 for a)
14. Porta `DefaultChartOfAccountsPort`; o fixture vai para `paises/br/domain/`; saem `M2_DECLARED_STEP` e a entrada `fixtures/` da
    `LEDGER_CORE_ALLOWED`. Trata junto `L-20261125-221028-9f39` (`public/chartOfAccounts.ts` reexporta `codigoPosL8`).

## Critérios de aceite (DoR)

1. **Dado** um PR M*n*, **quando** os dois passos da prova do §4 rodam, **então** acha 0 linhas diferentes e nenhum arquivo criado ou apagado fora dos gerados — *Verificação:* unit (saída do script colada no PR; comando no §4)
2. **Dado** os goldens de ECF, SPED, PGDAS, Reinf, NF-e e DPS, **quando** a suíte roda depois da mudança, **então** todos batem byte a byte e nenhum golden foi regravado no PR — *Verificação:* integration (CI) e `git diff --stat` sem arquivo de golden alterado, só renomeado
3. **Dado** o centro importando um arquivo já movido, **quando** `npm run check:arch` roda, **então** reprova pela `P1` — *Verificação:* unit (guarda existente)
4. **Dado** um PR que toca `accounting/paises/br/adapters/dfe/**`, **quando** `classe-risco.mjs` classifica, **então** responde `lote: sim` — *Verificação:* node --test
5. **Dado** um adaptador de porta que falha dentro da transação do pagamento, **quando** `PayableService` grava, **então** nada fica gravado — *Verificação:* integration (`--runInBand`, um caso por porta que escreve)
- [ ] O `LEGADO_BR` só perde entradas em cada PR e termina a M6 com 2 — *Verificação:* unit (contagem no teste das regras)
- [ ] Toda rota responde o mesmo caminho e formato (`server/public/openapi.json` sem diferença) — *Verificação:* unit
- [ ] **Não funcional:** ao fim da F5, arquivos brasileiros no centro da contabilidade ≤ 36 (os 245 menos os 209), medido pelo mesmo script — *Verificação:* unit

## Fora de escopo

- Perfis fiscais e models mistos: `CompanyFiscalProfile`, `FiscalProfile`, `WithholdingProfile` e os demais (F6).
- `lib/**` fiscal (F8), código de folha (F7), renome de identificador brasileiro (F-PBA-2 a).
- Corrigir qualquer defeito achado no caminho: vai à caixa. PR de mudança de pasta não corrige.

## 4. Contratos (esboço)

```ts
// accounting/ports/ExportGeneratorRegistry.ts (P2) — as outras portas seguem o molde de ports/LedgerPorts.ts
export interface ExportGenerator { kind: string; generate(scope: AccountingScope, input: unknown): Promise<ExportFile> }
export interface ExportGeneratorRegistry { get(kind: string): ExportGenerator | undefined }
```

Prova do critério 1, por PR (a lista de renomes é do próprio `git`):

```bash
# 1) arquivo movido ou importador: linha mudada que não é de import. Tem de dar 0
git diff -M90% --diff-filter=RM -U0 origin/main...HEAD -- server/src my-app | grep -E '^[+-][^+-]' | grep -vE "from '|import\(|jest\.mock\(|require\(" | wc -l
# 2) arquivo criado ou apagado: renome que mudou demais escapa do passo 1. Tem de sair vazio (gerado: conferir pelo regen)
git diff -M90% --diff-filter=AD --name-only origin/main...HEAD -- server/src my-app
```

Testado em 23/12 contra os renomes da F1: #1670, #1679 e #1694 dão 0 no passo 1 (só renomes) e 2, 1 e 1 arquivos no passo 2. Sem o passo 2,
esses arquivos passariam sem ninguém ler.

| Borda | Resposta |
|---|---|
| Dado antigo | nenhum dado muda; tabela e coluna com o mesmo nome |
| Repetição | rodar o script de mudança de novo não faz nada |
| Concorrência | PR aberto que edita arquivo movido: o `git` segue o renome; **arquivo novo** criado no caminho antigo não segue, e a `P1` ou o revisor pega |
| Uso errado | gerador de exportação desconhecido → o mesmo 400 de hoje |
| Quem pode | policies iguais; mudam só de pasta |
| Contagem e limite | teto de 15 arquivos e 800 linhas excedido por escolha do dono (F-PBF5-1) |
| Efeito ao lado | contrato gerado e snapshot de shape ganham o prefixo `paises/br/` |
| Formato gravado | nenhum; `eventType` da auditoria não muda |

## 5. Fases

| Fase | PRs | O que a revisão prova | Fecha com handoff |
|---|---|---|---|
| Preparação | P1 a P6 | cada porta tem teste do adaptador e a transação do chamador é a mesma | a cada PR |
| Mudança | M1 a M6, nesta ordem | critério 1 com 0 linhas; `LEGADO_BR` menor | a cada PR |
| Plano de contas | C1 | núcleo do razão sem importar dado do Brasil | encerra a F5 |

A fatia pode parar depois de qualquer PR M com a `main` verde e a lista de exceções menor; mas a troca de leitura da F6 e a F8 esperam a M6,
e parar antes dela estoura o 31/12.

## 6. Escolhas tomadas (rotina)

- PR por **rodada**, e não por assunto (Simples, ECF, NF-e): por assunto, o centro ainda não movido importaria arquivo já movido, e isso
  exigiria entrada nova no `LEGADO_BR`, que a R7 proíbe sem emenda.
- Um PR M só abre quando nenhum PR aberto edita arquivo da rodada (`gh pr list` cruzado com a lista). [[CICLO-FISCAL]],
  [[NFSE-PAULISTANA]] e a emissão de NF-e/NFC-e têm prioridade: a mudança de pasta espera.
- Fork de produto: nenhum, por isso a `consulta-odoo` não se aplica.

## 7. Forks — RATIFICADOS em 23/12/2026 (todos em (a))

Dono, chat, 23/12/2026: *"Ratificar os 14"*, em resposta à lista dos 14 forks com a recomendação de cada um. Vale o caminho **(a)** em todos;
os outros ficam como registro.

- **F-PBF5-1 — tamanho dos PRs de mudança.** (a) 6 PRs, um por linha da tabela, acima do teto, com a prova do critério 1; (b) dividir cada
  rodada até caber perto de 15 arquivos, o que dá 30 ou mais PRs e ainda estoura em parte deles (fato 5). Você já decidiu dos dois
  jeitos: PR único na F3 (F-F3-12 b) e dividido na F1 (F-PBF1-11 b). **Recomendo (a):** aqui não há lógica para ler, a prova é por
  script, e 30 PRs manteriam o fiscal parado por meses.
- **F-PBF5-2 — plano de contas padrão, sem fatia.** (a) entra como último PR da F5; (b) fica no centro até existir um segundo país, com
  a exceção `M2_DECLARED_STEP` mantida depois do fim da convivência (31/12/2026). **Recomendo (a):** o prazo ratificado é a lista de exceções vazia.

## 8. Pendente de validação externa e insumos ausentes

Nada fiscal muda, então não há validação externa. Insumo ausente: a contagem por rodada vale para `b8b776199`; cada PR M mede de novo antes de abrir.

## 9. Achados fora de escopo

Nenhum novo. Já na caixa: `L-20261127-122628-dabb`, `L-20261125-221028-9f39`, `L-20261124-035406-20f4`, `L-20261124-035405-9b71` (com o dono).

## 10. Dependências de merge

- F2 (PR-F2-1 e PR-F2-4) · **antes** de P1 · sem `platform/money` e catálogo por domínio, P1 não tem destino e cada serviço volta ao arquivo central.
- F8 (PR-F8-1) · **antes** de M1 · põe a porta da tabela legal na lista da `L6`; sem isso, os models movidos reprovam.
- P1 a P6 · **antes** de M1 · os arquivos presos pelos 29 consumidores reprovariam na `P1`.
- [[CICLO-FISCAL]] PR-1 em diante · **antes** da rodada que move os arquivos dele · o que não entrar até 26/12 espera a M6 (28/12) e
  refaz o caminho dos arquivos.
- F6, PR T das ondas · **depois** da M6 · o satélite do perfil é lido pelos serviços já na borda. O PR E das ondas 1 e 2 pode vir antes: quem
  grava são os dois serviços que ficam no `LEGADO_BR` (fato 3), que já podem importar a borda.
- F8 (PR-F8-2 em diante) · **depois** da M6 · as libs movidas importam `ibsCbsParams`, `taxAssessmentCalc` e `pisCofins*`.

## 11. Ficha por PR

| Campo | P1 a P6 | M1 a M6 | C1 |
|---|---|---|---|
| Branch | `dev/pnb-f5-p<n>-<assunto>` | `dev/pnb-f5-m<n>-move` | `dev/pnb-f5-c1-chart` |
| Destino | main | main | main |
| Sobreposição | conferir na abertura | tem de ser "nenhuma" para abrir | conferir na abertura |
| Dependências | PR-F2-4 em `main` | o PR anterior da lista | M6 |
| Tamanho | ≤15 arq., ≤800 lin. | 140 a 190 arq. (M6 até ~250); ~3 linhas por importador; F-PBF5-1 | ~30 arq., 300 lin.: a porta só vale com todos os importadores |
| Aprovação | revisor | revisor (M1 a M6 com `adapters/dfe` também: `lote: sim`) | revisor |
| Depois de pronto | nada muda para quem usa | endereço novo dos arquivos | idem |
| Se der errado | `git revert` | `git revert`; nada gravado muda | `git revert` |

## 12. Write-set

`server/src/features/accounting/**` · `server/src/features/{dp,sales,packages,onboarding}/**` · `server/src/{controllers,routes,jobs,lib}/**` (imports) ·
`my-app/types/contracts/accounting/**` · `my-app/**` (imports de contrato) · `scripts/classe-risco{,.test}.mjs`. **Choke points (PAR-001):**
`server/src/lib/factory.ts`, `server/.dependency-cruiser.cjs`, `server/src/features/accounting/dtos/__tests__/__dto-shapes__.json`.
