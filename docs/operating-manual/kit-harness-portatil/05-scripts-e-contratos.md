# 05 — Scripts: contrato de CLI, o que copiar e o que reescrever

> Regra de portabilidade: **um script por responsabilidade, saída legível por máquina e por humano, exit code que significa algo.**
> Cada script tem teste ao lado (`*.test.mjs`, `node --test`). Doc que cita script que não existe no repo é bug (o BRIEF da cerca de execução achou exatamente isso em 22/09: o doc descrevia um harness que só vivia numa máquina). **[V]**

## 0. Veredito de portabilidade

| Script | Tamanho | Citações ao Luminaris (contagem de `luminaris\|server/\|my-app`) | Veredito |
|---|---|---|---|
| `lacunas.mjs` | 70 KB | 6 | **copiar** e trocar prefixo de env e caminho do doc. Já foi desenhado para servir "a qualquer outro repositório git da máquina" via `instalar` (cópia global em `~/.claude/tools/lacunas/`, caixa no `.git` de cada repo) |
| `dor-gate.mjs` | 13,6 KB | 0 | **copiar como está**; troque o caminho do template e o commit de corte |
| `heavy-slot.cjs` | 9,6 KB | 7 (nomes de env) | **copiar**; renomeie `LUMINARIS_HEAVY_*` |
| `worktree-deps.mjs` | 5,7 KB | 8 | **copiar**; ajuste o gerador de cliente do ORM e a topologia de workspaces |
| `plano-vault.mjs` | — | domínios fixos (`contabil/financeiro/fiscal`) | **copiar** e troque a lista `DOMINIOS` |
| `paralelo.mjs` | — | lê choke points da tabela PAR-001 do contrato | **copiar** com o seu `_PARALLELIZATION-CONTRACT.md` |
| `classe-risco.mjs` | 33 KB | **131** (a lista `VERMELHO`) | **reescrever a lista**; a mecânica (glob → motivo → verde/vermelho) é genérica |
| `skill-audit` | — | depende do grafo de código (`codebase-memory`) | **opcional**; só faz sentido se você tiver skills geradoras e um grafo |
| `smoke-migration-gate`, `debt-ledger-check` | — | específicos do stack | **reescrever** (ver §8) |

Contagens e tamanhos **[V]** (`wc -c`, `grep -c`); veredito **[I]**.

---

## 1. `lacunas` — a fila de lacunas **[V]**

(Exit codes de `tomar` e `soltar` e as recusas vêm do cabeçalho do script **[V]**; exit de `add`/`set` em falha é **[I]** — o cabeçalho diz "recusa", não o número.)
**Armazenamento:** `<git-common-dir>/lacunas/<id>.json`, um arquivo por lacuna criado com `wx` (atômico; sessões paralelas não colidem). Nunca versionado. `$…_LACUNAS_DIR` troca a pasta (teste).
**Comandos:**

| Comando | Efeito | Exit |
|---|---|---|
| `add --local --classe --o-que --evidencia [--como-provar --no --pr --pai --rodada] + eixos` | cria; recusa sem `arquivo:linha`+evidência, sem eixos, ou com `--gravidade`/`--impacto` trocado de classe, ou com `--local` fora do repo | 0 / ≠0 |
| `list [--abertas] [--paradas [dias]] [--por-arquivo] [--grupos] [--backlog] [--expansao] [--prioridade meta\|atrasada\|sem] [--json]` | visões derivadas | 0 |
| `show <id>` | detalhe (inclui `despachos`) | 0 |
| `set <id> --estado --destino [--pr --classe --sessao]` | muda estado; `em-pr` exige `--pr`; `descartada` exige motivo; **`em-sessao` sem posse própria é recusado** | 0 / 1 |
| `tomar <id> --ferramenta --rotina --sessao [--correcao]` | posse de 12 h por trava `<id>.<n>.posse` | **0** posse · **3** posse viva de outro · **4** teto de 3 despachos (→ `com-dono`) |
| `soltar <id>` | devolve a posse; a tentativa continua contando | sempre 0 |
| `triar [--simular]` | fork, gate e geração>2 → `com-dono` (só despachável) | 0 |
| `sincronizar [--simular]` | lê o GitHub: PR mergeado tocando o arquivo → `resolvida`; mergeado sem tocar → só avisa; fechado sem merge → `aberta`; `em-sessao` com PR aberto → `em-pr`; posse >12 h → devolve | 0 |
| `pulso [--marcar-dreno] [--rotina <r>]` | linha 1: estados/paradas/dias desde último despacho; linha 2: `LOTE <n>/5 · mais velho <d> d · SO-DRENA\|ABERTO`; com `--rotina`: `SESSOES HOJE <n>/8`; linha `DRENO` quando é preciso propor o cartão | 0 |
| `instalar` | copia o script para `~/.claude/tools/lacunas/lacunas.mjs` (cópia global) | 0 |

**Invariantes a preservar numa reimplementação:**
1. Criação atômica (`O_EXCL`): duas rotinas disputando a mesma lacuna → só uma ganha.
2. `add` recusa o que o relatório não conseguiria provar depois (sem evidência não entra).
3. **Prioridade é derivada, nunca digitada.**
4. Versão do script: cópia velha recusa `tomar` e `set` (exit 1 `RECUSADO cópia velha`); leitura, `add` e `soltar` seguem.
5. Teto de tentativas é do script (3); teto de sessões/dia (8) é **só impresso** — quem para é a rotina. *(gap declarado)*
6. `pulso` não consulta o GitHub; item da fila do dono sem marca `RESOLVIDO` continua contando.

## 2. `classe-risco` **[V]** (cabeçalho e lista lidos; saída exata **[I]**)

```
node scripts/classe-risco.mjs pr <n> [--json]      # lê o PR com `gh pr view`
node scripts/classe-risco.mjs arquivos <caminho…>  # lista local, ex.: git diff --name-only
```
- **Mecânica:** `VERMELHO = [[glob, motivo], …]`; qualquer arquivo do PR que case com um glob torna o **PR inteiro** vermelho. Todo o resto é verde. **Em dúvida, vermelho.** A lista só cresce por decisão do dono. Cada linha leva o porquê.
- **Saída impressa** (a tabela de merge indexa por ela): `verde` ou `vermelho · revisor: obrigatório|não (só texto) · lote: sim|não (entra com revisor PASS)`.
- **Grupos de caminhos vermelhos a ter no seu projeto [P, derivados da lista do Luminaris]:**

| Grupo | Exemplos do Luminaris | Equivalente genérico |
|---|---|---|
| Núcleo que carrega regra legal/financeira | `accounting/**`, `legalParameters/**`, `lib/**/sped*`, `controllers/**/fiscal*` | tudo que implementa regra de negócio que o dono não pode errar |
| Persistência | `server/prisma/**` | schema e migrações |
| Autenticação/autorização | `middleware/auth.ts` | auth, sessão, tenancy, policy |
| Automação | `.github/**`, `.claude/**`, `CLAUDE.md`, `**/CLAUDE.md` | CI e **regra de agente** (o harness protege a si mesmo) |
| Decisão humana | `docs/plano/{gates,decisoes,trilhos,rejeitadas}/**`, `docs/adr/**` | cédula de decisão, ADR, gate |

## 3. `dor-gate` **[V]**

```
node scripts/dor-gate.mjs --base <ref> [--corte <sha>]   # julga o que HEAD mudou contra <ref>
node scripts/dor-gate.mjs --arquivo <caminho…>           # julga arquivos locais, sem olhar alcance
node scripts/dor-gate.mjs --imprime-corte                # o CI busca esse commit antes de julgar
```
**Exit:** `0` passou ou nada a julgar · `1` reprovado · `2` uso errado ou base/corte/template ilegível. **Teste:** `node --test scripts/dor-gate.test.mjs`.
**Julga:** seção `## Critérios de aceite (DoR)` com 3 critérios válidos · linha `**Não funcional:**` com número (ou `não se aplica — motivo`) · `## Fora de escopo` com item · `DoR: dispensado — <tipo> — <motivo>` dispensa. **Alcance:** BRIEF/spec que o PR **cria, edita ou renomeia** e que não existia no corte.
**Não pega (declarado):** qualidade do critério · feature sem BRIEF algum · emenda dentro de BRIEF anterior ao corte · cópia de BRIEF antigo que apaga o original (o git vê renomeação). → o revisor independente cobre o resto.

## 4. `heavy-slot` **[V]**

```
node scripts/heavy-slot.cjs run [--label <nome>] -- <comando> [args…]   # pega vaga, roda, libera
node scripts/heavy-slot.cjs status                                       # lista quem ocupa
require('./heavy-slot.cjs').acquire({ label }) → Promise<release()>
```
- Vagas: `$…_HEAVY_SLOTS` (padrão 2). Uma trava por vaga em `os.tmpdir()/<nome>-heavy-slots`, criada com `wx`, com o PID do dono.
- **Trava órfã** se o processo morreu **ou** é mais velha que 6 h (PID reaproveitado no Windows). **No CI (`CI` setado) não faz nada.** Quem já está dentro de uma vaga não pede outra (variável `…_HELD`).
- Origem **medida:** ~7 sessões em paralelo = 46 processos node (7,1 GB), `git` falhou com "Out of memory", o app caiu 3×. **Não** contorne com `…_MIN_FREE_GB=0`.

## 5. `worktree-deps` **[V]**

- Cada versão do **lockfile da raiz** instala **uma vez** em `<depósito>/ws-<sha1>`; a worktree ganha **junções** (`node_modules` da raiz e do app com versão divergente).
- O cliente do ORM **não** é compartilhado: gera-se por worktree.
- Depósito: `$…_DEPS_STORE` ou `~/.<projeto>-deps`. Apagar o depósito é seguro (reinstala).
- **Nunca** `npm ci` na worktree com as junções no lugar (apaga o depósito); **nunca** `rm -rf` (segue a junção). Remova com `git worktree remove`; a sobra sai com `rmdir <junção>` sem `/S`.
- Origem medida: 27 `npm ci` em 24 h, 101 worktrees com `node_modules` próprio.
- Em Linux/macOS troque junção por symlink. **[I]**

## 6. `plano-vault` **[V]**

```
index [--stdout]            # gera _INDEX.md e _ANCORAS.md (NÃO versionados)
check                       # exit 1: link [[x]] quebrado, frontmatter inválido, dependência inexistente
fold <NÓ> --pr <n> [--estado <e>]   # grava estado/prs/atualizado (frontmatter + cabeçalho); NÃO reindexa
```
`fold` entra **no mesmo PR** da mudança (OPS-006). Estados abertos: `inflight, ready, planned, blocked, human-open`; fechados: `done, decided`.

## 7. `paralelo` **[V]**

```
plano <NÓ…> [--sem-prs] [--json]   # ondas de nós com write-sets disjuntos fora dos choke points;
                                    # conflitos com motivo; Fase 0 (schema); Fase B (registros em série);
                                    # nós sem write_set (em dúvida → serial); nós que esbarram em PR aberto
sugerir <NÓ>                        # rascunho de write_set a partir dos caminhos citados no BRIEF
```
Choke points são **dado** (tabela PAR-001 do contrato), nunca replicados no script. Em dúvida → serial.

## 8. O que reescrever por stack

| Gate | Contrato mínimo [P] |
|---|---|
| `smoke-migration` | aplicar toda migração pendente contra **cópia de dado com formato real** (não sintético) e sair ≠0 se falhar. Lição do Luminaris: sintético não cobre o formato do dado real |
| `debt-ledger-check` | falhar quando um `TODO`/débito introduzido no diff não tem id na fila |
| `check:arch` | ler o ADR de fronteiras e falhar em import entre camadas proibido (use `dependency-cruiser`, `import-linter`, `ArchUnit` ou regra de lint) |
| `skill-audit` | para cada skill/contrato: golden refs existem no caminho; anti-exemplos continuam mortos; hotspot com fan-in alto tem dono |

## 9. Escrevendo um script de gate (checklist)

- [ ] Cabeçalho com **Uso**, **Saída** e **Exit codes** (como `dor-gate.mjs`).
- [ ] Declara no cabeçalho **o que NÃO pega**.
- [ ] `*.test.mjs` com controle negativo e positivo (`node --test`).
- [ ] No-op explícito no CI quando for semáforo local.
- [ ] Trava com criação atômica; órfã por PID morto **e** por idade.
- [ ] Imprime, não recusa, quando a decisão é da rotina (ex.: teto de 8 sessões) — e o doc diz isso.
- [ ] A regra que ele enforça aparece no mapa regra → enforcement (`03` §7) **com o gap**.
