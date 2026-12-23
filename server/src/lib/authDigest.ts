/**
 * Resumos com chave do fluxo de troca de senha (BE-INCR-RECUPERAR-SENHA, item 17). A chave é derivada da `JWT_SECRET`
 * com rótulo próprio, sem variável de ambiente nova: trocar a `JWT_SECRET` zera os contadores e mata os links abertos.
 */
import { createHmac } from 'crypto';

const KEY_LABEL = 'luminaris:auth-digest:v1';

function key(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET environment variable is not set');
  return createHmac('sha256', secret).update(KEY_LABEL).digest();
}

/** HMAC-SHA-256 em hexadecimal. O rótulo separa os usos: o mesmo texto em rótulos diferentes dá resumos diferentes. */
export function digest(label: string, text: string): string {
  return createHmac('sha256', key()).update(JSON.stringify([label, text])).digest('hex');
}

/** Marca da conta: muda quando muda a senha gravada ou o e-mail, e com nada mais. */
export function accountMark(storedPassword: string, email: string): string {
  return digest('account-mark', JSON.stringify([storedPassword, email]));
}
