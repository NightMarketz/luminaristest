/** Tamanhos de GTIN em uso (GTIN-8, UPC-A, EAN-13, GTIN-14). */
const GTIN = /^(\d{8}|\d{12}|\d{13}|\d{14})$/;

/** O código tem um tamanho de GTIN e o dígito verificador do GS1 (módulo 10) confere (CP-14). */
export function isValidGtin(code: string): boolean {
  if (!GTIN.test(code)) return false;
  // Pesos 3 e 1 alternados a partir do dígito vizinho do verificador, da direita para a esquerda.
  const sum = [...code.slice(0, -1)].reverse().reduce((acc, digit, i) => acc + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code.at(-1));
}

/**
 * Código de circulação restrita: a loja ou a balança o cria para uso próprio e ele não identifica o produto fora dali. São as
 * faixas 020–029, 040–049 e 200–299 da Tabela Prefixo GS1 do Portal da NF-e (`pesquisas-legais/gtin-uso-interno-nfe`).
 */
export function isRestrictedGtin(code: string): boolean {
  if (!GTIN.test(code)) return false;
  const padded = code.padStart(14, '0');
  // O prefixo do GTIN-8 são os 3 primeiros dos seus 8 dígitos; nos outros, os 3 depois do dígito de embalagem.
  const prefix = padded.startsWith('000000') ? padded.slice(6, 9) : padded.slice(1, 4);
  return /^(0[24]|2)/.test(prefix);
}
