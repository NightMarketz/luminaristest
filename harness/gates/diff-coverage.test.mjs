import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classificar, julgar, linhasAlteradas, linhasCobertas, medir, soTipos } from './diff-coverage.mjs';

const GATE = fileURLToPath(new URL('./diff-coverage.mjs', import.meta.url));
const CRITICOS = ['server/src/features/accounting/**'];

test('faixa por caminho: crítico, resto do server, front, e o que fica fora', () => {
  assert.equal(classificar('server/src/features/accounting/services/X.ts', CRITICOS).faixa, 'critico');
  assert.equal(classificar('server/src/lib/x.ts', CRITICOS).faixa, 'server');
  assert.equal(classificar('my-app/lib/services/x.ts', CRITICOS).faixa, 'my-app');
  for (const fora of ['server/src/app.ts', 'server/src/scripts/a.ts', 'server/src/lib/__tests__/a.test.ts', 'my-app/types/x.gen.ts', 'my-app/lib/__tests__/y.test.ts', 'server/prisma/schema.prisma']) {
    assert.equal(classificar(fora, CRITICOS), null, fora);
  }
});

test('linhas do lado novo, sem confundir conteúdo com cabeçalho', () => {
  const diff = [
    'diff --git a/server/src/a.ts b/server/src/a.ts',
    '--- a/server/src/a.ts',
    '+++ b/server/src/a.ts',
    '@@ -1,0 +2,2 @@',
    '+++ contador;',
    '+x',
    '@@ -9 +11 @@ function f() {',
    '+y',
    '@@ -20,3 +21,0 @@',
    'diff --git a/server/src/b.ts b/server/src/b.ts',
    '--- a/server/src/b.ts',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
  ].join('\n');
  assert.deepEqual([...linhasAlteradas(diff)], [['server/src/a.ts', [2, 3, 11]]]);
});

const relatorio = (caminho, hits) => ({
  [`/home/runner/work/r/r/${caminho}`]: {
    path: `/home/runner/work/r/r/${caminho}`,
    statementMap: Object.fromEntries(hits.map((_, i) => [i, { start: { line: i + 1 } }])),
    s: Object.fromEntries(hits.map((h, i) => [i, h])),
  },
});

test('shards somam; faixa abaixo do piso reprova e aponta a linha; arquivo sem dado reprova', () => {
  const alvo = 'server/src/features/accounting/x.ts';
  const cobertura = { server: linhasCobertas([relatorio(alvo, [1, 0, 0]), relatorio(alvo, [0, 1, 0])], 'server'), 'my-app': null };
  const alteradas = new Map([[alvo, [1, 2, 3, 99]], ['my-app/lib/y.ts', [1]]]);
  const r = julgar(medir({ alteradas, globsCriticos: CRITICOS, cobertura }));
  assert.equal(r.ok, false);
  assert.match(r.texto, /FAIL critico: 2\/3/);
  assert.match(r.texto, /x\.ts:3/);
  assert.match(r.texto, /PENDENTE/);
  assert.equal(julgar(medir({ alteradas: new Map([[alvo, [1, 2]]]), globsCriticos: CRITICOS, cobertura })).ok, true);
  assert.equal(julgar(medir({ alteradas: new Map([['server/src/lib/novo.ts', [1]]]), globsCriticos: CRITICOS, cobertura })).ok, false);
});

test('arquivo só de tipos não tem instrução: o jest não o põe no coverage-final.json e o gate não o cobra', () => {
  const tipos = 'server/src/features/dynamicTables/models/Tipos.model.ts';
  const comCodigo = 'server/src/lib/comCodigo.ts';
  const enumeracao = 'server/src/lib/enumeracao.ts';
  const textos = new Map([
    [tipos, "import type { A } from 'generated/prisma';\n// só contrato\nexport interface T extends A {\n  /** doc */\n  x?: boolean;\n}\nexport type U = T | null;\n"],
    [comCodigo, "import type { A } from 'x';\n// 'http://x'\nexport const url = 'http://x';\nexport interface T extends A { y: string }\n"],
    [enumeracao, 'export enum E { A, B }\n'],
  ]);
  assert.equal(soTipos(textos.get(tipos)), true);
  assert.equal(soTipos(textos.get(comCodigo)), false);
  assert.equal(soTipos(textos.get(enumeracao)), false);
  assert.equal(soTipos(undefined), false);
  const cobertura = { server: new Map(), 'my-app': null };
  const r = julgar(medir({ alteradas: new Map([[tipos, [3, 5]]]), textos, globsCriticos: CRITICOS, cobertura }));
  assert.equal(r.ok, true);
  assert.match(r.texto, /só tipos.*Tipos\.model\.ts/);
  // sem o texto, ou com código executável, a ausência no relatório continua reprovando
  assert.equal(julgar(medir({ alteradas: new Map([[tipos, [3]]]), globsCriticos: CRITICOS, cobertura })).ok, false);
  assert.equal(julgar(medir({ alteradas: new Map([[comCodigo, [3]]]), textos, globsCriticos: CRITICOS, cobertura })).ok, false);
  assert.equal(julgar(medir({ alteradas: new Map([[enumeracao, [1]]]), textos, globsCriticos: CRITICOS, cobertura })).ok, false);
});

test('ponta a ponta: diff real de um repositório temporário contra o relatório', () => {
  const repo = mkdtempSync(join(tmpdir(), 'dcov-'));
  const gravar = (caminho, texto) => {
    mkdirSync(dirname(join(repo, caminho)), { recursive: true });
    writeFileSync(join(repo, caminho), texto);
  };
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...a], { stdio: 'pipe' });
  gravar('server/src/lib/a.ts', 'export const a = 1;\n');
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'base');
  gravar('server/src/lib/a.ts', 'export const a = 1;\nexport const b = 2;\n');
  git('commit', '-qam', 'muda');
  const rodar = (hits) => {
    gravar('shards/1/coverage-final.json', JSON.stringify(relatorio('server/src/lib/a.ts', hits)));
    return spawnSync(process.execPath, [GATE, '--base', 'HEAD~1', '--server', join(repo, 'shards'), '--shards', '1', '--raiz', repo], { encoding: 'utf8' });
  };
  const ruim = rodar([1, 0]);
  assert.equal(ruim.status, 1);
  assert.match(ruim.stderr, /server\/src\/lib\/a\.ts:2/);
  assert.equal(rodar([1, 1]).status, 0);
  rmSync(repo, { recursive: true, force: true });
});

test('front: a classificação é a do front-papeis (CF-1.5)', () => {
  const modal = 'my-app/components/ui/Modal.tsx';
  const alteradas = new Map([[modal, [1]], ['my-app/types/x.gen.ts', [1]], ['my-app/components/ui/Button.tsx', [1]], ['my-app/lib/t.ts', [1]]]);
  const textos = new Map([
    [modal, 'export const Modal = ({ a }) => (a ? <div /> : null);'],
    ['my-app/components/ui/Button.tsx', 'export const Button = () => <button />;'],
    ['my-app/lib/t.ts', 'export interface T { a: string }'],
  ]);
  const medida = medir({ alteradas, textos, globsCriticos: CRITICOS, cobertura: { server: new Map(), 'my-app': null } });
  assert.deepEqual(medida.naoMedidos, [modal]);
  const r = julgar(medida);
  assert.equal(r.ok, true);
  assert.match(r.texto, /PENDENTE.*ratchet.*CF-2/);
});
