# BRIEF — grupo da caixa em `scripts/lacunas.mjs` (dreno de 12/12/2026)

- **Sessão:** `sessao-planejamento` do grupo, seguida da `sessao-feature` no mesmo ciclo (maestro §3b; "dono, chat, 21/11:
  BRIEF de grupo sem fork — 'Sim, executa'").
- **Autorização:** [D-2026-11-11-LACUNA-VAI-AO-MAESTRO](../plano/decisoes/D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md) e a emenda
  de 21/11 (grupos); dreno de 12/12 (8 lacunas P1 atrasadas no próprio script da caixa, e o passo 0 quebrado pelo #1384).
- **Regras que este BRIEF não muda:** [D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE](../plano/decisoes/D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md),
  o [BRIEF LINHA-CUSTO-TRAVA-LOTE](LINHA-CUSTO-TRAVA-LOTE-brief.md) (M1..M7, códigos de saída 0/3/4) e a OPS-005/007 de
  `.claude/skills/_OPERATING-GATES.md`.
- **Alcance:** só `scripts/lacunas.mjs` e `scripts/lacunas.test.mjs`. VERSAO 16 → 17 (uma subida para o PR inteiro).

## Lacunas do grupo e destino

| Lacuna | O quê (resumo) | Destino |
|---|---|---|
| L-20261210-122217-aa18 (carona, fora da meta) | `sincronizar` morre com exit 1 quando `gh pr diff --name-only` responde HTTP 406 (PR com mais de 300 arquivos; hoje o #1384) | item 1 |
| L-20261204-002313-1471 | `sincronizar` resolve lacuna de PR mergeado em `integration/*`, com a correção ainda fora da main | item 2 |
| L-20261202-162828-cc5b | `sincronizar` não olha `com-dono`: a que foi ao dono pelo teto com PR aberto não resolve quando o PR mergeia | item 3 |
| L-20261202-162830-8d63 | `set`, `classificar`, `soltar` (e `tipar`/`reescrever`) leem, mudam e regravam sem trava: escrita concorrente se perde | item 4 |
| L-20261126-204449-dff4 | classe `gate` com dois sentidos: teste/CI registrado como `gate` vai ao dono pelo `triar` | item 5 |
| L-20261203-170013-23fa | editar o script (e, com o harness, o `limits.json`) sem subir VERSAO deixa cópia global e repo com regras diferentes, sem aviso | item 6 |
| L-20261202-162829-1e2c | a recusa de cópia velha (M7) depende da cópia global; worktree atrás da main não é recusada se o dono não rodou `instalar` | item 7 |
| L-20261202-163405-6dfc | teto de 8 sessões/dia e SO-DRENA só impressos: o `tomar` não recusa | **fork de processo → pergunta do dia** |
| L-20261202-162826-83de | LOTE conta `aprovar-merge` de PR já mergeado | **fork de processo → pergunta do dia** |

**Por que 6dfc e 83de são fork.** O texto vigente da OPS-005 (`_OPERATING-GATES.md`, tabela final) decide o contrário do
que a lacuna pede: "O script imprime e não recusa despacho: quem entra em só drena é a rotina que lê a linha" e "lendo só a
fila do dono, sem GitHub: item que ninguém marcou `RESOLVIDO` continua contando". Trocar isso é mudar regra de processo
escrita, não implementar a regra; e as duas lacunas foram registradas como "a ratificar" / "Decidir". Vão à fila do dono
(`fork`, `fila-processo`) com a opção recomendada; a execução espera a resposta. Recomendação dada lá: fechar o 83de antes
do 6dfc (recusa mecânica por SO-DRENA com item velho na conta pararia a Linha sem motivo).

## Checklist (um commit por lacuna, trailer `Lacuna: <id>`)

1. **aa18 — 406 do `gh pr diff`.** `arquivosDoPr` passa a ser a função exportada `arquivosDoPrPorGh(n, gh)`: tenta
   `gh pr diff <n> --name-only`; se o erro traz `HTTP 406` (ou "maximum number of files"), cai em
   `gh api --paginate repos/{owner}/{repo}/pulls/<n>/files --jq .[].filename`. Outro erro, ou falha também no fallback,
   continua derrubando o comando (ruidoso, como hoje).
2. **1471 — base do PR.** A lista pedida ao `gh` traz `baseRefName` e `mergeCommit`. PR mergeado conta como "na main" quando
   a base é a principal (`gh repo view` → `defaultBranchRef`, padrão `main`), quando o commit do merge já é ancestral de
   `origin/<principal>` (`git merge-base --is-ancestor`), ou quando um commit de integração da main o cita (`integrados`,
   como hoje). Mergeado fora da main: `em-pr` fica `em-pr`; `em-sessao` sobe a `em-pr` com o destino "PR #n mergeado em
   <base>, fora da main (sincronizar)"; `aberta` não vai a `conferir`. Sai na lista nova `foraDaMain`, que a CLI imprime
   (`branch longa: <id> · PR #n em <base>`). Lista de PR sem `baseRefName` (teste antigo, gh antigo) = principal.
3. **cc5b — `com-dono` com PR.** O `sincronizar` passa a olhar a `com-dono` cujo `pr` aparece no histórico dela num `em-pr`
   (o PR foi aberto para corrigi-la; o `pr` de nascença, como o da 6dfc, não conta). PR mergeado na main que toca o arquivo
   → `resolvida`; mergeado sem tocar → `conferir`; aberto ou fechado → nada (a lacuna segue do dono).
4. **8d63 — trava do registro.** `comTrava(dir, id, fn)`: cria `<id>.trava` com `wx`, tenta de novo por até 10 s, apaga
   trava com mais de 30 s (processo que morreu) e sempre a remove no fim. Entram nela: `mudar`, `classificar`, `soltar`,
   `tipar`, `reescrever`, a fase de gravação do `tomar` (releitura → gravação) e a devolução por posse vencida do
   `sincronizar` (que relê a lacuna dentro da trava). O nome não termina em `.json` nem em `.posse`: versão antiga não o vê.
5. **dff4 — `gate` é só humano ou dado externo.** `add --classe gate` e `set --classe gate` exigem
   `--destrava "<pessoa, órgão ou dado externo>"` (gravado em `destrava`); valor que começa por gate automático
   (`tsc`, `lint`, `eslint`, `jest`, `vitest`, `teste`, `test`, `CI`, `check:arch`, `build`) é recusado com a mensagem
   "gate automático quebrado é defeito ou debito". O `triar` põe o `destrava` no destino; `gate` legado sem o campo segue
   indo ao dono, com "(sem --destrava: confira se não é gate automático)".
6. **23fa — mesma VERSAO, conteúdo diferente.** `impressaoDe(script)` = sha256 do script (fim de linha normalizado) mais o
   `limits.json` do lado quando existe (no repo, `harness/limits.json`; na cópia global, `limits.json` ao lado — a regra que
   o #1582 traz). Cópia global na mesma VERSAO e com impressão diferente → aviso no stderr ("mudou sem subir VERSAO").
   `instalar` copia também o `limits.json`, se existir.
7. **1e2c — carimbo da caixa.** Arquivo `<caixa>/_versao`. `tomar` e `set` recusam (exit 1, "RECUSADO cópia velha: a caixa
   já foi escrita pela v<n>") quando o carimbo é maior que VERSAO; depois de rodar, gravam VERSAO no carimbo se ela for maior
   que o carimbo **e** não passar da VERSAO de `origin/main` (versão publicada; `git show origin/main:scripts/lacunas.mjs`).
   Script de branch em desenvolvimento, à frente da main, não carimba — assim ninguém trava a caixa com versão que não
   mergeou. `$LACUNAS_VERSAO_PUBLICADA` troca a versão publicada (teste).

## Critérios de aceite (DoR)

- **AC1 (aa18).** Dado um `gh` falso cujo `pr diff` lança erro com `HTTP 406`, quando `arquivosDoPrPorGh('1384', gh)` roda,
  então devolve os arquivos do `gh api --paginate …/pulls/1384/files`; dado um erro sem 406, então o erro sobe.
- **AC2 (1471).** Dada lacuna `em-pr` com PR `MERGED` de base `integration/x`, quando o `sincronizar` roda sem o PR em
  `integrados` nem na main, então ela segue `em-pr` e aparece em `foraDaMain`; com `chegouNaMain` verdadeiro, então resolve.
- **AC3 (cc5b).** Dada lacuna `com-dono` (teto) cujo histórico tem `em-pr` com o PR 30, quando o PR 30 mergeia na main
  tocando o arquivo, então ela fica `resolvida`; dada `com-dono` com `pr` só de nascença, então nada muda.
- **AC4 (8d63).** Dados dois processos que, na mesma lacuna, fazem 15 `mudar` e 15 `classificar` ao mesmo tempo, então o
  registro final tem as 15 entradas novas no `historico` e as 15 em `classificacoes`; trava com mais de 30 s não prende.
- **AC5 (dff4).** `add --classe gate` sem `--destrava` → erro; com `--destrava "CI"` → erro; com `--destrava "contador"` →
  entra e o `triar` leva o texto ao destino.
- **AC6 (23fa).** Cópia global com a mesma VERSAO e uma linha diferente → `list` avisa no stderr e sai com 0; cópia igual →
  sem aviso.
- **AC7 (1e2c).** Carimbo `18` e script na v17 → `set` e `tomar` saem com 1 e "RECUSADO cópia velha"; `list` e `add` seguem.
  Versão publicada 16 e script na v17 → o `set` roda e o carimbo não muda; versão publicada 17 → o carimbo vira 17.
- **Não funcional:** teste da trava (AC4) ≤ 20 s e `node --test scripts/lacunas*.test.mjs` com 0 falhas, medido no CI do
  PR e localmente; trava com mais de 30 s não prende o registro — *Verificação:* `node --test` sobre `scripts/lacunas.test.mjs`
  (regra 3 do `DOR-TEMPLATE.md`).

## Fora de escopo

- L-20261202-163405-6dfc (teto de 8 sessões/dia e SO-DRENA no `tomar`) e L-20261202-162826-83de (LOTE conta `aprovar-merge`
  de PR já mergeado): fork de processo, vão à fila do dono; a execução espera a resposta.
- Mudar OPS-005, `maestro.md` ou a skill da fila.
- Tocar `integration/harness` ou o #1582 (o `limits.json` entra só pela leitura opcional do item 6).
- Recusa nova no `tomar` além do item 7.

## Contratos

```js
export function arquivosDoPrPorGh(n: string, gh: (args: string[]) => string): string[]
export function sincronizar(dir, { prs, arquivosDoPr, integrados?, principal? = 'main', chegouNaMain? = (n, p) => false, simular?, agora? })
  // prs: Map<string, { state, mergedAt?, baseRefName?, mergeCommit?: { oid } }>
  // retorno ganha foraDaMain: { id, pr, base }[]
export function comTrava<T>(dir: string, id: string, fn: () => T, { esperaMs? = 10_000, velhaMs? = 30_000 }?): T
export function impressaoDe(arquivoScript: string): string            // sha256 hex
export function carimboDaCaixa(dir): number                            // 0 sem carimbo
export function recusarCaixaMaisNova(dir, cmd): void                    // lança Recusa(1)
export function carimbar(dir, versaoPublicada: number): void
// adicionar/mudar: campo `destrava` (string) obrigatório com classe gate
```

## Write-set

`scripts/lacunas.mjs` · `scripts/lacunas.test.mjs` · este BRIEF. Choke points: nenhum.

## Ficha (PR deste grupo)

| Campo | Valor |
|---|---|
| Branch | `claude/cool-thompson-693118` |
| Destino | `main` |
| Sobreposição | #1582 (integração do harness) toca `scripts/lacunas.mjs` em versão v11; quem resolve o conflito dele mantém as duas intenções. Nenhum outro aberto (`fila-docs`: `OK 0/1 scripts/lacunas.mjs`) |
| Dependências | nenhuma |
| Tamanho | 3 arquivos, ~650 linhas |
| Aprovação | pela `classe-risco` (script de processo, sem código de aplicação) |
| Depois de pronto | o dono roda `node scripts/lacunas.mjs instalar` da main (v17); `sincronizar` volta a fechar a rodada com o #1384 |
| Se der errado | `git revert <sha do squash>`; o carimbo `_versao` na caixa pode ser apagado à mão (arquivo solto) |
