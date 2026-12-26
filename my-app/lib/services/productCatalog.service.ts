import { apiClient } from '../api/api-client';
import type { ProductLookupResponseInput } from '@/types/contracts/integration/ProductCatalogDto.gen';

/** Cadastro de produto — `/api/product-catalog`. */
export const ProductCatalogService = {
  /** Produto pelo código de barras ou, sem achado, pelo código interno. 404 sem achado; 409 com mais de um. */
  async lookup(code: string, unitId?: string): Promise<ProductLookupResponseInput> {
    const query = new URLSearchParams({ code, ...(unitId && { unitId }) });
    const res = await apiClient.get<{ data: ProductLookupResponseInput }>(`/product-catalog/lookup?${query}`, { silent: true });
    return res.data;
  },
};
