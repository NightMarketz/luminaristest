/**
 * OpenAPI de /api/tenant e /api/tenant-invites (BE-INCR-USUARIOS-DO-TENANT UT-2), e PUT /api/users/me.
 * @openapi
 * paths:
 *   /api/tenant/me:
 *     get:
 *       summary: Acesso de quem pede (dono ou funcionario)
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: "actorKind, roleKeys, capabilities, tableGrants, unitIds" }
 *         '401': { description: "Unauthorized" }
 *   /api/tenant/roles:
 *     get:
 *       summary: Papeis do tenant
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *   /api/tenant/roles/{key}:
 *     put:
 *       summary: Cria, atualiza ou revive um papel por key
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: key, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [label, capabilities, tableGrants], properties: { label: { type: string }, capabilities: { type: array, items: { type: string } }, tableGrants: { type: array, items: { type: object } }, version: { type: integer } } }
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *         '409': { description: "ROLE_VERSION_CONFLICT" }
 *         '422': { description: "TABLE_NOT_FOUND" }
 *     delete:
 *       summary: Apaga um papel sem funcionario
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: key, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *         '409': { description: "ROLE_IN_USE" }
 *   /api/tenant/invites:
 *     get:
 *       summary: Convites, sem token
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *     post:
 *       summary: Cria convite; a URL so aparece nesta resposta
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [roleIds, unitIds], properties: { roleIds: { type: array, items: { type: string } }, unitIds: { type: array, nullable: true, items: { type: string } }, label: { type: string } } }
 *       responses:
 *         '201': { description: "id, url, expiresAt" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *         '404': { description: "Convites desligados" }
 *         '409': { description: "MEMBER_LIMIT_REACHED" }
 *         '422': { description: "ROLE_NOT_FOUND ou UNIT_NOT_FOUND" }
 *   /api/tenant/invites/{id}/cancel:
 *     post:
 *       summary: Cancela convite pendente
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *         '409': { description: "INVITE_NOT_PENDING" }
 *   /api/tenant/members:
 *     get:
 *       summary: Funcionarios do tenant
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *   /api/tenant/members/{id}:
 *     patch:
 *       summary: Troca papeis e unidades
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [version], properties: { roleIds: { type: array, items: { type: string } }, unitIds: { type: array, nullable: true, items: { type: string } }, version: { type: integer } } }
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *         '409': { description: "MEMBER_VERSION_CONFLICT ou MEMBER_ALREADY_REVOKED" }
 *         '422': { description: "ROLE_NOT_FOUND ou UNIT_NOT_FOUND" }
 *   /api/tenant/members/{id}/revoke:
 *     post:
 *       summary: Desliga o funcionario e derruba a sessao
 *       tags: [Tenant]
 *       security: [{ bearerAuth: [] }]
 *       parameters:
 *         - { in: path, name: id, required: true, schema: { type: string } }
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [version], properties: { reason: { type: string }, version: { type: integer } } }
 *       responses:
 *         '200': { description: "OK" }
 *         '403': { description: "Sem members.manage, ou GRANT_ESCALATION" }
 *         '409': { description: "MEMBER_VERSION_CONFLICT ou MEMBER_ALREADY_REVOKED" }
 *   /api/tenant-invites/preview:
 *     get:
 *       summary: Rotulos dos papeis e validade do convite
 *       tags: [Tenant]
 *       security: []
 *       parameters:
 *         - { in: query, name: token, required: true, schema: { type: string } }
 *       responses:
 *         '200': { description: "OK" }
 *         '404': { description: "INVITE_NOT_FOUND" }
 *         '409': { description: "INVITE_ALREADY_USED" }
 *         '429': { description: "Limite por IP" }
 *   /api/tenant-invites/accept:
 *     post:
 *       summary: Aceita o convite e cria o usuario
 *       tags: [Tenant]
 *       security: []
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, required: [token, name, email, username, password], properties: { token: { type: string }, name: { type: string }, email: { type: string }, username: { type: string }, password: { type: string } } }
 *       responses:
 *         '201': { description: "Criado" }
 *         '404': { description: "INVITE_NOT_FOUND" }
 *         '409': { description: "INVITE_ALREADY_USED, MEMBER_LIMIT_REACHED, EMAIL_IN_USE ou USERNAME_IN_USE" }
 *         '429': { description: "Limite por IP" }
 *   /api/users/me:
 *     put:
 *       summary: Perfil e senha da propria pessoa (sem role)
 *       tags: [Users]
 *       security: [{ bearerAuth: [] }]
 *       requestBody:
 *         required: true
 *         content:
 *           application/json:
 *             schema: { type: object, additionalProperties: false, properties: { name: { type: string }, username: { type: string }, email: { type: string }, password: { type: string }, currentPassword: { type: string } } }
 *       responses:
 *         '200': { description: "OK" }
 *         '400': { description: "Corpo invalido" }
 *         '401': { description: "Unauthorized" }
 */
export {};
