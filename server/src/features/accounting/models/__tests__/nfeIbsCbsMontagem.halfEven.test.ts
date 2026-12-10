import { montarIbsCbsItem, totaisIbsCbs, type AliquotasIbsCbs } from '../nfeIbsCbsMontagem';
import type { CClassTribIbsCbs, CstIbsCbs } from '../ibsCbsTabelas';

/**
 * L-20261128-223320-6389 (dono, 28/11, F-RTC-6: "Adotar HALF_EVEN") — no meio exato o IBS/CBS arredonda para o par
 * (ABNT NBR 5891, o `RoundingMode.HALF_EVEN` da calculadora-rtc da RFB), em `valorCents` e em `aliqEfet`.
 * Valores literais de propósito: o teste não reimplementa o divisor que ele prova.
 */
const montar = (vBCCents: number, aliq: AliquotasIbsCbs, pRed?: number) =>
  montarIbsCbsItem(
    {
      cst: { cst: pRed === undefined ? '000' : '200', ind_gIBSCBS: 1, ind_gRed: pRed === undefined ? 0 : 1 } as unknown as CstIbsCbs,
      cClassTrib: { cClassTrib: '000001', pRedIBS: pRed ?? 0, pRedCBS: pRed ?? 0 } as unknown as CClassTribIbsCbs,
    },
    vBCCents,
    aliq,
  );

const ALIQ_2026: AliquotasIbsCbs = { pIBSUF: '0.1000', pIBSMun: '0.0000', pCBS: '0.9000' };

describe('L-20261128-223320-6389 — IBS/CBS arredonda o meio exato para o par (HALF_EVEN)', () => {
  it.each([
    // vBC (centavos), vIBSUF, vCBS
    [500, '0.00', '0.04'], // 0,5 e 4,5 centavos: o par é o de baixo
    [2_500, '0.02', '0.22'], // 2,5 e 22,5 centavos
    [1_500, '0.02', '0.14'], // 1,5 e 13,5 centavos: o par é o de cima
    [1_250, '0.01', '0.11'], // 1,25 e 11,25 centavos: não é meio exato, o modo não muda
  ])('valor: vBC de %i centavos ⇒ vIBSUF %s e vCBS %s', (vBC, vIBSUF, vCBS) => {
    const g = montar(vBC, ALIQ_2026).gIBSCBS!;
    expect({ vIBSUF: g.gIBSUF.vIBSUF, vIBS: g.vIBS, vCBS: g.gCBS.vCBS }).toEqual({ vIBSUF, vIBS: vIBSUF, vCBS });
  });

  it('alíquota efetiva: 0,0125% e 0,0375% com redução de 50% (meio exato na 4ª casa) vão para o par', () => {
    const g = montar(100_000, { pIBSUF: '0.0125', pIBSMun: '0.0375', pCBS: '0.9000' }, 50).gIBSCBS!;
    expect({ uf: g.gIBSUF.gRed!.pAliqEfet, mun: g.gIBSMun.gRed!.pAliqEfet }).toEqual({ uf: '0.0062', mun: '0.0188' });
  });

  it('totaisIbsCbs soma os valores já arredondados de cada item', () => {
    const t = totaisIbsCbs([montar(500, ALIQ_2026), montar(2_500, ALIQ_2026)]);
    expect({ vIBSUF: t.gIBS?.gIBSUF.vIBSUF, vIBS: t.gIBS?.vIBS, vCBS: t.gCBS?.vCBS }).toEqual({ vIBSUF: '0.02', vIBS: '0.02', vCBS: '0.26' });
  });
});
