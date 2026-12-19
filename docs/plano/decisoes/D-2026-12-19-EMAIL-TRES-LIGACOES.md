---
id: "D-2026-12-19-EMAIL-TRES-LIGACOES"
tipo: "decisao"
dominio: "plataforma"
titulo: "E-mail no Luminaris terá três ligações: provedor de envio (tipo Resend), OAuth direto com Google e Microsoft, e MCP para os assistentes"
estado: "decided"
autorizacao: "dono, chat, 2026-12-19: \"Deixar documentado que vai ter esses 3\", sobre as três ligações recomendadas pelo Maestro na mesma conversa. Só documentação: não cobre PRE-ADR, BRIEF nem código"
atualizado: "2026-12-19"
---
# D-2026-12-19-EMAIL-TRES-LIGACOES

**Estado:** `decided`  
**Autorização:** dono, chat, 19/12/2026. Não é `executa`: nenhum código.  
**Desbloqueia:** [[EMAIL-CONECTORES]]

## Resposta do dono (literal)

> "Deixar documentado que vai ter esses 3"

## O que ficou decidido

O Luminaris terá as três ligações, cada uma para um uso. Uma não substitui a outra.

| # | Ligação | Para quê | Quando |
|---|---|---|---|
| 1 | Provedor de envio (Resend ou similar) | O que o sistema envia: proposta, cobrança, convite, troca de senha, avisos | primeira |
| 2 | OAuth direto com Google e Microsoft, sem MCP | Trazer a conversa do Gmail ou Outlook ao histórico do lead | depois, se os clientes pedirem |
| 3 | MCP com OAuth | Assistente de IA lê a caixa e rascunha resposta; não envia sozinho | com os [[TEAMMATES]] |

WhatsApp e marcação de clientes não entram aqui: são do BotAdmin ([[D-2026-12-03-BOTADMIN-AGENDA]]).

## O que não ficou decidido

O provedor da ligação 1, de quem é a conta nele e os demais pontos em aberto listados em [[EMAIL-CONECTORES]].
