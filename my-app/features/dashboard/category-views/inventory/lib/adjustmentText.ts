/** Falha de uma chamada de ajuste, já sem o formato do `apiClient`. */
export interface AdjustmentFailure {
  status?: number;
  code?: string;
  message?: string;
  products: { productRef: string; name?: string; reason?: string; missingQty?: number; missingValueCents?: number }[];
}

export function toFailure(err: unknown): AdjustmentFailure {
  const e = err as { status?: number; code?: string; message?: string; details?: { products?: AdjustmentFailure['products'] } };
  return { status: e.status, code: e.code, message: e.message, products: e.details?.products ?? [] };
}

type Translate = (key: string, fallback: string) => string;

/** Texto para a pessoa: nunca o código cru. Código sem tradução usa a mensagem do servidor. */
export function failureText(t: Translate, f: AdjustmentFailure): string {
  if (f.status === undefined) return t('inventory_view:entry.errors.NO_RESPONSE', 'Sem resposta do servidor. Tente de novo aqui mesmo, sem mudar nada: não sai em dobro.');
  if (f.status === 403) return t('inventory_view:entry.errors.FORBIDDEN', 'Sem permissão para ajustar o estoque.');
  const generic = t('inventory_view:entry.errors.UNKNOWN', 'Não deu para gravar. Confira os dados e tente de novo.');
  const server = f.message && f.message !== '[object Object]' ? f.message : generic;
  return f.code ? t(`inventory_view:entry.errors.${f.code}`, server) : server;
}

/** Por que os passos de um ajuste pararam (`blockedReason`). */
export function blockedText(t: Translate, reason: string | null): string {
  const generic = t('inventory_view:blocked.UNKNOWN', 'Os passos ainda não terminaram. Tente de novo em alguns minutos.');
  return reason ? t(`inventory_view:blocked.${reason}`, generic) : generic;
}
