import { describe, it, expect } from 'vitest';
import { groupVariants, previewVariants } from '../variantGroups';

const p = (id: string, data: Record<string, unknown> = {}) => ({ id, data: { name: id, ...data } }) as never;
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

const esmalte = p('esmalte', { name: 'Esmalte', variantGroup: 'esmalte', color: 'Vermelho' });
const nude = p('nude', { name: 'Esmalte Nude', variantGroup: 'esmalte', color: 'Nude' });
const rosa = p('rosa', { name: 'Esmalte Rosa', variantGroup: 'esmalte', color: 'Rosa' });
const cera = p('cera');
const tinta = p('tinta');

describe('groupVariants', () => {
  it('junta o grupo na posição do primeiro membro, com a origem na frente, sem perder nem repetir linha', () => {
    const rows = [cera, nude, tinta, esmalte, rosa];
    const out = groupVariants(rows, rows);
    expect(ids(out.rows)).toEqual(['cera', 'esmalte', 'nude', 'rosa', 'tinta']);
    expect(out.groups.get('esmalte')).toEqual({ name: 'Esmalte', count: 2 });
  });

  it('origem fora do filtro ainda dá nome ao grupo, e a contagem é a da lista', () => {
    const out = groupVariants([nude, cera], [esmalte, nude, rosa, cera]);
    expect(ids(out.rows)).toEqual(['nude', 'cera']);
    expect(out.groups.get('esmalte')).toEqual({ name: 'Esmalte', count: 1 });
  });

  it('sem variação na lista, ou com a origem apagada, não há grupo e a ordem fica igual', () => {
    expect(groupVariants([tinta, esmalte, cera], [tinta, esmalte, cera]).groups.size).toBe(0);
    const orphan = groupVariants([rosa, cera, nude], [rosa, cera, nude]);
    expect(orphan.groups.size).toBe(0);
    expect(ids(orphan.rows)).toEqual(['rosa', 'cera', 'nude']);
  });
});

describe('previewVariants', () => {
  it('desconta o que já existe com a régua do servidor: caixa e espaço não contam', () => {
    expect(previewVariants(esmalte, [esmalte, nude, rosa], ['vermelho', ' NUDE ', 'Azul'], [])).toEqual({ requested: 3, toCreate: 1, existing: 2 });
  });

  it('cruza as duas listas, e um lado vazio não zera o outro', () => {
    expect(previewVariants(tinta, [tinta], ['A', 'B', 'C'], ['P', 'G'])).toEqual({ requested: 6, toCreate: 6, existing: 0 });
    expect(previewVariants(tinta, [tinta], [], ['P', 'G'])).toEqual({ requested: 2, toCreate: 2, existing: 0 });
    expect(previewVariants(tinta, [tinta], [], [])).toEqual({ requested: 0, toCreate: 0, existing: 0 });
  });
});
