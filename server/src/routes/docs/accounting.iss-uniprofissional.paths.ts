/**
 * OpenAPI do ISS fixo da sociedade uniprofissional (EFICIENCIA-FISCAL PR-5, BRIEF itens 28 e 29). Um arquivo por feature.
 * @openapi
 * paths:
 *   /api/accounting/iss-uniprofissional/enquadramentos:
 *     get:
 *       summary: SUP enrolments of the unit (ISS fixo da sociedade uniprofissional)
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'IssUniprofissionalEnquadramentoView[]' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *     post:
 *       summary: Enrol the unit in the SUP regime (document required)
 *       description: >-
 *         Only with a SourceDocument of the unit (municipal registration in the regime or a court decision — P-EF-8) and a
 *         validity window, without overlap in the same municipality (409). SIMPLES ⇒ 400 SUP_VEDADO_NO_SIMPLES (LC 123 art.
 *         18 § 22-A); subitem outside Lei SP 13.701 art. 15 ⇒ 400 SUP_SUBITEM_INELEGIVEL. Audited.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, codMun, subitem, profissionaisHabilitados, documentoTipo, sourceDocumentId, vigenteDesde]
 *               properties:
 *                 unitId: { type: string }
 *                 codMun: { type: string, pattern: '^\d{7}$' }
 *                 subitem: { type: string, pattern: '^\d{2}\.\d{2}$' }
 *                 profissionaisHabilitados: { type: integer, minimum: 1 }
 *                 documentoTipo: { type: string, enum: [INSCRICAO_MUNICIPAL, DECISAO_JUDICIAL] }
 *                 sourceDocumentId: { type: string }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date, nullable: true }
 *       responses:
 *         '201': { description: 'IssUniprofissionalEnquadramentoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *         '409': { description: 'overlapping enrolment in the same municipality' }
 *   /api/accounting/iss-uniprofissional/enquadramentos/{id}:
 *     delete:
 *       summary: Remove a SUP enrolment (soft delete, audited)
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: 'removed' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *   /api/accounting/simulacoes/iss-uniprofissional:
 *     get:
 *       summary: Simulate the year's ISS — invoices (X7 Fase C) × SUP fixed ISS
 *       description: >-
 *         ISS of the year's authorized NFS-e in the unit's municipality (own, not withheld) against 4 quarters of fixed ISS
 *         (Lei SP 13.701 art. 15 §§ 12–13, art. 16; table ISS_FIXO_SUP). profissionais and subitem come from the query or from
 *         the current enrolment. Returns the STJ Tema 1.323 checklist (nothing inferred) and parametrosSha256. Never persists.
 *         SIMPLES ⇒ 400 SUP_VEDADO_NO_SIMPLES.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: ano, required: true, schema: { type: integer, minimum: 2025 } }
 *         - { in: query, name: profissionais, required: false, schema: { type: integer, minimum: 1 } }
 *         - { in: query, name: subitem, required: false, schema: { type: string } }
 *       responses:
 *         '200': { description: 'IssUniprofissionalSimulacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 */
export {};
