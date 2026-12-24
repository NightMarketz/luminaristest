# BE-INCR-PAIS-NA-BORDA-F6 — colunas brasileiras saem dos cadastros mistos (método, ondas e 1ª onda)

- **Data:** 23/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F6** (`docs/adr/ADR-PAIS-NA-BORDA.md` §5) · **Prazo:** 31/12/2026 (dono, 23/12;
  era 04/2027 a 09/2027). Dia de cada PR: calendário na nota do nó.
- **Autorização:** ADR Accepted em 24/11 (§5, F6) e dono, chat, 23/12/2026: *"Vamos brifar todos os que estão faltando do país na
  borda"*. Autorizou o **BRIEF**. **Código:** dono, chat, 23/12/2026, *"Executa as seis"*
  (forks do §7 ratificados no mesmo dia). Nas ondas 2 a 6, vale quando o BRIEF da onda nascer sem fork; com fork, volta ao dono.
- **Alcance deste documento:** o ADR pede "um model por BRIEF". Este traz o **método comum**, a **divisão em ondas** e a **onda 1 completa**
  (`CompanyFiscalProfile`). As ondas 2 a 6 ganham o BRIEF próprio antes do código, com as colunas medidas na hora.
- **Base medida:** `origin/main` `b8b776199`. Graus: **V** verificado no `schema.prisma` · **I** inferido · **L** localizado por busca.

```
RESUMO PARA O DONO
O QUE MUDA:     cadastros como o perfil fiscal da empresa se dividem em dois: a parte que toda empresa do mundo tem
                e uma ficha anexa só com os campos do Brasil.
POR QUÊ:        1. hoje, empresa de outro país teria dezenas de campos de ECF, MEI e Simples vazios na ficha;
                2. cada regra brasileira nova cria coluna numa tabela que deveria servir a todos;
                3. a mistura acaba em 31/12/2026, antes do primeiro cliente: depois dele, cada
                   coluna movida seria dado de cliente.
VALE PARA:      27 tabelas. Valores, cálculos, arquivos e telas continuam iguais.
COMO FICA:      antes:  perfil da empresa [52 campos, 35 do Brasil]
                depois: perfil da empresa [17 campos] ── ficha Brasil [35 campos]
CUSTO E RISCO:  3 PRs por onda, 6 ondas. É a fatia mais arriscada: mexe em dado gravado. Por isso cada onda copia,
                confere que as duas cópias batem e só então apaga a antiga.
VOCÊ DECIDIU:   1. seis ondas agrupadas, em vez de 27 meses → sim;
                2. quatro tabelas que só existem no Brasil mudam inteiras → sim;
                3. as 35 contas do perfil fiscal viram lista, não colunas → sim;
                4. a tela grava as duas partes numa chamada só → sim.
```

## Contexto

Nó [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md). Regra R4 do ADR: dado do país vive em satélite 1:1 `Br<Model>`, um por model, com FK em cascata.
O molde já está na `main`: `BrProductFiscalProfile`, com `GET`/`PUT …/:productRef/br` (V, `routes/accounting.ts:475-476`).

## 1. Fatos medidos

1. **27 models mistos** confirmados (V). A "um por mês" eles levariam 27 meses, e a janela de 24/11 tinha **6** (abril a setembro de 2027). A de
   23/12 termina em 31/12/2026.
2. `CompanyFiscalProfile`: 52 colunas, **17 do centro e 35 brasileiras** (V, lista no §4). Repositório com 24 importadores (V).
3. `FiscalProfile`: 86 colunas, das quais **35 são `*AccountId`**: papel contábil → conta (V). Repositório com 25 importadores (V).
4. Acesso ao Prisma quase sempre em 1 ou 2 arquivos, o repositório (V): trocar a leitura é local.
5. Quatro models só existem no Brasil: `InterestOnEquityCalculation`, `InterestOnEquityAllocation` (JCP), `PscCredential` (assinatura em
   nuvem da ICP-Brasil) e `SalaoParceriaContrato` (salão-parceiro) (I, pelo nome e pelas colunas).
6. SQLite não desfaz migration pela metade, e o teste de migration (`smoke-migration-gate.mjs`, checagem **S6**) reprova por desenho
   qualquer coluna antiga que mude ou suma (V). Já houve smoke próprio para isso: `smoke-gate-incr-counterparty-notnull.mjs` e
   `smoke-gate-w2b-bigint-cents.mjs` (V).
7. **Não há banco de produção** em 23/12 (V: gate [[M2]] `human-open`, runbook em branco; `deploy/instances/` só tem `_exemplo`).
8. Tabela nova pede 5 guardas: reset do escopo, expurgo, `resetDb`, snapshot do reset e troca do `unitId` (V, molde `BrProductFiscalProfile`).

## 2. Checklist

### Método, igual em toda onda (3 PRs)
1. **Expandir (E):** cria o satélite, com prólogo defensivo; copia os dados na migration; o serviço grava nos dois lugares, na mesma
   transação; as 5 guardas do fato 8.
2. **Trocar (T):** a leitura passa para o satélite. Um comando `npm run br:diff -- <Model>` conta as linhas em que as duas cópias diferem.
3. **Contrair (C):** apaga as colunas antigas, com smoke próprio da onda. Só abre com o comando do item 2 dando **0** em
   todo banco que existir: hoje, o `dev.db` e o banco do smoke; o de produção também, se o [[M2]] acontecer antes.
   **Se a migration recriar a tabela do centro, `PRAGMA foreign_keys=OFF` vem antes do `BEGIN`** (ensaio de 24/12): dentro da transação ele é
   ignorado, e a cascata apaga os satélites sem erro. Forma pronta: [BRIEF da W2](BE-INCR-PAIS-NA-BORDA-F6-W2-brief.md) §4.
   **Se nenhuma coluna tiver chave estrangeira nem índice, use `DROP COLUMN` dentro de um `BEGIN … COMMIT`**: solto e interrompido no meio, não dá
   para refazer. O mesmo vale para `ADD COLUMN` no PR E. Forma pronta: [BRIEF da W3](BE-INCR-PAIS-NA-BORDA-F6-W3-brief.md) §4.
4. Model com CPF ou CNPJ como identificador de pessoa: no centro vira `taxId` + `taxIdType` (F-PB-5), e não satélite.
5. Rota do país em `/accounting/…/br`, com a mesma policy do recurso do centro (F-PBA-4 a).

### Onda 1 — `CompanyFiscalProfile` (26 a 30/12)
6. `BrCompanyFiscalProfile` (`br_company_fiscal_profiles`), 35 colunas, `companyFiscalProfileId @unique`, FK em cascata.
7. Repositório, serviço e DTO `.strict()` em `accounting/paises/br/`; controller `brCompanyFiscalProfileController.ts` no lugar comum (F-PBA-3 a).
8. `GET` e `PUT /accounting/company-fiscal-profile/:ano/br` (forma da gravação no F-PBF6-4).
9. Regra que cruza as duas partes (por exemplo, regime Simples × `simplesRegimeApuracao`; `inativa` × campos da ECF) roda no serviço da
   borda, dentro da mesma transação. Nenhuma fica só na tela.
10. `copiar-de/:anoAnterior` copia as duas partes; `ecf-transmitida` grava `ecfRecibo` no satélite.
11. `eventType` da auditoria não muda no PR E; o satélite ganha o próprio evento, no catálogo da borda (F2).
12. `CompanyFiscalProfileService` sai do `LEGADO_BR`: a parte brasileira vai para o serviço da borda.

## Critérios de aceite (DoR)

1. **Dado** um banco com perfis de todos os regimes gravados antes da onda, **quando** a migration E roda, **então** cada perfil tem exatamente um satélite e as 35 colunas batem valor a valor — *Verificação:* integration (smoke próprio, banco com dado gerado pelo Prisma)
2. **Dado** a migration interrompida no meio, **quando** roda de novo, **então** termina sem erro, sem satélite duplicado e sem linha perdida — *Verificação:* integration (smoke com aborto plantado)
3. **Dado** uma falha ao gravar o satélite, **quando** o `PUT` salva o perfil, **então** nenhuma das duas partes muda e a auditoria não recebe evento — *Verificação:* integration (`--runInBand`)
4. **Dado** dois `PUT` ao mesmo tempo no mesmo ano, **quando** ambos terminam, **então** existe um satélite só, e as duas partes vêm da mesma gravação — *Verificação:* integration
5. **Dado** um usuário sem permissão de escrita, **quando** chama `PUT …/:ano/br`, **então** 403 igual ao do recurso do centro; e com `ano` sem perfil, 404 — *Verificação:* integration
6. **Dado** os goldens de ECF, ECD, PGDAS e Reinf, **quando** rodam depois do PR T, **então** batem byte a byte sem regravar — *Verificação:* integration (CI)
7. **Dado** uma linha adulterada à mão numa das cópias, **quando** `br:diff` roda, **então** devolve 1 com o id da linha e sai com código 1 — *Verificação:* integration
- [ ] Excluir o perfil apaga o satélite junto, no soft-delete, no reset do escopo e no expurgo — *Verificação:* integration
- [ ] **Não funcional:** divergência entre as cópias = 0 linhas em todo banco que existir (fato 7) antes de abrir o PR C, medida por `br:diff` — *Verificação:* runbook (uma saída por banco, colada no PR)

## Fora de escopo

- Ondas 2 a 6 em detalhe (BRIEF próprio de cada uma).
- Tela: `FE-INCR` próprio. Se o F-PBF6-4 for (a), a tela atual continua funcionando sem mudança.
- Renomear campo brasileiro (F-PBA-2 a) ou criar perfil de outro país.
- Unificar `CompanyFiscalProfile` (por ano) com `FiscalProfile` (por unidade).

## 4. Contratos (esboço)

```prisma
model BrCompanyFiscalProfile {
  id                     String @id @default(cuid())
  companyFiscalProfileId String @unique
  companyFiscalProfile   CompanyFiscalProfile @relation(fields: [companyFiscalProfileId], references: [id], onDelete: Cascade)
  // 35 colunas, mesmos nomes, tipos e defaults:
  // grandePorte aporteInvestidorAnjo livroCaixaSemEscrituracao distribuicaoAcimaBase ecdIndNire ecdNire ecdNumOrd ecdNatLivr
  // ecfIndAliqCsll ecfIndRecReceita ecfRecibo formaApuracaoIrpjCsll formaApuracaoTravadaEm lucroRealObrigatorio
  // lc224AcrescimoSuspenso lc224LiminarReferencia prestadoraExclusivaServicos declaraNaoProfissaoRegulamentada ibsCbsOpcaoS1
  // ibsCbsOpcaoS2 meiContribuinteIcms meiContribuinteIss meiTransportadorCargas meiOcupacoes simplesRegimeApuracao
  // simplesExclusaoEfeitosEm simplesCaixaPrazoCartaoDebitoDias simplesCaixaPrazoCartaoCreditoDias jcpBaseContas reinfClassTrib
  // sociedadeEmpresaria alvaraSanitarioValidoAte alvaraSourceDocumentId declaraLocacaoImovelProprio declaraCessaoMaoDeObraMedica
  createdById String?  updatedById String?  createdAt DateTime @default(now())  updatedAt DateTime @updatedAt
  @@map("br_company_fiscal_profiles")
}
```

Ficam no centro (17): `id userId anoCalendario regime inativa declarante contadorContactId representanteLegalSignerId regimeTravadoEm
inicioAtividadeEm encerramentoAtividadeEm receitaTotalAnoAnteriorCents` e as 5 de autoria e data. **Os valores** de `regime` são brasileiros; a coluna,
não: a lista de valores válidos vem da borda, pelo molde do F-F3-1 (a).

| Borda | Resposta |
|---|---|
| Dado antigo | perfil sem satélite só existe entre a criação da tabela e o fim da cópia; a leitura do PR T trata ausência como erro 500 com código, e não como "tudo vazio" |
| Repetição | `PUT` igual duas vezes → um satélite, uma linha de auditoria por chamada, como hoje |
| Concorrência | `@unique` no pai e gravação na mesma `tx`; o último a gravar vence nas duas partes |
| Uso errado | campo do Brasil no corpo do centro → 400 do `.strict()` (se F-PBF6-4 b); `ano` inexistente → 404 |
| Quem pode | mesma policy do recurso do centro |
| Contagem | `br:diff` conta linhas, não campos; 0 libera o PR C |
| Efeito ao lado | reset, expurgo e troca de unidade cobrem o satélite (fato 8) |
| Formato gravado | mesmos nomes de coluna; exportação de dados do cliente continua com os mesmos campos |

## 5. Ondas e fases

| Onda | E · T · C (dezembro) | BRIEF até | Models | Observação |
|---|---|---|---|---|
| W1 | 26 · 29 · 30 | pronto | `CompanyFiscalProfile` | este BRIEF |
| W2 | 27 · 29 · 30 | [pronto](BE-INCR-PAIS-NA-BORDA-F6-W2-brief.md) | `FiscalProfile` | contas por papel (F-PBF6-3); endereço e razão social ficam no centro; 6 PRs |
| W3 | 28 · 29 · 30 | [pronto](BE-INCR-PAIS-NA-BORDA-F6-W3-brief.md) | `WithholdingProfile`, `ProductFiscalProfile`, `ServiceFiscalProfile` | o satélite do produto já existe e recebe as colunas; 5 PRs, com a mudança de pasta em 25/12 |
| W4 | 29 · 30 · 31 | 26/12 | `FiscalDocument`, `ReceitaFiscalLinha`, `BankSettlementItem` | maior volume de linhas |
| W5 | 29 · 30 · 31 | 26/12 | `CompanySigner`, `AccountingContact`, `AccountantAssignment`, `AccountingReview`, `AccountingDeliveryLog`, `AccountingDataExchangeJob`, `FiscalCertificate`, `ProfitDistributionEvent`, `DepreciationRate`, `FixedAsset` | 10 models, 1 a 4 colunas cada |
| W6 | 30 · 30 · 31 | 29/12 | `DpTrabalhador`, `DpDependente`, `DpSindicato`, `DpCargo`, `DpOutraRemuneracao` | depois da F7 |
| — | com a F5 | — | os 4 do fato 5 | mudam inteiros, sem satélite (F-PBF6-2) |

Total: 23 em ondas e 4 inteiros. Cada PR (E, T e C) fecha com handoff. A revisão do E prova os critérios 1 a 5; a do T, o 6 e o 7; a do C, a saída do `br:diff`.
Entre T e C passa pelo menos uma run verde do CI na `main` com o T dentro; com produção no ar, também um deploy.
E e C mexem em `schema.prisma`: entram um por vez, 12 ao todo, mais o PR-F7-4.

## 6. Escolhas tomadas (rotina)

- Três PRs por onda, e não um: com a cópia e a remoção no mesmo PR, não sobra ponto de volta depois que o dado some.
- A condição "0 no banco de produção" virou "0 em todo banco que existir" (23/12), porque o prazo novo cai antes do primeiro deploy (fato 7).
  Se o M2 acontecer antes de um PR C, a condição de produção vale inteira e esse PR C espera.
- Nomes de coluna iguais no satélite: a exportação e os memoriais leem por nome.
- Fork de produto: nenhum. O F-PBF6-4 é de contrato técnico; a `consulta-odoo` não se aplica.

## 7. Forks — RATIFICADOS em 23/12/2026 (todos em (a))

Dono, chat, 23/12/2026: *"Ratificar os 14"*, em resposta à lista dos 14 forks com a recomendação de cada um. Vale o caminho **(a)** em todos;
os outros ficam como registro.

- **F-PBF6-1 — ritmo.** (a) 6 ondas agrupadas por assunto, uma por mês; (b) um model por mês, como está no ADR, terminando em junho de
  2029; (c) um model por mês só nos 6 maiores, e o resto fica no centro. **Recomendo (a):** é a única que cumpre o prazo já
  ratificado; os models da W5 têm de 1 a 4 colunas brasileiras. Muda a letra do ADR §5 (emenda de 23/12).
  **O ritmo mudou no mesmo dia** (dono, chat, 23/12: *"muda as datas, quero tudo para antes do fim do ano"*): as 6 ondas ficam, uma por mês não.
- **F-PBF6-2 — tabelas que só existem no Brasil** (JCP ×2, PSC, salão-parceiro). (a) o código muda inteiro para a borda, junto da F5, sem
  satélite; (b) satélite, como os outros. **Recomendo (a):** sem as colunas brasileiras, sobraria uma tabela só com id e data.
- **F-PBF6-3 — as 35 contas do `FiscalProfile`.** (a) tabela `papel → conta` (uma linha por papel, com a lista de papéis vinda da borda);
  (b) 35 colunas no `BrFiscalProfile`. **Recomendo (a):** imposto novo vira linha, e não migration; IBS e CBS já custaram 4 colunas.
  Contra: perde a checagem de tipo por coluna, e o PR T toca os 25 importadores. Decide a W2, não a W1.
- **F-PBF6-4 — gravar centro e satélite.** (a) o `PUT` atual continua aceitando os 52 campos e o serviço reparte, na mesma transação;
  `…/br` nasce ao lado; (b) dois `PUT` separados, e a tela muda junto. **Recomendo (a):** com dois `PUT`, uma falha no meio deixa regime
  novo com ficha velha, e o ECF sairia errado em silêncio. O `PUT` antigo perde os campos do Brasil só quando a tela migrar.

## 8. Pendente de validação externa e insumos ausentes

- Nenhuma regra fiscal muda. Insumo ausente: confirmar por leitura, no BRIEF de cada onda, a lista de colunas da W2 à W6 (aqui ela é por nome).
- `FiscalCertificate` ficou na W5: certificado digital existe em outros países; só a cadeia ICP-Brasil é daqui (I).

## 9. Achados fora de escopo

Nenhum novo. `L-20261124-035405-9b71` (coluna `nfseEmissao` prevista no centro por BRIEF antigo) segue com o dono e afeta a W2.

## 10. Dependências de merge

- F5 (M6) · **antes** do PR T da W1 · quem lê o satélite já tem de estar na borda, ou a `P1` reprova.
- F2 (PR-F2-4) · **antes** do PR E da W1 · o evento do satélite nasce no catálogo da borda.
- F7 · **antes** da W6 · os models da folha mudam de dono de código primeiro.
- [[CICLO-FISCAL]] · **antes** ou **depois**, nunca no meio de uma onda · os dois mexem em `schema.prisma` e no perfil da empresa.

## 11. Ficha por PR (onda 1)

| Campo | W1-E | W1-T | W1-C |
|---|---|---|---|
| Branch | `dev/pnb-f6-w1-expand` | `dev/pnb-f6-w1-switch` | `dev/pnb-f6-w1-contract` |
| Destino | main | main | main |
| Sobreposição | outro PR com `schema.prisma`: um por vez | conferir na abertura | idem W1-E |
| Dependências | PR-F2-4 e F5 (P5) | W1-E na `main` e M6 da F5 | W1-T na `main`, CI verde, e `br:diff` = 0 nos bancos do fato 7 |
| Tamanho | ~15 arq., 750 lin. | ~25 arq., 400 lin.: 24 importadores do repositório | ~10 arq., 350 lin. |
| Aprovação | revisor (`schema.prisma`: `lote: sim`) | revisor | revisor (`lote: sim`) |
| Depois de pronto | conferir a cópia no `dev.db` | rodar `br:diff` no `dev.db` e no banco do smoke | colunas antigas somem |
| Se der errado | `git revert`; a tabela nova fica órfã, sem perda | `git revert`; as duas cópias existem | **o revert não traz o dado**: restaurar as colunas a partir do satélite, por migration nova (roteiro no PR) |

## 12. Write-set

`server/src/features/accounting/{services,repositories,dtos,models,paises/br}/**` · `server/src/controllers/brCompanyFiscalProfileController.ts` ·
`server/scripts/smoke-gate-*.mjs` · `server/prisma/migrations/**`. **Choke points (PAR-001):** `server/prisma/schema.prisma`,
`server/src/lib/factory.ts`, `server/src/routes/accounting.ts`, `server/src/routes/docs/**`, `server/.dependency-cruiser.cjs`,
`server/src/features/accounting/dtos/__tests__/__dto-shapes__.json`.
