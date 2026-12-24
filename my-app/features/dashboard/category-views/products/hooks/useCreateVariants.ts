'use client';

import { useCallback, useState } from 'react';
import { ProductCatalogService } from '@/lib/services/productCatalog.service';
import type { CreateProductVariantsInput, CreateProductVariantsResponseInput } from '@/types/contracts/integration/ProductCatalogDto.gen';

/** Gera as variações de um produto e guarda o resumo; a retomada copia só os perfis fiscais que faltaram (CP-23, CP-24). */
export function useCreateVariants(productId: string, unitId: string, onChanged: () => void) {
  const [result, setResult] = useState<CreateProductVariantsResponseInput | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const run = useCallback(async (action: () => Promise<void>) => {
    setIsBusy(true);
    setError(null);
    try {
      await action();
    } catch (err: unknown) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsBusy(false);
    }
  }, []);

  const create = useCallback((input: Omit<CreateProductVariantsInput, 'unitId'>) => run(async () => {
    setResult(await ProductCatalogService.createVariants(productId, { unitId, ...input }));
    onChanged();
  }), [run, productId, unitId, onChanged]);

  const retryFiscalProfiles = useCallback(() => run(async () => {
    const { copied, missing } = await ProductCatalogService.copyVariantFiscalProfiles(productId, unitId);
    setResult((prev) => prev && { ...prev, fiscalProfiles: { copied: prev.fiscalProfiles.copied + copied, missing, skippedReason: null } });
  }), [run, productId, unitId]);

  return { result, isBusy, error, create, retryFiscalProfiles };
}
