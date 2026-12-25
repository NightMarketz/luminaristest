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
 *   /api/accounting/tax-obligations/run:
 *     post:
 *       summary: Run the scheduled routine now for the whole company (AGENDA-FISCAL PR-1)
 *       description: >-
 *         Mesma passada e mesmos filtros da rotina, so para a empresa do escopo e com a rotina ligada ou nao no servidor -
 *         monta o calendario, calcula as previas, confirma o que a empresa mandou confirmar e gera os arquivos. Sem dado novo
 *         nada e gravado. failures 1 = alguma etapa falhou e sera refeita na passada seguinte; a resposta continua 200.
 *         Limite por pessoa de TAX_OBLIGATION_RUN_RATE_LIMIT chamadas (padrao 10) a cada 15 minutos.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [unitId], properties: { unitId: { type: string } } }
 *       responses:
 *         '200': { description: 'ComplianceCycleRunResult' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { $ref: '#/components/responses/UnitNotFound' }
 *         '409': { description: 'TAX_OBLIGATION_RUN_IN_PROGRESS' }
 *         '429': { description: 'Limite de chamadas por pessoa' }
 *   /api/accounting/tax-obligations/{id}/reprocess:
 *     post:
 *       summary: Run one tax obligation through the scheduled routine now (CICLO-FISCAL item 13)
 *       description: >-
 *         Mesmo caminho e mesmos filtros da rotina, so para a ocorrencia pedida; sem dado novo nada e gravado. Ocorrencia
 *         que a rotina nao reavalia (periodo em curso, estado final, familia sem tratador) volta como esta.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [unitId], properties: { unitId: { type: string } } }
 *       responses:
 *         '200': { description: 'TaxObligationView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { description: 'Obrigacao ou unidade nao encontrada' }
 *         '409': { description: 'TAX_OBLIGATION_TRANSITION_CONFLICT' }
 *   /api/accounting/tax-obligations/{id}:
 *     patch:
 *       summary: Mark a tax obligation fulfilled outside the system, or waive it (CICLO-FISCAL item 14)
 *       description: >-
 *         COMPLETED (entregue ou pago) so depois do fim do periodo; WAIVED a qualquer momento, com motivo. Obrigacao com
 *         registro proprio (DAS) recusa com TAX_OBLIGATION_HAS_OWN_RECORD. Ja marcada: 409; desfaz-se em /unmark.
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
 *               additionalProperties: false
 *               required: [unitId, state, kind]
 *               properties:
 *                 unitId: { type: string }
 *                 state: { type: string, enum: [COMPLETED, WAIVED] }
 *                 kind: { type: string, enum: [FILED, PAID, WAIVED] }
 *                 receipt: { type: string, maxLength: 120, description: 'so com FILED' }
 *                 reason: { type: string, maxLength: 500, description: 'obrigatorio com WAIVED' }
 *       responses:
 *         '200': { description: 'TaxObligationView' }
 *         '400': { description: 'corpo invalido, TAX_OBLIGATION_HAS_OWN_RECORD ou TAX_OBLIGATION_PERIOD_OPEN' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { description: 'Obrigacao ou unidade nao encontrada' }
 *         '409': { description: 'TAX_OBLIGATION_INVALID_TRANSITION ou TAX_OBLIGATION_TRANSITION_CONFLICT' }
 *   /api/accounting/tax-obligations/{id}/unmark:
 *     post:
 *       summary: Undo a mark made by a person (CICLO-FISCAL)
 *       description: >-
 *         A obrigacao volta a EXPECTED e a rotina a refaz na passada seguinte. So vale para o que uma pessoa marcou
 *         (marked = true); o que o registro proprio concluiu so muda pelo registro.
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [unitId], properties: { unitId: { type: string } } }
 *       responses:
 *         '200': { description: 'TaxObligationView' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { description: 'Obrigacao ou unidade nao encontrada' }
 *         '409': { description: 'TAX_OBLIGATION_NOT_MARKED ou TAX_OBLIGATION_TRANSITION_CONFLICT' }
 *   /api/accounting/tax-obligations/{id}/input:
 *     put:
 *       summary: Store the user input used to calculate one obligation (CICLO-FISCAL item 15)
 *       description: >-
 *         input e validado pelo schema da previa da familia (IRPJ/CSLL, PIS/Cofins, IBS/CBS), sem unidade, ano e periodo,
 *         que vem da ocorrencia. Vale para a familia inteira no periodo (IRPJ e CSLL, PIS e Cofins). A rotina refaz a previa com ele na passada seguinte. IBS/CBS so aceita objeto vazio. A leitura da ocorrencia devolve o guardado em informedInput, e cada gravacao vai para a auditoria (nomes dos campos e sha256).
 *       tags: [Accounting]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [unitId, input], properties: { unitId: { type: string }, input: { type: object } } }
 *       responses:
 *         '200': { description: 'TaxObligationView' }
 *         '400': { description: 'entrada invalida para a familia, ou familia sem entrada' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { $ref: '#/components/responses/ForbiddenError' }
 *         '404': { description: 'Obrigacao ou unidade nao encontrada' }
 *         '409': { description: 'TAX_OBLIGATION_INPUT_CLOSED ou TAX_OBLIGATION_TRANSITION_CONFLICT' }
 */
export {};
