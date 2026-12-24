# BE-INCR-PAIS-NA-BORDA-F6-W3 — retenção, produto e serviço: a parte brasileira de cada perfil vai para a ficha do Brasil

- **Data:** 24/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F6**, onda **W3** · **Prazo:** 30/12/2026. Dia de cada PR: §5.
- **Autorização:** dono, chat, 24/12/2026: *"Pode escrever o BRIEF da onda 3"* (este documento). **Código:** dono, chat, 23/12/2026, *"Executa as
  seis"*, que na onda 3 vale "quando o BRIEF da onda nascer sem fork". **Este nasceu sem fork** (§7): o `executa` vale com ele na `main`.
- **Método:** [`BE-INCR-PAIS-NA-BORDA-F6-brief.md`](BE-INCR-PAIS-NA-BORDA-F6-brief.md) §2, itens 1 a 5. Aqui só o que é próprio da W3.
- **Base medida:** `origin/main` `a2586e172`. Graus: **V** verificado · **E** verificado por ensaio (§3) · **I** inferido.

```
RESUMO PARA O DONO
O QUE MUDA:     três cadastros (retenção por fornecedor, fiscal do produto e fiscal do serviço) passam a guardar os
                códigos brasileiros numa ficha separada, só do Brasil.
POR QUÊ:        1. 29 dos 63 campos deles só existem no Brasil (NCM, CFOP, código de serviço, INSS, ISS);
                2. a ficha brasileira do produto já existe, com um campo só; hoje o resto está fora dela;
                3. depois do primeiro cliente, mover coluna seria mexer em dado de cliente.
VALE PARA:      os três cadastros. Telas, cálculos, notas emitidas e a trilha de auditoria ficam iguais.
COMO FICA:      antes:  retenção [23]   produto [21] ── ficha Brasil [só 1 código]   serviço [19]
                depois: retenção [13] ── ficha Brasil [10]
                        produto  [11] ── ficha Brasil [11]
                        serviço  [10] ── ficha Brasil [9]
CUSTO E RISCO:  5 PRs. O ponto de atenção é o último, que apaga as colunas antigas. Ensaiei numa cópia: se quebrar no
                meio, nada muda e dá para refazer, desde que escrito na forma do §4.
VOCÊ DECIDE:    nenhuma decisão.
```

## Contexto

A R4 do ADR manda a parte do país para um satélite 1:1 com FK em cascata. O molde é o `BrProductFiscalProfile`, que já está na `main` com uma coluna de
negócio (`cAtivSN`). Esta onda completa esse satélite e cria os outros dois. Nó: [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md).

## 1. Fatos medidos

1. **Colunas** (V, schema):

   | Model | Total | Centro | Brasil |
   |---|---|---|---|
   | `WithholdingProfile` | 23 | 13: `id userId unitId counterpartyId naturezaServico fonte vigenteDesde vigenteAte` + 5 | 10: `natRend irrf csrf inss inssTpServico inssCprb issRetido issCodMun issAliquotaBp issVencimentoDia` |
   | `ProductFiscalProfile` | 21 | 11: `id userId productRef uCom cEan xProd` + 5 | 10: `ncm cest origem cfopPadrao csosn cstIcms cstPis cstCofins ibsCbsCst ibsCbsClassTrib` |
   | `ServiceFiscalProfile` | 19 | 10: `id userId unitId serviceRef xDescServ` + 5 | 9: `cTribNac cTribMun cNBS cIndOp cLocPrestacao cClassTrib finalidade elegivelHospitalar fundamentoHospitalar` |

   Os 5 são `createdById updatedById createdAt updatedAt deletedAt`. `naturezaServico` fica no centro porque é chave de busca e da regra de vigência
   sobreposta; os valores é que são do Brasil, como `regime` na W1.
2. **Nenhuma das 29 colunas do Brasil tem FK, índice ou unicidade** (V). O SQLite aceita `DROP COLUMN` em todas, e a tabela do centro não é recriada.
3. Só os três repositórios, o `BrProductFiscalProfileRepository` e o `TaxWithholdingRepository:118` (um `select` com `inssTpServico` e `inssCprb`)
   acessam as tabelas em produção. Não há SQL cru em `src/`, `scripts/` nem `my-app/` (V).
4. **Depois da M6 nenhum leitor sobra no centro** (V). Os nove são `WithholdingService`, `SufferedWithholdingService`, `TaxWithholdingRepository`,
   `ReceitaFiscalService`, `SimplesApuracaoService`, `ServicoFiscalAvaliacaoService`, `SpedEcfGenerationService`, `TaxAssessmentService` e
   `FiscalDocumentEmissionService`, todos no conjunto que a F5 move. Os kits de setor já leem por porta. Por isso, diferente da W2, fica **um
   repositório por tabela, na borda**.
5. **Os três serviços e os três DTOs podem ir para a borda antes de tudo** (E): só `lib/factory.ts`, os controllers e o
   `FiscalDocumentEmissionService` (que está no `LEGADO_BR`) os importam.
6. Regras que cruzam centro e ficha, todas dentro da `tx` hoje (V): campo hospitalar omitido mantém o gravado e a combinação final é conferida; o CST do
   perfil da unidade é lido na `tx` (E0959); retenção com vigência sobreposta → 409.
7. 22 arquivos de teste gravam ou leem as três tabelas direto pelo Prisma (V; 21 trocam por ajudante, mais o `test/helpers/db.ts`).
8. Das 5 guardas de tabela nova, **3 se resolvem pela FK**: os satélites não têm `userId`, `unitId` nem `deletedAt`. Sobram o `resetDb` e o snapshot do
   reset (V).

## 2. Checklist

### PR W3-M — mudança de pasta (mecânico, vai primeiro)
1. `WithholdingProfileService`, `ProductFiscalProfileService`, `ServiceFiscalProfileService`, os três DTOs e `models/withholdingProfile` vão para
   `accounting/paises/br/`. Nada é renomeado. Prova: a do §4 da F5.
2. O repositório da retenção, que ainda está no centro, importa o tipo `PerfilRetencaoDados` de `models/withholdingProfile`. Com o model na borda, isso
   reprovaria na `P1`: o repositório passa a declarar o próprio tipo de entrada, `WithholdingProfileData`, no contrato dele.
3. Baseline do `check:arch`: três entradas só mudam de caminho (`WithholdingProfileService` em `M1a` e `M1`; `ServiceFiscalProfileService` em `M1`).
   A contagem não sobe. Snapshot de shape e contratos do `my-app` regenerados.
4. Com isso, a **P5 da F5 cai de 11 para 5 arquivos**, e a **W2-P2** perde a parte do CST da unidade.

### PR W3-P1 — ajudante de teste (só teste)
5. `server/test/helpers/perfisFiscais.ts` exporta `perfilRetencaoDb`, `produtoFiscalDb` e `servicoFiscalDb`, com a assinatura do Prisma. Neste PR é
   **repasse puro**. Os 21 testes trocam a chamada; nenhuma asserção muda. Conte de novo na abertura.

### PR W3-E — criar, copiar e gravar nos dois lados
6. Tabelas `br_withholding_profiles` e `br_service_fiscal_profiles`; `br_product_fiscal_profiles` ganha 10 colunas (§4). **Uma migration, uma
   transação**, que copia **todas** as linhas, inclusive as com `deletedAt`, e preserva `id`, `cAtivSN` e datas das fichas de produto que já existem.
7. Repositórios da borda gravam centro e ficha na `tx` recebida, com **dois `upsert`** e não com gravação aninhada (§3), e devolvem o registro
   **composto com os nomes de hoje**. As colunas antigas continuam gravadas até o PR C.
8. Perfil de produto novo **já nasce com ficha**. O `PUT` do centro não toca em `cAtivSN`.
9. `PUT …/product-fiscal-profiles/:productRef/br` passa a **atualizar** a ficha, sem criar: com colunas obrigatórias, criar só com `cAtivSN` falharia.
   **Efeito visível, o único da onda:** `updatedAt` do `GET …/br` vem `null` hoje em produto sem código e passa a vir com data, porque a ficha sempre
   existe. Nenhuma tela usa o campo (V). É a única asserção existente que muda: `brProductFiscalProfile.integration.test.ts:35`.
10. Teste-guarda: toda coluna dos três models está em exatamente um grupo, centro ou Brasil. Coluna nova sem grupo reprova.
11. `resetDb` e snapshot do reset cobrem os satélites novos; o ajudante do item 5 passa a gravar nos dois lados.
12. Smoke da onda (`smoke-gate-pnb-f6-w3.mjs`): cópia conferida valor a valor, com aborto plantado.

### PR W3-T — ler da ficha
13. Os nove leitores do fato 4 injetam os repositórios da borda; os três do centro **somem**.
14. Perfil sem ficha → 500 `WITHHOLDING_PROFILE_BR_MISSING` ou `FISCAL_PROFILE_BR_MISSING`, nunca "tudo vazio".
15. `br:diff` aceita os três models e compara linha a linha.
16. Rotas: `GET` e `PUT /accounting/withholding-profiles/:id/br` e `…/service-fiscal-profiles/:serviceRef/br`; a do produto ganha os 10 campos.
    Campo ausente **mantém** o valor. As rotas do centro seguem aceitando todos os campos (F-PBF6-4 a), pelo mesmo caminho de gravação.
17. No `/br` do produto, `cAtivSN` vira opcional; corpo sem nenhum campo de negócio continua 400. **Nenhum `.default()`** nos schemas do `/br`: no Zod 4,
    `.partial()` ainda aplica o padrão, e `cIndOp` voltaria a `030101` sem o usuário pedir.
18. Auditoria: os mesmos nomes de evento e de campo. Pela rota `/br`, os campos que hoje saem em `product_fiscal_profile.updated`,
    `service_fiscal_profile.updated` e `withholding_profile.updated` continuam saindo neles; `br_product_fiscal_profile.updated` segue só com `cAtivSN`.

### PR W3-C — apagar as colunas antigas
19. Migration com 29 `DROP COLUMN`, **na forma do §4**; a gravação dupla e o `br:diff` da onda saem.
20. O smoke conta as fichas antes e depois e confere que as três tabelas ficaram com 13, 11 e 10 colunas.

## Critérios de aceite (DoR)

1. **Dado** um banco com os três perfis, alguns apagados e metade dos produtos já com ficha, **quando** a migration E roda, **então** cada perfil tem uma ficha, nenhum valor difere e `cAtivSN`, `id` e `updatedAt` das fichas antigas são os mesmos — *Verificação:* integration (smoke da onda)
2. **Dado** a migration E com um comando quebrado no meio, **quando** roda, **então** sai com código 1 e nada muda; corrigida, `migrate resolve --rolled-back` e novo deploy terminam com 0 diferenças — *Verificação:* integration (smoke com aborto plantado)
3. **Dado** uma falha ao gravar a ficha, **quando** qualquer das três gravações salva, **então** o centro não muda e a auditoria não recebe evento — *Verificação:* integration (`--runInBand`)
4. **Dado** um produto com `cAtivSN` gravado, **quando** o `PUT` do centro troca o NCM, **então** `cAtivSN` continua o mesmo — *Verificação:* integration
5. **Dado** um serviço hospitalar, **quando** o `PUT …/br` manda só `finalidade: BELEZA`, **então** 400 e nada muda, como no `PUT` do centro — *Verificação:* integration
6. **Dado** um serviço com `cIndOp` diferente do padrão, **quando** o `PUT …/br` manda só `cNBS`, **então** `cIndOp` não muda — *Verificação:* integration
7. **Dado** um usuário sem permissão, **quando** chama um `PUT …/br`, **então** 403; sem o perfil do centro, 404; com campo do centro no corpo, 400 — *Verificação:* integration
8. **Dado** uma ficha adulterada e outra apagada à mão, **quando** `br:diff` roda, **então** devolve 2 com os ids e sai com código 1 — *Verificação:* integration
9. **Dado** a migration C com um comando quebrado no meio, **quando** roda, **então** sai com código 1, as três tabelas continuam com 23, 21 e 19 colunas, e o novo deploy termina — *Verificação:* integration (smoke da onda)
10. **Dado** um banco com fichas, **quando** a migration C roda, **então** a contagem das três tabelas de ficha é a mesma de antes — *Verificação:* integration (smoke da onda)
- [ ] Os oito eventos de auditoria dos três perfis têm os mesmos nomes de campo antes e depois — *Verificação:* unit (golden)
- [ ] Resetar o sistema e expurgar a empresa não deixam ficha órfã — *Verificação:* integration
- [ ] Goldens de ECF, PGDAS, Reinf, NFS-e e NFC-e batem byte a byte sem regravar — *Verificação:* integration (CI)
- [ ] **Não funcional:** `br:diff` = 0 linhas em todo banco que existir antes do PR C; gravar um perfil custa ≤ 2 consultas a mais que hoje; listar 5.000 produtos custa ≤ 7 consultas — *Verificação:* runbook (saída do `br:diff` colada no PR) e integration (log de consultas do Prisma)

## Fora de escopo

- Tela: continua usando as rotas atuais. A migração dela é da F9.
- Mudar valor, padrão ou regra de qualquer campo; renomear campo brasileiro (F-PBA-2 a).
- `codigoServicoSp` do serviço (NFSE-PAULISTANA) e `uCom`/`cEan` opcionais (`dev/cadastro-pilha`): entram pelos PRs deles (§10).
- Perfil fiscal da unidade (W2) e o benefício municipal de ISS, que é tabela própria.

## 3. O que foi ensaiado (24/12)

Banco novo com 48 retenções, 48 produtos (24 já com ficha) e 50 serviços, com nulos e apagados, gravados pelo Prisma. Migrations rodadas com
`prisma migrate deploy`. Ensaio desfeito; nada dele está nesta branch. O `dev.db` real tem só 2 serviços, nenhuma retenção e nenhum produto (V).

| Ensaio | Resultado |
|---|---|
| Mudança de pasta (item 1) | 18 arquivos, `tsc` 0; `check:arch` acusa só as 3 entradas do item 3 |
| E e C na forma do §4 | 48 · 48 · 50 fichas, 0 diferenças, nenhum `cAtivSN` ou data perdidos, 13 · 11 · 10 colunas, FK íntegra, `migrate diff` sem divergência |
| Schema final, registro composto | `tsc` acusou 43 erros, um por leitor esquecido; corrigidos os tipos, 0 em produção e em teste |
| Unitários de contabilidade e kits contra o schema final | 329 suítes, 5.510 testes: 5.500 verdes. Das 10 falhas, 6 são o snapshot de shape dos DTOs que mudaram de pasta (regenera no W3-M) e 4 são estouro dos 5 s com a máquina cheia; sozinho, o arquivo passa 30 de 30 |
| Integração dos arquivos que tocam os três perfis | 44 arquivos, 392 testes: 391 verdes, com prazo de 60 s por teste. A falha é real e está no item 9 (`updatedAt` do `/br`) |
| Gravar produto novo com a ficha | aninhado: 6 comandos · dois `upsert`: 4 comandos (nos dois, `BEGIN` e `COMMIT` incluídos) |
| Listar 5.000 produtos | só centro: 1 consulta, ~80 ms · com a ficha: 7 consultas, ~225 ms |

## 4. Contratos (esboço)

```prisma
model BrWithholdingProfile {
  id                   String             @id @default(cuid())
  withholdingProfileId String             @unique
  withholdingProfile   WithholdingProfile @relation(fields: [withholdingProfileId], references: [id], onDelete: Cascade)
  // 10 colunas do fato 1: mesmos nomes, tipos e padrões
  createdById String?  updatedById String?  createdAt DateTime @default(now())  updatedAt DateTime @updatedAt
  @@map("br_withholding_profiles")
}
model BrServiceFiscalProfile {
  id                     String               @id @default(cuid())
  serviceFiscalProfileId String               @unique
  serviceFiscalProfile   ServiceFiscalProfile @relation(fields: [serviceFiscalProfileId], references: [id], onDelete: Cascade)
  // 9 colunas do fato 1; cIndOp mantém @default("030101") e elegivelHospitalar @default(false)
  createdById String?  updatedById String?  createdAt DateTime @default(now())  updatedAt DateTime @updatedAt
  @@map("br_service_fiscal_profiles")
}
// BrProductFiscalProfile: + 10 colunas do fato 1. ncm, origem, cfopPadrao, cstPis e cstCofins são obrigatórias, como hoje.
```

```ts
// accounting/paises/br/models/brProfileFields.ts — uma lista por model; o teste-guarda do item 10 lê daqui
export const BR_WITHHOLDING_FIELDS = ['natRend', 'irrf' /* … */] as const;
export type WithholdingProfileFull = WithholdingProfile & Pick<BrWithholdingProfile, (typeof BR_WITHHOLDING_FIELDS)[number]>;
// ProductFiscalProfileFull e ServiceFiscalProfileFull no mesmo molde. Campo ausente no update continua ausente (mantém o valor).
```

### As duas migrations só podem ter esta forma

| Forma | Sem quebra | Com um comando quebrado no meio |
|---|---|---|
| E gerada pelo Prisma | **falha**: recria a ficha do produto sem preencher as colunas obrigatórias | deixa duas tabelas criadas e vazias |
| E com `ADD COLUMN` solto | não rodada | **não dá para refazer**: `duplicate column name: ncm` |
| E em `BEGIN … COMMIT` (usar esta) | correto | nada muda; refeita termina com 0 diferenças |
| C com `DROP COLUMN` solto | não rodada | **não dá para refazer**: `no such column: "natRend"` |
| C gerada pelo Prisma | não rodada: recriaria as três tabelas do centro, com o risco de cascata do §4 da W2 | — |
| C em `BEGIN … COMMIT` (usar esta) | correto | nada muda; refeita termina |

```sql
-- E
BEGIN;
CREATE TABLE "br_withholding_profiles" ( /* … */ );   -- idem br_service_fiscal_profiles
CREATE UNIQUE INDEX "br_withholding_profiles_withholdingProfileId_key" ON "br_withholding_profiles"("withholdingProfileId");
INSERT INTO "br_withholding_profiles" (/* … */) SELECT /* … */ FROM "withholding_profiles";
CREATE TABLE "new_br_product_fiscal_profiles" ( /* 17 colunas, já com as obrigatórias */ );
INSERT INTO "new_br_product_fiscal_profiles" (/* … */)
  SELECT /* id, cAtivSN e datas da ficha, se houver; o resto do perfil */
  FROM "product_fiscal_profiles" p LEFT JOIN "br_product_fiscal_profiles" b ON b."productFiscalProfileId" = p."id";
DROP TABLE "br_product_fiscal_profiles";              -- ninguém aponta para ela: não há cascata
ALTER TABLE "new_br_product_fiscal_profiles" RENAME TO "br_product_fiscal_profiles";
CREATE UNIQUE INDEX "br_product_fiscal_profiles_productFiscalProfileId_key" ON "br_product_fiscal_profiles"("productFiscalProfileId");
COMMIT;

-- C: sem PRAGMA e sem recriar tabela
BEGIN;
ALTER TABLE "withholding_profiles" DROP COLUMN "natRend";   -- … 29 no total
COMMIT;
```

| Borda | Resposta |
|---|---|
| Dado antigo | a migration E copia todo perfil, inclusive o apagado; produto que já tinha ficha mantém `id`, `cAtivSN` e datas; produto sem ficha ganha uma com `cAtivSN` nulo |
| Repetição | mesma gravação duas vezes → uma ficha, um evento por chamada, como hoje |
| Concorrência | tudo na mesma `tx`; `@unique` no pai; o último a gravar vence nas duas partes; vigência sobreposta segue 409 |
| Uso errado | campo do centro no corpo do `/br` → 400 do `.strict()`; `/br` sem nenhum campo → 400; sem o perfil do centro → 404 |
| Quem pode | a mesma policy de cada recurso: `canReadFiscalProfile` e `canManage…` de produto e serviço; `canReadWithholdingProfile` e `canManageWithholdingProfile` |
| Contagem | `br:diff` conta perfis com ao menos uma diferença, ou ficha faltando; 0 libera o PR C |
| Efeito ao lado | gravar um dos 29 campos pela rota `/br` também atualiza `updatedAt` e `updatedById` do pai; gravar só `cAtivSN`, não, como hoje; excluir é do centro |
| Formato gravado | auditoria e resposta das rotas atuais seguem com os nomes de hoje (o valor de `updatedAt` do `/br` muda, item 9); não há exportação destas tabelas (V) |

## 5. Fases

| PR | Dia | O que a revisão prova | Fecha com handoff |
|---|---|---|---|
| W3-M | 25/12 | 0 linhas pela prova da F5 §4; baseline com a mesma contagem | sim |
| W3-P1 | 26/12 | só troca de chamada em teste; contagem de asserções igual | sim |
| W3-E | 28/12 | critérios 1 a 4; teste-guarda dos grupos | sim |
| W3-T | 29/12 | critérios 5 a 8; goldens sem regravar | sim |
| W3-C | 30/12 | critérios 9 e 10; saída do `br:diff` | sim |

W3-M e W3-P1 não dependem um do outro. Entre T e C, pelo menos uma run verde da `main` com o T dentro.

## 6. Escolhas tomadas (rotina)

- **Cinco PRs, e não três.** Os três do método continuam. O M vai antes porque tira 6 arquivos da P5 da F5, em vez de criar porta para serviço que
  mudaria de pasta dias depois. O P1 tira 21 testes do caminho do T e do C.
- **Uma onda, uma migration por etapa.** As três tabelas não se referenciam; três migrations dariam seis vagas na fila de `schema.prisma`.
- **`unitId` e `counterpartyId` não vão para a ficha.** Escopo e chave de busca são do centro; a ficha só se alcança pelo pai.
- **Dois `upsert` em vez de gravação aninhada:** menos comandos, e o segundo não depende de leitura prévia.
- Fork de produto: nenhum; a `consulta-odoo` não se aplica.

## 7. Forks

Nenhum. Todas as escolhas de desenho vêm do F-PBF6-1 a 4, do F-PBA-2 e do F-PBA-4, já ratificados.

## 8. Pendente de validação externa e insumos ausentes

Nada. Nenhuma regra fiscal muda.

## 9. Achados fora de escopo

Nenhum novo.

## 10. Dependências de merge

- W3-M · **antes** da P5 da F5 (26/12) · se inverter, a P5 cria portas para 6 arquivos que saem do centro, e o W3-M as desfaz.
- `dev/cadastro-pilha` (`uCom` e `cEan` opcionais, sem PR) · **antes** do W3-E ou **depois** do W3-C · os dois mexem em `product_fiscal_profiles` e nos
  mesmos repositório, serviço e DTO; no meio, a cópia e a gravação dupla teriam de ser refeitas.
- NFSE-PAULISTANA (`codigoServicoSp`) · **qualquer ordem**, nunca junto · a tabela e a rota `/br` do serviço têm os mesmos nomes nos dois BRIEFs. Se ela
  chegar antes, o W3-E recria a tabela com `LEFT JOIN`, como faz com a do produto; se chegar depois, só acrescenta a coluna.
- PR-F2-4 · **antes** do W3-E · mesma regra da W1: catálogo de eventos por domínio.
- W1-T · **antes** do W3-T · é quem cria o comando `br:diff`; quem chegar primeiro o cria.
- F5 (M6) · **antes** do W3-T · os nove leitores já têm de estar na borda, ou a `P1` reprova.
- [[CICLO-FISCAL]] · **antes** ou **depois** de E e C, nunca no meio · os dois mexem em `schema.prisma`.
- E e C · um por vez na fila de `schema.prisma`, com a data da migration reservada com o Maestro na abertura.

## 11. Ficha por PR

| Campo | W3-M | W3-P1 | W3-E | W3-T | W3-C |
|---|---|---|---|---|---|
| Branch | `dev/pnb-f6-w3-move` | `dev/pnb-f6-w3-test-helper` | `dev/pnb-f6-w3-expand` | `dev/pnb-f6-w3-switch` | `dev/pnb-f6-w3-contract` |
| Destino | main | main | main | main | main |
| Sobreposição | F5 (P5), PR que toque `factory.ts` | PR que crie teste com um dos três perfis | outro PR com `schema.prisma`; `dev/cadastro-pilha` | F5 (M1 a M6) | outro PR com `schema.prisma` |
| Dependências | nenhuma | nenhuma | M, P1, PR-F2-4 | W3-E, W1-T, M6 | W3-T, CI verde e `br:diff` = 0 |
| Tamanho | ~25 arq., 100 lin. fora do renome | ~22 arq., 80 lin.: troca mecânica | ~18 arq., 750 lin. | ~25 arq., 600 lin.: 9 trocam uma linha | ~10 arq., 300 lin. |
| Aprovação | revisor | `classe-risco.mjs` decide | revisor (`lote: sim`) | revisor | revisor (`lote: sim`) |
| Depois de pronto | regenerar contratos do `my-app` | nada | conferir a cópia no `dev.db` | `br:diff` em cada banco | contar as fichas |
| Se der errado | `git revert` | `git revert` | `git revert` **mais** migration que devolve a ficha do produto às 7 colunas: sem isso, `PUT …/br` de produto criado depois do revert falha nas colunas obrigatórias (E) | `git revert`; as duas cópias existem | **o revert não traz o dado:** recriar as colunas a partir das fichas, por migration nova (roteiro no PR) |

## 12. Write-set

`server/src/features/accounting/{services,repositories,dtos,models,paises/br}/**` ·
`server/src/controllers/{withholdingProfile,productFiscalProfile,brProductFiscalProfile,serviceFiscalProfile,brWithholdingProfile,brServiceFiscalProfile}Controller.ts` ·
`server/test/helpers/**` · `server/src/**/__tests__/**` · `server/scripts/smoke-gate-pnb-f6-w3.mjs` · `server/prisma/migrations/**`.
**Choke points (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/accounting.ts`, `server/src/routes/docs/**`,
`server/.dependency-cruiser-known-violations.json`, `server/src/features/accounting/dtos/__tests__/__dto-shapes__.json`,
`my-app/types/contracts/accounting/**`.
