# Ordem de execução — fila viva (22/12/2026)

> **Estado deste documento:** refeita em 15/12/2026 com o "Sim, corrigir" do dono ([[D-2026-12-15-FILA-ORDEM-REVISAO]]),
> que supera a ordem de 14/10 ([[D-2026-10-14-FILA-ORDEM-RATIFICADA]]). A ordem dos passos B1 a B4 é do dono. A posição
> dentro de cada passo e as seções C e D são proposta do agente. A versão anterior:
> `git show 0fb95c716:docs/plano/FILA-ORDEM.md`.
> **Revista em 23/12/2026** contra a `main` `81933a727`: saiu o que já foi mergeado e entraram as ondas da seção E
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
| A4 | [[RETENCOES-FONTE]] — a CSRF muda | **01/01/2027** | Itens 25 e 30 (item 26 na `main`, #1837); ver B2 |
| A5 | [[PES-4]] — licença-paternidade nova | 01/01/2027 | Dias por vigência e cadastro em `main` (#1669, #1677). Falta o cálculo, que espera o motor (B1 item 2) e o `executa` |
| A6 | [[PAIS-NA-BORDA]] F2 e F4 a F8 | **31/12/2026** | Forks ratificados e `executa` das seis fatias em 23/12. Falta o motor da folha (B1 item 2) na `main` até 26/12. Dia a dia na nota do nó |
| A7 | [[H2]] → [[M2]] | antes do 1º cliente | Sign-off de browser e 1º deploy. Destrava [[OBS]], [[GOV-AUDITORIA-LACUNAS]], [[GOV-CONTADOR]], [[PACOTE-VALIDADE]] e a prova real do [[F5]] |
| A8 | Parecer de advogado sobre a guarda do A1 | antes de emitir em produção | Contratar. Vale para [[X10a]], [[X10i]] e [[INTEGRA-CONTADOR]] |
| A9 | [[X7]] (conferir o ISS com dado real) · [[W6]] (sign-off) | — | Resposta ou conferência do dono |
| A10 | [[D5]] (emissão com certificado real) e [[D-DFE-DENIED-MOC]] | antes de emitir em produção | Cliente com A1. O gate D-DFE-DENIED-MOC foi assinado pelo dono em 23/12 (registro no #1719) |
| A11 | [[H1]] passo 6 e [[P4]] | por último | Assinar com a ECD do cliente real |
| A12 | [[H1b]] e [[H3]] | depois do H1 | Runbooks em branco |

Saíram por estarem em `main`: A1 (F1 A′1 a A′3: #1614, #1615, #1617) e A3 (Simples pela Res. CGSN 196: #1578).

## B. Ordem do código

### B1. Levar à `main` o que está pronto e parado

Em recortes, um por vez. Conflitos medidos em 23/12 contra a `main` `ee19942d8`; commits, em 23/12.

| # | Frente | Onde está | Conflito | `executa` |
|---|---|---|---|---|
| 1 | [[PAIS-NA-BORDA]] F3 | **feito**: #1619, #1624, #1631, #1635 | — | — |
| 2 | [[PES-4]] — motor da folha (F2 PR-4) e a ponte; destrava o `FE-INCR-DP` e o cálculo da paternidade. O F2 PR-3 já está na main (#1798) | `integration/dp-f2-motor` (95 arquivos, 4 commits; um deles é o PR-3 já na main) | 11 arquivos | tem; depois vêm o F2 PR-5 e PR-6 |
| 3 | [[X10a]] — NFC-e de balcão, PR-A. O servidor da emissão própria tem `executa` da Fase 1 (só SEFAZ simulada) desde 23/12: #1803 na main; PR-0 na main (#1830); PR-A da emissão própria no #1838, aberto | `integration/nfce-balcao` (28 arquivos) | 11 arquivos | tem, só o PR-A (citado no #1467) |

Sem posição decidida pelo dono:
- [[HARNESS]]: em recortes direto na `main` desde 16/12; Fase D itens 1 a 6 (#1796) e item 9 (#1814) já na `main`; faltam a E-3 essencial, as peças restantes e o K3.
- Telas lendo pelo hook: `integration/view-via-hook-borda` (130 arquivos, 14 em conflito), sem nó no plano.

### B2. Fechar escala e retenções

| # | Nó | Próximo passo | `executa` |
|---|---|---|---|
| 1 | [[ESCALA-BASE]] | PR-4 fatias B, C e D (a A entrou no #1610) e refazer o PR-5 | tem |
| 2 | [[RETENCOES-FONTE]] | Item 26 na `main` (#1837). Faltam os itens 25 e 30, que esperam o endereço do tomador na NFS-e com ISS retido (F-DFE-14, sem `executa`) e respostas do dono. PR-4 na `main` em parte: #1781 (itens 28, 29 e 32), #1795 (item 31) e #1817 | tem |

### B3. Começar o que já foi autorizado

| # | Nó | Próximo passo | `executa` |
|---|---|---|---|
| 1 | [[NFSE-PAULISTANA]] | PR-M (modo manual), que não depende de nada; PR-3 e PR-4 esperam o assinador local, estacionado | tem |
| 2 | [[CICLO-FISCAL]] | PR-0 na `main` (#1807); PR-1a na `main` (#1826) | tem |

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
| [[USUARIOS-DO-TENANT]] | UT-2 (#1800, #1809), UT-3.1 (#1806) e permissões da NFC-e (#1811) na `main`; próximo UT-3.2, depois UT-4 e UT-5 | tem |
| [[EFICIENCIA-FISCAL]] | Resto do PR-1b e PR-2 a PR-4 do montador único | tem |
| [[MODULE-BOUNDARIES]] | PR-4 (#1786) na `main`; próximo PR-5 | tem |
| [[TEAMMATES]] e [[RAG-DOCUMENTOS]] | Uma fila só, um PR por vez. TM PR-4 (#1820) e TM PR-7 estão na `main`; RAG-PR-C em andamento → RAG-PR-D → TM PR-5 → TM PR-6 → TM PR-9 → TM PR-8 → TM PR-10 | tem |
| [[GOV-FILA-DOCS]] | F4 e o resto da F3 | regras ratificadas |
| [[CENTAVOS-EXATOS]] | `executa` dado em 23/12. PR-5 com a trava de ESLint na `main` (#1833); antes do go-live | tem |
| [[FIX-AUTH-CONTA]] | Item #19 (cookie `httpOnly`): PR-1 (#1776) e PR-2 (#1787) na `main`; PR-3 no #1825 | tem |
| [[FIX-TESTES]] | Lotes 6 e 7 do item 5 na `main` (#1834) | tem |
| [[W3]] | `executa` dado em 23/12; servidor pronto em `dev/w3-confirmacao-servidor` | tem |
| `BE-INCR-DP-CONVENCAO` | `executa` dado em 23/12; F-CCT-1 a 7 decididos ([[D-2026-12-19-DP-CONVENCAO]]); DP-CONVENCAO PR-1 na `main` (#1839); PR-2 espera o motor da folha (B1 item 2) e o executa | tem |

A TM PR-8 e a TM PR-10 esperam o fechamento da LGPD (termos dos provedores e região do servidor). A produção dos dois nós
espera o [[M2]].

## D. Planejado, esperando `executa` ou decisão

- **Forks ratificados, falta o `executa`:** [[W8]], [[X10a]] (emissão nativa com o A1 no servidor; a Fase 1 saiu da espera
  em 23/12, as fases com nota real continuam sem `executa`), [[ICMS-EFD]], [[MAQUINA-DE-ESTADOS]], [[LEGAL-REGRAS]],
  [[SIMULACAO-CENARIO]], [[MODULOS-DE-PARCEIROS]], [[BOTADMIN-SYNC]], [[INTEGRA-CONTADOR]].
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
| 1. Confiança | Lote de defeitos abaixo; cookie seguro ([[FIX-AUTH-CONTA]] #19); segundo fator no login; estoque com valor (carga inicial, contagem, perda) → importação por planilha; comissão pelo percentual do funcionário | Ver o estado por item abaixo da tabela |
| 2. Venda e recebível | Devolução de produto (`BE-INCR-E1-DEVOLUCAO-PRODUTO`) → `VENDA-PARCELADA` → devolução e cancelamento de pacote → pacote por sessões → `PAGAMENTO-MISTO` (com sinal) → `ESTORNO-PAGAMENTO` → [[EMAIL-CONECTORES]] → `TESOURARIA` → `REGUA-COBRANCA` → `CONTRATOS-RECORRENTES` → `GORJETA-TAXA-SERVICO` | PRE-ADR ou BRIEF em escrita |
| 3. Diferencial | `CONC-ADQUIRENTE` → `CONCILIACAO-QUATRO-VIAS` → `CONTINGENCIA-EMISSOR` (esta depois do [[X10a]]) | PRE-ADR em escrita |
| 4. Gestão | `FECHAMENTO-ASSISTIDO` → `PROVISOES-AGENDADAS` → `RATEIO-DIMENSOES` → `ORCAMENTO` → `RB-CONTABIL` → `ALCADA-PAGAMENTO` → `EXPORT-RELATORIOS` → `ALERTAS-ASSINATURAS` | PRE-ADR em escrita |

**Posição em relação aos passos B (proposta do agente):** a onda 1 corre em paralelo com B2 e B3, porque conserta número
errado que já está na `main`. As ondas 2 a 4 entram depois do B1 item 2, para não disputar `schema.prisma` com o motor da
folha.

**Lote da onda 1.** Cada item ganha um teste que falha antes da correção. As lacunas estão na caixa.

| Defeito | Lacunas | Resultado |
|---|---|---|
| Cancelar ou devolver venda baixa a reserva de estoque duas vezes; item de venda fechada ainda é editável | `b00c`, `5933`, `0e91` | Feito (#1774) |
| Duas finalizações ou duas movimentações ao mesmo tempo erram o estoque; mexer em movimentação pela API corrompe o saldo | `a5c1`, `8d5b`, `d3aa` | Feito (#1821) |
| Unidade nova só ganha estoque para 50 produtos; venda confere o saldo de outra unidade | `0ade`, `448f` | `0ade`: aberto (#1823, reprovado na 1ª revisão). `448f`: feito (#1821) |
| Rascunho de venda não se cancela e segura o estoque; erro ao finalizar deixa rascunho e duplica a venda | `7c91`, `84e1` | `7c91`: em andamento em sessão, sem PR. `84e1`: feito (#1779) |
| Indicadores contam venda devolvida como receita (o "Total Pago" sem filtro, `8beb`, saiu no #1739) | `b4cf` | Feito (#1785) |
| LALUR e base de IRPJ/CSLL calculam com conta sem mapeamento em vez de recusar | `17fd`, `4747` | Feito (#1773) |
| Título preso entre o lançamento e a baixa; cancelamento de JCP pela metade | `77aa`, `72d3`, `c4d3` | `77aa`, `72d3`: em andamento em sessão, sem PR. `c4d3`: PR-1 no #1778, com ajuste no #1812; ainda não fechado |
| Restauração que aprova backup sem contagens (o backup de banco vazio já falha desde o #1553) | `c08b` | Feito (#1553) |
| Tela contábil com dado da unidade anterior | `5c56`, `4597`, `c592`, `39f3` | Feito (#1783) |
| Lista que corta em 200 sem avisar | `0561`, `acad`, `bec8` | Feito (#1784) |
| Campo apagado na edição volta calado, em toda tabela | `c693` | Feito (#1775) |

**Estado da onda 1 por item (23/12):**
- Cookie seguro: #1776 e #1787 na `main`.
- Segundo fator: #1777 e #1822 na `main`.
- Estoque com valor: `executa` dos PR-1 a PR-6; PR-1 na `main` (#1815) e parte 1 do PR-2 no #1829.
- Cadastro de produto: #1789, #1813 e #1819 na `main`.
- Recuperar senha: contratos (#1824).
- Importação por planilha e comissão pelo percentual do funcionário: sem código ainda.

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
