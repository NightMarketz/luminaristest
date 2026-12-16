import type { RegimeEmpresa } from './regimeEmpresa';

/**
 * Data em que a NFS-e do optante do Simples (ME/EPP) passa a exigir o grupo IBS/CBS.
 *
 * Fonte: Ato Conjunto RFB/CGIBS 4/2026, art. 1º § 1º, red. Ato Conjunto 7/2026 — I) 01/01/2027 para as alíneas "d" a "h" do
 * inciso III; II) 01/03/2027 nas demais: alínea "b" (subitens 1.03, 1.05, 1.09) e "c" (16.01) da lista da LC 116. A alínea "a"
 * (plataforma digital) também é 01/03/2027, mas o perfil não identifica plataforma: vale a data geral.
 * O ato fala em "emissão dos documentos": a data comparada é a da emissão, não a competência. MEI fica fora (Res. CGSN 140
 * art. 106 § 1º V). O ambiente nacional NÃO rejeita a falta do grupo (comunicado CGNFS-e de 29/10/2026): a trava é nossa.
 */
export const NFSE_SIMPLES_IBSCBS_DESDE = '2027-01-01';
export const NFSE_SIMPLES_IBSCBS_DESDE_SUBITENS = '2027-03-01';

/** Prefixo do cTribNac (item + subitem da LC 116) das alíneas "b" e "c". */
const SUBITENS_DE_MARCO: ReadonlySet<string> = new Set(['0103', '0105', '0109', '1601']);

export const AVISO_NFSE_SIMPLES_IBSCBS =
  'Simples Nacional: a NFS-e emitida desde 01/01/2027 exige o grupo IBS/CBS (01/03/2027 nos subitens 1.03, 1.05, 1.09 e 16.01). ' +
  'Peça ao contador o CST, o cClassTrib e o cNBS de cada serviço e ligue "Informar IBS/CBS" no perfil fiscal antes da data.';

interface PerfilNfse {
  regimeTributario: string;
  ibsCbsInformar: boolean;
}

/**
 * Optante ME/EPP com o grupo desligado: é quem será recusado na data. `regimeEmpresa` é o da EMPRESA no ano corrente; `null` =
 * sem perfil da empresa naquele ano (ex.: virada de ano antes de o contador criar o novo) — o regime é indeterminado, pode ser
 * MEI (fora da trava), então não avisa nem recusa: ausência de dado não é ME/EPP.
 */
export function simplesSemIbsCbs(fp: PerfilNfse, regimeEmpresa: RegimeEmpresa | null): boolean {
  return fp.regimeTributario === 'SIMPLES' && !!regimeEmpresa && regimeEmpresa !== 'MEI' && !fp.ibsCbsInformar;
}

/** Faltante da emissão deste cTribNac em `hoje` (YYYY-MM-DD, fuso da unidade), ou null se a nota pode sair sem o grupo. */
export function faltanteIbsCbsNfseSimples(fp: PerfilNfse, regimeEmpresa: RegimeEmpresa | null, cTribNac: string, hoje: string): string | null {
  if (!simplesSemIbsCbs(fp, regimeEmpresa)) return null;
  const desde = SUBITENS_DE_MARCO.has(cTribNac.slice(0, 4)) ? NFSE_SIMPLES_IBSCBS_DESDE_SUBITENS : NFSE_SIMPLES_IBSCBS_DESDE;
  if (hoje < desde) return null;
  return (
    `nfse_simples_sem_ibs_cbs: desde ${desde.split('-').reverse().join('/')} a NFS-e do Simples (cTribNac ${cTribNac}) exige IBS/CBS — ` +
    "ligue 'ibsCbsInformar' no perfil fiscal e cadastre CST, cClassTrib e cNBS (Ato Conjunto RFB/CGIBS 4/2026 art. 1º § 1º, red. Ato 7/2026)"
  );
}
