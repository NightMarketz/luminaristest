# Fila de PR de documento: regras anti-engarrafamento

Nó do plano: [`GOV-FILA-DOCS`](../plano/nos/GOV-FILA-DOCS.md). Item 9 do OPS-005 em
`.claude/skills/_OPERATING-GATES.md` aponta para cá. Em divergência com uma decisão `D-…` do dono, vale a decisão.

## Por que existe

Os PRs de documento travam por **conflito**, não por revisão. Poucos arquivos comuns são editados por quase todo PR;
cada merge envelhece todos os outros. Tocados em `origin/main` nos últimos 30 dias (`git log --since=30.days --name-only`,
medido em 2026-12-09):

| Arquivo quente | Commits/30 d |
|---|---|
| `CLAUDE.md` | 24 |
| `docs/operating-manual/GAP-MAP.md` | 24 |
| `.claude/prompts/maestro.md` | 19 |
| `.claude/skills/_OPERATING-GATES.md` | 12 |
| `scripts/lacunas.mjs` (linha `VERSAO`) | 10 |
| `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md` | 9 |
| `.claude/skills/sessao-feature/SKILL.md` | 9 |

A lista é a de referência; o `scripts/fila-docs.mjs` usa a mesma (constante `QUENTES`). Arquivo que passar de
8 commits/30 d entra aqui no próximo PR do nó.

## Regras

1. **WIP 1 por arquivo quente, por ramo de destino.** No máximo **1 PR aberto, fora de draft, por arquivo quente
   e por ramo de destino** (`baseRefName`). PR para `integration/*` não ocupa a vaga da `main`, porque não conflita
   com ela até o ramo de integração landar. Quem vai abrir o segundo para o mesmo destino espera o primeiro landar,
   entra no PR existente (com o dono do PR) ou abre em draft. Se a fila crescer, rode o `consolidar-docs` (seção abaixo)
   antes de culpar a regra: em 2026-12-09, os 7 PRs CLEAN da `main` juntavam com 0 conflito, só faltava merge.
2. **TTL: 48 h ou 20 commits atrás.** PR que toca arquivo quente e passou de 48 h aberto ou de 20 commits atrás de
   `main` é **atualizado (rebase) ou listado em "consertar ou fechar"**. Fechar, só com o dono (OPS-005 item 8).
   O contador mede só a idade; "commits atrás" é manual: `git rev-list --count <branch>..origin/main`.
3. **(Revogada em 11/12 pela `D-2026-12-11-FILA-E-FICHA-DE-PR` §2: pilha é proibida.)** **Pilha só com base declarada.** PR empilhado diz na descrição `Base: #<n>` e aponta a branch base para o PR
   de baixo. Sem isso, não se empilha.
4. **Doc separado de código.** Texto de regra, prompt ou skill não viaja dentro de PR de feature. A feature leva só a
   linha mínima que ela precisa (ex.: o bump de `VERSAO`); o resto vai num PR de doc próprio, pequeno.
5. **Rebase cedo, não no fim.** Antes de pedir revisão e logo depois de qualquer merge que toque o mesmo arquivo
   quente. Conflito de 1 linha resolvido hoje não vira conflito de 40 linhas na sexta.
6. **Arquivo comum: acrescentar no fim da seção, não no meio.** Linha nova de índice, ADR ou tabela vai no fim do
   bloco a que pertence; nunca reordene nem reformate linhas vizinhas no mesmo PR.
7. **`VERSAO` de `scripts/lacunas.mjs` é monotônica.** O `instalar()` recusa rebaixar e o M7 recusa `tomar`/`set`
   com cópia velha, então hash não serve. Em conflito: **`VERSAO = max(base, PR) + 1`**, feito no último rebase
   antes do merge; os testes de `lacunas.test.mjs` usam `VERSAO±1` e não mudam.
8. **Quem abre conta.** Antes de abrir PR que toca arquivo quente, rode `node scripts/fila-docs.mjs` (só lê,
   via `gh pr list`) e cite a linha do arquivo no relatório. Saída `OCUPADO` (a vaga já tem
   dono) ou `CHEIO` (já passou do limite) no arquivo = não abre fora de draft.
   O contador conta só os PRs para `main`; para outro destino, use `--base integration/<x>`.

## Consolidar vários PRs de uma vez (`scripts/consolidar-docs.mjs`)

Simula a junção de N PRs, em ordem crescente de número, sobre a base, e escreve numa pasta os arquivos já juntados
e um `RELATORIO.md`. Assim não é preciso rebasear cada PR a cada merge.

```
node scripts/consolidar-docs.mjs --prs 1539,1540,1545 [--base origin/main] [--out <pasta>] [--files a,b]
```

- **Só lê o git.** Busca `pull/N/head` em `refs/consolidar/N`, apaga essas refs na saída, e escreve só em `--out` (sem ele, numa pasta nova na pasta temporária do sistema, mostrada no fim). Não mexe em ramo, índice nem
  worktree, e não abre PR. Sai com `0` se ficou LIMPO, `1` se ficou PENDENTE e `2` se não deu para rodar: `--out`
  que já tem arquivos (o script nunca apaga a pasta), `--files` com caminho que nenhum PR muda,
  nome de arquivo com `\` ou `:` (o Windows não grava), ou PR, ref ou base que o git não acha.
- **Exclusão e rename** saem no relatório com a nota `apagado`. Ao montar o PR, apague esses arquivos à mão.
- **Resolve sozinho** (o relatório conta cada caso):
  - **união**: só em `.md` que já existia na base, quando os dois lados só acrescentaram no mesmo ponto (regra 6) um
    destes dois casos. Ficam os dois acréscimos; o bloco ou item idêntico entra uma vez só.
    - itens soltos do mesmo tipo (marcador, número ou linha de tabela), sem recuo nem texto junto;
    - seções inteiras que começam em título `#` do mesmo nível, sem linha de texto em comum.
  - **VERSAO**: os dois lados subiram `VERSAO` a partir da mesma base. O resultado é `max + 1`, mesmo quando os dois
    escreveram o mesmo número e o git juntou "limpo" (regra 7).
- **Não resolve**: todo o resto vai para decisão humana, e o script não junta os PRs seguintes por cima desse arquivo.
  - Com marcadores `<<<<<<<` no arquivo: a mesma linha reescrita dos dois lados, item de um lado e seção do outro,
    subitem, linha de tabela com a mesma 1ª célula, a mesma linha de texto em duas seções (ex.: `- Resultado: PASS`),
    o mesmo item com a caixa `[ ]`/`[x]` diferente, trecho dentro de bloco de código, comentário ou frontmatter (ou
    depois de um que o script não sabe se fechou, como cerca com recuo, em item ou em citação), e arquivo criado nos dois lados com texto diferente.
    Se o próprio texto já tem uma linha como `=======`, os marcadores saem mais longos que ela.
  - **Sem marcador**, só com a nota no `RELATORIO.md`: arquivo apagado de um lado e mudado do outro, binário, link
    simbólico, submódulo ou texto fora de UTF-8, e nome que não cabe ao lado de outro (só muda maiúscula, ou é pasta
    no outro PR).
- **Limites:**
  - A união é textual. Confira a numeração de itens e títulos, a ordem das linhas de tabela e itens que se
    contradizem com outras palavras (`prazo 24h` e `prazo 72h` ficam os dois). A 1ª célula é comparada como está escrita: `X` e `**X**` são
    linhas diferentes.
  - LIMPO quer dizer "sem conflito de texto". O que o próprio git junta sem conflito não é conferido: pode repetir
    linha ou deixar um item sob outra seção. Leia o diff do resultado.
  - A base é a cópia local. O relatório mostra o commit e a data dela; rode `git fetch origin` antes.
  - Só o texto é gravado: mudança de permissão de execução não aparece.
  - Em `docs/plano/decisoes/D-*.md`, união não dispensa o dono.
  - O botão de merge do GitHub não usa este script nem merge driver. O resultado vira **um PR consolidado**, aberto
    por quem tem permissão, que fecha os originais com o dono (OPS-005 item 8).

## O que fica fora do repositório (dono / DevOps / rotina)

- CODEOWNERS e merge queue/auto-merge para PR só de doc: DevOps (fase F3 do nó).
- Varredura diária de PRs envelhecidos (rebase ou "consertar ou fechar"): rotina do CI Fixer (fase F4 do nó).
- Quebra de `maestro.md`, `_OPERATING-GATES.md` e `CLAUDE.md` em índice + arquivos por regra: fase F2, com OK do dono.
