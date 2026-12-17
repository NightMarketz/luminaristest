import { conferirRegimeHerdado, type RegimeEmpresa, type RegimeHerdado } from './regimeEmpresa';

/**
 * Data em que a NFS-e do optante do Simples (ME/EPP) passa a exigir o grupo IBS/CBS.
 *
 * Fonte: Ato Conjunto RFB/CGIBS 4/2026, art. 1º § 1º, red. Ato Conjunto 7/2026 — I) 01/01/2027 para as alíneas "d" a "h" do
 * inciso III; II) 01/03/2027 nas demais: alínea "b" (subitens 1.03, 1.05, 1.09) e "c" (16.01) da lista da LC 116. A alínea "a"
 * (plataforma digital) também é 01/03/2027, mas o perfil não identifica plataforma: vale a data geral.
 * A data comparada é a COMPETÊNCIA (dCompet), não a da emissão: o caput do art. 1º diz "em relação aos fatos geradores que
 * vierem a ocorrer a partir das seguintes datas". MEI fica fora (Res. CGSN 140 art. 106 § 1º V, incluído pela Res. CGSN
 * 190/2026, vigência 01/01/2027 — o texto anterior da 140 não tem o inciso). O ambiente nacional NÃO rejeita a falta do grupo (comunicado CGNFS-e de 29/10/2026): a trava é nossa.
 */
export const NFSE_SIMPLES_IBSCBS_DESDE = '2027-01-01';
export const NFSE_SIMPLES_IBSCBS_DESDE_SUBITENS = '2027-03-01';

/** Prefixo do cTribNac (item + subitem da LC 116) das alíneas "b" e "c". */
const SUBITENS_DE_MARCO: ReadonlySet<string> = new Set(['0103', '0105', '0109', '1601']);

export const AVISO_NFSE_SIMPLES_IBSCBS =
  'Simples Nacional: a NFS-e de serviço prestado desde 01/01/2027 exige o grupo IBS/CBS (01/03/2027 nos subitens 1.03, 1.05, 1.09 e 16.01). ' +
  'Peça ao contador o CST, o cClassTrib e o cNBS de cada serviço e ligue "Informar IBS/CBS" no perfil fiscal antes da data.';

/** Unidade do Simples sem nenhum perfil da empresa aplicável: ME/EPP e MEI têm regras diferentes, e só esse cadastro os separa. */
export const AVISO_NFSE_SIMPLES_REGIME_INDEFINIDO =
  'Cadastre o perfil fiscal da empresa: sem ele não dá para saber se ela é MEI ou ME/EPP. A ME/EPP precisa informar IBS/CBS na NFS-e ' +
  'de serviço prestado desde 01/01/2027 (01/03/2027 nos subitens 1.03, 1.05, 1.09 e 16.01); o MEI não.';

/** A empresa já tem perfil de regime normal e a unidade ficou no Simples: a exigência do Simples não é dela, mas a nota sai como Simples. */
export const AVISO_NFSE_UNIDADE_AINDA_SIMPLES =
  'A empresa está no regime normal (Lucro Presumido ou Real), mas esta unidade ainda está como Simples Nacional, e a NFS-e sai como Simples. ' +
  'Atualize o regime no perfil fiscal da unidade antes de emitir.';

interface PerfilNfse {
  regimeTributario: string;
  ibsCbsInformar: boolean;
}

/**
 * Optante ME/EPP com o grupo desligado: é quem será recusado na data. `regimeEmpresa` é o regime vigente da
 * EMPRESA (o do perfil mais recente); `null` = a empresa nunca teve perfil aplicável — pode ser MEI, então não recusa: ausência
 * de dado não é ME/EPP. Empresa já no regime normal com a unidade ainda no Simples também não é ME/EPP. Os dois casos têm aviso
 * próprio em `avisosIbsCbsNfseSimples`.
 */
export function simplesSemIbsCbs(fp: PerfilNfse, regimeEmpresa: RegimeEmpresa | null): boolean {
  return fp.regimeTributario === 'SIMPLES' && regimeEmpresa === 'SIMPLES' && !fp.ibsCbsInformar;
}

/** Avisos do perfil: o que falta para a NFS-e do Simples levar IBS/CBS, ou o cadastro que falta para saber se precisa. */
export function avisosIbsCbsNfseSimples(fp: PerfilNfse, regimeEmpresa: RegimeEmpresa | null): string[] {
  if (simplesSemIbsCbs(fp, regimeEmpresa)) return [AVISO_NFSE_SIMPLES_IBSCBS];
  if (fp.regimeTributario === 'SIMPLES' && (regimeEmpresa === 'PRESUMIDO' || regimeEmpresa === 'REAL')) return [AVISO_NFSE_UNIDADE_AINDA_SIMPLES];
  return fp.regimeTributario === 'SIMPLES' && !regimeEmpresa && !fp.ibsCbsInformar ? [AVISO_NFSE_SIMPLES_REGIME_INDEFINIDO] : [];
}

/** Faltante da emissão deste cTribNac na competência `dCompet` (YYYY-MM-DD), ou null se a nota pode sair sem o grupo. */
export function faltanteIbsCbsNfseSimples(
  fp: PerfilNfse,
  regimeEmpresa: RegimeEmpresa | null,
  cTribNac: string,
  dCompet: string,
  herdado: RegimeHerdado | null = null,
): string | null {
  if (!simplesSemIbsCbs(fp, regimeEmpresa)) return null;
  const desde = SUBITENS_DE_MARCO.has(cTribNac.slice(0, 4)) ? NFSE_SIMPLES_IBSCBS_DESDE_SUBITENS : NFSE_SIMPLES_IBSCBS_DESDE;
  if (dCompet < desde) return null;
  return (
    `nfse_simples_sem_ibs_cbs: desde ${desde.split('-').reverse().join('/')} (competência) a NFS-e do Simples (cTribNac ${cTribNac}) exige IBS/CBS — ` +
    "ligue 'ibsCbsInformar' no perfil fiscal e cadastre CST, cClassTrib e cNBS (Ato Conjunto RFB/CGIBS 4/2026 art. 1º § 1º, red. Ato 7/2026)" +
    conferirRegimeHerdado('SIMPLES', herdado)
  );
}
