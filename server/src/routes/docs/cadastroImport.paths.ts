/**
 * OpenAPI de /api/cadastro-imports (importação de clientes, produtos e serviços por planilha).
 *
 * @openapi
 * /api/cadastro-imports/{unitId}/jobs:
 *   get:
 *     summary: Lista as importações de cadastro da unidade, da mais nova para a mais antiga
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: kind, schema: { type: string, enum: [IMPORT_CUSTOMERS, IMPORT_PRODUCTS, IMPORT_SERVICES] } }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 50, default: 20 } }
 *     responses:
 *       200: { description: "items, total, page e limit" }
 *       400: { description: Parâmetro inválido }
 *       403: { description: "Funcionário: MEMBER_ROUTE_NOT_ENABLED" }
 *       404: { description: Unidade inexistente ou de outro dono }
 * /api/cadastro-imports/{unitId}/jobs/{jobId}:
 *   get:
 *     summary: Resumo de uma importação de cadastro
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: path, name: jobId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Contagens e estado do job }
 *       404: { description: Job inexistente, de outro dono ou de outra unidade }
 * /api/cadastro-imports/{unitId}/jobs/{jobId}/rows:
 *   get:
 *     summary: Linhas de uma importação, paginadas, com erros e avisos
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: path, name: jobId, required: true, schema: { type: string } }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [VALID, INVALID, COMMITTED, FAILED, SKIPPED, UNDONE, KEPT] }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 100 } }
 *     responses:
 *       200: { description: "items, total, page e limit" }
 *       404: { description: Job inexistente, de outro dono ou de outra unidade }
 */
export {};
