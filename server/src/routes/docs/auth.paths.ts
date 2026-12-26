/**
 * OpenAPI de /api/auth.
 * Um arquivo por feature: dois PRs que documentam features distintas não tocam o mesmo arquivo
 * (dono, 2026-10-16). O gerador e o docs.ts já leem a pasta src/routes inteira, recursiva.
 * @openapi
 * paths:
 *
 *   # ─── AUTH ──────────────────────────────────────────────────────────────
 *
 *   /api/auth/register:
 *     post:
 *       summary: Register a new user account
 *       tags: [Auth]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [username, email, password, recoveryPhone]
 *               properties:
 *                 recoveryPhone:
 *                   type: string
 *                   description: Telefone de recuperação, 10 ou 11 dígitos com DDD (a máscara é aceita)
 *                 username:
 *                   type: string
 *                   minLength: 3
 *                 email:
 *                   type: string
 *                   format: email
 *                 password:
 *                   type: string
 *                   minLength: 8
 *                 name:
 *                   type: string
 *                   description: Display name (optional)
 *       responses:
 *         '201':
 *           description: User created – returns JWT token and user profile
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean, example: true }
 *                   data:
 *                     type: object
 *                     properties:
 *                       user:
 *                         type: object
 *                         properties:
 *                           id: { type: string }
 *                           username: { type: string }
 *                           email: { type: string }
 *                           name: { type: string }
 *                           role: { type: string, enum: [USER, ADMIN] }
 *                           createdAt: { type: string, format: date-time }
 *                       token: { type: string, description: Bearer JWT }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '500': { $ref: '#/components/responses/InternalServerError' }
 *
 *   /api/auth/login:
 *     post:
 *       summary: Authenticate user and obtain a JWT token
 *       tags: [Auth]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [identifier, password]
 *               properties:
 *                 identifier:
 *                   type: string
 *                   description: Username or email address
 *                 password:
 *                   type: string
 *       responses:
 *         '200':
 *           description: 'Login successful – returns JWT token and user profile. Com o segundo fator ligado: data.secondFactorRequired=true, cookie lumi_mfa e nenhuma sessão'
 *           content:
 *             application/json:
 *               schema:
 *                 type: object
 *                 properties:
 *                   success: { type: boolean, example: true }
 *                   data:
 *                     type: object
 *                     properties:
 *                       user:
 *                         type: object
 *                         properties:
 *                           id: { type: string }
 *                           username: { type: string }
 *                           email: { type: string }
 *                           name: { type: string }
 *                           role: { type: string, enum: [USER, ADMIN] }
 *                       token: { type: string, description: Bearer JWT }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '429': { description: Too many login attempts }
 *         '500': { $ref: '#/components/responses/InternalServerError' }
 *
 *   /api/auth/password-reset/request:
 *     post:
 *       summary: Ask for a password reset link by e-mail (public)
 *       description: >
 *         Always answers 200 with the same body, whether the account exists or a limit was reached. The account is looked
 *         up and the e-mail sent after the response.
 *       tags: [Auth]
 *       security: []
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [loginId]
 *               additionalProperties: false
 *               properties:
 *                 loginId: { type: string, minLength: 1, maxLength: 254, description: Username or email address }
 *       responses:
 *         '200': { description: Request accepted }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '403': { description: CSRF_ORIGIN_MISMATCH – Origin header from another address }
 *         '429': { description: Too many requests from this address }
 *         '500': { $ref: '#/components/responses/InternalServerError' }
 *
 *   /api/auth/password-reset/confirm:
 *     post:
 *       summary: Set a new password with the secret of the e-mailed link (public)
 *       description: Does not open a session and ends the ones the account had.
 *       tags: [Auth]
 *       security: []
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [token, newPassword]
 *               additionalProperties: false
 *               properties:
 *                 token: { type: string }
 *                 newPassword: { type: string, minLength: 6 }
 *       responses:
 *         '200': { description: Password changed }
 *         '400': { description: password_reset_invalid (link used, expired, replaced or unknown) or validation error }
 *         '403': { description: CSRF_ORIGIN_MISMATCH – Origin header from another address }
 *         '429': { description: Too many requests from this address }
 *         '500': { $ref: '#/components/responses/InternalServerError' }
 *
 *   /api/auth/me:
 *     get:
 *       summary: Get the currently authenticated user profile
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200':
 *           description: Current user profile
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '500': { $ref: '#/components/responses/InternalServerError' }
 *
 *   /api/auth/logout:
 *     post:
 *       summary: Logout and invalidate the current session
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '204': { description: Logout successful – no content }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '500': { $ref: '#/components/responses/InternalServerError' }
 *   /api/auth/login/second-factor:
 *     post:
 *       summary: Passo 2 do login, com o código do aplicativo ou a frase (desafio no cookie lumi_mfa)
 *       tags: [Auth]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, description: 'code (6 dígitos) ou recoveryPhrase, um só; rememberDevice só com code', properties: { code: { type: string }, recoveryPhrase: { type: string }, rememberDevice: { type: boolean } } }
 *       responses:
 *         '200': { description: 'user (e secondFactorOffByRecovery: true com a frase); grava o cookie de sessão' }
 *         '400': { $ref: '#/components/responses/BadRequestError' }
 *         '401': { description: 'SECOND_FACTOR_INVALID ou SECOND_FACTOR_CHALLENGE_EXPIRED' }
 *         '403': { description: CSRF_ORIGIN_MISMATCH }
 *         '429': { description: 'SECOND_FACTOR_LOCKED (retryAfterSeconds) ou limite por IP do login' }
 *         '503': { description: second_factor_key_missing }
 *
 *   # Segundo fator: a conta é sempre a da sessão. O segredo e a frase só saem em setup e recovery-phrase.
 *   /api/auth/second-factor:
 *     get:
 *       summary: Estado do segundo fator da própria conta
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: 'enabled, enabledAt, recoveryPhraseCreatedAt, setupPending, phoneLast4, resetRequest ({ requestedAt, availableAt } ou null)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *
 *   /api/auth/second-factor/setup:
 *     post:
 *       summary: Gera o segredo e a frase de 12 palavras
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [currentPassword], properties: { currentPassword: { type: string }, phone: { type: string } } }
 *       responses:
 *         '200': { description: 'secret, otpauthUri, recoveryPhrase, confirmPositions' }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID, VALIDATION_ERROR ou erro de negócio (nunca 401 com sessão)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '409': { description: Estado não permite a operação }
 *         '429': { description: 6ª senha errada em 1 h }
 *         '503': { description: second_factor_key_missing }
 *
 *   /api/auth/second-factor/confirm:
 *     post:
 *       summary: Liga o fator e reemite a sessão deste aparelho
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [code, words], properties: { code: { type: string }, words: { type: array, items: { type: object, properties: { position: { type: integer }, word: { type: string } } } } } }
 *       responses:
 *         '200': { description: 'enabledAt; cookie de sessão novo' }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID, VALIDATION_ERROR ou erro de negócio (nunca 401 com sessão)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '409': { description: Estado não permite a operação }
 *         '503': { description: second_factor_key_missing }
 *
 *   /api/auth/second-factor/disable:
 *     post:
 *       summary: Desliga o fator e reemite a sessão deste aparelho
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [currentPassword], properties: { currentPassword: { type: string } } }
 *       responses:
 *         '200': { description: Cookie de sessão novo }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID, VALIDATION_ERROR ou erro de negócio (nunca 401 com sessão)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '409': { description: Estado não permite a operação }
 *         '429': { description: 6ª senha errada em 1 h }
 *
 *   /api/auth/second-factor/reset-request/cancel:
 *     post:
 *       summary: Cancela o pedido de liberação aberto da própria conta
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [currentPassword], properties: { currentPassword: { type: string } } }
 *       responses:
 *         '200': { description: Pedido cancelado }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID ou VALIDATION_ERROR' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '409': { description: SECOND_FACTOR_RESET_REQUEST_NOT_FOUND }
 *         '429': { description: 6ª senha errada em 1 h }
 *
 *   /api/auth/second-factor/recovery-phrase:
 *     post:
 *       summary: Gera uma frase nova, pendente até a confirmação
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [currentPassword, code], properties: { currentPassword: { type: string }, code: { type: string } } }
 *       responses:
 *         '200': { description: 'recoveryPhrase, confirmPositions' }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID, VALIDATION_ERROR ou erro de negócio (nunca 401 com sessão)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '409': { description: Estado não permite a operação }
 *         '429': { description: 6ª senha errada em 1 h }
 *         '503': { description: second_factor_key_missing }
 *
 *   /api/auth/second-factor/recovery-phrase/confirm:
 *     post:
 *       summary: Passa a valer a frase nova
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [words], properties: { words: { type: array, items: { type: object, properties: { position: { type: integer }, word: { type: string } } } } } }
 *       responses:
 *         '200': { description: Frase trocada }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID, VALIDATION_ERROR ou erro de negócio (nunca 401 com sessão)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '409': { description: Estado não permite a operação }
 *         '503': { description: second_factor_key_missing }
 *
 *   /api/auth/second-factor/devices:
 *     get:
 *       summary: Aparelhos lembrados da própria conta
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: 'lista de { id, label, createdAt, expiresAt, current }' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *
 *   /api/auth/second-factor/devices/{id}/revoke:
 *     post:
 *       summary: Revoga um aparelho lembrado da própria conta (o atual também perde o cookie lumi_td)
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *       responses:
 *         '200': { description: Revogado }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '404': { description: Não é um aparelho vivo desta conta }
 *
 *   /api/auth/second-factor/devices/revoke-all:
 *     post:
 *       summary: Revoga todos os aparelhos lembrados da própria conta
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: Revogados; apaga o cookie lumi_td }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *
 *   /api/auth/recovery-phone:
 *     post:
 *       summary: Troca o telefone de recuperação (só o dono da conta)
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [phone], description: 'Com o fator ligado, code; sem ele, currentPassword', properties: { phone: { type: string }, code: { type: string }, currentPassword: { type: string } } }
 *       responses:
 *         '200': { description: Telefone trocado }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID, VALIDATION_ERROR ou erro de negócio (nunca 401 com sessão)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { description: MEMBER_ROUTE_NOT_ENABLED }
 *         '409': { description: Estado não permite a operação }
 *         '429': { description: '6ª senha errada em 1 h, ou PHONE_CHANGE_LIMIT_DAY (4ª troca da conta em 24 h)' }
 *         '503': { description: second_factor_key_missing }
 *
 *   /api/auth/recovery-phone/first:
 *     post:
 *       summary: Primeiro registro do telefone de recuperação (só o dono da conta)
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [phone, currentPassword], additionalProperties: false, properties: { phone: { type: string }, currentPassword: { type: string } } }
 *       responses:
 *         '200': { description: Telefone gravado e aviso enfileirado }
 *         '400': { description: 'CURRENT_PASSWORD_INVALID, PHONE_INVALID ou VALIDATION_ERROR (nunca 401 com sessão)' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '403': { description: MEMBER_ROUTE_NOT_ENABLED }
 *         '409': { description: PHONE_ALREADY_SET }
 *         '429': { description: 6ª senha errada em 1 h }
 *
 *   /api/auth/password-reset/release/cancel:
 *     post:
 *       summary: Cancela o pedido de liberação da senha da própria conta
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, required: [currentPassword], properties: { currentPassword: { type: string } } }
 *       responses:
 *         '200': { description: pedido cancelado; links de troca de senha abertos deixam de valer }
 *         '400': { description: CURRENT_PASSWORD_INVALID ou corpo inválido }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 *         '409': { description: PASSWORD_RELEASE_NOT_FOUND }
 *         '429': { description: 6ª senha errada em 1 h }
 *
 *   /api/auth/recovery-state:
 *     get:
 *       summary: Estado da recuperação da própria conta
 *       tags: [Auth]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: 'phoneRequired, phoneLast4 (4 últimos dígitos) e passwordRelease; do funcionário, false, null e null' }
 *         '401': { $ref: '#/components/responses/UnauthorizedError' }
 */
export {};
