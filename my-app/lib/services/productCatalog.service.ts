import { apiClient } from '../api/api-client';
import type {
  CreateProductVariantsInput,
  CreateProductVariantsResponseInput,
  ProductLookupResponseInput,
  VariantFiscalProfilesResponseInput,
} from '@/types/contracts/integration/ProductCatalogDto.gen';

/** Cadastro de produto — `/api/product-catalog`. */
export const ProductCatalogService = {
  /** Produto pelo código de barras ou, sem achado, pelo código interno. 404 sem achado; 409 com mais de um. */
  async lookup(code: string, unitId?: string): Promise<ProductLookupResponseInput> {
    const query = new URLSearchParams({ code, ...(unitId && { unitId }) });
    const res = await apiClient.get<{ data: ProductLookupResponseInput }>(`/product-catalog/lookup?${query}`, { silent: true });
    return res.data;
  },

  /** Um produto por combinação de cor e tamanho; tudo ou nada. Combinação que já existe volta em `skipped`. */
  async createVariants(productId: string, input: CreateProductVariantsInput): Promise<CreateProductVariantsResponseInput> {
    const res = await apiClient.post<{ data: CreateProductVariantsResponseInput }>(`/product-catalog/products/${productId}/variants`, input, { silent: true });
    return res.data;
  },

  /** Copia o perfil fiscal da origem só para as variações que ficaram sem. */
  async copyVariantFiscalProfiles(productId: string, unitId: string): Promise<VariantFiscalProfilesResponseInput> {
    const res = await apiClient.post<{ data: VariantFiscalProfilesResponseInput }>(`/product-catalog/products/${productId}/variants/fiscal-profiles`, { unitId }, { silent: true });
    return res.data;
  },
};
