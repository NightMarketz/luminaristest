/**
 * CP-19 (BE-INCR-CADASTRO-PRODUTO) — de onde saem o código (I03/I12) e a unidade (I09/I13) do item da NF-e/NFC-e.
 *
 * O perfil fiscal do produto manda; `null` nele quer dizer "vale o cadastro". Sem numeração global no cadastro a nota diz
 * `SEM GTIN` (MOC 7.0, I03-30). Código de uso interno também: o Ajuste SINIEF 7/05, cláusula 3ª § 6º, pede o cEAN de quem
 * tem "Numeração Global de Item Comercial", e ele não é (`pesquisas-legais/gtin-uso-interno-nfe`).
 */
import { isRestrictedGtin, isValidGtin } from '../../../lib/gtin';

export const SEM_GTIN = 'SEM GTIN';
const MAX_UCOM = 6;

export interface PerfilComCatalogo {
  cEan: string | null;
  uCom: string | null;
}

/** `uCom: null` = nem o perfil nem o cadastro têm unidade que caiba na nota; quem emite bloqueia. */
export function itemDoCatalogo(perfil: PerfilComCatalogo, cadastro: Record<string, unknown>): { cEan: string; uCom: string | null } {
  const barcode = typeof cadastro.barcode === 'string' ? cadastro.barcode : '';
  const unidade = typeof cadastro.unitOfMeasure === 'string' ? cadastro.unitOfMeasure.trim() : '';
  return {
    cEan: perfil.cEan ?? (isValidGtin(barcode) && !isRestrictedGtin(barcode) ? barcode : SEM_GTIN),
    uCom: perfil.uCom ?? (unidade.length > 0 && unidade.length <= MAX_UCOM ? unidade : null),
  };
}
