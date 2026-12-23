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
 */
export {};
