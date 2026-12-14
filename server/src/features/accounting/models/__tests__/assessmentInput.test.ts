import { requireAssumption, type Assumption, type LabeledValue } from '../assessmentInput';

/** BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO item 1: premissa sem `Assumption` não passa (tipo e execução). */
const premissa: Assumption = {
  code: 'DEDUCOES_NAO_INFORMADAS',
  component: 'irpj',
  period: 'T01',
  assumedValueCents: null,
  reason: 'Deduções do IRPJ não informadas: o cálculo segue sem elas',
};

describe('assessmentInput — LabeledValue e requireAssumption (item 1)', () => {
  it('na tipagem, ASSUMPTION sem a premissa não compila e FACT não carrega premissa', () => {
    // @ts-expect-error ASSUMPTION exige `assumption`
    const semPremissa: LabeledValue<bigint> = { value: 1n, provenance: 'ASSUMPTION' };
    // @ts-expect-error FACT não carrega `assumption`
    const fatoComPremissa: LabeledValue<bigint> = { value: 1n, provenance: 'FACT', assumption: premissa };
    const ok: LabeledValue<bigint> = { value: 1n, provenance: 'ASSUMPTION', assumption: premissa };
    expect([semPremissa, fatoComPremissa, ok]).toHaveLength(3);
  });

  it('aceita a premissa preenchida e estreita o tipo', () => {
    const v: LabeledValue<bigint> = { value: 10n, provenance: 'ASSUMPTION', assumption: premissa };
    requireAssumption(v);
    expect(v.assumption.code).toBe('DEDUCOES_NAO_INFORMADAS');
  });

  it('aceita assumedValueCents bigint', () => {
    const v: LabeledValue<bigint> = {
      value: 10n,
      provenance: 'ASSUMPTION',
      assumption: { ...premissa, assumedValueCents: 10n },
    };
    expect(() => requireAssumption(v)).not.toThrow();
  });

  it.each<[string, unknown]>([
    ['ASSUMPTION sem assumption (valor sem tipo, vindo de JSON)', { value: 1n, provenance: 'ASSUMPTION' }],
    ['ASSUMPTION com code vazio', { value: 1n, provenance: 'ASSUMPTION', assumption: { ...premissa, code: ' ' } }],
    ['ASSUMPTION sem reason', { value: 1n, provenance: 'ASSUMPTION', assumption: { ...premissa, reason: '' } }],
    ['ASSUMPTION sem period', { value: 1n, provenance: 'ASSUMPTION', assumption: { ...premissa, period: undefined } }],
    [
      'assumedValueCents como number',
      { value: 1n, provenance: 'ASSUMPTION', assumption: { ...premissa, assumedValueCents: 10 } },
    ],
    ['FACT', { value: 1n, provenance: 'FACT' }],
    ['UNVERIFIED', { value: 1n, provenance: 'UNVERIFIED' }],
  ])('lança: %s', (_nome, v) => {
    expect(() => requireAssumption(v as LabeledValue<bigint>)).toThrow(/requireAssumption/);
  });
});
