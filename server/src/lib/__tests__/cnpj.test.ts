/**
 * lib/cnpj.ts — CNPJ alfanumérico (IN RFB 2.229/2024, NT 2026.004) + chave de acesso NF-e.
 * BRIEF-CNPJ-ALFA comportamentos 1–5. Vetores: exemplo público `12ABC34501DE → 35`, compatibilidade
 * numérica `11222333/0001 → 81`, e os CNPJs/chaves dos fixtures sintéticos corrigidos (comportamento 9).
 * A lib é PURA: nunca lança ValidationError (comportamento 5) — só Error de programação em base inválida.
 */
import {
  CNPJ_REGEX,
  CPF_OR_CNPJ_REGEX,
  CPF_REGEX,
  NFE_CHAVE_REGEX,
  NFSE_CHAVE_REGEX,
  NFSE_DPS_ID_REGEX,
  cnpjCheckDigits,
  isValidCnpj,
  isValidNfeChave,
  nfeChaveCheckDigit,
  stripCnpjMask,
} from '../cnpj';

describe('stripCnpjMask (comportamento 1)', () => {
  it('remove só . / - e espaços, e põe em maiúsculas — nunca apaga letras', () => {
    expect(stripCnpjMask('12.ABC.345/01-DE')).toBe('12ABC34501DE');
    expect(stripCnpjMask('12abc34501de35')).toBe('12ABC34501DE35');
    expect(stripCnpjMask(' 11.222.333/0001-81 ')).toBe('11222333000181');
  });

  it('não valida: caractere fora de máscara permanece (quem rejeita é o DTO/parser)', () => {
    expect(stripCnpjMask('12_ABC')).toBe('12_ABC');
    expect(stripCnpjMask('abc')).toBe('ABC');
  });
});

describe('cnpjCheckDigits (comportamento 2)', () => {
  it('reproduz o exemplo público alfanumérico e os numéricos', () => {
    expect(cnpjCheckDigits('12ABC34501DE')).toBe('35');
    expect(cnpjCheckDigits('112223330001')).toBe('81');
    expect(cnpjCheckDigits('123456780001')).toBe('95');
    expect(cnpjCheckDigits('987654320001')).toBe('98');
  });

  it('lança Error (programação) em base com tamanho errado ou caractere inválido', () => {
    expect(() => cnpjCheckDigits('12345678000')).toThrow(Error);
    expect(() => cnpjCheckDigits('1234567800012')).toThrow(Error);
    expect(() => cnpjCheckDigits('12abc3450 1DE')).toThrow(Error);
    expect(() => cnpjCheckDigits('12abc34501de')).toThrow(Error); // minúscula não é forma canônica
  });
});

describe('isValidCnpj (comportamento 3)', () => {
  it('aceita numérico e alfanumérico com DV corretos', () => {
    expect(isValidCnpj('11222333000181')).toBe(true);
    expect(isValidCnpj('12ABC34501DE35')).toBe(true);
    expect(isValidCnpj('12345678000195')).toBe(true);
  });

  it('rejeita DV errado — inclusive o CNPJ do fixture antigo', () => {
    expect(isValidCnpj('12ABC34501DE36')).toBe(false);
    expect(isValidCnpj('12345678000190')).toBe(false); // fixture antigo: DV correto é 95
    expect(isValidCnpj('98765432000155')).toBe(false); // idem: 98
  });

  it('rejeita tamanho, máscara e minúscula (forma canônica é responsabilidade de quem chama)', () => {
    expect(isValidCnpj('1234567800019')).toBe(false);
    expect(isValidCnpj('123456780001950')).toBe(false);
    expect(isValidCnpj('12.345.678/0001-95')).toBe(false);
    expect(isValidCnpj('12abc34501de35')).toBe(false);
    expect(isValidCnpj('')).toBe(false);
  });

  it('regexes exportados: CNPJ 12 alfanuméricas + 2 dígitos; CPF 11 dígitos; chave 6+12+26', () => {
    expect(CNPJ_REGEX.test('12ABC34501DE35')).toBe(true);
    expect(CNPJ_REGEX.test('12ABC34501DEAB')).toBe(false); // DV tem de ser numérico
    expect(CPF_REGEX.test('88244044940')).toBe(true);
    expect(CPF_REGEX.test('12ABC34501DE35')).toBe(false);
    expect(CPF_OR_CNPJ_REGEX.test('88244044940')).toBe(true);
    expect(CPF_OR_CNPJ_REGEX.test('12ABC34501DE35')).toBe(true);
    expect(CPF_OR_CNPJ_REGEX.test('12abc34501de35')).toBe(false);
    expect(CPF_OR_CNPJ_REGEX.test('1234567890')).toBe(false);
    expect(NFE_CHAVE_REGEX.test('35250912ABC34501DE35550010000000031000000030')).toBe(true);
    expect(NFE_CHAVE_REGEX.test('35250A12ABC34501DE35550010000000031000000030')).toBe(false); // letra fora das posições 7–20
  });
});

describe('nfeChaveCheckDigit / isValidNfeChave (comportamento 4)', () => {
  it('aceita as chaves dos fixtures corrigidos e a variante alfanumérica', () => {
    expect(isValidNfeChave('35250712345678000195550010000000011000000012')).toBe(true);
    expect(isValidNfeChave('35250798765432000198550010000000021000000026')).toBe(true);
    expect(isValidNfeChave('35250912ABC34501DE35550010000000031000000030')).toBe(true);
    expect(nfeChaveCheckDigit('3525071234567800019555001000000001100000001')).toBe(2);
  });

  it('rejeita as chaves antigas (cDV errado) e chave fora do formato', () => {
    expect(isValidNfeChave('35250712345678000190550010000000011000000017')).toBe(false);
    expect(isValidNfeChave('35250798765432000155550010000000021000000025')).toBe(false);
    expect(isValidNfeChave('3525071234567800019555001000000001100000001')).toBe(false); // 43
    expect(isValidNfeChave('35250712345678000195550010000000011000000012X')).toBe(false);
  });

  it('lança Error (programação) se não receber 43 posições', () => {
    expect(() => nfeChaveCheckDigit('123')).toThrow(Error);
  });
});

describe('NFSE_CHAVE_REGEX — chave da NFS-e nacional (TSChaveNFSe, 50 posições)', () => {
  // município(7) + ambiente(1) + tipo de inscrição(1) + inscrição(14) + número(13) + AnoMês(4) + série(5) + código(4) + DV(1)
  const chave = (tipo: string, inscricao: string) => `35503082${tipo}${inscricao}000000000004226091234567890`;
  const ALFA = chave('2', '12ABC34501DE35');
  const trocar = (posicao: number, ch: string) => ALFA.slice(0, posicao - 1) + ch + ALFA.slice(posicao);

  it('numérica: continua aceita, com qualquer dígito no tipo de inscrição (posição 9)', () => {
    for (let d = 0; d <= 9; d++) expect(NFSE_CHAVE_REGEX.test(chave(String(d), '11222333000181'))).toBe(true);
    expect(NFSE_CHAVE_REGEX.test('9'.repeat(50))).toBe(true);
  });

  it('com CNPJ alfanumérico: letra em qualquer uma das 12 posições da base (10 a 21)', () => {
    expect(ALFA).toHaveLength(50);
    expect(ALFA[20]).toBe('E'); // posição 21: o padrão TSChaveNFSe do XSD para na 20, a regra de formação não
    expect(NFSE_CHAVE_REGEX.test(ALFA)).toBe(true);
    for (let p = 10; p <= 21; p++) expect(NFSE_CHAVE_REGEX.test(trocar(p, 'Z'))).toBe(true);
  });

  it('letra fora da base do CNPJ e do código aleatório → recusada (1 a 9, 22 a 45 e 50)', () => {
    for (let p = 1; p <= 50; p++) {
      const podeLetra = (p >= 10 && p <= 21) || (p >= 46 && p <= 49);
      expect([p, NFSE_CHAVE_REGEX.test(trocar(p, 'A'))]).toEqual([p, podeLetra]);
    }
  });

  it('código aleatório alfanumérico (46 a 49, XSD 1.02): aceito com CNPJ de letra, CNPJ numérico e CPF', () => {
    const v102 = (tipo: string, inscricao: string, codigo: string) => `35503082${tipo}${inscricao}0000000000000261200001${codigo}7`;
    for (const [tipo, inscricao] of [['2', '12ABC34501DE35'], ['2', '11222333000181'], ['1', '00052998224725']]) {
      for (const codigo of ['A1B2', 'ZZZZ', 'A000', '0A00', '00A0', '000A', '1234']) {
        expect(v102(tipo, inscricao, codigo)).toHaveLength(50);
        expect([inscricao, codigo, NFSE_CHAVE_REGEX.test(v102(tipo, inscricao, codigo))]).toEqual([inscricao, codigo, true]);
      }
      for (const codigo of ['a1B2', 'A1b2', 'A1-2', 'A1B', 'A1B2C']) expect(NFSE_CHAVE_REGEX.test(v102(tipo, inscricao, codigo))).toBe(false);
      // os vizinhos do código (45 = fim da série, 50 = DV) seguem só com dígito
      const ok = v102(tipo, inscricao, 'A1B2');
      expect(NFSE_CHAVE_REGEX.test(ok.slice(0, 44) + 'A' + ok.slice(45))).toBe(false);
      expect(NFSE_CHAVE_REGEX.test(ok.slice(0, 49) + 'A')).toBe(false);
    }
  });

  it('letra com tipo de inscrição que não é CNPJ (2) → recusada', () => {
    for (const tipo of ['0', '1', '3', '9']) expect(NFSE_CHAVE_REGEX.test(chave(tipo, '12ABC34501DE35'))).toBe(false);
  });

  it('minúscula, máscara, tamanho errado e texto em volta → recusados', () => {
    const numerica = chave('2', '11222333000181');
    for (const c of [
      ALFA.toLowerCase(), trocar(12, 'a'), trocar(12, '.'), trocar(12, 'Ç'),
      ALFA.slice(0, -1), `${ALFA}0`, numerica.slice(0, -1), `${numerica}0`, `NFS${ALFA}`, ` ${ALFA}`, `${ALFA}\n`, '',
    ]) expect(NFSE_CHAVE_REGEX.test(c)).toBe(false);
  });
});

describe('NFSE_DPS_ID_REGEX — Id da DPS (TSIdDPS, "DPS" + 42 posições)', () => {
  // município(7) + tipo de inscrição(1) + inscrição(14) + série(5) + número(15)
  const id = (tipo: string, inscricao: string) => `DPS3550308${tipo}${inscricao}00001000000000000015`;
  const ALFA = id('2', '12ABC34501DE35');
  /** `posicao` conta depois do prefixo "DPS". */
  const trocar = (posicao: number, ch: string) => ALFA.slice(0, posicao + 2) + ch + ALFA.slice(posicao + 3);

  it('numérico: continua aceito, com qualquer dígito no tipo de inscrição (posição 8)', () => {
    for (let d = 0; d <= 9; d++) expect(NFSE_DPS_ID_REGEX.test(id(String(d), '11222333000181'))).toBe(true);
  });

  it('letra só na base do CNPJ (posições 9 a 20); município, tipo, DVs, série e número recusam', () => {
    expect(ALFA).toHaveLength(45);
    expect(NFSE_DPS_ID_REGEX.test(ALFA)).toBe(true);
    for (let p = 1; p <= 42; p++) expect([p, NFSE_DPS_ID_REGEX.test(trocar(p, 'A'))]).toEqual([p, p >= 9 && p <= 20]);
  });

  it('letra com tipo de inscrição que não é CNPJ (2) → recusado', () => {
    for (const tipo of ['0', '1', '3', '9']) expect(NFSE_DPS_ID_REGEX.test(id(tipo, '12ABC34501DE35'))).toBe(false);
  });

  it('minúscula, tamanho errado, sem prefixo e texto em volta → recusados', () => {
    const numerico = id('2', '11222333000181');
    for (const v of [
      trocar(11, 'a'), ALFA.toLowerCase(), ALFA.slice(0, -1), `${ALFA}0`, numerico.slice(0, -1), `${numerico}0`,
      ALFA.slice(3), `NFS${ALFA.slice(3)}`, ` ${ALFA}`, `${ALFA}\n`, '',
    ]) expect(NFSE_DPS_ID_REGEX.test(v)).toBe(false);
  });
});
