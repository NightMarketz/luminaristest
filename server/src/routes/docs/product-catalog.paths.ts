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
 *   /api/product-catalog/products/{productId}/variants:
 *     post:
 *       summary: Gera as variacoes de um produto, uma linha de produto por combinacao de cor e tamanho (BE-INCR-CADASTRO-PRODUTO)
 *       description: >-
 *         Tudo ou nada. Cada variacao nasce com saldo 0 e o preco da origem em cada unidade; combinacao que ja existe volta em
 *         skipped. O perfil fiscal e copiado depois, uma variacao por vez, sem codigo de barras; quem ficou sem volta em
 *         fiscalProfiles.missing. 400 TOO_MANY_VARIANTS (mais de 100), VARIANT_ALREADY_EXISTS, VARIANT_FIELDS_MISSING,
 *         VARIANT_SOURCE_DELETED.
 *       tags: [DynamicTables]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: productId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 colors: { type: array, maxItems: 20, items: { type: string, maxLength: 40 } }
 *                 sizes: { type: array, maxItems: 20, items: { type: string, maxLength: 40 } }
 *                 origin: { type: object, properties: { color: { type: string }, size: { type: string } } }
 *                 copyFiscalProfile: { type: boolean, default: true }
 *       responses:
 *         '201': { description: 'variantGroup, created, skipped e fiscalProfiles' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 *   /api/product-catalog/products/{productId}/variants/fiscal-profiles:
 *     post:
 *       summary: Copia o perfil fiscal da origem para as variacoes que ficaram sem (BE-INCR-CADASTRO-PRODUTO)
 *       tags: [DynamicTables]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: productId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [unitId], properties: { unitId: { type: string } } }
 *       responses:
 *         '200': { description: 'copied e missing; repetir responde copied 0' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/NotFoundError' }
 */
