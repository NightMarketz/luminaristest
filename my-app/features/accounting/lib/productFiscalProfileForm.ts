import type { ProductFiscalProfileView } from '../../../lib/services/productFiscalProfile.service';
import type { UpsertProductFiscalProfileInput } from '@/types/contracts/accounting/ProductFiscalProfileDto.gen';

/**
 * Formulário do cadastro fiscal do PRODUTO (FE-INCR-NFCE PR-A, BAL-7). Tudo string na tela; o mapper devolve o corpo
 * do PUT tipado pelo contrato gerado. Regras que valem aqui:
 *  - **Nenhum valor sugerido**: o formulário em branco não preenche NCM, origem, CFOP, GTIN nem CST. Dado fiscal que
 *    o dono/contador não informou não é inventado pela tela (F-BAL, BAL-7).
 *  - Erro de formulário só para o que IMPEDE montar o corpo (obrigatório vazio, enum desconhecido). Formato
 *    (NCM de 8 dígitos, GTIN etc.) é do servidor e aparece como veio (`resolveError`).
 *  - Texto opcional vazio vai como `null` — o PUT é total (campo omitido volta ao default do Zod).
 */
export const PRODUCT_CSOSN = ['102', '103', '300', '400', '500'] as const satisfies readonly NonNullable<UpsertProductFiscalProfileInput['csosn']>[];
export const PRODUCT_CST_ICMS = ['00'] as const satisfies readonly NonNullable<UpsertProductFiscalProfileInput['cstIcms']>[];
export const PRODUCT_CST_PIS_COFINS = [
  '01', '02', '04', '05', '06', '07', '08', '09',
  '49', '50', '51', '52', '53', '54', '55', '56',
  '60', '61', '62', '63', '64', '65', '66', '67',
  '70', '71', '72', '73', '74', '75', '98', '99',
] as const satisfies readonly UpsertProductFiscalProfileInput['cstPis'][];
/** Origem da mercadoria (tabela do ICMS): 0 a 8. */
export const PRODUCT_ORIGEM = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

type Csosn = (typeof PRODUCT_CSOSN)[number];
type CstIcms = (typeof PRODUCT_CST_ICMS)[number];
type CstPisCofins = (typeof PRODUCT_CST_PIS_COFINS)[number];

const isCsosn = (s: string): s is Csosn => (PRODUCT_CSOSN as readonly string[]).includes(s);
const isCstIcms = (s: string): s is CstIcms => (PRODUCT_CST_ICMS as readonly string[]).includes(s);
const isCstPisCofins = (s: string): s is CstPisCofins => (PRODUCT_CST_PIS_COFINS as readonly string[]).includes(s);

export interface ProductProfileForm {
  ncm: string;
  cest: string;
  /** '' = não escolhido; '0'…'8'. */
  origem: string;
  cfopPadrao: string;
  csosn: string;
  cstIcms: string;
  uCom: string;
  cEan: string;
  cstPis: string;
  cstCofins: string;
  ibsCbsCst: string;
  ibsCbsClassTrib: string;
  xProd: string;
}

export type ProductProfileFormError =
  | 'ncmRequired'
  | 'origemRequired'
  | 'origemInvalid'
  | 'cfopRequired'
  | 'uComRequired'
  | 'cEanRequired'
  | 'cstPisRequired'
  | 'cstPisInvalid'
  | 'cstCofinsRequired'
  | 'cstCofinsInvalid'
  | 'csosnInvalid'
  | 'cstIcmsInvalid';

export type ProductProfileBuild =
  | { ok: true; body: UpsertProductFiscalProfileInput }
  | { ok: false; error: ProductProfileFormError };

export const emptyProductProfileForm = (): ProductProfileForm => ({
  ncm: '', cest: '', origem: '', cfopPadrao: '', csosn: '', cstIcms: '', uCom: '', cEan: '',
  cstPis: '', cstCofins: '', ibsCbsCst: '', ibsCbsClassTrib: '', xProd: '',
});

const text = (v: string | null | undefined): string => v ?? '';

export const toProductProfileForm = (v: ProductFiscalProfileView): ProductProfileForm => ({
  ncm: v.ncm,
  cest: text(v.cest),
  origem: String(v.origem),
  cfopPadrao: v.cfopPadrao,
  csosn: text(v.csosn),
  cstIcms: text(v.cstIcms),
  uCom: v.uCom,
  cEan: v.cEan,
  cstPis: v.cstPis,
  cstCofins: v.cstCofins,
  ibsCbsCst: text(v.ibsCbsCst),
  ibsCbsClassTrib: text(v.ibsCbsClassTrib),
  xProd: text(v.xProd),
});

const nullable = (s: string): string | null => (s.trim() === '' ? null : s.trim());

export function toUpsertProductFiscalProfile(unitId: string, f: ProductProfileForm): ProductProfileBuild {
  const ncm = f.ncm.trim();
  if (ncm === '') return { ok: false, error: 'ncmRequired' };
  const origemText = f.origem.trim();
  if (origemText === '') return { ok: false, error: 'origemRequired' };
  const origem = Number(origemText);
  if (!Number.isInteger(origem)) return { ok: false, error: 'origemInvalid' };
  const cfopPadrao = f.cfopPadrao.trim();
  if (cfopPadrao === '') return { ok: false, error: 'cfopRequired' };
  const uCom = f.uCom.trim();
  if (uCom === '') return { ok: false, error: 'uComRequired' };
  const cEan = f.cEan.trim();
  if (cEan === '') return { ok: false, error: 'cEanRequired' };
  const cstPis = f.cstPis.trim();
  if (cstPis === '') return { ok: false, error: 'cstPisRequired' };
  if (!isCstPisCofins(cstPis)) return { ok: false, error: 'cstPisInvalid' };
  const cstCofins = f.cstCofins.trim();
  if (cstCofins === '') return { ok: false, error: 'cstCofinsRequired' };
  if (!isCstPisCofins(cstCofins)) return { ok: false, error: 'cstCofinsInvalid' };
  const csosnRaw = f.csosn.trim();
  const csosn = csosnRaw === '' ? null : isCsosn(csosnRaw) ? csosnRaw : undefined;
  if (csosn === undefined) return { ok: false, error: 'csosnInvalid' };
  const cstIcmsRaw = f.cstIcms.trim();
  const cstIcms = cstIcmsRaw === '' ? null : isCstIcms(cstIcmsRaw) ? cstIcmsRaw : undefined;
  if (cstIcms === undefined) return { ok: false, error: 'cstIcmsInvalid' };
  return {
    ok: true,
    body: {
      unitId,
      ncm,
      cest: nullable(f.cest),
      origem,
      cfopPadrao,
      csosn,
      cstIcms,
      uCom,
      cEan,
      cstPis,
      cstCofins,
      ibsCbsCst: nullable(f.ibsCbsCst),
      ibsCbsClassTrib: nullable(f.ibsCbsClassTrib),
      xProd: nullable(f.xProd),
    } satisfies UpsertProductFiscalProfileInput,
  };
}
