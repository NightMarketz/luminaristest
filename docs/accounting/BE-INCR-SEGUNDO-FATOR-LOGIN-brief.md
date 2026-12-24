# BRIEF — segundo fator no login (aplicativo autenticador)

> **Verdade:** hoje a senha sozinha abre a conta. Não existe segundo fator no código: a busca por
> `totp|otplib|two.?factor|second.?factor|mfa` em `server/src` e `my-app` só acha nomes fiscais (`reinfLote`, `danfeHtml`),
> nenhum de login (verificado na `origin/main` `d0d83da9c`).
> **Risco:** segundo fator mal fechado tranca a pessoa fora da própria conta ou dá falsa segurança. Quem perde o
> aparelho e a frase espera 24 horas pela liberação da equipe; o aviso dessa espera ainda sai à mão, porque o sistema
> não envia e-mail nem WhatsApp. O tema ainda não tem nó no plano.

```
RESUMO PARA O DONO
O QUE MUDA:     quem quiser liga, no próprio perfil, um segundo passo no login: depois da senha, o sistema pede o
                código de 6 números do aplicativo autenticador do celular.
POR QUÊ:        1) senha vazada hoje dá acesso à contabilidade, à folha e ao certificado A1 guardado no servidor;
                2) você pôs o segundo fator na onda 1 em 22/12;
                3) não depende de e-mail nem de WhatsApp, que ainda não temos;
                4) Odoo e ERPNext têm segundo fator; hoje nós não.
VALE PARA:      ligar e desligar no perfil, passo extra no login, frase de recuperação de 12 palavras, bloqueio por
                tentativas, "lembrar este aparelho por 90 dias", liberação do funcionário pelo dono do salão ou
                pela Luminaris, e liberação do dono pela equipe: vídeo, documento e 24 horas de espera.
                Fica de fora: obrigar alguém a ligar, código por e-mail ou SMS, chave física, "esqueci a senha".
COMO FICA:      antes: usuário e senha -> entra.
                depois (só para quem ligou): usuário e senha -> código do aplicativo -> entra.
                Aparelho marcado como lembrado pula o código por 90 dias. Sem o celular, a pessoa entra com a frase
                de 12 palavras. A frase vale uma vez: usou, o segundo fator desliga e a tela leva a pessoa a
                cadastrar o aparelho novo, que vem com outra frase.
CUSTO E RISCO:  10 PRs, todos com revisão independente (tema de login). Uma dependência nova na tela (desenhar o QR).
                Uma chave nova no servidor para cifrar os segredos: sem ela, quem ligou o fator não entra (falha
                fechada). O que pode dar errado: relógio do servidor errado recusa todo código.
JÁ DECIDIDO:    F-2F-2 (b): o dono do salão desliga o fator só dos próprios funcionários, com a própria senha, e fica
                registrado. A Luminaris também pode.
                F-2F-4: "Código igual carteira crypto". Li como frase de 12 palavras mostrada uma vez (leitura da
                sessão; diga se era outra coisa).
                F-2F-5 (a): a equipe libera por comando no servidor, com registro. A identidade é conferida por
                "Vídeo, documento e 24h agora, depois reconhecimento facial".
                F-2F-6 (a): só o dono libera o funcionário (está na sua resposta ao F-2F-2).
                Telefone: "Pedir o telefone ao ligar" e, depois, "Pedir a todo dono": um telefone de recuperação por
                conta. Aqui ele é pedido ao ligar o fator; pedir a quem não liga é do BRIEF de recuperar senha.
VOCÊ DECIDE:    nada pendente neste BRIEF.
OBSERVAÇÃO:     o nó `SEGUNDO-FATOR-LOGIN` não nasce agora: o vault pede PRE-ADR antes (`docs/plano/README.md:82`).
```

## Contexto

Lacuna `L-20261222-114015-f08a`: login sem segundo fator. O destino cita o tema como **PROPOSTO**
(`docs/plano/destino/13-seguranca-lgpd-e-confianca.md:11`, "MFA"). Vizinhos de plano: [[FIX-AUTH-CONTA]] (sessão) e
[[USUARIOS-DO-TENANT]] (funcionários).

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** segundo fator no login, lacuna `L-20261222-114015-f08a`; onda 1 da
  `docs/plano/FILA-ORDEM.md:116` ("segundo fator no login", "esperam o BRIEF").
- **Autorização:** dono, chat, 22/12/2026, 2º questionário, gravado pelo #1736 em
  `docs/plano/decisoes/D-2026-12-22-LIDER-DE-MERCADO.md:69` (onda 1 inclui "Segundo fator no login") e `:77` ("A
  importação por planilha e o segundo fator ganham BRIEF"). Cobre este documento. **Não é `executa`.**
- **Divergência registrada (passo 1 do formulário):** a autorização cobre o BRIEF, não o nó. O `docs/plano/README.md:82`
  diz que item PROPOSTO do destino só vira nota em `nos/` depois de PRE-ADR ratificado, e a decisão repete
  (`D-2026-12-22-LIDER-DE-MERCADO.md:83`). O tema também não cabe no nó [[FIX-AUTH-CONTA]]: a autorização dele é
  "instrumentar e corrigir os achados" do `ACHADOS-2026-10-19` §3.4 (`docs/plano/nos/FIX-AUTH-CONTA.md:9`), e o segundo
  fator é recurso novo, não achado. Não existe PRE-ADR do segundo fator em `docs/adr/`; forks ratificados não são
  PRE-ADR, e o README não abre exceção. Por isso **este PR não cria nem edita nó**. O BRIEF usa o nome proposto
  `SEGUNDO-FATOR-LOGIN`; o write-set fica aqui até o nó existir.
- **Respostas do dono aos forks** (chat, 22/12/2026, 3º questionário), literais na seção "Forks".
- **Insumos lidos na `origin/main`:** os arquivos da tabela "O que existe hoje", `server/src/features/users/**` e
  `server/prisma/schema.prisma` (`User`, `TenantMembership`, `LlmCredential`, `AuditEvent`).
- **Insumo fora da `main`:** o BRIEF do cookie, `docs/accounting/BE-INCR-FIX-AUTH-CONTA-19-brief.md`, no PR #1741
  (branch `dev/brief-sessao-segura`, aberto; relido na ponta `d6cea5c29`: o PR-4 dele foi retirado, a numeração dos outros ficou, e os PRs 1 e 3 seguem entregando o que este usa). Ele entrega `sessionCookie`, a
  guarda de origem e `apiFetch`, que este consome. Se o #1741 mudar esses nomes, as dependências daqui mudam junto.
- **Nós vizinhos:** [[USUARIOS-DO-TENANT]] entrega os funcionários (UT-2.1 e UT-2.2 ainda não estão na `main`).
  [[EMAIL-CONECTORES]] não é dependência. WhatsApp é do BotAdmin ([[D-2026-12-03-BOTADMIN-AGENDA]]): fora.

### O que existe hoje

| Fato | Onde | Grau |
|---|---|---|
| Login confere a senha e emite a sessão num passo só; o token volta no corpo | `server/src/controllers/authController.ts:34-51`; `server/src/features/users/services/UserService.ts:111-137` | verificado |
| Limite do login: 10 respostas de erro por minuto, por IP, em memória | `server/src/routes/auth.ts:8-15` | verificado |
| Segredo cifrado em repouso: AES-256-GCM em `node:crypto`, chave no ambiente, AAD = id da linha, sem chave responde 503 | `server/src/lib/secretBox.ts:7-17,51-58,81-98` | verificado |
| Cada tipo de segredo tem o seu keyring (`<PREFIXO>_KEYS` / `_KEY_ACTIVE`) | `secretBox.ts:36-58`; `LlmCredential.model.ts:8-14`; `FiscalCertificate.model.ts:9-15` | verificado |
| Trilha encadeada para evento de conta, na mesma transação da escrita; o escopo é um `AccountingScope` com `unitId` fixo | `LlmCredentialService.ts:43-57`; `Teammate.model.ts:26-35`; `AuditService.ts:94-98` | verificado |
| A trilha aceita `actorType` diferente de `USER` | `AuditService.ts:106`; `schema.prisma:648` | verificado |
| Trocar a própria senha encerra as outras sessões e regrava a deste aparelho | `server/src/controllers/userController.ts:76-89` | verificado |
| Senha errada com sessão válida responde 400 `CURRENT_PASSWORD_INVALID`, não 401 | `UserService.ts:232-241` | verificado |
| A tela trata 401 com token enviado como sessão expirada | `my-app/lib/api/api-client.ts:114-115` | verificado |
| `GET` e `DELETE` em `/api/users/**` são só de `ADMIN` no middleware; `POST` e `PUT` dependem da política | `server/src/middleware/auth.ts:67-70` | verificado |
| `ADMIN` edita outra conta, menos a de `PLATFORM_ADMIN`; o papel do alvo vem do banco | `server/src/features/users/policies/UserPolicy.ts:54-58` | verificado |
| **`ADMIN` é papel da Luminaris, não do cliente.** Nasce no seed ou é dado por outro `ADMIN`; quem se cadastra é `USER` | `server/prisma/seed.ts:26,33`; `UserService.ts:69-72`; `authController.ts:19`; `schema.prisma:230-235` | verificado |
| O funcionário só alcança `GET /api/auth/me` e `POST /api/auth/logout` na família `auth`; o resto responde 403 `MEMBER_ROUTE_NOT_ENABLED` | `server/src/middleware/tenantMemberGate.ts:35-43,122-131` | verificado |
| Rota pública não passa pelo gate do funcionário (sem `tenantAccess`) | `tenantMemberGate.ts:122` | verificado |
| O vínculo do funcionário guarda o dono (`tenantUserId`), a pessoa (`memberUserId`, único) e o estado | `schema.prisma:4322-4341` | verificado |
| Na `main` o repositório de acesso só lê o vínculo pela pessoa; não há rota `/api/tenant/**` montada | `ITenantAccessRepository.ts:14`; `server/src/routes/` (só `auth.ts` e `users.ts` para conta) | verificado |
| Papel de plataforma só muda por comando no servidor | `server/src/jobs/grantPlatformAdminCli.ts:1-12` | verificado |
| Todo model com `deletedAt` precisa de classe de purga | `server/src/jobs/__tests__/purgeAllowlist.test.ts:67-72`; `PurgeDeletedRecords.ts:26-32` | verificado |
| Unicidade com soft-delete: padrão "rename-on-delete" | `schema.prisma:457-471` (`LlmCredential`) | verificado |
| O servidor é CommonJS com Jest | `grantPlatformAdminCli.ts:49` (`require.main`); `server/package.json:108` | verificado |
| Não há biblioteca de QR no repositório; o QR do Pix vem pronto do provedor | `my-app/package.json`, `server/package.json` (sem `qr`); `my-app/features/accounting/components/CollectionChargeParts.tsx:127-131` | verificado |
| O servidor não envia e-mail nem WhatsApp: nenhuma ocorrência de `nodemailer`, `sendMail`, `smtp` ou `sendgrid` em `server/src` e no `server/package.json`; o nó [[EMAIL-CONECTORES]] está `planned` | busca em `server/src`; `docs/plano/nos/EMAIL-CONECTORES.md:6` | verificado |
| O cadastro do usuário tem e-mail (obrigatório e único) e não tem telefone | `schema.prisma`, model `User` (campos `email`, sem `phone`) | verificado |
| O servidor já valida telefone: tira a máscara e exige 10 ou 11 dígitos com DDD | `server/src/features/accounting/models/AccountingContact.model.ts:136-139` (`normalizePhone`, `PHONE_RE`); uso em `AccountingContactDto.ts:37-40` | verificado |
| `server/.env.example` e o compose de deploy não listam nenhum keyring | `server/.env.example` (só `*_API_KEY`); `deploy/base/docker-compose.base.yml:13` (só `JWT_SECRET`) | verificado |
| O deploy roda um processo de servidor | `deploy/base/docker-compose.base.yml:6` (um serviço `server`, sem réplicas) | verificado |

### Consulta ao Odoo e ao ERPNext (skill `consulta-odoo`)

Herdada do texto anterior (#1741, commit `da11467db`). **Não refeita nesta sessão:** grau `assumido` aqui.

**Regra adotada (D-2026-12-03-ODOO):** opcional, cada um liga o próprio fator com a senha e um código válido. Lembrar
aparelho por cookie `httpOnly`, 90 dias; trocar a senha ou desligar o fator revoga todos. Ligar ou desligar encerra as
outras sessões. Até 5 conferências por conta a cada 3 600 s; acerto zera. O servidor recusa contador igual ou menor
que o último aceito. Código de 6 dígitos, passo de 30 s, SHA-1, tolerância de 30 s; segredo de 160 bits.
**Onde foi visto (pela sessão anterior):** odoo/odoo@a01869aaa7a2 (20.0), `addons/auth_totp/models/res_users.py`,
`controllers/home.py`, `models/totp.py`; frappe/frappe@1e59ebb8121 (version-16), `frappe/twofactor.py`.
**No Luminaris:** o `ADMIN` daqui é a equipe da Luminaris e o dono do salão é um `USER`; por isso quem libera e a
recuperação foram ao dono (F-2F-2, F-2F-4, F-2F-5).

## Escolhas tomadas (rotina)

1. **Sem biblioteca no servidor para o código.** TOTP (RFC 6238) e base32 em `node:crypto`, cerca de 60 linhas, com os
   vetores da RFC como teste. É o que o repositório já faz com a cifra (`secretBox.ts:7`, "sem dependência nova").
2. **Frase de recuperação: lista de palavras no repositório, sem dependência de execução.** Lista BIP-39 em português:
   2 048 palavras, sem acento, cada uma reconhecível pelas 4 primeiras letras (`bitcoin/bips`,
   `bip-0039/bip-0039-wordlists.md`, seção "Portuguese": verificado). É copiada de `@scure/bip39@2.5.0`,
   `wordlists/portuguese.js`, MIT (registro do npm: verificado), para `server/src/lib/recoveryPhrase.wordlist.pt.ts`,
   com origem, versão e licença no cabeçalho. Não uso o pacote direto: é só ESM (inferido do registro) e o servidor é
   CommonJS com Jest. A frase tem 12 palavras: 128 bits de `crypto.randomBytes` mais 4 bits de conferência (SHA-256).
3. **Só o resumo da frase fica gravado**: SHA-256 da frase normalizada (minúsculas, sem acento, um espaço entre
   palavras). **Exceção declarada:** entre mostrar a frase e a pessoa confirmar 3 palavras, ela fica cifrada pelo
   `secretBox` na linha pendente, por no máximo 900 s, e é apagada ao confirmar, vencer ou refazer. Alternativa não
   adotada: conferir as 3 palavras só na tela; o servidor não provaria que a pessoa anotou.
4. **Usar a frase desliga o fator.** O segredo do aparelho perdido não serve mais. Na mesma transação a frase perde o
   valor, o segredo é apagado, os aparelhos lembrados são revogados e as outras sessões caem. A tela abre "cadastrar
   aparelho novo"; quem sair sem cadastrar fica sem segundo fator, como quem nunca ligou (F-2F-1). Alternativa não
   adotada: sessão restrita até recadastrar; quem fechasse a tela ficaria trancado com a frase já gasta.
5. **Diferença para a carteira, declarada:** na carteira a frase nunca muda. Aqui ela é trocada depois do uso e pode
   ser trocada a pedido (senha e código).
6. **Uma dependência nova na tela: `qrcode`** (1.5.4, MIT, com entrada para navegador: registro do npm, verificado),
   para desenhar o QR no navegador. Escrever um codificador de QR à mão são centenas de linhas com correção de erro;
   gerar no navegador evita mandar o segredo a qualquer serviço. A chave em texto aparece ao lado.
7. **Segredo cifrado com `secretBox`**, keyring próprio `AUTH_TOTP_KEYS` / `AUTH_TOTP_KEY_ACTIVE`, AAD = id da linha
   (frase pendente: AAD = id + `:frase`). Sem keyring: ligar responde 503 e conferir **código** responde 503. A
   frase segue valendo no login: o resumo dela não é cifrado. Nunca pula o fator.
8. **Prisma de primeira classe**, não DynamicTable: núcleo de segurança igual para todos, com unicidade e contagem
   atômicas. Vive em `server/src/features/users/`.
9. **Soft-delete como o Contrato manda**, no padrão do `LlmCredential` ("rename-on-delete"). Ao desligar, a linha ganha
   `deletedAt` e o segredo e o resumo da frase são apagados. Classe de purga `operacional`.
10. **Rotas próprias em `/api/auth/second-factor/*`**, não em `/api/users/me/*`: o middleware trata `GET` de
    `/api/users/**` como só de `ADMIN` (`auth.ts:67-70`). Tudo sob esse prefixo age **só sobre a própria conta**; rota
    que age sobre outra pessoa nunca mora ali. Isso permite abrir o prefixo inteiro ao funcionário (item 19).
11. **Desafio entre a senha e o código:** cookie `lumi_mfa`, `httpOnly`, `SameSite=Strict`, `Path=/api/auth`, 300 s,
    assinado com chave derivada da `JWT_SECRET` (nunca valida como sessão). Carrega a conta, a versão do token e a
    escolha de "lembrar-me" feita no passo da senha.
12. **Trilha:** mudança de estado vai à trilha encadeada (`AuditService.append`, na mesma transação), num
    `AccountingScope` com `unitId` fixo `'conta-seguranca'` e `ownerUserId` = dono dos dados da conta afetada (o
    próprio usuário; no funcionário, o `tenantUserId` do vínculo). Assim o dono do salão vê o que aconteceu com a
    equipe dele. Código errado vai ao log (`auth.denied`), não à trilha: encheria a cadeia.
13. **Relógio:** a conferência usa a hora do servidor. Nenhuma tolerância além dos 30 s.
14. **Código de resposta, regra única:** **com sessão válida, todo erro de negócio é 400** (`CURRENT_PASSWORD_INVALID`,
    `SECOND_FACTOR_INVALID`, `RECOVERY_PHRASE_MISMATCH`, `SECOND_FACTOR_LOCKED`), como a troca de senha
    (`UserService.ts:232`). A tela trata 401 como sessão expirada e deslogaria por um erro de digitação. **No passo do
    login não há sessão:** ali código errado é 401 e bloqueio é 429, e a tela isenta todo caminho sob `/auth/login/`
    (item 10 do BRIEF do cookie).
15. **Dois limites, com donos diferentes.** (a) Conferência de código ou de frase: contador na linha do fator, no
    banco, contado antes de conferir (item 9). (b) Senha errada nas rotas que pedem senha: `express-rate-limit` por
    usuário logado, 5 respostas de erro em 3 600 s, resposta 429, em memória como o limite do login
    (`routes/auth.ts:8-15`). O (b) fica em memória porque quem ainda não ligou o fator não tem linha onde contar; vale
    porque o deploy roda um processo (`docker-compose.base.yml:6`). Reiniciar o servidor zera o (b), não o (a).
16. **A liberação pela equipe é um pedido com espera** (F-2F-5). O comando abre o pedido; a equipe o efetiva com um
    segundo comando, 24 h depois. Não há tarefa agendada: um humano olha se chegou contestação. Pedido não efetivado
    em 168 h depois de liberado vence: `efetivar` recusa, o estado deixa de mostrá-lo e o `abrir` seguinte fecha o
    vencido e abre outro, na mesma transação. Ninguém precisa cancelar antes. As 24 h contam da abertura, e o pedido só abre com os avisos declarados
    (leitura da sessão: a espera só serve depois de avisado).
    **A trava `SECOND_FACTOR_RESET_CLI=liberado` saiu:** existia porque faltava a regra de conferência; agora o comando
    exige as conferências e o banco cumpre o prazo.
    **O `ADMIN` não libera na hora quem é dono de dados** (item 25): seria um atalho que pula o vídeo e as 24 h.
    **Mínimo necessário (LGPD):** o pedido guarda quem pediu, quem conferiu, o tipo do documento e o que foi conferido;
    não guarda imagem, número de documento, CNPJ, telefone nem gravação.
    **Aviso à mão:** o servidor não envia e-mail nem WhatsApp. Quando o conector existir, o comando envia e grava
    sozinho (`L-20261222-150118-8c84`); nada aqui espera por isso.
17. **Dono libera funcionário em PR próprio (PR-7), depois da UT-2.2.** Sem convite e aceite (UT-2.1) não existe
    funcionário para liberar, e a rota `/api/tenant/members` nasce na UT-2.2. Até lá, quem libera o funcionário é a
    Luminaris (item 25).

18. **Telefone de recuperação, da conta e não do segundo fator** (dono, 22/12: "Pedir o telefone ao ligar", 7º
    questionário; "Pedir a todo dono (Recomendado)", 10º: "Serve só para avisar em caso de recuperação"; as duas
    registradas em `D-2026-12-22-ENTREGA-FORKS`, PR #1754). Mora em tabela
    própria, `UserRecoveryContact`: a linha do fator some ao desligar, e coluna no `User` vazaria nas respostas que
    devolvem o usuário. **Este BRIEF** cria a tabela, pede o número ao ligar o fator e deixa trocar. **O BRIEF de
    `RECUPERAR-SENHA`** (nó do `PRE-ADR-ENTREGA`, §3.6.1) pede o número a todo dono, no cadastro e no próximo login.
    **Finalidade única:** avisar o titular de um pedido de liberação; não serve para login, SMS nem contato comercial.
    **Quem informa:** a conta dona de dados. **O funcionário não:** quem o libera é o dono ou a Luminaris, sem pedido
    nem aviso, e o número não teria uso (mínimo necessário).
    **Formato:** `normalizePhone` e `PHONE_RE`, que já existem; se o `check:arch` barrar o import de
    `features/accounting`, as duas vão para `server/src/lib/phone.ts` e o model reexporta. O sistema não confirma que
    o número é da pessoa. **Trocar** pede o código quando o fator está ligado, e a senha atual quando não está.
    **Todo número trocado nos últimos 30 dias é avisado**, não só o último: cada troca grava uma linha em
    `UserRecoveryPhoneHistory`, com a data. Com um campo só, duas trocas seguidas apagariam o número verdadeiro.
    Voltar a um número antigo não apaga a linha dele. **A lista tem no máximo 5 números**, para caber num aviso à mão:
    número novo que a faria passar de 5 é recusado. Voltar a um número da lista é sempre aceito, porque ele sai dela e
    o atual entra no lugar. Assim, quem teve a conta tomada e trocada 5 vezes repõe o próprio número na hora.
    30 dias é a vida máxima de uma sessão (`jwt.ts:17`): depois disso, quem trocou o número com sessão roubada já
    teve de passar pelo login de novo. A condição lê `replacedAt` de cada linha; só a purga
    diária apaga, linha a linha, quando cada uma passa de 30 dias.
    **Quem vê:** a própria conta, só os 4 últimos dígitos; o operador, o número inteiro na saída do `abrir`, no
    terminal do servidor. **Fora da trilha e do log.** **Apagado** com a conta. Desligar o fator não apaga: a
    finalidade continua.

## Checklist numerado (um commit por item, id no título)

### PR-1 — bibliotecas puras: código do aplicativo e frase

1. **`totp`** (`server/src/lib/totp.ts`, novo): `generateSecret()` (160 bits), `otpauthUri(issuer, account, secret)`,
   `matchCounter(secret, code, now)` devolvendo o contador aceito ou `null`. Teste com os vetores da RFC 6238.
2. **Lista de palavras** (`server/src/lib/recoveryPhrase.wordlist.pt.ts`, novo, gerado por cópia): cabeçalho com origem,
   versão e licença (escolha 2). Teste: 2 048 palavras, todas `^[a-z]+$`, sem repetição, SHA-256 do conteúdo fixo.
3. **`recoveryPhrase`** (`server/src/lib/recoveryPhrase.ts`, novo): `generatePhrase()` devolve 12 palavras;
   `normalizePhrase(texto)` (NFKD, tira acento, minúsculas, espaços a mais) devolve as 12 palavras ou `null` se alguma
   não está na lista ou a conferência de 4 bits não fecha; `hashPhrase(palavras)`; `drawPositions()` devolve 3
   posições diferentes de 1 a 12. Teste com os vetores do BIP-39 (entropia conhecida → índices das palavras).

### PR-1b — telefone de recuperação da conta (dados e serviço)

3a. **Models `UserRecoveryContact` e `UserRecoveryPhoneHistory`** e migration aditiva (contrato abaixo), com `onDelete: Cascade` a partir do `User`
    (`UserRepository.deleteUser` apaga de verdade). Repositório com interface e Factory.
3b. **`RecoveryContactService`:** `set(userId, phone, tx?)` grava o primeiro número (já existe: 409
    `PHONE_ALREADY_SET`); `change(userId, phone, tx?)` grava o atual no histórico com `replacedAt = agora` e
    troca pelo novo, numa transação (mesmo número: 409 `PHONE_UNCHANGED`; número fora de `previousPhones` quando a
    lista, com a troca, passaria de 5: 409 `PHONE_CHANGE_LIMIT`); `read(userId)`; `previousPhones(userId, agora)` devolve os números diferentes do atual, sem
    repetição, com `replacedAt` nos últimos 30 dias; `clearStalePreviousPhones(agora)` apaga as linhas mais velhas,
    chamada pela purga diária (`PurgeDeletedRecords.ts`). Conta de funcionário:
    400 `PHONE_NOT_ALLOWED`. Quem confere senha ou código é o chamador, antes, na mesma transação.
3c. **Trilha:** `recovery_phone.set` e `recovery_phone.changed` na allowlist do `auditCanonical.ts`, só com `userId`;
    escopo da escolha 12.

### PR-2 — dados e serviço: o ciclo de vida do segundo fator e o bloqueio

4. **Schema e migration (aditiva):** `UserSecondFactor` (contrato abaixo). Migration com prólogo defensivo (SQLite não é
   transacional). Classe de purga `operacional` em `PurgeDeletedRecords.ts`.
5. **Keyring `AUTH_TOTP`** no model (`KeyringSpec`, código do 503 `second_factor_key_missing`).
6. **Camadas:** `SecondFactorRepository` (+ interface), `SecondFactorService`, Factory. Política em `UserPolicy`:
   `canManageOwnSecondFactor(actor, targetUserId)` (só a própria conta).
7. **Iniciar** — `start(actor, currentPassword, phone?)`: confere a senha, cria ou substitui a linha pendente e
   devolve `{ secret, otpauthUri, recoveryPhrase, confirmPositions }`. Já ligado: 409 `SECOND_FACTOR_ALREADY_ENABLED`.
   Dono de dados sem telefone guardado: `phone` é obrigatório e vai ao `RecoveryContactService.set` (falta: 400
   `PHONE_REQUIRED`; inválido: 400 `PHONE_INVALID`). Com telefone guardado: não pede; se vier, 409 `PHONE_ALREADY_SET`.
   Funcionário com telefone: 400 `PHONE_NOT_ALLOWED` (escolha 18).
8. **Confirmar** — `confirm(actor, code, words)`: conta a tentativa (item 9); confere as 3 palavras; confere o código;
   liga o fator, grava o contador e o resumo da frase, apaga a frase pendente, sobe a versão do token, tudo numa
   transação. Sem pendente ou pendente com mais de 900 s: 409 `SECOND_FACTOR_SETUP_EXPIRED`. Palavra errada: 400
   `RECOVERY_PHRASE_MISMATCH`, sem gastar o código. Código errado: 400 `SECOND_FACTOR_INVALID`.
9. **Bloqueio, contado antes de conferir:** toda conferência de código ou de frase faz primeiro
   `UPDATE … SET failedCount = failedCount + 1 WHERE id = :id AND failedCount < 5` (janela de 3 600 s vencida:
   `failedCount = 1, failedSince = agora`, também condicional). Zero linhas alteradas é bloqueio, sem conferir nada:
   erro `SECOND_FACTOR_LOCKED` com `retryAfterSeconds`. Acerto zera a conta. Refazer o `start` não zera. Assim uma
   rajada em paralelo nunca confere mais de 5. O serviço expõe uma função só, `countAttempt(factorId)`, usada pelos
   itens 8, 11, 22 e 23.
10. **Desligar** — `disable(actor, currentPassword)`: soft-delete, segredo e resumo apagados, versão do token sobe. O
    telefone de recuperação fica (escolha 18).
    Sem fator ligado: 409 `SECOND_FACTOR_NOT_ENABLED`.
11. **Trocar a frase** — `startPhraseChange(actor, currentPassword, code)` conta a tentativa, confere senha e código e
    grava a frase nova como pendente (a antiga segue valendo); `confirmPhraseChange(actor, words)` confere as 3
    palavras e troca o resumo. Pendente vencida: 409 `RECOVERY_PHRASE_EXPIRED`.
11a. **Trocar o telefone** — `changePhone(actor, phone, prova)`: com o fator ligado, `prova` é o código e conta a
    tentativa (item 9); sem ele, é a senha atual, no limite da escolha 15 b. Confere e chama
    `RecoveryContactService.change`, numa transação. Mesmo número: 409, sem gastar o código. A 4ª troca da conta em 24
    horas é 429 `PHONE_CHANGE_LIMIT_DAY`, também sem gastar o código (decidido pela sessão, por delegação do dono,
    22/12/2026; `BE-INCR-RECUPERAR-SENHA-brief.md`, item 35).
12. **Estado** — `status(actor)`: `{ enabled, enabledAt, recoveryPhraseCreatedAt, setupPending }`. Nunca o segredo.
13. **Trilha:** eventos `second_factor.enabled`, `second_factor.disabled`, `second_factor.recovery_phrase_changed` na
    allowlist do `auditCanonical.ts`, só com `userId`; escopo da escolha 12.

### PR-3 — rotas de ligar e desligar; o funcionário alcança

14. **DTOs Zod `.strict()`** com snapshot de shape, e os tipos gerados para a tela.
15. **`secondFactorController`** e rotas em `routes/auth.ts`: `GET /api/auth/second-factor`,
    `POST …/setup`, `POST …/confirm`, `POST …/disable`, `POST …/recovery-phrase`, `POST …/recovery-phrase/confirm`,
    e `POST /api/auth/recovery-phone` (item 11a), fora do prefixo do fator porque vale sem ele.
16. **Sessão deste aparelho:** `confirm` e `disable` regravam o cookie de sessão com a versão nova, pelo
    `sessionCookie` do BRIEF do cookie, com o mesmo prazo da sessão que substituem (molde: `userController.ts:76-89`).
17. **Erros com sessão são 400** (escolha 14), incluído `SECOND_FACTOR_LOCKED` com `retryAfterSeconds` no corpo.
18. **Limite de senha errada** (escolha 15 b) em `setup`, `disable`, `recovery-phrase`, `recovery-phone` e, no PR-8,
    `reset-request/cancel` (item 49).
19. **Funcionário alcança as rotas (A1):** a família `auth` do `MEMBER_GATE_TABLE` (`tenantMemberGate.ts:35-43`) ganha
    `GET /api/auth/second-factor` e `POST /api/auth/second-factor`, as duas por prefixo. Cobre também as rotas de
    aparelhos do PR-6. O inventário do gate (`tenantMemberGate.inventory.test.ts`) e o teste de integração ganham os
    casos. Invariante: nada sob esse prefixo aceita id de outra conta. `recovery-phone` fica fora: funcionário recebe 403.
20. **Ambiente e OpenAPI:** `AUTH_TOTP_KEYS` e `AUTH_TOTP_KEY_ACTIVE` em `server/.env.example` e no serviço `server` de
    `deploy/base/docker-compose.base.yml` (opcionais: sem elas, 503); caminhos no OpenAPI.

### PR-4 — o login pede o código; frase no login; liberação pela Luminaris e por comando

21. **Login em dois passos:** senha certa e fator ligado: `POST /api/auth/login` responde 200
    `{ secondFactorRequired: true }`, grava o cookie de desafio (com o `rememberMe` recebido) e **não** grava sessão.
    Sem fator: igual a hoje. Sem keyring e com fator ligado: o desafio sai igual; mandar
    `code` responde 503, sem contar tentativa, e mandar `recoveryPhrase` funciona.
22. **Conferir** — `POST /api/auth/login/second-factor` `{ code }` ou `{ recoveryPhrase }` (rota pública no
    `publicApiRoutes`, `auth.ts:45-46`, com a guarda de origem do BRIEF do cookie). Conta a tentativa antes (item 9).
    Código certo: grava a sessão, apaga o desafio, devolve `{ user }`. O contador do código sobe por
    `UPDATE … WHERE lastCounter < :novo`; zero linhas é recusa. A sessão sai com o prazo guardado no desafio: 30 dias
    com "lembrar-me", 24 h sem (`jwt.ts:14-17`).
23. **Frase no login:** frase certa desliga o fator (escolha 4) por
    `UPDATE … SET deletedAt = agora, … WHERE id = :id AND deletedAt IS NULL AND recoveryHash = :resumo`; uma linha
    alterada emite a sessão com a versão nova e devolve `{ user, secondFactorOffByRecovery: true }`. Zero linhas: 401
    `SECOND_FACTOR_INVALID`, igual a frase errada. Evento `second_factor.recovery_phrase_used`.
24. **Erros do passo do login:** código ou frase errados, 401 `SECOND_FACTOR_INVALID`; desafio ausente, vencido ou de
    versão antiga, 401 `SECOND_FACTOR_CHALLENGE_EXPIRED`; bloqueio, 429 `SECOND_FACTOR_LOCKED` com
    `retryAfterSeconds`. Nenhuma resposta distingue "errado" de "já usado".
25. **Liberação do funcionário pela Luminaris** — `POST /api/users/:id/second-factor/reset` `{ currentPassword }`:
    só `ADMIN`, e só sobre conta que é **funcionário ativo** (vínculo lido por `findByMemberUserId`,
    `ITenantAccessRepository.ts:14`). Política `canResetSecondFactor(actor, targetUserId, targetRole, membership)`.
    Alvo sem vínculo (dono de dados, outro `ADMIN`, `PLATFORM_ADMIN`): 409 `SECOND_FACTOR_RESET_NEEDS_REQUEST`; o
    caminho dele é o pedido com espera (PR-8). Desliga o fator do alvo e sobe a versão do token do alvo. Evento
    `second_factor.reset` com ator, alvo e `via: 'ADMIN'`. Senha do `ADMIN` errada: 400. Alvo sem fator: 409. Limite
    da escolha 15 b, por ator. A família `users` do gate segue fechada ao funcionário.
26. **Retirado daqui:** a liberação por comando foi ao PR-8 (itens 45 a 51).
27. **Log:** código errado, desafio vencido e bloqueio emitem `auth.denied` com rota e motivo, sem o que foi digitado.
28. **Invariante de sessão:** `verifyToken` de sessão recusa o token de desafio; teste prova 401 com o desafio no
    cookie de sessão e no `Authorization`.

### PR-5 — tela: passo do código no login e seção no perfil

29. **Login:** depois de `secondFactorRequired`, a mesma página troca para o passo do código: campo de 6 dígitos
    (`inputMode="numeric"`, `autocomplete="one-time-code"`), link "usar a frase de recuperação" (campo de texto, 12
    palavras), "voltar". Com `secondFactorOffByRecovery`, a tela vai ao perfil, na seção Segurança, com o aviso
    "cadastre o aparelho novo".
30. **Perfil → Segurança:** estado (ligado desde, frase criada em, telefone de recuperação com os 4 últimos dígitos);
    trocar o telefone pede o código, ou a senha se o fator está desligado. Ligar em 4 passos: senha e telefone (só o
    dono de dados sem telefone guardado vê o campo, com o texto "usado só para avisar você se alguém pedir para
    recuperar esta conta") → QR e chave em texto →
    frase de 12 palavras, numeradas, mostrada uma vez, com "copiar" e aviso de anotar em papel → digitar as 3 palavras
    pedidas e o código. A tela confere as 3 palavras antes de enviar, para erro de digitação não gastar tentativa.
    Desligar pede a senha. Trocar a frase pede senha e código, e repete o passo das 3 palavras.
31. **Usuários (só `ADMIN`):** ação "Desligar segundo fator" em `pages/users/edit/[id].tsx`, com confirmação e a senha
    de quem faz, visível só quando o alvo é funcionário. Para os outros, o texto "peça à equipe" (item 25).
    Quem informa a tela é o `GET /api/users/:id`, **só para o `ADMIN`** (`secondFactorResetAllowed`, pela mesma regra
    da liberação) — decidido pela sessão em 24/12/2026 por delegação do dono (22/12/2026: "Decide os outros por mim").
32. **Estados e textos:** carregando, erro com "tentar de novo", sem permissão (403), vazio (fator desligado); bloqueio
    mostra o tempo que falta; 503 mostra "recurso indisponível, fale com o suporte". pt e en em `common.json`.
33. **Serviço e contratos:** `my-app/lib/services/secondFactor.service.ts` sobre o `apiClient`; tipos gerados dos DTOs.

### PR-6 — lembrar este aparelho (servidor e tela)

34. **Model `UserTrustedDevice`** e migration aditiva; classe de purga `operacional`.
35. **Marcar:** `rememberDevice: true` na conferência grava o aparelho (rótulo = navegador e sistema do `User-Agent`)
    e o cookie `lumi_td`, `httpOnly`, `SameSite=Strict`, 90 dias; o servidor guarda só o SHA-256 da chave.
36. **Pular:** login com senha certa e `lumi_td` válido para aquela conta emite a sessão direto. Cookie de outra
    conta, vencido ou revogado: pede o código.
37. **Listar e revogar:** `GET /api/auth/second-factor/devices`, `POST …/devices/:id/revoke`,
    `POST …/devices/revoke-all`, só sobre os aparelhos da própria conta (id de outra conta: 404). Trocar a senha
    (`UserService.updateUserForSession`, `UserService.ts:207`), desligar o fator, usar a frase e toda liberação revogam
    todos.
38. **Funcionário (A1):** as três rotas caem no prefixo aberto no item 19; o PR traz o teste do gate que prova 200
    para o funcionário.
39. **Tela:** caixa "lembrar este aparelho por 90 dias" no passo do código; lista de aparelhos no perfil, com revogar.

### PR-7 — o dono do salão libera o funcionário (depois da UT-2.2)

40. **Rota** — `POST /api/tenant/members/:membershipId/second-factor/reset` `{ currentPassword }`, no router que a
    UT-2.2 cria.
41. **Prova de que o alvo é funcionário daquele dono, no servidor:** (a) o ator não é funcionário (`req.tenantAccess`
    ausente e vínculo nulo no estado de autenticação, `auth.ts:132-145`); (b) o vínculo é lido por
    `id = :membershipId AND tenantUserId = <id do ator>`, na consulta, não depois; (c) `status = 'ACTIVE'`. O alvo é
    o `memberUserId` desse vínculo: o cliente nunca manda id de usuário. Vínculo de outro dono ou inexistente: 404,
    a mesma resposta. Política `canResetMemberSecondFactor(actor, membership)` repete as três condições.
42. **Ninguém desliga o fator do dono por aqui:** o dono não tem vínculo em que seja `memberUserId` do próprio tenant
    (`schema.prisma:4322-4341`: `memberUserId` é único e é login exclusivo), então nenhum `membershipId` aponta para
    ele. O serviço ainda recusa `memberUserId` igual ao ator (400). O dono que perdeu o aparelho usa a frase; sem a
    frase, o pedido com espera (PR-8).
43. **Efeito e registro:** confere a senha do dono (400 `CURRENT_PASSWORD_INVALID`; limite da escolha 15 b); numa
    transação desliga o fator do funcionário, revoga os aparelhos dele e sobe a versão do token dele; evento
    `second_factor.reset` no escopo do dono, com ator, alvo e `via: 'TENANT_OWNER'`. Funcionário sem fator: 409.
44. **Tela:** ação "Desligar segundo fator" na lista de funcionários (tela da UT-5), com confirmação e a senha do dono.

### PR-8 — a equipe libera o dono: pedido com espera de 24 h (servidor)

45. **Model `SecondFactorResetRequest`** e migration aditiva (contrato abaixo). No máximo um pedido aberto por conta
    (`@@unique([userId, slot])`, rename-on-close).
46. **Abrir** — `npm run second-factor:reset -- abrir --email <conta> --operador <quem roda> --conferente <quem fez o
    vídeo> --documento <RG|CNH|PASSAPORTE|RNE|OUTRO> --video --cnpj-confere --avisei-email --avisei-telefone`. Sem
    flag nenhuma além de `--email`, o comando **só mostra** o e-mail, o telefone guardado e todos os números trocados nos
    últimos 30 dias, e sai 0 sem escrever: é onde o operador lê para quem avisar. Havendo número trocado, exige também
    `--avisei-telefones-anteriores <quantos>`, e a quantidade tem de bater com a lista na hora de gravar: se alguém
    trocou o número entre a leitura e o `abrir`, sai 2 e mostra a lista nova. Faltou flag: não escreve, sai 2. Conta inexistente: sai 1. Conta de
    funcionário: sai 5 ("libere pelo dono ou pela Luminaris"). Conta sem fator ligado ou com pedido aberto (`PENDING` e
    `expiresAt > agora`): não escreve, sai 0. **Pedido vencido** (`PENDING` e `expiresAt <= agora`): a mesma transação
    que abre o novo passa o velho para `EXPIRED`, solta o `slot` e grava `second_factor.reset_expired`. Grava o pedido `PENDING` com `availableAt = agora + 24 h` e o evento
    `second_factor.reset_requested` (`actorType: 'SYSTEM'`, operador, conferente, tipo do documento, conferências,
    sem telefone nem e-mail), na mesma transação. O fator **segue ligado**.
47. **Efetivar** — `… efetivar --pedido <id> --operador <quem roda>`: transição condicional
    `UPDATE … SET status = 'EXECUTED' WHERE id = :id AND status = 'PENDING' AND availableAt <= agora AND
    expiresAt > agora`. Uma linha: na mesma transação desliga o fator, revoga os aparelhos lembrados (ligado no PR-6, que
    entra depois), sobe a versão do token e grava `second_factor.reset` com `via: 'CLI'` e o operador. Zero linhas: não escreve e diz o motivo (antes
    das 24 h: sai 4; cancelado ou já efetivado: sai 0; vencido: sai 0 e diz "venceu, abra outro"). O operador de `efetivar` pode ser outro; os dois ficam
    registrados.
48. **Cancelar pela equipe** — `… cancelar --pedido <id> --operador <quem roda> --motivo <texto curto>`:
    `PENDING → CANCELLED`, condicional; evento `second_factor.reset_cancelled` com `via: 'CLI'`.
49. **Cancelar por quem está na conta** — `POST /api/auth/second-factor/reset-request/cancel` `{ currentPassword }`:
    qualquer sessão válida da conta cancela o pedido aberto dela (`via: 'SESSION'`). Senha errada conta no
    limite da escolha 15 b. Sem pedido aberto, ou já vencido: 409 `SECOND_FACTOR_RESET_REQUEST_NOT_FOUND`. Cai no prefixo aberto ao funcionário (item 19) e age só sobre a
    própria conta.
50. **Entrou com o código no meio da espera:** conferência certa de código ou de frase no login (itens 22 e 23)
    cancela o pedido aberto na mesma transação (`via: 'LOGIN'`). Quem tem o aparelho não precisa da liberação; se o
    pedido era de um impostor, o dono verdadeiro o derruba só por entrar. Login que pula o código por aparelho
    lembrado (PR-6) **não** cancela sozinho: a pessoa vê o aviso (item 51 e PR-9) e decide.
    Todo caminho que desliga o fator (`disable`, frase no login, liberação pela Luminaris) fecha o pedido aberto na
    mesma transação (`via: 'DISABLED'`; a frase, `'LOGIN'`), para um pedido antigo não desligar um fator ligado depois
    (decidido pela sessão por delegação do dono, 22/12/2026: "Decide os outros por mim"; `L-20261224-122125-94e3`).
51. **Estado:** `GET /api/auth/second-factor` ganha `resetRequest: { requestedAt, availableAt } | null`, sem nomes da
    equipe; pedido vencido devolve `null`. DTO e snapshot atualizados; os eventos `reset_requested`, `reset_cancelled` e
    `reset_expired` entram na allowlist do `auditCanonical.ts`.

### PR-9 — tela: aviso do pedido de liberação

52. **Aviso:** com `resetRequest` preenchido, toda página logada mostra uma faixa: "A equipe recebeu um pedido para
    desligar o segundo fator desta conta. Vale a partir de <data e hora>. Não foi você? Cancele." O botão pede a senha
    e chama o item 49. Estados: carregando, erro com "tentar de novo". pt e en.

## Critérios de aceite (DoR)

1. **Dado** um usuário sem fator, **quando** inicia com a senha certa e confirma com as 3 palavras pedidas e o código
   do segredo devolvido, **então** o fator fica ligado, as outras sessões da conta passam a responder 401 e este
   aparelho segue logado — *Verificação:* `*.integration.test.ts`
2. **Dado** um usuário com fator ligado, **quando** faz login com a senha certa, **então** a resposta é 200 com
   `secondFactorRequired: true`, sem cookie de sessão, e `GET /api/auth/me` responde 401 — *Verificação:*
   `*.acceptance.test.ts`
3. **Dado** o desafio válido, **quando** envia o código do passo atual, **então** recebe a sessão; **quando** envia o
   mesmo código de novo em outro login dentro dos mesmos 30 s, **então** recebe 401 `SECOND_FACTOR_INVALID` —
   *Verificação:* `*.integration.test.ts`
4. **Dado** 5 códigos errados em menos de 3 600 s no passo do login, **quando** envia o 6º, mesmo certo, **então**
   recebe 429 `SECOND_FACTOR_LOCKED` com `retryAfterSeconds` maior que zero e nenhuma sessão; **quando** envia a frase
   certa no lugar, **então** recebe o mesmo 429 — *Verificação:* `*.integration.test.ts`
5. **Dado** a conta bloqueada e uma sessão válida dela, **quando** chama `recovery-phrase` com senha e código certos,
   **então** recebe 400 `SECOND_FACTOR_LOCKED` com `retryAfterSeconds`, e `GET /api/auth/me` segue 200 —
   *Verificação:* `*.integration.test.ts`
6. **Dado** o desafio válido, **quando** envia a frase certa escrita com maiúsculas, acento e dois espaços entre
   palavras, **então** recebe a sessão com `secondFactorOffByRecovery: true`, o estado passa a `enabled: false`, e a
   mesma frase num login seguinte não é mais pedida nem aceita — *Verificação:* `*.integration.test.ts`
7. **Dado** duas conferências simultâneas com a mesma frase certa, **quando** as duas chegam, **então** exatamente uma
   recebe sessão e a outra 401 — *Verificação:* `*.integration.test.ts`
8. **Dado** o servidor sem `AUTH_TOTP_KEYS`, **quando** um usuário com fator ligado acerta a senha e
   manda o código, **então** a resposta é 503, nenhuma sessão é emitida e nenhuma tentativa é contada; **quando** manda
   a frase certa, **então** entra e o fator é desligado — *Verificação:* `*.integration.test.ts`
9. **Dado** um `USER` comum, **quando** chama `POST /api/users/:id/second-factor/reset` de outra conta, **então**
   recebe 403 e o fator do alvo segue ligado; **dado** um `ADMIN` com a própria senha e o alvo funcionário ativo,
   **então** o fator do alvo é desligado e as sessões do alvo respondem 401; **dado** o alvo dono de dados (sem
   vínculo) ou `PLATFORM_ADMIN`, **então** 409 `SECOND_FACTOR_RESET_NEEDS_REQUEST` e o fator segue ligado —
   *Verificação:* `*.integration.test.ts`
10. **Dado** o token do cookie de desafio, **quando** é apresentado como sessão (cookie de sessão ou `Authorization`),
    **então** a resposta é 401 — *Verificação:* `*.integration.test.ts`
11. **Dado** duas conferências simultâneas com o mesmo código válido, **quando** as duas chegam, **então** exatamente
    uma recebe sessão — *Verificação:* `*.integration.test.ts`
12. **Dado** a conta com zero erro na janela, **quando** chegam 10 conferências erradas ao mesmo tempo, **então** no
    máximo 5 recebem 401 e as outras recebem 429, e `failedCount` termina em 5 — *Verificação:*
    `*.integration.test.ts`
13. **Dado** um funcionário ativo de um tenant, **quando** consulta o estado, inicia e confirma o fator, entra com
    senha e código e depois desliga com a própria senha, **então** cada passo responde 2xx (hoje o gate responde 403
    `MEMBER_ROUTE_NOT_ENABLED`); **quando** chama a liberação de outra conta, **então** recebe 403 — *Verificação:*
    `*.integration.test.ts`
14. **Dado** um funcionário ativo com um aparelho lembrado, **quando** lista os próprios aparelhos e revoga um,
    **então** as duas respostas são 2xx e o próximo login naquele aparelho pede o código; **quando** manda o id de um
    aparelho de outra conta, **então** recebe 404 — *Verificação:* `*.integration.test.ts`
15. **Dado** um aparelho lembrado, **quando** a senha da conta é trocada, **então** o próximo login naquele aparelho
    volta a pedir o código — *Verificação:* `*.integration.test.ts`
16. **Dado** login com `rememberMe: true` e fator ligado, **quando** o código é aceito, **então** o cookie de sessão sai
    com `Max-Age` de 2 592 000 s; **dado** `rememberMe` ausente, **então** 86 400 s — *Verificação:*
    `*.integration.test.ts`
17. **Dado** o dono A com o funcionário X ativo e o dono B com o funcionário Y, **quando** A chama a liberação com o
    vínculo de X e a própria senha, **então** o fator de X é desligado, as sessões de X respondem 401 e a trilha de A
    ganha `second_factor.reset` com `via: 'TENANT_OWNER'`; **quando** A manda o vínculo de Y, **então** 404 e o fator
    de Y segue ligado; **quando** o funcionário X chama a rota com o vínculo de um colega, **então** 403 —
    *Verificação:* `*.integration.test.ts`
18. **Dado** uma conta com fator ligado, **quando** a equipe roda `abrir` com todas as conferências, **então** nasce
    um pedido `PENDING` com `availableAt` 86 400 s à frente, a trilha ganha `second_factor.reset_requested`, e o login
    da conta **ainda pede o código**; **quando** falta `--avisei-telefone`, **então** sai 2 e nada é escrito —
    *Verificação:* `*.integration.test.ts`
19. **Dado** uma frase nova pendente, **quando** a pessoa ainda não confirmou as 3 palavras, **então** a frase antiga
    segue aceita no login e a nova não; **quando** confirma, **então** inverte — *Verificação:*
    `*.integration.test.ts`
20. **Dado** um pedido aberto há 23 h 59 min, **quando** a equipe roda `efetivar`, **então** sai 4 e o fator segue
    ligado; **dado** 24 h completas, **então** o fator é desligado, as sessões da conta respondem 401 e a trilha ganha
    `second_factor.reset` com `via: 'CLI'`; **quando** `efetivar` roda de novo, **então** nada é escrito e sai 0 —
    *Verificação:* `*.integration.test.ts` (relógio injetado)
21. **Dado** um pedido aberto, **quando** a conta entra com senha e código certos, **então** o pedido passa a
    `CANCELLED` com `via: 'LOGIN'` e um `efetivar` posterior, mesmo depois das 24 h, não desliga o fator —
    *Verificação:* `*.integration.test.ts`
22. **Dado** um pedido aberto e uma sessão válida da conta, **quando** chama o cancelamento com a própria senha,
    **então** o pedido é cancelado e `resetRequest` volta a `null`; **dado** dois `efetivar` ao mesmo tempo depois das
    24 h, **então** exatamente um grava `second_factor.reset` — *Verificação:* `*.integration.test.ts`
23. **Dado** um pedido aberto, **quando** a equipe roda `abrir` de novo para a mesma conta, **então** nenhum pedido
    novo nasce e o prazo do primeiro não muda — *Verificação:* `*.integration.test.ts`
24. **Dado** um dono de dados sem fator, **quando** inicia com a senha e o telefone `(11) 98888-7777` e confirma,
    **então** o estado traz `phoneLast4: "7777"` e nenhuma resposta, evento ou linha de log traz `11988887777`;
    **quando** desliga o fator e liga de novo, **então** o telefone continua guardado e o `setup` não o pede; **quando**
    a conta é apagada, **então** a linha do telefone some — *Verificação:*
    `*.integration.test.ts`
25. **Dado** o fator ligado, **quando** troca o telefone com o código certo, **então** `phoneLast4` muda, a trilha
    ganha `recovery_phone.changed` só com `userId`, e `abrir` nos 30 dias seguintes mostra os dois números e sai
    2 sem `--avisei-telefones-anteriores 1`; **dado** o número A trocado por X no dia 1 e por Y no dia 2, **quando** a
    equipe roda `abrir` no dia 3, **então** a saída mostra Y, X e A, e `--avisei-telefones-anteriores 1` sai 2 sem gravar;
    **dado** o dia 31 mais 1 h (relógio injetado, purga já rodada), **então** A sumiu da lista e X continua; **dado** o
    número A trocado 5 vezes no mesmo dia (X1 a X5), **então** um 6º número novo responde 409 `PHONE_CHANGE_LIMIT`, a
    volta para A é aceita, `abrir` mostra A e os cinco X, e outro número novo segue em 409 — *Verificação:*
    `*.integration.test.ts`
26. **Dado** um dono de dados, **quando** inicia sem telefone, **então** 400 `PHONE_REQUIRED`; com 9 dígitos, 400
    `PHONE_INVALID`; **quando** troca o telefone com código errado, **então** 400 `SECOND_FACTOR_INVALID`, o número
    não muda e a tentativa conta no bloqueio; **dado** o fator desligado, **quando** troca com a senha certa, **então**
    muda, com a senha errada, 400 `CURRENT_PASSWORD_INVALID`; **dado** um funcionário, **quando** inicia com telefone, **então** 400
    `PHONE_NOT_ALLOWED`, e sem telefone liga normalmente; `abrir` para a conta dele sai 5 — *Verificação:*
    `*.integration.test.ts`
27. **Dado** um pedido com 168 h e 1 s depois de liberado (relógio injetado), **quando** chama o estado, **então**
    `resetRequest` é `null`; **quando** roda `efetivar`, **então** nada muda e a saída diz que venceu; **quando** roda
    `abrir` com todas as conferências, **então** o velho fica `EXPIRED`, a trilha ganha `second_factor.reset_expired` e
    nasce um pedido novo com 24 h de espera, sem ninguém rodar `cancelar`; dois `abrir` ao mesmo tempo deixam um só
    aberto — *Verificação:* `*.integration.test.ts`

- [ ] `lib/totp.ts` devolve os códigos dos vetores de teste da RFC 6238 (SHA-1) e recusa código fora da janela de 30 s
  para trás e para frente — *Verificação:* `*.test.ts`
- [ ] `lib/recoveryPhrase.ts` reproduz os vetores do BIP-39 (entropia → índices), recusa frase de 11 palavras, palavra
  fora da lista e conferência errada, e aceita maiúscula, acento e espaço a mais — *Verificação:* `*.test.ts`
- [ ] O segredo e a frase só aparecem na resposta do `setup` (e a frase nova, na de `recovery-phrase`); nunca em outra
  resposta, em log ou na trilha (teste varre as respostas e o payload dos eventos) — *Verificação:*
  `*.integration.test.ts`
- [ ] Depois do `confirm`, a coluna da frase pendente está vazia e só o resumo existe — *Verificação:*
  `*.integration.test.ts`
- [ ] Senha errada em `setup`, `disable`, `recovery-phrase`, no cancelamento do pedido e nas duas liberações responde 400
  `CURRENT_PASSWORD_INVALID`, nada muda e a sessão segue válida (`GET /api/auth/me` 200 em seguida); a 6ª errada em
  3 600 s responde 429; de 10 senhas erradas enviadas ao mesmo tempo, no máximo 5 respondem 400 — *Verificação:*
  `*.integration.test.ts`
- [ ] Palavra errada no `confirm` responde 400 `RECOVERY_PHRASE_MISMATCH` e o mesmo código ainda é aceito na tentativa
  seguinte; código errado responde 400 `SECOND_FACTOR_INVALID`; código errado no passo do login responde 401 e a tela
  não dispara "sessão expirada" — *Verificação:* `*.integration.test.ts` e `vitest`
- [ ] O pedido de liberação e os eventos dele não guardam número de documento, CNPJ, imagem nem texto livre além do
  motivo do cancelamento (teste lista as colunas do model e as chaves do payload) — *Verificação:*
  `*.integration.test.ts`
- [ ] Com pedido aberto, a faixa de aviso aparece em página logada, mostra data e hora e cancela com a senha; sem
  pedido, não aparece — *Verificação:* `vitest`
- [ ] `confirm` sem `setup` antes, ou 901 s depois dele, responde 409; `setup` com fator já ligado responde 409;
  liberação de id que não existe responde 404 — *Verificação:* `*.integration.test.ts`
- [ ] Passo do código no login: campo recebe foco, Enter envia, erro aparece junto do campo e é lido por leitor de tela
  (`role="alert"`), "voltar" retorna à senha — *Verificação:* `vitest`
- [ ] Seção Segurança do perfil mostra os quatro estados (vazio, carregando, erro com "tentar de novo", sem permissão)
  e a frase só uma vez: recarregar a página não a traz de volta — *Verificação:* `vitest`
- [ ] Telas novas usáveis a 375 px de largura e só com Tab, Shift+Tab, Enter e Esc
  (`docs/plano/destino/14-requisitos-nao-funcionais-do-estado-completo.md:20,32`) — *Verificação:* `runbook-tela`
- [ ] Todas as chaves novas existem em `pt` e `en` (paridade i18n) — *Verificação:* `vitest`
- [ ] **Não funcional:** no máximo 5 conferências erradas por conta a cada 3 600 s; código aceito só dentro de 30 s do
  relógio do servidor; frase com 128 bits de entropia; desafio vale 300 s e frase pendente 900 s; liberação pela equipe nunca antes de 86 400 s da abertura; cada número trocado avisado por 2 592 000 s; no máximo 5 números trocados na lista desse prazo; medido nos testes
  dos critérios 4, 12, 20, 25 e 27, do `totp` e do `recoveryPhrase` — *Verificação:* `*.integration.test.ts`

### Bordas, por contrato

| Borda | Resposta |
|---|---|
| Dado antigo | Conta sem linha de fator = fator desligado; login igual a hoje. Nenhuma conta muda na migration. |
| Vazio | Estado de quem nunca ligou: `{ enabled: false, enabledAt: null, recoveryPhraseCreatedAt: null, setupPending: false, phoneLast4: null }`. Funcionário com fator ligado: `phoneLast4: null`. Lista de aparelhos vazia: `[]`. |
| Repetição | `setup` repetido troca o segredo e a frase pendentes; não zera o bloqueio. `confirm` repetido: 409. `disable` sem fator: 409. Liberação sobre conta sem fator: 409 na rota; o comando não escreve e sai 0. `abrir` com pedido já aberto: não escreve; com pedido vencido: fecha o velho e abre outro (item 46). `efetivar` ou `cancelar` repetidos: não escrevem. |
| Concorrência | Mesmo código em dois pedidos: vence o primeiro `UPDATE` do contador (critério 11). Mesma frase em dois pedidos: vence o primeiro `UPDATE` condicional (critério 7). Dois `confirm`: a unicidade `(userId, slot)` e o `UPDATE … WHERE enabledAt IS NULL` deixam um. Troca de senha entre a senha e o código: o desafio carrega a versão do token e é recusado (401). Liberação enquanto o alvo confere um código: a conferência perde a linha (`deletedAt`) e responde 401. Dois `efetivar`, ou `efetivar` contra `cancelar` ou contra um login com código: vence a primeira transição condicional sobre `status = 'PENDING'`; a outra não escreve. Dois `abrir`: a unicidade `(userId, slot)` deixa um. |
| Falha externa | Não há serviço externo. Sem keyring: 503 ao ligar e ao conferir código; a frase funciona; nunca pula o fator. Banco indisponível: 500, sem sessão. |
| Uso errado | `code` e `recoveryPhrase` juntos ou nenhum: 400. Código que não é 6 dígitos: 400. `words` sem as 3 posições pedidas: 400. Com sessão, todo erro de negócio é 400. No passo do login: 401 ou 429 (item 24). Id inexistente nas liberações: 404. |
| Quem pode | Rotas sob `/api/auth/second-factor`: só a própria conta, logada, dono ou funcionário ativo (item 19). Liberação em `/api/users/:id`: só `ADMIN` (Luminaris), e só de funcionário ativo. Liberação em `/api/tenant/members/:id`: só o dono daquele vínculo (item 41). Dono de dados, `ADMIN` e `PLATFORM_ADMIN` sem aparelho e sem frase: só pelo pedido com espera, aberto e efetivado por quem tem acesso ao servidor. Cancelar o pedido: qualquer sessão da própria conta, ou a equipe. |
| Multiunidade | Não se aplica: o fator é da pessoa, não da unidade. A trilha usa `unitId` fixo (escolha 12). |
| Contagem | Toda conferência de código ou de frase conta **antes** de ser conferida, de qualquer IP, com ou sem sessão (item 9). Recomeça no acerto ou 3 600 s depois da primeira da janela. Senha errada nas rotas com senha: 5 por usuário em 3 600 s, em memória; recomeça com a janela ou com o reinício do processo. O limite por IP do login (`routes/auth.ts:8`) segue valendo por cima. |
| Limite que recusa | 5 conferências por 3 600 s recusam (`SECOND_FACTOR_LOCKED`: 400 com sessão, 429 no login). 5 senhas erradas por 3 600 s recusam (429). As 24 h do pedido recusam (`efetivar` sai 4). Nenhum limite é só impresso. |
| Efeito ao lado | `SecondFactorService` é o único que escreve os dois models, a versão do token (pelo `UserRepository`) e os eventos. Os cookies saem do `sessionCookie`. Quem sabe a senha pode bloquear o código da conta por até 3 600 s errando 5 vezes: é o preço do limite por conta. |
| Formato gravado | Eventos `second_factor.*`, payload `{ userId, via?, operador?, conferente?, documento?, conferencias?, pedidoId? }`, nunca telefone nem e-mail. Telefone: só dígitos, 10 ou 11. Cookies `lumi_mfa` e `lumi_td`. Resumo da frase: SHA-256 em hexadecimal das 12 palavras normalizadas, unidas por um espaço. |

### Contratos (esboço)

```prisma
model UserSecondFactor {
  id                        String    @id @default(cuid())
  userId                    String
  user                      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  slot                      String    @default("active") // rename-on-delete: "deleted:<id>"
  secret                    Bytes     // secretBox: iv ‖ tag ‖ ct, AAD = id; vazio depois de desligado
  keyVersion                Int
  enabledAt                 DateTime? // null = pendente de confirmação
  lastCounter               Int?
  failedCount               Int       @default(0)
  failedSince               DateTime?
  recoveryHash              String?   // SHA-256 da frase em uso; null se pendente ou desligado
  recoveryCreatedAt         DateTime?
  pendingRecovery           Bytes?    // frase nova cifrada, AAD = id + ":frase"; apagada ao confirmar ou vencer
  pendingRecoveryKeyVersion Int?
  pendingRecoveryHash       String?
  pendingPositions          String?   // "3,7,11"
  pendingRecoveryAt         DateTime? // vale 900 s
  deletedAt                 DateTime?
  createdAt                 DateTime  @default(now())
  updatedAt                 DateTime  @updatedAt
  @@unique([userId, slot])
}
model UserRecoveryContact { // PR-1b; lido também pelo nó RECUPERAR-SENHA
  userId         String    @id
  user           User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  phone          String    // 10-11 dígitos
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
  history        UserRecoveryPhoneHistory[]
}
model UserRecoveryPhoneHistory { // PR-1b; uma linha por número trocado
  id         String              @id @default(cuid())
  userId     String
  contact    UserRecoveryContact @relation(fields: [userId], references: [userId], onDelete: Cascade)
  phone      String              // o número que deixou de valer
  replacedAt DateTime            // some 30 dias depois, pela purga diária
  @@index([userId, replacedAt])
}
model SecondFactorResetRequest { // PR-8
  id          String    @id @default(cuid())
  userId      String
  user        User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  slot        String    @default("open") // rename-on-close: "closed:<id>"
  status      String    // PENDING | EXECUTED | CANCELLED | EXPIRED
  requestedBy String    // operador que abriu (pessoa da equipe)
  verifiedBy  String    // quem fez a chamada de vídeo
  documentType String   // RG | CNH | PASSAPORTE | RNE | OUTRO — só o tipo
  checks      String    // "video,documento_com_foto,cnpj_confere,aviso_email,aviso_telefone"
  availableAt DateTime  // criação + 24 h
  expiresAt   DateTime  // availableAt + 168 h
  closedAt    DateTime?
  closedBy    String?   // operador, "SESSION" ou "LOGIN"
  closeReason String?   // motivo da equipe, ou SESSION | LOGIN | DISABLED; o texto da equipe não vai à trilha
  createdAt   DateTime  @default(now())
  @@unique([userId, slot])
}
model UserTrustedDevice { // PR-6
  id        String    @id @default(cuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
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
const Phone = z.string().min(8).max(20).transform((v) => normalizePhone(v.trim())).refine((v) => PHONE_RE.test(v));
export const SecondFactorSetupSchema = z.object({ currentPassword: z.string().min(1), phone: Phone.optional() }).strict();
export const RecoveryPhoneSchema = z.object({
  phone: Phone, code: z.string().regex(/^\d{6}$/).optional(), currentPassword: z.string().min(1).optional(),
}).strict().refine((d) => Boolean(d.code) !== Boolean(d.currentPassword), { message: 'code ou currentPassword, um só' });
const Code = z.string().regex(/^\d{6}$/);
const Words = z.array(z.object({ position: z.number().int().min(1).max(12), word: z.string().min(1).max(32) }).strict()).length(3);
const PhraseOnce = { recoveryPhrase: z.array(z.string()).length(12), confirmPositions: z.array(z.number().int()).length(3) };

export const SecondFactorSetupResponse = z.object({ secret: z.string(), otpauthUri: z.string(), ...PhraseOnce }).strict();
export const SecondFactorConfirmSchema = z.object({ code: Code, words: Words }).strict();
export const SecondFactorConfirmResponse = z.object({ enabledAt: z.string() }).strict();
export const SecondFactorStatus = z.object({
  enabled: z.boolean(), enabledAt: z.string().nullable(),
  recoveryPhraseCreatedAt: z.string().nullable(), setupPending: z.boolean(),
  phoneLast4: z.string().length(4).nullable(),
  resetRequest: z.object({ requestedAt: z.string(), availableAt: z.string() }).strict().nullable(), // PR-8
}).strict();
export const RecoveryPhraseChangeSchema = z.object({ currentPassword: z.string().min(1), code: Code }).strict();
export const RecoveryPhraseChangeResponse = z.object(PhraseOnce).strict();
export const RecoveryPhraseConfirmSchema = z.object({ words: Words }).strict();
export const SecondFactorResetSchema = Password; // ADMIN e dono do tenant

export const LoginSecondFactorSchema = z.object({
  code: Code.optional(),
  recoveryPhrase: z.string().min(1).max(400).optional(),
  rememberDevice: z.boolean().optional(), // PR-6
}).strict().refine((d) => Boolean(d.code) !== Boolean(d.recoveryPhrase), { message: 'code ou recoveryPhrase, um só' });
export const LoginResponse = z.union([
  z.object({ user: UserReadSchema }).strict(),
  z.object({ user: UserReadSchema, secondFactorOffByRecovery: z.literal(true) }).strict(),
  z.object({ secondFactorRequired: z.literal(true) }).strict(),
]);

// Erros. Corpo: { code, message, retryAfterSeconds? }
// com sessão (sempre 400): CURRENT_PASSWORD_INVALID | SECOND_FACTOR_INVALID | RECOVERY_PHRASE_MISMATCH
//                          | SECOND_FACTOR_LOCKED { retryAfterSeconds } | PHONE_REQUIRED | PHONE_INVALID | PHONE_NOT_ALLOWED
// com sessão (409): SECOND_FACTOR_ALREADY_ENABLED | SECOND_FACTOR_NOT_ENABLED | SECOND_FACTOR_SETUP_EXPIRED
//                   | RECOVERY_PHRASE_EXPIRED | PHONE_UNCHANGED | PHONE_ALREADY_SET | PHONE_CHANGE_LIMIT | SECOND_FACTOR_RESET_NEEDS_REQUEST | SECOND_FACTOR_RESET_REQUEST_NOT_FOUND
// com sessão (429): limite de senha errada (escolha 15 b)
// no passo do login: 401 SECOND_FACTOR_INVALID | SECOND_FACTOR_CHALLENGE_EXPIRED · 429 SECOND_FACTOR_LOCKED { retryAfterSeconds }
// os dois: 503 second_factor_key_missing (ligar e conferir código; a frase não depende da chave)
```

### Testes-guarda que falhariam hoje

Nenhum existe hoje. Em `server/src/lib/__tests__/`: `totp.test.ts`, `recoveryPhrase.test.ts`. Em
`server/src/features/users/__tests__/`: `recoveryContact.integration` (24 a 26, parte do dado), `secondFactorService.integration` (1, 5, 12, 19, 24 a 26),
`secondFactorCadastro.integration` (1, 5, 8 e os erros, pelas rotas), `secondFactorLogin.acceptance` (2 a 4, 6, 10,
16), `secondFactorParalelo.integration` (7, 11, 12), `secondFactorReset.integration` (9, 17). Em `server/src/jobs/__tests__/`:
`resetSecondFactorCli.integration` (18, 20 a 23, 25, 27). Os dois testes do `tenantMemberGate` ganham os casos dos critérios 13
e 14 (hoje 403). Em `my-app/__tests__/users/`: `loginSegundoFator`, `perfilSeguranca`, `avisoPedidoLiberacao`.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| PR-1 | 1–3 | são funções puras, com vetores públicos | `npx jest src/lib/__tests__/totp.test.ts src/lib/__tests__/recoveryPhrase.test.ts --selectProjects unit`; invariantes: nenhuma dependência nova no `server/package.json`; a lista tem 2 048 palavras e o SHA-256 fixo; nada importa essas funções ainda | fecha ao abrir o PR |
| PR-1b | 3a–3c | o telefone é um dado da conta, com vida própria | critérios 24 a 26, parte do dado; `npx jest src/features/users/__tests__/recoveryContact.integration.test.ts --runInBand`; invariantes: nenhuma resposta que devolve o usuário traz o número; o número nunca entra em evento nem em log; apagar a conta apaga a linha e o histórico; uma segunda troca não apaga o rastro da primeira | fecha ao abrir o PR |
| PR-2 | 4–13 | ligar, trocar a frase, desligar e bloquear são o ciclo de vida de uma linha | critérios 1, 5, 12 e 19 pelo serviço; `npx jest src/features/users/__tests__/secondFactorService.integration.test.ts --runInBand`; invariantes: a contagem vem antes da conferência em todo caminho; depois do `confirm` só o resumo da frase existe; desligar não apaga o telefone; sem keyring, 503; nenhuma rota nova; o login não muda | fecha ao abrir o PR |
| PR-3 | 14–20 | as rotas, o gate do funcionário e os códigos de erro se provam pela API | critérios 1, 5, 8 (parte de ligar) e 13 (ligar e desligar); `npx jest src/features/users/__tests__/secondFactorCadastro.integration.test.ts --runInBand` e `npx jest src/middleware/__tests__/tenantMemberGate --runInBand`; invariantes: com sessão nenhum erro de negócio é 401; segredo e frase só na resposta do `setup`; nada sob `/api/auth/second-factor` aceita id de outra conta | fecha ao abrir o PR |
| PR-4 | 21–28 | o passo do login, a frase e as liberações decidem quem entra | critérios 2 a 4, 6 a 11 e 16; `npx jest src/features/users/__tests__/secondFactorLogin.acceptance.test.ts --runInBand`; invariantes: conta sem fator loga como antes; desafio nunca vale como sessão; nenhuma resposta distingue "errado" de "já usado"; `ADMIN` nunca desliga na hora o fator de quem não é funcionário | fecha ao abrir o PR |
| PR-5 | 29–33 | as telas consomem os PRs do servidor | `npx vitest run __tests__/users`; build de produção (tela com `withAuth`); paridade pt/en; a frase some ao recarregar | fecha ao abrir o PR |
| PR-6 | 34–39 | lembrar aparelho é um recurso inteiro, do model à tela | critérios 14 e 15; cookie de outra conta não pula o código; revogar um não revoga os outros; funcionário lista e revoga os próprios; `efetivar` (PR-8) revoga os aparelhos da conta | fecha ao abrir o PR |
| PR-7 | 40–44 | a liberação pelo dono depende do vínculo e da tela de funcionários | critério 17; `npx jest src/features/users/__tests__/secondFactorReset.integration.test.ts --runInBand`; invariantes: o id de usuário nunca vem do cliente; vínculo de outro dono responde 404; funcionário com qualquer permissão recebe 403 | fecha ao abrir o PR |
| PR-8 | 45–51 | abrir, esperar, efetivar e cancelar são a vida de um pedido | critérios 18, 20 a 23, 25 e 27; `npx jest src/jobs/__tests__/resetSecondFactorCli.integration.test.ts --runInBand`; invariantes: nenhum caminho desliga o fator antes de `availableAt`; toda transição parte de `PENDING` por `UPDATE` condicional; o pedido não guarda número de documento, CNPJ, telefone nem imagem; abrir exige as declarações de aviso, incluída a de todo número trocado nos últimos 30 dias; pedido vencido nunca impede abrir outro | fecha ao abrir o PR |
| PR-9 | 52 | a faixa só existe com o estado do PR-8 e a tela do PR-5 | `npx vitest run __tests__/users/avisoPedidoLiberacao.test.tsx`; paridade pt/en; sem pedido, a faixa não aparece | fecha ao abrir o PR |

Entre o PR-3 e o PR-4 a API deixa ligar um fator que o login ainda não pede. Não quebra a `main`: não há tela até o
PR-5, então ninguém liga. Por isso não é preciso `integration/<nome>`. O PR-5 só entra depois do PR-4 **e do PR-8**:
a tela não vai ao ar sem a saída para quem perder o aparelho e a frase.

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (login e acesso; o PR-1b, o PR-2, o PR-6 e
o PR-8 trazem migration).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| PR-1 | `dev/segundo-fator-libs` | nenhuma (arquivos novos em `server/src/lib/`) | nenhuma | 6 arquivos, ~350 linhas; a lista de palavras (2 048 linhas) é gerada por cópia e não conta | nada muda para quem usa | `git revert`; nada importa os arquivos |
| PR-1b | `dev/telefone-recuperacao` | conferir `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `PurgeDeletedRecords.ts` | nenhuma | 10 arquivos, ~430 linhas (11 se `lib/phone.ts` nascer) | nada muda para quem usa; destrava também o nó `RECUPERAR-SENHA` | `git revert`; migration aditiva: as duas tabelas ficam órfãs e vazias |
| PR-2 | `dev/segundo-fator-servico` | conferir `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `PurgeDeletedRecords.ts`, `UserPolicy.ts` | PR-1 e PR-1b | 13 arquivos, ~740 linhas | nada muda para quem usa | `git revert`; migration aditiva: a tabela fica órfã e vazia |
| PR-3 | `dev/segundo-fator-rotas` | conferir `routes/auth.ts`, `tenantMemberGate.ts`, `docker-compose.base.yml` | PR-2; PR-1 do BRIEF do cookie na `main` (`sessionCookie`) | 13 arquivos, ~600 linhas (OpenAPI e tipos gerados não contam) | nada muda na tela; DevOps provisiona `AUTH_TOTP_KEYS` | `git revert`; as rotas somem e nenhuma linha foi ligada sem tela |
| PR-4 | `dev/segundo-fator-login` | conferir `authController.ts`, `routes/auth.ts`, `routes/users.ts`, `middleware/auth.ts`, `jwt.ts` | PR-3; PR-3 do BRIEF do cookie na `main` | 14 arquivos, ~750 linhas | quem tiver fator ligado pela API passa a receber o desafio | `git revert`; o login volta a um passo e as linhas de fator ficam sem efeito |
| PR-5 | `dev/segundo-fator-tela` | conferir `my-app/pages/users/**`, `common.json` | PR-4 e PR-8 | 14 arquivos, ~780 linhas; dependência nova `qrcode` | o usuário liga o fator no perfil | `git revert`; quem ligou segue recebendo o desafio sem tela: reverter junto o PR-4, ou liberar: funcionário pela Luminaris (item 25), dono pelo pedido do PR-8 |
| PR-6 | `dev/segundo-fator-aparelho` | conferir `schema.prisma`, `UserService.ts`, `tenantMemberGate.integration.test.ts` | PR-5 | 14 arquivos, ~600 linhas | caixa "lembrar este aparelho" e lista no perfil | `git revert`; migration aditiva; os cookies `lumi_td` passam a ser ignorados |
| PR-7 | `dev/segundo-fator-dono-libera` | conferir o router e a tela de funcionários da UT-2.2 e da UT-5 | PR-4; UT-2.2 e a tela de funcionários (UT-5) na `main` | 9 arquivos, ~400 linhas | o dono desliga o fator do funcionário na lista da equipe | `git revert`; a liberação volta a ser só da Luminaris |
| PR-8 | `dev/segundo-fator-pedido-liberacao` | conferir `schema.prisma`, `auditCanonical.ts`, `routes/auth.ts`, `server/package.json` | PR-4 | 14 arquivos, ~730 linhas | a equipe passa a ter o comando `second-factor:reset`; o roteiro humano de vídeo e documento precisa existir antes do primeiro uso | `git revert`; migration aditiva; pedidos abertos ficam sem efeito |
| PR-9 | `dev/segundo-fator-aviso-pedido` | conferir `my-app/features/users/security/**`, `common.json` | PR-5 e PR-8 | 6 arquivos, ~200 linhas | quem está logado vê o pedido de liberação e pode cancelar | `git revert`; o cancelamento segue pela equipe e pelo login com código |

## Forks

| Fork | Pergunta | Opções | Decisão | Fonte | Status |
|---|---|---|---|---|---|
| **F-2F-1** | Obrigatório para quem? | (a) ninguém: cada um liga o seu; (b) dono e administradores; (c) todos | **(a)** | Odoo `res_users.py` (consulta herdada) | **RESPONDIDO — D-2026-12-03-ODOO** |
| **F-2F-2** | Funcionário perdeu o aparelho: quem desliga o fator dele? | (a) só a Luminaris (`ADMIN`); (b) a Luminaris e o dono do salão sobre os próprios funcionários; (c) só o suporte, por comando | **(b)** | dono, chat, 22/12/2026, 3º questionário: "Dono do salão e Luminaris (Recomendado)" :: "O dono libera só os próprios funcionários, confirmando com a senha dele, e fica registrado quem fez. A Luminaris também pode. Evita um chamado a cada celular perdido." | **RATIFICADO** |
| **F-2F-3** | Lembrar aparelho? | (a) sim, 90 dias, revogado na troca de senha; (b) não | **(a)** | Odoo `controllers/home.py` (consulta herdada) | **RESPONDIDO — D-2026-12-03-ODOO** |
| **F-2F-4** | Ter códigos de recuperação? | as opções eram (a) 10 códigos de uso único e (b) nenhum | **fora das opções:** "Código igual carteira crypto" (texto livre do dono). **Leitura da sessão, a confirmar:** uma frase de 12 palavras, mostrada uma vez ao ligar, como a frase de recuperação de carteira. O dono não disse "12 palavras", "uma vez" nem "troca depois do uso": isso é desenho desta sessão (escolhas 2 a 5) | dono, chat, 22/12/2026, 3º questionário | **RATIFICADO, com leitura declarada** |
| **F-2F-5** | O dono da conta perdeu o aparelho e a frase: quem libera, e como confere a identidade? | (a) comando no servidor, rodado pela equipe depois de conferir a identidade por fora do sistema; (b) ninguém; (c) esperar o e-mail | **(a)**, com a conferência: chamada de vídeo com documento com foto, conferido com o CNPJ da conta; liberação só 24 horas depois, com aviso ao telefone e ao e-mail cadastrados | dono, chat, 22/12/2026, 3º questionário: "A equipe libera (Recomendado)"; e, no mesmo dia, sobre a conferência: "Vídeo, documento e 24h agora, depois reconhecimento facial" (a opção editada dizia: "Chamada de vídeo com documento com foto, conferido com o CNPJ da conta. O acesso só é liberado 24 horas depois, com aviso ao telefone e ao e-mail cadastrados, para o dono verdadeiro poder barrar.") | **RATIFICADO** |
| **F-2F-6** | Funcionário com a permissão de gerenciar a equipe (`members.manage`, F-UT-12 b) também desliga o fator dos colegas? | (a) não: só o dono da conta e a Luminaris; (b) sim, sobre colegas | **(a)** | a resposta do dono ao F-2F-2 já diz: "O dono libera só os próprios funcionários [...] A Luminaris também pode." | **RESPONDIDO pela fala do F-2F-2** |

### Leituras desta sessão sobre o F-2F-5, a confirmar

O dono disse "vídeo, documento e 24h". É desenho desta sessão, não fala dele: as 24 h contarem da abertura, depois dos
avisos; a equipe efetivar à mão e o pedido vencer em 168 h; o pedido cair quando alguém entra com o código ou a frase
(item 50); o `ADMIN` deixar de liberar na hora quem não é funcionário (item 25); e o aviso, por 30
dias, a todo número trocado, com teto de 5 números na lista (escolha 18). "Depois reconhecimento facial" fica fora: `L-20261222-145903-afd5` (biometria é dado sensível, LGPD
art. 5º, II, e art. 11; citação recebida do coordenador, **não conferida no acervo nesta sessão**).

### Passo humano — o roteiro da conferência (gate humano, sem sessão de agente)

O sistema não faz a chamada de vídeo nem lê documento. O roteiro escrito (`docs/operating-manual/RUNBOOK-FORMAT.md`) é
da equipe e do dono e precisa existir antes do primeiro uso: (1) vídeo, documento com foto, conferido com o CNPJ da
conta; (2) `abrir --email <conta>` para ler o e-mail e os telefones, e aviso **à mão** a cada um; (3) `abrir` de novo,
declarando conferências e avisos; (4) 24 h depois, `efetivar`, ou `cancelar` com o motivo se houver contestação.

## Destino do dado que já existe e como reverter

- **Contas existentes:** nenhuma ganha fator nem telefone por este BRIEF. Nada muda no login de quem não ligar.
- **Sessões abertas:** só caem as outras sessões da conta que liga ou desliga o fator, no momento em que o faz.
- **Reverter:** `git revert` por PR. As migrations são aditivas e não voltam com o revert; as tabelas ficam órfãs.
  Revertido o PR-4, o login deixa de pedir o código e os fatores ligados ficam sem efeito: avisar quem ligou.
- **Perda da chave `AUTH_TOTP_KEYS`:** todo segredo fica ilegível e quem ligou não entra pelo código. A frase segue
  funcionando (o resumo não é cifrado; item 21 e critério 8) e desliga o fator; quem não tem a frase depende de liberação.
- **Pedidos de liberação:** ficam guardados depois de fechados, como registro, e somem com a conta (a trilha fica); não
  têm dado do cliente além do id da conta. Revertido o PR-8, os abertos ficam sem efeito.

## Pendente de validação externa

- Nenhuma regra fiscal ou contábil. **LGPD:** o segredo, o resumo da frase, o telefone de recuperação e o rótulo do aparelho
  (navegador e sistema) são dado pessoal. A finalidade, quem vê e quando o telefone é apagado estão na escolha 18. Não pesquisei norma para este BRIEF; a classe de purga `operacional` (90 dias depois do
  soft-delete) segue a regra já ratificada no #10 do FIX-AUTH-CONTA (`docs/plano/nos/FIX-AUTH-CONTA.md:9`). Se o dono
  quiser parecer jurídico, é pergunta ao advogado, fora daqui.

## Insumos ausentes

- **Backup das chaves de ambiente:** não li o roteiro de backup.
- **Router e repositório de funcionários da UT-2.2:** não existem na `main`; os arquivos do PR-7 são `assumido`
  (`docs/accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md:130-132`).
- **Consulta ao Odoo e ao Frappe:** herdada, não refeita. **LGPD sobre biometria:** não pesquisada (fora de escopo).
- **Lista de palavras:** a página do `bitcoin/bips` não declara licença e o conteúdo dentro do pacote 2.5.0 não foi
  aberto; o item 2 fixa o SHA-256 na cópia. O "só ESM" do pacote é inferido do registro.

## Achados fora de escopo

- `L-20261222-125057-2c15` (já na caixa): o compose de deploy não repassa nenhum keyring de segredo. O item 20 inclui
  o `AUTH_TOTP`; os outros ficam na lacuna.
- `L-20261222-125436-a506` (já na caixa, expansão): política para impor o fator por papel (F-2F-1 b ou c).

- `L-20261222-145903-afd5` (já na caixa): reconhecimento facial na liberação, a etapa "depois" da resposta do dono.
- `L-20261222-150118-8c84` (nova, expansão): aviso automático do pedido por e-mail e WhatsApp, quando o conector de
  e-mail e o BotAdmin existirem.

## Fora de escopo

- Obrigar qualquer papel a ligar o fator.
- Código por e-mail, SMS ou WhatsApp.
- Chave física e passkey (WebAuthn).
- "Esqueci a senha" e pedir o telefone a quem não liga o fator (nó `RECUPERAR-SENHA`).
- Aviso por e-mail de fator ligado, desligado ou de login em aparelho novo.
- Pedir o código de novo em ações sensíveis dentro da sessão (trocar senha, cadastrar certificado).
- Funcionário com `members.manage` liberar colega (F-2F-6 a).
- Reconhecimento facial na liberação (`L-20261222-145903-afd5`).
- Confirmar por SMS que o telefone é da pessoa, e usar o telefone para login ou contato comercial.
- Envio automático do aviso por e-mail ou WhatsApp (`L-20261222-150118-8c84`); hoje é passo manual declarado.
- O roteiro humano da chamada de vídeo e do aviso (gate humano), e guardar imagem ou número de documento.
- Frase em inglês ou em outro idioma: a lista é a portuguesa para todos.
- Limite de tentativas de senha no `PUT /api/users/:id`.

## Dependências de merge

- BRIEF do cookie (`docs/accounting/BE-INCR-FIX-AUTH-CONTA-19-brief.md`, #1741), PR-1 · antes · do PR-3 deste: `confirm`
  e `disable` regravam a sessão pelo `sessionCookie`; sem ele o PR-3 teria de devolver token no corpo e ser refeito.
- BRIEF do cookie, PR-3 · antes · do PR-4 deste: o login em dois passos nasce sem token no corpo; antes disso a tela
  antiga esperaria `data.token` e quebraria com `secondFactorRequired`.
- PR-1 e PR-1b · antes · do PR-2; PR-2 · antes · do PR-3; PR-3 · antes · do PR-4; PR-4 · antes · do PR-5; PR-5 · antes · do
  PR-6: cada um importa o anterior. O PR-8 entra antes do PR-5, então o PR-6 vem depois dele: é o PR-6 que acrescenta a
  revogação dos aparelhos ao `efetivar`, com teste.
- UT-2.2 e a tela de funcionários (UT-5) de [[USUARIOS-DO-TENANT]] · antes · do PR-7: sem elas não há router, vínculo
  legível por id nem lista onde pôr a ação.
- `AUTH_TOTP_KEYS` no ambiente · junto · com o deploy do PR-5: sem ela, ligar o fator responde 503.
- PR-4 · antes · do PR-8; PR-8 · antes · do PR-5: a tela não vai ao ar sem a saída para quem perdeu aparelho e frase.
- PR-5 e PR-8 · antes · do PR-9: a faixa lê `resetRequest` e mora na pasta criada no PR-5.
- Roteiro humano da conferência · antes · do primeiro uso do comando em produção: sem ele o operador não sabe o que
  conferir nem o texto do aviso. Não trava merge nem deploy.
- [[EMAIL-CONECTORES]] · independente: o aviso sai à mão até lá.
- PR-1, PR-1b e PR-2 deste · independentes · do BRIEF do cookie: podem entrar antes.

- **Cookie primeiro, segundo fator depois**, a partir do PR-3: o segundo fator muda quem emite a sessão, usa a guarda
  de origem do PR-1 do cookie e mexe nos mesmos arquivos (`authController.ts`, `routes/auth.ts`, `login.tsx`).

## Write-set

- **PR-1:** `server/src/lib/totp.ts`, `server/src/lib/recoveryPhrase.ts`,
  `server/src/lib/recoveryPhrase.wordlist.pt.ts`, `server/src/lib/__tests__/{totp,recoveryPhrase,recoveryPhraseWordlist}.test.ts`.
- **PR-1b e PR-2:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/users/**`,
  `server/src/lib/factory.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts`,
  `server/src/jobs/PurgeDeletedRecords.ts`; no PR-1b, `server/src/lib/phone.ts` (se o `check:arch` pedir).
- **PR-3:** `server/src/controllers/secondFactorController.ts`, `server/src/features/users/dtos/**`,
  `server/src/routes/auth.ts`, `server/src/routes/docs/**`, `server/src/middleware/tenantMemberGate.ts`,
  `server/src/middleware/__tests__/tenantMemberGate.*`, `server/src/features/users/__tests__/**`, `server/.env.example`,
  `deploy/base/docker-compose.base.yml`, `server/public/openapi.json`, `my-app/types/contracts/users/**`.
- **PR-4:** `server/src/controllers/{auth,secondFactor}Controller.ts`, `server/src/routes/{auth,users}.ts`,
  `server/src/middleware/auth.ts`, `server/src/lib/jwt.ts`, `server/src/lib/sessionCookie.ts`,
  `server/src/features/users/**`, `server/src/features/accounting/domain/audit/auditCanonical.ts`.
- **PR-5:** `my-app/pages/users/{login,profile}.tsx`, `my-app/pages/users/edit/[id].tsx`,
  `my-app/features/users/security/**` (pasta nova), `my-app/lib/services/{auth,secondFactor}.service.ts`,
  `my-app/public/locales/*/common.json`, `my-app/package.json`, `my-app/__tests__/users/**`.
- **PR-6:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/users/**`,
  `server/src/controllers/{auth,secondFactor}Controller.ts`, `server/src/routes/auth.ts`,
  `server/src/jobs/PurgeDeletedRecords.ts`, `server/src/middleware/__tests__/tenantMemberGate.*`,
  `my-app/features/users/security/**`, `my-app/pages/users/login.tsx`, `my-app/public/locales/*/common.json`.
- **PR-7:** o router e o repositório de funcionários que a UT-2.2 criar (`assumido`), `server/src/features/users/**`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, a tela de funcionários da UT-5,
  `my-app/public/locales/*/common.json`.
- **PR-8:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/users/**`,
  `server/src/jobs/resetSecondFactorCli.ts`, `server/src/jobs/__tests__/resetSecondFactorCli.integration.test.ts`,
  `server/package.json` (script `second-factor:reset`), `server/src/controllers/secondFactorController.ts`,
  `server/src/routes/auth.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts`.
- **PR-9:** `my-app/features/users/security/**`, `my-app/lib/services/secondFactor.service.ts`,
  `my-app/public/locales/*/common.json`, `my-app/__tests__/users/avisoPedidoLiberacao.test.tsx`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/jobs/PurgeDeletedRecords.ts`,
  `server/src/lib/logEvents.ts`, `server/public/openapi.json`, `server/package.json`, `my-app/package.json`.

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-SEGUNDO-FATOR-LOGIN-brief.md`, PRs 1, 1b, 2 a 6, 8 e 9, com a frase de 12 palavras
> e o pedido de liberação com 24 horas como estão escritos; os PRs 3 em diante depois do BRIEF do cookie (PR-1 dele
> antes do PR-3, PR-3 dele antes do PR-4); o PR-8 antes do PR-5; o PR-7 só depois da UT-2.2 e da tela de funcionários;
> cria o nó `SEGUNDO-FATOR-LOGIN` com esta autorização; revisão independente em todos.
