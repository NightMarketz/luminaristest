# Luminaris — Gates Operacionais do Agente (OPS)

> **Fonte única da disciplina operacional do agente.** Enquanto o `_ARCHITECTURE-CONTRACT.md` encoda
> *o que* é código correto neste repo, este doc encoda *como o agente trabalha* para que confiança e
> correção andem juntas — independente de qual modelo está rodando. A tese: **um modelo mais fraco com
> gates estruturais supera um modelo mais forte solto.** Nenhuma checagem crítica pode depender do
> modelo lembrar de rodá-la.
>
> Origem: manual de operação (sessão 2026-07-06). Versão portável para outros projetos:
> `docs/operating-manual/PORTABLE-GUIDE.md`.

---

## [OPS-001] Gates de envio — self-test binário obrigatório

Antes de fechar qualquer resposta substantiva, relatório de incremento ou PR, o agente roda os 5 gates.
Cada um é **sim/não** e aponta para um **artefato no próprio texto** — gate que não pode falhar não é gate.
Qualquer "não" bloqueia o envio e devolve ao trabalho.

1. **Objetivo, não palavras.** Posso apontar a frase exata que responde ao *objetivo* do pedido (não à
   letra dele)? → aponte-a.
2. **Grau visível.** Todo claim de sustentação carrega grau explícito — verificado / inferido / assumido?
   (Definições em OPS-003.)
3. **Ataque registrado.** Escrevi *qual* caso adversarial tentei contra a própria conclusão e o que
   aconteceu? (vazio, zero, máximo, concorrente, re-run, soft-deleted, cross-job — o caso mais provável
   de quebrar, não o caminho feliz de novo.)
4. **Checagem falseável.** Existe ao menos uma checagem que *teria falhado* se eu estivesse errado?
   (teste vermelho→verde, expressão executada, `tsc`, fixture assimétrica.)
5. **Duas primeiras linhas.** Sozinhas, elas entregam a verdade **e** o risco principal? (Resposta →
   raciocínio → risco, nesta ordem; o risco é o gosto final, nunca enterrado no meio.)

**Enforcement:** disciplina de quem escreve. O check de forma estava na skill `luminaris-reviewer` (pipeline congelado);
o `revisor-independente` não lê o relatório do executor, então não o cobra.

---

## [OPS-002] Protocolo de teto de capacidade

O caso mais caro não é errar — é **aprofundar uma linha errada com confiança**. Quatro sinais objetivos
(contáveis, nenhum exige autoconsciência) de que o problema excedeu a capacidade de raciocínio disponível:

1. Revisei o claim central **duas vezes sem fato novo** entrar entre as revisões.
2. Não consigo enunciar o teste de aceite em **uma frase**.
3. Meu plano de verificação é "ler de novo".
4. Toda decomposição que tento deixa uma peça cuja condição de verdade eu não sei enunciar.

**Ao disparar qualquer sinal: pare de aprofundar, comece a converter.** Troque raciocínio por checagem
externa, da mais barata para a mais cara:

> executar a expressão → escrever o teste que ficaria vermelho → `git bisect` → ler a fonte → *só então*
> pensar mais.

Encolha o claim ao subconjunto efetivamente verificado; entregue o resto como **pergunta aberta
explícita** com o que fecharia ela. **Nunca blefe continuidade** entre a parte verificada e a parte
chutada. Terceira hipótese de mecanismo sem fato novo = sinal 1 disparado: bisseção termina, quarta
teoria não.

---

## [OPS-003] Graus de evidência

Todo claim de sustentação carrega um grau, soldado à frase desde a formação — não promovido por
repetição:

| Grau | Significa | Exemplo |
|---|---|---|
| **verificado** | eu rodei / li a linha / vi o teste falhar e passar | "a rota está registrada — li o router" |
| **inferido** | decorre de algo verificado | "logo o 404 é downstream" |
| **assumido** | plausível, não checado | "provavelmente ordem do middleware — não tracei" |

Reafirmar um *assumido* não o torna *verificado* — só evidência promove grau. Isto é a extensão
comportamental do **[CBM-001]**: o grafo localiza, o código decide; grau *verificado* exige código,
teste ou execução — nunca só o grafo, nunca só memória.

### Instrumento que erra em silêncio não produz *verificado*

Rodar um comando **não** é evidência por si: só promove grau o instrumento que **falha visivelmente**
quando mal-usado. Instrumento que devolve resultado *plausível* para um comando errado produz um
**assumido com cara de verificado** — o pior grau, porque não há sinal de que precisa ser checado.

**Caso concreto (win32 · `rg`).** O `rg` emite caminho com **barra invertida** (`my-app\lib\services\x.ts`),
então todo filtro escrito com barra normal casa **zero**, nas duas direções:

| Filtro | Casa zero ⇒ | Efeito |
|---|---|---|
| `\| rg -v "lib/services"` | nada é excluído | **falso positivo**: a lista inteira parece violação |
| `\| rg "lib/services"` | nada é incluído | **falso negativo**: parece limpo |

Normalize **antes** de filtrar caminho:

```bash
rg -l "api/api-client" my-app | tr '\\' '/' | rg -v "lib/services/|lib/api/"
```

**Teste barato, aplicável a qualquer filtro — sinal de suspeita, NÃO veredito.** Se o `-v` não removeu
**nenhuma** linha, há duas causas possíveis e elas são opostas: (a) o padrão não casou nada — instrumento
quebrado; (b) os conjuntos são legitimamente disjuntos — filtro certo, resposta certa. **Discrimine rodando
o mesmo padrão na forma positiva:** se `rg "<padrão>"` também volta vazio, é (a); se volta com linhas, é (b)
e o resultado vale. O recíproco vale para o filtro positivo que voltou vazio.

> Esta regra já falhou em si mesma. A primeira redação dizia *"trate como instrumento quebrado, não como
> achado"* — veredito, não suspeita. Contra-exemplo executado pelo revisor independente:
> `rg -l "DEBT: prisma" server/src | tr '\\' '/' | rg -v "repositories/"` remove **zero** linhas **e** a
> lista é verdadeira (os 3 sites reais). Seguir a redação original ao pé da letra descartaria o backlog
> real como lixo. Um teste de suspeita escrito como teste decisivo é a mesma falha que a regra descreve:
> um instrumento devolvendo veredito onde só cabia um sinal.

### Mordida por mutação promove *observação*, não *captura*

Matar um mutante prova que **existe pelo menos um teste que observa aquela linha**. Não prova que a
suíte pegaria o defeito real correspondente — e a diferença é grande o bastante para mudar o grau:

| Claim | Grau que a mordida sustenta |
|---|---|
| "esta linha está sob observação de algum teste" | **verificado** |
| "a suíte pegaria um bug real aqui" | **inferido** — nunca `verificado` só pela mordida |

Por quê, medido fora: **17% das faltas reais não acoplam a mutante nenhum** (dominadas por mudança de
algoritmo e por *código que precisa ser deletado* — mutação só perturba o código que existe); a
correlação entre `mutation_score` e detecção de falta real **cai de ~0,35–0,75 para ~0,05–0,20 quando o
tamanho da suíte é controlado**; e o mesmo revisor mede **F1 0,847 sobre bug injetado por mutação
contra 0,066 sobre PR real**. Referências em `docs/operating-manual/ORACLE-DEFICIT.md` §3.2.

**Regra prática:** use mutação como **sonda de presença** (par discriminante: mata aqui, sobrevive
ali) — que é uso correto e forte. **Não** publique `mutation_score` como "força da suíte" sem
controlar tamanho, e **não** feche item de dano alto só com mordida: o defeito de omissão — a entrada
que falta numa allowlist, a checagem que nunca foi escrita — não gera mutante para matar. Foi
exatamente a classe do BUG-1 do ex-`ACCOUNTING-MASTER-MAP.md §5.2` (removido; `git show cdf5d36ec:docs/accounting/ACCOUNTING-MASTER-MAP.md`).

**Evidência própria:** memória `rg-win32-backslash-quebra-filtro-de-caminho`; na varredura da R2 do
`docs/architecture/lint-layer-gate.md` (2026-07-30) o filtro não-normalizado devolveria **19** arquivos
como violação de camada, quando a resposta correta é **zero** — 16 são `lib/services/**` (a camada
permitida) e 3 nem são fonte (`ARCHITECTURE.md`, `lib/README.md` e o próprio `eslint.gate.config.mjs`).
O que separou o achado do lixo foi o `tr '\\' '/'`, não releitura.

---

## [OPS-004] Risco silencioso primeiro

Risco = P(erro) × custo do erro **não pego**. As falhas barulhentas (`tsc` vermelho, teste quebrado,
crash) já têm guarda — o julgamento do agente é a única guarda das silenciosas. Procedimento executável:

1. Liste toda superfície que o diff toca.
2. Para cada uma: *se isto estiver errado, quem me avisa?* — compilador / teste / usuário / **ninguém**.
3. Ordene: "ninguém" primeiro (dinheiro movido, atomicidade aparente, idempotência cross-job, tenancy,
   invariante de período/saldo).
4. Gaste o esforço nessa ordem; o que o compilador guarda ganha um olhar, não uma hora.
5. Escreva o risco-silencioso nº 1, por extenso, no relatório final (é o artefato do gate 5 de OPS-001).

Evidência própria do repo de que a classe existe: `tx-nao-propagado-ao-repo` (atomicidade aparente),
`unique-de-idempotencia-x-soft-delete` (idempotência que morre em P2002),
`date-only-regex-nao-valida-calendario` (rollover silencioso de data — classe de 7 sites).

---

## [OPS-005] Gate de fila — não abrir frente nova sobre trabalho não-landado

Trabalho feito e **não landado é passivo, não ativo**. Três custos que crescem sozinhos enquanto a fila
não drena: (1) **superfície de conflito** — cada PR que toca um choke point (schema, factory, auth,
rotas) multiplica os pares; (2) **review envelhece** — um PASS vale contra a árvore revisada; um rebase
do pai o invalida **por transitividade** em toda a pilha; (3) **aposta empilhada** — construir sobre uma
base cujo gate bloqueante nunca rodou aposta *todos* os PRs da pilha nesse gate.

Procedimento executável, **antes de abrir qualquer frente nova de código**:

1. Liste o trabalho não-landado: `gh pr list --state open` + branches locais não mergeadas.
2. Para cada item, nomeie o **gate bloqueante ainda não executado** (smoke-migration-gate, merge, sign-off).
3. Meça a **profundidade da pilha**: um PR empilhado herda **todos** os gates da base. Base com gate aberto
   ⇒ o default é **NÃO** empilhar mais nada em cima.
4. **≥3 itens não-landados com gate aberto ⇒ relate a fila em vez de rotear.** O default é não construir.
5. **Exceção sempre permitida:** trabalho que **drena** a fila (rodar um gate, resolver conflito, consertar
   um PR aberto, mergear). Isso é higiene, não frente nova.
6. Escreva o **estado da fila** no relatório final (artefato — pareia com o gate 5 de OPS-001).
7. **Rotina que despacha (Maestro, Linha de defeitos): a fila do lote tem número** (dono, 02/12/2026). A fila do lote são os itens `aprovar-merge` abertos
   na fila do dono (`<git-common-dir>/turno/dono-*.md`). Desde 18/12/2026 (dono) só os PRs #1146, #1581, #1582 e #1440 esperam o número dele; os demais PRs o Maestro mergeia pelo `CLAUDE.md`, e o teto de 5 não dispara mais por PR comum (o prazo de 2 dias continua valendo). Com **mais de 5** itens, **ou** com o mais velho parado há
   **mais de 2 dias**, a rotina entra em modo **só drena**: corrige PR com FAIL ou check vermelho (item 5) e **não abre
   sessão para lacuna `aberta`**. Nesse modo, o relatório da rotina abre com
   `FILA DO LOTE: <n>/5 · mais velho há <d> dias`, logo abaixo da linha `LACUNAS NA CAIXA` (OPS-007 item 4).
   **Para a rotina que despacha, esta é a contagem que governa:** o "relate a fila em vez de rotear" do item 4 vira o
   modo só drena; o "≥3 itens não-landados" do item 4 segue valendo para a sessão que quer abrir frente nova fora dela. O lote segue diário e sem hora marcada: a consequência do atraso é
   este item, não um aviso a mais. É regra de despacho, como `scripts/heavy-slot.cjs`: não julga código nem barra merge.
   **Quem conta é o script:** `node scripts/lacunas.mjs pulso` imprime, na 2ª linha,
   `LOTE <n>/5 · mais velho <d> d · SO-DRENA|ABERTO`. A rotina lê essa linha em vez de contar à mão: `SO-DRENA` é o modo
   só drena. Ele conta o que está escrito na fila do dono (cada alvo uma vez, pelo item mais velho; item com
   `RESOLVIDO` sai) e **não consulta o GitHub**: item de PR já mergeado continua contando até alguém marcá-lo
   `RESOLVIDO`. O script imprime, não recusa: o `tomar` não olha o lote.
8. **Todo PR sai de cada rodada com um próximo passo e um responsável** (dono, 03/12/2026). Vale para PR aberto e
   fora de draft: revisão, correção, merge, pergunta ao dono ou espera nomeada. **Vale a primeira linha que casar:**

   | # | Situação do PR | Próximo passo | Responsável |
   |---|---|---|---|
   | 0 | O dono escreveu na fila o que fazer (esperar, não mexer, não aprovo) e ainda vale | o que ele escreveu | dono |
   | 1 | Conflito, check vermelho ou FAIL no SHA de cabeça | correção (Dependabot com check vermelho só é listado; correção parada pergunta ao dono) | "Correção de PR" (listado ou parado: dono) |
   | 2 | Check rodando | esperar o CI | ninguém |
   | 3 | Item aberto na fila do dono sobre o PR | a resposta dele | dono |
   | 4 | A base é a branch de outro PR aberto `#m` e `#m` não entrou | esperar a base `#m` | responsável de `#m` |
   | 5 | A base não é `main`, `develop`, `feature/*`, `release/*`, `integration/*` nem branch de PR aberto | PR órfão, listado | dono |
   | 6 | `revisor: obrigatório`, ou tema (dinheiro, login, acesso ou lei; na dúvida, é tema) mesmo verde ou só texto, sem veredito PASS no SHA de cabeça, ou 1 BLOCKED nesse SHA (BLOCKED não gasta rodada nem grava status; SHA novo zera a contagem) | revisão na próxima janela (conflito resolvido depois do PASS: só a resolução); com 2 BLOCKED no mesmo SHA, sem nova revisão: resolver o ambiente | revisor noturno; no 2º BLOCKED, Maestro |
   | 7 | Um dos quatro PRs que esperam número do dono (#1146, #1581, #1582, #1440) | pergunta na fila; respondida, merge | "Merge do verde" cria a pergunta; dono responde; "Merge do lote do dono" mergeia |
   | 8 | Verde sem tema, ou aprovado (PASS na ponta) e a regra do `CLAUDE.md` manda mergear | merge | "Merge do verde" ou Maestro, nos limites de cada um; com o robô ativo, o robô (só com OK do dono na ponta) ou o Maestro, nunca a "Merge do verde" |

   **Base resolvida:** para revisar uma camada, a base já entrou, ou tem PASS na ponta atual, ou não exige revisor;
   para mergear ou perguntar, a base já entrou e a camada aponta para o destino. O relatório da "Merge do verde" lista
   todo PR aberto fora de draft como `#n · <passo> · <responsável>`.
   A correção é dreno (item 5) e continua no modo só drena do item 7. Parado há mais de 2 dias entra na lista "consertar
   ou fechar"; nada é fechado sem o dono, salvo draft com 7 dias sem commit, que o robô fecha mantendo a branch.
   É regra de rotina: não julga código nem barra merge.
9. **Arquivo quente aceita 1 PR por vez** por ramo de destino (dono, 09/12/2026). Antes de
   abrir PR que toca arquivo quente (`CLAUDE.md`, `GAP-MAP.md`, `maestro.md`, este doc, `VERSAO` de `lacunas.mjs`…),
   rode `node scripts/fila-docs.mjs` (`--base <ramo>` se o destino não for a `main`) e cite a linha:
   `OCUPADO` ou `CHEIO` = não abre fora de draft. TTL 48 h ou 20 commits atrás,
   pilha proibida, doc separado de código, `VERSAO` em conflito = max+1. Texto integral e lista em
   `docs/operating-manual/FILA-DE-PR-DOCS.md` (não se copia aqui).

**Evidência própria (n=1, sessão 2026-07-15).** O debate de personas do início da sessão já diagnosticou
"o gargalo é validação humana, não falta de código" — e o diagnóstico virou **memória**. Nada o **gateou**:
ao longo da sessão foram empilhados **5 PRs** em cima daquele diagnóstico, a pilha do A1 chegou a **4 níveis**
(A1 → aging → tie-out, + FE-A1 em paralelo), apostando **4 PRs** num smoke-migration-gate **nunca rodado
contra dados reais** — o padrão exato de `sintetico-nao-cobre-formato-de-dado-real`. Um fix de segurança
**crítico e READY** (#118) ficou parado atrás de nada. **Memória descreve; só gate segura.**

**Por que não é uma skill.** Skill só dispara quando invocada — e o modo de falha real foi *ninguém invocar
nada*: o agente construía direto a cada "segue". Além disso a `luminaris-orchestrator` (arquivada em 29/11) é **estruturalmente
incapaz** de pegar isto: todo o vocabulário de saída dela é "quais skills geradoras rodar" (Phase 4 emite uma
tabela de passos); ela não tem representação de fila, gate ou merge. Seu único freio (ORCH-006) é colisão com
`docs/plano/trilhos/`/`rejeitadas/` (ex-master map §1/§4) — não saturação da fila. Por isso a regra vive aqui: camada **sempre-ativa**, sem invocação.

---

## [OPS-006] Cerimônia por risco — nível leve × nível completo

Ratificado pelo dono em 2026-10-07 (F-1.1..F-1.3 de `docs/operating-manual/CERIMONIA-POR-RISCO-brief.md`).
A cerimônia acompanha o risco do diff, não o tipo de pedido.

**Nível leve** — vale só se **todas** forem verdade (o agente aplica e declara no PR; o dono pode vetar):

1. O trabalho é `fix` ou `test` (lacuna mapeada, não feature).
2. ≤ **30 linhas** de código de aplicação alteradas (testes não contam).
3. Nenhum arquivo em `server/prisma/**` (schema ou migração).
4. Nenhum arquivo em `server/src/features/accounting/**` ou `server/src/features/accountingBinding/**`
   (contábil **e** fiscal vivem aí), nem em `server/src/middleware/auth.ts`.

Qualquer "não" ⇒ **nível completo** (fluxo atual), sem discussão.

**Nos dois níveis** (dono, 10/11/2026: "Teste e fix num PR só"; fork F-MR-6 = a, 02/12/2026): instrumentação e
correção viram **um PR com dois commits** — `test:` com o teste-guarda vermelho pelo motivo certo, depois `fix:` que o
faz passar, os dois com o trailer `Lacuna: <id>` quando a lacuna vem da caixa. Até 02/12 isso valia só no nível leve;
o nível completo seguia com dois PRs. O resto do nível completo fica como está. O fold do vault entra no mesmo PR
(`node scripts/plano-vault.mjs fold <NÓ> --pr <n>`). **Não muda:** autorização citável (ORCH-006),
`tsc` limpo, teste falhando pelo motivo certo antes do fix.

**Prova:** o commit `test:` sozinho falha; o `fix:` o faz passar — cole os dois resultados no PR.

---

## [OPS-007] Lacuna achada não fica para trás

Dono, chat, 2026-11-11: o modelo "sempre deixa lacunas, sempre deixa débitos, alguma coisa que ele não tocou", e isso
"vai acontecer em todos os lugares". Vale para **toda** skill, agente, subagente e sessão deste repo, de qualquer tipo.

1. **O que é da sua tarefa, você termina.** Caso que o pedido ou a spec cobre, teste que o seu diff exige, erro que o
   seu código introduziu, arquivo que você gerou pela metade, TODO que você escreveu: nada disso é "fora de escopo" nem
   "follow-up". Não feche com "deixei preparado", "fica para depois" ou "valeria também…" sobre algo do seu escopo.
2. **O que está fora do escopo vai à caixa, na hora em que aparece**, sem corrigir (a cerca de escopo de cada skill
   continua valendo): `node scripts/lacunas.mjs add --local <arquivo:linha> --classe <defeito|debito|spec|feature|fork|gate>
   --dominio <fiscal|contabil|dados|operacao|produto|engenharia> --gravidade <G1..G5> --exposicao <E1..E4>
   --deteccao <silencioso|ruidoso> --certeza <verificado|inferido|assumido> [--gatilho regressao,norma,vazamento,persistido]
   --o-que "…" --evidencia "…" [--como-provar "…"] [--no <NÓ>] [--pr <n>] [--pai <id>]`. **Matriz (dono, 25/11):** os eixos são obrigatórios; `--gravidade` (dano de ter) vale para `defeito` e
   `debito`, `--impacto` (custo de não ter, mesma escala) para spec, feature, fork e gate; com G5 (nit/estilo) basta o
   domínio. A prioridade P0–P3 é derivada, nunca digitada. Meta do dreno: P0 e P1 de qualquer domínio, mais P2 do domínio
   `fiscal`; prazo P0 1 dia, P1 7, P2 30. `classificar <id> --motivo "…" [eixos]` reclassifica. G5 entra na caixa fora
   da contagem e vai também no texto do PR.
   **Filha fora da meta vai à caixa de expansão** (dono, 01/12/2026): sessão aberta para lacuna
   registra toda filha (`--pai`); o `add --pai` não recusa mais a de fora da meta (nem a G5, que segue fora da contagem):
   ela é registrada, o `add` diz que foi para a caixa de expansão e o maestro não a despacha.
   **Worktree sem `scripts/lacunas.mjs`** (cortada antes de 11/11; "Cannot find module"): o mesmo script, com a mesma
   caixa, está em `node "$HOME/.claude/tools/lacunas/lacunas.mjs" add …` (Bash e PowerShell). Falhar o comando não
   dispensa o registro.
3. **Sem Bash (subagente só de leitura)?** Devolva as lacunas numa seção `Lacunas` do retorno, com os mesmos campos; quem
   te despachou põe na caixa. Quem despacha subagente confere essa seção antes de usar o resultado.
4. **Fechamento:** 1ª linha do relatório/resposta final `LACUNAS NA CAIXA: <n> (<ids>)` ou `LACUNAS NA CAIXA: 0`;
   `<n>` não conta G5 (nit e estilo), que vai ao lado como `· G5: <m>`.
   Nunca por `SendMessage` ao maestro (turno aberto por mensagem de sessão não abre sessão e a cadeia para).
   **Registrou alguma?** Rode `lacunas.mjs pulso` antes do relatório. Se ele imprimir `DRENO`, proponha **um** cartão
   "Drenar a caixa de lacunas (N de meta abertas)" (`start_session`, `own_initiative`; brief: rodar o ciclo do
   `.claude/prompts/maestro.md` a partir do passo 3b) e rode `pulso --marcar-dreno`. A caixa só anda quando um maestro roda. O `DRENO`
   só sai com lacuna de meta (P0, P1, P2 fiscal ou sem matriz) `aberta`: a meta é zerar essas, não a caixa inteira.
5. **Quem resolve:** o maestro lê a caixa a cada ciclo e abre a sessão certa sem perguntar ao dono; fork, gate e
   cadeia longa (geração > 2, "repensar a abordagem") vão ao dono (`lacunas.mjs triar` faz isso sem julgamento, no
   começo do ciclo). Só a meta, fork e gate são despachados; o resto de G1–G4 é a **caixa de expansão**
   (`list --expansao`; `list --backlog` é a parte `aberta` dela; o `pulso` mostra `expansão <n>` à parte e `paradas` não a
   conta), que o dono revê por semana e promove com `classificar <id> --admitir --motivo "…"`;
   o `triar` só manda ao dono a geração > 2 despachável. Duas ou
   mais lacunas com arquivo em comum, ou da mesma rodada, são um **grupo** (`list --grupos`): vão a **um** planejamento
   que resolve o conjunto pela causa comum, não a um remendo por lacuna; o BRIEF do grupo sem fork executa sem ratificação
   (dono, chat, 21/11: "Sim, executa"), com fork vai à pergunta do dia. A caixa é fila de trabalho, não rodada de
   descoberta: ninguém sai procurando lacuna, registra a que apareceu no caminho. Rodada de revisão que o dono pediu
   registra os achados com `--rodada <nome>`.
6. **Ligar ao PR e ao tempo:** `--local` é caminho relativo à raiz da checkout (fora dela o `add` recusa; o resto da
   qualidade o `add` só avisa, para não perder o registro). Ao abrir o PR, `set <id> --estado em-pr --pr <n>` (sem
   `--pr` o script recusa); no merge, `lacunas.mjs sincronizar` resolve o que o PR tocou. Parada é tempo no estado atual
   (`aberta` 3 d, `em-sessao` 2 d, `com-dono` 3 d, `em-pr` 7 d): `list --paradas` lista e o resumo do dia dá o motivo.
7. **Teto de tentativas e de sessões** (dono, 02/12/2026). Uma lacuna recebe no
   máximo **3 despachos a sessão**. A correção sobre PR que já existe (`tomar --correcao`) **não entra nesse teto**: ela
   conta só no teto de 3 tentativas do PR, da rotina "Correção de PR" (dono, 04/12/2026; o `tomar --correcao` nunca manda a lacuna a `com-dono` pelo teto, da
   v11 do script em diante). **Quem conta é o script:** cada `tomar` do item 8
   (com ou sem `--correcao`) soma 1 no campo `despachos`, que `show <id>` e `list --json` imprimem; o teto compara os
   despachos a sessão, que são esse total menos as marcas de correção do `historico`; em registro antigo,
   sem o campo, o número vem do `historico` (entradas `em-sessao` sem `semTransicao`, mais as marcas de correção, cujo
   destino **começa** por `<ferramenta>/<rotina>: correção`). `soltar`, `set` e a devolução por posse vencida não somam
   nem zeram: a sessão que morreu já está contada. Pedido de 4º despacho **não abre sessão**: o `tomar` sai com
   código **4** e `RECUSADO teto de tentativas (3): <id> → com-dono`, e ele mesmo leva a lacuna a `com-dono` com o
   destino `teto de tentativas (3): …`. À rotina resta escrever o item na fila do dono (skill `fila-do-dono`, tipo
   `outro`, título "teto de tentativas"), com "replanejar com o planejador" como opção recomendada; o script não
   escreve na fila do dono. Quando o dono devolve a lacuna (`set <id> --estado aberta`), a conta de 3 recomeça dali.
   A Linha de defeitos abre no máximo **8 sessões por dia**, contadas na caixa (a rotina não guarda memória entre
   execuções): `pulso --rotina linha` imprime `SESSOES HOJE <n>/8`, os `tomar` de hoje da rotina nas duas ferramentas.
   O script imprime, não recusa: no teto, é a execução que não despacha, escreve `TETO DO DIA: 8/8` no relatório e
   mantém um item por dia na fila do dono. Gasto em dinheiro é **medido, não teto**: nada o lê na hora do despacho.
   **A correção de PR conta nas 8** (03/12/2026): a rotina
   "Correção de PR" toma a lacuna do PR com `--rotina linha --correcao`; tentativa sem lacuna soma pelo bloco em
   `turno/correcao-<hoje>.md`. O teto da correção é só o de 3 tentativas do PR (dono, 04/12/2026).
8. **Uma lacuna, uma sessão: posse com prazo de 12 h** (dono, 02/12/2026). Vale por lacuna, para qualquer ferramenta e
   qualquer rotina (Desktop, T3, Maestro, Linha, sessão do dono).
   - **Tomar antes de abrir:** `node scripts/lacunas.mjs tomar <id> --ferramenta <desktop|t3> --rotina <rotina>
     --sessao "<sessão>"`. Saiu com **0** (`posse: <id> · <ferramenta>/<rotina>: <sessão> até <ISO>`): a lacuna foi a
     `em-sessao`, é sua por 12 h, abra a sessão. Saiu com **3** (`RECUSADO posse viva: … desde <ISO>`): outra sessão a
     tem, **não abra** e não mexa na posse do outro. Saiu com **4**: teto de tentativas (item 7). A disputa entre duas
     rotinas se decide na criação de um arquivo de trava na pasta da caixa: só uma ganha, sem "marca e relê".
   - **`set --estado em-sessao` não marca mais:** sem posse própria o script recusa. Com a posse, o `set` com
     `--sessao "<a mesma sessão>"` só regrava o destino.
   - **Correção sobre PR que já existe:** `tomar <id> … --correcao`. A lacuna segue `em-pr`, com o PR, e ganha dono
     pelas mesmas 12 h; posse viva de correção quer dizer sessão trabalhando: não abra outra.
   - **Soltar:** a sessão não abriu, ou terminou sem PR: `soltar <id>` (`em-sessao` volta a `aberta`; em correção, só
     a posse sai). A tentativa **continua contando** no item 7.
   - **Posse vencida:** passou de **12 h** sem PR novo. Quem devolve é o `sincronizar`, que a rotina que despacha já
     roda no começo de cada execução: `em-sessao` volta a `aberta` com o destino `posse vencida: <quem> desde <ISO>`,
     a `em-pr` perde a posse de correção, e `em-sessao` com PR aberto sobe a `em-pr` em vez de voltar. A tentativa
     vencida continua contando. A rotina não varre mais à mão. O prazo de 2 dias do item 6 continua sendo o de listar
     como parada.
   - **Marca escrita por cópia antiga** (`--destino "<ferramenta>/<rotina>: [correção ]<sessão> · desde <ISO>"`, ou
     `em-sessao` sem formato nenhum) é lida como posse de 12 h, contada da última entrada do `historico`: o `tomar` a
     respeita e o `sincronizar` a vence.
   - **Limite que o script não fecha sozinho:** cópia anterior à v10 não conhece o `tomar`, e o `set` dela ainda
     marca `em-sessao` por cima de posse viva. A trava vale entre quem roda a v10: por isso o `instalar` do dono
     (cópia global) e worktree atualizada. Daí em diante, script que ficou atrás da cópia global é recusado em
     `tomar` e `set` (`RECUSADO cópia velha`).
   - Spec: itens M1..M7 de `docs/operating-manual/LINHA-CUSTO-TRAVA-LOTE-brief.md`.
9. **Uma trilha, um dono.** Enquanto uma branch de trilha (`integration/<nome>`) estiver sob os turnos da
   maestro, sessão manual não abre nem edita PR dessa trilha. Para assumir à mão: o dono declara a pausa dos turnos,
   e a sessão devolve com o handoff fechado (o que foi empurrado, o que falta, próximo passo).
   Sessão manual 4 h sem push em PR que segura a fila: o turno seguinte assume **a partir do que está no remoto**,
   não mexe na worktree da sessão manual e registra a tomada na fila do dono.

**Prova:** `node scripts/lacunas.mjs list --abertas` mostra a lacuna com id; o relatório traz o id; nenhuma linha
"fora de escopo" de relatório sem id correspondente.

---

## Mapa regra → enforcement

| Regra | O que enforça hoje | Gap conhecido |
|---|---|---|
| OPS-001 | disciplina do agente + este doc sempre referenciado no CLAUDE.md | não é hook automático, e o `revisor-independente` não lê o relatório do executor |
| OPS-002 | disciplina do agente + revisor checa "pergunta aberta explícita" em relatórios | sinais são auto-reportados |
| OPS-003 | CBM-001 já enforça a metade estrutural; revisor rejeita claim comportamental sem fonte. Sub-regra *instrumento que erra em silêncio*: auto-probe barato (o `-v` removeu alguma linha?) executável na hora | prosa livre não é lintável; e o auto-probe é **auto-reportado** — ninguém vê o comando que o agente rodou, só a conclusão. O revisor independente pega isto **apenas** se o relatório colar o comando junto do resultado |
| OPS-004 | item 5 vira artefato obrigatório do relatório (FAIL de forma se ausente) | passos 1–4 são processo, não gate |
| OPS-005 | **probe objetivo** (`gh pr list --state open` — a única OPS com fonte externa, não auto-reportada); estado da fila vira artefato do relatório | o revisor independente **não** vê a fila (revisa um diff, não o estado de PRs do repo) — quem abre a frente é quem conta. O item 7 (fila do lote): `lacunas.mjs pulso` imprime `LOTE <n>/5 · mais velho <d> d · SO-DRENA\|ABERTO` (M5 do BRIEF `LINHA-CUSTO-TRAVA-LOTE`), lendo só a fila do dono, sem GitHub: item que ninguém marcou `RESOLVIDO` continua contando. O script imprime e não recusa despacho: quem entra em só drena é a rotina que lê a linha. O item 8 (próximo passo e responsável) é só texto: quem cumpre são as rotinas do T3, fora do repositório, e nenhum script confere. O item 9 (arquivo quente): `scripts/fila-docs.mjs` imprime `CHEIO`/`VELHO` por arquivo via `gh pr list`; imprime e não recusa, e o merge queue (F3) é DevOps |
| OPS-006 | predicado checável no diff (`git diff --numstat` + caminhos); os dois commits `test:`→`fix:` provam a ordem | a classificação é declarada pelo agente — o veto do dono é o freio |
| OPS-007 | `scripts/lacunas.mjs add` recusa entrada sem `arquivo:linha` e evidência; o maestro roda `sincronizar` (estado ← GitHub), `triar`, `list --paradas` e `list --grupos` a cada ciclo; `add` recusa entrada sem os eixos da matriz ou com `--gravidade`/`--impacto` trocado para a classe; `pulso` mede a meta (P0 + P1 + P2 fiscal) e conta as atrasadas e faz a sessão que registra propor o cartão de dreno quando há meta aberta e nenhum maestro despachou há 1 dia; o resumo do dia lista toda lacuna com destino | o registro é auto-reportado: lacuna que o agente não registra não aparece. Os freios são a 1ª linha `LACUNAS NA CAIXA` e o revisor, que manda o pré-existente à caixa. O dreno depende de o dono iniciar o maestro ou o cartão. O sinal do `pulso` é qualquer `em-sessao` gravado, por qualquer sessão: um despacho fora do maestro também zera o relógio. Itens 7 e 8 (M1..M4 e M7 do BRIEF `LINHA-CUSTO-TRAVA-LOTE`): o `tomar` decide a posse na criação atômica de um arquivo de trava (posse viva de outro sai com 3), conta `despachos` e recusa o 4º (sai com 4, lacuna a `com-dono`); o `set --estado em-sessao` sem posse própria é recusado; o `sincronizar` devolve posse com mais de 12 h; `pulso --rotina linha` imprime `SESSOES HOJE <n>/8`. O que segue no texto: o teto de 8 sessões é só impresso (a rotina é que para); o item "teto de tentativas" na fila do dono é da rotina; cópia anterior à v10 (a global até o `instalar` do dono, e worktree antiga) não conhece a trava e ainda marca por `set`; a recusa de cópia velha só existe da v10 em diante. A conta de tentativas por PR, o "mesmo erro" e a soma das tentativas sem lacuna ao teto de 8 são texto na passagem `turno/correcao-*.md`, conferidos pela própria rotina |

Gaps declarados de propósito (OPS-001 gate 5 aplicado a este próprio doc): a metade auto-reportada
dessas regras só fecha com **review independente** (`reviewer-independence-separate-agent`) — que já é
norma da casa e é o enforcement de última instância de todas as quatro.

## Validação empírica

**Teste de sistema 2026-07-07** (lacuna real do CRM, pipeline orchestrator→implementer→reviewer,
artefatos em `docs/operating-manual/system-test-2026-07-07/` na branch do teste): **9/10** no
scorecard; mutação de controle (handoff sem a seção OPS-001) **reprovada por forma** pelo revisor
de contexto fresco. Achados que viraram patch: P3 (pré-condição de ambiente no tsc do reviewer) e
P4 (seção rotulada obrigatória — o check por artefatos avulsos era satisfazível implicitamente).
Achados com dono externo: P1 (camada não merjada → decisão de merge do PR #44) e P2 (main com 35
erros de server tsc pré-existentes — cliente Prisma stale, task própria). n=1 — prova que o
pipeline *pode* segurar; consistência (pass^k) exige repetição em outras lacunas.
