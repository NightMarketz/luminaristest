import {
  drawPositions,
  generatePhrase,
  hashPhrase,
  normalizePhrase,
  phraseFromEntropy,
} from '../recoveryPhrase';
import { PORTUGUESE_WORDLIST } from '../recoveryPhrase.wordlist.pt';

/**
 * Vetores do BIP-39: `trezor/python-mnemonic`, `vectors.json` (commit b57a5ad77a98), a fonte que o BIP-39 cita.
 * O arquivo traz as frases em inglês; os índices abaixo são a posição de cada palavra na lista inglesa, e
 * valem para qualquer idioma (entropia → índices). Nenhum foi calculado pela função testada.
 */
const VECTORS: Array<[string, number[]]> = [
  ['00000000000000000000000000000000', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]],
  [
    '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f',
    [1019, 2015, 1790, 2039, 1983, 1533, 2031, 1919, 1019, 2015, 1790, 2040],
  ],
  ['80808080808080808080808080808080', [1028, 32, 257, 8, 64, 514, 16, 128, 1028, 32, 257, 4]],
  [
    'ffffffffffffffffffffffffffffffff',
    [2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2047, 2037],
  ],
  ['9e885d952ad362caeb4efe34a8e91bd2', [1268, 535, 810, 685, 433, 811, 1385, 1790, 421, 570, 567, 1313]],
];

const words = (indexes: number[]) => indexes.map((i) => PORTUGUESE_WORDLIST[i]);
const PHRASE = words(VECTORS[1][1]);
const TEXT = PHRASE.join(' ');

describe('recoveryPhrase', () => {
  it.each(VECTORS)(
    'BIP-39: entropia %s dá as palavras dos índices do vetor e é aceita de volta',
    (hex, indexes) => {
      expect(phraseFromEntropy(Buffer.from(hex, 'hex'))).toEqual(words(indexes));
      expect(normalizePhrase(words(indexes).join(' '))).toEqual(words(indexes));
    },
  );

  it.each([15, 17, 0, 32])('recusa entropia de %i bytes', (bytes) => {
    expect(() => phraseFromEntropy(Buffer.alloc(bytes))).toThrow(
      'A frase de recuperação exige 16 bytes de entropia.',
    );
  });

  it('gera 12 palavras da lista que a própria conferência aceita, sem repetir a frase', () => {
    const phrases = Array.from({ length: 200 }, () => generatePhrase());
    for (const phrase of phrases) {
      expect(phrase).toHaveLength(12);
      expect(normalizePhrase(phrase.join(' '))).toEqual(phrase);
    }
    expect(new Set(phrases.map((p) => p.join(' '))).size).toBe(200);
  });

  it.each([
    ['maiúsculas', TEXT.toUpperCase()],
    ['espaços a mais nas pontas e no meio', `   ${PHRASE.join('    ')}   `],
    ['quebras de linha e tabulação', `${PHRASE.slice(0, 4).join('\r\n')}\n\t${PHRASE.slice(4).join('\n')}`],
    ['espaço não separável (colado de documento)', PHRASE.join('\u00a0')],
    ['acento composto', TEXT.replace(/a/g, 'á').replace(/c/g, 'ç')],
    ['acento decomposto', TEXT.replace(/e/g, 'e\u0302')],
    ['largura total', TEXT.replace(/[a-z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))],
  ])('aceita %s', (_label, text) => {
    expect(normalizePhrase(text)).toEqual(PHRASE);
  });

  it.each([
    ['texto vazio', ''],
    ['só espaços', ' \n\t '],
    ['11 palavras', PHRASE.slice(0, 11).join(' ')],
    ['13 palavras', [...PHRASE, PHRASE[0]].join(' ')],
    ['palavra fora da lista', ['xyz', ...PHRASE.slice(1)].join(' ')],
    ['vírgulas no lugar de espaços', PHRASE.join(', ')],
    // A soma de 4 bits deixa passar 1 troca em 16; este par foi conferido fora da função e não passa.
    ['duas palavras trocadas de lugar', [PHRASE[1], PHRASE[0], ...PHRASE.slice(2)].join(' ')],
  ])('recusa %s', (_label, text) => {
    expect(normalizePhrase(text)).toBeNull();
  });

  it('recusa texto acima de 400 caracteres antes de processá-lo', () => {
    expect(normalizePhrase(TEXT.padEnd(400))).toEqual(PHRASE);
    expect(normalizePhrase(TEXT.padEnd(401))).toBeNull();

    const spy = jest.spyOn(String.prototype, 'normalize');
    try {
      expect(normalizePhrase('a '.repeat(5_000_000))).toBeNull();
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('grava o SHA-256 em hexadecimal das palavras unidas por um espaço', () => {
    // Soma calculada fora da função: printf '%s' "abacate ... abacate abater" | sha256sum
    const phrase = words(VECTORS[0][1]);
    expect(phrase.join(' ')).toBe(`${'abacate '.repeat(11)}abater`);
    expect(hashPhrase(phrase)).toBe('783ef6bd3cfdd85fcf3e30e498e066ca303f8369353b01046cadc27aa1a0a94b');
  });

  it('o resumo não depende de como a pessoa digitou', () => {
    expect(hashPhrase(normalizePhrase(`  ${TEXT.toUpperCase()}\n`)!)).toBe(hashPhrase(PHRASE));
  });

  it('sorteia 3 posições diferentes de 1 a 12, em ordem, alcançando todas', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const positions = drawPositions();
      expect(positions).toHaveLength(3);
      expect(new Set(positions).size).toBe(3);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      for (const p of positions) seen.add(p);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});
