import { describe, it, expect, vi } from 'vitest';
import { formatRelatedDisplayValue } from '../relation-utils.client';

vi.mock('@/lib/services/dynamic-table.service', () => ({ DynamicTableService: {} }));

// L-20261222-150616-c693: o campo apagado passa a ser gravado como null; o rótulo não pode virar o texto "null".
describe('formatRelatedDisplayValue com null', () => {
  it('campo de exibição null cai no próximo rótulo, depois no id', () => {
    expect(formatRelatedDisplayValue({ id: 'r1', data: { description: null, title: 'Aluguel' } }, 'description')).toBe('Aluguel');
    expect(formatRelatedDisplayValue({ id: 'r1', data: { name: null } }, 'name')).toBe('r1');
  });
});
