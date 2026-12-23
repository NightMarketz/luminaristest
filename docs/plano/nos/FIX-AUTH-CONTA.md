---
id: "FIX-AUTH-CONTA"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Conta e infraestrutura: delete de usuário dá 500 após apagar vetores, ADMIN desativa o próprio layout, logout não invalida JWT, senha sem confirmação…"
estado: "inflight"
estado_detalhe: "22/12 (revisão contra a `main`): a sessão ficou mais dura no servidor (#1720, #1721, #1723: validação, sessões encerradas na troca de senha ou papel, 24 h sem \"lembrar-me\"). **O #19 continua aberto:** o `auth_token` ainda é gravado e lido pelo navegador (`my-app/lib/api/renewedSession.ts:17`, `AuthContext.tsx:59`); o BRIEF do cookie `httpOnly` com CSRF sai na rodada de planejamento de 22/12 (#1731) · Antes — 15/12 (revisão contra a `main`): lotes 1 a 5 em `main` (#1110 entrou pela pilha #1118). **Falta o #19**: o cookie `auth_token` ainda é gravado pelo navegador (`my-app/pages/users/login.tsx:56`); a decisão de 22/10 pede cookie `httpOnly` do servidor, com BRIEF antes por causa do CSRF, e o BRIEF não existe (L-20261215-181813-3583) · Antes — Lote 1 (§3.4 #1 #2 #3 #6 #21) corrigido no PR #808 — 7 guardas verdes; forks #3 (tokenVersion) e #6 (currentPassword, admin isento) ratificados pelo dono, chat, 2026-10-21. Lote 2 (#9 #12 #22 #23) instrumentado — 4 guardas vermelhos; #10/#11 e #20 aguardam decisão do dono; e-mail fora. Lote 3: #4 instrumentado (1 guarda vermelho, my-app/lib/context/__tests__/AuthContext.logout.test.tsx); #7 #8 #13 #14 #16 #17 #18 #19 decididos pelo dono em 22/10 ([[D-2026-10-22-FIX-AUTH-CHAT-DASHBOARD]]; #19 vai a BRIEF por causa do CSRF); #15 fora do nó; #24 inventário e #25 meta, sem defeito próprio. Lote 4 (#7 #8 #13 #14 #16 #17 #18) instrumentado e corrigido no PR #839 — 9 guardas vermelhos → verdes; Lote 5 (#10 #11 #20), decidido pelo dono em 06/11 (`D-2026-11-06-PARADOS-NO-DONO` (PR #1107) §2), instrumentado e corrigido no PR #1110: 5 guardas vermelhos → verdes; sem merge · 06/11: #10 allowlist de purga (operacional 90 d × contábil/fiscal nunca), #11 arquivo do anexo sai só na purga, #20 createdAt/updatedAt do UserContext preenchidos do banco (contra a recomendação) — dono, questionário 06/11, D-2026-11-06-PARADOS-NO-DONO §2; correção coberta pela autorização de 21/10, falta a sessão de instrumentação → correção"
write_set: ["server/src/features/users/**", "server/src/features/dashboardLayout/**", "server/src/middleware/auth.ts", "server/src/lib/jwt.ts", "server/src/server.ts", "server/src/jobs/PurgeDeletedRecords.ts", "server/src/features/attachments/**", "server/src/lib/attachmentStorage.ts", "my-app/lib/context/AuthContext.tsx", "server/src/app.ts", "server/src/routes/auth.ts", "server/src/routes/users.ts", "server/src/routes/dashboard-layout.ts", "server/src/routes/index.ts", "server/src/routes/reports.ts", "server/src/routes/docs/reports.paths.ts", "server/src/controllers/authController.ts", "server/src/controllers/dashboardLayoutController.ts", "server/src/controllers/reportsController.ts", "server/src/features/reports/**", "server/src/lib/factory.ts", "server/public/openapi.json", "server/.dependency-cruiser-known-violations.json", "my-app/pages/users/**", "my-app/public/locales/*/common.json", "my-app/types/contracts/users/UserDto.gen.ts", "my-app/types/contracts/reports/**", "server/src/lib/sessionCookie.ts", "server/src/middleware/originGuard.ts", "server/src/middleware/__tests__/**", "server/src/controllers/authUtilityController.ts", "server/src/controllers/userController.ts", "server/test/helpers/auth.ts", "server/src/routes/docs.ts", "server/src/routes/docs/**", "server/scripts/verify-kpis.js", "my-app/lib/api/**", "my-app/lib/services/**", "my-app/features/dashboard/category-views/kanban/hooks/useRelationLookups.ts", "my-app/features/dev/seed/utils/ApiClient.ts", "my-app/features/interview/setup/**", "my-app/pages/dashboard/index.tsx", "my-app/pages/dashboard/setup.tsx", "my-app/__tests__/security/**", "my-app/scripts/verify-crud.ts", "deploy/base/docker-compose.base.yml", "server/Dockerfile", "server/src/lib/accessLog.ts", "server/src/middleware/accessLog.ts", "server/src/lib/requestContext.ts", "server/scripts/legacy-transport-report.mjs", "server/src/config/env.ts", "server/src/controllers/__tests__/auth.endpoints.integration.test.ts"]
registros: ["server/public/openapi.json"]
autorizacao: "dono, chat, 2026-11-06, questionário: #10 \"Allowlist (Recomendado)\"; #11 \"Arquivo vai na purga (Recomendado)\"; #20 \"Preencher do banco\" — sem merge · dono, chat, 2026-10-21: \"Autorizo instrumentar e corrigir os achados de FIX-AUTH-CONTA (§3.4), FIX-CHAT-AGENTE (§3.3) e FIX-FE-DASHBOARD (§3.5) do ACHADOS-2026-10-19 — sessao-instrumentacao → sessao-correcao, lotes de até 8 itens por PR, sem merge. Itens que dependem de transporte de e-mail ficam fora.\" · dono, chat, 2026-10-21: \"inicia o lote 2 do FIX-AUTH-CONTA\" — sem merge; e-mail fora; itens de decisão do dono (#10/#11, #20) não cobertos · dono, chat, 2026-10-22, questionário: #7 \"Só admin\"; #16 \"JWT de 30 dias se marcado\"; #19 \"Cookie httpOnly do server\"; \"#8 remover 'Make admin', #13 e #14 remover rotas, #17 rate limit no cadastro, #18 trust proxy\" — sem merge"
atualizado: "2026-12-23"
prs: ["#808", "#827", "#828", "#831", "#839", "#1110", "#1118", "#1720", "#1721", "#1723", "#1825"]
---
# FIX-AUTH-CONTA — Conta e infraestrutura: delete de usuário dá 500 após apagar vetores, ADMIN desativa o próprio layout, logout não invalida JWT, senha sem confirmação…

**Estado:** `inflight` — 22/12 (revisão contra a `main`): a sessão ficou mais dura no servidor (#1720, #1721, #1723: validação, sessões encerradas na troca de senha ou papel, 24 h sem "lembrar-me"). **O #19 continua aberto:** o `auth_token` ainda é gravado e lido pelo navegador (`my-app/lib/api/renewedSession.ts:17`, `AuthContext.tsx:59`); o BRIEF do cookie `httpOnly` com CSRF sai na rodada de planejamento de 22/12 (#1731) · Antes — 15/12 (revisão contra a `main`): lotes 1 a 5 em `main` (#1110 entrou pela pilha #1118). **Falta o #19**: o cookie `auth_token` ainda é gravado pelo navegador (`my-app/pages/users/login.tsx:56`); a decisão de 22/10 pede cookie `httpOnly` do servidor, com BRIEF antes por causa do CSRF, e o BRIEF não existe (L-20261215-181813-3583) · Antes — Lote 1 (§3.4 #1 #2 #3 #6 #21) corrigido no PR #808 — 7 guardas verdes; forks #3 (tokenVersion) e #6 (currentPassword, admin isento) ratificados pelo dono, chat, 2026-10-21. Lote 2 (#9 #12 #22 #23) instrumentado — 4 guardas vermelhos; #10/#11 e #20 aguardam decisão do dono; e-mail fora. Lote 3: #4 instrumentado (1 guarda vermelho, my-app/lib/context/__tests__/AuthContext.logout.test.tsx); #7 #8 #13 #14 #16 #17 #18 #19 decididos pelo dono em 22/10 ([[D-2026-10-22-FIX-AUTH-CHAT-DASHBOARD]]; #19 vai a BRIEF por causa do CSRF); #15 fora do nó; #24 inventário e #25 meta, sem defeito próprio. Lote 4 (#7 #8 #13 #14 #16 #17 #18) instrumentado e corrigido no PR #839 — 9 guardas vermelhos → verdes; Lote 5 (#10 #11 #20), decidido pelo dono em 06/11 (`D-2026-11-06-PARADOS-NO-DONO` (PR #1107) §2), instrumentado e corrigido no PR #1110: 5 guardas vermelhos → verdes; sem merge · 06/11: #10 allowlist de purga (operacional 90 d × contábil/fiscal nunca), #11 arquivo do anexo sai só na purga, #20 createdAt/updatedAt do UserContext preenchidos do banco (contra a recomendação) — dono, questionário 06/11, D-2026-11-06-PARADOS-NO-DONO §2; correção coberta pela autorização de 21/10, falta a sessão de instrumentação → correção  
**Autorização:** dono, chat, 2026-10-21 — instrumentar e corrigir §3.4 em lotes de até 8 itens por PR, sem merge, e-mail fora; lote 2 iniciado no mesmo dia  
**Depende de:** —  
**Origem:** [[D-2026-10-19-ACHADOS-NA-FILA]] · achados em [`ACHADOS-2026-10-19`](../../operating-manual/ACHADOS-2026-10-19-DYNAMICTABLE-E-MODULOS-ANTIGOS.md)

registrado a pedido do dono (chat, 2026-10-19: "Já incorpora nos planos do vault e encaixa na fila"); sem 'executa'.

## Itens de maior risco (§3.4)

1. Excluir usuário com trilha contábil: Qdrant apagado antes, depois P2003 (`onDelete: Restrict`) não mapeado → 500 e usuário intacto.
2. ADMIN "ativando" layout de outro usuário desativa o próprio (`setActive` com o `userId` do admin); idem `deleteLayout`.
3. Logout não invalida JWT (sem `jti`/blacklist); token de 7 dias segue válido após logout, troca de senha ou demoção.
4. Troca de senha/e-mail sem confirmar a senha atual.
5. `uncaughtException` sai com código 0.
6. Purga de soft delete limpa 2 de 47 modelos; "soft delete" de anexo apaga o binário na hora; delete de usuário deixa anexos em disco.
7. README × middleware divergem em `GET /users/:id`; a tela de edição quebra para USER.

Fora deste nó (decisão de produto, sem nó): transporte de e-mail e "esqueci a senha"; página `/users/subscription` (mock).

## Fold 04/11 — régua de testes ([[D-2026-11-04-APRENDIZADOS-TESTES]])

- O inventário de testes (#1065, §5) dizia que a troca de senha (§3.4 item 4, passo 21 d do H2) estava "sem teste (inferido)". **Não se sustenta:** `fixAuthConta.integration.test.ts:61–81` e `UserService.integration.test.ts:183–193` cobrem a troca pela pilha real (verificado por leitura, 04/11). Por isso não há BRIEF de correção de auth no [[FIX-TESTES]]. Estado e autorização deste nó **não mudam**.

## Fold 06/11 — parados no dono ([[D-2026-11-06-PARADOS-NO-DONO]])

- **#10:** allowlist de purga. Model operacional sai em 90 dias. Model contábil/fiscal a purga nunca apaga. Um teste reprova `deletedAt` sem classe.
- **#11:** o arquivo do anexo só sai na purga. O DELETE só marca `deletedAt`.
- **#20:** `createdAt`/`updatedAt` do `UserContext` passam a vir do banco. Essa escolha foi **contra a recomendação**, que era remover os campos.
- A autorização de 21/10 ("instrumentar e corrigir… sem merge") já cobre o código. Falta a sessão de instrumentação → correção.

## Fold 06/11 — lote 5 (#10 #11 #20), PR #1110

- **#10:** `PURGE_CLASS` em `server/src/jobs/PurgeDeletedRecords.ts` classifica os 64 models com `deletedAt`: 5 `operacional` (DynamicTableData, InterviewSession, CrmAttachment, CrmReportDefinition, SavedTableView) e 59 `contabil-fiscal`, que a purga nunca apaga. Guarda: `server/src/jobs/__tests__/purgeAllowlist.test.ts` (lê o `schema.prisma`).
- **#11:** o `DELETE /crm/attachments/:id` só marca `deletedAt`; a purga apaga binário e linha, nessa ordem. Guardas: `purgeAllowlist.test.ts` §#11 e `AttachmentService.test.ts` (delete).
- **#20:** o middleware usa `getAuthState` (a leitura do `tokenVersion` que já existia, agora com `createdAt`/`updatedAt`) e injeta as datas. Guarda: `server/src/middleware/__tests__/authUserDates.integration.test.ts`.
- **Para o dono (inferido):** na dúvida, a classe ficou `contabil-fiscal`. Candidatos a `operacional`: `KitInstallation`, `DpModuloAtivacao`, `DimensionDefinition`/`DimensionValue`. Segredos soft-deletados (`PscCredential`, `FiscalCertificate`, `NfceCsc`) ficam retidos.

## Revisão 1 do PR-3 (#1825), 23/12/2026

- Falha de leitura da sessão no banco responde 503 `SESSION_CHECK_UNAVAILABLE`, sem apagar o cookie e sem liberar acesso. Token inválido, vencido ou sessão encerrada continuam 401.
- Na tela, só o 401 encerra a sessão. No "Sair", o 401 é confirmado no `/auth/me` antes de ir ao login; sem confirmação, a tela avisa.
- A guarda `noTokenInBrowser.test.ts` isenta linhas exatas, não arquivos.
