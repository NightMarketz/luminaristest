import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { julgar, medir } from './tamanho-diff.mjs';

const medicao = JSON.parse(readFileSync(new URL('./tamanho-diff.json', import.meta.url), 'utf8'));

test('contam linhas somadas e removidas de código de produção', () => {
  const numstat = [
    '10\t2\tserver/src/a.ts', '5\t0\tharness/gates/x.mjs', '900\t0\tserver/src/__tests__/a.test.ts', '800\t0\tdocs/x.md',
    '700\t700\tpackage-lock.json', '600\t0\tmy-app/types/api.gen.ts', '-\t-\timg.png', '500\t0\tpesquisas-legais/x/y.sql',
  ].join('\n');
  assert.deepEqual(medir(numstat), { arquivos: 2, linhas: 17 });
});

test('passa no limite, recusa acima dele em linhas ou em arquivos, e não mede branch de integração', () => {
  const limites = { linhas: 100, arquivos: 3 };
  assert.equal(julgar({ linhas: 100, arquivos: 3 }, limites).ok, true);
  assert.equal(julgar({ linhas: 101, arquivos: 1 }, limites).ok, false);
  assert.equal(julgar({ linhas: 1, arquivos: 4 }, limites).ok, false);
  assert.equal(julgar({ linhas: 999, arquivos: 99 }, limites, 'integration/x').ok, true);
});

test('os limites gravados são os da regra de escolha aplicada à amostra de 30 PRs', () => {
  assert.equal(medicao.amostra.length, 30);
  const p90 = (campo) => {
    const v = medicao.amostra.filter((a) => a.arquivos > 0).map((a) => a[campo]).sort((a, b) => a - b);
    return v[Math.ceil(0.9 * v.length) - 1];
  };
  assert.equal(medicao.limites.linhas, p90('linhas'));
  assert.equal(medicao.limites.arquivos, p90('arquivos'));
});

test('o limite de complexidade dos dois configs de lint é o medido', () => {
  for (const config of ['../../server/eslint.config.mjs', '../../my-app/eslint.config.mjs']) {
    const texto = readFileSync(new URL(config, import.meta.url), 'utf8');
    assert.equal(Number(/complexity: \[["']warn["'], (\d+)\]/.exec(texto)?.[1]), medicao.limites.complexidade, config);
  }
});

// Desconto do que veio da main: a CLI de verdade, copiada para um repositório temporário com limite de 10 linhas e 3 arquivos.
const LINHAS = Array.from({ length: 20 }, (_, i) => `export const v${i} = ${i};`);
const bloco = (prefixo, n) => `${Array.from({ length: n }, (_, i) => `export const ${prefixo}${i} = ${i};`).join('\n')}\n`;
const trocar = (n, texto) => `${LINHAS.map((l, i) => (i === n ? texto : l)).join('\n')}\n`;

/** `main` com a.ts; `integ` (a base do PR) e `pr` saem dela. `refs/remotes/origin/main` acompanha a `main`. */
function repositorio(t) {
  const raiz = mkdtempSync(join(tmpdir(), 'tamanho-diff-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: join(raiz, 'sem-config'), GIT_CONFIG_NOSYSTEM: '1', GITHUB_HEAD_REF: '' };
  const git = (...args) => execFileSync('git', ['-C', raiz, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { env, encoding: 'utf8', stdio: 'pipe' });
  const escrever = (arquivo, texto) => writeFileSync(join(raiz, arquivo), texto);
  const commit = (arquivo, texto) => {
    escrever(arquivo, texto);
    git('add', arquivo);
    git('commit', '-qm', arquivo);
  };
  const publicarMain = () => git('update-ref', 'refs/remotes/origin/main', 'refs/heads/main');
  git('init', '-q', '-b', 'main');
  commit('a.ts', `${LINHAS.join('\n')}\n`);
  publicarMain();
  git('branch', 'integ');
  mkdirSync(join(raiz, 'harness', 'gates'), { recursive: true });
  copyFileSync(fileURLToPath(new URL('./tamanho-diff.mjs', import.meta.url)), join(raiz, 'harness', 'gates', 'tamanho-diff.mjs'));
  escrever('harness/gates/tamanho-diff.json', JSON.stringify({ limites: { linhas: 10, arquivos: 3 } }));
  const naMain = (arquivo, texto) => {
    git('checkout', '-q', 'main');
    commit(arquivo, texto);
    publicarMain();
    git('checkout', '-q', 'pr');
  };
  const gate = () => {
    const r = spawnSync(process.execPath, [join(raiz, 'harness', 'gates', 'tamanho-diff.mjs'), '--base', 'integ'], { env, encoding: 'utf8' });
    const saida = `${r.stdout}${r.stderr}`;
    const [, linhas, arquivos] = /(\d+) linhas \(limite 10\) em (\d+) arquivos/.exec(saida) ?? [];
    return { status: r.status, linhas: Number(linhas), arquivos: Number(arquivos), saida };
  };
  git('checkout', '-q', '-b', 'pr', 'integ');
  return { git, escrever, commit, naMain, gate };
}

const medido = ({ status, linhas, arquivos }) => ({ status, linhas, arquivos });

test('merge limpo da main não conta', (t) => {
  const r = repositorio(t);
  r.naMain('main.ts', bloco('m', 50));
  r.git('merge', '-q', '--no-ff', '--no-edit', 'main');
  assert.deepEqual(medido(r.gate()), { status: 0, linhas: 0, arquivos: 0 });
});

test('código novo escondido no commit de merge é medido e reprova acima do limite', (t) => {
  const r = repositorio(t);
  r.naMain('main.ts', bloco('m', 50));
  r.git('merge', '-q', '--no-ff', '--no-commit', 'main');
  r.escrever('escondido.ts', bloco('e', 40));
  r.git('add', 'escondido.ts');
  r.git('commit', '-qm', 'merge');
  assert.deepEqual(medido(r.gate()), { status: 1, linhas: 40, arquivos: 1 });
});

test('linha da main alterada dentro do commit de merge é medida', (t) => {
  const r = repositorio(t);
  r.naMain('main.ts', bloco('m', 50));
  r.git('merge', '-q', '--no-ff', '--no-commit', 'main');
  r.escrever('main.ts', bloco('m', 50).replace('m7 = 7', 'm7 = 70'));
  r.git('add', 'main.ts');
  r.git('commit', '-qm', 'merge');
  assert.deepEqual(medido(r.gate()), { status: 0, linhas: 2, arquivos: 1 });
});

test('a resolução de um conflito é medida', (t) => {
  const r = repositorio(t);
  r.git('checkout', '-q', 'integ');
  r.commit('a.ts', trocar(3, 'export const v3 = 300;'));
  r.git('checkout', '-q', '-B', 'pr', 'integ');
  r.naMain('a.ts', trocar(3, 'export const v3 = 30;'));
  assert.throws(() => r.git('merge', '-q', '--no-ff', '--no-edit', 'main'));
  r.escrever('a.ts', trocar(3, bloco('resolvido', 12).trimEnd()));
  r.git('add', 'a.ts');
  r.git('commit', '-qm', 'merge');
  const saida = r.gate();
  assert.equal(saida.status, 1, saida.saida);
  assert.ok(saida.linhas >= 12 && saida.linhas <= 24, saida.saida);
});

test('arquivo próprio do PR que a main também toca conta só o que é do PR', (t) => {
  const r = repositorio(t);
  r.commit('a.ts', trocar(18, 'export const v18 = 180;'));
  r.naMain('a.ts', trocar(1, 'export const v1 = 10;'));
  r.git('merge', '-q', '--no-ff', '--no-edit', 'main');
  assert.deepEqual(medido(r.gate()), { status: 0, linhas: 2, arquivos: 1 });
});

test('merge que descarta o que a main trouxe é medido', (t) => {
  const r = repositorio(t);
  r.naMain('main.ts', bloco('m', 50));
  r.git('merge', '-q', '--no-ff', '--no-edit', '-s', 'ours', 'main');
  assert.deepEqual(medido(r.gate()), { status: 1, linhas: 50, arquivos: 1 });
});

test('sem refs/remotes/origin/main nada é descontado, e a saída diz', (t) => {
  const r = repositorio(t);
  r.naMain('main.ts', bloco('m', 50));
  r.git('merge', '-q', '--no-ff', '--no-edit', 'main');
  r.git('update-ref', '-d', 'refs/remotes/origin/main');
  const saida = r.gate();
  assert.deepEqual(medido(saida), { status: 1, linhas: 50, arquivos: 1 });
  assert.match(saida.saida, /origin\/main indisponível/);
});

test('ramo, tag ou outro remoto com cara de main não gera desconto', (t) => {
  const r = repositorio(t);
  r.commit('proprio.ts', bloco('p', 40));
  r.git('tag', 'origin/main');
  r.git('branch', 'origin/main');
  r.git('update-ref', 'refs/remotes/fork/main', 'HEAD');
  r.git('update-ref', 'refs/remotes/origin/origin/main', 'HEAD');
  r.git('branch', '-f', 'main', 'HEAD');
  assert.deepEqual(medido(r.gate()), { status: 1, linhas: 40, arquivos: 1 });
});
