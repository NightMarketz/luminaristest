import { parseTable, serializeTable } from '../spreadsheet';

const table = {
  headers: ['linha', 'nome', 'valor'],
  rows: [[2, '=1+1', -100.5], [3, '+55 11', '-100'], [4, '@x;y', 'José'], [5, '-a "b"', null]],
};

describe('escritor de CSV para o Excel brasileiro (IP-4)', () => {
  it('sai com `;`, BOM, apóstrofo em todo texto que começa com = + - @ e número com vírgula', async () => {
    const out = (await serializeTable(table, 'csv', { excelBr: true })).toString('utf8');
    expect(out).toBe(
      '﻿linha;nome;valor\r\n2;\'=1+1;-100,5\r\n3;\'+55 11;\'-100\r\n4;"\'@x;y";José\r\n5;"\'-a ""b""";',
    );
  });

  it('o nosso leitor lê o arquivo de volta com as colunas separadas e os acentos', async () => {
    const back = await parseTable(await serializeTable(table, 'csv', { excelBr: true }), 'csv');
    expect(back.headers).toEqual(table.headers);
    expect(back.rows[2]).toEqual(['4', "'@x;y", 'José']);
  });

  it('sem pedir o modo, o CSV sai byte a byte como antes (export contábil)', async () => {
    const out = (await serializeTable(table, 'csv')).toString('utf8');
    expect(out).toBe(
      '﻿linha,nome,valor\r\n2,\'=1+1,-100.5\r\n3,\'+55 11,-100\r\n4,\'@x;y,José\r\n5,"\'-a ""b""",',
    );
  });
});
