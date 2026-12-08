import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

interface Par { arquivo: string; antes: string | null; depois: string | null }
const gate = (await import(new URL('../gates/anti-burla.mjs', import.meta.url).href)) as {
  avaliarAntiBurla(pares: Par[]): string[];
};

// As formas proibidas são montadas por concatenação: escritas inteiras, este arquivo seria achado do próprio gate.
const SKIP = (q: string) => `describe` + `.skip(${q})`;
const ONLY = (q: string) => `it` + `.only(${q})`;
const XIT = 'x' + "it('a', () => {})";
const FIT = 'f' + "it('a', () => {})";
const TS_IGNORE = '/' + '/ @ts-' + 'ignore';
const TS_NOCHECK = '/' + '/ @ts-' + 'nocheck';
const ESLINT = '/' + '* eslint-' + 'disable no-console */';
const ESLINT_LINHA = '/' + '/ eslint-' + 'disable-next-line';

const um = (arquivo: string, antes: string | null, depois: string | null) => gate.avaliarAntiBurla([{ arquivo, antes, depois }]);

test('teste desligado ou focado novo é achado; o que já estava na base não', () => {
  for (const novo of [SKIP("'a', () => {}"), ONLY("'a', () => {}"), XIT, FIT, `test` + `.only.each([1])('x', () => {})`,
    `it` + ' . ' + 'skip (`x`)']) {
    assert.equal(um('server/src/a.test.ts', '', novo).length, 1, novo);
  }
  assert.deepEqual(um('server/src/a.test.ts', ONLY("'a', f"), ONLY("'a', f")), []);
  // menção em texto não é chamada
  assert.deepEqual(um('server/src/a.ts', '', "const m = 'use it.only com cuidado';"), []);
});

test('supressão nova é achado em código; em Markdown não', () => {
  for (const novo of [TS_IGNORE, TS_NOCHECK, ESLINT, ESLINT_LINHA]) {
    assert.equal(um('my-app/a.tsx', 'x', `x\n${novo}\n`).length, 1, novo);
  }
  assert.deepEqual(um('docs/a.md', '', TS_IGNORE), []);
  assert.deepEqual(um('my-app/a.tsx', TS_IGNORE, `${TS_IGNORE}\n`), []);
  // a contagem é por arquivo: remover num e pôr noutro ainda é achado
  assert.equal(gate.avaliarAntiBurla([{ arquivo: 'a.ts', antes: TS_IGNORE, depois: '' }, { arquivo: 'b.ts', antes: '', depois: TS_IGNORE }]).length, 1);
});

test('o ratchet do E2: crescer reprova mesmo partindo de zero e de arquivo novo', () => {
  assert.equal(um('harness/novo.ts', null, TS_IGNORE).length, 1);
  assert.equal(um('harness/novo.ts', TS_IGNORE, `${TS_IGNORE}\n${TS_IGNORE}`).length, 1);
  assert.deepEqual(um('harness/novo.ts', `${TS_IGNORE}\n${TS_IGNORE}`, TS_IGNORE), []);
  assert.deepEqual(um('harness/apagado.ts', TS_IGNORE, null), []);
});

test('asserção removida sem teste removido é achado só em arquivo de teste', () => {
  const antes = "it('a', () => { expect(1).toBe(1); expect(2).toBe(2); });";
  const depois = "it('a', () => { expect(1).toBe(1); });";
  assert.equal(um('server/src/a.test.ts', antes, depois).length, 1);
  assert.equal(um('harness/__tests__/a.ts', 'test("a", () => { assert.equal(1, 1); assert.ok(1); });', 'test("a", () => { assert.ok(1); });').length, 1);
  // o teste saiu junto: não é burla
  assert.deepEqual(um('server/src/a.test.ts', `${antes}\n${antes}`, antes), []);
  assert.deepEqual(um('server/src/a.ts', antes, depois), []);
  assert.deepEqual(um('server/src/a.test.ts', depois, antes), []);
});

const base = mkdtempSync(join(tmpdir(), 'anti-burla-'));
after(() => rmSync(base, { recursive: true, force: true }));
const git = (...a: string[]) => {
  const r = spawnSync('git', ['-C', base, ...a], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

test('CLI sobre um repositório: compara com a base e lê os não rastreados', () => {
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  mkdirSync(join(base, 'src'), { recursive: true });
  writeFileSync(join(base, 'src', 'a.test.ts'), "it('a', () => { expect(1).toBe(1); });\n");
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  const sha = git('rev-parse', 'HEAD');
  const cli = fileURLToPath(new URL('../gates/anti-burla.mjs', import.meta.url));
  const rodar = () => spawnSync(process.execPath, [cli, '--base', sha, '--repo', base], { encoding: 'utf8' });
  assert.equal(rodar().status, 0);
  writeFileSync(join(base, 'src', 'novo.ts'), `${TS_IGNORE}\nexport const x = 1;\n`);
  const r = rodar();
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /src\/novo\.ts: supressao-de-checagem/);
  assert.equal(spawnSync(process.execPath, [cli], { encoding: 'utf8' }).status, 2);
});
