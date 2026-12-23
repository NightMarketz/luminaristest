const GTIN = /^(\d{8}|\d{12}|\d{13}|\d{14})$/;

/** Espelho de `server/src/lib/gtin.ts`: tamanho de GTIN e dígito verificador do GS1. Aqui só antecipa o aviso; quem recusa é o servidor. */
export function isValidGtin(code: string): boolean {
  if (!GTIN.test(code)) return false;
  const sum = code.slice(0, -1).split('').reverse().reduce((acc, digit, i) => acc + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code.at(-1));
}

/** Espelho de `isRestrictedGtin` do servidor: código criado pela loja ou pela balança (prefixos 02x, 04x e 2xx), que a nota troca por SEM GTIN. */
export function isRestrictedGtin(code: string): boolean {
  if (!GTIN.test(code)) return false;
  const padded = code.padStart(14, '0');
  return /^(0[24]|2)/.test(padded.startsWith('000000') ? padded.slice(6, 9) : padded.slice(1, 4));
}
