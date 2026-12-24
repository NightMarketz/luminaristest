/** BE-INCR-IMPORTACAO-PLANILHA IP-21: só o cliente deixa de exigir e-mail; `unique` fica e `TextPresets.email` não muda. */
import { email } from '../fields';
import { MODULE_TABLE_SOURCES } from '../modules/registry';
import { customerModule } from '../modules/people/CustomerModule';
import { aestheticClinicCustomerModule } from '../modules/people/AestheticClinicCustomerModule';
import { CoreSystemPreset } from '..';

type Field = { name: string; required?: boolean; unique?: boolean };
const emailOf = (table: unknown): Field | undefined =>
  (table as { schema: { fields: Field[] } }).schema.fields.find((f) => f.name === 'email');

describe('e-mail do cliente opcional (IP-21)', () => {
  it.each([
    ['customers', customerModule],
    ['clínica (herda por referência)', aestheticClinicCustomerModule],
  ])('%s: e-mail opcional e ainda único', (_name, module) => {
    expect(emailOf(module)).toMatchObject({ required: false, unique: true });
  });

  it('funcionário e fornecedor seguem com e-mail obrigatório', () => {
    expect(email.required).toBe(true);
    expect(emailOf(CoreSystemPreset.tables.employees)).toMatchObject({ required: true });
    expect(emailOf(MODULE_TABLE_SOURCES['PES-FORN'].suppliers)).toMatchObject({ required: true });
  });
});
