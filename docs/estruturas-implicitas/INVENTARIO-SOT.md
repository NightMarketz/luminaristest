# Inventário de fontes da verdade duplicadas (descoberta)

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

- **Tema:** E, fontes da verdade duplicadas. **Prefixo:** SOT.
- **Data:** 2026-11-10. **Commit analisado:** `d3cf331e7` (`main` no #1148; branch `claude/implicit-state-machines-inventory-e766ea`).
- **Forma-alvo** (bloco de tema E, copiada por inteiro; o tema não tem campo por repositório): Uma definição, e as demais derivam
  dela: regra em uma função compartilhada, constante em um módulo, valor derivado calculado na leitura. Unificar cópias idênticas é
  Representação. Unificar regras divergentes é Correção: exige decidir qual está certa. Remover coluna ou mudar o que está
  persistido é D4: só recomendar.
- **Piso** (bloco de tema E): o dado ou a regra existe em 2 ou mais lugares que podem divergir: (a) duas tabelas ou colunas;
  (b) armazenado e também calculável; (c) estado de interface e servidor; (d) regra ou constante em mais de um arquivo; (e) mesmo
  conceito com nomes diferentes entre camadas. Cópia de leitura com invalidação explícita fica abaixo do piso.
- **Natureza:** somente leitura. Este arquivo é o único artefato. Nenhum código, teste, configuração ou dependência foi alterado.
  Nenhum teste, build ou lint foi executado.
- **Relação com `INVENTARIO-SM.md`:** as listas de status repetidas entre servidor e tela que o tema A já apontou entram aqui pelo
  ID de lá (F-01.1, F-03.2, F-09.1, F-16.2, F-16.3, F-48.1, F-65.1, F-66.1, F-68.1), sem ficha nova para o mesmo fato. A SOT-18
  acrescenta o que o tema A não mediu: a comparação valor a valor entre a união do front e a constante do servidor.

## Legenda e método

- `S/` = `server/src/`; `SA/` = `server/src/features/accounting/`; `M/` = `my-app/`; `MA/` = `my-app/features/accounting/`;
  `schema` = `server/prisma/schema.prisma`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha (por `Read` ou por `Grep` com o trecho literal). **[OBS]** sem ✔: a
  linha veio da coleta (três leitores, só `Grep`/`Read`, trecho literal copiado) e não foi reaberta. **[INF]**: inferido, com a base
  declarada.
- "não localizado" = busca feita sem achado. Ausência não prova inexistência fora do que foi varrido (ver Cobertura).
- Coleta: `Grep` no schema por marcas de cópia (`denormal`, `snapshot`, `cache`, `derivad`, `espelh`, `cópia`, `mirror`) e por nomes
  de total, saldo e contador; `Grep` de definições repetidas no servidor (dinheiro, datas, documentos, UF, regimes, meios de
  pagamento, caches); `Grep` no front de validações, constantes, uniões de status, armazenamento local e somas; depois, comparação
  camada a camada dos pares encontrados.
- Tabela de cópias: **Local | Quem escreve | Quem lê | Evidência**.

---

# Parte A: dado armazenado em mais de um lugar (piso a, b)

## SOT-01 Saldo liquidado e saldo em aberto do título (AP e AR)

O quanto já foi pago ou recebido de um título, e portanto o saldo em aberto e o status, existe em quatro formas.

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `Payable.paidCents` (coluna, "cache atômico de SUM(payments ACTIVE)") | claim da baixa (`increment`), estorno (`decrement`), criação com retenção, reversão do claim | todo o servidor (linhas abaixo) | [OBS ✔] schema:1286; `SA/repositories/PayableRepository.ts:215`, `:260`, `:355`; `SA/services/PayableService.ts:356`, `:1849` |
| `Receivable.receivedCents` (espelho) | idem, no AR | idem | [OBS ✔] schema:1382; `SA/repositories/ReceivableRepository.ts:139`, `:179`; `SA/services/ReceivableService.ts:825` |
| Σ `PayablePayment`/`ReceivableReceipt` com `status = 'ACTIVE'` (o log) | criação do recibo e das baixas de retenção | **só a tela** | [OBS ✔] `PayableService.ts:771-773`; `SA/services/WithholdingService.ts:269-270`; `MA/components/AccountsPayablePanel.tsx:33-34`; `MA/components/AccountsReceivablePanel.tsx:38-40` |
| `status` do título (derivado do saldo por `payableStatusForBalance`/`receivableStatusForBalance`) | finalize, estorno, recálculo | filtros, telas | [OBS ✔] `SA/models/Payable.model.ts:64-71`; `PayableService.ts:355`, `:527`, `:1098`, `:1852`; `SA/models/Receivable.model.ts:29-36` |
| `remainingCents` (calculado na leitura, "DERIVED, never persisted twice") | — | resposta da API | [OBS ✔] `PayableService.ts:134-138`; `ReceivableService.ts:80-83` |
| a conta `amountCents − paidCents` escrita no próprio sítio | — | conciliação, aging, tie-out, cobrança | [OBS ✔] `SA/repositories/BankSettlementRepository.ts:146`, `:158`, `:180`, `:196`; `SA/models/outstandingLines.ts:62`, `:79`; `SA/services/TieOutDiagnosticService.ts:177`, `:195`; `SA/services/CollectionChargeService.ts:153` |

- **Fonte da verdade pretendida:** o comentário do schema diz que a coluna é cache do log e "nunca fonte de relatório oficial"
  [OBS ✔] schema:1286. Na prática todo leitor do servidor usa a coluna, inclusive o tie-out e as linhas em aberto do aging. Quem
  manda fica em **Q-01**.
- **Sincronização:** incremento e decremento atômicos no mesmo `updateMany` que troca o status [OBS ✔] `PayableRepository.ts:209-215`.
  O claim soma em `paidCents` **antes** de o recibo existir: são commits separados [OBS ✔] `PayableService.ts:758`, `:771-773`. Nessa
  janela `paidCents > Σ ACTIVE`, com o título em `PAYING`; se o processo cai, a reconciliação devolve os centavos [OBS ✔]
  `PayableService.ts:1849`. Conferência `paidCents === Σ ACTIVE` em código de produção: não localizada (existe só em teste,
  [OBS ✔] `S/controllers/__tests__/payableController.settlements.integration.test.ts:147`).
- **Divergência já existente:** a tela calcula o saldo como `amountCents − Σ recibos ACTIVE` [OBS ✔] `AccountsReceivablePanel.tsx:393`,
  `:441`; `AccountsPayablePanel.tsx:348`. O servidor calcula como `amountCents − paidCents` e devolve `paidCents` e `remainingCents`
  na leitura [OBS ✔] `payableController.settlements.integration.test.ts:91-92`. Os tipos do front não têm esses dois campos
  [OBS ✔] `M/lib/services/accountsPayable.service.ts:48-73`; `M/lib/services/accountsReceivable.service.ts:53-74`.
- **Consequência visível:** em regime as duas contas dão o mesmo número. Na janela do claim (ou depois de uma queda entre os dois
  commits) a tela mostra e envia o saldo cheio, e o servidor recusa com "o saldo não comporta este pagamento" [INF: da ordem dos
  commits; não reproduzido].

## SOT-02 Método e tipo da baixa (AP e AR)

O vocabulário de `method` e `kind` de um recibo está em cinco lugares, e os tipos de resposta do front pararam numa versão antiga.

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `PAYMENT_METHOD_ACCOUNTS` (4 chaves; "DTO enum source of truth") | código | DTO, baixa do AP | [OBS ✔] `SA/models/Payable.model.ts:142-150` |
| `RECEIPT_METHOD_ACCOUNTS` (as mesmas 4 chaves e contas) + `PROVIDER_BALANCE_METHOD` | código | DTO, baixa do AR | [OBS ✔] `SA/models/Receivable.model.ts:61-76` |
| `WITHHOLDING_METHOD = 'NONE'` e `WITHHOLDING_KIND`, fora do mapa | código | baixa de retenção | [OBS ✔] `Payable.model.ts:124-130`; `WithholdingService.ts:270` |
| comentário do schema: `method // Cash \| Pix \| TED \| Boleto`, `kind` com default `PAYMENT` | — | quem lê o schema | [OBS ✔] schema:1344, :1349 |
| contrato gerado do front (corpo de escrita), já com `ProviderBalance` | gerador | serviços do front | [OBS ✔] `M/types/contracts/accounting/ReceivableDto.gen.ts:18` |
| tipos de **resposta** escritos à mão: `PaymentMethod`, `ReceiptMethod` (4 valores), `PayablePayment` sem `kind` | código | painéis | [OBS ✔] `accountsPayable.service.ts:28`, `:33-46`; `accountsReceivable.service.ts:33`, `:38-51` |

- **Fonte da verdade pretendida:** os mapas dos models, por declaração [OBS ✔] `Payable.model.ts:149`.
- **Sincronização:** nenhuma entre os tipos de resposta do front e o servidor; o contrato gerado cobre só o corpo de escrita.
- **Divergência já existente:** (1) o servidor grava recibos com `method = 'NONE'` (retenção) e `'ProviderBalance'`, que não cabem
  no tipo de resposta do front; (2) `PayablePayment` do front não tem `kind`; (3) o front declara `counterpartyId: string | null`,
  "nullable" [OBS ✔] `accountsPayable.service.ts:54-55`, e a coluna é `String` não nula [OBS ✔] schema:1283.
- **Consequência visível:** o histórico de pagamentos mostra o valor cru, `{p.method}` [OBS ✔] `AccountsPayablePanel.tsx:88`;
  `AccountsReceivablePanel.tsx:91`. Uma baixa de retenção aparece com a forma "NONE" [INF: supõe que a leitura do título inclui as
  baixas de `kind = WITHHOLDING`; o filtro do `include` não foi lido].

## SOT-03 Estoque valorado: posição atual, razão de movimentos e conta-controle

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `InventoryItem.qtyOnHand` e `totalValueCents` ("CURRENT SNAPSHOT") | serviço de estoque, na tx | tie-out, telas | [OBS ✔] schema:1567-1569, :1578-1579 |
| Σ `StockMovement.qtyDelta` e `valueCentsDelta` ("append-only razão") | serviço de estoque | idempotência | [OBS ✔] schema:1591-1597, :1603-1604 |
| saldo da conta `ESTOQUES_CODE` no razão | `postEntry` | tie-out | [OBS ✔] `TieOutDiagnosticService.ts:224-229` |

- **Fonte da verdade pretendida:** o schema declara a igualdade tripla `Σ valueCentsDelta == totalValueCents == saldo` [OBS ✔]
  schema:1592-1593, e chama `totalValueCents` de "source-of-truth of the moving average" [OBS ✔] schema:1579.
- **Sincronização:** posição e movimento gravados juntos [INF: do comentário; o serviço não foi lido]. O tie-out confere posição
  contra razão [OBS ✔] `TieOutDiagnosticService.ts:224-229`. Conferência posição contra Σ movimentos: não localizada (busca por
  `_sum` de `valueCentsDelta` em `S/`, sem resultado).
- **Divergência já existente:** nenhuma observada. **Consequência:** uma posição que se afaste dos próprios movimentos só aparece
  se também se afastar do razão.

## SOT-04 Saldo de pacote pré-pago: coluna mantida, log de movimentos e passivo

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `CustomerPackageBalance.balanceCents` ("maintained (not recomputed)") | serviço de pacotes, na tx | checagem de suficiência | [OBS ✔] schema:1186-1190, :1198 |
| Σ `PackageBalanceMovement.deltaCents` com sinal por `kind` ("source of truth for idempotency and audit") | serviço de pacotes | idempotência | [OBS ✔] schema:1210-1223 |
| saldo da conta de pacotes pré-pagos no razão (o saldo "mirrors the liability account") | `postEntry` | relatórios | [OBS ✔] schema:1177-1179; `SA/fixtures/ChartOfAccountsFixture.ts:255` |

- **Fonte da verdade pretendida:** o log, para auditoria; a coluna, para a regra `>= 0` [OBS ✔] schema:1187-1190.
- **Sincronização:** mesma tx [INF: do comentário]. Conferência coluna contra Σ log: não localizada (busca por `_sum` de `deltaCents`).
  Conferência contra o passivo: o tie-out tem 4 verificações e nenhuma é a de pacotes [OBS ✔] `TieOutDiagnosticService.ts:62`.
- **Divergência já existente:** nenhuma observada. **Consequência:** o saldo que o cliente consome pode se afastar do passivo
  contábil sem nenhum diagnóstico que mostre [INF].

## SOT-05 `entryId` gravado no recibo e no movimento

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `PayablePayment.entryId`, `ReceivableReceipt.entryId`, `StockMovement.entryId` ("denormalized convenience") | finalize, depois do `postEntry` | resposta da API; leitores do servidor não coletados | [OBS ✔] schema:1348, :1419, :1608; `PayableService.ts:804`; `accountsPayable.service.ts:43` |
| `JournalEntry` por `(sourceType, sourceId)` ("findEntryBySource is authoritative") | `postEntry` | reconciliação | [OBS ✔] schema:1264, :1348 |

- **Fonte da verdade pretendida:** a busca por origem, por declaração do schema.
- **Sincronização:** o lançamento é commitado antes de o `entryId` ser gravado [OBS ✔] `PayableService.ts:789-804`. Entre os dois o
  recibo tem `entryId` nulo com lançamento existente; a reconciliação fecha [OBS ✔] `PayableService.ts:796-799` (comentário).
- **Divergência já existente:** nenhuma observada. **Consequência:** só para um leitor que decida pelo `entryId` em vez da busca;
  nenhum foi localizado nesta varredura (leitores não coletados, ver Cobertura).

## SOT-06 Nome e identidade da contraparte no título

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `Payable.supplierName`, `Receivable.customerName` (snapshot, "never resolved … at read time") | criação do título | aging, conciliação, linhas em aberto | [OBS ✔] schema:1272, :1370; [OBS] `PayableService.ts:342`; `SA/services/NfeImportService.ts:166`; `ReceivableService.ts:164`; `SA/sync/bridges/CrmReceivableBridge.ts:127`; `outstandingLines.ts:64`, `:81`; `BankSettlementRepository.ts:183`, `:199` |
| `Counterparty.name` e `nameNormalized` (identidade) | `CounterpartyService` (criar, arquivar) | busca por nome | [OBS] `SA/services/CounterpartyService.ts:84-98`, `:128-166`; `SA/repositories/CounterpartyRepository.ts:41` |
| chave de negócio do título: `@@unique([userId, unitId, supplierName, documentNumber])` | — | deduplicação | [OBS ✔] schema:1323 |
| `counterpartyName` (nome do mesmo dado na resposta e no front) | mapeadores | telas | [OBS] `outstandingLines.ts:64`; [OBS ✔] `M/lib/services/bankSettlement.service.ts:53` |

- **Fonte da verdade pretendida:** o snapshot, para exibição histórica (decisão F1 citada no schema); o `Counterparty`, para a
  identidade [OBS ✔] schema:1283.
- **Sincronização:** nenhuma, por desenho. Não existe operação de renomear contraparte; arquivar troca o nome para a forma
  `deleted:…` e não toca os títulos [OBS] `CounterpartyService.ts:125-126`, `:146`.
- **Divergência já existente:** a deduplicação do título usa o nome cru; a identidade da contraparte usa o nome normalizado. Dois
  títulos do mesmo `counterpartyId` e do mesmo documento, com grafias diferentes do nome, não colidem [INF: das duas chaves; não
  reproduzido]. O mesmo dado tem quatro nomes: `supplierName`, `customerName`, `counterpartyName`, `Counterparty.name`.
- **Consequência visível:** título duplicado que a chave de negócio existia para barrar [INF].

## SOT-07 Chaves de escopo e de eixo copiadas para a linha filha

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `Posting.userId`/`unitId` ("denormalized for fast tenant-scoped groupBy") | criação do lançamento | balancete | [OBS ✔] schema:1017; [OBS] `SA/services/PostingService.ts:423-424`; `SA/services/EntryApprovalService.ts:459` |
| `JournalEntrySource.userId`, `AccountingDataExchangeRow.userId` | criação | leitura escopada | [OBS ✔] schema:1162, :994; [OBS] `SA/repositories/SourceProvenanceRepository.ts:48`; `SA/services/DataExchangeImportService.ts:188` |
| `AccountingReviewFinding.userId` ("cópia do escopo da revisão") | criação, **a partir do escopo da requisição** | leitura sem join | [OBS ✔] schema:2903; [OBS] `SA/services/AccountingReviewService.ts:218-223` |
| `PostingDimension.definitionId` ("== value.definitionId") | criação | agrupamento por eixo | [OBS ✔] schema:1503; [OBS] `SA/services/dimensionTagging.ts:56`; `PostingService.ts:437` |
| `LalurParteBMovement.codTributo` ("DERIVADO da conta") | criação | geração da ECF | [OBS ✔] schema:3031; `SA/services/LalurService.ts:756`; [OBS] `SA/services/SpedEcfRealGenerationService.ts:413` |

- **Fonte da verdade pretendida:** a linha pai (lançamento, revisão, valor de dimensão, conta da Parte B).
- **Sincronização:** as cópias são gravadas na criação e ficam iguais porque nenhum `update` do campo de origem foi localizado
  [INF: da ausência de `update` nas buscas]. Não há guarda que declare o campo de origem como imutável.
- **Divergência já existente:** nenhuma observada. **Consequência:** um `update` futuro da origem deixaria a cópia para trás, em
  consultas de balancete e de ECF, sem erro.

## SOT-08 Cópias de cadastro em linhas de apuração e de cobrança

| Local | Origem | Evidência | Regrava quando a origem muda? |
|---|---|---|---|
| `TaxAssessment.regime` ("cópia do perfil") | `CompanyFiscalProfile.regime` | [OBS ✔] schema:3307; [OBS] `SA/services/TaxAssessmentService.ts:514` | não localizado |
| `AccountantAssignment.crcNumber`/`crcUf` ("snapshot … imutável na linha") | `AccountingContact` (editável) | [OBS ✔] schema:3155, :3166-3167; [OBS] `SA/services/AccountantAssignmentService.ts:112`; `SA/services/AccountingContactService.ts:147-152` | não; a revisão compara com o snapshot [OBS] `AccountingReviewService.ts:135` |
| `FixedAsset.annualRateBp` ("SNAPSHOT no create — nunca recalculado") | `DepreciationRate` | [OBS ✔] schema:2697; [OBS] `SA/services/FixedAssetService.ts:95-114` | não, por desenho |
| `ReferentialMapping.label` ("snapshot denormalizado por versão") | catálogo referencial | [OBS ✔] schema:775; [OBS] `SA/services/ReferentialMappingService.ts:243-250` | não localizado |
| `AccountingDeliveryLog.periodStart`/`periodEnd` ("COPIADO do job de origem") | job de ECD/ECF | [OBS ✔] schema:2821; [OBS] `SA/services/AccountingDeliveryService.ts:221-222` | não localizado |
| `CustomerPackageBalance.expiresAt` ("Copied from the catalog at credit time") | catálogo de pacotes (DynamicTable) | [OBS ✔] schema:1199 | escrita não coletada |
| `CollectionCharge.counterpartyId` ("copiado do título na criação") | `Receivable.counterpartyId` | [OBS ✔] schema:3270; [OBS] `CollectionChargeService.ts:167` | não localizado |
| `CollectionCharge.payerSnapshotJson` ("PII — fora do AuditEvent") | formulário do pagador | [OBS ✔] schema:3281; [OBS] `CollectionChargeService.ts:172` | **leitor não localizado** (só o tipo e a escrita) |
| `ProfitDistributionEvent.taxId` ("cópia do taxId do sócio") e `competencia` ("derivada de dataEvento") | `Partner.taxId`; `dataEvento` | [OBS ✔] schema:2121, :2124; [OBS] `SA/services/ProfitDistributionService.ts:186-189`, `:356-358` | não; e o sócio é editável [OBS] `SA/services/PartnerService.ts:95-99` |
| `Partner.tipoPessoa` ("derivado do tamanho do taxId") | `Partner.taxId` | [OBS] schema:2009; `PartnerService.ts:177` | **sim**: `toData` recalcula em toda escrita [OBS] `PartnerService.ts:95` |

- **Fonte da verdade pretendida:** em todas, o schema declara a cópia como fotografia do momento. É decisão registrada, não acidente.
- **Divergência já existente:** nenhuma observada. Dois pontos fogem do padrão "fotografia deliberada": (1) a soma mensal de lucros
  distribuídos é por `taxId` copiado [OBS] `ProfitDistributionService.ts:120`, `:151`, e o `taxId` do sócio pode ser corrigido depois,
  o que parte a soma em dois CPFs [INF]; (2) `payerSnapshotJson` guarda dado pessoal e nenhum leitor foi localizado.
- **Consequência visível:** (1) limite ou retenção calculado sobre uma soma mensal incompleta [INF]; (2) dado pessoal retido sem uso.

## SOT-09 Saldos da Parte B do e-Lalur materializados no fechamento

| Local | Quem escreve | Quem lê | Evidência |
|---|---|---|---|
| `LalurParteBBalance` (uma linha por conta e período fechado) e `LalurParteBClosing.balancesSha256` | fechamento da Parte B | geração da ECF, diagnóstico | [OBS ✔] schema:3063, :3073; [OBS] `LalurService.ts:1145-1149` |
| movimentos da Parte B (`LalurParteBMovement`), de onde o saldo se recalcula | usuário e fechamento | fechamento, diagnóstico | [OBS ✔] `LalurService.ts:740-767` |

- **Fonte da verdade pretendida:** os movimentos; o materializado é a fotografia auditável do fechamento.
- **Sincronização:** existe e é explícita: `diagnoseYear` compara materializado com recalculado, campo a campo, e a geração recusa
  quando há divergência [OBS ✔] `LalurService.ts:1196-1197`, `:1217-1254`. O `balancesSha256` não é refeito no diagnóstico [OBS].
- **Divergência possível:** criar movimento em período já fechado não é barrado: `createMovement` só chama `assertPeriodoDoAno`,
  sem consultar o fechamento [OBS ✔] `LalurService.ts:740-767`.
- **Consequência visível:** o operador lança num trimestre fechado sem aviso e só descobre na geração da ECF, que recusa.

## SOT-10 Totais e contadores gravados ao lado das linhas que os explicam

| Local | De onde se calcula | Evidência |
|---|---|---|
| `AccountingDataExchangeJob.totalRows` | contagem de `AccountingDataExchangeRow` | [OBS ✔] schema:941; [OBS] `DataExchangeImportService.ts:175`, `:187-188` |
| `FiscalDocument.currentAttemptNo` | maior `FiscalDocumentAttempt.attemptNo` | [OBS ✔] schema:2379; [OBS] `SA/repositories/FiscalDocumentRepository.ts:217`; `SA/services/NfceContingenciaService.ts:145-155` |
| `AccountingDeliveryLog.attemptCount` | nada (só o contador) | [OBS ✔] schema:2826; [OBS] `AccountingDeliveryService.ts:226`, `:292`, `:560` |
| `SimplesApuracao.totalCalculadoCents` | o mesmo número dentro do JSON `memoria`, de onde os leitores o tiram | [OBS ✔] schema:3615; [OBS] `SA/services/SimplesApuracaoService.ts:430`, `:433-437`, `:777`, `:1166` |

- **Fonte da verdade pretendida:** não declarada. **Sincronização:** total e linhas gravados na mesma chamada; um só escritor
  localizado por coluna. **Divergência já existente:** nenhuma observada. **Consequência:** nenhuma hoje.

---

# Parte B: regra ou constante repetida no servidor (piso d)

## SOT-11 Conversão de reais para centavos

| Local | Regra | Evidência |
|---|---|---|
| `reaisToCents` | `Math.round(x × 100)`; ausente ou lixo vira 0 | [OBS ✔] `S/lib/saleLine.ts:15-24` |
| `centsFromReais` (variante 1) | mesma conta; não finito, não seguro ou `<= 0` lança erro; **sem** teto `MAX_CENTS` | [OBS ✔] `S/features/accountingBinding/interpreter/money.ts:35-47` |
| `assertCentsInRange` (variante 2) | inteiro seguro, `> 0`, `<= MAX_CENTS` | [OBS ✔] `money.ts:50-61` |
| conta escrita no sítio, 14 pontos de dinheiro | `Math.round(amount * 100)` | [OBS] `SA/sync/mappers/SaleSettledMapper.ts:58`; `SaleReturnedMapper.ts:38`; `SalePackageSoldMapper.ts:34`; `SaleFinalizedMapper.ts:38`; `SA/sync/bridges/SalePackageSoldBridge.ts:104`; `CrmReceivableBridge.ts:247`; `S/jobs/accountingSyncReconcile.job.ts:1281`, `:1408`; `S/features/sales/services/RegisterPaymentService.ts:163`; `SA/services/ReceitaFiscalService.ts:51`; `ReceitaFiscalRecebimentoService.ts:40`; `FiscalDocumentEmissionService.ts:503`; `S/features/packages/services/PackageAcceptanceService.ts:165`; `SA/dtos/NfePayloadDto.ts:220` |
| front | a mesma conta, por linha de venda | [OBS] `M/features/dashboard/category-views/finance/utils/packageSale.ts:28`; `…/hooks/sales/useSalesCreateForm.ts:209`, `:255` |

- **Fonte da verdade pretendida:** não determinável pelo código. O próprio módulo registra a divergência como pendente de decisão:
  "DIVERGÊNCIA DE TETOS PRESERVADA … NÃO unificar sem decisão do dono" [OBS ✔] `money.ts:20-24`. Vai para **Q-07**.
- **Divergência já existente:** valor inválido vira 0 num lugar e erro em outro; o teto de persistência vale só numa variante.
- **Consequência visível:** o mesmo valor de venda pode ser aceito por um caminho e recusado por outro.

## SOT-12 Validação de data sem hora (`AAAA-MM-DD`) e de competência (`AAAA-MM`)

| Local | Regra | Evidência |
|---|---|---|
| `isValidDateOnly` | regex **e** conferência de calendário (ida e volta por `toISOString`) | [OBS] `SA/models/dates.ts:14-17` |
| 9 sítios do servidor só com a regex | aceitam `2026-02-30` | [OBS ✔] `SA/dtos/FiscalCertificateDto.ts:14`, `:21-22`; `SA/dtos/IbsCbsAssessmentDto.ts:74`; [OBS] `S/features/sectorKits/dtos/KitInstallationDto.ts:40`; `SA/models/ibsCbsCompetencia.ts:22`; `SA/models/issCompetencia.ts:32`; `SA/dtos/DfeSignerDto.ts:11`; `SA/dtos/DpsPayloadDto.ts:54`; `SA/dtos/PscCredentialDto.ts:30`; `SA/models/taxAssessmentRastreio.ts:11` |
| 5 sítios de competência só com `^\d{4}-\d{2}$` | aceitam mês 13 | [OBS] `issCompetencia.ts:16`; `S/features/accountingBinding/dtos/ActivateDefaultBindingDto.ts:48`; `SA/dtos/SimplesDto.ts:196`; `SA/models/taxOptimizationReport.ts:39`; `WithholdingService.ts:620` |
| front, 6 sítios com a regex | idem | [OBS] `MA/lib/simplesForms.ts:19`; `MA/lib/legalParameters.ts:85`; `M/features/crm/lib/dates.ts:43`; `M/features/dashboard/shared/utils/formatters.ts:134`, `:177`; `…/finance/utils/periodFilters.ts:8` |
| `toDateOnly`, duas definições | corpos não comparados | [OBS] `SA/models/AccountingDelivery.model.ts:136`; `SA/services/BankSettlementService.ts:119` |

- **Fonte da verdade pretendida:** `isValidDateOnly`, citada no schema como a validação dos campos de data [OBS ✔] schema:1276, :1345.
- **Divergência já existente:** a regra forte e a regra fraca convivem. O que cada sítio fraco faz depois com a data não foi lido.
- **Consequência visível:** data impossível aceita na borda e rolada para o mês seguinte por `new Date` [INF: comportamento do
  `Date` do JavaScript; não reproduzido em cada sítio].

## SOT-13 Lista das 27 UFs

- Quatro cópias: `UFS` [OBS ✔] `SA/dfe/sefaz/sefazConfig.ts:17`; `UF_CODES` [OBS ✔] `SA/dtos/SpedEcdDto.ts:28`; `UF_CODES` [OBS ✔]
  `SA/models/AccountingContact.model.ts:145`; `UF_CODES` [OBS ✔] `MA/components/SpedGenerationPanel.tsx:40`.
- **Fonte pretendida:** não declarada. **Sincronização:** nenhuma. **Divergência:** não comparadas valor a valor além da primeira
  linha, que é igual nas quatro. **Consequência:** nenhuma hoje.

## SOT-14 Lista de regimes tributários

- Cinco listas no servidor e uma no front [OBS]: `REGIMES_EMPRESA` (MEI, SIMPLES, PRESUMIDO, REAL) `SA/models/regimeEmpresa.ts:10`;
  `REGIMES_TRIBUTARIOS` (SIMPLES, PRESUMIDO, REAL) `SA/dtos/FiscalProfileDto.ts:24`; `REGIMES_SIMULADOS` (os mesmos três)
  `SA/dtos/TaxSimulationDto.ts:57`; `REGIMES_CONTRAPARTE` (8 valores) `SA/models/retencaoParams.ts:24`; comentário do schema
  "PRESUMIDO | REAL" [OBS ✔] schema:3307; front `REGIMES` (os quatro + `NAO_SEI`)
  `M/features/interview/components/AiInterviewSetup/FiscalQuestion.tsx:15`.
- **Fonte pretendida:** não declarada; os subconjuntos são legítimos (cada tela ou cálculo aceita um recorte), mas nenhum é
  escrito como recorte de outro. **Divergência:** nenhuma observada. **Consequência:** um regime novo exige lembrar das seis.

## SOT-15 Meios de pagamento da venda

| Local | Conteúdo | Evidência |
|---|---|---|
| opções do campo no preset de vendas | 5 valores | [OBS ✔] `S/features/dynamicTables/presets/fields/select/SelectPresets.ts:44` |
| enum do DTO de pagamento | os mesmos 5 | [OBS ✔] `S/features/sales/dtos/RegisterPaymentDto.ts:21` |
| mapa meio → conta contábil | chaves por literal | [OBS ✔] `SaleSettledMapper.ts:40-42` |
| mapa meio → `tPag` da NF-e | 4 chaves; `Package Balance` recusado por nome | [OBS ✔] `SA/models/nfeMontagem.ts:43-51` |
| `MEIOS_CARTAO`, três definições | `Debit Card`, `Credit Card` | [OBS] `ReceitaFiscalRecebimentoService.ts:9`; `SA/services/SimplesRegistroCaixaService.ts:17`; `SimplesApuracaoService.ts:188` |
| literais soltos | `'Package Balance'` | [OBS ✔] `accountingSyncReconcile.job.ts:1745`, `:2241`; `RegisterPaymentService.ts:72` |
| papéis do binding | `caixa-por-metodo:<meio>` | [OBS ✔] `S/features/accountingBinding/fixtures/saleBinding.ts:124` |
| front | lista à mão sobre o tipo gerado | [OBS ✔] `M/lib/services/sales.service.ts:22-30`; `…/components/sales/SaleActionModals.tsx:79` |

- **Fonte da verdade pretendida:** não determinável: o preset é o que o usuário vê e o DTO é o que o servidor aceita.
- **Sincronização:** nenhuma; nenhum teste que amarre as chaves dos mapas à lista foi localizado.
- **Divergência já existente:** nenhuma nos valores. O mesmo conceito muda de grafia entre módulos: `'Pix'` na venda e no AP/AR,
  `'PIX'` na cobrança [OBS ✔] `SA/models/CollectionCharge.model.ts:12`; `'Boleto'` no AP/AR e `'BOLETO'` na cobrança.
- **Consequência visível:** um meio novo no preset sem entrada no mapa de contas trava a liquidação contábil da venda [INF: o mapa
  é fechado e recusa meio desconhecido, `SaleSettledMapper.ts:71`].

## SOT-16 Códigos do plano de contas

| Local | Conteúdo | Evidência |
|---|---|---|
| constantes `*_CODE` (4 níveis) | `BANCO_CODE = '1.1.1.01'`, `CAIXA_CODE = '1.1.1.02'`, `CLIENTES_A_RECEBER_CODE = '1.1.2.03'`, `ESTOQUES_CODE = '1.1.3.01'`, `FORNECEDORES_A_PAGAR_CODE = '2.1.2.01'`, `PACOTES_PRE_PAGOS_CODE = '2.1.1.01'` | [OBS ✔] `ChartOfAccountsFixture.ts:217-255` |
| lista antiga (3 níveis) e mapa de migração, no mesmo arquivo | `'1.1.3'` Caixa, `'1.1.5'` Clientes, `'1.1.6'` Estoques | [OBS ✔] `ChartOfAccountsFixture.ts:142-143`, `:153-161` |
| o código `'3.1'` com dois nomes fora da fixture | `CRM_REVENUE_ACCOUNT_CODE`, `SERVICO_ACCOUNT_CODE` | [OBS ✔] `CrmReceivableBridge.ts:50`; `SA/services/receitaBrutaPorAtividade.ts:20` |
| fixtures de binding com os códigos de 3 níveis, traduzidos por `bindingPosL8` | `SALE_CHART_SNAPSHOT` | [OBS ✔] `saleBinding.ts:5`, `:40-48`; `S/features/accountingBinding/fixtures/clinicBinding.ts:25-30` |
| comentários que citam os códigos antigos | "Caixa (`1.1.3`) … Banco (`1.1.1`)", "1.1.5 Clientes a Receber", "1.1.6 Estoques", "D 2.1.2" | [OBS ✔] `Payable.model.ts:136-137`; `Receivable.model.ts:54-56`; `SaleSettledMapper.ts:20-22`; `TieOutDiagnosticService.ts:24`; `SA/services/AgingReportService.ts:99`, `:132`, `:216`; schema:1179, :1262, :1360-1361, :1562 |
| prefixos de conta escritos no relatório | `['2.2', '2.1.7.01', '2.1.7.02']` | [OBS ✔] `SA/services/CashFlowReportService.ts:36` |

- **Fonte da verdade pretendida:** as constantes da fixture ("lookup por código, nunca id") [OBS ✔] `TieOutDiagnosticService.ts:24-27`.
- **Sincronização:** o código usa as constantes; os comentários e o schema ficaram na numeração anterior.
- **Divergência já existente:** o comentário diz `1.1.3` para o Caixa e a constante vale `1.1.1.02`; idem para as demais.
- **Consequência visível:** quem lê o schema ou o comentário (pessoa ou agente) procura a conta errada no plano.

## SOT-17 Caches em memória do servidor

| Cache | Preenchimento | Invalidação | Evidência |
|---|---|---|---|
| linhas legais publicadas | boot e depois de publicar ou revogar (`aquecer`) | reaquecimento explícito; a função `invalidateLegalParameterCache` não tem chamador | [OBS ✔] `S/features/legalParameters/services/legalParameterCache.ts:3-30`; `LegalParameterService.ts:141-144`, `:284`, `:308`; `S/server.ts:45` |
| KPI por usuário, TTL de 5 min | leitura de analytics | `invalidate(userId)` nas escritas de DynamicTable e no provisionamento | [OBS ✔] `S/features/analytics/services/KpiCacheService.ts:33`, `:49`; `AnalyticsService.ts:63-64`, `:93`, `:176`; `S/features/integration/services/DynamicTableWriteEffects.ts:17`, `:21`; `S/features/onboarding/services/SystemProvisioningService.ts:171` |
| RPN de expressão | por expressão | não precisa: função pura do texto | [OBS] `S/features/analytics/core/engine/ExpressionEvaluator.ts:13`, `:112-115` |

- **Fonte pretendida:** o banco. **Divergência possível:** o cache de KPI só é invalidado por escrita de DynamicTable; se algum
  KPI lê tabela Prisma (títulos, lançamentos), a escrita lá não invalida e o número fica até 5 min atrasado [INF: os processadores
  de KPI não foram lidos]. **Consequência:** painel defasado por alguns minutos, no pior caso.

---

# Parte C: entre o servidor e o front (piso c, d, e)

## SOT-18 Uniões de status e enum escritas à mão no front

O front tem 122 arquivos de contrato gerado (`M/types/contracts/**/*.gen.ts`) para o **corpo de escrita**, e 320 `export type` ou
`export interface` escritos à mão em `M/lib/services/*.ts` para as **respostas** (contagens por comando). As uniões de status
ficam no segundo grupo. O tema A listou os mapas e literais na tela (SM-68, F-68.1); aqui está a comparação de valores.

| União do front | Constante do servidor | Igual? | Evidência |
|---|---|---|---|
| `FiscalDocumentStatus`, 6 valores | `FISCAL_DOCUMENT_STATUSES`, 9 valores | **não**: faltam `PENDING_SIGNATURE`, `CONTINGENCY`, `CANCEL_ANALYSIS` | [OBS ✔] `M/lib/services/dfe.service.ts:51`; `SA/repositories/IFiscalDocumentRepository.ts:18-28`; o contrato gerado já tem os 9: `M/types/contracts/accounting/FiscalDocumentDto.gen.ts:16` |
| `PayableStatus`, 6 | `PAYABLE_STATUSES`, 6 | sim | [OBS ✔] `accountsPayable.service.ts:27`; `Payable.model.ts:21` |
| `ReceivableStatus`, 5 | `RECEIVABLE_STATUSES`, 5 | sim | [OBS ✔] `accountsReceivable.service.ts:29`; `Receivable.model.ts:15` |
| `CHARGEABLE_RECEIVABLE_STATUSES` (front) | a mesma lista no model da cobrança e `RECEIVABLE_OUTSTANDING_STATUSES` | sim, 3 cópias | [OBS ✔] `accountsReceivable.service.ts:32`; `CollectionCharge.model.ts:39`; `Receivable.model.ts:26` (par do servidor: F-03.2 do tema A) |
| `CollectionChargeStatus`, 9 ("à mão, transcrita") | `COLLECTION_CHARGE_STATUSES`, 9 | sim | [OBS] `M/lib/services/collectionCharges.service.ts:25-34`; [OBS ✔] `CollectionCharge.model.ts:16-26` |
| `PaymentAccountStatus`, 4 | `PAYMENT_ACCOUNT_STATUSES`, 4 | sim | [OBS] `M/lib/services/paymentAccounts.service.ts:27`; [OBS ✔] `SA/models/PaymentAccount.model.ts:20` |
| `PeriodStatus`, 4 | `PeriodStatusEnum`, 4 | sim | [OBS] `M/lib/services/accounting.service.ts:243`; [OBS ✔] `SA/dtos/PostingDto.ts:287` |
| `LegalParameterStatus`, 3 | `LEGAL_PARAMETER_STATUS`, 3 | sim | [OBS] `M/lib/services/legalParameters.service.ts:15`; [OBS ✔] `S/features/legalParameters/models/legalParameter.ts:99` |
| `DeliveryStatus`, `FixedAssetStatus`, `DimensionStatus`, `ReviewStatus`, `AssignmentStatus` | constantes de mesmo conteúdo | sim | [OBS] `M/lib/services/accountingDelivery.service.ts:23`; `fixedAssets.service.ts:36`; `dimensions.service.ts:26`; `accountingReview.service.ts:26`; `accountantAssignments.service.ts:21`; [OBS ✔] `SA/models/AccountingDelivery.model.ts:19`; `FixedAsset.model.ts:10`; `Dimension.model.ts:13`; `ledgerStatus.ts:25`, `:32` |
| `JournalEntryStatus`, 5 | não há constante completa no servidor | não comparável | [OBS] `accounting.service.ts:96`; F-16.2 do tema A |

- **Fonte da verdade pretendida:** a constante do servidor (zona proibida: os literais persistidos não mudam).
- **Sincronização:** nenhuma para as respostas. Quando o servidor ganha um status, nada falha no front.
- **Divergência já existente:** `FiscalDocumentStatus`. Fora do contrato gerado, os três literais ausentes não aparecem em nenhum
  arquivo de produção do front (busca em `M/`, [OBS ✔]).
- **Consequência visível:** documento fiscal aguardando assinatura, em contingência ou em análise de cancelamento chega à tela com
  um status que os mapas de rótulo e de cor não conhecem [INF: o que a tela mostra no caso não foi lido].

## SOT-19 Papéis de usuário

- Três definições [OBS ✔]: enum do banco com `USER`, `ADMIN`, `PLATFORM_ADMIN` (schema:228-231); enum TypeScript do servidor com
  `USER`, `ADMIN`, descrito como "the source of truth for user roles" (`S/features/users/models/User.model.ts:1-8`); o CLI usa o
  enum do Prisma para o terceiro papel (`S/jobs/grantPlatformAdminCli.ts:17`). No front [OBS]: `Role = 'USER' | 'ADMIN'` e
  `SessionRole = Role | 'PLATFORM_ADMIN'` (`M/types/Role.ts:2`, `:8`).
- Literais de comparação [OBS]: `S/middleware/auth.ts:167`, `:176`; `S/controllers/referentialCatalogController.ts:37`;
  `M/components/layout/Navbar.tsx:206`; `MA/components/CompliancePanel.tsx:380`; `MA/components/LegalParametersPanel.tsx:47`.
- **Divergência já existente:** o enum que se declara fonte da verdade tem 2 dos 3 papéis. **Consequência:** quem lê o model conclui
  que não existe administrador de plataforma. O efeito sobre autorização é do tema F e não foi avaliado aqui.

## SOT-20 Limites do DTO repetidos como constante no front

| Constante do front | Limite no servidor | Igual? | Evidência |
|---|---|---|---|
| `MAX_MEASURES 4`, `MAX_DIMENSIONS 2`, `MAX_FILTERS 10`, `MAX_LIMIT 500`, `MAX_JOINS 2`, `MAX_JOIN_ALIAS 40` | `.max(4)`, `.max(2)`, `.max(10)`, `.max(500)`, `.max(2)`, `.max(40)` | sim | [OBS] `M/features/crm/lib/reportBuilder.ts:54-60`; [OBS ✔] `S/features/crm/dtos/CrmReportDto.ts:61`, `:92-99` (o `.max(40)` da linha 61 foi lido sem o contexto do campo; a correspondência com o alias de join é [INF]) |
| `MAX_PARCELAS 50`, `MAX_LINHAS_DEFIS 100` | `.max(50)`, `.max(100)` | sim | [OBS] `simplesForms.ts:169`, `:205`; [OBS ✔] `SimplesDto.ts:55`, `:373-376` |
| `MIN_ACCESS_TOKEN 20`, `MIN_WEBHOOK_SECRET 16`, `MAX_LABEL 80` | `.min(20)`, `.min(16)`; o limite do rótulo não foi localizado | sim nos dois primeiros | [OBS] `MA/components/PaymentProviderPanel.tsx:54-56`; [OBS ✔] `SA/dtos/PaymentAccountDto.ts:95-96` |
| `MAX_LINHAS 20`, `MAX_CODE 20`, `MAX_MESSAGE 500` | `.max(20)`, `.max(20)`, `.max(500)` | sim | [OBS] `MA/components/dfe/RejeicaoManualModal.tsx:15-17`; [OBS ✔] `SA/dtos/FiscalDocumentDto.ts:96-98` |
| `MAX_CENTS = 2_147_483_647` | `MAX_CENTS = 2_147_483_647` | sim | [OBS] `MA/lib/ecfY600.ts:107`; `SA/models/money.ts:20` |
| `RECEIVABLES_PER_PAGE 50` | `limit` com teto 200 e default 50 | compatível | [OBS ✔] `AccountsReceivablePanel.tsx:31-34`; [OBS] `SA/dtos/ReceivableDto.ts:151` |
| `MAX_MESSAGE_LENGTH 1000`, **duas vezes no front** | limite no servidor não localizado | não comparável | [OBS] `M/components/widgets/chat/hooks/useChatInput.ts:3`; `…/chat/components/ChatMessageInput.tsx:3` |
| `MAX_SIZE_BYTES` 25 MB (anexo de lead), `PAGE_SIZE 200` (tabela dinâmica) | não buscados no servidor | não comparável | [OBS] `M/features/crm/components/LeadAttachmentsPanel.tsx:17`; `M/lib/dynamicTableFetch.ts:14` |

- **Fonte pretendida:** o DTO Zod. **Sincronização:** nenhuma; o tipo gerado não carrega limite numérico. **Divergência:** nenhuma
  onde foi possível comparar. **Consequência de uma divergência futura:** o formulário aceita e o servidor devolve 400, ou o
  formulário barra o que o servidor aceitaria.

## SOT-21 Validação de CPF e limpeza de dígitos

- `isValidCpf` existe no servidor [OBS] `S/lib/cpf.ts:28` e no front, com o comentário "Mesmo algoritmo de `server/src/lib/cpf.ts`"
  [OBS] `MA/lib/ecfY600.ts:91-101`. Os invólucros do motor de tabelas tratam vazio como válido e delegam o dígito ao `lib`
  [OBS] `S/features/dynamicTables/utils/ValidationUtils.ts:12-14`, `:25-27`.
- `onlyDigits` tem duas definições idênticas no front [OBS] `ecfY600.ts:103`; `MA/components/PartnersSection.tsx:43`.
- CNPJ: o front não valida dígito; declara que isso é do servidor [OBS] `PartnersSection.tsx:46`; `simplesForms.ts:277`.
- **Fonte pretendida:** o servidor. **Divergência:** os dois corpos de `isValidCpf` não foram comparados linha a linha.

## SOT-22 Formatação de dinheiro e de data no front

- Dinheiro, quatro funções [OBS]: `formatCurrency` e `formatBRL` (`M/features/dashboard/shared/utils/formatters.ts:15`, `:27`);
  outra `formatBRL`, que devolve `'R$ 0,00'` para valor não numérico (`…/finance/utils/formatters.ts:19-21`); `formatCents`
  (`MA/lib/formatCents.ts:2`); `formatCurrency` do contexto de moeda (`M/lib/context/CurrencyContext.tsx:66-75`). Mais 14
  `new Intl.NumberFormat` escritos no sítio, em 10 arquivos.
- Data [OBS]: três `formatDate` (`…/shared/utils/formatters.ts:162`; `M/features/crm/lib/dates.ts:34-46`;
  `MA/lib/formatDate.ts:14`, que delega à primeira); duas `formatDateTime` locais (`MA/components/CollectionChargesList.tsx:23`;
  `MA/components/ReceivableChargesDrawer.tsx:25`); duas `normalizeChartData` (`…/hooks/analytics/useAnalyticsData.ts:19`;
  `useWidgetAnalyticsData.ts:17`).
- **Divergência já existente:** as duas `formatBRL` têm o mesmo nome e tratam valor ausente de formas diferentes [OBS: corpos
  copiados pela coleta, não reabertos]. **Consequência:** a mesma célula vazia aparece de um jeito numa tela e de outro noutra.

## SOT-23 Subtotal da venda calculado na tela

- No formulário: soma por linha com arredondamento a centavos em cada linha [OBS]
  `…/finance/hooks/sales/useSalesCreateForm.ts:209`, `:255`.
- No detalhe da venda: soma de `quantidade × preço` em ponto flutuante, sem arredondar [OBS ✔]
  `M/features/dashboard/category-views/finance/views/SalesView.tsx:131-136`.
- No servidor: a fronteira reais → centavos é `reaisToCents` por valor [OBS ✔] `S/lib/saleLine.ts:21-24`. O cálculo do total da
  venda no servidor não foi lido.
- **Fonte pretendida:** o total gravado na venda [INF]. **Divergência já existente:** duas fórmulas no front.
  **Consequência visível:** subtotal do detalhe diferente, em centavos, do total que o formulário mostrou e gravou [INF: depende
  de preço com mais de duas casas ou quantidade fracionária; não reproduzido].

## SOT-24 O contrato da API em quatro representações

- (1) DTO Zod no servidor; (2) `dtoShapeSnapshot`, de onde saem (3) os 122 `.gen.ts` do front, que não se editam à mão
  (`my-app/CLAUDE.md`, regra 8); (4) a documentação OpenAPI: 80 arquivos em `S/routes/docs/` escritos à mão e o
  `server/public/openapi.json` versionado (contagem e existência por comando [OBS ✔]).
- **Sincronização:** (1) → (2) → (3) é geração com gate. Para (4) existem `S/__tests__/openapi-paths.test.ts` e
  `S/__tests__/route-spec-wiring.test.ts` [OBS ✔: existência]; o que cada um confere não foi lido.
- **Divergência:** não medida. Os campos de resposta descritos em (4) são texto à mão (ex.: `paidCents` em
  `S/routes/docs/payables.paths.ts`, 4 ocorrências [OBS ✔]) e não saem do DTO [INF]. Vai para **Q-09**.

## SOT-25 Texto de interface no código e no arquivo de tradução

- 3.574 chamadas `t('chave', 'texto padrão')` com o texto literal, em 214 arquivos do front (contagem por regex [OBS ✔]). O mesmo
  texto está em `M/public/locales/pt/*.json`. Exemplo com os dois lados iguais [OBS ✔]:
  `MA/components/BankSettlementPanel.tsx:396` e `M/public/locales/pt/accounting.json:2004`. Os mapas `STATUS_LABEL` do tema A
  (F-68.1) são esse mesmo padrão [OBS ✔] `AccountsReceivablePanel.tsx:44-50`, `:66`.
- **Fonte pretendida:** o JSON; o literal é a rede de segurança quando o namespace não carrega. **Sincronização:** nenhuma entre
  literal e JSON [INF: o gate de paridade compara idiomas entre si, não o literal]. **Divergência:** não medida.

## SOT-26 Preferências guardadas no navegador

- Chaves de `localStorage` [OBS]: `theme` (`M/lib/hooks/useTheme.ts:10`, `:36`); `sidebar_collapsed`
  (`M/features/dashboard/DashboardSidebar.tsx:85`, `:92`); `lum-view-mode-people`, `lum-view-mode-planning`; colunas por tabela
  (`…/shared/hooks/useTableColumnControls.ts:130`, `:181`, remoção em `:199`); filtro aberto ou fechado
  (`…/shared/hooks/useFilterPersistence.ts:20`, `:31`); memória de mapeamento da NF-e (`MA/lib/nfeMappingMemory.ts:13`, `:24`).
- O servidor tem serviços de visão salva e de layout de painel [OBS ✔: existência] `M/lib/services/savedView.service.ts`;
  `M/lib/services/dashboardLayout.service.ts`. A relação entre as colunas guardadas no navegador e a visão salva no servidor não
  foi lida. Vai para **Q-10**.
- A memória de mapeamento da NF-e existe só no navegador: não é duplicação, mas some ao trocar de máquina.

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, justificada
pelo que o diff tocaria. Status inicial de todos: **aberto**.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-01.1 | regra duplicada e divergente | a tela calcula o saldo do título por Σ recibos ACTIVE; o servidor, por `paidCents`, e já devolve `remainingCents` | [OBS ✔] `AccountsReceivablePanel.tsx:393`, `:441`; `AccountsPayablePanel.tsx:348`; `PayableService.ts:134-138`; janela [INF] | UX: na janela do claim a tela envia o saldo cheio e recebe 400 | Correção | D2: só o front; troca a conta pelo campo da resposta | 2 | 2 | 1 | 4.00 | a tela lê `remainingCents` da resposta, e `sumActive` sai | aberto |
| F-18.1 | regra duplicada e divergente | `FiscalDocumentStatus` do front tem 6 dos 9 status do servidor | [OBS ✔] `dfe.service.ts:51`; `IFiscalDocumentRepository.ts:18-28`; `FiscalDocumentDto.gen.ts:16`; efeito na tela [INF] | UX: documento em contingência, aguardando assinatura ou em análise sem rótulo nem cor próprios | Correção | D3: rótulos novos visíveis | 2 | 2 | 1 | 4.00 | a união passa a derivar do contrato gerado e os mapas ganham os 3 status | aberto |
| F-02.1 | regra duplicada e divergente | tipos de resposta do AP/AR à mão e desatualizados: `method` sem `NONE` e `ProviderBalance`, recibo sem `kind`, `counterpartyId` anulável | [OBS ✔] `accountsPayable.service.ts:28`, `:33-46`, `:54-55`; `accountsReceivable.service.ts:33`; `Payable.model.ts:124-130`; schema:1283 | DX/AX: o tipo afirma 4 métodos e o dado traz 6; o compilador não avisa | Representação | D1: só tipo, nada em runtime | 2 | 2 | 1 | 4.00 | alinhar os tipos de resposta ao que o servidor grava (método derivado do contrato gerado, `kind` no recibo) | aberto |
| F-01.2 | regra duplicada e idêntica | a conta `amountCents − paidCents` está escrita em 9 sítios de 4 arquivos, além dos dois `withBalance` | [OBS ✔] `BankSettlementRepository.ts:146`, `:158`, `:180`, `:196`; `outstandingLines.ts:62`, `:79`; `TieOutDiagnosticService.ts:177`, `:195`; `CollectionChargeService.ts:153` | DX: mudar a definição de saldo (ex.: desconto) exige achar os 9 | Representação | D1: função interna, mesmo resultado | 1 | 2 | 1 | 2.00 | uma função de saldo em aberto no model de cada título, usada nos 9 sítios | aberto |
| F-01.3 | valor derivado armazenado sem recálculo | `paidCents` é "cache, nunca fonte de relatório oficial", mas é a única fonte de todos os leitores, e nada em produção confere com Σ ACTIVE | [OBS ✔] schema:1286; `TieOutDiagnosticService.ts:177`, `:195`; `outstandingLines.ts:62`; conferência não localizada | AX: o schema diz uma coisa e o código faz outra; divergência cache × log não aparece em diagnóstico | Produto | D3: linha nova no diagnóstico ou texto do schema | 2 | 2 | 2 | 2.00 | Q-01 | aberto |
| F-02.2 | regra duplicada e divergente | histórico de pagamentos mostra o `method` cru | [OBS ✔] `AccountsPayablePanel.tsx:88`; `AccountsReceivablePanel.tsx:91`; presença de `NONE` na lista [INF] | UX: baixa de retenção aparece com a forma "NONE" | Correção | D3: rótulo visível | 2 | 1 | 1 | 2.00 | rótulo para `NONE` e `ProviderBalance`, depois de F-02.1 | aberto |
| F-04.1 | valor derivado armazenado sem recálculo | saldo de pacote sem conferência contra o log e contra o passivo | [OBS ✔] schema:1186-1190; `TieOutDiagnosticService.ts:62`; buscas sem resultado | UX/AX: saldo do cliente e passivo contábil podem se afastar sem aviso | Produto | D3: verificação nova, visível | 2 | 2 | 2 | 2.00 | Q-01 | aberto |
| F-08.2 | cópia sem sincronização | `payerSnapshotJson` (dado pessoal) é gravado e nenhum leitor foi localizado | [OBS ✔] schema:3281; [OBS] `CollectionChargeService.ts:172`; leitor não localizado | AX: não se sabe para que o dado é retido | Produto | D4: remover é mudar o persistido (zona proibida: cobrança) | 1 | 2 | 1 | 2.00 | Q-05 | aberto |
| F-11.1 | regra duplicada e divergente | três regras de reais → centavos (lixo vira 0, lixo dá erro, teto só numa) e 14 contas escritas no sítio | [OBS ✔] `saleLine.ts:15-24`; `money.ts:20-24`, `:35-61`; lista em SOT-11 [OBS] | DX: o mesmo valor passa num caminho e falha noutro | Correção | D3: muda o que cada caminho aceita | 2 | 2 | 2 | 2.00 | Q-07 (o próprio arquivo pede decisão do dono) | aberto |
| F-12.1 | regra duplicada e divergente | data validada só por regex em 9 sítios do servidor e competência em 5, ao lado de `isValidDateOnly` | [OBS ✔] `FiscalCertificateDto.ts:14`, `:21-22`; lista em SOT-12 [OBS]; efeito [INF] | UX: `2026-02-30` aceito e rolado para março | Correção | D3: passa a responder 400 ao que hoje aceita | 2 | 2 | 2 | 2.00 | trocar a regex por `isValidDateOnly` sítio a sítio, cada um com teste-guarda | aberto |
| F-14.1 | regra duplicada e idêntica | `REGIMES_TRIBUTARIOS` e `REGIMES_SIMULADOS` são a mesma lista; nenhuma das 5 listas é recorte de outra | [OBS] `FiscalProfileDto.ts:24`; `TaxSimulationDto.ts:57`; `regimeEmpresa.ts:10` | DX: regime novo exige lembrar das 5 | Representação | D1: mesma lista, mesma forma no snapshot de DTO | 1 | 2 | 1 | 2.00 | as listas de 3 derivam de `REGIMES_EMPRESA` por filtro declarado | aberto |
| F-15.1 | constante repetida | `MEIOS_CARTAO` definido em 3 serviços | [OBS] `ReceitaFiscalRecebimentoService.ts:9`; `SimplesRegistroCaixaService.ts:17`; `SimplesApuracaoService.ts:188` | DX | Representação | D1 | 1 | 2 | 1 | 2.00 | uma definição, importada pelos três | aberto |
| F-15.2 | constante repetida | o vocabulário de meio de pagamento da venda está em 5 definições sem teste que as amarre | [OBS ✔] `SelectPresets.ts:44`; `RegisterPaymentDto.ts:21`; `SaleSettledMapper.ts:40-42`; `nfeMontagem.ts:43`; `sales.service.ts:24-30` | AX: não há resposta citável para "quais são os meios" | Representação | D1: só teste | 2 | 2 | 2 | 2.00 | teste que confere preset = enum do DTO e que todo meio tem linha (ou recusa nomeada) nos dois mapas | aberto |
| F-16.1 | cópia sem sincronização | comentários e schema citam os códigos de conta de 3 níveis; as constantes valem os de 4 | [OBS ✔] `Payable.model.ts:136-137`; `Receivable.model.ts:54-56`; `SaleSettledMapper.ts:20-22`; schema:1179, :1262, :1360-1361, :1562; `ChartOfAccountsFixture.ts:217-255` | AX: o agente procura `1.1.5` e a conta é `1.1.2.03` | Representação | D1: comentário (a parte do schema é zona proibida e precisa de liberação) | 2 | 2 | 2 | 2.00 | comentário cita o nome da constante, não o número | aberto |
| F-16.2 | constante repetida | o código `'3.1'` tem dois nomes fora da fixture | [OBS ✔] `CrmReceivableBridge.ts:50`; `receitaBrutaPorAtividade.ts:20` | DX | Representação | D1 | 1 | 2 | 1 | 2.00 | constante na fixture, importada pelos dois | aberto |
| F-18.2 | cópia sem sincronização | cerca de 20 uniões de status de resposta escritas à mão; nada falha quando o servidor ganha um status | lista em SOT-18; [OBS ✔] contagens | DX/AX: F-18.1 aconteceu sem nenhum sinal | Representação | D1: só tipo | 2 | 2 | 2 | 2.00 | onde o contrato gerado já expõe o enum, a união deriva dele; onde não expõe, comentário com arquivo:linha da constante | aberto |
| F-19.1 | regra duplicada e divergente | o enum `Role` que se declara fonte da verdade tem 2 dos 3 papéis do banco | [OBS ✔] `User.model.ts:1-8`; schema:228-231 | AX: quem lê o model não vê o administrador de plataforma | Representação | D1: comentário (papel é assunto do tema F) | 1 | 2 | 1 | 2.00 | comentário aponta o enum do schema; mudança de tipo fica para o tema F | aberto |
| F-20.1 | constante repetida | cerca de 15 limites de DTO repetidos como constante no front, hoje iguais | tabela em SOT-20 | DX: mudar o DTO não avisa o formulário | Representação | D1: comentário | 1 | 2 | 1 | 2.00 | cada constante do front cita arquivo:linha do limite no DTO | aberto |
| F-23.1 | regra duplicada e divergente | subtotal da venda com arredondamento por linha no formulário e sem arredondamento no detalhe | [OBS ✔] `SalesView.tsx:131-136`; [OBS] `useSalesCreateForm.ts:209`, `:255`; efeito [INF] | UX: centavos diferentes entre o formulário e o detalhe | Correção | D3: número visível muda | 2 | 1 | 1 | 2.00 | o detalhe usa a mesma função do formulário (ou o total gravado) | aberto |
| F-01.4 | cópia sem sincronização | o texto do tie-out do AP diz "(OPEN+PAYING)"; a lista de em aberto tem 3 status | [OBS ✔] `TieOutDiagnosticService.ts:205-206`; `Payable.model.ts:56` | UX: o diagnóstico descreve a soma errada | Correção | D3: texto devolvido pela API | 1 | 1 | 1 | 1.00 | texto montado a partir de `PAYABLE_OUTSTANDING_STATUSES` | aberto |
| F-02.3 | regra duplicada e idêntica | mapa método → conta igual no AP e no AR | [OBS ✔] `Payable.model.ts:142-147`; `Receivable.model.ts:61-66` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: o espelho AP × AR é decisão registrada (só o where-builder é compartilhado) | aberto |
| F-03.1 | valor derivado armazenado sem recálculo | posição de estoque sem conferência contra Σ movimentos | [OBS ✔] schema:1592-1593; busca sem resultado | AX | Produto | D3 | 2 | 1 | 2 | 1.00 | Q-01 | aberto |
| F-05.1 | cópia sem sincronização | `entryId` nulo com lançamento existente, entre dois commits | [OBS ✔] `PayableService.ts:789-804` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: o schema já declara a busca por origem como autoritativa | aberto |
| F-06.2 | mesmo conceito com nomes diferentes | `supplierName`, `customerName`, `counterpartyName`, `Counterparty.name` | SOT-06 | AX | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: o snapshot é decisão registrada (F1) | aberto |
| F-07.1 | cópia sem sincronização | chaves de escopo e de eixo copiadas ficam iguais só porque não há `update` da origem | SOT-07; [INF] | AX: a premissa não está escrita | Representação | D1: comentário | 1 | 1 | 1 | 1.00 | JSDoc no repositório de cada pai: o campo de origem não se altera | aberto |
| F-08.1 | cópia sem sincronização | `ProfitDistributionEvent.taxId` copiado; o `taxId` do sócio é editável e a soma do mês é pela cópia | [OBS ✔] schema:2121; [OBS] `ProfitDistributionService.ts:120`, `:151`; `PartnerService.ts:95-99`; efeito [INF] | UX: soma mensal partida em dois CPFs | Produto | D3 | 2 | 1 | 2 | 1.00 | Q-04 | aberto |
| F-08.3 | cópia sem sincronização | demais fotografias de cadastro (regime, CRC, taxa, rótulo, período, contraparte) | SOT-08 | — | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: declaradas no schema como fotografia do momento | aberto |
| F-09.1 | valor derivado armazenado sem recálculo | movimento da Parte B aceito em período fechado; a divergência só aparece na geração | [OBS ✔] `LalurService.ts:740-767`, `:1196-1197`, `:1217-1254` | UX: o erro chega tarde | Produto | D3: passaria a recusar ou a avisar | 2 | 1 | 2 | 1.00 | Q-06 | aberto |
| F-10.1 | valor derivado armazenado sem recálculo | totais e contadores ao lado das linhas | SOT-10 | — | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: um escritor por coluna, gravado junto | aberto |
| F-12.2 | regra duplicada e idêntica | `toDateOnly` definido duas vezes | [OBS] `AccountingDelivery.model.ts:136`; `BankSettlementService.ts:119` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | comparar os corpos; se iguais, uma definição em `models/dates.ts` | aberto |
| F-13.1 | constante repetida | lista de UF em 3 arquivos do servidor e 1 do front | SOT-13 | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | uma lista no servidor, importada pelos três | aberto |
| F-17.1 | cache sem invalidação | `invalidateLegalParameterCache` sem chamador; o cabeçalho diz "invalidado" e o mecanismo é reaquecer | [OBS ✔] `legalParameterCache.ts:3-5`, `:28-30`; `LegalParameterService.ts:284`, `:308` | AX | Representação | D1 | 1 | 1 | 1 | 1.00 | comentário descreve o reaquecimento; função morta sai | aberto |
| F-17.2 | cache sem invalidação | cache de KPI invalidado só por escrita de DynamicTable | [OBS ✔] `DynamicTableWriteEffects.ts:17`, `:21`; alcance [INF] | UX: painel até 5 min atrasado, se houver KPI sobre tabela Prisma | Correção | D2 | 2 | 1 | 2 | 1.00 | Q-08: primeiro confirmar se existe KPI que lê tabela Prisma | aberto |
| F-20.2 | constante repetida | `MAX_MESSAGE_LENGTH` duas vezes no chat do front | [OBS] `useChatInput.ts:3`; `ChatMessageInput.tsx:3` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | uma constante, importada pela outra | aberto |
| F-21.1 | regra duplicada e idêntica | `isValidCpf` no servidor e no front | [OBS] `cpf.ts:28`; `ecfY600.ts:91-101` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | nenhuma: o front não importa do backend (regra do projeto) e o comentário já aponta a origem | aberto |
| F-21.2 | regra duplicada e idêntica | `onlyDigits` duas vezes no front | [OBS] `ecfY600.ts:103`; `PartnersSection.tsx:43` | DX | Representação | D1 | 1 | 1 | 1 | 1.00 | uma definição em `features/accounting/lib` | aberto |
| F-22.1 | regra duplicada e divergente | duas `formatBRL` com tratamento diferente de valor ausente | [OBS] `…/shared/utils/formatters.ts:27`; `…/finance/utils/formatters.ts:19-21` | UX: célula vazia aparece de dois jeitos | Correção | D3 | 1 | 1 | 1 | 1.00 | decidir o comportamento para valor ausente e manter uma | aberto |
| F-22.2 | regra duplicada e idêntica | `formatDateTime` e `normalizeChartData` definidas duas vezes cada | [OBS] SOT-22 | DX | Representação | D2 | 1 | 1 | 1 | 1.00 | comparar os corpos; se iguais, uma definição | aberto |
| F-24.1 | cópia sem sincronização | documentação OpenAPI escrita à mão ao lado do DTO | SOT-24; [INF] | AX: a doc pode descrever campo que o DTO não tem | Representação | D1 | 2 | 1 | 2 | 1.00 | nenhuma até Q-09 | aberto |
| F-06.1 | regra duplicada e divergente | título deduplicado por nome cru; contraparte, por nome normalizado | [OBS ✔] schema:1323; [OBS] `CounterpartyRepository.ts:41`; efeito [INF] | UX: título duplicado por grafia | Produto | D4: chave única é schema | 2 | 1 | 3 | 0.67 | Q-03 | aberto |
| F-26.1 | cópia sem sincronização | colunas e filtros no navegador; visão salva no servidor | SOT-26; [INF] | UX: preferência some ao trocar de máquina | Produto | D3 | 1 | 1 | 2 | 0.50 | Q-10 | aberto |
| F-15.3 | mesmo conceito com nomes diferentes | `Pix`/`PIX`, `Boleto`/`BOLETO` entre venda, AP/AR e cobrança | [OBS ✔] `CollectionCharge.model.ts:12`; `Payable.model.ts:142-147` | AX | Produto | D4: literal persistido (zona proibida) | 1 | 1 | 3 | 0.33 | nenhuma | aberto |
| F-25.1 | constante repetida | 3.574 textos de interface no código e no JSON de tradução | SOT-25 | DX | Representação | D1 | 1 | 1 | 3 | 0.33 | nenhuma: é o padrão do projeto para o namespace que não carrega | aberto |

Total: **43 achados**, 9 de Correção, 9 de Produto e 25 de Representação. **26 fichas.**

---

# Fechamento

## 1. Cobertura

**Varrido:**
- `server/prisma/schema.prisma`: por busca de marcas de cópia e de nomes de total, saldo e contador (cerca de 110 linhas
  candidatas), com leitura integral dos blocos de pacotes pré-pagos, AP, AR e estoque (linhas 1174-1225, 1262-1361, 1556-1614).
- `server/src/features/accounting/**` (models, repositórios, serviços e DTOs tocados pelas fichas), `features/accountingBinding`,
  `features/sales`, `features/legalParameters`, `features/analytics/services`, `features/crm/dtos`, `lib/saleLine.ts`.
- `my-app/lib/services/*.ts`, `my-app/features/accounting/**`, `my-app/features/dashboard/category-views/finance/**`,
  `my-app/features/crm/lib`, `my-app/types/Role.ts`, e a existência de `my-app/types/contracts/**`.

**Não varrido, ou varrido só em parte, e por quê:**
- **Schema:** não foi lido de ponta a ponta. Coluna derivada **sem** comentário que a denuncie pode ter ficado de fora. Não
  examinados: os models de folha e DP (linhas 4100 em diante), os totais do documento fiscal contra os itens, a depreciação
  acumulada do imobilizado e os saldos de período.
- **Servidor:** a varredura foi por padrão de nome, não por leitura de módulo. Não lidos: `features/dp`, `features/documents`,
  `features/chat*`, `features/interview`, `features/onboarding`, `features/sectorKits` (conteúdo dos kits) e os processadores de
  KPI. Leitores de `entryId` e de `TaxAssessment.regime`, e o cálculo do total da venda no servidor, não foram coletados.
- **Visto e não fichado:** as linhas de mapeamento referencial de `sectorKits/kits/beautySalon/kit.v2.ts:17-18` repetem as de
  `sectorKits/kits/_shared/referencial2025Canonico.ts:19-20` [OBS ✔: duas linhas iguais]; não foi lido se o kit versionado é cópia
  congelada de propósito.
- **Front:** `features/dashboard` (fora de `finance`), `features/crm` (fora de `lib`), `features/interview`, `components/` e
  `pages/` só entraram pelos resultados de busca. A comparação das definições de KPI do front (`useSalesAnalytics`) com as do
  servidor não foi feita (o tema A registra a parte de status em F-48.1). Campos dos presets de tabela dinâmica contra as colunas
  fixas das telas: não comparados.
- **Constantes fiscais:** buscadas (DARF mínimo, presunção, alíquotas, adicional, limites do Simples e do MEI). Nenhum número
  definido como literal em 2 ou mais arquivos foi localizado; os valores vêm da tabela `LegalParameter` [OBS].
- **Corpos não comparados:** `isValidCpf` (servidor × front), `toDateOnly` (× 2), `formatDateTime` (× 2), `normalizeChartData`
  (× 2), as 4 listas de UF além da primeira linha. Estão marcados nos achados.
- Linhas [OBS] sem ✔ vieram da coleta e não foram reabertas. As que sustentam achado de Score ≥ 2 foram reabertas, com quatro
  exceções: F-14.1, F-15.1, F-20.1 e a lista de sítios de F-11.1 e F-12.1 (um sítio de cada foi reaberto).
- `docs/`, `scripts/`, testes, `server/prisma/migrations/**`, `node_modules/`, `.next/`: fora de escopo; testes lidos só como
  evidência.

## 2. Abaixo do piso

| Diretório | O quê | Quantos |
|---|---|---|
| `server/src/features/legalParameters` | cache de leitura com reaquecimento explícito (fichado em SOT-17 só pela função morta) | 1 |
| `server/src/features/analytics` | cache de função pura (`rpnCache`) | 1 |
| `server/src/features/accounting`, `features/crm` | mapas de memoização com vida de uma chamada | 4 (3 + 1) |
| `server/src/features/**/dtos` | teto e default de paginação, um por rota, sem segunda cópia | 23 |
| `server/src/features/accounting/models`, `lib` | `replace(/\D/g, '')` sobre NCM, telefone e afins (regra local, não repetida) | 6 |
| `server/src/features/crm`, `features/dynamicTables` | `Math.round(x * 100) / 100` sobre percentual ou média, não dinheiro | 2 |
| `my-app/lib`, `my-app/features/dashboard` | preferência de interface só no navegador, sem cópia no servidor (tema, barra lateral, modo de visão, filtro, semente de dev) | 8 chaves |
| `my-app/features/accounting`, `features/dashboard` | soma feita na tela só para exibir, sobre dado que o servidor já validou | 8 |

**Total: 53.**

## 3. As 10 ações de maior score com Classe = Representação e D ≤ D2

Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois ID. Achados com ação "nenhuma" não entram.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-02.1 | alinhar os tipos de resposta do AP/AR ao que o servidor grava (método, `kind`, `counterpartyId`) | 4.00 | D1 |
| 2 | F-15.2 | teste que amarra o vocabulário de meio de pagamento da venda (preset, DTO e os dois mapas) | 2.00 | D1 |
| 3 | F-16.1 | comentários de conta contábil citam o nome da constante, não o código antigo (a parte do schema pede liberação) | 2.00 | D1 |
| 4 | F-18.2 | uniões de status do front derivam do contrato gerado onde ele expõe o enum; nas demais, comentário com a origem | 2.00 | D1 |
| 5 | F-01.2 | uma função de saldo em aberto por título, no lugar das 9 contas escritas no sítio | 2.00 | D1 |
| 6 | F-14.1 | listas de regime de 3 valores derivam de `REGIMES_EMPRESA` | 2.00 | D1 |
| 7 | F-15.1 | `MEIOS_CARTAO` em uma definição | 2.00 | D1 |
| 8 | F-16.2 | o código `'3.1'` em uma constante da fixture | 2.00 | D1 |
| 9 | F-19.1 | comentário do enum `Role` aponta o enum do schema | 2.00 | D1 |
| 10 | F-20.1 | cada limite repetido no front cita arquivo:linha do DTO | 2.00 | D1 |

Fora do corte, todas com Score 1.00: F-07.1, F-12.2, F-13.1, F-17.1, F-20.2, F-21.2 e F-22.2.

## 4. Achados de Classe = Correção, por score

Mesma ordem de desempate do item 3. Nenhum entra em implementação sem aprovação um a um; pelo `CLAUDE.md`, cada um entra pela
`sessao-instrumentacao` (teste-guarda vermelho) e depois pela `sessao-correcao`.

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-01.1 | a tela calcula o saldo do título por conta própria, diferente da do servidor | a tela lê `remainingCents` da resposta | 4.00 | D2 | nada |
| 2 | F-18.1 | `FiscalDocumentStatus` do front com 6 dos 9 status | união derivada do contrato gerado e mapas com os 3 status | 4.00 | D3 | nada |
| 3 | F-02.2 | histórico de pagamentos mostra `NONE` e `ProviderBalance` crus | rótulo para os dois métodos | 2.00 | D3 | F-02.1 |
| 4 | F-23.1 | subtotal da venda com duas fórmulas no front | o detalhe usa a função do formulário ou o total gravado | 2.00 | D3 | nada |
| 5 | F-11.1 | três regras de reais → centavos | unificar depois da decisão | 2.00 | D3 | Q-07 |
| 6 | F-12.1 | data e competência validadas só por regex em 14 sítios | `isValidDateOnly` sítio a sítio | 2.00 | D3 | nada |
| 7 | F-17.2 | cache de KPI invalidado só por escrita de DynamicTable | invalidar nas escritas que alimentam KPI | 1.00 | D2 | Q-08 |
| 8 | F-01.4 | texto do tie-out do AP descreve a soma errada | texto montado da lista de status | 1.00 | D3 | nada |
| 9 | F-22.1 | duas `formatBRL` com comportamento diferente | manter uma | 1.00 | D3 | nada |

Os efeitos de F-01.1, F-02.2, F-12.1, F-17.2, F-18.1 e F-23.1 são [INF]: a leitura mostra as duas regras, não o sintoma reproduzido.

## 5. Questões abertas

**Q-01: qual é a fonte da verdade do saldo liquidado, e os subrazões mantidos devem ser conferidos contra o próprio log? (F-01.3, F-03.1, F-04.1)**
- Dúvida: o schema diz que `paidCents` é cache e "nunca fonte de relatório oficial", e todo leitor usa a coluna. O mesmo desenho
  (coluna mantida ao lado de um log) vale para estoque e pacotes, sem conferência entre os dois.
- Alternativas: (a) a coluna é a fonte e o comentário do schema muda; (b) o log é a fonte e o diagnóstico de tie-out ganha a
  conferência coluna × log para AP, AR, estoque e pacotes, e pacotes × passivo; (c) deixar como está.
- Recomendação: (b). É a que torna visível a divergência sem mexer em dado. Custo: quatro consultas a mais no diagnóstico e o
  comentário do schema (zona proibida) para ajustar.
- Bloqueado: F-01.3, F-03.1, F-04.1.

**Q-02: (reservada) leitores de `entryId`.** Não é pergunta ao dono: falta coletar quem lê `entryId` no servidor antes de dar F-05.1
por encerrado. Nada bloqueado.

**Q-03: a chave de negócio do título deve seguir a identidade da contraparte? (F-06.1)**
- Alternativas: (a) manter por nome cru; (b) chave por `counterpartyId` + documento; (c) manter a chave e avisar na criação quando
  já existe título da mesma contraparte com o mesmo documento.
- Recomendação: (c), que não toca schema. Custo: uma consulta na criação e um aviso na tela. (b) é D4.
- Bloqueado: F-06.1.

**Q-04: corrigir o CPF do sócio deve alcançar as distribuições já lançadas? (F-08.1)**
- Alternativas: (a) a cópia é histórica e a soma do mês passa a ser pelo sócio, não pelo `taxId` copiado; (b) barrar a troca de
  `taxId` de sócio com distribuição lançada; (c) manter.
- Recomendação: (b), a mais simples e sem tocar dado. Custo: o operador precisa de outro caminho para corrigir um CPF digitado
  errado. O que a norma exige fica para a triagem (`VERIFICACAO-LEGAL.md`).
- Bloqueado: F-08.1.

**Q-05: para que serve `payerSnapshotJson`? (F-08.2)**
- Alternativas: (a) é evidência da cobrança e ganha leitor (tela do detalhe); (b) é resíduo e sai, com migração; (c) fica, com
  comentário dizendo a finalidade e o prazo de retenção.
- Recomendação: (c) agora; (b) é D4 em zona proibida. Custo: nenhum código. A leitura pela LGPD fica para a triagem.
- Bloqueado: F-08.2.

**Q-06: movimento da Parte B em período fechado (F-09.1).**
- Alternativas: (a) recusar na escrita; (b) aceitar e avisar na resposta que o período está fechado; (c) manter (a geração já
  recusa com a divergência).
- Recomendação: (a), com a reabertura como caminho para corrigir. Custo: passa a recusar o que hoje aceita.
- Bloqueado: F-09.1.

**Q-07: qual regra de reais → centavos vale? (F-11.1)**
- Dúvida: o próprio `money.ts` registra o fork F-BP-4 como pendente.
- Alternativas: (a) lixo dá erro e o teto `MAX_CENTS` vale em todos os caminhos; (b) manter as três; (c) erro em todos, teto só
  onde há persistência em coluna de centavos.
- Recomendação: (a). Custo: eventos hoje aceitos com valor acima do teto, ou com valor inválido tratado como zero, passam a falhar;
  exige teste-guarda por caminho.
- Bloqueado: F-11.1.

**Q-08: existe KPI que lê tabela Prisma? (F-17.2)** Não é pergunta ao dono: é leitura que faltou (processadores de KPI). Se não
existir, F-17.2 fecha como "nenhuma".

**Q-09: o que os testes do OpenAPI garantem? (F-24.1)** Leitura que faltou (`openapi-paths.test.ts`, `route-spec-wiring.test.ts`).
Se cobrirem só a lista de rotas, a descrição dos campos é cópia sem sincronização e a pergunta ao dono passa a ser: manter a doc à
mão ou gerar do DTO.

**Q-10: colunas e filtros da tabela ficam no navegador ou na visão salva? (F-26.1)**
- Alternativas: (a) navegador (hoje); (b) servidor, pela visão salva; (c) os dois, com o servidor mandando.
- Recomendação: sem recomendação antes de ler `savedView` e `useTableColumnControls` juntos. Bloqueado: F-26.1.
