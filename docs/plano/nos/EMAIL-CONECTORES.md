---
id: "EMAIL-CONECTORES"
tipo: "plataforma"
dominio: "plataforma"
titulo: "E-mail: caixa do cliente por OAuth direto (Google, Microsoft e outros), MCP para os assistentes e provedor de envio sem decisão"
estado: "planned"
estado_detalhe: "19/12: o dono definiu OAuth como o caminho do e-mail; provedor de envio sem decisão (D-2026-12-19-EMAIL-TRES-LIGACOES). Sem PRE-ADR, sem BRIEF, sem 'executa'. LGPD não pesquisada"
depende_de: ["[[D-2026-12-19-EMAIL-TRES-LIGACOES]]", "[[TEAMMATES]]?"]
autorizacao: "dono, chat, 2026-12-19: \"Deixar documentado que vai ter esses 3\" — depois, 'Para email é oauth, seja com google,outlook etc / Resend eu não sei' — registro do nó e da decisão, só docs; não cobre PRE-ADR, BRIEF nem código"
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

## Ligação 1 — provedor de envio (sem decisão)

O dono não decidiu se ela existirá. Recomendação do Maestro: começar sem ela. Reabrir se a caixa do cliente não der conta
do volume ou se for preciso enviar sem caixa ligada. Se existir, proposta para o PRE-ADR:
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
| Aplicativo interno da organização | dispensa a verificação | não pesquisado |

Fontes: [escopos do Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes),
[escopo restrito](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification),
[público do aplicativo](https://support.google.com/cloud/answer/15549945),
[verificação de editor](https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview),
[sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail).

## Ligação 3 — assistentes de IA (MCP com OAuth)

Ler e rascunhar; enviar só com o ok de uma pessoa. O brief dos Teammates já trata toda ferramenta MCP como proposta
(F-TM-12) e o resultado dela como conteúdo não confiável. O MCP de lá usa chave fixa (F-TM-13 a): o OAuth ficou fora e
é pré-requisito daqui.

## Em aberto, para o PRE-ADR

1. Ligação 1: existe ou não. Só se existir, comparar Resend, Amazon SES e Postmark (não pesquisado).
2. Se a ligação 1 existir, conta e domínio de quem envia. Recomendação do Maestro: do cliente. A topologia do ADR-M2 dá uma instância e um env
   por cliente, mas a chave própria de lá só foi decidida para IA.
3. OAuth com uma instalação por cliente: um aplicativo único ou um por cliente. Mesmo conflito já visto em
   [ADR-INCR-PAYMENT-PROVIDER-COLLECTION](../../adr/ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md).
4. Só enviar, ou também ler a caixa (custo na ligação 2). Quais serviços entram além de Google e Microsoft.
5. LGPD: conteúdo de e-mail de terceiros no provedor, no CRM e no servidor MCP (não pesquisado).
6. Envio ao contador: [ADR-CONTADOR-DELIVERY](../../adr/ADR-CONTADOR-DELIVERY.md) já tem regra própria de canal e de
   credencial (F-CD1). Conciliar; este nó não a muda.

## Fora deste nó

- WhatsApp, bot e marcação de clientes: [[BOTADMIN-SYNC]].
- Campanha de marketing por e-mail.
