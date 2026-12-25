import { enderecoDoTomador, tpRetIssqn } from '../enderecoTomador';
import { codigoIbgeDoMunicipio } from '../municipiosIbge';

const COMPLETO = {
  street: 'Rua das Flores',
  addressNumber: '100',
  addressComplement: 'Sala 2',
  neighborhood: 'Centro',
  zipCode: '01001-000',
  city: 'São Paulo',
  state: 'SP',
};

describe('codigoIbgeDoMunicipio (Anexo A v1.00)', () => {
  it.each([
    ['SP', 'São Paulo', '3550308'],
    ['sp', '  sao   paulo ', '3550308'],
    ['RO', "Alta Floresta D'Oeste", '1100015'],
    ['RO', 'ALTA FLORESTA D’OESTE', '1100015'],
    ['DF', 'Brasília', '5300108'],
    ['MA', 'São Luís', '2111300'],
    ['TO', 'Palmas', '1721000'],
    ['PR', 'Palmas', '4117602'],
  ])('%s / %s ⇒ %s', (uf, cidade, esperado) => {
    expect(codigoIbgeDoMunicipio(uf, cidade)).toBe(esperado);
  });

  it.each([
    ['RJ', 'São Paulo'],
    ['SP', 'S. Paulo'],
    ['XX', 'São Paulo'],
    ['constructor', 'São Paulo'],
    ['SP', ''],
  ])('%s / %s não aproxima: null', (uf, cidade) => {
    expect(codigoIbgeDoMunicipio(uf, cidade)).toBeNull();
  });
});

describe('enderecoDoTomador (F-DFE-14 a)', () => {
  it('cadastro completo ⇒ toma/end com cMun e CEP só com dígitos', () => {
    expect(enderecoDoTomador(COMPLETO)).toEqual({
      end: { endNac: { cMun: '3550308', CEP: '01001000' }, xLgr: 'Rua das Flores', nro: '100', xCpl: 'Sala 2', xBairro: 'Centro' },
      faltantes: [],
    });
  });

  it('complemento vazio não vai; número gravado como número vai como texto', () => {
    const { end } = enderecoDoTomador({ ...COMPLETO, addressComplement: ' ', addressNumber: 100 });
    expect(end).not.toHaveProperty('xCpl');
    expect(end?.nro).toBe('100');
  });

  it.each([
    ['street', /falta a rua/],
    ['addressNumber', /falta o número/],
    ['neighborhood', /falta o bairro/],
    ['zipCode', /falta o CEP/],
    ['city', /falta a cidade/],
    ['state', /falta a UF/],
  ])('sem %s ⇒ uma pendência com o nome do campo', (campo, motivo) => {
    const r = enderecoDoTomador({ ...COMPLETO, [campo]: null });
    expect(r.end).toBeNull();
    expect(r.faltantes).toEqual([expect.stringMatching(motivo)]);
  });

  it.each([
    ['CEP curto', { zipCode: '0100' }, /8 dígitos/],
    ['CEP com 5 dígitos', { zipCode: '01001' }, /8 dígitos/],
    ['CEP com 6 dígitos', { zipCode: '01001-0' }, /8 dígitos/],
    ['CEP com 7 dígitos', { zipCode: '01001-00' }, /8 dígitos/],
    ['CEP com 9 dígitos', { zipCode: '01001-0000' }, /8 dígitos/],
    ['CEP com letra', { zipCode: '01001-00A' }, /8 dígitos/],
    ['cidade de outra UF', { state: 'RJ' }, /tabela de municípios/],
    ['bairro longo', { neighborhood: 'b'.repeat(61) }, /passa de 60/],
  ])('%s ⇒ pendência, sem o dado do cliente na mensagem', (_nome, troca, motivo) => {
    const r = enderecoDoTomador({ ...COMPLETO, ...troca });
    expect(r.end).toBeNull();
    expect(r.faltantes).toEqual([expect.stringMatching(motivo)]);
    for (const valor of Object.values(troca)) expect(r.faltantes[0]).not.toContain(` ${valor} `);
  });

  it('cadastro vazio lista as seis pendências de uma vez', () => {
    expect(enderecoDoTomador({}).faltantes).toHaveLength(6);
  });
});

describe('tpRetIssqn ([311])', () => {
  it('só é 2 com o perfil ligado e tomador CNPJ', () => {
    expect(tpRetIssqn(true, { cnpj: '11222333000181', xNome: 'X' })).toBe(2);
    expect(tpRetIssqn(true, { cpf: '11144477735', xNome: 'X' })).toBe(1);
    expect(tpRetIssqn(false, { cnpj: '11222333000181', xNome: 'X' })).toBe(1);
    expect(tpRetIssqn(true, null)).toBe(1);
  });
});
