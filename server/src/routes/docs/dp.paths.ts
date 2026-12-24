/**
 * OpenAPI de /api/dp (nó PES-4, BE-INCR-DP-F0-F1). Um arquivo por feature (dono, 2026-10-16).
 * @openapi
 * paths:
 *   /api/dp/modules:
 *     get:
 *       summary: Catalog of the optional DP submodules (code registry; the core is always on and is not listed)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpModuleDef[] — key, name, aiDescription, dependsOn, requiresOneOf, featureDir, provides, disponivel' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *   /api/dp/modules/activations:
 *     get:
 *       summary: Activations of optional DP submodules of the instance (validity by competence YYYY-MM)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpModuloAtivacaoView[]' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Activate an optional DP submodule from a competence on
 *       description: >-
 *         Per instance (only the owner is stored). Unavailable module → 409 DP_MODULE_UNAVAILABLE; missing dependency →
 *         400 DP_MODULE_MISSING_DEPENDENCY (all missing listed); empty requiresOneOf group → 400 DP_MODULE_REQUIRES_ONE_OF;
 *         overlapping activation of the same module → 409 DP_MODULE_ACTIVATION_OVERLAP. Audited as
 *         dp.module_activation.created.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, moduleKey, competenciaInicio, motivo]
 *               properties:
 *                 unitId: { type: string }
 *                 moduleKey: { type: string, enum: [DP-PONTO, DP-PAG, DP-BEN, DP-ADM, DP-APP, DP-DES, DP-GED, DP-CAT, DP-BI] }
 *                 competenciaInicio: { type: string, pattern: '^\d{4}-(0[1-9]|1[0-2])$' }
 *                 motivo: { type: string, minLength: 3, maxLength: 500 }
 *       responses:
 *         '201': { description: 'DpModuloAtivacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { description: 'DP_MODULE_UNAVAILABLE | DP_MODULE_ACTIVATION_OVERLAP' }
 *   /api/dp/modules/activations/{id}/end:
 *     post:
 *       summary: End an activation at a competence (inclusive); data is never deleted
 *       description: >-
 *         competenciaFim before competenciaInicio → 400. Another module that depends on this one and stays active after
 *         competenciaFim → 409 DP_MODULE_DEPENDENT_ACTIVE. Activation of another owner → 404. Audited as
 *         dp.module_activation.ended.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, competenciaFim, motivo]
 *               properties:
 *                 unitId: { type: string }
 *                 competenciaFim: { type: string, pattern: '^\d{4}-(0[1-9]|1[0-2])$' }
 *                 motivo: { type: string, minLength: 3, maxLength: 500 }
 *       responses:
 *         '200': { description: 'DpModuloAtivacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Activation or unit not found' }
 *         '409': { description: 'DP_MODULE_ACTIVATION_OVERLAP | DP_MODULE_DEPENDENT_ACTIVE' }
 *   /api/dp/lotacoes:
 *     get:
 *       summary: List live DP payroll allocation unit (lotacao, S-1020 concept) records of the instance
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Name, registration number or code; never CPF' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpLotacaoView[], total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP payroll allocation unit (lotacao, S-1020 concept) record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, codigo, descricao]
 *               properties:
 *                 unitId: { type: string }
 *                 codigo: { type: string, minLength: 1, maxLength: 30 }
 *                 descricao: { type: string, minLength: 1, maxLength: 200 }
 *       responses:
 *         '201': { description: 'DpLotacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or referenced record not found' }
 *         '409': { description: 'DP_CODIGO_DUPLICADO (live code per instance)' }
 *   /api/dp/lotacoes/{id}:
 *     get:
 *       summary: Get one DP payroll allocation unit (lotacao, S-1020 concept) record
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpLotacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found (other owner => 404)' }
 *     patch:
 *       summary: Partially update a DP payroll allocation unit (lotacao, S-1020 concept) record (absent fields are kept; audited)
 *       tags: [DP]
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
 *                 codigo: { type: string, minLength: 1, maxLength: 30 }
 *                 descricao: { type: string, minLength: 1, maxLength: 200 }
 *       responses:
 *         '200': { description: 'DpLotacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *         '409': { description: 'DP_CODIGO_DUPLICADO (live code per instance)' }
 *     delete:
 *       summary: Soft-delete a DP payroll allocation unit (lotacao, S-1020 concept) record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *   /api/dp/cargos:
 *     get:
 *       summary: List live DP job title with CBO records of the instance
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Name, registration number or code; never CPF' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpCargoView[], total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP job title with CBO record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, nome, cbo]
 *               properties:
 *                 unitId: { type: string }
 *                 nome: { type: string, minLength: 1, maxLength: 120 }
 *                 cbo: { type: string, pattern: '^\d{6}$' }
 *                 pisoEstadualResposta: { type: string, enum: [ALCANCA, NAO_ALCANCA], nullable: true, description: 'Accountant answer: does the state wage floor reach this job title; sent together with pisoEstadualFonte' }
 *                 pisoEstadualFonte: { type: string, minLength: 3, maxLength: 500, nullable: true }
 *       responses:
 *         '201': { description: 'DpCargoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or referenced record not found' }
 *   /api/dp/cargos/{id}:
 *     get:
 *       summary: Get one DP job title with CBO record
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpCargoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found (other owner => 404)' }
 *     patch:
 *       summary: Partially update a DP job title with CBO record (absent fields are kept; audited)
 *       tags: [DP]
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
 *                 nome: { type: string, minLength: 1, maxLength: 120 }
 *                 cbo: { type: string, pattern: '^\d{6}$' }
 *                 pisoEstadualResposta: { type: string, enum: [ALCANCA, NAO_ALCANCA], nullable: true, description: 'Accountant answer: does the state wage floor reach this job title; sent together with pisoEstadualFonte' }
 *                 pisoEstadualFonte: { type: string, minLength: 3, maxLength: 500, nullable: true }
 *       responses:
 *         '200': { description: 'DpCargoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *     delete:
 *       summary: Soft-delete a DP job title with CBO record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *   /api/dp/jornadas:
 *     get:
 *       summary: List live DP working schedule (horContratual of S-2200) records of the instance
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Name, registration number or code; never CPF' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpJornadaView[], total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP working schedule (horContratual of S-2200) record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, nome, tipoJornada, diasTrabalho, minutosPorDia]
 *               properties:
 *                 unitId: { type: string }
 *                 nome: { type: string, minLength: 1, maxLength: 120 }
 *                 minutosSemanais: { type: integer, minimum: 1, maximum: 10080, description: 'Derived (minutosPorDia × days); if sent, must match (400 DP_ESCALA_IRREGULAR)' }
 *                 tipoJornada: { type: string, enum: ['2', '3', '4', '5', '6', '7', '9'], description: "'2' (12x36) => 400 DP_ESCALA_IRREGULAR (DP-PONTO, F6)" }
 *                 descricao: { type: string, nullable: true, maxLength: 999 }
 *                 diasTrabalho: { type: array, minItems: 1, maxItems: 7, uniqueItems: true, items: { type: string, enum: [SEG, TER, QUA, QUI, SEX, SAB, DOM] } }
 *                 minutosPorDia: { type: integer, minimum: 1, maximum: 1440 }
 *                 tempoParcial: { type: boolean, description: 'tmpParc of S-2200 (CLT art. 58-A); default false; only then the CCT floor is proportional (F-DPF-6)' }
 *       responses:
 *         '201': { description: 'DpJornadaView + avisos[] (JORNADA_ACIMA_DO_LIMITE, REPOUSO_ABAIXO_DO_MINIMO against FOLHA_REGRA today; warning, not 400)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or referenced record not found' }
 *   /api/dp/jornadas/{id}:
 *     get:
 *       summary: Get one DP working schedule (horContratual of S-2200) record
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpJornadaView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found (other owner => 404)' }
 *     patch:
 *       summary: Partially update a DP working schedule (horContratual of S-2200) record (absent fields are kept; audited)
 *       tags: [DP]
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
 *                 nome: { type: string, minLength: 1, maxLength: 120 }
 *                 minutosSemanais: { type: integer, minimum: 1, maximum: 10080, description: 'Derived; if sent, must match the schedule (400 DP_ESCALA_IRREGULAR)' }
 *                 tipoJornada: { type: string, enum: ['2', '3', '4', '5', '6', '7', '9'] }
 *                 descricao: { type: string, nullable: true, maxLength: 999 }
 *                 diasTrabalho: { type: array, minItems: 1, maxItems: 7, uniqueItems: true, items: { type: string, enum: [SEG, TER, QUA, QUI, SEX, SAB, DOM] } }
 *                 minutosPorDia: { type: integer, minimum: 1, maximum: 1440 }
 *                 tempoParcial: { type: boolean, description: 'tmpParc of S-2200 (CLT art. 58-A); default false; only then the CCT floor is proportional (F-DPF-6)' }
 *       responses:
 *         '200': { description: 'DpJornadaView + avisos[]' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *         '409': { description: 'DP_JORNADA_EM_USO — referenced by a contract version: minutosSemanais, tipoJornada, diasTrabalho, minutosPorDia and tempoParcial are locked (D-5)' }
 *     delete:
 *       summary: Soft-delete a DP working schedule (horContratual of S-2200) record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *   /api/dp/sindicatos:
 *     get:
 *       summary: List live DP trade union records of the instance
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Name, registration number or code; never CPF' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpSindicatoView[], total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP trade union record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, cnpj, nome]
 *               properties:
 *                 unitId: { type: string }
 *                 cnpj: { type: string, description: '14 positions with check digits' }
 *                 nome: { type: string, minLength: 1, maxLength: 200 }
 *       responses:
 *         '201': { description: 'DpSindicatoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or referenced record not found' }
 *         '409': { description: 'DP_CODIGO_DUPLICADO (live CNPJ per instance)' }
 *   /api/dp/sindicatos/{id}:
 *     get:
 *       summary: Get one DP trade union record
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpSindicatoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found (other owner => 404)' }
 *     patch:
 *       summary: Partially update a DP trade union record (absent fields are kept; audited)
 *       tags: [DP]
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
 *                 cnpj: { type: string, description: '14 positions with check digits' }
 *                 nome: { type: string, minLength: 1, maxLength: 200 }
 *       responses:
 *         '200': { description: 'DpSindicatoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *         '409': { description: 'DP_CODIGO_DUPLICADO (live CNPJ per instance)' }
 *     delete:
 *       summary: Soft-delete a DP trade union record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *   /api/dp/convencoes:
 *     get:
 *       summary: List live DP collective agreement (CCT/ACT) with source and validity records of the instance
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Name, registration number or code; never CPF' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpConvencaoView[], total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP collective agreement (CCT/ACT) with source and validity record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, sindicatoId, identificacao, vigenteDesde, fonte, temTabelaDeJornada, exigeTermoRt]
 *               properties:
 *                 unitId: { type: string }
 *                 sindicatoId: { type: string }
 *                 identificacao: { type: string, minLength: 1, maxLength: 200 }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date, nullable: true }
 *                 fonte: { type: string, minLength: 3, maxLength: 500 }
 *                 temTabelaDeJornada: { type: boolean, description: 'Does the agreement carry a reduced working-hours table; no default' }
 *                 exigeTermoRt: { type: boolean, description: 'Does the agreement require the technical-responsibility term; no default' }
 *                 sindicatoPatronalId: { type: string, nullable: true, description: 'Employer union; sindicatoId stays the employees union' }
 *                 dataBaseMes: { type: integer, minimum: 1, maximum: 12, nullable: true }
 *       responses:
 *         '201': { description: 'DpConvencaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or referenced record not found' }
 *   /api/dp/convencoes/{id}:
 *     get:
 *       summary: Get one DP collective agreement (CCT/ACT) with source and validity record
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpConvencaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found (other owner => 404)' }
 *     patch:
 *       summary: Partially update a DP collective agreement (CCT/ACT) with source and validity record (absent fields are kept; audited)
 *       tags: [DP]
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
 *                 identificacao: { type: string, minLength: 1, maxLength: 200 }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date, nullable: true }
 *                 fonte: { type: string, minLength: 3, maxLength: 500 }
 *                 temTabelaDeJornada: { type: boolean, description: 'Does the agreement carry a reduced working-hours table; no default' }
 *                 exigeTermoRt: { type: boolean, description: 'Does the agreement require the technical-responsibility term; no default' }
 *                 sindicatoPatronalId: { type: string, nullable: true, description: 'Employer union; sindicatoId stays the employees union' }
 *                 dataBaseMes: { type: integer, minimum: 1, maximum: 12, nullable: true }
 *       responses:
 *         '200': { description: 'DpConvencaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *     delete:
 *       summary: Soft-delete a DP collective agreement (CCT/ACT) with source and validity record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *         '409': { description: 'DP_CONVENCAO_EM_USO (an establishment or a REPIS certificate uses it)' }
 *   /api/dp/convencoes/{id}/parametros:
 *     get:
 *       summary: Live parameters of a collective agreement (valorInt as string)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpConvencaoParametroView[]' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Agreement or unit not found' }
 *     post:
 *       summary: Add a parameter to a collective agreement
 *       description: >-
 *         CCT_CHAVES = [PISO_SALARIAL_CENTS] with discriminador = cargoId of the same owner. Validity must lie inside the
 *         agreement validity (400) and must not overlap another parameter with the same (chave, discriminador, regime) and
 *         a crossing hire-date band, 409 DP_VERSAO_SOBREPOSTA. Audited as dp.convencao_parametro.created.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, chave, discriminador, regime, valorInt, clausula, funcao, vigenteDesde, vigenteAte]
 *               properties:
 *                 unitId: { type: string }
 *                 chave: { type: string, enum: [PISO_SALARIAL_CENTS] }
 *                 discriminador: { type: string, description: cargoId }
 *                 regime: { type: string, enum: [GERAL, REPIS], description: 'No default; fixed after creation' }
 *                 valorInt: { type: string, pattern: '^\d+$', description: 'PISO_SALARIAL_CENTS in cents, 1..8796093022207' }
 *                 clausula: { type: string, minLength: 1, maxLength: 4000 }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date }
 *                 funcao: { type: string, minLength: 1, maxLength: 500, description: 'Job as written in the agreement' }
 *                 admitidoDesde: { type: string, format: date, nullable: true, description: 'Hire-date band the row applies to' }
 *                 admitidoAte: { type: string, format: date, nullable: true }
 *                 instrumento: { type: string, minLength: 1, maxLength: 200, nullable: true, description: 'Amendment registration that brought the row' }
 *       responses:
 *         '201': { description: 'DpConvencaoParametroView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Agreement, cargo or unit not found' }
 *         '409': { description: 'DP_VERSAO_SOBREPOSTA' }
 *   /api/dp/convencoes/{id}/parametros/{parametroId}:
 *     patch:
 *       summary: Partially update a parameter of a collective agreement (chave, discriminador and regime are fixed)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: parametroId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 valorInt: { type: string, pattern: '^\d+$', description: 'PISO_SALARIAL_CENTS in cents, 1..8796093022207' }
 *                 clausula: { type: string, minLength: 1, maxLength: 4000 }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date }
 *                 funcao: { type: string, minLength: 1, maxLength: 500, description: 'Job as written in the agreement' }
 *                 admitidoDesde: { type: string, format: date, nullable: true, description: 'Hire-date band the row applies to' }
 *                 admitidoAte: { type: string, format: date, nullable: true }
 *                 instrumento: { type: string, minLength: 1, maxLength: 200, nullable: true, description: 'Amendment registration that brought the row' }
 *       responses:
 *         '200': { description: 'DpConvencaoParametroView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Parameter, agreement or unit not found' }
 *         '409': { description: 'DP_VERSAO_SOBREPOSTA' }
 *     delete:
 *       summary: Soft-delete a parameter of a collective agreement
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: parametroId, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Parameter, agreement or unit not found' }
 *   /api/dp/estabelecimento-convencoes:
 *     get:
 *       summary: List live DP establishment agreement records of the unit
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Agreement or certificate identification' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpEstabelecimentoConvencaoView[], total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP establishment agreement record (audited)
 *       description: >-
 *         The agreement that applies to the establishment in a period, or none with the reason. The validity must lie inside
 *         the agreement validity (400). The unit needs a valid CNPJ (400 DP_UNIDADE_SEM_CNPJ), and units with the same CNPJ
 *         cannot point to different agreements on the same date (409 DP_CNPJ_OUTRA_CONVENCAO).
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, vigenteDesde, fonte]
 *               properties:
 *                 unitId: { type: string, description: 'The establishment of the record' }
 *                 convencaoId: { type: string, description: 'Exactly one of convencaoId and motivoNenhuma' }
 *                 motivoNenhuma: { type: string, minLength: 1, maxLength: 500, description: 'Why no agreement applies to the establishment' }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date, nullable: true, description: 'Absent => end of the agreement' }
 *                 fonte: { type: string, minLength: 3, maxLength: 500 }
 *       responses:
 *         '201': { description: 'DpEstabelecimentoConvencaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or agreement not found' }
 *         '409': { description: 'DP_VERSAO_SOBREPOSTA (one per unit and date) or DP_CNPJ_OUTRA_CONVENCAO' }
 *   /api/dp/estabelecimento-convencoes/{id}:
 *     get:
 *       summary: Get one DP establishment agreement record
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpEstabelecimentoConvencaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found (other unit or owner => 404)' }
 *     patch:
 *       summary: Partially update a DP establishment agreement record (absent fields are kept; audited)
 *       tags: [DP]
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
 *                 unitId: { type: string, description: 'The establishment of the record' }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date, nullable: true }
 *                 fonte: { type: string, minLength: 3, maxLength: 500 }
 *       responses:
 *         '200': { description: 'DpEstabelecimentoConvencaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *         '409': { description: 'DP_VERSAO_SOBREPOSTA (one per unit and date) or DP_CNPJ_OUTRA_CONVENCAO' }
 *     delete:
 *       summary: Soft-delete a DP establishment agreement record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *   /api/dp/repis-certificados:
 *     get:
 *       summary: List live DP REPIS certificate records of the unit
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Agreement or certificate identification' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpRepisCertificadoView[], total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP REPIS certificate record (audited)
 *       description: >-
 *         Always entered by a person; never derived from the company size. The validity must lie inside the agreement
 *         validity (400). An agreement without both answers (temTabelaDeJornada, exigeTermoRt) takes no certificate, 400
 *         DP_CONVENCAO_INCOMPLETA.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, convencaoId, tipo, identificacao, vigenteDesde, vigenteAte, fonte]
 *               properties:
 *                 unitId: { type: string, description: 'The establishment of the record' }
 *                 convencaoId: { type: string }
 *                 tipo: { type: string, enum: [PLENO, SO_PISO], description: 'PLENO: floor and the other reduced rules; SO_PISO: floor only. No default' }
 *                 identificacao: { type: string, minLength: 1, maxLength: 200 }
 *                 adotaHoraExtraReduzida: { type: boolean, description: 'PLENO only, required there' }
 *                 adotaAdicionalTempoReduzido: { type: boolean, description: 'PLENO only, required there' }
 *                 motivoSoPiso: { type: string, enum: [EQUIVALENCIA_SALARIAL, EMPRESA_ACIMA_DO_LIMITE], description: 'SO_PISO only, required there' }
 *                 beneficioConcedido: { type: string, minLength: 1, maxLength: 1000, nullable: true, description: 'Required for EMPRESA_ACIMA_DO_LIMITE' }
 *                 certidaoBeneficio: { type: string, minLength: 1, maxLength: 500, nullable: true, description: 'Required for EMPRESA_ACIMA_DO_LIMITE' }
 *                 termoRtDesde: { type: string, format: date, nullable: true, description: 'Technical-responsibility term, both dates together' }
 *                 termoRtAte: { type: string, format: date, nullable: true }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date }
 *                 fonte: { type: string, minLength: 3, maxLength: 500 }
 *       responses:
 *         '201': { description: 'DpRepisCertificadoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or agreement not found' }
 *         '409': { description: 'DP_VERSAO_SOBREPOSTA (one per unit and date)' }
 *   /api/dp/repis-certificados/{id}:
 *     get:
 *       summary: Get one DP REPIS certificate record
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpRepisCertificadoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found (other unit or owner => 404)' }
 *     patch:
 *       summary: Partially update a DP REPIS certificate record (absent fields are kept; audited)
 *       tags: [DP]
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
 *                 unitId: { type: string, description: 'The establishment of the record' }
 *                 identificacao: { type: string, minLength: 1, maxLength: 200 }
 *                 adotaHoraExtraReduzida: { type: boolean, description: 'PLENO only, required there' }
 *                 adotaAdicionalTempoReduzido: { type: boolean, description: 'PLENO only, required there' }
 *                 motivoSoPiso: { type: string, enum: [EQUIVALENCIA_SALARIAL, EMPRESA_ACIMA_DO_LIMITE], description: 'SO_PISO only, required there' }
 *                 beneficioConcedido: { type: string, minLength: 1, maxLength: 1000, nullable: true, description: 'Required for EMPRESA_ACIMA_DO_LIMITE' }
 *                 certidaoBeneficio: { type: string, minLength: 1, maxLength: 500, nullable: true, description: 'Required for EMPRESA_ACIMA_DO_LIMITE' }
 *                 termoRtDesde: { type: string, format: date, nullable: true, description: 'Technical-responsibility term, both dates together' }
 *                 termoRtAte: { type: string, format: date, nullable: true }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date }
 *                 fonte: { type: string, minLength: 3, maxLength: 500 }
 *       responses:
 *         '200': { description: 'DpRepisCertificadoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *         '409': { description: 'DP_VERSAO_SOBREPOSTA (one per unit and date)' }
 *     delete:
 *       summary: Soft-delete a DP REPIS certificate record (audited)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *   /api/dp/repis-certificados/{id}/desenquadramento:
 *     post:
 *       summary: Record the date from which the general regime applies again (audited; repeating corrects it)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, desde, motivo]
 *               properties:
 *                 unitId: { type: string }
 *                 desde: { type: string, format: date, description: 'Inside the certificate validity' }
 *                 motivo: { type: string, minLength: 1, maxLength: 500 }
 *       responses:
 *         '200': { description: 'DpRepisCertificadoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Record or unit not found' }
 *   /api/dp/trabalhadores:
 *     get:
 *       summary: List DP workers of the instance
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Name, registration number or code; never CPF' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: limit, required: false, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpTrabalhadorItem[], total, page, limit } — cpfMascarado only (pessoaOperacionalRemovida = employeeRef row deleted)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP worker (origem DIGITADA; audited without CPF, name or birth date)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, cpf, nome, nascimento]
 *               properties:
 *                 unitId: { type: string }
 *                 cpf: { type: string, pattern: '^\d{11}$', description: 'CPF with valid check digits (PII; never audited)' }
 *                 nome: { type: string, minLength: 1, maxLength: 120 }
 *                 nascimento: { type: string, format: date }
 *                 pcd: { type: boolean }
 *                 employeeRef: { type: string, description: 'row of the Core employees table of the owner' }
 *                 partnerId: { type: string, description: 'partner (socio) - required for category 723' }
 *       responses:
 *         '201': { description: 'DpTrabalhadorItem (cpfMascarado only)' }
 *         '400': { description: 'Validation error | DP_EMPLOYEE_REF_INVALIDO' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Unit or partner not found' }
 *         '409': { description: 'DP_CPF_DUPLICADO' }
 *   /api/dp/trabalhadores/{id}:
 *     get:
 *       summary: Get one DP worker
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpTrabalhadorView (the only response with the full CPF)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Worker or unit not found (other owner => 404)' }
 *     patch:
 *       summary: Correct a DP worker in place (absent fields are kept; audited as updated + corrected with field names and SHA-256 only)
 *       tags: [DP]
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
 *                 cpf: { type: string, pattern: '^\d{11}$', description: 'CPF with valid check digits (PII; never audited)' }
 *                 nome: { type: string, minLength: 1, maxLength: 120 }
 *                 nascimento: { type: string, format: date }
 *                 pcd: { type: boolean }
 *                 employeeRef: { type: string, nullable: true }
 *                 partnerId: { type: string, nullable: true }
 *       responses:
 *         '200': { description: 'DpTrabalhadorItem (cpfMascarado only)' }
 *         '400': { description: 'Validation error | DP_EMPLOYEE_REF_INVALIDO' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Worker, partner or unit not found' }
 *         '409': { description: 'DP_CPF_DUPLICADO' }
 *     delete:
 *       summary: Soft-delete a DP worker
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Worker or unit not found' }
 *         '409': { description: 'DP_TRABALHADOR_COM_VINCULO' }
 *   /api/dp/vinculos:
 *     get:
 *       summary: List DP employment contracts (vinculos) of the instance
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: q, schema: { type: string, minLength: 1, maxLength: 120 }, description: 'Name, registration number or code; never CPF' }
 *         - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *         - { in: query, name: trabalhadorId, schema: { type: string }, description: 'Worker of the same owner; otherwise 404' }
 *         - { in: query, name: limit, required: false, schema: { type: integer, minimum: 1, maximum: 200, default: 50 } }
 *       responses:
 *         '200': { description: 'Page: { items: DpVinculoItem[] (with trabalhadorNome), total, page, limit }' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *     post:
 *       summary: Create a DP contract and its first version in one transaction
 *       description: >-
 *         Category outside the core (101, 103, 901, 723) -> 400 DP_CATEGORIA_FORA_DO_NUCLEO (points to DP-CAT). 103:
 *         DP_APRENDIZ_IDADE / DP_APRENDIZ_PRAZO; 101 under 16 -> DP_IDADE_MINIMA; 723 needs a PF partner with the same
 *         CPF inside the partnership period and no MEI in the year (DP_PRO_LABORE_*). The version starts at dataInicio.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, trabalhadorId, matricula, categoria, dataInicio, versao]
 *               properties:
 *                 unitId: { type: string }
 *                 trabalhadorId: { type: string }
 *                 matricula: { type: string, minLength: 1, maxLength: 30 }
 *                 categoria: { type: string, pattern: '^\d{3}$' }
 *                 dataInicio: { type: string, format: date }
 *                 dataTermino: { type: string, format: date }
 *                 versao:
 *                   type: object
 *                   required: [lotacaoId, salarioCents, unidadeSalario]
 *                   properties:
 *                     lotacaoId: { type: string }
 *                     cargoId: { type: string, description: 'required for EMPREGO (S-2200)' }
 *                     jornadaId: { type: string, description: 'required for EMPREGO (S-2200)' }
 *                     sindicatoId: { type: string }
 *                     salarioCents: { type: string, pattern: '^\d+$', description: 'contract salary, pro-labore or stipend in cents, > 0' }
 *                     unidadeSalario: { type: string, enum: ['1', '2', '3', '4', '5', '6', '7'], description: 'undSalFixo of S-2200' }
 *       responses:
 *         '201': { description: 'DpVinculoView with versoes[] (salarioCents as string)' }
 *         '400': { description: 'Validation error | DP_CATEGORIA_FORA_DO_NUCLEO | DP_APRENDIZ_* | DP_IDADE_MINIMA | DP_PRO_LABORE_*' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Worker, cadastro or unit not found' }
 *         '409': { description: 'DP_MATRICULA_DUPLICADA' }
 *   /api/dp/vinculos/{id}:
 *     get:
 *       summary: Get one DP contract with all its versions
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpVinculoView with versoes[]' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found (other owner => 404)' }
 *     delete:
 *       summary: Soft-delete a DP contract (free in F1)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: Deleted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *   /api/dp/vinculos/{id}/versoes:
 *     post:
 *       summary: Create a new contract version; it closes the previous one on the eve, in the same transaction
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, vigenteDesde, lotacaoId, salarioCents, unidadeSalario]
 *               properties:
 *                 unitId: { type: string }
 *                 vigenteDesde: { type: string, format: date }
 *                 lotacaoId: { type: string }
 *                 cargoId: { type: string, description: 'required for EMPREGO (S-2200)' }
 *                 jornadaId: { type: string, description: 'required for EMPREGO (S-2200)' }
 *                 sindicatoId: { type: string }
 *                 salarioCents: { type: string, pattern: '^\d+$', description: 'contract salary, pro-labore or stipend in cents, > 0' }
 *                 unidadeSalario: { type: string, enum: ['1', '2', '3', '4', '5', '6', '7'], description: 'undSalFixo of S-2200' }
 *       responses:
 *         '201': { description: 'DpVersaoView' }
 *         '400': { description: 'Validation error | DP_VERSAO_ANTES_DO_INICIO' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract, cadastro or unit not found' }
 *         '409': { description: 'DP_VERSAO_SOBREPOSTA' }
 *   /api/dp/vinculos/{id}/versoes/{versaoId}:
 *     patch:
 *       summary: Correct a contract version in place (audited with field names and SHA-256 only, never the values)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: versaoId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 lotacaoId: { type: string }
 *                 cargoId: { type: string, nullable: true }
 *                 jornadaId: { type: string, nullable: true }
 *                 sindicatoId: { type: string, nullable: true }
 *                 salarioCents: { type: string, pattern: '^\d+$', description: 'contract salary, pro-labore or stipend in cents, > 0' }
 *                 unidadeSalario: { type: string, enum: ['1', '2', '3', '4', '5', '6', '7'], description: 'undSalFixo of S-2200' }
 *       responses:
 *         '200': { description: 'DpVersaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Version, contract, cadastro or unit not found' }
 *   /api/dp/rubricas:
 *     get:
 *       summary: Catalog of the DP core payroll items (rubricas) — code data, read only
 *       description: >-
 *         Each item carries the eSocial nature (Table 03) and the CP/IRRF/FGTS incidence codes chosen from the loaded
 *         tables; conferidoPeloContador stays false until the accountant reviews the choice. Published items are frozen
 *         (a change of nature or incidence is a new code).
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpRubricasView — conferidoPeloContador and rubricas[] (codigo, nome, tipo, natureza, incidencia {cp, irrf, fgts}, categorias, calculo)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *   /api/dp/vinculos/{id}/afastamentos:
 *     get:
 *       summary: Leaves (afastamentos) of a contract, alive only, ordered by start
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpAfastamentoView[]' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *     post:
 *       summary: Register a leave of the contract
 *       description: >-
 *         motivo must be in force in eSocial Table 18 at inicio; inicio >= contract start; no overlap with another live
 *         leave of the same contract (409 DP_AFASTAMENTO_SOBREPOSTO). No CID or other clinical data. Audited as
 *         dp.afastamento.created without motivo, dataFato and responsavelSobrevivente. Paternity leave (motivos 46 to 52)
 *         requires dataFato (400 DP_PATERNIDADE_DATA_FATO_OBRIGATORIA); motivo 48 also requires responsavelSobrevivente (400
 *         DP_PATERNIDADE_SOBREVIVENTE_OBRIGATORIO). For 46, 48 of adoption or custody and 50, inicio and fim must match the
 *         legal days in force at dataFato (400 DP_PATERNIDADE_DURACAO_INVALIDA) and an omitted fim is filled in. 47, 49, 51,
 *         52 and the surviving guardian are accepted with a warning in avisos.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, motivo, inicio]
 *               properties:
 *                 unitId: { type: string }
 *                 motivo: { type: string, pattern: '^\d{2}$', description: 'eSocial Table 18 code' }
 *                 inicio: { type: string, format: date }
 *                 fim: { type: string, format: date, description: 'inclusive; omitted = open' }
 *                 observacao: { type: string, maxLength: 500 }
 *                 dataFato: { type: string, format: date, description: 'birth, adoption or custody date; motivos 46 to 52 only' }
 *                 responsavelSobrevivente: { type: boolean, description: 'motivo 48 only; true = surviving guardian, false = adoption or custody' }
 *       responses:
 *         '201': { description: 'DpAfastamentoView, with estabilidadeAte (end of job protection, null when unknown) and avisos[] (codigo, detalhe)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *         '409': { description: 'DP_AFASTAMENTO_SOBREPOSTO' }
 *   /api/dp/vinculos/{id}/afastamentos/{afastamentoId}:
 *     patch:
 *       summary: Change a leave (fim null reopens it); the rules of the creation are checked again
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: afastamentoId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 motivo: { type: string, pattern: '^\d{2}$' }
 *                 inicio: { type: string, format: date }
 *                 fim: { type: string, format: date, nullable: true }
 *                 observacao: { type: string, maxLength: 500, nullable: true }
 *                 dataFato: { type: string, format: date, nullable: true }
 *                 responsavelSobrevivente: { type: boolean, nullable: true }
 *       responses:
 *         '200': { description: 'DpAfastamentoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Leave, contract or unit not found' }
 *         '409': { description: 'DP_AFASTAMENTO_SOBREPOSTO' }
 *     delete:
 *       summary: Soft-delete a leave
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: afastamentoId, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: 'Deleted' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Leave, contract or unit not found' }
 *   /api/dp/vinculos/{id}/ferias:
 *     get:
 *       summary: Vacation periods of an employment contract up to dataRef, with the days taken registered on implantation
 *       description: >-
 *         Acquisition period = each 12 months of the contract (CLT art. 130), ending the day before the anniversary;
 *         concession = the 12 following months (art. 134). Only for nature EMPREGO (S-2200); TSVE returns no period.
 *         No balance in F1 (it depends on absences, art. 130).
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: dataRef, required: true, schema: { type: string, format: date } }
 *       responses:
 *         '200': { description: 'DpFeriasView — vinculoId, natureza, dataRef, periodos[] (aquisitivoInicio, aquisitivoFim, concessivoFim, diasGozadosImplantados)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *   /api/dp/vinculos/{id}/ferias/implantacao:
 *     get:
 *       summary: Days of vacation already taken, brought from a previous system (alive only)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpFeriasImplantacaoView[]' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *     post:
 *       summary: Register the days taken of one acquisition period
 *       description: >-
 *         aquisitivoInicio must be the start of an acquisition period of the contract (400 DP_FERIAS_PERIODO_INEXISTENTE);
 *         one live record per (contract, aquisitivoInicio) (409). Audited as dp.ferias_implantacao.created.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, aquisitivoInicio, diasGozados, fonte]
 *               properties:
 *                 unitId: { type: string }
 *                 aquisitivoInicio: { type: string, format: date }
 *                 diasGozados: { type: integer, minimum: 0, maximum: 30 }
 *                 fonte: { type: string, maxLength: 200 }
 *       responses:
 *         '201': { description: 'DpFeriasImplantacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *         '409': { description: 'Live implantation already exists for the period' }
 *   /api/dp/vinculos/{id}/ferias/implantacao/{implantacaoId}:
 *     patch:
 *       summary: Change days taken or source (the acquisition period does not change)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: implantacaoId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 diasGozados: { type: integer, minimum: 0, maximum: 30 }
 *                 fonte: { type: string, maxLength: 200 }
 *       responses:
 *         '200': { description: 'DpFeriasImplantacaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Implantation, contract or unit not found' }
 *     delete:
 *       summary: Soft-delete an implantation
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: implantacaoId, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: 'Deleted' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Implantation, contract or unit not found' }
 *   /api/dp/trabalhadores/{id}/dependentes:
 *     get:
 *       summary: Dependents of a worker, alive only (CPF masked)
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpDependenteView[] (cpfMascarado, never the full CPF)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Worker or unit not found' }
 *     post:
 *       summary: Register a dependent of the worker
 *       description: >-
 *         Audited as dp.dependente.created with ids and tipo only (no name, CPF or birth date). The salario-familia quota is not
 *         computed in F2 (F-DPF-7).
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, nome, nascimento, tipo, deduzIrrf, salarioFamilia, vigenteDesde]
 *               properties:
 *                 unitId: { type: string }
 *                 nome: { type: string, maxLength: 120 }
 *                 cpf: { type: string, pattern: '^\d{11}$', description: 'optional; check digit validated; never returned in full' }
 *                 nascimento: { type: string, format: date }
 *                 tipo: { type: string, pattern: '^\d{2}$', description: 'eSocial Table 07 code in force at vigenteDesde' }
 *                 deduzIrrf: { type: boolean }
 *                 salarioFamilia: { type: boolean, description: 'child or equivalent (Table 07 03, 06, 10, 11) under FOLHA_REGRA SALARIO_FAMILIA_IDADE_MAX, or invalido' }
 *                 invalido: { type: boolean, default: false }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date, description: 'inclusive; omitted = open' }
 *       responses:
 *         '201': { description: 'DpDependenteView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Worker or unit not found' }
 *   /api/dp/trabalhadores/{id}/dependentes/{dependenteId}:
 *     patch:
 *       summary: Change a dependent; the rules of the creation are checked again
 *       description: >-
 *         cpf null removes the CPF; vigenteAte null reopens. Audited as dp.dependente.updated with the changed fields and the
 *         HMAC before/after (503 dp_audit_key_missing without DP_AUDIT_KEYS).
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: dependenteId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 nome: { type: string, maxLength: 120 }
 *                 cpf: { type: string, pattern: '^\d{11}$', description: 'optional; check digit validated; never returned in full' }
 *                 nascimento: { type: string, format: date }
 *                 tipo: { type: string, pattern: '^\d{2}$', description: 'eSocial Table 07 code in force at vigenteDesde' }
 *                 deduzIrrf: { type: boolean }
 *                 salarioFamilia: { type: boolean, description: 'child or equivalent (Table 07 03, 06, 10, 11) under FOLHA_REGRA SALARIO_FAMILIA_IDADE_MAX, or invalido' }
 *                 invalido: { type: boolean }
 *                 vigenteDesde: { type: string, format: date }
 *                 vigenteAte: { type: string, format: date, description: 'inclusive; omitted = open' }
 *       responses:
 *         '200': { description: 'DpDependenteView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Dependent, worker or unit not found' }
 *         '503': { description: 'dp_audit_key_missing' }
 *     delete:
 *       summary: Soft-delete a dependent
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: dependenteId, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: 'Deleted' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Dependent, worker or unit not found' }
 *   /api/dp/vinculos/{id}/lancamentos:
 *     get:
 *       summary: Informed entries (lancamentos) of a contract, alive only
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *         - { in: query, name: competencia, required: false, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpLancamentoView[] (valorCents as string)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *     post:
 *       summary: Inform an entry of the competence (always origem MANUAL)
 *       description: >-
 *         body rejected by the schema or by the rule => 400 DP_LANCAMENTO_INVALIDO with details.campo. Competence must cross the contract. A second live FALTAS on the same day => 400 with campo data. Audited as dp.lancamento.created with ids, competence, rubrica and the
 *         HMAC of the values (503 dp_audit_key_missing without DP_AUDIT_KEYS).
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, competencia, rubrica]
 *               properties:
 *                 unitId: { type: string }
 *                 competencia: { type: string, pattern: '^\d{4}-(0[1-9]|1[0-2])$' }
 *                 rubrica: { type: string, description: 'catalog code with calculo INFORMADO that applies to the contract category' }
 *                 quantidadeMin: { type: integer, minimum: 1, description: 'minutes (HORAS_NORMAIS, HORA_EXTRA_50, HORA_EXTRA_100, ADICIONAL_NOTURNO, FALTAS; FALTAS at most 1440, one per day)' }
 *                 data: { type: string, format: date, description: 'YYYY-MM-DD inside the competencia; required for FALTAS (the lost weekly rest needs the week), optional otherwise' }
 *                 valorCents: { type: string, pattern: '^\d+$', description: 'cents (COMISSAO); exactly one of quantidadeMin and valorCents, by the rubrica' }
 *                 observacao: { type: string, maxLength: 500 }
 *       responses:
 *         '201': { description: 'DpLancamentoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *         '503': { description: 'dp_audit_key_missing' }
 *   /api/dp/vinculos/{id}/lancamentos/{lancamentoId}:
 *     patch:
 *       summary: Change an entry; the rules of the creation are checked again
 *       description: >-
 *         body rejected by the schema or by the rule => 400 DP_LANCAMENTO_INVALIDO with details.campo. Moving to a day that already has a live FALTAS => 400 with campo data. null clears quantidadeMin, valorCents or observacao.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: lancamentoId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 competencia: { type: string, pattern: '^\d{4}-(0[1-9]|1[0-2])$' }
 *                 rubrica: { type: string, description: 'catalog code with calculo INFORMADO that applies to the contract category' }
 *                 quantidadeMin: { type: integer, minimum: 1, description: 'minutes (HORAS_NORMAIS, HORA_EXTRA_50, HORA_EXTRA_100, ADICIONAL_NOTURNO, FALTAS; FALTAS at most 1440, one per day)' }
 *                 data: { type: string, format: date, description: 'YYYY-MM-DD inside the competencia; required for FALTAS (the lost weekly rest needs the week), optional otherwise' }
 *                 valorCents: { type: string, pattern: '^\d+$', description: 'cents (COMISSAO); exactly one of quantidadeMin and valorCents, by the rubrica' }
 *                 observacao: { type: string, maxLength: 500 }
 *       responses:
 *         '200': { description: 'DpLancamentoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Entry, contract or unit not found' }
 *         '503': { description: 'dp_audit_key_missing' }
 *     delete:
 *       summary: Soft-delete an entry
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: lancamentoId, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: 'Deleted' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Entry, contract or unit not found' }
 *         '503': { description: 'dp_audit_key_missing' }
 *   /api/dp/vinculos/{id}/outras-remuneracoes:
 *     get:
 *       summary: Pay received from another employer, per competence, alive only
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: 'DpOutraRemuneracaoView[] (cents as string)' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *     post:
 *       summary: Inform pay from another employer in the competence (one alive per competence)
 *       description: >-
 *         body rejected by the schema or by the rule => 400 DP_LANCAMENTO_INVALIDO with details.campo. Audited as dp.outra_remuneracao.created with ids, competence and the HMAC of the values.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId, competencia, remuneracaoCents, contribuicaoCents, ordem, categoriaOutraFonte, cnpjOutroEmpregador, documento]
 *               properties:
 *                 unitId: { type: string }
 *                 competencia: { type: string, pattern: '^\d{4}-(0[1-9]|1[0-2])$' }
 *                 remuneracaoCents: { type: string, pattern: '^\d+$' }
 *                 contribuicaoCents: { type: string, pattern: '^\d+$', description: 'INSS withheld by the other employer; check only, not used by the rule' }
 *                 ordem: { type: string, enum: [ANTES, DEPOIS], description: 'order in the employee declaration (IN RFB 2.110 art. 36 § 1º I)' }
 *                 categoriaOutraFonte: { type: string, enum: [EMPREGADO, CONTRIBUINTE_INDIVIDUAL], description: 'CI counts only for the ceiling' }
 *                 cnpjOutroEmpregador: { type: string, description: '14 positions with check digits' }
 *                 documento: { type: string, maxLength: 500, description: 'Annex VIII declaration or the payslip there (IN RFB 2.110 art. 49 § 3º); required' }
 *       responses:
 *         '201': { description: 'DpOutraRemuneracaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Contract or unit not found' }
 *         '409': { description: 'Live entry already exists for the competence' }
 *         '503': { description: 'dp_audit_key_missing' }
 *   /api/dp/vinculos/{id}/outras-remuneracoes/{outraRemuneracaoId}:
 *     patch:
 *       summary: Change pay from another employer
 *       description: >-
 *         body rejected by the schema or by the rule => 400 DP_LANCAMENTO_INVALIDO with details.campo.
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: outraRemuneracaoId, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [unitId]
 *               properties:
 *                 unitId: { type: string }
 *                 competencia: { type: string, pattern: '^\d{4}-(0[1-9]|1[0-2])$' }
 *                 remuneracaoCents: { type: string, pattern: '^\d+$' }
 *                 contribuicaoCents: { type: string, pattern: '^\d+$', description: 'INSS withheld by the other employer; check only, not used by the rule' }
 *                 ordem: { type: string, enum: [ANTES, DEPOIS], description: 'order in the employee declaration (IN RFB 2.110 art. 36 § 1º I)' }
 *                 categoriaOutraFonte: { type: string, enum: [EMPREGADO, CONTRIBUINTE_INDIVIDUAL], description: 'CI counts only for the ceiling' }
 *                 cnpjOutroEmpregador: { type: string, description: '14 positions with check digits' }
 *                 documento: { type: string, maxLength: 500, description: 'Annex VIII declaration or the payslip there (IN RFB 2.110 art. 49 § 3º); required' }
 *       responses:
 *         '200': { description: 'DpOutraRemuneracaoView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Entry, contract or unit not found' }
 *         '409': { description: 'Live entry already exists for the competence' }
 *         '503': { description: 'dp_audit_key_missing' }
 *     delete:
 *       summary: Soft-delete pay from another employer
 *       tags: [DP]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *         - { in: path, name: outraRemuneracaoId, required: true, schema: { type: string } }
 *         - { in: query, name: unitId, required: true, schema: { type: string } }
 *       responses:
 *         '204': { description: 'Deleted' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: 'Entry, contract or unit not found' }
 *         '503': { description: 'dp_audit_key_missing' }
 */
export {};
