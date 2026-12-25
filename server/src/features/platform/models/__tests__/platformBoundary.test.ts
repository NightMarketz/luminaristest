/**
 * Regra `PL1` do `.dependency-cruiser.cjs` (PAIS-NA-BORDA F2, critério 6): a pasta comum não importa outra feature.
 * Lê o config e confere os padrões contra caminhos de exemplo; quem percorre o grafo de imports é o `npm run check:arch`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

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

describe('M1 aceita paises/<cc>/public/ como porta, com as cercas de porta (item 4)', () => {
  const regra = (name: string): Regra => forbidden.find((r) => r.name === name)!;
  const PORTA = 'src/features/dp/paises/br/public/tabelas.ts';
  const DE = 'src/features/accounting/paises/br/services/X.ts';
  // `$1` do depcruise: o grupo capturado no `from` (a feature de quem importa).
  const m1Reprova = (alvo: string): boolean => {
    const { from, to } = regra('M1-cross-feature-via-public');
    const feature = new RegExp(from.path).exec(DE)![1];
    return casa({ path: to.path, pathNot: [to.pathNot!].flat().map((p) => p.replace('$1', feature)) }, alvo);
  };

  it('porta de país passa; o resto de paises/ de outra feature reprova', () => {
    expect(m1Reprova(PORTA)).toBe(false);
    expect(m1Reprova('src/features/dp/public/tabelas.ts')).toBe(false);
    expect(m1Reprova('src/features/dp/paises/br/services/Tabelas.ts')).toBe(true);
  });

  it('a P1 continua valendo por cima: o centro não alcança a porta de país', () => {
    const p1 = regra('P1-center-not-country');
    const centro = 'src/features/platform/models/dates.ts';
    expect(casa(p1.from, centro) && casa(p1.to, PORTA)).toBe(true);
  });

  it('M3, M4 e L5/L6 cercam a porta de país como cercam public/', () => {
    expect(casa(regra('M3-public-no-repository').from, PORTA)).toBe(true);
    expect(casa(regra('M4-public-types-only-models-dtos').from, 'src/features/dp/paises/br/public/x.types.ts')).toBe(true);
    for (const nome of ['L5-policy-is-pure', 'L6-model-dto-are-leaves']) {
      expect(casa(regra(nome).to, PORTA)).toBe(true);
    }
  });
});

describe('I6 — controller não alcança o resolvedor de escopo sem validação (PR-F2-2, item 7)', () => {
  const i6 = forbidden.find((r) => r.name === 'I6-controller-not-internal-scope')!;

  it.each(['platform/models', 'platform/public'])('reprova por %s', (pasta) => {
    expect(casa(i6.from, 'src/controllers/payableController.ts')).toBe(true);
    expect(casa(i6.to, `src/features/${pasta}/resolveAccountingScopeInternal.ts`)).toBe(true);
  });
});

describe('LP1 — legalParameters importa a pasta comum pela porta, e nada da contabilidade (PR-F2-3, item 12)', () => {
  const lp1 = forbidden.find((r) => r.name === 'LP1-legal-params-platform-not-domain')!;

  it.each([
    'src/features/accounting/models/closing.ts',
    'src/features/accounting/public/postingDto.types.ts',
    'src/features/accounting/services/PostingService.ts',
    'src/features/platform/services/AuditService.ts',
    'src/features/platform/models/dates.ts',
  ])('reprova %s', (alvo) => {
    expect(casa(lp1.to, alvo)).toBe(true);
  });

  it.each([
    'src/features/platform/public/dates.ts',
    'src/features/platform/public/accountingScope.types.ts',
    'src/features/platform/public/audit.ts',
  ])('aceita %s', (alvo) => {
    expect(casa(lp1.to, alvo)).toBe(false);
  });
});

describe('L6 libera por nome as portas puras (dono, 23/12/2026: "Libera por critério")', () => {
  const regra = (name: string): Regra => forbidden.find((r) => r.name === name)!;
  const RAIZ = resolve(__dirname, '../../../../..');
  // Toda porta do repositório que a L6 libera, achada pela própria regra: porta nova na lista é conferida sem editar o teste.
  const LIBERADAS = readdirSync(join(RAIZ, 'src/features'), { recursive: true, encoding: 'utf8' })
    .map((f) => `src/features/${f.replace(/\\/g, '/')}`)
    .filter((f) => new RegExp(String(regra('L6-model-dto-are-leaves').to.pathNot)).test(f));
  const l6Reprova = (de: string, para: string): boolean => {
    const { from, to } = regra('L6-model-dto-are-leaves');
    return casa(from, de) && casa(to, para);
  };
  const FOLHAS = ['src/features/packages/models/validity.ts', 'src/features/dp/dtos/DpVinculoDto.ts'];

  it('a lista tem data e dinheiro', () => {
    expect(LIBERADAS).toEqual(
      expect.arrayContaining(['src/features/platform/public/dates.ts', 'src/features/platform/public/money.ts']),
    );
  });

  it.each(LIBERADAS)('model e dto importam %s', (porta) => {
    expect(FOLHAS.map((folha) => l6Reprova(folha, porta))).toEqual([false, false]);
  });

  it.each([
    'src/features/platform/public/audit.ts',
    'src/features/platform/public/datesService.ts',
    'src/features/platform/paises/br/public/dates.ts',
    'src/features/platform/public/accountingScope.ts',
    'src/features/platform/public/resolveAccountingScopeInternal.ts',
  ])('model e dto seguem sem importar %s', (porta) => {
    expect(FOLHAS.map((folha) => l6Reprova(folha, porta))).toEqual([true, true]);
  });

  it('a policy (L5) não ganha a liberação', () => {
    expect(LIBERADAS.filter((porta) => !casa(regra('L5-policy-is-pure').to, porta))).toEqual([]);
  });

  // O critério: a porta só reexporta `models/` da própria feature. Se passar a expor um serviço, sai da lista.
  it.each(LIBERADAS)('%s só reexporta de models/', (porta) => {
    const codigo = readFileSync(join(RAIZ, porta), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(codigo.trim()).toMatch(/^(export (type )?\{[^}]*\} from '\.\.\/models\/(?!.*\.\.)[\w./-]+';\s*)+$/);
  });
});
