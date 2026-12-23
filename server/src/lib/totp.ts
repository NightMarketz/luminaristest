import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Código do aplicativo autenticador (TOTP, RFC 6238 sobre o HOTP do RFC 4226), só com `node:crypto`
 * (BE-INCR-SEGUNDO-FATOR-LOGIN item 1, escolha 1). Parâmetros fixos: SHA-1, 6 dígitos, passo de 30 s,
 * tolerância de um passo para cada lado, segredo de 160 bits em base32 (RFC 4648, sem preenchimento).
 * O segredo nunca entra em mensagem de erro.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;
const SECRET_BYTES = 20;
/** RFC 4226 §4 (R6): no mínimo 128 bits. */
const MIN_SECRET_BYTES = 16;
const CODE_PATTERN = /^\d{6}$/;

function toBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xfff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32_ALPHABET[(value >>> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function fromBase32(secret: string): Buffer {
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of secret) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) throw new Error('Segredo TOTP inválido.');
    value = ((value << 5) | index) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
  }
  if (bytes.length < MIN_SECRET_BYTES) throw new Error('Segredo TOTP inválido.');
  return Buffer.from(bytes);
}

export function generateSecret(): string {
  return toBase32(randomBytes(SECRET_BYTES));
}

/** URI que o aplicativo lê pelo QR (formato "Key URI" do Google Authenticator). */
export function otpauthUri(issuer: string, account: string, secret: string): string {
  const name = encodeURIComponent(issuer);
  return (
    `otpauth://totp/${name}:${encodeURIComponent(account)}` +
    `?secret=${secret}&issuer=${name}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`
  );
}

/** Código de um contador. `digits` existe para conferir os vetores de 8 dígitos do RFC 6238. */
export function totpCode(secret: string, counter: number, digits: number = DIGITS): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac('sha1', fromBase32(secret)).update(message).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const truncated = mac.readUInt32BE(offset) & 0x7fffffff;
  return String(truncated % 10 ** digits).padStart(digits, '0');
}

/**
 * Contador que o código acerta, ou `null`. Quem chama grava o contador aceito e recusa igual ou menor
 * (anti-reuso). Os três passos são sempre conferidos, em tempo constante; se dois derem o mesmo código,
 * vale o maior, para o reuso não passar pelo outro.
 */
export function matchCounter(secret: string, code: string, now: Date): number | null {
  const current = Math.floor(now.getTime() / 1000 / STEP_SECONDS);
  if (!CODE_PATTERN.test(code) || !Number.isFinite(current)) return null;

  const given = Buffer.from(code);
  let accepted: number | null = null;
  for (let counter = Math.max(0, current - 1); counter <= current + 1; counter++) {
    if (timingSafeEqual(Buffer.from(totpCode(secret, counter)), given)) accepted = counter;
  }
  return accepted;
}
