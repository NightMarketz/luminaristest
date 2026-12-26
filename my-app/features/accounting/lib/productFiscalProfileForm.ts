import type {
  ProductFiscalProfileView,
  UpsertBrProductFiscalProfileInput,
  UpsertProductFiscalProfileInput,
} from '../../../lib/services/productFiscalProfile.service';
import { isRestrictedGtin, isValidGtin } from '../../../lib/gtin';
import type { ProductOption } from './loadProductOptions';

/**
 * Formulário do perfil fiscal do produto: funções puras. Nada nasce preenchido nem sugerido — NCM, CST e código de
 * atividade são escolha de quem cadastra. Formato fino (nº de dígitos) quem recusa é o servidor, com 400 legível.
 */
type CstPisCofins = UpsertProductFiscalProfileInput['cstPis'];
type Csosn = NonNullable<UpsertProductFiscalProfileInput['csosn']>;
type CstIcms = NonNullable<UpsertProductFiscalProfileInput['cstIcms']>;
export type CAtivSN = NonNullable<UpsertBrProductFiscalProfileInput['cAtivSN']>;

// Domínios do contrato: server/src/features/accounting/dtos/ProductFiscalProfileDto.ts
export const CSOSN_OPTIONS: readonly Csosn[] = ['102', '103', '300', '400', '500'];
export const CST_ICMS_OPTIONS: readonly CstIcms[] = ['00'];
export const CST_PIS_COFINS_OPTIONS: readonly CstPisCofins[] = [
  '01', '02', '04', '05', '06', '07', '08', '09', '49', '50', '51', '52', '53', '54', '55', '56',
  '60', '61', '62', '63', '64', '65', '66', '67', '70', '71', '72', '73', '74', '75', '98', '99',
];

/** Origem da mercadoria (N11) — TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md; a posição é o código. */
export const ORIGEM_LABELS: readonly string[] = [
  'Nacional',
  'Estrangeira, importação direta',
  'Estrangeira, comprada no mercado interno',
  'Nacional, conteúdo importado acima de 40% até 70%',
  'Nacional, processo produtivo básico (PPB)',
  'Nacional, conteúdo importado até 40%',
  'Estrangeira, importação direta, sem similar nacional (CAMEX)',
  'Estrangeira, comprada no mercado interno, sem similar nacional (CAMEX)',
  'Nacional, conteúdo importado acima de 70%',
];

/** Código de atividade do Simples (I17d, NT 2026.005 v1.01) — textos de BrProductFiscalProfileDto.ts. */
export const C_ATIV_SN_OPTIONS: readonly CAtivSN[] = ['01', '02', '03', '04', '90'];
export const C_ATIV_SN_LABELS: Record<CAtivSN, string> = {
  '01': 'Revenda, ou venda de mercadoria industrializada pela empresa (Anexo I)',
  '02': 'Demais bens materiais, sem incidência de ICMS (Anexo I)',
  '03': 'Venda de mercadoria com industrialização incentivada na Zona Franca de Manaus (Anexo II)',
  '04': 'Demais bens materiais com industrialização incentivada na Zona Franca de Manaus, sem incidência de ICMS (Anexo II)',
  '90': 'Operações não tributáveis',
};

export interface ProductProfileForm {
  ncm: string;
  cest: string;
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

export const emptyProductProfileForm = (): ProductProfileForm => ({
  ncm: '', cest: '', origem: '', cfopPadrao: '', csosn: '', cstIcms: '', uCom: '', cEan: '', cstPis: '', cstCofins: '',
  ibsCbsCst: '', ibsCbsClassTrib: '', xProd: '',
});

export const toProductProfileForm = (v: ProductFiscalProfileView): ProductProfileForm => ({
  ncm: v.ncm,
  cest: v.cest ?? '',
  origem: String(v.origem),
  cfopPadrao: v.cfopPadrao,
  csosn: v.csosn ?? '',
  cstIcms: v.cstIcms ?? '',
  uCom: v.uCom ?? '',
  cEan: v.cEan ?? '',
  cstPis: v.cstPis,
  cstCofins: v.cstCofins,
  ibsCbsCst: v.ibsCbsCst ?? '',
  ibsCbsClassTrib: v.ibsCbsClassTrib ?? '',
  xProd: v.xProd ?? '',
});

const semPontos = (s: string) => s.replace(/[.\s-]/g, '');
const nullable = (s: string) => s.trim() || null;
const pick = <T extends string>(options: readonly T[], value: string): T | null => options.find((o) => o === value) ?? null;

export const toCAtivSN = (value: string): CAtivSN | null => pick(C_ATIV_SN_OPTIONS, value);

/** Corpo do PUT, com todo campo (vazio vai `null`, que limpa); devolve `null` quando falta campo obrigatório. */
export function toUpsertProductFiscalProfile(unitId: string, f: ProductProfileForm): UpsertProductFiscalProfileInput | null {
  const cstPis = pick(CST_PIS_COFINS_OPTIONS, f.cstPis);
  const cstCofins = pick(CST_PIS_COFINS_OPTIONS, f.cstCofins);
  const ncm = semPontos(f.ncm);
  const cfopPadrao = semPontos(f.cfopPadrao);
  if (!cstPis || !cstCofins || f.origem === '' || !ncm || !cfopPadrao) return null;
  return {
    unitId,
    ncm,
    cest: nullable(semPontos(f.cest)),
    origem: Number(f.origem),
    cfopPadrao,
    csosn: pick(CSOSN_OPTIONS, f.csosn),
    cstIcms: pick(CST_ICMS_OPTIONS, f.cstIcms),
    uCom: nullable(f.uCom),
    cEan: nullable(f.cEan.toUpperCase()),
    cstPis,
    cstCofins,
    ibsCbsCst: nullable(f.ibsCbsCst),
    ibsCbsClassTrib: nullable(f.ibsCbsClassTrib),
    xProd: nullable(f.xProd),
  };
}

/** O que a nota usa quando o campo do perfil está vazio; `null` = o campo está preenchido e vale por si (CP-21). */
export type CatalogSource = 'value' | 'noGtin' | 'internalCode' | 'noUnit';
export function catalogSource(field: 'uCom' | 'cEan', form: ProductProfileForm, product: ProductOption): CatalogSource | null {
  if (form[field].trim()) return null;
  if (field === 'uCom') return product.unitOfMeasure?.trim() ? 'value' : 'noUnit';
  if (!product.barcode || !isValidGtin(product.barcode)) return 'noGtin';
  return isRestrictedGtin(product.barcode) ? 'internalCode' : 'value';
}

export const sameForm = (a: ProductProfileForm, b: ProductProfileForm): boolean => JSON.stringify(a) === JSON.stringify(b);
