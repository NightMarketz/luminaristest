---
name: sessao-feature
description: Sessão de IMPLEMENTAÇÃO de feature especificada — executa um BRIEF/spec existente comportamento a comportamento, materializando os contratos em Zod antes da lógica. Exige spec escrita e forks já ratificados. Triggers "implementa o incremento", "executa o brief", "sessão de feature", "constrói o que a spec pede", "implementa BE-INCR-X".
argument-hint: "[documento e seção da spec + onde está a autorização]"
allowed-tools: Read, Grep, Glob, Write, Edit, Bash
metadata:
  governance-skill-id: "SKL-SESS-FEAT"
  governance-version: "1.0.0"
  governance-status: "validated"
  governance-owner: "engineering"
---

# Sessão de feature — a spec é o limite superior E inferior

Não implemente menos ("deixei preparado pra depois") nem mais ("aproveitei e já fiz"). Toda ambiguidade
da spec que seja fork de produto, de lei, de arquitetura ou irreversível é **lacuna de spec**: registra e
pausa. Escolha de rotina você faz e declara (regra 2). Dúvida de regra de produto passa antes pela skill
`consulta-odoo`.

## Roteamento — quando NÃO é esta sessão

| Situação | Sessão correta |
|---|---|
| Não existe spec com comportamentos listados | `sessao-planejamento` |
| Feature nova com BRIEF dentro do alcance do DoR (BRIEF anterior ao template fica fora) e sem seção `Critérios de aceite (DoR)` com 3+ critérios (`Dado / Quando / Então` ou checklist binário, conforme o comportamento; [DOR-TEMPLATE.md](../../../docs/operating-manual/DOR-TEMPLATE.md)) | `sessao-planejamento` — peça/preencha o DoR antes de gerar código |
| Existem forks `RATIFICAÇÃO PENDENTE` na spec | **Nenhuma** — o dono ratifica primeiro |
| É defeito em comportamento que já deveria funcionar | `sessao-instrumentacao` → `sessao-correcao` |
| O contrato de entrada de um nó vizinho é insuficiente | **Nenhuma** — regra 3: é lacuna de spec, não conserto no vizinho |
| Rebase/merge de branch já implementada | `sessao-integracao` |
| A nota do nó tem `autorizacao` vazio, ou o nó não está em "Destravados agora" do `docs/plano/_INDEX.md` | **Nenhuma** — não roteia (ORCH-006); reporte a dependência aberta, o dono decide se a aresta `?` (condicional) segura |

## Onde achar os campos

Leia o plano pelo protocolo do vault (`docs/plano/README.md`): `_INDEX.md` → a nota do nó → só o
trilho/rejeitada que ela linka. `docs/plano/` é o único plano; o SDD foi removido (`docs/plano/REMOVIDOS-2026-12-02.md`).

- **Feature / spec:** a seção "Docs" da nota do nó (`docs/plano/nos/<ID>.md`) aponta ADR, BRIEF e plano de
  execução. Banner **SUPERSEDIDO (23/09)** num BRIEF ou plano de execução tira o doc do papel de fila/estado,
  não do de spec: comportamentos e contratos seguem valendo; estado e autorização vêm da nota.
- **Autorização:** campo `autorizacao` do frontmatter da nota — citação + data. **Preenchido não basta: o
  texto tem de cobrir a execução.** "só ADR", "só BRIEF", "execução sem 'executa'" ou forks ratificados sem
  "executa" (ex.: `I1`) não autorizam implementar → PARE e reporte.
- **Nó do grafo:** `depende_de` e "Desbloqueia" da nota.

---

## O formulário — preencher ANTES de executar

> Pré-requisito: este prompt só é preenchível para feature que já tem
> spec escrita e contratos de entrada/saída identificáveis em artefato
> real. Sem spec, a sessão correta é a de PLANEJAMENTO, não esta.

### Contexto fixo (não rediscutir)
> Regra de preenchimento: todo campo abaixo deve conter conteúdo real do
> repositório. Campo que não se aplica ao repo deve ser APAGADO antes de
> abrir a sessão — placeholder ou exemplo deixado no formulário conta como
> decisão não coberta e dispara pausa imediata (regra 2).

- Feature: [nome e referência à spec — documento e seção exatos]
- Autorização: [referência à decisão do dono que priorizou esta feature —
  documento/linha + data]
- Nó do grafo: [qual sub-módulo é, quais nós consome, quais o consomem]
- Contratos de entrada: [o que este nó RECEBE dos nós anteriores —
  colar o schema ou referenciar o artefato exato, não descrever de
  memória]
- Contratos de saída: [o que este nó PROMETE aos nós seguintes — idem]

### Definição de pronto (única)
Todos os comportamentos listados na spec referenciada estão
implementados, cada um com teste que o exercita, e os contratos de
entrada e saída estão validados por schema materializado (não só por
suposição no código). Nada além da spec.

### Regras de escopo — invioláveis
1. A spec é o limite superior E inferior: não implemente menos ("deixei
   preparado pra depois") nem mais ("aproveitei e já fiz"). Preparação
   pra feature futura só se a spec pedir explicitamente.
2. Toda lacuna da spec — caso não coberto, decisão de formato não
   especificada, comportamento ambíguo — é registrada na seção "Lacunas
   de spec". O passo seguinte depende do nível:
   - **Fork (de contrato):** fork de produto, de lei, de arquitetura ou
     irreversível — leituras diferentes levam a comportamento, regra
     legal, fronteira de camada ou dado gravado materialmente diferente.
     Na prática, a leitura muda pelo menos um destes: código de saída;
     estado ou campo que outra rotina lê; quem é aceito ou recusado; o
     que conta para um limite; quem escreve um efeito. **PAUSA.** Não
     escolha, mesmo que pareça rotineiro. Junte todas num questionário
     único ao dono (leituras possíveis, efeito de cada uma, a mais
     conservadora primeiro). Continue só nas partes independentes e
     liste o que ficou bloqueado. Fork de produto: rode antes a skill
     `consulta-odoo`.
   - **Escolha de rotina:** nenhum dos cinco muda (nome, ordem, formato
     sem efeito de contrato, status HTTP dentro da mesma classe). Faça,
     como um colega cuidadoso, pela leitura mais conservadora; declare na
     seção "Escolhas tomadas" do relatório e do PR (dono, 2026-11-10) e
     registre na caixa.
   - **Na dúvida entre rotina e fork, é fork.** Campo do formulário com
     placeholder continua sendo pausa imediata.
   - **Achada durante o código:** pare aquele comportamento, mantenha o
     que já passou em teste e acrescente ao questionário. Pergunte uma
     vez, na primeira parada, não uma vez por lacuna.
   - **Como pausar:** com o dono na conversa, `AskUserQuestion`. Sem o
     dono (sessão aberta por rotina ou por outra sessão): item `fork` na
     fila do dono e a lacuna na caixa. À sessão que abriu vai só o aviso
     de que parou. Ela não escolhe a leitura: sessão não ratifica.
3. Não modifique nós vizinhos. Se o contrato de entrada recebido for
   insuficiente pra feature (falta campo, falta garantia), isso é lacuna
   de spec — registre e pause; não "resolva" mudando o outro módulo.
4. Regra de domínio: qualquer regra contábil, fiscal ou legal
   implementada deve citar o artefato de origem (trecho da spec,
   documento, decisão registrada do dono). Regra sem artefato citável
   não é implementada — entra em "Lacunas de spec" como pendente de
   validação externa.
5. Não adicione verificação além dos testes que a spec pede. Você já
   verifica seu próprio trabalho por padrão.

### Sequência obrigatória
1. Leia a spec e os contratos. Produza a lista de comportamentos a
   implementar (checklist numerado) ANTES de escrever código. Percorra
   as bordas de cada contrato (as nove da `sessao-planejamento`): borda
   sem resposta na spec é lacuna de contrato. Liste as lacunas já
   visíveis. Se houver lacuna de contrato nesta fase, PARE aqui — é mais
   barato agora.
2. Materialize os contratos de entrada/saída como schema (Zod) com teste
   de contrato, ANTES da lógica interna.
3. Implemente comportamento por comportamento, marcando o checklist,
   cada um com seu teste.
4. Rode os testes do nó (por caminho) + testes de contrato; a suíte inteira é do CI.
5. Relatório final: checklist com status por item, diff resumido, seção
   "Lacunas de spec" (mesmo vazia), seção "Escolhas tomadas" (mesmo
   vazia) e seção "Achados fora de escopo" (mesmo vazia). Repita no corpo do PR a linha `Depende de: #N (antes |
   junto | logo depois) · quebra sem ele: <arquivo:linha>`, ou
   `Depende de: nada`.

---

## Notas de operação neste repo (aditivas — não alteram as regras acima)

**Ficha do PR** (`docs/plano/decisoes/D-2026-12-11-FILA-E-FICHA-DE-PR.md` §2). Antes do primeiro comportamento, abra o PR em draft com commit vazio e a
seção `## Ficha` preenchida a partir do BRIEF. O robô de
merge recusa PR sem a ficha completa. A tarefa só está concluída quando o PR foi mergeado.

**Achado fora de escopo vai à caixa do maestro, não morre no relatório** — OPS-007 (dono, chat, 2026-11-11 —
`docs/plano/decisoes/D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md`). A regra de não corrigir o que está fora do escopo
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
  (D-2026-12-01-CAIXA-DE-EXPANSAO, que emenda o §8b da MATRIZ; `list --expansao`). O id entra na linha do relatório e no corpo do PR.
- 1ª linha do relatório final: `LACUNAS NA CAIXA: <n> (<ids>)` ou `LACUNAS NA CAIXA: 0`; `<n>` não conta G5 (nit e estilo),
  que vai ao lado como `· G5: <m>` (matriz: `docs/plano/decisoes/D-2026-11-25-MATRIZ-DE-LACUNAS.md`).
- **Não envie a lacuna por `SendMessage` ao maestro**: turno aberto por mensagem de sessão não abre sessão, e a cadeia
  para. O maestro lê a caixa quando volta.

**Padrão de camada é requisito, não over-engineering.** A cadeia `Route → Controller → Service →
Repository → Prisma` (+ Policy), injeção via Factory, DTO Zod `.strict()` e soft-delete são exigência do
Contrato §2/§3. Não inline uma policy, não pule um DTO, não corte o factory "pra ser enxuto" — o
minimalismo perde para o contrato quando os dois divergem.

**Fronteira dura (Contrato §2.1):** entidade com invariante financeiro/legal é **Prisma first-class**,
nunca DynamicTable; nunca injete serviço Prisma em `DynamicTableService`/`RuleContext`/`RulePlugin`.
Integração cross-módulo sobe a controller/rota.

**Reuse antes de recriar.** Localize o canônico pelo codebase-memory (`cbm_compact.py`); Grep quando ele não
achar ou para texto literal (`D-2026-12-18-LEITURA-BARATA`). **Confirme lendo o arquivo** (CBM-001). Bespoke só com divergência sancionada pelo
critério de reuso, justificada no relatório.

**Comandos de gate no passo 4:**

`cd server && npx tsc --noEmit`, e depois:

```bash
cd server && npx jest <teste-guarda> <testes dos arquivos tocados> --selectProjects unit
cd server && npx jest <arquivo>.integration.test.ts --selectProjects integration --runInBand   # um arquivo por vez
```

**Escopo, não suíte inteira** (dono, chat, 2026-11-03: "isso pesa o pc demais"). O caminho vem **antes** do
`--selectProjects`: depois dele o jest 30 lê o caminho como nome de projeto e roda as 448 suítes. Suíte inteira
(`npm run test:integration`, `npm test`, jest ou vitest sem caminho) é do CI do PR e fica bloqueada fora dele sem
`FULL_SUITE=1` (`scripts/test-scope-guard.cjs`). No relatório/PR, diga quais testes rodaram aqui e que a suíte
completa é a do CI.

Integração sempre com `--runInBand` (sem ele, as suítes colidem no mesmo SQLite). `cd my-app &&
npx tsc --noEmit` fecha o outro lado. Se tocar rota/DTO documentado: `npm run docs:generate`.

**Worktree novo:** `node scripts/worktree-deps.mjs` (depósito compartilhado, não `npm ci`) + `.env` com `OPENAI_API_KEY=ci-dummy-openai-key`.

**Gates que o diff aciona — leia junto com a regra 5.** Eles não são verificação adicional; são
consequência mecânica da mudança, e o CI cobra:

| Se a feature toca… | O gate que acende |
|---|---|
| Qualquer DTO Zod | Snapshot de shape comitado dos DTOs |
| Emissão de eventType novo | Allowlist do `auditCanonical.ts`, **na mesma mudança** |
| Rota nova ou alterada | Guard de path-count do openapi (`npm run docs:generate`) |
| String de UI | Paridade i18n pt/en |
| Migração em tabela com dado | `npm run smoke:migration` sobre cópia do `dev.db` real (`server/prisma/prisma/dev.db`) |
| Service que chama `postEntry` (com ou sem subrazão) | Cabeçalho `atomicUntil` no primeiro JSDoc (Contrato §2.3, `AC-2.3-2`) + os 3 testes das linhas, **na mesma mudança**; 2 commits + reconcile, nunca "mesma tx" |

Se a spec não listar o gate que a mudança aciona, isso é **lacuna de spec** (regra 2) — não improvise
nem ignore.

**Quem implementou não emite o PASS.** A revisão é da rotina de revisão, quando `node scripts/classe-risco.mjs pr <n>`
diz `revisor: obrigatório`; esta sessão não a despacha.

**Fold do vault no próprio PR.** A única edição permitida em `docs/plano/` é o fold do nó desta feature:
`node scripts/plano-vault.mjs fold <NÓ> --pr <n> [--estado <e>]` antes do push (`docs/plano/README.md`
§Fold; ratificado 2026-10-07, F-2.1/F-2.2 de `docs/operating-manual/CERIMONIA-POR-RISCO-brief.md`).
