// node --test scripts/regen-generated.test.mjs
// L-20261124-225332-83f6: merge de artefato gerado nunca perde um lado sem avisar. Só repositório temporário.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = 'server/src/features/accounting/dtos/__tests__/__dto-shapes__.json';
const linhas = (mudancas = {}) => Array.from({ length: 12 }, (_, i) => mudancas[i] ?? `linha ${i}`).join('\n') + '\n';

function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regen-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const config = path.join(dir, 'gitconfig-global');
  fs.writeFileSync(config, '');
  const env = { ...process.env, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1' };
  const cwd = path.join(dir, 'repo');
  fs.mkdirSync(path.join(cwd, 'scripts'), { recursive: true });
  const tentar = (...args) => spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  const git = (...args) => {
    const r = tentar(...args);
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}${r.stdout}`);
    return r.stdout;
  };
  const gravar = (arquivo, texto) => {
    fs.mkdirSync(path.dirname(path.join(cwd, arquivo)), { recursive: true });
    fs.writeFileSync(path.join(cwd, arquivo), texto);
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  git('config', 'core.autocrlf', 'false');
  for (const f of ['.gitattributes', 'scripts/regen-generated.sh']) fs.copyFileSync(path.join(raiz, f), path.join(cwd, f));
  // o sh do próprio git roda o script, também no Windows
  const setup = () => git('-c', 'alias.regensetup=!bash scripts/regen-generated.sh --setup', 'regensetup');
  const divergir = (nosso, deles, base = linhas()) => {
    const texto = (v) => (typeof v === 'string' ? v : linhas(v));
    gravar(SNAPSHOT, base);
    git('add', '-A');
    git('commit', '-qm', 'base');
    git('checkout', '-qb', 'outro');
    gravar(SNAPSHOT, texto(deles));
    git('commit', '-qam', 'deles');
    git('checkout', '-q', 'main');
    gravar(SNAPSHOT, texto(nosso));
    git('commit', '-qam', 'nosso');
    return tentar('merge', '--no-edit', 'outro');
  };
  const ler = () => fs.readFileSync(path.join(cwd, SNAPSHOT), 'utf8');
  return { git, tentar, setup, divergir, ler, gravar };
}

test('depois do --setup, mudanças em linhas diferentes ficam as duas', (t) => {
  const r = repo(t);
  r.setup();
  const merge = r.divergir({ 1: 'nossa' }, { 9: 'deles' });
  assert.equal(merge.status, 0, merge.stderr);
  assert.equal(r.ler(), linhas({ 1: 'nossa', 9: 'deles' }));
});

test('mudanças na mesma linha dão conflito visível', (t) => {
  const r = repo(t);
  r.setup();
  const merge = r.divergir({ 5: 'nossa' }, { 5: 'deles' });
  assert.notEqual(merge.status, 0);
  assert.match(r.ler(), /^<<<<<<< [\s\S]*nossa[\s\S]*deles/m);
});

test('clone que rodou o --setup antigo não perde lado, e o --setup novo remove o driver', (t) => {
  const r = repo(t);
  r.git('config', 'merge.regen.driver', 'true');
  const merge = r.divergir({ 1: 'nossa' }, { 9: 'deles' });
  assert.equal(merge.status, 0, merge.stderr);
  assert.equal(r.ler(), linhas({ 1: 'nossa', 9: 'deles' }));
  r.setup();
  assert.equal(r.tentar('config', '--get', 'merge.regen.driver').status, 1);
});

test('com o snapshot em conflito, a regeneração ainda recebe um JSON legível', (t) => {
  const r = repo(t);
  // npm e npx de mentira: só interessa o que a geração encontraria no disco
  r.gravar('stub/npm', '#!/bin/sh\nexit 0\n');
  r.gravar('stub/npx', `#!/bin/sh\nnode -e 'JSON.parse(require("fs").readFileSync("../${SNAPSHOT}","utf8"))'\n`);
  r.gravar('scripts/plano-vault.mjs', '');
  r.gravar('server/.keep', '');
  const json = (v) => `{\n  "a": ${v}\n}\n`;
  assert.notEqual(r.divergir(json(1), json(2), json(0)).status, 0);
  r.git('-c', 'alias.regenera=!chmod +x stub/*; PATH="$PWD/stub:$PATH" bash scripts/regen-generated.sh', 'regenera');
});
