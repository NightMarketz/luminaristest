import { describe, it, expect } from 'vitest';
import {
  PRODUCT_CST_PIS_COFINS,
  emptyProductProfileForm,
  toProductProfileForm,
  toUpsertProductFiscalProfile,
  type ProductProfileForm,
} from '../productFiscalProfileForm';
import type { ProductFiscalProfileView } from '../../../../lib/services/productFiscalProfile.service';

/**
 * BAL-7: o mapper devolve o corpo do PUT (mesmas 14 chaves do DTO, todas presentes — PUT total); o formulário em
 * branco não traz valor sugerido; só obrigatório vazio e enum desconhecido barram; formato é do servidor.
 */
const view: ProductFiscalProfileView = {
  productRef: 'p1', ncm: '33051000', cest: '2000100', origem: 1, cfopPadrao: '5102', csosn: '400', cstIcms: '00', uCom: 'UN',
  cEan: '7891000100103', cstPis: '01', cstCofins: '02', ibsCbsCst: '000', ibsCbsClassTrib: '000001', xProd: 'Shampoo 300ml', updatedAt: '2026-12-01T00:00:00.000Z',
};

const filled = (over: Partial<ProductProfileForm> = {}): ProductProfileForm => ({ ...toProductProfileForm(view), ...over });

describe('productFiscalProfileForm (BAL-7)', () => {
  it('formulário em branco: nenhum campo sugerido', () => {
    expect(Object.values(emptyProductProfileForm()).every((v) => v === '')).toBe(true);
  });

  it('ida e volta: view → formulário → corpo reproduz os valores, com as 14 chaves do DTO', () => {
    const built = toUpsertProductFiscalProfile('u1', toProductProfileForm(view));
    if (!built.ok) throw new Error('corpo inválido');
    expect(built.body).toEqual({
      unitId: 'u1', ncm: '33051000', cest: '2000100', origem: 1, cfopPadrao: '5102', csosn: '400', cstIcms: '00', uCom: 'UN',
      cEan: '7891000100103', cstPis: '01', cstCofins: '02', ibsCbsCst: '000', ibsCbsClassTrib: '000001', xProd: 'Shampoo 300ml',
    });
    expect(Object.keys(built.body)).toHaveLength(14);
  });

  it('opcional vazio (ou só espaços) vai null, nunca ""', () => {
    const built = toUpsertProductFiscalProfile('u1', filled({ cest: '', csosn: '', cstIcms: '', ibsCbsCst: ' ', ibsCbsClassTrib: '', xProd: '   ' }));
    if (!built.ok) throw new Error('corpo inválido');
    expect(built.body).toMatchObject({ cest: null, csosn: null, cstIcms: null, ibsCbsCst: null, ibsCbsClassTrib: null, xProd: null });
  });

  it('origem 0 é válida (não é "vazio")', () => {
    const built = toUpsertProductFiscalProfile('u1', filled({ origem: '0' }));
    expect(built).toMatchObject({ ok: true, body: { origem: 0 } });
  });

  it.each([
    ['ncm', 'ncmRequired'],
    ['origem', 'origemRequired'],
    ['cfopPadrao', 'cfopRequired'],
    ['uCom', 'uComRequired'],
    ['cEan', 'cEanRequired'],
    ['cstPis', 'cstPisRequired'],
    ['cstCofins', 'cstCofinsRequired'],
  ] as const)('obrigatório %s vazio barra com %s', (campo, erro) => {
    expect(toUpsertProductFiscalProfile('u1', filled({ [campo]: '  ' }))).toEqual({ ok: false, error: erro });
  });

  it('enum desconhecido e origem não inteira barram; formato de NCM/GTIN NÃO é validado aqui (é do servidor)', () => {
    expect(toUpsertProductFiscalProfile('u1', filled({ cstPis: '03' }))).toEqual({ ok: false, error: 'cstPisInvalid' });
    expect(toUpsertProductFiscalProfile('u1', filled({ cstCofins: 'xx' }))).toEqual({ ok: false, error: 'cstCofinsInvalid' });
    expect(toUpsertProductFiscalProfile('u1', filled({ csosn: '101' }))).toEqual({ ok: false, error: 'csosnInvalid' });
    expect(toUpsertProductFiscalProfile('u1', filled({ cstIcms: '10' }))).toEqual({ ok: false, error: 'cstIcmsInvalid' });
    expect(toUpsertProductFiscalProfile('u1', filled({ origem: '1.5' }))).toEqual({ ok: false, error: 'origemInvalid' });
    expect(toUpsertProductFiscalProfile('u1', filled({ ncm: '12', cEan: 'abc' })).ok).toBe(true);
  });

  it('lista de CST de PIS/COFINS tem os 32 valores do DTO, sem repetição', () => {
    expect(PRODUCT_CST_PIS_COFINS).toHaveLength(32);
    expect(new Set(PRODUCT_CST_PIS_COFINS).size).toBe(32);
  });
});
