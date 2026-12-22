# BRIEF — segundo fator no login (aplicativo autenticador)

> **Verdade:** hoje a senha sozinha abre a conta. Não existe segundo fator no código (`grep totp|otplib|two.?factor` em
> `server/src` e `my-app` vazio, verificado).
> **Risco:** segundo fator mal fechado tranca o dono fora da própria conta ou dá falsa segurança. Dois pontos são seus:
> ter ou não códigos de recuperação, e quem libera o dono que perdeu tudo. O tema ainda não tem nó no plano.

```
RESUMO PARA O DONO
O QUE MUDA:     quem quiser liga, no próprio perfil, um segundo passo no login: depois da senha, o sistema pede o
                código de 6 números do aplicativo autenticador do celular.
POR QUÊ:        1) senha vazada hoje dá acesso à contabilidade, à folha e ao certificado A1 guardado no servidor;
                2) você pôs o segundo fator na onda 1 em 22/12;
                3) não depende de e-mail nem de WhatsApp, que ainda não temos;
                4) Odoo e ERPNext têm segundo fator; hoje nós não.
VALE PARA:      ligar e desligar no perfil, passo extra no login, códigos de recuperação, bloqueio por tentativas,
                "lembrar este aparelho por 90 dias", reset pelo administrador.
                Fica de fora: obrigar alguém a ligar, código por e-mail ou SMS, chave física, "esqueci a senha".
COMO FICA:      antes: usuário e senha -> entra.
                depois (só para quem ligou): usuário e senha -> código do aplicativo -> entra.
                Aparelho marcado como lembrado pula o código por 90 dias. Sem o celular, entra com um código de
                recuperação, que vale uma vez.
CUSTO E RISCO:  4 PRs, todos com revisão independente (tema de login). Uma dependência nova na tela (desenhar o QR).
                Uma chave nova no servidor para cifrar os segredos: sem ela, quem ligou o fator não entra (falha
                fechada). O que pode dar errado: relógio do servidor errado recusa todo código.
VOCÊ DECIDE:    F-2F-2 quem desliga o fator de outra pessoa: recomendo só o administrador da instância, como o Odoo.
                Dar esse poder também ao dono do tenant sobre o funcionário dele é poder novo; fica para depois.
                F-2F-4 códigos de recuperação: recomendo ter (10 códigos, uso único). O Odoo não tem.
                F-2F-5 dono da conta que perdeu o celular e os códigos: recomendo liberar por comando no servidor,
                feito pelo DevOps depois de conferir a identidade por fora do sistema.
                Já respondidos pela consulta ao Odoo (diga se quiser diferente): ninguém é obrigado (F-2F-1);
                lembrar aparelho por 90 dias (F-2F-3).
                Nó no plano: o tema está como PROPOSTO no destino §13; a regra do vault pede PRE-ADR antes do nó.
                Recomendo que a sua resposta a este BRIEF valha como a ratificação e o nó nasça com ela.
```

## Contexto

Lacuna `L-20261222-114015-f08a`: "Login sem segundo fator: senha vazada dá acesso à contabilidade, à folha e ao
certificado A1 guardado no servidor." O destino cita o tema como **PROPOSTO**
(`docs/plano/destino/13-seguranca-lgpd-e-confianca.md:11`, "MFA"). Vizinho de plano: [[FIX-AUTH-CONTA]] (sessão) e
[[USUARIOS-DO-TENANT]] (funcionários).

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** segundo fator no login, lacuna `L-20261222-114015-f08a` (destino da lacuna: "dono, 22/12/2026
  (questionário): entra na onda 1; escrever o BRIEF de segundo fator no login").
- **Autorização:** dono, chat, 22/12/2026, 2º questionário, #1736: onda 1 inclui "Segundo fator no login"; a nota grava
  "A importação por planilha e o segundo fator ganham BRIEF". Cobre este documento. **Não é `executa`.**
- **Divergência registrada (passo 1 do formulário):** a autorização cobre o BRIEF, não o nó. O `docs/plano/README.md:82`
  diz que item PROPOSTO do destino só vira nota em `nos/` depois de PRE-ADR ratificado, e a
  [[D-2026-12-22-LIDER-DE-MERCADO]] repete ("O que não fica autorizado"). Por isso **este PR não cria nó**. O BRIEF usa o
  nome proposto `SEGUNDO-FATOR-LOGIN`; o write-set fica aqui até o nó existir.
- **Insumos lidos:** `server/src/lib/secretBox.ts`; `server/src/features/teammates/services/LlmCredentialService.ts`
  (modelo de segredo cifrado com trilha); `server/src/controllers/authController.ts`; `server/src/routes/auth.ts`;
  `server/src/middleware/auth.ts`; `server/src/features/users/**`; `server/prisma/schema.prisma` (`User`, `AuditEvent`);
  o BRIEF irmão `docs/accounting/BE-INCR-FIX-AUTH-CONTA-19-brief.md`; Odoo `auth_totp` e Frappe `twofactor.py` (abaixo).
- **Nós vizinhos:** o BRIEF irmão entrega `sessionCookie`, a guarda de origem e `apiFetch`, que este consome.
  [[EMAIL-CONECTORES]] não é dependência. WhatsApp é do BotAdmin ([[D-2026-12-03-BOTADMIN-AGENDA]]): fora.

### O que existe hoje

| Fato | Onde | Grau |
|---|---|---|
| Login confere a senha e emite a sessão num passo só | `server/src/controllers/authController.ts:34-51`; `server/src/features/users/services/UserService.ts:111-137` | verificado |
| Limite do login: 10 tentativas falhas por minuto, por IP, em memória | `server/src/routes/auth.ts:8-15` | verificado |
| Segredo cifrado em repouso: AES-256-GCM em `node:crypto`, chave no ambiente, AAD = id da linha, falha fechada (503) | `server/src/lib/secretBox.ts:1-101` | verificado |
| Cada tipo de segredo tem o seu keyring (`<PREFIXO>_KEYS` / `_KEY_ACTIVE`) | `secretBox.ts:36-49`; `LlmCredential.model.ts:11`; `FiscalCertificate.model.ts:12` | verificado |
| Trilha encadeada para evento de conta, na mesma transação da escrita | `LlmCredentialService.ts:50-56`; escopo em `Teammate.model.ts:26-34` | verificado |
| Encerrar as outras sessões e manter a deste aparelho | `server/src/controllers/userController.ts:76-88` (troca de senha, #1721) | verificado |
| `GET` e `DELETE` em `/api/users/**` são só de ADMIN no middleware | `server/src/middleware/auth.ts:67-70` | verificado |
| Papel de plataforma só muda por comando no servidor | `server/src/jobs/grantPlatformAdminCli.ts` | verificado |
| Todo model com `deletedAt` precisa de classe de purga | `server/src/jobs/__tests__/purgeAllowlist.test.ts` | verificado no nó FIX-AUTH-CONTA, linha 47 |
| Não há biblioteca de QR no repositório; o QR do Pix vem pronto do provedor | `my-app/features/accounting/components/CollectionChargeParts.tsx:127-129` | verificado |

### Consulta ao Odoo e ao ERPNext (skill `consulta-odoo`)

**Dúvida:** (1) obrigatório para quem; (2) usuário perdeu o aparelho: quem libera; (3) lembrar aparelho; (4) códigos de
recuperação; (5) sessões abertas ao ligar e desligar, limite de tentativas e reuso do código.
**Fonte:** (1), (2), (3), (5): Odoo. (4): nenhum dos dois. (2) para o administrador único: nenhum dos dois.
**Regra adotada (D-2026-12-03-ODOO):**
1. Opcional. Cada usuário liga o próprio fator; ninguém liga pelo outro. Para ligar, confirma a senha e um código válido.
2. O administrador desliga o fator de outro usuário, confirmando a própria senha. O usuário desliga o próprio. (Aqui a
   regra não foi adotada sozinha: virou o fork F-2F-2, porque "administrador" tem mais de uma leitura no Luminaris.)
3. Lembrar aparelho existe: cookie `httpOnly`, 90 dias. Trocar a senha ou desligar o fator revoga todos os aparelhos.
5. Ligar ou desligar encerra as outras sessões e mantém a atual. Até 5 conferências de código por conta a cada 3 600 s;
   acerto zera a conta. O servidor guarda o contador do último código aceito e recusa contador igual ou menor.
   Código de 6 dígitos, passo de 30 s, SHA-1, tolerância de 30 s para trás e para frente; segredo de 160 bits.
**Sem resposta:** (4) códigos de recuperação; (2) quando quem perdeu é o único administrador.
**Contexto (não é regra):** o Odoo tem política para impor o fator ("só funcionários" ou "todos"), desligada de fábrica;
quem não tem aplicativo recebe o código por e-mail. Sem e-mail, ela não se aplica aqui. No Frappe, o reset do segredo é
ação de usuário privilegiado na tela do usuário (`user.js:241-248`; papel exigido `inferido`), e há função que desliga o
fator do site inteiro (`twofactor.py:423`; uso por linha de comando `inferido`).
**Opções configuráveis:** `auth_totp.policy` (vazio de fábrica); `auth_totp.trusted_device_age` (90 dias de fábrica).
**Onde vi:** odoo/odoo@a01869aaa7a2 (20.0) — `addons/auth_totp/models/res_users.py` (`_check_credentials`,
`_totp_try_setting`, `_totp_rate_limit`, `action_totp_disable`, `change_password`, `_get_session_token_fields`),
`controllers/home.py` (`web_totp`), `models/totp.py`, `models/auth_totp.py`, `wizard/auth_totp_wizard.py`,
`views/res_users_views.xml`; `addons/auth_totp_mail/models/res_config_settings.py` e `res_users.py` (`_mfa_type`).
frappe/frappe@1e59ebb8121 (version-16) — `frappe/twofactor.py`, `core/doctype/user/user.js`.
**Busca negativa:** Odoo, `^addons/auth_totp[^/]*/`, termos `recover|backup|scratch|one[_ -]?time|lost`: 61 de 61
arquivos, 4 ocorrências, nenhuma de código de recuperação. Frappe, `twofactor.py`, `user.(py|js)`, `system_settings.json`
e `commands/`, termos `recover|backup[_ -]?code|scratch|lost`: 14 de 14 arquivos, 0 ocorrência.
**Configurações e ligações varridas:** Odoo `res_config_settings.py` (aberto), `views/res_users_views.xml` (aberto),
`wizard/` (aberto), `static/src/` (varrido pelo termo acima). Frappe `system_settings.json` (varrido). `hooks.py`: não varri.
**Não olhei:** `auth_totp_portal`; o e-mail de aviso de segurança do `auth_totp_mail`; `auth_passkey`.
**No Luminaris:** o "administrador" do Odoo é o `ADMIN` da instância, sobre contas que não são de plataforma (mesma
régua do #1720, papel do alvo lido do banco). O dono do tenant desligar o fator do próprio funcionário **não** vem do
Odoo: é poder novo, e por isso o ponto (2) vira o fork F-2F-2, pendente. O módulo não tem nó autorizado: a regra fica
respondida, mas não autoriza construir.

## Escolhas tomadas (rotina)

1. **Sem biblioteca no servidor.** TOTP (RFC 6238) e base32 em `node:crypto`, cerca de 60 linhas, com os vetores da RFC
   como teste. É o que o repositório já faz com a cifra (`secretBox.ts:6`, "sem dependência nova").
2. **Uma dependência nova na tela: `qrcode`** (MIT), para desenhar o QR no navegador. Justificativa: escrever um
   codificador de QR à mão são centenas de linhas com correção de erro; e gerar no navegador evita mandar o segredo a
   qualquer serviço. A chave em texto aparece ao lado, para quem não puder ler o QR.
3. **Segredo cifrado com `secretBox`**, keyring próprio `AUTH_TOTP_KEYS` / `AUTH_TOTP_KEY_ACTIVE`, AAD = id da linha.
   Sem keyring: ligar responde 503 e o login de quem já ligou responde 503. Nunca pula o fator.
4. **Prisma de primeira classe**, não DynamicTable: núcleo de segurança igual para todos, com unicidade e contagem
   atômicas. Vive em `server/src/features/users/`.
5. **Soft-delete como o Contrato manda**, no padrão do `LlmCredential` (`schema.prisma`, "rename-on-delete"). Ao desligar,
   a linha ganha `deletedAt` e o segredo é sobrescrito por vazio: segredo morto não tem valor de retenção. Classe de
   purga `operacional`.
6. **Rotas em `/api/auth/second-factor/*`**, não em `/api/users/me/*`: o middleware trata `GET` e `DELETE` de
   `/api/users/**` como só de ADMIN (`auth.ts:67-70`). O funcionário só alcança `GET /api/auth/me` e
   `POST /api/auth/logout` (`tenantMemberGate.ts:33-43`); o item 10a abre as rotas novas para ele.
7. **Desafio entre a senha e o código:** cookie `lumi_mfa`, `httpOnly`, `Path=/api/auth`, 300 s, assinado com chave
   derivada da `JWT_SECRET` (nunca valida como sessão). Carrega a conta, a versão do token e a escolha de "lembrar-me"
   feita no passo da senha.
8. **Códigos de recuperação** (se F-2F-4 = ter): 10 códigos de 16 caracteres base32 (80 bits), mostrados uma vez,
   guardados como SHA-256. Com 80 bits aleatórios, o hash simples basta.
9. **Trilha:** mudança de estado vai à trilha encadeada (`AuditService.append`, na mesma transação). Código errado vai ao
   log (`auth.denied`), não à trilha: é condição do cliente e encheria a cadeia.
10. **Relógio:** a conferência usa a hora do servidor. Nenhuma tolerância além dos 30 s do Odoo.
11. **Código de resposta:** com a sessão válida, senha ou código errado responde **400** (`CURRENT_PASSWORD_INVALID`,
    `SECOND_FACTOR_INVALID`), como a troca de senha (`UserService.ts:231-240`): a tela trata 401 como sessão expirada e
    deslogaria por um erro de digitação. No passo do login não há sessão: ali é 401, e a tela isenta todo caminho sob
    `/auth/login/` (item 10 do BRIEF de cookie).
12. **Limite das rotas que pedem senha** (`setup`, `disable`, `recovery-codes`, `reset`): `express-rate-limit` por
    usuário logado, 5 respostas de erro por 3 600 s, contado antes do handler. Em memória, como o limite do login
    (`routes/auth.ts:8-15`); vale porque a instância roda um processo de servidor (`docker-compose.base.yml`, um serviço
    `server`). O limite de senha do `PUT /api/users/:id` não entra aqui: é lacuna registrada pelo coordenador.

## Checklist numerado (um commit por item, id no título)

### PR-1 — servidor: ligar, desligar e códigos de recuperação

1. **Schema e migration (aditiva):** `UserSecondFactor` e `UserRecoveryCode` (contrato abaixo). Migration com prólogo
   defensivo (SQLite não é transacional).
2. **`totp`** (`server/src/lib/totp.ts`, novo): `generateSecret()`, `otpauthUri(issuer, account, secret)`,
   `matchCounter(secret, code, now)` devolvendo o contador ou `null`. Testes com os vetores da RFC 6238.
3. **Keyring `AUTH_TOTP`** no model, e as duas variáveis em `server/.env.example` e no serviço `server` de
   `deploy/base/docker-compose.base.yml` (opcionais: sem elas, o recurso responde 503).
4. **Camadas:** `SecondFactorRepository` (+ interface), `SecondFactorService`, política em `UserPolicy`
   (`canManageOwnSecondFactor`, `canResetSecondFactor(actor, targetUserId, targetRole)`), `secondFactorController`,
   Factory, DTOs Zod `.strict()` com snapshot de shape.
5. **Iniciar** — `POST /api/auth/second-factor/setup` `{ currentPassword }`: cria linha pendente e devolve
   `{ secret, otpauthUri }`. Repetir antes de confirmar troca o segredo pendente. Já ligado: 409. Senha errada: 400.
6. **Confirmar** — `POST /api/auth/second-factor/confirm` `{ code }`: código válido liga o fator, grava o contador,
   gera os códigos de recuperação (F-2F-4), sobe a versão do token na mesma transação e regrava o cookie de sessão
   deste aparelho. Resposta: `{ enabledAt, recoveryCodes }`. Os códigos nunca mais são devolvidos. Código errado: 400
   `SECOND_FACTOR_INVALID`, e conta no bloqueio do item 13.
7. **Estado** — `GET /api/auth/second-factor`: `{ enabled, enabledAt, recoveryCodesRemaining }`. Nunca o segredo.
8. **Desligar** — `POST /api/auth/second-factor/disable` `{ currentPassword }`: soft-delete, segredo sobrescrito,
   códigos de recuperação invalidados, versão do token sobe, cookie deste aparelho regravado.
9. **Novos códigos** — `POST /api/auth/second-factor/recovery-codes` `{ currentPassword }`: invalida os antigos e
   devolve 10 novos (F-2F-4).
10. **Trilha e gates do diff:** eventos `second_factor.enabled`, `second_factor.disabled`,
    `second_factor.recovery_codes_regenerated` na allowlist do `auditCanonical.ts`, só com `userId` e contagens;
    classe de purga dos dois models em `PurgeDeletedRecords.ts`; caminhos no OpenAPI.
10a. **Funcionário alcança as rotas:** a família `auth` do `MEMBER_GATE_TABLE` (`tenantMemberGate.ts:33-43`) ganha
    `GET /api/auth/second-factor` (exato) e `POST /api/auth/second-factor` (prefixo). A rota de reset fica na família
    `users`, fechada ao funcionário. O passo do login é rota pública e não passa pelo gate (`tenantMemberGate.ts:122`).
10b. **Limite das rotas com senha** (escolha 12) em `setup`, `disable` e `recovery-codes`, no `routes/auth.ts`. O do
    `reset` entra com a rota, no item 15.

### PR-2 — servidor: o login pede o código; bloqueio; reset

11. **Login em dois passos:** senha certa e fator ligado: `POST /api/auth/login` responde 200
    `{ secondFactorRequired: true }`, grava o cookie de desafio (com o `rememberMe` recebido) e **não** grava sessão.
    Sem fator: igual a hoje.
12. **Conferir** — `POST /api/auth/login/second-factor` `{ code }` ou `{ recoveryCode }` (rota pública no
    `publicApiRoutes`, com a guarda de origem do BRIEF irmão): certo, grava a sessão, apaga o desafio e devolve
    `{ user }`. A sessão sai com o prazo da escolha guardada no desafio: 30 dias com "lembrar-me", 24 h sem. O
    contador sobe por `UPDATE … WHERE lastCounter < :novo`; zero linhas alteradas é recusa.
13. **Bloqueio:** no máximo 5 conferências por conta em 3 600 s sem acerto. **Conta antes de conferir:** cada tentativa
    faz primeiro `UPDATE … SET failedCount = failedCount + 1 WHERE id = :id AND failedCount < 5` (janela vencida:
    `failedCount = 1, failedSince = agora`, também condicional). Zero linhas alteradas responde 429
    `SECOND_FACTOR_LOCKED` com `retryAfterSeconds`, sem conferir o código. Só então o código é conferido; acerto zera a
    conta. Assim uma rajada em paralelo nunca confere mais de 5. Código de recuperação conta igual. O `confirm` do
    item 6 usa a mesma conta.
14. **Código de recuperação:** vale uma vez (`UPDATE … WHERE usedAt IS NULL`); evento `second_factor.recovery_code_used`.
15. **Reset por outro** — `POST /api/users/:id/second-factor/reset` `{ currentPassword }`: `ADMIN` da instância sobre
    conta que não é de plataforma (F-2F-2 = a). Desliga o fator do alvo, sobe a versão do token do alvo. Evento
    `second_factor.reset`, com ator e alvo. Senha do administrador errada: 400. Mesmo limite da escolha 12, por ator.
16. **Reset por comando** (só com F-2F-5 = a) — `server/src/jobs/resetSecondFactorCli.ts`, no molde do
    `grantPlatformAdminCli.ts`: recebe o e-mail da conta, desliga o fator, grava `second_factor.reset` com
    `actorType: 'SYSTEM'`. Repetir sobre conta sem fator não escreve nada.
17. **Log:** código errado, desafio vencido e bloqueio emitem `auth.denied` com rota e motivo, sem o código digitado.
18. **Invariante de sessão:** `verifyToken` de sessão recusa o token de desafio; teste prova 401 com o desafio no
    cookie de sessão e no `Authorization`.

### PR-3 — tela: passo do código no login e seção no perfil

19. **Login:** depois de `secondFactorRequired`, a mesma página troca para o passo do código: campo de 6 dígitos
    (`inputMode="numeric"`, `autocomplete="one-time-code"`), link "usar código de recuperação", "voltar".
20. **Perfil → Segurança:** estado (ligado desde, códigos restantes); ligar em 3 passos (senha → QR e chave em texto →
    código); mostrar os 10 códigos uma vez, com "copiar" e "baixar .txt"; desligar e gerar novos códigos pedindo a senha.
21. **Usuários (admin):** ação "Desligar segundo fator" na edição de usuário, com confirmação e senha do administrador.
22. **Estados e textos:** carregando, erro com "tentar de novo", sem permissão (403 no reset), vazio (fator desligado);
    bloqueio mostra o tempo que falta; 503 mostra "recurso indisponível, fale com o suporte". pt e en em `common.json`.
23. **Serviço e contratos:** `my-app/lib/services/secondFactor.service.ts` sobre o `apiClient`; tipos gerados dos DTOs.

### PR-4 — lembrar este aparelho (servidor e tela)

24. **Model `UserTrustedDevice`** e migration aditiva; classe de purga `operacional`.
25. **Marcar:** `rememberDevice: true` na conferência grava o aparelho (rótulo = navegador e sistema do `User-Agent`)
    e o cookie `lumi_td`, `httpOnly`, `SameSite=Strict`, 90 dias; o servidor guarda só o SHA-256 da chave.
26. **Pular:** login com senha certa e `lumi_td` válido para aquela conta emite a sessão direto. Cookie de outra
    conta, vencido ou revogado: pede o código.
27. **Revogar:** `GET /api/auth/second-factor/devices`, `POST …/devices/:id/revoke`, `POST …/devices/revoke-all`.
    Trocar a senha (`UserService.updateUserForSession`), desligar o fator e o reset revogam todos.
28. **Tela:** caixa "lembrar este aparelho por 90 dias" no passo do código; lista de aparelhos no perfil, com revogar.

## Critérios de aceite (DoR)

1. **Dado** um usuário sem fator, **quando** inicia com a senha certa e confirma com o código do segredo devolvido,
   **então** o fator fica ligado, a resposta traz 10 códigos de recuperação diferentes e as outras sessões da conta
   passam a responder 401, enquanto este aparelho segue logado — *Verificação:* `*.integration.test.ts`
2. **Dado** um usuário com fator ligado, **quando** faz login com a senha certa, **então** a resposta é 200 com
   `secondFactorRequired: true`, sem cookie de sessão, e `GET /api/auth/me` responde 401 — *Verificação:*
   `*.acceptance.test.ts`
3. **Dado** o desafio válido, **quando** envia o código do passo atual, **então** recebe a sessão; **quando** envia o
   mesmo código de novo em outro login dentro dos mesmos 30 s, **então** recebe 401 `SECOND_FACTOR_INVALID` —
   *Verificação:* `*.integration.test.ts`
4. **Dado** 5 códigos errados em menos de 3 600 s, **quando** envia o 6º, mesmo certo, **então** recebe 429
   `SECOND_FACTOR_LOCKED` com `retryAfterSeconds` maior que zero e nenhuma sessão — *Verificação:*
   `*.integration.test.ts`
5. **Dado** um código de recuperação não usado, **quando** é enviado no lugar do código, **então** a sessão é emitida,
   `recoveryCodesRemaining` cai 1 e o mesmo código responde 401 na vez seguinte — *Verificação:* `*.integration.test.ts`
6. **Dado** o servidor sem `AUTH_TOTP_KEYS`, **quando** um usuário com fator ligado faz login com a senha certa,
   **então** a resposta é 503 e nenhuma sessão é emitida — *Verificação:* `*.integration.test.ts`
7. **Dado** um `USER` comum, **quando** chama o reset do fator de outra conta, **então** recebe 403 e o fator do alvo
   segue ligado; **dado** um `ADMIN` com a própria senha, **então** o fator do alvo é desligado e as sessões do alvo
   respondem 401 — *Verificação:* `*.integration.test.ts`
8. **Dado** o token do cookie de desafio, **quando** é apresentado como sessão (cookie de sessão ou `Authorization`),
   **então** a resposta é 401 — *Verificação:* `*.integration.test.ts`
9. **Dado** duas conferências simultâneas com o mesmo código válido, **quando** as duas chegam, **então** exatamente
   uma recebe sessão — *Verificação:* `*.integration.test.ts`
10. **Dado** um aparelho lembrado, **quando** a senha da conta é trocada, **então** o próximo login naquele aparelho
    volta a pedir o código — *Verificação:* `*.integration.test.ts`
11. **Dado** um funcionário ativo de um tenant, **quando** inicia e confirma o fator, entra com senha e código e depois
    desliga com a própria senha, **então** cada passo responde 2xx (hoje o gate responde 403); **quando** chama o reset
    de outra conta, **então** recebe 403 — *Verificação:* `*.integration.test.ts`
12. **Dado** login com `rememberMe: true` e fator ligado, **quando** o código é aceito, **então** o cookie de sessão sai
    com `Max-Age` de 2 592 000 s; **dado** `rememberMe` ausente, **então** 86 400 s — *Verificação:*
    `*.integration.test.ts`
13. **Dado** a conta com zero erro na janela, **quando** chegam 10 conferências erradas ao mesmo tempo, **então** no
    máximo 5 recebem 401 e as outras recebem 429, e `failedCount` termina em 5 — *Verificação:*
    `*.integration.test.ts`

- [ ] `lib/totp.ts` devolve os códigos dos vetores de teste da RFC 6238 (SHA-1) e recusa código fora da janela de 30 s
  para trás e para frente — *Verificação:* `*.test.ts`
- [ ] O segredo nunca aparece em resposta depois do `setup`, nem em log, nem na trilha (teste varre as respostas e o
  payload dos eventos) — *Verificação:* `*.integration.test.ts`
- [ ] Senha errada em `setup`, `disable`, `recovery-codes` e `reset` responde 400 `CURRENT_PASSWORD_INVALID`, nada muda
  e a sessão segue válida (`GET /api/auth/me` 200 em seguida); a 6ª errada em 3 600 s responde 429; de 10 senhas
  erradas enviadas ao mesmo tempo, no máximo 5 respondem 400 e as outras 429 — *Verificação:* `*.integration.test.ts`
- [ ] Código errado no `confirm` responde 400 `SECOND_FACTOR_INVALID`; código errado no passo do login responde 401 e a
  tela não dispara "sessão expirada" — *Verificação:* `*.integration.test.ts` e `vitest`
- [ ] `confirm` sem `setup` antes responde 409; `setup` com fator já ligado responde 409; `reset` de id que não existe
  responde 404 — *Verificação:* `*.integration.test.ts`
- [ ] Passo do código no login: campo recebe foco, Enter envia, erro aparece junto do campo e é lido por leitor de tela
  (`role="alert"`), "voltar" retorna à senha — *Verificação:* `vitest`
- [ ] Seção Segurança do perfil mostra os quatro estados (vazio, carregando, erro com "tentar de novo", sem permissão)
  e os códigos de recuperação só uma vez — *Verificação:* `vitest`
- [ ] Telas novas usáveis a 375 px de largura e só com Tab, Shift+Tab, Enter e Esc (destino §14, "Telas críticas") —
  *Verificação:* `runbook-tela`
- [ ] Todas as chaves novas existem em `pt` e `en` (paridade i18n) — *Verificação:* `vitest`
- [ ] **Não funcional:** no máximo 5 conferências erradas por conta a cada 3 600 s, e código aceito só dentro de 30 s do
  relógio do servidor, medido nos testes dos critérios 4 e 13 e do `totp` — *Verificação:* `*.integration.test.ts`

### Bordas, por contrato

| Borda | Resposta |
|---|---|
| Dado antigo | Conta sem linha de fator = fator desligado; login igual a hoje. Nenhuma conta muda na migration. |
| Repetição | `setup` repetido troca o segredo pendente. `confirm` repetido: 409. `disable` sem fator: 409. Reset por comando sem fator: não escreve. |
| Concorrência | Mesmo código em dois pedidos: vence o primeiro `UPDATE` (critério 9). Dois `confirm`: a unicidade `(userId, slot)` deixa um. Troca de senha entre a senha e o código: o desafio carrega a versão do token e é recusado (401). |
| Uso errado | `code` e `recoveryCode` juntos ou nenhum: 400. Código que não é 6 dígitos: 400. Com sessão, senha ou código errado: 400. No passo do login, código errado: 401 `SECOND_FACTOR_INVALID`; desafio ausente ou vencido: 401 `SECOND_FACTOR_CHALLENGE_EXPIRED`. Id inexistente no reset: 404. |
| Quem pode | `setup`, `confirm`, `disable`, `recovery-codes`, `devices`: só a própria conta, logada, dono ou funcionário ativo (item 10a). Reset: só `ADMIN`, sobre conta que não é de plataforma (F-2F-2 = a); funcionário e `USER` comum recebem 403. Conta de plataforma: só por comando. |
| Contagem | Toda conferência de código ou de recuperação conta **antes** de ser conferida, de qualquer IP (item 13). Recomeça no acerto ou 3 600 s depois da primeira da janela. Rotas com senha: 5 erros por usuário em 3 600 s, em memória; recomeça com a janela ou com o reinício do processo. O limite por IP do login (`routes/auth.ts:8`) segue valendo por cima. |
| Limite que recusa | 5 conferências por 3 600 s recusam (429 `SECOND_FACTOR_LOCKED`). 5 senhas erradas por 3 600 s nas rotas com senha recusam (429). Códigos de recuperação restantes só informam. |
| Efeito ao lado | `SecondFactorService` é o único que escreve os três models, a versão do token (pelo `UserRepository`) e os eventos. Os cookies saem do `sessionCookie`. |
| Formato gravado | `second_factor.*` na trilha, payload `{ userId, actorUserId?, recoveryCodesRemaining? }`. Cookies `lumi_mfa` e `lumi_td`. |

### Contratos (esboço)

```prisma
model UserSecondFactor {
  id            String    @id @default(cuid())
  userId        String
  slot          String    @default("active") // rename-on-delete: "deleted:<id>"
  secret        Bytes     // secretBox: iv ‖ tag ‖ ct, AAD = id; vazio depois de desligado
  keyVersion    Int
  enabledAt     DateTime? // null = pendente de confirmação
  lastCounter   Int?
  failedCount   Int       @default(0)
  failedSince   DateTime?
  deletedAt     DateTime?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  @@unique([userId, slot])
}
model UserRecoveryCode {
  id        String    @id @default(cuid())
  userId    String
  codeHash  String    // SHA-256
  usedAt    DateTime?
  deletedAt DateTime?
  createdAt DateTime  @default(now())
  @@index([userId])
}
model UserTrustedDevice { // PR-4
  id        String    @id @default(cuid())
  userId    String
  keyHash   String    @unique // SHA-256
  label     String
  expiresAt DateTime
  deletedAt DateTime?
  createdAt DateTime  @default(now())
  @@index([userId])
}
```

```ts
const Password = z.object({ currentPassword: z.string().min(1) }).strict();
export const SecondFactorSetupResponse = z.object({ secret: z.string(), otpauthUri: z.string() }).strict();
export const SecondFactorConfirmSchema = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();
export const SecondFactorConfirmResponse = z.object({ enabledAt: z.string(), recoveryCodes: z.array(z.string()).length(10) }).strict();
export const SecondFactorStatus = z.object({ enabled: z.boolean(), enabledAt: z.string().nullable(), recoveryCodesRemaining: z.number().int() }).strict();
export const LoginSecondFactorSchema = z.object({
  code: z.string().regex(/^\d{6}$/).optional(),
  recoveryCode: z.string().min(16).max(19).optional(),
  rememberDevice: z.boolean().optional(), // PR-4
}).strict().refine((d) => Boolean(d.code) !== Boolean(d.recoveryCode), { message: 'code ou recoveryCode, um só' });
export const LoginResponse = z.union([
  z.object({ user: UserReadSchema }).strict(),
  z.object({ secondFactorRequired: z.literal(true) }).strict(),
]);
// com sessão: 400 CURRENT_PASSWORD_INVALID | SECOND_FACTOR_INVALID · 429 (limite das rotas com senha)
// no passo do login: 401 SECOND_FACTOR_INVALID | SECOND_FACTOR_CHALLENGE_EXPIRED · 429 SECOND_FACTOR_LOCKED { retryAfterSeconds }
// os dois: 503 second_factor_key_missing
```

### Testes-guarda que falhariam hoje

- `server/src/lib/__tests__/totp.test.ts` (vetores da RFC).
- `server/src/features/users/__tests__/secondFactorCadastro.integration.test.ts` (critérios 1 e 6, checklist de erro).
- `server/src/features/users/__tests__/secondFactorLogin.acceptance.test.ts` (critérios 2 a 5, 8 e 9).
- `server/src/features/users/__tests__/secondFactorReset.integration.test.ts` (critério 7).
- `server/src/features/users/__tests__/secondFactorParalelo.integration.test.ts` (critérios 9 e 13).
- `server/src/middleware/__tests__/tenantMemberGate.*` ganha os casos do critério 11 (hoje 403).
- `my-app/__tests__/users/loginSegundoFator.test.tsx` e `perfilSeguranca.test.tsx`.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| PR-1 | 1–10b | ligar e desligar formam o ciclo de vida do segredo | critérios 1, 6 e a parte de ligar e desligar do 11; `npx jest src/lib/__tests__/totp.test.ts --selectProjects unit` e `npx jest src/features/users/__tests__/secondFactorCadastro.integration.test.ts --runInBand`; invariantes: segredo nunca em resposta, log ou trilha; sem keyring responde 503; login ainda não muda | fecha ao abrir o PR |
| PR-2 | 11–18 | o passo do login, o bloqueio e o reset decidem quem entra | critérios 2 a 5, 7 a 9 e 11 a 13; `npx jest src/features/users/__tests__/secondFactorLogin.acceptance.test.ts --runInBand`; invariantes: conta sem fator loga como antes; desafio nunca vale como sessão; nenhuma resposta distingue "código errado" de "código reusado" | fecha ao abrir o PR |
| PR-3 | 19–23 | as telas consomem os dois PRs do servidor | `npx vitest run __tests__/users`; build de produção (tela com `withAuth`); paridade pt/en | fecha ao abrir o PR |
| PR-4 | 24–28 | lembrar aparelho é um recurso inteiro, do model à tela | critério 10; cookie de outra conta não pula o código; revogar um não revoga os outros | fecha ao abrir o PR |

Entre o PR-1 e o PR-2 a API deixa ligar um fator que o login ainda não pede. Não quebra a `main`: não há tela até o
PR-3, então ninguém liga. Por isso não é preciso `integration/<nome>`. O PR-3 só entra depois do PR-2.

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (login e acesso; o PR-1 e o PR-4 trazem
migration).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| PR-1 | `dev/segundo-fator-cadastro` | conferir `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `PurgeDeletedRecords.ts` | PR-1 do BRIEF de cookie na `main`; F-2F-4 respondido | 22 arquivos, ~800 linhas; passa de 15 porque as camadas (repositório, serviço, política, controller, DTO, Factory) mais os gates do diff (trilha, purga, OpenAPI, snapshot) não se testam separadas | nada muda para quem usa; DevOps provisiona `AUTH_TOTP_KEYS` | `git revert`; migration aditiva: as tabelas ficam órfãs e vazias |
| PR-2 | `dev/segundo-fator-login` | conferir `authController.ts`, `routes/auth.ts`, `middleware/auth.ts` | PR-1; PR-3 do BRIEF de cookie na `main`; F-2F-2 respondido para o item 15 e F-2F-5 para o item 16 | 13 arquivos, ~650 linhas | quem tiver fator ligado pela API passa a receber o desafio | `git revert`; o login volta a um passo e as linhas de fator ficam sem efeito |
| PR-3 | `dev/segundo-fator-tela` | conferir `my-app/pages/users/**`, `common.json` | PR-2 | 14 arquivos, ~750 linhas; dependência nova `qrcode` | o usuário liga o fator no perfil | `git revert`; quem ligou segue recebendo o desafio sem tela: reverter junto o PR-2, ou desligar por reset |
| PR-4 | `dev/segundo-fator-aparelho` | conferir `schema.prisma`, `UserService.ts` | PR-3 | 14 arquivos, ~600 linhas | caixa "lembrar este aparelho" e lista no perfil | `git revert`; migration aditiva; os cookies `lumi_td` passam a ser ignorados |

## Forks

| Fork | Pergunta | Opções | Recomendada ou adotada | Fonte | Status |
|---|---|---|---|---|---|
| **F-2F-1** | Obrigatório para quem? | (a) ninguém: cada um liga o seu; (b) dono e administradores; (c) todos | **(a)** | Odoo `res_users.py` (`action_totp_enable_wizard` só para si); a política de impor depende de e-mail | **RESPONDIDO — D-2026-12-03-ODOO** |
| **F-2F-2** | Usuário comum ou funcionário perdeu o aparelho: quem desliga o fator dele? | (a) só o `ADMIN` da instância, com a própria senha, como o Odoo; (b) o `ADMIN` e também o dono do tenant sobre o funcionário ativo dele; (c) só o suporte, por comando | **(a)**. É a regra do Odoo e o menor poder. (b) é poder novo do dono do tenant, sem tela ainda em [[USUARIOS-DO-TENANT]]; pode entrar depois, sem refazer nada. Efeito de (a): funcionário de tenant cujo dono não é `ADMIN` depende do `ADMIN` ou do suporte | Odoo `action_totp_disable` (administrador ou a própria pessoa) | **PENDENTE** |
| **F-2F-3** | Lembrar aparelho? | (a) sim, 90 dias, revogado na troca de senha; (b) não | **(a)** | Odoo `controllers/home.py` (`TRUSTED_DEVICE_AGE_DAYS = 90`), `change_password` | **RESPONDIDO — D-2026-12-03-ODOO** |
| **F-2F-4** | Ter códigos de recuperação? | (a) sim: 10 códigos de uso único, gerados ao ligar; (b) não, como o Odoo: perdeu o aparelho, só o administrador libera | **(a)**. Tenant de um usuário só (o dono) não tem administrador acima: sem códigos, celular perdido só se resolve pelo suporte | Odoo e Frappe não têm (busca negativa acima); ponto de partida da rodada | **PENDENTE** |
| **F-2F-5** | O dono da conta (ou o único administrador) perdeu o aparelho e os códigos: quem libera? | (a) comando no servidor, rodado pelo DevOps depois de conferir a identidade por fora do sistema (como: você define); (b) ninguém: a conta fica inacessível; (c) esperar o e-mail e liberar por link | **(a)**. É o mesmo caminho que já concede papel de plataforma (`grantPlatformAdminCli.ts`). (c) depende de [[EMAIL-CONECTORES]], sem BRIEF | nenhum dos dois ERPs trata dentro do aplicativo | **PENDENTE** |

Com F-2F-2 = (b), o item 15 e a política ganham o dono do tenant (`authState.membership.tenantUserId`, `auth.ts:132-150`) e
um critério de aceite próprio; com (c), saem o item 15 e o item 21. Com F-2F-4 = (b), saem o item 9, o item 14, o model `UserRecoveryCode` e o critério 5. Com F-2F-5 = (b), sai o item 16.

## Destino do dado que já existe e como reverter

- **Contas existentes:** nenhuma ganha fator. Nada muda no login de quem não ligar.
- **Sessões abertas:** só caem as outras sessões da conta que liga ou desliga o fator, no momento em que o faz.
- **Reverter:** `git revert` por PR. As migrations são aditivas e não voltam com o revert; as tabelas ficam órfãs.
  Revertido o PR-2, o login deixa de pedir o código e os fatores ligados ficam sem efeito: avisar quem ligou.
- **Perda da chave `AUTH_TOTP_KEYS`:** todo segredo fica ilegível e quem ligou não entra. Saída: reset por comando, conta
  a conta. A chave entra no backup do deploy junto com as outras.

## Pendente de validação externa

- Nenhuma regra fiscal ou contábil. **LGPD:** o segredo e o rótulo do aparelho (navegador e sistema) são dado pessoal de
  segurança. Não pesquisei norma para este BRIEF; a classe de purga `operacional` (90 dias depois do soft-delete) segue a
  regra já ratificada no #10 do FIX-AUTH-CONTA. Se o dono quiser parecer jurídico, é pergunta ao advogado, fora daqui.

## Insumos ausentes

- **Backup das chaves de ambiente.** Não li o roteiro de backup para saber se variáveis de ambiente entram nele.
- **Poder do dono do tenant sobre o funcionário (F-2F-2 b).** Li que o vínculo traz `tenantUserId`
  (`IUserRepository.ts:10`); não li a tela nem a política de [[USUARIOS-DO-TENANT]]. Só importa se o dono escolher (b).

## Achados fora de escopo

- `L-20261222-125057-2c15`: o compose de deploy não repassa nenhum keyring de segredo. O item 3 inclui o `AUTH_TOTP`;
  os outros cinco ficam na lacuna.
- `L-20261222-125436-a506` (feature, caixa de expansão): política para impor o fator por papel (F-2F-1 b ou c).

## Fora de escopo

- Obrigar qualquer papel a ligar o fator.
- Código por e-mail, SMS ou WhatsApp.
- Chave física e passkey (WebAuthn).
- "Esqueci a senha".
- Aviso por e-mail de fator ligado, desligado ou de login em aparelho novo.
- Pedir o código de novo em ações sensíveis dentro da sessão (trocar senha, cadastrar certificado).
- Dono do tenant desligar o fator do funcionário, enquanto o F-2F-2 não for respondido com (b); a tela dele, em
  qualquer caso.
- Limite de tentativas de senha no `PUT /api/users/:id` (lacuna registrada pelo coordenador).

## Dependências de merge

- BRIEF de cookie, PR-1 · antes · do PR-1 deste: o `confirm` regrava a sessão pelo `sessionCookie`.
- BRIEF de cookie, PR-3 · antes · do PR-2 deste: o login em dois passos nasce sem token no corpo; antes disso a tela
  antiga esperaria `data.token` e quebraria com `secondFactorRequired`.
- PR-1 · antes · do PR-2; PR-2 · antes · do PR-3; PR-3 · antes · do PR-4.
- `AUTH_TOTP_KEYS` no ambiente · junto · com o deploy do PR-3: sem ela, ligar o fator responde 503.
- BRIEF de cookie, PR-5 (fecho) · independente: pode entrar antes ou depois.

### Ordem entre os dois BRIEFs

**Cookie primeiro, segundo fator depois.** Três motivos:
1. O segundo fator muda quem emite a sessão. Se nascer sobre o token no corpo, é reescrito quando o cookie chegar.
2. O desafio e o aparelho lembrado são cookies `httpOnly`; a rota de conferir o código é pública e precisa da guarda de
   origem. As duas peças saem do PR-1 do cookie.
3. Os dois mexem nos mesmos arquivos (`authController.ts`, `routes/auth.ts`, `middleware/auth.ts`, `login.tsx`,
   `AuthContext.tsx`). Em paralelo, colidem.

## Write-set

- **PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/totp.ts`,
  `server/src/features/users/**`, `server/src/controllers/secondFactorController.ts`, `server/src/routes/auth.ts`,
  `server/src/routes/docs/auth.paths.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `server/src/middleware/__tests__/**`, `server/.env.example`, `deploy/base/docker-compose.base.yml`.
- **PR-2:** `server/src/controllers/authController.ts`, `server/src/controllers/secondFactorController.ts`,
  `server/src/routes/auth.ts`, `server/src/routes/users.ts`, `server/src/middleware/auth.ts`, `server/src/lib/jwt.ts`,
  `server/src/lib/sessionCookie.ts`, `server/src/features/users/**`, `server/src/jobs/resetSecondFactorCli.ts`.
- **PR-3:** `my-app/pages/users/{login,profile}.tsx`, `my-app/pages/users/edit/[id].tsx`,
  `my-app/features/users/security/**`, `my-app/lib/services/{auth,secondFactor}.service.ts`,
  `my-app/public/locales/*/common.json`, `my-app/types/contracts/users/**`, `my-app/package.json`,
  `my-app/__tests__/users/**`.
- **PR-4:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/users/**`,
  `server/src/controllers/{auth,secondFactor}Controller.ts`, `my-app/features/users/security/**`,
  `my-app/pages/users/login.tsx`, `my-app/public/locales/*/common.json`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/jobs/PurgeDeletedRecords.ts`,
  `server/src/lib/logEvents.ts`, `server/public/openapi.json`, `my-app/package.json`.

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-SEGUNDO-FATOR-LOGIN-brief.md`, PRs 1 a 4, depois do PR-3 do BRIEF de cookie,
> com F-2F-2 = (a), F-2F-4 = (a) e F-2F-5 = (a); cria o nó `SEGUNDO-FATOR-LOGIN` com esta autorização; revisão independente em todos.
