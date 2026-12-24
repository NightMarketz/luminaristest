/** RETENCOES-FONTE item 26: contrato `withholdings` do confirm do F7 e a regra pura do fechamento. */
import { ConfirmBankSettlementSchema } from '../../dtos/BankSettlementDto';
import { diferencaDaRetencao } from '../BankSettlement.model';

const p = (tributo: string, amountCents: number, documento = 'C1') => ({ tributo, amountCents, documento });
const aceita = (withholdings: unknown) => ConfirmBankSettlementSchema.safeParse({ unitId: 'u', method: 'Pix', withholdings }).success;

describe('RETENCOES-FONTE item 26 — retenção no confirm', () => {
  it('aceita até 5 tributos; ISS, zero, centavo fracionado, sem comprovante e campo extra são recusados', () => {
    expect(aceita([p('IRRF', 1_500), p('CSLL', 1_000)])).toBe(true);
    for (const ruim of [[p('ISS', 1)], [p('IRRF', 0)], [p('IRRF', 1.5)], [p('IRRF', 1, '')], [{ ...p('IRRF', 1), conta: 'x' }]]) expect(aceita(ruim)).toBe(false);
  });

  it('a soma das partes tem de ser a falta da linha, ao centavo', () => {
    const partes = [p('IRRF', 1_500), p('CSLL', 4_650)];
    expect(diferencaDaRetencao(93_850, 100_000, partes)).toBe(0);
    expect(diferencaDaRetencao(93_849, 100_000, partes)).toBe(1);
    expect(diferencaDaRetencao(100_000, 100_000, partes)).toBe(-6_150);
  });
});
