---
id: "D-2026-11-26-PAIS-NA-BORDA-F3-FORKS"
tipo: "decisao"
dominio: "plataforma"
titulo: "Fatia F3 do país na borda: forks F-F3-1..5 ratificados, todos (a), e executa do BRIEF (dono, questionário, 26/11)"
estado: "decided"
autorizacao: "dono, chat, 2026-11-26. Na sessão-mãe, questionário: P1 \"F3 antes (Recomendado)\" e P2 \"Ratificar e executar (Recomendado)\" (executa do BRIEF da F3 inteiro, sem merge na main). Nesta sessão, dois questionários (AskUserQuestion) com F-F3-1..5"
atualizado: "2026-12-13"
---
# D-2026-11-26: fatia F3 do país na borda, forks ratificados e executa

**Estado:** `decided`. **BRIEF:** [`BE-INCR-PAIS-NA-BORDA-F3-brief.md`](../../accounting/BE-INCR-PAIS-NA-BORDA-F3-brief.md).
**Nó:** [[PAIS-NA-BORDA]], fatia F3.

## Autorização (citação literal, chat de 26/11/2026, questionário da sessão-mãe)

- **Pergunta 1:** *"A sessão da ponte folha → razão travou no PR-P0/P1. O F-PBA-7 (ratificado (a) em 24/11) manda a fatia F3
  do país-na-borda (registro de formato de LegalParameter por domínio e país) entrar antes. Só que a F3 tem os forks
  F-F3-1..5 pendentes, não tem executa e não tem código. Qual caminho?"* Resposta: **"F3 antes (Recomendado)"**.
- **Pergunta 2:** *"Se for F3 antes: autoriza uma sessão nova que primeiro ratifica com você os forks F-F3-1..5 por
  questionário e, depois, executa o BRIEF da F3 inteiro, sem merge na main?"* Resposta: **"Ratificar e executar
  (Recomendado)"**.

O `executa` cobre o BRIEF inteiro (PR-F3-0 e PR-F3-1), pela `D-2026-10-28-FLUXO-AUTONOMO`, **sem merge na `main`**. Fork
novo que aparecer na execução vira pergunta.

## Forks (respostas do dono, 26/11, dois questionários com contexto; a recomendada vinha primeiro)

| Fork | Resposta do dono (rótulo) | Decisão | Contra a recomendação? |
|---|---|---|---|
| F-F3-1 onde moram os nomes das tabelas | "(a) Registro é o catálogo (Recomendado)" | (a) DTO com `string` + regex, 400 `PARAMETRO_LEGAL_TABELA_DESCONHECIDA`, `GET /api/legal-parameters/tabelas`, tipo de nome por domínio; PR-F3-1 próprio | não |
| F-F3-2 dono das 5 tabelas compartilhadas | "(a) Contabilidade nas 5 (Recomendado)" | (a) a contabilidade declara o formato de `SALARIO_MINIMO`, `IRRF_PF_MENSAL`, `ENCARGO_FOLHA`, `FERIADO_NACIONAL` e `FERIADO_LOCAL`; leitura segue livre; rever na F7 | não |
| F-F3-3 guarda mecânica da plataforma | "(a) LP1 + L6 no check:arch (Recomendado)" | (a) regra `LP1` com as 3 arestas da F2 num `pathNot` que só encolhe (PR-F3-1) e a `L6` cobrindo `paises/<cc>/legalParameters/` (PR-F3-0); prova por plantio | não |
| F-F3-4 primeira pasta `paises/` antes da guarda | "(a) F3 carrega o item 0 (Recomendado)" | (a) o PR-F3-0 traz o item 0 do ADR §3 inteiro (`P1`, `P2`, G1–G5, prova por plantio 1–5); o PR-0 do montador o recebe pronto | não |
| F-F3-5 datas da checagem entre tabelas | "(a) Toda a vigência (Recomendado)" | (a) cada versão em vigor de `requires` que cruza `[vigenteDesde, vigenteAte]` passa, e existe uma em `vigenteDesde` | não |

**Fato novo apresentado no F-F3-4:** em 26/11 o worktree `claude/montador-pr0` (`.t3/worktrees/…/t3-811f8589…`) não tinha
commit nem PR, mas tinha desde 25/11 às 17:03 um rascunho **não commitado** do item 0 (4 arquivos, +142 linhas), sem
sessão viva listada. A F3 escreve o item 0 a partir do ADR §3 e usa o rascunho só como insumo conferido. O rascunho
redundante vai à caixa.

## Consequências

- O ADR §3 passa a valer com o item 0 no PR-F3-0. A regra *"o item 0 do primeiro PR de código … que receber `executa`"*
  passa a incluir a F3, e o BRIEF do montador recebe o item 0 pronto.
- **Correção de premissa (lida depois do questionário, 26/11):** a pergunta do F-F3-4 dizia que a F3 cria a *primeira*
  pasta `paises/`. Não cria: `features/accounting/paises/br/` existe desde o #1356 (24/11, regra `C1`), com 4 adaptadores
  e **sem** a `P1`. A escolha (a) não muda; o argumento fica mais forte, porque hoje já existe borda sem guarda. O dono foi
  avisado no questionário seguinte.
- O write-set do ciclo PR-0 e da ponte PR-P0 segue a coluna **(a)** do BRIEF da F3 §9: nenhum dos dois edita
  `legalParameter.ts` nem o snapshot de DTO por tabela nova; os formatos entram nos `index.ts` da borda.
- A ponte (`dp-ponte-razao`) não implementa o item 0. Ela é avisada com o número do PR e a branch quando o PR-F3-0
  estiver com CI verde.

## Forks novos da execução (26/11) — RATIFICADOS (a) depois de implementados

A execução achou três decisões que o BRIEF não cobria: o código mudou entre 24/11 e 26/11, ou o esboço se contradizia. A
sessão abriu um questionário com elas. O dono **recusou o questionário** e respondeu no chat *"Segue"*. A sessão seguiu a
recomendação estrutural de cada uma e a declara no corpo do PR, **para o dono confirmar ou trocar antes do merge**. Nenhuma
das três é ratificação.

**Ratificação (dono, chat, 26/11/2026):** depois do PR-F3-0 aberto, o dono respondeu à pergunta *"Confirma os forks F-F3-6,
F-F3-7 e F-F3-8 como foram seguidos (todos (a))?"* com **"Confirmo os três (a)"**. Valem os três como (a). A lacuna
L-20261126-201331-eda0 passou para `em-pr` (#1428). O histórico abaixo fica como registro.

| Fork | Fato lido | Seguido | Alternativa |
|---|---|---|---|
| F-F3-6 fim obrigatório | `erroDeFimObrigatorio` (lacuna 03e4, 25/11) mora no `formatoLinha.ts`, que o item 11 apaga, e nomeia `PIS_COFINS` e `ISS_LIMITE/ALIQUOTA_MAX_BP` na plataforma; roda só na linha que entra (propose/publish) | (a) gancho `endRequired(l)` na registração, declarado pela contabilidade BR; a plataforma compõe a mesma mensagem e só o chama no propose/publish | (b) a função fica na plataforma, com os dois nomes |
| F-F3-7 texto do fallback | o envelope único do §4.1 e o "texto de hoje" do item 4 não batem para `TAX_ASSESSMENT/ARREDONDAMENTO` (`… valorTexto (bp ou centavos).`) e `PIS_COFINS` (`PIS_COFINS: chave PIS\|COFINS e …`); nenhum teste nem o front comparam esses textos (grep de 26/11) | (a) envelope único para as 50 tabelas; muda só o texto do 400 dessas linhas | (b) campos de mensagem própria na registração |
| F-F3-8 quem garante o F-F3-5 (a) | o `ctx` do esboço só tem `rowsInForce(table)`, sem data | (a) a plataforma pergunta à regra em cada data de corte de `[vigenteDesde, vigenteAte]` e entrega as linhas que vigoram nela; provado com registro de brinquedo | (b) cada `checkAgainst` recorta a vigência sozinho |

### F-F3-9 (PR-F3-1, #1433) — RATIFICADO (a)

**Ratificação (dono, chat, 26/11/2026, questionário da sessão F3):** resposta **"(a) 'misto' (Recomendado)"**.

| Fork | Fato lido | Decisão | Alternativa recusada |
|---|---|---|---|
| F-F3-9 `tipoValor` das tabelas de valor misto no `GET /api/legal-parameters/tabelas` | O item 13 manda o `tipoValor` seguir o formulário do front (`'int' \| 'texto' \| 'json'`, `my-app/features/accounting/lib/legalParameters.ts:44`). Cinco registrações têm `value` função: `TAX_ASSESSMENT`, `IRRF_DISTRIBUICAO`, `IBS_CBS`, `IRRF_PF_MENSAL` e `FOLHA_REGRA` (lido de `registry.tables()`, 26/11) | (a) `'misto'`: o registro devolve `'mixed'`, mapeado como `text` → `texto`; nenhum campo novo no contrato da registração; o front escolhe o tipo por linha | (b) a lista dos tipos possíveis (ex. `['int','texto']`) |

**Outras divergências do BRIEF, mecânicas (não são fork):** são 50 tabelas, não 46 (`MARCO_LEGAL`, `CST_IBS_CBS`,
`CCLASSTRIB_IBS_CBS` e `CCREDPRES_IBS_CBS` entraram em 24/11 e são da contabilidade, que é a única que as lê). O
`formatoLinha.ts` importava 9 modelos, não 7. O baseline do `check:arch` é 11, não 27. A emenda do ADR-ARCH-BOUNDARIES é a
§1.3, porque a §1.2 já é a `C1`.

## Forks da revisão de 13/12 — RATIFICADOS (dono, 13/12/2026)

**Ratificação:** dono, questionário da sessão que coordena (`local_0a364302`), 13/12/2026, repassada à sessão de
planejamento que revisou os BRIEFs. Três escolhas foram **contra a recomendação** e estão marcadas com ⚠. A sessão que
coordena escreveu "quatro escolhas", mas a lista dela traz três marcas. Isto **não é `executa`**.

**Numeração.** O questionário chamou os forks da F3 de F-F3-9..13. Aqui eles são F-F3-10..14, porque o F-F3-9 acima (o
`tipoValor` misto, #1433) já existia. O 9 do questionário é o 10 daqui, e assim por diante.

### F3 ([`BE-INCR-PAIS-NA-BORDA-F3-brief.md`](../../accounting/BE-INCR-PAIS-NA-BORDA-F3-brief.md) §R7)

| Fork | Decisão |
|---|---|
| F-F3-10 revogar linha com dependente (`a381`) | **(a)** recusa com 409 `PARAMETRO_LEGAL_COM_DEPENDENTE` na tx (PR-F3-2) |
| F-F3-11 destino de `675c` e `b25f` | **(a)** separa por natureza: a data fica na F3 (PR-F3-3, `MARCO_LEGAL`), e a forma vai ao `LEGAL-REGRAS` no ramo (b) do F-ML-0 |
| ⚠ F-F3-12 pouso na `main` | **(b)** um PR só, integração → `main` (~80 arquivos, PR-F3-P), fora do robô de merge, com merge do dono e revisor obrigatório, e com a explicação de "passou, divida ou explique" no BRIEF §R2. Recomendação era (a), 7 PRs |
| F-F3-13 ordem na tx do gate | **(a)** escreve o status, relê pelo `tx` e checa, tudo na mesma tx |
| F-F3-14 data de leiaute (NT) | **(a)** `IBSCBS_EXIGIDO_DESDE` e `RTC_SIMPLES_DESDE` vão para `MARCO_LEGAL` com `fonte` = a NT |

### F1 ([`BE-INCR-PAIS-NA-BORDA-F1-brief.md`](../../accounting/BE-INCR-PAIS-NA-BORDA-F1-brief.md) §R5)

| Fork | Decisão |
|---|---|
| F-PBF1-1 | **(a)** `monthBounds` no centro, em `models/dates.ts` |
| F-PBF1-2 | **(a)** os dois leitores do imobilizado movem para `paises/br/services/` |
| F-PBF1-3 | **(a)** emenda datada do `LEGADO_BR` com as 7 entradas, que saem na F5. Este é o sinal do dono para a emenda |
| F-PBF1-4 | **(a)** porta `TaxBookAccountLookup` + adaptador `LalurParteBAccountLookup` |
| F-PBF1-8 | **(a)** `ecf-l12-linhas.json` vai para `paises/br/fixtures/`, junto com o `OUT_PATH` e o teste |
| F-PBF1-5, 6, 7, 9 e 10 | retirados por falta de objeto (confirmado) |
| ⚠ F-PBF1-11 | **(b)** dividir o PR-B por camada, com reexportação temporária; cada reexportação entra no `LEGADO_BR` e sai no PR seguinte. Recomendação era (a), um PR explicado |
| ⚠ F-PBF1-12 | **(b)** a F1 aplica a regra da ECD no kit num PR-A′ e fecha a `a8c7`. Recomendação era (a), deixar fora da F1 |

**O que a ratificação abriu, e a segunda ratificação do mesmo dia.** Ela abriu dois forks novos da F1, e o dono os
ratificou ainda em 13/12, no mesmo questionário, os dois na recomendação:

| Fork | Decisão |
|---|---|
| F-PBF1-13 kits publicados v3–v5 diante da regra da ECD | **(a)** a regra vale só para as versões do plano atual. As versões em `KITS_PUBLICADOS_PRE_L8` continuam criando as contas como hoje, e `kitV3ConteudoFiscal` e `kitV5Emenda33` ficam como estão. O A′3 fica com até 9 arquivos |
| F-PBF1-14 prazo da F1 | **(a)** 18/12/2026 para os PRs A′1 a A′3; 15/01/2027 para os PRs-B (B1..B4b) |

Com isso, **nenhum fork da F1 nem da F3 fica aberto**. Falta só o `executa` das duas revisões, que é do dono.
