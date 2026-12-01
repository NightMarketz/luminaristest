import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';
import type { UpsertProductFiscalProfileInput } from '@/types/contracts/accounting/ProductFiscalProfileDto.gen';

/**
 * Cadastro fiscal do PRODUTO (`/api/accounting/product-fiscal-profiles` — BE-INCR-NFCE; FE-INCR-NFCE PR-A, BAL-7).
 * Body de escrita pelo contrato gerado; a view de resposta é à mão (o snapshot gera só os schemas de entrada —
 * `PLANO-FE-CONTRACT-TYPES` D11). `productRef` = id da linha de `products` (DynamicTable). O BE responde 404 a GET
 * de produto sem cadastro; a tela usa a LISTA, então "sem cadastro" é a ausência na lista (F-BAL, BAL-7).
 */
interface Envelope<T> {
  success: boolean;
  data: T;
}

export type { UpsertProductFiscalProfileInput };

// espelha server/src/features/accounting/services/ProductFiscalProfileService.ts:12-29
export interface ProductFiscalProfileView {
  productRef: string;
  ncm: string;
  cest: string | null;
  origem: number;
  cfopPadrao: string;
  csosn: UpsertProductFiscalProfileInput['csosn'];
  cstIcms: UpsertProductFiscalProfileInput['cstIcms'];
  uCom: string;
  cEan: string;
  cstPis: UpsertProductFiscalProfileInput['cstPis'];
  cstCofins: UpsertProductFiscalProfileInput['cstCofins'];
  ibsCbsCst: string | null;
  ibsCbsClassTrib: string | null;
  xProd: string | null;
  updatedAt: string;
}

const CTX = 'Cadastro fiscal do produto';
const enc = encodeURIComponent;

export const productFiscalProfileService = {
  async list(unitId: string): Promise<ProductFiscalProfileView[]> {
    return (await apiClient.get<Envelope<ProductFiscalProfileView[]>>(`/accounting/product-fiscal-profiles?unitId=${enc(unitId)}`)).data;
  },

  async put(productRef: string, body: UpsertProductFiscalProfileInput): Promise<ProductFiscalProfileView> {
    const res = await apiClient.put<Envelope<ProductFiscalProfileView>>(`/accounting/product-fiscal-profiles/${enc(productRef)}`, body);
    notify('Cadastro fiscal do produto salvo.', 'success', CTX);
    return res.data;
  },
};
