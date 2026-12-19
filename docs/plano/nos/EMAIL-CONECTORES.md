---
id: "EMAIL-CONECTORES"
tipo: "plataforma"
dominio: "plataforma"
titulo: "E-mail: provedor de envio (tipo Resend), caixa do vendedor por OAuth direto e MCP para os assistentes"
estado: "planned"
estado_detalhe: "19/12: nó registrado com as três ligações de D-2026-12-19-EMAIL-TRES-LIGACOES; sem PRE-ADR, sem BRIEF, sem 'executa'. Provedor da ligação 1 não escolhido; regras do Google e LGPD não pesquisadas"
depende_de: ["[[D-2026-12-19-EMAIL-TRES-LIGACOES]]", "[[TEAMMATES]]?"]
autorizacao: "dono, chat, 2026-12-19: \"Deixar documentado que vai ter esses 3\" — registro do nó e da decisão, só docs; não cobre PRE-ADR, BRIEF nem código"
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

## Ligação 1 — provedor de envio (primeira)

Proposta do Maestro, a ratificar no PRE-ADR:
- O sistema pede "envie este e-mail" a uma interface; só um adaptador conhece o provedor.
- Chave cifrada; nova tentativa sem enviar o mesmo e-mail duas vezes; registro de entregue ou devolvido.
- Só e-mail de serviço. Campanha fica fora.

## Ligação 2 — caixa do vendedor (OAuth direto)

Traz a conversa do Gmail ou Outlook ao histórico do lead, sem IA no caminho. Só abre se os clientes pedirem.

## Ligação 3 — assistentes de IA (MCP com OAuth)

Ler e rascunhar; enviar só com o ok de uma pessoa. O brief dos Teammates já trata toda ferramenta MCP como proposta
(F-TM-12) e o resultado dela como conteúdo não confiável. O MCP de lá usa chave fixa (F-TM-13 a): o OAuth ficou fora e
é pré-requisito daqui.

## Em aberto, para o PRE-ADR

1. Provedor: comparar Resend, Amazon SES e Postmark em preço, limites e local dos dados (não pesquisado).
2. Conta e domínio de quem envia. Recomendação do Maestro: do cliente. A topologia do ADR-M2 dá uma instância e um env
   por cliente, mas a chave própria de lá só foi decidida para IA.
3. OAuth com uma instalação por cliente: um aplicativo único ou um por cliente. Mesmo conflito já visto em
   [ADR-INCR-PAYMENT-PROVIDER-COLLECTION](../../adr/ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md).
4. Verificação do aplicativo pelo Google para ler Gmail, e o equivalente da Microsoft (não pesquisado).
5. LGPD: conteúdo de e-mail de terceiros no provedor, no CRM e no servidor MCP (não pesquisado).
6. Envio ao contador: [ADR-CONTADOR-DELIVERY](../../adr/ADR-CONTADOR-DELIVERY.md) já tem regra própria de canal e de
   credencial (F-CD1). Conciliar; este nó não a muda.

## Fora deste nó

- WhatsApp, bot e marcação de clientes: [[BOTADMIN-SYNC]].
- Campanha de marketing por e-mail.
