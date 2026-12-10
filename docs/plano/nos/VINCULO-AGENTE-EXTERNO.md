---
id: "VINCULO-AGENTE-EXTERNO"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Vínculo de agente externo — o cliente traz o próprio agente (Grok Bot, agents_chat, BotAdmin…), vincula à conta dele e o agente usa o catálogo de ferramentas por MCP, como principal próprio, só com os campos da finalidade do vínculo"
estado: "planned"
estado_detalhe: "09/12: nó registrado com as regras de D-2026-12-09-VINCULO-AGENTE-EXTERNO; sem PRE-ADR, sem BRIEF, sem 'Autorizo planejar'. Apurado no mesmo dia: token pseudonimizado segue dado pessoal (LGPD art. 12), BotAdmin é SaaS com API nos EUA e sem cliente MCP, servidor OAuth do MCP é trabalho deste nó; classificação N0–N5 aprovada pelo dono; o dono decidiu que o tenant contrata o BotAdmin direto (operador do tenant, não suboperador do Luminaris). Próximo passo: 'Autorizo planejar' do dono para o PRE-ADR"
depende_de: ["[[TEAMMATES]]"]
ancora_sdd: "§7"
autorizacao: "dono, chat, 2026-12-09: \"Sim pode usar essas respostas\", à pergunta \"Uso estas respostas como base do nó 'Vínculo de agente externo'?\" — registro do nó e da decisão, só docs; não cobre PRE-ADR, BRIEF, código nem merge"
atualizado: "2026-12-09"
---
# VINCULO-AGENTE-EXTERNO — Vínculo de agente externo

**Estado:** `planned` — 09/12: nó registrado com as regras de [[D-2026-12-09-VINCULO-AGENTE-EXTERNO]]; sem PRE-ADR,
sem BRIEF, sem "Autorizo planejar". Apurado no mesmo dia: token pseudonimizado segue dado pessoal (LGPD art. 12),
BotAdmin é SaaS com API nos EUA e sem cliente MCP, servidor OAuth do MCP é trabalho deste nó; classificação N0–N5
aprovada pelo dono; o dono decidiu que o tenant contrata o BotAdmin direto (operador do tenant, não suboperador do
Luminaris). Próximo passo: "Autorizo planejar" do dono para o PRE-ADR  
**Autorização:** dono, chat, 2026-12-09: "Sim pode usar essas respostas" — registro do nó e da decisão, só docs.
Registro do nó antes do PRE-ADR a pedido do dono (mesmo caminho do [[TEAMMATES]] e do [[BUILDER-VERTICAIS]])  
**Depende de:** [[TEAMMATES]] (catálogo `TOOL_CLASS`, cliente MCP, F-TM-13 OAuth em nó próprio)  
**Âncora no SDD consolidado:** §7

## O que é

O cliente traz o próprio agente, como já traz a própria chave de IA. Na tela do Luminaris, ele vincula a conta do
agente à conta dele e assina o termo do vínculo (finalidade, campos, provedor, país). O agente passa a chamar as
ferramentas do catálogo dos teammates por um servidor MCP da instância dele, como principal próprio, distinto do
usuário. O servidor só devolve os campos da finalidade do vínculo; o resto sai pseudonimizado ou não sai.

As regras, a ordem e o que ficou em aberto estão na decisão [[D-2026-12-09-VINCULO-AGENTE-EXTERNO]].

## Ordem (da decisão)

1. Chat agente que já existe recebe lista de campos e log por envio — lacuna `L-20261209-055640-840f`.
2. Teammates passam a usar o mesmo principal e a mesma concessão.
3. Servidor MCP para agente externo, desligado por padrão em cada instância.

Campo escondido não pode ser filtro, ordenação nem contagem antes de existir o primeiro campo escondido — lacuna
`L-20261209-055644-8fea`.

## Pré-requisitos do PRE-ADR

Resolvidos em 09/12 (detalhe na seção "Apurado em 09/12" da decisão):
- LGPD arts. 12 e 13 — dossiê `pesquisas-legais/lgpd-pseudonimizacao-agente-externo/relatorio.md`: token segue dado pessoal.
- Onde roda o BotAdmin — SaaS numa instância só (Vercel, Render nos EUA, Neon em São Paulo), BYOK OpenAI, sem cliente MCP.
- OAuth do MCP — o servidor é deste nó (o F-TM-13 do [PRE-ADR-TEAMMATES](../../adr/PRE-ADR-TEAMMATES.md) é o lado
  cliente); requisitos da especificação MCP 2026-07-28 listados na decisão.
- Classificação de sensibilidade — N0–N5 aprovada pelo dono (tabela na decisão).
- Contratação do BotAdmin — o tenant contrata direto, como serviço adicional; o BotAdmin é operador do tenant e o
  Luminaris não é parte nem suboperador (seção "BotAdmin: contratação" da decisão).

Ainda abertos (não bloqueiam o PRE-ADR, entram nele como risco):
- Pergunta ao advogado da decisão; lacunas L1 e L2 do dossiê `pesquisas-legais/lgpd-teammates-ia-mcp/relatorio.md`
  estendidas a cada agente.
- Cliente MCP com OAuth no BotAdmin: trabalho no repositório dele, fora deste nó.

## Fora deste nó

- Agente externo como controlador independente (usa o dado para fim próprio): não suportado; o termo do vínculo o exclui.
- Gateway MCP central para vários clientes: rejeitado na decisão (contraria o M2).
