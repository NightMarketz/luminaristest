---
name: sessao-planejamento
description: Sessão de PLANEJAMENTO — produz o BRIEF (checklist numerado + contratos esboçados + forks pendentes) que a sessão de feature exige. Nunca escreve código, nunca ratifica fork. Use quando um item autorizado ainda não tem spec. Triggers "planeja o incremento X", "escreve o brief", "sessão de planejamento", "abre a spec de", "preciso do BRIEF antes de implementar".
argument-hint: "[item a planejar + onde está a autorização do dono]"
allowed-tools: Read, Grep, Glob, Write, Bash
metadata:
  governance-skill-id: "SKL-SESS-PLAN"
  governance-version: "1.0.0"
  governance-status: "validated"
  governance-owner: "engineering"
---

# Sessão de planejamento — a única da cadeia que produz decisão, não código

As travas desta sessão são sobre **autoridade**, não sobre diff. Ela existe para transformar um item
autorizado num BRIEF que a `sessao-feature` consegue executar sem inventar nada.

## Roteamento — quando NÃO é esta sessão

| Situação | Sessão correta |
|---|---|
| Já existe spec/BRIEF com comportamentos listados | `sessao-feature` — exceto BRIEF dentro do alcance do [DoR](../../../docs/operating-manual/DOR-TEMPLATE.md) sem a seção: complete a seção nele, nesta sessão |
| A lacuna está no GAP-MAP e falta o teste que falha | `sessao-instrumentacao` |
| Existe teste-guarda vermelho reproduzindo a lacuna | `sessao-correcao` |
| **Não há autorização citável do dono** | **Nenhuma — recuse o preenchimento** (ORCH-006) |
| Gate humano (PVA, sign-off de browser, deploy) ou dado externo (XML de NF-e, arquivo RFB) | **Nenhuma** — é runbook humano; agente não substitui oráculo |
| Rebase/merge de branch pronta (ex.: `claude/nfe-fase-a`) | `sessao-integracao` |
| O item só existe em `docs/plano/destino/` (PROPOSTO), sem nota em `docs/plano/nos/` | **Nenhuma** — vira nó só depois de PRE-ADR ratificado (`docs/plano/README.md`) |

## Onde achar os campos do formulário

Leia o plano pelo protocolo do vault (`docs/plano/README.md`): `_INDEX.md` → a nota do nó → só o
trilho/rejeitada que ela linka. `docs/plano/` é o único plano (o SDD foi removido: `docs/plano/REMOVIDOS-2026-12-02.md`);
citação antiga "master map §N"/"SDD §N" resolve em `docs/plano/_ANCORAS.md`. Não crie plano fora de `docs/plano/`.

- **Item a planejar:** a nota do nó (`docs/plano/nos/<ID>.md`) — é o "documento e linha" do formulário.
- **Autorização:** campo `autorizacao` do frontmatter da nota (fila ratificada; ex-master map §5.1) ou `docs/adr/`.
  **`autorizacao` vazio/`null` = não roteia** → recuse o preenchimento (ORCH-006). O texto do campo diz o
  escopo: "só ADR" autoriza o ADR, não o BRIEF — é a divergência "cobre mais ou menos" do passo 1.
  Re-fetch `origin/main` antes de citar — a fila muda, e já houve near-miss de planejar sobre `main` stale.
- **Insumos:** a seção "Docs" da nota (ADR, BRIEFs irmãos em `docs/accounting/`) e o código que o item toca.
- **Nós vizinhos:** `depende_de` e "Desbloqueia" da nota dão os vizinhos de plano; para os de código, use o
  codebase-memory para localizar (`cbm_compact.py busca|impacto|afetados`) e **confirme lendo o arquivo** — CBM-001:
  nenhuma conclusão comportamental se sustenta só no grafo.
- **Ambiguidade já registrada:** se o nó aparece em `docs/plano/DUVIDAS-INVENTARIO.md` ou numa divergência
  §18.4 de `docs/plano/destino/18-caminho.md`, o ponto é do dono → entra no BRIEF como fork PENDENTE,
  nunca resolvido.

---

## O formulário — preencher ANTES de executar

> Pré-requisito: este prompt só é preenchível para item que já tem
> autorização citável do dono (ADR, ratificação na nota do nó em `docs/plano/`, decisão
> datada). Frente nova NUNCA nasce de iniciativa do agente — nasce de
> ADR + sinal humano (ORCH-006). Sem autorização citável, a resposta
> correta é recusar o preenchimento, não planejar "provisoriamente".

### Contexto fixo (não rediscutir)
> Regra de preenchimento: todo campo abaixo deve conter conteúdo real do
> repositório. Campo que não se aplica deve ser APAGADO antes de abrir a
> sessão — placeholder ou exemplo deixado no formulário conta como
> decisão não coberta e dispara pausa imediata (regra 4).

- Item a planejar: [nome + referência ao plano/onda — documento e linha]
- Autorização: [citação exata da decisão do dono que abriu esta frente —
  documento, seção, data]
- Insumos existentes: [specs parciais, ADRs, código já implementado que
  o plano deve respeitar como fato consumado — listar artefatos, não
  descrever de memória]
- Nós vizinhos no grafo: [o que este item consome e o que o consome —
  com referência aos contratos existentes desses nós, se houver]

### Definição de pronto (única)
Um documento BRIEF contendo: (1) checklist numerado de comportamentos
implementáveis, cada um testável individualmente; (2) seção `## Critérios de aceite (DoR)` com no mínimo 3 critérios verificáveis, em `Dado / Quando / Então` ou checklist binário conforme o comportamento (incluindo ao menos 1 caso de erro ou borda e a camada de verificação correspondente, conforme [DOR-TEMPLATE.md](../../../docs/operating-manual/DOR-TEMPLATE.md)); (3) contratos de
entrada e saída em forma materializável (schema esboçado, não prosa);
(4) lista de forks — toda decisão com mais de um caminho razoável —
cada um com os caminhos descritos, uma recomendação com justificativa,
e status RATIFICAÇÃO PENDENTE. Nenhum fork se auto-ratifica: o BRIEF
está pronto quando os forks estão LISTADOS, não quando estão decididos.
Fork de produto passa antes pela skill `consulta-odoo`, que pode devolvê-lo já respondido por decisão do dono.
Decisão é do dono, fora desta sessão.

### Resumo para o dono (abre todo BRIEF novo)
BRIEF **novo** abre com um resumo de uma tela, escrito para o dono, antes de qualquer seção técnica. O BRIEF técnico
segue inteiro embaixo, sem cortes. BRIEF que já existe não muda. É só texto: nenhum gate o confere
(`scripts/dor-gate.mjs` não muda). Este é o único lugar onde o formato está escrito; `.claude/agents/planejador.md` e o
[DOR-TEMPLATE.md](../../../docs/operating-manual/DOR-TEMPLATE.md) apontam para cá.

```
RESUMO PARA O DONO
O QUE MUDA:     uma frase, sem termo técnico
POR QUÊ:        até 4 motivos
VALE PARA:      o que entra e o que fica de fora
COMO FICA:      desenho do fluxo, antes e depois
CUSTO E RISCO:  quantos PRs, quantas revisões, o que pode dar errado
VOCÊ DECIDE:    cada pergunta com a recomendação
```

Termo técnico que não dá para evitar leva uma explicação de poucas palavras. "VOCÊ DECIDE" repete, em uma linha cada, os
forks listados no BRIEF com a recomendação de cada um; não ratifica nenhum. Sem fork, a linha diz `nenhuma decisão`.

### Regras de escopo — invioláveis
1. Esta sessão NÃO escreve código de aplicação, NÃO cria branch, NÃO
   edita spec existente de outro item. Saída é um documento novo, nada
   mais. Única exceção: completar a seção `Critérios de aceite (DoR)` no BRIEF do próprio item
   (tabela de roteamento acima).
2. Escopo de descoberta: planejar item já autorizado é permitido; abrir
   rodada de descoberta não. Se o planejamento revelar que falta informação que
   exigiria varrer o repo além dos insumos listados, registre como
   "Insumo ausente" no BRIEF e pause esse trecho — não saia varrendo.
3. Regra de domínio: comportamento que dependa de regra contábil,
   fiscal ou legal só entra no checklist com artefato de origem citado.
   Sem artefato, entra na seção "Pendente de validação externa" do
   BRIEF — nunca no checklist como se fosse decidido.
4. Fork de produto, lei, arquitetura ou irreversível não coberto por este
   documento deve ser registrado e a execução pausada nesse ponto; escolha
   de rotina você faz e declara em "Escolhas tomadas". Em planejamento, a forma correta
   de pausar é registrar o fork com recomendação — não escolher.
5. Não dimensione além do item autorizado: se durante o planejamento
   aparecer frente adjacente que "valeria a pena", registre em "Achados
   fora de escopo" e não planeje. Frente nova exige nova autorização
   (ORCH-006).

### Sequência obrigatória
1. Cite a autorização e confirme que ela cobre exatamente o item a
   planejar. Se cobrir mais ou menos que o item, PARE e reporte a
   divergência.
2. Leia os insumos listados. Produza o esqueleto do BRIEF: lista de
   comportamentos candidatos, ainda sem detalhe.
3. Para cada comportamento: detalhe, contrato tocado, e classificação —
   direto (sem fork) ou fork (caminhos + recomendação + PENDENTE; se for de
   produto, rode antes a skill `consulta-odoo`).
4. Esboce os contratos de entrada/saída em forma de schema. Para cada
   comando, rota ou função do contrato, responda as **bordas**:
   - dado antigo: como lê registro gravado antes da mudança (campo
     ausente, marca da versão anterior);
   - repetição: a mesma chamada, pelo mesmo autor, duas vezes;
   - concorrência: dois autores ao mesmo tempo, e quem vence quando há
     resto de execução anterior;
   - uso errado: argumento faltando, id que não existe, e o código de
     cada um;
   - quem pode: que identidade cada comando exige;
   - contagem: o que conta para cada limite e quando a conta recomeça;
   - limite que recusa × limite só impresso;
   - efeito ao lado: quem escreve cada arquivo ou item que o
     comportamento gera;
   - formato gravado: nome de arquivo e campos que outra rotina lê.

   Borda sem resposta entra como fork PENDENTE. Não fica em branco.
5. BRIEF final, aberto pelo **Resumo para o dono** (seção acima), com as seções: checklist numerado, `## Critérios de aceite (DoR)` (`Dado / Quando / Então` ou checklist binário, seguindo [DOR-TEMPLATE.md](../../../docs/operating-manual/DOR-TEMPLATE.md)), contratos **com as
   bordas**, **fases**, forks pendentes de ratificação, pendências de
   validação externa, insumos ausentes, achados fora de escopo,
   **dependências de merge** (mesmo vazias).
   - **Fases:** quais itens se testam juntos e em que PR, e o que a
     revisão deve conseguir provar em cada uma
     (`.claude/agents/planejador.md`). Cada fase diz onde a sessão que a implementa fecha com handoff
     (`CLAUDE.md` §Higiene de contexto).
   - **Dependências de merge:** uma linha por dependência,
     `<arquivo ou PR> · antes | junto | logo depois · o que quebra se a
     ordem inverter`. A sessão de feature repete a linha no corpo do PR
     (`Depende de:`).

---

## Notas de operação neste repo (aditivas — não alteram as regras acima)

**Ficha do PR** (dono, 11/12/2026). O BRIEF entrega, por PR, a ficha pronta para colar (os 8 campos de
`.github/pull_request_template.md`), e o PR só de docs do próprio BRIEF também leva a dele. O robô de
merge recusa PR sem a ficha completa. A tarefa só está concluída quando o PR foi mergeado.

**Achado fora de escopo vai à caixa do maestro, não morre no relatório** — OPS-007 (dono, chat, 2026-11-11). A regra de não corrigir o que está fora do escopo
continua; muda o destino do achado:
- O que é da sua tarefa você resolve antes de fechar: caso que a spec pede, teste que o seu diff exige, erro que o seu
  código introduziu. Isso não é "fora de escopo".
- Cada linha de "Achados fora de escopo" / "Lacunas de spec" vira uma entrada na caixa, antes do relatório:
  `node scripts/lacunas.mjs add --local <arquivo:linha> --classe <defeito|debito|spec|feature|fork|gate>
  --dominio <fiscal|contabil|dados|operacao|produto|engenharia> --gravidade <G1..G5> --exposicao <E1..E4>
  --deteccao <silencioso|ruidoso> --certeza <verificado|inferido|assumido> [--gatilho regressao,norma,vazamento,persistido]
  --o-que "…"
  --evidencia "…" [--como-provar "…"] [--no <NÓ>] [--pr <n>] [--pai <id>]` (`--pai` = o id da lacuna que originou esta
  sessão, se veio de uma; em spec, feature, fork ou gate, `--impacto` no lugar de `--gravidade`; com G5, nit/estilo, basta
  o domínio). Com `--pai`, entra toda filha: a de fora da meta o `add` registra e ela cai na caixa de expansão
  (`list --expansao`). O id entra na linha do relatório e no corpo do PR.
- 1ª linha do relatório final: `LACUNAS NA CAIXA: <n> (<ids>)` ou `LACUNAS NA CAIXA: 0`; `<n>` não conta G5 (nit e estilo),
  que vai ao lado como `· G5: <m>` (eixos e escala: `.claude/skills/_OPERATING-GATES.md`, OPS-007 item 2).
- **Não envie a lacuna por `SendMessage` ao maestro**: turno aberto por mensagem de sessão não abre sessão, e a cadeia
  para. O maestro lê a caixa quando volta.

- **Saída padrão:** `docs/accounting/<NOME-DO-INCREMENTO>-brief.md`, espelhando os BRIEFs existentes
  (use como exemplar um BRIEF recente ligado por nó em `docs/plano/nos/` — com a seção de forks e a ratificação).
- **Escopo do BRIEF = backend por padrão.** A casa separa `BE-INCR-*` de `FE-INCR-*` em incrementos
  distintos; empacotar os dois colide com a regra 3 (o FE é nó vizinho).
- **Gates que o diff aciona** e por isso pertencem ao checklist, não à improvisação do implementador:
  snapshot de shape dos DTOs Zod, paridade i18n pt/en, allowlist do `auditCanonical.ts` (todo eventType
  novo entra na mesma mudança) e o guard de path-count do openapi.
- **Write-set do nó (dono, chat, 2026-10-16: "write_set nas notas").** O BRIEF fecha com a seção
  **Write-set**: os arquivos que cada PR vai editar ou criar (globs) e, à parte, os choke points da PAR-001
  de que precisa (`factory.ts`, `docs.paths.ts`, `schema.prisma`…). A sessão grava os dois no frontmatter da
  nota do nó — `write_set` e `registros`, e **só esses campos** (`estado` continua com o fold). Rascunho:
  `node scripts/paralelo.mjs sugerir <NÓ>` lê os caminhos citados no BRIEF; confira e acrescente os arquivos
  novos. Sem isso o nó entra serial em todo lote (`.claude/skills/_PARALLELIZATION-CONTRACT.md` PAR-002/005).
- **Padrão de camada é requisito, não over-engineering:** a cadeia `Route → Controller → Service →
  Repository → Prisma` (+ Policy), Factory, DTO Zod `.strict()` e soft-delete entram no checklist mesmo
  quando o item parece pequeno (Contrato §2/§3).

## Pendências de ratificação do próprio template

Registradas, **não aplicadas** — o texto acima segue valendo como está até o dono decidir:

1. **Regra 2 × leitura de código.** Ela manda pausar ao precisar olhar além dos insumos listados. O BRIEF
   da NF-e registra que foi exatamente a leitura do código além do ADR que expôs os dois furos de design
   (F-NFE7 nota multi-item, F-NFE8 `saleId` ausente) que teriam travado a implementação no primeiro XML
   real. Proposta: estreitar para *"descoberta de lacuna fora do item"*, deixando explícito que ler o
   código tocado é insumo, não varredura.
2. **Regra 1 órfã o BRIEF.** "Saída é um documento novo, nada mais" impede registrar o BRIEF na nota do
   nó (`docs/plano/nos/<ID>.md`, seção "Docs") — o artefato nasce sem quem aponte para ele. Proposta:
   permitir essa linha na nota (sem tocar `estado`), ou aceitar um fold posterior (`docs/plano/README.md` §Fold).
3. **"Decisão é do dono, fora desta sessão"** é mais estrito que a prática registrada: os forks da NF-e e
   do INCR-DIM foram ratificados **dentro** da sessão, fork-a-fork, com o dono respondendo na hora.
