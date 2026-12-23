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
| A6 | [[PAIS-NA-BORDA]] F1 (só a B4b) | 15/01/2027 | Um PR; tem `executa` |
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
| [[FIX-AUTH-CONTA]] | Item #19 (cookie `httpOnly` e CSRF): código na onda 1, item 5 | falta |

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

**Todos os BRIEFs das quatro ondas estão escritos (22/12/2026). Nenhum tem `executa`.** As escolhas que a sessão fez por
delegação estão em [[D-2026-12-22-ESCOLHAS-DELEGADAS]]; o dono muda qualquer uma ao autorizar. Os nós de uma onda dividem
arquivos (`schema.prisma`, `factory.ts`, vendas, telas contábeis): dentro da onda, um BRIEF por vez, na ordem da tabela,
salvo onde está escrito "em paralelo" (`node scripts/paralelo.mjs plano <nós>` confirma na hora).

**Onda 1. Confiança**

| # | Item | O que espera |
|---|---|---|
| 1 | Lote de defeitos abaixo | nada |
| 2 | Estoque com valor: carga inicial, contagem e perda ([BRIEF](../accounting/BE-INCR-ESTOQUE-COM-VALOR-brief.md)) | ratificar o `ADR-INCR-INVENTORY-AJUSTE`; só a perda espera o contador |
| 3 | [[CADASTRO-PRODUTO]] ([BRIEF](../accounting/BE-INCR-CADASTRO-PRODUTO-brief.md)) | nada |
| 4 | [[BE-INCR-IMPORTACAO-PLANILHA]] ([BRIEF](../accounting/BE-INCR-IMPORTACAO-PLANILHA-brief.md)) | itens 2 e 3 |
| 5 | Cookie seguro, [[FIX-AUTH-CONTA]] #19 ([BRIEF](../accounting/BE-INCR-FIX-AUTH-CONTA-19-brief.md)); 5 a 7 correm em paralelo com 1 a 4 | nada |
| 6 | Segundo fator no login ([BRIEF](../accounting/BE-INCR-SEGUNDO-FATOR-LOGIN-brief.md)) | item 5; o PR-7 espera o UT-5 de [[USUARIOS-DO-TENANT]] |
| 7 | [[RECUPERAR-SENHA]] ([BRIEF](../accounting/BE-INCR-RECUPERAR-SENHA-brief.md)); a porta de e-mail (PR-0 a PR-2) pode sair antes. O link do funcionário é BRIEF próprio ([BRIEF](../accounting/BE-INCR-RECUPERAR-SENHA-FUNCIONARIO-brief.md)) | item 6; caixa de e-mail da Luminaris no Google, com SPF, DKIM e DMARC |

**Onda 2. Venda e recebível**

| # | Item | O que espera |
|---|---|---|
| 1 | [[E1-DEVOLUCAO]] de produto ([BRIEF](../accounting/BE-INCR-E1-DEVOLUCAO-PRODUTO-brief.md)) | lote da onda 1 |
| 2 | [[VENDA-PARCELADA]] ([BRIEF](../accounting/BE-INCR-VENDA-PARCELADA-brief.md)) | nada |
| 3 | Devolução e cancelamento de pacote ([BRIEF](../accounting/BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md)) | item 2 |
| 4 | [[COMISSAO-FUNCIONARIO]] ([BRIEF](../accounting/BE-INCR-COMISSAO-FUNCIONARIO-brief.md)) | item 2; levar à folha espera [[PES-4]] |
| 5 | [[PAGAMENTO-MISTO]], com sinal ([BRIEF](../accounting/BE-INCR-PAGAMENTO-MISTO-brief.md)) | item 2 |
| 6 | [[VENDA-MISTA]], produto e serviço juntos ([BRIEF](../accounting/BE-INCR-VENDA-MISTA-brief.md)) | item 5 |
| 7 | [[ESTORNO-PAGAMENTO]] ([BRIEF](../accounting/BE-INCR-ESTORNO-PAGAMENTO-brief.md)) | item 5 |
| 8 | [[VENDA-BALCAO]] ([BRIEF](../accounting/BE-INCR-VENDA-BALCAO-brief.md)) | itens 5 e 6 |
| 9 | [[DEVOLUCAO-POR-ITEM]] ([BRIEF](../accounting/BE-INCR-DEVOLUCAO-POR-ITEM-brief.md)) | itens 5, 6 e 8 |
| 10 | [[EMAIL-CONECTORES]], a caixa do salão ([BRIEF](../accounting/BE-INCR-EMAIL-CONECTORES-brief.md)); em paralelo | onda 1, item 7 (a porta); aplicativo OAuth de envio |
| 11 | [[TESOURARIA]] ([BRIEF](../accounting/BE-INCR-TESOURARIA-brief.md)); em paralelo com 6 a 9 | o PR-9 espera o UT-3 de [[USUARIOS-DO-TENANT]] |
| 12 | [[PACOTE-SESSOES]] ([BRIEF](../accounting/BE-INCR-PACOTE-SESSOES-brief.md)) | itens 2 e 3 |
| 13 | [[REGUA-COBRANCA]] ([BRIEF](../accounting/BE-INCR-REGUA-COBRANCA-brief.md)) e a parte de multa, juros e perda ([BRIEF](../accounting/BE-INCR-REGUA-MORA-PERDA-brief.md)) | itens 7 e 10; o passo de WhatsApp espera [[BOTADMIN-SYNC]]; o RM-PR-6 espera o contador |
| 14 | [[CONTRATOS-RECORRENTES]] ([BRIEF](../accounting/BE-INCR-CONTRATOS-RECORRENTES-brief.md)) e o cartão recorrente ([BRIEF](../accounting/BE-INCR-CONTRATOS-CARTAO-brief.md)) | itens 12 e 13; o cartão, um teste em conta de teste do Mercado Pago |
| 15 | [[GORJETA-TAXA-SERVICO]] ([BRIEF](../accounting/BE-INCR-GORJETA-brief.md)) | item 7; a parte de imposto espera o contador |

**Onda 3. Diferencial**

| # | Item | O que espera |
|---|---|---|
| 1 | [[CONC-ADQUIRENTE]] ([BRIEF](../accounting/BE-INCR-CONC-ADQUIRENTE-brief.md)) | onda 2, itens 5 e 11; a leitura do extrato espera arquivos reais de duas adquirentes |
| 2 | [[REPASSE-PARCEIRO]] ([BRIEF](../accounting/BE-INCR-REPASSE-PARCEIRO-brief.md)) | onda 2, item 2 |
| 3 | [[CONCILIACAO-QUATRO-VIAS]] ([BRIEF](../accounting/BE-INCR-CONCILIACAO-QUATRO-VIAS-brief.md)) | onda 4, item 1 |
| 4 | [[CONTINGENCIA-EMISSOR]] ([BRIEF](../accounting/BE-INCR-CONTINGENCIA-EMISSOR-brief.md)) | [[X10a]]; três PRs podem sair antes (ver a frase do BRIEF) |

**Onda 4. Gestão**

| # | Item | O que espera |
|---|---|---|
| 1 | [[FECHAMENTO-ASSISTIDO]]: checklist e trava ([BRIEF](../accounting/BE-INCR-FECHAMENTO-ASSISTIDO-brief.md)) | nada |
| 2 | [[FECHAMENTO-ASSISTIDO]]: conciliação de contas ([BRIEF](../accounting/BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS-brief.md)) e demonstrações, notas e ECD ([BRIEF](../accounting/BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD-brief.md)) | item 1; a ECD espera o PVA do [[H1]] |
| 3 | [[PROVISOES-AGENDADAS]] ([BRIEF](../accounting/BE-INCR-PROVISOES-AGENDADAS-brief.md)) | item 1 |
| 4 | [[EXPORT-RELATORIOS]] ([BRIEF](../accounting/BE-INCR-EXPORT-RELATORIOS-brief.md)); em paralelo | nada |
| 5 | [[ORCAMENTO]] ([BRIEF](../accounting/BE-INCR-ORCAMENTO-brief.md)) | nada |
| 6 | [[RATEIO-DIMENSOES]] ([BRIEF](../accounting/BE-INCR-RATEIO-DIMENSOES-brief.md)) e o rateio no título ([BRIEF](../accounting/BE-INCR-RATEIO-TITULO-APLICABILIDADE-brief.md)) | item 5 |
| 7 | [[INDICADORES-CUSTOM]] ([BRIEF](../accounting/BE-INCR-INDICADORES-CUSTOM-brief.md)) | nada; o PR-8 espera os itens 4 e 9 |
| 8 | [[RB-CONTABIL]] ([BRIEF](../accounting/BE-INCR-RB-CONTABIL-brief.md)) | itens 5 e 7 |
| 9 | [[ALERTAS-ASSINATURAS]] ([BRIEF](../accounting/BE-INCR-ALERTAS-ASSINATURAS-brief.md)) | onda 2, item 10; item 4; o alerta por indicador espera o item 7 |
| 10 | [[ALCADA-PAGAMENTO]] ([BRIEF](../accounting/BE-INCR-ALCADA-PAGAMENTO-brief.md)) | onda 2, item 11; [[USUARIOS-DO-TENANT]] |

**Frases de autorização.** Uma por onda, ou o nome do BRIEF sozinho (a frase exata de cada um está no fim do BRIEF):

- Onda 1: *"Ratifico o ADR-INCR-INVENTORY-AJUSTE e executa a onda 1 da FILA-ORDEM, na ordem da tabela, sem merge"*.
- Ondas 2, 3 e 4: *"Executa a onda <n> da FILA-ORDEM, na ordem da tabela, sem merge"*.

O `executa` de uma onda não solta o que a coluna "O que espera" segura.

**Sprints (conta da sessão, 22/12/2026, a pedido do dono).** Sprint = 1 semana. São 298 PRs: 11 do lote de defeitos e 287 dos
BRIEFs. **276 terminam em 16 sprints; 22 esperam gente de fora** (tabela seguinte) e cabem em mais 2 quando a trava cair.

- **Ritmo usado:** 18 PRs por semana. É a mediana dos merges de 300 a 1.500 linhas, fora os de documento, nas quatro
  semanas de 23/11 a 20/12: 19, 8, 18 e 55. Pela média (25) seriam 12 a 14 sprints; com 15 por semana, 19.
- **O que limita é o ritmo de merge, não a dependência:** a fila mais longa tem 30 PRs (parcelada → misto → estorno →
  gorjeta).
- **A conta supõe** 3 frentes por dia, 6 dias por semana, e o ritmo inteiro para as ondas. Folha, usuários e defeitos
  novos saem do mesmo ritmo: com metade dele, o prazo dobra. BRIEF sem coluna de dependência entrou como fila de um PR
  por vez.

| Sprint | Termina |
|---|---|
| 1 | nada inteiro: andam o lote de defeitos, o estoque com valor, a senha e o segundo fator |
| 2 | lote de defeitos; estoque com valor; recuperar senha |
| 3 | cookie seguro (os 2 últimos PRs esperam 30 dias em produção); segundo fator; planilha |
| 4 | cadastro de produto; devolução de produto; venda parcelada. **Fim da onda 1** |
| 5 | devolução de pacote; pagamento misto; e-mail do salão |
| 6 | pacote por sessões; régua de cobrança; venda mista |
| 7 | estorno de pagamento; venda de balcão |
| 8 | contratos recorrentes; tesouraria |
| 9 | comissão; devolução por item; gorjeta |
| 10 | multa e juros; repasse ao parceiro; adquirente, a parte que não lê extrato. **Fim da onda 2** |
| 11 | quatro vias; contingência, a parte livre; checklist do fechamento. **Fim da onda 3** |
| 12 | orçamento; exportação |
| 13 | provisões; rateio |
| 14 | indicadores; alertas |
| 15 | relatórios do dono (RB-CONTABIL); alçada; demonstrações |
| 16 | conciliação de contas; rateio no título. **Fim da onda 4** |

| Espera | PRs | O que falta |
|---|---|---|
| Extrato real de duas adquirentes | 5 | arquivos sem dado de cartão (o último também espera os usuários) |
| Telas de funcionários ([[USUARIOS-DO-TENANT]], UT-2.2, UT-3 e UT-5) | 4 | código com `executa` dado, em outra frente |
| Emissão da nota ligada ([[X10a]], [[X10i]]) | 4 | `executa` da emissão nativa; parecer de advogado na NFS-e |
| Cartão recorrente | 3 | roteiro na conta de teste do Mercado Pago |
| Perda de estoque e perda de título | 3 | resposta do contador |
| Fim do login antigo (cookie) | 2 | 30 dias em produção |
| WhatsApp da régua ([[BOTADMIN-SYNC]]) | 1 | `executa` e a porta no BotAdmin |

Fora dessa conta, a caixa de e-mail no Google e o roteiro de vídeo e documento têm de existir até a sprint 2.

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
  título a receber. O pacote por sessões (`6cf6`) usa as duas.
- **Produto e vendas** (`8430`, `b254`, `8b6d`): cadastro de produto, venda de balcão e comissão viraram BRIEF e estão nas
  ondas 1 e 2.

Fora das ondas, das propostas de 20 e 22/10
([`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20`](PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md)): `IA-ANALYTICS`,
`TABELA-TRIBUTARIA-PRODUTO` e `MANIFESTACAO-DFE`, que não somam ponto na régua. Estoque com valor e segundo fator ainda não
são nó: cada um vira nó quando o ADR ou o `executa` dele sair.
