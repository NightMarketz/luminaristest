# BRIEF — recuperar senha, com a porta de e-mail

> **Verdade:** quem esquece a senha hoje não volta sozinho. O botão da tela de login só mostra um aviso
> (`my-app/pages/users/login.tsx:130-136`, verificado) e o servidor não envia e-mail (`PRE-ADR-ENTREGA` E1, verificado).
> **Risco:** recuperação de senha mal fechada é a porta dos fundos do login. Os três pontos que mais pesam: o link não
> pode revelar se a conta existe, não pode valer duas vezes e não pode desligar o segundo fator. A caixa da Luminaris é
> uma só para todas as instâncias: se o Google recusar por limite, ninguém recupera senha por e-mail por até 24 horas.

```
RESUMO PARA O DONO
O QUE MUDA:     "Esqueceu a senha?" passa a funcionar. A pessoa digita o usuário ou o e-mail, recebe um link que vale
                1 hora e escolhe a senha nova. O servidor ganha a porta única de e-mail, que depois serve a alertas,
                cobrança e avisos.
POR QUÊ:        1) hoje o botão só mostra um aviso; 2) sem e-mail o servidor não avisa ninguém de nada;
                3) Odoo e ERPNext têm; 4) é o primeiro incremento do PRE-ADR-ENTREGA, que você aprovou em 22/12.
VALE PARA:      dono e funcionário. Pedido e troca por link; aviso "sua senha foi trocada"; todas as sessões caem;
                telefone de recuperação de todo dono (cadastro e próximo login); liberação do dono pela equipe
                (vídeo, documento, 24 h), que entrega um link e nunca conhece a senha.
                Fica de fora: caixa de e-mail do cliente, cobrança, alertas, SMS, WhatsApp, confirmar o e-mail do
                cadastro, reconhecimento facial.
COMO FICA:      antes: esqueceu a senha -> pede a alguém da Luminaris.
                depois: esqueceu -> link no e-mail -> senha nova -> entra (com o segundo fator, se estiver ligado).
                Sem acesso ao e-mail: o funcionário pede ao dono; o dono pede à equipe e espera 24 horas.
CUSTO E RISCO:  12 PRs pequenos, todos com revisão independente (login). 4 tabelas novas, nenhuma biblioteca nova.
                Antes do primeiro uso você providencia a conta paga do Google, o DNS e a chave (PRE-ADR §3.9).
                O que pode dar errado: e-mail cadastrado errado (nunca foi confirmado) não recebe o link; a saída é a
                liberação pela equipe.
JÁ DECIDIDO:    F-EN-1 (a) caixa da Luminaris no Google; F-EN-2 (a) dono volta pela liberação da equipe;
                F-EN-5 (a) reenvio por tarefa interna; telefone: "Pedir a todo dono (Recomendado)".
                F-RS-1 (a) a equipe gera o link do funcionário quando o dono pede, até existir a tela.
VOCÊ DECIDE:    nada.
```

## Contexto

Nós: [[RECUPERAR-SENHA]] e a primeira fatia de [[EMAIL-CONECTORES]] (porta, registro de envio e remetente `PLATFORM`).
Desenho: [`PRE-ADR-ENTREGA`](../adr/PRE-ADR-ENTREGA.md) §3.1 a §3.4, §3.6, §3.6.1, §3.8, §3.9 e §11 (incrementos 1 e 1b).
Graus: **V** = li o arquivo nesta sessão · **I** = inferido do que li · **A** = assumido, não lido.

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó `RECUPERAR-SENHA` (`docs/plano/nos/RECUPERAR-SENHA.md`) e o incremento 1 do nó
  `EMAIL-CONECTORES` (`PRE-ADR-ENTREGA.md:526-527`).
- **Autorização:** dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)"
  (`D-2026-12-22-LIDER-DE-MERCADO`, linha "Entrega | PRE-ADR novo") e as respostas a F-EN-1..5 e ao telefone
  ([[D-2026-12-22-ENTREGA-FORKS]]). O campo `autorizacao` dos dois nós diz: cobre a nota e o BRIEF. **Não é `executa`.**
  Cobre exatamente este documento (passo 1 do formulário: sem divergência).
- **Insumos lidos:** os arquivos da tabela abaixo; o BRIEF do segundo fator (`origin/dev/brief-segundo-fator`,
  `docs/accounting/BE-INCR-SEGUNDO-FATOR-LOGIN-brief.md`, escolha 18, PR-1b, PR-3 e PR-8); o BRIEF do cookie
  (`origin/dev/brief-sessao-segura`, `docs/accounting/BE-INCR-FIX-AUTH-CONTA-19-brief.md`, item 4).
- **Base:** o PRE-ADR já está na `main` (#1754).
- **Vizinhos:** [[USUARIOS-DO-TENANT]] (funcionários; UT-2.1 e UT-2.2 ainda fora da `main`), [[FIX-AUTH-CONTA]]
  (sessão), `SEGUNDO-FATOR-LOGIN` (PR #1746, nome proposto, sem nó).

### O que existe hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | Rotas de login: só `register`, `login`, `me`, `logout`. Limites em memória, por minuto | `server/src/routes/auth.ts:8-30` | V |
| H2 | O login aceita usuário **ou** e-mail no mesmo campo | `UserService.ts:115-117`; `UserDto.ts:95-106` | V |
| H3 | Trocar a senha sobe o `tokenVersion` na mesma escrita: todas as sessões caem | `UserService.ts:289-297` | V |
| H4 | Regra de senha (6+, maiúscula, minúscula e número) escrita duas vezes | `UserDto.ts:27-33,64-69` | V |
| H5 | **Só a própria pessoa ou o papel `ADMIN` altera um usuário.** O dono do salão não troca a senha do funcionário | `UserPolicy.ts:54-58`; `tenantMemberGate.ts:45-54` | V |
| H6 | `req.ip` é o endereço do cliente atrás de um proxy (`trust proxy = 1`) | `server/src/app.ts:30-32` | V |
| H7 | O endereço da tela está em `allowedOrigin()` (`ALLOWED_ORIGIN`) | `server/src/config/env.ts:178` | V |
| H8 | Agendadores internos ligados na subida; molde com trava de processo e alerta | `server.ts:59-67`; `ProposalExpiryScheduler.ts:1-60` | V |
| H9 | Alerta da equipe por webhook, com fontes e eventos em lista fechada | `server/src/lib/alertWebhook.ts:55-88,115,144` | V |
| H10 | A tela trata só login e cadastro como páginas sem sessão | `my-app/pages/_app.tsx:35` | V |
| H11 | O cadastro público usa `CreateUserSchema`; 3 arquivos de teste chamam a rota | `authController.ts:13-27`; busca por `auth/register` | V |
| H12 | Funcionário é `User` com `TenantMembership`; o servidor marca `req.tenantAccess` | `schema.prisma:4322-4336`; `tenantMemberGate.ts:15-22` | V |
| H13 | Login e cadastro **revelam** se a conta existe (tempo do `bcrypt`; 409 `EMAIL_EXISTS`) | `UserService.ts:56-63,115-121` | V |
| H14 | Envio pelo Gmail: `POST https://gmail.googleapis.com/gmail/v1/users/{userId}/messages/send`; o escopo `gmail.send` basta; a página não traz chave de idempotência | referência oficial, lida em 22/12 | V |
| H15 | Renovar o acesso: `https://oauth2.googleapis.com/token`; chave revogada ou vencida responde `invalid_grant` | guia oficial de OAuth, lido em 22/12 | V |
| H16 | Validar telefone: `normalizePhone` e `PHONE_RE` (10 ou 11 dígitos) | `AccountingContact.model.ts:136-139`; usados em `CompanySignerDto.ts:3,19` | V |

| H17 | O servidor nega por padrão: rota sem sessão só existe se estiver em `publicApiRoutes`. Hoje, em `/api/auth`, só `login` e `register` | `server/src/middleware/auth.ts:42-64` | V |
| H18 | Senha e e-mail de conta existente são gravados num ponto só, pelo perfil e pelo `ADMIN`; a troca da própria senha emite sessão nova | `UserService.ts:255-297`; `userController.ts:85-87`; busca por `user.update` fora de teste: `UserRepository.ts:169,262`, `grantPlatformAdminCli.ts:42`, `DynamicTableService.ts:501` | V |
| H19 | Rota montada sem documentação reprova no CI; a contagem mínima de rotas está congelada por decisão do dono (16/10) | `route-spec-wiring.test.ts:109`; `openapi-paths.test.ts:11` | V |

**O que isto corrige no PRE-ADR:** H5 derruba a reserva do funcionário escrita no §3.6 ("o dono redefine pela tela de
edição", grau I lá). A reserva certa está na escolha 12 e no PR-8. Lacuna `L-20261222-164637-2e82`.
H14 resolve o grau A do §3.4 (não há chave de idempotência no envio).

### Consulta ao Odoo (skill `consulta-odoo`, `odoo/odoo@6f8e8e4`, feita no PRE-ADR §3.6)

Validade, uso único e "o administrador gera o link para outro usuário, nunca para si" (`res_users.py:165-176`). Adoto o
terceiro ponto para o funcionário (escolha 12), pela regra de `D-2026-12-03-ODOO-REFERENCIA-DE-REGRA`.

## Escolhas tomadas (rotina)

1. **A porta é PR próprio, antes** (PR-1 e PR-2). Alertas, cobrança e o aviso do segundo fator dependem só dela.
2. **Dois modos de envio na porta.** `enqueue` grava o corpo pronto e tenta de novo (PRE-ADR §3.4). `sendNow` monta o
   corpo na memória, tenta uma vez e **nunca grava o corpo**. O link de senha usa `sendNow`: o banco guarda só o
   resumo do segredo (PRE-ADR §3.6, item 3), e um corpo na fila guardaria o segredo em claro. É acréscimo ao PRE-ADR.
3. **A intenção vem antes do efeito, na mesma transação.** A linha de `EmailMessage` nasce `QUEUED` junto com o dado que
   a motivou (o segredo do link, a senha trocada, o telefone trocado). Se o processo cair depois, o agendador acha a
   linha. Não há e-mail que dependa de memória de processo, salvo o corpo do link, tratado nos itens 6 e 9.
4. **Mesma resposta e mesmo tempo.** A rota do pedido responde 200 **antes** de procurar a conta. A busca, o segredo e
   o envio rodam depois da resposta. Queda entre a resposta e o envio: nada foi gravado, a pessoa pede de novo.
5. **Três contadores, no banco, contados antes de conferir** (tabela `AuthThrottle`, janela de hora cheia em UTC):
   por endereço de rede (10 por hora) e pelo texto digitado (3 por hora), antes da resposta; pela conta achada (3 por
   hora e 10 na soma das janelas das últimas 24 horas), depois dela. O teto do dia impede que uma conta só gaste os 30
   do item 6 (PRE-ADR §3.6, item 2, com o custo). O terceiro existe porque usuário e e-mail da mesma conta dariam 6. Guarda só resumo com chave
   (HMAC) do endereço e do texto. As linhas vivem 24 horas. A chave é derivada da `JWT_SECRET` com rótulo próprio
   (`server/src/lib/authDigest.ts`): nenhuma variável de ambiente nova. Trocar a `JWT_SECRET` zera os contadores e
   mata os links abertos.
6. **Teto da instância:** 40 mensagens `PLATFORM` em 24 horas móveis (PRE-ADR §3.8). Destas, o link de senha usa no
   máximo 30; os avisos de segurança usam as 40. Sem a reserva, quatro endereços de rede esgotariam o teto só com
   pedidos de link e nenhum aviso sairia. A conta é feita no mesmo `UPDATE` que assume o envio.
7. **O segredo vai no fragmento do link** (`<ALLOWED_ORIGIN>/users/reset-password#t=<segredo>`). O fragmento não chega
   ao servidor nem ao registro de acesso. **Abrir a página não gasta o link:** só o `POST` com a senha nova gasta.
   Antivírus de e-mail que pré-abre o link não o consome.
8. **O link morre** no uso, quando outro é emitido para a conta, quando a conta abre uma sessão **e quando a senha ou
   o e-mail da conta muda, por qualquer caminho** (perfil, `ADMIN`, comando ou rota futura). O último caso não depende
   de quem grava lembrar de anular: na emissão, o link guarda a **marca da conta** (HMAC da senha gravada mais o
   e-mail) e o `confirm` só aceita se a conta ainda tiver a mesma marca. Vale para as três origens. Trocar nome, papel
   ou idioma e sair da sessão não mudam a marca. O Odoo faz igual com a data do último login, que assina dentro do
   link (`res_partner.py:182-192`); aqui a marca cobre o caso que ele deixa aberto, o de quem já está logado.
9. **Vale para todo `User`**, de qualquer papel. Funcionário com vínculo `REVOKED` não recebe e-mail (não entra de
   qualquer forma; I: `PRE-ADR-USUARIOS-DO-TENANT.md:118`).
10. **Idioma do e-mail:** `User.locale`. Texto simples e HTML sem imagem nem link além do de troca.
11. **Finalidades novas na porta, além do PRE-ADR:** `PASSWORD_RELEASE_NOTICE` (a equipe abriu um pedido) e
    `RECOVERY_PHONE_NOTICE` (telefone cadastrado ou trocado). As duas só por `PLATFORM`.
12. **Funcionário sem acesso ao e-mail:** o dono gera o link dele (regra do Odoo), no PR-8, que espera a rota de
    funcionários da UT-2.2. Até lá, a equipe gera, a pedido do dono (F-RS-1 a, item 44).
13. **Pedido de liberação da senha em tabela irmã** (`PasswordReleaseRequest`), não em coluna nova do pedido do segundo
    fator: aquele BRIEF não é meu para editar e a migration fica aditiva. Custo: dois modelos parecidos. Lacuna
    `L-20261222-164638-7f32` propõe juntar, se o PR-8 de lá ainda não estiver codado.
14. **A liberação não é final no primeiro link.** O pedido fica `RELEASED` e a equipe pode emitir até 3 links em 168
    horas. O operador entrega o link numa segunda chamada; se a pessoa perder a hora, não se refaz o vídeo.
15. **Na liberação, o e-mail de aviso sai antes de o pedido existir.** Se o envio falhar, o operador avisa por outra
    caixa e declara `--avisei-email`. Motivo: a liberação é a saída de quem não recupera por e-mail, também quando a
    caixa da Luminaris está no teto. É a mesma regra do aviso do segundo fator (PRE-ADR §3.7).
16. **Quem entra com a senha cancela o pedido de liberação aberto.** Quem troca a senha pelo link de e-mail também.
    Senha ou e-mail trocados por outro caminho também cancelam: o pedido guarda a mesma marca da escolha 8.
17. **Telefone:** obrigatório para a conta dona de dados. Leitura da sessão que escreveu o PRE-ADR ("Opcional" era
    outra opção), gravada em `D-2026-12-22-ENTREGA-FORKS.md:45`. A tela depois do login não tem "agora não". Se a
    consulta ao servidor falhar, a tela **não** prende a pessoa: o pedido volta no próximo carregamento.
18. **Todo registro de telefone pede a senha atual**, inclusive o primeiro. Sessão roubada não cadastra número.
19. **Trilha:** `AuditService.append` na mesma transação, no escopo da escolha 12 do BRIEF do segundo fator (`unitId`
    `'conta-seguranca'`, dono dos dados da conta afetada). Quem chegar primeiro à `main` cria o ajudante. Pedido para
    conta que não existe e limite estourado vão ao log, não à trilha.
20. **Conta sem e-mail válido** (formato inválido no envio): nenhum envio, mesma resposta, linha de log sem o endereço.
    E-mail que volta (devolução) chega à caixa da Luminaris e é lido por uma pessoa (PRE-ADR §3.9, item 5).

## Checklist numerado (um commit por item, id no título)

### PR-0 — contrato (só DTO e inventário)

1. **DTOs da porta** em `server/src/features/email/dtos/EmailDto.ts`: `SendEmailRequest`, `SendEmailResult` e a tabela
   `EMAIL_PURPOSE_SENDER` (contrato abaixo). Snapshot de shape.
2. **Teste de inventário** do par remetente × finalidade: toda finalidade tem um remetente; pedido com par errado é
   recusado pelo schema.
3. **DTOs de senha** em `server/src/features/users/dtos/PasswordResetDto.ts`. `PasswordSchema` sai de `UserDto.ts`
   como export único, usado nos três lugares (H4), sem mudar a regra. Snapshot de shape.

### PR-1 — porta de e-mail: registro, não enviar duas vezes, teto

4. **Model `EmailMessage`** e migration aditiva; repositório com interface e Factory. Sem soft-delete, sem FK ao `User`.
5. **`EmailDeliveryService.enqueue(scope, pedido, tx?)`:** insere `QUEUED`. Chave repetida: lê a linha que existe e
   devolve `DUPLICATE` com o `messageId` dela. `sender: 'TENANT'`: 400 `tenant_mailbox_not_connected` (a caixa do
   cliente é do incremento 3). Par errado: erro de programação.
6. **`reserveTransient(scope, pedido, tx)`:** insere `QUEUED` com `transient: true` e sem corpo. **`sendNow(id,
   corpo)`:** assume e envia uma vez. Falha clara: `FAILED`. Sem resposta: `UNCERTAIN`. Nunca volta à fila.
7. **Assumir o envio:** um `UPDATE … SET status='SENDING', claimedAt=agora WHERE id=? AND status='QUEUED'` que também
   confere o teto da escolha 6 na mesma instrução. Zero linhas por teto: `FAILED` `platform_quota_instance` e alerta.
8. **Porta de transporte `MailTransport`** (`send(mensagem) → { ok, providerMessageId } | { erro, tipo }`) e
   `NullMailTransport`, que responde `platform_mail_not_configured`. É o padrão sem as variáveis de ambiente.
9. **`dispatchDue(agora)`** para o agendador: envia `QUEUED` não transitórias vencidas; recusa clara volta a `QUEUED`
   com espera de 1, 5, 30 e 120 minutos, 4 tentativas, depois `FAILED`; `SENDING` com mais de 10 minutos vira
   `UNCERTAIN`; transitória `QUEUED` com mais de 2 minutos vira `FAILED` `transient_lost`; corpo apagado ao terminar.
10. **Modelos de mensagem** em `server/src/features/email/templates/`, um arquivo por `templateKey`, pt e en; teste de
    paridade (mesmas chaves e variáveis nos dois idiomas). Entram os cinco de `PLATFORM`.

### PR-2 — remetente `PLATFORM`: Gmail, agendador, ambiente e alerta

11. **`GmailApiTransport`:** renova o acesso (H15), envia (H14) com `fetch` e prazo de 10 s. Sem biblioteca nova.
    Recusa por limite, lida na página "Resolve errors" da API do Gmail em 22/12 (H14 do BRIEF de `EMAIL-CONECTORES`):
    a caixa no teto responde **429** "User-rate limit exceeded (Mail sending)".
12. **Classificação da resposta:** 2xx → `SENT`; `invalid_grant` ou 401 → `platform_mail_credential`; 429 →
    `platform_quota_provider`; 403 `dailyLimitExceeded` é cota do **projeto** no Google, não da caixa → mesmo código, com
    o motivo próprio no alerta; falha antes de o pedido sair → recusa clara; prazo esgotado ou
    conexão caída depois de enviar → sem resposta; outro 4xx → `provider_rejected`.
13. **Ambiente:** `PLATFORM_MAIL_CLIENT_ID`, `PLATFORM_MAIL_CLIENT_SECRET`, `PLATFORM_MAIL_REFRESH_TOKEN`,
    `PLATFORM_MAIL_FROM`, `PLATFORM_MAIL_DAILY_CAP` (padrão 40) em `config/env.ts`, `.env.example` e no serviço
    `server` do compose. Faltou uma das quatro primeiras: o servidor sobe e usa o `NullMailTransport`.
14. **`EmailDeliveryScheduler`** (molde H8), ciclo de 60 s, ligado em `server.ts`. Roda o item 9.
15. **Alerta da equipe:** fonte `platform_mail` em `ALERT_SOURCES`; eventos para credencial, teto da instância, teto do
    provedor e não configurado. No máximo um alerta por tipo por hora, por processo.
16. **Registro:** eventos `mail.sent`, `mail.failed` e `mail.uncertain` em `logEvents.ts`, com `messageId`, finalidade
    e tipo de falha. Nunca destinatário, assunto ou corpo.

### PR-2b — dados da troca de senha: link, contadores e marca da conta

17. **Models `PasswordResetToken` e `AuthThrottle`** e migration aditiva; repositórios com interface e Factory.
    **`authDigest.ts`:** `digest(rotulo, texto)` (escolha 5) e `accountMark(senhaGravada, email)` (escolha 8).
18. **`AuthThrottleService.hit(chave, limite, agora)`:** uma instrução soma e devolve a contagem; passa se
    `contagem <= limite`. Purga diária apaga janelas com mais de 24 horas.
24. **Trilha e purga:** `password.reset_requested` e `password.reset_completed` na allowlist do `auditCanonical.ts`,
    com `userId` e `origin`. Link vencido há mais de 24 horas é apagado pela purga diária.

### PR-3 — pedir e confirmar a troca (servidor)

19. **`PasswordResetService.request(loginId, ip)`** devolve `{ done }`. Antes de responder: soma os dois primeiros
    contadores (escolha 5). Em `done`: acha a conta por usuário e depois por e-mail (H2); soma o contador da conta
    (hora e dia); numa transação anula os links abertos, grava o resumo do segredo novo e a marca da conta, reserva a
    mensagem (item 6) e grava `password.reset_requested`; fora dela, `sendNow`.
20. **`confirm(token, newPassword)`:** o resumo da senha nova é calculado antes de abrir a transação. Nela:
    a) `UPDATE … SET usedAt=agora WHERE tokenHash=? AND usedAt IS NULL AND supersededAt IS NULL AND expiresAt>agora`;
    b) lê a conta, refaz a marca e compara com a do link; c) grava a senha e sobe o `tokenVersion` (H3) com `UPDATE …
    WHERE id=? AND password=<a lida> AND email=<o lido>`; d) enfileira `PASSWORD_CHANGED_NOTICE` (chave
    `pwd-changed:<id do link>`) e grava `password.reset_completed`. Zero linhas em (a) ou (c), ou marca diferente em
    (b): desfaz tudo e responde 400 `password_reset_invalid`. Não abre sessão. Não toca em nada do segundo fator.
21. **O link morre ao abrir sessão:** no ponto em que a sessão é emitida (hoje `authController.ts:44-45`; com o segundo
    fator, depois do código), anula os links abertos da conta antes de responder. A sessão nova que o perfil emite ao
    trocar a própria senha (`userController.ts:85-87`) não precisa de gancho: a marca já mudou.
22. **Controller e rotas** em `routes/auth.ts`: `POST /api/auth/password-reset/request` e `…/confirm`. São públicas só
    porque entram em `publicApiRoutes` (`middleware/auth.ts`, H17), com estas duas linhas:
    `{ path: '/api/auth/password-reset/request', method: 'POST', match: 'exact' }` e
    `{ path: '/api/auth/password-reset/confirm', method: 'POST', match: 'exact' }`. Nunca `prefix`: debaixo do mesmo
    caminho nasce `…/release/cancel` (item 41), que exige sessão. O controller responde 200 e só então aguarda `done`, com `catch` que registra. Limite de rota em memória, como o
    login: 20 por minuto por endereço.
23. **Guarda de origem:** se `originGuard.ts` (BRIEF do cookie, item 4) já estiver na `main`, as duas rotas entram na
    lista de `login` e `register` (origem presente e diferente: 403). Se não, a dependência fica na ficha.
25. **OpenAPI:** as duas rotas em `routes/docs/auth.paths.ts` e `openapi.json` gerado. A contagem mínima não sobe (H19).

### PR-4 — telas públicas: pedir o link e escolher a senha

26. **`/users/forgot-password`:** um campo (usuário ou e-mail) e o botão. Depois de enviar, sempre o mesmo texto: "Se
    existir uma conta com esse usuário ou e-mail, enviamos um link. Ele vale 1 hora." e o caminho de quem não recebe.
27. **`/users/reset-password`:** lê o segredo do fragmento, tira-o da barra de endereço e pede a senha nova duas vezes,
    com a regra visível. Sem segredo ou com 400: "link inválido ou vencido" e o botão "pedir outro link". Sucesso:
    mensagem e botão para o login. A página manda `referrer` nenhum.
28. **Login:** o botão vira link para a página do item 26. A chave `forgotPasswordSoon` sai dos dois idiomas.
29. **Página sem sessão:** as duas entram na condição de `_app.tsx:35`.
30. **Estados e acesso:** enviando (botão desligado), erro de rede com "tentar de novo", validação no campo; 375 px sem
    rolagem horizontal; só teclado (foco inicial, Enter envia, erro em `role="alert"`); textos em pt e en.

### PR-5 — telefone de recuperação: rotas para quem já tem conta (servidor)

31. **Dado:** se `UserRecoveryContact` já está na `main` (PR-1b do BRIEF do segundo fator), este PR só usa o serviço.
    Se não está, este PR traz os itens 3a a 3c de lá, sem mudar nada, e aquele PR-1b sai de lá.
33. **`GET /api/auth/recovery-state`:** `{ phoneRequired, phoneLast4, passwordRelease }`. Funcionário: `false`,
    `null`, `null`. Abre ao funcionário no `MEMBER_GATE_TABLE` (só este `GET`, exato).
34. **Primeiro registro:** `POST /api/auth/recovery-phone/first { phone, currentPassword }`. Já tem número: 409
    `PHONE_ALREADY_SET`. Senha errada: 400 `CURRENT_PASSWORD_INVALID`, no limite de senha errada do BRIEF do segundo
    fator (escolha 15 b); se ele não estiver na `main`, 5 erros por hora por usuário, em memória.
35. **Aviso por e-mail** (`RECOVERY_PHONE_NOTICE`) no primeiro registro e na troca, enfileirado na mesma transação.
    A troca é a rota `POST /api/auth/recovery-phone` do BRIEF do segundo fator (item 11a); se ela ainda não existir,
    nasce aqui só com a senha atual, e o PR-3 de lá acrescenta o código. As rotas novas entram em
    `routes/docs/auth.paths.ts` (H19).

### PR-5b — telefone no cadastro e na tela

32. **Cadastro:** `RegisterSchema = CreateUserSchema.extend({ recoveryPhone })`, criado neste PR em `UserDto.ts`. O telefone é validado antes de criar a
    conta. Cria a conta e grava o telefone; se cair entre os dois, a conta nasce sem telefone e cai no item 34. Servidor
    e tela do cadastro mudam no mesmo PR: um sem o outro quebra o cadastro.
36. **Telas:** campo no cadastro (`signup.tsx`), com o texto "usado só para avisar você se alguém pedir a recuperação
    da conta"; página `/users/recovery-phone` para onde `withAuth` leva quem tem `phoneRequired`; carregando, erro com
    "tentar de novo", 375 px, teclado, pt e en. Build de produção (usa `withAuth`).

### PR-6 — pedido de liberação: dado, cancelamento e estado (servidor)

37. **Model `PasswordReleaseRequest`** e migration aditiva. Um pedido aberto por conta (`@@unique([userId, slot])`). O
    pedido guarda a marca da conta (escolha 8) na abertura.
41. **Cancelar por quem está na conta** — `POST /api/auth/password-reset/release/cancel { currentPassword }`. Sem
    pedido: 409 `PASSWORD_RELEASE_NOT_FOUND`. Age só sobre a própria conta. Rota com
    sessão: não entra em `publicApiRoutes`. Documentada em `routes/docs/auth.paths.ts` (H19).
42. **Fecho automático:** sessão emitida por senha cancela o pedido aberto (`via: 'LOGIN'`), no mesmo ponto do item 21.
    `confirm` com link `EMAIL` cancela (`via: 'RESET'`); com link `TEAM` fecha como `USED`. Na transação do `confirm`. Senha ou e-mail
    trocados pelo perfil ou por `ADMIN` também fecham: a marca do pedido deixa de bater, `recovery-state` passa a
    devolver `null` na hora, e o próximo `abrir` ou `efetivar` grava `CANCELLED` com `via: 'ACCOUNT_CHANGED'`.
43. **Estado e trilha:** `recovery-state` passa a preencher `passwordRelease: { requestedAt, availableAt }`; pedido vencido ou com
    a marca trocada devolve `null`. Os eventos
    `password.release_*` entram na allowlist, com operador, conferente, tipo do documento e conferências; sem
    telefone, e-mail, número de documento ou CNPJ. Entra junto `password.reset_link_issued` (`userId`, `via`: `TEAM` ou
    `OWNER`), que os itens 44 e 48 gravam: evento fora da lista lança erro (`auditCanonical.ts:503-506`) e derruba o link.

### PR-7 — tela: aviso do pedido de liberação

45. **Faixa** em toda página logada quando `passwordRelease` vem preenchido: "A equipe recebeu um pedido para trocar a
    senha desta conta. Vale a partir de <data e hora>. Não foi você? Cancele." O botão pede a senha e chama o item 41.
46. **Estados:** carregando, erro com "tentar de novo", pt e en, 375 px, teclado.

### PR-7b — o comando da equipe (só depois da faixa do PR-7)

38. **Abrir** — `npm run password:reset -- abrir --email <conta> --operador <quem> --conferente <quem> --documento
    <RG|CNH|PASSAPORTE|RNE|OUTRO> --video --cnpj-confere --avisei-telefone`. Só com `--email`: mostra e-mail e
    telefones e sai 0. Passos: fecha pedido vencido da conta; envia o aviso (`PASSWORD_RELEASE_NOTICE`, chave
    `pwd-release:<id do pedido>:aberto`); com `SENT`, ou com `--avisei-email`, grava o pedido `PENDING`
    (`availableAt = agora + 24 h`, `expiresAt = availableAt + 168 h`) e `password.release_requested`, numa transação.
    Saídas: 1 conta inexistente; 2 falta flag; 3 aviso não saiu e falta `--avisei-email`; 5 funcionário; 0 com pedido
    já aberto, sem escrever. Havendo número trocado nos últimos 30 dias, exige
    `--avisei-telefones-anteriores <quantos>`, igual ao `abrir` do segundo fator (item 46 de lá): a quantidade tem de
    bater com `RecoveryContactService.previousPhones` na hora de gravar; não bateu, sai 2 e mostra a lista nova.
39. **Emitir o link** — `… efetivar --pedido <id> --operador <quem>`: `UPDATE … SET status='RELEASED', linksIssued =
    linksIssued + 1 WHERE id=? AND status IN ('PENDING','RELEASED') AND availableAt<=agora AND expiresAt>agora AND
    linksIssued<3`, depois de conferir a marca do pedido (item 42; marca trocada: fecha o pedido, diz o motivo e sai 1). Uma linha: na mesma transação anula os links abertos, grava um link `origin: 'TEAM'` de 1 hora e
    `password.release_link_issued`; imprime o link uma vez. Zero linhas: diz o motivo (antes das 24 h: sai 4).
40. **Cancelar pela equipe** — `… cancelar --pedido <id> --operador <quem> --motivo <texto>`; `via: 'CLI'`.
44. **Funcionário, a pedido do dono (F-RS-1 a):** `… funcionario --email <conta> --operador <quem> --dono-pediu`: emite na hora um link
    `origin: 'TEAM'` para conta de funcionário com vínculo ativo; grava `password.reset_link_issued` (`via: 'TEAM'`, item 43) no escopo do dono.

### PR-8 — o dono gera o link do funcionário (depois da UT-2.2)

47. **Rota** no router de funcionários da UT-2.2: `POST …/members/:membershipId/password-reset-link
    { currentPassword }`. Confere a senha do dono, o vínculo ativo e que o vínculo é do próprio dono (de outro: 404).
    Devolve o link uma vez, `origin: 'OWNER'`, 1 hora. Funcionário chamando: 403.
48. **Trilha:** `password.reset_link_issued` com `via: 'OWNER'`, no escopo do dono.
49. **Tela:** botão "gerar link de senha" na lista da equipe, com o link em campo copiável e o aviso de 1 hora.

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** uma conta com e-mail válido, **quando** faz `POST /api/auth/password-reset/request` com o usuário dela,
   **então** responde 200 `{ success: true }`, existe um link aberto com validade de 3 600 s, só o resumo está no
   banco e o transporte falso recebeu uma mensagem `PASSWORD_RESET` com o link no corpo — *Verificação:*
   `passwordReset.acceptance.test.ts`.
2. **Dado** o link do critério 1, **quando** faz `…/confirm` com senha nova válida, **então** 200, a senha nova entra,
   a antiga não, o `tokenVersion` subiu 1, a resposta não traz sessão e uma mensagem `PASSWORD_CHANGED_NOTICE` está
   `QUEUED` — *Verificação:* `passwordReset.acceptance.test.ts`.
3. **Dado** uma sessão aberta em outro aparelho, **quando** a senha é trocada pelo link, **então** o próximo pedido
   daquela sessão responde 401 — *Verificação:* `passwordReset.acceptance.test.ts`.
4. **Dado** uma conta com segundo fator ligado, **quando** troca a senha pelo link, **então** o fator segue ligado e o
   login com a senha nova ainda pede o código — *Verificação:* `passwordReset.acceptance.test.ts` (entra quando o
   PR-4 do segundo fator estiver na `main`; antes, o teste afirma que nenhuma tabela `UserSecondFactor*` é escrita).
5. **Dado** conta que existe e conta que não existe, **quando** as duas pedem o link, **então** status, corpo e
   cabeçalhos são iguais byte a byte, salvo `Date` e contadores de limite — *Verificação:*
   `passwordReset.acceptance.test.ts`.
6. **Dado** o repositório de usuário com atraso de 300 ms (dublê), **quando** conta existente e inexistente pedem o
   link, **então** as duas respostas chegam em menos de 100 ms — *Verificação:* `passwordResetTempo.integration.test.ts`.
7. **Dado** um dono sem acesso ao e-mail e um pedido de liberação com 24 horas completas, **quando** a equipe roda
   `efetivar`, **então** sai um link de 1 hora, a senha no banco não mudou e, usado o link, o pedido fica `USED` —
   *Verificação:* `resetPasswordCli.integration.test.ts`.
8. **Dado** um cadastro novo com telefone `(11) 98888-7777`, **quando** conclui, **então** `recovery-state` traz
   `phoneRequired: false` e `phoneLast4: "7777"`, e nenhuma resposta, evento ou linha de log traz `11988887777` —
   *Verificação:* `recoveryPhoneCadastro.integration.test.ts`.
9. **Dado** uma conta dona de dados antiga, sem telefone, **quando** entra, **então** toda página com `withAuth` leva a
   `/users/recovery-phone` até o registro; depois dele, não leva mais — *Verificação:* `telefoneRecuperacao.test.tsx`.

**Bordas**

10. **Dado** um link já usado, **quando** chega outro `confirm` com ele, **então** 400 `password_reset_invalid` e a
    senha não muda — *Verificação:* `passwordReset.acceptance.test.ts`.
11. **Dado** dois `confirm` ao mesmo tempo com o mesmo link e senhas diferentes, **quando** os dois terminam, **então**
    um responde 200, o outro 400, e a senha gravada é a do 200 — *Verificação:* `passwordResetParalelo.integration.test.ts`.
12. **Dado** dois pedidos seguidos da mesma conta, **quando** usa o primeiro link, **então** 400; o segundo vale —
    *Verificação:* `passwordReset.acceptance.test.ts`.
13. **Dado** um link aberto, **quando** a página `/users/reset-password` é carregada 5 vezes sem enviar o formulário,
    **então** nenhuma chamada à API sai e o link continua válido — *Verificação:* `resetPassword.test.tsx`.
14. **Dado** um link aberto, **quando** a conta entra com a senha antiga, **então** o link passa a responder 400 —
    *Verificação:* `passwordReset.acceptance.test.ts`.
15. **Dado** link vencido (relógio injetado em 3 601 s), link inexistente e link com formato errado, **quando** chega o
    `confirm`, **então** os três respondem 400 com o mesmo código `password_reset_invalid`; nunca 401 —
    *Verificação:* `passwordReset.acceptance.test.ts`.
16. **Dado** 3 pedidos da mesma conta na mesma hora, **quando** chega o 4º (por usuário ou por e-mail), **então** 200
    igual e nenhuma mensagem nova; na hora seguinte, volta a enviar; **dado** 10 envios da conta em 24 horas (relógio
    injetado), o 11º não envia e outra conta da mesma instância ainda recebe — *Verificação:*
    `passwordResetLimites.integration.test.ts`.
17. **Dado** 10 pedidos do mesmo endereço de rede na hora, para contas diferentes, **quando** chega o 11º, **então**
    200 igual e nenhuma mensagem nova — *Verificação:* `passwordResetLimites.integration.test.ts`.
18. **Dado** 20 pedidos paralelos da mesma conta, **quando** terminam, **então** no máximo 3 mensagens existem —
    *Verificação:* `passwordResetParalelo.integration.test.ts`.
19. **Dado** a instância sem as variáveis `PLATFORM_MAIL_*`, **quando** alguém pede o link, **então** 200 igual, a
    mensagem fica `FAILED` com `platform_mail_not_configured` e o alerta da equipe é chamado uma vez —
    *Verificação:* `emailDelivery.integration.test.ts`.
20. **Dado** 30 mensagens `PASSWORD_RESET` assumidas em 24 horas, **quando** chega a 31ª, **então** fica `FAILED` com
    `platform_quota_instance`; uma `PASSWORD_CHANGED_NOTICE` ainda sai; a 41ª `PLATFORM` de qualquer tipo falha —
    *Verificação:* `emailDelivery.integration.test.ts`.
21. **Dado** o transporte respondendo recusa por limite do provedor, **quando** o link é pedido, **então** 200 igual,
    `FAILED` com `platform_quota_provider`, sem nova tentativa, e o alerta é chamado — *Verificação:*
    `gmailApiTransport.test.ts` e `emailDelivery.integration.test.ts`.
22. **Dado** a mesma `idempotencyKey` enviada duas vezes, em série e em paralelo, **quando** terminam, **então** o
    transporte recebeu uma mensagem e a segunda chamada devolveu `DUPLICATE` com o mesmo `messageId` —
    *Verificação:* `emailDelivery.integration.test.ts`.
23. **Dado** uma mensagem `SENDING` há 11 minutos, **quando** o agendador roda, **então** vira `UNCERTAIN`, o corpo é
    apagado e nada é reenviado — *Verificação:* `emailDelivery.integration.test.ts`.
24. **Dado** uma mensagem transitória `QUEUED` há 3 minutos (o processo caiu antes do envio), **quando** o agendador
    roda, **então** vira `FAILED` `transient_lost` e a coluna `body` nunca teve valor — *Verificação:*
    `emailDelivery.integration.test.ts`.
25. **Dado** uma conta com e-mail de formato inválido, **quando** pede o link, **então** 200 igual, nenhuma mensagem e
    uma linha de log sem o endereço — *Verificação:* `passwordReset.acceptance.test.ts`.
26. **Dado** um funcionário com vínculo ativo, **quando** pede o link, **então** recebe como o dono; com vínculo
    `REVOKED`, 200 igual e nenhuma mensagem — *Verificação:* `passwordReset.acceptance.test.ts`.
27. **Dado** um funcionário logado, **quando** chama `POST /api/auth/recovery-phone/first`, **então** 403
    `MEMBER_ROUTE_NOT_ENABLED`; `GET /api/auth/recovery-state` responde 200 com `phoneRequired: false` —
    *Verificação:* `tenantMemberGate.integration.test.ts` e o inventário do gate.
28. **Dado** um pedido de liberação com 23 h 59 min, **quando** roda `efetivar`, **então** sai 4 e nada é escrito; com
    3 links já emitidos, o 4º não sai; 168 h depois de liberado, não sai — *Verificação:*
    `resetPasswordCli.integration.test.ts`.
29. **Dado** um pedido de liberação aberto, **quando** a conta entra com a senha, **então** o pedido fica `CANCELLED`
    com `via: 'LOGIN'` e `efetivar` não emite link; **quando** cancela pela faixa com senha errada, **então** 400
    `CURRENT_PASSWORD_INVALID` e o pedido segue — *Verificação:* `resetPasswordCli.integration.test.ts` e
    `passwordRelease.integration.test.ts`.
30. **Dado** o envio do aviso falhando, **quando** roda `abrir` sem `--avisei-email`, **então** sai 3 e nenhum pedido
    existe; com a flag, o pedido abre — *Verificação:* `resetPasswordCli.integration.test.ts`.
31. **Dado** uma conta de funcionário, **quando** roda `abrir`, **então** sai 5 e nada é escrito; **dado** uma conta
    que trocou o telefone de A para X e de X para Y em dois dias, **quando** roda `abrir`, **então** a saída mostra Y,
    X e A, e com `--avisei-telefones-anteriores 1` sai 2 sem gravar; **dado** um pedido vencido (relógio injetado),
    **então** `recovery-state` devolve `passwordRelease: null` e o `abrir` seguinte o fecha como `EXPIRED` e abre outro
    — *Verificação:* `resetPasswordCli.integration.test.ts`.
32. **Dado** cadastro sem telefone ou com 9 dígitos, **quando** envia, **então** 400 e nenhuma conta é criada; primeiro
    registro com senha errada: 400 `CURRENT_PASSWORD_INVALID`, nunca 401 — *Verificação:*
    `recoveryPhoneCadastro.integration.test.ts` (cadastro) e `recoveryPhone.integration.test.ts` (primeiro registro).
33. **Dado** um dono com dois funcionários (PR-8), **quando** gera o link de um deles com a própria senha, **então**
    recebe o link uma vez e a trilha registra quem gerou; com o id de vínculo de outro dono, 404; funcionário
    chamando, 403 — *Verificação:* `passwordResetLinkDono.integration.test.ts`.
34. **Dado** um link aberto e o titular já logado, **quando** ele troca a senha pelo perfil, **então** o `confirm` com o
    link responde 400 `password_reset_invalid` e a senha que vale é a do perfil; o mesmo quando ele troca só o e-mail e
    quando um `ADMIN` troca a senha ou o e-mail da conta; o mesmo com link `TEAM`; **quando** ele só troca o nome ou sai
    da sessão, **então** o link segue valendo — *Verificação:* `passwordReset.acceptance.test.ts`.
35. **Dado** um pedido de liberação aberto e o titular já logado, **quando** ele troca a senha ou o e-mail pelo perfil,
    **então** `recovery-state` devolve `passwordRelease: null` e o pedido não emite link: o `efetivar` seguinte sai 1 e
    grava `CANCELLED` com `via: 'ACCOUNT_CHANGED'` — *Verificação:* `passwordRelease.integration.test.ts` e
    `resetPasswordCli.integration.test.ts`.
36. **Dado** um pedido HTTP sem cabeçalho de sessão, **quando** faz `POST` em `…/password-reset/request` e em
    `…/confirm`, **então** recebe 200 e 400, nunca 401; **quando** faz `GET` nas mesmas rotas ou `POST` em
    `…/password-reset/release/cancel`, **então** 401 — *Verificação:* `passwordReset.acceptance.test.ts` (as duas
    públicas) e `passwordRelease.integration.test.ts` (o cancelamento).
37. **Dado** um funcionário com vínculo ativo, **quando** a equipe roda `funcionario … --dono-pediu`, com a trilha real
    (sem dublê), **então** sai 1 link de 1 hora e 1 evento `password.reset_link_issued` no escopo do dono; sem
    `--dono-pediu`, nenhum link e nenhum evento — *Verificação:* `resetPasswordCli.integration.test.ts`.

**Tela e não funcional**

- [ ] As duas páginas públicas e `/users/recovery-phone` cabem em 375 px sem rolagem horizontal e são usáveis só com o
  teclado — *Verificação:* script Playwright com asserções (`scrollWidth <= 375`; fluxo por `Tab` e `Enter`).
- [ ] Toda chave de texto nova existe em `pt` e `en` — *Verificação:* teste de paridade de `common.json` e dos modelos.
- [ ] **Não funcional:** p95 da resposta de `POST /api/auth/password-reset/request` ≤ 500 ms, medido em 20 chamadas no
  servidor com o transporte atrasado em 5 s (o envio não segura a resposta; alvo de lista do destino §14) —
  *Verificação:* `passwordResetTempo.integration.test.ts`.
- [ ] **Não funcional:** um ciclo do agendador com 0 mensagens pendentes faz no máximo 3 leituras de banco, contadas
  por dublê do repositório — *Verificação:* `emailDeliveryScheduler.test.ts`.

### Bordas, por contrato

| Borda | Porta de e-mail | Pedir e confirmar | Telefone | Liberação pela equipe |
|---|---|---|---|---|
| Dado antigo | tabela nasce vazia | não há link antigo; `forgotPasswordSoon` sai | conta antiga sem linha: `phoneRequired: true` | não há pedido antigo |
| Repetição | `DUPLICATE`, sem envio | 2º pedido anula o 1º link; 2º `confirm`: 400 | 2º primeiro registro: 409 | `abrir` com pedido aberto: sai 0 sem escrever; `efetivar` repete até 3 |
| Concorrência | um `UPDATE` assume; quem não mudou a linha não envia; CLI e servidor disputam igual | `UPDATE` condicional: um vence; `confirm` contra troca pelo perfil: a senha só grava se ainda for a lida (item 20 c); resto de execução anterior (link aberto) é anulado na transação do novo | `set` de quem chegar depois: 409 | transições por `UPDATE` condicional; `@@unique` barra dois abertos |
| Uso errado | par inválido: erro de programação; `TENANT`: 400 | `loginId` vazio ou acima de 254: 400; `token` fora do formato: 400 `password_reset_invalid` | telefone inválido: 400 `PHONE_INVALID` | flag faltando: 2; pedido inexistente: 1 |
| Quem pode | só serviços internos; nenhuma rota | público, com os limites (`publicApiRoutes`, só `POST` exato) | a própria conta, dona de dados, com a senha | quem tem terminal no servidor; cancelar: a própria conta com a senha |
| Contagem | 4 tentativas por mensagem; 40 `PLATFORM` em 24 h móveis, 30 para link | 3 por texto e 10 por rede antes da resposta; 3 por conta na hora e 10 no dia, depois; hora cheia UTC | 5 senhas erradas por hora | 3 links por pedido; 24 h e 168 h do relógio do servidor |
| Limite que recusa | todos recusam | todos recusam em silêncio (200 igual) | recusa com 429 | todos recusam; nenhum só impresso |
| Efeito ao lado | `EmailMessage`; log `mail.*`; alerta | `PasswordResetToken`, `AuthThrottle`, `EmailMessage`, trilha, `User.password` e `tokenVersion` | `UserRecoveryContact`, `EmailMessage`, trilha | `PasswordReleaseRequest`, `PasswordResetToken`, `EmailMessage`, trilha |
| Formato gravado | chave com prefixo: `pwd:<id do link>`, `pwd-changed:<id do link>`, `pwd-release:<id do pedido>:aberto`, `phone:<userId>:<instante>` | resumo SHA-256 em hexadecimal; segredo de 32 bytes em base64url (43 caracteres) | só dígitos, 10 ou 11 | `checks` como texto separado por vírgula, igual ao do segundo fator |

### O que acontece se cair entre os passos

| Fluxo | Queda | Estado que fica | Quem retoma |
|---|---|---|---|
| Pedir o link | depois do 200, antes da transação | nada gravado | a pessoa pede de novo (conta para o limite) |
| Pedir o link | depois da transação, antes do envio | link aberto que ninguém conhece; mensagem transitória `QUEUED` | agendador marca `transient_lost` em 2 min; o link vence em 1 h ou é anulado no próximo pedido |
| Pedir o link | envio saiu, resposta não veio | `SENDING` | agendador marca `UNCERTAIN` em 10 min; sem reenvio; a pessoa pede outro |
| Confirmar | qualquer ponto | transação única: ou tudo (senha, versão, aviso enfileirado, trilha), ou nada | o agendador envia o aviso |
| Cadastro com telefone | conta criada, telefone não | conta sem telefone | a tela depois do login (item 34) |
| Abrir liberação | aviso saiu, pedido não | e-mail de alerta sem pedido (alarme falso, sem efeito) | o operador roda `abrir` de novo |
| Emitir link | qualquer ponto | transação única | o operador roda `efetivar` de novo (conta para os 3) |

O passo que pode recusar vem antes: limites antes do segredo; aviso antes do pedido de liberação; a transição
condicional antes da senha.

### Contratos (esboço)

```prisma
model EmailMessage { // PR-1; sem soft-delete; sem FK ao User (é registro, como a trilha)
  id                String    @id @default(cuid())
  userId            String    // dono dos dados da conta afetada
  sender            String    // TENANT | PLATFORM
  purpose           String
  idempotencyKey    String
  recipients        String    // JSON string[]
  templateKey       String
  locale            String
  status            String    // QUEUED | SENDING | SENT | FAILED | UNCERTAIN | CANCELLED
  transient         Boolean   @default(false) // corpo nunca gravado
  body              String?   // JSON { subject, text, html }; null se transient e depois de terminar
  attempts          Int       @default(0)
  nextAttemptAt     DateTime?
  claimedAt         DateTime?
  providerMessageId String?
  failureType       String?
  contactRefKind    String?
  contactRefId      String?
  requestedBy       String?   // userId, "SYSTEM" ou "CLI"
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
  @@unique([userId, idempotencyKey])
  @@index([status, nextAttemptAt])
  @@index([sender, claimedAt])
}
model PasswordResetToken { // PR-2b; sem soft-delete; apagado 24 h depois de vencer
  id               String    @id @default(cuid())
  userId           String
  user             User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash        String    @unique
  origin           String    // EMAIL | TEAM | OWNER
  accountMark      String    // HMAC da senha gravada + e-mail na emissão (escolha 8)
  releaseRequestId String?
  expiresAt        DateTime  // criação + 3 600 s
  usedAt           DateTime?
  supersededAt     DateTime?
  createdAt        DateTime  @default(now())
  @@index([userId])
}
model AuthThrottle { // PR-2b; apagado 24 h depois da janela
  key         String   // "pwd:ip:<hmac>" | "pwd:id:<hmac>" | "pwd:user:<userId>"
  windowStart DateTime // hora cheia, UTC
  count       Int
  @@id([key, windowStart])
}
model PasswordReleaseRequest { // PR-6; irmão de SecondFactorResetRequest
  id           String    @id @default(cuid())
  userId       String
  user         User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  slot         String    @default("open") // ao fechar: "closed:<id>"
  status       String    // PENDING | RELEASED | USED | CANCELLED | EXPIRED
  requestedBy  String
  verifiedBy   String
  documentType String    // só o tipo
  checks       String    // "video,documento_com_foto,cnpj_confere,aviso_email,aviso_telefone"
  availableAt  DateTime
  expiresAt    DateTime
  linksIssued  Int       @default(0)
  accountMark  String    // a mesma marca, na abertura
  closedAt     DateTime?
  closedBy     String?   // operador, "SESSION", "LOGIN", "RESET" ou "ACCOUNT_CHANGED"
  closeReason  String?
  createdAt    DateTime  @default(now())
  @@unique([userId, slot])
}
```

```ts
export const EMAIL_PURPOSE_SENDER = {
  PASSWORD_RESET: 'PLATFORM', PASSWORD_CHANGED_NOTICE: 'PLATFORM', SECOND_FACTOR_RESET_NOTICE: 'PLATFORM',
  PASSWORD_RELEASE_NOTICE: 'PLATFORM', RECOVERY_PHONE_NOTICE: 'PLATFORM',
  COLLECTION_STEP: 'TENANT', REPORT_SUBSCRIPTION: 'TENANT', DATA_ALERT: 'TENANT', MAILBOX_TEST: 'TENANT',
} as const;
const Purpose = z.enum(Object.keys(EMAIL_PURPOSE_SENDER) as [keyof typeof EMAIL_PURPOSE_SENDER, ...never[]]);
export const SendEmailRequest = z.object({
  sender: z.enum(['TENANT', 'PLATFORM']),
  purpose: Purpose,
  idempotencyKey: z.string().min(8).max(200),
  to: z.array(z.string().email()).min(1).max(20),
  templateKey: z.string().max(80),
  locale: z.enum(['pt', 'en']),
  vars: z.record(z.string(), z.union([z.string(), z.number()])),
  attachmentJobIds: z.array(z.string()).max(3).default([]),
  contactRef: z.object({ kind: z.string().max(40), id: z.string() }).strict().optional(),
}).strict().refine((d) => EMAIL_PURPOSE_SENDER[d.purpose] === d.sender, { message: 'sender × purpose' });
export const SendEmailResult = z.object({
  messageId: z.string(), status: z.enum(['QUEUED', 'SENT', 'FAILED', 'UNCERTAIN', 'DUPLICATE']),
}).strict();
// failureType: platform_mail_not_configured | platform_mail_credential | platform_quota_instance
//            | platform_quota_provider | provider_rejected | transient_lost | recipient_invalid

export const PasswordSchema = z.string().min(6).regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/); // a de hoje (H4)
export const PasswordResetRequestSchema = z.object({ loginId: z.string().trim().min(1).max(254) }).strict();
export const PasswordResetConfirmSchema = z.object({
  token: z.string().min(1).max(100), newPassword: PasswordSchema,
}).strict(); // token fora de /^[A-Za-z0-9_-]{43}$/ responde 400 password_reset_invalid, não erro de validação
export const PasswordResetOk = z.object({ success: z.literal(true) }).strict(); // resposta das duas rotas

const Phone = z.string().min(8).max(20).transform((v) => normalizePhone(v.trim())).refine((v) => PHONE_RE.test(v));
export const RegisterSchema = CreateUserSchema.extend({ recoveryPhone: Phone });
export const RecoveryPhoneFirstSchema = z.object({ phone: Phone, currentPassword: z.string().min(1) }).strict();
export const RecoveryState = z.object({
  phoneRequired: z.boolean(), phoneLast4: z.string().length(4).nullable(),
  passwordRelease: z.object({ requestedAt: z.string(), availableAt: z.string() }).strict().nullable(), // PR-6
}).strict();
export const PasswordReleaseCancelSchema = z.object({ currentPassword: z.string().min(1) }).strict();
export const OwnerResetLinkResponse = z.object({ link: z.string().url(), expiresAt: z.string() }).strict(); // PR-8

// Erros. Sem sessão: 400 password_reset_invalid | 400 de validação | 429 do limite de rota. Nunca 401.
// Com sessão (sempre 400): CURRENT_PASSWORD_INVALID | PHONE_INVALID · 409: PHONE_ALREADY_SET | PASSWORD_RELEASE_NOT_FOUND
// CLI password:reset — 0 feito ou nada a fazer · 1 não existe · 2 uso errado · 3 aviso não saiu · 4 antes das 24 h · 5 funcionário
```

### Testes-guarda que falhariam hoje

Nenhum existe. Em `server/src/features/email/__tests__/`: `emailDto.snapshot`, `emailPurposeInventory`,
`emailDelivery.integration` (19 a 24), `gmailApiTransport` (21), `emailTemplatesParity`. Em `server/src/jobs/__tests__/`:
`emailDeliveryScheduler` e `resetPasswordCli.integration` (7, 28 a 31, 35). Em `server/src/features/users/__tests__/`:
`authThrottle.integration`, `passwordResetToken.integration`,
`passwordReset.acceptance` (1 a 5, 10, 12, 14, 15, 25, 26, 34, 36), `passwordResetTempo.integration` (6),
`passwordResetParalelo.integration` (11, 18), `passwordResetLimites.integration` (16, 17),
`recoveryPhone.integration` e `recoveryPhoneCadastro.integration` (8, 32), `passwordRelease.integration` (29, 35, 36), `passwordResetLinkDono.integration` (33). Os testes do `tenantMemberGate`
ganham o critério 27. Em `my-app/__tests__/users/`: `forgotPassword`, `resetPassword` (13), `telefoneRecuperacao` (9),
`avisoLiberacaoSenha`.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| PR-0 | 1–3 | é só contrato; nada o importa | `npx jest src/features/email/__tests__/emailPurposeInventory.test.ts src/features/users/dtos --selectProjects unit`; invariantes: a regra de senha não mudou (snapshot do `UserDto` igual); nenhuma rota, model ou serviço novo | fecha ao abrir o PR |
| PR-1 | 4–10 | fila, idempotência e teto são a vida de uma mensagem | critérios 19, 20, 22 a 24; `npx jest src/features/email/__tests__/emailDelivery.integration.test.ts --runInBand`; invariantes: nenhum envio sem linha `SENDING` antes; `body` de transitória sempre nulo; `UNCERTAIN` nunca volta a `QUEUED`; nenhuma rota nova; nada fora de `features/email` chama o transporte | fecha ao abrir o PR |
| PR-2 | 11–16 | o adaptador e o agendador só se provam com a classificação de erro | critério 21; `npx jest src/features/email/__tests__/gmailApiTransport.test.ts src/jobs/__tests__/emailDeliveryScheduler.test.ts --selectProjects unit`; invariantes: nenhum teste fala com o Google (transporte HTTP por dublê); sem as variáveis o servidor sobe; segredo, destinatário e corpo fora do log e do alerta; `server/package.json` sem dependência nova | fecha ao abrir o PR |
| PR-2b | 17, 18, 24 | link, contador e marca são dados sem rota: provam-se no banco | `npx jest src/features/users/__tests__/authThrottle.integration.test.ts src/features/users/__tests__/passwordResetToken.integration.test.ts --runInBand`; invariantes: 20 `hit` em paralelo com limite 3 deixam passar 3; o segredo em claro não está em tabela nenhuma; a marca muda com a senha ou o e-mail e não muda com nome, papel, idioma ou `tokenVersion`; nenhuma rota nova | fecha ao abrir o PR |
| PR-3 | 19–23, 25 | pedir, limitar e confirmar decidem quem troca a senha | critérios 1 a 6, 10 a 12, 14 a 18, 25, 26, 34 e 36; `npx jest src/features/users/__tests__/passwordReset --runInBand`; invariantes: `publicApiRoutes` ganha exatamente duas linhas, `POST` e `exact`; a rota do pedido responde antes de ler `User`; todo contador soma antes de conferir; `confirm` compara a marca, não abre sessão nem escreve em tabela do segundo fator; nenhum caminho responde 401 | fecha ao abrir o PR |
| PR-4 | 26–30 | as telas consomem o PR-3 | critério 13; `npx vitest run __tests__/users/forgotPassword.test.tsx __tests__/users/resetPassword.test.tsx`; paridade pt/en; o texto depois do envio é um só; carregar a página não chama a API | fecha ao abrir o PR |
| PR-5 | 31, 33–35 | o telefone de quem já tem conta tem rotas próprias | critério 27 e o primeiro registro do 32; `npx jest src/features/users/__tests__/recoveryPhone.integration.test.ts src/middleware/__tests__/tenantMemberGate.integration.test.ts --runInBand`; invariantes: o número inteiro nunca sai em resposta, evento ou log; as rotas exigem sessão; funcionário só alcança o `GET` | fecha ao abrir o PR |
| PR-5b | 32, 36 | o cadastro só muda com servidor e tela juntos | critérios 8, 9 e 32; `npx jest src/features/users/__tests__/recoveryPhoneCadastro.integration.test.ts --runInBand`, `npx vitest run __tests__/users/telefoneRecuperacao.test.tsx` e build de produção; invariantes: funcionário nunca é levado à página; falha da consulta não prende a pessoa | fecha ao abrir o PR |
| PR-6 | 37, 41–43 | cancelar, fechar e mostrar são a vida do pedido para quem está na conta | critérios 29, 35 e 36, pela parte da rota; `npx jest src/features/users/__tests__/passwordRelease.integration.test.ts --runInBand`; invariantes: o pedido não guarda documento, CNPJ, telefone nem imagem; `…/release/cancel` exige sessão e só alcança a própria conta; nada em produção cria pedido ainda | fecha ao abrir o PR |
| PR-7 | 45–46 | a faixa só existe com o estado do PR-6 | `npx vitest run __tests__/users/avisoLiberacaoSenha.test.tsx`; paridade pt/en; sem pedido, a faixa não aparece | fecha ao abrir o PR |
| PR-7b | 38–40, 44 | abrir, esperar e emitir são o comando da equipe | critérios 7, 28 a 31, 35 e 37; `npx jest src/jobs/__tests__/resetPasswordCli.integration.test.ts --runInBand`; invariantes: nenhum link antes de `availableAt`; a equipe nunca grava nem lê senha; o aviso sai antes de o pedido existir; o link do funcionário (item 44) nunca imprime sem `--dono-pediu` | fecha ao abrir o PR |
| PR-8 | 47–49 | o link do funcionário depende do vínculo e da tela da equipe | critério 33; `npx jest src/features/users/__tests__/passwordResetLinkDono.integration.test.ts --runInBand`; invariantes: o id de usuário nunca vem do cliente; vínculo de outro dono responde 404; o dono não gera link para si | fecha ao abrir o PR |

Nenhuma peça sozinha quebra a `main`: até o PR-4 não há tela que chame as rotas, e sem as variáveis de ambiente o
envio falha fechado com alerta. Por isso **não há `integration/<nome>`**. O PR-4 só entra com o PR-2 na `main` e a
conta do Google provisionada: sem isso a tela prometeria um e-mail que não sai.

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (login e acesso; PR-1, PR-2b, PR-5 no caso
B e PR-6 trazem migration).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| PR-0 | `dev/recuperar-senha-contrato` | conferir `UserDto.ts` | nenhuma | 7 arquivos, ~260 linhas | nada muda para quem usa | `git revert`; nada importa os arquivos novos |
| PR-1 | `dev/email-porta` | conferir `schema.prisma`, `factory.ts` | PR-0 | 15 arquivos, ~780 linhas | nada muda para quem usa; a porta existe, sem remetente real | `git revert`; migration aditiva: a tabela fica vazia |
| PR-2 | `dev/email-platform-gmail` | conferir `server.ts`, `config/env.ts`, `alertWebhook.ts`, `logEvents.ts`, `factory.ts`, compose | PR-1 | 11 arquivos, ~620 linhas | DevOps põe as `PLATFORM_MAIL_*` em cada instância (PRE-ADR §3.9) | `git revert`; mensagens `QUEUED` ficam paradas e sem efeito |
| PR-2b | `dev/recuperar-senha-dados` | conferir `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `PurgeDeletedRecords.ts` | PR-0 | 13 arquivos, ~480 linhas | nada muda para quem usa | `git revert`; migration aditiva: as duas tabelas ficam vazias |
| PR-3 | `dev/recuperar-senha-servidor` | conferir `middleware/auth.ts` (também no PR-4 do segundo fator, #1746), `routes/auth.ts`, `authController.ts`, `factory.ts`, `originGuard.ts` | PR-1 e PR-2b | 14 arquivos, ~760 linhas (`openapi.json` gerado não conta) | as rotas existem, sem tela | `git revert`; links abertos deixam de valer |
| PR-4 | `dev/recuperar-senha-tela` | conferir `login.tsx`, `_app.tsx`, `common.json` | PR-3; PR-2 na `main`; conta do Google provisionada | 10 arquivos, ~520 linhas | "Esqueceu a senha?" funciona | `git revert`; o botão volta ao aviso (a chave `forgotPasswordSoon` volta junto) |
| PR-5 | `dev/telefone-recuperacao-rotas` | conferir `tenantMemberGate.ts`, `routes/auth.ts`, `factory.ts`; `schema.prisma`, `auditCanonical.ts` e `PurgeDeletedRecords.ts` no caso B | PR-1; PR-1b do segundo fator (caso A) ou nenhuma (caso B) | caso A: 8 arquivos, ~380 linhas; caso B: 15, ~790 | as rotas existem, sem tela | `git revert`; os números gravados ficam |
| PR-5b | `dev/telefone-recuperacao-todo-dono` | conferir `authController.ts`, `signup.tsx`, `withAuth.tsx`, `common.json` | PR-5 | 15 arquivos, ~530 linhas | todo dono informa o telefone no cadastro ou no próximo login | `git revert`; os números gravados ficam e ninguém mais é perguntado |
| PR-6 | `dev/recuperar-senha-pedido-liberacao` | conferir `schema.prisma`, `authController.ts`, `routes/auth.ts`, `auditCanonical.ts`, `factory.ts` | PR-3 e PR-5 | 13 arquivos, ~620 linhas | nada muda para quem usa: ainda não há como abrir pedido | `git revert`; migration aditiva: a tabela fica vazia |
| PR-7 | `dev/recuperar-senha-aviso-liberacao` | conferir o layout logado, `common.json` | PR-6 | 6 arquivos, ~220 linhas | nada muda até o PR-7b | `git revert`; o cancelamento segue pela rota e pelo login |
| PR-7b | `dev/recuperar-senha-comando-equipe` | conferir `server/package.json` | PR-7; roteiro humano de vídeo e documento (o mesmo do segundo fator) | 5 arquivos, ~480 linhas | a equipe ganha o comando `password:reset`; quem está logado vê o pedido e pode cancelar | `git revert`; pedidos abertos ficam sem efeito |
| PR-8 | `dev/recuperar-senha-dono-gera-link` | conferir o router e a tela de funcionários da UT-2.2 e da UT-5 | PR-3; UT-2.2 e a tela de funcionários na `main` | ~11 arquivos, ~420 linhas (`assumido`: a UT-2.2 não está na `main`) | o dono gera o link do funcionário | `git revert`; a reserva volta à equipe |

**Conta dos arquivos** (refeita em 22/12, com os nomes; `openapi.json` e snapshots gerados não contam):

- **PR-1 (15):** `schema.prisma`, migration, `IEmailMessageRepository`, `EmailMessageRepository`, `EmailDeliveryService`,
  `MailTransport` (porta e `NullMailTransport`), 5 modelos e o índice deles, `factory.ts`, 2 testes.
- **PR-2 (11):** `GmailApiTransport`, `env.ts`, `.env.example`, compose, `EmailDeliveryScheduler`, `server.ts`,
  `alertWebhook.ts`, `logEvents.ts`, `factory.ts` (escolhe o transporte), 2 testes.
- **PR-2b (13):** `schema.prisma`, migration, 2 interfaces e 2 repositórios, `AuthThrottleService`, `authDigest.ts`,
  `factory.ts`, `PurgeDeletedRecords.ts`, `auditCanonical.ts`, 2 testes.
- **PR-3 (14):** `PasswordResetService`, `IUserRepository`, `UserRepository`, `passwordResetController`,
  `authController`, `routes/auth.ts`, `middleware/auth.ts`, `auth.paths.ts`, `originGuard.ts` (se existir),
  `factory.ts`, 4 testes.
- **PR-5 (8):** `RecoveryContactService`, `recoveryController`, `routes/auth.ts`, `tenantMemberGate.ts` e o teste dele,
  `auth.paths.ts`, `factory.ts`, 1 teste. **Caso B (15):** mais `schema.prisma`, migration, interface, repositório,
  `auditCanonical.ts`, `PurgeDeletedRecords.ts` e `recoveryContact.integration.test.ts`.
- **PR-5b (15):** `UserDto.ts`, `auth.paths.ts`, `authController`, `auth.service.ts`, `signup.tsx`, `recovery-phone.tsx`, `withAuth.tsx`,
  `recovery.service.ts`, `common.json` pt e en, 2 testes novos e os 3 que chamam o cadastro hoje:
  `auth.endpoints`, `fixAuthContaLote4` e `fixAuthPrazoSessao` (`.integration.test.ts`).
- **PR-6 (13):** `schema.prisma`, migration, interface, repositório, `PasswordReleaseService`, `PasswordResetService`,
  `authController`, `recoveryController`, `routes/auth.ts`, `auth.paths.ts`, `factory.ts`, `auditCanonical.ts`, 1 teste.
- **PR-7b (5):** `PasswordReleaseService`, `PasswordResetService`, `resetPasswordCli`, `package.json`, 1 teste.

## Forks

| Fork | Pergunta | Opções e custo de cada uma | Recomendação | Fonte | Status |
|---|---|---|---|---|---|
| **F-RS-1** | Enquanto o PR-8 não existe (espera a UT-2.2), como volta o funcionário que perdeu a senha e não recebe o e-mail? | **(a)** A equipe gera o link por comando, na hora, quando o dono pede (item 44). Custo: a equipe passa a poder emitir link de funcionário sem vídeo nem espera, com registro; o pedido do dono é conferido por fora, sem prova no sistema. **(b)** Nada novo: quem tem papel `ADMIN` define uma senha pela tela de edição, como já pode hoje (H5). Custo: essa pessoa conhece a senha do funcionário até ele trocar. **(c)** O funcionário espera o PR-8. Custo: fica sem entrar por tempo indefinido | **(a)**: é o que você já aceitou para o segundo fator (F-2F-2: "A Luminaris também pode") e ninguém além do funcionário conhece a senha | H5; Odoo `res_users.py:165-176` (quem gera é outro usuário com poder, por link) | **RATIFICADO (dono, 22/12/2026, 11º questionário): (a)** |

Fala do dono, em texto livre: "Equipe gera link, depois vamos adicionar auth por 2 fatores" ([[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]]).
Leitura da sessão: o link pela equipe vale desde o PR-7b. O "depois" é o BRIEF do segundo fator (#1746), que já cobre a
conta do funcionário; quando ele ligar o fator, o link troca a senha e **não** desliga o fator, como nas outras contas.

### Leituras da sessão, adotadas por delegação do dono (22/12/2026: "Decide os outros por mim")

- "Pedir a todo dono" inclui as contas de papel `ADMIN` e `PLATFORM_ADMIN` que não são funcionário: são as que mais
  podem, e a volta delas passa pela mesma conferência.
- A página depois do login não tem "agora não" (escolha 17).

## Destino do dado que já existe e como reverter

- **Contas antigas:** nenhuma migração de dado. Não têm link, pedido nem telefone; a falta de telefone é lida como
  `phoneRequired: true`.
- **Senhas:** não mudam de formato (`bcrypt`, custo 10, H3).
- **Reverter:** cada PR com `git revert`; todas as migrations são aditivas e as tabelas ficam órfãs. Revertido o PR-3,
  links abertos deixam de valer. Revertido o PR-5, os telefones ficam guardados até decisão de apagar (é dado pessoal:
  apagar pede comando próprio, fora deste BRIEF).

## Pendente de validação externa

| Item | Por quê | Com quem |
|---|---|---|
| Prazo de guarda de `EmailMessage` (traz o endereço do destinatário) | PRE-ADR §9: o dossiê pede o registro e não dá prazo. Até a resposta, a linha não é apagada; só o corpo | advogado, junto com L-EMAIL-1 |
| Telefone de recuperação e resumo do endereço de rede | dado pessoal novo. Finalidade e ciclo de vida estão na escolha 18 do BRIEF do segundo fator e na escolha 5 daqui; não pesquisei norma para este BRIEF | advogado, no mesmo pacote |

## Insumos ausentes

- O teto diário do Google vale também para envio pela API (mesma página do item 11). O número 2 000 vem do PRE-ADR §3.8.
- Requisitos de SPF, DKIM e DMARC: PRE-ADR §3.9, passo do dono.
- Nome do router e da tela de funcionários da UT-2.2 e da UT-5: ainda fora da `main`. O PR-8 assume o prefixo
  `/api/tenant/members` (BRIEF do segundo fator, linha 179).
- Não medi quanto tempo o Gmail leva para aceitar um envio. O prazo de 10 s do item 11 é escolha, sem dado.

## Achados fora de escopo

- `L-20261222-164637-ba99`: login e cadastro revelam se a conta existe (H13). Este BRIEF só fecha a rota nova.
- `L-20261222-164637-2e82`: o PRE-ADR diz que o dono redefine a senha do funcionário pela tela de edição; não alcança.
- `L-20261222-164638-7f32`: duas tabelas irmãs de pedido de liberação (escolha 13).

## Fora de escopo

- Caixa do cliente (`TENANT`), tela de envios, régua de cobrança, relatório agendado e alertas (PRE-ADR, incrementos 3 a 10).
- O aviso automático do pedido de liberação do **segundo fator** (PRE-ADR §3.7, incremento 2): usa a porta daqui, em
  fatia própria, depois do BRIEF do #1746.
- Confirmar o e-mail do cadastro por mensagem; tratar devolução de e-mail pelo sistema.
- SMS, WhatsApp (é do BotAdmin) e ligação automática para o telefone de recuperação.
- Reconhecimento facial (`L-20261222-145903-afd5`).
- Mudar a regra de força da senha; impedir senha nova igual à antiga.
- Fechar a enumeração no login e no cadastro (`L-20261222-164637-ba99`).
- Segunda caixa da Luminaris ou serviço de retransmissão (PRE-ADR §3.8: decisão de operação, com dado de volume).

## Dependências de merge

- `docs/adr/PRE-ADR-ENTREGA.md` · antes · deste BRIEF: o PR só abre com o PRE-ADR na `main`.
- PR-0 · antes · do PR-1, do PR-2b e do PR-3: importam os DTOs.
- PR-2b · antes · do PR-3: as rotas leem as tabelas e a marca.
- PR-1 · antes · do PR-2, do PR-3 e do PR-5: sem a porta não há onde enfileirar.
- PR-2 e conta do Google (PRE-ADR §3.9) · antes · do PR-4: a tela prometeria um e-mail que não sai.
- PR-3 · antes · do PR-4, do PR-6, do PR-7b e do PR-8: todos emitem ou consomem o link.
- PR-1b do BRIEF do segundo fator · antes ou junto · do PR-5: se inverter, o PR-5 cria a tabela (item 31) e o PR-1b de
  lá deixa de existir; os dois não podem criar a mesma tabela.
- PR-5 · antes · do PR-5b (a tela chama as rotas) e do PR-6 (`recovery-state` ganha `passwordRelease`).
- PR-6 · antes · do PR-7: a faixa lê `passwordRelease`.
- PR-7 · antes · do PR-7b: se inverter, a equipe abre um pedido e o titular logado não vê nem cancela pela tela.
- PR-1 do BRIEF do cookie (`originGuard`) · antes ou depois · do PR-3: se depois, aquele PR inclui as duas rotas novas
  na lista da guarda; se inverter sem isso, as rotas ficam sem a conferência de origem.
- PR-4 do BRIEF do segundo fator · antes ou depois · do PR-3: os dois editam `publicApiRoutes` em `middleware/auth.ts`
  e `authController.ts` (um de cada vez); quem entrar depois move o gancho dos itens 21 e 42 para
  depois do código; se ficar antes do código, só a senha já anularia link e pedido.
- UT-2.2 e a tela de funcionários · antes · do PR-8.

## Write-set

- **PR-0:** `server/src/features/email/dtos/**`, `server/src/features/email/__tests__/**`,
  `server/src/features/users/dtos/**`.
- **PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/email/**`,
  `server/src/lib/factory.ts`.
- **PR-2:** `server/src/features/email/**`, `server/src/jobs/EmailDeliveryScheduler.ts`,
  `server/src/jobs/__tests__/emailDeliveryScheduler.test.ts`, `server/src/server.ts`, `server/src/config/env.ts`,
  `server/src/lib/alertWebhook.ts`, `server/src/lib/logEvents.ts`, `server/src/lib/factory.ts`, `server/.env.example`,
  `deploy/base/docker-compose.base.yml`.
- **PR-2b:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/users/**`,
  `server/src/lib/authDigest.ts`, `server/src/lib/factory.ts`, `server/src/jobs/PurgeDeletedRecords.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`.
- **PR-3:** `server/src/features/users/**`, `server/src/controllers/passwordResetController.ts`,
  `server/src/controllers/authController.ts`, `server/src/routes/auth.ts`, `server/src/middleware/auth.ts`,
  `server/src/middleware/originGuard.ts` (se existir), `server/src/routes/docs/auth.paths.ts`,
  `server/src/lib/factory.ts`, `server/public/openapi.json`.
- **PR-4:** `my-app/pages/users/{forgot-password,reset-password,login}.tsx`, `my-app/pages/_app.tsx`,
  `my-app/lib/services/passwordReset.service.ts`, `my-app/public/locales/*/common.json`, `my-app/__tests__/users/**`.
- **PR-5:** `server/src/features/users/**`, `server/src/controllers/recoveryController.ts`,
  `server/src/routes/auth.ts`, `server/src/routes/docs/auth.paths.ts`, `server/public/openapi.json`,
  `server/src/middleware/tenantMemberGate.ts`, `server/src/middleware/__tests__/tenantMemberGate.*`,
  `server/src/lib/factory.ts`; no caso B, também `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/jobs/PurgeDeletedRecords.ts`.
- **PR-5b:** `server/src/controllers/authController.ts`, `server/src/features/users/dtos/UserDto.ts`,
  `server/src/controllers/__tests__/auth.endpoints.integration.test.ts`, `server/src/features/users/__tests__/**`,
  `server/src/routes/docs/auth.paths.ts`, `server/public/openapi.json`,
  `my-app/pages/users/{signup,recovery-phone}.tsx`, `my-app/lib/hoc/withAuth.tsx`,
  `my-app/lib/services/{auth,recovery}.service.ts`, `my-app/public/locales/*/common.json`, `my-app/__tests__/users/**`.
- **PR-6:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/users/**`,
  `server/src/controllers/{auth,recovery}Controller.ts`, `server/src/routes/auth.ts`,
  `server/src/routes/docs/auth.paths.ts`, `server/public/openapi.json`, `server/src/lib/factory.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`.
- **PR-7:** `my-app/features/users/security/**`, `my-app/lib/services/recovery.service.ts`,
  `my-app/public/locales/*/common.json`, `my-app/__tests__/users/avisoLiberacaoSenha.test.tsx`.
- **PR-7b:** `server/src/features/users/**`, `server/src/jobs/resetPasswordCli.ts`,
  `server/src/jobs/__tests__/resetPasswordCli.integration.test.ts`, `server/package.json`.
- **PR-8:** o router e a tela de funcionários da UT-2.2 e da UT-5 (`assumido`), o arquivo `routes/docs/*.paths.ts` do
  router (H19), `server/public/openapi.json`, `server/src/features/users/**`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `my-app/public/locales/*/common.json`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/jobs/PurgeDeletedRecords.ts`,
  `server/src/lib/logEvents.ts`, `server/src/lib/alertWebhook.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `server/src/middleware/auth.ts`, `server/src/routes/docs/auth.paths.ts`,
  `server/src/server.ts`, `server/public/openapi.json`, `server/package.json`.

## Caso adversarial e checagem (OPS-001)

- **Adversarial tentado:** quem controla quatro endereços de rede pede links para contas alheias até esgotar o teto
  de 40 da instância. Sem reserva, o aviso "sua senha foi trocada" deixaria de sair no mesmo dia. Daí a escolha 6
  (30 para link, 40 no total). O que sobra: por 24 horas ninguém daquela instância recebe link; a saída é a equipe.
- **Checagem que teria falhado:** o PRE-ADR dava como reserva do funcionário "o dono redefine pela tela de edição".
  A leitura de `UserPolicy.ts:54-58` mostrou que o dono não alcança. Sem ela, o funcionário sem e-mail ficaria sem
  saída e o BRIEF diria o contrário.
- **Segundo adversarial (da revisão):** quem lê a caixa antiga pede o link; o titular, já logado, troca senha e e-mail;
  o link antigo ainda valeria 1 hora. A marca da conta (escolha 8) mata o link; o critério 34 prova.
- **Segunda busca antes de "não existe":** rotas de troca de senha, com `forgot|resetPassword|reset-password` (PRE-ADR
  E1) e, nesta sessão, pela lista de rotas de `routes/auth.ts:27-30`.

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-RECUPERAR-SENHA-brief.md`, PRs 0 a 7b, na ordem das dependências de merge;
> o PR-4 só com a conta do Google provisionada e o PR-2 na `main`; o PR-5 no caso A se o PR-1b do segundo fator já
> estiver na `main`, senão no caso B; o PR-8 só depois da
> UT-2.2 e da tela de funcionários; revisão independente em todos.
