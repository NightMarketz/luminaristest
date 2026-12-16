import { AVISO_NFSE_SIMPLES_IBSCBS, AVISO_NFSE_SIMPLES_REGIME_INDEFINIDO, AVISO_NFSE_UNIDADE_AINDA_SIMPLES, avisosIbsCbsNfseSimples, faltanteIbsCbsNfseSimples } from '../nfseIbsCbsSimples';

const simples = { regimeTributario: 'SIMPLES', ibsCbsInformar: false };

describe('NFS-e do Simples sem IBS/CBS (Ato Conjunto RFB/CGIBS 4/2026 art. 1º § 1º, red. Ato 7/2026)', () => {
  it.each([
    ['060101', '2026-12-31', false],
    ['060101', '2027-01-01', true],
    ['010401', '2027-01-01', true],
    ['160201', '2027-01-01', true],
    ['010301', '2027-01-01', false],
    ['010501', '2027-02-28', false],
    ['010901', '2027-02-28', false],
    ['160101', '2027-02-28', false],
    ['010301', '2027-03-01', true],
    ['160101', '2027-03-01', true],
  ])('cTribNac %s na competência %s → recusa = %s', (cTribNac, dCompet, recusa) => {
    const faltante = faltanteIbsCbsNfseSimples(simples, 'SIMPLES', cTribNac, dCompet);
    if (recusa) expect(faltante).toMatch(/^nfse_simples_sem_ibs_cbs: desde 01\/0[13]\/2027/);
    else expect(faltante).toBeNull();
  });

  it('grupo ligado, MEI e regime normal ficam fora desta trava', () => {
    expect(faltanteIbsCbsNfseSimples({ ...simples, ibsCbsInformar: true }, 'SIMPLES', '060101', '2027-06-01')).toBeNull();
    expect(faltanteIbsCbsNfseSimples(simples, 'MEI', '060101', '2027-06-01')).toBeNull();
    expect(faltanteIbsCbsNfseSimples({ ...simples, regimeTributario: 'PRESUMIDO' }, 'PRESUMIDO', '060101', '2027-06-01')).toBeNull();
  });

  // A1 (revisão rodada 1 do #1637): sem perfil da empresa no ano o regime é indeterminado — pode ser MEI; não recusa.
  it('regime da empresa indeterminado (null) fica fora da trava', () => {
    expect(faltanteIbsCbsNfseSimples(simples, null, '060101', '2027-06-01')).toBeNull();
  });

  it.each(['PRESUMIDO', 'REAL'] as const)('empresa já %s com a unidade ainda SIMPLES: sem a recusa do Simples, com aviso da unidade', (empresa) => {
    for (const dCompet of ['2026-12-31', '2027-06-01']) expect(faltanteIbsCbsNfseSimples(simples, empresa, '060101', dCompet)).toBeNull();
    expect(avisosIbsCbsNfseSimples(simples, empresa)).toEqual([AVISO_NFSE_UNIDADE_AINDA_SIMPLES]);
    expect(avisosIbsCbsNfseSimples({ ...simples, regimeTributario: empresa }, empresa)).toEqual([]);
  });

  it('recusa com regime herdado manda conferir o cadastro (pode ter virado MEI); com perfil do ano, não', () => {
    const herdado = { anoPerfil: 2026, anoEmissao: 2027 };
    expect(faltanteIbsCbsNfseSimples(simples, 'SIMPLES', '060101', '2027-01-02', herdado)).toContain('cadastre o perfil da empresa de 2027');
    expect(faltanteIbsCbsNfseSimples(simples, 'SIMPLES', '060101', '2027-01-02')).not.toContain('cadastre o perfil da empresa');
    expect(faltanteIbsCbsNfseSimples(simples, 'SIMPLES', '060101', '2026-12-31', herdado)).toBeNull();
  });

  it('avisos: ME/EPP → códigos do contador; nunca teve perfil da empresa → pede o cadastro; MEI, grupo ligado e regime normal → nada', () => {
    expect(avisosIbsCbsNfseSimples(simples, 'SIMPLES')).toEqual([AVISO_NFSE_SIMPLES_IBSCBS]);
    expect(avisosIbsCbsNfseSimples(simples, null)).toEqual([AVISO_NFSE_SIMPLES_REGIME_INDEFINIDO]);
    expect(avisosIbsCbsNfseSimples(simples, 'MEI')).toEqual([]);
    expect(avisosIbsCbsNfseSimples({ ...simples, ibsCbsInformar: true }, null)).toEqual([]);
    expect(avisosIbsCbsNfseSimples({ ...simples, regimeTributario: 'REAL' }, null)).toEqual([]);
  });
});
