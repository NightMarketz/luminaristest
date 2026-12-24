import { CADASTRO_COLUMNS, mapHeaders } from '../columns';

describe('colunas da planilha de cadastro (IP-9)', () => {
  it('aceita pt e en, sem diferenciar maiúscula, acento, espaço nas pontas nem o `*` do modelo', () => {
    const { columns, ignored } = mapHeaders('IMPORT_SERVICES', [' Código ', 'NAME*', 'Categoria *', 'price', 'DURAÇAO_MIN', 'cor', '']);
    expect(columns.map((c) => [c.column.name, c.index])).toEqual([
      ['codigo', 0], ['nome', 1], ['categoria', 2], ['preco', 3], ['duracao_min', 4],
    ]);
    expect(ignored).toEqual(['cor']);
  });

  it('critério 15: sem a coluna obrigatória é 400 com o nome dela', () => {
    expect(() => mapHeaders('IMPORT_CUSTOMERS', ['email'])).toThrow('Falta a coluna obrigatória "nome"');
    expect(() => mapHeaders('IMPORT_SERVICES', ['nome'])).toThrow('"categoria", "preco", "duracao_min"');
  });

  it('coluna repetida (inclusive pt + en) é 400', () => {
    expect(() => mapHeaders('IMPORT_CUSTOMERS', ['nome', 'Name'])).toThrow('A coluna "nome" aparece mais de uma vez');
  });

  it('as obrigatórias são as do §4 e nenhum nome se repete', () => {
    const required = Object.values(CADASTRO_COLUMNS).map((cols) => cols.filter((c) => c.required).map((c) => c.name));
    expect(required).toEqual([['nome'], ['nome'], ['nome', 'categoria', 'preco', 'duracao_min'], ['sku_ou_codigo', 'quantidade', 'custo_unitario']]);
    for (const cols of Object.values(CADASTRO_COLUMNS)) {
      expect(new Set(cols.map((c) => c.name)).size).toBe(cols.length);
    }
  });
});
