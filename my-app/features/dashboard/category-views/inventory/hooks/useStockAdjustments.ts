import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatestCallback, useLatestRequest } from '../../../../../lib/hooks/useLatestRequest';
import { inventoryValuedService } from '../../../../../lib/services/inventoryValued.service';
import type { StockAdjustmentListViewInput, StockAdjustmentResponseInput } from '../../../../../types/contracts/accounting/StockAdjustmentDto.gen';
import { toFailure, type AdjustmentFailure } from '../lib/adjustmentText';

export const ADJUSTMENTS_PER_PAGE = 20;
export type AdjustmentListItem = StockAdjustmentListViewInput['items'][number];
export type AdjustmentAction =
  | { type: 'retry'; date?: string }
  | { type: 'abort'; reversalDate: string }
  | { type: 'reverse'; reversalDate: string; reason?: string };

interface Loaded {
  status: 'loading' | 'error' | 'forbidden' | 'ready';
  items: AdjustmentListItem[];
  total: number;
  canWrite: boolean;
}

const blank = (status: Loaded['status']): Loaded => ({ status, items: [], total: 0, canWrite: false });

/**
 * Lista de ajustes de UMA unidade e as ações sobre eles (EV-20). Quem usa monta com `key={unitId}`: trocar de unidade
 * descarta o estado inteiro, e a resposta que ainda vinha não tem onde cair.
 */
export function useStockAdjustments(unitId: string, onChanged: () => void) {
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<Loaded>(() => blank('loading'));
  const begin = useLatestRequest();

  const load = useCallback(() => {
    const isCurrent = begin();
    return Promise.all([
      inventoryValuedService.listAdjustments(unitId, page, ADJUSTMENTS_PER_PAGE),
      inventoryValuedService.capabilities(),
    ]).then(([view, capabilities]) => {
      if (!isCurrent()) return;
      setLoaded({ status: 'ready', items: view.items, total: view.total, canWrite: capabilities.includes('accounting.post') });
    }, (err: unknown) => {
      if (!isCurrent()) return;
      setLoaded(blank((err as { status?: number }).status === 403 ? 'forbidden' : 'error'));
    });
  }, [unitId, page, begin]);

  useEffect(() => { void load(); }, [load]);
  const reload = useLatestCallback(() => {
    setLoaded((prev) => (prev.status === 'ready' ? prev : blank('loading')));
    return load();
  });

  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AdjustmentFailure | null>(null);

  /** `null`: falhou (ver `failure`) ou já havia uma ação no ar. Relê a lista nos dois casos: o estado pode ter andado. */
  const run = useCallback(async (id: string, action: AdjustmentAction): Promise<StockAdjustmentResponseInput | null> => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const result = action.type === 'retry'
        ? await inventoryValuedService.retryAdjustment(id, { unitId, date: action.date })
        : action.type === 'abort'
          ? await inventoryValuedService.abortAdjustment(id, { unitId, reversalDate: action.reversalDate })
          : await inventoryValuedService.reverseAdjustment(id, { unitId, reversalDate: action.reversalDate, reason: action.reason });
      onChanged();
      return result;
    } catch (err) {
      setFailure(toFailure(err));
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
      void reload();
    }
  }, [unitId, onChanged, reload]);

  const clearFailure = useCallback(() => setFailure(null), []);

  return { ...loaded, page, setPage, reload, run, busy, failure, clearFailure };
}
