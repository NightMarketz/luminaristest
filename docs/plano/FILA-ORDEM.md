# Ordem de execução — fila viva (15/12/2026)

> **Estado deste documento:** refeita em 15/12/2026 com o "Sim, corrigir" do dono ([[D-2026-12-15-FILA-ORDEM-REVISAO]]),
> que supera a ordem de 14/10 ([[D-2026-10-14-FILA-ORDEM-RATIFICADA]]). A ordem dos passos B1 a B4 é do dono. A posição
> dentro de cada passo e as seções C e D são proposta do agente. A versão anterior:
> `git show 0fb95c716:docs/plano/FILA-ORDEM.md`.
> Mudança de estado de nó é feita no frontmatter (`plano-vault.mjs fold`). Este arquivo só responde **o que vem primeiro**.

## Regras da ordem

1. **Prazo legal externo primeiro**, quando bloqueia código ou gate já em curso.
2. **Gate humano em cadeia:** H1 (passos 1–5) → H2 → M2 → 1º cliente → H1 passo 6 e assinaturas
   ([[D-2026-10-22-NFSE-PORTAL-E-H1-POR-ULTIMO]] §2).
3. **Código só com `executa` citável** (ORCH-006). Um `executa` cobre o BRIEF inteiro ([[D-2026-10-28-FLUXO-AUTONOMO]]).
4. Dependência explícita (`depende_de`) manda. Sufixo `?` não bloqueia, mas sinaliza risco.
5. Tamanho de PR, branch de integração e PRs abertos: [[D-2026-12-11-FILA-E-FICHA-DE-PR]].

## A. Prazos e decisões do dono

| # | Item | Prazo | O que falta |
|---|---|---|---|
| A1 | [[PAIS-NA-BORDA]] F1 (A′1 a A′3) | **18/12/2026** | Manter ou remarcar a data; sem `executa` e sem PR |
| A2 | [[D7]] — PNCT | 31/12/2026 | Corrigir até o prazo, com o contador |
| A3 | Simples pela Res. CGSN 196/2026 (#1578, aberto) | 01/01/2027 | Revisão e merge; o #1578 está fatiado nos rascunhos #1604, #1605 e #1606 |
| A4 | [[RETENCOES-FONTE]] — a CSRF muda | 01/01/2027 | Ver B2 |
| A5 | [[PES-4]] F3 — licença-paternidade nova | 01/01/2027 | A F3 da folha não tem BRIEF |
| A6 | [[PAIS-NA-BORDA]] F1 (B1 a B4b) | 15/01/2027 | `executa` |
| A7 | [[H2]] → [[M2]] | antes do 1º cliente | Sign-off de browser e 1º deploy. Destrava [[OBS]], [[GOV-AUDITORIA-LACUNAS]], [[GOV-CONTADOR]], [[PACOTE-VALIDADE]] e a prova real do [[F5]] |
| A8 | Parecer de advogado sobre a guarda do A1 | antes de emitir em produção | Contratar. Vale para [[X10a]], [[X10i]] e [[INTEGRA-CONTADOR]] |
| A9 | [[X7]] (conferir o ISS com dado real) · [[W6]] (sign-off) · [[FIX-TESTES]] (rótulos dos lotes 6 e 7) | — | Resposta ou conferência do dono |
| A10 | [[D5]] (emissão com certificado real) e [[D-DFE-DENIED-MOC]] | antes de emitir em produção | Cliente com A1 e fonte oficial da nota denegada |
| A11 | [[H1]] passo 6 e [[P4]] | por último | Assinar com a ECD do cliente real |
| A12 | [[H1b]] e [[H3]] | depois do H1 | Runbooks em branco |

## B. Ordem do código

### B1. Levar à `main` o que está pronto e parado

Em recortes, um por vez. Medido em 15/12 contra a `main` `0fb95c716`.

| # | Frente | Onde está | Conflito | `executa` |
|---|---|---|---|---|
| 1 | [[PAIS-NA-BORDA]] F3 — destrava o [[CICLO-FISCAL]] e a ponte da folha | `integration/pais-na-borda-f3` (82 arquivos) | 10 arquivos | falta o do pouso (PR-F3-P; depois PR-F3-2 e PR-F3-3) |
| 2 | [[PES-4]] — motor da folha; destrava o `FE-INCR-DP` | `integration/dp-f2-motor` (95 arquivos) | 3 arquivos | tem; depois vêm o F2 PR-5 e PR-6 e a ponte |
| 3 | [[X10a]] — NFC-e de balcão, PR-A | `integration/nfce-balcao` (28 arquivos) | 1 arquivo | tem, só o PR-A (citado no #1467) |

Sem posição decidida pelo dono:
- [[HARNESS]]: `integration/harness` (155 arquivos), a refazer em recortes desde 13/12.
- Telas lendo pelo hook: `integration/view-via-hook-borda` (130 arquivos, 14 em conflito), sem nó no plano.

### B2. Fechar escala e retenções

| # | Nó | Próximo passo | `executa` |
|---|---|---|---|
| 1 | [[ESCALA-BASE]] | #1610 (PR-4, fatia A), o resto do PR-4 e refazer o PR-5 | tem |
| 2 | [[RETENCOES-FONTE]] | PR-3 (sofridas) e PR-4 | tem |

### B3. Começar o que já foi autorizado

| # | Nó | Próximo passo | `executa` |
|---|---|---|---|
| 1 | [[NFSE-PAULISTANA]] | PR-M (modo manual), que não depende de nada; PR-3 e PR-4 esperam o assinador local, estacionado | tem |
| 2 | [[CICLO-FISCAL]] | PR-0, depois do B1 item 1 | tem |

### B4. Telas planejadas em 15/12

Todas sem `executa`. Cada uma entra depois do seu servidor.

| # | Nó | Espera |
|---|---|---|
| 1 | `FE-INCR-ESCALA` | [[ESCALA-BASE]] |
| 2 | `FE-INCR-RETENCOES-REINF-MIT` | nada: [[EFD-REINF]] e [[X9]] fechados; as retenções sofridas ficam fora da tela |
| 3 | `FE-INCR-DP` | B1 item 2; a tela da folha espera o F2 PR-5 |
| 4 | `FE-INCR-AGENDA` | [[ESCALA-BASE]]; o PR-5 espera o [[BOTADMIN-SYNC]] |

## C. Em andamento ou autorizado, fora dos quatro passos

Correm em paralelo, dentro do limite de PRs abertos.

| Nó | Próximo passo | `executa` |
|---|---|---|
| [[EFICIENCIA-FISCAL]] | #1586 (PR-1 do montador único), depois PR-1b e PR-2 a PR-4 | tem |
| [[MODULE-BOUNDARIES]] | #1607 (emenda), depois PR-4 em diante | tem |
| [[TEAMMATES]] e [[RAG-DOCUMENTOS]] | Uma fila só, um PR por vez: TM PR-7 → TM PR-4 → RAG-PR-C → RAG-PR-D → TM PR-5 → TM PR-6 → TM PR-9 → TM PR-8 → TM PR-10 | tem |
| [[GOV-FILA-DOCS]] | F4 e o resto da F3 | regras ratificadas |
| [[CENTAVOS-EXATOS]] | PR-3 e PR-4, antes do go-live | falta |
| [[FIX-AUTH-CONTA]] | BRIEF do item #19 (cookie `httpOnly` e CSRF) | falta o BRIEF |

A TM PR-8 e a TM PR-10 esperam o fechamento da LGPD (termos dos provedores e região do servidor). A produção dos dois nós
espera o [[M2]].

## D. Planejado, esperando `executa` ou decisão

- **Forks ratificados, falta o `executa`:** [[W3]] (tem defeito ativo), [[W8]], [[X10a]] (emissão nativa com o A1 no
  servidor), [[ICMS-EFD]], [[MAQUINA-DE-ESTADOS]], [[LEGAL-REGRAS]], [[SIMULACAO-CENARIO]],
  [[MODULOS-DE-PARCEIROS]], [[BOTADMIN-SYNC]], [[INTEGRA-CONTADOR]].
- **`executa` dado, esperando a vez da migração:** [[USUARIOS-DO-TENANT]] ([[D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA]]).
- **BRIEF escrito e forks decididos, falta o `executa`:** [[PES-4]] — convenção aplicável e REPIS (`BE-INCR-DP-CONVENCAO`, 19/12;
  F-CCT-1 a 7 decididos, [[D-2026-12-19-DP-CONVENCAO]]). A parte do motor espera o item 2 do B1. Não muda a ordem de B.
- **Sem BRIEF:** [[VINCULO-AGENTE-EXTERNO]] (falta autorizar o PRE-ADR), [[BUILDER-VERTICAIS]] P5 (horizonte).
- **Bloqueado por outro nó ou gate:** [[HARNESS-LGPD]] (depois do [[HARNESS]]), [[X10i]] (parecer do A1 e [[M2]]),
  [[CSLL-RESSEGURADORES]] (leiaute novo da ECF), [[P-IA]] e a fase CNAB do [[F5]] ([[D6]]), [[E9]] ([[D2]]).

## E. Propostas que ainda não são nó

As propostas de 20 e 22/10 (tesouraria, régua de cobrança, venda parcelada, rateio, orçamento, contratos recorrentes e
outras) estão na [`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20`](PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md), §4 e
§4b. Entram depois de B e C, e cada uma só vira nó com PRE-ADR ratificado. As perguntas Q10 a Q12 dela seguem sem
resposta do dono. Já viraram nó: [[IBS-CBS-2027]], [[RETENCOES-FONTE]], [[EFD-REINF]], [[NFE-DANFE-IBSCBS]],
[[PRESUMIDO-TETO-78MI]], [[EFICIENCIA-FISCAL]] e [[NFSE-PAULISTANA]]; o `EFD-ICMS-IPI` está no [[ICMS-EFD]] e o backend
do `AGENDA-FISCAL`, no [[CICLO-FISCAL]].
