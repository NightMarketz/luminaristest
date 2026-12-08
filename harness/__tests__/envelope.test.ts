import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gravarEstado } from '../engine/armazem.ts';
import { SEM_ORCAMENTO } from '../engine/envelope.ts';
import { lerSpec, writeSetDoNo } from '../engine/no.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { Paths } from '../schemas/paths.ts';
import { BASE, escrever, mundo, NO, nota, pastaNova, SPEC } from './apoio.ts';

const PATHS = Paths.parse(JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8')));

interface Hook {
  lerEnvelope(raiz: string): object | null;
  decidir(entrada: { tool_name: string; tool_input: Record<string, unknown> }, ctx: object): string | null;
}
const hook = (await import(new URL('../hooks/pre-tool-use.mjs', import.meta.url).href)) as Hook;

function preparado() {
  const m = mundo();
  escrever(m.repo, '.claude/agents/implementador.md', '---\nname: implementador\nmodel: sonnet\n---\ntexto\n');
  const travar = (muda = {}) => m.semear({ estado: 'PLAN_APPROVED', spec_hash: lerSpec(m.repo, SPEC)?.hash, ...muda });
  const brief = (writeSet: string) => escrever(m.repo, SPEC, `---\nwrite_set: ${writeSet}\n---\n# BRIEF\n`);
  return { ...m, travar, brief };
}

test('o envelope sai do estado, do nó e do papel; nada é digitado', async () => {
  const m = preparado();
  m.travar();
  const r = await m.rodar('envelope', NO);
  assert.equal(r.codigo, 0, r.erro);
  assert.deepEqual(InputEnvelope.parse(JSON.parse(r.saida)), {
    versao: 1, task_id: NO, no_id: NO, spec_id: SPEC, spec_hash: lerSpec(m.repo, SPEC)?.hash, role: 'implementador',
    model: 'sonnet', attempt: 1, max_attempts: 3, base_sha: BASE,
    allowed_paths: ['harness/**', '.claude/prompts/maestro.md', 'app/**'], forbidden_paths: PATHS.segredo,
    token_budget: SEM_ORCAMENTO,
    regras_jit: ['.claude/agents/implementador.md'], autorizacao: 'executa', contexto: [{ caminho: SPEC }],
  });
  assert.ok(PATHS.segredo.includes('**/.env'));
  m.travar({ estado: 'BUILDING', attempt: 2 });
  assert.equal(JSON.parse((await m.rodar('envelope', NO)).saida).attempt, 2);
  assert.equal(m.trilha().length, 0);
});

test('o BRIEF estreita o write_set do nó e nunca alarga', async () => {
  const m = preparado();
  m.brief('["harness/engine/**", "harness/cli.ts", ".claude/prompts/maestro.md"]');
  m.travar();
  const r = await m.rodar('envelope', NO);
  assert.equal(r.codigo, 0, r.erro);
  assert.deepEqual(JSON.parse(r.saida).allowed_paths, ['harness/engine/**', 'harness/cli.ts', '.claude/prompts/maestro.md']);
  for (const fora of ['["server/src/app.ts"]', '["**"]', '["harness/../server/x.ts"]', '[".claude/prompts/**"]']) {
    m.brief(fora);
    m.travar();
    const recusa = await m.rodar('envelope', NO);
    assert.equal(recusa.codigo, 3, fora);
    assert.match(recusa.erro, /fora do write_set do nó/);
    m.travar({ estado: 'SPEC_LOCKED' });
    assert.equal((await m.rodar('transicao', NO, 'plano_aprovado')).codigo, 3, fora);
  }
  m.brief('harness');
  m.travar();
  assert.match((await m.rodar('envelope', NO)).erro, /write_set ilegível/);
});

test('envelope recusa com 3 a tarefa que não é despachável', async () => {
  const m = preparado();
  const recusa = async (esperado: RegExp) => {
    const r = await m.rodar('envelope', NO);
    assert.equal(r.codigo, 3, r.erro);
    assert.match(r.erro, esperado);
  };
  m.travar({ estado: 'SPEC_LOCKED' });
  await recusa(/não é despachável em SPEC_LOCKED/);
  m.travar({ attempt: 3 });
  await recusa(/teto de 3 tentativas/);
  m.travar({ spec_hash: '0'.repeat(64) });
  await recusa(/mudou desde que foi travado/);
  m.travar({ spec_id: 'docs/nao-ha.md' });
  await recusa(/BRIEF não encontrado/);
  m.semear({ task_id: 'SEM-NO', estado: 'FAST_TRACK_HOTFIX' });
  const semNo = await m.rodar('envelope', 'SEM-NO');
  assert.equal(semNo.codigo, 3);
  assert.match(semNo.erro, /sem nó com write_set/);
  assert.equal((await m.rodar('envelope', 'NADA')).codigo, 2);
});

test('--gravar escreve o envelope onde o hook lê, e o hook passa a aplicar allowed_paths e o papel', async () => {
  const m = preparado();
  m.travar({ estado: 'BUILDING', attempt: 1 });
  const usar = (tool_name: string, tool_input: Record<string, unknown>) => hook.decidir(
    { tool_name, tool_input },
    { raiz: m.repo, cwd: m.repo, branch: 't3/minha', envelope: hook.lerEnvelope(m.repo), paths: PATHS },
  );
  const escreve = (file_path: string) => usar('Write', { file_path });
  const shell = (command: string) => usar('Bash', { command });

  // Antes: sem arquivo valem só as regras universais, e o 1º passo da sessão passa.
  assert.equal(hook.lerEnvelope(m.repo), null);
  assert.equal(escreve('server/src/a.ts'), null);
  assert.equal(shell(`npx tsx harness/cli.ts envelope ${NO} --gravar`), null);
  assert.equal(shell('ls'), null);

  const impresso = JSON.parse((await m.rodar('envelope', NO)).saida);
  const r = await m.rodar('envelope', NO, '--gravar');
  assert.equal(r.codigo, 0, r.erro);
  assert.match(r.saida, /envelope gravado em .*entrada\.json/);
  const gravado = hook.lerEnvelope(m.repo);
  assert.deepEqual(gravado, impresso);
  InputEnvelope.parse(gravado);

  assert.equal(escreve('app/demo.ts'), null);
  assert.equal(escreve('.harness/saida/1.json'), null);
  assert.match(escreve('server/src/a.ts') ?? '', /fora de allowed_paths do papel implementador/);
  assert.equal(shell('git status'), null);
  // `ls` entrou na allowlist do implementador no 58ef (L-20261204-013308-58ef); `make` continua fora dela
  assert.equal(shell('ls'), null);
  assert.match(shell('make build') ?? '', /allowlist de shell do papel implementador/);
  for (const ferramenta of ['Write', 'Edit', 'MultiEdit']) {
    assert.match(usar(ferramenta, { file_path: '.harness/entrada.json' }) ?? '', /a sessão não escreve nele/, ferramenta);
  }
  assert.equal(m.trilha().length, 0);

  // Retomada com tentativa nova: regravar substitui.
  m.travar({ estado: 'BUILDING', attempt: 2 });
  assert.equal((await m.rodar('envelope', NO, '--gravar')).codigo, 0);
  assert.equal(JSON.parse(readFileSync(join(m.repo, '.harness', 'entrada.json'), 'utf8')).attempt, 2);
});

test('--gravar recusado não grava nada, nem toca o que já estava lá', async () => {
  const m = preparado();
  const arquivo = join(m.repo, '.harness', 'entrada.json');
  const recusa = async (codigo: number, esperado: RegExp, ...args: string[]) => {
    const r = await m.rodar('envelope', ...args);
    assert.equal(r.codigo, codigo, `${args.join(' ')}: ${r.erro}`);
    assert.match(r.erro, esperado);
  };
  const recusas = async () => {
    m.travar();
    await recusa(2, /não combina com --spec nem --base/, NO, '--gravar', '--spec', SPEC, '--base', BASE);
    await recusa(2, /não combina com --spec nem --base/, NO, '--gravar', '--spec', SPEC);
    await recusa(2, /não combina com --spec nem --base/, NO, '--base', BASE, '--gravar');
    await recusa(2, /opção repetida --gravar/, NO, '--gravar', '--gravar');
    await recusa(2, /esperava 1 argumento/, NO, '--gravar', 'sim');
    await recusa(2, /tarefa NADA não existe/, 'NADA', '--gravar');
    await recusa(2, /task_id inválido/, '../x', '--gravar');
    m.travar({ estado: 'SPEC_LOCKED' });
    await recusa(3, /não é despachável em SPEC_LOCKED/, NO, '--gravar');
    m.travar({ attempt: 3 });
    await recusa(3, /teto de 3 tentativas/, NO, '--gravar');
    m.travar({ spec_hash: '0'.repeat(64) });
    await recusa(3, /mudou desde que foi travado/, NO, '--gravar');
    m.semear({ task_id: 'SEM-NO', estado: 'FAST_TRACK_HOTFIX' });
    await recusa(3, /sem nó com write_set/, 'SEM-NO', '--gravar');
  };
  await recusas();
  assert.equal(existsSync(join(m.repo, '.harness')), false);
  escrever(m.repo, '.harness/entrada.json', 'anterior');
  await recusas();
  assert.equal(readFileSync(arquivo, 'utf8'), 'anterior');
  assert.deepEqual(readdirSync(join(m.repo, '.harness')), ['entrada.json']);
});

test('--gravar não troca o envelope de outra task_id; ausente, ilegível ou da mesma task ele grava', async () => {
  const m = preparado();
  m.travar();
  const arquivo = join(m.repo, '.harness', 'entrada.json');
  const grava = () => m.rodar('envelope', NO, '--gravar');
  const montado = JSON.parse((await m.rodar('envelope', NO)).saida);

  // envelope válido de outra tarefa, ou sem task_id: recusa com 3 e o arquivo fica byte a byte
  for (const outro of [{ ...montado, task_id: 'OUTRA' }, { ...montado, task_id: undefined }]) {
    const antes = JSON.stringify({ ...outro, allowed_paths: ['server/**'] });
    escrever(m.repo, '.harness/entrada.json', antes);
    const r = await grava();
    assert.equal(r.codigo, 3, r.erro);
    assert.match(r.erro, /não troca o envelope de outra task_id/);
    assert.equal(readFileSync(arquivo, 'utf8'), antes);
    assert.deepEqual(readdirSync(join(m.repo, '.harness')), ['entrada.json']);
  }

  // quem está de fora troca de tarefa de propósito apagando o arquivo
  rmSync(arquivo);
  assert.equal((await grava()).codigo, 0);
  // ausente (acima), mesma task, e o que o hook não lê como envelope: grava
  for (const antes of [null, 'anterior', '{', '{"role":"implementador"}', JSON.stringify({ ...montado, task_id: 'OUTRA', invalido: 'x' })]) {
    if (antes !== null) escrever(m.repo, '.harness/entrada.json', antes);
    assert.equal((await grava()).codigo, 0, String(antes));
    assert.deepEqual(hook.lerEnvelope(m.repo), montado, String(antes));
  }
});

test('envelope ilegível: o hook segue fechado, manda parar e reportar, e a regravação de fora destrava', async () => {
  const m = preparado();
  m.travar();
  const usar = (tool_name: string, tool_input: Record<string, unknown>) => hook.decidir(
    { tool_name, tool_input },
    { raiz: m.repo, cwd: m.repo, branch: 't3/minha', envelope: hook.lerEnvelope(m.repo), paths: PATHS },
  );
  escrever(m.repo, '.harness/entrada.json', '{');
  const tentativas: [string, Record<string, unknown>][] = [
    ['Write', { file_path: 'app/demo.ts' }], ['Write', { file_path: '.harness/entrada.json' }],
    ['Edit', { file_path: '.harness/entrada.json' }], ['Bash', { command: `npx tsx harness/cli.ts envelope ${NO} --gravar` }],
    ['Bash', { command: 'rm .harness/entrada.json' }], ['Bash', { command: 'git status' }],
    ['PowerShell', { command: 'Remove-Item .harness/entrada.json' }], ['Monitor', { command: 'git status' }],
  ];
  for (const [ferramenta, entrada] of tentativas) {
    const motivo = usar(ferramenta, entrada) ?? '';
    assert.notEqual(motivo, '', `${ferramenta} ${JSON.stringify(entrada)}`);
    // o despacho não grava o envelope: nenhuma mensagem manda esperar por ele
    assert.doesNotMatch(motivo, /o despacho regravar|gravado pelo despacho/, motivo);
  }
  for (const [ferramenta, entrada] of [tentativas[0], tentativas[3]] as [string, Record<string, unknown>][]) {
    assert.match(usar(ferramenta, entrada) ?? '', /pare e reporte.*de fora.*envelope <id> --gravar/i, ferramenta);
  }
  // de fora da sessão (sem o hook), o mesmo comando grava por cima do arquivo ilegível
  assert.equal((await m.rodar('envelope', NO, '--gravar')).codigo, 0);
  assert.equal(usar('Write', { file_path: 'app/demo.ts' }), null);
  assert.match(usar('Write', { file_path: '.harness/entrada.json' }) ?? '', /envelope <id> --gravar.*a sessão não escreve nele/);
});

test('nota sem frontmatter não derruba o plano; frontmatter quebrado recusa; nó ausente não libera escopo', async () => {
  const m = preparado();
  m.travar();
  escrever(m.repo, 'docs/plano/README.md', '# sem frontmatter\n');
  escrever(m.repo, 'docs/plano/decisoes/D-1.md', 'texto solto\n---\nid: "DEMO"\nwrite_set: ["**"]\n---\n');
  const r = await m.rodar('envelope', NO);
  assert.equal(r.codigo, 0, r.erro);
  assert.deepEqual(JSON.parse(r.saida).allowed_paths, ['harness/**', '.claude/prompts/maestro.md', 'app/**']);
  assert.equal(await writeSetDoNo(m.repo, 'README'), undefined);
  for (const quebrado of ['---\nid: "X"\n', '---\nid: X sem aspas\n---\n', '---\nsem dois pontos\n---\n']) {
    escrever(m.repo, 'docs/plano/quebrada.md', quebrado);
    await assert.rejects(writeSetDoNo(m.repo, NO), /não li o plano em docs\/plano: quebrada\.md/, quebrado);
    assert.notEqual((await m.rodar('envelope', NO)).codigo, 0, quebrado);
  }
});

// ───── ca0c: a CLI real recusa --gravar com a origem trocada por variável de ambiente ─────

/** Repositório git de verdade, com 1 commit e o estado da tarefa no lugar padrão (`<git-common-dir>/harness`). */
function repositorioReal(pasta: string, nome: string) {
  const repo = join(pasta, nome);
  mkdirSync(repo, { recursive: true });
  const git = (...args: string[]) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args], {
      cwd: repo, encoding: 'utf8', env: semOrigemTrocada(),
    });
    assert.equal(r.status, 0, r.stderr);
  };
  git('init', '-q');
  escrever(repo, `docs/plano/nos/${NO}.md`, nota(NO, ['harness/**', 'app/**']));
  escrever(repo, SPEC, '# BRIEF de mentira\n');
  escrever(repo, '.claude/agents/implementador.md', '---\nname: implementador\nmodel: sonnet\n---\ntexto\n');
  git('add', '-A');
  git('commit', '-qm', 'fixture');
  gravarEstado(join(repo, '.git', 'harness'), {
    versao: 1, task_id: NO, tipo: 'no', estado: 'PLAN_APPROVED', spec_id: SPEC, spec_hash: lerSpec(repo, SPEC)?.hash,
    autorizacao: 'executa', attempt: 0, rodada_revisao: 0, saidas: [], atualizado_em: '2026-12-04T12:00:00.000Z',
  });
  return repo;
}

/** O ambiente do processo sem nada que troque a origem: a suíte roda com `LUMINARIS_*_DIR` temporários definidos. */
function semOrigemTrocada(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const nome of Object.keys(env)) if (/^(?:GIT_|LUMINARIS_)/i.test(nome)) delete env[nome];
  return env;
}

const CLI = fileURLToPath(new URL('../cli.ts', import.meta.url));
const TSX = import.meta.resolve('tsx');

test('ca0c: a CLI real recusa --gravar com estado, caixa ou repositório trocados por variável; sem variável grava', () => {
  const pasta = pastaNova();
  const repo = repositorioReal(pasta, 'wt');
  const forjado = repositorioReal(pasta, 'forjado'); // estado e plano válidos: sem a guarda, o --gravar gravaria
  const cli = (env: NodeJS.ProcessEnv, ...args: string[]) => spawnSync(process.execPath, ['--import', TSX, CLI, ...args], {
    cwd: repo, encoding: 'utf8', env: { ...semOrigemTrocada(), ...env },
  });
  const arvore = () => readdirSync(pasta, { recursive: true, encoding: 'utf8' }).sort().join('\n');
  const entrada = join(repo, '.harness', 'entrada.json');

  const trocas: Record<string, string> = {
    LUMINARIS_HARNESS_DIR: join(forjado, '.git', 'harness'),
    LUMINARIS_LACUNAS_DIR: join(pasta, 'lacunas'),
    LUMINARIS_TURNO_DIR: join(pasta, 'turno'),
    GIT_DIR: join(forjado, '.git'),
    GIT_COMMON_DIR: join(forjado, '.git'),
    GIT_WORK_TREE: forjado,
  };
  const casos: [string, NodeJS.ProcessEnv][] = Object.entries(trocas).map(([nome, valor]) => [nome, { [nome]: valor }]);
  // a recusa vem antes da descoberta do repositório: GIT_DIR que não existe também sai 3, com o nome
  casos.push(['GIT_DIR', { GIT_DIR: join(pasta, 'nao-existe') }]);
  if (process.platform === 'win32') casos.push(['GIT_DIR', { git_dir: join(forjado, '.git') }]); // ambiente sem caixa
  for (const [nome, env] of casos) {
    const antes = arvore();
    const r = cli(env, 'envelope', NO, '--gravar');
    assert.equal(r.status, 3, `${JSON.stringify(env)}: ${r.stderr}`);
    assert.match(r.stderr, new RegExp(`^RECUSA .*${nome}`, 'm'), nome);
    assert.equal(arvore(), antes, `${nome}: nada gravado nem tocado`);
  }
  assert.equal(existsSync(join(repo, '.harness')), false);
  assert.equal(existsSync(join(forjado, '.harness')), false);

  // o envelope que já estava lá fica byte a byte
  escrever(repo, '.harness/entrada.json', 'anterior');
  assert.equal(cli({ LUMINARIS_HARNESS_DIR: trocas.LUMINARIS_HARNESS_DIR }, 'envelope', NO, '--gravar').status, 3);
  assert.equal(readFileSync(entrada, 'utf8'), 'anterior');
  rmSync(join(repo, '.harness'), { recursive: true });

  // o modo que só imprime e o --spec/--base (gate de escopo) seguem com a variável definida
  const impresso = cli({ LUMINARIS_HARNESS_DIR: trocas.LUMINARIS_HARNESS_DIR }, 'envelope', NO);
  assert.equal(impresso.status, 0, impresso.stderr);
  assert.equal(InputEnvelope.parse(JSON.parse(impresso.stdout)).task_id, NO);
  const remontado = cli({ GIT_DIR: join(repo, '.git') }, 'envelope', NO, '--spec', SPEC, '--base', BASE);
  assert.equal(remontado.status, 0, remontado.stderr);

  // o par: sem variável, a mesma linha grava no lugar padrão
  const r = cli({}, 'envelope', NO, '--gravar');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(InputEnvelope.parse(JSON.parse(readFileSync(entrada, 'utf8'))).task_id, NO);
  assert.equal(existsSync(join(forjado, '.harness')), false);
});

test('o docs/plano real resolve o nó HARNESS, e id inexistente não dá escopo', async () => {
  const real = fileURLToPath(new URL('../..', import.meta.url));
  const writeSet = await writeSetDoNo(real, 'HARNESS');
  assert.ok(writeSet?.some((c) => c.startsWith('harness/')), JSON.stringify(writeSet));
  assert.equal(await writeSetDoNo(real, 'NAO-EXISTE-ESTE-NO'), undefined);
});
