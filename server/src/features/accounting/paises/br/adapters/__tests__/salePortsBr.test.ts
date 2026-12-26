/**
 * BE-INCR-PAIS-NA-BORDA-F5 P4 — os dois adaptadores do BR que a venda usa por porta: a política tributária da guarda fiscal e
 * o recebimento na base do DAS. Só repassam, então o teste confere o que chega do outro lado.
 */
const maybeRecordRecebimento = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('../../../../services/bridges/ReceitaFiscalRecebimentoBridge', () => ({
  ...jest.requireActual('../../../../services/bridges/ReceitaFiscalRecebimentoBridge'),
  maybeRecordRecebimento: (...a: unknown[]) => maybeRecordRecebimento(...a),
}));

import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { CRITERIO_CARGA_LEGAL_BASIS, POLITICA_PADRAO } from '../../../../models/taxOptimization';
import { SaleTaxPolicyBr } from '../SaleTaxPolicyBr';
import { saleReceiptTaxBr } from '../SaleReceiptTaxBr';

const scope = { ownerUserId: 'dono-1', actorUserId: 'ator-1', unitId: 'unit-1' } as unknown as AccountingScope;

describe('SaleTaxPolicyBr', () => {
  function build() {
    const custos = new Map([['srv-1', { custoCents: 100n, catalogoMinimoCents: null }]]);
    const tax = {
      politicaVigente: jest.fn(async () => POLITICA_PADRAO),
      custosDeServicoVigentes: jest.fn(async () => custos as never),
      hasActiveAccountant: jest.fn(async () => true),
      proposeSystem: jest.fn(async (..._a: unknown[]) => 'sug-1'),
      aceita: jest.fn(async () => true),
      auditGuardBlocked: jest.fn(async () => undefined),
      assertCanCheckSale: jest.fn(),
    };
    return { porta: new SaleTaxPolicyBr(tax), tax, custos };
  }

  it('repassa a política, os custos, o contador, o aceite e a trilha com os mesmos argumentos', async () => {
    const { porta, tax, custos } = build();
    const kit = { practice: 'PRINCIPAL_ACESSORIO', subjectType: 'SALE_KIT', subjectId: 'v1:k1' } as const;
    expect(await porta.politicaVigente(scope, '2026-10-20')).toBe(POLITICA_PADRAO);
    expect(await porta.custosDeServicoVigentes(scope, ['srv-1'], '2026-10-20')).toBe(custos);
    expect(await porta.hasActiveAccountant(scope)).toBe(true);
    expect(await porta.aceita(scope, kit)).toBe(true);
    await porta.auditGuardBlocked(scope, 'v1', 'PROPORCIONAL_CATALOGO', ['COMBO_ABAIXO_DO_CUSTO']);

    expect(tax.politicaVigente).toHaveBeenCalledWith(scope, '2026-10-20');
    expect(tax.custosDeServicoVigentes).toHaveBeenCalledWith(scope, ['srv-1'], '2026-10-20');
    expect(tax.hasActiveAccountant).toHaveBeenCalledWith(scope);
    expect(tax.aceita).toHaveBeenCalledWith(scope, kit);
    expect(tax.auditGuardBlocked).toHaveBeenCalledWith(scope, 'v1', 'PROPORCIONAL_CATALOGO', ['COMBO_ABAIXO_DO_CUSTO']);
  });

  it('a recusa de permissão chega a quem chamou', () => {
    const { porta, tax } = build();
    tax.assertCanCheckSale.mockImplementation(() => {
      throw new Error('sem permissão');
    });
    expect(() => porta.assertCanCheckSale(scope)).toThrow('sem permissão');
    expect(tax.assertCanCheckSale).toHaveBeenCalledWith(scope);
  });

  it('a sugestão sai com a base legal do BR, que quem chama não informa', async () => {
    const { porta, tax } = build();
    const sugestao = { practice: 'CRITERIO_CARGA', subjectType: 'UNIT', subjectId: 'unit-1', estimatedSavingCents: 90n, calc: { saleId: 'v1' } } as const;
    expect(await porta.proposeSystem(scope, sugestao)).toBe('sug-1');
    expect(tax.proposeSystem.mock.calls).toEqual([[scope, { ...sugestao, legalBasis: CRITERIO_CARGA_LEGAL_BASIS }]]);
  });

  it('kit: o acessório segue o principal só com o aceite e só a partir de 2027', () => {
    const { porta } = build();
    expect(porta.naturezaDoItemDoKit('REVENDA', 'SERVICO', true, '2027-01-01')).toBe('SERVICO');
    expect(porta.naturezaDoItemDoKit('REVENDA', 'SERVICO', true, '2026-12-31')).toBe('REVENDA');
    expect(porta.naturezaDoItemDoKit('REVENDA', 'SERVICO', false, '2027-01-01')).toBe('REVENDA');
  });
});

describe('saleReceiptTaxBr', () => {
  it.each([true, false])('normaliza a linha da venda no dono do escopo e repassa (só pacote: %s)', async (soPacote) => {
    maybeRecordRecebimento.mockClear();
    await saleReceiptTaxBr.espelhar(scope, { id: 'v1', data: { unitId: 'unit-1', totalAmount: 150, paymentMethod: 'Pix' } }, soPacote);
    expect(maybeRecordRecebimento.mock.calls).toEqual([
      [scope, { ownerUserId: 'dono-1', saleId: 'v1', unitId: 'unit-1', amount: 150, paymentMethod: 'Pix', isAllPackage: soPacote }],
    ]);
  });
});
