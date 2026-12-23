/**
 * USUARIOS-DO-TENANT UT-1.2 (item 8, I4) — teste de inventário: toda família montada em `routes/index.ts` está na tabela
 * do gate, `aberta` (com a fase) ou `só dono`. Montar uma família nova sem entrada falha este teste, não o runtime:
 * em runtime ela já nasce fechada para o funcionário (família fora da tabela responde 403).
 */
import fs from 'fs';
import path from 'path';
import { MEMBER_GATE_TABLE, memberMayReach } from '../tenantMemberGate';

const ROUTES_INDEX = path.join(__dirname, '..', '..', 'routes', 'index.ts');

/** Primeiro segmento de cada `router.use('/familia/...', ...)` montado no índice. */
function mountedFamilies(): string[] {
  const source = fs.readFileSync(ROUTES_INDEX, 'utf8');
  const families = new Set<string>();
  for (const m of source.matchAll(/^\s*router\.use\(\s*'\/([a-z0-9-]+)/gm)) families.add(m[1]);
  return [...families].sort();
}

describe('tenantMemberGate — inventário de famílias (I4)', () => {
  const byFamily = new Map(MEMBER_GATE_TABLE.map((e) => [e.family, e]));

  it('lê as montagens do índice (a leitura em si não pode ficar vazia)', () => {
    expect(mountedFamilies().length).toBeGreaterThanOrEqual(38);
  });

  it('toda família montada está na tabela como `aberta (fase)` ou `só dono`', () => {
    const missing = mountedFamilies().filter((f) => !byFamily.has(f));
    expect(missing).toEqual([]);
  });

  it('família `só dono` nunca é alcançada pelo funcionário, em nenhum método', () => {
    for (const e of MEMBER_GATE_TABLE.filter((x) => x.kind === 'só dono')) {
      for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
        expect({ family: e.family, method, reached: memberMayReach(`/api/${e.family}/x`, method) }).toEqual({
          family: e.family,
          method,
          reached: false,
        });
      }
    }
  });

  it('família `aberta` declara a fase e ao menos uma abertura', () => {
    for (const e of MEMBER_GATE_TABLE) {
      if (e.kind !== 'aberta') continue;
      expect(e.fase).toMatch(/^UT-\d\.\d/);
      expect(e.openings.length).toBeGreaterThan(0);
    }
  });
});
