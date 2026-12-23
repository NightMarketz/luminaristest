import { generateSecret, matchCounter, otpauthUri, totpCode } from '../totp';

/**
 * Vetores públicos, nenhum calculado pela função testada. Chave dos dois RFCs: ASCII "12345678901234567890",
 * aqui já em base32 (RFC 4648), que é o formato do segredo.
 *  - RFC 6238, Apêndice B (SHA-1): códigos de 8 dígitos por instante.
 *  - RFC 4226, Apêndice D: códigos de 6 dígitos para os contadores 0 a 9.
 * O produto usa 6 dígitos, que são os 6 últimos do valor de 8 (mod 10^6 de mod 10^8).
 */
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

const RFC6238_SHA1: Array<[number, number, string]> = [
  // [instante em segundos, contador T, código de 8 dígitos]
  [59, 0x1, '94287082'],
  [1111111109, 0x23523ec, '07081804'],
  [1111111111, 0x23523ed, '14050471'],
  [1234567890, 0x273ef07, '89005924'],
  [2000000000, 0x3f940aa, '69279037'],
  [20000000000, 0x27bc86aa, '65353130'],
];

const RFC4226_HOTP = [
  '755224',
  '287082',
  '359152',
  '969429',
  '338314',
  '254676',
  '287922',
  '162583',
  '399871',
  '520489',
];

const at = (seconds: number) => new Date(seconds * 1000);

describe('totp', () => {
  it.each(RFC6238_SHA1)(
    'RFC 6238: instante %i dá o contador e o código do RFC',
    (seconds, counter, code8) => {
      expect(totpCode(RFC_SECRET, counter, 8)).toBe(code8);
      expect(totpCode(RFC_SECRET, counter)).toBe(code8.slice(-6));
      expect(matchCounter(RFC_SECRET, code8.slice(-6), at(seconds))).toBe(counter);
    },
  );

  it('RFC 4226: os 6 dígitos dos contadores 0 a 9', () => {
    expect(RFC4226_HOTP.map((_, counter) => totpCode(RFC_SECRET, counter))).toEqual(RFC4226_HOTP);
  });

  it('aceita um passo de 30 s para trás e para frente e recusa dois', () => {
    // contador 5 = [150 s, 180 s)
    const code = RFC4226_HOTP[5];
    expect(matchCounter(RFC_SECRET, code, at(120))).toBe(5); // um passo antes
    expect(matchCounter(RFC_SECRET, code, at(150))).toBe(5);
    expect(matchCounter(RFC_SECRET, code, at(209))).toBe(5); // um passo depois
    expect(matchCounter(RFC_SECRET, code, at(119))).toBeNull();
    expect(matchCounter(RFC_SECRET, code, at(210))).toBeNull();
  });

  it('no primeiro passo da época não há contador negativo', () => {
    expect(matchCounter(RFC_SECRET, RFC4226_HOTP[0], at(0))).toBe(0);
  });

  it.each(['', '28708', '2870821', '94287082', ' 287082', '287082\n', '28708a', '２８７０８２'])(
    'recusa o código mal formado %j',
    (code) => {
      expect(matchCounter(RFC_SECRET, code, at(59))).toBeNull();
    },
  );

  it('recusa instante inválido', () => {
    expect(matchCounter(RFC_SECRET, '287082', new Date(NaN))).toBeNull();
  });

  it.each(['', 'GEZDGNBV', 'gezdgnbvgy3tqojqgezdgnbvgy3tqojq', 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJ1'])(
    'segredo inválido %j é erro, e a mensagem não o repete',
    (secret) => {
      expect(() => matchCounter(secret, '287082', at(59))).toThrow(/^Segredo TOTP inválido\.$/);
    },
  );

  it('gera segredo de 160 bits em base32, sem repetir', () => {
    const secrets = Array.from({ length: 50 }, () => generateSecret());
    for (const s of secrets) expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(new Set(secrets).size).toBe(50);
  });

  it('monta a URI do aplicativo com emissor e conta escapados', () => {
    expect(otpauthUri('Luminaris App', 'joão:a@b.com', RFC_SECRET)).toBe(
      `otpauth://totp/Luminaris%20App:jo%C3%A3o%3Aa%40b.com?secret=${RFC_SECRET}&issuer=Luminaris%20App&algorithm=SHA1&digits=6&period=30`,
    );
  });
});
