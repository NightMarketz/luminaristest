import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { arquivosDoDiff } from '../engine/diff.ts';
import { BASE, SPEC } from './ambiente-falso.ts';
import { mundo, NO } from './apoio.ts';
import { escrever, pastaNova } from './pastas.ts';

type Escopo = { allowed_paths: string[]; forbidden_paths: string[] };
// o gate é `.mjs` (o CI o roda com `node`), por isso entra por import dinâmico, como o hook em hook.test.ts
const { avaliarEscopo, lerCorpo } = (await import(new URL('../gates/escopo.mjs', import.meta.url).href)) as {
  avaliarEscopo: (arquivos: string[], escopo: Escopo) => string[];
  lerCorpo: (corpo: string) => Record<string, unknown>;
};

const ESCOPO = { allowed_paths: ['app/**', 'docs/a.md'], forbidden_paths: ['**/.env', 'app/limites.json'] };

test('avaliarEscopo: dentro passa; fora, proibido e diff vazio são violação', () => {
  assert.deepEqual(avaliarEscopo(['app/x.ts', 'app/sub/y.ts', 'docs/a.md'], ESCOPO), []);
  assert.deepEqual(avaliarEscopo(['app/x.ts', 'server/y.ts'], ESCOPO), ['server/y.ts está fora de allowed_paths']);
  assert.deepEqual(avaliarEscopo(['app/limites.json'], ESCOPO), ['app/limites.json está em forbidden_paths']);
  // no Windows `.ENV` é o mesmo arquivo; o proibido vence o permitido
  assert.deepEqual(avaliarEscopo(['app/.ENV'], ESCOPO), ['app/.ENV está em forbidden_paths']);
  // o permitido diferencia caixa: no CI (Linux) são arquivos distintos
  assert.equal(avaliarEscopo(['App/x.ts'], ESCOPO).length, 1);
  assert.equal(avaliarEscopo([], ESCOPO).length, 1);
});

test('os padrões de segredo de paths.json barram o `.env` e deixam passar o `.env.example`', () => {
  const { segredo } = JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8')) as { segredo: string[] };
  const escopo = { allowed_paths: ['server/**', 'my-app/**'], forbidden_paths: segredo };
  assert.deepEqual(avaliarEscopo(['my-app/.env.example', 'server/.env.example'], escopo), []);
  assert.deepEqual(avaliarEscopo(['server/.env'], escopo), ['server/.env está em forbidden_paths']);
  assert.deepEqual(avaliarEscopo(['server/.env.staging'], escopo), ['server/.env.staging está em forbidden_paths']);
  assert.deepEqual(avaliarEscopo(['server/.env.example.bak'], escopo), ['server/.env.example.bak está em forbidden_paths']);
  // a liberação do exemplo vale só contra os globs de segredo: o `proibido` do papel continua valendo
  assert.deepEqual(avaliarEscopo(['server/.env.example'], { ...escopo, forbidden_paths: [...segredo, 'server/**'] }),
    ['server/.env.example está em forbidden_paths']);
});

test('arquivosDoDiff: os dois lados do rename entram; cabeçalho que não se lê é o pior caso', () => {
  assert.deepEqual(arquivosDoDiff('diff --git a/fora/x.ts b/app/x.ts\nsimilarity index 100%\n'), ['fora/x.ts', 'app/x.ts']);
  assert.equal(arquivosDoDiff(''), undefined);
  assert.equal(arquivosDoDiff('diff --git a/app/a.ts b/app/a.ts\ndiff --git "a/app/\\303\\247.ts" "b/app/\\303\\247.ts"\n'), undefined);
});

test('lerCorpo: sem as duas linhas o PR está fora do motor; declaração pela metade ou torta é erro', () => {
  assert.deepEqual(lerCorpo('## Resumo\nfase do programa; cita task_id e spec_id no meio da frase\n'), { foraDoMotor: true });
  assert.deepEqual(lerCorpo(''), { foraDoMotor: true });
  assert.deepEqual(lerCorpo('x\r\ntask_id: DEMO\r\nspec_id: docs/demo-brief.md\r\n'), { taskId: 'DEMO', specId: 'docs/demo-brief.md' });
  const tortos = [
    'task_id: DEMO',
    'spec_id: docs/a.md',
    'task_id: DEMO\ntask_id: DEMO\nspec_id: docs/a.md',
    '  task_id: DEMO\nspec_id: docs/a.md',
    'Task_ID: DEMO\nspec_id: docs/a.md',
    'task_id: demo\nspec_id: docs/a.md',
    'task_id: DEMO; echo x\nspec_id: docs/a.md',
    'task_id: DEMO\nspec_id:',
    'task_id: DEMO\nspec_id: ../fora.md',
    'task_id: DEMO\nspec_id: /etc/passwd',
    'task_id: DEMO\nspec_id: C:/x.md',
    'task_id: DEMO\nspec_id: --base',
    'task_id: DEMO\nspec_id: docs\\a.md',
  ];
  for (const corpo of tortos) assert.ok('erro' in lerCorpo(corpo), JSON.stringify(corpo));
});

test('ci_verde em STATIC_GATES recusa o diff fora do escopo sem transitar, e aceita o de dentro', async () => {
  const m = mundo();
  m.semear({ estado: 'STATIC_GATES', attempt: 1, pr: 7 });
  m.gh.arquivos = ['app/ok.ts', 'server/fora.ts'];
  const trilha = m.trilha().length;
  const recusa = await m.rodar('transicao', NO, 'ci_verde');
  assert.equal(recusa.codigo, 3, recusa.erro);
  assert.match(recusa.erro, /gate de escopo: server\/fora\.ts está fora de allowed_paths/);
  assert.equal(m.estado()?.estado, 'STATIC_GATES');
  assert.equal(m.trilha().length, trilha);

  m.gh.arquivos = ['app/ok.ts', 'app/.env'];
  assert.match((await m.rodar('transicao', NO, 'ci_verde')).erro, /app\/\.env está em forbidden_paths/);

  m.gh.arquivos = Array.from({ length: 8 }, (_, i) => `fora/${i}.ts`);
  assert.match((await m.rodar('transicao', NO, 'ci_verde')).erro, /\(e mais 3\)/);

  m.gh.arquivos = [];
  assert.match((await m.rodar('transicao', NO, 'ci_verde')).erro, /o diff veio vazio ou não se lê/);

  m.gh.arquivos = ['app/ok.ts', 'harness/cli.ts'];
  const passa = await m.rodar('transicao', NO, 'ci_verde');
  assert.equal(passa.codigo, 0, passa.erro);
  assert.notEqual(m.estado()?.estado, 'STATIC_GATES');
});

test('ci_verde recusa quando o BRIEF mudou desde que foi travado', async () => {
  const m = mundo();
  m.semear({ estado: 'STATIC_GATES', attempt: 1, pr: 7, spec_hash: '0'.repeat(64) });
  const r = await m.rodar('transicao', NO, 'ci_verde');
  assert.equal(r.codigo, 3, r.erro);
  assert.match(r.erro, /o BRIEF mudou desde que foi travado/);
});

test('envelope --spec --base remonta sem estado, com o mesmo escopo, e não grava nada', async () => {
  const m = mundo();
  const r = await m.rodar('envelope', NO, '--spec', SPEC, '--base', BASE);
  assert.equal(r.codigo, 0, r.erro);
  const envelope = JSON.parse(r.saida);
  assert.deepEqual([envelope.task_id, envelope.spec_id, envelope.base_sha], [NO, SPEC, BASE]);
  assert.deepEqual(envelope.allowed_paths, ['harness/**', 'app/**']);
  assert.ok(envelope.forbidden_paths.includes('**/.env'));
  assert.equal(m.estado(), undefined);
  assert.equal(m.trilha().length, 0);

  const casos: [string[], number, RegExp][] = [
    [['envelope', NO, '--spec', SPEC], 2, /falta --base/],
    [['envelope', NO, '--base', BASE], 2, /falta --spec/],
    [['envelope', NO, '--spec', 'docs/nao-existe.md', '--base', BASE], 3, /BRIEF não encontrado/],
    [['envelope', NO, '--spec', '../fora.md', '--base', BASE], 3, /caminho relativo dentro do repositório/],
    [['envelope', NO, '--spec', SPEC, '--base', 'main'], 3, /SHA de 40/],
    [['envelope', 'x;y', '--spec', SPEC, '--base', BASE], 3, /task_id inválido/],
    [['envelope', 'SEM-NOTA', '--spec', SPEC, '--base', BASE], 3, /sem nó com write_set/],
    [['envelope', 'L-20261203-000000-abcd', '--spec', SPEC, '--base', BASE], 3, /é lacuna/],
  ];
  for (const [argv, codigo, motivo] of casos) {
    const recusa = await m.rodar(...argv);
    assert.equal(recusa.codigo, codigo, argv.join(' '));
    assert.match(recusa.erro, motivo, argv.join(' '));
  }
});

const nota = (id: string, writeSet: readonly string[]): string =>
  `---\nid: ${JSON.stringify(id)}\nwrite_set: ${JSON.stringify(writeSet)}\n---\n# ${id}\n`;

/** Repositório git de verdade, para o modo que o CI usa: nó e BRIEF lidos da árvore da base. */
function repositorio() {
  const pasta = pastaNova();
  const repo = join(pasta, 'repo');
  const git = (...args: string[]): string => {
    const r = spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const gravar = (mensagem: string, arquivos: Record<string, string>): string => {
    for (const [caminho, texto] of Object.entries(arquivos)) escrever(repo, caminho, texto);
    git('add', '-A');
    git('commit', '-q', '-m', mensagem);
    return git('rev-parse', 'HEAD');
  };
  escrever(repo, `docs/plano/nos/${NO}.md`, nota(NO, ['app/**']));
  git('init', '-q');
  const base = gravar('base', { [SPEC]: '# BRIEF\n' });
  const arvoreDaBase = join(pasta, 'base');
  git('worktree', 'add', '-q', '--detach', arvoreDaBase, base);

  const gate = (args: string[], corpo?: string) => {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('../gates/escopo.mjs', import.meta.url)), ...args, '--repo', repo], {
      encoding: 'utf8',
      env: {
        ...process.env, PR_BODY: corpo,
        LUMINARIS_HARNESS_DIR: join(pasta, 'harness'), LUMINARIS_TURNO_DIR: join(pasta, 'turno'), LUMINARIS_LACUNAS_DIR: join(pasta, 'lacunas'),
      },
    });
    return { codigo: r.status, saida: r.stdout, erro: r.stderr };
  };
  const doPr = (corpo: string) => gate(['--pr', '--base', base, '--repo-base', arvoreDaBase], corpo);
  return { pasta, base, gravar, gate, doPr };
}

const CORPO = `## Resumo\n\ntask_id: ${NO}\nspec_id: ${SPEC}\n`;

test('gate no modo do CI: dentro passa, fora recusa, e o PR não alarga o próprio escopo', () => {
  const r = repositorio();
  r.gravar('dentro', { 'app/x.ts': 'x\n' });
  const passa = r.doPr(CORPO);
  assert.equal(passa.codigo, 0, passa.erro);
  assert.match(passa.saida, /1 arquivo\(s\) dentro do escopo de DEMO/);

  r.gravar('alarga o próprio nó', { [`docs/plano/nos/${NO}.md`]: nota(NO, ['**']), 'server/fora.ts': 'y\n' });
  const recusa = r.doPr(CORPO);
  assert.equal(recusa.codigo, 3, recusa.erro);
  assert.match(recusa.erro, /server\/fora\.ts está fora de allowed_paths/);
  assert.match(recusa.erro, /docs\/plano\/nos\/DEMO\.md está fora de allowed_paths/);
});

test('gate no modo do CI: fora do motor sai 0; pela metade, spec inexistente e lacuna falham', () => {
  const r = repositorio();
  r.gravar('fora', { 'server/fora.ts': 'y\n' });
  const livre = r.doPr('PR de fase, sem as linhas do motor');
  assert.equal(livre.codigo, 0, livre.erro);
  assert.match(livre.saida, /PR fora do motor/);

  const casos: [string, RegExp][] = [
    [`task_id: ${NO}\n`, /exatamente uma linha/],
    [`spec_id: ${SPEC}\n`, /exatamente uma linha/],
    [`task_id: demo\nspec_id: ${SPEC}\n`, /task_id inválido/],
    [`task_id: ${NO}\nspec_id: docs/nao-existe.md\n`, /BRIEF não encontrado/],
    [`task_id: L-20261203-000000-abcd\nspec_id: ${SPEC}\n`, /é lacuna/],
  ];
  for (const [corpo, motivo] of casos) {
    const falha = r.doPr(corpo);
    assert.equal(falha.codigo, 3, corpo + falha.erro);
    assert.match(falha.erro, motivo, corpo);
  }
});

test('gate vê os dois lados do rename: mover um arquivo de fora para dentro do escopo recusa', () => {
  const r = repositorio();
  const texto = 'linha\n'.repeat(20);
  const comOArquivo = r.gravar('fora', { 'server/a.txt': texto });
  rmSync(join(r.pasta, 'repo', 'server', 'a.txt'));
  r.gravar('move para dentro', { 'app/a.txt': texto });
  const envelope = escrever(r.pasta, 'mv.json', JSON.stringify({ task_id: NO, base_sha: comOArquivo, allowed_paths: ['app/**'], forbidden_paths: [] }));
  const recusa = r.gate(['--envelope', envelope]);
  assert.equal(recusa.codigo, 3, recusa.erro);
  assert.match(recusa.erro, /server\/a\.txt está fora de allowed_paths/);
});

test('gate com --envelope compara base_sha...HEAD; uso errado sai 2 e envelope torto sai 1', () => {
  const r = repositorio();
  r.gravar('dentro', { 'app/x.ts': 'x\n' });
  const bom = escrever(r.pasta, 'e.json', JSON.stringify({ task_id: NO, base_sha: r.base, allowed_paths: ['app/**'], forbidden_paths: [] }));
  assert.equal(r.gate(['--envelope', bom]).codigo, 0);
  const estreito = escrever(r.pasta, 'f.json', JSON.stringify({ base_sha: r.base, allowed_paths: ['docs/**'], forbidden_paths: [] }));
  assert.equal(r.gate(['--envelope', estreito]).codigo, 3);
  const torto = escrever(r.pasta, 'g.json', JSON.stringify({ base_sha: r.base }));
  assert.equal(r.gate(['--envelope', torto]).codigo, 1);
  assert.equal(r.gate([]).codigo, 2);
  assert.equal(r.gate(['--pr', '--base', r.base]).codigo, 2);
  assert.equal(r.gate(['--envelope', bom, '--head', '--output=x']).codigo, 2);
});
