import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { conteudo, resolverConflitos, tamanhoMarcador, unir } from './consolidar-docs.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'consolidar-docs.mjs');

test('1 união: lista plana → mantém os dois lados sem repetir item igual', () => {
  const t = ['a', '<<<<<<< acumulado', '- x', '- comum', '||||||| base', '=======', '- comum', '- y', '>>>>>>> pr', '', 'z'].join('\n');
  const r = resolverConflitos(t);
  assert.equal(r.texto, ['a', '- x', '- comum', '- y', '', 'z'].join('\n'));
  assert.deepEqual(r.auto, [{ tipo: 'uniao' }]);
  assert.equal(r.pendentes, 0);
});

test('2 VERSAO: os dois lados subiram → max + 1', () => {
  const t = ['<<<<<<< acumulado', 'export const VERSAO = 7;', '||||||| base', 'export const VERSAO = 6;', '=======', 'export const VERSAO = 9;', '>>>>>>> pr'].join('\n');
  const r = resolverConflitos(t);
  assert.equal(r.texto, 'export const VERSAO = 10;');
  assert.deepEqual(r.auto, [{ tipo: 'versao' }]);
});

test('3 semântico: os dois reescreveram a mesma linha → pendente com marcadores', () => {
  const t = ['<<<<<<< acumulado', 'regra A', '||||||| base', 'regra', '=======', 'regra B', '>>>>>>> pr'].join('\n');
  const r = resolverConflitos(t);
  assert.equal(r.texto, t);
  assert.equal(r.pendentes, 1);
  assert.deepEqual(r.auto, []);
});

test('1b união: linha vazia, separador e cerca repetidos não somem', () => {
  const a = ['## A', '', '| x | y |', '|---|---|', '| 1 | 2 |', ''];
  const b = ['## B', '', '| w | z |', '|---|---|', '| 3 | 4 |', ''];
  assert.deepEqual(unir(a, b), [...a, ...b]);
  const c = ['## C', '```bash', 'um', '```'];
  const d = ['## D', '```bash', 'dois', '```'];
  assert.deepEqual(unir(c, d), [...c, ...d]);
});

test('1c união: mesma linha de texto sob títulos diferentes → pendente, nada se perde', () => {
  const t = ['<<<<<<< acumulado', '## A', '- Resultado: PASS', '||||||| base', '=======', '## B', '- Resultado: PASS', '>>>>>>> pr'].join('\n');
  const r = resolverConflitos(t);
  assert.equal(r.texto, t);
  assert.equal(r.pendentes, 1);
  assert.deepEqual(r.auto, []);
});

test('1d união: blocos idênticos entram uma vez; repetição dentro de um lado fica', () => {
  const a = ['## A', '', '- x', '', '- x'];
  assert.deepEqual(unir(a, [...a]), a);
  assert.deepEqual(unir(['- k'], ['- y', '- k', '- y']), ['- k', '- y', '- y']);
});

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'consolidar-teste-'));
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 't@t'); g('config', 'user.name', 't'); g('config', 'core.autocrlf', 'false');
  const w = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  return { dir, g, w };
}

test('4 integração: 2 ramos (append no mesmo bloco + VERSAO) → LIMPO, sem tocar refs/HEAD', () => {
  const { dir, g, w } = repo();
  w('docs/log.md', '# Log\n\n- inicial\n');
  w('v.mjs', 'export const VERSAO = 3;\n');
  g('add', '.'); g('commit', '-qm', 'base');
  g('checkout', '-qb', 'a'); w('docs/log.md', '# Log\n\n- inicial\n- item A\n'); w('v.mjs', 'export const VERSAO = 4;\n'); g('commit', '-qam', 'a');
  g('checkout', '-q', 'main');
  g('checkout', '-qb', 'b'); w('docs/log.md', '# Log\n\n- inicial\n- item B\n'); w('v.mjs', 'export const VERSAO = 4;\n'); g('commit', '-qam', 'b');
  g('checkout', '-q', 'main');
  const antes = [g('rev-parse', 'HEAD'), g('for-each-ref'), g('status', '--porcelain')];
  const out = path.join(os.tmpdir(), `consolidar-out-${process.pid}-4`);
  const r = spawnSync('node', [SCRIPT, '--refs', 'a,b', '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(fs.readFileSync(path.join(out, 'docs/log.md'), 'utf8'), '# Log\n\n- inicial\n- item A\n- item B\n');
  assert.equal(fs.readFileSync(path.join(out, 'v.mjs'), 'utf8'), 'export const VERSAO = 5;\n');
  assert.match(fs.readFileSync(path.join(out, 'RELATORIO.md'), 'utf8'), /Estado: LIMPO/);
  assert.deepEqual([g('rev-parse', 'HEAD'), g('for-each-ref'), g('status', '--porcelain')], antes);
  fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
});

test('5 integração: conflito semântico → PENDENTE, exit 1, marcadores no arquivo', () => {
  const { dir, g, w } = repo();
  w('regra.md', 'cabeçalho\nprazo: 48h\nrodapé\n');
  g('add', '.'); g('commit', '-qm', 'base');
  g('checkout', '-qb', 'a'); w('regra.md', 'cabeçalho\nprazo: 24h\nrodapé\n'); g('commit', '-qam', 'a');
  g('checkout', '-q', 'main');
  g('checkout', '-qb', 'b'); w('regra.md', 'cabeçalho\nprazo: 72h\nrodapé\n'); g('commit', '-qam', 'b');
  g('checkout', '-q', 'main');
  const out = path.join(os.tmpdir(), `consolidar-out-${process.pid}-5`);
  const r = spawnSync('node', [SCRIPT, '--refs', 'a,b', '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(fs.readFileSync(path.join(out, 'regra.md'), 'utf8'), /<<<<<<< acumulado[\s\S]*prazo: 24h[\s\S]*prazo: 72h/);
  const rel = fs.readFileSync(path.join(out, 'RELATORIO.md'), 'utf8');
  assert.match(rel, /Estado: PENDENTE/);
  assert.match(rel, /\| b \| `regra.md` \| 0 \| 0 \| 1 \|/);
  fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
});

test('6 arquivo com pendente não recebe os PRs seguintes por cima dos marcadores', () => {
  const { dir, g, w } = repo();
  w('regra.md', 'cabeçalho\nprazo: 48h\nrodapé\n');
  g('add', '.'); g('commit', '-qm', 'base');
  for (const [r, v] of [['a', '24h'], ['b', '72h'], ['c', '96h']]) {
    g('checkout', '-qb', r); w('regra.md', `cabeçalho\nprazo: ${v}\nrodapé\n`); g('commit', '-qam', r); g('checkout', '-q', 'main');
  }
  const out = path.join(os.tmpdir(), `consolidar-out-${process.pid}-6`);
  const r = spawnSync('node', [SCRIPT, '--refs', 'a,b,c', '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const txt = fs.readFileSync(path.join(out, 'regra.md'), 'utf8');
  assert.equal((txt.match(/<<<<<<< /g) || []).length, 1);
  assert.match(fs.readFileSync(path.join(out, 'RELATORIO.md'), 'utf8'), /\| c \| `regra.md` \| 0 \| 0 \| 0 \| não juntado: pendente anterior em b \|/);
  fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
});

// ---- achados da revisão independente ----
const conflito = (ours, theirs, { antes = [], depois = [], base = [] } = {}) =>
  [...antes, '<<<<<<< acumulado', ...ours, '||||||| base', ...base, '=======', ...theirs, '>>>>>>> pr', ...depois].join('\n');
const ficaPendente = (t, opts) => {
  const r = resolverConflitos(t, opts);
  assert.equal(r.texto, t);
  assert.equal(r.pendentes, 1);
  assert.deepEqual(r.auto, []);
};
// cria base e ramos (`antes`/`a`/`b`: { arquivo: texto ou Buffer; null apaga }), roda o script e devolve saída e relatório
function rodar(t, antes, a, b, extra = [], sobra = {}) {
  const { dir, g, w } = repo();
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'consolidar-out-'));
  Object.entries(sobra).forEach(([f, s]) => fs.writeFileSync(path.join(out, f), s));
  t.after(() => [dir, out].forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const gravar = (arqs) => Object.entries(arqs).forEach(([f, s]) => (s === null ? g('rm', '-q', '--', f) : w(f, s)));
  w('leia.txt', 'x\n'); gravar(antes); g('add', '-A'); g('commit', '-qm', 'base');
  for (const [nome, arqs] of [['a', a], ['b', b]]) {
    g('checkout', '-qb', nome, 'main'); gravar(arqs); g('add', '-A'); g('commit', '-qm', nome);
  }
  g('checkout', '-q', 'main');
  const r = spawnSync('node', [SCRIPT, '--refs', 'a,b', '--base', 'main', '--out', out, ...extra], { cwd: dir, encoding: 'utf8' });
  return { status: r.status, rel: r.stdout, erro: r.stderr, lista: () => fs.readdirSync(out).sort(), ler: (f) => fs.readFileSync(path.join(out, f), 'utf8'), existe: (f) => fs.existsSync(path.join(out, f)) };
}

test('7 A1: junção que mudaria uma linha de seção ou de item pai fica pendente', () => {
  ficaPendente(conflito(['', '## A', '- a1'], ['- y do X'], { antes: ['## X', '- x1'] }));
  ficaPendente(conflito(['', 'Nota de A.'], ['| 2 | b |'], { antes: ['| id | v |', '|---|---|', '| 1 | a |'] }));
  ficaPendente(conflito(['- P1', '  - s1'], ['  - filho de P0'], { antes: ['- P0', '  - s0'] }));
  ficaPendente(conflito(['### A', ''], ['### B', ''], { antes: ['## X', ''], depois: ['paragrafo do X'] }));
  ficaPendente(conflito(['- a'], ['- b'], { depois: ['  continuacao do ultimo item'] }));
  ficaPendente(conflito(['- a'], ['- b'], { depois: ['', '  segundo paragrafo do ultimo item'] }));
  ficaPendente(conflito(['- a'], ['- b'], { depois: ['texto colado no ultimo item'] }));
  ficaPendente(conflito(['| 1 | a |'], ['| 1 | b |'], { antes: ['| id | v |', '|---|---|'] }));
});

// Linha vazia depois do conflito: a única coisa que pode recusar é a leitura do que vem antes.
const listaDepoisDe = (antes) => conflito(['- a'], ['- b'], { antes, depois: ['', 'fim'] });
test('8 A1: dentro de cerca, comentário ou frontmatter não há união', () => {
  ficaPendente(conflito(['```', 'fora'], ['dois'], { antes: ['```sh', 'um'] }));
  for (const antes of [
    ['```diff'], ['~~~'], ['<!--'], ['---', 'tags:'], ['\uFEFF---', 'tags:'], ['<pre>'],
    ['```x``` e depois ```y```', '', '```'], // a 1ª linha é código no texto, não abre cerca
    ['```yaml', '- ```'], ['```', '    ```'], // não fecham a cerca
    ['> ```', 'fora', '```'], ['- x', '  ```', 'fora', '```'], // a cerca acaba com a citação ou com o item
    ['use `<!--` assim', '```', '-->'], ['texto <!-- abre no meio'], ['<!-- x', '--> y <!-- z'],
  ]) ficaPendente(listaDepoisDe(antes));
  for (const antes of [['```', 'x', '  ```'], ['<!--', '```', '-->'], ['<!-- x -->'], ['---', 'a: 1', '---'], ['```x``` e depois ```y```']]) {
    assert.equal(resolverConflitos(listaDepoisDe(antes)).texto, [...antes, '- a', '- b', '', 'fim'].join('\n'));
  }
  // lido com os marcadores, o 1º conflito fecha a cerca; escolhido só um lado, não: a lista depois dele não se junta
  const dois = `${conflito(['```', 'p'], ['q', '```'], { depois: [''] })}\n${listaDepoisDe([])}`;
  const r = resolverConflitos(dois);
  assert.deepEqual([r.texto, r.pendentes, r.auto], [dois, 2, []]);
});

test('9 A2: marcador que faz parte do conteúdo não é lido como marcador', (t) => {
  assert.equal(tamanhoMarcador('texto'), 7);
  assert.equal(tamanhoMarcador('Titulo\n=======\n', '<<<<<<<<< x'), 10);
  const exemplo = '# D\n\n```\n<<<<<<< HEAD\num\n=======\ndois\n>>>>>>> outro\n```\n\nfim\n';
  const r = rodar(t, { 'd.md': exemplo }, { 'd.md': `${exemplo}- a\n` }, { 'd.md': `${exemplo}- b\n` });
  assert.equal(r.status, 0, r.rel);
  assert.equal(r.ler('d.md'), `${exemplo}- a\n- b\n`);
  const s = rodar(t, { 'd.md': 'fim\n' }, { 'd.md': 'fim\n\nSecao A\n=======\ntexto a\n' }, { 'd.md': 'fim\n\nSecao B\n=======\ntexto b\n' });
  assert.equal(s.status, 1, s.rel);
  assert.match(s.ler('d.md'), /Secao A\n=======\ntexto a[\s\S]*Secao B\n=======\ntexto b/);
});

test('10 A3: arquivo com acento no nome entra na consolidação', (t) => {
  const r = rodar(t, { 'docs/ação.md': 'base\n' }, { 'docs/ação.md': 'lado A\n' }, { 'docs/ação.md': 'lado B\n' });
  assert.equal(r.status, 1, r.rel);
  assert.match(r.rel, /\| b \| `docs\/ação.md` \| 0 \| 0 \| 1 \|/);
  assert.match(r.ler('docs/ação.md'), /lado A[\s\S]*lado B/);
});

test('11 A4: comentário diferente na linha VERSAO não é descartado', () => {
  ficaPendente(conflito(['const VERSAO = 7; // motivo A'], ['const VERSAO = 7; // motivo B'], { base: ['const VERSAO = 6;'] }));
});

test('12 A5: frontmatter concorrente e arquivo criado nos dois lados ficam pendentes', (t) => {
  ficaPendente(conflito(['status: aceito'], ['status: rejeitado'], { antes: ['---', 'titulo: x'], depois: ['---', '', 'corpo'] }));
  const r = rodar(t, {}, { 'D-1.md': '# A\n- a\n' }, { 'D-1.md': '# B\n- b\n' });
  assert.equal(r.status, 1, r.rel);
  assert.match(r.rel, /\| b \| `D-1.md` \| 0 \| 0 \| 1 \| criado nos dois lados com texto diferente \|/);
});

test('13 união só em .md: código com linhas que parecem lista fica pendente', (t) => {
  const r = rodar(t, { 'c.yml': 'k:\n' }, { 'c.yml': 'k:\n- a\n' }, { 'c.yml': 'k:\n- b\n' });
  assert.equal(r.status, 1, r.rel);
  assert.match(r.rel, /\| b \| `c.yml` \| 0 \| 0 \| 1 \|/);
});

test('14 A6: exclusão, binário e texto fora de UTF-8 ficam sem marcador e com nota', (t) => {
  const latin1 = (s) => Buffer.from(s, 'latin1');
  const r = rodar(t,
    { 'some.md': 'x\n', 'muda.md': 'x\n', 'troca.txt': latin1('pá\n'), 'b.bin': Buffer.from([0, 1]), 'l.txt': latin1('é\n') },
    { 'some.md': null, 'muda.md': 'x\ny\n', 'troca.txt': null, 'novo.png': Buffer.from([137, 0]), 'novo.txt': latin1('é\n'), 'b.bin': Buffer.from([0, 2]), 'l.txt': latin1('é a\n') },
    { 'some.md': 'x\nz\n', 'muda.md': null, 'troca.txt': latin1('pã\n') });
  assert.equal(r.status, 1, r.rel);
  for (const f of ['some.md', 'muda.md']) assert.ok(r.rel.includes(`| b | \`${f}\` | 0 | 0 | 1 | apagado de um lado e mudado no outro (sem marcador) |`), r.rel);
  for (const f of ['b.bin', 'l.txt', 'novo.png', 'novo.txt', 'troca.txt']) {
    assert.ok(r.rel.includes(`| a | \`${f}\` | 0 | 0 | 1 | binário, link ou fora de UTF-8 (sem marcador) |`), r.rel);
    assert.equal(r.existe(f), false);
  }
  assert.equal(r.ler('muda.md'), 'x\ny\n');
});

test('15 M1: cada linha de um lado tira no máximo uma igual do outro', () => {
  assert.deepEqual(unir(['- z', '- k'], ['- k', '- y', '- k']), ['- z', '- k', '- y', '- k']);
});

test('16 M2: VERSAO dentro de conflito pendente não recebe +1', (t) => {
  const v = (n, a) => `export const VERSAO = ${n};\nconst a = ${a};\n`;
  const r = rodar(t, { 'v.mjs': v(6, 1) }, { 'v.mjs': v(7, 2) }, { 'v.mjs': v(9, 3) });
  assert.equal(r.status, 1, r.rel);
  assert.deepEqual(r.ler('v.mjs').match(/VERSAO = \d+/g), ['VERSAO = 7', 'VERSAO = 6', 'VERSAO = 9']);
});

test('17 M3: conflito malformado fica pendente e intacto', () => {
  ficaPendente(['<<<<<<< acumulado', '- a', '=======', '- b', '>>>>>>> pr'].join('\n'));
  ficaPendente(['<<<<<<< acumulado', '- a', '||||||| base', '=======', '- b'].join('\n'));
  ficaPendente(conflito(['## A', '<<<<<<< outro', 'x'], ['## B', 'y']));
});

test('18 M4: VERSAO em arquivo CRLF também recebe max + 1', (t) => {
  const v = (n) => `x\r\nexport const VERSAO = ${n}; // nota\r\ny\r\n`;
  const igual = rodar(t, { 'v.mjs': v(6) }, { 'v.mjs': v(7) }, { 'v.mjs': v(7) });
  assert.equal(igual.status, 0, igual.rel);
  assert.equal(igual.ler('v.mjs'), v(8));
  const difere = rodar(t, { 'v.mjs': v(6) }, { 'v.mjs': v(7) }, { 'v.mjs': v(9) });
  assert.equal(difere.ler('v.mjs'), v(10));
});

test('19 só junta acréscimo puro e seção que não muda a hierarquia', () => {
  ficaPendente(conflito(['- a'], ['- b'], { base: ['- velho'] }));
  ficaPendente(conflito(['## A', '```', 'x'], ['## B', 'y']));
  ficaPendente(conflito(['### A', 'x'], ['### B', 'y', '## C']));
  for (const risco of ['===', '---']) ficaPendente(conflito(['### A', 'x'], ['### B', 'Titulo', risco]));
  ficaPendente(conflito(['## H', 'x'], ['## H ', 'y']));
  ficaPendente(conflito(['## H ', 'x'], ['## H', 'y']));
  ficaPendente(conflito(['- [ ] migrar'], ['- [x] migrar']));
});

test('20 rename só de caixa: o arquivo novo fica na saída e o antigo aparece como apagado', (t) => {
  const r = rodar(t, { 'Leiame.md': 'x\n' }, { 'Leiame.md': null, 'LEIAME.md': 'x\n' }, { 'z.md': 'z\n' });
  assert.equal(r.status, 0, r.rel + r.erro);
  assert.deepEqual(r.lista(), ['LEIAME.md', 'RELATORIO.md', 'z.md']);
  assert.match(r.rel, /\| a \| `Leiame.md` \| 0 \| 0 \| 0 \| apagado \|/);
  const v = rodar(t, { 'LEIAME.md': 'x\n' }, { 'LEIAME.md': null, 'Leiame.md': 'x\n' }, { 'z.md': 'z\n' });
  assert.equal(v.status, 0, v.rel + v.erro);
  assert.deepEqual(v.lista(), ['Leiame.md', 'RELATORIO.md', 'z.md']);
  const c = rodar(t, { 'Leiame.md': 'x\n' }, { 'Leiame.md': 'y\n' }, { 'Leiame.md': null, 'LEIAME.md': 'x\n' });
  assert.equal(c.status, 1, c.rel + c.erro);
  assert.match(c.rel, /\| b \| `LEIAME.md` \| 0 \| 0 \| 1 \| nome incompatível com `Leiame.md` \(sem marcador\) \|/);
  assert.equal(c.ler('Leiame.md'), 'y\n');
});

test('21 rename com mudança no outro lado e exclusão dos dois lados', (t) => {
  const corpo = 'um\ndois\ntres\nquatro\ncinco\n';
  const r = rodar(t, { 'velho.md': corpo }, { 'velho.md': null, 'novo.md': corpo }, { 'velho.md': `${corpo}seis\n` });
  assert.equal(r.status, 1, r.rel);
  assert.match(r.rel, /\| a \| `velho.md` \| 0 \| 0 \| 0 \| apagado \|/);
  assert.match(r.rel, /\| b \| `velho.md` \| 0 \| 0 \| 1 \| apagado de um lado e mudado no outro/);
  const d = rodar(t, { 'x.md': 'x\n' }, { 'x.md': null }, { 'x.md': null });
  assert.equal(d.status, 0, d.rel);
  assert.equal(d.existe('x.md'), false);
});

test('22 arquivo de um lado e pasta do outro fica pendente e o relatório sai', (t) => {
  const r = rodar(t, { 'x/y.md': 'y\n' }, { 'x/y.md': null, x: 'arquivo\n' }, { 'x/z.md': 'z\n' });
  assert.equal(r.status, 1, r.rel + r.erro);
  assert.match(r.rel, /\| b \| `x\/z.md` \| 0 \| 0 \| 1 \| nome incompatível com `x`/);
});

test('23 entrada errada para com exit 2; RELATORIO.md de um PR não é sobrescrito', (t) => {
  const r = rodar(t, {}, { 'a.md': 'a\n' }, { 'b.md': 'b\n' }, ['--files', 'a.md,naoexiste.md']);
  assert.equal(r.status, 2, r.rel);
  assert.match(r.erro, /naoexiste\.md/);
  const s = rodar(t, {}, { 'a.md': 'a\n' }, { 'b.md': 'b\n' }, [], { 'velho.md': 'sobra' });
  assert.equal(s.status, 2, s.rel);
  assert.deepEqual(s.lista(), ['velho.md']);
  const x = rodar(t, {}, { 'a.md': 'a\n' }, { 'b.md': 'b\n' }, ['--prs', '1']); // o repositório do teste não tem origin
  assert.equal(x.status, 2, x.rel);
  assert.match(x.erro, /pull\/1\/head/);
  const c = rodar(t, {}, { 'RELATORIO.md': 'do PR\n' }, { 'b.md': 'b\n' });
  assert.equal(c.ler('RELATORIO.md'), 'do PR\n');
  assert.match(c.ler('RELATORIO-CONSOLIDACAO.md'), /sobre main \([0-9a-f]+ de /);
});

test('24 --prs apaga as refs temporárias e sem --out grava fora do repositório', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'consolidar-prs-'));
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 't@t');
  g('config', 'user.name', 't');
  fs.writeFileSync(path.join(dir, 'a.md'), '- um\n');
  g('add', 'a.md');
  g('commit', '-qm', 'base');
  fs.writeFileSync(path.join(dir, 'a.md'), '- um\n- dois\n');
  g('commit', '-qam', 'pr');
  g('update-ref', 'refs/pull/7/head', 'HEAD');
  g('remote', 'add', 'origin', dir);
  const r = spawnSync('node', [SCRIPT, '--prs', '7', '--base', 'main~1'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(g('for-each-ref', 'refs/consolidar'), '');
  const out = r.stdout.match(/Saída em (.+)/)[1].trim();
  assert.ok(!out.startsWith(dir));
  assert.equal(fs.readFileSync(path.join(out, 'a.md'), 'utf8').replace(/\r/g, ''), '- um\n- dois\n');
  fs.rmSync(out, { recursive: true, force: true });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('25 erro do git ao ler o conteúdo não vira "apagado"', () => {
  assert.throws(() => conteudo(os.tmpdir(), 'ref-que-nao-existe', 'x.md'), /ref-que-nao-existe/);
});

test('26 nome com \\ ou : para com exit 2 e nada é gravado', (t) => {
  const { dir, g, w } = repo();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  w('a.md', 'a\n'); g('add', '-A'); g('commit', '-qm', 'base');
  // o Windows não cria esses nomes em disco: a árvore é montada direto no git
  const git = (args, input) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', input }).trim();
  const blob = git(['hash-object', '-w', '--stdin'], 'do PR\n');
  ['docs\\x.md', 'nota: x.md'].forEach((arquivo, i) => {
    const tree = git(['mktree', '-z'], `${git(['ls-tree', '-z', 'main'])}100644 blob ${blob}\t${arquivo}\0`);
    g('update-ref', `refs/heads/r${i}`, g('commit-tree', tree, '-p', 'main', '-m', 'pr'));
    const out = path.join(dir, `out${i}`);
    const r = spawnSync('node', [SCRIPT, '--refs', `r${i}`, '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.ok(r.stderr.includes(arquivo), r.stderr);
    assert.equal(fs.existsSync(out), false);
  });
});

test('27 título recuado conta como título: seção não vai para baixo dele', () => {
  for (const recuo of [' ', '  ', '   ']) {
    ficaPendente(conflito(['## A', 'x', `${recuo}# Grande`], ['## B', 'y']));
    ficaPendente(conflito(['## A', 'x'], ['## B', 'y', `${recuo}# Grande`]));
  }
  // recuado depois do conflito pode ser parte do item de lista acima: continua pendente
  ficaPendente(conflito(['## A', '- a'], ['## B', '- b'], { depois: ['', '  ## C'] }));
  // 4 espaços é bloco de código, e subtítulo recuado não muda a hierarquia: junta
  for (const l of ['    # comando', '  ### sub']) assert.deepEqual(unir(['## A', '', l], ['## B', 'y']), ['## A', '', l, '## B', 'y']);
});

test('28 a mesma ponta passada duas vezes conta uma vez só', (t) => {
  const v = (n) => `export const VERSAO = ${n};\n`;
  for (const refs of ['a,a', 'a,apelido', 'a,b,a']) {
    const { dir, g, w } = repo();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    w('v.mjs', v(6)); g('add', '-A'); g('commit', '-qm', 'base');
    g('checkout', '-qb', 'a'); w('v.mjs', v(7)); g('commit', '-qam', 'a'); g('branch', 'apelido');
    g('checkout', '-qb', 'b', 'main'); w('b.md', 'b\n'); g('add', '-A'); g('commit', '-qm', 'b');
    const out = path.join(dir, 'out');
    const r = spawnSync('node', [SCRIPT, '--refs', refs, '--base', 'main', '--out', out], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(fs.readFileSync(path.join(out, 'v.mjs'), 'utf8'), v(7), refs);
    assert.match(r.stdout, /mesma ponta de a: não juntado de novo/);
  }
});

test('29 arquivo novo cujo nome só muda a caixa de um da base fica pendente', (t) => {
  const { dir, g, w } = repo();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  w('docs/Leiame.md', 'x\n'); g('add', '-A'); g('commit', '-qm', 'base');
  // o Windows não guarda os dois nomes em disco: o índice do git guarda
  const novo = (ramo, arquivo, pai) => {
    g('checkout', '-q', '--detach', pai);
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, encoding: 'utf8', input: 'novo\n' }).trim();
    g('-c', 'core.ignorecase=false', 'update-index', '--add', '--cacheinfo', `100644,${blob},${arquivo}`);
    g('update-ref', `refs/heads/${ramo}`, g('commit-tree', g('write-tree'), '-p', pai, '-m', ramo));
    g('reset', '-q', '--hard', pai);
  };
  const roda = (ref, base) => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'consolidar-out-'));
    t.after(() => fs.rmSync(out, { recursive: true, force: true }));
    return spawnSync('node', [SCRIPT, '--refs', ref, '--base', base, '--out', out], { cwd: dir, encoding: 'utf8' });
  };
  novo('a', 'docs/LEIAME.md', 'main');
  assert.equal(g('ls-tree', '-r', '--name-only', 'a'), 'docs/LEIAME.md\ndocs/Leiame.md');
  const r = roda('a', 'main');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /\| a \| `docs\/LEIAME.md` \| 0 \| 0 \| 1 \| nome incompatível com `docs\/Leiame.md` \(sem marcador\) \|/);
  // se a base já tem os dois nomes, o PR não criou o problema
  novo('b', 'docs/outro.md', 'a');
  assert.equal(roda('b', 'a').status, 0);
});
