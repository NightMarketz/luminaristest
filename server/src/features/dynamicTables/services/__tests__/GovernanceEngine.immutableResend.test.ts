/**
 * L-20261223-070717-0d17: o formulário reenvia os campos travados com o valor atual. Só mudança real é recusada.
 */
import { GovernanceEngine } from '../GovernanceEngine';
import { expensesModule } from '../../domain/presets/modules/finance/ExpensesModule';
import { ValidationError } from '../../../../lib/errors';

const governance = new GovernanceEngine();
const stored = {
  description: 'Folha',
  amount: 1500,
  paymentDate: '2026-12-05T00:00:00.000Z',
  category: 'Rent',
  unitId: 'u1',
  paymentStatus: 'Paid',
};
const save = (incoming: Record<string, unknown>) => () =>
  governance.assertImmutableAfter(expensesModule.schema, stored, incoming);

describe('immutableAfter — reenvio sem mudança (despesa paga)', () => {
  it('deixa mudar a descrição com os campos travados reenviados em outra representação', () => {
    expect(
      save({
        description: 'Folha de dezembro',
        amount: '1500.00',
        paymentDate: '2026-12-05',
        category: 'Rent',
        unitId: 'u1',
        budgetGroup: null,
      }),
    ).not.toThrow();
    expect(save({ paymentDate: new Date(stored.paymentDate) })).not.toThrow();
  });

  it.each([
    ['amount', 1500.01],
    ['amount', null],
    ['paymentDate', '2026-12-06'],
    ['paymentDate', null],
    ['category', 'Other'],
    ['unitId', null],
    ['budgetGroup', 'Fixed'],
  ])('recusa mudança real em %s para %p', (field, value) => {
    expect(save({ [field]: value })).toThrow(ValidationError);
  });
});
