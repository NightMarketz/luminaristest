# BRIEF — DoR: requisito não funcional no template e gate mecânico no CI

**Nó:** `GOV-AUDITORIA-LACUNAS` · **Lacunas:** `L-20261208-040734-473c` (parte 1) e `L-20261208-040734-8d93` (parte 2)
**Estado:** forks `F-DOR-1..8` **ratificados** na recomendação (dono, 2026-12-08). Nada implementado; a implementação espera o #1538 entrar na `main`.
**Base lida:** branch `feat/dor-gate-sprint1` do #1538 em `e590c34ea` (ainda não está na `main`) e `main` em `9c189a2d1`. Se o #1538 mudar antes de entrar, releia o template e o nó.

## Contexto

O #1538 cria o `docs/operating-manual/DOR-TEMPLATE.md`, mas o template não pede o requisito não funcional com número (uma das 4 camadas da regra do dono de 07/12) e nenhum script ou job o confere.

**Autorização para planejar:** dono, chat desta sessão, 2026-12-08 ("Planeje pela branch"), em resposta à pergunta que suspendia a pré-condição do #1538.
**Autorização para implementar:** dono, chat desta sessão, 2026-12-08: "Ratifico as 8". Pelo `F-DOR-8 (a)`, estende a `autorizacao` do nó, que cobria os Sprints 1 a 3 do plano de 07/12. A fase 1 acrescenta ao campo do nó: `dono, chat, 2026-12-08: ratificação de F-DOR-1..8 — requisito não funcional no DoR e gate mecânico no CI (docs/operating-manual/DOR-GATE-MECANICO-brief.md)`.

## Critérios de aceite (DoR)

1. **Dado** um PR que cria um BRIEF dentro do alcance sem a seção `## Critérios de aceite (DoR)`, **quando** o CI rodar, **então** o check obrigatório `Governance – OPS-001 layer present` falha e nomeia o arquivo — *Verificação:* `node --test` (caso G-17) e prova negativa no CI (caso C-1).
2. **Dado** um BRIEF novo com 3 ou mais critérios válidos, em `Dado / Quando / Então`, checklist binário ou os dois, **quando** o gate rodar, **então** sai com código 0 e imprime a contagem por arquivo — *Verificação:* `node --test` (casos G-3 a G-5 e G-18).
3. **Dado** um BRIEF que já estava na `main` quando o template entrou, **quando** um PR o editar ou renomear, **então** o gate não o reprova — *Verificação:* `node --test` (casos G-19 e G-20).
4. **Dado** que a base ou o commit de corte não podem ser lidos, **quando** o gate rodar, **então** sai com código 2 e nunca passa por omissão — *Verificação:* `node --test` (caso G-23).

- [ ] **Não funcional:** o passo do gate no CI termina em no máximo 30 s, sem `npm ci` e com 0 dependências novas — *Verificação:* duração do passo no run do PR (caso C-1).

## Fora de escopo

- Exigir DoR de BRIEF anterior ao template.
- Julgar a qualidade do critério (palavra vaga, cobertura real de erro e borda): continua com o `revisor-independente`.
- Detectar feature nova que não tem BRIEF nenhum.
- Mudar `.claude/**`, `CLAUDE.md` ou a proteção da branch.
- Os jobs dos Sprints 2 e 3 (#1539, #1540) e o Sprint 4.

## Fatos medidos que o desenho usa

| Fato | Grau | Como foi medido |
|---|---|---|
| Checks obrigatórios da `main`: `Frontend – build`, `Server – typecheck & test`, `Design – no new zinc-`, `Governance – OPS-001 layer present`, `Skill governance – skill-audit run --all`; há merge queue | verificado | `gh api` da proteção e das regras da branch |
| `Scripts – node --test` **não** é obrigatório | verificado | idem |
| PR só com `.md` pula typecheck, testes e build; `governance-presence` roda sempre | verificado | `.github/workflows/ci.yml` |
| 217 arquivos com `brief` e 10 só com `spec` no nome, sob `docs/` (sem `docs/plano/decisoes/`) | verificado | `git ls-tree origin/main` |
| 7 BRIEFs ainda fora da `main`, dentro do alcance, em 6 PRs abertos: #1424, #1426, #1436, #1457 (2), #1525, #1532 | verificado | API de arquivos de cada PR aberto, 2026-12-08 |
| `scripts/dor-gate.mjs` novo não cairia em nenhuma linha vermelha da `classe-risco` | verificado | lista `VERMELHO` do script |

## Checklist de comportamentos

### Parte 1 — template (`L-…-473c`), vem primeiro

- **T-1.** A regra 1 do template nomeia as 4 camadas: (1) caminho feliz; (2) negativos e bordas, citando falha externa, vazio, repetição/idempotência e permissão; (3) requisito não funcional **com número**; (4) fora de escopo declarado.
- **T-2.** O bloco copiável ganha a linha do requisito não funcional **dentro** de `## Critérios de aceite (DoR)` (contrato §1). A forma "não se aplica" depende de `F-DOR-5`.
- **T-3.** A regra 3 passa a listar `node --test` entre as camadas de verificação, para BRIEF cujo alvo é script de processo. Hoje a lista só tem camadas de `server/` e `my-app/`.
- **T-4.** O limite de 3 critérios continua; o item não funcional conta como critério.

### Parte 2 — gate (`L-…-8d93`)

- **G-A.** `scripts/dor-gate.mjs`, só módulos do Node, com as funções puras do contrato §2 e a CLI do §3.
- **G-B.** Alvo = arquivo `.md` sob `docs/`, fora de `docs/plano/decisoes/`, cujo nome casa o padrão de `F-DOR-2`.
- **G-C.** Alcance = o alvo **não existia** no commit de corte (o squash do #1538 na `main`). Renomeação detectada pelo git a partir de arquivo que existia no corte fica fora.
- **G-D.** Só é julgado o alvo que o PR cria, edita ou renomeia (`F-DOR-6`).
- **G-E.** Reprova quando falta a seção ou há menos de 3 critérios válidos (contrato §4).
- **G-F.** Placeholder do template não conta como critério; a lista de placeholders é lida do próprio `DOR-TEMPLATE.md`, sem cópia no script.
- **G-G.** Verificações além da contagem conforme `F-DOR-4`; dispensa declarada conforme `F-DOR-3`.
- **G-H.** Passo novo no job `governance-presence`, em `pull_request` e `merge_group` (contrato §5).
- **G-I.** `scripts/dor-gate*` entra na `classe-risco` conforme `F-DOR-7`, com o caso no `classe-risco.test.mjs`.
- **G-J.** O template ganha uma frase na seção de alcance apontando o script como a conferência mecânica.

## Contratos

### §1 Linha nova do template

```markdown
- [ ] **Não funcional:** [métrica] [≤ | ≥ | =] [número] [unidade], medido em [onde/como] — *Verificação:* [...]
<!-- Nada não funcional se aplica? Troque a linha acima por: **Não funcional:** não se aplica — [motivo] -->
```

### §2 Funções puras

```ts
const CORTE: string;                       // sha do squash do #1538 na main; preenchido na implementação
function ehAlvo(caminho: string): boolean; // G-B
function placeholdersDoTemplate(template: string): string[]; // os `[...]` do bloco ```markdown
function avaliar(texto: string, placeholders: string[]): {
  ok: boolean;
  criterios: number;                       // só os válidos
  motivos: string[];                       // vazio se ok
  dispensa: { tipo: 'correcao' | 'refatoracao' | 'documental' | 'bump'; motivo: string } | null;
};
```

### §3 CLI

```text
node scripts/dor-gate.mjs --base <ref> [--corte <sha>]   julga o que HEAD mudou contra <ref>
node scripts/dor-gate.mjs --arquivo <caminho...>         julga arquivos locais, sem olhar alcance
saída 0 = passou ou nada a julgar · 1 = reprovado · 2 = uso errado ou base/corte/template ilegível
reprovação: uma linha `::error file=<caminho>::<motivo>` por motivo
```

`--corte` existe para o teste; o passo do CI não o passa (guarda no caso G-25).

Os dois diffs: `git diff --name-status -M -l0 <corte> HEAD -- docs` (o que nasceu depois do corte) e o mesmo contra `<base>` (o que o PR mudou). O alvo julgado é a interseção.

### §4 O que é um critério válido

1. Texto normalizado (NFC, LF); blocos cercados e comentários HTML são ignorados.
2. Seção: `## Critérios de aceite (DoR)`, com ou sem numeração (`## 3. …`), até o próximo `#` ou `##`.
3. Item: linha de lista sem recuo, mais as linhas recuadas abaixo dela.
4. Válido: checklist (`- [ ]` ou `- [x]` com texto) **ou** item com `Dado` (ou `Dada`, `Dados`, `Dadas`) … `quando` … `então`, nessa ordem.
5. Inválido: contém placeholder do template, ou o texto é só `...`, `TBD`, `TODO` ou `a definir`.
6. Item numerado sem `Dado/quando/então` e marcador simples sem caixa não contam.

### §5 Passo do CI (job `governance-presence`, com `fetch-depth: 2` no checkout)

```yaml
- name: DoR em BRIEF novo
  if: github.event_name == 'pull_request' || github.event_name == 'merge_group'
  shell: bash
  run: |
    set -euo pipefail
    if [ "${GITHUB_EVENT_NAME}" = "merge_group" ]; then
      BASE_REF=$(node -p "require(process.env.GITHUB_EVENT_PATH).merge_group.base_ref.replace(/^refs\/heads\//, '')")
      git fetch --no-tags --depth=1 origin "refs/heads/${BASE_REF}"
      BASE=$(git rev-parse FETCH_HEAD)
    else
      BASE=$(git rev-parse HEAD^1)
    fi
    git fetch --no-tags --depth=1 origin "$(node -p "import('./scripts/dor-gate.mjs').then(m => m.CORTE)")"
    node scripts/dor-gate.mjs --base "${BASE}"
```

A leitura de `CORTE` no `fetch` é esboço: a implementação pode expor `--imprime-corte`. Buscar um commit por sha no GitHub é **inferido**; o run do PR confirma.

### Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | BRIEF anterior ao corte fica fora, inclusive emenda escrita dentro dele (limite declarado). |
| Repetição | Só lê; a mesma entrada dá a mesma saída. |
| Concorrência | Sem estado. A merge queue roda o gate sobre a árvore combinada. |
| Uso errado | Sem `--base` e sem `--arquivo`, ref inexistente, corte ilegível ou arquivo inexistente: saída 2. |
| Quem pode | CI com `contents: read`; local, qualquer um. Não escreve nada. |
| Contagem | Critérios válidos por arquivo; nada se acumula entre arquivos ou PRs. |
| Recusa × impresso | Recusa: seção, 3 critérios e o que `F-DOR-4` ligar. Só impresso: contagem e dispensa usada. |
| Efeito ao lado | Nenhum arquivo gerado. |
| Formato gravado | O título da seção, a linha `**Não funcional:**` e a linha `DoR: dispensado` são lidos pelo gate e pelo revisor. |
| Renomeação | Reescrita com menos de 50% de semelhança vira arquivo novo (julgado). Cópia de BRIEF antigo apagando o original passa como renomeação (limite declarado). |

## Casos de teste (`scripts/dor-gate.test.mjs`)

Casos que dependem de fork seguem o caminho ratificado.

| Caso | Entrada | Esperado |
|---|---|---|
| G-1 | BRIEF sem a seção | reprova (**prova negativa**) |
| G-2 | seção com 2 critérios | reprova |
| G-3 | 3 `Dado / Quando / Então` | passa |
| G-4 | 3 itens de checklist | passa |
| G-5 | mistura dos dois | passa |
| G-6 | 3 itens numerados sem `Dado/quando/então` | reprova |
| G-7 | 3 marcadores sem caixa | reprova |
| G-8 | bloco copiável do template **real**, sem preencher | reprova |
| G-9 | seção só dentro de bloco cercado ou comentário | reprova |
| G-10 | critério quebrado em sublinhas | conta |
| G-11 | título numerado, CRLF, acento decomposto | passa |
| G-12 | `###` ou título com outro texto | reprova |
| G-13 | não funcional sem número; com número; "não se aplica" com e sem motivo | reprova; passa; passa; reprova |
| G-14 | sem `## Fora de escopo` ou com a seção vazia | reprova |
| G-15 | dispensa com tipo válido e motivo; tipo fora da lista; sem motivo | passa; reprova; reprova |
| G-16 | tabela de nomes: `X-brief.md`, `BRIEF-X.md`, `X-brief-2026-01-01.md`, `X-spec.md`, `debrief.md`, decisão em `docs/plano/decisoes/` | alvo; alvo; alvo; alvo; não; não |
| G-17 | repositório temporário: PR cria BRIEF ruim | saída 1 com o caminho (**prova negativa**) |
| G-18 | o mesmo, depois de preencher a seção | saída 0 |
| G-19 | BRIEF que existia no corte é editado | saída 0 |
| G-20 | BRIEF que existia no corte é renomeado | saída 0 |
| G-21 | BRIEF ruim já na base, não tocado pelo PR | saída 0 |
| G-22 | PR remove a seção de um BRIEF novo | saída 1 |
| G-23 | sem argumento; ref inexistente; corte inexistente | saída 2 |
| G-24 | PR sem nenhum alvo | saída 0 |
| G-25 | `ci.yml` real: o passo existe em `governance-presence` e não passa `--corte` | passa |
| C-1 | **prova negativa no CI:** no PR do gate, um commit temporário cria um BRIEF sem a seção; o check obrigatório fica vermelho; o commit seguinte o remove e o check volta a verde. Os dois links de run e a duração do passo vão no corpo do PR. | vermelho → verde |
| C-2 | este BRIEF passa no próprio gate: `node scripts/dor-gate.mjs --arquivo docs/operating-manual/DOR-GATE-MECANICO-brief.md` | saída 0 |

Os testes rodam em `Scripts – node --test`, que não é obrigatório; o que bloqueia o merge é o passo no `governance-presence`.

## Fases

Um PR para a `main`, 2 commits na ordem pedida; não precisa de `integration/<slug>`.

| Fase | Itens | O que a revisão prova | Handoff |
|---|---|---|---|
| 1 | T-1 a T-4, mais `autorizacao`, `write_set` e link deste BRIEF no nó | as 4 camadas estão no template e o bloco copiável as traz | commit 1 |
| 2 | G-A a G-J, casos G-1 a G-25, C-1 e C-2 | gate vermelho sem a seção e verde com ela, no CI real | corpo do PR |

## Forks — ratificados

Dono, 2026-12-08: "Ratifico as 8". Em cada linha vale o caminho em negrito.

| Fork | Pergunta | Caminhos | Ratificado e motivo |
|---|---|---|---|
| **F-DOR-1** | Os 7 BRIEFs abertos hoje (6 PRs) entram na regra? | (a) sim: cada PR acrescenta a seção antes de entrar; (b) lista única de dispensados no script | **(a)**. É o texto do template ("não estava na `main`"). Custo: 7 arquivos. |
| **F-DOR-2** | Que nomes o gate julga? | (a) só `brief`; (b) `brief` e `spec` | **(b)**. O template diz "BRIEF/spec" e (a) deixa escapar quem nomear `-spec.md`. A tarefa citou só BRIEF. |
| **F-DOR-3** | Como tratar as exceções do template (correção, refatoração, documento, bump)? | (a) sem saída: todo alvo precisa da seção; (b) linha `DoR: dispensado — <correcao\|refatoracao\|documental\|bump> — <motivo>`, impressa no log | **(b)**. Sem ela o gate reprova o que o template isenta; o revisor confere se o motivo é verdadeiro. |
| **F-DOR-4** | O que o gate recusa? | (a) seção com 3 critérios; (b) (a) + linha não funcional + `## Fora de escopo` com item; (c) (b) + `Verificação:` por critério e detecção de caso de erro | **(b)**. Sem isso as camadas da parte 1 voltam a ser só texto. (c) exige adivinhar o que é caso de erro. |
| **F-DOR-5** | Existe "não funcional: não se aplica"? | (a) sim, com motivo escrito; (b) todo BRIEF traz número | **(a)**. (b) convida a inventar número. |
| **F-DOR-6** | O que o gate varre? | (a) só o que o PR muda; (b) todo alvo da árvore | **(a)**. Em (b), um BRIEF ruim que já esteja na `main` deixa vermelho todo PR. |
| **F-DOR-7** | Classe de merge do script do gate | (a) vermelho, entra com PASS do revisor (como `baseline-so-encolhe`); (b) vermelho e `LOTE_DURO` (só o dono); (c) não listar | **(a)**. Em (c) um PR pode afrouxar o gate como verde. O PR de implementação já vai ao lote por tocar `.github/**`. |
| **F-DOR-8** | A implementação está autorizada pelo nó? | (a) a ratificação deste BRIEF estende a `autorizacao` do `GOV-AUDITORIA-LACUNAS`; (b) nó próprio | **(a)**. O gate é o mesmo item de auditoria. |

## Pendente de validação externa

Nada: não há regra contábil, fiscal ou legal.

## Insumos ausentes

- Sha de `CORTE`: só existe depois que o #1538 entrar na `main`.

## Achados fora de escopo

- `Scripts – node --test` não é check obrigatório, então um teste vermelho de gate de processo (`classe-risco`, `lacunas`) não barra o merge no GitHub: `L-20261208-042349-2866` (caiu na caixa de expansão).

## Dependências de merge

- #1538 · antes · template e nó não existem na `main` e `CORTE` fica sem valor.
- #1516 (mexe em `scripts/classe-risco*`) · antes · conflito no mesmo arquivo do item G-I.
- #1539, #1535 e #1458 (mexem em `ci.yml`) · sem ordem fixa · rebase do que entrar por último.
- #1424, #1426, #1436, #1457, #1525, #1532 · logo depois (com `F-DOR-1 a`) · ficam vermelhos na merge queue sem a seção.

## Write-set

| Fase | Arquivos |
|---|---|
| 1 | `docs/operating-manual/DOR-TEMPLATE.md`, `docs/plano/nos/GOV-AUDITORIA-LACUNAS.md` |
| 2 | `scripts/dor-gate.mjs`, `scripts/dor-gate.test.mjs`, `scripts/classe-risco.mjs`, `scripts/classe-risco.test.mjs`, `.github/workflows/ci.yml`, `docs/operating-manual/DOR-TEMPLATE.md` |

Choke points da PAR-001: nenhum. O `write_set` do nó **não** foi gravado por esta sessão porque a nota ainda não está na `main`; é o primeiro item da fase 1.
