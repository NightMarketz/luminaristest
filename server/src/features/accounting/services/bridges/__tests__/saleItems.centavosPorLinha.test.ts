/**
 * CENTAVOS-EXATOS PR-4 (BRIEF item 14; F-CE-3 a): as pontes leem cada linha já em centavos inteiros e somam centavos, de modo
 * que o total do `SalesPlugin`, o razão (`splitRevenueCredit`) e a subrazão (`ratearReceita`) saem da mesma conta.
 */
const findTableByInternalName = jest.fn(async (_u: string, name: string) => ({ id: `${name}-t` }));
const findRowsByFieldValue = jest.fn();
const findDataById = jest.fn();

jest.mock('../../../../../lib/factory', () => ({
  __esModule: true,
  getFactory: () => ({ getDynamicTableRepository: () => ({ findTableByInternalName, findRowsByFieldValue, findDataById }) }),
}));

import { loadSalePackageInfo, loadSaleProductLines, loadSaleRevenueLines } from '../saleItems';
import { ratearReceita } from '../../ReceitaFiscalService';
import { splitRevenueCredit } from '../../../domain/mappers/revenueSplit';
import { saleTotalsCents } from '../../../../../lib/saleLine';

const itens = [
  { id: 'a', data: { productId: 'p-1', quantity: 10, unitPrice: 0.333 } },
  { id: 'b', data: { productId: 'p-2', quantity: 2.5, unitPrice: 33.33 } },
  { id: 'c', data: { serviceId: 's-1', quantity: 3, unitPrice: 1.005 } },
];

describe('CENTAVOS-EXATOS PR-4 — linhas da venda nas pontes', () => {
  beforeEach(() => findRowsByFieldValue.mockResolvedValue(itens));

  it('cada linha sai com 2 casas e a soma por natureza é a soma das linhas', async () => {
    expect((await loadSaleProductLines('u1', 's1')).map((l) => l.lineReais)).toEqual([3.33, 83.33]);
    expect((await loadSaleRevenueLines('u1', 's1')).map((l) => l.lineReais)).toEqual([3.33, 83.33, 3.02]);
    expect((await loadSalePackageInfo('u1', 's1')).revenueByNature).toEqual({ serviceReais: 3.02, productReais: 86.66 });
  });

  it('venda sem desconto: total, razão e subrazão dão os mesmos centavos, linha a linha', async () => {
    const { totalCents } = saleTotalsCents(itens.map((i) => i.data), 0);
    expect(totalCents).toBe(8968);
    const razao = splitRevenueCredit(totalCents, (await loadSalePackageInfo('u1', 's1')).revenueByNature);
    expect(razao.map((l) => [l.accountCode, l.creditCents])).toEqual([['3.1', 302], ['3.3', 8666]]);
    const sub = ratearReceita(totalCents / 100, await loadSaleRevenueLines('u1', 's1'));
    expect(sub.map((l) => l.receitaCents).sort((a, b) => a - b)).toEqual([302, 333, 8333]);
  });

  it('desconto incondicional por item sai em centavos da linha já arredondada', async () => {
    findRowsByFieldValue.mockResolvedValue([{ id: 'b', data: { ...itens[1].data, discountCents: 33 } }]);
    findDataById.mockResolvedValue({ id: 's1', dynamicTableId: 'sales-t', data: { discountKind: 'UNCONDITIONAL' } });
    expect((await loadSaleRevenueLines('u1', 's1')).map((l) => l.lineReais)).toEqual([83]);
  });
});
