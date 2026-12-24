/**
 * OpenAPI de /api/accounting/tax-obligations (BE-INCR-CICLO-FISCAL PR-1).
 *
 * @openapi
 * paths:
 *   /api/accounting/tax-obligations:
 *     get:
 *       summary: Tax obligation calendar of the company for a fiscal year (CICLO-FISCAL item 11)
 *       description: >-
 *         Leitura pura do que a rotina materializou para a PJ inteira - obrigacao, periodo, vencimento com a regra e a fonte
 *         legal, estado, pre-requisitos e previa. dueStatus (ON_TIME, DUE_SOON a 5 dias uteis ou menos, OVERDUE) e
 *         businessDaysToDue sao calculados na leitura e nunca gravados; dueStatus e nulo em estado final. unitId so resolve
 *         escopo e permissao.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: year, required: true, schema: { type: integer, minimum: 2025, maximum: 2100 } }
 *         - { in: query, name: state, schema: { type: string, enum: [EXPECTED, AWAITING_PREREQUISITE, PREVIEW_CALCULATED, CONFIRMED, FILE_GENERATED, AWAITING_HUMAN, COMPLETED, WAIVED] } }
 *         - { in: query, name: until, description: 'dueDate <= until', schema: { type: string, format: date } }
 *       responses:
 *         '200': { description: 'TaxObligationView[] por vencimento' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export {};
