# BRIEF — sessão em cookie `httpOnly` com proteção CSRF (FIX-AUTH-CONTA, item 19)

> **Verdade:** hoje o navegador grava e lê o token da sessão. Qualquer script que rode na página consegue copiá-lo.
> **Risco:** a troca mexe em todo ponto que fala com a API. Feita de uma vez, derruba todo mundo; feita sem fecho, deixa
> dois mecanismos de sessão aceitos para sempre. Este BRIEF corta a troca em 5 PRs, com adoção da sessão antiga e fecho.
> **Forks decididos** (dono, chat, 22/12/2026, 3º questionário): F-SS-1 = (c), F-SS-2 = (a). Nenhuma decisão pendente.

```
RESUMO PARA O DONO
O QUE MUDA:     a "chave" de quem está logado passa a ficar guardada num lugar do navegador que as páginas não
                conseguem ler; só o servidor a recebe.
POR QUÊ:        1) hoje um script malicioso na página copia a chave e entra como o usuário, de outro computador;
                2) você decidiu isso em 22/10 (item 19) e pediu o BRIEF por causa da proteção contra pedido forjado;
                3) o segundo fator no login (BRIEF próprio, em outro PR) precisa desta base para não ser refeito;
                4) fecha uma brecha estreita de hoje: o servidor aceita a chave vinda por cookie sem conferir de onde
                   veio o pedido. O cookie atual já barra pedido de outro site; sobra o pedido vindo de outro
                   endereço do nosso próprio domínio (deduzido da leitura do código, não testado).
VALE PARA:      login, cadastro, sair, troca de senha, todas as telas e os downloads e envios de arquivo.
                Fica de fora: segundo fator (outro BRIEF), "esqueci a senha", renovação automática da sessão.
COMO FICA:      antes: entra -> o servidor devolve a chave -> a página guarda e manda a cada pedido.
                depois: entra -> o servidor guarda a chave no navegador, fora do alcance da página -> o navegador manda
                sozinho -> o servidor confere a chave e confere que o pedido saiu do nosso endereço.
                Quem já está logado continua logado: a sessão antiga é trocada pela nova sem pedir senha.
CUSTO E RISCO:  5 PRs, todos com revisão independente (tema de login). O que pode dar errado: um ponto da tela esquecido
                passa a dar "não autorizado" (há teste que varre o código); o fecho sair cedo demais e deslogar quem
                ficou 30 dias sem abrir o sistema (o fecho só sai depois de 30 dias seguidos sem nenhum uso do
                caminho antigo no registro de acesso, e nunca antes de 30 dias do PR-3).
VOCÊ DECIDE:    nenhuma decisão. Você respondeu em 22/12: "Cookie restrito ao nosso site, e o servidor confere de onde
                veio o pedido. Depois da troca, só o cookie vale. Integração futura ganha chave própria, que dá para
                cancelar sozinha." (F-SS-1 = c, F-SS-2 = a). A chave própria fica fora deste BRIEF.
                Volta a você só um caso: se o caminho antigo seguir em uso 60 dias depois do PR-3 (ver escolha 6).
```

## Contexto

Item 19 do nó [[FIX-AUTH-CONTA]]: "Cookie `httpOnly` emitido pelo servidor (login/logout setam e limpam; o FE deixa de
ler o token)". A decisão de 22/10 deixou a forma da proteção CSRF para este BRIEF
([[D-2026-10-22-FIX-AUTH-CHAT-DASHBOARD]], linha 27). Lacuna de origem: `L-20261215-181813-3583`.

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** item 19 do nó `docs/plano/nos/FIX-AUTH-CONTA.md` (linha 7, "O #19 continua aberto").
- **Autorização:** dono, chat, 22/10/2026, questionário: `#19 "Cookie httpOnly do server"`; a nota manda "vai para BRIEF
  antes do código". Dono, chat, 22/12/2026 ([[D-2026-12-22-LIDER-DE-MERCADO]], tabela "O que fica autorizado"):
  "Sessão segura | BRIEF do item 19 de FIX-AUTH-CONTA". Cobre este documento. **Não é `executa`.**
- **Insumos lidos:** #1720, #1721 e #1723 (corpo dos PRs); `server/src/lib/jwt.ts`; `server/src/middleware/auth.ts`;
  `server/src/controllers/authController.ts`, `authUtilityController.ts`, `userController.ts:60-95`;
  `server/src/routes/auth.ts`; `server/src/app.ts:41-43`; os 21 arquivos de `my-app` que citam o token;
  `deploy/base/docker-compose.base.yml`; `.github/workflows/release.yml:84-95`.
- **Nós vizinhos:** [[USUARIOS-DO-TENANT]] (o middleware lê o vínculo do funcionário na mesma leitura da sessão,
  `auth.ts:130-145`); o BRIEF do segundo fator, em PR próprio (consome este).

### O que existe hoje

| Fato | Onde | Grau |
|---|---|---|
| O login devolve o token no corpo (`{ user, token }`) e não grava cookie | `server/src/controllers/authController.ts:45-47` | verificado |
| O cadastro faz o mesmo | `authController.ts:21-23` | verificado |
| A tela grava o token em cookie legível por script (`SameSite=Strict`, sem `httpOnly`) | `my-app/pages/users/login.tsx:56-61` | verificado |
| A troca da própria senha devolve sessão nova no corpo, e a tela a grava do mesmo jeito | `server/src/controllers/userController.ts:82-87`; `my-app/lib/api/renewedSession.ts:17` | verificado |
| O servidor lê o token do cabeçalho `Authorization` e, na falta dele, do cookie `auth_token` | `server/src/lib/jwt.ts:49-83` | verificado |
| Nenhuma conferência de origem do pedido quando a sessão vem do cookie | `server/src/middleware/auth.ts:110-128` | verificado |
| CORS só para `ALLOWED_ORIGIN`, com `credentials: true` | `server/src/app.ts:43` | verificado |
| O logout sobe a versão do token e limpa o cookie `auth_token` | `server/src/controllers/authUtilityController.ts:22-24` | verificado |
| Em produção a tela chama a API no mesmo endereço (`/api`, atrás do Caddy) | `.github/workflows/release.yml:84-95` | verificado |
| Cada cliente fica em `https://cliente.dominio`: instâncias vizinhas dividem o mesmo domínio registrável | `deploy/base/docker-compose.base.yml:21`; `deploy/instances/_exemplo/instance.json` | verificado no texto; `inferido` que o domínio será comum |
| Só há a instância de exemplo versionada | `deploy/instances/` | verificado |

**A brecha de hoje (`inferido`, não executado):** o servidor aceita o cookie `auth_token` sem conferir a origem
(`jwt.ts:61-81`, verificado). A tela grava esse cookie com `SameSite=Strict` (`login.tsx:60`, `renewedSession.ts:21`,
verificado), então o navegador **não** o manda em pedido vindo de outro site. Sobra o pedido vindo do mesmo site: outro
subdomínio do mesmo domínio registrável (`assumido` que as instâncias dividirão o domínio). Nesse caso o CORS não barra
envio de formulário, e o servidor lê corpo de formulário (`app.ts:62`, `urlencoded`): rota com corpo também é
alcançável, não só as sem corpo. O item 4 fecha isso no PR-1. Os testes-guarda mandam o cookie direto, sem navegador;
valem com ou sem `SameSite`.

### Inventário — quem lê o token ou fala com a API

Todo ponto tem destino. Linhas conferidas por `grep` em `my-app` (fora de teste) em `6b81af5d7`. Grau: verificado.

| # | Ponto | Onde | Destino | PR |
|---|---|---|---|---|
| T1 | Cliente central: lê o cookie e monta `Authorization` | `my-app/lib/api/api-client.ts:45,68` | usa `apiFetch` (item 8); sem cabeçalho | PR-3 |
| T2 | "Sessão expirada" só dispara se mandou `Authorization` | `api-client.ts:101` | dispara em todo 401, menos nas rotas de entrada: `/auth/login`, `/auth/register` e todo caminho sob `/auth/login/` (o passo do segundo fator) | PR-3 |
| T3 | Estado de login: lê o cookie, chama `/auth/me` | `my-app/lib/context/AuthContext.tsx:59-95` | chama `/auth/me` com credenciais, sem ler nada | PR-3 |
| T4 | Apaga o cookie no 401 e no evento de sessão expirada | `AuthContext.tsx:93,119` | some; quem limpa é o servidor (item 6) | PR-3 |
| T5 | Logout: lê o cookie para o cabeçalho e apaga depois | `AuthContext.tsx:163-172` | `POST /auth/logout` com credenciais | PR-3 |
| T6 | Login grava o cookie | `my-app/pages/users/login.tsx:56` | some; o servidor grava | PR-3 |
| T7 | Perfil guarda a sessão renovada | `my-app/lib/api/renewedSession.ts:17`; `my-app/pages/users/profile.tsx` | arquivo removido; o servidor grava | PR-3 |
| T8 | SSR do painel: lê o token do cabeçalho `Cookie`, chama a API, apaga no 401 | `my-app/pages/dashboard/index.tsx:292-348`; `my-app/lib/services/dynamic-table.service.ts:22` | repassa só o cabeçalho `Cookie`; base interna (item 12) | PR-3 |
| T9 | Anexo do CRM: envio e download | `my-app/lib/services/crm.service.ts:65,167,202` | `apiFetch` | PR-2 |
| T10 | Importação e exportação contábil | `my-app/lib/services/dataExchange.service.ts:84,111,137` | `apiFetch` | PR-2 |
| T11 | Envio multipart e download (documentos, NF-e, extrato) | `my-app/lib/services/multipart.ts:21,53,69`; consumidores `document.service.ts:37,47`, `nfe.service.ts:124`, `accounting.service.ts:936` | `apiFetch` | PR-2 |
| T12 | Kanban: busca de relação | `my-app/features/dashboard/category-views/kanban/hooks/useRelationLookups.ts:31` | `apiFetch` | PR-2 |
| T13 | Cliente de semeadura (tela de dev) | `my-app/features/dev/seed/utils/ApiClient.ts:20` | `apiFetch` | PR-2 |
| T14 | `withAuth` | `my-app/lib/hoc/withAuth.tsx:30` | não lê token (usa `useAuth`); nada a fazer | — |
| T15 | Middleware do Next | não existe (`my-app/middleware.*` ausente) | nada a fazer | — |
| T16 | SSE e WebSocket | nenhum uso (`grep EventSource\|WebSocket` vazio) | nada a fazer | — |
| T17 | Importam `getCookie` sem usar: `pages/users/{create,index,profile}.tsx`, `pages/users/edit/[id].tsx`, `pages/dashboard/setup.tsx`, `features/interview/setup/{QuickSetup,TotalControlSetup}.tsx` | import morto | remover o import | PR-3 |
| T18 | Cookie do último chat (`LAST_CHAT_COOKIE`) | `components/widgets/**` | não é sessão; fica | — |

Consumidores que não são navegador (grau: verificado por `grep`):

| # | Consumidor | Onde | Destino | PR |
|---|---|---|---|---|
| N1 | Testes do servidor pelo ajudante `authHeader` | `server/test/helpers/auth.ts:43-45` | o ajudante passa a devolver `Cookie` + `Origin` | PR-1 |
| N2 | Testes do servidor que citam `Bearer`: 26 arquivos (`grep -rln "Bearer" server/src server/test --include=*.ts`, filtrando teste, rodado em `3f67ac83e`). **Só 3 escrevem sessão válida à mão:** `middleware/__tests__/auth.test.ts`, `features/users/__tests__/fixAuthPrazoSessao.integration.test.ts:73,89` e `fixAuthSessoesTroca.integration.test.ts:34-39,249,372` | os outros 23 não são sessão de usuário e **não mudam**: título ou comentário ("sem Bearer → 401", "Bearer real"), token inválido de propósito (`accountingController:344`, `accessLog:81`, `requestContext:89`, `tenantMemberGate:167`, `dfeSigner:126`), token de provedor ou de chamada externa (`collectionCharge`, `MercadoPago`, `pscCredential`, `outboundHttp`), teste de mascaramento do log (`logger.spec:208`) e token de dispositivo (`dfeSigner`, `dfeSignerDeviceAuth`) | os 3 migram com o fecho, pelo ajudante que recebe token pronto (item 7) | PR-5 |
| N3 | Testes da tela que afirmam `Authorization`: 11 arquivos | `my-app/lib/**/__tests__`, `my-app/features/interview/hooks/__tests__` | passam a afirmar `credentials: 'include'` e ausência do cabeçalho | PR-2 e PR-3 |
| N4 | Script de verificação de KPI | `server/scripts/verify-kpis.js:41` | guarda o `Set-Cookie` do login e manda `Cookie` + `Origin`; sai já no PR-1, para não gravar linha `bearer` no registro de acesso | PR-1 |
| N5 | Script de verificação de CRUD | `my-app/scripts/verify-crud.ts:22-39` | idem; antecipado, porque a guarda do item 13 varre `my-app` | PR-3 |
| N6 | OpenAPI: esquema `bearerAuth` global e em 84 arquivos de anotação (516 usos no `openapi.json`) | `server/src/routes/docs.ts:19-27` | esquema novo `sessionCookie` | PR-5 (definição) e PR-6 (anotações) |
| N7 | Assinador local, webhooks de NF-e e de cobrança, retorno do PSC | `server/src/middleware/auth.ts:49-63` | não usam a sessão do usuário; nada muda | — |
| N8 | Integração externa com token de usuário | nenhuma encontrada | — | — |

## Escolhas tomadas (rotina)

1. **Nome do cookie novo: `lumi_session`**, e `__Host-lumi_session` quando `NODE_ENV=production`. Nome diferente do antigo
   para os dois não se confundirem na troca. O prefixo `__Host-` faz o navegador recusar cookie posto por outro
   subdomínio (`assumido` para Safari em `http://localhost`; por isso o prefixo só entra em produção).
2. **Atributos:** `HttpOnly`, `Path=/`, sem `Domain`, `Secure` em produção, `Max-Age` igual ao prazo do token.
   `SameSite=Strict` (F-SS-1 = c), como o cookie de hoje (`login.tsx:60`).
3. **Precedência no servidor durante a troca:** `Authorization` > cookie novo > cookie antigo.
4. **Adoção sem endpoint:** pedido autenticado pelo cookie antigo recebe, na resposta, o cookie novo com o mesmo token.
   Não sobe a versão do token: os outros aparelhos da conta não caem.
5. **Um só ponto de saída na tela:** `apiFetch` (base da API + `credentials: 'include'`). É o que a regra FEAPI-001 já
   pede; fecha também a repetição da base em 5 arquivos (lacuna `L-20261204-214356-f883`, parte dela).
6. **Fecho por evidência persistida:** o registro de acesso (`server/src/lib/accessLog.ts`: uma linha por pedido
   autenticado, 190 dias de retenção) ganha o campo `transport`. **Condição do PR-5, em cada instância de produção:**
   30 dias corridos sem nenhuma linha `bearer` ou `legacy-cookie`, contados da última linha antiga, e nunca antes de 30 dias do deploy do PR-3. A janela desliza: quem volta com o cookie antigo no dia 2 só
   adia o fecho; o token dele vence em até 30 dias e a contagem recomeça dali. O log de avisos não serve para isso: é
   apagado em 14 dias (`logger.ts:13`).
   **Se a linha antiga não parar** (robô, script, aba esquecida): o DevOps roda o relatório toda semana depois do PR-3 e
   cola a saída na lacuna `L-20261215-181813-3583`. Com linha antiga ainda aparecendo 60 dias depois do deploy do PR-3,
   o relatório lista conta e rota de cada uma; o Maestro leva ao dono a pergunta "cortar mesmo assim (essas contas
   entram de novo) ou esperar". Quem decide é o dono. Sem resposta, o PR-5 não sai.
7. **OpenAPI:** esquema novo `sessionCookie` (`apiKey` em cookie). A troca das 516 anotações é um PR mecânico à parte.
8. **401 é sessão; 400 é erro de quem digitou.** Rota que confere senha ou código com a sessão válida responde 400, como
   a troca de senha já faz (`UserService.ts:231-240`). Só as rotas de entrada respondem 401 sem derrubar a sessão na tela.

## Checklist numerado (um commit por item, id no título)

### PR-1 — servidor aceita e emite o cookie novo; confere a origem (aditivo)

1. **`sessionCookie`** (`server/src/lib/sessionCookie.ts`, novo): nome por ambiente, `setSessionCookie(res, token, exp)`,
   `clearSessionCookie(res)`, `readSessionCookie(req)`. Único lugar que conhece nome e atributos.
2. **Login, cadastro e troca da própria senha gravam o cookie novo** além de devolver o corpo de hoje
   (`authController.ts:23,47`; `userController.ts:87`). `Max-Age` = `exp` do token − agora.
3. **`getAuthToken` devolve o token e o transporte** (`'bearer' | 'cookie' | 'legacy-cookie'`), na precedência da
   escolha 3. Os dois chamadores (`middleware/auth.ts:110`, `userController.ts:82`) passam a ler o objeto.
4. **Guarda de origem** (`server/src/middleware/originGuard.ts`, novo; chamado pelo `authMiddleware`):
   - método que não é `GET`, `HEAD` nem `OPTIONS`, autenticado por cookie (novo ou antigo): o cabeçalho `Origin` tem de
     ser igual a `allowedOrigin()`. Ausente ou diferente: 403 `{ code: 'CSRF_ORIGIN_MISMATCH' }`, sem efeito.
   - `ALLOWED_ORIGIN` é validado na subida (`server/src/config/env.ts:178`, hoje sem validação): tem de ser só esquema,
     host e porta, igual a `new URL(valor).origin`. Com barra final, caminho ou valor que não é URL, o servidor não
     sobe e a mensagem diz o nome da variável. Sem isso, uma barra final recusaria todo login. Fecha a lacuna
     `L-20261222-132738-c152`.
   - `POST /api/auth/login` e `POST /api/auth/register`: `Origin` presente e diferente responde 403 igual. Ausente passa
     (cliente que não é navegador).
   - autenticado por `Authorization`: a guarda não se aplica.
   - recusa gera `logger.event('warn', 'auth.denied', …)` com rota e método, sem o valor do `Origin` recebido.
5. **Adoção e registro do transporte** (escolhas 4 e 6): autenticou por `legacy-cookie`, a resposta leva `Set-Cookie` do
   cookie novo. O transporte de todo pedido autenticado vai ao contexto do pedido e daí ao registro de acesso:
   `AccessLogRecordSchema` ganha `transport` opcional, texto curto (`z.string().max(16)`), para o esquema não carregar o
   nome do caminho antigo depois do fecho; quem grava usa o tipo `SessionTransport`. Linha antiga, sem o campo,
   continua válida. **Onde mora:** nos arquivos diários do `LOG_ACCESS_DIR`. **Quem lê:**
   `server/scripts/legacy-transport-report.mjs` (novo, no molde do `read-error-log.mjs`), que imprime por dia a
   contagem de cada transporte, a data da última linha `bearer` ou `legacy-cookie` e, para as linhas antigas dos últimos
   30 dias, a conta (`userId`) e a rota, sem IP. A imagem copia os scripts um a um
   (`server/Dockerfile:50-51`): este PR acrescenta a linha do leitor, senão ele não existe no contêiner. Roda o DevOps, na máquina de cada
   instância; a saída vai colada no PR-5.
6. **401 limpa o cookie:** token do cookie inválido, vencido ou de versão antiga responde 401 com `clearSessionCookie`.
   O logout limpa o novo e continua limpando o antigo (`authUtilityController.ts:23-24`).
   - **Emenda de 23/12/2026** (lacuna `L-20261223-041001-dc4f`, opção (a); decidido pela sessão, por delegação do dono,
     22/12/2026: "Decide os outros por mim"): token de **versão antiga** continua respondendo 401, mas **sem**
     `clearSessionCookie`. Motivo: o 401 de um pedido em voo, respondido depois da troca da própria senha, apagaria o
     cookie novo, que tem o mesmo nome. Token inválido ou vencido (e conta apagada ou vínculo revogado) continua limpando.
7. **Ajudante de teste:** `authHeader(actor)` passa a devolver `{ Cookie, Origin }`. Entram `sessionHeader(token)`, que
   monta `{ Cookie, Origin }` a partir de um **token pronto** (o emitido pelo login ou pela troca de senha, com o prazo
   e a versão dele), `sessionFrom(res)`, que tira o token do `Set-Cookie` de uma resposta, e `bearerHeader(token)`,
   para os testes do transporte antigo.
18. **Script N4** (`server/scripts/verify-kpis.js`) passa a usar cookie + `Origin` (antecipado do fecho).

### PR-2 — tela: pontos avulsos passam a usar o cookie

8. **`apiFetch`** (`my-app/lib/api/session-fetch.ts`, novo): resolve a base, põe `credentials: 'include'`, nunca põe
   `Authorization`. No servidor do Next usa a base interna (item 12) e aceita `cookie` para repassar.
9. **T9 a T13 migram para `apiFetch`.** Os ajudantes `multipartAuthHeaders`, `authHeaders` e os `baseUrl()` locais saem.

### PR-3 — tela: núcleo da sessão; o navegador deixa de ler o token

10. **`api-client` usa `apiFetch`** (T1) e dispara "sessão expirada" em todo 401 fora das rotas de entrada (T2):
    `/auth/login`, `/auth/register` e todo caminho sob `/auth/login/`.
11. **`AuthContext`, login, perfil** (T3 a T7): nenhuma leitura ou escrita de `auth_token`. Depois de um `/auth/me`
    com 200, a tela apaga o cookie antigo `auth_token` uma vez (limpeza; sai no PR-5). `renewedSession.ts` é removido.
12. **SSR do painel** (T8): repassa o cabeçalho `Cookie` inteiro, sem extrair token. 401 ou 403 redireciona ao login,
    sem apagar cookie. A base no servidor do Next vem de `API_INTERNAL_BASE_URL` (variável só de servidor);
    `deploy/base/docker-compose.base.yml` ganha a variável no serviço `frontend` (`http://server:3001/api`). Sem ela,
    vale `NEXT_PUBLIC_API_BASE_URL` quando absoluta; relativa e sem a interna, o SSR falha com erro que diz o nome da
    variável.
13. **Guarda de varredura** (`my-app/__tests__/security/noTokenInBrowser.test.ts`, novo): falha se algum arquivo de
    `my-app` fora de teste contiver `auth_token` (exceto a linha de limpeza do item 11), `Bearer ` ou
    `getCookie(` ligado a sessão. T17 (imports mortos) sai aqui. `my-app/scripts/verify-crud.ts` (N5) passa a usar
    cookie + `Origin` neste mesmo commit: hoje tem `Bearer` na linha 39 e a guarda nasceria vermelha.

### PR-4 — retirado

14. **Retirado na revisão.** O PR só de testes partia de uma contagem errada (N2). Os 3 arquivos que escrevem sessão
    válida à mão migram no item 17, junto do fecho. Os números dos outros PRs e itens não mudam.

### PR-5 — fecho: o caminho antigo sai (depende da evidência da escolha 6)

15. **Sai o cookie antigo:** leitura de `auth_token` (`jwt.ts:61-81`), adoção, limpeza na tela (item 11) e as duas
    linhas do logout que ainda limpam `auth_token` (`authUtilityController.ts:23-24`). O campo `transport` fica no
    esquema; o valor `legacy-cookie` sai do tipo `SessionTransport` e deixa de ser gravado.
16. **Sai o token do corpo:** login, cadastro e troca de senha respondem sem `token` e sem `session.token`. Os DTOs de
    resposta e `server/src/routes/docs/auth.paths.ts:55,96` acompanham. Os testes que leem o token do corpo passam a
    usar `sessionFrom(res)`: `controllers/__tests__/auth.endpoints.integration.test.ts` e, em
    `features/users/__tests__/`, `fixAuthContaLote4`, `fixAuthPrazoSessao` e `fixAuthSessoesTroca`.
17. **Sai o `Authorization` de sessão de usuário** (F-SS-2 = a): `getAuthToken` lê apenas o cookie.
    `auth.test.ts` passa a provar que `Authorization: Bearer <token válido>` responde 401; `fixAuthPrazoSessao` e
    `fixAuthSessoesTroca` trocam o cabeçalho à mão por `sessionHeader(token)`, com o mesmo token. `bearerHeader` é
    removido.
    O assinador local não muda (`dfeSignerDeviceAuth.ts`).
19. **OpenAPI:** `server/src/routes/docs.ts:19-27` define `sessionCookie` e o põe como `security` global.

### PR-6 — anotações do OpenAPI (mecânico)

20. **`bearerAuth` → `sessionCookie`** nos 84 arquivos de anotação, por substituição única, e `openapi.json` regenerado.

## Critérios de aceite (DoR)

1. **Dado** um usuário com senha certa, **quando** faz `POST /api/auth/login` com `Origin` igual ao da tela, **então** a
   resposta é 200 e traz `Set-Cookie` de `lumi_session` com `HttpOnly`, `Path=/` e `Max-Age` igual ao prazo do token
   (86 400 s; 2 592 000 s com "lembrar-me") — *Verificação:* `*.integration.test.ts`
2. **Dado** uma sessão no cookie novo, **quando** chega `POST` com `Origin` de outro endereço ou sem `Origin`, **então**
   a resposta é 403 `CSRF_ORIGIN_MISMATCH` e nenhuma escrita acontece (o registro alvo segue igual) — *Verificação:*
   `*.integration.test.ts`
3. **Dado** só o cookie antigo `auth_token` válido, **quando** chega `GET /api/auth/me`, **então** a resposta é 200,
   traz `Set-Cookie` de `lumi_session` com o mesmo prazo, e a versão do token da conta não muda — *Verificação:*
   `*.integration.test.ts`
4. **Dado** uma sessão no cookie novo, **quando** a mesma conta faz logout em outro aparelho, **então** o próximo pedido
   deste aparelho responde 401 e traz `Set-Cookie` que apaga `lumi_session` — *Verificação:* `*.integration.test.ts`
   - **Emenda de 23/12/2026** (mesma decisão do item 6, por delegação do dono, 22/12/2026: "Decide os outros por mim"):
     responde 401 **sem** `Set-Cookie`; o aparelho vai ao login na primeira chamada e o login seguinte funciona com o
     cookie velho ainda gravado.
5. **Dado** `POST /api/auth/login` com `Origin` de outro endereço, **quando** a senha está certa, **então** a resposta é
   403 e nenhum cookie é gravado; 11 pedidos assim seguidos não fazem o login legítimo seguinte responder 429 —
   *Verificação:* `*.integration.test.ts`
6. **Dado** o PR-5 mergeado, **quando** chega um pedido só com `Authorization: Bearer <token válido>` ou só com o cookie
   `auth_token`, **então** a resposta é 401 — *Verificação:* `*.integration.test.ts`
7. **Dado** quem trocou a própria senha, **quando** a resposta volta, **então** este aparelho segue logado pelo cookie
   novo regravado pelo servidor, com o mesmo prazo, e os outros aparelhos recebem 401 — *Verificação:*
   `*.integration.test.ts`

- [ ] Depois do PR-3, nenhum arquivo de `my-app` fora de teste lê ou grava o token (guarda do item 13 verde) —
  *Verificação:* `vitest`
- [ ] Recarregar a página logado mantém a sessão; sem sessão, a tela de login aparece sem aviso de erro —
  *Verificação:* `vitest`
- [ ] Sessão expirada no meio do uso (401 em qualquer chamada) leva à tela de login — *Verificação:* `vitest`
- [ ] Servidor fora do ar no login mostra o erro de conexão que já existe e o botão continua utilizável para tentar de
  novo — *Verificação:* `vitest`
- [ ] Download e envio de arquivo (anexo do CRM, importação contábil, documento, NF-e) funcionam logado e respondem 401
  sem sessão — *Verificação:* `vitest` (chamada com `credentials: 'include'`) e `*.integration.test.ts` (401)
- [ ] O painel renderizado no servidor abre logado e redireciona ao login sem sessão, com a tela construída em modo
  produção — *Verificação:* `runbook-tela`
- [ ] Tela de login a 375 px e só com teclado segue como hoje (este BRIEF não muda layout nem texto; pt e en iguais) —
  *Verificação:* `runbook-tela`
- [ ] Pedido autenticado por `Authorization`, por `auth_token` e por `lumi_session` grava no registro de acesso o
  `transport` correspondente; `legacy-transport-report.mjs`, sobre um diretório de exemplo com os três, imprime a
  contagem por dia e a data da última linha antiga — *Verificação:* `*.integration.test.ts` e `node --test`
- [ ] Chrome, Firefox e Safari atuais: login e uma escrita logada funcionam contra o PR-1, isto é, mandam `Origin` em
  `POST` do mesmo endereço — *Verificação:* `runbook-tela`
- [ ] Com `ALLOWED_ORIGIN` terminando em barra, com caminho ou que não é URL, o servidor não sobe e a mensagem cita a
  variável; com `https://cliente.exemplo` sobe e o login com esse `Origin` responde 200 — *Verificação:* `*.test.ts`
- [ ] **Não funcional:** a guarda de origem faz 0 leituras de banco por pedido, medido contando chamadas ao repositório no
  teste do middleware — *Verificação:* `*.test.ts`

### Bordas, por contrato

| Borda | Resposta |
|---|---|
| Dado antigo | Token emitido antes da troca vale até o prazo dele. Chega pelo cookie antigo e é adotado (item 5), ou pelo `Authorization` da tela antiga em cache. |
| Repetição | Dois logins seguidos: o segundo `Set-Cookie` substitui o primeiro. Adoção repetida regrava o mesmo cookie. |
| Concorrência | Duas abas adotando ao mesmo tempo gravam o mesmo valor. Logout numa aba: a outra recebe 401 no próximo pedido e o cookie é limpo. |
| Uso errado | Cookie malformado: 401 e limpeza. `Origin` ausente em escrita por cookie: 403. Token válido de conta apagada: 401 (#1720). |
| Quem pode | Sem mudança de permissão. A guarda de origem roda antes das regras de papel. |
| Contagem | O limite do login (`routes/auth.ts:8-15`) não muda. A guarda de origem roda no `authMiddleware` (`app.ts:74`), depois do limite geral (`app.ts:66-71`, 5 000 por 15 min) e antes da rota: o 403 de origem **não** consome o limite do login, só o geral. |
| Limite que recusa | Guarda de origem recusa (403). O campo `transport` do registro de acesso só registra. |
| Efeito ao lado | Só o servidor grava e apaga o cookie de sessão. A tela apaga o antigo uma vez (item 11). |
| Formato gravado | Cookie `lumi_session` (`__Host-lumi_session` em produção) com o mesmo JWT de hoje; nenhum campo novo no token. |

### Contratos (esboço)

```ts
// server/src/lib/sessionCookie.ts
export const SESSION_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-lumi_session' : 'lumi_session';
export type SessionTransport = 'bearer' | 'cookie' | 'legacy-cookie';
export interface SessionCredential { token: string; transport: SessionTransport }

// respostas (Zod, .strict()) — até o PR-5 o campo `token` continua; no PR-5 sai
export const LoginResponseSchema = z.object({ success: z.literal(true), data: z.object({ user: UserReadSchema }).strict() }).strict();
export const CsrfErrorSchema = z.object({ code: z.literal('CSRF_ORIGIN_MISMATCH'), message: z.string() }).strict();

// my-app/lib/api/session-fetch.ts
export function apiFetch(path: string, init?: RequestInit & { cookie?: string }): Promise<Response>;
```

### Testes-guarda que falhariam hoje

- `server/src/middleware/__tests__/originGuard.integration.test.ts`: critérios 2 e 5 (hoje o `POST` por cookie passa).
- `server/src/features/users/__tests__/sessaoCookie.integration.test.ts`: critérios 1, 3, 4 e 7 (hoje não há `Set-Cookie`).
- `my-app/__tests__/security/noTokenInBrowser.test.ts`: item 13 (hoje acha os pontos T1 a T13 e T17).
- `my-app/lib/api/__tests__/session-fetch.test.ts`: `credentials: 'include'` e ausência de `Authorization`.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| PR-1 | 1–7 e 18 | emitir, aceitar e proteger o cookie é uma capacidade só | critérios 1–5 e 7 e o item de `transport` do checklist; `npx jest src/middleware/__tests__/originGuard.integration.test.ts src/features/users/__tests__/sessaoCookie.integration.test.ts --runInBand`; invariantes: token de versão antiga segue 401; rota pública sem cookie não passa pela guarda; nenhuma resposta traz a versão do token | fecha ao abrir o PR |
| PR-2 | 8–9 | os pontos avulsos dividem o mesmo ajudante | cada ponto chama com `credentials: 'include'` e sem `Authorization`; `npx vitest run lib/api lib/services`; invariante: a tela antiga (núcleo) continua logando. **Ampliado em 23/12/2026** (decisão da sessão coordenadora, lacuna `L-20261223-060535-0d08`): entra aqui o `credentials: 'include'` de T1 (`api-client`), T3 (`/auth/me`) e T5 (logout), porque com a API em outra origem o `lumi_session` de outra conta ficava no navegador e valia mais que o `auth_token`; o resto de T1, T3 e T5 segue no PR-3 | fecha ao abrir o PR |
| PR-3 | 10–13 | o núcleo só fecha quando ninguém mais lê o token | guarda do item 13 verde; build de produção abre o painel pelo SSR; invariante: quem tinha só o cookie antigo segue logado depois do deploy | fecha ao abrir o PR |
| PR-4 | — | retirado (item 14) | — | — |
| PR-5 | 15–19 | o fecho é uma decisão só | critério 6; a varredura abaixo da tabela sai vazia; relatório do transporte colado no PR, com a data da última linha antiga; `git diff --stat` não toca nenhum dos 23 testes que não são de sessão; invariante: assinador local e webhooks seguem verdes | fecha ao abrir o PR |
| PR-6 | 20 | mecânico | `npm run docs:generate` sem mudar a contagem de caminhos; nenhum `bearerAuth` no `openapi.json` | fecha ao abrir o PR |

Varredura do PR-5 (fora de teste, porque o critério 6 manda o cookie antigo de propósito):
`grep -rnE "auth_token|legacy-cookie|bearerHeader" server/src server/test --include=*.ts | grep -v __tests__`.
Hoje devolve `jwt.ts:66` e `authUtilityController.ts:23-24`; `legacyHeaders` (9 arquivos) não casa com o padrão. Depois
do PR-1 devolve também o tipo `SessionTransport` e o ajudante de teste; só fica vazia quando os itens 15 e 17 saem. O
script do relatório mora em `server/scripts/`, fora da varredura.

`integration/<nome>` não é preciso: cada PR deixa a `main` funcionando, porque o servidor aceita os dois caminhos até o PR-5.

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (login e acesso), mesmo com classe verde.

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| PR-1 | `dev/sessao-cookie-servidor` | conferir PRs abertos em `server/src/middleware/auth.ts` e `server/src/lib/jwt.ts` | nenhuma | 18 arquivos, ~620 linhas; passa de 15 pelo script N4, pela validação de `ALLOWED_ORIGIN` e pela linha do `Dockerfile`, de poucas linhas cada | nada muda na tela; o servidor passa a gravar o cookie e a recusar escrita por cookie vinda de outro endereço | `git revert`; a tela antiga segue pelo `Authorization` |
| PR-2 | `dev/sessao-cookie-tela-avulsos` | conferir `my-app/lib/services/**` | espera PR-1 no ar | 13 arquivos, ~350 linhas | downloads e envios usam o cookie | `git revert`; voltam ao cabeçalho |
| PR-3 | `dev/sessao-cookie-tela-nucleo` | conferir `AuthContext.tsx`, `login.tsx`, `pages/dashboard/index.tsx` | espera PR-2; `API_INTERNAL_BASE_URL` no ambiente antes do deploy | 18 arquivos, ~520 linhas; passa de 15 por 7 imports mortos de uma linha (T17) | o navegador não lê mais o token; DevOps define `API_INTERNAL_BASE_URL` | `git revert`; quem já teve o cookie antigo apagado entra de novo (o servidor ainda devolve o token no corpo) |
| PR-4 | retirado | — | — | — | — | — |
| PR-5 | `dev/sessao-cookie-fecho` | conferir `server/src/lib/jwt.ts` | espera PR-3; em cada instância de produção, 30 dias corridos sem nenhuma linha `bearer` ou `legacy-cookie`, contados da última linha antiga, e nunca antes de 30 dias do deploy do PR-3, com a saída de `legacy-transport-report.mjs` colada no PR; sem instância de produção, o DevOps declara isso no PR | 16 arquivos, ~380 linhas; passa de 15 por um: tirar o transporte quebra no mesmo commit os 5 testes que o usam | cabeçalho e cookie antigo deixam de valer; scripts usam cookie | `git revert` devolve os dois caminhos; nenhuma sessão nova depende deles |
| PR-6 | `dev/sessao-cookie-openapi` | qualquer PR que toque anotação `@openapi` | espera PR-5 | 84 arquivos de anotação + gerado; mecânico, uma substituição | a documentação mostra o esquema certo | `git revert` |

## Forks (decididos)

| Fork | Pergunta | Opções | Recomendada | Fonte | Status |
|---|---|---|---|---|---|
| **F-SS-1** | Qual a forma da proteção contra pedido forjado (CSRF)? | (a) só `SameSite=Strict`; (b) token duplo: cookie legível + cabeçalho igual; (c) `SameSite=Strict` + conferência do `Origin` no servidor + prefixo `__Host-` | **(c)**. (a) é a proteção que o cookie de hoje já tem (`login.tsx:60`) e não cobre subdomínio vizinho, que é "mesmo site" (`docker-compose.base.yml:21`; domínio comum `assumido`). (b) custa um segundo cookie, legível por script (não é a sessão), o cabeçalho posto num lugar só (`apiFetch`), a conferência no servidor em toda escrita e o mesmo valor repetido por scripts e testes; só cobre o subdomínio vizinho se o valor for assinado e preso à sessão. (c) custa a conferência no servidor e o `Origin` posto à mão por scripts e testes; depende de o navegador mandar `Origin` em toda escrita (`assumido`, conferido no runbook do PR-1). | `D-2026-10-22-FIX-AUTH-CHAT-DASHBOARD` linha 27 lista as três | **RATIFICADO (c)** — dono, chat, 22/12/2026 |
| **F-SS-2** | Depois da troca, o servidor ainda aceita a sessão pelo cabeçalho `Authorization`? | (a) não: só cookie; scripts e testes usam cookie + `Origin`; (b) sim, para cliente que não é navegador, com login que devolve token só a pedido | **(a)**. Hoje nenhum consumidor externo usa a sessão de usuário (N7, N8). Integração futura pede chave própria por integração, com revogação própria: é nó novo. | inventário N1–N8 deste BRIEF | **RATIFICADO (a)** — dono, chat, 22/12/2026 |

Resposta do dono (chat, 22/12/2026, 3º questionário), literal: "Aceitar as duas (Recomendado)" — "Cookie restrito ao
nosso site, e o servidor confere de onde veio o pedido. Depois da troca, só o cookie vale. Integração futura ganha chave
própria, que dá para cancelar sozinha." O BRIEF já estava escrito para (c) e (a); nenhum item mudou por causa da
resposta. A chave própria por integração fica fora de escopo (`L-20261222-144052-7401`).

## Destino do dado que já existe e como reverter

- **Sessões abertas:** ninguém é deslogado nos PRs 1 a 3. O token antigo vale até o prazo (24 h ou 30 dias) e é adotado.
- **PR-5:** sai depois de 30 dias seguidos sem linha antiga. Todo token antigo que apareceu antes disso já venceu
  (prazo máximo de 30 dias) ou já foi adotado. Quem nunca voltou também teve o token vencido.
- **Reverter:** cada PR volta com `git revert`. Não há migration. O único efeito que o revert não desfaz é o cookie antigo
  já apagado no navegador (PR-3): a pessoa entra de novo.

## Pendente de validação externa

- Nenhuma regra fiscal, contábil ou legal neste BRIEF.

## Insumos ausentes

- **Se existe instância em produção ou canário no ar.** O repositório só versiona a de exemplo. Muda a condição do PR-5.
- **Se o domínio dos clientes será comum** (`cliente.luminaris…`). Assumido que sim; foi o motivo da opção (c) no F-SS-1.
- **Comportamento do `Origin` por navegador.** Assumido que Chrome, Firefox e Safari atuais mandam `Origin` em todo
  `POST`, `PUT`, `PATCH` e `DELETE`, inclusive no mesmo endereço. O runbook de tela do PR-1 confere nos três.

## Achados fora de escopo

- `L-20261222-125055-1338` (defeito, `inferido`): o SSR do painel chama a API com base relativa na imagem de release
  (`release.yml:95`, `api-client.ts:41`). O item 12 resolve; a lacuna fica na caixa porque o defeito existe antes do
  `executa`.
- `L-20261222-125057-2c15` (defeito, `inferido`): o compose de deploy não repassa nenhum keyring de segredo ao servidor.
- `L-20261222-132738-c152` (aberta pela revisão): `ALLOWED_ORIGIN` sem validação. Entrou no escopo: item 4.

## Fora de escopo

- Segundo fator no login (BRIEF próprio, em outro PR).
- Renovação automática da sessão antes de vencer.
- "Esqueci a senha" e qualquer envio de e-mail.
- Chave própria por integração, com cancelamento individual (resposta do dono ao F-SS-2). Pede nó e PRE-ADR:
  `L-20261222-144052-7401`.
- Lista de sessões abertas por aparelho, com encerramento individual.
- Mudança de layout ou de texto nas telas de login e perfil.

## Dependências de merge

- PR-1 · antes · do PR-2 e do PR-3: a tela chamaria com cookie que o servidor ainda não grava.
- PR-2 · antes · do PR-3: sem o cookie legível, os pontos avulsos ficariam sem sessão no ambiente de desenvolvimento.
- `API_INTERNAL_BASE_URL` no ambiente · junto · com o deploy do PR-3: sem ela o painel não renderiza no servidor.
- PR-5 · logo depois · de 30 dias corridos sem nenhuma linha `bearer` ou `legacy-cookie`, contados da última linha antiga, e nunca antes de 30 dias do deploy do PR-3:
  antes disso desloga quem ainda tem token antigo.
- BRIEF do segundo fator · depois · do PR-3 deste: ele emite a sessão pelo cookie e usa a guarda de origem.

## Write-set

- **PR-1:** `server/src/lib/sessionCookie.ts`, `server/src/lib/jwt.ts`, `server/src/middleware/originGuard.ts`,
  `server/src/middleware/auth.ts`, `server/src/controllers/authController.ts`,
  `server/src/controllers/authUtilityController.ts`, `server/src/controllers/userController.ts`,
  `server/src/lib/accessLog.ts`, `server/src/middleware/accessLog.ts`, `server/src/lib/requestContext.ts`,
  `server/scripts/legacy-transport-report.mjs`, `server/scripts/verify-kpis.js`, `server/Dockerfile`,
  `server/src/config/env.ts`, `server/src/app.ts`, `server/test/helpers/auth.ts`, `server/src/middleware/__tests__/**`,
  `server/src/features/users/__tests__/**`.
- **PR-2:** `my-app/lib/api/session-fetch.ts`, `my-app/lib/services/{crm,dataExchange,document,nfe,accounting}.service.ts`,
  `my-app/lib/services/multipart.ts`, `my-app/features/dashboard/category-views/kanban/hooks/useRelationLookups.ts`,
  `my-app/features/dev/seed/utils/ApiClient.ts`, testes ao lado.
- **PR-3:** `my-app/lib/api/api-client.ts`, `my-app/lib/api/renewedSession.ts`, `my-app/lib/context/AuthContext.tsx`,
  `my-app/pages/users/**`, `my-app/pages/dashboard/{index,setup}.tsx`, `my-app/features/interview/setup/**`,
  `my-app/lib/services/{dynamic-table,user}.service.ts`, `my-app/__tests__/security/**`, `my-app/scripts/verify-crud.ts`,
  `deploy/base/docker-compose.base.yml`.
- **PR-4:** retirado.
- **PR-5:** `server/src/lib/jwt.ts`, `server/src/lib/sessionCookie.ts` (tipo `SessionTransport`),
  `server/src/middleware/auth.ts`, `server/src/controllers/{auth,user,authUtility}Controller.ts`,
  `server/src/features/users/dtos/UserDto.ts`, `server/src/routes/docs.ts`, `server/src/routes/docs/auth.paths.ts`,
  `server/test/helpers/auth.ts` (`bearerHeader`), `server/src/middleware/__tests__/auth.test.ts`,
  `server/src/controllers/__tests__/auth.endpoints.integration.test.ts`,
  `server/src/features/users/__tests__/{fixAuthContaLote4,fixAuthPrazoSessao,fixAuthSessoesTroca}.integration.test.ts`,
  `my-app/lib/context/AuthContext.tsx`.
- **PR-6:** `server/src/routes/docs/**`, `server/src/controllers/**` (só anotação), `server/public/openapi.json`.
- **Registros (PAR-001):** `server/public/openapi.json`. Nenhum toque em `factory.ts` nem em `schema.prisma`.

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-FIX-AUTH-CONTA-19-brief.md` (item 19 do FIX-AUTH-CONTA), PRs 1, 2, 3, 5 e 6 (o PR-4 foi
> retirado), com F-SS-1 = (c) e F-SS-2 = (a), já respondidos em 22/12; revisão independente em todos; o PR-5 só depois
> de 30 dias seguidos sem uso do caminho antigo, e nunca antes de 30 dias do deploy do PR-3.
