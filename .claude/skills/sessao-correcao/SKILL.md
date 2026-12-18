---
name: sessao-correcao
description: Sessão de CORREÇÃO de lacuna mapeada — faz o teste-guarda vermelho passar com o diff mínimo, sem tocar em arquivo fora da localização e sem consertar nada além. Exige teste-guarda já falhando. Triggers "corrige a lacuna", "faz o teste-guarda passar", "sessão de correção", "fix mínimo da lacuna", "conserta o que o teste prova".
argument-hint: "[linha da lacuna no GAP-MAP + caminho do teste-guarda (ou comando-guarda) que falha]"
allowed-tools: Read, Grep, Glob, Edit, Bash
metadata:
  governance-skill-id: "SKL-SESS-FIX"
  governance-version: "1.1.0"
  governance-status: "validated"
  governance-owner: "engineering"
---

# Sessão de correção — o teste-guarda é o limite, não o começo

Esta é a sessão mais estreita das quatro: entra com um teste vermelho, sai com ele verde, e **nada mais
muda**. Achado não é tarefa.

> **Por que esta skill não tem `Write`:** criar arquivo novo é, por definição, tocar fora da lista de
> localização — o que a regra 1 manda reportar em vez de fazer. A ausência da ferramenta é a regra 1
> materializada. Se o fix mínimo exigir arquivo novo, **PARE e reporte**.

## Roteamento — quando NÃO é esta sessão

| Situação | Sessão correta |
|---|---|
| Não existe teste-guarda (nem comando-guarda no GAP-MAP), ou ele não falha | `sessao-instrumentacao` (lacuna `inferido` cujo teste passa ou prova só em parte: as saídas 2 e 3 de lá, não conserte) |
| O teste falha por setup/import/fixture, não pela asserção | `sessao-instrumentacao` (o teste está errado) |
| O comportamento nunca existiu — é feature ausente | `sessao-planejamento` → `sessao-feature` |
| A causa raiz está fora da localização listada | **Nenhuma** — regra 3: reporte a divergência |

---

## O formulário — preencher ANTES de executar

> Pré-requisito: este prompt só é preenchível para lacuna que já tem
> teste-guarda escrito e falhando. Sem teste-guarda, a sessão correta é a
> de INSTRUMENTAÇÃO, não esta. Vale como teste-guarda o comando-guarda
> isolado que a `sessao-instrumentacao` aceita (lacuna do ambiente de
> execução da suíte), desde que registrado na coluna "Comando que prova"
> da linha do GAP-MAP.

### Contexto fixo (não rediscutir)
> Regra de preenchimento: todo campo abaixo deve conter conteúdo real do
> repositório. Campo que não se aplica ao repo deve ser APAGADO antes de
> abrir a sessão — placeholder ou exemplo deixado no formulário conta como
> decisão não coberta e dispara pausa imediata (regra 5).

- Lacuna: [descrição, nível e tipo conforme o GAP-MAP — linha exata]
- Autorização: [referência à decisão do dono que priorizou esta lacuna —
  linha do GAP-MAP + data da decisão]
- Localização: [arquivo(s) e função(ões) exatos identificados no censo]
- Teste-guarda: [caminho do teste que hoje FALHA e reproduz a lacuna — ou
  o comando-guarda literal da coluna "Comando que prova" do GAP-MAP]

### Definição de pronto (única)
O teste-guarda acima passa, e nenhum teste que passava antes quebrou.
Nada além disso. Se o guarda é um comando-guarda, ele passa na MESMA
condição em que falhava (ex.: banco-modelo frio) — verde só na condição
que não morde não é pronto.

### Regras de escopo — invioláveis
1. Modifique SOMENTE os arquivos listados na localização. Se a correção
   correta exigir tocar arquivo fora dessa lista, PARE e reporte — não
   toque.
2. Se durante a correção você encontrar OUTRA lacuna, defeito ou melhoria
   possível: registre em uma seção "Achados fora de escopo" no relatório
   final e NÃO corrija. Achado não é tarefa.
3. Se a lacuna se revelar diferente do descrito (causa raiz em outro
   lugar, teste-guarda testando a coisa errada), PARE e reporte a
   divergência — não reinterprete a tarefa.
4. Não adicione verificação, refatoração, comentário, renomeação ou
   "limpeza" além do mínimo necessário pra fazer o teste-guarda passar.
   Você já verifica seu próprio trabalho por padrão; não adicione camadas
   extras de checagem.
5. Decisão não coberta por este documento que seja fork de produto, de
   lei, de arquitetura ou irreversível deve ser documentada e a execução
   pausada nesse ponto. Escolha de rotina você faz e declara em
   "Escolhas tomadas" no relatório e no PR (dono, 2026-11-10). Na dúvida
   entre rotina e fork, é fork. Campo do formulário com placeholder
   continua sendo pausa imediata. As regras 1 e 3 não são rotina: arquivo
   fora da localização e causa raiz diferente continuam sendo PARE e
   reporte.

### Sequência obrigatória
1. Rode o teste-guarda (ou o comando-guarda, literal como está no
   GAP-MAP) e confirme que ele falha pelo motivo descrito. Se passar ou
   falhar por outro motivo, PARE e reporte.
2. Implemente a correção mínima.
3. Rode o teste-guarda (deve passar) e a suíte relacionada (nada novo
   pode quebrar).
4. Relatório final: o que mudou (diff resumido), por que é a correção
   mínima, e a seção "Achados fora de escopo" (mesmo que vazia). Mostre o MESMO teste-guarda (mesmo caminho::caso,
   mesma asserção) vermelho antes do fix e verde depois, com a saída literal dos dois; teste alterado para passar não
   vale como verde (dono, 2026-12-02 — ver "Ratificações do próprio template").

---

## Notas de operação neste repo (aditivas — não alteram as regras acima)

**Ficha do PR** (`docs/plano/decisoes/D-2026-12-11-FILA-E-FICHA-DE-PR.md` §2). Em PR novo, abra-o em draft com commit vazio e a seção `## Ficha`
preenchida antes da correção; em PR que já existe, atualize a ficha dele se o plano mudou. O robô de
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
- Lacuna da caixa (id `L-…`) é lacuna mapeada para esta sessão: o campo Lacuna leva o id + o `show` dela, a autorização
  é a `D-2026-11-11-LACUNA-VAI-AO-MAESTRO`, e o PR não edita o GAP-MAP (a linha é do maestro).

**"PARE e reporte" leva a solução estrutural** (dono, chat, 2026-11-21 —
`docs/plano/decisoes/D-2026-11-21-RECOMENDAR-SOLUCAO-ESTRUTURAL.md`). As regras 1 e 3 continuam: esta sessão não toca
fora da localização. Mas, quando a causa raiz está em outro lugar ou o fix mínimo seria remendo (sobrepor sintoma,
`!`/override, caso especial no consumidor), o relatório **descreve a correção estrutural** (arquivo/camada dona, o que
muda, versão incremental se for grande) e ela vai à caixa como `--classe defeito|debito` (com os eixos da matriz, `D-2026-11-25-MATRIZ-DE-LACUNAS`). O fix mínimo desta sessão
só entra se for etapa declarada dela, e o relatório diz isso.

**Autorização quando a lacuna é nó do vault.** Lacuna priorizada pode ter nota em `docs/plano/nos/PASSO-*.md`
(ex.: GAP-MAP 7 = `PASSO-11`): aí a autorização é o campo `autorizacao` dela — vazio = não roteia
(ORCH-006). O fold da nota entra no próprio PR, via `node scripts/plano-vault.mjs fold <NÓ> --pr <n>`
(`docs/plano/README.md` §Fold) — é a única edição permitida fora da localização.

**Comando-guarda — ratificado pelo dono (chat, 2026-10-09): "ratifica estender o comando-guarda à
sessao-correcao".** Mesma forma aceita na `sessao-instrumentacao` (origem: #588/#589). Muda só o que conta
como guarda; a regra 1 continua valendo — se o fix do ambiente da suíte exigir arquivo fora da localização
listada (ex.: `jest.config.js`, `ci.yml`), PARE e reporte.

**Nível de cerimônia — [OPS-006]** (`.claude/skills/_OPERATING-GATES.md`): nos dois níveis, o teste-guarda
chega no commit `test:` do mesmo PR, e esta sessão entra com o commit `fix:` em seguida (dono, 10/11: "Teste e fix
num PR só"; F-MR-6 = a, 02/12).

**Comandos do passo 1 e 3:**

```bash
cd server && npx jest <teste-guarda> <testes dos arquivos tocados> --selectProjects unit
cd server && npx jest <arquivo>.integration.test.ts --selectProjects integration --runInBand   # um arquivo por vez
```

**Escopo, não suíte inteira** (dono, chat, 2026-11-03: "isso pesa o pc demais"). O caminho vem **antes** do
`--selectProjects`: depois dele o jest 30 lê o caminho como nome de projeto e roda as 448 suítes. Suíte inteira
(`npm run test:integration`, `npm test`, jest ou vitest sem caminho) é do CI do PR e fica bloqueada fora dele sem
`FULL_SUITE=1` (`scripts/test-scope-guard.cjs`). No relatório/PR, diga quais testes rodaram aqui e que a suíte
completa é a do CI.

Integração sempre com `--runInBand`: sem ele, as suítes colidem no mesmo SQLite. O `tsc` é gate:
`cd server && npx tsc --noEmit` e `cd my-app && npx tsc --noEmit` — não avance vermelho.

**Worktree novo:** `node scripts/worktree-deps.mjs` (depósito compartilhado, não `npm ci`) + `.env` com `OPENAI_API_KEY=ci-dummy-openai-key`, senão o passo 1 falha por
motivo espúrio e você reporta divergência que não existe.

**Gates que o diff aciona não são "verificação extra" da regra 4** — são consequência mecânica da
mudança, e o CI cobra: snapshot de shape dos DTOs Zod (se o fix tocar DTO), allowlist do
`auditCanonical.ts` (se emitir eventType novo), guard de path-count do openapi (se tocar rota), paridade
i18n (se tocar string de UI). Atualizá-los **é** parte da correção mínima; deixá-los quebrados não é
minimalismo, é diff incompleto.

**Cuidado com a classe do achado.** Bug de chave de idempotência, de data-only e de renderização de data
são **classes** neste repo, não casos isolados — mas varrer a classe inteira é trabalho de outra sessão, que esta
**propõe como cartão** (o dono inicia; esta sessão não abre sessão, R3 de `D-2026-11-04-RECURSOS-LOCAIS`).
Aqui: conserte o caso do teste-guarda, e registre a suspeita de classe em "Achados fora de escopo".

**Fix que muda o predicado do gate, não o alvo, é fork de política.** Se o diff mínimo que faz o
teste/gate passar consiste em mudar o rótulo, status, limiar ou config que o gate LÊ (ex.:
`governance-status` draft→validated para calar SG-005) em vez do comportamento-alvo, isso não é correção
— é mudança de política, e a regra 5 se aplica qualquer que seja o tamanho do diff: PARE e peça
confirmação nomeada. Única exceção: precedente do dono já mergeado para a MESMA classe (ex.: `7520683b`,
promoção de skill não-governada por SG-005) — aí cite o precedente no relatório em vez de tratar como
decisão nova.

**Trailers de commit — só registro, não gate** (dono, 2026-12-02 — ver "Ratificações do próprio template"). Todo commit
de correção (`fix:`), e o `test:` que o antecede, termina com estas linhas, no mesmo bloco do `Co-Authored-By`:

```
Lacuna: L-20261202-123456-abcd
Regressao-de: #1234
```

`Lacuna: <id>` leva o id da caixa (ou da linha do GAP-MAP); um por lacuna. `Regressao-de: #<PR>` só entra quando você
CONFERIU que o defeito foi introduzido por aquele PR (`git log -S` ou `git blame` na linha, e o PR do commit que a
trouxe); sobreposição de arquivo não conta. Sem a ligação conferida, omita: nunca estime. Nenhum hook, check de CI ou
revisor recusa commit ou PR por falta de trailer (gate novo entra como nó do plano, `D-2026-12-02-MORATORIA-REVOGADA`): é medida do painel, não barreira.

**Modelo e subida** (dono, 2026-12-02 — ver "Ratificações do próprio template"). Correção com teste-guarda roda em
Sonnet 5.5. Sobe para Opus 5.5 uma vez, e só por falha objetiva: (1) o teste-guarda continua vermelho com o fix
mínimo; (2) check do PR vermelho; (3) lacuna devolvida (volta a `aberta` depois de `em-pr`); (4) FAIL do revisor.
"Parece difícil", tamanho do diff e domínio da lacuna não são motivo de subida. Registre na ficha da execução
(`painel-da-linha`): `subiu_para_opus` e `motivo_subida`.

## Ratificações do próprio template

- **2026-12-02, dono (chat, questionário de uma sessão de montagem): opção "Ratifico a, b e d"** para o texto:
  "toda correção mostra o MESMO teste vermelho antes e verde depois; teste editado para passar não vale"; "(b) trailers
  no commit fix:/test:, no bloco do Co-Authored-By: `Lacuna: <id>` e `Regressao-de: #<PR>` só quando a ligação foi
  conferida por git log -S/blame, nunca por sobreposição de arquivo; nenhum hook/CI barra"; "(d) seção 'Modelo e
  subida' na sessao-correcao: Sonnet 5.5; sobe a Opus 5.5 uma vez, só por teste-guarda não verde com o fix mínimo, check
  vermelho no PR, lacuna devolvida ou FAIL do revisor; 'parece difícil', tamanho do diff e domínio não valem". Base:
  plano de resolução v2 de 01/12 (o v3 não foi lido). A sessao-correcao continua exigindo teste-guarda já falhando.
  Nota: `docs/plano/decisoes/D-2026-12-02-LINHA-MONTAGEM-DO-PLANO.md`.
