---
id: "D-2026-12-19-EMAIL-TRES-LIGACOES"
tipo: "decisao"
dominio: "plataforma"
titulo: "E-mail no Luminaris é por OAuth com Google, Microsoft e outros; MCP para os assistentes; provedor de envio (tipo Resend) sem decisão"
estado: "decided"
autorizacao: "dono, chat, 2026-12-19: \"Deixar documentado que vai ter esses 3\", sobre as três ligações recomendadas pelo Maestro na mesma conversa. Depois, no mesmo dia: 'Para email é oauth, seja com google,outlook etc / Resend eu não sei'; e, sobre o aplicativo de OAuth, 'um por cliente'. Só documentação: não cobre PRE-ADR, BRIEF nem código"
atualizado: "2026-12-19"
---
# D-2026-12-19-EMAIL-TRES-LIGACOES

**Estado:** `decided`  
**Autorização:** dono, chat, 19/12/2026. Não é `executa`: nenhum código.  
**Desbloqueia:** [[EMAIL-CONECTORES]]

## Resposta do dono (literal)

> "Deixar documentado que vai ter esses 3"

Depois, no mesmo dia:

> "Para email é oauth, seja com google,outlook etc
> Resend eu não sei"

A segunda resposta vale sobre a primeira: o OAuth passa a ser o caminho do e-mail, e o provedor de envio volta a ficar
sem decisão.

Perguntado se haverá um aplicativo de OAuth para todos ou um por cliente, quais serviços entram, e sobre a LGPD:

> "um por cliente
> Não sei, me sugira vc
> pesquisa lgpd"

Sobre a recomendação de deixar as contas gratuitas de fora, e depois no questionário do mesmo dia:

> "Pq deixar fora sendo que Gmail e Outlook são essenciais?"
>
> "Sim, as quatro (Recomendado)"

## O que ficou decidido

O e-mail do Luminaris sai pela caixa do próprio cliente, ligada por OAuth. Cada cliente tem o seu aplicativo de OAuth.

A primeira versão só envia e cobre quatro contas: Gmail da empresa primeiro; Gmail gratuito, Outlook da empresa e Outlook
gratuito são liberados conforme a resposta do advogado a L-EMAIL-1.

| # | Ligação | Para quê | Quando |
|---|---|---|---|
| 1 | Provedor de envio (Resend ou similar) | A definir | **sem decisão** |
| 2 | OAuth direto com Google, Microsoft e outros, sem MCP | O e-mail do Luminaris | primeira |
| 3 | MCP com OAuth | Assistente de IA lê a caixa e rascunha resposta; não envia sozinho | com os [[TEAMMATES]] |

WhatsApp e marcação de clientes não entram aqui: são do BotAdmin ([[D-2026-12-03-BOTADMIN-AGENDA]]).

## O que não ficou decidido

Se a ligação 1 existirá, quais serviços entram além de Google e Microsoft, se uma versão seguinte lê a caixa, e os demais pontos em aberto listados em [[EMAIL-CONECTORES]].
