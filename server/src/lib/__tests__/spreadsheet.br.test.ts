import { parseTable } from '../spreadsheet';

const csv = async (text: string) => parseTable(Buffer.from(text, 'utf8'), 'csv');

describe('leitor de CSV brasileiro (IP-1)', () => {
  it('detecta `;` pelo cabeçalho e não quebra o texto que tem vírgula', async () => {
    const t = await csv('nome;preco\r\nCorte, escova;1.234,56\r\n');
    expect(t.headers).toEqual(['nome', 'preco']);
    expect(t.rows).toEqual([['Corte, escova', '1.234,56']]);
  });

  it('detecta tabulação', async () => {
    const t = await csv('nome\temail\nJosé\ta@b.co\n');
    expect(t.headers).toEqual(['nome', 'email']);
    expect(t.rows).toEqual([['José', 'a@b.co']]);
  });

  it('só conta separador fora de aspas', async () => {
    const t = await csv('"a;b;c",d\n1,2\n');
    expect(t.headers).toEqual(['a;b;c', 'd']);
    expect(t.rows).toEqual([['1', '2']]);
  });

  it('empate fica com `;`', async () => {
    const t = await csv('a;b,c\n1;2,3\n');
    expect(t.headers).toEqual(['a', 'b,c']);
    expect(t.rows).toEqual([['1', '2,3']]);
  });

  it('arquivo só com vírgula lê como antes', async () => {
    const t = await csv('﻿code,name\r\n1.1,"Banco, Caixa"\r\n');
    expect(t).toEqual({ headers: ['code', 'name'], rows: [['1.1', 'Banco, Caixa']] });
  });
});
