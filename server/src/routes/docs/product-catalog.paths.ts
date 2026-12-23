/**
 * OpenAPI de /api/product-catalog.
 * @openapi
 * paths:
 *   /api/product-catalog/lookup:
 *     get:
 *       summary: Acha o produto pelo codigo de barras ou, sem achado, pelo codigo interno (BE-INCR-CADASTRO-PRODUTO)
 *       description: >-
 *         Igualdade exata, primeiro em barcode e depois em sku. Com unitId, devolve tambem preco, saldo, minimo e validade
 *         naquela unidade. Produto inativo e vencido aparecem marcados; quem recusa a venda e a propria venda.
 *         404 PRODUCT_CODE_NOT_FOUND; 409 PRODUCT_CODE_AMBIGUOUS com ate 5 candidatos em details.
 *       tags: [DynamicTables]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: code, required: true, schema: { type: string, minLength: 1, maxLength: 64 } }
 *         - { in: query, name: unitId, required: false, schema: { type: string } }
 *       responses:
 *         '200': { description: 'match, product e productUnit (nulo sem unitId ou sem linha na unidade)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *         '409': { description: 'PRODUCT_CODE_AMBIGUOUS, com candidates em details' }
 */
