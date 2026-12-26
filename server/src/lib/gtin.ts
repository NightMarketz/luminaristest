/** Tamanhos de GTIN em uso (GTIN-8, UPC-A, EAN-13, GTIN-14). */
const GTIN = /^(\d{8}|\d{12}|\d{13}|\d{14})$/;

/** O código tem um tamanho de GTIN e o dígito verificador do GS1 (módulo 10) confere (CP-14). */
export function isValidGtin(code: string): boolean {
  if (!GTIN.test(code)) return false;
  // Pesos 3 e 1 alternados a partir do dígito vizinho do verificador, da direita para a esquerda.
  const sum = [...code.slice(0, -1)].reverse().reduce((acc, digit, i) => acc + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code.at(-1));
}
