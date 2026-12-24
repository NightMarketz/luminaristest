import type { AuditEventCatalog } from '../../../../../platform/public/audit.types';

/**
 * Eventos da contabilidade que só existem no Brasil: SPED, plano referencial da RFB, Lalur, Simples, MIT, Reinf, IBS/CBS, benefício
 * municipal de ISS, JCP, DF-e e as credenciais dele (CSC, PSC e assinador). Evento de conceito que existe em todo país fica em
 * `accounting/domain/audit/`, mesmo com chave brasileira no payload.
 */
export const ACCOUNTING_BR_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-9 / 9B — versioned Account→RFB referential mapping authoring. Only the
  // mapping identity (accountId + referentialCode + mappingVersion); the denormalized
  // `label` snapshot and any other provenance/PII is dropped. batch/copy per-item audit
  // reuses `referential.mapping.set` (one honest per-item trail), so no distinct
  // `.batch`/`.copy` event exists — the allowlist maps only events actually emitted.
  'referential.mapping.set':   { keys: ['accountId', 'referentialCode', 'mappingVersion'] },
  'referential.mapping.unset': { keys: ['accountId', 'referentialCode', 'mappingVersion'] },
  // IBS-CBS-2027 PR-3 (item 16): PENDENTE → APROPRIADO do crédito de IBS/CBS — ids, tributo, valor e dia; sem PII.
  'payable.ibs_cbs_credit.appropriated': { keys: ['payableId', 'tributo', 'amountCents', 'sourceDocumentId', 'apropriadoEm'] },
  // BE-INCR-SPED — ECD/ECF file generation jobs. Job id + kind + year + file hash + line count;
  // never the file bytes or account balances (PII-safe).
  'sped.ecd_generated': { keys: ['jobId', 'kind', 'year', 'mappingVersion', 'sha256', 'lineCount'] },
  // `lalurEntries` (BE-INCR-SPED-ECF-FASE3B item 18): CONTAGEM de ajustes do e-Lalur que entraram no
  // arquivo do Real — número, nunca conteúdo (código/valor/histórico ficam nos eventos lalur.*).
  'sped.ecf_generated': { keys: ['jobId', 'kind', 'year', 'sha256', 'lineCount', 'lalurEntries'] },
  // BE-INCR-NFCE (nó X10a, item 26): perfil fiscal do produto no Brasil — só códigos (xProd é texto livre, fica fora).
  'br_product_fiscal_profile.updated': { keys: ['productRef', 'cAtivSN'] },
  // SIMPLES-PISO-ANEXO-XI bloco 1 (BRIEF item 1) — benefício municipal de ISS: códigos/enum/datas; a legislação
  // concessiva (texto livre) fica FORA do evento.
  'iss_beneficio_municipal.created': { keys: ['codMun', 'tipo', 'cTribNacPrefixos', 'reducaoBpPorFaixa', 'vigenteDesde', 'vigenteAte'] },
  'iss_beneficio_municipal.updated': { keys: ['codMun', 'tipo', 'cTribNacPrefixos', 'reducaoBpPorFaixa', 'vigenteDesde', 'vigenteAte'] },
  'iss_beneficio_municipal.deleted': { keys: ['codMun', 'tipo', 'cTribNacPrefixos', 'reducaoBpPorFaixa', 'vigenteDesde', 'vigenteAte'] },
  // IBS-CBS-2027 PR-2 (item 13) — ids, ano, mês, tributo e saldo em string; a memória fica FORA. Sem PII.
  'tax.ibs_cbs_assessment.confirmed': { keys: ['assessmentId', 'anoCalendario', 'mes', 'tributo', 'saldoCents'] },
  'tax.ibs_cbs_assessment.superseded': { keys: ['assessmentId', 'supersededById', 'anoCalendario', 'mes', 'tributo', 'saldoCents'] },
  // BE-INCR-MIT-EXPORT PR-2 (nó X9, item 16; D12, invariante 9) — sem CPF, e-mail, telefone nem conteúdo do arquivo.
  'tax.mit_export.generated': { keys: ['mitExportId', 'anoCalendario', 'mes', 'sha256', 'apuracaoIds'] },
  // BE-INCR-EFD-REINF PR-1 (gates do BRIEF §4): ids, competência, hash e a contagem por tipo de evento (JSON) — sem CPF/CNPJ.
  'tax.reinf_batch.generated': { keys: ['batchId', 'competencia', 'sha256', 'contagemPorTipo'] },
  // BE-INCR-SIMPLES-NACIONAL PR-3 (nó X14, item 24): SIMPLES_DAS_REGISTRADO / _SUBSTITUIDO — ids, competência e centavos
  // como string; o número do DAS e a memória ficam FORA.
  'tax.simples_das.registrado': { keys: ['apuracaoId', 'competencia', 'valorOficialCents', 'totalCalculadoCents', 'divergenciaCents'] },
  'tax.simples_das.substituido': { keys: ['apuracaoId', 'competencia', 'valorOficialCents', 'totalCalculadoCents', 'divergenciaCents', 'supersedesId'] },
  // RETENCOES-FONTE item 25: a pessoa confirmou a receita com ISS retido fora do DAS, antes de registrar.
  'tax.simples_das.iss_retido_confirmado': { keys: ['competencia', 'declaradoCents', 'calculadoCents', 'notas', 'aConferir'] },
  // BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-8 (a): PDF anexado a DAS já registrado (anteriorSourceDocumentId ausente quando não havia).
  'tax.simples_das.documento_anexado': { keys: ['apuracaoId', 'competencia', 'sourceDocumentId', 'anteriorSourceDocumentId'] },
  // BE-INCR-SIMPLES-CAIXA PR-3 (nó X14-CAIXA, itens 20–21): ids, centavos em string, enum e data; a evidência (texto
  // livre) fica FORA do evento.
  'tax.simples_incobravel.registrado': { keys: ['incobravelId', 'saleId', 'valorCents', 'meioCobranca', 'data'] },
  'tax.simples_incobravel.removido': { keys: ['incobravelId', 'saleId'] },
  // X13 PR-2 item 16 (F-XP-5 a): o recibo da ECF é número de controle da RFB, não PII.
  'company_fiscal_profile.ecf_transmitted': { keys: ['anoCalendario', 'ecfRecibo', 'regime'] },
  // BE-INCR-IRRF-DISTRIBUICAO PR-4 (item 33): JCP — ids e valores; os sócios ficam nas alocações, fora da trilha.
  'interest_on_equity.confirmed': { keys: ['calculationId', 'anoCalendario', 'periodo', 'forma', 'dataCredito', 'totalCents', 'irrfCents', 'limiteDedutivelCents', 'excessoCents'] },
  'interest_on_equity.lalur_recorded': { keys: ['calculationId', 'lalurEntryIds'] },
  'jcp.cancel_requested': { keys: ['calculationId', 'reversalDate'] }, // CANCELLING PR-1 (c4d3): a intenção gravada antes do estorno (o JCP não tem motivo)
  'interest_on_equity.cancelled': { keys: ['calculationId', 'entryId', 'lalurEntryIds'] },
  // BE-INCR-DFE (nó X10b, PR-2, item 40) — ciclo SENT (Fase D acrescenta authorized/rejected/cancelled).
  'dfe.emitted': { keys: ['documentId', 'kind', 'attemptNo', 'ref', 'vServCents', 'ambiente'] },
  // RETENCOES-FONTE item 25 (P2, dono 24/12/2026) — alíquota do ISS retido divergente liberada: os dois números e o motivo escrito de quem liberou.
  'dfe.iss_rate_override': { keys: ['documentId', 'attemptNo', 'cTribNac', 'competencia', 'aliquotaNota', 'aliquotaEfetiva', 'mesReferencia', 'reason'], freeText: ['reason'] },
  // Lacuna 3cf5 (P1.4, dono 25/11) — re-arme MANUAL da consulta do documento que o job abandonou. Ids e o instante da desistência; sem PII.
  'dfe.poll_rearmed': { keys: ['documentId', 'unitId', 'gaveUpAt'] },
  // BE-INCR-DFE (nó X10b, PR-3, item 40) — ciclo de vida do documento após o SENT.
  'dfe.authorized': { keys: ['documentId', 'partnerRef', 'nNFSe', 'chaveOuCodigo', 'sourceDocumentId'] },
  'dfe.rejected': { keys: ['documentId', 'attemptNo', 'errorCodes'] },
  'dfe.denied': { keys: ['documentId', 'attemptNo', 'errorCodes'] }, // uso denegado (cStat 110/301/302): só códigos, sem PII
  'dfe.cancelled': { keys: ['documentId', 'cMotivo', 'evento'] }, // evento: BE-INCR-DFE-EVENTOS PR-2 (Q2) — e101101|e305101|e105104|e105102, sem PII
  // BE-INCR-DFE-MANUAL (item 15) — resultado da releitura no retorno manual. Nomes de campo divergentes NÃO entram
  // (ficam no resultJson da tentativa, sem PII); aqui só o veredito e a contagem.
  'dfe.manual_result': { keys: ['documentId', 'attemptNo', 'releitura', 'nDivergencias'] },
  // BE-INCR-DFE-EVENTOS (nó X11, item 14) — a substituta autorizada cancelou a original (e105102). Sem PII.
  'dfe.substituted': { keys: ['documentId', 'substituteDocumentId', 'cMotivo'] },
  // BE-INCR-DFE-EVENTOS PR-3 (item 20; dono 07/11): entrada (e101103) e saída por indeferimento (e105105) da análise fiscal do
  // cancelamento. cMotivo = do pedido (1|2|9) ou da resposta (1|2). Sem PII: o CPFAgTrib do e105104/e105105 nunca é lido.
  'dfe.cancel_analysis': { keys: ['documentId', 'evento', 'cMotivo'] },
  // BE-INCR-NFCE (nó X10a, item 26) — faixa inutilizada homologada (F-NFCE-5 a). Sem PII (o xJust fica na linha, não aqui).
  'dfe.number_voided': { keys: ['voidId', 'kind', 'serie', 'nIni', 'nFin', 'ambiente'] },
  // X10a PR-7 (EMENDA-PSC E-5) — NUNCA token, segredo OAuth, code_verifier nem CNPJ.
  'psc_credential.authorized': { keys: ['unitId', 'pscProviderId', 'certNotAfter'] },
  'psc_credential.removed':    { keys: ['unitId', 'pscProviderId', 'certNotAfter'] },
  'psc_provider.set':          { keys: ['pscProviderId', 'nome'] },
  'psc_provider.removed':      { keys: ['pscProviderId', 'nome'] },
  // X10a EMENDA-4 AL-16 (AL-PR-2) — assinador local: unidade, dispositivo, CNPJ-RAIZ, validade e sha256 do DER. NUNCA o
  // certificado, o subject (o e-CNPJ traz o CPF do responsável, OID 2.16.76.1.3.4), o token nem o código de pareamento.
  'dfe_signer.paired':  { keys: ['unitId', 'dispositivoId', 'certCnpjRaiz', 'certNotAfter', 'certThumbprint', 'vinculo'] },
  'dfe_signer.revoked': { keys: ['unitId', 'dispositivoId', 'certCnpjRaiz', 'certNotAfter', 'certThumbprint', 'motivo', 'dispositivoRevogado'] },
  // X10a PR-8 (D-2026-10-29-X10A-PR7-9-FORKS decisão 3) — só unidade, ambiente e o identificador do CSC: NUNCA o CSC.
  'nfce_csc.set':     { keys: ['unitId', 'ambiente', 'cscId'] },
  'nfce_csc.removed': { keys: ['unitId', 'ambiente', 'cscId'] },
  // X10a PR-9 (EMENDA-1 item 26; D-2026-10-29-X10A-PR7-9-FORKS decisões 4 e 8) — entrada e saída da contingência off-line da
  // NFC-e. O xJust (texto livre do operador) fica na linha, não aqui.
  'dfe.contingency_entered': { keys: ['unitId', 'ambiente', 'origem', 'dhCont'] },
  'dfe.contingency_left':    { keys: ['unitId', 'ambiente', 'origem'] },
  // BE-INCR-SPED-ECF-FASE3B item 11 (Fork 4→b) — e-Lalur/e-Lacs store. Ids, catalog codes and cents
  // only: `histLancamento` (M300.HIST_LAN_LAL, free text typed by the operator) and the Parte B
  // `descricao` NEVER enter the hash-chained trail (item 18: sem PII, sem texto livre).
  'lalur.entry_created':    { keys: ['entryId', 'livro', 'codigo', 'quarter', 'year', 'valorCents', 'indRelacao', 'parteBId', 'accountId'] },
  'lalur.entry_updated':    { keys: ['entryId', 'livro', 'codigo', 'quarter', 'year', 'valorCents', 'indRelacao', 'parteBId', 'accountId'] },
  'lalur.entry_archived':   { keys: ['entryId', 'livro', 'codigo', 'quarter', 'year'] },
  'lalur.parte_b_created':  { keys: ['parteBId', 'codCtaB', 'codTributo', 'codPbRfb', 'saldoIniCents', 'indSaldoIni'] },
  'lalur.parte_b_updated':  { keys: ['parteBId', 'codCtaB', 'codTributo', 'codPbRfb', 'saldoIniCents', 'indSaldoIni'] },
  'lalur.parte_b_archived': { keys: ['parteBId', 'codCtaB', 'codTributo'] },
  // ECF Fase 3C (ADR EMENDA 2026-09-12, 3ª; BRIEF 3C item 4/10): movimento M410 — ids, período, indicador,
  // valor, origem; `historico` é texto livre e NUNCA entra. Fechamento — contagem + sha256 do conjunto de
  // saldos (nunca os valores; item 10).
  'lalur.movement_created':  { keys: ['movementId', 'parteBId', 'contrapartidaId', 'year', 'quarter', 'indicador', 'valorCents', 'origem'] },
  'lalur.movement_updated':  { keys: ['movementId', 'parteBId', 'contrapartidaId', 'year', 'quarter', 'indicador', 'valorCents', 'origem'] },
  'lalur.movement_archived': { keys: ['movementId', 'parteBId', 'contrapartidaId', 'year', 'quarter', 'indicador', 'valorCents', 'origem'] },
  'lalur.parte_b_closed':    { keys: ['closingId', 'year', 'quarter', 'accounts', 'balancesSha256', 'reclosed'] },
  'lalur.parte_b_reopened':  { keys: ['closingId', 'year', 'quarter', 'accounts', 'balancesSha256'] },
  // BE-INCR-FIXED-ASSETS PR-4 (nó C8, Bloco G, itens 21/22). `descRtf`/`justification` são texto
  // livre do operador (o RTF do Termo, a justificativa da dispensa) e NUNCA entram — só
  // ids/kind/sha256/year (accountingRectification classe accounting-audit-allowlist-guards).
  'sped.ecd_substituted':          { keys: ['jobId', 'supersedesJobId', 'kind', 'year', 'sha256'] },
  'sped.ecf_rectified':            { keys: ['jobId', 'supersedesJobId', 'kind', 'year', 'sha256'] },
  'sped.ecf_rectification_waived': { keys: ['jobId', 'year'] },
};
