import { createHash, randomBytes, randomInt } from 'node:crypto';
import { PORTUGUESE_WORDLIST } from './recoveryPhrase.wordlist.pt';

/**
 * Frase de recuperação de 12 palavras, no esquema do BIP-39: 128 bits de entropia mais 4 bits de
 * conferência (os primeiros do SHA-256 da entropia), em 12 índices de 11 bits
 * (BE-INCR-SEGUNDO-FATOR-LOGIN item 3, escolhas 2 e 3). Daqui sai a frase e o resumo que é gravado; a
 * semente de carteira do BIP-39 não é usada. A frase nunca entra em mensagem de erro nem em log.
 */

const PHRASE_WORDS = 12;
const ENTROPY_BYTES = 16;
const BITS_PER_WORD = 11n;
const CHECKSUM_BITS = 4n;
const CONFIRM_POSITIONS = 3;
/** Teto do texto digitado, o mesmo do contrato (`z.string().max(400)`); 12 palavras cabem em 107. */
const MAX_INPUT_LENGTH = 400;

const WORD_INDEX = new Map(PORTUGUESE_WORDLIST.map((word, index) => [word, index]));

function checksum(entropy: Buffer): number {
  return createHash('sha256').update(entropy).digest()[0] >> 4;
}

/** Entropia → palavras. Exportada para os vetores do BIP-39; o produto usa `generatePhrase`. */
export function phraseFromEntropy(entropy: Buffer): string[] {
  if (entropy.length !== ENTROPY_BYTES) throw new Error('A frase de recuperação exige 16 bytes de entropia.');
  const bits = (BigInt(`0x${entropy.toString('hex')}`) << CHECKSUM_BITS) | BigInt(checksum(entropy));
  return Array.from({ length: PHRASE_WORDS }, (_, i) => {
    const shift = BigInt(PHRASE_WORDS - 1 - i) * BITS_PER_WORD;
    return PORTUGUESE_WORDLIST[Number((bits >> shift) & 0x7ffn)];
  });
}

export function generatePhrase(): string[] {
  return phraseFromEntropy(randomBytes(ENTROPY_BYTES));
}

/**
 * Texto digitado → as 12 palavras, ou `null` se o tamanho, alguma palavra ou a conferência não fecham.
 * Aceita maiúscula, acento, espaço a mais e quebra de linha. A conferência tem só 4 bits: pega erro de
 * digitação na maioria dos casos, mas 1 troca errada em 16 passa. Quem prova a frase é o resumo gravado.
 */
export function normalizePhrase(text: string): string[] | null {
  if (text.length > MAX_INPUT_LENGTH) return null;
  const words = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length !== PHRASE_WORDS) return null;

  let bits = 0n;
  for (const word of words) {
    const index = WORD_INDEX.get(word);
    if (index === undefined) return null;
    bits = (bits << BITS_PER_WORD) | BigInt(index);
  }
  const hex = (bits >> CHECKSUM_BITS).toString(16).padStart(ENTROPY_BYTES * 2, '0');
  return checksum(Buffer.from(hex, 'hex')) === Number(bits & 0xfn) ? words : null;
}

/**
 * O que é gravado: SHA-256 em hexadecimal das palavras unidas por um espaço, sem sal. Formato persistido:
 * mudar aqui invalida toda frase já emitida. Recebe a saída de `generatePhrase` ou de `normalizePhrase`.
 */
export function hashPhrase(words: readonly string[]): string {
  return createHash('sha256').update(words.join(' ')).digest('hex');
}

/** 3 posições diferentes de 1 a 12, em ordem, que a pessoa digita para provar que anotou a frase. */
export function drawPositions(): number[] {
  const remaining = Array.from({ length: PHRASE_WORDS }, (_, i) => i + 1);
  return Array.from(
    { length: CONFIRM_POSITIONS },
    () => remaining.splice(randomInt(remaining.length), 1)[0],
  ).sort((a, b) => a - b);
}
