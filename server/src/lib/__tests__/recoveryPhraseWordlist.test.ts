import { createHash } from 'node:crypto';
import { PORTUGUESE_WORDLIST } from '../recoveryPhrase.wordlist.pt';

/**
 * A frase já emitida depende do conteúdo e da ordem da lista. A soma abaixo é a do arquivo oficial
 * `bitcoin/bips`, `bip-0039/portuguese.txt` (commit d353c54154ba), calculada sobre o arquivo baixado.
 */
const BIPS_PORTUGUESE_SHA256 = '2685e9c194c82ae67e10ba59d9ea5345a23dc093e92276fc5361f6667d79cd3f';

describe('lista de palavras BIP-39 em português', () => {
  it('tem 2 048 palavras, só de a a z, sem repetição', () => {
    expect(PORTUGUESE_WORDLIST).toHaveLength(2048);
    expect(PORTUGUESE_WORDLIST.filter((word) => !/^[a-z]+$/.test(word))).toEqual([]);
    expect(new Set(PORTUGUESE_WORDLIST).size).toBe(2048);
  });

  it('tem o conteúdo e a ordem da lista oficial', () => {
    const content = `${PORTUGUESE_WORDLIST.join('\n')}\n`;
    expect(createHash('sha256').update(content).digest('hex')).toBe(BIPS_PORTUGUESE_SHA256);
  });

  it('não pode ser alterada em execução', () => {
    expect(Object.isFrozen(PORTUGUESE_WORDLIST)).toBe(true);
  });
});
