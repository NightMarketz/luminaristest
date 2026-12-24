import { DP_BR_LEGAL_PARAMETER_FORMATS } from '../../paises/br/legalParameters';
import { admissaoCruza, problemasDoCertificado, type CamposRepis } from '../cadastros';

/** BE-INCR-DP-CONVENCAO PR-1 (§2.1 itens 3, 4 e 8) — regras puras. */
describe('admissaoCruza (item 4)', () => {
  const f = (admitidoDesde: string | null, admitidoAte: string | null) => ({ admitidoDesde, admitidoAte });
  it.each([
    ['sem data × com data', f(null, null), f('2026-07-01', null), true],
    ['vizinhas', f(null, '2026-06-30'), f('2026-07-01', null), false],
    ['um dia em comum', f(null, '2026-07-01'), f('2026-07-01', null), true],
    ['abertas para o mesmo lado', f('2026-01-01', null), f('2026-07-01', null), true],
    ['fechadas e separadas', f('2026-01-01', '2026-03-31'), f('2026-04-01', '2026-06-30'), false],
  ])('%s', (_n, a, b, cruza) => {
    expect([admissaoCruza(a, b), admissaoCruza(b, a)]).toEqual([cruza, cruza]);
  });
});

describe('problemasDoCertificado (item 3)', () => {
  const vig = { vigenteDesde: '2026-07-01', vigenteAte: '2027-06-30' };
  const pleno: CamposRepis = { ...vig, tipo: 'PLENO', adotaHoraExtraReduzida: true, adotaAdicionalTempoReduzido: false };
  const acima: CamposRepis = { ...vig, tipo: 'SO_PISO', motivoSoPiso: 'EMPRESA_ACIMA_DO_LIMITE', beneficioConcedido: 'x', certidaoBeneficio: 'y' };
  const campos = (c: CamposRepis) => problemasDoCertificado(c).map((p) => p.campo);

  it.each<[string, CamposRepis, string[]]>([
    ['PLENO completo', pleno, []],
    ['PLENO sem as respostas', { ...vig, tipo: 'PLENO' }, ['adotaHoraExtraReduzida', 'adotaAdicionalTempoReduzido']],
    ['PLENO com motivo de SO_PISO', { ...pleno, motivoSoPiso: 'EQUIVALENCIA_SALARIAL' }, ['motivoSoPiso']],
    ['SO_PISO sem motivo', { ...vig, tipo: 'SO_PISO' }, ['motivoSoPiso']],
    ['SO_PISO por equivalência', { ...vig, tipo: 'SO_PISO', motivoSoPiso: 'EQUIVALENCIA_SALARIAL' }, []],
    ['SO_PISO com adoção', { ...acima, adotaHoraExtraReduzida: false }, ['adotaHoraExtraReduzida']],
    ['acima do limite completo', acima, []],
    ['acima do limite sem certidão', { ...acima, certidaoBeneficio: null }, ['certidaoBeneficio']],
    ['termo pela metade', { ...pleno, termoRtDesde: '2026-07-01' }, ['termoRtAte']],
    ['termo invertido', { ...pleno, termoRtDesde: '2026-08-01', termoRtAte: '2026-07-31' }, ['termoRtAte']],
    ['desenquadrado fora da vigência', { ...pleno, desenquadradoDesde: '2027-07-01' }, ['desenquadradoDesde']],
    ['desenquadrado no último dia', { ...pleno, desenquadradoDesde: '2027-06-30' }, []],
  ])('%s', (_n, c, esperado) => expect(campos(c)).toEqual(esperado));
});

describe('PISO_ESTADUAL (item 8): só o formato', () => {
  const formato = DP_BR_LEGAL_PARAMETER_FORMATS.find((f) => f.table === 'PISO_ESTADUAL');
  const linha = (o: object) => formato?.check({ tabela: 'PISO_ESTADUAL', chave: 'SP', discriminador: null, valorInt: 100, valorTexto: null, ...o });
  it('UF real, sem discriminador, centavos inteiros e positivos', () => {
    expect(linha({})).toBeNull();
    for (const ruim of [{ chave: 'XX' }, { chave: 'sp' }, { discriminador: 'A' }, { valorInt: 0 }, { valorInt: 1.5 }]) expect(linha(ruim)).toEqual(expect.any(String));
  });
});
