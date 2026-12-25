/**
 * OpenAPI de /api/sales.
 * Um arquivo por feature: dois PRs que documentam features distintas não tocam o mesmo arquivo
 * (dono, 2026-10-16). O gerador e o docs.ts já leem a pasta src/routes inteira, recursiva.
 * @openapi
 * paths:
 *   /api/sales:
 *     post:
 *       summary: Create a sale with its items (and optionally finalize it) in a single transaction
 *       tags: [Sales]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               additionalProperties: false
 *               required: [attemptKey, salesTableId, saleItemsTableId, sale, items, finalize]
 *               properties:
 *                 attemptKey:       { type: string, minLength: 16, maxLength: 128, description: "Client-generated attempt key, repeated on retry: same key and content returns the sale already recorded." }
 *                 salesTableId:     { type: string }
 *                 saleItemsTableId: { type: string }
 *                 sale:             { type: object, description: "Sale header fields; status is always written as Draft." }
 *                 items:            { type: array, minItems: 1, maxItems: 100, items: { type: object }, description: "Item fields; saleId is set by the server." }
 *                 finalize:         { type: boolean }
 *       responses:
 *         '201':
 *           description: Created sale record
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean, example: true }
 *                   data: { type: object }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *         '409': { description: "The attempt key already recorded a sale with different content, or that sale was deleted" }
 *
 *   /api/sales/cancel:
 *     post:
 *       summary: Cancel a salon sale (Draft releases the reservation only; Finalized reverses the revenue entry)
 *       tags: [Sales]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [tableId, saleId]
 *               properties:
 *                 tableId: { type: string }
 *                 saleId:  { type: string }
 *                 reason:  { type: string, description: "Optional reason recorded on the sale (audit)." }
 *       responses:
 *         '200':
 *           description: Updated sale record (status Cancelled)
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean, example: true }
 *                   data: { type: object }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *
 *   /api/sales/return:
 *     post:
 *       summary: Return a finalized salon sale (status → Returned; books a contra-revenue entry)
 *       tags: [Sales]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [tableId, saleId]
 *               properties:
 *                 tableId: { type: string }
 *                 saleId:  { type: string }
 *                 reason:  { type: string, description: "Optional reason recorded on the sale (audit)." }
 *       responses:
 *         '200':
 *           description: Updated sale record (status Returned)
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean, example: true }
 *                   data: { type: object }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *
 *   /api/sales/pay:
 *     post:
 *       summary: Register payment for a finalized salon sale (paymentStatus → Paid; books the settlement entry)
 *       description: >-
 *         The only sanctioned path to move a Finalized sale to Paid. Performs a whitelisted
 *         isSystem write (paymentStatus/paymentMethod/paidAt/paidByUserId/paymentReference) and,
 *         post-commit, books D <account by paymentMethod> / C 1.1.2 A Receber (sourceType
 *         sale.settled). Settlement is deferred if the revenue entry does not yet exist.
 *       tags: [Sales]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [tableId, saleId, paymentMethod]
 *               properties:
 *                 tableId:          { type: string }
 *                 saleId:           { type: string }
 *                 paymentMethod:    { type: string, enum: [Credit Card, Debit Card, Cash, Pix, Package Balance] }
 *                 paidAt:           { type: string, description: "ISO datetime the payment occurred (settlement date). Defaults to now." }
 *                 paymentReference: { type: string, description: "Optional external reference (NSU, transaction id…)." }
 *       responses:
 *         '200':
 *           description: Updated sale record (paymentStatus Paid)
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean, example: true }
 *                   data: { type: object }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { $ref: '#/components/responses/UnitDeleted' }
 *
 *   /api/sales/{id}/fiscal-check:
 *     post:
 *       summary: Fiscal guard of a sale (floor, discount allocation, catalog-price invariants; EFICIENCIA-FISCAL PR-1)
 *       description: >-
 *         Reads the sale and its items through the DynamicTable repository, records the product cost snapshot
 *         (custoSnapshotCents) on the first check after finalize, allocates the header discount by the unit policy
 *         (PROPORCIONAL_CATALOGO by default) and returns BLOCK/WARN violations with their legal basis. The same check is
 *         a precondition of the NFS-e (BLOCK means emissao_bloqueada). Cents are strings. Scope is the sale unit.
 *       tags: [Sales]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: false
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false }
 *       responses:
 *         '200':
 *           description: FiscalCheckResponse { saleId, ok, criterio, violations, alocacao, economiaPotencialCents, suggestionId }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 */
export {};
