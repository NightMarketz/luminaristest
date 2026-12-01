import { describe, it, expect } from 'vitest';
import { emptyNfceCscForm, toPutNfceCsc } from '../nfceCscForm';

/**
 * BAL-9: o ambiente não vem sugerido; só campo vazio barra (formato do ID e do CSC é do servidor); o corpo tem as 3
 * chaves do DTO e nada além.
 */
describe('nfceCscForm (BAL-9)', () => {
  it('formulário em branco: nada sugerido, nem ambiente', () => {
    expect(emptyNfceCscForm()).toEqual({ ambiente: '', cscId: '', csc: '' });
  });

  it('corpo com ambiente, cscId e csc aparados', () => {
    expect(toPutNfceCsc({ ambiente: 'producao', cscId: ' 1 ', csc: ' ABC ' })).toEqual({
      ok: true,
      body: { ambiente: 'producao', cscId: '1', csc: 'ABC' },
    });
  });

  it.each([
    [{ ambiente: '', cscId: '1', csc: 'x' }, 'ambienteRequired'],
    [{ ambiente: 'teste', cscId: '1', csc: 'x' }, 'ambienteRequired'],
    [{ ambiente: 'homologacao', cscId: '  ', csc: 'x' }, 'cscIdRequired'],
    [{ ambiente: 'homologacao', cscId: '1', csc: '  ' }, 'cscRequired'],
  ] as const)('%j barra com %s', (form, erro) => {
    expect(toPutNfceCsc(form)).toEqual({ ok: false, error: erro });
  });

  it('formato do ID e do CSC não é validado aqui (é do servidor)', () => {
    expect(toPutNfceCsc({ ambiente: 'homologacao', cscId: 'abc', csc: 'curto' }).ok).toBe(true);
  });
});
