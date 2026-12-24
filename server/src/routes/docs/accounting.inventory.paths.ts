/**
 * OpenAPI de /api/accounting/inventory (BE-INCR-ESTOQUE-COM-VALOR). Um arquivo por feature (dono, 2026-10-16).
 * @openapi
 * paths:
 *   /api/accounting/inventory:
 *     get:
 *       summary: List the valued stock of a unit (perpetual inventory subledger)
 *       description: >-
 *         averageCostCents is derived (totalValueCents / qtyOnHand, half up) and null with nothing on hand.
 *         ledgerDifferenceCents (ledger minus subledger, the inventory check of the tie-out) and openingToClassifyCents
 *         (credit balance of the provisional opening account, null while the unit does not have it) are of the whole
 *         unit, not of the page.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: status, schema: { type: string, enum: [ACTIVE, ARCHIVED] } }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200':
 *           description: One page of valued items and the two unit balances
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean }
 *                   data:
 *                     type: object
 *                     required: [items, total, ledgerDifferenceCents, openingToClassifyCents]
 *                     properties:
 *                       items:
 *                         type: array
 *                         items:
 *                           type: object
 *                           required: [id, productRef, description, qtyOnHand, totalValueCents, averageCostCents]
 *                           properties:
 *                             id: { type: string }
 *                             productRef: { type: string }
 *                             description: { type: string, nullable: true }
 *                             qtyOnHand: { type: integer }
 *                             totalValueCents: { type: integer }
 *                             averageCostCents: { type: integer, nullable: true }
 *                       total: { type: integer }
 *                       ledgerDifferenceCents: { type: integer }
 *                       openingToClassifyCents: { type: integer, nullable: true }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *
 *   /api/accounting/inventory/unvalued:
 *     get:
 *       summary: List the sale products with units the subledger does not value
 *       description: unvaluedQty = physicalQty + soldWithoutCostQty - valuedQty, only when positive.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200':
 *           description: The products, by name
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean }
 *                   data:
 *                     type: array
 *                     items:
 *                       type: object
 *                       required: [productRef, physicalQty, soldWithoutCostQty, valuedQty, unvaluedQty]
 *                       properties:
 *                         productRef: { type: string }
 *                         physicalQty: { type: integer }
 *                         soldWithoutCostQty: { type: integer }
 *                         valuedQty: { type: integer }
 *                         unvaluedQty: { type: integer, minimum: 1 }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *
 *   /api/accounting/inventory/adjustments:
 *     get:
 *       summary: List the stock adjustments of a unit, the newest first
 *       description: Each item is the adjustment without its lines, with lineCount in their place.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200':
 *           description: One page and the total
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean }
 *                   data:
 *                     type: object
 *                     required: [items, total]
 *                     properties:
 *                       items:
 *                         type: array
 *                         items:
 *                           allOf:
 *                             - $ref: '#/components/schemas/StockAdjustmentHeader'
 *                             - { type: object, required: [lineCount], properties: { lineCount: { type: integer } } }
 *                       total: { type: integer }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create and apply a stock adjustment (physical, value and ledger)
 *       description: >-
 *         OPENING brings in units that are not in stock yet; VALUATION gives value to units already there. The same clientKey
 *         with the same body returns the same adjustment. A step that stops is not an error, the answer is the adjustment in
 *         APPLYING with blockedReason, to be retried or aborted.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, clientKey, kind, occurredOn, lines]
 *               properties:
 *                 unitId: { type: string }
 *                 clientKey: { type: string, format: uuid }
 *                 kind: { type: string, enum: [OPENING, VALUATION] }
 *                 occurredOn: { type: string, format: date }
 *                 note: { type: string, maxLength: 280 }
 *                 lines:
 *                   type: array
 *                   minItems: 1
 *                   maxItems: 500
 *                   items:
 *                     type: object
 *                     required: [productRef, qty, unitCostCents]
 *                     properties:
 *                       productRef: { type: string }
 *                       qty: { type: integer, minimum: 1, maximum: 2147483647 }
 *                       unitCostCents: { type: integer, minimum: 1 }
 *       responses:
 *         '200': { $ref: '#/components/responses/StockAdjustment' }
 *         '201': { $ref: '#/components/responses/StockAdjustment' }
 *         '400': { description: "Invalid body, DUPLICATE_PRODUCT_LINE, or a product rule (details.products lists them)" }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { description: "ADJUSTMENT_KEY_REUSED (same clientKey, another body) | ADJUSTMENT_BUSY" }
 *         '422': { description: ACCOUNTING_PERIOD_NOT_OPEN }
 *
 *   /api/accounting/inventory/adjustments/{id}:
 *     get:
 *       summary: Get one stock adjustment with its lines
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { $ref: '#/components/responses/StockAdjustment' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *
 *   /api/accounting/inventory/adjustments/{id}/retry:
 *     post:
 *       summary: Run again the steps of an adjustment that stopped, applying or reversing
 *       description: >-
 *         date moves the ledger entry still to be made to another day (occurredOn while applying, reversalDate while
 *         reversing). Once the entry exists its day does not change. An applied adjustment whose opening-balance entry
 *         stopped (blockedReason) gets that entry on date, never earlier than the stock and the balance it settles. With
 *         nothing stopped, a finished adjustment is returned as it is.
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
 *                 date: { type: string, format: date }
 *       responses:
 *         '200': { $ref: '#/components/responses/StockAdjustment' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *         '409': { description: "INVALID_STATE (the entry exists with another date) | ADJUSTMENT_BUSY" }
 *         '422': { description: ACCOUNTING_PERIOD_NOT_OPEN }
 *
 *   /api/accounting/inventory/adjustments/{id}/abort:
 *     post:
 *       summary: Give up on an adjustment that stopped while applying, undoing what it had done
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
 *               required: [unitId, reversalDate]
 *               properties:
 *                 unitId: { type: string }
 *                 reversalDate: { type: string, format: date }
 *       responses:
 *         '200': { $ref: '#/components/responses/StockAdjustment' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *         '409': { description: "INVALID_STATE | ADJUSTMENT_BUSY | ABORT_NEEDS_STOCK | REVERSAL_NEEDS_VALUE | REVERSAL_LEAVES_VALUE (details.products)" }
 *         '422': { description: ACCOUNTING_PERIOD_NOT_OPEN }
 *
 *   /api/accounting/inventory/adjustments/{id}/reverse:
 *     post:
 *       summary: Reverse an applied stock adjustment (value, physical and ledger) at its original value
 *       description: A refusal changes nothing. Repeating it while REVERSING resumes the steps, and after REVERSED returns the adjustment.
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
 *               required: [unitId, reversalDate]
 *               properties:
 *                 unitId: { type: string }
 *                 reversalDate: { type: string, format: date }
 *                 reason: { type: string, maxLength: 280 }
 *       responses:
 *         '200': { $ref: '#/components/responses/StockAdjustment' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *         '409': { description: "INVALID_STATE | ADJUSTMENT_BUSY | REVERSAL_NEEDS_STOCK | REVERSAL_NEEDS_VALUE | REVERSAL_LEAVES_VALUE (details.products)" }
 *         '422': { description: ACCOUNTING_PERIOD_NOT_OPEN }
 * components:
 *   responses:
 *     StockAdjustment:
 *       description: The adjustment with its lines
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               success: { type: boolean }
 *               data:
 *                 allOf:
 *                   - $ref: '#/components/schemas/StockAdjustmentHeader'
 *                   - type: object
 *                     required: [lines]
 *                     properties:
 *                       lines:
 *                         type: array
 *                         items:
 *                           type: object
 *                           required: [productRef, qtyDelta, valueCents]
 *                           properties: { productRef: { type: string }, qtyDelta: { type: integer }, valueCents: { type: integer } }
 *   schemas:
 *     StockAdjustmentHeader:
 *       type: object
 *       required: [id, kind, status, occurredOn, valueCents, coveredCents, postCents, entryId, reversalEntryId, blockedReason]
 *       properties:
 *         id: { type: string }
 *         kind: { type: string, enum: [OPENING, VALUATION] }
 *         status: { type: string, enum: [DRAFT, APPLYING, APPLIED, REVERSING, REVERSED] }
 *         occurredOn: { type: string, format: date }
 *         valueCents: { type: integer }
 *         coveredCents: { type: integer, description: Part the imported opening balance already carries in the ledger }
 *         postCents: { type: integer }
 *         entryId: { type: string, nullable: true }
 *         reversalEntryId: { type: string, nullable: true }
 *         blockedReason: { type: string, nullable: true, enum: [PHYSICAL_BLOCKED, LEDGER_BLOCKED, ACCOUNTING_PERIOD_NOT_OPEN, null] }
 */
export {};
