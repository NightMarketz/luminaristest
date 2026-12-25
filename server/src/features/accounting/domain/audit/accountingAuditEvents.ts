import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pela contabilidade. O que só existe no Brasil está em `paises/br/domain/audit/`. */
export const ACCOUNTING_AUDIT_EVENTS: AuditEventCatalog = {
  // TRIAGEM-AUDIT-2026-08-15 A2(b) — 'description' here is NOT always JournalEntry.description
  // verbatim: PostingService writes `auditDescription ?? description` into this payload (see
  // postEntry). A subledger whose row description embeds third-party PII — PayableService
  // (supplierName) / ReceivableService (customerName) — passes a sanitized `auditDescription`
  // (document-number-only), so the hash-chained payload never carries the name even though the
  // JournalEntry row and the ECD I250 hist keep it for legibility. Manual/machine posts with no
  // PII in their description omit auditDescription and this field is the raw description. `freeText` cobre o manual e o
  // automático; o auditDescription do AP/AR continua atuando antes.
  'entry.posted':    { keys: ['sourceType', 'sourceId', 'description', 'sumDebitCents', 'lineCount'], freeText: ['description'] },
  'entry.reversed':  { keys: ['originalId', 'reversalId', 'reason'], freeText: ['reason'] },
  // BE-INCR-8 — formal provenance. Recorded in the same tx as the entry when an origin
  // descriptor is present. Only ids/type/ref — never rawJson or attachment bytes (PII-safe).
  'entry.source_recorded': { keys: ['journalEntryId', 'sourceDocumentId', 'externalRef', 'sourceType'] },
  // BE-INCR-DFE (nó X10b, PR-3, F-DFE-18 a) — soft-delete de SourceDocument (ex.: cancelamento).
  'entry.source_retired': { keys: ['sourceDocumentId', 'sourceType', 'motivoCodigo'] },
  // BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-7 (a): SD criado a partir de arquivo, sem lançamento. Só ids/hash/MIME/tamanho —
  // nunca o nome do arquivo nem externalRef/description (texto livre do usuário).
  'source_document.uploaded': { keys: ['sourceDocumentId', 'attachmentId', 'sourceType', 'mimeType', 'sizeBytes', 'sha256'] },
  'account.created': { keys: ['code', 'name', 'nature', 'acceptsEntries'] },
  'account.deleted': { keys: ['code'] },
  // GOV-CONTADOR (BRIEF item 16): `assignmentId` quando há contador responsável ativo — evento antigo não tem a
  // chave, então o hash dele não muda (canonicalize pula ausente).
  'period.opened':      { keys: ['year', 'month', 'fromStatus', 'toStatus', 'assignmentId'] },
  'period.soft_closed': { keys: ['year', 'month', 'fromStatus', 'toStatus', 'reason'], freeText: ['reason'] },
  'period.hard_closed': { keys: ['year', 'month', 'fromStatus', 'toStatus', 'reason'], freeText: ['reason'] },
  'period.reopened':    { keys: ['year', 'month', 'fromStatus', 'toStatus', 'reason', 'assignmentId'], freeText: ['reason'] },
  // BE-INCR-5 — document attachments. No file path, filename, or raw content (PII-safe).
  'attachment.uploaded':   { keys: ['journalEntryId', 'targetType', 'targetId', 'mimeType', 'sizeBytes', 'sha256'] }, // F-DFE-19 b: alvo polimórfico (journalEntryId = '' fora de JOURNAL_ENTRY)
  'attachment.deleted':    { keys: ['journalEntryId', 'targetType', 'targetId', 'mimeType', 'sizeBytes', 'sha256', 'deletedById'] },
  'attachment.downloaded': { keys: ['journalEntryId', 'targetType', 'targetId', 'mimeType', 'sizeBytes', 'sha256'] },
  // BE-INCR-6 — data exchange (CSV/XLSX import/export). Counts + hash only; never file
  // content, filenames, or account balances (PII-safe).
  'data_exchange.import_uploaded':     { keys: ['jobId', 'kind', 'direction', 'sha256', 'totalRows', 'validRows', 'invalidRows'] },
  'data_exchange.import_committed':    { keys: ['jobId', 'kind', 'direction', 'sha256', 'totalRows', 'validRows', 'invalidRows', 'committedRows'] },
  'data_exchange.import_failed':       { keys: ['jobId', 'kind', 'direction', 'errorCode'] },
  'data_exchange.export_generated':    { keys: ['jobId', 'kind', 'direction', 'sha256', 'totalRows', 'validRows', 'invalidRows'] },
  'data_exchange.artifact_downloaded': { keys: ['jobId', 'kind', 'direction', 'sha256'] },
  // INCR-AP — Contas a Pagar. Id-only / money-as-string; NEVER the supplier name (PII-safe, D6).
  'payable.created':            { keys: ['payableId', 'supplierRef', 'amountCents', 'dueDate', 'expenseAccountCode', 'recoverableIcmsCents', 'recoverablePisCofinsCents', 'insumoCents', 'recoverableIbsCbsCents', 'expensedFixedAssetItems'] }, // X6 item 13 + ITEM-DESTINATION item 13 + IBS-CBS-2027 PR-3 item 14 + C8 emenda 3.2 E8
  'payable.cancelled':          { keys: ['payableId', 'reversalEntryId', 'reason'], freeText: ['reason'] },
  'payable.cancel_requested':   { keys: ['payableId', 'reversalDate', 'reasonPresent'] }, // CANCELLING PR-0 (0.11, 69c7): a intenção gravada antes do estorno; sem texto livre
  // BE-INCR-PARTIAL-SETTLEMENT (F-PS9 → a): `payment_*` → `settlement_*`; payload ganha o saldo após o
  // recibo (money-as-string, id-only, sem PII — mesmo padrão dos 8 eventos originais).
  'payable.settlement_registered': { keys: ['payableId', 'paymentId', 'amountCents', 'method', 'entryId', 'paidCentsAfter', 'remainingCents'] },
  'payable.settlement_cancelled':  { keys: ['payableId', 'paymentId', 'reversalEntryId', 'reason'], freeText: ['reason'] },
  'receivable.created':            { keys: ['receivableId', 'customerRef', 'amountCents', 'dueDate', 'revenueAccountCode'] },
  'receivable.cancelled':          { keys: ['receivableId', 'reversalEntryId', 'reason'], freeText: ['reason'] },
  'receivable.settlement_registered': { keys: ['receivableId', 'receiptId', 'amountCents', 'method', 'entryId', 'receivedCentsAfter', 'remainingCents'] },
  'receivable.settlement_cancelled':  { keys: ['receivableId', 'receiptId', 'reversalEntryId', 'reason'], freeText: ['reason'] },
  // ADR-INCR-APPROVAL — maker-checker torre. Ids/hashes/counts only; money-as-string; no PII.
  // The SoD pair is provable: actorUserId (the trail column) is the actor of each command,
  // and `entry.approved` carries `createdById` so creator≠approver is auditable.
  'entry.drafted':        { keys: ['description', 'lineCount', 'sumDebitCents'], freeText: ['description'] },
  'entry.draft_updated':  { keys: ['description', 'lineCount', 'sumDebitCents', 'version'], freeText: ['description'] },
  'entry.submitted':      { keys: ['contentHash', 'version'] },
  'entry.approved':       { keys: ['createdById', 'contentHash', 'fiscalYear', 'entryNumber'] },
  'entry.rejected':       { keys: ['reason', 'version'], freeText: ['reason'] },
  // INCR-DIM — dimension catalog management (cost center / project). Ids + codes only; the tag itself
  // is NOT a ledger fact (ACC-024) so there is no posting-time audit event — a tagged post is captured
  // by its own `entry.posted`. These 4 cover only catalog lifecycle (T8: every state change auditable).
  'dimension.definition_created':  { keys: ['definitionId', 'code', 'name'] },
  'dimension.definition_archived': { keys: ['definitionId', 'code'] },
  'dimension.value_created':       { keys: ['definitionId', 'valueId', 'code', 'name', 'parentId'] },
  'dimension.value_archived':      { keys: ['definitionId', 'valueId', 'code'] },
  // INCR-INVENTORY — stock subledger. Ids + qty + money-as-string only; `productRef` is the raw
  // product reference id (NEVER resolved to a product name) and there is no float cost (D6, PII-safe).
  // The CMV baixa (recordSaleCogs) emits NO audit event of its own — its razão post is captured by
  // the mapper's `entry.posted`; only inbound receipts and stock reversals are audited here.
  'inventory.received': { keys: ['inventoryItemId', 'productRef', 'qty', 'valueCents', 'sourceType', 'sourceId'] },
  'inventory.reversed': { keys: ['saleId', 'reversalEventId', 'valueCents'] },
  // INCR-COUNTERPARTY (A1) — supplier/customer catalog. Id + type + ref only; the counterparty
  // `name` is third-party PII and is dropped exactly like `supplierName`/`customerName` in the
  // AP/AR events (the row keeps the name; the immutable audit trail does not).
  // RETENCOES-FONTE PR-1 (item 5/9): o regime entra na allowlist; o taxId e o nome nunca.
  'counterparty.created':  { keys: ['counterpartyId', 'type', 'ref', 'regimeTributario'] },
  'counterparty.archived': { keys: ['counterpartyId', 'type'] },
  'counterparty.regime_set': { keys: ['counterpartyId', 'regimeTributario', 'declaracaoOptanteDocumentId'] },
  // INCR-DIM-COMPLETENESS (B1) — the per-account `requiresDimension` flag toggle. Code + old/new
  // flag as string (ACC config change; no PII).
  'account.requires_dimension_changed': { keys: ['code', 'from', 'to'] },
  // BE-INCR-7 — bank reconciliation. Ids/hashes/counts + ISO dates; never statement line amounts,
  // descriptions, or counterparty text (PII-safe). Two derived flips (entry_reconciled/unreconciled)
  // carry only their derivation reason.
  'reconciliation.statement_imported':  { keys: ['glAccountId', 'sha256', 'lineCount', 'periodStart', 'periodEnd'] },
  'reconciliation.statement_deleted':   { keys: ['sha256'] },
  'reconciliation.matched':             { keys: ['statementLineId', 'postingId', 'entryId', 'matchType'] },
  'reconciliation.unmatched':           { keys: ['statementLineId', 'postingId', 'reason'], freeText: ['reason'] },
  'reconciliation.entry_reconciled':    { keys: ['derivedFrom'] },
  'reconciliation.entry_unreconciled':  { keys: ['derivedFrom'] },
  'reconciliation.line_ignored':        { keys: ['statementId'] },
  'reconciliation.line_unignored':      { keys: ['statementId'] },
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
  'reconcile_pending.rescanned': { keys: ['pendingId', 'sourceType', 'outcome'] },
  // BE-INCR-BANK-SETTLEMENT (nó F7, item 13). Sem PII: a DESCRIÇÃO da linha do extrato nunca entra
  // (classe accounting-audit-allowlist-guards); `reason` (reject) é texto do operador → mascarado.
  'bank_settlement.scanned':   { keys: ['statementId', 'created', 'skippedExisting', 'ambiguous', 'none', 'stale'] },
  // F5 PR-3 (P3-12): + tarifa do provedor.
  'bank_settlement.confirmed': { keys: ['itemId', 'titleType', 'titleId', 'proposedCents', 'chargeCents', 'settlementId', 'chargeEntryId', 'feeCents', 'feeEntryId',
    'splitIbsCents', 'splitCbsCents', 'splitCompetencia', 'splitIbsReceiptId', 'splitCbsReceiptId', // IBS-CBS-2027 PR-4 (item 19d)
    'withheldCents'] }, // RETENCOES-FONTE item 26: só o total; o detalhe por tributo é o `ar.withholding.recorded`
  'bank_settlement.rejected':  { keys: ['itemId', 'reason'], freeText: ['reason'] },
  'bank_settlement.failed':    { keys: ['itemId', 'step', 'failReason'] },
  // BE-INCR-NFE-COST-REGIME (nó X6, item 5): perfil fiscal — só enum/boolean/id, zero texto livre.
  'fiscal_profile.updated': { keys: ['regimeTributario', 'icmsContribuinte', 'pisCofinsRegime', 'pisCofinsCreditExcludesIcms', 'pisCofinsCreditIncludesIpi', 'pisCofinsCreditFromSimplesSupplier', 'pisCofinsCreditMonofasicoInsumo', 'icmsRecuperavelAccountId', 'pisCofinsRecuperavelAccountId',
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
    'policyVersionId'] }, // GOV-CONTADOR política versionada (item 14): a versão que aplicou esta escrita
  // BE-INCR-DFE (nó X10b, item 9) — perfil fiscal do serviço: só códigos (lista nacional/NBS/INDOP/IBGE) + serviceRef (id)
  'service_fiscal_profile.updated': { keys: ['serviceRef', 'cTribNac', 'cTribMun', 'cNBS', 'cIndOp', 'cLocPrestacao', 'cClassTrib', 'finalidade', 'elegivelHospitalar'] }, // cClassTrib: IBS-CBS-2027 PR-1, L2; finalidade/elegivelHospitalar: EFICIENCIA-FISCAL PR-5 item 25 (fundamento = texto livre, fora)
  'service_fiscal_profile.deleted': { keys: ['serviceRef', 'cTribNac'] },
  // BE-INCR-NFCE (nó X10a, item 26): perfil fiscal do produto — só códigos (xProd é texto livre, fica fora)
  'product_fiscal_profile.updated': { keys: ['productRef', 'ncm', 'cest', 'origem', 'cfopPadrao', 'csosn', 'cstIcms', 'cstPis', 'cstCofins', 'ibsCbsCst', 'ibsCbsClassTrib'] },
  'product_fiscal_profile.deleted': { keys: ['productRef', 'ncm'] },
  // ITEM-DESTINATION PR-2 (item 17, F-ID-2 a) — destinação padrão por produto: productRef (id) + enum
  'product_destination.set':     { keys: ['productRef', 'destination'] },
  'product_destination.cleared': { keys: ['productRef', 'destination'] },
  // BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13, BRIEF item 10) — perfil da EMPRESA: só ano/enum/boolean/id. O
  // declarante (nome/CNPJ/endereço/e-mail), NIRE, nº de ordem e natureza do livro (texto) ficam FORA do evento.
  'company_fiscal_profile.updated': { keys: ['anoCalendario', 'regime', 'grandePorte', 'inativa', 'aporteInvestidorAnjo', 'livroCaixaSemEscrituracao', 'distribuicaoAcimaBase',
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
    'complianceAutoConfirmFamilies', 'complianceAutoConfirmSince', 'complianceCutoffBusinessDay', 'assessmentUnitId'] },
  'company_fiscal_profile.deleted': { keys: ['anoCalendario'] },
  // CICLO-FISCAL PR-2 (item 14) — a marcação humana de uma obrigação; `receipt` é texto livre (mascarado).
  'fiscal.tax_obligation.marked': { keys: ['occurrenceId', 'obligation', 'period', 'from', 'to', 'receipt'], freeText: ['receipt'] },
  'fiscal.tax_obligation.unmarked': { keys: ['occurrenceId', 'obligation', 'period', 'from', 'to'] },
  // BE-INCR-TAX-ASSESSMENT Fase A PR-2 (nó X7, item 22) — só ids, enum e centavos como string; sem PII. O documento
  // da dedução (texto livre) e a memória ficam FORA do evento.
  'tax.assessment.confirmed': { keys: ['assessmentId', 'tributo', 'periodo', 'anoCalendario', 'aPagarCents', 'devidoCents', 'tabelaVersao',
    'modo', 'diferencaPostergadaCents', 'parametrosSha256'] }, // X7 Fase B item 25: enum + centavos em string; LEGAL-PARAMS PR-4 (item 7): sha256 do snapshot
  'tax.assessment.superseded': { keys: ['assessmentId', 'supersededById', 'tributo', 'periodo', 'anoCalendario'] },
  // X13 (item 10; F-OBP-9 a) — signatário da empresa: só as qualificações (códigos de tabela). Nome/CPF/e-mail/fone
  // são PII e NUNCA entram (guarda em auditCanonical.test.ts).
  'company_signer.created': { keys: ['signerId', 'qualifEcd', 'qualifEcf'] },
  'company_signer.updated': { keys: ['signerId', 'qualifEcd', 'qualifEcf'] },
  'company_signer.deleted': { keys: ['signerId'] },
  // BE-INCR-IRRF-DISTRIBUICAO PR-1 (item 33): sócio — só o id e os valores; nome e CPF/CNPJ (PII) ficam FORA.
  'partner.created': { keys: ['partnerId', 'tipoPessoa', 'residenteBrasil', 'participacaoBp', 'entradaEm', 'saidaEm'] },
  'partner.updated': { keys: ['partnerId', 'tipoPessoa', 'residenteBrasil', 'participacaoBp', 'entradaEm', 'saidaEm'] },
  'partner.deleted': { keys: ['partnerId'] },
  // BE-INCR-RETENCOES-FONTE PR-1 (item 9): perfil de retenção — ids, natureza e flags; taxId e nome da contraparte ficam FORA.
  'withholding_profile.created': { keys: ['profileId', 'counterpartyId', 'naturezaServico', 'natRend', 'irrf', 'csrf', 'inss', 'issRetido', 'vigenteDesde', 'vigenteAte'] },
  'withholding_profile.updated': { keys: ['profileId', 'counterpartyId', 'naturezaServico', 'natRend', 'irrf', 'csrf', 'inss', 'issRetido', 'vigenteDesde', 'vigenteAte'] },
  'withholding_profile.deleted': { keys: ['profileId'] },
  // BE-INCR-RETENCOES-FONTE PR-2 (item 23): retenção feita e título de imposto — ids, tributo, centavos e competência; nunca
  // o taxId nem o nome do beneficiário.
  'ap.withholding.recorded': { keys: ['withholdingId', 'payableId', 'tributo', 'event', 'amountCents', 'competencia', 'codigoReceita', 'dispensa', 'taxPayableId'] },
  'ap.withholding.reversed': { keys: ['withholdingId', 'payableId', 'tributo', 'amountCents', 'taxPayableId'] },
  // RETENCOES-FONTE PR-3 (item 24): retenção sofrida no recebimento; nunca o taxId do cliente.
  'ar.withholding.recorded': { keys: ['withholdingId', 'receivableId', 'receiptId', 'tributo', 'amountCents', 'competencia'] },
  'ar.withholding.reversed': { keys: ['withholdingId', 'receivableId', 'receiptId', 'tributo', 'amountCents'] },
  'tax_payable.upserted': { keys: ['taxPayableId', 'codigoReceita', 'competencia', 'amountCents'] },
  // BE-INCR-IRRF-DISTRIBUICAO PR-2 (item 33): distribuição — ids e valores; nome e CPF/CNPJ do sócio ficam FORA, e o
  // motivo do cancelamento (texto livre) também.
  'profit_distribution.created': { keys: ['distributionId', 'partnerId', 'evento', 'dataEvento', 'origemLucro', 'brutoCents', 'irrfCents', 'liquidoCents'] },
  'profit_distribution.cancel_requested': { keys: ['distributionId', 'reversalDate', 'reasonPresent'] }, // CANCELLING PR-1 (c4d3): a intenção gravada antes do estorno; sem texto livre
  'profit_distribution.cancelled': { keys: ['distributionId', 'partnerId', 'entryId', 'irrfCents'] },
  // BE-INCR-CONTADOR-DELIVERY (item 14) — cadastro do contador + entrega do pacote ECD/ECF.
  // `name`/`email` do contador NUNCA aparecem aqui (D5): são PII de TERCEIRO numa trilha
  // append-only e hash-encadeada, então o que entra não sai. A trilha carrega `contactId`, que
  // resolve para uma linha que continua apagável/mascarável — mesma disciplina de
  // `supplierName`/`customerName` no AP/AR. `crc` entra por decisão explícita do BRIEF (é o
  // registro profissional que dá sentido à entrega, não um dado de contato).
  'contact.registered':     { keys: ['contactId', 'crcNumber', 'crcUf'] },
  'contact.archived':       { keys: ['contactId'] },
  // BE-INCR-PAYMENT-PROVIDER PR-1 (P1-10; PP-D7) — só ids/status: NUNCA credencial, last4 nem `label`
  // (texto livre). Chaves ratificadas pelo dono em 03/10 (lacuna 3). DELETE (soft) não emite evento.
  'payment_account.created':        { keys: ['paymentAccountId', 'provider', 'glAccountId', 'status'] },
  'payment_account.updated':        { keys: ['paymentAccountId', 'fromStatus', 'toStatus'] },
  'payment_account.credential_set': { keys: ['paymentAccountId', 'credentialKeyVersion', 'fromStatus', 'toStatus'] },
  'payment_account.disabled':       { keys: ['paymentAccountId', 'fromStatus'] },
  // BE-INCR-PAYMENT-PROVIDER PR-2 (P2-4, F8 a do dono 10/10; P2-14) — só ids/status/valor: NUNCA pagador (PII),
  // instrumento (linha digitável/QR), credencial nem a descrição enviada ao provedor.
  'payment_account.credential_invalid': { keys: ['paymentAccountId', 'fromStatus', 'toStatus'] },
  // BE-INCR-PAYMENT-PROVIDER PR-3 (P3-12, G8): job E upload manual; fromUtc/toUtc tirados do arquivo.
  'payment_account.release_report_imported': { keys: ['statementId', 'lineCount', 'fromUtc', 'toUtc'] },
  // Review do #615, A1 (R1 a, dono 2026-10-10): faixa sem movimento — o job avança a watermark SEM extrato.
  // fromUtc/toUtc = faixa do job; fileName = nome do arquivo no provedor (não é PII).
  'payment_account.release_report_empty_range': { keys: ['paymentAccountId', 'fileName', 'fromUtc', 'toUtc'] },
  // Review do #615, A2 (R2 a, dono 2026-10-10): job parado por sobreposição (code = código do erro; sourceIds =
  // ids do provedor já importados, até 50, separados por vírgula) e o destravamento pelo operador.
  'payment_account.release_report_blocked':   { keys: ['paymentAccountId', 'fileName', 'fromUtc', 'toUtc', 'code', 'sourceIds'] },
  'payment_account.release_report_unblocked': { keys: ['paymentAccountId'] },
  // BE-INCR-DFE-ADN-EMISSOR PR-1 (item 6) — só unidade, fingerprint e validade: NUNCA chave, certificado, senha nem CNPJ.
  'fiscal_certificate.set':     { keys: ['unitId', 'fingerprintSha256', 'notAfter'] },
  'fiscal_certificate.removed': { keys: ['unitId', 'fingerprintSha256', 'notAfter'] },
  'collection_charge.created':        { keys: ['collectionChargeId', 'receivableId', 'paymentAccountId', 'kind', 'amountCents', 'status'] },
  'collection_charge.status_changed': { keys: ['collectionChargeId', 'from', 'to', 'providerStatus'] },
  'collection_charge.cancelled':      { keys: ['collectionChargeId', 'fromStatus', 'toStatus', 'providerStatus'] },
  'collection_charge.failed':         { keys: ['collectionChargeId', 'fromStatus', 'toStatus'] },
  // itemCount/kinds (C6b PR-3, Passo 12): tamanho e composição do pacote N-ário — números/enums,
  // nunca sha256 dos EXTRAS (só o do núcleo, que já estava aqui desde a origem).
  'delivery.package_built': { keys: ['deliveryId', 'ecdJobId', 'ecfJobId', 'periodStart', 'periodEnd', 'sha256Ecd', 'sha256Ecf', 'itemCount', 'kinds'] },
  'delivery.sent':          { keys: ['deliveryId', 'contactId', 'attemptCount'] },
  // `reason` é texto livre do operador. LIMITE MEDIDO (review de dependência, 2026-09-10): a máscara compra MENOS do que
  // parece. Ela resolve nomes pelo cadastro `Counterparty` (`PersonNamesReader`), e o PII de terceiro deste incremento mora em
  // `AccountingContact.name/email`, que não está naquele cadastro: o nome do contador digitado à mão entra EM CLARO na trilha
  // append-only. Estender a máscara ao cadastro de contadores ficou fora da spec do incremento, registrado como lacuna de
  // spec. Atenuante: nenhum comando produz `FAILED` hoje, então o evento é inalcançável em produção.
  'delivery.failed':        { keys: ['deliveryId', 'contactId', 'attemptCount', 'reason'], freeText: ['reason'] },
  // BE-INCR-REVIEW-LAYER (nó C11, item 12) — revisão profissional editável. Ids, registro SPED,
  // severidade, resolução e ponteiro (targetType/targetId) só: `description` do achado, `statement`
  // do sign-off e `locator` são texto livre digitado (PII potencial, classe
  // accounting-audit-allowlist-guards) e NUNCA entram. `reviewerName`/`reviewerCrc` entram por
  // decisão do BRIEF (identidade do atestado, como `crcNumber` do contato). `reason` da rejeição
  // entra e é mascarado (`freeText`).
  'review.opened':          { keys: ['reviewId', 'ecdJobId', 'ecfJobId', 'year'] },
  'review.finding_added':   { keys: ['reviewId', 'findingId', 'register', 'severity'] },
  'review.finding_resolved': { keys: ['reviewId', 'findingId', 'resolution', 'targetType', 'targetId'] },
  'review.jobs_replaced':   { keys: ['reviewId', 'fromEcdJobId', 'toEcdJobId', 'fromEcfJobId', 'toEcfJobId'] },
  'review.signed_off':      { keys: ['reviewId', 'reviewerName', 'reviewerCrc', 'assignmentId'] },
  'review.rejected':        { keys: ['reviewId', 'reason', 'assignmentId'], freeText: ['reason'] },
  // BE-INCR-ACCOUNTANT-GOVERNANCE (nó GOV-CONTADOR, BRIEF item 16). CRC espelha `contact.registered`; nunca
  // e-mail, nome ou CPF (D5).
  'accountant_assignment.invited':  { keys: ['assignmentId', 'accountingContactId', 'crcNumber', 'crcUf'] },
  'accountant_assignment.accepted': { keys: ['assignmentId', 'supersededAssignmentId'] },
  'accountant_assignment.ended':    { keys: ['assignmentId', 'fromStatus', 'endedBy', 'reason'], freeText: ['reason'] },
  // BE-INCR-ACCOUNTING-POLICY-VERSION (item 14): só ids e números — o `payload` da proposta fica na linha da versão,
  // NUNCA no evento. `reason` da rejeição é texto livre → `freeText`.
  'policy_version.proposed': { keys: ['policyVersionId', 'target', 'version', 'supersededId'] },
  'policy_version.applied':  { keys: ['policyVersionId', 'target', 'version', 'assignmentId'] },
  'policy_version.rejected': { keys: ['policyVersionId', 'target', 'version', 'reason'], freeText: ['reason'] },
  // EFICIENCIA-FISCAL PR-1 (BRIEF itens 5–7, item 24): ids, prática, enums e centavos — sem PII nem texto livre (a
  // `decisionReason` fica na linha da sugestão, fora do evento — I-13).
  'tax.suggestion.proposed': { keys: ['suggestionId', 'practice', 'subjectType', 'subjectId', 'estimatedSavingCents', 'supersedesId'] },
  'tax.suggestion.accepted': { keys: ['suggestionId', 'practice', 'subjectType', 'subjectId', 'estimatedSavingCents', 'assignmentId', 'policyId'] },
  'tax.suggestion.rejected': { keys: ['suggestionId', 'practice', 'subjectType', 'subjectId', 'estimatedSavingCents', 'assignmentId'] },
  'tax.policy.updated': { keys: ['policyId', 'criterioAlocacao', 'pisoServico', 'vigenteDesde', 'suggestionId', 'expiredSuggestionId'] },
  'tax.policy.service_cost_created': { keys: ['serviceCostId', 'serviceRef', 'custoCents', 'catalogoMinimoCents', 'sourceDocumentId', 'vigenteDesde', 'vigenteAte'] },
  'tax.policy.service_cost_deleted': { keys: ['serviceCostId', 'serviceRef', 'custoCents', 'catalogoMinimoCents', 'sourceDocumentId', 'vigenteDesde', 'vigenteAte'] },
  'sale.fiscal_guard.blocked': { keys: ['saleId', 'criterio', 'codes'] },
  // BE-INCR-FIXED-ASSETS PR-1 (nó C8, item 2/3). `description`/`justification` são texto livre
  // (CUSTOM é digitado pelo operador) e NUNCA entram — só ids/números/enum do que foi criado/oculto.
  'depreciation_rate.created': { keys: ['rateId', 'source', 'ncm', 'annualRateBp', 'lifeYears'] },
  'depreciation_rate.hidden':  { keys: ['rateId', 'source'] },
  // BE-INCR-FIXED-ASSETS PR-2 (nó C8, itens 10/19). `description` do ativo é texto livre (o
  // operador digita) e NUNCA entra — só ids/datas/centavos.
  'fixed_asset.created':   { keys: ['assetId'] },
  'fixed_asset.activated': { keys: ['assetId', 'activatedAt', 'openingAccumulatedCents'] },
  'fixed_asset.disposed':  { keys: ['assetId', 'entryId', 'gainLossCents'] },
  // BE-INCR-FIXED-ASSETS PR-3 (nó C8, item 17). Nenhum texto livre no payload.
  'depreciation.posted':   { keys: ['assetId', 'yearMonth', 'quotaCents', 'entryId'] },
  // I1b (ADR-INCR-UNIT-REKEY item 12, F-RK-6 b) — âncora genesis na cadeia da unidade nova, ligando-a à cadeia selada
  // do unitId legado. Ids/hash/contagens só (sem PII); `tables` é o JSON estável das contagens por tabela.
  'unit.rekeyed': { keys: ['fromUnitId', 'fromHeadHash', 'fromNextSeq', 'tables'] },
  // BE-INCR-RESET-CONSISTENTE item 14 (nó I7, F-I7-4) — "Resetar sistema" removeu a configuração contábil da unidade.
  // `removed` = JSON estável tabela → contagem DAQUELA unidade. `companyLevel` = idem para as tabelas da EMPRESA, sem
  // unitId (`CompanyFiscalProfile`): é do nível da empresa e SE REPETE, igual, no evento de cada unidade resetada —
  // nunca some `companyLevel` entre unidades (dono, questionário, 2026-10-16: "Apaga, conta em toda unidade"). Sem PII.
  'accounting.scope_reset': { keys: ['removed', 'companyLevel'] },
  // ESTOQUE-COM-VALOR (EV-15) — stock adjustment document. Kind, dates, line count and cents as strings; never a product name,
  // the note or the typed reason. `reversed`/`aborted` are the person's decision (the steps after it may be finished by the job).
  'inventory.adjustment_applied': { keys: ['kind', 'occurredOn', 'lineCount', 'valueCents', 'coveredCents', 'postCents', 'entryId'] },
  'inventory.adjustment_reversed': { keys: ['kind', 'reversalDate', 'lineCount', 'valueCents', 'reasonPresent'] },
  'inventory.adjustment_aborted': { keys: ['kind', 'reversalDate', 'lineCount', 'valueCents'] },
};
