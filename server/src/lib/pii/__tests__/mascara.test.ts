import { cnpjCheckDigits, isValidCnpj } from '../../cnpj';
import { isValidCpf } from '../../cpf';
import { mascararCpf, mascararDadosPessoais as m } from '../mascara';

describe('mascararDadosPessoais', () => {
  it.each([
    '529.982.247-25', '52998224725', '529 982 247 25', '529.982.247.25', '529-982-247-25', '529.982.247–25',
    '529.982.247 - 25', '529\u00a0982\u00a0247\u00a025', '000.000.001-91',
    '529.982.247/25', '529.982.247 / 25', '529.982.247—25', '529.982.247\u221225', '529\u202f982\u202f247\u202f25',
    '529\t982\t247\t25', '529.982.247\u200b-25',
  ])('CPF: %s', (cpf) => {
    expect(m(`o cliente ${cpf}, ok`)).toBe('o cliente [CPF], ok');
    expect(m(cpf)).toBe('[CPF]');
  });

  it.each([
    '11.222.333/0001-81', '11222333000181', '11 222 333 0001 81', '11222333/0001-81', '11.222.333/0001 - 81',
    '11.222.333-0001-81', '11.222.333.0001-81', '11.222.333/0001/81', '11222333/0001/81', '11.222.333/0001—81', '11.222.333 — 0001-81',
    '12.ABC.345/01DE-35', '12.abc.345/01de-35', '12ABC34501DE35',
  ])('CNPJ, numérico e alfanumérico: %s', (cnpj) => {
    expect(m(`da empresa ${cnpj}.`)).toBe('da empresa [CNPJ].');
  });

  it.each(['ana@exemplo.com', 'ana.maria+nota@mail.exemplo.com.br', 'JOSÉ_1@exemplo.com', "d'avila@ex-emplo.io"])(
    'e-mail: %s', (email) => {
      expect(m(`mande para <${email}>.`)).toBe('mande para <[e-mail]>.');
      expect(m(`mailto:${email}, hoje`)).toBe('mailto:[e-mail], hoje');
    });

  it.each([
    '(11) 98765-4321', '(11)98765-4321', '11 98765-4321', '11987654321', '11 9 8765-4321', '011 98765-4321',
    '+55 (11) 98765-4321', '+5511987654321', '5511987654321', '11 98765 4321', '11.98765.4321', '(21) 3344-5566',
    '21 3344 5566', '2133445566', '55 99876-5432', '98765-4321',
    '98765–4321', '(11) — 98765—4321', '11\u202f98765\u202f4321', '0xx11 3344-5566', '0xx 11 3344-5566', '11 98765\u22124321', '(0xx11) 3344-5566', '0055 11 98765-4321',
    '015 11 98765-4321',
  ])('telefone: %s', (telefone) => {
    expect(m(`ligue ${telefone} hoje`)).toBe('ligue [telefone] hoje');
  });

  it('rótulo colado, lista sem espaço e mais de um dado no mesmo texto', () => {
    expect(m('CPF52998224725 cpf:529.982.247-25 tel11987654321 (cnpj11222333000181)'))
      .toBe('CPF[CPF] cpf:[CPF] tel[telefone] (cnpj[CNPJ])');
    expect(m('52998224725,11987654321;ana@exemplo.com\n11222333000181')).toBe('[CPF],[telefone];[e-mail]\n[CNPJ]');
    expect(m('https://wa.me/5511987654321')).toBe('https://wa.me/[telefone]');
  });

  it.each([
    'nº', 'nº ', 'Nº', 'N.º', 'n.º ', 'nª', 'n°', 'n° ', 'nro', 'nro.', 'nro. ', 'nr', 'no', 'n', 'n.', 'num.', 'número', '№',
    '#', '# ', ':', ': ', '-', ' - ', '—', ' — ', '–', '\u00a0', '/', '=', '"', '*', '_', '|', 'CPFnº', 'doc', 'contato', 'whats',
  ])('depois de "%s", documento e telefone saem, com e sem pontuação', (antes) => {
    for (const [cru, limpo] of [
      ['529.982.247-25', '[CPF]'], ['52998224725', '[CPF]'], ['11.222.333/0001-81', '[CNPJ]'], ['11222333000181', '[CNPJ]'],
      ['11987654321', '[telefone]'], ['11 98765-4321', '[telefone]'],
    ] as const) expect(m(`é ${antes}${cru}, ok`)).toBe(`é ${antes}${limpo}, ok`);
  });

  it('documento com a pontuação completa sai mesmo colado em palavra, dos dois lados', () => {
    expect(m('cliente529.982.247-25e empresa11.222.333/0001-81da')).toBe('cliente[CPF]e empresa[CNPJ]da');
  });

  it.each(['.', '-', '/', ',', '—', 'º'])('dados unidos por "%s" saem todos', (junta) => {
    const crus = ['11987654321', '11912345678', '529.982.247-25', '11222333000181', '52998224725', '(21) 3344-5566'];
    for (const a of crus) for (const b of crus) expect(m(`${a}${junta}${b}`)).not.toMatch(/\d/);
  });

  it('engano conhecido: números vizinhos que formam um telefone (L-20261216-221027-be6a)', () => {
    expect(m('itens 11 2026-2027')).toBe('itens [telefone]');
  });

  it.each([
    'merge do #1653 e dos PRs 1644-1651, linhas 745-790',
    'f00e874fb4755ef6c7fcdd538ed6c07740ec342e 8a8f432a7 1234567 a52998224725 52998224725b',
    'L-20261203-231110-dc0d, L-20261216-153140-b321, D-2026-12-10-HARNESS',
    'L-20261124-193622-4901 L-20261121-193958-0736 (L-20261203-133547-9540) `L-20261203-162316-3216`',
    'L-20261121-220641-5322 L-20261127-123508-b4d4 L-20261121-163230-3c1b 20261121 220641', // a data e a hora passam no dígito de CNPJ
    'PR nº1654, nº 920c2e385, nº 2026-12-16, commit nºf00e874fb4755ef6c7fcdd538ed6c07740ec342e',
    '2026-12-16T20:48:24.331Z 16/12/2026 20:48, 20261216-153140, 2026-2027, 20261216',
    'R$ 1.234.567,89; R$ 52998224725; 52998224725,50; 2133445566.00; 11.345.678,00; 0.52998224725',
    'https://github.com/o/r/actions/runs/49911197031/job/49911197031',
    'zod@4.1.0, @types/node, implementador@main, v1.10.3, 127.0.0.1',
    '3f2a1198-3344-4566-9987-521133445566ab, CEP 01310-100, porta 3000',
    '0123456789012, an52998224725, IMPLEMENTACAO12, os dev que vao 35, 12abc34501de35',
    '529.982.247-26 111.111.111-11 11.222.333/0001-82 00000000000000',
    'pedidos 2033445566, 5233445566 e 2320261216',
    '[CPF] [CNPJ] [e-mail] [telefone]', '', 'libere a tarefa, pode seguir',
  ])('fica igual: %s', (texto) => {
    expect(m(texto)).toBe(texto);
  });

  it('nenhum id de lacuna com final numérico é mascarado, em qualquer hora do dia', () => {
    const ids = Array.from({ length: 86_400 }, (_, i) => {
      const [dia, hora] = new Date(Date.UTC(2026, 11, 16) + i * 1000).toISOString().replace(/[-:]/g, '').slice(0, 15).split('T');
      return `L-${dia}-${hora}-${String((i * 7_919) % 10_000).padStart(4, '0')}`;
    });
    expect(ids.filter((id) => m(id) !== id)).toEqual([]);
  });

  it('data e hora em 14 dígitos fica, mesmo quando o dígito de CNPJ confere; matriz com cara de data, não', () => {
    const datas: string[] = [];
    for (let i = 0; i < 86_400; i += 1) {
      const base = new Date(Date.UTC(2026, 11, 16) + i * 1000).toISOString().replace(/\D/g, '').slice(0, 14);
      if (isValidCnpj(base) && base.slice(8, 12) !== '0001') datas.push(base);
    }
    expect(datas.length).toBeGreaterThan(100);
    expect(datas.map(m)).toEqual(datas);
    expect(m(`202612160001${cnpjCheckDigits('202612160001')}`)).toBe('[CNPJ]');
  });

  it('o dígito é o mesmo de lib/cpf e lib/cnpj', () => {
    const letras = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let i = 0; i < 20_000; i += 1) {
      const cpf = `000${String(i * 49_999)}`.slice(-11).padStart(11, '0');
      expect(m(`${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`) === '[CPF]').toBe(isValidCpf(cpf));
    }
    for (let i = 0; i < 2_000; i += 1) {
      const b = Array.from({ length: 12 }, (_, p) => letras[(i * (p + 7) + p * p) % 36]).join('');
      const pontuar = (dv: string): string => `${b.slice(0, 2)}.${b.slice(2, 5)}.${b.slice(5, 8)}/${b.slice(8)}-${dv}`;
      const dv = cnpjCheckDigits(b);
      expect(m(pontuar(dv))).toBe('[CNPJ]');
      const errado = String((Number(dv) + 1) % 100).padStart(2, '0');
      expect(m(pontuar(errado))).toBe(pontuar(errado));
    }
  });

  it('mascararCpf troca só o CPF que confere: telefone, CNPJ, e-mail e CPF errado ficam', () => {
    const resto = '(11) 98765-4321 11.222.333/0001-81 ana@exemplo.com 529.982.247-26 11987654321';
    expect(mascararCpf(`529.982.247-25 ${resto} 52998224725`)).toBe(`[CPF] ${resto} [CPF]`);
  });

  it('aplicar de novo não muda nada, e texto longo não trava', () => {
    const texto = 'Ana 529.982.247-25 ana@exemplo.com (11) 98765-4321 11.222.333/0001-81';
    expect(m(m(texto))).toBe(m(texto));
    const antes = Date.now();
    for (const parte of ['a', '1', 'a.', '9 ', 'a@', '@a.', '1 - ', 'A1']) m(parte.repeat(50_000));
    expect(Date.now() - antes).toBeLessThan(3_000);
  });
});
