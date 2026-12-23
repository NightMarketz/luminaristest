---
id: "TEAMMATES"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Teammates nativos — agentes persistentes com papel e alçada, rotinas, canais agente↔agente e multi-provedor com BYOK (funções do OpenBot, sem o OpenBot)"
estado: "inflight"
estado_detalhe: "19/12 (revisão contra a `main`): PR-0 a PR-3 em `main` pela pilha #1132 (07/11) e o #1134; PR-7 em `main` pelos #1658 (parte 1) e #1671 (parte 2). Faltam PR-4, PR-5, PR-6, PR-8, PR-9 e PR-10; o próximo da sequência é o PR-4. `executa` do BRIEF inteiro em 06/11 · Antes — 29/10: PRE-ADR Accepted + BRIEF (43 itens, PR-0..PR-10) — F-TM-1..13 ratificados por questionário; sem código, sem 'executa'. Depende do FIX-CHAT-AGENTE fechado; PR-8 e PR-10 esperam a pesquisa LGPD; produção espera o runbook M2 com Redis"
depende_de: ["[[FIX-CHAT-AGENTE]]"]
ancora_sdd: "§7"
autorizacao: "dono, chat, 2026-10-29: \"Autorizo planejar\" — nó + PRE-ADR + BRIEF, sessao-planejamento, só docs, sem código, sem 'executa' · forks F-TM-1..13 por questionário no mesmo dia ([[D-2026-10-29-TEAMMATES-FORKS]]) · **EXECUTA** (dono, chat, 2026-11-06, questionário): \"BUILDER-VERTICAIS,TEAMMATES,RAG-DOCUMENTOS\" — BRIEF BE-INCR-TEAMMATES inteiro, sessao-feature, sem merge; PR-8 e PR-10 seguem esperando as lacunas L1/L2 da LGPD (BRIEF §4)"
atualizado: "2026-12-19"
write_set: ["server/src/features/teammates/**", "server/src/lib/llm/**", "server/src/features/chat/**", "server/src/jobs/TeammateTurnWorker.ts", "server/src/jobs/ProposalExpiryScheduler.ts", "server/src/jobs/__tests__/schedulerFailureAlert.test.ts", "server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/routes/teammates.ts", "server/src/routes/docs/teammates.paths.ts", "server/src/routes/hooks.ts", "server/package.json", "server/package-lock.json", ".github/workflows/ci.yml"]
registros: ["server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/features/accounting/audit/auditCanonical.ts"]
prs: ["#969", "#1120", "#1122", "#1124", "#1130", "#1134", "#1132", "#1658", "#1671"]
---
# TEAMMATES — Teammates nativos (funções do OpenBot, sem o OpenBot)

**Estado:** `inflight` — 19/12 (revisão contra a `main`): PR-0 a PR-3 em `main` pela pilha #1132 (07/11) e o #1134; PR-7 em `main` pelos #1658 (parte 1) e #1671 (parte 2). Faltam PR-4, PR-5, PR-6, PR-8, PR-9 e PR-10; o próximo da sequência é o PR-4. `executa` do BRIEF inteiro em 06/11 · Antes — 29/10: PRE-ADR Accepted + BRIEF (43 itens, PR-0..PR-10) — F-TM-1..13 ratificados por questionário; sem código, sem 'executa'. Depende do FIX-CHAT-AGENTE fechado; PR-8 e PR-10 esperam a pesquisa LGPD; produção espera o runbook M2 com Redis  
**Autorização:** dono, chat, 2026-10-29: "Autorizo planejar" — nó + PRE-ADR + BRIEF, só docs, sem código, sem 'executa'. Registro do nó antes do PRE-ADR ratificado a pedido do dono (mesmo caminho do [[BUILDER-VERTICAIS]], 15/10)  
**Depende de:** [[FIX-CHAT-AGENTE]]  
**Desbloqueia:** os agentes PROPOSTOS do destino §7 (Vendas, Cobrança, Fiscal, Atendimento, Contador-assistente) — um nó por agente, depois do piloto  
**Âncora no SDD consolidado:** §7

## Docs

- [`PRE-ADR-TEAMMATES.md`](../../adr/PRE-ADR-TEAMMATES.md) — 29/10, **Accepted**: F-TM-1..13 ratificados; quatro contra a recomendação (canais completos, BullMQ + Redis, webhook de rotina, cliente MCP), com as consequências na §5.1
- [`BE-INCR-TEAMMATES-brief.md`](../../accounting/BE-INCR-TEAMMATES-brief.md) — 43 itens em PR-0..PR-10; canais, webhook e MCP por último, cortáveis sem desfazer a base
- Cédula: [[D-2026-10-29-TEAMMATES-FORKS]]
- **Sequência de execução** (TEAMMATES + RAG intercalados, um PR por vez): [[FILA-ORDEM]] §C; a tabela dos 18 passos está na versão anterior (`git show 0fb95c716:docs/plano/FILA-ORDEM.md`, §G)
- **Emenda de 30/10** (dono, chat: "Sim, emendas"; origem [[D-2026-10-30-RAG-DOCUMENTOS-FORKS]]): itens 8 (ressalva
  do teste de `OPENAI_API_KEY` para `lib/embedding/**`) e 23 (o orçamento soma `DocumentAiUsage`) do BRIEF

## Lacunas registradas (sem decisão)

- **MCP — nome e descrição de ferramenta (para o PR-10).** O BRIEF cobre a alçada (toda chamada MCP é proposta confirmada), mas não cobre o texto que o servidor remoto manda sobre a própria ferramenta: o nome ou a descrição pode trazer uma instrução escondida para o modelo, ou mudar depois que o dono aprovou o servidor. Só registro, a decisão fica para o PR-10 (19/12/2026, dispatch do Maestro).

## O que é

Agentes que trabalham entre uma conversa e outra: cada teammate tem papel, playbook, ferramentas permitidas e alçada;
roda por rotina ou quando é mencionado num canal, onde pode chamar outro teammate. A trava fica no código: toda
ferramenta tem classe (livre, proposta, proibida), e dinheiro, fiscal, razão e envio externo são sempre proposta
confirmada pelo dono (invariante do §7). O custo de IA é medido por turno e pago pela chave do próprio cliente (só BYOK no v1). Rotinas rodam por agenda,
manualmente ou por webhook assinado; teammates podem usar ferramentas de servidores MCP remotos, sempre como proposta.

## Por que não o OpenBot

Lido em 29/10: app desktop sem API, licença PolyForm Noncommercial 1.0.0, agentes com acesso total e sem aprovação.
Só a lista de funções foi aproveitada.
