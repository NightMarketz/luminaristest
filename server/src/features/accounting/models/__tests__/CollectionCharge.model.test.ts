import { aprovadaSemBaixa } from '../CollectionCharge.model';

const dia = (n: number) => new Date(Date.UTC(2026, 11, n, 12));
const cobranca = (status: string, reais: number, criada: number) => ({ status, amountCents: BigInt(reais * 100), createdAt: dia(criada), paidAt: status === 'PAID' ? dia(criada) : null });
const recibo = (reais: number, criado: number, status = 'ACTIVE') => ({ status, amountCents: BigInt(reais * 100), createdAt: dia(criado) });

describe('aprovadaSemBaixa — lacuna 3894', () => {
  it.each([
    ['sem cobrança', [], [], false],
    ['só cobrança não paga', [cobranca('EXPIRED', 100, 1), cobranca('CANCELLED', 100, 2)], [], false],
    ['paga e sem recibo', [cobranca('PAID', 100, 1)], [], true],
    ['paga e com a baixa', [cobranca('PAID', 100, 1)], [recibo(100, 2)], false],
    ['baixa cancelada volta a pender', [cobranca('PAID', 100, 1)], [recibo(100, 2, 'CANCELLED')], true],
    ['recibo anterior à cobrança não a quita', [cobranca('PAID', 70, 5)], [recibo(30, 1)], true],
    ['recibo menor, posterior, não a quita', [cobranca('PAID', 70, 1)], [recibo(20, 2)], true],
    ['baixada, com o recibo anterior cancelado depois', [cobranca('PAID', 70, 5)], [recibo(30, 1, 'CANCELLED'), recibo(70, 6)], false],
    ['a 1ª baixada e a 2ª não', [cobranca('PAID', 70, 1), cobranca('PAID', 30, 5)], [recibo(70, 2)], true],
    ['as duas baixadas', [cobranca('PAID', 70, 1), cobranca('PAID', 30, 5)], [recibo(70, 2), recibo(30, 6)], false],
  ])('%s', (_nome, charges, receipts, pendente) => {
    expect(aprovadaSemBaixa(charges, receipts) !== null).toBe(pendente);
  });

  it('devolve a última paga, cuja data vai na mensagem', () => {
    const ultima = cobranca('PAID', 30, 5);
    expect(aprovadaSemBaixa([ultima, cobranca('PAID', 70, 1)], [])).toBe(ultima);
  });
});
