import { useCallback, useRef, useState } from 'react';
import { useLatestRequest } from '../../../../../lib/hooks/useLatestRequest';
import { inventoryValuedService } from '../../../../../lib/services/inventoryValued.service';
import type { CreateStockAdjustmentInput, StockAdjustmentResponseInput } from '../../../../../types/contracts/accounting/StockAdjustmentDto.gen';
import { newClientKey } from '../lib/valuedStock';

export interface AdjustmentFailure {
  status?: number;
  code?: string;
  message?: string;
  products: { productRef: string; name?: string; reason?: string }[];
}

function toFailure(err: unknown): AdjustmentFailure {
  const e = err as { status?: number; code?: string; message?: string; details?: { products?: AdjustmentFailure['products'] } };
  return { status: e.status, code: e.code, message: e.message, products: e.details?.products ?? [] };
}

export type AdjustmentBody = Omit<CreateStockAdjustmentInput, 'clientKey'>;

/**
 * Envio de um formulário de ajuste. A `clientKey` é do CONTEÚDO, enquanto o formulário está aberto: reenviar o mesmo
 * repete a chave (o servidor não grava duas vezes), mudar gera outra, voltar ao anterior volta à chave anterior.
 */
export function useStockAdjustmentSubmit() {
  const keys = useRef(new Map<string, string>());
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<AdjustmentFailure | null>(null);
  const begin = useLatestRequest();

  /**
   * `null`: falhou, já havia envio no ar ou o formulário foi fechado. `onSaved` roda também no formulário já fechado:
   * o que foi gravado precisa aparecer na lista.
   */
  const submit = useCallback(async (body: AdjustmentBody, onSaved: () => void): Promise<StockAdjustmentResponseInput | null> => {
    if (inFlight.current) return null;
    inFlight.current = true;
    const isCurrent = begin();
    const content = JSON.stringify(body);
    const clientKey = keys.current.get(content) ?? newClientKey();
    keys.current.set(content, clientKey);
    setSubmitting(true);
    setFailure(null);
    try {
      const saved = await inventoryValuedService.createAdjustment({ ...body, clientKey } satisfies CreateStockAdjustmentInput);
      onSaved();
      return isCurrent() ? saved : null;
    } catch (err) {
      if (isCurrent()) setFailure(toFailure(err));
      return null;
    } finally {
      inFlight.current = false;
      if (isCurrent()) setSubmitting(false);
    }
  }, [begin]);

  return { submit, submitting, failure };
}
