/**
 * BE-INCR-CICLO-FISCAL PR-1 (BRIEF item 8) — os métodos `*PeloSistema` calculam sem checar a permissão da pessoa. Só a
 * plataforma pode chamá-los: o recálculo de parâmetro legal e os tratadores do ciclo. Controller ou serviço novo aqui = furo.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '../../../../../..');
const PERMITIDOS = [/^features\/accounting\/services\/TaxAssessmentRecalcService\.ts$/, /^features\/accounting\/paises\/br\/adapters\/obrigacoes\//];

function arquivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : arquivos(p);
    return e.name.endsWith('.ts') ? [p] : [];
  });
}

it('só a plataforma chama os métodos *PeloSistema', () => {
  const chamadores = arquivos(SRC)
    .filter((f) => /\.\w+PeloSistema\(/.test(fs.readFileSync(f, 'utf8')))
    .map((f) => path.relative(SRC, f).replace(/\\/g, '/'));
  expect(chamadores.length).toBeGreaterThanOrEqual(4); // a varredura enxerga os tratadores de hoje
  expect(chamadores.filter((f) => !PERMITIDOS.some((p) => p.test(f)))).toEqual([]);
});
