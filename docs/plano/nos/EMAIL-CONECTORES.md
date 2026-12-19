---
id: "EMAIL-CONECTORES"
tipo: "plataforma"
dominio: "plataforma"
titulo: "E-mail: caixa do cliente por OAuth direto (Google, Microsoft e outros), MCP para os assistentes e provedor de envio sem decisão"
estado: "planned"
estado_detalhe: "19/12: o dono definiu OAuth como o caminho do e-mail; provedor de envio sem decisão (D-2026-12-19-EMAIL-TRES-LIGACOES). Um aplicativo de OAuth por cliente (dono). LGPD pesquisada (pesquisas-legais/lgpd-email-oauth), com 3 perguntas ao advogado. Serviços ratificados no mesmo dia: Gmail e Outlook, da empresa e gratuitos, só para envio. Sem PRE-ADR, sem BRIEF, sem 'executa'"
depende_de: ["[[D-2026-12-19-EMAIL-TRES-LIGACOES]]", "[[TEAMMATES]]?"]
autorizacao: "dono, chat, 2026-12-19: \"Deixar documentado que vai ter esses 3\" — depois, 'Para email é oauth, seja com google,outlook etc / Resend eu não sei'; 'um por cliente'; questionário do mesmo dia, 'Sim, as quatro (Recomendado)' — registro do nó e da decisão, só docs; não cobre PRE-ADR, BRIEF nem código"
atualizado: "2026-12-19"
---
# EMAIL-CONECTORES — as três ligações de e-mail

**Estado:** `planned` — 19/12: nó registrado; sem PRE-ADR, sem BRIEF, sem `executa`.  
**Autorização:** dono, chat, 19/12/2026 (campo `autorizacao`). Cobre só o registro.  
**Depende de:** [[D-2026-12-19-EMAIL-TRES-LIGACOES]]; a ligação 3 também de [[TEAMMATES]].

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
