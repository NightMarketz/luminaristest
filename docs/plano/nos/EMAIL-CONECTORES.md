---
id: "EMAIL-CONECTORES"
tipo: "plataforma"
dominio: "plataforma"
titulo: "E-mail: porta única de envio, caixa do cliente por OAuth (Google e Microsoft), caixa da Luminaris para senha e segundo fator, e MCP para os assistentes"
estado: "planned"
estado_detalhe: "22/12: PRE-ADR-ENTREGA Accepted; F-EN-1 (a), F-EN-3 (c) e F-EN-5 (a) respondidos (D-2026-12-22-ENTREGA-FORKS). O incremento 1 (porta, registro de envio e remetente `PLATFORM`) tem BRIEF: PR-0, PR-1 e PR-2 de docs/accounting/BE-INCR-RECUPERAR-SENHA-brief.md. O incremento 3 (caixa do cliente, Gmail de empresa, remetente `TENANT`) tem BRIEF: docs/accounting/BE-INCR-EMAIL-CONECTORES-brief.md, 9 PRs (EC-PR-0 a EC-PR-8), 38 itens, com o fork F-EC-1 pendente. O incremento 4 (Gmail gratuito e Outlook) segue sem BRIEF e espera L-EMAIL-1, com o advogado. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-19-EMAIL-TRES-LIGACOES]]", "[[D-2026-12-22-ENTREGA-FORKS]]", "[[RECUPERAR-SENHA]]", "[[TEAMMATES]]?"]
autorizacao: "dono, chat, 2026-12-19: \"Deixar documentado que vai ter esses 3\"; 'Para email é oauth, seja com google,outlook etc / Resend eu não sei'; 'um por cliente'; 'Sim, as quatro (Recomendado)'. Dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731) e as respostas a F-EN-1, F-EN-3 e F-EN-5 (D-2026-12-22-ENTREGA-FORKS). Cobre só documento: esta nota, o PRE-ADR e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/email/**", "server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/lib/factory.ts", "server/src/config/env.ts", "server/.env.example", "deploy/base/docker-compose.base.yml", "server/src/lib/alertWebhook.ts", "server/src/lib/logEvents.ts", "server/src/jobs/EmailDeliveryScheduler.ts", "server/src/jobs/PurgeDeletedRecords.ts", "server/src/jobs/__tests__/**", "server/src/server.ts", "server/src/controllers/emailController.ts", "server/src/routes/email.ts", "server/src/routes/index.ts", "server/src/routes/docs/email.paths.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/middleware/__tests__/tenantMemberGate.*", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/public/openapi.json", "my-app/features/email/**", "my-app/pages/settings/email/**", "my-app/lib/services/emailConnection.service.ts", "my-app/pages/_app.tsx", "my-app/components/layout/Navbar.tsx", "my-app/public/locales/*/common.json", "my-app/__tests__/settings/**", "docs/operating-manual/ROTEIRO-APLICATIVO-OAUTH-CLIENTE.md"]
registros: ["server/src/lib/alertWebhook.ts", "server/src/lib/logEvents.ts", "server/src/server.ts", "server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/jobs/PurgeDeletedRecords.ts", "server/public/openapi.json", "my-app/pages/_app.tsx", "my-app/public/locales/*/common.json"]
perfil_previsto: "sonnet-alto"
perfil_evidencia: "incrementos 1 e 3 com BRIEF e corte em PRs de até 15 arquivos; revisor independente obrigatório em todos (guarda credencial de terceiro, envia para fora, mexe em acesso). O incremento 4 ainda pede BRIEF (precisa-de-planejamento) e espera L-EMAIL-1"
---
# EMAIL-CONECTORES — as três ligações de e-mail

**Estado:** `planned` — 22/12: PRE-ADR Accepted, forks respondidos; o incremento 1 tem BRIEF ([`BE-INCR-RECUPERAR-SENHA`](../../accounting/BE-INCR-RECUPERAR-SENHA-brief.md), PR-0 a PR-2); o incremento 3 tem BRIEF ([`BE-INCR-EMAIL-CONECTORES`](../../accounting/BE-INCR-EMAIL-CONECTORES-brief.md), EC-PR-0 a EC-PR-8, F-EC-1 (a) ratificado em 22/12); o incremento 4 sem BRIEF; sem `executa`.  
**Autorização:** dono, chat, 19/12 e 22/12/2026 (campo `autorizacao`). Cobre esta nota, o PRE-ADR e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-19-EMAIL-TRES-LIGACOES]] e [[D-2026-12-22-ENTREGA-FORKS]]; [[RECUPERAR-SENHA]] (a porta de
e-mail é codada lá, PR-0 a PR-2); a ligação 3 também de [[TEAMMATES]].  
**Desbloqueia:** [[REGUA-COBRANCA]] (passo de e-mail), [[ALERTAS-ASSINATURAS]]

## Decidido em 22/12 ([PRE-ADR-ENTREGA](../../adr/PRE-ADR-ENTREGA.md))

- **Uma porta, dois remetentes** (§3.1 e §3.2): `TENANT` é a caixa do cliente, abaixo; `PLATFORM` é a Luminaris falando com o
  usuário dela (trocar senha, aviso do segundo fator).
- **F-EN-1 (a):** `PLATFORM` é uma conta paga da Luminaris no Google Workspace, pelo mesmo OAuth. Não é a "ligação 1":
  nenhum provedor de envio foi contratado. Teto: 2 000 mensagens em 24 h, somado entre as instâncias (§3.8).
- **F-EN-3 (c):** o aplicativo de OAuth do cliente é criado por ele, com roteiro, ou pela equipe se ele pedir.
- **F-EN-5 (a):** e-mail que falha é reenviado por tarefa interna, sem fila externa.
- Itens 3 do "Em aberto" abaixo: respondido. Itens 1 e 2: a ligação 1 segue sem decisão e sem uso. Item 4 e 5: seguem.
- O dono providencia a conta do Google, o DNS e a chave (§3.9), fora de sessão de agente.
- **Caixa do cliente (BRIEF de 22/12):** só Gmail de empresa nesta entrega; a volta do Google cai numa página da tela; troca de
  caixa é desligar e ligar (a fila é cancelada, com aviso); envio sem resposta fica com a pessoa ("enviar de novo" ou
  "chegou", corpo guardado até 7 dias); endereço que devolve é bloqueado à mão (regra do Odoo). Em aberto: F-EC-1 (aviso
  de caixa caída também por e-mail da Luminaris).

## Hoje

O servidor não envia e-mail (`verificado`: grep por `nodemailer|sendgrid|smtp|resend` em `server/src` sem biblioteca nem
serviço, 19/12). A lacuna `L-20261212-150532-4a9e` registra a falta. Convite de funcionário sairá por link
([[USUARIOS-DO-TENANT]], F-UT-9).

Os avisos que a própria Luminaris manda a assinantes e parceiros ficam em [[COBRANCA-CANAL]].

## Ligação 1 — provedor de envio (sem decisão)

O dono não decidiu se ela existirá. Recomendação do Maestro: começar sem ela. Reabrir se a caixa do cliente não der conta
do volume ou se for preciso enviar sem caixa ligada. O Resend tem um impeditivo: recusa as cláusulas-padrão da ANPD
([dossiê](../../../pesquisas-legais/landing-resend-transferencia-internacional/relatorio.md)). Se a ligação existir, proposta para o PRE-ADR:
- O sistema pede "envie este e-mail" a uma interface; só um adaptador conhece o provedor.
- Chave cifrada; nova tentativa sem enviar o mesmo e-mail duas vezes; registro de entregue ou devolvido.
- Só e-mail de serviço. Campanha fica fora.

## Ligação 2 — caixa do cliente por OAuth direto (primeira)

A pessoa clica em "Entrar com Google" ou "Entrar com Microsoft" e o Luminaris usa a caixa dela, sem guardar a senha.
Proposta do Maestro, a ratificar no PRE-ADR:
- Começar só com envio; leitura da caixa, para o histórico do lead, em etapa própria.
- A empresa liga uma caixa dela para o que o sistema envia sozinho (convite, troca de senha, cobrança).
- Chave de acesso cifrada; nova tentativa sem enviar o mesmo e-mail duas vezes; aviso quando a ligação cair.
- Só um adaptador por serviço conhece Google ou Microsoft.

Exigências, lidas nas páginas oficiais em 19/12/2026:

| Ponto | Google | Microsoft |
|---|---|---|
| Permissão para enviar | `gmail.send`, classe "sensível" | `Mail.Send` |
| Ler a caixa | `gmail.readonly`, classe "restrita": avaliação de segurança ao menos a cada 12 meses se o dado passa por servidor | não pesquisado |
| Aplicativo sem verificação | teto de 100 usuários novos; em modo de teste a autorização vence em 7 dias | aviso de "não verificado"; o usuário pode ser impedido de autorizar |
| Aplicativo interno da organização | dispensa a verificação; só existe para quem tem Google Workspace | "single-tenant": só contas da própria empresa; conta pessoal do Outlook.com fica fora |

**Um aplicativo por cliente (dono, 19/12).** O que isso muda:
- Com conta da empresa, o aplicativo nasce dentro do Google Workspace ou do Microsoft 365 do cliente, como interno. No Google, dispensa a
  verificação; *inferido*: também a avaliação anual para ler a caixa. Confirmar no PRE-ADR.
- O custo vai para a implantação. *Proposta do Maestro, não decidida:* um administrador do cliente cria o aplicativo,
  com roteiro nosso.
- Com `@gmail.com` gratuito não existe aplicativo interno: ele é externo, publicado sem verificação. A pessoa vê a tela
  "app não verificado" e o teto é de 100 usuários na vida do projeto. Não usar o modo de teste: a autorização cai em 7 dias.
- Com `@outlook.com` gratuito, o aplicativo precisa aceitar contas pessoais; o de uma só empresa não serve.
- Na Microsoft, o segredo do aplicativo vale no máximo 24 meses; ela recomenda certificado em produção.
- No Google, trocar a senha ou ficar seis meses sem uso derruba a ligação. O aviso de queda é obrigatório.

**Quais serviços (dono, questionário, 19/12: "Sim, as quatro"; as outras linhas são recomendação), só para envio:**

| Serviço | Entrada | Motivo |
|---|---|---|
| Gmail da empresa (Google Workspace) | primeira versão, primeiro | aplicativo interno; contrato com cláusulas para o Brasil |
| Gmail gratuito (`@gmail.com`) | primeira versão, depois da resposta a L-EMAIL-1 | funciona com a tela de aviso; contrato de operador não encontrado |
| Outlook da empresa (Microsoft 365) | primeira versão, depois da resposta a L-EMAIL-1 | aplicativo interno; o contrato lido não cita o Brasil |
| Outlook gratuito (`@outlook.com`) | primeira versão, depois da resposta a L-EMAIL-1 | aplicativo aceita conta pessoal; contrato de operador não encontrado |
| Zoho Mail | quando um cliente pedir | tem OAuth e cada cliente registra o seu; contrato de dados não lido |
| Yahoo | não | acesso não confirmado: as páginas oficiais falharam |
| E-mail de hospedagem (Locaweb, HostGator) | não | OAuth não encontrado na ajuda lida; leitura parcial |

Fontes: [escopos do Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes),
[escopo restrito](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification),
[público do aplicativo](https://support.google.com/cloud/answer/15549945),
[quando a verificação é dispensada](https://support.google.com/cloud/answer/13464323),
[tipos de conta na Microsoft](https://learn.microsoft.com/en-us/entra/identity-platform/v2-supported-account-types),
[verificação de editor](https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview),
[sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail),
[validade das chaves no Google](https://developers.google.com/identity/protocols/oauth2),
[aplicativo de uma só empresa na Microsoft](https://learn.microsoft.com/en-us/entra/identity-platform/single-and-multi-tenant-apps),
[segredo e certificado na Microsoft](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-credentials),
[OAuth do Zoho Mail](https://www.zoho.com/mail/help/api/using-oauth-2.html).

**LGPD:** [dossiê](../../../pesquisas-legais/lgpd-email-oauth/relatorio.md). Enviar pela caixa do cliente é o caminho com
menos exigências. Ler pede filtro por contato do CRM, prazo de guarda e aviso por pessoa (§4).

## Ligação 3 — assistentes de IA (MCP com OAuth)

Ler e rascunhar; enviar só com o ok de uma pessoa. O brief dos Teammates já trata toda ferramenta MCP como proposta
(F-TM-12) e o resultado dela como conteúdo não confiável. O MCP de lá usa chave fixa (F-TM-13 a): o OAuth ficou fora e
é pré-requisito daqui.

## Em aberto, para o PRE-ADR

1. Ligação 1: existe ou não. Só se existir, comparar Resend, Amazon SES e Postmark (não pesquisado).
2. Se a ligação 1 existir, conta e domínio de quem envia. Recomendação do Maestro: do cliente. A topologia do ADR-M2 dá uma instância e um env
   por cliente, mas a chave própria de lá só foi decidida para IA.
3. Quem cria o aplicativo na implantação (administrador do cliente, com roteiro) e quem renova a credencial.
4. Ler a caixa: se e quando. A primeira versão só envia.
5. LGPD: resposta do advogado a L-EMAIL-1 (Microsoft e contas gratuitas); L-EMAIL-2 e L-EMAIL-3 antes de ler a caixa.
6. Envio ao contador: [ADR-CONTADOR-DELIVERY](../../adr/ADR-CONTADOR-DELIVERY.md) já tem regra própria de canal e de
   credencial (F-CD1). Conciliar; este nó não a muda.

## Fora deste nó

- WhatsApp, bot e marcação de clientes: [[BOTADMIN-SYNC]].
- Campanha de marketing por e-mail.
