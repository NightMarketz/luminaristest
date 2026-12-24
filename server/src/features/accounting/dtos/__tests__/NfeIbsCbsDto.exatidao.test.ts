import { LEGAL_PARAMS_SEED_FILE_IBS_CBS_TABELAS, legalParamsSeedRows } from '@test/helpers/legalParams';
import { issuesIbsCbs, type NfeIbsCbs, type NotaParaRegrasIbsCbs } from '../NfeIbsCbsDto';
import { buscarCClassTrib, buscarCst, tabelasIbsCbsDe, type TabelasIbsCbs } from '../../models/ibsCbsTabelas';
import { montarIbsCbsItem, totaisIbsCbs, type AliquotasIbsCbs } from '../../models/nfeIbsCbsMontagem';

/**
 * CENTAVOS-EXATOS PR-5 (F-CE-7 c; L-20261124-062201-33b2) — o validador do grupo UB faz a conta em decimal, como a montagem.
 * Os casos passam pela montagem real: o que ela emite, o validador tem de aceitar. Valores esperados são literais de propósito.
 */
const CLASSE = '200030'; // CST 200, com gRed

/** A tabela do seed com o percentual de redução do cClassTrib trocado (a de hoje só tem redução inteira). */
const comReducao = (pRed: number): TabelasIbsCbs =>
  tabelasIbsCbsDe(
    legalParamsSeedRows(LEGAL_PARAMS_SEED_FILE_IBS_CBS_TABELAS).map((l) =>
      l.tabela === 'CCLASSTRIB_IBS_CBS' && l.chave === CLASSE ? { ...l, valorJson: JSON.stringify({ ...JSON.parse(l.valorJson!), pRedIBS: pRed, pRedCBS: pRed }) } : l,
    ),
    '2027-06-01',
  );

function notaDe(itens: NfeIbsCbs[], total = totaisIbsCbs(itens)): NotaParaRegrasIbsCbs {
  return {
    ide: { mod: 55, dhEmi: '2027-06-01T10:00:00-03:00', tpAmb: 1, finNFe: 1 },
    emit: { CRT: 3, enderEmit: { cMun: '3550308' } },
    det: itens.map((g) => ({ prod: { NCM: '33051000', vProd: '100.00' }, imposto: { IBSCBS: g } })),
    total: { IBSCBSTot: total },
  };
}
const montar = (pRed: number, aliq: AliquotasIbsCbs, vBCCents = 10_000) => {
  const tabelas = comReducao(pRed);
  const item = montarIbsCbsItem({ cst: buscarCst(tabelas, '200')!, cClassTrib: buscarCClassTrib(tabelas, CLASSE, '2027-06-01')! }, vBCCents, aliq);
  return { tabelas, item };
};
const ALIQ_2027: AliquotasIbsCbs = { pIBSUF: '0.0500', pIBSMun: '0.0500', pCBS: '8.8000' };

describe('CENTAVOS-EXATOS PR-5 — o validador aceita o que a montagem calcula (33b2)', () => {
  it('controle: com a redução inteira da tabela de hoje a nota montada passa', () => {
    const { tabelas, item } = montar(60, ALIQ_2027);
    expect(issuesIbsCbs(notaDe([item]), tabelas)).toEqual([]);
  });

  it('pAliqEfet: 999,9875% com redução de 32,4% é 675,99155 → 675,9916 (o float dava 675,9915)', () => {
    const { tabelas, item } = montar(32.4, { ...ALIQ_2027, pCBS: '999.9875' });
    expect(item.gIBSCBS!.gCBS.gRed).toEqual({ pRedAliq: '32.4000', pAliqEfet: '675.9916' });
    expect(issuesIbsCbs(notaDe([item]), tabelas)).toEqual([]);
  });

  it('pAliqEfet no meio exato vai para o par: 0,05% com redução de 19,9% é 0,04005 → 0,0400', () => {
    const { tabelas, item } = montar(19.9, ALIQ_2027);
    expect(item.gIBSCBS!.gIBSUF.gRed).toEqual({ pRedAliq: '19.9000', pAliqEfet: '0.0400' });
    expect(issuesIbsCbs(notaDe([item]), tabelas)).toEqual([]);
  });

  it('pAliqEfet arredondada para o lado errado continua recusada', () => {
    const { tabelas, item } = montar(19.9, ALIQ_2027);
    item.gIBSCBS!.gIBSUF.gRed!.pAliqEfet = '0.0401';
    expect(issuesIbsCbs(notaDe([item]), tabelas).join(' | ')).toContain('rej. 1035');
  });

  it('pRedAliq é comparado com a tabela em 4 casas exatas (0,0029 × 10.000 em float não é 29)', () => {
    const { tabelas, item } = montar(0.0029, ALIQ_2027);
    expect(item.gIBSCBS!.gCBS.gRed!.pRedAliq).toBe('0.0029');
    expect(issuesIbsCbs(notaDe([item]), tabelas)).toEqual([]);
    item.gIBSCBS!.gCBS.gRed!.pRedAliq = '0.0030';
    expect(issuesIbsCbs(notaDe([item]), tabelas).join(' | ')).toContain('rej. 1063');
  });

  it('a tolerância de ±0,01 é exata em valor alto: 1 centavo passa, qualquer fração acima não', () => {
    // vBC 9.999.999.999.999,00 × 8,8% = 879.999.999.999,912 (91,2 centavos).
    const { tabelas, item } = montar(0, { ...ALIQ_2027, pCBS: '8.8000' }, 999_999_999_999_900);
    const comCbs = (vCBS: string) => {
      const g: NfeIbsCbs = JSON.parse(JSON.stringify(item));
      g.gIBSCBS!.gCBS.vCBS = vCBS;
      return issuesIbsCbs(notaDe([g]), tabelas).join(' | ');
    };
    expect(item.gIBSCBS!.gCBS.vCBS).toBe('879999999999.91');
    expect(comCbs('879999999999.91')).toBe('');
    expect(comCbs('879999999999.92')).toBe(''); // difere 0,8 centavo
    expect(comCbs('879999999999.93')).toContain('rej. 1069'); // difere 1,8 centavo
    expect(comCbs('879999999999.90')).toContain('rej. 1069'); // difere 1,2 centavo
  });
});
