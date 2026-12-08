import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { entradasSemAlcance, entradasSemTesteDireto, semAlcance, semTesteDireto } from './alcance-front.mjs';
import { comparar, serializar } from './ratchet.mjs';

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
  return { raiz, gravar };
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
