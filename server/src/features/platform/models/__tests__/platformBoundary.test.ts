/**
 * Regra `PL1` do `.dependency-cruiser.cjs` (PAIS-NA-BORDA F2, critério 6): a pasta comum não importa outra feature.
 * Lê o config e confere os padrões contra caminhos de exemplo; quem percorre o grafo de imports é o `npm run check:arch`.
 */
import { resolve } from 'node:path';

interface Lado {
  path: string;
  pathNot?: string | string[];
}
interface Regra {
  name: string;
  severity: string;
  from: Lado;
  to: Lado;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports -- config CJS do depcruise, lida só para conferir a regra
const { forbidden } = require(resolve(__dirname, '../../../../../.dependency-cruiser.cjs')) as { forbidden: Regra[] };

const casa = (lado: Lado, arquivo: string): boolean =>
  new RegExp(lado.path).test(arquivo) && ![lado.pathNot ?? []].flat().some((p) => new RegExp(p).test(arquivo));

/** Nomes das regras `PL1*` que reprovam o import `de` → `para`. */
const reprova = (de: string, para: string): string[] =>
  forbidden.filter((r) => r.name.startsWith('PL1') && casa(r.from, de) && casa(r.to, para)).map((r) => r.name);

const CENTRO = 'src/features/platform/models/dates.ts';
const BORDA = 'src/features/platform/paises/br/domain/registro.ts';

describe('PL1 — features/platform não importa outra feature', () => {
  it('as duas regras são erro', () => {
    expect(forbidden.filter((r) => r.name.startsWith('PL1')).map((r) => r.severity)).toEqual(['error', 'error']);
  });

  it.each([
    'src/features/accounting/models/AccountingScope.ts',
    'src/features/accounting/public/dates.ts',
    'src/features/dp/paises/br/public/tabelas.ts',
  ])('o centro reprova %s, porta ou não', (alvo) => {
    expect(reprova(CENTRO, alvo)).toEqual(['PL1-platform-not-domain']);
  });

  it('o centro importa a própria pasta e lib/', () => {
    expect(reprova(CENTRO, 'src/features/platform/models/money.ts')).toEqual([]);
    expect(reprova(CENTRO, 'src/lib/dateOnly.ts')).toEqual([]);
  });

  it('a borda alcança porta public/ de outra feature, e só a porta', () => {
    expect(reprova(BORDA, 'src/features/dp/public/tabelas.ts')).toEqual([]);
    expect(reprova(BORDA, 'src/features/dp/paises/br/public/tabelas.ts')).toEqual([]);
    expect(reprova(BORDA, 'src/features/dp/models/vinculo.ts')).toEqual(['PL1b-platform-country-public-only']);
  });
});
