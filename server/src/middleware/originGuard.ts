/**
 * Guarda de origem da sessão em cookie (BE-INCR-FIX-AUTH-CONTA-19, F-SS-1 = c). `SameSite=Strict` barra o pedido de
 * outro site; a conferência do `Origin` barra o do subdomínio vizinho, que o navegador trata como o mesmo site.
 *
 * Não lê banco: compara o cabeçalho com `allowedOrigin()`.
 */
import type { Request, Response } from 'express';
import { z } from 'zod';
import { allowedOrigin } from '@/config/env';
import { logger } from '@/lib/logger';

export const CsrfErrorSchema = z.object({ code: z.literal('CSRF_ORIGIN_MISMATCH'), message: z.string() }).strict();
export type CsrfError = z.infer<typeof CsrfErrorSchema>;

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Responde 403 e devolve `true` quando o pedido de escrita não saiu da tela. `originRequired` recusa também o pedido sem
 * `Origin` (autenticado por cookie); sem ele, só o `Origin` diferente é recusado (entrada e cadastro).
 */
export function rejectForeignOrigin(
  req: Request,
  res: Response,
  route: string,
  { originRequired }: { originRequired: boolean },
): boolean {
  if (READ_ONLY_METHODS.has(req.method)) return false;
  const { origin } = req.headers;
  if (origin === allowedOrigin() || (origin === undefined && !originRequired)) return false;

  // O `Origin` recebido fica fora do log: é texto escolhido por quem chama.
  logger.event('warn', 'auth.denied', '[originGuard] 403: origin mismatch', { method: req.method, route });
  const body: CsrfError = { code: 'CSRF_ORIGIN_MISMATCH', message: 'Request origin not allowed' };
  res.status(403).json(body);
  return true;
}
