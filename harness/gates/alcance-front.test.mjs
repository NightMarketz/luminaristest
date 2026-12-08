import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entradasSemAlcance, entradasSemTesteDireto, semAlcance, semTesteDireto, tocadosNoBaseline } from './alcance-front.mjs';
import { comparar, serializar } from './ratchet.mjs';

const GATE = fileURLToPath(new URL('./alcance-front.mjs', import.meta.url));
const CONFIG = readFileSync(new URL('./front-cobertura.json', import.meta.url), 'utf8');
const codigo = 'export const x = 1;';
const arvore = (o) => new Map(Object.entries(o).map(([c, t]) => [`my-app/${c}`, t]));

test('teste direto: vi.mock, import type e barril não contam (CF-1.3)', () => {
  const arquivos = arvore({
    'lib/mockado.ts': codigo,
    'lib/comActual.ts': codigo,
    'lib/soTipo.ts': codigo,
    'lib/inline.ts': codigo,
    'lib/doBarril.ts': codigo,
    'lib/dinamico.ts': codigo,
    'lib/relativo.ts': codigo,
    'lib/index.ts': "export * from './doBarril';",
    'lib/__tests__/a.test.ts': [
      "import { x } from '@/lib/mockado';",
      "import { x as y } from '../comActual';",
      "import type { T } from '../soTipo';",
      "import { type U } from '../inline';",
      "import { doBarril } from '@/lib';",
      "import { z } from '../relativo';",
      "vi.mock('@/lib/mockado');",
      "vi.mock('@/lib/comActual', async () => ({ ...(await vi.importActual<typeof import('@/lib/comActual')>('@/lib/comActual')) }));",
      "const m = await import('@/lib/dinamico');",
    ].join('\n'),
  });
  assert.deepEqual(semTesteDireto(arquivos), ['my-app/lib/comActual.ts', 'my-app/lib/doBarril.ts', 'my-app/lib/inline.ts', 'my-app/lib/mockado.ts', 'my-app/lib/soTipo.ts']);
});

test('alcance: barril é passagem; módulo substituído não é atravessado (CF-1.3)', () => {
  const arquivos = arvore({
    'components/index.ts': "export { P } from './P';",
    'components/P.tsx': "import { F } from './Filho';\nexport const P = F;",
    'components/Filho.tsx': codigo,
    'components/A.tsx': "import { B } from './B';\nexport const A = B;",
    'components/B.tsx': codigo,
    'components/__tests__/p.test.tsx': "import { P } from '@/components';",
    'components/__tests__/a.test.tsx': "import '../A';\nvi.mock('../A');",
  });
  assert.deepEqual(semAlcance(arquivos), ['my-app/components/A.tsx', 'my-app/components/B.tsx']);
});

test('vi.mock do preparo e do apoio de teste também vale', () => {
  const arquivos = arvore({
    'lib/a.ts': codigo,
    'lib/b.ts': codigo,
    'vitest.setup.ts': "vi.mock('@/lib/a');",
    'lib/__tests__/apoio.ts': "vi.mock('../b');",
    'lib/__tests__/x.test.ts': "import './apoio';\nimport '../a';\nimport '../b';",
  });
  assert.deepEqual(semTesteDireto(arquivos), ['my-app/lib/a.ts', 'my-app/lib/b.ts']);
});

const diffDe = (caminho, linhas) => [`diff --git a/${caminho} b/${caminho}`, `--- a/${caminho}`, `+++ b/${caminho}`, ...linhas.map((n) => `@@ -${n} +${n} @@`)].join('\n');

test('baseline tocado: só linha executável de hook ou lógica cobra (CF-1.6)', () => {
  const alvo = 'my-app/lib/velho.ts';
  const texto = '// nota\n/* bloco\n   segue */\nexport const x = 1;';
  const textos = new Map([[alvo, texto], ['my-app/components/C.tsx', codigo], ['my-app/pages/p.tsx', codigo]]);
  const baseline = [{ from: alvo }];
  const tocar = (caminho, linhas, extra = {}) => tocadosNoBaseline({ diff: diffDe(caminho, linhas), baseline, textos, ...extra });
  assert.deepEqual(tocar(alvo, [1, 2, 3]), []);
  assert.deepEqual(tocar(alvo, [4]), [alvo]);
  assert.deepEqual(tocar(alvo, [4], { baseline: [] }), [], 'saiu do baseline no mesmo PR');
  for (const c of ['my-app/components/C.tsx', 'my-app/pages/p.tsx']) assert.deepEqual(tocar(c, [1], { baseline: [{ from: c }] }), [], c);
  const novo = 'my-app/lib/novo.ts';
  textos.set(novo, texto);
  assert.deepEqual(tocar(novo, [4], { renomes: new Map([[novo, alvo]]) }), [novo]);
});

function repo(t) {
  const raiz = mkdtempSync(join(tmpdir(), 'alcance-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-C', raiz, '-c', 'user.email=a@b', '-c', 'user.name=a', '-c', 'core.autocrlf=false', ...a], { stdio: 'ignore' });
  const gravar = (caminho, texto) => {
    mkdirSync(dirname(join(raiz, caminho)), { recursive: true });
    writeFileSync(join(raiz, caminho), texto);
  };
  git('init', '-q');
  gravar('harness/gates/front-cobertura.json', CONFIG);
  const commit = () => {
    git('add', '-A');
    git('commit', '-q', '-m', 'x');
  };
  const rodar = (...args) => spawnSync(process.execPath, [GATE, ...args, '--raiz', raiz], { encoding: 'utf8' });
  return { raiz, git, gravar, commit, rodar };
}

test('árvore real: arquivo novo e teste apagado entram fora do baseline; regravar dá o mesmo arquivo (CF-1.4)', (t) => {
  const { raiz, gravar } = repo(t);
  const nome = 'my-app:harness/sem-teste-direto';
  gravar('my-app/lib/b.ts', codigo);
  gravar('my-app/lib/a.ts', codigo);
  gravar('my-app/lib/__tests__/a.test.ts', "import '../a';");
  const antes = entradasSemTesteDireto(nome, raiz);
  assert.deepEqual(antes.map((e) => e.from), ['my-app/lib/b.ts']);
  assert.equal(serializar(antes), serializar(entradasSemTesteDireto(nome, raiz)));
  gravar('my-app/lib/hooks/useNovo.ts', codigo);
  assert.deepEqual(comparar(entradasSemTesteDireto(nome, raiz), antes).acima.map((a) => a.arquivo), ['my-app/lib/hooks/useNovo.ts']);
  gravar('my-app/lib/__tests__/a.test.ts', "import '../a';\nvi.mock('../a');");
  assert.ok(comparar(entradasSemTesteDireto(nome, raiz), antes).acima.some((a) => a.arquivo === 'my-app/lib/a.ts'));
  gravar('my-app/components/Z.tsx', codigo);
  gravar('my-app/components/A.tsx', codigo);
  assert.deepEqual(entradasSemAlcance('n', raiz).map((e) => e.from), ['my-app/components/A.tsx', 'my-app/components/Z.tsx']);
  gravar('my-app/components/ui/Button.tsx', 'export const B = (a) => (a ? 1 : 2);');
  assert.throws(() => entradasSemAlcance('n', raiz), /soVisual e decide.*Button/);
});

test('CLI: --base reprova o tocado; uso errado e JSON inválido saem 2', (t) => {
  const { git, gravar, commit, rodar } = repo(t);
  gravar('my-app/lib/velho.ts', 'export const x = 1;\n');
  gravar('harness/gates/baselines/my-app.sem-teste-direto.json', serializar([{ rule: { name: 'my-app:harness/sem-teste-direto' }, from: 'my-app/lib/velho.ts', to: '#1' }]));
  commit();
  git('branch', 'base');
  gravar('my-app/lib/velho.ts', '// só comentário\nexport const x = 1;\n');
  commit();
  assert.equal(rodar('--base', 'base').status, 0);
  gravar('my-app/lib/velho.ts', '// só comentário\nexport const x = 2;\n');
  commit();
  const r = rodar('--base', 'base');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /velho\.ts teve linha executável/);
  assert.equal(rodar('--listar').status, 0);
  for (const args of [[], ['--base'], ['--outra'], ['--listar', '--base', 'base'], ['--base', 'nao-existe']]) {
    const ruim = rodar(...args);
    assert.equal(ruim.status, 2, args.join(' '));
    assert.match(ruim.stderr, /uso: /);
  }
  gravar('harness/gates/front-cobertura.json', '{"versao":2}');
  assert.equal(rodar('--listar').status, 2);
});
