# Ordem de execução — fila viva (22/12/2026)

> **Estado deste documento:** refeita em 15/12/2026 com o "Sim, corrigir" do dono ([[D-2026-12-15-FILA-ORDEM-REVISAO]]),
> que supera a ordem de 14/10 ([[D-2026-10-14-FILA-ORDEM-RATIFICADA]]). A ordem dos passos B1 a B4 é do dono. A posição
> dentro de cada passo e as seções C e D são proposta do agente. A versão anterior:
> `git show 0fb95c716:docs/plano/FILA-ORDEM.md`.
> **Revista em 22/12/2026** contra a `main` `32984b0c4`: saiu o que já foi mergeado e entraram as ondas da seção E
> ([[D-2026-12-22-LIDER-DE-MERCADO]]). A ordem dos passos B1 a B4 não mudou. No mesmo dia, a seção E recebeu o segundo
> questionário e a busca de defeitos em produto e vendas que o dono pediu.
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
| A2 | [[D7]] — PNCT | 31/12/2026 | Corrigir até o prazo, com o contador |
| A4 | [[RETENCOES-FONTE]] — a CSRF muda | **01/01/2027** | Item 26 e PR-4; ver B2 |
| A5 | [[PES-4]] — licença-paternidade nova | 01/01/2027 | Dias por vigência e cadastro em `main` (#1669, #1677). Falta o cálculo, que espera o motor (B1 item 2) e o `executa` |
| A6 | [[PAIS-NA-BORDA]] F2 e F4 a F8 | **31/12/2026** | Forks ratificados e `executa` das seis fatias em 23/12. Falta o motor da folha (B1 item 2) na `main` até 26/12. Dia a dia na nota do nó |
| A7 | [[H2]] → [[M2]] | antes do 1º cliente | Sign-off de browser e 1º deploy. Destrava [[OBS]], [[GOV-AUDITORIA-LACUNAS]], [[GOV-CONTADOR]], [[PACOTE-VALIDADE]] e a prova real do [[F5]] |
| A8 | Parecer de advogado sobre a guarda do A1 | antes de emitir em produção | Contratar. Vale para [[X10a]], [[X10i]] e [[INTEGRA-CONTADOR]] |
| A9 | [[X7]] (conferir o ISS com dado real) · [[W6]] (sign-off) · [[FIX-TESTES]] (rótulos dos lotes 6 e 7) | — | Resposta ou conferência do dono |
| A10 | [[D5]] (emissão com certificado real) e [[D-DFE-DENIED-MOC]] | antes de emitir em produção | Cliente com A1 e fonte oficial da nota denegada |
| A11 | [[H1]] passo 6 e [[P4]] | por último | Assinar com a ECD do cliente real |
| A12 | [[H1b]] e [[H3]] | depois do H1 | Runbooks em branco |

Saíram por estarem em `main`: A1 (F1 A′1 a A′3: #1614, #1615, #1617) e A3 (Simples pela Res. CGSN 196: #1578).

## B. Ordem do código

### B1. Levar à `main` o que está pronto e parado

Em recortes, um por vez. Conflitos medidos em 15/12 contra a `main` `0fb95c716`; commits, em 22/12.

| # | Frente | Onde está | Conflito | `executa` |
|---|---|---|---|---|
| 1 | [[PAIS-NA-BORDA]] F3 | **feito**: #1619, #1624, #1631, #1635 | — | — |
| 2 | [[PES-4]] — motor da folha; destrava o `FE-INCR-DP` e o cálculo da paternidade | `integration/dp-f2-motor` (95 arquivos, 4 commits) | 3 arquivos | tem; depois vêm o F2 PR-5 e PR-6 e a ponte |
| 3 | [[X10a]] — NFC-e de balcão, PR-A | `integration/nfce-balcao` (28 arquivos) | 1 arquivo | tem, só o PR-A (citado no #1467) |

Sem posição decidida pelo dono:
- [[HARNESS]]: em recortes direto na `main` desde 16/12; faltam a E-3 essencial, as peças restantes e o K3.
- Telas lendo pelo hook: `integration/view-via-hook-borda` (130 arquivos, 14 em conflito), sem nó no plano.

### B2. Fechar escala e retenções

| # | Nó | Próximo passo | `executa` |
|---|---|---|---|
| 1 | [[ESCALA-BASE]] | PR-4 fatias B, C e D (a A entrou no #1610) e refazer o PR-5 | tem |
| 2 | [[RETENCOES-FONTE]] | Item 26 (retenção na baixa pela conciliação) e PR-4 | tem |

### B3. Começar o que já foi autorizado

| # | Nó | Próximo passo | `executa` |
|---|---|---|---|
| 1 | [[NFSE-PAULISTANA]] | PR-M (modo manual), que não depende de nada; PR-3 e PR-4 esperam o assinador local, estacionado | tem |
| 2 | [[CICLO-FISCAL]] | PR-0, **livre** desde a entrada da F3 | tem |

### B4. Telas planejadas em 15/12

Sem `executa`, salvo o PR-0 do `FE-INCR-DP`, já em `main`. Cada uma entra depois do seu servidor.

| # | Nó | Espera |
|---|---|---|
| 1 | `FE-INCR-ESCALA` | [[ESCALA-BASE]] |
| 2 | `FE-INCR-RETENCOES-REINF-MIT` | nada: [[EFD-REINF]] e [[X9]] fechados; as retenções sofridas ficam fora da tela |
| 3 | `FE-INCR-DP` | PR-0 em `main` (#1633); o resto espera o B1 item 2, e a tela da folha, o F2 PR-5 |
| 4 | `FE-INCR-AGENDA` | [[ESCALA-BASE]]; o PR-5 espera o [[BOTADMIN-SYNC]] |

## C. Em andamento ou autorizado, fora dos quatro passos

Correm em paralelo, dentro do limite de PRs abertos.

| Nó | Próximo passo | `executa` |
|---|---|---|
| [[USUARIOS-DO-TENANT]] | UT-2.1 e UT-2.2 (a UT-1 está em `main`), depois UT-3 a UT-5 e a PR-PERM-NFCE | tem |
| [[EFICIENCIA-FISCAL]] | Resto do PR-1b e PR-2 a PR-4 do montador único | tem |
| [[MODULE-BOUNDARIES]] | PR-4 em diante | tem |
| [[TEAMMATES]] e [[RAG-DOCUMENTOS]] | Uma fila só, um PR por vez (a TM PR-7 está em `main`): TM PR-4 → RAG-PR-C → RAG-PR-D → TM PR-5 → TM PR-6 → TM PR-9 → TM PR-8 → TM PR-10 | tem |
| [[GOV-FILA-DOCS]] | F4 e o resto da F3 | regras ratificadas |
| [[CENTAVOS-EXATOS]] | PR-5 e a trava de ESLint, antes do go-live | falta |
| [[FIX-AUTH-CONTA]] | Item #19 (cookie `httpOnly` e CSRF): BRIEF nesta rodada, código na onda 1 | falta |

A TM PR-8 e a TM PR-10 esperam o fechamento da LGPD (termos dos provedores e região do servidor). A produção dos dois nós
espera o [[M2]].

## D. Planejado, esperando `executa` ou decisão

- **Forks ratificados, falta o `executa`:** [[W3]] (tem defeito ativo), [[W8]], [[X10a]] (emissão nativa com o A1 no
  servidor), [[ICMS-EFD]], [[MAQUINA-DE-ESTADOS]], [[LEGAL-REGRAS]], [[SIMULACAO-CENARIO]],
  [[MODULOS-DE-PARCEIROS]], [[BOTADMIN-SYNC]], [[INTEGRA-CONTADOR]].
- **BRIEF escrito e forks decididos, falta o `executa`:** [[PES-4]] — convenção aplicável e REPIS (`BE-INCR-DP-CONVENCAO`, 19/12;
  F-CCT-1 a 7 decididos, [[D-2026-12-19-DP-CONVENCAO]]). A parte do motor espera o item 2 do B1. Não muda a ordem de B.
- **Sem BRIEF:** [[VINCULO-AGENTE-EXTERNO]] (falta autorizar o PRE-ADR), [[BUILDER-VERTICAIS]] P5 (horizonte).
- **Bloqueado por outro nó ou gate:** [[HARNESS-LGPD]] (depois do [[HARNESS]]), [[X10i]] (parecer do A1 e [[M2]]),
  [[CSLL-RESSEGURADORES]] (leiaute novo da ECF), [[P-IA]] e a fase CNAB do [[F5]] ([[D6]]), [[E9]] ([[D2]]).

## E. Ondas para passar o Odoo na régua

O dono autorizou em 22/12 o **planejamento** de 20 BRIEFs ([[D-2026-12-22-LIDER-DE-MERCADO]]). O código sai em quatro
ondas, cada uma com o seu `executa`. A nota de cada onda está em
[`REGUA-32-2026-12`](../mercado/REGUA-32-2026-12.md) §4: 13,5 hoje, 26,5 depois da onda 3; o Odoo tem 25,5. **A onda 3 só
passa o Odoo com a transmissão da nota ligada ([[X10a]], fora das ondas, sem `executa`)**; sem ela, empata.

| Onda | Ordem dentro da onda | Situação |
|---|---|---|
| 1. Confiança | Lote de defeitos abaixo; cookie seguro ([[FIX-AUTH-CONTA]] #19); segundo fator no login; estoque com valor (carga inicial, contagem, perda) → importação por planilha; comissão pelo percentual do funcionário | Lote pronto para `executa`; os outros cinco esperam o BRIEF |
| 2. Venda e recebível | Devolução de produto (`BE-INCR-E1-DEVOLUCAO-PRODUTO`) → `VENDA-PARCELADA` → devolução e cancelamento de pacote → pacote por sessões → `PAGAMENTO-MISTO` (com sinal) → `ESTORNO-PAGAMENTO` → [[EMAIL-CONECTORES]] → `TESOURARIA` → `REGUA-COBRANCA` → `CONTRATOS-RECORRENTES` → `GORJETA-TAXA-SERVICO` | PRE-ADR ou BRIEF em escrita |
| 3. Diferencial | `CONC-ADQUIRENTE` → `CONCILIACAO-QUATRO-VIAS` → `CONTINGENCIA-EMISSOR` (esta depois do [[X10a]]) | PRE-ADR em escrita |
| 4. Gestão | `FECHAMENTO-ASSISTIDO` → `PROVISOES-AGENDADAS` → `RATEIO-DIMENSOES` → `ORCAMENTO` → `RB-CONTABIL` → `ALCADA-PAGAMENTO` → `EXPORT-RELATORIOS` → `ALERTAS-ASSINATURAS` | PRE-ADR em escrita |

**Posição em relação aos passos B (proposta do agente):** a onda 1 corre em paralelo com B2 e B3, porque conserta número
errado que já está na `main`. As ondas 2 a 4 entram depois do B1 item 2, para não disputar `schema.prisma` com o motor da
folha.

**Lote da onda 1.** Cada item ganha um teste que falha antes da correção. As lacunas estão na caixa.

| Defeito | Lacunas |
|---|---|
| Cancelar ou devolver venda baixa a reserva de estoque duas vezes; item de venda fechada ainda é editável | `b00c`, `5933`, `0e91` |
| Duas finalizações ou duas movimentações ao mesmo tempo erram o estoque; mexer em movimentação pela API corrompe o saldo | `a5c1`, `8d5b`, `d3aa` |
| Unidade nova só ganha estoque para 50 produtos; venda confere o saldo de outra unidade | `0ade`, `448f` |
| Rascunho de venda não se cancela e segura o estoque; erro ao finalizar deixa rascunho e duplica a venda | `7c91`, `84e1` |
| Indicadores contam venda devolvida como receita (o "Total Pago" sem filtro, `8beb`, saiu no #1739) | `b4cf` |
| LALUR e base de IRPJ/CSLL calculam com conta sem mapeamento em vez de recusar | `17fd`, `4747` |
| Título preso entre o lançamento e a baixa; cancelamento de JCP pela metade | `77aa`, `72d3`, `c4d3` |
| Restauração que aprova backup sem contagens (o backup de banco vazio já falha desde o #1553) | `c08b` |
| Tela contábil com dado da unidade anterior | `5c56`, `4597`, `c592`, `39f3` |
| Lista que corta em 200 sem avisar | `0561`, `acad`, `bec8` |
| Campo apagado na edição volta calado, em toda tabela | `c693` |

Frase para autorizar o lote: *"executa o lote da onda 1 da FILA-ORDEM (b00c, 5933, 0e91, a5c1, 8d5b, d3aa, 0ade, 448f,
7c91, 84e1, b4cf, 17fd, 4747, 77aa, 72d3, c4d3, c08b, 5c56, 4597, c592, 39f3, 0561, acad, bec8, c693), sem merge"*.

- As três primeiras linhas mexem nos mesmos arquivos (`stockSync.ts`, `saleItems.ts`, `DynamicTableService.ts`): um PR por
  vez, nesta ordem, e antes da devolução de pacote. `a5c1` e `8d5b` tocam o motor da DynamicTable: revisão independente.
- **Estoque com valor é o item mais urgente dos BRIEFs** (`404d`, `31a3`). Sem ele, o 1º cliente com mercadoria na
  prateleira vende sem lançar custo, e a pendência não tem como ser resolvida. A planilha vem depois, porque precisa dele
  para carregar estoque com custo.
- **Pacote** ([[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]]): a devolução de pacote vem depois da parcelada, porque o valor usado e não pago vira
  título a receber. O pacote por sessões (`6cf6`) usa as duas e ainda não tem PRE-ADR.
- **Comissão** (`8b6d`): o percentual do cadastro não é usado por nenhum código. A base do cálculo é decisão do dono.
- **Faltas de função achadas em produto e vendas** (`8430`, cadastro de produto; `b254`, venda de balcão): proposta do
  agente é um BRIEF para cada, no começo da onda 2. O dono confirma a posição junto com os forks dos PRE-ADRs.

Fora das ondas, das propostas de 20 e 22/10
([`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20`](PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md)): `IA-ANALYTICS`,
`TABELA-TRIBUTARIA-PRODUTO` e `MANIFESTACAO-DFE`, que não somam ponto na régua. Os nomes sem link ainda não são nó: cada um
vira nó quando o PRE-ADR dele for ratificado.
