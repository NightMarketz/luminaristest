import { GRUPO_DO_DAS, recusaContaDoDas } from '../contaDoDas';
import { STATEMENT_MAPPING_RULES } from '../../services/StatementMappingFixture';

describe('conta de dedução do DAS (L-20261225-170229-964a)', () => {
  it('o grupo é o que a DRE mostra como tributos sobre a receita', () => {
    const regra = STATEMENT_MAPPING_RULES.find((r) => r.id === 'dre.deductions_taxes');
    expect(regra).toMatchObject({ match: { nature: 'Revenue', codePrefix: GRUPO_DO_DAS }, section: 'revenueDeductions' });
  });

  it.each(['3.6.1', '3.6.3', '3.6.10.2'])('%s ⇒ aceita', (codigo) => expect(recusaContaDoDas(codigo)).toBeNull());

  it.each(['3.6', '3.60.1', '3.1.1', '3.9'])('%s ⇒ recusa e diz o que fazer', (codigo) => {
    expect(recusaContaDoDas(codigo)).toContain(`A conta '${codigo}' não pode ser a dedução do DAS`);
  });
});
