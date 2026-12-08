import assert from 'node:assert/strict';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { OutputEnvelope } from '../schemas/output-envelope.ts';

type Rodar = (cmd: string, args: string[], opcoes?: { cwd?: string }) => SpawnSyncReturns<string>;
interface Gate { nome: string; exit: number; falhas: string[] }
const stop = (await import(new URL('../hooks/stop.mjs', import.meta.url).href)) as {
  escolherBase(repo: string, env?: Record<string, string | undefined>): { base: string; ref: string } | null;
  rodarGates(a: { raiz: string; base: string; arquivos: string[]; envelope: unknown; paths: unknown; rodar?: Rodar }): Gate[];
  decidirStop(evento: unknown, o: { raiz: string; env?: Record<string, string | undefined>; rodar?: Rodar }): { codigo: number; texto: string };
};

const pasta = mkdtempSync(join(tmpdir(), 'stop-'));
after(() => rmSync(pasta, { recursive: true, force: true }));
let n = 0;

function repo() {
  const raiz = join(pasta, `r${n++}`);
  mkdirSync(raiz);
  const git = (...a: string[]) => {
    const r = spawnSync('git', ['-C', raiz, ...a], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${a.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  git('config', 'commit.gpgsign', 'false');
  const commit = (nome: string) => {
    writeFileSync(join(raiz, `${nome}.txt`), nome);
    git('add', '.');
    git('commit', '-q', '-m', nome);
    return git('rev-parse', 'HEAD');
  };
  return { raiz, git, commit };
}

test('escolherBase: a base do PR mais perto de HEAD, sem o upstream da própria branch (0815)', () => {
  // m1 ← i1 (integration/x) ← f1 (feature)
  const { raiz, git, commit } = repo();
  const m1 = commit('m1');
  git('update-ref', 'refs/remotes/origin/main', m1);
  git('checkout', '-q', '-b', 'integration/x');
  const i1 = commit('i1');
  git('update-ref', 'refs/remotes/origin/integration/x', i1);
  git('checkout', '-q', '-b', 'feature');
  commit('f1');
  // 1. branch saída da integração (com a integração como upstream, como num checkout --track): a base é a integração
  git('config', 'branch.feature.remote', 'origin');
  git('config', 'branch.feature.merge', 'refs/heads/integration/x');
  assert.deepEqual(stop.escolherBase(raiz, {}), { base: i1, ref: 'origin/integration/x' });
  // 2. a branch É a integração: o próprio remoto fica fora (ele anda a cada push); a base é a main
  git('checkout', '-q', 'integration/x');
  commit('i2');
  git('update-ref', 'refs/remotes/origin/integration/x', git('rev-parse', 'HEAD'));
  assert.deepEqual(stop.escolherBase(raiz, {}), { base: m1, ref: 'origin/main' });
  // 3. main trazida por merge na feature: empate de distância vai à integração
  git('checkout', '-q', 'main');
  const m2 = commit('m2');
  git('update-ref', 'refs/remotes/origin/main', m2);
  git('update-ref', 'refs/remotes/origin/integration/x', i1);
  git('checkout', '-q', 'feature');
  git('merge', '-q', '--no-edit', 'main');
  assert.equal(stop.escolherBase(raiz, {})?.ref, 'origin/integration/x');
  // base fixada por variável
  assert.deepEqual(stop.escolherBase(raiz, { LUMINARIS_STOP_BASE: 'origin/main' }), { base: m2, ref: 'origin/main' });
  // 4. sem refs remotas: sem base
  const outro = repo();
  outro.commit('a');
  assert.equal(stop.escolherBase(outro.raiz, {}), null);
  assert.match(stop.decidirStop({}, { raiz: outro.raiz, env: {} }).texto, /gates locais não rodados/);
});

const TS_IGNORE = '/' + '/ @ts-' + 'ignore';

function comBase() {
  const r = repo();
  const m1 = r.commit('m1');
  r.git('update-ref', 'refs/remotes/origin/main', m1);
  r.git('checkout', '-q', '-b', 'feature');
  return { ...r, m1 };
}

const envelope = (raiz: string, extra: Record<string, unknown> = {}) => {
  mkdirSync(join(raiz, '.harness'), { recursive: true });
  writeFileSync(join(raiz, '.gitignore'), '.harness/\n');
  writeFileSync(join(raiz, '.harness', 'entrada.json'), JSON.stringify({
    versao: 1, task_id: 'T-1', role: 'implementador', attempt: 2, spec_id: 'docs/b.md',
    allowed_paths: ['src/**', '.gitignore'], forbidden_paths: [], ...extra,
  }));
};

test('decidirStop: sem diff segue; falha devolve 2; a 2ª seguida grava LOOP_DETECTED válido e sai 0', () => {
  const { raiz } = comBase();
  assert.deepEqual(stop.decidirStop({}, { raiz, env: {} }), { codigo: 0, texto: '' });
  envelope(raiz);
  mkdirSync(join(raiz, 'src'));
  writeFileSync(join(raiz, 'src', 'a.ts'), `${TS_IGNORE}\n`);
  writeFileSync(join(raiz, 'fora.ts'), 'export {};\n');
  const r1 = stop.decidirStop({ stop_hook_active: false }, { raiz, env: {} });
  assert.equal(r1.codigo, 2);
  assert.match(r1.texto, /anti-burla: src\/a\.ts: supressao-de-checagem/);
  assert.match(r1.texto, /escopo: fora\.ts está fora de allowed_paths/);
  const saida = join(raiz, '.harness', 'saida', '2.json');
  assert.equal(existsSync(saida), false);
  const r2 = stop.decidirStop({ stop_hook_active: true }, { raiz, env: {} });
  assert.equal(r2.codigo, 0);
  assert.match(r2.texto, /LOOP_DETECTED/);
  const gravado = OutputEnvelope.parse(JSON.parse(readFileSync(saida, 'utf8')));
  assert.equal(gravado.codigo_declarado, 'LOOP_DETECTED');
  assert.deepEqual(gravado.gates_locais.find((g) => g.nome === 'anti-burla'), { nome: 'anti-burla', exit: 1 });
  // envelope de saída já existente: só o código muda
  writeFileSync(saida, JSON.stringify({ ...gravado, codigo_declarado: 'SUCCESS', resumo: 'da sessão' }));
  stop.decidirStop({ stop_hook_active: true }, { raiz, env: {} });
  const de2 = JSON.parse(readFileSync(saida, 'utf8'));
  assert.equal(de2.codigo_declarado, 'LOOP_DETECTED');
  assert.equal(de2.resumo, 'da sessão');
  // corrigido: com stop_hook_active e sem falha, segue
  rmSync(join(raiz, 'src', 'a.ts'));
  rmSync(join(raiz, 'fora.ts'));
  assert.equal(stop.decidirStop({ stop_hook_active: true }, { raiz, env: {} }).codigo, 0);
});

test('sem envelope: escopo não roda, os outros gates sim, e a 2ª falha não grava nada', () => {
  const { raiz } = comBase();
  writeFileSync(join(raiz, 'a.ts'), `${TS_IGNORE}\n`);
  const r = stop.decidirStop({ stop_hook_active: true }, { raiz, env: {} });
  assert.equal(r.codigo, 0);
  assert.match(r.texto, /sem envelope válido/);
  assert.doesNotMatch(r.texto, /escopo/);
});

test('rodarGates: tsc do pacote tocado, prettier do server e caminho de segredo', () => {
  const { raiz, m1 } = comBase();
  const paths = JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8'));
  for (const p of ['harness', 'server']) {
    mkdirSync(join(raiz, p, 'src'), { recursive: true });
    writeFileSync(join(raiz, p, 'package.json'), '{}');
    writeFileSync(join(raiz, p, 'src', 'a.ts'), 'export {};\n');
  }
  writeFileSync(join(raiz, 'server', '.env.local'), 'x');
  writeFileSync(join(raiz, 'server', '.env.example'), 'x');
  const arquivos = ['harness/src/a.ts', 'server/src/a.ts', 'server/.env.local', 'server/.env.example'];
  let gates = stop.rodarGates({ raiz, base: m1, arquivos, envelope: null, paths });
  const de = (nome: string) => gates.find((g) => g.nome === nome);
  assert.match(de('tsc harness')?.falhas[0] ?? '', /typescript não encontrado/);
  assert.match(de('formatação')?.falhas[0] ?? '', /prettier não encontrado/);
  assert.deepEqual(de('segredos')?.falhas, ['server/.env.local é caminho de segredo (D1) e está no diff']);
  assert.equal(de('tsc my-app'), undefined);
  // binários locais presentes: o resultado deles decide
  const binarios: [string, string, string][] = [['harness', 'typescript', 'bin/tsc'], ['server', 'typescript', 'bin/tsc'], ['server', 'prettier', 'bin/prettier.cjs']];
  for (const [p, mod, bin] of binarios) {
    mkdirSync(join(raiz, p, 'node_modules', mod, 'bin'), { recursive: true });
    writeFileSync(join(raiz, p, 'node_modules', mod, 'package.json'), `{"name":"${mod}"}`);
    writeFileSync(join(raiz, p, 'node_modules', mod, bin), '');
  }
  const chamadas: string[][] = [];
  const rodar: Rodar = (cmd, args, opcoes) => {
    if (cmd === process.execPath) {
      chamadas.push([opcoes?.cwd ?? '', ...args]);
      const falha = (args[0] ?? '').includes('prettier') || opcoes?.cwd?.endsWith('harness');
      return { status: falha ? 1 : 0, stdout: falha ? 'src/a.ts erro' : '', stderr: '' } as SpawnSyncReturns<string>;
    }
    return spawnSync(cmd, args, { encoding: 'utf8', ...opcoes });
  };
  gates = stop.rodarGates({ raiz, base: m1, arquivos, envelope: null, paths, rodar });
  assert.match(de('tsc harness')?.falhas[0] ?? '', /saiu 1:\n {4}src\/a\.ts erro/);
  assert.deepEqual(de('tsc server')?.falhas, []);
  assert.match(de('formatação')?.falhas[0] ?? '', /prettier --list-different em server\/ saiu 1/);
  const prettier = chamadas.find((c) => (c[1] ?? '').includes('prettier'));
  assert.deepEqual(prettier?.slice(2), ['--list-different', '--ignore-unknown', '--end-of-line', 'auto', 'src/a.ts']);
});

// O prettier e a configuração de verdade do server: o repo de teste só tem um binário vazio, e o spawn troca por este.
const PRETTIER = createRequire(new URL('../../server/package.json', import.meta.url)).resolve('prettier/bin/prettier.cjs');
const comPrettier: Rodar = (cmd, args, opcoes) => {
  const reais = cmd === process.execPath && (args[0] ?? '').endsWith('prettier.cjs') ? [PRETTIER, ...args.slice(1)] : args;
  return spawnSync(cmd, reais, { encoding: 'utf8', ...opcoes });
};

const BOM_FORMATO = "export const a = 'x';\n";
const FEIO = 'export const a = "x"\n';
const crlf = (texto: string) => texto.replace(/\n/g, '\r\n');

/**
 * Repo com `naBase` commitado em `server/src/` e `core.autocrlf=true`; `depois` reescreve a árvore (`renomear` antes,
 * com `git mv`). Devolve as falhas do gate de formatação sobre os arquivos tocados.
 */
function formatacao(naBase: Record<string, string>, depois: Record<string, string>, renomear: [string, string][] = [], rodar: Rodar = comPrettier) {
  const { raiz, git, commit } = comBase();
  git('config', 'core.autocrlf', 'true');
  const bin = join(raiz, 'server', 'node_modules', 'prettier', 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'prettier.cjs'), '');
  writeFileSync(join(raiz, '.gitignore'), 'node_modules/\n');
  writeFileSync(join(raiz, 'server', '.prettierrc.json'), readFileSync(new URL('../../server/.prettierrc.json', import.meta.url)));
  mkdirSync(join(raiz, 'server', 'src'), { recursive: true });
  const escrever = (arquivos: Record<string, string>) => {
    for (const [nome, texto] of Object.entries(arquivos)) writeFileSync(join(raiz, 'server', 'src', nome), texto);
  };
  escrever(naBase);
  const base = commit('base-server');
  for (const [de, para] of renomear) git('mv', `server/src/${de}`, `server/src/${para}`);
  escrever(depois);
  const paths = JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8'));
  // como o `git diff --no-renames` do hook: o nome antigo e o novo
  const arquivos = [...renomear.flat(), ...Object.keys(depois)].map((nome) => `server/src/${nome}`);
  const gate = stop.rodarGates({ raiz, base, arquivos, envelope: null, paths, rodar }).find((g) => g.nome === 'formatação');
  assert.ok(gate, 'o gate de formatação não rodou');
  return gate.falhas;
}

test('formatação: fim de linha do Windows (CRLF) não reprova arquivo bem formatado (8695)', () => {
  assert.deepEqual(formatacao({ 'a.ts': BOM_FORMATO }, { 'a.ts': crlf(BOM_FORMATO.repeat(2)), 'novo.ts': crlf(BOM_FORMATO) }), []);
  // fim de linha misturado por uma edição: o git grava LF do mesmo jeito
  assert.deepEqual(formatacao({ 'a.ts': BOM_FORMATO }, { 'a.ts': `${crlf(BOM_FORMATO)}${BOM_FORMATO}` }), []);
});

test('formatação com ratchet: legado que já reprovava na base não precisa ser reformatado, nem renomeado (8695)', () => {
  assert.deepEqual(formatacao({ 'legado.ts': FEIO }, { 'legado.ts': crlf(FEIO.repeat(2)) }), []);
  assert.deepEqual(formatacao({ 'legado.ts': FEIO }, {}, [['legado.ts', 'movido.ts']]), []);
});

test('formatação com ratchet: arquivo novo mal formatado e arquivo que deixou de passar barram (8695)', () => {
  const falhas = formatacao(
    { 'bom.ts': BOM_FORMATO, 'legado.ts': FEIO },
    { 'bom.ts': crlf(FEIO), 'legado.ts': crlf(FEIO.repeat(2)), 'novo.ts': FEIO },
  );
  assert.equal(falhas.length, 2, falhas.join('\n'));
  assert.match(falhas[0] ?? '', /^server\/src\/bom\.ts: passava no prettier na base e deixou de passar/);
  assert.match(falhas[1] ?? '', /^server\/src\/novo\.ts: arquivo novo fora do prettier/);
});

test('formatação: erro de sintaxe barra mesmo em arquivo legado', () => {
  assert.match(formatacao({ 'legado.ts': FEIO }, { 'legado.ts': 'export const a = (\n' })[0] ?? '', /saiu 2/);
});

test('formatação: prettier que não rodou barra com o texto dele, na base ou no texto atual (8695, A1)', () => {
  const semBuffer = { status: null, stdout: '', stderr: '', error: new Error('spawnSync ENOBUFS') };
  const saiu2 = { status: 2, stdout: '', stderr: '[error] configuração quebrada' };
  // 1ª chamada com --stdin-filepath = texto da base; 2ª = texto atual
  for (const [chamada, resultado, texto] of [
    [1, semBuffer, /ENOBUFS/], [2, semBuffer, /ENOBUFS/], [1, saiu2, /configuração quebrada/], [2, saiu2, /configuração quebrada/],
  ] as const) {
    let stdin = 0;
    const rodar: Rodar = (cmd, args, opcoes) => (args.includes('--stdin-filepath') && ++stdin === chamada
      ? (resultado as unknown as SpawnSyncReturns<string>)
      : comPrettier(cmd, args, opcoes));
    const falhas = formatacao({ 'bom.ts': BOM_FORMATO }, { 'bom.ts': FEIO }, [], rodar);
    assert.equal(falhas.length, 1, `chamada ${chamada}: ${falhas.join(' | ')}`);
    assert.match(falhas[0] ?? '', texto);
    assert.doesNotMatch(falhas[0] ?? '', /deixou de passar|arquivo novo/);
  }
});

test('como processo: lê o evento do stdin, sai 2 e depois 0 com stop_hook_active', () => {
  const { raiz } = comBase();
  writeFileSync(join(raiz, 'a.ts'), `${TS_IGNORE}\n`);
  const hook = fileURLToPath(new URL('../hooks/stop.mjs', import.meta.url));
  const rodar = (evento: object) => spawnSync(process.execPath, [hook], {
    input: JSON.stringify(evento), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: raiz, LUMINARIS_STOP_BASE: '' },
  });
  const r1 = rodar({ hook_event_name: 'Stop', cwd: raiz, stop_hook_active: false });
  assert.equal(r1.status, 2, r1.stderr);
  assert.match(r1.stderr, /supressao-de-checagem/);
  const r2 = rodar({ hook_event_name: 'SubagentStop', cwd: raiz, stop_hook_active: true });
  assert.equal(r2.status, 0, r2.stderr);
});
