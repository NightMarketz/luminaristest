import { createHash } from 'crypto';

export const GENESIS_HASH = '0'.repeat(64);
export const HASH_VERSION = 1;
export const CANONICAL_VERSION = 1;

/**
 * Allowlisted payload fields per eventType.
 * Only these keys survive sanitization — everything else (tokens, PII, request body) is dropped.
 * Money values must be strings (never numbers) before calling this.
 *
 * Esta lista decide a CHAVE, nunca o VALOR. Se um eventType novo carregar campo de TEXTO LIVRE
 * (`description`/`reason` digitado pelo operador), ele também entra em `MASKABLE_FREE_TEXT_KEYS`
 * (`auditFreeTextMask.ts`). Os dois testes de contrato em `__tests__/auditFreeTextMask.test.ts`
 * cobrem as DUAS direções: nenhuma chave mascarável fora desta allowlist, e nenhum
 * `description`/`reason` allowlistado aqui sem mascaramento declarado lá.
 */
export const PAYLOAD_ALLOWLIST: Record<string, readonly string[]> = {
  // TRIAGEM-AUDIT-2026-08-15 A2(b) — 'description' here is NOT always JournalEntry.description
  // verbatim: PostingService writes `auditDescription ?? description` into this payload (see
  // postEntry). A subledger whose row description embeds third-party PII — PayableService
  // (supplierName) / ReceivableService (customerName) — passes a sanitized `auditDescription`
  // (document-number-only), so the hash-chained payload never carries the name even though the
  // JournalEntry row and the ECD I250 hist keep it for legibility. Manual/machine posts with no
  // PII in their description omit auditDescription and this field is the raw description.
  'entry.posted':    ['sourceType', 'sourceId', 'description', 'sumDebitCents', 'lineCount'],
  'entry.reversed':  ['originalId', 'reversalId', 'reason'],
  // BE-INCR-8 — formal provenance. Recorded in the same tx as the entry when an origin
  // descriptor is present. Only ids/type/ref — never rawJson or attachment bytes (PII-safe).
  'entry.source_recorded': ['journalEntryId', 'sourceDocumentId', 'externalRef', 'sourceType'],
  // BE-INCR-DFE (nó X10b, PR-3, F-DFE-18 a) — soft-delete de SourceDocument (ex.: cancelamento).
  'entry.source_retired': ['sourceDocumentId', 'sourceType', 'motivoCodigo'],
  // BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-7 (a): SD criado a partir de arquivo, sem lançamento. Só ids/hash/MIME/tamanho —
  // nunca o nome do arquivo nem externalRef/description (texto livre do usuário).
  'source_document.uploaded': ['sourceDocumentId', 'attachmentId', 'sourceType', 'mimeType', 'sizeBytes', 'sha256'],
  'account.created': ['code', 'name', 'nature', 'acceptsEntries'],
  'account.deleted': ['code'],
  // GOV-CONTADOR (BRIEF item 16): `assignmentId` quando há contador responsável ativo — evento antigo não tem a
  // chave, então o hash dele não muda (canonicalize pula ausente).
  'period.opened':      ['year', 'month', 'fromStatus', 'toStatus', 'assignmentId'],
  'period.soft_closed': ['year', 'month', 'fromStatus', 'toStatus', 'reason'],
  'period.hard_closed': ['year', 'month', 'fromStatus', 'toStatus', 'reason'],
  'period.reopened':    ['year', 'month', 'fromStatus', 'toStatus', 'reason', 'assignmentId'],
  // BE-INCR-5 — document attachments. No file path, filename, or raw content (PII-safe).
  'attachment.uploaded':   ['journalEntryId', 'targetType', 'targetId', 'mimeType', 'sizeBytes', 'sha256'], // F-DFE-19 b: alvo polimórfico (journalEntryId = '' fora de JOURNAL_ENTRY)
  'attachment.deleted':    ['journalEntryId', 'targetType', 'targetId', 'mimeType', 'sizeBytes', 'sha256', 'deletedById'],
  'attachment.downloaded': ['journalEntryId', 'targetType', 'targetId', 'mimeType', 'sizeBytes', 'sha256'],
  // BE-INCR-6 — data exchange (CSV/XLSX import/export). Counts + hash only; never file
  // content, filenames, or account balances (PII-safe).
  // Importação de cadastro (cliente, produto, serviço): só tipo, contagens e hash — nunca nome, CPF, e-mail ou telefone.
  'cadastro_import.uploaded':          ['jobId', 'kind', 'sha256', 'totalRows', 'validRows', 'invalidRows'],
  'cadastro_import.committed':         ['jobId', 'kind', 'sha256', 'committedRows', 'failedRows', 'remaining'],
  'cadastro_import.undone':            ['jobId', 'kind', 'sha256', 'undoneRows', 'keptRows', 'remaining'],
  'data_exchange.import_uploaded':     ['jobId', 'kind', 'direction', 'sha256', 'totalRows', 'validRows', 'invalidRows'],
  'data_exchange.import_committed':    ['jobId', 'kind', 'direction', 'sha256', 'totalRows', 'validRows', 'invalidRows', 'committedRows'],
  'data_exchange.import_failed':       ['jobId', 'kind', 'direction', 'errorCode'],
  'data_exchange.export_generated':    ['jobId', 'kind', 'direction', 'sha256', 'totalRows', 'validRows', 'invalidRows'],
  'data_exchange.artifact_downloaded': ['jobId', 'kind', 'direction', 'sha256'],
  // BE-INCR-9 / 9B — versioned Account→RFB referential mapping authoring. Only the
  // mapping identity (accountId + referentialCode + mappingVersion); the denormalized
  // `label` snapshot and any other provenance/PII is dropped. batch/copy per-item audit
  // reuses `referential.mapping.set` (one honest per-item trail), so no distinct
  // `.batch`/`.copy` event exists — the allowlist maps only events actually emitted.
  'referential.mapping.set':   ['accountId', 'referentialCode', 'mappingVersion'],
  'referential.mapping.unset': ['accountId', 'referentialCode', 'mappingVersion'],
  // INCR-AP — Contas a Pagar. Id-only / money-as-string; NEVER the supplier name (PII-safe, D6).
  'payable.created':            ['payableId', 'supplierRef', 'amountCents', 'dueDate', 'expenseAccountCode', 'recoverableIcmsCents', 'recoverablePisCofinsCents', 'insumoCents', 'recoverableIbsCbsCents', 'expensedFixedAssetItems'], // X6 item 13 + ITEM-DESTINATION item 13 + IBS-CBS-2027 PR-3 item 14 + C8 emenda 3.2 E8
  'payable.cancelled':          ['payableId', 'reversalEntryId', 'reason'],
  'payable.cancel_requested':   ['payableId', 'reversalDate', 'reasonPresent'], // CANCELLING PR-0 (0.11, 69c7): a intenção gravada antes do estorno; sem texto livre
  // IBS-CBS-2027 PR-3 (item 16): PENDENTE → APROPRIADO do crédito de IBS/CBS — ids, tributo, valor e dia; sem PII.
  'payable.ibs_cbs_credit.appropriated': ['payableId', 'tributo', 'amountCents', 'sourceDocumentId', 'apropriadoEm'],
  // BE-INCR-PARTIAL-SETTLEMENT (F-PS9 → a): `payment_*` → `settlement_*`; payload ganha o saldo após o
  // recibo (money-as-string, id-only, sem PII — mesmo padrão dos 8 eventos originais).
  'payable.settlement_registered': ['payableId', 'paymentId', 'amountCents', 'method', 'entryId', 'paidCentsAfter', 'remainingCents'],
  'payable.settlement_cancelled':  ['payableId', 'paymentId', 'reversalEntryId', 'reason'],
  'receivable.created':            ['receivableId', 'customerRef', 'amountCents', 'dueDate', 'revenueAccountCode'],
  'receivable.cancelled':          ['receivableId', 'reversalEntryId', 'reason'],
  'receivable.settlement_registered': ['receivableId', 'receiptId', 'amountCents', 'method', 'entryId', 'receivedCentsAfter', 'remainingCents'],
  'receivable.settlement_cancelled':  ['receivableId', 'receiptId', 'reversalEntryId', 'reason'],
  // ADR-INCR-APPROVAL — maker-checker torre. Ids/hashes/counts only; money-as-string; no PII.
  // The SoD pair is provable: actorUserId (the trail column) is the actor of each command,
  // and `entry.approved` carries `createdById` so creator≠approver is auditable.
  'entry.drafted':        ['description', 'lineCount', 'sumDebitCents'],
  'entry.draft_updated':  ['description', 'lineCount', 'sumDebitCents', 'version'],
  'entry.submitted':      ['contentHash', 'version'],
  'entry.approved':       ['createdById', 'contentHash', 'fiscalYear', 'entryNumber'],
  'entry.rejected':       ['reason', 'version'],
  // INCR-DIM — dimension catalog management (cost center / project). Ids + codes only; the tag itself
  // is NOT a ledger fact (ACC-024) so there is no posting-time audit event — a tagged post is captured
  // by its own `entry.posted`. These 4 cover only catalog lifecycle (T8: every state change auditable).
  'dimension.definition_created':  ['definitionId', 'code', 'name'],
  'dimension.definition_archived': ['definitionId', 'code'],
  'dimension.value_created':       ['definitionId', 'valueId', 'code', 'name', 'parentId'],
  'dimension.value_archived':      ['definitionId', 'valueId', 'code'],
  // INCR-INVENTORY — stock subledger. Ids + qty + money-as-string only; `productRef` is the raw
  // product reference id (NEVER resolved to a product name) and there is no float cost (D6, PII-safe).
  // The CMV baixa (recordSaleCogs) emits NO audit event of its own — its razão post is captured by
  // the mapper's `entry.posted`; only inbound receipts and stock reversals are audited here.
  'inventory.received': ['inventoryItemId', 'productRef', 'qty', 'valueCents', 'sourceType', 'sourceId'],
  'inventory.reversed': ['saleId', 'reversalEventId', 'valueCents'],
  // ESTOQUE-COM-VALOR (EV-15) — stock adjustment document. Kind, dates, line count and cents as strings; never a product name,
  // the note or the typed reason. `reversed`/`aborted` are the person's decision (the steps after it may be finished by the job).
  'inventory.adjustment_applied':  ['kind', 'occurredOn', 'lineCount', 'valueCents', 'coveredCents', 'postCents', 'entryId'],
  'inventory.adjustment_reversed': ['kind', 'reversalDate', 'lineCount', 'valueCents', 'reasonPresent'],
  'inventory.adjustment_aborted':  ['kind', 'reversalDate', 'lineCount', 'valueCents'],
  // INCR-COUNTERPARTY (A1) — supplier/customer catalog. Id + type + ref only; the counterparty
  // `name` is third-party PII and is dropped exactly like `supplierName`/`customerName` in the
  // AP/AR events (the row keeps the name; the immutable audit trail does not).
  // RETENCOES-FONTE PR-1 (item 5/9): o regime entra na allowlist; o taxId e o nome nunca.
  'counterparty.created':  ['counterpartyId', 'type', 'ref', 'regimeTributario'],
  'counterparty.archived': ['counterpartyId', 'type'],
  'counterparty.regime_set': ['counterpartyId', 'regimeTributario', 'declaracaoOptanteDocumentId'],
  // INCR-DIM-COMPLETENESS (B1) — the per-account `requiresDimension` flag toggle. Code + old/new
  // flag as string (ACC config change; no PII).
  'account.requires_dimension_changed': ['code', 'from', 'to'],
  // BE-INCR-7 — bank reconciliation. Ids/hashes/counts + ISO dates; never statement line amounts,
  // descriptions, or counterparty text (PII-safe). Two derived flips (entry_reconciled/unreconciled)
  // carry only their derivation reason.
  'reconciliation.statement_imported':  ['glAccountId', 'sha256', 'lineCount', 'periodStart', 'periodEnd'],
  'reconciliation.statement_deleted':   ['sha256'],
  'reconciliation.matched':             ['statementLineId', 'postingId', 'entryId', 'matchType'],
  'reconciliation.unmatched':           ['statementLineId', 'postingId', 'reason'],
  'reconciliation.entry_reconciled':    ['derivedFrom'],
  'reconciliation.entry_unreconciled':  ['derivedFrom'],
  'reconciliation.line_ignored':        ['statementId'],
  'reconciliation.line_unignored':      ['statementId'],
  // BE-INCR-SPED — ECD/ECF file generation jobs. Job id + kind + year + file hash + line count;
  // never the file bytes or account balances (PII-safe).
  'sped.ecd_generated': ['jobId', 'kind', 'year', 'mappingVersion', 'sha256', 'lineCount'],
  // `lalurEntries` (BE-INCR-SPED-ECF-FASE3B item 18): CONTAGEM de ajustes do e-Lalur que entraram no
  // arquivo do Real — número, nunca conteúdo (código/valor/histórico ficam nos eventos lalur.*).
  'sped.ecf_generated': ['jobId', 'kind', 'year', 'sha256', 'lineCount', 'lalurEntries'],
  // BE-INCR-BINDING-PRESS (item 15 do BRIEF) — A Prensa: compilação/ativação/reprovação de
  // binding vertical→contabilidade. Emitido por `BindingCompileService` (features/accountingBinding,
  // fora desta árvore — chega aqui via `IBindingAuditPort`, adaptado em `lib/factory.ts`). Só
  // ids/versão/sectorKey/status/contagem — NUNCA nome/label (a compilação em si não carrega PII de
  // terceiro, mas a disciplina do módulo é a mesma dos outros eventos: nada além do que está aqui).
  'binding.compiled':          ['bindingId', 'sectorKey', 'bindingVersion', 'status'],
  'binding.activated':         ['bindingId', 'sectorKey', 'bindingVersion'],
  'binding.validation_failed': ['bindingId', 'sectorKey', 'bindingVersion', 'blockingCount'],
  // BE-INCR-KIT-SETOR PR-2 (item 15) — instalação do kit de setor, emitida por `KitInstallService`
  // (features/sectorKits, via `IKitAuditPort` em `lib/factory.ts`). Só chave do kit, versão, unidade e passo —
  // sem PII. A trilha `binding.*` do passo de compile continua à parte.
  'kit.installed':             ['kitKey', 'kitVersion', 'unitId'],
  'kit.install_failed':        ['kitKey', 'kitVersion', 'step'],
  // BE-INCR-KIT-SETOR PR-3 (item 24) — ajuste papel→conta. Papel + ids de conta; o `motivo` (texto livre, risco de
  // PII) fica só na linha `role_account_overrides`, nunca aqui. O desfazer de um ajuste reprovado (emenda E-11.1)
  // usa os mesmos dois eventos.
  'kit.role_override_set':     ['role', 'accountId', 'previousAccountId'],
  'kit.role_override_removed': ['role'],
  // BE-INCR-KIT-SETOR PR-4 (item 39) — atualização do kit: só versões e contagens; pendência decidida = id, item e
  // motivo do conflito (código fechado). O `motivo` texto livre da decisão fica só na linha `kit_upgrade_pendings`.
  'kit.upgrade_applied':          ['fromVersion', 'toVersion', 'additive', 'forward', 'conflicts'],
  'kit.upgrade_pending_accepted': ['pendingId', 'itemKey', 'reason'],
  'kit.upgrade_pending_rejected': ['pendingId', 'itemKey', 'reason'],
  // BE-INCR-NFE — a ingestão fiscal NÃO emite evento `nfe.*` próprio (decisão A / T8): auditoria é IN-TX
  // e os serviços de integração (compra/venda) não possuem tx própria. A nota já entra no trilho imutável
  // in-tx pela escrita que de fato ocorre — `payable.created` e a chave como `entry.source_recorded`.
  // BE-INCR-RECONCILE-PENDING (nó C7, Fork 4-a): SÓ emitido quando a re-varredura manual via
  // ROTA HTTP resolve uma pendência (Fork 3=b justifica auditar — um ator humano autenticado está
  // por trás; a bulk tick do job continua sem AuditService, ator de sistema, igual antes). Id-only:
  // `pendingId`/`sourceType` são identificadores internos (cuid da linha + string de rota fixa,
  // ex. 'sale.finalized') — NUNCA o `reasonDetail` (mensagem de erro livre, pode ecoar dado de
  // origem) nem qualquer campo do item de origem (nome de cliente/fornecedor). Teste-guarda:
  // auditCanonical.test.ts (memória `accounting-audit-allowlist-guards`).
  'reconcile_pending.rescanned': ['pendingId', 'sourceType', 'outcome'],
  // BE-INCR-BANK-SETTLEMENT (nó F7, item 13). Sem PII: a DESCRIÇÃO da linha do extrato nunca entra
  // (classe accounting-audit-allowlist-guards); `reason` (reject) é texto do operador → mascarado.
  'bank_settlement.scanned':   ['statementId', 'created', 'skippedExisting', 'ambiguous', 'none', 'stale'],
  // F5 PR-3 (P3-12): + tarifa do provedor.
  'bank_settlement.confirmed': ['itemId', 'titleType', 'titleId', 'proposedCents', 'chargeCents', 'settlementId', 'chargeEntryId', 'feeCents', 'feeEntryId',
    'splitIbsCents', 'splitCbsCents', 'splitCompetencia', 'splitIbsReceiptId', 'splitCbsReceiptId', // IBS-CBS-2027 PR-4 (item 19d)
    'withheldCents'], // RETENCOES-FONTE item 26: só o total; o detalhe por tributo é o `ar.withholding.recorded`
  'bank_settlement.rejected':  ['itemId', 'reason'],
  'bank_settlement.failed':    ['itemId', 'step', 'failReason'],
  // BE-INCR-NFE-COST-REGIME (nó X6, item 5): perfil fiscal — só enum/boolean/id, zero texto livre.
  'fiscal_profile.updated': ['regimeTributario', 'icmsContribuinte', 'pisCofinsRegime', 'pisCofinsCreditExcludesIcms', 'pisCofinsCreditIncludesIpi', 'pisCofinsCreditFromSimplesSupplier', 'pisCofinsCreditMonofasicoInsumo', 'icmsRecuperavelAccountId', 'pisCofinsRecuperavelAccountId',
    'insumoExpenseAccountId', // ITEM-DESTINATION item 20 (decisão do dono 02/10: a troca da conta de insumo fica na trilha)
    'insumoStockAccountId', // INSUMO-INVENTARIO-PERIODICO item 1 (só id)
    'irpjDespesaAccountId', 'csllDespesaAccountId', 'irpjRecolherAccountId', 'csllRecolherAccountId', // X7 item 3 (F-TA-6 a)
    'pisDespesaAccountId', 'cofinsDespesaAccountId', 'pisRecolherAccountId', 'cofinsRecolherAccountId', // X8 item 2 (F-PCB-1 b)
    'pisCofinsCreditoOutrosAccountId', 'pisCofinsRetidoCompensarAccountId', 'pisCofinsRetencaoConciliarAccountId', // X8 PR-3 (L-5, retenções; dono 06/10)
    'simplesDasDeducaoAccountId', 'simplesRecolherAccountId', // X14 PR-3 item 21
    'irpjSaldoNegativoAccountId', 'csllSaldoNegativoAccountId', // X7 Fase B item 16 (F-TB-3 a)
    'dividendosPagarAccountId', 'jcpPagarAccountId', 'irrfRecolherAccountId', 'jcpDespesaAccountId', // IRRF-DISTRIBUICAO item 7
    'ibsRecolherAccountId', 'cbsRecolherAccountId', // IBS-CBS-2027 PR-2 item 12
    'ibsRecuperarAccountId', 'cbsRecuperarAccountId', // IBS-CBS-2027 PR-3 item 14
    'retencaoIrrfRecolherAccountId', 'retencaoCsrfRecolherAccountId', 'retencaoInssRecolherAccountId', 'retencaoIssRecolherAccountId', 'retencaoIrrfCompensarAccountId', 'retencaoCsllCompensarAccountId', 'retencaoInssCompensarAccountId', 'retencaoConciliarAccountId', // RETENCOES-FONTE PR-1 item 8
    'issDeducaoAccountId', 'issRetidoTomadorAccountId', // RETENCOES-FONTE item 25
    // BE-INCR-DFE (item 9): enum/boolean/int como string — IM/CNAE (texto livre) ficam FORA do evento
    'codMun', 'dpsSerie', 'inscricaoEstadual', 'nfeSerie', 'nfceSerie', 'regEspTrib', 'regApTribSN', 'issAliquotaBp', 'issRetidoTomadorPj', 'pacoteFatoGerador', 'pacoteCTribNac', 'pacoteCNBS', 'ibsCbsInformar', 'ibsCbsCst', 'ibsCbsClassTrib', 'pTotTribFedCent', 'pTotTribEstCent', 'pTotTribMunCent', 'pTotTribSNCent', 'emissaoForaDoMes',
    'policyVersionId'], // GOV-CONTADOR política versionada (item 14): a versão que aplicou esta escrita
  // BE-INCR-DFE (nó X10b, item 9) — perfil fiscal do serviço: só códigos (lista nacional/NBS/INDOP/IBGE) + serviceRef (id)
  'service_fiscal_profile.updated': ['serviceRef', 'cTribNac', 'cTribMun', 'cNBS', 'cIndOp', 'cLocPrestacao', 'cClassTrib', 'finalidade', 'elegivelHospitalar'], // cClassTrib: IBS-CBS-2027 PR-1, L2; finalidade/elegivelHospitalar: EFICIENCIA-FISCAL PR-5 item 25 (fundamento = texto livre, fora)
  'service_fiscal_profile.deleted': ['serviceRef', 'cTribNac'],
  // BE-INCR-NFCE (nó X10a, item 26): perfil fiscal do produto — só códigos (xProd é texto livre, fica fora)
  'product_fiscal_profile.updated': ['productRef', 'ncm', 'cest', 'origem', 'cfopPadrao', 'csosn', 'cstIcms', 'cstPis', 'cstCofins', 'ibsCbsCst', 'ibsCbsClassTrib'],
  'product_fiscal_profile.deleted': ['productRef', 'ncm'],
  'br_product_fiscal_profile.updated': ['productRef', 'cAtivSN'],
  // BE-INCR-CADASTRO-PRODUTO CP-25: só contagens (nome, cor e tamanho são texto livre, ficam fora); o alvo é o produto de origem
  'product_catalog.variants_created': ['created', 'skipped'],
  // SIMPLES-PISO-ANEXO-XI bloco 1 (BRIEF item 1) — benefício municipal de ISS: códigos/enum/datas; a legislação
  // concessiva (texto livre) fica FORA do evento.
  'iss_beneficio_municipal.created': ['codMun', 'tipo', 'cTribNacPrefixos', 'reducaoBpPorFaixa', 'vigenteDesde', 'vigenteAte'],
  'iss_beneficio_municipal.updated': ['codMun', 'tipo', 'cTribNacPrefixos', 'reducaoBpPorFaixa', 'vigenteDesde', 'vigenteAte'],
  'iss_beneficio_municipal.deleted': ['codMun', 'tipo', 'cTribNacPrefixos', 'reducaoBpPorFaixa', 'vigenteDesde', 'vigenteAte'],
  // ITEM-DESTINATION PR-2 (item 17, F-ID-2 a) — destinação padrão por produto: productRef (id) + enum
  'product_destination.set':     ['productRef', 'destination'],
  'product_destination.cleared': ['productRef', 'destination'],
  // BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13, BRIEF item 10) — perfil da EMPRESA: só ano/enum/boolean/id. O
  // declarante (nome/CNPJ/endereço/e-mail), NIRE, nº de ordem e natureza do livro (texto) ficam FORA do evento.
  'company_fiscal_profile.updated': ['anoCalendario', 'regime', 'grandePorte', 'inativa', 'aporteInvestidorAnjo', 'livroCaixaSemEscrituracao', 'distribuicaoAcimaBase',
    'ecdIndNire', 'ecfIndAliqCsll', 'ecfIndRecReceita', 'contadorContactId', 'representanteLegalSignerId', 'copiadoDe',
    // X7 Fase A (BRIEF itens 1 e 2b): enum/data/boolean. A referência da liminar (texto livre, classe
    // BE-INCR-AUDIT-FREETEXT-MASK) e as datas de atividade ficam FORA.
    'formaApuracaoIrpjCsll', 'formaApuracaoTravadaEm', 'lucroRealObrigatorio', 'lc224AcrescimoSuspenso',
    // X7 Fase B (BRIEF B item 3b, F-TB-5 b): boolean da declaração de prestadora exclusiva.
    'prestadoraExclusivaServicos',
    // BE-INCR-TAX-PRESUMIDO-16 (F-P16-1 a): boolean da confirmação (Lei 9.250 art. 40 p.ú.).
    'declaraNaoProfissaoRegulamentada',
    // BE-INCR-SIMPLES-NACIONAL PR-2 (nó X14, item 14): enum da opção do IBS/CBS por semestre.
    'ibsCbsOpcaoS1', 'ibsCbsOpcaoS2',
    // BE-INCR-SIMPLES-NACIONAL PR-4 (nó X14, item 25): booleans do enquadramento do MEI no Anexo XI.
    'meiContribuinteIcms', 'meiContribuinteIss',
    // X14 PR-4 (F-PR4-13): boolean do MEI transportador autônomo de cargas.
    'meiTransportadorCargas',
    // SIMPLES-PISO-ANEXO-XI item 12 (F-AX-2 a): chaves do Anexo XI (A-0001…) separadas por vírgula — sem texto livre.
    'meiOcupacoes',
    // X14 F-PR4-12 (b): enum COMPETENCIA | CAIXA do regime de apuração do Simples.
    'simplesRegimeApuracao',
    // BE-INCR-SIMPLES-CAIXA PR-1 (item 7; F-CX-3 a): data de efeitos da exclusão do Simples (date-only, sem PII).
    'simplesExclusaoEfeitosEm',
    'jcpBaseContas', // IRRF-DISTRIBUICAO item 8 (F-IRD-15): JSON só com ids de conta
    // PRESUMIDO-TETO-78MI item 5 (F-PT-2 c): centavos da receita total do ano anterior declarada (número da PJ, sem PII).
    'receitaTotalAnoAnteriorCents',
    // BE-INCR-EFD-REINF PR-1 (item 4): enum 01–03 da Tabela 08 da Reinf (sem PII).
    'reinfClassTrib',
    // EFICIENCIA-FISCAL PR-5 (itens 25 e 30): checklist hospitalar (boolean, date-only, id) e naturezas declaradas (boolean).
    'sociedadeEmpresaria', 'alvaraSanitarioValidoAte', 'alvaraSourceDocumentId', 'declaraLocacaoImovelProprio', 'declaraCessaoMaoDeObraMedica',
    // CICLO-FISCAL PR-2 (item 16): política do ciclo — códigos de família, o dia em que cada uma foi ligada, número e id.
    'complianceAutoConfirmFamilies', 'complianceAutoConfirmSince', 'complianceCutoffBusinessDay', 'assessmentUnitId'],
  'company_fiscal_profile.deleted': ['anoCalendario'],
  // CICLO-FISCAL PR-2 (item 14) — a marcação humana de uma obrigação; `receipt` é texto livre (mascarado).
  'fiscal.tax_obligation.marked': ['occurrenceId', 'obligation', 'period', 'from', 'to', 'receipt'],
  'fiscal.tax_obligation.unmarked': ['occurrenceId', 'obligation', 'period', 'from', 'to'],
  // BE-INCR-TAX-ASSESSMENT Fase A PR-2 (nó X7, item 22) — só ids, enum e centavos como string; sem PII. O documento
  // da dedução (texto livre) e a memória ficam FORA do evento.
  'tax.assessment.confirmed': ['assessmentId', 'tributo', 'periodo', 'anoCalendario', 'aPagarCents', 'devidoCents', 'tabelaVersao',
    'modo', 'diferencaPostergadaCents', 'parametrosSha256'], // X7 Fase B item 25: enum + centavos em string; LEGAL-PARAMS PR-4 (item 7): sha256 do snapshot
  'tax.assessment.superseded': ['assessmentId', 'supersededById', 'tributo', 'periodo', 'anoCalendario'],
  // IBS-CBS-2027 PR-2 (item 13) — ids, ano, mês, tributo e saldo em string; a memória fica FORA. Sem PII.
  'tax.ibs_cbs_assessment.confirmed': ['assessmentId', 'anoCalendario', 'mes', 'tributo', 'saldoCents'],
  'tax.ibs_cbs_assessment.superseded': ['assessmentId', 'supersededById', 'anoCalendario', 'mes', 'tributo', 'saldoCents'],
  // BE-INCR-MIT-EXPORT PR-2 (nó X9, item 16; D12, invariante 9) — sem CPF, e-mail, telefone nem conteúdo do arquivo.
  'tax.mit_export.generated': ['mitExportId', 'anoCalendario', 'mes', 'sha256', 'apuracaoIds'],
  // BE-INCR-EFD-REINF PR-1 (gates do BRIEF §4): ids, competência, hash e a contagem por tipo de evento (JSON) — sem CPF/CNPJ.
  'tax.reinf_batch.generated': ['batchId', 'competencia', 'sha256', 'contagemPorTipo'],
  // BE-INCR-SIMPLES-NACIONAL PR-3 (nó X14, item 24): SIMPLES_DAS_REGISTRADO / _SUBSTITUIDO — ids, competência e centavos
  // como string; o número do DAS e a memória ficam FORA.
  'tax.simples_das.registrado': ['apuracaoId', 'competencia', 'valorOficialCents', 'totalCalculadoCents', 'divergenciaCents'],
  'tax.simples_das.substituido': ['apuracaoId', 'competencia', 'valorOficialCents', 'totalCalculadoCents', 'divergenciaCents', 'supersedesId'],
  // BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-8 (a): PDF anexado a DAS já registrado (anteriorSourceDocumentId ausente quando não havia).
  // RETENCOES-FONTE item 25: a pessoa confirmou a receita com ISS retido fora do DAS, antes de registrar.
  'tax.simples_das.iss_retido_confirmado': ['competencia', 'declaradoCents', 'calculadoCents', 'notas', 'aConferir'],
  'tax.simples_das.documento_anexado': ['apuracaoId', 'competencia', 'sourceDocumentId', 'anteriorSourceDocumentId'],
  // BE-INCR-SIMPLES-CAIXA PR-3 (nó X14-CAIXA, itens 20–21): ids, centavos em string, enum e data; a evidência (texto
  // livre) fica FORA do evento.
  'tax.simples_incobravel.registrado': ['incobravelId', 'saleId', 'valorCents', 'meioCobranca', 'data'],
  'tax.simples_incobravel.removido': ['incobravelId', 'saleId'],
  // BE-INCR-LEGAL-PARAMS PR-1 (item 8; emenda §9 L-5: corrente da plataforma) — coeficiente de lei, sem PII.
  'legal_parameter.proposed': ['legalParameterId', 'tabela', 'chave', 'discriminador', 'valorInt', 'valorTexto', 'vigenteDesde', 'vigenteAte', 'supersedesId'],
  'legal_parameter.published': ['legalParameterId', 'tabela', 'chave', 'discriminador', 'vigenteDesde', 'vigenteAte', 'supersedesId'],
  'legal_parameter.revoked': ['legalParameterId', 'tabela', 'chave', 'discriminador'],
  // X13 PR-2 item 16 (F-XP-5 a): o recibo da ECF é número de controle da RFB, não PII.
  'company_fiscal_profile.ecf_transmitted': ['anoCalendario', 'ecfRecibo', 'regime'],
  // X13 (item 10; F-OBP-9 a) — signatário da empresa: só as qualificações (códigos de tabela). Nome/CPF/e-mail/fone
  // são PII e NUNCA entram (guarda em auditCanonical.test.ts).
  'company_signer.created': ['signerId', 'qualifEcd', 'qualifEcf'],
  'company_signer.updated': ['signerId', 'qualifEcd', 'qualifEcf'],
  'company_signer.deleted': ['signerId'],
  // BE-INCR-IRRF-DISTRIBUICAO PR-1 (item 33): sócio — só o id e os valores; nome e CPF/CNPJ (PII) ficam FORA.
  'partner.created': ['partnerId', 'tipoPessoa', 'residenteBrasil', 'participacaoBp', 'entradaEm', 'saidaEm'],
  'partner.updated': ['partnerId', 'tipoPessoa', 'residenteBrasil', 'participacaoBp', 'entradaEm', 'saidaEm'],
  'partner.deleted': ['partnerId'],
  // BE-INCR-RETENCOES-FONTE PR-1 (item 9): perfil de retenção — ids, natureza e flags; taxId e nome da contraparte ficam FORA.
  'withholding_profile.created': ['profileId', 'counterpartyId', 'naturezaServico', 'natRend', 'irrf', 'csrf', 'inss', 'issRetido', 'vigenteDesde', 'vigenteAte'],
  'withholding_profile.updated': ['profileId', 'counterpartyId', 'naturezaServico', 'natRend', 'irrf', 'csrf', 'inss', 'issRetido', 'vigenteDesde', 'vigenteAte'],
  'withholding_profile.deleted': ['profileId'],
  // BE-INCR-RETENCOES-FONTE PR-2 (item 23): retenção feita e título de imposto — ids, tributo, centavos e competência; nunca
  // o taxId nem o nome do beneficiário.
  'ap.withholding.recorded': ['withholdingId', 'payableId', 'tributo', 'event', 'amountCents', 'competencia', 'codigoReceita', 'dispensa', 'taxPayableId'],
  'ap.withholding.reversed': ['withholdingId', 'payableId', 'tributo', 'amountCents', 'taxPayableId'],
  // RETENCOES-FONTE PR-3 (item 24): retenção sofrida no recebimento; nunca o taxId do cliente.
  'ar.withholding.recorded': ['withholdingId', 'receivableId', 'receiptId', 'tributo', 'amountCents', 'competencia'],
  'ar.withholding.reversed': ['withholdingId', 'receivableId', 'receiptId', 'tributo', 'amountCents'],
  'tax_payable.upserted': ['taxPayableId', 'codigoReceita', 'competencia', 'amountCents'],
  // BE-INCR-IRRF-DISTRIBUICAO PR-2 (item 33): distribuição — ids e valores; nome e CPF/CNPJ do sócio ficam FORA, e o
  // motivo do cancelamento (texto livre) também.
  'profit_distribution.created': ['distributionId', 'partnerId', 'evento', 'dataEvento', 'origemLucro', 'brutoCents', 'irrfCents', 'liquidoCents'],
  'profit_distribution.cancel_requested': ['distributionId', 'reversalDate', 'reasonPresent'], // CANCELLING PR-1 (c4d3): a intenção gravada antes do estorno; sem texto livre
  'profit_distribution.cancelled': ['distributionId', 'partnerId', 'entryId', 'irrfCents'],
  // BE-INCR-IRRF-DISTRIBUICAO PR-4 (item 33): JCP — ids e valores; os sócios ficam nas alocações, fora da trilha.
  'interest_on_equity.confirmed': ['calculationId', 'anoCalendario', 'periodo', 'forma', 'dataCredito', 'totalCents', 'irrfCents', 'limiteDedutivelCents', 'excessoCents'],
  'interest_on_equity.lalur_recorded': ['calculationId', 'lalurEntryIds'],
  'jcp.cancel_requested': ['calculationId', 'reversalDate'], // CANCELLING PR-1 (c4d3): a intenção gravada antes do estorno (o JCP não tem motivo)
  'interest_on_equity.cancelled': ['calculationId', 'entryId', 'lalurEntryIds'],
  // BE-INCR-DFE (nó X10b, PR-2, item 40) — ciclo SENT (Fase D acrescenta authorized/rejected/cancelled).
  'dfe.emitted': ['documentId', 'kind', 'attemptNo', 'ref', 'vServCents', 'ambiente'],
  // RETENCOES-FONTE item 25 (P2, dono 24/12/2026) — alíquota do ISS retido divergente liberada: os dois números e o motivo escrito de quem liberou.
  'dfe.iss_rate_override': ['documentId', 'attemptNo', 'cTribNac', 'competencia', 'aliquotaNota', 'aliquotaEfetiva', 'mesReferencia', 'reason'],
  // Lacuna 3cf5 (P1.4, dono 25/11) — re-arme MANUAL da consulta do documento que o job abandonou. Ids e o instante da desistência; sem PII.
  'dfe.poll_rearmed': ['documentId', 'unitId', 'gaveUpAt'],
  // BE-INCR-DFE (nó X10b, PR-3, item 40) — ciclo de vida do documento após o SENT.
  'dfe.authorized': ['documentId', 'partnerRef', 'nNFSe', 'chaveOuCodigo', 'sourceDocumentId'],
  'dfe.rejected': ['documentId', 'attemptNo', 'errorCodes'],
  'dfe.denied': ['documentId', 'attemptNo', 'errorCodes'], // uso denegado (cStat 110/301/302): só códigos, sem PII
  'dfe.cancelled': ['documentId', 'cMotivo', 'evento'], // evento: BE-INCR-DFE-EVENTOS PR-2 (Q2) — e101101|e305101|e105104|e105102, sem PII
  // BE-INCR-DFE-MANUAL (item 15) — resultado da releitura no retorno manual. Nomes de campo divergentes NÃO entram
  // (ficam no resultJson da tentativa, sem PII); aqui só o veredito e a contagem.
  'dfe.manual_result': ['documentId', 'attemptNo', 'releitura', 'nDivergencias'],
  // BE-INCR-DFE-EVENTOS (nó X11, item 14) — a substituta autorizada cancelou a original (e105102). Sem PII.
  'dfe.substituted': ['documentId', 'substituteDocumentId', 'cMotivo'],
  // BE-INCR-DFE-EVENTOS PR-3 (item 20; dono 07/11): entrada (e101103) e saída por indeferimento (e105105) da análise fiscal do
  // cancelamento. cMotivo = do pedido (1|2|9) ou da resposta (1|2). Sem PII: o CPFAgTrib do e105104/e105105 nunca é lido.
  'dfe.cancel_analysis': ['documentId', 'evento', 'cMotivo'],
  // BE-INCR-NFCE (nó X10a, item 26) — faixa inutilizada homologada (F-NFCE-5 a). Sem PII (o xJust fica na linha, não aqui).
  'dfe.number_voided': ['voidId', 'kind', 'serie', 'nIni', 'nFin', 'ambiente'],
  // BE-INCR-CONTADOR-DELIVERY (item 14) — cadastro do contador + entrega do pacote ECD/ECF.
  // `name`/`email` do contador NUNCA aparecem aqui (D5): são PII de TERCEIRO numa trilha
  // append-only e hash-encadeada, então o que entra não sai. A trilha carrega `contactId`, que
  // resolve para uma linha que continua apagável/mascarável — mesma disciplina de
  // `supplierName`/`customerName` no AP/AR. `crc` entra por decisão explícita do BRIEF (é o
  // registro profissional que dá sentido à entrega, não um dado de contato).
  'contact.registered':     ['contactId', 'crcNumber', 'crcUf'],
  'contact.archived':       ['contactId'],
  // BE-INCR-PAYMENT-PROVIDER PR-1 (P1-10; PP-D7) — só ids/status: NUNCA credencial, last4 nem `label`
  // (texto livre). Chaves ratificadas pelo dono em 03/10 (lacuna 3). DELETE (soft) não emite evento.
  'payment_account.created':        ['paymentAccountId', 'provider', 'glAccountId', 'status'],
  'payment_account.updated':        ['paymentAccountId', 'fromStatus', 'toStatus'],
  'payment_account.credential_set': ['paymentAccountId', 'credentialKeyVersion', 'fromStatus', 'toStatus'],
  'payment_account.disabled':       ['paymentAccountId', 'fromStatus'],
  // BE-INCR-PAYMENT-PROVIDER PR-2 (P2-4, F8 a do dono 10/10; P2-14) — só ids/status/valor: NUNCA pagador (PII),
  // instrumento (linha digitável/QR), credencial nem a descrição enviada ao provedor.
  'payment_account.credential_invalid': ['paymentAccountId', 'fromStatus', 'toStatus'],
  // BE-INCR-PAYMENT-PROVIDER PR-3 (P3-12, G8): job E upload manual; fromUtc/toUtc tirados do arquivo.
  'payment_account.release_report_imported': ['statementId', 'lineCount', 'fromUtc', 'toUtc'],
  // Review do #615, A1 (R1 a, dono 2026-10-10): faixa sem movimento — o job avança a watermark SEM extrato.
  // fromUtc/toUtc = faixa do job; fileName = nome do arquivo no provedor (não é PII).
  'payment_account.release_report_empty_range': ['paymentAccountId', 'fileName', 'fromUtc', 'toUtc'],
  // Review do #615, A2 (R2 a, dono 2026-10-10): job parado por sobreposição (code = código do erro; sourceIds =
  // ids do provedor já importados, até 50, separados por vírgula) e o destravamento pelo operador.
  'payment_account.release_report_blocked':   ['paymentAccountId', 'fileName', 'fromUtc', 'toUtc', 'code', 'sourceIds'],
  'payment_account.release_report_unblocked': ['paymentAccountId'],
  // BE-INCR-DFE-ADN-EMISSOR PR-1 (item 6) — só unidade, fingerprint e validade: NUNCA chave, certificado, senha nem CNPJ.
  'fiscal_certificate.set':     ['unitId', 'fingerprintSha256', 'notAfter'],
  'fiscal_certificate.removed': ['unitId', 'fingerprintSha256', 'notAfter'],
  // X10a PR-7 (EMENDA-PSC E-5) — NUNCA token, segredo OAuth, code_verifier nem CNPJ.
  'psc_credential.authorized': ['unitId', 'pscProviderId', 'certNotAfter'],
  'psc_credential.removed':    ['unitId', 'pscProviderId', 'certNotAfter'],
  'psc_provider.set':          ['pscProviderId', 'nome'],
  'psc_provider.removed':      ['pscProviderId', 'nome'],
  // X10a EMENDA-4 AL-16 (AL-PR-2) — assinador local: unidade, dispositivo, CNPJ-RAIZ, validade e sha256 do DER. NUNCA o
  // certificado, o subject (o e-CNPJ traz o CPF do responsável, OID 2.16.76.1.3.4), o token nem o código de pareamento.
  'dfe_signer.paired':  ['unitId', 'dispositivoId', 'certCnpjRaiz', 'certNotAfter', 'certThumbprint', 'vinculo'],
  'dfe_signer.revoked': ['unitId', 'dispositivoId', 'certCnpjRaiz', 'certNotAfter', 'certThumbprint', 'motivo', 'dispositivoRevogado'],
  // X10a PR-8 (D-2026-10-29-X10A-PR7-9-FORKS decisão 3) — só unidade, ambiente e o identificador do CSC: NUNCA o CSC.
  'nfce_csc.set':     ['unitId', 'ambiente', 'cscId'],
  'nfce_csc.removed': ['unitId', 'ambiente', 'cscId'],
  // X10a PR-9 (EMENDA-1 item 26; D-2026-10-29-X10A-PR7-9-FORKS decisões 4 e 8) — entrada e saída da contingência off-line da
  // NFC-e. O xJust (texto livre do operador) fica na linha, não aqui.
  'dfe.contingency_entered': ['unitId', 'ambiente', 'origem', 'dhCont'],
  'dfe.contingency_left':    ['unitId', 'ambiente', 'origem'],
  'collection_charge.created':        ['collectionChargeId', 'receivableId', 'paymentAccountId', 'kind', 'amountCents', 'status'],
  'collection_charge.status_changed': ['collectionChargeId', 'from', 'to', 'providerStatus'],
  'collection_charge.cancelled':      ['collectionChargeId', 'fromStatus', 'toStatus', 'providerStatus'],
  'collection_charge.failed':         ['collectionChargeId', 'fromStatus', 'toStatus'],
  // itemCount/kinds (C6b PR-3, Passo 12): tamanho e composição do pacote N-ário — números/enums,
  // nunca sha256 dos EXTRAS (só o do núcleo, que já estava aqui desde a origem).
  'delivery.package_built': ['deliveryId', 'ecdJobId', 'ecfJobId', 'periodStart', 'periodEnd', 'sha256Ecd', 'sha256Ecf', 'itemCount', 'kinds'],
  'delivery.sent':          ['deliveryId', 'contactId', 'attemptCount'],
  'delivery.failed':        ['deliveryId', 'contactId', 'attemptCount', 'reason'],
  // BE-INCR-REVIEW-LAYER (nó C11, item 12) — revisão profissional editável. Ids, registro SPED,
  // severidade, resolução e ponteiro (targetType/targetId) só: `description` do achado, `statement`
  // do sign-off e `locator` são texto livre digitado (PII potencial, classe
  // accounting-audit-allowlist-guards) e NUNCA entram. `reviewerName`/`reviewerCrc` entram por
  // decisão do BRIEF (identidade do atestado, como `crcNumber` do contato). `reason` da rejeição
  // entra e é mascarado por MASKABLE_FREE_TEXT_KEYS.
  'review.opened':          ['reviewId', 'ecdJobId', 'ecfJobId', 'year'],
  'review.finding_added':   ['reviewId', 'findingId', 'register', 'severity'],
  'review.finding_resolved': ['reviewId', 'findingId', 'resolution', 'targetType', 'targetId'],
  'review.jobs_replaced':   ['reviewId', 'fromEcdJobId', 'toEcdJobId', 'fromEcfJobId', 'toEcfJobId'],
  'review.signed_off':      ['reviewId', 'reviewerName', 'reviewerCrc', 'assignmentId'],
  'review.rejected':        ['reviewId', 'reason', 'assignmentId'],
  // BE-INCR-ACCOUNTANT-GOVERNANCE (nó GOV-CONTADOR, BRIEF item 16). CRC espelha `contact.registered`; nunca
  // e-mail, nome ou CPF (D5).
  'accountant_assignment.invited':  ['assignmentId', 'accountingContactId', 'crcNumber', 'crcUf'],
  'accountant_assignment.accepted': ['assignmentId', 'supersededAssignmentId'],
  'accountant_assignment.ended':    ['assignmentId', 'fromStatus', 'endedBy', 'reason'],
  // BE-INCR-ACCOUNTING-POLICY-VERSION (item 14): só ids e números — o `payload` da proposta fica na linha da versão,
  // NUNCA no evento. `reason` da rejeição é texto livre → MASKABLE_FREE_TEXT_KEYS.
  'policy_version.proposed': ['policyVersionId', 'target', 'version', 'supersededId'],
  'policy_version.applied':  ['policyVersionId', 'target', 'version', 'assignmentId'],
  'policy_version.rejected': ['policyVersionId', 'target', 'version', 'reason'],
  // EFICIENCIA-FISCAL PR-1 (BRIEF itens 5–7, item 24): ids, prática, enums e centavos — sem PII nem texto livre (a
  // `decisionReason` fica na linha da sugestão, fora do evento — I-13).
  'tax.suggestion.proposed': ['suggestionId', 'practice', 'subjectType', 'subjectId', 'estimatedSavingCents', 'supersedesId'],
  'tax.suggestion.accepted': ['suggestionId', 'practice', 'subjectType', 'subjectId', 'estimatedSavingCents', 'assignmentId', 'policyId'],
  'tax.suggestion.rejected': ['suggestionId', 'practice', 'subjectType', 'subjectId', 'estimatedSavingCents', 'assignmentId'],
  'tax.policy.updated': ['policyId', 'criterioAlocacao', 'pisoServico', 'vigenteDesde', 'suggestionId', 'expiredSuggestionId'],
  'tax.policy.service_cost_created': ['serviceCostId', 'serviceRef', 'custoCents', 'catalogoMinimoCents', 'sourceDocumentId', 'vigenteDesde', 'vigenteAte'],
  'tax.policy.service_cost_deleted': ['serviceCostId', 'serviceRef', 'custoCents', 'catalogoMinimoCents', 'sourceDocumentId', 'vigenteDesde', 'vigenteAte'],
  'sale.fiscal_guard.blocked': ['saleId', 'criterio', 'codes'],
  // BE-INCR-SPED-ECF-FASE3B item 11 (Fork 4→b) — e-Lalur/e-Lacs store. Ids, catalog codes and cents
  // only: `histLancamento` (M300.HIST_LAN_LAL, free text typed by the operator) and the Parte B
  // `descricao` NEVER enter the hash-chained trail (item 18: sem PII, sem texto livre).
  'lalur.entry_created':    ['entryId', 'livro', 'codigo', 'quarter', 'year', 'valorCents', 'indRelacao', 'parteBId', 'accountId'],
  'lalur.entry_updated':    ['entryId', 'livro', 'codigo', 'quarter', 'year', 'valorCents', 'indRelacao', 'parteBId', 'accountId'],
  'lalur.entry_archived':   ['entryId', 'livro', 'codigo', 'quarter', 'year'],
  'lalur.parte_b_created':  ['parteBId', 'codCtaB', 'codTributo', 'codPbRfb', 'saldoIniCents', 'indSaldoIni'],
  'lalur.parte_b_updated':  ['parteBId', 'codCtaB', 'codTributo', 'codPbRfb', 'saldoIniCents', 'indSaldoIni'],
  'lalur.parte_b_archived': ['parteBId', 'codCtaB', 'codTributo'],
  // ECF Fase 3C (ADR EMENDA 2026-09-12, 3ª; BRIEF 3C item 4/10): movimento M410 — ids, período, indicador,
  // valor, origem; `historico` é texto livre e NUNCA entra. Fechamento — contagem + sha256 do conjunto de
  // saldos (nunca os valores; item 10).
  'lalur.movement_created':  ['movementId', 'parteBId', 'contrapartidaId', 'year', 'quarter', 'indicador', 'valorCents', 'origem'],
  'lalur.movement_updated':  ['movementId', 'parteBId', 'contrapartidaId', 'year', 'quarter', 'indicador', 'valorCents', 'origem'],
  'lalur.movement_archived': ['movementId', 'parteBId', 'contrapartidaId', 'year', 'quarter', 'indicador', 'valorCents', 'origem'],
  'lalur.parte_b_closed':    ['closingId', 'year', 'quarter', 'accounts', 'balancesSha256', 'reclosed'],
  'lalur.parte_b_reopened':  ['closingId', 'year', 'quarter', 'accounts', 'balancesSha256'],
  // BE-INCR-FIXED-ASSETS PR-1 (nó C8, item 2/3). `description`/`justification` são texto livre
  // (CUSTOM é digitado pelo operador) e NUNCA entram — só ids/números/enum do que foi criado/oculto.
  'depreciation_rate.created': ['rateId', 'source', 'ncm', 'annualRateBp', 'lifeYears'],
  'depreciation_rate.hidden':  ['rateId', 'source'],
  // BE-INCR-FIXED-ASSETS PR-2 (nó C8, itens 10/19). `description` do ativo é texto livre (o
  // operador digita) e NUNCA entra — só ids/datas/centavos.
  'fixed_asset.created':   ['assetId'],
  'fixed_asset.activated': ['assetId', 'activatedAt', 'openingAccumulatedCents'],
  'fixed_asset.disposed':  ['assetId', 'entryId', 'gainLossCents'],
  // BE-INCR-FIXED-ASSETS PR-3 (nó C8, item 17). Nenhum texto livre no payload.
  'depreciation.posted':   ['assetId', 'yearMonth', 'quotaCents', 'entryId'],
  // BE-INCR-FIXED-ASSETS PR-4 (nó C8, Bloco G, itens 21/22). `descRtf`/`justification` são texto
  // livre do operador (o RTF do Termo, a justificativa da dispensa) e NUNCA entram — só
  // ids/kind/sha256/year (accountingRectification classe accounting-audit-allowlist-guards).
  'sped.ecd_substituted':          ['jobId', 'supersedesJobId', 'kind', 'year', 'sha256'],
  'sped.ecf_rectified':            ['jobId', 'supersedesJobId', 'kind', 'year', 'sha256'],
  'sped.ecf_rectification_waived': ['jobId', 'year'],
  // I1b (ADR-INCR-UNIT-REKEY item 12, F-RK-6 b) — âncora genesis na cadeia da unidade nova, ligando-a à cadeia selada
  // do unitId legado. Ids/hash/contagens só (sem PII); `tables` é o JSON estável das contagens por tabela.
  'unit.rekeyed': ['fromUnitId', 'fromHeadHash', 'fromNextSeq', 'tables'],
  // BE-INCR-RESET-CONSISTENTE item 14 (nó I7, F-I7-4) — "Resetar sistema" removeu a configuração contábil da unidade.
  // `removed` = JSON estável tabela → contagem DAQUELA unidade. `companyLevel` = idem para as tabelas da EMPRESA, sem
  // unitId (`CompanyFiscalProfile`): é do nível da empresa e SE REPETE, igual, no evento de cada unidade resetada —
  // nunca some `companyLevel` entre unidades (dono, questionário, 2026-10-16: "Apaga, conta em toda unidade"). Sem PII.
  'accounting.scope_reset': ['removed', 'companyLevel'],
  // BE-INCR-DP-F0-F1 PR-1 (nó PES-4, item 19) — ativação de submódulo opcional do DP. Ids, chave e competência; sem PII.
  // O `motivo` (texto livre) fica FORA: é digitado e pode conter qualquer coisa, e o AuditEvent não se apaga (F17).
  'dp.module_activation.created': ['activationId', 'moduleKey', 'competenciaInicio'],
  'dp.module_activation.ended': ['activationId', 'moduleKey', 'competenciaFim'],
  // BE-INCR-DP-F0-F1 PR-3 (item 36) — cadastros de estrutura: ids, códigos e datas; o piso da convenção em string (dado
  // da convenção, não de pessoa). Nome de cargo/sindicato, descrição e cláusula ficam fora.
  'dp.lotacao.created': ['lotacaoId', 'unitId', 'codigo'],
  'dp.lotacao.updated': ['lotacaoId', 'unitId', 'codigo'],
  'dp.lotacao.deleted': ['lotacaoId', 'unitId', 'codigo'],
  'dp.cargo.created': ['cargoId', 'cbo', 'pisoEstadualResposta'],
  'dp.cargo.updated': ['cargoId', 'cbo', 'pisoEstadualResposta'],
  'dp.cargo.deleted': ['cargoId', 'cbo', 'pisoEstadualResposta'],
  'dp.jornada.created': ['jornadaId', 'tipoJornada', 'minutosSemanais'],
  'dp.jornada.updated': ['jornadaId', 'tipoJornada', 'minutosSemanais'],
  'dp.jornada.deleted': ['jornadaId', 'tipoJornada', 'minutosSemanais'],
  'dp.sindicato.created': ['sindicatoId', 'cnpj'],
  'dp.sindicato.updated': ['sindicatoId', 'cnpj'],
  'dp.sindicato.deleted': ['sindicatoId', 'cnpj'],
  'dp.convencao.created': ['convencaoId', 'sindicatoId', 'sindicatoPatronalId', 'temTabelaDeJornada', 'exigeTermoRt', 'vigenteDesde', 'vigenteAte'],
  'dp.convencao.updated': ['convencaoId', 'sindicatoId', 'sindicatoPatronalId', 'temTabelaDeJornada', 'exigeTermoRt', 'vigenteDesde', 'vigenteAte'],
  'dp.convencao.deleted': ['convencaoId', 'sindicatoId', 'sindicatoPatronalId', 'temTabelaDeJornada', 'exigeTermoRt', 'vigenteDesde', 'vigenteAte'],
  'dp.convencao_parametro.created': ['parametroId', 'convencaoId', 'chave', 'discriminador', 'valorInt', 'regime', 'admitidoDesde', 'admitidoAte', 'vigenteDesde', 'vigenteAte'],
  'dp.convencao_parametro.updated': ['parametroId', 'convencaoId', 'chave', 'discriminador', 'valorInt', 'regime', 'admitidoDesde', 'admitidoAte', 'vigenteDesde', 'vigenteAte'],
  'dp.convencao_parametro.deleted': ['parametroId', 'convencaoId', 'chave', 'discriminador', 'valorInt', 'regime', 'admitidoDesde', 'admitidoAte', 'vigenteDesde', 'vigenteAte'],
  // BE-INCR-DP-CONVENCAO PR-1: ids, códigos e datas. Motivo, benefício, certidão, função e fonte são texto livre e ficam fora.
  'dp.estabelecimento_convencao.created': ['estabelecimentoConvencaoId', 'unitId', 'convencaoId', 'vigenteDesde', 'vigenteAte'],
  'dp.estabelecimento_convencao.updated': ['estabelecimentoConvencaoId', 'unitId', 'convencaoId', 'vigenteDesde', 'vigenteAte'],
  'dp.estabelecimento_convencao.deleted': ['estabelecimentoConvencaoId', 'unitId', 'convencaoId', 'vigenteDesde', 'vigenteAte'],
  'dp.repis_certificado.created': ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'],
  'dp.repis_certificado.updated': ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'],
  'dp.repis_certificado.deleted': ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'],
  'dp.repis_certificado.desenquadrado': ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'],
  // BE-INCR-DP-F0-F1 PR-4 (itens 45 e 49) — trabalhador, vínculo e versões: ids, códigos, datas, flags e hashes. CPF,
  // nome, nascimento e salário NUNCA entram (F-DPB-3; F17); a correção leva só os campos, o HMAC-SHA256 antes/depois
  // (chaveiro DP_AUDIT, dono 2026-11-04) e a versão da chave.
  'dp.trabalhador.created': ['trabalhadorId', 'origem', 'temEmployeeRef', 'temPartner'],
  'dp.trabalhador.updated': ['trabalhadorId', 'origem', 'temEmployeeRef', 'temPartner'],
  'dp.trabalhador.deleted': ['trabalhadorId', 'origem', 'temEmployeeRef', 'temPartner'],
  'dp.trabalhador.corrected': ['trabalhadorId', 'campos', 'antesSha256', 'depoisSha256', 'chaveVersao'],
  'dp.vinculo.created': ['vinculoId', 'trabalhadorId', 'unitId', 'categoria', 'dataInicio'],
  'dp.vinculo.deleted': ['vinculoId', 'trabalhadorId', 'unitId', 'categoria', 'dataInicio'],
  'dp.vinculo_versao.created': ['vinculoId', 'versaoId', 'vigenteDesde'],
  'dp.vinculo_versao.corrected': ['vinculoId', 'versaoId', 'campos', 'antesSha256', 'depoisSha256', 'chaveVersao'],
  // BE-INCR-DP-F0-F1 PR-6 (item 61) — afastamento: ids e datas; o `motivo` NUNCA entra (pode ser dado de saúde, e o
  // AuditEvent não se apaga — F17); a observação também fica fora. Implantação de férias: ids, aquisitivo e dias gozados.
  'dp.afastamento.created': ['afastamentoId', 'vinculoId', 'inicio', 'fim'],
  'dp.afastamento.updated': ['afastamentoId', 'vinculoId', 'inicio', 'fim'],
  'dp.afastamento.deleted': ['afastamentoId', 'vinculoId', 'inicio', 'fim'],
  'dp.ferias_implantacao.created': ['implantacaoId', 'vinculoId', 'aquisitivoInicio', 'diasGozados'],
  'dp.ferias_implantacao.updated': ['implantacaoId', 'vinculoId', 'aquisitivoInicio', 'diasGozados'],
  'dp.ferias_implantacao.deleted': ['implantacaoId', 'vinculoId', 'aquisitivoInicio', 'diasGozados'],
  // BE-INCR-DP-F2 PR-1 (itens 21 e 77; F-DPF-9 → b): sem nome, CPF nem nascimento do dependente; valores do lançamento e
  // da outra remuneração só como HMAC (`valoresSha256`) com a versão da chave. A alteração do dependente leva os campos e
  // o HMAC antes/depois, como a correção do trabalhador.
  'dp.dependente.created': ['dependenteId', 'trabalhadorId', 'tipo'],
  'dp.dependente.updated': ['dependenteId', 'trabalhadorId', 'tipo', 'campos', 'antesSha256', 'depoisSha256', 'chaveVersao'],
  'dp.dependente.deleted': ['dependenteId', 'trabalhadorId', 'tipo'],
  'dp.lancamento.created': ['lancamentoId', 'vinculoId', 'competencia', 'rubrica', 'origem', 'valoresSha256', 'chaveVersao'],
  'dp.lancamento.updated': ['lancamentoId', 'vinculoId', 'competencia', 'rubrica', 'origem', 'valoresSha256', 'chaveVersao'],
  'dp.lancamento.deleted': ['lancamentoId', 'vinculoId', 'competencia', 'rubrica', 'origem', 'valoresSha256', 'chaveVersao'],
  'dp.outra_remuneracao.created': ['outraRemuneracaoId', 'vinculoId', 'competencia', 'valoresSha256', 'chaveVersao'],
  'dp.outra_remuneracao.updated': ['outraRemuneracaoId', 'vinculoId', 'competencia', 'valoresSha256', 'chaveVersao'],
  'dp.outra_remuneracao.deleted': ['outraRemuneracaoId', 'vinculoId', 'competencia', 'valoresSha256', 'chaveVersao'],
  // BE-INCR-TEAMMATES PR-2 (item 13) — trilha do módulo (escopo `teammatesAuditScope`, padrão do LegalParameterService).
  // Sem segredo: nem a chave de IA nem o `last4` entram; nem playbook. `allowedTools`/`toolOverrides` são JSON estável
  // de nomes de ferramenta (`mcp:<serverId>:<tool>` leva id, nunca URL nem token). `mcp_server.created/deleted` entram
  // com o emissor, no PR-10 (sem serviço de McpServer ainda — lacuna L-PR2-4).
  'llm_credential.created': ['credentialId', 'provider', 'monthlyTokenBudget'],
  'llm_credential.deleted': ['credentialId', 'provider'],
  'teammate.alcada_changed': ['teammateId', 'allowedTools', 'toolOverrides', 'previousAllowedTools', 'previousToolOverrides'],
  // BE-INCR-SEGUNDO-FATOR-LOGIN PR-1b (item 3c) — telefone de recuperação, no escopo da conta (`unitId`
  // 'conta-seguranca'). Só o id: o número é dado pessoal e nunca entra na trilha.
  'recovery_phone.set': ['userId'],
  'recovery_phone.changed': ['userId'],
  // USUARIOS-DO-TENANT UT-2 (item 15; `unitId='*'`). Só ids, `key`, capacidades e contagens: nunca nome, e-mail,
  // usuário nem o motivo do desligamento (texto livre, fica no vínculo).
  'tenant.role.upserted': ['key', 'capabilities', 'tableGrantCount', 'version'],
  'tenant.role.deleted': ['key'],
  'tenant.invite.created': ['roleIds', 'unitCount'],
  'tenant.invite.canceled': [],
  'tenant.member.joined': ['inviteId', 'roleIds'],
  'tenant.member.updated': ['roleIds', 'unitCount', 'version'],
  'tenant.member.revoked': ['memberUserId'],
  // PR-2 (item 13) — ciclo de vida do segundo fator, no mesmo escopo. Nunca segredo, código nem frase.
  'second_factor.enabled': ['userId'],
  'second_factor.disabled': ['userId'],
  'second_factor.recovery_phrase_changed': ['userId'],
  'second_factor.recovery_phrase_used': ['userId'],
  // BE-INCR-RECUPERAR-SENHA item 24 (quem emite é o PR-3). `userId` é a conta afetada; `origin` é EMAIL | TEAM | OWNER.
  // Nunca o segredo do link, o resumo, o e-mail ou o endereço de rede.
  'password.reset_requested': ['userId', 'origin'],
  'password.reset_completed': ['userId', 'origin'],
  // BE-INCR-RECUPERAR-SENHA item 43: pedido de liberação da senha. Abrir e emitir link são do PR-7b (ator SYSTEM).
  // Nunca telefone, e-mail, número de documento ou CNPJ.
  'password.release_requested': ['userId', 'requestId', 'operator', 'verifier', 'documentType', 'checks'],
  'password.release_link_issued': ['userId', 'requestId', 'operator'],
  'password.release_cancelled': ['userId', 'requestId', 'via', 'operator'],
  'password.release_used': ['userId', 'requestId'],
  'password.release_expired': ['userId', 'requestId'],
  'second_factor.reset': ['userId', 'via', 'operator', 'requestId'],
  // PR-8 — pedido de liberação com espera. Comandos da equipe: ator SYSTEM. Nunca telefone, e-mail nem documento.
  'second_factor.reset_requested': ['userId', 'requestId', 'operator', 'verifier', 'documentType', 'checks'],
  'second_factor.reset_cancelled': ['userId', 'requestId', 'via', 'operator'],
  'second_factor.reset_expired': ['userId', 'requestId'],
  // PR-6 — aparelho lembrado. Nunca a chave, o resumo dela nem o rótulo.
  'second_factor.device_remembered': ['userId', 'deviceId'],
  'second_factor.device_revoked': ['userId', 'deviceId'], // sem `deviceId` = todos
};

/**
 * Sanitize a raw payload object for a given eventType.
 * - Only allowlisted keys survive.
 * - BigInt values are converted to string.
 * - Undefined values are dropped.
 * Returns a stable JSON string (keys sorted).
 */
export function canonicalizeAuditPayload(eventType: string, raw: Record<string, unknown>): string {
  const allowed = PAYLOAD_ALLOWLIST[eventType];
  if (!allowed) {
    throw new Error(`[audit] unknown eventType for canonicalization: ${eventType}`);
  }
  const filtered: Record<string, string> = {};
  for (const key of allowed) {
    const v = raw[key];
    if (v === undefined || v === null) continue;
    if (typeof v === 'bigint') {
      filtered[key] = v.toString();
    } else {
      filtered[key] = String(v);
    }
  }
  // Sort keys for determinism.
  const sorted: Record<string, string> = {};
  for (const k of Object.keys(filtered).sort()) {
    sorted[k] = filtered[k];
  }
  return JSON.stringify(sorted);
}

export interface AuditTupleInput {
  eventId:          string;
  scopeUserId:      string;
  unitId:           string;
  seq:              bigint;
  actorUserId:      string | null;
  actorType:        string;
  eventType:        string;
  targetType:       string;
  targetId:         string;
  payloadCanonical: string;
  createdAtISO:     string;
  prevHash:         string;
}

/**
 * Build the versionated canonical tuple that feeds the hash.
 * Must be deterministic: same inputs → same JSON string → same sha256.
 */
export function buildAuditCanonicalTuple(input: AuditTupleInput): string {
  const tuple = {
    v:                'audit.v1',
    eventId:          input.eventId,
    scopeUserId:      input.scopeUserId,
    unitId:           input.unitId,
    seq:              input.seq.toString(),
    actorUserId:      input.actorUserId,
    actorType:        input.actorType,
    eventType:        input.eventType,
    targetType:       input.targetType,
    targetId:         input.targetId,
    payloadCanonical: input.payloadCanonical,
    createdAtISO:     input.createdAtISO,
    prevHash:         input.prevHash,
  };
  return JSON.stringify(tuple);
}

/** sha256 of the canonical tuple string (hex, 64 chars). */
export function hashAuditCanonical(canonicalTupleJson: string): string {
  return createHash('sha256').update(canonicalTupleJson, 'utf8').digest('hex');
}
