// BRIEF HARNESS fase D, item 2 (D1, D3, D5): hook `PreToolUse`. Só módulos `node:`, porque roda em qualquer worktree,
// inclusive antes de instalar dependência. Sai 0 (segue) ou 2 (bloqueia, com o motivo no stderr). Falha interna também
// sai 2. NÃO está ligado: ligar é o colar do dono no fim da fase E-1.
//
// Duas camadas:
//   - valem sempre: caminho de segredo (escrita, `Read`, `Grep` e argumento de shell), comando barrado (D3) e `.harness/entrada.json` (quem grava é o motor);
//   - valem só com o Input Envelope da sessão (`<raiz>/.harness/entrada.json`): `allowed_paths`/`forbidden_paths` na
//     escrita e a allowlist de shell do papel (`harness/paths.json`). Também com envelope: nada grava dentro de um `.git`
//     nem cria um arquivo `.git` (gitdir:) ou `HEAD` em pasta nenhuma (Write, redirecionamento, arquivo que o git grava),
//     e git ou gh fora da raiz da worktree só divide a linha com programa cuja escrita o hook lê inteira
//     (`ESCRITA_LIDA_PELO_HOOK`: cd, ls, cat, git, gh…), em qualquer ordem; com `npx`/`node`/`npm`/`tsx` na linha (que
//     gravam por opção ou argumento, como `tsc --outFile` ou `playwright screenshot <arquivo>`) o git só roda na raiz.
//     Isso fecha por construção, para todo git e gh que o hook lê, a pasta que vira repositório na mesma linha que roda o
//     git nela: a decisão não depende do disco que a linha muda. Não fecha o git que o código de ferramenta permitida
//     roda por dentro (`node -e`, script do `npm run`, abaixo): ali a sessão cria o que quiser e roda o git onde quiser.
//     Nenhum comando roda numa pasta que o disco mostra ser outro
//     repositório (`.git` próprio ou repositório nu), fora da worktree ou num diretório desconhecido (`outroRepositorio`);
//     para programa que não é git nem gh esse disco é o de antes da linha (`npx tsc --outFile x/HEAD … && cd x && npm run
//     build` passa): só o git que ele roda por dentro vê o repositório novo, e esse é o resíduo do `node -e` acima.
//     Diretório conhecido é só o que o texto resolve (`mudarDiretorio`): `cd`/`pushd` com um destino literal; sem
//     destino, `-`, `~`, variável, pilha do pushd e, no bash com CDPATH (na linha ou herdado) ou `shopt`, o nome
//     relativo que não começa por `./` deixam o diretório desconhecido.
//     O nome curto 8.3 (`GIT~1`) só é pego quando a pasta existe e o `real` devolve o nome longo; não foi medido aqui
//     (o volume desta máquina não gera nome curto). `cd`/`ls`/`cat`, `git show`/`fetch` e `gh pr create|view|checks|diff`
//     levam só as opções da sua lista (`OPCOES_DE_LEITOR`, `TABELA_DO_GIT`, `OPCOES_DO_GH`); o ambiente que troca o pager,
//     o navegador, o editor ou a pasta de config do gh é barrado. Não pega: `pager`/`browser` gravados antes na config do
//     gh do usuário (fora da worktree, a sessão com envelope não grava lá), e `GH_HOST`/`GH_DEBUG` na frente do gh com
//     envelope (outro host para o `gh pr`, log de depuração das requisições no stderr), que passam.
//
// É trava contra engano e atalho, não é sandbox. Com envelope, o `npx` (e `bunx`, `npm exec`, `pnpm dlx`) só roda pacote
// de um conjunto fechado de nomes, com opções conhecidas e sem caminho nem outra origem (`foraDoConjunto`); qual pacote o
// nome resolve (o binário local ou o do registro, quando não há instalação) não é conferido. Com envelope também saem o
// `-c`/`--call` do npx e do npm (o texto vai ao cmd.exe, dialeto que o hook não lê), a opção depois do pacote no
// `npm exec` e a atribuição de `npm_config_*`. Sem envelope, o texto do `-c` é lido como bash e só passa feito só de
// letra, dígito, espaço e `_ . , / : = @ + -` (`MESMA_LEITURA_NO_CMD`, conjunto permitido); o `npm_config_call` posto no
// ambiente (prefixo, `export`, `declare -x`, `env`, atribuição solta com `set -a`) é a mesma opção e passa pela mesma
// leitura (`textoDeChamada`, 2a09). As outras chaves do npm sem envelope (`script_shell`, `node_options`, `userconfig`…)
// e o que a sessão herdou no ambiente não são conferidos. Sempre: opção do npx que o hook não conhece é avaliada nas
// duas leituras, com e sem valor. Sempre: argumento com aspa dupla no heavy-slot ou num `.cmd`/`.bat` (o
// cmd.exe relê a linha). Sempre, onde `node_modules` é junção do depósito (na raiz da worktree, no cwd ou no valor de
// cada `--prefix`/`-C`; `depositoCompartilhado`), e em toda worktree ligada (`.git` arquivo gitdir:) mesmo antes da
// junção existir (ela pode nascer na própria linha: `node scripts/worktree-deps.mjs && npm install`): só passa o subcomando do npm do conjunto que não grava
// (`NPM_SEGURO_EM_WORKTREE`: run, test, start, exec, ls, view, outdated, audit sem `fix`, `config get|list`…), e opção
// desconhecida antes do subcomando é barrada (o npm a deixa engolir a palavra seguinte). `--prefix` abreviado ou colado,
// em variável, `--userconfig`/`--globalconfig` e cwd desconhecido contam como junção. No checkout principal segue, fora
// o `--prefix` que aponta para uma worktree. `pnpm`/`yarn` seguem a mesma decisão (9383, `gerenciador`): onde há junção
// (com `--dir`/`-C`/`--cwd` lidos como `--prefix`, antes ou depois do comando) só passa o conjunto que não grava (`run`, `test`, `exec`, `ls`, `why`,
// `audit` sem fix, `config get`…), opção desconhecida antes do comando e comando em variável são barrados, e `yarn` sem
// comando é o install; `corepack pnpm|yarn|npm …` é lido como o gerenciador e o resto do corepack é barrado ali. Em
// qualquer lugar, `exec`/`dlx`/`pnpx` vão ao `executorDePacote` e a palavra que não é comando do gerenciador (script ou,
// sem script, binário) é avaliada como programa. Não pega: script do package.json que grava em `node_modules`, `.npmrc`/
// `.yarnrc` que troca a pasta, `yarn workspaces foreach` (barrado onde há junção), comando novo ou apelido de versão
// futura do gerenciador (lido como script ou binário), comando em variável fora da junção (`pnpm $X` no checkout
// principal não é conferido).
// Não pega: código dentro de ferramenta permitida (`node -e`, `npx tsx -e`, script `.sh`,
// `npm run x`, binário plantado em `node_modules` dentro do escopo), configuração do npm vinda de `.npmrc`
// (L-20261204-222609-c1bb), `%` e PowerShell 7 relidos pelo cmd num `.cmd` chamado direto (no heavy-slot, o próprio
// script recusa `"`, `%`, `!` e quebra de linha quando o alvo não é `.exe`: L-20261204-224440-293a), para qual banco o
// `prisma migrate dev` aponta, ferramenta MCP que abre shell ou escreve arquivo, alias do git, nome curto 8.3 do
// Windows e API .NET chamada do PowerShell (fora `[Environment]::SetEnvironmentVariable` e `[Registry]`, abaixo).
// Também não pega, com envelope: o arquivo que uma ferramenta permitida grava por opção ou argumento dela, que não passa
// pelo escopo de escrita (`tsc --outFile ../x.js`; `npx playwright screenshot <url> <arquivo>`, inclusive
// `.harness/entrada.json`; `npx playwright codegen -o ../fora.js`), e o que `npx playwright install --with-deps` instala
// no sistema.
// Isolamento de verdade é o container do item 7.
//
// O que o bash reescreve na palavra antes de rodar (revisão 1 do #1524, rodada 2) é feito uma vez, onde a palavra sai das
// aspas (`analisarShell`/`preparar`), e toda regra lê o resultado (redirecionamento, `-C`/`--prefix`, D1, `rev:caminho`,
// `--body-file`/`-F`, flags do D3, nome do programa): a chave (`{a,b}`, `{a..c}`; mais de 64 palavras vira variável), o
// `$'…'` decodificado, o `$"…"` como aspa dupla e o til na frente ou depois de `=`/`:` (por cima: o bash só o expande
// ali na atribuição), inclusive o que a chave põe ali (`{~/x,}`), como expansão que o hook não lê.
// O curinga fora de aspas (`*`, `?`, `[…]`, inclusive o que chega de variável sem aspas) vira os nomes
// que o disco de antes da linha casa, com as opções padrão do bash (sem dotglob, extglob, nocaseglob, globstar, nullglob);
// a palavra guarda o padrão. Sem disco legível (diretório desconhecido, mais de 1000 nomes) ou sem nome que case (a
// própria linha pode criá-lo: `cp -r server s; cat s/*`) o D1 confere o padrão contra nomes de segredo. Com envelope,
// curinga em `git -C`, redirecionamento e `--prefix`/`-C` do npm é barrado; com e sem envelope, curinga no nome do
// programa e no script do node, em argumento de `git push/reset/clean/stash` e no começo da palavra (antes de `--`) do
// git, do `rm` (conta como recursivo) e do `find`, porque o nome que a própria linha criar vira opção
// (`touch ./--force; git push origin *`); e `shopt`/`bash -O` de opção de curinga, `GLOBIGNORE` e `BASHOPTS`.
// Não pega: o nome que a própria linha cria e vira opção de outro programa (`npm`, `npx`, `gh`), o colchete casado por
// cima (qualquer caractere: mais nomes, nunca menos), `set +B` (desliga a chave: o hook a expande assim mesmo, mais
// palavras), o catálogo de `$"…"` (TEXTDOMAIN) e o curinga em argumento que nenhuma regra lê como caminho
// (`npm run build -w harness*`).
//
// Onde o `<<` não é heredoc (E-1, L-5e78 e L-c4a0): `analisarShell` lê como unidade, até o fecho casado e sem heredoc,
// a conta `$((…))`/`((…))` (no começo do comando, depois de reservada e no `for ((…))`), o `$[…]`, o `${…}` (com `${`,
// `$(`, crase e aspa de dentro), o subscrito `nome[…]` onde cabe atribuição (com espaço dentro) e a lista `nome=(…)`
// (também no `declare`); dentro de `[[ … ]]`, `<`, `>`, `(`, `)`, `|` e `&` são da condição. A substituição de dentro de
// cada unidade vira comando; na conta, aspa simples não a protege (L-be8b). Na dúvida o texto é lido como comando: `((`
// que não fecha em `))` segue como subshell (como no bash) e `${`/`$[` sem fecho são barrados. Não lê como unidade o que
// o bash só decide na hora: alias, `shopt extglob` no meio da linha e `[[` vindo de variável.
// Duas leituras (revisão 1 do #1529, A1): o fecho dessas unidades (`fimDaConta`, `fimDoPar`) não imita a regra de aspa do
// bash, que decide pela aspa, crase e escape onde a conta fecha. Por isso `decidirShell` lê a linha duas vezes: a leitura
// por unidade acima e a leitura de antes do E-1 (`leituraDeAntes`: `$((`/`((` só são conta quando o `fecho` com aspas
// fecha em `))`, sem `$[`, `${…}` casado, subscrito, lista nem `[[ … ]]` como unidade), e barra se qualquer uma barrar.
// Reservada escrita com escape ou aspa (`\!`, `\if`, `'do'`) é palavra comum e não abre `[[` nem conta; `[[ … ]]` como
// unidade só existe na leitura nova (revisão 2 do #1529), então `[[ a || $x ]]` volta ao valor da base. Custo: a segunda
// leitura roda sempre que a primeira não barra, em qualquer linha: a unidade pode estar só no texto aninhado montado
// (aspas emendadas em `bash -c`, `eval`, `<<<`, `$'\x28'`), que a linha crua não mostra (A4 da revisão 2). Não pega (igual antes do E-1): a crase dentro de `$((` no corpo de heredoc sem aspas, porque o
// `fecho` não pula crase; e o `<<'E'`/`<<"E"` dentro de conta, que as duas leituras tomam por heredoc.
// A substituição do bash 5.3 que roda no próprio shell (`${ cmd; }`, `${| cmd; }`) não é unidade em nenhuma das duas:
// quando a leitura de um texto bash não barra e ele tem a abertura, `lerCorpos` lê cada corpo candidato como comando e só
// pode barrar (L-20261205-210212-9b8b). Custo: barra `echo ${ a; } $x ${ b; }` (o candidato longo do primeiro corpo põe
// `$x` em posição de programa) e linha que estoura o orçamento dos corpos, contado em O(n) antes de alocar e próprio de
// cada leitura da linha: 1000 leituras, 400 mil caracteres, 20 mil passos de aninhamento, candidato de até 20 mil
// caracteres (medido: até 44 corpos `x=${ date; }` numa linha, ou 38 linhas `${ x }` num heredoc literal, passam).
// A conta numa pasta só roda antes da leitura do texto: o que já não cabe barra sem pagar a leitura.
// A pasta que um corpo deixa vale para os outros corpos e para o resto da linha; cada corpo roda uma vez por caminho, por
// isso um `cd` de corpo dentro de laço (`for …; do x=${ cd sub; }; done`) é seguido uma vez só.
//
// Texto guardado que roda depois (E-1, L-df71, L-d66f e L-f30e), com e sem envelope: a palavra cujo texto, depois de
// tirar aspa e escape (`'…'`, `\$\(`, `$'\x24(…)'`, `"\$(…)"`, a lista `nome=(…)` crua), tem `$(…)` ou crase é lida
// também como comando, com D1 e D3 (`guardadoQueRoda`); o `x+=` soma ao valor conhecido antes de ler. O que decide não é
// como o texto é guardado (atribuição, `printf -v`, `read <<<`, `for … in`, `set --`, argumento de função, `$_`,
// `mapfile`, `case`…), é a linha ter um LUGAR QUE RELÊ um nome no código executado (`relida`, decidido em
// `decidirShell`, valendo também para o texto de `bash -c`/`eval`): conta com nome (`$((x))`, `((x))`, `$[x]`, `$(($1))`),
// subscrito com nome (`${a[x]}`, `a[x]=`, `([x]=…)`), `${v:x}`, `${!x}`, `${x@P}` (`releNoTexto`, achados pelo parser
// fora de aspa simples, de comentário e de heredoc de delimitador entre aspas), `let`, `eval`, `declare -i/-n`, conta do
// `[[` (`-eq`…`-ge`), `wait -p`, `shift` com nome, e nome com subscrito no `unset`, no `-v` do printf, nos nomes do read e
// no `-v`/`-R` do test (`lugarQueRele`). Texto guardado + lugar que relê = barrado; sem lugar que relê, o texto é literal
// (`m='…`git reset --hard`…'; git commit -m "$m"` passa). Barram sozinhos, sem lugar que relê, os textos que rodam por si
// (`palavrasQueRodam`): argumento de `trap`, `alias`, `compgen`, `complete`, `eval`, programa vindo de variável e a
// atribuição de `PS0`..`PS4`, `PROMPT_COMMAND`, `BASH_ENV`, `ENV`. Custo: a regra é da linha, não segue a variável, então
// conta com nome em qualquer ponto mais um texto que só cita o comando barrado é barrado
// (`n=$((n+1)); git commit -m 'nunca `git reset --hard`'`): separe em duas chamadas.
// Conserto final do #1529: o corte `${p:x}` vale para qualquer parâmetro (`${1:x}`, `${a[@]:x}`, `${@:1:x}`, `${!v:x}`,
// `${#:x}`…) e `${!a[x]}` conta como subscrito; no `declare`/`typeset`/`local`/`readonly`/`export`, nome que não é
// simples (`"$x=1"`) relê como o `-v` do printf (custo: `declare "$x"`, `readonly "$x=1"` e `export "$x=1"`, que o bash
// não executa, são barrados igual); atribuição a variável inteira (`INTEIRAS`: RANDOM, SRANDOM, OPTIND, HISTCMD, BASHPID,
// EUID, PPID, UID) com valor que não é número literal é conta (`RANDOM=$x`, `RANDOM+=x`, `for RANDOM in`, `read RANDOM`,
// `printf -v RANDOM`; custo: o prefixo `RANDOM=x cmd`, que o bash ignora, é barrado igual). `OPTIND=1; RANDOM=42` passa.
// A lista de lugares que relêem é um reconhecedor POR ENUMERAÇÃO (sondado com `touch`): forma fora dela é lacuna aberta.
// Com envelope, além do `((`/`$[` acima: atribuição a variável inteira só com número literal; `${` só na forma sem conta
// (`EXPANSAO_SEM_CONTA`: `${nome}`, `${#nome}`, parâmetro especial, `${nome:-…}` e os outros operadores de
// padrão/troca/caixa), no texto cru, também entre aspas dupla, em comentário e em heredoc; fora o miolo de aspa simples
// de argumento comum (`trechosLiterais`: `node -e '…`${a[0]}`…'` passa) e o corpo de heredoc de delimitador entre aspas
// quando nenhuma palavra da linha é shell, `eval`, `source`, programa vindo de variável ou palavra que o bash relê
// (atribuição, `PS4=`, `trap`, `let`, `declare`…) (`semCorposLiterais`: o corpo do
// `git commit -m "$(cat <<'EOF'…)"` e do `gh pr create --body` passa), que o bash não expande; e atribuição com subscrito
// (`a[i]=1`) ou lista com `[` (`b=([i]=1)`).
// `let`, `declare -i`, `local -i`, `[[ … -eq … ]]`, `test`/`[ -v`, `printf -v`, `read`, `unset`, `shift`, `eval` e
// `source` não estão na allowlist. Não pega, sem envelope: o valor montado na hora a partir de pedaços que sozinhos não
// formam `$(…)` (`a='$(git '; b='reset --hard)'; y=$a$b`), lido de arquivo, saída de comando, ambiente herdado ou
// `${y/…/…}`, quando chega a lugar que relê; o texto que um programa devolve ao bash por conta própria; o corpo de
// heredoc de delimitador entre aspas lido por `read`/`mapfile`; e o `trap` sem `$(…)` (`trap 'git reset --hard' EXIT`).
//
// Apagar `.git` (E-1, L-6a40), com e sem envelope, recursivo ou não: `rm`/`rmdir`/`rd`/`del`/`Remove-Item` com alvo que
// tem um segmento `.git` (caixa, `.git.` e `.git ` inclusive; `..` não salva), curinga que começa em `.` e casa `.git`,
// ou com o diretório atual dentro de um `.git` (`apagarGit`). Passa o estado transitório que o git manda apagar à mão
// (`estadoTransitorioDoGit`: `*.lock`, MERGE_HEAD e afins, `rebase-merge`/`rebase-apply`, com ou sem barra no fim,
// `hooks/*.sample`), só pelo nome exato, sem `..` nem `.`. Custo: com o diretório atual dentro do `.git`
// (`cd .git && rm -f index.lock`), ORIG_HEAD, logs e hook de verdade seguem barrados. Não pega: alvo com variável no meio sem `-r` (`rm -f $d/index`), `find .git
// -delete`, `mv .git x`, `cp … .git/…` sem envelope e o nome curto 8.3 (`GIT~1`).
//
// Mudança persistente de ambiente e registro do Windows (L-20261204-164711-5974), com e sem envelope: barra `setx`,
// `reg` fora de query/compare/export, `regedit`/`regedt32`/`regini`, `[Registry]`/`[RegistryKey]` do .NET, cmdlet de
// item/propriedade/local com caminho `HKCU:`/`HKLM:`/`Registry::` (só os leitores passam) e `New-PSDrive` do provedor
// Registry. `SetEnvironmentVariable` é conjunto permitido: toda menção ao método (sem crase) tem de estar numa chamada
// na forma estrita `[Environment]::SetEnvironmentVariable('NOME', 'valor' ou $v[, 'Process'|0|[EnvironmentVariableTarget]::Process])`
// (`SET_ENV_ESTRITO`); membro estático dinâmico (`]::'…'`, `]::(…)`, `]::$m`) e reflexão (`GetMethod`, `InvokeMember`)
// são barrados. Não pega: o nome do método montado em texto que outro comando executa (`iex ('[Environment]::Set'+
// 'EnvironmentVariable(…)')`, `Add-Type` com C#, scriptblock criado de texto), arquivo de perfil do shell
// (`~/.bashrc`, `$PROFILE`; com envelope cai no escopo de escrita, sem envelope passa), `wmic`, caminho do registro
// montado em variável nos cmdlets de item (`$p='HKCU:\x'; New-Item $p`), o tipo .NET do registro por variável
// (`$t=[type]'Microsoft.Win32.Registry'`) e COM (`WScript.Shell` RegWrite).
//
// Sem envelope, passam (medido com o hook como processo, só o texto): `GIT_DIR=`, `GIT_COMMON_DIR=`, `GIT_WORK_TREE=`
// (prefixo, `export` ou `$env:`), `git --git-dir`, `git -C <pasta fora da worktree>` e `PATH=<pasta>:$PATH`. Apontados
// para uma pasta com config própria (ou um `git` próprio), um git comum pode executar um programa que o hook não leu.
// Com envelope são barrados (o `-C` só quando sai da worktree; `git -C harness status` segue). `HOME`, `USERPROFILE`,
// `XDG_CONFIG_HOME`, `HOMEDRIVE` e `HOMEPATH` antes do git são barrados também sem envelope; a diferença não é de
// proteção: sem envelope a sessão grava `.git/config` e `~/.gitconfig` com `Write` e roda `git config core.fsmonitor`,
// que dão o mesmo efeito. É assimetria conhecida, que vem do histórico: `GIT_DIR=a/.git git log` ficou fixado como uso
// legítimo sem envelope na fase D (#1519, teste "sem envelope o git comum continua passando"), e a troca de `HOME` não
// tinha uso fixado; o dono aceitou o limite em 04/12. A proteção de verdade é uma regra fora do alcance da sessão
// (L-20261204-171020-3cdc), a planejar.
//
// Builtins do bash que gravam numa variável cujo nome vem em argumento (L-20261204-185015-5d4f), com e sem envelope:
// `export`/`declare`/`local`/`readonly`, `declare -n` (o alvo na mesma palavra; sem alvo é barrado, porque o
// `r=GIT_PAGER` seguinte é que o escolhe), `printf -v`, `read`, `mapfile`/`readarray`, `for`, `select`, `getopts` e a
// expansão `${NOME:=…}`/`${NOME=…}` em qualquer ponto da linha passam pela mesma regra da atribuição. Sem envelope
// também passam, como o `git -C` acima: `cd <pasta fora da worktree>; git …` (o git lê a config daquela pasta) e a
// atribuição em prefixo na chamada de uma função do shell (`f(){ git log; }; HOME=/tmp/h f`: o corpo é lido na
// definição, sem o ambiente da chamada).
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const requerer = createRequire(import.meta.url);

// ───────────────────────────── caminhos ─────────────────────────────

/** Mesma semântica do `globToRegex` de `scripts/paralelo.mjs` (paridade provada no teste); cópia porque aqui só `node:`. */
export function globParaRegex(glob, flags = '') {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*'; i += glob[i + 2] === '/' ? 2 : 1; }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, flags);
}
const casa = (globs, caminho, flags) => globs.some((g) => globParaRegex(g, flags).test(caminho));

const temDrive = (p) => /^[a-zA-Z]:/.test(p);
const absoluto = (p) => /^(?:[a-zA-Z]:|[\\/])/.test(p);

/** Caminho com `/`, absoluto quando há base, sem `..`, e sem o que o Windows ignora no nome (ponto/espaço no fim, `:fluxo`). */
export function normalizar(caminho, base = '') {
  const raizBase = String(base).replace(/\\/g, '/');
  let p = String(caminho).replace(/\\/g, '/').replace(/^\/\/\?\//, '');
  const msys = /^\/([a-zA-Z])(?=\/|$)/.exec(p);
  if (msys && temDrive(raizBase)) p = `${msys[1]}:${p.slice(2) || '/'}`;
  if (!absoluto(p) && raizBase) p = `${raizBase}/${p}`;
  const drive = /^[a-zA-Z]:/.exec(p)?.[0] ?? '';
  const resto = p.slice(drive.length);
  const partes = [];
  for (const bruto of resto.split('/')) {
    if (bruto === '' || bruto === '.') continue;
    if (bruto === '..') { partes.pop(); continue; }
    const seg = bruto.split(':')[0].replace(/[. ]+$/, '');
    if (seg !== '') partes.push(seg);
  }
  return `${drive}${drive || resto.startsWith('/') ? '/' : ''}${partes.join('/')}`;
}

/** Caminho relativo à raiz; `''` é a própria raiz; `null` está fora. */
export function relativo(abs, raiz) {
  const r = normalizar(raiz);
  const dobra = temDrive(r) ? (s) => s.toLowerCase() : (s) => s;
  if (dobra(abs) === dobra(r)) return '';
  return dobra(abs).startsWith(dobra(`${r}/`)) ? abs.slice(r.length + 1) : null;
}

/** Resolve junção e link simbólico do ancestral que existe (as `node_modules` da worktree são junções). */
function real(abs) {
  let atual = abs;
  const cauda = [];
  for (;;) {
    try {
      return normalizar([realpathSync.native(atual.endsWith(':') ? `${atual}/` : atual), ...cauda].join('/'));
    } catch {
      const corte = atual.lastIndexOf('/');
      if (corte <= 0) return abs;
      cauda.unshift(atual.slice(corte + 1));
      atual = atual.slice(0, corte);
    }
  }
}

export function ehSegredo(caminho, paths) {
  return casa(paths.segredo, caminho, 'i') && !casa(paths.segredo_liberado, caminho, 'i');
}

const ehEntrada = (rel) => rel !== null && rel.toLowerCase() === '.harness/entrada.json';
/** Caminho dentro de um `.git`, em qualquer nível (o `normalizar` já tirou `.git.`, `.git ` e `.git::$DATA`). */
const dentroDeGit = (rel) => rel !== null && rel.split('/').some((s) => s.toLowerCase() === '.git');

const ENTRADA_E_DO_MOTOR = '.harness/entrada.json é gravado pelo motor (envelope <id> --gravar); a sessão não escreve nele';
// Com o arquivo ilegível a sessão não tem saída própria: só quem a despachou regrava, sem o hook no caminho.
const ilegivel = (motivo, efeito) => `Input Envelope ilegível (${motivo}): ${efeito}. Pare e reporte: quem despachou regrava de fora, `
  + 'com `harness/cli.ts envelope <id> --gravar` nesta worktree';

function decidirEscrita(bruto, ctx) {
  if (typeof bruto !== 'string' || bruto === '') return 'escrita sem caminho: o hook não consegue conferir';
  const abs = normalizar(bruto, ctx.cwd);
  const destino = real(abs);
  if (ehSegredo(abs, ctx.paths) || ehSegredo(destino, ctx.paths)) return `${bruto} é caminho de segredo (D1)`;
  const rels = [relativo(abs, ctx.raiz), relativo(destino, real(normalizar(ctx.raiz)))];
  if (rels.some(ehEntrada)) return ENTRADA_E_DO_MOTOR;
  const envelope = ctx.envelope;
  if (envelope === null) return null;
  if (envelope.invalido) return ilegivel(envelope.invalido, 'nada é escrito');
  if (rels.some((r) => r === null)) return `${bruto} está fora da worktree`;
  // L-20261204-164712-5213 e L-20261204-182508-3c2a: config e hooks de um `.git` são programa que o git roda
  if (rels.some(dentroDeGit)) return `${bruto} fica dentro de um .git (config e hooks que o git executa): com envelope a sessão não grava ali`;
  // revisão 1 do #1524: o `.git` (pasta ou arquivo `gitdir:`) cai acima; o outro marcador sem o qual o git não trata uma
  // pasta como repositório é o `HEAD` (repositório nu: HEAD, objects/ e refs/). Barrado em qualquer pasta, sem olhar o
  // disco, porque objects/ e refs/ podem vir na mesma linha que roda o git ali
  if (rels.some((r) => r !== null && r.split('/').pop().toLowerCase() === 'head')) {
    return `${bruto} é um HEAD, que torna a pasta um repositório git (config e hooks que o hook não lê): com envelope a sessão não cria`;
  }
  const papel = ctx.paths.papeis[envelope.role];
  if (!papel) return `o papel "${envelope.role}" não tem entrada em harness/paths.json: não escreve`;
  const expandir = (globs) => globs.flatMap((g) => (g === '<allowed_paths>' ? envelope.allowed_paths
    : g === '<BRIEF>' ? [envelope.spec_id] : [g]));
  const proibidos = [...envelope.forbidden_paths, ...papel.proibido].filter((g) => !ctx.paths.segredo.includes(g));
  const permitidos = expandir(papel.escrita);
  for (const rel of rels) {
    if (casa(proibidos, rel, 'i')) return `${rel} está em forbidden_paths do papel ${envelope.role}`;
    if (!casa(permitidos, rel)) return `${rel} está fora de allowed_paths do papel ${envelope.role}`;
  }
  return null;
}

// ───────────────────────────── shell ─────────────────────────────

const SHELLS_POSIX = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);
const SHELLS_PWSH = new Set(['powershell', 'pwsh']);

/** Índice da aspa que fecha a de `i`; `escape` é o caractere de escape que vale dentro dela. */
function fimDaAspa(t, i, escape) {
  for (let j = i + 1; j < t.length; j++) {
    if (t[j] === escape) j++;
    else if (t[j] === t[i]) return j;
  }
  return -1;
}

/** Fim do corpo de um heredoc aberto em `i` (`<<`), para o parêntese e a aspa de dentro dele não contarem. */
function fimDoHeredoc(t, i) {
  const m = /^<<-?[ \t]*(?:\\|['"])?([A-Za-z_]\w*)['"]?/.exec(t.slice(i));
  if (!m || t[i + 2] === '<') return -1;
  const fim = new RegExp(`\\n\\t*${m[1]}(?=\\r?\\n|\\r?$|\\))`, 'g');
  fim.lastIndex = i + m[0].length;
  return fim.exec(t) ? fim.lastIndex - 1 : -1;
}

/** Índice do `)` que fecha o `(` em `i` (aspas, escape e heredoc respeitados); sem fecho, o fim do texto. */
function fecho(t, i, bash) {
  let n = 0;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (c === (bash ? '\\' : '`')) j++;
    else if (c === "'" || c === '"') {
      const k = fimDaAspa(t, j, c === "'" ? '' : bash ? '\\' : '`');
      if (k < 0) return t.length;
      j = k;
    } else if (bash && c === '<' && t[j + 1] === '<') {
      const k = fimDoHeredoc(t, j);
      j = k < 0 ? j + 1 : k;
    } else if (c === '(') n++;
    else if (c === ')' && --n === 0) return j;
  }
  return t.length;
}

/**
 * Pula a construção que abre em `j` e tem fecho próprio (escape, crase, `$(…)`, `$((…))`, `$[…]`, `${…}`): devolve o
 * índice do último caractere dela, -1 se ela não fecha, ou `null` se em `j` não abre nenhuma.
 */
function pularConstrucao(t, j, prof) {
  const c = t[j];
  const d = t[j + 1];
  if (c === '\\') return j + 1;
  if (c === '`') return t.indexOf('`', j + 1);
  if (c !== '$') return null;
  if (d === '(') {
    const k = t[j + 2] === '(' ? fimDaConta(t, j + 3, prof + 1) : -1;
    if (k >= 0) return k + 1;
    const f = fecho(t, j + 1, true);
    return f >= t.length ? -1 : f;
  }
  if (d === '[') return fimDoPar(t, j + 1, '[', ']', false, prof + 1);
  if (d === '{') return fimDoPar(t, j + 1, '{', '}', true, prof + 1);
  return null;
}

/**
 * Índice do `fecha` que casa com o `abre` em `i`, ou -1. Sem heredoc: dentro de `${…}`, `$[…]`, subscrito e lista de
 * atribuição o bash não lê `<<` como redireção. `aspas`: a aspa protege o fecho (fora de conta).
 */
function fimDoPar(t, i, abre, fecha, aspas, prof = 0) {
  if (prof > MAX_SUBSTITUICOES) return -1;
  let n = 0;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    const k = j > i ? pularConstrucao(t, j, prof) : null;
    if (k !== null) {
      if (k < 0) return -1;
      j = k;
    } else if (aspas && (c === "'" || c === '"')) {
      const f = fimDaAspa(t, j, c === "'" ? '' : '\\');
      if (f < 0) return -1;
      j = f;
    } else if (c === abre) n++;
    else if (c === fecha && --n === 0) return j;
  }
  return -1;
}

/**
 * Índice do primeiro `)` do `))` que fecha a conta cujo miolo começa em `i` (depois de `((` ou `$((`), ou -1 (o bash
 * então lê subshell). Na conta o `<<` é deslocamento, não heredoc, e a aspa não protege a substituição.
 */
function fimDaConta(t, i, prof = 0) {
  if (prof > MAX_SUBSTITUICOES) return -1;
  let n = 0;
  for (let j = i; j < t.length; j++) {
    const k = pularConstrucao(t, j, prof);
    if (k !== null) {
      if (k < 0) return -1;
      j = k;
    } else if (t[j] === '(') n++;
    else if (t[j] === ')') {
      if (n > 0) n--;
      else return t[j + 1] === ')' ? j : -1;
    }
  }
  return -1;
}

/**
 * Segunda leitura da linha (revisão 1 do #1529, A1): ligada só durante a 2ª passada de `decidirShell`, faz `$((`, `((`,
 * `$[`, `${…}`, subscrito e lista serem lidos como antes do E-1 (ef295a0fe). Fora dela (testes que chamam
 * `analisarShell` direto inclusive) vale a leitura por unidade.
 */
let leituraDeAntes = false;

function substituicoes(t, bash) {
  const out = [];
  for (let i = 0; i < t.length; i++) {
    const conta = bash && !leituraDeAntes && t[i] === '$' && t[i + 1] === '(' && t[i + 2] === '(' ? fimDaConta(t, i + 3) : -1;
    if (conta >= 0) { out.push(...substituicoes(t.slice(i + 3, conta), bash)); i = conta + 1; }
    else if (t[i] === '$' && t[i + 1] === '(') { const f = fecho(t, i + 1, bash); out.push(t.slice(i + 2, f)); i = f; }
    else if (bash && t[i] === '`') { const f = t.indexOf('`', i + 1); if (f < 0) break; out.push(t.slice(i + 1, f)); i = f; }
  }
  return out;
}

/** Conta que lê um nome (variável ou posicional), não só número: `10#` é base, `0x1f` é número. */
function contaComNome(e) {
  const s = e.replace(/\d+#/g, '');
  return /(?<![\w#])[A-Za-z_]/.test(s) || /\$[\d_@*#?!${]/.test(s);
}

/**
 * Lugar que relê um nome no texto que o bash expande (sem aspa simples nem escape): conta com nome (`$((x))`, `$[x]`),
 * subscrito com nome (`${a[x]}`), `${v:x}`, `${!x}` e `${x@P}`. Ali o conteúdo da variável é lido de novo como conta ou
 * nome, e a substituição guardada nele roda.
 */
function releNoTexto(t) {
  for (const m of t.matchAll(/\$\(\((.*?)\)\)/gs)) if (contaComNome(m[1])) return 'conta com nome';
  for (const m of t.matchAll(/\$\[(.*?)\]/gs)) if (contaComNome(m[1])) return 'conta `$[…]` com nome';
  for (const m of t.matchAll(/\$\{[#!]?[A-Za-z_]\w*\[([^\]]*)\]/g)) if (contaComNome(m[1])) return 'subscrito com nome';
  // corte (posição ou tamanho) em qualquer parâmetro: nome, `!nome`, elemento de vetor, posicional e especial
  for (const m of t.matchAll(/\$\{!?(?:[A-Za-z_]\w*(?:\[[^\]]*\])?|\d+|[@*#?$!_0-]):(?![-=?+])([^}]*)\}/g)) {
    if (contaComNome(m[1])) return '`${v:x}`';
  }
  if (/\$\{!(?:[A-Za-z_]\w*|\d+)\}/.test(t) || /\$\{[A-Za-z_]\w*@P\}/.test(t)) return '`${!x}`/`${x@P}`';
  return null;
}

/**
 * Quebra a linha em comandos simples. Item: `{palavras, redirs, chamada}` ou `{abre}`/`{fecha}` (subshell). O miolo de
 * `$(…)`, crase e `<(…)` vira comando próprio. Palavra: `{t, din, aspas}` (`din`: depende de variável ou substituição).
 */
export function analisarShell(texto, dialeto = 'bash', prof = 0, aritmetica = true) {
  const bash = dialeto === 'bash';
  const pwsh = dialeto === 'pwsh';
  const itens = [];
  let palavras = [];
  let redirs = [];
  let palavra = null;
  let redir = null;
  let chamada = false;
  // dentro de `[[ … ]]` o bash lê `<`, `>`, `(`, `)`, `|` e `&` como parte da condição (nem redireção nem heredoc)
  let colchete = false;
  let k;
  const heredocs = [];
  // primeiro lugar que relê um nome no código executado (conta, subscrito, `${!x}`…); vai em `itens.rele`
  let rele = null;
  const marcar = (motivo) => { if (bash && motivo) rele ??= motivo; };
  // corpos de heredoc com delimitador entre aspas entregues a programa que não é shell (o bash não os expande)
  const literais = [];
  // posição em que o bash aceita atribuição (e lê `nome[` como subscrito): só reservada e atribuição antes
  const posicaoDeAtribuicao = () => !redir
    && palavras.every((p) => ATRIBUICAO.test(p.t) || p.reservada);

  // `m` marca, caractere a caractere, o que veio fora de aspas e de escape: só ali o bash expande chave e curinga
  // `l` é o texto que a palavra guarda depois de tirar aspa e escape (a substituição de verdade vira `\0`): o `$(…)` ou a
  // crase que sobra ali é texto que o bash roda se o reavaliar (conta, subscrito, `${!x}`, `eval`)
  const juntar = (s, din = false, livre = false, lit = din ? '\0' : s) => {
    palavra ??= { t: '', din: false, aspas: false, m: '', l: '' };
    palavra.t += s;
    palavra.m += (livre ? '1' : '0').repeat(s.length);
    palavra.l += lit;
    palavra.din ||= din;
  };
  const fecharPalavra = () => {
    if (!palavra) return;
    const { m, l, ...w } = palavra;
    palavra = null;
    if (bash && (l.includes('$(') || l.includes('`'))) {
      w.guardados = substituicoes(l, true);
      // crase sem par: o resto do texto, como o bash leria
      if (l.split('`').length % 2 === 0) w.guardados.push(l.slice(l.lastIndexOf('`') + 1));
    }
    const atribuicao = !redir && palavras.every((p) => ATRIBUICAO.test(p.t)) && ATRIBUICAO.test(w.t);
    // reservada só sem aspa e sem escape: o bash lê `\!`, `\if` e `'do'` como palavra comum (revisão 2 do #1529)
    if (!w.aspas && !m.includes('0')) {
      w.cru = true;
      if (RESERVADAS.has(w.t)) w.reservada = true;
    }
    const ws = bash && !atribuicao ? reescritas(w, m) : [w];
    // a leitura de antes do E-1 não tem `[[ … ]]` como unidade (revisão 2 do #1529)
    const abreColchete = bash && !leituraDeAntes && !redir && w.t === '[[' && m === '11'
      && palavras.every((p) => p.reservada);
    if (abreColchete) colchete = true;
    else if (colchete && w.t === ']]' && m === '11') colchete = false;
    if (redir) { redirs.push(...ws.map((x) => ({ ...x, op: redir }))); redir = null; } else palavras.push(...ws);
  };
  const fecharComando = () => {
    fecharPalavra();
    colchete = false;
    redir = null;
    if (palavras.length || redirs.length) { itens.push({ palavras, redirs, chamada }); chamada = false; }
    palavras = [];
    redirs = [];
  };
  // substituição dentro de substituição: cada nível relê o texto até o fecho; sem teto a leitura cresce com o quadrado
  // da entrada, e o hook morto pelo `timeout` falha aberto
  const fundo = { t: '', din: true, aspas: false, excesso: `substituição aninhada mais de ${MAX_SUBSTITUICOES} vezes` };
  const sub = (miolo) => {
    const filhos = prof >= MAX_SUBSTITUICOES ? [{ palavras: [fundo], redirs: [], chamada: false }]
      : analisarShell(miolo, dialeto, prof + 1, aritmetica);
    marcar(filhos.rele);
    literais.push(...(filhos.literais ?? []));
    itens.push({ abre: true }, ...filhos, { fecha: true });
  };

  const consumirHeredocs = (i) => {
    for (const h of heredocs.splice(0)) {
      const linhas = [];
      while (i < texto.length) {
        let fim = texto.indexOf('\n', i);
        if (fim < 0) fim = texto.length;
        const linha = texto.slice(i, fim).replace(/\r$/, '');
        i = fim + 1;
        if ((h.tabs ? linha.replace(/^\t+/, '') : linha) === h.delimitador) break;
        linhas.push(linha);
      }
      if (h.shell) sub(linhas.join('\n'));
      else if (h.literal) literais.push({ corpo: linhas.join('\n'), delimitador: h.delimitador });
      else {
        substituicoes(linhas.join('\n'), bash).forEach(sub);
        marcar(releNoTexto(linhas.join('\n').replace(/\\[\\$`]/g, '  ')));
      }
    }
    return i;
  };

  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    const d = texto[i + 1] ?? '';
    if (colchete && palavra?.t === ']]' && palavra.m === '11' && '<>()|&;\n'.includes(c)) {
      fecharPalavra(); // `[[ a < b ]]&&cmd`: o `]]` fecha a condição antes do operador
      continue;
    }
    if (pwsh && c === '@' && (d === "'" || d === '"') && /^\r?\n/.test(texto.slice(i + 2, i + 4))) {
      const fim = texto.indexOf(`\n${d}@`, i + 2);
      const corpo = texto.slice(i + 2, fim < 0 ? texto.length : fim).replace(/^\r?\n/, '');
      if (d === '"') substituicoes(corpo, false).forEach(sub);
      juntar(corpo);
      palavra.aspas = true;
      i = fim < 0 ? texto.length : fim + 3;
    } else if (c === "'" && dialeto !== 'cmd') {
      let fim = texto.indexOf("'", i + 1);
      let s = '';
      let ini = i + 1;
      while (pwsh && fim >= 0 && texto[fim + 1] === "'") { s += texto.slice(ini, fim + 1); ini = fim + 2; fim = texto.indexOf("'", ini); }
      s += texto.slice(ini, fim < 0 ? texto.length : fim);
      juntar(s);
      palavra.aspas = true;
      // trecho entre aspas simples do texto de cima (posição no próprio `texto`): o bash não expande nada ali
      if (bash && prof === 0 && fim >= 0) (palavra.simples ??= []).push([i, fim]);
      i = fim < 0 ? texto.length : fim + 1;
    } else if (c === '"') {
      let j = i + 1;
      let s = '';
      let sl = '';
      let din = false;
      // `vis`: o que o bash expande na aspa dupla (escape e substituição viram espaço), para achar lugar que relê
      let vis = '';
      while (j < texto.length && texto[j] !== '"') {
        const x = texto[j];
        const y = texto[j + 1] ?? '';
        if ((bash && x === '\\' && '"\\$`'.includes(y)) || (pwsh && x === '`')) { s += y; sl += y; vis += ' '; j += 2; }
        else if (bash && x === '\\' && y === '\n') j += 2;
        else if (bash && aritmetica && !leituraDeAntes && x === '$' && y === '(' && texto[j + 2] === '('
          && (k = fimDaConta(texto, j + 3)) >= 0) {
          // `"$((…))"`: conta, não subshell (sem heredoc no miolo); só a substituição de dentro vira comando
          substituicoes(texto.slice(j + 3, k), bash).forEach(sub);
          if (contaComNome(texto.slice(j + 3, k))) marcar('conta com nome');
          s += texto.slice(j, k + 2);
          sl += '\0';
          vis += ' ';
          din = true;
          j = k + 2;
        } else if (x === '$' && y === '(') { const f = fecho(texto, j + 1, bash); sub(texto.slice(j + 2, f)); s += texto.slice(j, f + 1); sl += '\0'; vis += ' '; din = true; j = f + 1; }
        else if (bash && x === '`') { let f = texto.indexOf('`', j + 1); if (f < 0) f = texto.length; sub(texto.slice(j + 1, f)); s += texto.slice(j, f + 1); sl += '\0'; vis += ' '; din = true; j = f + 1; }
        else { if ((x === '$' && /[\w{?@*#!]/.test(y)) || (dialeto === 'cmd' && x === '%')) din = true; s += x; sl += x; vis += x; j++; }
      }
      marcar(releNoTexto(vis));
      juntar(s, din, false, sl);
      palavra.aspas = true;
      i = j + 1;
    } else if (bash && c === '\\') {
      if (d !== '\n') juntar(d);
      i += 2;
    } else if (pwsh && c === '`') {
      if (d === '\r' && texto[i + 2] === '\n') i += 3;
      else { if (d !== '\n') juntar(d); i += 2; }
    } else if (dialeto === 'cmd' && c === '^') {
      juntar(d);
      i += 2;
    } else if (bash && aritmetica && leituraDeAntes && c === '$' && d === '(' && texto[i + 2] === '('
      && texto[(k = fecho(texto, i + 2, bash)) + 1] === ')') {
      // leitura de antes do E-1: conta só quando o `fecho` (com aspa, escape e heredoc) fecha em `))`
      substituicoes(texto.slice(i + 3, k), bash).forEach(sub);
      if (contaComNome(texto.slice(i + 3, k))) marcar('conta com nome');
      juntar(texto.slice(i, k + 2), true);
      i = k + 2;
    } else if (bash && aritmetica && leituraDeAntes && c === '(' && d === '(' && !palavra && palavras.length === 0
      && texto[(k = fecho(texto, i + 1, bash)) + 1] === ')') {
      substituicoes(texto.slice(i + 2, k), bash).forEach(sub);
      if (contaComNome(texto.slice(i + 2, k))) marcar('conta com nome');
      i = k + 2;
    } else if (bash && aritmetica && !leituraDeAntes && c === '$' && d === '(' && texto[i + 2] === '('
      && (k = fimDaConta(texto, i + 3)) >= 0) {
      // sem envelope, `$((…))` é aritmética, não subshell: o `*` ali é multiplicação e o `<<` é deslocamento (não abre
      // heredoc). Só a substituição de dentro vira comando (`$(( $(git reset --hard) * 2 ))`); `$((git reset --hard) )`
      // e `$((cmd); cmd)` não fecham em `))` e seguem abaixo
      substituicoes(texto.slice(i + 3, k), bash).forEach(sub);
      if (contaComNome(texto.slice(i + 3, k))) marcar('conta com nome');
      juntar(texto.slice(i, k + 2), true);
      i = k + 2;
    } else if (bash && aritmetica && !leituraDeAntes && c === '(' && d === '(' && !palavra && posicaoDeComando(palavras)
      && (k = fimDaConta(texto, i + 2)) >= 0) {
      // `((i*2))` no lugar do comando (também depois de `if`, `while`, `!`, `do`… e no `for ((…))`) é aritmética
      substituicoes(texto.slice(i + 2, k), bash).forEach(sub);
      if (contaComNome(texto.slice(i + 2, k))) marcar('conta com nome');
      i = k + 2;
    } else if (bash && !leituraDeAntes && c === '$' && d === '[') {
      // `$[…]` é conta (forma antiga de `$((…))`): o `<<` ali não abre heredoc
      const f = fimDoPar(texto, i + 1, '[', ']', false);
      if (f < 0) {
        juntar(texto.slice(i), true);
        palavra.semFecho = '`$[` sem o colchete que fecha';
        i = texto.length;
      } else {
        substituicoes(texto.slice(i + 2, f), bash).forEach(sub);
        if (contaComNome(texto.slice(i + 2, f))) marcar('conta `$[…]` com nome');
        juntar(texto.slice(i, f + 1), true);
        i = f + 1;
      }
    } else if ((c === '$' && d === '(') || (bash && (c === '<' || c === '>') && d === '(')) {
      const f = fecho(texto, i + 1, bash);
      sub(texto.slice(i + 2, f));
      juntar(texto.slice(i, f + 1), true);
      i = f + 1;
    } else if (bash && c === '`') {
      let f = texto.indexOf('`', i + 1);
      if (f < 0) f = texto.length;
      sub(texto.slice(i + 1, f));
      juntar(texto.slice(i, f + 1), true);
      i = f + 1;
    } else if (bash && !leituraDeAntes && c === '$' && d === '{') {
      // `${…}` vai até a chave que fecha (com `${`, `$(`, crase e aspa de dentro); a substituição de dentro vira comando
      const f = fimDoPar(texto, i + 1, '{', '}', true);
      if (f < 0) {
        juntar(texto.slice(i), true);
        palavra.semFecho = '`${` sem a chave que fecha';
        i = texto.length;
      } else {
        substituicoes(texto.slice(i + 2, f), bash).forEach(sub);
        marcar(releNoTexto(texto.slice(i, f + 1)));
        juntar(texto.slice(i, f + 1), true);
        i = f + 1;
      }
    } else if (c === '$' && d === '{') {
      let f = texto.indexOf('}', i + 2);
      if (f < 0) f = texto.length;
      juntar(texto.slice(i, f + 1), true);
      i = f + 1;
    } else if (bash && c === '$' && d === "'") {
      // `$'…'` (ANSI-C): o bash decodifica os escapes antes de rodar
      const [s, fim] = ansiC(texto, i + 2);
      juntar(s);
      palavra.aspas = true;
      i = fim;
    } else if (bash && c === '$' && d === '"') {
      i++; // `$"…"` (tradução de locale) é aspa dupla
    } else if (c === '$' || (dialeto === 'cmd' && c === '%')) {
      juntar(c, c === '%' || /[\w?@*#!:]/.test(d));
      i++;
    } else if (pwsh && c === '<' && d === '#') {
      const f = texto.indexOf('#>', i + 2);
      i = f < 0 ? texto.length : f + 2;
    } else if (c === '#' && !palavra && dialeto !== 'cmd') {
      const f = texto.indexOf('\n', i);
      i = f < 0 ? texto.length : f;
    } else if (c === ' ' || c === '\t' || c === '\r') {
      fecharPalavra();
      i++;
    } else if (c === '\n') {
      fecharComando();
      i = consumirHeredocs(i + 1);
    } else if (colchete && '<>()|&'.includes(c)) {
      juntar(c, false, true);
      i++;
    } else if (bash && !leituraDeAntes && c === '[' && palavra && /^[A-Za-z_]\w*$/.test(palavra.t) && !palavra.m.includes('0')
      && posicaoDeAtribuicao() && (k = fimDoPar(texto, i, '[', ']', true)) >= 0) {
      // `nome[…]` onde cabe atribuição: o bash lê o subscrito inteiro (com espaço e `<<`) como parte da palavra
      substituicoes(texto.slice(i + 1, k), bash).forEach(sub);
      if (contaComNome(texto.slice(i + 1, k))) marcar('subscrito com nome em atribuição');
      juntar(texto.slice(i, k + 1), /[$`]/.test(texto.slice(i + 1, k)));
      i = k + 1;
    } else if (bash && !leituraDeAntes && c === '(' && palavra && /^[A-Za-z_]\w*(?:\[.*\])?\+?=$/s.test(palavra.t) && palavra.m.endsWith('1')
      && (k = fimDoPar(texto, i, '(', ')', true)) >= 0) {
      // `nome=(…)` (também em `declare -a nome=(…)`): lista de atribuição, lida inteira como parte da palavra (sem heredoc)
      substituicoes(texto.slice(i + 1, k), bash).forEach(sub);
      for (const m of texto.slice(i + 1, k).matchAll(/\[([^\]]*)\]\+?=/g)) if (contaComNome(m[1])) marcar('subscrito com nome em lista');
      // o texto cru vai para o guardado (por cima): elemento entre aspas simples com `$(…)` é lido como comando
      juntar(texto.slice(i, k + 1), true, false, texto.slice(i, k + 1));
      palavra.lista = true;
      i = k + 1;
    } else if (c === '<' || c === '>' || (c === '&' && d === '>')) {
      if (palavra && /^(\d+|\*)$/.test(palavra.t)) palavra = null; else fecharPalavra();
      const heredoc = bash && c === '<' && d === '<' && texto[i + 2] !== '<'
        ? /^<<(-?)[ \t]*(\\|['"])?([^\s'"\\;|&<>()]+)['"]?/.exec(texto.slice(i)) : null;
      if (heredoc) {
        const shell = palavras.some((w) => SHELLS_POSIX.has(nomeDe(w.t)) || SHELLS_PWSH.has(nomeDe(w.t)));
        heredocs.push({ tabs: heredoc[1] === '-', literal: Boolean(heredoc[2]), delimitador: heredoc[3], shell });
        if (shell) redirs.push({ t: '', din: false, aspas: false, op: '<<' });
        i += heredoc[0].length;
        continue;
      }
      let j = i + 1;
      while (j < texto.length && '<>|'.includes(texto[j])) j++;
      const op = texto.slice(i, j);
      if (texto[j] === '&') {
        j++;
        if (/[\d-]/.test(texto[j] ?? '')) {
          while (/[\d-]/.test(texto[j] ?? '')) j++;
          i = j;
          continue;
        }
      }
      redir = op;
      i = j;
    } else if (c === ';' || c === '|' || c === '&') {
      fecharComando();
      if (pwsh && c === '&' && d !== '&') chamada = true;
      i += (c === '&' || c === '|') && d === c ? 2 : 1;
    } else if (c === '(' || c === ')') {
      fecharComando();
      itens.push(c === '(' ? { abre: true } : { fecha: true });
      i++;
    } else if ((c === '{' || c === '}') && (pwsh || (!palavra && /^(?:\s|;|$)/.test(d)))) {
      fecharComando();
      i++;
    } else if (bash && c === '~' && (!palavra || (/[=:]$/.test(palavra.t) && palavra.m.endsWith('1')))) {
      // til no começo da palavra (ou depois de `=`/`:`) vira HOME, PWD, OLDPWD ou a pasta de outro usuário
      juntar(c, true);
      i++;
    } else {
      juntar(c, false, true);
      i++;
    }
  }
  fecharComando();
  if (rele) itens.rele = rele;
  if (literais.length) itens.literais = literais;
  return itens;
}

// `nome=`, `nome+=` e `nome[subscrito]=` (o subscrito chega inteiro, lido até o `]` que fecha)
const ATRIBUICAO = /^[A-Za-z_]\w*(?:\[.*?\])?\+?=/s;

/** Começo de comando: só palavra reservada antes, ou `for` (o `for ((…))` aritmético). */
function posicaoDeComando(ps) {
  let n = 0;
  while (n < ps.length && ps[n].reservada) n++;
  return n === ps.length || (n === ps.length - 1 && ps[n].cru && ps[n].t === 'for');
}
const MAX_CHAVES = 64;
const MAX_SUBSTITUICOES = 64;

/**
 * O que o bash reescreve na palavra antes de rodar, feito uma vez aqui para toda regra herdar (revisão 1 do #1524):
 * expansão de chave (`{a,b}`, `{a..c}`, `{1..9..2}`) vira as palavras que o bash produz; curinga fora de aspas
 * (`*`, `?`, `[`) marca `curinga`, porque o disco decide o resultado. `{}`, `{x}` e `HEAD@{1}` não expandem.
 */
function reescritas(w, m) {
  // entrada grande, conferida em tempo linear antes de expandir: chave aninhada fundo (ou aberta sem fechar) faz a
  // expansão rodar em tempo quadrático, e o hook morto pelo `timeout` do PreToolUse falha aberto
  const excesso = excessoDaPalavra(w.t, m);
  if (excesso) return [{ ...w, din: true, excesso }];
  const partes = expandirChaves(w.t, m, 0);
  if (partes === null) return [{ ...w, din: true }];
  return partes
    .filter((p) => p.t !== '' || w.aspas)
    .map((p) => {
      // o bash expande a chave antes do til: `{~/x,}` vira `~/x` e depois HOME, então o til que a chave pôs no começo
      // da palavra (ou depois de `=`/`:`) é expansão que o hook não lê, como o til escrito ali
      const din = w.din || tilLivre(p.t, p.m);
      const padrao = padraoDeCuringa(p.t, p.m);
      return padrao === null ? { ...w, t: p.t, din } : { ...w, t: p.t, din, curinga: padrao };
    });
}

const MAX_PROFUNDIDADE_DE_CHAVE = 32;
const MAX_CURINGAS_NA_PALAVRA = 32;

/** Motivo para recusar a palavra antes de expandir (uma passada), ou `null`. */
function excessoDaPalavra(t, m) {
  let prof = 0;
  let curingas = 0;
  for (let k = 0; k < t.length; k++) {
    if (m[k] !== '1') continue;
    if (t[k] === '{' && ++prof > MAX_PROFUNDIDADE_DE_CHAVE) return `chave aninhada (ou aberta) mais de ${MAX_PROFUNDIDADE_DE_CHAVE} vezes`;
    if (t[k] === '}' && prof > 0) prof--;
    if ('*?['.includes(t[k]) && ++curingas > MAX_CURINGAS_NA_PALAVRA) return `mais de ${MAX_CURINGAS_NA_PALAVRA} curingas numa palavra`;
  }
  return null;
}

function tilLivre(t, m) {
  for (let k = t.indexOf('~'); k >= 0; k = t.indexOf('~', k + 1)) {
    if (m[k] === '1' && (k === 0 || (/[=:]/.test(t[k - 1]) && m[k - 1] === '1'))) return true;
  }
  return false;
}

const ESCAPE_DE_CURINGA = /[*?[\]\\]/;

/**
 * O padrão de curinga da palavra, ou `null` sem curinga: `*` e `?` fora de aspas, ou `[` fora de aspas com um `]` fora
 * de aspas depois (sem ele o bash lê `[` como letra: `[ -f x ]`). O que veio entre aspas sai escapado com `\`, como o
 * bash o lê no casamento. `m` é a máscara de `analisarShell` (`1` = fora de aspas); sem ela, tudo conta como fora.
 */
function padraoDeCuringa(t, m = '1'.repeat(t.length)) {
  const livre = (k) => m[k] === '1';
  let tem = false;
  for (let k = 0; k < t.length && !tem; k++) {
    if (!livre(k)) continue;
    if (t[k] === '*' || t[k] === '?') tem = true;
    else if (t[k] === '[') for (let j = k + 2; j < t.length && !tem; j++) tem = livre(j) && t[j] === ']';
  }
  if (!tem) return null;
  return [...t].map((c, k) => (!livre(k) && ESCAPE_DE_CURINGA.test(c) ? `\\${c}` : c)).join('');
}

const temCuringaNoSegmento = (seg) => padraoDeCuringa(seg.replace(/\\./g, 'x')) !== null;
const semEscape = (seg) => seg.replace(/\\(.)/g, '$1');

/**
 * Um segmento do padrão como casador, por cima: o colchete inteiro casa qualquer caractere (mais nome, nunca menos),
 * sem diferença de caixa. Casa em tempo O(padrão × nome) (volta só à última estrela): regex com muitos `.*` contra um
 * nome longo do disco leva tempo exponencial, e o hook morto pelo `timeout` falha aberto.
 */
function regexDoSegmento(seg) {
  const tokens = []; // string = letra; '*' e '?' como objetos
  for (let i = 0; i < seg.length; i++) {
    const c = seg[i];
    if (c === '\\') { tokens.push((seg[++i] ?? '\\').toLowerCase()); continue; }
    if (c === '*') { if (tokens.at(-1) !== ESTRELA) tokens.push(ESTRELA); } else if (c === '?') tokens.push(QUALQUER);
    else if (c === '[' && seg.indexOf(']', i + 2) > 0) { tokens.push(QUALQUER); i = seg.indexOf(']', i + 2); } else tokens.push(c.toLowerCase());
  }
  return { test: (nome) => casaTokens(tokens, nome.toLowerCase()) };
}

const ESTRELA = { estrela: true };
const QUALQUER = { qualquer: true };

function casaTokens(p, s) {
  let i = 0;
  let j = 0;
  let estrela = -1;
  let volta = 0;
  while (j < s.length) {
    if (i < p.length && (p[i] === QUALQUER || p[i] === s[j])) { i++; j++; }
    else if (i < p.length && p[i] === ESTRELA) { estrela = i++; volta = j; }
    else if (estrela >= 0) { i = estrela + 1; j = ++volta; }
    else return false;
  }
  while (i < p.length && p[i] === ESTRELA) i++;
  return i === p.length;
}

const MAX_CURINGA = 1000;

/**
 * O que o bash põe no lugar do curinga, lido no disco de antes da linha (opções padrão: sem dotglob, nome com ponto na
 * frente só quando o segmento começa por ponto; sem nullglob, nada casado deixa a palavra como veio, `[]`). `null`
 * quando o hook não pode ler: padrão relativo com diretório desconhecido ou mais de `MAX_CURINGA` nomes.
 */
function expandirNoDisco(padrao, cwd) {
  const segs = padrao.split('/');
  if (!/^(?:\/|[A-Za-z]:)/.test(padrao) && cwd === null) return null;
  let atuais = [null];
  let usou = false;
  for (const seg of segs) {
    if (!temCuringaNoSegmento(seg)) {
      atuais = atuais.map((a) => (a === null ? semEscape(seg) : `${a}/${semEscape(seg)}`));
      continue;
    }
    usou = true;
    const re = regexDoSegmento(seg);
    const ponto = /^(?:\\)?\./.test(seg);
    const prox = [];
    for (const a of atuais) {
      let nomes;
      const dir = a === null ? cwd : normalizar(a === '' ? '/' : a, cwd ?? '');
      try { nomes = readdirSync(/^[A-Za-z]:$/.test(dir) ? `${dir}/` : dir); } catch { continue; }
      for (const n of nomes.sort()) if (re.test(n) && (ponto || !n.startsWith('.'))) prox.push(a === null ? n : `${a}/${n}`);
      if (prox.length > MAX_CURINGA) return null;
    }
    atuais = prox;
  }
  return usou ? atuais.filter((a) => existsSync(normalizar(a, cwd ?? ''))) : [];
}

function expandirChaves(t, m, n) {
  if (n > 16) return null;
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== '{' || m[i] !== '1') continue;
    let prof = 0;
    const virgulas = [];
    let j = i;
    for (; j < t.length; j++) {
      if (m[j] !== '1') continue;
      if (t[j] === '{') prof++;
      else if (t[j] === '}' && --prof === 0) break;
      else if (t[j] === ',' && prof === 1) virgulas.push(j);
    }
    if (j >= t.length) continue;
    const pre = [t.slice(0, i), m.slice(0, i)];
    const pos = [t.slice(j + 1), m.slice(j + 1)];
    let alternativas;
    if (virgulas.length) {
      const cortes = [i, ...virgulas, j];
      alternativas = cortes.slice(1).map((c, k) => [t.slice(cortes[k] + 1, c), m.slice(cortes[k] + 1, c)]);
    } else {
      const corpo = t.slice(i + 1, j);
      const seq = /\./.test(corpo) && !m.slice(i + 1, j).includes('0') ? sequencia(corpo) : null;
      if (seq === null) continue;
      if (seq.length > MAX_CHAVES) return null;
      alternativas = seq.map((s) => [s, '0'.repeat(s.length)]);
    }
    const out = [];
    for (const [a, am] of alternativas) {
      const sub = expandirChaves(pre[0] + a + pos[0], pre[1] + am + pos[1], n + 1);
      if (sub === null) return null;
      out.push(...sub);
      if (out.length > MAX_CHAVES) return null;
    }
    return out;
  }
  return [{ t, m }];
}

function sequencia(corpo) {
  const num = /^([-+]?\d+)\.\.([-+]?\d+)(?:\.\.([-+]?\d+))?$/.exec(corpo);
  const letra = /^([A-Za-z])\.\.([A-Za-z])(?:\.\.([-+]?\d+))?$/.exec(corpo);
  const r = num ?? letra;
  if (!r) return null;
  const a = num ? Number(r[1]) : r[1].charCodeAt(0);
  const b = num ? Number(r[2]) : r[2].charCodeAt(0);
  const passo = Math.abs(Number(r[3] ?? 1)) || 1;
  if (Math.abs(b - a) / passo > MAX_CHAVES) return Array(MAX_CHAVES + 1).fill('');
  const zero = (s) => /^[-+]?0\d/.test(s);
  const largura = num && (zero(r[1]) || zero(r[2])) ? Math.max(r[1].length, r[2].length) : 0;
  const out = [];
  for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? passo : -passo) {
    if (!num) out.push(String.fromCharCode(x));
    else out.push(x < 0 ? `-${String(-x).padStart(largura - 1, '0')}` : String(x).padStart(largura, '0'));
  }
  return out;
}

/** Decodifica `$'…'` a partir do 1º caractere depois da aspa; devolve o texto e o índice depois da aspa final. */
function ansiC(texto, i) {
  const SIMPLES = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
  let s = '';
  while (i < texto.length && texto[i] !== "'") {
    if (texto[i] !== '\\') { s += texto[i++]; continue; }
    const e = texto[i + 1] ?? '';
    let r;
    if (e in SIMPLES) { s += SIMPLES[e]; i += 2; }
    else if ((r = /^[0-7]{1,3}/.exec(texto.slice(i + 1, i + 4)))) { s += String.fromCharCode(parseInt(r[0], 8) & 0xff); i += 1 + r[0].length; }
    else if (e === 'x' && (r = /^[0-9a-fA-F]{1,2}/.exec(texto.slice(i + 2, i + 4)))) { s += String.fromCharCode(parseInt(r[0], 16)); i += 2 + r[0].length; }
    else if ((e === 'u' || e === 'U') && (r = new RegExp(`^[0-9a-fA-F]{1,${e === 'u' ? 4 : 8}}`).exec(texto.slice(i + 2, i + 10)))) {
      s += String.fromCodePoint(Math.min(parseInt(r[0], 16), 0x10ffff)); i += 2 + r[0].length;
    } else if (e === 'c' && texto[i + 2]) { s += String.fromCharCode(texto[i + 2].toUpperCase().charCodeAt(0) & 0x1f); i += 3; }
    else { s += '\\'; i++; }
  }
  return [s, i + 1];
}

const nomeDe = (t) => t.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(?:exe|cmd|bat|ps1)$/, '');
const textos = (ws) => ws.map((w) => w.t);
const palavraDe = (t) => ({ t, din: false, aspas: false });

// ───── teste sem escopo (cópia de `scripts/test-scope-guard.cjs`; paridade provada no teste) ─────

const JEST_ESCOPO = ['--listTests', '--showConfig', '--watch', '--findRelatedTests', '--changedSince', '--onlyChanged',
  '-o', '--lastCommit', '--testPathPatterns', '--testPathPattern', '--clearCache'];
const VITEST_ESCOPO = ['--changed', '--related', '--help', '-h', '--version', '-v'];
const COM_VALOR_TESTE = new Set(['--selectProjects', '--maxWorkers', '-w', '--shard', '-t', '--testNamePattern', '-c',
  '--config', '--reporters', '--reporter', '--testTimeout', '--outputFile', '--cacheDirectory', '--coverageReporters',
  '--coverageThreshold', '--testPathIgnorePatterns', '--seed', '--rootDir', '--root', '--dir', '--project',
  '--environment', '--pool', '--maxConcurrency', '--bail', '--workspace', '--prefix']);
const NAO_CAMINHO = new Set(['unit', 'integration', 'acceptance', 'run', 'watch', 'dev', 'related', 'list']);

const temEscopo = (args, flags) => args.some((a) => flags.some((f) => a === f || a.startsWith(`${f}=`)))
  || args.some((a, i) => !a.startsWith('-') && !COM_VALOR_TESTE.has(args[i - 1]) && !NAO_CAMINHO.has(a));

function engolidoPeloSelectProjects(args) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== '--selectProjects' && !args[i].startsWith('--selectProjects=')) continue;
    for (let j = i + 1; j < args.length && !args[j].startsWith('-'); j++) {
      if (args[i] === '--selectProjects' && j === i + 1) continue;
      if (!NAO_CAMINHO.has(args[j])) return true;
    }
  }
  return false;
}

/** Diferença deliberada para o original: `CI`/`FULL_SUITE` não liberam aqui (a sessão consegue setar as duas). */
export function testeSemEscopo(runner, args) {
  if (runner === 'jest' && engolidoPeloSelectProjects(args)) return true;
  if (runner === 'vitest' && args[0] === 'related') return false;
  return !temEscopo(args, runner === 'jest' ? JEST_ESCOPO : VITEST_ESCOPO);
}

const SEM_ESCOPO = 'teste sem escopo (D3): passe o caminho do que você tocou (docs/operating-manual/TESTES.md)';
const SCRIPT_DE_SUITE = /^test(?::(?:unit|integration(?::single)?|coverage|mutation:full|frontend))?$/;
const COM_VALOR_NODE = new Set(['--import', '--require', '-r', '--loader', '--experimental-loader', '--test-reporter',
  '--test-reporter-destination', '--test-name-pattern', '--test-concurrency', '--test-timeout', '--env-file',
  '--conditions', '-C']);

/** Posicionais de uma lista de argumentos, pulando as flags e o valor das flags de `comValor`. */
function posicionais(args, comValor = new Set()) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const t = args[i].t;
    if (t === '--') { out.push(...args.slice(i + 1)); break; }
    if (t.startsWith('-')) { if (comValor.has(t)) i++; continue; }
    out.push(args[i]);
  }
  return out;
}

/** Índice do primeiro argumento que não é flag (nem valor de flag); `args.length` se não houver. */
function primeiro(args, comValor) {
  let i = 0;
  while (i < args.length && args[i].t.startsWith('-') && args[i].t !== '--') i += comValor.has(args[i].t) ? 2 : 1;
  return args[i]?.t === '--' ? i + 1 : i;
}

// ───── segredo em argumento de comando ─────

const AMOSTRAS = ['.env', '.env.local', '.env.development', '.env.development.local', '.env.test', '.env.test.local',
  '.env.production', '.env.production.local', '.env.staging', '.env.bak'];

// `**/.env*` é segredo: um curinga que já começa por `.env` não se prova contra amostras, é tratado como alcance.
const CURINGA_DE_ENV = /^\.env/i;

function chaves(t, n = 0) {
  const m = /^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/s.exec(t);
  return !m || n > 8 ? [t] : m[2].split(',').flatMap((a) => chaves(m[1] + a + m[3], n + 1));
}

function apontaSegredo(texto, paths) {
  return chaves(texto).some((t) => {
    const candidatos = [t, ...t.split(/[=@,]/)];
    const doisPontos = t.lastIndexOf(':');
    if (doisPontos > 1) candidatos.push(t.slice(doisPontos + 1));
    return candidatos.some((c) => {
      if (c === '') return false;
      const p = normalizar(c);
      if (ehSegredo(p, paths)) return true;
      const nome = p.split('/').pop() ?? '';
      if (!nome.startsWith('.') || !/[*?[]/.test(nome)) return false;
      if (CURINGA_DE_ENV.test(nome)) return true;
      const re = nome.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
      try {
        const regex = new RegExp(`^${re}$`, 'i');
        return AMOSTRAS.some((a) => regex.test(a));
      } catch {
        return true;
      }
    });
  });
}

const BUSCAS = new Set(['grep', 'egrep', 'fgrep', 'rg', 'findstr', 'select-string', 'sls']);
const ECOS = new Set(['echo', 'printf', 'write-output', 'write-host']);

const MENSAGEM = { git: ['--message'], gh: ['--body', '--title', '-b', '-t'] };

/** Índice do argumento que é o padrão de uma busca (não é caminho); -1 quando não há ou não dá para saber. */
function indiceDoPadrao(prog, args, de) {
  const explicito = args.findIndex((w, i) => i >= de && (/^(?:-e|--regexp)$/.test(w.t) || /^-pattern$/i.test(w.t)));
  if (explicito >= 0) return explicito + 1;
  if (args.some(({ t }) => t === '--files' || t === '-f' || /^(?:--file=|--regexp=|-e.)/.test(t)
    || (prog === 'findstr' && /^\/\/?[cg]:/i.test(t)))) return -1;
  for (let i = de; i < args.length; i++) {
    const { t } = args[i];
    if (/^-(?:path|literalpath)$/i.test(t)
      || /^(?:-[ABCmgt]|--include|--exclude|--exclude-dir|--glob|--type|--max-count|--context)$/.test(t)) { i++; continue; }
    if (t.startsWith('-') || (prog === 'findstr' && t.startsWith('/'))) continue;
    return i;
  }
  return -1;
}

/** Os argumentos que podem ser caminho: fora texto de mensagem, de eco e o padrão de busca. */
function candidatosACaminho(prog, args) {
  if (ECOS.has(prog)) return [];
  const pular = new Set();
  const mensagens = MENSAGEM[prog];
  if (mensagens) {
    args.forEach((w, i) => {
      if (mensagens.includes(w.t) || (prog === 'git' && /^-[a-zA-Z]*m$/.test(w.t))) pular.add(i + 1);
      if (mensagens.some((m) => w.t.startsWith(`${m}=`))) pular.add(i);
    });
  }
  const grep = BUSCAS.has(prog) ? 0 : prog === 'git' ? args.findIndex((w) => w.t === 'grep') + 1 || -1 : -1;
  if (grep >= 0) pular.add(indiceDoPadrao(prog, args, grep));
  const codigo = ['node', 'tsx', 'python', 'python3'].includes(prog);
  return args.flatMap((w, i) => {
    if (pular.has(i)) return [];
    if (codigo && /^(?:-e|-p|-c|--eval|--print)$/.test(args[i - 1]?.t ?? '')) return w.t.split(/['"`()\s;]+/).map(palavraDe);
    return [w];
  });
}

/** Nomes de segredo sem ponto na frente (`*.pem`, `*.key`…), para o curinga que o hook não leu no disco. */
const AMOSTRAS_SEM_PONTO = ['x.pem', 'x.key', 'x.crt', 'x.cer', 'x.pfx', 'x.p12'];

/** Curinga que o hook não expandiu (diretório desconhecido, nomes demais): o último segmento alcança um segredo? */
function curingaAlcancaSegredo(padrao) {
  const seg = padrao.split('/').pop() ?? '';
  if (!temCuringaNoSegmento(seg)) return false;
  const re = regexDoSegmento(seg);
  return (/^(?:\\)?\./.test(seg) ? AMOSTRAS : AMOSTRAS_SEM_PONTO).some((a) => re.test(a));
}

function segredoNos(prog, args, st) {
  const candidatos = candidatosACaminho(prog, args);
  const achado = candidatos.find((w) => apontaSegredo(w.t, st.ctx.paths));
  if (achado) return `"${achado.t}" é caminho de segredo (D1)`;
  // o disco de antes da linha não basta quando ele não casou nada ou quando um comando anterior da linha grava
  // (`cp -r server/. harness; cat harness/*`): o curinga é conferido contra nomes de segredo
  // dentro de `[[ … ]]` o bash não expande curinga: o padrão é comparado com texto, não vira nome de arquivo
  if (prog === '[[') return null;
  const amostra = candidatos.find((w) => (w.semDisco || w.depoisDeEscrita) && curingaAlcancaSegredo(w.curinga));
  if (!amostra) return null;
  const motivo = amostra.semDisco ? 'pasta desconhecida ou sem nome que case' : 'um comando anterior da linha pode gravar';
  return `"${amostra.semDisco ? amostra.t : amostra.curinga}" é curinga que o hook não leu no disco (${motivo}; a própria linha pode criar o nome) e pode alcançar segredo (D1): escreva o nome ou filtre pela extensão`;
}

// ───── comandos barrados (D3) ─────

const REDE = new Set(['curl', 'wget', 'invoke-webrequest', 'iwr', 'irm', 'invoke-restmethod']);
const APAGAR = new Set(['rm', 'rmdir', 'rd', 'del', 'erase', 'remove-item', 'ri']);
const GRAVADORES = new Set([...APAGAR, 'mv', 'move', 'move-item', 'cp', 'copy', 'copy-item', 'tee', 'tee-object',
  'set-content', 'out-file', 'add-content', 'new-item', 'clear-content', 'rename-item', 'truncate']);

/**
 * Curinga no começo da palavra, antes do `--`, pode virar a opção que a própria linha criou antes (`touch ./-rf; rm *`,
 * `touch ./--upload-pack=x; git fetch *`): o disco de antes da linha não prova que não vira.
 */
const PODE_SER_OPCAO = (w) => /^(?:[*?[]|-)/.test(w.curinga ?? ''); // `-*`/`--u*` casam `-rf`/`--upload-pack=x`
const antesDoCorte = (args) => { const k = args.findIndex((w) => w.t === '--' && !w.curinga); return k < 0 ? args : args.slice(0, k); };

/**
 * Pedaço literal do fim do padrão (depois do último `*`, `?` ou `]`): o nome que o curinga casa termina nele. O `rm` do
 * GNU para com erro, sem apagar nada, na primeira opção que não conhece; a palavra só vira opção recursiva se for um
 * agrupamento de letras que ele conhece com `r`/`R` (`-rf`) ou um começo de `--recursive`. Fim com outro caractere
 * (`*.log`: o `.`) não vira: `rm *.log` não é recursivo.
 */
function rmPodeVirarRecursivo(padrao) {
  let corte = 0;
  for (let i = 0; i < padrao.length; i++) {
    if (padrao[i] === '\\') i++;
    else if ('*?]'.includes(padrao[i])) corte = i + 1;
  }
  const fim = semEscape(padrao.slice(corte));
  return /^[-dfirRIv]*$/.test(fim) || '--recursive'.includes(fim);
}

/** Curinga antes do `--` que pode virar a opção recursiva que a própria linha criou antes (`touch ./-rf; rm *`). */
const curingaViraRecursivo = (prog, args) => antesDoCorte(args)
  .some((w) => PODE_SER_OPCAO(w) && (prog !== 'rm' || rmPodeVirarRecursivo(w.curinga)));

function ehRecursivo(prog, args, st) {
  return args.some(({ t }) => {
    if ((prog === 'remove-item' || prog === 'ri' || st.dialeto === 'pwsh') && t.startsWith('-')) {
      const nome = t.split(':')[0].toLowerCase();
      return /^-(?:rf|fr)$/.test(nome) || (nome.length > 1 && '-recurse'.startsWith(nome));
    }
    if (['rd', 'rmdir', 'del', 'erase'].includes(prog) && /^\/\/?s$/i.test(t)) return true;
    return /^-[a-zA-Z]*[rR][a-zA-Z]*$/.test(t) || (t.length > 3 && '--recursive'.startsWith(t));
  });
}

function alvosDe(prog, args) {
  const cmd = ['rd', 'rmdir', 'del', 'erase'].includes(prog);
  const out = [];
  let literal = false;
  for (const w of args) {
    if (literal) out.push(w);
    else if (w.t === '--') literal = true;
    else if (/^-(?:path|literalpath):/i.test(w.t)) out.push({ ...w, t: w.t.slice(w.t.indexOf(':') + 1) });
    else if (w.t.startsWith('-') || (cmd && /^\/\/?[a-z](?::.*)?$/i.test(w.t))) continue;
    else out.push(...(w.aspas ? [w] : w.t.split(',').filter(Boolean).map((t) => ({ ...w, t }))));
  }
  return out;
}

function apagarForaDaWorktree(alvo, st) {
  const motivo = (porque) => `apagar recursivo barrado (D3): "${alvo.t}" ${porque}`;
  if (alvo.din || /[$%`~]|\{.*\}/.test(alvo.t)) return motivo('depende de variável ou expansão');
  const segmentos = alvo.t.replace(/\\/g, '/').split('/');
  const k = segmentos.findIndex((s) => /[*?[]/.test(s));
  const curinga = k < 0 ? '' : segmentos[k];
  const base = k < 0 ? alvo.t : segmentos.slice(0, k).join('/') || (alvo.t.startsWith('/') ? '/' : '.');
  if (!absoluto(base) && st.cwd === null) return motivo('é relativo a um diretório que o hook não conhece');
  const abs = normalizar(base, st.cwd ?? '');
  const rels = [relativo(abs, st.ctx.raiz), relativo(real(abs), real(normalizar(st.ctx.raiz)))];
  if (rels.some((r) => r === null)) return motivo('está fora da própria worktree');
  if (rels.includes('') && (curinga === '' || /^\.?\*|^\*\.\*$/.test(curinga))) return motivo('é a própria worktree');
  try {
    const deps = `${abs}/node_modules`;
    if (lstatSync(deps).isSymbolicLink() && relativo(real(deps), real(normalizar(st.ctx.raiz))) === null) {
      return motivo('tem node_modules ligada ao depósito compartilhado');
    }
  } catch { /* sem node_modules ali */ }
  return null;
}

const SEGMENTO_GIT = /^\.git[. ]*$/i; // `.git`, `.GIT`, `.git.` e `.git ` (o Windows tira ponto e espaço do fim)
// o que o próprio git manda apagar à mão quando fica para trás (trava de processo morto, merge/rebase/cherry-pick
// largado) e o exemplo de hook que ele instala: nada disso é histórico, índice nem configuração
const ESTADO_DO_GIT = /^(?:MERGE_(?:HEAD|MSG|MODE)|CHERRY_PICK_HEAD|REVERT_HEAD|FETCH_HEAD|AUTO_MERGE|SQUASH_MSG|COMMIT_EDITMSG)$/i;

/**
 * Alvo dentro de um `.git` que é estado transitório: arquivo `*.lock` em qualquer nível, os arquivos de ESTADO_DO_GIT na
 * raiz do `.git`, as pastas `rebase-merge`/`rebase-apply` e `hooks/*.sample`. Um só `.git` no caminho, nada de `..`,
 * `.` nem curinga fora do último segmento (e ali só no nome de `*.lock`/`*.sample`).
 */
function estadoTransitorioDoGit(segmentos) {
  const barraNoFim = segmentos.length > 1 && segmentos[segmentos.length - 1] === '';
  const limpos = segmentos.map((s) => semEscape(s)).filter((s, i) => s !== '' || i === 0);
  const g = limpos.findIndex((s) => SEGMENTO_GIT.test(s));
  if (g < 0 || limpos.slice(g + 1).some((s) => SEGMENTO_GIT.test(s))) return false;
  const dentro = limpos.slice(g + 1);
  if (dentro.length === 0 || dentro.some((s) => s === '..' || s === '.')) return false;
  // barra no fim só nas pastas `rebase-merge/` e `rebase-apply/` (mesmo alvo que sem barra); nos arquivos fica de fora
  if (barraNoFim && !(dentro.length === 1 && /^rebase-(?:merge|apply)$/i.test(dentro[0]))) return false;
  const ultimo = dentro[dentro.length - 1];
  if (dentro.slice(0, -1).some((s) => /[*?[\]{}]/.test(s))) return false;
  if (/^[^?[\]{}]+\.lock$/i.test(ultimo)) return true;
  if (/[*?[\]{}]/.test(ultimo)) {
    return dentro.length === 2 && /^hooks$/i.test(dentro[0]) && /^[^?[\]{}]*\.sample$/i.test(ultimo);
  }
  if (dentro.length === 1) return ESTADO_DO_GIT.test(ultimo) || /^rebase-(?:merge|apply)$/i.test(ultimo);
  return dentro.length === 2 && /^hooks$/i.test(dentro[0]) && /\.sample$/i.test(ultimo);
}

/**
 * Alvo que é `.git` ou fica dentro dele (L-6a40), recursivo ou não: pelo texto (cada segmento, `..` inclusive), pelo
 * curinga que começa em `.` e casa `.git`, e pelo diretório atual dentro de um `.git`. Variável fica com o recursivo.
 */
function apagarGit(prog, args, st) {
  const motivo = (alvo) => `apagar ${alvo} barrado (D3): é o .git ou fica dentro dele (o histórico e o índice da worktree)`;
  const cwd = st.cwd === null ? null : relativo(st.cwd, st.ctx.raiz);
  if (cwd && cwd.split('/').some((s) => SEGMENTO_GIT.test(s))) return motivo(`em ${cwd}`);
  for (const alvo of alvosDe(prog, args)) {
    for (const t of [alvo.t, ...(alvo.curinga ? [alvo.curinga] : [])]) {
      const segmentos = t.replace(/\\/g, '/').split('/');
      if (estadoTransitorioDoGit(segmentos)) continue;
      const git = segmentos.some((s) => SEGMENTO_GIT.test(semEscape(s))
        || (s.startsWith('.') && /[*?[]/.test(s) && regexDoSegmento(s).test('.git')));
      if (git) return motivo(`"${alvo.t}"`);
    }
  }
  return null;
}

function apagar(prog, args, st) {
  const git = apagarGit(prog, args, st);
  if (git) return git;
  const explicito = ehRecursivo(prog, args, st);
  if (!explicito && !curingaViraRecursivo(prog, args)) return null;
  const m = apagarRecursivo(prog, args, st);
  // recursivo só porque o curinga pode virar `-rf`: a mensagem diz isso e o remédio
  return m && !explicito
    ? `${prog} com curinga no começo da palavra antes de \`--\`: o nome que a própria linha criar pode virar \`-rf\`, e então ${m}; escreva o caminho (\`${prog} ./*\`) ou ponha depois de \`--\``
    : m;
}

function apagarRecursivo(prog, args, st) {
  const alvos = alvosDe(prog, args);
  if (st.alvosDeFora || alvos.length === 0) return 'apagar recursivo barrado (D3): os alvos vêm de outro comando e o hook não os vê';
  for (const alvo of alvos) {
    // curinga: o padrão escrito (`rm -rf *` na raiz é a própria worktree) e cada nome que o disco pôs no lugar
    const m = (alvo.curinga ? apagarForaDaWorktree({ ...alvo, t: semEscape(alvo.curinga) }, st) : null) ?? apagarForaDaWorktree(alvo, st);
    if (m) return m;
  }
  return null;
}

const longa = (t, nome, minimo) => { const f = t.split('=')[0]; return f.length >= minimo && nome.startsWith(f); };
const curta = (t, letras) => /^-[a-zA-Z]+$/.test(t) && [...letras].some((l) => t.includes(l));

function opcoesGlobaisDoGit(args) {
  let i = 0;
  let outroRepo = false;
  let alias = false;
  let porFora = null; // opção que entrega config ou os programas do git por um caminho que o hook não lê
  const configs = [];
  const diretorios = [];
  const outras = [];
  while (i < args.length && args[i].t.startsWith('-')) {
    const w = args[i];
    const t = w.t;
    if (/^-c/.test(t)) {
      const par = t === '-c' ? args[i + 1] : { ...w, t: t.slice(2) };
      if (par) configs.push(par);
      alias ||= /^alias\./i.test(par?.t ?? '');
      i += t === '-c' ? 2 : 1;
      continue;
    }
    if (/^--(?:config-env(?:=|$)|exec-path=)/.test(t)) porFora ??= t.split('=')[0];
    if (/^--(?:git-dir|work-tree|namespace)=/.test(t)) outroRepo = true;
    const comValor = ['-C', '--git-dir', '--work-tree', '--namespace'].includes(t);
    outroRepo ||= comValor;
    if (t === '-C') diretorios.push(args[i + 1]);
    else outras.push(t);
    i += comValor || t === '--config-env' ? 2 : 1;
  }
  return { i, outroRepo, alias, porFora, configs, diretorios, outras };
}

function soNaPropriaBranch(flags, refspecs, outroRepo, st) {
  if (outroRepo || st.cwd === null || relativo(st.cwd, st.ctx.raiz) === null) return 'o hook não sabe a branch daquele repositório';
  if (!st.ctx.branch) return 'a worktree está sem branch (HEAD destacado)';
  if (flags.some((f) => f === '-d' || ['--all', '--branches', '--delete', '--prune'].includes(f))) return 'apaga ou empurra outras branches';
  for (const r of refspecs) {
    const [origem, destino = origem] = r.split(':');
    const alvo = destino.replace(/^refs\/heads\//, '');
    if (origem === '' || (alvo !== 'HEAD' && alvo !== st.ctx.branch)) return `"${r}" não é a branch da sessão (${st.ctx.branch})`;
  }
  return null;
}

// Curinga fora de aspas no argumento de um comando cuja flag o D3 lê: o disco de antes da linha não prova nada, porque a
// própria linha pode criar `./--force` antes (`touch ./--force; git push origin *`). Vale como argumento em variável.
const naoLido = (w) => w.din || Boolean(w.curinga);

function gitPush(resto, outroRepo, st) {
  if (resto.some(naoLido)) return 'git push com argumento em variável ou curinga: o hook não consegue conferir';
  const flags = textos(resto).filter((t) => t.startsWith('-'));
  const refspecs = textos(posicionais(resto, new Set(['-o', '--repo', '--push-option', '--receive-pack', '--exec']))).slice(1);
  if (flags.some((f) => curta(f, 'f') || longa(f, '--force', 4) || longa(f, '--mirror', 4))
    || refspecs.some((r) => r.startsWith('+'))) return 'git push --force/-f é barrado (D3)';
  const lease = flags.some((f) => longa(f, '--force-with-lease', 9));
  if (!lease && !st.ctx.envelope) return null;
  const m = soNaPropriaBranch(flags, refspecs, outroRepo, st);
  return m ? `${lease ? '--force-with-lease' : 'git push'} só na branch da própria sessão (D3): ${m}` : null;
}

function git(args, st) {
  const globais = opcoesGlobaisDoGit(args);
  const { i, outroRepo, alias } = globais;
  if (alias) return 'git -c alias.… esconde o comando: barrado';
  if (globais.porFora) return `git ${globais.porFora} troca a config ou os programas do git por fora da linha: barrado`;
  for (const par of globais.configs) {
    const m = configDaLinha(par, st);
    if (m) return m;
  }
  if (st.ctx.envelope) {
    const m = globaisComEnvelope(globais, st);
    if (m) return m;
  } else if (st.trocas.configGlobal) {
    return `${st.trocas.configGlobal} trocado antes do git aponta a config global para outro arquivo: barrado`;
  }
  if (args.slice(0, i).some((w) => w.curinga)) {
    return 'opção global do git com curinga (`git --e* status`): o nome que a própria linha criar vira opção; barrado';
  }
  const sub = args[i];
  if (!sub) return null;
  if (naoLido(sub)) return 'subcomando do git em variável ou curinga: o hook não consegue conferir';
  const resto = args.slice(i + 1);
  if (antesDoCorte(resto).some(PODE_SER_OPCAO)) {
    return `git ${sub.t} com curinga no começo da palavra antes de \`--\`: o nome que a própria linha criar vira opção; escreva o caminho (\`./*\`), ponha depois de \`--\` ou ponha o valor entre aspas (\`--grep='foo*'\`)`;
  }
  return d3DoGit(sub, resto, outroRepo, st)
    ?? comandosDoGit(sub.t, resto, st)
    ?? saidasDoGit(sub.t, resto, globais.diretorios, st)
    ?? (st.ctx.envelope ? foraDaTabela(sub.t, resto) : null);
}

function d3DoGit(sub, resto, outroRepo, st) {
  const flags = textos(resto);
  const variavel = () => (resto.some(naoLido) ? `git ${sub.t} com argumento em variável ou curinga: o hook não consegue conferir` : null);
  switch (sub.t) {
    case 'push':
      return gitPush(resto, outroRepo, st);
    case 'reset':
      return variavel() ?? (flags.some((f) => longa(f, '--hard', 4)) ? 'git reset --hard é barrado (D3)' : null);
    case 'clean':
      return variavel() ?? (flags.some((f) => curta(f, 'f') || longa(f, '--force', 4)) && flags.some((f) => curta(f, 'xX'))
        ? 'git clean -fdx é barrado (D3)' : null);
    case 'stash': {
      const verbo = resto[0];
      if (verbo && naoLido(verbo)) return variavel();
      const empurra = !verbo || verbo.t.startsWith('-') || verbo.t === 'push' || verbo.t === 'save';
      const temMensagem = flags.some((f) => /^-[a-zA-Z]*m/.test(f) || longa(f, '--message', 4));
      return empurra && !temMensagem ? 'git stash sem -m é barrado (D3): o stash é compartilhado entre as worktrees' : null;
    }
    case 'switch':
      return 'trocar de branch é barrado (D3)';
    case 'checkout': {
      const corte = flags.indexOf('--');
      const antes = corte < 0 ? resto : resto.slice(0, corte);
      const cria = antes.some((w) => curta(w.t, 'bB') || longa(w.t, '--orphan', 4) || longa(w.t, '--detach', 4));
      if (!cria && corte >= 0) return null;
      const alvos = antes.filter((w) => w.t === '-' || !w.t.startsWith('-')); // `-` é a branch anterior
      if (!cria && (alvos.length === 0 || (alvos.length === 1 && alvos[0].t === st.ctx.branch))) return null;
      return 'trocar de branch é barrado (D3); para restaurar arquivo use `git checkout -- <arquivo>`';
    }
    case 'rebase': {
      const alvos = posicionais(resto, new Set(['--onto', '-x', '--exec', '-s', '--strategy', '-X']));
      return alvos.length > 1 && alvos[1].t !== st.ctx.branch ? 'git rebase <base> <branch> troca de branch: barrado (D3)' : null;
    }
    default:
      return null;
  }
}

// ───── o git que executa o que vem em config, ambiente ou opção (D3), e o que ele grava ─────

/** Chave de config cujo valor o git executa. */
const CONFIG_COM_COMANDO = /^(?:core\.(?:fsmonitor|sshcommand|pager|editor|askpass|gitproxy|alternaterefscommand)|sequence\.editor|diff\.external|diff\..+\.(?:command|textconv)|merge\..+\.driver|filter\..+\.(?:clean|smudge|process)|(?:difftool|mergetool|browser|man)\..+\.(?:cmd|path)|credential(?:\..+)?\.helper|pager\..+|interactive\.difffilter|gpg(?:\..+)?\.program|uploadpack\.packobjectshook|remote\..+\.(?:uploadpack|receivepack)|trailer\..+\.(?:command|cmd))$/i;
/** Chave que traz comando de um arquivo ou pasta que o hook não lê: só o valor que desliga passa. */
const CONFIG_DE_FORA = /^(?:include(?:if\..+)?\.path|core\.hookspath|init\.templatedir|protocol\.(?:ext\.)?allow)$/i;

function configDoGit(chave, valor, st) {
  if (CONFIG_DE_FORA.test(chave)) {
    return ['', 'never'].includes(valor) || NADA.has(valor.toLowerCase()) ? null
      : `a config ${chave} traz comando de um lugar que o hook não lê: barrada`;
  }
  if (/^alias\./i.test(chave)) return avaliarTexto(valor.startsWith('!') ? valor.slice(1) : `git ${valor}`, 'bash', st);
  return CONFIG_COM_COMANDO.test(chave) ? avaliarTexto(valor.replace(/^!/, ''), 'bash', st) : null;
}

const parDeConfig = (t) => { const k = t.indexOf('='); return k < 0 ? [t, 'true'] : [t.slice(0, k), t.slice(k + 1)]; };

function configDaLinha(par, st) {
  const [chave, valor] = parDeConfig(par.t);
  if (par.din && /[$`%]/.test(chave)) return 'git -c com a chave em variável: o hook não consegue conferir';
  return configDoGit(chave, valor, st);
}

const CONFIG_INERTE = /^(?:core\.(?:quotepath|autocrlf|safecrlf|longpaths|abbrev)|color\.[\w.]+|advice\.\w+|log\.date)$/i;
const EDITOR_INERTE = ['true', ':'];
const PAGER_INERTE = ['cat', ''];
const GLOBAIS_COM_ENVELOPE = new Set(['--no-pager', '-P', '--no-optional-locks', '--literal-pathspecs']);

function globaisComEnvelope({ outras, diretorios, configs }, st) {
  const opcao = outras.find((o) => !GLOBAIS_COM_ENVELOPE.has(o));
  if (opcao) return `com envelope, git ${opcao} é barrado: opção global fora da lista`;
  let base = st.cwd;
  for (const d of diretorios) {
    if (d?.curinga) return `com envelope, git -C ${d.curinga} é barrado: curinga fora de aspas, o disco decide o diretório`;
    base = !d || d.din || base === null ? null : normalizar(d.t, base);
    if (base === null || relativo(base, st.ctx.raiz) === null) return 'com envelope, git -C só dentro da worktree';
  }
  const aninhado = diretorios.length ? outroRepositorio(base, st) : null;
  if (aninhado) return `com envelope, git -C é barrado: ${aninhado}`;
  const par = configs.find((w) => {
    const [chave, valor] = parDeConfig(w.t);
    if (w.din && !w.aspas) return true;
    if (CONFIG_INERTE.test(chave)) return false;
    if (/^core\.pager$/i.test(chave)) return !PAGER_INERTE.includes(valor);
    return !(/^(?:core|sequence)\.editor$/i.test(chave) && EDITOR_INERTE.includes(valor));
  });
  return par ? `com envelope, git -c ${par.t} é barrado: chave fora da lista` : null;
}

const ENV_COM_COMANDO = /^(?:GIT_(?:EXTERNAL_DIFF|SSH|SSH_COMMAND|PAGER|EDITOR|SEQUENCE_EDITOR|ASKPASS|PROXY_COMMAND)|SSH_ASKPASS|EDITOR|VISUAL|PAGER)$/i;
const ENV_QUE_TRAZ_CONFIG = /^GIT_(?:CONFIG(?!_NOSYSTEM$)\w*|EXEC_PATH|TEMPLATE_DIR)$/i;
const ENV_QUE_GRAVA = /^GIT_(?:TRACE\w*|INDEX_FILE)$/i;
const ENV_INERTE_DO_GIT = /^GIT_(?:AUTHOR_(?:NAME|EMAIL|DATE)|COMMITTER_(?:NAME|EMAIL|DATE)|TERMINAL_PROMPT|OPTIONAL_LOCKS|MERGE_AUTOEDIT|LITERAL_PATHSPECS|PROGRESS_DELAY|REFLOG_ACTION)$/i;
/** Trocam qual `git` roda ou de onde ele lê a config global. */
const ENV_DO_AMBIENTE = /^(?:PATH|HOME|HOMEDRIVE|HOMEPATH|USERPROFILE|XDG_CONFIG_HOME)$/i;

/**
 * Com envelope, o que NODE_OPTIONS aceita: memória, pilha e aviso. `--require`, `--import`, `--loader`, `--env-file`…
 * carregam código antes do comando da allowlist (L-20261204-032637-ca0c).
 */
const OPCAO_INERTE_DO_NODE = /^--(?:max-old-space-size|max-semi-space-size|stack-size|unhandled-rejections)=[\w.-]+$|^--(?:no-warnings|no-deprecation|trace-warnings|trace-deprecation|enable-source-maps|experimental-vm-modules)$/;
/** Pastas de estado e caixa do motor: trocadas, o `envelope --gravar` monta o envelope de um estado forjado. */
const ENV_DO_MOTOR = /^LUMINARIS_\w*_DIR$/i;

/**
 * O que o `gh` roda ou de onde lê a config (`gh help environment`): pager, navegador, editor, a pasta da config (que traz
 * `pager`, `browser` e `editor`) e o caminho do próprio gh que as extensões chamam. `%APPDATA%` é a pasta da config no
 * Windows. `EDITOR`, `VISUAL`, `PAGER`, `HOME` e `XDG_CONFIG_HOME` já são barrados pela regra do git.
 */
const ENV_DO_GH = /^(?:GH_(?:PAGER|BROWSER|EDITOR|CONFIG_DIR|PATH)|BROWSER|APPDATA)$/i;

/** Trocam de onde o git lê a config global (`~/.gitconfig`, `$XDG_CONFIG_HOME/git/config`). */
const ENV_DA_CONFIG_GLOBAL = /^(?:HOME|HOMEDRIVE|HOMEPATH|USERPROFILE|XDG_CONFIG_HOME)$/i;

/** Atribuição de ambiente (prefixo, `export`, `env`, `$env:`, `set`). `valor` nulo = expressão que o hook não lê. */
function ambiente(nome, valor, st) {
  const v = valor === null ? null : valor.t.toLowerCase() === '$null' ? '' : valor.t;
  // Sem envelope, trocar HOME só pesa se um git rodar depois: `git()` recusa (L-20261204-035015-0c3b).
  if (ENV_DA_CONFIG_GLOBAL.test(nome)) st.trocas.configGlobal = nome;
  if (st.ctx.envelope && ENV_DO_MOTOR.test(nome)) st.trocas.motor = nome;
  if (/^CDPATH$/i.test(nome) && st.cdpath) st.cdpath.ativo = true;
  // GLOBIGNORE liga o dotglob; BASHOPTS no ambiente liga as opções no bash filho
  if (/^(?:GLOBIGNORE|BASHOPTS)$/.test(nome)) return CURINGA_TROCADO;
  // `npm_config_call`, `npm_config_script_shell`, `npm_config_prefix`…: o npm/npx lê qualquer opção do ambiente, em
  // qualquer caixa (L-20261204-185013-ad6e, A1 da rodada 2). O `.npmrc` é a outra fonte e fica fora (L-20261204-222609-c1bb).
  if (st.ctx.envelope && /^npm_config_/i.test(nome)) return `com envelope a sessão não define ${nome}: muda o que o npm/npx roda`;
  // sem envelope, o `npm_config_call` é o `-c` do npx por outra porta: o texto passa pela mesma leitura (2a09)
  if (/^npm_config_call$/i.test(nome)) return textoDeChamada(v === null ? null : { ...valor, t: v }, st, nome);
  if (st.ctx.envelope && /^NODE_OPTIONS$/i.test(nome)) {
    // o node aceita `_` no lugar de `-` no nome de qualquer opção (`--max_old_space_size`): compara pelo nome com `-`
    // (L-20261204-185017-64e5); o valor depois do `=` fica como veio
    const nomeComHifen = (t) => t.replace(/^[^=]*/, (n) => n.replace(/_/g, '-'));
    const fora = v === null ? [] : v.split(/\s+/).filter((t) => t && !OPCAO_INERTE_DO_NODE.test(nomeComHifen(t)));
    return v === null || fora.length
      ? `com envelope, NODE_OPTIONS só leva opção de memória e aviso; ${fora[0] ?? 'expressão'} pode carregar código: barrado`
      : null;
  }
  if (st.ctx.envelope && ENV_DO_GH.test(nome)) {
    const inerte = (/^GH_PAGER$/i.test(nome) && PAGER_INERTE.includes(v)) || (/^GH_EDITOR$/i.test(nome) && EDITOR_INERTE.includes(v));
    return inerte ? null : `com envelope a sessão não define ${nome}: muda o que o gh executa ou de onde ele lê a config`;
  }
  if (st.ctx.envelope) {
    const inerte = ENV_INERTE_DO_GIT.test(nome)
      || (/^(?:GIT_EDITOR|GIT_SEQUENCE_EDITOR|EDITOR|VISUAL)$/i.test(nome) && EDITOR_INERTE.includes(v))
      || (/^(?:GIT_PAGER|PAGER)$/i.test(nome) && PAGER_INERTE.includes(v));
    return !inerte && (/^GIT_/i.test(nome) || ENV_COM_COMANDO.test(nome) || ENV_DO_AMBIENTE.test(nome))
      ? `com envelope a sessão não define ${nome}: muda o que o git executa` : null;
  }
  if (/^GIT_ALLOW_PROTOCOL$/i.test(nome)) {
    return v === null || /(?:^|:)ext(?:$|:)|[$%]/.test(v) ? `${nome} libera o transporte ext::, que roda comando: barrado` : null;
  }
  if (![ENV_COM_COMANDO, ENV_QUE_TRAZ_CONFIG, ENV_QUE_GRAVA].some((r) => r.test(nome))) return null;
  if (v === null) return `${nome} recebe uma expressão que o hook não lê: barrado`;
  if (ENV_COM_COMANDO.test(nome)) return avaliarTexto(v, 'bash', st);
  if (ENV_QUE_GRAVA.test(nome)) return gravacaoDoGit(v, st.cwd ?? st.ctx.raiz, st);
  return v === '' || NADA.has(v.toLowerCase()) ? null : `${nome} troca a config ou os programas do git: barrado`;
}

function atribuicao(w, st) {
  const m = /^([A-Za-z_]\w*)\+?=(.*)$/s.exec(w.t);
  return m ? ambiente(m[1], { ...w, t: m[2] }, st) : null;
}

function ambienteDoPwsh(variavel, valor, st) {
  const nome = /^\{?env:(\w+)\}?$/i.exec(variavel)?.[1];
  return nome ? ambiente(nome, valor, st) : null;
}

/**
 * Variável de nome dinâmico (`export $N=…`, `read $N`): o hook não sabe qual nome recebe o valor. Sozinha não roda
 * nada, então não é barrada na hora (L-20261204-185016-9031); a marca fica no shell e barra o próximo comando que
 * não seja builtin de variável ou de texto, porque ele (ou um git dentro dele) herdaria o ambiente que o hook não leu.
 */
const SEM_PROGRAMA = new Set(['export', 'declare', 'typeset', 'readonly', 'local', 'read', 'printf', 'mapfile',
  'readarray', 'for', 'select', 'getopts', 'echo', 'true', 'false', ':', 'test', '[', 'unset', 'shift', 'cd', 'pwd',
  'do', 'done', 'then', 'fi', 'else', 'elif', 'if', 'while', 'until', 'case', 'esac']);
function adiarNomeDinamico(st, motivo) {
  st.trocas.nomeDinamico ??= `${motivo}: o comando seguinte herdaria um ambiente que o hook não consegue conferir`;
}

/** `export X=…`, `set X=…` do cmd e `Set-Item Env:X …`. */
function ambientePorComando(prog, args, st) {
  if (st.dialeto === 'bash' && ['export', 'declare', 'typeset', 'readonly', 'local'].includes(prog)) {
    const flags = args.filter((w) => w.t.startsWith('-') && !w.din).map((w) => w.t).join('');
    const exporta = prog === 'export' || flags.includes('x');
    // `declare -n ref=GIT_PAGER`: o que se grava em `ref` depois vai para a variável apontada
    const referencia = prog !== 'export' && flags.includes('n');
    for (const w of args) {
      if (w.t.startsWith('-') && !w.din) continue;
      if (w.din && !/^[A-Za-z_]\w*\+?=/.test(w.t)) {
        if (w.t.includes('=') || exporta) adiarNomeDinamico(st, `${prog} de nome dinâmico (${w.t})`);
        continue;
      }
      // `declare -n r` sem alvo: o `r=GIT_PAGER` seguinte vira o alvo e o `r=curl` depois grava nele (L-20261204-185015-5d4f)
      if (referencia && !w.t.includes('=')) return `${prog} -n ${w.t} sem alvo na mesma palavra: o hook não segue a referência`;
      const alvo = referencia ? /^[A-Za-z_]\w*=([A-Za-z_]\w*)$/.exec(w.t)?.[1] : undefined;
      const m = alvo ? ambiente(alvo, null, st) : atribuicao(w, st) ?? (w.t.includes('=') ? null : exportado(w, st));
      if (m) return m;
    }
  }
  if (st.dialeto === 'bash') {
    // `for NOME in …` e `select NOME in …` gravam em NOME (`for ((…))` não tem nome); `getopts opções NOME` também
    const nomes = prog === 'for' || prog === 'select' ? args.slice(0, 1).filter((w) => !w.t.startsWith('('))
      : prog === 'getopts' ? args.slice(1, 2) : nomesQueRecebemValor(prog, args);
    for (const w of nomes) {
      if (w.din || !/^[A-Za-z_]\w*$/.test(w.t)) { adiarNomeDinamico(st, `${prog} grava numa variável de nome dinâmico`); continue; }
      st.vars.delete(w.t);
      const m = ambiente(w.t, null, st);
      if (m) return m;
    }
  }
  if (prog === 'set' && st.dialeto === 'cmd' && args.length) return atribuicao(palavraDe(textos(args).join(' ')), st);
  if (!['set-item', 'si', 'new-item', 'ni', 'set-content', 'sc', 'add-content', 'ac'].includes(prog)) return null;
  const k = args.findIndex((w) => /^env:/i.test(w.t));
  if (k < 0) return null;
  const nome = /^env:[\\/]?(\w+)$/i.exec(args[k].t)?.[1];
  if (!nome || (args[k].din && !args[k].aspas)) return `${prog} ${args[k].t}: nome de variável de ambiente que o hook não lê`;
  const v = args.findIndex((w) => /^-value$/i.test(w.t));
  const valor = v >= 0 ? args[v + 1] : posicionais(args.slice(k + 1))[0];
  return ambiente(nome, valor ?? null, st);
}

const REGISTRO = 'grava no registro do Windows (ambiente persistente, associação de programa, execução automática): barrado';
// cmdlets que só leem um caminho do registro; qualquer outro com caminho do registro é barrado (inclusive
// `Set-Location HKCU:`, que faria o caminho relativo seguinte cair no registro)
const LEITOR_DO_REGISTRO = new Set(['get-item', 'gi', 'get-itemproperty', 'gp', 'get-itempropertyvalue', 'gpv',
  'get-childitem', 'gci', 'ls', 'dir', 'test-path', 'resolve-path', 'rvpa', 'get-acl']);
const CAMINHO_DO_REGISTRO = /^(?:-\w+:)?(?:HK(?:CU|LM|CR|U|CC)|HKEY_\w+)(?::|\\|\/|$)|Registry::/i;
// cmdlets que recebem caminho de provedor do PowerShell (item, propriedade, local, conteúdo, ACL) e os aliases deles
const ALIAS_DE_PROVEDOR = new Set(['si', 'ni', 'ri', 'rm', 'del', 'erase', 'rd', 'rmdir', 'cpi', 'copy', 'cp', 'mi',
  'move', 'mv', 'rni', 'ren', 'cli', 'sl', 'cd', 'chdir', 'pushd', 'sc', 'ac', 'clc', 'ii']);
const CMDLET_DE_PROVEDOR = (prog) =>
  ALIAS_DE_PROVEDOR.has(prog) || PROPRIEDADE_QUE_GRAVA.has(prog)
  || /^[a-z]+-(?:item|itemproperty|location|content|acl|childitem)$/.test(prog);
// cmdlets de propriedade de item: no Windows, o alvo de escrita delas é o registro na prática; caminho em variável barra
const PROPRIEDADE_QUE_GRAVA = new Set(['set-itemproperty', 'sp', 'new-itemproperty', 'remove-itemproperty', 'rp',
  'rename-itemproperty', 'rnp', 'copy-itemproperty', 'cpp', 'move-itemproperty', 'mp', 'clear-itemproperty', 'clp']);

/**
 * Mudança persistente de ambiente ou do registro do Windows (L-20261204-…-5974), com e sem envelope: `setx`,
 * `reg add|delete|import|load|unload|restore|copy|save` e cmdlet do PowerShell que recebe caminho do registro sem ser
 * só leitor; `New-PSDrive` do provedor Registry. Arquivo de perfil (`~/.bashrc`, `$PROFILE`) e `wmic` ficam no resíduo
 * declarado no cabeçalho.
 */
function persistente(prog, args, dialeto) {
  if (prog === 'setx') return 'setx muda o ambiente de forma persistente (usuário/máquina): barrado';
  // o editor do registro importa um .reg em silêncio (`regedit /s x.reg`); o regini aplica um script de registro
  if (['regedit', 'regedt32', 'regini'].includes(prog)) return `${prog}: ${REGISTRO}`;
  if (prog === 'reg') {
    const sub = args[0];
    if (!sub || sub.din) return 'subcomando do reg em variável: o hook não consegue conferir';
    return /^(?:query|compare|export|flags|\/\?|-\?)$/i.test(sub.t) ? null : `reg ${sub.t}: ${REGISTRO}`;
  }
  if (['new-psdrive', 'ndr', 'mount'].includes(prog) && args.some((w) => /^registry$/i.test(w.t) || w.din)) {
    return `${prog} do provedor Registry: ${REGISTRO}`;
  }
  if (dialeto !== 'pwsh' || LEITOR_DO_REGISTRO.has(prog) || !CMDLET_DE_PROVEDOR(prog)) return null;
  if (args.some((w) => CAMINHO_DO_REGISTRO.test(w.t))) return `${prog} com caminho do registro: ${REGISTRO}`;
  // o caminho é o valor de -Path/-LiteralPath/-PSPath (ou `-Path:valor`); sem ele, qualquer palavra que não seja o
  // valor de -Name, -NewName, -Value, -Type ou -PropertyType pode ser o caminho posicional
  const k = args.findIndex((w) => /^-(?:literal|ps)?path(?::|$)/i.test(w.t));
  const candidatos = k >= 0 ? [/:./.test(args[k].t.slice(1)) ? args[k] : args[k + 1]]
    : args.filter((w, i) => !/^-(?:name|newname|value|type|propertytype)$/i.test(args[i - 1]?.t ?? ''));
  if (PROPRIEDADE_QUE_GRAVA.has(prog) && candidatos.some((w) => w?.din && !w.aspas)) {
    return `${prog} com caminho em variável: pode ${REGISTRO.replace('grava', 'gravar')}`;
  }
  return null;
}

/**
 * A única forma de `SetEnvironmentVariable` que passa: `[Environment]::SetEnvironmentVariable(NOME, VALOR[, ALVO])`
 * com NOME literal entre aspas, VALOR literal entre aspas ou uma variável `$x`, e ALVO ausente ou Process (o padrão).
 * Tudo o que o texto escreve de outro jeito (alvo User/Machine, argumento que é expressão, nome do método entre aspas,
 * `.Invoke`, `$t::`, crase) não prova o alvo Process e é barrado (5974, conjunto permitido).
 */
const SET_ENV_ESTRITO = new RegExp(String.raw`\[\s*(?:System\.)?Environment\s*\]\s*::\s*SetEnvironmentVariable\s*\(`
  + String.raw`\s*(?:'(\w+)'|"(\w+)")\s*,\s*(?:'([^']*)'|"([^"$]*)"|(\$\w+))\s*`
  + String.raw`(?:,\s*(?:'process'|"process"|\[\s*(?:System\.)?EnvironmentVariableTarget\s*\]\s*::\s*Process|0)\s*)?\)`, 'gi');

/**
 * `[Environment]::SetEnvironmentVariable` do PowerShell (L-20261204-164711-5974 e L-20261204-035015-0c3b): o parser
 * de palavras parte a chamada, então ela é lida no texto. Cada menção ao método (sem crase, que o PowerShell ignora
 * no nome) tem de estar dentro de uma chamada na forma estrita de `SET_ENV_ESTRITO`; senão é barrada. Também é barrado o
 * membro estático dinâmico (`::` seguido de aspa, `(`, `$` ou crase) e a reflexão (`GetMethod`, `InvokeMember`), que
 * chamam o método sem escrever o nome. O valor `$x` vai ao `ambiente` como expressão que o hook não lê.
 */
function setEnvironmentVariable(texto, st) {
  // `[Microsoft.Win32.Registry]::SetValue(…)`, `[Microsoft.Win32.RegistryKey]::OpenBaseKey(…)`: o registro pelo .NET
  // (L-20261204-…-5974). Leitura e escrita caem juntas: o hook não separa as duas pelo texto da chamada.
  const t = texto.replace(/`/g, '');
  if (/\[\s*(?:Microsoft\.Win32\.)?Registry(?:Key)?\s*\]\s*::/i.test(t)) return REGISTRO;
  if (/(?:\]|\$[\w:]+)\s*::\s*['"($`]/.test(texto)) return 'membro estático com nome dinâmico (`::` seguido de aspa, parêntese, $ ou crase): o hook não lê qual método roda; barrado';
  if (/\.\s*GetMethods?\s*\(|\bInvokeMember\b|\.\s*GetMember\s*\(/i.test(t)) return 'reflexão do .NET (GetMethod, InvokeMember): o hook não lê qual método roda; barrado';
  const cobertas = [];
  for (const m of t.matchAll(SET_ENV_ESTRITO)) {
    cobertas.push([m.index, m.index + m[0].length]);
    const valor = m[3] ?? m[4];
    const r = ambiente(m[1] ?? m[2], valor === undefined ? null : palavraDe(valor), st);
    if (r) return r;
  }
  for (const m of t.matchAll(/SetEnvironmentVariable/gi)) {
    if (!cobertas.some(([a, b]) => m.index >= a && m.index < b)) {
      return 'SetEnvironmentVariable fora da forma [Environment]::SetEnvironmentVariable(\'NOME\', \'valor\'[, \'Process\']): '
        + 'nome, valor ou alvo que o hook não lê não prova que o alvo é o processo (User e Machine mudam o ambiente de '
        + 'forma persistente); barrado';
    }
  }
  return null;
}

/** `export NOME` sem `=`: exporta o valor que a variável já tem; só é lido se veio de atribuição literal no mesmo texto. */
function exportado(w, st) {
  if (!/^[A-Za-z_]\w*$/.test(w.t)) return null;
  const valor = st.vars.get(w.t);
  return ambiente(w.t, valor === undefined ? null : palavraDe(valor), st);
}

/**
 * Builtins do bash que gravam numa variável um valor que o hook não lê: `printf -v NOME`, `read NOME…`,
 * `mapfile`/`readarray NOME` (L-20261204-035015-0c3b). Devolve as palavras que são nomes de variável.
 */
function nomesQueRecebemValor(prog, args) {
  if (prog === 'printf') {
    // `-v` só é opção na frente do formato; depois dele é argumento
    const w = args[0];
    if (!w || w.din || !w.t.startsWith('-v')) return [];
    return w.t === '-v' ? (args[1] ? [args[1]] : []) : [{ ...w, t: w.t.slice(2) }];
  }
  const comValor = { read: 'dnNptui', mapfile: 'dnOsuCc', readarray: 'dnOsuCc' }[prog];
  if (!comValor) return [];
  const nomes = [];
  for (let k = 0; k < args.length; k++) {
    const t = args[k].t;
    if (t === '--') { nomes.push(...args.slice(k + 1)); break; }
    if (/^-[A-Za-z]/.test(t) && !args[k].din) {
      // `-a NOME` (read) também grava; as letras de `comValor` consomem o resto ou a próxima palavra
      for (let j = 1; j < t.length; j++) {
        if (t[j] === 'a' || comValor.includes(t[j])) {
          const resto = t.slice(j + 1);
          const valor = resto ? { ...args[k], t: resto } : args[++k];
          if (t[j] === 'a' && valor) nomes.push(valor);
          break;
        }
      }
      continue;
    }
    nomes.push(args[k]);
  }
  return prog === 'read' ? nomes : nomes.slice(-1);
}

/**
 * Opção que entrega um comando ao git: as longas valem desde `--x`, porque o git aceita a abreviação única (`--e=` no
 * push) e barrar a ambígua não custa nada; a letra vem com as que consomem o resto do agrupamento antes dela.
 */
const COMANDO_EM_OPCAO = {
  rebase: { longas: ['--exec'], letra: 'x', comValor: 'sXC' },
  push: { longas: ['--receive-pack', '--exec'] },
  fetch: { longas: ['--upload-pack'] },
  pull: { longas: ['--upload-pack'] },
  clone: { longas: ['--upload-pack'], letra: 'u', comValor: 'bojc' },
  'ls-remote': { longas: ['--upload-pack', '--exec'] },
  'fetch-pack': { longas: ['--upload-pack', '--exec'] },
  'send-pack': { longas: ['--receive-pack', '--exec'] },
  archive: { longas: ['--exec'] },
  difftool: { longas: ['--extcmd'], letra: 'x', comValor: 't' },
  grep: { longas: ['--open-files-in-pager'], letra: 'O', comValor: 'efABCm', grudado: true },
};

function valorDaCurta(t, { letra, comValor }) {
  if (!letra || !/^-[^-]/.test(t)) return undefined;
  for (let j = 1; j < t.length; j++) {
    if (t[j] === letra) return t.slice(j + 1);
    if (comValor.includes(t[j])) break;
  }
  return undefined;
}

function comandosDoGit(sub, resto, st) {
  const avaliar = (texto) => (texto ? avaliarTexto(texto, 'bash', st) : null);
  // `bisect run` e `submodule foreach` recebem o comando em palavras ou num texto só
  const linha = (ws) => (ws.length === 1 ? avaliar(ws[0].t) : executar(ws, st));
  if (sub === 'bisect') return resto[0]?.t === 'run' ? linha(resto.slice(1)) : null;
  if (sub === 'submodule') {
    const k = resto.findIndex((w) => w.t === 'foreach');
    if (k < 0) return null;
    const depois = resto.slice(k + 1);
    return linha(depois.slice(primeiro(depois, new Set())));
  }
  if (sub === 'config') return configGravada(resto, st);
  if (sub === 'clone' || sub === 'init') {
    const m = templateDoGit(resto);
    if (m) return m;
  }
  if (sub === 'clone') {
    const m = configDoClone(resto, st);
    if (m) return m;
  }
  const regra = Object.hasOwn(COMANDO_EM_OPCAO, sub) ? COMANDO_EM_OPCAO[sub] : null;
  for (let k = 0; k < resto.length; k++) {
    const { t } = resto[k];
    if (t === '--') break;
    let valor;
    const longaComComando = regra?.longas.some((nome) => longa(t, nome, 3))
      || (sub === 'filter-branch' && /^--[\w-]+-filter(?:=|$)/.test(t));
    if (longaComComando) valor = t.includes('=') ? t.slice(t.indexOf('=') + 1) : regra?.grudado ? '' : resto[k + 1]?.t;
    else if (regra) {
      const colado = valorDaCurta(t, regra);
      if (colado !== undefined) valor = colado || (regra.grudado ? '' : resto[k + 1]?.t);
    }
    const m = avaliar(valor);
    if (m) return m;
  }
  return null;
}

/**
 * `git clone|init --template=<dir>` copia os hooks de uma pasta que o hook não lê, como `init.templateDir` e
 * `GIT_TEMPLATE_DIR` (L-20261204-032642-31b7). Vale da abreviação `--t` em diante; só o valor vazio, que desliga, passa.
 */
function templateDoGit(resto) {
  for (let k = 0; k < resto.length; k++) {
    const w = resto[k];
    if (w.t === '--') break;
    if (!w.t.startsWith('--') || !longa(w.t, '--template', 3)) continue;
    const valor = w.t.includes('=') ? w.t.slice(w.t.indexOf('=') + 1) : resto[k + 1]?.t;
    if (w.din || valor === undefined || valor !== '') return `git --template traz hooks de uma pasta que o hook não lê: barrado`;
  }
  return null;
}

/**
 * `git clone -c|--config <chave>=<valor>` grava a config no repositório novo e o git a usa já no checkout (o
 * `core.fsmonitor` roda): mesma regra do `git -c` (`configDaLinha`), com e sem envelope (L-20261204-164710-c61a).
 * Vale `--config`, `--config=`, a abreviação desde `--c`, `-c` solto e no fim de um agrupamento (`-qc`, `-cX=Y`).
 */
const CURTA_DE_CONFIG_DO_CLONE = { letra: 'c', comValor: 'bouj' };

function configDoClone(resto, st) {
  for (let k = 0; k < resto.length; k++) {
    const w = resto[k];
    if (w.t === '--') break;
    let par;
    if (w.t.startsWith('--') && longa(w.t, '--config', 3)) {
      par = w.t.includes('=') ? { ...w, t: w.t.slice(w.t.indexOf('=') + 1) } : resto[k + 1];
    } else {
      const colado = valorDaCurta(w.t, CURTA_DE_CONFIG_DO_CLONE);
      if (colado === undefined) continue;
      par = colado ? { ...w, t: colado } : resto[k + 1];
    }
    if (!par) continue;
    if (par.din && !/=/.test(par.t)) return 'git clone -c com a config em variável: o hook não consegue conferir';
    const m = configDaLinha(par, st);
    if (m) return m.replace(/^git -c/, 'git clone -c');
  }
  return null;
}

/** `git config <chave> <valor>` grava o que o git vai executar depois. */
function configGravada(resto, st) {
  if (textos(resto).some((t) => /^(?:-l$|-e$|--(?:get|unset|list|remove-section|rename-section|edit))/.test(t))) return null;
  let p = posicionais(resto, new Set(['-f', '--file', '--blob', '--type', '--default', '--comment', '--value']));
  if (p[0]?.t === 'set') p = p.slice(1);
  else if (['get', 'list', 'unset', 'rename-section', 'remove-section', 'edit'].includes(p[0]?.t)) return null;
  return p.length < 2 ? null : configDoGit(p[0].t, p[1].t, st);
}

function gravacaoDoGit(alvo, base, st) {
  if (apontaSegredo(alvo, st.ctx.paths)) return `"${alvo}" é caminho de segredo (D1)`;
  // com envelope, o arquivo que o git grava passa pela mesma regra do Write (escopo e `.git`)
  if (st.ctx.envelope) return decidirEscrita(alvo, { ...st.ctx, cwd: base });
  return ehEntrada(relativo(normalizar(alvo, base), st.ctx.raiz)) ? ENTRADA_E_DO_MOTOR : null;
}

function saidasDoGit(sub, resto, diretorios, st) {
  const base = diretorios.reduce((b, d) => normalizar(d?.t ?? '', b), st.cwd ?? st.ctx.raiz);
  const alvos = [];
  for (let k = 0; k < resto.length; k++) {
    const { t } = resto[k];
    if (t === '--') break;
    if (t.startsWith('--') && (longa(t, '--output', 4) || longa(t, '--output-directory', 4))) {
      alvos.push(t.includes('=') ? t.slice(t.indexOf('=') + 1) : resto[k + 1]?.t);
    } else if (['format-patch', 'archive', 'bugreport', 'diagnose'].includes(sub) && t.startsWith('-o')) {
      alvos.push(t.slice(2) || resto[k + 1]?.t);
    }
  }
  if (sub === 'bundle') {
    const p = posicionais(resto);
    if (p[0]?.t === 'create') alvos.push(p[1]?.t);
  }
  for (const alvo of alvos) {
    const m = alvo ? gravacaoDoGit(alvo, base, st) : null;
    if (m) return m;
  }
  return null;
}

// ───── com envelope o git falha fechado ─────

const nomes = (...listas) => new Set(listas.join(' ').split(' ').filter(Boolean));
const LONGAS_DE_DIFF = 'patch no-patch stat numstat shortstat dirstat summary compact-summary patch-with-stat patch-with-raw raw '
  + 'name-only name-status check color no-color color-words word-diff word-diff-regex unified find-renames find-copies '
  + 'find-copies-harder break-rewrites no-renames diff-filter relative no-relative ignore-space-at-eol ignore-space-change '
  + 'ignore-all-space ignore-blank-lines ignore-cr-at-eol exit-code quiet cached staged merge-base abbrev no-abbrev full-index '
  + 'binary text pickaxe-all pickaxe-regex src-prefix dst-prefix no-prefix histogram patience minimal diff-algorithm '
  + 'function-context inter-hunk-context submodule ignore-submodules no-ext-diff no-textconv stat-width stat-count';
const COM_VALOR_DE_LOG = 'max-count skip since until after before author committer grep';
const LONGAS_DE_LOG = `${COM_VALOR_DE_LOG} oneline graph decorate no-decorate format pretty abbrev-commit no-abbrev-commit all `
  + 'branches tags remotes first-parent merges no-merges min-parents max-parents reverse follow date relative-date '
  + 'left-right left-only right-only cherry-pick cherry-mark cherry ancestry-path topo-order date-order author-date-order '
  + 'regexp-ignore-case extended-regexp fixed-strings perl-regexp invert-grep all-match walk-reflogs simplify-by-decoration '
  + 'full-history no-walk boundary source cc parents children show-pulls not';
const COM_VALOR_DE_COMMIT = 'message file reuse-message author date trailer fixup squash';

/**
 * Um subcomando por linha do `git …` que o BRIEF dá a um papel. `curtas` não leva valor; `grudadas` leva valor opcional
 * colado; `separadas` e as longas de `comValor` consomem o argumento seguinte. O que não está aqui é barrado, inclusive
 * abreviado: `--output`, `--ext-diff`, `--exec`/`-x` e o que ainda não existe.
 */
const TABELA_DO_GIT = {
  status: {
    curtas: 'sbvz', grudadas: 'u', separadas: '', comValor: nomes(),
    longas: nomes('short branch porcelain long untracked-files ignored verbose show-stash ahead-behind no-ahead-behind '
      + 'renames no-renames find-renames column no-column null ignore-submodules'),
  },
  add: {
    curtas: 'AunvN', grudadas: '', separadas: '', comValor: nomes(),
    longas: nomes('all no-all update intent-to-add dry-run verbose ignore-removal no-ignore-removal renormalize chmod '
      + 'ignore-errors sparse refresh'),
  },
  commit: {
    curtas: 'avqsoi', grudadas: 'u', separadas: 'mFC', comValor: nomes(COM_VALOR_DE_COMMIT),
    longas: nomes(COM_VALOR_DE_COMMIT, 'cleanup all amend no-edit allow-empty allow-empty-message only include signoff '
      + 'no-signoff quiet verbose dry-run short porcelain long branch status no-status reset-author untracked-files no-gpg-sign'),
  },
  diff: { curtas: 'puswbRzaW', grudadas: 'UMCBl', separadas: 'SGO', numero: true, comValor: nomes(), longas: nomes(LONGAS_DE_DIFF) },
  log: {
    curtas: 'puswbRzaWgiEFmc', grudadas: 'UMCBl', separadas: 'nSGOL', numero: true, comValor: nomes(COM_VALOR_DE_LOG),
    longas: nomes(LONGAS_DE_DIFF, LONGAS_DE_LOG),
  },
  rebase: {
    curtas: 'qvfknm', grudadas: 'rC', separadas: 'X', comValor: nomes('onto strategy-option'),
    longas: nomes('onto continue abort skip quit show-current-patch autosquash no-autosquash autostash no-autostash '
      + 'keep-base fork-point no-fork-point root quiet verbose stat no-stat no-ff force-rebase merge rebase-merges '
      + 'no-rebase-merges keep-empty no-keep-empty empty strategy-option committer-date-is-author-date reset-author-date '
      + 'ignore-date signoff reapply-cherry-picks no-reapply-cherry-picks ignore-whitespace whitespace'),
  },
  push: {
    curtas: 'uqvnfd', grudadas: '', separadas: '', comValor: nomes(),
    longas: nomes('set-upstream quiet verbose dry-run porcelain progress no-progress force-with-lease force-if-includes '
      + 'force delete atomic thin no-thin'),
  },
  // sem `--upload-pack`, `--recurse-submodules`, `--force`, `--update-head-ok`; o remoto e o refspec são conferidos abaixo
  fetch: {
    curtas: 'qvptn', grudadas: '', separadas: 'j', comValor: nomes('depth jobs'),
    longas: nomes('quiet verbose prune no-prune tags no-tags all dry-run progress no-progress depth jobs'),
  },
};
// `git show` lê como o `git log -p`: a mesma tabela barra `--output`, `--ext-diff` e `--textconv`
TABELA_DO_GIT.show = TABELA_DO_GIT.log;

function foraDaTabela(sub, resto) {
  const regra = Object.hasOwn(TABELA_DO_GIT, sub) ? TABELA_DO_GIT[sub] : null;
  if (!regra) return null; // subcomando fora da tabela: quem barra é a allowlist do papel
  const barra = (w, porque) => `com envelope, git ${sub} "${w.t}" é barrado: ${porque}`;
  const ws = resto.flatMap((w) => (w.aspas ? [w] : chaves(w.t).map((t) => ({ ...w, t }))));
  for (let k = 0; k < ws.length; k++) {
    const w = ws[k];
    if (w.t === '--') break;
    if (w.din && !(w.aspas && /^(?:--[\w-]+=|-[A-Za-z])/.test(w.t))) return barra(w, 'argumento em variável pode virar opção');
    if (w.t.length < 2 || !w.t.startsWith('-') || (regra.numero && /^-\d+$/.test(w.t))) continue;
    let consome = false;
    if (w.t.startsWith('--')) {
      const nome = w.t.slice(2).split('=')[0];
      if (!regra.longas.has(nome)) return barra(w, 'opção fora da lista do subcomando');
      consome = !w.t.includes('=') && regra.comValor.has(nome);
    } else {
      for (let j = 1; j < w.t.length; j++) {
        if (regra.curtas.includes(w.t[j])) continue;
        if (regra.grudadas.includes(w.t[j])) break;
        if (regra.separadas.includes(w.t[j])) { consome = j === w.t.length - 1; break; }
        return barra(w, `-${w.t[j]} fora da lista do subcomando`);
      }
    }
    if (!consome) continue;
    k++;
    if (ws[k]?.din && !ws[k].aspas) return barra(ws[k], 'valor em variável sem aspas pode virar opção');
  }
  if (sub !== 'push' && sub !== 'fetch') return null;
  const [remoto, ...refspecs] = posicionais(resto, new Set(['--depth', '--jobs', '-j']));
  if (remoto && !/^\w[\w.-]*$/.test(remoto.t)) return barra(remoto, 'o destino tem de ser o nome de um remoto');
  // `git fetch origin main:main` ou `+x:y` grava ref local; o fetch só traz para as refs do remoto
  const grava = sub === 'fetch' ? refspecs.find((w) => w.t.includes(':') || w.t.startsWith('+')) : undefined;
  return grava ? barra(grava, 'refspec que grava ref local') : null;
}

/**
 * Com envelope, o `gh pr …` da allowlist só leva as opções da sua linha (L-20261204-58ef). Fica de fora o que abre
 * navegador ou editor (`-w/--web`, `-e/--editor`), o que lê arquivo de recuperação (`--recover`) e o que ainda não existe.
 * Argumento em variável fora do valor de uma opção pode virar opção (o pflag lê `"--web"` com aspas): barrado.
 */
const OPCOES_DO_GH = {
  create: {
    comValor: nomes('-t --title -b --body -F --body-file -B --base -H --head -l --label -r --reviewer -a --assignee '
      + '-m --milestone -p --project -T --template'),
    sem: nomes('-d --draft -f --fill --fill-first --fill-verbose --dry-run --no-maintainer-edit'),
  },
  view: { comValor: nomes('--json -q --jq -t --template'), sem: nomes('-c --comments') },
  checks: { comValor: nomes('--json -q --jq -t --template -i --interval'), sem: nomes('--watch --required --fail-fast') },
  diff: { comValor: nomes('--color'), sem: nomes('--name-only --patch') },
};
const COM_VALOR_GLOBAL_DO_GH = nomes('-R --repo');

function ghComEnvelope(args, p) {
  const regra = p[0]?.t === 'pr' && Object.hasOwn(OPCOES_DO_GH, p[1]?.t) ? OPCOES_DO_GH[p[1].t] : null;
  if (!regra) return null; // fora da linha: quem barra é a allowlist do papel
  const barra = (w, porque) => `com envelope, gh pr ${p[1].t} "${w.t}" é barrado: ${porque}`;
  const comValor = (o) => regra.comValor.has(o) || COM_VALOR_GLOBAL_DO_GH.has(o);
  for (let k = 0; k < args.length; k++) {
    const w = args[k];
    if (w.t === '--') {
      const din = args.slice(k + 1).find((x) => x.din);
      return din ? barra(din, 'argumento em variável') : null;
    }
    if (w.din) return barra(w, 'argumento em variável pode virar opção');
    if (!w.t.startsWith('-') || w.t === '-') continue;
    const nome = w.t.split('=')[0];
    if (w.t.startsWith('--')) {
      if (comValor(nome)) { if (!w.t.includes('=')) k++; continue; }
      if (regra.sem.has(nome) && !w.t.includes('=')) continue;
      return barra(w, 'opção fora da lista do subcomando');
    }
    // curtas do pflag: `-dR x`, `-tTítulo` (valor colado) ou `-d`
    let consome = false;
    for (let j = 1; j < w.t.length; j++) {
      const o = `-${w.t[j]}`;
      if (regra.sem.has(o)) continue;
      if (comValor(o)) { consome = j === w.t.length - 1; break; }
      return barra(w, `${o} fora da lista do subcomando`);
    }
    if (consome) k++;
  }
  return null;
}

/**
 * Com envelope, `cd`, `ls` e `cat` da allowlist (L-20261204-58ef): opção só da lista fechada de cada um e nenhum argumento
 * em variável (`cat "$f"` lê o que o hook não viu). O `cat` lê como o Read: o caminho real do link também é conferido.
 */
const OPCOES_DE_LEITOR = {
  bash: {
    cd: /^-[LPe@]+$/,
    ls: /^-[1aAbBcCdfFgGhHiklLmnNopqQrRsStuUvwxXZ]+$|^--(?:all|almost-all|human-readable|recursive|reverse|size|directory|classify|inode|numeric-uid-gid|no-group|dereference|si|group-directories-first|full-time|color(?:=(?:auto|always|never))?|sort=(?:none|size|time|version|extension|name)|time-style=[\w+%:-]+|format=(?:long|single-column|across|commas|verbose|horizontal|vertical))$/,
    cat: /^-[AbeEnstTuv]+$|^--(?:show-all|number-nonblank|show-ends|number|squeeze-blank|show-tabs|show-nonprinting)$/,
  },
  // PowerShell: `cd`, `ls` e `cat` são Set-Location, Get-ChildItem e Get-Content
  pwsh: {
    cd: /^-(?:path|literalpath)$/i,
    ls: /^-(?:path|literalpath|recurse|force|name|directory|file|hidden|depth|filter|include|exclude)$/i,
    cat: /^-(?:path|literalpath|totalcount|head|first|tail|last|raw|encoding)$/i,
  },
};

function leitorComEnvelope(prog, args, st) {
  const opcoes = (OPCOES_DE_LEITOR[st.dialeto] ?? OPCOES_DE_LEITOR.bash)[prog];
  for (const w of args) {
    if (w.din) return `com envelope, ${prog} "${w.t}" é barrado: argumento em variável ou expansão que o hook não lê`;
    if (w.t.startsWith('-') && w.t !== '-' && w.t !== '--' && !opcoes.test(w.t)) {
      return `com envelope, ${prog} "${w.t}" é barrado: opção fora da lista do comando`;
    }
    if (prog === 'cat' && !w.t.startsWith('-') && st.cwd !== null) {
      const abs = normalizar(w.t, st.cwd);
      if (ehSegredo(real(abs), st.ctx.paths)) return `"${w.t}" leva a caminho de segredo (D1)`;
    }
  }
  return null;
}

const NPM_INSTALL = new Set(['install', 'i', 'in', 'ins', 'inst', 'insta', 'instal', 'isnt', 'isnta', 'isntal', 'isntall', 'add']);
const NPM_CI = new Set(['ci', 'clean-install', 'ic', 'install-clean', 'isntall-clean', 'install-ci-test', 'cit', 'clean-install-test', 'sit']);
const NPM_COM_VALOR = new Set(['--prefix', '-C', '-w', '--workspace', '--userconfig', '--registry', '--loglevel', '--cache']);
/** Opções do npm sem valor que podem vir antes do subcomando sem engolir a palavra seguinte. */
const NPM_SEM_VALOR = new Set(['-s', '--silent', '-q', '--quiet', '-d', '-dd', '-ddd', '--verbose', '-y', '--yes',
  '--workspaces', '-ws', '--include-workspace-root', '--if-present', '--json', '--offline', '--prefer-offline',
  '--no-audit', '--no-fund', '--ignore-scripts']);
/**
 * Onde `node_modules` é junção, só passam os subcomandos que não gravam nele (conjunto permitido, eeac). `audit` só
 * sem `fix`; `config` só `get`/`list`; `version` só sem argumento (com argumento grava o package.json e roda scripts).
 */
const NPM_SEGURO_EM_WORKTREE = new Set(['run', 'run-script', 'rum', 'urn', 'test', 't', 'tst', 'start', 'exec', 'x',
  'ls', 'list', 'la', 'll', 'view', 'v', 'info', 'show', 'outdated', 'explain', 'why', 'help', 'root', 'prefix', 'bin',
  'query', 'fund', 'audit', 'config', 'c', 'version']);

/** O subcomando seguro só na forma que não grava: `audit` sem `fix`, `config get|list`, `version` sem argumento. */
function formaSegura(sub, resto) {
  if (resto.some((w) => w.din)) return false;
  if (sub === 'audit') return !resto.some((w) => w.t === 'fix');
  if (sub === 'config' || sub === 'c') {
    return resto.every((w) => ['--json', '-l', '--long'].includes(w.t) || !w.t.startsWith('-'))
      && ['get', 'list', 'ls'].includes(posicionais(resto)[0]?.t ?? 'list');
  }
  if (sub === 'version') return resto.every((w) => w.t === '--json');
  return true;
}

/**
 * Em worktree, `node_modules` é junção para o depósito compartilhado (`scripts/worktree-deps.mjs`,
 * D-2026-11-04-RECURSOS-LOCAIS): o que grava em `node_modules` mexe nas dependências de todas as worktrees
 * (L-20261204-013313-eeac). Responde se o npm roda onde há junção: na raiz da worktree, na pasta onde o npm roda (o cwd
 * e o valor de **cada** `--prefix`/`-C`, porque o npm de um workspace grava no `node_modules` da raiz) ou nas de cima
 * até a raiz. Devolve o motivo ou `null` (checkout principal, onde `node_modules` é pasta). O que o texto não resolve
 * conta como junção: `--prefix`/`-C` em variável ou sem valor, grafia abreviada ou colada (`--pref`, `-prefix`,
 * `-Cserver`), `--userconfig`/`--globalconfig` (o arquivo pode trocar o prefix) e o cwd desconhecido.
 */
function depositoCompartilhado(args, st) {
  const fim = args.findIndex((w) => w.t === '--');
  const opcoes = fim < 0 ? args : args.slice(0, fim);
  const prefixos = [];
  for (let k = 0; k < opcoes.length; k++) {
    const t = opcoes[k].t;
    if (!t.startsWith('-')) continue;
    const nome = t.replace(/^-+/, '').split('=')[0].toLowerCase();
    if (opcoes[k].din && /[$`~]/.test(nome)) return `com ${t}, nome de opção que o hook não lê`;
    if (t === '-C' || nome === 'prefix') {
      const valor = t.includes('=') ? { ...opcoes[k], t: t.slice(t.indexOf('=') + 1) } : opcoes[k + 1];
      if (!valor || valor.din || valor.curinga || valor.t === '') return `com ${t} que o hook não lê`;
      prefixos.push(valor.t);
    } else if (/^-C./.test(t) || (nome.length >= 2 && 'prefix'.startsWith(nome))) {
      return `com ${t}, grafia do --prefix que o hook não resolve`;
    } else if (/^(?:user|global)config$/.test(nome)) {
      return `com ${t}, arquivo de configuração que pode trocar o --prefix`;
    }
  }
  if (st.cwd === null && prefixos.every((p) => !absoluto(p))) return 'num diretório que o hook não conhece';
  if (st.cwd === null && prefixos.some((p) => !absoluto(p))) return 'com --prefix relativo a um diretório que o hook não conhece';
  const raiz = normalizar(st.ctx.raiz);
  const juncao = (dir) => lstatSync(`${dir}/node_modules`, { throwIfNoEntry: false })?.isSymbolicLink();
  // revisão 1 do #1524: a junção pode nascer na própria linha (`node scripts/worktree-deps.mjs && npm install`); a
  // worktree ligada (`.git` arquivo gitdir:) conta como junção mesmo antes dela existir, sem olhar o node_modules
  const worktree = (dir) => lstatSync(`${dir}/.git`, { throwIfNoEntry: false })?.isFile();
  const pastas = [...prefixos.map((p) => normalizar(p, st.cwd ?? raiz)), ...(st.cwd === null ? [] : [normalizar(st.cwd)]), raiz];
  for (let dir of pastas) {
    for (;;) {
      if (juncao(dir)) return `em ${(relativo(dir, raiz) ?? dir) || '.'}, onde node_modules é junção`;
      if (worktree(dir)) return `em ${(relativo(dir, raiz) ?? dir) || '.'}, worktree, onde node_modules é (ou vira) junção`;
      const acima = dir.slice(0, dir.lastIndexOf('/'));
      if (dir === raiz || relativo(dir, raiz) === null || acima === dir || acima === '') break;
      dir = acima;
    }
  }
  return null;
}

function npm(args, st) {
  const i = primeiro(args, NPM_COM_VALOR);
  const sub = args[i];
  if (!sub) return null;
  if (sub.din) return 'subcomando do npm em variável: o hook não consegue conferir';
  const resto = args.slice(i + 1);
  if (NPM_INSTALL.has(sub.t) && posicionais(resto, NPM_COM_VALOR).length) {
    return 'npm install <pacote> é barrado (D3): use harness/sandbox/instalar.mjs';
  }
  if (NPM_CI.has(sub.t)) return 'npm ci é barrado em worktree (D3): use node scripts/worktree-deps.mjs';
  if (st.ctx.envelope) {
    // o npm lê `-c`/`--call` em qualquer posição antes de `--`, até antes do subcomando (`npm -c "…" exec tsc`)
    const fim = args.findIndex((w) => w.t === '--');
    const c = (fim < 0 ? args : args.slice(0, fim)).find((w) => OPCAO_DE_CHAMADA(w.t));
    if (c) return `com envelope, o npm não recebe -c/--call ("${c.t}"): o texto vai ao shell do npm (cmd.exe no Windows), que o hook não lê`;
  }
  const m = depositoCompartilhado(args, st);
  if (m) {
    // opção desconhecida antes do subcomando engole a palavra seguinte (`npm --foo run install` roda o install)
    const estranha = args.slice(0, i).find((w, k, a) => w.t.startsWith('-') && !NPM_SEM_VALOR.has(w.t)
      && !NPM_COM_VALOR.has(w.t) && !(k > 0 && NPM_COM_VALOR.has(a[k - 1].t))
      && !(w.t.includes('=') && NPM_COM_VALOR.has(w.t.split('=')[0])));
    if (estranha) return `npm com "${estranha.t}" antes do subcomando ${m}: o hook não sabe se ela engole a palavra seguinte`;
    if (!NPM_SEGURO_EM_WORKTREE.has(sub.t) || !formaSegura(sub.t, resto)) {
      return `npm ${sub.t} ${m}: ali só passam os subcomandos do npm que não gravam em node_modules (run, test, start, exec, `
        + 'ls, view, outdated, audit sem fix, config get…); para as dependências use node scripts/worktree-deps.mjs';
    }
  }
  if (NPM_INSTALL.has(sub.t)) return null;
  if (sub.t === 'exec' || sub.t === 'x') return executorDePacote(resto, st, true);
  let script = null;
  let depois = resto;
  if (['run', 'run-script', 'rum', 'urn'].includes(sub.t)) {
    const k = primeiro(resto, NPM_COM_VALOR);
    if (resto[k]?.din) return 'npm run com script em variável: o hook não consegue conferir';
    script = resto[k]?.t ?? null;
    depois = resto.slice(k + 1);
  } else if (['test', 't', 'tst'].includes(sub.t)) script = 'test';
  if (script === null || !SCRIPT_DE_SUITE.test(script)) return null;
  return temEscopo(textos(depois), [...JEST_ESCOPO, ...VITEST_ESCOPO]) ? null : SEM_ESCOPO;
}

/**
 * pnpm e yarn (9383): o que cada um tem de comando próprio, as opções conhecidas antes dele e o subconjunto que não grava
 * em `node_modules`. Palavra fora de `comandos` é script do package.json ou, sem script, binário (`pnpm tsc`, `yarn tsc`):
 * o hook a avalia como programa. `recursive`/`multi`/`m` do pnpm só repetem o comando seguinte em cada pacote.
 */
const GERENCIADOR = {
  pnpm: {
    comValor: new Set(['-C', '--dir', '--filter', '-F', '--filter-prod', '--reporter', '--loglevel', '--workspace-concurrency',
      '--test-pattern', '--changed-files-ignore-pattern', '--resume-from']),
    semValor: new Set(['-r', '--recursive', '-w', '--workspace-root', '-s', '--silent', '--parallel', '--stream',
      '--aggregate-output', '--if-present', '--no-bail', '--bail', '--sort', '--no-sort', '--reverse', '--color', '--no-color',
      '--json', '--fail-if-no-match', '--include-workspace-root']),
    repete: new Set(['recursive', 'multi', 'm']),
    comandos: new Set(['add', 'install', 'i', 'update', 'up', 'upgrade', 'remove', 'rm', 'uninstall', 'un', 'link', 'ln',
      'unlink', 'import', 'rebuild', 'rb', 'prune', 'fetch', 'install-test', 'it', 'patch', 'patch-commit', 'patch-remove',
      'dedupe', 'deploy', 'audit', 'exec', 'dlx', 'create', 'run', 'run-script', 'test', 't', 'tst', 'start', 'init',
      'publish', 'pack', 'list', 'ls', 'll', 'la', 'outdated', 'why', 'licenses', 'store', 'root', 'bin', 'config', 'c',
      'get', 'set', 'setup', 'env', 'server', 'self-update', 'doctor', 'cat-file', 'cat-index', 'find-hash', 'help',
      'approve-builds', 'ignored-builds', 'cache', 'catalog', 'access', 'adduser', 'bugs', 'deprecate', 'dist-tag', 'docs',
      'edit', 'home', 'info', 'issues', 'login', 'logout', 'owner', 'ping', 'prefix', 'profile', 'pkg', 'repo', 's', 'se',
      'search', 'set-script', 'show', 'star', 'stars', 'team', 'token', 'unpublish', 'unstar', 'v', 'version', 'view',
      'whoami', 'uni', 'dislink', 'ci', 'clean-install', 'install-clean', 'restart', 'stop']),
    seguros: new Set(['run', 'run-script', 'start', 'test', 't', 'tst', 'exec', 'dlx', 'ls', 'list', 'll', 'la', 'why',
      'outdated', 'licenses', 'root', 'bin', 'help', 'audit', 'config', 'c', 'get', 'store', 'cache', 'cat-file', 'cat-index',
      'find-hash', 'info', 'view', 'v', 'show', 'bugs', 'docs', 'home', 'issues', 'repo', 'search', 's', 'se', 'ping',
      'whoami', 'prefix']),
  },
  yarn: {
    comValor: new Set(['--cwd']),
    semValor: new Set(['-s', '--silent', '--verbose', '--offline', '--no-progress', '--json', '--non-interactive']),
    repete: new Set(),
    comandos: new Set(['access', 'add', 'audit', 'autoclean', 'bin', 'cache', 'check', 'config', 'constraints', 'create',
      'dedupe', 'dlx', 'exec', 'explain', 'generate-lock-entry', 'global', 'help', 'import', 'info', 'init', 'install',
      'licenses', 'link', 'list', 'login', 'logout', 'node', 'npm', 'outdated', 'owner', 'pack', 'patch', 'patch-commit',
      'plugin', 'policies', 'publish', 'rebuild', 'remove', 'run', 'search', 'set', 'stage', 'tag', 'team', 'unlink',
      'unplug', 'up', 'upgrade', 'upgrade-interactive', 'version', 'versions', 'why', 'workspace', 'workspaces',
      // grafias que a lista do `yarn help` (1.22) não mostra e o hook não confirmou: contam como comando que grava
      'generateLockEntry', 'upgradeInteractive', 'i', 'r', 'rm', 'un', 'uninstall', 'update', 'ln', 'rb', 'isntall']),
    seguros: new Set(['run', 'exec', 'bin', 'help', 'info', 'licenses', 'list', 'outdated', 'why', 'audit', 'config',
      'versions', 'explain', 'dlx', 'node']),
  },
};

/** A forma do comando seguro que não grava: `audit` sem `fix`, `config get|list`, `store path|status`, `cache list|view`. */
function formaSeguraDoGerenciador(sub, resto) {
  if (resto.some((w) => w.din)) return false;
  const p = posicionais(resto)[0]?.t;
  if (sub === 'audit') return !resto.some((w) => /^--fix(?:=|$)/.test(w.t) || w.t === 'fix');
  if (sub === 'config' || sub === 'c') return ['get', 'list', undefined].includes(p);
  if (sub === 'store') return ['path', 'status'].includes(p);
  if (sub === 'cache') return ['list', 'view', 'dir'].includes(p);
  return true;
}

/**
 * `pnpm`/`yarn` (9383, decisão "Só em worktree" do eeac): onde `node_modules` é junção (`depositoCompartilhado`, com
 * `--dir`/`--cwd` lidos como `--prefix`), só passa o conjunto que não grava; opção desconhecida antes do comando, comando
 * em variável e `yarn` sem comando (é o install) são barrados. Em qualquer lugar, `exec`/`dlx` e o binário do fallback
 * são avaliados como programa.
 */
function gerenciador(prog, args, st) {
  const g = GERENCIADOR[prog];
  let i = 0;
  let estranha = null;
  for (; i < args.length && args[i].t.startsWith('-'); i++) {
    const t = args[i].t;
    if (['--version', '-v', '--help', '-h'].includes(t)) return null;
    if (t === '--') { i++; break; }
    if (g.comValor.has(t)) { i++; continue; }
    if (g.semValor.has(t) || (t.includes('=') && g.comValor.has(t.split('=')[0]))) continue;
    estranha ??= t;
  }
  while (args[i] && !args[i].din && g.repete.has(args[i].t)) i++;
  const sub = args[i];
  const resto = args.slice(i + 1);
  // `--dir`/`-C`/`--cwd` valem antes ou depois do comando (`pnpm install --dir x`): toda opção até `--` é avaliada
  const fim = args.findIndex((w) => w.t === '--');
  const comoPrefixo = (fim < 0 ? args : args.slice(0, fim)).map((w) => {
    const m = /^--(?:dir|cwd)(=.*)?$/.exec(w.t);
    return m ? { ...w, t: `--prefix${m[1] ?? ''}` } : w;
  });
  const m = depositoCompartilhado(comoPrefixo, st);
  if (m) {
    if (estranha) return `${prog} com "${estranha}" antes do comando ${m}: o hook não sabe se ela engole a palavra seguinte`;
    if (sub?.din) return `comando do ${prog} em variável ${m}: o hook não consegue conferir`;
    const naoGrava = sub ? !g.comandos.has(sub.t) || (g.seguros.has(sub.t) && formaSeguraDoGerenciador(sub.t, resto))
      : prog === 'pnpm';
    if (!naoGrava && !(prog === 'yarn' && sub?.t === 'workspace')) {
      return `${prog} ${sub?.t ?? '(sem comando, que é o install)'} ${m}: ali só passa o que não grava em node_modules `
        + '(run, test, exec, ls, why, outdated, audit sem fix, config get…); para as dependências use node scripts/worktree-deps.mjs';
    }
  }
  // comando em variável fora da junção: segue como antes do 9383 (não conferido; resíduo declarado no cabeçalho)
  if (!sub || sub.din) return null;
  if (prog === 'yarn' && sub.t === 'workspace') {
    // `yarn workspace <nome> <comando…>`: o comando roda como `yarn <comando…>` dentro do pacote
    return resto.length < 2 ? null : gerenciador(prog, [...args.slice(0, i), ...resto.slice(1)], st);
  }
  if (sub.t === 'exec' || sub.t === 'dlx') return executorDePacote(resto, st);
  if (prog === 'yarn' && sub.t === 'node') return executar([sub, ...resto], st); // `yarn node x.js` é o node
  return g.comandos.has(sub.t) ? null : executar([sub, ...resto], st);
}

/**
 * `corepack <pnpm|yarn|npm…>` roda o gerenciador: lido como ele. O resto do corepack (`enable`, `use`, `install`, `up`)
 * grava shims ou roda o install: barrado onde `node_modules` é junção.
 */
function corepack(args, st) {
  const sub = args.find((w) => !w.t.startsWith('-'));
  if (args.some((w) => ['--version', '-v', '--help', '-h'].includes(w.t)) && (!sub || args.indexOf(sub) > 0)) return null;
  // `corepack pnpm@9 install`: a versão fixada não muda o comando
  const versao = sub && !sub.din ? sub.t.replace(/(?<=.)@[^/@]*$/, '') : null;
  const nome = versao === 'yarnpkg' ? 'yarn' : versao; // `corepack yarnpkg` é o yarn
  if (['pnpm', 'yarn', 'npm', 'npx', 'pnpx'].includes(nome)) return executar([{ ...sub, t: nome }, ...args.slice(args.indexOf(sub) + 1)], st);
  const m = depositoCompartilhado([], st);
  return m ? `corepack ${sub?.t ?? ''} ${m}: o corepack grava shims ou roda o install; ali use node scripts/worktree-deps.mjs` : null;
}

/**
 * O texto do `-c` vai ao `script-shell` do npm (cmd.exe no Windows, sh fora), e o hook o lê como bash
 * (L-20261204-231027-b978). Só passa o texto feito dos caracteres que as duas leituras leem igual: letra, dígito,
 * espaço e `_ . , / : = @ + -`. Todo o resto é recusado, porque cada um diverge em algum ponto: `'` e `"` citam
 * diferente, `\` não escapa no cmd, `^` escapa só no cmd, `%`/`!` expandem só no cmd, `#` comenta só no bash
 * (`echo x #& git reset --hard` são dois comandos no cmd), `&`, `|`, `;`, `<`, `>` e `()` separam ou agrupam diferente,
 * `$`, `` ` ``, `*`, `?`, `[`, `{`, `~` expandem só no bash, e a quebra de linha. Vale em qualquer plataforma, porque o
 * hook não lê o `script-shell` configurado.
 */
const MESMA_LEITURA_NO_CMD = /^[A-Za-z0-9 _.,/:=@+-]*$/;

/**
 * O texto que o npm entrega ao shell dele: o `-c`/`--call` do npx e o `npm_config_call` do ambiente, que é a mesma
 * opção lida por outra porta (2a09). `texto` nulo ou `din` = o hook não lê; fora do conjunto do cmd.exe, barrado.
 */
function textoDeChamada(texto, st, origem) {
  if (texto === null || texto?.din) return `${origem} com texto de variável: o hook não consegue conferir`;
  const diverge = (texto?.t ?? '').split('').find((ch) => !MESMA_LEITURA_NO_CMD.test(ch));
  if (diverge !== undefined) {
    return `${origem} com ${JSON.stringify(diverge)} no texto: o cmd.exe (shell do npm no Windows) lê diferente do bash; `
      + 'o texto só leva letra, dígito, espaço e _ . , / : = @ + -; rode o pacote direto';
  }
  return avaliarTexto(texto?.t ?? '', 'bash', st, st.ctx.envelope !== null);
}

/**
 * `npx`, `npm exec`, `pnpm dlx` e parentes: o programa de verdade é o pacote. Opção que o hook não conhece pode levar
 * valor ou não (`--no` engole a palavra seguinte no npx-cli): as duas leituras são avaliadas e vale a primeira barreira
 * (L-20261204-222611-1d65). `-c`/`--call` em qualquer grafia que o npm aceita (`-c=`, `---c`, `-yc`) leva o texto.
 */
function executorDePacote(args, st, formaNpm = false) {
  const vistas = new Map(); // leitura por posição: as leituras se juntam e o custo fica linear
  const leitura = (inicio) => {
    if (!vistas.has(inicio)) { vistas.set(inicio, null); vistas.set(inicio, ler(inicio)); }
    return vistas.get(inicio);
  };
  const ler = (i) => {
    for (; i < args.length && args[i].t.startsWith('-'); i++) {
      const t = args[i].t;
      if (t === '--') { i++; break; }
      if (OPCAO_DE_CHAMADA(t)) {
        const igual = t.indexOf('=');
        return textoDeChamada(igual >= 0 ? { ...args[i], t: t.slice(igual + 1) } : args[i + 1], st, 'npx -c');
      }
      if (NPX_SEM_VALOR.has(t) || t.includes('=')) continue;
      if (['-p', '--package', '-w', '--workspace'].includes(t)) { i++; continue; }
      // desconhecida: com valor (pula uma palavra) ou sem valor (segue o laço)
      const comValor = leitura(i + 2);
      if (comValor) return comValor;
    }
    const pacote = args[i];
    return pacote ? executar([{ ...pacote, t: pacote.t.replace(/(?<=.)@[^/@]*$/, '') }, ...args.slice(i + 1)], st) : null;
  };
  return leitura(0) ?? foraDoConjunto(args, st, formaNpm);
}

/**
 * `-c`, `--call`, `--call=`, `---c`, `-yc` (o nopt do npm abre combinação de letra curta): o texto vai ao shell do
 * npm, que no Windows é o cmd.exe, onde a aspa simples não protege nada (A1 da rodada 2 do #1522).
 */
const OPCAO_DE_CHAMADA = (t) => /^-+call(?:=|$)/.test(t) || /^-{2,}c(?:=|$)/.test(t) || /^-[A-Za-z]*c[A-Za-z]*(?:=|$)/.test(t);

/**
 * Com envelope, o `npx` só roda pacote do conjunto fechado (L-20261204-185013-ad6e): `npx cross-env mv …` e
 * `npx rimraf …` passavam porque `npx` está na allowlist do implementador. Valor é o nome do binário; versão só onde
 * o binário é o próprio pacote (`tsc@x` e `depcruise@x` baixariam outro pacote do registro).
 */
const CONJUNTO_DO_NPX = new Map([['jest', true], ['tsc', false], ['vitest', true], ['prisma', true], ['tsx', true],
  ['eslint', true], ['next', true], ['turbo', true], ['ts-node', true], ['depcruise', false],
  ['playwright', true]]); // `npx playwright screenshot` é a rotina de verificar sites (L-20261204-224441-02a4)
// Opções sem valor conferidas no pré-parser do `npx` (npm/bin/npx-cli.js): `--no` vira `--no-yes`, que engole a palavra
// seguinte, e por isso fica fora. `-w` só leva valor que não começa com `-`, como lá.
const NPX_SEM_VALOR = new Set(['-y', '--yes', '--no-install', '-q', '--quiet', '--offline', '--prefer-offline']);

function foraDoConjunto(args, st, formaNpm = false) {
  if (!st.ctx.envelope) return null;
  const barra = (porque) => `com envelope, o npx só roda pacote do conjunto fechado (${[...CONJUNTO_DO_NPX.keys()].join(', ')}): ${porque}`;
  const pacotes = [];
  let chamada = false;
  let duplo = false;
  let i = 0;
  for (; i < args.length; i++) {
    const t = args[i].t;
    if (t === '--') { i++; duplo = true; break; }
    if (!t.startsWith('-')) break;
    if (NPX_SEM_VALOR.has(t)) continue;
    const igual = /^(-p|--package|-w|--workspace|--call)=(.*)$/s.exec(t); // `-c=` o laço de cima não lê: fica barrado
    const nome = igual?.[1] ?? t;
    if (!['-p', '--package', '-w', '--workspace', '-c', '--call'].includes(nome)) return barra(`a opção "${t}" não está entre as conhecidas`);
    if (nome === '-c' || nome === '--call') chamada = true;
    const valor = igual ? { ...args[i], t: igual[2] } : args[i + 1];
    if (!igual && !((nome === '-w' || nome === '--workspace') && /^-/.test(valor?.t ?? '-'))) i++;
    if (nome === '-p' || nome === '--package') pacotes.push(valor);
    if ((nome === '-w' || nome === '--workspace') && valor?.din) return barra(`o workspace "${valor.t}" vem de variável`);
  }
  if (!chamada || args[i]) pacotes.push(args[i]);
  for (const p of pacotes) {
    if (!p) continue;
    if (p.din) return barra(`o pacote "${p.t}" vem de variável`);
    const m = /^([a-z][a-z0-9._-]*)(?:@([\w.^~*+-]+))?$/.exec(p.t);
    if (!m) return barra(`"${p.t}" não é nome de pacote com versão comum (caminho, apelido ou outra origem)`);
    if (!CONJUNTO_DO_NPX.has(m[1])) return barra(`"${m[1]}" está fora`);
    if (m[2] !== undefined && !CONJUNTO_DO_NPX.get(m[1])) return barra(`"${p.t}": ${m[1]} com versão baixaria outro pacote`);
  }
  // Pacote do conjunto, mas o texto do `-c` vai ao shell do npm (cmd.exe no Windows), que relê aspas de outro jeito:
  // o hook não interpreta um segundo dialeto, recusa (A1 da rodada 2 do #1522).
  if (chamada) return 'com envelope, o npx não roda -c/--call: o texto vai ao shell do npm (cmd.exe no Windows), que o hook não lê; rode o pacote direto';
  // `npm exec` lê como opção dele o que vem depois do pacote (`npm exec tsc --version` imprime a versão do npm); o
  // `npx` põe `--` antes do pacote e não lê.
  if (formaNpm && !duplo) {
    const fim = args.findIndex((w, k) => k > i && w.t === '--');
    const opcao = args.slice(i + 1, fim < 0 ? args.length : fim).find((w) => w.t.startsWith('-'));
    if (opcao) return `com envelope, o npm exec lê "${opcao.t}" como opção do npm, não do pacote: use npx ou npm exec -- <pacote> …`;
  }
  return null;
}

/**
 * Comando que um programa da allowlist roda por dentro (`npx -c`, `heavy-slot.cjs … --`): com envelope, passa também
 * pela allowlist do papel, senão `npx -c "mv .harness fora"` entra pela porta do `npx` (L-20261204-032632-540a).
 */
/**
 * Argumento que o cmd.exe relê (heavy-slot e shim `.cmd`/`.bat`): a aspa dupla dentro dele fecha a citação e o que vem
 * depois vira comando do cmd (`'a" & npx rimraf x & "b'`, medido com echo). Vale com e sem envelope. Sem medida: `%`,
 * PowerShell 7 e argumento de variável (L-20261204-224440-293a).
 */
function aspaQueOCmdRele(ws, porque) {
  const w = ws.slice(1).find((x) => x.t.includes('"'));
  return w ? `argumento com aspa dupla ("${w.t}"): ${porque}, e a aspa fecha a citação no cmd.exe: barrado` : null;
}

function aninhado(ws, st) {
  const m = executar(ws, st);
  return m ?? (st.ctx.envelope && ws.length ? naAllowlist(ws, st.ctx) : null);
}

/**
 * O arquivo que `node <script>` carrega, em minúsculas (L-20261204-232658-4cb8 e L-20261204-231029-3ef1). Regra sobre a
 * classe "o mesmo arquivo com outra grafia": o caminho é normalizado (`//`, `/./`, `..`, `\`, ponto e espaço no fim),
 * resolvido como o node resolve a entrada (extensão omitida, pasta com `index.js` ou `main` do package.json) quando o
 * arquivo existe, e seguido nos links (`real`). A caixa sai porque o sistema de arquivos do Windows não a distingue.
 * Com o arquivo ausente (ou o diretório desconhecido), as regexes de `noNode` aceitam as formas sem extensão e de pasta.
 */
function scriptDoNode(w, st) {
  if (!w) return '';
  let alvo = normalizar(w.t, st.cwd ?? '');
  if (absoluto(alvo)) {
    try { alvo = normalizar(requerer.resolve(alvo)); } catch { /* ausente: fica o caminho escrito */ }
    alvo = real(alvo);
  }
  return alvo.toLowerCase();
}

function noNode(prog, args, st) {
  const i = primeiro(args, COM_VALOR_NODE);
  if (args[i]?.curinga) return `${prog} com o script em curinga fora de aspas ("${args[i].curinga}"): o disco decide o que roda, o hook não consegue conferir`;
  const script = scriptDoNode(args[i], st);
  const resto = args.slice(i + 1);
  if (/(?:^|\/)heavy-slot\.cjs$/.test(script)) {
    const corte = resto.findIndex((w) => w.t === '--');
    if (corte < 0) return null;
    const ws = resto.slice(corte + 1);
    return aspaQueOCmdRele(ws, 'o heavy-slot cita cada argumento uma vez para o cmd.exe (scripts/heavy-slot.cjs:174-186) e o shim .cmd relê %*')
      ?? aninhado(ws, st);
  }
  // `script` já vem normalizado e em minúsculas (scriptDoNode); as formas sem extensão e de pasta valem quando o arquivo
  // não existe para o hook resolver
  if (/(?:^|\/)npm\/bin\/npx-cli(?:\.js)?$/.test(script)) return executorDePacote(resto, st);
  if (/(?:^|\/)jest(?:-cli)?\/bin\/jest(?:\.js)?$|(?:^|\/)\.bin\/jest$/.test(script)) return executar([palavraDe('jest'), ...resto], st);
  if (/(?:^|\/)vitest\/vitest\.mjs$|(?:^|\/)\.bin\/vitest$/.test(script)) return executar([palavraDe('vitest'), ...resto], st);
  if (/(?:^|\/)node_modules\/prisma(?:\/build(?:\/index(?:\.js)?)?)?$|(?:^|\/)prisma\/build\/index(?:\.js)?$|(?:^|\/)\.bin\/prisma$/.test(script)) return executar([palavraDe('prisma'), ...resto], st);
  if (/(?:^|\/)npm\/bin\/npm-cli(?:\.js)?$/.test(script)) return npm(resto, st);
  const antes = textos(args);
  const run = antes.indexOf('--run');
  if (prog === 'node' && run >= 0) return npm([palavraDe('run'), ...args.slice(run + 1)], st);
  if (antes.includes('--test') && posicionais(args, COM_VALOR_NODE).length === 0) return SEM_ESCOPO;
  return null;
}

const COM_VALOR_DO_ENVOLTORIO = {
  sudo: ['-u', '-g', '-C', '-h', '-p', '-r', '-t', '-U'], doas: ['-u', '-C'], env: ['-u', '-C', '--unset', '--chdir'],
  nice: ['-n', '--adjustment'], ionice: ['-c', '-n', '-p'], stdbuf: ['-i', '-o', '-e'], time: ['-o', '-f'],
  timeout: ['-s', '-k', '--signal', '--kill-after'], nohup: [], setsid: [], winpty: [], builtin: [], exec: ['-a'],
  command: [], call: [], wsl: ['-d', '-u', '--cd', '--distribution', '--user'],
  xargs: ['-I', '-n', '-P', '-L', '-d', '-E', '-s', '-a', '--arg-file', '--delimiter', '--max-args', '--max-procs'],
};

function shellFilho(prog, args, st, redirs) {
  const daEntrada = () => {
    const texto = redirs.find((r) => r.op === '<<<');
    if (texto) return avaliarTexto(texto.t, SHELLS_PWSH.has(prog) ? 'pwsh' : 'bash', st);
    return redirs.some((r) => r.op === '<<') ? null : `${prog} lendo da entrada: o hook não vê o que roda`;
  };
  if (SHELLS_POSIX.has(prog)) {
    const c = args.findIndex((w) => /^-[a-z]*c[a-z]*$/.test(w.t));
    if (shellTrocaOCuringa(c >= 0 ? args.slice(0, c + 1) : args)) return CURINGA_TROCADO;
    if (c >= 0) return avaliarTexto(posicionais(args.slice(c + 1))[0]?.t ?? '', 'bash', st);
    return posicionais(args).length ? null : daEntrada();
  }
  if (prog === 'cmd') {
    const c = args.findIndex((w) => /^\/\/?[ck]$/i.test(w.t));
    return c >= 0 ? avaliarTexto(textos(args.slice(c + 1)).join(' '), 'cmd', st) : daEntrada();
  }
  const comValor = /^-(?:ex|ep|executionpolicy|workingdirectory|wd|version|windowstyle|w|inputformat|outputformat|configurationname)/i;
  for (let i = 0; i < args.length; i++) {
    const f = args[i].t.toLowerCase();
    if (f.length > 1 && f.startsWith('-')) {
      if (f === '-ec' || '-encodedcommand'.startsWith(f)) return 'powershell -EncodedCommand esconde o comando: barrado';
      if ('-command'.startsWith(f)) return avaliarTexto(textos(args.slice(i + 1)).join(' '), 'pwsh', st);
      if ('-file'.startsWith(f)) return null;
      if (comValor.test(f)) i++;
    } else if (f === '-') return daEntrada();
    else return avaliarTexto(textos(args.slice(i)).join(' '), 'pwsh', st);
  }
  return daEntrada();
}

function find(args, st) {
  if (args.some(PODE_SER_OPCAO)) return 'find com curinga no começo da palavra: o nome que a própria linha criar vira expressão (`-delete`, `-exec`); ponha o padrão entre aspas (`-name \'*.ts\'`) ou escreva o caminho (`./*`)';
  const inicio = [];
  for (const w of args) { if (/^[-(!]/.test(w.t)) break; inicio.push(w); }
  if (args.some((w) => w.t === '-delete')) {
    for (const alvo of inicio.length ? inicio : [palavraDe('.')]) {
      const m = apagarForaDaWorktree(alvo, st);
      if (m) return m;
    }
  }
  for (let i = 0; i < args.length; i++) {
    if (!/^-(?:exec|execdir|ok|okdir)$/.test(args[i].t)) continue;
    let fim = i + 1;
    while (fim < args.length && args[fim].t !== ';' && args[fim].t !== '+') fim++;
    const m = executar(args.slice(i + 1, fim), { ...st, alvosDeFora: true });
    if (m) return m;
    i = fim;
  }
  return null;
}

/**
 * O curinga é lido com as opções padrão do bash (sem dotglob, extglob, nocaseglob, globstar, nullglob, failglob, com
 * globskipdots): quem as troca muda o que `*` alcança (`shopt -s dotglob` faz `server/*` trazer o `.env`). Lido nas
 * palavras, depois das aspas e da chave: `shopt -s dotglo''b` e `dotglo{b,}` são `dotglob`.
 */
const CURINGA_TROCADO = 'shopt/bash -O de opção de curinga (dotglob, extglob, nocaseglob, globstar…), GLOBIGNORE ou '
  + 'BASHOPTS trocam o que o curinga alcança: barrado';
const OPCAO_DE_CURINGA = (w) => w.din || /glob|nocase/i.test(w.t);

/** `shopt` que liga ou desliga (`-s`/`-u`, ou flag em variável) uma opção de curinga ou uma em variável. */
function trocaOCuringa(args) {
  const flags = args.filter((w) => w.t.startsWith('-') && !w.din).map((w) => w.t.slice(1)).join('');
  const muda = /[su]/.test(flags) || args.some((w) => w.din);
  return muda && args.some((w) => (w.din || !w.t.startsWith('-')) && OPCAO_DE_CURINGA(w));
}

/** `bash -O dotglob`, `-Odotglob`, `+O dotglob` antes do texto. */
function shellTrocaOCuringa(args) {
  for (let k = 0; k < args.length; k++) {
    const m = /^[-+][A-Za-z]*O(.*)$/.exec(args[k].t);
    if (!m || args[k].aspas) continue;
    const nome = m[1] !== '' ? { ...args[k], t: m[1] } : args[k + 1];
    if (!nome || OPCAO_DE_CURINGA(nome)) return true;
  }
  return false;
}

/** Um comando simples já sem atribuição nem palavra reservada: desembrulha e aplica o D3 e o segredo. */
function executar(ws, st, redirs = []) {
  if (ws.length === 0) return null;
  if (++st.passos.n > 200) return 'comando aninhado demais para conferir';
  const [cabeca, ...args] = ws;
  const base = cabeca.t.replace(/\\/g, '/').split('/').pop();
  if (cabeca.din && /[$`%]/.test(base)) return `o programa vem de variável ou substituição ("${cabeca.t}"): o hook não consegue conferir`;
  if (cabeca.curinga) return `o programa é curinga fora de aspas ("${cabeca.curinga}"): o disco decide o que roda, o hook não consegue conferir`;
  const prog = nomeDe(cabeca.t);
  if (st.trocas.nomeDinamico && !SEM_PROGRAMA.has(prog)) return st.trocas.nomeDinamico;
  const segredo = () => segredoNos(prog, args, st);
  if (prog === 'shopt' && st.dialeto === 'bash' && trocaOCuringa(args)) return CURINGA_TROCADO;
  if (/\.(?:cmd|bat)$/i.test(base)) {
    const m = aspaQueOCmdRele(ws, `o shim ${base} relê %* no cmd.exe`);
    if (m) return m;
  }

  if (prog in COM_VALOR_DO_ENVOLTORIO) {
    if (prog === 'command' && args.some((w) => /^-[vV]$/.test(w.t))) return null;
    const comValor = new Set(COM_VALOR_DO_ENVOLTORIO[prog]);
    let i = primeiro(args, comValor);
    if (prog === 'env') {
      for (; /^[A-Za-z_]\w*=/.test(args[i]?.t ?? ''); i++) {
        const m = atribuicao(args[i], st);
        if (m) return m;
      }
    }
    if (prog === 'timeout') i++;
    return segredoNos(prog, args.slice(0, i), st)
      ?? executar(args.slice(i), { ...st, alvosDeFora: st.alvosDeFora || prog === 'xargs' }, redirs);
  }
  if (prog === '.' || prog === 'source') return segredo() ?? (st.dialeto === 'pwsh' ? executar(args, st) : null);
  if (SHELLS_POSIX.has(prog) || SHELLS_PWSH.has(prog) || prog === 'cmd') return segredo() ?? shellFilho(prog, args, st, redirs);
  if (['eval', 'iex', 'invoke-expression'].includes(prog)) {
    const corpo = args.filter((w) => !/^-command$/i.test(w.t));
    if (corpo.length === 0 || corpo.some((w) => w.din)) return `${prog} com texto que o hook não vê: barrado`;
    return avaliarTexto(textos(corpo).join(' '), prog === 'eval' ? 'bash' : 'pwsh', st);
  }
  if (['start-process', 'saps'].includes(prog) || (prog === 'start' && st.dialeto === 'pwsh')) {
    const linha = args.filter((w) => !/^-(?:filepath|argumentlist|args|nonewwindow|wait|passthru)$/i.test(w.t));
    return segredo() ?? avaliarTexto(textos(linha).join(' ').replace(/,/g, ' '), 'pwsh', st);
  }
  if (prog === 'npx' || prog === 'bunx' || prog === 'pnpx') return executorDePacote(args, st);
  // `yarnpkg` é o mesmo binário do yarn (revisão 1 do #1529, A2)
  if (prog === 'pnpm' || prog === 'yarn' || prog === 'yarnpkg') return gerenciador(prog === 'yarnpkg' ? 'yarn' : prog, args, st);
  if (prog === 'corepack') return corepack(args, st);
  if (prog === 'find') return segredo() ?? find(args, st);

  const s = segredo() ?? ambientePorComando(prog, args, st) ?? persistente(prog, args, st.dialeto);
  if (s) return s;
  if (REDE.has(prog)) return `${prog} é barrado (D3)`;
  if (GRAVADORES.has(prog)) {
    const alvo = args.find((w) => ehEntrada(relativo(normalizar(w.t, st.cwd ?? st.ctx.raiz), st.ctx.raiz)));
    if (alvo) return ENTRADA_E_DO_MOTOR;
  }
  if (APAGAR.has(prog)) return apagar(prog, args, st);
  if (prog === 'git') return git(args, st);
  if (prog === 'gh') {
    const p = posicionais(args, new Set(['-R', '--repo']));
    if (p.slice(0, 2).some((w) => w.din)) return 'subcomando do gh em variável: o hook não consegue conferir';
    if (p[0]?.t === 'pr' && p[1]?.t === 'merge') return 'gh pr merge é barrado (D3)';
    return st.ctx.envelope ? ghComEnvelope(args, p) : null;
  }
  if (st.ctx.envelope && ['cd', 'ls', 'cat'].includes(prog)) return leitorComEnvelope(prog, args, st);
  if (prog === 'npm') return npm(args, st);
  if (prog === 'prisma') {
    const p = posicionais(args, new Set(['--schema', '--config']));
    if (p[0]?.t !== 'migrate') return null;
    if (p[1]?.din) return 'prisma migrate com subcomando em variável: o hook não consegue conferir';
    return ['reset', 'deploy'].includes(p[1]?.t) ? `prisma migrate ${p[1].t} é barrado (D3)` : null;
  }
  if (prog === 'jest' || prog === 'vitest') return testeSemEscopo(prog, textos(args)) ? SEM_ESCOPO : null;
  if (prog === 'turbo') return textos(args).some((a) => SCRIPT_DE_SUITE.test(a)) ? SEM_ESCOPO : null;
  if (prog === 'node' || prog === 'tsx') return noNode(prog, args, st);
  return null;
}

const RESERVADAS = new Set(['if', 'then', 'elif', 'else', 'fi', 'do', 'done', 'while', 'until', '!', 'coproc']);

/** Tira palavra reservada e atribuição da frente e troca variável de valor literal conhecido na mesma linha. */
function preparar(palavras, st) {
  const ws = [...palavras];
  const guardar = (nome, valor) => { if (valor && !valor.din) st.vars.set(nome, valor.t); else st.vars.delete(nome); };
  for (;;) {
    const t = ws[0]?.t ?? '';
    if (ws.length === 0) break;
    if (!ws[0].aspas && RESERVADAS.has(t)) ws.shift();
    else if (st.dialeto === 'bash' && ATRIBUICAO.test(t)) {
      const [, nome, subscrito, mais, valor] = /^([A-Za-z_]\w*)(\[.*?\])?(\+?)=(.*)$/s.exec(t);
      // com envelope, subscrito em atribuição e lista com `[` são recusados: o bash avalia o índice como conta, e a conta
      // roda a substituição guardada no conteúdo da variável (`x='a[$(cmd)]'; a[x]=1`)
      if (st.ctx.envelope && (subscrito || (ws[0].lista && valor.includes('[')))) {
        st.recusa ??= `com envelope, "${t}" é recusado: índice de lista em atribuição é conta do terminal (avalia variável como expressão)`;
      }
      // `x+=` junta ao valor conhecido: o texto guardado é o da soma (`x='$(git '; x+='reset --hard)'`)
      const antes = mais && !subscrito && !ws[0].din ? st.vars.get(nome) : undefined;
      if (typeof antes === 'string' && /\$\(|`/.test(antes + valor)) {
        for (const s of substituicoes(antes + valor, true)) {
          const m = guardadoQueRoda(s, st);
          if (m && st.relida) st.relida.guardado ??= m;
          else st.recusa ??= m;
        }
      }
      // `nome[i]=` troca um elemento: o valor de `nome` deixa de ser conhecido
      guardar(nome, subscrito ? null : { ...ws[0], t: typeof antes === 'string' ? antes + valor : valor });
      st.recusa ??= ambiente(nome, { ...ws[0], t: valor }, st);
      ws.shift();
    } else if (st.dialeto === 'pwsh' && t.startsWith('$') && /^\+?=$/.test(ws[1]?.t ?? '')) {
      guardar(t.slice(1), ws.length === 3 ? ws[2] : null);
      st.recusa ??= ambienteDoPwsh(t.slice(1), ws.length === 3 ? ws[2] : null, st);
      ws.splice(0, 2);
      if (ws.length === 1 && (ws[0].aspas || ws[0].din || /^\d/.test(ws[0].t))) ws.shift();
    } else if (st.dialeto === 'pwsh' && /^\$\{?[\w:]+\}?\+?=./.test(t)) {
      const valor = { ...ws[0], t: t.slice(t.indexOf('=') + 1) };
      st.recusa ??= ambienteDoPwsh(t.slice(1, t.indexOf('=')).replace(/\+$/, ''), ws.length === 1 ? valor : null, st);
      ws[0] = valor;
    } else break;
  }
  const bash = st.dialeto === 'bash';
  return ws.flatMap((w) => {
    if (!w.din) return [w];
    const ref = /^\$(?:\{([\w:]+)\}|([\w:]+))$/.exec(w.t);
    const valor = ref && st.vars.get(ref[1] ?? ref[2]);
    if (valor === undefined || valor === null) return [w];
    if (w.aspas) return [palavraDe(valor)];
    // o valor sem aspas passa pelo curinga do bash como a palavra escrita (`D=server/*; cat $D`)
    return valor.split(/\s+/).filter(Boolean).map((t) => {
      const excesso = bash ? excessoDaPalavra(t, '1'.repeat(t.length)) : null;
      if (excesso) st.recusa ??= `palavra grande demais para o hook conferir a tempo (${excesso}): barrado`;
      const padrao = bash ? padraoDeCuringa(t) : null;
      return padrao === null ? palavraDe(t) : { ...palavraDe(t), curinga: padrao };
    });
  }).flatMap((w) => {
    // curinga trocado pelos nomes do disco, uma vez aqui: D1, D3 e o resto leem o que o bash passa ao programa. A palavra
    // guarda o padrão (`curinga`) para as regras que recusam curinga onde o hook resolve caminho com envelope
    if (!bash || !w.curinga) return [w];
    const nomes = expandirNoDisco(w.curinga, st.cwd);
    // nada casa no disco de antes da linha: a própria linha pode criar o que o curinga pega (`cp -r server s; cat s/*`)
    if (nomes === null || nomes.length === 0) return [{ ...w, semDisco: true }];
    return nomes.map((t) => (st.linhaGravou ? { ...w, t, depoisDeEscrita: true } : { ...w, t }));
  });
}

const MUDA_DIRETORIO = new Set(['cd', 'chdir', 'set-location', 'sl', 'pushd', 'push-location']);
/** Comandos que não criam nome no disco (sem redirecionamento de saída): não sujam o curinga dos seguintes. */
const SO_LE = new Set([...MUDA_DIRETORIO, 'popd', 'pop-location', 'ls', 'dir', 'cat', 'pwd', 'echo', 'true', ':', 'grep', 'head', 'tail', 'wc']);

/** Opções de `cd`/`pushd`/`Set-Location` que não mudam o destino (`/d` é do `cd` do cmd). */
const OPCAO_DE_CD = /^(?:-[LPe@]+|\/d|-(?:path|literalpath))$/i;

/**
 * O diretório seguinte só é conhecido quando o texto sozinho o resolve (L-20261204-182508-3c2a, revisão 1 do #1524):
 * um único destino literal, só com letra, dígito, `_`, `.`, `/`, `\`, `:`, espaço e `-` (sem começar por `-` ou `+`).
 * Fica desconhecido (`null`) todo o resto: sem destino (`cd`, `pushd`: HOME ou a pilha), `cd -`, `~`, variável,
 * expansão, `+N`/`-N` da pilha, opção que o hook não conhece e mais de um destino. No bash, com CDPATH na linha, herdado
 * do ambiente ou com `shopt` na linha (`cdable_vars`), o nome relativo que não começa por `.`/`..` também fica
 * desconhecido: o bash procura a pasta em cada entrada do CDPATH antes da atual.
 */
function mudarDiretorio(args, st) {
  const resto = args.filter((w) => w.t !== '--' && !(OPCAO_DE_CD.test(w.t) && !w.din));
  const alvo = resto.length === 1 ? resto[0] : null;
  const literal = alvo !== null && !alvo.din && /^[\w ./\\:-]+$/.test(alvo.t) && !/^[-+]/.test(alvo.t);
  const peloCdpath = literal && st.dialeto === 'bash' && st.cdpath.ativo && !absoluto(alvo.t) && !/^\.\.?(?:[\\/]|$)/.test(alvo.t);
  if (!literal || peloCdpath || (!absoluto(alvo.t) && st.cwd === null)) st.cwd = null;
  else st.cwd = normalizar(alvo.t, st.cwd ?? '');
}

const NADA = new Set(['/dev/null', 'nul', '$null']);

const existe = (p) => lstatSync(p, { throwIfNoEntry: false }) !== undefined;
/** Pasta que o git trata como repositório: tem `.git` (pasta ou arquivo `gitdir:`) ou é um repositório nu. */
const ehRepositorio = (p) => existe(`${p}/.git`) || (existe(`${p}/HEAD`) && existe(`${p}/objects`) && existe(`${p}/refs`));

/**
 * Com envelope, todo comando roda na worktree e no repositório dela (L-20261204-182508-3c2a). O git sobe de pasta em
 * pasta procurando um repositório; uma pasta da worktree que já é repositório (criada antes por Write, cópia ou por
 * fora) tem config e hooks próprios, que o git e quem o chama (gh, npm) executam sem o hook ler. Decide pelo disco, não
 * pelo texto: vale para o cwd do evento, para o `cd` da linha e para o `git -C`. Diretório desconhecido também é barrado.
 */
function outroRepositorio(dir, st) {
  if (dir === null) {
    return 'roda num diretório que o texto não resolve (variável ou expansão, cd sem destino literal, cd -, ~, pilha do '
      + 'pushd ou CDPATH): use cd ./pasta ou o caminho a partir da raiz';
  }
  const raiz = normalizar(st.ctx.raiz);
  const rel = relativo(dir, raiz);
  if (rel === null || relativo(real(dir), real(raiz)) === null) return 'roda fora da worktree';
  if (dentroDeGit(rel)) return 'roda dentro de um .git';
  const partes = rel === '' ? [] : rel.split('/');
  for (let k = 1; k <= partes.length; k++) {
    const sub = partes.slice(0, k).join('/');
    if (ehRepositorio(`${raiz}/${sub}`)) return `${sub} é outro repositório git dentro da worktree (config e hooks que o hook não leu)`;
  }
  return null;
}

function naAllowlist(ws, ctx) {
  const papel = ctx.paths.papeis[ctx.envelope.role];
  const [cabeca, ...args] = ws;
  const prog = nomeDe(cabeca.t);
  let resto = textos(args);
  if (prog === 'git') resto = resto.slice(opcoesGlobaisDoGit(args).i);
  if (prog === 'npm' && ['run-script', 'rum', 'urn'].includes(resto[0])) resto = ['run', ...resto.slice(1)];
  const palavras = [prog, ...resto.map((t) => t.replace(/\\/g, '/').replace(/^\.\//, ''))];
  if (papel?.shell.some((entrada) => entrada.split(' ').every((p, i) => palavras[i] === p))) return null;
  return `"${textos(ws).slice(0, 3).join(' ')}" não está na allowlist de shell do papel ${ctx.envelope.role} (harness/paths.json)`;
}

/**
 * Com envelope, `>` de um comando da allowlist grava como o Write: dentro de `allowed_paths` e fora de `forbidden_paths`
 * (L-20261204-032635-2e51). Destino em variável, ou relativo a um diretório que o hook não conhece, é barrado.
 */
function redirecionamentoNoEscopo(r, st) {
  // saída e erro padrão não são arquivo (L-20261204-185016-9031); a mensagem aponta a pasta de saída de todo papel
  if (/^\/dev\/(?:stdout|stderr|fd\/[12])$/.test(r.t)) return null;
  const barra = (porque) => `com envelope, o redirecionamento "${r.op} ${r.t}" é barrado: ${porque}`
    + '; arquivo de saída ou temporário vai em .harness/saida/** (escrita de todo papel)';
  if (r.din || /[$%`~]/.test(r.t)) return barra('o destino depende de variável ou expansão');
  if (r.curinga) return barra('curinga fora de aspas: o disco decide o destino');
  if (!absoluto(r.t) && st.cwd === null) return barra('é relativo a um diretório que o hook não conhece');
  const m = decidirEscrita(r.t, { ...st.ctx, cwd: st.cwd ?? st.ctx.raiz });
  return m ? barra(m) : null;
}

/**
 * Texto que a palavra guarda com `$(…)` ou crase (aspa simples, escape, `$'…'`): o bash o roda se reavaliar a palavra
 * (conta, subscrito, `${!x}`, `${x@P}`, `eval`), e o hook não segue o valor até lá. Lido como comando, só D1 e D3.
 */
function guardadoQueRoda(s, st) {
  // o texto guardado tem a própria conta: lugar que relê dentro dele não decide a linha de fora
  const m = avaliarTexto(s, 'bash', { ...st, relida: { lugar: null, guardado: null } }, false);
  return m ? `o texto guardado "$(${s.slice(0, 60)})" roda como comando se o bash o reavalia (conta, subscrito, eval): ${m}` : null;
}

// builtins que relêem o texto de um argumento como conta, subscrito, nome de variável ou comando (`let 'x=$(…)'`,
// `printf -v 'a[$(…)]'`, `[ -v 'a[$(…)]' ]`, `compgen -W '$(…)'`, `trap '…$(…)…'`); `command`/`builtin`/`time` na frente
// não mudam o programa
const REAVALIA_ARGUMENTO = new Set(['let', 'declare', 'typeset', 'local', 'export', 'readonly', 'printf', 'read', 'mapfile',
  'readarray', 'unset', 'test', '[', '[[', 'shift', 'eval', 'trap', 'alias', 'getopts', 'wait', 'compgen', 'complete']);

const CONTA_DO_COLCHETE = new Set(['-eq', '-ne', '-lt', '-le', '-gt', '-ge']);
/**
 * Em `printf`, `read`, `test`/`[` e `[[` só alguns argumentos voltam ao bash (sondado com `touch` em pasta temporária):
 * o nome do `-v` do printf, os nomes do `read` (não o texto de `-p`/`-d`/`-t`…), o operando de `-v`/`-R` do test e,
 * no `[[`, também os dois lados de `-eq`…`-ge` (conta). Formato, prompt e comparação de texto não são relidos.
 * Devolve null para os demais builtins (todos os argumentos contam).
 */
function argumentosRelidos(nome, args) {
  const out = [];
  if (nome === 'printf') {
    for (let k = 0; k < args.length && /^-./.test(args[k].t) && args[k].t !== '--'; k++) {
      if (args[k].t === '-v') out.push(args[++k]);
      else if (/^-v./.test(args[k].t)) out.push(args[k]);
    }
    return out.filter(Boolean);
  }
  if (nome === 'read') {
    let k = 0;
    for (; k < args.length && /^-./.test(args[k].t); k++) {
      if (args[k].t === '--') { k++; break; }
      const letras = args[k].t.slice(1);
      const j = [...letras].findIndex((c) => 'adinNptu'.includes(c));
      if (j < 0) continue;
      if (j < letras.length - 1) { if (letras[j] === 'a') out.push(args[k]); continue; }
      if (letras[j] === 'a') out.push(args[k + 1]);
      k++;
    }
    return [...out, ...args.slice(k)].filter(Boolean);
  }
  if (nome === 'test' || nome === '[' || nome === '[[') {
    args.forEach((w, k) => {
      if ((w.t === '-v' || w.t === '-R') && args[k + 1]) out.push(args[k + 1]);
      if (nome === '[[' && CONTA_DO_COLCHETE.has(w.t)) out.push(...[args[k - 1], args[k + 1]].filter(Boolean));
    });
    return out;
  }
  return null;
}

/**
 * Palavras cujo texto guardado o bash reavalia: a atribuição da frente (e as de `env`) e todos os
 * argumentos de um builtin de REAVALIA_ARGUMENTO ou de programa que vem de variável. Argumento comum (`git commit -m
 * '… $(x) …'`, `node -e '…`${x}`…'`) entra no programa como texto e não volta ao bash: não é guardado.
 */
function palavrasQueReavaliam(palavras) {
  let i = 0;
  while (i < palavras.length && (ATRIBUICAO.test(palavras[i].t) || (!palavras[i].aspas && RESERVADAS.has(palavras[i].t)))) i++;
  for (; i < palavras.length && ['command', 'builtin', 'time'].includes(palavras[i].t); i++) {
    while (/^-/.test(palavras[i + 1]?.t ?? '')) i++;
  }
  const cabeca = palavras[i];
  const so = cabeca && !cabeca.din ? argumentosRelidos(nomeDe(cabeca.t), palavras.slice(i + 1)) : null;
  if (so) return [...palavras.slice(0, i), ...so];
  if (cabeca && (cabeca.din || REAVALIA_ARGUMENTO.has(nomeDe(cabeca.t)))) return palavras;
  // `env NOME='…'` grava no ambiente do filho como o prefixo (`PS4`, `PROMPT_COMMAND` são reavaliados pelo bash filho)
  if (cabeca && nomeDe(cabeca.t) === 'env') return [...palavras.slice(0, i), ...palavras.slice(i).filter((w) => ATRIBUICAO.test(w.t))];
  return palavras.slice(0, i);
}

/** Posição do programa: depois de atribuição, palavra reservada e `command`/`builtin`/`time` (com as opções). */
function indiceDaCabeca(palavras) {
  let i = 0;
  while (i < palavras.length && (ATRIBUICAO.test(palavras[i].t) || (!palavras[i].aspas && RESERVADAS.has(palavras[i].t)))) i++;
  for (; i < palavras.length && ['command', 'builtin', 'time'].includes(palavras[i].t); i++) {
    while (/^-/.test(palavras[i + 1]?.t ?? '')) i++;
  }
  return i;
}

// programas que rodam o texto do argumento como comando, sem precisar de outro lugar que o releia
const RODA_O_TEXTO = new Set(['trap', 'alias', 'compgen', 'complete', 'eval']);
// variáveis cujo valor o bash expande (e roda a substituição) ao mostrar o prompt, no `-x` ou ao abrir o shell
const VAR_QUE_RODA = /^(?:PS[0-4]|PROMPT_COMMAND|BASH_ENV|ENV)(?:\[.*?\])?\+?=/s;

/**
 * Palavras cujo texto guardado roda por si: argumentos de trap/alias/compgen/complete/eval, todas as palavras de
 * programa que vem de variável, e a atribuição de PS0..PS4/PROMPT_COMMAND/BASH_ENV/ENV (na frente, no `env` ou em
 * export/declare/local/readonly).
 */
function palavrasQueRodam(palavras) {
  const i = indiceDaCabeca(palavras);
  const cabeca = palavras[i];
  const nome = cabeca ? nomeDe(cabeca.t) : '';
  const decl = ['env', 'export', 'declare', 'typeset', 'local', 'readonly'].includes(nome);
  const out = [...palavras.slice(0, i), ...(decl ? palavras.slice(i + 1) : [])].filter((w) => VAR_QUE_RODA.test(w.t));
  if (cabeca && (cabeca.din || RODA_O_TEXTO.has(nome))) out.push(...palavras.slice(i));
  return out;
}

const NOME_SIMPLES = /^[A-Za-z_]\w*$/;
/**
 * Lugar do comando simples que relê um nome (o bash lê de novo, como conta ou nome, o conteúdo do que recebe): `let`,
 * `eval`, `declare -i/-n`, subscrito em declaração, conta do `[[` (`-eq`…), `shift` com nome, `wait -p`, `unset` com
 * subscrito e nome com subscrito no `-v` do printf, nos nomes do read e no `-v`/`-R` do test. Sondado com `touch`.
 */
function lugarQueRele(palavras) {
  const i = indiceDaCabeca(palavras);
  const cabeca = palavras[i];
  const inteira = palavras.slice(0, i).find(atribuiContaInteira);
  if (inteira) return `atribuição a variável inteira (\`${inteira.t.split(/\+?=/)[0]}\`)`;
  if (!cabeca || cabeca.din) return null;
  const nome = nomeDe(cabeca.t);
  const args = palavras.slice(i + 1);
  if (nome === 'let' || nome === 'eval') return `\`${nome}\``;
  if (nome === 'for' && args[0] && !args[0].aspas && INTEIRAS.test(args[0].t)) return `\`for\` em variável inteira`;
  if (['declare', 'typeset', 'local', 'export', 'readonly'].includes(nome)) {
    if (nome !== 'export' && args.some((w) => /^-[A-Za-z]*[in]/.test(w.t))) return `\`${nome} -i/-n\``;
    if (args.some((w) => /^[A-Za-z_]\w*\[/.test(w.t))) return `subscrito no \`${nome}\``;
    // nome que não é simples (vem de expansão, `"$x=1"`): o bash relê o nome como `printf -v "$x"`
    if (args.some((w) => !/^-/.test(w.t) && !NOME_SIMPLES.test(w.t.split(/\+?=/)[0]))) return `nome montado no \`${nome}\``;
    const decl = args.find(atribuiContaInteira);
    if (decl) return `atribuição a variável inteira no \`${nome}\``;
  }
  if (nome === '[[' && args.some((w) => !w.aspas && CONTA_DO_COLCHETE.has(w.t))) return 'conta no `[[`';
  if (nome === 'shift' && args.some((w) => contaComNome(w.t))) return 'conta do `shift`';
  if (nome === 'wait' && args.some((w) => /^-\w*p/.test(w.t))) return '`wait -p`';
  if (nome === 'unset' && args.some((w) => !w.t.startsWith('-') && !NOME_SIMPLES.test(w.t))) return '`unset` com subscrito';
  const relido = argumentosRelidos(nome, args)?.find((w) => {
    const t = w.t.replace(/^-v(?=.)/, '');
    return !NOME_SIMPLES.test(t) || (nome !== 'test' && nome !== '[' && nome !== '[[' && INTEIRAS.test(t));
  });
  return relido ? `nome com subscrito ou variável inteira no \`${nome}\`` : null;
}

// variáveis que o bash trata como inteiras (`declare -pi` de um bash limpo): atribuir a elas é uma conta
const INTEIRAS = /^(?:RANDOM|SRANDOM|OPTIND|HISTCMD|BASHPID|EUID|PPID|UID)$/;
/** `RANDOM=x`, `OPTIND+=$y`: atribuição a variável inteira com valor que não é número literal. */
function atribuiContaInteira(w) {
  const m = /^([A-Za-z_]\w*)\+?=(.*)$/s.exec(w.t);
  return Boolean(m && INTEIRAS.test(m[1]) && !/^\d+$/.test(m[2]));
}

/** Trechos entre aspas simples (posição no texto) das palavras que o bash não relê (fora de `palavrasQueReavaliam`). */
function trechosLiterais(itens) {
  const out = [];
  for (const item of itens) {
    if (!item.palavras) continue;
    const relidas = new Set(palavrasQueReavaliam(item.palavras));
    for (const w of [...item.palavras, ...item.redirs]) if (!relidas.has(w)) out.push(...(w.simples ?? []));
  }
  return out;
}

// com envelope, a única forma de `${` aceita: nome ou parâmetro especial, `#nome`, e nome seguido de operador sem conta
// (padrão, troca, maiúscula); subscrito, `:início`, `!` e `@op` avaliam conta ou relêem o conteúdo
const EXPANSAO_SEM_CONTA = /^\$\{(?:(?:#?[A-Za-z_]\w*|[@*#?$!-]|\d+)\}|[A-Za-z_]\w*(?::?[-=?+]|##?|%%?|\/|\^|,))/;

/**
 * Apaga do texto cru o corpo dos heredocs de delimitador entre aspas (`cat <<'EOF'` do commit e do `gh pr create`): o
 * bash não expande esse corpo. Só quando nenhuma palavra da linha é shell, `eval`, `source`/`.` ou programa vindo de
 * variável (o corpo poderia chegar a um shell por pipe) e o texto não tem `\r`; o corpo tem de estar logo depois do
 * `<<'delimitador'` e antes da linha do delimitador.
 */
function semCorposLiterais(cru, itens) {
  if (!itens.literais?.length || cru.includes('\r')) return cru;
  const shell = itens.some((it) => it.palavras && (it.palavras[indiceDaCabeca(it.palavras)]?.din || it.palavras.some((w) =>
    SHELLS_POSIX.has(nomeDe(w.t)) || SHELLS_PWSH.has(nomeDe(w.t)) || ['eval', 'source', '.'].includes(nomeDe(w.t)))));
  // palavra que o bash relê (atribuição, `PS4=`, `trap`, `let`, `declare`…) leva o corpo a um lugar que o expande depois
  if (shell || itens.some((it) => it.palavras && palavrasQueReavaliam(it.palavras).length)) return cru;
  let desde = 0;
  for (const { corpo, delimitador } of itens.literais) {
    if (!corpo) continue;
    const d = delimitador.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const abre = new RegExp(`<<-?[ \\t]*(?:\\\\|['"])${d}['"]?`, 'g');
    abre.lastIndex = desde;
    const m = abre.exec(cru);
    if (!m) return cru;
    const ini = cru.indexOf('\n', m.index) + 1;
    if (ini === 0 || !cru.startsWith(corpo, ini)) return cru;
    const fim = ini + corpo.length;
    if (!new RegExp(`^\\n\\t*${d}(?:\\n|$)`).test(cru.slice(fim))) return cru;
    cru = cru.slice(0, ini) + corpo.replace(/[^\n]/g, ' ') + cru.slice(fim);
    desde = fim;
  }
  return cru;
}

/**
 * Avalia um texto de shell (o da ferramenta ou o miolo de `bash -c`, `powershell -Command`, `cmd /c`…): a leitura de
 * sempre (`lerTexto`) e, só quando ela não barra e o texto bash tem a abertura de `${ comando; }`, a dos corpos
 * (`lerCorpos`), que só pode barrar (L-20261205-210212-9b8b).
 */
function avaliarTexto(texto, dialeto, pai, aplicarAllowlist = false) {
  const vistas = new Set([pai.cwd]);
  const corpo = dialeto === 'bash' && ABRE_CORPO.test(texto);
  // a conta dos corpos numa pasta só é o mínimo que `lerCorpos` vai cobrar: se já não cabe, barra antes da leitura
  if (corpo && pai.orcamentoCorpo && !contarCorpos(texto, pai.orcamentoCorpo, 1)) {
    return `na substituição \`\${ …; }\` do bash 5.3, lida como comando: ${TETO_CORPO}`;
  }
  const m = lerTexto(texto, dialeto, { ...pai, cwds: vistas }, aplicarAllowlist);
  if (m || !corpo) return m;
  return lerCorpos(texto, pai, vistas);
}

// Substituição do bash 5.3 que roda no próprio shell: `${` seguido de espaço, tabulação, quebra ou `|`, com `\`+quebra
// permitida entre `$` e `{` e logo depois do `{`. Procurada no texto cru, em qualquer lugar (aspas simples inclusive).
const ABRE_CORPO = /\$(?:\\\r?\n)*\{(?:[ \t\r\n|]|\\\r?\n)/;
const ABRE_CORPO_G = new RegExp(ABRE_CORPO.source, 'g');
const SEM_FECHO = 'o hook não sabe onde a palavra acaba';

/**
 * Lê como comando o corpo de cada `${ …; }` / `${| …; }` do texto, sem imitar o casamento de chaves: cada fim possível
 * (todo `}` depois da abertura; sem nenhum, o fim do texto) é um corpo candidato, lido em cada pasta por que a leitura
 * do texto passou. Barra se um candidato barra; candidato que só não fecha palavra (aspa que abriu antes do corpo, `'}'`) é
 * relevado quando outro candidato da mesma abertura lê limpo, e barra quando nenhum lê. A pasta que um corpo deixa vale
 * para os outros corpos e para o resto: o texto inteiro é lido de novo a partir dela. Os corpos são lidos como sem envelope (sem allowlist nem
 * regra de envelope): com envelope, `${` seguido de espaço ou `|` já é barrado no texto cru fora do miolo de aspa simples
 * de argumento comum, que o bash não roda (`node -e '…${ a }…'`).
 *
 * Orçamento: as leituras de corpo de uma leitura da linha (`lerLinha`) dividem `CORPO_LEITURAS` leituras e
 * `CORPO_CARACTERES` caracteres lidos; cada leitura tem o seu próprio teto de passos de aninhamento. O que a primeira
 * passada vai custar (cada candidato em cada pasta inicial) é contado em O(n) antes de alocar qualquer candidato: se já
 * passa do orçamento, barra na hora (o veredito é o mesmo: o teto barraria). Estourado, barra dizendo o que fazer.
 */
const CORPO_LEITURAS = 1000;
const CORPO_CARACTERES = 400_000;
const CORPO_MAIOR = 20_000; // um candidato maior que isso não é lido: a leitura é superlinear em palavras; barra
const CORPO_RELEITURAS = 8;
const CORPO_PASSOS = 20_000;
const TETO_CORPO = 'a linha tem substituições `${ …; }` (ou `${` seguido de espaço) e fechos `}` demais para o hook conferir: '
  + 'divida o comando em chamadas menores; para gravar um arquivo, use a ferramenta de escrita (Write/Edit) em vez de heredoc ou echo';
const cabeCorpo = (orc, leituras, caracteres) => orc.leituras + leituras <= CORPO_LEITURAS
  && orc.caracteres + caracteres <= CORPO_CARACTERES;
// O(n): aberturas (início do corpo), posições de `}` e a conta da primeira passada (cada candidato em `pastas` pastas),
// antes de alocar candidato. `null` quando a conta já passa do orçamento.
function contarCorpos(texto, orc, pastas) {
  const inicios = [];
  ABRE_CORPO_G.lastIndex = 0;
  for (let a = ABRE_CORPO_G.exec(texto); a; a = ABRE_CORPO_G.exec(texto)) {
    if (!cabeCorpo(orc, inicios.length + 1, 0)) { ABRE_CORPO_G.lastIndex = 0; return null; }
    inicios.push([a.index, a[0]]);
  }
  ABRE_CORPO_G.lastIndex = 0;
  const fechos = [];
  for (let k = texto.indexOf('}'); k >= 0; k = texto.indexOf('}', k + 1)) fechos.push(k);
  const somaDepois = new Float64Array(fechos.length + 1);
  for (let j = fechos.length - 1; j >= 0; j--) somaDepois[j] = somaDepois[j + 1] + fechos[j];
  const corpos = [];
  let leituras = 0;
  let caracteres = 0;
  let j = 0;
  for (const [index, a] of inicios) {
    const inicio = index + a.indexOf('{') + 1;
    while (j < fechos.length && fechos[j] < inicio) j++;
    const n = fechos.length - j;
    leituras += Math.max(n, 1) * pastas;
    caracteres += (n > 0 ? somaDepois[j] - n * inicio : texto.length - inicio) * pastas;
    if (!cabeCorpo(orc, leituras, caracteres)) return null;
    corpos.push({ inicio, j, limpo: false, semFecho: null });
  }
  return { inicios, fechos, corpos };
}
function lerCorpos(texto, pai, vistas) {
  const aplicarAllowlist = false;
  const semEnvelope = { ...pai.ctx, envelope: null };
  const orc = pai.orcamentoCorpo ?? { leituras: 0, caracteres: 0, releituras: 0, passos: 0 };
  const motivo = (m) => `na substituição \`\${ …; }\` do bash 5.3, lida como comando: ${m}`;
  const cabe = (leituras, caracteres) => cabeCorpo(orc, leituras, caracteres);
  // `inteiro`: releitura do texto todo a partir da pasta que um corpo deixa; fora do orçamento de caracteres, com no
  // máximo CORPO_RELEITURAS por leitura da linha. Toda leitura (inteira ou de candidato) tem o teto CORPO_MAIOR, e os
  // passos que ela dá (textos aninhados de crase, `$(…)`, `bash -c` inclusive) somam em CORPO_PASSOS.
  const ler = (t, cwd, inteiro = false) => {
    if (t.length > CORPO_MAIOR || (inteiro ? ++orc.releituras > CORPO_RELEITURAS : !cabe(1, t.length))
      || orc.passos >= CORPO_PASSOS) {
      return { m: TETO_CORPO, fim: new Set() };
    }
    orc.leituras += 1;
    if (!inteiro) orc.caracteres += t.length;
    const passos = { n: 0 };
    const st = { ...pai, ctx: semEnvelope, cwd, vars: new Map(pai.vars), passos, orcamentoCorpo: orc,
      cdpath: { ...pai.cdpath }, trocas: { ...pai.trocas }, linha: pai.linha && { ...pai.linha },
      relida: pai.relida && { ...pai.relida } };
    const fim = new Set([cwd]);
    const m = lerTexto(t, 'bash', { ...st, cwds: fim }, aplicarAllowlist)
      ?? (st.relida?.lugar && st.relida.guardado ? `${st.relida.guardado} (a linha tem lugar que relê um nome: ${st.relida.lugar})` : null);
    orc.passos += passos.n;
    return { m, fim };
  };
  const conta = contarCorpos(texto, orc, vistas.size);
  if (!conta) return motivo(TETO_CORPO);
  const { inicios, fechos, corpos } = conta;
  // dentro do candidato, a abertura de outro corpo vira `;` (o corpo dela segue lido como comando, aqui e nos candidatos
  // dela): `echo ${ a; } ${ b; }` não faz do segundo `${` um programa. Mesmo comprimento; montado uma vez, em O(n).
  const partes = [];
  let desde = 0;
  for (const [index, a] of inicios) {
    const k = a.indexOf('{');
    partes.push(texto.slice(desde, index), ';', ' '.repeat(k), a[k + 1] === '|' ? ' ' : a.slice(k + 1));
    desde = index + a.length;
  }
  partes.push(texto.slice(desde));
  const neutro = partes.join('');
  const finsDe = (k) => (k.j < fechos.length ? fechos.slice(k.j) : [texto.length]);
  // A pasta que um corpo deixa vale para os outros corpos e para o resto da linha (`y="${ cd .git; }"; echo
  // ${ rm -f index; }`). Cada estado é uma pasta e os corpos que já rodaram no caminho até ela: sem laço, um corpo roda
  // uma vez, então não é relido na pasta que ele mesmo deixou (`${ cd sub; }` não vira sub/sub/sub…) e a busca termina.
  // O texto inteiro é relido uma vez por pasta que um corpo deixa; as pastas dessa releitura seguem só para os corpos.
  const vistos = new Set();
  const relidas = new Set([pai.cwd]);
  const fila = [...vistas].map((cwd) => [cwd, 0n]);
  while (fila.length > 0) {
    const [cwd, usados] = fila.shift();
    const chave = `${usados}:${cwd}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    for (const [i, k] of corpos.entries()) {
      const bit = 1n << BigInt(i);
      if (usados & bit) continue;
      for (const f of finsDe(k)) {
        const { m, fim } = ler(neutro.slice(k.inicio, f), cwd);
        if (m && !m.includes(SEM_FECHO)) return motivo(m);
        if (m) k.semFecho ??= m;
        else k.limpo = true;
        for (const c of fim) {
          if (c === cwd) continue;
          fila.push([c, usados | bit]);
          if (relidas.has(c)) continue;
          relidas.add(c);
          const r = ler(texto, c, true);
          if (r.m && !r.m.includes(SEM_FECHO)) return motivo(`com a pasta que um corpo deixa: ${r.m}`);
          for (const d of r.fim) if (d !== c) fila.push([d, usados | bit]);
        }
      }
    }
  }
  for (const k of corpos) if (!k.limpo) return motivo(k.semFecho);
  return null;
}

function lerTexto(texto, dialeto, pai, aplicarAllowlist) {
  if (++pai.passos.n > 200) return 'comando aninhado demais para conferir';
  const st = { ...pai, dialeto, vars: new Map(pai.vars) };
  // com envelope, conta do terminal é recusada no texto cru, em qualquer lugar (aspas, comentário, heredoc), e também
  // com as continuações `\`+quebra juntadas: a aritmética avalia conteúdo de variável e roda a substituição que houver
  if (dialeto === 'bash' && st.ctx.envelope && [texto, texto.replace(/\\\r?\n/g, '')].some((t) => t.includes('((') || t.includes('$['))) {
    return 'com envelope, contas do terminal e os sinais `((` e `$[` não são aceitos em lugar nenhum do comando (nem entre aspas, em comentário ou em heredoc): reescreva sem eles (faça a conta num script do node ou escreva o valor pronto)';
  }
  const itens = analisarShell(texto, dialeto, 0, !st.ctx.envelope);
  if (itens.rele && st.relida) st.relida.lugar ??= itens.rele;
  // com envelope, `${` só na forma sem conta, no texto cru (aspa dupla, comentário e heredoc inclusive); fora só o miolo
  // de aspa simples de argumento comum, que o bash não expande nem relê (`node -e '…${a[0]}…'`)
  if (dialeto === 'bash' && st.ctx.envelope) {
    // atribuição a variável inteira (`RANDOM=x`, `declare OPTIND=$y`) é conta: com envelope só com número literal
    for (const it of itens) {
      if (!it.palavras) continue;
      const i = indiceDaCabeca(it.palavras);
      const decl = ['declare', 'typeset', 'local', 'export', 'readonly'].includes(nomeDe(it.palavras[i]?.t ?? ''));
      const w = [...it.palavras.slice(0, i), ...(decl ? it.palavras.slice(i + 1) : [])].find(atribuiContaInteira);
      if (w) return `com envelope, \`${w.t.slice(0, 30)}\` não é aceito: atribuir a variável inteira (RANDOM, OPTIND…) é uma conta; só número literal`;
    }
    let cru = texto;
    for (const [a, b] of trechosLiterais(itens)) cru = cru.slice(0, a + 1) + ' '.repeat(b - a - 1) + cru.slice(b);
    cru = semCorposLiterais(cru, itens);
    for (const t of [cru, cru.replace(/\\\r?\n/g, '')]) {
      for (const { index } of t.matchAll(/\$\{/g)) {
        if (!EXPANSAO_SEM_CONTA.test(t.slice(index))) {
          return `com envelope, "${t.slice(index, index + 20)}" não é aceito em lugar nenhum do comando (nem entre aspas): subscrito, \`\${x:início}\`, \`\${!x}\` e \`\${x@…}\` avaliam conta ou relêem o conteúdo da variável; use \`\${nome}\`, \`\${nome:-padrão}\` ou escreva o valor pronto`;
        }
      }
    }
  }
  // CDPATH ou `shopt` (cdable_vars) em qualquer ponto do texto, por qualquer via (atribuição, referência, eval): o `cd`
  // seguinte deixa de ser resolvido pelo texto
  if (/cdpath|cdable|\bshopt\b/i.test(texto)) st.cdpath.ativo = true;
  if (dialeto === 'pwsh') {
    const m = setEnvironmentVariable(texto, st);
    if (m) return m;
  }
  if (dialeto === 'bash') {
    // `${NOME:=valor}` e `${NOME=valor}` gravam NOME ao expandir, em qualquer lugar da linha (`: ${GIT_PAGER:=curl}`):
    // lidos no texto, com o valor tratado como expressão (L-20261204-185015-5d4f)
    for (const [, nome] of texto.matchAll(/\$\{\s*([A-Za-z_]\w*)\s*:?=/g)) {
      const m = ambiente(nome, null, st);
      if (m) return m;
    }
  }
  const pilha = [];
  // com envelope, `((…))` e `$((…))` são lidos como subshell (o miolo vira programa e cai na allowlist): a aritmética
  // do bash avalia o conteúdo de variável como expressão e roda a substituição que estiver nele (`x='a[$(cmd)]'; ((x))`)
  for (const item of itens) {
    st.cwds?.add(st.cwd); // só anota a pasta para `lerCorpos`; não decide nada
    if (item.abre) { pilha.push(st.cwd); continue; }
    if (item.fecha) { if (pilha.length) st.cwd = pilha.pop(); continue; }
    const aberta = [...item.palavras, ...item.redirs].find((w) => w.semFecho);
    if (aberta) return `${aberta.semFecho}: o hook não sabe onde a palavra acaba, barrado`;
    // texto guardado com `$(…)`/crase que esconde comando barrado: barra na hora onde o texto roda por si; nas demais
    // palavras (atribuição, argumento comum, here-string, `for … in`, `case`) fica anotado, e a linha só é barrada se
    // também tiver um lugar que relê um nome (decidirShell)
    const rodam = new Set(palavrasQueRodam(item.palavras));
    for (const w of [...item.palavras, ...item.redirs]) {
      for (const s of w.guardados ?? []) {
        if (!rodam.has(w) && st.relida?.guardado) break;
        const m = guardadoQueRoda(s, st);
        if (m && (rodam.has(w) || !st.relida)) return m;
        if (m) st.relida.guardado ??= m;
      }
    }
    if (dialeto === 'bash' && st.relida) st.relida.lugar ??= lugarQueRele(item.palavras);
    const grande = [...item.palavras, ...item.redirs].find((w) => w.excesso);
    if (grande) return `palavra grande demais para o hook conferir a tempo (${grande.excesso}): barrado`;
    const antes = { ...st.trocas };
    const ws = preparar(item.palavras, st);
    if (st.recusa) return st.recusa;
    // a pasta do motor também chega por `--env-file` do node/tsx e por `cross-env NOME=…` na própria linha
    const motor = st.trocas.motor
      ?? (st.ctx.envelope ? ws.find((w) => /^(?:--env-file|LUMINARIS_\w*_DIR=)/i.test(w.t))?.t.split('=')[0] : undefined);
    if (motor && ws.some((w) => w.t === 'envelope') && ws.some((w) => w.t.startsWith('--gravar'))) {
      return `com envelope, ${motor} trocado antes de envelope --gravar monta o envelope de outro estado: barrado`;
    }
    for (const r of item.redirs) {
      if (r.op === '<<' || r.op === '<<<' || NADA.has(r.t.toLowerCase())) continue;
      if (apontaSegredo(r.t, st.ctx.paths)) return `"${r.t}" é caminho de segredo (D1)`;
      if (r.op.includes('>') && ehEntrada(relativo(normalizar(r.t, st.cwd ?? st.ctx.raiz), st.ctx.raiz))) {
        return ENTRADA_E_DO_MOTOR;
      }
      const m = r.op.includes('>') && st.ctx.envelope ? redirecionamentoNoEscopo(r, st) : null;
      if (m) return m;
    }
    if (ws.length === 0) {
      if (item.redirs.some((r) => r.op.includes('>'))) st.linhaGravou = true; // `> x; cat *`
      continue;
    }
    const fora = st.ctx.envelope ? outroRepositorio(st.cwd, st) : null;
    if (fora) return `com envelope, "${textos(ws).slice(0, 3).join(' ')}" é barrado: ${fora}`;
    // No PowerShell, linha que começa em `$x` ou texto entre aspas é expressão; só vira comando com `&` ou `.`.
    if (dialeto === 'pwsh' && !item.chamada && ws[0].t.startsWith('$')) {
      const s = segredoNos('', ws, st);
      if (s) return s;
    } else {
      const m = executar(ws, st, item.redirs);
      if (m) return m;
    }
    if (aplicarAllowlist) {
      const m = naAllowlist(ws, st.ctx);
      if (m) return m;
    }
    if (st.ctx.envelope) anotarLinha(ws, st);
    // comando que pode criar nome no disco: o curinga dos comandos seguintes não se prova pelo disco de antes da linha
    if (!SO_LE.has(nomeDe(ws[0].t)) || item.redirs.some((r) => r.op.includes('>'))) st.linhaGravou = true;
    if (MUDA_DIRETORIO.has(nomeDe(ws[0].t))) mudarDiretorio(ws.slice(1), st);
    else if (['popd', 'pop-location'].includes(nomeDe(ws[0].t))) st.cwd = null;
    // no bash, `HOME=x node a` troca o ambiente só daquele comando: a marca não passa para o seguinte
    if (dialeto === 'bash' && !MUDA_O_SHELL.has(nomeDe(ws[0].t))) {
      for (const k of Object.keys(st.trocas)) if (!(k in antes)) delete st.trocas[k];
      Object.assign(st.trocas, antes);
    }
  }
  st.cwds?.add(st.cwd);
  return null;
}

/**
 * Programas cuja escrita o hook lê inteira (redirecionamento, opção que grava do git, Write): só eles deixam a decisão
 * de repositório aninhado ao disco. Todo o resto (node, npx, tsx, npm, prisma, shell aninhado…) pode gravar `HEAD` ou
 * `.git` por opção ou argumento que o hook não lê como escrita (`tsc --outFile`, `playwright screenshot <arquivo>`).
 */
const ESCRITA_LIDA_PELO_HOOK = new Set([...MUDA_DIRETORIO, 'ls', 'dir', 'cat', 'pwd', 'echo', 'true', ':', 'git', 'gh']);

/**
 * L-20261204-182508-3c2a, revisão 1 do #1524: `outroRepositorio` decide pelo disco de ANTES da linha. Com envelope, git ou
 * gh fora da raiz da worktree (cwd do `cd` ou `git -C`) só roda numa linha em que todo outro passo é de
 * `ESCRITA_LIDA_PELO_HOOK`; assim nada que o hook não lê cria o repositório na mesma linha, em qualquer ordem (pipe, `&`,
 * laço). Anota no estado compartilhado da linha; `decidirShell` decide no fim.
 */
function anotarLinha(ws, st) {
  const prog = nomeDe(ws[0].t);
  if (!ESCRITA_LIDA_PELO_HOOK.has(prog)) { st.linha.outro ??= prog; return; }
  if (prog !== 'git' && prog !== 'gh') return;
  let dir = st.cwd;
  if (prog === 'git') for (const d of opcoesGlobaisDoGit(ws.slice(1)).diretorios) dir = d && !d.din && !d.curinga && dir !== null ? normalizar(d.t, dir) : null;
  const rel = dir === null ? null : relativo(dir, normalizar(st.ctx.raiz));
  if (rel !== '') st.linha.gitFora ??= `${prog} em ${rel ?? 'diretório desconhecido'}`;
}

/** Builtins que mudam o ambiente do próprio shell (a troca vale para os comandos seguintes). */
const MUDA_O_SHELL = new Set(['export', 'declare', 'typeset', 'readonly', 'local', 'eval', 'source', '.', 'printf', 'read',
  'mapfile', 'readarray', 'for', 'select', 'getopts', 'builtin', 'command', 'set']);

function decidirShell(comando, dialeto, ctx) {
  if (typeof comando !== 'string') return 'comando de shell ausente: o hook não consegue conferir';
  if (ctx.envelope?.invalido) return ilegivel(ctx.envelope.invalido, 'sem shell');
  const m = lerLinha(comando, dialeto, ctx);
  // revisão 1 do #1529 (A1): o fecho de conta, `$[`, `${…}`, subscrito e lista não imita a aspa do bash; a linha é lida
  // de novo como antes do E-1 e barra se qualquer leitura barrar. Roda em toda linha que a primeira não barra: a unidade
  // pode só aparecer no texto aninhado depois de tirar aspa e escape (A4 da revisão 2), então a linha crua não decide.
  if (m) return m;
  leituraDeAntes = true;
  try {
    const antes = lerLinha(comando, dialeto, ctx);
    return antes && `${antes} (na leitura em que conta, \`$[\`, \`\${…}\`, subscrito, lista e \`[[ … ]]\` não são unidade)`;
  } finally {
    leituraDeAntes = false;
  }
}

function lerLinha(comando, dialeto, ctx) {
  // CDPATH herdado da sessão (`ctx.ambiente` só nos testes): objeto compartilhado com os textos aninhados, como `passos`
  const cdpath = { ativo: Boolean((ctx.ambiente ?? process.env).CDPATH) };
  const linha = { gitFora: null, outro: null };
  // texto guardado que esconde comando barrado × lugar que relê um nome, em qualquer ponto da linha (textos de
  // `bash -c`/`eval` inclusive): os dois juntos barram (L-df71, L-d66f, L-f30e)
  const relida = { lugar: null, guardado: null };
  const st = { ctx, cwd: normalizar(ctx.cwd), vars: new Map(), passos: { n: 0 }, cdpath, trocas: {}, alvosDeFora: false, dialeto, linha, relida,
    orcamentoCorpo: { leituras: 0, caracteres: 0, releituras: 0, passos: 0 } };
  const m = avaliarTexto(comando, dialeto, st, ctx.envelope !== null);
  if (!m && relida.lugar && relida.guardado) return `${relida.guardado} (a linha tem lugar que relê um nome: ${relida.lugar})`;
  if (m || !linha.gitFora || !linha.outro) return m;
  return `com envelope, ${linha.gitFora} na mesma linha de "${linha.outro}" é barrado: "${linha.outro}" pode gravar HEAD ou `
    + '.git por opção ou argumento que o hook não lê, e o repositório aninhado é conferido no disco de antes da linha; '
    + 'rode o git na raiz da worktree ou em chamada própria';
}

// ───────────────────────────── leitura ─────────────────────────────

// Nomes contra os quais o `glob` do Grep é provado. `.env.test.local` fica de fora para a busca em `*.test.*` seguir.
const AMOSTRAS_DE_BUSCA = [...AMOSTRAS.filter((a) => a !== '.env.test.local'),
  'x.pfx', 'x.p12', 'x.pem', 'x.key', 'x.crt', 'x.cer'];

/** O `--glob` do ripgrep vence o `.gitignore`: um glob que casa o nome de um segredo o traz para a busca. */
function globAlcancaSegredo(glob, paths) {
  const padroes = glob.split(/\s+/).flatMap((g) => (g.includes('{') ? [g] : g.split(',')));
  return padroes.filter((g) => g !== '' && !g.startsWith('!')).flatMap((g) => chaves(g)).some((g) => {
    const nome = g.replace(/\\/g, '/').split('/').pop();
    if (!/[*?[]/.test(nome)) return ehSegredo(normalizar(g), paths);
    if (CURINGA_DE_ENV.test(nome)) return true;
    const re = nome.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.');
    try {
      const regex = new RegExp(`^${re}$`, 'i');
      return AMOSTRAS_DE_BUSCA.some((a) => regex.test(a));
    } catch {
      return true;
    }
  });
}

/** `Read` e `Grep` abrem conteúdo. `Glob` só lista nomes e segue. */
function decidirLeitura(nome, dados, ctx) {
  const alvo = nome === 'Read' ? dados.file_path : dados.path;
  if (typeof alvo === 'string' && alvo !== '') {
    const abs = normalizar(alvo, ctx.cwd);
    if (ehSegredo(abs, ctx.paths) || ehSegredo(real(abs), ctx.paths)) return `${alvo} é caminho de segredo (D1)`;
  } else if (nome === 'Read') return 'leitura sem caminho: o hook não consegue conferir';
  if (nome === 'Grep' && typeof dados.glob === 'string' && globAlcancaSegredo(dados.glob, ctx.paths)) {
    return `o glob "${dados.glob}" alcança arquivo de segredo (D1): filtre pela extensão ou use path`;
  }
  return null;
}

// ───────────────────────────── decisão e entrada ─────────────────────────────

const ESCRITA = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const SHELL = new Set(['Bash', 'PowerShell', 'Monitor']);

/** `null` = segue; texto = motivo do bloqueio. `ctx`: `{raiz, cwd, branch, envelope, paths}`. */
export function decidir(entrada, ctx) {
  const nome = entrada?.tool_name;
  const dados = entrada?.tool_input ?? {};
  if (ESCRITA.has(nome)) return decidirEscrita(dados.file_path ?? dados.notebook_path, ctx);
  if (nome === 'Read' || nome === 'Grep') return decidirLeitura(nome, dados, ctx);
  if (nome === 'Monitor' && dados.command === undefined) return null;
  if (SHELL.has(nome)) return decidirShell(dados.command, nome === 'PowerShell' ? 'pwsh' : 'bash', ctx);
  return null;
}

/** `null` sem arquivo; `{invalido}` quando existe e não dá para ler. */
export function lerEnvelope(raiz) {
  let texto;
  try {
    texto = readFileSync(join(raiz, '.harness', 'entrada.json'), 'utf8');
  } catch (erro) {
    return erro.code === 'ENOENT' ? null : { invalido: erro.code ?? 'erro de leitura' };
  }
  try {
    const e = JSON.parse(texto);
    const lista = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');
    if (typeof e?.role !== 'string' || typeof e.spec_id !== 'string' || !lista(e.allowed_paths) || !lista(e.forbidden_paths)) {
      return { invalido: 'faltam role, spec_id, allowed_paths ou forbidden_paths' };
    }
    return e;
  } catch {
    return { invalido: 'não é JSON' };
  }
}

export function branchDe(raiz) {
  try {
    let git = join(raiz, '.git');
    if (statSync(git).isFile()) git = resolve(raiz, /^gitdir:\s*(.+)$/m.exec(readFileSync(git, 'utf8'))[1].trim());
    return /^ref: refs\/heads\/(.+)$/m.exec(readFileSync(join(git, 'HEAD'), 'utf8'))?.[1].trim() ?? null;
  } catch {
    return null;
  }
}

function raizDe(cwd) {
  for (let d = resolve(cwd); ; d = dirname(d)) {
    try { statSync(join(d, '.git')); return d; } catch { if (dirname(d) === d) return resolve(cwd); }
  }
}

export const lerPaths = () => JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8'));

async function principal() {
  let texto = '';
  for await (const parte of process.stdin) texto += parte;
  const entrada = JSON.parse(texto);
  const cwd = entrada.cwd ?? process.cwd();
  const raiz = process.env.CLAUDE_PROJECT_DIR || raizDe(cwd);
  return decidir(entrada, { raiz, cwd, branch: branchDe(raiz), envelope: lerEnvelope(raiz), paths: lerPaths() });
}

function chamadoDireto() {
  if (!process.argv[1]) return false;
  const mesmo = (p) => realpathSync.native(p).toLowerCase();
  try { return mesmo(process.argv[1]) === mesmo(fileURLToPath(import.meta.url)); } catch { return false; }
}

if (chamadoDireto()) {
  principal().then(
    (motivo) => { if (motivo) { process.stderr.write(`BLOQUEADO pelo harness: ${motivo}\n`); process.exitCode = 2; } },
    (erro) => { process.stderr.write(`BLOQUEADO pelo harness: o hook falhou (${erro?.message ?? erro})\n`); process.exitCode = 2; },
  );
}
