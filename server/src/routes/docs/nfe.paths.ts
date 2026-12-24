/**
 * OpenAPI de /api/nfe.
 * Um arquivo por feature: dois PRs que documentam features distintas não tocam o mesmo arquivo
 * (dono, 2026-10-16). O gerador e o docs.ts já leem a pasta src/routes inteira, recursiva.
 * @openapi
 * paths:
 *   /api/nfe/purchase:
 *     post:
 *       summary: Import a purchase NF-e (XML) as one payable plus its stock inbounds
 *       description: 'Multipart upload of an authorized NF-e 4.00 (cStat 100/150, modelo 55). The note is valued by the acquisition cost formula (vProd menos vDesc mais vFrete, vOutro, vIPI and vST; ICMS próprio is NOT deducted) and rateado across the itens with the rounding residue on the last line, so the shares sum EXACTLY to the total. Books ONE payable for the whole note (débito 1.1.6 Estoques, crédito 2.1.2) plus one stock inbound per SKU (two lines resolving to the same product are folded into a single inbound carrying the summed quantity and cost, so the subledger receives the whole note) — every cent through createPayable, never a direct posting. The 44-digit chave de acesso is the business key, so a re-import of the same note is rejected instead of minting a second liability. Every item needs an operator-confirmed cProd to productRef mapping; an unmapped item rejects the whole import.'
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           multipart/form-data:
 *             schema:
 *               type: object
 *               required: [unitId, itemMappings, file]
 *               properties:
 *                 unitId:         { type: string }
 *                 counterpartyId: { type: string, description: 'optional id of the operator-confirmed SUPPLIER counterparty for the emitente (never auto-created)' }
 *                 dueDate:        { type: string, format: date, description: 'YYYY-MM-DD; absent means the NF-e issue date' }
 *                 itemMappings:   { type: string, description: 'JSON array of { cProd, productRef } confirmed by the operator, sent as a string because multipart fields are flat' }
 *                 file:           { type: string, format: binary, description: 'the NF-e XML' }
 *       responses:
 *         '201': { description: 'object with payable (the note liability) and ignoredItems (lines with indTot 0, which do not compose the note total and are neither costed nor received)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/nfe/preview:
 *     post:
 *       summary: Dry-run parse of an NF-e XML (preview before import; nothing is written)
 *       description: 'Multipart upload of an NF-e 4.00 XML. Runs the SAME pure parser the purchase import and the sale reconciliation use, and returns the note summary (chave de acesso, ide, emitente/destinatario, itens with indTot, totais in integer cents, protocolo) plus alreadyImported (a live payable with documentNumber = chave already exists in this unit). Rejects exactly what the import rejects (DTD, modelo != 55, homologacao, cStat outside 100/150, invalid chave). Writes nothing, emits no audit event. BE-INCR-NFE-PREVIEW.'
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           multipart/form-data:
 *             schema:
 *               type: object
 *               required: [unitId, file]
 *               properties:
 *                 unitId: { type: string }
 *                 file:   { type: string, format: binary, description: 'the NF-e XML' }
 *       responses:
 *         '200':
 *           description: 'the parsed note summary'
 *           content:
 *             application/json:
 *               schema: { $ref: '#/components/schemas/NfePreview' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *
 *   /api/nfe/sale:
 *     post:
 *       summary: Cross a sale NF-e with the already-posted sale and attach provenance
 *       description: 'Multipart upload of a sale NF-e plus the EXPLICIT saleId anchor (the XML carries no Luminaris sale id, and matching by value and date would attach the note to the wrong sale). Posts NOTHING — the revenue and CMV were already booked by the salon bridge, so re-posting would duplicate both. Attaches exactly one SourceDocument to the existing entry (the chave de acesso is the human externalRef) and returns a divergence report comparing the NF-e total with the booked total. A note whose sale was never booked is rejected.'
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           multipart/form-data:
 *             schema:
 *               type: object
 *               required: [unitId, saleId, file]
 *               properties:
 *                 unitId: { type: string }
 *                 saleId: { type: string, description: 'explicit operator anchor — the sale whose entry receives the provenance' }
 *                 file:   { type: string, format: binary, description: 'the NF-e XML' }
 *       responses:
 *         '200': { description: 'reconciliation report (totals, difference, divergences, attached SourceDocument id)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 */
/**
 * @openapi
 * paths:
 *   /api/nfe/dfe/status:
 *     get:
 *       summary: Whether NFS-e/NF-e emission is enabled and by which partner (BE-INCR-DFE, nó X10b)
 *       description: >-
 *         Reads DFE_PARTNER_<KIND>/DFE_PARTNER_ENV_<KIND> with fallback to DFE_PARTNER/DFE_PARTNER_ENV —
 *         enabled=false with a named reason when disabled (ADR §7 item 6: nunca em silêncio). Top-level
 *         fields are the NFS-e selection; `porTipo` has one entry per kind (NFSE, NFE, NFCE — BE-INCR-NFCE item 5).
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: '{ enabled, partner, ambiente, reason?, capabilities?, porTipo: { NFSE, NFE, NFCE } }' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *
 *   /api/nfe/dfe/preview:
 *     post:
 *       summary: Dry-run the DPS assembly for a sale without persisting or calling the partner
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, saleId, kind]
 *               properties:
 *                 unitId: { type: string }
 *                 saleId: { type: string }
 *                 kind: { type: string, enum: [NFSE, NFE, NFCE] }
 *       responses:
 *         '200': { description: '{ ok, faltantes, competenciaAlerta, avisos?, payloads, tieOut }' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *
 *   /api/nfe/dfe/documents:
 *     post:
 *       summary: Emit one FiscalDocument per distinct cTribNac of the sale's service lines (F-DFE-16 b)
 *       description: >-
 *         All preconditions (item 14) are checked together before any tx/partner call — a single 400
 *         with the full `faltantes` list. Creates SENT + attempt 1 per document, consumes the DPS
 *         sequence, audits dfe.emitted, then calls the partner post-commit. NF-e/NFC-e (kind=NFE|NFCE) is
 *         rejected loud until the BE-INCR-NFCE assembly (Fase C) lands. ISS retido com alíquota diferente da calculada
 *         para o Simples: 400 ISS_RETIDO_ALIQUOTA_DIVERGENTE com os dois números, até vir `liberacaoAliquotaIss`.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, saleId, kind]
 *               properties:
 *                 unitId: { type: string }
 *                 saleId: { type: string }
 *                 kind: { type: string, enum: [NFSE, NFE, NFCE] }
 *                 liberacaoAliquotaIss: { type: object, required: [motivo], properties: { motivo: { type: string, minLength: 15, maxLength: 255 } }, description: 'alíquota do ISS retido diferente da calculada: motivo escrito, gravado na trilha' }
 *       responses:
 *         '200': { description: 'FiscalDocumentView[] — um por cTribNac distinto da venda' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *     get:
 *       summary: List fiscal documents (filter by saleId and/or status)
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: saleId, required: false, schema: { type: string } }
 *         - { in: query, name: status, required: false, schema: { type: string, enum: [SENT, PROCESSING, AUTHORIZED, REJECTED, CANCELLED] } }
 *         - { in: query, name: pendencias, required: false, schema: { type: boolean }, description: 'item 30 — true filtra só documentos com pendências; exige saleId ou status junto' }
 *       responses:
 *         '200': { description: 'FiscalDocumentView[]' }
 *         '400': { description: 'nem saleId nem status informados' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *
 *   /api/nfe/dfe/documents/{id}:
 *     get:
 *       summary: Read one fiscal document with its attempts
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'FiscalDocumentView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *
 *   /api/nfe/dfe/documents/{id}/consultar:
 *     post:
 *       summary: Re-query the partner for one document's current result (item 27, manual re-check)
 *       description: >-
 *         No-op (devolve a view atual) se o documento já estiver num status terminal
 *         (AUTHORIZED/REJECTED/CANCELLED) — só SENT/PROCESSING são re-consultados.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [unitId], properties: { unitId: { type: string } } }
 *       responses:
 *         '200': { description: 'FiscalDocumentView (atualizada, se houve transição)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/nfe/dfe/documents/{id}/rearmar-polling:
 *     post:
 *       summary: Re-arm the polling job for a document it gave up on (lacunas cf36/3cf5)
 *       description: >-
 *         O job `dfe_poll_pending` desiste de consultar o documento SENT/PROCESSING depois de 8 falhas seguidas (ou erro
 *         permanente) e alerta (`poll.gaveUpAt` na view). Este POST zera a desistência, a contagem de tentativas e o backoff;
 *         o documento NÃO muda de status e não é consultado na hora (volta à fila em 1 a 2 ticks: `listPending` exige `updatedAt < agora − DFE_POLL_AFTER_MS`). Documento que o job não
 *         abandonou, ou já terminal, não é alterado — devolve a view atual.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [unitId], properties: { unitId: { type: string } } }
 *       responses:
 *         '200': { description: 'FiscalDocumentView (poll.gaveUpAt = null depois do re-arme)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/nfe/dfe/documents/{id}/reenviar:
 *     post:
 *       summary: Resend a REJECTED document as a new attempt (item 26)
 *       description: >-
 *         Só de status REJECTED. Payload remontado (perfil/venda corrigidos), tentativa n+1 com ref
 *         novo; a tentativa n permanece intacta. A numeração da DPS NÃO é reconsumida. NF-e/NFC-e (BE-INCR-NFCE PR-4,
 *         EMENDA-3 E3-2 a): mesma série e mesmo nNF, cNF novo e chave recalculada com o dhEmi do reenvio; número com
 *         pedido de inutilização ⇒ 409 DFE_NUMERO_INUTILIZADO. ISS retido divergente da calculada ⇒ 400
 *         ISS_RETIDO_ALIQUOTA_DIVERGENTE; a liberação de uma tentativa não vale para a seguinte.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 liberacaoAliquotaIss: { type: object, required: [motivo], properties: { motivo: { type: string, minLength: 15, maxLength: 255 } }, description: 'alíquota do ISS retido diferente da calculada: motivo escrito, gravado na trilha' }
 *       responses:
 *         '200': { description: 'FiscalDocumentView (status SENT, nova tentativa)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/nfe/dfe/inutilizacoes:
 *     post:
 *       summary: Request the voiding of an NF-e/NFC-e number range (BE-INCR-NFCE item 24)
 *       description: >-
 *         Guardas locais antes da porta ([NFE-INUT-REGRAS], MOC VG Tabela 5-12): nIni ≤ nFin, ≤ 10.000 números, só número
 *         já consumido pela sequência (ambiente da emissão configurada), nenhum número com documento SENT/PROCESSING/
 *         AUTHORIZED/CANCELLED (409 INUT_NUMERO_USADO, rej. 241), sem cruzar pedido REQUESTED/HOMOLOGATED (409
 *         INUT_FAIXA_JA_PEDIDA, rej. 256/563). Adaptador sem inutilização ⇒ 409 DFE_INUT_NAO_SUPORTADA. Vale para toda UF
 *         (EMENDA-3 E3-1 c): a SEFAZ decide. Faixa homologada ⇒ audit dfe.number_voided.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, kind, serie, nIni, nFin, xJust]
 *               properties:
 *                 unitId: { type: string }
 *                 kind: { type: string, enum: [NFE, NFCE] }
 *                 serie: { type: integer, minimum: 0, maximum: 889 }
 *                 nIni: { type: integer, minimum: 1, maximum: 999999999 }
 *                 nFin: { type: integer, minimum: 1, maximum: 999999999 }
 *                 xJust: { type: string, minLength: 15, maxLength: 255 }
 *       responses:
 *         '200': { description: 'FiscalNumberVoidView (status REQUESTED | HOMOLOGATED | REJECTED)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { description: 'INUT_NUMERO_USADO | INUT_FAIXA_JA_PEDIDA | DFE_INUT_NAO_SUPORTADA | unidade apagada' }
 *
 *   /api/nfe/dfe/inutilizacoes/pendentes:
 *     get:
 *       summary: List numbering gaps of NF-e/NFC-e (BE-INCR-NFCE item 25)
 *       description: >-
 *         Números 1..último de cada sequência (todas as séries e ambientes) sem documento SENT/PROCESSING/AUTHORIZED/
 *         CANCELLED e fora de faixa inutilizada homologada. Nada automático. Na UF onde o pedido de inutilização não se
 *         aplica desde 01/11/2026 (AC, BA, SP — parâmetro legal INUT_NAO_SE_APLICA, data de hoje), cada lacuna traz o
 *         aviso e, só na NFC-e, o texto da presunção (Aj. SINIEF 19/16 cl. 11ª § 5º).
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: kind, required: true, schema: { type: string, enum: [NFE, NFCE] } }
 *       responses:
 *         '200': { description: 'LacunaDeNumeracao[] ({ ambiente, serie, numero, documentId, status, avisos, presuncao? })' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/nfe/dfe/documents/{id}/cancelar:
 *     post:
 *       summary: Cancel an AUTHORIZED document (NFS-e e101101 item 29; NF-e/NFC-e 110111, BE-INCR-NFCE item 27)
 *       description: >-
 *         409: OUT_OF_WINDOW (NFS-e E0822; NF-e/NFC-e 501) ou REJECTED pelo parceiro (código do fisco na mensagem)
 *         | DFE_CANCEL_EM_ANDAMENTO (NFS-e com cancelamento pedido há menos de 24 h e sem evento; BE-INCR-DFE-EVENTOS item 19).
 *         202: o fisco ainda não decidiu (NFS-e, PROCESSING) — o pedido fica em voo e o job de eventos conclui (item 18).
 *         NFS-e com analiseFiscal: true (BE-INCR-DFE-EVENTOS PR-3, item 20; Guia do Emissor Web §5.3) pede a análise fiscal
 *         do cancelamento (e101103) depois do 409 OUT_OF_WINDOW → 200 com status CANCEL_ANALYSIS; 409
 *         DFE_ANALISE_NAO_SUPORTADA quando o adaptador não a pede. O desfecho (e105104 / e105105) vem pelo job de eventos.
 *         O corpo tem a forma do tipo do documento: NFS-e cMotivo/xMotivo; NF-e/NFC-e xJust (forma trocada = 400).
 *         Só de status AUTHORIZED. Nunca toca a venda nem o razão. OUT_OF_WINDOW/REJECTED do
 *         parceiro viram 409 tipado; CANCELLED retira a proveniência anexada (F-DFE-18, soft-delete).
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               oneOf:
 *                 - type: object
 *                   description: NFS-e (Anexo II e101101)
 *                   required: [unitId, cMotivo, xMotivo]
 *                   properties:
 *                     unitId: { type: string }
 *                     cMotivo: { type: integer, enum: [1, 2, 9], description: '1 erro na emissão | 2 serviço não prestado | 9 outros' }
 *                     xMotivo: { type: string, minLength: 15, maxLength: 255 }
 *                     analiseFiscal: { type: boolean, enum: [true], description: 'PR-3 — pede o e101103 (análise fiscal do cancelamento) em vez do e101101' }
 *                 - type: object
 *                   description: NF-e / NFC-e (evento 110111, MOC 7.0 VG Tabela 5-37)
 *                   required: [unitId, xJust]
 *                   properties:
 *                     unitId: { type: string }
 *                     xJust: { type: string, minLength: 15, maxLength: 255 }
 *       responses:
 *         '200': { description: "FiscalDocumentView (status CANCELLED, ou CANCEL_ANALYSIS com analiseFiscal) + avisos (['fora_da_janela_configurada'] quando passou do prazo — perfil, ou na NF-e/NFC-e o nacional de 24 h / 30 min; só aviso, BE-INCR-DFE-EVENTOS item 5, BE-INCR-NFCE item 27)" }
 *         '202': { description: "FiscalDocumentView (status ainda AUTHORIZED) + avisos com 'cancelamento_em_andamento' — o fisco devolveu PROCESSING; o job de eventos aplica o e101101 quando ele aparecer (BE-INCR-DFE-EVENTOS item 19)" }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/nfe/dfe/documents/{id}/substituir:
 *     post:
 *       summary: Substitute an authorized NFS-e (BE-INCR-DFE-EVENTOS item 11, DPS with infDPS/subst)
 *       description: >-
 *         409: DFE_STATUS_INVALIDO | DFE_SUBSTITUICAO_EXISTENTE | DFE_SUBST_FORA_DO_TETO | DFE_SUBST_NAO_SUPORTADA
 *         400: ISS_RETIDO_ALIQUOTA_DIVERGENTE sem `liberacaoAliquotaIss`
 *         Cria o documento substituto (DPS nova com o grupo subst apontando a chave da original; Anexo I [113]-[116]).
 *         Quando a substituta é autorizada, a original vira CANCELLED na mesma transação (e105102 gerado pelo fisco).
 *         Fora do prazo do município configurado no perfil e cMotivo fora de 01/02 só gera aviso (E0050, nível 3).
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, cMotivo]
 *               properties:
 *                 unitId: { type: string }
 *                 cMotivo: { type: string, enum: ['01', '02', '03', '04', '05', '99'], description: 'TSCodJustSubst (XSD 1.01)' }
 *                 xMotivo: { type: string, minLength: 15, maxLength: 255, description: 'obrigatório com cMotivo 99 (RN E0078)' }
 *                 liberacaoAliquotaIss: { type: object, required: [motivo], properties: { motivo: { type: string, minLength: 15, maxLength: 255 } }, description: 'alíquota do ISS retido diferente da calculada: motivo escrito, gravado na trilha' }
 *       responses:
 *         '201': { description: 'FiscalDocumentView da substituta (SENT) + avisos' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *         '422': { description: 'SUBSTITUICAO_BLOQUEADA — muda campo congelado por E0060/E0061' }
 *
 *   /api/nfe/dfe/documents/{id}/ficha:
 *     get:
 *       summary: DPS of the current attempt, raw, for the manual-mode form (BE-INCR-DFE-MANUAL item 14)
 *       description: >-
 *         Devolve a DPS da tentativa corrente sem formatação (a máscara, a vírgula decimal e a ordem das etapas do
 *         portal são da tela). Contém dado do tomador: só com canReadFiscalDocument.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: '{ documentId, status, currentAttemptNo, payload }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *
 *   /api/nfe/dfe/documents/{id}/danfe:
 *     get:
 *       summary: DANFE PDF of an authorized NF-e 55 (NFE-DANFE-IBSCBS PR-3 item 19)
 *       description: >-
 *         Gera sob demanda o DANFE (NT 2026.010) só a partir do nfeProc anexado ao documento; nada é gravado.
 *         Policy canReadFiscalDocument, a mesma da leitura por id.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200':
 *           description: PDF (Content-Disposition attachment; filename="danfe-<chave>.pdf")
 *           content:
 *             application/pdf:
 *               schema: { type: string, format: binary }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { description: 'Unidade ou documento fiscal inexistente (ou de outro tenant)' }
 *         '409': { description: 'DANFE_DOCUMENTO_NAO_AUTORIZADO (status fora de AUTHORIZED/AUTHORIZED_DIVERGENT) ou DANFE_SEM_XML' }
 *         '422': { description: 'DANFE_SO_NFE (documento NFS-e) ou DANFE_NFCE_NO_FE (NFC-e, DANFE do frontend)' }
 *
 *   /api/nfe/dfe/documents/{id}/retorno-manual:
 *     post:
 *       summary: Register the authorized NFS-e XML downloaded from the public portal (manual mode, item 11)
 *       description: >-
 *         409: documento não é do modo manual ou não está SENT/PROCESSING
 *         Só documento do modo manual (partner=manual) em SENT/PROCESSING. O XML tem a assinatura conferida (E1630/E1634),
 *         é relido contra a DPS enviada e autoriza o documento. Identidade divergente (prestador, chave já usada, nota
 *         anterior ao documento, origem fora do portal) ⇒ 422 sem escrita. Conteúdo divergente ⇒ AUTHORIZED_DIVERGENT
 *         (só sai cancelando).
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           multipart/form-data:
 *             schema:
 *               type: object
 *               required: [unitId, file]
 *               properties:
 *                 unitId: { type: string }
 *                 file: { type: string, format: binary, description: 'XML da NFS-e autorizada' }
 *                 pdf: { type: string, format: binary, description: 'DANFSe (opcional)' }
 *       responses:
 *         '200': { description: 'FiscalDocumentView (AUTHORIZED ou AUTHORIZED_DIVERGENT) + releitura' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *         '422': { description: 'XML inválido, assinatura inválida ou identidade divergente' }
 *
 *   /api/nfe/dfe/documents/{id}/rejeicao-manual:
 *     post:
 *       summary: Register that the public portal rejected the data (manual mode, item 12)
 *       description: "409: documento não é do modo manual ou não está SENT/PROCESSING"
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, errors]
 *               properties:
 *                 unitId: { type: string }
 *                 errors:
 *                   type: array
 *                   minItems: 1
 *                   maxItems: 20
 *                   items:
 *                     type: object
 *                     required: [code, message]
 *                     properties:
 *                       code: { type: string, maxLength: 20 }
 *                       message: { type: string, maxLength: 500 }
 *       responses:
 *         '200': { description: 'FiscalDocumentView (status REJECTED)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/nfe/dfe/documents/{id}/cancelamento-manual:
 *     post:
 *       summary: Register a cancellation (e101101) or a fiscal-analysis event (e101103/e105104/e105105) done on the public portal, with the event XML (manual mode, item 13; X11 PR-3)
 *       description: >-
 *         409: documento não é do modo manual, ou o status não é o que o evento pede (e101101/e101103 → AUTHORIZED*;
 *         e105104/e105105 → CANCEL_ANALYSIS). O evento tem de ser desta chave (chNFSe). cMotivo do corpo = o do XML
 *         (e101101/e101103) ou o do pedido de análise gravado (e105104/e105105). e101101/e105104 → CANCELLED (retira a
 *         proveniência); e101103 → CANCEL_ANALYSIS; e105105 → o status de antes da análise. Nunca toca a venda nem o razão.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           multipart/form-data:
 *             schema:
 *               type: object
 *               required: [unitId, cMotivo, xMotivo, file]
 *               properties:
 *                 unitId: { type: string }
 *                 cMotivo: { type: integer, enum: [1, 2, 9] }
 *                 xMotivo: { type: string, minLength: 15, maxLength: 255 }
 *                 file: { type: string, format: binary, description: 'XML do evento: e101101, e101103, e105104 ou e105105' }
 *       responses:
 *         '200': { description: 'FiscalDocumentView (CANCELLED, CANCEL_ANALYSIS ou o status de antes da análise)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *         '422': { description: 'evento inválido, de outra NFS-e ou com cMotivo diferente' }
 *
 *   /api/nfe/dfe/webhook/{partner}:
 *     post:
 *       summary: Partner webhook — wakes up a re-query, never transitions state directly (item 28, F-DFE-12)
 *       description: >-
 *         Rota PÚBLICA (publicApiRoutes) — sem Bearer. Assinatura inválida, `:partner` diferente do
 *         parceiro habilitado, ou adaptador sem capabilities.webhook ⇒ 401 sem efeito (0 escrita).
 *         Null/File (os únicos adaptadores deste BRIEF) ⇒ 401 sempre — nenhum tem webhook real.
 *       tags: [Accounting]
 *       security: []
 *       parameters:
 *         - { in: path, name: partner, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'assinatura válida — re-consulta disparada (ou nada a fazer)' }
 *         '401': { description: 'assinatura inválida / parceiro não habilitado / sem capability de webhook' }
 */
export {};
