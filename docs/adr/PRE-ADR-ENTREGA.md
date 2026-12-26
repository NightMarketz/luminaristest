# PRE-ADR-ENTREGA — E-mail, exportação de relatórios e alertas com relatório agendado

- **Data:** 2026-12-22
- **Status:** **Accepted 2026-12-22**. O dono respondeu os cinco forks no chat, em 22/12/2026, nos 8º e 9º
  questionários: F-EN-1 (a), F-EN-2 (a), F-EN-3 (c), F-EN-4 (a), F-EN-5 (a). Falas literais no §8 e na cédula
  [`D-2026-12-22-ENTREGA-FORKS`](../plano/decisoes/D-2026-12-22-ENTREGA-FORKS.md). **Não é `executa`:** nenhum código
  está autorizado.
- **Verdade:** o servidor não envia e-mail e não tem "esqueci a senha"; a exportação em CSV e planilha de balancete,
  razão, balanço e DRE **já existe**; PDF de relatório, relatório agendado e alerta não existem.
- **Risco:** o ponto delicado é a troca de senha. Se o link sair pela caixa do cliente, ele fica na pasta de enviados
  de uma caixa que outras pessoas da empresa leem. Por isso há um remetente da própria Luminaris (F-EN-1, ratificado).
- **Nós:** [`EMAIL-CONECTORES`](../plano/nos/EMAIL-CONECTORES.md), [`RECUPERAR-SENHA`](../plano/nos/RECUPERAR-SENHA.md),
  [`EXPORT-RELATORIOS`](../plano/nos/EXPORT-RELATORIOS.md) e [`ALERTAS-ASSINATURAS`](../plano/nos/ALERTAS-ASSINATURAS.md).
  Os três últimos nasceram com a ratificação, em 22/12.
- **Autorização:** dono, chat, 22/12/2026, questionário e plano aprovado: *"Plano agora, código depois (Recomendado)"*
  (PR só de documento). A nota [`D-2026-12-22-LIDER-DE-MERCADO`](../plano/decisoes/D-2026-12-22-LIDER-DE-MERCADO.md),
  linha 39, traz: *"Entrega | PRE-ADR novo | EMAIL-CONECTORES, EXPORT-RELATORIOS, ALERTAS-ASSINATURAS"*.
  Cobre este PRE-ADR. **Não é `executa`**: não cobre nó, BRIEF nem código.
- **Divergências (passo 1 da `sessao-planejamento`):**
  1. O campo `autorizacao` do nó `EMAIL-CONECTORES` diz "não cobre PRE-ADR". A autorização de 22/12 é posterior e cobre.
  2. A proposta de outubro diz que balancete e DRE em planilha não existem
     (`docs/plano/PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md:204`). Hoje existem (§1, E3 a E5). O nó
     `EXPORT-RELATORIOS` fica menor do que a proposta descreve.
  3. Dois consumidores nasceram em 22/12 e não estavam no roteiro do nó: recuperar senha e o aviso do pedido de
     liberação do segundo fator (`L-20261222-150118-8c84`; BRIEF no PR #1746). Estão no desenho (§3).
- **Autor:** `sessao-planejamento` (agente). Os forks são do dono.
- **Base:** `origin/main` = `171e37f51`.

## TLDR

1. **Uma porta, dois remetentes.** Todo módulo pede "envie este e-mail" a uma única porta. Ela tem dois remetentes:
   `TENANT` (a caixa do cliente, por OAuth, decisão de 19/12) e `PLATFORM` (a Luminaris falando com o usuário dela).
2. **Senha e segundo fator saem por `PLATFORM`**, nunca pela caixa do cliente. `PLATFORM` é uma caixa paga da
   Luminaris no Google Workspace, pelo mesmo OAuth (F-EN-1 a). Uma caixa só para todas as instâncias: teto no §3.9.
3. **Reserva de quem perdeu a senha e não recebe e-mail:** o funcionário pede ao dono, que gera um link de senha nova (§3.6). O dono
   da conta usa a mesma liberação pela equipe que ele já aprovou para o segundo fator (F-EN-2).
4. **Exportação:** falta diário, fluxo de caixa, vencidos e caixa projetado, e falta PDF em todos. Entra no
   `DataExchange` que já existe, sem modelo novo. Arquivo grande é gerado fora do pedido HTTP.
5. **Relatório agendado e alerta:** duas tabelas Prisma e um job interno. A chave de cada ocorrência é gravada antes
   do envio, e o mesmo e-mail não sai duas vezes.
6. **Nenhum lançamento contábil.** Nada aqui escreve no razão.
7. **Fora:** WhatsApp (é do BotAdmin, dono, 03/12), campanha de marketing, ler a caixa, livro oficial em PDF,
   avisos de fatura da Luminaris (`COBRANCA-CANAL`).

## 0. Graus

**V** = li o arquivo nesta sessão · **I** = inferido do que li · **A** = assumido, não lido nesta sessão.

## 1. O que existe hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| E1 | O servidor não envia e-mail: nenhuma biblioteca nem serviço de envio. Duas buscas, com termos diferentes (`nodemailer\|sendgrid\|mailgun\|createTransport\|gmail.send\|graph.microsoft\|resend` e `forgot\|resetPassword\|reset-password`), só acham texto de documentação de rota | `server/src`, `server/package.json` | V |
| E2 | Não há "esqueci a senha". O botão da tela de login só mostra o aviso "ainda não está disponível. Peça a redefinição ao administrador da sua conta" | `my-app/pages/users/login.tsx:132-135`; rotas de login em `server/src/routes/auth.ts:27-30` (só `register`, `login`, `me`, `logout`) | V |
| E3 | Exportação em CSV e planilha já existe para balancete, razão, balanço e DRE, mais conciliação bancária, amostra de lançamentos e memórias fiscais | `server/src/features/accounting/dtos/DataExchangeDto.ts:15-31`; `DataExchangeExportService.ts:212,224,268,282` | V |
| E4 | A exportação roda dentro do pedido HTTP: monta a tabela inteira, serializa na memória e grava o arquivo. O job nasce `PROCESSING` e vira `EXPORTED` depois de o arquivo existir | `DataExchangeExportService.ts:524-560` | V |
| E5 | Rotas de exportar, listar, consultar e baixar o job | `server/src/routes/accounting.ts:328-335` | V |
| E6 | Os relatórios em tela existem: balancete, razão, balanço, DRE, fluxo de caixa, comparativo, diário, vencidos (`aging`), caixa projetado | `server/src/routes/accounting.ts:264-272` | V |
| E7 | **Não** há exportação de diário, fluxo de caixa, vencidos nem caixa projetado; a lista de tipos não os traz | `DataExchangeDto.ts:15-31` | V |
| E8 | PDF: um Chromium só, reaproveitado, sem limite de páginas abertas ao mesmo tempo e sem tempo máximo. Usado por recibo, aceite de pacote e DANFE. Nenhum relatório contábil usa | `server/src/lib/pdf.ts:2-8,41-56`; `ReceiptService.ts:76`; `PackageAcceptanceService.ts:14`; `DanfeService.ts:3` | V |
| E9 | Planilha e CSV: `serializeTable` monta o arquivo inteiro na memória | `server/src/lib/spreadsheet.ts:152-172` | V |
| E10 | Segredo cifrado com chave por env, com versão e rotação. Já serve a pagamento, certificado fiscal, PSC, DP e chave de IA | `server/src/lib/secretBox.ts:36-52,81`; `LlmCredential.model.ts:5` | V |
| E11 | Jobs internos, um processo só, sem fila externa. Nove agendadores ligados no início do servidor | `server/src/server.ts:59-67`; molde em `server/src/jobs/ProposalExpiryScheduler.ts:1-60` | V |
| E12 | Já há dois precedentes de "linha com estado + varredura por agendador": job de exportação preso vira `FAILED`; job de recálculo `PENDING` é varrido | `server/src/jobs/DataExchangeStaleSweepScheduler.ts:40`; `LegalParamsRecalcScheduler.ts:3` | V |
| E13 | Funcionário não alcança `/api/accounting/**` nem `/api/analytics/**`: as duas famílias são "só dono" | `server/src/middleware/tenantMemberGate.ts:62-66` | V |
| E14 | O usuário tem e-mail obrigatório e único, e não tem telefone. O e-mail nunca foi confirmado por mensagem | `server/prisma/schema.prisma:17-24`; BRIEF do segundo fator, linha 104; a falta de confirmação segue de E1 | V / I |
| E15 | Trocar a senha invalida as sessões abertas (`tokenVersion`) | `server/src/features/users/services/UserService.ts:106-135,204` | V |
| E16 | Não há tabela de assinatura de relatório, alerta, orçamento nem registro de e-mail | `server/prisma/schema.prisma` (busca por `Alert\|Subscription\|Notification\|Budget\|Outbox\|Mail\|Email`: só `CrmReportDefinition`, linha 144) | V |
| E17 | Os prazos fiscais estão pesquisados em dossiê. Como dado no sistema, só achei o vencimento da CBS | `pesquisas-legais/ciclo-fiscal-prazos/relatorio.md:14-30`; `server/src/features/accounting/models/ibsCbsParams.ts` | V / I |
| E18 | O alerta operacional que existe é um webhook para a equipe, não para o cliente | `server/src/lib/alertWebhook.ts:1-17` | V |
| E19 | Topologia: uma instância e uma env por cliente | `docs/adr/ADR-M2-deploy-topology.md:41-44` | V |
| E20 | O aviso do pedido de liberação do segundo fator hoje é feito à mão pelo operador e declarado no comando | BRIEF do PR #1746, itens 46 e linhas 197-200 (`origin/dev/brief-segundo-fator`) | V |
| E21 | A régua de cobrança chama o e-mail por passo, com idempotência por (título, versão da política, passo) | `docs/adr/PRE-ADR-VENDA-RECEBIVEL.md:540,576` | V |

**Nó coberto?** Nenhum sai inteiro. `EXPORT-RELATORIOS` perde quatro itens (E3). O que sobra está no §4.

## 2. Fronteira (Prisma × DynamicTable)

Aplicadas as quatro perguntas e os gatilhos da `module-boundary-selector` (SEL-001).

```
## Registro de Fronteira — EmailConnection, EmailMessage, ReportSubscription, DataAlert
- Camada: Prisma first-class            [V: pergunta 3, unicidade é invariante de idempotência (um e-mail por chave);
                                          pergunta 4, o job interno escreve fora do motor de tabelas; e nenhuma delas é
                                          tabela que o usuário desenha (STOP do CLAUDE.md)]
- Tipo (se DT): n/a
- Contratos implícitos de nome: nenhum; ninguém lê estas tabelas por nome de campo de DynamicTable
- Alfândega: n/a; nada vai ao razão
- Riscos anotados: `@@unique` de idempotência não convive com soft-delete; por isso EmailMessage não tem soft-delete
- Roteamento: Model → Repository → Policy → Service → DTO Zod → Controller → Route, com Factory
- Forks do dono: F-EN-1 a F-EN-5 (ratificados em 22/12)
```

A exportação **não ganha modelo**: reusa `DataExchangeJob` (E3 a E5). *Verificado.*

## 3. `EMAIL-CONECTORES` — desenho

### 3.1 A porta

Um serviço só (`EmailDeliveryService`) recebe o pedido. Só um adaptador por serviço conhece Google ou Microsoft
(proposta do nó, `EMAIL-CONECTORES.md:42`).

```ts
// Esboço. A sessão de feature materializa em Zod antes da lógica.
const SendEmailRequest = z.object({
  sender: z.enum(['TENANT', 'PLATFORM']),
  purpose: z.enum(['PASSWORD_RESET', 'PASSWORD_CHANGED_NOTICE', 'SECOND_FACTOR_RESET_NOTICE',
                   'COLLECTION_STEP', 'REPORT_SUBSCRIPTION', 'DATA_ALERT', 'MAILBOX_TEST']),
  idempotencyKey: z.string().min(8).max(200),       // quem chama monta; ver 3.4
  to: z.array(z.string().email()).min(1).max(20),
  templateKey: z.string().max(80),
  locale: z.enum(['pt', 'en']),
  vars: z.record(z.string(), z.union([z.string(), z.number()])),
  attachmentJobIds: z.array(z.string()).max(3).default([]),   // só artefato de DataExchangeJob do mesmo escopo
  contactRef: z.object({ kind: z.string().max(40), id: z.string() }).optional(),
}).strict();
// resposta
const SendEmailResult = z.object({
  messageId: z.string(),
  status: z.enum(['QUEUED', 'SENT', 'FAILED', 'UNCERTAIN', 'DUPLICATE']),
}).strict();
```

O par (`sender`, `purpose`) é fixo no código. `PASSWORD_RESET`, `PASSWORD_CHANGED_NOTICE` e
`SECOND_FACTOR_RESET_NOTICE` só aceitam `PLATFORM`. `COLLECTION_STEP`, `REPORT_SUBSCRIPTION`, `DATA_ALERT` e
`MAILBOX_TEST` só aceitam `TENANT`. Par fora da tabela: erro de programação, o teste de inventário reprova.

**O que a régua de cobrança chama (F-VR-12):** `enqueue` com `sender: 'TENANT'`, `purpose: 'COLLECTION_STEP'`,
`idempotencyKey = collection:<id do título>:<versão da política>:<passo>` (E21) e `contactRef` do cliente. O passo de
WhatsApp **não** passa por esta porta: vai ao BotAdmin. Sem caixa ligada, a porta responde
`400 tenant_mailbox_not_connected` e a régua grava o passo como não enviado, com o motivo.

### 3.2 Por que dois remetentes

Recuperar senha e o aviso do segundo fator são mensagens **da Luminaris para o usuário dela**. Não são do salão para o
cliente do salão. Três motivos para não saírem pela caixa do cliente:

1. **Quem perdeu a senha não pode depender da caixa da própria empresa.** Ela pode não estar ligada, ou ter caído: no
   Google, trocar a senha ou ficar seis meses sem uso derruba a ligação (`EMAIL-CONECTORES.md`, tabela "Um aplicativo por cliente", V).
2. **O link ficaria na pasta de enviados da caixa da empresa.** Quem lê essa caixa trocaria a senha do dono.
   Grau **A**: o envio pela API do Gmail guarda cópia em "Enviados"; na Microsoft a cópia pode ser desligada por
   pedido. Não li as duas páginas nesta sessão.
3. **Papel na LGPD.** Pela caixa do cliente, a Luminaris é operadora e o cliente é o controlador
   (`pesquisas-legais/lgpd-email-oauth/relatorio.md:30-34`, I). No login e na segurança da conta, quem decide o
   tratamento é a Luminaris. Misturar os dois apaga a separação que o dossiê usa.

O aviso do segundo fator tem um motivo a mais: ele existe para alertar o dono de que **alguém pediu** a liberação. Se
quem pediu controla a caixa da empresa, o aviso pela caixa da empresa não avisa ninguém.

A caixa do remetente `PLATFORM` é uma conta paga da Luminaris no Google Workspace (**F-EN-1 a**, ratificado).

### 3.3 Dado e estados

| Tabela | Campos principais | Estados |
|---|---|---|
| `EmailConnection` | escopo da conta (`userId` do dono), provedor (`GMAIL`\|`OUTLOOK`), tipo (`EMPRESA`\|`GRATUITA`), endereço, identificador do aplicativo, segredo do aplicativo e chave de renovação **cifrados** (`secretBox`, chaveiro próprio `MAIL_CRED`), `lastOkAt`, `brokenAt`, `brokenReason` | `CONNECTED` → `BROKEN` → `CONNECTED` (religar) · qualquer → `DISCONNECTED` |
| `EmailMessage` | escopo, `sender`, `purpose`, `idempotencyKey`, destinatários, `templateKey`, `locale`, corpo pronto (só enquanto não terminou), `attempts`, `nextAttemptAt`, `providerMessageId`, `failureType`, `contactRef`, quem pediu | `QUEUED` → `SENDING` → `SENT` \| `FAILED` \| `UNCERTAIN`; `QUEUED` → `CANCELLED`; `UNCERTAIN` → `QUEUED` \| `SENT`, só por escolha da pessoa e só `TENANT` |

- `@@unique([userId, idempotencyKey])` em `EmailMessage`. Sem soft-delete nessa tabela.
- **Desligar a caixa apaga a chave** (dossiê §4.2, `relatorio.md:61`). A linha fica, sem segredo, para a trilha.
- **Registro sem o corpo** (dossiê §4.1, `relatorio.md:60`). O corpo pronto é apagado quando a mensagem chega a
  `SENT`, `FAILED` ou `CANCELLED`. Fica: quem pediu, quando, para quem, finalidade e resultado. Em `UNCERTAIN`, a
  mensagem `TENANT` guarda o corpo por **até 7 dias**, porque a tela oferece "enviar de novo" (§3.4); a `PLATFORM`
  não tem essa tela e apaga na hora.
- **O link de senha nunca é gravado.** `PASSWORD_RESET` não passa pela fila: o texto é montado na memória, enviado uma
  vez e descartado. O banco guarda só o resumo do segredo (§3.6, item 3). Um corpo na fila guardaria o segredo aberto.
- `PLATFORM` não tem linha em `EmailConnection`: a credencial fica na env da instância (E19), como as outras chaves.
- Multiunidade: **uma caixa por conta** na primeira versão. O nome da unidade vai no assunto. (Escolha 4.)

### 3.4 Não enviar duas vezes

Google e Microsoft não oferecem chave de idempotência no envio (**A**). A garantia é nossa, em três passos:

1. **A intenção vem antes do efeito.** `enqueue` insere a linha `QUEUED`. Chave repetida: o banco recusa, a porta lê a
   linha que já existe e devolve `DUPLICATE` com o `messageId` dela. Nada é enviado.
2. **Um só dono por envio.** O envio parte de `UPDATE … SET status='SENDING' WHERE id=? AND status='QUEUED'`. Quem não
   mudou a linha não envia. Vale para o pedido HTTP e para o agendador.
3. **Na dúvida, não reenvia.** Se o provedor recusou com resposta clara, a linha volta a `QUEUED` com espera crescente
   (1 min, 5 min, 30 min, 2 h; no máximo 4 tentativas; depois `FAILED`). Se o processo caiu ou o tempo esgotou
   **depois** de o pedido sair, não sabemos se chegou: a linha `SENDING` com mais de 10 minutos vira `UNCERTAIN`, aparece
   na tela de envios com dois botões, "enviar de novo" (volta a `QUEUED`) e "chegou" (vai a `SENT`), e **não** é
   reenviada sozinha. Passados 7 dias sem escolha, o corpo é apagado e os botões somem.

Exceção declarada: `PASSWORD_RESET` tem uma tentativa só e não ganha botão. A pessoa pede outro link, e o novo anula o
antigo.

O ERP de referência faz diferente: o Odoo guarda a mensagem na fila com estados `outgoing`, `sent`, `exception` e
`cancel` e um tipo de falha, e o cron reprocessa as `outgoing` (`addons/mail/models/mail_mail.py:79-100,231-252`,
ramo 20.0, commit `6f8e8e4`). Adotamos os estados e o tipo de falha. O `UNCERTAIN` é nosso.

### 3.5 Ligar a caixa do cliente (`TENANT`)

Decidido em 19/12 e **não reaberto**: OAuth, um aplicativo por cliente, Gmail e Outlook (empresa e gratuitos), só
envio. Gmail da empresa primeiro; os outros três depois da resposta do advogado a L-EMAIL-1
(`D-2026-12-19-EMAIL-TRES-LIGACOES.md:42-45`).

| Passo | Comportamento |
|---|---|
| Ligar | O dono informa o identificador e o segredo do aplicativo, clica em "Entrar com Google" (ou Microsoft), autoriza só o envio (`gmail.send` ou `Mail.Send`). A volta confere o `state` (anti-falsificação) e grava a chave cifrada |
| Testar | Botão "enviar teste" manda um e-mail ao próprio endereço ligado (`MAILBOX_TEST`) |
| Cair | Recusa de credencial em qualquer envio: `BROKEN`, com motivo. A tela mostra uma faixa a quem é dono, em toda página. As mensagens `TENANT` ficam em `QUEUED` por até 72 h e depois viram `FAILED` |
| Religar | Novo consentimento; a linha volta a `CONNECTED`; a fila anda |
| Desligar | Apaga a chave; cancela as `QUEUED` |

- **Quem pode:** só o dono da conta. A família nova de rotas entra como "só dono" em `tenantMemberGate.ts`.
- **Sem remetente de reserva:** mensagem `TENANT` **nunca** cai para `PLATFORM`. A Luminaris não cobra o cliente do
  salão em nome próprio. (Escolha 5.)
- **Erros:** credencial do aplicativo inválida `400 mailbox_app_invalid`; consentimento negado
  `400 mailbox_consent_denied`; caixa caída `400 tenant_mailbox_broken`. Nunca 401, que desloga a tela.
- **Quem cria o aplicativo de OAuth na conta do cliente:** o cliente, com um roteiro nosso, ou a equipe quando ele
  pedir (**F-EN-3 c**, ratificado). O roteiro é entrega do incremento 3.

### 3.6 Recuperar senha (`PLATFORM`)

Regra de produto consultada no Odoo 20.0 (`addons/auth_signup`, commit `6f8e8e4`):

| Ponto | Odoo | Aqui |
|---|---|---|
| Validade do link | 4 horas por padrão (`res_partner.py:186-188`) | **1 hora** (escolha 1: mais curto; quem perdeu o prazo pede outro) |
| Uso único | o link morre quando a pessoa entra: a data do último login faz parte do que é assinado (`res_partner.py:182-192`) | o link morre no uso, no login seguinte, quando outro link é pedido e quando a senha ou o e-mail da conta muda por qualquer caminho |
| Servidor de e-mail fora | erro "Could not contact the mail server" a quem pediu (`res_users.py:161-163`) | a tela responde igual em todos os casos (não revela se a conta existe); a falha vai ao alerta da equipe |
| Reserva | o administrador gera o link para **outro** usuário, nunca para si (`res_users.py:165-176`) | o dono gera um link para o funcionário e nunca digita nem vê a senha dele. Hoje ele não consegue nem trocar a senha pela tela: só a própria pessoa ou o papel `ADMIN` altera um usuário (`UserPolicy.ts:54-58`, V). O desenho fica para o BRIEF do nó `RECUPERAR-SENHA`, ainda não mergeado, e espera a tela de funcionários (UT-2.2); o dono da conta: F-EN-2 |

Comportamentos:

1. `POST /api/auth/password-reset/request { loginId }` responde **200 com o mesmo corpo** para conta que existe, que
   não existe e para e-mail fora do ar. Não revela nada.
2. Limite: por conta, 3 pedidos por hora e **10 em 24 horas**; por endereço de rede, 10 por hora. **Conta antes de
   conferir**, de forma atômica. Acima do limite a resposta continua 200, sem envio. Custo aceito: quem souber o login
   de alguém pode gastar os 10 e deixar a pessoa sem link novo até o dia seguinte; os 10 chegam à caixa dela, valem 1
   hora cada, e a saída é a liberação da equipe (§3.6.1).
3. O segredo do link tem 32 bytes aleatórios. O banco guarda só o resumo (hash), a validade e o uso.
4. `POST /api/auth/password-reset/confirm { token, newPassword }` troca a senha por `UPDATE` condicional
   (`usedAt IS NULL` e dentro da validade), sobe o `tokenVersion` (E15: todas as sessões caem) e **não** abre sessão.
5. **O segundo fator não muda.** Quem tem segundo fator ligado troca a senha e continua precisando dele para entrar.
   O link de senha nunca desliga, pula nem substitui o segundo fator.
6. Depois da troca, sai o aviso "sua senha foi trocada" (`PASSWORD_CHANGED_NOTICE`) ao mesmo endereço.
7. Erros: link inválido, vencido ou já usado → `400 password_reset_invalid`, um código só. Senha fraca → 400 de
   validação. Nunca 401.
8. Vale para dono e funcionário: os dois são `User` comum (`PRE-ADR-USUARIOS-DO-TENANT.md:114`, F-UT-1 a).

Bordas:

| Borda | Resposta |
|---|---|
| Dado antigo | Não há pedido de troca gravado antes; a tabela nasce vazia. O texto `forgotPasswordSoon` sai da tela |
| Repetição | Segundo pedido anula o primeiro link. Segundo `confirm` com o mesmo link: 400 |
| Concorrência | Dois `confirm` ao mesmo tempo: o `UPDATE` condicional deixa um vencer; o outro recebe 400 |
| Uso errado | `loginId` vazio: 400 de validação; `token` ausente: 400 |
| Quem pode | Rota pública, com os três limites |
| Contagem | Conta por hora cheia; recomeça na hora seguinte; o contador dura 24 h |
| Limite que recusa | Os três limites recusam o envio em silêncio; nada só impresso |
| Efeito ao lado | Uma linha em `EmailMessage`; um evento de auditoria sem o e-mail em claro |
| `PLATFORM` sem credencial na env | O pedido responde 200; grava `FAILED` com `platform_mail_not_configured`; dispara o alerta da equipe (E18) |

### 3.6.1 Liberação da senha do dono pela equipe (F-EN-2 a)

O dono aprovou a **mesma liberação do segundo fator**: vídeo com documento com foto, conferido com o CNPJ da conta,
espera de 24 horas, comando no servidor com registro. Conferi o texto com o BRIEF do segundo fator
(`origin/dev/brief-segundo-fator`, ponta `7c252a26a`, PR #1746):

| Ponto | O que o BRIEF do segundo fator diz | O que vale para a senha |
|---|---|---|
| Comando | `second-factor:reset abrir`; **conta sem fator ligado: não escreve, sai 0** (item 46). "Esqueci a senha" está fora dele (linha 21) | O comando de lá não serve. O BRIEF de senha traz um comando irmão, com as mesmas conferências, os mesmos estados e a mesma espera. Depende do PR-8 de lá |
| Um pedido por conta, cancelável por quem está logado, com a senha | itens 45 e 49 | Igual. Quem ainda tem a senha entra, vê a faixa e cancela. Trocar a senha ou o e-mail da conta também cancela |
| Efetivar | desliga o fator depois de `availableAt` (item 47) | **Não define senha.** Imprime um link de uso único, válido por 1 hora, o mesmo do §3.6. O operador entrega o link à pessoa numa segunda chamada. A equipe nunca conhece a senha |
| Segundo fator | — | A troca de senha não desliga o fator. Quem perdeu os dois abre os dois pedidos na mesma conferência |
| Telefone do aviso | pedido ao ligar o fator (item 18) | **Telefone de recuperação da conta**, de todo dono, com ou sem segundo fator (resposta abaixo). Os dois fluxos leem o mesmo dado |

**Para onde vai o aviso das 24 horas na troca de senha:** e-mail cadastrado (automático, `PLATFORM`), telefone de
recuperação (à mão, como no BRIEF do segundo fator) e faixa em toda página logada. Vale para todo dono de conta.

**Telefone de recuperação** (dono, chat, 22/12/2026, 10º questionário: "Pedir a todo dono (Recomendado)"; texto da
opção: "Um campo no cadastro e, para quem já usa, um pedido no próximo login. Serve só para avisar em caso de
recuperação. É mais um dado pessoal guardado."). O que o BRIEF herda:

| Ponto | Regra |
|---|---|
| Onde mora | Tabela própria da conta, `UserRecoveryContact`, com um histórico ao lado: uma linha por número trocado, com a data. Não é coluna do `User`, para não vazar nas respostas que devolvem o usuário, nem da linha do segundo fator, que some ao desligar. Nasce no primeiro dos dois nós que for implementado; hoje é o BRIEF do segundo fator (PR #1746) |
| Quem informa | A conta dona de dados. O funcionário não: quem o libera é o dono |
| Conta nova | Campo do cadastro |
| Conta que já existe | Uma tela logo depois do login, até informar. *Leitura da sessão:* é obrigatório, porque "Opcional" era outra opção e não foi escolhida |
| Trocar | Com segundo fator ligado, pede o código. Sem ele, pede a senha atual e avisa no e-mail cadastrado. Nos dois casos **todo** número trocado nos últimos 30 dias é avisado, não só o último: duas trocas seguidas não podem apagar o número verdadeiro |
| Uso | Só avisar o titular de um pedido de recuperação. Não serve para login, SMS nem contato comercial. A tela mostra os 4 últimos dígitos; fica fora da trilha e do log |
| Apagar | Quando a conta é apagada. Desligar o segundo fator não apaga: a finalidade continua |

Pesquisa que sustenta o campo novo:

- O `User` não tem telefone (E14).
- Os outros telefones do banco não são do dono: `CompanySigner.fone` (`server/prisma/schema.prisma:2236`, quem assina
  a ECD) e `AccountingContact.phone` (`schema.prisma:2815`, o contador). Avisar um deles contaria um evento de
  segurança a um terceiro. **Não usar.** *Verificado.*
- O módulo de unidades não guarda telefone (`UnitsModule.ts`, busca por `phone` vazia). *Verificado.*
- O Odoo não tem liberação pela equipe: só outro administrador gera o link (§3.6). Não há regra a adotar.

### 3.7 Aviso do pedido de liberação do segundo fator (`PLATFORM`)

Fecha `L-20261222-150118-8c84`. O comando `second-factor:reset abrir` (BRIEF do PR #1746, item 46) passa a chamar a
porta com `purpose: 'SECOND_FACTOR_RESET_NOTICE'` e `idempotencyKey = 2fa-reset:<id do pedido>:aberto`. O que muda:

- A declaração manual `--avisei-email` deixa de existir quando o envio volta `SENT`.
- Se o envio falhar, o operador avisa por outra caixa e só então declara `--avisei-email`; sem isso o comando **não
  abre** o pedido. As 24 horas só contam com o aviso enviado. A reserva não pode depender da caixa que caiu (§3.8).
- O aviso ao telefone de recuperação (§3.6.1) continua à mão: WhatsApp é do BotAdmin.

Depende de o BRIEF do segundo fator estar implementado. É uma fatia pequena, depois dele.

### 3.8 Limites de envio dos provedores

Lidos em 22/12/2026 nas páginas oficiais.

| Caixa | Limite | Fonte | Grau |
|---|---|---|---|
| Google Workspace, conta paga | 2 000 mensagens por usuário em janela móvel de 24 h; 3 000 destinatários únicos por dia, 2 000 deles de fora; 500 destinatários por mensagem pela API | [Gmail sending limits](https://knowledge.workspace.google.com/admin/gmail/gmail-sending-limits-in-google-workspace) | V |
| Google Workspace, conta em teste | 500 mensagens por dia; não aumenta durante o teste | mesma página | V |
| Passou do teto no Google | erro "You reached a Gmail sending limit"; a conta **não envia por até 24 h**, continua recebendo | mesma página | V |
| Microsoft 365 | 10 000 destinatários por dia; 30 mensagens por minuto; acima do ritmo, a mensagem é recusada e o cliente tenta de novo | [Exchange Online limits](https://learn.microsoft.com/en-us/office365/servicedescriptions/exchange-online-service-description/exchange-online-limits) | V |
| Microsoft 365 com domínio padrão `onmicrosoft.com` | 100 destinatários de fora por organização em 24 h; depois, devolução com o código `550 5.7.236` | mesma página | V |
| Gmail gratuito e Outlook.com gratuito | não lido | — | — |

A página do Google não diz se o teto de 2 000 conta envio pela API. Tratamos como se contasse (**I**).

**Caixa da Luminaris (`PLATFORM`): uma só para todas as instâncias.** O teto de 2 000 em 24 h é a **soma** do que
todas as instâncias enviam, e uma instância não enxerga o consumo das outras (E19).

- Cada instância tem um teto próprio de `PLATFORM`: **40 mensagens em 24 h**, por env. Com 50 instâncias, a soma no
  pior caso é 2 000. **Destas 40, o link de senha usa no máximo 30**; os avisos de segurança podem usar as 40. Uma
  conta sozinha gasta no máximo 10 (§3.6, item 2), então pedidos repetidos para uma pessoa não calam a instância.
- Bateu no teto da instância: a mensagem vira `FAILED` com `platform_quota_instance`, o alerta da equipe dispara
  (E18) e a tela de "esqueci a senha" continua respondendo igual. Não fica em fila: o link vale 1 hora. O aviso de
  segurança, que não vence, espera na fila até 48 h (BE-INCR-RECUPERAR-SENHA, critério 40).
- O Google recusou por limite (teto geral): `FAILED` com `platform_quota_provider` e alerta da equipe. **Nenhuma
  instância envia senha nem aviso por até 24 h.** Quem precisar entra pela liberação da equipe (§3.6.1), que não
  depende desta caixa: o aviso sai à mão, por outra, e o operador declara.
- Passou de 50 clientes, ou houve um alerta de teto: segunda caixa ou o serviço de retransmissão do Google, que tem
  limites próprios (não lidos). É decisão de operação, com dado de volume.
- Conta em teste (500 por dia) não serve: a conta tem de ser paga antes do primeiro cliente.

**Caixa do cliente (`TENANT`):**

- Teto nosso por conta: 500 mensagens em 24 h (escolha 6), abaixo do Google pago e igual ao da conta em teste.
  Caixa gratuita: 100 em 24 h até o limite real ser lido.
- Ritmo: no máximo 20 mensagens por minuto, abaixo das 30 da Microsoft.
- Bateu no nosso teto: as mensagens ficam `QUEUED` e saem quando a janela abrir, dentro das 72 h do §3.5.
- O provedor recusou por limite: **não** é caixa caída. As mensagens voltam a `QUEUED` com nova tentativa em 1 hora,
  a tela de envios mostra "limite do provedor atingido" e a régua não repete o passo.
- Endereço `onmicrosoft.com`: a tela de ligar avisa do teto de 100 e recomenda o domínio próprio.

### 3.9 O que o dono providencia (passo humano, fora de sessão de agente)

1. Uma conta **paga** do Google Workspace no domínio da Luminaris, com uma caixa só para estes envios.
2. No DNS do domínio: SPF, DKIM e DMARC. Sem eles a mensagem de troca de senha cai em spam ou é recusada (**A**: não
   li a página de requisitos do Google nesta sessão).
3. O aplicativo de OAuth interno nessa conta, com permissão só de envio, e a chave de renovação.
4. A chave na env de cada instância, pelo roteiro de deploy. Vazou uma: troca em todas (texto da opção que o dono
   escolheu).
5. Uma pessoa que leia as respostas e as devoluções dessa caixa.

### 3.10 O que não entra

Ler a caixa (itens 5 a 10 do dossiê; L-EMAIL-2 e L-EMAIL-3), campanha, MCP dos assistentes (ligação 3), convite de
funcionário por e-mail (F-UT-9 ficou com link), envio ao contador (`ADR-CONTADOR-DELIVERY`, F-CD1, tem canal próprio).

## 4. `EXPORT-RELATORIOS` — desenho

### 4.1 O que falta

| Relatório | CSV e planilha | PDF |
|---|---|---|
| Balancete, razão, balanço, DRE | **existe** (E3) | falta |
| Diário, fluxo de caixa, vencidos, caixa projetado | falta (E7) | falta |

### 4.2 Como entra

- **Sem modelo novo.** Quatro tipos novos na lista do `DataExchange` (`EXPORT_DAILY_JOURNAL`, `EXPORT_CASH_FLOW`,
  `EXPORT_AGING`, `EXPORT_CASH_FORECAST`) e o formato `pdf` ao lado de `csv` e `xlsx`. Cada tipo lê do serviço de
  relatório que a tela já usa (E6): o número do arquivo é o da tela.
- **PDF:** um modelo HTML por relatório, convertido por `htmlToPdf` (E8), como recibo e DANFE. Cabeçalho com empresa,
  unidade, período e data de geração; rodapé com página "n de N". O rodapé diz "relatório gerencial".
- **PDF se prova medindo no Chromium**, folha por folha: nenhuma linha cortada, nenhuma coluna fora da folha. Teste de
  texto não prova leiaute.
- **Quem pode:** quem já lê o relatório (`policy.canRead`, `DataExchangeExportService.ts:525`). Funcionário não
  alcança (E13). Abrir para funcionário é fork futuro, não deste documento.
- **Multiunidade:** o escopo já é conta e unidade (`AccountingScope`). Consolidado de várias unidades fica fora.
- **Repetição:** dois pedidos iguais geram dois jobs e dois arquivos. É leitura; não há efeito a proteger.
- **Dado que já existe:** os jobs antigos seguem válidos. Os tipos e o formato são aditivos; o snapshot de DTO muda.

### 4.3 Relatório grande

Hoje tudo roda dentro do pedido (E4) e a planilha é montada inteira na memória (E9). O alvo do destino §14 é
"p95 ≤ 3 s para balancete, DRE e BP de um mês, com 50 mil lançamentos" e "p95 ≤ 500 ms para uma página de lista".

| Regra | Número | Grau |
|---|---|---|
| `POST /data-exchange/exports` responde com o job em `PROCESSING` e a geração segue fora do pedido, no mesmo processo. A tela consulta `GET /jobs/:id`, que já existe | resposta do POST: p95 ≤ 500 ms | proposta |
| Uma geração de PDF por vez; as outras esperam, até um teto. Fila cheia: `409`, tente de novo | 1 página do Chromium por vez; até 4 na espera | proposta |
| Tempo máximo por PDF; estourou, o job vira `FAILED` com motivo | 60 s | proposta, a medir |
| Teto de linhas no PDF; acima, `400 export_too_large_for_pdf` sugerindo planilha | 5 000 linhas (cerca de 100 folhas) | **A**, a medir no Chromium |
| Teto de linhas em planilha e CSV | 200 000 linhas | **A**, a medir |
| Enquanto um arquivo de 100 mil linhas é gerado, a lista continua no alvo | p95 de lista ≤ 500 ms (§14) | alvo; a medição é do BRIEF |
| Job preso em `PROCESSING` | vira `FAILED` pela varredura que já existe (E12), que derruba quem passou de 10 min sem mudar (`DataExchange.model.ts:114`). Com 4 na espera e 60 s cada, a espera não chega a 5 min; e o relógio do job recomeça quando a geração dele começa | V a varredura; proposta o resto |

A mudança de "pronto na resposta" para "pronto depois" atinge as telas que já exportam (`ImportExportPanel.tsx`,
`DeliveryPanel.tsx`). O BRIEF confere se elas já esperam o job. É **insumo ausente** (§10).

Referência: o ERPNext gera relatório pesado em segundo plano ("Prepared Report"), com tempo máximo por relatório e
limpeza em 14 dias por padrão, ajustável (`frappe/hooks.py:606` e `core/doctype/log_settings/log_settings.py:85-95`; os
30 dias de `prepared_report.py:57-58` são só o padrão da função, version-16, commit `1e59ebb`). Lá
a fila é externa (Redis); aqui é o processo único (T11).

### 4.4 O que não entra

Livro Diário e Razão com termo de abertura e encerramento (livro oficial em papel): **fora**, com pesquisa legal
pendente (§9 e lacuna na caixa). PowerPoint. Relatórios do construtor do CRM (`RB-CONTABIL` é outro PRE-ADR).

## 5. `ALERTAS-ASSINATURAS` — desenho

### 5.1 O que os ERPs fazem

| Ponto | Odoo 20.0 Community | ERPNext / Frappe version-16 |
|---|---|---|
| Relatório periódico por e-mail | só o "digest": indicadores no corpo, sem anexo; diário, semanal, mensal ou trimestral; cada usuário se inscreve; quem não entra no sistema recebe com menos frequência (`addons/digest/models/digest.py:31-36,116-170`) | "Auto Email Report": relatório com filtros, formato HTML, XLSX, CSV ou PDF, frequência diária, dias úteis, semanal ou mensal, "enviar só se houver dado", teto de linhas (100 por padrão), teto de 20 por usuário (`auto_email_report.py:56-63,98-107,153,166`) |
| Destinatário | usuários do sistema | lista livre de e-mails |
| Alerta por condição | não achei no Community | "Notification": por documento, com "dias antes", "dias depois" e "mudou de valor" (`notification.json:141`) |

Relatório financeiro com exportação é do Odoo Enterprise, que a skill não consulta. Por isso a regra da assinatura
vem do ERPNext.

### 5.2 Assinatura de relatório

`ReportSubscription` (Prisma): escopo, quem criou, tipo de relatório (os da exportação), formato, **período
relativo** (`MES_ANTERIOR`, `MES_ATUAL_ATE_ONTEM`, `ULTIMOS_7_DIAS`, `ANO_ATE_ONTEM`), frequência (`DAILY`, `WEEKLY`
com dia da semana, `MONTHLY` com dia do mês), hora local, destinatários, `sendOnlyIfData`, `enabled`, `nextRunAt`.

Regras adotadas do ERPNext: frequências, "enviar só se houver dado" e **teto de 20 assinaturas ativas por conta**.

Execução, em ordem:

1. O agendador interno (a cada 5 minutos, molde de E11) lê as assinaturas com `nextRunAt` vencido.
2. **Grava a ocorrência antes de tudo:** `SubscriptionRun` com `@@unique([subscriptionId, occurrenceKey])`, em que
   `occurrenceKey` é a data local da ocorrência. Se a linha já existe, pula. É isto que impede o segundo envio.
3. Gera o arquivo pelo mesmo caminho do §4 (um `DataExchangeJob`).
4. Chama a porta com `idempotencyKey = sub:<id>:<occurrenceKey>`. A porta recusa repetição outra vez (3.4).
5. Avança `nextRunAt`.

Se cair entre os passos: a varredura acha a ocorrência sem e-mail `SENT` e retoma do passo que falta. O passo 4 é
idempotente pela chave. Servidor parado por dias: envia **só a ocorrência mais recente** e registra as outras como
puladas. Sem rajada.

- **Anexo:** até 5 MB vai anexado. Acima disso, o e-mail leva só o resumo. O **dono** recebe também o link da tela, que
  exige login. O contador pode não ter login, e o funcionário não entra na família contábil
  (`tenantMemberGate.ts:62-66`): para eles o e-mail diz que o arquivo passou do tamanho, sem link que não abre, e a tela
  da assinatura mostra "não entregue: arquivo grande", com alerta ao dono, que entrega por outro caminho. (Escolha 8.)
- **Sem caixa ligada:** a ocorrência é gravada como não enviada, com o motivo, e a tela da assinatura mostra.
- **Quem pode criar:** o dono, na primeira versão (E13). **Para quem pode enviar:** só quem tem login na conta e o
  contador cadastrado (**F-EN-4 a**, ratificado). Endereço fora dessa lista: `400 recipient_not_allowed`.
- **Data:** a ocorrência usa o dia local da conta, lido como dia escrito, nunca recalculado de um instante em UTC.

### 5.3 Alertas

`DataAlert` (Prisma): escopo, tipo, parâmetros, destinatários, `enabled`, `lastState`, `lastFiredKey`.
`AlertEvent`: uma linha por disparo, com `@@unique([alertId, firedKey])`. É o histórico da tela e a trava de repetição.

| Tipo | Fonte | Quando dispara | Chave do disparo | Entra |
|---|---|---|---|---|
| `KPI_THRESHOLD` | indicador do `analytics` (já existe) | avaliação diária; dispara ao **cruzar** o limite; só volta a disparar depois de voltar para dentro dele (`lastState` guarda `DENTRO` ou `FORA`) | `kpi:<alerta>:<data do cruzamento>` | 1ª fatia de alertas |
| `FISCAL_DEADLINE` | obrigação ainda não entregue nem paga na competência, com prazo **cadastrado como dado com fonte** | 5 dias e 1 dia antes do prazo | `prazo:<obrigação>:<competência>:<5\|1>` | depois de os prazos virarem dado (E17) |
| `BUDGET_OVERRUN` | orçado × realizado | ao passar de 100 % | `orc:<linha>:<período>` | só depois do nó `ORCAMENTO`, que não existe (E16) |

- **Prazo fiscal sem linha cadastrada não gera alerta.** A tela diz "prazo não cadastrado". O sistema nunca calcula
  prazo por suposição: aviso de prazo errado custa multa a quem confiou.
- Valor de limite em centavos inteiros ou em número inteiro de unidades, conforme o indicador. Sem fração binária.
- O alerta sai por e-mail (`DATA_ALERT`, `TENANT`) e fica no histórico da tela, que funciona sem caixa ligada.

## 6. Bordas das três peças (o que não está nas seções acima)

| Borda | Porta de e-mail | Exportação | Assinatura e alerta |
|---|---|---|---|
| Dado antigo | não há | jobs antigos válidos | não há |
| Repetição | `DUPLICATE`, sem envio | dois arquivos | ocorrência única |
| Concorrência | `UPDATE` condicional `QUEUED→SENDING` | uma geração de PDF por vez | `@@unique` da ocorrência |
| Uso errado | par remetente/finalidade inválido: erro de programação; anexo de outro escopo: 400 | tipo ou formato inválido: 400 (já é assim) | relatório sem dado e `sendOnlyIfData`: registra "pulada" |
| Quem pode | serviços internos; telas só do dono | quem lê o relatório | só o dono |
| Contagem | 4 tentativas por mensagem; 500 mensagens `TENANT` por conta por dia (escolha 6) | tetos de linhas do §4.3 | 20 assinaturas e 20 alertas ativos por conta |
| Limite que recusa | todos recusam | todos recusam | todos recusam |
| Efeito ao lado | `EmailMessage`; auditoria sem e-mail em claro | `DataExchangeJob` e arquivo | `SubscriptionRun`, `AlertEvent`, `DataExchangeJob`, `EmailMessage` |
| Formato gravado | `idempotencyKey` com prefixo por consumidor (`collection:`, `sub:`, `kpi:`, `prazo:`, `2fa-reset:`, `pwd:`) | nome `<tipo>.<formato>` (já é assim) | `occurrenceKey` = `AAAA-MM-DD` local |

## 7. Escolhas tomadas (rotina; a sessão decidiu e declara)

1. Link de troca de senha vale 1 hora (Odoo: 4 h).
2. A tela de "esqueci a senha" responde igual para conta que existe e que não existe.
3. O link de senha nunca mexe no segundo fator.
4. Uma caixa por conta na primeira versão, não por unidade.
5. Mensagem `TENANT` nunca cai para o remetente `PLATFORM`.
6. Teto de 500 mensagens `TENANT` por conta em 24 h, para não derrubar a caixa do cliente por engano de régua.
   Fica abaixo dos limites lidos (§3.8).
7. Frequências, "enviar só se houver dado" e teto de 20 assinaturas: regra do ERPNext, adotada.
8. Anexo até 5 MB; acima, só o resumo, com link para o dono e aviso de "não entregue" para os outros.
9. Servidor parado: envia só a ocorrência mais recente de cada assinatura.
10. Exportação fica só para o dono (E13). Abrir para funcionário pede decisão própria.
11. Alerta de orçamento espera o nó `ORCAMENTO`; alerta de prazo fiscal espera os prazos como dado.
12. PDF é "relatório gerencial". Não é livro oficial.
13. Corpo do e-mail é apagado do registro quando o envio termina (dossiê §4.1); em dúvida, fica até 7 dias. O link de
    senha nunca é gravado.
14. Teto de `PLATFORM` por instância: 40 mensagens em 24 h, 30 para link de senha (§3.8); 10 links por conta em 24 h.
15. Recusa do provedor por limite não derruba a caixa: volta à fila com nova tentativa em 1 hora.
16. A liberação da senha pela equipe entrega um link de uso único; a equipe nunca define nem conhece a senha.
17. Telefone do contador e do signatário da ECD não recebem aviso de segurança do dono.

## 8. Forks — ratificados pelo dono em 22/12/2026

| Fork | Pergunta | Opções e custo de cada uma | Recomendação | Fonte | Decisão |
|---|---|---|---|---|---|
| **F-EN-1** | De que caixa saem as mensagens da Luminaris ao usuário (trocar senha, senha trocada, aviso do segundo fator)? | **(a)** Uma caixa da própria Luminaris no Google Workspace, ligada pelo mesmo OAuth de envio. Custo: a credencial dessa caixa fica na env de cada instância (E19); vazou uma, troca em todas; teto de 2 000 mensagens em 24 h, somado entre as instâncias (§3.8). **(b)** Um provedor de envio contratado (a "ligação 1", sem decisão desde 19/12). Custo: fornecedor novo, contrato de dados a conferir, comparação de três provedores ainda não feita; o Resend recusa as cláusulas da ANPD. **(c)** Nenhuma: sai pela caixa do cliente e, sem ela, só a reserva manual. Custo: o link de senha fica nos enviados da caixa da empresa (§3.2), e quem não tem caixa ligada não recupera a senha sozinho | **(a)**: respeita "para e-mail é OAuth", não traz fornecedor novo e o contrato do Google Workspace já tem as cláusulas para o Brasil | `D-2026-12-19-EMAIL-TRES-LIGACOES.md:22-26,49`; `lgpd-email-oauth/relatorio.md:22,47-48`; `EMAIL-CONECTORES.md:28-33`; E19 | **RATIFICADO (dono, 22/12/2026) → (a).** "Caixa da Luminaris no Google (Recomendado)". Texto da opção: "Uma conta paga do Google Workspace no seu domínio, com o mesmo OAuth. Sem fornecedor novo. A credencial fica em cada servidor de cliente; se uma vazar, troca em todos." O teto de envio agora está lido (§3.8) |
| **F-EN-2** | O dono da conta perdeu a senha e não recebe o e-mail: como volta a entrar? | **(a)** Pela mesma liberação da equipe já aprovada para o segundo fator (F-2F-5): vídeo com documento, CNPJ conferido, espera de 24 h, comando no servidor com registro. Custo: um atendimento por caso; a equipe passa a poder trocar senha, com trilha. **(b)** A frase de 12 palavras do segundo fator também troca a senha. Custo: a frase passa a valer por senha **e** por segundo fator; quem acha o papel entra sozinho. **(c)** Sem reserva. Custo: conta perdida se o e-mail cadastrado estiver errado ou sem acesso | **(a)**: um roteiro só, já decidido, para os dois casos | respostas do dono de 22/12 (F-2F-5: "Vídeo, documento e 24h agora, depois reconhecimento facial"); Odoo: só outro administrador gera o link (`res_users.py:165-176`) | **RATIFICADO (dono, 22/12/2026) → (a).** "Aceitar as 8 (Recomendado)", item 4: "Dono sem senha e sem e-mail volta pela mesma liberação da equipe (vídeo, documento, 24 h)." Detalhe e destino do aviso no §3.6.1 |
| **F-EN-3** | Quem cria o aplicativo de OAuth na conta Google ou Microsoft do cliente (um por cliente, decidido em 19/12)? | **(a)** O administrador do cliente, seguindo um roteiro nosso com imagens. Custo: salão pequeno costuma não ter quem faça; vira chamado. **(b)** A equipe da Luminaris, na implantação, numa chamada com o cliente logado na conta dele. Custo: tempo de implantação por cliente; a equipe vê o painel de administração do cliente durante a chamada. **(c)** As duas: o cliente tenta pelo roteiro e a equipe faz quando ele pedir | **(c)**: não trava quem sabe fazer e não abandona quem não sabe | `EMAIL-CONECTORES.md:53-62,102` (item 3 em aberto) | **RATIFICADO (dono, 22/12/2026) → (c).** "Aceitar as 8 (Recomendado)", item 5: "O aplicativo de e-mail do cliente é criado por ele com um roteiro, ou pela equipe se ele pedir." |
| **F-EN-4** | Para quem um relatório agendado ou um alerta pode ser enviado? | **(a)** Só para pessoas com login na conta e para o contador cadastrado. Custo: o sócio sem login não recebe até ganhar um. **(b)** Para qualquer e-mail digitado. Custo: razão e lista de vencidos, com nome de cliente, saem para endereço que ninguém conferiu; um erro de digitação manda dado para fora | **(a)** | Odoo: só usuários (`digest.py:116-125`); ERPNext: lista livre (`auto_email_report.py:85-97`); LGPD, necessidade e segurança (`lgpd-email-oauth/relatorio.md:36,69`) | **RATIFICADO (dono, 22/12/2026) → (a).** "Usuários e o contador (Recomendado)". Texto da opção: "Só quem tem login na conta e o contador cadastrado. Um sócio sem login precisa ganhar um para receber." |
| **F-EN-5** | O registro de e-mail com estados, varrido pelo agendador interno, é aceito mesmo com a regra "sem outbox (T11)"? | **(a)** Sim: é uma tabela com estado no mesmo banco e no mesmo processo, como os dois precedentes que já rodam (E12). Sem fila externa. **(b)** Não: enviar dentro do pedido, sem nova tentativa. Custo: falha passageira do Google vira e-mail perdido; a régua e a assinatura não têm como retomar. **(c)** Reabrir o T11 por ADR, com fila externa. Custo: componente novo em cada instância | **(a)** | `docs/plano/destino/05-arquitetura-de-referencia.md:27-31`; `docs/plano/decisoes/D-2026-11-02-DP-PRE-ADR.md:67`; E11, E12 | **RATIFICADO (dono, 22/12/2026) → (a).** "Aceitar as 8 (Recomendado)", item 6: "E-mail que falhar é reenviado por uma tarefa interna, sem serviço externo de fila." |

## 9. Pendente de validação externa

| Item | Por quê | Com quem |
|---|---|---|
| L-EMAIL-1 | Microsoft 365 e contas gratuitas: transferência internacional sem cláusula da ANPD no contrato lido | advogado (já aberto em 19/12) |
| Prazo de guarda do registro de envio | O dossiê pede o registro, mas não dá prazo. Proposta: o mesmo prazo da trilha de auditoria | advogado, junto com L-EMAIL-1 |
| Livro Diário e Razão em PDF como livro oficial | Não pesquisei termo de abertura, encerramento e autenticação para quem não entrega ECD. Sem norma lida, não entra | pesquisa legal própria (lacuna na caixa) |

## 10. Insumos ausentes

- Limite de envio do Gmail gratuito e do Outlook.com gratuito: não lido. Os das contas pagas estão no §3.8.
- Requisitos de SPF, DKIM e DMARC do Google para quem envia: não lidos (§3.9).
- Se o Gmail guarda sempre a cópia em "Enviados" e se a Microsoft permite desligar: não lido (grau **A** no §3.2).
- Se as telas que já exportam esperam o job em `PROCESSING`: não lido (§4.3).
- Onde o BotAdmin recebe pedido de envio de mensagem: fora deste documento (`PRE-ADR-VENDA-RECEBIVEL.md:727-730`).
- Tempo e memória reais do Chromium por folha: a medir no BRIEF.
- Quanto tempo os arquivos de exportação ficam guardados hoje: não lido.

## 11. Corte em incrementos

| # | Incremento | Depende de | PRs (estimativa) |
|---|---|---|---|
| 1 | Porta de e-mail, registro de envio, remetente `PLATFORM` (nó `EMAIL-CONECTORES`) e **recuperar senha**, servidor e tela (nó `RECUPERAR-SENHA`) | conta do Google do §3.9 | contrato + 2 |
| 1b | Telefone de recuperação de todo dono e liberação da senha dele pela equipe (§3.6.1) | incremento 1; PR-8 do BRIEF do segundo fator | 1 |
| 2 | Aviso do pedido de liberação do segundo fator | incremento 1; BRIEF do PR #1746 implementado | 1 |
| 3 | Caixa do cliente: Gmail da empresa (ligar, testar, cair, religar, desligar), tela de envios e roteiro do aplicativo | incremento 1 | 3 |
| 4 | Gmail gratuito, Outlook da empresa e gratuito | incremento 3; resposta a L-EMAIL-1 | 2 |
| 5 | Exportação: 4 tipos novos, geração fora do pedido, tetos | nenhuma (não usa e-mail) | 2 |
| 6 | Exportação em PDF dos 8 relatórios e botão em cada tela | incremento 5 | 3 |
| 7 | Assinatura de relatório | incrementos 3 e 5 | 2 |
| 8 | Alerta de indicador | incremento 3 | 2 |
| 9 | Alerta de prazo fiscal | incremento 8; prazos como dado (E17) | 1 |
| 10 | Alerta de orçamento | incremento 8; nó `ORCAMENTO` | 1 |

Cerca de 21 PRs, cada um da `main` para a `main`, sem `integration/*`: nenhuma peça sozinha quebra a `main`.
Os incrementos 1 e 5 não dependem um do outro e podem andar juntos.

Ordem na fila: a `FILA-ORDEM.md:117` põe `EMAIL-CONECTORES` na onda 2, antes da `REGUA-COBRANCA`, e a linha 119 põe
exportação e alertas no fim da onda 4. Este corte respeita. A régua precisa só do incremento 3.

**Fronteira com `COBRANCA-CANAL`:** aquele nó estuda os avisos de fatura da Luminaris aos assinantes. O remetente
`PLATFORM` daqui é para segurança da conta, com volume baixo. Se o estudo escolher e-mail, ele pode usar a mesma
porta com uma finalidade nova; se escolher outro provedor, troca só o adaptador de `PLATFORM`. Nada aqui decide por ele.

## 12. Riscos e como cada um seria percebido

| Risco | Como aparece |
|---|---|
| E-mail em dobro para o cliente do salão | Duas linhas `SENT` com o mesmo `contactRef` e finalidade no dia; o teste-guarda repete a chamada com a mesma chave e exige um envio só |
| Link de senha interceptado | Aviso "sua senha foi trocada" chega a quem não pediu; todas as sessões caem (E15) |
| E-mail cadastrado errado (nunca foi confirmado, E14) | O pedido de troca não chega; a pessoa cai na reserva do F-EN-2 |
| A caixa da Luminaris bate no teto do Google | `FAILED` com `platform_quota_provider` em mais de uma instância no mesmo dia; alerta da equipe; ninguém recupera senha por e-mail por até 24 h |
| Dono com e-mail invadido, que não entra em 24 h | A equipe liga para o telefone de recuperação, que todo dono tem (§3.6.1). Só escapa quem também perdeu o telefone, ou a conta antiga que não entrou desde que o campo existe |
| Caixa do cliente cai e ninguém vê | Faixa na tela do dono; mensagens `QUEUED` com mais de 24 h entram no alerta da equipe (E18) |
| Credencial `PLATFORM` vaza de uma instância | Envio em nome da Luminaris sem linha em `EmailMessage`; a permissão é só de envio, não lê a caixa; troca em todas as instâncias |
| PDF trava o servidor | p95 de lista acima de 500 ms durante uma geração; job `FAILED` por tempo |
| PDF sai cortado | Medição no Chromium no teste; sem ela, só o cliente vê |
| Alerta de prazo com data errada | Só dispara com linha de prazo com fonte; divergência aparece na conferência do dossiê `ciclo-fiscal-prazos` |
| Assinatura dispara rajada depois de parada | Mais de uma ocorrência `SENT` da mesma assinatura no mesmo dia |
| Aplicativo de OAuth do cliente expira (segredo da Microsoft vale até 24 meses) | Estado `BROKEN` com motivo "credencial do aplicativo" |

## 13. Achados fora de escopo

- Livro Diário e Razão em PDF como livro oficial: `L-20261222-152450-9021` (caixa de expansão).

## 14. Gates que os BRIEFs vão acionar

Snapshot de DTO Zod (tipos e formato novos de exportação; DTOs da porta), paridade pt/en (telas e modelos de e-mail),
allowlist do `auditCanonical.ts` (eventos novos, sem e-mail em claro), contagem de rotas do OpenAPI, inventário do
`tenantMemberGate` (família nova nasce "só dono"), teste de inventário do par remetente × finalidade.

## 15. Caso adversarial e checagem (OPS-001)

- **Adversarial tentado:** um funcionário com acesso à caixa da empresa pede "esqueci a senha" com o login do dono.
  Com o link saindo pela caixa da empresa, ele leria o link nos enviados. Por isso `PASSWORD_RESET` só aceita
  `PLATFORM` e o link vai ao e-mail cadastrado do dono.
- **Checagem que teria falhado:** a proposta de outubro diz que balancete e DRE em planilha não existem. A leitura de
  `DataExchangeDto.ts:15-31` mostrou que existem. Sem ela, o nó de exportação sairia com o dobro do tamanho.
- **Segunda busca antes de "não existe":** E1 (dois conjuntos de termos) e E16 (sete nomes de modelo).

## Fontes

- Plano: `EMAIL-CONECTORES.md`, `D-2026-12-19-EMAIL-TRES-LIGACOES.md`, `D-2026-12-22-LIDER-DE-MERCADO.md`,
  `FILA-ORDEM.md`, `destino/14-requisitos-nao-funcionais-do-estado-completo.md:16-17`, `COBRANCA-CANAL.md`.
- Lei: `pesquisas-legais/lgpd-email-oauth/relatorio.md`, `pesquisas-legais/ciclo-fiscal-prazos/relatorio.md`. Nenhuma
  pesquisa legal nova nesta sessão.
- Odoo `odoo/odoo` ramo 20.0, commit `6f8e8e43`: `addons/auth_signup/models/res_users.py`, `res_partner.py`,
  `addons/mail/models/mail_mail.py`, `addons/digest/models/digest.py`, `addons/google_gmail/models/ir_mail_server.py`.
- Frappe `frappe/frappe` version-16, commit `1e59ebb8`: `email/doctype/auto_email_report/auto_email_report.py`,
  `email/doctype/notification/notification.json`, `core/doctype/prepared_report/prepared_report.py`.
