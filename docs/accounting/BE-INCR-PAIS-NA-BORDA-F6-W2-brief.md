# BE-INCR-PAIS-NA-BORDA-F6-W2 — o perfil fiscal da unidade se divide em centro, ficha do Brasil e lista de contas

- **Data:** 24/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F6**, onda **W2** · **Prazo:** 30/12/2026. Dia de cada PR: §5.
- **Autorização:** dono, chat, 24/12/2026: *"Pode escrever"* (este BRIEF). **Código:** dono, chat, 23/12/2026, *"Executa as seis"*, que na onda 2
  vale "quando o BRIEF da onda nascer sem fork". **Este nasceu sem fork** (§7): o `executa` vale com ele na `main`.
- **Método:** [`BE-INCR-PAIS-NA-BORDA-F6-brief.md`](BE-INCR-PAIS-NA-BORDA-F6-brief.md) §2, itens 1 a 5. Aqui só o que é próprio da W2.
- **Base medida:** `origin/main` `1915002dc`, contagem de testes refeita em `8c15c41c1`. Graus: **V** verificado · **E** verificado por ensaio (§3) ·
  **I** inferido.

```
RESUMO PARA O DONO
O QUE MUDA:     o perfil fiscal de cada unidade, hoje uma linha com 86 campos, vira três peças: o que toda empresa tem,
                a ficha só do Brasil e uma lista "para que serve → qual conta".
POR QUÊ:        1. 69 dos 86 campos só fazem sentido no Brasil ou são contas de imposto;
                2. cada imposto novo hoje cria coluna no banco; com a lista, vira uma linha;
                3. depois do primeiro cliente, mover coluna seria mexer em dado de cliente.
VALE PARA:      o perfil fiscal da unidade. Telas, cálculos, arquivos e a trilha de auditoria ficam iguais.
COMO FICA:      antes:  perfil da unidade [86 campos]
                depois: perfil da unidade [17] ─┬─ ficha Brasil [34]
                                                └─ contas por papel [até 35 linhas]
CUSTO E RISCO:  6 PRs. O ponto perigoso é o último, que apaga as colunas antigas: ensaiei numa cópia do banco e achei um
                jeito de escrever essa etapa que apaga as fichas sem dar erro. A forma segura está no §4.
VOCÊ DECIDE:    nenhuma decisão.
```

## Contexto

`FiscalProfile` (por unidade) mistura três coisas: identificação e endereço do emitente, regra fiscal brasileira e 35 contas contábeis. A R4 do ADR
manda a parte do país para um satélite 1:1; o F-PBF6-3 (a) manda as contas para uma tabela papel → conta. Nó:
[`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md).

## 1. Fatos medidos

1. **86 colunas = 17 + 34 + 35** (V):
   - **Centro (17):** `id userId unitId regimeTributario partnerAccountRef razaoSocial enderLogradouro enderNumero enderComplemento enderBairro
     enderMunicipio enderCep createdById updatedById createdAt updatedAt deletedAt`. `regimeTributario` fica, como `regime` na W1: a coluna é
     universal, os valores são do Brasil.
   - **Brasil (34):** `icmsContribuinte pisCofinsRegime pisCofinsCreditExcludesIcms pisCofinsCreditIncludesIpi pisCofinsCreditFromSimplesSupplier
     pisCofinsCreditMonofasicoInsumo codMun inscricaoMunicipal cnae dpsSerie inscricaoEstadual nfeSerie nfceSerie regEspTrib regApTribSN
     issAliquotaBp issRetidoTomadorPj pacoteFatoGerador pacoteCTribNac pacoteCNBS ibsCbsInformar ibsCbsCst ibsCbsClassTrib pTotTribFedCent
     pTotTribEstCent pTotTribMunCent pTotTribSNCent emissaoForaDoMes d1fConfirmado cancelPrazoDias substPrazoDias prazoFonte nfeCancelPrazoHoras
     nfceCancelPrazoMinutos`.
   - **Contas (35), papel = nome sem `AccountId`:** `icmsRecuperavel pisCofinsRecuperavel insumoExpense insumoStock irpjDespesa csllDespesa
     irpjRecolher csllRecolher pisDespesa cofinsDespesa pisRecolher cofinsRecolher pisCofinsCreditoOutros pisCofinsRetidoCompensar
     pisCofinsRetencaoConciliar simplesDasDeducao simplesRecolher irpjSaldoNegativo csllSaldoNegativo dividendosPagar jcpPagar irrfRecolher
     jcpDespesa ibsRecolher cbsRecolher ibsRecuperar cbsRecuperar retencaoIrrfRecolher retencaoCsrfRecolher retencaoInssRecolher
     retencaoIssRecolher retencaoIrrfCompensar retencaoCsllCompensar retencaoInssCompensar retencaoConciliar`.
2. **A lista cresce durante a onda.** A branch do ISS retido (`dev/iss-retido-contas`, RETENCOES-FONTE item 25, migration `20270103120000`) traz mais
   duas contas: `issDeducao` e `issRetidoTomador`. Entrando antes do PR E, são 37 (V, diff da branch).
3. Só o `FiscalProfileRepository` acessa a tabela em produção; não há SQL cru em `src/`, `scripts/` nem `my-app/` (V). 25 arquivos de
   produção injetam o repositório: 15 já estarão na borda depois da M6, 9 ficam no centro e 1 é o próprio serviço do perfil.
4. **59 arquivos de teste** gravam ou leem `prisma.fiscalProfile` direto; eram 57 duas horas antes (V). São eles que inflariam os PRs T e C.
5. `applyInTx` é o único caminho de escrita (tela, kit de setor e proposta aprovada pelo contador), dentro da `tx` (V). Conta ausente no corpo
   mantém o valor, `null` limpa; campo com padrão no DTO volta ao padrão.
6. **Quem fica no centro depois da M6 e lê campo desta onda** (V): `AccountingReportService` (`insumoExpense`), `InsumoStockCountService`
   (`insumoExpense`, `insumoStock`), `BankSettlementService` (`ibsRecolher`, `cbsRecolher`; sai pela porta P3 da F5),
   `ServiceFiscalProfileService:86` (`ibsCbsCst`; fica no centro até a W3) e `packages/unitHolidayCalendar` (`codMun`, usado por
   `PackageBalanceService` e `PackageAcceptanceService`). Outros dois, `ComplianceCycleService` e `CompanyFiscalProfileService`, só leem os 17 do centro.
7. **Quem fica no centro e importa o serviço ou o DTO** (V): `AccountingPolicyVersionService`, `AccountingPolicyVersionDto`,
   `models/regimeEmpresa.ts` (só tipo), `onboarding/SystemProvisioningService` e `onboarding/deriveUnitFiscalProfile`. Com o perfil na borda, a `P1`
   reprovaria os cinco. Por isso existe o PR P2.
8. `RoleAccountOverride` não serve como lista: os papéis são os do kit de venda, `motivo` é obrigatório e o histórico é por soft-delete (V).
9. Das 5 guardas de tabela nova, **3 se resolvem pela FK**: as duas tabelas não têm `userId`, `unitId` nem `deletedAt`, como o
   `BrProductFiscalProfile`; reset, expurgo e troca de `unitId` agem no pai e a cascata leva o resto. Sobram o `resetDb` e o snapshot do reset (V).

## 2. Checklist

### PR W2-P1 — ajudante de teste (só teste, pode ir já)
1. `server/test/helpers/perfilFiscal.ts` exporta `perfilFiscalDb` com a assinatura do Prisma (`create`, `createMany`, `update`, `updateMany`,
   `upsert`, `count`, `find*`, `deleteMany`, com `where` e `select`). Neste PR é **repasse puro** para `prisma.fiscalProfile`.
2. Os 59 testes trocam `prisma.fiscalProfile` por `perfilFiscalDb`. Nenhuma asserção muda. Conte de novo na abertura.

### PR W2-E — criar, copiar e gravar nos dois lados
3. Tabelas `br_fiscal_profiles` e `fiscal_profile_accounts` (§4). Migration com prólogo defensivo (`IF NOT EXISTS`, `INSERT … WHERE NOT EXISTS`),
   que copia **todas** as linhas, inclusive as com `deletedAt`.
4. `BrFiscalProfileRepository` em `accounting/paises/br/repositories/`: grava centro, ficha e contas na `tx` recebida e devolve o registro
   **composto com os 86 nomes de hoje**. As colunas antigas continuam gravadas até o PR C. As contas são gravadas **em lote e só as que mudaram**: lê
   as atuais, compara, um `deleteMany` e um `createMany`. Uma consulta por conta quase dobra a transação, que o Prisma corta em 5 s (§3).
5. Lista de papéis por porta: `accounting/ports/FiscalAccountRolePort.ts`, com os 35 papéis `{role, nature, label}` vindos do adaptador da
   borda (F-PBF6-3 a). O centro só guarda o nome dos dois que ele lê: `insumoExpense` e `insumoStock`.
6. Os 35 `if` de natureza do `validate` viram um laço sobre a lista, com as **mesmas mensagens e o mesmo 400**. `insumoStock` mantém a checagem própria.
7. Teste-guarda: toda coluna do `FiscalProfile` está em exatamente um dos três grupos. Coluna nova sem grupo reprova (fato 2).
8. `resetDb` e snapshot do reset cobrem as duas tabelas; o ajudante do item 1 passa a gravar nos dois lados.
9. Smoke da onda (`smoke-gate-pnb-f6-w2.mjs`): cópia conferida valor a valor, com aborto plantado.

### PR W2-P2 — portas para quem fica no centro
10. `PolicyTargetPort`: `AccountingPolicyVersionService` deixa de conhecer `FiscalProfileService` e o schema do perfil; recebe um alvo por
    `target`, com `parsePayload`, `validate`, `current` e `applyInTx`. Mesmo 400 e mesmo `path` do erro de hoje.
11. `UnitMunicipalityPort` (`codMunOf(scope)`): `unitHolidayCalendar` e os dois serviços de pacote deixam de ler o perfil. O CST da unidade que o
    `ServiceFiscalProfileService` lê passa para trás da porta que o P5 da F5 cria para ele; se o P5 não a levou, entra aqui.
12. `onboarding` e `regimeEmpresa` deixam de importar o DTO do perfil, pela porta do P6 da F5. Se o P6 já tiver resolvido, o item sai.

### PR W2-T — ler das peças novas
13. Quem já está em `paises/br` injeta `IBrFiscalProfileRepository`. `FiscalProfileRepository` (centro) devolve os 17 campos e as contas por papel, para
    os dois leitores do fato 6.
14. Perfil sem ficha → 500 `FISCAL_PROFILE_BR_MISSING`, nunca "tudo vazio".
15. `br:diff` aceita `FiscalProfile`: compara colunas antigas com ficha e contas, linha a linha.
16. `GET` e `PUT /accounting/fiscal-profile/br`: só os campos do Brasil e as contas; campo ausente **mantém** o valor. O `PUT /accounting/fiscal-profile`
    segue aceitando os 86 (F-PBF6-4 a). As duas rotas passam pelo mesmo `applyInTx`.
17. O schema do `/br` **não leva `.default()`**: no Zod 4, `.partial()` ainda aplica o padrão e zeraria campo que o usuário não mandou.

### PR W2-M — mudança de pasta (mecânico)
18. `FiscalProfileService` e `FiscalProfileDto` vão para `accounting/paises/br/`; `FiscalProfileService` sai do `LEGADO_BR`. Prova: a do §4 da F5.

### PR W2-C — apagar as colunas antigas
19. Migration que recria `fiscal_profiles` com 17 colunas, **na forma do §4**; a gravação dupla e o `br:diff` da onda saem.
20. O smoke conta fichas e contas antes e depois.

## Critérios de aceite (DoR)

1. **Dado** um banco com perfis dos três regimes, um deles apagado, **quando** a migration E roda, **então** cada perfil tem uma ficha, cada conta preenchida tem uma linha e nenhum valor difere — *Verificação:* integration (smoke da onda)
2. **Dado** a migration E interrompida em qualquer comando, **quando** roda de novo, **então** termina sem erro, sem linha duplicada e sem diferença — *Verificação:* integration (smoke com aborto plantado)
3. **Dado** uma falha ao gravar a ficha ou uma conta, **quando** o `PUT` salva, **então** nenhuma das três partes muda e a auditoria não recebe evento — *Verificação:* integration (`--runInBand`)
4. **Dado** um `PUT` com conta de natureza errada, para cada um dos 35 papéis, **quando** o serviço valida, **então** devolve 400 com a mesma mensagem de antes da onda — *Verificação:* unit (tabela gerada antes da troca)
5. **Dado** um corpo com campo inválido na proposta ao contador, **quando** ela chega à API, **então** o status e o `path` do erro são os de hoje — *Verificação:* integration
6. **Dado** `PUT …/br` só com `codMun`, **quando** salva, **então** os outros 33 campos e as 35 contas não mudam; sem perfil, 404; sem permissão, 403 — *Verificação:* integration
7. **Dado** uma conta usada por um perfil, **quando** alguém tenta apagá-la do banco, **então** a FK recusa, como hoje — *Verificação:* integration
8. **Dado** uma ficha adulterada e uma conta apagada à mão, **quando** `br:diff` roda, **então** devolve 2 com os ids e sai com código 1 — *Verificação:* integration
9. **Dado** a migration C com um comando quebrado no meio, **quando** roda, **então** sai com código 1, a tabela continua com as 86 colunas e o novo deploy termina — *Verificação:* integration (smoke da onda)
10. **Dado** um banco com fichas e contas, **quando** a migration C roda, **então** a contagem das duas tabelas é a mesma de antes — *Verificação:* integration (smoke da onda)
- [ ] O evento `fiscal_profile.updated` e o conteúdo de `accounting_policy_versions` têm os mesmos nomes de campo antes e depois — *Verificação:* unit (golden)
- [ ] Resetar o sistema e expurgar a empresa não deixam ficha nem conta órfã — *Verificação:* integration
- [ ] Goldens de ECF, ECD, PGDAS, Reinf, NFS-e e NFC-e batem byte a byte sem regravar — *Verificação:* integration (CI)
- [ ] **Não funcional:** `br:diff` = 0 linhas em todo banco que existir antes do PR C, e ler o perfil composto custa ≤ 3 consultas, medido pelo log de consultas do Prisma; salvar o perfil com as 35 contas custa ≤ 60 consultas (hoje 50) — *Verificação:* runbook (saída do `br:diff` colada no PR) e integration

## Fora de escopo

- Tela: continua usando o `PUT` atual. A migração dela é da F9.
- Mudar valor, padrão, rótulo ou regra de qualquer campo; renomear campo brasileiro (F-PBA-2 a).
- Unir o perfil da unidade ao da empresa (W1), e as tabelas do serviço e do produto (W3).
- `retencaoInssCompensar`: é gravada e nenhum cálculo a lê. A onda a preserva como está.

## 3. O que foi ensaiado (24/12)

Cópia do `dev.db` (lida em modo só leitura) migrada até a `main`: 8 perfis, 55 contas preenchidas. Ensaio desfeito; nada dele está nesta branch.

| Ensaio | Resultado |
|---|---|
| Cópia E | 8 fichas, 55 contas, 0 diferenças, FK íntegra |
| Interromper a cópia em cada um dos 40 pontos e refazer | sempre 8 · 55 · 0 diferenças |
| Adulterar 1 ficha e apagar 1 conta | diferença = 2 |
| Schema final, registro composto | 4 arquivos de produção trocam só o tipo; `tsc` 0 |
| Unitários (contabilidade, kits, pacotes, onboarding) contra o schema final | 135 suítes, 2.332 testes, todos verdes |
| Integração dos arquivos que tocam o perfil, gravando conta a conta | 456 de 461. As 5 falhas são de tempo, em 2 arquivos de kit, com a máquina cheia: 30 s do teste ou 5 s da transação |
| Os 2 arquivos e mais 4 da mesma família, gravando em lote | 50 de 50. Os outros 47 não foram repetidos com o lote |
| Consultas por gravação com 35 contas | hoje 50 (~38 ms) · conta a conta 89 (~63 ms) · em lote 55 (~58 ms) |

O registro composto com os nomes de hoje mantém a checagem de tipo por conta (`Record<`${Role}AccountId`, string | null>`). Isso derruba o ponto contra do
F-PBF6-3, que temia perdê-la.

## 4. Contratos (esboço)

```prisma
model BrFiscalProfile {
  id              String        @id @default(cuid())
  fiscalProfileId String        @unique
  fiscalProfile   FiscalProfile @relation(fields: [fiscalProfileId], references: [id], onDelete: Cascade)
  // 34 colunas do fato 1: mesmos nomes, tipos e padrões
  createdById String?  updatedById String?  createdAt DateTime @default(now())  updatedAt DateTime @updatedAt
  @@map("br_fiscal_profiles")
}

model FiscalProfileAccount { // centro: papel → conta é conceito universal (R5); a lista de papéis vem da borda
  id              String        @id @default(cuid())
  fiscalProfileId String
  fiscalProfile   FiscalProfile @relation(fields: [fiscalProfileId], references: [id], onDelete: Cascade)
  role            String        // conferido pela porta: papel desconhecido → 400
  accountId       String
  account         Account       @relation(fields: [accountId], references: [id], onDelete: Restrict)
  createdById String?  updatedById String?  createdAt DateTime @default(now())  updatedAt DateTime @updatedAt
  @@unique([fiscalProfileId, role])
  @@index([accountId])
  @@map("fiscal_profile_accounts")
}
```

```ts
// accounting/ports/FiscalAccountRolePort.ts
export interface FiscalAccountRole { role: string; nature: 'Asset' | 'Liability' | 'Expense' | 'Revenue'; label: string }
export interface FiscalAccountRolePort { roles(): readonly FiscalAccountRole[] }

// accounting/ports/PolicyTargetPort.ts — um por alvo (FISCAL_PROFILE, SCOPE_SETTINGS), ligados em lib/factory.ts
export interface PolicyTargetPort {
  parsePayload(raw: unknown): Record<string, unknown>;                                   // ZodError com o path de hoje
  validate(scope: AccountingScope, payload: Record<string, unknown>): Promise<void>;
  current(scope: AccountingScope): Promise<Record<string, unknown> | null>;
  applyInTx(scope: AccountingScope, payload: Record<string, unknown>, tx: Prisma.TransactionClient, policyVersionId: string): Promise<unknown>;
}
```

### A migration C só pode ter esta forma

`DROP COLUMN` funciona nas 34 colunas do Brasil e **falha nas 35 contas**, que têm chave estrangeira: a tabela precisa ser recriada. Rodei cinco formas com
`prisma migrate deploy`:

| Forma | Sem quebra | Com um comando quebrado no meio |
|---|---|---|
| SQL gerado pelo Prisma, sem `BEGIN` | correto | **a tabela `fiscal_profiles` deixa de existir** |
| `BEGIN` com o `PRAGMA` **dentro** | **termina com sucesso e apaga as 8 fichas e as 55 contas** | — |
| `PRAGMA` **antes** do `BEGIN` (usar esta) | correto | nada muda; `migrate resolve --rolled-back` e novo deploy terminam |

Na segunda, o SQLite ignora `foreign_keys=OFF` dentro da transação; o `DROP TABLE` dispara a cascata, e o `foreign_key_check` não acusa nada.

```sql
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;      -- ANTES do BEGIN
BEGIN;
CREATE TABLE "new_fiscal_profiles" ( /* 17 colunas */ );
INSERT INTO "new_fiscal_profiles" (/* 17 */) SELECT /* 17 */ FROM "fiscal_profiles";
DROP TABLE "fiscal_profiles";
ALTER TABLE "new_fiscal_profiles" RENAME TO "fiscal_profiles";
CREATE UNIQUE INDEX "fiscal_profiles_userId_unitId_key" ON "fiscal_profiles"("userId", "unitId");
COMMIT;
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
```

| Borda | Resposta |
|---|---|
| Dado antigo | a migration E copia todo perfil, inclusive o apagado, que o `PUT` pode reviver; versão de política e memorial guardam JSON com os nomes de hoje, que não mudam |
| Repetição | `PUT` igual duas vezes → uma ficha, as mesmas linhas de conta, um evento por chamada, como hoje |
| Concorrência | tudo na mesma `tx`; `@unique` no pai e em (perfil, papel); o último a gravar vence nas três partes |
| Uso errado | papel desconhecido → 400; campo do centro no corpo do `/br` → 400 do `.strict()`; `/br` sem perfil → 404 |
| Quem pode | a mesma policy do `PUT /accounting/fiscal-profile`; unidade com contador responsável continua passando pela proposta, nas duas rotas |
| Contagem | `br:diff` conta perfis com ao menos uma diferença, ou ficha ou conta faltando; 0 libera o PR C |
| Efeito ao lado | conta `null` apaga a linha do papel; conta igual não é regravada; gravar só a ficha também atualiza `updatedAt` e `updatedById` do pai |
| Formato gravado | auditoria, versão de política, exportação e memoriais seguem com `<papel>AccountId` |

## 5. Fases

| PR | Dia | O que a revisão prova | Fecha com handoff |
|---|---|---|---|
| W2-P1 | 25/12 | só troca de chamada em teste; contagem de asserções igual | sim |
| W2-E | 27/12 | critérios 1 a 4 e 7; teste-guarda dos três grupos | sim |
| W2-P2 | 28/12 | critério 5; `check:arch` sem entrada nova | sim |
| W2-T | 29/12 | critérios 6 e 8; goldens sem regravar | sim |
| W2-M | 30/12 | 0 linhas pela prova da F5 §4; `LEGADO_BR` menor | sim |
| W2-C | 30/12 | critérios 9 e 10; saída do `br:diff` | sim |

W2-M e W2-C não dependem um do outro. Entre T e C, pelo menos uma run verde da `main` com o T dentro.

## 6. Escolhas tomadas (rotina)

- **Seis PRs, e não três.** Os três do método continuam. O P1 tira 59 testes do caminho do T e do C; o P2 e o M são o corte que a F5 já usa para mudar
  serviço de pasta.
- **Dois repositórios, e não um.** O do centro não pode nem mencionar a ficha do Brasil; o da borda compõe as três partes.
- **O centro guarda só dois nomes de papel.** Relatório e contagem de insumo existem em qualquer país. A lista continua vindo inteira da borda.
- `dividendosPagar` fica na lista da borda como os outros: hoje só a borda a lê.
- Fork de produto: nenhum; a `consulta-odoo` não se aplica.

## 7. Forks

Nenhum. Todas as escolhas de desenho vêm do F-PBF6-1 a 4, ratificados em 23/12.

## 8. Pendente de validação externa e insumos ausentes

- Nenhuma regra fiscal muda.
- `L-20261124-035405-9b71` segue com o dono (um BRIEF antigo põe `nfseEmissao` no centro). **Não trava a onda:** se a coluna chegar antes do PR E,
  entra no grupo Brasil pelo item 7; se chegar depois, nasce na ficha, como a emenda da NFSE-PAULISTANA já manda.

## 9. Achados fora de escopo

Nenhum novo. O cuidado do §4 vale para as ondas W1 e W3 a W6, e está apontado no método da F6.

## 10. Dependências de merge

- `dev/iss-retido-contas` (RETENCOES-FONTE item 25) · **antes** do W2-E, ou emendado para criar papéis em vez de colunas · senão nascem duas contas que a cópia não leva.
- PR-F2-4 · **antes** do W2-E · mesma regra da W1: catálogo de eventos por domínio.
- W1-T · **antes** do W2-T · é quem cria o comando `br:diff`; quem chegar primeiro o cria.
- F5 (M6) · **antes** do W2-T · quem lê a ficha já tem de estar na borda, ou a `P1` reprova.
- F5 (P3, P5 e P6) · **antes** do W2-P2 e do W2-T · soltam a liquidação bancária, o perfil do serviço e o onboarding.
- [[CICLO-FISCAL]] · **antes** ou **depois**, nunca no meio · os dois mexem em `schema.prisma`.
- E e C · um por vez na fila de `schema.prisma`, com a data da migration reservada com o Maestro na abertura.

## 11. Ficha por PR

| Campo | W2-P1 | W2-E | W2-P2 | W2-T | W2-M | W2-C |
|---|---|---|---|---|---|---|
| Branch | `dev/pnb-f6-w2-test-helper` | `dev/pnb-f6-w2-expand` | `dev/pnb-f6-w2-ports` | `dev/pnb-f6-w2-switch` | `dev/pnb-f6-w2-move` | `dev/pnb-f6-w2-contract` |
| Destino | main | main | main | main | main | main |
| Sobreposição | PR que crie teste com perfil fiscal | outro PR com `schema.prisma` | F5 (P5 e P6) | F5 (M1 a M6) | conferir na abertura | outro PR com `schema.prisma` |
| Dependências | nenhuma | P1, PR-F2-4, ISS retido | W2-E, F5 (P5 e P6) | W2-E, W2-P2, W1-T, M6 | W2-T | W2-T, CI verde e `br:diff` = 0 |
| Tamanho | ~60 arq., 250 lin.: troca mecânica | ~15 arq., 750 lin. | ~15 arq., 500 lin. | ~28 arq., 600 lin.: 15 trocam uma linha | ~35 arq., 100 lin. fora do renome | ~10 arq., 400 lin. |
| Aprovação | `classe-risco.mjs` decide | revisor (`lote: sim`) | revisor | revisor | revisor | revisor (`lote: sim`) |
| Depois de pronto | nada | conferir a cópia no `dev.db` | nada | `br:diff` em cada banco | regenerar contratos do `my-app` | contar fichas e contas |
| Se der errado | `git revert` | `git revert`; tabelas novas ficam sem uso, sem perda | `git revert` | `git revert`; as duas cópias existem | `git revert` | **o revert não traz o dado:** recriar as colunas a partir da ficha e das contas, por migration nova (roteiro no PR) |

## 12. Write-set

`server/src/features/accounting/{services,repositories,dtos,models,ports,paises/br}/**` · `server/src/features/{packages,onboarding}/services/**` ·
`server/src/controllers/{fiscalProfileController,brFiscalProfileController}.ts` · `server/test/helpers/**` · `server/src/**/__tests__/**` ·
`server/scripts/smoke-gate-pnb-f6-w2.mjs` · `server/prisma/migrations/**`. **Choke points (PAR-001):** `server/prisma/schema.prisma`,
`server/src/lib/factory.ts`, `server/src/routes/accounting.ts`, `server/src/routes/docs/**`, `server/.dependency-cruiser.cjs`,
`server/src/features/accounting/dtos/__tests__/__dto-shapes__.json`, `my-app/types/contracts/accounting/**`.
