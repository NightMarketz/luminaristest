# BRIEF — e-mail pela caixa do cliente (remetente `TENANT`)

> **Verdade:** o servidor ainda não envia e-mail, e a porta que o BRIEF vizinho desenha recusa todo pedido `TENANT`
> com `400 tenant_mailbox_not_connected` (`BE-INCR-RECUPERAR-SENHA-brief.md`, item 5, verificado). Sem este BRIEF a
> régua de cobrança, o relatório agendado e os alertas não têm por onde sair.
> **Risco:** guardamos a credencial de um terceiro (a caixa do salão) e enviamos em nome dele. Os três pontos que mais
> pesam: o mesmo e-mail chegar duas vezes ao cliente do salão; a caixa cair e ninguém ver, com cobrança parada; e a
> chave ficar guardada depois de o dono desligar. Com permissão só de envio, o sistema **não enxerga** devolução nem a
> pasta de enviados: na dúvida, quem decide é uma pessoa.

```
RESUMO PARA O DONO
O QUE MUDA:     o dono do salão liga a caixa de e-mail da empresa (Gmail do Google Workspace) com "Entrar com Google".
                O que o sistema envia sozinho ao cliente do salão passa a sair por ela. Há tela para ligar, testar,
                religar e desligar, tela com tudo o que foi enviado, e aviso quando a caixa cai.
POR QUÊ:        1) cobrança, relatório agendado e alerta dependem disto; 2) você decidiu em 19/12 que e-mail é por
                OAuth, um aplicativo por cliente; 3) é o incremento 3 do PRE-ADR-ENTREGA, aprovado em 22/12.
VALE PARA:      só o dono da conta. Só Gmail de empresa nesta entrega. Gmail gratuito e Outlook ficam para o BRIEF
                seguinte, depois da resposta do advogado (L-EMAIL-1). Só envio: o sistema não lê a caixa.
COMO FICA:      antes: nenhum e-mail sai.  depois: mensagem entra na fila -> sai pela caixa do salão -> aparece na
                tela de envios. Caixa caiu: faixa em toda página do dono; a fila espera 72 horas pela religação.
                Envio sem resposta do Google: a tela pergunta "enviar de novo" ou "chegou"; nada é reenviado sozinho.
CUSTO E RISCO:  9 PRs, todos com revisão independente (guarda credencial e envia para fora). 4 tabelas novas e 6
                colunas no registro de envio. Nenhuma biblioteca nova. O cliente (ou a equipe) cria o aplicativo no
                Google dele, com roteiro.
                O que pode dar errado: endereço que sempre devolve continua recebendo até o dono bloqueá-lo na tela,
                porque a devolução chega na caixa dele e o sistema não a lê.
JÁ DECIDIDO:    OAuth, um aplicativo por cliente, só envio (19/12); F-EN-3 (c) quem cria o aplicativo; F-EN-5 (a)
                reenvio por tarefa interna; uma caixa por conta; mensagem do salão nunca sai pela caixa da Luminaris.
VOCÊ DECIDE:    F-EC-1: quando a caixa do salão cai, a Luminaris também avisa o dono por e-mail, pela caixa dela?
                Recomendo sim.
```

## Contexto

Nó: [[EMAIL-CONECTORES]], incremento 3 do [`PRE-ADR-ENTREGA`](../adr/PRE-ADR-ENTREGA.md) (§3.1 a §3.5, §3.8, §3.10, §6,
§8, §11). O texto do PRE-ADR que vale aqui é o da ponta `origin/dev/pre-adr-entrega@ead4e68a6` (§3.3 e §3.4 mudaram
em 22/12: corpo guardado até 7 dias em `UNCERTAIN` e dois botões). A porta, o registro de envio, os estados e o
remetente `PLATFORM` são do vizinho [`BE-INCR-RECUPERAR-SENHA`](BE-INCR-RECUPERAR-SENHA-brief.md) (PR-0, PR-1, PR-2):
**este BRIEF usa, não redefine**. Chamo aqueles PRs de "V-PR-n" e os itens de "V-n"; os daqui são `EC-n`.
Graus: **V** = li nesta sessão · **I** = inferido do que li · **A** = assumido, não lido.

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** incremento 3 do nó `EMAIL-CONECTORES` (`docs/plano/nos/EMAIL-CONECTORES.md`; `PRE-ADR-ENTREGA.md`
  §11, linha "Caixa do cliente: Gmail da empresa").
- **Autorização:** campo `autorizacao` do nó. Dono, chat, 19/12/2026: "Para email é oauth, seja com google,outlook
  etc"; "um por cliente"; "Sim, as quatro (Recomendado)". Dono, chat, 22/12/2026: "Plano agora, código depois
  (Recomendado)" e as respostas a F-EN-3 e F-EN-5 ([[D-2026-12-22-ENTREGA-FORKS]]). Cobre a nota e o BRIEF. **Não é
  `executa`.** Cobre exatamente este documento (passo 1 do formulário: sem divergência).
- **Insumos lidos:** a tabela abaixo; o BRIEF vizinho inteiro; `pesquisas-legais/lgpd-email-oauth/relatorio.md:56-62`.
- **Base:** esta branch nasce do BRIEF vizinho, que ainda não está na `main`. O PR só abre depois dele.
- **Vizinhos:** [[RECUPERAR-SENHA]] (dono da porta), [[REGUA-COBRANCA]] e [[ALERTAS-ASSINATURAS]] (consomem),
  [[USUARIOS-DO-TENANT]] (gate do funcionário), [[FIX-AUTH-CONTA]] (cookie de sessão, PR #1741).

### O que existe hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | Família nova sob `/api` nasce fechada ao funcionário; o teste de inventário reprova família sem entrada. Não há família `email` | `server/src/middleware/tenantMemberGate.ts:9-12,34-100` | V |
| H2 | Segredo cifrado: AES-256-GCM, chaveiro por prefixo de env (`<P>_KEYS`, `<P>_KEY_ACTIVE`), AAD amarra o segredo à linha, sem chaveiro responde 503 | `server/src/lib/secretBox.ts:36-58,81-100` | V |
| H3 | Quatro chaveiros já existem com esse molde; o mais parecido guarda `secret Bytes` e `keyVersion` | `FiscalCertificate.model.ts:11`; `PscCredential.model.ts:10`; `LlmCredential.model.ts:10`; `schema.prisma:457-472` | V |
| H4 | O endereço da tela está em `allowedOrigin()`; não há variável com o endereço público da API | `server/src/config/env.ts:178` (busca por `PUBLIC\|BASE_URL\|API_URL` sem resultado) | V |
| H5 | A tela não sabe se quem está logado é funcionário: nenhum arquivo de `my-app` lê `tenantAccess` nem vínculo | busca por `tenantAccess\|membership` em `my-app` (só um utilitário de KPI) | V |
| H6 | Não há pasta `my-app/pages/settings`; o menu do usuário tem perfil, painel, documentos, contabilidade e usuários | `my-app/pages`; `my-app/components/layout/Navbar.tsx:171-208` | V |
| H7 | A barra de navegação é montada em `_app.tsx` para toda página que não é de login | `my-app/pages/_app.tsx:35,53-55` | V |
| H8 | O arquivo de exportação tem `userId`, `status`, `sizeBytes`, `sha256` e `storageKey` (caminho no depósito de anexos) | `server/prisma/schema.prisma:933-944` (`AccountingDataExchangeJob`) | V |
| H9 | A purga diária já apaga por janela própria (7 dias da entrevista) e avisa a equipe | `server/src/jobs/PurgeDeletedRecords.ts:1-30,111` | V |
| H10 | A trilha exige transação e escopo contábil (`AuditService.append(tx, scope, input)`) | `server/src/features/accounting/services/AuditService.ts:94-98` | V |
| H11 | Google, troca do código: `https://oauth2.googleapis.com/token` devolve `access_token`, `expires_in`, `refresh_token`, `scope`; a chave de renovação só vem com `access_type=offline`; `redirect_uri` tem de ser igual, letra por letra; a pessoa pode negar parte das permissões e o campo `scope` diz o que ela deu | guia oficial "OAuth 2.0 for Web Server Applications", lido em 22/12 | V |
| H12 | Chave revogada ou vencida responde `invalid_grant`. Revogar: `https://oauth2.googleapis.com/revoke` | mesma página | V |
| H13 | O `id_token` traz `email` e `email_verified` (escopo `email`) e `hd` **só** para conta de organização. Recebido direto do Google por HTTPS, dispensa conferir a assinatura. O parâmetro `hd` do pedido é só dica de tela | guia oficial "OpenID Connect", lido em 22/12 | V |
| H14 | Erros do Gmail: 401 `authError`; 403 `domainPolicy` ("administrators have disabled Gmail apps"), `rateLimitExceeded`, `userRateLimitExceeded`, `dailyLimitExceeded`; 429 "User-rate limit exceeded (Mail sending)"; 5xx `backendError`. "The Gmail API enforces the standard daily mail sending limits". "You can't assume that a 200 response means the email was successfully sent" | guia oficial "Resolve errors" do Gmail, lido em 22/12 | V |
| H15 | O Odoo tem lista de endereços bloqueados: e-mail único, liga e desliga com histórico, e o envio falha com o tipo "Blacklisted Address" | `odoo/odoo@6f8e8e4`: `addons/mail/models/mail_blacklist.py:8-20,70-94`; `mail_mail.py:86-99` | V |
| H16 | O Odoo liga o Gmail por OAuth guardando a chave de renovação no servidor e um `state` contra falsificação | `addons/google_gmail/models/google_gmail_mixin.py:32-61` | V |

**O que isto resolve do PRE-ADR e do vizinho:** H14 resolve o grau I do §3.8 (o teto conta envio pela API) e o insumo
ausente do V-11 (formato da recusa por limite): lacuna `L-20261222-171825-727d`. H13 dá o modo de aceitar só Gmail de
empresa nesta entrega (`hd` presente).

### Consulta ao Odoo (skill `consulta-odoo`, `odoo/odoo@6f8e8e4`)

Pergunta: o que o ERP faz com endereço que sempre devolve? Resposta: guarda uma lista de bloqueio por endereço e
recusa o envio com tipo próprio (H15). A contagem automática de devoluções dele depende de **ler** a caixa, que aqui
está fora (PRE-ADR §3.10). Adoto a lista, alimentada à mão, pela regra de `D-2026-12-03-ODOO-REFERENCIA-DE-REGRA`.

## Onde o contrato do vizinho não serve ao `TENANT`

Cinco pontos. Em todos, a mudança é **extensão do mesmo contrato**, no mesmo arquivo; nada paralelo.

| # | Contrato do vizinho | Por que não serve | O que este BRIEF faz |
|---|---|---|---|
| D1 | V-5: `sender: 'TENANT'` responde sempre 400 | era provisório ("a caixa do cliente é do incremento 3") | `enqueue` passa a consultar a ligação (EC-14) |
| D2 | V-8 e V-11: um transporte só, com a credencial lida da env | a credencial `TENANT` é por conta, no banco | a interface `MailTransport` fica igual; quem a entrega passa a ser um resolvedor por mensagem, e o `GmailApiTransport` recebe a fonte da credencial por parâmetro (EC-6, EC-13) |
| D3 | V-9 e V-12: recusa por limite vira `FAILED`; 4 tentativas e fim | no `TENANT`, limite e caixa caída **esperam** (PRE-ADR §3.5 e §3.8) | tabela `SENDER_POLICY`: a mesma classificação de resposta, com uma ação por remetente (EC-3). A linha `PLATFORM` repete o V-12 sem mudar |
| D4 | V-9 e critério V-23: "corpo apagado ao terminar", também em `UNCERTAIN`; invariante "`UNCERTAIN` nunca volta a `QUEUED`" | o PRE-ADR novo (§3.3, §3.4) dá ao `TENANT` os botões "enviar de novo" e "chegou", com o corpo guardado por 7 dias | no `TENANT`, `UNCERTAIN` guarda o corpo e aceita duas saídas por escolha de uma pessoa (EC-22 a EC-24). `PLATFORM` fica como está. O invariante do V-PR-1 passa a ler: "nunca volta **sozinha**" |
| D5 | Model `EmailMessage` sem ligação, sem anexo e sem relógio de espera | faltam 6 colunas | migration aditiva, todas anuláveis (EC-12) |

Se o V-PR-1 ou o V-PR-2 já estiverem codados quando estes PRs abrirem, as mudanças entram como patch nos arquivos
deles. Se não estiverem, o implementador de lá pode já nascer com D2 e D3; a ordem não muda o resultado.

## Escolhas tomadas (rotina)

1. **Só Gmail de empresa.** A volta do Google sem `hd` (H13) é recusada com `400 mailbox_kind_not_enabled` e nada é
   gravado. Gmail gratuito e Outlook são o incremento 4, em BRIEF próprio, depois de L-EMAIL-1. O corte do nó em dois
   BRIEFs é aqui.
2. **Permissões pedidas:** `openid email https://www.googleapis.com/auth/gmail.send`. O `email` existe só para saber
   qual caixa foi ligada; `gmail.send` não deixa ler o perfil. Nenhuma permissão de leitura.
3. **A volta do Google cai numa página da tela**, não na API: `<ALLOWED_ORIGIN>/settings/email/callback` (H4). A página
   chama a API com a sessão do dono. Não nasce rota pública nova nem variável de endereço da API.
4. **O `state` mora no banco** (`EmailOAuthAttempt`), vale 10 minutos e uma vez. Sobrevive a reinício e a dois
   processos. Quem fecha o que venceu: a própria leitura recusa pelo relógio, e a purga diária apaga a linha em 24 h.
5. **Troca de caixa não reaproveita linha.** Cada ligação é uma linha de `EmailConnection`; desligar fecha a linha
   (sem chave) e ligar cria outra. A história de quedas e religações fica em `EmailConnectionEvent`, que só recebe
   `INSERT`. `brokenReason` e `lastOkAt` são o estado de agora, não a história.
6. **Religar exige a mesma caixa.** Volta do Google com outro endereço: `400 mailbox_address_mismatch`. Para trocar
   de caixa: desligar e ligar. Assim a fila nunca sai por uma caixa que o dono não testou.
7. **Desligar cancela a fila** (PRE-ADR §3.5). A tela mostra antes quantas mensagens serão canceladas. É a resposta à
   borda "troca de caixa com mensagem na fila": elas viram `CANCELLED`, aparecem na tela de envios, e quem as pediu
   (a régua) lê o estado. Mensagem em pleno envio termina normalmente.
8. **Caixa caída aceita mensagem nova.** `enqueue` com ligação `BROKEN` grava `QUEUED` e espera. Só sem ligação viva
   responde `400 tenant_mailbox_not_connected`. O teste manual com a caixa caída responde `400 tenant_mailbox_broken`.
9. **72 horas de fila, contadas de `queuedAt`.** Passou, vira `FAILED tenant_queue_expired`. Quem fecha: a varredura
   do agendador (EC-19), a cada 10 minutos. Reenviar pela tela recomeça o relógio.
10. **Tetos `TENANT`, por conta:** 500 em 24 horas móveis e 20 por minuto (PRE-ADR §3.8). Os dois números vêm da env
    da instância (`TENANT_MAIL_DAILY_CAP`, `TENANT_MAIL_PER_MINUTE`), com esses padrões e esses máximos. A conta é
    feita **na mesma instrução** que assume o envio (molde V-7). Bateu: a mensagem fica `QUEUED`, sem gastar tentativa.
11. **Limite do provedor não derruba a caixa** (PRE-ADR, escolha 15): volta a `QUEUED`, nova tentativa em 60 minutos,
    sem gastar tentativa, com `waitReason`. A fila de 72 horas é o fecho.
12. **Sonda diária.** Uma vez a cada 24 horas a varredura renova o acesso de cada caixa `CONNECTED`. Chave revogada
    pelo dono no Google é vista em até 24 h 10 min, mesmo sem nenhum envio. Não manda e-mail.
13. **Endereço bloqueado** (regra do Odoo, H15): o dono bloqueia na tela. `enqueue` tira os destinatários bloqueados;
    se não sobrar nenhum, a linha nasce `FAILED recipient_suppressed`, sem envio. Vale só para `TENANT`: aviso de
    segurança da Luminaris nunca é bloqueado. Bloquear e liberar são linhas, não um campo que se reescreve.
14. **Anexo:** só `TENANT`; soma até 5 242 880 bytes (PRE-ADR, escolha 8). Acima, a porta recusa com
    `400 attachment_too_large` e **quem chamou** decide mandar só o resumo (PRE-ADR §5). A porta não troca o texto.
15. **Teste de envio** vai ao próprio endereço ligado, no máximo 5 por hora, e responde na hora (até 12 s).
16. **Trilha e história são duas coisas.** `AuditService.append` registra o ato de uma pessoa (ligar, religar,
    desligar, reenviar, marcar "chegou", bloquear, liberar), sem endereço de e-mail em claro, no escopo de conta do
    vizinho (escolha V-19). `EmailConnectionEvent` registra também o que o sistema viu (queda, fila vencida) e é o que
    a tela lista.
17. **A faixa não prende a página.** Para funcionário a consulta responde 403 (H1, H5) e a faixa não aparece; erro de
    rede também não mostra nada.
18. **Remetente:** o `From` é o endereço ligado, sem nome montado por nós. O nome da unidade vai no assunto (PRE-ADR
    §3.3). Resposta do cliente cai na caixa do salão.

## Checklist numerado (um commit por item, id no título)

### EC-PR-0 — contrato

- **EC-1. DTOs da ligação, dos envios e do bloqueio** em `server/src/features/email/dtos/EmailConnectionDto.ts`
  (contrato abaixo), `.strict()`. Snapshot de shape.
- **EC-2. Tabela de finalidades e de falhas** em `EmailDto.ts` (do vizinho): lista fechada `EMAIL_FAILURE_TYPES` com
  os tipos novos. O teste de inventário do V-2 cobre a lista. (`MAILBOX_BROKEN_NOTICE` entra no EC-21.)
- **EC-3. `SENDER_POLICY`** em `server/src/features/email/domain/senderPolicy.ts`: dado puro, classe de resposta ×
  remetente → ação. Teste: toda classe tem ação para os dois remetentes; a coluna `PLATFORM` é igual ao V-12.

### EC-PR-1 — dado, credencial e cliente do Google

- **EC-4. Models `EmailConnection`, `EmailConnectionEvent`, `EmailOAuthAttempt`** e migration aditiva; repositório com
  interface e Factory. Sem soft-delete (fechar é estado). `EmailConnectionEvent` sem método de alterar nem de apagar.
- **EC-5. Chaveiro `MAIL_CRED`** (`MAIL_CRED_KEYS`, `MAIL_CRED_KEY_ACTIVE`) no molde H3, em `config/env.ts`,
  `.env.example` e no compose. AAD: `<id da linha>:app` e `<id da linha>:rt`. Sem chaveiro: `503
  mail_credential_key_missing` ao ligar; o resto do servidor sobe.
- **EC-6. `GoogleOAuthClient`** (`authorizeUrl`, `exchangeCode`, `refresh`, `revoke`), com `fetch`, prazo de 10 s, sem
  biblioteca nova. É o único lugar que fala com `oauth2.googleapis.com`: a renovação do V-11 passa a chamá-lo (D2).
  Classifica: `invalid_grant` → chave; `invalid_client`, `unauthorized_client` → aplicativo; rede ou 5xx → passageiro.

### EC-PR-2 — ligar, religar e desligar (serviço, sem rota)

- **EC-7. `EmailConnectionPolicy`:** só o dono dos dados da conta; funcionário nunca (H1).
- **EC-8. `startOAuth(scope, { provider, clientId, clientSecret? })`:** modo `CONNECT` sem ligação viva; `RECONNECT`
  com ligação `BROKEN` (o segredo é opcional: sem ele, usa o guardado). Ligação viva e `CONNECTED`: `400
  mailbox_already_connected`. Grava a tentativa com o resumo do `state` e o segredo cifrado. Limite de 10 por hora
  por conta, contado no mesmo `INSERT … SELECT` (conta antes de conferir). Devolve o endereço de autorização (H11),
  com `access_type=offline` e `prompt=consent select_account`.
- **EC-9. `completeOAuth(scope, { state, code | error })`:** (1) um `UPDATE` marca a tentativa como usada, com
  `userId`, `usedAt IS NULL` e `expiresAt > agora` na condição; zero linhas: `400 mailbox_oauth_state_invalid`, o
  mesmo código para vencida, usada, de outra conta e inexistente. (2) `error` do Google: `400 mailbox_consent_denied`.
  (3) Troca o código fora de transação. (4) Confere: veio chave de renovação; `scope` traz `gmail.send`;
  `email_verified`; `hd` presente; em `RECONNECT`, mesmo endereço. Falhou: revoga a chave recebida (melhor esforço) e
  responde o erro do contrato. (5) Uma transação: cria a ligação `CONNECTED` (ou `UPDATE … WHERE status='BROKEN'`),
  grava as chaves cifradas, apaga o segredo da tentativa, insere o evento e a trilha.
- **EC-10. `disconnect(scope)`:** uma transação: `UPDATE … WHERE status IN ('CONNECTED','BROKEN')` fecha a linha
  (`slot = closed:<id>`, chaves nulas); `QUEUED` `TENANT` da conta viram `CANCELLED`, corpo apagado; evento e trilha.
  Depois do commit, revoga no Google (melhor esforço; falha vai ao log). Zero linhas: `400
  tenant_mailbox_not_connected`.
- **EC-11. `getState(scope)`:** estado, endereço, motivo, último envio certo, uso das últimas 24 h, tamanho e idade
  da fila, e os 20 eventos mais recentes. No máximo 4 leituras de banco.

### EC-PR-3 — envio pela caixa do cliente

- **EC-12. Colunas de `EmailMessage`** (D5), migration aditiva: `connectionId`, `attachments`, `waitReason`,
  `queuedAt`, `uncertainAt`, `deliveryConfirmedBy`; índice `[userId, sender, claimedAt]`. Linha antiga: tudo nulo;
  `queuedAt` nulo lê `createdAt`.
- **EC-13. Resolvedor de transporte:** `PLATFORM` → o da env (V-13); `TENANT` → `GmailApiTransport` com a credencial
  da ligação gravada na mensagem. O acesso renovado fica em memória do processo, nunca no banco.
- **EC-14. `enqueue` para `TENANT`** (D1): regras das escolhas 8, 13 e 14, na ordem: ligação, bloqueio, anexo. Grava
  `queuedAt`. Par remetente × finalidade segue o V-2.
- **EC-15. Assumir o envio `TENANT`:** o `UPDATE` do V-7 ganha, na mesma instrução, a ligação viva `CONNECTED` da
  conta (grava `connectionId`) e os dois tetos da escolha 10. Zero linhas: nada muda na mensagem e o ciclo para de
  tentar aquela conta.
- **EC-16. Aplicar a `SENDER_POLICY`** depois da resposta: `SENT` grava `lastOkAt`; credencial ou política do domínio
  → `UPDATE EmailConnection SET status='BROKEN' … WHERE status='CONNECTED'` com evento na mesma transação, e a
  mensagem volta a `QUEUED` sem gastar tentativa; limite → escolha 11; passageiro → espera do V-9; sem resposta →
  fica `SENDING` e o V-9 a leva a `UNCERTAIN`, agora gravando `uncertainAt` e, no `TENANT`, **sem** apagar o corpo.
- **EC-17. Anexo no envio:** lê cada arquivo por `storageKey` (H8) e monta a mensagem em memória. Arquivo ausente ou
  `sha256` diferente: `FAILED attachment_missing`, sem nova tentativa.
- **EC-18. Teste de envio** (`sendTest(scope, requestId)`): `MAILBOX_TEST`, chave `mailbox-test:<requestId>`, limite
  da escolha 15 contado no `INSERT`, envia na hora pelo mesmo caminho do EC-15. Modelo de mensagem em pt e en.

### EC-PR-4 — fechos, sonda e avisos

- **EC-19. Varredura** no `EmailDeliveryScheduler`, 1 ciclo em cada 10: (a) `TENANT` `QUEUED` com `queuedAt` há mais
  de 72 h → `FAILED tenant_queue_expired`, corpo apagado, um evento `QUEUE_EXPIRED` por ligação com a contagem;
  (b) sonda da escolha 12; (c) ligação `BROKEN` com mensagem na fila há mais de 24 h → alerta da equipe, uma vez por
  queda (`dedupeKey` único no evento). Cada passo é um `UPDATE` condicional: rodar duas vezes não muda nada.
- **EC-20. Purga diária** (`PurgeDeletedRecords`, H9): apaga o corpo de `UNCERTAIN` `TENANT` com `uncertainAt` há mais
  de 7 dias; apaga `EmailOAuthAttempt` com mais de 24 h. A mensagem segue `UNCERTAIN`, sem botões.
- **EC-21. Aviso ao dono por e-mail** (só com F-EC-1 (a)): finalidade `MAILBOX_BROKEN_NOTICE` → `PLATFORM`, chave
  `mailbox-broken:<id do evento>`, enfileirada na transação da queda (EC-16). Modelo em pt e en, sem link além do
  da tela de e-mail.
- **EC-22. Alerta e registro:** fonte `tenant_mail` em `ALERT_SOURCES`, eventos `mailbox_broken_24h` e
  `queue_expired`; eventos de log `mailbox.connected`, `mailbox.broken`, `mailbox.disconnected`, `mail.cancelled` em
  `logEvents.ts`. Nunca destinatário, assunto, corpo, chave nem segredo.

### EC-PR-5 — reenviar, "chegou" e bloquear

- **EC-23. "Enviar de novo":** `UPDATE … SET status='QUEUED', attempts=0, queuedAt=agora, uncertainAt=NULL WHERE id=?
  AND userId=? AND sender='TENANT' AND status='UNCERTAIN' AND body IS NOT NULL AND uncertainAt > agora − 7 dias`, com a
  trilha na mesma transação. Zero linhas: `400 message_not_resendable`. Sem ligação `CONNECTED`: `400
  tenant_mailbox_broken` ou `…_not_connected`, antes do `UPDATE`. Destinatário bloqueado: `400 recipient_suppressed`.
- **EC-24. "Chegou":** `UPDATE … SET status='SENT', deliveryConfirmedBy=?, body=NULL WHERE … status='UNCERTAIN' AND
  sender='TENANT'`, com trilha. Vale também depois dos 7 dias e sem ligação. Zero linhas: `400 message_not_uncertain`.
- **EC-25. Model `EmailSuppression`**, migration, repositório. Bloquear: insere a linha e, na mesma transação,
  cancela as `QUEUED` `TENANT` cujo único destinatário é o endereço. Liberar: fecha a linha (`slot =
  lifted:<id>`, quem e quando). Bloquear de novo cria outra linha.

### EC-PR-6 — rotas

- **EC-26. Controller e rotas** da família `/api/email` (tabela no contrato), DTO na entrada e na saída, erros de
  negócio sempre 400 (nunca 401). `routes/index.ts` monta a família.
- **EC-27. Gate do funcionário:** `dono('email')` em `MEMBER_GATE_TABLE`; o teste de inventário passa a exigir.
- **EC-28. OpenAPI:** `server/src/routes/docs/email.paths.ts`, registro em `docs.paths.ts`, contagem de rotas do
  guard atualizada (+10) e `server/public/openapi.json` regenerado.
- **EC-29. Trilha:** sete tipos de evento em `auditCanonical.ts` (`email.connection.connected`, `.reconnected`,
  `.disconnected`, `email.message.resent`, `.marked_delivered`, `email.suppression.added`, `.lifted`), com `provider`,
  domínio da caixa e ids. Sem endereço completo.

### EC-PR-7 — tela da caixa, volta do Google, faixa e roteiro

- **EC-30. Serviço da tela** `my-app/lib/services/emailConnection.service.ts`, tipado pelos DTOs.
- **EC-31. Página `/settings/email`** (`withAuth`): sem ligação (formulário, endereço de retorno com botão de
  copiar, passos curtos do roteiro); ligada (endereço, último envio, uso do dia, fila, "enviar teste", "desligar"
  com confirmação que mostra quantas mensagens serão canceladas); caída (motivo em texto, "religar"; se o motivo for
  o aplicativo, pede o segredo novo); histórico. Quatro estados: vazio, carregando, erro com "tentar de novo", sem
  permissão. Item "E-mail da empresa" no menu do usuário (H6).
- **EC-32. Página `/settings/email/callback`:** lê `code`, `state` e `error`, tira os três do endereço
  (`history.replaceState`) e chama `complete` uma vez. Resposta `mailbox_oauth_state_invalid` (recarregou a página):
  consulta o estado e, se já estiver ligada, mostra sucesso.
- **EC-33. Faixa de caixa caída** em `_app.tsx`, abaixo da barra (H7): aparece com `status: 'BROKEN'`, leva à página
  de e-mail, guarda a resposta por 5 minutos na memória da aba (escolha 17).
- **EC-34. Textos** em `common.json`, pt e en (sem namespace novo), incluindo um texto por `brokenReason`.
- **EC-35. Roteiro** `docs/operating-manual/ROTEIRO-APLICATIVO-OAUTH-CLIENTE.md` (F-EN-3 c): criar o projeto e o
  aplicativo **interno** no Google Workspace do cliente, ativar a API do Gmail, cadastrar o endereço de retorno,
  copiar identificador e segredo; como remover o acesso depois de desligar. O implementador lê as páginas oficiais
  citadas no nó e grava a data da leitura. Sem imagem de tela de terceiro que traga dado de cliente.

### EC-PR-8 — tela de envios e de bloqueados

- **EC-36. Página `/settings/email/messages`:** lista de 50 por página, com filtro por estado; colunas: quando,
  finalidade, destinatários, estado e motivo; quatro estados de tela.
- **EC-37. Ações da linha `UNCERTAIN`:** "enviar de novo" e "chegou", com o texto "pode já ter chegado; confira a
  pasta de enviados de `<caixa>`". Sem corpo ou passados 7 dias, só "chegou".
- **EC-38. Bloqueados:** ação "não enviar mais para este endereço" na linha, com motivo; aba com a lista e "liberar".

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** um dono sem caixa ligada e o Google (dublê) devolvendo chave de renovação, `scope` com `gmail.send`,
   `email_verified` e `hd`, **quando** faz `oauth/start` e depois `oauth/complete` com o `state` recebido, **então**
   existe uma ligação `CONNECTED` com o endereço do `id_token`, as duas chaves estão cifradas (a coluna não contém o
   texto da chave), há um evento `CONNECTED` e nenhuma resposta traz chave nem segredo — *Verificação:*
   `emailConnection.acceptance.test.ts`.
2. **Dado** uma caixa `CONNECTED`, **quando** um serviço chama `enqueue` com `COLLECTION_STEP` e o agendador roda,
   **então** o transporte recebeu uma mensagem com a credencial daquela ligação, a linha está `SENT` com
   `connectionId`, sem corpo, e `lastOkAt` mudou — *Verificação:* `tenantDelivery.integration.test.ts`.
3. **Dado** uma caixa `CONNECTED`, **quando** o dono pede "enviar teste", **então** em até 12 s a resposta traz
   `SENT` e o único destinatário é o endereço ligado — *Verificação:* `emailConnection.acceptance.test.ts`.
4. **Dado** uma mensagem `TENANT` `SENDING` há 11 minutos (o servidor caiu depois de enviar e antes de gravar),
   **quando** o agendador roda, **então** vira `UNCERTAIN`, `uncertainAt` é gravado, **o corpo continua** e nada é
   reenviado; a mesma situação com `PLATFORM` apaga o corpo — *Verificação:* `tenantDelivery.integration.test.ts`.
5. **Dado** a mensagem do critério 4, **quando** o dono escolhe "enviar de novo", **então** volta a `QUEUED` com
   `attempts` 0, o agendador a envia uma vez e a trilha tem `email.message.resent` com quem pediu — *Verificação:*
   `uncertainDecision.integration.test.ts`.
6. **Dado** a mensagem do critério 4, **quando** o dono escolhe "chegou", **então** vira `SENT` com
   `deliveryConfirmedBy`, o corpo é apagado e o transporte não recebe nada — *Verificação:*
   `uncertainDecision.integration.test.ts`.
7. **Dado** uma mensagem `UNCERTAIN` com `uncertainAt` há 7 dias e 1 minuto (relógio injetado), **quando** a purga
   diária roda, **então** o corpo é nulo e o estado segue `UNCERTAIN`; "enviar de novo" responde `400
   message_not_resendable` **também antes de a purga rodar**; "chegou" ainda responde 200 — *Verificação:*
   `uncertainDecision.integration.test.ts`.
8. **Dado** uma caixa `CONNECTED` com 3 mensagens na fila, **quando** o dono desliga, **então** a linha fica
   `DISCONNECTED`, as duas colunas de chave ficam nulas, as 3 mensagens ficam `CANCELLED` sem corpo, a resposta traz
   `cancelled: 3` e a revogação no Google foi chamada uma vez — *Verificação:* `emailConnection.acceptance.test.ts`.

**Bordas**

9. **Dado** uma caixa `CONNECTED` e o Google respondendo `invalid_grant` na renovação (o dono revogou o acesso lá),
   **quando** o agendador tenta enviar, **então** a ligação fica `BROKEN` com `token_revoked`, há **um** evento
   `BROKEN`, a mensagem volta a `QUEUED` com `attempts` igual ao de antes e as outras da fila não são tentadas —
   *Verificação:* `tenantDelivery.integration.test.ts`.
10. **Dado** a mesma revogação e **nenhuma** mensagem na fila, **quando** a varredura roda 24 h depois da última
    sonda, **então** a ligação fica `BROKEN` e nenhum e-mail foi enviado pela caixa — *Verificação:*
    `emailSweep.integration.test.ts`.
11. **Dado** uma caixa `BROKEN` com 2 mensagens na fila, **quando** o dono religa com o mesmo endereço, **então**
    a mesma linha volta a `CONNECTED`, há um evento `RECONNECTED` e o agendador envia as 2; **quando** a volta do
    Google traz outro endereço, **então** `400 mailbox_address_mismatch`, a linha segue `BROKEN` e a chave recebida
    foi revogada — *Verificação:* `emailConnection.acceptance.test.ts`.
12. **Dado** uma caixa `BROKEN` e uma mensagem com `queuedAt` há 72 h e 1 minuto, **quando** a varredura roda,
    **então** a mensagem fica `FAILED tenant_queue_expired`, sem corpo, e há um evento `QUEUE_EXPIRED` com contagem 1;
    rodar de novo não cria outro evento — *Verificação:* `emailSweep.integration.test.ts`.
13. **Dado** duas instâncias do agendador (dois processos, o mesmo banco) e 30 mensagens `TENANT` na fila, **quando**
    as duas rodam o ciclo ao mesmo tempo, **então** o transporte recebeu cada mensagem uma vez e no máximo 20 no
    primeiro minuto — *Verificação:* `tenantDeliveryParalelo.integration.test.ts`.
14. **Dado** 500 mensagens `TENANT` assumidas nas últimas 24 h, **quando** chega a 501ª, **então** ela fica `QUEUED`
    com `attempts` 0 e sai quando a janela abre (relógio injetado) — *Verificação:* `tenantDelivery.integration.test.ts`.
15. **Dado** o Gmail respondendo 429 "User-rate limit exceeded (Mail sending)", **quando** o envio é tentado,
    **então** a ligação segue `CONNECTED`, a mensagem volta a `QUEUED` com `waitReason: 'tenant_quota_provider'` e
    `nextAttemptAt` em 60 minutos, e `attempts` não muda — *Verificação:* `tenantDelivery.integration.test.ts`.
16. **Dado** dois `oauth/complete` ao mesmo tempo com o mesmo `state`, **quando** terminam, **então** um responde 200
    e o outro `400 mailbox_oauth_state_invalid`, e existe uma ligação só; **dado** um `disconnect` e um envio do
    agendador ao mesmo tempo, **então** ou a mensagem saiu antes do fecho e está `SENT`, ou não saiu e está
    `CANCELLED`: nunca enviada depois do fecho — *Verificação:* `emailConnectionParalelo.integration.test.ts`.
17. **Dado** um `state` com 10 minutos e 1 segundo, de outra conta, já usado ou inexistente, **quando** chega o
    `complete`, **então** os quatro respondem `400 mailbox_oauth_state_invalid` e nada é gravado; nunca 401 —
    *Verificação:* `emailConnection.acceptance.test.ts`.
18. **Dado** a volta do Google sem `hd` (Gmail gratuito), sem `gmail.send` no `scope` (a pessoa desmarcou) ou sem
    chave de renovação, **quando** chega o `complete`, **então** respondem `400 mailbox_kind_not_enabled`, `400
    mailbox_consent_denied` e `400 mailbox_consent_denied`, nenhuma ligação existe e a chave recebida foi revogada —
    *Verificação:* `emailConnection.acceptance.test.ts`.
19. **Dado** um endereço bloqueado pelo dono, **quando** `enqueue` recebe só esse destinatário, **então** a linha
    nasce `FAILED recipient_suppressed` e o transporte não é chamado; com dois destinatários, sai só para o outro;
    **quando** o dono libera e bloqueia de novo, **então** existem duas linhas de bloqueio, a primeira com quem
    liberou e quando — *Verificação:* `emailSuppression.integration.test.ts`.
20. **Dado** dois arquivos de exportação da conta somando 5 242 881 bytes, **quando** `enqueue` os recebe, **então**
    `400 attachment_too_large` e nenhuma linha; com arquivo de outra conta, `400 attachment_not_found`; com o arquivo
    apagado do disco depois do `enqueue`, a mensagem fica `FAILED attachment_missing` sem nova tentativa —
    *Verificação:* `tenantAttachment.integration.test.ts`.
21. **Dado** um funcionário logado, **quando** chama qualquer rota de `/api/email`, **então** 403
    `MEMBER_ROUTE_NOT_ENABLED`; **dado** o dono A, **quando** pede a mensagem ou o bloqueio do dono B pelo id,
    **então** 404 — *Verificação:* `tenantMemberGate.inventory.test.ts` e `emailRoutes.acceptance.test.ts`.
22. **Dado** a instância sem `MAIL_CRED_KEYS`, **quando** o dono tenta ligar, **então** `503
    mail_credential_key_missing` e nenhuma tentativa é gravada; o servidor sobe e as outras rotas respondem —
    *Verificação:* `emailConnection.acceptance.test.ts`.
23. **Dado** `enqueue` `TENANT` sem ligação viva, **então** `400 tenant_mailbox_not_connected` e nenhuma linha; com a
    ligação `BROKEN`, a linha nasce `QUEUED`; a mesma chave duas vezes devolve `DUPLICATE` (critério V-22 segue
    valendo para `TENANT`) — *Verificação:* `tenantDelivery.integration.test.ts`.
24. **Dado** a volta do Google recarregada no navegador, **quando** a página chama `complete` pela segunda vez,
    **então** a tela mostra "caixa ligada" (leu o estado) e não um erro — *Verificação:* `emailCallback.test.tsx`.
25. **Dado** uma caixa `BROKEN`, **quando** o dono abre qualquer página com a barra, **então** a faixa aparece com o
    motivo e o link; **dado** um funcionário (403) ou a consulta falhando, **então** a página carrega sem faixa e
    sem erro na tela — *Verificação:* `faixaCaixaCaida.test.tsx`.
26. *(só com F-EC-1 (a))* **Dado** a queda do critério 9, **então** existe uma mensagem `MAILBOX_BROKEN_NOTICE`
    `PLATFORM` `QUEUED` para o e-mail do dono; duas quedas com religação no meio geram duas; dois processos vendo a
    mesma queda geram uma — *Verificação:* `tenantDelivery.integration.test.ts`.

**Tela e não funcional**

- [ ] As três páginas cabem em 375 px sem rolagem horizontal e são usáveis só com o teclado (ligar, testar, desligar,
  reenviar, bloquear) — *Verificação:* script Playwright com asserções (`scrollWidth <= 375`; fluxo por `Tab` e `Enter`).
- [ ] Toda chave de texto nova existe em `pt` e `en`, e todo `brokenReason` e `failureType` do contrato tem texto —
  *Verificação:* teste de paridade de `common.json` e dos modelos de mensagem.
- [ ] **Não funcional:** p95 de `GET /api/email/messages` ≤ 500 ms no servidor, com 50 mil linhas de `EmailMessage`
  na conta, 20 chamadas (alvo de lista do destino §14) — *Verificação:* `emailMessagesTempo.integration.test.ts`.
- [ ] **Não funcional:** `GET /api/email/connection` faz no máximo 4 leituras de banco, e o ciclo comum do agendador
  com fila vazia segue no teto de 3 do vizinho (a varredura roda só no 10º ciclo, com no máximo 8 instruções) —
  *Verificação:* dublê do repositório em `emailConnection.acceptance.test.ts` e `emailDeliveryScheduler.test.ts`.
- [ ] **Não funcional:** nenhuma linha de log, evento, alerta ou resposta contém `clientSecret`, chave de renovação,
  acesso, `code` ou `state` — *Verificação:* `emailSegredoForaDoLog.test.ts` (procura os valores do dublê na saída).

**Fora de escopo declarado:** seção "Fora de escopo", abaixo.

### Bordas, por contrato

| Borda | Ligar, religar, desligar | Envio `TENANT` | Reenviar, "chegou", bloquear |
|---|---|---|---|
| Dado antigo | não há ligação antiga; instância sem `MAIL_CRED`: 503 só ao ligar | `EmailMessage` antiga: colunas novas nulas; `queuedAt` nulo lê `createdAt` | `UNCERTAIN` `PLATFORM` antiga: sem corpo, sem botão |
| Repetição | 2º `complete` com o mesmo `state`: 400; 2º `disconnect`: 400 `…_not_connected` | mesma chave: `DUPLICATE`; mesmo `requestId` de teste: `DUPLICATE` | 2º "enviar de novo": 400 (já está `QUEUED`); 2º "chegou": 400; bloquear endereço já bloqueado: 409 `ADDRESS_ALREADY_BLOCKED` |
| Concorrência | toda mudança de estado é `UPDATE` condicional na transação; `@@unique([userId, slot])` barra duas ligações vivas; resto de tentativa anterior não vale (cada `start` tem `state` próprio) | um `UPDATE` assume, com tetos e ligação na mesma instrução; dois processos: quem não mudou a linha não envia; a queda é um `UPDATE` condicional, um evento só | "enviar de novo" contra "chegou": um vence, o outro 400; reenviar contra desligar: vale a ordem dos commits, e o EC-15 não assume sem ligação |
| Uso errado | `clientId` ou segredo fora do formato: 400 de validação; provedor fora da lista: 400; ligar com caixa ligada: 400 `mailbox_already_connected` | `PLATFORM` com anexo ou par inválido: erro de programação; mais de 3 anexos: 400 de validação | id inexistente ou de outra conta: 404; endereço inválido: 400 `ADDRESS_INVALID` |
| Quem pode | só o dono, com sessão; funcionário: 403 pelo gate | só serviços internos; o teste, só o dono | só o dono |
| Contagem | 10 `start` por hora por conta; conta todo `start`, recomeça ao sair da janela móvel de 60 min | 500 em 24 h e 20 por minuto, por conta, contando linhas assumidas; 5 testes por hora; 4 tentativas por falha passageira (limite e queda não contam); 72 h de fila a partir de `queuedAt` | 7 dias a partir de `uncertainAt`; sem teto de reenvios (cada um é uma escolha registrada) |
| Limite que recusa | todos recusam (429 `mailbox_oauth_rate_limited`) | tetos e limite do provedor **seguram**, não recusam; 72 h e teste recusam | todos recusam |
| Efeito ao lado | `EmailConnection`, `EmailConnectionEvent`, `EmailOAuthAttempt`, trilha, log; revogação no Google | `EmailMessage`, `EmailConnection.lastOkAt`, evento, alerta, log `mail.*` | `EmailMessage`, `EmailSuppression`, trilha |
| Formato gravado | `state`: 32 bytes em base64url, só o SHA-256 no banco; `slot`: `live` ou `closed:<id>`; chaves: `Bytes` do `secretBox` | chaves: `mailbox-test:<requestId>`, `mailbox-broken:<id do evento>`; `attachments`: JSON `[{ jobId, name, mimeType, sizeBytes, sha256 }]` | endereço em minúsculas, sem espaços; `slot`: `live` ou `lifted:<id>` |

### O que acontece se cair entre os passos

| Fluxo | Queda | Estado que fica | Quem retoma |
|---|---|---|---|
| Ligar | depois de trocar o código, antes da transação | tentativa usada; chave emitida no Google e não guardada; nenhuma ligação | o dono clica de novo; o novo consentimento vale; o roteiro ensina a remover o acesso sobrando |
| Ligar | transação feita, a página recarrega | ligação `CONNECTED` | a página lê o estado (critério 24) |
| Enviar | depois de assumir, antes de o pedido sair | `SENDING` | o V-9 leva a `UNCERTAIN` em 10 min; o dono escolhe "enviar de novo" |
| Enviar | o Gmail aceitou e o servidor caiu antes de gravar | `SENDING`, igual à linha acima: **o sistema não distingue as duas** | o dono confere a pasta de enviados da caixa e escolhe; sem escolha, em 7 dias a purga apaga o corpo e a linha fica `UNCERTAIN` |
| Queda da caixa | qualquer ponto | transação única: estado, evento e aviso, ou nada | a próxima tentativa de envio ou a sonda repetem a transição |
| Desligar | depois do commit, antes de revogar no Google | sem chave aqui; acesso ainda vivo no Google | ninguém no sistema (a chave já não existe); o roteiro diz ao dono como remover. Ordem escolhida de propósito: o passo que pode falhar (rede) vem depois do que não pode ser negado ao dono |
| Reenviar, "chegou", bloquear | qualquer ponto | transação única | a pessoa repete |
| Varredura e purga | no meio | cada passo é um `UPDATE` condicional | o ciclo seguinte |

### Contratos (esboço)

```prisma
model EmailConnection { // EC-4; uma linha por ligação; fechar é estado, não soft-delete
  id            String    @id @default(cuid())
  userId        String    // dono dos dados da conta
  slot          String    @default("live") // ao desligar: "closed:<id>"
  provider      String    // GMAIL
  kind          String    // EMPRESA
  address       String
  hostedDomain  String?
  clientId      String
  clientSecret  Bytes?    // secretBox MAIL_CRED, AAD "<id>:app"; nulo depois de desligar
  refreshToken  Bytes?    // AAD "<id>:rt"; nulo depois de desligar
  keyVersion    Int?
  status        String    // CONNECTED | BROKEN | DISCONNECTED
  brokenReason  String?   // token_revoked | app_credential | domain_policy | scope_missing (estado de agora)
  lastOkAt      DateTime?
  lastProbeAt   DateTime?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  @@unique([userId, slot])
}
model EmailConnectionEvent { // EC-4; só INSERT
  id           String   @id @default(cuid())
  connectionId String
  userId       String
  kind         String   // CONNECTED | BROKEN | RECONNECTED | DISCONNECTED | QUEUE_EXPIRED | PROVIDER_LIMIT | TEAM_ALERTED
  reason       String?
  count        Int?     // mensagens afetadas, quando houver
  actor        String   // userId ou "SYSTEM"
  dedupeKey    String?  @unique // "team-alert:<id do evento BROKEN>"
  createdAt    DateTime @default(now())
  @@index([connectionId, createdAt])
}
model EmailOAuthAttempt { // EC-4; vale 10 min; a purga apaga em 24 h
  id           String    @id @default(cuid())
  userId       String
  provider     String
  mode         String    // CONNECT | RECONNECT
  connectionId String?
  clientId     String
  clientSecret Bytes?    // AAD "<id>"; nulo depois de usado
  keyVersion   Int?
  stateHash    String    @unique
  expiresAt    DateTime
  usedAt       DateTime?
  createdAt    DateTime  @default(now())
  @@index([userId, createdAt])
}
model EmailSuppression { // EC-25; linha "live" = bloqueado; a história são as linhas
  id        String    @id @default(cuid())
  userId    String
  address   String
  slot      String    @default("live") // ao liberar: "lifted:<id>"
  reason    String    // BOUNCED | REQUESTED | OTHER
  note      String?
  createdBy String
  createdAt DateTime  @default(now())
  liftedBy  String?
  liftedAt  DateTime?
  @@unique([userId, address, slot])
}
// EmailMessage (do vizinho) ganha, no EC-12: connectionId String?, attachments String?, waitReason String?,
// queuedAt DateTime?, uncertainAt DateTime?, deliveryConfirmedBy String?  +  @@index([userId, sender, claimedAt])
```

```ts
// EmailDto.ts (vizinho), acréscimos
export const EMAIL_FAILURE_TYPES = [ /* os 7 do vizinho */ 'tenant_queue_expired', 'recipient_suppressed',
  'attachment_missing'] as const;
export const EMAIL_WAIT_REASONS = ['tenant_quota_provider'] as const;

// senderPolicy.ts (EC-3). Ações: SENT | RETRY_BACKOFF | HOLD_60M | BREAK_MAILBOX | FAIL | LEAVE_SENDING
export const SENDER_POLICY = {
  ok:               { PLATFORM: 'SENT',          TENANT: 'SENT' },
  credential:       { PLATFORM: 'FAIL',          TENANT: 'BREAK_MAILBOX' }, // invalid_grant, invalid_client, 401 depois de renovar
  domain_policy:    { PLATFORM: 'FAIL',          TENANT: 'BREAK_MAILBOX' }, // 403 domainPolicy, permissão insuficiente
  provider_limit:   { PLATFORM: 'FAIL',          TENANT: 'HOLD_60M' },      // 429; 403 rateLimit*, dailyLimitExceeded
  transient:        { PLATFORM: 'RETRY_BACKOFF', TENANT: 'RETRY_BACKOFF' }, // falha antes de sair; 5xx
  rejected:         { PLATFORM: 'FAIL',          TENANT: 'FAIL' },          // outro 4xx
  no_response:      { PLATFORM: 'LEAVE_SENDING', TENANT: 'LEAVE_SENDING' }, // prazo ou conexão caída depois de sair
} as const;

// EmailConnectionDto.ts (EC-1)
export const OAuthStartSchema = z.object({
  provider: z.literal('GMAIL'),
  clientId: z.string().trim().min(10).max(200),
  clientSecret: z.string().trim().min(10).max(200).optional(), // obrigatório em CONNECT; opcional em RECONNECT
}).strict();
export const OAuthStartResponse = z.object({ authorizeUrl: z.string().url(), expiresAt: z.string() }).strict();
export const OAuthCompleteSchema = z.object({
  state: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  code: z.string().min(1).max(2048).optional(),
  error: z.string().max(100).optional(),
}).strict().refine((d) => (d.code === undefined) !== (d.error === undefined), { message: 'code × error' });
export const MailboxState = z.object({
  status: z.enum(['NONE', 'CONNECTED', 'BROKEN']), // linha fechada lê como NONE
  provider: z.literal('GMAIL').nullable(), address: z.string().nullable(), clientId: z.string().nullable(),
  brokenReason: z.enum(['token_revoked', 'app_credential', 'domain_policy', 'scope_missing']).nullable(),
  brokenAt: z.string().nullable(), lastOkAt: z.string().nullable(),
  usage: z.object({ last24h: z.number().int(), dailyCap: z.number().int() }).strict(),
  queue: z.object({ queued: z.number().int(), uncertain: z.number().int(), oldestQueuedAt: z.string().nullable() }).strict(),
  redirectUri: z.string().url(),
  events: z.array(z.object({ kind: z.string(), reason: z.string().nullable(), count: z.number().int().nullable(),
    at: z.string() }).strict()).max(20),
}).strict();
export const MailboxTestSchema = z.object({ requestId: z.string().uuid() }).strict();
export const DisconnectResponse = z.object({ cancelled: z.number().int() }).strict();
export const MessageListQuery = z.object({
  status: z.enum(['QUEUED', 'SENDING', 'SENT', 'FAILED', 'UNCERTAIN', 'CANCELLED']).optional(),
  cursor: z.string().optional(), limit: z.enum(['50']).default('50'),
}).strict(); // sem coerce.boolean: nenhum filtro booleano na query
export const MessageRow = z.object({
  id: z.string(), createdAt: z.string(), purpose: z.string(), recipients: z.array(z.string()),
  status: z.string(), failureType: z.string().nullable(), waitReason: z.string().nullable(),
  attempts: z.number().int(), canResend: z.boolean(), canMarkDelivered: z.boolean(),
}).strict();
export const SuppressionCreateSchema = z.object({
  address: z.string().trim().toLowerCase().email().max(254),
  reason: z.enum(['BOUNCED', 'REQUESTED', 'OTHER']), note: z.string().max(200).optional(),
}).strict();
```

| Rota (todas com sessão do dono; família `email`, "só dono") | Entrada → saída | Erros de negócio |
|---|---|---|
| `GET /api/email/connection` | → `MailboxState` | — |
| `POST /api/email/connection/oauth/start` | `OAuthStartSchema` → `OAuthStartResponse` | 400 `mailbox_already_connected`, `mailbox_app_invalid`; 429 `mailbox_oauth_rate_limited`; 503 `mail_credential_key_missing` |
| `POST /api/email/connection/oauth/complete` | `OAuthCompleteSchema` → `MailboxState` | 400 `mailbox_oauth_state_invalid`, `mailbox_consent_denied`, `mailbox_app_invalid`, `mailbox_kind_not_enabled`, `mailbox_address_mismatch`; 502 `mailbox_provider_unreachable` |
| `POST /api/email/connection/test` | `MailboxTestSchema` → `SendEmailResult` | 400 `tenant_mailbox_not_connected`, `tenant_mailbox_broken`; 429 `mailbox_test_rate_limited` |
| `POST /api/email/connection/disconnect` | `{}` → `DisconnectResponse` | 400 `tenant_mailbox_not_connected` |
| `GET /api/email/messages` | `MessageListQuery` → `{ items: MessageRow[], nextCursor }` | — |
| `POST /api/email/messages/:id/resend` | `{}` → `MessageRow` | 400 `message_not_resendable`, `tenant_mailbox_broken`, `tenant_mailbox_not_connected`, `recipient_suppressed`; 404 |
| `POST /api/email/messages/:id/mark-delivered` | `{}` → `MessageRow` | 400 `message_not_uncertain`; 404 |
| `GET` e `POST /api/email/suppressions` | `SuppressionCreateSchema` → linha; lista das `live` | 400 `ADDRESS_INVALID`; 409 `ADDRESS_ALREADY_BLOCKED` |
| `DELETE /api/email/suppressions/:id` | → 204 (fecha a linha; não apaga) | 404 |

Nenhum caminho responde 401 por regra de negócio. `canResend` e `canMarkDelivered` são calculados no servidor com o
relógio, não só pela presença do corpo.

### Testes-guarda que falhariam hoje

Nenhum existe. Em `server/src/features/email/__tests__/`: `emailConnectionDto.snapshot`, `senderPolicy` (EC-3),
`googleOAuthClient`, `emailConnection.acceptance` (1, 3, 8, 11, 17, 18, 22), `emailConnectionParalelo.integration`
(16), `tenantDelivery.integration` (2, 4, 9, 14, 15, 23, 26), `tenantDeliveryParalelo.integration` (13),
`tenantAttachment.integration` (20), `emailSweep.integration` (10, 12), `uncertainDecision.integration` (5 a 7),
`emailSuppression.integration` (19), `emailRoutes.acceptance` (21), `emailMessagesTempo.integration`,
`emailSegredoForaDoLog`. Em `server/src/jobs/__tests__/`: o teste da purga ganha o critério 7. O inventário do gate
ganha o 21. Em `my-app/__tests__/settings/`: `emailCaixa`, `emailCallback` (24), `faixaCaixaCaida` (25), `emailEnvios`.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| EC-PR-0 | EC-1 a EC-3 | é só contrato | `npx jest src/features/email/__tests__/senderPolicy.test.ts src/features/email/dtos --selectProjects unit`; invariantes: a coluna `PLATFORM` da tabela é igual ao V-12; nenhum model, rota ou serviço novo; o snapshot dos DTOs do vizinho só cresce | fecha ao abrir o PR |
| EC-PR-1 | EC-4 a EC-6 | a credencial só se prova com onde ela mora e quem fala com o Google | `npx jest src/features/email/__tests__/googleOAuthClient.test.ts --selectProjects unit`; invariantes: nenhum teste fala com o Google; chave e segredo nunca em texto na coluna; sem `MAIL_CRED` o servidor sobe; `EmailConnectionEvent` sem `update` nem `delete` no repositório; migration só cria tabela | fecha ao abrir o PR |
| EC-PR-2 | EC-7 a EC-11 | ligar, religar e desligar são a vida de uma ligação | critérios 1 (pelo serviço), 8, 11, 16 (primeira metade), 17, 18, 22; `npx jest src/features/email/__tests__/emailConnection --runInBand`; invariantes: toda mudança de estado é `UPDATE` condicional dentro da transação que grava o evento; a troca do código fica fora da transação; chave recebida e não guardada é revogada; nenhuma rota nova | fecha ao abrir o PR |
| EC-PR-3 | EC-12 a EC-18 | assumir, tetos, queda e teste são a vida de uma mensagem `TENANT` | critérios 2, 3 (pelo serviço), 4, 9, 13 a 15, 20, 23; `npx jest src/features/email/__tests__/tenantDelivery src/features/email/__tests__/tenantAttachment.integration.test.ts --runInBand`; invariantes: nenhum envio `TENANT` sem ligação `CONNECTED` na instrução que assume; tetos contados nessa instrução; limite e queda não gastam tentativa; `TENANT` nunca usa a credencial da env; critérios V-19 a V-24 seguem verdes | fecha ao abrir o PR |
| EC-PR-4 | EC-19 a EC-22 | são os fechos do que tem prazo | critérios 10, 12 e 26 (se houver); `npx jest src/features/email/__tests__/emailSweep.integration.test.ts src/jobs/__tests__ --runInBand`; invariantes: todo prazo do BRIEF tem um passo que o fecha (72 h, 7 dias, 10 min, 24 h do alerta); rodar a varredura duas vezes não muda nada; o ciclo comum continua em 3 leituras; sem F-EC-1 (a), o EC-21 não entra | fecha ao abrir o PR |
| EC-PR-5 | EC-23 a EC-25 | são as três decisões de uma pessoa sobre a fila | critérios 5, 6, 7, 19; `npx jest src/features/email/__tests__/uncertainDecision.integration.test.ts src/features/email/__tests__/emailSuppression.integration.test.ts --runInBand`; invariantes: `UNCERTAIN` só sai por escolha registrada na trilha; `PLATFORM` nunca sai de `UNCERTAIN`; bloqueio nunca é apagado nem reescrito | fecha ao abrir o PR |
| EC-PR-6 | EC-26 a EC-29 | rota, gate, OpenAPI e trilha entram juntos ou o inventário reprova | critérios 1, 3, 21; `npx jest src/features/email/__tests__/emailRoutes.acceptance.test.ts src/middleware/__tests__/tenantMemberGate.inventory.test.ts --runInBand`; invariantes: nenhuma rota de `/api/email` aberta ao funcionário; id de outra conta responde 404; nenhum 401 de negócio; segredo fora de toda resposta | fecha ao abrir o PR |
| EC-PR-7 | EC-30 a EC-35 | as telas consomem o EC-PR-6 | critérios 24, 25; `npx vitest run __tests__/settings/emailCaixa.test.tsx __tests__/settings/emailCallback.test.tsx __tests__/settings/faixaCaixaCaida.test.tsx` e build de produção (`withAuth`); paridade pt/en; `code` e `state` saem do endereço; a faixa nunca prende a página | fecha ao abrir o PR |
| EC-PR-8 | EC-36 a EC-38 | lista e ações da mesma tela | `npx vitest run __tests__/settings/emailEnvios.test.tsx`; paridade pt/en; os botões seguem `canResend` e `canMarkDelivered` do servidor | fecha ao abrir o PR |

O PRE-ADR estimou 3 PRs para este incremento. São 9 porque o teto de 15 arquivos corta a ligação em dois (EC-PR-1 e
EC-PR-2) e o envio em três (EC-PR-3 a EC-PR-5). Nenhuma peça sozinha quebra a `main`: até o EC-PR-6 não há rota, logo
não existe ligação e todo `enqueue` `TENANT` segue respondendo 400 como hoje. Por isso **não há `integration/<nome>`**.

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (acesso e credencial de terceiro;
EC-PR-1, EC-PR-3 e EC-PR-5 trazem migration).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| EC-PR-0 | `dev/email-tenant-contrato` | conferir `EmailDto.ts` (V-PR-0) | V-PR-0 na `main` | 6 arquivos, ~300 linhas | nada muda para quem usa | `git revert`; nada importa os arquivos novos |
| EC-PR-1 | `dev/email-tenant-credencial` | conferir `schema.prisma`, `factory.ts`, `config/env.ts`, compose, `GmailApiTransport` (V-PR-2) | EC-PR-0; V-PR-2 na `main` | 13 arquivos, ~700 linhas | DevOps cria o chaveiro `MAIL_CRED` em cada instância | `git revert`; tabelas ficam vazias |
| EC-PR-2 | `dev/email-tenant-ligacao` | conferir `factory.ts`, `auditCanonical.ts` | EC-PR-1 | 10 arquivos, ~750 linhas | nada muda para quem usa (sem rota) | `git revert` |
| EC-PR-3 | `dev/email-tenant-envio` | conferir `schema.prisma`, `EmailDeliveryService` e o transporte (V-PR-1, V-PR-2) | EC-PR-2; V-PR-1 e V-PR-2 na `main` | 14 arquivos, ~790 linhas | nada muda para quem usa (sem ligação possível) | `git revert`; colunas ficam nulas |
| EC-PR-4 | `dev/email-tenant-fechos` | conferir `EmailDeliveryScheduler.ts`, `PurgeDeletedRecords.ts`, `alertWebhook.ts`, `logEvents.ts` | EC-PR-3; resposta a F-EC-1 para o EC-21 | 11 arquivos, ~560 linhas | nada muda para quem usa | `git revert`; a fila deixa de vencer sozinha (não há fila sem o EC-PR-6) |
| EC-PR-5 | `dev/email-tenant-decisoes` | conferir `schema.prisma`, `auditCanonical.ts` | EC-PR-3 | 11 arquivos, ~600 linhas | nada muda para quem usa | `git revert`; tabela de bloqueio fica vazia |
| EC-PR-6 | `dev/email-tenant-rotas` | conferir `routes/index.ts`, `tenantMemberGate.ts`, `docs.paths.ts`, `auditCanonical.ts` | EC-PR-2 a EC-PR-5 | 12 arquivos, ~620 linhas (OpenAPI gerado não conta) | as rotas existem, sem tela | `git revert`; ligações feitas ficam sem uso; antes de reverter com cliente ligado, desligar as caixas (apaga as chaves) |
| EC-PR-7 | `dev/email-tenant-tela-caixa` | conferir `_app.tsx`, `Navbar.tsx`, `common.json` | EC-PR-6; `MAIL_CRED` provisionado | 13 arquivos, ~760 linhas | o dono liga a caixa; a equipe tem o roteiro | `git revert`; a caixa ligada segue enviando; desligar passa a ser pela API |
| EC-PR-8 | `dev/email-tenant-tela-envios` | conferir `common.json` | EC-PR-6; EC-PR-7 (menu e textos) | 7 arquivos, ~480 linhas | o dono vê os envios, resolve os incertos e bloqueia endereço | `git revert`; incertos ficam sem botão e perdem o corpo em 7 dias |

## Forks

| Fork | Pergunta | Opções e custo de cada uma | Recomendação | Fonte | Status |
|---|---|---|---|---|---|
| **F-EC-1** | Quando a caixa do salão cai, a Luminaris avisa o dono também por e-mail, pela caixa dela (`PLATFORM`)? | **(a)** Sim, um e-mail por queda ao e-mail de cadastro do dono. Custo: gasta 1 das 40 mensagens `PLATFORM` do dia da instância; é a Luminaris escrevendo ao dono sobre a operação dele, uma finalidade a mais além de segurança da conta. **(b)** Não: só a faixa na tela e, depois de 24 h com fila parada, o alerta para a equipe (PRE-ADR §3.5 e §12, como está). Custo: dono que não entra no sistema não fica sabendo; a cobrança por e-mail para e, em 72 h, as mensagens vencem. **(c)** Só a equipe liga para o dono depois do alerta de 24 h. Custo: um atendimento por queda | **(a)**: fecha o caso do dono que não abre o sistema, pelo mesmo caminho do aviso de prazo que você aprovou (F-PC-4: "na tela e vai por e-mail ao dono") | PRE-ADR §3.5, §12 (linha "Caixa do cliente cai e ninguém vê"); escolha 5 do PRE-ADR (a mensagem **do salão** nunca sai por `PLATFORM`; este aviso é da Luminaris) | **PENDENTE** |

Sem resposta, vale a (b): o EC-PR-4 sai sem o EC-21 e o critério 26 não se aplica. O Odoo não responde: não tem
caixa de terceiro por conta com aviso de queda ao dono (H16 guarda a chave e falha no envio).

### Leituras desta sessão, a confirmar

- "Enviar de novo" recomeça as 72 horas de fila e zera as tentativas. O PRE-ADR diz só "volta a `QUEUED`".
- "Chegou" continua disponível depois dos 7 dias e sem caixa ligada: é só um registro, não envia nada.
- Bloquear endereço à mão é regra do Odoo adotada (H15); o PRE-ADR não fala de devolução.

## Destino do dado que já existe e como reverter

- **Não há dado antigo:** nenhuma instância tem caixa ligada. `EmailMessage` (quando existir, pelo vizinho) ganha
  colunas anuláveis; linha antiga não é tocada.
- **Reverter:** cada PR com `git revert`; migrations aditivas, tabelas órfãs. Com cliente já ligado, **desligar as
  caixas antes** de reverter o EC-PR-6: é o único caminho que apaga as chaves. Chave que sobrar no banco continua
  cifrada e sem uso; apagar por comando é passo do DevOps, fora deste BRIEF.
- **Rotação do chaveiro:** nova versão em `MAIL_CRED_KEYS`; as linhas antigas abrem pela `keyVersion` gravada (H2).

## Pendente de validação externa

| Item | Por quê | Com quem |
|---|---|---|
| L-EMAIL-1 | Microsoft e contas gratuitas: transferência internacional. Não trava este BRIEF (só Gmail de empresa) | advogado, aberto em 19/12 |
| Prazo de guarda de `EmailMessage`, `EmailConnectionEvent` e `EmailSuppression` (trazem endereço de terceiro) | o dossiê pede o registro e não dá prazo (`lgpd-email-oauth/relatorio.md:59`). Até a resposta, só o corpo e a chave são apagados | advogado, no mesmo pacote do vizinho |

Regra legal usada no checklist, com origem: registro sem corpo, chave cifrada com a menor permissão e "desligar a
caixa apaga a chave" (`pesquisas-legais/lgpd-email-oauth/relatorio.md:59-61`). Nenhuma pesquisa legal nova.

## Insumos ausentes

- Se o Gmail troca a chave de renovação a cada uso: não li. O desenho não depende (o acesso fica em memória e a
  chave guardada é a da ligação), mas o EC-6 confere na resposta e, se vier chave nova, grava.
- Texto exato do erro do Gmail para destinatário malformado e para permissão insuficiente: não está na página lida
  (H14). O EC-16 trata o primeiro como `rejected` e o segundo como `domain_policy`; o implementador confere e grava no PR.
- Se seis meses sem uso derrubam a chave e se a sonda diária conta como uso: nota do nó, grau I. A sonda detecta a
  queda de qualquer forma.
- Se o envio pela API guarda cópia em "Enviados": PRE-ADR §3.2, grau A. O texto do botão (EC-37) depende disso; o
  implementador confere antes de escrever o texto e, se não guardar, troca por "confira com o cliente".
- Passo a passo do console do Google para o roteiro (EC-35): lido só na hora de escrever o roteiro.
- Como o cookie do PR #1741 se comporta na volta do Google (navegação vinda de outro site): não li. A página de
  volta chama a API depois de carregada, do mesmo site; o EC-32 testa com a sessão que estiver valendo.

## Achados fora de escopo

- `L-20261222-171825-727d`: o formato da recusa por limite do Gmail está lido (H14); o V-11 e o V-12 podem fechar o
  insumo ausente de lá. `dailyLimitExceeded` é cota do projeto, não da caixa.
- `L-20261222-171825-b43b`: devolução automática (contar e bloquear sozinho) pede ler a caixa; hoje só bloqueio à mão.
- `L-20261222-171826-3fd1`: a tela não sabe se o usuário é funcionário (H5); a faixa faz uma chamada que responde 403.
- `L-20261222-171826-ad4f`: trocar o segredo do aplicativo com a caixa `CONNECTED`, sem cancelar a fila. No Google
  o segredo não vence; na Microsoft vence em até 24 meses (incremento 4).

## Fora de escopo

- Gmail gratuito, Outlook de empresa e gratuito (incremento 4; BRIEF próprio depois de L-EMAIL-1). Fica pronto para
  ele: `provider` e `kind` como dado, um adaptador por serviço atrás de `MailTransport`, `SENDER_POLICY`.
- O aviso automático do pedido de liberação do segundo fator (PRE-ADR §3.7, incremento 2): é `PLATFORM`, depende do
  BRIEF do #1746 implementado e segue sem BRIEF (`L-20261222-150118-8c84`).
- Ler a caixa, tratar devolução sozinho, campanha, MCP dos assistentes, convite por e-mail, envio ao contador.
- Régua de cobrança, relatório agendado e alertas: consomem a porta; cada um no seu nó.
- Uma caixa por unidade; nome de remetente configurável; assinatura no rodapé.
- Segunda caixa por conta, ou cair para `PLATFORM` quando a do cliente falha (PRE-ADR, escolha 5: nunca).
- WhatsApp (é do BotAdmin).

## Dependências de merge

- `docs/adr/PRE-ADR-ENTREGA.md` (ponta `ead4e68a6`) · antes · deste BRIEF: o texto de §3.3 e §3.4 que sustenta D4.
- `BE-INCR-RECUPERAR-SENHA-brief.md` · antes · deste BRIEF: o PR daqui só abre com ele na `main`.
- V-PR-0 · antes · do EC-PR-0: o EC-2 edita o `EmailDto.ts` de lá.
- V-PR-1 e V-PR-2 · antes · do EC-PR-1 e do EC-PR-3: sem `EmailMessage`, `EmailDeliveryService` e o transporte não
  há o que estender. Se inverter, os EC criariam o paralelo que este BRIEF proíbe.
- EC-PR-0 → EC-PR-1 → EC-PR-2 → EC-PR-3 · nessa ordem: cada um importa o anterior.
- EC-PR-3 · antes · do EC-PR-4 e do EC-PR-5 (os dois podem andar juntos; os dois tocam `auditCanonical.ts` ou
  `schema.prisma`: quem entrar depois refaz a base).
- EC-PR-2 a EC-PR-5 · antes · do EC-PR-6: rota sem fecho deixaria fila que nunca vence.
- EC-PR-6 e chaveiro `MAIL_CRED` na instância · antes · do EC-PR-7: a tela ofereceria um botão que responde 503.
- EC-PR-7 · antes · do EC-PR-8: menu e textos comuns.
- Resposta a F-EC-1 · antes · do EC-21: sem ela o item não entra.
- PR #1741 (cookie de sessão) · antes ou depois · do EC-PR-7: quem entrar depois roda o critério 24 com a sessão nova.
- [[REGUA-COBRANCA]] e [[ALERTAS-ASSINATURAS]] · depois · do EC-PR-6.

## Write-set

- **EC-PR-0:** `server/src/features/email/dtos/**`, `server/src/features/email/domain/senderPolicy.ts`,
  `server/src/features/email/__tests__/**`.
- **EC-PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/email/**`,
  `server/src/lib/factory.ts`, `server/src/config/env.ts`, `server/.env.example`, `deploy/base/docker-compose.base.yml`.
- **EC-PR-2:** `server/src/features/email/**`, `server/src/lib/factory.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`.
- **EC-PR-3:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/email/**`,
  `server/src/config/env.ts`, `server/.env.example`.
- **EC-PR-4:** `server/src/features/email/**`, `server/src/jobs/EmailDeliveryScheduler.ts`,
  `server/src/jobs/PurgeDeletedRecords.ts`, `server/src/jobs/__tests__/**`, `server/src/lib/alertWebhook.ts`,
  `server/src/lib/logEvents.ts`.
- **EC-PR-5:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/email/**`,
  `server/src/lib/factory.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts`.
- **EC-PR-6:** `server/src/controllers/emailController.ts`, `server/src/routes/email.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs/email.paths.ts`, `server/src/routes/docs.paths.ts`,
  `server/src/middleware/tenantMemberGate.ts`, `server/src/middleware/__tests__/tenantMemberGate.*`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/features/email/__tests__/**`,
  `server/public/openapi.json`.
- **EC-PR-7:** `my-app/pages/settings/email/{index,callback}.tsx`, `my-app/features/email/**`,
  `my-app/lib/services/emailConnection.service.ts`, `my-app/pages/_app.tsx`, `my-app/components/layout/Navbar.tsx`,
  `my-app/public/locales/*/common.json`, `my-app/__tests__/settings/**`,
  `docs/operating-manual/ROTEIRO-APLICATIVO-OAUTH-CLIENTE.md`.
- **EC-PR-8:** `my-app/pages/settings/email/messages.tsx`, `my-app/features/email/**`,
  `my-app/lib/services/emailConnection.service.ts`, `my-app/public/locales/*/common.json`,
  `my-app/__tests__/settings/**`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs.paths.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/jobs/PurgeDeletedRecords.ts`,
  `server/src/lib/alertWebhook.ts`, `server/src/lib/logEvents.ts`, `server/public/openapi.json`,
  `my-app/pages/_app.tsx`, `my-app/public/locales/*/common.json`.

## Caso adversarial e checagem (OPS-001)

- **Adversarial tentado:** um dono mal-intencionado inicia a ligação, manda o endereço de autorização a outro dono
  (ou a um funcionário com caixa da empresa) e espera que a volta ligue a caixa da vítima na conta dele. O `state`
  é amarrado à conta que iniciou e a volta exige a sessão dela: a vítima, logada na própria conta, recebe `400
  mailbox_oauth_state_invalid` (critério 17). O que sobra: a vítima teria de entregar o `code` ao atacante por fora.
- **Os dois erros da revisão de hoje, conferidos aqui.** Estado que vence e ninguém fecha: `state` de 10 min
  (leitura recusa; purga apaga), fila de 72 h (EC-19 a), incerto de 7 dias (EC-20; a rota recusa antes da purga),
  `SENDING` de 10 min (V-9), alerta de 24 h (EC-19 c). História num campo só: quedas em `EmailConnectionEvent`,
  troca de caixa em linhas de `EmailConnection`, bloqueios em linhas de `EmailSuppression`, decisões na trilha.
- **Checagem que teria falhado:** o PRE-ADR tratava "o teto conta envio pela API" como inferido e o vizinho deixava
  o formato da recusa por ler. A página de erros do Gmail (H14) confirma o primeiro e dá o segundo; também mostrou
  que 200 não garante entrega, o que derruba qualquer plano de "marcar endereço ruim pela resposta do envio".
- **Segunda busca antes de "não existe":** endereço público da API (H4: três termos) e funcionário na tela (H5:
  dois termos).

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-EMAIL-CONECTORES-brief.md`, EC-PR-0 a EC-PR-8, na ordem das dependências
> de merge, depois dos PR-0, PR-1 e PR-2 do BRIEF de recuperar senha na `main`; o EC-21 só se o F-EC-1 for (a); o
> EC-PR-7 só com o chaveiro `MAIL_CRED` provisionado; revisão independente em todos.
