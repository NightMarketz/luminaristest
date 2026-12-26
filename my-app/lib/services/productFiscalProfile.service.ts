import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';
import type { UpsertProductFiscalProfileInput } from '@/types/contracts/accounting/ProductFiscalProfileDto.gen';
import type { UpsertBrProductFiscalProfileInput } from '@/types/contracts/accounting/paises/br/BrProductFiscalProfileDto.gen';

/**
 * Perfil fiscal do produto (`/api/accounting/product-fiscal-profiles`) e os dados brasileiros dele (`…/{productRef}/br`,
 * EMISSAO-NATIVA EN-21). Corpos de escrita pelo contrato gerado; as respostas são à mão, como em `fiscalProfile.service`.
 */
interface Envelope<T> {
  success: boolean;
  data: T;
}

const CTX = 'Perfil fiscal';
const BASE = '/accounting/product-fiscal-profiles';

// espelha server/src/features/accounting/services/ProductFiscalProfileService.ts (ProductFiscalProfileView)
export interface ProductFiscalProfileView {
  productRef: string;
  ncm: string;
  cest: string | null;
  origem: number;
  cfopPadrao: string;
  csosn: string | null;
  cstIcms: string | null;
  /** null => a nota usa a unidade de medida do cadastro do produto. */
  uCom: string | null;
  /** null => a nota usa o código de barras do cadastro, ou SEM GTIN. */
  cEan: string | null;
  cstPis: string;
  cstCofins: string;
  ibsCbsCst: string | null;
  ibsCbsClassTrib: string | null;
  xProd: string | null;
  updatedAt: string;
}

// espelha server/src/features/accounting/paises/br/services/BrProductFiscalProfileService.ts (BrProductFiscalProfileView)
export interface BrProductFiscalProfileView {
  productRef: string;
  /** null = não informado. */
  cAtivSN: string | null;
  updatedAt: string | null;
}

export type { UpsertProductFiscalProfileInput, UpsertBrProductFiscalProfileInput };

const url = (productRef: string, sufixo = '') => `${BASE}/${encodeURIComponent(productRef)}${sufixo}`;

export const productFiscalProfileService = {
  async list(unitId: string): Promise<ProductFiscalProfileView[]> {
    return (await apiClient.get<Envelope<ProductFiscalProfileView[]>>(`${BASE}?unitId=${encodeURIComponent(unitId)}`)).data;
  },

  async put(productRef: string, body: UpsertProductFiscalProfileInput): Promise<ProductFiscalProfileView> {
    const res = await apiClient.put<Envelope<ProductFiscalProfileView>>(url(productRef), body);
    notify('Perfil fiscal do produto salvo.', 'success', CTX);
    return res.data;
  },

  /** 404 enquanto o produto não tem perfil fiscal: só chame com o perfil já gravado. */
  async getBr(productRef: string, unitId: string): Promise<BrProductFiscalProfileView> {
    return (await apiClient.get<Envelope<BrProductFiscalProfileView>>(`${url(productRef, '/br')}?unitId=${encodeURIComponent(unitId)}`)).data;
  },

  async putBr(productRef: string, body: UpsertBrProductFiscalProfileInput): Promise<BrProductFiscalProfileView> {
    const res = await apiClient.put<Envelope<BrProductFiscalProfileView>>(url(productRef, '/br'), body);
    notify('Código de atividade do Simples salvo.', 'success', CTX);
    return res.data;
  },
};
