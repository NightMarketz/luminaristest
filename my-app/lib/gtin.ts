const GTIN = /^(\d{8}|\d{12}|\d{13}|\d{14})$/;

/** Espelho de `server/src/lib/gtin.ts`: tamanho de GTIN e dígito verificador do GS1. Aqui só antecipa o aviso; quem recusa é o servidor. */
export function isValidGtin(code: string): boolean {
  if (!GTIN.test(code)) return false;
  const sum = code.slice(0, -1).split('').reverse().reduce((acc, digit, i) => acc + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code.at(-1));
}
