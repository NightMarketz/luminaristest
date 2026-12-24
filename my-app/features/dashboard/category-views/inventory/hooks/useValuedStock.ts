import { useCallback, useEffect, useState } from 'react';
import { useLatestCallback, useLatestRequest } from '../../../../../lib/hooks/useLatestRequest';
import { inventoryValuedService } from '../../../../../lib/services/inventoryValued.service';
import type { InventoryListItemInput, InventoryListViewInput } from '../../../../../types/contracts/accounting/InventoryDto.gen';
import type { UnvaluedItemInput } from '../../../../../types/contracts/accounting/StockAdjustmentDto.gen';

export type ValuedStockStatus = 'no-unit' | 'loading' | 'error' | 'forbidden' | 'ready';

interface Loaded {
  unitId: string | null;
  status: ValuedStockStatus;
  items: Map<string, InventoryListItemInput>;
  unvalued: Map<string, UnvaluedItemInput>;
  openingToClassifyCents: number;
  openingGuard?: InventoryListViewInput['openingGuard'];
  canWrite: boolean;
}

const blank = (unitId: string | null, status: ValuedStockStatus): Loaded =>
  ({ unitId, status, items: new Map(), unvalued: new Map(), openingToClassifyCents: 0, canWrite: false });

/** Estoque valorado de UMA unidade. O estado carrega o `unitId` dele: o de outra unidade nunca chega à tela. */
export function useValuedStock(unitId: string | null) {
  const [loaded, setLoaded] = useState<Loaded>(() => blank(unitId, unitId ? 'loading' : 'no-unit'));
  const begin = useLatestRequest();

  const load = useCallback(() => {
    const isCurrent = begin();
    if (!unitId) return Promise.resolve();
    return Promise.all([
      inventoryValuedService.listAll(unitId),
      inventoryValuedService.listUnvalued(unitId),
      inventoryValuedService.capabilities(),
    ]).then(([view, unvalued, capabilities]) => {
      if (!isCurrent()) return;
      setLoaded({
        unitId,
        status: 'ready',
        items: new Map(view.items.map((i): [string, InventoryListItemInput] => [i.productRef, i])),
        unvalued: new Map(unvalued.map((u): [string, UnvaluedItemInput] => [u.productRef, u])),
        openingToClassifyCents: view.openingToClassifyCents ?? 0,
        openingGuard: view.openingGuard,
        canWrite: capabilities.includes('accounting.post'),
      });
    }, (err: unknown) => {
      if (!isCurrent()) return;
      setLoaded(blank(unitId, (err as { status?: number }).status === 403 ? 'forbidden' : 'error'));
    });
  }, [unitId, begin]);

  useEffect(() => { void load(); }, [load]);
  const reload = useLatestCallback(() => {
    // Releitura da mesma unidade mantém a tela (e o botão que abriu o modal, para o foco voltar a ele).
    if (unitId) setLoaded((prev) => (prev.unitId === unitId && prev.status === 'ready' ? prev : blank(unitId, 'loading')));
    return load();
  });

  // Até a resposta da unidade nova chegar, o estado guardado ainda é o da anterior.
  const current = loaded.unitId === unitId ? loaded : blank(unitId, unitId ? 'loading' : 'no-unit');
  return { ...current, reload };
}
