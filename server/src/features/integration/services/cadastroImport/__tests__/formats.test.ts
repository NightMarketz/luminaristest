import type { TypedCell } from '../../../../../lib/spreadsheet';
import { formatPhone, isFormulaError, parseBarcode, parseCep, parseEmail, parseInteger, parseTaxId, parseUf, parseUsage, parseYesNo, taxIdKey } from '../formats';

const str = (text: string): TypedCell => ({ text, kind: 'string' });
const num = (n: number): TypedCell => ({ text: String(n), kind: 'number', number: n });

describe('formatos de cadastro (IP-11)', () => {
  it('CNPJ alfanumérico: mesmos dígitos com letras diferentes nunca comparam iguais (critério 12)', () => {
    expect(parseTaxId(str('12abc34501de35'))?.value).toBe('12.ABC.345/01DE-35');
    expect(parseTaxId(str('12.AAA.345/01FA-35'))?.value).toBe('12.AAA.345/01FA-35');
    expect(taxIdKey('12.ABC.345/01DE-35')).not.toBe(taxIdKey('12.AAA.345/01FA-35'));
    expect(taxIdKey(' 12.abc.345/01de-35 ')).toBe('12ABC34501DE35');
  });

  it('só aceita com dígito verificador', () => {
    expect(parseTaxId(str('12.ABC.345/01DE-36'))).toBeNull();
    expect(parseTaxId(str('123.456.789-00'))).toBeNull();
    expect(parseTaxId(str('111.111.111-11'))).toBeNull();
    expect(parseTaxId(str('abc'))).toBeNull();
  });

  it('completa os zeros que o Excel comeu, só em valor de 8 a 10 ou 12 a 13 dígitos (critério 3)', () => {
    expect(parseTaxId(num(1234567890))?.value).toBe('012.345.678-90');
    expect(parseTaxId(num(1222333000181))).toBeNull(); // DV não confere com o zero: não vira outro documento
    expect(parseTaxId(str('1234567'))).toBeNull();
    expect(parseTaxId(str('12345678909'))?.padded).toBeNull();
    expect(parseTaxId(str('1234567890'))?.padded).toBe('CPF');
    expect(parseTaxId(str('11.222.333/0001-81'))?.value).toBe('11.222.333/0001-81');
    expect(parseTaxId(str('12345678909'))?.value).toBe('123.456.789-09');
  });

  it('telefone no formato da tela', () => {
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321');
    expect(formatPhone('(11) 3333.4444')).toBe('(11) 3333-4444');
    expect(formatPhone('98765-4321')).toBeNull();
    expect(formatPhone('11 98765-4321 ramal 2')).toBeNull();
  });

  it('CEP, UF, e-mail, uso, ativo e inteiro', () => {
    expect(parseCep(str('01001000'))).toBe('01001-000');
    expect(parseCep(num(1001000))).toBe('01001-000');
    expect(parseCep(str('1001000'))).toBeNull();
    expect([parseUf(' sp '), parseUf('XX')]).toEqual(['SP', null]);
    expect([parseEmail(' A@B.com '), parseEmail('a@b')]).toEqual(['a@b.com', null]);
    expect(['Venda', 'interno', 'AMBOS', 'outro'].map(parseUsage)).toEqual(['Sale', 'Internal Use', 'Both', null]);
    expect(['Sim', 'não', 'talvez'].map(parseYesNo)).toEqual([true, false, null]);
    expect([parseUsage('constructor'), parseYesNo('toString')]).toEqual([null, null]);
    expect(['#N/A', '#REF!', '#12', 'a#N/A'].map(isFormulaError)).toEqual([true, true, false, false]);
    expect([parseInteger(str('45')), parseInteger(num(45)), parseInteger(num(1.5)), parseInteger(str('1,5'))]).toEqual([45, 45, null, null]);
  });

  it('código de barras: só a célula numérica que perdeu o zero é completada, e só se o dígito fechar (CP-26)', () => {
    expect(parseBarcode(str(' 789 1000 315507 '))).toEqual({ value: '7891000315507', padded: false });
    expect(parseBarcode(num(7891000315507))).toEqual({ value: '7891000315507', padded: false });
    // 036000291452 (UPC-A) e 01234565 (GTIN-8) numa célula numérica.
    expect(parseBarcode(num(36000291452))).toEqual({ value: '036000291452', padded: true });
    expect(parseBarcode(num(1234565))).toEqual({ value: '01234565', padded: true });
    // Texto com um dígito a menos é erro de digitação, não zero comido.
    expect(parseBarcode(str('36000291452'))).toBeNull();
    // O dígito não fecha, curto demais, decimal, data, notação do Excel.
    expect([num(36000291453), num(12345), num(7891000.5)].map(parseBarcode)).toEqual([null, null, null]);
    expect(parseBarcode({ text: '2027-01-31', kind: 'date', isoDate: '2027-01-31' })).toBeNull();
    expect(parseBarcode(str('7,891E+12'))).toBeNull();
  });
});
