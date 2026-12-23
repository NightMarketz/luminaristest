import { describe, it, expect } from 'vitest';
import { extractRowData, normalizeRows } from '../normalizers';

describe('normalizers', () => {
  it('achata a linha com data e deixa a linha plana como está', () => {
    expect(extractRowData({ id: 'a', data: { total: 5 } })).toEqual({ id: 'a', total: 5 });
    const flat = { id: 'b', total: 1 };
    expect(extractRowData(flat)).toBe(flat);
    expect(extractRowData(null)).toEqual({});
  });

  it('o id da linha vence o de dentro dos dados; sem id vira vazio; não-lista vira lista vazia', () => {
    expect(normalizeRows([{ id: 'a', data: { id: 'outro' } }, { total: 2 }])).toEqual([{ id: 'a' }, { total: 2, id: '' }]);
    expect(normalizeRows(undefined as never)).toEqual([]);
  });
});
